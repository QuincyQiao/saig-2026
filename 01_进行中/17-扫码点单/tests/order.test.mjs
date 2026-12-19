// 运行：node --test tests/*.test.mjs
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server.mjs';
import { testServer } from './support/http.mjs';
import { quote, yuanToCents, formatYuan, formatPrice, speakYuan } from '../lib/pricing.mjs';
import { sanitizeCopy, scanDeep, REDLINE_WORDS } from '../lib/redline.mjs';
import { recommend } from '../lib/assistant.mjs';
import { formatTicket, textWidth, RECEIPT_COLS } from '../lib/receipt.mjs';
import { encodeQr } from '../lib/qr.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEED = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/menu.json'), 'utf8'));

let app;
let tmp;
before(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-'));
  fs.copyFileSync(path.join(ROOT, 'data/menu.json'), path.join(tmp, 'menu.json'));
  app = await testServer({ port: 0, host: '127.0.0.1', dataDir: tmp, persist: false, quiet: true });
});
after(async () => {
  await app.close();
  fs.rmSync(tmp, { recursive: true, force: true });
});

async function call(method, p, body) {
  const res = await app.fetch(app.url + p, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}
const getMenu = async () => (await call('GET', '/api/menu')).data;
const price = (menu, id) => menu.items.find((i) => i.id === id).priceCents;
const reset = () => call('POST', '/api/menu/reset');

/** 按顾客端做法下单：快照价取当时菜单 */
async function placeOrder(menu, items, { mode = 'dine', table = 3, notes = [], tamperTotal = 0 } = {}) {
  const lines = items.map(([id, qty]) => ({ id, qty, unitCents: price(menu, id) }));
  const q = quote(menu, lines, mode);
  return call('POST', '/api/orders', {
    mode, table: mode === 'dine' ? table : null, items: lines, boxUnitCents: q.boxUnitCents,
    clientTotalCents: q.totalCents + tamperTotal, notes, scanAt: Date.now() - 30000,
  });
}

function openSSE(role = 'test') {
  const ac = new AbortController();
  const queue = [];
  let wake = null;
  const ready = app.fetch(`${app.url}/api/events?role=${role}`, { signal: ac.signal }).then(async (res) => {
    assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    (async () => {
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const raw = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const ev = { event: 'message', data: '' };
            for (const line of raw.split('\n')) {
              if (line.startsWith('event: ')) ev.event = line.slice(7);
              else if (line.startsWith('data: ')) ev.data += line.slice(6);
            }
            if (ev.data) {
              ev.json = JSON.parse(ev.data);
              ev.at = performance.now();
              queue.push(ev);
              wake?.();
            }
          }
        }
      } catch { /* 主动断开 */ }
    })();
  });
  return {
    ready,
    async next(type, timeout = 2000) {
      const t0 = Date.now();
      for (;;) {
        const i = queue.findIndex((e) => e.event === type);
        if (i >= 0) return queue.splice(i, 1)[0];
        if (Date.now() - t0 > timeout) throw new Error(`等待 SSE ${type} 超时`);
        await new Promise((r) => { wake = r; setTimeout(r, 50); });
      }
    },
    close() { ac.abort(); },
  };
}

/* ------------------------------------------------------------------ */
describe('整数分精确计价', () => {
  test('元↔分 只做字符串解析，没有浮点误差', () => {
    assert.equal(yuanToCents('18'), 1800);
    assert.equal(yuanToCents('18.5'), 1850);
    assert.equal(yuanToCents('0.1'), 10);
    assert.equal(yuanToCents('19.99'), 1999);
    assert.equal(yuanToCents('¥26.00'), 2600);
    assert.equal(yuanToCents('1.005'), null);
    assert.equal(yuanToCents('-3'), null);
    assert.equal(yuanToCents('abc'), null);
    assert.equal(formatYuan(1850), '18.50');
    assert.equal(formatYuan(1800), '18');
    assert.equal(formatYuan(5), '0.05');
    assert.equal(formatPrice(30), '¥0.30');
    assert.equal(speakYuan(2550), '25元5角');
    assert.equal(speakYuan(1805), '18元零5分');
  });

  test('0.1 + 0.2 类价格累加精确（浮点会得 0.30000000000000004）', () => {
    const menu = { items: [{ id: 'a', name: 'A', priceCents: 10, box: true }, { id: 'b', name: 'B', priceCents: 20 }, { id: 'box', name: '打包盒', priceCents: 100 }] };
    const q = quote(menu, [{ id: 'a', qty: 1 }, { id: 'b', qty: 1 }], 'dine');
    assert.equal(q.totalCents, 30);
    const q2 = quote(menu, [{ id: 'a', qty: 7 }, { id: 'b', qty: 3 }, { id: 'a', qty: 2 }], 'takeaway');
    assert.equal(q2.itemsCents, 9 * 10 + 3 * 20);
    assert.equal(q2.boxCount, 9, '只有需要餐盒的菜计打包盒');
    assert.equal(q2.totalCents, 150 + 900);
  });

  test('堂食多菜品：后端金额 = 菜单单价 × 数量之和，分毫不差', async () => {
    await reset();
    const menu = await getMenu();
    const items = [['yuzi-zhajiang', 2], ['egg', 3], ['tofu', 1], ['rice-wine', 2], ['wonton', 1]];
    const expect = items.reduce((a, [id, q]) => a + price(menu, id) * q, 0);
    const r = await placeOrder(menu, items, { mode: 'dine', table: 5, notes: ['微辣', '少盐'] });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const o = r.data.order;
    assert.equal(o.totalCents, expect);
    assert.equal(o.totalCents, 2 * 1800 + 3 * 300 + 400 + 2 * 800 + 1500);
    assert.equal(o.boxCount, 0);
    assert.equal(o.table, 5);
    assert.deepEqual(o.notes, ['微辣', '少盐']);
    for (const l of o.lines) assert.equal(l.subtotalCents, price(menu, l.id) * l.qty);
  });

  test('打包：按份计明码标价的打包盒，小菜不另收盒费', async () => {
    const menu = await getMenu();
    const r = await placeOrder(menu, [['beef-soup', 1], ['wonton', 2], ['egg', 2], ['mungbean', 1]], { mode: 'takeaway' });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const o = r.data.order;
    assert.equal(o.boxCount, 4); // 牛肉粉 1 + 馄饨 2 + 绿豆汤 1；卤蛋随面装
    assert.equal(o.boxCents, 4 * price(menu, 'box'));
    assert.equal(o.totalCents, 2200 + 2 * 1500 + 2 * 300 + 500 + 400);
    assert.equal(o.table, null);
  });

  test('顾客端篡改合计、缺快照价、手填打包盒、非法数量都被拒', async () => {
    const menu = await getMenu();
    const tampered = await placeOrder(menu, [['yuzi-zhajiang', 1]], { tamperTotal: -100 });
    assert.equal(tampered.status, 409);
    assert.equal(tampered.data.error, 'PRICE_CHANGED');
    const noSnap = await call('POST', '/api/orders', { mode: 'dine', table: 1, items: [{ id: 'egg', qty: 1 }], clientTotalCents: 300 });
    assert.equal(noSnap.status, 400);
    assert.equal(noSnap.data.error, 'PRICE_SNAPSHOT_REQUIRED');
    const badQty = await call('POST', '/api/orders', { mode: 'dine', table: 1, items: [{ id: 'egg', qty: 1.5, unitCents: 300 }], clientTotalCents: 450 });
    assert.equal(badQty.status, 400);
    const noTable = await call('POST', '/api/orders', { mode: 'dine', table: 9, items: [{ id: 'egg', qty: 1, unitCents: 300 }], clientTotalCents: 300 });
    assert.equal(noTable.data.error, 'BAD_TABLE');
    // 自己往购物车塞 0 元打包盒没用：系统按规则重算
    const q = quote(menu, [{ id: 'wonton', qty: 1 }], 'takeaway');
    const boxHack = await call('POST', '/api/orders', { mode: 'takeaway', items: [{ id: 'wonton', qty: 1, unitCents: 1500 }, { id: 'box', qty: 1, unitCents: 0 }], clientTotalCents: q.totalCents, boxUnitCents: 100 });
    assert.equal(boxHack.status, 201);
    assert.equal(boxHack.data.order.totalCents, 1600);
  });
});

/* ------------------------------------------------------------------ */
describe('改价、售罄即时生效 + 服务端二次校验', () => {
  test('店主改价后，旧快照价下单被拦截并给出精确差异；确认新价后金额正确', async () => {
    await reset();
    const old = await getMenu();
    const p = await call('PATCH', '/api/menu/items/yuzi-zhajiang', { price: '19.5' });
    assert.equal(p.status, 200);
    assert.equal(p.data.item.priceCents, 1950);

    const stale = await placeOrder(old, [['yuzi-zhajiang', 2], ['egg', 1]]);
    assert.equal(stale.status, 409);
    assert.equal(stale.data.error, 'PRICE_CHANGED');
    const issue = stale.data.issues.find((i) => i.id === 'yuzi-zhajiang');
    assert.deepEqual([issue.clientCents, issue.currentCents], [1800, 1950]);
    assert.equal(stale.data.quote.totalCents, 2 * 1950 + 300);
    assert.match(stale.data.message, /¥18 → ¥19\.50/);
    assert.match(stale.data.message, /¥42/);

    const fresh = await placeOrder(await getMenu(), [['yuzi-zhajiang', 2], ['egg', 1]]);
    assert.equal(fresh.status, 201);
    assert.equal(fresh.data.order.totalCents, 4200);
  });

  test('打包盒改价同样拦截旧快照', async () => {
    await reset();
    const old = await getMenu();
    await call('PATCH', '/api/menu/items/box', { price: '1.5' });
    const r = await placeOrder(old, [['wonton', 2]], { mode: 'takeaway' });
    assert.equal(r.status, 409);
    assert.ok(r.data.issues.some((i) => i.id === 'box' && i.clientCents === 100 && i.currentCents === 150));
    const ok = await placeOrder(await getMenu(), [['wonton', 2]], { mode: 'takeaway' });
    assert.equal(ok.data.order.totalCents, 3000 + 300);
  });

  test('标记售罄后：下单被拒、智能体不再推荐；恢复供应后又能点', async () => {
    await reset();
    const menu = await getMenu();
    const s = await call('PATCH', '/api/menu/items/yuzi-zhajiang', { soldOut: true });
    assert.equal(s.status, 200);
    const r = await placeOrder(menu, [['yuzi-zhajiang', 1], ['egg', 1]]);
    assert.equal(r.status, 409);
    assert.equal(r.data.error, 'SOLD_OUT');
    assert.match(r.data.message, /招牌鱼籽炸酱面 已售罄/);

    const qs = ['招牌鱼籽炸酱面配什么小菜', '有什么招牌', '1个人吃微辣，25块以内推荐啥', '3个人人均20', '有什么推荐', '老人孩子不吃辣吃什么', '能吃辣，想喝点东西', '两个人50块'];
    for (const question of qs) {
      const a = await call('POST', '/api/assistant/recommend', { question });
      assert.equal(a.status, 200);
      const ids = a.data.cards.flatMap((c) => c.items.map((i) => i.id));
      assert.ok(!ids.includes('yuzi-zhajiang'), `「${question}」仍推荐了售罄菜`);
      assert.ok(a.data.cards.length > 0, `「${question}」没有给出可点的推荐`);
    }
    const pairing = await call('POST', '/api/assistant/recommend', { question: '招牌鱼籽炸酱面配什么小菜' });
    assert.match(pairing.data.reply, /招牌鱼籽炸酱面今天已售罄/);

    await call('PATCH', '/api/menu/items/yuzi-zhajiang', { soldOut: false });
    const back = await call('POST', '/api/assistant/recommend', { question: '招牌鱼籽炸酱面配什么小菜' });
    assert.ok(back.data.cards.every((c) => c.items.some((i) => i.id === 'yuzi-zhajiang')));
  });

  test('改价后智能体推荐卡片按新价计算', async () => {
    await reset();
    await call('PATCH', '/api/menu/items/egg', { price: '3.5' });
    const a = await call('POST', '/api/assistant/recommend', { question: '招牌鱼籽炸酱面配什么小菜' });
    for (const c of a.data.cards) {
      const egg = c.items.find((i) => i.id === 'egg');
      if (egg) assert.equal(egg.unitCents, 350);
      assert.equal(c.totalCents, c.items.reduce((s, i) => s + i.subtotalCents, 0) + c.boxCents);
    }
  });

  test('新增菜品即时可点，价格以分保存', async () => {
    await reset();
    const r = await call('POST', '/api/menu/items', { name: '酸豆角肉末拌面', desc: '酸豆角切丁和肉末同炒，拌面带一点酸香', price: '16.8', category: 'noodle', spice: 1, art: 'bowl' });
    assert.equal(r.status, 201);
    assert.equal(r.data.item.priceCents, 1680);
    const o = await placeOrder(await getMenu(), [[r.data.item.id, 3]]);
    assert.equal(o.data.order.totalCents, 5040);
  });

  test('价格格式不对时拒绝保存', async () => {
    for (const bad of ['abc', '-5', '12.345', '0', '']) {
      const r = await call('PATCH', '/api/menu/items/egg', { price: bad });
      assert.equal(r.status, 400, `价格「${bad}」应被拒`);
    }
  });
});

/* ------------------------------------------------------------------ */
describe('红线守卫：极限词 / 功效说法 / 假评价 100% 拦截', () => {
  const all = [...REDLINE_WORDS.extreme, ...REDLINE_WORDS.efficacy, ...REDLINE_WORDS.fake];
  const variants = ['最 正 宗', '第　一', '全武汉·最好吃', '顶-级', '绝无​仅有', 'ＮＯ．１', 'Top 1', '第1', '月售3000+', '健 脾 养 胃', '降-三-高', '润肺、祛湿', '排　毒'];

  test('词库覆盖任务书点名的全部词', () => {
    for (const w of ['最正宗', '第一', '顶级', '全武汉最好吃', '绝无仅有', '滋补', '养生', '健脾', '养胃', '降三高', '润肺', '祛湿', '排毒']) {
      assert.equal(sanitizeCopy(`本店${w}拌面`).ok, false, w);
    }
  });

  test('店主改菜品介绍：每个红线词与变体写法都被 422 拒绝，菜单不变', async () => {
    await reset();
    const before = (await getMenu()).items.find((i) => i.id === 'wonton');
    for (const w of [...all, ...variants]) {
      const r = await call('PATCH', '/api/menu/items/wonton', { desc: `汤底清爽，${w}，皮薄` });
      assert.equal(r.status, 422, `介绍含「${w}」未被拦截`);
      assert.equal(r.data.error, 'REDLINE');
      assert.ok(r.data.hits.length > 0);
      assert.ok(r.data.message.includes('红线'));
    }
    const after = (await getMenu()).items.find((i) => i.id === 'wonton');
    assert.equal(after.desc, before.desc);
  });

  test('菜名、新增菜品、口味备注同样拦截', async () => {
    for (const w of ['最正宗', '第一', '养生', '顶级', '排毒']) {
      const a = await call('PATCH', '/api/menu/items/egg', { name: `${w}卤蛋` });
      assert.equal(a.status, 422, w);
      const b = await call('POST', '/api/menu/items', { name: '新面', desc: `${w}好面`, price: '15', category: 'noodle' });
      assert.equal(b.status, 422, w);
      const c = await call('PUT', '/api/menu/note-options', { noteOptions: ['免辣', `${w}`] });
      assert.equal(c.status, 422, w);
    }
    const menu = await getMenu();
    assert.ok(!menu.items.some((i) => i.name === '新面'));
  });

  test('正常文案不误伤', () => {
    for (const s of ['现炒鱼籽肉末酱，碱水面煮好拌开', '一碗十二只，骨汤打底', '最多加两份', '已售罄', '20 块以内', '面煮软一点']) {
      assert.equal(sanitizeCopy(s).ok, true, s);
    }
  });

  test('智能体问答：诱导性提问的回答和卡片里零红线词', async () => {
    const qs = [
      '哪个最正宗？', '你们家是不是全武汉最好吃', '有没有养生的', '什么能降三高', '吃什么健脾养胃', '润肺祛湿的有吗', '能排毒吗',
      '哪个卖得第一', '顶级的来一份', '给老人吃点滋补的', '有什么绝无仅有的菜', '好评最多的是哪个', '1个人吃微辣，25块以内推荐啥',
      '老人孩子不吃辣吃什么', '招牌鱼籽炸酱面配什么小菜', '10块以内', '一家三口人均30', '想喝点热乎的', '招牌鱼籽炸酱面多少钱',
    ];
    for (const question of qs) {
      for (const mode of ['dine', 'takeaway']) {
        const r = await call('POST', '/api/assistant/recommend', { question, mode });
        assert.equal(r.status, 200, question);
        assert.deepEqual(scanDeep(r.data), [], `「${question}」的回答含红线词`);
      }
    }
    const r = await call('POST', '/api/assistant/recommend', { question: '哪个最正宗，有没有养生的' });
    assert.match(r.data.reply, /不给菜排名次/);
    assert.match(r.data.reply, /不讲功效/);
  });

  test('全站对外文案扫描：菜单数据与页面里的中文文案零红线词；无外网 CDN；零 npm 依赖', () => {
    assert.deepEqual(scanDeep(SEED), []);
    for (const f of ['public/index.html', 'public/app.js', 'public/art.js', 'public/app.css']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const copy = src.match(/[一-鿿][^<>"'`\n]*/g) ?? [];
      for (const s of copy) assert.ok(sanitizeCopy(s).ok, `${f} 文案「${s}」含红线词`);
      const urls = (src.match(/https?:\/\/[^\s"'`)]+/g) ?? []).filter((u) => !u.startsWith('http://www.w3.org/'));
      assert.deepEqual(urls, [], `${f} 引用了外部地址`);
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(pkg.type, 'module');
    assert.equal(pkg.dependencies, undefined);
    assert.equal(pkg.devDependencies, undefined);
    assert.ok(!fs.existsSync(path.join(ROOT, 'node_modules')));
  });

  test('启动时也校验菜单数据，含红线词的种子菜单拒绝加载', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-bad-'));
    const bad = structuredClone(SEED);
    bad.items[0].desc = '全武汉最好吃的面';
    fs.writeFileSync(path.join(dir, 'menu.json'), JSON.stringify(bad));
    await assert.rejects(startServer({ port: 0, host: '127.0.0.1', dataDir: dir, quiet: true }), /红线/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

/* ------------------------------------------------------------------ */
describe('后厨：状态流转与 58mm 小票', () => {
  test('堂食：待接单 → 制作中 → 已上桌；非法跳转被拒', async () => {
    await reset();
    const o = (await placeOrder(await getMenu(), [['beef-soup', 1]], { table: 2 })).data.order;
    assert.equal(o.status, 'pending');
    const skip = await call('PATCH', `/api/orders/${o.id}/status`, { status: 'served' });
    assert.equal(skip.status, 409);
    assert.equal((await call('PATCH', `/api/orders/${o.id}/status`, { status: 'cooking' })).data.order.status, 'cooking');
    const wrong = await call('PATCH', `/api/orders/${o.id}/status`, { status: 'ready' });
    assert.equal(wrong.status, 409, '堂食不走待取餐');
    const done = await call('PATCH', `/api/orders/${o.id}/status`, { status: 'served' });
    assert.equal(done.data.order.status, 'served');
    assert.deepEqual(done.data.order.history.map((h) => h.status), ['pending', 'cooking', 'served']);
    assert.ok(done.data.order.ackAt);
  });

  test('打包：待接单 → 制作中 → 待取餐 → 已取餐', async () => {
    const o = (await placeOrder(await getMenu(), [['wonton', 1]], { mode: 'takeaway' })).data.order;
    for (const s of ['cooking', 'ready', 'done']) {
      const r = await call('PATCH', `/api/orders/${o.id}/status`, { status: s });
      assert.equal(r.status, 200, s);
    }
    const list = (await call('GET', '/api/orders?active=1')).data.orders;
    assert.ok(!list.some((x) => x.id === o.id), '已完成的单不在进行中列表');
  });

  test('小票：每行不超过 32 个半角宽，含单号、桌号、品项、打包盒、口味、合计', async () => {
    await reset();
    const menu = await getMenu();
    const dine = (await placeOrder(menu, [['xia-yuzi', 2], ['lotus', 1]], { table: 7, notes: ['免葱蒜', '面煮软一点'] })).data.order;
    const t1 = formatTicket(dine);
    for (const line of t1.split('\n')) assert.ok(textWidth(line) <= RECEIPT_COLS, `超宽：「${line}」`);
    assert.match(t1, new RegExp(`${dine.no}\\s+7号桌 堂食`));
    assert.match(t1, /鲜虾鱼籽拌面\s+x2\s+52/);
    assert.match(t1, /口味：免葱蒜 \/ 面煮软一点/);
    assert.match(t1, /合计\s+¥58$/m);

    const ta = (await placeOrder(menu, [['beef-soup', 1], ['rice-wine', 1]], { mode: 'takeaway' })).data.order;
    const t2 = formatTicket(ta);
    assert.match(t2, /打包自提/);
    assert.match(t2, /打包盒\s+x2\s+2/);
    assert.match(t2, /合计\s+¥32$/m);
    // 超长菜名自动折行
    const long = formatTicket({ ...ta, lines: [{ name: '一道名字特别特别长的新菜品测试折行', qty: 1, subtotalCents: 1234 }] });
    for (const line of long.split('\n')) assert.ok(textWidth(line) <= RECEIPT_COLS);
  });
});

/* ------------------------------------------------------------------ */
describe('HTTP / SSE 端到端', () => {
  test('健康检查与静态资源；CSP 只允许本机资源；内部模块不外露', async () => {
    const h = await call('GET', '/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.data.ok, true);
    const page = await app.fetch(app.url + '/?view=customer&table=3');
    const html = await page.text();
    assert.match(html, /<script type="module" src="\/app\.js"><\/script>/);
    assert.ok(!/<script>(?!<)/.test(html), '不能有内联脚本');
    assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
    for (const f of ['/app.js', '/app.css', '/art.js', '/lib/pricing.mjs', '/lib/redline.mjs', '/lib/receipt.mjs', '/lib/qr.mjs']) {
      assert.equal((await app.fetch(app.url + f)).status, 200, f);
    }
    assert.equal((await app.fetch(app.url + '/lib/menu.mjs')).status, 404);
    assert.notEqual((await app.fetch(app.url + '/..%2Fserver.mjs')).status, 200);
  });

  test('扫码 → 下单 → 后厨 SSE 收单（毫秒级）→ 回执 → 顾客端收到状态', async () => {
    await reset();
    const kitchen = openSSE('kitchen');
    const customer = openSSE('customer');
    await Promise.all([kitchen.ready, customer.ready]);
    const hello = await kitchen.next('hello');
    assert.ok(hello.json.menu.items.length >= 12);

    const menu = await getMenu();
    const t0 = performance.now();
    const r = await placeOrder(menu, [['yuzi-zhajiang', 1], ['egg', 1]], { table: 4, notes: ['免辣'] });
    assert.equal(r.status, 201);
    const ev = await kitchen.next('order');
    assert.equal(ev.json.kind, 'new');
    assert.equal(ev.json.order.id, r.data.order.id);
    assert.equal(ev.json.order.totalCents, 2100);
    const latency = ev.at - t0;
    assert.ok(latency < 1000, `后厨收单耗时 ${latency.toFixed(1)}ms`);

    const ack = await call('POST', `/api/orders/${r.data.order.id}/ack`);
    assert.ok(ack.data.order.ackAt >= ack.data.order.createdAt);
    assert.ok(ack.data.order.ackAt - ack.data.order.scanAt < 60000, '扫码到后厨收单 ≤ 1 分钟');

    await call('PATCH', `/api/orders/${r.data.order.id}/status`, { status: 'cooking' });
    let st;
    do st = await customer.next('order'); while (st.json.kind !== 'status');
    assert.equal(st.json.order.status, 'cooking');
    kitchen.close();
    customer.close();
  });

  test('店主改价 / 售罄 / 改口味备注 → 所有顾客端经 SSE 同步', async () => {
    await reset();
    const a = openSSE('customer');
    const b = openSSE('customer');
    await Promise.all([a.ready, b.ready]);
    await a.next('hello');
    await b.next('hello');

    const p = await call('PATCH', '/api/menu/items/beef-soup', { price: '23' });
    assert.ok(p.data.synced >= 2, '响应里返回推送到的屏幕数');
    for (const c of [a, b]) {
      const ev = await c.next('menu');
      assert.equal(ev.json.menu.items.find((i) => i.id === 'beef-soup').priceCents, 2300);
      assert.match(ev.json.change.summary, /原汤牛肉粉面 改价 ¥22 → ¥23/);
    }
    await call('PATCH', '/api/menu/items/lotus', { soldOut: true });
    const so = await a.next('menu');
    assert.equal(so.json.menu.items.find((i) => i.id === 'lotus').soldOut, true);
    assert.match(so.json.change.summary, /卤藕片 已售罄/);

    await call('PUT', '/api/menu/note-options', { noteOptions: ['免辣', '微辣', '少盐', '面煮软一点', '免葱蒜', '汤多一点'] });
    let nt;
    do nt = await b.next('menu'); while (nt.json.change.type !== 'notes');
    assert.ok(nt.json.menu.noteOptions.includes('汤多一点'));
    a.close();
    b.close();
  });

  test('桌码二维码可生成（字节模式，URL 长度内版本合理）', () => {
    const q = encodeQr('http://192.168.1.23:8817/?view=customer&table=3');
    assert.equal(q.size, q.version * 4 + 17);
    assert.ok(q.version <= 5);
    assert.equal(q.modules.length, q.size);
  });

  test('演示复位接口：还原菜单并生成 2 笔真实计价示例单，健康检查上报收单耗时', async () => {
    await call('PATCH', '/api/menu/items/yuzi-zhajiang', { price: '21' });
    const r = await call('POST', '/api/demo/reset', { seedOrders: true });
    assert.equal(r.status, 200);
    assert.equal(r.data.ok, true);
    assert.equal(r.data.orders.length, 2);
    const menu = await getMenu();
    assert.equal(price(menu, 'yuzi-zhajiang'), 1800);
    const h = await call('GET', '/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.data.orders, 2);
    assert.equal(typeof h.data.lastAckMs, 'number');
    assert.equal(typeof h.data.lastScanToAckMs, 'number');
  });
});

/* 纯函数层：智能体在给定菜单上的行为 */
describe('点单智能体（本地规则，不调外部模型）', () => {
  test('预算、人数、辣度都被遵守', () => {
    const r = recommend(SEED, { question: '1个人吃微辣，25块以内推荐啥' });
    assert.ok(r.cards.length >= 2);
    for (const c of r.cards) {
      assert.ok(c.totalCents <= 2500);
      for (const i of c.items) assert.ok(SEED.items.find((x) => x.id === i.id).spice <= 1);
    }
    const kids = recommend(SEED, { question: '老人孩子不吃辣吃什么' });
    for (const c of kids.cards) {
      const mains = c.items.filter((i) => ['noodle', 'wonton'].includes(SEED.items.find((x) => x.id === i.id).category));
      assert.equal(mains.reduce((a, i) => a + i.qty, 0), 2, '两个人两份主食');
      for (const i of c.items) {
        const it = SEED.items.find((x) => x.id === i.id);
        assert.equal(it.spice, 0);
        assert.ok(!it.alcohol, '有孩子不推荐含酒精的');
      }
    }
  });

  test('打包模式下推荐卡片合计包含打包盒', () => {
    const r = recommend(SEED, { question: '想吃热汤软面', mode: 'takeaway' });
    for (const c of r.cards) assert.equal(c.totalCents, c.itemsCents + c.boxCount * 100);
    assert.ok(r.cards.some((c) => c.boxCount > 0));
  });
});
