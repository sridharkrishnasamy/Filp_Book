"""
Purpose: Unit tests for diary .txt/.docx parsing, arbitrary date/day header formats, inline splits, year-typo repair, weekday calculation, and invalid date warnings.
Current Status: Complete and passing.
Updated: 2026-12-15
"""

from io import BytesIO
from pathlib import Path

from docx import Document

from app.services.diary_parser import extract_text_from_file, parse_diary


def test_parse_sample_diary_file():
    sample_path = Path(__file__).resolve().parents[2] / "sample_diary.txt"
    raw = sample_path.read_text(encoding="utf-8")

    entries, warnings = parse_diary(raw)

    assert len(entries) == 3
    assert entries[0]["date"] == "23/10/2025"
    assert entries[0]["day"] == 3  # Thursday
    assert "\n\n" in entries[0]["text"]  # blank lines preserved

    assert entries[1]["date"] == "24/10/2025"
    assert entries[1]["day"] == 4  # Friday
    assert any("205" in w and "2025" in w for w in warnings)

    assert entries[2]["date"] == "25/10/2025"
    assert entries[2]["day"] == 5  # Saturday


def test_missing_day_name_calculated_from_date():
    entries, warnings = parse_diary("23/10/2025\nHello world")
    assert len(entries) == 1
    assert entries[0]["day"] == 3
    assert warnings == []


def test_invalid_date_skips_day_circle_with_warning():
    entries, warnings = parse_diary("31/02/2025\nImpossible calendar date")
    assert len(entries) == 1
    assert entries[0]["date"] == "31/02/2025"
    assert entries[0]["day"] is None
    assert any("invalid date" in w.lower() for w in warnings)


def test_alternative_date_formats_and_day_mismatch_warning():
    raw = """Preamble ignored
23-10-25
Two-digit year entry

24 Oct 2025 - Monday
Mismatch day entry
"""
    entries, warnings = parse_diary(raw)
    assert len(entries) == 2
    assert entries[0]["date"] == "23/10/2025"
    assert entries[0]["day"] == 3  # Thursday

    assert entries[1]["date"] == "24/10/2025"
    assert entries[1]["day"] == 0  # Written day (Monday) kept per US-06
    assert any("ignored" in w.lower() for w in warnings)
    assert any("does not match Friday" in w for w in warnings)


def test_day_first_headers_time_of_day_and_inline_glued_dates():
    raw = """29/01/2026 - Thursday
Wait pannitu irunthen at 4:15 bus. Neeyum oka08/09/2025 - monday

Namma oorula irunthu CBE ku vanthom around 10:00 and 11:45.
(continues on next page, undated)

Later that nyt strong iruthen.

Thursday, 23/10/2025

Meet pannom, juice kudichom.
(in a cloud-shaped box) Happy romba happy.

Friday night, 24/10/2025

Call pesitu irunthom, night 11:11 promise.

Saturday, 25/10/2025

Single tick, later call pannom.
"""
    entries, warnings = parse_diary(raw)

    assert len(entries) == 5
    assert warnings == []
    assert [e["date"] for e in entries] == [
        "29/01/2026",
        "08/09/2025",
        "23/10/2025",
        "24/10/2025",
        "25/10/2025",
    ]
    assert [e["day"] for e in entries] == [3, 0, 3, 4, 5]
    assert entries[0]["text"].endswith("Neeyum oka")
    assert "(continues on next page, undated)" in entries[1]["text"]
    assert "11:11 promise" in entries[3]["text"]


def test_flexible_formats_iso_us_ordinals_timestamps_and_mmdd_autodetect():
    raw = """## Date: 2025-10-23 (Thursday)
ISO date entry.

Thursday, October 23rd, 2025
Text month day-first entry with ordinal.

Oct 24, 2025 21:30 - Friday: Same-line diary body start.

25.10.2025 morning
Time-of-day only should auto-compute Saturday without warning.
"""
    entries, warnings = parse_diary(raw)

    assert len(entries) == 4
    assert warnings == []
    assert entries[0]["date"] == "23/10/2025"
    assert entries[0]["day"] == 3
    assert entries[1]["date"] == "23/10/2025"
    assert entries[1]["day"] == 3
    assert entries[2]["date"] == "24/10/2025"
    assert entries[2]["day"] == 4
    assert entries[2]["text"] == "Same-line diary body start."
    assert entries[3]["date"] == "25/10/2025"
    assert entries[3]["day"] == 5

    # Unambiguous MM/DD/YYYY batch detection
    mmdd_raw = """10/23/2025 - Thursday
US style date one.

10/24/2025
US style date two.
"""
    mmdd_entries, mmdd_warnings = parse_diary(mmdd_raw)
    assert len(mmdd_entries) == 2
    assert mmdd_warnings == []
    assert [e["date"] for e in mmdd_entries] == ["23/10/2025", "24/10/2025"]
    assert [e["day"] for e in mmdd_entries] == [3, 4]


def test_extract_docx_paragraphs_and_tables():
    doc = Document()
    doc.add_paragraph("Thursday, 23/10/2025")
    doc.add_paragraph("Paragraph entry body.")
    tbl = doc.add_table(rows=2, cols=1)
    tbl.cell(0, 0).text = "Friday night, 24/10/2025"
    tbl.cell(1, 0).text = "Table entry body."

    buf = BytesIO()
    doc.save(buf)
    full_text, _, ext = extract_text_from_file(buf.getvalue(), "diary.docx")
    entries, warnings = parse_diary(full_text)

    assert ext == "docx"
    assert warnings == []
    assert [e["date"] for e in entries] == ["23/10/2025", "24/10/2025"]
    assert [e["day"] for e in entries] == [3, 4]
