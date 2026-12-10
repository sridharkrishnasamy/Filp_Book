from io import BytesIO
from pathlib import Path

import pymupdf
from PIL import Image

from app.config import settings


def test_books_crud_and_validation(client):
    # Invalid grateful (> 110 chars) rejected with 422
    bad = client.post(
        "/api/books",
        json={"title": "Test", "grateful": "x" * 111},
    )
    assert bad.status_code == 422

    # Create book
    res = client.post(
        "/api/books",
        json={
            "title": "My Personal Diary",
            "author": "Kiran",
            "grateful": "Family and morning coffee",
            "template": "theme:cream",
            "font": "Caveat",
        },
    )
    assert res.status_code == 201
    book = res.json()
    bid = book["id"]
    assert book["title"] == "My Personal Diary"
    assert book["page_count"] == 0

    # List books
    lst = client.get("/api/books")
    assert lst.status_code == 200
    assert len(lst.json()) == 1

    # Patch book
    patch = client.patch(f"/api/books/{bid}", json={"title": "Renamed Diary"})
    assert patch.status_code == 200

    # Get book
    detail = client.get(f"/api/books/{bid}")
    assert detail.status_code == 200
    assert detail.json()["book"]["title"] == "Renamed Diary"

    # Delete book
    deleted = client.delete(f"/api/books/{bid}")
    assert deleted.status_code == 200
    assert client.get(f"/api/books/{bid}").status_code == 404


def test_import_preview_duplicate_prevention_and_manual_entry(client):
    bid = client.post("/api/books", json={"title": "Import Test"}).json()["id"]
    sample_path = Path(__file__).resolve().parents[2] / "sample_diary.txt"
    sample_bytes = sample_path.read_bytes()

    # Preview does not save pages
    prev = client.post(
        f"/api/books/{bid}/import-diary?preview=true",
        files={"file": ("sample_diary.txt", sample_bytes, "text/plain")},
    )
    assert prev.status_code == 200
    assert prev.json()["count"] == 3
    assert client.get(f"/api/books/{bid}").json()["pages"] == []

    # Actual import saves 3 pages
    imp = client.post(
        f"/api/books/{bid}/import-diary",
        files={"file": ("sample_diary.txt", sample_bytes, "text/plain")},
    )
    assert imp.status_code == 200
    assert imp.json()["added"] == 3
    assert any("205" in w for w in imp.json()["warnings"])

    # Duplicate import is prevented by default
    dup = client.post(
        f"/api/books/{bid}/import-diary",
        files={"file": ("sample_diary.txt", sample_bytes, "text/plain")},
    )
    assert dup.status_code == 409

    # Manual diary entry with grateful override
    manual = client.post(
        f"/api/books/{bid}/diary",
        json={"date": "2025-10-26", "text": "Sunday reflection", "grateful": "Quiet Sunday"},
    )
    assert manual.status_code == 201
    assert manual.json()["page"]["date"] == "26/10/2025"
    assert manual.json()["page"]["day"] == 6
    assert manual.json()["page"]["grateful"] == "Quiet Sunday"

    # Invalid manual entry returns 422
    bad_manual = client.post(
        f"/api/books/{bid}/diary",
        json={"date": "2025-10-26", "text": "   "},
    )
    assert bad_manual.status_code == 422


def test_upload_50_page_pdf_image_compression_and_disk_cleanup(client):
    bid = client.post("/api/books", json={"title": "Upload Test"}).json()["id"]

    # Build a 50-page PDF in memory
    pdf_doc = pymupdf.open()
    for i in range(50):
        page = pdf_doc.new_page(width=200, height=260)
        page.insert_text((20, 40), f"Page {i + 1}")
    pdf_bytes = pdf_doc.tobytes()
    pdf_doc.close()

    # Build an oversized image (2400x1800) to verify resize & compression
    img = Image.new("RGB", (2400, 1800), color=(120, 180, 200))
    img_buf = BytesIO()
    img.save(img_buf, format="PNG")
    img_bytes = img_buf.getvalue()

    res = client.post(
        f"/api/books/{bid}/upload",
        files=[
            ("files", ("big50.pdf", pdf_bytes, "application/pdf")),
            ("files", ("large.png", img_bytes, "image/png")),
            ("files", ("notes.txt", b"Paragraph one.\n\nParagraph two.", "text/plain")),
            ("files", ("malware.exe", b"MZ", "application/octet-stream")),
        ],
    )
    assert res.status_code == 200
    body = res.json()
    assert body["added"] == 52  # 50 pdf pages + 1 image + 1 text chunk
    assert any("unsupported" in e.lower() for e in body["errors"])

    pages = client.get(f"/api/books/{bid}").json()["pages"]
    assert len(pages) == 52
    uploaded_files = list(settings.uploads_dir.iterdir())
    assert len(uploaded_files) == 51

    # Check oversized image was resized to <= max_image_dim
    img_page = pages[50]
    saved_img_name = img_page["url"].removeprefix("/uploads/")
    with Image.open(settings.uploads_dir / saved_img_name) as saved_im:
        assert max(saved_im.size) <= settings.max_image_dim

    # Deleting a page removes its file from disk
    del_page = client.delete(f"/api/pages/{img_page['id']}")
    assert del_page.status_code == 200
    assert not (settings.uploads_dir / saved_img_name).exists()

    # Deleting the book removes all remaining uploaded files from disk
    del_book = client.delete(f"/api/books/{bid}")
    assert del_book.status_code == 200
    assert list(settings.uploads_dir.iterdir()) == []


def test_templates_and_docs(client):
    tpl = client.get("/api/templates")
    assert tpl.status_code == 200
    assert "theme:cream" in tpl.json()

    docs = client.get("/docs")
    assert docs.status_code == 200
