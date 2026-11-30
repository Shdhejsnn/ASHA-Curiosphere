// Human-friendly age for lists: days for newborns, months under 2 years, else years.
export function describeAge(dateOfBirth: string | null, today = new Date()): string {
  if (!dateOfBirth) return "age unknown";
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  const days = Math.floor((today.getTime() - dob.getTime()) / 86_400_000);
  if (days < 0) return "age unknown";
  if (days <= 42) return `${days} days`;
  const months = Math.floor(days / 30.44);
  if (months < 24) return `${months} months`;
  return `${Math.floor(days / 365.25)} years`;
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
