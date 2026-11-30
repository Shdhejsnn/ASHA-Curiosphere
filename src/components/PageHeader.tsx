"use client";

import Link from "next/link";

export function PageHeader({ back, title, subtitle }: { back: string; title: string; subtitle?: string }) {
  return (
    <header className="sticky top-0 z-10 -mx-4 mb-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
      <div className="flex items-center gap-3">
        <Link href={back} aria-label="Back" className="rounded-lg border border-slate-300 px-3 py-2 text-lg leading-none">
          ‹
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-bold">{title}</h1>
          {subtitle && <p className="truncate text-sm text-slate-600">{subtitle}</p>}
        </div>
      </div>
    </header>
  );
}
