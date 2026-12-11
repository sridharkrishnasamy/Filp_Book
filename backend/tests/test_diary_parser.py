"""
Purpose: Unit tests for diary .txt parsing, date formats, year-typo repair, weekday calculation, and invalid date warnings.
Current Status: Complete and passing.
Updated: 2026-12-11
"""

from pathlib import Path

from app.services.diary_parser import parse_diary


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
