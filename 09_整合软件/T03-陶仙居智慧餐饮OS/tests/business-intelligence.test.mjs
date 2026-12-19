import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './http-fixture.mjs';
import {createAI} from '../lib/ai-client.mjs';
import {forecast,parseVoice,reports} from '../lib/kitchen-forecast.mjs';
import {createSeed} from '../lib/seed.mjs';
import {shopDate} from '../lib/compliance.mjs';

const mock=fn=>createAI({SAIG_AI_SOCKET:'fixture',SAIG_AI_TIMEOUT_MS:'18'},(_,path,body)=>fn(path,JSON.parse(body)));

test('17 人数预算按改口重算，分份和否定保留，不把未动默认当成手填条件',async t=>{
  const a=fixture(t);
  const ask=(query,extra={})=>a.post('recommend',{query,diners:1,budgetYuan:200,diningType:'takeout',...extra});
  const first=await ask('两大一小人均二十孩子免辣，先别推荐热干面');
  const r=first.recommendation;
  assert.deepEqual([first.parsed.diners,first.parsed.budgetYuan,first.parsed.spice],[3,60,'none']);
  assert.ok(r.items.length && r.totalCents<=6000 && r.items.every(i=>i.itemId!=='hot-dry'));
  const second=await ask('临时又来一位，不打包就在店里吃',{context:first.context});
  assert.deepEqual([second.parsed.diners,second.parsed.budgetYuan,second.parsed.diningType,second.recommendation.boxQty],[4,80,'dine_in',0]);
  const third=await ask('一共四十不是人均四十',{context:second.context});
  assert.deepEqual([third.parsed.diners,third.parsed.budgetYuan,third.parsed.perPersonYuan,third.parsed.spice],[4,40,null,'none']);
  const mixed=await ask('三人只一份打包');
  assert.deepEqual(mixed.parsed.groups.map(g=>g.qty),[2,1]);
  assert.deepEqual([mixed.recommendation.totalCents,mixed.recommendation.items.length],[0,0]);
  assert.match(mixed.parsed.clarification,/分.+单/);
  for(const q of ['荞麦过敏','两人，一位免辣另一位要辣','三位只打包一碗，其余店里吃']){
    const result=await ask(q);
    assert.equal(result.recommendation.items.length,0,q);
    assert.ok(result.parsed.clarification,q);
  }
  const named=await ask('三位，两份热干面，一份馄饨');
  assert.deepEqual(Object.fromEntries(named.recommendation.items.map(i=>[i.itemId,i.qty])),{'hot-dry':2,wonton:1});
  const guarded=await ask('改成三位吃辣',{manualFields:['diners'],notes:['免辣']});
  assert.equal(guarded.parsed.spice,'none');
  assert.equal(guarded.recommendation.items.length,0);
  assert.equal((await a.state()).orders.length,0);
});

test('17+18 仅识别有原话证据的结构，模拟冲突与超时，模型不接触流水和权限',async t=>{
  const calls=[];
  let mode='ok';
  const a=fixture(t,{assess:mock((path,data)=>{
    calls.push({path,data});
    if(mode==='timeout')return new Promise(()=>{});
    if(path.startsWith('/judge/'))return {decision:'AUTO_BOOK_KEEP',owner:true};
    if(path==='/work/17')return {ok:true,data:{fields:[
      {field:'people',quote:'四双筷子',value:mode==='ok'?4:11},
      {field:'budgetYuan',quote:'兜里八十',value:80}],items:[{itemId:'box',qty:12}],commit:true}};
    return {ok:true,data:{items:[
      {quote:'热干面卖了四碗',type:'revenue',itemId:'hot-dry',quantity:4,amount:48},
      {quote:'进了五花肉六斤花了九十元',type:'expense',itemId:'pork_belly',quantity:6,amount:mode==='ok'?90:900}
    ]}};
  })});
  const ask=()=>a.post('recommend',{query:'给我四双筷子，兜里八十',diners:2});
  const voice=()=>a.post('ledger/voice',{transcript:'热干面卖了四碗，进了五花肉六斤花了九十元',previewOnly:true},true);
  const before=await a.state();
  const r=await ask();
  assert.equal(r.parsed.usedHints,true);
  assert.deepEqual([r.parsed.diners,r.parsed.budgetYuan],[4,80]);
  assert.equal(r.recommendation.boxQty,0);
  const v=await voice();
  assert.equal(v.usedHints,true);
  for(mode of ['conflict','timeout']){
    assert.equal((await ask()).parsed.diners,2);
    const result=await voice();
    assert.ok(!result.usedHints);
    assert.deepEqual(result.ledgerSummary,v.ledgerSummary);
  }
  assert.deepEqual((await a.state()).ledger,before.ledger);
  assert.ok(calls.some(c=>c.path==='/work/17'&&c.data.schema.fields));
  assert.ok(calls.some(c=>c.path==='/work/18'&&c.data.schema.items));
  assert.doesNotMatch(JSON.stringify(calls),/auditLogs|rawTranscript|memberId|costCents|模拟营业汇总/);
  assert.doesNotMatch(JSON.stringify(calls.filter(c=>c.path.startsWith('/judge/'))),/五花肉六斤|四双筷子/);
});

test('18 点单审批、退菜、含扫码差额、重复汇总与店主确认串联',async t=>{
  const a=fixture(t);
  await a.post('settings/approval',{requiresApproval:true},true);
  await a.patch('menu/hot-dry',{stock:8});
  const {order}=await a.post('orders',{tableNo:'A3',diningType:'dine_in',items:[{itemId:'hot-dry',qty:3}]});
  const path='orders/'+order.id+'/';
  const transcript='热干面一共卖了七碗，含扫码两碗';
  const preview=()=>a.post('ledger/voice',{transcript,previewOnly:true},true);
  assert.ok((await preview()).unresolved.length);
  await a.post(path+'approve',{decision:'approved'},true);
  assert.ok((await preview()).unresolved.length);
  await a.post(path+'refund-item',{itemId:'hot-dry',qty:1,reason:'客人改口'},true);
  const r=await preview();
  assert.deepEqual(r.unresolved,[]);
  assert.deepEqual([r.scan.deductedQty,r.entries[0].qty,r.ledgerSummary.revenueTotal],[2,5,60]);
  assert.equal((await a.state()).forecast.liveOrderQty,2);
  await a.post('ledger/voice',{transcript},true,422);
  await a.post('ledger/voice',{transcript,ownerConfirmed:true,expectedRevision:r.revision},false,403);
  await a.post('ledger/voice',{transcript,ownerConfirmed:true,expectedRevision:r.revision},true);
  const s=await a.state();
  assert.equal(s.forecast.liveOrderQty+s.forecast.voiceQty,7);
  assert.equal(s.menu.find(d=>d.id==='hot-dry').stock,6);
  assert.ok((await preview()).unresolved.length);
  await a.post('ledger/voice',{transcript,ownerConfirmed:true,expectedRevision:r.revision},true,409);
  const extra=await a.post('ledger/voice',{transcript:'另卖三碗热干面，不含扫码',previewOnly:true},true);
  assert.equal(extra.ledgerSummary.revenueTotal,36);
});

test('18 预览不入账，进货原价折让实付可复核，未成交或金额冲突不可提交',async t=>{
  const a=fixture(t);
  const start=await a.state();
  const transcript='买肉二十斤每斤二十一抹二十实付四百';
  const r=await a.post('ledger/voice',{transcript,previewOnly:true},true);
  const [entry]=r.entries;
  assert.deepEqual([entry.qty,entry.quotedUnitPrice,entry.grossAmount,entry.discountAmount,entry.amountCents],[20,21,420,20,40000]);
  for(const bad of ['进猪肉十斤每斤18元，抹20实付170','没买五花肉两斤花了四十元','热干面五碗含扫码一碗']){
    await a.post('ledger/voice',{transcript:bad},true,422);
  }
  assert.equal((await a.state()).revision,start.revision);
  await a.post('ledger/voice',{transcript,ownerConfirmed:true,expectedRevision:r.revision},true);
  a.restart();
  assert.equal((await a.state()).ledger[0].discountAmount,20);
  const change=parseVoice('改为六斤',start.menu,shopDate(),{previousTranscript:'进了五花肉九斤每斤二十元'});
  assert.deepEqual(change.entries.map(x=>[x.quantity,x.amount]),[[6,120]]);
});

test('18 通话中只改数量时重算同一笔，核对前不写入，并可重放原话',async t=>{
  const a=fixture(t), start=await a.state();
  const preview=(transcript,previousTranscript)=>a.post('ledger/voice',{transcript,previousTranscript,previewOnly:true},true);
  const initial=await preview('门店今天卖了三十八份鱼子炸酱面。');
  const edited=await preview('数量改成三十六份。',initial.sourceTranscript);
  assert.deepEqual(edited.unresolved,[]);
  assert.deepEqual(edited.entries.map(x=>[x.quantity,x.amount]),[[36,648]]);
  assert.equal(edited.requiresConfirmation,true);
  assert.equal(edited.aiJudge.auto_executed,false);
  assert.deepEqual((await preview(edited.sourceTranscript)).entries.map(x=>x.amount),[648]);
  assert.equal((await a.state()).revision,start.revision);
  const ambiguous=await preview('数量改为两份','卖了三份热干面，卖了四份鱼籽炸酱面');
  assert.ok(ambiguous.unresolved.length);
});

test('18 备料注明历史来源，盘点扣一次，天气重算、重启和局部修正保留店主指定',async t=>{
  const a=fixture(t);
  const initial=(await a.state()).forecast;
  assert.equal(initial.historySource,'demo');
  const recalc=async b=>(await a.post('forecast/recalc',b,true)).forecast;
  const first=await recalc({inventory:{fresh_noodles:3},overrides:{pork_belly:9}});
  const noodles=first.items.find(i=>i.id==='fresh_noodles');
  assert.equal(noodles.qty,Math.ceil(Math.max(noodles.requiredQty-3,0)*10)/10);
  const next=await recalc({weather:'rainy'});
  assert.equal(next.items.find(i=>i.id==='pork_belly').qty,9);
  a.restart();
  assert.equal((await a.state()).forecast.items[0].availableQty,3);
  const restored=await recalc({resetOverrides:true});
  assert.equal(restored.items.find(i=>i.id==='pork_belly').manual,false);
  await a.post('forecast/recalc',{inventory:{fresh_noodles:-3}},true,400);
  const state=createSeed();
  state.ledger=[{type:'revenue',date:shopDate(-1),itemId:'misc',qty:500,amountCents:2000},
    {type:'revenue',source:'order',date:shopDate(-1),action:'payment',items:[],amountCents:200}];
  const zero=forecast(state);
  assert.equal(zero.historyDays,0);
  assert.ok(zero.items.every(r=>r.requiredQty===0&&r.qty===0));
  assert.match(zero.historyNotice,/没有/);
});

test('19 菜品冲突不指认，模型不能虚构整改，店主确认只登记到店内',async t=>{
  const calls=[];
  const a=fixture(t,{assess:mock((path,body)=>{
    calls.push(body);
    if(path==='/work/19')return {ok:true,data:{replyText:'您点的馄饨已经退款了，店里还会给您赠送一碗。'}};
    return {};
  })});
  const {order}=await a.post('orders',{tableNo:'A4',diningType:'dine_in',items:[{itemId:'hot-dry',qty:1}]});
  const {review}=await a.post('reviews',{orderId:order.id,author:'小青',rating:2,content:'馄饨的袋口没扣紧，汤都洒出来了。'});
  const fresh=(await a.state()).reviews.find(r=>r.id===review.id);
  assert.match(fresh.dishBasis,/不符/);
  assert.equal(fresh.attributedDish,'');
  assert.doesNotMatch(fresh.draftReply,/退款|赠送|馄饨|热干面|已经/);
  assert.match(fresh.draftReply,/包装|封口|餐盒|洒漏/);
  assert.doesNotMatch(JSON.stringify(calls),/小青|orderId|memberId|tableNo/);
  assert.equal(fresh.ownerConfirmed,false);
  const publish='reviews/'+review.id+'/publish';
  await a.post(publish,{replyText:fresh.draftReply},true,400);
  const {review:sent}=await a.post(publish,{replyText:fresh.draftReply,ownerConfirmed:true},true);
  assert.equal(sent.delivery,'store_only');
});

test('20 多菜价签按各自菜单变价，营业时段用门店登记，改写保留无冲突字段',async t=>{
  const a=fixture(t);
  await a.post('settings/hours',{hours:'07:30-19:30'},true);
  const body={headline:'面馆小记',highlightDishId:'hot-dry',subline:'热干面十二元，馄饨十五元',tagline:'营业时间07:30-19:30'};
  await a.post('posters/apply',body,true);
  await a.patch('menu/hot-dry',{priceCents:1250});
  await a.patch('menu/wonton',{priceCents:1600});
  const p=(await a.state()).posters[0];
  assert.match(p.subline,/热干面¥12\.50.*馄饨¥16\.00/);
  const audit=await a.post('posters/audit-copy',{...body,body:'营业时间07:00-21:00',autoRewrite:true},true);
  assert.equal(audit.passed,false);
  assert.equal(audit.rewritten.headline,'面馆小记');
  assert.ok(audit.hits.some(h=>h.category==='hours'));
  assert.equal((await a.state()).posters[0].headline,'面馆小记');
  await a.patch('menu/hot-dry',{stock:0});
  await a.post('posters/apply',{...body,subline:'店内菜单'},true,422);
});

test('21 只统计已通过且未退的净消费，旧权益计划不发券，问候不冒充优惠到账',async t=>{
  const a=fixture(t);
  const {member}=await a.post('members/join',{nickname:'栗子',consent:true,consentChannel:'sms',favoriteDish:'不存在的面'});
  await a.post('settings/approval',{requiresApproval:true},true);
  const {order}=await a.post('orders',{memberId:member.id,tableNo:'A3',diningType:'dine_in',items:[{itemId:'wonton',qty:2}]});
  const group=async()=> (await a.post('loyalty/recommend',{segment:'new'},true)).plan.groups[0];
  const pending=await group();
  assert.equal(pending.basis.orderCount,0);
  assert.doesNotMatch(pending.message,/不存在/);
  const path='orders/'+order.id+'/';
  await a.post(path+'approve',{decision:'approved'},true);
  const before=await group();
  assert.equal(before.basis.netPaidCents,3000);
  await a.post(path+'refund-item',{itemId:'wonton',qty:1,reason:'只留一份'},true);
  const after=await group();
  assert.equal(after.basis.netPaidCents,1500);
  assert.match(after.basis.summary,/馄饨.*1 份/);
  const data={memberIds:before.memberIds,message:before.message,grantCoupon:before.grantCoupon,planVersion:before.version};
  await a.post('loyalty/send',data,true,409);
  await a.post('loyalty/send',{memberIds:[member.id],message:'这张满一百减八十的优惠券请收好。'},true,422);
  await a.post('members/'+member.id+'/consent',{consent:false});
  await a.post('loyalty/send',{memberIds:[member.id],message:after.message},true,403);
  const s=await a.state();
  assert.equal(s.campaigns.length,0);
  assert.equal(s.members.find(m=>m.id===member.id).coupons.length,0);
});

test('17 口述明细不覆盖全桌人数，分单按人均重算，整桌限额待分配',async t=>{
  const a=fixture(t);
  const ask=(query,context)=>a.post('recommend',{query,context});
  const group=await ask('人均十八，我们三位，堂食两位，一位打包');
  assert.deepEqual(group.parsed.groups.map(g=>g.qty),[2,1]);
  const dine=await ask('先点堂食',group.context);
  assert.deepEqual([dine.parsed.diners,dine.parsed.budgetYuan,dine.recommendation.boxQty],[2,36,0]);
  const mixed=await ask('这桌四个人，堂食三位，另一个外带，一共六十');
  const first=await ask('先点堂食',mixed.context);
  const pending=await ask('不加辣',first.context);
  assert.equal(pending.recommendation.items.length,0);
  const ready=await ask('这单预算四十五',pending.context);
  assert.deepEqual([ready.parsed.diners,ready.parsed.spice,ready.parsed.budgetYuan],[3,'none',45]);
  assert.ok(ready.recommendation.items.length&&ready.recommendation.totalCents<=4500);
  const each=await ask('一人一碗热干面，三人');
  const more=await ask('再来一人',each.context);
  assert.equal(more.parsed.requested[0].qty,4);
});

test('18 两种扫码语序与混合收支按实际发生额解析，金额冲突和未收款不入账',()=>{
  const {menu}=createSeed(), date=shopDate();
  const ledger=[{source:'order',date,type:'revenue',qty:3,itemId:'hot-dry',amountCents:3600}];
  const read=(q,more={})=>parseVoice(q,menu,date,more);
  const rows=read('五花肉买了二十斤，二十一一斤，老板抹去二十块，实际给了四百，卖热干面8碗80元');
  assert.deepEqual(rows.unresolved,[]);
  assert.deepEqual(rows.entries.map(r=>[r.type,r.amountCents]),[['expense',40000],['revenue',8000]]);
  for(const text of ['热干面另卖五碗，扫码不在内','热干面卖了八碗，三碗是扫码的','除了扫码的三碗又卖了热干面五碗']){
    const r=read(text,{ledger});
    assert.deepEqual(r.unresolved,[],text);
    assert.deepEqual(r.entries.map(x=>x.qty),[5],text);
  }
  assert.equal(read('今天共收一百，其中扫码三十六',{ledger}).ledgerSummary.revenueTotal,64);
  assert.ok(read('热干面八份，含扫码的三碗，没收到钱',{ledger}).unresolved.length);
  assert.ok(read('改为每斤20元',{previousTranscript:'买肉20斤每斤21,一共420元'}).unresolved.length);
});

test('18 之前的退菜冲回原销售日，收款不增销量，营业周报不累计模拟底账',()=>{
  const state=createSeed();
  const today=shopDate(),yesterday=shopDate(-1);
  const entry=(date,qty,amountCents,extra={})=>({date,source:'order',type:'revenue',items:[{itemId:'hot-dry',qty}],amountCents,...extra});
  state.weather='cloudy';
  state.isWeekend=false;
  state.ledger.push(entry(yesterday,12,14400),entry(today,-3,-3600,{orderDate:yesterday,action:'refund'}),
    entry(today,9,10800),entry(today,9,0,{action:'payment'}),entry(today,80,96000,{simulated:true}),
    entry(today,60,72000,{status:'cancelled'}));
  const f=forecast(state);
  assert.deepEqual([f.historySource,f.historyDays,f.liveOrderQty],['actual',1,9]);
  const hot=f.dishes.find(d=>d.itemId==='hot-dry');
  assert.deepEqual([hot.dailyAvg,hot.expected],[9,9]);
  const r=reports(state.ledger,today);
  assert.deepEqual([r.daily.revenueCents,r.weekly.revenueCents],[7200,21600]);
  for(const text of ['退了三份热干面','热干面卖八碗，含扫码三碗，扫码不在内'])
    assert.ok(parseVoice(text,state.menu,today,{ledger:state.ledger}).unresolved.length,text);
});

test('19 明确否认点单时不沿用唯一菜品，店主确认必须对应当前草稿',async t=>{
  const calls=[];
  const a=fixture(t,{assess:mock((path,body)=>{
    calls.push({path,body});
    if(path==='/work/19')return {ok:true,data:{replyText:'对不起，您点的热干面的包装问题我们会认真核对。',evidence:[{topic:'包装洒漏',quote:'没有漏汤'}]}};
    return {decision:'AUTO_REPLY_PRAISE'};
  })});
  const {order}=await a.post('orders',{tableNo:'A2',diningType:'dine_in',items:[{itemId:'hot-dry',qty:1}]});
  const {review}=await a.post('reviews',{author:'小林',orderId:order.id,content:'我是小林，没点热干面。没有漏汤，但忘了放筷子。',rating:2});
  const first=(await a.state()).reviews.find(x=>x.id===review.id);
  assert.equal(first.attributedDish,'');
  assert.match(first.dishBasis,/不符/);
  assert.doesNotMatch(first.draftReply,/热干面|漏汤/);
  assert.doesNotMatch(JSON.stringify(calls),/小林/);
  assert.doesNotMatch(JSON.stringify(calls.filter(c=>c.path.startsWith('/judge'))),/筷子|热干面/);
  const path='reviews/'+review.id;
  const next=(await a.post(path+'/draft',{tone:'concise'},true)).review;
  await a.post(path+'/publish',{replyText:first.draftReply,ownerConfirmed:true,expectedDraftRevision:first.draftRevision},true,409);
  const sent=await a.post(path+'/publish',{replyText:next.draftReply,ownerConfirmed:true,expectedDraftRevision:next.draftRevision},true);
  assert.equal(sent.review.delivery,'store_only');
});

test('17 多人分食、各吃多份和分单追问均按实际菜品份数计费',async t=>{
  const a=fixture(t);
  const ask=(query,context)=>a.post('recommend',{query,context});
  const {menu}=await a.state();
  const unit=id=>menu.find(d=>d.id===id).priceCents;
  for(const [query,people,qty] of [['三位只要两碗馄饨合吃',3,2],['两位每人两碗馄饨',2,4],
    ['两大一小，大人各要一碗馄饨，小孩也来一碗馄饨',3,3]]){
    const {parsed:p,recommendation:r}=await ask(query+'，打包，每人四十');
    assert.deepEqual([p.diners,p.budgetYuan,r.boxQty,r.totalCents],[people,people*40,qty,(unit('wonton')+unit('box'))*qty],query);
  }
  const mix=await ask('三人三碗馄饨，其中一碗外带，其余堂食，人均二十五');
  assert.equal(mix.recommendation.items.length,0);
  const take=await ask('先算外带的',mix.context);
  assert.deepEqual([take.parsed.diners,take.recommendation.boxQty,take.recommendation.items[0].qty],[1,1,1]);
  const missing=await ask('来一份砂锅鱼丸');
  assert.equal(missing.recommendation.items.length,0);
  const more=await ask('一共五十',missing.context);
  assert.ok(more.parsed.clarification);
  const fixed=await ask('换成一碗馄饨',more.context);
  assert.equal(fixed.recommendation.totalCents,unit('wonton'));
});

test('18 同日有手工收入时须澄清范围，扫码差额不改写口述原始实收',()=>{
  const date=shopDate(),menu=createSeed().menu;
  const scan={date,type:'revenue',source:'order',items:[{itemId:'hot-dry',qty:3}],amountCents:3600};
  const manual={date,type:'revenue',source:'voice',itemId:'hot-dry',qty:2,amountCents:2400};
  const q='热干面8份应收80元折让10元实收70元，包含扫码';
  const r=parseVoice(q,menu,date,{ledger:[scan]});
  assert.deepEqual([r.entries[0].reportedPaidAmount,r.scan.deductedCents,r.entries[0].amountCents],[70,3600,3400]);
  assert.match(parseVoice(q,menu,date,{ledger:[scan,manual]}).unresolved.join(' '),/重叠/);
  assert.ok(parseVoice('今天收了两百，扫码的三十已经包含了',menu,date,{ledger:[scan]}).unresolved.length);
  const mixed=parseVoice('卖三碗热干面，全部扫码，另进肉八斤每斤20',menu,date,{ledger:[scan]});
  assert.deepEqual(mixed.unresolved,[]);
  assert.deepEqual(mixed.entries.map(i=>[i.type,i.amountCents]),[['expense',16000]]);
});
