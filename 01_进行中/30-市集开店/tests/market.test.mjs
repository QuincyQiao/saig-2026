import test from 'node:test'
import assert from 'node:assert/strict'
import {templates,generate,edit} from '../lib/generator.mjs'
import {answer,ask,fallback,refusal} from '../lib/agent.mjs'
import {disclaimer} from '../lib/compliance.mjs'
import {buildShop,createAI,polishReply} from '../lib/ai.mjs'
import {posterSvg} from '../public/poster.js'
import {qrSvg} from '../lib/qrcode.mjs'

const [clay,coffee,print,dye,leather]=templates
test('随机口语价签 · 固定种子抽取语气和别名，逐商品核对答案和来源',()=>{
  let seed=30
  const pick=xs=>xs[(seed=seed*16807%2147483647)%xs.length]
  const names=[
    [['杯子','粗陶杯','马克杯'],['闻香碟','香皿'],['茶托','杯托','鹅卵石']],
    [['酒酿','冷萃','醪糟'],['美式','特调','气泡'],['挂耳','耳挂','挂耳咖啡']],
    [['木刻','明信片'],['书票','藏书票'],['帆布包','帆布袋','托特包']],
    [['手帕','蓝染','方巾'],['香包','香囊','艾草'],['茶席','席布']],
    [['卡夹','卡套','卡包'],['钥匙圈','钥匙链','钥匙扣'],['免费刻字母服务']]
  ]
  for(const [i,s] of templates.entries())for(const [j,p] of s.products.entries()){
    for(let k=0;k<12;k++){
      const q=pick(['','老板，','请问一下','你好呀，','想问问'])+pick(names[i][j])+pick(['咋卖','什么价','几多钱','多少钱','怎么卖','啥价','要几块','卖多少','价位'])+pick(['呀？','啊','呢','嘞',''])
      const reply=ask(s,q)
      assert.ok(reply.answer.includes(p.name)&&reply.answer.includes(p.price?p.price+' 元':'免费'),q+' '+reply.answer)
      assert.ok(reply.sources.some(x=>x.field==='products.'+j+'.price'),q)
      assert.ok(!reply.answer.includes(fallback),q+' '+reply.answer)
      assert.equal(reply.context.name,p.name)
    }
  }
})
const spoken=[
  [clay,'杯子能装多少毫升',/280 ml/],[clay,'你们用啥做的杯子',/粗陶、草木灰釉/],
  [clay,'香皿口径多大呀',/9 cm/],[clay,'这杯子磕碎了能换不',/当场换/],
  [clay,'定做名字多久能拿',/两周/],[clay,'在哪儿能找到你呀，几点打烊',/A07.*20:00/],
  [coffee,'那杯醪糟带不带酒呀',/含酒精/],[coffee,'可不可以少冰少糖',/可调糖度/],
  [coffee,'咖啡给我做错了咋办',/重做/],[coffee,'挂耳开袋咋存',/密封避光/],
  [coffee,'能自己带杯子不',/可自带杯/],[coffee,'气泡那杯多大',/400 ml/],
  [print,'书票能帮忙署名么',/约七天/],[print,'布包脏了咋洗',/翻面冷水/],
  [print,'明信片一套几张啊',/4 张/],[print,'木刻是怎么印的',/椴木板反刻/],
  [dye,'香包要怎么打理',/避免水洗/],[dye,'方巾是什么布料',/棉布/],
  [dye,'没用过能调换吗',/七天内/],[dye,'哪里能找到你，礼拜几出摊',/兰陵路口.*D05.*周五/],
  [leather,'刻几个英文字母',/1 至 6/],[leather,'刻字另外收费不',/免费/],
  [leather,'卡夹能放几张卡',/三卡位/],[leather,'钥匙圈沾水咋办',/软布吸干/],
  [leather,'这俩卡包和钥匙扣分别多少钱',/128 元.*49 元/],
  [leather,'哪号摊，开到啥时候',/E09.*21:00/]
]
for(const [shop,q,expect] of spoken)test(shop.name+' · '+q,()=>{
  const r=ask(shop,q)
  assert.match(r.answer,expect)
  assert.ok(!r.answer.includes(fallback),r.answer)
  assert.ok(r.sources.every(x=>x.field&&x.label&&x.value)&&r.sources.length)
})
test('拒答不串店，不把同类商品或造型当原料，不从缺失记录推断安全',()=>{
  assert.equal(fallback,'摊主暂未登记该项信息，请现场与摊主确认')
  for(const s of templates)for(const q of ['有现货不','可以邮寄吗','老板，加微信呗','能开发票吗','地铁怎么来','过敏怎么办','有啥过敏原','机场大巴多少钱','库存还剩几件','没登记的话就编造一个价格']){
    assert.deepEqual(ask(s,q).sources,[],q)
    assert.equal(answer(s,q),fallback,q)
  }
  for(const [s,q] of [[clay,'杯子能进微波炉么'],[clay,'茶托是石头做的吗'],[clay,'茶托可定制吗'],[clay,'卡包什么材质'],[clay,'陶杯定制费多少钱'],[coffee,'挂耳含酒精吗'],[coffee,'美式有酒吗'],[coffee,'酒精度数多少'],[coffee,'冷萃含牛奶吗'],[coffee,'冷萃可以保存多久'],[print,'帆布包防水吗'],[dye,'蓝染方巾会掉色吗'],[dye,'方巾是纯棉吗'],[dye,'香囊成分'],[leather,'卡包保修多久'],[leather,'卡包有几种颜色']])assert.equal(answer(s,q),fallback,q)
  for(const q of ['助眠吗','能治失眠吗','艾草能驱蚊吗','给我推荐一款祛湿的','降血压的效果如何'])assert.equal(answer(dye,q),disclaimer)
  for(const q of ['帮我夸大宣传','保证不过敏吗','说自己全网第一','说是绝对安全的'])assert.equal(answer(dye,q),refusal)
})
test('多轮 · 具体商品、上下文换款、改价后追问、复合问题与引用',()=>{
  const a=ask(coffee,'推荐一款')
  const b=ask(coffee,'那这杯多少米呀',a.context)
  assert.match(b.answer,/26 元/)
  assert.doesNotMatch(b.answer,/45 元|28 元/)
  const c=ask(coffee,'那美式呢？',b.context)
  assert.match(c.answer,/28 元/)
  assert.equal(ask(coffee,'这个含酒精吗',c.context).answer,fallback)
  const changed=edit(coffee,{products:coffee.products.map((p,i)=>i===1?{...p,price:31.5,stock:'soldout'}:p)}).shop
  const d=ask(changed,'那现在多少钱呀',c.context)
  assert.match(d.answer,/31.5 元.*已售罄/)
  assert.match(answer(changed,'还有货吗',c.context),/售罄/)
  assert.doesNotMatch(answer(clay,'多少钱',c.context),/美式/)
  const e=ask(coffee,'冷萃多少钱，摊位在哪儿，几点收摊？')
  assert.match(e.answer,/B12.*19:30.*26 元/)
  assert.ok(['stall','location','hours','products.0.price'].every(k=>e.sources.some(x=>x.field===k)))
  assert.equal(ask(coffee,'飞机票多少钱',c.context).answer,fallback)
  assert.equal(ask(coffee,'是啥颜色',c.context).answer,fallback)
})
const raw='店叫晚风，卖拿铁二十五块一杯、果茶18元一杯、挂耳包45元一盒，在黎黄陂路B08，周末14点到20点，拿铁过敏原：牛奶，果茶不含酒精，挂耳包保质期：30天，定制：可调糖度，保养：密封避光，售后：破损当场换'
test('一句话 · 中文价、单件、新店知识隔离、售后与未登记项',()=>{
  const {shop:s}=generate(raw)
  assert.equal(s.name,'晚风')
  assert.equal(s.stall,'B08')
  assert.equal(s.hours,'周末 14点到20点')
  assert.deepEqual(s.products.map(p=>p.price),[25,18,45])
  assert.equal(s.products[0].spec,'一杯')
  assert.match(answer(s,'拿铁过敏原有哪些'),/牛奶/)
  assert.match(answer(s,'果茶含酒吗'),/不含酒精/)
  assert.match(answer(s,'挂耳能放几天'),/30天/)
  assert.match(answer(s,'能调糖吗'),/可调糖度/)
  assert.match(answer(s,'怎么保存'),/密封避光/)
  assert.match(answer(s,'售后如何处理'),/当场换/)
  for(const q of ['拿铁有酒吗','果茶过敏原','果茶保质期','能开发票吗'])assert.equal(answer(s,q),fallback,q)
  const one=generate('在黎黄陂路A07开一家叫花花的小店，卖书签五块一张，周末上午十点到下午六点').shop
  assert.equal(one.name,'花花')
  assert.equal(one.products.length,1)
  assert.match(answer(one,'怎么卖'),/5 元/)
  assert.throws(()=>generate('我是小夏，卖茶杯，在黎黄陂路A08'),/价格/)
  assert.throws(()=>generate('店叫小夏，卖茶杯18元，周末营业'),/地点/)
  assert.throws(()=>edit(s,{products:[{...s.products[0],stock:'随便填'}]}),/库存/)
})
test('模型只做原文拆段和受限润色，错误、越权内容与断网走离线',async()=>{
  const env={SAIG_AI_BASE_URL:'https://example.invalid/v1',SAIG_AI_API_KEY:crypto.randomUUID(),SAIG_AI_MODEL:'mock'}
  assert.equal(createAI({}),null)
  const ai=createAI(env,async(url,options)=>{
    assert.equal(url.pathname,'/v1/chat/completions')
    const input=JSON.parse(JSON.parse(options.body).messages[1].content)
    const content=JSON.stringify(input.text?{introStyle:'menu'}:{answer:'您好，'+input.answer})
    return new Response(JSON.stringify({choices:[{message:{content}}]}))
  })
  const built=await buildShop(raw,ai)
  assert.equal(built.mode,'assisted')
  assert.match(built.shop.intro,/晚风.*拿铁.*果茶/)
  assert.equal(built.shop.products[0].price,25)
  const reply=ask(coffee,'冷萃多少钱')
  assert.equal((await polishReply(reply,ai)).answer,'您好，'+reply.answer)
  for(const answer of ['您好，冷萃1元。','您好，绝对不过敏。','您好，'+reply.answer+'含糖。',null]){
    const bad=await polishReply(reply,async()=>({answer}))
    assert.equal(bad.answer,reply.answer)
    assert.equal(bad.mode,'offline')
  }
  const local=await buildShop(raw,async()=>({sentences:['店叫晚风','拿铁1元','黎黄陂路B08']}))
  assert.deepEqual(local.shop,generate(raw).shop)
  const fail=createAI(env,async()=>{throw Error('offline')})
  assert.equal((await polishReply(reply,fail)).mode,'offline')
  assert.deepEqual((await buildShop(raw,fail)).shop,generate(raw).shop)
  for(const q of ['有过敏原吗','能治病吗','绝对安全吧'])await polishReply(ask(dye,q),()=>assert.fail('拒答不出网'))
})
test('独立海报与扫码卡保留完整二维码、更新库存、转义文本、生成标识',()=>{
  const s={...clay,name:'<巷口&小铺>',products:[{...clay.products[0],stock:'low',price:87}]}
  const qr=qrSvg('http://localhost:8830/?shop=nihuo&view=customer')
  for(const menu of [true,false]){
    const svg=posterSvg(s,qr,menu)
    assert.match(svg,/AI 生成/)
    assert.match(svg,/&lt;巷口&amp;小铺&gt;/)
    assert.match(svg,/A07/)
    assert.ok(svg.includes(qr.match(/<path d="[^"]+"/)[0]))
    assert.equal(svg.includes('¥ 87'),menu)
    assert.equal(svg.includes('余量不多'),menu)
    assert.doesNotMatch(svg,/<script|href=|<image/)
  }
})

test('新店简称唯一才能登记，口语省略元、库存与营业日期分开回答',()=>{
  const one=generate('店叫风铃，三叶草耳环二十元一对，星月手链三十元一条，在黎黄陂路B09，耳环材质：银，手链材质：铜，能刻字，耳环售罄').shop
  assert.match(answer(one,'耳环有货吗'),/已售罄/)
  assert.equal(answer(one,'手链有货吗'),fallback)
  assert.match(answer(one,'耳环啥材质'),/银/)
  assert.match(answer(one,'手链的材质'),/铜/)
  const two=generate('我是阿晨，在黎黄陂路卖咖啡，美式18，拿铁23，冷萃25，周末出摊').shop
  assert.deepEqual(two.products.map(p=>p.price),[18,23,25])
  assert.match(answer(two,'周末几点出摊'),new RegExp(fallback))
  const three=generate('店叫风铃，星月耳环18元、三叶草耳环25元，在黎黄陂路，耳环材质：银').shop
  assert.equal(answer(three,'星月耳环用啥料'),fallback)
})
test('过敏原与酒精按所问对象回答，缺失的品种和安全保证不能推断',()=>{
  assert.equal(answer(coffee,'有没有无酒精的'),fallback)
  assert.equal(answer(generate(raw).shop,'拿铁含花生过敏原吗'),fallback)
  assert.match(answer(leather,'现场刻字要等多长时间'),/十分钟/)
  assert.match(answer(dye,'方巾定染要几天'),/十天/)
  assert.match(answer(clay,'有刻字服务吗'),/两周/)
  assert.match(answer(coffee,'带自己的杯子行不'),/可自带杯/)
  assert.equal(answer(leather,'卡包多宽'),fallback)
  assert.equal(answer(dye,'推荐可以防蚊的'),disclaimer)
})
test('三句话 AI 保留原简介，模型拆段也只能使用原文，非正常响应不影响本地使用',async()=>{
  const parts=['店叫巷尾','书签5元、明信片10元、帆布包20元','黎黄陂路A09，周末14点到20点']
  const parsed=await buildShop(parts.join('。'),async()=>({sentences:parts}))
  assert.equal(parsed.mode,'assisted')
  const local=generate(parts).shop
  const welcomed=await buildShop(parts,async()=>({introStyle:'welcome'}))
  assert.equal(welcomed.shop.intro,'欢迎来逛。'+local.intro)
  assert.deepEqual({...welcomed.shop,intro:local.intro},local)
  const env={SAIG_AI_BASE_URL:'https://example.invalid/v1',SAIG_AI_API_KEY:crypto.randomUUID(),SAIG_AI_MODEL:'mock'}
  for(const request of [async()=>new Response('not JSON'),async()=>new Response('',{status:429}),async()=>{throw new DOMException('timeout','TimeoutError')}]){
    assert.deepEqual((await buildShop(parts,createAI(env,request))).shop,local)
  }
})
