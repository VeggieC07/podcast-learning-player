const prefix='podcast-learning-shell-',version=prefix+'5'
const files=['./','index.html','style.css','app.js','player.js','storage.js','importer.js','vendor/jszip.min.js','dictionary.js','vendor/ecdict.zip','manifest.json','icons/180.png','icons/192.png','icons/512.png']
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(version)
 await c.addAll(files.map(f=>new Request(f,{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==version)await caches.delete(k)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 e.respondWith((async()=>{
  const c=await caches.open(version)
  return await c.match(e.request,{ignoreSearch:true})||fetch(e.request)
 })())
})
