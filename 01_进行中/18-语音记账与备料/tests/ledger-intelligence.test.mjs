import test from 'node:test';
import assert from 'node:assert/strict';
import {parseVoiceUtterance,verifyVoiceCommit} from '../src/voice-parser.mjs';
import {parseVoiceWithWorkAI,enhancePrepAdviceWithWorkAI} from '../src/work-ai.mjs';
import {buildPrepAdvice,buildDailyReport,buildWeeklyReport,queryDrilldown} from '../src/analytics.mjs';

const date='2026-12-16';
const parse=(q,options={})=>parseVoiceUtterance(q,{date,...options});
const sale=(quantity,overrides={})=>({type:'revenue',itemId:'reganmian',date,channel:'堂食',
  source:'order',amount:10*quantity,quantity,...overrides});

test('原价、单价、折让、实付按分交叉核算，不把末尾支付再记一笔',()=>{
  const variants=[
    ['买肉二十斤每斤二十一抹二十实付四百',20,21,20,400],
    ['进猪肉二十斤每斤二十一，优惠二十，用现金给了四百',20,21,20,400],
    ['拿货猪肉18斤，每斤22元，优惠16元，实付380',18,22,16,380],
    ['进猪肉20斤、21元一斤，打九折，实付378元',20,21,42,378],
    ['进了猪肉十七斤，每斤二十三块，便宜了十一，实际付了三百八',17,23,11,380]
  ];
  for(const [text,qty,unit,discount,paid] of variants){
    const p=parse(text);
    assert.deepEqual(p.warnings,[],text);
    assert.equal(p.items.length,1,text);
    const [r]=p.items;
    assert.deepEqual([r.quantity,r.quotedUnitPrice,r.grossAmount,r.discountAmount,r.amount,r.paidAmount],
      [qty,unit,qty*unit,discount,paid,paid],text);
    assert.equal(p.summary.netTotal,-paid);
    assert.equal(verifyVoiceCommit(text,p.items,[])[0].discountAmount,discount);
    assert.throws(()=>verifyVoiceCommit(text,[{...r,amount:paid+1}],[]),/明细/);
  }
});

test('通话追改数量不改末尾单价，无法确定对象时请店主重述',()=>{
  const first='门店今天卖了三十八份鱼子炸酱面。';
  for(const result of [parse('数量改成三十六份。',{previousTranscript:first}),parse(first+'，数量改成三十六份。')]){
    assert.equal(result.ok,true);
    assert.deepEqual(result.items.map(x=>[x.quantity,x.amount]),[[36,792]]);
    assert.throws(()=>verifyVoiceCommit(result.sourceTranscript,result.items,[]),/核实/);
  }
  const original='进猪肉八斤每斤十五元';
  assert.deepEqual(parse('数量改为六',{previousTranscript:original}).items.map(x=>[x.quantity,x.amount]),[[6,90]]);
  assert.equal(parse('数量改成五元',{previousTranscript:original}).ok,false);
  assert.equal(parse('数量改成五份',{previousTranscript:'卖了两份三鲜豆皮，卖了三份热干面'}).ok,false);
});

test('追改只替换对应项，未成交、冲突和估算不能直接入账',()=>{
  const one=parse('卖了三十碗热干面，不是三十碗，是二十碗');
  assert.deepEqual(one.items.map(x=>x.quantity),[20]);
  const corrected=parse('改成九斤',{previousTranscript:'卖了两份三鲜豆皮，进了五花肉十斤每斤18元'});
  assert.deepEqual(corrected.items.map(x=>[x.quantity,x.amount]),[[2,24],[9,162]]);
  assert.throws(()=>verifyVoiceCommit(corrected.sourceTranscript,corrected.items,[]),/核实/);
  assert.equal(verifyVoiceCommit(corrected.sourceTranscript,corrected.items,[],{ownerConfirmed:true}).length,2);
  for(const text of ['买五花肉二十斤，每斤21，抹掉20，实付399','先不记，买猪肉八斤花了160元',
    '热干面卖了五碗，没有收款','买猪肉8斤每公斤20元','买五花肉十斤','大概卖了二十碗热干面']){
    const r=parse(text);
    assert.equal(r.ok,false,text);
    if(r.items.length)assert.throws(()=>verifyVoiceCommit(text,r.items,[],{ownerConfirmed:true}),undefined,text);
  }
});

test('本账户当日扫码先减退菜，收款和销量分开核对，防重和缺失时补问',()=>{
  const ledger=[sale(4),sale(-1,{action:'refund'}),sale(10,{date:'2026-12-14'}),sale(6,{awaitingApproval:true}),
    sale(6,{isSimulated:true}),sale(2,{rejectedAt:date}),sale(1,{status:'cancelled'})];
  const text='热干面一共卖了八碗，其中三份扫码';
  const result=parse(text,{ledger});
  assert.equal(result.ok,true);
  assert.deepEqual([result.scan.deductedQty,result.items[0].quantity,result.summary.revenueTotal],[3,5,50]);
  assert.equal(parse('今天热干面卖八碗，不含扫码',{ledger}).summary.revenueTotal,80);
  assert.equal(parse('今日实收二百五十元，含扫码三十元',{ledger}).summary.revenueTotal,220);
  assert.throws(()=>verifyVoiceCommit(text,result.items,[...ledger,sale(1)],{ownerConfirmed:true,manualCorrection:true}));
  const posted=verifyVoiceCommit(text,result.items,ledger,{ownerConfirmed:true});
  assert.equal(parse(text,{ledger:[...ledger,...posted]}).ok,false);
  for(const t of ['热干面卖了三碗，已扫码','热干面卖八碗，含扫码两份','热干面卖八碗','热干面八碗其中两单扫码']){
    assert.equal(parse(t,{ledger}).ok,false,t);
  }
  assert.equal(parse(text).ok,false);
});

test('/work/18 接受可复算的分句，拒绝改金额或漏项，超时离线重算',async()=>{
  const text='卖出四碗热干面，进货五花肉六斤花了九十元';
  const proposal={items:[{quote:'卖出四碗热干面',type:'revenue',itemId:'reganmian',quantity:4,amount:40},
    {quote:'进货五花肉六斤花了九十元',type:'expense',itemId:'pork_belly',quantity:6,amount:90}]};
  let captured;
  const options={date,ledger:[{...sale(12),date:'2026-11-30',note:'私有备注'}],env:{SAIG_AI_WORK_TIMEOUT_MS:12}};
  const run=work=>parseVoiceWithWorkAI(text,{...options,work});
  const accepted=await run(async(id,spec)=>{captured={id,spec};return {ok:true,data:proposal};});
  assert.equal(captured.id,'18');
  assert.doesNotMatch(JSON.stringify(captured.spec.context),/私有备注|原始账单/);
  assert.equal(accepted.usedHints,true);
  for(const work of [async()=>({ok:true,data:{items:[proposal.items[0],{...proposal.items[1],amount:9}]}}),
    async()=>({ok:true,data:{items:proposal.items.slice(1)}}),()=>new Promise(()=>{})]){
    const r=await run(work);
    assert.equal(r.aiMode,'local-fallback');
    assert.deepEqual(r.summary,accepted.summary);
  }
});

test('备料只认有菜品的有效销售日，优先店主真实流水，库存按单位扣一次，外部输出不能改数',async()=>{
  const targetDate='2026-12-17';
  const entries=[sale(15),sale(800,{date:'2026-12-15',isSimulated:true}),
    sale(25,{itemId:'misc_revenue',date:'2026-12-14'}),sale(50,{status:'refunded'}),sale(4,{date:targetDate})];
  const base=buildPrepAdvice({entries},{targetDate});
  const net=buildPrepAdvice({entries},{targetDate,inventory:{fresh_noodles:3}});
  assert.equal(net.factors.realDays,1);
  assert.equal(net.factors.simulatedDays,0);
  assert.equal(net.factors.canTrend,false);
  assert.match(net.headline,/样本不足/);
  const a=base.recommendations.find(r=>r.ingredientId==='fresh_noodles');
  const b=net.recommendations.find(r=>r.ingredientId===a.ingredientId);
  assert.equal(a.availableQty,null);
  assert.equal(b.recommendedQty,a.recommendedQty-3);
  assert.throws(()=>buildPrepAdvice({entries},{targetDate,inventory:{fresh_noodles:{quantity:1,unit:'公斤'}}}),/库存/);
  const checked=await enhancePrepAdviceWithWorkAI(net,{entries},{work:async()=>({ok:true,data:{
    adjustments:[{ingredientId:'fresh_noodles',recommendedQty:9000}],headline:'明日已下单九千份'
  }})});
  assert.deepEqual(checked.recommendations,net.recommendations);
  assert.doesNotMatch(checked.headline,/已下单/);
});

test('口语省略、先后混报与含扫码方向不改变真实结算',()=>{
  for(const text of ['五花肉买了二十斤，二十一一斤，老板抹去二十块，实际给了四百',
    '进猪肉20斤，每斤21元，一共420，抹20，付400','买猪肉20斤，每斤21，抹到400元']){
    const p=parse(text);
    assert.deepEqual(p.warnings,[],text);
    assert.deepEqual(p.items.map(r=>[r.type,r.grossAmount,r.discountAmount,r.amount]),[['expense',420,20,400]],text);
  }
  const mixed=parse('热干面五份，收入50块，进猪肉三斤60元，抹5元，付55元，卖热干面8碗80元');
  assert.deepEqual(mixed.items.map(r=>[r.type,r.amount]),[['revenue',50],['expense',55],['revenue',80]]);
  assert.equal(parse('热干面卖了三十碗，哦不，是三十三碗').items[0].quantity,33);
  assert.equal(parse('改为每斤20元',{previousTranscript:'买肉20斤每斤21,一共420元'}).ok,false);
  const ledger=[sale(3),sale(9,{simulated:true})];
  for(const text of ['热干面另卖五碗，扫码不在内','卖了五碗热干面，扫码的不算','除了扫码的三碗又卖了热干面五碗',
    '热干面卖了八碗，三碗是扫码的']){
    const r=parse(text,{ledger});
    assert.equal(r.ok,true,text);
    assert.deepEqual(r.items.map(x=>x.quantity),[5],text);
  }
  assert.equal(parse('今天共收一百，其中扫码三十',{ledger}).summary.revenueTotal,70);
  assert.equal(parse('热干面八份，含扫码的三碗，没收到钱',{ledger}).ok,false);
});

test('批量实收不推测客单价，日报、周报、明细与备料按同一笔净销售复核',()=>{
  const ledger={entries:[sale(12),sale(-3,{action:'refund'}),sale(200,{isSimulated:true}),
    sale(50,{date:'2026-12-15',source:'history'}),sale(1,{action:'payment',amount:0}),
    sale(30,{awaitingApproval:true}),sale(20,{voidedAt:date}),sale(10,{status:'cancelled'})]};
  const daily=buildDailyReport(ledger,date);
  const weekly=buildWeeklyReport(ledger,date);
  for(const r of [daily,weekly]){
    assert.equal(r.source,'actual');
    assert.equal(r.summary.revenue,90);
    assert.equal(r.summary.noodleBowls,9);
    assert.equal(r.summary.avgOrderValue,null);
    assert.equal(r.summary.revenueChangePct,null);
  }
  assert.equal(queryDrilldown(ledger,{date}).revenueTotal,90);
  assert.equal(queryDrilldown(ledger,{date:'2026-12-15',reportSource:weekly.source}).revenueTotal,0);
  assert.equal(buildDailyReport(ledger,'2026-12-15').source,'demo');
  const f=buildPrepAdvice(ledger,{targetDate:'2026-12-17'});
  assert.equal(f.dishForecasts.find(d=>d.itemId==='reganmian').recent7Avg,9);
  assert.equal(f.factors.realDays,1);
  assert.ok(parse('退了三碗热干面30元').warnings.length);
  assert.ok(parse('热干面卖八碗，含扫码三碗，扫码不在内',{ledger:[sale(3)]}).warnings.length);
  const delta=parse('扫码已经记了三碗，再人工补五碗热干面',{ledger:[sale(3)]});
  assert.deepEqual(delta.items.map(x=>x.quantity),[5]);
  const adjusted=parse('单价改成十四元',{previousTranscript:'进猪肉八斤每斤十五'});
  assert.equal(adjusted.summary.expenseTotal,112);
});

test('店主删除或修正一条后，其余行保留服务端核过的折让和菜品依据',()=>{
  const text='卖了三碗热干面，买肉二十斤每斤二十一抹二十实付四百';
  const {items}=parse(text);
  assert.equal(items.length,2);
  const opts={ownerConfirmed:true,manualCorrection:true};
  const [purchase]=verifyVoiceCommit(text,[{...items[1],discountAmount:99}],[],opts);
  assert.deepEqual([purchase.itemId,purchase.paidAmount,purchase.discountAmount],[items[1].itemId,400,20]);
  const [sold,unchanged]=verifyVoiceCommit(text,[{...items[0],itemId:'untrusted',amount:26},items[1]],[],opts);
  assert.deepEqual([sold.itemId,sold.amount,sold.pricingSource,unchanged.discountAmount],['reganmian',26,'owner_corrected',20]);
  assert.throws(()=>verifyVoiceCommit(text,[items[1]],[],{ownerConfirmed:true}),/明细/);
});

test('重叠手工流水不能仅减扫码，口述实收与扣除后差额分开保留',()=>{
  const scan=sale(3);
  const text='热干面八份应收八十元折让十元实收七十元，包含扫码';
  const result=parse(text,{ledger:[scan]});
  const r=result.items[0];
  assert.deepEqual([r.reportedPaidAmount,r.discountAmount,result.scan.deductedCents,r.paidAmount,r.amount],[70,10,3000,40,40]);
  const manual=sale(2,{source:'owner_manual'});
  assert.throws(()=>verifyVoiceCommit(text,result.items,[manual,scan],{ownerConfirmed:true}),/重叠/);
  assert.ok(parse('另卖热干面五碗，不含扫码',{ledger:[manual,scan]}).ok);
  assert.equal(parse('今天收了两百，扫码的二十已经包含了',{ledger:[scan]}).ok,false);
  const mixed=parse('今天售出三碗热干面，全部扫码，另进肉八斤每斤20',{ledger:[scan]});
  assert.deepEqual(mixed.items.map(i=>[i.type,i.amount]),[['expense',160]]);
  assert.equal(mixed.ok,true);
});
