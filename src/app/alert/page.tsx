"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadAlerts, loadMember, loadSubmission, loadVillage, type AlertRow, type MemberRow } from "@/lib/data";
import { saveReferral } from "@/lib/submit";
import { speak, stopSpeaking } from "@/lib/speak";
import type { Village } from "@/lib/types";
import { evaluateRules } from "@/rules/danger";
import { memberUrl } from "@/lib/routes";

type Decision = "referred" | "refused" | "already_at_facility";

export default function AlertPage() {
  return (
    <Suspense fallback={null}>
      <AlertPageContent />
    </Suspense>
  );
}

function AlertPageContent() {
  const search = useSearchParams();
  const id = search.get("id") ?? "";
  const formSent = search.get("sent") !== "0";
  const router = useRouter();
  const [alert, setAlert] = useState<AlertRow | null>(null);
  const [member, setMember] = useState<MemberRow | null>(null);
  const [village, setVillage] = useState<Village | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const spoken = useRef(false);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    (async () => {
      try {
        const [a] = await loadAlerts({ id });
        if (!a) throw new Error("Alert not found.");
        const m = a.member_id ? await loadMember(a.member_id) : null;
        // Older databases store only the English reason: rebuild the full
        // reasons and actions (Hindi too) from the submitted form.
        if (!a.details?.length && a.submission_id) {
          const sub = await loadSubmission(a.submission_id);
          if (sub) {
            const r = evaluateRules(sub.form_code, sub.data, {
              member: m,
              visit: sub.visit_label ?? undefined,
              today: sub.submitted_at ? new Date(sub.submitted_at) : new Date(),
            });
            a.details = r.hits;
          }
        }
        setAlert(a);
        setMember(m);
        if (session.village_id) {
          const v = await loadVillage(session.village_id, session.role === "asha" ? session.id : undefined).catch(() => null);
          setVillage(v?.village ?? null);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => stopSpeaking();
  }, [id, router]);

  const hits = alert?.details?.length ? alert.details : null;
  const red = alert?.level === "red";

  // Say it out loud once, in Hindi.
  useEffect(() => {
    if (!alert || spoken.current) return;
    spoken.current = true;
    const who = member?.name ? `${member.name}। ` : "";
    const text = hits
      ? `${red ? "ख़तरा।" : "ध्यान दें।"} ${who}${hits.map((h) => h.reason.hi).join("। ")}। ${hits[0].action.hi}`
      : `${red ? "ख़तरा।" : "ध्यान दें।"} ${who}${alert.reason}`;
    void speak(text);
  }, [alert, member, hits, red]);

  async function save() {
    if (!alert || !decision) return;
    if (decision === "refused" && !note.trim()) {
      setError("Please write why the family refused. · परिवार ने मना क्यों किया, लिखें।");
      return;
    }
    setSaving(true);
    setError(null);
    const session = loadSession();
    let sent = true;
    try {
      ({ sent } = await saveReferral(session?.id ?? alert.asha_id, session?.village_id ?? "", alert.id, {
        referral_decision: decision,
        refusal_reason: decision === "refused" ? note.trim() : null,
        referral_facility: decision !== "refused" ? note.trim() || village?.phc || null : null,
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
      return;
    }
    stopSpeaking();
    // "phone" = saved on the phone only; it is sent when the network returns.
    const saved = sent && formSent ? 1 : "phone";
    router.push(alert.member_id ? memberUrl(alert.member_id, { saved, risk: alert.level }) : "/home");
  }

  return (
    <main className={`min-h-screen px-4 pb-10 pt-6 ${red ? "bg-red-700 text-white" : "bg-amber-100 text-amber-950"}`}>
      <div className="mx-auto max-w-md">
        {error && <p className="mb-4 rounded-xl bg-white p-3 text-red-900">{error}</p>}
        {alert && (
          <>
            <p className="text-sm font-semibold uppercase tracking-widest opacity-90">{red ? "Danger · ख़तरा" : "Attention · ध्यान दें"}</p>
            <h1 className="mt-1 text-3xl font-bold">{member?.name ?? "Alert"}</h1>

            <ul className="mt-5 space-y-3">
              {(hits ?? [{ id: "x", level: alert.level, reason: { en: alert.reason, hi: "" }, action: { en: "", hi: "" } }]).map((h) => (
                <li key={h.id + h.reason.en} className={`rounded-xl p-4 ${red ? "bg-red-800/70" : "bg-white/70"}`}>
                  <p className="text-lg font-semibold">{h.reason.hi || h.reason.en}</p>
                  {h.reason.hi && <p className="text-sm opacity-90">{h.reason.en}</p>}
                  {h.action.en && (
                    <p className="mt-2 font-medium">
                      → {h.action.hi} <span className="block text-sm font-normal opacity-90">{h.action.en}</span>
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <a href="tel:108" className={`rounded-xl py-4 text-center text-lg font-bold ${red ? "bg-white text-red-800" : "bg-red-700 text-white"}`}>
                📞 Call 108
              </a>
              <button
                type="button"
                onClick={() => {
                  spoken.current = false;
                  setAlert({ ...alert });
                }}
                className={`rounded-xl border-2 py-4 text-lg font-semibold ${red ? "border-white" : "border-amber-900"}`}
              >
                🔊 Hear again
              </button>
            </div>
            {village && (
              <p className="mt-3 text-sm opacity-90">
                Nearest: {village.phc} ({village.block}) · Sub-centre: {village.sub_centre}
              </p>
            )}

            <section className={`mt-6 rounded-xl p-4 ${red ? "bg-white text-slate-900" : "bg-white"}`}>
              <h2 className="text-lg font-semibold">What did you do? · आपने क्या किया?</h2>
              <div className="mt-3 space-y-2">
                {(
                  [
                    ["referred", "Referred now", "अभी रेफ़र किया"],
                    ["already_at_facility", "Already at a facility", "पहले से अस्पताल में"],
                    ["refused", "Family refused", "परिवार ने मना किया"],
                  ] as [Decision, string, string][]
                ).map(([value, en, hi]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setDecision(value)}
                    aria-pressed={decision === value}
                    className={`block w-full rounded-lg border px-3 py-3 text-left ${decision === value ? "border-teal-700 bg-teal-50 ring-1 ring-teal-700" : "border-slate-300"}`}
                  >
                    <span className="font-medium">{en}</span> · {hi}
                  </button>
                ))}
              </div>
              {decision && (
                <label className="mt-3 block">
                  <span className="text-sm font-medium">
                    {decision === "refused" ? "Why did they refuse? (required) · मना क्यों किया? (ज़रूरी)" : "Which facility? · कौन-सा अस्पताल?"}
                  </span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={decision === "refused" ? "" : village?.phc ?? ""}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-3"
                  />
                </label>
              )}
              <button
                type="button"
                onClick={save}
                disabled={!decision || saving}
                className="mt-4 w-full rounded-xl bg-teal-700 py-4 text-lg font-semibold text-white disabled:opacity-40"
              >
                {saving ? "Saving…" : "Save · सेव करें"}
              </button>
              <p className="mt-2 text-xs text-slate-500">This alert appears on the ANM&apos;s dashboard. · यह अलर्ट एएनएम के डैशबोर्ड पर दिखता है।</p>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
