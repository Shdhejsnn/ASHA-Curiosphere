"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadHousehold, loadMember, loadSubmissions, type HouseholdRow, type MemberRow, type SubmissionRow } from "@/lib/data";
import { getForm, missingRequired, outOfRange, visibleFields, visibleSections } from "@/forms/registry";
import { prefill } from "@/forms/prefill";
import { readBackText } from "@/forms/readback";
import type { FieldDef, FormContext, Values } from "@/forms/types";
import { submitForm } from "@/lib/submit";
import { speak } from "@/lib/speak";
import { FormRenderer, type FieldMeta } from "@/components/form/FormRenderer";
import { MicButton, VoiceStatus } from "@/components/voice/VoiceControls";
import { useVoiceFill, type VoiceApiResult } from "@/components/voice/useVoiceFill";
import { PageHeader } from "@/components/PageHeader";
import { alertUrl, householdUrl, memberUrl } from "@/lib/routes";
import type { AppUser } from "@/lib/types";

export default function FormPage() {
  return (
    <Suspense fallback={null}>
      <FormPageContent />
    </Suspense>
  );
}

function FormPageContent() {
  const router = useRouter();
  const search = useSearchParams();
  const code = search.get("code") ?? "";
  const form = getForm(code);
  const memberId = search.get("member");
  const householdId = search.get("household");
  const [visit, setVisit] = useState<string | undefined>(search.get("visit") ?? undefined);

  const [user, setUser] = useState<AppUser | null>(null);
  const [member, setMember] = useState<MemberRow | null>(null);
  const [household, setHousehold] = useState<HouseholdRow | null>(null);
  const [doneVisits, setDoneVisits] = useState<string[]>([]);
  const [earlier, setEarlier] = useState<SubmissionRow[]>([]);
  const [values, setValuesState] = useState<Values>({});
  const valuesRef = useRef<Values>({});
  const [meta, setMeta] = useState<Record<string, FieldMeta>>({});
  const transcripts = useRef<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setValues = useCallback((v: Values) => {
    valuesRef.current = v;
    setValuesState(v);
  }, []);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    setUser(session);
    if (!form) return;
    // Ignore results from a load that has been superseded (React runs effects
    // twice in development, and a slow first load must never overwrite what
    // the ASHA has already entered).
    let cancelled = false;
    (async () => {
      try {
        const m = memberId ? await loadMember(memberId) : null;
        const hId = householdId ?? m?.household_id ?? null;
        const h = hId && form.code === "F1" ? await loadHousehold(hId) : null;
        const subs = memberId ? await loadSubmissions({ memberId, formCode: form.code }) : [];
        if (cancelled) return;
        setMember(m);
        setHousehold(h);
        setDoneVisits(subs.map((s) => s.visit_label).filter((v): v is string => !!v));
        setEarlier(subs);
        setValues(prefill(form.code, { member: m, household: h }));
        setLoaded(true);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [form, memberId, householdId, router, setValues]);

  const ctx: FormContext = useMemo(() => ({ visit, member, today: new Date() }), [visit, member]);

  // Merge a voice result into the form. Repeat fields (members, babies) get the
  // spoken rows appended; everything else is set, and marked for the colours.
  const onVoiceResult = useCallback(
    (result: VoiceApiResult, focus?: string): Values => {
      if (!form) return valuesRef.current;
      if (result.transcript) transcripts.current.push(result.transcript);
      const next = { ...valuesRef.current };
      const repeatIds = new Set(form.sections.flatMap((s) => s.fields).filter((f) => f.type === "repeat").map((f) => f.id));
      for (const [id, value] of Object.entries(result.values)) {
        if (repeatIds.has(id) && Array.isArray(value)) {
          const existing = Array.isArray(next[id]) ? (next[id] as Values[]) : [];
          next[id] = [...existing.filter((r) => Object.keys(r).length > 0), ...(value as Values[])];
        } else {
          next[id] = value;
        }
      }
      setValues(next);
      setMeta((old) => {
        const m = { ...old };
        for (const id of Object.keys(result.values)) {
          const unsure = result.lowConfidence.includes(id) && id !== focus;
          m[id] = { source: "voice", confidence: unsure ? "low" : "high", evidence: result.evidence[id] };
        }
        return m;
      });
      setShowErrors(true);
      return next;
    },
    [form, setValues]
  );

  const onFieldEdit = useCallback(
    (id: string) =>
      setMeta((old) => {
        if (!(id in old)) return old;
        const m = { ...old };
        delete m[id];
        return m;
      }),
    []
  );
  const onConfirm = useCallback((id: string) => setMeta((old) => ({ ...old, [id]: { source: "confirmed" } })), []);

  const voice = useVoiceFill({
    form: form ?? { code: "", title: { en: "", hi: "" }, source: { name: "" }, subject: "asha", sections: [] },
    ctx,
    getValues: () => valuesRef.current,
    onResult: onVoiceResult,
  });

  if (!form) {
    return (
      <main className="mx-auto max-w-md p-4">
        <p>Unknown form {code}.</p>
      </main>
    );
  }

  const missing = loaded ? missingRequired(form, values, ctx) : [];
  const badRange = loaded ? outOfRange(form, values, ctx) : [];
  const visibleIds = new Set(visibleSections(form, values, ctx).flatMap((s) => visibleFields(s, values, ctx)).map((f) => f.id));
  const unsure = Object.entries(meta)
    .filter(([id, m]) => m.source === "voice" && m.confidence === "low" && visibleIds.has(id) && values[id] !== undefined)
    .map(([id]) => id);
  const fieldById = new Map<string, FieldDef>(form.sections.flatMap((s) => s.fields).map((f) => [f.id, f]));
  const labelFor = (id: string) => fieldById.get(id)?.label.en ?? id;
  const back = memberId ? memberUrl(memberId) : householdId ? householdUrl(householdId) : "/home";
  const needsVisit = !!form.visits && !visit;

  async function onSubmit() {
    if (!form || !user) return;
    setShowErrors(true);
    if (missing.length || badRange.length || unsure.length) {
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
        fieldMeta: meta,
        transcript: transcripts.current.length ? transcripts.current.join("\n") : null,
        earlier,
        household,
      });
      const earned = result.incentives.reduce((sum, r) => sum + r.amount, 0);
      if (result.risk.level === "red" && result.alertId) router.push(alertUrl(result.alertId, { sent: result.sent ? 1 : 0 }));
      else if (memberId) router.push(memberUrl(memberId, { saved: result.sent ? 1 : "phone", risk: result.risk.level, earned }));
      else if (result.householdId) router.push(householdUrl(result.householdId));
      else router.push(`/home?saved=${result.sent ? 1 : "phone"}&earned=${earned}`);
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
          {needsVisit && <p className="mt-2 text-sm text-red-700">Choose which visit this is. · कौन-सा भ्रमण है, चुनें।</p>}
        </div>
      )}

      {loaded && !needsVisit && (
        <VoiceStatus
          state={voice.state}
          onAnswer={(q) => void voice.start(q)}
          onStopAnswer={() => void voice.stop()}
          onSkip={voice.skip}
          onCancel={voice.cancel}
          onDismissError={voice.dismissError}
          onReadBack={() => {
            const text = readBackText(form.code, valuesRef.current, voice.state.filled, ctx);
            if (text) void speak(text);
          }}
          labelFor={labelFor}
        />
      )}

      {showErrors && (missing.length > 0 || badRange.length > 0 || unsure.length > 0) && voice.state.phase !== "recording" && (
        <div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {missing.length > 0 && (
            <p>
              <span className="font-semibold">Still empty · अभी खाली:</span> {missing.map((m) => m.label.en).join(", ")}
            </p>
          )}
          {unsure.length > 0 && (
            <p className="mt-1">
              <span className="font-semibold">Please check (yellow) · पीले वाले जाँचें:</span> {unsure.map(labelFor).join(", ")}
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

      {loaded && !needsVisit && (
        <FormRenderer
          form={form}
          values={values}
          onChange={setValues}
          ctx={ctx}
          showErrors={showErrors}
          meta={meta}
          onFieldEdit={onFieldEdit}
          onConfirm={onConfirm}
        />
      )}

      <p className="mt-6 text-xs text-slate-500">
        Official format:{" "}
        {form.source.url ? (
          <a className="underline" href={form.source.url} target="_blank" rel="noreferrer">
            {form.source.name}
          </a>
        ) : (
          form.source.name
        )}
      </p>

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto flex max-w-md gap-3">
          {loaded && !needsVisit && (
            <MicButton state={voice.state} onStart={() => void voice.start()} onStop={() => void voice.stop()} />
          )}
          <button
            type="button"
            onClick={onSubmit}
            disabled={!loaded || saving || needsVisit || voice.state.phase === "recording" || voice.state.phase === "processing"}
            className="flex-1 rounded-xl bg-teal-700 py-4 text-lg font-semibold text-white disabled:opacity-40"
          >
            {saving ? "Submitting…" : "Submit · जमा करें"}
          </button>
        </div>
      </div>
    </main>
  );
}
