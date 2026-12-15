"""
Purpose: Integration tests for all FastAPI endpoints (books, pages, imports, uploads, photos, sharing, export, storage, templates).
Current Status: Complete (9/9 backend tests passing).
Updated: 2026-12-11
"""

from io import BytesIO
from pathlib import Path

from docx import Document
import pymupdf
from PIL import Image, ImageDraw

from app.config import settings


def test_books_crud_and_validation(client):
    # Invalid grateful (> 110 chars) rejected with 422
    bad = client.post(
        "/api/books",
        json={"title": "Test", "author": "Kiran", "grateful": "x" * 111},
    )
    assert bad.status_code == 422

    # Missing or blank author rejected with 422 (required field)
    no_author = client.post(
        "/api/books",
        json={"title": "Test", "author": "   "},
    )
    assert no_author.status_code == 422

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
    assert book["font_size"] == "normal"
    assert book["cover_font_size"] == "large"
    assert book["back_text"] == "The End"
    assert book["back_font_size"] == "large"

    # List books
    lst = client.get("/api/books")
    assert lst.status_code == 200
    assert len(lst.json()) == 1

    # Patch book (including font_size, cover_font_size & dynamic back cover)
    patch = client.patch(
        f"/api/books/{bid}",
        json={
            "title": "Renamed Diary",
            "font_size": "large",
            "cover_font_size": "xl",
            "back_text": "To be continued...",
        },
    )
    assert patch.status_code == 200

    # Get book
    detail = client.get(f"/api/books/{bid}")
    assert detail.status_code == 200
    assert detail.json()["book"]["title"] == "Renamed Diary"
    assert detail.json()["book"]["font_size"] == "large"
    assert detail.json()["book"]["cover_font_size"] == "xl"
    assert detail.json()["book"]["back_text"] == "To be continued..."
    assert detail.json()["book"]["back_font_size"] == "xl"

    # Delete book
    deleted = client.delete(f"/api/books/{bid}")
    assert deleted.status_code == 200
    assert client.get(f"/api/books/{bid}").status_code == 404


def test_import_preview_duplicate_prevention_and_manual_entry(client):
    bid = client.post("/api/books", json={"title": "Import Test", "author": "Priya"}).json()["id"]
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

    # Invalid manual date format still returns 422
    bad_manual = client.post(
        f"/api/books/{bid}/diary",
        json={"date": "not-a-date", "text": "Valid body"},
    )
    assert bad_manual.status_code == 422


def test_empty_and_blank_pages_can_be_saved_edited_and_exported(client):
    bid = client.post("/api/books", json={"title": "Blank Book", "author": "Sriii"}).json()["id"]

    # Dated empty entry can be created
    empty_dated = client.post(
        f"/api/books/{bid}/diary",
        json={"date": "2025-10-27", "text": ""},
    )
    assert empty_dated.status_code == 201
    assert empty_dated.json()["page"]["date"] == "27/10/2025"
    assert empty_dated.json()["page"]["text"] == ""

    # Undated blank page can be created
    empty_blank = client.post(
        f"/api/books/{bid}/diary",
        json={"date": "", "day": None, "text": "   "},
    )
    assert empty_blank.status_code == 201
    blank_id = empty_blank.json()["page"]["id"]
    assert empty_blank.json()["page"]["date"] is None
    assert empty_blank.json()["page"]["text"] == ""

    # User can export a book containing empty pages as PDF cleanly
    pdf_res = client.get(f"/api/books/{bid}/export-pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.content[:4] == b"%PDF"

    # User can write into the empty page later
    filled = client.patch(
        f"/api/pages/{blank_id}",
        json={"date": "28/10/2025", "text": "Written **later** on blank page"},
    )
    assert filled.status_code == 200
    assert filled.json()["page"]["date"] == "28/10/2025"
    assert filled.json()["page"]["text"] == "Written **later** on blank page"

    # Exporting PDF with bold text & xl font size succeeds cleanly
    client.patch(f"/api/books/{bid}", json={"font_size": "xl"})
    bold_pdf = client.get(f"/api/books/{bid}/export-pdf")
    assert bold_pdf.status_code == 200
    assert bold_pdf.content[:4] == b"%PDF"

    # Can also clear existing page text back to empty
    cleared = client.patch(f"/api/pages/{blank_id}", json={"text": "   ", "date": ""})
    assert cleared.status_code == 200
    assert cleared.json()["page"]["text"] == ""
    assert cleared.json()["page"]["date"] is None

    # Invalid manual date format still returns 422
    bad_manual = client.post(
        f"/api/books/{bid}/diary",
        json={"date": "not-a-date", "text": "Valid body"},
    )
    assert bad_manual.status_code == 422


def test_upload_50_page_pdf_image_compression_and_disk_cleanup(client):
    bid = client.post("/api/books", json={"title": "Upload Test", "author": "Priya"}).json()["id"]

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
    assert "theme:handmade" in tpl.json()

    docs = client.get("/docs")
    assert docs.status_code == 200


def test_edit_page_soft_delete_photo_share_export_and_storage(client):
    bid = client.post(
        "/api/books",
        json={"title": "Mockup Journal", "author": "Priya", "grateful": "Morning tea"},
    ).json()["id"]

    # Search filter works
    assert len(client.get("/api/books?q=mockup").json()) == 1
    assert len(client.get("/api/books?q=nonexistent").json()) == 0

    # Add diary entry with mood and weather
    created = client.post(
        f"/api/books/{bid}/diary",
        json={
            "date": "2025-10-23",
            "text": "Initial text",
            "mood": "happy",
            "weather": "sunny",
        },
    )
    assert created.status_code == 201
    pid = created.json()["page"]["id"]
    assert created.json()["page"]["mood"] == "happy"
    assert created.json()["page"]["weather"] == "sunny"

    # Edit page (date, day, text, mood, weather)
    patched = client.patch(
        f"/api/pages/{pid}",
        json={"date": "24/10/2025", "text": "Updated diary text", "mood": "calm", "weather": "rainy"},
    )
    assert patched.status_code == 200
    assert patched.json()["page"]["date"] == "24/10/2025"
    assert patched.json()["page"]["day"] == 4
    assert patched.json()["page"]["text"] == "Updated diary text"
    assert patched.json()["page"]["mood"] == "calm"
    assert patched.json()["page"]["weather"] == "rainy"

    # Attach up to 3 photos to entry, enforce limit of 3, and delete a single photo
    img = Image.new("RGB", (300, 300), color=(200, 150, 120))
    buf = BytesIO()
    img.save(buf, format="JPEG")
    photo_bytes = buf.getvalue()

    photo_res = client.post(
        f"/api/pages/{pid}/photo",
        files={"file": ("entry.jpg", photo_bytes, "image/jpeg")},
    )
    assert photo_res.status_code == 200
    assert photo_res.json()["page"]["photo_url"].startswith("/uploads/")
    assert len(photo_res.json()["page"]["photo_urls"]) == 1

    photo_res_2 = client.post(
        f"/api/pages/{pid}/photo",
        files={"file": ("entry2.jpg", photo_bytes, "image/jpeg")},
    )
    assert photo_res_2.status_code == 200
    assert len(photo_res_2.json()["page"]["photo_urls"]) == 2

    photo_res_3 = client.post(
        f"/api/pages/{pid}/photo",
        files={"file": ("entry3.jpg", photo_bytes, "image/jpeg")},
    )
    assert photo_res_3.status_code == 200
    urls_three = photo_res_3.json()["page"]["photo_urls"]
    assert len(urls_three) == 3
    assert photo_res_3.json()["page"]["photo_url"] == urls_three[0]

    photo_res_4 = client.post(
        f"/api/pages/{pid}/photo",
        files={"file": ("entry4.jpg", photo_bytes, "image/jpeg")},
    )
    assert photo_res_4.status_code == 400

    del_one = client.delete(f"/api/pages/{pid}/photo", params={"photo_url": urls_three[1]})
    assert del_one.status_code == 200
    assert len(del_one.json()["page"]["photo_urls"]) == 2
    assert del_one.json()["page"]["photo_url"] == urls_three[0]

    # Soft delete and restore (Undo)
    soft_del = client.delete(f"/api/pages/{pid}?soft=true")
    assert soft_del.status_code == 200
    assert client.get(f"/api/books/{bid}").json()["pages"] == []

    restored = client.post(f"/api/pages/{pid}/restore")
    assert restored.status_code == 200
    assert len(client.get(f"/api/books/{bid}").json()["pages"]) == 1

    # Share token + read-only enforcement + editable toggle + revoke
    share = client.post(f"/api/books/{bid}/share")
    assert share.status_code == 200
    token = share.json()["share_token"]
    assert share.json()["can_edit"] is False

    shared_detail = client.get(f"/api/shared/{token}")
    assert shared_detail.status_code == 200
    assert shared_detail.json()["book"]["title"] == "Mockup Journal"
    assert shared_detail.json()["book"]["share_can_edit"] is False

    # Read-only link must block shared edits
    blocked = client.patch(f"/api/shared/{token}", json={"title": "Hacked"})
    assert blocked.status_code == 403

    # Enable edit permission on the same share link
    share_edit = client.post(f"/api/books/{bid}/share", json={"can_edit": True})
    assert share_edit.status_code == 200
    assert share_edit.json()["share_token"] == token
    assert share_edit.json()["can_edit"] is True

    shared_patch_book = client.patch(
        f"/api/shared/{token}",
        json={"title": "Shared Edited Journal"},
    )
    assert shared_patch_book.status_code == 200
    assert client.get(f"/api/shared/{token}").json()["book"]["title"] == "Shared Edited Journal"

    shared_add = client.post(
        f"/api/shared/{token}/diary",
        json={"date": "25/10/2025", "text": "Shared entry added"},
    )
    assert shared_add.status_code == 201
    shared_pid = shared_add.json()["page"]["id"]

    shared_edit_page = client.patch(
        f"/api/shared/{token}/pages/{shared_pid}",
        json={"text": "Shared entry edited"},
    )
    assert shared_edit_page.status_code == 200
    assert shared_edit_page.json()["page"]["text"] == "Shared entry edited"

    shared_soft_del = client.delete(f"/api/shared/{token}/pages/{shared_pid}?soft=true")
    assert shared_soft_del.status_code == 200
    shared_restore = client.post(f"/api/shared/{token}/pages/{shared_pid}/restore")
    assert shared_restore.status_code == 200
    client.delete(f"/api/shared/{token}/pages/{shared_pid}")

    # Restore original title for subsequent checks
    client.patch(f"/api/shared/{token}", json={"title": "Mockup Journal"})

    revoke = client.delete(f"/api/books/{bid}/share")
    assert revoke.status_code == 200
    assert client.get(f"/api/shared/{token}").status_code == 404

    # Export ZIP backup
    exp = client.get(f"/api/books/{bid}/export")
    assert exp.status_code == 200
    assert exp.headers["content-type"] == "application/zip"

    # Export multi-page PDF
    pdf_exp = client.get(f"/api/books/{bid}/export-pdf")
    assert pdf_exp.status_code == 200
    assert pdf_exp.headers["content-type"] == "application/pdf"
    assert pdf_exp.content[:4] == b"%PDF"

    # Storage stats & custom template upload
    st = client.get("/api/storage")
    assert st.status_code == 200
    assert st.json()["books_count"] == 1
    assert st.json()["uploads_bytes"] > 0

    # Verify template decode & named custom upload
    img_art = Image.new("RGB", (300, 400), color=(248, 242, 228))
    draw = ImageDraw.Draw(img_art)
    draw.rectangle([70, 140, 230, 210], fill=(74, 54, 38))  # simulated center title art
    art_buf = BytesIO()
    img_art.save(art_buf, format="PNG")

    dec = client.post(
        "/api/templates/decode",
        files={"file": ("floral.png", art_buf.getvalue(), "image/png")},
        data={"kind": "cover"},
    )
    assert dec.status_code == 200
    assert dec.json()["has_center_art"] is True
    assert dec.json()["fields"]["title"]["enabled"] is False

    # Missing template name rejected
    bad_tpl = client.post(
        "/api/templates/upload",
        files={"file": ("paper.jpg", buf.getvalue(), "image/jpeg")},
        data={"name": "   ", "kind": "both"},
    )
    assert bad_tpl.status_code == 422

    tpl_up = client.post(
        "/api/templates/upload",
        files={"file": ("paper.jpg", buf.getvalue(), "image/jpeg")},
        data={"name": "Botanical Cream", "kind": "both"},
    )
    assert tpl_up.status_code == 201
    assert tpl_up.json()["template"].startswith("custom:botanical-cream-")

    catalog = client.get("/api/templates/catalog")
    assert catalog.status_code == 200
    assert any(item["name"] == "Botanical Cream" for item in catalog.json())


def test_import_pdf_and_word_docx(client):
    bid = client.post("/api/books", json={"title": "Doc Import", "author": "Priya"}).json()["id"]

    # Word .docx with dated diary entries
    doc = Document()
    doc.add_paragraph("23/10/2025 - Thursday")
    doc.add_paragraph("First entry from Word document.")
    doc.add_paragraph("24/10/2025 - Friday")
    doc.add_paragraph("Second entry from Word document.")
    docx_buf = BytesIO()
    doc.save(docx_buf)

    docx_prev = client.post(
        f"/api/books/{bid}/import-diary?preview=true",
        files={
            "file": (
                "notes.docx",
                docx_buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert docx_prev.status_code == 200
    assert docx_prev.json()["count"] == 2
    assert docx_prev.json()["mode"] == "diary"

    docx_imp = client.post(
        f"/api/books/{bid}/import-diary",
        files={
            "file": (
                "notes.docx",
                docx_buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert docx_imp.status_code == 200
    assert docx_imp.json()["added"] == 2

    # Undated PDF falls back to plain pages in preview
    pdf = pymupdf.open()
    p = pdf.new_page()
    p.insert_text((40, 60), "Undated travel story paragraph inside PDF.")
    pdf_bytes = pdf.tobytes()
    pdf.close()

    pdf_prev = client.post(
        f"/api/books/{bid}/import-diary?preview=true",
        files={"file": ("story.pdf", pdf_bytes, "application/pdf")},
    )
    assert pdf_prev.status_code == 200
    assert pdf_prev.json()["mode"] == "pages"
    assert pdf_prev.json()["count"] == 1

    # Legacy .doc returns friendly 400 message
    legacy = client.post(
        f"/api/books/{bid}/import-diary?preview=true",
        files={"file": ("old.doc", b"binary", "application/msword")},
    )
    assert legacy.status_code == 400
    assert ".docx" in legacy.json()["detail"]

