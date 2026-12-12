"use strict";
const prefix =
  "cue-card-studio:" + new URL(self.registration.scope).pathname + ":";
const cacheName = prefix + "1.0.2";
const core = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./deck.js",
  "./switch.js",
  "./portable.js",
  "./manifest.webmanifest",
  "./assets/arrival.webp",
  "./assets/desk.webp",
  "./assets/book.webp",
  "./assets/quiet.webp",
  "./assets/atkinson-latin.woff2",
  "./assets/bricolage-latin.woff2",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
];
const urls = new Set(
  core.map((path) => new URL(path, self.registration.scope).href),
);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          core.map(
            (path) =>
              new Request(new URL(path, self.registration.scope), {
                cache: "reload",
                credentials: "same-origin",
              }),
          ),
        ),
      )
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith(prefix) && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  url.search = "";
  url.hash = "";
  if (!urls.has(url.href)) return;
  event.respondWith(
    caches
      .open(cacheName)
      .then(
        async (cache) => (await cache.match(url.href)) || fetch(event.request),
      ),
  );
});
