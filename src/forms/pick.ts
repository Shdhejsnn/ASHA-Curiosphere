// Open a form by saying it: "सात दिन वाला विज़िट" -> F3 day-7, "दूसरी एएनसी" -> F6 anc-2.
// Works on any transcript (online Gemini or the on-phone Hindi model), with fixed rules.
import type { FormDef } from "./types";
import { allNumbers, normaliseHindi, tokenise } from "@/offline/hindi-numbers";

const KEYWORDS: Record<string, string[]> = {
  F1: ["परिवार", "फ़ोल्डर", "फोल्डर", "सर्वे", "घर", "family", "household", "survey"],
  F2: ["सीबैक", "सीबैक", "सी बैक", "cbac", "एनसीडी", "ncd", "शुगर", "स्क्रीनिंग", "screening"],
  F3: ["नवजात", "एचबीएनसी", "hbnc", "newborn", "दिन", "day"],
  F4: ["एचबीवाईसी", "hbyc", "छोटे बच्चे", "young child"],
  F5: ["पंजीकरण", "रजिस्ट्रेशन", "registration", "गर्भावस्था", "pregnancy"],
  F6: ["एएनसी", "anc", "जाँच", "जांच", "चेकअप", "checkup", "प्रसव पूर्व"],
  F7: ["प्रसव", "डिलीवरी", "delivery", "जन्म", "birth"],
  F8: ["टीका", "टीकाकरण", "वैक्सीन", "immunisation", "immunization", "vaccine", "एमसीपी"],
  F9: ["परिवार नियोजन", "नियोजन", "दंपति", "couple", "family planning", "कॉपर टी", "गोली"],
  F10: ["आहार", "दस्त", "निमोनिया", "feeding", "diarrhoea", "बीमारी"],
  F11: ["बुखार", "मलेरिया", "fever", "malaria", "आरडीटी", "rdt"],
  F12: ["टीबी", "tb", "क्षय", "डॉट्स", "dots"],
  F13: ["मृत्यु", "मौत", "death", "गुज़र", "गुजर"],
  F14: ["बैठक", "मीटिंग", "meeting", "वीएचएसएनसी", "vhsnc"],
};

// Ordinals said instead of numbers: "दूसरी एएनसी".
const ORDINALS: Record<string, number> = { पहली: 1, पहला: 1, पहले: 1, दूसरी: 2, दूसरा: 2, दूसरे: 2, तीसरी: 3, तीसरा: 3, चौथी: 4, चौथा: 4, पांचवी: 5, पाँचवी: 5, पांचवीं: 5, पाँचवीं: 5, first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };

export interface FormPick {
  code: string;
  visit?: string;
  score: number;
}

/** The best form (and visit, when a number was said) among `forms`, or null. */
export function pickForm(text: string, forms: FormDef[]): FormPick | null {
  const norm = normaliseHindi(text.toLowerCase());
  const tokens = tokenise(norm);
  const numbers = allNumbers(tokens).map((n) => n.value);
  for (const t of tokens) if (ORDINALS[t]) numbers.push(ORDINALS[t]);

  let best: FormPick | null = null;
  for (const form of forms) {
    const words = [...(KEYWORDS[form.code] ?? []), ...form.title.hi.split(/[\s(),:-]+/), form.code.toLowerCase()]
      .map((w) => normaliseHindi(w.toLowerCase()))
      .filter((w) => w.length >= 2);
    let score = 0;
    for (const w of new Set(words)) if (norm.includes(w)) score += w.length >= 4 ? 2 : 1;
    if (form.title.en.toLowerCase().split(/\s+/).some((w) => w.length > 3 && norm.includes(w))) score += 1;

    // A visit whose number was said ("day 7", "ANC 2", "9 months").
    let visit: string | undefined;
    if (form.visits && numbers.length) {
      const hit = form.visits.find((v) => numbers.some((n) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(v.value)));
      if (hit) {
        visit = hit.value;
        score += 1;
      }
    }
    if (score > 0 && (!best || score > best.score)) best = { code: form.code, visit, score };
  }
  return best;
}
