/*
 * Purpose: Inline bold (**text**) parser, React renderer, pagination stripper, and Ctrl+B textarea selection toggle helper.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-15
 */

import React from "react";

const BOLD_SPAN_RE = /\*\*([^\n*]+?)\*\*/g;

/**
 * Parse inline **bold** segments while preserving newlines and leaving unmatched asterisks literal.
 */
export function parseBoldSegments(text) {
  const src = text || "";
  if (!src || !src.includes("**")) {
    return src ? [{ text: src, bold: false }] : [];
  }

  const out = [];
  let lastIdx = 0;
  BOLD_SPAN_RE.lastIndex = 0;
  let m;
  while ((m = BOLD_SPAN_RE.exec(src)) !== null) {
    if (m.index > lastIdx) {
      out.push({ text: src.slice(lastIdx, m.index), bold: false });
    }
    out.push({ text: m[1], bold: true });
    lastIdx = m.index + m[0].length;
  }
  if (lastIdx < src.length) {
    out.push({ text: src.slice(lastIdx), bold: false });
  }
  return out;
}

export function renderFormattedText(text) {
  const segments = parseBoldSegments(text);
  if (segments.length === 0) return null;
  if (segments.length === 1 && !segments[0].bold) return segments[0].text;
  return segments.map((seg, i) =>
    seg.bold ? (
      <strong key={i} className="diary-bold">
        {seg.text}
      </strong>
    ) : (
      <React.Fragment key={i}>{seg.text}</React.Fragment>
    )
  );
}

export function stripFormattingMarkers(text) {
  return (text || "").replace(BOLD_SPAN_RE, "$1");
}

/**
 * Toggle **bold** around the current textarea selection or insert markers at the caret.
 */
export function toggleBoldInSelection(value, selectionStart, selectionEnd) {
  const src = value || "";
  const start = Math.max(0, Math.min(src.length, selectionStart ?? src.length));
  const end = Math.max(start, Math.min(src.length, selectionEnd ?? start));

  if (start === end) {
    const nextValue = `${src.slice(0, start)}****${src.slice(end)}`;
    return { nextValue, nextStart: start + 2, nextEnd: start + 2 };
  }

  const rawSelected = src.slice(start, end);
  // Case 1: User selected markers along with text: "**hello**"
  if (rawSelected.startsWith("**") && rawSelected.endsWith("**") && rawSelected.length > 4) {
    const inner = rawSelected.slice(2, -2);
    const nextValue = `${src.slice(0, start)}${inner}${src.slice(end)}`;
    return { nextValue, nextStart: start, nextEnd: start + inner.length };
  }

  // Case 2: Markers sit immediately outside the selection: "**[hello]**"
  if (start >= 2 && src.slice(start - 2, start) === "**" && src.slice(end, end + 2) === "**") {
    const nextValue = `${src.slice(0, start - 2)}${rawSelected}${src.slice(end + 2)}`;
    return {
      nextValue,
      nextStart: start - 2,
      nextEnd: end - 2,
    };
  }

  // Case 3: Wrap selected text cleanly (keep outer whitespace outside markers)
  const leading = rawSelected.match(/^\s*/)?.[0] || "";
  const trailing = rawSelected.match(/\s*$/)?.[0] || "";
  const core = rawSelected.slice(leading.length, rawSelected.length - trailing.length);
  if (!core) {
    const nextValue = `${src.slice(0, start)}****${src.slice(end)}`;
    return { nextValue, nextStart: start + 2, nextEnd: start + 2 };
  }

  const wrapped = `${leading}**${core}**${trailing}`;
  const nextValue = `${src.slice(0, start)}${wrapped}${src.slice(end)}`;
  return {
    nextValue,
    nextStart: start + leading.length + 2,
    nextEnd: start + leading.length + 2 + core.length,
  };
}
