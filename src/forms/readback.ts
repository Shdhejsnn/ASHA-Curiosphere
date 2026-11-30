import { getForm, visibleFields, visibleSections } from "./registry";
import type { FieldDef, FormContext, Values } from "./types";

/** A field's value in words, in Hindi, for reading back aloud. */
export function valueInWords(field: FieldDef, value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (field.type === "yesno" || field.type === "yesno_na") return value === "yes" ? "हाँ" : value === "no" ? "नहीं" : "लागू नहीं";
  if (field.type === "select") return field.options?.find((o) => o.value === value)?.label.hi ?? String(value);
  if (field.type === "multiselect" && Array.isArray(value))
    return value.map((v) => field.options?.find((o) => o.value === v)?.label.hi ?? v).join(", ");
  if (field.type === "number") return `${value}${field.unit ? ` ${field.unit}` : ""}`;
  if (field.type === "repeat" && Array.isArray(value)) return `${value.length}`;
  return String(value);
}

/**
 * The sentence read back after voice filling: the important values (numbers,
 * yes/no danger answers and choices), in form order, using the form's own labels.
 */
export function readBackText(formCode: string, values: Values, ids: string[], ctx: FormContext): string {
  const form = getForm(formCode);
  if (!form) return "";
  const wanted = new Set(ids);
  const parts: string[] = [];
  for (const section of visibleSections(form, values, ctx)) {
    for (const field of visibleFields(section, values, ctx)) {
      if (!wanted.has(field.id)) continue;
      const words = valueInWords(field, values[field.id]);
      if (words) parts.push(`${field.label.hi.replace(/\s*\(.*?\)\s*/g, " ").trim()}: ${words}`);
    }
  }
  return parts.length ? `${parts.join("। ")}। सही है?` : "";
}
