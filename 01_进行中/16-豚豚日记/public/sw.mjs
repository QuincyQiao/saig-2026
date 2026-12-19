// Only cache this room's static shell. Never cache requests for diary data.
const root=self.registration.scope
const cacheName='tuntun-v3:'+root
const urls=['','index.html','app.mjs','style.css','dual-shell.css','qr.js','model.mjs','public/model.mjs','engine.mjs','png.mjs','art.mjs'].map(file=>root+file)
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(urls)))
})
self.addEventListener('fetch',event=>{
 const req=event.request,url=req.url.split('?')[0]
 if(req.method!=='GET'||!urls.includes(url))return
 event.respondWith(fetch(req).catch(async()=>{
  const response=await (await caches.open(cacheName)).match(url)
  return response||Response.error()
 }))
})
