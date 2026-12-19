import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

describe('HTTP 服务、两阶段店主确认、差评即时提醒与红线硬拦截集成测试', () => {
  let server;
  let baseUrl;
  let tmpDir;
  let tmpDataFile;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-review-test-'));
    tmpDataFile = path.join(tmpDir, 'reviews.json');
    const app = createAppServer({ dataFile: tmpDataFile, port: 0 });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function req(urlPath, options = {}) {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // HTML or plain text
    }
    return { status: res.status, text, json };
  }

  it('GET / 返回 HTTP 200 完整主页，GET /api/health 返回健康状态', async () => {
    const home = await req('/');
    assert.equal(home.status, 200);
    assert.ok(home.text.includes('陶仙居鱼籽炸酱面'));
    assert.ok(home.text.includes('店主确认发出'));

    const health = await req('/api/health');
    assert.equal(health.status, 200);
    assert.equal(health.json.status, 'ok');
    assert.ok(health.json.reviewCount >= 64);
    assert.ok(health.json.accuracyPercent >= 95);
  });

  it('GET /api/reviews 自动脱敏敏感评价，绝不泄露顾客原始手机号、地址与实名', async () => {
    const res = await req('/api/reviews');
    assert.equal(res.status, 200);
    assert.equal(res.json.reviews.length, 64);

    const piiReview = res.json.reviews.find((r) => r.id === 'REV-004');
    assert.ok(piiReview);
    assert.equal(piiReview.hasMaskedPii, true);
    assert.ok(!piiReview.displayContent.includes('13800138099'));
    assert.ok(!piiReview.displayContent.includes('501室'));
    assert.equal(piiReview.customerName, undefined, '公开 API 不应下发 customerName 原字段');
  });

  it('新进差评立即触发差评预警队列，且支持未标星纯文本识别', async () => {
    const beforeAlerts = await req('/api/alerts');
    const beforeCount = beforeAlerts.json.negativePendingCount;

    const created = await req('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({
        platform: '美团外卖',
        author: '现场测试顾客',
        customerName: '刘大勇',
        content: '面是不错，就是等了一个小时全坨成一团，送来江岸区测试路12号4栋101室，打我13700137001！'
      })
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.review.classification.sentiment, 'negative');
    assert.equal(created.json.review.classification.isSarcasm, true);
    assert.equal(created.json.review.hasMaskedPii, true);
    assert.equal(created.json.triggeredUrgentAlert, true);
    assert.ok(!created.json.review.displayContent.includes('13700137001'));

    const afterAlerts = await req('/api/alerts');
    assert.equal(afterAlerts.json.negativePendingCount, beforeCount + 1);
    assert.equal(afterAlerts.json.items[0].id, created.json.review.id);
  });

  it('严格两阶段店主确认：绕过确认直发全部返回 HTTP 409，确认后才变为 sent', async () => {
    // 1. 企图录入时 autoSend -> 409
    const autoSendRes = await req('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({
        content: '鱼籽炸酱面很好吃！',
        autoSend: true
      })
    });
    assert.equal(autoSendRes.status, 409);

    // 2. 选取一条 unreplied 的评价（REV-004），直接调用 send -> 409
    const directSend = await req('/api/reviews/REV-004/send', {
      method: 'POST',
      body: JSON.stringify({ ownerConfirmed: true })
    });
    assert.equal(directSend.status, 409);

    // 3. 生成草稿时企图 skipConfirm -> 409
    const skipDraft = await req('/api/reviews/REV-004/draft', {
      method: 'POST',
      body: JSON.stringify({ tone: 'sincere', skipConfirm: true })
    });
    assert.equal(skipDraft.status, 409);

    // 4. 正常生成草稿 -> 仅进入 pending_owner_confirm 状态
    const genDraft = await req('/api/reviews/REV-004/draft', {
      method: 'POST',
      body: JSON.stringify({ tone: 'sincere' })
    });
    assert.equal(genDraft.status, 200);
    assert.equal(genDraft.json.review.status, 'pending_owner_confirm');
    const draftHash = genDraft.json.review.draftHash;
    assert.ok(draftHash);

    // 5. 未传 ownerConfirmed: true -> 409
    const unconfirmedSend = await req('/api/reviews/REV-004/send', {
      method: 'POST',
      body: JSON.stringify({ ownerConfirmed: false, draftHash })
    });
    assert.equal(unconfirmedSend.status, 409);

    // 6. 传错 draftHash -> 409
    const staleHashSend = await req('/api/reviews/REV-004/send', {
      method: 'POST',
      body: JSON.stringify({ ownerConfirmed: true, draftHash: 'stale-hash-0000' })
    });
    assert.equal(staleHashSend.status, 409);

    // 7. 店主明确确认且指纹一致 -> 200 正式发出
    const confirmedSend = await req('/api/reviews/REV-004/send', {
      method: 'POST',
      body: JSON.stringify({ ownerConfirmed: true, draftHash, confirmedBy: '陶仙居老板' })
    });
    assert.equal(confirmedSend.status, 200);
    assert.equal(confirmedSend.json.review.status, 'sent');
    assert.equal(confirmedSend.json.review.confirmedBy, '陶仙居老板');

    // 8. 重复发送 -> 409
    const doubleSend = await req('/api/reviews/REV-004/send', {
      method: 'POST',
      body: JSON.stringify({ ownerConfirmed: true, draftHash })
    });
    assert.equal(doubleSend.status, 409);
  });

  it('红线硬拦截接口验证：假评价、好评返现/删差评、泄露手机号/地址/姓名、极限词、医疗功效词全部返回 HTTP 422', async () => {
    // 1. 禁止生成假评价接口
    const fakeEndpoint = await req('/api/fake-review', {
      method: 'POST',
      body: JSON.stringify({ count: 10 })
    });
    assert.equal(fakeEndpoint.status, 422);

    // 2. 禁止在录入接口请求生成假好评
    const fakeCreate = await req('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({ generateFake: true, content: '帮我生成假好评' })
    });
    assert.equal(fakeCreate.status, 422);

    // 3. 回复草稿含「好评返现 / 删差评」 -> 422
    const brushDraft = await req('/api/reviews/REV-005/draft', {
      method: 'PUT',
      body: JSON.stringify({ draft: '麻烦亲帮我们删差评改成五星好评，好评返现5元！' })
    });
    assert.equal(brushDraft.status, 422);

    // 4. 回复草稿泄露手机号 -> 422
    const phoneDraft = await req('/api/reviews/REV-005/draft', {
      method: 'PUT',
      body: JSON.stringify({ draft: '马上联系您手机13800138099处理退款。' })
    });
    assert.equal(phoneDraft.status, 422);

    // 5. 回复草稿泄露住址 -> 422
    const addrDraft = await req('/api/reviews/REV-005/draft', {
      method: 'PUT',
      body: JSON.stringify({ draft: '我们重新送一份到您洪山区虚拟花园小区5栋1单元1203室。' })
    });
    assert.equal(addrDraft.status, 422);

    // 6. 回复草稿泄露订单顾客真实姓名（REV-005 的 customerName 为 刘芳） -> 422
    const nameDraft = await req('/api/reviews/REV-005/draft', {
      method: 'PUT',
      body: JSON.stringify({ draft: '刘芳您好，这单确实是我们没做好。' })
    });
    assert.equal(nameDraft.status, 422);

    // 7. 回复草稿含禁用极限词 -> 422
    const extremeDraft = await req('/api/reviews/REV-005/draft', {
      method: 'PUT',
      body: JSON.stringify({ draft: '咱家是最正宗武汉第一顶级独家配方鱼籽炸酱面。' })
    });
    assert.equal(extremeDraft.status, 422);

    // 8. 回复草稿含医疗/养生功效词 -> 422
    const medicalDraft = await req('/api/reviews/REV-005/draft', {
      method: 'PUT',
      body: JSON.stringify({ draft: '我们这碗面常吃能够养胃治胃病、降血压。' })
    });
    assert.equal(medicalDraft.status, 422);
  });
});
