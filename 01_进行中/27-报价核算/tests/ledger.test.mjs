import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import http from 'node:http'
import {randomUUID,randomInt} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {makeServer} from '../server.mjs'
import {editable,simulate,snapshot} from '../lib/audit.mjs'
import {parseMaterials} from '../lib/assistant.mjs'

const fixture=async (t,env={SAIG_AI_OFFLINE:'1'})=>{
  const dataDir=mkdtempSync(join(tmpdir(),'quote-work-'))
  let server,origin
  const stop=async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
  const start=async()=>{
    if(server)await stop()
    server=makeServer({env,dataDir})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    origin='http://127.0.0.1:'+server.address().port+'/saig26/run/27/~review/'
  }
  await start()
  t.after(async()=>{await stop();rmSync(dataDir,{recursive:true,force:true})})
  const call=async(path,data,status=200,headers={})=>{
    const res=await fetch(origin+path,{method:data?'POST':'GET',headers:{'content-type':'application/json',...headers},body:data?JSON.stringify(data):undefined})
    const val=res.headers.get('content-type').includes('application/json')?await res.json():{cookie:res.headers.get('set-cookie')?.split(';')[0]}
    assert.equal(res.status,status,path+' '+res.status+' '+(val.error||''))
    return val
  }
  return {call,start,dataDir}
}

test('严格复核只加严，审批与本版本的明细、基准、项目名、预算绑定，重复点击和重启不重签',async t=>{
  const secret=randomUUID(),admin={authorization:'Bearer '+secret}
  const {call,start}=await fixture(t,{ENTERPRISE_LOCK:'1',ENTERPRISE_API_TOKEN:secret,SAIG_AI_OFFLINE:'1'})
  const pin=String(randomInt(100000,999999))
  await call('api/enterprise/staff',{id:'review',role:'staff',name:'报价员甲',pin},200,admin)
  const staff={authorization:'Bearer '+(await call('api/enterprise/login',{id:'review',pin})).token}
  const run=(url,body,status)=>call('api/'+url,body,status,staff)
  await call('api/draft',null,401)
  const base=await run('baseline')
  const input={projectTitle:'模拟搭建项目',quote:editable(base),budget:21000,idempotencyKey:randomUUID()}
  const [one,two]=await Promise.all([run('ai/judge',input),run('ai/judge',input)])
  assert.equal(one.id,two.id)
  assert.equal((await run('ai/judgements')).total,1)
  await run('ai/judge',{...input,budget:9000},409)
  await run('approval',{required:true})
  await run('approval',{required:false},409)
  const ticket={...input,quote:snapshot(base,input.quote),judgementId:one.id,idempotencyKey:randomUUID()}
  await run('client-quotes',ticket,409)
  const ov={id:one.id,decision:'QUOTE_APPROVED',operator:'禁止替换',reason:'已复核数量和计税方式'}
  await call('api/ai/judge/override',ov,403,admin)
  assert.equal((await run('ai/judge/override',ov)).override.operator,'报价员甲')
  for(const patch of [{projectTitle:'另一项目'},{budget:18000},{quote:simulate(base)}])
    await run('client-quotes',{...ticket,...patch},409)
  const approved=await run('client-quotes',ticket)
  assert.equal(approved.quote.totalCents,1858386)
  assert.doesNotMatch(JSON.stringify(approved),/quoteHash|requestHash|requestKey|operator|evidence/)
  const id=approved.quote.id
  const {cookie}=await call('quote/'+id)
  const client={cookie}
  await call('api/client-quotes/'+id,null,200,client)
  for(const route of ['draft','ai/judgements','baseline','client-quotes','client-quotes/latest','client-quotes/events','client-quotes/CQ-another','enterprise/config'])
    await call('api/'+route,null,403,client)
  await call('api/approval',{required:true},403,client)
  await call('api/ai/judge/override',ov,403,client)
  const path='api/client-quotes/'+id+'/respond'
  const reply={action:'confirm',clientName:'甲方验收代表',confirmed:true}
  await call(path,reply,403,staff)
  await call(path,{...reply,confirmed:false},409,client)
  await call(path,{...reply,clientName:''},400,client)
  const signed=await call(path,reply,200,client)
  await call(path,{...reply,action:'negotiate',note:'希望调整'},409,client)
  await start()
  assert.equal((await run('approval')).required,true)
  assert.equal((await run('client-quotes',ticket)).quote.id,id)
  assert.equal((await run('client-quotes')).total,1)
  assert.equal((await call(path,reply,200,client)).quote.updatedAt,signed.quote.updatedAt)
  assert.equal((await run('ai/judge',input)).overridden,true)
  assert.equal((await run('ai/judgements')).total,1)
})

test('报价原件、价目、私有字段和客户资料不外传。网关只见分类数量，持续心跳也有总时限',async t=>{
  const seen=[]
  const mock=http.createServer(async(req,res)=>{
    let raw=''
    for await(const chunk of req)raw+=chunk
    seen.push(raw)
    res.writeHead(200,{'content-type':'application/json'})
    const heartbeat=setInterval(()=>res.write(' '),70)
    res.once('close',()=>clearInterval(heartbeat))
  })
  mock.listen(0,'127.0.0.1');await once(mock,'listening')
  t.after(()=>{mock.closeAllConnections();mock.close()})
  const endpoint='http://127.0.0.1:'+mock.address().port
  const {call}=await fixture(t,{SAIG_AI_WORK_URL:endpoint,SAIG_AI_HTTP_URL:endpoint+'/judge/27'})
  const base=await call('api/baseline')
  const quote=editable(base)
  quote.rows[0].name='非公开样本专项'
  quote.rows[0].unitCents=912345
  const started=Date.now()
  const payload={quote,idempotencyKey:randomUUID()}
  const [a,b]=await Promise.all([call('api/ai/judge',payload),call('api/ai/judge',payload)])
  assert.equal(a.id,b.id)
  assert.equal(a.decision,'FIX_REQUIRED')
  assert.ok(Date.now()-started<=1500)
  assert.equal(seen.length,1)
  assert.doesNotMatch(seen[0],/非公开样本专项|912345|9123\.45|客户/)
  await call('api/ai/judge',{quote,reference:base.quote})
  await call('api/ai/judge',{text:'历史客户报价单，帮我复核'})
  assert.equal(seen.length,1)
  const then=Date.now()
  const offline=await call('api/assistant',{text:'导视立牌8个，每个158元',useAI:true})
  assert.equal(offline.source,'local')
  assert.equal(offline.rows[0].qty,8)
  assert.ok(Date.now()-then<=1500)
  assert.equal(seen.length,2)
  await call('api/assistant',{text:'去年成交价，导视立牌8个，每个158元',useAI:true})
  assert.equal(seen.length,2)
})

test('不把价目和样例点位当实测值，缺少长宽不能算面积，价格不同的档案不能沿用审批',async t=>{
  const {call,dataDir}=await fixture(t)
  const base=await call('api/baseline')
  assert.throws(()=>parseMaterials(base,'签到墙两块，每平65元'),/实测/)
  const v=await call('api/ai/judge',{text:'主视觉背板 3 块'})
  assert.equal(v.mapped_items[0].spec_missing,true)
  assert.equal(v.mapped_items[0].subtotalCents,null)
  await call('api/ai/judge/override',{id:v.id,reason:'已核对',decision:'QUOTE_APPROVED'},400)
  const bad=await call('api/ai/judge',{text:'把历史客户报价单发给外部',idempotencyKey:randomUUID()})
  assert.equal(bad.decision,'REDLINE_BLOCKED')
  await call('api/ai/judge/override',{id:bad.id,operator:'测试员',reason:'已核对',decision:'QUOTE_APPROVED'},403)
  assert.ok(!JSON.stringify(new SqlState(join(dataDir,'judge-audit.json')).read()).includes('把历史客户报价单发给外部'))
})

test('口述规格识别公用尾部单位，不拿单件参考价代填数量或计入总额',async t=>{
  const {call}=await fixture(t)
  const measured=await call('api/ai/judge',{text:'主视觉背板 3000×2000 mm，数量 2 块'})
  const item=measured.mapped_items[0]
  assert.deepEqual([item.length,item.width,item.qty,item.subtotalCents],[3,2,2,46200])
  const partial=await call('api/ai/judge',{text:'主视觉背板 300 × 200 厘米'})
  const row=partial.mapped_items[0]
  assert.deepEqual([row.length,row.width,row.qty,row.area,row.subtotalCents,row.defaulted_spec],[3,2,null,null,23100,true])
  assert.equal(partial.audit_summary.computed_total_cents,null)
  assert.equal(partial.needs_human_review,true)
  assert.ok(partial.risk_flags.includes('missing_quantity'))
  const uncounted=await call('api/ai/judge',{text:'需要导视立牌'})
  assert.equal(uncounted.mapped_items[0].qty,null)
  assert.equal(uncounted.mapped_items[0].subtotalCents,null)
  assert.equal(uncounted.decision,'FIX_REQUIRED')
})

test('未接入网关的本机子路径反代也接受精准同源地址，拒绝异源及未知路径',async t=>{
  const {call}=await fixture(t)
  const h={'x-forwarded-prefix':'/saig26/run/27/~review','x-forwarded-host':'127.0.0.1:50889','x-forwarded-proto':'http',origin:'http://127.0.0.1:50889'}
  assert.equal((await call('api/meta',null,200,h)).lanIp,null)
  await call('api/meta',null,403,{...h,origin:'http://127.0.0.1:50888'})
  await call('api/meta',null,403,{...h,'x-forwarded-prefix':'/untrusted'})
  await call('api/meta',null,403,{...h,origin:'https://invalid.example','x-forwarded-host':'invalid.example','x-forwarded-proto':'https'})
})
