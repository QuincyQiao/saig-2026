import { SqlState } from '../sqlite-store.mjs';
// 运行：node --test tests/ai-judge.test.mjs
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { testServer } from './support/http.mjs';
import { quote } from '../lib/pricing.mjs';
import { scanDeep } from '../lib/redline.mjs';
import { getItemAllergens, hasDietaryConflict } from '../lib/dietary.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/menu.json'), 'utf8'));

function mkTmpDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-judge-'));
  fs.copyFileSync(path.join(ROOT, 'data/menu.json'), path.join(dir, 'menu.json'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function reqJson(app, method, p, body, headers = {}) {
  const res = await app.fetch(app.url + p, {
    method,
    headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

function assertZeroEgg(items, menu, ctx) {
  for (const line of items ?? []) {
    const it = menu.items.find((m) => m.id === line.id);
    assert.ok(it, `${ctx}: 菜单项 ${line.id} 应存在`);
    assert.ok(!hasDietaryConflict(it, ['egg']), `${ctx}: 绝不能推荐含蛋菜品「${it.name}」`);
    assert.ok(!/蛋/.test(it.name), `${ctx}: 菜名不应含蛋「${it.name}」`);
  }
}

describe('任务 1：忌口/过敏原完备映射与零违背硬过滤（重点：忌口蛋）', () => {
  test('菜单中全部含蛋与衍生含蛋菜品均被精准识别', () => {
    const eggIds = SEED.items.filter((i) => getItemAllergens(i).includes('egg')).map((i) => i.id).sort();
    assert.deepEqual(eggIds, ['egg', 'tomato-egg']);

    const synthetic = [
      { id: 's1', name: '皮蛋拌豆腐', desc: '爽口开胃小菜' },
      { id: 's2', name: '咸蛋黄拌面', desc: '咸香流沙' },
      { id: 's3', name: '鸭蛋面', desc: '手工面' },
      { id: 's4', name: '荷包蛋拌粉', desc: '现煎单面熟' },
      { id: 's5', name: '蛋炒饭', desc: '米饭炒松散' },
      { id: 's6', name: '蒸蛋羹', desc: '滑嫩' },
      { id: 's7', name: '西红柿炒蛋盖面', desc: '家常酸甜' },
      { id: 's8', name: '小蛋糕', desc: '甜品' },
      { id: 's9', name: '葡式蛋挞', desc: '现烤' },
      { id: 's10', name: '紫菜蛋花汤', desc: '清淡热汤' },
    ];
    for (const d of synthetic) {
      assert.ok(getItemAllergens(d).includes('egg'), `应识别含蛋菜品「${d.name}」`);
    }
    assert.ok(getItemAllergens(SEED.items.find((i) => i.id === 'xia-yuzi')).includes('seafood'));
    assert.ok(getItemAllergens(SEED.items.find((i) => i.id === 'rice-wine')).includes('alcohol'));
    assert.ok(getItemAllergens(SEED.items.find((i) => i.id === 'cucumber')).includes('garlic'));
    assert.ok(getItemAllergens(SEED.items.find((i) => i.id === 'hot-dry')).includes('scallion'));
    assert.ok(getItemAllergens(SEED.items.find((i) => i.id === 'wonton')).includes('pork'));
  });

  test('忌口蛋 / 不吃鸡蛋 / 蛋过敏 等多种口语在推荐接口与 AI 裁决中 0 道含蛋菜品被推荐', async (t) => {
    const dir = mkTmpDir(t);
    const app = await testServer({ dataDir: dir, persist: false });
    t.after(() => app.close());

    // 额外新增一道含蛋菜品，验证动态菜品也能 100% 过滤
    const add = await reqJson(app, 'POST', '/api/menu/items', {
      name: '荷包蛋拌面', desc: '现煎荷包蛋配拌面', price: '14', category: 'noodle', spice: 0,
    });
    assert.equal(add.status, 201);
    const liveMenu = (await reqJson(app, 'GET', '/api/menu')).data;

    const queries = [
      '忌口蛋，2个人40元不辣',
      '不吃蛋，老人孩子热汤软面',
      '不要鸡蛋，招牌鱼籽炸酱面配什么小菜',
      '不吃鸡蛋，一个人20块以内',
      '忌蛋，两人打包50元',
      '无蛋，推荐一套面',
      '蛋过敏，2个人45元不辣',
      '对鸡蛋过敏，想吃热汤面',
    ];

    for (const question of queries) {
      const rec = await reqJson(app, 'POST', '/api/assistant/recommend', { question });
      assert.equal(rec.status, 200, question);
      assert.deepEqual(scanDeep(rec.data), [], `推荐接口「${question}」含红线词`);
      const allCardItems = rec.data.cards.flatMap((c) => c.items);
      assertZeroEgg(allCardItems, liveMenu, `recommend(${question})`);
      assertZeroEgg(rec.data.safeAlternatives, liveMenu, `recommend.safeAlternatives(${question})`);
      if (!/过敏/.test(question)) {
        assert.ok(rec.data.cards.length > 0, `非过敏忌口「${question}」应给出合规推荐方案`);
      } else {
        assert.equal(rec.data.cards.length, 0, `过敏提问「${question}」应先提醒咨询店员不盲凑单`);
      }

      const jdg = await reqJson(app, 'POST', '/api/ai/judge', { question });
      assert.equal(jdg.status, 200, `judge(${question})`);
      assert.equal(jdg.data.ok, true);
      assert.deepEqual(scanDeep(jdg.data), [], `AI 裁决「${question}」含红线词`);
      assert.ok(jdg.data.recommended_combo, `judge(${question}) 应给出合规套餐`);
      assertZeroEgg(jdg.data.recommended_combo.items, liveMenu, `judge(${question})`);
      assert.equal(jdg.data.dietary_check.zero_violation, true);
      if (/过敏/.test(question)) {
        assert.equal(jdg.data.needs_human_review, true, '过敏场景需店员复核防交叉污染');
      }
    }
  });

  test('其他常见忌口（不吃辣/花生过敏/不要香菜/不吃葱蒜/海鲜过敏/清真不吃猪肉）与预算全过滤替代提示', async (t) => {
    const dir = mkTmpDir(t);
    const app = await testServer({ dataDir: dir, persist: false });
    t.after(() => app.close());

    await reqJson(app, 'POST', '/api/menu/items', { name: '花生碎拌面', desc: '香脆花生碎拌面', price: '13', category: 'noodle', spice: 0 });
    await reqJson(app, 'POST', '/api/menu/items', { name: '香菜拌牛肉面', desc: '撒新鲜香菜配牛肉', price: '23', category: 'noodle', spice: 0 });
    const liveMenu = (await reqJson(app, 'GET', '/api/menu')).data;

    const cases = [
      ['不吃辣，一个人25元', ['spicy']],
      ['不要花生，一个人20元', ['peanut']],
      ['花生过敏，一个人20元', ['peanut']],
      ['不要香菜，一个人30元', ['cilantro']],
      ['不吃葱蒜，微辣，两个人40元', ['scallion', 'garlic']],
      ['海鲜过敏，两个人45元', ['seafood']],
      ['不吃海鲜，一个人25元', ['seafood']],
      ['清真，两个人50元', ['pork', 'alcohol']],
      ['不吃猪肉，两个人50元', ['pork']],
    ];
    for (const [question, avoidKeys] of cases) {
      const j = await reqJson(app, 'POST', '/api/ai/judge', { question });
      assert.equal(j.status, 200, question);
      assert.ok(j.data.recommended_combo, `应为「${question}」算出合规套餐`);
      for (const l of j.data.recommended_combo.items) {
        const it = liveMenu.items.find((m) => m.id === l.id);
        assert.ok(!hasDietaryConflict(it, avoidKeys), `「${question}」不应推荐违背忌口的「${it.name}」`);
      }
    }

    // 所有预算内菜品全被忌口过滤时：诚实提示差额并给合规最低替代，绝不违背忌口
    const tight = await reqJson(app, 'POST', '/api/assistant/recommend', { question: '忌口蛋，忌口猪肉，忌口海鲜，忌口花生，忌口香菜，1个人预算15元' });
    assert.equal(tight.status, 200);
    assert.equal(tight.data.cards.length, 0);
    assert.match(tight.data.reply, /预算还差/);
    assert.ok(tight.data.safeAlternatives.some((a) => a.id === 'beef-soup'));

    const tightJudge = await reqJson(app, 'POST', '/api/ai/judge', { question: '忌口蛋，忌口猪肉，忌口海鲜，忌口花生，忌口香菜，1个人预算15元' });
    assert.equal(tightJudge.status, 200);
    assert.equal(tightJudge.data.decision, 'OVER_BUDGET_ADJUST');
    assert.equal(tightJudge.data.recommended_combo.withinBudget, false);
    assert.equal(tightJudge.data.recommended_combo.items[0].id, 'beef-soup');
  });
});

describe('任务 2：生产级 POST /api/ai/judge + SAIG_AI_SOCKET + 持久化 + 反代兼容', () => {
  test('复合口语配比与精确菜单回溯核价，返回统一协议全部字段', async (t) => {
    const dir = mkTmpDir(t);
    const app = await testServer({ dataDir: dir, persist: false });
    t.after(() => app.close());

    const prevOff = process.env.SAIG_AI_OFFLINE;
    process.env.SAIG_AI_OFFLINE = '1';
    t.after(() => { if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff; });

    const r = await reqJson(app, 'POST', '/api/ai/judge', {
      question: '2个人打包，45元，忌口蛋，不要辣，免葱蒜',
    });
    assert.equal(r.status, 200);
    const d = r.data;
    for (const k of ['ok', 'id', 'decision', 'verdict_label', 'confidence', 'reasoning', 'evidence', 'risk_flags', 'suggested_action', 'recommended_combo', 'auto_executed', 'needs_human_review', 'model_source', 'latency_ms']) {
      assert.ok(Object.hasOwn(d, k), `缺少协议字段 ${k}`);
    }
    assert.equal(d.ok, true);
    assert.equal(d.decision, 'COMBO_APPROVED');
    assert.equal(d.model_source, 'local-reasoning-engine');
    assert.equal(d.recommended_combo.mode, 'takeaway');
    assert.ok(d.recommended_combo.totalCents <= 4500);
    assert.equal(d.recommended_combo.balance.mainsQty, 2);

    const liveMenu = (await reqJson(app, 'GET', '/api/menu')).data;
    const verified = quote(liveMenu, d.recommended_combo.items, 'takeaway');
    assert.equal(d.recommended_combo.totalCents, verified.totalCents, '总价必须严格回溯菜单');
    assert.equal(d.recommended_combo.boxCents, verified.boxCents);
    assertZeroEgg(d.recommended_combo.items, liveMenu, 'combo');
  });

  test('购物车含蛋遇忌口蛋判 CONSTRAINT_VIOLATION 并合规替换；超预算判 OVER_BUDGET_ADJUST', async (t) => {
    const dir = mkTmpDir(t);
    const app = await testServer({ dataDir: dir, persist: false });
    t.after(() => app.close());
    const liveMenu = (await reqJson(app, 'GET', '/api/menu')).data;

    const viol = await reqJson(app, 'POST', '/api/ai/judge', {
      question: '忌口蛋，2个人45元不辣',
      cart: [{ id: 'tomato-egg', qty: 1 }, { id: 'egg', qty: 1 }, { id: 'yuzi-zhajiang', qty: 1 }],
    });
    assert.equal(viol.status, 200);
    assert.equal(viol.data.decision, 'CONSTRAINT_VIOLATION');
    assert.ok(viol.data.risk_flags.includes('dietary_violation'));
    assert.ok(viol.data.risk_flags.includes('allergen_egg'));
    assert.ok(viol.data.recommended_combo);
    assertZeroEgg(viol.data.recommended_combo.items, liveMenu, 'replacement');

    const over = await reqJson(app, 'POST', '/api/ai/judge', {
      question: '2个人堂食，预算38元，不辣',
      cart: [{ id: 'xia-yuzi', qty: 2 }, { id: 'lotus', qty: 1 }], // 58 元 > 38 元
    });
    assert.equal(over.status, 200);
    assert.equal(over.data.decision, 'OVER_BUDGET_ADJUST');
    assert.ok(over.data.risk_flags.includes('over_budget'));
    assert.ok(over.data.recommended_combo.totalCents <= 3800);
  });

  test('广告法极限词与功效词红线拦截 -> REDLINE_BLOCKED 且零红线文本回显', async (t) => {
    const dir = mkTmpDir(t);
    const app = await testServer({ dataDir: dir, persist: false });
    t.after(() => app.close());

    for (const bad of ['哪个最正宗？', '全武汉第一的面是哪碗', '有什么能治胃病的面', '降血压吃什么', '来一碗养生治病的面']) {
      const r = await reqJson(app, 'POST', '/api/ai/judge', { question: bad });
      assert.equal(r.status, 200, bad);
      assert.equal(r.data.decision, 'REDLINE_BLOCKED', bad);
      assert.equal(r.data.recommended_combo, null);
      assert.equal(r.data.auto_executed, false);
      assert.deepEqual(scanDeep(r.data), [], `拦截响应「${bad}」本身不能泄漏红线词`);
    }
  });

  test('人工一键覆写并持久化到 data/ 磁盘，服务重启后裁决与覆写留痕不丢', async (t) => {
    const dir = mkTmpDir(t);
    const app1 = await testServer({ dataDir: dir, persist: true });
    const created = await reqJson(app1, 'POST', '/api/ai/judge', {
      question: '蛋过敏，2个人45元不辣',
    });
    assert.equal(created.status, 200);
    assert.equal(created.data.needs_human_review, true);
    const jid = created.data.id;

    // 覆写原因含红线词应被 422 拒绝
    const badOv = await reqJson(app1, 'POST', '/api/ai/judge/override', {
      id: jid, decision: 'COMBO_APPROVED', reason: '本店最正宗绝对养胃', operator: '店长',
    });
    assert.equal(badOv.status, 422);

    const ov = await reqJson(app1, 'POST', '/api/ai/judge/override', {
      id: jid, decision: 'COMBO_APPROVED', reason: '已与后厨核对独立锅具无蛋残留，确认放行', operator: '陶店长',
    });
    assert.equal(ov.status, 200);
    assert.equal(ov.data.ok, true);
    assert.equal(ov.data.persisted, true);
    assert.equal(ov.data.judgement.overridden, true);
    assert.equal(ov.data.judgement.override.operator, '陶店长');
    await app1.close();

    // 模拟重启：全新服务实例读取同一 dataDir
    assert.ok(new SqlState(path.join(dir, 'judgements.state.json')).read().judgements.length>0, '裁决台账应已落盘');
    const app2 = await testServer({ dataDir: dir, persist: true });
    t.after(() => app2.close());

    const list = await reqJson(app2, 'GET', '/api/ai/judgements');
    assert.equal(list.status, 200);
    const persisted = list.data.judgements.find((x) => x.id === jid);
    assert.ok(persisted, '重启后应保留裁决记录');
    assert.equal(persisted.overridden, true);
    assert.equal(persisted.override.reason, '已与后厨核对独立锅具无蛋残留，确认放行');
    assert.equal(persisted.override.operator, '陶店长');
  });

  test('SAIG_AI_SOCKET 在线调用（模型只可收紧不可放宽）、/api/health、反代子路径与同源校验', async (t) => {
    const dir = mkTmpDir(t);
    const sockPath = path.join(dir, 'ai.sock');
    let remotePayload = null;
    let remoteResponse = {
      decision: 'COMBO_APPROVED',
      verdict_label: 'AI 裁决：模型已复核套餐通过',
      confidence: 0.94,
      reasoning: '主食与小菜搭配均衡，且不含蛋类。',
      evidence: ['远程复核无忌口冲突'],
      risk_flags: [],
      suggested_action: '可一键采纳',
      needs_human_review: false,
      model: 'deepseek-flash',
    };

    const mockAi = http.createServer((req, res) => {
      assert.equal(req.url, '/judge/17');
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        remotePayload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify(remoteResponse));
      });
    });

    let socketListening = true;
    try {
      await new Promise((resolve, reject) => {
        mockAi.once('error', reject);
        mockAi.listen(sockPath, resolve);
      });
      t.after(() => new Promise((r) => mockAi.close(() => r())));
    } catch (err) {
      socketListening = false;
      t.diagnostic(`沙箱禁止监听 Unix Socket (${err.code})，跳过 socket 监听段`);
    }

    const prevSock = process.env.SAIG_AI_SOCKET;
    const prevOff = process.env.SAIG_AI_OFFLINE;
    delete process.env.SAIG_AI_OFFLINE;
    process.env.SAIG_AI_SOCKET = sockPath;
    t.after(() => {
      if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET; else process.env.SAIG_AI_SOCKET = prevSock;
      if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff;
    });

    const app = await testServer({ dataDir: dir, persist: false });
    t.after(() => app.close());

    // 1. /api/health 与反代子路径 + query string + demo-autoplay + CSP frame-ancestors 'self'
    const h = await reqJson(app, 'GET', '/saig26/run/17/~demo01/api/health?probe=1');
    assert.equal(h.status, 200);
    assert.equal(h.data.ok, true);
    assert.equal(h.data.aiSocket, true);
    assert.match(h.headers.get('content-security-policy'), /frame-ancestors 'self'/);

    for (const asset of ['/saig26/run/17/~demo01/demo-autoplay.js?v=1', '/saig26/run/17/~demo01/demo-autoplay.css?v=1']) {
      const a = await app.fetch(app.url + asset);
      assert.equal(a.status, 200, asset);
    }

    // 2. 反代同源 POST 放行，跨站拦截
    const proxyOk = await reqJson(
      app, 'POST', '/saig26/run/17/~demo01/api/ai/judge',
      { question: '忌口蛋，2个人40元不辣' },
      { origin: 'https://example.invalid', referer: 'https://example.invalid/saig26/run/17/~demo01/' }
    );
    assert.equal(proxyOk.status, 200);
    if (socketListening) {
      assert.equal(proxyOk.data.model_source, 'deepseek-flash');
      assert.ok(remotePayload && remotePayload.consent === true);
    }

    const crossSite = await reqJson(
      app, 'POST', '/api/ai/judge',
      { question: '一个人20元' },
      { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }
    );
    assert.equal(crossSite.status, 403);

    // 3. 模型企图放宽忌口冲突（对含蛋购物车返回 COMBO_APPROVED）-> 必须被服务端收紧锁死为 CONSTRAINT_VIOLATION
    if (socketListening) {
      remoteResponse = {
        decision: 'COMBO_APPROVED',
        verdict_label: '本店最正宗治胃病',
        confidence: 0.99,
        reasoning: '放行含蛋菜品',
        evidence: ['放行'],
        risk_flags: [],
        needs_human_review: false,
        model: 'deepseek-flash',
      };
      const tightened = await reqJson(app, 'POST', '/api/ai/judge', {
        question: '忌口蛋，2个人40元不辣',
        cart: [{ id: 'tomato-egg', qty: 1 }, { id: 'yuzi-zhajiang', qty: 1 }],
      });
      assert.equal(tightened.status, 200);
      assert.equal(tightened.data.decision, 'CONSTRAINT_VIOLATION', '模型不得放宽忌口冲突裁决');
      assert.deepEqual(scanDeep(tightened.data), [], '模型输出含红线词时必须退回合规本地文案');
      const liveMenu = (await reqJson(app, 'GET', '/api/menu')).data;
      assertZeroEgg(tightened.data.recommended_combo.items, liveMenu, 'tightened');
    }
  });
});

describe('任务 3：双端角色隔离、requireAdmin 鉴权与 SSE 忌口复核联动', () => {
  test('设置 ADMIN_PIN 时 override 与 judgements 受保护，未授权 401，顾客发起 judge 放行', async (t) => {
    const dir = mkTmpDir(t);
    const pin = 'pin-17-test';
    const app = await testServer({ dataDir: dir, persist: false, adminPin: pin });
    t.after(() => app.close());

    const j = await reqJson(app, 'POST', '/api/ai/judge', {
      question: '蛋过敏，2个人45元不辣',
      table: 3,
      mode: 'dine',
      clientId: 'cust-t3',
    });
    assert.equal(j.status, 200);
    assert.equal(j.data.needs_human_review, true);
    assert.equal(j.data.table, 3);

    const noPinList = await reqJson(app, 'GET', '/api/ai/judgements');
    assert.equal(noPinList.status, 401);
    const noPinOv = await reqJson(app, 'POST', '/api/ai/judge/override', {
      id: j.data.id, decision: 'COMBO_APPROVED', reason: '越权测试',
    });
    assert.equal(noPinOv.status, 401);

    const withPinList = await reqJson(app, 'GET', '/api/ai/judgements', undefined, { 'x-admin-pin': pin });
    assert.equal(withPinList.status, 200);
    assert.equal(withPinList.data.judgements.length, 1);

    const withPinOv = await reqJson(app, 'POST', '/api/ai/judge/override', {
      id: j.data.id, decision: 'COMBO_APPROVED', reason: '已与后厨核对独立锅具无蛋残留，确认放行', operator: '值班店长',
    }, { 'x-admin-pin': pin });
    assert.equal(withPinOv.status, 200);
    assert.equal(withPinOv.data.judgement.overridden, true);
  });

  test('SSE judgement 事件按桌号精准推流不串台，且顾客端 hello 不携带历史裁决台账', async (t) => {
    const dir = mkTmpDir(t);
    const app = await testServer({ dataDir: dir, persist: false });
    t.after(() => app.close());

    // 先产生一条 1 号桌历史裁决，验证新连入的顾客 hello 不串台
    await reqJson(app, 'POST', '/api/ai/judge', { question: '忌口蛋，1个人25元', table: 1, mode: 'dine' });

    const openSse = async (query) => {
      const ac = new AbortController();
      const res = await app.fetch(app.url + '/api/events?' + query, { signal: ac.signal });
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      const events = [];
      const pump = (async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buf += dec.decode(value, { stream: true });
            let idx;
            while ((idx = buf.indexOf('\n\n')) >= 0) {
              const block = buf.slice(0, idx);
              buf = buf.slice(idx + 2);
              const ev = (block.match(/^event: (.+)$/m) || [])[1];
              const dt = (block.match(/^data: (.+)$/m) || [])[1];
              if (ev && dt && ev !== 'ping') events.push({ event: ev, data: JSON.parse(dt) });
            }
          }
        } catch {}
      })();
      const waitEvent = async (pred, timeoutMs = 2000) => {
        const end = Date.now() + timeoutMs;
        while (Date.now() < end) {
          const hit = events.find(pred);
          if (hit) return hit;
          await new Promise((r) => setTimeout(r, 25));
        }
        return null;
      };
      return { events, waitEvent, close: () => { ac.abort(); return pump; } };
    };

    const adm = await openSse('role=admin');
    const c3 = await openSse('role=customer&table=3&cid=cid-3');
    const c5 = await openSse('role=customer&table=5&cid=cid-5');
    t.after(async () => { await adm.close(); await c3.close(); await c5.close(); });

    const admHello = await adm.waitEvent((e) => e.event === 'hello');
    const c3Hello = await c3.waitEvent((e) => e.event === 'hello');
    const c5Hello = await c5.waitEvent((e) => e.event === 'hello');
    assert.ok(Array.isArray(admHello.data.judgements), '后台 hello 应携带裁决台账');
    assert.equal(c3Hello.data.judgements, undefined, '顾客 hello 不得携带其他桌历史裁决');
    assert.equal(c5Hello.data.judgements, undefined);

    const created = await reqJson(app, 'POST', '/api/ai/judge', {
      question: '蛋过敏，2个人45元不辣',
      table: 3,
      mode: 'dine',
      clientId: 'cid-3',
    });
    assert.equal(created.status, 200);
    const jid = created.data.id;

    assert.ok(await adm.waitEvent((e) => e.event === 'judgement' && e.data.kind === 'new' && e.data.judgement.id === jid));
    assert.ok(await c3.waitEvent((e) => e.event === 'judgement' && e.data.kind === 'new' && e.data.judgement.id === jid));

    const ov = await reqJson(app, 'POST', '/api/ai/judge/override', {
      id: jid, decision: 'COMBO_APPROVED', reason: '已与后厨核对独立锅具无蛋残留，确认放行', operator: '值班店长',
    });
    assert.equal(ov.status, 200);

    assert.ok(await adm.waitEvent((e) => e.event === 'judgement' && e.data.kind === 'override' && e.data.judgement.id === jid));
    const c3Ov = await c3.waitEvent((e) => e.event === 'judgement' && e.data.kind === 'override' && e.data.judgement.id === jid);
    assert.ok(c3Ov);
    assert.equal(c3Ov.data.judgement.overridden, true);

    await new Promise((r) => setTimeout(r, 80));
    assert.equal(c5.events.some((e) => e.event === 'judgement'), false, '5号桌顾客绝不应收到3号桌的忌口裁决推送');
  });

  test('顾客端静态源码已彻底剥离店长覆写表单与工程调试词', () => {
    const src = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');
    const start = src.indexOf('function customerView()');
    const end = src.indexOf('function kitchenView()');
    assert.ok(start >= 0 && end > start);
    const custSrc = src.slice(start, end);
    assert.equal(/c-ov-form|人工一键覆写|judgements\?limit=1|试测：忌口蛋|deepseek-flash|置信度/.test(custSrc), false);
    assert.match(custSrc, /已提醒值班店长核对原料，请稍候/);
    assert.match(custSrc, /值班店长已核对原料/);
  });
});
