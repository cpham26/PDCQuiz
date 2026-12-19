// PDCQuiz - Network first, with a fallback for local application files.
const CACHE_PREFIX = "pdcquiz-cache-";
const LEGACY_CACHE_PREFIX = "novaquiz-cache-";
// precache:start
const CACHE_NAME = CACHE_PREFIX + "v4.5.0";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./src/appearance.js?v=4.5.0",
  "./src/styles/base.css?v=4.5.0",
  "./src/styles/glass.css?v=4.5.0",
  "./src/styles/creator.css?v=4.5.0",
  "./src/styles/runner.css?v=4.5.0",
  "./src/styles/dialogs.css?v=4.5.0",
  "./src/styles/appearance.css?v=4.5.0",
  "./src/styles/workspace.css?v=4.5.0",
  "./src/core.js?v=4.5.0",
  "./src/parser.js?v=4.5.0",
  "./src/creator.js?v=4.5.0",
  "./src/ai.js?v=4.5.0",
  "./src/import.js?v=4.5.0",
  "./src/runner.js?v=4.5.0",
  "./src/results.js?v=4.5.0",
  "./src/export.js?v=4.5.0",
  "./src/platform.js?v=4.5.0",
  "./src/motion.js?v=4.5.0",
  "./src/app.js?v=4.5.0",
  "./src/review.js?v=4.5.0",
  "./src/generator.js?v=4.5.0",
  "./src/interactions.js?v=4.5.0",
  "./src/share.js?v=4.5.0",
  "./manifest.json",
  "./assets/mark.svg",
  "./assets/mark-mono.svg",
  "./assets/quiz-art.svg",
  "./assets/library.svg",
  "./vendor/jszip.min.js",
  "./vendor/pdf.min.js",
  "./vendor/pdf.worker.min.js"
];
// precache:end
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
