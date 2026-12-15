/*
 * Purpose: ForwardRef plain text page component rendering chunked .txt/.md file uploads inside the flipbook.
 * Current Status: Complete and verified with Vite build.
 * Updated: 2026-12-11
 */

import React from "react";
import { resolveBackendUrl } from "../utils/theme";

const TextPage = React.forwardRef(function TextPage(
  { page, template = "theme:cream", pageNumber, readOnly = false, onDelete },
  ref
) {
  const [kind, val] = (template || "theme:cream").split(":");
  const themeClass =
    kind === "theme" && val !== "cream" && val !== "handmade" ? `t-${val}` : "";
  const bgImageStyle =
    kind === "img"
      ? { backgroundImage: `url('${resolveBackendUrl(`/templates/${encodeURIComponent(val)}`)}')` }
      : undefined;

  return (
    <div
      ref={ref}
      className={`fb-page p-6 flex flex-col justify-between ${
        kind === "img" ? "" : themeClass || "bg-light-surface-container-lowest"
      }`}
      style={bgImageStyle}
    >
      <div className="font-body text-body-md whitespace-pre-wrap break-words overflow-hidden flex-1 leading-relaxed">
        {page.text}
      </div>
      {pageNumber !== undefined && (
        <div className="pt-2 flex justify-end">
          <span className="font-label text-label-sm opacity-70 tabular-nums">
            {pageNumber}
          </span>
        </div>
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

export default TextPage;
