import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'
import {createAppServer} from '../server.mjs'

async function room(t) {
  const dir=mkdtempSync(join(tmpdir(),'saig-19-'))
  const pin=String(100000+randomBytes(2).readUInt16BE())
  const {server}=createAppServer({dataFile:join(dir,'reviews.json'),ownerPin:pin})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.closeAllConnections();server.close();rmSync(dir,{recursive:true,force:true})})
  const url='http://127.0.0.1:'+server.address().port+'/saig26/run/19/~review/api/'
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
  await call('overview',null,401,a)
  await call('overview',null,200,b)
})

test('顾客评价并发重提只入库一次，自动草拟不泄漏，未确认或违规退款承诺无法发布',async t=>{
  const {call,login}=await room(t)
  const owner=await login(),guest={'x-store-role':'customer','idempotency-key':'intake'}
  const body={content:'等了一个小时，鱼籽面送到全坨了，连筷子也没给。',rating:1}
  const [a,b]=await Promise.all([1,2].map(()=>call('reviews?role=customer',body,201,guest)))
  assert.equal(a.review.id,b.review.id)
  assert.ok(!a.review.draft&&!a.review.draftHash&&!a.alerts)
  await call('reviews?role=customer',{...body,rating:4},409,guest)
  const path='reviews/'+a.review.id
  const {review}=await call(path,null,200,owner)
  assert.equal(review.status,'pending_owner_confirm')
  assert.ok(review.draft&&review.draftHash)
  assert.equal(review.classification.sentiment,'negative')
  await call(path+'/send',{confirmed:true,draftHash:review.draftHash},403,guest)
  await call(path+'/send',{draftHash:review.draftHash},409,owner)
  await call(path+'/draft',{draft:'马上给您全额退款。'},422,owner,'PUT')
  await call(path+'/draft',{draft:'谢谢反馈，我们会核实。',expectedHash:'stale'},409,owner,'PUT')
  await call(path+'/draft',{tone:'sincere',regenerate:true,expectedHash:'stale'},409,owner)
  assert.equal((await call(path,null,200,owner)).review.draftHash,review.draftHash)
})
