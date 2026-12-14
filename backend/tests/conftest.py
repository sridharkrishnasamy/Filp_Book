"""
Purpose: Pytest fixtures providing an in-memory async fake MongoDB database, temp uploads/templates dirs, and FastAPI TestClient.
Current Status: Complete and passing.
Updated: 2026-12-11
"""

from pathlib import Path
from typing import Any
from bson import ObjectId
from fastapi.testclient import TestClient
import pytest

from app.auth import create_access_token
from app.config import settings
from app.db import get_db
from app.main import app


class FakeCursor:
    def __init__(self, docs: list[dict[str, Any]]):
        self._docs = docs

    def sort(self, field: str, direction: int) -> "FakeCursor":
        reverse = direction < 0
        self._docs.sort(key=lambda d: d.get(field), reverse=reverse)
        return self

    async def to_list(self, length: int | None = None) -> list[dict[str, Any]]:
        if length is None:
            return [dict(d) for d in self._docs]
        return [dict(d) for d in self._docs[:length]]


class FakeInsertOneResult:
    def __init__(self, inserted_id: ObjectId):
        self.inserted_id = inserted_id


class FakeDeleteResult:
    def __init__(self, deleted_count: int):
        self.deleted_count = deleted_count


def _matches(doc: dict[str, Any], filt: dict[str, Any]) -> bool:
    for k, v in filt.items():
        if k == "$or":
            if not any(_matches(doc, sub) for sub in v):
                return False
            continue
        if isinstance(v, dict):
            if "$ne" in v and doc.get(k) == v["$ne"]:
                return False
            if "$exists" in v:
                exists = k in doc
                if exists != bool(v["$exists"]):
                    return False
        elif doc.get(k) != v:
            return False
    return True


class FakeCollection:
    def __init__(self):
        self.docs: list[dict[str, Any]] = []

    def find(self, filt: dict[str, Any] | None = None) -> FakeCursor:
        filt = filt or {}
        matched = [dict(d) for d in self.docs if _matches(d, filt)]
        return FakeCursor(matched)

    async def find_one(self, filt: dict[str, Any]) -> dict[str, Any] | None:
        for d in self.docs:
            if _matches(d, filt):
                return dict(d)
        return None

    async def count_documents(self, filt: dict[str, Any]) -> int:
        return sum(1 for d in self.docs if _matches(d, filt))

    async def insert_one(self, doc: dict[str, Any]) -> FakeInsertOneResult:
        item = dict(doc)
        item.setdefault("_id", ObjectId())
        self.docs.append(item)
        return FakeInsertOneResult(item["_id"])

    async def insert_many(self, docs: list[dict[str, Any]]) -> None:
        for d in docs:
            await self.insert_one(d)

    async def update_one(self, filt: dict[str, Any], update: dict[str, Any]) -> None:
        for d in self.docs:
            if _matches(d, filt):
                if "$set" in update:
                    d.update(update["$set"])
                if "$addToSet" in update:
                    for k, v in update["$addToSet"].items():
                        lst = d.setdefault(k, [])
                        if v not in lst:
                            lst.append(v)
                return

    async def delete_one(self, filt: dict[str, Any]) -> FakeDeleteResult:
        for idx, d in enumerate(self.docs):
            if _matches(d, filt):
                self.docs.pop(idx)
                return FakeDeleteResult(1)
        return FakeDeleteResult(0)

    async def delete_many(self, filt: dict[str, Any]) -> FakeDeleteResult:
        before = len(self.docs)
        self.docs = [d for d in self.docs if not _matches(d, filt)]
        return FakeDeleteResult(before - len(self.docs))


class FakeDatabase:
    def __init__(self):
        self.books = FakeCollection()
        self.pages = FakeCollection()


@pytest.fixture()
def fake_db() -> FakeDatabase:
    return FakeDatabase()


@pytest.fixture()
def anon_client(fake_db: FakeDatabase, tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    uploads = tmp_path / "uploads"
    templates = tmp_path / "templates"
    uploads.mkdir(parents=True, exist_ok=True)
    templates.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr(settings, "uploads_dir", uploads)
    monkeypatch.setattr(settings, "templates_dir", templates)
    monkeypatch.setenv("AUTH_SECRET", "test-auth-secret")
    monkeypatch.setenv("AUTH_SRIII_USERNAME", "sriii")
    monkeypatch.setenv("AUTH_SRIII_PASSWORD", "sriii-test-password")
    monkeypatch.setenv("AUTH_PRIVATE_USERNAME", "private")
    monkeypatch.setenv("AUTH_PRIVATE_PASSWORD", "private-test-password")

    async def _override_db():
        return fake_db

    app.dependency_overrides[get_db] = _override_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def client(anon_client: TestClient):
    token, _ = create_access_token({"id": "sriii", "name": "Sriii"})
    anon_client.headers["Authorization"] = f"Bearer {token}"
    return anon_client
