"use client";

import { Ambulance, ArrowRight, Ban, Bell, Check, Hospital, Loader2, Phone, TriangleAlert, Volume2 } from "lucide-react";
import { Button, Notice, Skeleton } from "@/components/ui";
import { useLang } from "@/lib/i18n";
import { LangToggle } from "@/components/LangToggle";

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
  const { t, pick, lang } = useLang();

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

  // Say it out loud once, in the app's language.
  useEffect(() => {
    if (!alert || spoken.current) return;
    spoken.current = true;
    const hi = lang === "hi";
    const stop = hi ? "। " : ". ";
    const who = member?.name ? `${member.name}${stop}` : "";
    const head = red ? (hi ? "ख़तरा" : "Danger") : hi ? "ध्यान दें" : "Attention";
    const text = hits
      ? `${head}${stop}${who}${hits.map((h) => h.reason[lang]).join(stop)}${stop}${hits[0].action[lang]}`
      : `${head}${stop}${who}${alert.reason}`;
    void speak(text);
    // lang is read once per alert; switching language does not repeat it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alert, member, hits, red]);

  async function save() {
    if (!alert || !decision) return;
    if (decision === "refused" && !note.trim()) {
      setError(t("Please write why the family refused.", "परिवार ने मना क्यों किया, लिखें।"));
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
    <main className={`relative min-h-screen overflow-hidden px-4 pb-10 pt-6 ${red ? "bg-gradient-to-b from-red-600 via-red-700 to-red-900 text-white" : "bg-gradient-to-b from-saffron-100 to-saffron-50 text-ink"}`}>
      <div aria-hidden className={`absolute -right-24 -top-24 h-72 w-72 rounded-full blur-3xl ${red ? "bg-red-400/30" : "bg-saffron-400/30"}`} />
      <div className="relative mx-auto max-w-md">
        {error && <Notice tone="danger" className="mb-4 bg-white">{error}</Notice>}
        {!alert && !error && <Skeleton className="h-40 opacity-40" />}
        {alert && (
          <>
            <div className="flex items-center gap-3">
              <span className={`relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${red ? "bg-white text-red-700" : "bg-saffron-500 text-white"}`}>
                {red && <span aria-hidden className="absolute inset-0 animate-ping rounded-2xl bg-white/40 motion-reduce:animate-none" />}
                <TriangleAlert className="relative h-7 w-7" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold uppercase tracking-widest opacity-90">{red ? t("Danger", "ख़तरा") : t("Attention", "ध्यान दें")}</p>
                <h1 className="text-3xl font-extrabold leading-tight">{member?.name ?? t("Alert", "अलर्ट")}</h1>
              </div>
              <LangToggle tone={red ? "onDark" : "light"} />
            </div>

            <ul className="mt-6 space-y-3">
              {(hits ?? [{ id: "x", level: alert.level, reason: { en: alert.reason, hi: "" }, action: { en: "", hi: "" } }]).map((h) => (
                <li key={h.id + h.reason.en} className={`rounded-2xl p-4 backdrop-blur ${red ? "bg-white/12 ring-1 ring-white/25" : "bg-white/80 ring-1 ring-saffron-400/40"}`}>
                  <p className="text-xl font-bold leading-snug">{pick(h.reason)}</p>
                  {h.action.en && (
                    <p className={`mt-3 flex gap-2 rounded-xl p-3 font-semibold ${red ? "bg-white text-red-800" : "bg-saffron-50 text-ink"}`}>
                      <ArrowRight className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
                      <span>
                        {pick(h.action)}
                      </span>
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <a
                href="tel:108"
                className={`inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl text-lg font-bold shadow-lg active:scale-[0.98] ${red ? "bg-white text-red-700" : "bg-red-600 text-white"}`}
              >
                <Phone className="h-5 w-5" aria-hidden /> {t("Call 108", "108 पर कॉल")}
              </a>
              <button
                type="button"
                onClick={() => {
                  spoken.current = false;
                  setAlert({ ...alert });
                }}
                className={`inline-flex min-h-14 items-center justify-center gap-2 rounded-2xl text-lg font-semibold ring-2 active:scale-[0.98] ${red ? "ring-white/70" : "ring-ink/30"}`}
              >
                <Volume2 className="h-5 w-5" aria-hidden /> {t("Hear again", "फिर सुनें")}
              </button>
            </div>
            {village && (
              <p className="mt-3 flex items-center gap-1.5 text-sm opacity-90">
                <Hospital className="h-4 w-4 shrink-0" aria-hidden />
                {t("Nearest", "नज़दीकी")}: {village.phc} ({village.block}) · {t("Sub-centre", "उप-केंद्र")}: {village.sub_centre}
              </p>
            )}

            <section className="card mt-6 p-4 text-ink">
              <h2 className="text-lg font-bold">{t("What did you do?", "आपने क्या किया?")}</h2>
              <div className="mt-3 space-y-2" role="radiogroup" aria-label={t("What did you do?", "आपने क्या किया?")}>
                {(
                  [
                    ["referred", "Referred now", "अभी रेफ़र किया", Ambulance],
                    ["already_at_facility", "Already at a facility", "पहले से अस्पताल में", Hospital],
                    ["refused", "Family refused", "परिवार ने मना किया", Ban],
                  ] as [Decision, string, string, typeof Hospital][]
                ).map(([value, en, hi, Icon]) => {
                  const on = decision === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setDecision(value)}
                      className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border px-3 text-left transition ${on ? "border-brand-600 bg-brand-50 ring-2 ring-brand-500" : "border-line hover:bg-canvas"}`}
                    >
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${on ? "bg-brand-700 text-white" : "bg-canvas text-ink-soft"}`} aria-hidden>
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="font-semibold">{t(en, hi)}</span>
                    </button>
                  );
                })}
              </div>
              {decision && (
                <label className="mt-3 block">
                  <span className="text-sm font-semibold">
                    {decision === "refused" ? t("Why did they refuse? (required)", "मना क्यों किया? (ज़रूरी)") : t("Which facility?", "कौन-सा अस्पताल?")}
                  </span>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={decision === "refused" ? "" : village?.phc ?? ""}
                    className="mt-1 min-h-12 w-full rounded-xl border border-line px-3.5 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
                  />
                </label>
              )}
              <Button onClick={save} disabled={!decision || saving} size="lg" className="mt-4 w-full">
                {saving ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Check className="h-5 w-5" aria-hidden />}
                {saving ? t("Saving…", "सेव हो रहा है…") : t("Save", "सेव करें")}
              </Button>
              <p className="mt-3 flex items-center gap-1.5 text-xs text-ink-faint">
                <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden />
                {t("This alert appears on the ANM's dashboard.", "यह अलर्ट एएनएम के डैशबोर्ड पर दिखता है।")}
              </p>
            </section>
          </>
        )}
      </div>
    </main>
  );
}
