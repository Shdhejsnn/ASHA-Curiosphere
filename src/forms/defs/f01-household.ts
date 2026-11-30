import { f, L, opt, SEX, type FormDef } from "../types";

// F1. Household and family folder.
// Source: CPHC-NCD Module for ASHA, "Reporting Format for ASHA", Part A (family folder).
export const F1_HOUSEHOLD: FormDef = {
  code: "F1",
  title: L("Household and family folder", "परिवार फ़ोल्डर (घरेलू सर्वे)"),
  source: {
    name: "CPHC-NCD Module for ASHA, family folder (Part A)",
    url: "https://aam.mohfw.gov.in/download/document/263f3ca26df87dc44b7687c1b9cf0c15.pdf",
  },
  subject: "household",
  sections: [
    {
      id: "household",
      title: L("Household", "घर"),
      fields: [
        f.text("head_name", "Name of head of household", "परिवार के मुखिया का नाम", { required: true }),
        f.select("house_type", "Type of house", "घर का प्रकार", [
          opt("kuccha", "Kuccha", "कच्चा"),
          opt("pucca_stone", "Pucca (stone and mortar)", "पक्का (पत्थर)"),
          opt("pucca_brick", "Pucca (bricks and concrete)", "पक्का (ईंट, सीमेंट)"),
          opt("other", "Other", "अन्य"),
        ]),
        f.select("toilet", "Toilet", "शौचालय", [
          opt("flush_running_water", "Flush with running water", "फ्लश, पानी के साथ"),
          opt("flush_without_water", "Flush without water", "फ्लश, बिना पानी"),
          opt("pit_running_water", "Pit with running water", "गड्ढा, पानी के साथ"),
          opt("pit_without_water", "Pit without water", "गड्ढा, बिना पानी"),
          opt("other", "Other / none", "अन्य / नहीं"),
        ]),
        f.select("drinking_water", "Drinking water", "पीने का पानी", [
          opt("tap", "Tap", "नल"),
          opt("hand_pump_in_house", "Hand pump in house", "घर में हैंडपंप"),
          opt("hand_pump_outside", "Hand pump outside", "बाहर हैंडपंप"),
          opt("well", "Well", "कुआँ"),
          opt("tank", "Tank", "टंकी"),
          opt("river", "River", "नदी"),
          opt("pond", "Pond", "तालाब"),
          opt("other", "Other", "अन्य"),
        ]),
        f.select("electricity", "Electricity", "बिजली", [
          opt("supply", "Supply", "बिजली कनेक्शन"),
          opt("generator", "Generator", "जनरेटर"),
          opt("solar", "Solar", "सोलर"),
          opt("kerosene_lamp", "Kerosene lamp", "मिट्टी के तेल का दीया"),
          opt("other", "Other", "अन्य"),
        ]),
        f.select("motor_vehicle", "Motorised vehicle", "मोटर वाहन", [
          opt("none", "None", "नहीं"),
          opt("motorbike", "Motorbike", "मोटरसाइकिल"),
          opt("car", "Car", "कार"),
          opt("tractor", "Tractor", "ट्रैक्टर"),
          opt("other", "Other", "अन्य"),
        ]),
        f.select("cooking_fuel", "Cooking fuel", "खाना पकाने का ईंधन", [
          opt("firewood", "Firewood", "लकड़ी"),
          opt("crop_residue", "Crop residue", "फसल का कचरा"),
          opt("cow_dung_cake", "Cow dung cake", "उपले / कंडे"),
          opt("coal", "Coal", "कोयला"),
          opt("kerosene", "Kerosene", "मिट्टी का तेल"),
          opt("lpg", "LPG", "एलपीजी गैस"),
          opt("other", "Other", "अन्य"),
        ]),
        f.text("phone", "Telephone of head of family", "मुखिया का फ़ोन नंबर", { voice: ["mobile", "number"] }),
        f.text("landmark", "Landmark (how to find the house)", "पहचान (घर कैसे मिले)", { voice: ["ke paas", "ke peeche", "ke saamne"] }),
      ],
    },
    {
      id: "members",
      title: L("Members of the household", "परिवार के सदस्य"),
      fields: [
        f.repeat(
          "members",
          "Members",
          "सदस्य",
          [
            f.text("name", "Name", "नाम", { required: true }),
            f.select("sex", "Sex", "लिंग", SEX, { required: true }),
            f.date("date_of_birth", "Date of birth", "जन्म तिथि"),
            f.number("age_years", "Age (years, if date of birth unknown)", "उम्र (साल)", { min: 0, max: 110 }),
            f.text("relation_to_head", "Relation to head", "मुखिया से रिश्ता"),
            f.select("marital_status", "Marital status", "वैवाहिक स्थिति", [
              opt("unmarried", "Unmarried", "अविवाहित"),
              opt("married", "Married", "विवाहित"),
              opt("widowed", "Widowed", "विधवा / विधुर"),
              opt("separated", "Separated / divorced", "अलग / तलाकशुदा"),
            ]),
            f.text("health_insurance", "Health insurance scheme (if any)", "स्वास्थ्य बीमा योजना (अगर है)"),
            f.select("residence_status", "Residence status", "रहने की स्थिति", [
              opt("resident", "Staying at the house currently", "अभी घर पर रहते हैं"),
              opt("migrated_for_work", "Migrated temporarily for work", "काम के लिए बाहर गए हैं"),
            ]),
          ],
          { itemLabel: L("Member", "सदस्य") }
        ),
      ],
    },
  ],
};
