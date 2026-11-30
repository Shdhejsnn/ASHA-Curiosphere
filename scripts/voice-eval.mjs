// Voice-filling evaluation: speaks test visits (Gemini TTS through the app's
// /api/tts), sends the audio through /api/voice-fill exactly as the phone does,
// and checks every expected field.
//
// Usage (app running on BASE, default http://localhost:3000):
//   node scripts/voice-eval.mjs                 synthetic cases below
//   node scripts/voice-eval.mjs --only anc-bp   one case
//
// Real recordings: put them in test-audio/ and list them in
// test-audio/cases.json as [{ "id", "file", "form", "visit", "member", "expect" }].
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const AUDIO_DIR = new URL("../test-audio/synthetic/", import.meta.url).pathname;
const TODAY = new Date();
const today = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, "0")}-${String(TODAY.getDate()).padStart(2, "0")}`;

const pregnant = { id: "eval", name: "Sunita Yadav", sex: "F", date_of_birth: "1998-05-01", age_years: 28, is_pregnant: true, lmp_date: "2026-04-27", residence_status: "resident" };
const baby = { id: "eval", name: "Baby of Rekha", sex: "M", date_of_birth: "2026-11-23", age_years: 0, is_pregnant: false, lmp_date: null, residence_status: "resident" };
const man = { id: "eval", name: "Ramesh Yadav", sex: "M", date_of_birth: "1971-06-10", age_years: 55, is_pregnant: false, lmp_date: null, residence_status: "resident" };

// expect: exact values, or { includes: [...] } for multi-select fields.
const SYNTHETIC = [
  {
    // The stage demo: a red alert (BP 160/110 with headache and blurred vision).
    id: "demo-red",
    form: "F6", visit: "anc-2", member: pregnant,
    say: "सुनीता का बीपी एक सौ साठ बाई एक सौ दस है। एचबी साढ़े आठ है। दो दिन से तेज़ सिर दर्द है और धुंधला दिख रहा है। पैरों में सूजन है। आयरन की तीस गोलियाँ दीं। बच्चे की हलचल ठीक है।",
    expect: { bp_systolic: 160, bp_diastolic: 110, hb: 8.5, ifa_tablets: 30, fetal_movements: "normal", high_risk_signs: { includes: ["high_bp"] } },
  },
  {
    id: "anc-bp",
    form: "F6", visit: "anc-2", member: pregnant,
    say: "Sunita ka BP ek sau pachaas by sau hai. Hb saadhe nau hai. Pairon mein soojan hai, kal se sar dard bhi hai. Iron ki tees goliyan di. Bachche ki halchal theek hai.",
    expect: { bp_systolic: 150, bp_diastolic: 100, hb: 9.5, ifa_tablets: 30, fetal_movements: "normal", high_risk_signs: { includes: ["high_bp"] } },
  },
  {
    id: "anc-correction",
    form: "F6", visit: "anc-3", member: pregnant,
    say: "BP ek sau chaalees by nabbe, nahi nahi, galat bola, ek sau pachaas by nabbe hai. Wazan baasath kilo.",
    expect: { bp_systolic: 150, bp_diastolic: 90, weight_kg: 62 },
  },
  {
    id: "hbnc-day7",
    form: "F3", visit: "day-7", member: baby,
    say: "Bachcha theek hai, zinda hai. Wazan do kilo chaar sau gram. Doodh theek se nahi pee raha, saans bahut tez chal rahi hai. Peelapan nahi hai. Maa din mein teen baar khana kha rahi hai.",
    expect: { v_baby_alive: "yes", weight_kg: 2.4, sepsis_feeding_less: "yes", sepsis_fast_breathing: "yes", jaundice: "no", meals_24h: 3 },
  },
  {
    id: "cbac-risk",
    form: "F2", member: man,
    say: "Ramesh ji pachpan saal ke hain. Roz bidi peete hain. Sharab roz nahi peete. Kamar ka naap ek sau do centimeter. Kasrat nahi karte. Pita ji ko sugar thi. Do hafte se zyada se khaansi hai.",
    expect: { age: 55, tobacco: "daily", alcohol_daily: "no", waist_cm: 102, activity_150: "no", family_history: "yes", b1_cough_2w: "yes" },
  },
  {
    id: "cbac-negatives",
    form: "F2", member: man,
    say: "Khaansi nahi hai, saans nahi phoolti, mooh mein koi chhaala nahi hai. Tambaku kabhi nahi khaya.",
    expect: { b1_cough_2w: "no", b1_breathless: "no", b1_mouth_ulcer: "no", tobacco: "never" },
  },
  {
    id: "malaria-pf",
    form: "F11", member: man,
    say: "Teen din se bukhar hai. Aaj RDT kiya, falciparum positive aaya. Aaj se dawai shuru kar di.",
    expect: { fever_days: 3, rdt_result: "pf", test_date: today, treatment_start_date: today },
  },
  {
    id: "meeting-vhnd",
    form: "F14", member: null,
    say: "Aaj gaon mein VHND tha. Chaalees log aaye. Pandrah bachchon ka wazan liya.",
    expect: { meeting_type: "vhnd", attendance: 40, children_weighed: 15 },
  },
  {
    id: "delivery-twins",
    form: "F7", member: pregnant,
    say: "Kal raat district hospital mein normal delivery hui. Do bachche hue, judwa, ek ladka ek ladki, dono zinda. Ladke ka wazan do kilo do sau gram, ladki ka do kilo.",
    expect: { place: "dh", type: "normal", live_births: 2 },
  },
  {
    id: "meeting-marathi",
    form: "F14", member: null,
    say: "आज गावात ग्राम आरोग्य पोषण दिवस होता. चाळीस लोक आले होते आणि वीस मुलांचे वजन घेतले.",
    expect: { meeting_type: "vhnd", attendance: 40, children_weighed: 20 },
  },
];

function loadReal() {
  const file = new URL("../test-audio/cases.json", import.meta.url).pathname;
  if (!existsSync(file)) return [];
  return JSON.parse(readFileSync(file, "utf8")).map((c) => ({ ...c, real: true }));
}

async function synthesize(c) {
  mkdirSync(AUDIO_DIR, { recursive: true });
  const path = `${AUDIO_DIR}${c.id}.wav`;
  if (existsSync(path)) return { path, bytes: readFileSync(path) };
  const res = await fetch(`${BASE}/api/tts`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: c.say }) });
  if (!res.ok) throw new Error(`TTS failed: ${res.status} ${await res.text()}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  writeFileSync(path, bytes);
  return { path, bytes };
}

function matches(expected, actual) {
  if (expected && typeof expected === "object" && "includes" in expected)
    return Array.isArray(actual) && expected.includes.every((x) => actual.includes(x));
  if (typeof expected === "number") return typeof actual === "number" && Math.abs(actual - expected) < 1e-6;
  return actual === expected;
}

const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
const cases = [...SYNTHETIC, ...loadReal()].filter((c) => !only || c.id === only);
let fieldsOk = 0;
let fieldsTotal = 0;
let casesPerfect = 0;
const times = [];

for (const c of cases) {
  const audio = c.real
    ? { bytes: readFileSync(new URL(`../test-audio/${c.file}`, import.meta.url).pathname) }
    : await synthesize(c);
  const body = new FormData();
  const type = c.file?.endsWith(".mp3") ? "audio/mpeg" : c.file?.endsWith(".ogg") ? "audio/ogg" : c.file?.match(/\.(m4a|aac)$/) ? "audio/aac" : "audio/wav";
  body.append("audio", new Blob([audio.bytes], { type }), c.file ?? `${c.id}.wav`);
  body.append("form", c.form);
  if (c.visit) body.append("visit", c.visit);
  if (c.member) body.append("member", JSON.stringify(c.member));
  body.append("values", "{}");
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/voice-fill`, { method: "POST", body });
  const json = await res.json();
  const ms = Date.now() - t0;
  times.push(ms);
  console.log(`\n=== ${c.id} (${c.form}${c.visit ? ` ${c.visit}` : ""}) ${ms} ms (stt ${json.sttMs ?? "-"} ms ${json.sttModel ?? "-"}, extract ${json.extractMs ?? "-"} ms ${json.extractModel ?? "-"})`);
  if (!res.ok) {
    console.log(`  ERROR ${res.status}: ${json.error} ${json.detail ?? ""}`);
    fieldsTotal += Object.keys(c.expect).length;
    continue;
  }
  console.log(`  heard: ${json.transcript}`);
  let perfect = true;
  for (const [id, exp] of Object.entries(c.expect)) {
    fieldsTotal++;
    const got = json.values[id];
    const ok = matches(exp, got);
    if (ok) fieldsOk++;
    else perfect = false;
    const unsure = json.lowConfidence.includes(id) ? " (marked unsure)" : "";
    console.log(`  ${ok ? "ok  " : "MISS"} ${id}: expected ${JSON.stringify(exp)}, got ${JSON.stringify(got)}${unsure}`);
  }
  const extra = Object.keys(json.values).filter((id) => !(id in c.expect));
  if (extra.length) console.log(`  also filled: ${extra.map((id) => `${id}=${JSON.stringify(json.values[id])}${json.lowConfidence.includes(id) ? "?" : ""}`).join(", ")}`);
  if (json.rejected?.length) console.log(`  rejected: ${JSON.stringify(json.rejected)}`);
  if (perfect) casesPerfect++;
}

const median = times.sort((a, b) => a - b)[Math.floor(times.length / 2)];
console.log(`\nSUMMARY: ${fieldsOk}/${fieldsTotal} expected fields correct; ${casesPerfect}/${cases.length} cases fully correct; median ${median} ms per recording.`);
