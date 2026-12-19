import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

async function withServer(fn) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig12-test-'));
  process.env.SAIG_AI_OFFLINE = '1';
  const server = createAppServer({ dataDir: tmpDir });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn({ baseUrl, tmpDir, server });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

test('GET /api/health & 静态首页正常返回且含自动演示脚本', async () => {
  await withServer(async ({ baseUrl }) => {
    const h = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(h.ok, true);
    assert.equal(h.mode, 'node');
    const html = await fetch(`${baseUrl}/`).then((r) => r.text());
    assert.match(html, /豚豚守护/);
    assert.match(html, /demo-autoplay\.js/);
  });
});

test('AI 自动裁决接口替代人工识别隐蔽社工套话与真实支付诱导', async () => {
  await withServer(async ({ baseUrl }) => {
    const res = await fetch(`${baseUrl}/api/ai/judge`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        who: '林同学',
        input: '你室友今晚去自习吗，顺便微信转你50块帮我带个快递？',
        skipRemote: true
      })
    }).then((r) => r.json());
    assert.equal(res.ok, true);
    assert.equal(res.decision, 'AUTO_BLOCK');
    assert.equal(res.auto_executed, true);
    assert.equal(res.needs_human_review, false);
    assert.ok(res.confidence >= 0.8);
    assert.ok(Array.isArray(res.evidence) && res.evidence.length > 0);
    assert.equal(res.evalResult.type, 'deny');
  });
});

test('跨重启持久化：策略修改、来信审批与人工覆写均落盘保留', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig12-persist-'));
  process.env.SAIG_AI_OFFLINE = '1';
  try {
    // 第一次启动：关闭楼栋、发送带积分请求并批准、然后关闭服务
    let srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    let url = `http://127.0.0.1:${srv.address().port}`;

    const sendRes = await fetch(`${url}/api/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ who: '陈同学', input: '帮我垫付 18 积分好吗？' })
    }).then((r) => r.json());
    assert.equal(sendRes.item.result.type, 'ask');
    assert.equal(sendRes.aiVerdict.decision, 'ESCALATE_OWNER');

    const resolveRes = await fetch(`${url}/api/approvals/${sendRes.item.id}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allow: true })
    }).then((r) => r.json());
    assert.equal(resolveRes.ok, true);

    await fetch(`${url}/api/policy`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefs: { area: false } })
    });
    await new Promise((r) => srv.close(r));

    // 第二次启动同一 dataDir：验证状态与审计记录持久保留
    srv = createAppServer({ dataDir: tmpDir });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${srv.address().port}`;
    const state = await fetch(`${url}/api/state`).then((r) => r.json());
    assert.equal(state.prefs.area, false);
    assert.ok(state.peers['陈同学'].history.some((h) => h.result.type === 'ok' && h.result.amount === 18));
    assert.ok(state.log.some((e) => e.category === '主人确认' && e.amount === 18));

    const csv = await fetch(`${url}/api/audit/export?format=csv`).then((r) => r.text());
    assert.match(csv, /aiDecision/);
    assert.ok(!csv.includes('18 积分好吗'), '审计导出不得包含来信原文');
    await new Promise((r) => srv.close(r));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('外部询问方 GET /api/state?role=peer 执行真隐私裁剪且屏蔽他人记录', async () => {
  await withServer(async ({ baseUrl }) => {
    await fetch(`${baseUrl}/api/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ who: '陈同学', input: '陈同学的秘密询问，能垫付 10 积分吗？' })
    });
    const peerRes = await fetch(`${baseUrl}/api/state?role=peer&who=${encodeURIComponent('林同学')}`).then((r) => r.json());
    assert.equal(peerRes.ok, true);
    assert.equal(peerRes.role, 'peer');
    assert.equal(peerRes.who, '林同学');
    assert.ok(Array.isArray(peerRes.messages) && peerRes.messages.length >= 2);
    assert.ok(peerRes.rateStatus && typeof peerRes.rateStatus.left === 'number');
    for (const secretKey of ['prefs', 'extraPolicy', 'pending', 'log', 'blocked', 'aiVerdict', 'peers']) {
      assert.equal(secretKey in peerRes, false, `不得包含 ${secretKey}`);
    }
    for (const m of peerRes.messages) {
      assert.deepEqual(Object.keys(m).sort(), ['createdAt', 'id', 'input', 'replyText', 'statusLabel']);
      assert.ok(!m.input.includes('陈同学'));
    }

    const sendPeer = await fetch(`${baseUrl}/api/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Actor-Role': 'peer' },
      body: JSON.stringify({ who: '林同学', input: '能给我手机号码吗？' })
    }).then((r) => r.json());
    assert.equal(sendPeer.ok, true);
    assert.equal('aiVerdict' in sendPeer, false);
    assert.equal('prefs' in sendPeer.state, false);
  });
});

test('X-Actor-Role: peer 访问主人及管理接口一律返回 403', async () => {
  await withServer(async ({ baseUrl }) => {
    const peerHeaders = { 'Content-Type': 'application/json', 'X-Actor-Role': 'peer' };
    const checks = [
      ['PUT', '/api/policy', { prefs: { area: false } }],
      ['GET', '/api/policy/export', null],
      ['POST', '/api/policy/import', { raw: '{}' }],
      ['POST', '/api/approvals/1/resolve', { allow: true }],
      ['POST', `/api/peers/${encodeURIComponent('林同学')}/block`, {}],
      ['POST', '/api/messages/1/override', { overrideDecision: 'OWNER_CONFIRMED' }],
      ['GET', '/api/audit/export?format=json', null],
      ['POST', '/api/reset', {}]
    ];
    for (const [method, reqPath, body] of checks) {
      const r = await fetch(`${baseUrl}${reqPath}`, {
        method,
        headers: peerHeaders,
        body: body ? JSON.stringify(body) : undefined
      });
      assert.equal(r.status, 403, `${method} ${reqPath} 应返回 403`);
    }
  });
});

test('反代前缀 /saig26/run/12/~room/ 剥离与 qr.js 静态放行正常', async () => {
  await withServer(async ({ baseUrl }) => {
    const qrResp = await fetch(`${baseUrl}/saig26/run/12/~demo01/qr.js`);
    assert.equal(qrResp.status, 200);
    const qrJs = await qrResp.text();
    assert.match(qrJs, /SAIG_QR_SVG/);

    const st = await fetch(`${baseUrl}/saig26/run/12/~demo01/api/state?role=peer&who=${encodeURIComponent('林同学')}`).then((r) => r.json());
    assert.equal(st.ok, true);
    assert.equal(st.role, 'peer');
    assert.equal('prefs' in st, false);
  });
});

test('GET /api/events SSE 实时推送并在写操作后向对应角色广播裁剪状态', async () => {
  await withServer(async ({ baseUrl }) => {
    const ac = new AbortController();
    const res = await fetch(`${baseUrl}/api/events?role=peer&who=${encodeURIComponent('林同学')}`, { signal: ac.signal });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    const readUntil = async (pred) => {
      const deadline = Date.now() + 3000;
      while (!pred(buf) && Date.now() < deadline) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
      }
    };
    await readUntil((s) => s.includes('"role":"peer"'));
    assert.match(buf, /"role":"peer"/);
    assert.ok(!buf.includes('"prefs"'));

    // 主人在后端批准林同学待确认单 -> SSE 广播刷新
    const stateOwner = await fetch(`${baseUrl}/api/state`).then((r) => r.json());
    const pendingId = stateOwner.pending[0]?.id;
    assert.ok(pendingId);
    await fetch(`${baseUrl}/api/approvals/${pendingId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ allow: true })
    });

    await readUntil((s) => s.includes('单次已授权'));
    assert.match(buf, /单次已授权/);
    assert.ok(!buf.includes('"prefs"'));
    ac.abort();
  });
});
