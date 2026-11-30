"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadAlerts, loadMember, loadSubmissions, type AlertRow, type MemberRow, type SubmissionRow } from "@/lib/data";
import { describeAge, weeksPregnant } from "@/lib/age";
import { formsForMember, getForm } from "@/forms/registry";
import { PageHeader } from "@/components/PageHeader";
import { alertUrl, formUrl, householdUrl } from "@/lib/routes";
import { CalendarClock, ChevronRight, CircleCheck, ClipboardList, CloudOff, HeartPulse, RotateCcw, TriangleAlert } from "lucide-react";
import { Badge, EmptyState, ListSkeleton, Notice, SectionTitle } from "@/components/ui";
import { SayFormButton } from "@/components/voice/SayFormButton";
import { useLang } from "@/lib/i18n";

export default function MemberPage() {
  return (
    <Suspense fallback={null}>
      <MemberPageContent />
    </Suspense>
  );
}

function MemberPageContent() {
  const router = useRouter();
  const search = useSearchParams();
  const id = search.get("id") ?? "";
  const justSaved = search.get("saved");
  const savedRisk = search.get("risk");
  const earned = Number(search.get("earned") ?? 0);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [member, setMember] = useState<MemberRow | null>(null);
  const [history, setHistory] = useState<SubmissionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { t, pick, lang } = useLang();

  useEffect(() => {
    if (!loadSession()) {
      router.replace("/");
      return;
    }
    Promise.all([loadMember(id), loadSubmissions({ memberId: id }), loadAlerts({ memberId: id, openOnly: true })]).then(
      ([m, s, a]) => {
        setMember(m);
        setHistory(s);
        setAlerts(a);
      },
      (e: Error) => setError(e.message)
    );
  }, [id, router]);

  const today = new Date();
  const forms = member && member.residence_status !== "deceased" ? formsForMember(member, today) : [];
  const doneVisits = (code: string) => history.filter((s) => s.form_code === code && s.visit_label).map((s) => s.visit_label as string);

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-16">
      <PageHeader
        back={member ? householdUrl(member.household_id) : "/home"}
        title={t("Person", "व्यक्ति")}
        subtitle={t("Forms and history", "फ़ॉर्म और इतिहास")}
      />
      {justSaved && (
        <Notice tone="success" icon={<CircleCheck className="h-5 w-5" />} className="mb-4">
          <p className="font-semibold">
            {justSaved === "phone" ? t("Saved on the phone; it will be sent when there is network", "फ़ोन में सेव, नेटवर्क आने पर भेजा जाएगा") : t("Form submitted", "फ़ॉर्म जमा हो गया")}
          </p>
          {savedRisk === "amber" && <p className="mt-1 text-white/90">{t("Needs attention: see below.", "ध्यान देने वाली बात नीचे देखें।")}</p>}
          {earned > 0 && <p className="mt-1 text-white/90">{t("Incentive logged", "प्रोत्साहन राशि दर्ज")}: ₹{earned}</p>}
        </Notice>
      )}

      {member && (
        <section className="card mb-4 flex items-center gap-4 p-4">
          <span aria-hidden className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-xl font-extrabold ${member.is_pregnant ? "bg-pink-100 text-pink-700" : "bg-brand-100 text-brand-800"}`}>
            {member.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}
          </span>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold">{member.name}</p>
            <p className="text-sm text-ink-soft">
              {member.sex === "F" ? t("Female", "महिला") : member.sex === "M" ? t("Male", "पुरुष") : "—"} · {describeAge(member.date_of_birth, today, lang)}
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {member.is_pregnant && (
                <Badge tone="pink">
                  <HeartPulse className="h-3 w-3" aria-hidden /> {t("Pregnant", "गर्भवती")} {weeksPregnant(member.lmp_date, today) ?? "?"} {t("wk", "सप्ताह")}
                </Badge>
              )}
              {member.residence_status === "deceased" && <Badge>{t("Deceased", "मृत")}</Badge>}
              {history.length > 0 && <Badge tone="brand">{t(`${history.length} forms filled`, `${history.length} फ़ॉर्म भरे`)}</Badge>}
            </div>
          </div>
        </section>
      )}

      {alerts.length > 0 && (
        <section className="mb-4 space-y-2">
          {alerts.map((a) => (
            <Link
              key={a.id}
              href={alertUrl(a.id)}
              className={`flex items-start gap-3 rounded-[var(--radius-card)] p-4 shadow-sm transition active:scale-[0.99] ${a.level === "red" ? "bg-red-600 text-white" : "border border-saffron-400 bg-saffron-50 text-ink"}`}
            >
              <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="text-xs font-bold uppercase tracking-wider">
                  {a.level === "red" ? t("Danger", "ख़तरा") : t("High risk", "उच्च जोखिम")} · {new Date(a.created_at).toLocaleDateString("en-IN")}
                </span>
                <span className="block font-semibold">{a.details?.map((d) => pick(d.reason)).join("; ") || a.reason}</span>
                {a.details?.[0] && <span className="block text-sm opacity-90">→ {pick(a.details[0].action)}</span>}
                {a.level === "red" && !a.referral_decision && <span className="mt-1.5 inline-block rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">{t("Referral not recorded yet", "रेफ़रल अभी दर्ज नहीं")}</span>}
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 opacity-80" aria-hidden />
            </Link>
          ))}
        </section>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
      {!member && !error && <ListSkeleton rows={4} />}

      {member && (
        <>
          {forms.length > 0 && <SayFormButton forms={forms} memberId={member.id} />}
          <SectionTitle en="Forms for this person" hi="इनके फ़ॉर्म" />
          {forms.length === 0 && <p className="text-ink-soft">{t("No forms apply.", "कोई फ़ॉर्म लागू नहीं।")}</p>}
          <ul className="space-y-2">
            {forms.map((form) => {
              const done = doneVisits(form.code);
              const visit = form.suggestVisit?.(member, today, done);
              const href = formUrl(form.code, { member: member.id, visit });
              const visitLabel = form.visits?.find((v) => v.value === visit)?.label;
              return (
                <li key={form.code}>
                  <Link href={href} className="card flex min-h-16 items-center gap-3 p-3 transition active:scale-[0.99]">
                    <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-sm font-bold text-brand-700">
                      {form.code}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{pick(form.title)}</span>
                      {visitLabel && (
                        <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800">
                          <CalendarClock className="h-3 w-3" aria-hidden /> {t("Next", "अगला")}: {pick(visitLabel)}
                        </span>
                      )}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-ink-faint" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="mt-8">
            <SectionTitle en="Submitted" hi="जमा किए गए" />
          </div>
          {history.length === 0 && <EmptyState icon={<ClipboardList className="h-6 w-6" />} en="Nothing yet" hi="अभी कुछ नहीं" />}
          <ol className="relative space-y-3 border-l-2 border-line pl-5">
            {history.map((s) => {
              const form = getForm(s.form_code);
              const visit = form?.visits?.find((v) => v.value === s.visit_label)?.label;
              const dot = s.risk_level === "red" ? "bg-red-600" : s.risk_level === "amber" ? "bg-saffron-500" : "bg-brand-500";
              return (
                <li key={s.id} className="relative">
                  <span aria-hidden className={`absolute -left-[27px] top-4 h-3 w-3 rounded-full ring-4 ring-canvas ${dot}`} />
                  <div className="card p-3 text-sm">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        {form ? pick(form.title) : s.form_code}
                        {visit ? ` · ${pick(visit)}` : ""}
                      </span>
                      {s.risk_level && s.risk_level !== "green" && (
                        <Badge tone={s.risk_level === "red" ? "red" : "amber"}>
                          <TriangleAlert className="h-3 w-3" aria-hidden />
                          {s.risk_level === "red" ? t("Danger", "ख़तरा") : t("High risk", "उच्च जोखिम")}
                        </Badge>
                      )}
                    </span>
                    <span className="mt-0.5 block text-ink-faint">
                      {s.submitted_at ? new Date(s.submitted_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : t("draft", "ड्राफ़्ट")} · {t(`${Object.keys(s.data).length} fields`, `${Object.keys(s.data).length} खाने`)}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {s._pending && (
                        <Badge>
                          <CloudOff className="h-3 w-3" aria-hidden /> {t("on the phone, not sent yet", "फ़ोन में, अभी नहीं भेजा")}
                        </Badge>
                      )}
                      {s.status === "verified" && (
                        <Badge tone="brand">
                          <CircleCheck className="h-3 w-3" aria-hidden /> {t("verified", "जाँचा गया")}
                        </Badge>
                      )}
                      {s.status === "returned" && (
                        <Badge tone="amber">
                          <RotateCcw className="h-3 w-3" aria-hidden /> {t("returned", "लौटाया गया")}
                        </Badge>
                      )}
                    </span>
                    {s.status === "returned" && s.review_note && (
                      <span className="mt-2 block rounded-xl bg-saffron-50 p-2.5 text-saffron-700">
                        {t(`Supervisor: “${s.review_note}”. Fill the form again with the correction.`, `पर्यवेक्षक: “${s.review_note}”। सुधार के साथ फ़ॉर्म फिर से भरें।`)}
                      </span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </main>
  );
}
