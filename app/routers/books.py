import datetime as dt
import hashlib
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from app.config import settings
from app.db import get_db, parse_object_id, serialize_doc
from app.schemas import (
    BookCreate,
    BookDetailOut,
    BookOut,
    BookUpdate,
    DiaryEntryCreate,
    ImportPreviewResponse,
    ImportResponse,
    UploadResponse,
)
from app.services.diary_parser import parse_diary
from app.services.uploads import delete_upload_file, process_uploaded_files

router = APIRouter(prefix="/api/books", tags=["books"])


async def _require_book(db: Any, bid: str) -> dict[str, Any]:
    oid = parse_object_id(bid)
    if oid is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid book id")
    book = await db.books.find_one({"_id": oid})
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")
    return book


def _parse_entry_date(raw_date: str | None) -> dt.date:
    if not raw_date:
        return dt.date.today()
    for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return dt.datetime.strptime(raw_date.strip(), fmt).date()
        except ValueError:
            continue
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Invalid date format. Expected YYYY-MM-DD or DD/MM/YYYY.",
    )


@router.get("", response_model=list[BookOut])
async def list_books(db: Any = Depends(get_db)) -> list[dict[str, Any]]:
    books = await db.books.find().sort("_id", -1).to_list(length=500)
    out: list[dict[str, Any]] = []
    for b in books:
        item = serialize_doc(b)
        item.pop("imported_hashes", None)
        item["page_count"] = await db.pages.count_documents({"book_id": b["_id"]})
        out.append(item)
    return out


@router.post("", response_model=BookOut, status_code=status.HTTP_201_CREATED)
async def create_book(payload: BookCreate, db: Any = Depends(get_db)) -> dict[str, Any]:
    doc: dict[str, Any] = {
        "title": payload.title,
        "author": payload.author.strip(),
        "grateful": payload.grateful.strip(),
        "template": payload.template,
        "font": payload.font,
        "imported_hashes": [],
        "created": dt.datetime.now(dt.timezone.utc).isoformat(),
    }
    res = await db.books.insert_one(dict(doc))
    doc["_id"] = res.inserted_id
    out = serialize_doc(doc)
    out.pop("imported_hashes", None)
    out["page_count"] = 0
    return out


@router.get("/{bid}", response_model=BookDetailOut)
async def get_book(bid: str, db: Any = Depends(get_db)) -> dict[str, Any]:
    book = await _require_book(db, bid)
    pages = await db.pages.find({"book_id": book["_id"]}).sort("_id", 1).to_list(length=2000)
    book_out = serialize_doc(book)
    book_out.pop("imported_hashes", None)
    book_out["page_count"] = len(pages)
    return {"book": book_out, "pages": [serialize_doc(p) for p in pages]}


@router.patch("/{bid}")
async def update_book(
    bid: str, payload: BookUpdate, db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_book(db, bid)
    upd = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if "author" in upd:
        upd["author"] = upd["author"].strip()
    if "grateful" in upd:
        upd["grateful"] = upd["grateful"].strip()
    if upd:
        await db.books.update_one({"_id": book["_id"]}, {"$set": upd})
    return {"ok": True}


@router.delete("/{bid}")
async def delete_book(bid: str, db: Any = Depends(get_db)) -> dict[str, Any]:
    book = await _require_book(db, bid)
    image_pages = await db.pages.find(
        {"book_id": book["_id"], "type": "image"}
    ).to_list(length=2000)
    for page in image_pages:
        delete_upload_file(page.get("url"), settings.uploads_dir)

    del_pages = await db.pages.delete_many({"book_id": book["_id"]})
    await db.books.delete_one({"_id": book["_id"]})
    return {"ok": True, "deleted_pages": del_pages.deleted_count}


@router.post("/{bid}/import-diary", response_model=ImportResponse | ImportPreviewResponse)
async def import_diary(
    bid: str,
    file: UploadFile = File(...),
    preview: bool = Query(default=False),
    force: bool = Query(default=False),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid)
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty")

    file_hash = hashlib.sha256(raw_bytes).hexdigest()
    is_duplicate = file_hash in book.get("imported_hashes", [])

    raw_text = raw_bytes.decode("utf-8-sig", errors="replace")
    docs, warn = parse_diary(raw_text)

    if preview:
        if is_duplicate:
            warn = ["This file has already been imported into this book."] + warn
        return {
            "entries": docs,
            "warnings": warn,
            "count": len(docs),
            "duplicate": is_duplicate,
        }

    if is_duplicate and not force:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This file has already been imported into this book.",
        )

    if docs:
        to_insert = [{**d, "book_id": book["_id"]} for d in docs]
        await db.pages.insert_many(to_insert)
        await db.books.update_one(
            {"_id": book["_id"]}, {"$addToSet": {"imported_hashes": file_hash}}
        )
    else:
        warn.append(
            "No entries found. Each entry must start with a line like 23/10/2025 - Thursday"
        )

    return {"added": len(docs), "warnings": warn, "duplicate": is_duplicate}


@router.post("/{bid}/diary", status_code=status.HTTP_201_CREATED)
async def add_diary_entry(
    bid: str, payload: DiaryEntryCreate, db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_book(db, bid)
    parsed_date = _parse_entry_date(payload.date)
    doc: dict[str, Any] = {
        "book_id": book["_id"],
        "type": "diary",
        "date": parsed_date.strftime("%d/%m/%Y"),
        "day": parsed_date.weekday(),
        "text": payload.text,
    }
    if payload.grateful is not None:
        doc["grateful"] = payload.grateful
    res = await db.pages.insert_one(dict(doc))
    doc["_id"] = res.inserted_id
    return {"ok": True, "page": serialize_doc(doc)}


@router.post("/{bid}/upload", response_model=UploadResponse)
async def upload_files(
    bid: str,
    files: list[UploadFile] = File(...),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid)
    if not files:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No files provided")

    docs, warnings, errors = await process_uploaded_files(files, settings.uploads_dir)
    if docs:
        to_insert = [{**d, "book_id": book["_id"]} for d in docs]
        await db.pages.insert_many(to_insert)

    return {"added": len(docs), "warnings": warnings, "errors": errors}
