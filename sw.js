const CACHE='bookswitch-web-v9';
const ASSETS=['.','index.html?v=9','styles.css?v=9','scanner.js?v=9','meta.js?v=9','scanflow.js?v=9','playback.js?v=9','offline.js?v=9','browse.js?v=9','chapters.js?v=9','app.js?v=9','manifest.webmanifest?v=9','logo.svg?v=9','icon-192.png?v=9','icon-512.png?v=9','icon-maskable-512.png?v=9','apple-touch-icon.png?v=9','favicon.ico?v=9'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=9',{ignoreSearch:true}):undefined))));
});
