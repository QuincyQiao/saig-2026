import { batch } from '../sqlite-store.mjs';
import { LedgerDB } from '../lib/ledger-db.mjs';
// 直接驱动应用请求处理器。原 API 集成测试另行覆盖真实监听与进程启动。
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { randomBytes } from 'node:crypto';
import { createApp } from '../server.mjs';

const purchase = { requesterId: 'S01', amount: '10.01' };
const verdict = { decision: 'SPLIT', arbitrator: '值班员', opinion: '核对交接记录后确认部分完成' };

function fixture(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'escrow-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const opts = { persist: false, dataFile: join(dir, 'ledger.json'), ...options };
  const { handler, engine } = createApp(opts);
  async function request(url, body, headers = {}, method = body === undefined ? 'GET' : 'POST') {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))]);
    Object.assign(req, { url, method, headers: { host: 'localhost', 'content-type': 'application/json', ...headers } });
    const result = {};
    await handler(req, {
      writeHead(status, h) { result.status = status; result.headers = new Headers(h); },
      end(data) {
        result.text = String(data ?? '');
        if (result.headers.get('content-type').includes('application/json')) result.json = JSON.parse(result.text);
      },
    });
    return result;
  }
  return { engine, request, opts };
}

async function disputed(request, amount = '10.01') {
  const { json: { order } } = await request('/api/orders', { ...purchase, amount });
  const path = '/api/orders/' + order.id;
  assert.equal((await request(path + '/accept', { runnerId: 'S02' })).status, 200);
  const r = await request(path + '/dispute', { actorId: 'S01', reason: '数量不符', evidenceTags: ['签收单'] });
  assert.deepEqual(r.json.order.dispute.evidenceTags, ['签收单']);
  return path;
}

test('首页、子路径、查询串、CSP、同源静态资源与导出', async t => {
  const { request } = fixture(t);
  for (const base of ['/', '/saig26/run/13/~room/']) {
    const r = await request(base + '?autodemo=1');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
    for (const [, target] of r.text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (target.startsWith('#') || target === 'data:,') continue;
      assert.ok(target.startsWith('./'));
      assert.equal((await request(base + target.slice(2) + '?v=13')).status, 200);
    }
    const js = await request(base + 'app.js');
    assert.doesNotMatch(js.text, /['"`]\/(api|state-diagram)|https?:\/\//);
    assert.match((await request(base + 'state-diagram.svg?x')).text, /ARBITRATED_SPLIT/);
    assert.equal((await request(base + 'api/health?check=true')).json.realPayment, false);
    assert.equal((await request(base + 'api/orders?v=13', purchase, {origin:'http://localhost'})).status, 201);
  }
  assert.equal((await request('/%ZZ')).status, 400);
  assert.equal((await request('/data/ledger.json')).status, 404);
});

test('按北京时间回放日终、结算后再冻结、订单分布与两种导出相符', async t => {
  let now = Date.parse('2026-12-18T15:59:59Z');
  const { request } = fixture(t, { now: () => now });
  const path = await disputed(request);
  now += 1000;
  await request(path + '/resolve', { ...verdict, runnerPercent: 50 });
  await request('/api/orders', { requesterId:'S02', amount: '3.00' });
  const past = (await request('/api/report?date=2026-12-18')).json.report;
  assert.equal(past.ok, true);
  assert.equal(past.totals.frozen, 1001);
  assert.equal(past.statuses.find(x => x.status === 'DISPUTED').count, 1);
  assert.deepEqual(past.daily, { frozen: 1001, released: 0, refunded: 0 });
  const report = (await request('/api/report')).json.report;
  const a = report.totals;
  assert.equal(report.ok, true);
  assert.equal(a.issued, 600000);
  assert.equal(a.frozen + a.otherAvailable + a.settled, a.issued);
  assert.equal(a.settled, 701);
  assert.equal(a.available + a.frozen, a.issued);
  assert.equal(a.difference, 0);
  assert.equal(report.mismatches, 0);
  assert.ok(report.checks.every(c => !c.diff));
  assert.deepEqual(report.daily, { frozen:300, released:501, refunded:500 });
  assert.equal(report.statuses.reduce((n,b) => n+b.count,0), 2);
  assert.equal(report.statuses.find(b => b.status === 'ARBITRATED_SPLIT').amountCents, 1001);
  const json = await request('/api/report.json');
  assert.deepEqual(json.json,report);
  assert.match(json.headers.get('content-disposition'),/2026-12-19.json/);
  const csv = await request('/api/report?format=csv');
  assert.match(csv.headers.get('content-type'), /^text\/csv/);
  assert.match(csv.text, /^\uFEFF日终对账核验报告/);
  assert.match(csv.text,/ARBITRATED_SPLIT,1,10.01/);
  assert.match(csv.text,/6000.00,5997.00,5989.99,3.00,7.01,0.00/);
  for (const date of ['2026-12-20','2026-02-30','x','2026-12-17']) {
    assert.equal((await request('/api/report?date=' + date)).status,400);
  }
});

test('风控变更、拒绝回滚、额度、冻结明细和筛选', async t => {
  const {request,engine} = fixture(t);
  const patch = { singleLimit: 20, dailyLimit: 35, timeoutSeconds: 5, operator: '值班甲' };
  assert.equal((await request('/api/config',patch,{},'PATCH')).status,200);
  for (const bad of [{operator:{}},{operator:'S01'},{timeoutSeconds:[10]},{dailyLimit:'1000.01'}]) {
    assert.ok((await request('/api/config',{singleLimit:10,...bad})).status >= 400);
    assert.equal(engine.getConfig().singleLimit,'20.00');
  }
  const path = await disputed(request);
  const a = (await request('/api/accounts')).json.accounts[0];
  assert.deepEqual([a.dailyUsedToday,a.dailyRemaining,a.frozen],[1001,2499,1001]);
  assert.equal(a.frozenOrders[0].id,path.split('/').at(-1));
  assert.equal((await request('/api/orders?studentId=S02&q=m13-0001&status=DISPUTED')).json.orders.length,1);
  assert.equal((await request('/api/orders?studentId=S03')).json.orders.length,0);
  await request('/api/config/reset', {operator:'值班乙'});
  const log = (await request('/api/state')).json.configLog;
  assert.equal(log.length,2);
  assert.equal(log[0].operator,'值班甲');
  assert.deepEqual(log[0].after,log[1].before);
  assert.equal(log[1].after.singleLimit,'50.00');
  assert.equal(engine.state.audit.filter(e => e.action === 'config').length,2);
});

test('争议补证只追加、奇数分与精确分账、审计保留及重启防篡改', async t => {
  const {request,engine,opts} = fixture(t,{persist:true,auditKey:randomBytes(32).toString('hex')});
  for (const [split,expected] of [[{runnerPercent:50},501],[{runnerAmount:'3.33'},333]]) {
    const path = await disputed(request);
    const evidence = {actorId:'S02', reason:'已送达一件', evidenceTags:['交接记录','签收单'], idempotencyKey:'ev-'+expected};
    assert.equal((await request(path+'/evidence',{...evidence,actorId:'S03'})).status,403);
    assert.equal((await request(path+'/evidence',evidence)).status,200);
    assert.equal((await request(path+'/evidence',evidence)).json.replayed,true);
    for (const invalid of [{runnerPercent:[50]}, {runnerPercent:true}, {runnerPercent:0}, {runnerAmount:'1',runnerPercent:25}]) {
      assert.equal((await request(path+'/resolve',{...verdict,...invalid})).status,400);
    }
    const {json:{order}} = await request(path+'/resolve',{...verdict,...split});
    assert.equal(order.dispute.supplements.length,1);
    assert.equal(order.history.at(-2).event,'EVIDENCE');
    assert.deepEqual(order.settlement,{releasedCents:expected,refundedCents:1001-expected});
    const [,r,f] = (await request(path)).json.ledger;
    assert.equal(r.txId,f.txId);
    assert.match(r.memo,/交接记录/);
    assert.equal((await request(path+'/evidence',{...evidence,idempotencyKey:'late'})).status,409);
    const audit = (await request('/api/audit?orderId='+order.id)).json;
    assert.equal(audit.audit.ok,true);
    assert.deepEqual(audit.entries.map(e=>e.action),['create','accept','dispute','evidence','resolve']);
    assert.equal(audit.entries.at(-1).details.arbitration.opinion,verdict.opinion);
  }
  const before = engine.state.audit.at(-1).hash;
  await request('/api/reset',{});
  const restored = createApp(opts).engine;
  assert.equal(restored.state.audit.at(-1).previous,before);
  assert.equal(restored.reconcile().audit.ok,true);
  restored.state.audit[1].action = 'modified';
  assert.equal(restored.reconcile().ok,false);
  const db=new LedgerDB(opts.dataFile);
  batch(db.path,[{sql:'UPDATE audit SET value=? WHERE seq=2',args:[JSON.stringify(restored.state.audit[1])]}],{write:true});
  assert.throws(()=>createApp(opts),/校验失败/);
  assert.equal(db.read().audit[1].action,'modified');
});

test('并发争抢每日额度、重复提交及竞争终局不重复记账', async t => {
  const {request,engine} = fixture(t);
  const burst = (n, fn) => Promise.all(Array.from({length:n},(_,i)=>fn(i)));
  const created = await burst(60,i=>request('/api/orders',{...purchase,amount:10,idempotencyKey:'c'+i}));
  assert.equal(created.filter(x=>x.status===201).length,20);
  assert.equal(created.filter(x=>x.json.error?.code==='DAILY_LIMIT_EXCEEDED').length,40);
  const id = engine.state.orders[0].id;
  const path = '/api/orders/'+id;
  await request(path+'/accept',{runnerId:'S02'});
  const results = await burst(50,()=>request(path+'/release',{actorId:'S01',idempotencyKey:'batch'}));
  assert.equal(results.filter(x=>x.json.replayed===true).length,49);
  assert.equal(engine.ledgerFor(id).length,2);
  const second = '/api/orders/'+engine.state.orders[1].id;
  await request(second+'/accept',{runnerId:'S03'});
  await request(second+'/dispute',{actorId:'S03',reason:'请求核实'});
  const decisions = await burst(30,i=>request(second+'/resolve',{...verdict,decision:i%2?'RELEASE':'REFUND'}));
  assert.equal(decisions.filter(x=>x.status===200).length,1);
  assert.equal(decisions.filter(x=>x.status===409).length,29);
  assert.equal((await request('/api/report')).json.report.ok,true);
});

test('红线、跨站、越权、JSON 边界均拒绝且无资金副作用', async t => {
  const {request,engine} = fixture(t);
  for (const body of [{realPayment:true},{currency:'CNY'},{paymentMethod:'cash'},{payment:{}}]) {
    assert.equal((await request('/api/orders',{...purchase,...body})).status,400);
  }
  assert.equal((await request('/api/pay',{})).status,404);
  for (const headers of [{origin:'null'},{origin:'http://localhost:6666'},{'sec-fetch-site':'cross-site'}]) {
    assert.equal((await request('/api/reset',{},headers)).status,403);
  }
  assert.equal((await request('/api/orders',purchase,{'content-type':'text/plain'})).status,415);
  assert.equal((await request('/api/orders','x'.repeat(65537))).status,413);
  for (const bad of ['{','[]','null',{...purchase,amount:{toString:0}},{...purchase,amount:'1e2'},
    {...purchase,idempotencyKey:'__proto__'},{...purchase,title:'超'.repeat(41)}]) {
    assert.equal((await request('/api/orders',bad)).status,400);
  }
  assert.equal((await request('/api/config',{singleLimit:50.01})).status,422);
  assert.equal((await request('/api/config',{singleLimitCents:9999})).status,400);
  assert.equal((await request('/api/orders',{...purchase,amount:'50.01'})).status,422);
  assert.equal(engine.state.orders.length,0);
  const path = await disputed(request);
  assert.equal((await request(path+'/resolve',{...verdict,runnerPercent:50,arbitrator:'S01'})).status,403);
  assert.equal((await request(path+'/resolve',{...verdict,runnerPercent:50,actorId:'S03'})).status,403);
  assert.equal(engine.state.escrow.balance,1001);
});

test('多人模式绑定令牌，伪造发起人、仲裁员、管理员身份无效', async t => {
  const roles = Object.fromEntries(['S01','S02','arb','risk'].map(k=>[k,randomBytes(20).toString('hex')]));
  const {request} = fixture(t,{roles});
  const as = role => ({authorization:'Bearer '+roles[role]});
  assert.equal((await request('/api/orders',purchase)).status,403);
  assert.equal((await request('/api/orders',purchase,as('S02'))).status,403);
  const path = '/api/orders/'+(await request('/api/orders',purchase,as('S01'))).json.order.id;
  await request(path+'/accept',{runnerId:'S02'},as('S02'));
  assert.equal((await request(path+'/release',{actorId:'S01'},as('S02'))).status,403);
  await request(path+'/dispute',{actorId:'S01',reason:'核对交接'},as('S01'));
  assert.equal((await request(path+'/resolve',{...verdict,runnerPercent:50},as('risk'))).status,403);
  assert.equal((await request(path+'/resolve',{...verdict,runnerPercent:50},as('arb'))).status,200);
  assert.equal((await request('/api/config',{singleLimit:10},as('S02'))).status,403);
  assert.equal((await request('/api/config',{singleLimit:10},as('risk'))).status,200);
  assert.equal((await request('/api/reset',{},as('risk'))).status,403);
});

test('持久化失败回滚配置、超时批次、重置和审计链', t => {
  let now = Date.now();
  const {engine} = fixture(t,{now:()=>now});
  engine.createOrder(purchase);
  now += 180000;
  const original = structuredClone(engine.state);
  engine.onChange = () => { throw new Error('write failed'); };
  for (const fn of [()=>engine.updateConfig({singleLimit:12}),()=>engine.sweepTimeouts(),
    ()=>engine.createOrder(purchase),()=>engine.reset({students:[{id:'S01',available:100}]})]) {
    assert.throws(fn,/write failed/);
    assert.deepEqual(engine.state,original);
  }
});

test('账面多一分时如实报告差额，未通过完整性核验禁止继续写入', async t => {
  const {request,engine} = fixture(t);
  engine.state.accounts[0].available++;
  const r = (await request('/api/report')).json.report;
  assert.equal(r.ok,false);
  assert.equal(r.totals.difference,-1);
  assert.equal(r.reconciliation.audit.ok,false);
  assert.equal((await request('/api/report.csv')).text.includes('核验报告'),true);
  assert.equal((await request('/api/orders',purchase)).status,409);
  assert.equal(engine.state.orders.length,0);
});

test('外部源由部署指定，反代保留房间前缀，拒绝伪造转发头', async t => {
  const origin = 'http://localhost:8813';
  const {request} = fixture(t,{publicOrigin:origin});
  const path = '/saig26/run/13/~class-A/api/orders';
  assert.equal((await request(path,purchase,{origin,'sec-fetch-site':'same-origin'})).status,201);
  assert.equal((await request(path,purchase,{origin:'http://localhost:8000','x-forwarded-host':'localhost:8000'})).status,403);
});
