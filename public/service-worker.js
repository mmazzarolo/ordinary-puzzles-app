const SCOPE = self.registration.scope;
const PATH = new URL(SCOPE).pathname;
// CacheStorage is shared by all workers on this origin. Keep the existing
// /play/ names, but never let a separate export retire the live game's files.
const CACHE_PREFIX =
  PATH === "/play/" ? "ordinary-puzzles-app-" : `ordinary-puzzles:${PATH}:`;
const CACHE_VERSION = /* __CACHE_VERSION__ */ "development";
const CACHE_NAME = `${CACHE_PREFIX}${CACHE_VERSION}`;
// Workbox stored the classic index and JS under this scope-specific key.
// Its runtime cache ("public") is shared and must be left alone.
const CLASSIC_CACHE = `workbox-precache-v2-${SCOPE}`;
const MUSIC = /* __MUSIC__ */ [];
const PRECACHE_URLS = /* __PRECACHE_MANIFEST__ */ [];
const FILES = new Set(
  [...PRECACHE_URLS, ...MUSIC].map((path) => new URL(path, SCOPE).href),
);

self.addEventListener("install", (event) => {
  event.waitUntil(install());
});

async function install() {
  // Earlier 2.0 builds could leave a dormant Workbox cache behind.
  // A *waiting* 2.0 worker also has a cache, even on a classic tab.
  const keys = await caches.keys();
  const migrateClassic =
    PATH === "/play/" &&
    self.registration.active &&
    keys.includes(CLASSIC_CACHE) &&
    keys.filter((key) => key.startsWith(CACHE_PREFIX)).length <=
      (self.registration.waiting ? 1 : 0);
  const cache = await caches.open(CACHE_NAME);
  // Don't mix a stale HTTP-cached index with the new hashed JS bundle.
  await cache.addAll(
    PRECACHE_URLS.map(
      (path) => new Request(new URL(path, SCOPE), { cache: "reload" }),
    ),
  );
  // Music filenames include a content hash. Keep unchanged tracks playable
  // if the first launch after an update happens offline.
  for (const path of MUSIC) {
    try {
      const url = new URL(path, SCOPE);
      const saved = await caches.match(url);
      if (saved) await cache.put(url, saved);
    } catch {
      break; // Music is optional, even when storage is full.
    }
  }
  // A classic tab never asks a waiting worker to activate. Let the next
  // navigation use the complete new shell without reloading an open game.
  // Subsequent updates keep the normal waiting lifecycle.
  if (migrateClassic) await self.skipWaiting();
}

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                (key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME) ||
                (PATH === "/play/" &&
                  (key === "ordinary-puzzles-v1" || key === CLASSIC_CACHE)),
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(SCOPE)) return;
  if (request.mode === "navigate") {
    // Cache eviction doesn't unregister a worker. Repair a missing shell
    // from the canonical URL, never from a player's invitation query.
    event.respondWith(cacheFirst(SCOPE));
  } else if (FILES.has(request.url)) {
    event.respondWith(cacheFirst(request));
  }
});

async function cacheFirst(request) {
  let cache;
  try {
    cache = await caches.open(CACHE_NAME);
    const saved = await cache.match(request);
    if (saved) return saved;
  } catch {
    // Storage can become unavailable after installation.
  }
  const response = await fetch(request);
  if (!response.ok || !cache) return response;
  try {
    await cache.put(request, response.clone());
  } catch {
    // Cache quota or browser policy should not break a successful response.
  }
  return response;
}

self.addEventListener("message", (event) => {
  if (event.data === "save-music") {
    event.waitUntil(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        for (const path of MUSIC) {
          const url = new URL(path, SCOPE);
          if (await cache.match(url)) continue;
          try {
            await cache.add(url);
          } catch {
            break;
          }
        }
      })(),
    );
  }
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});
