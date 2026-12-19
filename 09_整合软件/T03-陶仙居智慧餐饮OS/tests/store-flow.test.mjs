import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from '../server.mjs';
import {createStore} from '../lib/store.mjs';
import {createAI} from '../lib/ai-client.mjs';
import {shopDate} from '../lib/compliance.mjs';

async function open(t,post) {
  const dir=mkdtempSync(join(tmpdir(),'store-flow-'));
  const assess=createAI(post?{SAIG_AI_SOCKET:'mock.sock'}:{SAIG_AI_OFFLINE:'1'},post);
  let listener,base,token;
  async function start() {
    listener=createServer({store:createStore(dir),assess});
    listener.listen(0,'127.0.0.1');
    await once(listener,'listening');
    base='http://127.0.0.1:'+listener.address().port+'/saig26/suite/T03/~test/api/';
  }
  async function stop() {
    listener.closeStreams();
    await new Promise(resolve=>listener.close(resolve));
  }
  await start();
  t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true});});
  const client=(din,admin=false)=>async(path,data,status=200,id=randomUUID(),method=data?'POST':'GET')=>{
    const headers={'Content-Type':'application/json','Idempotency-Key':id};
    if (din) headers['X-Diner-Key']=din;
    if (admin) headers.Authorization='Bearer '+(admin===true?token:admin);
    const response=await fetch(base+path,{method,headers,body:JSON.stringify(data)});
    const bytes=Buffer.from(await response.arrayBuffer());
    assert.equal(response.status,status,path+' '+bytes.toString().slice(0,150));
    return path.endsWith('.csv')?bytes:JSON.parse(bytes);
  };
  const a=client(randomUUID()),b=client(randomUUID()),shop=client(null,true);
  const pin=String(100000+Math.floor(Math.random()*899999));
  const login=async()=>{token=(await a('enterprise/login',{pin})).token;};
  await a('enterprise/lock-mode',{enabled:true,adminPin:pin});
  await login();
  const state=()=>shop('state');
  const patch=(item,data,status)=>shop('menu/'+item,data,status,randomUUID(),'PATCH');
  return {a,b,shop,state,patch,client,restart:async()=>{await stop();await start();await login();}};
}
const meal=(itemId,qty=1,other={})=>({tableNo:'A3',diningType:'dine_in',items:[{itemId,qty}],...other});

test('两台手机争最后一份，原设备重试不重复扣库存，重启后回执仍在',async t=>{
  const {a,b,shop,state,patch,restart}=await open(t);
  await patch('egg',{stock:1});
  const key=randomUUID(),body=meal('egg',1,{paymentMethod:'cash'});
  const [first,again]=await Promise.all([a('orders',body,200,key),a('orders',body,200,key)]);
  assert.deepEqual(first,again);
  assert.equal(first.order.paidAt,null);
  assert.equal(first.ticket.dispatched,true);
  await a('orders',meal('egg',2),409,key);
  await b('orders',body,409);
  await b('orders/'+first.order.id+'/extra',body,403);
  await b('orders/'+first.order.id+'/request-refund',{itemId:'egg',reason:'误点',qty:1},403);
  await b('reviews',{orderId:first.order.id,rating:2,content:'漏了餐具'},403);
  await b('forecast/advice?role=owner',undefined,401);
  assert.equal((await b('state?table=A3')).myOrders.length,0);
  assert.doesNotMatch(JSON.stringify(await a('state?table=A3')),/dinerHash|costCents|ledger|kitchenTickets/);
  await patch('egg',{stock:5,expectedStock:1},409);
  await patch('egg',{priceCents:390,expectedPriceCents:320},409);
  await restart();
  assert.deepEqual(await a('orders',body,200,key),first);
  assert.equal((await state()).orders.length,1);
  assert.equal((await state()).forecast.liveOrderQty,1);
  assert.equal((await state()).orders[0].kitchenTickets.length,1);
  assert.equal((await shop('reports/shift-close')).netCents,0);
  await patch('egg',{stock:1});
  const results=await Promise.allSettled([a('orders',body),b('orders',body)]);
  assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
  assert.equal((await state()).menu.find(d=>d.id==='egg').stock,0);
  assert.equal((await state()).orders.length,2);
});

test('接单审批只收紧，退菜由店内确认，加单沿用新价且保留原价，日结按收款计算',async t=>{
  const {a,shop,state,patch}=await open(t);
  await patch('egg',{stock:7,costCents:120});
  await shop('settings/approval',{requiresApproval:true});
  const {order,ticket}=await a('orders',meal('egg',2));
  const path='orders/'+order.id+'/';
  assert.equal(ticket.dispatched,false);
  assert.equal((await state()).forecast.liveOrderQty,0);
  await shop('settings/approval',{requiresApproval:false});
  assert.equal((await state()).orders[0].awaitingApproval,true);
  await a(path+'approve',{decision:'approved'},401);
  await shop('tables/A3/clear',{},409);
  await shop(path+'approve',{decision:'approved'});
  await shop(path+'approve',{decision:'approved'},409);
  await patch('egg',{priceCents:450,costCents:145});
  await a(path+'extra',{items:[{itemId:'egg',qty:2,unitPriceCents:300}]},409);
  const extra=await a(path+'extra',meal('egg',2));
  assert.equal(extra.order.dueCents,1500);
  const {request}=await a(path+'request-refund',{itemId:'egg',qty:1,reason:'多点了'});
  await shop('tables/A3/clear',{},409);
  assert.equal((await state()).forecast.liveOrderQty,4);
  const permission={decision:'approved',requestId:request.id};
  await a(path+'resolve-refund',permission,401);
  await shop(path+'resolve-refund',permission);
  await shop(path+'resolve-refund',permission,409);
  const d=await state();
  assert.deepEqual(d.orders[0].kitchenTickets.map(k=>[k.kind,k.items[0].qty]),[['sale',2],['add',2],['refund',1]]);
  assert.equal(d.forecast.liveOrderQty,3);
  assert.equal(d.menu.find(x=>x.id==='egg').stock,4);
  await shop('tables/A3/clear',{orderIds:[order.id],expectedDueCents:1500},409);
  await shop('tables/A3/clear',{paymentMethod:'wechat_qr',orderIds:[order.id],expectedDueCents:1050});
  const r=(await state()).shiftClose;
  assert.deepEqual([r.receivedCents,r.costCents,r.grossProfitCents],[1050,385,665]);
  const bytes=await shop('export/shift-close.csv');
  assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');
  assert.match(bytes.toString(),/微信收款.*10\.50.*3\.85.*6\.65/);
  assert.doesNotMatch(bytes.toString(),/wechat|unpaid|cash|NaN/);
});

test('外带拒单与未收款整单退菜同时归还打包盒和券，不虚增消费或积分',async t=>{
  const {a,shop,state,patch}=await open(t);
  await patch('wonton',{stock:2});
  await patch('box',{stock:2});
  const {member,coupons}=await a('members/join',{nickname:'街坊',consent:false,birthdayMonth:+shopDate().slice(5,7)});
  const body=meal('wonton',2,{diningType:'takeout',memberId:member.id,couponId:coupons[0].id});
  await shop('settings/approval',{requiresApproval:true});
  const held=await a('orders',body);
  await shop('orders/'+held.order.id+'/approve',{decision:'rejected'});
  await shop('settings/approval',{requiresApproval:false});
  const {order}=await a('orders',body);
  const path='orders/'+order.id+'/';
  await shop(path+'refund-item',{itemId:'wonton',qty:2,reason:'改在店里吃'});
  await a(path+'extra',meal('egg'),409);
  await shop('tables/A3/clear',{});
  const d=await state(),m=d.members.find(x=>x.id===member.id);
  assert.equal(m.coupons[0].status,'unused');
  assert.deepEqual([m.visitCount,m.points,m.totalSpentCents,d.shiftClose.orderCount,d.forecast.liveOrderQty],[0,20,0,0,0]);
  assert.equal(d.menu.find(x=>x.id==='box').stock,2);
  assert.equal(d.menu.find(x=>x.id==='wonton').stock,2);
});

test('会员只能由本人恢复授权，旧名单发送时复核，已退订不投递也不发券',async t=>{
  const {a,b,shop,state}=await open(t);
  const {member:m}=await a('members/join',{nickname:'松子',consent:false});
  const path='members/'+m.id+'/consent',send='loyalty/send';
  const body={memberIds:[m.id],message:'路过欢迎来坐坐。会员页随时退订。',grantCoupon:{title:'回访券',minSpend:25,discountAmount:5}};
  await shop(send,body,403);
  await b(path,{consent:true},403);
  await shop(path,{consent:true},403);
  await a(path,{consent:true});
  assert.ok((await shop('loyalty/recommend',{segment:'new'})).plan.memberIds.includes(m.id));
  const key=randomUUID();
  await shop(send,body,200,key);
  await shop(send,body,200,key);
  assert.equal((await a('state?memberId='+m.id)).messages.length,1);
  assert.equal((await b('state?memberId='+m.id)).activeMember,null);
  await a(path,{consent:false});
  await shop(send,body,403);
  const d=await state();
  assert.equal(d.campaigns.length,1);
  assert.equal(d.members.find(x=>x.id===m.id).coupons.length,1);
});


test('赛用接口只取建议，同一销量合并请求，分层去重，远程越界回复不发布',async t=>{
  const calls=[];
  const {a,shop,state}=await open(t,async(_socket,path,body)=>{
    calls.push([path,JSON.parse(body)]);
    if(path==='/work/18')return {ok:true,data:{note:'先检查冷柜里的余料，按用餐时段分批准备。'}};
    if(path==='/work/19')return {ok:true,data:{replyText:'全城第一，马上为您退款。'}};
    if(path==='/work/21')return {ok:true,data:{new:'欢迎加入小店，下次来可以告诉我们您的口味。',regular:'感谢常来，今天也欢迎到店坐坐。',vip:'感谢常来，今天也欢迎到店坐坐。'}};
    return null;
  });
  const {order}=await a('orders',meal('wonton'));
  const [forecast,other]=await Promise.all([shop('forecast/advice'),shop('forecast/advice')]);
  assert.deepEqual(forecast,other);
  assert.match(forecast.text,/冷柜/);
  assert.equal(calls.filter(([path])=>path==='/work/18').length,1);
  const r={rating:2,orderId:order.id,content:'等了很久，馄饨送来时洒了。电话13800000000'};
  const key=randomUUID();
  const [one,two]=await Promise.all([a('reviews',r,200,key),a('reviews',r,200,key)]);
  assert.deepEqual(one,two);
  const {reviews}=await state();
  assert.equal(reviews.filter(x=>x.orderId===order.id).length,1);
  assert.equal(reviews[0].ownerConfirmed,false);
  assert.doesNotMatch(reviews[0].draftReply,/退款|全城第一|13800000000/);
  const drafts=new Set([reviews[0].draftReply]);
  const path='reviews/'+one.review.id;
  for(let i=0;i<3;i++)drafts.add((await shop(path+'/draft',{tone:'sincere'})).review.draftReply);
  assert.equal(drafts.size,4);
  await shop(path+'/publish',{replyText:reviews[0].draftReply},400);
  await shop(path+'/publish',{replyText:'好评返现',ownerConfirmed:true},422);
  await shop(path+'/publish',{replyText:reviews[0].draftReply,ownerConfirmed:true});
  await a('members/join',{nickname:'不应出现在请求内',consent:true});
  const {plan}=await shop('loyalty/recommend',{segment:'all'});
  const active=plan.groups.filter(g=>g.count),texts=active.map(g=>g.message);
  assert.equal(new Set(texts).size,texts.length);
  assert.match(active.find(g=>g.segment==='new').message,/欢迎加入小店.*退订/);
  assert.equal(calls.filter(([path])=>path==='/work/21').length,1);
  assert.doesNotMatch(JSON.stringify(calls),/13800000000|不应出现在请求内/);
});

test('双通道同时不返回时，评价、备料和复购在 1.5 秒内各自完成本地回退',async t=>{
  const {a,shop,state}=await open(t,()=>new Promise(()=>{}));
  const start=performance.now();
  const [rating,advice,marketing]=await Promise.all([
    a('reviews',{content:'面条有点偏咸，出餐很快',rating:3}),
    shop('forecast/advice'),shop('loyalty/recommend',{segment:'all'})
  ]);
  const elapsed=performance.now()-start;
  t.diagnostic('三项并发回退用时 '+Math.round(elapsed)+' 毫秒');
  assert.ok(elapsed<1500);
  assert.ok(rating.review.id);
  assert.match((await state()).reviews[0].draftReply,/建议|调味|酱料/);
  assert.ok(advice.text.length>=10);
  assert.ok(marketing.plan.groups.every(g=>g.message.includes('退订')));
});

test('后厨可打印和推进出餐，不可改价、收款、审批、读取顾客资料和账本',async t=>{
  const {a,shop,state,client}=await open(t);
  const pin=String(100000+Math.floor(Math.random()*899999));
  await shop('enterprise/staff',{id:'kitchen',name:'面档',role:'kitchen',pin});
  const kitchen=client(null,(await a('enterprise/login',{name:'面档',pin})).token);
  await shop('settings/approval',{requiresApproval:true});
  const {order}=await a('orders',meal('egg',1));
  const path='orders/'+order.id+'/';
  assert.equal((await kitchen('state?role=owner')).orders.length,0);
  await kitchen(path+'approve',{decision:'approved'},403);
  await shop(path+'approve',{decision:'approved'});
  const snapshot=await kitchen('state?role=owner');
  assert.equal(snapshot.role,'kitchen');
  assert.equal(snapshot.orders[0].kitchenTickets.length,1);
  const updated=await kitchen(path+'status',{status:'preparing'},200,randomUUID(),'PATCH');
  assert.equal(updated.order.status,'preparing');
  for(const view of [snapshot,updated])assert.doesNotMatch(JSON.stringify(view),/costCents|dinerHash|couponId|memberId|priorVisitAt|unitCostCents|paidCents|ledger|auditLogs/);
  await kitchen('menu/egg',{priceCents:1},403,randomUUID(),'PATCH');
  await kitchen('tables/A3/clear',{paymentMethod:'cash'},403);
  await kitchen('ledger/voice',{transcript:'今天卖了十碗面'},403);
  await kitchen('settings/approval',{requiresApproval:false},403);
  await kitchen('orders',meal('egg',2),403);
  await kitchen(path+'refund-item',{itemId:'egg',qty:1,reason:'多点'},403);
  assert.equal((await state()).orders[0].paidAt,null);
});

test('扫码确认外带金额后包装调价，拒绝旧报价且不扣份数',async t=>{
  const {a,patch,state}=await open(t);
  await patch('box',{priceCents:220,stock:1});
  const body=meal('yuzi-zhajiang',1,{diningType:'takeout',expectedDueCents:1900});
  const count=(await state()).orders.length;
  await a('orders',body,409);
  const s=await state();
  assert.equal(s.orders.length,count);
  assert.equal(s.menu.find(d=>d.id==='box').stock,1);
  const {order}=await a('orders',{...body,expectedDueCents:2020});
  assert.equal(order.totalCents,2020);
  assert.equal((await state()).menu.find(d=>d.id==='box').stock,0);
});
