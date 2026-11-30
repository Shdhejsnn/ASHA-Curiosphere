"use client";

import { Bell, ClipboardCheck, IndianRupee, LogOut, Siren, Timer } from "lucide-react";
import { ListSkeleton, Notice, Skeleton } from "@/components/ui";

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
    <div className="min-h-screen pb-16">
      <header className="bg-hero relative overflow-hidden px-4 pb-20 pt-6 text-white">
        <div aria-hidden className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto flex max-w-3xl items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-white/80">
              {ROLE_LABELS[user.role].en} · {ROLE_LABELS[user.role].hi}
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight">{user.name}</h1>
            {village && (
              <p className="mt-0.5 text-sm text-white/85">
                {village.sub_centre}, {village.phc} · {data?.ashas.length ?? 0} ASHA{data?.ashas.length === 1 ? "" : "s"}
              </p>
            )}
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold">
              <span className={`h-2 w-2 rounded-full ${live ? "bg-emerald-300 shadow-[0_0_0_3px_rgb(110_231_183/0.3)]" : "bg-white/60"}`} aria-hidden />
              {live ? "Live updates on" : "Refreshing every 30 seconds"}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => {
                clearSession();
                router.replace("/");
              }}
              aria-label="Log out"
              className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25 active:scale-95"
            >
              <LogOut className="h-5 w-5" aria-hidden />
            </button>
            {typeof Notification !== "undefined" && Notification.permission === "default" && (
              <button type="button" onClick={() => void Notification.requestPermission()} className="inline-flex min-h-10 items-center gap-1 rounded-xl bg-white/15 px-3 text-xs font-semibold ring-1 ring-white/25">
                <Bell className="h-3.5 w-3.5" aria-hidden /> Allow alerts
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative mx-auto -mt-14 max-w-3xl px-4">
        <section aria-label="Summary" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat icon={<Siren className="h-5 w-5" />} value={counts?.red} label="Danger" tone={counts?.red ? "red" : "plain"} />
          <Stat icon={<Timer className="h-5 w-5" />} value={counts?.escalated} label="Escalated" tone={counts?.escalated ? "red" : "plain"} />
          <Stat icon={<ClipboardCheck className="h-5 w-5" />} value={counts?.review} label="To check" tone="plain" />
          <Stat icon={<IndianRupee className="h-5 w-5" />} value={counts?.claims} label="Claim lines" tone="plain" />
        </section>

        {toast && (
          <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-2xl bg-red-600 p-3.5 font-semibold text-white shadow-[var(--shadow-float)]">
            <span className="flex items-center gap-2">
              <span className="relative flex h-3 w-3 shrink-0">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-white" />
              </span>
              {toast}
            </span>
            <button
              type="button"
              onClick={() => {
                setToast(null);
                setTab("alerts");
              }}
              className="min-h-10 shrink-0 rounded-xl bg-white px-4 text-sm font-bold text-red-700"
            >
              View
            </button>
          </div>
        )}
        {error && <Notice tone="danger" className="mb-4">{error}</Notice>}

        <nav className="mb-4 flex gap-1 overflow-x-auto rounded-2xl bg-white p-1 shadow-sm ring-1 ring-line" role="tablist">
          {tabs.map((t) => {
            const n = t === "alerts" ? counts?.red : t === "review" ? counts?.review : 0;
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold transition ${tab === t ? "bg-brand-700 text-white shadow-sm" : "text-ink-soft hover:bg-canvas"}`}
              >
                {TAB_LABEL[t]}
                {!!n && <span className={`rounded-full px-1.5 text-xs ${tab === t ? "bg-white/25" : t === "alerts" ? "bg-red-600 text-white" : "bg-brand-100 text-brand-800"}`}>{n}</span>}
              </button>
            );
          })}
        </nav>

        {!data && !error && <ListSkeleton rows={4} />}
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
    </div>
  );
}

function Stat({ icon, value, label, tone }: { icon: React.ReactNode; value: number | undefined; label: string; tone: "red" | "plain" }) {
  return (
    <div className={`card flex items-center gap-3 p-3 ${tone === "red" ? "!border-red-200 !bg-red-50" : ""}`}>
      <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone === "red" ? "bg-red-600 text-white" : "bg-brand-50 text-brand-700"}`}>
        {icon}
      </span>
      <div>
        {value === undefined ? <Skeleton className="h-7 w-8" /> : <p className={`text-2xl font-extrabold leading-none ${tone === "red" ? "text-red-700" : "text-ink"}`}>{value}</p>}
        <p className="mt-0.5 text-xs font-semibold text-ink-soft">{label}</p>
      </div>
    </div>
  );
}
