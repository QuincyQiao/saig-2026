// 引擎单元测试：四种流程、幂等防重放、单笔/日限额、复式记账守恒（每步差额为 0）
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  EscrowEngine, EscrowError, toCents, fmt, cnDate, STATUS, TRANSITIONS, FINAL_STATUSES,
  DEFAULT_CONFIG, HARD_SINGLE_CAP_CENTS, ESCROW_ID, MINT_ID, SANDBOX_NOTICE,
} from '../lib/escrow.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const seed = JSON.parse(readFileSync(join(ROOT, 'data', 'seed.json'), 'utf8'));
const T0 = Date.parse('2026-12-18T02:00:00Z'); // 北京时间 10:00

function makeEngine(start = T0) {
  const clock = { t: start };
  const engine = EscrowEngine.fromSeed(seed, { now: () => clock.t });
  // 每次操作后自动断言守恒
  const check = (label = '') => {
    const rec = engine.reconcile();
    for (const c of rec.checks) assert.equal(c.diff, 0, `${label} ${c.id} ${c.name} 差额应为 0，实际 ${c.diffText}`);
    assert.equal(rec.ok, true, `${label} 对账应通过`);
    return rec;
  };
  return { engine, clock, check };
}

function bal(engine, id) {
  return engine.state.accounts.find((a) => a.id === id);
}

function expectError(fn, code) {
  assert.throws(fn, (e) => e instanceof EscrowError && e.code === code, `应抛出 ${code}`);
}

describe('种子数据与初始状态', () => {
  test('20 名虚构同学，字段规范，发行总积分 6000.00，对账通过', () => {
    const { engine, check } = makeEngine();
    assert.equal(seed.students.length, 20);
    for (const s of seed.students) {
      for (const k of ['id', 'name', 'dorm', 'available', 'frozen', 'dailyUsed']) assert.ok(k in s, `${s.id} 缺少 ${k}`);
      assert.equal(s.fictional, true);
      assert.equal(s.frozen, 0);
      assert.ok(Number.isInteger(s.available));
    }
    assert.equal(engine.state.meta.totalIssuedCents, 600000);
    assert.equal(engine.state.escrow.id, ESCROW_ID);
    assert.equal(engine.state.escrow.balance, 0);
    assert.equal(engine.state.mint.balance, -600000);
    assert.equal(engine.state.ledger.length, 20, '20 行发行分录');
    assert.equal(engine.state.meta.notice, SANDBOX_NOTICE);
    check('初始');
  });

  test('默认风控：单笔 50.00、每日 200.00', () => {
    const { engine } = makeEngine();
    assert.equal(DEFAULT_CONFIG.singleLimitCents, 5000);
    assert.equal(HARD_SINGLE_CAP_CENTS, 5000);
    const c = engine.getConfig();
    assert.equal(c.singleLimit, '50.00');
    assert.equal(c.dailyLimit, '200.00');
  });

  test('状态机迁移表：终局态无出边', () => {
    for (const s of FINAL_STATUSES) assert.deepEqual(TRANSITIONS[s], []);
    assert.deepEqual(TRANSITIONS.DISPUTED.sort(), ['ARBITRATED_REFUND', 'ARBITRATED_RELEASE', 'ARBITRATED_SPLIT']);
  });
});

describe('金额工具', () => {
  test('toCents 严格解析两位小数', () => {
    assert.equal(toCents('50'), 5000);
    assert.equal(toCents('50.00'), 5000);
    assert.equal(toCents(12.5), 1250);
    assert.equal(toCents('0.01'), 1);
    for (const bad of ['0', '-1', '1.234', 'abc', '', '1e3', NaN, null, undefined, '0.00']) {
      assert.throws(() => toCents(bad), EscrowError, `应拒绝 ${String(bad)}`);
    }
    assert.equal(fmt(5000), '50.00');
    assert.equal(fmt(-600000), '-6000.00');
    assert.equal(fmt(7), '0.07');
  });
  test('cnDate 按北京时间切日', () => {
    assert.equal(cnDate(Date.parse('2026-12-18T15:59:59Z')), '2026-12-18');
    assert.equal(cnDate(Date.parse('2026-12-18T16:00:00Z')), '2026-12-19');
  });
});

describe('a) 正常流：冻结 → 接单 → 确认放款', () => {
  test('资金路径与状态历史正确，每步守恒', () => {
    const { engine, check } = makeEngine();
    const s1 = bal(engine, 'S01').available;
    const s2 = bal(engine, 'S02').available;
    const r = engine.createOrder({ requesterId: 'S01', amount: '12.50', title: '帮带热干面', idempotencyKey: 'c-1' });
    const id = r.order.id;
    assert.equal(r.order.status, STATUS.FROZEN_WAITING);
    assert.deepEqual(r.order.history.map((h) => h.status), ['CREATED', 'FROZEN_WAITING']);
    assert.equal(bal(engine, 'S01').available, s1 - 1250);
    assert.equal(bal(engine, 'S01').frozen, 1250);
    assert.equal(engine.state.escrow.balance, 1250);
    check('冻结后');

    const a = engine.acceptOrder(id, { runnerId: 'S02', idempotencyKey: 'a-1' });
    assert.equal(a.order.status, STATUS.IN_PROGRESS);
    assert.equal(a.order.runnerId, 'S02');
    assert.equal(engine.state.escrow.balance, 1250, '接单后资金仍在托管');
    check('接单后');

    const rel = engine.releaseOrder(id, { actorId: 'S01', idempotencyKey: 'r-1' });
    assert.equal(rel.order.status, STATUS.RELEASED);
    assert.equal(rel.replayed, false);
    assert.equal(bal(engine, 'S02').available, s2 + 1250);
    assert.equal(bal(engine, 'S01').frozen, 0);
    assert.equal(engine.state.escrow.balance, 0);
    assert.deepEqual(rel.order.history.map((h) => h.status), ['CREATED', 'FROZEN_WAITING', 'IN_PROGRESS', 'RELEASED']);
    check('放款后');

    const rows = engine.ledgerFor(id);
    assert.deepEqual(rows.map((x) => x.action), ['FREEZE', 'RELEASE']);
    const [fz, rl] = rows;
    assert.equal(fz.debitAccount, ESCROW_ID);
    assert.equal(fz.creditAccount, 'S01');
    assert.equal(fz.creditBefore - fz.creditAfter, 1250);
    assert.equal(fz.idempotencyKey, 'c-1');
    assert.equal(rl.debitAccount, 'S02');
    assert.equal(rl.creditAccount, ESCROW_ID);
    assert.equal(rl.frozenAccount, 'S01');
    assert.equal(rl.frozenBefore, 1250);
    assert.equal(rl.frozenAfter, 0);
    for (const row of rows) {
      for (const k of ['seq', 'txId', 'time', 'orderId', 'idempotencyKey', 'debitAccount', 'creditAccount', 'amountCents', 'debitBefore', 'debitAfter', 'creditBefore', 'creditAfter']) {
        assert.ok(k in row, `流水缺少 ${k}`);
      }
    }
  });

  test('只有发起人能确认放款；发起人不能自己接单', () => {
    const { engine, check } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S03', amount: '5' });
    expectError(() => engine.acceptOrder(order.id, { runnerId: 'S03' }), 'SELF_ACCEPT_FORBIDDEN');
    expectError(() => engine.acceptOrder(order.id, { runnerId: 'S99' }), 'ACCOUNT_NOT_FOUND');
    engine.acceptOrder(order.id, { runnerId: 'S04' });
    expectError(() => engine.releaseOrder(order.id, { actorId: 'S04' }), 'FORBIDDEN_ACTOR');
    expectError(() => engine.releaseOrder(order.id, {}), 'FORBIDDEN_ACTOR');
    assert.equal(engine.getOrder(order.id).status, STATUS.IN_PROGRESS);
    check('越权拦截后');
  });

  test('未接单不能放款', () => {
    const { engine, check } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S03', amount: '5' });
    expectError(() => engine.releaseOrder(order.id, { actorId: 'S03' }), 'INVALID_TRANSITION');
    check();
  });
});

describe('b) 幂等防重放', () => {
  test('同一 idempotencyKey 重复放款 10 次只记账一次', () => {
    const { engine, check } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S05', amount: '8.80', idempotencyKey: 'c-5' });
    engine.acceptOrder(order.id, { runnerId: 'S06' });
    const before = bal(engine, 'S06').available;
    const results = [];
    for (let i = 0; i < 10; i++) results.push(engine.releaseOrder(order.id, { actorId: 'S05', idempotencyKey: 'rel-dup' }));
    assert.equal(results.filter((r) => !r.replayed).length, 1);
    assert.equal(results.filter((r) => r.replayed).length, 9);
    assert.ok(results.every((r) => r.txId === results[0].txId), '重放返回首次交易号');
    assert.equal(bal(engine, 'S06').available, before + 880, '只放款一次');
    assert.equal(engine.ledgerFor(order.id).filter((r) => r.action === 'RELEASE').length, 1);
    assert.equal(engine.state.guardLog.filter((g) => g.type === 'IDEMPOTENT_REPLAY').length, 9);
    check('重放后');
  });

  test('换新键重复放款被状态闸门拦截（ALREADY_SETTLED），不双倍放款', () => {
    const { engine, check } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S05', amount: '8.80' });
    engine.acceptOrder(order.id, { runnerId: 'S06' });
    engine.releaseOrder(order.id, { actorId: 'S05', idempotencyKey: 'k1' });
    const after = bal(engine, 'S06').available;
    expectError(() => engine.releaseOrder(order.id, { actorId: 'S05', idempotencyKey: 'k2' }), 'ALREADY_SETTLED');
    expectError(() => engine.releaseOrder(order.id, { actorId: 'S05' }), 'ALREADY_SETTLED');
    assert.equal(bal(engine, 'S06').available, after);
    assert.ok(engine.state.guardLog.some((g) => g.type === 'STATE_GUARD' && g.code === 'ALREADY_SETTLED'));
    check();
  });

  test('下单同键重复提交只冻结一次；同键不同内容 409', () => {
    const { engine, check } = makeEngine();
    const r1 = engine.createOrder({ requesterId: 'S07', amount: '10', idempotencyKey: 'form-1' });
    const r2 = engine.createOrder({ requesterId: 'S07', amount: '10', idempotencyKey: 'form-1' });
    assert.equal(r2.replayed, true);
    assert.equal(r1.order.id, r2.order.id);
    assert.equal(engine.state.orders.length, 1);
    assert.equal(bal(engine, 'S07').frozen, 1000);
    assert.equal(bal(engine, 'S07').dailyUsed, 1000, '重放不重复占用日额度');
    expectError(() => engine.createOrder({ requesterId: 'S07', amount: '11', idempotencyKey: 'form-1' }), 'IDEMPOTENCY_KEY_REUSED');
    expectError(() => engine.releaseOrder(r1.order.id, { actorId: 'S07', idempotencyKey: 'form-1' }), 'IDEMPOTENCY_KEY_REUSED');
    check();
  });

  test('失败请求不占用幂等键，可修正后用同键重试', () => {
    const { engine, check } = makeEngine();
    expectError(() => engine.createOrder({ requesterId: 'S07', amount: '60', idempotencyKey: 'retry-1' }), 'SINGLE_LIMIT_EXCEEDED');
    assert.equal(engine.state.idempotency['retry-1'], undefined);
    expectError(() => engine.createOrder({ requesterId: 'S07', amount: '60', idempotencyKey: 'retry-1' }), 'SINGLE_LIMIT_EXCEEDED');
    const ok = engine.createOrder({ requesterId: 'S07', amount: '40', idempotencyKey: 'retry-1' });
    assert.equal(ok.replayed, false);
    assert.equal(ok.order.amountCents, 4000);
    check();
  });

  test('非法幂等键被拒', () => {
    const { engine } = makeEngine();
    expectError(() => engine.createOrder({ requesterId: 'S07', amount: '1', idempotencyKey: 'bad key!' }), 'INVALID_IDEMPOTENCY_KEY');
  });
});

describe('c) 超时退回', () => {
  test('真实倒计时：到期前不退，到期后扫描自动全额退回', () => {
    const { engine, clock, check } = makeEngine();
    const before = bal(engine, 'S08').available;
    const { order } = engine.createOrder({ requesterId: 'S08', amount: '9.90' });
    assert.equal(order.expiresAtMs, T0 + 180 * 1000);
    clock.t = T0 + 179 * 1000;
    assert.deepEqual(engine.sweepTimeouts(), []);
    assert.equal(engine.getOrder(order.id).status, STATUS.FROZEN_WAITING);
    clock.t = T0 + 180 * 1000;
    assert.deepEqual(engine.sweepTimeouts(), [order.id]);
    const o = engine.getOrder(order.id);
    assert.equal(o.status, STATUS.TIMEOUT_REFUNDED);
    assert.equal(o.settlement.refundedCents, 990);
    assert.equal(bal(engine, 'S08').available, before);
    assert.equal(bal(engine, 'S08').frozen, 0);
    assert.equal(engine.state.escrow.balance, 0);
    assert.deepEqual(engine.sweepTimeouts(), [], '不会重复退回');
    assert.equal(engine.ledgerFor(order.id).filter((r) => r.action === 'TIMEOUT_REFUND').length, 1);
    check('自动超时后');
  });

  test('到期后不允许再接单', () => {
    const { engine, clock, check } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S08', amount: '1' });
    clock.t = T0 + 181 * 1000;
    expectError(() => engine.acceptOrder(order.id, { runnerId: 'S09' }), 'ORDER_EXPIRED');
    check();
  });

  test('演示快进至超时：立即全额退回，重复快进被拦截；已接单不能超时退回', () => {
    const { engine, check } = makeEngine();
    const before = bal(engine, 'S08').available;
    const { order } = engine.createOrder({ requesterId: 'S08', amount: '20' });
    const r = engine.timeoutOrder(order.id, { idempotencyKey: 'ff-1' });
    assert.equal(r.order.status, STATUS.TIMEOUT_REFUNDED);
    assert.equal(bal(engine, 'S08').available, before);
    expectError(() => engine.timeoutOrder(order.id, { idempotencyKey: 'ff-2' }), 'ALREADY_SETTLED');
    const o2 = engine.createOrder({ requesterId: 'S08', amount: '3' }).order;
    engine.acceptOrder(o2.id, { runnerId: 'S09' });
    expectError(() => engine.timeoutOrder(o2.id), 'INVALID_TRANSITION');
    check();
  });

  test('配置改超时秒数对新单生效', () => {
    const { engine } = makeEngine();
    engine.updateConfig({ timeoutSeconds: 30 });
    const { order } = engine.createOrder({ requesterId: 'S08', amount: '3' });
    assert.equal(order.expiresAtMs, T0 + 30000);
  });
});

describe('d) 争议转人工仲裁', () => {
  function disputed(engine, amount = '20.00') {
    const { order } = engine.createOrder({ requesterId: 'S09', amount });
    engine.acceptOrder(order.id, { runnerId: 'S10' });
    engine.disputeOrder(order.id, { actorId: 'S10', reason: '已送达但未确认' });
    return order.id;
  }

  test('争议锁定资金，禁止自动放款与超时退回', () => {
    const { engine, check } = makeEngine();
    const id = disputed(engine);
    const o = engine.getOrder(id);
    assert.equal(o.status, STATUS.DISPUTED);
    assert.equal(o.dispute.role, '跑腿人');
    expectError(() => engine.releaseOrder(id, { actorId: 'S09', idempotencyKey: 'x1' }), 'FUNDS_LOCKED');
    expectError(() => engine.timeoutOrder(id), 'FUNDS_LOCKED');
    expectError(() => engine.disputeOrder(id, { actorId: 'S09', reason: '再争' }), 'FUNDS_LOCKED');
    assert.equal(engine.state.escrow.balance, 2000);
    check('争议锁定后');
  });

  test('争议参与方校验与理由必填', () => {
    const { engine } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S09', amount: '2' });
    engine.acceptOrder(order.id, { runnerId: 'S10' });
    expectError(() => engine.disputeOrder(order.id, { actorId: 'S11', reason: 'x' }), 'FORBIDDEN_ACTOR');
    expectError(() => engine.disputeOrder(order.id, { actorId: 'S09', reason: '  ' }), 'INVALID_INPUT');
    engine.disputeOrder(order.id, { actorId: 'S09', reason: '没送到' });
    assert.equal(engine.getOrder(order.id).dispute.role, '发起人');
  });

  test('仲裁全额退回发起人 ARBITRATED_REFUND', () => {
    const { engine, check } = makeEngine();
    const s9 = bal(engine, 'S09').available;
    const id = disputed(engine);
    const r = engine.resolveOrder(id, { decision: 'REFUND', arbitrator: '仲裁员A', opinion: '跑腿人未送达' });
    assert.equal(r.order.status, STATUS.ARBITRATED_REFUND);
    assert.equal(bal(engine, 'S09').available, s9);
    assert.equal(r.order.arbitration.arbitrator, '仲裁员A');
    assert.equal(r.order.arbitration.opinion, '跑腿人未送达');
    check();
  });

  test('仲裁全额放款跑腿人 ARBITRATED_RELEASE', () => {
    const { engine, check } = makeEngine();
    const s10 = bal(engine, 'S10').available;
    const id = disputed(engine);
    const r = engine.resolveOrder(id, { decision: 'RELEASE', arbitrator: '仲裁员B', opinion: '已送达有凭证' });
    assert.equal(r.order.status, STATUS.ARBITRATED_RELEASE);
    assert.equal(bal(engine, 'S10').available, s10 + 2000);
    check();
  });

  test('仲裁按比例分账 ARBITRATED_SPLIT（含奇数分舍入，合计不丢分）', () => {
    const { engine, check } = makeEngine();
    const s9 = bal(engine, 'S09').available;
    const s10 = bal(engine, 'S10').available;
    const id = disputed(engine, '20.01');
    const r = engine.resolveOrder(id, { decision: 'SPLIT', runnerPercent: 60, arbitrator: '仲裁员C', opinion: '少送一杯' });
    assert.equal(r.order.status, STATUS.ARBITRATED_SPLIT);
    const runner = Math.round(2001 * 0.6);
    assert.equal(r.order.settlement.releasedCents, runner);
    assert.equal(r.order.settlement.releasedCents + r.order.settlement.refundedCents, 2001);
    assert.equal(bal(engine, 'S10').available, s10 + runner);
    assert.equal(bal(engine, 'S09').available, s9 - 2001 + (2001 - runner));
    const rows = engine.ledgerFor(id).filter((x) => x.action.startsWith('ARB_SPLIT'));
    assert.equal(rows.length, 2);
    assert.equal(rows[0].txId, rows[1].txId, '分账两行同属一笔交易');
    check();
  });

  test('按金额分账与非法分账', () => {
    const { engine, check } = makeEngine();
    const id = disputed(engine, '10');
    expectError(() => engine.resolveOrder(id, { decision: 'SPLIT', runnerPercent: 100, arbitrator: 'X', opinion: 'Y' }), 'INVALID_SPLIT');
    expectError(() => engine.resolveOrder(id, { decision: 'SPLIT', runnerAmount: '10', arbitrator: 'X', opinion: 'Y' }), 'INVALID_SPLIT');
    expectError(() => engine.resolveOrder(id, { decision: 'FOO', arbitrator: 'X', opinion: 'Y' }), 'INVALID_DECISION');
    expectError(() => engine.resolveOrder(id, { decision: 'REFUND', arbitrator: '', opinion: 'Y' }), 'INVALID_INPUT');
    expectError(() => engine.resolveOrder(id, { decision: 'REFUND', arbitrator: 'X', opinion: '' }), 'INVALID_INPUT');
    const r = engine.resolveOrder(id, { decision: 'SPLIT', runnerAmount: '3.33', arbitrator: 'X', opinion: 'Y', idempotencyKey: 'arb-1' });
    assert.equal(r.order.settlement.releasedCents, 333);
    assert.equal(r.order.settlement.refundedCents, 667);
    const again = engine.resolveOrder(id, { decision: 'SPLIT', runnerAmount: '3.33', arbitrator: 'X', opinion: 'Y', idempotencyKey: 'arb-1' });
    assert.equal(again.replayed, true);
    expectError(() => engine.resolveOrder(id, { decision: 'REFUND', arbitrator: 'X', opinion: 'Y', idempotencyKey: 'arb-2' }), 'ALREADY_SETTLED');
    check();
  });

  test('非争议状态不能仲裁', () => {
    const { engine } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S09', amount: '2' });
    expectError(() => engine.resolveOrder(order.id, { decision: 'REFUND', arbitrator: 'X', opinion: 'Y' }), 'INVALID_TRANSITION');
  });
});

describe('单笔上限与每日累计上限', () => {
  test('默认单笔 50.00：50.00 通过，50.01 拦截并返回剩余额度', () => {
    const { engine, check } = makeEngine();
    engine.createOrder({ requesterId: 'S11', amount: '50.00' });
    try {
      engine.createOrder({ requesterId: 'S11', amount: '50.01' });
      assert.fail('应拦截');
    } catch (e) {
      assert.equal(e.code, 'SINGLE_LIMIT_EXCEEDED');
      assert.equal(e.httpStatus, 422);
      assert.equal(e.details.singleLimit, '50.00');
      assert.equal(e.details.dailyRemaining, '150.00');
      assert.match(e.message, /剩余额度 150\.00/);
    }
    assert.equal(engine.state.orders.length, 1);
    assert.equal(bal(engine, 'S11').dailyUsed, 5000, '被拦截的不计入额度');
    assert.ok(engine.state.guardLog.some((g) => g.code === 'SINGLE_LIMIT_EXCEEDED'));
    check();
  });

  test('每日累计 200.00：4×50 通过，第 5 笔 0.01 拦截，剩余 0.00；次日自动恢复', () => {
    const { engine, clock, check } = makeEngine();
    for (let i = 0; i < 4; i++) engine.createOrder({ requesterId: 'S12', amount: '50' });
    try {
      engine.createOrder({ requesterId: 'S12', amount: '0.01' });
      assert.fail('应拦截');
    } catch (e) {
      assert.equal(e.code, 'DAILY_LIMIT_EXCEEDED');
      assert.equal(e.details.dailyUsed, '200.00');
      assert.equal(e.details.dailyRemaining, '0.00');
    }
    // 退回不返还当日额度（防刷单绕限）
    for (const o of engine.state.orders) engine.timeoutOrder(o.id);
    expectError(() => engine.createOrder({ requesterId: 'S12', amount: '1' }), 'DAILY_LIMIT_EXCEEDED');
    // 北京时间次日 00:00
    clock.t = Date.parse('2026-12-18T16:00:00Z');
    const r = engine.createOrder({ requesterId: 'S12', amount: '1' });
    assert.equal(r.order.status, STATUS.FROZEN_WAITING);
    assert.equal(bal(engine, 'S12').dailyUsed, 100);
    check();
  });

  test('部分额度：已用 180 时下 30 拦截并提示剩余 20.00，下 20 通过', () => {
    const { engine, check } = makeEngine();
    for (const a of ['50', '50', '50', '30']) engine.createOrder({ requesterId: 'S13', amount: a });
    try {
      engine.createOrder({ requesterId: 'S13', amount: '30' });
      assert.fail();
    } catch (e) {
      assert.equal(e.code, 'DAILY_LIMIT_EXCEEDED');
      assert.equal(e.details.dailyRemaining, '20.00');
      assert.equal(e.details.maxAllowedNow, '20.00');
    }
    engine.createOrder({ requesterId: 'S13', amount: '20' });
    check();
  });

  test('风控实时可设：下调单笔到 30 / 每日到 60 立即生效；恢复默认 50/200', () => {
    const { engine, check } = makeEngine();
    const c = engine.updateConfig({ singleLimit: '30', dailyLimit: '60' });
    assert.equal(c.singleLimit, '30.00');
    assert.equal(c.dailyLimit, '60.00');
    expectError(() => engine.createOrder({ requesterId: 'S14', amount: '30.01' }), 'SINGLE_LIMIT_EXCEEDED');
    engine.createOrder({ requesterId: 'S14', amount: '30' });
    engine.createOrder({ requesterId: 'S14', amount: '30' });
    expectError(() => engine.createOrder({ requesterId: 'S14', amount: '0.01' }), 'DAILY_LIMIT_EXCEEDED');
    const d = engine.resetConfig();
    assert.equal(d.singleLimit, '50.00');
    assert.equal(d.dailyLimit, '200.00');
    assert.equal(d.timeoutSeconds, 180);
    engine.createOrder({ requesterId: 'S14', amount: '50' });
    assert.equal(engine.state.configLog.length, 2);
    check();
  });

  test('红线：单笔上限不得调高到 50.00 以上', () => {
    const { engine } = makeEngine();
    expectError(() => engine.updateConfig({ singleLimit: '50.01' }), 'SINGLE_LIMIT_ABOVE_REDLINE');
    expectError(() => engine.updateConfig({ singleLimit: '1000' }), 'SINGLE_LIMIT_ABOVE_REDLINE');
    assert.equal(engine.getConfig().singleLimit, '50.00');
    expectError(() => engine.updateConfig({ dailyLimit: '1000.01' }), 'DAILY_LIMIT_TOO_HIGH');
    expectError(() => engine.updateConfig({ timeoutSeconds: 1 }), 'INVALID_INPUT');
    expectError(() => engine.updateConfig({ singleLimit: '-5' }), 'INVALID_AMOUNT');
  });

  test('余额不足拦截', () => {
    const { engine, check } = makeEngine();
    engine.state.accounts.find((a) => a.id === 'S15').available; // 305.00
    engine.updateConfig({ dailyLimit: '1000' });
    for (let i = 0; i < 6; i++) engine.createOrder({ requesterId: 'S15', amount: '50' });
    expectError(() => engine.createOrder({ requesterId: 'S15', amount: '5.01' }), 'INSUFFICIENT_BALANCE');
    engine.createOrder({ requesterId: 'S15', amount: '5' });
    assert.equal(bal(engine, 'S15').available, 0);
    check();
  });

  test('非法输入', () => {
    const { engine } = makeEngine();
    expectError(() => engine.createOrder({ requesterId: 'S99', amount: '1' }), 'ACCOUNT_NOT_FOUND');
    expectError(() => engine.createOrder({ requesterId: 'S01', amount: 'abc' }), 'INVALID_AMOUNT');
    expectError(() => engine.createOrder({ requesterId: 'S01', amount: '1', title: 'x'.repeat(41) }), 'INVALID_INPUT');
    expectError(() => engine.acceptOrder('M13-9999', { runnerId: 'S02' }), 'ORDER_NOT_FOUND');
  });
});

describe('复式记账守恒', () => {
  test('随机 400 步混合操作，每一步后五项对账差额均为 0', () => {
    const { engine, clock, check } = makeEngine();
    engine.updateConfig({ dailyLimit: '1000' });
    let seedN = 20261218 >>> 0; // mulberry32：可复现的确定性伪随机
    const rnd = (n) => {
      seedN = (seedN + 0x6d2b79f5) >>> 0;
      let t = seedN;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return (((t ^ (t >>> 14)) >>> 0) / 4294967296 * n) | 0;
    };
    const ids = engine.state.accounts.map((a) => a.id);
    let ok = 0;
    let rejected = 0;
    for (let step = 0; step < 400; step++) {
      clock.t += rnd(20) * 1000;
      const open = engine.state.orders.filter((o) => !o.final);
      const op = rnd(8);
      try {
        if (op <= 2 || open.length === 0) {
          engine.createOrder({ requesterId: ids[rnd(20)], amount: fmt(1 + rnd(6000)), idempotencyKey: rnd(4) === 0 ? 'dup-key' : `k${step}` });
        } else {
          const o = open[rnd(open.length)];
          const other = ids.filter((x) => x !== o.requesterId)[rnd(19)];
          if (op === 3) engine.acceptOrder(o.id, { runnerId: other });
          else if (op === 4) engine.releaseOrder(o.id, { actorId: o.requesterId, idempotencyKey: `rel-${o.id}` });
          else if (op === 5) engine.timeoutOrder(o.id);
          else if (op === 6) engine.disputeOrder(o.id, { actorId: o.runnerId || o.requesterId, reason: '随机争议' });
          else engine.resolveOrder(o.id, { decision: ['REFUND', 'RELEASE', 'SPLIT'][rnd(3)], runnerPercent: 1 + rnd(98), arbitrator: '随机仲裁员', opinion: '随机意见' });
        }
        ok++;
      } catch (e) {
        assert.ok(e instanceof EscrowError, `只允许业务性拒绝：${e.stack}`);
        rejected++;
      }
      engine.sweepTimeouts();
      check(`第 ${step} 步`);
    }
    assert.ok(ok > 100, `有效操作数 ${ok}`);
    assert.ok(rejected > 0);
    // 收尾：所有未终局单全部了结后，托管账户归零
    for (const o of engine.state.orders.filter((x) => !x.final)) {
      if (o.status === 'FROZEN_WAITING') engine.timeoutOrder(o.id);
      else if (o.status === 'IN_PROGRESS') engine.releaseOrder(o.id, { actorId: o.requesterId });
      else engine.resolveOrder(o.id, { decision: 'REFUND', arbitrator: 'Z', opinion: '收尾' });
    }
    assert.equal(engine.state.escrow.balance, 0);
    const rec = check('收尾');
    assert.equal(rec.totals.sumFrozen, '0.00');
    assert.equal(rec.totals.sumAvailable, '6000.00');
  });

  test('篡改余额会被对账面板立即发现', () => {
    const { engine } = makeEngine();
    engine.createOrder({ requesterId: 'S16', amount: '10' });
    engine.state.accounts[0].available += 1;
    const rec = engine.reconcile();
    assert.equal(rec.ok, false);
    assert.equal(rec.checks.find((c) => c.id === 'C1').diff, 1);
    assert.ok(rec.checks.find((c) => c.id === 'C5').diff > 0, '流水回放发现差异');
  });

  test('CSV 导出：带 BOM、表头、按单号筛选、金额两位小数', () => {
    const { engine } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S17', amount: '7.5', title: '=HYPERLINK("x")' });
    engine.acceptOrder(order.id, { runnerId: 'S18' });
    engine.releaseOrder(order.id, { actorId: 'S17' });
    const csv = engine.ledgerCsv(order.id);
    assert.ok(csv.startsWith('﻿'));
    const lines = csv.trim().split('\r\n');
    assert.match(lines[0], /借方账户\(转入\).*贷方账户\(转出\).*变动金额/);
    assert.equal(lines.length, 1 + 2 + 1);
    assert.match(lines[1], /7\.50/);
    assert.ok(!lines[1].includes(',=HYPERLINK'), '防公式注入');
    assert.ok(engine.ledgerCsv('').trim().split('\r\n').length >= 22);
  });

  test('一键重置恢复初始状态与默认配置', () => {
    const { engine, check } = makeEngine();
    engine.updateConfig({ singleLimit: '10' });
    engine.createOrder({ requesterId: 'S19', amount: '5' });
    engine.reset(seed);
    assert.equal(engine.state.orders.length, 0);
    assert.equal(engine.state.ledger.length, 20);
    assert.equal(engine.getConfig().singleLimit, '50.00');
    assert.equal(bal(engine, 'S19').available, 30000);
    check();
  });

  test('快照可 JSON 序列化并可从快照恢复引擎（持久化往返）', () => {
    const { engine } = makeEngine();
    const { order } = engine.createOrder({ requesterId: 'S20', amount: '5', idempotencyKey: 'persist-1' });
    const restored = new EscrowEngine({ state: JSON.parse(JSON.stringify(engine.state)), now: () => T0 });
    assert.equal(restored.reconcile().ok, true);
    const r = restored.createOrder({ requesterId: 'S20', amount: '5', idempotencyKey: 'persist-1' });
    assert.equal(r.replayed, true, '幂等记录随账本持久化');
    assert.equal(r.order.id, order.id);
  });
});
