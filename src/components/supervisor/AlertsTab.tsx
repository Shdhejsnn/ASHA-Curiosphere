"use client";

import { useState } from "react";
import Link from "next/link";
import { memberUrl } from "@/lib/routes";
import { evaluateRules } from "@/rules/danger";
import { acknowledgeAlert, alertsForRole, closeAlert, isEscalated, type SupervisorData } from "@/lib/supervisor";
import type { AppUser, Role } from "@/lib/types";
import { useLang } from "@/lib/i18n";

const OUTCOMES = [
  ["reached_facility", "Reached facility", "अस्पताल पहुँचे"],
  ["admitted", "Admitted", "भर्ती"],
  ["treated_returned", "Treated and back home", "इलाज होकर घर लौटे"],
  ["resolved_at_home", "Resolved at home", "घर पर ठीक"],
  ["lost", "Lost to follow-up", "संपर्क टूटा"],
  ["died", "Died", "मृत्यु"],
] as const;

const DECISION: Record<string, { en: string; hi: string }> = {
  referred: { en: "ASHA referred", hi: "आशा ने रेफ़र किया" },
  already_at_facility: { en: "Already at facility", hi: "पहले से अस्पताल में" },
  refused: { en: "Family refused", hi: "परिवार ने मना किया" },
};

export function timeAgo(iso: string, now = Date.now(), lang: "en" | "hi" = "en"): string {
  const hi = lang === "hi";
  const min = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (min < 1) return hi ? "अभी" : "just now";
  if (min < 60) return hi ? `${min} मिनट पहले` : `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return hi ? `${h} घंटे पहले` : `${h} h ago`;
  return hi ? `${Math.round(h / 24)} दिन पहले` : `${Math.round(h / 24)} days ago`;
}

export function AlertsTab({ user, data, onChanged }: { user: AppUser; data: SupervisorData; onChanged: () => void }) {
  const role = user.role as Exclude<Role, "asha">;
  const [busy, setBusy] = useState<string | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t, pick, lang } = useLang();
  const now = Date.now();
  const subsById = new Map(data.submissions.map((s) => [s.id, s]));
  const ashaName = (id: string) => data.ashas.find((a) => a.id === id)?.name ?? t("ASHA", "आशा");
  const ashaPhone = (id: string) => data.ashas.find((a) => a.id === id)?.phone ?? null;

  const mine = alertsForRole(role, data.alerts, now);
  const open = mine
    .filter((a) => a.status !== "closed")
    .sort((a, b) => (a.level === b.level ? b.created_at.localeCompare(a.created_at) : a.level === "red" ? -1 : 1));
  const closed = mine.filter((a) => a.status === "closed");

  const act = async (id: string, fn: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  // Reasons in Hindi and English: stored on new alerts, rebuilt from the form for older ones.
  const reasonsOf = (a: SupervisorData["alerts"][number]) => {
    if (a.details?.length) return a.details;
    const sub = a.submission_id ? subsById.get(a.submission_id) : undefined;
    const person = a.member_id ? data.people.get(a.member_id) : undefined;
    if (!sub) return null;
    return evaluateRules(sub.form_code, sub.data, {
      member: person ? { ...person } : null,
      visit: sub.visit_label ?? undefined,
      today: sub.submitted_at ? new Date(sub.submitted_at) : new Date(),
    }).hits;
  };

  return (
    <div>
      {error && <p className="mb-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}
      {open.length === 0 && <p className="rounded-xl bg-white p-4 text-ink-soft">{t("No open alerts.", "कोई खुला अलर्ट नहीं।")}</p>}
      <ul className="space-y-3">
        {open.map((a) => {
          const person = a.member_id ? data.people.get(a.member_id) : undefined;
          const reasons = reasonsOf(a);
          const escalated = isEscalated(a, now);
          const red = a.level === "red";
          return (
            <li key={a.id} className={`rounded-xl border p-3 shadow-sm ${red ? "border-red-300 bg-red-50" : "border-saffron-400 bg-saffron-50"}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-xs font-bold uppercase tracking-wide ${red ? "text-red-800" : "text-saffron-700"}`}>
                    {red ? t("Danger", "ख़तरा") : t("High risk", "उच्च जोखिम")}
                    {escalated && ` · ${t("escalated to MO", "एमओ को भेजा गया")}`}
                    {a.status === "acknowledged" && ` · ${t("acknowledged", "देख लिया")}`}
                  </p>
                  <p className="text-lg font-semibold">
                    {a.member_id ? (
                      <Link href={memberUrl(a.member_id)} className="underline">
                        {person?.name ?? t("Person", "व्यक्ति")}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </p>
                  <p className="text-xs text-ink-soft">
                    {ashaName(a.asha_id)} · {timeAgo(a.created_at, now, lang)} · {a.form_code ?? ""}
                  </p>
                </div>
                {red && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${
                      a.referral_decision ? "bg-white text-ink" : "bg-red-700 text-white"
                    }`}
                  >
                    {a.referral_decision ? pick(DECISION[a.referral_decision]) || a.referral_decision : t("No referral yet", "अभी रेफ़रल नहीं")}
                  </span>
                )}
              </div>
              <ul className="mt-2 space-y-1 text-sm">
                {(reasons ?? [{ id: "x", reason: { en: a.reason, hi: "" }, action: { en: "", hi: "" } }]).map((h) => (
                  <li key={h.id + h.reason.en}>
                    <span className="font-medium">{pick(h.reason)}</span>
                    {h.action.en && <span className="block text-ink-soft">→ {pick(h.action)}</span>}
                  </li>
                ))}
              </ul>
              {a.referral_decision === "refused" && a.refusal_reason && <p className="mt-1 text-sm">{t("Refusal reason", "मना करने का कारण")}: “{a.refusal_reason}”</p>}
              {a.referral_facility && <p className="mt-1 text-sm">{t("Facility", "अस्पताल")}: {a.referral_facility}</p>}

              <div className="mt-3 flex flex-wrap gap-2">
                {(a.status === "open" || a.status === "escalated") && (
                  <button
                    type="button"
                    disabled={busy === a.id}
                    onClick={() => act(a.id, () => acknowledgeAlert(a.id, user.id))}
                    className="rounded-xl bg-slate-900 min-h-11 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {t("Acknowledge", "देख लिया")}
                  </button>
                )}
                {ashaPhone(a.asha_id) && (
                  <a href={`tel:${ashaPhone(a.asha_id)}`} className="rounded-xl border border-slate-400 bg-white min-h-11 px-3 py-2 text-sm">
                    {t("Call ASHA", "आशा को कॉल करें")}
                  </a>
                )}
                <button type="button" onClick={() => setClosing(closing === a.id ? null : a.id)} className="rounded-xl border border-slate-400 bg-white min-h-11 px-3 py-2 text-sm">
                  {t("Record outcome", "परिणाम दर्ज करें")}
                </button>
              </div>
              {closing === a.id && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {OUTCOMES.map(([value, en, hi]) => (
                    <button
                      key={value}
                      type="button"
                      disabled={busy === a.id}
                      onClick={() => act(a.id, () => closeAlert(a.id, user.id, value)).then(() => setClosing(null))}
                      className="rounded-xl border border-line bg-white px-2 py-2 text-left text-sm disabled:opacity-50"
                    >
                      {t(en, hi)}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {closed.length > 0 && (
        <div className="mt-6">
          <button type="button" onClick={() => setShowClosed((v) => !v)} className="text-sm font-medium text-brand-800 underline">
            {showClosed ? t(`Hide ${closed.length} closed`, `${closed.length} बंद छिपाएँ`) : t(`Show ${closed.length} closed`, `${closed.length} बंद दिखाएँ`)}
          </button>
          {showClosed && (
            <ul className="mt-2 space-y-1 text-sm text-ink-soft">
              {closed.map((a) => (
                <li key={a.id} className="rounded-xl bg-white p-2">
                  {(a.member_id && data.people.get(a.member_id)?.name) || "—"} · {a.reason} · {t("outcome", "परिणाम")}: {a.outcome ?? "—"}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
