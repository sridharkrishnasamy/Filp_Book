"""
Purpose: Analyze uploaded template images to detect ink tone, artwork density, and clean fillable regions, storing decoded definitions in templates.json.
Current Status: Complete and ready for API and CLI use.
Updated: 2026-12-11
"""

import argparse
from io import BytesIO
import json
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image


def _band_busyness(activity: np.ndarray, y0: float, y1: float, x0: float = 0.12, x1: float = 0.88) -> float:
    h, w = activity.shape
    r0, r1 = max(0, int(h * y0)), min(h, int(h * y1))
    c0, c1 = max(0, int(w * x0)), min(w, int(w * x1))
    if r1 <= r0 or c1 <= c0:
        return 1.0
    return float(activity[r0:r1, c0:c1].mean())


def decode_template_image(image_bytes: bytes, kind: str = "both") -> dict[str, Any]:
    """Inspect a template image and produce clean fillable field coordinates.

    Detects background tone (light vs dark), center artwork occupancy (such as
    pre-printed 'My Diary' titles), and quiet horizontal bands for placing
    Title, Author ('By:'), Date, Body, and Grateful fields without overlapping art.
    """
    with Image.open(BytesIO(image_bytes)) as raw_im:
        rgb = raw_im.convert("RGB").resize((180, 240), Image.Resampling.BILINEAR)

    arr = np.asarray(rgb, dtype=np.float32)
    # Sample interior region to avoid border frames skewing paper tone
    interior = arr[24:216, 20:160]
    med_rgb = np.median(interior.reshape(-1, 3), axis=0)
    luminance = float(0.2126 * med_rgb[0] + 0.7152 * med_rgb[1] + 0.0722 * med_rgb[2])
    is_dark = luminance < 125.0
    ink_color = "#F3EADF" if is_dark else "#4A3626"

    # Pixel deviation from paper color highlights text, borders, and illustrations
    diff = np.linalg.norm(arr - med_rgb, axis=2)
    activity = (diff > 24.0).astype(np.float32)

    # Evaluate vertical bands on the cover for pre-printed artwork/text
    upper_busy = _band_busyness(activity, 0.14, 0.30, 0.18, 0.82)
    center_busy = _band_busyness(activity, 0.30, 0.56, 0.20, 0.80)
    lower_busy = _band_busyness(activity, 0.62, 0.78, 0.20, 0.80)
    bottom_busy = _band_busyness(activity, 0.78, 0.90, 0.20, 0.80)

    has_center_art = center_busy > 0.08

    # Pick cleanest cover title band
    title_candidates = [
        (center_busy, 36),
        (upper_busy, 18),
        (lower_busy, 62),
    ]
    best_title_busy, best_title_y = min(title_candidates, key=lambda item: item[0])

    # Pick cleanest cover author band
    author_y = 68 if lower_busy <= bottom_busy else 80
    author_enabled = min(lower_busy, bottom_busy) < 0.35

    # For diary page body, inspect outer margins and quiet header/footer bands
    top_date_busy = _band_busyness(activity, 0.04, 0.13, 0.10, 0.55)
    footer_grat_busy = _band_busyness(activity, 0.84, 0.94, 0.10, 0.88)

    # Detect left/right decorative borders inside 6%-18% and 82%-94%
    left_border_busy = _band_busyness(activity, 0.18, 0.82, 0.04, 0.13)
    right_border_busy = _band_busyness(activity, 0.18, 0.82, 0.87, 0.96)
    body_x = 14 if left_border_busy > 0.10 else 10
    body_right = 86 if right_border_busy > 0.10 else 90
    body_w = body_right - body_x

    fields = {
        "title": {
            "enabled": not has_center_art,
            "x": 14,
            "y": best_title_y,
            "w": 72,
            "align": "center",
        },
        "author": {
            "enabled": author_enabled,
            "x": 20,
            "y": author_y,
            "w": 60,
            "align": "center",
        },
        "date": {
            "enabled": True,
            "x": body_x,
            "y": 6 if top_date_busy < 0.25 else 11,
            "w": 48,
        },
        "body": {
            "enabled": True,
            "x": body_x,
            "y": 17,
            "w": body_w,
            "h": 64,
        },
        "grateful": {
            "enabled": True,
            "x": body_x,
            "y": 86 if footer_grat_busy < 0.25 else 82,
            "w": body_w,
        },
    }

    return {
        "kind": kind if kind in {"cover", "page", "both"} else "both",
        "is_dark": is_dark,
        "ink_color": ink_color,
        "paper_hex": "#{:02x}{:02x}{:02x}".format(
            int(med_rgb[0]), int(med_rgb[1]), int(med_rgb[2])
        ),
        "has_center_art": has_center_art,
        "metrics": {
            "upper_busy": round(upper_busy, 3),
            "center_busy": round(center_busy, 3),
            "lower_busy": round(lower_busy, 3),
        },
        "fields": fields,
    }


def load_templates_registry(templates_dir: Path) -> list[dict[str, Any]]:
    """Read custom template definitions from templates.json."""
    reg_path = templates_dir / "templates.json"
    if not reg_path.is_file():
        return []
    try:
        data = json.loads(reg_path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except Exception:
        return []


def save_templates_registry(templates_dir: Path, items: list[dict[str, Any]]) -> None:
    """Persist custom template definitions into templates.json."""
    templates_dir.mkdir(parents=True, exist_ok=True)
    reg_path = templates_dir / "templates.json"
    reg_path.write_text(json.dumps(items, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Decode a diary template image into layout JSON.")
    parser.add_argument("image", type=Path, help="Path to template image")
    parser.add_argument("--kind", default="both", choices=["cover", "page", "both"])
    args = parser.parse_args()
    decoded = decode_template_image(args.image.read_bytes(), kind=args.kind)
    print(json.dumps(decoded, indent=2))
