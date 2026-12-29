const CACHE='bookswitch-web-v16';
const ASSETS=['.','index.html?v=16','styles.css?v=16','themes.js?v=16','scanner.js?v=16','meta.js?v=16','scanflow.js?v=16','playback.js?v=16','offline.js?v=16','browse.js?v=16','chapters.js?v=16','discover.js?v=16','home.js?v=16','app.js?v=16','manifest.webmanifest?v=16','logo.svg?v=16','icon-192.png?v=16','icon-512.png?v=16','icon-maskable-512.png?v=16','apple-touch-icon.png?v=16','favicon.ico?v=16'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=16',{ignoreSearch:true}):undefined))));
});
