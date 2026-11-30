"use client";

import type { AppUser } from "./types";

// DEMO ONLY: the signed-in demo user is kept in this browser's storage.
// Real authentication (Supabase Auth with OTP) replaces this before any pilot.
const KEY = "asha-awaaz:demo-user";

export function saveSession(user: AppUser) {
  try {
    localStorage.setItem(KEY, JSON.stringify(user));
  } catch {
    // storage blocked (private mode); the session lasts only for this page
  }
}

export function loadSession(): AppUser | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AppUser) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to clear
  }
}
