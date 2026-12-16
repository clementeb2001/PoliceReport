'use strict';
importScripts('./version.js');
const { cache: CACHE, previous: PREVIOUS, assets: ASSETS, legacy: LEGACY } = self.PR_RELEASE;
const scope = new URL(self.registration.scope);
const canonical = new Set(ASSETS.map((path) => new URL(path, scope).href));
const navigationPaths = new Set([scope.pathname, new URL('./index.html', scope).pathname]);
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
        keys.filter((k) => /^policereport/i.test(k) && k !== CACHE && k !== PREVIOUS).map((k) => caches.delete(k))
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
        .then((c) => c.match(new URL('./', scope).href))
        .then((r) => r || deny())
    );
    return;
  }
  if (url.href === new URL('./local-model.js?v=' + self.PR_RELEASE.v, scope).href) {
    e.respondWith(
      caches
        .open(CACHE)
        .then((c) => c.match(url.href))
        .then((r) =>
          r
            ? new Response(r.body, {
                headers: {
                  'Content-Type': 'text/javascript',
                  'Content-Security-Policy':
                    "default-src 'none'; script-src blob: 'wasm-unsafe-eval'; worker-src blob:; connect-src blob:"
                }
              })
            : deny()
        )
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

const packFiles = [
  [
    'https://cdn.jsdelivr.net/npm/@wllama/wllama@2.3.7/esm/index.min.js',
    '29e4320f49c2d7a5b55233146d80f32a0b92443d8594fa88f06efa72f18238fa',
    'runtime'
  ],
  [
    'https://cdn.jsdelivr.net/npm/@wllama/wllama@2.3.7/esm/single-thread/wllama.wasm',
    '529c780d43cb57cb9ac7ef4c42e16463afb0b2dec4ecaae9a6df8179c435fd71',
    'wasm'
  ],
  [
    'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/9217f5db79a29953eb74d5343926648285ec7e67/qwen2.5-0.5b-instruct-q4_k_m.gguf',
    '74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db',
    'weights'
  ]
];
const modelCache = 'pr-qwen-05-q4-1';
let loading = false;
self.addEventListener('message', (e) => {
  if (e.data !== 'prepare-local-model' || !e.ports[0] || !e.source?.url || !e.source.url.startsWith(scope.href)) return;
  const port = e.ports[0];
  if (loading) {
    port.postMessage({ error: 'busy' });
    return;
  }
  loading = true;
  const abort = new AbortController();
  port.onmessage = ({ data }) => {
    if (data === 'cancel') abort.abort();
  };
  e.waitUntil(
    (async () => {
      let part = '';
      try {
        const cache = await caches.open(modelCache);
        for (const [url, sha, name] of packFiles) {
          part = name;
          const key = new URL('./_local/' + name, scope).href;
          if (await cache.match(key)) {
            if (
              name !== 'weights' ||
              (await Promise.all(Array.from({ length: 30 }, (_, i) => cache.match(key + '-' + i)))).every(Boolean)
            )
              continue;
          }
          // Only constant, public assets are fetched; no report, credentials or referrer.
          const res = await fetch(url, {
            signal: abort.signal,
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
            cache: 'no-store'
          });
          if (!res.ok) throw Error();
          const reader = res.body.getReader(),
            chunks = [];
          let size = 0,
            last = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.length;
            if (size > 492000000) throw Error();
            chunks.push(value);
            if (size - last > 1000000) {
              port.postMessage({ mb: Math.floor(size / 1000000) });
              last = size;
            }
          }
          const blob = new Blob(chunks);
          chunks.length = 0;
          const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
          const actual = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('');
          if (abort.signal.aborted || actual !== sha) throw Error();
          if (name === 'weights') {
            const size = 16 * 1024 * 1024;
            for (let i = 0; i < 30; i++)
              await cache.put(key + '-' + i, new Response(blob.slice(i * size, (i + 1) * size)));
            await cache.put(key, new Response('30'));
            continue;
          }
          await cache.put(
            key,
            new Response(blob, {
              headers: {
                'Content-Type':
                  name === 'runtime'
                    ? 'text/javascript'
                    : name === 'wasm'
                      ? 'application/wasm'
                      : 'application/octet-stream'
              }
            })
          );
        }
        port.postMessage({ done: true });
      } catch {
        port.postMessage({ error: part || 'storage' });
      } finally {
        loading = false;
        port.close();
      }
    })()
  );
});
