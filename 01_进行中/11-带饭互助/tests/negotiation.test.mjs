import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {createApp} from '../server.mjs'
import {parseTask,points,comments} from '../campus.mjs'
import {validate} from '../protocol.mjs'

process.env.SAIG_AI_OFFLINE='1'
const text='北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15 前到，愿付 8 积分。'
const task=parseTask(text)
async function room(t){
 const dir=mkdtempSync(join(tmpdir(),'meal-test-'))
 let n=Date.now(),url,app
 async function stop(){
  app.closeAllConnections()
  await new Promise(r=>app.close(r))
 }
 async function start(){
  app=createApp(dir,()=>n)
  app.listen(0,'127.0.0.1');await once(app,'listening')
  url='http://127.0.0.1:'+app.address().port+'/saig26/run/11/~local/api/'
 }
 await start();t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
 async function query(key,path,body,status=200){
  const r=await fetch(url+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Device-Key':key},body:body&&JSON.stringify(body)})
  const data=await r.json()
  assert.equal(r.status,status,path+' '+(data.error||''))
  return data
 }
 const get=key=>query(key,'state')
 const pair=await query('','pair',{revision:(await get('')).revision})
 const a=(await query('','join',{ticket:pair.tickets.requester})).deviceKey
 const b=(await query('','join',{ticket:pair.tickets.helper})).deviceKey
 const k=pair.deviceKey
 const {meal,pickup,destination,deadline,budget}=task
 const mandate={meal,pickup,destination,deadline,budget,id:randomUUID(),point:points[0],style:'care',cap:8,manual:false,consent:true}
 const opts={revision:pair.revision,text,handoff:'budget',mode:'self',cloud:false,plans:[],mandate}
 const conditions=async(min=1,manual=false,key=b,code=200)=>query(key,'conditions',{revision:(await get(key)).revision,conditions:{min,manual,consent:true}},code)
 const act=async(key,action,body={},code=200)=>query(key,'action',{revision:(await get(key)).revision,role:key===a?'requester':'helper',action,...body},code)
 const until=async(phase)=>{
  for(let i=0;i<40;i++){
    const s=await get(a)
    if(s.talk?.phase===phase)return s
    if(s.talk?.phase==='bargaining')n+=800
    await wait(70)
  }
  throw Error('没有进入阶段 '+phase)
 }
 return {a,b,k,get,query,act,opts,conditions,until,advance:m=>{n+=m},restart:async()=>{await stop();await start()}}
}
test('双端条件与指纹校验、幂等发单、协商中恢复、三秒到时才冻结，收餐和双盲评价由本人提交',async t=>{
 const {a,b,k,get,query,act,opts,conditions,until,advance,restart}=await room(t)
 await conditions(1,false,a,400)
 for(const patch of [{consent:false},{point:points[1]},{cap:9},{cap:0},{cap:1.5}])
   await query(a,'send',{...opts,mandate:{...opts.mandate,...patch}},400)
 const start=await query(a,'send',opts)
 assert.equal(start.stage,'matching')
 assert.equal((await query(a,'send',opts)).trace,start.trace)
 await query(a,'send',{...opts,handoff:'fixed'},400)
 const no=await get(b)
 assert.doesNotMatch(JSON.stringify(no),/桂园|北苑|正门长椅|receipt|privateKey|negotiator/)
 await act(b,'accept',{id:no.suggestion.id,units:no.suggestion.units,arrival:no.suggestion.arrival},400)
 await conditions()
 await restart()
 const offer=await until('grace')
 assert.ok([3,5].includes(offer.talk.turns.length))
 assert.ok(offer.messages.every(validate))
 assert.equal(offer.wallet.frozen,0)
 assert.equal((await get(b)).route,null)
 await act(k,'approve',{},400)
 await act(b,'approve',{role:'requester'},400)
 await restart()
 advance(2999);await wait(85)
 assert.equal((await get(b)).stage,'negotiating')
 advance(1)
 const pickup=await until('agreed')
 assert.equal(pickup.stage,'pickup')
 assert.equal(pickup.wallet.frozen,pickup.offer.units)
 assert.equal(pickup.wallet.available+pickup.wallet.frozen,100)
 assert.equal(pickup.messages.filter(m=>m.msg_type==='StatusSync'&&m.payload.status==='frozen').length,1)
 assert.equal((await get(b)).route.destination,task.destination)
 await act(a,'confirm',{step:'settle'},400)
 await act(b,'picked');await act(b,'delivered')
 await act(b,'confirm',{step:'settle'},400)
 await act(a,'confirm',{step:'settle'})
 await act(a,'confirm',{step:'settle'},400)
 await act(b,'review',{stars:2,comment:comments[1]})
 assert.deepEqual((await get(a)).reviews.helper,{pending:true})
 for(const who of [a,k])assert.equal((await query(who,'protocol-log.json')).messages.some(m=>m.msg_type==='MutualReview'),false)
 await act(a,'review',{stars:4,comment:comments[0]})
 assert.equal((await get(b)).reviews.requester.stars,4)
 assert.equal((await get(a)).stage,'done')
})
test('高于预算的接单门槛触发两位本人审批，不能代签、放宽或跳过',async t=>{
 const {a,b,get,query,act,opts,conditions,until,advance}=await room(t)
 await conditions(50)
 await query(a,'send',opts)
 await until('approval')
 await conditions(1,false,b,400)
 await act(a,'approve');await act(a,'approve',{},400)
 await act(a,'approve',{role:'helper'},400)
 advance(30000);await wait(75)
 assert.equal((await get(b)).route,null)
 assert.equal((await act(b,'approve')).talk.by,'owners')
 assert.ok((await get(a)).wallet.frozen<=8)
})
test('暂停只能加严，接单端可在倒计时内撤销且不得事后自动重启',async t=>{
 const {a,b,get,query,act,opts,conditions,until,advance}=await room(t)
 await conditions();await query(a,'send',opts)
 await until('grace')
 await act(b,'undo')
 advance(8000);await wait(95)
 const s=await get(a)
 assert.equal(s.stage,'cancelled');assert.equal(s.wallet.available,100)
 assert.equal(s.messages.some(m=>m.msg_type==='MutualConfirm'||m.msg_type==='RouteShare'),false)
})
test('发单人只加严的开关重启后仍生效',async t=>{
 const {a,b,get,query,act,opts,conditions,until,advance,restart}=await room(t)
 await conditions();opts.mandate.manual=true;await query(a,'send',opts)
 await until('approval');await restart();advance(8000);await wait(80)
 assert.equal((await get(a)).wallet.frozen,0)
 await act(b,'approve')
 assert.equal((await get(a)).route,null)
 await act(a,'approve')
 assert.equal((await get(b)).stage,'pickup')
})

test('两台新手机只用自己的会话核对发单，不借用桌面凭证',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'meal-phones-'))
 const app=createApp(dir,undefined,undefined,{requireDevice:true})
 app.listen(0,'127.0.0.1');await once(app,'listening')
 t.after(async()=>{app.closeAllConnections();await new Promise(r=>app.close(r));rmSync(dir,{recursive:true,force:true})})
 const base='http://127.0.0.1:'+app.address().port+'/saig26/run/11/~local/api/'
 async function call(path,body,key='',expected=200){
  const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json','X-Live-Key':key},body:JSON.stringify(body)})
  const data=await r.json()
  assert.equal(r.status,expected,path+' '+(data.error||''))
  return data
 }
 const req=await call('live-session',{role:'requester'})
 const helper=await call('live-session',{role:'helper'})
 assert.ok(req.liveKey&&helper.liveKey&&req.liveKey!==helper.liveKey)
 assert.deepEqual(await call('live-preview',{text},req.liveKey),task)
 await call('live-preview',{text},helper.liveKey,400)
 await call('live-preview',{text},'',400)
 await call('live-preview',{text:text.replace('8 积分','51 积分')},req.liveKey,400)
 await call('preview',{text},req.liveKey,403)
 assert.deepEqual(await call('live-preview',{text},req.liveKey),task)
})

test('接入说明和消息格式均可从子路径下载，文档中的样例可直接验真',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'meal-guide-'))
 const app=createApp(dir,undefined,undefined,{requireDevice:true})
 app.listen(0,'127.0.0.1');await once(app,'listening')
 t.after(async()=>{app.closeAllConnections();await new Promise(r=>app.close(r));rmSync(dir,{recursive:true,force:true})})
 const url='http://127.0.0.1:'+app.address().port+'/saig26/run/11/~local/api/'
 const res=await fetch(url+'protocol.md')
 assert.equal(res.status,200)
 assert.match(res.headers.get('content-disposition'),/^attachment/)
 const text=await res.text()
 assert.equal(text,readFileSync(new URL('../A2A互助消息协议.md',import.meta.url),'utf8'))
 const msg=JSON.parse(text.split('```json')[1].split('```')[0])
 assert.equal(validate(msg),true)
 assert.deepEqual(await (await fetch(url+'schema')).json(),JSON.parse(readFileSync(new URL('../A2A.schema.json',import.meta.url),'utf8')))
})
