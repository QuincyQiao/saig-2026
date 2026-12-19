// 仅处理本应用的通知，不缓存订单，不拦截网页请求。
self.addEventListener('push',event=>{
 event.waitUntil((async()=>{
  let payload={}
  try{payload=event.data?.json()||{}}catch{}
  const test=payload.kind==='test'
  await self.registration.showNotification(test?'豚豚互助 · 提醒已送达':'豚豚互助 · 顺路带饭',{
   body:test?'轻点这里，确认可以回到接单页。':'收到一份新邀请，点开看看是否方便接单。',
   icon:new URL('./tuntun-192.png',self.location.href).href,
   tag:test?'campus-check':'campus-meal',data:{receipt:payload.receipt}
  })
  await ack(payload.receipt,'shown')
 })())
})
async function ack(receipt,event){
 if(!receipt)return
 try{await fetch(new URL('./api/live-receipt',self.location.href),{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({receipt,event}),signal:AbortSignal.timeout(6000)})}catch{}
}
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 const url=new URL(self.location.href)
 url.pathname=url.pathname.startsWith('/saig26/run/11/')?'/saig26/run/11/':url.pathname.replace(/notify[.]js$/,'')
 url.search='?mode=campus'
 event.waitUntil(Promise.all([self.clients.openWindow(url.href),ack(event.notification.data?.receipt,'opened')]))
})
