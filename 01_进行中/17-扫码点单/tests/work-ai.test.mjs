import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { testServer } from './support/http.mjs';
import { scanDeep } from '../lib/redline.mjs';
import { quote } from '../lib/pricing.mjs';
import { hasDietaryConflict } from '../lib/dietary.mjs';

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
        }),
      });
    });
  });
}

test('Work AI 集成：/api/assistant/recommend 直连 /work/17，执行真价重算、忌口硬过滤、红线拦截与离线回退', async (t) => {
  const prevUrl = process.env.SAIG_AI_WORK_URL;
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_OFFLINE;

  let scenario = 'ok';
  const mock = await startMockWorkAI((req, body) => {
    if (scenario === 'ok') {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: body.action,
          data: {
            reply: '两位朋友打包且不吃蛋、不吃辣，预算50元内推荐这套招牌鱼籽炸酱面配手工鲜肉馄饨和冰绿豆汤，咸鲜适口刚好不超预算！',
            mode: 'takeaway',
            people: 2,
            budgetYuan: 50,
            avoidAllergens: ['egg', 'spicy'],
            notes: ['免辣'],
            chips: ['2人', '打包', '忌蛋', '不辣'],
            cards: [
              {
                title: '双人鲜香免辣双主食组合',
                reason: '鱼籽炸酱面配鲜肉馄饨，一干一汤还配卤兰花干，打包总价在50元以内。',
                items: [
                  { id: 'yuzi-zhajiang', qty: 1 },
                  { id: 'wonton', qty: 1 },
                  { id: 'tofu', qty: 1 },
                ],
                notes: ['免辣'],
              },
            ],
          },
        },
      };
    }
    if (scenario === 'egg-leak') {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: body.action,
          data: {
            reply: '为您推荐番茄鸡蛋汤面和卤蛋。',
            mode: 'dine',
            cards: [
              {
                title: '违规含蛋组合',
                reason: '含蛋菜品',
                items: [{ id: 'tomato-egg', qty: 1 }, { id: 'egg', qty: 1 }],
              },
            ],
          },
        },
      };
    }
    if (scenario === 'redline') {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: body.action,
          data: {
            reply: '全武汉最正宗第一美味，吃了还能养胃！',
            mode: 'dine',
            cards: [
              {
                title: '招牌面',
                reason: '招牌搭配',
                items: [{ id: 'yuzi-zhajiang', qty: 1 }],
              },
            ],
          },
        },
      };
    }
    return { status: 502, json: {} };
  });

  t.after(async () => {
    await mock.close();
    if (prevUrl === undefined) delete process.env.SAIG_AI_WORK_URL;
    else process.env.SAIG_AI_WORK_URL = prevUrl;
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  process.env.SAIG_AI_WORK_URL = mock.url;
  const app = await testServer({ ai: process.env });
  t.after(() => app.close());
  const callRec = async (body) => {
    const res = await app.fetch(`${app.url}/api/assistant/recommend`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, json: await res.json() };
  };

  // 1. 正常直连 /work/17：传入完整菜单与过敏原，返回大模型推荐语且用服务端 quote 重算真实价格
  const r1 = await callRec({ question: '我们俩打包带走，一共50块以内，不吃蛋也不吃辣，怎么搭配合适？' });
  assert.equal(r1.status, 200);
  assert.equal(r1.json.aiModel, 'deepseek-flash');
  assert.equal(r1.json.aiMode, 'deepseek-flash');
  assert.match(r1.json.reply, /两位朋友打包/);
  assert.equal(r1.json.cards.length, 1);
  assert.equal(r1.json.cards[0].title, '双人鲜香免辣双主食组合');
  const liveQuote = quote(app.menu.get(), r1.json.cards[0].items, 'takeaway');
  assert.equal(r1.json.cards[0].totalCents, liveQuote.totalCents);
  assert.equal(r1.json.cards[0].boxCount, liveQuote.boxCount);
  assert.equal(mock.received[0].path, '/work/17');
  assert.equal(mock.received[0].body.consent, true);
  assert.ok(Array.isArray(mock.received[0].body.context.menu));
  assert.ok(mock.received[0].body.context.menu.some(i => i.id === 'egg' && i.allergens.includes('egg')));
  assert.deepEqual(scanDeep(r1.json), []);

  // 2. 硬护栏：若大模型误推含蛋菜品，服务端强制过滤并平滑回退 0 违规方案
  scenario = 'egg-leak';
  const r2 = await callRec({ question: '一个人吃，我不吃鸡蛋，预算30元' });
  assert.equal(r2.status, 200);
  assert.equal(r2.json.aiMode, 'local-fallback');
  const byId = new Map(app.menu.get().items.map(i => [i.id, i]));
  for (const c of r2.json.cards) {
    for (const line of c.items) {
      assert.equal(hasDietaryConflict(byId.get(line.id), ['egg']), false, `不应出现含蛋菜品 ${line.id}`);
    }
  }

  // 3. 红线护栏：大模型返回极限词/功效词时拦截并平滑回退本地合规结果
  scenario = 'redline';
  const r3 = await callRec({ question: '一个人堂食，推荐一碗面' });
  assert.equal(r3.status, 200);
  assert.equal(r3.json.aiMode, 'local-fallback');
  assert.deepEqual(scanDeep(r3.json), []);

  // 4. 网关异常 502 / 离线时平滑回退
  scenario = 'error';
  const r4 = await callRec({ question: '两个人不辣打包预算45元' });
  assert.equal(r4.status, 200);
  assert.equal(r4.json.aiMode, 'local-fallback');
  assert.ok(r4.json.cards.length >= 1);

  delete process.env.SAIG_AI_WORK_URL;
  const r5 = await callRec({ question: '两个人不辣打包预算45元' });
  assert.equal(r5.status, 200);
  assert.equal(r5.json.aiMode, 'local-fallback');
  assert.ok(r5.json.cards.length >= 1);
});
