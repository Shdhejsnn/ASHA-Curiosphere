"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadHousehold, type HouseholdRow } from "@/lib/data";
import { ageInDays, describeAge, weeksPregnant } from "@/lib/age";
import { Baby, ChevronRight, FolderOpen } from "lucide-react";
import { Badge, ListSkeleton, Notice, SectionTitle } from "@/components/ui";
import { useLang } from "@/lib/i18n";
import { formsForMember } from "@/forms/registry";
import { PageHeader } from "@/components/PageHeader";
import { formUrl, memberUrl } from "@/lib/routes";

export default function HouseholdPage() {
  return (
    <Suspense fallback={null}>
      <HouseholdPageContent />
    </Suspense>
  );
}

function HouseholdPageContent() {
  const id = useSearchParams().get("id") ?? "";
  const router = useRouter();
  const [household, setHousehold] = useState<HouseholdRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { t, lang } = useLang();

  useEffect(() => {
    if (!loadSession()) {
      router.replace("/");
      return;
    }
    loadHousehold(id).then(setHousehold, (e: Error) => setError(e.message));
  }, [id, router]);

  const today = new Date();

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-16">
      <PageHeader
        back="/households"
        title={household ? `${household.household_no}. ${household.head_name}` : t("Household", "घर")}
        subtitle={household?.landmark ?? undefined}
      />
      {error && <Notice tone="danger">{error}</Notice>}
      {!household && !error && <ListSkeleton rows={4} />}
      {household && (
        <>
          <Link href={formUrl("F1", { household: household.id })} className="card mb-6 flex min-h-16 items-center gap-3 p-4 transition active:scale-[0.99]">
            <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white">
              <FolderOpen className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{t("Family folder (F1)", "परिवार फ़ोल्डर (F1)")}</span>
              <span className="block text-sm text-ink-faint">{t("Last survey", "पिछला सर्वे")}: {household.last_survey_date ?? t("never", "कभी नहीं")}</span>
            </span>
            <ChevronRight className="h-5 w-5 text-ink-faint" aria-hidden />
          </Link>

          <SectionTitle en={`People (${household.members.length})`} hi={`लोग (${household.members.length})`} />
          <ul className="space-y-2">
            {household.members.map((m) => {
              const deceased = m.residence_status === "deceased";
              const forms = deceased ? [] : formsForMember(m, today);
              const weeks = m.is_pregnant ? weeksPregnant(m.lmp_date, today) : null;
              const days = ageInDays(m.date_of_birth, today);
              const newborn = days !== null && days <= 42;
              return (
                <li key={m.id}>
                  <Link href={memberUrl(m.id)} className={`card flex min-h-16 items-center gap-3 p-3 transition active:scale-[0.99] ${deceased ? "opacity-60" : ""}`}>
                    <span
                      aria-hidden
                      className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl font-bold ${m.is_pregnant ? "bg-pink-100 text-pink-700" : newborn ? "bg-sky-100 text-sky-700" : "bg-canvas text-ink-soft"}`}
                    >
                      {newborn ? <Baby className="h-5 w-5" /> : m.name[0]}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{m.name}</span>
                      <span className="block text-sm text-ink-faint">
                        {m.sex === "F" ? t("Female", "महिला") : m.sex === "M" ? t("Male", "पुरुष") : "?"} · {describeAge(m.date_of_birth, today, lang)}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {deceased && <Badge>{t("Deceased", "मृत")}</Badge>}
                        {m.is_pregnant && <Badge tone="pink">{t(`Pregnant ${weeks ?? "?"} wk`, `गर्भवती ${weeks ?? "?"} सप्ताह`)}</Badge>}
                        {newborn && <Badge tone="sky">{t("Newborn", "नवजात")}</Badge>}
                        {!deceased && <Badge tone="brand">{t(`${forms.length} forms`, `${forms.length} फ़ॉर्म`)}</Badge>}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-ink-faint" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}
