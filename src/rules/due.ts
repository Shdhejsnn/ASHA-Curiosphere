import { ageInDays, localDateISO, weeksPregnant } from "@/lib/age";
import { L, type Lang, type SubjectMember, type Values } from "@/forms/types";

// The ASHA's due list, worked out live from each person's record and the forms
// already submitted (no stored schedule to go stale). Schedules come from the
// official formats: HBNC days 1, 3, 7, 14, 21, 28, 42; HBYC at 3, 6, 9, 12 and
// 15 months; the National Immunization Schedule; ANC every 4 weeks (2 weeks
// from 28 weeks, or when high-risk); CBAC once a year for everyone 30+.

export interface SubmissionLite {
  form_code: string;
  visit_label: string | null;
  data: Values;
  submitted_at: string | null;
  risk_level?: string | null;
}

export interface AlertLite {
  id: string;
  member_id: string | null;
  level: "amber" | "red";
  reason: string;
  status: string;
  created_at: string;
}

export interface DueItem {
  memberId: string;
  memberName: string;
  formCode: string;
  visit?: string;
  title: Lang;
  due: string; // YYYY-MM-DD
  status: "overdue" | "today" | "soon";
  /** Lower comes first. */
  priority: number;
  alertId?: string;
}

const DAY = 86_400_000;
const addDays = (iso: string, days: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  return localDateISO(new Date(y, m - 1, d + days));
};
const daysBetween = (fromIso: string, toIso: string) => {
  const [a, b] = [fromIso, toIso].map((s) => {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d).getTime();
  });
  return Math.round((b - a) / DAY);
};

function statusOf(due: string, today: string): DueItem["status"] {
  const diff = daysBetween(today, due);
  return diff < 0 ? "overdue" : diff === 0 ? "today" : "soon";
}

const HBNC_DAYS = [1, 3, 7, 14, 21, 28, 42];
const HBYC_MONTHS = [3, 6, 9, 12, 15];

// National Immunization Schedule groups (age in days); JE is left out because
// it applies only in endemic districts.
export const VACCINE_GROUPS: { age: number; label: Lang; doses: string[] }[] = [
  { age: 0, label: L("birth doses (BCG, OPV-0, Hep B)", "जन्म के टीके (बीसीजी, ओपीवी-0, हेप बी)"), doses: ["bcg", "opv_0", "hepb_0"] },
  { age: 42, label: L("6-week vaccines", "6 सप्ताह के टीके"), doses: ["opv_1", "penta_1", "rvv_1", "fipv_1", "pcv_1"] },
  { age: 70, label: L("10-week vaccines", "10 सप्ताह के टीके"), doses: ["opv_2", "penta_2", "rvv_2"] },
  { age: 98, label: L("14-week vaccines", "14 सप्ताह के टीके"), doses: ["opv_3", "penta_3", "fipv_2", "rvv_3", "pcv_2"] },
  { age: 274, label: L("9-month vaccines (MR-1)", "9 महीने के टीके (एमआर-1)"), doses: ["mr_1", "pcv_booster", "vit_a_1"] },
  { age: 487, label: L("16-month vaccines (MR-2, boosters)", "16 महीने के टीके (एमआर-2, बूस्टर)"), doses: ["mr_2", "dpt_booster_1", "opv_booster", "vit_a_2"] },
  { age: 1826, label: L("DPT booster-2 (5 years)", "डीपीटी बूस्टर-2 (5 साल)"), doses: ["dpt_booster_2"] },
];

/** Doses recorded for a child across all immunisation forms (latest wins). */
export function dosesGiven(subs: SubmissionLite[]): Set<string> {
  const given = new Set<string>();
  for (const s of subs) {
    if (s.form_code !== "F8") continue;
    for (const [k, v] of Object.entries(s.data)) if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) given.add(k);
  }
  return given;
}

/** Due items for one person, at most one per form. */
export function dueForMember(member: SubjectMember, subs: SubmissionLite[], alerts: AlertLite[], today: Date): DueItem[] {
  if (member.residence_status !== "resident") return [];
  const t = localDateISO(today);
  const items: DueItem[] = [];
  const base = { memberId: member.id, memberName: member.name };
  const done = (code: string) => subs.filter((s) => s.form_code === code);
  const doneVisits = (code: string) => new Set(done(code).map((s) => s.visit_label).filter(Boolean) as string[]);
  const lastDate = (code: string) =>
    done(code)
      .map((s) => (s.submitted_at ? localDateISO(new Date(s.submitted_at)) : null))
      .filter((d): d is string => !!d)
      .sort()
      .at(-1) ?? null;
  const ageDays = ageInDays(member.date_of_birth, today);

  // 1. Open red alerts: follow-up visit within 48 hours of the alert.
  for (const a of alerts.filter((x) => x.member_id === member.id && x.status !== "closed" && x.level === "red")) {
    const due = addDays(localDateISO(new Date(a.created_at)), 2);
    items.push({ ...base, formCode: "ALERT", title: L(`Follow up danger sign: ${a.reason}`, `ख़तरे के लक्षण का फ़ॉलो-अप: ${a.reason}`), due, status: statusOf(due, t) === "soon" ? "today" : statusOf(due, t), priority: 0, alertId: a.id });
  }

  // 2. Newborn visits (HBNC).
  if (ageDays !== null && ageDays <= 45 && member.date_of_birth) {
    const visits = doneVisits("F3");
    const dob = member.date_of_birth;
    // Visits before the latest one done can no longer be made up (no day-3 visit on day 8).
    const lastDone = Math.max(0, ...HBNC_DAYS.filter((d) => visits.has(`day-${d}`)));
    const pending = HBNC_DAYS.filter((d) => d > lastDone && !visits.has(`day-${d}`)).map((d) => ({ d, due: addDays(dob, d === 1 ? 0 : d) }));
    const pastDue = pending.filter((p) => p.due <= t);
    const next = pastDue.at(-1) ?? pending.find((p) => daysBetween(t, p.due) <= 2);
    if (next) items.push({ ...base, formCode: "F3", visit: `day-${next.d}`, title: L(`Newborn visit, day ${next.d}`, `नवजात भ्रमण, दिन ${next.d}`), due: next.due, status: statusOf(next.due, t), priority: 1 });
  }

  // 3. Pregnancy: delivery soon, then ANC.
  if (member.is_pregnant && member.lmp_date) {
    const edd = addDays(member.lmp_date, 280);
    const toEdd = daysBetween(t, edd);
    if (toEdd <= 14)
      items.push({ ...base, formCode: "F7", title: L(toEdd >= 0 ? `Delivery due in ${toEdd} days: check birth plan` : `Delivery date passed ${-toEdd} days ago: confirm outcome`, toEdd >= 0 ? `प्रसव ${toEdd} दिन में: प्रसव योजना जाँचें` : `प्रसव की तारीख ${-toEdd} दिन पहले निकल गई: परिणाम पूछें`), due: toEdd >= 0 ? t : edd, status: toEdd >= 0 ? "today" : "overdue", priority: 2 });
    const weeks = weeksPregnant(member.lmp_date, today) ?? 0;
    const highRisk = done("F6").some((s) => s.risk_level === "amber" || s.risk_level === "red") || done("F5").some((s) => s.risk_level === "amber" || s.risk_level === "red");
    const interval = weeks >= 28 || highRisk ? 14 : 28;
    const last = lastDate("F6") ?? lastDate("F5");
    const due = last ? addDays(last, interval) : t;
    const ancDone = doneVisits("F6");
    const nextAnc = [1, 2, 3, 4, 5].find((n) => !ancDone.has(`anc-${n}`));
    if (nextAnc && toEdd > 0 && daysBetween(t, due) <= 3)
      items.push({ ...base, formCode: "F6", visit: `anc-${nextAnc}`, title: L(`ANC visit ${nextAnc}${highRisk ? " (high-risk)" : ""}`, `एएनसी भ्रमण ${nextAnc}${highRisk ? " (उच्च जोखिम)" : ""}`), due, status: statusOf(due, t), priority: highRisk ? 2 : 3 });
  }

  // 4. Young child visits (HBYC).
  if (ageDays !== null && ageDays >= 75 && ageDays <= 500 && member.date_of_birth) {
    const visits = doneVisits("F4");
    for (const m of HBYC_MONTHS) {
      const due = addDays(member.date_of_birth, Math.round(m * 30.44));
      const diff = daysBetween(t, due);
      if (!visits.has(`month-${m}`) && diff <= 7 && diff >= -45) {
        items.push({ ...base, formCode: "F4", visit: `month-${m}`, title: L(`Young child visit, ${m} months`, `छोटे बच्चे का भ्रमण, ${m} महीने`), due, status: statusOf(due, t), priority: 4 });
        break;
      }
    }
  }

  // 5. Vaccines (children under 6).
  if (ageDays !== null && ageDays < 6 * 365 && member.date_of_birth) {
    const imm = done("F8");
    if (imm.length === 0) {
      // No record yet: ask her to enter the card, rather than calling every dose overdue.
      items.push({ ...base, formCode: "F8", title: L("Enter immunisation record from the MCP card", "एमसीपी कार्ड से टीकाकरण रिकॉर्ड भरें"), due: t, status: "today", priority: ageDays <= 45 ? 3 : 6 });
    } else {
      const given = dosesGiven(imm);
      const group = VACCINE_GROUPS.find((g) => g.age <= ageDays + 7 && g.doses.some((d) => !given.has(d)));
      if (group) {
        const due = addDays(member.date_of_birth, group.age);
        items.push({ ...base, formCode: "F8", title: L(`Vaccines due: ${group.label.en}`, `टीके बाकी: ${group.label.hi}`), due, status: statusOf(due, t), priority: 3 });
      }
    }
  }

  // 6. TB treatment: daily dose while treatment is ongoing.
  const tb = done("F12")
    .filter((s) => s.visit_label === "dose")
    .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""));
  const lastTb = tb.at(0);
  if (lastTb && (!lastTb.data.outcome || lastTb.data.outcome === "ongoing"))
    items.push({ ...base, formCode: "F12", visit: "dose", title: L("TB dose today", "आज की टीबी खुराक"), due: t, status: "today", priority: 2 });

  // 7. Injectable contraceptive (Antara): every 3 months.
  const antara = done("F9").filter((s) => Array.isArray(s.data.method_in_use) && (s.data.method_in_use as string[]).includes("antara"));
  const lastAntara = antara.map((s) => (s.submitted_at ? localDateISO(new Date(s.submitted_at)) : null)).filter((d): d is string => !!d).sort().at(-1);
  if (lastAntara) {
    const due = addDays(lastAntara, 90);
    if (daysBetween(t, due) <= 7) items.push({ ...base, formCode: "F9", visit: "monthly", title: L("Antara injection due", "अंतरा इंजेक्शन बाकी"), due, status: statusOf(due, t), priority: 5 });
  }

  // 8. CBAC for adults 30+: once a year.
  if ((member.age_years ?? 0) >= 30) {
    const last = lastDate("F2");
    const due = last ? addDays(last, 365) : t;
    if (daysBetween(t, due) <= 0) items.push({ ...base, formCode: "F2", title: L("CBAC (NCD risk checklist)", "सीबैक (एनसीडी जोखिम जाँच)"), due, status: last ? statusOf(due, t) : "today", priority: 7 });
  }

  return items;
}

export function sortDue(items: DueItem[]): DueItem[] {
  const rank = { overdue: 0, today: 1, soon: 2 };
  return [...items].sort((a, b) => a.priority - b.priority || rank[a.status] - rank[b.status] || a.due.localeCompare(b.due));
}

/** The spoken morning briefing (Hindi by default): the top items by name, then a count of the rest. */
export function briefingText(ashaName: string, items: DueItem[], top = 5, lang: "en" | "hi" = "hi"): string {
  const first = ashaName.split(" ")[0];
  if (lang === "en") {
    if (!items.length) return `Good morning ${first}. No urgent visits today.`;
    const sorted = sortDue(items);
    const lines = sorted.slice(0, top).map((it, i) => `${i + 1}. ${it.memberName}: ${it.title.en}${it.status === "overdue" ? ", overdue" : ""}.`);
    const rest = sorted.length - top;
    const cbacRest = sorted.slice(top).filter((i) => i.formCode === "F2").length;
    const tail = rest > 0 ? (cbacRest === rest ? ` Also, ${rest} people are due for CBAC.` : ` Also, ${rest} more tasks are pending.`) : "";
    return `Good morning ${first}. Today's urgent work: ${lines.join(" ")}${tail}`;
  }
  if (!items.length) return `नमस्ते ${first} जी। आज कोई ज़रूरी भ्रमण बाकी नहीं है।`;
  const sorted = sortDue(items);
  const lines = sorted.slice(0, top).map((it, i) => `${i + 1}. ${it.memberName}: ${it.title.hi}${it.status === "overdue" ? ", देर हो गई है" : ""}।`);
  const rest = sorted.length - top;
  const cbacRest = sorted.slice(top).filter((i) => i.formCode === "F2").length;
  const tail =
    rest > 0
      ? cbacRest === rest
        ? ` इसके अलावा ${rest} लोगों का सीबैक बाकी है।`
        : ` इसके अलावा ${rest} और काम बाकी हैं।`
      : "";
  return `नमस्ते ${first} जी। आज के ज़रूरी काम: ${lines.join(" ")}${tail}`;
}
