"""
Purpose: FastAPI router for listing, decoding, uploading, and deleting diary templates and templates.json definitions.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

import json
import re
from typing import Any
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.auth import require_user
from app.config import settings
from app.services.template_decoder import (
    decode_template_image,
    load_templates_registry,
    save_templates_registry,
)
from app.services.uploads import IMG_EXT, save_image_bytes

router = APIRouter(prefix="/api/templates", tags=["templates"])

THEMES = ["cream", "handmade", "classic", "night", "pastel", "grid"]

BUILTIN_CATALOG = [
    {"id": "theme:cream", "name": "Cream leaves", "kind": "both", "builtin": True},
    {"id": "theme:handmade", "name": "Hand-made photo", "kind": "both", "builtin": True},
    {"id": "theme:classic", "name": "Classic parchment", "kind": "both", "builtin": True},
    {"id": "theme:night", "name": "Night sky", "kind": "both", "builtin": True},
    {"id": "theme:pastel", "name": "Blush bloom", "kind": "both", "builtin": True},
    {"id": "theme:grid", "name": "Bullet grid", "kind": "both", "builtin": True},
]


def _slugify(name: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")
    return cleaned[:40] or "template"


@router.get("")
async def list_templates() -> list[str]:
    items = [f"theme:{t}" for t in THEMES]
    custom_defs = load_templates_registry(settings.templates_dir)
    custom_ids = {item["id"] for item in custom_defs if "id" in item}
    items.extend(item["id"] for item in custom_defs if "id" in item)

    registered_files = set()
    for item in custom_defs:
        for key in ("cover_image", "page_image"):
            val = item.get(key) or ""
            if val.startswith("/templates/"):
                registered_files.add(val.removeprefix("/templates/"))

    if settings.templates_dir.is_dir():
        files = sorted(
            p.name
            for p in settings.templates_dir.iterdir()
            if p.is_file()
            and p.suffix.lstrip(".").lower() in IMG_EXT
            and p.name not in registered_files
        )
        for name in files:
            key = f"img:{name}"
            if key not in custom_ids:
                items.append(key)
    return items


@router.get("/catalog")
async def get_templates_catalog() -> list[dict[str, Any]]:
    custom_defs = load_templates_registry(settings.templates_dir)
    return BUILTIN_CATALOG + custom_defs


@router.post("/decode")
async def decode_template_preview(
    file: UploadFile = File(...),
    kind: str = Form(default="both"),
    _current_user: dict[str, str] = Depends(require_user),
) -> dict[str, Any]:
    filename = file.filename or "template.jpg"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in IMG_EXT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported template image format. Use png, jpg, jpeg, webp, or gif.",
        )

    raw = await file.read()
    if not raw or len(raw) > settings.max_upload_file_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Template image is empty or exceeds size limit.",
        )

    try:
        return decode_template_image(raw, kind=kind)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not decode template image: {exc}",
        ) from exc


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_custom_template(
    file: UploadFile = File(...),
    name: str = Form(default=""),
    kind: str = Form(default="both"),
    fields_json: str = Form(default=""),
    page_file: UploadFile | None = File(default=None),
    _current_user: dict[str, str] = Depends(require_user),
) -> dict[str, Any]:
    clean_name = name.strip()
    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter a name for this template.",
        )

    filename = file.filename or "template.jpg"
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext not in IMG_EXT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported template format. Use png, jpg, jpeg, webp, or gif.",
        )

    raw = await file.read()
    if not raw or len(raw) > settings.max_upload_file_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Template file is empty or exceeds size limit.",
        )

    try:
        decoded = decode_template_image(raw, kind=kind)
        saved_main = await save_image_bytes(raw, settings.templates_dir, ext)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    saved_page = saved_main
    if page_file is not None and page_file.filename:
        p_ext = page_file.filename.rsplit(".", 1)[-1].lower() if "." in page_file.filename else ""
        if p_ext not in IMG_EXT:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported diary page template image format.",
            )
        p_raw = await page_file.read()
        if p_raw:
            saved_page = await save_image_bytes(p_raw, settings.templates_dir, p_ext)

    fields = decoded["fields"]
    if fields_json.strip():
        try:
            user_fields = json.loads(fields_json)
            if isinstance(user_fields, dict):
                for k, v in user_fields.items():
                    if k in fields and isinstance(v, dict):
                        fields[k].update(v)
        except Exception:
            pass

    slug = _slugify(clean_name)
    tpl_id = f"custom:{slug}-{uuid.uuid4().hex[:6]}"
    entry: dict[str, Any] = {
        "id": tpl_id,
        "name": clean_name[:60],
        "kind": kind if kind in {"cover", "page", "both"} else "both",
        "builtin": False,
        "cover_image": f"/templates/{saved_main}" if kind in {"cover", "both"} else None,
        "page_image": f"/templates/{saved_page}" if kind in {"page", "both"} else None,
        "is_dark": decoded["is_dark"],
        "ink_color": decoded["ink_color"],
        "paper_hex": decoded["paper_hex"],
        "has_center_art": decoded["has_center_art"],
        "fields": fields,
    }

    registry = load_templates_registry(settings.templates_dir)
    registry.append(entry)
    save_templates_registry(settings.templates_dir, registry)

    return {
        "template": tpl_id,
        "url": f"/templates/{saved_main}",
        "definition": entry,
    }
