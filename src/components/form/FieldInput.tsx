"use client";

import type { FieldDef, FormContext, Values } from "@/forms/types";
import { localDateISO } from "@/lib/age";
import { Check } from "lucide-react";

interface Props {
  field: FieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  /** All values of the form (or of the repeat row), for computed fields. */
  values: Values;
  ctx: FormContext;
  /** Highlight as missing (required and empty, after a Submit attempt). */
  invalid?: boolean;
  /** Path prefix for unique element ids inside repeat rows. */
  idPrefix?: string;
}

const base = "w-full min-h-12 rounded-xl border bg-white px-3.5 py-3 text-base text-ink shadow-sm transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";

export function FieldLabel({ field, htmlFor }: { field: FieldDef; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block">
      <span className="block font-semibold leading-snug text-ink">
        {field.label.en}
        {field.required && <span className="text-red-700"> *</span>}
      </span>
      <span className="block text-sm leading-snug text-ink-faint">{field.label.hi}</span>
    </label>
  );
}

export function FieldInput({ field, value, onChange, values, ctx, invalid, idPrefix = "" }: Props) {
  const id = `${idPrefix}${field.id}`;
  const border = invalid ? "border-red-500 ring-2 ring-red-200" : "border-line";

  switch (field.type) {
    case "text":
      return <input id={id} className={`${base} ${border}`} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />;

    case "textarea":
      return (
        <textarea id={id} rows={3} className={`${base} ${border}`} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} />
      );

    case "number":
      return (
        <div className="flex items-center gap-2">
          <input
            id={id}
            inputMode="decimal"
            className={`${base} ${border}`}
            value={value === undefined || value === null ? "" : String(value)}
            onChange={(e) => {
              const raw = e.target.value.replace(",", ".");
              if (raw === "") return onChange(undefined);
              if (!/^-?\d*\.?\d*$/.test(raw)) return;
              // keep a trailing "." while typing; store a number otherwise
              onChange(raw.endsWith(".") ? raw : Number(raw));
            }}
            onBlur={() => {
              if (typeof value === "string" && value !== "") onChange(Number(value));
            }}
          />
          {field.unit && <span className="shrink-0 rounded-lg bg-canvas px-2.5 py-1 text-sm font-medium text-ink-soft">{field.unit}</span>}
        </div>
      );

    case "date":
      return (
        <input
          id={id}
          type="date"
          className={`${base} ${border}`}
          value={(value as string) ?? ""}
          max={localDateISO(ctx.today)}
          onChange={(e) => onChange(e.target.value || undefined)}
        />
      );

    case "yesno":
    case "yesno_na": {
      const choices = [
        { v: "yes", en: "Yes", hi: "हाँ" },
        { v: "no", en: "No", hi: "नहीं" },
        ...(field.type === "yesno_na" ? [{ v: "na", en: "N/A", hi: "लागू नहीं" }] : []),
      ];
      return (
        <div id={id} role="radiogroup" aria-label={field.label.en} className={`flex gap-2 rounded-xl ${invalid ? "ring-1 ring-red-500" : ""}`}>
          {choices.map((c) => {
            const on = value === c.v;
            return (
              <button
                key={c.v}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(on ? undefined : c.v)}
                className={`inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-semibold transition active:scale-[0.98] ${
                  on
                    ? c.v === "yes"
                      ? "border-brand-700 bg-brand-700 text-white shadow-sm"
                      : "border-ink bg-ink text-white shadow-sm"
                    : "border-line bg-white text-ink hover:bg-canvas"
                }`}
              >
                {on && <Check className="h-4 w-4" aria-hidden strokeWidth={3} />}
                {c.en} · {c.hi}
              </button>
            );
          })}
        </div>
      );
    }

    case "select": {
      const options = field.options ?? [];
      if (options.length <= 4) {
        return (
          <div id={id} role="radiogroup" aria-label={field.label.en} className={`grid grid-cols-1 gap-2 rounded-lg ${invalid ? "ring-1 ring-red-500" : ""}`}>
            {options.map((o) => {
              const on = value === o.value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onChange(on ? undefined : o.value)}
                  className={`flex min-h-12 items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${on ? "border-brand-600 bg-brand-50 ring-2 ring-brand-500" : "border-line bg-white hover:bg-canvas"}`}
                >
                  <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${on ? "border-brand-700 bg-brand-700" : "border-slate-300"}`}>
                    {on && <span className="h-2 w-2 rounded-full bg-white" />}
                  </span>
                  <span>
                    <span className="block font-semibold">{o.label.en}</span>
                    <span className="block text-sm text-ink-faint">{o.label.hi}</span>
                  </span>
                </button>
              );
            })}
          </div>
        );
      }
      return (
        <select id={id} className={`${base} ${border}`} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">Choose · चुनें</option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label.en} · {o.label.hi}
            </option>
          ))}
        </select>
      );
    }

    case "multiselect": {
      const selected = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className={`flex flex-wrap gap-2 rounded-lg ${invalid ? "ring-1 ring-red-500" : ""}`}>
          {(field.options ?? []).map((o) => {
            const on = selected.includes(o.value);
            return (
              <button
                key={o.value}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  // "none" clears the rest; choosing anything else clears "none"
                  let next = on ? selected.filter((s) => s !== o.value) : [...selected, o.value];
                  if (!on && o.value === "none") next = ["none"];
                  else if (!on) next = next.filter((s) => s !== "none");
                  onChange(next.length ? next : undefined);
                }}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 py-2 text-left text-sm font-medium transition ${on ? "border-brand-700 bg-brand-700 text-white" : "border-line bg-white hover:bg-canvas"}`}
              >
                {on && <Check className="h-4 w-4 shrink-0" aria-hidden strokeWidth={3} />}
                {o.label.en} · {o.label.hi}
              </button>
            );
          })}
        </div>
      );
    }

    case "computed": {
      const result = field.compute?.(values, ctx);
      return (
        <p id={id} className="rounded-xl bg-canvas px-3.5 py-3 font-bold text-brand-800">
          {result === null || result === undefined ? "—" : String(result)}
        </p>
      );
    }

    case "repeat":
      return null; // rendered by RepeatInput
  }
}
