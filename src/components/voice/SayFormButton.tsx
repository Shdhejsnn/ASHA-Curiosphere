"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mic, Square } from "lucide-react";
import type { FormDef } from "@/forms/types";
import { pickForm } from "@/forms/pick";
import { startRecording, type Recorder } from "@/lib/recorder";
import { formUrl } from "@/lib/routes";
import { isModelReady, transcribeOffline } from "@/offline/model";

/** "Say which form": she speaks e.g. "सात दिन वाला विज़िट" and that form opens. */
export function SayFormButton({ forms, memberId }: { forms: FormDef[]; memberId: string }) {
  const router = useRouter();
  const rec = useRef<Recorder | null>(null);
  const [phase, setPhase] = useState<"idle" | "listening" | "working">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const start = async () => {
    setMessage(null);
    try {
      rec.current = await startRecording();
      setPhase("listening");
      // Short phrase: stop by itself after 6 s.
      setTimeout(() => {
        if (rec.current) void stop();
      }, 6000);
    } catch {
      setMessage("Microphone not available. · माइक नहीं मिला।");
    }
  };

  const stop = async () => {
    const r = rec.current;
    rec.current = null;
    if (!r) return;
    setPhase("working");
    try {
      const { blob, samples } = await r.stop();
      let text = "";
      try {
        if (!navigator.onLine) throw new Error("offline");
        const body = new FormData();
        body.append("audio", blob, "say.wav");
        const res = await fetch("/api/transcribe", { method: "POST", body });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        text = json.transcript;
      } catch {
        if (!(await isModelReady())) throw new Error("No network, and offline Hindi speech is not downloaded. Tap the form instead.");
        text = (await transcribeOffline(samples)).text;
      }
      const pick = pickForm(text, forms);
      if (!pick) {
        setMessage(`Heard “${text || "…"}” but no form matched. Try again or tap a form. · फ़ॉर्म नहीं मिला।`);
        setPhase("idle");
        return;
      }
      const form = forms.find((f) => f.code === pick.code)!;
      setMessage(`Opening ${form.title.en}… · खुल रहा है`);
      router.push(formUrl(pick.code, { member: memberId, visit: pick.visit }));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
      setPhase("idle");
    }
  };

  return (
    <div className="mb-4">
      <button
        type="button"
        onClick={phase === "listening" ? () => void stop() : () => void start()}
        disabled={phase === "working"}
        aria-label={phase === "listening" ? "Stop" : "Say which form to open"}
        className={`flex min-h-16 w-full items-center gap-3 rounded-[var(--radius-card)] p-3 text-left text-white shadow-sm transition active:scale-[0.99] ${phase === "listening" ? "bg-red-600" : "bg-voice"}`}
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/20" aria-hidden>
          {phase === "listening" ? <Square className="h-5 w-5 fill-current" /> : phase === "working" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mic className="h-5 w-5" />}
        </span>
        <span>
          <span className="block font-bold">{phase === "listening" ? "Listening… say the form" : phase === "working" ? "Finding the form…" : "Say which form"}</span>
          <span className="block text-sm text-white/85">{phase === "listening" ? "बोलिए, जैसे “दूसरी एएनसी”" : "फ़ॉर्म का नाम बोलें, जैसे “सात दिन वाला विज़िट”"}</span>
        </span>
      </button>
      {message && (
        <p role="status" className="mt-2 rounded-xl bg-white p-3 text-sm text-ink-soft ring-1 ring-line">
          {message}
        </p>
      )}
    </div>
  );
}
