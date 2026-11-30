"use client";

import { localDateISO } from "./age";
import { visibleValues } from "@/forms/registry";
import type { FormContext, FormDef, Values } from "@/forms/types";
import { evaluateRules, type RuleResult } from "@/rules/danger";
import { incentivesFor, type IncentiveRate } from "@/rules/incentives";
import type { SubmissionLite } from "@/rules/due";
import { enqueue, flushOutbox, type Op } from "@/offline/outbox";
import { getSnapshot, updateSnapshot } from "@/offline/snapshot";
import type { HouseholdRow, MemberRow } from "./data";

export interface SubmitInput {
  form: FormDef;
  values: Values;
  ctx: FormContext;
  ashaId: string;
  villageId: string;
  memberId?: string | null;
  householdId?: string | null;
  /** Per field: filled from voice (and how sure), or checked by the ASHA. */
  fieldMeta?: Record<string, unknown>;
  /** Everything she said while filling this form, for the supervisor to review. */
  transcript?: string | null;
  /** This person's earlier submissions of this form (for one-time incentives). */
  earlier?: SubmissionLite[];
  /** The household being edited (F1), for its number and members. */
  household?: HouseholdRow | null;
}

export interface SubmitResult {
  submissionId: string;
  /** Set when F1 created a new household. */
  householdId?: string | null;
  risk: RuleResult;
  /** Set when a red or amber alert was raised. */
  alertId?: string | null;
  incentives: IncentiveRate[];
  /** False when saved on the phone only (no network); it is sent later. */
  sent: boolean;
}

const uuid = () => crypto.randomUUID();

/** Completed years between a date of birth and today. */
export function ageFromDob(dob: string, today = new Date()): number {
  const [y, m, d] = dob.split("-").map(Number);
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
  return Math.max(0, age);
}

/**
 * Saves a submitted form. Everything is decided on the phone (danger rules,
 * alert, incentives, register updates), written to the phone's copy of the
 * village at once, and queued in the outbox, which sends it immediately when
 * online or later when the network returns. Works the same with no network.
 */
export async function submitForm(input: SubmitInput): Promise<SubmitResult> {
  const { form, values, ctx, ashaId, villageId, memberId } = input;
  const data = visibleValues(form, values, ctx);
  const now = new Date();
  const nowIso = now.toISOString();
  const ops: Op[] = [];
  const local: ((s: Parameters<Parameters<typeof updateSnapshot>[2]>[0]) => void)[] = [];
  let householdId = input.householdId ?? null;

  // F1: the household and its members.
  if (form.code === "F1") {
    const fields = {
      head_name: data.head_name as string,
      house_type: (data.house_type as string) ?? null,
      toilet: (data.toilet as string) ?? null,
      drinking_water: (data.drinking_water as string) ?? null,
      electricity: (data.electricity as string) ?? null,
      motor_vehicle: (data.motor_vehicle as string) ?? null,
      cooking_fuel: (data.cooking_fuel as string) ?? null,
      phone: (data.phone as string) ?? null,
      landmark: (data.landmark as string) ?? null,
      last_survey_date: localDateISO(now),
      updated_at: nowIso,
    };
    let householdNo = input.household?.household_no ?? 0;
    if (householdId) {
      ops.push({ id: uuid(), kind: "update", table: "households", match: householdId, patch: fields });
    } else {
      householdId = uuid();
      const snap = await getSnapshot(ashaId);
      householdNo = Math.max(0, ...(snap?.households.map((h) => h.household_no) ?? [])) + 1;
      ops.push({ id: uuid(), kind: "insert", table: "households", row: { id: householdId, ...fields, village_id: villageId, asha_id: ashaId, household_no: householdNo } });
    }
    const hId = householdId;
    const members: MemberRow[] = [];
    for (const m of Array.isArray(data.members) ? (data.members as Values[]) : []) {
      const dob = (m.date_of_birth as string) ?? null;
      const memberFields = {
        name: m.name as string,
        sex: (m.sex as string) ?? null,
        date_of_birth: dob,
        age_years: dob ? ageFromDob(dob, now) : typeof m.age_years === "number" ? m.age_years : null,
        relation_to_head: (m.relation_to_head as string) ?? null,
        marital_status: (m.marital_status as string) ?? null,
        health_insurance: (m.health_insurance as string) ?? null,
        residence_status: (m.residence_status as string) ?? "resident",
        updated_at: nowIso,
      };
      const id = typeof m._id === "string" ? m._id : uuid();
      if (typeof m._id === "string") ops.push({ id: uuid(), kind: "update", table: "members", match: id, patch: memberFields });
      else ops.push({ id: uuid(), kind: "insert", table: "members", row: { id, household_id: hId, ...memberFields } });
      const old = input.household?.members.find((x) => x.id === id);
      members.push({ ...(old ?? { is_pregnant: false, lmp_date: null }), ...memberFields, id, household_id: hId } as MemberRow);
    }
    local.push((s) => {
      const existing = s.households.find((h) => h.id === hId);
      const row = { ...(existing ?? {}), ...fields, id: hId, village_id: villageId, household_no: householdNo, members, _pending: true } as HouseholdRow;
      s.households = existing ? s.households.map((h) => (h.id === hId ? row : h)) : [...s.households, row];
    });
  }

  // The submission, with the danger check.
  const risk = evaluateRules(form.code, data, { member: ctx.member ?? null, visit: ctx.visit, today: ctx.today });
  const submissionId = uuid();
  const submission = {
    id: submissionId,
    form_code: form.code,
    visit_label: ctx.visit ?? null,
    household_id: householdId,
    member_id: memberId ?? null,
    asha_id: ashaId,
    data,
    field_meta: Object.fromEntries(Object.entries(input.fieldMeta ?? {}).filter(([id]) => id in data)),
    transcript: input.transcript ?? null,
    risk_level: risk.level,
    triggered_rules: risk.hits.map((h) => h.id),
    status: "submitted",
    submitted_at: nowIso,
  };
  ops.push({ id: uuid(), kind: "insert", table: "form_submissions", row: submission });
  local.push((s) => s.submissions.unshift({ ...submission, _pending: true }));

  // Alert.
  let alertId: string | null = null;
  if (risk.level !== "green") {
    alertId = uuid();
    const alert = {
      id: alertId,
      submission_id: submissionId,
      member_id: memberId ?? null,
      asha_id: ashaId,
      level: risk.level,
      rules: risk.hits.map((h) => h.id),
      reason: risk.hits.map((h) => h.reason.en).join("; "),
      details: risk.hits,
      status: "open",
      created_at: nowIso,
    };
    ops.push({ id: uuid(), kind: "insert", table: "alerts", row: alert });
    local.push((s) => s.alerts.unshift({ ...alert, referral_decision: null, refusal_reason: null, referral_facility: null, _pending: true }));
  }

  // Incentives.
  const incentives = incentivesFor(form.code, data, { member: ctx.member ?? null, visit: ctx.visit, today: ctx.today, earlier: input.earlier ?? [], riskLevel: risk.level });
  const month = `${localDateISO(ctx.today).slice(0, 7)}-01`;
  for (const rate of incentives) {
    const line = {
      id: uuid(),
      asha_id: ashaId,
      activity_code: rate.code,
      description: rate.en,
      amount_inr: rate.amount,
      claim_month: month,
      submission_id: submissionId,
      member_id: memberId ?? null,
      rate_ref: rate.ref,
      status: "logged",
      created_at: nowIso,
    };
    ops.push({ id: uuid(), kind: "insert", table: "incentive_entries", row: line });
    local.push((s) => s.incentives.unshift({ ...line, _pending: true }));
  }

  // Register updates for this person.
  if (memberId) memberUpdates(form.code, data, memberId, ctx, nowIso, ops, local, householdId);

  await updateSnapshot(ashaId, villageId, (s) => local.forEach((fn) => fn(s)));
  await enqueue(ops);
  const flushed = await flushOutbox().catch(() => ({ left: 1, sent: 0, failed: 0 }));
  return { submissionId, householdId, risk, alertId, incentives, sent: flushed.left === 0 };
}

type Local = ((s: Parameters<Parameters<typeof updateSnapshot>[2]>[0]) => void)[];

function memberUpdates(code: string, data: Values, memberId: string, ctx: FormContext, nowIso: string, ops: Op[], local: Local, fallbackHouseholdId: string | null) {
  const patchMember = (patch: Partial<MemberRow> & Record<string, unknown>) => {
    ops.push({ id: uuid(), kind: "update", table: "members", match: memberId, patch: { ...patch, updated_at: nowIso } });
    local.push((s) => {
      for (const h of s.households) h.members = h.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m));
    });
  };
  if (code === "F5" && typeof data.lmp_date === "string") patchMember({ is_pregnant: true, lmp_date: data.lmp_date });
  if (code === "F7") {
    patchMember({ is_pregnant: false, lmp_date: null });
    const mother = ctx.member;
    const babies = Array.isArray(data.babies) ? (data.babies as Values[]) : [];
    for (const [i, baby] of babies.entries()) {
      const row = {
        id: uuid(),
        name: babies.length > 1 ? `Baby ${i + 1} of ${mother?.name ?? "mother"}` : `Baby of ${mother?.name ?? "mother"}`,
        sex: (baby.sex as string) ?? null,
        date_of_birth: data.delivery_date as string,
        age_years: 0,
        relation_to_head: "child",
        marital_status: "unmarried",
        residence_status: "resident",
        is_pregnant: false,
        lmp_date: null,
      };
      // The baby joins the mother's household.
      const householdId = (mother as { household_id?: string } | null | undefined)?.household_id ?? fallbackHouseholdId;
      if (!householdId) continue;
      ops.push({ id: uuid(), kind: "insert", table: "members", row: { ...row, household_id: householdId } });
      local.push((s) => {
        const h = s.households.find((x) => x.id === householdId);
        if (h) h.members.push({ ...row, household_id: householdId } as unknown as MemberRow);
      });
    }
  }
  if (code === "F13") patchMember({ residence_status: "deceased", is_pregnant: false });
}

/** Saves the ASHA's referral decision on an alert (works offline too). */
export async function saveReferral(ashaId: string, villageId: string, alertId: string, patch: { referral_decision: string; refusal_reason: string | null; referral_facility: string | null }) {
  await updateSnapshot(ashaId, villageId, (s) => {
    s.alerts = s.alerts.map((a) => (a.id === alertId ? { ...a, ...patch } : a));
  });
  await enqueue([{ id: uuid(), kind: "update", table: "alerts", match: alertId, patch }]);
  const r = await flushOutbox().catch(() => ({ left: 1 }));
  return { sent: r.left === 0 };
}
