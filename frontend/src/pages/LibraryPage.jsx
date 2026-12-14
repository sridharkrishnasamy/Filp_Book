/*
 * Purpose: My Library screen with book search, themed cover cards, delete confirmation, and MongoDB 512 MB storage bar.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-11
 */

import React, { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { deleteBook, getStorageStats, getTemplatesCatalog, listBooks } from "../api/client";
import MobileNav from "../components/MobileNav";
import { useAuth } from "../context/AuthContext";
import {
  findTemplateDef,
  formatBytes,
  formatRelativeDate,
  getTemplateLabel,
  getTemplateMeta,
} from "../utils/theme";

export default function LibraryPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [books, setBooks] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [search, setSearch] = useState("");
  const [storage, setStorage] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmDeleteBook, setConfirmDeleteBook] = useState(null);

  const loadLibrary = useCallback(async (query = "") => {
    setLoading(true);
    try {
      const [bookList, stats, tplCatalog] = await Promise.all([
        listBooks(query),
        getStorageStats().catch(() => null),
        getTemplatesCatalog().catch(() => []),
      ]);
      setBooks(bookList);
      if (stats) setStorage(stats);
      if (tplCatalog.length) setCatalog(tplCatalog);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      loadLibrary(search);
    }, 150);
    return () => clearTimeout(t);
  }, [search, loadLibrary]);

  const totalPages = books.reduce((sum, b) => sum + (b.page_count || 0), 0);
  const usedBytes = storage?.total_bytes || 0;
  const limitBytes = storage?.limit_bytes || 512 * 1024 * 1024;
  const pct = Math.min(100, Math.max(1, Math.round((usedBytes / limitBytes) * 100)));

  const handleConfirmDelete = async () => {
    if (!confirmDeleteBook) return;
    try {
      await deleteBook(confirmDeleteBook.id);
      setConfirmDeleteBook(null);
      await loadLibrary(search);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleQuickImport = () => {
    if (books.length > 0) {
      navigate(`/books/${books[0].id}/import`);
    } else {
      navigate("/new");
    }
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      {/* Library Top Bar */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-low sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 text-light-primary shrink-0">
            <span className="material-symbols-outlined text-headline-md text-sage" aria-hidden="true">
              eco
            </span>
            <span className="font-headline text-headline-md text-light-primary hidden sm:inline">
              Flipbook Diary
            </span>
          </Link>

          <div className="flex-1 max-w-md">
            <label className="relative flex items-center w-full">
              <span
                className="material-symbols-outlined absolute left-3 text-light-on-surface-variant text-title-lg pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search books..."
                aria-label="Search books"
                className="w-full pl-10 pr-4 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface placeholder:text-light-on-surface-variant font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-light-surface-container border border-light-outline-variant">
              <span className="material-symbols-outlined text-title-md text-light-primary" aria-hidden="true">
                person
              </span>
              <span className="font-label text-label-lg text-light-on-surface">
                {user?.name || "Account"}
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate("/login", { replace: true });
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface-variant hover:text-light-primary hover:bg-light-surface-container font-label text-label-sm"
            >
              <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                logout
              </span>
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 pb-24 sm:pb-10 flex flex-col gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-headline text-headline-lg text-light-primary">My library</h1>
            <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
              {books.length} {books.length === 1 ? "book" : "books"} • {totalPages}{" "}
              {totalPages === 1 ? "page" : "pages"} total
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleQuickImport}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-label-lg hover:bg-light-surface-container transition-colors duration-150"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                upload_file
              </span>
              <span>Import .txt</span>
            </button>

            <Link
              to="/new"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 transition-colors duration-150"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                add
              </span>
              <span>New book</span>
            </Link>
          </div>
        </div>

        {error && (
          <div className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-3 font-body text-body-md">
            {error}
          </div>
        )}

        {/* Books Grid */}
        <section
          aria-label="Your books"
          className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 items-stretch"
        >
          {!loading &&
            books.map((book) => {
              const meta = getTemplateMeta(book.template);
              const isNight = book.template === "theme:night";
              return (
                <article key={book.id} className="flex flex-col gap-3">
                  <div
                    className={`group relative ${meta.cardBg} border ${meta.cardBorder} rounded p-5 sm:p-6 shadow-sm hover:-translate-y-0.5 hover:shadow-md transition-transform duration-150 flex flex-col justify-between min-h-[240px] sm:min-h-[290px]`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`material-symbols-outlined text-title-md ${meta.iconColor}`}
                        aria-hidden="true"
                      >
                        {meta.icon}
                      </span>
                      <button
                        type="button"
                        aria-label={`Delete ${book.title}`}
                        onClick={() => setConfirmDeleteBook(book)}
                        className={`p-1 rounded hover:bg-black/10 ${meta.subText}`}
                        title="Delete book"
                      >
                        <span className="material-symbols-outlined text-title-md">delete</span>
                      </button>
                    </div>

                    <Link
                      to={`/books/${book.id}`}
                      className="my-auto text-center flex flex-col items-center gap-2 py-4"
                    >
                      <h2 className={`font-display text-title-lg sm:text-headline-lg ${meta.titleText} leading-tight`}>
                        {book.title}
                      </h2>
                      <div
                        className={`w-12 h-px ${
                          isNight ? "bg-dark-outline-variant" : "bg-light-outline-variant"
                        }`}
                      />
                      <p className={`font-handwriting text-handwriting-md ${meta.subText}`}>
                        {book.author ? `By: ${book.author}` : "Personal diary"}
                      </p>
                    </Link>

                    <div
                      className={`flex items-center justify-between pt-3 border-t ${
                        isNight ? "border-dark-outline-variant" : "border-light-outline-variant"
                      }`}
                    >
                      <span className={`font-label text-label-sm ${meta.subText}`}>
                        {getTemplateLabel(book.template, catalog)}
                      </span>
                      <Link
                        to={`/books/${book.id}`}
                        className={`font-label text-label-sm ${
                          isNight ? "text-dark-primary" : "text-light-primary"
                        } hover:underline`}
                      >
                        Open
                      </Link>
                    </div>
                  </div>

                  <div className="px-1 flex flex-col">
                    <Link
                      to={`/books/${book.id}`}
                      className="font-title text-title-md text-light-on-surface hover:text-light-primary"
                    >
                      {book.title}
                    </Link>
                    <span className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                      {book.page_count || 0} {book.page_count === 1 ? "page" : "pages"} •{" "}
                      {formatRelativeDate(book.updated || book.created)}
                    </span>
                  </div>
                </article>
              );
            })}

          {/* Start a new book card */}
          <article className="flex flex-col gap-3">
            <Link
              to="/new"
              className="bg-light-surface-container border-2 border-dashed border-light-outline-variant rounded p-6 hover:border-light-primary hover:-translate-y-0.5 transition-transform duration-150 flex flex-col items-center justify-center text-center gap-3 min-h-[240px] sm:min-h-[290px]"
            >
              <span className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low text-light-primary border border-light-outline-variant">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  add
                </span>
              </span>
              <div className="flex flex-col gap-1">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Start a new book
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Your first page is waiting.
                </p>
              </div>
            </Link>
          </article>
        </section>
      </main>

      {/* Storage Footer */}
      <footer className="w-full border-t border-light-outline-variant bg-light-surface-container-low mb-14 md:mb-0">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 flex-1 max-w-lg">
            <span className="font-label text-label-lg text-light-on-surface">Storage</span>
            <div className="flex-1 h-2.5 rounded-full bg-light-surface-container-high overflow-hidden">
              <div
                className="h-full rounded-full bg-sage transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span className="font-body text-body-md text-light-on-surface-variant tabular-nums">
              {formatBytes(usedBytes)} of 512 MB
            </span>
          </div>
          <Link to="/" className="font-label text-label-lg text-light-primary hover:underline">
            Home
          </Link>
        </div>
      </footer>

      <MobileNav active="home" />

      {/* Delete Confirmation Modal */}
      {confirmDeleteBook && (
        <div
          className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirm book deletion"
        >
          <div className="w-full max-w-md bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-xl flex flex-col gap-4">
            <h2 className="font-title text-title-lg text-light-on-surface">
              Delete "{confirmDeleteBook.title}"?
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              This will permanently remove{" "}
              <strong>{confirmDeleteBook.page_count || 0}</strong>{" "}
              {confirmDeleteBook.page_count === 1 ? "page" : "pages"} and any uploaded files from disk.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteBook(null)}
                className="px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-md bg-light-error text-light-on-error font-label text-label-lg"
              >
                Confirm delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
