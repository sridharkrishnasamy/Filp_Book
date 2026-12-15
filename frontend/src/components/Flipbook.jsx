/*
 * Purpose: Interactive StPageFlip (react-pageflip) viewer with dynamic viewport fitting, centered cover, 1/2-page portrait mode, keyboard arrows, and page jumps.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import HTMLFlipBook from "react-pageflip";
import CoverPage from "./CoverPage";
import DiaryPage, { ActivePageContext } from "./DiaryPage";
import ImagePage from "./ImagePage";
import PhotoLightboxModal from "./PhotoLightboxModal";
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

export function getCornerRadius(pageWidth) {
  return Math.min(34, Math.max(22, Math.round((pageWidth || 400) * 0.08)));
}

export function isBookCornerPoint(bookPos, rect, orientation = "landscape") {
  if (!bookPos || !rect) return false;
  const { width, height, pageWidth } = rect;
  if (!width || !height || !pageWidth) return false;

  const r = getCornerRadius(pageWidth);
  const minX = orientation === "portrait" ? pageWidth : 0;
  const maxX = width;
  const x = bookPos.x;
  const y = bookPos.y;

  if (x <= minX || x >= maxX || y <= 0 || y >= height) return false;

  const dxLeft = x - minX;
  const dxRight = maxX - x;
  const dyTop = y;
  const dyBottom = height - y;

  return (
    Math.hypot(dxLeft, dyTop) <= r ||
    Math.hypot(dxLeft, dyBottom) <= r ||
    Math.hypot(dxRight, dyTop) <= r ||
    Math.hypot(dxRight, dyBottom) <= r
  );
}

function patchTightCornerInteraction(api) {
  if (!api) return;
  const ctrl = typeof api.getFlipController === "function" ? api.getFlipController() : null;
  if (!ctrl || ctrl.__tightCornerPatched) return;
  ctrl.__tightCornerPatched = true;

  ctrl.isPointOnCorners = (globalPos) => {
    const render = typeof api.getRender === "function" ? api.getRender() : null;
    if (!render || typeof render.convertToBook !== "function") return false;
    const rect = render.getRect();
    const orientation =
      typeof render.getOrientation === "function" ? render.getOrientation() : "landscape";
    const bookPos = render.convertToBook(globalPos);
    return isBookCornerPoint(bookPos, rect, orientation);
  };

  const ui = typeof api.getUI === "function" ? api.getUI() : null;
  if (ui && typeof ui.getMousePos === "function" && typeof ui.getDistElement === "function") {
    const origGetMousePos = ui.getMousePos.bind(ui);
    ui.getMousePos = (clientX, clientY) => {
      const distEl = ui.getDistElement();
      if (!distEl || !distEl.offsetWidth) return origGetMousePos(clientX, clientY);
      const box = distEl.getBoundingClientRect();
      const scaleX = box.width > 0 ? box.width / distEl.offsetWidth : 1;
      const scaleY = box.height > 0 && distEl.offsetHeight ? box.height / distEl.offsetHeight : scaleX;
      return {
        x: (clientX - box.left) / (scaleX || 1),
        y: (clientY - box.top) / (scaleY || 1),
      };
    };
  }
}

export default function Flipbook({
  book,
  pages,
  templateDef = null,
  targetFlipRequest,
  activePageId = null,
  readOnly = false,
  onDeletePage,
  onSelectPage,
  onFlipIndexChange,
  onLayoutChange,
}) {
  const stageRef = useRef(null);
  const flipRef = useRef(null);
  const measureBodyRef = useRef(null);
  const lastTargetNonceRef = useRef(null);

  const [currentPage, setCurrentPage] = useState(0);
  const [jumpValue, setJumpValue] = useState("1");
  const [fontsReady, setFontsReady] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [moveMode, setMoveMode] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [lightbox, setLightbox] = useState({ images: [], index: 0 });
  const dragStartRef = useRef(null);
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
        document.fonts.load("500 20px Caveat"),
        document.fonts.load("700 20px Caveat"),
        document.fonts.load("400 20px Satisfy"),
        document.fonts.load("400 20px Nunito"),
        document.fonts.load("400 20px 'Patrick Hand'"),
        document.fonts.load("400 20px Kalam"),
        document.fonts.load("700 20px Kalam"),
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
  const totalPagesRef = useRef(totalPages);
  totalPagesRef.current = totalPages;

  useEffect(() => {
    onLayoutChange?.(renderedInner, blankAdded);
  }, [renderedInner, blankAdded, onLayoutChange]);

  useEffect(() => {
    setCurrentPage((prev) => {
      const clamped = Math.max(0, Math.min(totalPages - 1, prev));
      if (clamped !== prev) {
        setJumpValue(String(clamped + 1));
      }
      return clamped;
    });
  }, [totalPages]);

  const isNarrow = stageSize.width < 660;
  const singlePageMode = userSinglePage !== null ? userSinglePage : isNarrow;

  // Compute exact 3:4 page size fitting within the stage height & width
  const controlsReserve = 82;
  const availH = Math.max(240, stageSize.height - controlsReserve);
  const availW = Math.max(240, stageSize.width - 20);

  let pageHeight = Math.min(580, availH);
  let pageWidth = Math.round(pageHeight * 0.75);
  const maxAllowedW = singlePageMode ? availW : Math.floor((availW - 12) / 2);
  if (pageWidth > maxAllowedW) {
    pageWidth = Math.max(210, maxAllowedW);
    pageHeight = Math.round(pageWidth / 0.75);
  }

  // Jump cleanly via turnToPage only when a new targetFlipRequest nonce arrives
  useEffect(() => {
    if (!targetFlipRequest) return;
    if (
      targetFlipRequest.nonce !== undefined &&
      targetFlipRequest.nonce === lastTargetNonceRef.current
    ) {
      return;
    }
    const idx = targetFlipRequest.index;
    const maxPages = totalPagesRef.current;
    if (typeof idx !== "number" || idx < 0 || idx >= maxPages) return;
    lastTargetNonceRef.current = targetFlipRequest.nonce ?? null;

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
  }, [targetFlipRequest]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        setSpaceHeld(true);
        return;
      }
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
    const onKeyUp = (e) => {
      if (e.code === "Space") {
        setSpaceHeld(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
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
      onFlipIndexChange?.(idx, renderedInner);
    }
  };

  // Preserve current page (or incoming target page) across HTMLFlipBook remounts
  const hasNewTarget =
    targetFlipRequest &&
    typeof targetFlipRequest.index === "number" &&
    targetFlipRequest.nonce !== lastTargetNonceRef.current;
  const activeStartPage = Math.max(
    0,
    Math.min(totalPages - 1, hasNewTarget ? targetFlipRequest.index : currentPage)
  );

  // Center front/back cover in 2-page mode cleanly alongside zoom scale
  const isClosedFront = activeStartPage === 0;
  const isClosedBack = activeStartPage >= totalPages - 1;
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
    .map((p) => `${p.id}:${p.date}:${p.day}:${p.text?.length}:${p.mood}:${p.weather}:${p.photo_url}:${(p.photo_urls || []).join(",")}`)
    .join("|")}`;

  const canGrab = moveMode || spaceHeld;
  const hasViewTransform = zoom !== 100 || pan.x !== 0 || pan.y !== 0;

  const stopIfPanning = (e) => {
    if (e.target?.closest?.("button, a, input, [data-no-flip]")) {
      e.stopPropagation();
      return;
    }
    if (!canGrab && e.button !== 1) return;
    e.stopPropagation();
  };

  const handleBookPointerDownCapture = (e) => {
    if (e.target?.closest?.("button, a, input, [data-no-flip]")) {
      e.stopPropagation();
      return;
    }
    if (!canGrab && e.button !== 1) return;
    e.stopPropagation();
    e.preventDefault();
    dragStartRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore in synthetic jsdom environments without pointer capture
    }
  };

  const handleBookPointerMove = (e) => {
    const start = dragStartRef.current;
    if (!start) return;
    const scaleFactor = zoom / 100;
    const maxPanX = Math.max(180, Math.round(pageWidth * scaleFactor));
    const maxPanY = Math.max(180, Math.round(pageHeight * scaleFactor));
    const nextX = Math.max(-maxPanX, Math.min(maxPanX, start.origX + (e.clientX - start.startX)));
    const nextY = Math.max(-maxPanY, Math.min(maxPanY, start.origY + (e.clientY - start.startY)));
    setPan({ x: nextX, y: nextY });
  };

  const handleBookPointerUp = (e) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // Ignore in jsdom
    }
  };

  const handleResetView = () => {
    setZoom(100);
    setPan({ x: 0, y: 0 });
  };

  const handlePhotoClick = useCallback((imgs, index) => {
    setLightbox({ images: imgs, index });
  }, []);

  const onDeleteRef = useRef(onDeletePage);
  onDeleteRef.current = onDeletePage;
  const onSelectRef = useRef(onSelectPage);
  onSelectRef.current = onSelectPage;
  const onPhotoRef = useRef(handlePhotoClick);
  onPhotoRef.current = handlePhotoClick;
  const onFlipRef = useRef(onFlipIndexChange);
  onFlipRef.current = onFlipIndexChange;
  const renderedInnerRef = useRef(renderedInner);
  renderedInnerRef.current = renderedInner;

  const stableDeletePage = useCallback((pid) => onDeleteRef.current?.(pid), []);
  const stableSelectPage = useCallback((page) => onSelectRef.current?.(page), []);
  const stablePhotoClick = useCallback((imgs, idx) => onPhotoRef.current?.(imgs, idx), []);
  const handleFlipEvent = useCallback((e) => {
    const idx = typeof e?.data === "number" ? e.data : 0;
    setCurrentPage(idx);
    setJumpValue(String(idx + 1));
    onFlipRef.current?.(idx, renderedInnerRef.current);
  }, []);

  const flipChildren = useMemo(
    () => [
      <CoverPage
        key="cover-front"
        title={book.title}
        author={book.author}
        template={template}
        templateDef={templateDef}
        coverFontSize={coverFontSize}
      />,
      ...renderedInner.map((item, idx) => {
        const pageNumber = idx + 2;
        if (item.kind === "image") {
          return (
            <ImagePage
              key={item.key}
              page={item.page}
              pageNumber={pageNumber}
              readOnly={readOnly}
              onDelete={stableDeletePage}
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
              onDelete={stableDeletePage}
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
            onDelete={stableDeletePage}
            onSelect={stableSelectPage}
            onPhotoClick={stablePhotoClick}
          />
        );
      }),
      <CoverPage
        key="cover-back"
        title={book.title}
        template={template}
        templateDef={templateDef}
        isBack={true}
        backText={backText}
        coverFontSize={coverFontSize}
        pageNumber={totalPages}
      />,
    ],
    [
      book.title,
      book.author,
      book.grateful,
      template,
      templateDef,
      coverFontSize,
      renderedInner,
      readOnly,
      fontName,
      fontSize,
      backText,
      totalPages,
      stableDeletePage,
      stableSelectPage,
      stablePhotoClick,
    ]
  );

  // Ensure freshly mounted HTMLFlipBook restricts flip hits to tight 4-corner zones and honors activeStartPage
  const handleFlipInit = useCallback(() => {
    const api = flipRef.current?.pageFlip?.();
    if (api) patchTightCornerInteraction(api);
  }, []);

  const startPageRef = useRef(activeStartPage);
  startPageRef.current = activeStartPage;
  useEffect(() => {
    const apiImmediate = flipRef.current?.pageFlip?.();
    if (apiImmediate) patchTightCornerInteraction(apiImmediate);

    const timer = setTimeout(() => {
      const api = flipRef.current?.pageFlip?.();
      if (!api) return;
      patchTightCornerInteraction(api);
      if (typeof api.getCurrentPageIndex !== "function") return;
      if (startPageRef.current > 0 && api.getCurrentPageIndex() === 0) {
        api.turnToPage?.(startPageRef.current);
      }
    }, 35);
    return () => clearTimeout(timer);
  }, [bookRenderKey]);

  return (
    <div ref={stageRef} className="w-full h-full flex flex-col items-center justify-between pt-0.5 gap-1.5 min-h-[360px]">
      <div
        id="measure"
        className="fb-page handmade measure-box"
        aria-hidden="true"
      >
        <div
          ref={measureBodyRef}
          className={`f body fb-sz-${fontSize}`}
          style={{ fontFamily: FONT_FAMILIES[fontName] || FONT_FAMILIES.Caveat, "--body-scale": bodyScale }}
        />
      </div>

      <div
        id="book"
        data-testid="book-viewport"
        onMouseDownCapture={stopIfPanning}
        onTouchStartCapture={stopIfPanning}
        onPointerDownCapture={handleBookPointerDownCapture}
        onPointerMove={handleBookPointerMove}
        onPointerUp={handleBookPointerUp}
        onPointerCancel={handleBookPointerUp}
        onDoubleClick={() => {
          if (canGrab) setPan({ x: 0, y: 0 });
        }}
        className={`w-full flex-1 min-h-0 overflow-hidden relative flex justify-center items-center py-1 select-none ${
          isDragging ? "cursor-grabbing" : canGrab ? "cursor-grab" : ""
        }`}
      >
        <div
          className={`fb-3d-shell origin-center ${
            isDragging ? "" : "transition-transform duration-200"
          }`}
          style={{
            width: singlePageMode ? `${pageWidth}px` : `${pageWidth * 2}px`,
            height: `${pageHeight}px`,
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) translateX(${shiftPct}) scale(${zoom / 100})`,
          }}
        >
          <div className={decorClass} style={decorStyle} aria-hidden="true">
            {(isClosedFront || singlePageMode) && <div className="fb-3d-ribbon" />}
          </div>
          <ActivePageContext.Provider value={activePageId}>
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
            startPage={activeStartPage}
            autoSize={false}
            showCover={true}
            usePortrait={singlePageMode}
            maxShadowOpacity={0.5}
            disableFlipByClick={false}
            mobileScrollSupport={false}
            onInit={handleFlipInit}
            onFlip={handleFlipEvent}
          >
            {flipChildren}
          </HTMLFlipBook>
          </ActivePageContext.Provider>
        </div>
      </div>

      {/* Flipbook Controls */}
      <div className="no-print relative z-20 shrink-0 flex flex-wrap items-center justify-center gap-2 sm:gap-3 pt-1">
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
            page {Math.min(activeStartPage + 1, totalPages)} of {totalPages}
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
            onClick={() => setZoom((z) => Math.max(70, z - 10))}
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
            onClick={() => setZoom((z) => Math.min(180, z + 10))}
            className="p-0.5 rounded hover:bg-light-surface-container text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-title-md">add</span>
          </button>
          <span className="text-light-outline-variant mx-1">|</span>
          <button
            type="button"
            aria-pressed={moveMode}
            title="Grab & move the book (or hold Space while dragging)"
            onClick={() => setMoveMode((m) => !m)}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-label text-label-sm transition-colors ${
              moveMode
                ? "bg-light-primary text-light-on-primary"
                : "hover:bg-light-surface-container text-light-on-surface-variant"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              pan_tool
            </span>
            <span>Move</span>
          </button>
          {hasViewTransform && (
            <button
              type="button"
              onClick={handleResetView}
              title="Reset zoom & position"
              className="px-2 py-0.5 rounded hover:bg-light-surface-container font-label text-label-sm text-light-on-surface-variant"
            >
              Reset
            </button>
          )}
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
        className="no-print relative z-20 shrink-0 font-label text-label-sm text-light-on-surface-variant tabular-nums"
        data-testid="count-summary"
      >
        {totalPages} pages total ({innerCount} inner + cover + back
        {blankAdded ? " • 1 blank added" : ""})
      </div>

      <PhotoLightboxModal
        images={lightbox.images}
        activeIndex={lightbox.index}
        onIndexChange={(idx) => setLightbox((prev) => ({ ...prev, index: idx }))}
        onClose={() => setLightbox({ images: [], index: 0 })}
      />
    </div>
  );
}
