/*
 * Purpose: Frontend HTTP and XMLHttpRequest API client communicating with FastAPI endpoints.
 * Current Status: Complete and verified with Vite build.
 * Updated: 2026-12-11
 */

async function requestJson(url, options = {}) {
  const res = await fetch(url, options);
  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json()
    : { detail: await res.text() };

  if (!res.ok) {
    const err = new Error(data.detail || data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function listBooks(q = "") {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
  return requestJson(`/api/books${qs}`);
}

export function createBook(payload) {
  return requestJson("/api/books", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function getBook(bookId) {
  return requestJson(`/api/books/${encodeURIComponent(bookId)}`);
}

export function updateBook(bookId, payload) {
  return requestJson(`/api/books/${encodeURIComponent(bookId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function deleteBook(bookId) {
  return requestJson(`/api/books/${encodeURIComponent(bookId)}`, {
    method: "DELETE",
  });
}

export function listTemplates() {
  return requestJson("/api/templates");
}

export function getTemplatesCatalog() {
  return requestJson("/api/templates/catalog");
}

export function decodeTemplatePreview(file, kind = "both") {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", kind);
  return requestJson("/api/templates/decode", {
    method: "POST",
    body: fd,
  });
}

export function uploadCustomTemplate({ file, name, kind = "both", fields, pageFile = null }) {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("name", name);
  fd.append("kind", kind);
  if (fields) fd.append("fields_json", JSON.stringify(fields));
  if (pageFile) fd.append("page_file", pageFile);
  return requestJson("/api/templates/upload", {
    method: "POST",
    body: fd,
  });
}

export function getStorageStats() {
  return requestJson("/api/storage");
}

export function previewDiaryImport(bookId, file, mode = "auto") {
  const fd = new FormData();
  fd.append("file", file);
  return requestJson(
    `/api/books/${encodeURIComponent(bookId)}/import-diary?preview=true&mode=${encodeURIComponent(mode)}`,
    {
      method: "POST",
      body: fd,
    }
  );
}

export function importDiary(bookId, file, { force = false, mode = "auto" } = {}) {
  const fd = new FormData();
  fd.append("file", file);
  return requestJson(
    `/api/books/${encodeURIComponent(bookId)}/import-diary?force=${force ? "true" : "false"}&mode=${encodeURIComponent(mode)}`,
    {
      method: "POST",
      body: fd,
    }
  );
}

export function addDiaryEntry(bookId, payload) {
  return requestJson(`/api/books/${encodeURIComponent(bookId)}/diary`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updatePage(pageId, payload) {
  return requestJson(`/api/pages/${encodeURIComponent(pageId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function attachPagePhoto(pageId, file) {
  const fd = new FormData();
  fd.append("file", file);
  return requestJson(`/api/pages/${encodeURIComponent(pageId)}/photo`, {
    method: "POST",
    body: fd,
  });
}

export function removePagePhoto(pageId, photoUrl = null) {
  const qs = photoUrl ? `?photo_url=${encodeURIComponent(photoUrl)}` : "";
  return requestJson(`/api/pages/${encodeURIComponent(pageId)}/photo${qs}`, {
    method: "DELETE",
  });
}

export function deletePage(pageId, { soft = false } = {}) {
  const qs = soft ? "?soft=true" : "";
  return requestJson(`/api/pages/${encodeURIComponent(pageId)}${qs}`, {
    method: "DELETE",
  });
}

export function restorePage(pageId) {
  return requestJson(`/api/pages/${encodeURIComponent(pageId)}/restore`, {
    method: "POST",
  });
}

export function createShareLink(bookId, canEdit) {
  const options = { method: "POST" };
  if (typeof canEdit === "boolean") {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify({ can_edit: canEdit });
  }
  return requestJson(`/api/books/${encodeURIComponent(bookId)}/share`, options);
}

export function revokeShareLink(bookId) {
  return requestJson(`/api/books/${encodeURIComponent(bookId)}/share`, {
    method: "DELETE",
  });
}

export function getSharedBook(token) {
  return requestJson(`/api/shared/${encodeURIComponent(token)}`);
}

export function updateSharedBook(token, payload) {
  return requestJson(`/api/shared/${encodeURIComponent(token)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function addSharedDiaryEntry(token, payload) {
  return requestJson(`/api/shared/${encodeURIComponent(token)}/diary`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function updateSharedPage(token, pageId, payload) {
  return requestJson(
    `/api/shared/${encodeURIComponent(token)}/pages/${encodeURIComponent(pageId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export function attachSharedPagePhoto(token, pageId, file) {
  const fd = new FormData();
  fd.append("file", file);
  return requestJson(
    `/api/shared/${encodeURIComponent(token)}/pages/${encodeURIComponent(pageId)}/photo`,
    {
      method: "POST",
      body: fd,
    }
  );
}

export function removeSharedPagePhoto(token, pageId, photoUrl = null) {
  const qs = photoUrl ? `?photo_url=${encodeURIComponent(photoUrl)}` : "";
  return requestJson(
    `/api/shared/${encodeURIComponent(token)}/pages/${encodeURIComponent(pageId)}/photo${qs}`,
    {
      method: "DELETE",
    }
  );
}

export function deleteSharedPage(token, pageId, { soft = false } = {}) {
  const qs = soft ? "?soft=true" : "";
  return requestJson(
    `/api/shared/${encodeURIComponent(token)}/pages/${encodeURIComponent(pageId)}${qs}`,
    {
      method: "DELETE",
    }
  );
}

export function restoreSharedPage(token, pageId) {
  return requestJson(
    `/api/shared/${encodeURIComponent(token)}/pages/${encodeURIComponent(pageId)}/restore`,
    {
      method: "POST",
    }
  );
}

export function getExportBackupUrl(bookId) {
  return `/api/books/${encodeURIComponent(bookId)}/export`;
}

export function getExportPdfUrl(bookId) {
  return `/api/books/${encodeURIComponent(bookId)}/export-pdf`;
}

export function getSharedExportBackupUrl(token) {
  return `/api/shared/${encodeURIComponent(token)}/export`;
}

export function getSharedExportPdfUrl(token) {
  return `/api/shared/${encodeURIComponent(token)}/export-pdf`;
}

export function transcribeSpeechChunk(
  audioBlob,
  { language = "ta-tanglish", autoPunctuate = true, context = "" } = {}
) {
  const fd = new FormData();
  fd.append("file", audioBlob, "chunk.wav");
  fd.append("language", language);
  fd.append("auto_punctuate", autoPunctuate ? "true" : "false");
  if (context) fd.append("context", context.slice(-120));
  return requestJson("/api/stt/transcribe", {
    method: "POST",
    body: fd,
  });
}

export function uploadFiles(bookId, files, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    for (const file of files) {
      fd.append("files", file);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/books/${encodeURIComponent(bookId)}/upload`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data.detail || data.error || `Upload failed (${xhr.status})`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(fd);
  });
}
