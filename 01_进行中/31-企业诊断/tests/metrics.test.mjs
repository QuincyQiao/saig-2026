import test from 'node:test'
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import http from 'node:http'
import {once} from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {randomUUID} from 'node:crypto'
import {createAppServer} from '../server.mjs'
const require=createRequire(import.meta.url)
const M=require('../public/assets/metrics.js'),E=require('../public/assets/engine.js')
const answers={...E.data.SAMPLES[0].answers,company:{name:'测试车间',industry:'mfg'}}
const metrics={process:'工单归档',period:'2026-09',source:'测试工单月报和试点预算记录',volume:1200,before:18,after:6,rate:50,coverage:50,usable:75,initial:24000,monthly:500}

test('工时价值和投入可复算。保留零值、负差额、未填项和分母为零',()=>{
  const a=M.calculate(metrics)
  assert.deepEqual([a.hours,a.usableHours,a.annualValue,a.annualCost,a.balance,a.roi],[120,90,54000,30000,24000,80])
  assert.match(M.lines(a).join(''),/不承诺收益/)
  assert.equal(M.calculate({...metrics,volume:0}).roi,-100)
  assert.equal(M.calculate({...metrics,initial:0,monthly:0}).roi,null)
  assert.equal(M.calculate({...metrics,after:30,usable:0}).annualValue,-72000)
  for(const k of Object.keys(metrics)){
    const empty=M.calculate({...metrics,[k]:''})
    assert.equal(empty.complete,false)
    assert.ok(!('roi' in empty))
  }
  for(const invalid of [{volume:-1},{coverage:101},{rate:'1e3'},{volume:1.2},{after:false},{period:'2026-00'},{monthly:'0.001'}])
    assert.throws(()=>M.calculate({...metrics,...invalid}))
})

async function setup(t,env={}){
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'zx-'))
  const restore={}
  for(const [k,v] of Object.entries({SAIG_AI_OFFLINE:'1',...env})){restore[k]=process.env[k];process.env[k]=v}
  let s,url
  const close=async()=>{if(!s)return;s.closeAllConnections();await new Promise(ok=>s.close(ok))}
  async function restart(){
    await close();s=createAppServer({dataDir});s.listen(0,'127.0.0.1');await once(s,'listening')
    url='http://127.0.0.1:'+s.address().port+'/saig26/run/31/~zx/api/'
  }
  await restart()
  t.after(async()=>{await close();fs.rmSync(dataDir,{recursive:true,force:true});for(const [k,v] of Object.entries(restore))if(v==null)delete process.env[k];else process.env[k]=v})
  async function api(route,body,status=200,headers={}){
    const res=await fetch(url+route,{method:body?'POST':'GET',headers:{'content-type':'application/json',...headers},body:body?JSON.stringify(body):undefined})
    const val=res.headers.get('content-type').includes('application/json')?await res.json():await res.text()
    assert.equal(res.status,status,route+' '+res.status+' '+(val?.error||''))
    return val
  }
  return {api,restart}
}
test('双角色和同角色跨企业拒绝，重复提交不复建，审批只能加严，分版签发和重启保留',async t=>{
  const temp=randomUUID(),admin={authorization:'Bearer '+temp}
  const {api,restart}=await setup(t,{ENTERPRISE_LOCK:'1',ENTERPRISE_API_TOKEN:temp})
  const staff=async(id,role)=>{
    const pin=String(Math.floor(Math.random()*899999)+100000)
    await api('enterprise/staff',{id,name:'测试'+id,role,pin},200,admin)
    const resp=await api('enterprise/login',{id,pin})
    return {authorization:'Bearer '+resp.token}
  }
  const a=await staff('a01','client'),b=await staff('b02','client'),c=await staff('c03','consultant')
  const submit={answers,metrics,idempotencyKey:randomUUID()}
  await api('diagnose',submit,401)
  await api('diagnose',{...submit,answers:{company:answers.company}},422,a)
  const [x,y]=await Promise.all([api('diagnose',submit,200,a),api('diagnose',submit,200,a)])
  assert.equal(x.record.id,y.record.id);assert.deepEqual(x.records,[])
  assert.equal(x.result.metrics.roi,80)
  assert.equal(x.result.agents.length,3)
  const record='diagnoses/'+x.record.id
  await api('diagnose',{...submit,metrics:{...metrics,rate:60}},409,a)
  await api('diagnoses',null,403,a)
  await api(record,null,403,b)
  await api(record+'/metrics',{metrics},403,b)
  await api(record+'/override',{operator:'无权',reason:'无权'},403,a)
  await api(record+'/rejudge',{patch:{}},403,b)
  await api(record+'/export',null,403,b)
  await api('approval',{required:true},403,a)
  await api('approval',{required:true},200,c)
  await api('approval',{required:false},409,c)
  await api(record+'/export?format=html',null,409,a)
  await api(record+'/override',{reason:'依据已核实'},409,c)
  await api(record+'/override',{confirmed:true,reason:'实测抽查通过'},403,admin)
  const signed=await api(record+'/override',{confirmed:true,reason:'测试版已核对工单来源',operator:'伪造名'},200,c)
  assert.equal(signed.record.signOff.operator,'测试c03')
  assert.equal(signed.record.result.review.status,'signed')
  const oldHtml=await api(record+'/export?format=html',null,200,a)
  assert.match(oldHtml,/测试车间/)
  const rev={metrics:{...metrics,rate:30},idempotencyKey:randomUUID()}
  const v2=(await api(record+'/metrics',rev,200,a)).record
  assert.equal((await api(record+'/metrics',rev,200,a)).record.id,v2.id)
  assert.equal(v2.version,2);assert.equal(v2.result.metrics.roi,8);assert.equal(v2.signOff.status,'pending')
  assert.notEqual(v2.sha256,x.record.sha256)
  await restart()
  assert.equal((await api(record,null,200,c)).record.signOff.status,'signed')
  const next=(await api('diagnoses/'+v2.id,null,200,a)).record
  assert.ok(next.strict);assert.equal(next.result.metrics.values.source,metrics.source)
  assert.equal((await api('diagnoses',null,200,c)).records.length,5)
  await api('diagnoses/'+v2.id+'/export?format=md',null,409,c)
})
test('连续心跳也要在总时限内回退，同键并发只出一次请求，禁止外送私有部署访谈和经营来源',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'z-ai-')),file=path.join(dir,'w.sock'),hits=[]
  const mock=http.createServer(async(req,res)=>{
    let raw='';for await(const c of req)raw+=c
    hits.push([req.url,raw])
    const timer=setInterval(()=>res.write(' '),20)
    res.on('close',()=>clearInterval(timer))
  })
  mock.listen(file);await once(mock,'listening')
  t.after(async()=>{mock.closeAllConnections();await new Promise(ok=>mock.close(ok));fs.rmSync(dir,{recursive:true,force:true})})
  const {api}=await setup(t,{SAIG_AI_SOCKET:file,SAIG_AI_OFFLINE:'0'})
  const payload={answers,metrics,idempotencyKey:randomUUID()}
  const start=performance.now()
  const [one,two]=await Promise.all([api('diagnose',payload),api('diagnose',payload)])
  assert.ok(performance.now()-start<1500)
  assert.equal(one.record.id,two.record.id)
  assert.ok(one.aiVerdict.fallback_used)
  assert.equal(hits.filter(h=>h[0]==='/work/31').length,1)
  assert.doesNotMatch(JSON.stringify(hits),/测试工单月报|测试车间/)
  const before=hits.length
  await api('diagnose',{answers:{...answers,compliance:'private'}})
  assert.equal(hits.length,before)
})
