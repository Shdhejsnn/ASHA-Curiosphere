import { getForm, isEmpty, visibleFields, visibleSections } from "./registry";
import type { FieldDef, FormContext, Lang, Values } from "./types";

/** A field's stored value as text in English or Hindi, using the form's own option labels. */
export function valueText(field: FieldDef, value: unknown, lang: "en" | "hi" = "en"): string {
  if (isEmpty(value)) return "";
  const yesNo: Record<string, Lang> = { yes: { en: "Yes", hi: "हाँ" }, no: { en: "No", hi: "नहीं" }, na: { en: "N/A", hi: "लागू नहीं" } };
  if (field.type === "yesno" || field.type === "yesno_na") return yesNo[String(value)]?.[lang] ?? String(value);
  if (field.type === "select") return field.options?.find((o) => o.value === value)?.label[lang] ?? String(value);
  if (field.type === "multiselect" && Array.isArray(value))
    return value.map((v) => field.options?.find((o) => o.value === v)?.label[lang] ?? String(v)).join(", ");
  if (field.type === "number") return `${value}${field.unit ? ` ${field.unit}` : ""}`;
  if (field.type === "repeat" && Array.isArray(value))
    return (value as Values[])
      .map((row, i) => `${i + 1}: ${(field.fields ?? []).map((s) => (isEmpty(row[s.id]) ? "" : `${s.label[lang]} ${valueText(s, row[s.id], lang)}`)).filter(Boolean).join("; ")}`)
      .join(" | ");
  return String(value);
}

export interface DisplaySection {
  title: Lang;
  rows: { id: string; label: Lang; value: string; field: FieldDef }[];
}

/** The filled fields of a submission, section by section, as the form shows them. */
export function submissionSections(formCode: string, data: Values, ctx: FormContext, lang: "en" | "hi" = "en"): DisplaySection[] {
  const form = getForm(formCode);
  if (!form) return [];
  return visibleSections(form, data, ctx)
    .map((section) => ({
      title: section.title,
      rows: visibleFields(section, data, ctx)
        .filter((f) => !isEmpty(data[f.id]))
        .map((f) => ({ id: f.id, label: f.label, value: valueText(f, data[f.id], lang), field: f })),
    }))
    .filter((s) => s.rows.length > 0);
}

/** Every field id a form can hold, in form order (for spreadsheet columns). */
export function allFieldColumns(formCode: string): FieldDef[] {
  const form = getForm(formCode);
  if (!form) return [];
  const seen = new Set<string>();
  return form.sections.flatMap((s) => s.fields).filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
}

/** CSV text (RFC 4180 quoting) with a byte-order mark so Excel reads Hindi correctly. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

export interface ExportSubmission {
  submitted_at: string | null;
  visit_label: string | null;
  risk_level: string | null;
  status: string;
  data: Values;
  ashaName: string;
  personName: string;
  village: string;
}

/** One row per submission, one column per field, using English labels and values. */
export function exportRows(formCode: string, subs: ExportSubmission[]): string[][] {
  const columns = allFieldColumns(formCode);
  const header = ["Submitted", "Village", "ASHA", "Person", "Visit", "Risk", "Status", ...columns.map((c) => c.label.en)];
  const rows = subs.map((s) => [
    s.submitted_at ? new Date(s.submitted_at).toISOString() : "",
    s.village,
    s.ashaName,
    s.personName,
    s.visit_label ?? "",
    s.risk_level ?? "",
    s.status,
    ...columns.map((c) => valueText(c, s.data[c.id], "en")),
  ]);
  return [header, ...rows];
}
