"use client";

import { supabase } from "./supabase";
import type { PrefillHousehold, PrefillMember } from "@/forms/prefill";

export const MEMBER_COLUMNS =
  "id, household_id, name, sex, date_of_birth, age_years, relation_to_head, marital_status, health_insurance, residence_status, is_pregnant, lmp_date, phone";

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
}

export async function loadHousehold(id: string): Promise<HouseholdRow> {
  const { data, error } = await supabase
    .from("households")
    .select(
      `id, village_id, household_no, head_name, house_type, toilet, drinking_water, electricity, motor_vehicle, cooking_fuel, phone, landmark, last_survey_date, members(${MEMBER_COLUMNS})`
    )
    .eq("id", id)
    .single();
  if (error) throw new Error(error.message);
  const h = data as unknown as HouseholdRow;
  h.members.sort((a, b) => (b.age_years ?? 0) - (a.age_years ?? 0));
  return h;
}

export async function loadMember(id: string): Promise<MemberRow> {
  const { data, error } = await supabase.from("members").select(MEMBER_COLUMNS).eq("id", id).single();
  if (error) throw new Error(error.message);
  return data as unknown as MemberRow;
}

export async function loadSubmissions(filter: { memberId?: string; householdId?: string; ashaId?: string; formCode?: string }) {
  let q = supabase
    .from("form_submissions")
    .select("id, form_code, visit_label, data, status, submitted_at, risk_level, triggered_rules, member_id")
    .order("submitted_at", { ascending: false })
    .limit(filter.ashaId && !filter.memberId ? 2000 : 200);
  if (filter.memberId) q = q.eq("member_id", filter.memberId);
  if (filter.householdId) q = q.eq("household_id", filter.householdId);
  if (filter.ashaId) q = q.eq("asha_id", filter.ashaId);
  if (filter.formCode) q = q.eq("form_code", filter.formCode);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as SubmissionRow[];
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
}

export async function loadAlerts(filter: { memberId?: string; ashaId?: string; id?: string; openOnly?: boolean }) {
  let q = supabase.from("alerts").select("*").order("created_at", { ascending: false }).limit(500);
  if (filter.id) q = q.eq("id", filter.id);
  if (filter.memberId) q = q.eq("member_id", filter.memberId);
  if (filter.ashaId) q = q.eq("asha_id", filter.ashaId);
  if (filter.openOnly) q = q.neq("status", "closed");
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as AlertRow[];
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
}

export async function loadIncentives(ashaId: string, month: string) {
  const { data, error } = await supabase
    .from("incentive_entries")
    .select("*")
    .eq("asha_id", ashaId)
    .eq("claim_month", month)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as IncentiveRow[];
}
