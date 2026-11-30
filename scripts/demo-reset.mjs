// Puts the demo village back to its starting state before a rehearsal or the stage demo.
//
//   node --env-file=.env scripts/demo-reset.mjs          shows what would change (nothing is deleted)
//   node --env-file=.env scripts/demo-reset.mjs --yes    does it
//
// What it does, for the demo village only:
//   - deletes every form submission, alert and incentive line
//   - deletes households and people added through forms (anything not in the seed file)
//   - restores pregnancy, LMP, residence and survey dates of the seeded people to the seed values
// It never touches users, the village, or anything outside the demo village.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const YES = process.argv.includes("--yes");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  console.error("Missing Supabase settings. Run with: node --env-file=.env scripts/demo-reset.mjs");
  process.exit(1);
}
const sb = createClient(url, key);

const seed = readFileSync(new URL("../supabase/migrations/20261130000002_demo_village_seed.sql", import.meta.url), "utf8");
const villageId = seed.match(/insert into public\.villages \(.*?\) values \('([0-9a-f-]{36})'/)[1];
const isoDaysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const dateExpr = (s) => (s === "null" ? null : isoDaysAgo(Number(s.match(/current_date - (\d+)/)[1])));

// Seeded households: id and last survey date.
const households = [...seed.matchAll(/insert into public\.households .*? values \('([0-9a-f-]{36})'.*, (\(current_date - \d+\)|null)\);/g)].map((m) => ({ id: m[1], last_survey_date: dateExpr(m[2]) }));
// Seeded people: id, marital status, residence, pregnancy, LMP.
const members = [...seed.matchAll(/insert into public\.members .*? values \('([0-9a-f-]{36})', .*, '(\w+)', '(\w+)', (true|false), (\(current_date - \d+\)|null)\);/g)].map((m) => ({
  id: m[1],
  marital_status: m[2],
  residence_status: m[3],
  is_pregnant: m[4] === "true",
  lmp_date: dateExpr(m[5]),
}));
console.log(`Seed file: village ${villageId}, ${households.length} households, ${members.length} people.`);

const seedHh = new Set(households.map((h) => h.id));
const seedMembers = new Set(members.map((m) => m.id));

const { data: liveHh, error: e1 } = await sb.from("households").select("id, household_no, head_name").eq("village_id", villageId);
if (e1) throw e1;
const hhIds = liveHh.map((h) => h.id);
const { data: liveMembers, error: e2 } = await sb.from("members").select("id, name, household_id").in("household_id", hhIds);
if (e2) throw e2;
const must = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};
const ashaIds = must(await sb.from("app_users").select("id").eq("village_id", villageId), "users").map((u) => u.id);
const subs = must(await sb.from("form_submissions").select("id").in("asha_id", ashaIds), "submissions");
const alerts = must(await sb.from("alerts").select("id").in("asha_id", ashaIds), "alerts");
const lines = must(await sb.from("incentive_entries").select("id").in("asha_id", ashaIds), "incentives");

const extraMembers = liveMembers.filter((m) => !seedMembers.has(m.id));
const extraHh = liveHh.filter((h) => !seedHh.has(h.id));
console.log(`To delete: ${subs?.length ?? 0} submissions, ${alerts?.length ?? 0} alerts, ${lines?.length ?? 0} incentive lines, ${extraMembers.length} added people, ${extraHh.length} added households.`);
for (const m of extraMembers) console.log(`  person: ${m.name}`);
for (const h of extraHh) console.log(`  household: ${h.household_no}. ${h.head_name}`);
console.log(`To restore: ${members.length} people and ${households.length} households to seed values.`);

if (!YES) {
  console.log("\nNothing changed. Add --yes to reset.");
  process.exit(0);
}

const del = async (table, ids) => {
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await sb.from(table).delete().in("id", ids.slice(i, i + 100));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
};
await del("incentive_entries", (lines ?? []).map((r) => r.id));
await del("alerts", (alerts ?? []).map((r) => r.id));
await del("form_submissions", (subs ?? []).map((r) => r.id));
await del("members", extraMembers.map((m) => m.id));
await del("households", extraHh.map((h) => h.id));
for (const m of members) {
  const { id, ...patch } = m;
  const { error } = await sb.from("members").update(patch).eq("id", id);
  if (error) throw new Error(`member ${id}: ${error.message}`);
}
for (const h of households) {
  const { error } = await sb.from("households").update({ last_survey_date: h.last_survey_date }).eq("id", h.id);
  if (error) throw new Error(`household ${h.id}: ${error.message}`);
}
console.log("\nDemo village reset. On each phone/laptop: log out and in again so the copy on the device refreshes.");
