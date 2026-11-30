"use client";

import { memo } from "react";
import { visibleFields, visibleSections, isEmpty } from "@/forms/registry";
import type { FieldDef, FormContext, FormDef, Values } from "@/forms/types";
import { FieldInput, FieldLabel } from "./FieldInput";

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
  voice: "border-l-4 border-emerald-500 pl-3",
  confirmed: "border-l-4 border-emerald-500 pl-3",
  unsure: "border-l-4 border-amber-400 bg-amber-50/60 pl-3 py-2 rounded-r-lg",
  missing: "border-l-4 border-red-500 pl-3",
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
    <div className="space-y-6">
      {visibleSections(form, values, ctx).map((section) => (
        <section key={section.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="text-lg font-semibold">{section.title.en}</h2>
          <p className="mb-1 text-sm text-slate-600">{section.title.hi}</p>
          {section.note && (
            <p className="mb-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-950">
              {section.note.en}
              <span className="block text-amber-900/80">{section.note.hi}</span>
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
                    <p className="mt-1 text-xs font-medium text-emerald-800">
                      {status === "voice" ? "🎤 Filled from voice · आवाज़ से भरा" : "✓ Checked · जाँचा गया"}
                      {m?.source === "voice" && m.evidence ? <span className="font-normal text-slate-500"> · heard “{m.evidence}”</span> : null}
                    </p>
                  )}
                  {status === "unsure" && (
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-amber-900">
                        Please check · कृपया जाँचें
                        {m?.source === "voice" && m.evidence ? <span className="font-normal"> · heard “{m.evidence}”</span> : null}
                      </p>
                      <button
                        type="button"
                        onClick={() => onConfirm?.(field.id)}
                        className="shrink-0 rounded-lg border border-emerald-600 bg-white px-3 py-1.5 text-sm font-medium text-emerald-800"
                      >
                        ✓ Correct · सही है
                      </button>
                    </div>
                  )}
                  {field.help && (
                    <p className="mt-1 text-xs text-slate-500">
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
          <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold">
                {item.en} {i + 1} · {item.hi} {i + 1}
              </p>
              <button
                type="button"
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
                className="rounded-md border border-slate-300 px-2 py-1 text-sm"
              >
                Remove · हटाएँ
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
          className="w-full rounded-lg border border-dashed border-teal-700 py-3 font-medium text-teal-800"
        >
          + Add {item.en.toLowerCase()} · {item.hi} जोड़ें
        </button>
      </div>
    </div>
  );
}
