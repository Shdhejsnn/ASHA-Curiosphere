import { describe, expect, it } from "vitest";
import { getForm } from "./registry";
import { readBackText } from "./readback";
import { buildVoicePrompt, buildVoiceSchema, evidenceInTranscript, questionFor, validateExtraction, voiceFields } from "./voice";
import type { FormContext } from "./types";

const TODAY = new Date(2026, 10, 30);
const anc = getForm("F6")!;
const ctx: FormContext = {
  visit: "anc-2",
  today: TODAY,
  member: { id: "m", name: "Sunita", sex: "F", date_of_birth: null, age_years: 28, is_pregnant: true, lmp_date: "2026-04-27", residence_status: "resident" },
};
const transcript = "सुनीता 7 महीने की प्रेग्नेंट है। बीपी 150/100 है। एचपी 9.5 है। पैरों में सूजन है।";

describe("voice schema", () => {
  const fields = voiceFields(anc, {}, ctx);
  const schema = buildVoiceSchema(fields) as { properties: { values: { properties: Record<string, { enum?: string[] }> } } };

  it("offers only this form's visible, non-computed fields", () => {
    const ids = Object.keys(schema.properties.values.properties);
    expect(ids).toContain("bp_systolic");
    expect(ids).toContain("high_risk_signs");
    expect(ids).not.toContain("weeks"); // computed
    expect(ids).not.toContain("cbac_score");
  });

  it("restricts choice fields to their option values", () => {
    expect(schema.properties.values.properties.fetal_movements.enum).toEqual(["normal", "increased", "decreased", "absent"]);
  });

  it("can focus on one field for a follow-up answer", () => {
    expect(voiceFields(anc, {}, ctx, "hb").map((f) => f.id)).toEqual(["hb"]);
  });

  it("puts today's date, the person and the transcript in the prompt", () => {
    const p = buildVoicePrompt({ form: anc, fields, transcript, ctx });
    expect(p).toContain("Today: 2026-11-30");
    expect(p).toContain("Sunita");
    expect(p).toContain(transcript);
  });
});

describe("validating what the model returned", () => {
  const fields = voiceFields(anc, {}, ctx);

  it("keeps valid values with evidence from the transcript", () => {
    const r = validateExtraction(
      fields,
      { values: { bp_systolic: 150, bp_diastolic: 100, hb: 9.5 }, evidence: { bp_systolic: "बीपी 150/100", bp_diastolic: "150/100", hb: "एचपी 9.5" } },
      TODAY,
      transcript
    );
    expect(r.values).toEqual({ bp_systolic: 150, bp_diastolic: 100, hb: 9.5 });
    expect(r.lowConfidence).toEqual([]);
  });

  it("rejects out-of-range numbers instead of filling them", () => {
    const r = validateExtraction(fields, { values: { bp_systolic: 1500, hb: 95 } }, TODAY, transcript);
    expect(r.values).toEqual({});
    expect(r.rejected.map((x) => x.id).sort()).toEqual(["bp_systolic", "hb"]);
  });

  it("drops unknown fields and invalid options", () => {
    const r = validateExtraction(fields, { values: { made_up: 1, fetal_movements: "kicking" } }, TODAY, transcript);
    expect(r.values).toEqual({});
    expect(r.rejected).toEqual([{ id: "fetal_movements", value: "kicking", reason: "not one of the options" }]);
  });

  it("marks values not actually heard as unsure", () => {
    const r = validateExtraction(fields, { values: { visit_date: "2026-11-30" }, evidence: { visit_date: "Today: 2026-11-30" } }, TODAY, transcript);
    expect(r.values.visit_date).toBe("2026-11-30");
    expect(r.lowConfidence).toEqual(["visit_date"]);
  });

  it("rejects dates in the future", () => {
    const r = validateExtraction(fields, { values: { visit_date: "2027-01-01" } }, TODAY, transcript);
    expect(r.rejected[0]).toMatchObject({ id: "visit_date", reason: "date is in the future" });
  });

  it("matches evidence ignoring spaces and punctuation", () => {
    expect(evidenceInTranscript("बीपी 150 / 100", "बीपी 150/100 है।")).toBe(true);
    expect(evidenceInTranscript("weight 3 kg", "BP 120/80")).toBe(false);
  });

  it("keeps only valid sub-fields of repeated rows (babies)", () => {
    const delivery = getForm("F7")!;
    const df = voiceFields(delivery, {}, { today: TODAY });
    const r = validateExtraction(df, { values: { babies: [{ sex: "F", birth_weight_kg: 2.6, bogus: 1 }, { sex: "X" }] } }, TODAY, "");
    expect(r.values.babies).toEqual([{ sex: "F", birth_weight_kg: 2.6 }]);
  });
});

describe("statements as the source of truth", () => {
  const hbnc = getForm("F3")!;
  const hctx: FormContext = { visit: "day-7", today: TODAY, member: null };
  const fields = voiceFields(hbnc, {}, hctx);
  const said = "बच्चा ज़िंदा है। पीलापन नहीं है। मां दिन में तीन बार खाना खा रही है।";
  const raw = {
    statements: [
      { quote: "बच्चा ज़िंदा है", fields: ["v_baby_alive"] },
      { quote: "पीलापन नहीं है", fields: ["jaundice"] },
      { quote: "मां दिन में तीन बार खाना खा रही है", fields: ["meals_24h"] },
    ],
    values: { v_baby_alive: "yes", mother_referred: "no", mother_referral_detail: "none" },
  };

  it("drops values nobody said (no statement, no matching words)", () => {
    const r = validateExtraction(fields, raw, TODAY, said);
    expect(r.values).toEqual({ v_baby_alive: "yes" });
  });

  it("lists fields that were stated but left empty, with their words", () => {
    const r = validateExtraction(fields, raw, TODAY, said);
    expect(r.statedButEmpty).toEqual([
      { field: "jaundice", quotes: ["पीलापन नहीं है"] },
      { field: "meals_24h", quotes: ["मां दिन में तीन बार खाना खा रही है"] },
    ]);
  });
});

describe("questions and read-back", () => {
  it("asks in Hindi using the form's own label", () => {
    const hb = anc.sections.flatMap((s) => s.fields).find((f) => f.id === "hb")!;
    expect(questionFor(hb)).toBe("हीमोग्लोबिन कितना है (g/dL)?");
  });

  it("reads back filled values in form order, in words", () => {
    const text = readBackText("F6", { hb: 9.5, bp_systolic: 150, fetal_movements: "normal" }, ["bp_systolic", "hb", "fetal_movements"], ctx);
    expect(text).toBe("बीपी ऊपर वाला: 150 mmHg। हीमोग्लोबिन: 9.5 g/dL। बच्चे की हलचल: सामान्य। सही है?");
  });
});
