import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import https from 'node:https';
import {EventEmitter} from 'node:events';
import {Readable} from 'node:stream';
import {fixture} from './http-fixture.mjs';
import {shopDate} from '../lib/compliance.mjs';
import {parseCsv} from '../lib/enterprise-kit.mjs';

const meal=(tableNo='A1',paymentMethod='cash')=>({tableNo,paymentMethod,diningType:'dine_in',items:[{itemId:'egg',qty:2}]});
const close='reports/shift-close';
async function lock(app) {
  await app.post('enterprise/lock-mode',{enabled:true,adminPin:'4271'});
  return (await app.post('enterprise/login',{pin:'4271'})).token;
}

test('商用模式拒绝伪造店长，允许登录员工，顾客下单不能伪造收款',async t=>{
  const app=fixture(t);
  assert.equal((await app.get('tables?role=owner')).tables.length,15);
  await app.get('tables',false,403);
  const token=await lock(app);
  for (const path of ['state?role=owner','posters','tables',close,'export/members.csv','enterprise/backup'])
    await app.get(path,true,401);
  await app.get('state?role=owner',undefined,401);
  for (const path of ['ledger/voice','tables/A1/open','import/menu-csv','orders/X/add-items','orders/X/refund-item'])
    await app.post(path+'?role=owner',{},true,401);
  await app.patch('menu/egg?role=owner',{costCents:1},401);
  for (const role of ['staff','customer']) {
    await app.post('enterprise/staff',{id:role,name:role,role,pin:'5678'},token);
    const auth=(await app.post('enterprise/login',{id:role,pin:'5678'})).token;
    await app.request('PATCH','menu/egg?role=owner',{costCents:125},auth,role==='staff'?200:403);
    await app.get('tables',auth,role==='staff'?200:403);
  }
  const response=await app.post('orders?role=owner',meal(),true);
  assert.equal(response.order.paidAt,null);
  assert.equal(response.order.paymentMethod,'unpaid');
  assert.equal(response.order.paidCents,0);
  assert.doesNotMatch(JSON.stringify(response),/costCents/i);
  assert.equal((await app.get(close,token)).netCents,0);
  await app.post('tables/A1/clear',{paymentMethod:'alipay_qr'},token);
  const state=await app.get('state',token);
  assert.ok(state.orders[0].paidAt);
  assert.equal(state.forecast.liveOrderQty,2);
  assert.equal(state.kpis.todayRevenueCents,600);
  const report=await app.get(close,token);
  assert.equal(report.byPaymentMethod.alipay_qr.costCents,250);
  assert.equal(report.netCents,600);
  app.restart();
  await app.get('tables',true,401);
  assert.equal((await app.get('state?role=customer',token)).role,'customer');
});

test('开台、换台、并桌、加退菜、清台与分支付方式毛利持久化',async t=>{
  const app=fixture(t);
  const post=(path,data={},status)=>app.post(path,data,true,status);
  const initial=(await app.get('tables',true)).tables;
  assert.deepEqual(initial.map(x=>x.tableNo),['A1','A2','A3','A4','A5','A6','A7','A8','B1','B2','B3','B4','B5','B6','外带区']);
  await post('tables/A1/open',{guests:2});
  await post('tables/A1/open',{},409);
  const {order}=await post('orders',{...meal('A1','wechat_qr'),memberId:'M1001'});
  assert.equal(order.costCents,228);
  const target=(await post('tables/A1/transfer',{toTableNo:'B1'})).table;
  assert.equal(target.currentOrderId,order.id);
  await post('tables/B2/open',{guests:3});
  await post('orders',meal('B2'));
  await post('tables/B1/transfer',{toTableNo:'B2'},409);
  const merged=await post('tables/B1/merge',{targetTableNo:'B2'});
  assert.equal(merged.table.guests,5);
  assert.equal(merged.tables.find(t=>t.tableNo==='B1').status,'free');
  const edit='orders/'+order.id+'/';
  await app.patch('menu/egg',{costCents:80,priceCents:400});
  const added=await post(edit+'add-items',{items:[{itemId:'egg',qty:2}]});
  assert.equal(added.order.paidCents,1400);
  assert.equal(added.forecast.liveOrderQty,6);
  const refund={itemId:'egg',qty:1,reason:'点多了'};
  await post(edit+'refund-item',{...refund,qty:5},409);
  const result=await post(edit+'refund-item',refund);
  assert.equal(result.refundCents,400);
  assert.equal(result.forecast.liveOrderQty,5);
  assert.equal(result.order.paidCents,1000);
  app.restart();
  const s=await app.state();
  assert.equal(s.auditLogs[0].reason,'点多了');
  assert.ok(s.orders.every(o=>o.tableNo==='B2'));
  assert.equal(s.members.find(m=>m.id==='M1001').points,102);
  assert.equal(s.kpis.todayRevenueCents,1600);
  const r=await app.get(close,true);
  assert.equal(r.orderCount,2);
  assert.equal(r.receivedCents,2000);
  assert.equal(r.refundCents,400);
  assert.equal(r.costCents,536);
  assert.equal(r.grossMarginRate,(1600-536)/1600);
  assert.equal(r.byPaymentMethod.wechat_qr.netCents,1000);
  assert.equal(r.byPaymentMethod.cash.netCents,600);
  for (const o of s.orders) await app.patch('orders/'+o.id+'/status',{status:'completed'});
  assert.equal((await app.state()).tables.find(t=>t.tableNo==='B2').status,'settled');
  const cleared=await post('tables/B2/clear');
  assert.equal(cleared.table.status,'free');
  assert.equal(cleared.table.currentOrderId,null);
  assert.deepEqual((await app.get('state?table=B2')).myOrders,[]);
  await post('tables/B2/clear',{},409);
  assert.equal((await app.get(close,true)).netCents,1600);
  assert.doesNotMatch(JSON.stringify(await app.get('state?table=B2')),/costCents|ledger|auditLogs/i);
});

test('整单退菜按原价反冲打包盒、营收、备料与参考成本',async t=>{
  const app=fixture(t);
  const {order}=await app.post('orders',{...meal('外带区','coupon'),diningType:'takeout',items:[{itemId:'wonton',qty:1}]});
  await app.patch('menu/box',{priceCents:200,soldOut:true});
  const r=await app.post('orders/'+order.id+'/refund-item',{itemId:'wonton',qty:1,reason:'误点'},true);
  assert.equal(r.refundCents,1600);
  assert.equal(r.order.boxQty,0);
  assert.equal(r.forecast.liveOrderQty,0);
  const report=await app.get(close,true);
  assert.equal(report.byPaymentMethod.coupon.netCents,0);
  assert.equal(report.costCents,0);
  assert.equal(report.grossMarginRate,0);
});

test('CSV 四类导出防公式注入，菜单导入合规、整数分与整批回滚',async t=>{
  const app=fixture(t);
  await app.post('members/join',{nickname:'=SUM(1,2)',consent:false});
  await app.post('orders',meal());
  const imp=csv=>app.post('import/menu-csv',csv,true);
  const result=await imp('name,category,priceCents,costCents,desc\r\n卤蛋,side,350,100,卤制\r\n清汤面,noodle,1500,,"面条,清汤"');
  assert.deepEqual(result.summary,{created:1,updated:1,total:2});
  const menu=(await app.state()).menu;
  assert.equal(menu.find(x=>x.name==='清汤面').costCents,570);
  assert.equal(menu.find(x=>x.id==='egg').priceCents,350);
  for (const row of ['第一名,200','养生汤,350','清汤面,3.5','清汤面,1e3','清汤面,0','"未闭合,50'])
    await app.post('import/menu-csv',{csv:'name,priceCents\n卤蛋,999\n'+row},true,422);
  assert.deepEqual((await app.state()).menu,menu);
  for (const key of ['orders','ledger','members','menu-template']) {
    const text=await app.get('export/'+key+'.csv',true);
    const {rows}=parseCsv(text);
    assert.ok(rows.length);
    if (key==='members') assert.equal(rows[0].nickname,"'=SUM(1,2)");
    if (key==='menu-template') assert.equal((await imp({csv:text})).summary.created,0);
  }
});

test('品牌白名单、切换前自动备份、清空演示数据、校验恢复及重载',async t=>{
  const app=fixture(t);
  const config={brandName:'陶仙居测试店',subtitle:'面馆',address:'示例地址',contactPhone:'示例号码',
    businessHours:'09:00-21:00',accentColor:'#ba3210',paymentQrDataUrl:'data:image/png;base64,AQ=='};
  await app.request('PUT','enterprise/config',{config,ai:{apiKey:'test-placeholder-only'}});
  await app.post('orders',meal());
  for (const owner of [false,true]) {
    const state=await app.get('state',owner);
    assert.deepEqual(state.enterpriseBrand,config);
    assert.doesNotMatch(JSON.stringify(state),/apiKey|test-placeholder-only/);
  }
  const token=await lock(app);
  const backup=await app.get('enterprise/backup',token);
  assert.doesNotMatch(JSON.stringify(backup),/test-placeholder-only|pinHash/);
  const live=await app.post('enterprise/go-live',{confirm:true,keepCatalog:true},token);
  const before=JSON.parse(readFileSync(join(app.dir,'backups',live.backup)));
  assert.equal(before.data.orders.length,1);
  const empty=await app.get('state',token);
  for (const key of ['orders','ledger','reviews','members','campaigns','auditLogs']) assert.deepEqual(empty[key],[]);
  assert.ok(empty.tables.every(t=>t.status==='free'));
  assert.equal(empty.kpis.todayRevenueCents,0);
  assert.equal(empty.forecast.liveOrderQty,0);
  assert.equal(empty.menu.length,backup.data.menu.length);
  await app.post('enterprise/restore',{...backup,data:{}},token,422);
  await app.post('enterprise/restore',{appId:'T03',schemaVersion:1,data:{}},token,422);
  assert.equal((await app.get('state',token)).orders.length,0);
  await app.post('enterprise/restore',{backup},token);
  app.restart();
  const restored=await app.get('state',token);
  assert.deepEqual(restored.orders,backup.data.orders);
  assert.equal(restored.tables[0].currentOrderId,restored.orders[0].id);
  assert.equal(restored.kpis.todayRevenueCents,600);
  await app.get('state',true,401);
});

test('仅新订单与 1–2 星评价触发群通知，不传顾客信息（进程内替身）',async t=>{
  const app=fixture(t),sent=[];
  t.mock.method(https,'request',(_url,_opts,callback)=>{
    const req=new EventEmitter();
    req.end=body=>{
      sent.push(JSON.parse(body));
      callback(Object.assign(Readable.from(['{}']),{statusCode:200}));
    };
    return req;
  });
  await app.post('enterprise/webhooks',{url:'https://example.invalid/hook',channel:'custom'});
  await app.post('orders',{...meal(),notes:['顾客备注']});
  for (const rating of [1,2,3,5]) await app.post('reviews',{rating,content:'顾客反馈'});
  const {logs}=await app.get('enterprise/webhooks/logs');
  assert.deepEqual(sent.map(x=>x.event),['order.created','review.created','review.created']);
  assert.doesNotMatch(JSON.stringify(sent),/顾客反馈|顾客备注/);
  assert.equal(logs.filter(x=>x.ok).length,3);
});

test('旧门店升级不重复记收入，隔日退菜只冲回原单备料',async t=>{
  const app=fixture(t);
  const {order}=await app.post('orders',meal());
  const file=join(app.dir,'store.json');
  const db=new SqlState(file);
  const old=db.read();
  delete old.tables;
  for (const d of old.menu) delete d.costCents;
  old.orders[0]={...order,createdAt:shopDate(-1)+'T04:00:00Z'};
  for (const key of ['paidAt','paymentMethod','dueCents','refundCents']) delete old.orders[0][key];
  const row=old.ledger[0];
  row.date=shopDate(-1);
  for (const key of ['costCents','orderDate','paymentMethod','action']) delete row[key];
  db.write(old);
  app.restart();
  const state=await app.state();
  assert.equal(state.ledger.length,old.ledger.length);
  assert.equal(state.orders[0].costCents,228);
  assert.equal(state.tables[0].currentOrderId,order.id);
  const refund=await app.post('orders/'+order.id+'/refund-item',{itemId:'egg',qty:1,reason:'漏上'},true);
  assert.equal(refund.forecast.liveOrderQty,0);
  const r=await app.get(close,true);
  assert.deepEqual([r.orderCount,r.refundCents,r.netCents,r.costCents],[0,300,-300,-114]);
});
