'use strict';
importScripts('./version.js');
const { cache: CACHE, previous: PREVIOUS, assets: ASSETS, legacy: LEGACY } = self.PR_RELEASE;
const scope = new URL(self.registration.scope);
const canonical = new Set(ASSETS.map((path) => new URL(path, scope).href));
const formsPath = new URL('./formulare.html', scope).pathname;
const navigationPaths = new Set([scope.pathname, new URL('./index.html', scope).pathname, formsPath]);
const legacy = new Set(LEGACY.map((path) => new URL(path, scope).href));
const deny = () =>
  new Response('PoliceReport Studio: request blocked by local-only policy.', {
    status: 403,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }
  });
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const c = await caches.open(CACHE);
      await c.addAll(
        ASSETS.map(
          (path) =>
            new Request(new URL(path, scope), {
              cache: 'reload',
              credentials: 'omit',
              referrerPolicy: 'no-referrer'
            })
        )
      );
      await self.skipWaiting();
    })()
  )
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      // Keep only the current release and the immediately preceding one (so an open
      // drafting session can still load its versioned local worker); drop every
      // older PoliceReport cache so storage does not grow with each release.
      await Promise.all(
        keys
          .filter((k) => /^policereport/i.test(k) && k !== CACHE && k !== PREVIOUS)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  )
);
self.addEventListener('fetch', (e) => {
  const request = e.request,
    url = new URL(request.url);
  // A controlled PoliceReport page can only obtain the exact static release files.
  // Reports and user input are never serialized into a request or query.
  if (request.method !== 'GET' || url.origin !== scope.origin || url.username || url.password) {
    e.respondWith(Promise.resolve(deny()));
    return;
  }
  if (request.mode === 'navigate') {
    if (!navigationPaths.has(url.pathname)) {
      e.respondWith(Promise.resolve(deny()));
      return;
    }
    // Discard query strings entirely; never forward a navigation parameter.
    e.respondWith(
      caches
        .open(CACHE)
        .then((c) => c.match(new URL(url.pathname === formsPath ? './formulare.html' : './', scope).href))
        .then((r) => r || deny())
    );
    return;
  }
  if (canonical.has(url.href)) {
    e.respondWith(
      caches
        .open(CACHE)
        .then((c) => c.match(url.href))
        .then((r) => r || deny())
    );
    return;
  }
  if (legacy.has(url.href)) {
    e.respondWith(
      caches
        .open(PREVIOUS)
        .then((c) => c.match(url.href))
        .then((r) => r || deny())
    );
    return;
  }
  e.respondWith(Promise.resolve(deny()));
});

