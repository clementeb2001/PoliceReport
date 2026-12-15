const CACHE='policereport-v3-offline-6';
const ASSETS=['./','./index.html','./style.css?v=6','./app.js?v=6','./features.js?v=6','./proof-ui.js?v=6','./proof-worker.js?v=6','./manifest.webmanifest','./icon.svg','./lt_wasm.js','./lt_wasm_bg.wasm','./de.pack.gz','./fr.pack.gz'];
const LANGUAGE_FILES=new Set(['lt_wasm.js','lt_wasm_bg.wasm','de.pack.gz','fr.pack.gz']);
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('policereport-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
 if(LANGUAGE_FILES.has(url.pathname.split('/').pop())){e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request,{cache:'no-cache'})));return;}
 e.respondWith(fetch(e.request,{cache:'no-cache'}).then(async r=>{if(r.ok){const c=await caches.open(CACHE);await c.put(e.request,r.clone())}return r}).catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==='navigate'?caches.match('./'):Response.error()))));});
