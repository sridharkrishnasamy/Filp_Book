/*
 * Purpose: Vitest and React Testing Library tests covering Landing, Library, NewBook, and Editor routes.
 * Current Status: Complete (4/4 route tests passing).
 * Updated: 2026-12-11
 */

import React from "react";
import { MemoryRouter } from "react-router-dom";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-pageflip", () => {
  const MockFlipBook = React.forwardRef(function MockFlipBook(
    { children, startPage = 0 },
    ref
  ) {
    React.useImperativeHandle(ref, () => ({
      pageFlip: () => ({
        flipPrev: vi.fn(),
        flipNext: vi.fn(),
        flip: vi.fn(),
        turnToPage: vi.fn(),
      }),
    }));
    return (
      <div data-testid="flipbook-mock" data-start-page={String(startPage)}>
        {children}
      </div>
    );
  });
  return { default: MockFlipBook };
});

vi.mock("../api/client", () => ({
  getStoredToken: vi.fn(),
  getStoredUser: vi.fn(),
  setStoredAuth: vi.fn(),
  clearStoredAuth: vi.fn(),
  loginAccount: vi.fn(),
  getCurrentUser: vi.fn(),
  logoutAccount: vi.fn(),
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
  transcribeSpeechChunk: vi.fn(),
  uploadFiles: vi.fn(),
}));

const mockRecorder = {
  pause: vi.fn(),
  resume: vi.fn(),
  stop: vi.fn(),
};
vi.mock("../utils/audioRecorder", () => ({
  startMicRecorder: vi.fn(async ({ onChunk }) => {
    setTimeout(() => {
      onChunk?.(new Blob(["wav"], { type: "audio/wav" }));
    }, 0);
    return mockRecorder;
  }),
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
    api.getStoredToken.mockReturnValue("mock-token");
    api.getStoredUser.mockReturnValue({ id: "sriii", name: "Sriii" });
    api.getCurrentUser.mockResolvedValue({ user: { id: "sriii", name: "Sriii" } });
    api.logoutAccount.mockResolvedValue();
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
    const delDialog = await screen.findByRole("alertdialog", { name: "Confirm entry deletion" });
    expect(delDialog).toBeInTheDocument();
    await user.click(within(delDialog).getByRole("button", { name: "Delete entry" }));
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

  it("opens Speech to Text from Voice button, selects Entry date, converts Tamil to Tanglish, and appends into entry", async () => {
    api.transcribeSpeechChunk.mockResolvedValue({
      text: "naan innaikku office poren.",
      language: "ta-tanglish",
      detected_language: "ta",
    });

    const user = userEvent.setup();
    renderRoute("/books/book-1");

    await waitFor(() => {
      expect(screen.getByDisplayValue("First day entry")).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: /voice/i }));
    await waitFor(() => {
      expect(screen.getAllByRole("heading", { name: "Speech to text" }).length).toBeGreaterThan(0);
    });

    // Entry date defaults to present (today YYYY-MM-DD) and lets user choose past/present/future dates
    const d = new Date();
    const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const entryDateInput = screen.getByLabelText("Entry date");
    expect(entryDateInput).toHaveValue(todayIso);
    expect(screen.getByLabelText("Spoken language")).toHaveValue("ta-tanglish");

    await user.clear(entryDateInput);
    await user.type(entryDateInput, "2027-01-15");
    expect(entryDateInput).toHaveValue("2027-01-15");

    await user.click(screen.getByRole("button", { name: "Toggle microphone" }));

    await waitFor(() => {
      expect(screen.getByLabelText("Transcribed diary text")).toHaveValue(
        "naan innaikku office poren."
      );
    });

    await user.click(screen.getByRole("button", { name: /insert into entry/i }));
    await waitFor(() => {
      expect(
        screen.getByDisplayValue("First day entry naan innaikku office poren.")
      ).toBeInTheDocument();
    });
    expect(screen.getByDisplayValue("15/01/2027")).toBeInTheDocument();
  });

  it("lands on Entry tab even when a newly created book has 0 entries", async () => {
    api.getBook.mockResolvedValueOnce({
      book: {
        id: "book-empty",
        title: "Fresh Book",
        author: "Priya",
        grateful: "",
        template: "theme:cream",
        font: "Caveat",
        created: "2026-12-14T00:00:00Z",
        page_count: 0,
      },
      pages: [],
    });

    renderRoute("/books/book-empty");
    await waitFor(() => {
      expect(screen.getByPlaceholderText("What happened today?")).toBeInTheDocument();
    });
    expect(screen.queryByText("Cover preview")).not.toBeInTheDocument();
  });

  it("supports up to 3 entry photos with crop dialog and lightbox preview", async () => {
    const user = userEvent.setup();
    const origCreateObjectURL = URL.createObjectURL;
    const origRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => "blob:mock-preview");
    URL.revokeObjectURL = vi.fn();

    try {
      const photos = [];
      api.getBook.mockResolvedValue({
        book: {
          id: "book-photos",
          title: "Photo Book",
          author: "Aria",
          grateful: "",
          template: "theme:cream",
          font: "Caveat",
          font_size: "normal",
          cover_font_size: "large",
          back_text: "The End",
          page_count: 1,
          share_token: null,
          share_can_edit: false,
        },
        pages: [
          {
            id: "page-1",
            book_id: "book-photos",
            type: "diary",
            date: "14/12/2026",
            day: 0,
            text: "Sunny day at the park.",
            mood: "happy",
            weather: "sunny",
            photo_url: null,
            photo_urls: [],
          },
        ],
      });
      api.attachPagePhoto.mockImplementation(async (_pid, file) => {
        photos.push(`/uploads/${file.name}`);
        return {
          page: {
            id: "page-1",
            book_id: "book-photos",
            type: "diary",
            date: "14/12/2026",
            day: 0,
            text: "Sunny day at the park.",
            mood: "happy",
            weather: "sunny",
            photo_url: photos[0] || null,
            photo_urls: [...photos],
          },
        };
      });
      api.removePagePhoto.mockImplementation(async (_pid, targetUrl) => {
        const idx = photos.indexOf(targetUrl);
        if (idx !== -1) photos.splice(idx, 1);
        return {
          page: {
            id: "page-1",
            book_id: "book-photos",
            type: "diary",
            date: "14/12/2026",
            day: 0,
            text: "Sunny day at the park.",
            mood: "happy",
            weather: "sunny",
            photo_url: photos[0] || null,
            photo_urls: [...photos],
          },
        };
      });

      renderRoute("/books/book-photos");
      await waitFor(() => {
        expect(screen.getByRole("button", { name: /photo \(0\/3\)/i })).toBeInTheDocument();
      });

      const fileInput = screen.getByLabelText("Upload entry photos");
      const files = [
        new File(["a"], "one.jpg", { type: "image/jpeg" }),
        new File(["b"], "two.jpg", { type: "image/jpeg" }),
        new File(["c"], "three.jpg", { type: "image/jpeg" }),
      ];
      await user.upload(fileInput, files);

      for (let i = 0; i < 3; i += 1) {
        const dialog = await screen.findByRole("dialog", { name: "Crop photo" });
        expect(dialog).toBeInTheDocument();
        await user.click(screen.getByRole("button", { name: "Add original" }));
      }

      await waitFor(() => {
        expect(screen.getByRole("button", { name: /photo \(3\/3\)/i })).toBeDisabled();
      });
      expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 2 of 4");
      expect(screen.getByTestId("flipbook-mock")).toHaveAttribute("data-start-page", "1");
      expect(screen.getByText("Attached photos (3/3)")).toBeInTheDocument();

      // Clicking photo directly on the DiaryPage opens lightbox and stays on page 2
      await user.click(screen.getByRole("button", { name: "Preview entry photo 1" }));
      expect(await screen.findByRole("dialog", { name: "Image preview" })).toBeInTheDocument();
      expect(screen.getByText("Photo 1 of 3")).toBeInTheDocument();
      expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 2 of 4");
      await user.click(screen.getByRole("button", { name: "Close preview" }));

      await user.click(screen.getByRole("button", { name: "Preview attached photo 1" }));
      const lightbox = await screen.findByRole("dialog", { name: "Image preview" });
      expect(lightbox).toBeInTheDocument();
      expect(screen.getByText("Photo 1 of 3")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Next photo" }));
      expect(screen.getByText("Photo 2 of 3")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Close preview" }));
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "Image preview" })).not.toBeInTheDocument();
      });

      await user.click(screen.getByRole("button", { name: "Remove photo 1" }));
      await waitFor(() => {
        expect(screen.getByText("Attached photos (2/3)")).toBeInTheDocument();
      });
      expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 2 of 4");
    } finally {
      URL.createObjectURL = origCreateObjectURL;
      URL.revokeObjectURL = origRevokeObjectURL;
    }
  });

  it("stays on the active page after editing, saving, or adding a new entry", async () => {
    const user = userEvent.setup();
    const pagesState = [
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
    ];

    api.getBook.mockImplementation(async () => ({
      book: {
        id: "book-1",
        title: "Our Memories",
        author: "Priya",
        grateful: "Warm sunlight",
        template: "theme:cream",
        font: "Caveat",
        page_count: pagesState.length,
      },
      pages: pagesState.map((p) => ({ ...p })),
    }));
    api.updatePage.mockImplementation(async (pid, patch) => {
      const idx = pagesState.findIndex((p) => p.id === pid);
      if (idx !== -1) {
        pagesState[idx] = { ...pagesState[idx], ...patch };
      }
      return { page: pagesState[idx] };
    });
    api.addDiaryEntry.mockImplementation(async (_bid, payload) => {
      const created = {
        id: "p4",
        book_id: "book-1",
        type: "diary",
        ...payload,
      };
      pagesState.push(created);
      return { page: created };
    });

    renderRoute("/books/book-1");
    await waitFor(() => {
      expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 1 of 6");
    });

    // Jump to page 3 (second diary entry)
    const jumpInput = screen.getByLabelText("Jump to page");
    await user.clear(jumpInput);
    await user.type(jumpInput, "3");
    await user.click(screen.getByRole("button", { name: "Go" }));

    await waitFor(() => {
      expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 3 of 6");
    });
    expect(screen.getByTestId("flipbook-mock")).toHaveAttribute("data-start-page", "2");

    // Click on-page Edit button for page 4 (25/10/2025) to switch editor cleanly
    await user.click(screen.getByRole("button", { name: "Edit entry 25/10/2025" }));
    expect(screen.getByDisplayValue("Third day entry")).toBeInTheDocument();

    // Switch back to page 3 (24/10/2025) and verify loading state during save
    await user.click(screen.getByRole("button", { name: "Edit entry 24/10/2025" }));
    let resolveSave;
    api.updatePage.mockImplementationOnce(
      (pid, patch) =>
        new Promise((resolve) => {
          resolveSave = () => {
            const idx = pagesState.findIndex((p) => p.id === pid);
            if (idx !== -1) pagesState[idx] = { ...pagesState[idx], ...patch };
            resolve({ page: pagesState[idx] });
          };
        })
    );

    const textarea = screen.getByPlaceholderText("What happened today?");
    await user.type(textarea, " — edited in place");
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Saving entry...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    resolveSave();

    await waitFor(() => {
      expect(api.updatePage).toHaveBeenCalledWith(
        "p2",
        expect.objectContaining({ text: "Second day entry — edited in place" })
      );
    });
    expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 3 of 6");
    expect(screen.getByTestId("flipbook-mock")).toHaveAttribute("data-start-page", "2");

    // Create a brand new entry -> must jump directly to the new entry page (page 5 of 6), not front cover
    await user.click(screen.getByRole("button", { name: "Add entry" }));
    const newTextarea = screen.getByPlaceholderText("What happened today?");
    await user.type(newTextarea, "Fourth brand new entry");
    const addButtons = screen.getAllByRole("button", { name: "Add entry" });
    await user.click(addButtons[addButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByTestId("page-indicator")).toHaveTextContent("page 5 of 6");
    });
    expect(screen.getByTestId("flipbook-mock")).toHaveAttribute("data-start-page", "4");
  });

  it("redirects unauthenticated users to login, hides private books on landing, and signs in", async () => {
    const user = userEvent.setup();
    api.getStoredToken.mockReturnValue("");
    api.getStoredUser.mockReturnValue(null);
    api.loginAccount.mockResolvedValue({
      token: "priv-tok",
      user: { id: "private", name: "Private" },
      expires_at: 9999999999,
    });

    // Landing stays public with demo diary (does NOT call listBooks when logged out)
    const { unmount } = renderRoute("/");
    expect(screen.getByRole("link", { name: /log in/i })).toBeInTheDocument();
    expect(screen.getByTestId("cover-title")).toHaveTextContent("My Diary");
    expect(api.listBooks).not.toHaveBeenCalled();
    unmount();

    // Protected route /library redirects to /login
    renderRoute("/library");
    expect(await screen.findByRole("heading", { name: /sign in to your diary/i })).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText("Enter username"), "private");
    await user.type(screen.getByPlaceholderText("Enter password"), "secret123");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(api.loginAccount).toHaveBeenCalledWith("private", "secret123");
    });
    expect((await screen.findAllByText("Our Memories")).length).toBeGreaterThan(0);
    expect(screen.getByText("Private")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /log out/i }));
    expect(await screen.findByRole("heading", { name: /sign in to your diary/i })).toBeInTheDocument();
  });

  it("allows public access to shared links without logging in", async () => {
    api.getStoredToken.mockReturnValue("");
    api.getStoredUser.mockReturnValue(null);
    api.getSharedBook.mockResolvedValue({
      book: {
        id: "book-shared",
        title: "Public Memory",
        author: "Sriii",
        template: "theme:cream",
        font: "Caveat",
        share_can_edit: false,
      },
      pages: [],
    });

    renderRoute("/view/public-tok");
    expect(await screen.findByText("Public Memory")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /sign in to your diary/i })).not.toBeInTheDocument();
  });

  it("allows leaving empty or blank pages and writing into them later", async () => {
    const user = userEvent.setup();
    const pagesState = [
      {
        id: "p-1",
        book_id: "book-blank",
        type: "diary",
        date: "14/12/2026",
        day: 0,
        text: "Initial entry",
      },
    ];
    api.getBook.mockImplementation(async () => ({
      book: {
        id: "book-blank",
        title: "Empty Test",
        author: "Sriii",
        grateful: "",
        template: "theme:cream",
        font: "Caveat",
        page_count: pagesState.length,
      },
      pages: [...pagesState],
    }));
    api.addDiaryEntry.mockImplementation(async (_bid, payload) => {
      const created = {
        id: `p-${pagesState.length + 1}`,
        book_id: "book-blank",
        type: "diary",
        date: payload.date ? payload.date : null,
        day: payload.day ?? null,
        text: payload.text || "",
      };
      pagesState.push(created);
      return { ok: true, page: created };
    });
    api.updatePage.mockImplementation(async (pid, payload) => {
      const idx = pagesState.findIndex((p) => p.id === pid);
      const updated = {
        ...pagesState[idx],
        date: payload.date || null,
        text: payload.text ?? "",
      };
      pagesState[idx] = updated;
      return { ok: true, page: updated };
    });

    renderRoute("/books/book-blank");
    const blankBtn = await screen.findByRole("button", { name: /blank page/i });
    await user.click(blankBtn);

    await waitFor(() => {
      expect(api.addDiaryEntry).toHaveBeenCalledWith(
        "book-blank",
        expect.objectContaining({ date: "", day: null, text: "" })
      );
    });
    expect(await screen.findByText("Empty")).toBeInTheDocument();
    expect((await screen.findAllByText("Blank page")).length).toBeGreaterThanOrEqual(2);

    // User writes into that empty page later
    const textarea = screen.getByPlaceholderText("What happened today?");
    await user.type(textarea, "Filling this page later");
    await user.click(screen.getByRole("button", { name: /^save$/i }));

    await waitFor(() => {
      expect(api.updatePage).toHaveBeenCalledWith(
        "p-2",
        expect.objectContaining({ text: "Filling this page later" })
      );
    });
  });

  it("supports Ctrl+B bold formatting and delete-entry confirmation popup", async () => {
    const user = userEvent.setup();
    renderRoute("/books/book-1");

    const textarea = await screen.findByPlaceholderText("What happened today?");
    await user.clear(textarea);
    await user.type(textarea, "Today was special");
    textarea.setSelectionRange(10, 17); // "special"
    await user.keyboard("{Control>}b{/Control}");
    expect(textarea).toHaveValue("Today was **special**");

    await user.click(screen.getByRole("button", { name: /^save$/i }));
    await waitFor(() => {
      const boldNodes = document.querySelectorAll("strong.diary-bold");
      expect([...boldNodes].some((el) => el.textContent === "special")).toBe(true);
    });

    // Clicking page delete button opens confirmation dialog; Cancel aborts delete
    const delButtons = screen.getAllByRole("button", { name: "Delete entry" });
    await user.click(delButtons[0]);
    expect(
      await screen.findByRole("alertdialog", { name: "Confirm entry deletion" })
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(api.deletePage).not.toHaveBeenCalled();
  });
});
