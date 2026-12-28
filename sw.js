const CACHE='bookswitch-web-v8';
const ASSETS=['.','index.html?v=8','styles.css?v=8','scanner.js?v=8','meta.js?v=8','scanflow.js?v=8','playback.js?v=8','offline.js?v=8','app.js?v=8','manifest.webmanifest?v=8','logo.svg?v=8','icon-192.png?v=8','icon-512.png?v=8','icon-maskable-512.png?v=8','apple-touch-icon.png?v=8','favicon.ico?v=8'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=8',{ignoreSearch:true}):undefined))));
});
