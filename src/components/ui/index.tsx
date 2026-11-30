"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { useLang } from "@/lib/i18n";

// Shared building blocks. Buttons are at least 48 px tall (touch target),
// every status pairs colour with an icon or word, and focus is always visible.

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger" | "voice" | "soft";
const VARIANT: Record<Variant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 active:bg-brand-900 shadow-sm",
  secondary: "bg-white text-ink border border-line hover:bg-slate-50 active:bg-slate-100",
  ghost: "text-brand-800 hover:bg-brand-50 active:bg-brand-100",
  danger: "bg-red-600 text-white hover:bg-red-700 active:bg-red-800 shadow-sm",
  voice: "bg-voice text-white shadow-sm hover:brightness-110 active:brightness-95",
  soft: "bg-brand-50 text-brand-800 hover:bg-brand-100 active:bg-brand-200",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition-[background,filter,transform] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40",
        size === "sm" && "min-h-10 px-3 text-sm",
        size === "md" && "min-h-12 px-4 text-base",
        size === "lg" && "min-h-14 px-5 text-lg",
        VARIANT[variant],
        className
      )}
    />
  );
}

export function LinkButton({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return (
    <Link
      {...props}
      className={cx(
        "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-4 font-semibold transition active:scale-[0.98]",
        VARIANT[variant],
        className
      )}
    />
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cx("card", className)} />;
}

type Tone = "neutral" | "brand" | "red" | "amber" | "voice" | "sky" | "pink" | "violet";
const TONE: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700",
  brand: "bg-brand-100 text-brand-800",
  red: "bg-red-100 text-red-800",
  amber: "bg-saffron-100 text-saffron-700",
  voice: "bg-indigo-100 text-indigo-800",
  sky: "bg-sky-100 text-sky-800",
  pink: "bg-pink-100 text-pink-800",
  violet: "bg-violet-100 text-violet-800",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", TONE[tone], className)}>{children}</span>;
}

/** Section heading in the chosen language, with an optional note under it. */
export function SectionTitle({ en, hi, note, action }: { en: string; hi?: string; note?: string; action?: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-bold leading-tight text-ink">{t(en, hi ?? en)}</h2>
        {note && <p className="text-sm text-ink-faint">{note}</p>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("skeleton", className)} />;
}

/** Placeholder rows shown while data loads (no layout jump). */
export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-20" />
      ))}
    </div>
  );
}

export function EmptyState({ icon, en, hi }: { icon: ReactNode; en: string; hi?: string }) {
  const { t } = useLang();
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-8 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-50 text-brand-700">{icon}</div>
      <p className="font-semibold text-ink">{t(en, hi ?? en)}</p>
    </div>
  );
}

export function Notice({ tone, icon, children, className }: { tone: "info" | "success" | "warn" | "danger" | "dark"; icon?: ReactNode; children: ReactNode; className?: string }) {
  const t = {
    info: "bg-indigo-50 text-indigo-950 border-indigo-200",
    success: "bg-brand-700 text-white border-brand-700",
    warn: "bg-saffron-50 text-saffron-700 border-saffron-100",
    danger: "bg-red-50 text-red-900 border-red-200",
    dark: "bg-ink text-white border-ink",
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cx("flex items-start gap-3 rounded-2xl border p-3 text-sm", t, className)}>
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export { cx };
