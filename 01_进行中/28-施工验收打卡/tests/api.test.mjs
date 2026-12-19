import { SqlState, SqlLog } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer, login, authed, MANAGER, CREW } from './helpers.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('服务：GET / 200、/api/health、静态资源', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const r = await fetch(s.base + '/');
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /师傅打卡/);
  assert.match(html, /总控看板/);
  const h = await (await fetch(s.base + '/api/health')).json();
  assert.equal(h.ok, true);
  assert.equal(h.points, 20);
  for (const f of ['/app.js', '/app.css', '/favicon.svg']) assert.equal((await fetch(s.base + f)).status, 200, f);
  assert.equal((await fetch(s.base + '/../server.mjs')).status, 404);
});

test('server.mjs 尊重 PORT 环境变量，默认 8828', () => {
  const src = fs.readFileSync(root + 'server.mjs', 'utf8');
  assert.match(src, /process\.env\.PORT \|\| 8828/);
});

test('师傅端打卡 ≤ 3 步：页面恰好 3 个步骤，一次 POST 完成打卡并自动记录班组/时间/备注', async (t) => {
  const html = fs.readFileSync(root + 'public/index.html', 'utf8');
  assert.equal((html.match(/data-step="\d"/g) || []).length, 3);
  assert.match(html, /capture="environment"/, '手机直接调起相机');
  assert.match(html, /name="viewport"/, '移动端适配');

  const s = await startServer();
  t.after(() => s.close());
  const crew = await login(s.base, CREW);
  assert.equal(crew.status, 200);
  const api = authed(s.base, crew.token);
  // ① 选点位（列表）
  const pts = await api('/api/projects/P28-JA/points');
  assert.equal(pts.body.points.length, 20);
  // ② 拍照/选模拟图
  const sim = await api('/api/projects/P28-JA/points/S05/sim/ok');
  assert.match(sim.body.dataUrl, /^data:image\/png;base64,/);
  // ③ 一键提交
  const before = Date.now();
  const r = await api('/api/projects/P28-JA/checkins', { method: 'POST', body: { pointId: 'S05', image: sim.body.dataUrl, remark: '已自检' } });
  assert.equal(r.status, 201);
  assert.equal(r.body.checkin.crew, 'TB-01');
  assert.equal(r.body.checkin.remark, '已自检');
  assert.ok(Date.parse(r.body.checkin.at) >= before - 1000);
  assert.equal(r.body.checkin.result.verdict, 'pass');
  assert.equal(r.body.status, 'done');
  assert.equal(r.body.checkin.synthetic, true, '模拟照片标记为 AI 合成');
  // 师傅令牌不能伪造他人班组代号
  const r2 = await api('/api/projects/P28-JA/checkins', { method: 'POST', body: { pointId: 'G04', simulate: 'ok', crew: 'TB-04' } });
  assert.equal(r2.body.checkin.crew, 'TB-01');
});

test('进度表实时精确重算：已完成/施工中/待施工/缺项/不符/完成率', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { token } = await login(s.base, MANAGER);
  const api = authed(s.base, token);
  const sum = async () => (await api('/api/projects/P28-JA/progress')).body.summary;
  const expectSum = async (exp, msg) => {
    const got = await sum();
    for (const [k, v] of Object.entries(exp)) assert.equal(got[k], v, `${msg}: ${k}`);
    assert.equal(got.done + got.inProgress + got.pending + got.missing + got.mismatch, got.total, `${msg}: 合计守恒`);
    assert.equal(got.completionRate, Math.round((got.done / got.total) * 1000) / 10);
    return got;
  };
  const checkin = (pointId, simulate, extra = {}) => api('/api/projects/P28-JA/checkins', { method: 'POST', body: { pointId, simulate, ...extra } });

  await expectSum({ total: 20, done: 9, inProgress: 2, pending: 6, missing: 1, mismatch: 2, completionRate: 45 }, '初始');
  await checkin('S05', 'ok');
  await expectSum({ done: 10, pending: 5, completionRate: 50 }, '合格打卡');
  await checkin('G04', 'missing');
  await expectSum({ missing: 2, pending: 4 }, '缺项打卡');
  const mis = await checkin('G05', 'shift');
  assert.equal(mis.body.status, 'mismatch');
  await expectSum({ mismatch: 3, pending: 3, alerts: 5, awaitingReview: 5 }, '不符打卡');
  // 负责人复核通过 → 计入已完成
  const rv = await api('/api/projects/P28-JA/points/G05/review', { method: 'POST', body: { action: 'approve', note: '现场确认可接受' } });
  assert.equal(rv.status, 200);
  await expectSum({ done: 11, mismatch: 2 }, '复核通过');
  // 整改后重新打卡合格
  await checkin('S04', 'ok');
  await expectSum({ done: 12, missing: 1 }, '整改复核');
  // 施工中进度
  await checkin('M05', 'ok', { stage: 'progress' });
  await expectSum({ inProgress: 3, pending: 2 }, '施工中');
  // 退回整改：状态保持不符，但移出待复核
  await api('/api/projects/P28-JA/points/M03/review', { method: 'POST', body: { action: 'rework', note: '顶棚重新调平' } });
  await expectSum({ mismatch: 2, awaitingReview: 2 }, '退回整改');
  // 合格照片但自检清单漏项 → 缺项
  const pts = (await api('/api/projects/P28-JA/points')).body.points;
  const d04 = pts.find((p) => p.id === 'D04');
  await checkin('D04', 'ok', { selfCheck: { [d04.checklist[0].id]: false } });
  const last = await expectSum({ missing: 2, pending: 1, done: 12 }, '清单漏项');
  assert.equal(last.completionRate, 60);

  // 时间轴：最新在前，含复核记录
  const det = await api('/api/projects/P28-JA/points/G05');
  assert.equal(det.body.status, 'done');
  assert.deepEqual(det.body.timeline.map((x) => x.kind), ['review', 'checkin']);
  // 分区统计与总表一致
  const prog = (await api('/api/projects/P28-JA/progress')).body;
  assert.equal(prog.byZone.reduce((a, z) => a + z.done, 0), prog.summary.done);
});

test('负责人导出内部进度表（带防外传标记），师傅无权导出/复核/看审计', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const m = authed(s.base, (await login(s.base, MANAGER)).token);
  const csv = await m('/api/projects/P28-JA/progress.csv');
  assert.equal(csv.status, 200);
  assert.match(csv.body, /内部施工验收留存 · 严禁外传/);
  assert.equal(csv.body.trim().split('\r\n').length, 3 + 20);
  assert.equal(csv.headers.get('cache-control'), 'no-store, private');
  const c = authed(s.base, (await login(s.base, CREW)).token);
  assert.equal((await c('/api/projects/P28-JA/progress.csv')).status, 403);
  assert.equal((await c('/api/projects/P28-JA/audit')).status, 403);
  assert.equal((await c('/api/projects/P28-JA/ai-dispatch', { method: 'POST', body: {} })).status, 403);
  assert.equal((await c('/api/projects/P28-JA/points/S04/review', { method: 'POST', body: { action: 'approve' } })).status, 403);
  const disp = await m('/api/projects/P28-JA/ai-dispatch', { method: 'POST', body: {} });
  assert.equal(disp.status, 200);
  assert.equal(disp.body.ok, true);
  assert.match(disp.body.brief, /内部施工整改与催办简报/);
  assert.doesNotMatch(disp.body.brief, /https?:\/\//);
});

test('数据持久化到 data 目录，重启后保留', async (t) => {
  const s = await startServer();
  const api = authed(s.base, (await login(s.base, MANAGER)).token);
  await api('/api/projects/P28-JA/checkins', { method: 'POST', body: { pointId: 'S05', simulate: 'ok' } });
  assert.ok(new SqlState(s.dataDir+'/db.json').read().projects['P28-JA']);
  assert.ok(new SqlLog(s.dataDir+'/audit.log').read().length>0);
  const { Store } = await import('../lib/store.mjs');
  const again = new Store(s.dataDir);
  assert.equal(again.progress('P28-JA').summary.done, 10);
  await s.close();
});

test('错误输入：非 PNG、未选点位、口令错误', async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  assert.equal((await login(s.base, { ...MANAGER, accessCode: 'wrong' })).status, 401);
  const api = authed(s.base, (await login(s.base, MANAGER)).token);
  assert.equal((await api('/api/projects/P28-JA/checkins', { method: 'POST', body: { pointId: 'S05', image: 'data:image/jpeg;base64,AAAA' } })).status, 415);
  assert.equal((await api('/api/projects/P28-JA/checkins', { method: 'POST', body: { pointId: 'X99', simulate: 'ok' } })).status, 400);
});
