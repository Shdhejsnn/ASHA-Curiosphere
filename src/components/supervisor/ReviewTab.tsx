"use client";

import { useState } from "react";
import { getForm } from "@/forms/registry";
import { submissionSections } from "@/forms/display";
import { ROLE_FORMS, reviewSubmission, type SupervisorData } from "@/lib/supervisor";
import type { AppUser, Role } from "@/lib/types";
import { timeAgo } from "./AlertsTab";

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

  const mine = data.submissions.filter((s) => !forms || forms.includes(s.form_code));
  const pending = mine.filter((s) => s.status === "submitted");
  const done = mine.filter((s) => s.status === "verified" || s.status === "returned").slice(0, 30);
  const ashaName = (id: string) => data.ashas.find((a) => a.id === id)?.name ?? "ASHA";
  const personName = (id: string | null) => (id ? data.people.get(id)?.name ?? "Person" : "Household / meeting");

  async function decide(id: string, decision: "verified" | "returned") {
    if (decision === "returned" && !note.trim()) {
      setError("Write what the ASHA should correct. · आशा क्या सुधारे, लिखें।");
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
      <p className="mb-3 text-sm text-slate-600">
        {pending.length} {pending.length === 1 ? "form" : "forms"} to check{forms ? ` (${forms.join(", ")})` : ""}.
      </p>
      {pending.length === 0 && <p className="rounded-xl bg-white p-4 text-slate-600">Nothing waiting. · कुछ बाकी नहीं।</p>}
      <ul className="space-y-2">
        {pending.map((s) => {
          const form = getForm(s.form_code);
          const person = s.member_id ? data.people.get(s.member_id) : undefined;
          const isOpen = openId === s.id;
          const meta = (s.field_meta ?? {}) as Record<string, Meta>;
          const voiceCount = Object.values(meta).filter((m) => m.source === "voice" || m.source === "confirmed").length;
          return (
            <li key={s.id} className="rounded-xl border border-slate-200 bg-white shadow-sm">
              <button type="button" onClick={() => { setOpenId(isOpen ? null : s.id); setNote(""); setError(null); }} className="w-full p-3 text-left" aria-expanded={isOpen}>
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{personName(s.member_id)}</span>
                  {s.risk_level && s.risk_level !== "green" && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.risk_level === "red" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>
                      {s.risk_level === "red" ? "Danger" : "High risk"}
                    </span>
                  )}
                </span>
                <span className="block text-sm text-slate-600">
                  {form?.title.en ?? s.form_code}
                  {s.visit_label ? ` · ${form?.visits?.find((v) => v.value === s.visit_label)?.label.en ?? s.visit_label}` : ""}
                </span>
                <span className="block text-xs text-slate-500">
                  {ashaName(s.asha_id)} · {s.submitted_at ? timeAgo(s.submitted_at) : ""}
                  {voiceCount ? ` · ${voiceCount} fields by voice` : ""}
                </span>
              </button>
              {isOpen && (
                <div className="border-t border-slate-100 p-3">
                  {submissionSections(s.form_code, s.data, { visit: s.visit_label ?? undefined, member: person ? { ...person } : null, today: s.submitted_at ? new Date(s.submitted_at) : new Date() }).map((sec) => (
                    <div key={sec.title.en} className="mb-3">
                      <p className="text-sm font-semibold">{sec.title.en}</p>
                      <dl className="mt-1 space-y-1 text-sm">
                        {sec.rows.map((r) => {
                          const m = meta[r.id];
                          return (
                            <div key={r.id} className="flex justify-between gap-3 border-b border-slate-50 py-1">
                              <dt className="text-slate-600">{r.label.en}</dt>
                              <dd className="text-right font-medium">
                                {r.value}
                                {m?.source === "voice" && <span className="block text-xs font-normal text-emerald-700">🎤 voice{m.evidence ? `: “${m.evidence}”` : ""}</span>}
                                {m?.source === "confirmed" && <span className="block text-xs font-normal text-emerald-700">✓ checked by ASHA</span>}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  ))}
                  {s.transcript && (
                    <details className="mb-3 text-sm">
                      <summary className="cursor-pointer font-medium">What the ASHA said</summary>
                      <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-2">“{s.transcript}”</p>
                    </details>
                  )}
                  <label className="block text-sm">
                    <span className="font-medium">Note to the ASHA (needed to return)</span>
                    <input value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
                  </label>
                  {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
                  <div className="mt-3 flex gap-2">
                    <button type="button" disabled={busy} onClick={() => decide(s.id, "verified")} className="flex-1 rounded-lg bg-teal-700 py-2.5 font-semibold text-white disabled:opacity-50">
                      ✓ Verify
                    </button>
                    <button type="button" disabled={busy} onClick={() => decide(s.id, "returned")} className="flex-1 rounded-lg border border-amber-600 bg-amber-50 py-2.5 font-semibold text-amber-900 disabled:opacity-50">
                      ↩ Return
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
          <button type="button" onClick={() => setShowDone((v) => !v)} className="text-sm font-medium text-teal-800 underline">
            {showDone ? "Hide" : "Show"} recently checked ({done.length})
          </button>
          {showDone && (
            <ul className="mt-2 space-y-1 text-sm">
              {done.map((s) => (
                <li key={s.id} className="rounded-lg bg-white p-2">
                  {personName(s.member_id)} · {getForm(s.form_code)?.title.en} ·{" "}
                  <span className={s.status === "verified" ? "text-teal-800" : "text-amber-800"}>{s.status}</span>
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
