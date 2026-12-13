/*
 * Purpose: Book creation page with live cover preview, 110-char grateful counter, decoded custom template upload modal, and font choice.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-11
 */

import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createBook, getTemplatesCatalog } from "../api/client";
import CoverPage from "../components/CoverPage";
import {
  BACK_PHRASE_PRESETS,
  COVER_SCALE_MAP,
  FONT_SIZE_OPTIONS,
  findTemplateDef,
  formatBalancedCoverTitle,
  getTemplateLabel,
  getTemplateMeta,
} from "../utils/theme";

const PRESET_TEMPLATES = [
  { key: "theme:cream", label: "Cream leaves" },
  { key: "theme:handmade", label: "Hand-made photo" },
  { key: "theme:night", label: "Night" },
  { key: "theme:pastel", label: "Pastel" },
  { key: "theme:grid", label: "Grid" },
];

const HANDWRITING_FONTS = ["Caveat", "Patrick Hand", "Kalam"];

export default function NewBookPage() {
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [grateful, setGrateful] = useState("");
  const [template, setTemplate] = useState("theme:cream");
  const [font, setFont] = useState("Caveat");
  const [fontSize, setFontSize] = useState("normal");
  const [backText, setBackText] = useState("The End");
  const [coverFontSize, setCoverFontSize] = useState("large");
  const [previewSide, setPreviewSide] = useState("front");
  const [catalog, setCatalog] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getTemplatesCatalog()
      .then((list) => setCatalog(list))
      .catch(() => {});
  }, []);

  const customTemplates = catalog.filter((item) => !item.builtin);
  const activeDef = findTemplateDef(template, catalog);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Book name is required.");
      return;
    }
    if (!author.trim()) {
      setError("By (cover name) is required.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const created = await createBook({
        title: title.trim(),
        author: author.trim(),
        grateful: grateful.trim(),
        template,
        font,
        font_size: fontSize,
        cover_font_size: coverFontSize,
        back_text: backText.trim() || "The End",
      });
      navigate(`/books/${created.id}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const meta = getTemplateMeta(template);
  const isNight = template === "theme:night";
  const isHandmade = template === "theme:handmade";

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      {/* Contextual Header */}
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-low">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/library"
            className="inline-flex items-center gap-2 text-light-on-surface-variant hover:text-light-primary font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to library</span>
          </Link>
          <span className="font-headline text-title-lg text-light-primary">
            Flipbook Diary
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 flex items-center justify-center">
        <form
          onSubmit={handleSubmit}
          className="w-full bg-light-surface-container-low border border-light-outline-variant rounded p-6 sm:p-8 shadow-md flex flex-col gap-6"
        >
          <header className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant">
            <div>
              <h1 className="font-headline text-headline-lg text-light-primary">New book</h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Set your cover name and daily gratitude line. You can change them anytime.
              </p>
            </div>
            <Link
              to="/library"
              aria-label="Close"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full text-light-on-surface-variant hover:bg-light-surface-container"
            >
              <span className="material-symbols-outlined text-title-lg">close</span>
            </Link>
          </header>

          {error && (
            <div className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-2.5 text-body-md">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Inputs */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  Book name <span className="text-light-error">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="My Diary"
                  className="w-full px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-lg text-light-on-surface">
                  By (cover name) <span className="text-light-error">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="Your name"
                  className="w-full px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Appears centred on the cover in script font
                </span>
              </label>

              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Grateful for <span className="font-body text-body-md text-light-on-surface-variant">(optional)</span>
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                    {grateful.length} / 110
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={110}
                  value={grateful}
                  onChange={(e) => setGrateful(e.target.value)}
                  placeholder="Shown on every page"
                  className="w-full px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Printed at the bottom of every diary page (110 max)
                </span>
              </label>

              {/* Template Picker */}
              <div className="flex flex-col gap-2">
                <span className="font-label text-label-lg text-light-on-surface">Template</span>
                <div className="flex flex-wrap gap-2">
                  {PRESET_TEMPLATES.map((t) => {
                    const active = template === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setTemplate(t.key)}
                        className={
                          active
                            ? "px-3.5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                            : "px-3.5 py-2 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant font-label text-label-sm hover:bg-light-surface-container-high"
                        }
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Handwriting Font, Diary Font Size & Cover Font Size */}
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Handwriting font
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {HANDWRITING_FONTS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFont(f)}
                        style={{ fontFamily: `'${f}', cursive` }}
                        className={
                          font === f
                            ? "px-3.5 py-1.5 rounded-md bg-light-primary text-light-on-primary text-handwriting-md"
                            : "px-3.5 py-1.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant text-handwriting-md"
                        }
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-lg text-light-on-surface">
                      Diary font size
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {FONT_SIZE_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setFontSize(opt.key)}
                          className={
                            fontSize === opt.key
                              ? "px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                              : "px-3 py-1.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant font-label text-label-sm"
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="font-label text-label-lg text-light-on-surface">
                      Cover font size
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {FONT_SIZE_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setCoverFontSize(opt.key)}
                          className={
                            coverFontSize === opt.key
                              ? "px-3 py-1.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-sm"
                              : "px-3 py-1.5 rounded-md bg-light-surface-container text-light-on-surface border border-light-outline-variant font-label text-label-sm"
                          }
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Back Cover Closing Phrase */}
              <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-lg text-light-on-surface">
                    Back cover phrase
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant tabular-nums">
                    {backText.length} / 120
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={120}
                  value={backText}
                  onFocus={() => setPreviewSide("back")}
                  onChange={(e) => {
                    setBackText(e.target.value);
                    setPreviewSide("back");
                  }}
                  placeholder="The End"
                  className="w-full px-3.5 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {BACK_PHRASE_PRESETS.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => {
                        setBackText(phrase);
                        setPreviewSide("back");
                      }}
                      className={`px-2.5 py-1 rounded-full font-label text-label-sm border ${
                        backText.trim() === phrase
                          ? "bg-light-primary-container text-light-on-primary-container border-light-primary"
                          : "bg-light-surface-container text-light-on-surface-variant border-light-outline-variant hover:bg-light-surface-container-high"
                      }`}
                    >
                      {phrase}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Cover Preview */}
            <div className="lg:col-span-5 flex flex-col items-center gap-3 bg-light-surface-container rounded p-6 border border-light-outline-variant">
              <div className="w-full flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant">
                  Live cover preview
                </span>
                <div className="inline-flex rounded-md bg-light-surface-container-low p-0.5 border border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() => setPreviewSide("front")}
                    className={`px-2.5 py-0.5 rounded font-label text-label-sm ${
                      previewSide === "front"
                        ? "bg-light-primary text-light-on-primary"
                        : "text-light-on-surface-variant"
                    }`}
                  >
                    Front
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewSide("back")}
                    className={`px-2.5 py-0.5 rounded font-label text-label-sm ${
                      previewSide === "back"
                        ? "bg-light-primary text-light-on-primary"
                        : "text-light-on-surface-variant"
                    }`}
                  >
                    Back
                  </button>
                </div>
              </div>

              {previewSide === "back" ? (
                <div className="w-56 h-[298px] rounded shadow-md overflow-hidden">
                  <CoverPage
                    title={title.trim() || "My Diary"}
                    author={author.trim()}
                    template={template}
                    templateDef={activeDef}
                    isBack={true}
                    backText={backText.trim() || "The End"}
                    coverFontSize={coverFontSize}
                  />
                </div>
              ) : template === "theme:cream" || template === "theme:handmade" ? (
                <div className="w-56 h-[298px] rounded shadow-md overflow-hidden">
                  <CoverPage
                    title={title.trim() || "My Diary"}
                    author={author.trim()}
                    template={template}
                    coverFontSize={coverFontSize}
                  />
                </div>
              ) : activeDef?.cover_image ? (
                <div
                  className="w-56 h-[298px] rounded shadow-md border border-light-outline-variant relative overflow-hidden"
                  style={{
                    backgroundImage: `url('${activeDef.cover_image}')`,
                    backgroundSize: "100% 100%",
                    color: activeDef.ink_color || "#4A3626",
                  }}
                >
                  {activeDef.fields?.title?.enabled && (
                    <h2
                      className="absolute font-display text-center px-2 whitespace-pre-line leading-tight"
                      style={{
                        left: `${activeDef.fields.title.x ?? 14}%`,
                        top: `${activeDef.fields.title.y ?? 34}%`,
                        width: `${activeDef.fields.title.w ?? 72}%`,
                        fontSize: `${Math.round(22 * (COVER_SCALE_MAP[coverFontSize] || 1.08))}px`,
                      }}
                    >
                      {formatBalancedCoverTitle(title.trim() || "My Diary")}
                    </h2>
                  )}
                  {activeDef.fields?.author?.enabled && (
                    <p
                      className="absolute text-center px-2"
                      style={{
                        left: `${activeDef.fields.author.x ?? 20}%`,
                        top: `${activeDef.fields.author.y ?? 72}%`,
                        width: `${activeDef.fields.author.w ?? 60}%`,
                        fontFamily: `'${font}', cursive`,
                        fontSize: `${Math.round(16 * (COVER_SCALE_MAP[coverFontSize] || 1.08))}px`,
                      }}
                    >
                      {author.trim() ? `By: ${author.trim()}` : "By: ________"}
                    </p>
                  )}
                </div>
              ) : (
                <div
                  className={`w-56 min-h-[298px] border ${meta.cardBorder} rounded shadow-md p-6 flex flex-col items-center justify-between text-center transition-colors duration-150 ${meta.cardBg}`}
                >
                  <div className={`w-full flex justify-between ${meta.iconColor}`}>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {meta.icon}
                    </span>
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      {meta.icon}
                    </span>
                  </div>
                  <div className="my-auto flex flex-col items-center gap-3">
                    <h2
                      className={`font-display ${meta.titleText} whitespace-pre-line leading-tight`}
                      style={{
                        fontSize: `${Math.round(24 * (COVER_SCALE_MAP[coverFontSize] || 1.08))}px`,
                      }}
                    >
                      {formatBalancedCoverTitle(title.trim() || "My Diary")}
                    </h2>
                    <div
                      className={`w-12 h-px ${
                        isNight ? "bg-dark-outline-variant" : "bg-light-outline-variant"
                      }`}
                    />
                    <p
                      className={`${meta.subText}`}
                      style={{
                        fontFamily: `'${font}', cursive`,
                        fontSize: `${Math.round(16 * (COVER_SCALE_MAP[coverFontSize] || 1.08))}px`,
                      }}
                    >
                      {author.trim() ? `By: ${author.trim()}` : "By: ________"}
                    </p>
                  </div>
                  <span className={`font-label text-label-sm ${meta.subText}`}>
                    {getTemplateLabel(template, catalog)}
                  </span>
                </div>
              )}
            </div>
          </div>

          <footer className="flex items-center justify-end gap-3 pt-4 border-t border-light-outline-variant">
            <Link
              to="/library"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-light-primary font-label text-label-lg hover:bg-light-primary-container transition-colors duration-150"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 disabled:opacity-50 transition-colors duration-150"
            >
              {submitting ? "Creating…" : "Create book"}
            </button>
          </footer>
        </form>
      </main>
    </div>
  );
}
