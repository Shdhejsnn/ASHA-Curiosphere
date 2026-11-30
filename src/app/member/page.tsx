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
        title={member?.name ?? "Person"}
        subtitle={
          member
            ? `${member.sex ?? "?"}, ${describeAge(member.date_of_birth)}${
                member.is_pregnant ? ` · pregnant ${weeksPregnant(member.lmp_date, today) ?? "?"} weeks` : ""
              }`
            : undefined
        }
      />
      {justSaved && (
        <div role="status" className="mb-4 rounded-xl bg-teal-700 p-3 text-white">
          <p className="font-medium">
            {justSaved === "phone" ? "Saved on the phone; it will be sent when there is network · फ़ोन में सेव, नेटवर्क आने पर भेजा जाएगा" : "Form submitted · फ़ॉर्म जमा हो गया"}
          </p>
          {savedRisk === "amber" && <p className="mt-1 text-sm">Needs attention: see below. · ध्यान देने वाली बात नीचे देखें।</p>}
          {earned > 0 && <p className="mt-1 text-sm">Incentive logged: ₹{earned} · प्रोत्साहन राशि दर्ज: ₹{earned}</p>}
        </div>
      )}

      {alerts.length > 0 && (
        <section className="mb-6 space-y-2">
          {alerts.map((a) => (
            <Link
              key={a.id}
              href={alertUrl(a.id)}
              className={`block rounded-xl p-3 ${a.level === "red" ? "bg-red-700 text-white" : "border border-amber-300 bg-amber-50 text-amber-950"}`}
            >
              <span className="text-xs font-semibold uppercase tracking-wide">
                {a.level === "red" ? "Danger · ख़तरा" : "High risk · उच्च जोखिम"} · {new Date(a.created_at).toLocaleDateString("en-IN")}
              </span>
              <span className="block font-medium">{a.details?.map((d) => d.reason.hi).join("; ") || a.reason}</span>
              {a.details?.[0] && <span className="block text-sm opacity-90">→ {a.details[0].action.hi}</span>}
              {a.level === "red" && !a.referral_decision && <span className="mt-1 block text-sm font-semibold">Referral not recorded yet · रेफ़रल अभी दर्ज नहीं</span>}
            </Link>
          ))}
        </section>
      )}
      {error && <p className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900">{error}</p>}

      {member && (
        <>
          <h2 className="mb-2 text-lg font-semibold">Forms for this person · इनके फ़ॉर्म</h2>
          {forms.length === 0 && <p className="text-slate-600">No forms apply.</p>}
          <ul className="space-y-2">
            {forms.map((form) => {
              const done = doneVisits(form.code);
              const visit = form.suggestVisit?.(member, today, done);
              const href = formUrl(form.code, { member: member.id, visit });
              const visitLabel = form.visits?.find((v) => v.value === visit)?.label;
              return (
                <li key={form.code}>
                  <Link href={href} className="block rounded-xl border border-slate-200 bg-white p-3 shadow-sm active:bg-teal-50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{form.title.en}</span>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{form.code}</span>
                    </span>
                    <span className="block text-sm text-slate-600">{form.title.hi}</span>
                    {visitLabel && (
                      <span className="mt-1 block text-sm font-medium text-teal-800">
                        Next: {visitLabel.en} · {visitLabel.hi}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>

          <h2 className="mb-2 mt-8 text-lg font-semibold">Submitted · जमा किए गए</h2>
          {history.length === 0 && <p className="text-slate-600">Nothing yet.</p>}
          <ul className="space-y-2">
            {history.map((s) => {
              const form = getForm(s.form_code);
              const visit = form?.visits?.find((v) => v.value === s.visit_label)?.label.en;
              return (
                <li key={s.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                  <span className="flex items-center justify-between gap-2">
                    <span className="font-medium">
                      {form?.title.en ?? s.form_code}
                      {visit ? ` · ${visit}` : ""}
                    </span>
                    {s.risk_level && s.risk_level !== "green" && (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${s.risk_level === "red" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"}`}>
                        {s.risk_level === "red" ? "Danger" : "High risk"}
                      </span>
                    )}
                  </span>
                  <span className="block text-slate-500">
                    {s.submitted_at ? new Date(s.submitted_at).toLocaleString("en-IN") : "draft"} · {Object.keys(s.data).length} fields
                    {s._pending && <span className="font-medium text-slate-700"> · ⏳ on the phone, not sent yet</span>}
                    {s.status === "verified" && <span className="font-medium text-teal-800"> · ✓ verified</span>}
                    {s.status === "returned" && <span className="font-medium text-amber-800"> · ↩ returned</span>}
                  </span>
                  {s.status === "returned" && s.review_note && (
                    <span className="mt-1 block rounded-lg bg-amber-50 p-2 text-amber-950">
                      Supervisor: “{s.review_note}” · fill the form again with the correction.
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
