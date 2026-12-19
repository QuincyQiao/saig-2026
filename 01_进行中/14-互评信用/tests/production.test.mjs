import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const Q = createRequire(import.meta.url)('../engine.js');

const AT = Date.UTC(2026,11,19,10)/60000;
function sample(id,from,to,at,extra={}) {
  return {id,from,to,at,status:'done',place:'场地'+id,duration:12,ratings:{[from]:5,[to]:5},...extra};
}
const held = (orders,decisions=[]) => [...Q.assess(orders,decisions).byId.keys()].sort((a,b)=>a-b);
const score = (orders,flags,p) => Q.compute(orders,flags,p).score;
const star = (base=0) => [sample(1,0,1,base,{duration:3}),sample(2,2,0,base+25,{duration:4}),
  sample(3,0,3,base+50,{duration:3}),sample(4,4,0,base+75,{duration:2})];

// ---------- 四类刷分检测与防误杀 ----------
test('生产核查在默认 260 笔上与历史三规则完全一致，第 4 条不误杀',()=>{
  const orders=Q.createOrders(), legacy=Q.detect(orders), f=Q.assess(orders);
  assert.equal(f.groups.length,4);
  assert.deepEqual(f.groups.slice(0,3).map(g=>g.map(x=>x.map(o=>o.id))),legacy.groups.map(g=>g.map(x=>x.map(o=>o.id))));
  assert.equal(f.groups[3].length,0);
  assert.equal(f.byId.size,10);
  assert.deepEqual(f.cases.map(c=>[c.key,c.status]),
    [['R1:241-242-243-244','pending'],['R2:245-246-247','pending'],['R3:248-249-250','pending']]);
  for (const p of Q.people.keys()) assert.equal(score(orders,f,p),score(orders,legacy,p));
});

test('星型集中：4 位不同对象、≤5 分钟、双五星、120 分钟取等即命中',()=>{
  assert.deepEqual(held(star()),[1,2,3,4]);
  assert.deepEqual([...Q.assess(star()).byId.get(1)],[3]);
  const edge=star(); edge[3].at=120;
  assert.deepEqual(held(edge),[1,2,3,4]);
});

test('星型集中防误杀：缺对象、超时窗、耗时 6 分钟、单方四星、未齐评均放行',()=>{
  const cases=[
    a=>{a[3]=sample(4,1,0,75,{duration:2});},          // 只剩 3 位不同对象
    a=>{a[3].at=121;},                                   // 跨度 121 分钟
    a=>{a[2].duration=6;},                               // 单笔超过 5 分钟
    a=>{a[1].ratings[2]=4;},                             // 一方给四星
    a=>{a[0].ratings={0:5};},                            // 只有一方提交
    a=>{a[0].status='cancel';}                           // 未完成不核查
  ];
  for (const change of cases) { const a=star(); change(a); assert.deepEqual(held(a),[],String(change)); }
  // 历史 detect 口径不启用第 4 条
  assert.equal(Q.detect(star()).byId.size,0);
});

test('四类规则各自的证据链给出时间窗、人物、阈值比对和隔离理由',()=>{
  const sets=[
    [sample(1,0,1,0),sample(2,1,0,360),sample(3,0,1,720),sample(4,1,0,1440)],
    [sample(1,1,0,0,{duration:2}),sample(2,2,0,6,{duration:1}),sample(3,3,0,10,{duration:2})],
    [sample(1,0,1,0),sample(2,1,2,20),sample(3,2,0,60)],
    star()
  ];
  sets.forEach((orders,rule)=>{
    const f=Q.assess(orders), c=f.cases.find(c=>c.rule===rule);
    assert.ok(c,'规则 '+rule+' 应命中');
    const ev=Q.evidence(c);
    assert.equal(ev.name,Q.checks[rule][0]);
    assert.ok(ev.tests.length>=3 && ev.tests.every(t=>t.pass));
    assert.equal(ev.window.span,orders.at(-1).at-orders[0].at);
    assert.deepEqual(ev.orders.map(o=>o.code),orders.map(o=>Q.code(o.id)));
    assert.ok(ev.people.length>=2 && ev.people.includes(ev.focus));
    assert.match(ev.why,/剔除/);
    assert.match(ev.why,/不认定个人违约/);
    assert.equal(ev.statusText,'待复核');
  });
});

// ---------- 人工复核、申诉恢复与审计日志 ----------
test('申诉通过释放整组并恢复计分，确认隔离维持剔除，影响写入日志',()=>{
  const orders=Q.createOrders(), key='R1:241-242-243-244';
  const before=Q.assess(orders);
  const r=Q.review(orders,[],{key,decision:'release',reason:'已核实为社团集中搬运，申诉成立',reviewer:'值班导师',at:AT});
  assert.equal(r.decisions.length,1);
  assert.equal(r.flags.byId.size,6);
  assert.deepEqual([...r.flags.released].sort((a,b)=>a-b),[241,242,243,244]);
  assert.equal(r.flags.cases.find(c=>c.key===key).status,'released');
  assert.equal(r.entry.type,'review');
  assert.equal(r.entry.from,'pending');
  assert.deepEqual(r.entry.impact.map(x=>[x.p,x.before.score,x.after.score]),[[4,'95.4','96.2'],[5,'92.7','93.9']]);
  // 申诉释放的订单在逐单明细中标注并计入
  const row=Q.compute(orders,r.flags,4).rows.find(x=>x.o.id===241);
  assert.equal(row.reason,'申诉释放');
  assert.equal(row.kind,'ok');
  // 释放后可再确认，恢复隔离
  const back=Q.review(orders,r.decisions,{key,decision:'confirm',reason:'复查发现证据不足以支持申诉',reviewer:'互助委员会',at:AT+5});
  assert.equal(back.flags.byId.size,10);
  assert.equal(score(orders,back.flags,4),score(orders,before,4));
  assert.equal(back.entry.from,'released');
});

test('复核入参校验：案件、角色、理由长度、敏感信息、重复状态全部拦截',()=>{
  const orders=Q.createOrders(), base={key:'R2:245-246-247',decision:'confirm',reason:'确认属于刷单行为',reviewer:'平台管理员',at:AT};
  const bad=[
    [{key:'R1:1-2-3-4'},/未找到/],[{decision:'delete'},/确认隔离或申诉/],[{reviewer:'张老师'},/复核角色/],
    [{reason:'短'},/4 至 120/],[{reason:'x'.repeat(121)},/4 至 120/],
    [{reason:'联系 13800138000 处理'},/手机号/],[{reason:'详见 https://example.invalid'},/网址/],[{at:NaN},/时间/]
  ];
  for (const [change,re] of bad) assert.throws(()=>Q.review(orders,[],{...base,...change}),re);
  const once=Q.review(orders,[],base);
  assert.throws(()=>Q.review(orders,once.decisions,base),/已是/);
});

test('被其他未释放案件覆盖的订单不随单个申诉释放；订单变化后案件失效重开',()=>{
  const a=[sample(1,0,1,0),sample(2,1,2,10),sample(3,2,0,20),sample(4,0,1,150),sample(5,1,0,170),sample(6,0,1,180)];
  const f=Q.assess(a), ring=f.cases.find(c=>c.rule===2);
  const r=Q.review(a,[],{key:ring.key,decision:'release',reason:'闭环为课程小组轮值',reviewer:'值班导师',at:AT});
  assert.ok(r.flags.byId.has(1),'订单 1 仍在同伴高频案件中');
  assert.ok(!r.flags.released.has(1));
  // 新增第 7 笔改变同伴高频组成，旧决定的 key 不再匹配，新案件为待复核
  const peerKey=f.cases.find(c=>c.rule===0).key;
  const d=Q.review(a,[],{key:peerKey,decision:'release',reason:'两人为同宿舍互助',reviewer:'值班导师',at:AT}).decisions;
  a.push(sample(7,1,0,200));
  const g=Q.assess(a,d);
  assert.ok(g.cases.filter(c=>c.rule===0).every(c=>c.key!==peerKey && c.status==='pending'));
});

test('复核决定与审计日志可持久化恢复，损坏或含敏感信息的记录被丢弃',()=>{
  const orders=Q.createOrders();
  const r=Q.review(orders,[],{key:'R3:248-249-250',decision:'release',reason:'三人为同一项目组',reviewer:'互助委员会',at:AT});
  const log=[r.entry,{type:'import',at:AT+1,kind:'csv',rows:8,ids:[261,268]},{type:'reset',at:AT+2}];
  const saved=JSON.parse(JSON.stringify({decisions:[...r.decisions,
    {key:'R9:1',decision:'release',reason:'非法规则号',reviewer:'值班导师',at:AT},
    {key:'R1:1-2',decision:'release',reason:'电话 13900001111',reviewer:'值班导师',at:AT,ids:[1,2]},
    null],log:[...log,{type:'hack',at:AT},{type:'review',at:'x'}]}));
  const back=Q.restoreReview(saved);
  assert.deepEqual(back.decisions,r.decisions);
  assert.equal(back.log.length,3);
  assert.deepEqual(Q.assess(orders,back.decisions).byId,r.flags.byId);
  assert.deepEqual(Q.restoreReview(null),{decisions:[],log:[]});
});

// ---------- 批量导入校验与红线 ----------
test('示例 CSV 与 JSON 批次通过校验，重放后形成星型集中待复核案件',()=>{
  for (const kind of ['csv','json']) {
    const orders=Q.createOrders(), r=Q.importBatch(orders,Q.sampleBatch(kind));
    assert.equal(r.ok,true,JSON.stringify(r.errors));
    assert.equal(r.kind,kind);
    assert.equal(r.count,8);
    assert.deepEqual(r.ids,[261,262,263,264,265,266,267,268]);
    assert.equal(orders.length,260,'校验不改动原数组');
    const {orders:after,history}=Q.restore(r.entries);
    assert.equal(history.length,r.entries.length);
    assert.deepEqual(after.slice(260).map(o=>o.status),['done','done','done','done','done','breach','cancel','active']);
    assert.equal(after[265].fault,Q.people.indexOf('唐可'));
    assert.equal(after[260].ref,'B2612-01');
    const f=Q.assess(after);
    assert.deepEqual(f.cases.at(-1).key,'R4:261-262-263-264');
    assert.equal(f.byId.size,14);
  }
});

test('红线：真实身份、支付、信用分字段或疑似敏感值整批拒收',()=>{
  const orders=Q.createOrders();
  const red=Q.importBatch(orders,Q.sampleBatch('redline'));
  assert.equal(red.ok,false);
  assert.equal(red.blocked,true);
  assert.deepEqual(red.entries,[]);
  const head='ref,from,to,title,place,points,start,end,status';
  const row='A-1,林小满,周予安,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,done';
  for (const field of ['studentId','学号','idCard','身份证号','手机号','payAmount','bankCard','creditScore','信用分','email','姓名']) {
    const r=Q.importBatch(orders,`${head},${field}\n${row},x`);
    assert.equal(r.blocked,true,field);
  }
  const values=[['title','联系13912345678'],['place','证件 42010119900101123X'],['title','学号20231234'],
    ['place','www.example.invalid'],['title','someone@example.invalid']];
  for (const [k,v] of values) {
    const item={from:'林小满',to:'周予安',title:'取快递',place:'南门',points:5,start:'2026-12-18 13:00',end:'2026-12-18 13:20',status:'done',[k]:v};
    const r=Q.importBatch(orders,JSON.stringify([item]));
    assert.equal(r.blocked,true,v);
  }
  // 不在虚拟名册的姓名视为疑似真实身份
  const stranger=Q.importBatch(orders,`${head}\nA-1,王小明,周予安,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,done`);
  assert.equal(stranger.blocked,true);
  assert.match(stranger.errors[0].message,/虚拟名册/);
});

test('格式校验：缺字段、未知字段、非法状态时间星级、重复编号与超限均整批不导入',()=>{
  const orders=Q.createOrders();
  const head='ref,from,to,title,place,points,start,end,status,fault,starsByFrom,starsByTo';
  const ok='A-1,V01,V02,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,done,,5,4';
  assert.equal(Q.importBatch(orders,`${head}\n${ok}`).ok,true);
  const bad=[
    'A-1,V01,V02,,南门,5,2026-12-18 13:00,2026-12-18 13:20,done,,5,4',
    'A-1,V01,V01,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,done,,5,4',
    'A-1,V01,V02,取快递,南门,51,2026-12-18 13:00,2026-12-18 13:20,done,,5,4',
    'A-1,V01,V02,取快递,南门,5,2026-02-30 13:00,2026-12-18 13:20,done,,5,4',
    'A-1,V01,V02,取快递,南门,5,2026-12-18 13:00,2026-12-18 12:20,done,,5,4',
    'A-1,V01,V02,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,finished,,5,4',
    'A-1,V01,V02,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,done,,6,4',
    'A-1,V01,V02,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,cancel,,5,',
    'A-1,V01,V02,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,breach,V03,,',
    'A-1,V01,V02,取快递,南门,5,2026-12-18 13:00,2026-12-18 13:20,active,,,',
    'A-1,V01,V02,=cmd(),南门,5,2026-12-18 13:00,2026-12-18 13:20,done,,5,4'
  ];
  for (const line of bad) {
    const r=Q.importBatch(orders,`${head}\n${ok.replace('A-1','A-0')}\n${line}`);
    assert.equal(r.ok,false,line);
    assert.deepEqual(r.entries,[]);
  }
  assert.equal(Q.importBatch(orders,`${head}\n${ok}\n${ok}`).ok,false,'本批重复 ref');
  assert.match(Q.importBatch(orders,`${head},memo\n${ok},x`).errors[0].message,/未知字段/);
  assert.match(Q.importBatch(orders,`${head}\nA-1,V01`).errors[0].message,/列/);
  assert.equal(Q.importBatch(orders,'').ok,false);
  assert.equal(Q.importBatch(orders,'[{').ok,false);
  const many=Array.from({length:501},(_,i)=>ok.replace('A-1','N-'+i)).join('\n');
  assert.match(Q.importBatch(orders,`${head}\n${many}`).errors[0].message,/500/);
  // 已导入的编号再次导入被拒
  const first=Q.restore(Q.importBatch(orders,`${head}\n${ok}`).entries).orders;
  assert.equal(Q.importBatch(first,`${head}\n${ok}`).ok,false);
  // CSV 引号字段与只评一方（封存）
  const quoted=Q.importBatch(orders,`${head}\n"Q-1",V01,V02,"取快递, 顺路",南门,5,2026-12-18 13:00,2026-12-18 13:20,done,,5,`);
  assert.equal(quoted.ok,true);
  const o=Q.restore(quoted.entries).orders.at(-1);
  assert.equal(o.title,'取快递, 顺路');
  assert.equal(Q.revealed(o),false);
});

test('对外只导出脱敏聚合报告：无姓名、编号与个人分数，小样本分段打码，公式自检全通过',()=>{
  const orders=Q.restore(Q.importBatch(Q.createOrders(),Q.sampleBatch('csv')).entries).orders;
  const f=Q.assess(orders), rep=Q.report(orders,f,[],AT);
  assert.equal(Q.personalFree(rep),true);
  const text=JSON.stringify(rep);
  for (const name of Q.people) assert.ok(!text.includes(name));
  assert.ok(!/QD-\d{4}|"score"/.test(text));
  assert.match(rep.redline,/绝不对外提供个人信用分/);
  assert.equal(rep.orders.total,268);
  assert.deepEqual(rep.rules.map(r=>r.orders),[4,3,3,4]);
  assert.equal(rep.selfCheck.passed,rep.selfCheck.checked);
  assert.ok(Object.values(rep.scoreBands).every(v=>v==='<3'||v===0||v>=3));
  assert.equal(Q.personalFree({x:Q.people[0]}),false);
  assert.equal(Q.personalFree({x:'QD-0001'}),false);
  assert.equal(Q.personalFree({x:'V07'}),false);
});

// ---------- 逐公式拆解 ----------
test('逐公式拆解每一步与 compute 一致，隔离订单逐笔列出剔除内容',()=>{
  const orders=Q.createOrders(), f=Q.assess(orders);
  const x=Q.explain(orders,f,0);
  assert.equal(x.rate.expr,'15 ÷ (15 + 2) = 15/17');
  assert.equal(x.rate.exact,'0.8824');
  assert.equal(x.avg.expr,'57 ÷ 14');
  assert.deepEqual(x.score.terms,['60 × 15/17 = 52.9412','8 × 57/14 = 32.5714']);
  assert.equal(x.score.exact,'85.5126');
  assert.equal(x.score.shown,'85.5');
  assert.equal(x.stars.reduce((s,n,i)=>s+n*i,0),x.summary.sum);
  const y=Q.explain(orders,f,4);
  assert.deepEqual(y.excluded.map(o=>o.code),['QD-0244','QD-0243','QD-0242','QD-0241']);
  assert.ok(y.excluded.every(o=>o.rules.includes('同伴高频') && /剔除收星 5 星/.test(o.effect)));
  for (const p of Q.people.keys()) {
    const e=Q.explain(orders,f,p), s=Q.compute(orders,f,p);
    assert.equal(e.score.shown,s.score);
    assert.equal(e.rate.shown,s.rate);
    assert.equal(e.avg.shown,s.avg);
    if (s.score!=='待形成') assert.equal((Math.round(Number(e.score.exact)*10)/10).toFixed(1),s.score);
  }
  const zero=Q.explain(orders,f,25);
  assert.match(zero.rate.expr,/分母为零/);
  assert.deepEqual(zero.score.terms,[]);
  assert.equal(zero.score.shown,'待形成');
  const r=Q.review(orders,[],{key:'R1:241-242-243-244',decision:'release',reason:'申诉成立恢复计分',reviewer:'值班导师',at:AT});
  assert.equal(Q.explain(orders,r.flags,4).restored.length,4);
});

// ---------- 规则沙盒 ----------
test('沙盒：四类刷分注入触发隔离并回到注入前分数，正常单不误杀，原数据不变',()=>{
  const orders=Q.createOrders(), snapshot=JSON.stringify(orders);
  const expect={normal:[],peer:['R1'],flash:['R2'],ring:['R3'],star:['R4']};
  for (const [type,rules] of Object.entries(expect)) {
    const r=Q.simulate(orders,[],{type,person:3});
    assert.deepEqual(r.hits.map(h=>h.key.split(':')[0]),rules,type);
    assert.equal(r.ids[0],261);
    if (type==='normal') {
      assert.deepEqual(r.held,[]);
    } else {
      assert.deepEqual(r.held,r.ids);
      for (const row of r.rows) assert.equal(row.after.score,row.before.score,type+' '+row.p);
      assert.ok(r.rows.some(row=>row.naive.score!==row.before.score),'不隔离时分数会被抬高或变动');
    }
  }
  assert.equal(JSON.stringify(orders),snapshot);
  assert.throws(()=>Q.simulate(orders,[],{type:'x',person:3}),/场景/);
  assert.throws(()=>Q.simulate(orders,[],{type:'star',person:99}),/同学/);
});

// ---------- 双盲互评封存与公开 ----------
test('跨角色双盲：任一方先评只显示已封存，齐评后同时公开，单评不影响核查',()=>{
  for (const first of ['from','to']) {
    const orders=Q.createOrders(), o=orders[253];
    const second=first==='from'?'to':'from';
    assert.deepEqual(Q.sealedView(o),{[o.from]:'未提交',[o.to]:'未提交'});
    Q.rate(o,o[first],5);
    assert.deepEqual(Q.sealedView(o),{[o[first]]:'已封存',[o[second]]:'未提交'});
    assert.equal(Q.assess(orders).byId.size,10);
    Q.rate(o,o[second],5);
    assert.deepEqual(Q.sealedView(o),{[o.from]:5,[o.to]:5});
    assert.equal(Q.assess(orders).byId.size,14);
  }
});

test('违约记录动作仅记违约方一次，并能经历史重放恢复',()=>{
  const task={from:0,to:1,title:'帮忙取打印稿',place:'南门文印店',points:5,at:AT};
  const entries=[['create',261,task],['breach',261,{at:AT+30,fault:1}]];
  const {orders}=Q.restore(entries);
  const o=orders.at(-1);
  assert.equal(o.status,'breach');
  assert.equal(o.fault,1);
  assert.equal(o.duration,30);
  const base=Q.createOrders(), f0=Q.assess(base), f=Q.assess(orders);
  assert.equal(Q.compute(orders,f,1).failed,Q.compute(base,f0,1).failed+1);
  assert.equal(Q.compute(orders,f,0).failed,Q.compute(base,f0,0).failed);
  assert.throws(()=>Q.apply(Q.restore([entries[0]]).orders,['breach',261,{at:AT+1,fault:5}]),/违约方/);
});

test('同伴高频使用第零号规则，非双五星的高频往来仅作提醒，不改变分数',async()=>{
 const {localCreditReasoner}=await import('../lib/credit-judge.mjs');
 const c=Q.assess(Q.createOrders()).cases[0];
 const r=localCreditReasoner({context:{caseData:c}});
 assert.equal(c.rule,0);
 assert.equal(r.checks['检测条件明确'],true);
 assert.equal(r.decision,'CONFIRM_ISOLATION');
 const rows=Array.from({length:6},(_,i)=>sample(i+1,i%2,1-i%2,AT+i*45,{ratings:{0:5,1:4}}));
 const f=Q.assess(rows);
 assert.equal(f.byId.size,0); assert.equal(Q.compute(rows,f,0).done,6);
 assert.deepEqual(Q.frequentPairs(rows).map(g=>g.map(o=>o.id)),[[1,2,3,4,5,6]]);
 assert.equal(Q.frequentPairs(rows.slice(0,3)).length,0);
 assert.equal(Q.frequentPairs(c.items).length,0);
});
