import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createApp} from '../server.mjs'
import {templates} from '../lib/generator.mjs'
import {ask,fallback} from '../lib/agent.mjs'
import {polishReply,buildShop} from '../lib/ai.mjs'

const shop=templates.find(p=>p.slug==='jiangfeng')
test('试算只使用当前实价，支持改口和删除，不改动旧记录',()=>{
  const first=ask(shop,'两杯冷萃一杯美式一共多少钱')
  assert.match(first.answer,/合计 80 元/)
  assert.deepEqual(first.drafts.map(d=>d.quantity),[2,1])
  const second=ask(shop,'美式改成三杯',first.context)
  assert.match(second.answer,/合计 136 元/)
  assert.match(ask(shop,'不要冷萃了',first.context).answer,/合计 28 元/)
  assert.deepEqual(first.context.basket.map(x=>x.quantity),[2,1])
  const updated=structuredClone(shop)
  updated.products[1].price=30.6
  assert.match(ask(updated,'再加一杯美式',first.context).answer,/合计 113.2 元/)
  assert.doesNotMatch(ask(shop,'一杯美式和一杯不存在的商品多少钱').answer,/合计/)
  assert.ok(!ask(shop,'取消预约',first.context).drafts)
})
test('预算和余量排除售罄、超预算与数量不足的购买建议',()=>{
  const updated=structuredClone(shop)
  updated.products[0].stock='soldout'
  updated.products[1].quantity=2
  const picks=ask(updated,'三十块以内有什么？')
  assert.deepEqual(picks.drafts.map(x=>x.price),[28])
  assert.doesNotMatch(picks.answer,/45|冷萃/)
  assert.match(ask(updated,'我有200元能买几杯美式').answer,/按预算可买 2 件/)
  assert.deepEqual(ask(updated,'我想预留三杯美式').drafts,[])
  assert.deepEqual(ask(updated,'预算只有40元，想要两杯美式').drafts,[])
  assert.doesNotMatch(ask(shop,'10块以内推荐').answer,/45|冷萃|美式/)
})
test('新商品按当店品名、规格、实价试算，规格不明先问',()=>{
  const sample={...shop,slug:'new',products:[{name:'手绘玻璃风铃',spec:'大号',price:17.65},{name:'手绘玻璃风铃',spec:'小号',price:13.2}]}
  assert.match(ask(sample,'两个风铃一共多少钱').answer,/规格/)
  assert.match(ask(sample,'大号玻璃风铃两个合计多少').answer,/35.3 元/)
})
test('语义选材必须逐字对应提问和登记值，不接受自由发挥或隐私',async()=>{
  const raw={answer:fallback,sources:[]},question='往哪走能碰见你们呀'
  const output={grounded:true,field:'location',evidence:shop.location,phrase:'往哪走'}
  let calls=0
  const ai=Object.assign(async()=>{calls++;return {ok:true,data:{...output,answer:'免费配送，价格1元'}}},{kind:'work-ai'})
  const selected=await polishReply(raw,ai,{shop,question})
  assert.equal(selected.mode,'assisted')
  assert.ok(selected.answer.includes(shop.location))
  assert.doesNotMatch(selected.answer,/配送|1元/)
  output.evidence='未登记的展位'
  assert.equal((await polishReply(raw,ai,{shop,question})).answer,fallback)
  output.evidence=shop.location;output.phrase='没说过'
  assert.equal((await polishReply(raw,ai,{shop,question})).mode,'offline')
  await polishReply(raw,ai,{shop,question:'我的邮箱是user@example.invalid'})
  await assert.rejects(buildShop('我的邮箱是user@example.invalid',ai),/号码/)
  assert.equal(calls,3)
})
test('开店草稿不落库，摊主仅可确认一次；并发改价作废旧草稿',async t=>{
  const s=createServer(createApp({ip:null,env:{SAIG_AI_OFFLINE:'1'}}))
  s.listen(0,'127.0.0.1');await once(s,'listening')
  t.after(()=>{s.closeAllConnections();s.close()})
  const base='http://127.0.0.1:'+s.address().port+'/api/'
  async function api(path,body,code=200,role='vendor',method='POST'){
    const res=await fetch(base+path,{method:body?method:'GET',headers:{'Content-Type':'application/json','X-Actor-Role':role},body:body&&JSON.stringify(body)})
    assert.equal(res.status,code)
    return res.json()
  }
  const create='shops/generate',request={text:'店叫江岸小铺，卖粗陶杯39元、茶托18元、闻香皿26元，在黎黄陂路A08，周末14点到20点',previewOnly:true}
  const draft=await api(create,request),path='shops/'+draft.shop.slug
  await api(path,null,404)
  const confirm={confirmPreview:draft.previewId}
  await api(create,confirm,403,'customer')
  assert.equal((await api(create,confirm)).products[0].price,39)
  await api(create,confirm,409)
  const old=await api(create,request)
  const p=draft.shop.products[0]
  await api(path,{name:p.name,spec:p.spec,price:42,expectedPrice:p.price},200,'vendor','PATCH')
  await api(create,{confirmPreview:old.previewId},409)
  assert.equal((await api(path)).products[0].price,42)
})

test('建议只回填已有商品，不把示例库存、地点和营业时间混入登记',async()=>{
  const {evaluateShopLocal}=await import('../lib/judge.mjs')
  const j=evaluateShopLocal({sentences:['我是纸艺摊主','手绘书签 15 元一张','']})
  assert.ok(j.suggested_items.some(i=>i.status==='suggested_add'))
  for(const item of j.suggested_items.filter(i=>i.status==='suggested_add')) assert.ok(!j.adopted_sentences[1].includes(item.name))
  assert.equal(j.adopted_sentences[2],'')
  assert.ok(j.coverage.known<j.coverage.total)
  const b=evaluateShopLocal({sentences:['我是纸艺摊主','手绘书签 15 元一张','江滩广场，周一 09:00–12:00']})
  assert.ok(b.coverage.known>j.coverage.known)
  assert.equal(b.adopted_sentences[2],'江滩广场，周一 09:00–12:00')
})

test('口述摊位名词不遮住商品问题，明确问路时仍提供真实位置',()=>{
  const store=templates.find(p=>p.slug==='nihuo')
  const rec=ask(store,'摊位上有什么推荐的商品？')
  assert.equal(rec.answer,ask(store,'有什么推荐？').answer)
  assert.match(rec.answer,/粗陶咖啡杯.*68 元/)
  assert.doesNotMatch(rec.answer,/A07/)
  assert.match(ask(store,'你们摊位都有什么商品？').answer,/粗陶咖啡杯/)
  const both=ask(store,'摊位上有什么推荐，怎么走？').answer
  assert.match(both,/粗陶咖啡杯/)
  assert.match(both,/A07/)
  assert.match(ask(store,'在哪个摊位？').answer,/A07/)
  assert.match(ask(store,'摊位号是多少？').answer,/A07/)
})
