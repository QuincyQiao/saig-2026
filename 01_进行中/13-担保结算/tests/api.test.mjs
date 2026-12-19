import { LedgerDB } from '../lib/ledger-db.mjs';
// API 集成测试：真实 HTTP 服务 + 临时账本文件（位于工作目录内，测试结束自动删除）
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { startServer } from '../server.mjs';
import { TRANSITIONS, STATUS } from '../lib/escrow.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TMP = mkdtempSync(join(ROOT, 'tests', '.tmp-'));
const NOTICE = '仅虚拟校园互助积分沙盒 · 不接真实支付';

let app;
let base;

async function call(method, path, body, headers = {}) {
  const res = await fetch(base + path, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* 非 JSON */ }
  return { status: res.status, headers: res.headers, text, json };
}

function assertBalanced(r, label = '') {
  const rec = r.json.reconciliation;
  assert.ok(rec, `${label} 响应应附带对账结果`);
  for (const c of rec.checks) assert.equal(c.diff, 0, `${label} ${c.id} 差额应为 0`);
  assert.equal(rec.ok, true, `${label} 对账应通过`);
}

before(async () => {
  app = await startServer({ port: 0, dataFile: join(TMP, 'ledger.json'), sweepMs: 200 });
  base = app.url;
});

after(async () => {
  await app?.close();
  rmSync(TMP, { recursive: true, force: true });
});

describe('健康检查与静态界面', () => {
  test('GET /api/health 200 且声明沙盒、无真实支付、单笔 50.00', async () => {
    const r = await call('GET', '/api/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.ok, true);
    assert.equal(r.json.sandbox, true);
    assert.equal(r.json.realPayment, false);
    assert.equal(r.json.externalCalls, false);
    assert.equal(r.json.notice, NOTICE);
    assert.equal(r.json.singleLimit, '50.00');
    assert.equal(r.json.dailyLimit, '200.00');
    assert.equal(r.json.students, 20);
    assert.equal(r.json.reconciliationOk, true);
  });

  test('GET / 返回界面，含红线标注与 CSP（禁外部连接）', async () => {
    const r = await call('GET', '/');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.ok(r.text.includes(NOTICE));
    assert.ok(r.text.includes('全局对账守恒校验'));
    assert.ok(r.text.includes('一键模拟重复点击防重放'));
    assert.ok(r.text.includes('一键恢复默认'));
    assert.match(r.headers.get('content-security-policy'), /connect-src 'self'/);
    for (const p of ['/app.js', '/style.css']) assert.equal((await call('GET', p)).status, 200, p);
  });

  test('状态图 SVG：包含全部状态节点与迁移边', async () => {
    const r = await call('GET', '/state-diagram.svg');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /image\/svg\+xml/);
    for (const s of Object.values(STATUS)) assert.ok(r.text.includes(`id="node-${s}"`), `缺少节点 ${s}`);
    for (const [from, tos] of Object.entries(TRANSITIONS)) {
      for (const to of tos) assert.ok(r.text.includes(`id="edge-${from}--${to}"`), `缺少边 ${from}→${to}`);
    }
    assert.ok(r.text.includes(NOTICE));
  });

  test('路径穿越与未知路由被拒', async () => {
    assert.notEqual((await call('GET', '/../server.mjs')).status, 200);
    assert.notEqual((await call('GET', '/%2e%2e/server.mjs')).status, 200);
    assert.equal((await call('GET', '/api/nope')).status, 404);
    assert.equal((await call('GET', '/api/orders/M13-9999')).status, 404);
    const bad = await call('POST', '/api/orders', '{not json');
    assert.equal(bad.status, 400);
    assert.equal(bad.json.error.code, 'INVALID_JSON');
  });
});

describe('四种流程（HTTP）', () => {
  test('a) 正常流：下单冻结 → 接单 → 确认放款', async () => {
    const st0 = (await call('GET', '/api/state')).json;
    const s1 = st0.accounts.find((a) => a.id === 'S01').available;
    const s2 = st0.accounts.find((a) => a.id === 'S02').available;
    const c = await call('POST', '/api/orders', { requesterId: 'S01', amount: '12.50', title: '帮带热干面', idempotencyKey: 'api-c1' });
    assert.equal(c.status, 201);
    assert.equal(c.json.order.status, 'FROZEN_WAITING');
    assertBalanced(c, '下单');
    const id = c.json.order.id;
    const a = await call('POST', `/api/orders/${id}/accept`, { runnerId: 'S02' });
    assert.equal(a.status, 200);
    assert.equal(a.json.order.status, 'IN_PROGRESS');
    assertBalanced(a, '接单');
    const r = await call('POST', `/api/orders/${id}/release`, { actorId: 'S01', idempotencyKey: 'api-r1' });
    assert.equal(r.status, 200);
    assert.equal(r.json.order.status, 'RELEASED');
    assert.equal(r.json.replayed, false);
    assertBalanced(r, '放款');
    const st = (await call('GET', '/api/state')).json;
    assert.equal(st.accounts.find((x) => x.id === 'S01').available, s1 - 1250);
    assert.equal(st.accounts.find((x) => x.id === 'S02').available, s2 + 1250);
    const o = await call('GET', `/api/orders/${id}`);
    assert.deepEqual(o.json.order.history.map((h) => h.status), ['CREATED', 'FROZEN_WAITING', 'IN_PROGRESS', 'RELEASED']);
    assert.equal(o.json.ledger.length, 2);
  });

  test('b) 并发 10 次同一 idempotencyKey 放款 → 只放款一次；换键重放 409', async () => {
    const c = await call('POST', '/api/orders', { requesterId: 'S03', amount: '6.00', idempotencyKey: 'api-c2' });
    const id = c.json.order.id;
    await call('POST', `/api/orders/${id}/accept`, { runnerId: 'S04' });
    const before = (await call('GET', '/api/state')).json.accounts.find((x) => x.id === 'S04').available;
    const all = await Promise.all(Array.from({ length: 10 }, () => call('POST', `/api/orders/${id}/release`, { actorId: 'S03' }, { 'Idempotency-Key': 'api-dup-release' })));
    assert.ok(all.every((r) => r.status === 200));
    assert.equal(all.filter((r) => r.json.replayed === false).length, 1);
    assert.equal(all.filter((r) => r.json.replayed === true).length, 9);
    const again = await call('POST', `/api/orders/${id}/release`, { actorId: 'S03', idempotencyKey: 'api-other-key' });
    assert.equal(again.status, 409);
    assert.equal(again.json.error.code, 'ALREADY_SETTLED');
    assertBalanced(again, '重放后');
    const st = (await call('GET', '/api/state')).json;
    assert.equal(st.accounts.find((x) => x.id === 'S04').available, before + 600);
    assert.equal(st.ledger.filter((r) => r.orderId === id && r.action === 'RELEASE').length, 1);
    assert.ok(st.guardLog.filter((g) => g.type === 'IDEMPOTENT_REPLAY' && g.orderId === id).length >= 9);
    // 下单同键重复 POST 只建一单
    const dup = await call('POST', '/api/orders', { requesterId: 'S03', amount: '6.00', idempotencyKey: 'api-c2' });
    assert.equal(dup.status, 200);
    assert.equal(dup.json.replayed, true);
    assert.equal(dup.json.order.id, id);
  });

  test('c) 超时退回：快进端点全额退回', async () => {
    const before = (await call('GET', '/api/state')).json.accounts.find((x) => x.id === 'S05').available;
    const c = await call('POST', '/api/orders', { requesterId: 'S05', amount: '9.90' });
    const id = c.json.order.id;
    const t = await call('POST', `/api/orders/${id}/timeout`, {});
    assert.equal(t.status, 200);
    assert.equal(t.json.order.status, 'TIMEOUT_REFUNDED');
    assertBalanced(t, '超时');
    assert.equal((await call('GET', '/api/state')).json.accounts.find((x) => x.id === 'S05').available, before);
    const t2 = await call('POST', `/api/orders/${id}/timeout`, {});
    assert.equal(t2.status, 409);
  });

  test('d) 争议锁定 → 仲裁按比例分账', async () => {
    const c = await call('POST', '/api/orders', { requesterId: 'S06', amount: '20.00' });
    const id = c.json.order.id;
    await call('POST', `/api/orders/${id}/accept`, { runnerId: 'S07' });
    const d = await call('POST', `/api/orders/${id}/dispute`, { actorId: 'S06', reason: '少送一杯' });
    assert.equal(d.json.order.status, 'DISPUTED');
    const locked = await call('POST', `/api/orders/${id}/release`, { actorId: 'S06', idempotencyKey: 'api-locked' });
    assert.equal(locked.status, 409);
    assert.equal(locked.json.error.code, 'FUNDS_LOCKED');
    const noArb = await call('POST', `/api/orders/${id}/resolve`, { decision: 'SPLIT', runnerPercent: 60, opinion: 'x' });
    assert.equal(noArb.status, 400);
    const r = await call('POST', `/api/orders/${id}/resolve`, { decision: 'SPLIT', runnerPercent: 60, arbitrator: '仲裁员Q', opinion: '按 60% 给跑腿人' });
    assert.equal(r.status, 200);
    assert.equal(r.json.order.status, 'ARBITRATED_SPLIT');
    assert.equal(r.json.order.settlement.releasedCents, 1200);
    assert.equal(r.json.order.settlement.refundedCents, 800);
    assert.equal(r.json.order.arbitration.arbitrator, '仲裁员Q');
    assertBalanced(r, '仲裁');
  });

  test('d) 仲裁全额退回 / 全额放款', async () => {
    for (const [decision, status] of [['REFUND', 'ARBITRATED_REFUND'], ['RELEASE', 'ARBITRATED_RELEASE']]) {
      const c = await call('POST', '/api/orders', { requesterId: 'S08', amount: '3.00' });
      const id = c.json.order.id;
      await call('POST', `/api/orders/${id}/accept`, { runnerId: 'S09' });
      await call('POST', `/api/orders/${id}/dispute`, { actorId: 'S09', reason: '有争议' });
      const r = await call('POST', `/api/orders/${id}/resolve`, { decision, arbitrator: '仲裁员', opinion: '裁定' });
      assert.equal(r.json.order.status, status);
      assertBalanced(r, decision);
    }
  });
});

describe('限额配置（HTTP）', () => {
  test('单笔 50.01 被拦截，返回明确错误与剩余每日额度', async () => {
    const r = await call('POST', '/api/orders', { requesterId: 'S10', amount: '50.01' });
    assert.equal(r.status, 422);
    assert.equal(r.json.error.code, 'SINGLE_LIMIT_EXCEEDED');
    assert.equal(r.json.error.details.singleLimit, '50.00');
    assert.equal(r.json.error.details.dailyRemaining, '200.00');
    assert.match(r.json.error.message, /单笔上限 50\.00/);
  });

  test('每日累计 200 拦截', async () => {
    for (let i = 0; i < 4; i++) assert.equal((await call('POST', '/api/orders', { requesterId: 'S11', amount: '50' })).status, 201);
    const r = await call('POST', '/api/orders', { requesterId: 'S11', amount: '0.01' });
    assert.equal(r.status, 422);
    assert.equal(r.json.error.code, 'DAILY_LIMIT_EXCEEDED');
    assert.equal(r.json.error.details.dailyRemaining, '0.00');
  });

  test('配置可实时修改、红线硬顶 50、一键恢复默认', async () => {
    const g = await call('GET', '/api/config');
    assert.equal(g.json.config.singleLimit, '50.00');
    const hi = await call('POST', '/api/config', { singleLimit: '80' });
    assert.equal(hi.status, 422);
    assert.equal(hi.json.error.code, 'SINGLE_LIMIT_ABOVE_REDLINE');
    const lo = await call('PUT', '/api/config', { singleLimit: '20', dailyLimit: '100' });
    assert.equal(lo.status, 200);
    assert.equal(lo.json.config.singleLimit, '20.00');
    const blocked = await call('POST', '/api/orders', { requesterId: 'S12', amount: '25' });
    assert.equal(blocked.status, 422);
    assert.equal(blocked.json.error.details.singleLimit, '20.00');
    assert.equal(blocked.json.error.details.dailyRemaining, '100.00');
    const reset = await call('POST', '/api/config/reset', {});
    assert.equal(reset.json.config.singleLimit, '50.00');
    assert.equal(reset.json.config.dailyLimit, '200.00');
    await call('POST', '/api/config', { singleLimit: '10' });
    const reset2 = await call('POST', '/api/config', { reset: true });
    assert.equal(reset2.json.config.singleLimit, '50.00');
    assert.equal((await call('POST', '/api/orders', { requesterId: 'S12', amount: '25' })).status, 201);
  });
});

describe('流水、对账、持久化、重置', () => {
  test('流水按单号筛选 + CSV 导出', async () => {
    const st = (await call('GET', '/api/state')).json;
    const id = st.orders.find((o) => o.status === 'RELEASED').id;
    const l = await call('GET', `/api/ledger?orderId=${id}`);
    assert.equal(l.status, 200);
    assert.ok(l.json.ledger.length >= 2);
    assert.ok(l.json.ledger.every((r) => r.orderId === id));
    const csv = await call('GET', `/api/ledger.csv?orderId=${id}`);
    assert.equal(csv.status, 200);
    assert.match(csv.headers.get('content-type'), /text\/csv/);
    assert.match(csv.headers.get('content-disposition'), /attachment/);
    const raw = Buffer.from(await (await fetch(`${base}/api/ledger.csv?orderId=${id}`)).arrayBuffer());
    assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'CSV 以 UTF-8 BOM 开头');
    assert.ok(csv.text.includes(id));
    const rec = await call('GET', '/api/reconcile');
    assert.equal(rec.json.reconciliation.ok, true);
    assert.equal(rec.json.reconciliation.checks.length, 5);
  });

  test('账本分表持久化到 SQLite，重启后状态一致', async () => {
    const file = join(TMP, 'ledger.json');
    const db=new LedgerDB(file);
    assert.equal(readFileSync(db.path).toString('ascii',0,15),'SQLite format 3');
    assert.equal(existsSync(file),false);
    const disk = db.read();
    const live = (await call('GET', '/api/state')).json;
    assert.equal(disk.orders.length, live.orders.length);
    assert.equal(disk.ledger.length, live.ledger.length);
    const app2 = await startServer({ port: 0, dataFile: file, sweepMs: 10000 });
    try {
      const r = await fetch(`${app2.url}/api/state`).then((x) => x.json());
      assert.equal(r.orders.length, live.orders.length);
      assert.equal(r.reconciliation.ok, true);
    } finally {
      await app2.close();
    }
    assert.ok(!readdirSync(TMP).some((f) => f.endsWith('.tmp') || f.endsWith('.bak')), '不留临时/备份文件');
  });

  test('一键重置沙盒', async () => {
    const r = await call('POST', '/api/reset', {});
    assert.equal(r.status, 200);
    assert.equal(r.json.reconciliation.ok, true);
    const st = (await call('GET', '/api/state')).json;
    assert.equal(st.orders.length, 0);
    assert.equal(st.ledger.length, 20);
    assert.equal(st.config.singleLimit, '50.00');
    assert.equal(st.accounts.length, 20);
  });
});

describe('真实倒计时自动退回（注入时钟）', () => {
  test('到期后服务器扫描器自动 TIMEOUT_REFUNDED', async () => {
    const clock = { t: Date.parse('2026-12-18T02:00:00Z') };
    const a = await startServer({ port: 0, dataFile: join(TMP, 'timer.json'), now: () => clock.t, sweepMs: 30 });
    try {
      const c = await fetch(`${a.url}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requesterId: 'S13', amount: '5' }) }).then((x) => x.json());
      const id = c.order.id;
      clock.t += 179 * 1000;
      await new Promise((r) => setTimeout(r, 120));
      let o = await fetch(`${a.url}/api/orders/${id}`).then((x) => x.json());
      assert.equal(o.order.status, 'FROZEN_WAITING');
      clock.t += 2000;
      await new Promise((r) => setTimeout(r, 150));
      o = await fetch(`${a.url}/api/orders/${id}`).then((x) => x.json());
      assert.equal(o.order.status, 'TIMEOUT_REFUNDED');
      assert.equal(o.order.history.at(-1).by, 'SYSTEM_TIMER');
      const rec = await fetch(`${a.url}/api/reconcile`).then((x) => x.json());
      assert.equal(rec.reconciliation.ok, true);
    } finally {
      await a.close();
    }
  });
});

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

describe('进程级冒烟：PORT 环境变量启动 server.mjs', () => {
  test('node server.mjs 以 PORT 启动并返回 HTTP 200，退出后无残留进程', async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [join(ROOT, 'server.mjs')], {
      env: { ...process.env, PORT: String(port), LEDGER_FILE: join(TMP, 'child.json') },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('启动超时')), 8000);
        child.stdout.on('data', (d) => { if (String(d).includes('已启动')) { clearTimeout(timer); resolve(); } });
        child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`进程提前退出 ${code}`)); });
      });
      const home = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(home.status, 200);
      await home.text();
      const h = await fetch(`http://127.0.0.1:${port}/api/health`).then((x) => x.json());
      assert.equal(h.ok, true);
      assert.equal(h.realPayment, false);
    } finally {
      const exited = new Promise((r) => child.once('exit', r));
      child.kill('SIGTERM');
      await exited;
    }
    assert.notEqual(child.exitCode === null && child.signalCode === null, true, '子进程已退出');
  });
});

describe('红线与交付物静态检查', () => {
  test('前端与服务端不引用任何外部 URL / CDN / 支付 SDK', () => {
    const files = ['public/index.html', 'public/app.js', 'public/style.css', 'server.mjs', 'lib/escrow.mjs'];
    for (const f of files) {
      const text = readFileSync(join(ROOT, f), 'utf8');
      const urls = text.match(/https?:\/\/[^\s'"`)]+/g) || [];
      const external = urls.filter((u) => !/^http:\/\/(localhost|127\.0\.0\.1|\$\{)/.test(u) && !u.startsWith('http://www.w3.org/'));
      assert.deepEqual(external, [], `${f} 含外部 URL`);
      assert.ok(!/alipay|wechatpay|stripe|paypal|unionpay/i.test(text), `${f} 不得出现支付 SDK`);
    }
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.dependencies, undefined, '零外部 npm 依赖');
    assert.equal(pkg.devDependencies, undefined);
  });

  test('交付物：状态流转图.svg 与 一页说明.md 存在且内容完整', () => {
    const svg = readFileSync(join(ROOT, '状态流转图.svg'), 'utf8');
    assert.ok(svg.startsWith('<svg'));
    assert.ok(svg.includes(NOTICE));
    const md = readFileSync(join(ROOT, '一页说明.md'), 'utf8');
    for (const kw of [NOTICE, '状态机', '对账', '单笔', '每日', '红线', '启动', '演示脚本', '50.00', '200.00']) {
      assert.ok(md.includes(kw), `一页说明缺少「${kw}」`);
    }
  });
});

describe('双端角色隔离、送达凭证与 SSE 联调', () => {
  test('跑腿人提交送达凭证不改变纯状态流转，且仅接单人可提交', async () => {
    const c = await call('POST', '/api/orders', { requesterId: 'S01', amount: '8.00', title: '送达凭证单' }, { 'X-Demo-Role': 'requester:S01' });
    assert.equal(c.status, 201);
    const id = c.json.order.id;
    await call('POST', `/api/orders/${id}/accept`, { runnerId: 'S02' }, { 'X-Demo-Role': 'runner:S02' });
    // 非跑腿人提交被拒
    const badActor = await call('POST', `/api/orders/${id}/deliver`, { actorId: 'S03', note: '冒充送达' });
    assert.equal(badActor.status, 403);
    // 跑腿人提交送达凭证 + 同幂等键重放
    const dlv = await call('POST', `/api/orders/${id}/deliver`, { actorId: 'S02', note: '已放至二号宿舍楼下外卖柜', idempotencyKey: 'dlv-k1' }, { 'X-Demo-Role': 'runner:S02' });
    assert.equal(dlv.status, 200);
    assert.equal(dlv.json.order.status, 'IN_PROGRESS');
    assert.equal(dlv.json.order.deliveryProof.by, 'S02');
    assert.equal(dlv.json.order.deliveryProof.note, '已放至二号宿舍楼下外卖柜');
    assert.equal(dlv.json.order.history.at(-1).event, 'DELIVERED_PROOF');
    const dlvDup = await call('POST', `/api/orders/${id}/deliver`, { actorId: 'S02', note: '已放至二号宿舍楼下外卖柜', idempotencyKey: 'dlv-k1' }, { 'X-Demo-Role': 'runner:S02' });
    assert.equal(dlvDup.json.replayed, true);
    // 发单人确认放款后，纯状态流仍严格为 4 个标准状态
    const rel = await call('POST', `/api/orders/${id}/release`, { actorId: 'S01' }, { 'X-Demo-Role': 'requester:S01' });
    assert.equal(rel.status, 200);
    assert.deepEqual(rel.json.order.history.filter((h) => !h.event).map((h) => h.status), ['CREATED', 'FROZEN_WAITING', 'IN_PROGRESS', 'RELEASED']);
    assertBalanced(rel, '送达凭证流程');
  });

  test('X-Demo-Role 越权拦截返回 403 并写入风控日志 guardLog', async () => {
    const c = await call('POST', '/api/orders', { requesterId: 'S01', amount: '10.00', title: '越权测试单' }, { 'X-Demo-Role': 'requester:S01' });
    const id = c.json.order.id;
    // 发单人不能替跑腿人接单
    const reqAccept = await call('POST', `/api/orders/${id}/accept`, { runnerId: 'S02' }, { 'X-Demo-Role': 'requester:S01' });
    assert.equal(reqAccept.status, 403);
    assert.equal(reqAccept.json.error.code, 'FORBIDDEN_ROLE');
    // 跑腿人不能替平台快进超时、改配置、仲裁或替发单人放款
    assert.equal((await call('POST', `/api/orders/${id}/timeout`, {}, { 'X-Demo-Role': 'runner:S02' })).status, 403);
    assert.equal((await call('POST', '/api/config', { singleLimit: '30' }, { 'X-Demo-Role': 'runner:S02' })).status, 403);
    await call('POST', `/api/orders/${id}/accept`, { runnerId: 'S02' }, { 'X-Demo-Role': 'runner:S02' });
    const runRel = await call('POST', `/api/orders/${id}/release`, { actorId: 'S01' }, { 'X-Demo-Role': 'runner:S02' });
    assert.equal(runRel.status, 403);
    assert.equal(runRel.json.error.code, 'FORBIDDEN_ROLE');
    assert.equal((await call('POST', `/api/orders/${id}/deliver`, { actorId: 'S01', note: 'x' }, { 'X-Demo-Role': 'requester:S01' })).status, 403);
    assert.equal((await call('POST', `/api/orders/${id}/resolve`, { decision: 'REFUND', arbitrator: 'A', opinion: 'x' }, { 'X-Demo-Role': 'runner:S02' })).status, 403);
    assert.equal((await call('POST', `/api/orders/${id}/resolve`, { decision: 'REFUND', arbitrator: 'A', opinion: 'x' }, { 'X-Demo-Role': 'requester:S01' })).status, 403);

    const st = (await call('GET', '/api/state')).json;
    const roleGuards = st.guardLog.filter((g) => g.type === 'ROLE_GUARD');
    assert.ok(roleGuards.length >= 6, '越权拦截应写入 guardLog');
    assert.equal(st.reconciliation.ok, true);
  });

  test('GET /api/events SSE 实时推送状态变化，且静态放行 /qr.js', async () => {
    const qrRes = await call('GET', '/qr.js');
    assert.equal(qrRes.status, 200);
    assert.ok(qrRes.text.includes('SAIG_QR_SVG'));

    const ctrl = new AbortController();
    const res = await fetch(`${base}/api/events`, { signal: ctrl.signal });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /text\/event-stream/);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    while (!buf.includes('event: hello')) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
    }
    assert.ok(buf.includes('event: hello'));
    await call('POST', '/api/orders', { requesterId: 'S04', amount: '5.00', title: 'SSE推送验证' });
    while (!buf.includes('event: state')) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
    }
    assert.ok(buf.includes('event: state'));
    ctrl.abort();
  });
});
