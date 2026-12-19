self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=='GET'||r.mode!=='navigate'||r.destination!=='document'||u.origin!==self.location.origin||
    /[?&]embed=1(?:&|$)/.test(u.search)||
    !/^\/saig26\/(?:$|T0[1-6]\/?$|(?:0[1-9]|1[0-9]|2\d|3[0-4])\/?$|run\/(?:0[1-9]|1[0-9]|2\d|3[0-4])\/|suite\/T0[1-5]\/)/.test(u.pathname))return;
 e.respondWith((async()=>{
  try{
   const a=await fetch(r,{signal:AbortSignal.timeout(15000)});
   if(![502,503,504].includes(a.status))return a;
  }catch{}
  u.hostname='saig26.example.invalid';
  return Response.redirect(u.href,302);
 })());
});
