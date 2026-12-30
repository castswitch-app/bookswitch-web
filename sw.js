const CACHE='bookswitch-web-v19';
const ASSETS=['.','index.html?v=19','styles.css?v=19','themes.js?v=19','scanner.js?v=19','meta.js?v=19','scanflow.js?v=19','playback.js?v=19','offline.js?v=19','browse.js?v=19','chapters.js?v=19','discover.js?v=19','home.js?v=19','app.js?v=19','manifest.webmanifest?v=19','logo.svg?v=19','icon-192.png?v=19','icon-512.png?v=19','icon-maskable-512.png?v=19','apple-touch-icon.png?v=19','favicon.ico?v=19'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=19',{ignoreSearch:true}):undefined))));
});
