"""
Purpose: Parse imported .txt, .pdf, and .docx diaries across common date/day header formats (standalone or inline) with calendar validation and auto-repair warnings.
Current Status: Complete and verified with pytest.
Updated: 2026-12-15
"""

import datetime as dt
from io import BytesIO
import re
from typing import Any

from docx import Document
from docx.document import Document as DocxDocument
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph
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

_WEEKDAY_PAT = (
    r"(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|"
    r"mon|tues|tue|wed|thur|thu|fri|sat|sun)\.?"
)
_TOD_PAT = (
    r"(?:(?:early|late|mid)\s+)?(?:morning|mrng|morn|afternoon|noon|"
    r"evening|evng|eve|night|nyt|midnight)"
)

_OPT_PRE_DAY = (
    rf"(?:(?P<pre_day>{_WEEKDAY_PAT})"
    rf"(?:\s+(?P<pre_tod>{_TOD_PAT}))?"
    rf"(?:\s*[,\-:\u2013\u2014|]\s*|\s+))?"
)

ISO_HDR = re.compile(
    rf"^{_OPT_PRE_DAY}(?P<y>\d{{4}})\s*[/\-.\u2013]\s*(?P<m>\d{{1,2}})\s*[/\-.\u2013]\s*(?P<d>\d{{1,2}})(?P<post>.*)$",
    re.IGNORECASE,
)
NUMERIC_HDR = re.compile(
    rf"^{_OPT_PRE_DAY}(?P<a>\d{{1,2}})\s*[/\-.\u2013]\s*(?P<b>\d{{1,2}})\s*[/\-.\u2013]\s*(?P<y>\d{{2,5}})(?P<post>.*)$",
    re.IGNORECASE,
)
TEXT_DMY_HDR = re.compile(
    rf"^{_OPT_PRE_DAY}(?P<d>\d{{1,2}})(?:st|nd|rd|th)?(?:\s*,\s*|\s*[\-\u2013\u2014]\s*|\s+)"
    rf"(?P<mon>[A-Za-z]+)\.?(?:\s*,\s*|\s*[\-\u2013\u2014]\s*|\s+)(?P<y>\d{{2,5}})(?P<post>.*)$",
    re.IGNORECASE,
)
TEXT_MDY_HDR = re.compile(
    rf"^{_OPT_PRE_DAY}(?P<mon>[A-Za-z]+)\.?\s+(?P<d>\d{{1,2}})(?:st|nd|rd|th)?"
    rf"(?:\s*,\s*|\s*[\-\u2013\u2014]\s*|\s+)(?P<y>\d{{2,5}})(?P<post>.*)$",
    re.IGNORECASE,
)

# Inline header boundaries glued onto existing body text (no preceding newline)
_INLINE_SPLIT_RE = re.compile(
    rf"(?:"
    rf"(?:(?<![A-Za-z0-9]){_WEEKDAY_PAT}(?:\s+{_TOD_PAT})?\s*[,\-:\u2013\u2014|]\s*"
    rf"(?:\d{{4}}[/\-.\u2013]\d{{1,2}}[/\-.\u2013]\d{{1,2}}|\d{{1,2}}\s*[/\-.\u2013]\s*\d{{1,2}}\s*[/\-.\u2013]\s*\d{{2,5}}))"
    rf"|"
    rf"(?:(?<!\d)(?:\d{{4}}[/\-.\u2013]\d{{1,2}}[/\-.\u2013]\d{{1,2}}|\d{{1,2}}\s*[/\-.\u2013]\s*\d{{1,2}}\s*[/\-.\u2013]\s*\d{{2,5}})"
    rf"\s*(?:[\-\u2013\u2014:,|]\s*|\(\s*){_WEEKDAY_PAT}(?:\s+{_TOD_PAT})?\)?)"
    rf")(?=\s*(?:$|[:\-\u2013\u2014|]\s*\S))",
    re.IGNORECASE,
)

_POST_PARENS_RE = re.compile(r"^\(\s*(?P<inner>[^)]+?)\s*\)(?P<tail>.*)$")
_POST_DAY_RE = re.compile(
    rf"^(?P<day>{_WEEKDAY_PAT})(?:\s+(?P<tod>{_TOD_PAT}))?(?P<tail>.*)$",
    re.IGNORECASE,
)
_ONLY_TOD_RE = re.compile(rf"^(?:\(\s*)?{_TOD_PAT}(?:\s*\))?\.?$", re.IGNORECASE)
_TIME_PREFIX_RE = re.compile(
    r"^(?:@\s*|at\s+)?\d{1,2}:\d{2}(?::\d{2})?(?:\s*(?:am|pm))?\b",
    re.IGNORECASE,
)
_LEADING_DECOR_RE = re.compile(r"^(?:#{1,6}\s+|[-*\u2022]\s+)")
_LEADING_LABEL_RE = re.compile(r"^(?:date|entry|diary)\s*[:\-]\s*", re.IGNORECASE)


def _clean_unicode_ws(line: str) -> str:
    return (
        line.replace("\u00a0", " ")
        .replace("\u202f", " ")
        .replace("\u2007", " ")
        .replace("\u200b", "")
        .replace("\u200c", "")
        .replace("\u200d", "")
        .replace("\ufeff", "")
    )


def _strip_header_decor(raw_line: str) -> str:
    s = _clean_unicode_ws(raw_line).strip()
    s = _LEADING_DECOR_RE.sub("", s).strip()
    s = _LEADING_LABEL_RE.sub("", s).strip()
    if (s.startswith("[") and s.endswith("]")) or (s.startswith("(") and s.endswith(")")):
        s = s[1:-1].strip()
    return s


def _normalize_day_name(raw_day: str | None) -> str:
    if not raw_day:
        return ""
    return raw_day.rstrip(".").strip().lower()


def _parse_post_tail(post: str, has_pre_day: bool) -> tuple[bool, str, str]:
    """Parse trailing text after a matched date token.

    Returns (accepted, written_day_name, inline_body_text).
    """
    if not post or not post.strip():
        return True, "", ""

    # Reject jammed characters directly after the date token like '23/10/2025abc' or '1.2.3.4'
    if re.match(r"^[./\dA-Za-z]", post) and not re.match(
        rf"^(?:{_WEEKDAY_PAT}|{_TOD_PAT})\b", post, re.IGNORECASE
    ):
        return False, "", ""

    sep_match = re.match(r"^(?P<sep>[,\-:\u2013\u2014|/\s]*)(?P<rest>.*)$", post.rstrip())
    if not sep_match:
        return True, "", ""

    sep = sep_match.group("sep")
    rest = sep_match.group("rest").strip()
    if not rest:
        return True, "", ""

    # Strip optional timestamp such as '10:15 PM' or 'at 21:30' right after the date
    tm = _TIME_PREFIX_RE.match(rest)
    if tm:
        rest = rest[tm.end() :].strip().lstrip(",-\u2013\u2014| ").strip()
        if not rest:
            return True, "", ""

    # Bracketed/parenthesized weekday or time-of-day: '(Thursday)', '(Friday night)', '(night)'
    pm = _POST_PARENS_RE.match(rest)
    if pm:
        inner = pm.group("inner").strip()
        tail = pm.group("tail").strip().lstrip(":-\u2013\u2014| ").strip()
        dm = _POST_DAY_RE.match(inner)
        if dm and not dm.group("tail").strip():
            return True, _normalize_day_name(dm.group("day")), tail
        if _ONLY_TOD_RE.match(inner):
            return True, "", tail
        if re.fullmatch(r"[A-Za-z]+", inner) and not has_pre_day:
            return True, inner.lower(), tail
        return True, "", rest

    # Recognized weekday (+ optional time-of-day): '- Thursday', '- Friday night', '- monday: ...'
    dm = _POST_DAY_RE.match(rest)
    if dm:
        day_name = _normalize_day_name(dm.group("day"))
        after_day = dm.group("tail").strip()
        if not after_day:
            return True, day_name, ""
        # Require separator before any same-line diary prose
        if after_day[0] in ":-\u2013\u2014|,":
            inline_text = after_day.lstrip(":-\u2013\u2014|, ").strip()
            return True, day_name, inline_text
        return True, day_name, after_day

    # Pure time-of-day after date without weekday (e.g. '24/10/2025 night')
    if _ONLY_TOD_RE.match(rest):
        return True, "", ""

    # Single unrecognized alphabetic word right after '-' / ':' / etc. (preserves bad-day warning)
    if not has_pre_day and re.fullmatch(r"[A-Za-z]+", rest):
        return True, rest.lower(), ""

    # Multi-word prose after explicit separator becomes inline first line of the entry
    if any(ch in sep for ch in ":-\u2013\u2014|") or has_pre_day:
        return True, "", rest

    return False, "", ""


def _build_entry(
    *,
    src: str,
    y: str,
    written_day_name: str,
    inline_text: str,
    d: int | None = None,
    m: int | None = None,
    a: int | None = None,
    b: int | None = None,
) -> dict[str, Any]:
    return {
        "d": d,
        "m": m,
        "a": a,
        "b": b,
        "y": y,
        "name": written_day_name,
        "lines": [inline_text] if inline_text else [],
        "src": src,
    }


def _match_header(line: str) -> dict[str, Any] | None:
    cleaned = _strip_header_decor(line)
    if not cleaned:
        return None

    m = ISO_HDR.match(cleaned)
    if m:
        pre_day = _normalize_day_name(m.group("pre_day"))
        ok, post_day, inline_text = _parse_post_tail(m.group("post"), bool(pre_day))
        if ok:
            return _build_entry(
                src=cleaned,
                y=m.group("y"),
                d=int(m.group("d")),
                m=int(m.group("m")),
                written_day_name=post_day or pre_day,
                inline_text=inline_text,
            )

    m = NUMERIC_HDR.match(cleaned)
    if m:
        pre_day = _normalize_day_name(m.group("pre_day"))
        ok, post_day, inline_text = _parse_post_tail(m.group("post"), bool(pre_day))
        a, b = int(m.group("a")), int(m.group("b"))
        if ok and 1 <= a <= 31 and 1 <= b <= 31:
            return _build_entry(
                src=cleaned,
                y=m.group("y"),
                a=a,
                b=b,
                written_day_name=post_day or pre_day,
                inline_text=inline_text,
            )

    for regex in (TEXT_DMY_HDR, TEXT_MDY_HDR):
        m = regex.match(cleaned)
        if m:
            month_num = MONTH_MAP.get(m.group("mon").lower())
            if month_num is None:
                continue
            pre_day = _normalize_day_name(m.group("pre_day"))
            ok, post_day, inline_text = _parse_post_tail(m.group("post"), bool(pre_day))
            if ok:
                return _build_entry(
                    src=cleaned,
                    y=m.group("y"),
                    d=int(m.group("d")),
                    m=month_num,
                    written_day_name=post_day or pre_day,
                    inline_text=inline_text,
                )

    return None


def _split_inline_headers(line: str) -> list[str]:
    """Split lines where a date header is glued onto previous text (e.g. '...oka08/09/2025 - monday')."""
    cleaned = _clean_unicode_ws(line)
    if not cleaned.strip():
        return [cleaned]
    if _match_header(cleaned):
        return [cleaned]

    matches = list(_INLINE_SPLIT_RE.finditer(cleaned))
    if not matches:
        return [cleaned]

    parts: list[str] = []
    cursor = 0
    for match in matches:
        start = match.start()
        if start > cursor:
            before = cleaned[cursor:start].rstrip()
            if before:
                parts.append(before)
        # If there are multiple matches on one line, slice up to next match; header parser handles inline prose after
        cursor = start
    tail = cleaned[cursor:].strip()
    if tail:
        parts.append(tail)
    return parts or [cleaned]


def _resolve_dm_order(entries: list[dict[str, Any]]) -> bool:
    """Return True if unambiguous numeric headers prove MM/DD/YYYY order across the file."""
    ambig = [e for e in entries if e["d"] is None and e["a"] is not None and e["b"] is not None]
    force_mdy = sum(1 for e in ambig if e["a"] <= 12 and e["b"] > 12)
    force_dmy = sum(1 for e in ambig if e["a"] > 12 and e["b"] <= 12)
    return force_mdy > 0 and force_dmy == 0


def parse_diary(raw: str) -> tuple[list[dict[str, Any]], list[str]]:
    """Split a diary document into dated entries across common header styles.

    Supports headers such as:
    - '23/10/2025 - Thursday' (separators /, -, .)
    - 'Thursday, 23/10/2025' and 'Friday night, 24/10/2025'
    - '23-10-25', '2025-10-23', '23 Oct 2025 - Thursday', 'Thursday, Oct 23, 2025'
    - Inline glued headers such as '...oka08/09/2025 - monday'
    """
    entries: list[dict[str, Any]] = []
    cur: dict[str, Any] | None = None
    warn: list[str] = []

    for raw_line in raw.splitlines():
        for line in _split_inline_headers(raw_line):
            hdr = _match_header(line)
            if hdr:
                cur = hdr
                entries.append(cur)
            elif cur is not None:
                cur["lines"].append(_clean_unicode_ws(line).rstrip())
            elif line.strip():
                warn.append("Text before the first date line was ignored.")

    use_mdy = _resolve_dm_order(entries)
    for e in entries:
        if e["d"] is None:
            if use_mdy:
                e["m"], e["d"] = e["a"], e["b"]
            else:
                e["d"], e["m"] = e["a"], e["b"]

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


def _iter_docx_lines(doc: DocxDocument) -> list[str]:
    """Extract lines from both paragraphs and tables in document reading order."""
    lines: list[str] = []
    body = doc.element.body
    for child in body.iterchildren():
        if isinstance(child, CT_P):
            lines.append(Paragraph(child, doc).text.rstrip())
        elif isinstance(child, CT_Tbl):
            tbl = Table(child, doc)
            for row in tbl.rows:
                for cell in row.cells:
                    for p in cell.paragraphs:
                        if p.text.strip():
                            lines.append(p.text.rstrip())
    return lines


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
            paras = _iter_docx_lines(doc)
            full_text = "\n".join(paras).strip()
            return full_text, [full_text] if full_text else [], "docx"
        except Exception as exc:
            raise ValueError(f"Could not read Word .docx file: {exc}") from exc

    raise ValueError(f"Unsupported import file type '.{ext}'. Use .txt, .pdf, or .docx.")
