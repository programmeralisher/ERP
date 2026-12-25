/*
 * Keeps the app itself on the device so it opens instantly, with or without a
 * network. The records are cached separately, by Firestore.
 * scripts/build-sw.mjs fills in VERSION and FILES after each build.
 */
const VERSION = "dev";
const FILES = [];

self.addEventListener("install", (event) => {
  // "reload" skips the HTTP cache, so a new version never stores old files.
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))),
  );
});

// A new version takes over once every open copy of the app has been closed.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Firebase's own requests (other origins, and /__/ pages) are left alone.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/__/")) return;
  const key = request.mode === "navigate" ? "/index.html" : request;
  event.respondWith(caches.match(key).then((hit) => hit ?? fetch(request)));
});
