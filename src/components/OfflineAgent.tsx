"use client";

import { useEffect } from "react";
import { flushOutbox } from "@/offline/outbox";

const RETRY_MS = 30_000;
const PAGES = ["/home", "/households", "/member", "/household", "/form", "/alert", "/incentives", "/offline"];

/**
 * While online, loads every page and the build files it needs once, so the
 * service worker has them all before the ASHA walks out of network range.
 */
async function prepareForOffline() {
  try {
    if (sessionStorage.getItem("asha-awaaz:prepared")) return;
  } catch {
    // storage blocked: just do it
  }
  await navigator.serviceWorker.ready;
  const assets = new Set<string>();
  for (const page of PAGES) {
    const html = await fetch(page, { credentials: "same-origin" }).then((r) => (r.ok ? r.text() : ""), () => "");
    for (const m of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) assets.add(m[1]);
  }
  await Promise.all([...assets].map((a) => fetch(a).catch(() => undefined)));
  try {
    sessionStorage.setItem("asha-awaaz:prepared", "1");
  } catch {
    // fine
  }
}

/**
 * Runs on every page: registers the service worker (which keeps the app
 * usable with no network) and sends waiting saves when the network returns.
 */
export function OfflineAgent() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      void navigator.serviceWorker
        .register("/sw.js")
        .then(() => {
          if (navigator.onLine) return prepareForOffline();
        })
        .catch(() => undefined);
    } else if ("serviceWorker" in navigator) {
      // Development: a service worker left over from a production run on the
      // same address would serve stale build files. Remove it and its copies.
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .then(() => caches.keys())
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith("asha-app-")).map((k) => caches.delete(k))))
        .catch(() => undefined);
    }
    const flush = () => void flushOutbox().catch(() => undefined);
    flush();
    window.addEventListener("online", flush);
    const timer = setInterval(() => navigator.onLine && flush(), RETRY_MS);
    return () => {
      window.removeEventListener("online", flush);
      clearInterval(timer);
    };
  }, []);
  return null;
}
