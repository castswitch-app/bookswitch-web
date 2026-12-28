const CACHE='bookswitch-web-v12';
const ASSETS=['.','index.html?v=12','styles.css?v=12','themes.js?v=12','scanner.js?v=12','meta.js?v=12','scanflow.js?v=12','playback.js?v=12','offline.js?v=12','browse.js?v=12','chapters.js?v=12','app.js?v=12','manifest.webmanifest?v=12','logo.svg?v=12','icon-192.png?v=12','icon-512.png?v=12','icon-maskable-512.png?v=12','apple-touch-icon.png?v=12','favicon.ico?v=12'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=12',{ignoreSearch:true}):undefined))));
});
