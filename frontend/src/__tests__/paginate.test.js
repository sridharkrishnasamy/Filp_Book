/*
 * Purpose: Vitest unit tests verifying diary text pagination for short, 4,000-character, and unspaced long-word inputs.
 * Current Status: Complete (3/3 pagination tests passing).
 * Updated: 2026-12-11
 */

import { describe, expect, it } from "vitest";
import { paginateText } from "../utils/paginate";

describe("paginateText", () => {
  it("keeps short entries on a single page", () => {
    const chunks = paginateText("Short diary entry.", null);
    expect(chunks).toEqual(["Short diary entry."]);
  });

  it("splits 4,000-character entries into multiple chunks", () => {
    const longText = Array.from({ length: 400 }, () => "morningwalk").join(" ");
    const chunks = paginateText(longText, null, 700);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.join(" ").replace(/\s+/g, " ").trim()).toBe(longText);
  });

  it("splits very long unspaced words without losing characters", () => {
    const hugeWord = "a".repeat(1600);
    const chunks = paginateText(hugeWord, null, 700);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("")).toBe(hugeWord);
  });
});
