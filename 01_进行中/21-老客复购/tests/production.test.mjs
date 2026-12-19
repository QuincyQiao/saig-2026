import { createSeedStore } from '../src/seed.mjs';
import { batch, dbPath, SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { once } from 'node:events';
import { createAppServer } from '../server.mjs';
import { memoryRequest, request, startTestServer, jsonReq } from './http.mjs';
import { computeAnalytics } from '../src/domain.mjs';
import { StoreManager } from '../src/store.mjs';

const room = '/saig26/run/21/~review-21/';
async function setup(t, date = '2026-12-18T12:00:00+08:00') {
  let now = new Date(date);
  const env = await startTestServer(undefined, () => now);
  t.after(() => env.close());
  const post = (route, body = {}) => jsonReq(env.baseUrl, room + 'api/' + route, { method: 'POST', body });
  const get = route => jsonReq(env.baseUrl, room + 'api/' + route).then(r => r.data);
  async function join(extra = {}) {
    const res = await post('members/enroll', { nickname: '模拟客', birthdayMonth: 12, ...extra });
    assert.equal(res.status, 201);
    return res.data.member.id;
  }
  return { ...env, post, get, join, setDate: s => { now = new Date(s); } };
}
const optIn = { consent: true, consentChannel: 'wechat', frequencyCap: 'weekly_1' };
const message = { customMessage: '{name}您好，来吃碗热面吧。回复 TD 可退订。' };

test('实付取整，零分、99→100、多档奖励、用券后积分与账本一致', async t => {
  const { join, post, get } = await setup(t);
  const memberId = await join();
  const pay = (subtotal, couponCode) => post('orders', { memberId, subtotal, couponCode });
  for (const v of [0, -1, true, [], '1e5', 'NaN', 0.001, 99.999, 10001, 1e90]) {
    assert.equal((await pay(v)).status, 400);
  }
  assert.equal((await post('orders', { memberId, items: [null] })).status, 400);
  assert.equal((await pay(0.99)).data.order.pointsEarned, 0);
  const at99 = await pay(79.99);
  assert.equal(at99.data.member.pointsBalance, 99);
  assert.equal(at99.data.newlyIssuedCoupons.length, 0);
  const at100 = await pay(1);
  assert.equal(at100.data.newlyIssuedCoupons.length, 1);
  const multi = await pay(201.01);
  assert.deepEqual(multi.data.newlyIssuedCoupons.map(c => c.dedupeKey), [memberId + ':M200', memberId + ':M300']);
  const redeemed = await pay(20, at100.data.newlyIssuedCoupons[0].code);
  assert.equal(redeemed.data.order.pointsEarned, 15);
  const detail = await get('members/' + memberId);
  assert.equal(detail.member.pointsBalance, 316);
  assert.equal(detail.orders.length, 5);
  assert.equal(detail.pointsLedger.reduce((sum, l) => sum + l.delta, 0), 316);
  assert.equal(detail.member.totalSpent, 297.99);
});

test('武汉跨年换月核发，入会、批发、消费去重，次年新券可跨月使用', async t => {
  const { join, get, post, setDate } = await setup(t, '2026-12-31T15:59:59.999Z');
  const memberId = await join({ birthdayMonth: 1 });
  const coupons = async () => (await get('members/' + memberId)).coupons.filter(c => c.type === 'BIRTHDAY');
  assert.equal((await coupons()).length, 0);
  setDate('2026-12-31T16:00:00Z');
  const issue = () => post('coupons/issue-birthday');
  const responses = await Promise.all([issue(), issue(), post('orders', { memberId, subtotal: 25 })]);
  assert.ok(responses.every(r => r.data.ok));
  const [jan] = await coupons();
  assert.equal(jan.dedupeKey, memberId + ':BD:2027');
  assert.equal((await coupons()).length, 1);
  assert.equal(jan.expiresAt, '2027-01-31T15:59:59.999Z');
  setDate(jan.expiresAt);
  const order = { memberId, subtotal: 25, couponCode: jan.code };
  assert.equal((await post('coupons/verify', order)).status, 200);
  setDate('2027-01-31T16:00:00Z');
  for (const route of ['coupons/verify','orders']) {
    assert.equal((await post(route, order)).data.code, 'COUPON_EXPIRED');
  }
  assert.equal((await coupons())[0].effectiveStatus, 'expired');
  assert.equal((await get('members/' + memberId)).orders.length, 1);
  setDate('2028-01-31T12:00:00+08:00');
  await issue();
  const next = await coupons();
  assert.equal(next.length, 2);
  assert.notEqual(next[0].code, jan.code);
  setDate('2028-02-29T12:00:00+08:00');
  assert.equal((await post('orders', { ...order, couponCode: next[0].code })).data.order.finalAmount, 17);
});

test('同一生日券并发核销只有一笔成功，核销后补发不复活', async t => {
  const { join, get, post } = await setup(t);
  const memberId = await join();
  const detail = () => get('members/' + memberId);
  const couponCode = (await detail()).coupons[0].code;
  const order = { memberId, subtotal: 34, couponCode };
  const replies = await Promise.all(Array.from({ length: 12 }, () => post('orders', order)));
  assert.equal(replies.filter(r => r.status === 201).length, 1);
  assert.equal(replies.filter(r => r.status === 409 && r.data.code === 'COUPON_ALREADY_USED').length, 11);
  await post('coupons/issue-birthday');
  const after = await detail();
  assert.equal(after.coupons.length, 1);
  assert.equal(after.orders.length, 1);
  assert.equal(after.coupons[0].usedOrderId, after.orders[0].id);
  assert.equal(after.member.pointsBalance, 46);
  assert.equal(after.pointsLedger.length, 2);
});

test('批次逐人验权，混合渠道、未同意、退订、伪造重订均不得漏发', async t => {
  const { join, post, get, store } = await setup(t);
  const good = await join(optIn);
  const sms = await join({ ...optIn, consentChannel: 'sms' });
  const no = await join({ ...optIn, consent: 'true' });
  const off = await join(optIn);
  await post('members/' + off + '/reply', { text: ' TD ' });
  assert.equal((await post('members/' + off + '/resubscribe', { consentChannel: 'wechat' })).status, 403);
  const before = store.getState();
  const batch = (memberIds, extra) => post('reminders/batch', { memberIds, ...message, ...extra });
  const blocked = await batch([good, sms, no, off], { channel: 'wechat' });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.sentCount, 0);
  assert.deepEqual(blocked.data.blocked.map(r => r.code), ['CHANNEL_MISMATCH','CONSENT_REQUIRED','MEMBER_UNSUBSCRIBED']);
  const saved = store.getState();
  assert.deepEqual(saved.reminders, before.reminders);
  assert.equal(saved.counters.reminderSeq, before.counters.reminderSeq);
  assert.deepEqual(saved.complianceLogs.slice(-3).map(l => l.memberId), [sms, no, off]);
  assert.equal((await batch([good, good])).status, 400);
  assert.equal((await batch([])).status, 400);
  const ok = await batch([good, sms]);
  assert.equal(ok.status, 201);
  assert.deepEqual(ok.data.reminders.map(r => r.channel), ['wechat','sms']);
  assert.equal((await get('members/' + no)).reminders.length, 0);
});

test('并发退订提交后，旧名单、多实例和单发立即被拒，重订需显式同意', async t => {
  const { join, dataDir, post, get } = await setup(t);
  const other = await startTestServer(dataDir);
  t.after(() => other.close(false));
  const memberId = await join(optIn);
  const targets = (await get('members?filter=consented')).members.filter(m => m.id === memberId).map(m => m.id);
  assert.deepEqual(targets, [memberId]);
  const results = await Promise.all(Array.from({ length: 4 }, () => post('members/' + memberId + '/unsubscribe')));
  assert.ok(results.every(r => r.status === 200));
  const attempts = await Promise.all(Array.from({ length: 10 }, (_, i) => i % 2
    ? post('reminders/send', { memberId, ...message })
    : jsonReq(other.baseUrl, '/api/reminders/batch', { method: 'POST', body: { memberIds: targets, ...message } })));
  assert.ok(attempts.every(r => r.status === 403));
  const detail = await get('members/' + memberId);
  assert.equal(detail.reminders.length, 0);
  assert.equal(detail.complianceLogs.filter(l => l.code === 'MEMBER_UNSUBSCRIBED').length, 10);
  assert.equal((await post('members/' + memberId + '/resubscribe', optIn)).status, 200);
  assert.equal((await post('reminders/send', { memberId, ...message })).status, 201);
});

test('试测不投递，频次限制覆盖批发、单发及武汉自然月边界', async t => {
  const { join, post, get, setDate } = await setup(t);
  const memberId = await join(optIn);
  const send = (id, extra) => post('reminders/send', { memberId: id, ...message, ...extra });
  assert.ok((await send(memberId, { checkOnly: true })).data.checkedOnly);
  assert.equal((await get('members/' + memberId)).reminders.length, 0);
  assert.equal((await send(memberId)).status, 201);
  assert.equal((await post('reminders/batch', { memberIds: [memberId], ...message })).status, 403);
  setDate('2026-12-25T12:00:00+08:00');
  assert.equal((await send(memberId)).status, 201);
  const monthly = await join({ ...optIn, frequencyCap: 'monthly_2' });
  assert.equal((await send(monthly)).status, 201);
  assert.equal((await send(monthly)).status, 201);
  assert.equal((await send(monthly)).data.code, 'FREQUENCY_LIMIT');
  setDate('2026-12-31T16:00:00Z');
  assert.equal((await send(monthly)).status, 201);
});

test('合规扫描识别全角、空白、零宽、功效及好评诱导，模板渲染后再次审查', async t => {
  const { join, post, store } = await setup(t);
  const memberId = await join(optIn);
  const bad = await join({ ...optIn, nickname: '最正宗' });
  const start = store.getState().reminders.length;
  for (const customMessage of ['最 正·宗','第\u200b一','第１','养 胃','降血糖','好评返现','五星返现']) {
    const r = await post('reminders/send', { memberId, customMessage });
    assert.equal(r.status, 422);
    assert.equal(r.data.complianceLog.type, 'BLOCKED_COPY');
  }
  const res = await post('reminders/batch', { items: [{ memberId, ...message }, { memberId: bad, templateId: 'TPL-01' }] });
  assert.equal(res.status, 422);
  assert.equal(res.data.sentCount, 0);
  assert.equal(store.getState().complianceLogs.at(-1).memberId, bad);
  assert.equal(store.getState().reminders.length, start);
});

test('复购率按消费会员去重，滚动窗口两端、日趋势、RFM 和间隔完全对账', async () => {
  const now = new Date('2026-12-18T17:00:00Z');
  const state = { members: ['A','B','C'].map(id => ({ id, lastVisitAt: null })), orders: [],
    coupons: [], complianceLogs: [], reminders: [] };
  const read = () => computeAnalytics(state, { windowDays: 30 }, now);
  assert.equal(read().repurchase.ratePercent, 0);
  assert.equal(read().cycle.medianDays, null);
  for (const [id, days] of [['A',30],['A',24],['A',0],['B',2],['B',30.01],['C',-1]]) {
    state.orders.push({ memberId: id, createdAt: new Date(+now - days * 86400000).toISOString(), finalAmount: 12.34 });
  }
  const a = read();
  assert.equal(a.repurchase.activeBuyersCount, 2);
  assert.equal(a.repurchase.repeatBuyersCount, 1);
  assert.equal(a.repurchase.ratePercent, 50);
  assert.equal(a.dailyTrend.reduce((sum, row) => sum + row.orders, 0), 4);
  assert.equal(a.dailyTrend.at(-1).date, '2026-12-19');
  assert.deepEqual(a.cycle, { intervalCount: 2, medianDays: 15, averageDays: 15 });
  assert.deepEqual(a.rfm.map(m => [m.recencyDays,m.frequency,m.monetary,m.cycleDays]), [[0,3,37.02,15],[2,1,12.34,null]]);
});

test('三种 CSV 可下载，中文、引号与公式转义，人数、券码和订单可追溯', async t => {
  const { join, get, post, baseUrl } = await setup(t);
  const memberId = await join({ nickname: '=甲,"乙"' });
  const couponCode = (await get('members/' + memberId)).coupons[0].code;
  const { data } = await post('orders', { memberId, couponCode, subtotal: 34 });
  await post('orders', { memberId, subtotal: 15 });
  const a = await get('analytics?windowDays=60');
  for (const [name, count] of [['members',37], ['redemptions',a.couponLift.totalCouponsUsed], ['repurchase',a.repurchase.activeBuyersCount]]) {
    const res = await request(baseUrl, room + 'api/export/' + name + '.csv?windowDays=60');
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /^text\/csv/);
    assert.ok(res.headers.get('content-disposition').includes(name + '.csv'));
    const bytes = Buffer.from(await res.arrayBuffer());
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'efbbbf');
    const lines = bytes.toString().trim().split('\r\n');
    assert.equal(lines.length, count + 1);
    const line = lines.find(l => l.includes(memberId));
    assert.ok(line);
    if (name === 'redemptions') {
      assert.ok(line.includes(couponCode) && line.includes('"34.00","8.00","26.00","26"'));
    } else assert.ok(line.includes(`"'=甲,""乙"""`));
    if (name !== 'members') assert.ok(line.includes(data.order.id));
    if (name === 'repurchase') {
      assert.ok(line.includes(`"${a.repurchase.repeatBuyersCount}","${count}","${a.repurchase.ratePercent}%"`));
      assert.ok(line.includes('"2","41.00"'));
    }
  }
});

test('根路径与房间子路径加载同一页面，业务与外观脚本、样式和 API 均留在当前目录', async t => {
  const { baseUrl } = await setup(t);
  for (const prefix of ['/', room]) {
    const page = await request(baseUrl, prefix);
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(html, /value="none" checked/);
    const assets = Array.from(html.matchAll(/(?:href|src)="(?!data:)([^"]+)"/g), m => m[1]);
    assert.equal(assets.length, 9);
    assert.ok(assets.includes('./ui-theme.css'));
    assert.ok(assets.includes('./ui-theme.js'));
    for (const asset of assets) {
      assert.ok(asset.startsWith('./'));
      const url = new URL(asset, 'http://localhost' + prefix);
      const res = await request(baseUrl, url.pathname + url.search);
      assert.equal(res.status, 200, asset);
      if (asset === './ui-theme.js') {
        const theme = await res.text();
        assert.match(theme, /prefers-color-scheme/);
        assert.doesNotMatch(theme, /fetch\(|\/api\//);
      } else if (asset.endsWith('.js')) {
        const js = await res.text();
        assert.doesNotMatch(js, /['"`][/]api\//);
        assert.match(js, /\.\/api\/state/);
        if (asset.includes('agent-simple')) {
          assert.match(js, /\.\/api\/reminders\/batch/);
          assert.match(js, /value="none" selected/);
        }
      }
    }
  }
  const redirect = await request(baseUrl, room.slice(0, -1) + '?mode=pro', { redirect: 'manual' });
  assert.equal(redirect.status, 308);
  assert.equal(redirect.headers.get('location'), room + '?mode=pro');
  assert.equal((await request(baseUrl, room + 'api/health')).status, 200);
  assert.equal((await request(baseUrl, room + 'data/store.json')).status, 404);
});

test('事务失败回滚，拒绝过期快照，损坏账本不覆盖', async t => {
  const { store, post, dataDir } = await setup(t);
  const before=store.getState();
  const db=dbPath(dataDir);
  batch(db,[{sql:"CREATE TRIGGER fail_member BEFORE UPDATE ON records BEGIN SELECT RAISE(ABORT,'test'); END"}],{write:true});
  const result = await post('orders', { memberId: 'M1001', subtotal: 35 });
  assert.equal(result.status, 500);
  assert.deepEqual(store.getState(),before);
  batch(db,[{sql:'DROP TRIGGER fail_member'}],{write:true});
  assert.deepEqual(fs.readdirSync(dataDir), ['saig.sqlite']);
  const other=new SqlState(store.storePath);
  const stale=other.read();
  assert.equal((await post('orders', {memberId:'M1001',subtotal:35})).status,201);
  assert.throws(()=>other.write(stale),{code:'STORE_CONFLICT'});
  assert.equal(store.getState().orders.length,before.orders.length+1);
  batch(db,[{sql:"UPDATE documents SET header='{bad'"}],{write:true});
  assert.throws(() => new StoreManager({ dataDir }), SyntaxError);
  assert.equal(batch(db,[{sql:'SELECT header FROM documents',read:true}])[0][0].header,'{bad');
});

test('批量请求已开始上传，收齐前退订，按提交时的授权复核', async t => {
  const { join, dataDir, post, get } = await setup(t);
  const memberId = await join(optIn);
  const { server } = createAppServer({ dataDir, nowFn: () => new Date('2026-12-18T12:00:00+08:00') });
  const body = new PassThrough();
  const started = once(server, 'request');
  const response = memoryRequest(server, room + 'api/reminders/batch', { method: 'POST', body });
  const payload = Buffer.from(JSON.stringify({ memberIds: [memberId], ...message }));
  const split = payload.indexOf('您') + 1;
  body.write(payload.subarray(0, split));
  await started;
  const off = await post('members/' + memberId + '/unsubscribe');
  body.end(payload.subarray(split));
  assert.equal(off.status, 200);
  const res = await response;
  assert.equal(res.status, 403);
  assert.equal((await res.json()).blocked[0].code, 'MEMBER_UNSUBSCRIBED');
  assert.equal((await get('members/' + memberId)).reminders.length, 0);
});

test('生成模拟账本逐人逐单对账，含券归属、核销时间、每档奖励与生日月', () => {
  const state = createSeedStore(new Date('2026-12-18T12:00:00+08:00'));
  assert.equal(state.members.length, 36);
  assert.ok(state.orders.length > 0 && state.coupons.length > 0);
  const localDate = iso => new Date(Date.parse(iso) + 28800000).toISOString();
  const unique = (rows, key) => assert.equal(new Set(rows.map(row => row[key])).size, rows.length);
  unique(state.orders, 'id');
  unique(state.coupons, 'code');
  unique(state.coupons, 'dedupeKey');
  for (const m of state.members) {
    const orders = state.orders.filter(o => o.memberId === m.id);
    assert.equal(m.isSimulated, true);
    assert.equal(m.visitCount, orders.length);
    assert.equal(m.pointsBalance, 20 + orders.reduce((sum, o) => sum + Math.floor(o.finalAmount), 0));
    assert.equal(m.pointsBalance, state.pointsLedger.filter(l => l.memberId === m.id).reduce((s,l) => s + l.delta, 0));
    for (let points = 100; points <= m.totalPointsEarned; points += 100) {
      assert.ok(state.coupons.some(c => c.dedupeKey === m.id + ':M' + points));
    }
    for (const c of state.coupons.filter(c => c.memberId === m.id)) {
      if (c.type === 'BIRTHDAY') {
        assert.equal(Number(localDate(c.issuedAt).slice(5,7)), m.birthdayMonth);
        assert.equal(c.dedupeKey, m.id + ':BD:' + localDate(c.issuedAt).slice(0,4));
      }
      if (c.status === 'used') {
        const order = orders.find(o => o.id === c.usedOrderId);
        assert.equal(order.couponIdUsed, c.id);
        assert.equal(order.discountAmount, c.redeemedAmount);
        assert.ok(c.issuedAt <= order.createdAt && order.createdAt <= c.expiresAt);
      }
    }
  }
});
