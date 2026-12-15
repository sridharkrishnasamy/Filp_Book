/*
 * Purpose: ForwardRef front and back cover page component supporting cover.jpg for Cream leaves / Hand-made photo and CSS themes.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import React from "react";
import {
  COVER_SCALE_MAP,
  computeBackPhraseSize,
  formatBalancedCoverTitle,
  getTemplateLabel,
  resolveBackendUrl,
} from "../utils/theme";

function computeCoverFontSize(text, coverSize = "large") {
  const scale = COVER_SCALE_MAP[coverSize] || 1.08;
  const len = (text || "").trim().length;
  let base = 2.3;
  if (len <= 18) base = 4.1;
  else if (len <= 28) base = 3.2;
  else if (len <= 36) base = 2.7;
  return `${(base * scale).toFixed(2)}cqh`;
}

function computeTitleFontSize(formattedTitle, coverSize = "large") {
  const scale = COVER_SCALE_MAP[coverSize] || 1.08;
  const lines = (formattedTitle || "").split("\n");
  const longest = Math.max(...lines.map((l) => l.length), 0);
  const lineCount = lines.length;
  let base = 4.6;
  if (longest <= 10) base = lineCount > 1 ? 8.6 : 9.4;
  else if (longest <= 16) base = 7.4;
  else if (longest <= 24) base = 6.0;
  return `${(base * scale).toFixed(2)}cqh`;
}

const CoverPage = React.forwardRef(function CoverPage(
  {
    title,
    author,
    template = "theme:cream",
    templateDef = null,
    isBack = false,
    backText = "The End",
    coverFontSize,
    backFontSize = "large",
    pageNumber,
  },
  ref
) {
  const usesCoverImage = template === "theme:cream" || template === "theme:handmade";
  const isNight = template === "theme:night";
  const isPastel = template === "theme:pastel";
  const effectiveCoverSize = coverFontSize || backFontSize || "large";
  const coverScale = COVER_SCALE_MAP[effectiveCoverSize] || 1.08;
  const formattedTitle = formatBalancedCoverTitle(title);
  const displayBackText = (backText || "").trim() || "The End";
  const backPhraseFontSize = computeBackPhraseSize(displayBackText, effectiveCoverSize);

  if (isBack) {
    if (usesCoverImage) {
      return (
        <div ref={ref} className="fb-page handmade" data-density="hard">
          <img src="/assets/back-cover.jpg" alt="" className="page-bg-img" />
          <div className="fb-back-inner text-[#4a3626]">
            <div
              className="fb-back-phrase"
              style={{ fontSize: backPhraseFontSize }}
              data-testid="back-cover-phrase"
            >
              {displayBackText}
            </div>
            <div className="w-16 h-px bg-[#cbbda4]" />
            {title && (
              <p className="font-handwriting text-[3cqh] opacity-80 leading-snug">
                {title}
              </p>
            )}
          </div>
        </div>
      );
    }
    if (templateDef?.page_image || templateDef?.cover_image) {
      return (
        <div
          ref={ref}
          data-density="hard"
          className="fb-page relative"
          style={{
            backgroundColor: templateDef.paper_hex || "#FBF7EC",
            color: templateDef.ink_color || "#4A3626",
            containerType: "size",
          }}
        >
          <div className="fb-back-inner">
            <div
              className="fb-back-phrase"
              style={{ fontSize: backPhraseFontSize }}
              data-testid="back-cover-phrase"
            >
              {displayBackText}
            </div>
            <div className="w-14 h-px bg-current opacity-30" />
            <p className="font-handwriting text-[2.8cqh] opacity-75">
              {title || "Flipbook Diary"}
            </p>
          </div>
        </div>
      );
    }
    return (
      <div
        ref={ref}
        data-density="hard"
        style={{ containerType: "size" }}
        className={`fb-page relative ${
          isNight
            ? "bg-candlelight text-dark-on-surface border-dark-outline-variant"
            : isPastel
            ? "bg-light-primary-container text-light-primary"
            : "bg-light-surface-container-low text-light-primary"
        }`}
      >
        <div className="fb-back-inner justify-between p-[10%]">
          <div
            className={`w-full flex justify-between opacity-70 ${
              isNight ? "text-dark-tertiary" : "text-sage"
            }`}
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isNight ? "dark_mode" : isPastel ? "local_florist" : "eco"}
            </span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              {isNight ? "dark_mode" : isPastel ? "local_florist" : "eco"}
            </span>
          </div>

          <div className="my-auto flex flex-col items-center gap-[2.5cqh] w-full">
            <div
              className="fb-back-phrase"
              style={{ fontSize: backPhraseFontSize }}
              data-testid="back-cover-phrase"
            >
              {displayBackText}
            </div>
            <div
              className={`w-14 h-px ${
                isNight ? "bg-dark-outline-variant" : "bg-light-outline-variant"
              }`}
            />
            <p className="font-handwriting text-[2.8cqh] opacity-75">
              {title || "Flipbook Diary"}
            </p>
          </div>

          <span className="font-label text-label-sm opacity-70 tabular-nums">
            {pageNumber || ""}
          </span>
        </div>
      </div>
    );
  }

  if (usesCoverImage) {
    return (
      <div ref={ref} className="fb-page handmade" data-density="hard">
        <img src="/assets/cover.jpg" alt="" className="page-bg-img" />
        <div className="fb-cover-spine" aria-hidden="true" />
        <div
          className="f cover-title"
          style={{ fontSize: computeTitleFontSize(formattedTitle, effectiveCoverSize) }}
          data-testid="cover-title"
        >
          {formattedTitle}
        </div>
        <div
          className="f by"
          style={{ fontSize: computeCoverFontSize(author, effectiveCoverSize) }}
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
        style={{ color: templateDef.ink_color || "#4A3626", containerType: "size" }}
      >
        <img src={resolveBackendUrl(templateDef.cover_image)} alt="" className="page-bg-img" />
        {titleField?.enabled && (
          <h2
            className="absolute z-[2] font-display text-center leading-tight px-2 whitespace-pre-line"
            style={{
              left: `${titleField.x ?? 14}%`,
              top: `${titleField.y ?? 34}%`,
              width: `${titleField.w ?? 72}%`,
              fontSize: computeTitleFontSize(formatBalancedCoverTitle(title || "My Diary"), effectiveCoverSize),
            }}
          >
            {formatBalancedCoverTitle(title || "My Diary")}
          </h2>
        )}
        {authorField?.enabled && (
          <p
            className="absolute z-[2] font-handwriting text-center px-2"
            style={{
              left: `${authorField.x ?? 20}%`,
              top: `${authorField.y ?? 72}%`,
              width: `${authorField.w ?? 60}%`,
              fontSize: `${(3.6 * coverScale).toFixed(2)}cqh`,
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
      style={{ containerType: "size" }}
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
        <h2
          className="font-display leading-tight whitespace-pre-line"
          style={{
            fontSize: computeTitleFontSize(
              formatBalancedCoverTitle(title || "My Diary"),
              effectiveCoverSize
            ),
          }}
        >
          {formatBalancedCoverTitle(title || "My Diary")}
        </h2>
        <div
          className={`w-14 h-px ${
            isNight ? "bg-dark-outline-variant" : "bg-light-outline-variant"
          }`}
        />
        <p
          className={`font-handwriting font-semibold ${
            isNight ? "text-dark-on-surface" : "text-light-primary"
          }`}
          style={{ fontSize: computeCoverFontSize(author, effectiveCoverSize) }}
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
