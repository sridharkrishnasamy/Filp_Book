"""
Purpose: FastAPI router for updating entries, attaching/removing entry photos, soft/hard deleting pages, and restoring deleted entries.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

import datetime as dt
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from app.auth import book_belongs_to_user, require_user
from app.config import settings
from app.db import get_db, parse_object_id, serialize_doc
from app.schemas import PageUpdate
from app.services.uploads import IMG_EXT, delete_upload_file, save_image_bytes

router = APIRouter(
    prefix="/api/pages",
    tags=["pages"],
    dependencies=[Depends(require_user)],
)


def _now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def _parse_page_date(raw_date: str) -> dt.date:
    for fmt in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return dt.datetime.strptime(raw_date.strip(), fmt).date()
        except ValueError:
            continue
    raise HTTPException(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        detail="Invalid date format. Expected DD/MM/YYYY or YYYY-MM-DD.",
    )


async def _require_page(
    db: Any, pid: str, current_user: dict[str, str]
) -> dict[str, Any]:
    oid = parse_object_id(pid)
    if oid is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid page id")
    page = await db.pages.find_one({"_id": oid})
    if not page:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page not found")
    parent_book = await db.books.find_one({"_id": page["book_id"]})
    if not parent_book or not book_belongs_to_user(parent_book, current_user["id"]):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this page",
        )
    return page


async def apply_page_update(
    db: Any, page: dict[str, Any], payload: PageUpdate
) -> dict[str, Any]:
    data = payload.model_dump(exclude_unset=True)
    upd: dict[str, Any] = {}

    if "date" in data:
        if data["date"] is None or not str(data["date"]).strip():
            upd["date"] = None
        else:
            parsed = _parse_page_date(data["date"])
            upd["date"] = parsed.strftime("%d/%m/%Y")
            if "day" not in data and not payload.clear_day:
                upd["day"] = parsed.weekday()

    if payload.clear_day:
        upd["day"] = None
    elif "day" in data:
        upd["day"] = data["day"]

    if "text" in data and data["text"] is not None:
        upd["text"] = data["text"]
    if "mood" in data:
        upd["mood"] = data["mood"] or None
    if "weather" in data:
        upd["weather"] = data["weather"] or None
    if "grateful" in data:
        cleaned_grat = (data["grateful"] or "").strip()
        upd["grateful"] = cleaned_grat or None

    if upd:
        await db.pages.update_one({"_id": page["_id"]}, {"$set": upd})
        await db.books.update_one(
            {"_id": page["book_id"]}, {"$set": {"updated": _now_iso()}}
        )

    fresh = await db.pages.find_one({"_id": page["_id"]})
    return {"ok": True, "page": serialize_doc(fresh)}


MAX_ENTRY_PHOTOS = 3


def get_page_photos(page: dict[str, Any]) -> list[str]:
    urls = [u for u in (page.get("photo_urls") or []) if isinstance(u, str) and u]
    legacy = page.get("photo_url")
    if legacy and legacy not in urls:
        urls.insert(0, legacy)
    return urls[:MAX_ENTRY_PHOTOS]


async def save_page_photo(
    db: Any, page: dict[str, Any], file: UploadFile
) -> dict[str, Any]:
    existing = get_page_photos(page)
    if len(existing) >= MAX_ENTRY_PHOTOS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Maximum of {MAX_ENTRY_PHOTOS} images per entry allowed.",
        )

    filename = file.filename or "photo.jpg"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in IMG_EXT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported photo format. Use png, jpg, jpeg, webp, or gif.",
        )

    raw = await file.read()
    if not raw or len(raw) > settings.max_upload_file_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Photo is empty or exceeds size limit.",
        )

    try:
        out_name = await save_image_bytes(raw, settings.uploads_dir, ext)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    photo_url = f"/uploads/{out_name}"
    next_urls = [*existing, photo_url]
    await db.pages.update_one(
        {"_id": page["_id"]},
        {"$set": {"photo_urls": next_urls, "photo_url": next_urls[0]}},
    )
    await db.books.update_one({"_id": page["book_id"]}, {"$set": {"updated": _now_iso()}})
    fresh = await db.pages.find_one({"_id": page["_id"]})
    return {"ok": True, "page": serialize_doc(fresh)}


async def delete_page_photo(
    db: Any, page: dict[str, Any], photo_url: str | None = None
) -> dict[str, Any]:
    existing = get_page_photos(page)
    if photo_url:
        if photo_url in existing:
            delete_upload_file(photo_url, settings.uploads_dir)
        next_urls = [u for u in existing if u != photo_url]
    else:
        for url in existing:
            delete_upload_file(url, settings.uploads_dir)
        next_urls = []

    await db.pages.update_one(
        {"_id": page["_id"]},
        {"$set": {"photo_urls": next_urls, "photo_url": next_urls[0] if next_urls else None}},
    )
    await db.books.update_one({"_id": page["book_id"]}, {"$set": {"updated": _now_iso()}})
    fresh = await db.pages.find_one({"_id": page["_id"]})
    return {"ok": True, "page": serialize_doc(fresh)}


async def perform_delete_page(
    db: Any, page: dict[str, Any], soft: bool = False
) -> dict[str, Any]:
    if soft:
        await db.pages.update_one({"_id": page["_id"]}, {"$set": {"deleted": True}})
        await db.books.update_one(
            {"_id": page["book_id"]}, {"$set": {"updated": _now_iso()}}
        )
        return {"ok": True, "soft_deleted": True}

    if page.get("type") == "image":
        delete_upload_file(page.get("url"), settings.uploads_dir)
    for url in get_page_photos(page):
        delete_upload_file(url, settings.uploads_dir)

    await db.pages.delete_one({"_id": page["_id"]})
    await db.books.update_one(
        {"_id": page["book_id"]}, {"$set": {"updated": _now_iso()}}
    )
    return {"ok": True, "soft_deleted": False}


async def perform_restore_page(db: Any, page: dict[str, Any]) -> dict[str, Any]:
    await db.pages.update_one({"_id": page["_id"]}, {"$set": {"deleted": False}})
    await db.books.update_one(
        {"_id": page["book_id"]}, {"$set": {"updated": _now_iso()}}
    )
    fresh = await db.pages.find_one({"_id": page["_id"]})
    return {"ok": True, "page": serialize_doc(fresh)}


@router.patch("/{pid}")
async def update_page(
    pid: str,
    payload: PageUpdate,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    page = await _require_page(db, pid, current_user)
    return await apply_page_update(db, page, payload)


@router.post("/{pid}/photo")
async def attach_page_photo(
    pid: str,
    file: UploadFile = File(...),
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    page = await _require_page(db, pid, current_user)
    return await save_page_photo(db, page, file)


@router.delete("/{pid}/photo")
async def remove_page_photo(
    pid: str,
    photo_url: str | None = Query(default=None),
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    page = await _require_page(db, pid, current_user)
    return await delete_page_photo(db, page, photo_url=photo_url)


@router.delete("/{pid}")
async def delete_page(
    pid: str,
    soft: bool = Query(default=False),
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    page = await _require_page(db, pid, current_user)
    return await perform_delete_page(db, page, soft=soft)


@router.post("/{pid}/restore")
async def restore_page(
    pid: str,
    current_user: dict[str, str] = Depends(require_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    page = await _require_page(db, pid, current_user)
    return await perform_restore_page(db, page)
