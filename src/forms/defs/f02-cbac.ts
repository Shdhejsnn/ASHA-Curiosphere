import { cbacScore } from "../cbac";
import { f, L, opt, type FormDef } from "../types";

// F2. Community Based Assessment Checklist (CBAC), adults 30+.
// Source: CPHC-NCD module, Annexure "CBAC for Early Detection of NCDs".
// Part B1 follows the expanded national version (adds TB and leprosy symptoms).
const sexOf = (v: Record<string, unknown>, fallback: "F" | "M" | "O" | null) =>
  (v.sex === "F" || v.sex === "M" ? v.sex : fallback === "F" || fallback === "M" ? fallback : null) as "F" | "M" | null;

export const F2_CBAC: FormDef = {
  code: "F2",
  title: L("CBAC: NCD risk checklist (30+)", "सीबैक: एनसीडी जोखिम जाँच (30+)"),
  source: {
    name: "CPHC-NCD module, Annexure: Community Based Assessment Checklist",
    url: "https://aam.mohfw.gov.in/download/document/b793163e3b2e8537ac8af83effb7bfd0.pdf",
  },
  subject: "member",
  appliesTo: (m) => (m.age_years ?? 0) >= 30 && m.residence_status === "resident",
  sections: [
    {
      id: "personal",
      title: L("Personal details", "व्यक्तिगत जानकारी"),
      fields: [
        f.number("age", "Age (completed years)", "उम्र (पूरे साल)", { required: true, min: 30, max: 110, unit: "years" }),
        f.select("sex", "Sex", "लिंग", [opt("F", "Female", "महिला"), opt("M", "Male", "पुरुष")], { required: true }),
        f.text("identifier", "Any identifier (Aadhaar, Voter ID)", "कोई पहचान पत्र (आधार, वोटर आईडी)"),
        f.yesno("state_insurance", "Covered by a state health insurance scheme?", "राज्य स्वास्थ्य बीमा योजना में हैं?"),
        f.text("phone", "Telephone number", "फ़ोन नंबर"),
      ],
    },
    {
      id: "part_a",
      title: L("Part A: Risk assessment", "भाग A: जोखिम मूल्यांकन"),
      note: L(
        "A score above 4 means the person should be prioritised for the weekly NCD screening day.",
        "4 से ज़्यादा अंक होने पर व्यक्ति को साप्ताहिक एनसीडी जाँच दिवस पर प्राथमिकता दें।"
      ),
      fields: [
        f.select(
          "tobacco",
          "Do you smoke or consume smokeless products such as gutka or khaini?",
          "क्या आप बीड़ी-सिगरेट पीते हैं या गुटखा, खैनी खाते हैं?",
          [
            opt("never", "Never (0)", "कभी नहीं (0)"),
            opt("past_or_sometimes", "Used to in the past / sometimes now (1)", "पहले करते थे / कभी-कभी (1)"),
            opt("daily", "Daily (2)", "रोज़ (2)"),
          ],
          { required: true, voice: ["bidi", "cigarette", "gutka", "khaini", "tambaku"] }
        ),
        f.yesno("alcohol_daily", "Do you consume alcohol daily? (yes = 1)", "क्या आप रोज़ शराब पीते हैं? (हाँ = 1)", {
          required: true,
          voice: ["sharab", "daaru"],
        }),
        f.number("waist_cm", "Waist measurement", "कमर का नाप", {
          required: true,
          unit: "cm",
          min: 40,
          max: 200,
          help: L("Women: 80 or less 0, 81-90 1, over 90 2. Men: 90 or less 0, 91-100 1, over 100 2.", "महिला: 80 तक 0, 81-90 पर 1, 90 से ज़्यादा 2. पुरुष: 90 तक 0, 91-100 पर 1, 100 से ज़्यादा 2."),
          voice: ["kamar"],
        }),
        f.yesno(
          "activity_150",
          "Do you do physical activity for at least 150 minutes a week? (no = 1)",
          "क्या आप हफ़्ते में कम से कम 150 मिनट शारीरिक गतिविधि करते हैं? (नहीं = 1)",
          { required: true }
        ),
        f.yesno(
          "family_history",
          "Family history (parent or sibling) of high BP, diabetes or heart disease? (yes = 2)",
          "परिवार (माता-पिता, भाई-बहन) में बीपी, शुगर या दिल की बीमारी? (हाँ = 2)",
          { required: true, voice: ["sugar", "bp", "dil"] }
        ),
        f.computed("score", "Total score", "कुल अंक", (v, ctx) => {
          const s = cbacScore(v, sexOf(v, ctx.member?.sex ?? null));
          if (!s.complete) return s.total > 0 ? `${s.total} so far (incomplete)` : null;
          return s.priority ? `${s.total}: priority for NCD screening day` : `${s.total}`;
        }),
      ],
    },
    {
      id: "part_b1",
      title: L("Part B1: Symptoms (women and men)", "भाग B1: लक्षण (महिला और पुरुष)"),
      note: L(
        "If the answer is yes to any symptom, refer immediately to the nearest facility with a Medical Officer.",
        "किसी भी लक्षण में हाँ हो तो तुरंत नज़दीकी चिकित्सा अधिकारी वाले केंद्र पर भेजें।"
      ),
      fields: [
        f.yesno("b1_breathless", "Shortness of breath", "साँस फूलना", { voice: ["saans"] }),
        f.yesno("b1_cough_2w", "Coughing more than 2 weeks", "2 हफ़्ते से ज़्यादा खाँसी", { voice: ["khansi"] }),
        f.yesno("b1_blood_sputum", "Blood in sputum", "बलगम में खून"),
        f.yesno("b1_fever_2w", "Fever for more than 2 weeks", "2 हफ़्ते से ज़्यादा बुखार", { voice: ["bukhar"] }),
        f.yesno("b1_weight_loss", "Weight loss", "वज़न कम होना"),
        f.yesno("b1_night_sweats", "Night sweats", "रात को पसीना"),
        f.yesno("b1_on_tb_drugs", "Currently taking anti-TB drugs", "अभी टीबी की दवा ले रहे हैं"),
        f.yesno("b1_family_tb", "Any family member with TB", "परिवार में किसी को टीबी"),
        f.yesno("b1_history_tb", "History of TB", "पहले टीबी हुई थी"),
        f.yesno("b1_fits", "History of fits", "दौरे पड़ने का इतिहास"),
        f.yesno("b1_mouth_opening", "Difficulty in opening mouth", "मुँह खोलने में दिक्कत"),
        f.yesno("b1_mouth_ulcer", "Ulcer, patch or growth in the mouth not healed in two weeks", "मुँह में छाला, धब्बा या गाँठ जो 2 हफ़्ते में ठीक नहीं हुई"),
        f.yesno("b1_voice_change", "Any change in the tone of voice", "आवाज़ में बदलाव"),
        f.yesno("b1_skin_patch", "Skin patch or discolouration", "त्वचा पर दाग या रंग बदलना"),
        f.yesno("b1_holding_objects", "Difficulty holding objects", "चीज़ें पकड़ने में दिक्कत"),
        f.yesno("b1_sensation_loss", "Loss of hot/cold sensation in palms or soles", "हथेली या तलवे में गर्म-ठंडा महसूस न होना"),
      ],
    },
    {
      id: "part_b2",
      title: L("Part B2: Symptoms (women only)", "भाग B2: लक्षण (केवल महिलाएँ)"),
      showIf: (v, ctx) => (v.sex ?? ctx.member?.sex) === "F",
      fields: [
        f.yesno("b2_breast_lump", "Lump in the breast", "स्तन में गाँठ"),
        f.yesno("b2_nipple_discharge", "Blood-stained discharge from the nipple", "निप्पल से खून वाला स्राव"),
        f.yesno("b2_breast_shape", "Change in shape and size of breast", "स्तन के आकार में बदलाव"),
        f.yesno("b2_bleeding_between_periods", "Bleeding between periods", "माहवारी के बीच खून आना"),
        f.yesno("b2_bleeding_menopause", "Bleeding after menopause", "माहवारी बंद होने के बाद खून आना"),
        f.yesno("b2_bleeding_intercourse", "Bleeding after intercourse", "संबंध के बाद खून आना"),
        f.yesno("b2_foul_discharge", "Foul-smelling vaginal discharge", "बदबूदार सफ़ेद पानी"),
      ],
    },
    {
      id: "part_c",
      title: L("Part C: Exposure (circle all that apply)", "भाग C: संपर्क (जो लागू हों)"),
      fields: [
        f.multi("cooking_fuel", "Type of fuel used for cooking", "खाना पकाने का ईंधन", [
          opt("firewood", "Firewood", "लकड़ी"),
          opt("crop_residue", "Crop residue", "फसल का कचरा"),
          opt("cow_dung_cake", "Cow dung cake", "उपले"),
          opt("coal", "Coal", "कोयला"),
          opt("kerosene", "Kerosene", "मिट्टी का तेल"),
        ]),
        f.multi("occupational_exposure", "Occupational exposure", "काम से जुड़ा धुआँ / धूल", [
          opt("crop_burning", "Crop residue burning", "पराली जलाना"),
          opt("garbage_burning", "Burning of garbage or leaves", "कचरा या पत्ते जलाना"),
          opt("smoke_dust_industry", "Industry with smoke, gas, dust (brick kiln, glass factory)", "धुआँ-धूल वाला उद्योग (ईंट भट्ठा, काँच फ़ैक्ट्री)"),
        ]),
      ],
    },
  ],
};
