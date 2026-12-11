"""
Purpose: Handle PDF rendering (up to 60 pages), image resizing/compression, text chunking, and disk file cleanup.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

from io import BytesIO
from pathlib import Path
import re
from typing import Any
import uuid

from fastapi import UploadFile
from docx import Document
import pymupdf
from PIL import Image, UnidentifiedImageError

from app.config import settings

IMG_EXT = {"png", "jpg", "jpeg", "webp", "gif"}
TEXT_EXT = {"txt", "md", "docx"}


def chunk_text(text: str, size: int = 850) -> list[str]:
    """Split plain text or markdown into page-sized chunks preserving paragraphs."""
    out: list[str] = []
    cur = ""
    for para in re.split(r"\n\s*\n", text.strip()):
        while len(para) > size:
            cut = para.rfind(" ", 0, size)
            if cut <= 0:
                cut = size
            combined = (cur + "\n\n" + para[:cut]).strip() if cur else para[:cut].strip()
            if combined:
                out.append(combined)
            cur = ""
            para = para[cut:].lstrip()
        if len(cur) + len(para) > size and cur:
            out.append(cur.strip())
            cur = ""
        cur += ("\n\n" if cur else "") + para
    if cur.strip():
        out.append(cur.strip())
    return out


def _save_compressed_image(data: bytes, uploads_dir: Path, ext: str) -> str:
    """Validate image dimensions, resize if oversized, compress and save to uploads_dir."""
    try:
        with Image.open(BytesIO(data)) as img:
            img.verify()
        with Image.open(BytesIO(data)) as img:
            max_dim = settings.max_image_dim
            if img.width > max_dim or img.height > max_dim:
                img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            if ext in {"jpg", "jpeg"} or img.mode == "RGB":
                filename = f"{uuid.uuid4().hex}.jpg"
                rgb = img.convert("RGB") if img.mode != "RGB" else img
                rgb.save(uploads_dir / filename, format="JPEG", quality=85, optimize=True)
            elif ext == "webp":
                filename = f"{uuid.uuid4().hex}.webp"
                img.save(uploads_dir / filename, format="WEBP", quality=85, method=4)
            else:
                filename = f"{uuid.uuid4().hex}.png"
                img.save(uploads_dir / filename, format="PNG", optimize=True)
            return filename
    except (UnidentifiedImageError, OSError) as exc:
        raise ValueError(f"Invalid or corrupted image: {exc}") from exc


async def save_image_bytes(data: bytes, target_dir: Path, ext: str) -> str:
    """Validate, resize, compress and save an image into target_dir, returning filename."""
    target_dir.mkdir(parents=True, exist_ok=True)
    return _save_compressed_image(data, target_dir, ext)


async def process_uploaded_files(
    files: list[UploadFile],
    uploads_dir: Path,
) -> tuple[list[dict[str, Any]], list[str], list[str]]:
    """Process uploaded PDF, image, and text files into page documents.

    Returns (docs, warnings, errors).
    """
    docs: list[dict[str, Any]] = []
    warnings: list[str] = []
    errors: list[str] = []

    uploads_dir.mkdir(parents=True, exist_ok=True)

    for upload in files:
        filename = upload.filename or "unnamed"
        ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

        if ext not in IMG_EXT and ext not in TEXT_EXT and ext != "pdf":
            errors.append(f"{filename}: unsupported file type")
            continue

        data = await upload.read()
        if not data:
            errors.append(f"{filename}: file is empty")
            continue
        if len(data) > settings.max_upload_file_bytes:
            mb = settings.max_upload_file_bytes // (1024 * 1024)
            errors.append(f"{filename}: exceeds {mb} MB file size limit")
            continue

        if ext == "pdf":
            try:
                with pymupdf.open(stream=data, filetype="pdf") as pdf:
                    total_pages = len(pdf)
                    if total_pages > settings.max_pdf_pages:
                        warnings.append(
                            f"{filename}: only the first {settings.max_pdf_pages} of {total_pages} pages were imported"
                        )
                    for i, page in enumerate(pdf):
                        if i >= settings.max_pdf_pages:
                            break
                        pix = page.get_pixmap(dpi=115)
                        out_name = f"{uuid.uuid4().hex}.jpg"
                        with Image.frombytes("RGB", [pix.width, pix.height], pix.samples) as im:
                            if im.width > settings.max_image_dim or im.height > settings.max_image_dim:
                                im.thumbnail(
                                    (settings.max_image_dim, settings.max_image_dim),
                                    Image.Resampling.LANCZOS,
                                )
                            im.save(uploads_dir / out_name, format="JPEG", quality=85, optimize=True)
                        docs.append({"type": "image", "url": f"/uploads/{out_name}"})
            except Exception:
                errors.append(f"{filename}: could not read PDF file")

        elif ext in IMG_EXT:
            try:
                out_name = _save_compressed_image(data, uploads_dir, ext)
                docs.append({"type": "image", "url": f"/uploads/{out_name}"})
            except ValueError as exc:
                errors.append(f"{filename}: {exc}")

        elif ext in TEXT_EXT:
            if ext == "docx":
                try:
                    word_doc = Document(BytesIO(data))
                    decoded = "\n".join(p.text for p in word_doc.paragraphs)
                except Exception:
                    errors.append(f"{filename}: could not read .docx file")
                    continue
            else:
                decoded = data.decode("utf-8-sig", errors="replace")
            chunks = chunk_text(decoded)
            if not chunks:
                warnings.append(f"{filename}: no text content found")
            for chunk in chunks:
                docs.append({"type": "text", "text": chunk})

    return docs, warnings, errors


def delete_upload_file(url: str | None, uploads_dir: Path) -> None:
    """Delete a local /uploads/<file> from disk safely if it exists."""
    if not url or not url.startswith("/uploads/"):
        return
    name = url.removeprefix("/uploads/").strip("/")
    if not name or "/" in name or "\\" in name:
        return
    target = (uploads_dir / name).resolve()
    base = uploads_dir.resolve()
    if target.parent == base and target.is_file():
        target.unlink(missing_ok=True)
