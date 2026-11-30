"use client";

import { use, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadHousehold, loadMember, loadSubmissions, type HouseholdRow, type MemberRow } from "@/lib/data";
import { getForm, missingRequired, outOfRange } from "@/forms/registry";
import { prefill } from "@/forms/prefill";
import type { FormContext, Values } from "@/forms/types";
import { submitForm } from "@/lib/submit";
import { FormRenderer } from "@/components/form/FormRenderer";
import { PageHeader } from "@/components/PageHeader";
import type { AppUser } from "@/lib/types";

export default function FormPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const form = getForm(code);
  const router = useRouter();
  const search = useSearchParams();
  const memberId = search.get("member");
  const householdId = search.get("household");
  const [visit, setVisit] = useState<string | undefined>(search.get("visit") ?? undefined);

  const [user, setUser] = useState<AppUser | null>(null);
  const [member, setMember] = useState<MemberRow | null>(null);
  const [household, setHousehold] = useState<HouseholdRow | null>(null);
  const [doneVisits, setDoneVisits] = useState<string[]>([]);
  const [values, setValues] = useState<Values>({});
  const [loaded, setLoaded] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    setUser(session);
    if (!form) return;
    (async () => {
      try {
        const m = memberId ? await loadMember(memberId) : null;
        const hId = householdId ?? m?.household_id ?? null;
        const h = hId && form.code === "F1" ? await loadHousehold(hId) : null;
        const subs = memberId ? await loadSubmissions({ memberId, formCode: form.code }) : [];
        setMember(m);
        setHousehold(h);
        setDoneVisits(subs.map((s) => s.visit_label).filter((v): v is string => !!v));
        setValues(prefill(form.code, { member: m, household: h }));
        setLoaded(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    })();
  }, [form, memberId, householdId, router]);

  const ctx: FormContext = useMemo(() => ({ visit, member, today: new Date() }), [visit, member]);

  if (!form) {
    return (
      <main className="mx-auto max-w-md p-4">
        <p>Unknown form {code}.</p>
      </main>
    );
  }

  const missing = loaded ? missingRequired(form, values, ctx) : [];
  const badRange = loaded ? outOfRange(form, values, ctx) : [];
  const back = memberId ? `/member/${memberId}` : householdId ? `/household/${householdId}` : "/home";

  async function onSubmit() {
    if (!form || !user) return;
    setShowErrors(true);
    if (missing.length || badRange.length) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await submitForm({
        form,
        values,
        ctx,
        ashaId: user.id,
        villageId: user.village_id ?? "",
        memberId,
        householdId: householdId ?? member?.household_id ?? null,
      });
      if (memberId) router.push(`/member/${memberId}?saved=1`);
      else if (result.householdId) router.push(`/household/${result.householdId}`);
      else router.push("/home?saved=1");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  }

  const subject = member?.name ?? (household ? `${household.household_no}. ${household.head_name}` : form.subject === "household" ? "New household" : user?.name);

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-32">
      <PageHeader back={back} title={form.title.en} subtitle={`${form.title.hi}${subject ? ` · ${subject}` : ""}`} />

      {form.visits && (
        <div className="mb-4">
          <p className="mb-1.5 font-medium">Visit · भ्रमण</p>
          <div className="flex flex-wrap gap-2">
            {form.visits.map((v) => {
              const on = visit === v.value;
              const done = doneVisits.includes(v.value);
              return (
                <button
                  key={v.value}
                  type="button"
                  onClick={() => setVisit(v.value)}
                  className={`rounded-full border px-3 py-2 text-sm ${on ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white"}`}
                >
                  {v.label.en}
                  {done ? " ✓" : ""}
                </button>
              );
            })}
          </div>
          {!visit && <p className="mt-2 text-sm text-red-700">Choose which visit this is. · कौन-सा भ्रमण है, चुनें।</p>}
        </div>
      )}

      {showErrors && (missing.length > 0 || badRange.length > 0) && (
        <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {missing.length > 0 && (
            <p>
              <span className="font-semibold">Still empty · अभी खाली:</span> {missing.map((m) => m.label.en).join(", ")}
            </p>
          )}
          {badRange.length > 0 && (
            <p className="mt-1">
              <span className="font-semibold">Check value · मान जाँचें:</span>{" "}
              {badRange.map((m) => `${m.label.en} (${m.min}-${m.max}${m.unit ? ` ${m.unit}` : ""})`).join(", ")}
            </p>
          )}
        </div>
      )}

      {error && <p className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-red-900">{error}</p>}
      {!loaded && !error && <p className="text-slate-500">Loading…</p>}

      {loaded && (!form.visits || visit) && (
        <FormRenderer form={form} values={values} onChange={setValues} ctx={ctx} showErrors={showErrors} />
      )}

      <p className="mt-6 text-xs text-slate-500">
        Official format: {form.source.url ? <a className="underline" href={form.source.url} target="_blank" rel="noreferrer">{form.source.name}</a> : form.source.name}
      </p>

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-md gap-3">
          <button
            type="button"
            onClick={onSubmit}
            disabled={!loaded || saving || (!!form.visits && !visit)}
            className="flex-1 rounded-xl bg-teal-700 py-4 text-lg font-semibold text-white disabled:opacity-40"
          >
            {saving ? "Submitting…" : "Submit · जमा करें"}
          </button>
        </div>
      </div>
    </main>
  );
}
