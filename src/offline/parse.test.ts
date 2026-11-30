import { describe, expect, it } from "vitest";
import { getForm } from "@/forms/registry";
import { voiceFields } from "@/forms/voice";
import type { FormContext } from "@/forms/types";
import { allNumbers, readNumber, tokenise } from "./hindi-numbers";
import { parseAnswer, parseTranscript } from "./parse";

const num = (s: string) => readNumber(tokenise(s), 0)?.value;

describe("Hindi numbers", () => {
  it("reads irregular words 1-100", () => {
    expect([num("एक"), num("उनचास"), num("बासठ"), num("नब्बे"), num("निन्यानवे"), num("सौ")]).toEqual([1, 49, 62, 90, 99, 100]);
  });
  it("reads hundreds and thousands", () => {
    expect(num("एक सौ पचास")).toBe(150);
    expect(num("दो सौ")).toBe(200);
    expect(num("दो हज़ार चार सौ")).toBe(2400);
  });
  it("reads fractions and decimals", () => {
    expect(num("साढ़े नौ")).toBe(9.5);
    expect(num("डेढ़")).toBe(1.5);
    expect(num("ढाई")).toBe(2.5);
    expect(num("सवा दो")).toBe(2.25);
    expect(num("पौने तीन")).toBe(2.75);
    expect(num("नौ पॉइंट पांच")).toBe(9.5);
  });
  it("accepts spelling variants and digits", () => {
    expect(num("पाँच")).toBe(5);
    expect(num("150")).toBe(150);
    expect(num("१५०")).toBe(150);
  });
  it("finds all numbers in a sentence", () => {
    expect(allNumbers(tokenise("बीपी एक सौ पचास बाई सौ है")).map((n) => n.value)).toEqual([150, 100]);
  });
});

const ctxFor = (visit?: string): FormContext => ({ visit, member: null, today: new Date(2026, 10, 30) });
const fill = (code: string, transcript: string, visit?: string) => parseTranscript(transcript, voiceFields(getForm(code)!, {}, ctxFor(visit))).values;

// Transcripts below are what the offline model actually produced from the test recordings.
describe("offline filling from real offline transcripts", () => {
  it("ANC: BP, Hb (heard as 'एच पी'), iron tablets", () => {
    const v = fill("F6", "सुनीता का बीपी एक सौ पचास बाई सौ है एच पी साढ़े नौ है पैरों में सूजन है कल से सरदर्द भी है आयरन की तीस गोलियां दीं बच्चे की हलचल ठीक है", "anc-2");
    expect(v).toMatchObject({ bp_systolic: 150, bp_diastolic: 100, hb: 9.5, ifa_tablets: 30 });
  });
  it("ANC correction: takes the BP said last, and the weight", () => {
    const v = fill("F6", "बीपी एक सौ चालीस बाई नब्बे नहीं नहीं गलत बोला एक सौ पचास बाय नब्बे है वज़न बासठ किलो", "anc-3");
    expect(v).toMatchObject({ bp_systolic: 150, bp_diastolic: 90, weight_kg: 62 });
  });
  it("Newborn: weight in kilo and gram, sepsis signs, jaundice negated", () => {
    const v = fill("F3", "बच्चा ठीक है जिंदा है वजन दो किलो चार सौ ग्राम दूध ठीक से नहीं पी रहा सास बहुत तेज़ चल रही है पीलापन नहीं है माँ दिन में तीन बार खाना खा रही है", "day-7");
    expect(v).toMatchObject({ v_baby_alive: "yes", weight_kg: 2.4, sepsis_fast_breathing: "yes", jaundice: "no", meals_24h: 3 });
  });
  it("CBAC: negatives and 'never'", () => {
    const v = fill("F2", "खांसी नहीं है सास नहीं फूलती मुंह में कोई छाला नहीं है तंबाकू कभी नहीं खाया");
    expect(v).toMatchObject({ b1_cough_2w: "no", b1_breathless: "no", b1_mouth_ulcer: "no", tobacco: "never" });
  });
  it("CBAC: waist and age-free risk answers", () => {
    const v = fill("F2", "रोज़ बीदी पीते हैं शराब रोज़ नहीं पीते कमर का नाप एक सौ दो सेंटीमीटर कसरत नहीं करते पिताजी को शुगर थी");
    expect(v).toMatchObject({ waist_cm: 102, alcohol_daily: "no", activity_150: "no", family_history: "yes" });
  });
  it("Meeting: attendance", () => {
    expect(fill("F14", "आट गाउन म द एच एन डी था चालीस लोग आए")).toMatchObject({ attendance: 40 });
  });
});

describe("one answer to one question (the reliable offline path)", () => {
  const anc = getForm("F6")!;
  const field = (id: string) => anc.sections.flatMap((s) => s.fields).find((f) => f.id === id)!;
  it("numbers", () => {
    expect(parseAnswer("साढ़े नौ", field("hb"))).toBe(9.5);
    expect(parseAnswer("एक सौ बीस", field("bp_systolic"))).toBe(120);
    expect(parseAnswer("पांच सौ", field("hb"))).toBeUndefined(); // outside 3-18
  });
  it("yes and no", () => {
    expect(parseAnswer("हाँ दी", field("albendazole_given"))).toBe("yes");
    expect(parseAnswer("नहीं दी", field("albendazole_given"))).toBe("no");
    expect(parseAnswer("पता नहीं", field("albendazole_given"))).toBe("no");
  });
  it("options", () => {
    expect(parseAnswer("कम है", field("fetal_movements"))).toBe("decreased");
    expect(parseAnswer("सामान्य", field("fetal_movements"))).toBe("normal");
  });
});

describe("stage demo recording (on-phone model output)", () => {
  it("reads the red ANC visit, even with बाई heard as बा", () => {
    const form = getForm("F6")!;
    const ctx: FormContext = { today: new Date("2026-11-30"), visit: "anc-2", member: null } as unknown as FormContext;
    const text = "सुनीता का बीपी एक सौ साठ बा एक सौ दस है एच बी साढ़े आठ है दो दिन से तेज़ सिरदर्द है और धुंधला दिख रहा है पैरों में सूजन है आयरन की तीस गोलियां दीं बच्चे की हलचल ठीक है";
    const r = parseTranscript(text, voiceFields(form, {}, ctx));
    expect(r.values).toMatchObject({ bp_systolic: 160, bp_diastolic: 110, hb: 8.5, ifa_tablets: 30 });
  });
});
