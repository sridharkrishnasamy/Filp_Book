/*
 * Purpose: Public landing page featuring the Flipbook Diary hero, dynamic library preview, 3-step cards, and library links.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-12
 */

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getBook, getTemplatesCatalog, listBooks } from "../api/client";
import CoverPage from "../components/CoverPage";
import { useAuth } from "../context/AuthContext";
import { DAY_LETTERS, findTemplateDef, resolveBackendUrl } from "../utils/theme";
import { renderFormattedText } from "../utils/richText";

const DEMO_BOOK = {
  id: null,
  title: "My Diary",
  author: "Priya",
  grateful: "my family & morning tea",
  template: "theme:cream",
  font: "Caveat",
};

const DEMO_ENTRIES = [
  {
    id: "demo-1",
    type: "diary",
    date: "23/10/2025",
    day: 3,
    text: "Hi",
  },
  {
    id: "demo-2",
    type: "diary",
    date: "24/10/2025",
    day: 4,
    text: "Hello.",
  },
  {
    id: "demo-3",
    type: "diary",
    date: "25/10/2025",
    day: 5,
    text: "Goodbye.",
  },
];

const FONT_FAMILIES = {
  Caveat: "'Caveat', cursive",
  "Patrick Hand": "'Patrick Hand', cursive",
  Kalam: "'Kalam', cursive",
};

export default function LandingPage() {
  const { user, logout } = useAuth();
  const [idx, setIdx] = useState(0);
  const [libraryBook, setLibraryBook] = useState(null);
  const [libraryEntries, setLibraryEntries] = useState([]);
  const [catalog, setCatalog] = useState([]);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setLibraryBook(null);
      setLibraryEntries([]);
      getTemplatesCatalog()
        .then((tplCatalog) => {
          if (!cancelled && Array.isArray(tplCatalog) && tplCatalog.length) {
            setCatalog(tplCatalog);
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    Promise.all([listBooks().catch(() => []), getTemplatesCatalog().catch(() => [])])
      .then(async ([books, tplCatalog]) => {
        if (cancelled) return;
        if (Array.isArray(tplCatalog) && tplCatalog.length) {
          setCatalog(tplCatalog);
        }
        if (!Array.isArray(books) || books.length === 0) {
          setLibraryBook(null);
          setLibraryEntries([]);
          return;
        }

        // Pick the most recently updated book with entries, or fall back to the latest book
        const preferred = books.find((b) => (b.page_count || 0) > 0) || books[0];
        const detail = await getBook(preferred.id).catch(() => null);
        if (cancelled || !detail?.book) return;

        setLibraryBook(detail.book);
        setLibraryEntries(detail.pages || []);
        setIdx(0);
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const isLiveBook = Boolean(libraryBook);
  const displayBook = libraryBook || DEMO_BOOK;
  const diaryEntries = isLiveBook
    ? libraryEntries.filter((p) => p.type === "diary" || p.type === "text" || p.type === "image")
    : DEMO_ENTRIES;
  const hasEntries = diaryEntries.length > 0;
  const safeIdx = hasEntries ? idx % diaryEntries.length : 0;
  const current = hasEntries ? diaryEntries[safeIdx] : null;
  const fontFamily = FONT_FAMILIES[displayBook.font] || FONT_FAMILIES.Caveat;
  const gratefulLine = current?.grateful ?? displayBook.grateful ?? "";
  const templateDef = findTemplateDef(displayBook.template, catalog);

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      {/* Top Navigation */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-low">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-6">
          <Link to="/" className="flex items-center gap-2.5 text-light-primary">
            <span className="material-symbols-outlined text-headline-md text-sage" aria-hidden="true">
              eco
            </span>
            <span className="font-headline text-headline-md text-light-primary">
              Flipbook Diary
            </span>
          </Link>

          <nav className="flex items-center gap-3 sm:gap-5" aria-label="Primary">
            <a
              href="#features"
              className="hidden sm:inline font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 shrink-0"
            >
              Features
            </a>
            <Link
              to={user ? "/new" : "/login"}
              className="hidden sm:inline font-label text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-150 shrink-0"
            >
              Templates
            </Link>
            {user ? (
              <>
                <Link
                  to="/library"
                  className="shrink-0 inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 rounded-md bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container transition-colors duration-150"
                >
                  My library
                </Link>
                <span className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container border border-light-outline-variant font-label text-label-sm text-light-on-surface">
                  <span className="material-symbols-outlined text-title-sm text-light-primary" aria-hidden="true">
                    person
                  </span>
                  <span>{user.name}</span>
                </span>
                <button
                  type="button"
                  onClick={logout}
                  className="shrink-0 px-3 py-2 rounded-md border border-light-outline-variant text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container font-label text-label-sm"
                >
                  Log out
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="shrink-0 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90 transition-colors duration-150"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  login
                </span>
                <span>Log in</span>
              </Link>
            )}
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col items-start gap-6">
            <h1 className="font-display text-display-lg text-light-primary text-balance">
              Turn your daily pages into a book you can flip.
            </h1>
            <p className="font-body text-body-lg text-light-on-surface-variant max-w-prose text-pretty">
              Write or import your diary and watch it land on real, ruled paper in your own handwriting.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/library"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 transition-colors duration-150"
              >
                <span>Start my diary — free</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </div>
          </div>

          {/* Interactive Dynamic Flipbook Preview */}
          <div className="lg:col-span-7 flex flex-col items-center gap-4">
            <div className="w-full max-w-2xl bg-light-surface-container rounded-lg p-5 sm:p-7 border border-light-outline-variant shadow-md">
              <div className="fb-3d-decor--open fb-3d-static-crease relative grid grid-cols-1 sm:grid-cols-2 rounded bg-light-surface-container-low border border-light-outline-variant overflow-hidden min-h-[380px]">
                {/* Left Page: Real Library Cover */}
                <div className="relative border-b sm:border-b-0 sm:border-r border-light-outline-variant bg-light-surface-container-low min-h-[260px] sm:min-h-[380px]">
                  <CoverPage
                    title={displayBook.title}
                    author={displayBook.author}
                    template={displayBook.template}
                    templateDef={templateDef}
                    coverFontSize={displayBook.cover_font_size || displayBook.back_font_size || "large"}
                  />
                </div>

                {/* Right Page: Real Library Entry (or empty state / image) */}
                <div className="p-5 sm:p-6 flex flex-col justify-between bg-light-surface-container-lowest">
                  {current?.type === "image" ? (
                    <div className="flex-1 flex flex-col items-center justify-center gap-2">
                      <img
                        src={resolveBackendUrl(current.url)}
                        alt="Book page"
                        className="max-h-[300px] w-full object-contain rounded"
                      />
                    </div>
                  ) : current ? (
                    <>
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            Date:
                          </span>
                          <span
                            className="font-handwriting text-handwriting-md text-light-on-surface"
                            style={{ fontFamily }}
                          >
                            {current.date || "—"}
                          </span>
                        </div>
                        {current.type === "diary" && (
                          <div className="flex items-center gap-1 text-label-sm font-label text-light-on-surface-variant">
                            {DAY_LETTERS.map((l, i) => (
                              <span
                                key={i}
                                className={
                                  i === current.day
                                    ? "inline-flex items-center justify-center w-5 h-5 rounded-full border-2 border-gold text-light-on-surface font-bold"
                                    : ""
                                }
                              >
                                {l}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="ruled-paper flex-1 py-2 my-2 overflow-hidden">
                        <p
                          className="font-handwriting text-handwriting-md text-light-on-surface whitespace-pre-wrap line-clamp-[9]"
                          style={{ fontFamily }}
                        >
                          {renderFormattedText(current.text)}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-light-outline-variant flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-h-[28px]">
                        {gratefulLine ? (
                          <>
                            <span className="font-label text-label-sm text-light-on-surface-variant shrink-0">
                              Grateful for:
                            </span>
                            <span
                              className="font-handwriting text-handwriting-md text-light-primary min-w-0 truncate"
                              style={{ fontFamily }}
                            >
                              {gratefulLine}
                            </span>
                          </>
                        ) : (
                          <span className="font-label text-label-sm text-light-on-surface-variant opacity-70">
                            {isLiveBook ? `From "${displayBook.title}"` : "Sample entry"}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 p-4">
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        "{displayBook.title}" has no entries yet.
                      </p>
                      {isLiveBook && (
                        <Link
                          to={`/books/${displayBook.id}`}
                          className="px-4 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                        >
                          Write first entry
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-4">
                <button
                  type="button"
                  disabled={!hasEntries || diaryEntries.length <= 1}
                  onClick={() =>
                    setIdx((i) => (i - 1 + diaryEntries.length) % diaryEntries.length)
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-light-on-surface-variant hover:bg-light-surface-container-low disabled:opacity-40 font-label text-label-sm"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chevron_left
                  </span>
                  <span>Prev</span>
                </button>

                <div className="flex items-center gap-2 font-label text-label-sm text-light-on-surface-variant">
                  {isLiveBook ? (
                    <>
                      <span>
                        {hasEntries
                          ? `Latest book • page ${safeIdx + 1} of ${diaryEntries.length}`
                          : "Latest library book"}
                      </span>
                      <Link
                        to={`/books/${displayBook.id}`}
                        className="text-light-primary hover:underline font-medium"
                      >
                        Open book →
                      </Link>
                    </>
                  ) : (
                    <span>Click Next to flip sample entries</span>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!hasEntries || diaryEntries.length <= 1}
                  onClick={() => setIdx((i) => (i + 1) % diaryEntries.length)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-light-primary hover:bg-light-surface-container-low disabled:opacity-40 font-label text-label-sm"
                >
                  <span>Next</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Three-step strip */}
        <section id="features" className="max-w-7xl mx-auto px-6 py-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            <article className="bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-sm flex flex-col gap-2 h-full">
              <div className="flex items-center gap-2 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  description
                </span>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  1. Paste a .txt
                </h2>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Each date becomes its own ruled page with the weekday circled automatically.
              </p>
            </article>

            <article className="bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-sm flex flex-col gap-2 h-full">
              <div className="flex items-center gap-2 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  palette
                </span>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  2. Pick a template
                </h2>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Choose Cream leaves, Hand-made photo, Night sky, Pastel bloom, or upload your own paper.
              </p>
            </article>

            <article className="bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-sm flex flex-col gap-2 h-full">
              <div className="flex items-center gap-2 text-light-primary">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  auto_stories
                </span>
                <h2 className="font-title text-title-lg text-light-on-surface">
                  3. Flip and share
                </h2>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Read with realistic page turns, export to PDF or ZIP backup, or share a read-only link.
              </p>
            </article>
          </div>
        </section>
      </main>

      <footer className="w-full border-t border-light-outline-variant bg-light-surface-container-low mt-8">
        <div className="max-w-7xl mx-auto px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="font-body text-body-md text-light-on-surface-variant">
            Free tools only: MongoDB Atlas M0 + open source. Private by default.
          </p>
          <span className="font-label text-label-sm text-light-on-surface-variant">
            Flipbook Diary v1.0
          </span>
        </div>
      </footer>
    </div>
  );
}
