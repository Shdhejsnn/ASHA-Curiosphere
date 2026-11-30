"use client";

import { Globe } from "lucide-react";
import { useLang } from "@/lib/i18n";

/** Globe button: switches the whole app between English and Hindi. */
export function LangToggle({ tone = "light" }: { tone?: "light" | "onDark" }) {
  const { lang, setLang } = useLang();
  const next = lang === "en" ? "hi" : "en";
  return (
    <button
      type="button"
      onClick={() => setLang(next)}
      aria-label={lang === "en" ? "Change language to Hindi" : "भाषा बदलकर अंग्रेज़ी करें"}
      title={lang === "en" ? "हिंदी" : "English"}
      className={`inline-flex h-12 shrink-0 items-center gap-1.5 rounded-2xl px-3 text-sm font-bold transition active:scale-95 ${
        tone === "onDark" ? "bg-white/15 text-white ring-1 ring-white/25" : "bg-white text-ink shadow-sm ring-1 ring-line"
      }`}
    >
      <Globe className="h-5 w-5" aria-hidden />
      <span>{lang === "en" ? "EN" : "हिं"}</span>
    </button>
  );
}
