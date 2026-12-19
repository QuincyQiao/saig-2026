import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';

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
        received.push({ method: req.method, path: req.url, body });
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
        })
      });
    });
  });
}

test('Work AI 集成：/api/voice/parse 与 /api/prep-advice 直连 /work/18，支持纠偏拆账、动态备料与离线回退', async () => {
  const prevUrl = process.env.SAIG_AI_WORK_URL;
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_OFFLINE;

  let failMode = false;
  const mock = await startMockWorkAI((req, body) => {
    if (failMode) return { status: 502, json: {} };
    if (body.action === 'voice_parse') {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: 'voice_parse',
          data: {
            normalizedTranscript: '午市美团外卖卖了十二碗鱼籽炸酱面实收264元，早上进货十斤五花肉花了165元',
            corrections: [
              { from: '于子杂酱面', to: '鱼籽炸酱面' },
              { from: '午花漏', to: '五花肉' }
            ],
            items: [
              {
                type: 'revenue',
                itemId: 'yuzi_zhajiangmian',
                itemName: '鱼籽炸酱面',
                category: '招牌面点',
                channel: '外卖',
                quantity: 12,
                unit: '碗',
                unitPrice: 22,
                amount: 264,
                pricingSource: 'spoken_amount',
                note: '午市外卖'
              },
              {
                type: 'expense',
                itemId: 'pork_belly',
                itemName: '五花肉/肉臊原料',
                category: '肉禽采购',
                channel: '采购支出',
                quantity: 10,
                unit: '斤',
                unitPrice: 16.5,
                amount: 165,
                pricingSource: 'spoken_amount',
                note: '早市采购'
              }
            ],
            warnings: []
          }
        }
      };
    }
    if (body.action === 'prep_advice') {
      const noodleBase = body.context?.baselineRecommendations?.find((r) => r.ingredientId === 'fresh_noodles');
      const targetNoodle = Math.round((noodleBase?.recommendedQty || 150) * 1.1);
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: 'prep_advice',
          data: {
            headline: '【AI动态备料】明日小雨叠加外卖上扬，建议适度增备鲜碱面与汤面分离盒，同时消耗现有五花肉余量。',
            actionPlan: [
              '早市前提前增订 10% 鲜碱面并分两批配送防粘连',
              '外卖打包区优先补足汤面分离盒与加厚餐袋',
              '冷饮酸梅汤原浆减半熬制，避免低温天剩料损耗'
            ],
            adjustments: [
              {
                ingredientId: 'fresh_noodles',
                recommendedQty: targetNoodle,
                reason: '结合近7日热销走势与明日降雨预期，建议鲜碱面较初算小幅上调约10%以覆盖午市高峰。'
              }
            ]
          }
        }
      };
    }
    return { status: 404, json: {} };
  });

  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-workai-'));
  const { server } = createAppServer({ dataDir: tempDataDir });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    process.env.SAIG_AI_WORK_URL = mock.url;

    const login = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_main', pin: '8818' })
    }).then((r) => r.json());
    assert.equal(login.ok, true);

    // 1. 自由口语错别字/方言谐音记账 -> 直连 /work/18
    const vp = await fetch(`${baseUrl}/api/voice/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` },
      body: JSON.stringify({
        transcript: '哎呀中午没团外卖出了十二碗于子杂酱面收了264块，早上拿货十斤午花漏花了165元'
      })
    }).then((r) => r.json());

    assert.equal(vp.ok, true);
    assert.equal(vp.aiMode, 'deepseek-flash');
    assert.equal(vp.aiModel, 'deepseek-flash');
    assert.equal(vp.aiNormalized, true);
    assert.equal(vp.items.length, 2);
    assert.equal(vp.summary.revenueTotal, 264);
    assert.equal(vp.summary.expenseTotal, 165);
    assert.equal(mock.received[0].path, '/work/18');
    assert.equal(mock.received[0].body.action, 'voice_parse');
    assert.equal(mock.received[0].body.consent, true);

    // 2. 备料建议接口 -> 直连 /work/18 动态生成备料调整方案
    const prep = await fetch(`${baseUrl}/api/prep-advice?weather=rainy`, {
      headers: { Authorization: `Bearer ${login.token}` }
    }).then((r) => r.json());
    assert.equal(prep.ok, true);
    assert.equal(prep.aiMode, 'deepseek-flash');
    assert.match(prep.headline, /【AI动态备料】/);
    assert.ok(Array.isArray(prep.actionPlan) && prep.actionPlan.length >= 3);
    assert.equal(mock.received[1].path, '/work/18');
    assert.equal(mock.received[1].body.action, 'prep_advice');

    // 3. 异常 502 / 离线时平滑回退本地解析和本地备料
    failMode = true;
    const vpFallback = await fetch(`${baseUrl}/api/voice/parse`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${login.token}` },
      body: JSON.stringify({
        transcript: '今天卖了十碗鱼籽炸酱面，进货五花肉花了二百四'
      })
    }).then((r) => r.json());
    assert.equal(vpFallback.ok, true);
    assert.equal(vpFallback.aiMode, 'local-fallback');
    assert.equal(vpFallback.summary.revenueTotal, 220);
    assert.equal(vpFallback.summary.expenseTotal, 240);

    delete process.env.SAIG_AI_WORK_URL;
    const prepOffline = await fetch(`${baseUrl}/api/prep-advice?weather=sunny_warm`, {
      headers: { Authorization: `Bearer ${login.token}` }
    }).then((r) => r.json());
    assert.equal(prepOffline.ok, true);
    assert.equal(prepOffline.aiMode, 'local-fallback');
    assert.ok(prepOffline.recommendations.length >= 7);
  } finally {
    await new Promise((r) => {
      server.close(r);
      server.closeAllConnections?.();
    });
    await mock.close();
    fs.rmSync(tempDataDir, { recursive: true, force: true });
    if (prevUrl === undefined) delete process.env.SAIG_AI_WORK_URL;
    else process.env.SAIG_AI_WORK_URL = prevUrl;
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('P0-4 回归：#18 /judge 规则上下文不含会触发网关 422 的敏感字眼', () => {
  const judgeSrc = fs.readFileSync(new URL('../src/judge.mjs', import.meta.url), 'utf8');
  const rulesBlock = judgeSrc.match(/rules:\s*\[[\s\S]*?\]/)?.[0] || '';
  assert.ok(rulesBlock.length > 0, '应存在 judge rules 配置');
  assert.doesNotMatch(rulesBlock, /证件号|微信号|身份证号|身份证/);
  assert.match(rulesBlock, /实名证件/);
});
