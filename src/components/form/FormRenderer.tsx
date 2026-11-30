"use client";

import { memo } from "react";
import { visibleFields, visibleSections, isEmpty } from "@/forms/registry";
import type { FieldDef, FormContext, FormDef, Values } from "@/forms/types";
import { FieldInput, FieldLabel } from "./FieldInput";
import { Check, CircleAlert, CircleCheck, CircleHelp, Info, Mic, Plus, Trash2 } from "lucide-react";

/** How a field got its value; drives the green / yellow / red marking. */
export type FieldMeta =
  | { source: "voice"; confidence: "high" | "low"; evidence?: string }
  | { source: "confirmed" };

interface Props {
  form: FormDef;
  values: Values;
  onChange: (values: Values) => void;
  ctx: FormContext;
  /** Show required-but-empty fields in red (after a Submit attempt or a voice pass). */
  showErrors: boolean;
  meta?: Record<string, FieldMeta>;
  /** Called when she edits a field by hand (clears its voice marking). */
  onFieldEdit?: (id: string) => void;
  /** Called when she taps "Correct" on an unsure voice value. */
  onConfirm?: (id: string) => void;
}

function statusOf(field: FieldDef, value: unknown, meta: FieldMeta | undefined, showErrors: boolean) {
  if (meta?.source === "voice" && !isEmpty(value)) return meta.confidence === "low" ? "unsure" : "voice";
  if (meta?.source === "confirmed" && !isEmpty(value)) return "confirmed";
  if (showErrors && field.required && isEmpty(value)) return "missing";
  return "plain";
}

const FRAME: Record<string, string> = {
  voice: "-mx-2 rounded-2xl bg-brand-50/70 p-2 ring-1 ring-brand-200",
  confirmed: "-mx-2 rounded-2xl bg-brand-50/70 p-2 ring-1 ring-brand-200",
  unsure: "-mx-2 rounded-2xl bg-saffron-50 p-2 ring-2 ring-saffron-400",
  missing: "-mx-2 rounded-2xl bg-red-50/60 p-2 ring-1 ring-red-300",
  plain: "",
};

// Memoised: the voice status changes many times a second while recording, and the
// form (which can be long) should not re-draw unless its own props change.
export const FormRenderer = memo(function FormRenderer({ form, values, onChange, ctx, showErrors, meta = NO_META, onFieldEdit, onConfirm }: Props) {
  const set = (id: string, v: unknown) => {
    const next = { ...values };
    if (v === undefined) delete next[id];
    else next[id] = v;
    onChange(next);
    onFieldEdit?.(id);
  };

  return (
    <div className="space-y-4">
      {visibleSections(form, values, ctx).map((section, si) => (
        <section key={section.id} className="card p-4">
          <div className="flex items-start gap-3">
            <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-700 text-sm font-bold text-white">
              {si + 1}
            </span>
            <div>
              <h2 className="text-lg font-bold leading-tight">{section.title.en}</h2>
              <p className="text-sm text-ink-faint">{section.title.hi}</p>
            </div>
          </div>
          {section.note && (
            <p className="mt-3 flex gap-2 rounded-xl bg-saffron-50 p-3 text-sm text-saffron-700">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                {section.note.en}
                <span className="block opacity-85">{section.note.hi}</span>
              </span>
            </p>
          )}
          <div className="mt-3 space-y-5">
            {visibleFields(section, values, ctx).map((field) => {
              const status = statusOf(field, values[field.id], meta[field.id], showErrors);
              const m = meta[field.id];
              return (
                <div key={field.id} className={FRAME[status]} data-field={field.id} data-status={status}>
                  {field.type === "repeat" ? (
                    <RepeatInput
                      field={field}
                      rows={Array.isArray(values[field.id]) ? (values[field.id] as Values[]) : []}
                      onChange={(rows) => set(field.id, rows.length ? rows : undefined)}
                      ctx={ctx}
                      showErrors={showErrors}
                    />
                  ) : (
                    <>
                      <FieldLabel field={field} htmlFor={field.id} />
                      <FieldInput
                        field={field}
                        value={values[field.id]}
                        onChange={(v) => set(field.id, v)}
                        values={values}
                        ctx={ctx}
                        invalid={status === "missing"}
                      />
                    </>
                  )}
                  {(status === "voice" || status === "confirmed") && (
                    <p className="mt-1.5 flex items-start gap-1 text-xs font-semibold text-brand-800">
                      {status === "voice" ? <Mic className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> : <CircleCheck className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />}
                      <span>
                        {status === "voice" ? "Filled from voice · आवाज़ से भरा" : "Checked · जाँचा गया"}
                        {m?.source === "voice" && m.evidence ? <span className="font-normal text-ink-faint"> · heard “{m.evidence}”</span> : null}
                      </span>
                    </p>
                  )}
                  {status === "unsure" && (
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="flex items-start gap-1 text-xs font-semibold text-saffron-700">
                        <CircleHelp className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span>
                          Please check · कृपया जाँचें
                          {m?.source === "voice" && m.evidence ? <span className="font-normal"> · heard “{m.evidence}”</span> : null}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() => onConfirm?.(field.id)}
                        className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-brand-700 px-3 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
                      >
                        <Check className="h-4 w-4" aria-hidden strokeWidth={3} /> Correct · सही है
                      </button>
                    </div>
                  )}
                  {status === "missing" && (
                    <p className="mt-1.5 flex items-center gap-1 text-xs font-semibold text-red-700">
                      <CircleAlert className="h-3.5 w-3.5" aria-hidden /> Required · ज़रूरी
                    </p>
                  )}
                  {field.help && (
                    <p className="mt-1 text-xs text-ink-faint">
                      {field.help.en} · {field.help.hi}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
});

const NO_META: Record<string, FieldMeta> = {};

function RepeatInput({
  field,
  rows,
  onChange,
  ctx,
  showErrors,
}: {
  field: FieldDef;
  rows: Values[];
  onChange: (rows: Values[]) => void;
  ctx: FormContext;
  showErrors: boolean;
}) {
  const item = field.itemLabel ?? field.label;
  return (
    <div>
      <FieldLabel field={field} />
      <div className="space-y-3">
        {rows.map((row, i) => (
          <div key={i} className="rounded-2xl border border-line bg-canvas p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold">
                {item.en} {i + 1} · {item.hi} {i + 1}
              </p>
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
                className="inline-flex min-h-10 items-center gap-1 rounded-xl px-2.5 text-sm font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden /> Remove · हटाएँ
              </button>
            </div>
            <div className="space-y-4">
              {(field.fields ?? [])
                .filter((sub) => !sub.showIf || sub.showIf(row, ctx))
                .map((sub) => (
                  <div key={sub.id}>
                    <FieldLabel field={sub} htmlFor={`${field.id}-${i}-${sub.id}`} />
                    <FieldInput
                      field={sub}
                      value={row[sub.id]}
                      values={row}
                      ctx={ctx}
                      idPrefix={`${field.id}-${i}-`}
                      invalid={showErrors && !!sub.required && isEmpty(row[sub.id])}
                      onChange={(v) => {
                        const next = rows.map((r, j) => {
                          if (j !== i) return r;
                          const copy = { ...r };
                          if (v === undefined) delete copy[sub.id];
                          else copy[sub.id] = v;
                          return copy;
                        });
                        onChange(next);
                      }}
                    />
                  </div>
                ))}
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => onChange([...rows, {}])}
          className="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-brand-200 font-semibold text-brand-700 hover:bg-brand-50"
        >
          <Plus className="h-5 w-5" aria-hidden /> Add {item.en.toLowerCase()} · {item.hi} जोड़ें
        </button>
      </div>
    </div>
  );
}
