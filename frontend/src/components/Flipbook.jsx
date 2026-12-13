/*
 * Purpose: Interactive StPageFlip (react-pageflip) viewer with dynamic viewport fitting, centered cover, 1/2-page portrait mode, keyboard arrows, and page jumps.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import HTMLFlipBook from "react-pageflip";
import CoverPage from "./CoverPage";
import DiaryPage from "./DiaryPage";
import ImagePage from "./ImagePage";
import TextPage from "./TextPage";
import { paginateText } from "../utils/paginate";
import { BODY_SCALE_MAP } from "../utils/theme";

const FONT_FAMILIES = {
  Caveat: "'Caveat', cursive",
  "Patrick Hand": "'Patrick Hand', cursive",
  Kalam: "'Kalam', cursive",
};

export function buildFlipbookLayout(pages, template, measureEl) {
  const isHandmade = template === "theme:handmade";
  const items = [];

  for (const p of pages) {
    if (p.type === "image") {
      items.push({ kind: "image", key: p.id, page: p });
    } else if (p.type === "text") {
      items.push({ kind: "text", key: p.id, page: p });
    } else {
      const chunks =
        isHandmade || template === "theme:cream" || template?.startsWith("custom:")
          ? paginateText(p.text, measureEl, isHandmade ? 700 : 480)
          : [p.text];
      chunks.forEach((chunk, idx) => {
        items.push({
          kind: "diary",
          key: `${p.id}-${idx}`,
          page: p,
          text: chunk,
          isContinuation: idx > 0,
          chunkIndex: idx,
        });
      });
    }
  }

  let blankAdded = false;
  if (items.length % 2 === 1) {
    items.push({ kind: "blank", key: `blank-filler-${items.length}` });
    blankAdded = true;
  }

  return { items, blankAdded };
}

export default function Flipbook({
  book,
  pages,
  templateDef = null,
  targetFlipRequest,
  readOnly = false,
  onDeletePage,
  onFlipIndexChange,
  onLayoutChange,
}) {
  const stageRef = useRef(null);
  const flipRef = useRef(null);
  const measureBodyRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(0);
  const [jumpValue, setJumpValue] = useState("1");
  const [fontsReady, setFontsReady] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [userSinglePage, setUserSinglePage] = useState(null); // null => auto by width
  const [stageSize, setStageSize] = useState({ width: 760, height: 540 });

  const fontName = book?.font || "Caveat";
  const fontSize = book?.font_size || "normal";
  const bodyScale = BODY_SCALE_MAP[fontSize] || 1;
  const backText = book?.back_text || "The End";
  const coverFontSize = book?.cover_font_size || book?.back_font_size || "large";
  const template = book?.template || "theme:cream";

  // Measure available container so book ALWAYS fits laptop & phone screens cleanly
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = el.clientWidth || window.innerWidth;
      const h = el.clientHeight || Math.max(360, window.innerHeight - 160);
      setStageSize({ width: w, height: h });
    };

    updateSize();
    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(updateSize);
      observer.observe(el);
    }
    window.addEventListener("resize", updateSize);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateSize);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (document.fonts && typeof document.fonts.load === "function") {
      Promise.all([
        document.fonts.load("600 20px Caveat"),
        document.fonts.load("400 20px Satisfy"),
        document.fonts.load("400 20px Nunito"),
        document.fonts.load("400 20px 'Patrick Hand'"),
        document.fonts.load("400 20px Kalam"),
      ])
        .catch(() => {})
        .finally(() => {
          if (active) setFontsReady((n) => n + 1);
        });
    }
    return () => {
      active = false;
    };
  }, [fontName]);

  const { items: renderedInner, blankAdded } = useMemo(
    () => buildFlipbookLayout(pages, template, measureBodyRef.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pages, template, fontName, fontSize, fontsReady]
  );

  const innerCount = renderedInner.length;
  const totalPages = innerCount + 2;

  useEffect(() => {
    onLayoutChange?.(renderedInner, blankAdded);
  }, [renderedInner, blankAdded, onLayoutChange]);

  const isNarrow = stageSize.width < 660;
  const singlePageMode = userSinglePage !== null ? userSinglePage : isNarrow;

  // Compute exact 3:4 page size fitting within the stage height & width
  const controlsReserve = 86;
  const availH = Math.max(240, stageSize.height - controlsReserve);
  const availW = Math.max(240, stageSize.width - 20);

  let pageHeight = Math.min(580, availH);
  let pageWidth = Math.round(pageHeight * 0.75);
  const maxAllowedW = singlePageMode ? availW : Math.floor((availW - 12) / 2);
  if (pageWidth > maxAllowedW) {
    pageWidth = Math.max(210, maxAllowedW);
    pageHeight = Math.round(pageWidth / 0.75);
  }

  // Jump cleanly via turnToPage when user clicks an entry or submits jump form
  useEffect(() => {
    if (!targetFlipRequest) return;
    const idx = targetFlipRequest.index;
    if (typeof idx !== "number" || idx < 0 || idx >= totalPages) return;

    const timer = setTimeout(() => {
      const api = flipRef.current?.pageFlip?.();
      if (!api) return;
      if (typeof api.turnToPage === "function") {
        api.turnToPage(idx);
      } else if (typeof api.flip === "function") {
        api.flip(idx);
      }
      setCurrentPage(idx);
      setJumpValue(String(idx + 1));
    }, 30);
    return () => clearTimeout(timer);
  }, [targetFlipRequest, totalPages]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const api = flipRef.current?.pageFlip?.();
      if (!api) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        api.flipPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        api.flipNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!book) {
    return (
      <div className="p-8 text-center text-light-on-surface-variant font-body text-body-lg">
        Create a book to start reading your Flipbook Diary.
      </div>
    );
  }

  const handleJump = (e) => {
    e.preventDefault();
    const num = Number.parseInt(jumpValue, 10);
    if (Number.isNaN(num)) return;
    const clamped = Math.max(1, Math.min(totalPages, num));
    const idx = clamped - 1;
    setJumpValue(String(clamped));
    const api = flipRef.current?.pageFlip?.();
    if (api) {
      if (typeof api.turnToPage === "function") {
        api.turnToPage(idx);
      } else if (typeof api.flip === "function") {
        api.flip(idx);
      }
      setCurrentPage(idx);
    }
  };

  // Center front/back cover in 2-page mode cleanly alongside zoom scale
  const isClosedFront = currentPage === 0;
  const isClosedBack = currentPage >= totalPages - 1;
  let shiftPct = "0%";
  if (!singlePageMode) {
    if (isClosedFront) shiftPct = "-25%";
    else if (isClosedBack) shiftPct = "25%";
  }

  let decorClass = "fb-3d-decor fb-3d-decor--open";
  let decorStyle = { left: "0%", width: "100%" };
  if (singlePageMode) {
    decorClass = "fb-3d-decor fb-3d-decor--single";
    decorStyle = { left: "0%", width: "100%" };
  } else if (isClosedFront) {
    decorClass = "fb-3d-decor fb-3d-decor--front";
    decorStyle = { left: "50%", width: "50%" };
  } else if (isClosedBack) {
    decorClass = "fb-3d-decor fb-3d-decor--back";
    decorStyle = { left: "0%", width: "50%" };
  }

  const bookRenderKey = `${book.id}-${template}-${fontName}-${fontSize}-${backText}-${coverFontSize}-${singlePageMode}-${pageWidth}x${pageHeight}-${innerCount}-${pages
    .map((p) => `${p.id}:${p.date}:${p.day}:${p.text?.length}:${p.mood}:${p.weather}:${p.photo_url}`)
    .join("|")}`;

  return (
    <div ref={stageRef} className="w-full h-full flex flex-col items-center justify-start pt-1 sm:pt-2 gap-2.5 min-h-[360px]">
      <div
        id="measure"
        className="fb-page handmade measure-box"
        style={{ "--body-scale": bodyScale }}
        aria-hidden="true"
      >
        <div
          ref={measureBodyRef}
          className="f body"
          style={{ fontFamily: FONT_FAMILIES[fontName] || FONT_FAMILIES.Caveat }}
        />
      </div>

      <div
        id="book"
        className="w-full flex justify-center items-center py-2"
      >
        <div
          className="fb-3d-shell transition-transform duration-200 origin-center"
          style={{
            width: singlePageMode ? `${pageWidth}px` : `${pageWidth * 2}px`,
            height: `${pageHeight}px`,
            transform: `translateX(${shiftPct}) scale(${zoom / 100})`,
          }}
        >
          <div className={decorClass} style={decorStyle} aria-hidden="true">
            {(isClosedFront || singlePageMode) && <div className="fb-3d-ribbon" />}
          </div>
          <HTMLFlipBook
            key={bookRenderKey}
            ref={flipRef}
            width={pageWidth}
            height={pageHeight}
            size="fixed"
            minWidth={pageWidth}
            maxWidth={pageWidth}
            minHeight={pageHeight}
            maxHeight={pageHeight}
            autoSize={false}
            showCover={true}
            usePortrait={singlePageMode}
            maxShadowOpacity={0.5}
            mobileScrollSupport={false}
            onFlip={(e) => {
              const idx = typeof e?.data === "number" ? e.data : 0;
              setCurrentPage(idx);
              setJumpValue(String(idx + 1));
              onFlipIndexChange?.(idx, renderedInner);
            }}
          >
            <CoverPage
              key="cover-front"
              title={book.title}
              author={book.author}
              template={template}
              templateDef={templateDef}
              coverFontSize={coverFontSize}
            />
            {renderedInner.map((item, idx) => {
              const pageNumber = idx + 2;
              if (item.kind === "image") {
                return (
                  <ImagePage
                    key={item.key}
                    page={item.page}
                    pageNumber={pageNumber}
                    readOnly={readOnly}
                    onDelete={onDeletePage}
                  />
                );
              }
              if (item.kind === "text") {
                return (
                  <TextPage
                    key={item.key}
                    page={item.page}
                    template={template}
                    pageNumber={pageNumber}
                    readOnly={readOnly}
                    onDelete={onDeletePage}
                  />
                );
              }
              if (item.kind === "blank") {
                return (
                  <DiaryPage
                    key={item.key}
                    template={template}
                    templateDef={templateDef}
                    pageNumber={pageNumber}
                    isBlank={true}
                  />
                );
              }
              return (
                <DiaryPage
                  key={item.key}
                  page={item.page}
                  text={item.text}
                  bookGrateful={book.grateful}
                  template={template}
                  templateDef={templateDef}
                  fontName={fontName}
                  fontSize={fontSize}
                  pageNumber={pageNumber}
                  isContinuation={item.isContinuation}
                  readOnly={readOnly}
                  onDelete={onDeletePage}
                />
              );
            })}
            <CoverPage
              key="cover-back"
              title={book.title}
              template={template}
              templateDef={templateDef}
              isBack={true}
              backText={backText}
              coverFontSize={coverFontSize}
              pageNumber={totalPages}
            />
          </HTMLFlipBook>
        </div>
      </div>

      {/* Flipbook Controls */}
      <div className="no-print flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 bg-light-surface-container-low border border-light-outline-variant rounded-md px-2.5 py-1 shadow-sm">
          <button
            type="button"
            onClick={() => flipRef.current?.pageFlip?.()?.flipPrev()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-light-on-surface hover:bg-light-surface-container font-label text-label-sm"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              chevron_left
            </span>
            <span>Prev</span>
          </button>

          <span
            className="font-label text-label-sm sm:text-label-lg text-light-on-surface px-1.5 tabular-nums"
            data-testid="page-indicator"
          >
            page {Math.min(currentPage + 1, totalPages)} of {totalPages}
          </span>

          <button
            type="button"
            onClick={() => flipRef.current?.pageFlip?.()?.flipNext()}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-light-primary hover:bg-light-surface-container font-label text-label-sm"
          >
            <span>Next</span>
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </div>

        <form
          onSubmit={handleJump}
          className="flex items-center gap-1.5 bg-light-surface-container-low border border-light-outline-variant rounded-md px-2 py-1 shadow-sm"
        >
          <input
            type="number"
            min={1}
            max={totalPages}
            value={jumpValue}
            onChange={(e) => setJumpValue(e.target.value)}
            aria-label="Jump to page"
            className="w-12 px-1.5 py-0.5 text-center rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface"
          />
          <button
            type="submit"
            className="px-2 py-0.5 rounded bg-light-surface-container hover:bg-light-surface-container-high font-label text-label-sm text-light-on-surface"
          >
            Go
          </button>
        </form>

        <div className="flex items-center gap-1 bg-light-surface-container-low border border-light-outline-variant rounded-md px-2 py-1 shadow-sm">
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(80, z - 5))}
            className="p-0.5 rounded hover:bg-light-surface-container text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-title-md">remove</span>
          </button>
          <span className="font-label text-label-sm text-light-on-surface px-1 tabular-nums">
            {zoom}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(115, z + 5))}
            className="p-0.5 rounded hover:bg-light-surface-container text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-title-md">add</span>
          </button>
          <span className="text-light-outline-variant mx-1">|</span>
          <button
            type="button"
            onClick={() => setUserSinglePage(!singlePageMode)}
            className="px-2 py-0.5 rounded bg-light-primary-container text-light-on-primary-container font-label text-label-sm"
          >
            {singlePageMode ? "1-page" : "2-page"}
          </button>
        </div>
      </div>

      <div
        className="no-print font-label text-label-sm text-light-on-surface-variant tabular-nums"
        data-testid="count-summary"
      >
        {totalPages} pages total ({innerCount} inner + cover + back
        {blankAdded ? " • 1 blank added" : ""})
      </div>
    </div>
  );
}
