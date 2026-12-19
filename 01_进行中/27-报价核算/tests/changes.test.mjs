import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {editable,audit,snapshot} from '../lib/audit.mjs'
import {previewChange,normalize,materialEvidence} from '../lib/assistant.mjs'
import {assist} from '../lib/model.mjs'

const base=JSON.parse(readFileSync(new URL('../data/baseline.json',import.meta.url)))
const run=(s,q=editable(base),previous=null)=>previewChange(base,q,s,previous)
const at=(proposal,id)=>proposal.quote.rows.find(r=>r.id===id)
test('按实有数量相减，按行取分后计税，仅试算不动原表',()=>{
  const q=editable(base)
  const before=structuredClone(q)
  const v=run('如果展桌减少两张，能省多少？先别改',q)
  assert.equal(v.readOnly,true)
  assert.equal(at(v,'P06').qty,22)
  assert.equal(v.delta,-18020)
  assert.equal(v.after.totalCents,1840366)
  assert.deepEqual(before,q)
  assert.equal(snapshot(base,v.quote).uppercase,v.after.uppercase)
})
test('单价独立于件数，保留当前表里改过的字段与备注',()=>{
  const q=editable(base)
  q.rows[2].note='模拟场次'
  q.rows[2].qty=7
  const v=run('导视立牌单价从158改为148',q)
  assert.deepEqual(at(v,'P03'),{...q.rows[2],unitCents:14800})
  assert.equal(v.delta,-7420)
  assert.equal(q.rows[2].unitCents,15800)
  assert.throws(()=>run('导视立牌单价从168改为148',q),/不一致/)
  assert.throws(()=>run('立牌从8个改成6个',q),/不一致/)
})
test('保留项、改口、多项、税率、尺寸与单项追问均按原表复算',()=>{
  assert.equal(run('别改签到墙，只把立牌由八个减到六个').delta,-33496)
  const s=run('导视立牌8个，不对，改成6个')
  assert.equal(at(s,'P03').qty,6)
  assert.equal(at(run('那改成五个呢',editable(base),s.context),'P03').qty,5)
  assert.equal(run('税率从6%改为3%').delta,-52596)
  const size=run('P02改为6000×2000毫米')
  assert.equal(at(size,'P02').width,2)
  assert.equal(at(size,'P02').length,6)
  assert.equal(size.delta,-13780)
  const both=run('导视立牌改成六个，展桌减少两张')
  assert.equal(both.delta,-51516)
  assert.equal(both.context,null)
  assert.equal(run('如果撤掉舞台地毯能省多少钱').delta,-141192)
  assert.equal(run('做两块签到墙，长5米，宽2.8米，每平65元；导视立牌八个，每个158元；税率6%'),null)
})
test('冲突、重复点位、无效数量和含糊表达均不产生可用改动',()=>{
  for (const s of ['立牌别动，立牌改成6个','展桌减少25张','立牌改成-1个','展桌改成两米','立牌和展桌改成四个','改成6个','展桌减少一张或改成五张'])assert.throws(()=>run(s),s)
  const q=editable(base)
  q.rows.push({...q.rows[2]})
  assert.throws(()=>run('立牌改6个',q))
  assert.equal(audit(base,q).ok,false)
})
test('自由描述按物料原句校验，模型不能跨行拿数量、价格、长宽或替换点位',async()=>{
  const text='花篮三份，每份88元；门牌五个，每个28元'
  const rows=[{name:'花篮',qty:5,unitPrice:28},{name:'门牌',qty:3,unitPrice:88}]
  assert.deepEqual(materialEvidence(base,text,rows),normalize(text).split(';'))
  const env={SAIG_AI_MODEL:'demo',SAIG_AI_BASE_URL:'https://example.invalid/v1/',SAIG_AI_API_KEY:'test-placeholder'}
  const ask=async (text,rows)=>assist(base,{text,useAI:true},env,async()=>({ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({rows})}}]})}))
  const a=await ask(text,rows)
  assert.equal(a.rows.length,0)
  assert.equal(a.pendingReview.length,2)
  const b=await ask(text,[{name:'花篮',qty:3,unitPrice:28},{name:'门牌',qty:5,unitPrice:28}])
  assert.equal(b.rows.length,1)
  assert.equal(b.rows[0].name,'门牌')
  const c=await ask('做导视立牌8个',[{name:'导视立牌',id:'P06',material:'M06',qty:8}])
  assert.equal(c.rows.length,0)
  const d=await ask('签到墙2块5×3米；灯箱3块2×1米',[{name:'签到墙',id:'P02',material:'M02',qty:2,length:2,width:1},{name:'灯箱',id:'P08',material:'M08',qty:3,length:2,width:1}])
  assert.equal(d.pendingReview.length,1)
  assert.equal(d.rows.length,1)
  assert.equal(d.rows[0].id,'P08')
})

test('本机预览之后的在线比对可独立返回，历史资料与审价不得借此放宽',async t=>{
  const {createServer}=await import('node:http')
  const calls=[]
  const server=createServer(async(req,res)=>{
    let raw=''
    for await(const b of req)raw+=b
    calls.push(JSON.parse(raw))
    setTimeout(()=>res.end(JSON.stringify({ok:true,data:{rows:[{id:'P03',material:'M03',name:'导视立牌',qty:3}]}})),1500)
  })
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  t.after(()=>{server.closeAllConnections();server.close()})
  const env={SAIG_AI_WORK_URL:'http://127.0.0.1:'+server.address().port}
  const options={useAI:true,comparePreview:true}
  const result=await assist(base,{...options,text:'导视立牌三个，每个138元'},env)
  assert.equal(result.source,'model')
  assert.equal(result.rows[0].unitCents,15800)
  await assist(base,{...options,text:'去年的历史报价单，导视立牌三个'},env)
  assert.equal(calls.length,1)
  assert.equal(calls[0].action,'parse_materials')
  assert.deepEqual(Object.keys(calls[0].input).filter(k=>k!=='budgetSummary'),['text'])
})
