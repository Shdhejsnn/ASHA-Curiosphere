"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadIncentives, type IncentiveRow } from "@/lib/data";
import { localDateISO } from "@/lib/age";
import { RATES } from "@/rules/incentives";
import { BottomNav } from "@/components/BottomNav";
import { BadgeCheck, ChevronLeft, ChevronRight, Wallet } from "lucide-react";
import { EmptyState, ListSkeleton, Notice, SectionTitle, Skeleton } from "@/components/ui";
import { useLang } from "@/lib/i18n";
import { LangToggle } from "@/components/LangToggle";

const monthStart = (d: Date) => `${localDateISO(d).slice(0, 7)}-01`;
const monthLabel = (iso: string, lang: "en" | "hi") => new Date(`${iso}T00:00:00`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { month: "long", year: "numeric" });
const RATE_HI = Object.fromEntries(Object.values(RATES).map((r) => [r.code, r.hi]));

export default function IncentivesPage() {
  const router = useRouter();
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [rows, setRows] = useState<IncentiveRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { t, lang } = useLang();

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    setRows(null);
    loadIncentives(session.id, month).then(setRows, (e: Error) => setError(e.message));
  }, [month, router]);

  const grouped = useMemo(() => {
    const g = new Map<string, { description: string; count: number; amount: number; ref?: string | null; verified: number; rejected: number }>();
    for (const r of rows ?? []) {
      const cur = g.get(r.activity_code) ?? { description: r.description, count: 0, amount: 0, ref: r.rate_ref, verified: 0, rejected: 0 };
      cur.count++;
      cur.amount += r.amount_inr;
      if (r.status === "verified") cur.verified++;
      if (r.status === "rejected") cur.rejected++;
      g.set(r.activity_code, cur);
    }
    return [...g.entries()].sort((a, b) => b[1].amount - a[1].amount);
  }, [rows]);
  const total = (rows ?? []).filter((r) => r.status !== "rejected").reduce((s, r) => s + r.amount_inr, 0);
  const verifiedTotal = (rows ?? []).filter((r) => r.status === "verified").reduce((s, r) => s + r.amount_inr, 0);

  const shift = (delta: number) => {
    const d = new Date(`${month}T00:00:00`);
    d.setMonth(d.getMonth() + delta);
    setMonth(monthStart(d));
  };

  const max = Math.max(1, ...grouped.map(([, g]) => g.amount));

  return (
    <div className="min-h-screen pb-32">
      <main className="mx-auto max-w-md px-4 pt-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{t("Earnings", "कमाई")}</h1>
            <p className="text-sm text-ink-faint">{t("Your incentives", "मेरी प्रोत्साहन राशि")}</p>
          </div>
          <LangToggle />
        </div>

        <section className="bg-hero relative overflow-hidden rounded-[var(--radius-card)] p-5 text-white shadow-[var(--shadow-float)]">
          <div aria-hidden className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-saffron-400/25 blur-2xl" />
          <div className="relative flex items-center justify-between">
            <button type="button" onClick={() => shift(-1)} className="grid h-11 w-11 place-items-center rounded-xl bg-white/15 active:scale-95" aria-label={t("Previous month", "पिछला महीना")}>
              <ChevronLeft className="h-5 w-5" aria-hidden />
            </button>
            <p className="font-semibold">{monthLabel(month, lang)}</p>
            <button
              type="button"
              onClick={() => shift(1)}
              disabled={month >= monthStart(new Date())}
              className="grid h-11 w-11 place-items-center rounded-xl bg-white/15 active:scale-95 disabled:opacity-30"
              aria-label={t("Next month", "अगला महीना")}
            >
              <ChevronRight className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <p className="relative mt-4 text-sm text-white/85">{t("Logged from your forms", "आपके फ़ॉर्म से दर्ज")}</p>
          {rows ? <p className="relative text-5xl font-extrabold tracking-tight">₹{total.toLocaleString("en-IN")}</p> : <Skeleton className="relative mt-1 h-12 w-40 opacity-30" />}
          {rows && (
            <div className="relative mt-3 flex flex-wrap gap-2 text-xs font-semibold">
              <span className="rounded-full bg-white/15 px-3 py-1">{t(`${rows.length} activities`, `${rows.length} काम`)}</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> ₹{verifiedTotal.toLocaleString("en-IN")} {t("verified", "जाँचा गया")}
              </span>
            </div>
          )}
        </section>
        <p className="mb-5 mt-2 text-xs text-ink-faint">{t("Fixed monthly routine amounts are paid separately.", "तय मासिक राशि अलग से मिलती है।")}</p>

        {error && <Notice tone="danger">{error}</Notice>}
        {!rows && !error && <ListSkeleton rows={3} />}

        {rows && (
          <>
            <SectionTitle en="By activity" hi="काम के हिसाब से" />
            {grouped.length === 0 && <EmptyState icon={<Wallet className="h-6 w-6" />} en="No incentive activities logged yet this month" hi="इस महीने अभी कुछ दर्ज नहीं" />}
            <ul className="space-y-2">
              {grouped.map(([code, g]) => (
                <li key={code} className="card p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block font-semibold leading-tight">{lang === "hi" ? RATE_HI[code] ?? g.description : g.description}</span>
                    </span>
                    <span className="shrink-0 text-lg font-extrabold text-brand-800">₹{g.amount.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-canvas" aria-hidden>
                    <div className="h-full rounded-full bg-brand-500" style={{ width: `${(g.amount / max) * 100}%` }} />
                  </div>
                  <p className="mt-1.5 flex flex-wrap gap-x-2 text-xs text-ink-faint">
                    <span>× {g.count}</span>
                    {g.verified > 0 && <span className="font-semibold text-brand-700">✓ {g.verified} {t("verified", "जाँचे गए")}</span>}
                    {g.rejected > 0 && <span className="font-semibold text-red-700">✕ {g.rejected} {t("rejected", "अस्वीकार")}</span>}
                    {g.ref && <span>NHM Annexure I, {g.ref}</span>}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-xs text-ink-faint">
              {t(
                "National rates from NHM “ASHA Incentives, Annexure I, 2025-26”. Your state may pay different amounts. Claims are checked by your ASHA Facilitator or ANM before payment.",
                "दरें एनएचएम “आशा प्रोत्साहन, अनुलग्नक I, 2025-26” से। आपका राज्य अलग राशि दे सकता है। भुगतान से पहले आशा संगिनी या एएनएम दावों की जाँच करती हैं।"
              )}
            </p>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
