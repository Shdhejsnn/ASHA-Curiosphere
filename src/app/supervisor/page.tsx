"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { clearSession, loadSession } from "@/lib/session";
import { alertsForRole, isEscalated, loadSupervisorData, markEscalated, ROLE_FORMS, ROLE_TABS, type SupervisorData } from "@/lib/supervisor";
import { ROLE_LABELS, type AppUser, type Role, type Village } from "@/lib/types";
import { AlertsTab } from "@/components/supervisor/AlertsTab";
import { ReviewTab } from "@/components/supervisor/ReviewTab";
import { ClaimsTab, ExportTab, HighRiskTab } from "@/components/supervisor/OtherTabs";

type Tab = (typeof ROLE_TABS)["anm"][number];
const TAB_LABEL: Record<Tab, string> = { alerts: "Alerts", review: "Check forms", highrisk: "High risk", claims: "Claims", export: "Export" };
const POLL_MS = 30_000;

/** Short two-tone beep for a new red alert (no audio file needed). */
function beep() {
  try {
    const ctx = new AudioContext();
    [880, 660].forEach((freq, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = freq;
      g.gain.value = 0.15;
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.25);
      o.stop(ctx.currentTime + i * 0.25 + 0.2);
    });
    setTimeout(() => void ctx.close(), 1000);
  } catch {
    // sound is a nice-to-have
  }
}

export default function SupervisorPage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [village, setVillage] = useState<Village | null>(null);
  const [data, setData] = useState<SupervisorData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("alerts");
  const [toast, setToast] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const knownAlerts = useRef<Set<string> | null>(null);
  const escalating = useRef<Set<string>>(new Set());

  const refresh = useCallback(async (u: AppUser) => {
    try {
      const d = await loadSupervisorData(u);
      // New red alerts since the last load: sound, notification and banner.
      const role = u.role as Exclude<Role, "asha">;
      const relevant = alertsForRole(role, d.alerts);
      if (knownAlerts.current) {
        const fresh = relevant.filter((a) => !knownAlerts.current!.has(a.id) && a.level === "red");
        if (fresh.length) {
          const who = fresh.map((a) => (a.member_id && d.people.get(a.member_id)?.name) || "someone").join(", ");
          setToast(`New danger alert: ${who}`);
          beep();
          if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("ASHA Awaaz: danger alert", { body: `${who}: ${fresh[0].reason}` });
        }
      }
      knownAlerts.current = new Set(relevant.map((a) => a.id));
      // Record escalation once a red alert has waited too long.
      for (const a of d.alerts) {
        if (a.status === "open" && isEscalated(a) && !escalating.current.has(a.id)) {
          escalating.current.add(a.id);
          void markEscalated(a.id).catch(() => escalating.current.delete(a.id));
        }
      }
      setData(d);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    if (session.role === "asha") {
      router.replace("/home");
      return;
    }
    setUser(session);
    setTab(ROLE_TABS[session.role as Exclude<Role, "asha">][0]);
    if (session.village_id)
      void supabase.from("villages").select("*").eq("id", session.village_id).maybeSingle().then(({ data: v }) => setVillage(v as Village | null));
    void refresh(session);

    // Live updates when an ASHA submits a form or raises an alert; polling as a backup.
    const channel = supabase
      .channel("supervisor")
      .on("postgres_changes", { event: "*", schema: "public", table: "alerts" }, () => void refresh(session))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "form_submissions" }, () => void refresh(session))
      .subscribe((status) => setLive(status === "SUBSCRIBED"));
    const poll = setInterval(() => void refresh(session), POLL_MS);
    return () => {
      clearInterval(poll);
      void supabase.removeChannel(channel);
    };
  }, [router, refresh]);

  if (!user) return null;
  const role = user.role as Exclude<Role, "asha">;
  const tabs = ROLE_TABS[role];
  const forms = ROLE_FORMS[role];
  const roleAlerts = data ? alertsForRole(role, data.alerts).filter((a) => a.status !== "closed") : [];
  const counts = data && {
    red: roleAlerts.filter((a) => a.level === "red").length,
    escalated: roleAlerts.filter((a) => isEscalated(a)).length,
    review: data.submissions.filter((s) => s.status === "submitted" && (!forms || forms.includes(s.form_code))).length,
    claims: data.incentives.filter((i) => i.status === "logged").length,
  };

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 pb-16 pt-4">
      <header className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">
            {ROLE_LABELS[user.role].en} · {ROLE_LABELS[user.role].hi}
          </p>
          <h1 className="text-2xl font-bold">{user.name}</h1>
          {village && (
            <p className="text-sm text-slate-600">
              {village.sub_centre}, {village.phc} · {data?.ashas.length ?? 0} ASHA{data?.ashas.length === 1 ? "" : "s"}
            </p>
          )}
          <p className="mt-1 text-xs text-slate-500">{live ? "● Live updates on" : "○ Refreshing every 30 seconds"}</p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={() => {
              clearSession();
              router.replace("/");
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            Log out
          </button>
          {typeof Notification !== "undefined" && Notification.permission === "default" && (
            <button type="button" onClick={() => void Notification.requestPermission()} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
              🔔 Allow alerts
            </button>
          )}
        </div>
      </header>

      {toast && (
        <div role="alert" className="mb-4 flex items-center justify-between gap-2 rounded-xl bg-red-700 p-3 font-semibold text-white">
          <span>🚨 {toast}</span>
          <button
            type="button"
            onClick={() => {
              setToast(null);
              setTab("alerts");
            }}
            className="rounded-lg bg-white px-3 py-1 text-sm text-red-800"
          >
            View
          </button>
        </div>
      )}
      {error && <p className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-red-900">{error}</p>}

      {counts && (
        <section className="mb-4 grid grid-cols-4 gap-2 text-center">
          <Stat value={counts.red} label="Danger" tone={counts.red ? "red" : "plain"} />
          <Stat value={counts.escalated} label="Escalated" tone={counts.escalated ? "red" : "plain"} />
          <Stat value={counts.review} label="To check" tone="plain" />
          <Stat value={counts.claims} label="Claim lines" tone="plain" />
        </section>
      )}

      <nav className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-slate-200 p-1" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`flex-1 whitespace-nowrap rounded-lg px-2 py-2 text-xs font-medium sm:px-3 sm:text-sm ${tab === t ? "bg-white shadow-sm" : "text-slate-700"}`}
          >
            {TAB_LABEL[t]}
            {t === "alerts" && counts?.red ? ` (${counts.red})` : ""}
            {t === "review" && counts?.review ? ` (${counts.review})` : ""}
          </button>
        ))}
      </nav>

      {!data && !error && <p className="text-slate-500">Loading…</p>}
      {data && (
        <div role="tabpanel">
          {tab === "alerts" && <AlertsTab user={user} data={data} onChanged={() => void refresh(user)} />}
          {tab === "review" && <ReviewTab user={user} data={data} onChanged={() => void refresh(user)} />}
          {tab === "highrisk" && <HighRiskTab data={data} />}
          {tab === "claims" && <ClaimsTab user={user} data={data} onChanged={() => void refresh(user)} />}
          {tab === "export" && <ExportTab data={data} villageName={village?.name ?? "village"} />}
        </div>
      )}
    </main>
  );
}

function Stat({ value, label, tone }: { value: number; label: string; tone: "red" | "plain" }) {
  return (
    <div className={`rounded-xl border p-2 ${tone === "red" ? "border-red-300 bg-red-50 text-red-800" : "border-slate-200 bg-white"}`}>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs">{label}</p>
    </div>
  );
}
