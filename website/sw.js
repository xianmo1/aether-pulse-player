// Aether Pulse Website 2.0 (v1.8.7) — Lightweight Offline PWA Service Worker
// Caches core shaders, WebAudio synth & icons for instant offline local-MP3 playback.

const CACHE_NAME = 'aether-pulse-web-v2.5.0';
const CORE_SHELL = [
  './',
  './index.html',
  './share.html',
  './styles.css',
  './main.js',
  './webgl-stage.js',
  './mobile-stage-utils.js',
  './share-deeplink.js',
  './audio-synth.js',
  './local-audio-helper.js',
  './widgets.js',
  './manifest.webmanifest',
  './assets/app-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for version.json & HTML so release links stay fresh
  if (url.pathname.endsWith('version.json') || req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Stale-while-revalidate for JS/CSS/media assets
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetched = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || fetched;
    })
  );
});
