import "server-only";
import { GoogleGenAI } from "@google/genai";
import { hedged } from "./hedged";

// Server-side only: the Gemini key must never reach the browser.
const apiKey = process.env.GEMINI_API_KEY;

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in .env");
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

// Model lists, tried with "hedging": the first model starts at once, and if it
// has not answered within HEDGE_MS the next one starts too; the first good
// answer wins and the rest are cancelled. Measured on 30 Nov 2026: the newest
// Flash models are often overloaded or hang, while older ones answer in 2-4 s.
export const TEXT_MODELS = ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-3.5-flash-lite"];
export const TRANSCRIBE_MODELS = ["gemini-3.5-transcribe", "gemini-3.6-flash", "gemini-3.5-flash", "gemini-3.1-flash-lite"];
export const TTS_MODELS = ["gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"];

const HEDGE_MS = 3000;
// Field filling quality matters more than a few seconds: lite models miss more.
const PREFER_BETTER_MS = 3000;

// Lite models reject a thinking budget; the others answer faster with thinking off.
const supportsThinkingOff = (model: string) => !model.includes("lite") && !model.includes("transcribe") && !model.includes("tts");

export async function generateText(prompt: string, models: readonly string[] = TEXT_MODELS) {
  const { result, model } = await hedged(models, async (m, signal) => {
    const r = await getClient().models.generateContent({
      model: m,
      contents: prompt,
      config: { abortSignal: signal, ...(supportsThinkingOff(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
    });
    if (!r.text) throw new Error("empty response");
    return r.text;
  });
  return { text: result, model };
}

/** Speech to text, in the language and script spoken. */
export async function transcribeAudio(base64: string, mimeType: string, vocabulary: string[] = []) {
  const prompt =
    "Transcribe this audio exactly as spoken, in the language and script that is spoken (Hindi in Devanagari, English words may stay in English). " +
    "Write numbers as digits. This is an Indian community health worker describing a home visit. " +
    (vocabulary.length ? `Health terms that may be spoken: ${vocabulary.join(", ")}. ` : "") +
    "Return only the transcript.";
  const { result, model } = await hedged(TRANSCRIBE_MODELS, async (m, signal) => {
    const r = await getClient().models.generateContent({
      model: m,
      contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: base64 } }, { text: prompt }] }],
      config: { abortSignal: signal, ...(supportsThinkingOff(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {}) },
    });
    const text = r.text?.trim();
    if (!text) throw new Error("empty transcript");
    return text;
  });
  return { transcript: result, model };
}

/** Structured JSON matching `schema` (a JSON Schema object). */
export async function extractJson(prompt: string, schema: object, systemInstruction: string) {
  const { result, model } = await hedged(TEXT_MODELS, async (m, signal) => {
    const r = await getClient().models.generateContent({
      model: m,
      contents: prompt,
      config: {
        abortSignal: signal,
        systemInstruction,
        responseMimeType: "application/json",
        responseJsonSchema: schema,
        temperature: 0,
        ...(supportsThinkingOff(m) ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      },
    });
    if (!r.text) throw new Error("empty response");
    return JSON.parse(r.text) as unknown;
  }, HEDGE_MS, PREFER_BETTER_MS);
  return { json: result, model };
}

/** Text to speech. Returns WAV audio. */
export async function synthesizeSpeech(text: string, voiceName = "Kore") {
  const { result, model } = await hedged(
    TTS_MODELS,
    async (m, signal) => {
      const r = await getClient().models.generateContent({
        model: m,
        // Only the words to speak: TTS models read any instruction text out loud.
        contents: [{ parts: [{ text }] }],
        config: { abortSignal: signal, responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } },
      });
      const part = r.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part?.inlineData?.data) throw new Error("no audio returned");
      const bytes = Buffer.from(part.inlineData.data, "base64");
      const mime = part.inlineData.mimeType ?? "";
      // Some models return raw 16-bit PCM (audio/L16;rate=24000) instead of WAV.
      return mime.includes("wav") ? bytes : pcmToWav(bytes, Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000));
    },
    6000
  );
  return { wav: result, model };
}

export function pcmToWav(pcm: Buffer, sampleRate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
