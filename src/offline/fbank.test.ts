import { describe, expect, it } from "vitest";
import fixture from "./fbank.fixture.json";
import { logMelFeatures, normalisePerFeature, NUM_MELS, numFrames } from "./fbank";

// Same deterministic signal as the Python script that produced the fixture
// with kaldi-native-fbank (the library sherpa-onnx uses).
const signal = Float32Array.from({ length: 16000 }, (_, i) =>
  0.3 * Math.sin((2 * Math.PI * 440 * i) / 16000) + 0.2 * Math.sin((2 * Math.PI * 1234 * i) / 16000) + 0.05 * Math.sin((2 * Math.PI * 3000 * i) / 16000 + 0.5)
);

describe("log-mel features match kaldi-native-fbank", () => {
  const feats = logMelFeatures(signal);

  it("produces the same number of frames (snip_edges=false)", () => {
    expect(feats.frames).toBe(fixture.frames);
    expect(numFrames(16000)).toBe(100);
  });

  for (const [row, expected] of Object.entries(fixture.rows)) {
    it(`frame ${row} matches within 1e-3`, () => {
      const got = Array.from(feats.data.slice(Number(row) * NUM_MELS, (Number(row) + 1) * NUM_MELS));
      const worst = Math.max(...got.map((v, i) => Math.abs(v - (expected as number[])[i])));
      expect(worst).toBeLessThan(1e-3);
    });
  }

  it("normalises each mel bin to zero mean, unit std, laid out [80, frames]", () => {
    const n = normalisePerFeature(feats);
    const bin = Array.from(n.slice(10 * feats.frames, 11 * feats.frames));
    const mean = bin.reduce((a, b) => a + b, 0) / bin.length;
    const std = Math.sqrt(bin.reduce((a, b) => a + (b - mean) ** 2, 0) / (bin.length - 1));
    expect(Math.abs(mean)).toBeLessThan(1e-4);
    expect(std).toBeCloseTo(1, 2); // the +1e-5 guard pulls it slightly below 1
  });
});
