import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createApp} from '../server.mjs'
import {ask} from '../lib/agent.mjs'
import {templates} from '../lib/generator.mjs'
import {stockOf,saleView} from '../lib/inventory.mjs'

async function market(t){
  const dataDir=mkdtempSync(join(tmpdir(),'market-flow-'))
  const start=()=>createApp({dataDir,ip:null,ai:null})
  let app=start()
  const server=createServer((req,res)=>app(req,res))
  t.after(()=>{server.close();rmSync(dataDir,{recursive:true,force:true})})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const root='http://127.0.0.1:'+server.address().port+'/saig26/run/30/~stock/api/'
  async function call(path,body,headers={},method=body==null?'GET':'POST'){
    const result=await fetch(root+path,{method,headers:{'content-type':'application/json',...headers},
      body:body==null?undefined:JSON.stringify(body)})
    const data=result.headers.get('content-type').includes('json')?await result.json():Buffer.from(await result.arrayBuffer())
    return {code:result.status,data}
  }
  const day=async()=> (await call('booth/day?shopSlug=nihuo')).data
  const first=(await day()).inventory[0]
  const spec={name:first.name,spec:first.spec,shopSlug:'nihuo'}
  const reserve={nickname:'小棠',slot:'下午四点',itemName:first.name,spec:first.spec,quantity:2,expectedPrice:first.price}
  const movement={...spec,kind:'count',quantity:3,expectedHeld:0,expectedOnHand:null}
  return {call,day,first,spec,reserve,movement,restart:()=>{app=start()}}
}
const customer=(key,op)=>({'x-actor-role':'customer','x-pickup-key':key.repeat(32),'idempotency-key':op})
const id=key=>({'idempotency-key':key})
const stock='booth/stock',pickup='shops/nihuo/intents'

test('盘点和预约各自幂等，争抢尾货时只锁定一笔，取消立即释放，顾客凭据隔离',async t=>{
  const {call,day,reserve,movement,restart}=await market(t)
  assert.equal((await call(stock,movement,customer('a','unauthorized'))).code,403)
  assert.equal((await call('booth/day?shopSlug=nihuo',null,customer('b','private'))).code,403)
  const counts=await Promise.all([1,2].map(()=>call(stock,movement,id('count'))))
  assert.deepEqual(counts.map(x=>x.code),[200,200])
  assert.equal((await call(stock,{...movement,quantity:9},id('count'))).code,409)
  assert.equal((await day()).movements.length,1)
  const keys=[customer('a','same'),customer('b','same')]
  const holds=await Promise.all(keys.map(key=>call(pickup,reserve,key)))
  assert.deepEqual(holds.map(x=>x.code).sort(),[201,409])
  const i=holds.findIndex(r=>r.code===201)
  const entry=holds[i].data.intent
  assert.ok(!('customerHash' in entry)&&!('digest' in entry)&&!('once' in entry))
  assert.equal((await day()).inventory[0].quantity,1)
  assert.equal((await call(pickup,null,keys[1-i])).data.intents.length,0)
  assert.equal((await call(pickup,null,keys[i])).data.intents[0].id,entry.id)
  restart()
  assert.equal((await call(pickup,reserve,keys[i])).data.intent.id,entry.id)
  assert.equal((await call(stock,{...movement,expectedOnHand:3},id('stale'))).code,409)
  assert.equal((await call(stock,{...movement,quantity:1,expectedOnHand:3,expectedHeld:2},id('lowcount'))).code,409)
  const path=pickup+'/'+entry.id
  assert.equal((await call(path,{status:'cancelled'},keys[i],'PATCH')).code,403)
  assert.equal((await call(path,{status:'cancelled'},id('vendor-cancel'),'PATCH')).code,200)
  const book=await day()
  assert.equal(book.inventory[0].quantity,3)
  assert.equal(book.summary.netYuan,0)
  assert.equal((await call(path,{status:'picked'},id('late'),'PATCH')).code,409)
})

test('提货收款、现场出售、实点差额和导出逐笔一致，重启重试不重复计收',async t=>{
  const {call,day,first,spec,reserve,movement,restart}=await market(t)
  await call(stock,{...movement,quantity:8},id('count'))
  const appointment=(await call(pickup,reserve,customer('c','reserve'))).data.intent
  const path=pickup+'/'+appointment.id
  await call(path,{status:'ready'},id('ready'),'PATCH')
  const good={status:'picked',received:true,paidCents:200*first.price}
  assert.equal((await call(path,{...good,paidCents:1},id('wrong'),'PATCH')).code,409)
  assert.equal((await day()).inventory[0].held,2)
  const q=await call('shops/nihuo/ask',{question:'粗陶咖啡杯现在还有多少库存，价格多少'})
  assert.match(q.data.answer,/可售 6 件/)
  assert.ok(q.data.answer.includes(first.price+' 元'))
  assert.deepEqual(q.data.sources.map(x=>x.field),['products.0.price','products.0.quantity'])
  assert.equal((await call(path,good,id('pay'),'PATCH')).code,200)
  assert.equal((await call('shops/nihuo',{...spec,price:first.price+1,expectedPrice:first.price+3},{},'PATCH')).code,409)
  const sale={...spec,kind:'sale',quantity:3,expectedOnHand:6,expectedHeld:0,expectedPrice:first.price}
  assert.equal((await call(stock,{...sale,expectedPrice:1},id('oldprice'))).code,409)
  assert.equal((await call(stock,sale,id('sale'))).code,200)
  assert.equal((await call(stock,sale,id('unsynced'))).code,409)
  const income=first.price*5
  assert.equal((await call(stock,{kind:'close',shopSlug:'nihuo',actualYuan:income-0.25},id('close'))).code,200)
  restart()
  await call(path,good,id('pay'),'PATCH')
  await call(stock,sale,id('sale'))
  const book=await day()
  assert.equal(book.entries.length,2)
  assert.deepEqual([book.inventory[0].onHand,book.inventory[0].held,book.inventory[0].quantity],[3,0,3])
  assert.equal(book.summary.incomeYuan,income)
  assert.equal(book.differenceYuan,-0.25)
  const csv=(await call('export/booth-day.csv?shopSlug=nihuo')).data
  assert.equal(csv.subarray(0,3).toString('hex'),'efbbbf')
  assert.match(csv.toString(),/差额.*-0\.25/)
})

test('同名商品分摊位核算，未盘点时只回答已知价格，未知数量不推测',()=>{
  const s=templates[0],p=s.products[0]
  const a=ask(s,'现在还有多少库存，价格多少')
  assert.match(a.answer,/尚未盘点/)
  assert.ok(!a.sources.some(x=>x.field.endsWith('.quantity')))
  const at=new Date().toISOString()
  const events=[{shopSlug:s.slug,name:p.name,spec:p.spec,delta:6}]
  const intentions=[{shopSlug:'other',itemName:p.name,spec:p.spec,status:'pending',quantity:2,createdAt:at}]
  assert.equal(stockOf(s,events,intentions)[0].quantity,6)
  assert.match(ask(saleView(s,events,intentions),'粗陶咖啡杯库存和价格呢').answer,/可售 6 件/)
})
