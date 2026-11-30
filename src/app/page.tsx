"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, MISSING_TABLE_CODES } from "@/lib/supabase";
import { loadSession, saveSession } from "@/lib/session";
import { ROLE_LABELS, type AppUser } from "@/lib/types";
import { SetupNotice } from "@/components/SetupNotice";
import { ChevronRight, Mic, ShieldCheck, TriangleAlert } from "lucide-react";
import { Button, Notice, Skeleton } from "@/components/ui";
import { useLang } from "@/lib/i18n";
import { LangToggle } from "@/components/LangToggle";

type LoadState =
  | { kind: "loading" }
  | { kind: "ready"; users: AppUser[] }
  | { kind: "no-tables"; detail: string }
  | { kind: "error"; message: string };

const ROLE_ORDER = ["asha", "anm", "facilitator", "cho", "mo"];

export default function LoginPage() {
  const router = useRouter();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [selected, setSelected] = useState<AppUser | null>(null);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const { t, pick } = useLang();

  useEffect(() => {
    const existing = loadSession();
    if (existing) {
      router.replace(existing.role === "asha" ? "/home" : "/supervisor");
      return;
    }
    (async () => {
      const { data, error } = await supabase
        .from("app_users")
        .select("id, role, name, phone, language, village_id, supervisor_id");
      if (error) {
        setState(
          MISSING_TABLE_CODES.has(error.code)
            ? { kind: "no-tables", detail: error.message }
            : { kind: "error", message: error.message }
        );
        return;
      }
      const users = (data as AppUser[]).sort(
        (a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role)
      );
      setState({ kind: "ready", users });
    })();
  }, [router]);

  async function submitPin(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setChecking(true);
    setPinError(null);
    // DEMO ONLY: PIN checked against the demo_pin column. Replaced by real auth later.
    const { data, error } = await supabase
      .from("app_users")
      .select("id")
      .eq("id", selected.id)
      .eq("demo_pin", pin)
      .maybeSingle();
    setChecking(false);
    if (error) {
      setPinError(error.message);
      return;
    }
    if (!data) {
      setPinError(t("Wrong PIN.", "गलत पिन।"));
      setPin("");
      return;
    }
    saveSession(selected);
    router.push("/home");
  }

  const initials = (name: string) =>
    name
      .replace(/^Dr\.?\s*/i, "")
      .split(" ")
      .map((w) => w[0])
      .slice(0, 2)
      .join("");

  return (
    <main className="min-h-screen">
      <section className="bg-hero relative overflow-hidden px-5 pb-16 pt-12 text-white">
        <div aria-hidden className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div aria-hidden className="absolute -bottom-20 left-8 h-48 w-48 rounded-full bg-saffron-400/20 blur-3xl" />
        <div className="relative mx-auto max-w-md">
          <div className="flex items-start justify-between">
            <div className="bg-voice grid h-14 w-14 place-items-center rounded-2xl shadow-lg ring-4 ring-white/15">
              <Mic className="h-7 w-7" aria-hidden />
            </div>
            <LangToggle tone="onDark" />
          </div>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight">ASHA Awaaz</h1>
          <p className="mt-2 text-lg font-medium text-white/90">{t("Speak the visit. The form fills itself.", "बोलिए, फ़ॉर्म अपने आप भरेगा।")}</p>
          <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
            {[t("14 official forms", "14 सरकारी फ़ॉर्म"), t("Works offline", "बिना नेटवर्क चलता है"), t("Hindi voice", "हिंदी आवाज़")].map((chip) => (
              <span key={chip} className="rounded-full bg-white/15 px-3 py-1 ring-1 ring-white/20">
                {chip}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="relative mx-auto -mt-8 max-w-md px-4 pb-10">
        {state.kind === "loading" && (
          <div className="card space-y-3 p-4">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        )}
        {state.kind === "no-tables" && <SetupNotice detail={state.detail} />}
        {state.kind === "error" && (
          <Notice tone="danger" icon={<TriangleAlert className="h-5 w-5" />}>
            {t("Could not reach the database", "डेटाबेस से जुड़ नहीं पाए")}: {state.message}
          </Notice>
        )}

        {state.kind === "ready" && !selected && (
          <section className="card p-4">
            <h2 className="mb-3 text-lg font-bold">{t("Who is using the app?", "कौन लॉग इन कर रहा है?")}</h2>
            <ul className="space-y-2">
              {state.users.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => setSelected(u)}
                    className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-line bg-white p-3 text-left transition hover:border-brand-200 hover:bg-brand-50/50 active:scale-[0.99]"
                  >
                    <span
                      aria-hidden
                      className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-base font-bold ${u.role === "asha" ? "bg-voice text-white" : "bg-brand-100 text-brand-800"}`}
                    >
                      {initials(u.name)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-semibold">{u.name}</span>
                      <span className="text-sm text-ink-faint">
                        {pick(ROLE_LABELS[u.role])}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 text-ink-faint" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-ink-faint">
              <ShieldCheck className="h-4 w-4" aria-hidden /> {t("Demo only: made-up village and people.", "केवल डेमो: काल्पनिक गाँव और लोग।")}
            </p>
          </section>
        )}

        {state.kind === "ready" && selected && (
          <form onSubmit={submitPin} className="card p-5">
            <div className="flex items-center gap-3">
              <span aria-hidden className={`grid h-12 w-12 place-items-center rounded-2xl font-bold ${selected.role === "asha" ? "bg-voice text-white" : "bg-brand-100 text-brand-800"}`}>
                {initials(selected.name)}
              </span>
              <div>
                <p className="text-lg font-bold">{selected.name}</p>
                <p className="text-sm text-ink-faint">{pick(ROLE_LABELS[selected.role])}</p>
              </div>
            </div>
            <label htmlFor="pin" className="mt-5 block font-semibold">
              {t("4-digit PIN", "4 अंकों का पिन")}
            </label>
            <input
              id="pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              pattern="[0-9]{4}"
              maxLength={4}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
              className="mt-2 w-full rounded-2xl border-2 border-line bg-canvas px-4 py-4 text-center text-3xl tracking-[0.8em] focus:border-brand-500"
              autoFocus
            />
            {pinError && (
              <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-red-700" role="alert">
                <TriangleAlert className="h-4 w-4" aria-hidden /> {pinError}
              </p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Button
                variant="secondary"
                onClick={() => {
                  setSelected(null);
                  setPin("");
                  setPinError(null);
                }}
              >
                {t("Back", "वापस")}
              </Button>
              <Button type="submit" disabled={pin.length !== 4 || checking}>
                {checking ? t("Checking…", "जाँच रहे हैं…") : t("Log in", "लॉग इन")}
              </Button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
