import { describe, expect, it } from "vitest";
import { localDateISO } from "@/lib/age";
import type { SubjectMember } from "@/forms/types";
import { evaluateRules } from "./danger";
import { briefingText, dueForMember, sortDue, type SubmissionLite } from "./due";
import { incentivesFor, RATES } from "./incentives";

const TODAY = new Date(2026, 10, 30);
const T = localDateISO(TODAY);
const daysAgo = (d: number) => localDateISO(new Date(2026, 10, 30 - d));
const person = (p: Partial<SubjectMember> = {}): SubjectMember => ({
  id: "m1", name: "Test", sex: "F", date_of_birth: null, age_years: 28, is_pregnant: false, lmp_date: null, residence_status: "resident", ...p,
});
const level = (code: string, data: Record<string, unknown>, member = person(), visit?: string) =>
  evaluateRules(code, data, { member, visit, today: TODAY }).level;
const ids = (code: string, data: Record<string, unknown>, member = person(), visit?: string) =>
  evaluateRules(code, data, { member, visit, today: TODAY }).hits.map((h) => h.id);

describe("ANC danger rules (boundaries)", () => {
  it("BP: 139/89 green, 140/90 amber, 160/110 red", () => {
    expect(level("F6", { bp_systolic: 139, bp_diastolic: 89 })).toBe("green");
    expect(level("F6", { bp_systolic: 140, bp_diastolic: 80 })).toBe("amber");
    expect(level("F6", { bp_systolic: 130, bp_diastolic: 90 })).toBe("amber");
    expect(level("F6", { bp_systolic: 160, bp_diastolic: 100 })).toBe("red");
    expect(level("F6", { bp_systolic: 150, bp_diastolic: 110 })).toBe("red");
  });
  it("high BP with albumin in urine is red (pre-eclampsia risk)", () => {
    expect(ids("F6", { bp_systolic: 145, bp_diastolic: 92, urine_albumin: "present" })).toContain("R-MH-02");
  });
  it("Hb: 6.9 red, 7.0 amber, 10.9 amber, 11 green", () => {
    expect(level("F6", { hb: 6.9 })).toBe("red");
    expect(level("F6", { hb: 7.0 })).toBe("amber");
    expect(level("F6", { hb: 10.9 })).toBe("amber");
    expect(level("F6", { hb: 11 })).toBe("green");
  });
  it("reduced movements count only after 28 weeks", () => {
    expect(level("F6", { fetal_movements: "decreased" }, person({ is_pregnant: true, lmp_date: daysAgo(30 * 7) }))).toBe("red");
    expect(level("F6", { fetal_movements: "decreased" }, person({ is_pregnant: true, lmp_date: daysAgo(20 * 7) }))).toBe("green");
  });
  it("bleeding and convulsions are red; twins amber", () => {
    expect(level("F6", { high_risk_signs: ["vaginal_bleeding"] })).toBe("red");
    expect(level("F6", { high_risk_signs: ["convulsions"] })).toBe("red");
    expect(level("F6", { high_risk_signs: ["twins"] })).toBe("amber");
  });
  it("lists red reasons before amber ones", () => {
    const hits = evaluateRules("F6", { hb: 9, bp_systolic: 170, bp_diastolic: 100 }, { member: null, today: TODAY }).hits;
    expect(hits.map((h) => h.level)).toEqual(["red", "amber"]);
  });
});

describe("Newborn rules (thresholds printed on the HBNC form)", () => {
  const baby = person({ date_of_birth: daysAgo(7), age_years: 0, sex: "M" });
  it("any sepsis sign is red", () => {
    expect(level("F3", { sepsis_fast_breathing: "yes" }, baby, "day-7")).toBe("red");
    expect(level("F3", { sepsis_fast_breathing: "no", sepsis_feeding_less: "no" }, baby, "day-7")).toBe("green");
  });
  it("temperature: >99 °F red, <97 amber, <95.9 red", () => {
    expect(level("F3", { temperature_f: 99.1 }, baby, "day-7")).toBe("red");
    expect(level("F3", { temperature_f: 98.4 }, baby, "day-7")).toBe("green");
    expect(level("F3", { temperature_f: 96.9 }, baby, "day-7")).toBe("amber");
    expect(level("F3", { temperature_f: 95.8 }, baby, "day-7")).toBe("red");
  });
  it("weight: <1.8 kg red, <2.5 amber", () => {
    expect(level("F3", { weight_kg: 1.79 }, baby, "day-7")).toBe("red");
    expect(level("F3", { weight_kg: 2.49 }, baby, "day-7")).toBe("amber");
    expect(level("F3", { weight_kg: 2.5 }, baby, "day-7")).toBe("green");
  });
  it("mother: more than 5 pads a day is red", () => {
    expect(level("F3", { pads_per_day: 6 }, baby, "day-7")).toBe("red");
    expect(level("F3", { pads_per_day: 5 }, baby, "day-7")).toBe("green");
  });
  it("jaundice: amber at day 7, red after 14 days", () => {
    expect(level("F3", { jaundice: "yes" }, baby, "day-7")).toBe("amber");
    expect(level("F3", { jaundice: "yes" }, person({ date_of_birth: daysAgo(20) }), "day-21")).toBe("red");
  });
});

describe("CBAC rules (as printed on the form)", () => {
  const man = person({ sex: "M", age_years: 52 });
  it("score above 4 is amber; exactly 4 is not", () => {
    expect(level("F2", { age: 52, tobacco: "daily", alcohol_daily: "no", waist_cm: 85, activity_150: "yes", family_history: "yes" }, man)).toBe("amber"); // 2+2+0+0+0+2 = 6
    expect(level("F2", { age: 45, tobacco: "past_or_sometimes", alcohol_daily: "yes", waist_cm: 95, activity_150: "yes", family_history: "no" }, man)).toBe("green"); // 1+1+1+1 = 4
  });
  it("any Part B symptom means immediate referral (red)", () => {
    expect(level("F2", { b1_cough_2w: "yes" }, man)).toBe("red");
    expect(level("F2", { b1_cough_2w: "no", b1_breathless: "no" }, man)).toBe("green");
  });
});

describe("other forms", () => {
  it("death of a woman 15-49 is red until the MO is informed", () => {
    const w = person({ age_years: 32 });
    expect(level("F13", { mo_informed_24h: "no" }, w)).toBe("red");
    expect(level("F13", { mo_informed_24h: "yes" }, w)).toBe("green");
  });
  it("malaria: severe red, positive amber, positive in pregnancy red", () => {
    expect(level("F11", { rdt_result: "pf" })).toBe("amber");
    expect(level("F11", { rdt_result: "pf", pregnant: "yes" })).toBe("red");
    expect(level("F11", { rdt_result: "negative", suspected_severe: "yes" })).toBe("red");
  });
  it("severe underweight not referred to NRC is red", () => {
    expect(level("F4", { severe_underweight_red: "yes", referred_nrc: "no" })).toBe("red");
    expect(level("F4", { severe_underweight_red: "yes", referred_nrc: "yes" })).toBe("green");
  });
  it("forms without rules are green", () => {
    expect(level("F14", { attendance: 40 })).toBe("green");
  });
});

describe("due list", () => {
  it("a 7-day-old with no visits: day-7 newborn visit due today, plus the MCP card entry", () => {
    const items = dueForMember(person({ name: "Baby", date_of_birth: daysAgo(7), age_years: 0 }), [], [], TODAY);
    const hbnc = items.find((i) => i.formCode === "F3")!;
    expect(hbnc.visit).toBe("day-7");
    expect(hbnc.due).toBe(T);
    expect(hbnc.status).toBe("today");
    expect(items.some((i) => i.formCode === "F8")).toBe(true);
  });
  it("after day-7 is done, the next newborn visit (day 14) shows only when close", () => {
    const subs: SubmissionLite[] = [{ form_code: "F3", visit_label: "day-7", data: {}, submitted_at: TODAY.toISOString() }];
    const at8 = dueForMember(person({ date_of_birth: daysAgo(8), age_years: 0 }), subs, [], TODAY).find((i) => i.formCode === "F3");
    expect(at8).toBeUndefined(); // day 14 is 6 days away
    const at12 = dueForMember(person({ date_of_birth: daysAgo(12), age_years: 0 }), subs, [], TODAY).find((i) => i.formCode === "F3");
    expect(at12?.visit).toBe("day-14");
    expect(at12?.status).toBe("soon");
  });
  it("delivery due soon and ANC are listed for a pregnant woman", () => {
    const items = dueForMember(person({ is_pregnant: true, lmp_date: daysAgo(275) }), [], [], TODAY);
    expect(items.map((i) => i.formCode)).toEqual(expect.arrayContaining(["F7"]));
    const early = dueForMember(person({ is_pregnant: true, lmp_date: daysAgo(70) }), [], [], TODAY);
    expect(early.find((i) => i.formCode === "F6")?.visit).toBe("anc-1");
  });
  it("vaccines: next missing group from the schedule", () => {
    const subs: SubmissionLite[] = [{ form_code: "F8", visit_label: null, data: { bcg: daysAgo(60), opv_0: daysAgo(60), hepb_0: daysAgo(60) }, submitted_at: TODAY.toISOString() }];
    const it6w = dueForMember(person({ date_of_birth: daysAgo(60), age_years: 0 }), subs, [], TODAY).find((i) => i.formCode === "F8");
    expect(it6w?.title.en).toContain("6-week");
    expect(it6w?.status).toBe("overdue");
  });
  it("CBAC for adults 30+ until done; not again within a year", () => {
    expect(dueForMember(person({ age_years: 45 }), [], [], TODAY).some((i) => i.formCode === "F2")).toBe(true);
    const done: SubmissionLite[] = [{ form_code: "F2", visit_label: null, data: {}, submitted_at: TODAY.toISOString() }];
    expect(dueForMember(person({ age_years: 45 }), done, [], TODAY).some((i) => i.formCode === "F2")).toBe(false);
  });
  it("open red alerts come first, CBAC last", () => {
    const alerts = [{ id: "a1", member_id: "m1", level: "red" as const, reason: "हाई बीपी", status: "open", created_at: TODAY.toISOString() }];
    const items = sortDue(dueForMember(person({ age_years: 40, is_pregnant: true, lmp_date: daysAgo(100) }), [], alerts, TODAY));
    expect(items[0].formCode).toBe("ALERT");
    expect(items.at(-1)?.formCode).toBe("F2");
  });
  it("people who moved away or died have nothing due", () => {
    expect(dueForMember(person({ age_years: 45, residence_status: "deceased" }), [], [], TODAY)).toEqual([]);
  });
  it("briefing names the top items and counts pending CBAC", () => {
    const items = [
      ...dueForMember(person({ id: "b", name: "Baby of Rekha", date_of_birth: daysAgo(7), age_years: 0 }), [], [], TODAY),
      ...Array.from({ length: 8 }, (_, i) => dueForMember(person({ id: `a${i}`, name: `Adult ${i}`, age_years: 40 }), [], [], TODAY)).flat(),
    ];
    const text = briefingText("Sunita Devi", items, 3);
    expect(text).toMatch(/^नमस्ते Sunita जी।/);
    expect(text).toContain("Baby of Rekha: नवजात भ्रमण, दिन 7");
    expect(text).toContain("लोगों का सीबैक बाकी है");
  });
});

describe("incentives (NHM 2025-26 national rates)", () => {
  const ctx = (visit?: string, earlier: SubmissionLite[] = [], member = person()) => ({ member, visit, today: TODAY, earlier });
  const codes = (r: { code: string }[]) => r.map((x) => x.code);

  it("CBAC: Rs 10, once per person", () => {
    expect(incentivesFor("F2", {}, ctx())).toEqual([RATES.CBAC_FORM]);
    expect(incentivesFor("F2", {}, ctx(undefined, [{ form_code: "F2", visit_label: null, data: {}, submitted_at: "x" }]))).toEqual([]);
  });
  it("HBNC: Rs 250 only when the full set is done (6 visits after a facility birth)", () => {
    const visit = (d: string) => ({ form_code: "F3", visit_label: d, data: {}, submitted_at: "x" });
    const five = ["card", "day-3", "day-7", "day-14", "day-21", "day-28"].map(visit);
    expect(incentivesFor("F3", {}, ctx("day-28", five.slice(0, 5)))).toEqual([]);
    expect(incentivesFor("F3", {}, ctx("day-42", five))).toEqual([RATES.HBNC_FULL]);
  });
  it("home birth needs the day-1 visit too", () => {
    const visit = (d: string, data = {}) => ({ form_code: "F3", visit_label: d, data, submitted_at: "x" });
    const subs = [visit("card", { delivery_place: "home" }), ...["day-3", "day-7", "day-14", "day-21", "day-28"].map((d) => visit(d))];
    expect(incentivesFor("F3", {}, ctx("day-42", subs))).toEqual([]);
  });
  it("HBYC Rs 50 per visit, not twice for the same month", () => {
    expect(incentivesFor("F4", {}, ctx("month-3"))).toEqual([RATES.HBYC_VISIT]);
    expect(incentivesFor("F4", {}, ctx("month-3", [{ form_code: "F4", visit_label: "month-3", data: {}, submitted_at: "x" }]))).toEqual([]);
  });
  it("institutional delivery in a public facility earns JSY Rs 300; private does not", () => {
    expect(codes(incentivesFor("F7", { place: "phc" }, ctx()))).toEqual(["JSY_DELIVERY"]);
    expect(incentivesFor("F7", { place: "other_private" }, ctx())).toEqual([]);
  });
  it("high-risk pregnancy follow-up Rs 100, at most 3 times", () => {
    const hr = (n: number) => Array.from({ length: n }, () => ({ form_code: "F6", visit_label: "anc-1", data: {}, submitted_at: "x", risk_level: "amber" }));
    expect(codes(incentivesFor("F6", {}, { ...ctx("anc-2", hr(2)), riskLevel: "amber" }))).toEqual(["HRP_VISIT"]);
    expect(incentivesFor("F6", {}, { ...ctx("anc-3", hr(3)), riskLevel: "amber" })).toEqual([]);
  });
  it("meetings: VHND Rs 200, VHSNC Rs 150", () => {
    expect(incentivesFor("F14", { meeting_type: "vhnd" }, ctx())).toEqual([RATES.VHND]);
    expect(incentivesFor("F14", { meeting_type: "vhsnc" }, ctx())).toEqual([RATES.VHSNC]);
  });
});
