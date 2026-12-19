import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomBytes,randomUUID} from 'node:crypto'

async function room(t) {
  const dir=mkdtempSync(join(tmpdir(),'saig-18-'))
  const pin=String(100000+randomBytes(2).readUInt16BE())
  process.env.SAIG_18_MAIN_PIN=pin
  process.env.SAIG_18_EAST_PIN=String(Number(pin)+1)
  const {createAppServer}=await import('../server.mjs')
  const {server}=createAppServer({dataDir:dir})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.closeAllConnections();server.close();rmSync(dir,{recursive:true,force:true})})
  const url='http://127.0.0.1:'+server.address().port+'/saig26/run/18/~review/api/'
  const call=async(path,body,status=200,auth={},method=body==null?'GET':'POST')=>{
    const r=await fetch(url+path,{method,body:body==null?undefined:JSON.stringify(body),
      headers:{'content-type':'application/json','idempotency-key':randomUUID(),...auth}})
    const data=await r.json()
    assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,110))
    return data
  }
  return {call,pin}
}

test('账户隔离，手工和语音重试去重，备料单隐藏金额并阻止旧版误勾',async t=>{
  const {call,pin}=await room(t)
  const main='owner_taoxianju_main',east='owner_taoxianju_east'
  const login=async(accountId,pin)=>({authorization:'Bearer '+(await call('auth/login',{accountId,pin})).token})
  const a=await login(main,pin),b=await login(east,String(Number(pin)+1))
  await call('ledger',null,401)
  const date=new Date().toISOString().slice(0,10)
  const entry={date,amount:12.34,type:'expense',itemName:'藕片'}
  await call('voice/commit',{items:[{...entry,accountId:east}]},403,a)
  await call('voice/commit',{items:[{...entry,date:'2026-02-30'}]},400,a)
  await call('voice/commit',{items:[{...entry,amount:'Infinity'}]},400,a)
  const count=async owner=>(await call('ledger',null,200,owner)).count
  const before=await count(a),other=await count(b)
  const hdr={...a,'idempotency-key':'voice-try'}
  const r=await call('voice/commit',{items:[entry]},201,hdr)
  assert.deepEqual((await call('voice/commit',{items:[entry]},201,hdr)).entries,r.entries)
  await call('voice/commit',{items:[{...entry,amount:100}]},409,hdr)
  assert.equal(await count(a),before+1)
  assert.equal(await count(b),other)
  const ingredientId='fresh_noodles'
  const publish=(who,finalQty)=>call('prep-sheet/publish',{targetDate:date,items:[{ingredientId,finalQty}]},200,who)
  const {shareKey}=await publish(a,12)
  const peer=await publish(b,5)
  assert.notEqual(peer.shareKey,shareKey)
  const k={'x-prep-key':shareKey}
  const read=async()=> (await call('prep-sheet',null,200,k)).items.find(x=>x.ingredientId===ingredientId)
  assert.equal((await read()).quantity,12)
  await call('prep-sheet',null,403,{'x-prep-key':shareKey+'a'})
  await call('prep-sheet/check',{ingredientId,checked:true,expectedQty:12},200,k)
  await publish(a,14)
  assert.deepEqual([(await read()).quantity,(await read()).prepared],[14,12])
  assert.doesNotMatch(JSON.stringify(await read()),/amount|revenue|accountId|[¥￥]/)
  await call('prep-sheet/check',{ingredientId,checked:true,expectedQty:12},409,k)
})

test('店主调整与撤回在多端同步，自动更新不覆盖手调，数量变化保留已备进度',async t=>{
  const {call,pin}=await room(t)
  const login=await call('auth/login',{accountId:'owner_taoxianju_main',pin})
  const h={authorization:'Bearer '+login.token}
  const targetDate=new Date(Date.now()+86400000).toISOString().slice(0,10)
  const ingredientId='fresh_noodles'
  const read=async()=>(await call('prep-advice?targetDate='+targetDate,undefined,200,h))
    .recommendations.find(x=>x.ingredientId===ingredientId)
  const publish=(selection,finalQty,expectedManual,status=200)=>call('prep-sheet/publish',{
    targetDate,items:[{ingredientId,selection,finalQty,expectedManual}]
  },status,h)
  const find=sheet=>sheet.items.find(x=>x.ingredientId===ingredientId)
  const baseline=await read()
  assert.equal(baseline.manualQty,null)
  const sheet=await publish('manual',219,null)
  const k={'x-prep-key':sheet.shareKey}
  await call('prep-sheet/check',{ingredientId,checked:true,expectedQty:219},200,k)
  assert.equal((await read()).manualQty,219)
  const recalculated=await publish('auto',baseline.recommendedQty,null)
  assert.equal(find(recalculated).quantity,219)
  assert.equal(find(recalculated).checked,true)
  const increase=await publish('manual',222,219)
  assert.equal(find(increase).checked,false)
  assert.equal(find(increase).prepared,219)
  await publish('manual',200,219,409)
  await publish('clear',baseline.recommendedQty,219,409)
  await publish('manual',-1,222,400)
  await publish('bad',222,222,400)
  assert.equal((await read()).manualQty,222)
  await publish('clear',baseline.recommendedQty,222)
  assert.equal((await read()).manualQty,null)
  const fresh=await publish('auto',baseline.recommendedQty,219)
  assert.equal(find(fresh).quantity,baseline.recommendedQty)
  assert.equal((await publish('auto',baseline.recommendedQty,null)).updatedAt,fresh.updatedAt)
  await call('prep-advice?targetDate=2026-02-30',undefined,400,h)
})

test('备料仅取目标日前近三十个有销售记录的日期，无销量不凭空设保底量',async()=>{
  const {buildPrepAdvice}=await import('../src/analytics.mjs')
  const targetDate='2026-11-06'
  const revenue=(date,quantity)=>({type:'revenue',date,itemId:'reganmian',channel:'堂食',quantity})
  const prep=entries=>buildPrepAdvice({entries},{targetDate,weather:'rainy'})
  const excluded=[revenue(targetDate,3000),revenue('2026-11-07',9000),{...revenue('2026-11-03',42),type:'expense'}]
  const empty=prep(excluded)
  assert.equal(empty.factors.historyDaysAnalyzed,0)
  assert.equal(empty.factors.canTrend,false)
  assert.ok(empty.recommendations.every(r=>r.recommendedQty===0))
  const sparse=prep([...excluded,revenue('2026-11-02',3)])
  assert.equal(sparse.factors.historyDaysAnalyzed,1)
  assert.equal(sparse.factors.canTrend,false)
  assert.equal(sparse.recommendations.find(x=>x.ingredientId==='takeaway_boxes').recommendedQty,0)
  const days=Array.from({length:30},(_,i)=>revenue(new Date(Date.UTC(2026,9,i+1)).toISOString().slice(0,10),20))
  const current=prep([...excluded,...days,revenue('2026-08-01',10000)])
  assert.equal(current.factors.historyDaysAnalyzed,30)
  assert.deepEqual(current.recommendations,prep(days).recommendations)
})

