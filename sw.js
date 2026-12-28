const CACHE='bookswitch-web-v10';
const ASSETS=['.','index.html?v=10','styles.css?v=10','themes.js?v=10','scanner.js?v=10','meta.js?v=10','scanflow.js?v=10','playback.js?v=10','offline.js?v=10','browse.js?v=10','chapters.js?v=10','app.js?v=10','manifest.webmanifest?v=10','logo.svg?v=10','icon-192.png?v=10','icon-512.png?v=10','icon-maskable-512.png?v=10','apple-touch-icon.png?v=10','favicon.ico?v=10'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=10',{ignoreSearch:true}):undefined))));
});
