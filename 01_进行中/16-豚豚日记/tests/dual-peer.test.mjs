import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {Duplex} from 'node:stream'
import {handler} from '../server.mjs'
import {seed,negotiate,decide,report,recordFromDiary,judgeRecord} from '../engine.mjs'
import {peerDiaryView,friends,people,notice,credit,declaration,markdown,exportJSON} from '../public/model.mjs'
import {card,label} from '../public/art.mjs'

const memory=()=>({state:seed(),save(){}})
function client(store=memory()){
 const server=createServer(handler(store))
 return (url,method='GET',value,extraHeaders='')=>new Promise((resolve,reject)=>{
  const raw=value===undefined?'':JSON.stringify(value),chunks=[]
  const socket=new Duplex({read(){},write(c,enc,done){chunks.push(c);done()}})
  socket.once('error',reject)
  socket.once('finish',()=>{
   const response=Buffer.concat(chunks).toString()
   const [head,...rest]=response.split('\r\n\r\n'),body=rest.join('\r\n\r\n')
   try{resolve({head,code:Number(head.split(' ')[1]),data:head.includes('application/json')?JSON.parse(body):body})}
   catch(error){reject(error)}
  })
  server.emit('connection',socket)
  socket.push(method+' '+url+' HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\n'+extraHeaders+
   'Content-Type: application/json\r\nContent-Length: '+Buffer.byteLength(raw)+'\r\n\r\n'+raw)
 })
}

test('peerDiaryView 与伙伴视角分享卡忠于同源事实、通过 AI 核验且保留强制非商用声明',()=>{
 const start=Date.parse('2026-12-18T11:18:00+08:00')
 for(const peer of ['sun','care','save']){
  const persona=peer==='sun'?'care':'sun'
  const base=negotiate('p-'+peer,persona,{task:'meal',peer,minutes:45,budget:18},start)
  for(const state of ['pending','agreed','declined','delivered','failed']){
   let d=structuredClone(base)
   if(state!=='pending')d=decide(d,{yes:state!=='declined'},start+120000)
   if(state==='delivered'||state==='failed')d=report(d,{ok:state==='delivered'},start+240000)
   const pv=peerDiaryView(d)
   assert.equal(pv.perspective,'peer')
   assert.equal(pv.actor,friends[peer])
   assert.equal(pv.actorPersona,peer)
   assert.equal(pv.entries.length,d.decision?(d.result?6:5):4)
   assert.ok(pv.entries[0].story.includes(friends[peer]))
   assert.ok(pv.signature.includes(friends[peer]))
   const peerText=[...pv.entries.map(r=>r.story),pv.outcome,pv.signature].join('\n')
   const verdict=judgeRecord(recordFromDiary(d),peerText)
   assert.equal(verdict.decision,state==='delivered'?'FAITHFUL_DELIVERED':'UNFINISHED_RISK')
   assert.ok(verdict.risk_flags.every(f=>f==='task_unfinished'),verdict.risk_flags.join())
   const svg=card(d,{perspective:'peer'})
   assert.ok(svg.includes(notice))
   assert.ok(svg.includes(credit))
   assert.ok(svg.includes(declaration))
   assert.ok(svg.includes(label))
   assert.ok(svg.includes(people[peer]))
   assert.ok(markdown(d,{perspective:'peer'}).includes(friends[peer]+' × '))
   assert.equal(JSON.parse(exportJSON(d,{perspective:'peer'})).perspective,'peer')
  }
 }
})

test('角色隔离：X-Actor-Role: peer 禁止代拍板/改性格/重置，允许提交 /result，且 /export 仍禁 query',async()=>{
 const req=client()
 const created=await req('/api/diaries','POST',{task:'car',peer:'care',minutes:45,budget:20},'X-Actor-Role: owner\r\n')
 assert.equal(created.code,201)
 const id=created.data.id
 // peer 不可代拍板、不可改性格、不可发新单、不可重置
 assert.equal((await req('/api/diaries/'+id+'/decision','POST',{yes:true},'X-Actor-Role: peer\r\n')).code,403)
 assert.equal((await req('/api/profile','PUT',{persona:'save'},'X-Actor-Role: peer\r\n')).code,403)
 assert.equal((await req('/api/diaries','POST',{task:'meal',peer:'care',minutes:30,budget:15},'X-Actor-Role: peer\r\n')).code,403)
 assert.equal((await req('/api/reset','POST',{},'X-Actor-Role: peer\r\n')).code,403)
 // owner 拍板后，peer 可在自己手机提交 /result
 assert.equal((await req('/api/diaries/'+id+'/decision','POST',{yes:true},'X-Actor-Role: owner\r\n')).code,200)
 const reported=await req('/api/diaries/'+id+'/result','POST',{ok:true},'X-Actor-Role: peer\r\n')
 assert.equal(reported.code,200)
 assert.equal(reported.data.result.ok,true)
 // /export 与 .svg 禁止任何 query 参数红线不退化
 assert.equal((await req('/api/diaries/'+id+'/export.svg?perspective=peer')).code,403)
 assert.equal((await req('/api/diaries/'+id+'/export?role=peer')).code,403)
})

test('GET /api/events SSE 实时广播拍板与回报，且静态新增资源无外部链接',async t=>{
 const req=client()
 for(const asset of ['/qr.js','/dual-shell.css']){
  const r=await req(asset)
  assert.equal(r.code,200)
  assert.doesNotMatch(String(r.data),/https?:\/\/(?!www\.w3\.org)|@import/)
 }
 const server=createServer(handler(memory()))
 try{
  await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)})
 }catch(e){t.skip('当前环境禁止监听端口：'+e.code);return}
 t.after(()=>{ac.abort();server.closeAllConnections?.();server.close()})
 const {port}=server.address()
 const ac=new AbortController()
 const sseRes=await fetch(`http://127.0.0.1:${port}/api/events?role=peer`,{signal:ac.signal})
 assert.equal(sseRes.status,200)
 assert.match(sseRes.headers.get('content-type')||'',/text\/event-stream/)
 const reader=sseRes.body.getReader(),dec=new TextDecoder()
 let buf=''
 while(!buf.includes('event: hello')){
  const {value,done}=await reader.read()
  if(done)break
  buf+=dec.decode(value,{stream:true})
 }
 assert.ok(buf.includes('event: hello'))
 // 发单人新建并拍板，伙伴端 SSE 收到 created + decision；伙伴回报后双方收到 result
 const createRes=await fetch(`http://127.0.0.1:${port}/api/diaries`,{
  method:'POST',
  headers:{'Content-Type':'application/json','X-Actor-Role':'owner'},
  body:JSON.stringify({task:'meal',peer:'care',minutes:45,budget:18})
 })
 assert.equal(createRes.status,201)
 const created=await createRes.json()
 const decRes=await fetch(`http://127.0.0.1:${port}/api/diaries/${created.id}/decision`,{
  method:'POST',
  headers:{'Content-Type':'application/json','X-Actor-Role':'owner'},
  body:JSON.stringify({yes:true})
 })
 assert.equal(decRes.status,200)
 const repRes=await fetch(`http://127.0.0.1:${port}/api/diaries/${created.id}/result`,{
  method:'POST',
  headers:{'Content-Type':'application/json','X-Actor-Role':'peer'},
  body:JSON.stringify({ok:true})
 })
 assert.equal(repRes.status,200)
 while(!buf.includes('"kind":"result"')){
  const {value,done}=await reader.read()
  if(done)break
  buf+=dec.decode(value,{stream:true})
 }
 assert.ok(buf.includes('"kind":"created"'))
 assert.ok(buf.includes('"kind":"decision"'))
 assert.ok(buf.includes('"kind":"result"'))
})
