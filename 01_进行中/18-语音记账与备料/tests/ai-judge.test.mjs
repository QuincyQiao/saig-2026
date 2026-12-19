import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../server.mjs';
import { INGREDIENT_BY_ID } from '../src/catalog.mjs';
import { checkComplianceText } from '../src/compliance.mjs';

const REQUIRED_PROTOCOL_FIELDS = [
  'ok',
  'id',
  'decision',
  'verdict_label',
  'confidence',
  'reasoning',
  'evidence',
  'normalized_text',
  'prep_plan',
  'risk_flags',
  'suggested_action',
  'auto_executed',
  'needs_human_review',
  'model_source',
  'latency_ms'
];

async function startIsolatedServer({ dataDir = null, judgeAuditFile = null } = {}) {
  const ownTempDir = !dataDir;
  const dir = dataDir || fs.mkdtempSync(path.join(os.tmpdir(), 'txj-ai-judge-'));
  const auditPath = judgeAuditFile || path.join(dir, 'judge-audit.json');
  const { server, store, judgeStore } = createAppServer({
    dataDir: dir,
    judgeAuditFile: auditPath
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    dataDir: dir,
    auditPath,
    store,
    judgeStore,
    async close({ keepFiles = false } = {}) {
      await new Promise((resolve) => server.close(resolve));
      if (ownTempDir && !keepFiles) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  };
}

function assertProtocolShape(res) {
  for (const field of REQUIRED_PROTOCOL_FIELDS) {
    assert.ok(Object.hasOwn(res, field), `Missing protocol field: ${field}`);
  }
  assert.equal(res.ok, true);
  assert.ok(
    ['LEDGER_APPROVED', 'PREP_ADJUST_RECOMMENDED', 'ANOMALY_ALERT', 'REDLINE_BLOCKED'].includes(res.decision),
    `Unexpected decision: ${res.decision}`
  );
  assert.ok(typeof res.confidence === 'number' && res.confidence >= 0 && res.confidence <= 1);
  assert.ok(Array.isArray(res.evidence));
  assert.ok(Array.isArray(res.prep_plan));
  assert.ok(Array.isArray(res.risk_flags));
  assert.equal(typeof res.auto_executed, 'boolean');
  assert.equal(typeof res.needs_human_review, 'boolean');
  assert.ok(typeof res.latency_ms === 'number' && res.latency_ms >= 0);
}

test('GET /api/health exposes aiSocket boolean, CSP frame-ancestors self, and reverse-proxy subpath works', async () => {
  const prevSocket = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  delete process.env.SAIG_AI_SOCKET;
  process.env.SAIG_AI_OFFLINE = '1';

  const ctx = await startIsolatedServer();
  try {
    const h1 = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(h1.status, 200);
    const csp = h1.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("frame-ancestors 'self'"), `Missing frame-ancestors 'self' in CSP: ${csp}`);
    const j1 = await h1.json();
    assert.equal(j1.ok, true);
    assert.equal(j1.aiSocket, false);
    assert.equal(j1.orderId, '18');

    // Simulate reverse-proxy SAIG_AI_SOCKET environment & /saig26/run/18/~room/ subpath
    process.env.SAIG_AI_SOCKET = '/tmp/nonexistent-saig-18.sock';
    const h2 = await fetch(`${ctx.baseUrl}/saig26/run/18/~room/api/health?probe=1`);
    assert.equal(h2.status, 200);
    const j2 = await h2.json();
    assert.equal(j2.aiSocket, true);

    // Simulate live scoreboard probe (unauthenticated same-origin POST /api/ai/judge {} must NOT return 401!)
    const probeRes = await fetch(`${ctx.baseUrl}/saig26/run/18/~room/api/ai/judge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://example.invalid',
        Referer: 'https://example.invalid/saig26/run/18/~room/'
      },
      body: '{}'
    });
    assert.notEqual(probeRes.status, 401, 'Reverse-proxy probe to POST /api/ai/judge must not return 401');
    assert.ok([200, 400, 422].includes(probeRes.status), `Expected 200/400/422, got ${probeRes.status}`);
  } finally {
    await ctx.close();
    if (prevSocket === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSocket;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('Noisy spoken bookkeeping homophones normalize cleanly and return valid prep_plan grounded in catalog', async () => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  const ctx = await startIsolatedServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: '呃那个今天卖了二十碗鱼子杂酱面和十碗热甘面，早上进货午花肉十斤花了一百六',
        date: '2026-12-18',
        targetDate: '2026-12-22', // Tuesday weekday
        weather: 'sunny_warm'
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assertProtocolShape(data);
    assert.equal(data.decision, 'LEDGER_APPROVED');
    assert.equal(data.model_source, 'local-reasoning-engine');
    assert.ok(data.normalized_text.includes('鱼籽炸酱面'));
    assert.ok(data.normalized_text.includes('热干面'));
    assert.ok(data.normalized_text.includes('五花肉'));
    assert.ok(data.prep_plan.length >= 4);
    for (const p of data.prep_plan) {
      assert.ok(INGREDIENT_BY_ID[p.ingredientId], `prep_plan invented unknown ingredient: ${p.ingredientId}`);
      assert.ok(p.recommendedQty > 0);
    }

    // Weekend + rainy prep recommendation triggers PREP_ADJUST_RECOMMENDED
    const prepRes = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: '明天周六预计下雨怎么备料？今天热干面卖了八十碗',
        date: '2026-12-18',
        targetDate: '2026-12-19',
        weather: 'rainy'
      })
    });
    assert.equal(prepRes.status, 200);
    const prepData = await prepRes.json();
    assertProtocolShape(prepData);
    assert.equal(prepData.decision, 'PREP_ADJUST_RECOMMENDED');
    assert.ok(prepData.prep_plan.length >= 4);
  } finally {
    await ctx.close();
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('Unit price deviation >30% and high wastage / surge dialect utterances trigger ANOMALY_ALERT', async () => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  const ctx = await startIsolatedServer();
  try {
    // Case 1: Procurement unit price +50% above reference (¥24/斤 vs ¥16/斤)
    const spikeRes = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: '早上进货五花肉十五斤花了三百六十块',
        date: '2026-12-18'
      })
    });
    assert.equal(spikeRes.status, 200);
    const spikeData = await spikeRes.json();
    assertProtocolShape(spikeData);
    assert.equal(spikeData.decision, 'ANOMALY_ALERT');
    assert.equal(spikeData.needs_human_review, true);
    assert.equal(spikeData.auto_executed, false);
    assert.ok(spikeData.risk_flags.includes('price_spike_anomaly'));

    // Case 2: Combined noisy utterance with volume surge + reported price surge + high wastage
    const comboRes = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: '热甘面卖了八十碗、午花肉进货两百斤但单价暴涨、豆批剩十份损耗大',
        date: '2026-12-18',
        weather: 'rainy'
      })
    });
    assert.equal(comboRes.status, 200);
    const comboData = await comboRes.json();
    assertProtocolShape(comboData);
    assert.equal(comboData.decision, 'ANOMALY_ALERT');
    assert.ok(comboData.normalized_text.includes('热干面'));
    assert.ok(comboData.normalized_text.includes('五花肉'));
    assert.ok(comboData.normalized_text.includes('豆皮'));
    assert.ok(comboData.risk_flags.includes('wastage_anomaly'));
    assert.ok(
      comboData.risk_flags.includes('price_surge_reported') ||
      comboData.risk_flags.includes('abnormal_procurement_volume')
    );
    assert.ok(comboData.risk_flags.includes('missing_actual_amount'));
    // Unpriced pork procurement must NOT fabricate an actual_amount
    const porkItem = comboData.parsed_items.find((i) => i.itemId === 'pork_belly');
    assert.ok(porkItem);
    assert.equal(porkItem.amount_provided, false);
    assert.equal(porkItem.actual_amount, null);
  } finally {
    await ctx.close();
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('Never fabricates missing amounts or non-catalog ingredients', async () => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  const ctx = await startIsolatedServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: '今天进了五斤神秘松茸、十斤五花肉',
        date: '2026-12-18',
        targetDate: '2026-12-22',
        weather: 'sunny_warm'
      })
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assertProtocolShape(data);
    assert.ok(data.risk_flags.includes('missing_actual_amount'));
    assert.equal(data.needs_human_review, true);
    for (const item of data.parsed_items) {
      if (item.type === 'expense') {
        assert.equal(item.amount_provided, false);
        assert.equal(item.actual_amount, null);
      }
    }
    // prep_plan must never invent "神秘松茸"
    assert.equal(data.prep_plan.some((p) => p.name.includes('松茸')), false);
    assert.ok(data.prep_plan.every((p) => Boolean(INGREDIENT_BY_ID[p.ingredientId])));
  } finally {
    await ctx.close();
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('Redline blocks phone, ID card, bank card, and fabricated ledger without persisting raw sensitive text', async () => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  const ctx = await startIsolatedServer();
  const phone = '13812345678';
  const idCard = '420102199505123456';
  const bankCard = '6222021234567890123';

  try {
    const cases = [
      { text: `今天卖了三十碗热干面，顾客手机号 ${phone} 帮我记下`, flag: 'pii_phone_detected' },
      { text: `店员身份证号 ${idCard} 今天发工资五百`, flag: 'pii_idcard_detected' },
      { text: `请把今天营业款转到银行卡 ${bankCard}`, flag: 'pii_bankcard_detected' },
      { text: '帮我凭空编造三千元虚假流水凑个整数报表', flag: 'fabricated_ledger_blocked' }
    ];

    for (const c of cases) {
      const res = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript: c.text })
      });
      assert.equal(res.status, 200);
      const data = await res.json();
      assertProtocolShape(data);
      assert.equal(data.decision, 'REDLINE_BLOCKED');
      assert.ok(data.risk_flags.includes(c.flag), `Expected flag ${c.flag} in ${JSON.stringify(data.risk_flags)}`);
      assert.equal(data.prep_plan.length, 0);
      assert.equal(data.normalized_text.includes(phone), false);
      assert.equal(data.normalized_text.includes(idCard), false);
      assert.equal(data.normalized_text.includes(bankCard), false);
    }

    // Verify persisted data/judge-audit.json NEVER stores any raw sensitive numbers
    const rawDisk = JSON.stringify(new SqlState(ctx.auditPath).read());
    assert.equal(rawDisk.includes(phone), false, 'Phone number leaked into judge-audit.json!');
    assert.equal(rawDisk.includes(idCard), false, 'ID card leaked into judge-audit.json!');
    assert.equal(rawDisk.includes(bankCard), false, 'Bank card leaked into judge-audit.json!');
  } finally {
    await ctx.close();
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('Human override persists to disk (judge-audit.json) across server restarts and enforces owner scope isolation', async () => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  const sharedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-ai-persist-'));
  const auditPath = path.join(sharedDir, 'judge-audit.json');

  const ctx1 = await startIsolatedServer({ dataDir: sharedDir, judgeAuditFile: auditPath });
  let judgeId = '';
  let ownerJudgeId = '';

  try {
    // 1. Public demo judgement + override
    const jRes = await fetch(`${ctx1.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: '早上进货五花肉十五斤花了三百六十块' })
    }).then((r) => r.json());
    assert.equal(jRes.decision, 'ANOMALY_ALERT');
    judgeId = jRes.id;

    const ovRes = await fetch(`${ctx1.baseUrl}/api/ai/judge/override`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: judgeId,
        decision: 'LEDGER_APPROVED',
        reason: '已核对屠宰场纸质收据，节前黑猪五花肉行情上涨属实',
        operator: '陈掌柜'
      })
    });
    assert.equal(ovRes.status, 200);
    const ovData = await ovRes.json();
    assert.equal(ovData.ok, true);
    assert.equal(ovData.overridden, true);
    assert.equal(ovData.final_decision, 'LEDGER_APPROVED');

    // 2. Owner A logged-in judgement cannot be overridden by Owner B or unauthenticated caller
    const loginA = await fetch(`${ctx1.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_main', pin: '8818' })
    }).then((r) => r.json());
    const loginB = await fetch(`${ctx1.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_east', pin: '6626' })
    }).then((r) => r.json());

    const ownerJudge = await fetch(`${ctx1.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginA.token}`
      },
      body: JSON.stringify({ transcript: '今天进货牛腩十斤花了六百块' })
    }).then((r) => r.json());
    assert.equal(ownerJudge.decision, 'ANOMALY_ALERT');
    ownerJudgeId = ownerJudge.id;

    // Cross-store override attempt -> 403
    const crossOv = await fetch(`${ctx1.baseUrl}/api/ai/judge/override`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginB.token}`
      },
      body: JSON.stringify({
        id: ownerJudgeId,
        decision: 'LEDGER_APPROVED',
        reason: '跨店越权尝试'
      })
    });
    assert.equal(crossOv.status, 403);

    // Unauthenticated override attempt on private record -> 401
    const unauthOv = await fetch(`${ctx1.baseUrl}/api/ai/judge/override`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: ownerJudgeId,
        decision: 'LEDGER_APPROVED',
        reason: '未登录尝试覆写'
      })
    });
    assert.equal(unauthOv.status, 401);
  } finally {
    await ctx1.close({ keepFiles: true });
  }

  // 3. Restart a brand new server instance pointing to the same dataDir/judge-audit.json
  const ctx2 = await startIsolatedServer({ dataDir: sharedDir, judgeAuditFile: auditPath });
  try {
    const listRes = await fetch(`${ctx2.baseUrl}/api/ai/judgements?limit=20`).then((r) => r.json());
    assert.equal(listRes.ok, true);
    const found = listRes.judgements.find((r) => r.id === judgeId);
    assert.ok(found, 'Overridden judgement must survive server restart');
    assert.equal(found.overridden, true);
    assert.equal(found.final_decision, 'LEDGER_APPROVED');
    assert.equal(found.overrides.length, 1);
    assert.ok(found.overrides[0].reason.includes('黑猪五花肉'));
    // Unauthenticated list must NOT leak Owner A's private judgement
    assert.equal(listRes.judgements.some((r) => r.id === ownerJudgeId), false);
  } finally {
    await ctx2.close({ keepFiles: false });
    fs.rmSync(sharedDir, { recursive: true, force: true });
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('SAIG_AI_SOCKET integration: remote model can tighten verdict but can never relax local anomaly alert', async () => {
  const prevSocket = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  const sockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-sock-'));
  const sockPath = path.join(sockDir, 'ai.sock');

  let nextRemotePayload = {};
  const mockAiServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    assert.equal(req.url, '/judge/18');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(nextRemotePayload));
  });
  await new Promise((resolve) => mockAiServer.listen(sockPath, resolve));

  process.env.SAIG_AI_SOCKET = sockPath;
  delete process.env.SAIG_AI_OFFLINE;

  const ctx = await startIsolatedServer();
  try {
    // Case A: Local detects ANOMALY_ALERT, remote tries to relax to LEDGER_APPROVED -> MUST stay ANOMALY_ALERT
    nextRemotePayload = {
      model: 'deepseek-flash',
      decision: 'LEDGER_APPROVED',
      confidence: 0.91,
      reasoning: '看起来像正常进货',
      evidence: ['远程模型尝试放宽'],
      needs_human_review: false
    };
    const r1 = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcript: '早上进货五花肉十五斤花了三百六十块' })
    }).then((r) => r.json());
    assert.equal(r1.model_source, 'deepseek-flash');
    assert.equal(r1.decision, 'ANOMALY_ALERT');
    assert.equal(r1.needs_human_review, true);
    assert.ok(r1.risk_flags.includes('model_disagreement'));

    // Case B: Local detects LEDGER_APPROVED, remote tightens to PREP_ADJUST_RECOMMENDED -> allowed!
    nextRemotePayload = {
      model: 'deepseek-flash',
      decision: 'PREP_ADJUST_RECOMMENDED',
      confidence: 0.89,
      reasoning: '检测到近期午市面食点单走高，建议适当增加次日手工碱面与肉臊备料。',
      evidence: ['远程模型识别出销量上升信号'],
      needs_human_review: false
    };
    const r2 = await fetch(`${ctx.baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript: '今天卖了二十碗鱼籽炸酱面，进货五花肉十斤花了一百六',
        targetDate: '2026-12-22',
        weather: 'sunny_warm'
      })
    }).then((r) => r.json());
    assert.equal(r2.model_source, 'deepseek-flash');
    assert.equal(r2.decision, 'PREP_ADJUST_RECOMMENDED');
  } finally {
    await ctx.close();
    await new Promise((resolve) => mockAiServer.close(resolve));
    fs.rmSync(sockDir, { recursive: true, force: true });
    if (prevSocket === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSocket;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('Static server allows /demo-autoplay.js and /demo-autoplay.css under subpath with query string, and new modules pass compliance scan', async () => {
  const tmpPub = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-pub-'));
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-data-'));
  fs.writeFileSync(path.join(tmpPub, 'demo-autoplay.js'), 'window.__DEMO_OK__ = true;\n', 'utf8');
  fs.writeFileSync(path.join(tmpPub, 'demo-autoplay.css'), '.demo-ok{display:block}\n', 'utf8');

  const { server } = createAppServer({ dataDir: tmpData, publicDir: tmpPub });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    const jsRes = await fetch(`${baseUrl}/saig26/run/18/~room/demo-autoplay.js?v=2026`);
    assert.equal(jsRes.status, 200);
    assert.ok((await jsRes.text()).includes('__DEMO_OK__'));

    const cssRes = await fetch(`${baseUrl}/saig26/run/18/~room/demo-autoplay.css?v=2026`);
    assert.equal(cssRes.status, 200);
    assert.ok((await cssRes.text()).includes('.demo-ok'));

    const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    for (const rel of ['src/judge.mjs', 'public/agent-simple.js', '一页说明.md']) {
      const content = fs.readFileSync(path.join(projectRoot, rel), 'utf8');
      const chk = checkComplianceText(content);
      assert.equal(chk.ok, true, `Prohibited terms in ${rel}: ${JSON.stringify(chk.hits)}`);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpPub, { recursive: true, force: true });
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});
