/*
 * Purpose: Dedicated diary import preview page supporting .txt, .pdf, and .docx files with dated entry parsing or plain page fallback.
 * Current Status: Complete and verified with Vite build.
 * Updated: 2026-12-11
 */

import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getBook, importDiary, previewDiaryImport } from "../api/client";
import { formatBytes } from "../utils/theme";

export default function ImportPreviewPage() {
  const { bookId } = useParams();
  const navigate = useNavigate();
  const fileRef = useRef(null);

  const [book, setBook] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [mode, setMode] = useState("auto");
  const [preview, setPreview] = useState(null);
  const [warningsResolved, setWarningsResolved] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState("");
  const [duplicateConflict, setDuplicateConflict] = useState(false);

  useEffect(() => {
    getBook(bookId)
      .then((res) => setBook(res.book))
      .catch((err) => setError(err.message));
  }, [bookId]);

  const runPreview = async (file, nextMode = "auto") => {
    if (!file) return;
    setWarningsResolved(false);
    setDuplicateConflict(false);
    setError("");
    try {
      const res = await previewDiaryImport(bookId, file, nextMode);
      setPreview(res);
      setMode(res.mode || nextMode);
      if (res.duplicate) setDuplicateConflict(true);
    } catch (err) {
      setError(err.message);
      setPreview(null);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    await runPreview(file, "auto");
  };

  const handleConfirmImport = async (force = false) => {
    if (!selectedFile) return;
    setImporting(true);
    setError("");
    try {
      await importDiary(bookId, selectedFile, { force, mode });
      navigate(`/books/${bookId}`);
    } catch (err) {
      if (err.status === 409) {
        setDuplicateConflict(true);
        setError("This file has already been imported into this book.");
      } else {
        setError(err.message);
      }
      setImporting(false);
    }
  };

  const entries = preview?.entries || [];
  const warnings = preview?.warnings || [];

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      {/* Top Bar */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-low">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to={`/books/${bookId}`}
            className="inline-flex items-center gap-2 text-light-on-surface-variant hover:text-light-primary font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to {book?.title || "book"}</span>
          </Link>
          <span className="font-headline text-title-lg text-light-primary">
            Flipbook Diary
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 flex items-center justify-center">
        <section className="w-full bg-light-surface-container-low border border-light-outline-variant rounded p-6 sm:p-8 shadow-md flex flex-col gap-6">
          <header className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant">
            <div>
              <h1 className="font-headline text-headline-lg text-light-primary">
                Import diary (.txt, .pdf, .docx)
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant text-balance">
                Upload a text file, PDF, or Word (.docx) document. Dated entries become diary pages; undated PDFs/Word docs can import as plain pages.
              </p>
            </div>
            <Link
              to={`/books/${bookId}`}
              aria-label="Close"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-lg">close</span>
            </Link>
          </header>

          {/* Dropzone / File Picker */}
          <div className="border-2 border-dashed border-light-outline-variant rounded bg-light-surface-container p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-md bg-light-surface-container-low text-light-primary border border-light-outline-variant">
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  description
                </span>
              </span>
              <div>
                <p className="font-title text-title-md text-light-on-surface">
                  {selectedFile ? selectedFile.name : "Choose a .txt, .pdf, or .docx file"}
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                  {selectedFile
                    ? `${formatBytes(selectedFile.size)} • ${(preview?.source_ext || "file").toUpperCase()} • ${entries.length} ${preview?.mode === "pages" ? "pages" : "entries"} found`
                    : "Supports dated entries (e.g. 23/10/2025 - Thursday) or plain text extraction"}
                </p>
              </div>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".txt,.pdf,.docx"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-4 py-2 rounded-md bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container-high"
            >
              {selectedFile ? "Choose another file" : "Choose file"}
            </button>
          </div>

          {error && (
            <div className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-3 text-body-md">
              {error}
            </div>
          )}

          {/* Parsed Entries Table */}
          {preview && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-light-on-surface">
                  Preview — {entries.length}{" "}
                  {preview.mode === "pages"
                    ? entries.length === 1
                      ? "page"
                      : "pages"
                    : entries.length === 1
                    ? "entry"
                    : "entries"}{" "}
                  found
                </h2>

                {selectedFile && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => runPreview(selectedFile, "diary")}
                      className={
                        mode === "diary"
                          ? "px-2.5 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                          : "px-2.5 py-1 rounded bg-light-surface-container border border-light-outline-variant font-label text-label-sm"
                      }
                    >
                      Diary entries
                    </button>
                    <button
                      type="button"
                      onClick={() => runPreview(selectedFile, "pages")}
                      className={
                        mode === "pages"
                          ? "px-2.5 py-1 rounded bg-light-primary text-light-on-primary font-label text-label-sm"
                          : "px-2.5 py-1 rounded bg-light-surface-container border border-light-outline-variant font-label text-label-sm"
                      }
                    >
                      Plain pages
                    </button>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto border border-light-outline-variant rounded-md bg-light-surface-container-lowest max-h-[320px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-light-outline-variant bg-light-surface-container">
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface">
                        {preview.mode === "pages" ? "Page" : "Date"}
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface">
                        {preview.mode === "pages" ? "Type" : "Day"}
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface">
                        Chars
                      </th>
                      <th className="px-4 py-2.5 font-label text-label-sm text-light-on-surface">
                        Starts with
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {entries.map((ent, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-3 font-body text-body-md text-light-on-surface tabular-nums">
                          {ent.date || `#${idx + 1}`}
                        </td>
                        <td className="px-4 py-3 font-body text-body-md text-light-on-surface">
                          {ent.kind === "text" ? "Text page" : ent.day_name || "—"}
                        </td>
                        <td className="px-4 py-3 font-body text-body-md text-light-on-surface tabular-nums">
                          {ent.char_count ?? ent.text.length}
                        </td>
                        <td className="px-4 py-3 font-handwriting text-handwriting-md text-light-on-surface">
                          {ent.text.slice(0, 48)}
                          {ent.text.length > 48 ? "…" : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Warning Banner */}
          {warnings.length > 0 && (
            <div
              className={
                warningsResolved
                  ? "rounded-md bg-light-secondary-container border border-sage p-4 flex flex-wrap items-center justify-between gap-3"
                  : "rounded-md bg-light-tertiary-container border border-gold p-4 flex flex-wrap items-center justify-between gap-3"
              }
              data-testid="import-warnings"
            >
              <div className="flex items-start gap-3">
                <span
                  className={`material-symbols-outlined text-title-lg ${
                    warningsResolved ? "text-light-secondary" : "text-light-tertiary"
                  }`}
                  aria-hidden="true"
                >
                  {warningsResolved ? "check_circle" : "warning"}
                </span>
                <div className="flex flex-col gap-0.5">
                  <p
                    className={`font-label text-label-lg ${
                      warningsResolved
                        ? "text-light-on-secondary-container"
                        : "text-light-on-tertiary-container"
                    }`}
                  >
                    {warningsResolved
                      ? "Warnings reviewed & repaired automatically"
                      : `${warnings.length} ${warnings.length === 1 ? "warning" : "warnings"}`}
                  </p>
                  {warnings.map((w, i) => (
                    <p
                      key={i}
                      className={`font-body text-body-md ${
                        warningsResolved
                          ? "text-light-on-secondary-container"
                          : "text-light-on-tertiary-container"
                      }`}
                    >
                      {w}
                    </p>
                  ))}
                </div>
              </div>

              {!warningsResolved && (
                <button
                  type="button"
                  onClick={() => setWarningsResolved(true)}
                  className="px-3.5 py-1.5 rounded-md bg-light-surface-container-low border border-light-outline-variant font-label text-label-lg text-light-primary hover:bg-light-surface-container"
                >
                  Fix
                </button>
              )}
            </div>
          )}

          <footer className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-light-outline-variant">
            <Link
              to={`/books/${bookId}`}
              className="px-4 py-2.5 rounded-md text-light-primary font-label text-label-lg hover:bg-light-primary-container"
            >
              Cancel
            </Link>

            {duplicateConflict ? (
              <button
                type="button"
                disabled={importing || entries.length === 0}
                onClick={() => handleConfirmImport(true)}
                className="px-6 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 disabled:opacity-50"
              >
                {importing ? "Adding…" : `Import again anyway (${entries.length})`}
              </button>
            ) : (
              <button
                type="button"
                disabled={importing || entries.length === 0}
                onClick={() => handleConfirmImport(false)}
                className="px-6 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 disabled:opacity-50"
              >
                {importing
                  ? "Adding…"
                  : `Add ${entries.length} ${entries.length === 1 ? "page" : "pages"} to book`}
              </button>
            )}
          </footer>
        </section>
      </main>
    </div>
  );
}
