"use client";

import { useState } from "react";
import { CircleAlert, CloudOff, Loader2, Mic, MessageSquareQuote, SkipForward, Sparkles, Square, Volume2, X } from "lucide-react";
import type { Question, VoiceState } from "./useVoiceFill";
import { MAX_SECONDS } from "./useVoiceFill";
import { useLang } from "@/lib/i18n";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The big round mic in the bottom bar: the one thing she always looks for. */
export function MicButton({ state, onStart, onStop }: { state: VoiceState; onStart: () => void; onStop: () => void }) {
  const { t } = useLang();
  const recording = state.phase === "recording";
  const busy = state.phase === "processing";
  return (
    <div className="flex shrink-0 flex-col items-center">
      <button
        type="button"
        onClick={recording ? onStop : onStart}
        disabled={busy}
        aria-label={recording ? t("Stop recording", "रिकॉर्डिंग रोकें") : t("Speak to fill the form", "बोलकर फ़ॉर्म भरें")}
        className={`relative isolate grid h-16 w-16 place-items-center rounded-full text-white shadow-[var(--shadow-float)] transition active:scale-95 disabled:opacity-60 ${
          recording ? "voice-ring bg-red-600" : "bg-voice"
        }`}
      >
        {recording ? (
          <Square className="h-6 w-6 fill-current" aria-hidden />
        ) : busy ? (
          <Loader2 className="h-7 w-7 animate-spin" aria-hidden />
        ) : (
          <Mic className="h-7 w-7" aria-hidden />
        )}
      </button>
      <span className="mt-1 text-xs font-bold text-ink-soft" aria-hidden>
        {recording ? mmss(state.seconds) : busy ? "…" : t("Speak", "बोलें")}
      </span>
    </div>
  );
}

/** Live level bars while listening (purely visual). */
function LevelBars({ level }: { level: number }) {
  const bars = [0.5, 0.8, 1, 0.7, 0.9, 0.6, 1, 0.75, 0.55];
  return (
    <div className="flex h-8 items-center gap-1" aria-hidden>
      {bars.map((b, i) => (
        <span
          key={i}
          className="w-1.5 rounded-full bg-red-500 transition-[height] duration-100"
          style={{ height: `${Math.round(Math.max(0.15, Math.min(1, Math.sqrt(level) * 1.8 * b)) * 100)}%` }}
        />
      ))}
    </div>
  );
}

/** The card at the top of the form: what is happening, what was heard, what is still needed. */
export function VoiceStatus({
  state,
  onAnswer,
  onStopAnswer,
  onSkip,
  onCancel,
  onDismissError,
  onReadBack,
  labelFor,
}: {
  state: VoiceState;
  onAnswer: (q: Question) => void;
  onStopAnswer: () => void;
  onSkip: () => void;
  onCancel: () => void;
  onDismissError: () => void;
  onReadBack: () => void;
  labelFor: (id: string) => string;
}) {
  const [showTranscript, setShowTranscript] = useState(false);
  const { t } = useLang();

  if (state.phase === "idle" && !state.transcript && !state.error) {
    return (
      <div className="mb-4 overflow-hidden rounded-[var(--radius-card)] bg-voice p-4 text-white shadow-sm">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/20" aria-hidden>
            <Sparkles className="h-5 w-5" />
          </span>
          <div className="text-sm">
            <p className="text-base font-bold">{t("Just speak the visit", "बस भ्रमण के बारे में बोलिए")}</p>
            <p className="text-white/90">
              {t(
                "Press the mic and say it in your own words. The form fills itself; check it and press Submit.",
                "माइक दबाएँ और अपनी भाषा में बताइए। फ़ॉर्म अपने आप भरेगा; जाँचकर जमा करें।"
              )}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-4 space-y-3" aria-live="polite">
      {state.phase === "recording" && (
        <div className="card border-red-200 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 font-bold text-red-700">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75 motion-reduce:animate-none" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                </span>
                {state.answering ? t("Listening for the answer…", "जवाब सुन रहे हैं…") : t("Listening…", "सुन रहे हैं…")}
              </p>
              <p className="text-sm text-ink-faint">{t("Press stop when you finish.", "बोलकर स्टॉप दबाएँ।")}</p>
            </div>
            <LevelBars level={state.level} />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-ink-soft">
            <span>
              {mmss(state.seconds)} / {mmss(MAX_SECONDS)}
              {state.seconds > MAX_SECONDS - 30 && <span className="ml-2 font-bold text-red-700">{t("Stopping soon", "जल्द रुकेगा")}</span>}
            </span>
            <button type="button" onClick={onCancel} className="inline-flex min-h-10 items-center gap-1 rounded-xl px-2 font-semibold text-ink-soft hover:bg-canvas">
              <X className="h-4 w-4" aria-hidden /> {t("Cancel", "रद्द करें")}
            </button>
          </div>
        </div>
      )}

      {state.phase === "processing" && (
        <div className="card flex items-center gap-3 p-4">
          <span className="bg-voice grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white" aria-hidden>
            <Loader2 className="h-5 w-5 animate-spin" />
          </span>
          <div>
            <p className="font-bold">{t("Understanding and filling the form…", "समझकर फ़ॉर्म भर रहे हैं…")}</p>
          </div>
        </div>
      )}

      {state.error && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          <CircleAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <p className="flex-1">{state.error}</p>
          {state.phase === "error" && (
            <button type="button" onClick={onDismissError} className="min-h-10 rounded-xl bg-white px-3 font-semibold ring-1 ring-red-200">
              OK
            </button>
          )}
        </div>
      )}

      {state.transcript && state.phase !== "recording" && (
        <div className="card p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-base font-bold text-brand-800">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-100" aria-hidden>
                <Sparkles className="h-4 w-4" />
              </span>
              {t(`Filled ${state.filled.length} ${state.filled.length === 1 ? "field" : "fields"}`, `${state.filled.length} खाने भरे`)}
            </p>
          </div>
          <div className="mt-3 flex gap-2">
            {state.filled.length > 0 && (
              <button type="button" onClick={onReadBack} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-canvas font-semibold text-ink ring-1 ring-line">
                <Volume2 className="h-4 w-4" aria-hidden /> {t("Read back", "सुनें")}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowTranscript((v) => !v)}
              aria-expanded={showTranscript}
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-canvas font-semibold text-ink ring-1 ring-line"
            >
              <MessageSquareQuote className="h-4 w-4" aria-hidden /> {showTranscript ? t("Hide", "छिपाएँ") : t("What I heard", "क्या सुना")}
            </button>
          </div>
          {state.offline && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-ink p-3 text-white">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{t("Filled on the phone without network: please check each yellow field.", "बिना नेटवर्क फ़ोन पर भरा: हर पीला खाना जाँचें।")}</span>
            </p>
          )}
          {showTranscript && <p className="mt-3 whitespace-pre-wrap rounded-xl border-l-4 border-voice-500 bg-indigo-50/60 p-3 italic text-ink">“{state.transcript}”</p>}
          {state.rejected.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-xl bg-saffron-50 p-3 text-saffron-700">
              {state.rejected.map((r) => (
                <li key={r.id}>
                  {t(`Heard “${String(r.value)}” for ${labelFor(r.id)}, but it is ${r.reason}. Please check.`, `${labelFor(r.id)} के लिए “${String(r.value)}” सुना, पर यह ${r.reason} है। कृपया जाँचें।`)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {state.question && (state.phase === "asking" || (state.phase === "recording" && state.answering) || state.phase === "processing") && (
        <div className="rounded-[var(--radius-card)] border-2 border-saffron-400 bg-saffron-50 p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-saffron-700">{t("Still needed", "अभी चाहिए")}</p>
          <p className="mt-1 text-xl font-bold leading-snug text-ink">{state.question.text}</p>
          {state.phase === "asking" && (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => state.question && onAnswer(state.question)}
                className="bg-voice inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-semibold text-white shadow-sm active:scale-[0.98]"
              >
                <Mic className="h-5 w-5" aria-hidden /> {t("Answer", "जवाब दें")}
              </button>
              <button type="button" onClick={onSkip} className="inline-flex min-h-12 items-center gap-1 rounded-2xl bg-white px-4 font-semibold ring-1 ring-line">
                <SkipForward className="h-4 w-4" aria-hidden /> {t("Skip", "छोड़ें")}
              </button>
            </div>
          )}
          {state.phase === "recording" && state.answering && (
            <button type="button" onClick={onStopAnswer} className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-red-600 font-semibold text-white">
              <Square className="h-4 w-4 fill-current" aria-hidden /> {t("Done", "हो गया")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
