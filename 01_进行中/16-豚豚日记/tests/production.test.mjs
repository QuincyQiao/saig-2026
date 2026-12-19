import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {Duplex} from 'node:stream'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {disk,handler} from '../server.mjs'
import {seed,negotiate,decide,report,operate} from '../engine.mjs'
import {entries,people,tasks,signature,view,term,notice,credit,declaration,markdown,exportJSON} from '../public/model.mjs'
import {card,label} from '../public/art.mjs'

const base='/saig26/run/16/~room/'
const start=Date.parse('2026-12-18T23:51:17+08:00')
const input={task:'print',peer:'care',minutes:45,budget:25,offers:[{after:30,cost:23},{after:12,cost:15}]}
const memory=()=>({state:seed(),save(){}})
// Exercise the HTTP parser even where loopback listening is disabled.
function client(store=memory()){
 const server=createServer(handler(store))
 return (url,method='GET',value,headers='')=>new Promise((resolve,reject)=>{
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
  socket.push(method+' '+url+' HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\n'+headers+
   'Content-Type: application/json\r\nContent-Length: '+Buffer.byteLength(raw)+'\r\n\r\n'+raw)
 })
}
test('反代保留或剥离前缀，首页、模块、样式及健康检查接受查询参数',async()=>{
 const request=client()
 for(const root of ['/',base]){
  const home=await request(root+'?autodemo=1&mode=offline')
  assert.equal(home.code,200)
  assert.match(home.head,/frame-ancestors 'self'/)
  assert.match(home.data,/src="\.\/app.mjs"/)
  assert.match(home.data,/href="\.\/style.css"/)
  for(const path of ['app.mjs','style.css','engine.mjs','model.mjs','public/model.mjs','art.mjs','png.mjs','sw.mjs','api/health','api/profile','api/diaries']){
   const res=await request(root+path+'?v=2')
   assert.equal(res.code,200,path)
   assert.doesNotMatch(String(res.data),/fetch\(['"]\/|https?:\/\/(?!www\.w3\.org)|@import/)
  }
  assert.equal((await request(root+'data/diaries.json')).code,404)
 }
})
test('个性覆盖率 100% · 3 种性格 × 12 档组合 × 5 个场景，逐句检查对话、摘要、正文与签名',t=>{
 const rules={
  sun:[/咱们抓紧|太棒啦|稳啦/,/直奔主题|收到首报|马上回应|敲定提案|立刻记下|第一时间/,/直奔主题|就记下|马上提议|迅速确认|赶紧记下|第一时间/,/说干就干/,'冲呀！','一起加油！','！'],
  care:[/核对|逐项确认/,/核对/,/核对|核过|逐项比过|复核/,/逐项核对/,'请放心。','慢慢来，我陪你。','。'],
  save:[/算算账|算盘一拨|对好这笔账/,/算上限|第一笔|再算|对好账|记下主人|补记这笔/,/算好上限|记了一笔|算了算|把账对好|这笔账|账边/,/精打细算/,'嘿嘿，','陪你慢慢算～','～']
 }
 let total=0
 for(const key of Object.keys(people))for(const task of Object.keys(tasks))
 for(const warmth of ['cool','neutral','warm'])for(const catchphrase of [true,false]){
  const [chat,summary,story,sign,phrase,warm,end]=rules[key]
  let fullLength
  for(const detail of ['full','brief']){
   const d=negotiate('a',key,{...input,task},start,{warmth,detail,catchphrase})
   const complete=report(decide(d,{yes:true},start+2000),{ok:true},start+6000)
   const rows=entries(complete),mine=d.rounds.map(r=>r.messages[0].text)
   for(const [lines,pattern] of [[mine,chat],[rows.map(r=>r.line),summary],[rows.map(r=>r.story),story],[[signature(d)],sign]]){
    for(const line of lines){
     assert.match(line,pattern)
     assert.ok(line.endsWith(warmth==='cool'?'。':end),line)
     for(const other of Object.keys(people).filter(p=>p!==key))assert.ok(!line.includes(rules[other][4]))
     total++
    }
   }
   for(const text of [...mine,rows[0].story,signature(d)])assert.equal(text.includes(phrase),catchphrase)
   for(const text of [mine[0],rows[0].story,signature(d)])assert.equal(text.includes(warm),warmth==='warm')
   const length=rows.map(r=>r.story).join('').length+mine.join('').length
   if(detail==='full')fullLength=length
   else assert.ok(length<fullLength)
  }
 }
 assert.equal(total,2880)
 t.diagnostic(total+' / '+total+' 句通过规则检查')
})
test('录入首报和改约跨日，逐步拍板与回报，拒绝或失败不写成送达',()=>{
 const d=negotiate('x','sun',input,start)
 assert.deepEqual(d.rounds.map(r=>term(d,r.offer)),['12月19日 00:21 · 23 积分','12月19日 00:03 · 15 积分','12月19日 00:03 · 15 积分'])
 const pending=view(d)
 assert.equal(pending.entries.length,4)
 for(const row of pending.entries.slice(1)){
  const plan=term(d,row.round.offer)
  for(const text of [row.story,row.line])assert.ok(text.includes(plan))
 }
 assert.match(pending.entries[2].story,/提前 18 分钟，少 8 积分/)
 assert.doesNotMatch(JSON.stringify(pending),/已送达|已同行|同意了|已完成|另外两|另有两个/)
 assert.throws(()=>report(d,{ok:true},start+1000),{status:409})
 const no=decide({...d},{yes:false},start+3000)
 assert.throws(()=>report(no,{ok:true},start+4000),{status:409})
 assert.match(markdown(no),/先不约/)
 const yes=decide(d,{yes:true},start+3000)
 assert.doesNotMatch(markdown(yes),/已送达|已同行|已完成/)
 assert.match(markdown(yes),/待回报/)
 assert.throws(()=>report(yes,{ok:true},start),{status:409})
 const failed=report(yes,{ok:false},start+4000)
 assert.match(markdown(failed),/未完成/)
 assert.doesNotMatch(card(failed),/已送达/)
 const done=report(yes,{ok:true},start+5000)
 assert.equal(entries(done).at(-1).at,start+5000)
 assert.match(entries(done).at(-1).story,/代取打印已送达/)
 assert.throws(()=>report(done,{ok:false},start+6000),{status:409})
})
test('档案恢复、修改、旧方案冲突、状态锁定与重置，在线和离线共用校验',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'diary16-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 const dir=pathToFileURL(folder+'/')
 const req=client(disk(dir)),root=base+'api/'
 const profile={persona:'save',tune:{warmth:'warm',detail:'brief',catchphrase:false}}
 assert.equal((await req(root+'profile','PUT',profile)).code,200)
 const created=await req(root+'diaries','POST',input)
 assert.equal(created.code,201)
 const path=root+'diaries/'+created.data.id
 await req(root+'profile','PUT',{persona:'sun'})
 const edit=await req(path,'PUT',{...input,offers:[{after:10,cost:1},{after:40,cost:25}]})
 assert.equal(edit.data.persona,'save')
 assert.deepEqual(edit.data.tune,profile.tune)
 assert.match(edit.data.entries[2].line,/推迟 30 分钟，多 24 积分/)
 assert.equal((await req(path+'/decision','POST',{yes:true},'If-Match: "0"\r\n')).code,412)
 assert.equal((await req(path+'/result','POST',{ok:true})).code,409)
 assert.equal((await req(path+'/decision','POST',{yes:true})).code,200)
 assert.equal((await req(path,'PUT',input)).code,409)
 const done=await req(path+'/result','POST',{ok:true})
 assert.equal(done.code,200)
 const reload=client(disk(dir))
 assert.deepEqual((await reload(path)).data,done.data)
 assert.deepEqual((await reload(path+'/export.json')).data,JSON.parse(exportJSON(done.data)))
 assert.equal((await reload(path+'/export.md')).data,markdown(done.data))
 assert.equal((await reload(path+'/export.svg')).data,card(done.data))
 assert.equal((await reload(root+'reset','POST',{})).code,200)
 assert.deepEqual(disk(dir).state,seed())
 const local=memory()
 operate(local,'PUT','profile',profile)
 assert.deepEqual(operate(local,'POST','diaries',input,start,()=>'x'),view(negotiate('x','save',input,start,profile.tune)))
})
test('红线 · 拒绝姓名、手机、支付、篡改身份或结果、超限和商用覆盖',async()=>{
 const req=client(),root='/api/diaries'
 for(const extra of [{name:'张三'},{peer:'李明'},{phone:'13800000000'},{task:'微信支付'},{payment:'支付宝'},{result:{ok:true}},{commercial:true},
  {offers:[{after:10,cost:3,realName:'张三'},input.offers[1]]},
  ...[0,26,51,1.5,'13800000000',null].map(cost=>({offers:[{after:3,cost},input.offers[1]]})),
  ...[0,46,1.5,'30'].map(after=>({offers:[{after,cost:3},input.offers[1]]}))]){
  assert.equal((await req(root,'POST',{...input,...extra})).code,400)
 }
 assert.equal((await req('/api/profile','PUT',{persona:'sun',tune:{warmth:'warm',detail:'full',catchphrase:'李明'}})).code,400)
 assert.equal((await req(root+'/sample-1/result','POST',{ok:true,payment:1})).code,400)
 for(const ext of ['svg','md','json']){
  const path=root+'/sample-1/export.'+ext
  assert.equal((await req(path+'?commercial=1')).code,403)
  assert.equal((await req(path,'POST',{removeWatermark:true})).code,403)
 }
 assert.equal((await req(root)).data.length,3)
})
test('三份示例与带回报的分享卡保留正文、时间轴、签名、虚拟声明和非商用底标',()=>{
 const d=negotiate('x','care',input,start)
 const done=report(decide(d,{yes:true},start+2000),{ok:true},start+5000)
 for(const entry of [...seed().diaries,done]){
  const svg=card(entry),plain=svg.replace(/<[^>]+>/g,'')
  assert.match(svg,/width="800" height="1080"/)
  assert.ok(svg.includes(label))
  assert.match(svg,/<text [^>]*y="1008"[^>]*>示意图 · AI辅助生成 · 豚豚形象仅限本题演示，不作商用<\/text>/)
  for(const text of [plain,markdown(entry),exportJSON(entry)]){
   for(const line of [notice,credit,declaration,people[entry.persona],signature(entry),...entries(entry).map(r=>r.story)])assert.ok(text.includes(line),line)
  }
  for(const row of entries(entry))assert.ok(plain.includes(row.line))
 }
})
