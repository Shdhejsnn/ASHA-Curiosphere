"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadSession } from "@/lib/session";
import { loadHousehold, type HouseholdRow } from "@/lib/data";
import { describeAge, weeksPregnant } from "@/lib/age";
import { formsForMember } from "@/forms/registry";
import { PageHeader } from "@/components/PageHeader";

export default function HouseholdPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [household, setHousehold] = useState<HouseholdRow | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        back="/home"
        title={household ? `${household.household_no}. ${household.head_name}` : "Household"}
        subtitle={household?.landmark ?? undefined}
      />
      {error && <p className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900">{error}</p>}
      {household && (
        <>
          <Link
            href={`/form/F1?household=${household.id}`}
            className="mb-6 block rounded-xl border border-teal-700 bg-teal-50 p-4"
          >
            <span className="block font-semibold text-teal-900">Household and family folder (F1)</span>
            <span className="text-sm text-teal-900/80">
              परिवार फ़ोल्डर · last survey {household.last_survey_date ?? "never"}
            </span>
          </Link>

          <h2 className="mb-2 text-lg font-semibold">People · लोग</h2>
          <ul className="space-y-2">
            {household.members.map((m) => {
              const deceased = m.residence_status === "deceased";
              const forms = deceased ? [] : formsForMember(m, today);
              const weeks = m.is_pregnant ? weeksPregnant(m.lmp_date, today) : null;
              return (
                <li key={m.id}>
                  <Link
                    href={`/member/${m.id}`}
                    className={`block rounded-xl border border-slate-200 bg-white p-3 shadow-sm ${deceased ? "opacity-60" : ""}`}
                  >
                    <span className="flex items-center justify-between">
                      <span className="font-semibold">{m.name}</span>
                      <span className="text-sm text-slate-500">
                        {m.sex ?? "?"}, {describeAge(m.date_of_birth)}
                      </span>
                    </span>
                    <span className="mt-1 block text-sm text-slate-600">
                      {deceased
                        ? "Deceased · मृत"
                        : `${m.is_pregnant ? `Pregnant ${weeks ?? "?"} weeks · ` : ""}${forms.length} forms apply`}
                    </span>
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
