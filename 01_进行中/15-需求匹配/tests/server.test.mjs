import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './helpers.mjs';
import { Engine } from '../lib/engine.mjs';
import { fileURLToPath } from 'node:url';

test('HTTP：GET / 200、静态资源、health', async () => {
  const s = await startServer();
  try {
    const home = await s.call('GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.text, /豚豚需求匹配/);
    assert.doesNotMatch(home.text, /https?:\/\/(cdn|unpkg|fonts)/, '零外部 CDN');
    assert.equal((await s.call('GET', '/app.js')).status, 200);
    assert.equal((await s.call('GET', '/style.css')).status, 200);
    const qr = await s.call('GET', '/qr.js');
    assert.equal(qr.status, 200);
    assert.match(qr.text, /SAIG_QR_SVG/);
    const h = await s.call('GET', '/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.json.ok, true);
    assert.equal(h.json.maxCandidatesPerRound, 3);
    assert.equal((await s.call('GET', '/api/nope')).status, 404);
    assert.equal((await s.call('GET', '/../server.mjs')).status, 404);
  } finally {
    await s.close();
  }
});

test('REST 全流程：发求助 → POST /api/dispatch-round 传 10 被钳制为 3 → 婉拒 → 扩圈 → 接单', async () => {
  const s = await startServer();
  try {
    const meta = await s.call('GET', '/api/meta');
    assert.equal(meta.json.maxCandidates, 3);
    assert.ok((await s.call('GET', '/api/students')).json.students.length >= 24);
    const c = await s.call('POST', '/api/requests', { text: '中午12:00-13:00帮我从薄荷食堂带份饭到薄荷苑4栋', points: 10 });
    assert.equal(c.status, 200);
    const id = c.json.request.id;
    const d1 = await s.call('POST', '/api/dispatch-round', { requestId: id, max_candidates: 10 });
    assert.equal(d1.status, 200);
    assert.equal(d1.json.round.candidates.length, 3);
    assert.equal(d1.json.round.clamped, true);
    assert.equal(d1.headers.get('x-max-candidates-clamped'), '10->3');
    for (const cand of d1.json.round.candidates) {
      assert.ok(cand.reasonText.length > 10);
      assert.deepEqual(Object.keys(cand.breakdown), ['distance', 'time', 'willing', 'credit']);
      const r = await s.call('POST', '/api/respond', { requestId: id, studentId: cand.studentId, action: 'decline' });
      assert.equal(r.status, 200);
    }
    const d2 = await s.call('POST', '/api/dispatch-round', { requestId: id, max_candidates: 3 });
    assert.ok(d2.json.round.level > d1.json.round.level);
    const acc = await s.call('POST', '/api/respond', { requestId: id, studentId: d2.json.round.candidates[0].studentId, action: 'accept' });
    assert.equal(acc.json.request.status, 'matched');
    assert.equal(acc.json.request.matched.round, 2);
    const one = await s.call('GET', `/api/requests/${id}`);
    assert.equal(one.json.request.rounds.length, 2);
    const st = (await s.call('GET', '/api/stats')).json.stats;
    assert.equal(st.clampBlocks, 1);
    assert.ok(st.maxPerRound <= 3);
    assert.equal(st.saved, 24 - 6);
    assert.equal((await s.call('POST', '/api/dispatch-round', { requestId: id })).status, 409);
  } finally {
    await s.close();
  }
});

test('REST：红线拦截返回 400；模拟/一键成交/压测/审计/重置', async () => {
  const s = await startServer();
  try {
    const bad = await s.call('POST', '/api/requests', { text: '我叫李明，手机13800001111，宿舍4栋512，给你10元' });
    assert.equal(bad.status, 400);
    const codes = bad.json.violations.map((v) => v.code);
    for (const c of ['PHONE', 'ROOM', 'REAL_NAME', 'MONEY']) assert.ok(codes.includes(c), c);
    assert.equal((await s.call('POST', '/api/requests', { text: '帮我带饭', points: 80 })).status, 400);
    assert.equal((await s.call('POST', '/api/students', { name: '王芳', building: 'MH1' })).status, 400);
    const g = await s.call('POST', '/api/guard-check', { text: '请联系张伟同学' });
    assert.equal(g.json.ok, false);

    const rq = (await s.call('POST', '/api/requests', { text: '下午15:00-16:30电脑蓝屏了，青柚苑5栋' })).json.request;
    await s.call('POST', '/api/dispatch-round', { requestId: rq.id });
    const sim = await s.call('POST', '/api/simulate-round', { requestId: rq.id });
    assert.equal(sim.status, 200);
    assert.ok(sim.json.replies.length >= 1);
    const auto = await s.call('POST', '/api/auto-match', { requestId: rq.id });
    assert.equal(auto.json.request.status, 'matched');
    assert.ok(auto.json.request.rounds.every((r) => r.candidates.length <= 3));

    const st = await s.call('POST', '/api/stress-test', {});
    assert.equal(st.status, 200);
    assert.ok(st.json.avgRounds <= 3);
    const st2 = await s.call('POST', '/api/stress-test', { lines: ['中午帮我带份饭到薄荷苑4栋'], max_candidates: 9 });
    assert.equal(st2.json.maxPerRound <= 3, true);

    const audit = await s.call('GET', '/api/privacy-audit');
    assert.equal(audit.json.ok, true);
    assert.equal((await s.call('GET', '/api/stats')).json.stats.guardBlocks, 3);
    await s.call('POST', '/api/reset', {});
    assert.equal((await s.call('GET', '/api/requests')).json.requests.length, 0);
  } finally {
    await s.close();
  }
});

test('数据持久化到 data 目录，重启后恢复', async () => {
  const s = await startServer();
  let id;
  try {
    id = (await s.call('POST', '/api/requests', { text: '借个充电宝 薄荷苑7栋 21:30-22:30' })).json.request.id;
    await s.call('POST', '/api/dispatch-round', { requestId: id });
  } finally {
    await s.close();
  }
  const file = path.join(s.dataDir, 'saig.sqlite');
  assert.equal(fs.readFileSync(file).subarray(0,15).toString(),'SQLite format 3');
  const e2 = new Engine({ dataDir: s.dataDir });
  assert.equal(e2.getRequest(id).rounds.length, 1);
});

test('server.mjs 尊重 PORT 环境变量（默认 8815）', () => {
  const src = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.match(src, /process\.env\.PORT\)\s*\|\|\s*8815/);
});

test('零外部依赖：package.json 无 dependencies，源码无外部 import', () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  const root = fileURLToPath(new URL('..', import.meta.url));
  const files = ['server.mjs', ...fs.readdirSync(path.join(root, 'lib')).map((f) => `lib/${f}`), 'public/app.js', 'public/index.html', 'public/qr.js'];
  for (const f of files) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]/g)) assert.ok(m[1].startsWith('.') || m[1].startsWith('node:') || m[1].startsWith('/'), `${f}: ${m[1]}`);
    assert.doesNotMatch(src, /<script[^>]+src=["']https?:/);
    assert.doesNotMatch(src, /<link[^>]+href=["']https?:/);
  }
});

test('SSE 实时推送：派单与抢单瞬间广播释放事件（候选端脱敏）', async () => {
  const s = await startServer();
  const ac = new AbortController();
  const chunks = [];
  try {
    const sseRes = await fetch(`${s.base}/api/events?role=dual`, { signal: ac.signal });
    assert.equal(sseRes.status, 200);
    assert.match(sseRes.headers.get('content-type'), /text\/event-stream/);
    const reader = sseRes.body.getReader();
    const decoder = new TextDecoder();
    const pump = (async () => {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          chunks.push(decoder.decode(value, { stream: true }));
        }
      } catch {}
    })();

    const rq = (await s.call('POST', '/api/requests', { text: '中午12:00-13:00帮我从薄荷食堂带份饭到薄荷苑4栋，10积分' })).json.request;
    const d1 = (await s.call('POST', '/api/dispatch-round', { requestId: rq.id })).json;
    const cands = d1.round.candidates;
    assert.equal(cands.length, 3);
    await s.call('POST', '/api/respond', { requestId: rq.id, studentId: cands[0].studentId, action: 'accept' });

    await new Promise((r) => setTimeout(r, 80));
    ac.abort();
    await pump;
    const joined = chunks.join('');
    assert.match(joined, /event: hello/);
    assert.match(joined, /event: request_created/);
    assert.match(joined, /event: round_dispatched/);
    assert.match(joined, /event: candidate_responded/);
    assert.match(joined, new RegExp(cands[1].studentId));
    assert.match(joined, new RegExp(cands[2].studentId));
  } finally {
    ac.abort();
    await s.close();
  }
});

test('candidate-inbox：支持 S01 映射与无参自动匹配、隔离全校池、抢单后实时显示已释放', async () => {
  const s = await startServer();
  try {
    const rq = (await s.call('POST', '/api/requests', { text: '中午12:00-13:00帮我从薄荷食堂带份饭到薄荷苑4栋，10积分' })).json.request;
    const d1 = (await s.call('POST', '/api/dispatch-round', { requestId: rq.id })).json;
    const cands = d1.round.candidates;
    assert.equal(cands.length, 3);

    // 不传 studentId 自动匹配当前轮第一位候选
    const autoInbox = await s.call('GET', '/api/candidate-inbox');
    assert.equal(autoInbox.status, 200);
    assert.equal(autoInbox.json.autoMatched, true);
    assert.equal(autoInbox.json.student.id, cands[0].studentId);
    assert.equal(autoInbox.json.pendingCount, 1);
    assert.equal(autoInbox.json.excluded, undefined);
    assert.equal(autoInbox.json.students, undefined);

    // 兼容 S01 别名映射 -> VS01
    const s01Inbox = await s.call('GET', '/api/candidate-inbox?studentId=S01');
    assert.equal(s01Inbox.status, 200);
    assert.equal(s01Inbox.json.student.id, 'VS01');
    assert.equal(s01Inbox.json.aliasId, 'S01');

    // 第一位候选接单，第二位候选收件箱立刻变为「已被接单 · 已释放免打扰」
    await s.call('POST', '/api/respond', { requestId: rq.id, studentId: cands[0].studentId, action: 'accept' });
    const c2Inbox = await s.call('GET', `/api/candidate-inbox?studentId=${cands[1].studentId}`);
    assert.equal(c2Inbox.status, 200);
    assert.equal(c2Inbox.json.pendingCount, 0);
    const task2 = c2Inbox.json.inbox.find((x) => x.requestId === rq.id);
    assert.equal(task2.myStatus, 'released');
    assert.equal(task2.canRespond, false);
    assert.match(task2.releasedNotice, /已被接单 · 已释放免打扰/);
  } finally {
    await s.close();
  }
});

test('角色鉴权隔离：X-Actor-Role: candidate + X-Actor-Id 强校验与 403 越权拦截', async () => {
  const s = await startServer();
  try {
    const rq = (await s.call('POST', '/api/requests', { text: '中午12:00-13:00帮我从薄荷食堂带份饭到薄荷苑4栋，10积分' })).json.request;
    const d1 = (await s.call('POST', '/api/dispatch-round', { requestId: rq.id })).json;
    const cands = d1.round.candidates;
    const actor = cands[0].studentId;
    const other = cands[1].studentId;
    const actorHeaders = { 'content-type': 'application/json', 'x-actor-role': 'candidate', 'x-actor-id': actor };

    const callAs = async (method, p, body, hdrs = actorHeaders) => {
      const res = await fetch(s.base + p, { method, headers: hdrs, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, json: await res.json().catch(() => ({})) };
    };

    // 禁止调用发单 / 派单 / 权重 / 压测 / 全量学生等管理接口 (403)
    assert.equal((await callAs('POST', '/api/requests', { text: '测试发单' })).status, 403);
    assert.equal((await callAs('POST', '/api/dispatch-round', { requestId: rq.id })).status, 403);
    assert.equal((await callAs('POST', '/api/weights', { distance: 50, time: 50, willing: 0, credit: 0 })).status, 403);
    assert.equal((await callAs('POST', '/api/stress-test', {})).status, 403);
    assert.equal((await callAs('GET', '/api/students')).status, 403);
    assert.equal((await callAs('POST', '/api/reset', {})).status, 403);

    // 禁止查看他人收件箱 / 修改他人免打扰 / 代他人回复
    assert.equal((await callAs('GET', `/api/candidate-inbox?studentId=${other}`)).status, 403);
    assert.equal((await callAs('POST', `/api/students/${other}/dnd`, { on: true })).status, 403);
    assert.equal((await callAs('POST', '/api/respond', { requestId: rq.id, studentId: other, action: 'accept' })).status, 403);

    // 本人操作全部放行 (支持 S01 对应 VS01)
    assert.equal((await callAs('GET', `/api/candidate-inbox?studentId=${actor}`)).status, 200);
    const dndOk = await callAs('POST', `/api/students/${actor}/dnd`, { on: true });
    assert.equal(dndOk.status, 200);
    assert.equal(dndOk.json.student.dnd, true);
    const respOk = await callAs('POST', '/api/respond', { requestId: rq.id, studentId: actor, action: 'accept' });
    assert.equal(respOk.status, 200);
    assert.equal(respOk.json.request.status, 'matched');
  } finally {
    await s.close();
  }
});
