/*
 * Purpose: React context managing signed-in account state (Sriii or Private), session validation, and logout.
 * Current Status: Complete.
 * Updated: 2026-12-14
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  clearStoredAuth,
  getCurrentUser,
  getStoredToken,
  getStoredUser,
  loginAccount,
  logoutAccount,
  setStoredAuth,
} from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => (typeof getStoredToken === "function" ? getStoredToken() : ""));
  const [user, setUser] = useState(() => {
    if (typeof getStoredToken !== "function" || typeof getStoredUser !== "function") return null;
    return getStoredToken() ? getStoredUser() : null;
  });
  const [loading, setLoading] = useState(() => {
    const t = typeof getStoredToken === "function" ? getStoredToken() : "";
    const u = typeof getStoredUser === "function" ? getStoredUser() : null;
    return Boolean(t && !u);
  });

  useEffect(() => {
    let cancelled = false;
    const activeToken = typeof getStoredToken === "function" ? getStoredToken() : "";
    if (!activeToken) {
      setUser(null);
      setLoading(false);
      return undefined;
    }
    if (typeof getCurrentUser !== "function") {
      setLoading(false);
      return undefined;
    }

    Promise.resolve(getCurrentUser())
      .then((res) => {
        if (cancelled) return;
        if (res?.user) {
          setUser(res.user);
          setStoredAuth?.(activeToken, res.user);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err?.status === 401) {
          clearStoredAuth?.();
          setToken("");
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onUnauthorized = () => {
      setToken("");
      setUser(null);
    };
    window.addEventListener("flipbook:unauthorized", onUnauthorized);
    return () => window.removeEventListener("flipbook:unauthorized", onUnauthorized);
  }, []);

  const login = useCallback(async (username, password) => {
    const res = await loginAccount(username, password);
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    await logoutAccount?.();
    setToken("");
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return { user: null, token: "", loading: false, login: async () => null, logout: async () => {} };
  }
  return ctx;
}
