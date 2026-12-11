/*
 * Purpose: Three-column diary workspace with entries sidebar, Flipbook viewer, Cover preview & editor, Entry editor, unsaved-changes guard, PDF/ZIP export, and share.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-11
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  addDiaryEntry,
  attachPagePhoto,
  createShareLink,
  deleteBook,
  deletePage,
  getBook,
  getExportBackupUrl,
  getExportPdfUrl,
  getTemplatesCatalog,
  listTemplates,
  removePagePhoto,
  restorePage,
  revokeShareLink,
  updateBook,
  updatePage,
} from "../api/client";
import CoverPage from "../components/CoverPage";
import Flipbook, { buildFlipbookLayout } from "../components/Flipbook";
import MobileNav from "../components/MobileNav";
import {
  DAY_LETTERS,
  findTemplateDef,
  formatSidebarDate,
  getTemplateLabel,
} from "../utils/theme";

const MOODS = [
  { key: "happy", icon: "sentiment_satisfied", label: "Happy" },
  { key: "calm", icon: "sentiment_neutral", label: "Calm" },
  { key: "sad", icon: "sentiment_dissatisfied", label: "Sad" },
  { key: "tired", icon: "bedtime", label: "Tired" },
];

const WEATHERS = [
  { key: "sunny", icon: "wb_sunny", label: "Sunny" },
  { key: "cloudy", icon: "cloud", label: "Cloudy" },
  { key: "rainy", icon: "rainy", label: "Rainy" },
  { key: "windy", icon: "air", label: "Windy" },
];

const HANDWRITING_FONTS = ["Caveat", "Patrick Hand", "Kalam"];

function todayDDMMYYYY() {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export default function EditorPage() {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const photoInputRef = useRef(null);

  const [book, setBook] = useState(null);
  const [pages, setPages] = useState([]);
  const [templates, setTemplates] = useState([
    "theme:cream",
    "theme:handmade",
    "theme:classic",
    "theme:night",
    "theme:pastel",
    "theme:grid",
  ]);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState("Saved");

  // Sidebar + right panel mode ("entry" | "cover")
  const [entryFilter, setEntryFilter] = useState("");
  const [panelMode, setPanelMode] = useState("entry");
  const [selectedPageId, setSelectedPageId] = useState(null);
  const [targetFlipRequest, setTargetFlipRequest] = useState(null);

  // Entry editor form state
  const [editDate, setEditDate] = useState(todayDDMMYYYY);
  const [editDay, setEditDay] = useState(() => (new Date().getDay() + 6) % 7);
  const [editMood, setEditMood] = useState("");
  const [editWeather, setEditWeather] = useState("");
  const [editText, setEditText] = useState("");
  const [editGrateful, setEditGrateful] = useState("");
  const [mobileEditorOpen, setMobileEditorOpen] = useState(false);

  // Book / Cover editor inputs
  const [bookTitle, setBookTitle] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [bookGrateful, setBookGrateful] = useState("");

  // Modals & toast
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareToken, setShareToken] = useState(null);
  const [confirmDeleteBook, setConfirmDeleteBook] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // fn to run after unsaved prompt
  const [toast, setToast] = useState(null);
  const [syncedLayout, setSyncedLayout] = useState(null);

  const showToast = useCallback((message, undoPageId = null) => {
    setToast({ message, undoPageId });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadBook = useCallback(
    async (selectFirstIfUnset = false) => {
      try {
        const [detail, tplList, tplCatalog] = await Promise.all([
          getBook(bookId),
          listTemplates().catch(() => []),
          getTemplatesCatalog().catch(() => []),
        ]);
        setBook(detail.book);
        setPages(detail.pages || []);
        setBookTitle(detail.book.title || "");
        setBookAuthor(detail.book.author || "");
        setBookGrateful(detail.book.grateful || "");
        setShareToken(detail.book.share_token || null);

        const builtinList = tplList.filter((t) => t.startsWith("theme:"));
        if (builtinList.length) setTemplates(builtinList);
        if (tplCatalog.length) setCatalog(tplCatalog);

        if (selectFirstIfUnset) {
          const firstDiary = (detail.pages || []).find((p) => p.type === "diary");
          setSelectedPageId(firstDiary ? firstDiary.id : null);
          setPanelMode(firstDiary ? "entry" : "cover");
        }
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [bookId]
  );

  useEffect(() => {
    setLoading(true);
    loadBook(true);
  }, [loadBook]);

  const selectedPage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) || null,
    [pages, selectedPageId]
  );

  const resetEntryForm = useCallback((page) => {
    if (page) {
      setEditDate(page.date || todayDDMMYYYY());
      setEditDay(page.day ?? null);
      setEditMood(page.mood || "");
      setEditWeather(page.weather || "");
      setEditText(page.text || "");
      setEditGrateful(page.grateful || "");
    } else {
      setEditDate(todayDDMMYYYY());
      setEditDay((new Date().getDay() + 6) % 7);
      setEditMood("");
      setEditWeather("");
      setEditText("");
      setEditGrateful("");
    }
  }, []);

  useEffect(() => {
    resetEntryForm(selectedPage);
  }, [selectedPage, resetEntryForm]);

  // Unsaved changes tracking
  const isCoverDirty = useMemo(() => {
    if (!book) return false;
    return (
      bookTitle !== (book.title || "") ||
      bookAuthor !== (book.author || "") ||
      bookGrateful !== (book.grateful || "")
    );
  }, [book, bookTitle, bookAuthor, bookGrateful]);

  const isEntryDirty = useMemo(() => {
    if (selectedPage) {
      return (
        editDate !== (selectedPage.date || "") ||
        (editDay ?? null) !== (selectedPage.day ?? null) ||
        editMood !== (selectedPage.mood || "") ||
        editWeather !== (selectedPage.weather || "") ||
        editText !== (selectedPage.text || "") ||
        editGrateful !== (selectedPage.grateful || "")
      );
    }
    return panelMode === "entry" && editText.trim().length > 0;
  }, [
    selectedPage,
    panelMode,
    editDate,
    editDay,
    editMood,
    editWeather,
    editText,
    editGrateful,
  ]);

  const hasUnsavedChanges = isCoverDirty || isEntryDirty;

  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (!hasUnsavedChanges) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  const layout = useMemo(
    () =>
      syncedLayout ||
      buildFlipbookLayout(pages, book?.template || "theme:cream", null),
    [syncedLayout, pages, book?.template]
  );

  const handleLayoutChange = useCallback((items, blankAdded) => {
    setSyncedLayout({ items, blankAdded });
  }, []);

  const sidebarEntries = useMemo(() => {
    const groups = [];
    const byPageId = new Map();
    layout.items.forEach((item, idx) => {
      if (item.kind === "blank") return;
      const pageNum = idx + 2;
      const p = item.page;
      if (!byPageId.has(p.id)) {
        const entry = {
          page: p,
          firstFlipIdx: idx + 1,
          pages: [pageNum],
          label:
            p.type === "diary"
              ? formatSidebarDate(p.date, p.day)
              : p.type === "image"
              ? "Image page"
              : "Text page",
        };
        byPageId.set(p.id, entry);
        groups.push(entry);
      } else {
        byPageId.get(p.id).pages.push(pageNum);
      }
    });

    const q = entryFilter.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.label.toLowerCase().includes(q) ||
        (g.page.text || "").toLowerCase().includes(q) ||
        (g.page.date || "").toLowerCase().includes(q)
    );
  }, [layout.items, entryFilter]);

  const jumpToIndex = (index) => {
    setTargetFlipRequest({ index, nonce: Date.now() });
  };

  const saveCurrentChanges = async () => {
    if (isCoverDirty && book) {
      if (!bookTitle.trim()) {
        showToast("Book name is required.");
        return false;
      }
      if (!bookAuthor.trim()) {
        showToast("By (cover name) is required.");
        return false;
      }
      await handlePatchBook({
        title: bookTitle.trim(),
        author: bookAuthor.trim(),
        grateful: bookGrateful,
      });
    }
    if (isEntryDirty) {
      if (!editText.trim()) {
        showToast("Please write some entry text.");
        return false;
      }
      setSaveState("Saving...");
      if (selectedPage) {
        const res = await updatePage(selectedPage.id, {
          date: editDate,
          day: editDay,
          clear_day: editDay === null,
          text: editText,
          mood: editMood || "",
          weather: editWeather || "",
          grateful: editGrateful,
        });
        setPages((prev) =>
          prev.map((p) => (p.id === selectedPage.id ? res.page : p))
        );
      } else {
        const res = await addDiaryEntry(bookId, {
          date: editDate,
          day: editDay,
          text: editText,
          mood: editMood || null,
          weather: editWeather || null,
          grateful: editGrateful.trim() || null,
        });
        await loadBook(false);
        setSelectedPageId(res.page.id);
      }
      setSaveState("Saved");
    }
    return true;
  };

  const discardCurrentChanges = () => {
    if (book) {
      setBookTitle(book.title || "");
      setBookAuthor(book.author || "");
      setBookGrateful(book.grateful || "");
    }
    resetEntryForm(selectedPage);
  };

  const guardAction = (fn) => {
    if (hasUnsavedChanges) {
      setPendingAction(() => fn);
    } else {
      fn();
    }
  };

  const handleStartNewEntry = () => {
    guardAction(() => {
      setPanelMode("entry");
      setSelectedPageId(null);
      resetEntryForm(null);
      setMobileEditorOpen(true);
    });
  };

  const handleSaveEntry = async (e) => {
    e?.preventDefault();
    if (!editText.trim()) {
      showToast("Please write some entry text.");
      return;
    }
    setSaveState("Saving...");
    try {
      if (selectedPage) {
        const res = await updatePage(selectedPage.id, {
          date: editDate,
          day: editDay,
          clear_day: editDay === null,
          text: editText,
          mood: editMood || "",
          weather: editWeather || "",
          grateful: editGrateful,
        });
        setPages((prev) =>
          prev.map((p) => (p.id === selectedPage.id ? res.page : p))
        );
        showToast("Entry saved");
      } else {
        const res = await addDiaryEntry(bookId, {
          date: editDate,
          day: editDay,
          text: editText,
          mood: editMood || null,
          weather: editWeather || null,
          grateful: editGrateful.trim() || null,
        });
        await loadBook(false);
        setSelectedPageId(res.page.id);
        showToast("New entry added");
      }
      setSaveState("Saved");
      setMobileEditorOpen(false);
    } catch (err) {
      setSaveState("Error");
      showToast(err.message);
    }
  };

  const handleSaveCoverSettings = async (e) => {
    e?.preventDefault();
    if (!bookTitle.trim()) {
      showToast("Book name is required.");
      return;
    }
    if (!bookAuthor.trim()) {
      showToast("By (cover name) is required.");
      return;
    }
    await handlePatchBook({
      title: bookTitle.trim(),
      author: bookAuthor.trim(),
      grateful: bookGrateful,
    });
    showToast("Cover & book details saved");
  };

  const handleSoftDeletePage = async (pid) => {
    try {
      await deletePage(pid, { soft: true });
      if (selectedPageId === pid) {
        setSelectedPageId(null);
        resetEntryForm(null);
      }
      await loadBook(false);
      showToast("Entry deleted (8s to undo)", pid);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleUndoDelete = async () => {
    if (!toast?.undoPageId) return;
    const pid = toast.undoPageId;
    setToast(null);
    try {
      const res = await restorePage(pid);
      await loadBook(false);
      setSelectedPageId(res.page.id);
      setPanelMode("entry");
      showToast("Entry restored");
    } catch (err) {
      showToast(err.message);
    }
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !selectedPage) return;
    setSaveState("Saving...");
    try {
      const res = await attachPagePhoto(selectedPage.id, file);
      setPages((prev) => prev.map((p) => (p.id === selectedPage.id ? res.page : p)));
      setSaveState("Saved");
      showToast("Photo attached");
    } catch (err) {
      setSaveState("Error");
      showToast(err.message);
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = "";
    }
  };

  const handleRemovePhoto = async () => {
    if (!selectedPage) return;
    try {
      const res = await removePagePhoto(selectedPage.id);
      setPages((prev) => prev.map((p) => (p.id === selectedPage.id ? res.page : p)));
      showToast("Photo removed");
    } catch (err) {
      showToast(err.message);
    }
  };

  const handlePatchBook = async (patch) => {
    if (!book) return;
    setSaveState("Saving...");
    try {
      await updateBook(book.id, patch);
      setBook((prev) => ({ ...prev, ...patch }));
      setSaveState("Saved");
    } catch (err) {
      setSaveState("Error");
      showToast(err.message);
    }
  };

  const handleOpenShare = async () => {
    setShareModalOpen(true);
    if (!shareToken && book) {
      try {
        const res = await createShareLink(book.id);
        setShareToken(res.share_token);
      } catch (err) {
        showToast(err.message);
      }
    }
  };

  const handleRevokeShare = async () => {
    if (!book) return;
    try {
      await revokeShareLink(book.id);
      setShareToken(null);
      showToast("Share link revoked");
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDeleteBook = async () => {
    if (!book) return;
    try {
      await deleteBook(book.id);
      navigate("/library");
    } catch (err) {
      showToast(err.message);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center font-body text-body-lg text-light-on-surface-variant">
        Opening diary…
      </div>
    );
  }

  if (error || !book) {
    return (
      <div className="min-h-screen bg-light-surface flex flex-col items-center justify-center gap-4 p-6">
        <p className="font-title text-title-lg text-light-error">
          {error || "Book not found"}
        </p>
        <button
          type="button"
          onClick={() => navigate("/library")}
          className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg"
        >
          Back to library
        </button>
      </div>
    );
  }

  const shareUrl = shareToken ? `${window.location.origin}/view/${shareToken}` : "";
  const totalBookPages = layout.items.length + 2;
  const activeTemplateDef = findTemplateDef(book.template, catalog);

  // Live book object reflects edited title/author/grateful immediately in the flipbook
  const liveBook = {
    ...book,
    title: bookTitle || book.title,
    author: bookAuthor,
    grateful: bookGrateful,
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen lg:h-screen lg:overflow-hidden flex flex-col">
      {/* Top Workspace Bar */}
      <header className="no-print shrink-0 w-full border-b border-light-outline-variant bg-light-surface-container-low px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => guardAction(() => navigate("/library"))}
            className="inline-flex items-center gap-1.5 text-light-on-surface-variant hover:text-light-primary font-label text-label-lg shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Library</span>
          </button>
          <span className="text-light-outline-variant">/</span>
          <h1 className="font-headline text-title-lg text-light-primary truncate">
            {liveBook.title}
          </h1>
          <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm shrink-0">
            <span className="material-symbols-outlined text-label-lg" aria-hidden="true">
              check
            </span>
            <span>{hasUnsavedChanges ? "Unsaved" : saveState}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => guardAction(() => navigate(`/books/${book.id}/import`))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-sm sm:text-label-lg hover:bg-light-surface-container"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              upload_file
            </span>
            <span className="hidden sm:inline">Import</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-sm sm:text-label-lg hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                download
              </span>
              <span className="hidden sm:inline">Export</span>
            </button>

            {exportMenuOpen && (
              <div className="absolute right-0 mt-2 w-52 bg-light-surface-container-low border border-light-outline-variant rounded-md shadow-lg p-1.5 z-30 flex flex-col">
                <a
                  href={getExportPdfUrl(book.id)}
                  download
                  onClick={() => {
                    setExportMenuOpen(false);
                    showToast("Preparing PDF download…");
                  }}
                  className="px-3 py-2 rounded hover:bg-light-surface-container font-label text-label-lg text-light-on-surface"
                >
                  Download as PDF
                </a>
                <a
                  href={getExportBackupUrl(book.id)}
                  download
                  onClick={() => setExportMenuOpen(false)}
                  className="px-3 py-2 rounded hover:bg-light-surface-container font-label text-label-lg text-light-on-surface"
                >
                  Download ZIP backup
                </a>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenShare}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm sm:text-label-lg hover:opacity-90"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              share
            </span>
            <span className="hidden sm:inline">Share</span>
          </button>
        </div>
      </header>

      {/* Three-Column Workspace */}
      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[230px_1fr_300px] xl:grid-cols-[240px_1fr_320px]">
        {/* Left Column: Entries Sidebar */}
        <aside className="no-print hidden lg:flex min-h-0 border-r border-light-outline-variant bg-light-surface-container-low p-3.5 flex-col justify-between gap-3">
          <div className="flex flex-col gap-2.5 min-h-0 flex-1">
            <div className="flex items-center justify-between shrink-0">
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Entries
              </span>
              <span className="font-label text-label-sm text-light-on-surface-variant">
                {pages.length} items
              </span>
            </div>

            <label className="relative flex items-center shrink-0">
              <span
                className="material-symbols-outlined absolute left-2.5 text-light-on-surface-variant text-title-md pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={entryFilter}
                onChange={(e) => setEntryFilter(e.target.value)}
                placeholder="Filter entries..."
                aria-label="Filter entries"
                className="w-full pl-8 pr-2.5 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
              />
            </label>

            <nav
              className="flex flex-col gap-1 overflow-y-auto flex-1 min-h-0 pr-1"
              aria-label="Book pages"
            >
              <button
                type="button"
                onClick={() =>
                  guardAction(() => {
                    jumpToIndex(0);
                    setPanelMode("cover");
                  })
                }
                className={`w-full text-left px-3 py-1.5 rounded-md flex items-center justify-between ${
                  panelMode === "cover"
                    ? "bg-light-primary-container text-light-on-primary-container font-label text-label-lg"
                    : "font-body text-body-md text-light-on-surface-variant hover:bg-light-surface-container"
                }`}
              >
                <span>Cover</span>
                <span className="font-label text-label-sm">1</span>
              </button>

              {sidebarEntries.map((item) => {
                const active = panelMode === "entry" && selectedPageId === item.page.id;
                const pageRange =
                  item.pages.length > 1
                    ? `${item.pages[0]}–${item.pages[item.pages.length - 1]}`
                    : String(item.pages[0]);
                return (
                  <div key={item.page.id} className="flex flex-col">
                    <button
                      type="button"
                      onClick={() =>
                        guardAction(() => {
                          jumpToIndex(item.firstFlipIdx);
                          if (item.page.type === "diary") {
                            setSelectedPageId(item.page.id);
                            setPanelMode("entry");
                          }
                        })
                      }
                      className={`w-full text-left px-3 py-1.5 rounded-md flex items-center justify-between ${
                        active
                          ? "bg-light-primary-container text-light-on-primary-container font-label text-label-lg"
                          : "font-body text-body-md text-light-on-surface hover:bg-light-surface-container"
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {item.pages.length > 1 && (
                          <span
                            className="w-2 h-2 rounded-full bg-gold"
                            title="Continues on next page"
                          />
                        )}
                        <span className="font-label text-label-sm">{pageRange}</span>
                      </span>
                    </button>
                    {item.pages.length > 1 && (
                      <span className="pl-6 pr-3 py-0.5 font-label text-label-sm text-light-on-surface-variant">
                        contd. ({item.pages.length})
                      </span>
                    )}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => guardAction(() => jumpToIndex(totalBookPages - 1))}
                className="w-full text-left px-3 py-1.5 rounded-md font-body text-body-md text-light-on-surface-variant hover:bg-light-surface-container flex items-center justify-between"
              >
                <span>Back cover</span>
                <span className="font-label text-label-sm">{totalBookPages}</span>
              </button>
            </nav>

            <button
              type="button"
              onClick={handleStartNewEntry}
              className="shrink-0 w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md border border-dashed border-light-outline-variant text-light-primary font-label text-label-lg hover:border-light-primary hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                add
              </span>
              <span>Add entry</span>
            </button>
          </div>

          <div className="shrink-0 pt-2 border-t border-light-outline-variant flex items-center justify-between text-light-on-surface-variant">
            <span className="font-label text-label-sm tabular-nums">
              {totalBookPages} pages total
            </span>
            <span className="font-label text-label-sm">
              {layout.blankAdded ? "1 blank added" : "0 blank"}
            </span>
          </div>
        </aside>

        {/* Center Stage: Flipbook Hero (shifted higher up) */}
        <section className="bg-light-surface-dim px-3 sm:px-4 pt-2 pb-4 flex flex-col items-center justify-start gap-2 min-w-0 min-h-0 overflow-hidden">
          <div className="flex-1 w-full min-h-0 flex items-start justify-center">
            <Flipbook
              book={liveBook}
              pages={pages}
              templateDef={activeTemplateDef}
              targetFlipRequest={targetFlipRequest}
              onDeletePage={handleSoftDeletePage}
              onLayoutChange={handleLayoutChange}
              onFlipIndexChange={(idx, items) => {
                if (hasUnsavedChanges) return;
                if (idx === 0) {
                  setPanelMode("cover");
                  return;
                }
                const innerIdx = idx - 1;
                if (innerIdx >= 0 && innerIdx < items.length) {
                  const it = items[innerIdx];
                  if (it?.page?.type === "diary") {
                    setSelectedPageId(it.page.id);
                    setPanelMode("entry");
                  }
                }
              }}
            />
          </div>

          <button
            type="button"
            onClick={() => setMobileEditorOpen(true)}
            className="no-print lg:hidden shrink-0 w-full max-w-sm min-h-[44px] rounded-md bg-light-primary text-light-on-primary font-label text-label-lg inline-flex items-center justify-center gap-2 shadow-sm"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              edit
            </span>
            <span>{panelMode === "cover" ? "Edit cover" : selectedPage ? "Edit entry" : "Write new entry"}</span>
          </button>
        </section>

        {/* Right Column: Entry & Cover Editor */}
        <aside
          className={`no-print border-l border-light-outline-variant bg-light-surface-container-low p-4 flex-col justify-between gap-3 min-h-0 overflow-y-auto ${
            mobileEditorOpen
              ? "fixed inset-0 z-30 flex pb-20 lg:static lg:pb-4"
              : "hidden lg:flex"
          }`}
        >
          {/* Panel Mode Switcher: Entry | Cover */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMobileEditorOpen(false)}
                className="lg:hidden p-1 rounded hover:bg-light-surface-container"
                aria-label="Close editor"
              >
                <span className="material-symbols-outlined text-title-lg">arrow_back</span>
              </button>
              <div className="inline-flex rounded-md bg-light-surface-container p-0.5 border border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => guardAction(() => setPanelMode("entry"))}
                  className={`px-2.5 py-1 rounded font-label text-label-sm ${
                    panelMode === "entry"
                      ? "bg-light-primary text-light-on-primary"
                      : "text-light-on-surface-variant"
                  }`}
                >
                  Entry
                </button>
                <button
                  type="button"
                  onClick={() => guardAction(() => setPanelMode("cover"))}
                  className={`px-2.5 py-1 rounded font-label text-label-sm ${
                    panelMode === "cover"
                      ? "bg-light-primary text-light-on-primary"
                      : "text-light-on-surface-variant"
                  }`}
                >
                  Cover
                </button>
              </div>
            </div>

            {panelMode === "entry" && selectedPage && (
              <button
                type="button"
                onClick={() => handleSoftDeletePage(selectedPage.id)}
                className="text-light-error font-label text-label-sm hover:underline"
              >
                Delete
              </button>
            )}
          </div>

          {panelMode === "cover" ? (
            <form onSubmit={handleSaveCoverSettings} className="flex flex-col gap-3 flex-1">
              <div className="flex flex-col items-center gap-1.5 bg-light-surface-container rounded p-3 border border-light-outline-variant">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Cover preview
                </span>
                <div className="w-40 h-[213px] shadow-md rounded overflow-hidden">
                  <CoverPage
                    title={bookTitle}
                    author={bookAuthor}
                    template={book.template}
                    templateDef={activeTemplateDef}
                  />
                </div>
              </div>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Book name <span className="text-light-error">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  By (cover name) <span className="text-light-error">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={bookAuthor}
                  onChange={(e) => setBookAuthor(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-handwriting text-handwriting-md text-light-on-surface"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Grateful for <span className="opacity-70">(optional)</span>
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                    {bookGrateful.length} / 110
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={110}
                  value={bookGrateful}
                  onChange={(e) => setBookGrateful(e.target.value)}
                  placeholder="Printed on every page"
                  className="w-full px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-handwriting text-handwriting-md text-light-on-surface"
                />
              </label>

              <button
                type="submit"
                className="mt-auto w-full py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90"
              >
                Save cover
              </button>
            </form>
          ) : (
            <form onSubmit={handleSaveEntry} className="flex flex-col gap-3 flex-1">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Date (DD/MM/YYYY)
                </span>
                <input
                  type="text"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  placeholder="23/10/2025"
                  className="w-full px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface tabular-nums"
                />
              </label>

              {/* Day Chips */}
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">Day</span>
                <div className="grid grid-cols-7 gap-1">
                  {DAY_LETTERS.map((l, idx) => {
                    const active = editDay === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setEditDay(active ? null : idx)}
                        className={
                          active
                            ? "py-1 rounded-full border-2 border-gold bg-light-tertiary-container text-light-on-surface font-label text-label-sm font-bold"
                            : "py-1 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm"
                        }
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mood & Weather */}
              <div className="grid grid-cols-2 gap-2">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Mood
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {MOODS.map((m) => (
                      <button
                        key={m.key}
                        type="button"
                        aria-label={m.label}
                        title={m.label}
                        onClick={() => setEditMood(editMood === m.key ? "" : m.key)}
                        className={
                          editMood === m.key
                            ? "p-1 rounded-md bg-blush text-light-on-surface"
                            : "p-1 rounded-md bg-light-surface-container text-light-on-surface-variant"
                        }
                      >
                        <span className="material-symbols-outlined text-title-md">{m.icon}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Weather
                  </span>
                  <div className="flex flex-wrap items-center gap-1">
                    {WEATHERS.map((w) => (
                      <button
                        key={w.key}
                        type="button"
                        aria-label={w.label}
                        title={w.label}
                        onClick={() => setEditWeather(editWeather === w.key ? "" : w.key)}
                        className={
                          editWeather === w.key
                            ? "p-1 rounded-md bg-light-tertiary-container text-light-on-surface"
                            : "p-1 rounded-md bg-light-surface-container text-light-on-surface-variant"
                        }
                      >
                        <span className="material-symbols-outlined text-title-md">{w.icon}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex flex-col gap-1 flex-1 min-h-[110px]">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Entry text
                </span>
                <textarea
                  rows={5}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  placeholder="What happened today?"
                  style={{ fontFamily: `'${book.font || "Caveat"}', cursive` }}
                  className="w-full flex-1 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-handwriting-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Optional entry grateful override (110 max)
                </span>
                <input
                  type="text"
                  maxLength={110}
                  value={editGrateful}
                  onChange={(e) => setEditGrateful(e.target.value)}
                  placeholder="Leave blank to use book grateful"
                  className="w-full px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                />
              </label>

              {selectedPage?.photo_url && (
                <div className="flex items-center justify-between gap-2 bg-light-surface-container rounded-md p-2 border border-light-outline-variant">
                  <img
                    src={selectedPage.photo_url}
                    alt="Attached entry photo"
                    className="w-10 h-10 rounded object-cover"
                  />
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    className="text-light-error font-label text-label-sm hover:underline"
                  >
                    Remove photo
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.gif"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={!selectedPage}
                  title={
                    selectedPage
                      ? "Attach a photo to this entry"
                      : "Save entry first to attach a photo"
                  }
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-high disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    add_photo_alternate
                  </span>
                  <span>Photo</span>
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90"
                >
                  {selectedPage ? "Save" : "Add entry"}
                </button>
              </div>
            </form>
          )}
        </aside>
      </main>

      {/* Book-Level Footer Bar */}
      <footer className="no-print shrink-0 w-full border-t border-light-outline-variant bg-light-surface-container-low px-4 sm:px-5 py-2 pb-16 md:pb-2 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[240px]">
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant shrink-0">
              By <span className="text-light-error">*</span>:
            </span>
            <input
              type="text"
              required
              maxLength={40}
              value={bookAuthor}
              onChange={(e) => setBookAuthor(e.target.value)}
              onBlur={() => {
                if (bookAuthor.trim() && bookAuthor !== book.author) {
                  handlePatchBook({ author: bookAuthor.trim() });
                }
              }}
              aria-label="Cover author name"
              placeholder="Cover name"
              className="w-28 px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-handwriting text-handwriting-md text-light-on-surface"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-1 max-w-md">
            <span className="font-label text-label-sm text-light-on-surface-variant shrink-0">
              Grateful for:
            </span>
            <input
              type="text"
              maxLength={110}
              value={bookGrateful}
              onChange={(e) => setBookGrateful(e.target.value)}
              onBlur={() => {
                if (bookGrateful !== (book.grateful || "")) {
                  handlePatchBook({ grateful: bookGrateful });
                }
              }}
              aria-label="Book grateful for"
              placeholder="Printed on every page (optional)"
              className="flex-1 px-2 py-1 rounded bg-light-surface-container-lowest border border-light-outline-variant font-handwriting text-handwriting-md text-light-on-surface"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">Font:</span>
            <select
              aria-label="Handwriting font"
              value={book.font || "Caveat"}
              onChange={(e) => handlePatchBook({ font: e.target.value })}
              className="px-2 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface"
            >
              {HANDWRITING_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Template:
            </span>
            <select
              aria-label="Template"
              value={book.template || "theme:cream"}
              onChange={(e) => handlePatchBook({ template: e.target.value })}
              className="px-2 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface"
            >
              {templates.map((t) => (
                <option key={t} value={t}>
                  {getTemplateLabel(t, catalog)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDeleteBook(true)}
            className="px-3 py-1 rounded-md border border-light-error text-light-error font-label text-label-sm hover:bg-light-error-container"
          >
            Delete book
          </button>
        </div>
      </footer>

      <MobileNav
        active="write"
        onWriteClick={handleStartNewEntry}
        onShareClick={handleOpenShare}
      />

      {/* Unsaved Changes Prompt: Save / Don't save / Cancel */}
      {pendingAction && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Unsaved changes"
        >
          <div className="w-full max-w-md bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-xl flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Unsaved changes
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              You have unsaved edits. Would you like to save before leaving?
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const act = pendingAction;
                  setPendingAction(null);
                  discardCurrentChanges();
                  act();
                }}
                className="px-4 py-2 rounded-md border border-light-error text-light-error font-label text-label-lg hover:bg-light-error-container"
              >
                Don&apos;t save
              </button>
              <button
                type="button"
                onClick={async () => {
                  const act = pendingAction;
                  const ok = await saveCurrentChanges();
                  if (ok) {
                    setPendingAction(null);
                    act();
                  }
                }}
                className="px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareModalOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Share read-only diary link"
        >
          <div className="w-full max-w-md bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">
                Share read-only link
              </h2>
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-light-surface-container inline-flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-title-lg">close</span>
              </button>
            </div>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Anyone with this link can flip through "{book.title}" without editing.
            </p>
            {shareUrl ? (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl);
                    showToast("Share link copied");
                  }}
                  className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg"
                >
                  Copy
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleOpenShare}
                className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg"
              >
                Generate share link
              </button>
            )}
            <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant">
              {shareToken ? (
                <button
                  type="button"
                  onClick={handleRevokeShare}
                  className="font-label text-label-sm text-light-error hover:underline"
                >
                  Revoke link
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setShareModalOpen(false)}
                className="px-4 py-1.5 rounded-md border border-light-outline-variant font-label text-label-lg"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Book Confirmation */}
      {confirmDeleteBook && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirm book deletion"
        >
          <div className="w-full max-w-md bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-xl flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Delete "{book.title}"?
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              This will permanently remove <strong>{pages.length}</strong>{" "}
              {pages.length === 1 ? "page" : "pages"} and any uploaded files.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteBook(false)}
                className="px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteBook}
                className="px-4 py-2 rounded-md bg-light-error text-light-on-error font-label text-label-lg"
              >
                Confirm delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Center Undo / Status Toast */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-16 md:bottom-14 left-1/2 -translate-x-1/2 z-50 bg-light-on-surface text-light-surface-container-lowest px-5 py-2.5 rounded-md shadow-xl flex items-center gap-3 whitespace-nowrap"
        >
          <span className="font-label text-label-sm">{toast.message}</span>
          {toast.undoPageId && (
            <button
              type="button"
              onClick={handleUndoDelete}
              className="font-label text-label-sm text-dark-tertiary underline"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
