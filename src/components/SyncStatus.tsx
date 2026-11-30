"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { flushOutbox, onOutboxChange, pendingOps } from "@/offline/outbox";

/** Network and outbox status for the ASHA: offline, sending, or all saved. */
export function SyncStatus() {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [failed, setFailed] = useState(0);

  useEffect(() => {
    const refresh = async () => {
      const q = await pendingOps();
      setPending(q.length);
      setFailed(q.filter((x) => x.attempts >= 8).length);
    };
    const update = () => setOnline(navigator.onLine);
    update();
    void refresh();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    const off = onOutboxChange(() => void refresh());
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      off();
    };
  }, []);

  if (!online)
    return (
      <Link href="/offline" className="mb-4 block rounded-xl border border-slate-400 bg-slate-800 p-3 text-sm text-white">
        <span className="font-semibold">📴 No network: working offline · नेटवर्क नहीं, ऑफ़लाइन काम</span>
        <span className="block">
          {pending ? `${pending} saves waiting to send · ${pending} सेव भेजने बाकी` : "Forms you fill are saved on the phone. · भरे फ़ॉर्म फ़ोन में सेव होंगे।"}
        </span>
      </Link>
    );
  if (failed)
    return (
      <Link href="/offline" className="mb-4 block rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">
        {failed} saves could not be sent. Tap to see why. · कुछ सेव नहीं भेजे जा सके।
      </Link>
    );
  if (pending)
    return (
      <button type="button" onClick={() => void flushOutbox()} className="mb-4 block w-full rounded-xl border border-amber-300 bg-amber-50 p-3 text-left text-sm text-amber-950">
        Sending {pending} saves… · {pending} सेव भेजे जा रहे हैं… (tap to retry)
      </button>
    );
  return (
    <Link href="/offline" className="mb-4 block text-right text-xs text-slate-500 underline">
      ✓ All saved · Offline settings
    </Link>
  );
}
