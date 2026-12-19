import { batch, dbPath } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './http-fixture.mjs';
import {once} from 'node:events';
import {readFileSync, readdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {createStore} from '../lib/store.mjs';
import {createAI} from '../lib/ai-client.mjs';
import {createSeed,reviewSamples} from '../lib/seed.mjs';
import {classifyReview} from '../lib/review-engine.mjs';
import {getItemAllergens,recommend} from '../lib/dietary-solver.mjs';
import {parseVoice} from '../lib/kitchen-forecast.mjs';
import {loyaltyStats} from '../lib/loyalty-engine.mjs';
import {audit,shopDate} from '../lib/compliance.mjs';

const meal=(qty=1,extra={})=>({tableNo:'A1',diningType:'dine_in',items:[{itemId:'yuzi-zhajiang',qty}],...extra});
const month=Number(shopDate().slice(5,7));
function schema(judge) {
  assert.equal(judge.ok,true);
  for (const key of ['decision','verdict_label','reasoning','suggested_action','model_source']) assert.ok(judge[key]?.length,key);
  for (const key of ['risk_flags','evidence']) assert.ok(Array.isArray(judge[key]));
  assert.ok(judge.evidence.length && judge.confidence>=0 && judge.confidence<=1);
  assert.ok(Number.isFinite(judge.latency_ms) && judge.latency_ms>=0);
  assert.equal(typeof judge.auto_executed,'boolean');
  assert.equal(typeof judge.needs_human_review,'boolean');
}

test('health、长连接 SSE、事务顺序、失败不广播及客户隐私',async t=>{
  const app=fixture(t);
  const h=await app.get('health');
  assert.deepEqual([h.ok,h.suite,h.service,h.version,h.revision],[true,'T03','taoxianju-os','1.0.0',0]);
  assert.ok(h.counts.reviews>=50 && h.counts.menu>=10 && h.counts.members>0);
  const {stream,read}=app.events();
  t.after(()=>stream.destroy());
  if (!read().includes('connected')) await once(stream,'part');
  assert.match(read(),/text\/event-stream/);
  assert.match(read(),/event: connected/);
  const {order}=await app.post('orders',meal());
  await app.patch('orders/'+order.id+'/status',{status:'ready'});
  await app.patch('orders/'+order.id+'/status',{status:'preparing'},409);
  await app.post('ledger/voice',{transcript:'采购五花肉三斤花了六十元'},true);
  const events=[...read().matchAll(/event: update\ndata: (.+)\n/g)].map(m=>JSON.parse(m[1]));
  assert.deepEqual(events.map(e=>[e.revision,e.type]),[[1,'order.created'],[2,'order.status'],[3,'ledger.added']]);
  assert.ok(events.every(e=>e.ts&&e.summary));
  assert.doesNotMatch(read(),/五花肉|M1001|expense|amountCents|语音记账/);
  assert.equal((await app.get('state?table=A1')).myOrders[0].status,'ready');
  assert.equal((await app.get('state?table=A2')).myOrders.length,0);
});

test('角色默认最小权限，所有店长操作均有服务端守卫',async t=>{
  const {get,request}=fixture(t);
  for (const route of ['ai/override','ledger/voice','forecast/recalc','reviews/REV-001/draft','reviews/REV-001/publish',
    'posters/apply','posters/audit-copy','loyalty/recommend','loyalty/send']) {
    await request('POST',route,{},false,403);
  }
  for (const route of ['menu/egg','orders/any/status']) await request('PATCH',route,{},undefined,403);
  await request('PATCH','menu/egg?role=owner',{},false,403);
  await request('PATCH','menu/egg?role=customer',{},true,403);
  await get('posters',false,403);
  await get('../lib/store.mjs',undefined,404);
  await get('../data/runtime/store.json',undefined,404);
  const customer=await get('state?table=A1&memberId=M1001');
  assert.equal(customer.role,'customer');
  assert.equal(customer.activeMember.id,'M1001');
  assert.doesNotMatch(JSON.stringify(customer),/ledger|refUnitPrice|cost|expense|M1002|virtualPhone|birthdayMonth|draftReply|auditLogs|tasteNote|campaigns/i);
  const owner=await get('state?role=owner');
  assert.equal(owner.revision,0);
  for (const k of ['orders','kpis','ledger','reports','forecast','weather','reviews','reviewStats','posters','posterCopy','members','loyaltyStats','campaigns','auditLogs']) assert.ok(k in owner,k);
});

test('17 复合口语、售罄、改价和动态新过敏原',async t=>{
  const {post,patch}=fixture(t);
  const r=await post('recommend',{query:'两位老人，人均二十五元打包，花生和鸡蛋过敏，免香菜，不吃辣，开车不能喝酒'});
  schema(r.aiJudge);
  assert.equal(r.parsed.diners,2);
  assert.equal(r.parsed.budgetYuan,50);
  assert.equal(r.parsed.softPreferred,true);
  assert.equal(r.recommendation.boxQty,2);
  for (const key of ['peanut','egg','cilantro','spicy','alcohol']) assert.ok(r.parsed.avoided.includes(key),key);
  await patch('menu/yuzi-zhajiang',{soldOut:true});
  await patch('menu/xia-yuzi',{desc:'拌入花生酱和香菜'});
  const b=await post('recommend',{query:'鲜虾拌面，不能吃花生，打包，30元以内'});
  assert.ok(b.recommendation.items.length);
  assert.ok(b.recommendation.items.every(i=>!['yuzi-zhajiang','xia-yuzi'].includes(i.itemId)));
  await post('orders',meal(),false,409);
  await post('orders',meal(1,{dietaryAvoid:['花生'],items:[{itemId:'xia-yuzi',qty:1}]}),false,422);
  await patch('menu/yuzi-zhajiang',{soldOut:false,priceCents:1935});
  await post('orders',meal(1,{items:[{itemId:'yuzi-zhajiang',qty:1,unitPriceCents:1800}]}),false,409);
  const {order}=await post('orders',meal(2,{diningType:'takeout',totalCents:1}));
  assert.equal(order.totalCents,4070);
  assert.equal(order.paidCents,4070);
  await patch('menu/box',{soldOut:true});
  assert.deepEqual((await post('recommend',{query:'打包'})).recommendation.items,[]);
  await post('orders',meal(1,{diningType:'takeout'}),false,409);
});

test('17 枚举忌口组合与预算边界，逐款核价且零违规',()=>{
  const menu=createSeed().menu;
  const keys=['peanut','egg','cilantro','spicy','alcohol','seafood','pork','beef','soy','sesame','garlic','scallion','shrimp','fish'];
  menu.find(d=>d.id==='wonton').soldOut=true;
  let solved=0;
  for (let mask=0;mask<64;mask++) for (const budgetYuan of [0,12,24,26,38,60,90]) {
    const avoid=keys.filter((k,i)=>mask&(1<<(i%6)));
    const {recommendation:r}=recommend(menu,{query:'两人打包套餐，想喝米酒',avoid,budgetYuan});
    assert.ok(r.totalCents<=budgetYuan*100);
    let amount=0,boxes=0,mains=0;
    for (const line of r.items) {
      const item=menu.find(d=>d.id===line.itemId);
      assert.ok(!item.soldOut && !item.system);
      assert.ok(!getItemAllergens(item).some(k=>avoid.includes(k)));
      assert.equal(line.subtotalCents,item.priceCents*line.qty);
      amount+=line.subtotalCents;
      if (item.box) boxes+=line.qty;
      if (['noodle','wonton'].includes(item.category)) mains+=line.qty;
    }
    if (r.budgetFit) {solved++;assert.equal(mains,2);} else assert.equal(r.items.length,0);
    assert.equal(r.boxQty,boxes);
    assert.equal(r.totalCents,amount+boxes*100);
  }
  assert.ok(solved>50);
});

test('17 → 18 → 21 单笔实收、积分跨档、优惠、备料与重载',async t=>{
  const app=fixture(t);
  const before=await app.state();
  const order1=await app.post('orders',meal(2,{memberId:'M1001'}));
  assert.equal(order1.memberUpdate.pointsEarned,36);
  const coupon=order1.memberUpdate.grantedCoupons[0];
  assert.equal(coupon.minSpend,20);
  const data=meal(2,{memberId:'M1001',couponId:coupon.id});
  const order2=await app.post('orders',data);
  assert.equal(order2.ticket.orderId,order2.order.id);
  assert.equal(order2.order.paidCents,3100);
  assert.equal(order2.memberUpdate.points,159);
  assert.ok(order2.forecastDelta.length>0);
  assert.doesNotMatch(JSON.stringify(order2.forecastDelta),/cost|price|qty/i);
  await app.post('orders',data,false,409);
  app.restart();
  const state=await app.state();
  assert.equal(state.revision,2);
  assert.equal(state.ledger[0].amountCents,3100);
  assert.equal(state.orders.length,2);
  assert.equal(state.reports.daily.revenueCents,6700);
  assert.equal(state.members[0].coupons[0].status,'used');
  assert.equal(state.forecast.liveOrderQty,4);
  assert.ok(state.forecast.items[0].requiredQty>before.forecast.items[0].requiredQty);
  assert.deepEqual(readdirSync(app.dir).sort(),['.session-secret','backups','enterprise.json','saig.sqlite','webhook-log.json']);
  assert.equal((await app.get('state?table=A1&memberId=M1002')).myOrders.length,0);
  assert.equal((await app.get('state?table=A1&memberId=M1001')).myOrders.length,2);
});

test('18 十二句口述，现价、数量单位、半斤、实收分摊与多笔收支',()=>{
  const menu=createSeed().menu;
  for (const [text,rev,exp,n] of [
    ['卖了三十八碗鱼籽炸酱面、十五碗热干面、二十杯酸梅汤，另外早上进货五花肉花了二百四、手工碱面一百二',1024,360,5],
    ['外卖出了二十二碗鱼籽炸酱面、十碗热干面，实收五百六十块',560,0,2],
    ['采购五花肉十五斤花了二百四十块，小葱三斤半花了十四块，打包盒两箱一百七',0,424,3],
    ['进了三十斤手工碱面四块五一斤，另外补了两盒鱼籽酱一百五十六块',0,291,2],
    ['卖了十二碗红烧牛肉面、十六份三鲜豆皮、八碗蛋酒、俩卤蛋',526,0,4],
    ['堂食走了二十五碗鱼籽炸酱面，外卖出了十八碗鱼籽炸酱面和十二杯酸梅汤',870,0,3],
    ['交了水电费三百八十块，又买了一桶纯芝麻酱一百二、食用油两桶一百三',0,630,3],
    ['买半斤香菜花了三块五，鸡蛋两板花了四十四块五',0,48,2],
    ['卖了四十碗热干面、十八碗红烧牛肉面、二十五份秘卤豆干，顺便进了六斤牛腩二百二十八块、三壶酸梅汤原浆八十四块',976,312,5],
    ['卖了十五碗热干面和六杯酸梅汤，晚上换了液化气花了九十五块',228,95,3],
    ['卖了五十二碗鱼籽炸酱面、三十碗热干面、三十五杯冰镇酸梅汤、二十个卤蛋，晚上临时补货打包盒一箱八十五块',1636,85,5],
    ['外卖出了三十碗鱼籽炸酱面、十六碗红烧牛肉面，紧急进货鲜面条二十斤九十块、小葱五斤十八块五',892,108.5,4]
  ]) {
    const r=parseVoice(text,menu);
    assert.deepEqual(r.unresolved,[],text);
    assert.deepEqual([r.ledgerSummary.revenueTotal,r.ledgerSummary.expenseTotal,r.entries.length],[rev,exp,n],text);
  }
});

test('18 纠错、单价波动、预览不落库、统计区间、天气与人工调整',async t=>{
  const app=fixture(t);
  const transcript='今天卖了三十碗鱼子炸江面，进了鲜面调20斤花了130元';
  const original=await app.state();
  assert.equal(original.forecast.historyDays,30);
  const preview=await app.post('ledger/voice',{transcript,previewOnly:true},true);
  assert.equal(preview.corrections.length,2);
  assert.equal(preview.alerts[0].unitPrice,6.5);
  assert.equal(preview.aiJudge.decision,'NEED_VERIFY');
  assert.equal((await app.state()).ledger.length,original.ledger.length);
  await app.patch('menu/yuzi-zhajiang',{priceCents:1900});
  const result=await app.post('ledger/voice',{transcript,previewOnly:false},true);
  assert.equal(result.entries[0].itemName,'招牌鱼籽炸酱面');
  assert.equal(result.entries[1].itemName,'手工碱面/鲜面条');
  assert.equal(result.reports.daily.netCents,44000);
  assert.equal(result.reports.weekly.netCents,original.reports.weekly.netCents+44000);
  assert.equal(result.forecast.voiceQty,30);
  assert.ok(result.forecast.items[0].requiredQty>original.forecast.items[0].requiredQty);
  const rainy=await app.post('forecast/recalc',{weather:'rainy',isWeekend:false},true);
  const hot=await app.post('forecast/recalc',{weather:'hot',isWeekend:true,overrides:{fresh_noodles:23}},true);
  schema(hot.aiJudge);
  assert.equal(hot.forecast.items[0].purchaseQty,23);
  assert.notEqual(hot.forecast.estimatedCost,rainy.forecast.estimatedCost);
  assert.ok(hot.forecast.items.every(i=>i.reason&&i.purchaseUnit));
  await app.post('ledger/voice',{transcript:'采购鲜面条二十斤'},true,422);
  await app.post('ledger/voice',{transcript,date:'2025-02-29'},true,400);
  await app.post('forecast/recalc',{weather:'hot',overrides:{fresh_noodles:-1}},true,400);
  const final=await app.state();
  assert.equal(final.forecast.items[0].qty,23);
  assert.equal(final.revision,4);
});

test('19 模拟评价原标注盲算，另测高星反讽与否定语境',t=>{
  const miss=reviewSamples.filter(([label,rating,content])=>classifyReview({content,rating}).sentiment!==label);
  t.diagnostic('匹配 '+(reviewSamples.length-miss.length)+' / '+reviewSamples.length);
  assert.ok(reviewSamples.length>=50 && 1-miss.length/reviewSamples.length>=0.92);
  for (const content of ['出餐可真快，等了两个小时才到。','真贴心，连酱都洒在袋子里。','谢谢老板帮我减肥，只有半碗。']) {
    const r=classifyReview({rating:5,content});
    assert.equal(r.sentiment,'negative');
    assert.equal(r.sarcasm,true);
  }
  assert.equal(classifyReview({rating:5,content:'汤没洒，面也没坨，包装很严实。'}).sentiment,'positive');
});

test('19 关联菜品、脱敏、店主确认和不可绕过的发布审查',async t=>{
  const {post,state}=fixture(t);
  const {order}=await post('orders',meal());
  const {review}=await post('reviews',{orderId:order.id,rating:5,author:'王小明',
    content:'可真快，等了一小时才到！我叫王小明，手机138 0013 8000，微信 txj_123abc，武汉市测试路88号，abc@example.org。'});
  assert.doesNotMatch(JSON.stringify(review),/小明|138|0013|8000|txj|测试路|example|draft|painPoints|urgentAlert/);
  assert.equal(review.dishesOrdered[0],'招牌鱼籽炸酱面');
  const path='reviews/'+review.id;
  const owner=await state();
  assert.equal(owner.reviews[0].urgentAlert,true);
  assert.equal(owner.reviews[0].attributedDish,review.dishesOrdered[0]);
  assert.ok(owner.reviews[0].painPoints.includes('出餐时效'));
  const draft=await post(path+'/draft',{tone:'warm'},true);
  schema(draft.aiJudge);
  assert.deepEqual(audit(draft.review.draftReply),[]);
  assert.match(draft.review.draftReply,/出锅|交接/);
  for (const ownerConfirmed of [false,undefined,'true',1]) await post(path+'/publish',{replyText:'收到',ownerConfirmed},true,400);
  for (const replyText of ['马上退款','这单免单','赔偿十元','删差评给红包','好评返现','刷好评','帮忙伪造评价',
    '武汉第 一','ＮＯ.１','最·正·宗','能降血糖','养胃','联系13800138000','微信 abc12345','送到武汉市测试路88号','abc@example.org']) {
    const r=await post(path+'/publish',{replyText,ownerConfirmed:true},true,422);
    assert.ok(r.violations.length,replyText);
  }
  assert.equal((await state()).reviews[0].status,'pending');
  const published=await post(path+'/publish',{replyText:draft.review.draftReply,ownerConfirmed:true},true);
  assert.equal(published.review.status,'published');
  assert.ok(published.review.confirmedAt);
  assert.equal(published.review.urgentAlert,false);
  assert.equal((await state()).reviewStats.urgent,owner.reviewStats.urgent-1);
});

test('20 九张自包含矢量成品逐一检查角标、元数据、现价、印刷尺寸与比例',async t=>{
  const {get,patch}=fixture(t);
  const {posters}=await get('posters',true);
  assert.deepEqual(posters.map(p=>p.id),['poster-a2-1','poster-a2-2','menu-a3','xhs-1','xhs-2','xhs-3','xhs-4','xhs-5','xhs-6']);
  for (const [i,p] of posters.entries()) {
    const priceCents=3101+i;
    await patch('menu/'+p.highlightDishId,{priceCents});
    const svg=await get('posters/'+p.id+'/svg');
    assert.match(svg,/<text [^>]+>AI 辅助生成<\/text>/);
    assert.match(svg,/<metadata>.*AIGC.*ProduceID.*<\/metadata>/);
    assert.match(svg,/<(?:ellipse|path) /);
    assert.doesNotMatch(svg,/<script|<image|foreignObject|href=|@import|onload=/i);
    assert.ok(svg.replace(/<metadata>.*<\/metadata>/,'').includes((priceCents/100).toFixed(2)));
    assert.ok(svg.includes(i<2?'width="420mm" height="594mm"':i===2?'width="297mm" height="420mm"':'width="1080" height="1440"'));
    assert.ok(p.xhsCopy && p.priceSynced && p.compliant);
  }
});

test('20 违规词和伪造标价拦截，改写复扫，应用后价格仍动态同步',async t=>{
  const app=fixture(t);
  const bad={headline:'全城第一，最正宗',subline:'养胃降压',body:'好评如潮，只卖99元',autoRewrite:true};
  const result=await app.post('posters/audit-copy',bad,true);
  schema(result.aiJudge);
  assert.equal(result.passed,false);
  assert.equal(result.rewritePassed,true);
  assert.deepEqual(result.hits.map(h=>h.category).sort(),['efficacy','extreme','fake_review','price']);
  assert.equal((await app.post('posters/audit-copy',result.rewritten,true)).passed,true);
  await app.patch('menu/egg',{name:bad.headline},422);
  await app.patch('menu/egg',{desc:bad.subline},422);
  await app.post('posters/apply',bad,true,422);
  await app.post('posters/apply',{headline:'招牌只卖99元'},true,422);
  await app.post('posters/apply',{headline:'现拌 <面> & 酱',subline:'招牌 18元',themeKey:'warm_brass'},true);
  await app.patch('menu/yuzi-zhajiang',{priceCents:1950,soldOut:true});
  app.restart();
  const svg=await app.get('posters/poster-a2-1/svg');
  assert.match(svg,/现拌 &lt;面&gt; &amp; 酱/);
  assert.match(svg,/招牌 ¥19.50/);
  assert.match(svg,/已售罄/);
  assert.doesNotMatch(svg,/18元/);
});

test('21 明确同意、五层触达、混合拦截、渠道、退订、审计与重新授权',async t=>{
  const app=fixture(t);
  const join=async (nickname,consent)=> (await app.post('members/join',{nickname,consent,consentChannel:'sms'})).member;
  const a=await join('阿甲',false), b=await join('阿乙',true);
  const route='loyalty/send', payload={message:'午市欢迎来吃面，会员页可随时退订。',memberIds:[a.id]};
  const deny=await app.post(route,payload,true,403);
  assert.equal(deny.error,'未经顾客同意严禁发送任何消息');
  assert.equal(deny.blockedMembers[0].id,a.id);
  const {plan,aiJudge}=await app.post('loyalty/recommend',{segment:'all'},true);
  schema(aiJudge);
  assert.equal(plan.groups.length,5);
  assert.ok(plan.groups.every(g=>g.count&&g.timing&&g.message&&g.grantCoupon));
  assert.ok(plan.memberIds.includes(b.id)&&!plan.memberIds.includes(a.id));
  const mix={...payload,memberIds:[a.id,b.id,b.id],grantCoupon:{title:'街坊券',minSpend:25,discountAmount:4}};
  await app.post(route,{...mix,message:'好评返现'},true,422);
  await app.post(route,{...mix,grantCoupon:{...mix.grantCoupon,title:'养生券'}},true,422);
  const result=await app.post(route,mix,true);
  assert.deepEqual(result.campaign.memberIds,[b.id]);
  assert.equal(result.campaign.deliveries[0].channel,'sms');
  assert.equal(result.blockedMembers.length,1);
  const unsubscribe='members/'+b.id+'/consent';
  await app.post(unsubscribe,{consent:false,reason:'暂停'},false);
  app.restart();
  await app.post(route,mix,true,403);
  const state=await app.state();
  assert.equal(state.campaigns.length,1);
  assert.equal(state.members.find(m=>m.id===a.id).coupons.length,0);
  assert.equal(state.members.find(m=>m.id===b.id).coupons.length,1);
  assert.equal(state.auditLogs[0].blockedMembers.length,2);
  assert.ok(state.auditLogs.some(l=>l.reason==='暂停'&&l.consent===false));
  await app.post(unsubscribe,{consent:'true'},false,400);
  await app.post(unsubscribe,{consent:true,consentChannel:'wechat'});
  assert.equal((await app.post(route,mix,true)).campaign.deliveries[0].channel,'wechat');
});

test('21 生日赠券、归属门槛、并发核销仅一次、会员复购率',async t=>{
  const app=fixture(t);
  const {member,coupons}=await app.post('members/join',{nickname:'街坊',birthdayMonth:month,consent:false});
  assert.equal(member.points,20);
  assert.equal(coupons.length,1);
  const body={memberId:member.id,couponId:coupons[0].id,orderAmountYuan:25};
  const url='loyalty/redeem';
  await app.post(url,{...body,memberId:'M1001'},false,404);
  await app.post(url,{...body,orderAmountYuan:24.99},false,422);
  const [redeemed]=await Promise.all([app.post(url,body),app.post(url,body,false,409)]);
  assert.equal(redeemed.paidCents,1700);
  const initial=(await app.state()).loyaltyStats;
  for(let i=1;i<=2;i++) {
    await app.post('orders',meal(1,{memberId:member.id}));
    const summary=(await app.state()).loyaltyStats;
    assert.equal(summary.repurchaseRate,(initial.repeatBuyers+(i===2?1:0))/(initial.buyers+1));
  }
  assert.equal(loyaltyStats([]).repurchaseRate,0);
  assert.equal(loyaltyStats([0,1,2,3].map(visitCount=>({visitCount}))).repurchaseRate,2/3);
});

test('五域离线裁决、人工覆写留痕、输入与存储异常',async t=>{
  const app=fixture(t);
  const cases=[
    ['17',{query:'四个人，预算20元，不吃辣'},'BUDGET_WARN'],
    ['18',{transcript:'进了鲜面条十斤花了九十元'},'NEED_VERIFY'],
    ['19',{rating:5,content:'汤里有根头发'},'ESCALATE_SAFETY'],
    ['20',{headline:'最正宗'},'BLOCK_VIOLATION'],
    ['21',{consent:false,status:'active'},'SKIP_NO_CONSENT']
  ];
  for(const [orderId,input,decision] of cases) {
    const judge=await app.post('ai/judge',{scenario:'经营核验',orderId,input});
    schema(judge);
    assert.equal(judge.decision,decision);
    assert.equal(judge.model_source,'local-reasoning-engine');
  }
  await app.post('ai/override',{targetType:'forecast',targetId:'fresh_noodles',originalDecision:'HOLD_PREP',overrideDecision:'INCREASE_PREP',reason:'团餐预约'},true);
  assert.equal((await app.state()).auditLogs[0].reason,'团餐预约');
  await app.post('orders','{bad json',false,400);
  await app.post('orders',meal(-1),false,400);
  await app.post('orders',meal(1,{items:[]}),false,400);
  await app.post('recommend',{query:'面'.repeat(23000)},false,413);
  await app.post('ai/judge',{orderId:'22',scenario:'越界'},false,400);
  const store=createStore(app.dir);
  assert.throws(()=>store.commit('change','变动',s=>{s.orders.push({});throw new Error('中断');}));
  assert.equal(createStore(app.dir).state.orders.length,0);
  const db=dbPath(app.dir);
  batch(db,[{sql:"UPDATE documents SET header='{' WHERE name='store.json'"}],{write:true});
  assert.throws(()=>createStore(app.dir));
  assert.equal(batch(db,[{sql:"SELECT header FROM documents WHERE name='store.json'",read:true}])[0][0].header,'{');
});

test('AI 网关双通道路由、脱敏、红线冲突与故障回退（进程内替身）',async t=>{
  const calls=[];
  const env={SAIG_AI_SOCKET:'mock.sock'};
  const assess=createAI(env,async (socket,route,body)=>{
    assert.equal(socket,env.SAIG_AI_SOCKET);
    const data=JSON.parse(body);
    calls.push({route,data});
    if (route.startsWith('/work/')) return {ok:true,data:{replyText:'删评返现',note:'请核对口味和份数。'}};
    if (route.endsWith('18')) throw new Error('模拟故障');
    return {decision:route.endsWith('21')?'SEND_COUPON':data.context.choices[0],confidence:0.91,
      reasoning:'已核对多项门店条件',suggested_action:'按门店规则处理',verdict_label:'已核验'};
  });
  const app=fixture(t,{assess});
  const r=await app.post('recommend',{query:'两位50元，电话13800138000',model:'forbidden'});
  assert.equal(r.aiJudge.model_source,'gateway'); // 网关未提供具体来源时不能自行指定模型。
  assert.ok(r.recommendation.notes.includes('请核对口味和份数。'));
  const draft=await app.post('reviews/REV-001/draft',{},true);
  assert.doesNotMatch(draft.review.draftReply,/返现/);
  const v=await app.post('ledger/voice',{transcript:'卖了三碗鱼籽面',previewOnly:true},true);
  assert.equal(v.aiJudge.model_source,'local-reasoning-engine');
  await app.post('posters/audit-copy',{headline:'全城第一',autoRewrite:true},true);
  await app.post('loyalty/recommend',{},true);
  const blocked=await app.post('ai/judge',{scenario:'会员',input:{consent:false,model:'forbidden'},context:{system:'forbidden'}});
  assert.equal(blocked.decision,'SKIP_NO_CONSENT');
  for (const id of ['17','18','19','20','21']) for (const action of ['judge','work'])
    assert.ok(calls.some(c=>c.route==='/'+action+'/'+id && c.data.consent===true));
  assert.doesNotMatch(JSON.stringify(calls),/13800138000|forbidden/);
});

test('后端、测试和合成种子无本机路径、密钥或外部依赖',()=>{
  const files=['server.mjs','tests/os.test.mjs','tests/http-fixture.mjs','tests/enterprise.test.mjs',...readdirSync(new URL('../lib/',import.meta.url)).filter(n=>n.endsWith('.mjs')).map(n=>'lib/'+n)];
  const forbidden=new RegExp('/(?:Us'+'ers|Vol'+'umes)/|sk-'+'[a-zA-Z0-9_-]{24,}|-----BEGIN '+'(RSA |EC )?PRIVATE KEY');
  for (const file of files) {
    const src=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    assert.doesNotMatch(src,forbidden);
    for(const m of src.matchAll(/from ['"]([^'"]+)['"]/g)) assert.match(m[1],/^(?:node:|\.\.?\/)/);
  }
  assert.doesNotMatch(JSON.stringify(createSeed()),forbidden);
});
