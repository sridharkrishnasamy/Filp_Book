"""
Purpose: FastAPI application entry point configuring lifespan, CORS, routers, static mounts, health, storage, and shared endpoints.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.db import close_db, connect_db, get_db
from app.routers import books, pages, shared, stt, templates
from app.schemas import StorageStatsOut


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
app.include_router(shared.router)
app.include_router(stt.router)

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


if settings.frontend_dist_dir.is_dir():
    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str) -> FileResponse:
        if full_path.startswith(("api/", "uploads/", "templates/")) or full_path in {
            "api",
            "docs",
            "redoc",
            "openapi.json",
        }:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
        dist_root = settings.frontend_dist_dir.resolve()
        candidate = (dist_root / full_path.lstrip("/")).resolve()
        if candidate.is_file() and dist_root in candidate.parents:
            return FileResponse(candidate)
        index_html = dist_root / "index.html"
        if index_html.is_file():
            return FileResponse(index_html)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not found")
