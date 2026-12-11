"""
Purpose: FastAPI application entry point configuring lifespan, CORS, routers, static mounts, health, storage, and shared endpoints.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.db import close_db, connect_db, get_db, serialize_doc
from app.routers import books, pages, templates
from app.schemas import BookDetailOut, StorageStatsOut


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await connect_db()
    try:
        yield
    finally:
        await close_db()


app = FastAPI(title="Flipbook Diary API", version="0.2.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(books.router)
app.include_router(pages.router)
app.include_router(templates.router)

settings.uploads_dir.mkdir(parents=True, exist_ok=True)
settings.templates_dir.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(settings.uploads_dir)), name="uploads")
app.mount("/templates", StaticFiles(directory=str(settings.templates_dir)), name="templates")


@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/storage", response_model=StorageStatsOut)
async def get_storage_stats(db: Any = Depends(get_db)) -> dict[str, int]:
    uploads_bytes = sum(
        p.stat().st_size
        for p in settings.uploads_dir.rglob("*")
        if p.is_file() and p.name != ".gitkeep"
    )
    books_count = await db.books.count_documents({})
    pages_count = await db.pages.count_documents({"deleted": {"$ne": True}})

    db_bytes = 0
    if hasattr(db, "command"):
        try:
            stats = await db.command("dbStats")
            db_bytes = int(stats.get("dataSize", 0))
        except Exception:
            db_bytes = 0

    return {
        "uploads_bytes": uploads_bytes,
        "db_bytes": db_bytes,
        "total_bytes": uploads_bytes + db_bytes,
        "limit_bytes": 512 * 1024 * 1024,
        "books_count": books_count,
        "pages_count": pages_count,
    }


@app.get("/api/shared/{token}", response_model=BookDetailOut)
async def get_shared_book(token: str, db: Any = Depends(get_db)) -> dict[str, Any]:
    book = await db.books.find_one({"share_token": token})
    if not book:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Shared diary not found"
        )
    book_pages = (
        await db.pages.find({"book_id": book["_id"], "deleted": {"$ne": True}})
        .sort("_id", 1)
        .to_list(length=2000)
    )
    book_out = serialize_doc(book)
    book_out.pop("imported_hashes", None)
    book_out["page_count"] = len(book_pages)
    return {
        "book": book_out,
        "pages": [serialize_doc(p) for p in book_pages],
    }
