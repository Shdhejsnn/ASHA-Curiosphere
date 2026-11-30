import { F1_HOUSEHOLD } from "./defs/f01-household";
import { F2_CBAC } from "./defs/f02-cbac";
import { F3_HBNC } from "./defs/f03-hbnc";
import { F4_HBYC } from "./defs/f04-hbyc";
import { F5_PREGNANCY_REGISTRATION, F6_ANC_VISIT, F7_DELIVERY } from "./defs/f05-f07-maternal";
import { F8_IMMUNISATION, F9_ELIGIBLE_COUPLE, F10_CHILD_FEEDING } from "./defs/f08-f10-child-fp";
import { F11_MALARIA, F12_TB, F13_DEATH, F14_MEETING } from "./defs/f11-f14-other";
import type { FieldDef, FormContext, FormDef, SectionDef, SubjectMember, Values } from "./types";

export const FORMS: FormDef[] = [
  F1_HOUSEHOLD,
  F2_CBAC,
  F3_HBNC,
  F4_HBYC,
  F5_PREGNANCY_REGISTRATION,
  F6_ANC_VISIT,
  F7_DELIVERY,
  F8_IMMUNISATION,
  F9_ELIGIBLE_COUPLE,
  F10_CHILD_FEEDING,
  F11_MALARIA,
  F12_TB,
  F13_DEATH,
  F14_MEETING,
];

export function getForm(code: string): FormDef | undefined {
  return FORMS.find((form) => form.code === code);
}

/** Forms that apply to this person today, most specific first. */
export function formsForMember(member: SubjectMember, today: Date): FormDef[] {
  return FORMS.filter((form) => form.subject === "member" && form.appliesTo?.(member, today));
}

export function visibleSections(form: FormDef, values: Values, ctx: FormContext): SectionDef[] {
  return form.sections.filter((s) => !s.showIf || s.showIf(values, ctx));
}

export function visibleFields(section: SectionDef, values: Values, ctx: FormContext): FieldDef[] {
  return section.fields.filter((fd) => !fd.showIf || fd.showIf(values, ctx));
}

export function isEmpty(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** Required fields that are visible and still empty, as "section.field" paths for display. */
export function missingRequired(form: FormDef, values: Values, ctx: FormContext): FieldDef[] {
  const missing: FieldDef[] = [];
  for (const section of visibleSections(form, values, ctx)) {
    for (const field of visibleFields(section, values, ctx)) {
      if (field.type === "computed") continue;
      if (field.type === "repeat") {
        const rows = Array.isArray(values[field.id]) ? (values[field.id] as Values[]) : [];
        for (const row of rows) {
          for (const sub of field.fields ?? []) {
            if (sub.required && (!sub.showIf || sub.showIf(row, ctx)) && isEmpty(row[sub.id])) {
              missing.push(sub);
            }
          }
        }
        continue;
      }
      if (field.required && isEmpty(values[field.id])) missing.push(field);
    }
  }
  return missing;
}

/** Number fields outside their allowed range. */
export function outOfRange(form: FormDef, values: Values, ctx: FormContext): FieldDef[] {
  const bad: FieldDef[] = [];
  const check = (field: FieldDef, v: Values) => {
    if (field.type !== "number") return;
    const n = v[field.id];
    if (typeof n !== "number") return;
    if ((field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max)) bad.push(field);
  };
  for (const section of visibleSections(form, values, ctx)) {
    for (const field of visibleFields(section, values, ctx)) {
      if (field.type === "repeat") {
        for (const row of (Array.isArray(values[field.id]) ? values[field.id] : []) as Values[]) {
          for (const sub of field.fields ?? []) check(sub, row);
        }
      } else check(field, values);
    }
  }
  return bad;
}

/**
 * Keeps only values of fields that are currently visible, so answers from a
 * hidden branch (e.g. a section for another visit day) are not submitted.
 */
export function visibleValues(form: FormDef, values: Values, ctx: FormContext): Values {
  const out: Values = {};
  for (const section of visibleSections(form, values, ctx)) {
    for (const field of visibleFields(section, values, ctx)) {
      if (field.type === "computed") {
        const computed = field.compute?.(values, ctx);
        if (computed !== null && computed !== undefined) out[field.id] = computed;
      } else if (!isEmpty(values[field.id])) {
        out[field.id] = values[field.id];
      }
    }
  }
  return out;
}
