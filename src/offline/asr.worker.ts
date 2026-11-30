// Web worker: runs the offline Hindi model away from the page, so the screen
// stays responsive while it works.
import * as ort from "onnxruntime-web/wasm";
import { createRecognizer, type OrtModule, type Recognizer } from "./asr";

ort.env.wasm.wasmPaths = "/ort/";
// Threads need a cross-origin isolated page; otherwise one thread.
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;

let recognizer: Recognizer | null = null;

type In = { type: "load"; model: ArrayBuffer; tokens: string } | { type: "transcribe"; id: number; samples: Float32Array };

self.onmessage = async (e: MessageEvent<In>) => {
  const msg = e.data;
  try {
    if (msg.type === "load") {
      const t0 = performance.now();
      recognizer = await createRecognizer(ort as unknown as OrtModule, new Uint8Array(msg.model), msg.tokens);
      self.postMessage({ type: "ready", ms: Math.round(performance.now() - t0) });
    } else if (msg.type === "transcribe") {
      if (!recognizer) throw new Error("model not loaded");
      const t0 = performance.now();
      const text = await recognizer.transcribe(msg.samples);
      self.postMessage({ type: "result", id: msg.id, text, ms: Math.round(performance.now() - t0) });
    }
  } catch (err) {
    self.postMessage({ type: "error", id: (msg as { id?: number }).id, message: err instanceof Error ? err.message : String(err) });
  }
};
