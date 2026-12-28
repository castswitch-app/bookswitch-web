const CACHE='bookswitch-web-v13';
const ASSETS=['.','index.html?v=13','styles.css?v=13','themes.js?v=13','scanner.js?v=13','meta.js?v=13','scanflow.js?v=13','playback.js?v=13','offline.js?v=13','browse.js?v=13','chapters.js?v=13','discover.js?v=13','app.js?v=13','manifest.webmanifest?v=13','logo.svg?v=13','icon-192.png?v=13','icon-512.png?v=13','icon-maskable-512.png?v=13','apple-touch-icon.png?v=13','favicon.ico?v=13'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=13',{ignoreSearch:true}):undefined))));
});
