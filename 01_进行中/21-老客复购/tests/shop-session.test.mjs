import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'
import {createAppServer} from '../server.mjs'

async function room(t) {
  const dir=mkdtempSync(join(tmpdir(),'saig-21-'))
  const pin=String(100000+randomBytes(2).readUInt16BE())
  const {server}=createAppServer({dataDir:dir,ownerPin:pin})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.closeAllConnections();server.close();rmSync(dir,{recursive:true,force:true})})
  const url='http://127.0.0.1:'+server.address().port+'/saig26/run/21/~review/api/'
  const call=async(path,body,status=200,auth={},method=body==null?'GET':'POST')=>{
    const r=await fetch(url+path,{method,body:body==null?undefined:JSON.stringify(body),
      headers:{'content-type':'application/json','idempotency-key':randomUUID(),...auth}})
    const data=await r.json()
    assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,110))
    return data
  }
  async function login(){
    const {token}=await call('owner/session',{pin})
    return {authorization:'Bearer '+token}
  }
  return {call,login,url}
}

test('锁定门店后，退出立即关闭本次实时连接，其他店主会话独立有效',{timeout:5000},async t=>{
  const {call,login,url}=await room(t)
  await call('events?role=merchant',null,401)
  const a=await login(),b=await login()
  const r=await fetch(url+'events?role=merchant',{headers:a})
  assert.equal(r.status,200)
  const stream=r.body.getReader()
  assert.match(new TextDecoder().decode((await stream.read()).value),/event: hello/)
  await call('owner/session',null,200,a,'DELETE')
  assert.equal((await stream.read()).done,true)
  await call('state',null,401,a)
  await call('state',null,200,b)
})

test('入会默认不接收提醒，跨设备与店主篡改授权均拒绝，退订即时阻止单发和整批发送',async t=>{
  const {call,login}=await room(t)
  const owner=await login()
  const guest={'x-store-role':'customer','x-member-key':randomBytes(32).toString('hex')}
  const item={nickname:'青梨',favoriteDish:'招牌鱼籽炸酱面',birthdayMonth:3,consent:false,consentChannel:'none',frequencyCap:'none'}
  const headers={...guest,'idempotency-key':'card'}
  const first=await call('members/enroll',item,201,headers)
  assert.equal((await call('members/enroll',item,201,headers)).member.id,first.member.id)
  const {id,consent}=first.member
  assert.equal(consent,false)
  const path='members/'+id
  const grant={consent:true,consentChannel:'wechat',frequencyCap:'biweekly_1'}
  const reminder={memberId:id,customMessage:'青梨，下次想吃热干面时欢迎来店，回复TD可退订。',channel:'wechat'}
  await call(path+'?role=customer',null,403,{...guest,'x-member-key':randomBytes(32).toString('hex')})
  await call(path+'/resubscribe',grant,403,owner)
  await call('reminders/send',reminder,403,owner)
  await call(path+'/resubscribe',grant,200,guest)
  assert.equal((await call(path+'?role=customer',null,200,guest)).member.consent,true)
  await call(path+'/unsubscribe',{},200,guest)
  await call('reminders/send',reminder,403,owner)
  await call('reminders/batch',{items:[reminder]},403,owner)
  await call('state',null,403,guest)
})
