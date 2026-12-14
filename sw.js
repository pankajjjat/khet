/* Offline cache for the farm site.

   Pages are fetched fresh when online and fall back to the cache offline.
   Assets come from the cache immediately and refresh in the background.
   Bump CACHE when the cached files change so old copies are dropped. */
const CACHE = "khet-v6";

const CORE = [
  "./",
  "index.html",
  "weather.html",
  "mandi.html",
  "records.html",
  "knowledge.html",
  "crop.html",
  "style.css",
  "menu.js",
  "theme.js",
  "main.js",
  "weather.js",
  "mandi.js",
  "records.js",
  "knowledge.js",
  "crop.js",
  "manifest.webmanifest",
  "favicon.svg",
  "data/field.js",
  "data/neighbours.js",
  "data/crops.js",
  "data/satellite.js",
  "data/mandi.json",
  "data/mandi-history.json",
  "vendor/three.module.js",
  "vendor/three.core.min.js",
  "vendor/addons/OrbitControls.js",
  "assets/instrument-serif.woff2",
  "assets/satellite.jpg",
  "assets/khasra-535.png",
  "assets/khasra-536.png",
  "assets/khasra-537.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
];

/* Pre-cache from the network, not from a possibly stale HTTP cache. */
async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    CORE.map(async (url) => {
      const response = await fetch(url, { cache: "reload" });
      if (response.ok) await cache.put(url, response);
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() =>
          caches
            .match(request, { ignoreSearch: true })
            .then((hit) => hit || caches.match("index.html"))
        )
    );
    return;
  }

  /* Pages and code: fresh when online, cached when not, so a deploy is never
     hidden behind an old cache. Images, fonts, data and vendor files: from the
     cache at once, refreshed in the background. */
  const freshFirst =
    request.destination === "script" ||
    request.destination === "style" ||
    request.destination === "document" ||
    /\.(html|js|mjs|css|json|webmanifest)$/.test(url.pathname);

  if (freshFirst) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request, { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((hit) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
