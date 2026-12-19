import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { withServer } from './http.mjs';

function startMockWorkAI(handler) {
  return new Promise((resolve) => {
    const received = [];
    const srv = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let body = {};
        try { body = JSON.parse(raw); } catch {}
        received.push({ method: req.method, path: req.url, body, rawBytes: Buffer.byteLength(raw) });
        const out = handler(req, body);
        res.writeHead(out.status || 200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(out.json ?? {}));
      });
    });
    srv.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${srv.address().port}`,
        received,
        close: () => new Promise((r) => {
          srv.close(r);
          srv.closeAllConnections?.();
        }),
      });
    });
  });
}

test('Work AI 集成：/api/chat 前置隐私 422 硬拦截不外发、直连 /work/32 中英双语自由答复+工单摘要、离线回退', async (t) => {
  let failMode = false;
  const mock = await startMockWorkAI((req, body) => {
    if (failMode) return { status: 502, json: {} };
    const msg = String(body.input?.message || '');
    if (msg.includes('空调') || msg.includes('late check-out') || msg.includes('延时退房')) {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: 'concierge_chat',
          data: {
            answer: '已为您记下 308 房空调制冷偏弱以及希望延时退房到下午 3 点的需求。标准退房时间为 12:00，超过 14:00 的延时安排与设备检修需要前台与工程同事为您人工确认，请点击下方一键转前台工单，我们将尽快为您处理。',
            replyLang: 'zh',
            matchedIds: ['stay_late_checkout', 'service_urgent_maintenance'],
            needHandoff: true,
            handoffCategory: 'maintenance',
            handoffPrompt: '一键转前台安排工程检修与延时退房确认',
            handoffSummary: '308房住客反馈空调不凉，并申请延时退房至15:00，需工程检修并请前台核定房态。',
          },
        },
      };
    }
    if (body.input?.lang === 'en') {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: 'concierge_chat',
          data: {
            answer: 'Welcome! Breakfast is served daily from 07:00 to 10:00 in our first-floor dining room, where you can enjoy local hot dry noodles alongside Western staples. After breakfast, Jiqing Street and the historic Hankou alleys are just a pleasant stroll away.',
            replyLang: 'en',
            matchedIds: ['stay_breakfast', 'nearby_citywalk_route'],
            needHandoff: false,
            handoffCategory: null,
            handoffPrompt: null,
            handoffSummary: null,
          },
        },
      };
    }
    return {
      status: 200,
      json: {
        ok: true,
        model: 'deepseek-flash',
        action: 'concierge_chat',
        data: {
          answer: '您好！巴公邸一楼餐厅每天 07:00–10:00 供应中西自助早餐，退房时间为 12:00 前，早到或离店后都可在前台免费寄存行李，逛周边老街非常方便。\n\nHello! Breakfast runs 07:00–10:00 on 1F, check-out is by 12:00, and complimentary luggage storage is available at the front desk.',
          replyLang: 'bilingual',
          matchedIds: ['stay_breakfast', 'stay_luggage'],
          needHandoff: false,
          handoffCategory: null,
          handoffPrompt: null,
          handoffSummary: null,
        },
      },
    };
  });
  t.after(() => mock.close());

  await withServer(async (url, get) => {
    const postChat = async (payload, expectedStatus = 200) => {
      const res = await get(url + '/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, expectedStatus);
      return res.json();
    };

    // 1. 严守前置隐私红线：身份证/护照/手机号/传证意图直接 422 拦截，绝不发给 /work/32
    for (const badMsg of [
      '我的身份证号是420102199001011234',
      '帮我登记护照 E12345678',
      '我的手机号是13812345678，请发我房间密码',
      'Can I upload a photo of my passport for check-in?',
    ]) {
      const blocked = await postChat({ message: badMsg }, 422);
      assert.equal(blocked.blocked, true);
      assert.equal(blocked.code, 'PRIVACY_ID_BLOCKED');
    }
    assert.equal(mock.received.length, 0, '任何隐私拦截请求绝对不能发往 /work/32');

    // 2. 英文自由提问 -> 直连 /work/32，带 Top-6 知识库上下文，且载荷不触发 web_ai.py sensitive 拦截
    const rEn = await postChat({ message: 'Hi, how should I plan my morning with breakfast and a short walk nearby?' });
    assert.equal(rEn.ok, true);
    assert.equal(rEn.lang, 'en');
    assert.equal(rEn.model_source, 'deepseek-flash');
    assert.equal(rEn.needHandoff, false);
    assert.match(rEn.answer, /07:00 to 10:00/);
    assert.ok(rEn.sources.length >= 1);
    assert.equal(mock.received[0].path, '/work/32');
    assert.equal(mock.received[0].body.consent, true);
    assert.equal(mock.received[0].body.context.kbEntries.length, 6);
    const payloadStr = JSON.stringify({
      action: mock.received[0].body.action,
      input: mock.received[0].body.input,
      context: mock.received[0].body.context,
    });
    const privRe = /([0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|passport|id\s*card/i;
    assert.doesNotMatch(payloadStr, privRe, '发往 /work/32 的上下文必须无网关敏感模式');

    // 3. 报修 + 延时退房特批复合口语 -> 自动识别 needHandoff=true 并生成脱敏工单摘要
    const rHandoff = await postChat({ message: '308房空调不太制冷，另外今天能帮忙申请延时退房到下午3点吗？' });
    assert.equal(rHandoff.ok, true);
    assert.equal(rHandoff.model_source, 'deepseek-flash');
    assert.equal(rHandoff.needHandoff, true);
    assert.equal(rHandoff.handoffRecommended, true);
    assert.equal(rHandoff.handoffCategory, 'maintenance');
    assert.match(rHandoff.handoffSummary, /308房.*空调.*15:00/);

    // 4. 中英混杂提问 -> 双语自然回复
    const rBi = await postChat({ message: '请问明天 breakfast 和 luggage storage 怎么安排比较方便？' });
    assert.equal(rBi.ok, true);
    assert.equal(rBi.replyLang, 'bilingual');
    assert.match(rBi.answer, /07:00/);
    assert.match(rBi.answer, /luggage storage/i);

    // 5. 网关异常 502 时平滑回退本地知识库
    failMode = true;
    const rFallback = await postChat({ message: '早餐几点？' });
    assert.equal(rFallback.ok, true);
    assert.equal(rFallback.model_source, 'local-kb-engine');
    assert.equal(rFallback.aiMode, 'local-fallback');
    assert.match(rFallback.answer, /07:00.*10:00/);
  }, { env: { SAIG_AI_WORK_URL: mock.url } });

  // 6. 纯离线模式（无 SAIG_AI_WORK_URL / SAIG_AI_SOCKET）平滑回退本地知识库
  await withServer(async (url, get) => {
    const res = await get(url + '/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'What time is check-in?' }),
    });
    assert.equal(res.status, 200);
    const json = await res.json();
    assert.equal(json.ok, true);
    assert.equal(json.aiMode, 'local-fallback');
    assert.match(json.answer, /14:00/);
  }, { env: {} });
});
