from typing import Literal
from pydantic import BaseModel, Field, field_validator


ALLOWED_FONTS = {"Caveat", "Patrick Hand", "Kalam"}


class BookCreate(BaseModel):
    title: str = Field(default="My Diary", min_length=1, max_length=80)
    author: str = Field(default="", max_length=40)
    grateful: str = Field(default="", max_length=110)
    template: str = Field(default="theme:cream", max_length=120)
    font: str = Field(default="Caveat", max_length=40)

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty")
        return cleaned

    @field_validator("font")
    @classmethod
    def check_font(cls, v: str) -> str:
        return v if v in ALLOWED_FONTS else "Caveat"


class BookUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=80)
    author: str | None = Field(default=None, max_length=40)
    grateful: str | None = Field(default=None, max_length=110)
    template: str | None = Field(default=None, max_length=120)
    font: str | None = Field(default=None, max_length=40)

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Title cannot be empty")
        return cleaned

    @field_validator("font")
    @classmethod
    def check_font(cls, v: str | None) -> str | None:
        if v is None:
            return None
        if v not in ALLOWED_FONTS:
            raise ValueError(f"Unsupported font: {v}")
        return v


class BookOut(BaseModel):
    id: str
    title: str
    author: str = ""
    grateful: str = ""
    template: str = "theme:cream"
    font: str = "Caveat"
    created: str
    page_count: int = 0


class PageOut(BaseModel):
    id: str
    book_id: str
    type: Literal["diary", "image", "text"]
    date: str | None = None
    day: int | None = None
    text: str | None = None
    url: str | None = None
    grateful: str | None = None


class BookDetailOut(BaseModel):
    book: BookOut
    pages: list[PageOut]


class DiaryEntryCreate(BaseModel):
    date: str | None = None
    text: str = Field(min_length=1)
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


class ImportResponse(BaseModel):
    added: int
    warnings: list[str]
    duplicate: bool = False


class ImportPreviewEntry(BaseModel):
    date: str
    day: int | None = None
    text: str


class ImportPreviewResponse(BaseModel):
    entries: list[ImportPreviewEntry]
    warnings: list[str]
    count: int
    duplicate: bool = False


class UploadResponse(BaseModel):
    added: int
    warnings: list[str] = []
    errors: list[str] = []
