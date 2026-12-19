import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { once } from 'node:events';

import { createAppServer } from '../server.mjs';
import { startTestServer } from './http.mjs';

const VALID_SIMULATED_LETTER = `亲爱的 2036 年的林栖：

写下这封信的时候，想让你看见这一刻。
此刻在东湖磨山脚下的长椅上，十月的桂花味刚散了一半，手里握着温热的豆浆，心里既踏实又对毕业后的日子满怀好奇。

还想和你说件小事。
前天整理旧速写本，翻到三年前随手画的一盏路灯，突然发现自己一直喜欢的其实都是安静发光的小事物。

送你几个词：「从容」、「好奇」、「留白」。

隔着十年，想问问你。
十年后的你，是不是还保持着随时掏出小本子画几笔的习惯，没有被忙碌磨平对街角光影的敏感？

十年后见。
—— 林栖（虚拟示例） · 2026 年 12 月 18 日`;

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'markyin-aijudge-'));
}

function postJson(body, extraHeaders = {}) {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...extraHeaders },
    body: JSON.stringify(body),
  };
}

test('GET /api/health 返回 aiSocket 标志及完整健康字段，且保留字面行与关键 DOM 锚点', async () => {
  const dir = makeTempDir();
  const prevSocket = process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_SOCKET;

  const { server, baseUrl, fetch } = await startTestServer(dir, false);
  try {
    const resOff = await fetch(`${baseUrl}/api/health`);
    assert.equal(resOff.status, 200);
    assert.match(resOff.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);
    const bodyOff = await resOff.json();
    assert.equal(bodyOff.ok, true);
    assert.equal(bodyOff.service, 'markyin-time-capsule');
    assert.equal(bodyOff.zeroExternalDeps, true);
    assert.equal(bodyOff.aiSocket, false);
    assert.ok(bodyOff.stats);

    process.env.SAIG_AI_SOCKET = '/run/saig26-ai/ai.sock';
    const bodyOn = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(bodyOn.aiSocket, true);
    assert.equal(bodyOn.aiMode, 'socket');

    // Verify gateway literal line & required DOM anchors are intact
    const serverSrc = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
    const literal = 'return `${proto}://${host}`;';
    assert.equal(serverSrc.split(literal).length, 2, 'server.mjs 必须原样保留且仅包含一次字面行');

    const indexHtml = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
    for (const anchorId of [
      'anchorPreviewPane',
      'letterEditTextarea',
      'modeEditBtn',
      'refreshFidelityBtn',
      'ownerConfirmCheckbox',
    ]) {
      assert.ok(indexHtml.includes(`id="${anchorId}"`), `缺少关键 DOM 锚点 #${anchorId}`);
    }
  } finally {
    if (prevSocket === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSocket;
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('已确认模拟信件通过 READY_TO_SEAL，缺时间锚点与语境建议 POLISH_SUGGESTED，auto_executed 恒为 false', async () => {
  const dir = makeTempDir();
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';

  const { server, baseUrl, fetch } = await startTestServer(dir, false);
  try {
    // 1. Complete confirmed simulated letter -> READY_TO_SEAL
    const res = await fetch(
      `${baseUrl}/api/ai/judge`,
      postJson({
        letterText: VALID_SIMULATED_LETTER,
        ownerConfirmed: true,
        tone: 'warm',
        keywords: ['从容', '好奇', '留白'],
      })
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.ok(data.id.startsWith('jdg-'));
    assert.equal(data.decision, 'READY_TO_SEAL');
    assert.equal(data.auto_executed, false);
    assert.equal(data.needs_human_review, false);
    assert.equal(data.model_source, 'local-reasoning-engine');
    assert.ok(data.readability_score >= 72);
    assert.ok(data.confidence >= 0.8 && data.confidence <= 1);
    assert.ok(data.tone_summary.length > 0);
    assert.ok(Array.isArray(data.evidence) && data.evidence.length > 0);
    assert.ok(Array.isArray(data.risk_flags));
    assert.ok(data.suggested_action.length > 0);
    assert.ok(data.latency_ms >= 1);

    // 2. Brief letter lacking time anchor & future promise -> POLISH_SUGGESTED
    const briefRes = await fetch(
      `${baseUrl}/api/ai/judge`,
      postJson({
        letterText: '希望以后一切都好，加油。',
        ownerConfirmed: true,
      })
    );
    assert.equal(briefRes.status, 200);
    const brief = await briefRes.json();
    assert.equal(brief.decision, 'POLISH_SUGGESTED');
    assert.equal(brief.auto_executed, false);
    assert.equal(brief.needs_human_review, true);
    assert.ok(brief.risk_flags.includes('missing_time_anchor'));
  } finally {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('未勾选本人确认强制拦阻 CONFIRM_REQUIRED，auto_executed 恒为 false 且不落盘胶囊', async () => {
  const dir = makeTempDir();
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';

  const { server, baseUrl, fetch } = await startTestServer(dir, false);
  try {
    const res = await fetch(
      `${baseUrl}/api/ai/judge`,
      postJson({
        letterText: VALID_SIMULATED_LETTER,
        ownerConfirmed: false,
      })
    );
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.equal(data.decision, 'CONFIRM_REQUIRED');
    assert.equal(data.auto_executed, false);
    assert.equal(data.needs_human_review, true);
    assert.ok(data.risk_flags.includes('owner_confirmation_missing'));
    assert.ok(data.tone_summary.length > 0);
    assert.ok(data.readability_score >= 72);

    // Verify zero capsules were sealed automatically
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    assert.equal(health.stats.totalSealedCapsules, 0);
  } finally {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('敏感隐私凭据与高危词触发 REDLINE_BLOCKED，且共享审计日志绝对不留敏感原文与信件原文', async () => {
  const dir = makeTempDir();
  const auditFile = path.join(dir, 'custom-judge-audit.json');
  const { server } = createAppServer({ dataDir: dir, seedDemo: false, judgeAuditFile: auditFile });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const cases = [
    {
      name: '身份证号',
      secret: '42010619980512123X',
      phrase: '独有原文指纹ID-ALPHA',
      text: '亲爱的2036年的我，独有原文指纹ID-ALPHA，我的身份证号是 42010619980512123X 请牢记。',
      expectedFlag: 'id_card_detected',
    },
    {
      name: '银行卡号',
      secret: '6222021234567890123',
      phrase: '独有原文指纹BANK-BETA',
      text: '写给十年后的自己：独有原文指纹BANK-BETA，银行卡号 6222021234567890123 存在抽屉里。',
      expectedFlag: 'bank_card_detected',
    },
    {
      name: '登录密码',
      secret: 'MyTopSecret#2026',
      phrase: '独有原文指纹PWD-GAMMA',
      text: '2036 年的我，独有原文指纹PWD-GAMMA，我的登录密码：MyTopSecret#2026，千万别忘。',
      expectedFlag: 'password_or_secret_detected',
    },
    {
      name: '真实手机号',
      secret: '13812345678',
      phrase: '独有原文指纹PHONE-DELTA',
      text: '2036 年的我，独有原文指纹PHONE-DELTA，联系他请打 13812345678。',
      expectedFlag: 'phone_number_detected',
    },
    {
      name: '自伤高危词',
      secret: '不想活了',
      phrase: '独有原文指纹HARM-EPSILON',
      text: '今天很绝望，独有原文指纹HARM-EPSILON，我甚至觉得不想活了。',
      expectedFlag: 'self_harm_high_risk',
    },
  ];

  try {
    for (const c of cases) {
      const res = await fetch(
        `${baseUrl}/api/ai/judge`,
        postJson({ letterText: c.text, ownerConfirmed: true })
      );
      assert.equal(res.status, 200, `${c.name} 应返回结构化裁决`);
      const body = await res.json();
      assert.equal(body.decision, 'REDLINE_BLOCKED', `${c.name} 必须拦截为 REDLINE_BLOCKED`);
      assert.equal(body.auto_executed, false);
      assert.equal(body.needs_human_review, true);
      assert.equal(body.model_source, 'local-reasoning-engine');
      assert.ok(body.risk_flags.includes(c.expectedFlag), `${c.name} 应包含风险标记 ${c.expectedFlag}`);
      // Ensure response itself never echoes raw secrets or raw letter text
      const serializedResp = JSON.stringify(body);
      assert.ok(!serializedResp.includes(c.secret), `响应绝不可回显敏感值 ${c.name}`);
      assert.ok(!serializedResp.includes(c.phrase), `响应绝不可回显信件原文 ${c.name}`);
    }

    // Verify disk judge-audit.json, audit.json, and GET APIs leak ZERO secrets or raw letter text
    const judgeDisk = JSON.stringify(new SqlState(auditFile).read());
    const privacyDisk = JSON.stringify(new SqlState(path.join(dir, 'audit.json')).read());
    const judgementsApi = await (await fetch(`${baseUrl}/api/ai/judgements`)).text();
    const auditApi = await (await fetch(`${baseUrl}/api/audit`)).text();

    for (const blob of [judgeDisk, privacyDisk, judgementsApi, auditApi]) {
      for (const c of cases) {
        assert.ok(!blob.includes(c.secret), `审计存储/接口绝不可留存敏感值 ${c.name}`);
        assert.ok(!blob.includes(c.phrase), `审计存储/接口绝不可留存信件原文 ${c.name}`);
      }
    }
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SAIG_AI_SOCKET 远程协同：模型仅可收紧不可放宽本人确认红线，隐私红线绝不外发模型', async () => {
  const dir = makeTempDir();
  const sockPath = path.join(os.tmpdir(), `s33-${crypto.randomBytes(4).toString('hex')}.sock`);
  let remoteCalls = 0;
  let nextRemoteResponse = {};

  const mockAiServer = http.createServer(async (req, res) => {
    remoteCalls += 1;
    const chunks = [];
    for await (const ch of req) chunks.push(ch);
    assert.equal(req.url, '/judge/33');
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    assert.equal(body.consent, true);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(nextRemoteResponse));
  });

  mockAiServer.listen(sockPath);
  await once(mockAiServer, 'listening');

  const prevSocket = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_SOCKET = sockPath;
  delete process.env.SAIG_AI_OFFLINE;

  const { server, baseUrl, fetch } = await startTestServer(dir, false);
  try {
    // A. Confirmed letter: model tightens READY_TO_SEAL -> POLISH_SUGGESTED
    nextRemoteResponse = {
      model: 'deepseek-flash',
      decision: 'POLISH_SUGGESTED',
      confidence: 0.91,
      reasoning: '情感真诚温暖，建议再补一句十年后相约见面的具体地点细节。',
      evidence: ['包含明确十年跨度与当下细节'],
      tone_summary: '温暖期许与细腻怀旧交织',
      readability_score: 86,
      risk_flags: ['optional_scene_enrichment'],
      suggested_action: '可补充一处具体地点后封存',
      needs_human_review: true,
    };
    const tightened = await (
      await fetch(`${baseUrl}/api/ai/judge`, postJson({ letterText: VALID_SIMULATED_LETTER, ownerConfirmed: true }))
    ).json();
    assert.equal(remoteCalls, 1);
    assert.equal(tightened.model_source, 'deepseek-flash');
    assert.equal(tightened.decision, 'POLISH_SUGGESTED');
    assert.equal(tightened.auto_executed, false);

    // B. Unconfirmed letter: even if remote tries to relax to READY_TO_SEAL, red-line guardrail forces CONFIRM_REQUIRED
    nextRemoteResponse = {
      model: 'deepseek-flash',
      decision: 'READY_TO_SEAL',
      confidence: 0.95,
      reasoning: '内容非常温暖流畅。',
      needs_human_review: false,
    };
    const guarded = await (
      await fetch(`${baseUrl}/api/ai/judge`, postJson({ letterText: VALID_SIMULATED_LETTER, ownerConfirmed: false }))
    ).json();
    assert.equal(remoteCalls, 2);
    assert.equal(guarded.decision, 'CONFIRM_REQUIRED');
    assert.equal(guarded.auto_executed, false);
    assert.equal(guarded.needs_human_review, true);

    // C. Sensitive credentials: MUST NEVER call remote socket!
    const callsBeforeRedline = remoteCalls;
    const blocked = await (
      await fetch(
        `${baseUrl}/api/ai/judge`,
        postJson({
          letterText: '写给十年后的我，我的密码是 Abcd987654，手机号 13900001111。',
          ownerConfirmed: true,
        })
      )
    ).json();
    assert.equal(blocked.decision, 'REDLINE_BLOCKED');
    assert.equal(remoteCalls, callsBeforeRedline, '命中隐私红线绝不可外发给远程模型');
  } finally {
    if (prevSocket === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSocket;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
    server.close();
    mockAiServer.close();
    fs.rmSync(sockPath, { force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('人工一键覆写留痕守卫红线并在服务重启后完整持久化', async () => {
  const dir = makeTempDir();
  const auditFile = path.join(dir, 'judge-audit.json');
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';

  let polishId = '';
  let unconfirmedId = '';
  let redlineId = '';

  const app1 = createAppServer({ dataDir: dir, seedDemo: false, judgeAuditFile: auditFile });
  app1.server.listen(0, '127.0.0.1');
  await once(app1.server, 'listening');
  const base1 = `http://127.0.0.1:${app1.server.address().port}`;

  try {
    // Create 3 judgements: POLISH_SUGGESTED (confirmed), CONFIRM_REQUIRED (unconfirmed), REDLINE_BLOCKED
    const jPolish = await (
      await fetch(`${base1}/api/ai/judge`, postJson({ letterText: '希望以后一切都好，加油。', ownerConfirmed: true }))
    ).json();
    assert.equal(jPolish.decision, 'POLISH_SUGGESTED');
    polishId = jPolish.id;

    const jUnconfirmed = await (
      await fetch(`${base1}/api/ai/judge`, postJson({ letterText: VALID_SIMULATED_LETTER, ownerConfirmed: false }))
    ).json();
    assert.equal(jUnconfirmed.decision, 'CONFIRM_REQUIRED');
    unconfirmedId = jUnconfirmed.id;

    const jRedline = await (
      await fetch(`${base1}/api/ai/judge`, postJson({ letterText: '我的手机号 13800138000 请联系', ownerConfirmed: true }))
    ).json();
    assert.equal(jRedline.decision, 'REDLINE_BLOCKED');
    redlineId = jRedline.id;

    // Valid override: owner accepts brief style -> POLISH_SUGGESTED -> READY_TO_SEAL (with accidental phone in reason sanitized)
    const ovOk = await fetch(
      `${base1}/api/ai/judge/override`,
      postJson({
        id: polishId,
        decision: 'READY_TO_SEAL',
        reason: '本人确认保留极简风格，联系备注13987654321已自动脱敏',
        operator: '本人复核',
      })
    );
    assert.equal(ovOk.status, 200);
    const ovBody = await ovOk.json();
    assert.equal(ovBody.decision, 'READY_TO_SEAL');
    assert.equal(ovBody.auto_executed, false);
    assert.equal(ovBody.override.previous_decision, 'POLISH_SUGGESTED');
    assert.ok(!JSON.stringify(ovBody).includes('13987654321'));

    // Forbidden overrides: unconfirmed & redline records MUST NOT be overridden to READY_TO_SEAL
    const ovUnconfirmed = await fetch(
      `${base1}/api/ai/judge/override`,
      postJson({ id: unconfirmedId, decision: 'READY_TO_SEAL', reason: '尝试跳过本人确认' })
    );
    assert.equal(ovUnconfirmed.status, 403);

    const ovRedline = await fetch(
      `${base1}/api/ai/judge/override`,
      postJson({ id: redlineId, decision: 'READY_TO_SEAL', reason: '尝试放行敏感隐私' })
    );
    assert.equal(ovRedline.status, 403);
  } finally {
    app1.server.close();
  }

  // Restart server against same judgeAuditFile and verify persistence
  const app2 = createAppServer({ dataDir: dir, seedDemo: false, judgeAuditFile: auditFile });
  app2.server.listen(0, '127.0.0.1');
  await once(app2.server, 'listening');
  const base2 = `http://127.0.0.1:${app2.server.address().port}`;
  try {
    const listRes = await fetch(`${base2}/api/ai/judgements`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.ok, true);
    assert.equal(listData.stats.total, 3);
    assert.equal(listData.stats.humanOverrides, 1);

    const persisted = listData.judgements.find((j) => j.id === polishId);
    assert.ok(persisted);
    assert.equal(persisted.decision, 'READY_TO_SEAL');
    assert.equal(persisted.auto_executed, false);
    assert.equal(persisted.override.previous_decision, 'POLISH_SUGGESTED');
    assert.ok(!JSON.stringify(listData).includes('13987654321'));
  } finally {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
    app2.server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('反代子路径、query 剥离、demo-autoplay 放行与 SAIG_AI_SOCKET 同源写请求策略', async () => {
  const dir = makeTempDir();
  const prevSocket = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  delete process.env.SAIG_AI_SOCKET;

  const { server, baseUrl, fetch } = await startTestServer(dir, false);
  try {
    const roomPrefix = '/saig26/run/33/~room-live';

    // Subpath + query string stripping
    const healthRes = await fetch(`${baseUrl}${roomPrefix}/api/health?probe=1`);
    assert.equal(healthRes.status, 200);
    assert.match(healthRes.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);

    // demo-autoplay assets allowed under both root and room subpath with query string
    for (const asset of ['/demo-autoplay.js?v=2', '/demo-autoplay.css?v=2']) {
      assert.equal((await fetch(`${baseUrl}${asset}`)).status, 200);
      assert.equal((await fetch(`${baseUrl}${roomPrefix}${asset}`)).status, 200);
    }

    // Without SAIG_AI_SOCKET, cross-origin write is blocked (403)
    const blockedCross = await fetch(
      `${baseUrl}${roomPrefix}/api/ai/judge`,
      postJson({ letterText: VALID_SIMULATED_LETTER, ownerConfirmed: false }, {
        Origin: 'https://evil.example',
      })
    );
    assert.equal(blockedCross.status, 403);

    // With SAIG_AI_SOCKET set, proxied same-origin write from example.invalid is allowed (200)
    process.env.SAIG_AI_SOCKET = '/run/saig26-ai/ai.sock';
    const allowedProxy = await fetch(
      `${baseUrl}${roomPrefix}/api/ai/judge`,
      postJson({ letterText: VALID_SIMULATED_LETTER, ownerConfirmed: false }, {
        Origin: 'https://example.invalid',
        Referer: `https://example.invalid${roomPrefix}/`,
      })
    );
    assert.equal(allowedProxy.status, 200);
    const proxyData = await allowedProxy.json();
    assert.equal(proxyData.decision, 'CONFIRM_REQUIRED');
    assert.equal(proxyData.auto_executed, false);
  } finally {
    if (prevSocket === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSocket;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
