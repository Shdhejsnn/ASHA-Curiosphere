"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Search, SearchX } from "lucide-react";
import { BottomNav } from "@/components/BottomNav";
import { SetupNotice } from "@/components/SetupNotice";
import { ageInDays, weeksPregnant } from "@/lib/age";
import { formUrl, householdUrl } from "@/lib/routes";
import { useAshaVillage } from "@/lib/useAshaVillage";
import type { Household } from "@/lib/types";
import { useLang } from "@/lib/i18n";
import { LangToggle } from "@/components/LangToggle";
import { Badge, EmptyState, LinkButton, ListSkeleton, Notice } from "@/components/ui";

export default function HouseholdsPage() {
  const { user, data, error } = useAshaVillage();
  const [q, setQ] = useState("");
  const { t } = useLang();

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!data) return [];
    if (!term) return data.households;
    return data.households.filter(
      (h) =>
        String(h.household_no) === term ||
        h.head_name.toLowerCase().includes(term) ||
        (h.landmark ?? "").toLowerCase().includes(term) ||
        h.members.some((m) => m.name.toLowerCase().includes(term))
    );
  }, [data, q]);

  if (!user) return null;

  return (
    <div className="min-h-screen pb-32">
      <main className="mx-auto max-w-md px-4">
        <header className="sticky top-0 z-20 -mx-4 border-b border-line/70 bg-canvas/90 px-4 pb-3 pt-5 backdrop-blur-md">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">{t("Houses", "घर")}</h1>
              <p className="text-sm text-ink-faint">{data ? t(`${data.households.length} households`, `${data.households.length} घर`) : "…"}</p>
            </div>
            <div className="flex gap-2">
              <LinkButton href={formUrl("F1")} variant="soft" className="text-sm">
                <Plus className="h-4 w-4" aria-hidden /> {t("New", "नया")}
              </LinkButton>
              <LangToggle />
            </div>
          </div>
          <label className="relative mt-3 block">
            <span className="sr-only">{t("Search by name, house number or landmark", "नाम, घर नंबर या पहचान से खोजें")}</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-faint" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("Search name, number or landmark", "नाम, नंबर या पहचान खोजें")}
              className="min-h-12 w-full rounded-2xl border border-line bg-white pl-11 pr-4 text-base shadow-sm placeholder:text-ink-faint focus:border-brand-500"
            />
          </label>
        </header>

        <div className="pt-4">
          {error?.missing && <SetupNotice detail={error.message} />}
          {error && !error.missing && <Notice tone="danger">{error.message}</Notice>}
          {!data && !error && <ListSkeleton rows={6} />}
          {data && list.length === 0 && <EmptyState icon={<SearchX className="h-6 w-6" />} en="No house matches" hi="कोई घर नहीं मिला" />}
          <ul className="space-y-3">
            {list.map((h) => (
              <li key={h.id}>
                <Link href={householdUrl(h.id)} className="card flex items-center gap-3 p-3.5 transition active:scale-[0.99]">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-brand-50 text-lg font-extrabold text-brand-700" aria-label={`House ${h.household_no}`}>
                    {h.household_no}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{h.head_name}</span>
                    <span className="block truncate text-sm text-ink-faint">
                      {t(`${h.members.length} people`, `${h.members.length} लोग`)}{h.landmark ? ` · ${h.landmark}` : ""}
                    </span>
                    <AttentionTags members={h.members} />
                  </span>
                  <ChevronRight className="h-5 w-5 shrink-0 text-ink-faint" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </main>
      <BottomNav />
    </div>
  );
}

function AttentionTags({ members }: { members: Household["members"] }) {
  const { t } = useLang();
  const tags: { key: string; text: string; tone: "pink" | "sky" }[] = [];
  for (const m of members) {
    if (m.residence_status !== "resident") continue;
    const first = m.name.split(" ")[0];
    if (m.is_pregnant) {
      const w = weeksPregnant(m.lmp_date);
      tags.push({ key: `${m.id}-p`, text: `${first} · ${t("pregnant", "गर्भवती")}${w !== null ? ` ${w} ${t("wk", "सप्ताह")}` : ""}`, tone: "pink" });
    }
    const d = ageInDays(m.date_of_birth);
    if (d !== null && d <= 42) tags.push({ key: `${m.id}-n`, text: `${first} · ${t("newborn", "नवजात")}`, tone: "sky" });
  }
  if (!tags.length) return null;
  return (
    <span className="mt-1.5 flex flex-wrap gap-1">
      {tags.map((t) => (
        <Badge key={t.key} tone={t.tone}>
          {t.text}
        </Badge>
      ))}
    </span>
  );
}
