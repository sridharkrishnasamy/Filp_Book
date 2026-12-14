/*
 * Purpose: Public read-only flipbook viewer route (/view/:token) for shared diary links.
 * Current Status: Complete and verified with Vite build.
 * Updated: 2026-12-11
 */

import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getSharedBook, getTemplatesCatalog } from "../api/client";
import Flipbook from "../components/Flipbook";
import EditorPage from "./EditorPage";
import { findTemplateDef } from "../utils/theme";

export default function SharedViewPage() {
  const { token } = useParams();
  const [book, setBook] = useState(null);
  const [pages, setPages] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getSharedBook(token), getTemplatesCatalog().catch(() => [])])
      .then(([res, tplCatalog]) => {
        setBook(res.book);
        setPages(res.pages || []);
        if (tplCatalog.length) setCatalog(tplCatalog);
        setError("");
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  if (!loading && !error && book?.share_can_edit) {
    return <EditorPage sharedToken={token} />;
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-low px-6 py-3.5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="material-symbols-outlined text-headline-md text-sage" aria-hidden="true">
            eco
          </span>
          <div>
            <h1 className="font-headline text-title-lg text-light-primary">
              {book?.title || "Shared Flipbook Diary"}
            </h1>
            {book?.author && (
              <p className="font-body text-body-md text-light-on-surface-variant">
                By {book.author} • Read-only shared copy
              </p>
            )}
          </div>
        </div>
        <Link
          to="/"
          className="px-4 py-2 rounded-md border border-light-outline-variant bg-light-surface-container-low font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
        >
          Flipbook Diary
        </Link>
      </header>

      <main className="flex-1 bg-light-surface-dim p-6 sm:p-10 flex items-center justify-center">
        {loading && (
          <div className="inline-flex items-center gap-2 font-body text-body-lg text-light-on-surface-variant">
            <span
              className="material-symbols-outlined text-title-lg text-light-primary animate-spin"
              aria-hidden="true"
            >
              progress_activity
            </span>
            <span>Opening shared book…</span>
          </div>
        )}
        {!loading && error && (
          <div className="max-w-md bg-light-surface-container-low border border-light-outline-variant rounded p-6 text-center flex flex-col gap-3">
            <h2 className="font-title text-title-lg text-light-error">Link unavailable</h2>
            <p className="font-body text-body-md text-light-on-surface-variant">{error}</p>
            <Link
              to="/"
              className="inline-flex justify-center px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg"
            >
              Go home
            </Link>
          </div>
        )}
        {!loading && !error && book && (
          <Flipbook
            book={book}
            pages={pages}
            templateDef={findTemplateDef(book.template, catalog)}
            readOnly={true}
          />
        )}
      </main>
    </div>
  );
}
