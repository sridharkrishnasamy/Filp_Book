"""
Purpose: Tests for two-account login authentication (Sriii & Private), token verification, library isolation, legacy book ownership, and public shared routes.
Current Status: Complete.
Updated: 2026-12-14
"""

from bson import ObjectId


def test_unauthenticated_requests_are_rejected(anon_client):
    assert anon_client.get("/api/books").status_code == 401
    assert (
        anon_client.post("/api/books", json={"title": "Test", "author": "A"}).status_code
        == 401
    )
    assert anon_client.get("/api/storage").status_code == 401
    assert anon_client.get("/api/auth/me").status_code == 401
    assert anon_client.get("/api/stt/status").status_code == 401
    # Public read endpoints for landing/templates remain accessible
    assert anon_client.get("/api/templates").status_code == 200
    assert anon_client.get("/api/templates/catalog").status_code == 200


def test_login_sriii_and_private_with_strict_library_isolation(anon_client, fake_db):
    # Legacy book without owner field belongs to Sriii
    legacy_id = ObjectId()
    fake_db.books.docs.append(
        {
            "_id": legacy_id,
            "title": "Legacy Book",
            "author": "Sriii",
            "grateful": "",
            "template": "theme:cream",
            "font": "Caveat",
            "created": "2026-12-01T00:00:00Z",
            "updated": "2026-12-01T00:00:00Z",
        }
    )

    # Wrong password rejected
    bad = anon_client.post(
        "/api/auth/login", json={"username": "sriii", "password": "wrong"}
    )
    assert bad.status_code == 401

    # Log in as Sriii
    login_sriii = anon_client.post(
        "/api/auth/login",
        json={"username": "sriii", "password": "sriii-test-password"},
    )
    assert login_sriii.status_code == 200
    sriii_data = login_sriii.json()
    assert sriii_data["user"] == {"id": "sriii", "name": "Sriii"}
    sriii_headers = {"Authorization": f"Bearer {sriii_data['token']}"}

    # Log in as Private
    login_priv = anon_client.post(
        "/api/auth/login",
        json={"username": "private", "password": "private-test-password"},
    )
    assert login_priv.status_code == 200
    priv_data = login_priv.json()
    assert priv_data["user"] == {"id": "private", "name": "Private"}
    priv_headers = {"Authorization": f"Bearer {priv_data['token']}"}

    # /api/auth/me validates token
    assert anon_client.get("/api/auth/me", headers=sriii_headers).json()["user"]["name"] == "Sriii"
    assert anon_client.get("/api/auth/me", headers=priv_headers).json()["user"]["name"] == "Private"

    # Sriii sees legacy book; Private does not
    sriii_books = anon_client.get("/api/books", headers=sriii_headers).json()
    priv_books = anon_client.get("/api/books", headers=priv_headers).json()
    assert [b["title"] for b in sriii_books] == ["Legacy Book"]
    assert priv_books == []

    # Private creates a private book and entry
    priv_created = anon_client.post(
        "/api/books",
        json={"title": "Private Vault", "author": "Me"},
        headers=priv_headers,
    )
    assert priv_created.status_code == 201
    priv_bid = priv_created.json()["id"]
    assert priv_created.json()["owner"] == "private"

    priv_entry = anon_client.post(
        f"/api/books/{priv_bid}/diary",
        json={"date": "14/12/2026", "text": "Secret entry"},
        headers=priv_headers,
    )
    assert priv_entry.status_code == 201
    priv_pid = priv_entry.json()["page"]["id"]

    # Cross-account isolation enforced on books, pages, exports, and storage
    assert anon_client.get(f"/api/books/{priv_bid}", headers=sriii_headers).status_code == 403
    assert (
        anon_client.patch(
            f"/api/books/{priv_bid}", json={"title": "Hacked"}, headers=sriii_headers
        ).status_code
        == 403
    )
    assert anon_client.delete(f"/api/books/{priv_bid}", headers=sriii_headers).status_code == 403
    assert (
        anon_client.patch(
            f"/api/pages/{priv_pid}", json={"text": "Hacked"}, headers=sriii_headers
        ).status_code
        == 403
    )
    assert (
        anon_client.get(f"/api/books/{priv_bid}/export-pdf", headers=sriii_headers).status_code
        == 403
    )

    assert anon_client.get("/api/storage", headers=sriii_headers).json()["books_count"] == 1
    assert anon_client.get("/api/storage", headers=priv_headers).json()["books_count"] == 1

    # Query ?auth_token=... works for direct browser export downloads
    pdf_dl = anon_client.get(
        f"/api/books/{priv_bid}/export-pdf",
        params={"auth_token": priv_data["token"]},
    )
    assert pdf_dl.status_code == 200
    assert pdf_dl.headers["content-type"] == "application/pdf"

    # Shared link remains public without login
    share = anon_client.post(
        f"/api/books/{priv_bid}/share",
        json={"can_edit": False},
        headers=priv_headers,
    )
    assert share.status_code == 200
    share_token = share.json()["share_token"]
    shared_res = anon_client.get(f"/api/shared/{share_token}")
    assert shared_res.status_code == 200
    assert shared_res.json()["book"]["title"] == "Private Vault"
