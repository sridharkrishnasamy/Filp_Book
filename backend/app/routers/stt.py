"""
Purpose: FastAPI router exposing Faster-Whisper Base live speech-to-text & Tanglish translation endpoints.
Current Status: Complete and verified with pytest.
Updated: 2026-12-14
"""

import asyncio
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.auth import optional_user, require_user
from app.db import get_db
from app.services.stt import STT_LANGUAGES, is_model_loaded, transcribe_audio_bytes

router = APIRouter(prefix="/api/stt", tags=["stt"])

MAX_AUDIO_CHUNK_BYTES = 15 * 1024 * 1024  # 15 MB


@router.get("/status")
async def stt_status(
    _current_user: dict[str, str] = Depends(require_user),
) -> dict[str, Any]:
    return {
        "model": "small",
        "loaded": is_model_loaded(),
        "languages": STT_LANGUAGES,
    }


@router.post("/transcribe")
async def transcribe_speech(
    file: UploadFile = File(...),
    language: str = Form(default="ta-tanglish"),
    auto_punctuate: bool = Form(default=True),
    context: str = Form(default=""),
    shared_token: str = Form(default=""),
    current_user: dict[str, str] | None = Depends(optional_user),
    db: Any = Depends(get_db),
) -> dict[str, Any]:
    if not current_user:
        clean_token = (shared_token or "").strip()
        shared_book = (
            await db.books.find_one({"share_token": clean_token})
            if clean_token
            else None
        )
        if not shared_book or not shared_book.get("share_can_edit", False):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required",
            )
    raw = await file.read()
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Audio chunk is empty",
        )
    if len(raw) > MAX_AUDIO_CHUNK_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Audio chunk exceeds 15 MB limit",
        )

    try:
        return await asyncio.to_thread(
            transcribe_audio_bytes,
            raw,
            language,
            auto_punctuate,
            context,
            file.filename or "chunk.wav",
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Speech transcription failed: {exc}",
        ) from exc
