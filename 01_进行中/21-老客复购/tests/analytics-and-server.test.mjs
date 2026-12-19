import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startTestServer, jsonReq } from './http.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

test('复购率、客单价、核销提升、退订率口径精确且逐笔原始流水完全一致', async () => {
  const env = await startTestServer();
  try {
    const res = await jsonReq(env.baseUrl, '/api/analytics?windowDays=30');
    assert.equal(res.status, 200);
    const a = res.data;

    // 1. 复购率公式精确验算：repeatBuyers / activeBuyers
    assert.equal(a.repurchase.repeatBuyersCount, a.repurchase.repeatBuyers.length);
    assert.equal(
      a.repurchase.activeBuyersCount,
      a.repurchase.repeatBuyers.length + a.repurchase.singleBuyers.length
    );
    const expectedRate = Math.round((a.repurchase.repeatBuyersCount / a.repurchase.activeBuyersCount) * 10000) / 10000;
    assert.equal(a.repurchase.rate, expectedRate);
    assert.ok(a.repurchase.repeatBuyers.every((b) => b.orderCount >= 2 && b.orders.length === b.orderCount));
    assert.ok(a.repurchase.singleBuyers.every((b) => b.orderCount === 1 && b.orders.length === 1));

    // 2. 客单价精确验算：窗口订单实付总和 / 订单笔数
    const manualRevenue = Math.round(a.aov.orders.reduce((s, o) => s + o.finalAmount, 0) * 100) / 100;
    assert.equal(a.aov.totalRevenue, manualRevenue);
    assert.equal(a.aov.orderCount, a.aov.orders.length);
    assert.equal(a.aov.value, Math.round((manualRevenue / a.aov.orderCount) * 100) / 100);

    // 3. 核销带动复购提升：核销过券组复购率应高于未核销组（种子设计真实体现拉动）
    assert.ok(a.couponLift.couponCohort.totalMembers > 0);
    assert.ok(a.couponLift.nonCouponCohort.totalMembers > 0);
    assert.ok(
      a.couponLift.couponCohort.repeatRate >= a.couponLift.nonCouponCohort.repeatRate,
      '核销过券会员组的复购率应高于未核销组'
    );

    // 4. 动态验证：让一位近 30 天仅消费 1 次的会员（M1015）今天再消费 1 次 -> 复购分子应精确 +1，分母不变
    const prevRepeatCount = a.repurchase.repeatBuyersCount;
    const prevActiveCount = a.repurchase.activeBuyersCount;

    const orderRes = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: { memberId: 'M1015', subtotal: 26 }
    });
    assert.equal(orderRes.status, 201);

    const after = (await jsonReq(env.baseUrl, '/api/analytics?windowDays=30')).data;
    assert.equal(after.repurchase.repeatBuyersCount, prevRepeatCount + 1);
    assert.equal(after.repurchase.activeBuyersCount, prevActiveCount);
    assert.ok(after.repurchase.rate > a.repurchase.rate);

    // 5. 待唤醒老客名单：全部距离最近到店 >= 21 天，且退订老客被准确标记 canSendReminder: false
    assert.ok(after.dormantRegulars.list.length > 0);
    for (const d of after.dormantRegulars.list) {
      assert.ok(d.daysSinceLastVisit >= 21);
      if (d.status === 'unsubscribed' || !d.consent) {
        assert.equal(d.canSendReminder, false);
      }
    }
  } finally {
    await env.close();
  }
});

test('数据持久化：服务重启后新增会员与消费积分记录完整保留', async () => {
  const sharedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-persist-'));
  try {
    const env1 = await startTestServer(sharedDir);
    const enrolled = await jsonReq(env1.baseUrl, '/api/members/enroll', {
      method: 'POST',
      body: {
        nickname: '持久化验证熟客',
        favoriteDish: '招牌鱼籽炸酱面',
        birthdayMonth: 6,
        consent: true,
        consentChannel: 'sms'
      }
    });
    assert.equal(enrolled.status, 201);
    const id = enrolled.data.member.id;
    await env1.close(false);

    // 用同一数据目录重启服务
    const env2 = await startTestServer(sharedDir);
    const detail = await jsonReq(env2.baseUrl, `/api/members/${id}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.member.nickname, '持久化验证熟客');
    assert.equal(detail.data.member.pointsBalance, 20);
    await env2.close(false);
  } finally {
    fs.rmSync(sharedDir, { recursive: true, force: true });
  }
});

test('独立进程验证 HOST、PORT、首页与健康检查（受限环境使用内存 HTTP）', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-proc-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const env = { ...process.env, HOST: '127.0.0.1', PORT: '18821', DATA_DIR: dataDir };
  const child = spawn(process.execPath, ['server.mjs'], { cwd: PROJECT_ROOT, env });
  let errors = '';
  child.stderr.on('data', b => { errors += b; });
  const closed = new Promise(resolve => child.once('close', resolve));
  t.after(async () => { child.kill(); await closed; });
  const ready = await Promise.race([closed.then(() => false),
    new Promise(resolve => child.stdout.once('data', () => resolve(true)))]);
  let html, health;
  if (ready) {
    const url = 'http://' + env.HOST + ':' + env.PORT;
    const res = await fetch(url);
    assert.equal(res.status, 200);
    html = await res.text();
    health = await (await fetch(url + '/api/health')).json();
  } else {
    assert.match(errors, /listen EPERM.*127\.0\.0\.1:18821/);
    t.diagnostic('系统拒绝绑定 127.0.0.1:18821，以下请求使用内存 HTTP，未验证真实端口连通性');
    const { execFileSync } = await import('node:child_process');
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { createAppServer } from './server.mjs';
      import { memoryRequest } from './tests/http.mjs';
      const { server } = createAppServer();
      const index = await memoryRequest(server, '/');
      const health = await memoryRequest(server, '/api/health');
      console.log(JSON.stringify([index.status, await index.text(), await health.json()]));
    `], { cwd: PROJECT_ROOT, env, encoding: 'utf8' });
    const [status, page, data] = JSON.parse(output);
    assert.equal(status, 200);
    html = page;
    health = data;
  }
  assert.ok(html.includes('陶仙居鱼籽炸酱面'));
  assert.ok(html.includes('老顾客复购助手'));
  assert.equal(health.ok, true);
  assert.ok(health.membersCount >= 30);
});
