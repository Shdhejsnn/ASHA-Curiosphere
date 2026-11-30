"use client";

// Speaks a sentence aloud: Gemini text-to-speech through /api/tts, with the
// phone's own Hindi voice (speechSynthesis) as the fallback when the server
// is slow or offline. Audio is cached per sentence for the session.

const cache = new Map<string, string>(); // text -> object URL
let current: HTMLAudioElement | null = null;
const TTS_TIMEOUT_MS = 8000;

export function stopSpeaking() {
  current?.pause();
  current = null;
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

async function fetchAudio(text: string): Promise<string> {
  const hit = cache.get(text);
  if (hit) return hit;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TTS_TIMEOUT_MS);
  try {
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`tts ${res.status}`);
    const url = URL.createObjectURL(await res.blob());
    cache.set(text, url);
    return url;
  } finally {
    clearTimeout(timer);
  }
}

function speakWithDevice(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof speechSynthesis === "undefined") return resolve();
    const u = new SpeechSynthesisUtterance(text);
    // Hindi voice for Devanagari text, Indian English otherwise.
    u.lang = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
    u.rate = 0.95;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}

/** Resolves when speaking has finished (or failed silently). */
export async function speak(text: string): Promise<void> {
  stopSpeaking();
  try {
    const url = await fetchAudio(text);
    await new Promise<void>((resolve) => {
      const audio = new Audio(url);
      current = audio;
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      audio.play().catch(() => resolve());
    });
  } catch {
    await speakWithDevice(text);
  }
}

/** Fetch audio in advance so the next question plays without a wait. */
export function preloadSpeech(text: string) {
  void fetchAudio(text).catch(() => undefined);
}
