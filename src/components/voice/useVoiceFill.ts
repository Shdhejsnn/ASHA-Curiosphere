"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { missingRequired, visibleFields, visibleSections } from "@/forms/registry";
import type { FieldDef, FormContext, FormDef, Values } from "@/forms/types";
import { MicError, startRecording, type Recorder } from "@/lib/recorder";
import { preloadSpeech, speak, stopSpeaking } from "@/lib/speak";
import { useLang } from "@/lib/i18n";
import { questionFor, voiceFields } from "@/forms/voice";
import { isModelReady, transcribeOffline } from "@/offline/model";
import { parseAnswer, parseTranscript } from "@/offline/parse";

export interface VoiceApiResult {
  transcript: string;
  values: Values;
  lowConfidence: string[];
  evidence: Record<string, string>;
  rejected: { id: string; value: unknown; reason: string }[];
  error?: string;
  /** Filled on the phone without network (rule-based; values marked unsure). */
  offline?: boolean;
}

export type VoicePhase = "idle" | "recording" | "processing" | "asking" | "error";

export interface Question {
  field: FieldDef;
  text: string;
}

export interface VoiceState {
  phase: VoicePhase;
  seconds: number;
  level: number;
  transcript: string | null;
  filled: string[];
  rejected: VoiceApiResult["rejected"];
  error: string | null;
  question: Question | null;
  /** True while recording an answer to `question` rather than a whole visit. */
  answering: boolean;
  /** The last result was filled on the phone without network. */
  offline: boolean;
}

export const MAX_SECONDS = 180;
const MAX_FOLLOW_UPS = 5;
const SILENCE_PEAK = 0.01;

interface Options {
  form: FormDef;
  ctx: FormContext;
  getValues: () => Values;
  /** Merges a result into the form and returns the new values. */
  onResult: (result: VoiceApiResult, focusFieldId?: string) => Values;
}

const INITIAL: VoiceState = {
  phase: "idle",
  seconds: 0,
  level: 0,
  transcript: null,
  filled: [],
  rejected: [],
  error: null,
  question: null,
  answering: false,
  offline: false,
};

export function useVoiceFill(options: Options) {
  const [state, setState] = useState<VoiceState>(INITIAL);
  // Latest options in a ref, so timers and async steps never use stale values.
  const opts = useRef(options);
  const { lang } = useLang();
  const langRef = useRef(lang);
  useEffect(() => {
    opts.current = options;
    langRef.current = lang;
  });
  const tr = (en: string, hi: string) => (langRef.current === "hi" ? hi : en);
  const recorder = useRef<Recorder | null>(null);
  const answeringQuestion = useRef<Question | null>(null);
  const asked = useRef<Set<string>>(new Set());
  const autoStop = useRef<ReturnType<typeof setTimeout> | null>(null);

  const patch = (p: Partial<VoiceState>) => setState((s) => ({ ...s, ...p }));

  /** Next field worth asking about: unsure values first, then required ones still empty. */
  const nextQuestion = (values: Values, lowConfidence: string[]): Question | null => {
    const { form, ctx } = opts.current;
    if (asked.current.size >= MAX_FOLLOW_UPS) return null;
    const visible = visibleSections(form, values, ctx).flatMap((s) => visibleFields(s, values, ctx));
    const byId = new Map(visible.map((f) => [f.id, f]));
    const candidates = [
      ...lowConfidence.map((id) => byId.get(id)).filter((f): f is FieldDef => !!f),
      ...missingRequired(form, values, ctx).filter((f) => byId.has(f.id)),
    ];
    const field = candidates.find((f) => f.type !== "repeat" && f.type !== "computed" && !asked.current.has(f.id));
    return field ? { field, text: questionFor(field, langRef.current) } : null;
  };

  const ask = (question: Question | null) => {
    if (!question) {
      patch({ phase: "idle", question: null, answering: false });
      return;
    }
    asked.current.add(question.field.id);
    patch({ phase: "asking", question, answering: false, error: null });
    void speak(question.text);
  };

  /** On-phone speech + rule-based filling, for when there is no network. */
  const offlineFill = async (samples: Float32Array, focus: Question | null): Promise<VoiceApiResult> => {
    const { form, ctx, getValues } = opts.current;
    const { text } = await transcribeOffline(samples);
    if (!text) return { transcript: "", values: {}, lowConfidence: [], evidence: {}, rejected: [], offline: true };
    if (focus) {
      // One answer to one question: a number, yes/no or option.
      const v = parseAnswer(text, focus.field);
      return v === undefined
        ? { transcript: text, values: {}, lowConfidence: [], evidence: {}, rejected: [], offline: true }
        : { transcript: text, values: { [focus.field.id]: v }, lowConfidence: [], evidence: { [focus.field.id]: text }, rejected: [], offline: true };
    }
    const current = getValues();
    const r = parseTranscript(text, voiceFields(form, current, ctx));
    for (const id of Object.keys(r.values)) if (JSON.stringify(r.values[id]) === JSON.stringify(current[id])) delete r.values[id];
    // Rule-based matching: she checks every value (yellow).
    return { transcript: text, values: r.values, lowConfidence: Object.keys(r.values), evidence: r.evidence, rejected: [], offline: true };
  };

  const send = async (recording: { blob: Blob; samples: Float32Array }, focus: Question | null) => {
    const { form, ctx, getValues, onResult } = opts.current;
    const blob = recording.blob;
    patch({ phase: "processing", level: 0 });

    const goOffline = async (): Promise<VoiceApiResult | null> => {
      if (!(await isModelReady())) {
        patch({
          phase: focus ? "asking" : "error",
          error: tr("No network. Download offline Hindi speech in the Offline tab, or fill the form by tapping.", "नेटवर्क नहीं है। ऑफ़लाइन टैब में हिंदी स्पीच डाउनलोड करें, या टैप करके भरें।"),
        });
        return null;
      }
      try {
        return await offlineFill(recording.samples, focus);
      } catch (e) {
        patch({ phase: focus ? "asking" : "error", error: `${tr("Offline speech failed", "ऑफ़लाइन आवाज़ नहीं चली")}: ${e instanceof Error ? e.message : String(e)}` });
        return null;
      }
    };
    const body = new FormData();
    body.append("audio", blob, "visit.wav");
    body.append("form", form.code);
    if (ctx.visit) body.append("visit", ctx.visit);
    if (ctx.member) body.append("member", JSON.stringify(ctx.member));
    body.append("values", JSON.stringify(getValues()));
    if (focus) {
      body.append("focus", focus.field.id);
      body.append("question", focus.text);
    }
    let json: VoiceApiResult;
    if (!navigator.onLine) {
      const offline = await goOffline();
      if (!offline) return;
      json = offline;
    } else try {
      const res = await fetch("/api/voice-fill", { method: "POST", body });
      json = (await res.json()) as VoiceApiResult;
      if (!res.ok) {
        setState((s) => ({
          ...s,
          phase: focus ? "asking" : "error",
          error: json.error ?? tr("Something went wrong. Please try again.", "कुछ गड़बड़ हुई। फिर से कोशिश करें।"),
          transcript: focus ? s.transcript : (json.transcript ?? null),
        }));
        return;
      }
    } catch {
      // The network dropped: try on the phone instead.
      const offline = await goOffline();
      if (!offline) return;
      json = offline;
    }
    const merged = onResult(json, focus?.field.id);
    const filled = Object.keys(json.values);
    setState((s) => ({
      ...s,
      transcript: focus ? s.transcript : json.transcript,
      filled: focus ? [...new Set([...s.filled, ...filled])] : filled,
      rejected: json.rejected,
      offline: !!json.offline,
      error: filled.length === 0 && focus ? tr("Did not catch an answer. Speak again or skip.", "जवाब समझ नहीं आया। फिर से बोलें या छोड़ें।") : null,
    }));
    if (focus && filled.length === 0) {
      // Let her try the same question again.
      asked.current.delete(focus.field.id);
      ask(focus);
      return;
    }
    const q = nextQuestion(merged, json.lowConfidence);
    if (q) preloadSpeech(q.text);
    ask(q);
  };

  const stop = useCallback(async () => {
    if (autoStop.current) clearTimeout(autoStop.current);
    const rec = recorder.current;
    recorder.current = null;
    if (!rec) return;
    const focus = answeringQuestion.current;
    answeringQuestion.current = null;
    const { blob, samples, seconds, peak } = await rec.stop();
    if (seconds < 0.7 || peak < SILENCE_PEAK) {
      patch({
        phase: focus ? "asking" : "error",
        answering: false,
        error: tr("Nothing was heard. Please speak again.", "आवाज़ नहीं आई, फिर से बोलिए।"),
      });
      return;
    }
    await send({ blob, samples }, focus);
    // send reads only refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const start = useCallback(
    async (answerTo?: Question) => {
      stopSpeaking();
      if (!answerTo) asked.current = new Set();
      try {
        recorder.current = await startRecording((level, seconds) => patch({ level, seconds }));
      } catch (err) {
        const message =
          err instanceof MicError && err.kind === "denied"
            ? tr("Microphone permission is off. Allow it in Chrome's site settings, or fill the form by tapping.", "माइक की अनुमति बंद है। क्रोम की साइट सेटिंग में चालू करें, या टैप करके भरें।")
            : err instanceof Error
              ? err.message
              : tr("Could not start recording.", "रिकॉर्डिंग शुरू नहीं हुई।");
        patch({ phase: answerTo ? "asking" : "error", error: message });
        return;
      }
      answeringQuestion.current = answerTo ?? null;
      patch({ phase: "recording", seconds: 0, level: 0, error: null, answering: !!answerTo, question: answerTo ?? null });
      autoStop.current = setTimeout(() => void stop(), MAX_SECONDS * 1000);
    },
    [stop]
  );

  const skip = useCallback(() => {
    stopSpeaking();
    ask(nextQuestion(opts.current.getValues(), []));
    // ask and nextQuestion read only refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cancel = useCallback(() => {
    if (autoStop.current) clearTimeout(autoStop.current);
    recorder.current?.cancel();
    recorder.current = null;
    answeringQuestion.current = null;
    stopSpeaking();
    patch({ phase: "idle", question: null, answering: false, error: null });
  }, []);

  const dismissError = useCallback(() => patch({ phase: "idle", error: null }), []);

  // Release the microphone if the page closes mid-recording.
  useEffect(
    () => () => {
      recorder.current?.cancel();
      stopSpeaking();
    },
    []
  );

  return { state, start, stop, skip, cancel, dismissError };
}
