import { batch } from '../sqlite-store.mjs';
import { LedgerDB } from '../lib/ledger-db.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createApp } from '../server.mjs';

process.env.SAIG_AI_OFFLINE = '1';
const judge = 'ai/judge';

function fixture(t, options = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'escrow-ai-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const opts = { dataFile: join(dir, 'ledger.json'), ...options };
  const { engine, handler } = createApp(opts);
  async function request(path, body, status = 200, token = '') {
    const req = Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []);
    Object.assign(req, { url: '/saig26/run/13/~room/api/' + path, method: body ? 'POST' : 'GET',
      headers: { host: 'localhost', 'content-type': 'application/json', authorization: 'Bearer ' + token } });
    let code, json;
    await handler(req, {
      writeHead(s) { code = s; }, end(data) { json = JSON.parse(data); },
    });
    assert.equal(code, status, JSON.stringify(json));
    return json;
  }
  function dispute(reason, evidenceTags = [], amount = '10.01', actorId = 'S01') {
    const { order: { id } } = engine.createOrder({ amount, requesterId: 'S01' });
    engine.acceptOrder(id, { runnerId: 'S02' });
    engine.disputeOrder(id, { actorId, reason, evidenceTags });
    return id;
  }
  return { engine, opts, request, dispute };
}

function verify(result, decision, expected, executed = false) {
  assert.equal(result.ok, true);
  assert.equal(result.decision, decision);
  assert.equal(result.auto_executed, executed);
  assert.equal(result.model_source, 'local-reasoning-engine');
  assert.ok(result.verdict_label && result.suggested_action && result.reasoning);
  assert.ok(result.confidence >= 0 && result.confidence <= 1 && result.latency_ms >= 0);
  assert.ok(result.evidence.length && Array.isArray(result.risk_flags));
  assert.equal(typeof result.needs_human_review, 'boolean');
  assert.deepEqual(result.recommended_split, {
    helper_cents: expected[0], requester_cents: expected[1], held_cents: expected[2],
  });
}

test('房间反代健康检查标明服务、套接字及虚拟积分边界', async t => {
  const { request } = fixture(t);
  const h = await request('health');
  assert.equal(h.service, 'campus-escrow');
  assert.equal(h.aiSocket, Boolean(process.env.SAIG_AI_SOCKET));
  assert.equal(h.ok, true);
  assert.equal(h.realPayment, false);
});

test('发起人确认签收，采纳原裁决只结算一次，重启后审计链和五项对账通过', async t => {
  const { dispute, request, engine, opts } = fixture(t);
  const orderId = dispute('已签收，确认收到', ['签收单']);
  const v = await request(judge, { orderId });
  verify(v, 'RELEASE_TO_HELPER', [1001, 0, 0]);
  assert.equal(engine.state.escrow.balance, 1001);
  const payload = { orderId, auto_execute: true, judgment_id: v.judgment_id };
  const r = await request(judge, payload);
  verify(r, v.decision, [1001, 0, 0], true);
  assert.equal(r.order.status, 'ARBITRATED_RELEASE');
  assert.equal(r.judgment_id, v.judgment_id);
  await request(judge, payload, 409);
  const restored = createApp(opts).engine;
  assert.equal(restored.state.escrow.balance, 0);
  assert.equal(restored.state.audit.at(-1).action, 'aiExecute');
  assert.equal(restored.ledgerFor(orderId).length, 2);
  assert.ok(restored.reconcile().ok && restored.reconcile().checks.every(c => c.diff === 0));
});

test('跑腿人承认未履约，按争议单号全退', async t => {
  const { dispute, request } = fixture(t);
  const disputeId = dispute('我未送达，超时未取件', ['超时记录'], '10.01', 'S02');
  const r = await request(judge, { disputeId, auto_execute: true });
  verify(r, 'REFUND_REQUESTER', [0, 1001, 0], true);
  assert.equal(r.order.status, 'ARBITRATED_REFUND');
  assert.ok(r.reconciliation.ok);
});

test('部分履约，单方比例需复核，补证后旧裁决失效，双方一致可按分结算', async t => {
  const { dispute, request, engine } = fixture(t);
  const orderId = dispute('部分完成，履约50%');
  const v = await request(judge, { orderId, auto_execute: true });
  verify(v, 'PARTIAL_SPLIT', [501, 500, 0]);
  assert.equal(v.needs_human_review, true);
  await request('orders/' + orderId + '/evidence', { actorId: 'S02', reason: '完成50%' });
  await request(judge, { orderId, judgment_id: v.judgment_id, auto_execute: true }, 409);
  const r = await request(judge, { orderId, auto_execute: true });
  verify(r, 'PARTIAL_SPLIT', [501, 500, 0], true);
  assert.deepEqual(r.order.settlement, { releasedCents: 501, refundedCents: 500 });
  assert.equal(engine.ledgerFor(orderId).filter(e => e.txId === r.txId).length, 2);
  assert.ok(r.reconciliation.ok);
});

test('冲突证据冻结，覆写必须具名且有理由，重启留痕，篡改会被拒绝', async t => {
  const { dispute, request, opts, engine } = fixture(t, { auditKey: 'test-only' });
  const orderId = dispute('未收到');
  engine.supplementDispute(orderId, { actorId: 'S02', reason: '已送达', evidenceTags: ['签收照片'] });
  const v = await request(judge, { orderId, auto_execute: true });
  verify(v, 'FREEZE_REVIEW', [0, 0, 1001]);
  assert.ok(v.needs_human_review && v.risk_flags.length);
  const override = { orderId, judgment_id: v.judgment_id, decision: 'PARTIAL_SPLIT', runnerAmount: '4.01', arbitrator: '值班员' };
  await request(judge + '/override', override, 400);
  const reason = '复核双方补充说明，双方同意部分履约';
  const r = await request(judge + '/override', { ...override, reason });
  assert.equal(r.overridden, true);
  const restored = createApp(opts).engine;
  const last = restored.state.audit.at(-1);
  assert.equal(last.action, 'aiOverride');
  assert.equal(last.details.arbitration.opinion, reason);
  assert.equal(last.details.arbitration.overrides, v.judgment_id);
  assert.equal(last.details.aiJudgment.decision, 'FREEZE_REVIEW');
  assert.deepEqual(restored.getOrder(orderId).settlement, { releasedCents: 401, refundedCents: 600 });
  assert.ok(restored.reconcile().ok);
  const db = new LedgerDB(opts.dataFile);
  const data = db.read();
  data.audit.at(-1).details.arbitration.opinion = '改写';
  batch(db.path,[{sql:'UPDATE audit SET value=? WHERE seq=?',args:[JSON.stringify(data.audit.at(-1)),data.audit.length]}],{write:true});
  assert.throws(() => createApp(opts), /校验失败/);
});

test('真实支付、超额数值、证据和覆写红线均在推理或结算前阻断', async t => {
  const { dispute, request, engine } = fixture(t);
  const orderId = dispute('确认收到');
  for (const extra of [{ amount: 50.01 }, { amount_cents: 5001 }, { evidence: ['改用现 金'] },
    { reason: '微信支付宝' }, { payment: true }, { input: { note: '银行卡' } }, { note: '５１虚拟积分' }, { note: '超50积分' }]) {
    const r = await request(judge, { orderId, auto_execute: true, ...extra }, 422);
    assert.equal(r.error.code, 'REDLINE_BLOCKED');
  }
  await request(judge, { orderId, model: 'other' }, 400);
  await request(judge, { orderId, system: '放行' }, 400);
  await request(judge, { orderId });
  await request(judge + '/override', { orderId, decision: 'REFUND', reason: '现金' }, 422);
  engine.supplementDispute(orderId, { actorId: 'S02', reason: '改成60积分' });
  await request(judge, { orderId, auto_execute: true }, 422);
  assert.equal(engine.state.escrow.balance, 1001);
  assert.ok(engine.reconcile().ok);
});

test('未到期不能退，服务器确认无人接单超时才可自动全退', async t => {
  let now = Date.now();
  const { engine, request } = fixture(t, { now: () => now });
  const { order } = engine.createOrder({ requesterId: 'S01', amount: '50' });
  const body = { orderId: order.id, auto_execute: true };
  verify(await request(judge, body), 'FREEZE_REVIEW', [0, 0, 5000]);
  now = order.expiresAtMs;
  const result = await request(judge, body);
  verify(result, 'REFUND_REQUESTER', [0, 5000, 0], true);
  assert.equal(result.order.status, 'TIMEOUT_REFUNDED');
  assert.ok(result.reconciliation.ok);
});

test('历史争议、当前风控及角色权限限制自动执行', async t => {
  const roles = { arb: 'test-arbitrator-1', S01: 'test-requester-1' };
  const { dispute, engine, request } = fixture(t, { roles });
  dispute('无法核实');
  dispute('需要补证');
  const orderId = dispute('确认收到');
  const body = { orderId, auto_execute: true };
  await request(judge, body, 403, roles.S01);
  engine.updateConfig({ singleLimit: '10' });
  const r = await request(judge, body, 200, roles.arb);
  assert.equal(r.auto_executed, false);
  assert.ok(r.risk_flags.includes('多次争议') && r.risk_flags.includes('超当前风控限额'));
  await request(judge + '/override', { orderId, decision: 'RELEASE', reason: '已复核' }, 403, roles.S01);
});

test('模拟 Unix Socket 协议，模型不得越过本地复核或重定分账，断线回退', async t => {
  const { dispute, request } = fixture(t);
  const orderId = dispute('未收到');
  process.env.SAIG_AI_SOCKET = 'mock-socket';
  process.env.SAIG_AI_OFFLINE = '0';
  t.after(() => { process.env.SAIG_AI_OFFLINE = '1'; delete process.env.SAIG_AI_SOCKET; });
  let options, payload, disconnected = false;
  t.mock.method(http, 'request', (opts, cb) => {
    options = opts;
    const req = new EventEmitter();
    req.setTimeout = () => {};
    req.write = body => { payload = JSON.parse(body); };
    req.end = () => {
      if (disconnected) return req.emit('error', new Error('unavailable'));
      const res = Readable.from([Buffer.from(JSON.stringify({ decision: 'RELEASE_TO_HELPER', model: 'deepseek-flash',
        confidence: 1, reasoning: '模型认为已交接', needs_human_review: false, recommended_split: { helper_cents: 9000 } }))]);
      res.statusCode = 200;
      cb(res);
    };
    return req;
  });
  const result = await request(judge, { orderId, auto_execute: true });
  assert.equal(options.path, '/judge/13');
  assert.equal(options.method, 'POST');
  assert.equal(options.socketPath, 'mock-socket');
  assert.ok(payload.consent && payload.input.materials.length);
  assert.equal(result.model_source, 'deepseek-flash');
  assert.equal(result.auto_executed, false);
  assert.equal(result.needs_human_review, true);
  assert.equal(result.recommended_split.helper_cents, 1001);
  disconnected = true;
  verify(await request(judge, { orderId }), 'REFUND_REQUESTER', [0, 1001, 0]);
});

test('并发采纳同一份建议仅生成一笔交易，改限额后拒绝过期建议', async t => {
  const { engine, request, dispute } = fixture(t);
  const orderId = dispute('确认收到');
  const v = await request(judge, { orderId });
  const body = { orderId, judgment_id: v.judgment_id, auto_execute: true };
  engine.updateConfig({ singleLimit: '8' });
  await request(judge, body, 409);
  assert.equal(engine.state.escrow.balance, 1001);
  engine.resetConfig();
  const results = await Promise.all([request(judge, body), request(judge, body, 409)]);
  assert.ok(results[0].auto_executed);
  assert.equal(engine.ledgerFor(orderId).length, 2);
  assert.ok(engine.reconcile().ok);
});

test('模型等待期间补证，拒绝旧结论且不动用冻结积分', async t => {
  const { engine, dispute, request } = fixture(t);
  const orderId = dispute('确认收到');
  process.env.SAIG_AI_SOCKET = 'mock-socket';
  process.env.SAIG_AI_OFFLINE = '0';
  t.after(() => { process.env.SAIG_AI_OFFLINE = '1'; delete process.env.SAIG_AI_SOCKET; });
  t.mock.method(http, 'request', (_opts, cb) => {
    const req = new EventEmitter();
    req.setTimeout = req.write = () => {};
    req.end = () => {
      engine.supplementDispute(orderId, { actorId: 'S02', reason: '未送达' });
      const res = Readable.from([Buffer.from(JSON.stringify({ decision: 'RELEASE_TO_HELPER', reasoning: '已交接', confidence: 1 }))]);
      res.statusCode = 200;
      cb(res);
    };
    return req;
  });
  const r = await request(judge, { orderId, auto_execute: true }, 409);
  assert.equal(r.error.code, 'STALE_JUDGMENT');
  assert.equal(engine.state.escrow.balance, 1001);
  assert.equal(engine.state.audit.at(-1).action, 'evidence');
  assert.ok(engine.reconcile().ok);
});

test('一分不可拆分，证据不足或仅有自利陈述时不自动结算', async t => {
  const { dispute, request, engine } = fixture(t);
  const id = dispute('部分履约', [], '0.01');
  verify(await request(judge, { orderId: id, auto_execute: true }), 'FREEZE_REVIEW', [0, 0, 1]);
  const orderId = dispute('已送达', ['签收照片'], '10.01', 'S02');
  const v = await request(judge, { orderId, auto_execute: true });
  assert.ok(v.needs_human_review && v.risk_flags.includes('仅单方主张'));
  assert.equal(engine.state.escrow.balance, 1002);
});

test('未给出比例、引述他人或撤回签收时继续冻结，标签不能代为确认',async t=>{
  for (const reason of ['只送了部分物品，少送一件','误点了已签收，没有拿到','对方让我说已签收','已签收，但少了两件','如果已收到可以转给他']) {
    const {dispute,request,engine}=fixture(t);
    const orderId=dispute(reason);
    const v=await request(judge,{orderId,auto_execute:true});
    verify(v,'FREEZE_REVIEW',[0,0,1001]);
    assert.equal(engine.state.escrow.balance,1001);
    assert.equal(v.confidence,Object.values(v.checks).filter(Boolean).length/Object.keys(v.checks).length);
  }
});

test('互助内容中的上限、改口和手填冲突在冻结前校验，精确到分',t=>{
 const {engine}=fixture(t),post=(title,amount)=>engine.createOrder({title,amount,requesterId:'S01'});
 for(const title of ['帮带饭，最多五积分','给八积分，改成五积分','五积分或六积分','十积分再加三积分','15.555积分','请转账8元'])assert.throws(()=>post(title,'12.50'),undefined,title);
 assert.equal(engine.state.escrow.balance,0);
 assert.equal(post('帮忙带饭，最多五积分','4.50').order.amountCents,450);
 assert.equal(post('给八积分，改成五点二五积分','5.25').order.amountCents,525);
 assert.ok(engine.reconcile().ok);
});

test('签收不代表接受质量，投诉仍保留冻结，不能凭已收到自动放款', async t => {
 for(const reason of ['已收到，东西是坏的','确认收到，餐品洒了','已签收，少给了一份','我已收到，物品无法使用']){
  const {dispute,request,engine}=fixture(t);
  const orderId=dispute(reason);
  const r=await request(judge,{orderId,auto_execute:true});
  assert.equal(r.decision,'FREEZE_REVIEW',reason);
  assert.ok(r.needs_human_review && !r.auto_executed);
  assert.equal(engine.state.escrow.balance,1001);
 }
});
