import { batch, dbPath } from '../sqlite-store.mjs';
import { randomInt } from 'node:crypto'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createStore } from '../lib/store.mjs'
import { setup, temp } from './http.mjs'
import { sampleQuery, reading } from '../public/labels.mjs'

const hook = '/api/integrations/alert-webhook'
const event = { sourceSystem:'synth', module:'#03', pointId:'PT-03', syntheticOnly:true,
  summary:'合成姿态核对', severity:'medium' }

test('倒地须超过阈值，预览、入队与合成接入遵守相同的秒数边界', async t => {
  const {post,get} = await setup(t)
  const before = (await get('/api/alerts')).total
  for (const durationSec of [9, 10, 11]) {
    const metrics = {postureType:'fall', durationSec}
    const r = await post('/api/synth/run',{module:'#03', ...metrics, pushToBoard:false})
    assert.equal(r.triggered, durationSec > 10)
    assert.equal(r.metrics.lowSeconds, durationSec)
    assert.equal(Boolean(r.suggestedAlert), r.triggered)
    await post(hook,{...event,metrics},r.triggered ? 200 : 422)
  }
  for (const postureType of ['squat','sit','tie_shoe'])
    await post(hook,{...event,metrics:{postureType,durationSec:55}},422)
  assert.equal((await get('/api/alerts')).total, before + 1)
})

test('关闭与对照样例不打风险标签，不能通过接入参数越过值班时段', async t => {
  const {post,put,get} = await setup(t)
  const before = (await get('/api/alerts')).total
  const m = {caseType:'oversize_parcel',captureTime:'19:00',durationSec:50}
  const send = (metrics,status=422) => post(hook,{...event,module:'#08',metrics}, status)
  const r=await post('/api/ai/judge',{scenario:{module:'#08',metrics:m}})
  assert.deepEqual(r.risk_flags,[])
  assert.equal(r.decision,'NO_ALERT')
  await send(m)
  await put('/api/config/08',{enabled:true,start:'18:30',end:'20:00',minStaySec:30})
  await send({...m,captureTime:'20:01'})
  for (const caseType of ['hanfu','cosplay','cap_mask']) await send({...m,caseType})
  await send({...m,caseType:'full_mask_stay',durationSec:29})
  await send({...m,caseType:'full_mask_stay',durationSec:30},200)
  await send({...m,durationSec:0},200)
  assert.equal((await get('/api/alerts')).total, before + 2)
})

test('中文机位示例与原检索命中相同，值班阅读转换不改变原记录',async t=>{
  const {post,get} = await setup(t)
  const cases = ['凌晨 CAM-04 白外套 白色双肩包','CAM-02','CAM-07']
  for (const q of cases) {
    const query = text => post('/api/search',{q:text})
    const first=await query(q)
    const second=await query(sampleQuery(q))
    assert.equal(second.parsedFilters.camera,first.parsedFilters.camera)
    assert.deepEqual(second.rankedResults.map(x=>x.id),first.rankedResults.map(x=>x.id))
  }
  const msg='pending · CAM-03 · 61ms · 合成提示'
  assert.doesNotMatch(reading(msg), /pending|CAM-|ms\b/)
  const {alert}=await post(hook,{...event,metrics:{postureType:'fall',durationSec:20},summary:msg})
  assert.equal(alert.summary,msg)
  await post('/api/alerts/'+alert.id+'/review',{action:'confirm',note:msg})
  const md=await get('/api/report?format=md')
  assert.match(md,/待复核 · 机位 03/)
  assert.doesNotMatch(md,/pending|CAM-|ms\b/)
  assert.equal((await get('/api/state')).auditLog.at(-1).note,msg)
})

test('退出记录跨重启生效，保留其他已登录终端的合法会话',async t=>{
  const ent='/api/enterprise/'
  const adminPin=String(randomInt(100000,990000)), pin=String(randomInt(100000,990000))
  const api=await setup(t)
  await api.post(ent+'lock-mode',{commercialMode:true,adminPin})
  const auth=token=>({authorization:'Bearer '+token})
  const owner=auth((await api.post(ent+'login',{staffId:'admin',pin:adminPin})).token)
  await api.post(ent+'staff',{dutyCode:'机动一组',id:'U-01',role:'patrol',pin},200,owner)
  const login=async()=> (await api.post(ent+'login',{staffId:'U-01',pin})).token
  const cookie=token=>({cookie:'saig_ent_T01='+token})
  const one=await login(),two=await login(),third=await login()
  await api.post(ent+'logout',{},200,auth(one))
  await api.post(ent+'logout',{},200,cookie(two))
  await api.get('/api/state',401,cookie(one))
  api.close()
  const again=await setup(t,api.dataDir)
  for(const ended of [one,two]){
    await again.get('/api/state',401,auth(ended))
    assert.equal((await again.get(ent+'session',200,cookie(ended))).authenticated,false)
  }
  await again.get('/api/report',200,owner)
  await again.get('/api/state',200,cookie(third))
  await again.get('/api/report',403,auth(third))
  await again.call('DELETE',ent+'staff/U-01',{},200,owner)
  await again.get('/api/state',401,auth(third))
})

test('台账被截断不得重建样例，也不能以旧内存覆盖签名备份', t=>{
  const dataDir=temp(t)
  const store=createStore({dataDir})
  const db=dbPath(dataDir)
  const read=()=>batch(db,[{sql:"SELECT header FROM documents WHERE name='district'",read:true}])[0][0].header
  const set=value=>batch(db,[{sql:"UPDATE documents SET header=? WHERE name='district'",args:[value],expect:1}],{write:true})
  const raw=read()
  for(const broken of ['',raw.slice(0,77),'null']){
    set(broken)
    assert.throws(()=>store.getBackupPayload(),/台账已变化/)
    assert.throws(()=>createStore({dataDir}),/台账校验失败/)
    assert.equal(read(),broken)
  }
  set(raw)
  assert.equal(createStore({dataDir}).verify().total,store.verify().total)
  const write=fs.writeFileSync
  t.mock.method(fs,'writeFileSync',(file,...args)=>{
    if(path.basename(file).startsWith('.probe-'))throw Object.assign(new Error('只读'),{code:'EROFS'})
    return write(file,...args)
  })
  assert.throws(()=>createStore({dataDir}),/目录不可写/)
  assert.equal(read(),raw)
})
