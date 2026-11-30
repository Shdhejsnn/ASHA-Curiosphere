"use client";

import type { FieldDef, FormContext, Values } from "@/forms/types";
import { localDateISO } from "@/lib/age";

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

const base = "w-full rounded-lg border bg-white px-3 py-3 text-base";

export function FieldLabel({ field, htmlFor }: { field: FieldDef; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block">
      <span className="block font-medium leading-snug">
        {field.label.en}
        {field.required && <span className="text-red-700"> *</span>}
      </span>
      <span className="block text-sm leading-snug text-slate-600">{field.label.hi}</span>
    </label>
  );
}

export function FieldInput({ field, value, onChange, values, ctx, invalid, idPrefix = "" }: Props) {
  const id = `${idPrefix}${field.id}`;
  const border = invalid ? "border-red-500 ring-1 ring-red-500" : "border-slate-300";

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
          {field.unit && <span className="shrink-0 text-slate-600">{field.unit}</span>}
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
        <div id={id} role="radiogroup" aria-label={field.label.en} className={`flex gap-2 rounded-lg ${invalid ? "ring-1 ring-red-500" : ""}`}>
          {choices.map((c) => {
            const on = value === c.v;
            return (
              <button
                key={c.v}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange(on ? undefined : c.v)}
                className={`flex-1 rounded-lg border px-3 py-3 font-medium ${
                  on
                    ? c.v === "yes"
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-700 bg-slate-700 text-white"
                    : "border-slate-300 bg-white"
                }`}
              >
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
                  className={`rounded-lg border px-3 py-2.5 text-left ${on ? "border-teal-700 bg-teal-50 ring-1 ring-teal-700" : "border-slate-300 bg-white"}`}
                >
                  <span className="block font-medium">{o.label.en}</span>
                  <span className="block text-sm text-slate-600">{o.label.hi}</span>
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
                className={`rounded-full border px-3 py-2 text-left text-sm ${on ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300 bg-white"}`}
              >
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
        <p id={id} className="rounded-lg bg-slate-100 px-3 py-3 font-semibold">
          {result === null || result === undefined ? "—" : String(result)}
        </p>
      );
    }

    case "repeat":
      return null; // rendered by RepeatInput
  }
}
