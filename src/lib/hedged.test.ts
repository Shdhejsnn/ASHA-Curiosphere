import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hedged } from "./hedged";

// Fake model: answers `value` after `ms`, or fails after `ms` if value is an Error.
const fake = (plan: Record<string, { ms: number; value: string | Error }>) => (model: string, signal: AbortSignal) =>
  new Promise<string>((resolve, reject) => {
    const p = plan[model];
    const t = setTimeout(() => (p.value instanceof Error ? reject(p.value) : resolve(p.value)), p.ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new Error("aborted"));
    });
  });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("hedged model racing", () => {
  it("uses the first model when it answers in time", async () => {
    const p = hedged(["a", "b"], fake({ a: { ms: 1000, value: "A" }, b: { ms: 500, value: "B" } }), 3000);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(p).resolves.toEqual({ result: "A", model: "a" });
  });

  it("falls through immediately when a model fails fast", async () => {
    const p = hedged(["a", "b"], fake({ a: { ms: 100, value: new Error("503") }, b: { ms: 500, value: "B" } }), 3000);
    await vi.advanceTimersByTimeAsync(700);
    await expect(p).resolves.toEqual({ result: "B", model: "b" });
  });

  it("starts the next model when the first is slow, and takes whichever answers", async () => {
    const p = hedged(["a", "b"], fake({ a: { ms: 20000, value: "A" }, b: { ms: 500, value: "B" } }), 3000);
    await vi.advanceTimersByTimeAsync(3600);
    await expect(p).resolves.toEqual({ result: "B", model: "b" });
  });

  it("waits a little for a better model before settling for a weaker one", async () => {
    // a (better) answers at 5 s; b (weaker) starts at 3 s and answers at 3.5 s; grace 3 s.
    const p = hedged(["a", "b"], fake({ a: { ms: 5000, value: "A" }, b: { ms: 500, value: "B" } }), 3000, 3000);
    await vi.advanceTimersByTimeAsync(5100);
    await expect(p).resolves.toEqual({ result: "A", model: "a" });
  });

  it("takes the weaker answer once the grace period runs out", async () => {
    const p = hedged(["a", "b"], fake({ a: { ms: 20000, value: "A" }, b: { ms: 500, value: "B" } }), 3000, 3000);
    await vi.advanceTimersByTimeAsync(6600);
    await expect(p).resolves.toEqual({ result: "B", model: "b" });
  });

  it("takes the weaker answer at once if the better model then fails", async () => {
    const p = hedged(["a", "b"], fake({ a: { ms: 4000, value: new Error("503") }, b: { ms: 500, value: "B" } }), 3000, 3000);
    await vi.advanceTimersByTimeAsync(4100);
    await expect(p).resolves.toEqual({ result: "B", model: "b" });
  });

  it("rejects with every model's error when all fail", async () => {
    const p = hedged(["a", "b"], fake({ a: { ms: 100, value: new Error("busy") }, b: { ms: 100, value: new Error("down") } }), 3000);
    const check = expect(p).rejects.toThrow(/a: busy.*b: down/);
    await vi.advanceTimersByTimeAsync(500);
    await check;
  });

  it("never runs the same model twice", async () => {
    const calls: string[] = [];
    const attempt = (m: string, s: AbortSignal) => {
      calls.push(m);
      return fake({ a: { ms: 100, value: new Error("x") }, b: { ms: 10000, value: "B" }, c: { ms: 100, value: "C" } })(m, s);
    };
    const p = hedged(["a", "b", "c"], attempt, 3000);
    await vi.advanceTimersByTimeAsync(3300);
    await expect(p).resolves.toEqual({ result: "C", model: "c" });
    expect(calls).toEqual(["a", "b", "c"]);
  });
});
