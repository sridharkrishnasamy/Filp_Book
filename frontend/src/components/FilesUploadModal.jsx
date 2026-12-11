/*
 * Purpose: Modal dialog for uploading PDFs, images, and .txt/.md files with live progress and per-file error reporting.
 * Current Status: Complete and verified with Vite build.
 * Updated: 2026-12-11
 */

import React, { useRef, useState } from "react";
import { uploadFiles } from "../api/client";

export default function FilesUploadModal({ bookId, isOpen, onClose, onUploaded }) {
  const inputRef = useRef(null);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [progress, setProgress] = useState(null);
  const [report, setReport] = useState(null);

  if (!isOpen) return null;

  const handleUpload = async () => {
    if (!bookId || selectedFiles.length === 0) return;
    setProgress(0);
    setReport(null);
    try {
      const res = await uploadFiles(bookId, selectedFiles, (pct) => setProgress(pct));
      setReport(res);
      setSelectedFiles([]);
      if (inputRef.current) inputRef.current.value = "";
      onUploaded?.();
    } catch (err) {
      setReport({ added: 0, warnings: [], errors: [err.message] });
    } finally {
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-black/40 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload PDF, image, or text files"
    >
      <div className="w-full max-w-lg bg-light-surface-container-low border border-light-outline-variant rounded p-6 shadow-xl flex flex-col gap-4">
        <div className="flex items-center justify-between pb-3 border-b border-light-outline-variant">
          <div>
            <h2 className="font-title text-title-lg text-light-on-surface">
              Add pages from files
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Upload PDF (up to 60 pages), images (png/jpg/webp/gif), Word (.docx), or .txt/.md files.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="w-9 h-9 rounded-full inline-flex items-center justify-center hover:bg-light-surface-container text-light-on-surface-variant"
          >
            <span className="material-symbols-outlined text-title-lg">close</span>
          </button>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.docx"
          onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
          className="w-full px-3 py-2 rounded-md bg-light-surface-container-lowest border border-light-outline-variant font-body text-body-md text-light-on-surface"
        />

        {progress !== null && (
          <div className="flex flex-col gap-1">
            <progress max={100} value={progress} className="w-full h-2" />
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Uploading {progress}%…
            </span>
          </div>
        )}

        {report && (
          <div
            className="rounded-md bg-light-surface-container border border-light-outline-variant p-3 text-body-md flex flex-col gap-1"
            data-testid="upload-report"
          >
            <span className="font-label text-label-lg text-light-secondary">
              Added {report.added} pages.
            </span>
            {(report.warnings || []).map((w, i) => (
              <span key={`w-${i}`} className="text-light-tertiary text-body-md">
                ⚠ {w}
              </span>
            ))}
            {(report.errors || []).map((err, i) => (
              <span key={`e-${i}`} className="text-light-error text-body-md">
                ✖ {err}
              </span>
            ))}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md text-light-primary font-label text-label-lg hover:bg-light-primary-container"
          >
            Done
          </button>
          <button
            type="button"
            disabled={selectedFiles.length === 0 || progress !== null}
            onClick={handleUpload}
            className="px-5 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg disabled:opacity-50"
          >
            Upload as pages
          </button>
        </div>
      </div>
    </div>
  );
}
