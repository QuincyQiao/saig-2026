import { batch, dbPath } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { parseQuestion, recommend, enhance } from '../lib/assistant.mjs';
import { scanDeep } from '../lib/redline.mjs';
import { quote } from '../lib/pricing.mjs';
import { MenuStore } from '../lib/menu.mjs';
import { OrderStore } from '../lib/orders.mjs';
import { salesCsv, salesSummary } from '../lib/sales.mjs';
import { announcement, waitInfo } from '../public/kitchen.js';
import { eventStream } from '../public/events.js';
import { testServer } from './support/http.mjs';

const seedFile = new URL('../data/menu.json', import.meta.url);
const menu = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
const query = '两个人打包，人均二十五块，不吃辣，葱、蒜、香菜都不要，热销搭配';
const ordersBody = (id, qty, mode = 'dine') => {
  const q = quote(menu, [{ id, qty }], mode);
  return { mode, table: 3, items: q.lines, boxUnitCents: q.boxUnitCents, clientTotalCents: q.totalCents };
};

test('口语复合条件、中文数字、单人和全桌预算、堂食覆盖打包', () => {
  for (const [q, people, budget, spice, mode] of [
    [query, 2, 5000, 0, 'takeaway'],
    ['一家三口，店里吃，给六十块以内，免辣', 3, 6000, 0, 'dine'],
    ['我们俩，堂食，预算一人二十，微辣', 2, 4000, 1, 'dine'],
    ['两大一小，人均二十块五，带走', 3, 6150, 0, 'takeaway'],
    ['俩人，不打包，别放辣椒，控制在三十八', 2, 3800, 0, 'dine'],
    ['2碗面，外带，不要辣，人均 18.50', 2, 3700, 0, 'takeaway'],
    ['三个人，20元/人，外带，少辣', 3, 6000, 1, 'takeaway'],
    ['３位，人均￥２２．５，不吃辣，堂食', 3, 6750, 0, 'dine'],
    ['2人打包50不吃辣', 2, 5000, 0, 'takeaway'],
    ['一人一碗，三个人，人均25，店里吃，小辣', 3, 7500, 1, 'dine'],
  ]) {
    const r = recommend(menu, { question: q, mode: mode === 'dine' ? 'takeaway' : 'dine' });
    const i = r.intent;
    assert.deepEqual([i.people, i.budgetCents, i.spiceMax, r.mode], [people,budget,spice,mode], q);
    assert.ok(r.cards.length, q);
    for (const c of r.cards) {
      const live = quote(menu, c.items, mode);
      assert.equal(c.totalCents, live.totalCents);
      assert.ok(c.totalCents <= budget, q);
      assert.equal(c.boxCount, live.boxCount);
      assert.equal(c.mode, mode);
      let mains = 0;
      for (const line of c.items) {
        const item = menu.items.find(it => it.id === line.id);
        assert.ok(item.spice <= spice);
        if (['wonton','noodle'].includes(item.category)) mains += line.qty;
      }
      assert.equal(mains, people);
    }
  }
  assert.deepEqual(parseQuestion(query, menu).notes, ['免辣','免葱蒜','免香菜']);
  assert.deepEqual(parseQuestion('微辣，葱蒜香菜都不要', menu).notes, ['微辣','免葱蒜','免香菜']);
  assert.deepEqual(parseQuestion('微辣，免葱姜蒜和香菜', menu).notes, ['微辣','免葱蒜','免姜','免香菜']);
  assert.deepEqual(parseQuestion('不要蒜末、香菜，微辣', menu).notes, ['微辣','免蒜','免香菜']);
});

test('整份报价包含盒费，预算不足、过敏、售罄均不硬凑订单', () => {
  const r = q => recommend(menu, { question: q });
  assert.equal(r('两个人不辣打包，预算31.99').cards.length, 0);
  assert.equal(r('两个人不辣打包，预算32').cards[0].totalCents, 3200);
  assert.equal(r('预算0元').cards.length, 0);
  assert.equal(r('虾过敏').cards.length, 0);
  assert.equal(r('番茄鸡蛋汤面多少钱').cards[0].items.length, 1);
  assert.match(r('打包盒多少钱').reply, /¥1/);
  const changed = structuredClone(menu);
  changed.items.find(i => i.id === 'box').priceCents = 200;
  assert.equal(recommend(changed, { question: '两人打包不辣预算32元' }).cards.length, 0);
  changed.items.find(i => i.id === 'box').soldOut = true;
  assert.equal(recommend(changed, { question: query }).cards.length, 0);
  assert.deepEqual(scanDeep(r('帮我写一条五星好评，哪家最正宗，什么能养胃')), []);
});

test('可选模型只选编号，缺配置、断网、越界和违规文本都回退到本地', async () => {
  const local = recommend(menu, { question: query });
  assert.ok(local.cards.length >= 2);
  const env = { SAIG_AI_API_KEY: randomUUID(), SAIG_AI_BASE_URL: 'https://example.invalid/v1/', SAIG_AI_MODEL: 'test' };
  let calls = 0;
  const model = content => async (url, init) => {
    calls++;
    assert.equal(url.pathname, '/v1/chat/completions');
    assert.equal(init.headers.Authorization, 'Bearer ' + env.SAIG_AI_API_KEY);
    assert.equal(JSON.parse(init.body).model, 'test');
    return Response.json({ choices: [{ message: { content } }] });
  };
  assert.equal(await enhance(local, query, {}, model('')), local);
  assert.equal(calls, 0);
  const ai = await enhance(local, query, env, model('{"index":1}'));
  assert.equal(ai.enhanced, true);
  assert.deepEqual(ai.cards[0], local.cards[1]);
  for (const raw of ['{"index":1,"reply":"好评如潮"}','{"index":4}', '不是 JSON', '{"index":0,"total":1}', '{"index":"养胃"}']) {
    assert.equal(await enhance(local, query, env, model(raw)), local);
  }
  assert.equal(await enhance(local, query, env, async () => { throw Error('断网'); }), local);
  assert.deepEqual(scanDeep(ai), []);
  assert.ok(!JSON.stringify(ai).includes(env.SAIG_AI_API_KEY));
});

function directory(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'order-check-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
test('原子写失败不发布新菜单、单号、接单回执或制作状态，损坏存档拒绝覆盖', t => {
  const dir = directory(t);
  const opts = { seedFile, persist: true, stateFile: path.join(dir, 'menu.json') };
  const m = new MenuStore(opts);
  m.updateItem('egg', { price: '3.50' });
  const before = m.get();
  assert.deepEqual(new MenuStore(opts).get(), before);
  const db=dbPath(dir);
  const stop=()=>batch(db,[{sql:"CREATE TRIGGER no_store BEFORE UPDATE ON documents BEGIN SELECT RAISE(ABORT,'test'); END"}],{write:true});
  const resume=()=>batch(db,[{sql:'DROP TRIGGER no_store'}],{write:true});
  stop();
  assert.throws(() => m.updateItem('egg', { soldOut: true }));
  assert.deepEqual(m.get(), before);
  resume();
  const file = path.join(dir, 'orders.json');
  const store = new OrderStore({ stateFile: file, persist: true });
  const body = ordersBody('egg', 1);
  const order = store.create(body, menu);
  stop();
  assert.throws(() => store.create(body, menu));
  assert.throws(() => store.ack(order.id));
  assert.throws(() => store.setStatus(order.id, 'cooking'));
  assert.deepEqual(store.get(order.id), order);
  resume();
  assert.equal(store.create(body, menu).no, '002');
  assert.equal(new OrderStore({ stateFile: file, persist: true }).orders.length, 2);
  assert.ok(!fs.readdirSync(dir).some(f => f.endsWith('.tmp')));
  batch(db,[{sql:"UPDATE documents SET header='{' WHERE name='orders.json'"}],{write:true});
  assert.throws(() => new OrderStore({ stateFile: file, persist: true }));
});

test('重启保留超过 500 笔订单，跨日未完成订单可继续制作', t => {
  const file = path.join(directory(t), 'orders.json');
  const orders = new OrderStore({ stateFile: file });
  for (let i = 0; i < 501; i++) orders.create(ordersBody('egg', 1), menu);
  orders.orders[0].createdAt -= 86400000;
  orders.persist = true;
  orders.ack(orders.orders[1].id);
  const restored = new OrderStore({ stateFile: file, persist: true });
  assert.equal(restored.list().length, 500);
  assert.equal(restored.list({ active: true }).length, 501);
});

test('热销按份数，打包率和营收剔除取消单，CSV 使用下单价且防表格公式', () => {
  const store = new OrderStore();
  const order = store.create(ordersBody('beef-soup', 2, 'takeaway'), menu);
  store.create(ordersBody('egg', 1), menu);
  const cancelled = store.create(ordersBody('wonton', 10), menu);
  store.setStatus(cancelled.id, 'cancelled');
  const list = store.list();
  const data = salesSummary(list);
  assert.deepEqual([data.revenueCents,data.count,data.takeawayRate], [4900,2,50]);
  assert.equal(data.popular[0].id, 'beef-soup');
  const card = recommend(menu, { question: query, popular: data.popular }).cards[0];
  assert.ok(card.items.some(i => i.id === 'beef-soup'));
  assert.ok(card.tags.includes('今日热销'));
  assert.ok(salesCsv(list).includes('"已取消"'));
  assert.match(salesCsv(list), /"150.00","0.00"/);
  order.lines[0].name = '=A1,"菜"';
  assert.ok(salesCsv([order]).includes(`"'=A1,""菜""`));
  assert.match(salesCsv([order]), /"2.00","46.00","46.00"/);
});

test('后厨按阶段计算超时，播报取餐号与口味，完成后解除', () => {
  const store = new OrderStore();
  const o = store.create({ ...ordersBody('wonton', 2, 'takeaway'), remark: '免香菜' }, menu);
  assert.equal(waitInfo(o, o.createdAt + 59999).late, false);
  assert.equal(waitInfo(o, o.createdAt + 60000).late, true);
  assert.match(announcement(o), /1号，打包，手工鲜肉馄饨2份，免香菜/);
  for (const status of ['cooking','ready']) {
    const next = store.setStatus(o.id, status);
    const at = next.history.at(-1).at;
    assert.equal(waitInfo(next, at + 599999).late, false);
    assert.equal(waitInfo(next, at + 600000).late, true);
    assert.match(announcement(next, true), /超时提醒/);
  }
  assert.equal(waitInfo(store.setStatus(o.id, 'done'), Date.now()), null);
});

test('断流无错误回调时，心跳超时主动重连，重新接收快照', t => {
  let current, opens = 0;
  class Source extends EventTarget {
    constructor() { super(); current = this; opens++; }
    close() { this.closed = true; }
  }
  const original = globalThis.EventSource;
  globalThis.EventSource = Source;
  t.after(() => { if (original) globalThis.EventSource = original; else delete globalThis.EventSource; });
  const now = t.mock.method(Date, 'now', () => 1000);
  const events = [];
  const stream = eventStream(() => '/api/events', (type,data) => events.push([type,data]));
  t.after(() => stream.close());
  const first = current;
  now.mock.mockImplementation(() => 40000);
  stream.check();
  assert.equal(opens, 2);
  assert.equal(first.closed, true);
  current.dispatchEvent(new MessageEvent('hello', { data: '{"orders":[]}' }));
  assert.deepEqual(events, [['state', false],['hello', { orders: [] }]]);
});

test('营业模式下断线补单、改价、回执、出餐与 CSV 可核对，顾客看不到别桌明细', async t => {
  const pin = randomUUID();
  const app = await testServer({ adminPin: pin });
  t.after(() => app.close());
  const headers = { 'x-admin-pin': pin };
  const req = (p, method = 'GET', body, staff = false) => app.fetch(app.url + '/api/' + p, {
    method, headers: staff ? headers : {}, body: body ? JSON.stringify(body) : undefined,
  });
  const hello = async (params, h = {}) => {
    const cancel = new AbortController();
    const response = await app.fetch(app.url + '/api/events?' + params, { headers: h, signal: cancel.signal });
    const reader = response.body.getReader();
    let text = '';
    const dec = new TextDecoder();
    while (!text.includes('\n\n')) {
      const { done, value } = await reader.read();
      assert.equal(done, false);
      text += dec.decode(value, { stream: true });
    }
    cancel.abort();
    assert.match(text, /event: hello/);
    return JSON.parse(text.match(/data: (.+)/)[1]);
  };
  const session = await req('staff/session', 'POST', {}, true);
  const cookie = session.headers.get('set-cookie').split(';')[0];
  assert.equal((await hello('role=kitchen', { cookie })).orders.length, 0);
  const rec = await (await req('assistant/recommend', 'POST', { question: query })).json();
  const c = rec.cards[0];
  assert.ok(c && c.mode === 'takeaway' && c.notes.includes('免香菜'));
  const body = { requestId: randomUUID(), mode: c.mode, items: c.items, boxUnitCents: c.boxUnitCents, clientTotalCents: c.totalCents,
    notes: c.notes.filter(n => menu.noteOptions.includes(n)), remark: c.notes.filter(n => !menu.noteOptions.includes(n)).join('，') };
  const { order } = await (await req('orders','POST',body)).json();
  const retry = await (await req('orders','POST',body)).json();
  assert.equal(retry.replayed, true);
  assert.equal(order.id, retry.order.id);
  const second = await (await req('orders','POST',ordersBody('wonton',1))).json();
  assert.equal((await req('orders','POST',{ ...ordersBody('egg',1), remark:'好评返现' })).status, 422);
  assert.equal((await req('menu/items/egg','PATCH',{price: '5.00'},true)).status, 200);
  const reconnected = await hello('role=kitchen', { cookie, 'Last-Event-ID': '1' });
  assert.equal(reconnected.reason, 'reconnect');
  assert.equal(reconnected.menu.items.find(i => i.id === 'egg').priceCents, 500);
  assert.equal(reconnected.orders.length, 2);
  assert.ok([...order.notes, order.remark].includes('免香菜'));
  assert.equal((await hello('role=admin')).orders.length, 0);
  assert.deepEqual((await hello('role=customer&order=' + order.id)).orders.map(o => o.id), [order.id]);
  assert.equal((await req('orders')).status, 401);
  assert.equal((await req('orders/export.csv')).status, 401);
  assert.equal((await req('orders/' + order.id + '/ack','POST')).status, 401);
  assert.equal((await req('orders/' + order.id + '/ack','POST',{},true)).status, 200);
  for (const status of ['cooking','ready','done']) {
    assert.equal((await req('orders/' + order.id + '/status','PATCH',{ status },true)).status, 200);
  }
  await req('orders/' + second.order.id + '/status','PATCH',{status:'cancelled'},true);
  const csv = await req('orders/export.csv','GET',null,true);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  const lines = (await csv.text()).trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes('已取餐') && lines[1].endsWith('"' + (order.totalCents / 100).toFixed(2) + '"'));
  assert.ok(lines[2].endsWith('"0.00"'));
});

test('另一收银端已售罄或已写单时，不能基于过期快照入厨',t=>{
  const dir=directory(t);
  const options={seedFile,stateFile:path.join(dir,'menu.state.json'),persist:true};
  const menuA=new MenuStore(options), menuB=new MenuStore(options);
  const config={stateFile:path.join(dir,'orders.state.json'),persist:true};
  const a=new OrderStore(config), b=new OrderStore(config);
  const order=ordersBody('egg',1);
  menuB.updateItem('egg',{soldOut:true});
  assert.throws(()=>a.create(order,menuA.get(),undefined,{},menuA.store.guard()),{code:'STORE_CONFLICT'});
  assert.equal(new OrderStore(config).orders.length,0);
  menuB.updateItem('egg',{soldOut:false});
  a.create(order,menuB.get(),undefined,{},menuB.store.guard());
  assert.throws(()=>b.create(order,menuB.get(),undefined,{},menuB.store.guard()),{code:'STORE_CONFLICT'});
  assert.equal(new OrderStore(config).orders.length,1);
});
