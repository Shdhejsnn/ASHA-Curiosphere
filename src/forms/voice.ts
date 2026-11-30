import { localDateISO, weeksPregnant } from "@/lib/age";
import { getForm, visibleSections } from "./registry";
import type { FieldDef, FormContext, FormDef, Values } from "./types";

// Voice filling: the transcript is matched ONLY against the open form's fields.
// The field list becomes (1) a JSON Schema so the model can only return valid
// field ids, types and option values, and (2) a plain-language guide in the
// prompt (labels in English and Hindi, units, ranges, words people say).
// Everything the model returns is checked again in validateExtraction().

export type Confidence = "high" | "low";

export interface VoiceFillResult {
  /** Fields the model linked to a statement but gave no value for (filled by a second, focused pass). */
  statedButEmpty?: { field: string; quotes: string[] }[];
  values: Values;
  lowConfidence: string[];
  evidence: Record<string, string>;
  /** Values the model gave that failed checks (out of range, unknown option). */
  rejected: { id: string; value: unknown; reason: string }[];
}

/** Fields voice may fill: those in sections visible now; field-level conditions are re-applied at Submit. */
export function voiceFields(form: FormDef, values: Values, ctx: FormContext, focusFieldId?: string): FieldDef[] {
  const fields = visibleSections(form, values, ctx)
    .flatMap((s) => s.fields)
    .filter((fd) => fd.type !== "computed");
  return focusFieldId ? fields.filter((fd) => fd.id === focusFieldId) : fields;
}

function valueSchema(field: FieldDef): object {
  const description = `${field.label.en} / ${field.label.hi}${field.unit ? ` (unit: ${field.unit})` : ""}`;
  switch (field.type) {
    case "number":
      return { type: "number", description };
    case "date":
      return { type: "string", description: `${description}. Format YYYY-MM-DD.` };
    case "select":
      return { type: "string", enum: (field.options ?? []).map((o) => o.value), description };
    case "multiselect":
      return { type: "array", items: { type: "string", enum: (field.options ?? []).map((o) => o.value) }, description };
    case "yesno":
      return { type: "string", enum: ["yes", "no"], description };
    case "yesno_na":
      return { type: "string", enum: ["yes", "no", "na"], description };
    case "repeat":
      return {
        type: "array",
        description: `${description}. One object per ${field.itemLabel?.en.toLowerCase() ?? "item"} mentioned.`,
        items: {
          type: "object",
          properties: Object.fromEntries((field.fields ?? []).filter((s) => s.type !== "computed").map((s) => [s.id, valueSchema(s)])),
        },
      };
    default:
      return { type: "string", description };
  }
}

export function buildVoiceSchema(fields: FieldDef[]): object {
  const ids = fields.map((f) => f.id);
  return {
    type: "object",
    // "statements" comes first on purpose: listing every statement and the field
    // it answers before writing values makes smaller models miss far fewer.
    propertyOrdering: ["statements", "values", "low_confidence", "evidence"],
    properties: {
      statements: {
        type: "array",
        description: "Every separate fact in the transcript, in order, with every field it answers (empty if none). 'BP 150/100' answers both BP fields.",
        items: {
          type: "object",
          properties: {
            quote: { type: "string", description: "The exact words from the transcript." },
            fields: { type: "array", items: { type: "string", enum: ids.length ? ids : ["none"] } },
          },
          required: ["quote", "fields"],
        },
      },
      values: {
        type: "object",
        description: "Only the fields the speaker clearly stated. Leave out everything else.",
        properties: Object.fromEntries(fields.map((f) => [f.id, valueSchema(f)])),
      },
      low_confidence: {
        type: "array",
        description: "Ids of filled fields where the speech was unclear or the value is a guess.",
        items: { type: "string", enum: ids.length ? ids : ["none"] },
      },
      evidence: {
        type: "object",
        description: "For each filled field, the exact words from the transcript it came from.",
        properties: Object.fromEntries(ids.map((id) => [id, { type: "string" }])),
      },
    },
    required: ["statements", "values"],
  };
}

function describeField(f: FieldDef, indent = ""): string {
  const parts = [`${indent}- ${f.id} (${f.type}): ${f.label.en} | ${f.label.hi}`];
  if (f.unit) parts.push(`unit ${f.unit}`);
  if (f.min !== undefined || f.max !== undefined) parts.push(`range ${f.min ?? ""}-${f.max ?? ""}`);
  if (f.options?.length) parts.push(`options: ${f.options.map((o) => `${o.value}="${o.label.en} / ${o.label.hi}"`).join(", ")}`);
  if (f.voice?.length) parts.push(`people may say: ${f.voice.join(", ")}`);
  let line = parts.join("; ");
  if (f.type === "repeat") line += `\n${(f.fields ?? []).map((s) => describeField(s, `${indent}    `)).join("\n")}`;
  return line;
}

export const VOICE_SYSTEM_INSTRUCTION = `You fill an Indian government health form from what an ASHA (village health worker) said during a home visit.
Work in two steps: first list every statement in the transcript (one fact each) and every field it answers; then fill a value for every statement that answers a field. Do not skip statements.
Rules:
1. Fill ONLY fields the speaker clearly states. Never guess, never fill from general knowledge, never copy values from examples. If a field is not mentioned, leave it out.
2. Speech may be in any Indian language or mixed with English (Hinglish). Speech-to-text errors happen: "HP" or "एचपी" near a number usually means Hb; "BP 150 by 100" or "150/100" means systolic 150, diastolic 100.
3. Numbers: convert spoken numbers to digits. Hindi fractions: saadhe X = X.5, sawa X = X.25, paune X = X - 0.25, dedh = 1.5, dhai = 2.5.
4. Units: convert to the field's unit. "2 kilo 400 gram" = 2.4 kg; "2400 gram" in a kg field = 2.4. Temperature fields in °F: 38 °C = 100.4 °F.
5. Yes/no: "nahi hai", "nahin", "no", "नहीं" = no; a symptom described as present = yes; a symptom said to be absent = no. Events in the past ("pichhle mahine") are history, not current symptoms, unless the field asks about history.
6. Dates: use today's date given below. "aaj" = today, "kal" about something that already happened = yesterday, "3 din pehle" = 3 days ago. Format YYYY-MM-DD.
7. For choice fields, return only one of the listed option values.
8. Prefer the specific field: a symptom, sign or measurement goes into its own yes/no, choice or number field (for example "doodh nahi pee raha" = feeding less: yes; "saans tez" = fast breathing: yes). Use free-text fields only for what they ask (a referral detail only if a referral was actually made); never put symptoms into a free-text field instead.
9. "kabhi nahi" (never) answers frequency questions with the "never" option. An empty list means "not mentioned": leave the field out.
10. Put the id of any value you are not sure about in low_confidence.
11. For evidence, quote the transcript words each value came from.`;

export function buildVoicePrompt(opts: {
  form: FormDef;
  fields: FieldDef[];
  transcript: string;
  ctx: FormContext;
  question?: string;
}): string {
  const { form, fields, transcript, ctx, question } = opts;
  const m = ctx.member;
  const who = m
    ? `Person: ${m.name}, sex ${m.sex ?? "unknown"}, date of birth ${m.date_of_birth ?? "unknown"}, age ${m.age_years ?? "unknown"}${
        m.is_pregnant ? `, pregnant ${weeksPregnant(m.lmp_date, ctx.today) ?? "?"} weeks` : ""
      }.`
    : "No specific person (household or meeting form).";
  return [
    `Today: ${localDateISO(ctx.today)}.`,
    `Form: ${form.title.en} (${form.code})${ctx.visit ? `, visit: ${ctx.visit}` : ""}.`,
    who,
    "Fields you may fill:",
    fields.map((f) => describeField(f)).join("\n"),
    question ? `\nThe app asked the ASHA: "${question}". Her answer is the transcript below; it is about that field.` : "",
    `\nTranscript:\n"""${transcript}"""`,
  ].join("\n");
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function checkValue(field: FieldDef, raw: unknown, today: Date): { ok: true; value: unknown } | { ok: false; reason: string } {
  if (raw === null || raw === undefined || raw === "") return { ok: false, reason: "empty" };
  switch (field.type) {
    case "number": {
      const n = typeof raw === "number" ? raw : Number(String(raw).replace(",", "."));
      if (!Number.isFinite(n)) return { ok: false, reason: "not a number" };
      if ((field.min !== undefined && n < field.min) || (field.max !== undefined && n > field.max))
        return { ok: false, reason: `outside ${field.min}-${field.max}${field.unit ? ` ${field.unit}` : ""}` };
      return { ok: true, value: n };
    }
    case "date": {
      const s = String(raw);
      if (!DATE_RE.test(s) || Number.isNaN(Date.parse(s))) return { ok: false, reason: "not a date" };
      if (s > localDateISO(today)) return { ok: false, reason: "date is in the future" };
      return { ok: true, value: s };
    }
    case "select": {
      const s = String(raw);
      return field.options?.some((o) => o.value === s) ? { ok: true, value: s } : { ok: false, reason: "not one of the options" };
    }
    case "multiselect": {
      if (Array.isArray(raw) && raw.length === 0) return { ok: false, reason: "empty" };
      const arr = (Array.isArray(raw) ? raw : [raw]).map(String).filter((s) => field.options?.some((o) => o.value === s));
      return arr.length ? { ok: true, value: [...new Set(arr)] } : { ok: false, reason: "no valid options" };
    }
    case "yesno":
    case "yesno_na": {
      const s = String(raw).toLowerCase();
      const allowed = field.type === "yesno" ? ["yes", "no"] : ["yes", "no", "na"];
      return allowed.includes(s) ? { ok: true, value: s } : { ok: false, reason: "not yes/no" };
    }
    case "repeat": {
      if (!Array.isArray(raw)) return { ok: false, reason: "not a list" };
      const rows = raw
        .filter((r): r is Values => !!r && typeof r === "object")
        .map((r) => {
          const row: Values = {};
          for (const sub of field.fields ?? []) {
            const c = checkValue(sub, r[sub.id], today);
            if (c.ok) row[sub.id] = c.value;
          }
          return row;
        })
        .filter((r) => Object.keys(r).length > 0);
      return rows.length ? { ok: true, value: rows } : { ok: false, reason: "no usable rows" };
    }
    default: {
      const s = String(raw).trim();
      return s ? { ok: true, value: s } : { ok: false, reason: "empty" };
    }
  }
}

const normalise = (s: string) => s.toLowerCase().replace(/[\s.,;:!?।"'()\-–—]+/g, "");

/** True when the quoted evidence really appears in what was said (ignoring spaces and punctuation). */
export function evidenceInTranscript(evidence: string | undefined, transcript: string): boolean {
  if (!evidence) return false;
  const e = normalise(evidence);
  return e.length > 0 && normalise(transcript).includes(e);
}

/**
 * Keeps only known fields with valid values; everything else is reported as
 * rejected. A value whose quoted evidence is not in the transcript (the model
 * inferred it rather than heard it) is kept but marked low confidence, so the
 * ASHA has to confirm it.
 */
export function validateExtraction(fields: FieldDef[], raw: unknown, today: Date, transcript = ""): VoiceFillResult {
  const out: VoiceFillResult = { values: {}, lowConfidence: [], evidence: {}, rejected: [], statedButEmpty: [] };
  const obj = (raw && typeof raw === "object" ? raw : {}) as {
    statements?: unknown;
    values?: Values;
    low_confidence?: unknown;
    evidence?: Record<string, unknown>;
  };
  const byId = new Map(fields.map((f) => [f.id, f]));

  // Which fields the model itself linked to something that was said.
  const quotesByField = new Map<string, string[]>();
  if (Array.isArray(obj.statements)) {
    for (const st of obj.statements as { quote?: unknown; fields?: unknown; field?: unknown }[]) {
      const quote = typeof st?.quote === "string" ? st.quote : "";
      const linked = Array.isArray(st?.fields) ? st.fields : typeof st?.field === "string" ? [st.field] : [];
      for (const field of linked) {
        if (typeof field !== "string" || !byId.has(field) || !quote) continue;
        quotesByField.set(field, [...(quotesByField.get(field) ?? []), quote]);
      }
    }
  }
  const hasStatements = Array.isArray(obj.statements);

  for (const [id, value] of Object.entries(obj.values ?? {})) {
    const field = byId.get(id);
    if (!field) continue;
    const c = checkValue(field, value, today);
    if (!c.ok) {
      if (c.reason !== "empty") out.rejected.push({ id, value, reason: c.reason });
      continue;
    }
    const e = obj.evidence?.[id];
    const evidence = typeof e === "string" && e.trim() ? e.trim() : quotesByField.get(id)?.[0];
    const stated = quotesByField.has(id);
    const heard = !!transcript && evidenceInTranscript(evidence, transcript);
    // Not linked to any statement and not found in what was said: invented, drop it.
    if (hasStatements && !stated && transcript && !heard) continue;
    out.values[id] = c.value;
    if (evidence) out.evidence[id] = evidence;
    if (transcript && !heard && !stated) out.lowConfidence.push(id);
  }

  const low = Array.isArray(obj.low_confidence) ? obj.low_confidence.map(String) : [];
  for (const id of low) if (id in out.values && !out.lowConfidence.includes(id)) out.lowConfidence.push(id);
  // Evidence the model quoted that is not in the transcript means it inferred the value.
  for (const id of Object.keys(out.values)) {
    if (transcript && !evidenceInTranscript(out.evidence[id], transcript) && !out.lowConfidence.includes(id)) out.lowConfidence.push(id);
  }

  for (const [field, quotes] of quotesByField) {
    if (!(field in out.values) && !out.rejected.some((r) => r.id === field)) out.statedButEmpty!.push({ field, quotes });
  }
  return out;
}

const COMMON_TERMS = [
  "ASHA", "ANM", "BP", "Hb", "IFA", "ORS", "RDT", "falciparum", "vivax", "Pf", "Pv", "BCG", "OPV", "Penta", "PCV", "MR", "JE",
  "Td", "ANC", "PNC", "VHND", "CBAC", "TB", "Ni-kshay", "SNCU", "NRC", "Antara", "Copper-T", "sugar", "gram", "kilo",
];

/** Words likely in this form, given to the speech-to-text step so medical terms are heard correctly. */
export function transcriptionVocabulary(fields: FieldDef[]): string[] {
  const words = new Set(COMMON_TERMS);
  const add = (f: FieldDef) => {
    f.voice?.forEach((w) => words.add(w));
    f.options?.forEach((o) => {
      if (o.label.en.split(" ").length <= 3) words.add(o.label.en.replace(/\s*\(.*?\)/g, ""));
    });
    f.fields?.forEach(add);
  };
  fields.forEach(add);
  return [...words].slice(0, 120);
}

/** Spoken follow-up question for a field, in the app's language (Hindi by default). */
export function questionFor(field: FieldDef, lang: "en" | "hi" = "hi"): string {
  if (lang === "en") {
    const label = field.label.en.replace(/\s*\(.*?\)\s*/g, " ").trim();
    if (field.type === "yesno" || field.type === "yesno_na") return `${label}? Yes or no?`;
    if (field.type === "number") return `What is the ${label.toLowerCase()}${field.unit ? ` (${field.unit})` : ""}?`;
    if (field.type === "date") return `What is the ${label.toLowerCase()}?`;
    if (field.type === "select" || field.type === "multiselect") {
      const opts = (field.options ?? []).slice(0, 4).map((o) => o.label.en).join(", ");
      return `${label}? (${opts})`;
    }
    return `Please tell: ${label.toLowerCase()}.`;
  }
  const label = field.label.hi.replace(/\s*\(.*?\)\s*/g, " ").trim();
  if (field.type === "yesno" || field.type === "yesno_na") return `${label}? हाँ या नहीं?`;
  if (field.type === "number") return `${label} कितना है${field.unit ? ` (${field.unit})` : ""}?`;
  if (field.type === "date") return `${label} क्या है?`;
  if (field.type === "select" || field.type === "multiselect") {
    const opts = (field.options ?? []).slice(0, 4).map((o) => o.label.hi).join(", ");
    return `${label}? (${opts})`;
  }
  return `${label} बताइए।`;
}

export { getForm };
