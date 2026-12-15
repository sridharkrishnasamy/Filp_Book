/*
 * Purpose: ForwardRef diary page component rendering date, weekday circle, mood/weather badges, ruled text, photo, grateful line, and decoded custom templates.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import React, { createContext, useContext } from "react";
import { renderFormattedText } from "../utils/richText";
import { BODY_SCALE_MAP, DAY_LETTERS, getPagePhotos, resolveBackendUrl } from "../utils/theme";

export const ActivePageContext = createContext(null);

export const DAYX = [72.4, 76.04, 79.62, 83.14, 86.39, 89.71, 93.1];
export const WEATHERX = { sunny: 79.17, cloudy: 83.79, rainy: 88.35, windy: 92.58 };
export const MOODX = { happy: 63.74, calm: 69.34, sad: 74.93, tired: 80.6 };
export const DAY_NAMES = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const FONT_FAMILIES = {
  Caveat: "'Caveat', cursive",
  "Patrick Hand": "'Patrick Hand', cursive",
  Kalam: "'Kalam', cursive",
};

const MOOD_ICONS = {
  happy: { icon: "sentiment_satisfied", label: "Happy" },
  calm: { icon: "sentiment_neutral", label: "Calm" },
  sad: { icon: "sentiment_dissatisfied", label: "Sad" },
  tired: { icon: "bedtime", label: "Tired" },
};

const WEATHER_ICONS = {
  sunny: { icon: "wb_sunny", label: "Sunny" },
  cloudy: { icon: "cloud", label: "Cloudy" },
  rainy: { icon: "rainy", label: "Rainy" },
  windy: { icon: "air", label: "Windy" },
};

const stopPageFlipEvent = (e) => {
  e.stopPropagation();
};

const DiaryPage = React.forwardRef(function DiaryPage(
  {
    page,
    text,
    bookGrateful,
    template = "theme:cream",
    templateDef = null,
    fontName = "Caveat",
    fontSize = "normal",
    isContinuation = false,
    isBlank = false,
    isSelected = false,
    pageNumber,
    readOnly = false,
    onDelete,
    onSelect,
    onPhotoClick,
  },
  ref
) {
  const contextActivePageId = useContext(ActivePageContext);
  const effectiveSelected =
    isSelected || (Boolean(page?.id) && contextActivePageId === page.id);
  const fontFamily = FONT_FAMILIES[fontName] || FONT_FAMILIES.Caveat;
  const normalizedFontSize = BODY_SCALE_MAP[fontSize] ? fontSize : "normal";
  const bodyScale = BODY_SCALE_MAP[normalizedFontSize] || 1;
  const gratefulText = page?.grateful ?? bookGrateful ?? "";
  const photos = getPagePhotos(page);
  const usesDiaryImage = template === "theme:cream" || template === "theme:handmade";
  const [kind, val] = (template || "theme:cream").split(":");
  const themeClass =
    kind === "theme" && !usesDiaryImage ? `t-${val}` : "";
  const bgImageStyle =
    kind === "img"
      ? { backgroundImage: `url('${resolveBackendUrl(`/templates/${encodeURIComponent(val)}`)}')` }
      : undefined;

  const renderEditBadge = () => {
    if (readOnly || isContinuation || !onSelect || !page?.id) return null;
    if (effectiveSelected) {
      return (
        <span
          data-no-flip="true"
          className="no-print absolute top-1.5 left-2 z-[6] inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-primary text-light-on-primary font-label text-[10px] shadow-sm pointer-events-none"
          aria-label="Currently editing this page"
        >
          <span className="material-symbols-outlined text-[12px] pointer-events-none" aria-hidden="true">
            edit
          </span>
          <span className="pointer-events-none">Editing</span>
        </span>
      );
    }
    return (
      <button
        type="button"
        data-no-flip="true"
        aria-label={`Edit entry ${page.date || pageNumber || ""}`.trim()}
        title="Click to edit this page"
        onMouseDown={stopPageFlipEvent}
        onMouseUp={stopPageFlipEvent}
        onPointerDown={stopPageFlipEvent}
        onPointerUp={stopPageFlipEvent}
        onTouchStart={stopPageFlipEvent}
        onTouchEnd={stopPageFlipEvent}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(page);
        }}
        className="no-print absolute top-1.5 left-2 z-[6] inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-surface-container-low/95 border border-light-outline-variant text-light-primary hover:bg-light-primary hover:text-light-on-primary font-label text-[10px] shadow-sm transition-colors"
      >
        <span className="material-symbols-outlined text-[12px] pointer-events-none" aria-hidden="true">
          edit
        </span>
        <span className="pointer-events-none">Edit</span>
      </button>
    );
  };

  const renderDeleteButton = () => {
    if (readOnly || isContinuation || !onDelete || !page?.id) return null;
    return (
      <button
        type="button"
        data-no-flip="true"
        className="del-btn no-print"
        title="Delete entry"
        aria-label="Delete entry"
        onMouseDown={stopPageFlipEvent}
        onMouseUp={stopPageFlipEvent}
        onPointerDown={stopPageFlipEvent}
        onPointerUp={stopPageFlipEvent}
        onTouchStart={stopPageFlipEvent}
        onTouchEnd={stopPageFlipEvent}
        onClick={(e) => {
          e.stopPropagation();
          onDelete(page.id);
        }}
      >
        ×
      </button>
    );
  };

  if (isBlank) {
    if (usesDiaryImage) {
      return (
        <div ref={ref} className="fb-page handmade">
          <img src="/assets/diary.jpg" alt="" className="page-bg-img" />
        </div>
      );
    }
    if (templateDef?.page_image) {
      return (
        <div ref={ref} className="fb-page">
          <img src={resolveBackendUrl(templateDef.page_image)} alt="" className="page-bg-img" />
        </div>
      );
    }
    return (
      <div
        ref={ref}
        className={`fb-page p-6 flex flex-col justify-end items-end ${themeClass}`}
        style={bgImageStyle}
      >
        <span className="font-label text-label-sm opacity-50 tabular-nums">
          {pageNumber || ""}
        </span>
      </div>
    );
  }

  if (usesDiaryImage) {
    return (
      <div
        ref={ref}
        className="fb-page handmade"
      >
        <img src="/assets/diary.jpg" alt="" className="page-bg-img" />
        <div className="f date" style={{ fontFamily }}>
          {page.date}
        </div>
        {page.day !== null && page.day !== undefined && DAYX[page.day] !== undefined && (
          <div
            className="ring"
            style={{ left: `${DAYX[page.day]}%`, top: "5.37%" }}
            aria-label={DAY_NAMES[page.day]}
          />
        )}
        {page.weather && WEATHERX[page.weather] !== undefined && (
          <div
            className="icon-ring"
            style={{ left: `${WEATHERX[page.weather]}%`, top: "8.64%" }}
            aria-label={WEATHER_ICONS[page.weather]?.label || page.weather}
          />
        )}
        {page.mood && MOODX[page.mood] !== undefined && (
          <div
            className="icon-ring"
            style={{ left: `${MOODX[page.mood]}%`, top: "87.06%" }}
            aria-label={MOOD_ICONS[page.mood]?.label || page.mood}
          />
        )}
        {isContinuation && (
          <div className="f contd" style={{ fontFamily }}>
            contd.
          </div>
        )}
        <div
          className={`f body fb-sz-${normalizedFontSize}`}
          style={{ fontFamily, "--body-scale": bodyScale }}
        >
          {renderFormattedText(text)}
        </div>
        {!isContinuation && photos.length > 0 && (
          <div className="absolute right-[6%] bottom-[14.5%] z-[4] flex items-end gap-1.5">
            {photos.map((url, pIdx) => (
              <button
                key={`${url}-${pIdx}`}
                type="button"
                data-no-flip="true"
                aria-label={`Preview entry photo ${pIdx + 1}`}
                onMouseDown={stopPageFlipEvent}
                onMouseUp={stopPageFlipEvent}
                onPointerDown={stopPageFlipEvent}
                onPointerUp={stopPageFlipEvent}
                onTouchStart={stopPageFlipEvent}
                onTouchEnd={stopPageFlipEvent}
                onClick={(e) => {
                  e.stopPropagation();
                  onPhotoClick?.(photos, pIdx);
                }}
                className={`p-0.5 bg-white rounded border border-light-outline-variant shadow-sm hover:scale-105 transition-transform cursor-zoom-in ${
                  pIdx === 0 ? "rotate-2" : pIdx === 1 ? "-rotate-2" : "rotate-1"
                }`}
              >
                <img
                  src={resolveBackendUrl(url)}
                  alt={`Entry attachment ${pIdx + 1}`}
                  className={`pointer-events-none ${
                    photos.length === 1 ? "w-16 h-16" : "w-12 h-12"
                  } object-cover rounded-[2px]`}
                />
              </button>
            ))}
          </div>
        )}
        <div className="f grat" style={{ fontFamily }}>
          {gratefulText}
        </div>
        {renderEditBadge()}
        {renderDeleteButton()}
      </div>
    );
  }

  // Decoded custom template diary page: render only enabled fields in decoded safe coordinates
  if (templateDef?.page_image) {
    const f = templateDef.fields || {};
    const dateField = f.date || { enabled: true, x: 10, y: 6, w: 48 };
    const bodyField = f.body || { enabled: true, x: 10, y: 17, w: 80, h: 64 };
    const gratField = f.grateful || { enabled: true, x: 10, y: 86, w: 80 };

    return (
      <div
        ref={ref}
        className="fb-page relative"
        style={{
          backgroundImage: `url('${resolveBackendUrl(templateDef.page_image)}')`,
          backgroundSize: "100% 100%",
          color: templateDef.ink_color || "#4A3626",
        }}
      >
        {dateField.enabled !== false && (
          <div
            className="absolute flex items-center justify-between gap-2"
            style={{
              left: `${dateField.x ?? 10}%`,
              top: `${dateField.y ?? 6}%`,
              width: `${Math.max(76, dateField.w ?? 80)}%`,
            }}
          >
            <span className="text-handwriting-md" style={{ fontFamily }}>
              {page.date} {isContinuation ? "(contd.)" : ""}
            </span>
            <div className="flex items-center gap-0.5 font-label text-label-sm">
              {DAY_LETTERS.map((letter, idx) => {
                const active = page.day === idx;
                return (
                  <span
                    key={idx}
                    aria-label={active ? DAY_NAMES[idx] : undefined}
                    className={
                      active
                        ? "inline-flex items-center justify-center w-5 h-5 rounded-full border-2 border-gold font-bold"
                        : "inline-flex items-center justify-center w-3.5 h-5 opacity-65"
                    }
                  >
                    {letter}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {bodyField.enabled !== false && (
          <div
            className="absolute overflow-hidden whitespace-pre-wrap break-words leading-[24px]"
            style={{
              left: `${bodyField.x ?? 10}%`,
              top: `${bodyField.y ?? 17}%`,
              width: `${bodyField.w ?? 80}%`,
              height: `${bodyField.h ?? 64}%`,
              fontFamily,
              fontSize: `${Math.round(18 * bodyScale)}px`,
            }}
          >
            {renderFormattedText(text)}
          </div>
        )}

        {gratField.enabled !== false && gratefulText && (
          <div
            className="absolute truncate text-handwriting-md"
            style={{
              left: `${gratField.x ?? 10}%`,
              top: `${gratField.y ?? 86}%`,
              width: `${gratField.w ?? 80}%`,
              fontFamily,
            }}
          >
            Grateful for: {gratefulText}
          </div>
        )}

        {!isContinuation && photos.length > 0 && (
          <div className="absolute right-[6%] bottom-[14.5%] z-[4] flex items-end gap-1.5">
            {photos.map((url, pIdx) => (
              <button
                key={`${url}-${pIdx}`}
                type="button"
                data-no-flip="true"
                aria-label={`Preview entry photo ${pIdx + 1}`}
                onMouseDown={stopPageFlipEvent}
                onMouseUp={stopPageFlipEvent}
                onPointerDown={stopPageFlipEvent}
                onPointerUp={stopPageFlipEvent}
                onTouchStart={stopPageFlipEvent}
                onTouchEnd={stopPageFlipEvent}
                onClick={(e) => {
                  e.stopPropagation();
                  onPhotoClick?.(photos, pIdx);
                }}
                className="p-0.5 bg-white rounded border border-light-outline-variant shadow-sm hover:scale-105 transition-transform cursor-zoom-in"
              >
                <img
                  src={resolveBackendUrl(url)}
                  alt={`Entry attachment ${pIdx + 1}`}
                  className={`pointer-events-none ${
                    photos.length === 1 ? "w-14 h-14" : "w-11 h-11"
                  } object-cover rounded-[2px]`}
                />
              </button>
            ))}
          </div>
        )}

        {renderEditBadge()}
        {renderDeleteButton()}
      </div>
    );
  }

  const moodMeta = page?.mood ? MOOD_ICONS[page.mood] : null;
  const weatherMeta = page?.weather ? WEATHER_ICONS[page.weather] : null;
  const isNight = template === "theme:night";

  return (
    <div
      ref={ref}
      className={`fb-page p-4 sm:p-5 flex flex-col justify-between ${
        kind === "img" ? "" : themeClass || "bg-light-surface-container-lowest"
      }`}
      style={bgImageStyle}
    >
      {/* Top Date + Day Circle Strip */}
      <div
        className={`flex items-center justify-between gap-2 pb-1.5 border-b ${
          isNight ? "border-dark-outline-variant" : "border-light-outline-variant"
        }`}
      >
        <div className="flex items-baseline gap-1.5 min-w-0">
          <span className="font-label text-label-sm opacity-70 shrink-0">Date:</span>
          <span className="text-handwriting-md truncate" style={{ fontFamily }}>
            {page.date}
          </span>
          {isContinuation && (
            <span className="font-label text-label-sm italic opacity-70 shrink-0">
              (contd.)
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 font-label text-label-sm shrink-0">
          {DAY_LETTERS.map((letter, idx) => {
            const active = page.day === idx;
            return (
              <span
                key={idx}
                aria-label={active ? DAY_NAMES[idx] : undefined}
                className={
                  active
                    ? "inline-flex items-center justify-center w-5 h-5 rounded-full border-2 border-gold font-bold"
                    : "inline-flex items-center justify-center w-4 h-5 opacity-70"
                }
              >
                {letter}
              </span>
            );
          })}
        </div>
      </div>

      {/* Optional Mood & Weather Pill */}
      {(moodMeta || weatherMeta) && (
        <div className="flex items-center gap-2 pt-1">
          {moodMeta && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blush/40 text-light-on-surface font-label text-label-sm">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {moodMeta.icon}
              </span>
              {moodMeta.label}
            </span>
          )}
          {weatherMeta && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-tertiary-container text-light-on-surface font-label text-label-sm">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {weatherMeta.icon}
              </span>
              {weatherMeta.label}
            </span>
          )}
        </div>
      )}

      {/* Ruled Handwriting Area */}
      <div className="ruled-paper flex-1 py-1 my-1 overflow-hidden relative">
        <p
          className="leading-[28px] whitespace-pre-wrap break-words"
          style={{ fontFamily, fontSize: `${Math.round(19 * bodyScale)}px` }}
        >
          {renderFormattedText(text)}
        </p>

        {!isContinuation && photos.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {photos.map((url, pIdx) => (
              <button
                key={`${url}-${pIdx}`}
                type="button"
                data-no-flip="true"
                aria-label={`Preview entry photo ${pIdx + 1}`}
                onMouseDown={stopPageFlipEvent}
                onMouseUp={stopPageFlipEvent}
                onPointerDown={stopPageFlipEvent}
                onPointerUp={stopPageFlipEvent}
                onTouchStart={stopPageFlipEvent}
                onTouchEnd={stopPageFlipEvent}
                onClick={(e) => {
                  e.stopPropagation();
                  onPhotoClick?.(photos, pIdx);
                }}
                className="bg-white p-1 rounded-sm border border-light-outline-variant shadow-sm hover:scale-105 transition-transform cursor-zoom-in"
              >
                <img
                  src={resolveBackendUrl(url)}
                  alt={`Entry attachment ${pIdx + 1}`}
                  className="pointer-events-none max-h-20 w-auto object-cover rounded-sm"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Grateful Line + Page Badge */}
      <div
        className={`pt-1.5 border-t flex items-center justify-between gap-2 ${
          isNight ? "border-dark-outline-variant" : "border-light-outline-variant"
        }`}
      >
        <div className="flex items-baseline gap-1.5 min-w-0 truncate">
          <span className="font-label text-label-sm opacity-70 shrink-0">
            Grateful for:
          </span>
          <span
            className={`text-handwriting-md truncate ${
              isNight ? "text-dark-primary" : "text-light-primary"
            }`}
            style={{ fontFamily }}
          >
            {gratefulText}
          </span>
        </div>
        {pageNumber !== undefined && (
          <span className="font-label text-label-sm opacity-70 tabular-nums shrink-0">
            {pageNumber}
          </span>
        )}
      </div>

      {renderEditBadge()}
      {renderDeleteButton()}
    </div>
  );
});

export default DiaryPage;
