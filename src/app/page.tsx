"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, MISSING_TABLE_CODES } from "@/lib/supabase";
import { loadSession, saveSession } from "@/lib/session";
import { ROLE_LABELS, type AppUser } from "@/lib/types";
import { SetupNotice } from "@/components/SetupNotice";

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

  useEffect(() => {
    if (loadSession()) {
      router.replace("/home");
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
      setPinError("Wrong PIN. गलत पिन।");
      setPin("");
      return;
    }
    saveSession(selected);
    router.push("/home");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col px-4 py-8">
      <header className="mb-8 text-center">
        <div className="mx-auto mb-3 h-16 w-16 rounded-2xl bg-teal-700 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="h-full w-full" />
        </div>
        <h1 className="text-3xl font-bold text-teal-800">ASHA Awaaz</h1>
        <p className="mt-1 text-sm text-slate-600">बोलिए, फ़ॉर्म अपने आप भरेगा · Speak, the form fills itself</p>
      </header>

      {state.kind === "loading" && <p className="text-center text-slate-500">Loading…</p>}
      {state.kind === "no-tables" && <SetupNotice detail={state.detail} />}
      {state.kind === "error" && (
        <p className="rounded-xl border border-red-300 bg-red-50 p-4 text-red-900">
          Could not reach the database: {state.message}
        </p>
      )}

      {state.kind === "ready" && !selected && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Who is using the app? · कौन लॉग इन कर रहा है?</h2>
          <ul className="space-y-3">
            {state.users.map((u) => (
              <li key={u.id}>
                <button
                  onClick={() => setSelected(u)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm active:bg-teal-50"
                >
                  <span>
                    <span className="block text-lg font-semibold">{u.name}</span>
                    <span className="text-sm text-slate-600">
                      {ROLE_LABELS[u.role].en} · {ROLE_LABELS[u.role].hi}
                    </span>
                  </span>
                  <span aria-hidden className="text-2xl text-teal-700">›</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center text-xs text-slate-500">
            Demo only: made-up village and people. PINs are on the demo sheet.
          </p>
        </section>
      )}

      {state.kind === "ready" && selected && (
        <form onSubmit={submitPin} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-lg font-semibold">{selected.name}</p>
          <p className="mb-4 text-sm text-slate-600">{ROLE_LABELS[selected.role].en}</p>
          <label htmlFor="pin" className="mb-2 block text-sm font-medium">
            4-digit PIN · पिन डालें
          </label>
          <input
            id="pin"
            inputMode="numeric"
            autoComplete="off"
            pattern="[0-9]{4}"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
            className="w-full rounded-lg border border-slate-300 px-4 py-3 text-center text-2xl tracking-[0.5em]"
            autoFocus
          />
          {pinError && <p className="mt-2 text-sm text-red-700">{pinError}</p>}
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setPin("");
                setPinError(null);
              }}
              className="flex-1 rounded-lg border border-slate-300 py-3 font-medium"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={pin.length !== 4 || checking}
              className="flex-1 rounded-lg bg-teal-700 py-3 font-semibold text-white disabled:opacity-40"
            >
              {checking ? "Checking…" : "Log in"}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
