"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadMember, loadSubmissions, type MemberRow, type SubmissionRow } from "@/lib/data";
import { describeAge, weeksPregnant } from "@/lib/age";
import { formsForMember, getForm } from "@/forms/registry";
import { PageHeader } from "@/components/PageHeader";

export default function MemberPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const justSaved = useSearchParams().get("saved");
  const [member, setMember] = useState<MemberRow | null>(null);
  const [history, setHistory] = useState<SubmissionRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loadSession()) {
      router.replace("/");
      return;
    }
    Promise.all([loadMember(id), loadSubmissions({ memberId: id })]).then(
      ([m, s]) => {
        setMember(m);
        setHistory(s);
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
        back={member ? `/household/${member.household_id}` : "/home"}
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
        <p role="status" className="mb-4 rounded-xl bg-teal-700 p-3 font-medium text-white">
          Form submitted · फ़ॉर्म जमा हो गया
        </p>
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
              const href = `/form/${form.code}?member=${member.id}${visit ? `&visit=${visit}` : ""}`;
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
                  <span className="font-medium">
                    {form?.title.en ?? s.form_code}
                    {visit ? ` · ${visit}` : ""}
                  </span>
                  <span className="block text-slate-500">
                    {s.submitted_at ? new Date(s.submitted_at).toLocaleString("en-IN") : "draft"} · {Object.keys(s.data).length} fields
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
