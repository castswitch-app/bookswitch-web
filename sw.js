const CACHE='bookswitch-web-v17';
const ASSETS=['.','index.html?v=17','styles.css?v=17','themes.js?v=17','scanner.js?v=17','meta.js?v=17','scanflow.js?v=17','playback.js?v=17','offline.js?v=17','browse.js?v=17','chapters.js?v=17','discover.js?v=17','home.js?v=17','app.js?v=17','manifest.webmanifest?v=17','logo.svg?v=17','icon-192.png?v=17','icon-512.png?v=17','icon-maskable-512.png?v=17','apple-touch-icon.png?v=17','favicon.ico?v=17'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).catch(()=>{}));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  // Network-first: never serve mixed old/new app assets. Cache is offline fallback only.
  e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(x=>x.put(e.request,c)).catch(()=>{});return r;})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||(e.request.mode==='navigate'?caches.match('index.html?v=17',{ignoreSearch:true}):undefined))));
});
