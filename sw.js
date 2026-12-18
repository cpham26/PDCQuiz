// PDCQuiz v4.4.4 - Network first, with a fallback for local application files.
const CACHE_PREFIX = "pdcquiz-cache-";
const LEGACY_CACHE_PREFIX = "novaquiz-cache-";
const CACHE_NAME = CACHE_PREFIX + "v4.4.4";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css?v=4.4.4",
  "./ui/glass.css?v=4.4.4",
  "./ui/appearance.css?v=4.4.4",
  "./ui/appearance.js?v=4.4.4",
  "./ui/creator.css?v=4.4.4",
  "./ui/runner.css?v=4.4.4",
  "./ui/dialogs.css?v=4.4.4",
  "./ui/mark.svg",
  "./ui/mark-mono.svg",
  "./ui/quiz-art.svg",
  "./ui/waves.svg",
  "./app.js?v=4.4.4",
  "./manifest.json",
  "./jszip.min.js",
  "./pdf.min.js",
  "./pdf.worker.min.js"
];
const LOCAL_PATHS = new Set(ASSETS_TO_CACHE.map(asset =>
  new URL(asset, self.registration.scope).pathname));

// Install: Cache critical assets and skip waiting immediately
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(ASSETS_TO_CACHE);
      await self.skipWaiting();
    })
  );
});

// Activate: Delete all old caches and claim all clients immediately
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && (key.startsWith(CACHE_PREFIX) || key.startsWith(LEGACY_CACHE_PREFIX))) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch: Network-First strategy (always get latest updates from server, fallback to cache if offline)
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin ||
      !LOCAL_PATHS.has(url.pathname)) return;

  event.respondWith(
    fetch(event.request)
      .then(async (networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(event.request, networkResponse.clone());
          } catch (err) {
            console.warn("[PDCQuiz SW] Không thể cập nhật bộ nhớ đệm:", err);
          }
        }
        return networkResponse;
      })
      .catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match(event.request, { ignoreSearch: true })) || Response.error();
      })
  );
});
