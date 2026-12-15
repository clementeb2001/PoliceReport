'use strict';
const CACHE='policereport-studio-3.1-v7';
const PREVIOUS='policereport-v3-offline-6';
const ASSETS=['./','./index.html','./style.css?v=7','./app.js?v=7','./features.js?v=7','./proof-ui.js?v=7','./proof-worker.js?v=7','./manifest.webmanifest','./icon.svg?v=7','./lt_wasm.js','./lt_wasm_bg.wasm','./de.pack.gz','./fr.pack.gz'];
const scope=new URL(self.registration.scope);
const canonical=new Set(ASSETS.map(path=>new URL(path,scope).href));
const navigationPaths=new Set([scope.pathname,new URL('./index.html',scope).pathname]);
const legacy=new Set(['./style.css?v=6','./app.js?v=6','./features.js?v=6','./proof-ui.js?v=6','./proof-worker.js?v=6','./icon.svg'].map(path=>new URL(path,scope).href));
const deny=()=>new Response('PoliceReport Studio: request blocked by local-only policy.',{status:403,headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'}});
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 await c.addAll(ASSETS.map(path=>new Request(new URL(path,scope),{cache:'reload',credentials:'omit',referrerPolicy:'no-referrer'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 const keys=await caches.keys();
 // Retain only the immediately preceding release so an open drafting session
 // can still load its versioned local worker after an update.
 await Promise.all(keys.filter(k=>/^policereport-v1-reconstructed-[1-5]$/.test(k)).map(k=>caches.delete(k)));
 if(keys.includes(PREVIOUS)){const old=await caches.open(PREVIOUS);await Promise.all((await old.keys()).filter(request=>!legacy.has(request.url)).map(request=>old.delete(request)))}
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const request=e.request,url=new URL(request.url);
 // A controlled PoliceReport page can only obtain the exact static release files.
 // Reports and user input are never serialized into a request or query.
 if(request.method!=='GET'||url.origin!==scope.origin||url.username||url.password){e.respondWith(Promise.resolve(deny()));return;}
 if(request.mode==='navigate'){
  if(!navigationPaths.has(url.pathname)){e.respondWith(Promise.resolve(deny()));return;}
  // Discard query strings entirely; never forward a navigation parameter.
  e.respondWith(caches.open(CACHE).then(c=>c.match(new URL('./',scope).href)).then(r=>r||deny()));return;
 }
 if(canonical.has(url.href)){
  e.respondWith(caches.open(CACHE).then(c=>c.match(url.href)).then(r=>r||deny()));return;
 }
 if(legacy.has(url.href)){
  e.respondWith(caches.open(PREVIOUS).then(c=>c.match(url.href)).then(r=>r||deny()));return;
 }
 e.respondWith(Promise.resolve(deny()));
});
