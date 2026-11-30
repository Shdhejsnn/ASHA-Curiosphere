"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { loadSession } from "@/lib/session";
import { getSnapshot, refreshSnapshot } from "@/offline/snapshot";
import { dropFailed, flushOutbox, onOutboxChange, pendingOps } from "@/offline/outbox";
import { deleteModel, downloadModel, isModelReady, loadRecognizer, transcribeOffline } from "@/offline/model";
import { MODEL_BYTES, MODEL_REPO } from "@/offline/asr";
import { startRecording } from "@/lib/recorder";
import { BottomNav } from "@/components/BottomNav";
import { AudioLines, CircleCheck, CloudUpload, Database, Download, Mic, RefreshCw, Trash2, TriangleAlert, Wifi, WifiOff } from "lucide-react";
import { Button, Notice } from "@/components/ui";
import { useLang } from "@/lib/i18n";
import { LangToggle } from "@/components/LangToggle";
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
  const { t } = useLang();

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
    <div className="min-h-screen pb-32">
      <main className="mx-auto max-w-md px-4 pt-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">{t("Offline", "ऑफ़लाइन")}</h1>
            <p className="text-sm text-ink-faint">{t("Working without network", "बिना नेटवर्क काम")}</p>
          </div>
          <LangToggle />
        </div>

        <div className={`mb-4 flex items-center gap-3 rounded-2xl p-3.5 font-semibold ${online ? "bg-brand-50 text-brand-800 ring-1 ring-brand-200" : "bg-ink text-white"}`} role="status">
          {online ? <Wifi className="h-5 w-5" aria-hidden /> : <WifiOff className="h-5 w-5" aria-hidden />}
          {online ? t("Online", "नेटवर्क है") : t("No network", "नेटवर्क नहीं")}
        </div>
        {error && (
          <Notice tone="danger" icon={<TriangleAlert className="h-5 w-5" />} className="mb-4">
            {error}
          </Notice>
        )}

        <Section icon={<CloudUpload className="h-5 w-5" />} en="Saves waiting to send" hi="भेजने बाकी">
          <p className="text-sm text-ink-soft">
            {queue.length === 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-brand-700">
                <CircleCheck className="h-4 w-4" aria-hidden /> {t("Nothing waiting. Everything is on the server.", "कुछ बाकी नहीं। सब सर्वर पर भेज दिया गया।")}
              </span>
            ) : (
              t(`${queue.length} waiting.`, `${queue.length} बाकी।`)
            )}
          </p>
          {failed.length > 0 && (
            <ul className="mt-2 space-y-1 rounded-xl bg-red-50 p-2.5 text-sm text-red-800">
              {failed.map((q) => (
                <li key={q.op.id}>
                  {q.op.table}: {q.lastError}
                </li>
              ))}
            </ul>
          )}
          {queue.length > 0 && (
            <div className="mt-3 flex gap-2">
              <Button size="sm" disabled={!online || !!busy} onClick={() => run("send", async () => void (await flushOutbox()))}>
                {busy === "send" ? t("Sending…", "भेज रहे हैं…") : t("Send now", "अभी भेजें")}
              </Button>
              {failed.length > 0 && (
                <Button size="sm" variant="secondary" className="text-red-800" onClick={() => run("drop", dropFailed)}>
                  {t("Discard failed", "न भेजे गए हटाएँ")}
                </Button>
              )}
            </div>
          )}
        </Section>

        <Section icon={<Database className="h-5 w-5" />} en="Village copy on this phone" hi="फ़ोन में गाँव की जानकारी">
          <p className="text-sm text-ink-soft">
            {savedAt ? t(`Saved ${new Date(savedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}. Households, people, forms and alerts work without network.`, `${new Date(savedAt).toLocaleString("hi-IN", { dateStyle: "medium", timeStyle: "short" })} को सेव। घर, लोग, फ़ॉर्म और अलर्ट बिना नेटवर्क चलते हैं।`) : t("Not saved yet. Open the app once with network.", "अभी सेव नहीं। एक बार नेटवर्क के साथ ऐप खोलें।")}
          </p>
          <Button size="sm" variant="secondary" className="mt-3" disabled={!online || !!busy || !user?.village_id} onClick={() => run("copy", async () => void (await refreshSnapshot(user!.village_id!, user!.id)))}>
            <RefreshCw className={`h-4 w-4 ${busy === "copy" ? "animate-spin" : ""}`} aria-hidden />
            {busy === "copy" ? t("Updating…", "अपडेट हो रहा है…") : t("Update now", "अभी अपडेट करें")}
          </Button>
        </Section>

        <Section icon={<AudioLines className="h-5 w-5" />} en="Hindi speech without network" hi="बिना नेटवर्क हिंदी आवाज़" voice>
          <p className="text-sm text-ink-soft">
            {t(
              `Fill forms by voice with no network. One download of ${mb(MODEL_BYTES)}, best on Wi-Fi. Values filled offline show in yellow for you to check.`,
              `बिना नेटवर्क आवाज़ से फ़ॉर्म भरें। एक बार ${mb(MODEL_BYTES)} डाउनलोड, वाई-फ़ाई पर बेहतर। ऑफ़लाइन भरे मान पीले दिखेंगे, उन्हें जाँचें।`
            )}
          </p>
          <p className="mt-1 text-xs text-ink-faint">
            {t("Model", "मॉडल")}: AI4Bharat IndicConformer Hindi (int8),{" "}
            <a className="underline" href={`https://huggingface.co/${MODEL_REPO}`} target="_blank" rel="noreferrer">
              {MODEL_REPO}
            </a>
            , CC-BY-4.0.
          </p>
          {modelReady === false && progress === null && (
            <Button
              variant="voice"
              className="mt-3 w-full"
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
            >
              <Download className="h-5 w-5" aria-hidden /> {t(`Download (${mb(MODEL_BYTES)})`, `डाउनलोड करें (${mb(MODEL_BYTES)})`)}
            </Button>
          )}
          {progress !== null && (
            <div className="mt-3" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={t("Download progress", "डाउनलोड प्रगति")}>
              <div className="h-3 overflow-hidden rounded-full bg-canvas">
                <div className="bg-voice h-full transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
              </div>
              <p className="mt-1 text-sm font-semibold">{Math.round(progress * 100)}% · {t("keep this page open", "यह पेज खुला रखें")}</p>
            </div>
          )}
          {modelReady && (
            <>
              <p className="mt-3 inline-flex items-center gap-1.5 font-semibold text-brand-700">
                <CircleCheck className="h-5 w-5" aria-hidden /> {t("Downloaded and ready", "डाउनलोड हो गया, तैयार")}
              </p>
              <div className="mt-2 flex gap-2">
                <Button
                  size="sm"
                  variant="voice"
                  disabled={!!busy}
                  onClick={() =>
                    run("test", async () => {
                      setTest(t("Loading the model…", "मॉडल लोड हो रहा है…"));
                      const loadMs = await loadRecognizer();
                      setTest(t("Speak in Hindi for 5 seconds…", "5 सेकंड हिंदी में बोलें…"));
                      const rec = await startRecording();
                      await new Promise((r) => setTimeout(r, 5000));
                      const { samples, seconds } = await rec.stop();
                      setTest(t("Recognising…", "पहचान रहे हैं…"));
                      const { text, ms } = await transcribeOffline(samples);
                      setTest(t(`“${text || "(nothing heard)"}” · ${seconds.toFixed(1)} s of speech in ${(ms / 1000).toFixed(1)} s on this phone (model load ${(loadMs / 1000).toFixed(1)} s)`, `“${text || "(कुछ नहीं सुना)"}” · ${seconds.toFixed(1)} सेकंड की आवाज़, इस फ़ोन पर ${(ms / 1000).toFixed(1)} सेकंड में (मॉडल लोड ${(loadMs / 1000).toFixed(1)} सेकंड)`));
                    })
                  }
                >
                  <Mic className="h-4 w-4" aria-hidden /> {busy === "test" ? t("Testing…", "जाँच रहे हैं…") : t("Test", "जाँचें")}
                </Button>
                <Button size="sm" variant="secondary" disabled={!!busy} onClick={() => run("delete", deleteModel)}>
                  <Trash2 className="h-4 w-4" aria-hidden /> {t("Delete", "हटाएँ")}
                </Button>
              </div>
              {test && <p className="mt-2 rounded-xl bg-indigo-50 p-3 text-sm text-ink">{test}</p>}
            </>
          )}
          {storage && (
            <div className="mt-4">
              <div className="h-1.5 overflow-hidden rounded-full bg-canvas" aria-hidden>
                <div className="h-full bg-ink-faint" style={{ width: `${Math.min(100, (storage.usage / storage.quota) * 100)}%` }} />
              </div>
              <p className="mt-1 text-xs text-ink-faint">
                {t(`Storage used by the app: ${mb(storage.usage)} of ${mb(storage.quota)} available.`, `ऐप ने ${mb(storage.quota)} में से ${mb(storage.usage)} जगह ली है।`)}
              </p>
            </div>
          )}
        </Section>

        <SystemCheck />
      </main>
      <BottomNav />
    </div>
  );
}

function Section({ icon, en, hi, voice, children }: { icon: React.ReactNode; en: string; hi: string; voice?: boolean; children: React.ReactNode }) {
  const { t } = useLang();
  return (
    <section className="card mb-4 p-4">
      <div className="mb-2 flex items-center gap-3">
        <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${voice ? "bg-voice text-white" : "bg-brand-50 text-brand-700"}`}>
          {icon}
        </span>
        <h2 className="font-bold leading-tight">{t(en, hi)}</h2>
      </div>
      {children}
    </section>
  );
}

/** Developer check that the Gemini key works (kept out of the ASHA's main screens). */
function SystemCheck() {
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { t } = useLang();
  return (
    <details className="mb-4 rounded-2xl border border-dashed border-line p-3 text-sm text-ink-soft">
      <summary className="cursor-pointer font-semibold">{t("System check (for setup)", "सिस्टम जाँच (सेटअप के लिए)")}</summary>
      <p className="mt-2">Asks Gemini to turn &quot;ek sau pachaas by sau&quot; into digits.</p>
      <Button
        size="sm"
        variant="secondary"
        className="mt-2"
        disabled={busy}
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
      >
        {busy ? "Checking…" : "Test Gemini"}
      </Button>
      {result && <p className="mt-2 break-words">{result}</p>}
    </details>
  );
}
