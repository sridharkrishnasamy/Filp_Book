"""
Purpose: Signed token authentication and account isolation for the two configured accounts (Sriii and Private).
Current Status: Complete.
Updated: 2026-12-14
"""

import base64
import hmac
import hashlib
import json
import os
import time
from typing import Any

from fastapi import Header, HTTPException, Query, status

from app.config import settings

ACCOUNT_SRIII = "sriii"
ACCOUNT_PRIVATE = "private"
VALID_ACCOUNTS = {ACCOUNT_SRIII, ACCOUNT_PRIVATE}


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(val: str) -> bytes:
    padding = "=" * (-len(val) % 4)
    return base64.urlsafe_b64decode(val + padding)


def _auth_secret() -> bytes:
    raw = os.getenv("AUTH_SECRET") or settings.auth_secret or "dev-flipbook-change-secret"
    return raw.encode("utf-8")


def _token_ttl_seconds() -> int:
    try:
        days = int(os.getenv("AUTH_TOKEN_TTL_DAYS") or settings.auth_token_ttl_days or 30)
    except ValueError:
        days = 30
    return max(1, days) * 86400


def get_configured_accounts() -> list[dict[str, str]]:
    sriii_user = (os.getenv("AUTH_SRIII_USERNAME") or settings.auth_sriii_username or "").strip()
    sriii_pass = os.getenv("AUTH_SRIII_PASSWORD") or settings.auth_sriii_password or ""
    private_user = (os.getenv("AUTH_PRIVATE_USERNAME") or settings.auth_private_username or "").strip()
    private_pass = os.getenv("AUTH_PRIVATE_PASSWORD") or settings.auth_private_password or ""

    accounts: list[dict[str, str]] = []
    if sriii_user and sriii_pass:
        accounts.append(
            {
                "id": ACCOUNT_SRIII,
                "name": "Sriii",
                "username": sriii_user,
                "password": sriii_pass,
            }
        )
    if private_user and private_pass:
        accounts.append(
            {
                "id": ACCOUNT_PRIVATE,
                "name": "Private",
                "username": private_user,
                "password": private_pass,
            }
        )
    return accounts


def verify_credentials(username: str, password: str) -> dict[str, str] | None:
    accounts = get_configured_accounts()
    if not accounts:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Login accounts are not configured in backend/.env.",
        )
    clean_user = (username or "").strip()
    if not clean_user or not password:
        return None
    for acct in accounts:
        user_ok = hmac.compare_digest(clean_user.encode("utf-8"), acct["username"].encode("utf-8"))
        pass_ok = hmac.compare_digest(password.encode("utf-8"), acct["password"].encode("utf-8"))
        if user_ok and pass_ok:
            return {"id": acct["id"], "name": acct["name"]}
    return None


def create_access_token(user: dict[str, str]) -> tuple[str, int]:
    now = int(time.time())
    exp = now + _token_ttl_seconds()
    payload = {
        "sub": user["id"],
        "name": user["name"],
        "iat": now,
        "exp": exp,
    }
    payload_bytes = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    payload_b64 = _b64url_encode(payload_bytes)
    sig = hmac.new(_auth_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}", exp


def decode_access_token(token: str) -> dict[str, str]:
    try:
        payload_b64, sig_b64 = token.split(".", 1)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        ) from exc

    expected_sig = hmac.new(_auth_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    try:
        provided_sig = _b64url_decode(sig_b64)
        payload_raw = _b64url_decode(payload_b64)
        payload = json.loads(payload_raw.decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed authentication token",
        ) from exc

    if not hmac.compare_digest(expected_sig, provided_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token signature",
        )

    exp = payload.get("exp")
    sub = payload.get("sub")
    if not isinstance(exp, int) or exp < int(time.time()) or sub not in VALID_ACCOUNTS:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication session expired. Please log in again.",
        )

    display_name = "Sriii" if sub == ACCOUNT_SRIII else "Private"
    return {"id": sub, "name": str(payload.get("name") or display_name)}


def _extract_token(authorization: str | None, auth_token: str | None) -> str | None:
    if authorization:
        parts = authorization.split(None, 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
    if auth_token and auth_token.strip():
        return auth_token.strip()
    return None


async def require_user(
    authorization: str | None = Header(default=None),
    auth_token: str | None = Query(default=None),
) -> dict[str, str]:
    token = _extract_token(authorization, auth_token)
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    return decode_access_token(token)


async def optional_user(
    authorization: str | None = Header(default=None),
    auth_token: str | None = Query(default=None),
) -> dict[str, str] | None:
    token = _extract_token(authorization, auth_token)
    if not token:
        return None
    try:
        return decode_access_token(token)
    except HTTPException:
        return None


def owner_filter(user_id: str) -> dict[str, Any]:
    """Match books owned by user_id; legacy books without an owner belong to Sriii."""
    if user_id == ACCOUNT_SRIII:
        return {"$or": [{"owner": ACCOUNT_SRIII}, {"owner": None}, {"owner": {"$exists": False}}]}
    return {"owner": user_id}


def book_belongs_to_user(book: dict[str, Any], user_id: str) -> bool:
    owner = book.get("owner") or ACCOUNT_SRIII
    return owner == user_id
