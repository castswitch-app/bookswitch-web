const CACHE='bookswitch-web-v18';
const ASSETS=['.','index.html?v=18','styles.css?v=18','themes.js?v=18','scanner.js?v=18','meta.js?v=18','scanflow.js?v=18','playback.js?v=18','offline.js?v=18','browse.js?v=18','chapters.js?v=18','discover.js?v=18','home.js?v=18','app.js?v=18','manifest.webmanifest?v=18','logo.svg?v=18','icon-192.png?v=18','icon-512.png?v=18','icon-maskable-512.png?v=18','apple-touch-icon.png?v=18','favicon.ico?v=18'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=18',{ignoreSearch:true}):undefined))));
});
