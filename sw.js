const CACHE='bookswitch-web-v15';
const ASSETS=['.','index.html?v=15','styles.css?v=15','themes.js?v=15','scanner.js?v=15','meta.js?v=15','scanflow.js?v=15','playback.js?v=15','offline.js?v=15','browse.js?v=15','chapters.js?v=15','discover.js?v=15','home.js?v=15','app.js?v=15','manifest.webmanifest?v=15','logo.svg?v=15','icon-192.png?v=15','icon-512.png?v=15','icon-maskable-512.png?v=15','apple-touch-icon.png?v=15','favicon.ico?v=15'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=15',{ignoreSearch:true}):undefined))));
});
