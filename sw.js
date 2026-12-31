const CACHE='bookswitch-web-v20';
const ASSETS=['.','index.html?v=20','styles.css?v=20','themes.js?v=20','scanner.js?v=20','meta.js?v=20','scanflow.js?v=20','playback.js?v=20','offline.js?v=20','browse.js?v=20','chapters.js?v=20','discover.js?v=20','home.js?v=20','app.js?v=20','manifest.webmanifest?v=20','logo.svg?v=20','icon-192.png?v=20','icon-512.png?v=20','icon-maskable-512.png?v=20','apple-touch-icon.png?v=20','favicon.ico?v=20'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=20',{ignoreSearch:true}):undefined))));
});
