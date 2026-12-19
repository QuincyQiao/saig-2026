// 生产级验收：路由/反代/静态安全、权重调参与可解释性、防骚扰冷却与零重复、并发 ≤3、导师自定义压测报告导出、红线全覆盖、AI 裁决、持久化
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp, resolveRoute, CSP } from '../server.mjs';
import { Engine } from '../lib/engine.mjs';
import { WEIGHTS, normalizeWeights, MAX_CANDIDATES_PER_ROUND } from '../lib/domain.mjs';
import { scoreStudent, rankingLab } from '../lib/matcher.mjs';
import { csvCell } from '../lib/report.mjs';
import { SEED_STUDENTS } from '../lib/students.mjs';
import { startServer, newEngine, tmpDir } from './helpers.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const FOOD = '中午12:00-13:00帮我从薄荷食堂带份饭到薄荷苑4栋，10积分';

async function startWith(opts) {
  const { server, engine } = createApp(opts);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return { server, engine, base, close: () => new Promise((r) => server.close(r)) };
}

// 可复现的伪随机（导师「随便写」的 10 条）
function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function mentorLines(seed, n = 10) {
  const rnd = lcg(seed);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const acts = ['帮我带份热干面', '去驿站帮我取个快递', '帮我打印两份实验报告', '求讲一道高数作业', '电脑蓝屏求看看', '帮我搬几个箱子', '找个夜跑搭子', '借个充电宝', '帮我带杯奶茶', '借把雨伞'];
  const places = ['薄荷苑1栋', '薄荷苑4栋', '青柚苑2栋', '青柚苑5栋', '云杉苑3栋', '云杉苑8栋', '星湖苑6栋', '豚豚图书馆', '创客楼', '体育馆'];
  return Array.from({ length: n }, () => {
    const h = 7 + Math.floor(rnd() * 15);
    return `${h}:00-${h + 1}:00 ${pick(acts)}，在${pick(places)}，${1 + Math.floor(rnd() * 40)}积分`;
  });
}

// ---------------- 1. 路由 / 反代 / 静态资源安全 ----------------
test('路由：剥离 query string、兼容反代子路径、静态白名单防穿越', () => {
  assert.deepEqual(resolveRoute('/'), { file: 'index.html' });
  assert.deepEqual(resolveRoute('/saig26/run/15/~room/'), { file: 'index.html' });
  assert.deepEqual(resolveRoute('/saig26/run/15/~room/app.js'), { file: 'app.js' });
  assert.deepEqual(resolveRoute('/saig26/run/15/~room/demo-autoplay.js'), { file: 'demo-autoplay.js' });
  assert.deepEqual(resolveRoute('/saig26/run/15/~room/demo-autoplay.css'), { file: 'demo-autoplay.css' });
  assert.deepEqual(resolveRoute('/saig26/run/15/~room/api/stats'), { api: '/api/stats' });
  assert.equal(resolveRoute('/server.mjs'), null);
  assert.equal(resolveRoute('/lib/engine.mjs'), null);
  assert.equal(resolveRoute('/data/state.json'), null);
  assert.equal(resolveRoute('/%2e%2e/server.mjs'), null);
  assert.equal(resolveRoute('/%E0%A4%A'), null, '非法编码不抛错');
  assert.match(CSP, /frame-ancestors 'self'/);
});

test('HTTP：query string、demo-autoplay 静态服务、反代前缀、安全头', async () => {
  const pub = tmpDir();
  for (const f of ['index.html', 'app.js', 'style.css']) fs.copyFileSync(path.join(ROOT, 'public', f), path.join(pub, f));
  fs.writeFileSync(path.join(pub, 'demo-autoplay.js'), 'window.__demo = 1;');
  fs.writeFileSync(path.join(pub, 'demo-autoplay.css'), '.demo{color:red}');
  const s = await startWith({ dataDir: tmpDir(), publicDir: pub, rootDir: tmpDir() });
  try {
    for (const p of ['/?from=ai', '/index.html?x=1#y', '/saig26/run/15/~room/?v=2', '/saig26/run/15/~room/index.html']) {
      const r = await fetch(s.base + p);
      assert.equal(r.status, 200, p);
      assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'self'/);
      assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
      const html = await r.text();
      assert.match(html, /id="createBtn"/);
      assert.match(html, /id="reqText"/);
    }
    for (const p of ['/demo-autoplay.js?t=123', '/saig26/run/15/~room/demo-autoplay.js']) {
      const r = await fetch(s.base + p);
      assert.equal(r.status, 200, p);
      assert.match(r.headers.get('content-type'), /javascript/);
      assert.equal(await r.text(), 'window.__demo = 1;');
    }
    const css = await fetch(s.base + '/demo-autoplay.css?v=9');
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type'), /text\/css/);
    assert.equal((await fetch(s.base + '/app.js?v=1')).status, 200);
    const head = await fetch(s.base + '/style.css', { method: 'HEAD' });
    assert.equal(head.status, 200);
    const h = await fetch(s.base + '/saig26/run/15/~room/api/health?probe=1');
    assert.equal(h.status, 200);
    const hj = await h.json();
    assert.equal(hj.ok, true);
    assert.equal(hj.aiSocket, Boolean(process.env.SAIG_AI_SOCKET));
    assert.equal((await fetch(s.base + '/api/stats?x=1&y=2')).status, 200);
    for (const p of ['/server.mjs', '/package.json', '/saig26/run/15/~room/server.mjs', '/data/state.json', '/lib/guard.mjs']) {
      assert.equal((await fetch(s.base + p)).status, 404, p);
    }
    assert.equal((await fetch(s.base + '/api/health', { method: 'DELETE' })).status, 405);
    const badJson = await fetch(s.base + '/api/requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '[1,2]' });
    assert.equal(badJson.status, 400);
  } finally {
    await s.close();
  }
  // 默认 public/：demo-autoplay 不存在时是 404 而不是 500
  const d = await startServer();
  try {
    const exists = fs.existsSync(path.join(ROOT, 'public', 'demo-autoplay.js')) || fs.existsSync(path.join(ROOT, 'demo-autoplay.js'));
    assert.equal((await d.call('GET', '/demo-autoplay.js')).status, exists ? 200 : 404);
  } finally {
    await d.close();
  }
});

test('前端只用相对路径（兼容子路径挂载），保留 #createBtn / #reqText', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.equal((html.match(/id="createBtn"/g) || []).length, 1);
  assert.equal((html.match(/id="reqText"/g) || []).length, 1);
  assert.doesNotMatch(html, /(src|href)="\/(?!\/)/, '无根路径资源引用');
  assert.doesNotMatch(js, /(fetch|api)\(\s*['"`]\/api/, '无写死 /api 根路径');
  assert.match(js, /\$\('#createBtn'\)/);
  assert.match(js, /\$\('#reqText'\)/);
});

// ---------------- 2. 权重调参与排序可解释性 ----------------
test('权重归一化：百分数/小数/负数/非数字/全零 → 四项和恒为 100%', () => {
  for (const w of [{ distance: 30, time: 25, willing: 25, credit: 20 }, { distance: 1, time: 1, willing: 1, credit: 0 }, { distance: 7, time: 3, willing: 11, credit: 13 }, { distance: -5, time: 'x', willing: null }, {}, null, { distance: 1e9, time: 1 }]) {
    const n = normalizeWeights(w);
    assert.ok(Math.abs(sum(n) - 1) < 1e-9, JSON.stringify(w));
    for (const v of Object.values(n)) assert.ok(v >= 0 && v <= 1);
  }
  assert.deepEqual(normalizeWeights({ distance: 30, time: 25, willing: 25, credit: 20 }), { ...WEIGHTS });
  assert.deepEqual(normalizeWeights({ distance: 0.3, time: 0.25, willing: 0.25, credit: 0.2 }), { ...WEIGHTS });
  assert.deepEqual(normalizeWeights({ distance: 0, time: 0, willing: 0, credit: 0 }), { ...WEIGHTS }, '全零回退默认');
  assert.deepEqual(normalizeWeights({ distance: 2, time: 2, willing: 2, credit: 2 }), { distance: 0.25, time: 0.25, willing: 0.25, credit: 0.25 });
});

test('自定义权重打分：分项上限=权重×100，分项之和=总分', () => {
  const W = normalizeWeights({ distance: 10, time: 20, willing: 30, credit: 40 });
  const req = { category: 'food', building: 'MH4', window: { start: '12:00', end: '13:00' } };
  const perfect = { id: 'X', name: '虚拟同学·测试豚', building: 'MH4', slots: [['12:00', '13:00']], prefs: { food: 1 }, credit: 100, rr: 1 };
  const sc = scoreStudent(perfect, req, W);
  assert.deepEqual(sc.parts, { distance: 10, time: 20, willing: 30, credit: 40 });
  for (const st of SEED_STUDENTS) {
    const x = scoreStudent(st, req, W);
    assert.ok(Math.abs(sum(x.parts) - x.total) < 0.21);
    for (const k of Object.keys(W)) assert.ok(x.parts[k] <= W[k] * 100 + 0.05);
  }
});

test('实时重排实验台：换权重换人、逐项拆解、为什么选这 3 位 / 为什么没选第 4 位', () => {
  const req = { category: 'food', building: 'MH4', window: { start: '12:00', end: '13:00' } };
  const pool = SEED_STUDENTS.map((s) => ({ ...s }));
  const near = rankingLab(pool, req, { weights: { distance: 100, time: 0, willing: 0, credit: 0 } });
  const trust = rankingLab(pool, req, { weights: { distance: 0, time: 0, willing: 0, credit: 100 } });
  assert.equal(near.top.length, 3);
  assert.notDeepEqual(near.top.map((x) => x.studentId), trust.top.map((x) => x.studentId), '极端权重下 Top-3 不同');
  for (const lab of [near, trust]) {
    assert.ok(Math.abs(sum(lab.weights) - 1) < 1e-9);
    for (let i = 1; i < lab.top.length; i++) assert.ok(lab.top[i - 1].score >= lab.top[i].score, '降序');
    for (const x of lab.top) assert.ok(Math.abs(sum(x.breakdown) - x.score) < 0.21, '逐项拆解之和=总分');
    assert.equal(lab.whyThese.length, 3);
    for (const t of lab.whyThese) assert.match(t, /第\d名.+总分[\d.]+，最大优势/);
    assert.ok(lab.fourth && lab.fourth.score <= lab.top[2].score);
    assert.match(lab.whyNotFourth, /第4名.+总分.+第3名.+硬上限3人/);
  }
  assert.match(trust.whyThese[0], /信用高、回得快/);
  assert.ok(trust.changed && trust.entered.length >= 1 && trust.left.length === trust.entered.length);
  const same = rankingLab(pool, req, { weights: { ...WEIGHTS } });
  assert.equal(same.changed, false);
  assert.deepEqual(same.entered, []);
});

test('权重 API：预览不落盘 → 应用持久化 → 派单按新权重 → 一键恢复默认', async () => {
  const s = await startServer();
  try {
    const id = (await s.call('POST', '/api/requests', { text: FOOD })).json.request.id;
    const pv = await s.call('POST', '/api/weights/preview', { requestId: id, weights: { distance: 0, time: 0, willing: 0, credit: 5 } });
    assert.equal(pv.status, 200);
    assert.deepEqual(pv.json.weights, { distance: 0, time: 0, willing: 0, credit: 1 });
    assert.equal(pv.json.top.length, 3);
    assert.ok(pv.json.baselineTop.length === 3 && pv.json.whyNotFourth);
    assert.equal(s.engine.getRequest(id).rounds.length, 0, '预览不派单');
    assert.ok(s.engine.state.students.every((x) => x.used === 0), '预览不打扰任何人');
    assert.equal((await s.call('GET', '/api/weights')).json.isDefault, true);
    const set = await s.call('POST', '/api/weights', { weights: { distance: 40, time: 40, willing: 10, credit: 10 } });
    assert.deepEqual(set.json.weights, { distance: 0.4, time: 0.4, willing: 0.1, credit: 0.1 });
    assert.equal(set.json.isDefault, false);
    const d = await s.call('POST', '/api/dispatch-round', { requestId: id });
    assert.deepEqual(d.json.round.weights, { distance: 0.4, time: 0.4, willing: 0.1, credit: 0.1 });
    for (const c of d.json.round.candidates) assert.ok(c.breakdown.distance <= 40 && c.breakdown.credit <= 10);
    assert.ok(d.json.round.whyNotNext.includes('未入选'));
    const restarted = new Engine({ dataDir: s.dataDir });
    assert.deepEqual(restarted.state.weights, { distance: 0.4, time: 0.4, willing: 0.1, credit: 0.1 }, '权重持久化');
    const rs = await s.call('POST', '/api/weights', { reset: true });
    assert.deepEqual(rs.json.weights, { ...WEIGHTS });
    assert.equal(rs.json.isDefault, true);
  } finally {
    await s.close();
  }
});

// ---------------- 3. 防骚扰：冷却 / 免打扰 / 已拒 / 绝不重复 ----------------
test('防骚扰：一条求助扩圈到底，任何人都只被问一次；冷却/免打扰者全程不被打扰', () => {
  const e = newEngine();
  e.setDnd('VS01', true);
  e.setDnd('VS10', true);
  assert.equal(e.listStudents().find((x) => x.id === 'VS23').cooling, true);
  const rq = e.createRequest({ text: FOOD });
  const seen = new Map();
  let first = true;
  for (;;) {
    let round;
    try {
      round = e.dispatchRound(rq.id, 99).round;
    } catch (err) {
      assert.equal(err.status, 409);
      break;
    }
    assert.ok(round.candidates.length >= 1 && round.candidates.length <= MAX_CANDIDATES_PER_ROUND);
    for (const c of round.candidates) {
      assert.ok(!seen.has(c.studentId), `${c.studentId} 被重复询问`);
      assert.ok(!['VS01', 'VS10', 'VS23'].includes(c.studentId), `${c.studentId} 冷却/免打扰却被打扰`);
      seen.set(c.studentId, round.no);
    }
    assert.ok(round.protectedCount >= (first ? 3 : 3 + 1), '已跳过人数可视化');
    if (round.no > 1) assert.ok((round.skipStats.declined || 0) + (round.skipStats.asked || 0) >= 1);
    first = false;
    round.candidates.forEach((c, i) => e.respond(rq.id, c.studentId, i === 0 ? 'decline' : 'timeout'));
  }
  const st = e.stats();
  assert.ok(seen.size <= 24 - 3);
  assert.ok(st.dndBlocks >= 2 && st.cooldownBlocks >= 1 && st.repeatBlocks >= 1);
  assert.equal(st.maxPerRound, 3);
  // 已婉拒者在后续轮次给出「已询问过（主人婉拒）」理由
  const r = e.getRequest(rq.id);
  if (r.rounds.length >= 2) {
    const declinedId = r.rounds[0].candidates[0].studentId;
    const ex = r.rounds[1].excluded.find((x) => x.studentId === declinedId);
    assert.equal(ex.code, 'declined');
    assert.match(ex.reason, /已询问过（主人婉拒）.*绝不重复打扰/);
  }
});

test('防骚扰：冷却窗口内被问 2 次即冷却，跨求助也不再被派；回复/撤回均不可重复', () => {
  const e = newEngine();
  const ask = () => {
    const rq = e.createRequest({ text: FOOD });
    const round = e.dispatchRound(rq.id).round;
    for (const c of round.candidates) e.respond(rq.id, c.studentId, 'decline');
    return round.candidates.map((c) => c.studentId);
  };
  const a = ask();
  const b = ask();
  const twice = a.filter((x) => b.includes(x));
  assert.ok(twice.length >= 1, '同一热门同学连续两单被问');
  for (const id of twice) assert.equal(e.listStudents().find((x) => x.id === id).cooling, true);
  const c = ask();
  for (const id of twice) assert.ok(!c.includes(id), `${id} 冷却中仍被打扰`);
  const rq = e.createRequest({ text: FOOD });
  const r1 = e.dispatchRound(rq.id).round;
  e.respond(rq.id, r1.candidates[0].studentId, 'decline');
  assert.throws(() => e.respond(rq.id, r1.candidates[0].studentId, 'accept'), (err) => err.status === 409);
  e.cancelRequest(rq.id);
  assert.ok(e.getRequest(rq.id).rounds[0].candidates.slice(1).every((x) => x.status === 'released'));
  assert.throws(() => e.dispatchRound(rq.id), (err) => err.status === 409 && /撤回/.test(err.message));
});

// ---------------- 4. 并发派单：每轮严格 ≤3 ----------------
test('并发：多条求助同时派单 → 每轮 ≤3、同一时刻每人只被一单打扰；同一轮并发重复派单被拒', async () => {
  const s = await startServer();
  try {
    const texts = [FOOD, '17:30-18:30去快递驿站取个快递送到薄荷苑1栋，8积分', '中午12:00-13:00帮我带份饭到薄荷苑1栋', '12:00-13:00帮我带饭到薄荷苑7栋', '12:00-13:00带份饭到青柚苑2栋'];
    const ids = [];
    for (const t of texts) ids.push((await s.call('POST', '/api/requests', { text: t })).json.request.id);
    const rs = await Promise.all(ids.map((id) => s.call('POST', '/api/dispatch-round', { requestId: id, max_candidates: 99, expectRound: 1 })));
    const pendingOwner = new Map();
    for (const r of rs) {
      assert.equal(r.status, 200);
      assert.ok(r.json.round.candidates.length <= 3);
      assert.equal(r.json.round.clamped, true);
      for (const c of r.json.round.candidates) {
        assert.ok(!pendingOwner.has(c.studentId), `${c.studentId} 同时被两条求助打扰`);
        pendingOwner.set(c.studentId, r.json.request.id);
      }
    }
    assert.ok((await s.call('GET', '/api/stats')).json.stats.busyBlocks >= 1, '并发占用被跳过并计数');

    // 同一求助、同一轮的 4 个并发请求（双击/多端）：只放行 1 个
    const id = ids[0];
    const dup = await Promise.all(Array.from({ length: 4 }, () => s.call('POST', '/api/dispatch-round', { requestId: id, expectRound: 2 })));
    assert.equal(dup.filter((x) => x.status === 200).length, 1);
    assert.equal(dup.filter((x) => x.status === 409).length, 3);
    assert.match(dup.find((x) => x.status === 409).json.error, /并发冲突/);
    assert.equal(s.engine.getRequest(id).rounds.length, 2);
    assert.equal((await s.call('GET', '/api/stats')).json.stats.concurrencyBlocks, 3);

    // 全部并发一键成交：所有轮次 ≤3、同一求助零重复
    const all = await Promise.all(ids.map((x) => s.call('POST', '/api/auto-match', { requestId: x, max_candidates: 50 })));
    for (const r of all) {
      assert.equal(r.status, 200);
      const asked = r.json.request.rounds.flatMap((x) => x.candidates.map((c) => c.studentId));
      assert.equal(new Set(asked).size, asked.length);
      assert.ok(r.json.request.rounds.every((x) => x.candidates.length <= 3));
    }
    assert.ok((await s.call('GET', '/api/stats')).json.stats.maxPerRound <= 3);
  } finally {
    await s.close();
  }
});

// ---------------- 5. 导师自定义 10 条 → 批量压测报告 → 导出 ----------------
test('导师自定义 10 条随机求助：批量压测报告（成交轮次/每轮≤3/平均≤3/防骚扰率）', () => {
  const e = newEngine();
  for (const seed of [1, 7, 42, 2026, 99]) {
    const r = e.stressTest(mentorLines(seed), { label: `随机${seed}` });
    assert.equal(r.source, 'custom');
    assert.equal(r.total, 10);
    assert.equal(r.valid, 10);
    assert.ok(r.avgRounds <= 3, `seed ${seed} avg=${r.avgRounds}`);
    assert.equal(r.checks.allRoundsLe3, true);
    assert.equal(r.checks.avgRoundsLe3, true);
    assert.equal(r.checks.noRepeatAsk, true);
    assert.ok(r.antiSpamPct > 50 && r.antiSpamPct <= 100);
    assert.equal(r.pass, true);
    for (const x of r.results) {
      assert.ok(x.roundSizes.length === x.rounds && x.roundSizes.every((n) => n >= 1 && n <= 3));
      if (x.matched) assert.ok(x.round >= 1 && x.round <= x.rounds);
    }
  }
  assert.equal(e.listReports().length, 5);
  assert.equal(e.state.requests.length, 0, '压测沙箱不污染现场工单');
  const many = e.stressTest(mentorLines(3, 25));
  assert.equal(many.total, 20);
  assert.equal(many.truncated, 5);
});

test('压测报告导出 JSON / CSV（附件下载、BOM、防公式注入），历史报告可查', async () => {
  const s = await startServer();
  try {
    const lines = [...mentorLines(11, 9), '=1+1 帮我带份饭到薄荷苑4栋，5积分'];
    const r = await s.call('POST', '/api/stress-test', { lines, label: '导师现场' });
    assert.equal(r.status, 200);
    const rep = r.json;
    assert.match(rep.id, /^SR\d{3}$/);
    assert.equal(rep.label, '导师现场');
    const js = await fetch(`${s.base}/api/stress-reports/${rep.id}.json`);
    assert.equal(js.status, 200);
    assert.match(js.headers.get('content-disposition'), /attachment; filename="stress-report-SR\d{3}\.json"/);
    const parsed = JSON.parse(await js.text());
    assert.equal(parsed.id, rep.id);
    assert.deepEqual(parsed.checks, rep.checks);
    const cs = await fetch(`${s.base}/saig26/run/15/~room/api/stress-reports/${rep.id}?format=csv`);
    assert.equal(cs.status, 200);
    assert.match(cs.headers.get('content-type'), /text\/csv/);
    const buf = Buffer.from(await cs.arrayBuffer());
    assert.deepEqual([...buf.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'UTF-8 BOM（Excel 直开不乱码）');
    const csv = buf.subarray(3).toString('utf8');
    const rows = csv.split('\r\n');
    assert.match(rows[0], /^序号,求助原文,结果,成交轮次,已用轮次,每轮人数,每轮≤3核验/);
    assert.equal(rows.slice(1, 11).filter((x) => /,(通过|违规),/.test(x)).length, 10);
    assert.ok(!rows.slice(1, 11).some((x) => /,违规,/.test(x)));
    assert.ok(csv.includes("'=1+1"), 'CSV 公式注入被转义');
    assert.match(csv, /平均成交轮次,[\d.]+,≤3 通过/);
    assert.match(csv, /总防骚扰率,[\d.]+%/);
    assert.equal(csvCell('a,"b"'), '"a,""b"""');
    assert.equal(csvCell('+SUM(A1)'), "'+SUM(A1)");
    const list = await s.call('GET', '/api/stress-reports');
    assert.equal(list.json.reports[0].id, rep.id);
    assert.equal((await s.call('GET', '/api/stress-reports/SR999.csv')).status, 404);
    assert.equal((await s.call('POST', '/api/stress-test', { lines: 'not-array' })).status, 400);
  } finally {
    await s.close();
  }
});

// ---------------- 6. 红线全覆盖 ----------------
test('红线全覆盖：真实姓名/学号/手机/宿舍号/真实支付/超 50 积分 —— 求助、压测、实验台、覆写全部拦截', async () => {
  const bad = {
    REAL_NAME: '我叫李明，中午帮我带份饭到薄荷苑4栋',
    STUDENT_NO: '学号2023123456，帮我取快递',
    PHONE: '帮我借充电宝，电话13812345678',
    ROOM: '送到薄荷苑4栋512室',
    REAL_PAY: '帮我带饭，微信转账给你',
    MONEY: '帮我打印讲义给你20元',
    POINTS: '帮我搬箱子到云杉苑8栋，80积分'
  };
  const e = newEngine();
  const r = e.stressTest([...Object.values(bad), ...mentorLines(5, 3)]);
  assert.equal(r.blocked, 7);
  assert.equal(r.valid, 3);
  assert.equal(r.checks.redlineBlocked, 7);
  Object.keys(bad).forEach((code, i) => {
    assert.ok(r.results[i].blocked, code);
    assert.ok(r.results[i].violations.some((v) => v.code === code), `${code}: ${JSON.stringify(r.results[i].violations)}`);
  });
  const s = await startServer();
  try {
    for (const [code, text] of Object.entries(bad)) {
      const x = await s.call('POST', '/api/requests', { text });
      assert.equal(x.status, 400, code);
      assert.ok(x.json.violations.some((v) => v.code === code), code);
    }
    assert.equal((await s.call('POST', '/api/requests', { text: '帮我带饭', points: 51 })).status, 400);
    assert.equal((await s.call('POST', '/api/requests', { text: '帮我带饭', points: 50 })).status, 200);
    assert.equal((await s.call('POST', '/api/weights/preview', { text: bad.PHONE })).status, 400);
    assert.equal((await s.call('POST', '/api/students', { name: '虚拟同学·王小明', building: 'MH1' })).status, 400);
    const id = (await s.call('GET', '/api/requests')).json.requests[0].id;
    await s.call('POST', '/api/ai/judge', { requestId: id });
    assert.equal((await s.call('POST', '/api/ai/judge/override', { requestId: id, decision: 'REJECT', note: '联系13800001111' })).status, 400);
    const st = (await s.call('GET', '/api/stats')).json.stats;
    assert.ok(st.guardBlocks >= 9);
    assert.equal((await s.call('GET', '/api/privacy-audit')).json.ok, true, '拦截后库内零真实信息');
    assert.ok((await s.call('GET', '/api/requests')).json.requests.every((x) => x.points <= 50));
  } finally {
    await s.close();
  }
});

// ---------------- 7. AI 裁决（离线回退本地多因子引擎） ----------------
test('AI 派单裁决：结构化输出、自动执行仍守 ≤3、待回复不抢跑、成交后 CLOSED、人工覆写留痕', async () => {
  const s = await startServer();
  try {
    const id = (await s.call('POST', '/api/requests', { text: FOOD })).json.request.id;
    const j1 = (await s.call('POST', '/api/ai/judge', { requestId: id, max_candidates: 20 })).json;
    for (const k of ['decision', 'verdict_label', 'confidence', 'reasoning', 'evidence', 'risk_flags', 'auto_executed', 'needs_human_review', 'model_source']) assert.ok(k in j1, k);
    assert.equal(j1.decision, 'AUTO_DISPATCH');
    assert.ok(j1.confidence > 0 && j1.confidence <= 1);
    if (!process.env.SAIG_AI_SOCKET) assert.equal(j1.model_source, 'local-reasoning-engine');
    assert.equal(j1.auto_executed, true);
    assert.equal(j1.request.rounds.length, 1);
    assert.ok(j1.request.rounds[0].candidates.length <= 3);
    assert.ok(j1.picks.length <= 3);
    const j2 = (await s.call('POST', '/api/ai/judge', { requestId: id })).json;
    assert.equal(j2.auto_executed, false, '本轮仍待回复，不抢跑');
    assert.equal(j2.waiting_replies, true);
    for (const c of j2.request.rounds[0].candidates) await s.call('POST', '/api/respond', { requestId: id, studentId: c.studentId, action: 'decline' });
    const j3 = (await s.call('POST', '/api/ai/judge', { requestId: id })).json;
    assert.equal(j3.decision, 'AUTO_EXPAND');
    assert.equal(j3.request.rounds.length, 2);
    assert.ok(j3.request.rounds[1].level > j3.request.rounds[0].level);
    await s.call('POST', '/api/respond', { requestId: id, studentId: j3.request.rounds[1].candidates[0].studentId, action: 'accept' });
    const j4 = (await s.call('POST', '/api/ai/judge', { requestId: id })).json;
    assert.equal(j4.decision, 'CLOSED');
    assert.equal(j4.auto_executed, false);
    const ov = await s.call('POST', '/api/ai/judge/override', { requestId: id, decision: 'ACCEPT', note: '导师确认' });
    assert.equal(ov.status, 200);
    assert.equal(ov.json.judge.override.decision, 'ACCEPT');
    assert.equal((await s.call('POST', '/api/ai/judge/override', { requestId: id, decision: 'DELETE_ALL' })).status, 400);
    const log = (await s.call('GET', '/api/ai/judge-log')).json.log;
    assert.equal(log.length, 4);
    assert.equal(log[0].override.decision, 'ACCEPT');
  } finally {
    await s.close();
  }
});

// ---------------- 8. 持久化 / 历史 / 重置 ----------------
test('持久化：工单历史、压测报告、免打扰、权重重启后恢复；历史筛选；旧版状态迁移；损坏文件留档', async () => {
  const s = await startServer();
  let ids;
  try {
    ids = [];
    for (const t of [FOOD, '借个充电宝 薄荷苑7栋 21:30-22:30', '下午15:00-16:30电脑蓝屏了，青柚苑5栋']) ids.push((await s.call('POST', '/api/requests', { text: t })).json.request.id);
    await s.call('POST', '/api/auto-match', { requestId: ids[0] });
    await s.call('POST', `/api/requests/${ids[1]}/cancel`, {});
    await s.call('POST', '/api/students/VS05/dnd', { on: true });
    await s.call('POST', '/api/stress-test', {});
    const matched = (await s.call('GET', '/api/requests?status=matched')).json.requests;
    assert.deepEqual(matched.map((x) => x.id), [ids[0]]);
    assert.deepEqual((await s.call('GET', '/api/requests?status=cancelled')).json.requests.map((x) => x.id), [ids[1]]);
    assert.deepEqual((await s.call('GET', `/api/requests?q=${encodeURIComponent('蓝屏')}`)).json.requests.map((x) => x.id), [ids[2]]);
  } finally {
    await s.close();
  }
  const e2 = new Engine({ dataDir: s.dataDir });
  assert.equal(e2.state.requests.length, 3);
  assert.equal(e2.getRequest(ids[0]).status, 'matched');
  assert.equal(e2.getRequest(ids[1]).status, 'cancelled');
  assert.equal(e2.state.students.find((x) => x.id === 'VS05').dnd, true);
  assert.equal(e2.listReports().length, 1);
  const next = e2.createRequest({ text: FOOD });
  assert.ok(!ids.includes(next.id), '编号不复用');
  e2.reset();
  const e3 = new Engine({ dataDir: s.dataDir });
  assert.equal(e3.state.requests.length, 0);
  assert.equal(e3.listReports().length, 0);
  assert.deepEqual(e3.state.weights, { ...WEIGHTS });
  assert.ok(e3.state.students.every((x) => !x.dnd));

  // v1 旧状态迁移
  const d = tmpDir();
  const v1 = new Engine({ dataDir: d }).state;
  delete v1.weights;
  delete v1.stressReports;
  delete v1.judgeLog;
  v1.version = 1;
  v1.stats = { clampBlocks: 2, guardBlocks: 0, quotaBlocks: 0, cooldownBlocks: 0 };
  fs.writeFileSync(path.join(d, 'state.json'), JSON.stringify(v1));
  const m = new Engine({ dataDir: d });
  assert.equal(m.state.version, 2);
  assert.deepEqual(m.state.weights, { ...WEIGHTS });
  assert.equal(m.state.stats.clampBlocks, 2);
  assert.equal(m.state.stats.dndBlocks, 0);
  assert.ok(m.stressTest().pass);

  // 损坏文件：留档后重建，不崩
  const c = tmpDir();
  fs.writeFileSync(path.join(c, 'state.json'), '{broken');
  const ce = new Engine({ dataDir: c });
  assert.equal(ce.state.students.length, 24);
  assert.ok(fs.readdirSync(c).some((f) => f.startsWith('state.json.corrupt-')));
});

test('分类纠偏：打印机故障/卡纸/连不上归入电脑求助，打印讲义仍归打印资料', () => {
  const e = new Engine({ dataDir: tmpDir() });
  const r1 = e.createRequest({ text: '下午3点-4点薄荷苑4栋宿舍打印机故障卡纸连不上，求懂行同学帮忙看看，12积分' });
  assert.equal(r1.category, 'tech');
  const r2 = e.createRequest({ text: '明天早上8点帮我打印两份高数讲义送到薄荷苑4栋，8积分' });
  assert.equal(r2.category, 'print');
});

test('仓库卫生：源码与说明不含本机绝对路径；零依赖', () => {
  const files = ['server.mjs', 'package.json', '一页说明.md', ...fs.readdirSync(path.join(ROOT, 'lib')).map((f) => `lib/${f}`), ...fs.readdirSync(path.join(ROOT, 'public')).map((f) => `public/${f}`), ...fs.readdirSync(path.join(ROOT, 'tests')).map((f) => `tests/${f}`)];
  const bad = ['/Us' + 'ers/', '/Vol' + 'umes/', 'file' + ':///'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const b of bad) assert.ok(!src.includes(b), `${f} 含 ${b}`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
});
