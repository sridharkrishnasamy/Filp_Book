/*
 * Purpose: Vitest and React Testing Library tests covering Landing, Library, NewBook, and Editor routes.
 * Current Status: Complete (4/4 route tests passing).
 * Updated: 2026-12-11
 */

import React from "react";
import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-pageflip", () => {
  const MockFlipBook = React.forwardRef(function MockFlipBook({ children }, ref) {
    React.useImperativeHandle(ref, () => ({
      pageFlip: () => ({
        flipPrev: vi.fn(),
        flipNext: vi.fn(),
        flip: vi.fn(),
        turnToPage: vi.fn(),
      }),
    }));
    return <div data-testid="flipbook-mock">{children}</div>;
  });
  return { default: MockFlipBook };
});

vi.mock("../api/client", () => ({
  listTemplates: vi.fn(),
  getTemplatesCatalog: vi.fn(),
  decodeTemplatePreview: vi.fn(),
  listBooks: vi.fn(),
  getBook: vi.fn(),
  createBook: vi.fn(),
  updateBook: vi.fn(),
  deleteBook: vi.fn(),
  getStorageStats: vi.fn(),
  uploadCustomTemplate: vi.fn(),
  previewDiaryImport: vi.fn(),
  importDiary: vi.fn(),
  addDiaryEntry: vi.fn(),
  updatePage: vi.fn(),
  attachPagePhoto: vi.fn(),
  removePagePhoto: vi.fn(),
  deletePage: vi.fn(),
  restorePage: vi.fn(),
  createShareLink: vi.fn(),
  revokeShareLink: vi.fn(),
  getSharedBook: vi.fn(),
  getExportBackupUrl: vi.fn(() => "/api/books/book-1/export"),
  getExportPdfUrl: vi.fn(() => "/api/books/book-1/export-pdf"),
  uploadFiles: vi.fn(),
}));

import * as api from "../api/client";
import App from "../App";

function renderRoute(initialEntry) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <App />
    </MemoryRouter>
  );
}

describe("Flipbook Diary Mockup UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listTemplates.mockResolvedValue([
      "theme:cream",
      "theme:handmade",
      "theme:night",
      "theme:pastel",
      "theme:grid",
    ]);
    api.getTemplatesCatalog.mockResolvedValue([
      { id: "theme:cream", name: "Cream leaves", kind: "both", builtin: true },
      { id: "theme:handmade", name: "Hand-made photo", kind: "both", builtin: true },
      { id: "theme:night", name: "Night sky", kind: "both", builtin: true },
      { id: "theme:pastel", name: "Blush bloom", kind: "both", builtin: true },
      { id: "theme:grid", name: "Bullet grid", kind: "both", builtin: true },
    ]);
    api.getStorageStats.mockResolvedValue({
      uploads_bytes: 1024 * 1024,
      db_bytes: 512 * 1024,
      total_bytes: 1536 * 1024,
      limit_bytes: 512 * 1024 * 1024,
      books_count: 1,
      pages_count: 3,
    });
    api.listBooks.mockResolvedValue([
      {
        id: "book-1",
        title: "Our Memories",
        author: "Priya",
        grateful: "Warm sunlight",
        template: "theme:cream",
        font: "Caveat",
        created: "2026-12-10T00:00:00Z",
        updated: "2026-12-11T00:00:00Z",
        page_count: 3,
      },
    ]);
    api.getBook.mockResolvedValue({
      book: {
        id: "book-1",
        title: "Our Memories",
        author: "Priya",
        grateful: "Warm sunlight",
        template: "theme:cream",
        font: "Caveat",
        created: "2026-12-10T00:00:00Z",
        page_count: 3,
      },
      pages: [
        {
          id: "p1",
          book_id: "book-1",
          type: "diary",
          date: "23/10/2025",
          day: 3,
          text: "First day entry",
          mood: "happy",
          weather: "sunny",
        },
        {
          id: "p2",
          book_id: "book-1",
          type: "diary",
          date: "24/10/2025",
          day: 4,
          text: "Second day entry",
        },
        {
          id: "p3",
          book_id: "book-1",
          type: "diary",
          date: "25/10/2025",
          day: 5,
          text: "Third day entry",
        },
      ],
    });
  });

  it("renders landing page and cycles interactive demo entries", async () => {
    const user = userEvent.setup();
    renderRoute("/");

    expect(
      screen.getByText("Turn your daily pages into a book you can flip.")
    ).toBeInTheDocument();
    expect(screen.getByText("23/10/2025")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("24/10/2025")).toBeInTheDocument();
  });

  it("renders library books, storage bar, and page count in delete confirmation", async () => {
    const user = userEvent.setup();
    renderRoute("/library");

    await waitFor(() => {
      expect(screen.getAllByText("Our Memories").length).toBeGreaterThan(0);
    });
    expect(screen.getByText(/1\.5 MB of 512 MB/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete Our Memories" }));
    const dialog = screen.getByRole("alertdialog", { name: "Confirm book deletion" });
    expect(dialog).toHaveTextContent("3 pages");
  });

  it("renders new book live preview with 110 char counter", async () => {
    const user = userEvent.setup();
    renderRoute("/new");

    const authorInput = screen.getByPlaceholderText("Your name");
    await user.type(authorInput, "Kiran");
    expect(screen.getByTestId("cover-author")).toHaveTextContent("Kiran");

    const gratefulInput = screen.getByPlaceholderText("Shown on every page");
    await user.type(gratefulInput, "Coffee");
    expect(screen.getByText("6 / 110")).toBeInTheDocument();
  });

  it("renders editor with flipbook counts, day circle, and soft-delete undo", async () => {
    api.deletePage.mockResolvedValue({ ok: true, soft_deleted: true });
    const user = userEvent.setup();
    renderRoute("/books/book-1");

    await waitFor(() => {
      expect(screen.getByTestId("cover-author")).toHaveTextContent("Priya");
    });

    // 3 diary pages -> 1 blank filler added -> 4 inner + cover + back = 6 total
    expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 1 of 6");
    expect(screen.getByTestId("count-summary")).toHaveTextContent(
      "6 pages total (4 inner + cover + back • 1 blank added)"
    );
    expect(screen.getByLabelText("Thursday")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(screen.getByText(/Entry deleted \(8s to undo\)/i)).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Undo" })).toBeInTheDocument();

    // Switch to Cover editing tab and verify live cover preview & title update
    await user.click(screen.getByRole("button", { name: "Cover", exact: true }));
    expect(screen.getByText("Cover preview")).toBeInTheDocument();
    expect(screen.getAllByTestId("cover-title")[0]).toHaveTextContent("Our Memories");

    // Edit Book name without saving, then attempt to leave via Library -> shows Save / Don't save / Cancel
    const titleInputs = screen.getAllByDisplayValue("Our Memories");
    await user.clear(titleInputs[0]);
    await user.type(titleInputs[0], "Edited Title");
    await user.click(screen.getByRole("button", { name: /library/i }));

    const unsavedDialog = screen.getByRole("alertdialog", { name: "Unsaved changes" });
    expect(unsavedDialog).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Don't save" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog", { name: "Unsaved changes" })).not.toBeInTheDocument();
  });
});
