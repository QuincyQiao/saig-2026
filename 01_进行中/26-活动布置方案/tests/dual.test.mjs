import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createAppServer } from '../server.mjs';
import { ProposalStore } from '../lib/proposals.mjs';
import { qrSvg } from '../lib/qr.mjs';
import * as D from '../src/design.js';

export function openSse(url) {
  const controller = new AbortController();
  const events = [];
  let buf = '';
  const ready = fetch(url, { signal: controller.signal }).then(async (res) => {
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') || '', /text\/event-stream/);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    (async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const frames = buf.split('\n\n');
          buf = frames.pop() || '';
          for (const frame of frames) {
            if (!frame.trim() || frame.startsWith(':')) continue;
            let event = 'message', data = '';
            for (const line of frame.split('\n')) {
              if (line.startsWith('event:')) event = line.slice(6).trim();
              else if (line.startsWith('data:')) data += line.slice(5).trim();
            }
            try { data = JSON.parse(data); } catch {}
            events.push({ event, data });
          }
        }
      } catch {}
    })();
  });
  return { events, ready, close: () => controller.abort() };
}
async function waitFor(events, name, pred = () => true, ms = 2500) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const hit = events.find((e) => e.event === name && pred(e.data));
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('等待 SSE 超时：' + name);
}

describe('甲方手机端：路由、脱敏、水印与 SSE 双向同步', () => {
  let server, base, tmp;
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fn26-dual-'));
    server = createAppServer({ dataDir: tmp, env: { ...process.env, SAIG_AI_OFFLINE: '1' } }).server;
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => { await new Promise((r) => server.close(r)); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('工作台与客户端路由（含反代前缀），客户端无后台操作、带水印', async () => {
    const desk = await (await fetch(base + '/')).text();
    assert.ok(desk.includes('蜂鸟活动') && desk.includes('报价核对') && desk.includes('./app/main.js'));
    for (const u of ['/client.html', '/?client.html', '/?role=client', '/saig26/run/26/~demo/client.html']) {
      const r = await fetch(base + u);
      assert.equal(r.status, 200, u);
      const html = await r.text();
      assert.ok(html.includes('提交修改意见') && html.includes('确认这版方案') && html.includes('效果图示意 · AI 生成合成'), u);
      assert.ok(!/单价|quote-audit|prepress|checkins|一键调整/.test(html), '客户端不出现后台操作');
    }
    const health = await (await fetch(base + '/saig26/run/26/~room/api/health')).json();
    assert.equal(health.ok, true);
    assert.equal(health.aiSocket, false);
  });

  it('二维码与局域网信息可用', async () => {
    const lan = await (await fetch(base + '/api/lan-info')).json();
    assert.ok(lan.clientUrl.includes('/client.html'));
    const js = await (await fetch(base + '/qr.js')).text();
    const ctx = { window: {}, TextEncoder };
    vm.runInNewContext(js, ctx);
    assert.ok(ctx.window.SAIG_QR_SVG(lan.clientUrl, { border: 2 }).startsWith('<svg'));
    assert.ok(qrSvg(lan.clientUrl).startsWith('<svg'));
  });

  it('发给客户：实时效果图落盘，客户视图剥离单价与内部字段', async () => {
    const s = D.generate(D.fresh(0));
    const b = D.bill(s);
    const img = 'data:image/jpeg;base64,' + Buffer.from('fake-live-render').toString('base64');
    const res = await post('/api/proposals', {
      title: s.title, venue: s.venue, kind: s.kind, w: s.w, d: s.d, people: s.people, budget: s.budget,
      totalCents: b.totalCents, taxRate: s.taxRate, categories: D.categoriesOf(b), renderImage: img, mapImage: img,
      variantName: '方案 A', lighting: '暖光氛围', themeName: '松绿',
      internal: { prices: b.rows.map((r) => ({ code: r.material, unitCents: r.unitCents })), powerKw: 3 }
    });
    const out = await res.json();
    assert.equal(out.id, 'P26-002');
    const view = (await (await fetch(`${base}/saig26/run/26/api/proposals/${out.id}/client`)).json()).proposal;
    assert.equal(view.internal, undefined);
    assert.equal(view.prices, undefined);
    assert.equal(view.watermark, '效果图示意 · AI 生成合成');
    assert.equal(view.renderImage, img, '客户看到的是实时渲染图');
    assert.ok(!JSON.stringify(view).includes('unitCents'));
    assert.equal(new ProposalStore(tmp).getClientView(out.id).totalCents, b.totalCents);
  });

  it('双向同步：客户留言秒推工作台 → 设计师实时改图不升版本 → 发新版 → 客户确认', async () => {
    const pid = 'P26-001';
    const sse = openSse(`${base}/api/proposals/${pid}/events`);
    try {
      await sse.ready;
      await waitFor(sse.events, 'connected');
      const fb = await (await post(`/api/proposals/${pid}/feedback`, { action: 'request_change', tags: ['加拍照打卡墙'], comment: '整体暖一点' })).json();
      assert.equal(fb.status, 'change_requested');
      const ev = await waitFor(sse.events, 'client_feedback');
      assert.equal(ev.data.feedback.mergedText, '加拍照打卡墙，整体暖一点');
      const live = await (await post('/api/proposals', { id: pid, live: true, title: '江城造物节', totalCents: 1600000, renderImage: 'data:image/jpeg;base64,AAAA' })).json();
      assert.equal(live.version, 1, '实时同步不升版本');
      await waitFor(sse.events, 'proposal_updated', (d) => d.live === true);
      const v2 = await (await post('/api/proposals', { id: pid, title: '江城造物节', totalCents: 1600000, adoptedComment: ev.data.feedback.mergedText })).json();
      assert.equal(v2.version, 2);
      const ok = await (await post(`/api/proposals/${pid}/feedback`, { action: 'approve' })).json();
      assert.equal(ok.status, 'approved');
      await waitFor(sse.events, 'client_approved', (d) => d.version === 2);
    } finally { sse.close(); }
  });

  it('AI 核对建议、一句话改方案、保留留痕全部落盘', async () => {
    const s = D.generate(D.fresh(2));
    D.addItem(s, 'ledscreen'); D.addItem(s, 'arch'); D.addItem(s, 'arch');
    const v = await (await post('/api/ai/think', { input: { scene: s } })).json();
    assert.equal(v.ok, true);
    assert.equal(v.decision, 'OVER_BUDGET');
    assert.match(v.verdict_label, /超出预算/);
    assert.ok(v.fix.actions.length && typeof v.confidence === 'number' && v.model_source === 'local-reasoning-engine');
    const legacy = await (await post('/api/ai/think', { input: { kind: '发布会', w: 18, d: 12, people: 100, budget: 15000, totalYuan: 20677, aisleWidth: 2 } })).json();
    assert.equal(legacy.decision, 'OVER_BUDGET');
    const m = await (await post('/api/ai/modify', { text: '加拍照打卡墙和暖色氛围灯', state: { lighting: 'daylight' } })).json();
    assert.equal(m.lighting, 'warm');
    assert.ok(m.actions.some((a) => a.type === 'arch') && m.summary.includes('打卡墙'));
    const m2 = await (await post('/api/ai/modify', { text: '再加一套更省钱的方案' })).json();
    assert.equal(m2.createVariant, true);
    const m3 = await (await post('/api/ai/modify', { text: '嗯……' })).json();
    assert.equal(m3.beautify, true, '听不懂也不拒单');
    assert.equal((await post('/api/ai/override', { decision: 'KEEP_AS_IS', reason: '客户坚持保留' })).status, 200);
    const audit = (await (await fetch(base + '/api/ai/audit')).json()).records;
    for (const t of ['ai_think', 'ai_modify', 'human_override']) assert.ok(audit.some((r) => r.type === t), t);
  });
});
