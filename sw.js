const CACHE='bookswitch-web-v11';
const ASSETS=['.','index.html?v=11','styles.css?v=11','themes.js?v=11','scanner.js?v=11','meta.js?v=11','scanflow.js?v=11','playback.js?v=11','offline.js?v=11','browse.js?v=11','chapters.js?v=11','app.js?v=11','manifest.webmanifest?v=11','logo.svg?v=11','icon-192.png?v=11','icon-512.png?v=11','icon-maskable-512.png?v=11','apple-touch-icon.png?v=11','favicon.ico?v=11'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=11',{ignoreSearch:true}):undefined))));
});
