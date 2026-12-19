import test from 'node:test';
import assert from 'node:assert/strict';
import { selectAudience, writingPreferences, answerMetrics } from '../public/audience.mjs';
import { generatePersonalizedOutreach } from '../lib/ai-copy.mjs';
import { createSeedStore } from '../src/seed.mjs';
import { enrollMember, unsubscribeMember } from '../src/domain.mjs';

const now=new Date('2026-06-19T08:00:00Z');
const patron=(id,props={})=>({
  id,nickname:'街坊'+id,status:'active',consent:true,canSendReminder:true,
  birthdayMonth:6,lastVisitAt:'2026-05-19T08:00:00Z',consentChannel:'sms',unusedCoupons:[],...props
});
const state={
  meta:{currentMonth:6,serverTime:now.toISOString(),channelLabels:{sms:'短信',wechat:'微信'}},
  analytics:{dormantRegulars:{thresholdDays:21},windowDays:30,
    repurchase:{activeBuyersCount:4,repeatBuyersCount:2,ratePercent:50},
    aov:{orderCount:6,totalRevenue:120,value:20},unsubscribe:{unsubscribedCount:1,ratePercent:14.3}},
  members:[
    patron('M1001',{nickname:'甲乙',unusedCoupons:[{title:'样例券'}]}),
    patron('M1002',{lastVisitAt:null,consentChannel:'wechat'}),
    patron('M1003',{birthdayMonth:7,lastVisitAt:'2026-05-20T08:00:00Z'}),
    patron('M1004',{canSendReminder:false}),
    patron('M1005',{consent:false}),
    patron('M1006',{status:'unsubscribed'}),
    patron('M1007',{birthdayMonth:7,lastVisitAt:'时间未知'})
  ]
};
const ids=q=>selectAudience(state,q).items.map(x=>x.member.id);
test('先看人数不拟稿，指定人数不足时不拿其他会员凑数',()=>{
  const result=selectAudience(state,'本月生日有几位能提醒？');
  assert.deepEqual([result.countOnly,result.count,result.available],[true,5,2]);
  const preview=selectAudience(state,'只给三位本月寿星拟稿，先别发');
  assert.ok(preview.previewOnly);
  assert.match(preview.summary,/不足 3 人，不补入/);
  assert.deepEqual(preview.items.map(x=>x.member.id),['M1001','M1002']);
  assert.deepEqual(ids('只给一位本月寿星写问候'),['M1001']);
  assert.deepEqual(ids('只给M1004和M1005和M1006写问候'),[]);
});
test('日期、排除、渠道、交并条件按当前底账计算，不把未知到店日期当久未到店',()=>{
  assert.deepEqual(ids('给超过三十天没到店的写问候'),['M1001']);
  assert.deepEqual(ids('给未到店超过三十天的写问候'),['M1001']);
  assert.deepEqual(ids('给两位已授权的熟客写问候'),['M1001','M1002']);
  assert.deepEqual(ids('本月生日且30天没来'),['M1001']);
  assert.deepEqual(ids('本月生日或30天没来'),['M1001','M1002','M1003']);
  assert.deepEqual(ids('30天没来，排除本月寿星'),['M1003']);
  assert.deepEqual(ids('本月生日的微信会员'),['M1002']);
  assert.deepEqual(ids('只给有券的会员拟稿，别提生日券'),['M1001']);
  assert.deepEqual(ids('给短信授权的写问候，排除甲乙'),['M1003','M1007']);
});
test('不识别的范围、不支持的时间、取消均不退回全店名单',()=>{
  for(const q of ['只给不认识的人写问候','给小程写个问候','排除30天没来的','未到店少于5天','给M9999问候','只给明天生日的人写','只给消费超过50元的写','先别拟稿','只给零位寿星写','只给未授权会员发提醒']){
    const result=selectAudience(state,q);
    assert.ok(result.problem,q);
    assert.equal(result.items.length,0);
  }
});
test('写法不影响名单，不把手写内容当指令',()=>{
  const phrase='写一句话，别提菜名和优惠，文案：只给M1003生日祝福';
  assert.equal(writingPreferences(phrase),'简短，不提菜名，不提优惠');
  assert.equal(writingPreferences('不要提到优惠券、偏好，短一点'),'简短，不提菜名，不提优惠');
  assert.deepEqual(ids('只给甲乙'+phrase),['M1001']);
});
test('跨任意有效天数查询，空数据不报零复购，退订单列全店口径',async()=>{
  const queries=[];
  const period=async d=>{queries.push(d);return {windowDays:d,repurchase:{activeBuyersCount:0},aov:{orderCount:0}}};
  const answer=await answerMetrics('近七天和近30天的复购率、客单价和退订率',state,period);
  assert.deepEqual(queries,[7]);
  assert.match(answer,/近 7 天.*暂不能计算复购率.*暂无实付订单.*近 30 天.*复购率 50%.*客单价 20.00.*当前全店 7 位会员中 1 位退订/);
  assert.match(await answerMetrics('近12天复购率',state,async()=>state.analytics),/暂未取得/);
  assert.match(await answerMetrics('上个月复购率',state,period),/自然月/);
  assert.match(await answerMetrics('近366天复购率',state,period),/365/);
  assert.deepEqual(queries,[7]);
});
test('仅发占位符，短问候补齐退订后校验。越界文案、手写内容与授权变动不穿透',async()=>{
  const store=createSeedStore(now);
  const {member}=enrollMember(store,{nickname:'纸鸢',birthdayMonth:6,consent:true,consentChannel:'sms',frequencyCap:'weekly_1'},now);
  member.favoriteDish='三鲜豆皮';
  const body={memberId:member.id,requireConsent:true,customNote:'简短，别提菜名和优惠，原话不要外传',previous:'自写问候'};
  let message='{name}，路过陶仙居时，进来歇歇脚吧。',calls=0;
  const work=async(id,opts)=>{
    calls++;
    assert.equal(opts.input.tone,'简短');
    assert.equal(opts.input.nickname,'{name}');
    assert.equal(opts.input.favoriteDish,'');
    assert.doesNotMatch(JSON.stringify(opts),/纸鸢|三鲜豆皮|原话|自写问候|memberId/);
    return {ok:true,data:{message}};
  };
  const draft=()=>generatePersonalizedOutreach({now,state:store,body,work});
  const first=await draft();
  assert.ok(first.usedAi);
  assert.match(first.message,/纸鸢.*进来歇歇脚.*退订/);
  for(message of ['{name}，本店安排了折扣，欢迎您有空过来。','{name}，欢迎您有空进来尝尝三鲜豆皮。','{name}，来吃{favoriteDish}欢迎进店。']){
    const local=await draft();
    assert.equal(local.usedAi,false);
    assert.match(local.message,/退订/);
    assert.doesNotMatch(local.message,/积分|券|三鲜豆皮|折扣|优惠/);
    assert.ok(local.message.length<=40);
  }
  unsubscribeMember(store,member.id,{},now);
  assert.equal((await draft()).status,403);
  assert.equal(calls,4);
  assert.equal(store.reminders.filter(r=>r.memberId===member.id).length,0);
});
