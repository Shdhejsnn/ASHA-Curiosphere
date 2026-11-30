"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, MISSING_TABLE_CODES } from "@/lib/supabase";
import { clearSession, loadSession } from "@/lib/session";
import { ROLE_LABELS, type AppUser, type Household, type Village } from "@/lib/types";
import { ageInDays, weeksPregnant } from "@/lib/age";
import { SetupNotice } from "@/components/SetupNotice";
import { TodayPanel } from "@/components/TodayPanel";

type Data = { village: Village | null; households: Household[] };

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  );
}

function HomeContent() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<{ missing: boolean; message: string } | null>(null);
  const search = useSearchParams();
  const saved = search.get("saved");
  const earned = Number(search.get("earned") ?? 0);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    if (session.role !== "asha") {
      router.replace("/supervisor");
      return;
    }
    setUser(session);
    (async () => {
      const [villageRes, householdsRes] = await Promise.all([
        session.village_id
          ? supabase.from("villages").select("*").eq("id", session.village_id).maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabase
          .from("households")
          .select(
            "id, household_no, head_name, landmark, phone, members(id, household_id, name, sex, date_of_birth, age_years, relation_to_head, residence_status, is_pregnant, lmp_date)"
          )
          .eq("village_id", session.village_id ?? "")
          .order("household_no"),
      ]);
      const err = villageRes.error ?? householdsRes.error;
      if (err) {
        setError({ missing: MISSING_TABLE_CODES.has(err.code), message: err.message });
        return;
      }
      setData({ village: villageRes.data as Village | null, households: householdsRes.data as Household[] });
    })();
  }, [router]);

  const counts = useMemo(() => {
    const people = data?.households.flatMap((h) => h.members) ?? [];
    const residents = people.filter((m) => m.residence_status === "resident");
    return {
      households: data?.households.length ?? 0,
      people: residents.length,
      pregnant: residents.filter((m) => m.is_pregnant).length,
      newborns: residents.filter((m) => {
        const d = ageInDays(m.date_of_birth);
        return d !== null && d <= 42;
      }).length,
      under5: residents.filter((m) => {
        const d = ageInDays(m.date_of_birth);
        return d !== null && d > 42 && d < 5 * 365.25;
      }).length,
      adults30: residents.filter((m) => (m.age_years ?? 0) >= 30).length,
    };
  }, [data]);

  if (!user) return null;

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-16 pt-4">
      <header className="mb-4 flex items-start justify-between">
        <div>
          <p className="text-sm text-slate-600">
            {ROLE_LABELS[user.role].en} · {ROLE_LABELS[user.role].hi}
          </p>
          <h1 className="text-2xl font-bold">{user.name}</h1>
          {data?.village && (
            <p className="text-sm text-slate-600">
              {data.village.name}, {data.village.sub_centre}, {data.village.district}
            </p>
          )}
        </div>
        <button
          onClick={() => {
            clearSession();
            router.replace("/");
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          Log out
        </button>
      </header>

      {error?.missing && <SetupNotice detail={error.message} />}
      {error && !error.missing && (
        <p className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900">{error.message}</p>
      )}
      {!data && !error && <p className="text-slate-500">Loading village…</p>}

      {data && (
        <>
          <section aria-label="Village summary" className="mb-6 grid grid-cols-3 gap-2">
            <Tile label="Households" hi="घर" value={counts.households} />
            <Tile label="People" hi="लोग" value={counts.people} />
            <Tile label="Pregnant" hi="गर्भवती" value={counts.pregnant} />
            <Tile label="Newborns" hi="नवजात" value={counts.newborns} />
            <Tile label="Under 5" hi="5 साल से कम" value={counts.under5} />
            <Tile label="Adults 30+" hi="30+ वयस्क" value={counts.adults30} />
          </section>

          {user.role !== "asha" && (
            <p className="mb-4 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
              Supervisor alerts and form checking arrive in Phase 4. For now you can see the village.
            </p>
          )}

          {saved && (
            <p role="status" className="mb-4 rounded-xl bg-teal-700 p-3 font-medium text-white">
              Form submitted · फ़ॉर्म जमा हो गया
              {earned > 0 && <span className="block text-sm font-normal">Incentive logged: ₹{earned}</span>}
            </p>
          )}

          {user.role === "asha" && (
            <TodayPanel ashaId={user.id} ashaName={user.name} members={data.households.flatMap((h) => h.members)} />
          )}

          {user.role === "asha" && (
            <div className="mb-6 grid grid-cols-3 gap-2">
              <Link href="/form/F1" className="rounded-xl border border-teal-700 bg-teal-50 p-3 text-center font-medium text-teal-900">
                + New house
                <span className="block text-sm font-normal">नया घर</span>
              </Link>
              <Link href="/form/F14" className="rounded-xl border border-teal-700 bg-teal-50 p-3 text-center font-medium text-teal-900">
                Village meeting
                <span className="block text-sm font-normal">गाँव की बैठक</span>
              </Link>
              <Link href="/incentives" className="rounded-xl border border-teal-700 bg-teal-50 p-3 text-center font-medium text-teal-900">
                My incentives
                <span className="block text-sm font-normal">मेरी प्रोत्साहन राशि</span>
              </Link>
            </div>
          )}

          <h2 className="mb-2 text-lg font-semibold">Households · घर</h2>
          <ul className="space-y-2">
            {data.households.map((h) => (
              <li key={h.id}>
                <Link href={`/household/${h.id}`} className="block rounded-xl border border-slate-200 bg-white p-3 shadow-sm active:bg-teal-50">
                  <span className="flex items-center justify-between">
                    <span className="font-semibold">
                      {h.household_no}. {h.head_name}
                    </span>
                    <span aria-hidden className="text-xl text-slate-400">›</span>
                  </span>
                  <span className="block text-sm text-slate-600">
                    {h.members.length} people{h.landmark ? ` · ${h.landmark}` : ""}
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {h.members.map((m) => (
                      <MemberTags key={m.id} member={m} />
                    ))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>

          <SystemCheck />
        </>
      )}
    </main>
  );
}

function Tile({ label, hi, value }: { label: string; hi: string; value: number }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-center shadow-sm">
      <p className="text-2xl font-bold text-teal-800">{value}</p>
      <p className="text-xs font-medium">{label}</p>
      <p className="text-xs text-slate-500">{hi}</p>
    </div>
  );
}

function MemberTags({ member }: { member: Household["members"][number] }) {
  const tags: { text: string; className: string }[] = [];
  const days = ageInDays(member.date_of_birth);
  if (member.is_pregnant) {
    const w = weeksPregnant(member.lmp_date);
    tags.push({ text: `Pregnant${w !== null ? ` ${w} wk` : ""}`, className: "bg-pink-100 text-pink-900" });
  }
  if (days !== null && days <= 42) tags.push({ text: "Newborn", className: "bg-sky-100 text-sky-900" });
  if ((member.age_years ?? 0) >= 30) tags.push({ text: "CBAC", className: "bg-violet-100 text-violet-900" });
  if (member.residence_status !== "resident")
    tags.push({ text: "Away", className: "bg-slate-100 text-slate-700" });
  // Only the tags that need attention appear on the household card.
  const shown = tags.filter((t) => t.text !== "CBAC" && t.text !== "Away");
  return (
    <>
      {shown.map((t) => (
        <span key={t.text} className={`rounded-full px-2 py-0.5 text-xs font-medium ${t.className}`}>
          {member.name.split(" ")[0]}: {t.text}
        </span>
      ))}
    </>
  );
}

function SystemCheck() {
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <section className="mt-8 rounded-xl border border-dashed border-slate-300 p-3 text-sm">
      <p className="font-medium">System check</p>
      <p className="text-slate-600">Asks Gemini to turn &quot;ek sau pachaas by sau&quot; into digits.</p>
      <button
        onClick={async () => {
          setBusy(true);
          setResult(null);
          try {
            const res = await fetch("/api/system-check");
            const json = await res.json();
            setResult(json.ok ? `OK: "${json.answer}" (model ${json.model})` : `Failed: ${json.error}`);
          } catch (err) {
            setResult(`Failed: ${err instanceof Error ? err.message : String(err)}`);
          } finally {
            setBusy(false);
          }
        }}
        disabled={busy}
        className="mt-2 rounded-lg bg-slate-800 px-3 py-2 text-white disabled:opacity-40"
      >
        {busy ? "Checking…" : "Test Gemini"}
      </button>
      {result && <p className="mt-2 break-words">{result}</p>}
    </section>
  );
}
