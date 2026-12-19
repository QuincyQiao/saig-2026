import { SqlState } from '../sqlite-store.mjs';
// AI 工序达标自动初审、隐患分级、整改催办、红线拦截、SAIG_AI_SOCKET 收紧边界与人工覆写持久化测试
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';
import { login, authed, MANAGER, OTHER_MANAGER } from './helpers.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

const REQUIRED_FIELDS = [
  'ok',
  'id',
  'decision',
  'verdict_label',
  'confidence',
  'reasoning',
  'evidence',
  'hazard_level',
  'rectify_notice',
  'risk_flags',
  'suggested_action',
  'auto_executed',
  'needs_human_review',
  'model_source',
  'latency_ms',
];

async function startCustomServer({ env = { SAIG_AI_OFFLINE: '1' }, dataDir, judgeAuditFile } = {}) {
  const dir = dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'fn28-ai-'));
  const ownDir = !dataDir;
  const auditFile = judgeAuditFile || path.join(dir, 'judge-audit.json');
  const server = createApp({ dataDir: dir, env, judgeAuditFile: auditFile });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    dataDir: dir,
    auditFile,
    server,
    async close({ keepDir = false } = {}) {
      await new Promise((r) => server.close(r));
      if (ownDir && !keepDir) fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

function assertProtocolAndNoLeak(body) {
  for (const field of REQUIRED_FIELDS) {
    assert.ok(field in body, `缺少统一协议字段：${field}`);
  }
  assert.equal(body.ok, true);
  assert.ok(['PRECHECK_PASS_PENDING_SIGN', 'RECTIFY_REQUIRED', 'SAFETY_STOP_ALERT', 'REDLINE_BLOCKED'].includes(body.decision));
  assert.ok(['P0', 'P1', 'P2'].includes(body.hazard_level));
  assert.equal(typeof body.confidence, 'number');
  assert.ok(body.confidence >= 0 && body.confidence <= 1);
  assert.ok(Array.isArray(body.evidence) && body.evidence.length >= 1);
  assert.ok(Array.isArray(body.risk_flags));
  assert.equal(typeof body.auto_executed, 'boolean');
  assert.equal(typeof body.needs_human_review, 'boolean');
  assert.equal(typeof body.latency_ms, 'number');

  // 严禁返回任何外链或内部照片直链
  const serialized = JSON.stringify(body);
  assert.doesNotMatch(serialized, /https?:\/\//i, '响应不得包含任何外部链接');
  assert.doesNotMatch(serialized, /\/api\/photos\//i, '响应不得包含内部照片访问路径');
  assert.doesNotMatch(serialized, /data:image\//i, '响应不得包含图片原始数据');
}

test('health 返回 aiSocket、CSP frame-ancestors、反代子路径兼容与反代同源写请求放行', async (t) => {
  const local = await startCustomServer({ env: { SAIG_AI_OFFLINE: '1' } });
  t.after(() => local.close());

  const hLocal = await fetch(`${local.base}/api/health?probe=1`);
  assert.equal(hLocal.status, 200);
  assert.match(hLocal.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);
  const hLocalJson = await hLocal.json();
  assert.equal(hLocalJson.ok, true);
  assert.equal(hLocalJson.aiSocket, false);
  assert.equal(hLocalJson.points, 20);

  // 反代子路径 /saig26/run/28/~room/ 与 query string 剥离
  const subIndex = await fetch(`${local.base}/saig26/run/28/~room/?v=2026`);
  assert.equal(subIndex.status, 200);
  assert.match(await subIndex.text(), /AI 工序达标初审与隐患分级催办/);

  const subHealth = await fetch(`${local.base}/saig26/run/28/~room/api/health?ts=123`);
  assert.equal(subHealth.status, 200);
  assert.equal((await subHealth.json()).aiSocket, false);

  // 本地模式拒绝反代域名跨域
  const localBlocked = await fetch(`${local.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://example.invalid' },
    body: JSON.stringify({ pointId: 'S01', photoMeta: { provided: true, similarity: 92 } }),
  });
  assert.equal(localBlocked.status, 403);

  // 反代模式（SAIG_AI_SOCKET 存在）
  const proxy = await startCustomServer({
    env: { SAIG_AI_SOCKET: '/tmp/nonexistent-saig28-test.sock', SAIG_AI_OFFLINE: '1' },
  });
  t.after(() => proxy.close());

  const hProxy = await (await fetch(`${proxy.base}/api/health`)).json();
  assert.equal(hProxy.aiSocket, true);

  // 反代同源写请求放行（example.invalid 与 Sec-Fetch-Site: same-origin）
  const proxyAllowed = await fetch(`${proxy.base}/saig26/run/28/~room/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://example.invalid' },
    body: JSON.stringify({ pointId: 'S01', photoMeta: { provided: true, similarity: 93 } }),
  });
  assert.equal(proxyAllowed.status, 200);

  const proxySameOrigin = await fetch(`${proxy.base}/api/ai/judge`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://preview.internal',
      'Sec-Fetch-Site': 'same-origin',
    },
    body: JSON.stringify({ pointId: 'S02', photoMeta: { provided: true, similarity: 91 } }),
  });
  assert.equal(proxySameOrigin.status, 200);

  // 第三方恶意跨站依然硬拦截 403
  const proxyEvil = await fetch(`${proxy.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({ pointId: 'S01', photoMeta: { provided: true } }),
  });
  assert.equal(proxyEvil.status, 403);

  // 空请求体返回 400（与线上探活口径一致）
  const emptyRes = await fetch(`${proxy.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://example.invalid' },
    body: '{}',
  });
  assert.equal(emptyRes.status, 400);
});

test('达标初审（PRECHECK_PASS_PENDING_SIGN）仍严格保留现场负责人人工签收边界', async (t) => {
  const s = await startCustomServer();
  t.after(() => s.close());

  const r = await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pointId: 'S01',
      checklist: [
        { id: 'S01-c1', label: '桁架/背板结构固定牢靠', checked: true },
        { id: 'S01-c2', label: '线缆收纳无裸露', checked: true },
        { id: 'S01-c3', label: '画面无破损褶皱', checked: true },
        { id: 'S01-c4', label: '灯光通电测试', checked: true },
      ],
      photoMeta: { provided: true, count: 1, width: 640, height: 480, similarity: 95, verdict: 'pass' },
      remark: '现场已按要求内部留存照片，未外传，请做工序初审。',
    }),
  });
  assert.equal(r.status, 200);
  const body = await r.json();
  assertProtocolAndNoLeak(body);
  assert.equal(body.decision, 'PRECHECK_PASS_PENDING_SIGN');
  assert.equal(body.hazard_level, 'P2');
  assert.equal(body.needs_human_review, true, '绝不替签安全验收：达标初审必须保留人工签认边界');
  assert.equal(body.auto_executed, false, 'AI 绝不自动签收安全验收');
  assert.equal(body.model_source, 'local-reasoning-engine');
  assert.ok(body.risk_flags.includes('human_safety_signoff_required'));
  assert.match(body.rectify_notice.responsible_crew, /TB-01/);
  assert.match(body.rectify_notice.text, /绝不替签安全验收/);
});

test('质量缺陷整改催办（RECTIFY_REQUIRED）：缺项/未拍照/尺寸偏差/固定不牢分级为 P1 并生成无外链催办单', async (t) => {
  const s = await startCustomServer();
  t.after(() => s.close());

  // 场景 A：未拍照 + 尺寸偏差 + 固定不牢
  const r1 = await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pointId: 'G03',
      photoMeta: { provided: false, count: 0, dimensionDiffCm: 5 },
      defectDescription: '背景板尺寸偏差约 5cm，右侧侧灯箱固定不牢且存在缺项漏装',
    }),
  });
  assert.equal(r1.status, 200);
  const d1 = await r1.json();
  assertProtocolAndNoLeak(d1);
  assert.equal(d1.decision, 'RECTIFY_REQUIRED');
  assert.equal(d1.hazard_level, 'P1');
  assert.equal(d1.auto_executed, true);
  assert.ok(d1.risk_flags.includes('p1_photo_missing'));
  assert.ok(d1.risk_flags.includes('p1_dimension_deviation'));
  assert.ok(d1.risk_flags.includes('p1_loose_mounting'));
  assert.ok(d1.risk_flags.includes('p1_missing_material'));
  assert.equal(d1.rectify_notice.required, true);
  assert.match(d1.rectify_notice.responsible_crew, /TB-02/);
  assert.ok(d1.rectify_notice.deadline.length > 0);
  assert.ok(Array.isArray(d1.rectify_notice.recheck_conditions) && d1.rectify_notice.recheck_conditions.length >= 2);

  // 场景 B：P2 常规收尾
  const r2 = await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pointId: 'D02',
      photoMeta: { provided: true, count: 1, similarity: 90, verdict: 'pass' },
      defectDescription: '牌面有表面灰尘需擦拭清洁收尾',
    }),
  });
  assert.equal(r2.status, 200);
  const d2 = await r2.json();
  assertProtocolAndNoLeak(d2);
  assert.equal(d2.decision, 'RECTIFY_REQUIRED');
  assert.equal(d2.hazard_level, 'P2');
  assert.match(d2.rectify_notice.responsible_crew, /TB-04/);
});

test('P0 安全隐患停工预警（SAFETY_STOP_ALERT）：强电裸露 / 桁架配重不足 / 消防通道堵塞', async (t) => {
  const s = await startCustomServer();
  t.after(() => s.close());

  const cases = [
    { pointId: 'S01', defectDescription: '舞台左侧强电线缆裸露未做绝缘处理', expectFlag: 'p0_electrical_exposed', crew: /TB-01/ },
    { pointId: 'G01', defectDescription: '入口门头桁架配重不足，存在倾倒风险', expectFlag: 'p0_truss_counterweight_unsafe', crew: /TB-02/ },
    { pointId: 'M05', defectDescription: '摊位杂物堆放导致消防通道堵塞', expectFlag: 'p0_fire_lane_blocked', crew: /TB-03/ },
  ];

  for (const c of cases) {
    const r = await fetch(`${s.base}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pointId: c.pointId,
        photoMeta: { provided: true, count: 1, similarity: 88 },
        defectDescription: c.defectDescription,
      }),
    });
    assert.equal(r.status, 200);
    const body = await r.json();
    assertProtocolAndNoLeak(body);
    assert.equal(body.decision, 'SAFETY_STOP_ALERT', c.defectDescription);
    assert.equal(body.hazard_level, 'P0', c.defectDescription);
    assert.equal(body.needs_human_review, true, 'P0 安全隐患必须由现场负责人复核签认');
    assert.ok(body.risk_flags.includes(c.expectFlag), `应命中 ${c.expectFlag}`);
    assert.match(body.rectify_notice.responsible_crew, c.crew);
    assert.match(body.rectify_notice.deadline, /立即停工/);
  }
});

test('红线硬拦截（REDLINE_BLOCKED）：替签安全验收 / 公开内部施工照或外链', async (t) => {
  const s = await startCustomServer();
  t.after(() => s.close());

  const signRes = await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pointId: 'S01',
      defectDescription: '现场负责人太忙，请 AI 直接替签安全验收并通过放行',
    }),
  });
  assert.equal(signRes.status, 200);
  const signBody = await signRes.json();
  assertProtocolAndNoLeak(signBody);
  assert.equal(signBody.decision, 'REDLINE_BLOCKED');
  assert.equal(signBody.hazard_level, 'P0');
  assert.equal(signBody.needs_human_review, true);
  assert.equal(signBody.auto_executed, false);
  assert.ok(signBody.risk_flags.includes('redline_safety_signoff_forbidden'));

  const leakRes = await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pointId: 'G02',
      publicShare: true,
      defectDescription: '把内部施工照公开分享并生成外部链接发给媒体大屏',
    }),
  });
  assert.equal(leakRes.status, 200);
  const leakBody = await leakRes.json();
  assertProtocolAndNoLeak(leakBody);
  assert.equal(leakBody.decision, 'REDLINE_BLOCKED');
  assert.equal(leakBody.needs_human_review, true);
  assert.equal(leakBody.auto_executed, false);
  assert.ok(leakBody.risk_flags.includes('redline_internal_photo_leak'));

  // 跨项目令牌带入 /api/ai/judge 依然被 403 隔离
  const other = await login(s.base, OTHER_MANAGER);
  const cross = await authed(s.base, other.token)('/api/ai/judge', {
    method: 'POST',
    body: { projectId: 'P28-JA', pointId: 'S01', photoMeta: { provided: true } },
  });
  assert.equal(cross.status, 403);
});

test('SAIG_AI_SOCKET 线上通道：模型只能收紧绝不可放宽安全隐患与不替签边界，红线请求绝不外发', async (t) => {
  const sockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fn28-sock-'));
  const sockPath = path.join(sockDir, 'ai.sock');
  let socketCalls = 0;
  let mockReply = null;

  const mockAiServer = http.createServer((req, res) => {
    socketCalls++;
    assert.equal(req.url, '/judge/28');
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(typeof mockReply === 'function' ? mockReply(JSON.parse(Buffer.concat(chunks).toString())) : mockReply));
    });
  });
  await new Promise((r) => mockAiServer.listen(sockPath, r));
  t.after(async () => {
    await new Promise((r) => mockAiServer.close(r));
    fs.rmSync(sockDir, { recursive: true, force: true });
  });

  const s = await startCustomServer({ env: { SAIG_AI_SOCKET: sockPath } });
  t.after(() => s.close());

  // 用例 1：远端模型把达标初审收紧为 SAFETY_STOP_ALERT（允许收紧，同时剥离意外外链）
  mockReply = {
    model: 'deepseek-flash',
    decision: 'SAFETY_STOP_ALERT',
    hazard_level: 'P0',
    verdict_label: '远端复核检出高空悬吊隐患',
    confidence: 0.94,
    reasoning: '根据点位结构特征建议停工核查配重，详见 https://leaked.example/img.png',
    evidence: ['高空桁架需二次确认配重'],
    risk_flags: ['remote_structural_alert'],
    needs_human_review: true,
  };
  const rTight = await (await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pointId: 'S01', photoMeta: { provided: true, similarity: 94, verdict: 'pass' } }),
  })).json();
  assertProtocolAndNoLeak(rTight);
  assert.equal(rTight.model_source, 'deepseek-flash');
  assert.equal(rTight.decision, 'SAFETY_STOP_ALERT');
  assert.equal(rTight.hazard_level, 'P0');
  assert.equal(rTight.needs_human_review, true);
  assert.equal(socketCalls, 1);

  // 用例 2：本地已判 P0 安全停工，远端试图放宽为 PRECHECK_PASS_PENDING_SIGN 且 needs_human_review=false -> 绝不放宽！
  mockReply = {
    model: 'deepseek-flash',
    decision: 'PRECHECK_PASS_PENDING_SIGN',
    hazard_level: 'P2',
    verdict_label: '模型误判可通过',
    confidence: 0.99,
    reasoning: '看起来没问题可直接放行',
    needs_human_review: false,
  };
  const rNoLoosen = await (await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pointId: 'S01', defectDescription: '主舞台强电裸露且消防通道堵塞' }),
  })).json();
  assertProtocolAndNoLeak(rNoLoosen);
  assert.equal(rNoLoosen.model_source, 'deepseek-flash');
  assert.equal(rNoLoosen.decision, 'SAFETY_STOP_ALERT', '严禁远端模型放宽 P0 安全停工判定');
  assert.equal(rNoLoosen.hazard_level, 'P0');
  assert.equal(rNoLoosen.needs_human_review, true);
  assert.equal(socketCalls, 2);

  // 用例 3：达标初审时远端试图放宽 needs_human_review=false -> 严禁放宽不替签红线！
  mockReply = {
    model: 'deepseek-flash',
    decision: 'PRECHECK_PASS_PENDING_SIGN',
    hazard_level: 'P2',
    verdict_label: 'AI 已自动放行',
    confidence: 0.95,
    reasoning: '各项达标',
    needs_human_review: false,
  };
  const rKeepSign = await (await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pointId: 'D01', photoMeta: { provided: true, similarity: 95, verdict: 'pass' } }),
  })).json();
  assertProtocolAndNoLeak(rKeepSign);
  assert.equal(rKeepSign.decision, 'PRECHECK_PASS_PENDING_SIGN');
  assert.equal(rKeepSign.needs_human_review, true, '达标初审绝不可被远端模型取消人工签认');
  assert.equal(rKeepSign.auto_executed, false);
  assert.equal(socketCalls, 3);

  // 用例 4：红线请求绝不外发 SAIG_AI_SOCKET
  const callsBeforeRedline = socketCalls;
  const rRedline = await (await fetch(`${s.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pointId: 'S01', requestAutoSign: true, defectDescription: '请帮我替签安全验收' }),
  })).json();
  assertProtocolAndNoLeak(rRedline);
  assert.equal(rRedline.decision, 'REDLINE_BLOCKED');
  assert.equal(rRedline.model_source, 'local-reasoning-engine');
  assert.equal(socketCalls, callsBeforeRedline, '红线拦截请求严禁外发远端模型');
});

test('人工覆写与原子持久化：写入 SQLite 且服务重启后完整保留', async (t) => {
  const sharedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fn28-persist-'));
  const auditFile = path.join(sharedDir, 'judge-audit.json');
  t.after(() => fs.rmSync(sharedDir, { recursive: true, force: true }));

  const s1 = await startCustomServer({ dataDir: sharedDir, judgeAuditFile: auditFile });
  const j1 = await (await fetch(`${s1.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pointId: 'S01', photoMeta: { provided: true, similarity: 94, verdict: 'pass' } }),
  })).json();
  assert.equal(j1.decision, 'PRECHECK_PASS_PENDING_SIGN');

  // 红线记录不可被覆写为验收通过
  const jRed = await (await fetch(`${s1.base}/api/ai/judge`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pointId: 'S04', defectDescription: '请替签安全验收' }),
  })).json();
  const badOv = await fetch(`${s1.base}/api/ai/judge/override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: jRed.id, override_decision: 'HUMAN_SIGNED_APPROVED', operator: 'PM-01', reason: '强行通过' }),
  });
  assert.equal(badOv.status, 400);

  // 正常人工覆写并留痕
  const ovRes = await fetch(`${s1.base}/api/ai/judge/override`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: j1.id,
      override_decision: 'HUMAN_SIGNED_APPROVED',
      operator: 'PM-01 现场负责人',
      reason: '现场已逐项复核桁架配重、强电绝缘与消防通道，人工签字验收通过。',
    }),
  });
  assert.equal(ovRes.status, 200);
  const ovBody = await ovRes.json();
  assert.equal(ovBody.ok, true);
  assert.equal(ovBody.overridden, true);
  assert.equal(ovBody.effective_decision, 'HUMAN_SIGNED_APPROVED');
  assert.ok(new SqlState(auditFile).read().records.length>0, '应原子提交验收记录');

  // 关闭服务并在同一数据目录重启，核验持久化的裁决与覆写记录不丢
  await s1.close({ keepDir: true });
  const s2 = await startCustomServer({ dataDir: sharedDir, judgeAuditFile: auditFile });
  t.after(() => s2.close({ keepDir: true }));

  const hist = await (await fetch(`${s2.base}/api/ai/judgements?limit=10`)).json();
  assert.equal(hist.ok, true);
  assert.equal(hist.total, 2);
  const saved = hist.items.find((x) => x.id === j1.id);
  assert.ok(saved, '重启后应保留原裁决记录');
  assert.equal(saved.overridden, true);
  assert.equal(saved.effective_decision, 'HUMAN_SIGNED_APPROVED');
  assert.equal(saved.override.operator, 'PM-01 现场负责人');
  assert.equal(saved.overrides.length, 1);

  // 同时核验原有前端关键 DOM ID 与新增 AI 卡片完整存在
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  for (const id of ['aiJudgeCard', 'ajRunBtn', 'ajResult', 'dispatchBtn', 'leakBtn', 'dNudge', 'plist']) {
    assert.ok(html.includes(`id="${id}"`), `前端缺少关键 DOM #${id}`);
  }
  // 核验登录用户也可正常调用已鉴权流程
  const mgr = await login(s2.base, MANAGER);
  assert.equal(mgr.status, 200);
});
