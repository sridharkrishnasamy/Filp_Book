/*
 * Purpose: Vitest unit tests verifying diary text pagination for short, 4,000-character, and unspaced long-word inputs.
 * Current Status: Complete (3/3 pagination tests passing).
 * Updated: 2026-12-11
 */

import { describe, expect, it } from "vitest";
import { paginateText } from "../utils/paginate";
import { resolveBackendUrl } from "../utils/theme";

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

describe("resolveBackendUrl", () => {
  it("preserves relative URLs when no VITE_API_URL base is set", () => {
    expect(resolveBackendUrl("/api/books", "")).toBe("/api/books");
    expect(resolveBackendUrl("/uploads/photo.jpg", "")).toBe("/uploads/photo.jpg");
    expect(resolveBackendUrl("/templates/custom.png", "")).toBe("/templates/custom.png");
  });

  it("prepends backend origin cleanly for /api, /uploads, and /templates paths", () => {
    expect(resolveBackendUrl("/api/books", "https://api.example.com/")).toBe(
      "https://api.example.com/api/books"
    );
    expect(resolveBackendUrl("/uploads/a.jpg", "https://api.example.com")).toBe(
      "https://api.example.com/uploads/a.jpg"
    );
    expect(resolveBackendUrl("/templates/t.png", "https://api.example.com")).toBe(
      "https://api.example.com/templates/t.png"
    );
    // Static frontend assets and external/blob/data URLs remain untouched
    expect(resolveBackendUrl("/assets/cover.jpg", "https://api.example.com")).toBe(
      "/assets/cover.jpg"
    );
    expect(resolveBackendUrl("blob:http://localhost/123", "https://api.example.com")).toBe(
      "blob:http://localhost/123"
    );
    expect(resolveBackendUrl("https://cdn.example.com/x.png", "https://api.example.com")).toBe(
      "https://cdn.example.com/x.png"
    );
  });
});
