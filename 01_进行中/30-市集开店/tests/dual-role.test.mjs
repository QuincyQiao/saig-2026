import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { duplexPair } from 'node:stream';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';

async function httpClient(t, handler) {
  const server = createServer(handler);
  let connection;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    connection = { host: '127.0.0.1', port: server.address().port, agent: false };
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    connection = {
      createConnection() {
        const [client, peer] = duplexPair();
        server.emit('connection', peer);
        return client;
      },
    };
  }
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  });
  return (reqPath, method = 'GET', body, expectedStatus = 200, headers = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          ...connection,
          path: reqPath,
          method,
          headers: { Connection: 'close', 'Content-Type': 'application/json', ...headers },
        },
        (res) => {
          let payload = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => { payload += chunk; });
          res.on('error', reject);
          res.on('end', () => {
            try {
              assert.equal(res.statusCode, expectedStatus, `${method} ${reqPath} -> ${res.statusCode} ${payload.slice(0, 160)}`);
              const type = res.headers['content-type'] || '';
              resolve({
                status: res.statusCode,
                headers: res.headers,
                data: type.startsWith('application/json') ? JSON.parse(payload) : payload,
              });
            } catch (err) {
              reject(err);
            }
          });
        }
      );
      req.on('error', reject);
      req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
    });
}

test('前端入口使用相对路径 ./app.js 且网关子路径下三视图正常返回', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'shop30-views-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = createApp({ file: join(dir, 'local.json'), auditFile: join(dir, 'judge-audit.json'), intentsFile: join(dir, 'intents.json'), ip: null, ai: null });
  const call = await httpClient(t, app);

  for (const path of ['/', '/?view=split', '/?role=vendor', '/?role=customer&shop=nihuo', '/saig26/run/30/~room/?role=customer&shop=nihuo']) {
    const res = await call(path);
    assert.match(res.data, /<script type="module" src="\.\/app\.js"><\/script>/);
    assert.doesNotMatch(res.data, /src="\/app\.js"/);
  }
  // 可选自动演示脚本未放置时仍优雅返回 404
  await call('/demo-autoplay.js', 'GET', undefined, 404);
});

test('反代环境下禁止顾客角色与无会话无头越权调用建店/改价/督导覆写接口', async (t) => {
  const prevProxy = process.env.SAIG_TRUST_PROXY;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_TRUST_PROXY = '1';
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevProxy === undefined) delete process.env.SAIG_TRUST_PROXY;
    else process.env.SAIG_TRUST_PROXY = prevProxy;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  const dir = mkdtempSync(join(tmpdir(), 'shop30-proxy-auth-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = createApp({ file: join(dir, 'local.json'), auditFile: join(dir, 'judge-audit.json'), intentsFile: join(dir, 'intents.json'), ip: null, ai: null });
  const call = await httpClient(t, app);

  // 1. 顾客页与删除 ?role=customer 后仅保留 ?shop=nihuo 均不发放摊主令牌
  const custHtml = await call('/?role=customer&shop=nihuo');
  assert.doesNotMatch(custHtml.data, /name="saig-vendor-token"/);
  const strippedHtml = await call('/?shop=nihuo');
  assert.doesNotMatch(strippedHtml.data, /name="saig-vendor-token"/);

  // 2. 反代下无令牌（无头）或显式 X-Actor-Role: customer 均返回 editor=false 与 403
  const hHeadless = await call('/api/health', 'GET', undefined, 200, { 'X-Forwarded-For': '203.0.113.8' });
  assert.equal(hHeadless.data.editor, false);
  const hCustomer = await call('/api/health', 'GET', undefined, 200, { 'X-Actor-Role': 'customer' });
  assert.equal(hCustomer.data.editor, false);

  await call('/api/shops/nihuo', 'PATCH', { name: '粗陶咖啡杯', spec: '280 ml', price: 1 }, 403, { 'X-Actor-Role': 'customer' });
  await call('/api/shops/nihuo', 'PUT', { name: '越权改名' }, 403, { 'X-Actor-Role': 'customer' });
  await call('/api/shops/generate', 'POST', { text: '店叫越权店，茶杯10元，黎黄陂路A01' }, 403, { 'X-Actor-Role': 'customer' });
  await call('/api/ai/judge', 'POST', { shopSlug: 'nihuo' }, 403, { 'X-Actor-Role': 'customer' });
  await call('/api/ai/judge/override', 'POST', { id: 'J0001', decision: 'SHOP_APPROVED', reason: '越权' }, 403, { 'X-Actor-Role': 'customer' });

  // 反代无头不带 X-Vendor-Session 一样被拦截，哪怕伪造 X-Actor-Role: vendor
  await call('/api/shops/nihuo', 'PATCH', { name: '粗陶咖啡杯', spec: '280 ml', price: 1 }, 403, {
    'X-Forwarded-For': '203.0.113.8',
    'X-Actor-Role': 'vendor',
  });

  // 3. 顾客仍可正常提问与提交预约自提意向单
  await call('/api/shops/nihuo/ask', 'POST', { question: '杯子多少钱' }, 200, { 'X-Actor-Role': 'customer' });

  // 4. 独立摊主端获得合法会话令牌后，反代下可正常改价与裁决
  const vendorHtml = await call('/?role=vendor');
  const token = vendorHtml.data.match(/name="saig-vendor-token" content="([^"]+)"/)?.[1];
  assert.ok(token && token.length >= 16);
  const patched = await call('/api/shops/nihuo', 'PATCH', { name: '粗陶咖啡杯', spec: '280 ml', price: 72 }, 200, {
    'X-Forwarded-For': '203.0.113.8',
    'X-Actor-Role': 'vendor',
    'X-Vendor-Session': token,
  });
  assert.equal(patched.data.products[0].price, 72);
});

test('顾客预约自提意向单全链路：提交、隐私红线拦截、摊主回传已备好、revision 递增与重启持久', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'shop30-intents-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'local.json');
  const auditFile = join(dir, 'judge-audit.json');
  const intentsFile = join(dir, 'intents.json');

  let app = createApp({ file, auditFile, intentsFile, ip: null, ai: null });
  const call = await httpClient(t, (req, res) => app(req, res));

  const rev0 = (await call('/api/health')).data.revision;

  // 隐私红线：含手机号或微信联络方式时拒绝
  await call('/api/shops/nihuo/intents', 'POST', {
    nickname: '阿橘 13812345678',
    slot: '今天 16:00 前',
    itemName: '粗陶咖啡杯',
  }, 400, { 'X-Actor-Role': 'customer' });

  // 顾客正常提交轻量自提意向单
  const created = await call('/api/shops/nihuo/intents', 'POST', {
    nickname: '阿橘',
    slot: '今天 16:00 前',
    itemName: '粗陶咖啡杯',
    quantity: 2,
    note: '自备帆布袋',
  }, 201, { 'X-Actor-Role': 'customer' });
  assert.equal(created.data.ok, true);
  assert.equal(created.data.intent.status, 'pending');
  assert.ok(created.data.intent.pickupCode);
  assert.ok(created.data.revision > rev0);

  // 顾客无权自行将意向单改为已备好
  await call(`/api/shops/nihuo/intents/${created.data.intent.id}`, 'PATCH', { status: 'ready' }, 403, {
    'X-Actor-Role': 'customer',
  });

  // 摊主更新为已备好待取并递增 revision
  const readyRes = await call(`/api/shops/nihuo/intents/${created.data.intent.id}`, 'PATCH', { status: 'ready' }, 200);
  assert.equal(readyRes.data.intent.status, 'ready');
  assert.ok(readyRes.data.revision > created.data.revision);

  // 验证落盘与重启恢复
  const stored=new SqlState(intentsFile).read();
  assert.equal(stored.length,1);
  assert.doesNotMatch(JSON.stringify(stored), /1[3-9]\d{9}/);
  app = createApp({ file, auditFile, intentsFile, ip: null, ai: null });
  const listed = await call('/api/shops/nihuo/intents');
  assert.equal(listed.data.intents.length, 1);
  assert.equal(listed.data.intents[0].status, 'ready');
  assert.equal(listed.data.intents[0].nickname, '阿橘');
});
