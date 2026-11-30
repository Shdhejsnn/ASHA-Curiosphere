import { logMelFeatures, normalisePerFeature, NUM_MELS } from "./fbank";

// Offline Hindi speech recognition: AI4Bharat IndicConformer (CTC head,
// int8, sherpa-onnx export by ngiftsun on Hugging Face, CC-BY-4.0).
// Input: 16 kHz mono audio. Output: Hindi text in Devanagari.

export const MODEL_REPO = "ngiftsun/indicconformer-hi-int8-sherpa";
// Pinned to a commit so the file can't change under us.
export const MODEL_REVISION = "7c3806fe01eb9b50784f09fe22cfeabf642c218e";
export const MODEL_FILE = "model.int8.onnx";
export const TOKENS_FILE = "tokens.txt";
export const MODEL_BYTES = 140_451_556;
export const modelUrl = (file: string) => `https://huggingface.co/${MODEL_REPO}/resolve/${MODEL_REVISION}/${file}`;

/** tokens.txt: "<token> <id>" per line; the blank is "<blk>" (last). */
export function parseTokens(text: string): { vocab: string[]; blank: number } {
  const vocab: string[] = [];
  let blank = -1;
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const i = line.lastIndexOf(" ");
    const tok = line.slice(0, i);
    const id = Number(line.slice(i + 1));
    vocab[id] = tok;
    if (tok === "<blk>") blank = id;
  }
  return { vocab, blank: blank >= 0 ? blank : vocab.length - 1 };
}

/** Greedy CTC: best token per frame, merge repeats, drop blanks, join BPE pieces. */
export function ctcGreedy(logprobs: Float32Array, frames: number, vocabSize: number, vocab: string[], blank: number): string {
  const out: string[] = [];
  let prev = -1;
  for (let t = 0; t < frames; t++) {
    let best = 0;
    let bestVal = -Infinity;
    const base = t * vocabSize;
    for (let k = 0; k < vocabSize; k++) {
      const v = logprobs[base + k];
      if (v > bestVal) {
        bestVal = v;
        best = k;
      }
    }
    if (best !== prev && best !== blank) out.push(vocab[best] ?? "");
    prev = best;
  }
  return out.join("").replace(/▁/g, " ").replace(/\s+/g, " ").trim();
}

// Minimal shape of onnxruntime (web or node) that we use.
export interface OrtTensor {
  data: unknown;
  dims: readonly number[];
}
export interface OrtModule {
  Tensor: new (type: string, data: Float32Array | BigInt64Array, dims: number[]) => OrtTensor;
  InferenceSession: { create(model: Uint8Array, options?: object): Promise<OrtSession> };
}
export interface OrtSession {
  run(feeds: Record<string, OrtTensor>): Promise<Record<string, OrtTensor>>;
}

export interface Recognizer {
  transcribe(samples: Float32Array): Promise<string>;
}

export async function createRecognizer(ort: OrtModule, model: Uint8Array, tokensText: string, sessionOptions: object = {}): Promise<Recognizer> {
  const session = await ort.InferenceSession.create(model, sessionOptions);
  const { vocab, blank } = parseTokens(tokensText);
  return {
    async transcribe(samples: Float32Array) {
      if (samples.length < 1600) return ""; // under 0.1 s
      const feats = logMelFeatures(samples);
      const input = normalisePerFeature(feats);
      const out = await session.run({
        audio_signal: new ort.Tensor("float32", input, [1, NUM_MELS, feats.frames]),
        length: new ort.Tensor("int64", BigInt64Array.from([BigInt(feats.frames)]), [1]),
      });
      const lp = out.logprobs;
      const [, frames, vocabSize] = lp.dims;
      return ctcGreedy(lp.data as Float32Array, frames, vocabSize, vocab, blank);
    },
  };
}
