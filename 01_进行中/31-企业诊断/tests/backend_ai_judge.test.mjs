import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createAppServer, stripBase } from '../server.mjs';

const require = createRequire(import.meta.url);
const E = require('../public/assets/engine.js');

async function withServer(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig31-test-'));
  process.env.SAIG_AI_OFFLINE = '1';
  const server = createAppServer({ dataDir: tmpDir });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn({ baseUrl, tmpDir, server });
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('GET /api/health 与前端静态页正常返回并含 3 份预置虚构样例档案', async () => {
  await withServer(async ({ baseUrl }) => {
    const h = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(h.ok, true);
    assert.equal(h.mode, 'node');
    assert.equal(h.recordCount, 3);
    const html = await fetch(`${baseUrl}/`).then((r) => r.text());
    assert.match(html, /知序/);
    assert.match(html, /demo-autoplay\.js/);
  });
});

test('AI 自动裁决反例：12人纸质小厂盲目上大模型 → 判定 FIX_SOP_FIRST 且零收益承诺', async () => {
  await withServer(async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: '我们是一家12人手工小厂，目前连纸质工单都没电子化，没有IT人员，老板想花20万直接上大模型数字员工，听说能节省50%成本。',
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(res.ok, true);
    assert.equal(res.decision, 'FIX_SOP_FIRST');
    assert.equal(res.auto_executed, true);
    assert.ok(res.confidence >= 0.85);
    assert.equal(E.findPromise(JSON.stringify(res)), null, 'AI 裁决结果绝不能包含收益数字承诺');
  });
});

test('完整 10 问诊断、约束重判、导出及跨重启持久化均通过且严守红线', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig31-persist-'));
  process.env.SAIG_AI_OFFLINE = '1';
  try {
    let srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    let url = `http://127.0.0.1:${srv.address().port}`;

    const sampleAnswers = structuredClone(E.data.SAMPLES[0].answers);
    sampleAnswers.company.name = '江城示例精密车间';
    const diagRes = await fetch(`${url}/api/diagnose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: sampleAnswers })
    }).then((r) => r.json());
    assert.equal(diagRes.ok, true);
    assert.equal(diagRes.result.agents.length, 3);
    assert.ok(['RECOMMEND_AI_PILOT', 'HYBRID_LOW_CODE', 'FIX_SOP_FIRST'].includes(diagRes.aiVerdict.decision));
    assert.equal(E.findPromise(JSON.stringify(diagRes.aiVerdict)), null);

    // 压低预算至 3 万后重判，应触发超预算分期或轻量推荐
    const rejudge = await fetch(`${url}/api/diagnoses/${diagRes.record.id}/rejudge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patch: { budget: { custom: 3 } } })
    }).then((r) => r.json());
    assert.equal(rejudge.ok, true);
    assert.equal(rejudge.result.budget.fits, false);
    assert.equal(rejudge.aiVerdict.decision, 'HYBRID_LOW_CODE');

    const mdText = await fetch(`${url}/api/diagnoses/${rejudge.record.id}/export?format=md`).then((r) => r.text());
    assert.match(mdText, /江城示例精密车间/);
    assert.equal(E.findPromise(mdText), null);

    srv.closeAllConnections?.();
    await new Promise((r) => srv.close(r));

    // 第二次启动同一 dataDir：验证诊断档案持久化
    srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${srv.address().port}`;
    const list = await fetch(`${url}/api/diagnoses`).then((r) => r.json());
    assert.equal(list.records.length, 5);
    assert.ok(list.records.some((r) => r.id === rejudge.record.id && r.decision === 'HYBRID_LOW_CODE'));
    srv.closeAllConnections?.();
    await new Promise((r) => srv.close(r));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('POST /api/chat/analyze 对纯网址与口述企业给出区分裁决且选项 ID 规范', async () => {
  await withServer(async ({ baseUrl }) => {
    const urlRes = await fetch(`${baseUrl}/api/chat/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: 'https://example.invalid/saig26/run/31/~LTyeX7kDnz5OSzBP/',
        missingDims: ['company', 'pains', 'budget', 'compliance', 'size', 'timeline'],
        hitCount: 0,
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(urlRes.ok, true);
    assert.equal(urlRes.decision, 'NEED_ENTERPRISE_INFO');
    assert.equal(urlRes.isIrrelevant, true);
    assert.equal(E.findPromise(JSON.stringify(urlRes)), null);

    const oralRes = await fetch(`${baseUrl}/api/chat/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: '我们是一家15人的机械加工小厂，使用Excel表格和纸质单，没有IT人员，预算8万元希望1个月内试一个智能体',
        missingDims: ['compliance'],
        hitCount: 6,
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(oralRes.ok, true);
    assert.equal(oralRes.isIrrelevant, false);
    assert.ok(['RECOMMEND_AI_PILOT', 'FIX_SOP_FIRST', 'HYBRID_LOW_CODE'].includes(oralRes.decision));
    assert.equal(oralRes.inferredAnswers.size, 'xs');
    assert.equal(oralRes.inferredAnswers.timeline, 't1');
    assert.equal(oralRes.inferredAnswers.budget.custom, 8);
    assert.equal(E.findPromise(JSON.stringify(oralRes)), null);

    const midRes = await fetch(`${baseUrl}/api/chat/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: '我们是江城一家45人的汽车零配件加工厂，用ERP和Excel，报价全靠老师傅手算，预算12万',
        missingDims: [],
        hitCount: 7,
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(midRes.inferredAnswers.size, 's');
  });
});

test('POST /api/chat/followup 返回结构化追问解答且严守零收益承诺红线', async () => {
  await withServer(async ({ baseUrl }) => {
    const sampleAnswers = structuredClone(E.data.SAMPLES[0].answers);
    const diagRes = await fetch(`${baseUrl}/api/diagnose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: sampleAnswers, skipRemote: true })
    }).then((r) => r.json());

    const qaRes = await fetch(`${baseUrl}/api/chat/followup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: '为什么推荐这 3 个智能体？首期怎么验收？',
        answers: sampleAnswers,
        recordId: diagRes.record.id,
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(qaRes.ok, true);
    assert.equal(qaRes.decision, 'ANSWER_ADVISOR_QA');
    assert.ok(qaRes.reasoning && qaRes.reasoning.length > 5);
    assert.ok(Array.isArray(qaRes.fallbackItems) && qaRes.fallbackItems.length >= 2);
    assert.equal(E.findPromise(JSON.stringify(qaRes)), null);
  });
});

test('极简对话前端已接入后端 AI 端点并移除硬编码纯离线标签', () => {
  const simpleJs = fs.readFileSync(new URL('../public/assets/agent-simple.js', import.meta.url), 'utf8');
  assert.match(simpleJs, /\.\/api\/health/);
  assert.match(simpleJs, /\.\/api\/chat\/analyze/);
  assert.match(simpleJs, /\.\/api\/diagnose/);
  assert.match(simpleJs, /\.\/api\/chat\/followup/);
  assert.doesNotMatch(simpleJs, /离线本地规则引擎 · 20 条透明测算规则/);
});

test('stripBase 反代前缀剥离与 GET /api/qrcode 零依赖生成有效二维码', async () => {
  assert.equal(stripBase('/saig26/run/31/~room/'), '/');
  assert.equal(stripBase('/saig26/run/31/~room'), '/');
  assert.equal(stripBase('/saig26/run/31/~room/api/health'), '/api/health');

  await withServer(async ({ baseUrl }) => {
    const proxiedHealth = await fetch(`${baseUrl}/saig26/run/31/~room/api/health`).then((r) => r.json());
    assert.equal(proxiedHealth.ok, true);
    assert.equal(proxiedHealth.mode, 'node');
    assert.ok(proxiedHealth.lan);

    const qrJson = await fetch(`${baseUrl}/saig26/run/31/~room/api/qrcode?role=client&recordId=diag-9`).then((r) => r.json());
    assert.equal(qrJson.ok, true);
    assert.equal(qrJson.role, 'client');
    assert.match(qrJson.url, /\/saig26\/run\/31\/~room\/\?role=client&recordId=diag-9$/);
    assert.match(qrJson.svg, /^<svg\b/);

    const qrSvgRes = await fetch(`${baseUrl}/api/qrcode?role=consultant&format=svg`);
    assert.equal(qrSvgRes.status, 200);
    assert.match(qrSvgRes.headers.get('content-type') || '', /image\/svg\+xml/);
    assert.match(await qrSvgRes.text(), /^<svg\b/);
  });
});

test('POST /api/diagnoses/:id/override 持久化顾问人工覆写与签发且严守红线', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig31-override-'));
  process.env.SAIG_AI_OFFLINE = '1';
  try {
    let srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    let url = `http://127.0.0.1:${srv.address().port}`;

    const sampleAnswers = structuredClone(E.data.SAMPLES[0].answers);
    const diagRes = await fetch(`${url}/api/diagnose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers: sampleAnswers, skipRemote: true })
    }).then((r) => r.json());

    const recId = diagRes.record.id;
    const ovRes = await fetch(`${url}/api/diagnoses/${recId}/override`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        decision: 'FIX_SOP_FIRST',
        reason: '现场纸质台账尚未电子化，期望节省 30% 人力成本不予承诺，先梳理 2 周 SOP',
        operator: '张顾问'
      })
    }).then((r) => r.json());

    assert.equal(ovRes.ok, true);
    assert.equal(ovRes.record.aiVerdict.human_override.decision, 'FIX_SOP_FIRST');
    assert.equal(ovRes.record.signOff.status, 'signed');
    assert.equal(ovRes.record.signOff.operator, '张顾问');
    assert.ok(ovRes.record.signOff.signedOffAt);
    assert.equal(E.findPromise(JSON.stringify(ovRes)), null, '覆写说明不得保留收益承诺数字');

    srv.closeAllConnections?.();
    await new Promise((r) => srv.close(r));

    srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${srv.address().port}`;

    const detail = await fetch(`${url}/api/diagnoses/${recId}`).then((r) => r.json());
    assert.equal(detail.record.aiVerdict.human_override.decision, 'FIX_SOP_FIRST');
    assert.equal(detail.record.signOff.status, 'signed');

    const resetRes = await fetch(`${url}/api/diagnoses/${recId}/override`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reset' })
    }).then((r) => r.json());
    assert.equal(resetRes.record.aiVerdict.human_override, undefined);
    assert.equal(resetRes.record.signOff.status, 'pending');

    srv.closeAllConnections?.();
    await new Promise((r) => srv.close(r));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('前端三视图拆分、扫码体验按钮与双端接口契约完整', () => {
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const appJs = fs.readFileSync(new URL('../public/assets/app.js', import.meta.url), 'utf8');
  const simpleJs = fs.readFileSync(new URL('../public/assets/agent-simple.js', import.meta.url), 'utf8');
  assert.match(html, /saigClientPane/);
  assert.match(html, /saigConsultantPane/);
  assert.match(html, /id="qrBtn"/);
  assert.match(html, /qr-browser\.js/);
  assert.match(appJs, /\/override/);
  assert.match(appJs, /签发同步回企业端/);
  assert.match(simpleJs, /\.\/api\/qrcode/);
  assert.match(simpleJs, /\.\/api\/diagnoses\//);
});
