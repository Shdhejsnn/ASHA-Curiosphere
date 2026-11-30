import type { FieldDef, Values } from "@/forms/types";
import { allNumbers, normaliseHindi, readNumber, tokenise, type NumberMatch } from "./hindi-numbers";

// Offline voice filling, without any AI: the offline model's Hindi transcript
// is matched against the open form's fields with fixed rules. Every value
// found this way is marked unsure (yellow) so the ASHA confirms it; when the
// phone is back online the cloud model can do better. The reliable offline
// path is one question at a time (parseAnswer), where the answer is just a
// number, a yes/no or one of a few options.

export interface OfflineResult {
  values: Values;
  evidence: Record<string, string>;
}

const NEGATIONS = new Set(["नहीं", "नही", "ना", "नहि", "न", "नो", "no", "nahi", "नहीँ"].map(normaliseHindi));
const YES_WORDS = new Set(["हाँ", "हां", "हा", "जी", "हम्म", "यस", "yes", "haan", "हान", "जी हाँ", "बिल्कुल", "सही"].map(normaliseHindi));
const BY_WORDS = new Set(["बाई", "बाय", "बा", "by", "बटा", "/"].map(normaliseHindi));
const KILO = new Set(["किलो", "किलोग्राम", "kg", "केजी"].map(normaliseHindi));
const GRAM = new Set(["ग्राम", "gram", "ग्राम्स"].map(normaliseHindi));

// Words that appear in many labels or in every sentence: never keywords.
const STOP = new Set(
  [
    "का", "की", "के", "को", "में", "से", "पर", "है", "हैं", "था", "थी", "और", "या", "कितना", "कितनी", "क्या", "कब", "कौन",
    "दिन", "बार", "हुआ", "हुई", "हुए", "गया", "गई", "दी", "दिया", "दिए", "किया", "लिया", "रहा", "रही", "रहे", "भी", "तो",
    "कोई", "कुछ", "बहुत", "ज़्यादा", "ज्यादा", "कम", "सही", "अभी", "अगर", "नहीं", "लागू", "अन्य", "जाँच", "जांच", "बच्चे",
    "बच्चा", "माँ", "मां", "महिला", "पुरुष", "हाँ", "हां", "आप", "आपके", "हफ़्ते", "हफ्ते", "साल", "उम्र", "तारीख", "नाम",
  ].map(normaliseHindi)
);

// Extra spoken words per field, in Devanagari (labels alone miss common speech).
const SYNONYMS: Record<string, string[]> = {
  bp_systolic: ["बीपी", "ब्लड प्रेशर"],
  bp_diastolic: ["बीपी", "ब्लड प्रेशर"],
  hb: ["एचबी", "एच बी", "एचपी", "एच पी", "हीमोग्लोबिन", "खून"],
  weight_kg: ["वजन", "वज़न"],
  fe_weight_kg: ["वजन", "वज़न"],
  birth_weight_g: ["वजन", "वज़न"],
  temperature_f: ["बुखार", "तापमान", "टेम्परेचर"],
  fe_temperature_f: ["तापमान", "टेम्परेचर"],
  mother_temperature_f: ["माँ", "तापमान"],
  ifa_tablets: ["आयरन", "गोली", "गोलियां"],
  waist_cm: ["कमर"],
  fever_days: ["बुखार"],
  attendance: ["लोग", "आए"],
  children_weighed: ["बच्चों", "वजन"],
  meals_24h: ["खाना"],
  pads_per_day: ["पैड"],
  sepsis_fast_breathing: ["सांस", "साँस", "सास"],
  sepsis_feeding_less: ["दूध"],
  jaundice: ["पीलिया", "पीलापन", "पीला"],
  b1_cough_2w: ["खांसी", "खासी"],
  b1_breathless: ["सांस", "साँस", "सास"],
  b1_mouth_ulcer: ["छाला", "छाले"],
  tobacco: ["तंबाकू", "बीड़ी", "बीडी", "बीदी", "गुटखा", "खैनी", "सिगरेट"],
  alcohol_daily: ["शराब", "दारू"],
  family_history: ["शुगर", "बीपी", "दिल"],
  activity_150: ["कसरत", "व्यायाम", "चलना"],
  v_baby_alive: ["जिंदा", "ज़िंदा", "जीवित"],
};

const phrase = (s: string) => tokenise(s);

/** Keywords for each field: its synonyms plus words of its Hindi label that no other field here uses. */
export function fieldKeywords(fields: FieldDef[]): Map<string, string[][]> {
  const labelWords = new Map(fields.map((f) => [f.id, new Set(tokenise(f.label.hi).filter((w) => w.length >= 3 && !STOP.has(w) && !/^\d/.test(w)))]));
  const counts = new Map<string, number>();
  for (const words of labelWords.values()) for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
  const out = new Map<string, string[][]>();
  for (const f of fields) {
    const own = [...(labelWords.get(f.id) ?? [])].filter((w) => (counts.get(w) ?? 0) === 1).map((w) => [w]);
    out.set(f.id, [...(SYNONYMS[f.id] ?? []).map(phrase), ...own]);
  }
  return out;
}

/** Token positions where a keyword phrase occurs. */
function findPhrase(tokens: string[], p: string[]): number[] {
  const hits: number[] = [];
  for (let i = 0; i + p.length <= tokens.length; i++) if (p.every((w, k) => tokens[i + k] === w)) hits.push(i);
  return hits;
}

const negatedNear = (tokens: string[], at: number) => tokens.slice(Math.max(0, at - 1), at + 5).some((t) => NEGATIONS.has(t));

/** Weight: "दो किलो चार सौ ग्राम" 2.4 kg, "2400 ग्राम" 2.4 kg (or grams if the field is in grams). */
function weightNear(tokens: string[], numbers: NumberMatch[], at: number, unit?: string): { value: number; m: NumberMatch } | null {
  const after = numbers.filter((n) => n.start >= at && n.start - at <= 6);
  for (const n of after) {
    const next = tokens[n.end];
    if (KILO.has(next)) {
      let kg = n.value;
      const g = readNumber(tokens, n.end + 1);
      if (g && GRAM.has(tokens[g.end])) kg += g.value / 1000;
      return { value: unit === "g" ? Math.round(kg * 1000) : Math.round(kg * 1000) / 1000, m: n };
    }
    if (GRAM.has(next)) return { value: unit === "g" ? n.value : n.value / 1000, m: n };
  }
  return null;
}

/** Fills what it can from a free-form Hindi transcript. */
export function parseTranscript(transcript: string, fields: FieldDef[]): OfflineResult {
  const tokens = tokenise(transcript);
  const numbers = allNumbers(tokens);
  const keywords = fieldKeywords(fields);
  const values: Values = {};
  const evidence: Record<string, string> = {};
  const used = new Set<number>(); // number starts already assigned
  const quote = (a: number, b: number) => tokens.slice(Math.max(0, a), Math.min(tokens.length, b)).join(" ");

  // BP: "<n> बाई <n>", taking the last one said (people correct themselves).
  const bpFields = fields.filter((f) => f.id === "bp_systolic" || f.id === "bp_diastolic");
  if (bpFields.length) {
    for (let k = 0; k + 1 < numbers.length; k++) {
      const a = numbers[k];
      const b = numbers[k + 1];
      if (b.start === a.end + 1 && BY_WORDS.has(tokens[a.end])) {
        values.bp_systolic = a.value;
        values.bp_diastolic = b.value;
        evidence.bp_systolic = evidence.bp_diastolic = quote(a.start, b.end);
        used.add(a.start).add(b.start);
      }
    }
  }

  for (const f of fields) {
    if (f.id in values || f.type === "computed" || f.type === "repeat") continue;
    const hits = (keywords.get(f.id) ?? []).flatMap((p) => findPhrase(tokens, p).map((at) => ({ at, len: p.length })));
    if (!hits.length) continue;
    const last = hits.sort((a, b) => a.at - b.at).at(-1)!;

    if (f.type === "number") {
      if (f.unit === "kg" || f.unit === "g") {
        const w = weightNear(tokens, numbers, last.at, f.unit);
        if (w) {
          values[f.id] = w.value;
          evidence[f.id] = quote(last.at, w.m.end + 3);
          used.add(w.m.start);
          continue;
        }
      }
      // nearest unused number after the keyword (within 6 words), else just before it
      const after = numbers.find((n) => n.start > last.at && n.start - last.at <= 6 && !used.has(n.start));
      const before = [...numbers].reverse().find((n) => n.end <= last.at && last.at - n.end <= 2 && !used.has(n.start));
      const n = after ?? before;
      if (n && (f.min === undefined || n.value >= f.min) && (f.max === undefined || n.value <= f.max)) {
        values[f.id] = n.value;
        evidence[f.id] = quote(Math.min(n.start, last.at), Math.max(n.end, last.at + last.len));
        used.add(n.start);
      }
      continue;
    }
    if (f.type === "yesno" || f.type === "yesno_na") {
      values[f.id] = negatedNear(tokens, last.at) ? "no" : "yes";
      evidence[f.id] = quote(last.at - 1, last.at + 5);
      continue;
    }
    if (f.type === "select" && f.options) {
      const option = matchOption(tokens.slice(Math.max(0, last.at - 3), last.at + 6), f);
      if (option) {
        values[f.id] = option;
        evidence[f.id] = quote(last.at - 3, last.at + 6);
      }
    }
  }
  return { values, evidence };
}

function matchOption(window: string[], f: FieldDef): string | null {
  const has = (p: string[]) => findPhrase(window, p).length > 0;
  // "कभी नहीं" (never) before anything else, for frequency questions
  if (has(phrase("कभी नहीं"))) {
    const never = f.options?.find((o) => o.value === "never");
    if (never) return never.value;
  }
  for (const o of f.options ?? []) {
    const all = tokenise(o.label.hi.replace(/\(.*?\)/g, "")).filter((w) => w.length >= 2);
    // Short labels like "कम" (less) are common words; use them as they are.
    const content = all.filter((w) => !STOP.has(w));
    const words = content.length ? content : all;
    if (words.length && words.every((w) => window.includes(w))) return o.value;
  }
  return null;
}

/** One spoken answer to one field's question: a number, yes/no, or an option. */
export function parseAnswer(transcript: string, field: FieldDef): unknown {
  const tokens = tokenise(transcript);
  if (field.type === "yesno" || field.type === "yesno_na") {
    if (tokens.some((t) => NEGATIONS.has(t))) return "no";
    if (tokens.some((t) => YES_WORDS.has(t))) return "yes";
    return undefined;
  }
  if (field.type === "number") {
    if (field.unit === "kg" || field.unit === "g") {
      const w = weightNear(tokens, allNumbers(tokens), 0, field.unit);
      if (w) return w.value;
    }
    const n = allNumbers(tokens)[0];
    if (!n) return undefined;
    if ((field.min !== undefined && n.value < field.min) || (field.max !== undefined && n.value > field.max)) return undefined;
    return n.value;
  }
  if (field.type === "select") return matchOption(tokens, field) ?? undefined;
  if (field.type === "text" || field.type === "textarea") return transcript.trim() || undefined;
  return undefined;
}
