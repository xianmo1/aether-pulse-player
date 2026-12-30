// Aether Pulse Website 2.0 — Lightweight Offline PWA Service Worker
// Caches core shaders, WebAudio synth & icons for instant offline local-MP3 playback.

const CACHE_NAME = 'aether-pulse-web-v2.9.49-r35';
const CORE_SHELL = [
  './',
  './index.html',
  './share.html',
  './styles.css?v=2.9.49',
  './ui-revolution.css?v=2.9.49',
  './main.js?v=2.9.49',
  './resilience.js?v=2.9.49',
  './ui-revolution.js?v=2.9.49',
  './webgl-stage.js?v=2.9.49',
  './mobile-stage-utils.js?v=2.9.49',
  './share-deeplink.js',
  './share-deeplink.js?v=2.9.49',
  './audio-synth.js?v=2.9.49',
  './local-audio-helper.js?v=2.9.49',
  './widgets.js?v=2.9.49',
  './manifest.webmanifest',
  './assets/app-icon.png',
  './assets/og-card.png',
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

  // Network-first for version.json & HTML navigations; never poison cache with HTTP 4xx/5xx error pages,
  // and match cached assets ignoring cache-bust query strings (?v= / ?t=) when offline.
  if (url.pathname.endsWith('version.json') || req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches
            .match(req, { ignoreSearch: true })
            .then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined))
        )
    );
    return;
  }

  // Stale-while-revalidate for JS/CSS/media assets with ignoreSearch offline fallback (?v=2.9.x)
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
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
