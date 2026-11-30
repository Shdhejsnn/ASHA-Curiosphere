// Spoken Hindi numbers -> values, for offline voice filling. Hindi has a
// separate word for every number 1-100, so they are listed in full.

const WORDS_1_TO_100 = [
  "एक", "दो", "तीन", "चार", "पांच", "छह", "सात", "आठ", "नौ", "दस",
  "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस", "बीस",
  "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस", "उनतीस", "तीस",
  "इकतीस", "बत्तीस", "तैंतीस", "चौंतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस", "चालीस",
  "इकतालीस", "बयालीस", "तैंतालीस", "चवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास", "पचास",
  "इक्यावन", "बावन", "तिरपन", "चौवन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन", "उनसठ", "साठ",
  "इकसठ", "बासठ", "तिरसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ", "अड़सठ", "उनहत्तर", "सत्तर",
  "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उनासी", "अस्सी",
  "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी", "नब्बे",
  "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे", "सौ",
];

// Spelling variants the speech model and people produce.
const VARIANTS: Record<string, number> = {
  शून्य: 0, जीरो: 0, ज़ीरो: 0,
  पाँच: 5, छः: 6, छै: 6, छे: 6, छ: 6, पन्द्रह: 15, सतरह: 17, उन्तीस: 29, इकत्तीस: 31,
  तेंतीस: 33, चौतीस: 34, पेंतीस: 35, सेंतीस: 37, अडतीस: 38, उन्तालीस: 39, चालिस: 40, बियालीस: 42, चौवालीस: 44,
  पेंतालीस: 45, छयालीस: 46, अडतालीस: 48, उन्चास: 49, इक्यावान: 51, तिरेपन: 53, चव्वन: 54, सत्तवन: 57, अठावन: 58,
  इकसट: 61, चौसठ: 64, पेंसठ: 65, छियासट: 66, सडसठ: 67, अडसठ: 68, उन्हत्तर: 69, इकहत्तर: 71, बहत्‍तर: 72,
  उन्यासी: 79, नवासि: 89, निन्नानवे: 99, निन्नानबे: 99, नब्बें: 90,
};

export const FRACTION_WORDS = { साढ़े: 0.5, साढे: 0.5, सवा: 0.25, पौने: -0.25 } as Record<string, number>;
const STANDALONE_FRACTIONS: Record<string, number> = { डेढ़: 1.5, डेढ: 1.5, ढाई: 2.5, अढ़ाई: 2.5 };
const POINT_WORDS = new Set(["दशमलव", "पॉइंट", "पॉईंट", "पोइंट", "प्वाइंट", "point"]);

/** Normalise Devanagari spelling: nukta dropped, chandrabindu as anusvara, Devanagari digits to ASCII. */
export function normaliseHindi(s: string): string {
  return s
    .normalize("NFC")
    .replace(/़/g, "") // nukta
    .replace(/ँ/g, "ं") // chandrabindu -> anusvara
    .replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)))
    .toLowerCase();
}

const WORD_VALUE = new Map<string, number>();
WORDS_1_TO_100.forEach((w, i) => WORD_VALUE.set(normaliseHindi(w), i + 1));
for (const [w, v] of Object.entries(VARIANTS)) WORD_VALUE.set(normaliseHindi(w), v);
const FRACTION = new Map(Object.entries(FRACTION_WORDS).map(([w, v]) => [normaliseHindi(w), v]));
const STANDALONE = new Map(Object.entries(STANDALONE_FRACTIONS).map(([w, v]) => [normaliseHindi(w), v]));
const HUNDRED = normaliseHindi("सौ");
const THOUSAND = new Set(["हजार", "हज़ार"].map(normaliseHindi));
const POINT = new Set([...POINT_WORDS].map(normaliseHindi));

export function tokenise(text: string): string[] {
  return normaliseHindi(text)
    .replace(/(\d)\s*\/\s*(\d)/g, "$1 / $2")
    .split(/[\s,।.!?;:"“”'()]+/)
    .filter(Boolean);
}

/** Value of one token that is a number on its own (word or digits). */
function simpleValue(tok: string): number | null {
  if (/^\d+(\.\d+)?$/.test(tok)) return Number(tok);
  return WORD_VALUE.get(tok) ?? STANDALONE.get(tok) ?? null;
}

export interface NumberMatch {
  value: number;
  start: number;
  /** index after the last token used */
  end: number;
}

/**
 * Reads a number starting at token i: "एक सौ पचास" 150, "साढ़े नौ" 9.5,
 * "नौ पॉइंट पांच" 9.5, "दो हज़ार" 2000, "150", "डेढ़" 1.5.
 */
export function readNumber(tokens: string[], i: number): NumberMatch | null {
  let j = i;
  let fraction = 0;
  const f = FRACTION.get(tokens[j]);
  if (f !== undefined) {
    fraction = f;
    j++;
  }
  let first = simpleValue(tokens[j] ?? "");
  if (first === null) {
    // "सौ" alone means a hundred
    if (tokens[j] === HUNDRED && fraction === 0) return { value: 100, start: i, end: j + 1 };
    return null;
  }
  j++;
  let total = 0;
  if (tokens[j] && THOUSAND.has(tokens[j])) {
    total += first * 1000;
    j++;
    const next = simpleValue(tokens[j] ?? "");
    if (next !== null && tokens[j + 1] === HUNDRED) {
      total += next * 100;
      j += 2;
    }
    const rest = simpleValue(tokens[j] ?? "");
    if (rest !== null && rest < 100) {
      total += rest;
      j++;
    }
    first = 0;
  } else if (tokens[j] === HUNDRED) {
    total += first * 100;
    j++;
    const rest = simpleValue(tokens[j] ?? "");
    if (rest !== null && rest < 100) {
      total += rest;
      j++;
    }
    first = 0;
  }
  total += first;
  if (fraction) total = total + fraction;
  // decimals: "नौ पॉइंट पांच"
  if (tokens[j] && POINT.has(tokens[j])) {
    const digits: string[] = [];
    let k = j + 1;
    for (; k < tokens.length; k++) {
      const d = simpleValue(tokens[k]);
      if (d === null || d > 9 || !Number.isInteger(d)) break;
      digits.push(String(d));
    }
    if (digits.length) {
      total = Number(`${Math.trunc(total)}.${digits.join("")}`);
      j = k;
    }
  }
  return { value: Math.round(total * 1000) / 1000, start: i, end: j };
}

/** Every number in a token list, left to right, without overlaps. */
export function allNumbers(tokens: string[]): NumberMatch[] {
  const out: NumberMatch[] = [];
  for (let i = 0; i < tokens.length; ) {
    const m = readNumber(tokens, i);
    if (m) {
      out.push(m);
      i = m.end;
    } else i++;
  }
  return out;
}
