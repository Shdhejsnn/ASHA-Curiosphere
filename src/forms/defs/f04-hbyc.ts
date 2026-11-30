import { ageInDays } from "@/lib/age";
import { f, L, type FormContext, type FormDef } from "../types";

// F4. Home Based Care for Young Child (HBYC) card, visits at 3, 6, 9, 12, 15 months.
// Source: NHSRC Handbook on HBNC and HBYC, Annexure 3 (HBYC card, ASHA recording format).
// The card marks some rows "X" (not applicable) for some months; showAt() reproduces
// that. The month pattern was read from the PDF's table layout and should be checked
// against a printed card during the Phase 1 review.
const MONTHS = [3, 6, 9, 12, 15];
const month = (ctx: FormContext) => Number(ctx.visit?.replace("month-", "") ?? 0);
const showAt = (...months: number[]) => (_v: unknown, ctx: FormContext) => months.includes(month(ctx));

export const F4_HBYC: FormDef = {
  code: "F4",
  title: L("Young child home visit (HBYC)", "छोटे बच्चे का गृह भ्रमण (एचबीवाईसी)"),
  source: {
    name: "NHSRC Handbook on HBNC and HBYC, Annexure 3 (HBYC card)",
    url: "https://nhsrcindia.org/sites/default/files/2022-02/Handbook%20for%20ASHA%20Facilitators%20and%20MPWs%20on%20HBNC%20and%20HBYC.pdf",
  },
  subject: "member",
  appliesTo: (m, today) => {
    const d = ageInDays(m.date_of_birth, today);
    return d !== null && d >= 75 && d <= 500 && m.residence_status === "resident";
  },
  visits: MONTHS.map((mo) => ({ value: `month-${mo}`, label: L(`${mo} months`, `${mo} महीने`) })),
  suggestVisit: (m, today, done) => {
    const ageMonths = (ageInDays(m.date_of_birth, today) ?? 0) / 30.44;
    const due = [...MONTHS].reverse().find((mo) => ageMonths >= mo - 0.5) ?? 3;
    return done.includes(`month-${due}`) ? MONTHS.map((mo) => `month-${mo}`).find((v) => !done.includes(v)) : `month-${due}`;
  },
  sections: [
    {
      id: "verify",
      title: L("ASHA to verify", "आशा जाँच करें"),
      fields: [
        f.yesno("child_sick", "Is the child sick?", "क्या बच्चा बीमार है?", { required: true }),
        f.yesno("referred_sick", "Referred to the nearest health facility?", "नज़दीकी स्वास्थ्य केंद्र भेजा?", { showIf: (v) => v.child_sick === "yes" }),
        f.yesno("breastfeeding_continued", "Breastfeeding continued", "स्तनपान जारी है"),
        f.yesno("cf_2_3_tbsp", "Complementary food: 2-3 tablespoons, 2-3 times a day", "ऊपरी आहार: 2-3 चम्मच, दिन में 2-3 बार", { showIf: showAt(6) }),
        f.yesno("cf_half_cup_2_3", "Complementary food: ½ katori, 2-3 times a day with 1-2 snacks", "ऊपरी आहार: आधी कटोरी, दिन में 2-3 बार, 1-2 नाश्ते", { showIf: showAt(9) }),
        f.yesno("cf_half_cup_3_4", "Complementary food: ½ katori, 3-4 times a day with 1-2 snacks", "ऊपरी आहार: आधी कटोरी, दिन में 3-4 बार, 1-2 नाश्ते", { showIf: showAt(9, 12) }),
        f.yesno("cf_full_cup", "Complementary food: ¾ to 1 katori, 3-4 times a day with 1-2 snacks", "ऊपरी आहार: पौन से एक कटोरी, दिन में 3-4 बार, 1-2 नाश्ते", { showIf: showAt(12, 15) }),
        f.yesno("weight_recorded", "Weight-for-age recorded by AWW", "आंगनवाड़ी ने उम्र के हिसाब से वज़न लिखा"),
        f.number("weight_kg", "Weight (as per MCP card)", "वज़न (एमसीपी कार्ड के अनुसार)", { unit: "kg", min: 1, max: 20, step: 0.01, showIf: (v) => v.weight_recorded === "yes", voice: ["wazan", "kilo"] }),
        f.yesno("length_recorded", "Weight-for-length/height recorded by AWW", "आंगनवाड़ी ने लंबाई के हिसाब से वज़न लिखा"),
        f.number("length_cm", "Length / height (as per MCP card)", "लंबाई (एमसीपी कार्ड के अनुसार)", { unit: "cm", min: 40, max: 110, step: 0.1, showIf: (v) => v.length_recorded === "yes" }),
        f.yesno("underweight_yellow", "Identified as underweight (yellow)", "कम वज़न (पीला)"),
        f.yesno("severe_underweight_red", "Identified as severe underweight (red)", "बहुत कम वज़न (लाल)"),
        f.yesno("referred_nrc", "Child referred to NRC?", "बच्चे को पोषण पुनर्वास केंद्र भेजा?", { showIf: (v) => v.severe_underweight_red === "yes" }),
        f.yesno("developmental_delay", "Any developmental delay identified?", "विकास में देरी दिखी?", { showIf: showAt(3, 6, 9, 12) }),
        f.yesno("delay_referred", "Referred to ANM / health facility?", "एएनएम / स्वास्थ्य केंद्र भेजा?", { showIf: (v, ctx) => showAt(3, 6, 9, 12)(v, ctx) && v.developmental_delay === "yes" }),
        f.yesno("immunisation_complete_for_age", "Age-appropriate complete immunisation received (as per MCP card)", "उम्र के अनुसार सभी टीके लगे (एमसीपी कार्ड)"),
        f.yesno("measles_given", "Measles vaccine given (as per MCP card)", "खसरे का टीका लगा (एमसीपी कार्ड)", { showIf: showAt(9, 12, 15) }),
        f.yesno("vitamin_a_given", "Vitamin A given", "विटामिन ए दिया", { showIf: showAt(9, 15) }),
        f.yesno("ors_at_home", "ORS at home", "घर में ओआरएस है", { showIf: showAt(3, 6, 9, 12) }),
        f.yesno("ifa_syrup_at_home", "IFA syrup at home", "घर में आयरन सिरप है", { showIf: showAt(6, 9, 12, 15) }),
      ],
    },
    {
      id: "services",
      title: L("ASHA to provide", "आशा द्वारा दी गई सेवाएँ"),
      fields: [
        f.yesno("counsel_exclusive_bf", "Counselled for exclusive breastfeeding", "केवल स्तनपान की सलाह दी", { showIf: showAt(3) }),
        f.yesno("counsel_complementary", "Counselled for complementary feeding", "ऊपरी आहार की सलाह दी", { showIf: showAt(6, 9, 12, 15) }),
        f.yesno("counsel_handwashing", "Counselled for hand washing", "हाथ धोने की सलाह दी"),
        f.yesno("counsel_parenting", "Counselled on parenting", "पालन-पोषण की सलाह दी"),
        f.yesno("counsel_family_planning", "Family planning counselling", "परिवार नियोजन की सलाह दी"),
        f.yesno("ors_given", "ORS given", "ओआरएस दिया", { showIf: showAt(3, 6, 9, 12) }),
        f.yesno("ifa_syrup_given", "IFA syrup given", "आयरन सिरप दिया", { showIf: showAt(6, 9, 12, 15) }),
      ],
    },
  ],
};
