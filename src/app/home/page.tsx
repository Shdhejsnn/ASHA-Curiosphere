"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Baby, CircleCheck, HeartPulse, House, LogOut, MapPin, Plus, Users, UsersRound } from "lucide-react";
import { SyncStatus } from "@/components/SyncStatus";
import { clearSession } from "@/lib/session";
import { ageInDays } from "@/lib/age";
import { SetupNotice } from "@/components/SetupNotice";
import { TodayPanel } from "@/components/TodayPanel";
import { BottomNav } from "@/components/BottomNav";
import { formUrl } from "@/lib/routes";
import { useAshaVillage } from "@/lib/useAshaVillage";
import { ListSkeleton, Notice, Skeleton } from "@/components/ui";
import { useLang } from "@/lib/i18n";
import { LangToggle } from "@/components/LangToggle";

export default function HomePage() {
  return (
    <Suspense fallback={null}>
      <HomeContent />
    </Suspense>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? { en: "Good morning", hi: "सुप्रभात" } : h < 17 ? { en: "Good afternoon", hi: "नमस्ते" } : { en: "Good evening", hi: "शुभ संध्या" };
}

function HomeContent() {
  const router = useRouter();
  const { user, data, error } = useAshaVillage();
  const { t } = useLang();
  const search = useSearchParams();
  const saved = search.get("saved");
  const earned = Number(search.get("earned") ?? 0);

  const counts = useMemo(() => {
    const residents = (data?.households.flatMap((h) => h.members) ?? []).filter((m) => m.residence_status === "resident");
    return {
      households: data?.households.length ?? 0,
      people: residents.length,
      pregnant: residents.filter((m) => m.is_pregnant).length,
      newborns: residents.filter((m) => {
        const d = ageInDays(m.date_of_birth);
        return d !== null && d <= 42;
      }).length,
    };
  }, [data]);

  if (!user) return null;
  const g = greeting();
  const first = user.name.split(" ")[0];

  return (
    <div className="min-h-screen pb-32">
      <header className="bg-hero relative overflow-hidden px-4 pb-20 pt-6 text-white">
        <div aria-hidden className="absolute -right-10 -top-14 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="relative mx-auto flex max-w-md items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-white/80">
              {t(g.en, g.hi)}
            </p>
            <h1 className="mt-0.5 text-3xl font-extrabold tracking-tight">{t(`Hello, ${first}`, `नमस्ते, ${first}`)}</h1>
            {data?.village ? (
              <p className="mt-1 flex items-center gap-1 text-sm text-white/85">
                <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                <span className="truncate">
                  {data.village.name} · {data.village.district}
                </span>
              </p>
            ) : (
              <Skeleton className="mt-2 h-4 w-40 opacity-30" />
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <LangToggle tone="onDark" />
            <button
              type="button"
              onClick={() => {
                clearSession();
                router.replace("/");
              }}
              aria-label={t("Log out", "लॉग आउट")}
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 active:scale-95"
            >
              <LogOut className="h-5 w-5" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto -mt-14 max-w-md px-4">
        <section aria-label="Village summary" className="card mb-4 grid grid-cols-4 divide-x divide-line p-1">
          <Stat icon={<House className="h-4 w-4" />} value={counts.households} en="Houses" hi="घर" loading={!data} />
          <Stat icon={<Users className="h-4 w-4" />} value={counts.people} en="People" hi="लोग" loading={!data} />
          <Stat icon={<HeartPulse className="h-4 w-4" />} value={counts.pregnant} en="Pregnant" hi="गर्भवती" loading={!data} tone="text-pink-700" />
          <Stat icon={<Baby className="h-4 w-4" />} value={counts.newborns} en="Newborn" hi="नवजात" loading={!data} tone="text-sky-700" />
        </section>

        {error?.missing && <SetupNotice detail={error.message} />}
        {error && !error.missing && <Notice tone="danger">{error.message}</Notice>}

        {saved && (
          <Notice tone="success" icon={<CircleCheck className="h-5 w-5" />} className="mb-4">
            <p className="font-semibold">
              {saved === "phone" ? t("Saved on the phone", "फ़ोन में सेव") : t("Form submitted", "फ़ॉर्म जमा हो गया")}
            </p>
            {saved === "phone" && <p className="text-white/85">{t("It will be sent when there is network.", "नेटवर्क आने पर भेजा जाएगा।")}</p>}
            {earned > 0 && <p className="text-white/85">{t("Incentive logged", "प्रोत्साहन राशि दर्ज")}: ₹{earned}</p>}
          </Notice>
        )}

        <SyncStatus />

        {!data && !error && <ListSkeleton rows={4} />}
        {data && <TodayPanel ashaId={user.id} ashaName={user.name} members={data.households.flatMap((h) => h.members)} />}

        {data && (
          <section aria-label="Quick actions" className="mb-6 grid grid-cols-2 gap-3">
            <QuickAction href={formUrl("F1")} icon={<Plus className="h-5 w-5" />} en="New house" hi="नया घर" />
            <QuickAction href={formUrl("F14")} icon={<UsersRound className="h-5 w-5" />} en="Village meeting" hi="गाँव की बैठक" />
          </section>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

function Stat({ icon, value, en, hi, loading, tone = "text-brand-700" }: { icon: React.ReactNode; value: number; en: string; hi: string; loading: boolean; tone?: string }) {
  const { t } = useLang();
  return (
    <div className="flex flex-col items-center px-1 py-3 text-center">
      <span className={`mb-1 ${tone}`} aria-hidden>
        {icon}
      </span>
      {loading ? <Skeleton className="h-7 w-8" /> : <span className="text-2xl font-extrabold leading-none text-ink">{value}</span>}
      <span className="mt-1 text-xs font-semibold text-ink-soft">{t(en, hi)}</span>
    </div>
  );
}

function QuickAction({ href, icon, en, hi }: { href: string; icon: React.ReactNode; en: string; hi: string }) {
  const { t } = useLang();
  return (
    <Link href={href} className="card flex min-h-16 items-center gap-3 p-3 transition active:scale-[0.98]">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 font-semibold leading-tight">{t(en, hi)}</span>
    </Link>
  );
}
