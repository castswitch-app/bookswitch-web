const CACHE='bookswitch-web-v6';
const ASSETS=['.','index.html?v=6','styles.css?v=6','scanner.js?v=6','meta.js?v=6','scanflow.js?v=6','app.js?v=6','manifest.webmanifest?v=6','logo.svg?v=6','icon-192.png?v=6','icon-512.png?v=6','icon-maskable-512.png?v=6','apple-touch-icon.png?v=6','favicon.ico?v=6'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
