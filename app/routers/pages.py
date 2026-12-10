from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.config import settings
from app.db import get_db, parse_object_id
from app.services.uploads import delete_upload_file

router = APIRouter(prefix="/api/pages", tags=["pages"])


@router.delete("/{pid}")
async def delete_page(pid: str, db: Any = Depends(get_db)) -> dict[str, Any]:
    oid = parse_object_id(pid)
    if oid is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid page id")
    page = await db.pages.find_one({"_id": oid})
    if not page:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Page not found")

    if page.get("type") == "image":
        delete_upload_file(page.get("url"), settings.uploads_dir)

    await db.pages.delete_one({"_id": oid})
    return {"ok": True}
