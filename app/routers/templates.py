from fastapi import APIRouter

from app.config import settings
from app.services.uploads import IMG_EXT

router = APIRouter(prefix="/api/templates", tags=["templates"])

THEMES = ["cream", "classic", "night", "pastel", "grid"]


@router.get("")
async def list_templates() -> list[str]:
    items = [f"theme:{t}" for t in THEMES]
    if settings.templates_dir.is_dir():
        files = sorted(
            p.name
            for p in settings.templates_dir.iterdir()
            if p.is_file() and p.suffix.lstrip(".").lower() in IMG_EXT
        )
        items.extend(f"img:{name}" for name in files)
    return items
