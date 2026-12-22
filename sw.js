// SkiCrew: hält die App-Hülle offline bereit, holt aber immer zuerst die neueste Version.
const C='skicrew-v20';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(e.request,c))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})));
});
// SOS-Nachricht, auch wenn die App zu ist
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}
  const ok=d.kind==='ok';
  e.waitUntil(self.registration.showNotification(d.title||'🚨 SOS in deiner Gruppe',{body:d.body||'Öffne SkiCrew für den Standort.',tag:d.tag||'sos',renotify:true,requireInteraction:!ok,vibrate:ok?[150]:[600,200,600,200,600,200,1000],icon:'icon-192.png'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{const c=cs.find(x=>x.url.startsWith(self.registration.scope));return c?c.focus():self.clients.openWindow('./')}))});
