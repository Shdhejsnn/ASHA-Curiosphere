// Model racing with fallbacks, shared by the Gemini calls. Kept free of
// server-only imports so it can be unit-tested.

export type Attempt<T> = (model: string, signal: AbortSignal) => Promise<T>;

const ATTEMPT_TIMEOUT_MS = 25000;

/**
 * Runs `attempt` across `models` (best first) with hedging. If a weaker model
 * answers while a better one is still working, its answer is held for up to
 * `preferBetterMs` in case the better one finishes; then the best answer so
 * far wins. Remaining requests are cancelled.
 */
export async function hedged<T>(
  models: readonly string[],
  attempt: Attempt<T>,
  hedgeMs = 3000,
  preferBetterMs = 0
): Promise<{ result: T; model: string }> {
  const controllers: AbortController[] = [];
  const errors: string[] = [];
  return new Promise((resolve, reject) => {
    let settled = false;
    const launched = new Set<number>();
    const running = new Set<number>();
    const timers: ReturnType<typeof setTimeout>[] = [];
    let best: { index: number; result: T } | null = null;
    let graceTimer: ReturnType<typeof setTimeout> | null = null;

    const finishAll = () => {
      timers.forEach(clearTimeout);
      if (graceTimer) clearTimeout(graceTimer);
      controllers.forEach((c) => c.abort());
    };
    const win = (index: number, result: T) => {
      if (settled) return;
      settled = true;
      finishAll();
      resolve({ result, model: models[index] });
    };
    const betterStillRunning = (index: number) => [...running].some((j) => j < index);
    const settleIfDone = () => {
      if (settled) return;
      if (best && !betterStillRunning(best.index)) return win(best.index, best.result);
      if (!best && running.size === 0 && launched.size === models.length) {
        settled = true;
        finishAll();
        reject(new Error(`All Gemini models failed or are busy. ${errors.join(" | ")}`));
      }
    };

    const start = (i: number) => {
      if (settled || i >= models.length || launched.has(i)) return;
      launched.add(i);
      running.add(i);
      const model = models[i];
      const controller = new AbortController();
      controllers.push(controller);
      const timeout = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
      // Start the next model early if this one is slow.
      timers.push(setTimeout(() => start(i + 1), hedgeMs));
      attempt(model, controller.signal)
        .then((result) => {
          clearTimeout(timeout);
          running.delete(i);
          if (settled) return;
          if (!best || i < best.index) best = { index: i, result };
          if (!betterStillRunning(i) || preferBetterMs === 0) return win(best.index, best.result);
          // A better model is still working: give it a little longer.
          graceTimer ??= setTimeout(() => best && win(best.index, best.result), preferBetterMs);
        })
        .catch((err) => {
          clearTimeout(timeout);
          running.delete(i);
          errors.push(`${model}: ${err instanceof Error ? err.message.slice(0, 160) : String(err)}`);
          if (settled) return;
          // Failed fast: start the next one now instead of waiting for the hedge timer.
          if (!best) start(i + 1);
          settleIfDone();
        });
    };
    start(0);
  });
}

