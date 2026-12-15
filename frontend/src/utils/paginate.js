/*
 * Purpose: Split long diary entries and unspaced words into page-sized chunks via DOM measurement or fallback.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import { stripFormattingMarkers } from "./richText";

/**
 * Split a diary entry string into page-sized chunks using a hidden DOM element
 * matching the exact CSS dimensions/font of DiaryPage.
 */
export function paginateText(text, measureBodyEl, fallbackChars = 700) {
  const source = (text || "").trim();
  if (!source) return [""];

  // Fallback for test environments (e.g. jsdom where layout metrics are 0)
  if (!measureBodyEl || measureBodyEl.clientHeight === 0) {
    const chunks = [];
    let remaining = source;
    while (remaining.length > fallbackChars) {
      let cut = remaining.lastIndexOf(" ", fallbackChars);
      if (cut <= 0) cut = fallbackChars;
      chunks.push(remaining.slice(0, cut).trim());
      remaining = remaining.slice(cut).trimStart();
    }
    if (remaining.trim()) chunks.push(remaining.trim());
    return chunks.length ? chunks : [""];
  }

  const out = [];
  let acc = "";
  const tokens = source.split(/(\s+)/);

  const pushChunk = (val) => {
    const trimmed = val.trim();
    if (trimmed) out.push(trimmed);
  };

  const splitLongWord = (word) => {
    let piece = "";
    for (const ch of word) {
      measureBodyEl.textContent = stripFormattingMarkers(piece + ch);
      if (measureBodyEl.scrollHeight > measureBodyEl.clientHeight + 1 && piece) {
        pushChunk(piece);
        piece = ch;
      } else {
        piece += ch;
      }
    }
    return piece;
  };

  for (const token of tokens) {
    measureBodyEl.textContent = stripFormattingMarkers(acc + token);
    if (measureBodyEl.scrollHeight > measureBodyEl.clientHeight + 1) {
      if (acc.trim()) {
        pushChunk(acc);
        acc = token.trimStart();
        measureBodyEl.textContent = stripFormattingMarkers(acc);
        if (measureBodyEl.scrollHeight > measureBodyEl.clientHeight + 1 && acc) {
          acc = splitLongWord(acc);
        }
      } else {
        acc = splitLongWord(token);
      }
    } else {
      acc += token;
    }
  }

  if (acc.trim()) {
    pushChunk(acc);
  }
  return out.length ? out : [""];
}
