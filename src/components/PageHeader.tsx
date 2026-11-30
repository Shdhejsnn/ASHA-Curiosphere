"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { LangToggle } from "./LangToggle";

/** Sticky top bar for inner pages: a large back button, title, subtitle and the language button. */
export function PageHeader({ back, title, subtitle, right }: { back: string; title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-4 border-b border-line/70 bg-canvas/85 px-4 py-2.5 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <Link
          href={back}
          aria-label="Back"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white text-ink shadow-sm ring-1 ring-line active:scale-95"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold leading-tight">{title}</h1>
          {subtitle && <p className="truncate text-sm text-ink-faint">{subtitle}</p>}
        </div>
        {right}
        <LangToggle />
      </div>
    </header>
  );
}
