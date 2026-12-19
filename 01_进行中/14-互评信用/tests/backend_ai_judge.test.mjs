import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

async function withServer(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig14-test-'));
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

test('GET /api/health 与前端静态页面正常返回', async () => {
  await withServer(async ({ baseUrl }) => {
    const h = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(h.ok, true);
    assert.equal(h.mode, 'node');
    assert.equal(h.summary.totalOrders, 260);
    const html = await fetch(`${baseUrl}/`).then((r) => r.text());
    assert.match(html, /青渡/);
    assert.match(html, /demo-autoplay\.js/);
  });
});

test('POST /api/ai/judge 自动识别互刷与恶意差评', async () => {
  await withServer(async ({ baseUrl }) => {
    const spam = await fetch(`${baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: '两人在15分钟内连续互刷3单5星好评，且均无真实取餐时间差。',
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(spam.ok, true);
    assert.equal(spam.decision, 'DOWNWEIGHT_SPAM');
    assert.equal(spam.auto_executed, true);

    const malicious = await fetch(`${baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: '对方按时完成带饭，但因口味偏好收到恶意差评1星并带情绪化辱骂。',
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(malicious.decision, 'REJECT_MALICIOUS');
  });
});

test('AI 自动仲裁异常组并跨重启持久化（含申诉自动释放恢复计分）', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig14-persist-'));
  process.env.SAIG_AI_OFFLINE = '1';
  try {
    let srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    let url = `http://127.0.0.1:${srv.address().port}`;

    // 1. 先在无合理申诉时由 AI 自动确认隔离 R2:245-246-247
    const r1 = await fetch(`${url}/api/cases/ai-adjudicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'R2:245-246-247', appealText: '', autoApply: true })
    }).then((r) => r.json());
    assert.equal(r1.ok, true);
    assert.equal(r1.verdict.decision, 'CONFIRM_ISOLATION');
    assert.equal(r1.verdict.appliedDecision, 'confirm');

    // 2. 带合理社团活动申诉由 AI 自动释放 R1:241-242-243-244
    const r2 = await fetch(`${url}/api/cases/ai-adjudicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: 'R1:241-242-243-244',
        appealText: '已核实为校青年社团连续两日集中搬运活动物资，有现场老师证明',
        autoApply: true
      })
    }).then((r) => r.json());
    assert.equal(r2.ok, true);
    assert.equal(r2.verdict.decision, 'UPHOLD_APPEAL');
    assert.equal(r2.verdict.appliedDecision, 'release');

    srv.closeAllConnections?.();
    await new Promise((r) => srv.close(r));

    // 3. 重启服务校验持久化
    srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${srv.address().port}`;
    const state = await fetch(`${url}/api/state`).then((r) => r.json());
    assert.ok(state.decisions.some((d) => d.key === 'R1:241-242-243-244' && d.decision === 'release'));
    assert.ok(state.decisions.some((d) => d.key === 'R2:245-246-247' && d.decision === 'confirm'));
    assert.ok(state.aiStats.totalJudged >= 2);
    const rep = await fetch(`${url}/api/report`).then((r) => r.json());
    assert.equal(rep.selfCheck.passed, rep.selfCheck.checked);
    srv.closeAllConnections?.();
    await new Promise((r) => srv.close(r));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('反代前缀剥离：/saig26/run/14/~room/ 静态资源与 API 均正常响应', async () => {
  await withServer(async ({ baseUrl }) => {
    const html = await fetch(`${baseUrl}/saig26/run/14/~room/?role=b&order=260`).then((r) => r.text());
    assert.match(html, /青渡/);
    assert.match(html, /qr\.js/);
    const qrJs = await fetch(`${baseUrl}/saig26/run/14/~room/qr.js`).then((r) => r.text());
    assert.match(qrJs, /SAIG_QR_SVG/);
    const st = await fetch(`${baseUrl}/saig26/run/14/~room/api/state`).then((r) => r.json());
    assert.equal(st.ok, true);
    assert.equal(st.summary.totalOrders, 260);
  });
});

test('服务端真双盲脱敏与 SSE 实时推送：单方提交掩码为 null（sealed: true），齐评后同时揭晓', async () => {
  await withServer(async ({ baseUrl }) => {
    // 连接 B 同学（actorId=1）的 SSE 流
    const ac = new AbortController();
    const sseRes = await fetch(`${baseUrl}/saig26/run/14/~room/api/events?role=actor&actorId=1`, {
      signal: ac.signal
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    const nextStateEvent = async () => {
      while (true) {
        const idx = buf.indexOf('\n\n');
        if (idx >= 0) {
          const chunk = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const dataLine = chunk.split('\n').find((l) => l.startsWith('data: '));
          const evLine = chunk.split('\n').find((l) => l.startsWith('event: '));
          if (evLine === 'event: state' && dataLine) return JSON.parse(dataLine.slice(6));
          continue;
        }
        const { value, done } = await reader.read();
        if (done) throw new Error('SSE closed early');
        buf += dec.decode(value, { stream: true });
      }
    };

    const initEv = await nextStateEvent();
    assert.equal(initEv.maskedForActor, 1);

    // A 同学（actorId=0）给订单 260 提交 5 星
    const rA = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'a', 'X-Actor-Id': '0' },
      body: JSON.stringify({ entry: [260, 0, 5] })
    }).then((r) => r.json());
    assert.equal(rA.ok, true);

    // SSE 推送给 B 的状态中，A 的星级必须掩码为 null 且标 sealed: true
    const sseAfterA = await nextStateEvent();
    const maskedEntry = sseAfterA.history.find((e) => Array.isArray(e) && e[0] === 260 && e[1] === 0);
    assert.deepEqual(maskedEntry, [260, 0, null, { sealed: true }]);

    // GET /api/state?role=actor&actorId=1 同样掩码为 null
    const stateB = await fetch(`${baseUrl}/api/state?role=actor&actorId=1`).then((r) => r.json());
    const bHist = stateB.history.find((e) => Array.isArray(e) && e[0] === 260 && e[1] === 0);
    assert.deepEqual(bHist, [260, 0, null, { sealed: true }]);
    // 不带 actorId 保持原样兼容
    const stateFull = await fetch(`${baseUrl}/api/state`).then((r) => r.json());
    assert.deepEqual(stateFull.history.find((e) => e[0] === 260 && e[1] === 0), [260, 0, 5]);

    // B 同学（actorId=1）提交 3 星后，双方同时揭晓
    const rB = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'b', 'X-Actor-Id': '1' },
      body: JSON.stringify({ entry: [260, 1, 3] })
    }).then((r) => r.json());
    assert.equal(rB.ok, true);

    const sseAfterB = await nextStateEvent();
    assert.deepEqual(sseAfterB.history.find((e) => e[0] === 260 && e[1] === 0), [260, 0, 5]);
    assert.deepEqual(sseAfterB.history.find((e) => e[0] === 260 && e[1] === 1), [260, 1, 3]);
    ac.abort();
  });
});

test('写隔离与手机端申诉：越权提交与越权裁决返回 403，合法申诉落盘', async () => {
  await withServer(async ({ baseUrl }) => {
    // 1. X-Actor-Id=1 越权代 0 提交评价 -> 403
    const badEntry = await fetch(`${baseUrl}/api/entries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'b', 'X-Actor-Id': '1' },
      body: JSON.stringify({ entry: [260, 0, 5] })
    });
    assert.equal(badEntry.status, 403);

    // 2. X-Actor-Role=a/b 禁止直接裁决 /api/cases/decision 与 /api/cases/ai-adjudicate -> 403
    for (const role of ['a', 'b']) {
      const dec = await fetch(`${baseUrl}/api/cases/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': role },
        body: JSON.stringify({ key: 'R1:241-242-243-244', decision: 'release', reason: '尝试自行解封', reviewer: '值班导师' })
      });
      assert.equal(dec.status, 403);

      const aiDec = await fetch(`${baseUrl}/api/cases/ai-adjudicate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Actor-Role': role },
        body: JSON.stringify({ key: 'R1:241-242-243-244', appealText: '社团集中活动有证明' })
      });
      assert.equal(aiDec.status, 403);
    }

    // 3. 非本案参与者申诉 -> 403；含敏感手机号 -> 400；参与者合法申诉 -> 200 落盘
    const badActorAppeal = await fetch(`${baseUrl}/api/cases/appeal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'a', 'X-Actor-Id': '0' },
      body: JSON.stringify({ key: 'R1:241-242-243-244', appealText: '社团集中搬运物资有证明' })
    });
    assert.equal(badActorAppeal.status, 403);

    const redAppeal = await fetch(`${baseUrl}/api/cases/appeal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'a', 'X-Actor-Id': '4' },
      body: JSON.stringify({ key: 'R1:241-242-243-244', appealText: '请联系手机 13800138000 核实' })
    });
    assert.equal(redAppeal.status, 400);

    const okAppeal = await fetch(`${baseUrl}/api/cases/appeal`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'a', 'X-Actor-Id': '4' },
      body: JSON.stringify({ key: 'R1:241-242-243-244', orderId: 241, appealText: '已核实为校青年社团连续集中搬运物资' })
    }).then((r) => r.json());
    assert.equal(okAppeal.ok, true);
    assert.equal(okAppeal.appeal.key, 'R1:241-242-243-244');
    assert.ok(okAppeal.state.appeals.some((a) => a.key === 'R1:241-242-243-244' && a.actorId === 4));
  });
});

test('集中活动需要交接依据，否认和假设不能被当成互刷事实',async()=>{
  await withServer(async({baseUrl})=>{
    const run=async(action,body)=> (await fetch(baseUrl+'/api/'+action,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,skipRemote:true})})).json();
    for (const input of ['并没有互刷，只是同路','如何判断是否属于互刷？']){
      const r=await run('ai/judge',{input});
      assert.equal(r.decision,'ESCALATE_REVIEW');assert.equal(r.auto_executed,false);
    }
    const r=await run('cases/ai-adjudicate',{key:'R1:241-242-243-244',appealText:'自称社团集中活动，未核实，没有证明',autoApply:true});
    assert.equal(r.verdict.decision,'ESCALATE_REVIEW');
    assert.equal(r.verdict.appliedDecision,null);assert.equal(r.verdict.auto_executed,false);
    assert.match(r.verdict.reasoning,/矛盾/);
  });
});
