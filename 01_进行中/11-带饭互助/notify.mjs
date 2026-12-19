// 订阅和签名密钥只保存在服务端。加密消息只含提醒类型和一次性回执号。
import {createPrivateKey,generateKeyPairSync,sign,createECDH,hkdfSync,randomBytes,createCipheriv,ECDH} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {check,fields} from './campus.mjs'

export function endpointOf(value){
 check(typeof value==='string'&&value.length<2048,'通知订阅无效')
 let u
 try{u=new URL(value)}catch{check(false,'通知订阅无效')}
 check(u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1&&
  (['fcm.googleapis.com','updates.push.services.mozilla.com'].includes(u.hostname)||
   /^[a-z0-9-]+\.push\.apple\.com$/.test(u.hostname)||/^[a-z0-9-]+\.notify\.windows\.com$/.test(u.hostname)),
   '当前浏览器的通知服务暂不支持')
 return u.href
}
export function subscription(value){
 fields(value,['endpoint','auth','p256dh'])
 const endpoint=endpointOf(value.endpoint)
 const {auth,p256dh}=value
 check(typeof auth==='string'&&/^[\w-]{22}$/.test(auth)&&typeof p256dh==='string'&&/^[\w-]{87}$/.test(p256dh),'请重新订阅通知')
 try{ECDH.convertKey(Buffer.from(p256dh,'base64url'),'prime256v1')}catch{check(false,'请重新订阅通知')}
 return {endpoint,auth,p256dh}
}
// RFC 8291 + RFC 8188 单条 aes128gcm 记录。每次发送使用新密钥和随机盐。
export function encrypt(sub,content){
 const ua=Buffer.from(sub.p256dh,'base64url'),auth=Buffer.from(sub.auth,'base64url')
 const dh=createECDH('prime256v1'),pub=dh.generateKeys(),salt=randomBytes(16)
 const info=Buffer.concat([Buffer.from('WebPush: info\0'),ua,pub])
 const ikm=hkdfSync('sha256',dh.computeSecret(ua),auth,info,32)
 const derive=(type,n)=>hkdfSync('sha256',ikm,salt,'Content-Encoding: '+type+'\0',n)
 const cipher=createCipheriv('aes-128-gcm',derive('aes128gcm',16),derive('nonce',12))
 const data=Buffer.from(JSON.stringify(content)+'\x02')
 return Buffer.concat([salt,Buffer.from([0,0,16,0,65]),pub,cipher.update(data),cipher.final(),cipher.getAuthTag()])
}
const encode=v=>Buffer.from(JSON.stringify(v)).toString('base64url')
export function notifier(file,transport=fetch){
 let keys
 function setup(){
  if(keys)return keys
  let jwk
  if(existsSync(file))jwk=JSON.parse(readFileSync(file,'utf8'))
  else{
   jwk=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'})
   writeFileSync(file,JSON.stringify(jwk),{flag:'wx',mode:0o600})
  }
  const raw=Buffer.concat([Buffer.from([4]),Buffer.from(jwk.x,'base64url'),Buffer.from(jwk.y,'base64url')])
  keys={publicKey:raw.toString('base64url'),privateKey:createPrivateKey({key:jwk,format:'jwk'})}
  return keys
 }
 async function push(sub,payload){
  const url=new URL(endpointOf(sub.endpoint))
  const {publicKey,privateKey}=setup()
  const claims={aud:url.origin,exp:Math.floor(Date.now()/1000)+3600,sub:'https://example.invalid/saig26/'}
  const token=encode({typ:'JWT',alg:'ES256'})+'.'+encode(claims)
  const sig=sign('sha256',Buffer.from(token),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url')
  const headers={Authorization:'vapid t='+token+'.'+sig+', k='+publicKey,TTL:'55',Urgency:'high',
    'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream'}
  const r=await transport(url,{method:'POST',headers,body:encrypt(sub,payload),redirect:'error',signal:AbortSignal.timeout(8000)})
  await r.body?.cancel()
  return r.ok?'accepted':[404,410].includes(r.status)?'expired':'failed'
 }
 return {publicKey:()=>setup().publicKey,push}
}
