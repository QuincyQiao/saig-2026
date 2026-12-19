import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {handler,disk} from '../server.mjs'
import {operate,seed,revision,recordFromDiary,judgeRecord,diaryText} from '../engine.mjs'
import {card} from '../public/art.mjs'
import {markdown} from '../public/model.mjs'

const desk='desk'.repeat(8),owner='ownr'.repeat(8),peer='peer'.repeat(8)
const input={task:'rain',peer:'care',minutes:45,budget:20}
async function fixture(t) {
 const dir=mkdtempSync(join(tmpdir(),'diary-notes-'))
 let server
 const start=async()=>{
  server=createServer(handler(disk(pathToFileURL(dir+'/'))))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
 }
 const stop=async()=>{server.closeAllConnections();await new Promise(r=>server.close(r))}
 t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true})})
 await start()
 const call=async(key,path,body,code=200,opts={})=>{
  const {d,role,nonce,method}=opts
  const res=await fetch('http://127.0.0.1:'+server.address().port+'/saig26/run/16/~R42/api/'+path,{
   method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json','X-Room-Key':key,
    ...(d?{'X-Diary-Version':revision(d)}:{}),...(role?{'X-Actor-Role':role}:{}),...(nonce?{'X-Idempotency-Key':nonce}:{})},body:JSON.stringify(body)
  })
  const data=await res.text()
  assert.equal(res.status,code,path+' '+data.slice(0,100))
  return data.startsWith('<')?data:JSON.parse(data)
 }
 await call(desk,'link',{action:'open'})
 return {dir,call,restart:async()=>{await stop();await start()}}
}
test('一篇日记一个邀请范围，桌面不可代签。伙伴回报只进入待核对，重启后小禾亲自确认',async t=>{
 const {dir,call,restart}=await fixture(t)
 const nonce='request-one-00000001'
 const d=await call(desk,'diaries',input,201,{nonce})
 const path='diaries/'+d.id
 assert.equal((await call(desk,'diaries',input,200,{nonce})).id,d.id)
 await call(desk,'diaries',{...input,budget:19},409,{nonce})
 const {tickets}=await call(desk,'link',{action:'issue',seats:['peer','owner'].map(role=>({role,target:d.id}))})
 await call(peer,'link',{action:'join',ticket:tickets.peer})
 await call('n'.repeat(32),'link',{action:'join',ticket:tickets.peer},403)
 await call(owner,'link',{action:'join',ticket:tickets.owner})
 assert.equal((await call(peer,'diaries')).length,1)
 await call(peer,'diaries/sample-1/export.svg',undefined,403)
 await call(peer,'ai/judge',{diaryId:'sample-1'},403)
 await call('',path,undefined,403)
 await call(peer,path+'/decision',{yes:true},403,{d,role:'owner'})
 await call(desk,path+'/decision',{yes:true},403,{d})
 const agreed=await call(owner,path+'/decision',{yes:true},200,{d})
 await call(peer,path+'/result',{ok:true},412,{d})
 await call(owner,path+'/result',{ok:true},403,{d:agreed})
 const report=await call(peer,path+'/result',{ok:true},200,{d:agreed})
 assert.equal(report.result,undefined)
 assert.equal(report.submission.ok,true)
 await call(peer,path+'/result',{ok:true},409,{d:report})
 await call(peer,path+'/ack',{agree:true},403,{d:report})
 await call(desk,path+'/ack',{agree:true},403,{d:report})
 assert.doesNotMatch(await call(owner,path+'/export.svg'),/已送达/)
 await restart()
 assert.deepEqual((await call(owner,path)).submission,report.submission)
 const verified=await call(owner,path+'/ack',{agree:true},200,{d:report})
 assert.equal(verified.result.ok,true)
 assert.match(await call(peer,path+'/export.svg'),/已送达/)
 await call(owner,path+'/ack',{agree:true},412,{d:report})
 const trace=await call(owner,'ai/judge',{diaryId:d.id})
 assert.equal(trace.record_status,'delivered')
 assert.match(trace.sha256,/^[a-f0-9]{64}$/)
 await call(desk,'link',{action:'end'})
 await call(owner,path,undefined,403)
 assert.equal((await call(desk,'diaries',input,200,{nonce})).id,d.id)
 assert.equal((await call(desk,'diaries')).length,4)
 const contents=JSON.stringify(new SqlState(join(dir,'relay.json')).read())
 for(const val of [peer,owner,desk,tickets.peer,nonce])assert.ok(!contents.includes(val))
})
test('三种口吻的两方分享卡与正文不提前宣称成功。本人有异议的单子不计完成',()=>{
 for(const persona of ['sun','care','save'])for(const ok of [true,false])for(const agree of [true,false]){
  const store={state:{...seed(),persona},save(){}}
  const d=operate(store,'POST','diaries',input)
  const path='diaries/'+d.id
  operate(store,'POST',path+'/decision',{yes:true})
  const report=operate(store,'POST',path+'/submission',{ok})
  const check=judgeRecord(recordFromDiary(report),diaryText(report))
  assert.equal(check.record_status,'agreed')
  for(const perspective of ['owner','peer'])for(const render of [card,markdown]){
   const text=render(report,{perspective})
   assert.doesNotMatch(text,/已送达|已完成|已结算|已收货/)
   assert.match(text,/待核对|本人核对/)
   assert.match(text,/非商用/)
  }
  const result=operate(store,'POST',path+'/ack',{agree})
  assert.equal(result.result.ok,ok&&agree)
  if(!agree)assert.match(result.outcome,/有异议/)
  if(!ok||!agree)assert.doesNotMatch(card(result),/已送达/)
 }
})
test('核验台账不留分隔手机号、邮件地址，核验意见不能替本人确认',async t=>{
 const {dir,call}=await fixture(t)
 const row=await call(desk,'ai/judge',{diaryId:'sample-1',diaryText:'手机 138 0000 1212，邮箱 test@example.org'})
 assert.equal(row.decision,'FACT_DRIFT_BLOCKED')
 const saved=JSON.stringify(new SqlState(join(dir,'ai-judgements.json')).read())
 assert.doesNotMatch(saved,/138 0000 1212|test@example.org/)
 await call(desk,'ai/judge/override',{id:row.id,decision:'FAITHFUL_DELIVERED',note:'代为确认'},403)
})
