import { ageInDays } from "@/lib/age";
import type { SubjectMember, Values } from "@/forms/types";
import type { SubmissionLite } from "./due";

// ASHA incentives earned by a submitted form, at the national rates in
// "ASHA Incentives, Annexure I, 2025-26" (National Health Mission):
// https://www.nhm.gov.in/New-Update-2025-26/ASHA-incentive/ASHA%20Incentives.pdf
// States pay different amounts for some items (high-focus states, top-ups);
// this table is the national default and is meant to be replaced per state.
// Rural rates are used (the demo village is rural).

export interface IncentiveRate {
  code: string;
  amount: number;
  en: string;
  hi: string;
  /** Annexure I section and item, for the verifier. */
  ref: string;
}

export const RATES = {
  HBNC_FULL: { code: "HBNC_FULL", amount: 250, en: "Home-based newborn care: all visits done", hi: "नवजात गृह देखभाल: सभी भ्रमण पूरे", ref: "II.1" },
  HBYC_VISIT: { code: "HBYC_VISIT", amount: 50, en: "Young child home visit", hi: "छोटे बच्चे का गृह भ्रमण", ref: "II.2" },
  LBW_FOLLOWUP: { code: "LBW_FOLLOWUP", amount: 50, en: "Quarterly follow-up of low-birth-weight / SNCU baby", hi: "कम वज़न / एसएनसीयू शिशु का त्रैमासिक फ़ॉलो-अप", ref: "II.3" },
  CHILD_DEATH: { code: "CHILD_DEATH", amount: 50, en: "Reporting death of a child under 5", hi: "5 साल से कम बच्चे की मृत्यु की सूचना", ref: "II.4" },
  JSY_ANC: { code: "JSY_ANC", amount: 300, en: "JSY: ensuring antenatal care (rural)", hi: "जेएसवाई: प्रसव पूर्व देखभाल (ग्रामीण)", ref: "I.1a" },
  JSY_DELIVERY: { code: "JSY_DELIVERY", amount: 300, en: "JSY: facilitating institutional delivery (rural)", hi: "जेएसवाई: संस्थागत प्रसव (ग्रामीण)", ref: "I.1b" },
  MATERNAL_DEATH: { code: "MATERNAL_DEATH", amount: 200, en: "Reporting death of a woman 15-49 within 24 hours", hi: "15-49 वर्ष की महिला की मृत्यु की 24 घंटे में सूचना", ref: "I.2" },
  HRP_VISIT: { code: "HRP_VISIT", amount: 100, en: "Mobilising high-risk pregnant woman for follow-up (max 3)", hi: "उच्च जोखिम गर्भवती को फ़ॉलो-अप के लिए ले जाना (अधिकतम 3)", ref: "I.3" },
  FULL_IMMUNISATION: { code: "FULL_IMMUNISATION", amount: 100, en: "Full immunisation of a child under 1", hi: "1 साल से कम बच्चे का पूर्ण टीकाकरण", ref: "III.1" },
  COMPLETE_IMMUNISATION: { code: "COMPLETE_IMMUNISATION", amount: 75, en: "Complete immunisation up to 2 years", hi: "2 साल तक संपूर्ण टीकाकरण", ref: "III.2" },
  DPT_BOOSTER: { code: "DPT_BOOSTER", amount: 50, en: "DPT booster at 5-6 years", hi: "5-6 साल पर डीपीटी बूस्टर", ref: "III.4" },
  ANTARA_DOSE: { code: "ANTARA_DOSE", amount: 100, en: "Injectable contraceptive (Antara) dose", hi: "इंजेक्शन गर्भनिरोधक (अंतरा) खुराक", ref: "IV.9" },
  SAM_REFERRAL: { code: "SAM_REFERRAL", amount: 100, en: "Referral of SAM child to NRC", hi: "अति कुपोषित बच्चे को एनआरसी भेजना", ref: "VII.1" },
  CBAC_FORM: { code: "CBAC_FORM", amount: 10, en: "CBAC form filled (one time per person)", hi: "सीबैक फ़ॉर्म (प्रति व्यक्ति एक बार)", ref: "XII.1" },
  RDT: { code: "RDT", amount: 15, en: "Malaria RDT or blood slide", hi: "मलेरिया आरडीटी या स्लाइड", ref: "XI.A.1" },
  TB_COMPLETION: { code: "TB_COMPLETION", amount: 1000, en: "TB treatment supporter: patient cured / treatment completed", hi: "टीबी उपचार सहायक: मरीज़ ठीक / इलाज पूरा", ref: "IX.1" },
  TB_BANK_SEEDING: { code: "TB_BANK_SEEDING", amount: 50, en: "Ni-kshay bank details collected", hi: "निक्षय बैंक जानकारी ली", ref: "IX.4" },
  VHND: { code: "VHND", amount: 200, en: "Village Health and Nutrition Day", hi: "ग्राम स्वास्थ्य एवं पोषण दिवस", ref: "Routine 1" },
  VHSNC: { code: "VHSNC", amount: 150, en: "VHSNC / MAS monthly meeting", hi: "वीएचएसएनसी / एमएएस मासिक बैठक", ref: "Routine 2" },
  BLOCK_MEETING: { code: "BLOCK_MEETING", amount: 150, en: "Monthly meeting at block PHC", hi: "ब्लॉक पीएचसी मासिक बैठक", ref: "Routine 3" },
  ADOLESCENT_MEETING: { code: "ADOLESCENT_MEETING", amount: 50, en: "Adolescent girls meeting (menstrual hygiene)", hi: "किशोरी बैठक (माहवारी स्वच्छता)", ref: "V.2" },
  SAAS_BAHU: { code: "SAAS_BAHU", amount: 200, en: "Saas Bahu Sammelan", hi: "सास-बहू सम्मेलन", ref: "IV.13" },
  MAA_MEETING: { code: "MAA_MEETING", amount: 100, en: "MAA mothers' meeting (quarterly)", hi: "माँ (MAA) बैठक (त्रैमासिक)", ref: "VII.3" },
} satisfies Record<string, IncentiveRate>;

export interface IncentiveContext {
  member: SubjectMember | null;
  visit?: string;
  today: Date;
  /** This person's earlier submissions (not including this one). */
  earlier: SubmissionLite[];
  /** Risk level of this submission. */
  riskLevel?: string;
}

const PUBLIC_FACILITIES = new Set(["dh", "chc", "phc", "sc"]);

/** Incentives this submission earns. One-time items are not repeated. */
export function incentivesFor(formCode: string, data: Values, ctx: IncentiveContext): IncentiveRate[] {
  const out: IncentiveRate[] = [];
  const earlier = (code: string) => ctx.earlier.filter((s) => s.form_code === code);
  const m = ctx.member;

  switch (formCode) {
    case "F2":
      if (earlier("F2").length === 0) out.push(RATES.CBAC_FORM);
      break;
    case "F3": {
      // Paid once the full set is done: 6 visits after a facility birth, 7 after a home birth.
      const done = new Set([...earlier("F3").map((s) => s.visit_label), ctx.visit]);
      const card = [...earlier("F3"), { form_code: "F3", visit_label: ctx.visit ?? null, data, submitted_at: null }].find((s) => s.visit_label === "card");
      const homeBirth = card?.data.delivery_place === "home";
      const needed = homeBirth ? [1, 3, 7, 14, 21, 28, 42] : [3, 7, 14, 21, 28, 42];
      const complete = needed.every((d) => done.has(`day-${d}`));
      const before = new Set(earlier("F3").map((s) => s.visit_label));
      const wasComplete = needed.every((d) => before.has(`day-${d}`));
      if (complete && !wasComplete) out.push(RATES.HBNC_FULL);
      break;
    }
    case "F4":
      if (ctx.visit && !earlier("F4").some((s) => s.visit_label === ctx.visit)) out.push(RATES.HBYC_VISIT);
      if (data.referred_nrc === "yes" && !earlier("F4").some((s) => s.data.referred_nrc === "yes")) out.push(RATES.SAM_REFERRAL);
      break;
    case "F6": {
      // JSY ANC incentive once per pregnancy, when the 4th ANC is recorded.
      if (ctx.visit === "anc-4" && !earlier("F6").some((s) => s.visit_label === "anc-4")) out.push(RATES.JSY_ANC);
      const hrpPaid = earlier("F6").filter((s) => s.risk_level === "amber" || s.risk_level === "red").length;
      if ((ctx.riskLevel === "amber" || ctx.riskLevel === "red") && hrpPaid < 3) out.push(RATES.HRP_VISIT);
      break;
    }
    case "F7":
      if (PUBLIC_FACILITIES.has(String(data.place))) out.push(RATES.JSY_DELIVERY);
      break;
    case "F8": {
      const before = earlier("F8");
      if (data.fully_immunised_1y === "yes" && !before.some((s) => s.data.fully_immunised_1y === "yes")) out.push(RATES.FULL_IMMUNISATION);
      if (data.all_vaccines_2y === "yes" && !before.some((s) => s.data.all_vaccines_2y === "yes")) out.push(RATES.COMPLETE_IMMUNISATION);
      if (typeof data.dpt_booster_2 === "string" && !before.some((s) => typeof s.data.dpt_booster_2 === "string")) out.push(RATES.DPT_BOOSTER);
      break;
    }
    case "F9":
      if (Array.isArray(data.method_in_use) && data.method_in_use.includes("antara")) out.push(RATES.ANTARA_DOSE);
      break;
    case "F11":
      if (data.rdt_result && data.rdt_result !== "not_done") out.push(RATES.RDT);
      else if (data.slide_made === "yes") out.push(RATES.RDT);
      break;
    case "F12":
      if ((data.outcome === "cured" || data.outcome === "completed") && !earlier("F12").some((s) => s.data.outcome === "cured" || s.data.outcome === "completed"))
        out.push(RATES.TB_COMPLETION);
      if (data.bank_details_collected === "yes" && !earlier("F12").some((s) => s.data.bank_details_collected === "yes")) out.push(RATES.TB_BANK_SEEDING);
      break;
    case "F13": {
      const woman = m?.sex === "F" && (m.age_years ?? 0) >= 15 && (m.age_years ?? 0) <= 49;
      if (woman && data.mo_informed_24h === "yes") out.push(RATES.MATERNAL_DEATH);
      const child = (ageInDays(m?.date_of_birth ?? null, ctx.today) ?? 99999) < 5 * 365;
      if (child) out.push(RATES.CHILD_DEATH);
      break;
    }
    case "F14": {
      const byType: Record<string, IncentiveRate> = {
        vhnd: RATES.VHND,
        vhsnc: RATES.VHSNC,
        block: RATES.BLOCK_MEETING,
        adolescent: RATES.ADOLESCENT_MEETING,
        saas_bahu: RATES.SAAS_BAHU,
        mother_meeting: RATES.MAA_MEETING,
      };
      const rate = byType[String(data.meeting_type)];
      if (rate) out.push(rate);
      break;
    }
  }
  return out;
}
