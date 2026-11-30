import type { Values } from "./types";

// CBAC Part A risk score, exactly as the official form's points table:
// age 30-39 = 0, 40-49 = 1, 50+ = 2; tobacco never 0, past/sometimes 1, daily 2;
// daily alcohol no 0, yes 1; waist (women <=80 0, 81-90 1, >90 2; men <=90 0,
// 91-100 1, >100 2); physical activity >=150 min/week 0, less 1;
// family history no 0, yes 2. "A score above 4 indicates that the person may be
// at risk for these NCDs and needs to be prioritised for attending the weekly NCD day."

export function cbacAgePoints(age: number): number {
  if (age >= 50) return 2;
  if (age >= 40) return 1;
  return 0;
}

export function cbacWaistPoints(waistCm: number, sex: "F" | "M"): number {
  if (sex === "F") {
    if (waistCm > 90) return 2;
    if (waistCm > 80) return 1;
    return 0;
  }
  if (waistCm > 100) return 2;
  if (waistCm > 90) return 1;
  return 0;
}

const TOBACCO_POINTS: Record<string, number> = { never: 0, past_or_sometimes: 1, daily: 2 };

export interface CbacScore {
  total: number;
  /** false while any of the six Part A answers is missing */
  complete: boolean;
  priority: boolean;
}

export function cbacScore(v: Values, sex: "F" | "M" | null): CbacScore {
  let total = 0;
  let complete = true;
  const age = typeof v.age === "number" ? v.age : null;
  if (age === null) complete = false;
  else total += cbacAgePoints(age);

  if (typeof v.tobacco === "string" && v.tobacco in TOBACCO_POINTS) total += TOBACCO_POINTS[v.tobacco];
  else complete = false;

  if (v.alcohol_daily === "yes") total += 1;
  else if (v.alcohol_daily !== "no") complete = false;

  const waist = typeof v.waist_cm === "number" ? v.waist_cm : null;
  if (waist === null || (sex !== "F" && sex !== "M")) complete = false;
  else total += cbacWaistPoints(waist, sex);

  if (v.activity_150 === "no") total += 1;
  else if (v.activity_150 !== "yes") complete = false;

  if (v.family_history === "yes") total += 2;
  else if (v.family_history !== "no") complete = false;

  return { total, complete, priority: total > 4 };
}
