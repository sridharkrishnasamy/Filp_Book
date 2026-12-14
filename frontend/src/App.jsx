/*
 * Purpose: Top-level React Router configuration mapping all desktop, mobile, import, and share routes.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import EditorPage from "./pages/EditorPage";
import ImportPreviewPage from "./pages/ImportPreviewPage";
import LandingPage from "./pages/LandingPage";
import LibraryPage from "./pages/LibraryPage";
import NewBookPage from "./pages/NewBookPage";
import SharedViewPage from "./pages/SharedViewPage";
import SpeechToTextPage from "./pages/SpeechToTextPage";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/library" element={<LibraryPage />} />
      <Route path="/new" element={<NewBookPage />} />
      <Route path="/books/:bookId" element={<EditorPage />} />
      <Route path="/books/:bookId/import" element={<ImportPreviewPage />} />
      <Route path="/books/:bookId/speech" element={<SpeechToTextPage />} />
      <Route path="/view/:token" element={<SharedViewPage />} />
      <Route path="/view/:token/speech" element={<SpeechToTextPage sharedMode />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
