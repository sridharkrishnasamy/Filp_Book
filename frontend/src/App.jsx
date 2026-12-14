/*
 * Purpose: Top-level React Router configuration mapping all desktop, mobile, import, and share routes.
 * Current Status: Complete and verified with Vitest.
 * Updated: 2026-12-11
 */

import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import RequireAuth from "./components/RequireAuth";
import { AuthProvider } from "./context/AuthContext";
import EditorPage from "./pages/EditorPage";
import ImportPreviewPage from "./pages/ImportPreviewPage";
import LandingPage from "./pages/LandingPage";
import LibraryPage from "./pages/LibraryPage";
import LoginPage from "./pages/LoginPage";
import NewBookPage from "./pages/NewBookPage";
import SharedViewPage from "./pages/SharedViewPage";
import SpeechToTextPage from "./pages/SpeechToTextPage";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/library"
          element={
            <RequireAuth>
              <LibraryPage />
            </RequireAuth>
          }
        />
        <Route
          path="/new"
          element={
            <RequireAuth>
              <NewBookPage />
            </RequireAuth>
          }
        />
        <Route
          path="/books/:bookId"
          element={
            <RequireAuth>
              <EditorPage />
            </RequireAuth>
          }
        />
        <Route
          path="/books/:bookId/import"
          element={
            <RequireAuth>
              <ImportPreviewPage />
            </RequireAuth>
          }
        />
        <Route
          path="/books/:bookId/speech"
          element={
            <RequireAuth>
              <SpeechToTextPage />
            </RequireAuth>
          }
        />
        <Route path="/view/:token" element={<SharedViewPage />} />
        <Route path="/view/:token/speech" element={<SpeechToTextPage sharedMode />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
