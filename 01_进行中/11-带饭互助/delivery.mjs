// 仅在站点独立配置时启用。交付给发送端的是已加密的 Web Push 帧和本次签名。
// 不下发签名私钥、设备会话或原始订单，不接受客户端指定的目标域名或自定义请求。
import {existsSync,readFileSync} from 'node:fs'
import {randomUUID,timingSafeEqual} from 'node:crypto'
import {check} from './campus.mjs'
const hosts=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com'])
export function delivery(file){
 if(!file||!existsSync(file))return null
 const secret=readFileSync(file,'utf8').trim()
 check(/^[a-f0-9]{64}$/.test(secret))
 const waiting=new Map()
 let wake,last=0
 async function transport(url,options){
  if(!hosts.has(url.hostname)||Date.now()-last>30000)return fetch(url,options)
  const id=randomUUID()
  return new Promise(resolve=>{
   const envelope={id,endpoint:url.href,authorization:options.headers.Authorization,body:options.body.toString('base64')}
   function finish(status){
    if(!waiting.delete(id))return
    options.signal.removeEventListener('abort',timeout)
    resolve({status,ok:status>=200&&status<300})
   }
   const timeout=()=>finish(0)
   waiting.set(id,{envelope,finish,sent:false})
   options.signal.addEventListener('abort',timeout,{once:true})
   wake?.()
  })
 }
 function poll(key,report,res,send){
  check(typeof key==='string'&&/^[a-f0-9]{64}$/.test(key)&&timingSafeEqual(Buffer.from(key),Buffer.from(secret)))
  if(report.id){
   check(typeof report.id==='string'&&Number.isInteger(report.status)&&report.status>=0&&report.status<600)
   waiting.get(report.id)?.finish(report.status)
  }
  last=Date.now()
  wake?.(true)
  function close(){
   clearTimeout(timer)
   if(wake===respond)wake=null
  }
  function respond(empty=false){
   const item=empty?null:[...waiting.values()].find(x=>!x.sent)
   if(!empty&&!item)return
   close()
   if(res.destroyed)return
   if(item)item.sent=true
   send(200,item?.envelope||{})
  }
  const timer=setTimeout(()=>respond(true),18000)
  res.once('close',close)
  wake=respond
  respond()
 }
 return {transport,poll}
}
