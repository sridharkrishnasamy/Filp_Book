"""
Purpose: FastAPI router for shared diary links supporting read-only viewing and token-scoped editing when enabled.
Current Status: Complete and verified with pytest.
Updated: 2026-12-12
"""

from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import StreamingResponse

from app.db import get_db, parse_object_id, serialize_doc
from app.routers.books import (
    _clean_book_out,
    apply_book_update,
    build_book_backup_response,
    build_book_pdf_response,
    create_diary_page,
)
from app.routers.pages import (
    apply_page_update,
    delete_page_photo,
    perform_delete_page,
    perform_restore_page,
    save_page_photo,
)
from app.schemas import BookDetailOut, BookUpdate, DiaryEntryCreate, PageUpdate

router = APIRouter(prefix="/api/shared", tags=["shared"])


async def _require_shared_book(
    db: Any, token: str, require_edit: bool = False
) -> dict[str, Any]:
    book = await db.books.find_one({"share_token": token})
    if not book:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Shared diary not found"
        )
    if require_edit and not book.get("share_can_edit", False):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This shared link is read-only",
        )
    return book


async def _require_shared_page(
    db: Any, book: dict[str, Any], pid: str
) -> dict[str, Any]:
    oid = parse_object_id(pid)
    if oid is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid page id")
    page = await db.pages.find_one({"_id": oid, "book_id": book["_id"]})
    if not page:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page not found")
    return page


@router.get("/{token}", response_model=BookDetailOut)
async def get_shared_book(token: str, db: Any = Depends(get_db)) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=False)
    book_pages = (
        await db.pages.find({"book_id": book["_id"], "deleted": {"$ne": True}})
        .sort("_id", 1)
        .to_list(length=2000)
    )
    return {
        "book": _clean_book_out(book, len(book_pages)),
        "pages": [serialize_doc(p) for p in book_pages],
    }


@router.patch("/{token}")
async def update_shared_book(
    token: str, payload: BookUpdate, db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=True)
    return await apply_book_update(db, book, payload)


@router.post("/{token}/diary", status_code=status.HTTP_201_CREATED)
async def add_shared_diary_entry(
    token: str, payload: DiaryEntryCreate, db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=True)
    return await create_diary_page(db, book, payload)


@router.patch("/{token}/pages/{pid}")
async def update_shared_page(
    token: str, pid: str, payload: PageUpdate, db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=True)
    page = await _require_shared_page(db, book, pid)
    return await apply_page_update(db, page, payload)


@router.post("/{token}/pages/{pid}/photo")
async def attach_shared_page_photo(
    token: str, pid: str, file: UploadFile = File(...), db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=True)
    page = await _require_shared_page(db, book, pid)
    return await save_page_photo(db, page, file)


@router.delete("/{token}/pages/{pid}/photo")
async def remove_shared_page_photo(
    token: str,
    pid: str,
    photo_url: str | None = Query(default=None),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=True)
    page = await _require_shared_page(db, book, pid)
    return await delete_page_photo(db, page, photo_url=photo_url)


@router.delete("/{token}/pages/{pid}")
async def delete_shared_page(
    token: str, pid: str, soft: bool = Query(default=False), db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=True)
    page = await _require_shared_page(db, book, pid)
    return await perform_delete_page(db, page, soft=soft)


@router.post("/{token}/pages/{pid}/restore")
async def restore_shared_page(
    token: str, pid: str, db: Any = Depends(get_db)
) -> dict[str, Any]:
    book = await _require_shared_book(db, token, require_edit=True)
    page = await _require_shared_page(db, book, pid)
    return await perform_restore_page(db, page)


@router.get("/{token}/export")
async def export_shared_backup(token: str, db: Any = Depends(get_db)) -> StreamingResponse:
    book = await _require_shared_book(db, token, require_edit=False)
    return await build_book_backup_response(db, book)


@router.get("/{token}/export-pdf")
async def export_shared_pdf(token: str, db: Any = Depends(get_db)) -> StreamingResponse:
    book = await _require_shared_book(db, token, require_edit=False)
    return await build_book_pdf_response(db, book)
