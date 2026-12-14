"""
Purpose: FastAPI authentication router handling login, current session lookup, and logout for Sriii and Private accounts.
Current Status: Complete.
Updated: 2026-12-14
"""

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import create_access_token, require_user, verify_credentials
from app.schemas import AuthLoginResponse, AuthMeResponse, LoginRequest

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=AuthLoginResponse)
async def login(payload: LoginRequest) -> dict[str, Any]:
    user = verify_credentials(payload.username, payload.password)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )
    token, expires_at = create_access_token(user)
    return {"token": token, "user": user, "expires_at": expires_at}


@router.get("/me", response_model=AuthMeResponse)
async def me(current_user: dict[str, str] = Depends(require_user)) -> dict[str, Any]:
    return {"user": current_user}


@router.post("/logout")
async def logout() -> dict[str, bool]:
    return {"ok": True}
