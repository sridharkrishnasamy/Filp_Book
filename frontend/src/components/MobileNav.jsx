/*
 * Purpose: Fixed mobile bottom navigation bar (Home, Write, Share, Guest) shown on smaller viewports.
 * Current Status: Complete and verified with Vite build.
 * Updated: 2026-12-11
 */

import React from "react";
import { Link } from "react-router-dom";

export default function MobileNav({ active = "home", onWriteClick, onShareClick }) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="no-print md:hidden fixed bottom-0 inset-x-0 z-20 bg-light-surface-container-low border-t border-light-outline-variant grid grid-cols-4 px-2 py-1.5"
    >
      <Link
        to="/library"
        className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 font-label text-label-sm ${
          active === "home" ? "text-light-primary" : "text-light-on-surface-variant"
        }`}
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          home
        </span>
        <span>Home</span>
      </Link>

      {onWriteClick ? (
        <button
          type="button"
          onClick={onWriteClick}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 font-label text-label-sm ${
            active === "write" ? "text-light-primary" : "text-light-on-surface-variant"
          }`}
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            edit_note
          </span>
          <span>Write</span>
        </button>
      ) : (
        <Link
          to="/new"
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 font-label text-label-sm ${
            active === "write" ? "text-light-primary" : "text-light-on-surface-variant"
          }`}
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            edit_note
          </span>
          <span>Write</span>
        </Link>
      )}

      {onShareClick ? (
        <button
          type="button"
          onClick={onShareClick}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 font-label text-label-sm ${
            active === "share" ? "text-light-primary" : "text-light-on-surface-variant"
          }`}
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            share
          </span>
          <span>Share</span>
        </button>
      ) : (
        <Link
          to="/library"
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 font-label text-label-sm text-light-on-surface-variant"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            share
          </span>
          <span>Share</span>
        </Link>
      )}

      <Link
        to="/library"
        className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 font-label text-label-sm ${
          active === "me" ? "text-light-primary" : "text-light-on-surface-variant"
        }`}
      >
        <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
          person
        </span>
        <span>Guest</span>
      </Link>
    </nav>
  );
}
