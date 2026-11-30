// Form definitions describe each official form field by field. The same
// definition drives the on-screen form (Phase 1), the voice filling (Phase 2:
// the spoken words are matched only against these fields) and the checks that
// run after Submit (Phase 3).

export interface Lang {
  en: string;
  hi: string;
}

export interface Option {
  value: string;
  label: Lang;
}

export type Values = Record<string, unknown>;

/** What the form is being filled about, available to show/hide logic. */
export interface FormContext {
  visit?: string;
  member?: SubjectMember | null;
  today: Date;
}

export interface SubjectMember {
  id: string;
  name: string;
  sex: "F" | "M" | "O" | null;
  date_of_birth: string | null;
  age_years: number | null;
  is_pregnant: boolean;
  lmp_date: string | null;
  residence_status: string;
}

export type FieldType =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "multiselect"
  | "yesno"
  | "yesno_na"
  | "repeat"
  | "computed";

export interface FieldDef {
  id: string;
  type: FieldType;
  label: Lang;
  help?: Lang;
  required?: boolean;
  /** Unit shown next to number fields, e.g. "kg", "mmHg", "°F". */
  unit?: string;
  min?: number;
  max?: number;
  /** Decimal step for number inputs; default 1. */
  step?: number;
  options?: Option[];
  /** Hide the field unless this returns true. */
  showIf?: (values: Values, ctx: FormContext) => boolean;
  /** For type "repeat": the fields of one row (e.g. one household member). */
  fields?: FieldDef[];
  itemLabel?: Lang;
  /** For type "computed": derived from other values (e.g. CBAC total score). */
  compute?: (values: Values, ctx: FormContext) => string | number | null;
  /** Extra words people say for this field; used by voice filling in Phase 2. */
  voice?: string[];
}

export interface SectionDef {
  id: string;
  title: Lang;
  note?: Lang;
  showIf?: (values: Values, ctx: FormContext) => boolean;
  fields: FieldDef[];
}

export interface VisitOption {
  value: string;
  label: Lang;
}

export interface FormDef {
  /** F1..F14, matching the build plan. */
  code: string;
  title: Lang;
  /** Official format this copies. */
  source: { name: string; url?: string };
  /** What one submission is about. */
  subject: "household" | "member" | "asha";
  /** For member forms: who this form applies to. */
  appliesTo?: (member: SubjectMember, today: Date) => boolean;
  /** Forms filled more than once per person (HBNC days, HBYC months, ANC visits). */
  visits?: VisitOption[];
  /** Suggested visit for this person today (e.g. the next HBNC day). */
  suggestVisit?: (member: SubjectMember, today: Date, doneVisits: string[]) => string | undefined;
  sections: SectionDef[];
}

// ---------------------------------------------------------------------------
// Small helpers so form files read like the paper forms.

export const L = (en: string, hi: string): Lang => ({ en, hi });
export const opt = (value: string, en: string, hi: string): Option => ({ value, label: { en, hi } });

type Extra = Partial<Omit<FieldDef, "id" | "type" | "label">>;

export const f = {
  text: (id: string, en: string, hi: string, extra: Extra = {}): FieldDef => ({ id, type: "text", label: L(en, hi), ...extra }),
  textarea: (id: string, en: string, hi: string, extra: Extra = {}): FieldDef => ({ id, type: "textarea", label: L(en, hi), ...extra }),
  number: (id: string, en: string, hi: string, extra: Extra = {}): FieldDef => ({ id, type: "number", label: L(en, hi), ...extra }),
  date: (id: string, en: string, hi: string, extra: Extra = {}): FieldDef => ({ id, type: "date", label: L(en, hi), ...extra }),
  select: (id: string, en: string, hi: string, options: Option[], extra: Extra = {}): FieldDef => ({ id, type: "select", label: L(en, hi), options, ...extra }),
  multi: (id: string, en: string, hi: string, options: Option[], extra: Extra = {}): FieldDef => ({ id, type: "multiselect", label: L(en, hi), options, ...extra }),
  yesno: (id: string, en: string, hi: string, extra: Extra = {}): FieldDef => ({ id, type: "yesno", label: L(en, hi), ...extra }),
  yesnoNa: (id: string, en: string, hi: string, extra: Extra = {}): FieldDef => ({ id, type: "yesno_na", label: L(en, hi), ...extra }),
  repeat: (id: string, en: string, hi: string, fields: FieldDef[], extra: Extra = {}): FieldDef => ({ id, type: "repeat", label: L(en, hi), fields, ...extra }),
  computed: (id: string, en: string, hi: string, compute: FieldDef["compute"], extra: Extra = {}): FieldDef => ({ id, type: "computed", label: L(en, hi), compute, ...extra }),
};

// Shared option lists used by several forms.
export const SEX = [opt("F", "Female", "महिला"), opt("M", "Male", "पुरुष"), opt("O", "Other", "अन्य")];

export const FACILITY_TYPES = [
  opt("dh", "District Hospital", "ज़िला अस्पताल"),
  opt("chc", "CHC", "सीएचसी"),
  opt("phc", "PHC", "पीएचसी"),
  opt("sc", "Sub-centre", "उप-केंद्र"),
  opt("accredited_private", "Accredited private", "मान्यता प्राप्त निजी"),
  opt("other_private", "Other private", "अन्य निजी"),
  opt("home", "Home", "घर"),
  opt("other", "Other", "अन्य"),
];

export const yes = (v: Values, id: string) => v[id] === "yes";
