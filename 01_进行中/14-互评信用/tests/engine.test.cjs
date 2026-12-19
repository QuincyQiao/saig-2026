'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Q = require('../engine.js');

function sample(id,from,to,at,extra={}) {
  return {id,from,to,at,status:'done',place:'场地'+id,duration:12,ratings:{[from]:5,[to]:5},...extra};
}
const held = orders => [...Q.detect(orders).byId.keys()].sort((a,b)=>a-b);
const totals = (o,p) => {
  const {rows,...result}=Q.compute(o,Q.detect(o),p);
  return result;
};

test('260 笔订单确定可重建，全部可按编号和双方定位',()=>{
  const orders=Q.createOrders();
  assert.deepEqual(orders,Q.createOrders());
  assert.equal(orders.length,260);
  orders.forEach((o,i)=>{
    assert.equal(o.id,i+1);
    assert.ok(o.title && o.place && Number.isInteger(o.at));
    assert.ok(o.from!==o.to && Q.people[o.from] && Q.people[o.to]);
    assert.ok(o.points>0 && o.points<=50);
    if (o.status!=='done') assert.deepEqual(o.ratings,{});
    if (o.status==='breach') assert.ok([o.from,o.to].includes(o.fault));
    if (o.status==='done') assert.ok(o.duration>0);
    for (const [p,n] of Object.entries(o.ratings)) {
      assert.ok([o.from,o.to].includes(+p));
      assert.ok(Number.isInteger(n)&&n>=1&&n<=5);
    }
  });
  assert.equal(Q.time(orders.at(-1).at),'12/18 09:40');
  assert.equal(orders.filter(Q.revealed).length,227);
});

test('初始异常严格限于三组证据，其余 250 笔全部通过',()=>{
  const orders=Q.createOrders();
  const f=Q.detect(orders);
  assert.deepEqual(f.groups.map(gs=>gs.map(g=>g.map(o=>o.id))),
    [[[241,242,243,244]],[[245,246,247]],[[248,249,250]]]);
  assert.equal(f.byId.size,10);
  const ordinary=orders.filter(o=>o.id<241||o.id>250);
  assert.equal(ordinary.length,250);
  assert.deepEqual(held(ordinary),[]);
  assert.ok(ordinary.filter(o=>Q.revealed(o)&&o.ratings[o.to]===5&&o.ratings[o.from]===5).length>=40);
});

test('仅双方整星一次，取消、进行中、违约三类全部禁止评价',()=>{
  const orders=Q.createOrders(), o=orders.at(-1);
  for (const star of [NaN,-1,0,2.5,6,'5',null,Infinity]) assert.throws(()=>Q.rate(o,o.from,star),/整星/);
  assert.throws(()=>Q.rate(o,2,4),/双方/);
  for (const a of orders.filter(o=>o.status!=='done')) {
    for (const actor of Q.pair(a)) assert.throws(()=>Q.rate(a,actor,5),/已完成/);
  }
  Q.rate(o,o.to,1);
  assert.throws(()=>Q.rate(o,o.to,5),/重复/);
  assert.equal(o.ratings[o.to],1);
  Q.rate(o,o.from,4);
  assert.throws(()=>Q.rate(o,o.from,2),/重复/);
  assert.throws(()=>Q.rate(orders[256],orders[256].to,2),/重复/);
});

test('任一方先交，单评不透露星级、不改变分数或核查，双方齐评才反向记星',()=>{
  for (const first of [0,1]) {
    const orders=Q.createOrders(),o=orders.at(-1);
    const before=[totals(orders,0),totals(orders,1)];
    const original=held(orders);
    Q.rate(o,first,first===0?5:3);
    assert.equal(Q.revealed(o),false);
    assert.deepEqual(held(orders),original);
    for (const p of [0,1]) {
      assert.deepEqual(totals(orders,p),before[p]);
      assert.equal(Q.compute(orders,Q.detect(orders),p).rows[0].vote,null);
    }
    Q.rate(o,1-first,first===0?3:5);
    assert.equal(Q.revealed(o),true);
    assert.deepEqual(totals(orders,0),{p:0,done:15,failed:2,held:0,sum:60,count:15,total:17,rate:'88.2%',avg:'4.00',score:'84.9'});
    assert.deepEqual(totals(orders,1),{p:1,done:21,failed:0,held:0,sum:95,count:21,total:21,rate:'100.0%',avg:'4.52',score:'96.2'});
  }
});

test('整组隔离并回溯旧评价，单方先给五星和另一方给四星均不误触',()=>{
  for (const n of [4,5]) {
    const orders=Q.createOrders(), o=orders[253];
    const before=totals(orders,14);
    Q.rate(o,o.to,5);
    assert.equal(held(orders).length,10);
    assert.deepEqual(totals(orders,14),before);
    Q.rate(o,o.from,n);
    if (n===4) {
      assert.equal(held(orders).length,10);
      assert.equal(totals(orders,14).sum,before.sum+4);
    } else {
      assert.deepEqual(held(orders).slice(-4),[251,252,253,254]);
      for(const p of [14,15]) {
        const s=totals(orders,p);
        assert.equal(s.held,4);
        assert.equal(s.score,'95.6');
        const clean=orders.filter(o=>o.id<251||o.id>254);
        assert.deepEqual({...s,held:0},totals(clean,p));
      }
    }
  }
});

test('同伴高频以完成时刻滚动，角色可换，24 小时取等，超一分钟或缺一星放行',()=>{
  const a=[sample(1,1,2,0),sample(2,2,1,360),sample(3,1,2,720),sample(4,2,1,1440)];
  assert.deepEqual(held(a.slice().reverse()),[1,2,3,4]);
  assert.deepEqual(held(a.slice(0,3)),[]);
  a[3].at++;
  assert.deepEqual(held(a),[]);
  a[3].at--;
  a[3].ratings[1]=4;
  assert.deepEqual(held(a),[]);
  a[3].ratings[1]=5;
  a.push(sample(5,1,2,1600));
  assert.deepEqual(held(a),[1,2,3,4,5]);
});

test('跨点闪单要求三人三地、每单至多两分钟、总窗至多十分钟，与星级无关',()=>{
  const a=[sample(1,1,0,0,{duration:2}),sample(2,2,0,6,{duration:1}),sample(3,3,0,10,{duration:2,ratings:{}})];
  assert.deepEqual(held(a),[1,2,3]);
  for(const change of [{place:'场地2'},{from:1},{duration:3},{at:11},{to:4},{status:'active'}]) {
    assert.deepEqual(held([...a.slice(0,2),{...a[2],...change}]),[]);
  }
  assert.deepEqual(held([...a,sample(4,4,0,5)]),[1,2,3]);
  assert.equal(totals(a,0).score,'待形成');
  assert.equal(totals(a,0).rate,'—');
});

test('闭环要求三个不同同学、方向闭合、双五星，60 分钟取等且不依赖下单顺序',()=>{
  const a=[sample(1,0,1,0),sample(2,2,0,20),sample(3,1,2,60)];
  assert.deepEqual(held(a),[1,2,3]);
  for(const last of [sample(3,2,1,60),sample(3,1,3,60),sample(3,1,2,61),sample(3,1,2,30,{ratings:{1:5,2:4}}),sample(3,1,2,30,{ratings:{1:5}})]) {
    assert.deepEqual(held([...a.slice(0,2),last]),[]);
  }
});

test('重叠命中只剔除一次，隔离订单不计入任何一方的分子或分母',()=>{
  const a=[sample(1,0,1,0),sample(2,1,2,10),sample(3,2,0,20),
    sample(4,0,1,150),sample(5,1,0,170),sample(6,0,1,180),sample(7,0,4,360,{ratings:{0:4,4:2}})];
  assert.deepEqual([...Q.detect(a).byId.get(1)],[0,2]);
  assert.equal(totals(a,0).held,5);
  assert.equal(totals(a,0).score,'76.0');
  assert.equal(totals(a,1).held,5);
  assert.deepEqual(Q.compute(a,Q.detect(a),1).rows.map(r=>r.o.id),[6,5,4,2,1]);
  assert.equal(totals(a,1).done,0);
  assert.equal(totals(a,2).score,'待形成');
});

test('独立遍历所有参与者复算原始分数，隔离、无责及单方评价不混入',()=>{
  const orders=Q.createOrders(),flags=Q.detect(orders);
  const round=(val,n)=>(Math.round((val+1e-10)*10**n)/10**n).toFixed(n);
  for (const p of Q.people.keys()) {
    const relevant=orders.filter(o=>o.from===p||o.to===p);
    const good=relevant.filter(o=>o.status==='done'&&(o.id<241||o.id>250));
    const failed=relevant.filter(o=>o.status==='breach'&&o.fault===p);
    const stars=good.filter(o=>Object.keys(o.ratings).length===2).map(o=>o.ratings[o.from===p?o.to:o.from]);
    const r=good.length/(good.length+failed.length), m=stars.reduce((a,b)=>a+b,0)/stars.length;
    const s=Q.compute(orders,flags,p);
    assert.equal(s.rows.length,relevant.length);
    assert.equal(s.rate,Number.isFinite(r)?round(r*100,1)+'%':'—');
    assert.equal(s.avg,stars.length?round(m,2):'—');
    assert.equal(s.score,stars.length?round(60*r+8*m,1):'待形成');
  }
});

test('零分母、只有违约、只有未评完成、满分与原始分数恰好半位',()=>{
  const orders=Q.createOrders();
  assert.equal(totals(orders,25).rate,'—');
  assert.equal(totals(orders,25).avg,'—');
  assert.equal(totals(orders,25).score,'待形成');
  assert.equal(totals(orders,24).rate,'0.0%');
  assert.equal(totals(orders,24).score,'待形成');
  assert.equal(totals([orders[259]],0).rate,'100.0%');
  assert.equal(totals([orders[259]],0).score,'待形成');
  assert.equal(totals([sample(1,0,1,0)],0).score,'100.0');
  const set=Array.from({length:16},(_,i)=>sample(i,0,i+1,i*1441,
    i===0?{}:{status:'breach',fault:0,ratings:{}}));
  assert.equal(totals(set,0).rate,'6.3%');
  assert.equal(totals(set,0).score,'43.8');
});

test('存储只重放合法提交，禁止覆盖，复原后无残留',()=>{
  const entries=[[260,0,2],[260,0,4],[257,3,5],[259,25,5],[260,1,6],null,[500,1,1],[260,1,3]];
  const {orders,history}=Q.restore(entries);
  assert.deepEqual(history,[[260,0,2],[260,1,3]]);
  assert.deepEqual(orders[259].ratings,{0:2,1:3});
  assert.deepEqual(Q.restore([]).orders,Q.createOrders());
});

const task={from:0,to:1,title:'帮忙搬运社团展板',place:'艺术楼',points:10,at:Date.UTC(2026,11,18,11)/60000};
test('新单先接单，确认完成后双方各评一次，兼容旧版保存的评价',()=>{
  const entries=[[260,0,4],['create',261,task]];
  const {orders}=Q.restore(entries),o=orders.at(-1);
  assert.equal(o.status,'active');
  assert.deepEqual(totals(orders,0),totals(Q.createOrders(),0));
  assert.throws(()=>Q.apply(orders,[261,0,5]),/已完成/);
  assert.throws(()=>Q.apply(orders,['done',261,task.at-1]),/时间/);
  const end=['done',261,task.at+7];
  Q.apply(orders,end);
  assert.equal(o.duration,7);
  assert.equal(o.at,task.at+7);
  assert.throws(()=>Q.apply(orders,['cancel',261,task.at+8]),/进行中/);
  assert.equal(totals(orders,0).done,16);
  Q.apply(orders,[261,0,5]);
  assert.equal(Q.revealed(o),false);
  Q.apply(orders,[261,1,3]);
  assert.equal(totals(orders,0).score,'85.3');
  assert.deepEqual(Q.restore([...entries,end,[261,0,5],[261,1,3]]).orders,orders);
  assert.deepEqual(Q.restore([]).orders,Q.createOrders());
});

test('新增时拒绝同一人、无效输入与伪造编号，取消不计分且不能改为完成',()=>{
  const orders=Q.createOrders();
  for (const bad of [{from:1},{from:26},{to:'1'},{to:-1},{points:0},{points:51},{points:1.5},{points:'5'},
      {title:'  '},{title:'a'.repeat(41)},{place:null},{place:'校'.repeat(25)},{at:NaN}]) {
    assert.throws(()=>Q.apply(orders,['create',261,{...task,...bad}]));
  }
  for (const id of [260,262,'261']) assert.throws(()=>Q.apply(orders,['create',id,task]));
  assert.equal(orders.length,260);
  const entries=[['create',261,{...task,points:50,title:'  搬展板  ',status:'done',ratings:{0:5}}],['cancel',261,task.at]];
  const restored=Q.restore([...entries,['done',261,task.at],[261,1,4]]);
  assert.deepEqual(restored.history,entries);
  assert.deepEqual(restored.orders.at(-1).ratings,{});
  assert.equal(restored.orders.at(-1).title,'搬展板');
  assert.equal(restored.orders.at(-1).status,'cancel');
  for (const p of Q.pair(task)) assert.deepEqual(totals(restored.orders,p),totals(orders,p));
});

test('新任务同样参与跨点闪单、同伴高频和三人闭环核查',()=>{
  for (const [rule,pairs] of [
    [[0,1],[1,0],[0,1],[0,1]],
    [[0,1],[2,1],[3,1]],
    [[0,1],[1,2],[2,0]]
  ].entries()) {
    const entries=pairs.flatMap(([from,to],i)=>{
      const id=261+i;
      return [['create',id,{...task,from,to,place:'场地'+i}],['done',id,task.at],[id,from,5],[id,to,5]];
    });
    const {orders}=Q.restore(entries);
    const hits=Q.detect(orders).byId;
    assert.equal(hits.size,10+pairs.length);
    for(const o of orders.slice(260)) assert.deepEqual([...hits.get(o.id)],[rule]);
    assert.equal(totals(orders,0).score,totals(Q.createOrders(),0).score);
  }
});
