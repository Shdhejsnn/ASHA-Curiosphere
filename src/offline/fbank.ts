// Log-mel filterbank features for the offline Hindi model (IndicConformer,
// NeMo CTC), matching what sherpa-onnx computes for NeMo models
// (kaldi-native-fbank with: 16 kHz, 25 ms frames every 10 ms, snip_edges
// false, no DC removal, pre-emphasis 0.97, Hann window, 512-point FFT,
// power spectrum, 80 librosa/Slaney mel bins from 0 Hz to Nyquist,
// log with FLT_EPSILON floor), then NeMo "per_feature" normalisation.
// Checked against kaldi-native-fbank in src/offline/fbank.test.ts.

export const SAMPLE_RATE = 16000;
export const NUM_MELS = 80;
const FRAME_LEN = 400; // 25 ms
const FRAME_SHIFT = 160; // 10 ms
const N_FFT = 512;
const PREEMPH = 0.97;
const FLT_EPSILON = 1.1920928955078125e-7;

let cachedWindow: Float64Array | null = null;
let cachedMel: { start: number; weights: Float64Array }[] | null = null;

function hannWindow(): Float64Array {
  if (cachedWindow) return cachedWindow;
  // kaldi-native-fbank "hann": periodic Hann, 0.5 - 0.5 cos(2*pi*i / N)
  const w = new Float64Array(FRAME_LEN);
  for (let i = 0; i < FRAME_LEN; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME_LEN);
  return (cachedWindow = w);
}

// Slaney mel scale (librosa default, htk=False).
const F_SP = 200 / 3;
const MIN_LOG_HZ = 1000;
const MIN_LOG_MEL = MIN_LOG_HZ / F_SP;
const LOGSTEP = Math.log(6.4) / 27;
const hzToMel = (hz: number) => (hz >= MIN_LOG_HZ ? MIN_LOG_MEL + Math.log(hz / MIN_LOG_HZ) / LOGSTEP : hz / F_SP);
const melToHz = (mel: number) => (mel >= MIN_LOG_MEL ? MIN_LOG_HZ * Math.exp(LOGSTEP * (mel - MIN_LOG_MEL)) : F_SP * mel);

/** librosa.filters.mel(sr=16000, n_fft=512, n_mels=80, fmin=0, fmax=8000, norm="slaney"), stored sparsely. */
function melBanks() {
  if (cachedMel) return cachedMel;
  const nBins = N_FFT / 2 + 1;
  const fftFreqs = Array.from({ length: nBins }, (_, i) => (i * SAMPLE_RATE) / N_FFT);
  const minMel = hzToMel(0);
  const maxMel = hzToMel(SAMPLE_RATE / 2);
  const melF = Array.from({ length: NUM_MELS + 2 }, (_, i) => melToHz(minMel + ((maxMel - minMel) * i) / (NUM_MELS + 1)));
  const banks: { start: number; weights: Float64Array }[] = [];
  for (let m = 0; m < NUM_MELS; m++) {
    const lower = melF[m];
    const center = melF[m + 1];
    const upper = melF[m + 2];
    const enorm = 2 / (upper - lower);
    const row = new Float64Array(nBins);
    let first = -1;
    let last = -1;
    for (let k = 0; k < nBins; k++) {
      const f = fftFreqs[k];
      const w = Math.max(0, Math.min((f - lower) / (center - lower), (upper - f) / (upper - center))) * enorm;
      row[k] = w;
      if (w > 0) {
        if (first < 0) first = k;
        last = k;
      }
    }
    banks.push(first < 0 ? { start: 0, weights: new Float64Array(0) } : { start: first, weights: row.slice(first, last + 1) });
  }
  return (cachedMel = banks);
}

/** In-place iterative radix-2 FFT on real/imag arrays of length N_FFT. */
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci;
        const ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/** Number of frames Kaldi produces with snip_edges=false. */
export function numFrames(numSamples: number): number {
  return Math.floor((numSamples + FRAME_SHIFT / 2) / FRAME_SHIFT);
}

/** Log-mel features, frames x 80, row-major. Audio: 16 kHz mono in [-1, 1]. */
export function logMelFeatures(samples: Float32Array): { data: Float32Array; frames: number } {
  const frames = numFrames(samples.length);
  const out = new Float32Array(frames * NUM_MELS);
  const win = hannWindow();
  const banks = melBanks();
  const re = new Float64Array(N_FFT);
  const im = new Float64Array(N_FFT);
  const frame = new Float64Array(FRAME_LEN);
  const n = samples.length;

  for (let f = 0; f < frames; f++) {
    // snip_edges=false: frame centred on f*shift + shift/2, reflecting at the edges.
    const start = f * FRAME_SHIFT + FRAME_SHIFT / 2 - FRAME_LEN / 2;
    for (let i = 0; i < FRAME_LEN; i++) {
      let s = start + i;
      while (s < 0 || s >= n) s = s < 0 ? -s - 1 : 2 * n - 1 - s;
      frame[i] = samples[s];
    }
    // Pre-emphasis (Kaldi order: last sample first; first sample uses itself).
    for (let i = FRAME_LEN - 1; i > 0; i--) frame[i] -= PREEMPH * frame[i - 1];
    frame[0] -= PREEMPH * frame[0];
    re.fill(0);
    im.fill(0);
    for (let i = 0; i < FRAME_LEN; i++) re[i] = frame[i] * win[i];
    fft(re, im);
    const power = new Float64Array(N_FFT / 2 + 1);
    for (let k = 0; k <= N_FFT / 2; k++) power[k] = re[k] * re[k] + im[k] * im[k];
    for (let m = 0; m < NUM_MELS; m++) {
      const { start: s0, weights } = banks[m];
      let e = 0;
      for (let k = 0; k < weights.length; k++) e += weights[k] * power[s0 + k];
      out[f * NUM_MELS + m] = Math.log(Math.max(e, FLT_EPSILON));
    }
  }
  return { data: out, frames };
}

/**
 * NeMo "per_feature" normalisation, transposed to the model's input layout
 * [1, 80, frames]: each mel bin gets zero mean and unit (unbiased) std over time.
 */
export function normalisePerFeature(feats: { data: Float32Array; frames: number }): Float32Array {
  const { data, frames } = feats;
  const out = new Float32Array(NUM_MELS * frames);
  for (let m = 0; m < NUM_MELS; m++) {
    let mean = 0;
    for (let t = 0; t < frames; t++) mean += data[t * NUM_MELS + m];
    mean /= frames;
    let v = 0;
    for (let t = 0; t < frames; t++) v += (data[t * NUM_MELS + m] - mean) ** 2;
    const std = Math.sqrt(v / Math.max(1, frames - 1)) + 1e-5;
    for (let t = 0; t < frames; t++) out[m * frames + t] = (data[t * NUM_MELS + m] - mean) / std;
  }
  return out;
}
