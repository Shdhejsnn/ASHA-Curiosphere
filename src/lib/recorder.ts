"use client";

// Records the microphone as 16 kHz mono 16-bit WAV. WAV is accepted by every
// speech service, and 16 kHz is what on-device speech models expect (Phase 5).

export const TARGET_RATE = 16000;

export interface Recording {
  blob: Blob;
  /** The same audio as 16 kHz samples, for on-phone speech recognition. */
  samples: Float32Array;
  seconds: number;
  /** Loudest short-window level, 0..1; near 0 means nothing was said. */
  peak: number;
}

export interface Recorder {
  stop: () => Promise<Recording>;
  cancel: () => void;
}

export class MicError extends Error {
  constructor(
    message: string,
    public readonly kind: "denied" | "unsupported" | "silent" | "failed"
  ) {
    super(message);
  }
}

export async function startRecording(onLevel?: (level: number, seconds: number) => void): Promise<Recorder> {
  if (!navigator.mediaDevices?.getUserMedia) throw new MicError("This browser cannot record audio.", "unsupported");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch (err) {
    const name = (err as DOMException)?.name;
    throw new MicError(
      name === "NotAllowedError" ? "Microphone permission was denied." : "Could not open the microphone.",
      name === "NotAllowedError" ? "denied" : "failed"
    );
  }

  // Ask for 16 kHz directly; some browsers ignore it, so resample if needed.
  let ctx: AudioContext;
  try {
    ctx = new AudioContext({ sampleRate: TARGET_RATE });
  } catch {
    ctx = new AudioContext();
  }
  await ctx.audioWorklet.addModule("/pcm-worklet.js");
  const source = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, "pcm-recorder");
  const chunks: Float32Array[] = [];
  let total = 0;
  let peak = 0;
  // The worklet sends ~125 small chunks a second; report the level ~10 times a
  // second so the page is not re-drawn constantly on low-end phones.
  let windowPeak = 0;
  let lastReport = 0;

  node.port.onmessage = (e: MessageEvent<Float32Array>) => {
    const data = e.data;
    chunks.push(data);
    total += data.length;
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    const rms = Math.sqrt(sum / data.length);
    peak = Math.max(peak, rms);
    windowPeak = Math.max(windowPeak, rms);
    const now = performance.now();
    if (onLevel && now - lastReport >= 100) {
      onLevel(Math.min(1, windowPeak * 6), total / ctx.sampleRate);
      windowPeak = 0;
      lastReport = now;
    }
  };
  source.connect(node);

  const close = () => {
    source.disconnect();
    node.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };

  return {
    cancel: close,
    stop: async () => {
      close();
      const samples = concat(chunks, total);
      const pcm = ctx.sampleRate === TARGET_RATE ? samples : resample(samples, ctx.sampleRate, TARGET_RATE);
      return { blob: encodeWav(pcm, TARGET_RATE), samples: pcm, seconds: pcm.length / TARGET_RATE, peak };
    },
  };
}

function concat(chunks: Float32Array[], total: number): Float32Array {
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** Linear resampling; good enough for speech. */
export function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = pos - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}
