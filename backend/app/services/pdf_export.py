"""
Purpose: Render all pages of a Flipbook Diary (cover, diary pages with template overlays, images, text, back cover) into a multi-page PDF.
Current Status: Complete and ready for /api/books/{bid}/export-pdf.
Updated: 2026-12-11
"""

from io import BytesIO
from pathlib import Path
import re
from typing import Any

from PIL import Image, ImageDraw, ImageFont
import pymupdf

from app.config import settings

PAGE_W = 768
PAGE_H = 1024

DAYX = [72.4, 76.04, 79.62, 83.14, 86.39, 89.71, 93.1]
WEATHERX = {"sunny": 79.17, "cloudy": 83.79, "rainy": 88.35, "windy": 92.58}
MOODX = {"happy": 63.74, "calm": 69.34, "sad": 74.93, "tired": 80.6}


def _load_font(rel_path: str, size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidate = settings.fontsource_dir / rel_path
    if candidate.is_file():
        try:
            return ImageFont.truetype(str(candidate), size)
        except Exception:
            pass
    win_arial = Path("C:/Windows/Fonts/arial.ttf")
    if win_arial.is_file():
        try:
            return ImageFont.truetype(str(win_arial), size)
        except Exception:
            pass
    return ImageFont.load_default()


def _handwriting_font(
    font_name: str, size: int, *, bold: bool = False
) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    regular = {
        "Caveat": "caveat/files/caveat-latin-500-normal.woff",
        "Patrick Hand": "patrick-hand/files/patrick-hand-latin-400-normal.woff",
        "Kalam": "kalam/files/kalam-latin-400-normal.woff",
    }
    bold_map = {
        "Caveat": "caveat/files/caveat-latin-700-normal.woff",
        "Patrick Hand": "patrick-hand/files/patrick-hand-latin-400-normal.woff",
        "Kalam": "kalam/files/kalam-latin-700-normal.woff",
    }
    table = bold_map if bold else regular
    return _load_font(table.get(font_name, table["Caveat"]), size)


_BOLD_SEGMENT_RE = re.compile(r"\*\*([^\n*]+?)\*\*")


def _parse_bold_segments(text: str) -> list[tuple[str, bool]]:
    src = text or ""
    if "**" not in src:
        return [(src, False)] if src else [("", False)]
    parts: list[tuple[str, bool]] = []
    pos = 0
    for m in _BOLD_SEGMENT_RE.finditer(src):
        if m.start() > pos:
            parts.append((src[pos : m.start()], False))
        parts.append((m.group(1), True))
        pos = m.end()
    if pos < len(src):
        parts.append((src[pos:], False))
    return parts or [("", False)]


def _draw_rich_line(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    line: str,
    fill: str,
    regular_font: ImageFont.ImageFont,
    bold_font: ImageFont.ImageFont,
) -> None:
    cx = float(x)
    for seg_text, is_bold in _parse_bold_segments(line):
        if not seg_text:
            continue
        fnt = bold_font if is_bold else regular_font
        draw.text((cx, y), seg_text, fill=fill, font=fnt)
        if is_bold:
            # Subtle 1px horizontal reinforcement ensures single-weight fonts appear bold cleanly
            draw.text((cx + 0.8, y), seg_text, fill=fill, font=fnt)
        cx += draw.textlength(seg_text, font=fnt)


def _display_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    return _load_font("satisfy/files/satisfy-latin-400-normal.woff", size)


def _ui_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    return _load_font("nunito/files/nunito-latin-600-normal.woff", size)


def _wrap_lines(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.ImageFont,
    max_width: int,
) -> list[str]:
    lines: list[str] = []
    for para in (text or "").splitlines():
        if not para.strip():
            lines.append("")
            continue
        words = para.split(" ")
        cur = ""
        for word in words:
            test = f"{cur} {word}".strip() if cur else word
            if draw.textlength(test, font=font) <= max_width:
                cur = test
            else:
                if cur:
                    lines.append(cur)
                # Split very long unspaced words cleanly
                while draw.textlength(word, font=font) > max_width and len(word) > 1:
                    cut = len(word) - 1
                    while cut > 1 and draw.textlength(word[:cut], font=font) > max_width:
                        cut -= 1
                    lines.append(word[:cut])
                    word = word[cut:]
                cur = word
        if cur:
            lines.append(cur)
    return lines or [""]


def _draw_circle(draw: ImageDraw.ImageDraw, cx_pct: float, cy_pct: float, r_px: int, color: str) -> None:
    cx = int(PAGE_W * cx_pct / 100.0)
    cy = int(PAGE_H * cy_pct / 100.0)
    draw.ellipse([cx - r_px, cy - r_px, cx + r_px, cy + r_px], outline=color, width=3)


def _theme_colors(template: str) -> tuple[str, str, str]:
    if template == "theme:night":
        return "#1F1A17", "#F3EADF", "#D1C2B4"
    if template == "theme:pastel":
        return "#F3E5D4", "#6B3E26", "#73594C"
    if template == "theme:grid":
        return "#FFFFFF", "#4A3626", "#73594C"
    return "#FBF7EC", "#6B3E26", "#73594C"


def _format_balanced_cover_title(title: str) -> list[str]:
    clean = (title or "").strip()
    if not clean:
        return []
    if "\n" in clean:
        return [line.strip() for line in clean.splitlines() if line.strip()][:3]
    words = clean.split()
    if len(words) <= 1:
        return [clean]
    if len(words) == 2:
        return [words[0], words[1]]
    best_split = 1
    best_diff = 10**9
    for k in range(1, len(words)):
        l1 = " ".join(words[:k])
        l2 = " ".join(words[k:])
        diff = abs(len(l1) - len(l2))
        if diff < best_diff:
            best_diff = diff
            best_split = k
    return [" ".join(words[:best_split]), " ".join(words[best_split:])]


def _render_cover(book: dict[str, Any], is_back: bool = False) -> Image.Image:
    template = book.get("template") or "theme:cream"
    title = book.get("title") or "My Diary"
    author = (book.get("author") or "").strip()
    back_text = (book.get("back_text") or "").strip() or "The End"
    cover_size_key = book.get("cover_font_size") or book.get("back_font_size") or "large"

    cover_scale_map = {"small": 0.78, "normal": 0.92, "large": 1.08, "xl": 1.24}
    c_scale = cover_scale_map.get(cover_size_key, 1.08)

    back_size_map = {"small": 52, "normal": 68, "large": 86, "xl": 102}
    base_back_px = back_size_map.get(cover_size_key, 86)
    if len(back_text) > 36:
        base_back_px = max(36, int(base_back_px * 0.65))
    elif len(back_text) > 18:
        base_back_px = max(42, int(base_back_px * 0.8))

    cover_jpg = settings.assets_dir / "cover.jpg"
    back_jpg = settings.assets_dir / "back-cover.jpg"

    if template in {"theme:cream", "theme:handmade"} and is_back and (back_jpg.is_file() or cover_jpg.is_file()):
        src_img = back_jpg if back_jpg.is_file() else cover_jpg
        with Image.open(src_img) as raw:
            im = raw.convert("RGB").resize((PAGE_W, PAGE_H), Image.Resampling.LANCZOS)
        draw = ImageDraw.Draw(im)
        b_font = _display_font(base_back_px)
        b_lines = _wrap_lines(draw, back_text, b_font, int(PAGE_W * 0.68))
        line_h = int(base_back_px * 1.24)
        start_y = int(PAGE_H * 0.45 - (len(b_lines) * line_h) / 2)
        for idx_l, b_line in enumerate(b_lines[:4]):
            btw = draw.textlength(b_line, font=b_font)
            bx = (PAGE_W - btw) / 2
            draw.text((bx, start_y + idx_l * line_h), b_line, fill="#4A3626", font=b_font)
        if title:
            sub_f = _handwriting_font(book.get("font") or "Caveat", 26)
            stw = draw.textlength(title, font=sub_f)
            draw.text(((PAGE_W - stw) / 2, PAGE_H * 0.84), title, fill="#73594C", font=sub_f)
        return im

    if template in {"theme:cream", "theme:handmade"} and cover_jpg.is_file() and not is_back:
        with Image.open(cover_jpg) as raw:
            im = raw.convert("RGB").resize((PAGE_W, PAGE_H), Image.Resampling.LANCZOS)
        draw = ImageDraw.Draw(im)
        if title:
            title_lines = _format_balanced_cover_title(title)
            longest = max((len(line) for line in title_lines), default=0)
            base_t = 76 if longest <= 10 else (64 if longest <= 16 else (50 if longest <= 26 else 38))
            t_size = max(28, int(base_t * c_scale))
            t_font = _display_font(t_size)
            wrapped_t: list[str] = []
            for tl in title_lines:
                wrapped_t.extend(_wrap_lines(draw, tl, t_font, int(PAGE_W * 0.72)))
            line_h = int(t_size * 1.18)
            start_y = int(PAGE_H * 0.43 - (len(wrapped_t[:3]) * line_h) / 2)
            for idx_l, t_line in enumerate(wrapped_t[:3]):
                ttw = draw.textlength(t_line, font=t_font)
                tx = (PAGE_W - ttw) / 2
                draw.text((tx, start_y + idx_l * line_h), t_line, fill="#4A3626", font=t_font)
        if author:
            base_a = 38 if len(author) <= 18 else (30 if len(author) <= 28 else 22)
            size = max(18, int(base_a * c_scale))
            font = _display_font(size)
            tw = draw.textlength(author, font=font)
            x = PAGE_W * 0.265 + (PAGE_W * 0.47 - tw) / 2
            y = PAGE_H * 0.765
            draw.text((x, y), author, fill="#4A3626", font=font)
        return im

    bg, fg, sub = _theme_colors(template)
    im = Image.new("RGB", (PAGE_W, PAGE_H), bg)
    draw = ImageDraw.Draw(im)
    draw.rectangle([28, 28, PAGE_W - 28, PAGE_H - 28], outline="#DFD3BC", width=2)

    front_px = max(36, int(58 * c_scale))
    heading_font = _display_font(base_back_px if is_back else front_px)
    sub_font = _handwriting_font(book.get("font") or "Caveat", max(22, int(30 * c_scale)))
    label_font = _ui_font(18)

    if is_back:
        h_lines = _wrap_lines(draw, back_text, heading_font, int(PAGE_W * 0.72))
        h_step = int(base_back_px * 1.24)
    else:
        raw_t_lines = _format_balanced_cover_title(title)
        h_lines = []
        for tl in raw_t_lines:
            h_lines.extend(_wrap_lines(draw, tl, heading_font, int(PAGE_W * 0.72)))
        h_step = int(front_px * 1.2)

    h_top = int(PAGE_H * 0.43 - (len(h_lines[:4]) * h_step) / 2)
    for idx_l, h_line in enumerate(h_lines[:4]):
        tw = draw.textlength(h_line, font=heading_font)
        draw.text(((PAGE_W - tw) / 2, h_top + idx_l * h_step), h_line, fill=fg, font=heading_font)
    div_y = min(int(PAGE_H * 0.65), h_top + len(h_lines[:4]) * h_step + 14)
    draw.line([(PAGE_W * 0.42, div_y), (PAGE_W * 0.58, div_y)], fill="#DFD3BC", width=2)

    sub_text = title if is_back else (f"By: {author}" if author else "")
    if sub_text:
        sw = draw.textlength(sub_text, font=sub_font)
        draw.text(((PAGE_W - sw) / 2, div_y + 18), sub_text, fill=sub, font=sub_font)

    if not is_back:
        footer = f"Theme: {template.replace('theme:', '').title()}"
        fw = draw.textlength(footer, font=label_font)
        draw.text(((PAGE_W - fw) / 2, PAGE_H * 0.90), footer, fill=sub, font=label_font)
    return im


def _render_diary_pages(book: dict[str, Any], page: dict[str, Any]) -> list[Image.Image]:
    template = book.get("template") or "theme:cream"
    font_name = book.get("font") or "Caveat"
    font_size_key = book.get("font_size") or "normal"
    body_px = {"small": 17, "normal": 22, "large": 28, "xl": 34}.get(font_size_key, 22)
    diary_jpg = settings.assets_dir / "diary.jpg"
    use_diary_template = template in {"theme:cream", "theme:handmade"} and diary_jpg.is_file()

    bg, fg, sub = _theme_colors(template)
    body_font = _handwriting_font(font_name, body_px)
    body_bold_font = _handwriting_font(font_name, body_px, bold=True)
    date_font = _handwriting_font(font_name, 26)
    grat_font = _handwriting_font(font_name, 21)
    ui_font = _ui_font(16)

    scratch = Image.new("RGB", (PAGE_W, PAGE_H), bg)
    sdraw = ImageDraw.Draw(scratch)
    body_x = int(PAGE_W * 0.128)
    body_w = int(PAGE_W * 0.81)
    all_lines = _wrap_lines(sdraw, page.get("text") or "", body_font, body_w)

    lines_per_page = 22
    chunks = [all_lines[i : i + lines_per_page] for i in range(0, len(all_lines), lines_per_page)] or [[""]]

    rendered: list[Image.Image] = []
    for idx, chunk_lines in enumerate(chunks):
        if use_diary_template:
            with Image.open(diary_jpg) as raw:
                im = raw.convert("RGB").resize((PAGE_W, PAGE_H), Image.Resampling.LANCZOS)
            draw = ImageDraw.Draw(im)
            ink = "#4A3626"

            # Date & continuation
            date_str = page.get("date") or ""
            if idx > 0:
                date_str = f"{date_str} (contd.)".strip()
            draw.text((int(PAGE_W * 0.145), int(PAGE_H * 0.032)), date_str, fill=ink, font=date_font)

            # Day circle
            day = page.get("day")
            if isinstance(day, int) and 0 <= day < len(DAYX):
                _draw_circle(draw, DAYX[day], 5.37, 13, "#C9A24B")

            # Weather circle
            weather = page.get("weather")
            if weather in WEATHERX:
                _draw_circle(draw, WEATHERX[weather], 8.64, 15, "#C9A24B")

            # Mood circle
            mood = page.get("mood")
            if mood in MOODX:
                _draw_circle(draw, MOODX[mood], 87.06, 17, "#C9A24B")

            # Ruled lines start on line 2 (226px, below "Today's Reflections & Memories")
            y = 226
            line_step = {"small": 26, "normal": 26, "large": 32, "xl": 38}.get(font_size_key, 26)
            for line in chunk_lines:
                _draw_rich_line(draw, body_x, y, line, ink, body_font, body_bold_font)
                y += line_step

            # Attached photos on first chunk (up to 3)
            if idx == 0:
                p_urls = [u for u in (page.get("photo_urls") or []) if isinstance(u, str) and u]
                if not p_urls and page.get("photo_url"):
                    p_urls = [page["photo_url"]]
                for p_idx, p_url in enumerate(p_urls[:3]):
                    if not p_url.startswith("/uploads/"):
                        continue
                    fname = p_url.removeprefix("/uploads/").strip("/")
                    p_path = (settings.uploads_dir / fname).resolve()
                    if p_path.parent == settings.uploads_dir.resolve() and p_path.is_file():
                        with Image.open(p_path) as att:
                            att_rgb = att.convert("RGB")
                            thumb_sz = (128, 128) if len(p_urls) > 1 else (150, 150)
                            att_rgb.thumbnail(thumb_sz, Image.Resampling.LANCZOS)
                            px = PAGE_W - 52 - att_rgb.width - p_idx * (thumb_sz[0] + 10)
                            im.paste(att_rgb, (max(48, px), int(PAGE_H * 0.66)))

            # Grateful text
            grat = page.get("grateful") if page.get("grateful") is not None else (book.get("grateful") or "")
            if grat:
                grat_lines = _wrap_lines(draw, grat, grat_font, int(PAGE_W * 0.39))
                gy = int(PAGE_H * 0.854)
                for g_idx, g_line in enumerate(grat_lines[:3]):
                    gx = int(PAGE_W * (0.235 if g_idx == 0 else 0.075))
                    draw.text((gx, gy), g_line, fill=ink, font=grat_font)
                    gy += 26
        else:
            im = Image.new("RGB", (PAGE_W, PAGE_H), bg)
            draw = ImageDraw.Draw(im)
            draw.rectangle([28, 28, PAGE_W - 28, PAGE_H - 28], outline="#DFD3BC", width=1)
            date_str = page.get("date") or ""
            if idx > 0:
                date_str = f"{date_str} (contd.)"
            draw.text((48, 48), date_str, fill=fg, font=date_font)
            draw.line([(48, 92), (PAGE_W - 48, 92)], fill="#DFD3BC", width=2)

            y = 112
            line_step = {"small": 26, "normal": 30, "large": 36, "xl": 42}.get(font_size_key, 30)
            for line in chunk_lines:
                _draw_rich_line(draw, 48, y, line, fg, body_font, body_bold_font)
                y += line_step

            if idx == 0:
                p_urls = [u for u in (page.get("photo_urls") or []) if isinstance(u, str) and u]
                if not p_urls and page.get("photo_url"):
                    p_urls = [page["photo_url"]]
                for p_idx, p_url in enumerate(p_urls[:3]):
                    if not p_url.startswith("/uploads/"):
                        continue
                    fname = p_url.removeprefix("/uploads/").strip("/")
                    p_path = (settings.uploads_dir / fname).resolve()
                    if p_path.parent == settings.uploads_dir.resolve() and p_path.is_file():
                        with Image.open(p_path) as att:
                            att_rgb = att.convert("RGB")
                            att_rgb.thumbnail((128, 128), Image.Resampling.LANCZOS)
                            px = 48 + p_idx * 140
                            im.paste(att_rgb, (px, PAGE_H - 245))

            grat = page.get("grateful") if page.get("grateful") is not None else (book.get("grateful") or "")
            if grat:
                draw.line([(48, PAGE_H - 96), (PAGE_W - 48, PAGE_H - 96)], fill="#DFD3BC", width=1)
                draw.text((48, PAGE_H - 78), f"Grateful for: {grat}", fill=sub, font=ui_font)

        rendered.append(im)
    return rendered


def _render_image_page(page: dict[str, Any]) -> Image.Image:
    im = Image.new("RGB", (PAGE_W, PAGE_H), "#FFFFFF")
    url = page.get("url") or ""
    if url.startswith("/uploads/"):
        fname = url.removeprefix("/uploads/").strip("/")
        p_path = (settings.uploads_dir / fname).resolve()
        if p_path.parent == settings.uploads_dir.resolve() and p_path.is_file():
            with Image.open(p_path) as pic:
                pic_rgb = pic.convert("RGB")
                pic_rgb.thumbnail((PAGE_W - 48, PAGE_H - 48), Image.Resampling.LANCZOS)
                x = (PAGE_W - pic_rgb.width) // 2
                y = (PAGE_H - pic_rgb.height) // 2
                im.paste(pic_rgb, (x, y))
    return im


def _render_text_page(book: dict[str, Any], page: dict[str, Any]) -> Image.Image:
    template = book.get("template") or "theme:cream"
    bg, fg, _ = _theme_colors(template)
    im = Image.new("RGB", (PAGE_W, PAGE_H), bg)
    draw = ImageDraw.Draw(im)
    font = _ui_font(20)
    lines = _wrap_lines(draw, page.get("text") or "", font, PAGE_W - 96)
    y = 56
    for line in lines[:28]:
        draw.text((48, y), line, fill=fg, font=font)
        y += 30
    return im


def build_book_pdf_bytes(book: dict[str, Any], pages: list[dict[str, Any]]) -> bytes:
    """Render cover, all book pages, odd-page filler, and back cover into a PDF byte buffer."""
    images: list[Image.Image] = [_render_cover(book, is_back=False)]
    inner_images: list[Image.Image] = []

    for page in pages:
        ptype = page.get("type")
        if ptype == "image":
            inner_images.append(_render_image_page(page))
        elif ptype == "text":
            inner_images.append(_render_text_page(book, page))
        else:
            inner_images.extend(_render_diary_pages(book, page))

    if len(inner_images) % 2 == 1:
        diary_jpg = settings.assets_dir / "diary.jpg"
        if (book.get("template") in {"theme:cream", "theme:handmade"}) and diary_jpg.is_file():
            with Image.open(diary_jpg) as raw:
                inner_images.append(raw.convert("RGB").resize((PAGE_W, PAGE_H), Image.Resampling.LANCZOS))
        else:
            bg, _, _ = _theme_colors(book.get("template") or "theme:cream")
            inner_images.append(Image.new("RGB", (PAGE_W, PAGE_H), bg))

    images.extend(inner_images)
    images.append(_render_cover(book, is_back=True))

    pdf = pymupdf.open()
    try:
        for img in images:
            buf = BytesIO()
            img.save(buf, format="JPEG", quality=88)
            pdf_page = pdf.new_page(width=420, height=560)  # A5-like 3:4 points
            pdf_page.insert_image(pdf_page.rect, stream=buf.getvalue())
        return pdf.tobytes()
    finally:
        pdf.close()
