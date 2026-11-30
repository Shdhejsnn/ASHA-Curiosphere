/**
 * The date as YYYY-MM-DD in the phone's own timezone. Do not use toISOString()
 * for this: it gives the UTC date, which in India (UTC+5:30) is still
 * "yesterday" between midnight and 5:30 am.
 */
export function localDateISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Human-friendly age for lists: days for newborns, months under 2 years, else years.
export function describeAge(dateOfBirth: string | null, today = new Date(), lang: "en" | "hi" = "en"): string {
  const hi = lang === "hi";
  if (!dateOfBirth) return hi ? "उम्र पता नहीं" : "age unknown";
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  const days = Math.floor((today.getTime() - dob.getTime()) / 86_400_000);
  if (days < 0) return hi ? "उम्र पता नहीं" : "age unknown";
  if (days <= 42) return hi ? `${days} दिन` : `${days} days`;
  const months = completedMonths(dob, today);
  if (months < 24) return hi ? `${months} महीने` : `${months} months`;
  return hi ? `${Math.floor(months / 12)} साल` : `${Math.floor(months / 12)} years`;
}

/** Whole calendar months between two dates (birthday-exact, unlike days / 30.44). */
function completedMonths(from: Date, to: Date): number {
  let months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
  if (to.getDate() < from.getDate()) months -= 1;
  return Math.max(0, months);
}

export function ageInDays(dateOfBirth: string | null, today = new Date()): number | null {
  if (!dateOfBirth) return null;
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  return Math.floor((today.getTime() - dob.getTime()) / 86_400_000);
}

export function weeksPregnant(lmpDate: string | null, today = new Date()): number | null {
  if (!lmpDate) return null;
  const lmp = new Date(`${lmpDate}T00:00:00`);
  return Math.floor((today.getTime() - lmp.getTime()) / (7 * 86_400_000));
}
