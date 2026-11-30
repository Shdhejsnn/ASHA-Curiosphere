"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { memberUrl } from "@/lib/routes";
import { FORMS } from "@/forms/registry";
import { exportRows, toCsv } from "@/forms/display";
import { localDateISO, weeksPregnant } from "@/lib/age";
import { reviewIncentive, type SupervisorData } from "@/lib/supervisor";
import { RATES } from "@/rules/incentives";
import type { AppUser } from "@/lib/types";
import { useLang } from "@/lib/i18n";

const monthStart = (d: Date) => `${localDateISO(d).slice(0, 7)}-01`;
const monthLabel = (iso: string, lang: "en" | "hi") => new Date(`${iso}T00:00:00`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { month: "long", year: "numeric" });

/** People currently at high risk: open alerts, plus pregnancies flagged amber or red. */
export function HighRiskTab({ data }: { data: SupervisorData }) {
  const { t, pick, lang } = useLang();
  const rows = useMemo(() => {
    const byPerson = new Map<string, { level: "red" | "amber"; reasons: string[]; latest: string }>();
    const add = (memberId: string | null, level: "red" | "amber", reason: string, at: string) => {
      if (!memberId) return;
      const person = data.people.get(memberId);
      if (!person || person.residence_status === "deceased") return;
      const cur = byPerson.get(memberId) ?? { level, reasons: [], latest: at };
      if (level === "red") cur.level = "red";
      if (!cur.reasons.includes(reason)) cur.reasons.push(reason);
      if (at > cur.latest) cur.latest = at;
      byPerson.set(memberId, cur);
    };
    for (const a of data.alerts) if (a.status !== "closed") add(a.member_id, a.level, a.details?.length ? a.details.map((d) => pick(d.reason)).join("; ") : a.reason, a.created_at);
    // A pregnancy flagged at registration or any ANC stays high-risk until delivery.
    for (const s of data.submissions)
      if ((s.form_code === "F5" || s.form_code === "F6") && (s.risk_level === "amber" || s.risk_level === "red") && s.member_id && data.people.get(s.member_id)?.is_pregnant)
        add(s.member_id, s.risk_level, s.form_code === "F5" ? t("High-risk pregnancy (registration)", "उच्च जोखिम गर्भावस्था (पंजीकरण)") : t("High-risk pregnancy (ANC)", "उच्च जोखिम गर्भावस्था (एएनसी)"), s.submitted_at ?? "");
    return [...byPerson.entries()].sort((a, b) => (a[1].level === b[1].level ? b[1].latest.localeCompare(a[1].latest) : a[1].level === "red" ? -1 : 1));
    // lang changes pick/t
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, lang]);

  if (!rows.length) return <p className="rounded-xl bg-white p-4 text-ink-soft">{t("Nobody flagged as high-risk right now.", "अभी कोई उच्च जोखिम में नहीं।")}</p>;
  return (
    <ul className="space-y-2">
      {rows.map(([id, r]) => {
        const p = data.people.get(id)!;
        const weeks = p.is_pregnant ? weeksPregnant(p.lmp_date, new Date()) : null;
        return (
          <li key={id}>
            <Link href={memberUrl(id)} className={`block rounded-xl border p-3 ${r.level === "red" ? "border-red-300 bg-red-50" : "border-saffron-400 bg-saffron-50"}`}>
              <span className="flex justify-between gap-2">
                <span className="font-semibold">{p.name}</span>
                <span className="text-sm text-ink-soft">{weeks !== null ? t(`pregnant ${weeks} wk`, `गर्भवती ${weeks} सप्ताह`) : p.age_years !== null ? t(`${p.age_years} y`, `${p.age_years} साल`) : ""}</span>
              </span>
              <span className="block text-sm">{r.reasons.join("; ")}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Incentive claims: the Facilitator or ANM verifies each logged line against its form. */
export function ClaimsTab({ user, data, onChanged }: { user: AppUser; data: SupervisorData; onChanged: () => void }) {
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { t, lang } = useLang();
  const lines = data.incentives.filter((i) => i.claim_month === month);
  const subsById = new Map(data.submissions.map((s) => [s.id, s]));
  const RATE_HI = Object.fromEntries(Object.values(RATES).map((r) => [r.code, r.hi]));

  const act = async (ids: string[], decision: "verified" | "rejected", note = "") => {
    setBusy(ids.join());
    setError(null);
    try {
      for (const id of ids) await reviewIncentive(id, user.id, decision, note);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };
  const shift = (delta: number) => {
    const d = new Date(`${month}T00:00:00`);
    d.setMonth(d.getMonth() + delta);
    setMonth(monthStart(d));
  };

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} className="rounded-xl border border-line min-h-11 px-3 py-2" aria-label={t("Previous month", "पिछला महीना")}>‹</button>
        <p className="font-semibold">{monthLabel(month, lang)}</p>
        <button type="button" onClick={() => shift(1)} disabled={month >= monthStart(new Date())} className="rounded-xl border border-line min-h-11 px-3 py-2 disabled:opacity-30" aria-label={t("Next month", "अगला महीना")}>›</button>
      </div>
      {error && <p className="mb-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {data.ashas.map((asha) => {
        const mine = lines.filter((l) => l.asha_id === asha.id);
        const sum = (st: string) => mine.filter((l) => l.status === st).reduce((s, l) => s + l.amount_inr, 0);
        const pending = mine.filter((l) => l.status === "logged");
        return (
          <section key={asha.id} className="mb-4 card p-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{asha.name}</p>
              <p className="text-sm">
                <span className="font-semibold text-brand-800">₹{sum("verified")}</span> {t("verified", "सही")} · ₹{sum("logged")} {t("to check", "जाँचना बाकी")}
                {sum("rejected") ? ` · ₹${sum("rejected")} ${t("rejected", "अस्वीकार")}` : ""}
              </p>
            </div>
            {pending.length > 1 && (
              <button type="button" disabled={!!busy} onClick={() => act(pending.map((p) => p.id), "verified")} className="mt-2 rounded-xl bg-brand-700 min-h-11 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {t(`Verify all ${pending.length}`, `सभी ${pending.length} सही करें`)}
              </button>
            )}
            {mine.length === 0 && <p className="mt-2 text-sm text-ink-soft">{t("No activities logged this month.", "इस महीने कुछ दर्ज नहीं।")}</p>}
            <ul className="mt-2 divide-y divide-slate-100">
              {mine.map((l) => {
                const sub = l.submission_id ? subsById.get(l.submission_id) : undefined;
                const who = sub?.member_id ? data.people.get(sub.member_id)?.name : null;
                return (
                  <li key={l.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="block font-medium">{lang === "hi" ? RATE_HI[l.activity_code] ?? l.description : l.description}</span>
                      <span className="block text-xs text-ink-faint">
                        {who ?? ""} · {new Date(l.created_at).toLocaleDateString("en-IN")}
                        {sub && sub.status !== "verified" ? ` · ${t(`form ${sub.status}`, `फ़ॉर्म: ${sub.status === "returned" ? "लौटाया" : "जाँच बाकी"}`)}` : ""}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="font-semibold">₹{l.amount_inr}</span>
                      {l.status === "logged" ? (
                        <>
                          <button type="button" disabled={!!busy} onClick={() => act([l.id], "verified")} className="rounded-md bg-brand-700 px-2 py-1 text-xs font-semibold text-white" aria-label={t("Verify", "सही करें")}>✓</button>
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => {
                              const reason = window.prompt(t("Why reject this line?", "यह लाइन क्यों अस्वीकार करें?"));
                              if (reason) void act([l.id], "rejected", reason);
                            }}
                            className="rounded-md border border-red-400 px-2 py-1 text-xs font-semibold text-red-700"
                            aria-label={t("Reject", "अस्वीकार करें")}
                          >
                            ✕
                          </button>
                        </>
                      ) : (
                        <span className={`rounded-full px-2 py-0.5 text-xs ${l.status === "verified" ? "bg-brand-100 text-brand-900" : "bg-red-100 text-red-800"}`}>{l.status === "verified" ? t("verified", "सही") : t("rejected", "अस्वीकार")}</span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** Download one form's submissions for a month as a spreadsheet (CSV, opens in Excel). */
export function ExportTab({ data, villageName }: { data: SupervisorData; villageName: string }) {
  const [code, setCode] = useState("F6");
  const [month, setMonth] = useState(() => localDateISO(new Date()).slice(0, 7));
  const { t, pick } = useLang();
  const subs = data.submissions.filter((s) => s.form_code === code && (s.submitted_at ?? "").slice(0, 7) === month);

  const download = () => {
    const rows = exportRows(
      code,
      subs.map((s) => ({
        submitted_at: s.submitted_at,
        visit_label: s.visit_label,
        risk_level: s.risk_level,
        status: s.status,
        data: s.data,
        ashaName: data.ashas.find((a) => a.id === s.asha_id)?.name ?? "",
        personName: s.member_id ? data.people.get(s.member_id)?.name ?? "" : "",
        village: villageName,
      }))
    );
    const url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${code}-${month}-${villageName.replace(/\s+/g, "_")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="card p-4 shadow-sm">
      <label className="block">
        <span className="text-sm font-medium">{t("Form", "फ़ॉर्म")}</span>
        <select value={code} onChange={(e) => setCode(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-3">
          {FORMS.map((f) => (
            <option key={f.code} value={f.code}>
              {f.code} · {pick(f.title)}
            </option>
          ))}
        </select>
      </label>
      <label className="mt-3 block">
        <span className="text-sm font-medium">{t("Month", "महीना")}</span>
        <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="mt-1 w-full rounded-xl border border-line px-3 py-3" />
      </label>
      <p className="mt-3 text-sm text-ink-soft">{t(`${subs.length} submissions.`, `${subs.length} फ़ॉर्म।`)}</p>
      <button type="button" onClick={download} disabled={!subs.length} className="mt-3 w-full rounded-xl bg-brand-700 py-3 font-semibold text-white disabled:opacity-40">
        {t("Download spreadsheet (CSV)", "स्प्रेडशीट डाउनलोड करें (CSV)")}
      </button>
      <p className="mt-2 text-xs text-ink-faint">{t("One row per submission, one column per form field, ready to copy into RCH, NCD or other portals.", "हर फ़ॉर्म की एक पंक्ति, हर खाने का एक कॉलम; आरसीएच, एनसीडी या अन्य पोर्टल में कॉपी करने के लिए तैयार।")}</p>
    </div>
  );
}
