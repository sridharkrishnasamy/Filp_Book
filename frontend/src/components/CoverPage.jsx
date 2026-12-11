/*
 * Purpose: ForwardRef front and back cover page component supporting cover.jpg for Cream leaves / Hand-made photo and CSS themes.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import React from "react";
import { getTemplateLabel } from "../utils/theme";

function computeCoverFontSize(text) {
  const len = (text || "").trim().length;
  if (len <= 18) return "3.6cqh";
  if (len <= 28) return "2.9cqh";
  if (len <= 36) return "2.35cqh";
  return "1.95cqh";
}

function computeTitleFontSize(title) {
  const len = (title || "").trim().length;
  if (len <= 14) return "7.8cqh";
  if (len <= 26) return "6.4cqh";
  if (len <= 44) return "5.0cqh";
  return "4.0cqh";
}

const CoverPage = React.forwardRef(function CoverPage(
  { title, author, template = "theme:cream", templateDef = null, isBack = false, pageNumber },
  ref
) {
  const usesCoverImage = template === "theme:cream" || template === "theme:handmade";
  const isNight = template === "theme:night";
  const isPastel = template === "theme:pastel";

  if (isBack) {
    if (usesCoverImage) {
      return (
        <div ref={ref} className="fb-page handmade end" data-density="hard">
          <div>The End</div>
        </div>
      );
    }
    if (templateDef?.page_image || templateDef?.cover_image) {
      return (
        <div
          ref={ref}
          data-density="hard"
          className="fb-page p-7 flex flex-col items-center justify-center text-center"
          style={{
            backgroundColor: templateDef.paper_hex || "#FBF7EC",
            color: templateDef.ink_color || "#4A3626",
          }}
        >
          <p className="font-display text-headline-lg">The End</p>
          <p className="font-handwriting text-handwriting-md opacity-75 mt-2">
            {title || "Flipbook Diary"}
          </p>
        </div>
      );
    }
    return (
      <div
        ref={ref}
        data-density="hard"
        className={`fb-page p-7 flex flex-col items-center justify-between text-center ${
          isNight
            ? "bg-candlelight text-dark-on-surface border-dark-outline-variant"
            : isPastel
            ? "bg-light-primary-container text-light-primary"
            : "bg-light-surface-container-low text-light-primary"
        }`}
      >
        <div className="w-full flex justify-between text-sage opacity-70">
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            eco
          </span>
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
            eco
          </span>
        </div>
        <div className="my-auto flex flex-col items-center gap-2">
          <p className="font-display text-headline-lg">The End</p>
          <p className="font-handwriting text-handwriting-md opacity-75">
            {title || "Flipbook Diary"}
          </p>
        </div>
        <span className="font-label text-label-sm opacity-70 tabular-nums">
          {pageNumber || ""}
        </span>
      </div>
    );
  }

  if (usesCoverImage) {
    return (
      <div ref={ref} className="fb-page handmade" data-density="hard">
        <img src="/assets/cover.jpg" alt="" className="page-bg-img" />
        <div
          className="f cover-title"
          style={{ fontSize: computeTitleFontSize(title) }}
          data-testid="cover-title"
        >
          {title || ""}
        </div>
        <div
          className="f by"
          style={{ fontSize: computeCoverFontSize(author) }}
          data-testid="cover-author"
        >
          {author || ""}
        </div>
      </div>
    );
  }

  if (templateDef?.cover_image) {
    const titleField = templateDef.fields?.title;
    const authorField = templateDef.fields?.author;
    return (
      <div
        ref={ref}
        data-density="hard"
        className="fb-page relative"
        style={{ color: templateDef.ink_color || "#4A3626" }}
      >
        <img src={templateDef.cover_image} alt="" className="page-bg-img" />
        {titleField?.enabled && (
          <h2
            className="absolute z-[2] font-display text-headline-lg text-center leading-tight px-2"
            style={{
              left: `${titleField.x ?? 14}%`,
              top: `${titleField.y ?? 36}%`,
              width: `${titleField.w ?? 72}%`,
            }}
          >
            {title || "My Diary"}
          </h2>
        )}
        {authorField?.enabled && (
          <p
            className="absolute z-[2] font-handwriting text-handwriting-lg text-center px-2"
            style={{
              left: `${authorField.x ?? 20}%`,
              top: `${authorField.y ?? 72}%`,
              width: `${authorField.w ?? 60}%`,
            }}
            data-testid="cover-author"
          >
            {author ? `By: ${author}` : ""}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      ref={ref}
      data-density="hard"
      className={`fb-page p-7 sm:p-8 flex flex-col items-center justify-between text-center ${
        isNight
          ? "bg-candlelight text-dark-on-surface border-dark-outline-variant"
          : isPastel
          ? "bg-light-primary-container text-light-primary"
          : "bg-light-surface-container-low text-light-primary"
      }`}
    >
      <div
        className={`w-full flex justify-between items-center ${
          isNight ? "text-dark-tertiary" : "text-sage"
        } opacity-80`}
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          {isNight ? "dark_mode" : isPastel ? "local_florist" : "eco"}
        </span>
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          {isNight ? "dark_mode" : isPastel ? "local_florist" : "eco"}
        </span>
      </div>

      <div className="flex flex-col items-center gap-3 my-auto px-2">
        <h2 className="font-display text-headline-lg text-balance leading-tight">
          {title || "My Diary"}
        </h2>
        <div
          className={`w-14 h-px ${
            isNight ? "bg-dark-outline-variant" : "bg-light-outline-variant"
          }`}
        />
        <p
          className={`font-handwriting text-handwriting-lg ${
            isNight ? "text-dark-on-surface-variant" : "text-light-on-surface-variant"
          }`}
          style={{ fontSize: computeCoverFontSize(author) === "3.8cqh" ? undefined : "18px" }}
          data-testid="cover-author"
        >
          {author ? `By: ${author}` : ""}
        </p>
      </div>

      <span
        className={`font-label text-label-sm ${
          isNight ? "text-dark-on-surface-variant" : "text-light-on-surface-variant"
        }`}
      >
        Theme: {getTemplateLabel(template)}
      </span>
    </div>
  );
});

export default CoverPage;
