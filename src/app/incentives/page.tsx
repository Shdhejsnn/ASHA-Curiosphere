"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadIncentives, type IncentiveRow } from "@/lib/data";
import { localDateISO } from "@/lib/age";
import { RATES } from "@/rules/incentives";
import { PageHeader } from "@/components/PageHeader";

const monthStart = (d: Date) => `${localDateISO(d).slice(0, 7)}-01`;
const monthLabel = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
const RATE_HI = Object.fromEntries(Object.values(RATES).map((r) => [r.code, r.hi]));

export default function IncentivesPage() {
  const router = useRouter();
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [rows, setRows] = useState<IncentiveRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-16">
      <PageHeader back="/home" title="My incentives" subtitle="मेरी प्रोत्साहन राशि" />
      <div className="mb-4 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="rounded-lg border border-slate-300 px-3 py-2" aria-label="Previous month">
          ‹
        </button>
        <p className="font-semibold">{monthLabel(month)}</p>
        <button
          type="button"
          onClick={() => shift(1)}
          disabled={month >= monthStart(new Date())}
          className="rounded-lg border border-slate-300 px-3 py-2 disabled:opacity-30"
          aria-label="Next month"
        >
          ›
        </button>
      </div>

      {error && <p className="rounded-xl border border-red-300 bg-red-50 p-3 text-red-900">{error}</p>}
      {!rows && !error && <p className="text-slate-500">Loading…</p>}

      {rows && (
        <>
          <section className="mb-4 rounded-xl bg-teal-700 p-4 text-white">
            <p className="text-sm">Logged from your forms this month · इस महीने फ़ॉर्म से दर्ज</p>
            <p className="text-4xl font-bold">₹{total.toLocaleString("en-IN")}</p>
            <p className="mt-1 text-sm opacity-90">
              {rows.length} activities · ₹{verifiedTotal.toLocaleString("en-IN")} verified by your supervisor · Fixed monthly routine amounts are paid
              separately.
            </p>
          </section>

          {grouped.length === 0 && <p className="text-slate-600">No incentive activities logged yet this month.</p>}
          <ul className="space-y-2">
            {grouped.map(([code, g]) => (
              <li key={code} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <span className="min-w-0">
                  <span className="block font-medium">{g.description}</span>
                  <span className="block text-sm text-slate-600">{RATE_HI[code] ?? ""}</span>
                  <span className="block text-xs text-slate-500">
                    × {g.count}
                    {g.verified ? ` · ${g.verified} verified` : ""}
                    {g.rejected ? ` · ${g.rejected} rejected` : ""}
                    {g.ref ? ` · NHM Annexure I, ${g.ref}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-lg font-semibold">₹{g.amount}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-slate-500">
            National rates from NHM &quot;ASHA Incentives, Annexure I, 2025-26&quot;. Your state may pay different amounts. Claims are checked by your
            ASHA Facilitator or ANM before payment.
          </p>
        </>
      )}
    </main>
  );
}
