/* Hogarli service worker: offline fallback only.
 * Pages and data always come from the network (listings, prices and the cabinet must be fresh);
 * when a page navigation fails with no connection, we show /offline.html instead of the browser's error.
 * Bump VERSION when offline.html or the icon changes. */
const VERSION = 'v1';
const CACHE = `hogarli-offline-${VERSION}`;
const OFFLINE = '/offline.html';
const ASSETS = [OFFLINE, '/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('hogarli-') && k !== CACHE).map((k) => caches.delete(k)));
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  event.respondWith((async () => {
    try {
      const preload = await event.preloadResponse;
      return preload || await fetch(req);
    } catch {
      const cache = await caches.open(CACHE);
      return (await cache.match(OFFLINE)) || Response.error();
    }
  })());
});
