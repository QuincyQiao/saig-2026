import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

function openSseReader(url) {
  const controller = new AbortController();
  const events = [];
  let buffer = '';
  const ready = fetch(url, { signal: controller.signal }).then(async (res) => {
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            if (!frame.trim()) continue;
            let eventName = 'message';
            let dataStr = '';
            for (const line of frame.split('\n')) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
            }
            let data = dataStr;
            try { data = JSON.parse(dataStr); } catch {}
            events.push({ event: eventName, data });
          }
        }
      } catch {
        // 连接关闭时忽略 AbortError
      }
    })();
  });
  return {
    events,
    ready,
    close: () => controller.abort()
  };
}

async function waitForEvent(events, name, predicate = () => true, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = events.find((e) => e.event === name && predicate(e.data));
    if (found) return found;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Timed out waiting for SSE event ${name}`);
}

describe('双端联演、局域网扫码与顾客角色严格隔离测试', () => {
  let server;
  let baseUrl;
  let tmpDir;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-dual-test-'));
    const app = createAppServer({ dataFile: path.join(tmpDir, 'reviews.json'), port: 0 });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('GET /api/lan 返回端口与局域网 URL 列表', async () => {
    const res = await fetch(`${baseUrl}/api/lan`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(Number.isInteger(data.port) && data.port > 0);
    assert.ok(Array.isArray(data.urls));
  });

  it('顾客角色查询接口严格剥离未确认草稿与隐私内部字段，仅发出后返回 sentReply', async () => {
    const listRes = await fetch(`${baseUrl}/api/reviews?role=customer&limit=20`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.role, 'customer');
    assert.ok(listData.reviews.length > 0);

    for (const r of listData.reviews) {
      assert.equal(r.draft, undefined, '顾客列表严禁下发 draft 草稿');
      assert.equal(r.draftHash, undefined, '顾客列表严禁下发 draftHash');
      assert.equal(r.customerName, undefined, '顾客列表严禁下发 customerName');
      assert.equal(r.hasCustomerNameProtected, undefined);
      assert.equal(r.maskedPiiTypes, undefined);
      if (r.status !== 'sent') {
        assert.equal(r.status, 'waiting');
        assert.equal(r.sentReply, '');
      } else {
        assert.ok(r.sentReply.length > 0);
      }
    }

    // REV-001 初始为 pending_owner_confirm，有内部 draft，但顾客视图绝不可见
    const pendingRes = await fetch(`${baseUrl}/api/reviews/REV-001?role=customer`);
    assert.equal(pendingRes.status, 200);
    const pending = await pendingRes.json();
    assert.equal(pending.review.status, 'waiting');
    assert.equal(pending.review.draft, undefined);
    assert.equal(pending.review.sentReply, '');
  });

  it('SSE /api/events 角色隔离：顾客端不接收草稿事件，仅在店主确认发出后秒级收到回复', async () => {
    const custSse = openSseReader(`${baseUrl}/api/events?role=customer`);
    const merchSse = openSseReader(`${baseUrl}/api/events?role=merchant`);
    try {
      await Promise.all([custSse.ready, merchSse.ready]);
      await waitForEvent(custSse.events, 'hello');
      await waitForEvent(merchSse.events, 'hello');

      // 1. 顾客提交一条新差评
      const createRes = await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: '美团外卖',
          rating: 1,
          author: '汉口食客',
          dishesOrdered: ['招牌鱼籽炸酱面'],
          content: '等了一个小时送到面坨成一团，打电话13800138111也没人接！'
        })
      });
      assert.equal(createRes.status, 201);
      const { review: created } = await createRes.json();

      const merchCreated = await waitForEvent(merchSse.events, 'review_created', (d) => d.review?.id === created.id);
      assert.equal(merchCreated.data.review.isUrgentAlert, true);

      const custCreated = await waitForEvent(custSse.events, 'review_created', (d) => d.review?.id === created.id);
      assert.equal(custCreated.data.review.status, 'waiting');
      assert.equal(custCreated.data.review.draft, undefined);
      assert.ok(!custCreated.data.review.displayContent.includes('13800138111'));

      // 2. 商家生成草稿：仅商家端收到 review_drafted，顾客端严禁收到
      const draftRes = await fetch(`${baseUrl}/api/reviews/${encodeURIComponent(created.id)}/draft`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tone: 'sincere' })
      });
      assert.equal(draftRes.status, 200);
      const drafted = await draftRes.json();

      await waitForEvent(merchSse.events, 'review_drafted', (d) => d.review?.id === created.id);
      await new Promise((r) => setTimeout(r, 120));
      assert.equal(custSse.events.some((e) => e.event === 'review_drafted'), false, '顾客端 SSE 绝不能收到草稿事件');

      // 3. 店主确认发出：顾客端秒级收到 review_sent 与公开回复内容
      const sendRes = await fetch(`${baseUrl}/api/reviews/${encodeURIComponent(created.id)}/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerConfirmed: true,
          draftHash: drafted.review.draftHash,
          confirmedBy: '陶仙居店主'
        })
      });
      assert.equal(sendRes.status, 200);

      const custSent = await waitForEvent(custSse.events, 'review_sent', (d) => d.review?.id === created.id);
      assert.equal(custSent.data.review.status, 'sent');
      assert.ok(custSent.data.review.sentReply.length > 0);
      assert.equal(custSent.data.review.draft, undefined);
    } finally {
      custSse.close();
      merchSse.close();
    }
  });
});
