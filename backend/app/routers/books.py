"""
Purpose: FastAPI router for book CRUD, diary .txt import/preview, manual entries, file uploads, share links, and ZIP backups.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

import datetime as dt
import hashlib
from io import BytesIO
import json
from pathlib import Path
import secrets
from typing import Any
import zipfile

from fastapi import APIRouter, Body, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse

from app.auth import book_belongs_to_user, owner_filter, require_user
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
    ShareRequest,
    ShareResponse,
    UploadResponse,
)
from app.services.diary_parser import DAY_NAMES, extract_text_from_file, parse_diary
from app.services.pdf_export import build_book_pdf_bytes
from app.services.uploads import chunk_text, delete_upload_file, process_uploaded_files

router = APIRouter(
    prefix="/api/books",
    tags=["books"],
    dependencies=[Depends(require_user)],
)


async def _require_book(
    db: Any, bid: str, current_user: dict[str, str]
) -> dict[str, Any]:
    oid = parse_object_id(bid)
    if oid is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid book id")
    book = await db.books.find_one({"_id": oid})
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Book not found")
    if not book_belongs_to_user(book, current_user["id"]):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this book",
        )
    return book


def _now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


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


def _clean_book_out(book: dict[str, Any], page_count: int) -> dict[str, Any]:
    out = serialize_doc(book)
    out.pop("imported_hashes", None)
    out["owner"] = out.get("owner") or "sriii"
    out.setdefault("share_can_edit", False)
    out.setdefault("font_size", "normal")
    cover_sz = out.get("cover_font_size") or out.get("back_font_size") or "large"
    out["cover_font_size"] = cover_sz
    out["back_font_size"] = cover_sz
    out.setdefault("back_text", "The End")
    out["page_count"] = page_count
    return out


async def apply_book_update(
    db: Any, book: dict[str, Any], payload: BookUpdate
) -> dict[str, Any]:
    upd = {k: v for k, v in payload.model_dump(exclude_unset=True).items() if v is not None}
    if "author" in upd:
        upd["author"] = upd["author"].strip()
    if "grateful" in upd:
        upd["grateful"] = upd["grateful"].strip()
    if "cover_font_size" in upd:
        upd["back_font_size"] = upd["cover_font_size"]
    elif "back_font_size" in upd:
        upd["cover_font_size"] = upd["back_font_size"]
    if upd:
        upd["updated"] = _now_iso()
        await db.books.update_one({"_id": book["_id"]}, {"$set": upd})
    return {"ok": True}


async def create_diary_page(
    db: Any, book: dict[str, Any], payload: DiaryEntryCreate
) -> dict[str, Any]:
    if payload.date is not None and not payload.date.strip():
        date_str: str | None = None
        day = payload.day
    else:
        parsed_date = _parse_entry_date(payload.date)
        date_str = parsed_date.strftime("%d/%m/%Y")
        day = payload.day if payload.day is not None else parsed_date.weekday()
    doc: dict[str, Any] = {
        "book_id": book["_id"],
        "type": "diary",
        "date": date_str,
        "day": day,
        "text": payload.text,
        "mood": payload.mood,
        "weather": payload.weather,
        "deleted": False,
    }
    if payload.grateful is not None:
        doc["grateful"] = payload.grateful
    res = await db.pages.insert_one(dict(doc))
    doc["_id"] = res.inserted_id
    await db.books.update_one({"_id": book["_id"]}, {"$set": {"updated": _now_iso()}})
    return {"ok": True, "page": serialize_doc(doc)}


async def build_book_backup_response(db: Any, book: dict[str, Any]) -> StreamingResponse:
    pages = (
        await db.pages.find({"book_id": book["_id"], "deleted": {"$ne": True}})
        .sort("_id", 1)
        .to_list(length=2000)
    )

    bundle = {
        "book": _clean_book_out(book, len(pages)),
        "pages": [serialize_doc(p) for p in pages],
    }

    buf = BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("book.json", json.dumps(bundle, indent=2, ensure_ascii=False))
        seen_files: set[str] = set()
        for page in pages:
            photo_list = [u for u in (page.get("photo_urls") or []) if isinstance(u, str)]
            for url in [page.get("url"), page.get("photo_url"), *photo_list]:
                if url and url.startswith("/uploads/"):
                    fname = url.removeprefix("/uploads/").strip("/")
                    if fname and fname not in seen_files:
                        fpath = (settings.uploads_dir / fname).resolve()
                        if fpath.parent == settings.uploads_dir.resolve() and fpath.is_file():
                            zf.write(fpath, arcname=f"uploads/{fname}")
                            seen_files.add(fname)

    buf.seek(0)
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in (book.get("title") or "diary"))
    headers = {"Content-Disposition": f'attachment; filename="{safe_name}_backup.zip"'}
    return StreamingResponse(buf, media_type="application/zip", headers=headers)


async def build_book_pdf_response(db: Any, book: dict[str, Any]) -> StreamingResponse:
    pages = (
        await db.pages.find({"book_id": book["_id"], "deleted": {"$ne": True}})
        .sort("_id", 1)
        .to_list(length=2000)
    )
    pdf_bytes = build_book_pdf_bytes(book, pages)
    safe_name = "".join(c if c.isalnum() or c in "-_" else "_" for c in (book.get("title") or "diary"))
    headers = {"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'}
    return StreamingResponse(BytesIO(pdf_bytes), media_type="application/pdf", headers=headers)


@router.get("", response_model=list[BookOut])
async def list_books(
    q: str = Query(default=""),
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> list[dict[str, Any]]:
    books = (
        await db.books.find(owner_filter(current_user["id"]))
        .sort("_id", -1)
        .to_list(length=500)
    )
    books.sort(key=lambda b: b.get("updated") or b.get("created") or "", reverse=True)
    query = q.strip().lower()
    out: list[dict[str, Any]] = []
    for b in books:
        if query:
            title = (b.get("title") or "").lower()
            author = (b.get("author") or "").lower()
            if query not in title and query not in author:
                continue
        cnt = await db.pages.count_documents(
            {"book_id": b["_id"], "deleted": {"$ne": True}}
        )
        out.append(_clean_book_out(b, cnt))
    return out


@router.post("", response_model=BookOut, status_code=status.HTTP_201_CREATED)
async def create_book(
    payload: BookCreate,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    now = _now_iso()
    cover_sz = payload.back_font_size or payload.cover_font_size or "large"
    doc: dict[str, Any] = {
        "owner": current_user["id"],
        "title": payload.title,
        "author": payload.author.strip(),
        "grateful": payload.grateful.strip(),
        "template": payload.template,
        "font": payload.font,
        "font_size": payload.font_size,
        "cover_font_size": cover_sz,
        "back_text": payload.back_text,
        "back_font_size": cover_sz,
        "imported_hashes": [],
        "share_token": None,
        "share_can_edit": False,
        "created": now,
        "updated": now,
    }
    res = await db.books.insert_one(dict(doc))
    doc["_id"] = res.inserted_id
    return _clean_book_out(doc, 0)


@router.get("/{bid}", response_model=BookDetailOut)
async def get_book(
    bid: str,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid, current_user)
    pages = (
        await db.pages.find({"book_id": book["_id"], "deleted": {"$ne": True}})
        .sort("_id", 1)
        .to_list(length=2000)
    )
    return {
        "book": _clean_book_out(book, len(pages)),
        "pages": [serialize_doc(p) for p in pages],
    }


@router.patch("/{bid}")
async def update_book(
    bid: str,
    payload: BookUpdate,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid, current_user)
    return await apply_book_update(db, book, payload)


@router.delete("/{bid}")
async def delete_book(
    bid: str,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid, current_user)
    all_pages = await db.pages.find({"book_id": book["_id"]}).to_list(length=2000)
    for page in all_pages:
        delete_upload_file(page.get("url"), settings.uploads_dir)
        delete_upload_file(page.get("photo_url"), settings.uploads_dir)
        for p_url in page.get("photo_urls") or []:
            delete_upload_file(p_url, settings.uploads_dir)

    del_pages = await db.pages.delete_many({"book_id": book["_id"]})
    await db.books.delete_one({"_id": book["_id"]})
    return {"ok": True, "deleted_pages": del_pages.deleted_count}


@router.post("/{bid}/import-diary", response_model=ImportResponse | ImportPreviewResponse)
async def import_diary(
    bid: str,
    file: UploadFile = File(...),
    preview: bool = Query(default=False),
    force: bool = Query(default=False),
    mode: str = Query(default="auto"),
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid, current_user)
    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty"
        )

    filename = file.filename or "diary.txt"
    try:
        raw_text, page_texts, source_ext = extract_text_from_file(raw_bytes, filename)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    file_hash = hashlib.sha256(raw_bytes).hexdigest()
    is_duplicate = file_hash in book.get("imported_hashes", [])

    docs, warn = parse_diary(raw_text)
    fallback_docs: list[dict[str, Any]] = []
    for pt in page_texts:
        for chunk in chunk_text(pt):
            fallback_docs.append({"type": "text", "text": chunk})

    fallback_available = bool(not docs and fallback_docs)
    chosen_mode = "diary"
    active_docs = docs

    if mode == "pages" or (mode == "auto" and not docs and fallback_docs and source_ext in {"pdf", "docx"}):
        chosen_mode = "pages"
        active_docs = fallback_docs
        if not docs:
            warn = [
                f"No dated diary headers found in {source_ext.upper()} — importing as plain pages."
            ]

    if preview:
        if is_duplicate:
            warn = ["This file has already been imported into this book."] + warn
        if source_ext == "pdf" and not raw_text.strip():
            warn = [
                "No selectable text found in this PDF. Use 'Files' in the editor to import scanned PDF pages as images."
            ] + warn
        preview_entries = [
            {
                "date": d.get("date"),
                "day": d.get("day"),
                "day_name": DAY_NAMES[d["day"]] if d.get("day") is not None else None,
                "text": d["text"],
                "char_count": len(d["text"]),
                "kind": d.get("type", "diary"),
            }
            for d in active_docs
        ]
        return {
            "entries": preview_entries,
            "warnings": warn,
            "count": len(active_docs),
            "duplicate": is_duplicate,
            "mode": chosen_mode,
            "fallback_available": fallback_available,
            "source_ext": source_ext,
        }

    if is_duplicate and not force:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This file has already been imported into this book.",
        )

    if active_docs:
        to_insert = [{**d, "book_id": book["_id"], "deleted": False} for d in active_docs]
        await db.pages.insert_many(to_insert)
        await db.books.update_one(
            {"_id": book["_id"]},
            {
                "$addToSet": {"imported_hashes": file_hash},
                "$set": {"updated": _now_iso()},
            },
        )
    else:
        warn.append(
            "No entries found. Each entry must start with a line like 23/10/2025 - Thursday"
        )

    return {"added": len(active_docs), "warnings": warn, "duplicate": is_duplicate}


@router.post("/{bid}/diary", status_code=status.HTTP_201_CREATED)
async def add_diary_entry(
    bid: str,
    payload: DiaryEntryCreate,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid, current_user)
    return await create_diary_page(db, book, payload)


@router.post("/{bid}/upload", response_model=UploadResponse)
async def upload_files(
    bid: str,
    files: list[UploadFile] = File(...),
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid, current_user)
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="No files provided"
        )

    docs, warnings, errors = await process_uploaded_files(files, settings.uploads_dir)
    if docs:
        to_insert = [{**d, "book_id": book["_id"], "deleted": False} for d in docs]
        await db.pages.insert_many(to_insert)
        await db.books.update_one({"_id": book["_id"]}, {"$set": {"updated": _now_iso()}})

    return {"added": len(docs), "warnings": warnings, "errors": errors}


@router.post("/{bid}/share", response_model=ShareResponse)
async def create_share_link(
    bid: str,
    payload: ShareRequest | None = Body(default=None),
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_book(db, bid, current_user)
    token = book.get("share_token") or secrets.token_urlsafe(12)
    can_edit = (
        payload.can_edit
        if payload is not None and payload.can_edit is not None
        else bool(book.get("share_can_edit", False))
    )
    await db.books.update_one(
        {"_id": book["_id"]},
        {"$set": {"share_token": token, "share_can_edit": can_edit, "updated": _now_iso()}},
    )
    return {"share_token": token, "can_edit": can_edit}


@router.delete("/{bid}/share")
async def revoke_share_link(
    bid: str,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, bool]:
    book = await _require_book(db, bid, current_user)
    await db.books.update_one(
        {"_id": book["_id"]},
        {"$set": {"share_token": None, "share_can_edit": False, "updated": _now_iso()}},
    )
    return {"ok": True}


@router.get("/{bid}/export")
async def export_book_backup(
    bid: str,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> StreamingResponse:
    book = await _require_book(db, bid, current_user)
    return await build_book_backup_response(db, book)


@router.get("/{bid}/export-pdf")
async def export_book_pdf(
    bid: str,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> StreamingResponse:
    book = await _require_book(db, bid, current_user)
    return await build_book_pdf_response(db, book)
