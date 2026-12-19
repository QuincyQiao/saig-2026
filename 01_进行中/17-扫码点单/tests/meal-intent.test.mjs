import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseQuestion,recommend,recommendWithWorkAI} from '../lib/assistant.mjs';
import {evaluateOrderLocally,judgeOrder} from '../lib/judge.mjs';
import {testServer} from './support/http.mjs';
import {OrderStore} from '../lib/orders.mjs';
import {quote} from '../lib/pricing.mjs';
import {salesSummary} from '../lib/sales.mjs';
const menu=JSON.parse(readFileSync(new URL('../data/menu.json',import.meta.url)));
const parse=(q,options={})=>parseQuestion(q,menu,'takeaway',options);

test('人口与预算按最新陈述，修订只动指定条件',()=>{
  const first=recommend(menu,{question:'两大一小人均二十孩子免辣，打包，别加蛋'});
  const p=first.intent;
  assert.deepEqual([p.people,p.budgetCents,p.spiceMax,p.mode],[3,6000,0,'takeaway']);
  assert.ok(p.avoidAllergens.includes('alcohol'));
  assert.ok(first.cards.length);
  for(const c of first.cards)assert.ok(c.totalCents<=6000 && c.boxCount===3);
  const r=recommend(menu,{question:'临时改成四位，不打包就在店里吃',previous:first.context});
  assert.deepEqual([r.intent.people,r.intent.budgetCents,r.mode],[4,8000,'dine']);
  assert.ok(r.intent.avoidAllergens.includes('egg'));
  assert.ok(r.cards.every(c=>!c.boxCount));
  const after=parse('一共四十不是人均四十',{previous:r.context});
  assert.deepEqual([after.people,after.budgetCents,after.perPersonCents],[4,4000,null]);
  assert.equal(parse('不是三人，实到五位，平均每人二十三块五').budgetCents,11750);
  assert.equal(parse('本来六位，少了两人，预算五十八').people,4);
  assert.equal(parse('两个人临时改口变成四位，堂食改外带').mode,'takeaway');
  assert.equal(parse('改微辣',{manualNotes:['免辣']}).spiceMax,0);
});
test('混合履约分单，忌口不明时不凑单，点名单独按份核价',()=>{
  for(const question of ['三人只一份打包','一位外带，两位堂食','我们仨，外带一份，其余店里吃','三位，两份堂食，一份带走']){
    const r=recommend(menu,{question});
    assert.deepEqual(r.groups.map(g=>g.qty),[2,1],question);
    assert.deepEqual(r.cards,[]);
    assert.match(r.reply,/分.+单/);
    assert.equal(evaluateOrderLocally(menu,{question}).recommended_combo,null);
  }
  for(const question of ['我们三人，其中一份免辣，另两份要重辣','不吃芹菜，预算四十','有荞麦过敏','二到四人吃']){
    const r=recommend(menu,{question});
    assert.deepEqual(r.cards,[],question);
    assert.ok(r.clarification);
  }
  const r=recommend(menu,{question:'三位，两份热干面一碗馄饨，六十元以内'});
  assert.ok(r.cards.length);
  const idQty=Object.fromEntries(r.cards[0].items.map(l=>[l.id,l.qty]));
  assert.deepEqual(idQty,{'hot-dry':2,wonton:1});
  const neg=recommend(menu,{question:'先别推荐热干面，两个人三十五块'});
  assert.ok(neg.cards.length && neg.cards.every(c=>c.items.every(l=>l.id!=='hot-dry')));
  const order=new OrderStore();
  const q=quote(menu,[{id:'egg',qty:1}]);
  assert.throws(()=>order.create({items:q.lines,mode:'dine',table:1,clientTotalCents:q.totalCents,avoidAllergens:['egg']},menu),/忌口/);
  assert.equal(salesSummary([{awaitingApproval:true,totalCents:300,lines:q.lines}]).count,0);
});
test('结构化补充必须有原文依据，编造、减份、冲突与超时均安全回退',async()=>{
  const question='备四双筷子，手头就八十，先别推荐热干面，手机' + '138'.padEnd(11, '0');
  const invoke=work=>recommendWithWorkAI(menu,{question,work,env:{SAIG_AI_WORK_TIMEOUT_MS:40}});
  const fields=[{field:'people',value:4,quote:'四双筷子'},{field:'budgetYuan',value:80,quote:'手头就八十'}];
  const legal=await invoke(async (id,opts)=>{
    assert.equal(id,'17');assert.doesNotMatch(JSON.stringify(opts.input),/1[3-9]\d{9}/);
    return {ok:true,data:{fields,cards:[{items:[{id:'wonton',qty:4}]}]}};
  });
  assert.deepEqual([legal.intent.people,legal.intent.budgetCents,legal.cards[0].totalCents],[4,8000,6000]);
  const checked=await judgeOrder({menu,body:{question},verified:legal,skipRemote:true});
  assert.equal(checked.recommended_combo.people,4);
  assert.equal(checked.recommended_combo.totalCents,legal.cards[0].totalCents);
  const rejected=await invoke(async()=>({ok:true,data:{fields:[{field:'people',value:12,quote:'四双筷子'}],people:12,mode:'takeaway',cards:[{items:[{id:'hot-dry',qty:1}]}]}}));
  assert.equal(rejected.aiMode,'local-fallback');
  assert.equal(rejected.mode,'dine');
  const less=await invoke(async()=>({ok:true,data:{fields,cards:[{items:[{id:'wonton',qty:1}]}]}}));
  assert.ok(less.cards.every(c=>c.items.filter(l=>['noodle','wonton'].includes(menu.items.find(d=>d.id===l.id).category)).reduce((n,l)=>n+l.qty,0)===4));
  assert.equal((await invoke(()=>new Promise(()=>{}))).aiMode,'local-fallback');
});

test('各组人数、逐人份数和全桌预算的追问不会被下一轮无关修改冲掉',()=>{
  const turn=(question,previous)=>recommend(menu,{question,previous});
  for(const q of ['两位大人带一个孩子','两个孩子一个大人','两位大人加小孩一名']){
    const r=turn(q+'，人均预算二十五，孩子免辣');
    assert.deepEqual([r.intent.people,r.intent.budgetCents,r.intent.spiceMax],[3,7500,0],q);
  }
  assert.equal(parse('一位爱吃辣一位不吃辣').people,2);
  const group=turn('这桌四个人，堂食三位，另一个外带，一共六十');
  assert.deepEqual(group.groups.map(g=>g.qty),[3,1]);
  const dine=turn('先点堂食',group.context);
  assert.equal(dine.intent.people,3);
  assert.equal(dine.cards.length,0);
  const pending=turn('不加辣',dine.context);
  assert.equal(pending.cards.length,0);
  const set=turn('这单预算四十五',pending.context);
  assert.ok(set.cards.length&&set.cards.every(c=>c.totalCents<=4500&&!c.boxCount));
  assert.equal(set.intent.spiceMax,0);
  const each=turn('一人一碗热干面，三人');
  const extra=turn('再来一人',each.context);
  assert.equal(extra.intent.requested[0].qty,4);
  assert.equal(turn('外带',turn('两到三人吃').context).cards.length,0);
  assert.equal(parse('先四人打包，改五个人').mode,'takeaway');
});

test('配餐与核验共用本次条件，确认库存、盒费、追改和原始备注',async t=>{
  const app=await testServer({persist:false});
  t.after(()=>app.close());
  const call=async body=>{
    const r=await app.fetch(app.url+'/api/assistant/recommend',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...body,includeJudge:true,verified:{intent:{people:20}}})});
    const data=await r.json();
    assert.equal(r.status,200,data.message);
    return data;
  };
  const first=await call({question:'三人，人均二十五，一份热干面，其余随便，带走'});
  const combo=first.judge.recommended_combo;
  assert.equal(combo.people,3);
  assert.deepEqual(combo.items.map(l=>[l.id,l.qty]),first.cards[0].items.map(l=>[l.id,l.qty]));
  assert.equal(combo.boxCount,3);
  assert.ok(first.cards.every(c=>c.items.find(l=>l.id==='hot-dry').qty===1));
  const mixed=await call({question:'改成其中一份打包',context:first.context});
  assert.equal(mixed.judge.recommended_combo,null);
  assert.deepEqual(mixed.cards,[]);
  const stock=structuredClone(menu);
  stock.items.find(i=>i.id==='box').stock=2;
  const out=recommend(stock,{question:'三人打包'});
  assert.deepEqual(out.cards,[]);
  stock.items.find(i=>i.id==='hot-dry').stock=1;
  assert.deepEqual(recommend(stock,{question:'两碗热干面'}).cards,[]);
  assert.deepEqual(recommend(menu,{question:'不要牛肉和芋头'}).cards,[]);
  const corrected=parse('改成三碗',{previous:recommend(menu,{question:'两碗热干面'}).context});
  assert.deepEqual([corrected.people,corrected.requested[0].qty],[3,3]);
  assert.equal(parse('改到五十',{previous:recommend(menu,{question:'两人预算四十'}).context}).budgetCents,5000);
  const q=quote(menu,[{id:'egg',qty:1}]);
  const order=new OrderStore();
  assert.throws(()=>order.create({items:q.lines,mode:'dine',table:1,clientTotalCents:q.totalCents,notes:['蛋过敏']},menu),/忌口/);
});

test('分食、分人点同一道与每人多份时，人均预算看人数，包装和库存看份数',()=>{
  for(const [question,people,qty] of [
    ['两大一小，两个大人各来一碗馄饨，孩子也来一碗馄饨',3,3],
    ['三位合吃，只要两碗馄饨',3,2],
    ['两人，每人两碗馄饨',2,4],
    ['三个人，一人一碗馄饨，另外再加一碗馄饨',3,4]
  ]){
    const q=question+'，外带，人均四十';
    const r=recommend(menu,{question:q});
    assert.deepEqual([r.intent.people,r.intent.budgetCents,r.intent.mainCount],[people,people*4000,qty],q);
    const priced=quote(menu,[{id:'wonton',qty}],'takeaway');
    assert.equal(r.cards[0].boxCount,qty);
    assert.equal(r.cards[0].totalCents,priced.totalCents);
    const check=evaluateOrderLocally(menu,{question:q});
    assert.equal(check.recommended_combo.totalCents,priced.totalCents);
    for(const id of ['box','wonton']){
      const limited=structuredClone(menu);
      limited.items.find(d=>d.id===id).stock=qty-1;
      assert.equal(recommend(limited,{question:q}).cards.length,0);
      assert.equal(evaluateOrderLocally(limited,{question:q}).recommended_combo,null);
    }
  }
});

test('未知菜名、未定人数和不明分组不因下一次只改预算而消失',()=>{
  for(const [q,fix] of [['来两份鲜肉锅贴','改成两碗馄饨'],['两人，第三个人不一定来','确定三位'],
    ['三人，既有外带也有堂食','全都堂食'],['两位，一位不辣一位重辣','统一免辣']]){
    const first=recommend(menu,{question:q});
    const keep=recommend(menu,{question:'人均四十',previous:first.context});
    for(const r of [first,keep])assert.ok(r.clarification&&!r.cards.length,q);
    const next=recommend(menu,{question:fix,previous:keep.context});
    assert.ok(next.cards.length,next.reply);
  }
});
