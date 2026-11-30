import { f, L, opt, type FormDef } from "../types";

// F11. Malaria fever record (NCVBDC form M-1, one row per fever case).
// F12. TB treatment support (Ni-kshay treatment supporter role and treatment card).
// F13. Death notification (child: HBNC/HBYC handbook Annexure 5.1 Form 1; maternal: RCH register).
// F14. Village meeting (no national format; simple version until the pilot state's is available).
const residentOrAny = () => true;

export const F11_MALARIA: FormDef = {
  code: "F11",
  title: L("Fever case and malaria test (M-1)", "बुखार और मलेरिया जाँच (एम-1)"),
  source: { name: "NCVBDC malaria reporting format M-1", url: "https://ncvbdc.mohfw.gov.in/Doc/Malaria-reporting-formats-M1-M4.pdf" },
  subject: "member",
  appliesTo: residentOrAny,
  sections: [
    {
      id: "case",
      title: L("Fever case", "बुखार का मरीज़"),
      fields: [
        f.select("detection", "Detection", "पहचान कैसे हुई", [opt("active", "Active (ASHA found the case)", "सक्रिय (आशा ने खोजा)"), opt("passive", "Passive (patient came)", "निष्क्रिय (मरीज़ ख़ुद आया)")]),
        f.number("fever_days", "Duration of fever", "कितने दिन से बुखार", { unit: "days", min: 0, max: 60, required: true, voice: ["bukhar", "din se"] }),
        f.yesno("pregnant", "Pregnant", "गर्भवती"),
        f.date("test_date", "Date of RDT / blood slide", "आरडीटी / स्लाइड की तारीख", { required: true }),
        f.select("rdt_result", "RDT result", "आरडीटी का नतीजा", [
          opt("pf", "Pf positive", "पीएफ़ पॉज़िटिव"),
          opt("pv", "Pv positive", "पीवी पॉज़िटिव"),
          opt("mixed", "Mixed positive", "मिश्रित पॉज़िटिव"),
          opt("negative", "Negative", "नेगेटिव"),
          opt("not_done", "Not done (slide only)", "नहीं हुई (केवल स्लाइड)"),
        ], { required: true, voice: ["positive", "negative", "falciparum", "vivax"] }),
        f.yesno("slide_made", "Blood slide made", "खून की स्लाइड बनी"),
        f.text("slide_number", "Slide number", "स्लाइड नंबर", { showIf: (v) => v.slide_made === "yes" }),
      ],
    },
    {
      id: "treatment",
      title: L("Treatment and referral", "इलाज और रेफ़रल"),
      fields: [
        f.date("treatment_start_date", "Date treatment started", "इलाज शुरू होने की तारीख", { showIf: (v) => ["pf", "pv", "mixed"].includes(String(v.rdt_result)) }),
        f.multi("medicines_given", "Tablets / packs given", "दी गई गोलियाँ / पैक", [
          opt("cq", "Chloroquine (CQ)", "क्लोरोक्वीन"),
          opt("pq_2_5", "Primaquine 2.5 mg", "प्राइमाक्वीन 2.5 मि.ग्रा."),
          opt("pq_7_5", "Primaquine 7.5 mg", "प्राइमाक्वीन 7.5 मि.ग्रा."),
          opt("act_sp", "ACT-SP", "एसीटी-एसपी"),
          opt("act_al", "ACT-AL", "एसीटी-एएल"),
        ], { showIf: (v) => ["pf", "pv", "mixed"].includes(String(v.rdt_result)) }),
        f.yesno("suspected_severe", "Suspected severe malaria", "गंभीर मलेरिया का संदेह"),
        f.date("referral_date", "Date of referral", "रेफ़र करने की तारीख", { showIf: (v) => v.suspected_severe === "yes" }),
      ],
    },
  ],
};

export const F12_TB: FormDef = {
  code: "F12",
  title: L("TB treatment support", "टीबी इलाज सहायता"),
  source: {
    name: "NTEP roles of stakeholders (treatment supporter) and TB treatment card",
    url: "https://tbcindia.mohfw.gov.in/wp-content/uploads/2023/05/4692166101Roles-and-Responsibilities-of-Stakehloders.pdf",
  },
  subject: "member",
  appliesTo: residentOrAny,
  visits: [
    { value: "presumptive", label: L("Presumptive TB referral", "संभावित टीबी रेफ़रल") },
    { value: "dose", label: L("Dose and follow-up", "खुराक और फ़ॉलो-अप") },
  ],
  suggestVisit: (_m, _today, done) => (done.includes("presumptive") ? "dose" : "presumptive"),
  sections: [
    {
      id: "presumptive",
      title: L("Presumptive TB", "संभावित टीबी"),
      showIf: (_v, ctx) => ctx.visit === "presumptive",
      fields: [
        f.multi("symptoms", "Symptoms", "लक्षण", [
          opt("cough_2w", "Cough 2 weeks or more", "2 हफ़्ते या ज़्यादा खाँसी"),
          opt("fever", "Fever", "बुखार"),
          opt("weight_loss", "Weight loss", "वज़न कम होना"),
          opt("night_sweats", "Night sweats", "रात को पसीना"),
          opt("blood_sputum", "Blood in sputum", "बलगम में खून"),
        ], { required: true, voice: ["khansi", "bukhar"] }),
        f.date("referral_date", "Referred for testing on", "जाँच के लिए भेजा", { required: true }),
        f.text("referral_facility", "Testing facility", "जाँच केंद्र"),
        f.yesno("sputum_collected", "Sputum sample collected", "बलगम का नमूना लिया"),
      ],
    },
    {
      id: "dose",
      title: L("Treatment supporter visit", "उपचार सहायक भ्रमण"),
      showIf: (_v, ctx) => ctx.visit === "dose",
      fields: [
        f.text("nikshay_id", "Ni-kshay / TB number", "निक्षय / टीबी नंबर"),
        f.date("visit_date", "Date", "तारीख", { required: true }),
        f.select("dose_status", "Today's dose", "आज की खुराक", [opt("observed", "Taken (observed)", "ली (सामने)"), opt("missed", "Missed", "छूट गई")], { required: true }),
        f.text("missed_reason", "Reason for missed dose", "खुराक छूटने का कारण", { showIf: (v) => v.dose_status === "missed" }),
        f.multi("side_effects", "Side effects reported", "दवा के दुष्प्रभाव", [
          opt("none", "None", "कोई नहीं"),
          opt("nausea_vomiting", "Nausea / vomiting", "जी मिचलाना / उल्टी"),
          opt("jaundice", "Yellow eyes (jaundice)", "आँखें पीली"),
          opt("rash", "Skin rash", "चकत्ते"),
          opt("joint_pain", "Joint pain", "जोड़ों में दर्द"),
          opt("vision", "Vision problems", "देखने में दिक्कत"),
          opt("other", "Other", "अन्य"),
        ]),
        f.number("weight_kg", "Weight", "वज़न", { unit: "kg", min: 10, max: 150, step: 0.1 }),
        f.yesno("bank_details_collected", "Bank / post office passbook details collected (for Ni-kshay payment)", "बैंक / डाकघर पासबुक जानकारी ली (निक्षय भुगतान के लिए)"),
        f.select("outcome", "Treatment outcome (when treatment ends)", "इलाज का परिणाम (इलाज पूरा होने पर)", [
          opt("ongoing", "Still on treatment", "इलाज जारी"),
          opt("cured", "Cured", "ठीक हुआ"),
          opt("completed", "Treatment completed", "इलाज पूरा"),
          opt("lost", "Lost to follow-up", "संपर्क टूटा"),
          opt("died", "Died", "मृत्यु"),
          opt("transferred", "Transferred out", "कहीं और भेजा"),
        ]),
      ],
    },
  ],
};

export const F13_DEATH: FormDef = {
  code: "F13",
  title: L("Death notification", "मृत्यु सूचना"),
  source: {
    name: "HBNC/HBYC handbook Annexure 5.1 (Form 1) and RCH register maternal death fields",
    url: "https://nhsrcindia.org/sites/default/files/2022-02/Handbook%20for%20ASHA%20Facilitators%20and%20MPWs%20on%20HBNC%20and%20HBYC.pdf",
  },
  subject: "member",
  appliesTo: (m) => m.residence_status !== "deceased",
  sections: [
    {
      id: "death",
      title: L("Notification", "सूचना"),
      fields: [
        f.date("date_of_death", "Date of death", "मृत्यु की तारीख", { required: true }),
        f.select("place_of_death", "Place of death", "मृत्यु का स्थान", [opt("home", "Home", "घर"), opt("hospital", "Hospital", "अस्पताल"), opt("in_transit", "In transit", "रास्ते में")], { required: true }),
        f.text("hospital_name", "Hospital name", "अस्पताल का नाम", { showIf: (v) => v.place_of_death === "hospital" }),
        f.text("landmarks", "Landmarks to reach the house", "घर तक पहुँचने की पहचान"),
        f.text("family_phone", "Phone number of parents / family member", "माता-पिता / परिवार का फ़ोन नंबर"),
        f.text("informant_name", "Name of first informant", "पहले सूचना देने वाले का नाम"),
        f.text("informant_time", "Time informed", "सूचना का समय"),
        f.select("maternal_cause", "If a mother during pregnancy or after delivery: probable cause", "अगर गर्भावस्था या प्रसव के बाद माँ: संभावित कारण", [
          opt("not_applicable", "Not applicable", "लागू नहीं"),
          opt("eclampsia", "Fits (eclampsia)", "दौरे (एक्लैम्पसिया)"),
          opt("haemorrhage", "Bleeding (haemorrhage)", "ज़्यादा खून बहना"),
          opt("high_fever", "High fever", "तेज़ बुखार"),
          opt("abortion", "Abortion", "गर्भपात"),
          opt("anaemia", "Anaemia", "खून की कमी"),
          opt("other", "Other", "अन्य"),
        ]),
        f.select("child_cause", "If a child: probable cause", "अगर बच्चा: संभावित कारण", [
          opt("not_applicable", "Not applicable", "लागू नहीं"),
          opt("asphyxia", "Asphyxia", "दम घुटना"),
          opt("lbw", "Low birth weight", "कम जन्म वज़न"),
          opt("fever", "Fever", "बुखार"),
          opt("diarrhoea", "Diarrhoea", "दस्त"),
          opt("pneumonia", "Pneumonia", "निमोनिया"),
          opt("measles", "Measles", "खसरा"),
          opt("other", "Other", "अन्य"),
        ]),
        f.yesno("mo_informed_24h", "Medical Officer informed by phone within 24 hours", "24 घंटे में चिकित्सा अधिकारी को फ़ोन पर बताया"),
      ],
    },
  ],
};

export const F14_MEETING: FormDef = {
  code: "F14",
  title: L("Village meeting", "गाँव की बैठक"),
  source: { name: "No national format; simple version pending the pilot state's format" },
  subject: "asha",
  sections: [
    {
      id: "meeting",
      title: L("Meeting", "बैठक"),
      fields: [
        f.select("meeting_type", "Type of meeting", "बैठक का प्रकार", [
          opt("vhnd", "Village Health and Nutrition Day", "ग्राम स्वास्थ्य एवं पोषण दिवस"),
          opt("vhsnc", "VHSNC / Mahila Arogya Samiti", "वीएचएसएनसी / महिला आरोग्य समिति"),
          opt("adolescent", "Adolescent girls meeting", "किशोरी बैठक"),
          opt("saas_bahu", "Saas Bahu Sammelan", "सास-बहू सम्मेलन"),
          opt("mother_meeting", "Mothers' meeting (MAA)", "माताओं की बैठक"),
          opt("block", "Block PHC monthly meeting", "ब्लॉक पीएचसी मासिक बैठक"),
          opt("other", "Other", "अन्य"),
        ], { required: true }),
        f.date("meeting_date", "Date", "तारीख", { required: true }),
        f.number("attendance", "Number of people who attended", "कितने लोग आए", { min: 0, max: 1000, required: true }),
        f.number("children_weighed", "Children weighed (VHND)", "कितने बच्चों का वज़न लिया (वीएचएनडी)", { min: 0, max: 500, showIf: (v) => v.meeting_type === "vhnd" }),
        f.number("sanitary_packs_given", "Sanitary napkin packs given", "सैनिटरी पैड के पैकेट दिए", { min: 0, max: 500, showIf: (v) => v.meeting_type === "adolescent" }),
        f.textarea("topics", "Topics discussed", "किन विषयों पर बात हुई"),
        f.textarea("decisions", "Decisions and follow-up", "फ़ैसले और आगे का काम"),
      ],
    },
  ],
};
