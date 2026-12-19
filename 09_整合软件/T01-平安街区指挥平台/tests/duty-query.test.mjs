import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import { seed } from '../lib/core.mjs'
import { setup } from './http.mjs'
import { answerQueue, readQuestion, localPlan, vocabulary, matches } from '../public/duty-query.mjs'

const words=vocabulary(seed)
function ask(text,rows=seed.alerts,selected=rows[0]?.id) {
  const q=readQuestion(text,words)
  assert.equal(q.unresolved,false)
  return answerQueue({rows,all:seed.alerts,words,selected,score:r=>r.judgment?.priority_score??0,...q})
}
test('当前筛选、时间、同类并集和排除条件同时生效，参考最新记录',()=>{
  const q='最近三十分钟没复核的客流和聚集，排除误报'
  assert.match(ask(q),/截至最新记录 10:18.*共 2 条原记录，待复核 2 条/)
  assert.match(ask(q,seed.alerts.filter(a=>a.module==='#03')),/共 0 条/)
  assert.match(ask('哪类误报最多'),/已归档 5 条中误报 2 条.*长条物.*1 条.*倒地.*1 条/)
  assert.match(ask('误报率',seed.alerts.filter(a=>a.status==='pending')),/无法计算/)
  const only = seed.alerts.slice(0,3).map(r=>({...r,duplicate_group_id:'G1',status:'pending'}))
  assert.match(ask('同类连报',only),/1 组，涉及 3 条/)
  assert.match(ask('有几条待复核的告警',only.slice(1)),/待复核 2 条/)
})
test('只在待复核范围给出顺序，当前条目的解释采用真实证据，不改变排序和处置',()=>{
  const rows=seed.alerts.slice(0,3).map((r,i)=>({...r,status:i===2?'resolved':'pending',
    judgment:{priority_score:30+i,reasoning:'来自所选记录 '+i+'。'}}))
  const saved=structuredClone(rows)
  assert.match(ask('待复核的先看哪条',rows),/31 分。来自所选记录 1/)
  assert.match(ask('当前这条为什么',rows),/30 分。来自所选记录 0/)
  assert.equal(matches(rows[0],readQuestion('排除待复核',words).plan,words),false)
  assert.deepEqual(rows,saved)
  for(const text of ['全部标记为误报','核实身份','立即派巡','找出是谁']) assert.match(readQuestion(text,words).error,/仅|只能/)
  assert.match(readQuestion('昨天下午多少条',words).error,/最新记录/)
})
test('口语条件可以完整还原时才用本机统计，保留否定和附加范围',()=>{
  const plan=localPlan('待复核里摔到地上的有几件',words)
  assert.equal(seed.alerts.filter(a=>matches(a,plan,words)).length,2)
  assert.deepEqual(localPlan('排除跌倒',words).exclude,['疑似倒地'])
  assert.equal(localPlan('只看北门这个周一摔倒的有几条',words),null)
  assert.equal(localPlan('确认全部打架事件并派巡',words),null)
})
test('未提供置信度不补 75%，显式零与未提供分开',async t=>{
  const {post}=await setup(t)
  const scenario={module:'#03',pointId:'PT-03',severity:'high',metrics:{durationSec:14}}
  const a=await post('/api/ai/judge',{scenario})
  assert.equal(a.confidence,null)
  assert.ok(a.risk_flags.includes('missing_confidence'))
  assert.ok(a.evidence.includes('未提供观测置信度'))
  const b=await post('/api/ai/judge',{scenario:{...scenario,confidence:0}})
  assert.ok(b.evidence.includes('观测置信度 0%'))
  assert.ok(b.risk_flags.includes('low_confidence'))
  assert.equal(a.auto_executed,false)
})
test('口语仅发送问题和公开字典，拒绝未知标签、越权文字和丢失的约束，不写台账',async t=>{
  const {post,dataDir}=await setup(t)
  const state=()=>JSON.stringify(new SqlState(join(dataDir,'district')).read())
  const before=state()
  const question='待复核里摔到地上的有几件'
  const req={question}
  const route='/api/ai/filter'
  const valid={metric:'统计',include:['待复核','疑似倒地'],exclude:[]}
  assert.equal((await post(route,req)).filter,null)
  const original={...process.env}
  t.after(()=>{for(const key of ['SAIG_AI_SOCKET','SAIG_AI_OFFLINE']) {
    if(original[key]===undefined) delete process.env[key]
    else process.env[key]=original[key]
  }})
  process.env.SAIG_AI_OFFLINE='0'
  process.env.SAIG_AI_SOCKET='test-only'
  let data=valid
  const calls=[]
  const originalRequest=http.request
  t.mock.method(http,'request',function(options,...args) {
    if(options.socketPath!=='test-only')return originalRequest.call(http,options,...args)
    const request=new EventEmitter()
    request.end=body=>{
      calls.push({path:options.path,...JSON.parse(body)})
      const res=Object.assign(new EventEmitter(),{statusCode:200})
      args[0](res)
      res.emit('data',Buffer.from(JSON.stringify({ok:true,data})))
      res.emit('end')
    }
    return request
  })
  assert.deepEqual((await post(route,req)).filter,valid)
  assert.equal(calls.length,1)
  assert.equal(calls[0].path,'/work/T01')
  assert.deepEqual(calls[0].input,{question,syntheticOnly:true})
  assert.deepEqual(Object.keys(calls[0].context).sort(),['filters','metrics'])
  assert.doesNotMatch(JSON.stringify(calls[0]),/ALT-|auditLog|dispatch|遮面\/大件/)
  for(data of [{...valid,extra:'执行'},{...valid,include:['待复核','不存在']},
    {...valid,include:['疑似倒地']},{...valid,exclude:['待复核']},{...valid,metric:'派巡'}])
    assert.equal((await post(route,req)).filter,null)
  const n=calls.length
  for(const text of ['立即派巡','全部标记为误报','大件遮挡是不是有','误报率'])
    assert.equal((await post(route,{question:text})).filter,null)
  await post(route,{question:'人脸比对'},422)
  await post(route,{question,image:null},400)
  assert.equal(calls.length,n)
  assert.equal(state(),before)
})
