"""
Purpose: Manage the async MongoDB connection (PyMongo AsyncMongoClient) and ObjectId helpers.
Current Status: Complete (unit tested with fake async DB; live Atlas pending IP whitelist in Network Access).
Updated: 2026-12-11
"""

from typing import Any
from bson import ObjectId
import certifi
from fastapi import HTTPException, status
from pymongo import AsyncMongoClient

from app.config import settings

_client: AsyncMongoClient | None = None


def _client_kwargs(uri: str) -> dict[str, Any]:
    kwargs: dict[str, Any] = {"serverSelectionTimeoutMS": 5000}
    if uri.startswith("mongodb+srv://") or "tls=true" in uri.lower() or "ssl=true" in uri.lower():
        kwargs["tlsCAFile"] = certifi.where()
    return kwargs


async def connect_db() -> None:
    """Initialize the async MongoDB client if MONGO_URI is configured."""
    global _client
    if _client is None and settings.mongo_uri:
        _client = AsyncMongoClient(settings.mongo_uri, **_client_kwargs(settings.mongo_uri))


async def close_db() -> None:
    """Close the async MongoDB client on shutdown."""
    global _client
    if _client is not None:
        await _client.close()
        _client = None


async def get_db() -> Any:
    """FastAPI dependency returning the configured MongoDB database."""
    global _client
    if _client is None:
        if not settings.mongo_uri:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="MONGO_URI is not configured in backend/.env",
            )
        _client = AsyncMongoClient(settings.mongo_uri, **_client_kwargs(settings.mongo_uri))
    return _client[settings.db_name]


def parse_object_id(value: str) -> ObjectId | None:
    """Parse a 24-hex ObjectId string, returning None if invalid."""
    try:
        return ObjectId(value)
    except Exception:
        return None


def serialize_doc(doc: dict[str, Any]) -> dict[str, Any]:
    """Convert MongoDB ObjectId fields into string ids for JSON responses."""
    out = dict(doc)
    if "_id" in out:
        out["id"] = str(out.pop("_id"))
    if "book_id" in out:
        out["book_id"] = str(out["book_id"])
    return out
