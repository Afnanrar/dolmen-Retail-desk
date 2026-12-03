/*
 * Retail Desk Service Worker (PWA Installability & Offline Notice)
 *
 * SECURITY POLICY:
 * - NEVER caches /api/* responses.
 * - NEVER caches authenticated HTML pages (/ba/*, /admin/*) or customer records.
 * - ONLY caches static public shell assets (manifest, icons, offline.html).
 */

const STATIC_CACHE = 'retail-desk-static-v1';
const STATIC_ASSETS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== STATIC_CACHE)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Strictly bypass cache for APIs and all authenticated/protected routes
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/ba') ||
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/login')
  ) {
    if (request.mode === 'navigate') {
      event.respondWith(
        fetch(request).catch(() => caches.match('/offline.html'))
      );
    }
    return;
  }

  // Only serve explicitly allow-listed static assets from cache
  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request))
    );
  }
});
