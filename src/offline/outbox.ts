"use client";

import { supabase } from "@/lib/supabase";
import { kvGet, kvSet, kvUpdate } from "./kv";

// Every save goes through this outbox: written to the phone first, then sent
// to the database in order as soon as there is a connection. Online and
// offline use the same path; online it just empties at once.

export type Op =
  | { id: string; kind: "insert"; table: string; row: Record<string, unknown> }
  | { id: string; kind: "update"; table: string; match: string; patch: Record<string, unknown> };

interface QueuedOp {
  op: Op;
  attempts: number;
  lastError?: string;
  queuedAt: string;
}

const KEY = "outbox";
const MAX_ATTEMPTS = 8;
let flushing: Promise<FlushResult> | null = null;
const listeners = new Set<() => void>();

export function onOutboxChange(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn());

export async function enqueue(ops: Op[]) {
  const now = new Date().toISOString();
  await kvUpdate<QueuedOp[]>(KEY, (old) => [...(old ?? []), ...ops.map((op) => ({ op, attempts: 0, queuedAt: now }))]);
  notify();
}

export async function pendingOps(): Promise<QueuedOp[]> {
  return (await kvGet<QueuedOp[]>(KEY)) ?? [];
}

export function isNetworkError(err: { message?: string; code?: string } | null | undefined): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  const m = err?.message ?? "";
  return /failed to fetch|networkerror|load failed|fetch failed|network request failed|err_internet_disconnected/i.test(m);
}

/** Column a newer migration adds but this database does not have yet. */
function missingColumn(err: { message?: string; code?: string }): string | null {
  const m = /Could not find the '([^']+)' column/i.exec(err.message ?? "") ?? /column "?([a-z_]+)"? (?:of relation \S+ )?does not exist/i.exec(err.message ?? "");
  return err.code === "PGRST204" || err.code === "42703" ? (m?.[1] ?? null) : null;
}

async function send(op: Op): Promise<"done" | "network" | { error: string }> {
  let body = op.kind === "insert" ? { ...op.row } : { ...op.patch };
  for (let tries = 0; tries < 6; tries++) {
    const q =
      op.kind === "insert"
        ? supabase.from(op.table).insert(body).select("id")
        : supabase.from(op.table).update(body).eq("id", op.match).select("id");
    const { error } = await q;
    if (!error) return "done";
    if (isNetworkError(error)) return "network";
    if (error.code === "23505") return "done"; // already sent earlier (same id)
    const col = missingColumn(error);
    if (col && col in body) {
      // Keep going without the column the database lacks.
      body = Object.fromEntries(Object.entries(body).filter(([k]) => k !== col));
      continue;
    }
    return { error: `${error.code ?? ""} ${error.message}`.trim() };
  }
  return { error: "too many missing columns" };
}

export interface FlushResult {
  sent: number;
  left: number;
  failed: number;
}

/** Sends queued saves in order. Stops at the first network failure. */
export function flushOutbox(): Promise<FlushResult> {
  flushing ??= (async () => {
    let sent = 0;
    try {
      for (;;) {
        const queue = (await kvGet<QueuedOp[]>(KEY)) ?? [];
        const next = queue.find((q) => q.attempts < MAX_ATTEMPTS);
        if (!next) break;
        const r = await send(next.op);
        if (r === "network") break;
        await kvUpdate<QueuedOp[]>(KEY, (old) =>
          (old ?? []).flatMap((q) => {
            if (q.op.id !== next.op.id) return [q];
            if (r === "done") return [];
            return [{ ...q, attempts: q.attempts + 1, lastError: r.error }];
          })
        );
        if (r === "done") sent++;
        notify();
      }
    } finally {
      flushing = null;
    }
    const queue = (await kvGet<QueuedOp[]>(KEY)) ?? [];
    return { sent, left: queue.length, failed: queue.filter((q) => q.attempts >= MAX_ATTEMPTS).length };
  })();
  return flushing;
}

/** Removes saves that failed for good (after the person has seen them). */
export async function dropFailed() {
  await kvSet(KEY, ((await kvGet<QueuedOp[]>(KEY)) ?? []).filter((q) => q.attempts < MAX_ATTEMPTS));
  notify();
}
