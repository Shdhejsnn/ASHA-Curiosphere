// Generates the synthetic demo village as a SQL migration.
// All people are made up. Dates are written relative to current_date, so the
// village stays "fresh" (newborns stay newborns) whenever the migration runs.
//
// Usage: node scripts/generate-demo-seed.mjs
import { writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const OUT = new URL("../supabase/migrations/20261130000002_demo_village_seed.sql", import.meta.url);

// Deterministic UUIDs so re-running produces the same file.
const uuid = (key) => {
  const h = createHash("sha1").update(`asha-awaaz:${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const q = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);
// Age in days/years -> SQL date expression relative to today.
const daysAgo = (d) => `(current_date - ${d})`;
const yearsAgo = (y, extraDays = 0) => `((current_date - interval '${y} years')::date - ${extraDays})`;

const village = {
  id: uuid("village:rampur"),
  name: "Rampur",
  hamlet: "Purab Tola",
  sub_centre: "Rampur Sub-centre",
  phc: "PHC Biswan",
  block: "Biswan",
  district: "Sitapur",
  state: "Uttar Pradesh",
};

const users = [
  { key: "mo", role: "mo", name: "Dr. Rakesh Verma", phone: "9000000003", pin: "3333", supervisor: null },
  { key: "anm", role: "anm", name: "Kavita Sharma", phone: "9000000002", pin: "2222", supervisor: "mo" },
  { key: "facilitator", role: "facilitator", name: "Meera Yadav", phone: "9000000004", pin: "4444", supervisor: "anm" },
  { key: "asha", role: "asha", name: "Sunita Devi", phone: "9000000001", pin: "1111", supervisor: "anm" },
];

// Each household: head plus members. `age` is in years unless `days` is given.
// Special flags mark the people the demo needs: pregnancies, newborns, young
// children, adults 30+ for CBAC, a TB suspect, and so on.
const H = [
  ["Ramesh Yadav", "pucca_brick", [
    ["Ramesh Yadav", "M", 45, "head", "married"],
    ["Sunita Yadav", "F", 28, "wife", "married", { pregnant_weeks: 30 }],
    ["Kamla Devi", "F", 62, "mother", "widowed"],
    ["Raju Yadav", "M", 4, "son", "unmarried"],
    ["Pinki Yadav", "F", null, "daughter", "unmarried", { days: 270 }],
  ]],
  ["Mohan Lal", "kuccha", [
    ["Mohan Lal", "M", 50, "head", "married"],
    ["Shanti Devi", "F", 47, "wife", "married"],
    ["Ajay Kumar", "M", 24, "son", "married"],
    ["Rekha Devi", "F", 22, "daughter_in_law", "married", { delivered_days: 7 }],
    ["Baby of Rekha", "M", null, "grandson", "unmarried", { days: 7 }],
  ]],
  ["Shyam Singh", "pucca_brick", [
    ["Shyam Singh", "M", 38, "head", "married"],
    ["Meena Singh", "F", 24, "wife", "married"],
    ["Anu Singh", "F", 2, "daughter", "unmarried"],
  ]],
  ["Ram Prakash", "pucca_stone", [
    ["Ram Prakash", "M", 58, "head", "married"],
    ["Savitri Devi", "F", 55, "wife", "married"],
    ["Deepak Prakash", "M", 30, "son", "married"],
    ["Pooja Devi", "F", 26, "daughter_in_law", "married", { pregnant_weeks: 12 }],
  ]],
  ["Gulab Chand", "kuccha", [
    ["Gulab Chand", "M", 66, "head", "married"],
    ["Ramdulari", "F", 63, "wife", "married"],
  ]],
  ["Suresh Kumar", "pucca_brick", [
    ["Suresh Kumar", "M", 33, "head", "married"],
    ["Geeta Devi", "F", 30, "wife", "married", { delivered_days: 3, facility: true }],
    ["Baby of Geeta", "F", null, "daughter", "unmarried", { days: 3 }],
    ["Rohit Kumar", "M", 6, "son", "unmarried"],
  ]],
  ["Haridas", "kuccha", [
    ["Haridas", "M", 52, "head", "married", { tb_suspect: true }],
    ["Phoolmati", "F", 49, "wife", "married"],
    ["Vikas", "M", 19, "son", "unmarried"],
    ["Neha", "F", 16, "daughter", "unmarried"],
  ]],
  ["Dinesh Pal", "pucca_brick", [
    ["Dinesh Pal", "M", 41, "head", "married"],
    ["Asha Pal", "F", 36, "wife", "married"],
    ["Kiran Pal", "F", 14, "daughter", "unmarried"],
    ["Golu Pal", "M", null, "son", "unmarried", { days: 120 }],
  ]],
  ["Babu Ram", "kuccha", [
    ["Babu Ram", "M", 71, "head", "widowed"],
    ["Santosh", "M", 40, "son", "married"],
    ["Usha Devi", "F", 37, "daughter_in_law", "married", { pregnant_weeks: 34, high_risk_bp: true }],
    ["Sonu", "M", 11, "grandson", "unmarried"],
  ]],
  ["Akhilesh Mishra", "pucca_stone", [
    ["Akhilesh Mishra", "M", 44, "head", "married"],
    ["Nirmala Mishra", "F", 42, "wife", "married"],
    ["Shivam Mishra", "M", 17, "son", "unmarried"],
  ]],
  ["Rafiq Khan", "pucca_brick", [
    ["Rafiq Khan", "M", 35, "head", "married"],
    ["Shabana", "F", 31, "wife", "married"],
    ["Ayaan", "M", 1, "son", "unmarried", { days: 450 }],
    ["Zoya", "F", 5, "daughter", "unmarried"],
  ]],
  ["Lalji Gupta", "pucca_brick", [
    ["Lalji Gupta", "M", 60, "head", "married"],
    ["Kusum Gupta", "F", 57, "wife", "married"],
    ["Manoj Gupta", "M", 34, "son", "married"],
    ["Priya Gupta", "F", 29, "daughter_in_law", "married"],
    ["Aarav Gupta", "M", null, "grandson", "unmarried", { days: 180 }],
  ]],
  ["Chhotelal", "kuccha", [
    ["Chhotelal", "M", 48, "head", "married"],
    ["Rampyari", "F", 46, "wife", "married"],
    ["Munna", "M", 21, "son", "unmarried", { migrated: true }],
  ]],
  ["Vinod Tiwari", "pucca_stone", [
    ["Vinod Tiwari", "M", 39, "head", "married"],
    ["Anita Tiwari", "F", 35, "wife", "married"],
    ["Ishaan Tiwari", "M", 8, "son", "unmarried"],
    ["Riya Tiwari", "F", 3, "daughter", "unmarried"],
  ]],
  ["Jagdish Prasad", "kuccha", [
    ["Jagdish Prasad", "M", 55, "head", "married"],
    ["Sarla Devi", "F", 52, "wife", "married"],
    ["Pappu", "M", 27, "son", "married"],
    ["Sapna", "F", 20, "daughter_in_law", "married"],
  ]],
  ["Om Prakash", "pucca_brick", [
    ["Om Prakash", "M", 31, "head", "married"],
    ["Rani", "F", 23, "wife", "married", { pregnant_weeks: 20 }],
  ]],
  ["Hari Shankar", "kuccha", [
    ["Hari Shankar", "M", 68, "head", "married"],
    ["Bitto Devi", "F", 64, "wife", "married"],
    ["Ravi Shankar", "M", 36, "son", "married"],
    ["Manju", "F", 33, "daughter_in_law", "married"],
    ["Golu", "M", 7, "grandson", "unmarried"],
  ]],
  ["Sanjay Verma", "pucca_brick", [
    ["Sanjay Verma", "M", 42, "head", "married"],
    ["Rekha Verma", "F", 39, "wife", "married"],
    ["Aditi Verma", "F", 18, "daughter", "unmarried"],
  ]],
  ["Ramkishore", "kuccha", [
    ["Ramkishore", "M", 46, "head", "married"],
    ["Lakshmi", "F", 43, "wife", "married"],
    ["Sunny", "M", 13, "son", "unmarried"],
    ["Guddi", "F", 10, "daughter", "unmarried"],
  ]],
  ["Pradeep Kumar", "pucca_brick", [
    ["Pradeep Kumar", "M", 29, "head", "married"],
    ["Sushma", "F", 25, "wife", "married"],
    ["Baby Khushi", "F", null, "daughter", "unmarried", { days: 95 }],
  ]],
];

const toilets = ["flush_running_water", "pit_without_water", "flush_without_water", "pit_running_water"];
const waters = ["hand_pump_in_house", "hand_pump_outside", "tap", "well"];
const fuels = ["lpg", "firewood", "cow_dung_cake", "lpg", "crop_residue"];
const landmarks = [
  "Hanuman mandir ke peeche", "Pradhan ji ke ghar ke saamne", "School ke paas", "Neeli gate wala ghar",
  "Talab ke kinare", "Chakki ke bagal mein", "Panchayat bhawan ke peeche", "Bargad ke ped ke paas",
];

const lines = [];
lines.push("-- GENERATED by scripts/generate-demo-seed.mjs. Do not edit by hand.");
lines.push("-- Synthetic demo village. Every person here is made up.");
lines.push("");
lines.push(
  `insert into public.villages (id, name, hamlet, sub_centre, phc, block, district, state) values (${[
    village.id, village.name, village.hamlet, village.sub_centre, village.phc, village.block, village.district, village.state,
  ].map(q).join(", ")});`
);
lines.push("");
for (const u of users) {
  lines.push(
    `insert into public.app_users (id, role, name, phone, language, village_id, supervisor_id, demo_pin) values (${[
      uuid(`user:${u.key}`), u.role, u.name, u.phone, "hi", village.id, u.supervisor ? uuid(`user:${u.supervisor}`) : null, u.pin,
    ].map(q).join(", ")});`
  );
}
lines.push("");

let memberCount = 0;
H.forEach(([head, houseType, members], i) => {
  const hid = uuid(`household:${i + 1}`);
  lines.push(
    `insert into public.households (id, village_id, asha_id, household_no, head_name, house_type, toilet, drinking_water, electricity, motor_vehicle, cooking_fuel, phone, landmark, last_survey_date) values (${[
      q(hid), q(village.id), q(uuid("user:asha")), i + 1, q(head), q(houseType),
      q(toilets[i % toilets.length]), q(waters[i % waters.length]), q("supply"),
      q(i % 3 === 0 ? "motorbike" : null), q(fuels[i % fuels.length]),
      q(`98${String(10000000 + i * 7919).slice(0, 8)}`), q(landmarks[i % landmarks.length]), daysAgo(40 + i),
    ].join(", ")});`
  );
  members.forEach(([name, sex, age, relation, marital, flags = {}], j) => {
    memberCount++;
    const dob = flags.days !== undefined ? daysAgo(flags.days) : yearsAgo(age, (i * 37 + j * 53) % 300);
    const pregnant = flags.pregnant_weeks !== undefined;
    const lmp = pregnant ? daysAgo(flags.pregnant_weeks * 7) : "null";
    const status = flags.migrated ? "migrated_for_work" : "resident";
    lines.push(
      `insert into public.members (id, household_id, name, sex, date_of_birth, relation_to_head, marital_status, residence_status, is_pregnant, lmp_date) values (${[
        q(uuid(`member:${i + 1}:${j + 1}`)), q(hid), q(name), q(sex), dob, q(relation), q(marital), q(status),
        pregnant ? "true" : "false", lmp,
      ].join(", ")});`
    );
  });
  lines.push("");
});

// Keep age_years in step with date_of_birth for convenience.
lines.push(
  "update public.members set age_years = extract(year from age(current_date, date_of_birth))::int where date_of_birth is not null;"
);
lines.push("");

writeFileSync(OUT, lines.join("\n"));
console.log(`Wrote ${OUT.pathname}: 1 village, ${users.length} users, ${H.length} households, ${memberCount} members`);
