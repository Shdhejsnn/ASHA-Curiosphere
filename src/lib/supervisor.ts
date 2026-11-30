"use client";

import { supabase } from "./supabase";
import type { AlertRow, IncentiveRow, SubmissionRow } from "./data";
import type { AppUser, Role } from "./types";

// Data and actions for the supervisor screens (ANM, ASHA Facilitator, CHO, MO).

/** A red alert nobody has acknowledged for this long goes to the Medical Officer. */
export const ESCALATE_AFTER_MIN = 30;

export function isEscalated(a: Pick<AlertRow, "level" | "status" | "created_at">, now = Date.now()): boolean {
  if (a.level !== "red") return false;
  if (a.status === "escalated") return true;
  return a.status === "open" && now - new Date(a.created_at).getTime() > ESCALATE_AFTER_MIN * 60_000;
}

/** Which tabs each role sees, in order. */
export const ROLE_TABS: Record<Exclude<Role, "asha">, ("alerts" | "review" | "highrisk" | "claims" | "export")[]> = {
  anm: ["alerts", "review", "highrisk", "claims", "export"],
  facilitator: ["review", "claims", "alerts"],
  cho: ["alerts", "review", "highrisk"],
  mo: ["alerts", "highrisk", "export"],
};

/** Forms each role reviews (null = all). CHOs look after NCD, TB and malaria. */
export const ROLE_FORMS: Record<Exclude<Role, "asha">, string[] | null> = {
  anm: null,
  facilitator: null,
  cho: ["F2", "F11", "F12"],
  mo: null,
};

/** Alerts a role should act on. */
export function alertsForRole<T extends AlertRow & { form_code?: string | null }>(role: Exclude<Role, "asha">, alerts: T[], now = Date.now()): T[] {
  if (role === "mo") return alerts.filter((a) => a.level === "red" || isEscalated(a, now) || a.form_code === "F13");
  if (role === "cho") return alerts.filter((a) => ["F2", "F11", "F12"].includes(a.form_code ?? ""));
  return alerts;
}

export interface Person {
  id: string;
  name: string;
  household_id: string;
  sex: "F" | "M" | "O" | null;
  date_of_birth: string | null;
  age_years: number | null;
  is_pregnant: boolean;
  lmp_date: string | null;
  residence_status: string;
}

export interface SupervisorData {
  ashas: AppUser[];
  submissions: (SubmissionRow & { asha_id: string; household_id: string | null; field_meta: Record<string, unknown>; transcript: string | null; review_note?: string | null })[];
  alerts: (AlertRow & { form_code?: string | null; outcome?: string | null })[];
  incentives: (IncentiveRow & { asha_id: string; submission_id: string | null; review_note?: string | null; member_id?: string | null })[];
  people: Map<string, Person>;
}

export async function loadSupervisorData(user: AppUser): Promise<SupervisorData> {
  const { data: ashas, error: e1 } = await supabase
    .from("app_users")
    .select("id, role, name, phone, language, village_id, supervisor_id")
    .eq("role", "asha")
    .eq("village_id", user.village_id ?? "");
  if (e1) throw new Error(e1.message);
  const ids = (ashas ?? []).map((a) => a.id);
  if (!ids.length) return { ashas: [], submissions: [], alerts: [], incentives: [], people: new Map() };

  const [subs, alerts, incentives, members] = await Promise.all([
    supabase.from("form_submissions").select("*").in("asha_id", ids).order("submitted_at", { ascending: false }).limit(2000),
    supabase.from("alerts").select("*").in("asha_id", ids).order("created_at", { ascending: false }).limit(1000),
    supabase.from("incentive_entries").select("*").in("asha_id", ids).order("created_at", { ascending: false }).limit(2000),
    supabase
      .from("members")
      .select("id, name, household_id, sex, date_of_birth, age_years, is_pregnant, lmp_date, residence_status, households!inner(village_id)")
      .eq("households.village_id", user.village_id ?? ""),
  ]);
  for (const r of [subs, alerts, incentives, members]) if (r.error) throw new Error(r.error.message);

  const formBySubmission = new Map((subs.data ?? []).map((s) => [s.id as string, s.form_code as string]));
  return {
    ashas: ashas as AppUser[],
    submissions: subs.data as SupervisorData["submissions"],
    alerts: (alerts.data ?? []).map((a) => ({ ...a, form_code: a.submission_id ? formBySubmission.get(a.submission_id) ?? null : null })) as SupervisorData["alerts"],
    incentives: incentives.data as SupervisorData["incentives"],
    people: new Map((members.data ?? []).map((m) => [m.id as string, m as unknown as Person])),
  };
}

/**
 * Update that drops columns a not-yet-applied migration would add, rather
 * than failing (same approach as saving on the ASHA side).
 */
async function updateTolerant(table: string, id: string, patch: Record<string, unknown>, optional: string[]) {
  const first = await supabase.from(table).update(patch).eq("id", id).select("id");
  if (!first.error) return;
  if (!(first.error.code === "PGRST204" || /column/i.test(first.error.message))) throw new Error(first.error.message);
  const reduced = Object.fromEntries(Object.entries(patch).filter(([k]) => !optional.includes(k)));
  const second = await supabase.from(table).update(reduced).eq("id", id).select("id");
  if (second.error) throw new Error(second.error.message);
}

export const acknowledgeAlert = (id: string, by: string) =>
  updateTolerant("alerts", id, { status: "acknowledged", acknowledged_by: by, acknowledged_at: new Date().toISOString() }, []);

export const markEscalated = (id: string) => updateTolerant("alerts", id, { status: "escalated", escalated_at: new Date().toISOString() }, []);

export const closeAlert = (id: string, by: string, outcome: string) =>
  updateTolerant("alerts", id, { status: "closed", outcome, closed_by: by, closed_at: new Date().toISOString() }, ["closed_by", "closed_at"]);

export const reviewSubmission = (id: string, by: string, decision: "verified" | "returned", note: string) =>
  updateTolerant(
    "form_submissions",
    id,
    { status: decision, verified_by: by, verified_at: new Date().toISOString(), review_note: note || null },
    ["review_note"]
  );

export const reviewIncentive = (id: string, by: string, decision: "verified" | "rejected", note: string) =>
  updateTolerant(
    "incentive_entries",
    id,
    { status: decision, verified_by: by, verified_at: new Date().toISOString(), review_note: note || null },
    ["verified_by", "verified_at", "review_note"]
  );
