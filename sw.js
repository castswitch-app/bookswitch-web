const CACHE='bookswitch-web-v7';
const ASSETS=['.','index.html?v=7','styles.css?v=7','scanner.js?v=7','meta.js?v=7','scanflow.js?v=7','app.js?v=7','manifest.webmanifest?v=7','logo.svg?v=7','icon-192.png?v=7','icon-512.png?v=7','icon-maskable-512.png?v=7','apple-touch-icon.png?v=7','favicon.ico?v=7'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
