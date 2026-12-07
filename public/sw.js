/* Offline support.
   - Page loads (navigations): network first, cached copy when offline, so a
     new release (and its new city data) reaches users on the next visit.
   - Content-hashed build assets (/assets/*) and fonts: cache first — their
     URLs change whenever their content does.
   - Anything else: network, falling back to cache. */
// deploy.sh stamps each release here, so every deploy is a new worker (and a fresh cache)
const CACHE = 'metro2-__BUILD__';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icon.svg'])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    // A release replacing an older one: reload every open window into it (the address keeps the
    // city and route, so nothing is lost). A first install has nothing to refresh.
    if (old.length) {
      const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      await Promise.all(wins.map((c) => c.navigate(c.url).catch(() => {})));
    }
  })());
});

const put = (req, res) => {
  if (res.ok && (new URL(req.url).origin === location.origin || req.url.includes('fonts.g'))) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // builder planning data: large files fetched in byte ranges; leave them to the network and HTTP cache
  if (url.pathname.startsWith('/builder/data/') || req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req).then((hit) => hit || caches.match('/'))));
    return;
  }
  if (url.pathname.startsWith('/assets/') || url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }
  e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)));
});
