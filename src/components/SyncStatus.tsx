"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CloudOff, CloudUpload, TriangleAlert } from "lucide-react";
import { flushOutbox, onOutboxChange, pendingOps } from "@/offline/outbox";

/** Network and outbox status: shown only when something needs her attention. */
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

  const base = "mb-4 flex w-full items-center gap-3 rounded-2xl p-3 text-left text-sm";
  if (!online)
    return (
      <Link href="/offline" className={`${base} bg-ink text-white`}>
        <CloudOff className="h-5 w-5 shrink-0" aria-hidden />
        <span>
          <span className="block font-semibold">No network: working offline · नेटवर्क नहीं, ऑफ़लाइन काम</span>
          <span className="block text-white/80">
            {pending ? `${pending} saves waiting to send · ${pending} सेव भेजने बाकी` : "Forms you fill are saved on the phone. · फ़ॉर्म फ़ोन में सेव होंगे।"}
          </span>
        </span>
      </Link>
    );
  if (failed)
    return (
      <Link href="/offline" className={`${base} border border-red-200 bg-red-50 text-red-900`}>
        <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden />
        {failed} saves could not be sent. Tap to see why. · कुछ सेव नहीं भेजे जा सके।
      </Link>
    );
  if (pending)
    return (
      <button type="button" onClick={() => void flushOutbox()} className={`${base} border border-saffron-100 bg-saffron-50 text-saffron-700`}>
        <CloudUpload className="h-5 w-5 shrink-0" aria-hidden />
        Sending {pending} saves… · {pending} सेव भेजे जा रहे हैं… (tap to retry)
      </button>
    );
  return <p className="sr-only">All saved</p>;
}
