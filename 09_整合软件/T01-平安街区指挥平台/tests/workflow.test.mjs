import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { randomInt } from 'node:crypto'
import { createStore } from '../lib/store.mjs'
import { eventNumber } from '../public/labels.mjs'
import { setup, temp, pair } from './http.mjs'

const event = { sourceSystem: 'gate-01', module:'#01', pointId:'PT-01', severity:'high',
  metrics:{ peopleCount:129 }, summary:'合成客流增加，核对通道。', syntheticOnly:true }
const webhook = '/api/integrations/alert-webhook'
const key = value => ({ 'idempotency-key': value })
const ent = '/api/enterprise/'
const ingest = '/api/alerts/ingest'
const sample = {module:'#03',pointId:'PT-03',metrics:{ postureType:'fall', durationSec:18 }}
const state = '/api/state'
const route = a => '/api/alerts/' + a.id + '/'

test('合成事件白名单与上传边界，拒绝后无副作用', async t => {
  const { post, get, put } = await setup(t)
  const before = await get(state)
  for (const payload of [{...event, imageUrl:'x'}, {...event, video:'x'}, {...event, metrics:{ image:[] }},
    {...event, syntheticOnly:false}, {...event, extra:{}}, {...event, metrics:{peopleCount:{n:2}}},
    {...event, metrics:{ peopleCount:123, nested:[] }}]) await post(webhook, payload, 400)
  await post(webhook,{ ...event, metrics:{faceId:0} },422)
  await post(webhook,event,400,{'content-type':'text/plain'})
  await put(ent+'config',{config:{syntheticOnly:false}},400)
  assert.deepEqual(await get(state),before)
  assert.equal((await get(ent+'config')).syntheticOnly,true)
})

test('同一来源并发重传仅新增一条，重启后识别同键及冲突，独立观测仍保留', async t => {
  const api = await setup(t)
  const payload = {...event, eventId:'entry-37'}
  const before = await api.get(state)
  const rows = await Promise.all(Array.from({length:5}, () => api.post(webhook, payload)))
  assert.equal(new Set(rows.map(r=>r.alert.id)).size,1)
  assert.equal(rows.filter(r=>r.replayed).length,4)
  const id = rows[0].alert.id
  assert.equal((await api.get(state)).alerts.length, before.alerts.length+1)
  api.close()
  const {post,get}=await setup(t,api.dataDir)
  assert.equal((await post(webhook,payload)).replayed,true)
  await post(webhook,{...payload,summary:'不同载荷'},409)
  const second=(await post(webhook,{...payload,eventId:'entry-38',metrics:{peopleCount:141}})).alert
  assert.equal(second.workflow.notification,'merged')
  assert.equal(second.workflow.mergedWith,id)
  assert.equal(second.workflow.key,second.id)
  assert.ok(second.workflow.draft)
  assert.equal(second.status,'pending')
  assert.equal(second.dispatch,null)
  assert.match(second.judgment.reasoning,/141/)
  const full=await get(state)
  const first=full.alerts.find(a=>a.id===id)
  assert.equal(first.judgment.deduplicated_count,1)
  assert.match(first.judgment.reasoning,/129/)
  assert.notEqual(first.judgment.reasoning,second.judgment.reasoning)
  assert.equal(new Set(full.alerts.map(eventNumber)).size,full.alerts.length)
  assert.equal((await get('/api/audit/verify')).total,full.auditLog.length)
})

test('审批不得放宽已有门槛，禁止未复核派巡、重复提交和未回传结案',async t=>{
  const {get,put,post}=await setup(t)
  await put('/api/config/automation',{requireApproval:true})
  const {alert}=await post(ingest,sample,200,key('observe'))
  assert.equal(alert.workflow.notification,'held')
  const path=route(alert)
  await put('/api/config/automation',{requireApproval:false})
  await post(path+'review',{action:'confirm'},409)
  await post(path+'dispatch',{unitId:'U-01'},409)
  await post(path+'approve',{confirm:false},422)
  const approved=(await post(path+'approve',{confirm:true},200,key('approval'))).alert
  assert.equal(approved.status,'pending')
  assert.equal(approved.workflow.approval,'approved')
  assert.equal(approved.dispatch,null)
  await post(path+'dispatch',{unitId:'U-01'},409,key('dispatch'))
  await post(path+'review',{action:'confirm'},200,key('confirm'))
  assert.equal((await post(path+'review',{action:'confirm'},200,key('confirm'))).replayed,true)
  await post(path+'dispatch',{unitId:'U-01'},200,key('dispatch'))
  await post(path+'dispatch',{unitId:'U-01'},409)
  await post(path+'review',{action:'resolved'},409)
  const s=await get(state)
  assert.equal(s.auditLog.filter(e=>e.alertId===alert.id&&e.action==='dispatch').length,1)
  const shift={outgoingDuty:'白班一组',incomingDuty:'夜班二组',shiftWindow:'08:00–16:00',unresolvedCount:0}
  await post('/api/shifts/handover',shift,409,key('shift'))
  shift.unresolvedCount=s.alerts.filter(a=>['pending','confirmed'].includes(a.status)).length
  const hand=await post('/api/shifts/handover',shift,200,key('shift'))
  assert.ok(hand.handover.openAlertIds.includes(alert.id))
  const re=await post('/api/shifts/handover',shift,200,key('shift'))
  assert.equal(hand.handover.id,re.handover.id)
  assert.equal((await get(state)).handovers.length,1)
})

test('双岗只能使用授权资源，登录岗位和实际派单组均强校验',async t=>{
  const {get,post,put}=await setup(t)
  const pin=()=>String(randomInt(100000,900000))
  const a=pin(), b=pin()
  await post(ent+'lock-mode',{commercialMode:true,adminPin:a})
  const login=async (staffId,pin)=>({authorization:'Bearer '+(await post(ent+'login',{staffId,pin})).token})
  const owner=await login('admin',a)
  await post(ent+'staff',{id:'U-01',dutyCode:'巡逻甲',role:'patrol',pin:b},200,owner)
  const user=await login('U-01',b)
  await get(state,401)
  const {alert}=await post(ingest,sample,200,owner)
  const path=route(alert)
  await get('/api/alerts/'+alert.id,403,user)
  await get('/api/shot/'+alert.id+'.svg',403,user)
  await get('/api/report',403,user)
  await put('/api/config/automation',{requireApproval:false},403,user)
  await post(path+'dispatch',{unitId:'U-01'},409,owner)
  await post(path+'review',{action:'confirm'},200,owner)
  await post(path+'dispatch',{unitId:'U-01'},200,owner)
  const assigned=await get(state,200,user)
  assert.deepEqual(assigned.alerts.map(a=>a.id),[alert.id])
  assert.equal(assigned.alerts[0].eventNo,eventNumber(alert))
  assert.equal(assigned.auditLog,undefined)
  assert.equal(assigned.captures,undefined)
  assert.equal(assigned.handovers,undefined)
  assert.equal(assigned.alerts[0].judgment,undefined)
  await get('/api/shot/'+alert.id+'.svg',200,user)
  await post(path+'patrol-report',{unitId:'U-02',action:'accept'},403,user)
  await post(path+'patrol-report',{unitId:'U-01',action:'accept'},403,owner)
  await post(path+'patrol-report',{unitId:'U-01',action:'accept'},200,user)
  await post(ent+'logout',{},200,user)
  await get(state,401,user)
})

test('中断时保留待核对的通知记录，不在重启时再次发送', t=>{
  const dataDir=temp(t)
  const store=createStore({dataDir})
  const alert=store.ingest({...sample,severity:'high'})
  assert.equal(alert.workflow.notification,'queued')
  const recovered=createStore({dataDir})
  assert.equal(recovered.state.alerts[0].workflow.notification,'interrupted')
  assert.equal(recovered.state.alerts[0].status,'pending')
  assert.equal(recovered.state.auditLog.at(-1).action,'notify_interrupted')
  assert.equal(createStore({dataDir}).verify().total,recovered.verify().total)
})

test('研判服务不回包时整队共用时限，回退保留逐条证据',async t=>{
  const orig=http.request
  const target=http.createServer(req=>req.resume())
  t.mock.method(http,'request',(opts,cb)=>{
    if(!opts.socketPath)return orig(opts,cb)
    const {socketPath,agent,...rest}=opts
    return orig({...rest,createConnection:()=>pair(target)},cb)
  })
  const env={...process.env}
  t.after(()=>{
    for(const k of ['SAIG_AI_OFFLINE','SAIG_AI_SOCKET','SAIG_AI_TIMEOUT_MS'])
      if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k]
    target.closeAllConnections()
  })
  Object.assign(process.env,{SAIG_AI_OFFLINE:'0',SAIG_AI_SOCKET:'mock.sock',SAIG_AI_TIMEOUT_MS:'12000'})
  const {post}=await setup(t)
  const start=performance.now()
  const result=await post('/api/ai/judge',{queue:true})
  const elapsed=performance.now()-start
  t.diagnostic('整队回退用时 '+Math.round(elapsed)+' 毫秒')
  assert.ok(elapsed<=1500)
  assert.ok(result.queue.length>4)
  assert.ok(result.queue.every(x=>x.fallback_used && x.needs_human_review && !x.auto_executed))
  assert.equal(new Set(result.queue.map(x=>x.reasoning)).size,result.queue.length)
})
