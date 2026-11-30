import { ageInDays } from "@/lib/age";
import { f, L, opt, type FieldDef, type FormDef } from "../types";

// F8. Immunisation record (RCH register CH-2 with the current National Immunization Schedule).
// F9. Eligible couple and family planning (RCH register EC-1 and EC-2).
// F10. Child feeding and illness (RCH register CH-3).
const RCH_URL =
  "https://upnrhm.gov.in/assets/site-files/downloads/Instruction_manual_for_ANM_to_record_information_in_RCH_register_version_1.1.pdf";

const dose = (id: string, en: string, hi: string): FieldDef =>
  f.date(id, `${en}: date given`, `${hi}: लगने की तारीख`, { voice: [en.toLowerCase()] });

export const F8_IMMUNISATION: FormDef = {
  code: "F8",
  title: L("Immunisation record", "टीकाकरण रिकॉर्ड"),
  source: {
    name: "RCH register CH-2 and National Immunization Schedule",
    url: "https://nhm.gov.in/New_Updates_2018/NHM_Components/Immunization/report/National_%20Immunization_Schedule.pdf",
  },
  subject: "member",
  appliesTo: (m, today) => {
    const d = ageInDays(m.date_of_birth, today);
    return d !== null && d < 7 * 365.25 && m.residence_status !== "deceased";
  },
  sections: [
    {
      id: "birth",
      title: L("At birth", "जन्म पर"),
      fields: [dose("bcg", "BCG", "बीसीजी"), dose("opv_0", "OPV-0", "ओपीवी-0"), dose("hepb_0", "Hep B birth dose", "हेप बी जन्म खुराक")],
    },
    {
      id: "weeks_6",
      title: L("6 weeks", "6 सप्ताह"),
      fields: [dose("opv_1", "OPV-1", "ओपीवी-1"), dose("penta_1", "Pentavalent-1", "पेंटा-1"), dose("rvv_1", "Rotavirus-1", "रोटा-1"), dose("fipv_1", "fIPV-1", "एफआईपीवी-1"), dose("pcv_1", "PCV-1", "पीसीवी-1")],
    },
    {
      id: "weeks_10",
      title: L("10 weeks", "10 सप्ताह"),
      fields: [dose("opv_2", "OPV-2", "ओपीवी-2"), dose("penta_2", "Pentavalent-2", "पेंटा-2"), dose("rvv_2", "Rotavirus-2", "रोटा-2")],
    },
    {
      id: "weeks_14",
      title: L("14 weeks", "14 सप्ताह"),
      fields: [dose("opv_3", "OPV-3", "ओपीवी-3"), dose("penta_3", "Pentavalent-3", "पेंटा-3"), dose("fipv_2", "fIPV-2", "एफआईपीवी-2"), dose("rvv_3", "Rotavirus-3", "रोटा-3"), dose("pcv_2", "PCV-2", "पीसीवी-2")],
    },
    {
      id: "months_9_12",
      title: L("9-12 months", "9-12 महीने"),
      fields: [dose("mr_1", "MR-1 (measles-rubella)", "एमआर-1 (खसरा-रूबेला)"), dose("je_1", "JE-1 (endemic districts)", "जेई-1 (प्रभावित ज़िले)"), dose("pcv_booster", "PCV booster", "पीसीवी बूस्टर"), dose("vit_a_1", "Vitamin A-1", "विटामिन ए-1")],
    },
    {
      id: "months_16_24",
      title: L("16-24 months", "16-24 महीने"),
      fields: [dose("mr_2", "MR-2", "एमआर-2"), dose("je_2", "JE-2", "जेई-2"), dose("dpt_booster_1", "DPT booster-1", "डीपीटी बूस्टर-1"), dose("opv_booster", "OPV booster", "ओपीवी बूस्टर"), dose("vit_a_2", "Vitamin A-2", "विटामिन ए-2")],
    },
    {
      id: "years_5_6",
      title: L("5-6 years", "5-6 साल"),
      fields: [dose("dpt_booster_2", "DPT booster-2", "डीपीटी बूस्टर-2")],
    },
    {
      id: "summary",
      title: L("Summary and side effects", "सारांश और दुष्प्रभाव"),
      fields: [
        f.yesno("fully_immunised_1y", "Fully immunised by 12 months", "12 महीने तक सभी टीके पूरे"),
        f.yesno("all_vaccines_2y", "All vaccines received by 2 years", "2 साल तक सभी टीके पूरे"),
        f.select("aefi", "Side effect after vaccination (AEFI)", "टीके के बाद दुष्प्रभाव", [
          opt("nil", "Nil", "नहीं"),
          opt("non_serious", "Non-serious", "हल्का"),
          opt("serious", "Serious (hospitalisation, disability, death)", "गंभीर (भर्ती, विकलांगता, मृत्यु)"),
        ]),
        f.text("aefi_vaccine", "Vaccine that caused it", "किस टीके से", { showIf: (v) => !!v.aefi && v.aefi !== "nil" }),
      ],
    },
  ],
};

const FP_METHODS = [
  opt("condom", "Condom", "कंडोम"),
  opt("oc_pills", "Oral pills", "गोलियाँ (माला-एन)"),
  opt("iucd_10y", "Cu IUCD 380A (10 years)", "कॉपर-टी 380ए (10 साल)"),
  opt("iucd_5y", "Cu IUCD 375 (5 years)", "कॉपर-टी 375 (5 साल)"),
  opt("female_sterilisation", "Female sterilisation", "महिला नसबंदी"),
  opt("male_sterilisation", "Male sterilisation", "पुरुष नसबंदी"),
  opt("emergency_pill", "Emergency pill", "आपातकालीन गोली"),
  opt("antara", "Injectable (Antara)", "इंजेक्शन (अंतरा)"),
  opt("other", "Other (PPIUCD, natural)", "अन्य (पीपीआईयूसीडी, प्राकृतिक)"),
  opt("none", "None", "कोई नहीं"),
];

export const F9_ELIGIBLE_COUPLE: FormDef = {
  code: "F9",
  title: L("Eligible couple and family planning", "योग्य दंपति और परिवार नियोजन"),
  source: { name: "RCH register EC-1 and EC-2", url: RCH_URL },
  subject: "member",
  appliesTo: (m) => m.sex === "F" && (m.age_years ?? 0) >= 15 && (m.age_years ?? 0) <= 49 && m.residence_status === "resident",
  visits: [
    { value: "registration", label: L("Registration", "पंजीकरण") },
    { value: "monthly", label: L("Monthly visit", "मासिक भ्रमण") },
  ],
  suggestVisit: (_m, _today, done) => (done.includes("registration") ? "monthly" : "registration"),
  sections: [
    {
      id: "registration",
      title: L("Couple details (EC-1)", "दंपति की जानकारी"),
      showIf: (_v, ctx) => ctx.visit === "registration",
      fields: [
        f.number("woman_age", "Woman's current age", "महिला की उम्र", { unit: "years", min: 15, max: 49, required: true }),
        f.number("woman_age_at_marriage", "Woman's age at marriage", "शादी के समय महिला की उम्र", { unit: "years", min: 10, max: 49 }),
        f.text("husband_name", "Husband's name", "पति का नाम"),
        f.number("husband_age", "Husband's current age", "पति की उम्र", { unit: "years", min: 15, max: 99 }),
        f.number("husband_age_at_marriage", "Husband's age at marriage", "शादी के समय पति की उम्र", { unit: "years", min: 12, max: 99 }),
        f.select("religion", "Religion", "धर्म", [opt("hindu", "Hindu", "हिंदू"), opt("muslim", "Muslim", "मुस्लिम"), opt("sikh", "Sikh", "सिख"), opt("christian", "Christian", "ईसाई"), opt("other", "Other", "अन्य")]),
        f.select("caste", "Caste", "जाति", [opt("sc", "SC", "अनुसूचित जाति"), opt("st", "ST", "अनुसूचित जनजाति"), opt("other", "Other", "अन्य")]),
        f.select("bpl_apl", "BPL / APL", "बीपीएल / एपीएल", [opt("bpl", "BPL", "बीपीएल"), opt("apl", "APL", "एपीएल")]),
        f.number("children_born_male", "Total children born: boys", "कुल जन्मे बच्चे: लड़के", { min: 0, max: 20 }),
        f.number("children_born_female", "Total children born: girls", "कुल जन्मे बच्चे: लड़कियाँ", { min: 0, max: 20 }),
        f.number("children_living_male", "Living children: boys", "जीवित बच्चे: लड़के", { min: 0, max: 20 }),
        f.number("children_living_female", "Living children: girls", "जीवित बच्चे: लड़कियाँ", { min: 0, max: 20 }),
        f.number("youngest_child_age_months", "Youngest child's age", "सबसे छोटे बच्चे की उम्र", { unit: "months", min: 0, max: 400 }),
        f.select("youngest_child_sex", "Youngest child's sex", "सबसे छोटे बच्चे का लिंग", [opt("F", "Girl", "लड़की"), opt("M", "Boy", "लड़का")]),
        f.select("infertility_referral", "If infertile: referred to", "बांझपन हो तो कहाँ भेजा", [
          opt("none", "Not applicable", "लागू नहीं"),
          opt("fru", "FRU", "एफआरयू"),
          opt("dh", "District hospital", "ज़िला अस्पताल"),
          opt("medical_college", "Medical college", "मेडिकल कॉलेज"),
        ]),
      ],
    },
    {
      id: "monthly",
      title: L("Monthly visit (EC-2)", "मासिक भ्रमण"),
      showIf: (_v, ctx) => ctx.visit === "monthly",
      fields: [
        f.date("visit_date", "Visit date", "भ्रमण की तारीख", { required: true }),
        f.multi("method_in_use", "Family planning method in use", "अभी कौन-सा तरीका अपना रहे हैं", FP_METHODS, { required: true }),
        f.number("antara_dose_number", "Antara dose number given today", "आज अंतरा की कौन-सी खुराक", { min: 1, max: 40, showIf: (v) => Array.isArray(v.method_in_use) && v.method_in_use.includes("antara") }),
        f.select("pregnancy_test", "Pregnancy test", "गर्भावस्था जाँच", [
          opt("positive", "Positive", "पॉज़िटिव"),
          opt("negative", "Negative", "नेगेटिव"),
          opt("not_done", "Not done", "जाँच नहीं हुई"),
        ]),
      ],
    },
  ],
};

export const F10_CHILD_FEEDING: FormDef = {
  code: "F10",
  title: L("Child feeding and illness", "बच्चे का आहार और बीमारी"),
  source: { name: "RCH register CH-3", url: RCH_URL },
  subject: "member",
  appliesTo: (m, today) => {
    const d = ageInDays(m.date_of_birth, today);
    return d !== null && d >= 270 && d <= 760 && m.residence_status === "resident";
  },
  visits: [
    { value: "9-12m", label: L("9-12 months", "9-12 महीने") },
    { value: "16-24m", label: L("16-24 months", "16-24 महीने") },
  ],
  suggestVisit: (m, today) => ((ageInDays(m.date_of_birth, today) ?? 0) < 450 ? "9-12m" : "16-24m"),
  sections: [
    {
      id: "feeding",
      title: L("Feeding", "आहार"),
      fields: [
        f.date("visit_date", "Date of visit", "भ्रमण की तारीख", { required: true }),
        f.yesno("exclusive_bf_6m", "Exclusive breastfeeding for 6 months", "6 महीने तक केवल स्तनपान"),
        f.yesno("cf_after_6m", "Complementary feeding started after 6 months", "6 महीने के बाद ऊपरी आहार शुरू"),
        f.number("cf_started_month", "If not, age complementary feeding started", "नहीं तो ऊपरी आहार कब शुरू हुआ", { unit: "months", min: 0, max: 24, showIf: (v) => v.cf_after_6m === "no" }),
        f.number("weight_kg", "Weight", "वज़न", { unit: "kg", min: 2, max: 20, step: 0.01, voice: ["wazan"] }),
      ],
    },
    {
      id: "illness",
      title: L("Illness in the last 15 days", "पिछले 15 दिन में बीमारी"),
      fields: [
        f.yesno("diarrhoea_15d", "Diarrhoea in the last 15 days", "पिछले 15 दिन में दस्त", { voice: ["dast", "loose motion"] }),
        f.select("ors_given", "ORS given", "ओआरएस दिया", [opt("yes", "Yes", "हाँ"), opt("no", "No", "नहीं"), opt("dont_know", "Don't know", "पता नहीं")], { showIf: (v) => v.diarrhoea_15d === "yes" }),
        f.yesno("pneumonia_15d", "Pneumonia (fever with fast breathing or chest in-drawing) in the last 15 days", "पिछले 15 दिन में निमोनिया (बुखार के साथ तेज़ साँस या छाती धँसना)"),
        f.select("antibiotics_given", "Antibiotics given", "एंटीबायोटिक दी", [opt("yes", "Yes", "हाँ"), opt("no", "No", "नहीं"), opt("dont_know", "Don't know", "पता नहीं")], { showIf: (v) => v.pneumonia_15d === "yes" }),
        f.textarea("remarks", "Remarks", "टिप्पणी"),
      ],
    },
  ],
};
