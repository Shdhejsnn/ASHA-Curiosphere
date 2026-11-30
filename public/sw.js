// Service worker: keeps ASHA Awaaz usable with no network.
// - Build files (/_next/static, content-hashed): cache first.
// - Pages: network first, falling back to the saved copy of the same page.
// - In-app navigation data (RSC): never cached. If it fails offline, Next.js
//   falls back to a full page load, which is then served from the cache.
// - /api (speech, AI): network only.
const CACHE = "asha-app-v2";
const PAGES = ["/", "/home", "/households", "/member", "/household", "/form", "/alert", "/incentives", "/offline", "/supervisor"];
const ASSETS = ["/manifest.webmanifest", "/icon.svg", "/pcm-worklet.js"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all([...PAGES, ...ASSETS].map((url) => cache.add(url).catch(() => undefined))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("asha-app-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isRsc = (request, url) => request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (isRsc(request, url)) {
    event.respondWith(fetch(request).catch(() => Response.error()));
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/ort/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) caches.open(CACHE).then((c) => c.put(request, res.clone()));
            return res;
          })
      )
    );
    return;
  }

  if (request.mode === "navigate") {
    // Pages read their ids from the query string, so the page itself is the same for every id.
    const key = url.pathname;
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(key, res.clone()));
          return res;
        })
        .catch(() => caches.match(key).then((hit) => hit || caches.match("/home")).then((hit) => hit || Response.error()))
    );
    return;
  }

  // Other same-origin files (icons, manifest, worklet): stale while revalidate.
  event.respondWith(
    caches.match(request).then((hit) => {
      const fresh = fetch(request)
        .then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(request, res.clone()));
          return res;
        })
        .catch(() => hit);
      return hit || fresh;
    })
  );
});
