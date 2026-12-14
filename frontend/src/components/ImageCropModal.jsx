/*
 * Purpose: Interactive HTML5 Canvas image crop modal with drag/resize crop box and aspect presets before attaching photos.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-14
 */

import React, { useEffect, useRef, useState } from "react";

const ASPECT_OPTIONS = [
  { key: "free", label: "Free", ratio: null },
  { key: "1:1", label: "1:1", ratio: 1 },
  { key: "4:3", label: "4:3", ratio: 4 / 3 },
  { key: "3:4", label: "3:4", ratio: 3 / 4 },
];

export default function ImageCropModal({
  file,
  queueLabel = "",
  submitting = false,
  onCancel,
  onAddOriginal,
  onCropAndAdd,
}) {
  const [imageUrl, setImageUrl] = useState("");
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [aspectKey, setAspectKey] = useState("free");
  const [crop, setCrop] = useState({ x: 10, y: 10, w: 80, h: 80 }); // percentages 0..100

  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setCrop({ x: 10, y: 10, w: 80, h: 80 });
    setAspectKey("free");
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const applyAspect = (key) => {
    setAspectKey(key);
    const opt = ASPECT_OPTIONS.find((a) => a.key === key);
    if (!opt?.ratio || !naturalSize.w || !naturalSize.h) return;

    const imgRatio = naturalSize.w / naturalSize.h;
    const targetPctRatio = opt.ratio / imgRatio; // (wPct / hPct)
    let w = 78;
    let h = w / targetPctRatio;
    if (h > 84) {
      h = 84;
      w = h * targetPctRatio;
    }
    w = Math.max(20, Math.min(96, w));
    h = Math.max(20, Math.min(96, h));
    setCrop({
      x: (100 - w) / 2,
      y: (100 - h) / 2,
      w,
      h,
    });
  };

  const startDrag = (mode, e) => {
    e.preventDefault();
    e.stopPropagation();
    const box = stageRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return;
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      stageW: box.width,
      stageH: box.height,
      orig: { ...crop },
    };
  };

  useEffect(() => {
    const onMove = (e) => {
      const d = dragRef.current;
      if (!d) return;
      const dxPct = ((e.clientX - d.startX) / d.stageW) * 100;
      const dyPct = ((e.clientY - d.startY) / d.stageH) * 100;
      const minSize = 14;
      let { x, y, w, h } = d.orig;

      if (d.mode === "move") {
        x = Math.max(0, Math.min(100 - w, x + dxPct));
        y = Math.max(0, Math.min(100 - h, y + dyPct));
      } else {
        if (d.mode.includes("w")) {
          const maxShift = w - minSize;
          const shift = Math.max(-x, Math.min(maxShift, dxPct));
          x += shift;
          w -= shift;
        }
        if (d.mode.includes("e")) {
          w = Math.max(minSize, Math.min(100 - x, w + dxPct));
        }
        if (d.mode.includes("n")) {
          const maxShift = h - minSize;
          const shift = Math.max(-y, Math.min(maxShift, dyPct));
          y += shift;
          h -= shift;
        }
        if (d.mode.includes("s")) {
          h = Math.max(minSize, Math.min(100 - y, h + dyPct));
        }
      }
      setCrop({ x, y, w, h });
    };

    const onUp = () => {
      dragRef.current = null;
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, []);

  const handleConfirmCrop = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize.w || !naturalSize.h) {
      onAddOriginal?.(file);
      return;
    }

    const sx = Math.round((crop.x / 100) * naturalSize.w);
    const sy = Math.round((crop.y / 100) * naturalSize.h);
    const sw = Math.max(16, Math.round((crop.w / 100) * naturalSize.w));
    const sh = Math.max(16, Math.round((crop.h / 100) * naturalSize.h));

    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const outW = Math.max(1, Math.round(sw * scale));
    const outH = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      onAddOriginal?.(file);
      return;
    }

    ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, outW, outH);
    const blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.92)
    );
    if (!blob) {
      onAddOriginal?.(file);
      return;
    }

    const baseName = (file.name || "photo").replace(/\.[^.]+$/, "");
    const croppedFile = new File([blob], `${baseName}_cropped.jpg`, {
      type: "image/jpeg",
    });
    onCropAndAdd?.(croppedFile);
  };

  if (!file) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crop photo"
    >
      <div className="w-full max-w-xl bg-light-surface-container-low border border-light-outline-variant rounded-lg p-5 shadow-2xl flex flex-col gap-4 max-h-[92vh]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-title text-title-lg text-light-on-surface">
              Crop photo {queueLabel}
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Drag the box or corners to frame the area you want to keep.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Cancel crop"
            className="w-8 h-8 rounded-full hover:bg-light-surface-container inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        {/* Aspect Presets */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Ratio:
            </span>
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => applyAspect(opt.key)}
                className={`px-2.5 py-1 rounded font-label text-label-sm border ${
                  aspectKey === opt.key
                    ? "bg-light-primary text-light-on-primary border-light-primary"
                    : "bg-light-surface-container text-light-on-surface border-light-outline-variant"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setAspectKey("free");
              setCrop({ x: 0, y: 0, w: 100, h: 100 });
            }}
            className="font-label text-label-sm text-light-primary hover:underline"
          >
            Full image
          </button>
        </div>

        {/* Crop Canvas Area */}
        <div className="flex items-center justify-center bg-[#1c1612] rounded-md p-3 overflow-hidden min-h-[220px]">
          <div
            ref={stageRef}
            className="relative inline-block select-none touch-none max-w-full"
          >
            {imageUrl && (
              <img
                ref={imgRef}
                src={imageUrl}
                alt="Selected for crop"
                onLoad={(e) => {
                  setNaturalSize({
                    w: e.currentTarget.naturalWidth || 800,
                    h: e.currentTarget.naturalHeight || 600,
                  });
                }}
                className="block max-h-[50vh] max-w-full w-auto h-auto object-contain pointer-events-none"
              />
            )}

            {/* Shaded Masks Outside Crop Box */}
            <div
              className="absolute inset-x-0 top-0 bg-black/50 pointer-events-none"
              style={{ height: `${crop.y}%` }}
            />
            <div
              className="absolute inset-x-0 bottom-0 bg-black/50 pointer-events-none"
              style={{ height: `${Math.max(0, 100 - crop.y - crop.h)}%` }}
            />
            <div
              className="absolute left-0 bg-black/50 pointer-events-none"
              style={{ top: `${crop.y}%`, height: `${crop.h}%`, width: `${crop.x}%` }}
            />
            <div
              className="absolute right-0 bg-black/50 pointer-events-none"
              style={{
                top: `${crop.y}%`,
                height: `${crop.h}%`,
                width: `${Math.max(0, 100 - crop.x - crop.w)}%`,
              }}
            />

            {/* Interactive Crop Selection Box */}
            <div
              data-testid="crop-box"
              onPointerDown={(e) => startDrag("move", e)}
              className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)] cursor-move"
              style={{
                left: `${crop.x}%`,
                top: `${crop.y}%`,
                width: `${crop.w}%`,
                height: `${crop.h}%`,
              }}
            >
              {/* Rule of thirds guides */}
              <div className="absolute inset-x-0 top-1/3 h-px bg-white/35 pointer-events-none" />
              <div className="absolute inset-x-0 top-2/3 h-px bg-white/35 pointer-events-none" />
              <div className="absolute inset-y-0 left-1/3 w-px bg-white/35 pointer-events-none" />
              <div className="absolute inset-y-0 left-2/3 w-px bg-white/35 pointer-events-none" />

              {/* Four Corner Handles */}
              <button
                type="button"
                aria-label="Resize top left"
                onPointerDown={(e) => startDrag("nw", e)}
                className="absolute -left-2 -top-2 w-4 h-4 rounded-full bg-white border-2 border-light-primary cursor-nwse-resize"
              />
              <button
                type="button"
                aria-label="Resize top right"
                onPointerDown={(e) => startDrag("ne", e)}
                className="absolute -right-2 -top-2 w-4 h-4 rounded-full bg-white border-2 border-light-primary cursor-nesw-resize"
              />
              <button
                type="button"
                aria-label="Resize bottom left"
                onPointerDown={(e) => startDrag("sw", e)}
                className="absolute -left-2 -bottom-2 w-4 h-4 rounded-full bg-white border-2 border-light-primary cursor-nesw-resize"
              />
              <button
                type="button"
                aria-label="Resize bottom right"
                onPointerDown={(e) => startDrag("se", e)}
                className="absolute -right-2 -bottom-2 w-4 h-4 rounded-full bg-white border-2 border-light-primary cursor-nwse-resize"
              />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-light-outline-variant">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="px-4 py-2 rounded-md border border-light-outline-variant font-label text-label-lg text-light-on-surface hover:bg-light-surface-container"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onAddOriginal?.(file)}
            disabled={submitting}
            className="px-4 py-2 rounded-md border border-light-primary text-light-primary font-label text-label-lg hover:bg-light-primary-container"
          >
            Add original
          </button>
          <button
            type="button"
            onClick={handleConfirmCrop}
            disabled={submitting}
            className="px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "Adding…" : "Crop & add"}
          </button>
        </div>
      </div>
    </div>
  );
}
