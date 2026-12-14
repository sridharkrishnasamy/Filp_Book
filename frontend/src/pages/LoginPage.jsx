/*
 * Purpose: Account login page supporting Sriii and Private accounts with password visibility toggle and error handling.
 * Current Status: Complete.
 * Updated: 2026-12-14
 */

import React, { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/library";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (user) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await login(username.trim(), password);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || "Invalid username or password");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-light-surface text-light-on-surface font-body min-h-screen flex flex-col">
      <header className="w-full border-b border-light-outline-variant bg-light-surface-container-low">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2.5 text-light-primary">
            <span className="material-symbols-outlined text-headline-md text-sage" aria-hidden="true">
              eco
            </span>
            <span className="font-headline text-headline-md text-light-primary">
              Flipbook Diary
            </span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-light-on-surface-variant hover:text-light-primary"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to home</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md bg-light-surface-container-low border border-light-outline-variant rounded-lg shadow-lg p-6 sm:p-8 flex flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <div className="inline-flex items-center gap-2 text-light-primary">
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                lock
              </span>
              <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                Private diary access
              </span>
            </div>
            <h1 className="font-headline text-headline-lg text-light-primary">
              Sign in to your diary
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Enter the username and password for your <strong>Sriii</strong> or{" "}
              <strong>Private</strong> account.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-2.5 font-body text-body-md flex items-center gap-2"
            >
              <span className="material-symbols-outlined text-title-md shrink-0" aria-hidden="true">
                error
              </span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Username
              </span>
              <input
                type="text"
                autoComplete="username"
                autoFocus
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                className="w-full px-3.5 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="font-label text-label-sm text-light-on-surface-variant">
                Password
              </span>
              <div className="relative flex items-center">
                <input
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full pl-3.5 pr-11 py-2.5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-body text-body-md focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2 p-1.5 rounded text-light-on-surface-variant hover:text-light-primary"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    {showPassword ? "visibility_off" : "visibility"}
                  </span>
                </button>
              </div>
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 w-full py-2.5 px-4 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm hover:opacity-90 disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {submitting && (
                <span
                  className="material-symbols-outlined text-title-sm animate-spin"
                  aria-hidden="true"
                >
                  progress_activity
                </span>
              )}
              <span>{submitting ? "Signing in..." : "Sign in"}</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
