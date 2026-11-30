import { ageInDays } from "@/lib/age";
import { f, L, opt, type FormContext, type FormDef, type Values } from "../types";

// F3. Home Based Newborn Care (HBNC).
// Source: NHSRC Handbook for ASHA Facilitators and MPWs on HBNC and HBYC,
// Annexure 1a (mother-newborn card), 1b (first examination), 1c (home visit form).
const HBNC_DAYS = [1, 3, 7, 14, 21, 28, 42];
const isVisit = (ctx: FormContext) => !!ctx.visit && ctx.visit.startsWith("day-");
const isDay1 = (ctx: FormContext) => ctx.visit === "day-1";
const babyAlive = (v: Values) => v.baby_alive !== "no";
const motherAlive = (v: Values) => v.mother_alive !== "no";

export const F3_HBNC: FormDef = {
  code: "F3",
  title: L("Newborn home visit (HBNC)", "नवजात गृह भ्रमण (एचबीएनसी)"),
  source: {
    name: "NHSRC Handbook on HBNC and HBYC, Annexure 1a-1c",
    url: "https://nhsrcindia.org/sites/default/files/2022-02/Handbook%20for%20ASHA%20Facilitators%20and%20MPWs%20on%20HBNC%20and%20HBYC.pdf",
  },
  subject: "member",
  appliesTo: (m, today) => {
    const d = ageInDays(m.date_of_birth, today);
    return d !== null && d <= 45 && m.residence_status !== "deceased";
  },
  visits: [
    { value: "card", label: L("Mother-newborn card", "माँ-नवजात कार्ड") },
    ...HBNC_DAYS.map((d) => ({ value: `day-${d}`, label: L(`Day ${d}`, `दिन ${d}`) })),
  ],
  suggestVisit: (m, today, done) => {
    if (!done.includes("card")) return "card";
    const age = ageInDays(m.date_of_birth, today) ?? 0;
    const next = HBNC_DAYS.find((d) => d >= Math.min(age, 42) && !done.includes(`day-${d}`));
    return next ? `day-${next}` : HBNC_DAYS.map((d) => `day-${d}`).find((v) => !done.includes(v));
  },
  sections: [
    {
      id: "card",
      title: L("Mother-newborn home visit card", "माँ-नवजात गृह भ्रमण कार्ड"),
      showIf: (_v, ctx) => ctx.visit === "card",
      fields: [
        f.text("mother_name", "Mother's name", "माँ का नाम", { required: true }),
        f.text("father_name", "Father's name", "पिता का नाम"),
        f.date("delivery_date", "Date of delivery", "प्रसव की तारीख", { required: true }),
        f.select("delivery_place", "Place of delivery", "प्रसव का स्थान", [
          opt("public", "Public facility", "सरकारी अस्पताल"),
          opt("private", "Private facility", "निजी अस्पताल"),
          opt("home", "Home", "घर"),
        ], { required: true }),
        f.text("facility_name", "Health facility name", "अस्पताल का नाम", { showIf: (v) => v.delivery_place !== "home" }),
        f.select("delivery_mode", "Mode of delivery", "प्रसव का तरीका", [
          opt("normal", "Normal", "सामान्य"),
          opt("assisted", "Assisted", "औज़ार से"),
          opt("c_section", "C-section", "ऑपरेशन"),
        ]),
        f.yesno("still_birth", "Still birth", "मृत जन्म"),
        f.select("sex_of_baby", "Sex of baby", "बच्चे का लिंग", [opt("F", "Female", "लड़की"), opt("M", "Male", "लड़का")]),
        f.select("breastfeeding_started", "Breastfeeding started", "स्तनपान कब शुरू हुआ", [
          opt("lt_1h", "Within 1 hour", "1 घंटे के अंदर"),
          opt("1_4h", "1-4 hours", "1-4 घंटे"),
          opt("4_24h", "4-24 hours", "4-24 घंटे"),
          opt("gt_24h", "After 24 hours", "24 घंटे के बाद"),
        ]),
        f.date("discharge_date_mother", "Date of discharge: mother", "छुट्टी की तारीख: माँ", { showIf: (v) => v.delivery_place !== "home" }),
        f.date("discharge_date_baby", "Date of discharge: baby", "छुट्टी की तारीख: बच्चा", { showIf: (v) => v.delivery_place !== "home" }),
        f.number("birth_weight_g", "Birth weight", "जन्म के समय वज़न", { unit: "g", min: 400, max: 6000, voice: ["wazan", "gram"] }),
        f.yesno("birth_registered", "Birth registration done", "जन्म पंजीकरण हुआ"),
        f.text("rch_id", "MCTS / RCH ID", "एमसीटीएस / आरसीएच आईडी"),
      ],
    },
    {
      id: "first_exam_1",
      title: L("First examination of newborn: Part I", "नवजात की पहली जाँच: भाग 1"),
      note: L("Examine one hour after birth, and in any case within six hours.", "जन्म के एक घंटे बाद, और हर हाल में छह घंटे के अंदर जाँच करें।"),
      showIf: (_v, ctx) => isDay1(ctx),
      fields: [
        f.yesno("baby_alive", "Is the baby alive?", "क्या बच्चा जीवित है?", { required: true }),
        f.date("baby_death_date", "Date of baby's death", "बच्चे की मृत्यु की तारीख", { showIf: (v) => v.baby_alive === "no" }),
        f.text("baby_death_place", "Time and place of baby's death", "मृत्यु का समय और स्थान", { showIf: (v) => v.baby_alive === "no" }),
        f.yesno("preterm", "Is the baby preterm?", "क्या बच्चा समय से पहले पैदा हुआ?", { showIf: babyAlive }),
        f.select("first_exam_time", "Time of first examination", "पहली जाँच का समय", [
          opt("early_morning", "Early morning", "सुबह-सुबह"),
          opt("morning", "Morning", "सुबह"),
          opt("afternoon", "Afternoon", "दोपहर"),
          opt("evening", "Evening", "शाम"),
          opt("night", "Night", "रात"),
        ], { showIf: babyAlive }),
        f.number("first_exam_hours_after_birth", "First examination: hours after birth", "पहली जाँच: जन्म के कितने घंटे बाद", { unit: "hours", min: 0, max: 72, showIf: babyAlive }),
        f.yesno("mother_alive", "Is the mother alive?", "क्या माँ जीवित है?", { required: true }),
        f.yesnoNa("mother_excessive_bleeding", "Mother: excessive bleeding", "माँ: बहुत ज़्यादा खून बहना", { showIf: motherAlive }),
        f.yesnoNa("mother_unconscious_fits", "Mother: unconscious or fits", "माँ: बेहोशी या दौरे", { showIf: motherAlive }),
        f.text("first_feed", "What was given as the first feed?", "पहला आहार क्या दिया गया?", { showIf: babyAlive }),
        f.number("first_breastfeed_hours", "First breastfed: hours after birth", "पहला स्तनपान: जन्म के कितने घंटे बाद", { unit: "hours", min: 0, max: 72, step: 0.25, showIf: babyAlive }),
        f.select("how_baby_feeds", "How did the baby take feed?", "बच्चे ने दूध कैसे पिया?", [
          opt("forcefully", "Forcefully (well)", "ज़ोर से (अच्छे से)"),
          opt("weakly", "Weakly", "कमज़ोरी से"),
          opt("spoon_only", "Could not breastfeed, fed with spoon", "स्तनपान नहीं, चम्मच से पिलाया"),
          opt("cannot_feed", "Could neither breastfeed nor take spoon feeds", "न स्तनपान, न चम्मच से"),
        ], { showIf: babyAlive }),
        f.yesnoNa("breastfeeding_problem", "Does the mother have a breastfeeding problem?", "क्या माँ को स्तनपान में दिक्कत है?", { showIf: babyAlive }),
        f.text("breastfeeding_problem_detail", "Breastfeeding problem", "स्तनपान की दिक्कत", { showIf: (v) => v.breastfeeding_problem === "yes" }),
      ],
    },
    {
      id: "first_exam_2",
      title: L("First examination of newborn: Part II", "नवजात की पहली जाँच: भाग 2"),
      showIf: (v, ctx) => isDay1(ctx) && babyAlive(v),
      fields: [
        f.number("fe_temperature_f", "Temperature of the baby (axilla)", "बच्चे का तापमान (बगल में)", { unit: "°F", min: 90, max: 108, step: 0.1, voice: ["tapman", "bukhar"] }),
        f.select("fe_eyes", "Eyes", "आँखें", [opt("normal", "Normal", "सामान्य"), opt("swelling_pus", "Swelling or oozing pus", "सूजन या मवाद")]),
        f.yesno("fe_cord_bleeding", "Is the umbilical cord bleeding?", "क्या नाल से खून आ रहा है?"),
        f.number("fe_weight_kg", "Weight", "वज़न", { unit: "kg", min: 0.4, max: 6, step: 0.01, voice: ["wazan", "kilo"] }),
        f.select("fe_scale_colour", "Colour on weighing scale", "तराज़ू पर रंग", [
          opt("red", "Red", "लाल"),
          opt("yellow", "Yellow", "पीला"),
          opt("green", "Green", "हरा"),
        ]),
        f.yesno("fe_limbs_limp", "All limbs limp", "सभी हाथ-पैर ढीले"),
        f.yesno("fe_feeding_less", "Feeding less or stopped", "दूध कम पीना या बंद"),
        f.yesno("fe_cry_weak", "Cry weak or stopped", "रोना कमज़ोर या बंद"),
        f.multi("fe_routine_care", "Routine newborn care done", "नवजात की सामान्य देखभाल हुई", [
          opt("dried", "Dried the baby", "बच्चे को सुखाया"),
          opt("kept_warm", "Kept warm, not bathed, wrapped, close to mother", "गरम रखा, नहलाया नहीं, लपेटा, माँ के पास"),
          opt("exclusive_bf", "Exclusive breastfeeding started", "केवल स्तनपान शुरू"),
          opt("cord_care", "Cord kept clean and dry", "नाल साफ़ और सूखी"),
        ]),
        f.text("fe_unusual", "Anything unusual in baby (curved limbs, cleft lip, other)", "बच्चे में कुछ असामान्य (टेढ़े हाथ-पैर, कटा होंठ, अन्य)"),
      ],
    },
    {
      id: "ask_mother",
      title: L("A. Ask the mother", "क. माँ से पूछें"),
      showIf: (_v, ctx) => isVisit(ctx),
      fields: [
        f.yesno("v_baby_alive", "Is the baby alive?", "क्या बच्चा जीवित है?", { required: true, showIf: (_v, ctx) => !isDay1(ctx) }),
        f.date("v_baby_death_date", "Date of baby's death", "बच्चे की मृत्यु की तारीख", { showIf: (v) => v.v_baby_alive === "no" }),
        f.number("meals_24h", "Number of full meals the mother takes in 24 hours", "माँ 24 घंटे में कितनी बार पूरा खाना खाती है", { min: 0, max: 10, voice: ["khana"] }),
        f.number("pads_per_day", "Bleeding: pads changed in a day", "खून: दिन में कितने पैड बदले", { min: 0, max: 30, help: L("More than 5 pads: refer the mother to hospital.", "5 से ज़्यादा पैड: माँ को अस्पताल भेजें।") }),
        f.yesno("baby_kept_warm", "Is the baby being kept warm (near mother, clothed, wrapped)?", "क्या बच्चे को गरम रखा जा रहा है (माँ के पास, कपड़े, लपेटा)?"),
        f.yesno("baby_fed_properly", "Is the baby fed properly (whenever hungry, at least 7-8 times in 24 hours)?", "क्या बच्चे को ठीक से दूध मिल रहा है (भूख लगने पर, 24 घंटे में 7-8 बार)?"),
        f.yesno("baby_crying_low_urine", "Is the baby crying incessantly or passing urine less than 6 times a day?", "क्या बच्चा लगातार रो रहा है या दिन में 6 से कम बार पेशाब कर रहा है?"),
      ],
    },
    {
      id: "exam_mother",
      title: L("B. Examination of mother", "ख. माँ की जाँच"),
      showIf: (_v, ctx) => isVisit(ctx),
      fields: [
        f.number("mother_temperature_f", "Mother's temperature", "माँ का तापमान", { unit: "°F", min: 90, max: 108, step: 0.1 }),
        f.yesno("mother_foul_discharge_fever", "Foul-smelling discharge and fever over 100 °F", "बदबूदार स्राव और 100 °F से ज़्यादा बुखार"),
        f.yesno("mother_abnormal_speech_fits", "Is the mother speaking abnormally or having fits?", "क्या माँ असामान्य बोल रही है या दौरे पड़ रहे हैं?"),
        f.yesno("mother_low_milk", "No milk since delivery or perceives breast milk to be less", "प्रसव के बाद दूध नहीं या कम लगता है"),
        f.yesno("mother_breast_problem", "Cracked nipples, painful or engorged breasts", "फटे निप्पल, दर्द या सख़्त स्तन"),
      ],
    },
    {
      id: "exam_baby",
      title: L("C. Examination of baby", "ग. बच्चे की जाँच"),
      showIf: (v, ctx) => isVisit(ctx) && v.v_baby_alive !== "no" && babyAlive(v),
      fields: [
        f.yesno("eyes_swollen_pus", "Are the eyes swollen or with pus?", "क्या आँखें सूजी हैं या मवाद है?"),
        f.number("weight_kg", "Weight", "वज़न", { unit: "kg", min: 0.4, max: 8, step: 0.01, voice: ["wazan", "kilo", "gram"] }),
        f.number("temperature_f", "Temperature", "तापमान", { unit: "°F", min: 90, max: 108, step: 0.1, voice: ["tapman", "bukhar"] }),
        f.yesno("jaundice", "Yellowness in eyes or skin (jaundice)", "आँखों या त्वचा में पीलापन (पीलिया)", { voice: ["peela", "piliya"] }),
        f.yesno("bcg_given", "Has the baby received BCG?", "क्या बच्चे को बीसीजी लगा?"),
        f.yesno("opv0_given", "Has the baby received OPV?", "क्या बच्चे को पोलियो की खुराक मिली?"),
        f.yesno("hepb0_given", "Has the baby received Hep B (0)?", "क्या बच्चे को हेपेटाइटिस बी (0) लगा?"),
      ],
    },
    {
      id: "sepsis",
      title: L("E. Signs of sepsis", "ङ. सेप्सिस के लक्षण"),
      note: L(
        "If any sign of sepsis is present, give the first dose of amoxicillin as per weight and refer the newborn immediately to the SNCU.",
        "सेप्सिस का कोई भी लक्षण हो तो वज़न के अनुसार एमोक्सिसिलिन की पहली खुराक दें और तुरंत एसएनसीयू भेजें।"
      ),
      showIf: (v, ctx) => isVisit(ctx) && v.v_baby_alive !== "no" && babyAlive(v),
      fields: [
        f.yesno("sepsis_limbs_limp", "All limbs limp", "सभी हाथ-पैर ढीले"),
        f.yesno("sepsis_feeding_less", "Feeding less or stopped", "दूध कम पीना या बंद", { voice: ["doodh nahi"] }),
        f.yesno("sepsis_cry_weak", "Cry weak or stopped", "रोना कमज़ोर या बंद"),
        f.yesno("sepsis_abdomen_vomit", "Distended abdomen or baby vomits often", "पेट फूला या बार-बार उल्टी"),
        f.yesno("sepsis_cold_or_fever", "Cold to touch, or fever over 99 °F", "छूने में ठंडा, या 99 °F से ज़्यादा बुखार"),
        f.yesno("sepsis_chest_indrawing", "Chest in-drawing", "छाती का अंदर धँसना"),
        f.yesno("sepsis_fast_breathing", "Breathing more than 60 per minute", "एक मिनट में 60 से ज़्यादा साँस", { voice: ["saans tez", "tez saans"] }),
        f.yesno("sepsis_pus_umbilicus", "Pus on umbilicus", "नाल पर मवाद"),
      ],
    },
    {
      id: "referral",
      title: L("D. Referral of mother and baby", "घ. माँ और बच्चे को रेफ़र करना"),
      showIf: (_v, ctx) => isVisit(ctx),
      fields: [
        f.yesno("baby_referred", "Baby referred for any reason?", "क्या बच्चे को रेफ़र किया?"),
        f.text("baby_referral_detail", "Baby referral: date, reason and place", "बच्चे का रेफ़रल: तारीख, कारण, स्थान", { showIf: (v) => v.baby_referred === "yes" }),
        f.yesno("mother_referred", "Mother referred for any reason?", "क्या माँ को रेफ़र किया?"),
        f.text("mother_referral_detail", "Mother referral: date, reason and place", "माँ का रेफ़रल: तारीख, कारण, स्थान", { showIf: (v) => v.mother_referred === "yes" }),
      ],
    },
  ],
};
