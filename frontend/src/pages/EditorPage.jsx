/*
 * Purpose: Three-column diary workspace with entries sidebar, Flipbook viewer, Cover preview & editor, Entry editor, unsaved-changes guard, PDF/ZIP export, and share.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-11
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  addDiaryEntry,
  addSharedDiaryEntry,
  attachPagePhoto,
  attachSharedPagePhoto,
  createShareLink,
  deleteBook,
  deletePage,
  deleteSharedPage,
  getBook,
  getExportBackupUrl,
  getExportPdfUrl,
  getSharedBook,
  getSharedExportBackupUrl,
  getSharedExportPdfUrl,
  getTemplatesCatalog,
  listTemplates,
  removePagePhoto,
  removeSharedPagePhoto,
  restorePage,
  restoreSharedPage,
  revokeShareLink,
  updateBook,
  updatePage,
  updateSharedBook,
  updateSharedPage,
} from "../api/client";
import CoverPage from "../components/CoverPage";
import Flipbook, { buildFlipbookLayout } from "../components/Flipbook";
import ImageCropModal from "../components/ImageCropModal";
import MobileNav from "../components/MobileNav";
import PhotoLightboxModal from "../components/PhotoLightboxModal";
import {
  BACK_PHRASE_PRESETS,
  DAY_LETTERS,
  FONT_SIZE_OPTIONS,
  findTemplateDef,
  formatSidebarDate,
  getPagePhotos,
  getTemplateLabel,
  resolveBackendUrl,
} from "../utils/theme";
import { toggleBoldInSelection } from "../utils/richText";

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

export default function EditorPage({ sharedToken = null } = {}) {
  const { bookId } = useParams();
  const isSharedMode = Boolean(sharedToken);
  const navigate = useNavigate();
  const location = useLocation();
  const photoInputRef = useRef(null);
  const entryTextRef = useRef(null);
  const pendingDraftRef = useRef(location.state?.entryDraft ? location.state : null);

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
  const [showEntries, setShowEntries] = useState(true);
  const [showEditor, setShowEditor] = useState(true);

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
  const [bookFontSize, setBookFontSize] = useState("normal");
  const [bookBackText, setBookBackText] = useState("The End");
  const [bookCoverFontSize, setBookCoverFontSize] = useState("large");
  const [coverPreviewSide, setCoverPreviewSide] = useState("front");

  // Modals & toast
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareToken, setShareToken] = useState(null);
  const [shareCanEdit, setShareCanEdit] = useState(false);
  const [confirmDeleteBook, setConfirmDeleteBook] = useState(false);
  const [confirmDeletePage, setConfirmDeletePage] = useState(null);
  const [pendingAction, setPendingAction] = useState(null); // fn to run after unsaved prompt
  const [toast, setToast] = useState(null);
  const [syncedLayout, setSyncedLayout] = useState(null);
  const [cropQueue, setCropQueue] = useState([]);
  const [cropTotal, setCropTotal] = useState(0);
  const [cropSubmitting, setCropSubmitting] = useState(false);
  const [editorLightbox, setEditorLightbox] = useState({ images: [], index: 0 });
  const [busyAction, setBusyAction] = useState("");
  const [busyLabel, setBusyLabel] = useState("");
  const currentFlipIdxRef = useRef(0);
  const pendingFlipPageIdRef = useRef(null);
  const flipNonceRef = useRef(0);
  const selectedPageIdRef = useRef(selectedPageId);
  selectedPageIdRef.current = selectedPageId;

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
          isSharedMode ? getSharedBook(sharedToken) : getBook(bookId),
          listTemplates().catch(() => []),
          getTemplatesCatalog().catch(() => []),
        ]);
        setBook(detail.book);
        setPages(detail.pages || []);
        setBookTitle(detail.book.title || "");
        setBookAuthor(detail.book.author || "");
        setBookGrateful(detail.book.grateful || "");
        setBookFontSize(detail.book.font_size || "normal");
        setBookBackText(detail.book.back_text || "The End");
        setBookCoverFontSize(
          detail.book.cover_font_size || detail.book.back_font_size || "large"
        );
        setShareToken(detail.book.share_token || null);
        setShareCanEdit(Boolean(detail.book.share_can_edit));

        const builtinList = tplList.filter((t) => t.startsWith("theme:"));
        if (builtinList.length) setTemplates(builtinList);
        if (tplCatalog.length) setCatalog(tplCatalog);

        if (selectFirstIfUnset) {
          if (pendingDraftRef.current) {
            setSelectedPageId(pendingDraftRef.current.targetPageId ?? null);
          } else {
            const firstDiary = (detail.pages || []).find((p) => p.type === "diary");
            setSelectedPageId(firstDiary ? firstDiary.id : null);
          }
          setPanelMode("entry");
        }
        setError("");
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    },
    [bookId, isSharedMode, sharedToken]
  );

  useEffect(() => {
    setLoading(true);
    loadBook(true);
  }, [loadBook]);

  const selectedPage = useMemo(
    () => pages.find((p) => p.id === selectedPageId) || null,
    [pages, selectedPageId]
  );
  const selectedPhotos = useMemo(() => getPagePhotos(selectedPage), [selectedPage]);

  const resetEntryForm = useCallback((page) => {
    if (page) {
      setEditDate(page.date || "");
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
    if (loading) return;
    if (pendingDraftRef.current) {
      const { entryDraft = {}, insertedTranscript = "" } = pendingDraftRef.current;
      pendingDraftRef.current = null;
      setEditDate(entryDraft.date || todayDDMMYYYY());
      setEditDay(entryDraft.day !== undefined ? entryDraft.day : null);
      setEditMood(entryDraft.mood || "");
      setEditWeather(entryDraft.weather || "");
      const baseText = entryDraft.text || "";
      const nextText = insertedTranscript
        ? baseText.trim()
          ? `${baseText.trimEnd()} ${insertedTranscript}`
          : insertedTranscript
        : baseText;
      setEditText(nextText);
      setEditGrateful(entryDraft.grateful || "");
      if (insertedTranscript) {
        setToast({ message: "Transcript inserted", undoPageId: null });
      }
      navigate(location.pathname, { replace: true, state: null });
      return;
    }
    resetEntryForm(selectedPage);
  }, [loading, selectedPage, resetEntryForm, navigate, location.pathname]);

  // Unsaved changes tracking
  const isCoverDirty = useMemo(() => {
    if (!book) return false;
    return (
      bookTitle !== (book.title || "") ||
      bookAuthor !== (book.author || "") ||
      bookGrateful !== (book.grateful || "") ||
      bookFontSize !== (book.font_size || "normal") ||
      bookBackText !== (book.back_text || "The End") ||
      bookCoverFontSize !== (book.cover_font_size || book.back_font_size || "large")
    );
  }, [
    book,
    bookTitle,
    bookAuthor,
    bookGrateful,
    bookFontSize,
    bookBackText,
    bookCoverFontSize,
  ]);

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
        const isBlankEntry = p.type === "diary" && !(p.text || "").trim();
        const entry = {
          page: p,
          firstFlipIdx: idx + 1,
          pages: [pageNum],
          isEmpty: isBlankEntry,
          label:
            p.type === "diary"
              ? !p.date && isBlankEntry
                ? "Blank page"
                : formatSidebarDate(p.date, p.day)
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
        (g.page.date || "").toLowerCase().includes(q) ||
        (g.isEmpty && ("blank".includes(q) || "empty".includes(q)))
    );
  }, [layout.items, entryFilter]);

  const jumpToIndex = useCallback((index) => {
    currentFlipIdxRef.current = index;
    flipNonceRef.current += 1;
    setTargetFlipRequest({ index, nonce: flipNonceRef.current });
  }, []);

  useEffect(() => {
    const targetId = pendingFlipPageIdRef.current;
    if (!targetId) return;
    const idx = layout.items.findIndex((item) => item.page?.id === targetId);
    if (idx !== -1) {
      pendingFlipPageIdRef.current = null;
      jumpToIndex(idx + 1);
    }
  }, [layout.items, jumpToIndex]);

  const stayOrJumpToPage = useCallback((pageId, forceFocus = false) => {
    if (!pageId) return;
    if (forceFocus || currentFlipIdxRef.current === 0) {
      pendingFlipPageIdRef.current = pageId;
    }
  }, []);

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
        font_size: bookFontSize,
        cover_font_size: bookCoverFontSize,
        back_text: bookBackText.trim() || "The End",
      });
    }
    if (isEntryDirty) {
      setBusyAction("entry");
      setBusyLabel(selectedPage ? "Saving entry..." : "Adding entry...");
      setSaveState("Saving...");
      try {
        if (selectedPage) {
          const pagePayload = {
            date: editDate,
            day: editDay,
            clear_day: editDay === null,
            text: editText,
            mood: editMood || "",
            weather: editWeather || "",
            grateful: editGrateful,
          };
          const res = isSharedMode
            ? await updateSharedPage(sharedToken, selectedPage.id, pagePayload)
            : await updatePage(selectedPage.id, pagePayload);
          setPages((prev) =>
            prev.map((p) => (p.id === selectedPage.id ? res.page : p))
          );
          stayOrJumpToPage(selectedPage.id, false);
        } else {
          const entryPayload = {
            date: editDate,
            day: editDay,
            text: editText,
            mood: editMood || null,
            weather: editWeather || null,
            grateful: editGrateful.trim() || null,
          };
          const res = isSharedMode
            ? await addSharedDiaryEntry(sharedToken, entryPayload)
            : await addDiaryEntry(bookId, entryPayload);
          stayOrJumpToPage(res.page.id, true);
          await loadBook(false);
          setSelectedPageId(res.page.id);
        }
        setSaveState("Saved");
      } finally {
        setBusyAction("");
        setBusyLabel("");
      }
    }
    return true;
  };

  const discardCurrentChanges = () => {
    if (book) {
      setBookTitle(book.title || "");
      setBookAuthor(book.author || "");
      setBookGrateful(book.grateful || "");
      setBookFontSize(book.font_size || "normal");
      setBookBackText(book.back_text || "The End");
      setBookCoverFontSize(book.cover_font_size || book.back_font_size || "large");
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

  const handleAddBlankPage = () => {
    guardAction(async () => {
      if (busyAction) return;
      setBusyAction("blank");
      setBusyLabel("Adding blank page...");
      setSaveState("Saving...");
      try {
        const blankPayload = {
          date: "",
          day: null,
          text: "",
          mood: null,
          weather: null,
          grateful: null,
        };
        const res = isSharedMode
          ? await addSharedDiaryEntry(sharedToken, blankPayload)
          : await addDiaryEntry(bookId, blankPayload);
        stayOrJumpToPage(res.page.id, true);
        await loadBook(false);
        setPanelMode("entry");
        setSelectedPageId(res.page.id);
        setSaveState("Saved");
        showToast("Blank page added — write in it anytime");
      } catch (err) {
        setSaveState("Error");
        showToast(err.message);
      } finally {
        setBusyAction("");
        setBusyLabel("");
      }
    });
  };

  const handleSelectPageFromFlipbook = useCallback(
    (page) => {
      if (!page?.id) return;
      guardAction(() => {
        setSelectedPageId(page.id);
        setPanelMode("entry");
        setShowEditor(true);
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hasUnsavedChanges]
  );

  const handleSaveEntry = async (e) => {
    e?.preventDefault();
    if (busyAction) return;
    const isCreating = !selectedPage;
    setBusyAction("entry");
    setBusyLabel(isCreating ? "Adding entry..." : "Saving entry...");
    setSaveState("Saving...");
    try {
      if (selectedPage) {
        const pagePayload = {
          date: editDate,
          day: editDay,
          clear_day: editDay === null,
          text: editText,
          mood: editMood || "",
          weather: editWeather || "",
          grateful: editGrateful,
        };
        const res = isSharedMode
          ? await updateSharedPage(sharedToken, selectedPage.id, pagePayload)
          : await updatePage(selectedPage.id, pagePayload);
        setPages((prev) =>
          prev.map((p) => (p.id === selectedPage.id ? res.page : p))
        );
        stayOrJumpToPage(selectedPage.id, false);
        showToast("Entry saved");
      } else {
        const entryPayload = {
          date: editDate,
          day: editDay,
          text: editText,
          mood: editMood || null,
          weather: editWeather || null,
          grateful: editGrateful.trim() || null,
        };
        const res = isSharedMode
          ? await addSharedDiaryEntry(sharedToken, entryPayload)
          : await addDiaryEntry(bookId, entryPayload);
        stayOrJumpToPage(res.page.id, true);
        await loadBook(false);
        setSelectedPageId(res.page.id);
        showToast("New entry added");
      }
      setSaveState("Saved");
      setMobileEditorOpen(false);
    } catch (err) {
      setSaveState("Error");
      showToast(err.message);
    } finally {
      setBusyAction("");
      setBusyLabel("");
    }
  };

  const handleSaveCoverSettings = async (e) => {
    e?.preventDefault();
    if (busyAction) return;
    if (!bookTitle.trim()) {
      showToast("Book name is required.");
      return;
    }
    if (!bookAuthor.trim()) {
      showToast("By (cover name) is required.");
      return;
    }
    setBusyAction("cover");
    setBusyLabel("Saving cover...");
    try {
      await handlePatchBook({
        title: bookTitle.trim(),
        author: bookAuthor.trim(),
        grateful: bookGrateful,
        font_size: bookFontSize,
        cover_font_size: bookCoverFontSize,
        back_text: bookBackText.trim() || "The End",
      });
      showToast("Cover & book details saved");
    } finally {
      setBusyAction("");
      setBusyLabel("");
    }
  };

  const handleToggleBold = () => {
    const el = entryTextRef.current;
    const start = el?.selectionStart ?? editText.length;
    const end = el?.selectionEnd ?? start;
    const { nextValue, nextStart, nextEnd } = toggleBoldInSelection(editText, start, end);
    setEditText(nextValue);
    requestAnimationFrame(() => {
      const target = entryTextRef.current;
      if (target) {
        target.focus();
        target.setSelectionRange?.(nextStart, nextEnd);
      }
    });
  };

  const requestDeletePage = (pid) => {
    if (busyAction || !pid) return;
    const target = pages.find((p) => p.id === pid) || { id: pid };
    setConfirmDeletePage(target);
  };

  const handleSoftDeletePage = async (pid) => {
    if (busyAction || !pid) return;
    setConfirmDeletePage(null);
    setBusyAction("delete");
    setBusyLabel("Deleting entry...");
    try {
      if (isSharedMode) {
        await deleteSharedPage(sharedToken, pid, { soft: true });
      } else {
        await deletePage(pid, { soft: true });
      }
      if (selectedPageId === pid) {
        setSelectedPageId(null);
        resetEntryForm(null);
      }
      await loadBook(false);
      showToast("Entry deleted (8s to undo)", pid);
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusyAction("");
      setBusyLabel("");
    }
  };

  const handleUndoDelete = async () => {
    if (!toast?.undoPageId || busyAction) return;
    const pid = toast.undoPageId;
    setToast(null);
    setBusyAction("restore");
    setBusyLabel("Restoring entry...");
    try {
      const res = isSharedMode
        ? await restoreSharedPage(sharedToken, pid)
        : await restorePage(pid);
      await loadBook(false);
      setSelectedPageId(res.page.id);
      setPanelMode("entry");
      showToast("Entry restored");
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusyAction("");
      setBusyLabel("");
    }
  };

  const handlePhotoSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (photoInputRef.current) photoInputRef.current.value = "";
    if (!files.length || !selectedPage) return;

    const remaining = 3 - selectedPhotos.length;
    if (remaining <= 0) {
      showToast("Maximum of 3 images per entry reached.");
      return;
    }
    const accepted = files.slice(0, remaining);
    if (files.length > remaining) {
      showToast(`Only ${remaining} more image${remaining === 1 ? "" : "s"} allowed (max 3).`);
    }
    setCropQueue(accepted);
    setCropTotal(accepted.length);
  };

  const uploadReadyPhoto = async (fileToUpload) => {
    if (!fileToUpload || !selectedPage) return;
    setCropSubmitting(true);
    setBusyAction("photo");
    setBusyLabel("Uploading photo...");
    setSaveState("Saving...");
    try {
      const res = isSharedMode
        ? await attachSharedPagePhoto(sharedToken, selectedPage.id, fileToUpload)
        : await attachPagePhoto(selectedPage.id, fileToUpload);
      setPages((prev) => prev.map((p) => (p.id === selectedPage.id ? res.page : p)));
      stayOrJumpToPage(selectedPage.id, false);
      setSaveState("Saved");
      setCropQueue((prev) => prev.slice(1));
      showToast("Photo attached");
    } catch (err) {
      setSaveState("Error");
      showToast(err.message);
    } finally {
      setCropSubmitting(false);
      setBusyAction("");
      setBusyLabel("");
    }
  };

  const handleRemovePhoto = async (photoUrl = null) => {
    if (!selectedPage || busyAction) return;
    setBusyAction("photo");
    setBusyLabel("Removing photo...");
    try {
      const res = isSharedMode
        ? await removeSharedPagePhoto(sharedToken, selectedPage.id, photoUrl)
        : await removePagePhoto(selectedPage.id, photoUrl);
      setPages((prev) => prev.map((p) => (p.id === selectedPage.id ? res.page : p)));
      stayOrJumpToPage(selectedPage.id, false);
      showToast("Photo removed");
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusyAction("");
      setBusyLabel("");
    }
  };

  const handlePatchBook = async (patch) => {
    if (!book) return;
    setBusyLabel((prev) => prev || "Saving book...");
    setSaveState("Saving...");
    try {
      if (isSharedMode) {
        await updateSharedBook(sharedToken, patch);
      } else {
        await updateBook(book.id, patch);
      }
      setBook((prev) => ({ ...prev, ...patch }));
      setSaveState("Saved");
    } catch (err) {
      setSaveState("Error");
      showToast(err.message);
    } finally {
      setBusyLabel((prev) => (prev === "Saving book..." ? "" : prev));
    }
  };

  const handleOpenShare = async () => {
    setShareModalOpen(true);
    if (!shareToken && book) {
      try {
        const res = await createShareLink(book.id, shareCanEdit);
        setShareToken(res.share_token);
        setShareCanEdit(Boolean(res.can_edit));
      } catch (err) {
        showToast(err.message);
      }
    }
  };

  const handleToggleShareEdit = async (nextCanEdit) => {
    if (!book) return;
    setShareCanEdit(nextCanEdit);
    try {
      const res = await createShareLink(book.id, nextCanEdit);
      setShareToken(res.share_token);
      setShareCanEdit(Boolean(res.can_edit));
      setBook((prev) => (prev ? { ...prev, share_can_edit: Boolean(res.can_edit) } : prev));
      showToast(
        res.can_edit
          ? "Shared link now allows editing"
          : "Shared link set to read-only"
      );
    } catch (err) {
      setShareCanEdit(!nextCanEdit);
      showToast(err.message);
    }
  };

  const handleRevokeShare = async () => {
    if (!book) return;
    try {
      await revokeShareLink(book.id);
      setShareToken(null);
      setShareCanEdit(false);
      showToast("Share link revoked");
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleDeleteBook = async () => {
    if (!book || busyAction) return;
    setBusyAction("delete-book");
    setBusyLabel("Deleting book...");
    try {
      await deleteBook(book.id);
      navigate("/library");
    } catch (err) {
      showToast(err.message);
      setBusyAction("");
      setBusyLabel("");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center gap-2 font-body text-body-lg text-light-on-surface-variant">
        <span
          className="material-symbols-outlined text-title-lg text-light-primary animate-spin"
          aria-hidden="true"
        >
          progress_activity
        </span>
        <span>Opening diary…</span>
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
  const isPreviewMode = !showEntries && !showEditor;

  let workspaceColsClass = "lg:grid-cols-[1fr]";
  if (showEntries && showEditor) {
    workspaceColsClass = "lg:grid-cols-[230px_1fr_300px] xl:grid-cols-[240px_1fr_320px]";
  } else if (showEntries) {
    workspaceColsClass = "lg:grid-cols-[230px_1fr] xl:grid-cols-[240px_1fr]";
  } else if (showEditor) {
    workspaceColsClass = "lg:grid-cols-[1fr_300px] xl:grid-cols-[1fr_320px]";
  }

  // Live book object reflects edited title/author/grateful/font-size/cover-size/back-cover immediately
  const liveBook = {
    ...book,
    title: bookTitle || book.title,
    author: bookAuthor,
    grateful: bookGrateful,
    font_size: bookFontSize,
    cover_font_size: bookCoverFontSize,
    back_text: bookBackText || "The End",
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen lg:h-screen lg:overflow-hidden flex flex-col">
      {/* Top Workspace Bar */}
      <header className="no-print shrink-0 w-full border-b border-light-outline-variant bg-light-surface-container-low px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 z-20">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => guardAction(() => navigate(isSharedMode ? "/" : "/library"))}
            className="inline-flex items-center gap-1.5 text-light-on-surface-variant hover:text-light-primary font-label text-label-lg shrink-0"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>{isSharedMode ? "Home" : "Library"}</span>
          </button>
          <span className="text-light-outline-variant">/</span>
          <h1 className="font-headline text-title-lg text-light-primary truncate">
            {liveBook.title}
          </h1>
          {isSharedMode && (
            <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-sm shrink-0">
              Shared edit access
            </span>
          )}
          <span
            role={busyLabel ? "status" : undefined}
            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
              busyLabel
                ? "bg-light-primary-container text-light-on-primary-container"
                : "bg-light-secondary-container text-light-on-secondary-container"
            }`}
          >
            <span
              className={`material-symbols-outlined text-label-lg ${
                busyLabel ? "animate-spin" : ""
              }`}
              aria-hidden="true"
            >
              {busyLabel ? "progress_activity" : "check"}
            </span>
            <span>{busyLabel || (hasUnsavedChanges ? "Unsaved" : saveState)}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            aria-pressed={isPreviewMode}
            onClick={() => {
              if (isPreviewMode) {
                setShowEntries(true);
                setShowEditor(true);
              } else {
                setShowEntries(false);
                setShowEditor(false);
                setMobileEditorOpen(false);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border font-label text-label-sm sm:text-label-lg transition-colors ${
              isPreviewMode
                ? "bg-light-primary-container border-light-primary text-light-on-primary-container"
                : "bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isPreviewMode ? "visibility_off" : "visibility"}
            </span>
            <span className="hidden sm:inline">
              {isPreviewMode ? "Exit preview" : "Preview"}
            </span>
          </button>

          {!isSharedMode && (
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
          )}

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
                  href={isSharedMode ? getSharedExportPdfUrl(sharedToken) : getExportPdfUrl(book.id)}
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
                  href={isSharedMode ? getSharedExportBackupUrl(sharedToken) : getExportBackupUrl(book.id)}
                  download
                  onClick={() => setExportMenuOpen(false)}
                  className="px-3 py-2 rounded hover:bg-light-surface-container font-label text-label-lg text-light-on-surface"
                >
                  Download ZIP backup
                </a>
              </div>
            )}
          </div>

          {!isSharedMode && (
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
          )}
        </div>
      </header>

      {/* Three-Column Workspace */}
      <main className={`flex-1 min-h-0 grid grid-cols-1 ${workspaceColsClass}`}>
        {/* Left Column: Entries Sidebar */}
        {showEntries && (
          <aside className="no-print hidden lg:flex min-h-0 border-r border-light-outline-variant bg-light-surface-container-low p-3.5 flex-col justify-between gap-3">
          <div className="flex flex-col gap-2.5 min-h-0 flex-1">
            <div className="flex items-center justify-between shrink-0">
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Entries
              </span>
              <div className="flex items-center gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  {pages.length} items
                </span>
                <button
                  type="button"
                  title="Minimize entries sidebar"
                  aria-label="Minimize entries sidebar"
                  onClick={() => setShowEntries(false)}
                  className="p-0.5 rounded hover:bg-light-surface-container text-light-on-surface-variant"
                >
                  <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
              </div>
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
                    setCoverPreviewSide("front");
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
                        {item.isEmpty && (
                          <span className="px-1.5 py-0.2 rounded bg-light-surface-container text-[10px] font-label text-light-on-surface-variant border border-light-outline-variant">
                            Empty
                          </span>
                        )}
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
                onClick={() =>
                  guardAction(() => {
                    jumpToIndex(totalBookPages - 1);
                    setPanelMode("cover");
                    setCoverPreviewSide("back");
                  })
                }
                className="w-full text-left px-3 py-1.5 rounded-md font-body text-body-md text-light-on-surface-variant hover:bg-light-surface-container flex items-center justify-between"
              >
                <span>Back cover</span>
                <span className="font-label text-label-sm">{totalBookPages}</span>
              </button>
            </nav>

            <div className="shrink-0 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={handleStartNewEntry}
                className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-dashed border-light-outline-variant text-light-primary font-label text-label-sm hover:border-light-primary hover:bg-light-surface-container"
              >
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  add
                </span>
                <span>Add entry</span>
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={handleAddBlankPage}
                title="Leave an empty page to write in later"
                className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md border border-dashed border-light-outline-variant text-light-on-surface-variant font-label text-label-sm hover:border-light-primary hover:text-light-primary hover:bg-light-surface-container disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  note_add
                </span>
                <span>{busyAction === "blank" ? "Adding..." : "Blank page"}</span>
              </button>
            </div>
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
        )}

        {/* Center Stage: Flipbook Hero (shifted higher up) */}
        <section className="relative bg-light-surface-dim px-3 sm:px-4 pt-1 pb-2 flex flex-col items-center justify-start gap-1.5 min-w-0 min-h-0 overflow-hidden">
          {(!showEntries || !showEditor) && (
            <div className="no-print hidden lg:flex w-full items-center justify-between pointer-events-none z-20 shrink-0">
              {!showEntries ? (
                <button
                  type="button"
                  onClick={() => setShowEntries(true)}
                  className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-sm shadow-sm hover:bg-light-surface-container"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    menu_open
                  </span>
                  <span>Show entries</span>
                </button>
              ) : (
                <span />
              )}
              {!showEditor ? (
                <button
                  type="button"
                  onClick={() => setShowEditor(true)}
                  className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-light-surface-container-low border border-light-outline-variant text-light-on-surface font-label text-label-sm shadow-sm hover:bg-light-surface-container"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    edit
                  </span>
                  <span>Show editor</span>
                </button>
              ) : (
                <span />
              )}
            </div>
          )}

          <div className="flex-1 w-full min-h-0 flex items-stretch justify-center">
            <Flipbook
              book={liveBook}
              pages={pages}
              templateDef={activeTemplateDef}
              targetFlipRequest={targetFlipRequest}
              activePageId={panelMode === "entry" ? selectedPageId : null}
              readOnly={isPreviewMode}
              onDeletePage={requestDeletePage}
              onSelectPage={handleSelectPageFromFlipbook}
              onLayoutChange={handleLayoutChange}
              onFlipIndexChange={(idx, items) => {
                currentFlipIdxRef.current = idx;
                if (hasUnsavedChanges) return;
                if (idx === 0) {
                  setPanelMode("cover");
                  setCoverPreviewSide("front");
                  return;
                }
                if (idx >= items.length + 1) {
                  setPanelMode("cover");
                  setCoverPreviewSide("back");
                  return;
                }
                const innerIdx = idx - 1;
                if (innerIdx >= 0 && innerIdx < items.length) {
                  const spreadIds = [
                    items[innerIdx]?.page?.id,
                    items[innerIdx + 1]?.page?.id,
                  ].filter(Boolean);
                  if (spreadIds.includes(selectedPageIdRef.current)) {
                    setPanelMode("entry");
                    return;
                  }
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
              : showEditor
              ? "hidden lg:flex"
              : "hidden"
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

            <div className="flex items-center gap-2">
              {panelMode === "entry" && selectedPage && (
                <button
                  type="button"
                  disabled={Boolean(busyAction)}
                  onClick={() => requestDeletePage(selectedPage.id)}
                  className="text-light-error font-label text-label-sm hover:underline disabled:opacity-50"
                >
                  {busyAction === "delete" ? "Deleting..." : "Delete"}
                </button>
              )}
              <button
                type="button"
                title="Minimize editor panel"
                aria-label="Minimize editor panel"
                onClick={() => setShowEditor(false)}
                className="hidden lg:inline-flex p-0.5 rounded hover:bg-light-surface-container text-light-on-surface-variant"
              >
                <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          </div>

          {panelMode === "cover" ? (
            <form onSubmit={handleSaveCoverSettings} className="flex flex-col gap-3 flex-1">
              <div className="flex flex-col items-center gap-2 bg-light-surface-container rounded p-3 border border-light-outline-variant">
                <div className="w-full flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Cover preview
                  </span>
                  <div className="inline-flex rounded-md bg-light-surface-container-low p-0.5 border border-light-outline-variant">
                    <button
                      type="button"
                      onClick={() => setCoverPreviewSide("front")}
                      className={`px-2 py-0.5 rounded font-label text-label-sm ${
                        coverPreviewSide === "front"
                          ? "bg-light-primary text-light-on-primary"
                          : "text-light-on-surface-variant"
                      }`}
                    >
                      Front
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverPreviewSide("back")}
                      className={`px-2 py-0.5 rounded font-label text-label-sm ${
                        coverPreviewSide === "back"
                          ? "bg-light-primary text-light-on-primary"
                          : "text-light-on-surface-variant"
                      }`}
                    >
                      Back
                    </button>
                  </div>
                </div>
                <div className="w-40 h-[213px] shadow-md rounded overflow-hidden">
                  <CoverPage
                    title={bookTitle}
                    author={bookAuthor}
                    template={book.template}
                    templateDef={activeTemplateDef}
                    isBack={coverPreviewSide === "back"}
                    backText={bookBackText}
                    coverFontSize={bookCoverFontSize}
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
                  onFocus={() => setCoverPreviewSide("front")}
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
                  onFocus={() => setCoverPreviewSide("front")}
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

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Diary font size
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {FONT_SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setBookFontSize(opt.key)}
                      className={`py-1 rounded font-label text-label-sm border ${
                        bookFontSize === opt.key
                          ? "bg-light-primary text-light-on-primary border-light-primary"
                          : "bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Cover font size
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {FONT_SIZE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setBookCoverFontSize(opt.key)}
                      className={`py-1 rounded font-label text-label-sm border ${
                        bookCoverFontSize === opt.key
                          ? "bg-light-primary text-light-on-primary border-light-primary"
                          : "bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-1.5 pt-2 border-t border-light-outline-variant">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    Back cover phrase
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                    {bookBackText.length} / 120
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={120}
                  value={bookBackText}
                  onFocus={() => setCoverPreviewSide("back")}
                  onChange={(e) => {
                    setBookBackText(e.target.value);
                    setCoverPreviewSide("back");
                  }}
                  placeholder="The End"
                  className="w-full px-3 py-1.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
                />
                <div className="flex flex-wrap gap-1">
                  {BACK_PHRASE_PRESETS.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => {
                        setBookBackText(phrase);
                        setCoverPreviewSide("back");
                      }}
                      className={`px-2 py-0.5 rounded-full font-label text-[11px] border ${
                        bookBackText.trim() === phrase
                          ? "bg-light-primary-container text-light-on-primary-container border-light-primary"
                          : "bg-light-surface-container text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-high"
                      }`}
                    >
                      {phrase}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={Boolean(busyAction)}
                className="mt-auto w-full py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 inline-flex items-center justify-center gap-2"
              >
                {busyAction === "cover" && (
                  <span
                    className="material-symbols-outlined text-title-sm animate-spin"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                )}
                <span>{busyAction === "cover" ? "Saving cover..." : "Save cover"}</span>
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

              <div className="flex flex-col gap-1 flex-1 min-h-[110px]">
                <div className="font-label text-label-sm text-light-on-surface-variant flex items-center justify-between gap-2">
                  <label htmlFor="entry-text-input">Entry text</label>
                  <div className="flex items-center gap-1.5">
                    <span className="font-normal text-[11px] opacity-80 hidden xl:inline">
                      Optional — write later
                    </span>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleToggleBold}
                      aria-label="Bold (Ctrl+B)"
                      title="Bold selected text (Ctrl+B)"
                      className="inline-flex items-center justify-center px-1.5 py-0.5 rounded border border-light-outline-variant bg-light-surface-container text-light-on-surface hover:bg-light-surface-container-high font-bold text-[12px]"
                    >
                      B
                    </button>
                  </div>
                </div>
                <textarea
                  id="entry-text-input"
                  ref={entryTextRef}
                  rows={5}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
                      e.preventDefault();
                      handleToggleBold();
                    }
                  }}
                  placeholder="What happened today?"
                  style={{ fontFamily: `'${book.font || "Caveat"}', cursive` }}
                  className="w-full flex-1 px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-handwriting-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </div>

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

              {selectedPhotos.length > 0 && (
                <div className="flex flex-col gap-1.5 bg-light-surface-container rounded-md p-2.5 border border-light-outline-variant">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                      Attached photos ({selectedPhotos.length}/3)
                    </span>
                    <span className="font-label text-[11px] text-light-on-surface-variant">
                      Click to preview
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedPhotos.map((url, idx) => (
                      <div key={`${url}-${idx}`} className="relative group">
                        <button
                          type="button"
                          aria-label={`Preview attached photo ${idx + 1}`}
                          onClick={() =>
                            setEditorLightbox({ images: selectedPhotos, index: idx })
                          }
                          className="block rounded overflow-hidden border border-light-outline-variant bg-white hover:opacity-90 cursor-zoom-in"
                        >
                          <img
                            src={resolveBackendUrl(url)}
                            alt={`Attached entry photo ${idx + 1}`}
                            className="w-14 h-14 object-cover"
                          />
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busyAction)}
                          aria-label={`Remove photo ${idx + 1}`}
                          title="Remove photo"
                          onClick={() => handleRemovePhoto(url)}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-light-error text-white text-xs leading-none inline-flex items-center justify-center shadow-sm disabled:opacity-50"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant">
                <input
                  ref={photoInputRef}
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.webp,.gif"
                  onChange={handlePhotoSelect}
                  aria-label="Upload entry photos"
                  className="hidden"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!selectedPage || selectedPhotos.length >= 3 || Boolean(busyAction)}
                    title={
                      !selectedPage
                        ? "Save entry first to attach photos"
                        : selectedPhotos.length >= 3
                        ? "Maximum 3 images per entry reached"
                        : "Select & crop up to 3 photos"
                    }
                    onClick={() => photoInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container border border-light-outline-variant text-light-on-surface font-label text-label-sm hover:bg-light-surface-container-high disabled:opacity-50"
                  >
                    <span
                      className={`material-symbols-outlined text-title-md ${
                        busyAction === "photo" ? "animate-spin" : ""
                      }`}
                      aria-hidden="true"
                    >
                      {busyAction === "photo" ? "progress_activity" : "add_photo_alternate"}
                    </span>
                    <span>
                      {busyAction === "photo"
                        ? "Updating..."
                        : `Photo (${selectedPhotos.length}/3)`}
                    </span>
                  </button>

                  <button
                    type="button"
                    title="Dictate entry text using Speech to Text"
                    onClick={() => {
                      const targetRoute = isSharedMode
                        ? `/view/${sharedToken}/speech`
                        : `/books/${book.id}/speech`;
                      navigate(targetRoute, {
                        state: {
                          bookId: book.id,
                          bookTitle: liveBook.title,
                          sharedToken,
                          pageId: selectedPage?.id || null,
                          entryDraft: {
                            date: editDate,
                            day: editDay,
                            mood: editMood,
                            weather: editWeather,
                            text: editText,
                            grateful: editGrateful,
                          },
                        },
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-light-surface-container border border-light-outline-variant text-light-primary font-label text-label-sm hover:bg-light-surface-container-high"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      mic
                    </span>
                    <span>Voice</span>
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={Boolean(busyAction)}
                  className="inline-flex items-center gap-1.5 px-5 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60"
                >
                  {busyAction === "entry" && (
                    <span
                      className="material-symbols-outlined text-title-sm animate-spin"
                      aria-hidden="true"
                    >
                      progress_activity
                    </span>
                  )}
                  <span>
                    {busyAction === "entry"
                      ? selectedPage
                        ? "Saving..."
                        : "Adding..."
                      : selectedPage
                      ? "Save"
                      : "Add entry"}
                  </span>
                </button>
              </div>
            </form>
          )}
        </aside>
      </main>

      {/* Book-Level Footer Bar */}
      {!isPreviewMode && (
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
            <span className="font-label text-label-sm text-light-on-surface-variant">Size:</span>
            <select
              aria-label="Diary font size"
              value={bookFontSize}
              onChange={(e) => {
                const next = e.target.value;
                setBookFontSize(next);
                handlePatchBook({ font_size: next });
              }}
              className="px-2 py-1 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-label text-label-sm text-light-on-surface"
            >
              {FONT_SIZE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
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

          {!isSharedMode && (
            <button
              type="button"
              onClick={() => setConfirmDeleteBook(true)}
              className="px-3 py-1 rounded-md border border-light-error text-light-error font-label text-label-sm hover:bg-light-error-container"
            >
              Delete book
            </button>
          )}
        </div>
        </footer>
      )}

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
                disabled={Boolean(busyAction)}
                onClick={async () => {
                  const act = pendingAction;
                  const ok = await saveCurrentChanges();
                  if (ok) {
                    setPendingAction(null);
                    act();
                  }
                }}
                className="px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 inline-flex items-center gap-2"
              >
                {busyAction === "entry" && (
                  <span
                    className="material-symbols-outlined text-title-sm animate-spin"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                )}
                <span>{busyAction === "entry" ? "Saving..." : "Save"}</span>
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
          aria-label="Share diary link"
        >
          <div className="w-full max-w-md bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-lg text-light-on-surface">
                Share diary link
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
              {shareCanEdit
                ? `Anyone with this link can view and edit "${book.title}" (cover, entries & photos).`
                : `Anyone with this link can flip through "${book.title}" without editing.`}
            </p>
            <label className="flex items-start gap-2.5 p-3 rounded-md bg-light-surface-container border border-light-outline-variant cursor-pointer select-none">
              <input
                type="checkbox"
                checked={shareCanEdit}
                onChange={(e) => handleToggleShareEdit(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-light-primary rounded"
              />
              <span className="flex flex-col">
                <span className="font-label text-label-lg text-light-on-surface">
                  Allow editing
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Let recipients edit cover details and add, edit, or delete entries.
                </span>
              </span>
            </label>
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

      {/* Delete Entry Confirmation Popup */}
      {confirmDeletePage && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirm entry deletion"
        >
          <div className="w-full max-w-sm bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-xl flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Delete this entry?
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {confirmDeletePage.date
                ? `Are you sure you want to delete entry "${confirmDeletePage.date}"? You can still undo right after deleting.`
                : "Are you sure you want to delete this page? You can still undo right after deleting."}
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeletePage(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(busyAction)}
                onClick={() => handleSoftDeletePage(confirmDeletePage.id)}
                className="px-4 py-2 rounded-md bg-light-error text-light-on-error font-label text-label-lg disabled:opacity-60 inline-flex items-center gap-2"
              >
                {busyAction === "delete" && (
                  <span
                    className="material-symbols-outlined text-title-sm animate-spin"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                )}
                <span>{busyAction === "delete" ? "Deleting..." : "Delete entry"}</span>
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
                disabled={Boolean(busyAction)}
                onClick={handleDeleteBook}
                className="px-4 py-2 rounded-md bg-light-error text-light-on-error font-label text-label-lg disabled:opacity-60 inline-flex items-center gap-2"
              >
                {busyAction === "delete-book" && (
                  <span
                    className="material-symbols-outlined text-title-sm animate-spin"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                )}
                <span>{busyAction === "delete-book" ? "Deleting..." : "Confirm delete"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Crop Modal before adding photo */}
      <ImageCropModal
        file={cropQueue[0] || null}
        queueLabel={
          cropTotal > 1 ? `(${cropTotal - cropQueue.length + 1} of ${cropTotal})` : ""
        }
        submitting={cropSubmitting}
        onCancel={() => {
          setCropQueue([]);
          setCropTotal(0);
        }}
        onAddOriginal={(origFile) => uploadReadyPhoto(origFile)}
        onCropAndAdd={(croppedFile) => uploadReadyPhoto(croppedFile)}
      />

      {/* Photo Lightbox Preview Modal */}
      <PhotoLightboxModal
        images={editorLightbox.images}
        activeIndex={editorLightbox.index}
        onIndexChange={(idx) => setEditorLightbox((prev) => ({ ...prev, index: idx }))}
        onClose={() => setEditorLightbox({ images: [], index: 0 })}
      />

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
