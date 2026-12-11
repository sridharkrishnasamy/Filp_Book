"""
Purpose: Parse .txt, .pdf, and .docx diary files into dated entries or fallback page chunks with weekday/year warnings.
Current Status: Complete and verified with pytest.
Updated: 2026-12-11
"""

import datetime as dt
from io import BytesIO
import re
from typing import Any

from docx import Document
import pymupdf

DAYMAP = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

MONTH_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

NUMERIC_HDR = re.compile(
    r"^\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{2,5})\s*(?:[-\u2013\u2014:,]\s*)?([A-Za-z]+)?\s*$"
)
TEXT_MONTH_HDR = re.compile(
    r"^\s*(\d{1,2})[\s\-]+([A-Za-z]+)[\s\-,]+(\d{2,5})\s*(?:[-\u2013\u2014:,]\s*)?([A-Za-z]+)?\s*$"
)


def _match_header(line: str) -> dict[str, Any] | None:
    m = NUMERIC_HDR.match(line)
    if m:
        return {
            "d": int(m[1]),
            "m": int(m[2]),
            "y": m[3],
            "name": (m[4] or "").lower(),
            "lines": [],
            "src": line.strip(),
        }
    m = TEXT_MONTH_HDR.match(line)
    if m:
        month_num = MONTH_MAP.get(m[2].lower())
        if month_num is not None:
            return {
                "d": int(m[1]),
                "m": month_num,
                "y": m[3],
                "name": (m[4] or "").lower(),
                "lines": [],
                "src": line.strip(),
            }
    return None


def parse_diary(raw: str) -> tuple[list[dict[str, Any]], list[str]]:
    """Split a .txt diary into entries.

    Supports headers such as:
    - '23/10/2025 - Thursday' (separators /, -, .)
    - '23-10-25'
    - '23 Oct 2025 - Thursday'
    """
    entries: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = None
    warn: list[str] = []

    for line in raw.splitlines():
        hdr = _match_header(line)
        if hdr:
            cur = hdr
            entries.append(cur)
        elif cur is not None:
            cur["lines"].append(line.rstrip())
        elif line.strip():
            warn.append("Text before the first date line was ignored.")

    years = [e["y"] for e in entries if len(e["y"]) == 4]
    common = max(set(years), key=years.count) if years else str(dt.date.today().year)

    out: list[dict[str, Any]] = []
    for e in entries:
        raw_y = e["y"]
        if len(raw_y) == 4:
            y = raw_y
        elif len(raw_y) == 2:
            y = "20" + raw_y
        else:
            y = common
            warn.append(f'"{e["src"]}": year {raw_y} read as {y}')

        written_day: int | None = None
        if e["name"]:
            written_day = DAYMAP.get(e["name"][:3])
            if written_day is None:
                warn.append(f'"{e["src"]}": unrecognized day name "{e["name"]}"')

        day: int | None = None
        try:
            real_day = dt.date(int(y), e["m"], e["d"]).weekday()
            if written_day is not None:
                day = written_day
                if written_day != real_day:
                    warn.append(
                        f'"{e["src"]}": written day does not match {DAY_NAMES[real_day]}'
                    )
            else:
                day = real_day
        except ValueError:
            warn.append(f'"{e["src"]}": invalid date, day circle skipped')
            day = None

        text = "\n".join(e["lines"]).strip()
        if text:
            out.append(
                {
                    "type": "diary",
                    "date": f'{e["d"]:02d}/{e["m"]:02d}/{y}',
                    "day": day,
                    "text": text,
                }
            )
        else:
            warn.append(f'"{e["src"]}": empty entry skipped')

    dedup_warn = list(dict.fromkeys(warn))
    return out, dedup_warn


def extract_text_from_file(raw_bytes: bytes, filename: str) -> tuple[str, list[str], str]:
    """Extract plain text from .txt, .pdf, or .docx files.

    Returns (full_text, per_page_texts, ext).
    """
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if ext == "doc":
        raise ValueError(
            "Legacy .doc format is not supported. Please save the Word file as .docx or .pdf and retry."
        )

    if ext in {"txt", "md", ""}:
        text = raw_bytes.decode("utf-8-sig", errors="replace")
        return text, [text] if text.strip() else [], ext or "txt"

    if ext == "pdf":
        try:
            with pymupdf.open(stream=raw_bytes, filetype="pdf") as pdf:
                page_texts = [p.get_text("text").strip() for p in pdf]
            non_empty = [t for t in page_texts if t]
            return "\n\n".join(non_empty), non_empty, "pdf"
        except Exception as exc:
            raise ValueError(f"Could not read PDF file: {exc}") from exc

    if ext == "docx":
        try:
            doc = Document(BytesIO(raw_bytes))
            paras = [p.text.rstrip() for p in doc.paragraphs]
            full_text = "\n".join(paras).strip()
            return full_text, [full_text] if full_text else [], "docx"
        except Exception as exc:
            raise ValueError(f"Could not read Word .docx file: {exc}") from exc

    raise ValueError(f"Unsupported import file type '.{ext}'. Use .txt, .pdf, or .docx.")

