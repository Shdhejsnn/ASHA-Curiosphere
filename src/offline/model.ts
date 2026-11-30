"use client";

import { MODEL_BYTES, MODEL_FILE, modelUrl, TOKENS_FILE } from "./asr";

// Download, keep and use the offline Hindi speech model (140 MB). It is kept in
// the browser's Cache Storage, so it is downloaded once (on Wi-Fi, ideally)
// and works with no network after that.

const CACHE = "asha-asr-hi-v1";
const MODEL = modelUrl(MODEL_FILE);
const TOKENS = modelUrl(TOKENS_FILE);

export async function isModelReady(): Promise<boolean> {
  try {
    const cache = await caches.open(CACHE);
    return !!(await cache.match(MODEL)) && !!(await cache.match(TOKENS));
  } catch {
    return false;
  }
}

/** Downloads the model with progress (0..1); keeps it on the phone. */
export async function downloadModel(onProgress: (fraction: number) => void): Promise<void> {
  const cache = await caches.open(CACHE);
  const tokens = await fetch(TOKENS);
  if (!tokens.ok) throw new Error(`Could not download the word list (${tokens.status}).`);
  await cache.put(TOKENS, tokens);

  const res = await fetch(MODEL);
  if (!res.ok || !res.body) throw new Error(`Could not download the speech model (${res.status}).`);
  const total = Number(res.headers.get("content-length")) || MODEL_BYTES;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(Math.min(1, got / total));
  }
  await cache.put(MODEL, new Response(new Blob(chunks as BlobPart[]), { headers: { "Content-Type": "application/octet-stream" } }));
  // Ask the browser not to clear it when space runs low.
  await navigator.storage?.persist?.().catch(() => false);
}

export async function deleteModel() {
  worker?.terminate();
  worker = null;
  ready = null;
  await caches.delete(CACHE);
}

let worker: Worker | null = null;
let ready: Promise<number> | null = null;
let nextId = 1;
const waiting = new Map<number, { resolve: (r: { text: string; ms: number }) => void; reject: (e: Error) => void }>();

/** Starts the worker and loads the model into it (a few seconds, once). Resolves with load time in ms. */
export function loadRecognizer(): Promise<number> {
  if (ready) return ready;
  ready = (async () => {
    const cache = await caches.open(CACHE);
    const [m, t] = await Promise.all([cache.match(MODEL), cache.match(TOKENS)]);
    if (!m || !t) throw new Error("The offline speech model is not downloaded yet.");
    const [model, tokens] = await Promise.all([m.arrayBuffer(), t.text()]);
    worker = new Worker(new URL("./asr.worker.ts", import.meta.url), { type: "module" });
    return new Promise<number>((resolve, reject) => {
      worker!.onmessage = (e) => {
        const msg = e.data;
        if (msg.type === "ready") resolve(msg.ms);
        else if (msg.type === "result") waiting.get(msg.id)?.resolve({ text: msg.text, ms: msg.ms });
        else if (msg.type === "error") {
          if (msg.id) waiting.get(msg.id)?.reject(new Error(msg.message));
          else reject(new Error(msg.message));
        }
        if (msg.id) waiting.delete(msg.id);
      };
      worker!.postMessage({ type: "load", model, tokens }, [model]);
    });
  })();
  ready.catch(() => {
    ready = null;
  });
  return ready;
}

/** Hindi text from 16 kHz mono audio, on the phone. */
export async function transcribeOffline(samples: Float32Array): Promise<{ text: string; ms: number }> {
  await loadRecognizer();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ type: "transcribe", id, samples });
  });
}
