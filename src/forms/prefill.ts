import { localDateISO } from "@/lib/age";
import type { Values } from "./types";

export interface PrefillMember {
  id: string;
  name: string;
  sex: "F" | "M" | "O" | null;
  date_of_birth: string | null;
  age_years: number | null;
  relation_to_head: string | null;
  marital_status?: string | null;
  health_insurance?: string | null;
  residence_status: string;
  phone?: string | null;
}

export interface PrefillHousehold {
  head_name: string;
  house_type: string | null;
  toilet: string | null;
  drinking_water: string | null;
  electricity: string | null;
  motor_vehicle: string | null;
  cooking_fuel: string | null;
  phone: string | null;
  landmark: string | null;
  members: PrefillMember[];
}

const clean = (v: Values): Values => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null && x !== undefined && x !== ""));

// Dates of the visit or event she is recording now: default to today, she can change them.
const TODAY_DEFAULT_FIELDS: Record<string, string[]> = {
  F6: ["visit_date"],
  F9: ["visit_date"],
  F10: ["visit_date"],
  F11: ["test_date"],
  F12: ["visit_date"],
  F14: ["meeting_date"],
};

/** Values already known from the person's record, so the ASHA does not repeat them. */
export function prefill(code: string, opts: { member?: PrefillMember | null; household?: PrefillHousehold | null; today?: Date }): Values {
  const today = localDateISO(opts.today ?? new Date());
  const dates = Object.fromEntries((TODAY_DEFAULT_FIELDS[code] ?? []).map((id) => [id, today]));
  return { ...dates, ...prefillFromRecord(code, opts) };
}

function prefillFromRecord(code: string, opts: { member?: PrefillMember | null; household?: PrefillHousehold | null }): Values {
  const { member, household } = opts;
  switch (code) {
    case "F1":
      if (!household) return {};
      return clean({
        head_name: household.head_name,
        house_type: household.house_type,
        toilet: household.toilet,
        drinking_water: household.drinking_water,
        electricity: household.electricity,
        motor_vehicle: household.motor_vehicle,
        cooking_fuel: household.cooking_fuel,
        phone: household.phone,
        landmark: household.landmark,
        members: household.members
          .filter((m) => m.residence_status !== "deceased" && m.residence_status !== "migrated_out")
          .map((m) =>
            clean({
              _id: m.id, // existing member: updated, not duplicated, on submit
              name: m.name,
              sex: m.sex,
              date_of_birth: m.date_of_birth,
              age_years: m.date_of_birth ? undefined : m.age_years,
              relation_to_head: m.relation_to_head,
              marital_status: m.marital_status,
              health_insurance: m.health_insurance,
              residence_status: m.residence_status,
            })
          ),
      });
    case "F2":
      return clean({
        age: member?.age_years ?? undefined,
        sex: member?.sex === "F" || member?.sex === "M" ? member.sex : undefined,
        phone: member?.phone,
      });
    case "F3":
      // The newborn's record already holds the delivery date and sex.
      return clean({
        delivery_date: member?.date_of_birth,
        sex_of_baby: member?.sex === "F" || member?.sex === "M" ? member.sex : undefined,
      });
    case "F9":
      return clean({ woman_age: member?.age_years ?? undefined });
    default:
      return {};
  }
}
