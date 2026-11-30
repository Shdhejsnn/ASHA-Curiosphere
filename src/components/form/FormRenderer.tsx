"use client";

import { visibleFields, visibleSections, isEmpty } from "@/forms/registry";
import type { FieldDef, FormContext, FormDef, Values } from "@/forms/types";
import { FieldInput, FieldLabel } from "./FieldInput";

interface Props {
  form: FormDef;
  values: Values;
  onChange: (values: Values) => void;
  ctx: FormContext;
  /** Show required-but-empty fields in red (set after a Submit attempt). */
  showErrors: boolean;
}

export function FormRenderer({ form, values, onChange, ctx, showErrors }: Props) {
  const set = (id: string, v: unknown) => {
    const next = { ...values };
    if (v === undefined) delete next[id];
    else next[id] = v;
    onChange(next);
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
            {visibleFields(section, values, ctx).map((field) =>
              field.type === "repeat" ? (
                <RepeatInput
                  key={field.id}
                  field={field}
                  rows={Array.isArray(values[field.id]) ? (values[field.id] as Values[]) : []}
                  onChange={(rows) => set(field.id, rows.length ? rows : undefined)}
                  ctx={ctx}
                  showErrors={showErrors}
                />
              ) : (
                <div key={field.id}>
                  <FieldLabel field={field} htmlFor={field.id} />
                  <FieldInput
                    field={field}
                    value={values[field.id]}
                    onChange={(v) => set(field.id, v)}
                    values={values}
                    ctx={ctx}
                    invalid={showErrors && !!field.required && isEmpty(values[field.id])}
                  />
                  {field.help && (
                    <p className="mt-1 text-xs text-slate-500">
                      {field.help.en} · {field.help.hi}
                    </p>
                  )}
                </div>
              )
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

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
