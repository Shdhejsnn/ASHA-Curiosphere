"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

// One language on screen at a time: English by default, Hindi via the globe button.
// The choice is remembered on the device.

export type Lang = "en" | "hi";
export type Bilingual = { en: string; hi: string };

const KEY = "asha-awaaz:lang";

interface LangValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  /** Picks the string for the current language. */
  t: (en: string, hi: string) => string;
  /** Picks from a { en, hi } label (as used by forms and rules). */
  pick: (label: Bilingual | null | undefined) => string;
}

const LangContext = createContext<LangValue | null>(null);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "hi" || saved === "en") setLangState(saved);
    } catch {
      /* private mode: stay on English */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(KEY, l);
    } catch {
      /* not saved; fine */
    }
  }, []);

  const value = useMemo<LangValue>(
    () => ({
      lang,
      setLang,
      t: (en, hi) => (lang === "hi" ? hi : en),
      pick: (label) => (label ? (lang === "hi" ? label.hi || label.en : label.en) : ""),
    }),
    [lang, setLang]
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang(): LangValue {
  const v = useContext(LangContext);
  if (!v) throw new Error("useLang must be used inside LangProvider");
  return v;
}
