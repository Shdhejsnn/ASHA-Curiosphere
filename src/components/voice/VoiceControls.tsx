"use client";

import { useState } from "react";
import type { Question, VoiceState } from "./useVoiceFill";
import { MAX_SECONDS } from "./useVoiceFill";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** The big button in the bottom bar. */
export function MicButton({
  state,
  onStart,
  onStop,
}: {
  state: VoiceState;
  onStart: () => void;
  onStop: () => void;
}) {
  const recording = state.phase === "recording";
  const busy = state.phase === "processing";
  return (
    <button
      type="button"
      onClick={recording ? onStop : onStart}
      disabled={busy}
      aria-label={recording ? "Stop recording" : "Speak to fill the form"}
      className={`flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-4 text-lg font-semibold text-white disabled:opacity-50 ${
        recording ? "animate-pulse bg-red-600" : "bg-indigo-700"
      }`}
    >
      {recording ? (
        <>
          <span aria-hidden className="inline-block h-3 w-3 rounded-sm bg-white" />
          {mmss(state.seconds)}
        </>
      ) : busy ? (
        "…"
      ) : (
        <>
          <MicIcon />
          <span>Speak · बोलें</span>
        </>
      )}
    </button>
  );
}

function MicIcon() {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
      <rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" stroke="none" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </svg>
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

  if (state.phase === "idle" && !state.transcript && !state.error) {
    return (
      <div className="mb-4 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-950">
        Press <span className="font-semibold">Speak</span> and tell the visit in your own words. The fields will fill
        themselves; check them and press Submit.
        <span className="mt-1 block text-indigo-900/80">
          <span className="font-semibold">बोलें</span> दबाएँ और अपनी भाषा में भ्रमण के बारे में बताइए। फ़ॉर्म अपने आप भरेगा; जाँच कर जमा करें।
        </span>
      </div>
    );
  }

  return (
    <div className="mb-4 space-y-3" aria-live="polite">
      {state.phase === "recording" && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3">
          <p className="font-semibold text-red-900">
            {state.answering ? "Listening for the answer… · जवाब सुन रहे हैं…" : "Listening… · सुन रहे हैं…"}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-red-100" aria-hidden>
            <div className="h-full bg-red-500 transition-[width]" style={{ width: `${Math.round(state.level * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-red-900/80">
            {mmss(state.seconds)} of {mmss(MAX_SECONDS)}. Press stop when you finish. · बोलकर स्टॉप दबाएँ।
          </p>
          {state.seconds > MAX_SECONDS - 30 && <p className="mt-1 text-xs font-semibold text-red-900">Stopping soon.</p>}
          <button type="button" onClick={onCancel} className="mt-2 text-sm underline">
            Cancel · रद्द करें
          </button>
        </div>
      )}

      {state.phase === "processing" && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 font-medium text-indigo-950">
          Understanding and filling the form… · समझकर फ़ॉर्म भर रहे हैं…
        </div>
      )}

      {state.error && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {state.error}
          {state.phase === "error" && (
            <button type="button" onClick={onDismissError} className="ml-2 underline">
              OK
            </button>
          )}
        </div>
      )}

      {state.transcript && state.phase !== "recording" && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-emerald-800">
              Filled {state.filled.length} {state.filled.length === 1 ? "field" : "fields"} · {state.filled.length} भरे
            </p>
            <div className="flex gap-2">
              {state.filled.length > 0 && (
                <button type="button" onClick={onReadBack} className="rounded-lg border border-slate-300 px-2 py-1">
                  🔊 Read back
                </button>
              )}
              <button type="button" onClick={() => setShowTranscript((v) => !v)} className="rounded-lg border border-slate-300 px-2 py-1" aria-expanded={showTranscript}>
                {showTranscript ? "Hide" : "Heard"}
              </button>
            </div>
          </div>
          {state.offline && (
            <p className="mt-2 rounded-lg bg-slate-800 p-2 text-white">
              📴 Filled on the phone without network: please check each yellow field. · बिना नेटवर्क फ़ोन पर भरा: हर पीला खाना जाँचें।
            </p>
          )}
          {showTranscript && <p className="mt-2 whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-slate-800">“{state.transcript}”</p>}
          {state.rejected.length > 0 && (
            <ul className="mt-2 space-y-1 text-amber-900">
              {state.rejected.map((r) => (
                <li key={r.id}>
                  Heard “{String(r.value)}” for {labelFor(r.id)}, but it is {r.reason}. Please check. · कृपया जाँचें।
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {state.question && (state.phase === "asking" || (state.phase === "recording" && state.answering) || state.phase === "processing") && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">Still needed · अभी चाहिए</p>
          <p className="mt-1 text-lg font-semibold text-amber-950">{state.question.text}</p>
          <p className="text-sm text-amber-900/80">{state.question.field.label.en}</p>
          {state.phase === "asking" && (
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => state.question && onAnswer(state.question)}
                className="flex-1 rounded-lg bg-indigo-700 py-3 font-semibold text-white"
              >
                🎤 Answer · जवाब दें
              </button>
              <button type="button" onClick={onSkip} className="rounded-lg border border-slate-300 bg-white px-4 py-3">
                Skip · छोड़ें
              </button>
            </div>
          )}
          {state.phase === "recording" && state.answering && (
            <button type="button" onClick={onStopAnswer} className="mt-3 w-full rounded-lg bg-red-600 py-3 font-semibold text-white">
              ■ Done · हो गया
            </button>
          )}
        </div>
      )}
    </div>
  );
}
