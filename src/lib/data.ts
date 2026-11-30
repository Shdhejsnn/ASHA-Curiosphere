"use client";

import { supabase } from "./supabase";
import { loadSession } from "./session";
import { MEMBER_COLUMNS } from "./columns";
import type { PrefillHousehold, PrefillMember } from "@/forms/prefill";
import type { Village } from "./types";
import { isNetworkError } from "@/offline/outbox";
import { allMembers, getSnapshot, refreshSnapshot, type Snapshot } from "@/offline/snapshot";

// Every read tries the database first and falls back to the copy kept on the
// phone (src/offline/snapshot.ts) when there is no network. Local saves that
// have not been sent yet are shown alongside what the server returns.

export { MEMBER_COLUMNS };

export interface MemberRow extends PrefillMember {
  household_id: string;
  is_pregnant: boolean;
  lmp_date: string | null;
}

export interface HouseholdRow extends PrefillHousehold {
  id: string;
  village_id: string;
  household_no: number;
  last_survey_date: string | null;
  members: MemberRow[];
}

export interface SubmissionRow {
  id: string;
  form_code: string;
  visit_label: string | null;
  data: Record<string, unknown>;
  status: string;
  submitted_at: string | null;
  risk_level: string | null;
  triggered_rules: string[];
  member_id: string | null;
  household_id?: string | null;
  asha_id?: string;
  review_note?: string | null;
  _pending?: boolean;
}

export interface AlertRow {
  id: string;
  submission_id: string | null;
  member_id: string | null;
  asha_id: string;
  level: "amber" | "red";
  rules: string[];
  reason: string;
  details?: { id: string; level: "amber" | "red"; reason: { en: string; hi: string }; action: { en: string; hi: string } }[];
  status: string;
  referral_decision: string | null;
  refusal_reason: string | null;
  referral_facility: string | null;
  created_at: string;
  _pending?: boolean;
}

export interface IncentiveRow {
  id: string;
  activity_code: string;
  description: string;
  amount_inr: number;
  claim_month: string;
  status: string;
  created_at: string;
  rate_ref?: string | null;
  review_note?: string | null;
  _pending?: boolean;
}

/** Thrown when there is no network and nothing on the phone to show. */
export class OfflineError extends Error {
  constructor() {
    super("No network, and this is not saved on the phone yet. · नेटवर्क नहीं है, और यह फ़ोन में सेव नहीं है।");
  }
}

const offlineNow = () => typeof navigator !== "undefined" && !navigator.onLine;

async function snapshot(): Promise<Snapshot | undefined> {
  const s = loadSession();
  return s ? getSnapshot(s.id) : undefined;
}

type Result<T> = { data: T; error: { message: string; code?: string } | null };

/** Runs a query; returns undefined when the network is the problem. */
async function online<T>(query: () => PromiseLike<Result<T>>): Promise<{ data: T; error: Result<T>["error"] } | undefined> {
  if (offlineNow()) return undefined;
  try {
    const r = await query();
    if (r.error && isNetworkError(r.error)) return undefined;
    return r;
  } catch (e) {
    if (isNetworkError(e as Error)) return undefined;
    throw e;
  }
}

const byNewest = <T extends { submitted_at?: string | null; created_at?: string }>(a: T, b: T) =>
  (b.submitted_at ?? b.created_at ?? "").localeCompare(a.submitted_at ?? a.created_at ?? "");

/** Server rows plus local ones not sent yet. */
function withPending<T extends { id: string; _pending?: boolean }>(server: T[], local: T[] | undefined, keep: (r: T) => boolean): T[] {
  const ids = new Set(server.map((r) => r.id));
  return [...(local ?? []).filter((r) => r._pending && !ids.has(r.id) && keep(r)), ...server];
}

const sortMembers = (h: HouseholdRow) => {
  h.members.sort((a, b) => (b.age_years ?? 0) - (a.age_years ?? 0));
  return h;
};

/** Village and households for the home screen; also refreshes the offline copy when online. */
export async function loadVillage(villageId: string, ashaId?: string): Promise<{ village: Village | null; households: HouseholdRow[]; fromPhone: boolean; savedAt: string | null }> {
  if (ashaId && !offlineNow()) {
    const fresh = await refreshSnapshot(villageId, ashaId).catch(() => null);
    if (fresh) return { village: fresh.village, households: fresh.households.map(sortMembers), fromPhone: false, savedAt: fresh.savedAt };
  }
  if (!ashaId) {
    const [v, h] = await Promise.all([
      online(() => supabase.from("villages").select("*").eq("id", villageId).maybeSingle()),
      online(() =>
        supabase
          .from("households")
          .select(`id, village_id, household_no, head_name, house_type, toilet, drinking_water, electricity, motor_vehicle, cooking_fuel, phone, landmark, last_survey_date, members(${MEMBER_COLUMNS})`)
          .eq("village_id", villageId)
          .order("household_no")
      ),
    ]);
    if (v && h) {
      if (v.error || h.error) throw new Error((v.error ?? h.error)!.message);
      return { village: v.data as Village | null, households: (h.data as unknown as HouseholdRow[]).map(sortMembers), fromPhone: false, savedAt: null };
    }
  }
  const s = await snapshot();
  if (!s?.savedAt) throw new OfflineError();
  return { village: s.village, households: s.households.map(sortMembers), fromPhone: true, savedAt: s.savedAt };
}

export async function loadHousehold(id: string): Promise<HouseholdRow> {
  const r = await online(() =>
    supabase
      .from("households")
      .select(`id, village_id, household_no, head_name, house_type, toilet, drinking_water, electricity, motor_vehicle, cooking_fuel, phone, landmark, last_survey_date, members(${MEMBER_COLUMNS})`)
      .eq("id", id)
      .maybeSingle()
  );
  if (r?.data) {
    const h = r.data as unknown as HouseholdRow;
    // members added on this phone but not yet sent
    const local = (await snapshot())?.households.find((x) => x.id === id);
    const ids = new Set(h.members.map((m) => m.id));
    h.members.push(...(local?.members.filter((m) => !ids.has(m.id)) ?? []));
    return sortMembers(h);
  }
  if (r?.error) throw new Error(r.error.message);
  const h = (await snapshot())?.households.find((x) => x.id === id);
  if (!h) throw new OfflineError();
  return sortMembers({ ...h, members: [...h.members] });
}

export async function loadMember(id: string): Promise<MemberRow> {
  const r = await online(() => supabase.from("members").select(MEMBER_COLUMNS).eq("id", id).maybeSingle());
  if (r?.data) return r.data as unknown as MemberRow;
  if (r?.error) throw new Error(r.error.message);
  const s = await snapshot();
  const m = s && allMembers(s).find((x) => x.id === id);
  if (!m) throw new OfflineError();
  return m;
}

export async function loadSubmissions(filter: { memberId?: string; householdId?: string; ashaId?: string; formCode?: string }): Promise<SubmissionRow[]> {
  const keep = (s: SubmissionRow) =>
    (!filter.memberId || s.member_id === filter.memberId) &&
    (!filter.householdId || s.household_id === filter.householdId) &&
    (!filter.ashaId || s.asha_id === filter.ashaId) &&
    (!filter.formCode || s.form_code === filter.formCode);
  const r = await online(() => {
    let q = supabase
      .from("form_submissions")
      .select("*")
      .order("submitted_at", { ascending: false })
      .limit(filter.ashaId && !filter.memberId ? 2000 : 200);
    if (filter.memberId) q = q.eq("member_id", filter.memberId);
    if (filter.householdId) q = q.eq("household_id", filter.householdId);
    if (filter.ashaId) q = q.eq("asha_id", filter.ashaId);
    if (filter.formCode) q = q.eq("form_code", filter.formCode);
    return q;
  });
  const s = await snapshot();
  if (r) {
    if (r.error) throw new Error(r.error.message);
    return withPending(r.data as SubmissionRow[], s?.submissions, keep).sort(byNewest);
  }
  if (!s) throw new OfflineError();
  return s.submissions.filter(keep).sort(byNewest);
}

export async function loadAlerts(filter: { memberId?: string; ashaId?: string; id?: string; openOnly?: boolean }): Promise<AlertRow[]> {
  const keep = (a: AlertRow) =>
    (!filter.id || a.id === filter.id) &&
    (!filter.memberId || a.member_id === filter.memberId) &&
    (!filter.ashaId || a.asha_id === filter.ashaId) &&
    (!filter.openOnly || a.status !== "closed");
  const r = await online(() => {
    let q = supabase.from("alerts").select("*").order("created_at", { ascending: false }).limit(500);
    if (filter.id) q = q.eq("id", filter.id);
    if (filter.memberId) q = q.eq("member_id", filter.memberId);
    if (filter.ashaId) q = q.eq("asha_id", filter.ashaId);
    if (filter.openOnly) q = q.neq("status", "closed");
    return q;
  });
  const s = await snapshot();
  if (r) {
    if (r.error) throw new Error(r.error.message);
    return withPending(r.data as AlertRow[], s?.alerts, keep);
  }
  if (!s) throw new OfflineError();
  return s.alerts.filter(keep);
}

export async function loadIncentives(ashaId: string, month: string): Promise<IncentiveRow[]> {
  const keep = (i: IncentiveRow & { asha_id?: string }) => i.claim_month === month && (!i.asha_id || i.asha_id === ashaId);
  const r = await online(() =>
    supabase.from("incentive_entries").select("*").eq("asha_id", ashaId).eq("claim_month", month).order("created_at", { ascending: false })
  );
  const s = await snapshot();
  if (r) {
    if (r.error) throw new Error(r.error.message);
    return withPending(r.data as IncentiveRow[], s?.incentives, keep);
  }
  if (!s) throw new OfflineError();
  return s.incentives.filter(keep);
}

/** One submission (for rebuilding alert reasons). */
export async function loadSubmission(id: string): Promise<SubmissionRow | null> {
  const r = await online(() => supabase.from("form_submissions").select("*").eq("id", id).maybeSingle());
  if (r?.data) return r.data as SubmissionRow;
  return (await snapshot())?.submissions.find((s) => s.id === id) ?? null;
}
