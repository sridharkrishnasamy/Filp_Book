/*
 * Purpose: Integration regression test verifying real react-pageflip (HTMLFlipBook) inside React.StrictMode stays visible on open, save, cover edit, and entry addition.
 * Current Status: Passing with Vitest.
 * Updated: 2026-12-14
 */

import React from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("../api/client", () => ({
  listTemplates: vi.fn(async () => ["theme:cream"]),
  getTemplatesCatalog: vi.fn(async () => [
    { id: "theme:cream", name: "Cream leaves", builtin: true },
  ]),
  getBook: vi.fn(),
  updatePage: vi.fn(),
  addDiaryEntry: vi.fn(),
  updateBook: vi.fn(),
}));

import * as api from "../api/client";
import EditorPage from "../pages/EditorPage";

function getShownCount(container) {
  return [...container.querySelectorAll(".stf__item")].filter(
    (el) => el.style.display && el.style.display !== "none"
  ).length;
}

describe("Real HTMLFlipBook + StrictMode rendering", () => {
  it("keeps flipbook pages visible on open, on-page edit, save, cover update, and new entry", async () => {
    const origFonts = document.fonts;
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { load: () => new Promise((r) => setTimeout(r, 20)) },
    });

    try {
      const pagesState = [
        { id: "p1", book_id: "b1", type: "diary", date: "14/12/2026", day: 3, text: "One", photo_urls: [] },
        { id: "p2", book_id: "b1", type: "diary", date: "15/12/2026", day: 0, text: "Two", photo_urls: [] },
        { id: "p3", book_id: "b1", type: "diary", date: "16/12/2026", day: 1, text: "Three", photo_urls: [] },
      ];
      api.getBook.mockImplementation(async () => ({
        book: {
          id: "b1",
          title: "owwn",
          author: "nladnc",
          grateful: "",
          template: "theme:cream",
          font: "Caveat",
          font_size: "normal",
          cover_font_size: "large",
          back_text: "The End",
        },
        pages: pagesState.map((p) => ({ ...p })),
      }));
      api.updatePage.mockImplementation(async (pid, patch) => {
        await new Promise((r) => setTimeout(r, 35));
        const idx = pagesState.findIndex((p) => p.id === pid);
        if (idx !== -1) pagesState[idx] = { ...pagesState[idx], ...patch };
        return { page: pagesState[idx] };
      });
      api.addDiaryEntry.mockImplementation(async (_bid, payload) => {
        await new Promise((r) => setTimeout(r, 35));
        const created = { id: "p4", book_id: "b1", type: "diary", photo_urls: [], ...payload };
        pagesState.push(created);
        return { page: created };
      });
      api.updateBook.mockImplementation(async (_bid, patch) => ({
        book: { id: "b1", title: "owwn", author: "nladnc", ...patch },
      }));

      const user = userEvent.setup();
      const { container } = render(
        <React.StrictMode>
          <MemoryRouter initialEntries={["/books/b1"]}>
            <Routes>
              <Route path="/books/:id" element={<EditorPage />} />
            </Routes>
          </MemoryRouter>
        </React.StrictMode>
      );

      await waitFor(() => expect(screen.getByText("page 1 of 6")).toBeInTheDocument());
      await waitFor(() => expect(getShownCount(container)).toBeGreaterThan(0));

      await user.click(screen.getByRole("button", { name: /14 Dec Thu/i }));
      await act(async () => {
        await new Promise((r) => setTimeout(r, 80));
      });
      expect(getShownCount(container)).toBe(2);

      await user.click(screen.getByRole("button", { name: "Edit entry 15/12/2026" }));
      expect(getShownCount(container)).toBe(2);

      await user.type(screen.getByPlaceholderText("What happened today?"), " edited");
      await user.click(screen.getByRole("button", { name: "Save" }));
      await screen.findByText("Entry saved");
      await waitFor(() => expect(getShownCount(container)).toBe(2));

      await user.click(screen.getByRole("button", { name: "Cover", exact: true }));
      await user.type(screen.getByDisplayValue("owwn"), "2");
      await user.click(screen.getByRole("button", { name: "Save cover" }));
      await screen.findByText("Cover & book details saved");
      expect(getShownCount(container)).toBe(2);

      await user.click(screen.getByRole("button", { name: "Add entry" }));
      await user.type(screen.getByPlaceholderText("What happened today?"), "Fourth entry");
      const addBtns = screen.getAllByRole("button", { name: "Add entry" });
      await user.click(addBtns[addBtns.length - 1]);
      await screen.findByText("New entry added");
      await waitFor(() => expect(getShownCount(container)).toBe(2));
    } finally {
      Object.defineProperty(document, "fonts", { configurable: true, value: origFonts });
    }
  });
});
