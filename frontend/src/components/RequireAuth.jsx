/*
 * Purpose: Route guard redirecting unauthenticated users to /login while preserving intended destination.
 * Current Status: Complete.
 * Updated: 2026-12-14
 */

import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center gap-2 font-body text-body-lg text-light-on-surface-variant">
        <span
          className="material-symbols-outlined text-title-lg text-light-primary animate-spin"
          aria-hidden="true"
        >
          progress_activity
        </span>
        <span>Checking session…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  return children;
}
