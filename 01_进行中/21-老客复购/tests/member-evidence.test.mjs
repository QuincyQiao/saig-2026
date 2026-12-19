import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeedStore} from '../src/seed.mjs';
import {createOrderAndRedeem,enrollMember,memberFacts,sendReminder,unsubscribeMember} from '../src/domain.mjs';
import {messageProblem} from '../lib/member-facts.mjs';
import {evaluateRepurchaseLocally} from '../lib/ai-judge.mjs';
import {generatePersonalizedOutreach} from '../lib/ai-copy.mjs';

const now=new Date('2026-12-19T11:30:00+08:00');
function setup(){
  const state=createSeedStore(now);
  const {member,newlyIssuedCoupons}=enrollMember(state,{nickname:'杉果',birthdayMonth:12,
    consent:true,consentChannel:'sms',frequencyCap:'weekly_1'},now);
  return {state,member,coupon:newlyIssuedCoupons[0]};
}

test('只录总额不伪造购买项，按实付而非原价分层，售罄后不再推销',()=>{
  const {state,member,coupon}=setup();
  const memberId=member.id;
  const bill=createOrderAndRedeem(state,{memberId,subtotal:28,couponCode:coupon.code},now);
  assert.equal(bill.order.finalAmount,20);
  assert.equal(memberFacts(state,member,now).dish,'');
  createOrderAndRedeem(state,{memberId,items:[{name:'三鲜豆皮',price:14,qty:2}]},now);
  const f=memberFacts(state,member,now);
  assert.deepEqual([f.dish,f.source,f.netCents,f.purchases],['三鲜豆皮','消费明细',4800,2]);
  const v=evaluateRepurchaseLocally(state,{memberId,visitCount:98,monetary:99,recencyDays:80},now);
  assert.deepEqual([v.rfm_summary.frequency,v.rfm_summary.monetary,v.rfm_summary.recency_days],[2,48,0]);
  state.menu=structuredClone(f.menu);
  state.menu.find(d=>d.name==='三鲜豆皮').stock=0;
  assert.equal(memberFacts(state,member,now).dish,'');
  const blocked=sendReminder(state,{memberId,customMessage:'欢迎再来尝尝三鲜豆皮，回复TD退订。'},now);
  assert.equal(blocked.status,422);
});

test('只给拟稿接口占位符，非法优惠、陌生商品与超时都不进入提醒',async()=>{
  const {state,member}=setup();
  member.favoriteDish='武汉芝麻热干面';
  const body={memberId:member.id,customNote:'改短点，不要提优惠，联系人小齐',previous:'原稿保留'};
  let addition='',calls=0;
  const work=async(id,options)=>{
    calls++;
    assert.equal(id,'21');
    const {nickname,favoriteDish}=options.input;
    assert.doesNotMatch(JSON.stringify(options),/杉果|小齐|武汉芝麻热干面|原稿保留|TXJ|memberId|couponCode/);
    return {ok:true,data:{message:nickname+'，路过小店，欢迎进来尝尝'+favoriteDish+'。期待下次见面。'+addition,couponAdvice:'送三百元券'}};
  };
  const ask=()=>generatePersonalizedOutreach({state,body,now,work});
  const ok=await ask();
  assert.equal(calls,1);
  assert.equal(ok.usedAi,true);
  assert.match(ok.message,/杉果.*武汉芝麻热干面/);
  assert.doesNotMatch(ok.couponAdvice,/三百|赠送/);
  for(addition of ['您有满一百减八十的券。','推荐麻辣龙虾。','本周积分翻倍。','送您九十九元。']){
    const bad=await ask();
    assert.equal(bad.usedAi,false,addition);
    assert.ok(!bad.message.includes(addition));
  }
  const timeout=await generatePersonalizedOutreach({state,body,now,work:()=>new Promise(()=>{}),timeoutMs:8});
  assert.equal(timeout.usedAi,false);
  assert.match(timeout.message,/退订/);
  assert.equal(state.reminders.filter(r=>r.memberId===member.id).length,0);
});

test('拟稿后核销、撤回或换渠道均重查，只凭请求中的同意不能触达',async()=>{
  const {state,member,coupon}=setup();
  const body={memberId:member.id};
  const draft=await generatePersonalizedOutreach({state,now,body:{...body,preferLocal:true}});
  assert.match(draft.message,/满25减8/);
  assert.equal(sendReminder(state,{...body,channel:'wechat',customMessage:draft.message},now).status,403);
  createOrderAndRedeem(state,{...body,subtotal:29,couponCode:coupon.code},now);
  assert.equal(sendReminder(state,{...body,customMessage:draft.message},now).status,422);
  unsubscribeMember(state,member.id,{},now);
  const forged={...body,status:'active',consent:true,consentChannel:'sms',frequencyCap:'weekly_1'};
  assert.equal(evaluateRepurchaseLocally(state,forged,now).decision,'REDLINE_BLOCKED');
  let calls=0;
  const blocked=await generatePersonalizedOutreach({state,body:forged,now,work:()=>{calls++;}});
  assert.equal(calls,0);
  assert.equal(blocked.canSend,false);
  assert.equal(sendReminder(state,{...forged,customMessage:'您好，来小店坐坐吧。'},now).status,403);
  assert.equal(state.reminders.filter(r=>r.memberId===member.id).length,0);
});

test('偏好不能证明上次吃过，模拟、退单和待审批订单不混入新增实付',()=>{
  const {state,member}=setup();
  member.favoriteDish='武汉芝麻热干面';
  const memberId=member.id;
  createOrderAndRedeem(state,{memberId,items:[{name:'三鲜豆皮',price:14,qty:1}]},now);
  const extra={memberId,createdAt:now.toISOString(),finalAmount:36,items:[{name:'武汉芝麻热干面',qty:3}]};
  state.orders.push({...extra,simulated:true},{...extra,awaitingApproval:true},{...extra,rejectedAt:now.toISOString()},
    {...extra,status:'refunded'});
  const facts=memberFacts(state,member,now);
  assert.deepEqual([facts.purchases,facts.netCents,facts.dish,facts.lastDishes],[1,1400,'武汉芝麻热干面',['三鲜豆皮']]);
  assert.equal(messageProblem('您上次点的三鲜豆皮，欢迎再来尝尝。',facts),'');
  assert.ok(messageProblem('您上次点的武汉芝麻热干面，欢迎再来。',facts));
  assert.ok(messageProblem('近期不支持退订。',facts));
  const demo=state.members.find(m=>m.isSimulated&&state.orders.some(o=>o.memberId===m.id&&o.simulated));
  assert.equal(memberFacts(state,demo,now).simulated,true);
});
