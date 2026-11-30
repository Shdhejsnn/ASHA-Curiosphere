"use client";

import { supabase } from "./supabase";
import { localDateISO } from "./age";
import { visibleValues } from "@/forms/registry";
import type { FormContext, FormDef, Values } from "@/forms/types";
import { evaluateRules, type RuleResult } from "@/rules/danger";
import { incentivesFor, type IncentiveRate } from "@/rules/incentives";
import type { SubmissionLite } from "@/rules/due";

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
}

export interface SubmitResult {
  submissionId: string;
  /** Set when F1 created a new household. */
  householdId?: string | null;
  risk: RuleResult;
  /** Set when a red or amber alert was raised. */
  alertId?: string | null;
  incentives: IncentiveRate[];
}

async function must<T>(p: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Saves one form submission, then applies the record updates that keep the
 * village register consistent: F1 writes the household and its members,
 * F5 marks a pregnancy, F7 closes it and adds the babies, F13 marks a death.
 * Before saving, the danger-sign rules run on the data; a red or amber result
 * raises an alert, and any incentive the form earns is logged.
 */
export async function submitForm(input: SubmitInput): Promise<SubmitResult> {
  const { form, values, ctx, ashaId, villageId, memberId } = input;
  let householdId = input.householdId ?? null;
  const data = visibleValues(form, values, ctx);

  if (form.code === "F1") householdId = await saveHousehold(data, { householdId, ashaId, villageId });

  const risk = evaluateRules(form.code, data, { member: ctx.member ?? null, visit: ctx.visit, today: ctx.today });
  const row = await must(
    supabase
      .from("form_submissions")
      .insert({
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
        submitted_at: new Date().toISOString(),
      })
      .select("id")
      .single()
  );

  const submissionId = (row as { id: string }).id;

  let alertId: string | null = null;
  if (risk.level !== "green") {
    const reason = risk.hits.map((h) => h.reason.en).join("; ");
    const alert = {
      submission_id: submissionId,
      member_id: memberId ?? null,
      asha_id: ashaId,
      level: risk.level,
      rules: risk.hits.map((h) => h.id),
      reason,
      details: risk.hits,
    };
    alertId = await insertTolerant("alerts", alert, ["details"]);
  }

  const incentives = incentivesFor(form.code, data, {
    member: ctx.member ?? null,
    visit: ctx.visit,
    today: ctx.today,
    earlier: input.earlier ?? [],
    riskLevel: risk.level,
  });
  const month = `${localDateISO(ctx.today).slice(0, 7)}-01`;
  for (const rate of incentives) {
    await insertTolerant(
      "incentive_entries",
      {
        asha_id: ashaId,
        activity_code: rate.code,
        description: rate.en,
        amount_inr: rate.amount,
        claim_month: month,
        submission_id: submissionId,
        member_id: memberId ?? null,
        rate_ref: rate.ref,
      },
      ["member_id", "rate_ref"]
    );
  }

  if (memberId) await applyMemberUpdates(form.code, data, memberId, householdId);
  return { submissionId, householdId, risk, alertId, incentives };
}

/**
 * Inserts a row; if the database is missing optional columns added by a newer
 * migration (not yet applied), retries without them instead of failing the
 * whole submission.
 */
async function insertTolerant(table: string, row: Record<string, unknown>, optional: string[]): Promise<string> {
  const first = await supabase.from(table).insert(row).select("id").single();
  if (!first.error) return (first.data as { id: string }).id;
  const missingColumn = first.error.code === "PGRST204" || /column/i.test(first.error.message);
  if (!missingColumn) throw new Error(first.error.message);
  const reduced = Object.fromEntries(Object.entries(row).filter(([k]) => !optional.includes(k)));
  const second = await must(supabase.from(table).insert(reduced).select("id").single());
  return (second as { id: string }).id;
}

async function saveHousehold(
  data: Values,
  { householdId, ashaId, villageId }: { householdId: string | null; ashaId: string; villageId: string }
): Promise<string> {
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
    last_survey_date: localDateISO(),
    updated_at: new Date().toISOString(),
  };

  if (householdId) {
    await must(supabase.from("households").update(fields).eq("id", householdId).select("id"));
  } else {
    const last = await must(
      supabase.from("households").select("household_no").eq("village_id", villageId).order("household_no", { ascending: false }).limit(1)
    );
    const nextNo = ((last as { household_no: number }[])[0]?.household_no ?? 0) + 1;
    const created = await must(
      supabase
        .from("households")
        .insert({ ...fields, village_id: villageId, asha_id: ashaId, household_no: nextNo })
        .select("id")
        .single()
    );
    householdId = (created as { id: string }).id;
  }

  const rows = Array.isArray(data.members) ? (data.members as Values[]) : [];
  for (const m of rows) {
    const memberFields = {
      name: m.name as string,
      sex: (m.sex as string) ?? null,
      date_of_birth: (m.date_of_birth as string) ?? null,
      age_years: typeof m.age_years === "number" ? m.age_years : null,
      relation_to_head: (m.relation_to_head as string) ?? null,
      marital_status: (m.marital_status as string) ?? null,
      health_insurance: (m.health_insurance as string) ?? null,
      residence_status: (m.residence_status as string) ?? "resident",
      updated_at: new Date().toISOString(),
    };
    if (typeof m._id === "string") {
      await must(supabase.from("members").update(memberFields).eq("id", m._id).select("id"));
    } else {
      await must(supabase.from("members").insert({ ...memberFields, household_id: householdId }).select("id"));
    }
  }
  // Ages for members entered with a date of birth. Not fatal: the household is
  // already saved, and ages are recomputed on the next save if this fails.
  const { error: ageError } = await supabase.rpc("refresh_member_ages", { p_household_id: householdId });
  if (ageError) console.warn("Could not refresh member ages:", ageError.message);
  return householdId as string;
}

async function applyMemberUpdates(code: string, data: Values, memberId: string, householdId: string | null) {
  const now = new Date().toISOString();
  if (code === "F5" && typeof data.lmp_date === "string") {
    await must(supabase.from("members").update({ is_pregnant: true, lmp_date: data.lmp_date, updated_at: now }).eq("id", memberId).select("id"));
  }
  if (code === "F7") {
    await must(supabase.from("members").update({ is_pregnant: false, lmp_date: null, updated_at: now }).eq("id", memberId).select("id"));
    const mother = await must(supabase.from("members").select("name, household_id").eq("id", memberId).single());
    const { name, household_id } = mother as { name: string; household_id: string };
    const babies = Array.isArray(data.babies) ? (data.babies as Values[]) : [];
    for (const [i, baby] of babies.entries()) {
      await must(
        supabase
          .from("members")
          .insert({
            household_id: householdId ?? household_id,
            name: babies.length > 1 ? `Baby ${i + 1} of ${name}` : `Baby of ${name}`,
            sex: (baby.sex as string) ?? null,
            date_of_birth: data.delivery_date as string,
            age_years: 0,
            relation_to_head: "child",
            marital_status: "unmarried",
          })
          .select("id")
      );
    }
  }
  if (code === "F13") {
    await must(
      supabase.from("members").update({ residence_status: "deceased", is_pregnant: false, updated_at: now }).eq("id", memberId).select("id")
    );
  }
}
