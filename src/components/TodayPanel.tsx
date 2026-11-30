"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadAlerts, loadSubmissions, type AlertRow, type SubmissionRow } from "@/lib/data";
import { briefingText, dueForMember, sortDue, type DueItem } from "@/rules/due";
import type { SubjectMember } from "@/forms/types";
import { speak, stopSpeaking } from "@/lib/speak";
import { alertUrl, formUrl, memberUrl } from "@/lib/routes";
import { CalendarCheck, ChevronRight, CircleAlert, Clock, RotateCcw, Square, TriangleAlert, Volume2 } from "lucide-react";
import { Badge, Skeleton } from "@/components/ui";
import { useLang } from "@/lib/i18n";

const STATUS: Record<DueItem["status"], { tone: "red" | "brand" | "neutral"; label: { en: string; hi: string }; Icon: typeof Clock }> = {
  overdue: { tone: "red", label: { en: "Overdue", hi: "देर" }, Icon: CircleAlert },
  today: { tone: "brand", label: { en: "Today", hi: "आज" }, Icon: CalendarCheck },
  soon: { tone: "neutral", label: { en: "Soon", hi: "जल्द" }, Icon: Clock },
};

/** Today's work for the ASHA, in priority order, with the spoken morning briefing. */
export function TodayPanel({ ashaId, ashaName, members }: { ashaId: string; ashaName: string; members: SubjectMember[] }) {
  const [subs, setSubs] = useState<SubmissionRow[] | null>(null);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const { t, pick, lang } = useLang();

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
    const lite = alerts.map((a) => ({ id: a.id, member_id: a.member_id, level: a.level, reason: a.details?.[0]?.reason[lang] ?? a.reason, status: a.status, created_at: a.created_at }));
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
  }, [subs, alerts, members, lang]);

  if (!subs)
    return (
      <div className="card mb-4 space-y-3 p-4" role="status" aria-label={t("Loading today's visits", "आज के काम लोड हो रहे हैं")}>
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );

  const urgent = items.filter((i) => i.formCode !== "F2");
  const cbac = items.filter((i) => i.formCode === "F2");
  const shown = showAll ? urgent : urgent.slice(0, 6);

  return (
    <section className="card mb-4 overflow-hidden" aria-labelledby="today-heading">
      <div className="flex items-center justify-between gap-3 p-4 pb-2">
        <div>
          <h2 id="today-heading" className="text-lg font-bold leading-tight">
            {t("Today's visits", "आज के काम")}
          </h2>
          <p className="text-sm text-ink-faint">
            {t(`${urgent.length} visits`, `${urgent.length} भ्रमण`)}{cbac.length ? ` + ${cbac.length} ${t("CBAC", "सीबैक")}` : ""}
          </p>
        </div>
        <button
          type="button"
          aria-pressed={speaking}
          onClick={async () => {
            if (speaking) {
              stopSpeaking();
              setSpeaking(false);
              return;
            }
            setSpeaking(true);
            await speak(briefingText(ashaName, items, 5, lang));
            setSpeaking(false);
          }}
          className={`relative inline-flex min-h-12 shrink-0 items-center gap-2 rounded-2xl px-4 font-semibold text-white shadow-sm ${speaking ? "bg-ink" : "bg-voice"}`}
        >
          {speaking ? <Square className="h-4 w-4 fill-current" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
          {speaking ? t("Stop", "रोकें") : t("Briefing", "सुनें")}
        </button>
      </div>

      <ul className="px-2 pb-2">
        {shown.map((it) => {
          const href =
            it.formCode === "ALERT"
              ? alertUrl(it.alertId ?? "")
              : it.formCode === "RETURNED"
                ? memberUrl(it.memberId)
                : formUrl(it.formCode, { member: it.memberId, visit: it.visit });
          const isAlert = it.formCode === "ALERT";
          const isReturned = it.formCode === "RETURNED";
          const st = STATUS[it.status];
          return (
            <li key={`${it.memberId}-${it.formCode}-${it.visit ?? ""}`}>
              <Link
                href={href}
                className={`flex min-h-16 items-center gap-3 rounded-2xl p-2.5 transition active:scale-[0.99] ${isAlert ? "bg-red-50 hover:bg-red-100" : "hover:bg-canvas"}`}
              >
                <span
                  aria-hidden
                  className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${isAlert ? "bg-red-600 text-white" : isReturned ? "bg-saffron-100 text-saffron-700" : "bg-brand-50 text-brand-700"}`}
                >
                  {isAlert ? <TriangleAlert className="h-5 w-5" /> : isReturned ? <RotateCcw className="h-5 w-5" /> : <span className="text-sm font-bold">{it.formCode}</span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{it.memberName}</span>
                  <span className={`block truncate text-sm ${isAlert ? "font-semibold text-red-700" : isReturned ? "font-medium text-saffron-700" : "text-ink-soft"}`}>{pick(it.title)}</span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={st.tone}>
                    <st.Icon className="h-3 w-3" aria-hidden />
                    {pick(st.label)}
                  </Badge>
                  <ChevronRight className="h-4 w-4 text-ink-faint" aria-hidden />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {urgent.length > 6 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="min-h-12 w-full border-t border-line text-sm font-semibold text-brand-700">
          {showAll ? t("Show fewer", "कम दिखाएँ") : t(`Show all ${urgent.length}`, `सभी ${urgent.length} देखें`)}
        </button>
      )}
      {urgent.length === 0 && (
        <p className="px-4 pb-4 text-ink-soft">
          {t("No urgent visits today.", "आज कोई ज़रूरी भ्रमण नहीं।")}
        </p>
      )}
    </section>
  );
}
