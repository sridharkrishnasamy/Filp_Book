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
  updateSharedBook: vi.fn(),
  addSharedDiaryEntry: vi.fn(),
  updateSharedPage: vi.fn(),
  attachSharedPagePhoto: vi.fn(),
  removeSharedPagePhoto: vi.fn(),
  deleteSharedPage: vi.fn(),
  restoreSharedPage: vi.fn(),
  getExportBackupUrl: vi.fn(() => "/api/books/book-1/export"),
  getExportPdfUrl: vi.fn(() => "/api/books/book-1/export-pdf"),
  getSharedExportBackupUrl: vi.fn(() => "/api/shared/tok-1/export"),
  getSharedExportPdfUrl: vi.fn(() => "/api/shared/tok-1/export-pdf"),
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

  it("renders landing page with dynamic library preview and cycles entries", async () => {
    const user = userEvent.setup();
    renderRoute("/");

    expect(
      screen.getByText("Turn your daily pages into a book you can flip.")
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("First day entry")).toBeInTheDocument();
    });
    expect(screen.getByText("Warm sunlight")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open book/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /next/i }));
    expect(screen.getByText("Second day entry")).toBeInTheDocument();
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

    const titleInput = screen.getByPlaceholderText("My Diary");
    expect(titleInput).toHaveValue("");
    await user.type(titleInput, "Travel Notes");
    expect(screen.getByTestId("cover-title").textContent).toBe("Travel\nNotes");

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

    // Switch to Cover editing tab and verify live cover preview, 2-line title & back phrase update
    await user.click(screen.getByRole("button", { name: "Cover", exact: true }));
    expect(screen.getByText("Cover preview")).toBeInTheDocument();
    expect(screen.getAllByTestId("cover-title")[0].textContent).toBe("Our\nMemories");
    expect(screen.getByText("Cover font size")).toBeInTheDocument();
    expect(screen.getByTestId("back-cover-phrase")).toHaveTextContent("The End");

    await user.click(screen.getByRole("button", { name: "To be continued..." }));
    expect(screen.getAllByTestId("back-cover-phrase")[0]).toHaveTextContent(
      "To be continued..."
    );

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

    // Zoom & Move controls + overflow-hidden viewport + Reset
    const viewport = screen.getByTestId("book-viewport");
    expect(viewport).toHaveClass("overflow-hidden");
    await user.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText("110%")).toBeInTheDocument();
    const moveBtn = screen.getByRole("button", { name: /move/i });
    await user.click(moveBtn);
    expect(moveBtn).toHaveAttribute("aria-pressed", "true");
    expect(viewport).toHaveClass("cursor-grab");
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(screen.getByText("100%")).toBeInTheDocument();

    // Preview mode minimizes left & right sidebars + bottom bar, and Exit preview restores them
    await user.click(screen.getByRole("button", { name: /^preview$/i }));
    expect(screen.queryByPlaceholderText("Filter entries...")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /show entries/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /show editor/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /exit preview/i }));
    expect(screen.getByPlaceholderText("Filter entries...")).toBeInTheDocument();
  });

  it("toggles allow-edit in share modal and opens editable shared workspace", async () => {
    api.createShareLink
      .mockResolvedValueOnce({ share_token: "tok-1", can_edit: false })
      .mockResolvedValueOnce({ share_token: "tok-1", can_edit: true });

    const user = userEvent.setup();
    renderRoute("/books/book-1");

    await waitFor(() => {
      expect(screen.getByTestId("cover-author")).toHaveTextContent("Priya");
    });

    await user.click(screen.getAllByRole("button", { name: /^share$/i })[0]);
    const checkbox = await screen.findByRole("checkbox", { name: /allow editing/i });
    expect(checkbox).not.toBeChecked();

    await user.click(checkbox);
    await waitFor(() => {
      expect(api.createShareLink).toHaveBeenLastCalledWith("book-1", true);
    });

    // Editable shared route (/view/:token) opens workspace without Delete book or Share
    api.getSharedBook.mockResolvedValue({
      book: {
        id: "book-1",
        title: "Our Memories",
        author: "Priya",
        grateful: "Warm sunlight",
        template: "theme:cream",
        font: "Caveat",
        created: "2026-12-10T00:00:00Z",
        share_token: "tok-1",
        share_can_edit: true,
        page_count: 1,
      },
      pages: [
        {
          id: "p1",
          book_id: "book-1",
          type: "diary",
          date: "23/10/2025",
          day: 3,
          text: "Shared entry text",
        },
      ],
    });

    renderRoute("/view/tok-1");
    await waitFor(() => {
      expect(screen.getByText("Shared edit access")).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue("Shared entry text")).toBeInTheDocument();
  });
});
