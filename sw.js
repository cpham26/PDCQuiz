// PDC Quiz · Versioned offline application files.
const CACHE_PREFIX = "pdcquiz-cache-";
const LEGACY_CACHE_PREFIX = "novaquiz-cache-";
// precache:start
const CACHE_NAME = CACHE_PREFIX + "v1.1.5";
const ASSETS_TO_CACHE = [
  "./",
  "./index.html",
  "./src/appearance.js?v=1.1.5",
  "./src/styles/base.css?v=1.1.5",
  "./src/styles/glass.css?v=1.1.5",
  "./src/styles/creator.css?v=1.1.5",
  "./src/styles/runner.css?v=1.1.5",
  "./src/styles/dialogs.css?v=1.1.5",
  "./src/styles/appearance.css?v=1.1.5",
  "./src/styles/workspace.css?v=1.1.5",
  "./src/styles/material.css?v=1.1.5",
  "./src/styles/office.css?v=1.1.5",
  "./src/locale.js?v=1.1.5",
  "./src/core.js?v=1.1.5",
  "./src/sync-schema.js?v=1.1.5",
  "./src/catalog.js?v=1.1.5",
  "./src/access.js?v=1.1.5",
  "./src/cloud.js?v=1.1.5",
  "./src/storage.js?v=1.1.5",
  "./src/parser.js?v=1.1.5",
  "./src/creator.js?v=1.1.5",
  "./src/ai.js?v=1.1.5",
  "./src/import.js?v=1.1.5",
  "./src/runner.js?v=1.1.5",
  "./src/recovery.js?v=1.1.5",
  "./src/results.js?v=1.1.5",
  "./src/export.js?v=1.1.5",
  "./src/platform.js?v=1.1.5",
  "./src/optics.js?v=1.1.5",
  "./src/motion.js?v=1.1.5",
  "./src/app.js?v=1.1.5",
  "./src/review.js?v=1.1.5",
  "./src/generator.js?v=1.1.5",
  "./src/interactions.js?v=1.1.5",
  "./src/share.js?v=1.1.5",
  "./src/guide.js?v=1.1.5",
  "./src/chat-files.js?v=1.1.5",
  "./src/chat-history.js?v=1.1.5",
  "./src/chat-intents.js?v=1.1.5",
  "./src/chat-language.js?v=1.1.5",
  "./src/chat-actions.js?v=1.1.5",
  "./src/chat-controls.js?v=1.1.5",
  "./src/chat.js?v=1.1.5",
  "./src/office.js?v=1.1.5",
  "./manifest.json",
  "./privacy.html",
  "./assets/branding/PDC%20Quiz.svg",
  "./assets/branding/PDC%20Quiz%20Mono.svg",
  "./assets/branding/PDC%20Quiz%20192.png",
  "./assets/branding/PDC%20Quiz%20512.png",
  "./assets/branding/PDC%20Quiz%20Touch.png",
  "./assets/branding/PDC%20Quiz%20Maskable.png",
  "./assets/study-landscape.svg",
  "./assets/empty-library.svg",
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

// Keep the installed shell coherent. Navigation discovers new versions online.
// Query strings, including shared links, must never create new cache entries.
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin ||
      !LOCAL_PATHS.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (request.mode === "navigate") {
      try {
        const response = await fetch(request);
        if (response.status < 500) return response;
      } catch {
        // The installed page also handles offline links with a query.
      }
      return await cache.match(request, { ignoreSearch: true }) || Response.error();
    }
    const local = await cache.match(request);
    if (local) return local;
    // During activation a document may still request the previous version's assets.
    // Only the installed application paths above are eligible for offline fallback.
    try {
      const response = await fetch(request);
      if (response.ok || !url.searchParams.has("v")) return response;
      return await cache.match(request, { ignoreSearch: true }) || response;
    } catch {
      return await cache.match(request, { ignoreSearch: true }) || Response.error();
    }
  })());
});
