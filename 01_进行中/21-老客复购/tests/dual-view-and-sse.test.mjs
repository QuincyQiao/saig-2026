import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { startTestServer, jsonReq, request } from './http.mjs';

test('局域网扫码配置与入会元信息接口不泄露全店会员数据', async (t) => {
  const env = await startTestServer();
  t.after(() => env.close());

  const lan = await jsonReq(env.baseUrl, '/api/lan');
  assert.equal(lan.status, 200);
  assert.equal(lan.data.ok, true);
  assert.ok(Array.isArray(lan.data.urls));

  const meta = await jsonReq(env.baseUrl, '/api/enroll-meta');
  assert.equal(meta.status, 200);
  assert.equal(meta.data.ok, true);
  assert.ok(Array.isArray(meta.data.menu) && meta.data.menu.length > 0);
  assert.equal(meta.data.members, undefined);
});

test('顾客角色接口严格隔离：仅返回本人卡券与消息，禁止拉取全店台账', async (t) => {
  const env = await startTestServer();
  t.after(() => env.close());

  // 顾客态查单会员：只返回本人且剥离内部审计日志
  const single = await jsonReq(env.baseUrl, '/api/members/M1003?role=customer');
  assert.equal(single.status, 200);
  assert.equal(single.data.role, 'customer');
  assert.equal(single.data.member.id, 'M1003');
  assert.equal(single.data.complianceLogs, undefined);
  assert.ok(Array.isArray(single.data.coupons));
  assert.ok(Array.isArray(single.data.reminders));
  assert.ok(Array.isArray(single.data.pointsLedger));

  // 顾客态禁止访问全店状态与会员名单
  const stateBlocked = await jsonReq(env.baseUrl, '/api/state?role=customer');
  assert.equal(stateBlocked.status, 403);
  assert.equal(stateBlocked.data.code, 'FORBIDDEN_ROLE');

  const listBlocked = await jsonReq(env.baseUrl, '/api/members?role=customer');
  assert.equal(listBlocked.status, 403);
  assert.equal(listBlocked.data.code, 'FORBIDDEN_ROLE');

  // 不带 role=customer 时保持兼容原有店主与测试契约
  const fullState = await jsonReq(env.baseUrl, '/api/state');
  assert.equal(fullState.status, 200);
  assert.ok(fullState.data.members.length >= 30);
});

test('SSE 实时广播与角色隔离：他客事件不串台，本人退订秒级同步店主端', async (t) => {
  const env = await startTestServer();
  t.after(() => env.close());

  if (typeof env.baseUrl !== 'string') {
    t.diagnostic('受限环境无法监听真实端口，跳过流式 SSE 握手验证');
    return;
  }

  const ac = new AbortController();
  t.after(() => ac.abort());

  const [custRes, merchRes] = await Promise.all([
    fetch(`${env.baseUrl}/api/events?role=customer&member=M1003`, { signal: ac.signal }),
    fetch(`${env.baseUrl}/api/events?role=merchant`, { signal: ac.signal })
  ]);
  assert.equal(custRes.status, 200);
  assert.equal(merchRes.status, 200);

  const createSseCollector = (stream) => {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    const waiters = [];
    const pump = (async () => {
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          for (const w of waiters.splice(0)) w();
        }
      } catch {}
    })();
    return {
      async waitFor(predicate, timeoutMs = 2000) {
        const deadline = Date.now() + timeoutMs;
        while (!predicate(buf)) {
          const remain = deadline - Date.now();
          if (remain <= 0) break;
          await new Promise((resolve) => {
            const t = setTimeout(resolve, remain);
            waiters.push(() => {
              clearTimeout(t);
              resolve();
            });
          });
        }
        return buf;
      },
      snapshot() { return buf; },
      async close() {
        await reader.cancel().catch(() => {});
        await pump.catch(() => {});
      }
    };
  };

  const custStream = createSseCollector(custRes.body);
  const merchStream = createSseCollector(merchRes.body);
  try {
    const custHello = await custStream.waitFor((s) => s.includes('event: hello'));
    const merchHello = await merchStream.waitFor((s) => s.includes('event: hello'));
    assert.match(custHello, /"memberId":"M1003"/);
    assert.match(merchHello, /"role":"merchant"/);

    // 1. 另一位会员 M1001 下单：店主端立刻收到，M1003 顾客端绝不收到
    const otherOrder = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: { memberId: 'M1001', subtotal: 26 }
    });
    assert.equal(otherOrder.status, 201);

    const merchSawOther = await merchStream.waitFor((s) => s.includes('M1001'));
    assert.match(merchSawOther, /order_created/);
    await custStream.waitFor((s) => s.includes('M1001'), 220);
    assert.equal(custStream.snapshot().includes('M1001'), false, 'M1003 不得收到 M1001 的任何 SSE 事件');

    // 2. M1003 回复 TD 退订：店主端与 M1003 均立即收到，随后发消息返回 403
    const tdRes = await jsonReq(env.baseUrl, '/api/members/M1003/reply', {
      method: 'POST',
      body: { text: 'TD' }
    });
    assert.equal(tdRes.status, 200);
    assert.equal(tdRes.data.action, 'UNSUBSCRIBED');

    const [custSawTd, merchSawTd] = await Promise.all([
      custStream.waitFor((s) => s.includes('member_replied')),
      merchStream.waitFor((s) => s.includes('member_replied'))
    ]);
    assert.match(custSawTd, /"memberId":"M1003"/);
    assert.match(merchSawTd, /"memberId":"M1003"/);

    const blockedSend = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: { memberId: 'M1003', templateId: 'TPL-01' }
    });
    assert.equal(blockedSend.status, 403);
    assert.equal(blockedSend.data.code, 'MEMBER_UNSUBSCRIBED');
  } finally {
    await custStream.close();
    await merchStream.close();
  }
});

test('前端代码已彻底移除手机端全店会员下拉框且合规自检已移入审计折叠区', async (t) => {
  const env = await startTestServer();
  t.after(() => env.close());

  const html = await (await request(env.baseUrl, '/')).text();
  const appJs = await (await request(env.baseUrl, '/app.js')).text();

  assert.equal(html.includes('phoneMemberSelect'), false, 'HTML 中不得残留 phoneMemberSelect');
  assert.equal(appJs.includes('phoneMemberSelect'), false, 'app.js 中不得残留 phoneMemberSelect');
  assert.ok(html.includes('auditSelfCheckDetails'), '合规自检应折叠放入合规审计 Tab');
  assert.ok(fs.existsSync(new URL('../public/qr.mjs', import.meta.url)));
});
