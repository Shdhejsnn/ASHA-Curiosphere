import { localDateISO, weeksPregnant } from "@/lib/age";
import { f, FACILITY_TYPES, L, opt, type FormDef, type SubjectMember } from "../types";

// F5-F7: pregnancy registration, ANC visit and delivery outcome.
// Source: Integrated RCH Register v1.1 instruction manual (MoHFW), sections PW-1,
// PW-2 and PW-3, plus the Mother and Child Protection (MCP) card.
const RCH_SOURCE = {
  name: "Integrated RCH Register v1.1 (PW-1, PW-2, PW-3) and MCP card",
  url: "https://upnrhm.gov.in/assets/site-files/downloads/Instruction_manual_for_ANM_to_record_information_in_RCH_register_version_1.1.pdf",
};

const womanOfReproductiveAge = (m: SubjectMember) =>
  m.sex === "F" && (m.age_years ?? 0) >= 15 && (m.age_years ?? 0) <= 49 && m.residence_status === "resident";

const PAST_ILLNESS = [
  opt("tb", "TB", "टीबी"),
  opt("diabetes", "Diabetes", "शुगर"),
  opt("hypertension", "Hypertension", "उच्च रक्तचाप"),
  opt("heart_disease", "Heart disease", "दिल की बीमारी"),
  opt("epilepsy", "Epilepsy (convulsions)", "मिर्गी (दौरे)"),
  opt("sti_rti", "STI / RTI", "यौन / प्रजनन संक्रमण"),
  opt("hepatitis_b", "Hepatitis B", "हेपेटाइटिस बी"),
  opt("asthma", "Asthma", "दमा"),
  opt("other", "Other", "अन्य"),
  opt("none", "None", "कोई नहीं"),
];

const PREVIOUS_COMPLICATIONS = [
  opt("convulsions", "Convulsions", "दौरे"),
  opt("aph", "Bleeding before delivery (APH)", "प्रसव से पहले खून (एपीएच)"),
  opt("pih", "High BP in pregnancy (PIH)", "गर्भावस्था में बीपी (पीआईएच)"),
  opt("repeated_abortion", "Repeated abortion", "बार-बार गर्भपात"),
  opt("stillbirth", "Stillbirth", "मृत जन्म"),
  opt("congenital_anomaly", "Congenital anomaly", "जन्मजात विकृति"),
  opt("caesarean", "Caesarean section", "ऑपरेशन से प्रसव"),
  opt("blood_transfusion", "Blood transfusion", "खून चढ़ाया"),
  opt("twins", "Twins", "जुड़वाँ"),
  opt("obstructed_labour", "Obstructed labour", "रुका हुआ प्रसव"),
  opt("pph", "Bleeding after delivery (PPH)", "प्रसव के बाद ज़्यादा खून (पीपीएच)"),
  opt("other", "Other", "अन्य"),
  opt("none", "None", "कोई नहीं"),
];

export const F5_PREGNANCY_REGISTRATION: FormDef = {
  code: "F5",
  title: L("Pregnancy registration", "गर्भावस्था पंजीकरण"),
  source: RCH_SOURCE,
  subject: "member",
  appliesTo: (m) => womanOfReproductiveAge(m),
  sections: [
    {
      id: "registration",
      title: L("Registration", "पंजीकरण"),
      fields: [
        f.date("lmp_date", "Last menstrual period (LMP)", "आख़िरी माहवारी की तारीख (एलएमपी)", { required: true, voice: ["mahwari", "period", "MC"] }),
        f.computed("edd", "Expected date of delivery (EDD = LMP + 280 days)", "प्रसव की संभावित तारीख", (v) => {
          if (typeof v.lmp_date !== "string" || !v.lmp_date) return null;
          const d = new Date(`${v.lmp_date}T00:00:00`);
          d.setDate(d.getDate() + 280);
          return localDateISO(d);
        }),
        f.computed("weeks_at_registration", "Weeks of pregnancy today", "आज गर्भ के सप्ताह", (v, ctx) => {
          if (typeof v.lmp_date !== "string" || !v.lmp_date) return null;
          return weeksPregnant(v.lmp_date, ctx.today);
        }),
        f.text("husband_name", "Husband's name", "पति का नाम"),
        f.text("phone", "Mobile (self / husband / family)", "मोबाइल (स्वयं / पति / परिवार)", { required: true }),
        f.select("phone_relation", "Whose mobile?", "किसका मोबाइल?", [
          opt("self", "Self", "स्वयं"),
          opt("husband", "Husband", "पति"),
          opt("family", "Family member", "परिवार का सदस्य"),
          opt("neighbour", "Neighbour", "पड़ोसी"),
        ]),
        f.select("religion", "Religion", "धर्म", [
          opt("hindu", "Hindu", "हिंदू"),
          opt("muslim", "Muslim", "मुस्लिम"),
          opt("sikh", "Sikh", "सिख"),
          opt("christian", "Christian", "ईसाई"),
          opt("other", "Other", "अन्य"),
        ]),
        f.select("caste", "Caste", "जाति", [opt("sc", "SC", "अनुसूचित जाति"), opt("st", "ST", "अनुसूचित जनजाति"), opt("other", "Other", "अन्य")]),
        f.select("bpl_apl", "BPL / APL", "बीपीएल / एपीएल", [opt("bpl", "BPL", "बीपीएल"), opt("apl", "APL", "एपीएल")]),
        f.number("weight_kg", "Weight at registration", "पंजीकरण पर वज़न", { unit: "kg", min: 25, max: 150, step: 0.1, voice: ["wazan"] }),
        f.select("blood_group", "Blood group", "ब्लड ग्रुप", [
          ...["O+", "A+", "B+", "AB+", "O-", "A-", "B-", "AB-"].map((g) => opt(g, g, g)),
          opt("not_done", "Not done", "जाँच नहीं हुई"),
        ]),
      ],
    },
    {
      id: "history",
      title: L("History", "पिछला इतिहास"),
      fields: [
        f.multi("past_illness", "Past history of illness", "पहले की बीमारी", PAST_ILLNESS),
        f.number("previous_pregnancies", "Number of previous pregnancies", "पहले कितनी बार गर्भ ठहरा", { min: 0, max: 20 }),
        f.multi("last_pregnancy_complications", "Last pregnancy: complications", "पिछली गर्भावस्था: दिक्कतें", PREVIOUS_COMPLICATIONS, { showIf: (v) => Number(v.previous_pregnancies ?? 0) > 0 }),
        f.select("last_pregnancy_outcome", "Last pregnancy: outcome", "पिछली गर्भावस्था: परिणाम", [
          opt("live_birth", "Live birth", "जीवित जन्म"),
          opt("abortion", "Abortion", "गर्भपात"),
          opt("stillbirth", "Stillbirth", "मृत जन्म"),
        ], { showIf: (v) => Number(v.previous_pregnancies ?? 0) > 0 }),
        f.multi("second_last_pregnancy_complications", "Pregnancy before that: complications", "उससे पहले की गर्भावस्था: दिक्कतें", PREVIOUS_COMPLICATIONS, { showIf: (v) => Number(v.previous_pregnancies ?? 0) > 1 }),
        f.select("second_last_pregnancy_outcome", "Pregnancy before that: outcome", "उससे पहले की गर्भावस्था: परिणाम", [
          opt("live_birth", "Live birth", "जीवित जन्म"),
          opt("abortion", "Abortion", "गर्भपात"),
          opt("stillbirth", "Stillbirth", "मृत जन्म"),
        ], { showIf: (v) => Number(v.previous_pregnancies ?? 0) > 1 }),
        f.select("expected_delivery_place", "Expected place of delivery", "प्रसव कहाँ होगा", FACILITY_TYPES),
        f.text("expected_facility_name", "Facility name", "अस्पताल का नाम", { showIf: (v) => !!v.expected_delivery_place && v.expected_delivery_place !== "home" }),
      ],
    },
  ],
};

const HIGH_RISK_SIGNS = [
  opt("high_bp", "High BP (140 and/or 90 or more)", "हाई बीपी (140/90 या ज़्यादा)"),
  opt("convulsions", "Convulsions", "दौरे"),
  opt("vaginal_bleeding", "Vaginal bleeding", "योनि से खून"),
  opt("foul_discharge", "Foul-smelling discharge", "बदबूदार स्राव"),
  opt("severe_anaemia", "Severe anaemia (Hb below 7)", "गंभीर खून की कमी (एचबी 7 से कम)"),
  opt("diabetes", "Diabetes", "शुगर"),
  opt("twins", "Twins", "जुड़वाँ"),
  opt("other", "Other", "अन्य"),
  opt("none", "None", "कोई नहीं"),
];

export const F6_ANC_VISIT: FormDef = {
  code: "F6",
  title: L("ANC visit", "प्रसव पूर्व जाँच (एएनसी)"),
  source: RCH_SOURCE,
  subject: "member",
  appliesTo: (m) => m.is_pregnant && m.residence_status !== "deceased",
  visits: [1, 2, 3, 4, 5].map((n) => ({ value: `anc-${n}`, label: L(`ANC ${n}`, `एएनसी ${n}`) })),
  suggestVisit: (_m, _today, done) => [1, 2, 3, 4, 5].map((n) => `anc-${n}`).find((v) => !done.includes(v)),
  sections: [
    {
      id: "visit",
      title: L("Visit", "जाँच"),
      fields: [
        f.date("visit_date", "Date of ANC", "जाँच की तारीख", { required: true }),
        f.select("place", "Place of ANC", "जाँच का स्थान", [
          opt("village", "Village (VHND)", "गाँव (वीएचएनडी)"),
          opt("sc", "Sub-centre", "उप-केंद्र"),
          opt("phc", "PHC", "पीएचसी"),
          opt("chc", "CHC", "सीएचसी"),
          opt("dh", "District hospital", "ज़िला अस्पताल"),
          opt("other", "Other", "अन्य"),
        ]),
        f.computed("weeks", "Weeks of pregnancy", "गर्भ के सप्ताह", (_v, ctx) => weeksPregnant(ctx.member?.lmp_date ?? null, ctx.today)),
        f.select("abortion", "Abortion", "गर्भपात", [
          opt("no", "No", "नहीं"),
          opt("induced", "Induced", "करवाया गया"),
          opt("spontaneous", "Spontaneous", "अपने आप"),
        ]),
      ],
    },
    {
      id: "measurements",
      title: L("Measurements and tests", "माप और जाँचें"),
      showIf: (v) => !v.abortion || v.abortion === "no",
      fields: [
        f.number("weight_kg", "Weight", "वज़न", { unit: "kg", min: 25, max: 150, step: 0.1, voice: ["wazan"] }),
        f.number("bp_systolic", "BP systolic (upper)", "बीपी ऊपर वाला", { unit: "mmHg", min: 60, max: 260, required: true, voice: ["bp", "by"] }),
        f.number("bp_diastolic", "BP diastolic (lower)", "बीपी नीचे वाला", { unit: "mmHg", min: 30, max: 160, required: true }),
        f.number("hb", "Hb", "हीमोग्लोबिन (एचबी)", { unit: "g/dL", min: 3, max: 18, step: 0.1, voice: ["khoon", "hemoglobin"] }),
        f.select("urine_albumin", "Urine albumin", "पेशाब में एल्ब्यूमिन", [opt("present", "Present", "है"), opt("absent", "Absent", "नहीं"), opt("not_done", "Not done", "जाँच नहीं हुई")]),
        f.select("urine_sugar", "Urine sugar", "पेशाब में शुगर", [opt("present", "Present", "है"), opt("absent", "Absent", "नहीं"), opt("not_done", "Not done", "जाँच नहीं हुई")]),
        f.number("blood_sugar", "Blood sugar (if tested)", "ब्लड शुगर (अगर जाँच हुई)", { unit: "mg/dL", min: 30, max: 600 }),
        f.date("td1_date", "Td 1 date", "टीडी 1 की तारीख"),
        f.date("td2_or_booster_date", "Td 2 / booster date", "टीडी 2 / बूस्टर की तारीख"),
        f.number("ifa_tablets", "IFA tablets given", "आयरन की गोलियाँ दीं", { min: 0, max: 360, voice: ["iron", "goli"] }),
        f.number("calcium_tablets", "Calcium tablets given", "कैल्शियम की गोलियाँ दीं", { min: 0, max: 720 }),
        f.yesno("albendazole_given", "Albendazole given (after first trimester)", "एल्बेंडाज़ोल दी (पहले तीन महीने के बाद)"),
        f.number("fundal_height_weeks", "Fundal height", "पेट की ऊँचाई", { unit: "weeks", min: 10, max: 42 }),
        f.number("fetal_heart_rate", "Foetal heart rate (after 24 weeks)", "बच्चे की धड़कन (24 सप्ताह के बाद)", { unit: "bpm", min: 60, max: 220 }),
        f.select("fetal_presentation", "Foetal presentation (after 32 weeks)", "बच्चे की स्थिति (32 सप्ताह के बाद)", [
          opt("normal", "Normal (longitudinal)", "सामान्य"),
          opt("abnormal", "Abnormal (transverse)", "असामान्य (आड़ा)"),
        ]),
        f.select("fetal_movements", "Foetal movements", "बच्चे की हलचल", [
          opt("normal", "Normal", "सामान्य"),
          opt("increased", "Increased", "ज़्यादा"),
          opt("decreased", "Decreased", "कम"),
          opt("absent", "Absent", "नहीं"),
        ], { voice: ["halchal"] }),
      ],
    },
    {
      id: "risk",
      title: L("High-risk signs and referral", "ख़तरे के लक्षण और रेफ़रल"),
      fields: [
        f.multi("high_risk_signs", "High-risk symptoms", "ख़तरे के लक्षण", HIGH_RISK_SIGNS, { voice: ["soojan", "sar dard", "khoon"] }),
        f.yesno("referred", "Referred?", "रेफ़र किया?"),
        f.select("referral_reason", "Referral reason", "रेफ़र का कारण", [opt("high_risk", "High risk", "उच्च जोखिम"), opt("other_services", "Other services", "अन्य सेवाएँ")], { showIf: (v) => v.referred === "yes" }),
        f.select("referral_facility", "Referred to", "कहाँ रेफ़र किया", FACILITY_TYPES, { showIf: (v) => v.referred === "yes" }),
        f.select("postpartum_contraception", "Preferred contraception after delivery (ask at 3rd ANC)", "प्रसव के बाद कौन-सा परिवार नियोजन तरीका", [
          opt("ppiucd", "PPIUCD", "पीपीआईयूसीडी"),
          opt("pps", "Sterilisation after delivery", "प्रसव के बाद नसबंदी"),
          opt("male_sterilisation", "Male sterilisation", "पुरुष नसबंदी"),
          opt("condom", "Condom", "कंडोम"),
          opt("traditional", "Traditional", "पारंपरिक"),
          opt("cant_decide", "Can't decide", "तय नहीं"),
          opt("none", "None", "कोई नहीं"),
        ], { showIf: (_v, ctx) => ctx.visit === "anc-3" }),
      ],
    },
  ],
};

export const F7_DELIVERY: FormDef = {
  code: "F7",
  title: L("Delivery outcome", "प्रसव का परिणाम"),
  source: RCH_SOURCE,
  subject: "member",
  appliesTo: (m) => m.is_pregnant && m.residence_status !== "deceased",
  sections: [
    {
      id: "delivery",
      title: L("Delivery", "प्रसव"),
      fields: [
        f.date("delivery_date", "Date of delivery", "प्रसव की तारीख", { required: true }),
        f.text("delivery_time", "Time of delivery (HH:MM)", "प्रसव का समय (घंटा:मिनट)"),
        f.select("place", "Place of delivery", "प्रसव का स्थान", [
          ...FACILITY_TYPES,
          opt("in_transit", "In transit", "रास्ते में"),
        ], { required: true }),
        f.select("conducted_by", "Conducted by", "प्रसव किसने कराया", [
          opt("anm", "ANM", "एएनएम"),
          opt("lhv", "LHV", "एलएचवी"),
          opt("doctor", "Doctor", "डॉक्टर"),
          opt("staff_nurse", "Staff nurse", "स्टाफ़ नर्स"),
          opt("relative", "Relative", "रिश्तेदार"),
          opt("other", "Other", "अन्य"),
        ]),
        f.select("type", "Type of delivery", "प्रसव का प्रकार", [
          opt("normal", "Normal", "सामान्य"),
          opt("assisted", "Assisted (ventouse / forceps)", "औज़ार से"),
          opt("caesarean", "Caesarean", "ऑपरेशन"),
        ]),
        f.multi("complications", "Complications", "दिक्कतें", [
          opt("pph", "Heavy bleeding (PPH)", "ज़्यादा खून (पीपीएच)"),
          opt("retained_placenta", "Retained placenta", "आँवल न निकलना"),
          opt("obstructed_labour", "Obstructed labour", "रुका हुआ प्रसव"),
          opt("prolapsed_cord", "Prolapsed cord", "नाल का बाहर आना"),
          opt("twins", "Twins", "जुड़वाँ"),
          opt("convulsions", "Convulsions", "दौरे"),
          opt("death", "Mother's death", "माँ की मृत्यु"),
          opt("none", "None", "कोई नहीं"),
        ]),
        f.number("live_births", "Number of live births", "जीवित बच्चे", { min: 0, max: 5, required: true }),
        f.number("still_births", "Number of stillbirths", "मृत जन्म", { min: 0, max: 5 }),
        f.date("discharge_date", "Discharge date (institutional delivery)", "अस्पताल से छुट्टी की तारीख", { showIf: (v) => !!v.place && v.place !== "home" && v.place !== "in_transit" }),
      ],
    },
    {
      id: "babies",
      title: L("Baby details", "बच्चे की जानकारी"),
      // Shown until the count says no live births, so voice can fill babies and count together.
      showIf: (v) => v.live_births === undefined || Number(v.live_births) > 0,
      fields: [
        f.repeat("babies", "Babies", "बच्चे", [
          f.select("term", "Full-term or preterm", "पूरे समय पर या समय से पहले", [opt("full_term", "Full-term", "पूरे समय पर"), opt("preterm", "Preterm", "समय से पहले")]),
          f.select("sex", "Sex", "लिंग", [opt("F", "Female", "लड़की"), opt("M", "Male", "लड़का")], { required: true }),
          f.yesno("cried_immediately", "Cried immediately after birth", "जन्म के तुरंत बाद रोया"),
          f.yesno("referred", "Referred to higher facility", "बड़े अस्पताल भेजा"),
          f.select("birth_defect", "Birth defect", "जन्मजात विकृति", [
            opt("nil", "Nil", "नहीं"),
            opt("cleft", "Cleft lip / palate", "कटा होंठ / तालु"),
            opt("ntd", "Neural tube defect", "रीढ़ की विकृति"),
            opt("club_foot", "Club foot", "मुड़ा पैर"),
            opt("hydrocephalus", "Hydrocephalus", "सिर में पानी"),
            opt("imperforate_anus", "Imperforate anus", "गुदा बंद"),
            opt("downs", "Down's syndrome", "डाउन सिंड्रोम"),
            opt("other", "Other", "अन्य"),
          ]),
          f.number("birth_weight_kg", "Birth weight", "जन्म का वज़न", { unit: "kg", min: 0.4, max: 6, step: 0.01, voice: ["wazan"] }),
          f.yesno("breastfed_1h", "Breastfed within 1 hour", "1 घंटे में स्तनपान"),
          f.multi("birth_doses", "Birth doses given", "जन्म पर दिए गए टीके", [
            opt("opv0", "OPV-0", "ओपीवी-0"),
            opt("bcg", "BCG", "बीसीजी"),
            opt("hepb0", "Hep B-0", "हेप बी-0"),
            opt("vit_k", "Vitamin K", "विटामिन के"),
          ]),
        ], { itemLabel: L("Baby", "बच्चा") }),
      ],
    },
  ],
};
