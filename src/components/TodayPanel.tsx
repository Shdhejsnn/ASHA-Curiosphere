"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadAlerts, loadSubmissions, type AlertRow, type SubmissionRow } from "@/lib/data";
import { briefingText, dueForMember, sortDue, type DueItem } from "@/rules/due";
import type { SubjectMember } from "@/forms/types";
import { speak, stopSpeaking } from "@/lib/speak";
import { alertUrl, formUrl, memberUrl } from "@/lib/routes";

const STATUS_STYLE: Record<DueItem["status"], string> = {
  overdue: "bg-red-100 text-red-800",
  today: "bg-teal-100 text-teal-900",
  soon: "bg-slate-100 text-slate-700",
};
const STATUS_LABEL: Record<DueItem["status"], string> = { overdue: "Overdue · देर", today: "Today · आज", soon: "Soon · जल्द" };

/** Today's work for the ASHA, in priority order, with the spoken morning briefing. */
export function TodayPanel({ ashaId, ashaName, members }: { ashaId: string; ashaName: string; members: SubjectMember[] }) {
  const [subs, setSubs] = useState<SubmissionRow[] | null>(null);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    Promise.all([loadSubmissions({ ashaId }), loadAlerts({ ashaId, openOnly: true })]).then(
      ([s, a]) => {
        setSubs(s);
        setAlerts(a);
      },
      () => setSubs([])
    );
    return () => stopSpeaking();
  }, [ashaId]);

  const items = useMemo(() => {
    if (!subs) return [];
    const byMember = new Map<string, SubmissionRow[]>();
    for (const s of subs) if (s.member_id) byMember.set(s.member_id, [...(byMember.get(s.member_id) ?? []), s]);
    const today = new Date();
    const lite = alerts.map((a) => ({ id: a.id, member_id: a.member_id, level: a.level, reason: a.details?.[0]?.reason.hi ?? a.reason, status: a.status, created_at: a.created_at }));
    const names = new Map(members.map((m) => [m.id, m.name]));
    const returned: DueItem[] = subs
      .filter((s) => s.status === "returned" && s.member_id)
      .map((s) => ({
        memberId: s.member_id as string,
        memberName: names.get(s.member_id as string) ?? "",
        formCode: "RETURNED",
        title: { en: `Returned by supervisor: ${s.review_note ?? "please check"}`, hi: `पर्यवेक्षक ने लौटाया: ${s.review_note ?? "कृपया जाँचें"}` },
        due: (s.submitted_at ?? "").slice(0, 10),
        status: "today" as const,
        priority: 1,
      }));
    return sortDue([...returned, ...members.flatMap((m) => dueForMember(m, byMember.get(m.id) ?? [], lite, today))]);
  }, [subs, alerts, members]);

  if (!subs) return <p className="mb-6 text-slate-500">Working out today&apos;s visits…</p>;

  const urgent = items.filter((i) => i.formCode !== "F2");
  const cbac = items.filter((i) => i.formCode === "F2");
  const shown = showAll ? urgent : urgent.slice(0, 6);

  return (
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm" aria-labelledby="today-heading">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 id="today-heading" className="text-lg font-semibold">
            Today · आज के काम
          </h2>
          <p className="text-sm text-slate-600">
            {urgent.length} visits{cbac.length ? ` · ${cbac.length} CBAC pending` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            if (speaking) {
              stopSpeaking();
              setSpeaking(false);
              return;
            }
            setSpeaking(true);
            await speak(briefingText(ashaName, items));
            setSpeaking(false);
          }}
          className="shrink-0 rounded-xl bg-indigo-700 px-3 py-3 font-semibold text-white"
        >
          {speaking ? "■ Stop" : "🔊 Briefing"}
        </button>
      </div>

      <ul className="mt-3 divide-y divide-slate-100">
        {shown.map((it) => {
          const href =
            it.formCode === "ALERT"
              ? alertUrl(it.alertId ?? "")
              : it.formCode === "RETURNED"
                ? memberUrl(it.memberId)
                : formUrl(it.formCode, { member: it.memberId, visit: it.visit });
          return (
            <li key={`${it.memberId}-${it.formCode}-${it.visit ?? ""}`}>
              <Link href={href} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{it.memberName}</span>
                  <span className={`block text-sm ${it.formCode === "ALERT" ? "font-semibold text-red-700" : it.formCode === "RETURNED" ? "font-semibold text-amber-800" : "text-slate-600"}`}>
                    {it.title.en}
                  </span>
                </span>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[it.status]}`}>{STATUS_LABEL[it.status]}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {urgent.length > 6 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-sm font-medium text-teal-800 underline">
          {showAll ? "Show fewer" : `Show all ${urgent.length}`}
        </button>
      )}
      {urgent.length === 0 && <p className="mt-2 text-slate-600">No urgent visits today. · आज कोई ज़रूरी भ्रमण नहीं।</p>}
    </section>
  );
}
