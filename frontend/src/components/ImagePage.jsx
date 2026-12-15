/*
 * Purpose: ForwardRef image page component displaying rendered PDF pages or uploaded images inside the flipbook.
 * Current Status: Complete and verified with Vite build.
 * Updated: 2026-12-11
 */

import React from "react";
import { resolveBackendUrl } from "../utils/theme";

const ImagePage = React.forwardRef(function ImagePage(
  { page, pageNumber, readOnly = false, onDelete },
  ref
) {
  return (
    <div ref={ref} className="fb-page flex flex-col justify-between bg-white">
      <img src={resolveBackendUrl(page.url)} alt="Uploaded page" className="full-img flex-1" />
      {pageNumber !== undefined && (
        <span className="absolute bottom-2 right-3 px-2 py-0.5 rounded bg-light-surface-container-low/90 font-label text-label-sm text-light-on-surface-variant tabular-nums">
          {pageNumber}
        </span>
      )}
      {!readOnly && onDelete && (
        <button
          type="button"
          className="del-btn no-print"
          title="Delete page"
          aria-label="Delete page"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(page.id);
          }}
        >
          ×
        </button>
      )}
    </div>
  );
});

export default ImagePage;
