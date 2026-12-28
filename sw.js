const CACHE='bookswitch-web-v14';
const ASSETS=['.','index.html?v=14','styles.css?v=14','themes.js?v=14','scanner.js?v=14','meta.js?v=14','scanflow.js?v=14','playback.js?v=14','offline.js?v=14','browse.js?v=14','chapters.js?v=14','discover.js?v=14','app.js?v=14','manifest.webmanifest?v=14','logo.svg?v=14','icon-192.png?v=14','icon-512.png?v=14','icon-maskable-512.png?v=14','apple-touch-icon.png?v=14','favicon.ico?v=14'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=14',{ignoreSearch:true}):undefined))));
});
