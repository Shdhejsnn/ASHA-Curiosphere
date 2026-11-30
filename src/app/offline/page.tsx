"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadSession } from "@/lib/session";
import { getSnapshot, refreshSnapshot } from "@/offline/snapshot";
import { dropFailed, flushOutbox, onOutboxChange, pendingOps } from "@/offline/outbox";
import { deleteModel, downloadModel, isModelReady, loadRecognizer, transcribeOffline } from "@/offline/model";
import { MODEL_BYTES, MODEL_REPO } from "@/offline/asr";
import { startRecording } from "@/lib/recorder";
import { PageHeader } from "@/components/PageHeader";
import type { AppUser } from "@/lib/types";

const mb = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

export default function OfflinePage() {
  const router = useRouter();
  const [user, setUser] = useState<AppUser | null>(null);
  const [online, setOnline] = useState(true);
  const [queue, setQueue] = useState<Awaited<ReturnType<typeof pendingOps>>>([]);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  const [test, setTest] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (u: AppUser) => {
    setQueue(await pendingOps());
    setSavedAt((await getSnapshot(u.id))?.savedAt ?? null);
    setModelReady(await isModelReady());
    const est = await navigator.storage?.estimate?.().catch(() => null);
    if (est?.usage !== undefined && est.quota !== undefined) setStorage({ usage: est.usage, quota: est.quota });
  }, []);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/");
      return;
    }
    setUser(session);
    void refresh(session);
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const off = onOutboxChange(() => void refresh(session));
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      off();
    };
  }, [router, refresh]);

  const run = async (name: string, fn: () => Promise<void>) => {
    setBusy(name);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      if (user) void refresh(user);
    }
  };

  const failed = queue.filter((q) => q.attempts >= 8);

  return (
    <main className="mx-auto min-h-screen max-w-md px-4 pb-16">
      <PageHeader back="/home" title="Offline" subtitle="ऑफ़लाइन सेटिंग" />
      <p className={`mb-4 rounded-xl p-3 font-medium ${online ? "bg-teal-50 text-teal-900" : "bg-slate-800 text-white"}`}>
        {online ? "● Online · नेटवर्क है" : "📴 No network · नेटवर्क नहीं"}
      </p>
      {error && <p className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">{error}</p>}

      <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-semibold">Saves waiting to send · भेजने बाकी</h2>
        <p className="mt-1 text-sm text-slate-600">
          {queue.length === 0 ? "Nothing waiting. Everything is on the server. · सब भेज दिया गया।" : `${queue.length} waiting.`}
        </p>
        {failed.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm text-red-800">
            {failed.map((q) => (
              <li key={q.op.id}>
                {q.op.table}: {q.lastError}
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={!online || !queue.length || !!busy} onClick={() => run("send", async () => void (await flushOutbox()))} className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">
            {busy === "send" ? "Sending…" : "Send now"}
          </button>
          {failed.length > 0 && (
            <button type="button" onClick={() => run("drop", dropFailed)} className="rounded-lg border border-red-400 px-3 py-2 text-sm text-red-800">
              Discard failed
            </button>
          )}
        </div>
      </section>

      <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-semibold">Village copy on this phone · फ़ोन में गाँव की जानकारी</h2>
        <p className="mt-1 text-sm text-slate-600">
          {savedAt ? `Saved ${new Date(savedAt).toLocaleString("en-IN")}. Households, people, forms and alerts work without network.` : "Not saved yet. Open the app once with network."}
        </p>
        <button
          type="button"
          disabled={!online || !!busy || !user?.village_id}
          onClick={() => run("copy", async () => void (await refreshSnapshot(user!.village_id!, user!.id)))}
          className="mt-3 rounded-lg border border-slate-400 px-3 py-2 text-sm disabled:opacity-40"
        >
          {busy === "copy" ? "Updating…" : "Update now"}
        </button>
      </section>

      <section className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="font-semibold">Hindi speech without network · बिना नेटवर्क हिंदी आवाज़</h2>
        <p className="mt-1 text-sm text-slate-600">
          Lets you fill forms by voice with no network. One download of {mb(MODEL_BYTES)}, best on Wi-Fi. Values filled offline show in yellow for you to check.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Model: AI4Bharat IndicConformer Hindi (int8), <a className="underline" href={`https://huggingface.co/${MODEL_REPO}`} target="_blank" rel="noreferrer">{MODEL_REPO}</a>, CC-BY-4.0.
        </p>
        {modelReady === false && progress === null && (
          <button
            type="button"
            disabled={!online || !!busy}
            onClick={() =>
              run("download", async () => {
                setProgress(0);
                try {
                  await downloadModel(setProgress);
                } finally {
                  setProgress(null);
                }
              })
            }
            className="mt-3 w-full rounded-xl bg-indigo-700 py-3 font-semibold text-white disabled:opacity-40"
          >
            ⬇ Download ({mb(MODEL_BYTES)}) · डाउनलोड करें
          </button>
        )}
        {progress !== null && (
          <div className="mt-3" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-3 overflow-hidden rounded-full bg-slate-200">
              <div className="h-full bg-indigo-600" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
            <p className="mt-1 text-sm">{Math.round(progress * 100)}% · keep this page open</p>
          </div>
        )}
        {modelReady && (
          <>
            <p className="mt-3 font-medium text-teal-800">✓ Downloaded and ready · तैयार</p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                disabled={!!busy}
                onClick={() =>
                  run("test", async () => {
                    setTest("Loading the model… · मॉडल लोड हो रहा है…");
                    const loadMs = await loadRecognizer();
                    setTest("Speak in Hindi for 5 seconds… · 5 सेकंड हिंदी में बोलें…");
                    const rec = await startRecording();
                    await new Promise((r) => setTimeout(r, 5000));
                    const { samples, seconds } = await rec.stop();
                    setTest("Recognising… · पहचान रहे हैं…");
                    const { text, ms } = await transcribeOffline(samples);
                    setTest(`“${text || "(nothing heard)"}” · ${seconds.toFixed(1)} s of speech in ${(ms / 1000).toFixed(1)} s on this phone (model load ${(loadMs / 1000).toFixed(1)} s)`);
                  })
                }
                className="rounded-lg bg-indigo-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {busy === "test" ? "Testing…" : "🎤 Test"}
              </button>
              <button type="button" disabled={!!busy} onClick={() => run("delete", deleteModel)} className="rounded-lg border border-slate-400 px-3 py-2 text-sm disabled:opacity-40">
                Delete
              </button>
            </div>
            {test && <p className="mt-2 rounded-lg bg-slate-50 p-2 text-sm">{test}</p>}
          </>
        )}
        {storage && (
          <p className="mt-3 text-xs text-slate-500">
            Phone storage used by the app: {mb(storage.usage)} of {mb(storage.quota)} available to it.
          </p>
        )}
      </section>
    </main>
  );
}
