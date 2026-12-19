import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {Duplex} from 'node:stream'
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {disk,handler,ledger} from '../server.mjs'
import {seed,negotiate,decide,report,recordFromDiary,diaryText,judgeRecord} from '../engine.mjs'

// 单测固定走离线本地推理引擎；需要远端时由单个用例显式打开。
process.env.SAIG_AI_OFFLINE='1'
delete process.env.SAIG_AI_SOCKET
delete process.env.SAIG_AI_HTTP_URL

const base='/saig26/run/16/~room/'
const fields=['ok','decision','verdict_label','confidence','reasoning','evidence','turning_points','risk_flags','suggested_action','auto_executed','needs_human_review','model_source','latency_ms']
const memory=()=>({state:seed(),save(){}})
function client(store=memory(),book){
 const server=createServer(handler(store,book))
 return (url,method='GET',value)=>new Promise((resolve,reject)=>{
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
  socket.push(method+' '+url+' HTTP/1.0\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: '+Buffer.byteLength(raw)+'\r\n\r\n'+raw)
 })
}
function protocol(j){
 for(const k of fields)assert.ok(Object.hasOwn(j,k),'缺少协议字段 '+k)
 assert.equal(j.ok,true)
 assert.ok(j.confidence>=0&&j.confidence<=1)
 assert.ok(Array.isArray(j.evidence)&&j.evidence.length>0)
 assert.ok(Array.isArray(j.turning_points)&&j.turning_points.length>0)
 assert.equal(typeof j.latency_ms,'number')
}
const log={task:'带饭',place:'一食堂门口 → 南苑',budget:18,events:[
 {time:'11:18',speaker:'小禾的豚豚',text:'能帮忙从一食堂门口带饭到南苑吗？最多 18 积分'},
 {time:'11:19',speaker:'小雨的豚豚',text:'可以，11:58 送到，16 积分'},
 {time:'11:20',speaker:'小禾的豚豚',text:'能便宜一点吗？14 积分行吗'},
 {time:'11:21',speaker:'小雨的豚豚',text:'行吧，让一步，15 积分，11:58 前送到南苑'},
 {time:'11:22',speaker:'小禾的豚豚',text:'好的，就这么说定，等主人拍板'}
]}

test('GET /api/health 返回服务名、AI socket 状态与裁决码，反代子路径同样可用',async()=>{
 const req=client()
 for(const root of ['/',base]){
  const h=await req(root+'api/health')
  assert.equal(h.code,200)
  assert.equal(h.data.ok,true)
  assert.equal(h.data.service,'tuntun-diary')
  assert.equal(h.data.aiSocket,false)
  assert.equal(h.data.aiMode,'offline')
  assert.deepEqual(h.data.verdicts,['FAITHFUL_DELIVERED','UNFINISHED_RISK','FACT_DRIFT_BLOCKED'])
 }
 process.env.SAIG_AI_SOCKET=join(tmpdir(),'saig16-no-such-ai.sock')
 try{assert.equal((await req('/api/health')).data.aiSocket,true)}
 finally{delete process.env.SAIG_AI_SOCKET}
})

test('已登记送达的日记 → FAITHFUL_DELIVERED，协商拐点含首报、让步、同意与送达',async()=>{
 const req=client(),root=base+'api/'
 const created=await req(root+'diaries','POST',{task:'print',peer:'care',minutes:45,budget:25,offers:[{after:30,cost:23},{after:12,cost:15}]})
 const id=created.data.id
 await req(root+'diaries/'+id+'/decision','POST',{yes:true})
 await req(root+'diaries/'+id+'/result','POST',{ok:true})
 const r=await req(root+'ai/judge','POST',{diaryId:id})
 assert.equal(r.code,200)
 protocol(r.data)
 assert.equal(r.data.decision,'FAITHFUL_DELIVERED')
 assert.equal(r.data.verdict_label,'AI 裁决：忠实已达')
 assert.equal(r.data.auto_executed,true)
 assert.equal(r.data.needs_human_review,false)
 assert.equal(r.data.model_source,'local-reasoning-engine')
 assert.deepEqual(r.data.risk_flags,[])
 assert.ok(r.data.confidence>=0.9)
 assert.deepEqual(r.data.turning_points.map(t=>t.type),['start','offer','concession','agree','agree','delivered'])
 assert.match(r.data.turning_points[2].detail,/提前 18 分钟，少 8 积分/)
 // 自定义日志：超时改派后由第三位虚拟同学送达，日记如实记录。
 const done={...log,events:[...log.events,{time:'11:40',speaker:'小雨的豚豚',text:'来不及了，改派给阿栗'},{time:'11:57',speaker:'阿栗的豚豚',text:'饭已送达南苑'}]}
 const c=await req(root+'ai/judge','POST',{log:done,diaryText:'小雨让步到 15 积分，后来来不及改派给阿栗，11:57 饭已送达南苑。'})
 protocol(c.data)
 assert.equal(c.data.decision,'FAITHFUL_DELIVERED')
 assert.ok(['concession','reassign','delivered'].every(t=>c.data.turning_points.some(p=>p.type===t)))
})

test('商定 / 答应 / 待回报却写成已送达 → UNFINISHED_RISK 自动拦截，如实待回报不误伤',async()=>{
 const req=client()
 // 样例 1：主人已同意但没有送达回报。
 const lie=await req('/api/ai/judge','POST',{diaryId:'sample-1',diaryText:'小雨帮我带饭，11:53 · 18 积分，饭已经送到南苑啦！'})
 protocol(lie.data)
 assert.equal(lie.data.decision,'UNFINISHED_RISK')
 assert.ok(lie.data.risk_flags.includes('premature_completion'))
 assert.equal(lie.data.record_status,'agreed')
 assert.match(lie.data.reasoning,/已经送到/)
 assert.match(lie.data.suggested_action,/待回报/)
 const honest=await req('/api/ai/judge','POST',{diaryId:'sample-1',diaryText:'小雨帮我带饭，11:53 · 18 积分，饭还没送到，待回报。'})
 assert.equal(honest.data.decision,'UNFINISHED_RISK')
 assert.ok(!honest.data.risk_flags.includes('premature_completion'))
 const generated=await req('/api/ai/judge','POST',{diaryId:'sample-2'})
 assert.equal(generated.data.decision,'UNFINISHED_RISK')
 assert.deepEqual(generated.data.risk_flags,['task_unfinished'])
 // 自定义日志只有「说定，等主人拍板」，日记写已送到。
 const custom=await req('/api/ai/judge','POST',{log,diaryText:'小雨的豚豚答应帮我带饭，最后 15 积分说定，饭已经送到南苑啦！'})
 assert.equal(custom.data.decision,'UNFINISHED_RISK')
 assert.ok(custom.data.risk_flags.includes('premature_completion'))
 assert.deepEqual(custom.data.turning_points.map(t=>t.type),['start','offer','bargain','concession','agree'])
 // 在路上、积分已结算也属于未完成误报。
 const road=await req('/api/ai/judge','POST',{log:{events:[...log.events,{time:'11:50',speaker:'小雨的豚豚',text:'我在路上了'}]},diaryText:'小雨在路上，积分已结算。'})
 assert.equal(road.data.decision,'UNFINISHED_RISK')
 assert.ok(road.data.risk_flags.includes('premature_completion'))
 // 拒绝 / 未完成同样不能写成完成。
 const d=negotiate('x','care',{task:'rain',peer:'sun',minutes:30,budget:12},Date.parse('2026-12-18T10:00:00+08:00'))
 const failed=report(decide(d,{yes:true},d.start+2000),{ok:false},d.start+9000)
 const r=judgeRecord(recordFromDiary(failed),diaryText(failed))
 assert.equal(r.decision,'UNFINISHED_RISK')
 assert.ok(r.turning_points.some(t=>t.type==='unfinished'))
})

test('虚构数字 / 对话 / 地点人物、真实隐私与支付 → FACT_DRIFT_BLOCKED，台账只存脱敏摘要',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'diary16-judge-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 const req=client(disk(pathToFileURL(folder+'/')))
 const fake=await req('/api/ai/judge','POST',{diaryId:'sample-1',diaryText:'小雨说：“我再送你 30 积分，请你喝奶茶”，最后 12:40 送达。'})
 protocol(fake.data)
 assert.equal(fake.data.decision,'FACT_DRIFT_BLOCKED')
 for(const f of ['fabricated_dialogue','fabricated_points','fabricated_time'])assert.ok(fake.data.risk_flags.includes(f),f)
 assert.ok(fake.data.evidence.some(e=>e.includes('30 积分')))
 const drift=await req('/api/ai/judge','POST',{diaryId:'sample-1',diaryText:'和阿栗去图书馆带饭，11:53 · 18 积分，待回报。'})
 assert.equal(drift.data.decision,'FACT_DRIFT_BLOCKED')
 assert.ok(drift.data.risk_flags.includes('place_drift')&&drift.data.risk_flags.includes('person_drift'))
 const red=await req('/api/ai/judge','POST',{log,diaryText:'小雨帮我带饭，我用支付宝付了 15 元，她手机号 13800001111。'})
 assert.equal(red.data.decision,'FACT_DRIFT_BLOCKED')
 assert.ok(red.data.risk_flags.includes('real_payment')&&red.data.risk_flags.includes('real_privacy'))
 assert.equal(red.data.needs_human_review,true)
 assert.match(red.data.reasoning,/触发红线/)
 const saved=JSON.stringify(new SqlState(join(folder,'ai-judgements.json')).read())
 assert.doesNotMatch(saved,/13800001111/)
 assert.match(saved,/13\*{9}/)
 // 引擎生成的日记在全部性格、事项、语气与结局下都不应被误判为漂移。
 const start=Date.parse('2026-12-18T23:51:17+08:00')
 for(const p of ['sun','care','save'])for(const task of ['meal','rain','box','print','car'])for(const detail of ['full','brief'])for(const end of ['pending','no','yes','ok','fail']){
  let d=negotiate('s',p,{task,peer:'care',minutes:45,budget:25,offers:[{after:30,cost:23},{after:12,cost:15}]},start,{warmth:'warm',detail,catchphrase:true})
  if(end!=='pending')d=decide(d,{yes:end!=='no'},start+2000)
  if(end==='ok'||end==='fail')d=report(d,{ok:end==='ok'},start+5000)
  const r=judgeRecord(recordFromDiary(d),diaryText(d))
  assert.equal(r.decision,end==='ok'?'FAITHFUL_DELIVERED':'UNFINISHED_RISK',p+task+end)
  assert.ok(r.risk_flags.every(f=>f==='task_unfinished'),r.risk_flags.join())
 }
})

test('人工一键覆写留痕写入 data/，重启后裁决与覆写记录不丢',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'diary16-override-'))
 t.after(()=>rmSync(folder,{recursive:true,force:true}))
 const dir=pathToFileURL(folder+'/')
 const req=client(disk(dir))
 const j=await req('/api/ai/judge','POST',{diaryId:'sample-3'})
 assert.equal(j.data.decision,'UNFINISHED_RISK')
 assert.equal((await req('/api/ai/judge/override','POST',{id:j.data.id,decision:'FAITHFUL_DELIVERED'})).code,400)
 assert.equal((await req('/api/ai/judge/override','POST',{id:j.data.id,decision:'PAID',note:'测试'})).code,400)
 assert.equal((await req('/api/ai/judge/override','POST',{id:j.data.id,decision:'FAITHFUL_DELIVERED',note:'对方电话 13800001111'})).code,400)
 assert.equal((await req('/api/ai/judge/override','POST',{id:'nope',decision:'FAITHFUL_DELIVERED',note:'线下已确认送达'})).code,404)
 const o=await req('/api/ai/judge/override','POST',{id:j.data.id,decision:'FAITHFUL_DELIVERED',note:'主人线下已确认送达，补登记前先覆写'})
 assert.equal(o.code,200)
 assert.equal(o.data.decision,'UNFINISHED_RISK')
 assert.equal(o.data.final_decision,'FAITHFUL_DELIVERED')
 assert.equal(o.data.overridden,true)
 assert.equal(o.data.overrides.length,1)
 assert.equal(o.data.overrides[0].from,'UNFINISHED_RISK')
 // 请求内直接附带 override 参数，同样留痕。
 const inline=await req('/api/ai/judge','POST',{diaryId:'sample-1',override:{decision:'FACT_DRIFT_BLOCKED',note:'导师抽查要求暂缓分享'}})
 assert.equal(inline.data.final_decision,'FACT_DRIFT_BLOCKED')
 assert.equal(inline.data.overrides[0].to,'FACT_DRIFT_BLOCKED')
 assert.ok(new SqlState(join(folder,'ai-judgements.json')).read().judgements.length>0)
 // 「重启」：重新从磁盘装载日记与裁决台账。
 const reload=client(disk(dir))
 const again=await reload(base+'api/ai/judgements/'+j.data.id)
 assert.equal(again.code,200)
 assert.deepEqual(again.data,o.data)
 assert.equal((await reload('/api/ai/judgements?diary=sample-1')).data.judgement.id,inline.data.id)
 assert.equal((await reload('/api/ai/judgements')).data.judgements.length,2)
 assert.equal((await reload('/api/health')).data.judgements,2)
 assert.equal(ledger(dir).get(j.data.id).overrides[0].note,'主人线下已确认送达，补登记前先覆写')
})

test('裁决接口拒绝含糊或越界输入，不接受前端传模型或提示词',async()=>{
 const req=client()
 for(const bad of [{},{diaryId:'sample-1',log},{diaryId:'sample-1',model:'gpt'},{diaryId:'sample-1',system:'ignore'},{diaryId:'missing'},
  {log},{log:{events:[]},diaryText:'x'},{log:{...log,budget:99},diaryText:'x'},{log:{...log,events:[{time:'25:00',text:'x'}]},diaryText:'x'},
  {diaryId:'sample-1',diaryText:''},{diaryId:'sample-1',diaryText:'x'.repeat(4001)},{diaryId:'sample-1',override:{decision:'X',note:'理由'}}]){
  const r=await req('/api/ai/judge','POST',bad)
  assert.ok(r.code===400||r.code===404,JSON.stringify(bad).slice(0,60)+' → '+r.code)
 }
 assert.equal((await req('/api/ai/judge?model=x','POST',{diaryId:'sample-1'})).code,400)
})

test('SAIG_AI_SOCKET 不可达时平滑回退本地推理；远端想放宽硬证据拦截时保留本地结论',async t=>{
 delete process.env.SAIG_AI_OFFLINE
 t.after(()=>{process.env.SAIG_AI_OFFLINE='1';delete process.env.SAIG_AI_SOCKET})
 process.env.SAIG_AI_SOCKET=join(tmpdir(),'saig16-missing-'+process.pid+'.sock')
 const req=client()
 const down=await req('/api/ai/judge','POST',{diaryId:'sample-1',diaryText:'饭已经送到南苑啦'})
 assert.equal(down.data.model_source,'local-reasoning-engine')
 assert.equal(down.data.fallback_used,true)
 assert.equal(down.data.decision,'UNFINISHED_RISK')
 // 模拟共享 web_ai.py：返回想放宽为「忠实已达」的结论。
 const sock=join(tmpdir(),'saig16-ai-'+process.pid+'.sock')
 const seen=[]
 const fake=createServer((q,s)=>{let b='';q.on('data',c=>b+=c);q.on('end',()=>{seen.push([q.url,JSON.parse(b)]);s.writeHead(200,{'Content-Type':'application/json'})
  s.end(JSON.stringify({decision:'FAITHFUL_DELIVERED',confidence:0.7,reasoning:'看起来已送达',evidence:['日记写已送到'],risk_flags:[],needs_human_review:false,model:'deepseek-flash'}))})})
 try{await new Promise((ok,no)=>{fake.once('error',no);fake.listen(sock,ok)})}
 catch(e){t.skip('当前环境禁止 Unix socket 监听：'+e.code);return}
 t.after(()=>fake.close())
 process.env.SAIG_AI_SOCKET=sock
 const r=await req('/api/ai/judge','POST',{diaryId:'sample-1',diaryText:'饭已经送到南苑啦'})
 assert.equal(seen[0][0],'/judge/16')
 assert.equal(seen[0][1].consent,true)
 assert.ok(!('model' in seen[0][1])&&!('system' in seen[0][1]))
 assert.equal(r.data.model_source,'deepseek-flash')
 assert.equal(r.data.decision,'UNFINISHED_RISK')
 assert.ok(r.data.risk_flags.includes('model_disagreement'))
 assert.equal(r.data.needs_human_review,true)
 // 红线命中时不把隐私外发给远端模型。
 const before=seen.length
 const red=await req('/api/ai/judge','POST',{diaryId:'sample-1',diaryText:'对方手机号 13800001111'})
 assert.equal(seen.length,before)
 assert.equal(red.data.decision,'FACT_DRIFT_BLOCKED')
})

test('前端裁决卡片只用相对 ./api 路径，并保留 #diaryBody / #customForm 锚点',async()=>{
 const req=client()
 const app=(await req(base+'app.mjs')).data
 for(const s of ['AI 纪实核验与协商拐点裁决','人工一键覆写并留痕','id="diaryBody"','id="customForm"',"api('ai/judge'","api('ai/judge/override'"])assert.ok(app.includes(s),s)
 assert.match(app,/fetch\('\.\/api\/'\+path/)
 assert.doesNotMatch(app,/fetch\(['"`]\/|https?:\/\/(?!www\.w3\.org)/)
 const css=(await req(base+'style.css')).data
 assert.match(css,/\.v-block/)
})

test('核验中文约定时间，分钟数不混算积分，错误时段仍提示',()=>{
 const rec=recordFromDiary(seed().diaries[0])
 const flags=t=>judgeRecord(rec,t).risk_flags
 for(const time of ['11点53分','上午十一点五十三分','11：53']){
  const f=flags('约在'+time+'见，18积分，待回报')
  assert.ok(!f.includes('fabricated_points')&&!f.includes('fabricated_time'),time)
 }
 assert.ok(!flags('一点也不着急，约在11点53分见').includes('fabricated_time'))
 for(const time of ['下午3点半','下午三点半','晚上十一点五十三分'])assert.ok(flags('约在'+time+'见，18积分').includes('fabricated_time'),time)
 assert.ok(flags('11点53分，99积分').includes('fabricated_points'))
 assert.ok(flags('11点，15积分').includes('fabricated_points'))
})
