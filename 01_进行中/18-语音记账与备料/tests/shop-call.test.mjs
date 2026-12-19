import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate as settle} from 'node:timers/promises';
import {parseVoiceUtterance, verifyVoiceCommit} from '../src/voice-parser.mjs';

const source = readFileSync(new URL('../public/agent-simple.js', import.meta.url), 'utf8');
const sale = '卖了38碗鱼籽炸酱面';

// 只在内存运行真实 mount 回调，模拟控件和请求，不启动服务或读写账本。
async function setup() {
  const ids = new Map(), requests = [], checks = [];
  const s = {token: 'test', accountId: 'a', requests, checks};
  function element() {
    const children = new Map(), events = {};
    return {
      isConnected:true, value:'', closest(){return this},
      after(child){if(child.className==='saig-result-card')s.card=child},
      dataset: {}, classList: {toggle() {}}, setAttribute() {}, append() {}, scrollIntoView() {},
      addEventListener(name, fn) { events[name] = fn; },
      click() { return events.click?.(); },
      querySelector(key) {
        if (!children.has(key)) children.set(key, element());
        return children.get(key);
      },
      appendChild(child) { if (child.className === 'saig-result-card') s.card = child; },
      remove() { if (s.card === this) s.card = null; }
    };
  }
  const document = {body: element(), createElement: element, querySelector: () => null,
    getElementById(id) {
      if (!ids.has(id)) ids.set(id, element());
      return ids.get(id);
    }};
  const location = new URL('https://shop.invalid/');
  const window = {location, sessionStorage: {getItem: () => s.token}, addEventListener() {},
    dispatchEvent(e) { checks.push(e); },
    ShopTalk: {active: () => s.live, close() { s.live = false; },
      mount(name, opts) { s.say = opts.onCallText; s.field = opts.field; s.send = opts.send; }}};
  async function fetch(url, options) {
    const body = JSON.parse(options.body || '{}');
    requests.push({url, body});
    const reply = data => ({ok: true, status: 200, json: async () => data});
    if (url.endsWith('/accounts')) return reply({accounts: []});
    if (url.endsWith('/me')) return reply({account: {accountId: s.accountId}});
    if (url.endsWith('/parse')) {
      await s.delay;
      return reply(parseVoiceUtterance(body.transcript, body));
    }
    if (url.endsWith('/judge')) {
      await s.delay;
      return reply({ok: true, account_scope: s.accountId, decision: s.decision || 'ANOMALY_ALERT'});
    }
    return reply({accountId: s.accountId, summary: {revenue: 80, expense: 10, netProfit: 70}, headline: '鲜面条建议备20份。'});
  }
  runInNewContext(source, {window, document, location, fetch, URL, URLSearchParams, CustomEvent, crypto,
    setInterval() {}, MutationObserver: class { observe() {} }});
  await settle();
  s.pro = document.getElementById('voiceInput');
  s.date = document.getElementById('voiceDateInput');
  s.lock = () => document.getElementById('saigLockVaultBtn').click();
  s.confirm = () => s.card.querySelector('[data-call-confirm]').click();
  return s;
}

test('改口重算、穿插查询、追加采购，只有点击才送核对，原表单不变', async () => {
  const s = await setup(), {signal} = new AbortController();
  s.field.value = '手填内容';
  assert.match(await s.say(sale, signal), /38碗/);
  assert.match(await s.say('改成36碗', signal), /36碗.*792元/);
  assert.match(await s.say('今天的日报', signal), /结余70元.*未计入/);
  assert.match(await s.say('明天下雨怎么备料', signal), /20份/);
  assert.match(await s.say('进五花肉花了240块', signal), /2笔.*36碗.*支出240元/);
  assert.doesNotMatch(s.card.innerHTML, /38碗|1斤/);
  assert.match(await s.say('确认入账', signal), /点击/);
  assert.equal(s.checks.length, 0);
  assert.ok(s.requests.every(r => !/judge|commit/.test(r.url) && (!r.body.transcript || r.body.previewLocal)));
  await s.confirm();
  assert.equal(s.checks.length, 1);
  assert.equal(s.checks[0].type, 'ledger-check');
  const {text, items} = s.checks[0].detail;
  assert.deepEqual(verifyVoiceCommit(text, items, [], {ownerConfirmed:true}).map(i => i.amount), [792, 240]);
  assert.equal(s.field.value, '手填内容');
  assert.ok(!s.card && !s.requests.some(r => r.url.includes('commit')));
});

test('旧通话入口误调普通发送时也不能自动记账', async () => {
  const s = await setup();
  s.field.value = sale;
  s.live = true;
  const before = s.requests.length;
  s.send();
  assert.equal(s.live, false);
  assert.equal(s.requests.length, before);
  assert.equal(s.field.value, sale);
});

test('取消、挂断、锁定及切换会话都丢弃草稿，迟到的解析不能恢复明细', async () => {
  for (const action of ['取消', '挂断', '锁定', '切换']) {
    const s = await setup(), controller = new AbortController();
    await s.say(sale, controller.signal);
    const gate = Promise.withResolvers();
    s.delay = gate.promise;
    const pending = s.say('改成36碗', controller.signal);
    await settle();
    if (action === '取消') await s.say(action, controller.signal);
    if (action === '挂断') controller.abort();
    if (action === '锁定') s.lock();
    if (action === '切换') s.token = 'other';
    gate.resolve();
    assert.equal(await pending, '');
    assert.ok(!s.card);
    await s.say('改成35碗', new AbortController().signal);
    assert.ok(!s.card);
  }
});

test('核验期间中断、账户不符或红线拦截均不能送核对', async () => {
  for (const action of ['中断', '切店', '红线']) {
    const s = await setup(), controller = new AbortController();
    await s.say(sale, controller.signal);
    const gate = Promise.withResolvers();
    s.delay = gate.promise;
    const pending = s.confirm();
    if (action === '中断') controller.abort();
    if (action === '切店') s.accountId = 'b';
    if (action === '红线') s.decision = 'REDLINE_BLOCKED';
    gate.resolve();
    await pending;
    assert.ok(!s.card && !s.checks.length);
  }
});

test('记账台复用同一通话，单位存疑要澄清，取消或挂断不写入', async () => {
  const s = await setup(), ctl = new AbortController();
  const talk = words => s.pro.saigCallAnswer(words, ctl.signal);
  s.date.value='2026-12-18';
  assert.match(await talk('卖了三十八份鱼籽炸酱面。'), /38份.*836元/);
  assert.match(await talk('不对，是三十六万。'), /本句未采用/);
  assert.match(s.card.innerHTML, /38份/);
  assert.match(await talk('数量改成三十六份。'), /36份.*792元/);
  const calls=s.requests.filter(r=>r.url.endsWith('/parse'));
  assert.equal(calls.length,2);
  assert.ok(calls.every(r=>r.body.previewLocal&&r.body.date===s.date.value));
  assert.equal(s.pro.value,'');
  ctl.abort();
  assert.ok(!s.card);
  assert.ok(!s.requests.some(r=>/judge|commit/.test(r.url)));
});
