"""
Purpose: Define Pydantic v2 request/response validation schemas for books, pages, imports, uploads, and storage.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

from typing import Literal
from pydantic import BaseModel, Field, field_validator


ALLOWED_FONTS = {"Caveat", "Patrick Hand", "Kalam"}
ALLOWED_FONT_SIZES = {"small", "normal", "large", "xl"}
ALLOWED_MOODS = {"happy", "calm", "tired", "sad"}
ALLOWED_WEATHER = {"sunny", "cloudy", "rainy", "windy"}


class BookCreate(BaseModel):
    title: str = Field(min_length=1, max_length=80)
    author: str = Field(min_length=1, max_length=40)
    grateful: str = Field(default="", max_length=110)
    template: str = Field(default="theme:cream", max_length=120)
    font: str = Field(default="Caveat", max_length=40)
    font_size: str = Field(default="normal", max_length=16)
    cover_font_size: str = Field(default="large", max_length=16)
    back_text: str = Field(default="The End", max_length=120)
    back_font_size: str | None = Field(default=None, max_length=16)

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Book name cannot be empty")
        return cleaned

    @field_validator("author")
    @classmethod
    def clean_author(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Cover author name cannot be empty")
        return cleaned

    @field_validator("font")
    @classmethod
    def check_font(cls, v: str) -> str:
        return v if v in ALLOWED_FONTS else "Caveat"

    @field_validator("font_size")
    @classmethod
    def check_font_size(cls, v: str) -> str:
        return v if v in ALLOWED_FONT_SIZES else "normal"

    @field_validator("cover_font_size")
    @classmethod
    def check_cover_font_size(cls, v: str) -> str:
        return v if v in ALLOWED_FONT_SIZES else "large"

    @field_validator("back_text")
    @classmethod
    def clean_back_text(cls, v: str) -> str:
        return v.strip() or "The End"

    @field_validator("back_font_size")
    @classmethod
    def check_back_font_size(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return v if v in ALLOWED_FONT_SIZES else "large"


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=80)
    author: str | None = Field(default=None, min_length=1, max_length=40)
    grateful: str | None = Field(default=None, max_length=110)
    template: str | None = Field(default=None, max_length=120)
    font: str | None = Field(default=None, max_length=40)
    font_size: str | None = Field(default=None, max_length=16)
    cover_font_size: str | None = Field(default=None, max_length=16)
    back_text: str | None = Field(default=None, max_length=120)
    back_font_size: str | None = Field(default=None, max_length=16)

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Book name cannot be empty")
        return cleaned

    @field_validator("author")
    @classmethod
    def clean_author(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Cover author name cannot be empty")
        return cleaned

    @field_validator("font")
    @classmethod
    def check_font(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ALLOWED_FONTS:
            raise ValueError(f"Unsupported font: {v}")
        return v

    @field_validator("font_size")
    @classmethod
    def check_font_size(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ALLOWED_FONT_SIZES:
            raise ValueError(f"Unsupported font size: {v}")
        return v

    @field_validator("cover_font_size")
    @classmethod
    def check_cover_font_size(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ALLOWED_FONT_SIZES:
            raise ValueError(f"Unsupported cover font size: {v}")
        return v

    @field_validator("back_text")
    @classmethod
    def clean_back_text(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return v.strip() or "The End"

    @field_validator("back_font_size")
    @classmethod
    def check_back_font_size(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ALLOWED_FONT_SIZES:
            raise ValueError(f"Unsupported back cover font size: {v}")
        return v


class BookOut(BaseModel):
    id: str
    owner: str = "sriii"
    title: str
    author: str = ""
    grateful: str = ""
    template: str = "theme:cream"
    font: str = "Caveat"
    font_size: str = "normal"
    cover_font_size: str = "large"
    back_text: str = "The End"
    back_font_size: str = "large"
    created: str
    updated: str | None = None
    share_token: str | None = None
    share_can_edit: bool = False
    page_count: int = 0


class PageOut(BaseModel):
    id: str
    book_id: str
    type: Literal["diary", "image", "text"]
    date: str | None = None
    day: int | None = None
    text: str | None = None
    url: str | None = None
    photo_url: str | None = None
    photo_urls: list[str] = Field(default_factory=list)
    mood: str | None = None
    weather: str | None = None
    grateful: str | None = None


class BookDetailOut(BaseModel):
    book: BookOut
    pages: list[PageOut]


class DiaryEntryCreate(BaseModel):
    date: str | None = None
    day: int | None = Field(default=None, ge=0, le=6)
    text: str = Field(min_length=1)
    mood: str | None = None
    weather: str | None = None
    grateful: str | None = Field(default=None, max_length=110)

    @field_validator("text")
    @classmethod
    def clean_text(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Entry text cannot be empty")
        return v.strip()

    @field_validator("grateful")
    @classmethod
    def clean_grateful(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None

    @field_validator("mood")
    @classmethod
    def check_mood(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        if v not in ALLOWED_MOODS:
            raise ValueError(f"Unsupported mood: {v}")
        return v

    @field_validator("weather")
    @classmethod
    def check_weather(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return None
        if v not in ALLOWED_WEATHER:
            raise ValueError(f"Unsupported weather: {v}")
        return v


class PageUpdate(BaseModel):
    date: str | None = None
    day: int | None = Field(default=None, ge=0, le=6)
    clear_day: bool = False
    text: str | None = None
    mood: str | None = None
    weather: str | None = None
    grateful: str | None = Field(default=None, max_length=110)

    @field_validator("text")
    @classmethod
    def clean_text(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if not v.strip():
            raise ValueError("Entry text cannot be empty")
        return v.strip()

    @field_validator("mood")
    @classmethod
    def check_mood(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return v
        if v not in ALLOWED_MOODS:
            raise ValueError(f"Unsupported mood: {v}")
        return v

    @field_validator("weather")
    @classmethod
    def check_weather(cls, v: str | None) -> str | None:
        if v is None or v == "":
            return v
        if v not in ALLOWED_WEATHER:
            raise ValueError(f"Unsupported weather: {v}")
        return v


class ImportResponse(BaseModel):
    added: int
    warnings: list[str]
    duplicate: bool = False


class ImportPreviewEntry(BaseModel):
    date: str | None = None
    day: int | None = None
    day_name: str | None = None
    text: str
    char_count: int = 0
    kind: Literal["diary", "text"] = "diary"


class ImportPreviewResponse(BaseModel):
    entries: list[ImportPreviewEntry]
    warnings: list[str]
    count: int
    duplicate: bool = False
    mode: Literal["diary", "pages"] = "diary"
    fallback_available: bool = False
    source_ext: str = "txt"


class UploadResponse(BaseModel):
    added: int
    warnings: list[str] = []
    errors: list[str] = []


class StorageStatsOut(BaseModel):
    uploads_bytes: int
    db_bytes: int
    total_bytes: int
    limit_bytes: int
    books_count: int
    pages_count: int


class ShareRequest(BaseModel):
    can_edit: bool | None = None


class ShareResponse(BaseModel):
    share_token: str
    can_edit: bool = False


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=200)


class AuthUserOut(BaseModel):
    id: str
    name: str


class AuthLoginResponse(BaseModel):
    token: str
    user: AuthUserOut
    expires_at: int


class AuthMeResponse(BaseModel):
    user: AuthUserOut
