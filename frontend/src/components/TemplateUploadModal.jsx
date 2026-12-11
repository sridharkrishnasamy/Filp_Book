/*
 * Purpose: Modal for uploading a custom template image, decoding clean fillable regions via backend Python analyzer, naming it, and toggling fields.
 * Current Status: Complete and integrated with NewBookPage and EditorPage.
 * Updated: 2026-12-11
 */

import React, { useEffect, useRef, useState } from "react";
import { decodeTemplatePreview, uploadCustomTemplate } from "../api/client";

export default function TemplateUploadModal({ isOpen, onClose, onSaved }) {
  const fileRef = useRef(null);
  const pageFileRef = useRef(null);

  const [name, setName] = useState("");
  const [kind, setKind] = useState("both");
  const [coverFile, setCoverFile] = useState(null);
  const [pageFile, setPageFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [decoded, setDecoded] = useState(null);
  const [fields, setFields] = useState(null);
  const [decoding, setDecoding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const runDecode = async (file, nextKind) => {
    if (!file) return;
    setDecoding(true);
    setError("");
    try {
      const res = await decodeTemplatePreview(file, nextKind);
      setDecoded(res);
      setFields(res.fields);
    } catch (err) {
      setError(err.message);
    } finally {
      setDecoding(false);
    }
  };

  const handleFilePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCoverFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    if (!name.trim()) {
      const base = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      setName(base.slice(0, 40));
    }
    await runDecode(file, kind);
  };

  const handleKindChange = async (nextKind) => {
    setKind(nextKind);
    if (coverFile) {
      await runDecode(coverFile, nextKind);
    }
  };

  const toggleField = (key) => {
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], enabled: !prev[key]?.enabled },
    }));
  };

  const updateFieldCoord = (key, prop, value) => {
    setFields((prev) => ({
      ...prev,
      [key]: { ...prev[key], [prop]: Number(value) },
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!coverFile) {
      setError("Please select a template image first.");
      return;
    }
    if (!name.trim()) {
      setError("Please enter a name for this template.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await uploadCustomTemplate({
        file: coverFile,
        name: name.trim(),
        kind,
        fields,
        pageFile,
      });
      onSaved?.(res);
      setCoverFile(null);
      setPageFile(null);
      setDecoded(null);
      setFields(null);
      setName("");
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Upload and decode custom template"
    >
      <form
        onSubmit={handleSave}
        className="w-full max-w-3xl bg-light-surface-container-low border border-light-outline-variant rounded p-5 sm:p-6 shadow-xl flex flex-col gap-5 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between pb-3 border-b border-light-outline-variant">
          <div>
            <h2 className="font-headline text-headline-md text-light-primary">
              Add custom template
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Upload your artwork, decode clean blank zones automatically, name it, and choose which fields appear.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close template modal"
            className="w-9 h-9 rounded-full hover:bg-light-surface-container inline-flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        {error && (
          <div className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-2.5 text-body-md">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Controls */}
          <div className="md:col-span-7 flex flex-col gap-4">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-lg text-light-on-surface">
                Template name *
              </span>
              <input
                type="text"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Botanical Beige"
                className="w-full px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
              />
            </label>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-label-lg text-light-on-surface">
                Use image for
              </span>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "both", label: "Cover & Pages" },
                  { key: "cover", label: "Cover only" },
                  { key: "page", label: "Diary page" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => handleKindChange(opt.key)}
                    className={
                      kind === opt.key
                        ? "px-3 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                        : "px-3 py-2 rounded-md bg-light-surface-container border border-light-outline-variant font-label text-label-sm text-light-on-surface"
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className="font-label text-label-lg text-light-on-surface">
                Template image
              </span>
              <input
                ref={fileRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.gif"
                onChange={handleFilePick}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="px-4 py-2.5 rounded-md border-2 border-dashed border-light-outline-variant bg-light-surface-container hover:border-light-primary font-label text-label-lg text-light-primary"
              >
                {coverFile ? `Selected: ${coverFile.name}` : "Choose template image"}
              </button>

              {kind === "both" && (
                <>
                  <input
                    ref={pageFileRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,.gif"
                    onChange={(e) => setPageFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => pageFileRef.current?.click()}
                    className="px-3 py-1.5 rounded-md border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface-variant hover:text-light-primary text-left"
                  >
                    {pageFile
                      ? `Separate inner page image: ${pageFile.name}`
                      : "+ Optional: choose a separate inner diary page image"}
                  </button>
                </>
              )}
            </div>

            {decoding && (
              <p className="font-body text-body-md text-light-on-surface-variant">
                Decoding blank zones &amp; paper tone…
              </p>
            )}

            {fields && (
              <div className="rounded-md bg-light-surface-container border border-light-outline-variant p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Decoded fillable fields
                  </span>
                  {decoded?.has_center_art && (
                    <span className="font-label text-label-sm text-light-tertiary">
                      Center art detected
                    </span>
                  )}
                </div>

                {(kind === "cover" || kind === "both") && (
                  <div className="flex flex-col gap-2 border-b border-light-outline-variant pb-2">
                    <label className="flex items-center justify-between gap-2 text-body-md">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(fields.title?.enabled)}
                          onChange={() => toggleField("title")}
                        />
                        <span>Show Book Title on cover</span>
                      </span>
                      {fields.title?.enabled && (
                        <input
                          type="range"
                          min={8}
                          max={78}
                          value={fields.title?.y ?? 36}
                          onChange={(e) => updateFieldCoord("title", "y", e.target.value)}
                          title="Title vertical position (%)"
                          className="w-24"
                        />
                      )}
                    </label>

                    <label className="flex items-center justify-between gap-2 text-body-md">
                      <span className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={Boolean(fields.author?.enabled)}
                          onChange={() => toggleField("author")}
                        />
                        <span>Show Author ("By:") on cover</span>
                      </span>
                      {fields.author?.enabled && (
                        <input
                          type="range"
                          min={10}
                          max={88}
                          value={fields.author?.y ?? 72}
                          onChange={(e) => updateFieldCoord("author", "y", e.target.value)}
                          title="Author vertical position (%)"
                          className="w-24"
                        />
                      )}
                    </label>
                  </div>
                )}

                {(kind === "page" || kind === "both") && (
                  <div className="flex flex-col gap-1.5 text-body-md">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(fields.date?.enabled)}
                        onChange={() => toggleField("date")}
                      />
                      <span>Show Date header</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(fields.body?.enabled)}
                        onChange={() => toggleField("body")}
                      />
                      <span>Show Entry text area</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={Boolean(fields.grateful?.enabled)}
                        onChange={() => toggleField("grateful")}
                      />
                      <span>Show Grateful for footer</span>
                    </label>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Decoded Preview */}
          <div className="md:col-span-5 flex flex-col items-center gap-2 bg-light-surface-container rounded p-4 border border-light-outline-variant">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Decoded field preview
            </span>
            <div
              className="w-52 h-[277px] rounded border border-light-outline-variant shadow-md bg-cover bg-center relative overflow-hidden"
              style={{
                backgroundImage: previewUrl ? `url('${previewUrl}')` : undefined,
                backgroundColor: decoded?.paper_hex || "#FBF7EC",
                color: decoded?.ink_color || "#4A3626",
              }}
            >
              {!previewUrl && (
                <div className="h-full flex items-center justify-center p-4 text-center font-body text-body-md opacity-70">
                  Upload an image to preview clean text placement
                </div>
              )}

              {previewUrl && fields && (kind === "cover" || kind === "both") && (
                <>
                  {fields.title?.enabled && (
                    <div
                      className="absolute text-center font-display text-title-lg px-2 border border-dashed border-gold/80 bg-white/35 rounded"
                      style={{
                        left: `${fields.title.x}%`,
                        top: `${fields.title.y}%`,
                        width: `${fields.title.w}%`,
                      }}
                    >
                      Book Title
                    </div>
                  )}
                  {fields.author?.enabled && (
                    <div
                      className="absolute text-center font-handwriting text-handwriting-md px-2 border border-dashed border-sage bg-white/35 rounded"
                      style={{
                        left: `${fields.author.x}%`,
                        top: `${fields.author.y}%`,
                        width: `${fields.author.w}%`,
                      }}
                    >
                      By: Your Name
                    </div>
                  )}
                </>
              )}

              {previewUrl && fields && kind === "page" && (
                <>
                  {fields.date?.enabled && (
                    <div
                      className="absolute font-handwriting text-body-md px-1 border border-dashed border-gold/80"
                      style={{
                        left: `${fields.date.x}%`,
                        top: `${fields.date.y}%`,
                        width: `${fields.date.w}%`,
                      }}
                    >
                      23/10/2025
                    </div>
                  )}
                  {fields.body?.enabled && (
                    <div
                      className="absolute font-handwriting text-body-md p-1 border border-dashed border-sage bg-white/25"
                      style={{
                        left: `${fields.body.x}%`,
                        top: `${fields.body.y}%`,
                        width: `${fields.body.w}%`,
                        height: `${fields.body.h}%`,
                      }}
                    >
                      Diary text sits inside this decoded safe box…
                    </div>
                  )}
                  {fields.grateful?.enabled && (
                    <div
                      className="absolute font-handwriting text-body-md px-1 border border-dashed border-gold/80"
                      style={{
                        left: `${fields.grateful.x}%`,
                        top: `${fields.grateful.y}%`,
                        width: `${fields.grateful.w}%`,
                      }}
                    >
                      Grateful for: …
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-light-primary font-label text-label-lg hover:bg-light-primary-container"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || decoding || !coverFile}
            className="px-6 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save template"}
          </button>
        </div>
      </form>
    </div>
  );
}
