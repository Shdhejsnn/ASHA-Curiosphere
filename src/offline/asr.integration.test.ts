// Runs the real Hindi model through the same code the browser uses (onnxruntime-web
// in Node). Skipped unless ASR_MODEL_DIR points at a folder with model.int8.onnx
// and tokens.txt, because the model is 140 MB.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createRecognizer, type OrtModule } from "./asr";
import { resample } from "@/lib/recorder";

const dir = process.env.ASR_MODEL_DIR;
const audioDir = new URL("../../test-audio/synthetic/", import.meta.url).pathname;

function readWav(path: string): { samples: Float32Array; rate: number } {
  const b = readFileSync(path);
  const rate = b.readUInt32LE(24);
  const pcm = new Int16Array(b.buffer, b.byteOffset + 44, (b.length - 44) / 2);
  return { samples: Float32Array.from(pcm, (v) => v / 32768), rate };
}

describe.skipIf(!dir)("offline Hindi recognizer (real model)", () => {
  it("transcribes the synthetic visits", async () => {
    const ort = (await import("onnxruntime-web")) as unknown as OrtModule;
    const rec = await createRecognizer(ort, readFileSync(`${dir}/model.int8.onnx`), readFileSync(`${dir}/tokens.txt`, "utf8"));
    for (const f of readdirSync(audioDir).filter((x) => x.endsWith(".wav")).sort()) {
      const { samples, rate } = readWav(audioDir + f);
      const t0 = Date.now();
      const text = await rec.transcribe(resample(samples, rate, 16000));
      console.log(`${f.padEnd(22)} ${(samples.length / rate).toFixed(1)}s audio in ${((Date.now() - t0) / 1000).toFixed(2)}s: ${text}`);
      expect(text.length).toBeGreaterThan(10);
    }
  }, 300_000);
});
