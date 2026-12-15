/*
 * Purpose: Fullscreen photo preview lightbox modal with prev/next cycling for attached diary entry images.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-14
 */

import React, { useEffect } from "react";
import { resolveBackendUrl } from "../utils/theme";

export default function PhotoLightboxModal({
  images = [],
  activeIndex = 0,
  onIndexChange,
  onClose,
}) {
  const isOpen = Array.isArray(images) && images.length > 0;
  const safeIndex = isOpen ? Math.max(0, Math.min(images.length - 1, activeIndex)) : 0;

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        onClose?.();
      } else if (e.key === "ArrowLeft" && images.length > 1) {
        onIndexChange?.((safeIndex - 1 + images.length) % images.length);
      } else if (e.key === "ArrowRight" && images.length > 1) {
        onIndexChange?.((safeIndex + 1) % images.length);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, safeIndex, images.length, onClose, onIndexChange]);

  if (!isOpen) return null;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl w-full flex flex-col items-center gap-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between text-white">
          <span className="font-label text-label-lg">
            Photo {safeIndex + 1} of {images.length}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center justify-center text-white"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        <div className="relative flex items-center justify-center w-full">
          {images.length > 1 && (
            <button
              type="button"
              aria-label="Previous photo"
              onClick={() => onIndexChange?.((safeIndex - 1 + images.length) % images.length)}
              className="mr-2 sm:mr-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg">chevron_left</span>
            </button>
          )}

          <img
            src={resolveBackendUrl(images[safeIndex])}
            alt={`Entry photo ${safeIndex + 1}`}
            className="max-h-[78vh] max-w-full rounded-lg shadow-2xl object-contain bg-[#181310] border border-white/15"
          />

          {images.length > 1 && (
            <button
              type="button"
              aria-label="Next photo"
              onClick={() => onIndexChange?.((safeIndex + 1) % images.length)}
              className="ml-2 sm:ml-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center shrink-0"
            >
              <span className="material-symbols-outlined text-title-lg">chevron_right</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
