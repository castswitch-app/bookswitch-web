const CACHE='bookswitch-web-v3';
const ASSETS=['.','index.html','styles.css','scanner.js','meta.js','scanflow.js','app.js','manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(u.origin!==location.origin)return; // never cache Premiumize streams/keys
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
