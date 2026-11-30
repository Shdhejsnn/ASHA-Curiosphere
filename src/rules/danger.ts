import { ageInDays, weeksPregnant } from "@/lib/age";
import { cbacScore } from "@/forms/cbac";
import { L, type Lang, type SubjectMember, type Values } from "@/forms/types";

// Danger-sign rules: fixed, deterministic checks on a submitted form. No AI
// decides risk. Each rule names the field values it reads.
//
// Sources: thresholds printed on the forms themselves (HBNC handbook: newborn
// temperature, weight, sepsis signs, mother's pads and fever; CBAC: score above
// 4, any Part B symptom means immediate referral) and the BRD's draft rule
// catalogue (RS-2.0) for the rest. DRAFT: every threshold must be checked by a
// clinician against current MoHFW guidance for the pilot state before use.

export type Level = "green" | "amber" | "red";

export interface RuleHit {
  id: string;
  level: "amber" | "red";
  reason: Lang;
  action: Lang;
}

export interface RuleResult {
  level: Level;
  hits: RuleHit[];
}

export interface RuleContext {
  member: SubjectMember | null;
  visit?: string;
  today: Date;
}

type Rule = (v: Values, ctx: RuleContext) => RuleHit | RuleHit[] | null;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const yes = (v: unknown) => v === "yes";
const has = (v: unknown, x: string) => Array.isArray(v) && v.includes(x);

const red = (id: string, reason: Lang, action: Lang): RuleHit => ({ id, level: "red", reason, action });
const amber = (id: string, reason: Lang, action: Lang): RuleHit => ({ id, level: "amber", reason, action });

const REFER_FRU = L("Refer to the FRU today. Inform the ANM.", "आज ही एफआरयू भेजें। एएनएम को बताएँ।");
const REFER_SNCU = L("Refer the baby to the SNCU today.", "बच्चे को आज ही एसएनसीयू भेजें।");
const CALL_108 = L("Call 108 now and refer.", "अभी 108 पर फ़ोन करें और रेफ़र करें।");
const ANM_REVIEW = L("Inform the ANM; follow up closely.", "एएनएम को बताएँ; ध्यान से फ़ॉलो-अप करें।");

// ---------------------------------------------------------------------------
// F6 ANC visit
const ancRules: Rule[] = [
  (v) => {
    const s = num(v.bp_systolic);
    const d = num(v.bp_diastolic);
    if ((s ?? 0) >= 160 || (d ?? 0) >= 110)
      return red("R-MH-01", L(`Very high BP ${s ?? "?"}/${d ?? "?"}`, `बीपी बहुत ज़्यादा ${s ?? "?"}/${d ?? "?"}`), REFER_FRU);
    if ((s ?? 0) >= 140 || (d ?? 0) >= 90) {
      if (v.urine_albumin === "present")
        return red("R-MH-02", L(`High BP ${s}/${d} with albumin in urine (pre-eclampsia risk)`, `हाई बीपी ${s}/${d} और पेशाब में एल्ब्यूमिन (प्री-एक्लैम्पसिया का ख़तरा)`), REFER_FRU);
      return amber("A-MH-01", L(`High BP ${s ?? "?"}/${d ?? "?"}`, `हाई बीपी ${s ?? "?"}/${d ?? "?"}`), L("PHC check within 48 hours.", "48 घंटे में पीएचसी पर जाँच।"));
    }
    return null;
  },
  (v) => {
    const hb = num(v.hb);
    if ((hb !== null && hb < 7) || has(v.high_risk_signs, "severe_anaemia"))
      return red("R-MH-05", L(`Severe anaemia (Hb ${hb ?? "below 7"})`, `गंभीर खून की कमी (एचबी ${hb ?? "7 से कम"})`), REFER_FRU);
    if (hb !== null && hb < 11) return amber("A-MH-02", L(`Anaemia (Hb ${hb})`, `खून की कमी (एचबी ${hb})`), L("Check IFA intake; recheck Hb in 4 weeks.", "आयरन की गोली लेने की जाँच; 4 सप्ताह में एचबी दोबारा।"));
    return null;
  },
  (v) => (has(v.high_risk_signs, "convulsions") ? red("R-MH-03", L("Convulsions", "दौरे"), CALL_108) : null),
  (v) => (has(v.high_risk_signs, "vaginal_bleeding") ? red("R-MH-04", L("Vaginal bleeding", "योनि से खून"), REFER_FRU) : null),
  (v, ctx) => {
    const weeks = weeksPregnant(ctx.member?.lmp_date ?? null, ctx.today) ?? num(v.weeks) ?? 0;
    if (weeks >= 28 && (v.fetal_movements === "decreased" || v.fetal_movements === "absent"))
      return red("R-MH-06", L("Baby's movements reduced or absent", "बच्चे की हलचल कम या बंद"), REFER_FRU);
    return null;
  },
  (v) => (has(v.high_risk_signs, "foul_discharge") ? amber("A-MH-03", L("Foul-smelling discharge", "बदबूदार स्राव"), ANM_REVIEW) : null),
  (v) => (has(v.high_risk_signs, "diabetes") ? amber("A-MH-09", L("Diabetes in pregnancy", "गर्भावस्था में शुगर"), ANM_REVIEW) : null),
  (v) => (has(v.high_risk_signs, "twins") ? amber("A-MH-06", L("Twins", "जुड़वाँ"), L("Plan delivery at the FRU.", "प्रसव एफआरयू में तय करें।")) : null),
];

// F5 pregnancy registration: high-risk history
const registrationRules: Rule[] = [
  (_v, ctx) => {
    const age = ctx.member?.age_years;
    if (age != null && (age < 18 || age > 35))
      return amber("A-MH-03-AGE", L(`Age ${age}: high-risk pregnancy`, `उम्र ${age}: उच्च जोखिम गर्भावस्था`), L("Plan facility delivery; extra ANC follow-up.", "अस्पताल में प्रसव तय करें; ज़्यादा एएनसी फ़ॉलो-अप।"));
    return null;
  },
  (v) => {
    const bad = ["caesarean", "stillbirth", "repeated_abortion", "aph", "pph", "obstructed_labour", "convulsions", "pih"].filter(
      (x) => has(v.last_pregnancy_complications, x) || has(v.second_last_pregnancy_complications, x)
    );
    return bad.length
      ? amber("A-MH-05", L(`Previous pregnancy problems: ${bad.join(", ")}`, `पिछली गर्भावस्था में दिक्कतें: ${bad.join(", ")}`), L("Plan delivery at the FRU; inform the ANM.", "प्रसव एफआरयू में तय करें; एएनएम को बताएँ।"))
      : null;
  },
  (v) => {
    const ill = ["tb", "diabetes", "hypertension", "heart_disease", "epilepsy", "hepatitis_b"].filter((x) => has(v.past_illness, x));
    return ill.length ? amber("A-MH-09", L(`Known illness: ${ill.join(", ")}`, `पुरानी बीमारी: ${ill.join(", ")}`), L("ANM and Medical Officer review.", "एएनएम और चिकित्सा अधिकारी से जाँच।")) : null;
  },
];

// F3 HBNC (thresholds printed on the HBNC home visit form)
const hbncRules: Rule[] = [
  (v) => {
    const signs: [string, string, string][] = [
      ["sepsis_limbs_limp", "all limbs limp", "हाथ-पैर ढीले"],
      ["sepsis_feeding_less", "feeding less or stopped", "दूध कम या बंद"],
      ["sepsis_cry_weak", "weak or no cry", "रोना कमज़ोर या बंद"],
      ["sepsis_abdomen_vomit", "distended abdomen or vomiting", "पेट फूला या उल्टी"],
      ["sepsis_cold_or_fever", "cold to touch or fever", "ठंडा या बुखार"],
      ["sepsis_chest_indrawing", "chest in-drawing", "छाती धँसना"],
      ["sepsis_fast_breathing", "fast breathing", "तेज़ साँस"],
      ["sepsis_pus_umbilicus", "pus on umbilicus", "नाल पर मवाद"],
      ["fe_limbs_limp", "all limbs limp", "हाथ-पैर ढीले"],
      ["fe_feeding_less", "feeding less or stopped", "दूध कम या बंद"],
      ["fe_cry_weak", "weak or no cry", "रोना कमज़ोर या बंद"],
    ];
    const found = signs.filter(([id]) => yes(v[id]));
    if (!found.length && v.how_baby_feeds !== "cannot_feed") return null;
    const en = [...new Set(found.map(([, e]) => e)), ...(v.how_baby_feeds === "cannot_feed" ? ["cannot feed"] : [])];
    const hi = [...new Set(found.map(([, , h]) => h)), ...(v.how_baby_feeds === "cannot_feed" ? ["दूध नहीं पी पा रहा"] : [])];
    return red(
      "R-NB-01",
      L(`Newborn danger signs (sepsis): ${en.join(", ")}`, `नवजात में ख़तरे के लक्षण (सेप्सिस): ${hi.join(", ")}`),
      L("Give the first dose of amoxicillin by weight and refer to the SNCU now.", "वज़न के अनुसार एमोक्सिसिलिन की पहली खुराक दें और अभी एसएनसीयू भेजें।")
    );
  },
  (v) => {
    const t = num(v.temperature_f) ?? num(v.fe_temperature_f);
    if (t === null) return null;
    if (t > 99) return red("R-NB-03", L(`Newborn fever ${t} °F`, `नवजात को बुखार ${t} °F`), REFER_SNCU);
    if (t < 95.9) return red("R-NB-04", L(`Newborn very cold ${t} °F`, `नवजात बहुत ठंडा ${t} °F`), L("Skin-to-skin warmth now, then refer to the SNCU.", "अभी माँ से चिपकाकर गरम करें, फिर एसएनसीयू भेजें।"));
    if (t < 97) return amber("A-NB-04", L(`Newborn cold ${t} °F`, `नवजात ठंडा ${t} °F`), L("Keep warm: skin-to-skin, warm room, feed often.", "गरम रखें: माँ से चिपकाएँ, कमरा गरम, बार-बार दूध।"));
    return null;
  },
  (v) => {
    const w = num(v.weight_kg) ?? num(v.fe_weight_kg);
    if (w === null) return null;
    if (w < 1.8) return red("R-NB-02", L(`Very low weight ${w} kg`, `बहुत कम वज़न ${w} किलो`), L("Refer to the SNCU; extra home visits as per the high-risk baby form.", "एसएनसीयू भेजें; उच्च जोखिम शिशु के अनुसार ज़्यादा गृह भ्रमण।"));
    if (w < 2.5) return amber("A-NB-02", L(`Low weight ${w} kg`, `कम वज़न ${w} किलो`), L("Extra warmth and more frequent feeding.", "ज़्यादा गरमी और बार-बार दूध।"));
    return null;
  },
  (v, ctx) => {
    if (!yes(v.jaundice)) return null;
    const day = ageInDays(ctx.member?.date_of_birth ?? null, ctx.today) ?? 0;
    if (ctx.visit === "day-1" || day <= 1 || day > 14)
      return red("R-NB-05", L("Jaundice on the first day or after 14 days", "पहले दिन या 14 दिन के बाद पीलिया"), L("Refer to the NBSU or SNCU.", "एनबीएसयू या एसएनसीयू भेजें।"));
    return amber("A-NB-05", L("Jaundice", "पीलिया"), L("Watch closely; refer if it spreads to palms and soles.", "ध्यान रखें; हथेली-तलवे तक फैले तो रेफ़र करें।"));
  },
  (v) => (v.how_baby_feeds === "spoon_only" || v.how_baby_feeds === "weakly" ? amber("A-NB-06", L("Baby feeding weakly", "बच्चा कमज़ोरी से दूध पी रहा"), L("Help with attachment; check again tomorrow.", "स्तनपान में मदद करें; कल फिर जाँचें।")) : null),
  (v) => (yes(v.eyes_swollen_pus) || v.fe_eyes === "swelling_pus" ? amber("A-NB-07", L("Eyes swollen or with pus", "आँखें सूजी या मवाद"), L("Apply antibiotic eye ointment; review in 2 days.", "एंटीबायोटिक आँख का मलहम; 2 दिन में जाँच।")) : null),
  // Mother
  (v) => {
    const pads = num(v.pads_per_day);
    if ((pads !== null && pads > 5) || yes(v.mother_excessive_bleeding))
      return red("R-PN-01", L(`Mother bleeding heavily${pads !== null ? ` (${pads} pads a day)` : ""}`, `माँ को ज़्यादा खून${pads !== null ? ` (दिन में ${pads} पैड)` : ""}`), REFER_FRU);
    return null;
  },
  (v) => {
    const t = num(v.mother_temperature_f);
    if (yes(v.mother_foul_discharge_fever) || (t !== null && t > 102))
      return red("R-PN-02", L(`Mother has fever${t !== null ? ` ${t} °F` : ""}${yes(v.mother_foul_discharge_fever) ? " with foul discharge" : ""}`, `माँ को बुखार${t !== null ? ` ${t} °F` : ""}${yes(v.mother_foul_discharge_fever) ? " और बदबूदार स्राव" : ""}`), REFER_FRU);
    if (t !== null && t > 100.4) return amber("A-PN-02", L(`Mother has fever ${t} °F`, `माँ को बुखार ${t} °F`), L("Paracetamol; check again tomorrow.", "पैरासिटामोल; कल फिर जाँचें।"));
    return null;
  },
  (v) => (yes(v.mother_abnormal_speech_fits) || yes(v.mother_unconscious_fits) ? red("R-PN-03", L("Mother has fits or is speaking abnormally", "माँ को दौरे या असामान्य बोलना"), CALL_108) : null),
];

// F4 HBYC
const hbycRules: Rule[] = [
  (v) => (yes(v.severe_underweight_red) && !yes(v.referred_nrc) ? red("R-CH-02", L("Severe underweight (red), not yet referred", "बहुत कम वज़न (लाल), अभी रेफ़र नहीं"), L("Refer to the NRC.", "पोषण पुनर्वास केंद्र भेजें।")) : null),
  (v) => (yes(v.underweight_yellow) ? amber("A-CH-01", L("Underweight (yellow)", "कम वज़न (पीला)"), L("Feeding counselling; AWW follow-up.", "आहार सलाह; आंगनवाड़ी फ़ॉलो-अप।")) : null),
  (v) => (yes(v.child_sick) && !yes(v.referred_sick) ? amber("A-CH-02", L("Child sick, not referred", "बच्चा बीमार, रेफ़र नहीं"), L("Refer to the nearest health facility.", "नज़दीकी स्वास्थ्य केंद्र भेजें।")) : null),
  (v) => (yes(v.developmental_delay) ? amber("A-CH-03", L("Developmental delay", "विकास में देरी"), ANM_REVIEW) : null),
];

// F2 CBAC (the form itself: score above 4 = priority; any Part B symptom = refer to MO immediately)
const cbacRules: Rule[] = [
  (v, ctx) => {
    const sex = (v.sex === "F" || v.sex === "M" ? v.sex : ctx.member?.sex === "F" || ctx.member?.sex === "M" ? ctx.member.sex : null) as "F" | "M" | null;
    const s = cbacScore(v, sex);
    return s.complete && s.priority
      ? amber("A-NC-01", L(`CBAC score ${s.total}: priority for NCD screening day`, `सीबैक अंक ${s.total}: एनसीडी जाँच दिवस पर प्राथमिकता`), L("Bring to the next NCD screening day; inform the CHO.", "अगले एनसीडी जाँच दिवस पर लाएँ; सीएचओ को बताएँ।"))
      : null;
  },
  (v) => {
    const symptoms = Object.entries(v).filter(([k, x]) => (k.startsWith("b1_") || k.startsWith("b2_")) && x === "yes" && k !== "b1_on_tb_drugs" && k !== "b1_history_tb" && k !== "b1_family_tb");
    return symptoms.length
      ? red("R-NC-01", L(`CBAC symptoms: ${symptoms.length} present`, `सीबैक लक्षण: ${symptoms.length} मौजूद`), L("Refer immediately to a facility with a Medical Officer.", "तुरंत चिकित्सा अधिकारी वाले केंद्र पर भेजें।"))
      : null;
  },
  (v) => (yes(v.b1_family_tb) ? amber("A-TB-03", L("Family member has TB", "परिवार में टीबी"), L("ANM to trace and screen all family members.", "एएनएम परिवार के सभी सदस्यों की जाँच करवाएँ।")) : null),
];

// F7 delivery
const deliveryRules: Rule[] = [
  (v) => {
    const serious = ["pph", "retained_placenta", "obstructed_labour", "prolapsed_cord", "convulsions"].filter((x) => has(v.complications, x));
    return serious.length ? red("R-DL-01", L(`Delivery complications: ${serious.join(", ")}`, `प्रसव में दिक्कतें: ${serious.join(", ")}`), CALL_108) : null;
  },
  (v) => {
    const babies = Array.isArray(v.babies) ? (v.babies as Values[]) : [];
    const weights = babies.map((b) => num(b.birth_weight_kg)).filter((w): w is number => w !== null);
    const min = weights.length ? Math.min(...weights) : null;
    if (min !== null && min < 1.8) return red("R-NB-02", L(`Very low birth weight ${min} kg`, `बहुत कम जन्म वज़न ${min} किलो`), REFER_SNCU);
    if (min !== null && min < 2.5) return amber("A-NB-02", L(`Low birth weight ${min} kg`, `कम जन्म वज़न ${min} किलो`), L("Extra newborn visits; keep warm.", "ज़्यादा नवजात भ्रमण; गरम रखें।"));
    return null;
  },
  (v) => (v.place === "home" ? amber("A-DL-02", L("Home delivery", "घर पर प्रसव"), L("Newborn visit on day 1; check birth doses.", "पहले दिन नवजात भ्रमण; जन्म के टीके जाँचें।")) : null),
];

const immunisationRules: Rule[] = [
  (v) => (v.aefi === "serious" ? red("R-IM-01", L("Serious reaction after vaccination", "टीके के बाद गंभीर प्रतिक्रिया"), CALL_108) : null),
];

const childIllnessRules: Rule[] = [
  (v) => (yes(v.pneumonia_15d) && v.antibiotics_given !== "yes" ? amber("A-CH-04", L("Pneumonia signs without antibiotics", "निमोनिया के लक्षण, एंटीबायोटिक नहीं"), L("Refer to the PHC.", "पीएचसी भेजें।")) : null),
  (v) => (yes(v.diarrhoea_15d) && v.ors_given !== "yes" ? amber("A-CH-05", L("Diarrhoea without ORS", "दस्त, ओआरएस नहीं"), L("Give ORS and zinc; watch for dehydration.", "ओआरएस और ज़िंक दें; पानी की कमी देखें।")) : null),
];

const malariaRules: Rule[] = [
  (v) => (yes(v.suspected_severe) ? red("R-VB-01", L("Suspected severe malaria", "गंभीर मलेरिया का संदेह"), CALL_108) : null),
  (v) => {
    const positive = ["pf", "pv", "mixed"].includes(String(v.rdt_result));
    if (positive && yes(v.pregnant)) return red("R-VB-02", L("Malaria in pregnancy", "गर्भावस्था में मलेरिया"), REFER_FRU);
    if (positive) return amber("A-VB-01", L(`Malaria positive (${String(v.rdt_result).toUpperCase()})`, `मलेरिया पॉज़िटिव (${String(v.rdt_result).toUpperCase()})`), L("Full treatment; check it is completed.", "पूरा इलाज; पूरा होने की जाँच।"));
    if (v.rdt_result === "negative" && (num(v.fever_days) ?? 0) > 2) return amber("A-VB-02", L("Fever over 2 days, malaria test negative", "2 दिन से ज़्यादा बुखार, मलेरिया नेगेटिव"), L("Refer to the PHC.", "पीएचसी भेजें।"));
    return null;
  },
];

const tbRules: Rule[] = [
  (_v, ctx) => (ctx.visit === "presumptive" ? amber("A-TB-01", L("Presumptive TB", "संभावित टीबी"), L("Make sure the sputum test is done; inform the ANM.", "बलगम जाँच सुनिश्चित करें; एएनएम को बताएँ।")) : null),
  (v) => (v.dose_status === "missed" ? amber("A-TB-02", L("TB dose missed", "टीबी की खुराक छूटी"), L("Visit again tomorrow; inform the treatment supervisor if 3 doses are missed.", "कल फिर जाएँ; 3 खुराक छूटें तो उपचार पर्यवेक्षक को बताएँ।")) : null),
  (v) => (has(v.side_effects, "jaundice") || has(v.side_effects, "vision") ? red("R-TB-01", L("Serious TB drug side effect (yellow eyes or vision problem)", "टीबी दवा का गंभीर दुष्प्रभाव (आँखें पीली या देखने में दिक्कत)"), L("Stop and refer to the Medical Officer today.", "आज ही चिकित्सा अधिकारी के पास भेजें।")) : null),
];

const deathRules: Rule[] = [
  (v, ctx) => {
    const m = ctx.member;
    const woman = m?.sex === "F" && (m.age_years ?? 0) >= 15 && (m.age_years ?? 0) <= 49;
    if (woman && v.mo_informed_24h !== "yes")
      return red("R-DE-01", L("Death of a woman aged 15-49", "15-49 वर्ष की महिला की मृत्यु"), L("Phone the Medical Officer within 24 hours.", "24 घंटे में चिकित्सा अधिकारी को फ़ोन करें।"));
    const child = (ageInDays(m?.date_of_birth ?? null, ctx.today) ?? 99999) < 5 * 365;
    if (child) return amber("A-DE-02", L("Death of a child under 5", "5 वर्ष से कम बच्चे की मृत्यु"), L("Child death review: give Form 1 to the ANM.", "बाल मृत्यु समीक्षा: फ़ॉर्म 1 एएनएम को दें।"));
    return null;
  },
];

const eligibleCoupleRules: Rule[] = [
  (v) => (v.pregnancy_test === "positive" ? amber("A-FP-02", L("Pregnancy test positive", "गर्भावस्था जाँच पॉज़िटिव"), L("Register the pregnancy (form F5).", "गर्भावस्था पंजीकरण करें (फ़ॉर्म F5)।")) : null),
];

const RULES: Record<string, Rule[]> = {
  F2: cbacRules,
  F3: hbncRules,
  F4: hbycRules,
  F5: registrationRules,
  F6: ancRules,
  F7: deliveryRules,
  F8: immunisationRules,
  F9: eligibleCoupleRules,
  F10: childIllnessRules,
  F11: malariaRules,
  F12: tbRules,
  F13: deathRules,
};

export function evaluateRules(formCode: string, data: Values, ctx: RuleContext): RuleResult {
  const hits = (RULES[formCode] ?? [])
    .flatMap((rule) => {
      const r = rule(data, ctx);
      return r === null ? [] : Array.isArray(r) ? r : [r];
    })
    // red first
    .sort((a, b) => (a.level === b.level ? 0 : a.level === "red" ? -1 : 1));
  const level: Level = hits.some((h) => h.level === "red") ? "red" : hits.length ? "amber" : "green";
  return { level, hits };
}
