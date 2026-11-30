"use client";

import { useState } from "react";
import { getForm } from "@/forms/registry";
import { submissionSections } from "@/forms/display";
import { ROLE_FORMS, reviewSubmission, type SupervisorData } from "@/lib/supervisor";
import type { AppUser, Role } from "@/lib/types";
import { timeAgo } from "./AlertsTab";
import { useLang } from "@/lib/i18n";

type Meta = { source?: string; confidence?: string; evidence?: string };

/** Submitted forms waiting for the supervisor's check ("Supervisory check" column on the paper formats). */
export function ReviewTab({ user, data, onChanged }: { user: AppUser; data: SupervisorData; onChanged: () => void }) {
  const role = user.role as Exclude<Role, "asha">;
  const forms = ROLE_FORMS[role];
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const { t, pick, lang } = useLang();

  const mine = data.submissions.filter((s) => !forms || forms.includes(s.form_code));
  const pending = mine.filter((s) => s.status === "submitted");
  const done = mine.filter((s) => s.status === "verified" || s.status === "returned").slice(0, 30);
  const ashaName = (id: string) => data.ashas.find((a) => a.id === id)?.name ?? t("ASHA", "आशा");
  const personName = (id: string | null) => (id ? data.people.get(id)?.name ?? t("Person", "व्यक्ति") : t("Household / meeting", "घर / बैठक"));

  async function decide(id: string, decision: "verified" | "returned") {
    if (decision === "returned" && !note.trim()) {
      setError(t("Write what the ASHA should correct.", "आशा क्या सुधारे, लिखें।"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await reviewSubmission(id, user.id, decision, note.trim());
      setOpenId(null);
      setNote("");
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="mb-3 text-sm text-ink-soft">
        {t(`${pending.length} ${pending.length === 1 ? "form" : "forms"} to check`, `जाँचने के लिए ${pending.length} फ़ॉर्म`)}
        {forms ? ` (${forms.join(", ")})` : ""}.
      </p>
      {pending.length === 0 && <p className="rounded-xl bg-white p-4 text-ink-soft">{t("Nothing waiting.", "कुछ बाकी नहीं।")}</p>}
      <ul className="space-y-2">
        {pending.map((s) => {
          const form = getForm(s.form_code);
          const person = s.member_id ? data.people.get(s.member_id) : undefined;
          const isOpen = openId === s.id;
          const meta = (s.field_meta ?? {}) as Record<string, Meta>;
          const voiceCount = Object.values(meta).filter((m) => m.source === "voice" || m.source === "confirmed").length;
          return (
            <li key={s.id} className="card">
              <button type="button" onClick={() => { setOpenId(isOpen ? null : s.id); setNote(""); setError(null); }} className="w-full p-3 text-left" aria-expanded={isOpen}>
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{personName(s.member_id)}</span>
                  {s.risk_level && s.risk_level !== "green" && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.risk_level === "red" ? "bg-red-100 text-red-800" : "bg-saffron-100 text-saffron-700"}`}>
                      {s.risk_level === "red" ? t("Danger", "ख़तरा") : t("High risk", "उच्च जोखिम")}
                    </span>
                  )}
                </span>
                <span className="block text-sm text-ink-soft">
                  {form ? pick(form.title) : s.form_code}
                  {s.visit_label ? ` · ${pick(form?.visits?.find((v) => v.value === s.visit_label)?.label) || s.visit_label}` : ""}
                </span>
                <span className="block text-xs text-ink-faint">
                  {ashaName(s.asha_id)} · {s.submitted_at ? timeAgo(s.submitted_at, Date.now(), lang) : ""}
                  {voiceCount ? ` · ${t(`${voiceCount} fields by voice`, `${voiceCount} खाने आवाज़ से`)}` : ""}
                </span>
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 p-3">
                  {submissionSections(s.form_code, s.data, { visit: s.visit_label ?? undefined, member: person ? { ...person } : null, today: s.submitted_at ? new Date(s.submitted_at) : new Date() }, lang).map((sec) => (
                    <div key={sec.title.en} className="mb-3">
                      <p className="text-sm font-semibold">{pick(sec.title)}</p>
                      <dl className="mt-1 space-y-1 text-sm">
                        {sec.rows.map((r) => {
                          const m = meta[r.id];
                          return (
                            <div key={r.id} className="flex justify-between gap-3 border-b border-slate-50 py-1">
                              <dt className="text-ink-soft">{pick(r.label)}</dt>
                              <dd className="text-right font-medium">
                                {r.value}
                                {m?.source === "voice" && <span className="block text-xs font-normal text-emerald-700">{t("voice", "आवाज़")}{m.evidence ? `: “${m.evidence}”` : ""}</span>}
                                {m?.source === "confirmed" && <span className="block text-xs font-normal text-emerald-700">✓ {t("checked by ASHA", "आशा ने जाँचा")}</span>}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  ))}
                  {s.transcript && (
                    <details className="mb-3 text-sm">
                      <summary className="cursor-pointer font-medium">{t("What the ASHA said", "आशा ने क्या कहा")}</summary>
                      <p className="mt-1 whitespace-pre-wrap rounded-xl bg-canvas p-2">“{s.transcript}”</p>
                    </details>
                  )}
                  <label className="block text-sm">
                    <span className="font-medium">{t("Note to the ASHA (needed to return)", "आशा के लिए नोट (लौटाने के लिए ज़रूरी)")}</span>
                    <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-xl border border-line min-h-11 px-3 py-2" />
                  </label>
                  {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy} onClick={() => decide(s.id, "verified")} className="flex-1 rounded-xl bg-brand-700 py-2.5 font-semibold text-white disabled:opacity-50">
                      ✓ {t("Verify", "सही है")}
                    </button>
                    <button type="button" disabled={busy} onClick={() => decide(s.id, "returned")} className="flex-1 rounded-xl border border-amber-600 bg-saffron-50 py-2.5 font-semibold text-saffron-700 disabled:opacity-50">
                      ↩ {t("Return", "लौटाएँ")}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {done.length > 0 && (
        <div className="mt-6">
          <button type="button" onClick={() => setShowDone((v) => !v)} className="text-sm font-medium text-brand-800 underline">
            {showDone ? t("Hide recently checked", "हाल में जाँचे छिपाएँ") : t("Show recently checked", "हाल में जाँचे दिखाएँ")} ({done.length})
          </button>
          {showDone && (
            <ul className="mt-2 space-y-1 text-sm">
              {done.map((s) => (
                <li key={s.id} className="rounded-xl bg-white p-2">
                  {personName(s.member_id)} · {pick(getForm(s.form_code)?.title)} ·{" "}
                  <span className={s.status === "verified" ? "text-brand-800" : "text-saffron-700"}>{s.status === "verified" ? t("verified", "सही") : t("returned", "लौटाया")}</span>
                  {s.review_note ? ` · “${s.review_note}”` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
