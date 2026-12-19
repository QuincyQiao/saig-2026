// 生产化专项：网关子路径路由、局域网分享基址、名额防超卖、跨活动越权拦截、CSV 签到导入导出、AIGC 标识、复盘转化率。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startServer, getBaseUrl, getShareBaseUrl, pickLanIPv4, normalizeAppPath } from '../server.mjs';
import { interpretEventBrief } from '../src/event-brief.mjs';
import { parseCsv } from '../src/csv.mjs';
import { renderQrSvg } from '../src/qrcode.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GW = '/saig26/run/24/~room';

let server;
let port;
let tempDir;

test.before(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-prod-'));
  const started = await startServer({ port: 0, host: '127.0.0.1', dataDir: tempDir });
  server = started.server;
  port = started.port;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (tempDir) await fs.rm(tempDir, { recursive: true, force: true });
});

/** 原生 http 请求：可自定义 Host / X-Forwarded-Proto，模拟网关与局域网访问 */
function rawRequest(urlPath, { method = 'GET', headers = {}, body = null, targetPort = port } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === null ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const req = http.request(
      {
        host: '127.0.0.1',
        port: targetPort,
        path: urlPath,
        method,
        headers: {
          ...(payload !== null && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {}),
          ...(payload !== null ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            // 非 JSON
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

const tokenHeader = (act) => ({ 'X-Activity-Scope-Token': act.scopeToken });

async function createActivity(title, capacity = 5) {
  const r = await rawRequest('/api/activities', {
    method: 'POST',
    body: { title, dateText: '2027年01月16日（周六）14:00', location: '江岸区黎黄陂路街头博物馆', capacity }
  });
  assert.equal(r.status, 201, r.text);
  return r.json.activity;
}

async function register(act, i, extra = {}) {
  return rawRequest(`/api/public/activities/${act.id}/register`, {
    method: 'POST',
    body: { name: `并发体验${i}`, contact: `199${String(10000000 + i)}`, consentCurrentActivityOnly: true, ...extra }
  });
}

// ---------------------------------------------------------------------------
test('getBaseUrl 字面保留，getShareBaseUrl 仅在本机回环时切换局域网 IPv4', async () => {
  const src = await fs.readFile(path.join(ROOT, 'server.mjs'), 'utf8');
  const fn = src.match(/function getBaseUrl\(req\) \{[\s\S]*?\n\}/);
  assert.ok(fn, '必须保留 getBaseUrl(req) 函数');
  assert.ok(fn[0].includes('return `${proto}://${host}`;'), 'gate.mjs 依赖的字面 return 行必须原样保留');
  assert.equal(src.split('return `${proto}://${host}`;').length - 1, 1, '字面 return 行只出现一次，避免网关误注入');
  const share = src.match(/function getShareBaseUrl\(req[\s\S]*?\n\}/);
  assert.ok(share && share[0].includes('getBaseUrl(req)'), 'getShareBaseUrl 必须先调用 getBaseUrl(req)');
  assert.match(src, /process\.env\.HOST \|\| '0\.0\.0\.0'/);

  const lanIp = '192.168.31.20';
  const req = (host, proto) => ({ headers: { host, ...(proto ? { 'x-forwarded-proto': proto } : {}) } });
  assert.equal(getBaseUrl(req('127.0.0.1:8824')), 'http://127.0.0.1:8824');
  assert.equal(getShareBaseUrl(req('127.0.0.1:8824'), { lanIp }), 'http://192.168.31.20:8824');
  assert.equal(getShareBaseUrl(req('localhost:8824'), { lanIp }), 'http://192.168.31.20:8824');
  assert.equal(getShareBaseUrl(req('localhost'), { lanIp }), 'http://192.168.31.20');
  assert.equal(getShareBaseUrl(req('example.invalid', 'https'), { lanIp }), 'https://example.invalid');
  assert.equal(getShareBaseUrl(req('192.168.31.20:8824'), { lanIp: '10.0.0.8' }), 'http://192.168.31.20:8824');
  assert.equal(getShareBaseUrl(req('localhost.example.com'), { lanIp }), 'http://localhost.example.com', '仅替换精确的 localhost 主机名');
  assert.equal(getShareBaseUrl(req('127.0.0.1:8824'), { lanIp: null }), 'http://127.0.0.1:8824', '无局域网网卡时保持原样');

  const fakeIfaces = {
    lo0: [{ address: '127.0.0.1', family: 'IPv4', internal: true }],
    utun4: [{ address: '100.101.102.103', family: 'IPv4', internal: false }],
    en7: [{ address: '10.8.0.5', family: 'IPv4', internal: false }],
    en0: [
      { address: 'fe80::1', family: 'IPv6', internal: false },
      { address: '192.168.31.20', family: 'IPv4', internal: false }
    ],
    bridge0: [{ address: '169.254.3.3', family: 'IPv4', internal: false }]
  };
  assert.equal(pickLanIPv4(fakeIfaces), '192.168.31.20');
  assert.equal(pickLanIPv4({ en7: fakeIfaces.en7, utun4: fakeIfaces.utun4 }), '10.8.0.5');
  assert.equal(pickLanIPv4({ lo0: fakeIfaces.lo0 }), null);
});

test('模拟 gate.mjs 字面注入子路径：分享/二维码基址带 /saig26/run/24/~room，本机访问时换局域网', async (t) => {
  // 按网关做法替换字面 return 行，生成临时副本（依赖改为绝对 file URL），验证注入后整条链路可用
  const src = await fs.readFile(path.join(ROOT, 'server.mjs'), 'utf8');
  const injected = src
    .replace('return `${proto}://${host}`;', `return \`\${proto}://\${host}${GW}\`;`)
    .replaceAll("from './src/", `from '${pathToFileURL(path.join(ROOT, 'src')).href}/`);
  assert.notEqual(injected, src);
  const simDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-gate-'));
  const simData = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-gate-data-'));
  t.after(() => Promise.all([fs.rm(simDir, { recursive: true, force: true }), fs.rm(simData, { recursive: true, force: true })]));
  const simFile = path.join(simDir, 'server.gate-sim.mjs');
  await fs.writeFile(simFile, injected);
  const sim = await import(pathToFileURL(simFile).href);

  const lanIp = '192.168.31.20';
  assert.equal(sim.getShareBaseUrl({ headers: { host: '127.0.0.1:8824' } }, { lanIp }), `http://192.168.31.20:8824${GW}`);
  assert.equal(
    sim.getShareBaseUrl({ headers: { host: 'example.invalid', 'x-forwarded-proto': 'https' } }, { lanIp }),
    `https://example.invalid${GW}`
  );

  const started = await sim.startServer({ port: 0, host: '127.0.0.1', dataDir: simData });
  t.after(() => new Promise((resolve) => started.server.close(resolve)));
  const list = await rawRequest(`${GW}/api/activities`, { targetPort: started.port });
  assert.equal(list.status, 200);
  const act = list.json.activities[0];

  const online = await rawRequest(`${GW}/api/activities/${act.id}/share`, {
    targetPort: started.port,
    headers: { host: 'example.invalid', 'x-forwarded-proto': 'https' }
  });
  assert.equal(online.status, 200);
  assert.equal(online.json.registerUrl, `https://example.invalid${GW}/register/${act.id}`);
  assert.equal(online.json.lanRewritten, false);

  const local = await rawRequest(`${GW}/api/activities/${act.id}/share`, { targetPort: started.port });
  assert.ok(local.json.registerUrl.endsWith(`${GW}/register/${act.id}`), local.json.registerUrl);
  assert.equal(local.json.lanRewritten, Boolean(pickLanIPv4()), '有局域网网卡时本机访问必须换成局域网地址');

  const poster = await rawRequest(`${GW}/api/activities/${act.id}/poster.svg`, {
    targetPort: started.port,
    headers: { host: 'example.invalid', 'x-forwarded-proto': 'https' }
  });
  assert.equal(poster.status, 200);
  assert.ok(
    poster.text.includes(`data-register-url="https://example.invalid${GW}/register/${act.id}"`),
    '海报二维码的报名链接必须带网关子路径'
  );

  // 独立二维码逐字节等于「网关子路径报名地址」的二维码，证明扫码目标正确
  const qr = await rawRequest(`${GW}/api/activities/${act.id}/qrcode.svg`, {
    targetPort: started.port,
    headers: { host: 'example.invalid', 'x-forwarded-proto': 'https' }
  });
  const expected = renderQrSvg(`https://example.invalid${GW}/register/${act.id}`, { sizePx: 200, fg: '#1E1B18', bg: '#FFFFFF' });
  assert.equal(qr.text, expected);
  const qrLocal = await rawRequest(`${GW}/api/activities/${act.id}/qrcode.svg`, { targetPort: started.port });
  assert.equal(qrLocal.text, renderQrSvg(local.json.registerUrl, { sizePx: 200, fg: '#1E1B18', bg: '#FFFFFF' }), '本机扫码二维码 = 局域网分享地址');
});

test('子路径路由：主页、静态资源、接口、H5 报名页在根路径与网关前缀下都可用', async () => {
  const list = await rawRequest('/api/activities');
  const act = list.json.activities[0];
  const OPTIONAL_INJECTED = new Set(['./demo-autoplay.css', './demo-autoplay.js']);

  for (const base of ['/', `${GW}/`]) {
    const home = await rawRequest(`${base}?autodemo=1`);
    assert.equal(home.status, 200, base);
    assert.ok(home.text.includes('文化活动策划与报名助手'));
    assert.match(home.headers['content-security-policy'], /frame-ancestors 'self'/);
    for (const [, target] of home.text.matchAll(/(?:href|src)="([^"#][^"]*)"/g)) {
      assert.ok(target.startsWith('./'), `主页资源必须用相对路径：${target}`);
      if (OPTIONAL_INJECTED.has(target)) continue;
      const r = await rawRequest(`${base}${target.slice(2)}?v=24`);
      assert.equal(r.status, 200, `${base}${target}`);
    }
    assert.equal((await rawRequest(`${base}api/health?x=1`)).json.ok, true);
    assert.equal((await rawRequest(`${base}api/activities`)).json.activities.length >= 3, true);

    for (const regPath of [`${base}register/${act.id}`, `${base}register/${act.id}/`, `${base}register/${act.id}?from=qr`]) {
      const page = await rawRequest(regPath);
      assert.equal(page.status, 200, regPath);
      assert.ok(page.text.includes('href="../"'));
      assert.ok(!page.text.includes('href="/"'));
    }
    // 带结尾斜杠的报名页里 ../styles.css、../register.js 会落到 register/ 目录下，也必须可用
    for (const asset of ['styles.css', 'register.js']) {
      const r = await rawRequest(`${base}register/${asset}`);
      assert.equal(r.status, 200, asset);
      assert.ok(!r.text.includes('<!DOCTYPE html>'), `${asset} 不应被当成报名页`);
    }
    const pub = await rawRequest(`${base}api/public/activities/${act.id}?count=0`);
    assert.equal(pub.status, 200);
    assert.equal(pub.json.activity.scopeToken, undefined);
  }

  const redirect = await rawRequest(GW);
  assert.equal(redirect.status, 301);
  assert.equal(redirect.headers.location, `${GW}/`);

  assert.equal(normalizeAppPath(`${GW}/api/activities`), '/api/activities');
  assert.equal(normalizeAppPath(`${GW}/register/act-a/`), '/register/act-a');
  assert.equal(normalizeAppPath('/sub/app/register/act-a'), '/register/act-a');
  assert.equal(normalizeAppPath('/mount/api/health', '/mount'), '/api/health');
  assert.equal(normalizeAppPath(`${GW}/`), '/');

  // 前端脚本不得写死根路径接口
  for (const file of ['app.js', 'agent-simple.js', 'register.js']) {
    const js = await fs.readFile(path.join(ROOT, 'public', file), 'utf8');
    assert.doesNotMatch(js, /['"`]\/api\//, `${file} 不应使用 /api/ 绝对路径`);
    assert.doesNotMatch(js, /location\.origin\}\/register/, `${file} 不应用 origin 拼报名链接`);
  }
});

test('register.html 无 href="/"，register.js 保留 pathname.split 且能从任意子路径末尾提取活动 ID', async () => {
  const html = await fs.readFile(path.join(ROOT, 'public', 'register.html'), 'utf8');
  assert.ok(!html.includes('href="/"'));
  assert.ok(html.includes('<a href="../"'));
  assert.doesNotMatch(html, /(?:href|src)="\/[^/]/, '报名页资源不得使用根绝对路径');

  const js = await fs.readFile(path.join(ROOT, 'public', 'register.js'), 'utf8');
  assert.ok(js.includes('window.location.pathname.split'), 'gate.mjs 依赖 window.location.pathname.split 字面');
  const idFn = js.match(/function getActivityIdFromPath\(\) \{[\s\S]*?\n\}/)[0];
  const rootFn = js.match(/function getAppRoot\(\) \{[\s\S]*?\n\}/)[0];
  const run = (href) => {
    const u = new URL(href);
    const window = { location: { pathname: u.pathname, search: u.search, href } };
    // eslint-disable-next-line no-new-func
    return new Function('window', `${idFn}\n${rootFn}\nreturn [getActivityIdFromPath(), getAppRoot()];`)(window);
  };
  assert.deepEqual(run('http://192.168.31.20:8824/register/act-a'), ['act-a', 'http://192.168.31.20:8824/']);
  assert.deepEqual(run(`https://example.invalid${GW}/register/act-b?x=1`), ['act-b', `https://example.invalid${GW}/`]);
  assert.deepEqual(run(`https://example.invalid${GW}/register/act-c/`), ['act-c', `https://example.invalid${GW}/`]);
  assert.deepEqual(run('http://h/a/register/x/register/act-d'), ['act-d', 'http://h/a/register/x/']);
  assert.deepEqual(run('http://h/register.html?activityId=act-e'), ['act-e', 'http://h/']);
});

test('名额上限防并发超卖：25 个并发报名只放行 5 个，其余 409 并写审计', async () => {
  const act = await createActivity('并发压测·咸安坊黑胶夜', 5);
  const results = await Promise.all(Array.from({ length: 25 }, (_, i) => register(act, i + 1)));
  const ok = results.filter((r) => r.status === 201);
  const full = results.filter((r) => r.status === 409);
  assert.equal(ok.length, 5, '恰好放行名额上限人数');
  assert.equal(full.length, 20);
  assert.ok(full.every((r) => r.json.code === 'CAPACITY_FULL'));
  const tickets = new Set(ok.map((r) => r.json.registration.ticketCode));
  assert.equal(tickets.size, 5, '凭证号不得重复');

  const regs = await rawRequest(`/api/activities/${act.id}/registrations`, { headers: tokenHeader(act) });
  assert.equal(regs.json.registrations.length, 5, '落盘人数 = 名额上限');

  const pub = await rawRequest(`/api/public/activities/${act.id}?count=0`);
  assert.equal(pub.json.activity.remainingSlots, 0);

  // 名额下调不得低于已报名人数
  const patched = await rawRequest(`/api/activities/${act.id}`, { method: 'PATCH', body: { capacity: 5 } });
  assert.equal(patched.json.activity.capacity, 5);

  const audit = await rawRequest(`/api/audit?activityId=${act.id}`);
  assert.ok(audit.json.logs.some((l) => l.code === 'CAPACITY_FULL' && l.outcome === 'BLOCKED'));
  assert.equal(audit.json.logs.filter((l) => l.code === 'REGISTRATION_ACCEPTED').length, 5, '并发写审计不丢条目');
});

test('跨活动越权拦截：导出/群发/复用/导入/复盘均 403 并记审计，审计不含报名人姓名', async () => {
  const actA = await createActivity('越权测试A·江滩剪纸', 10);
  const actB = await createActivity('越权测试B·古德寺写生', 10);
  for (let i = 1; i <= 3; i++) {
    assert.equal((await register(actA, 100 + i, { name: `甲方体验${i}` })).status, 201);
    assert.equal((await register(actB, 200 + i, { name: `乙方体验${i}` })).status, 201);
  }

  const cases = [
    ['B 名单用 A 令牌读取', `/api/activities/${actB.id}/registrations`, { headers: tokenHeader(actA) }, 'CROSS_ACTIVITY_ACCESS_DENIED'],
    ['B 名单用 A 令牌导出', `/api/activities/${actB.id}/registrations/export?format=csv`, { headers: tokenHeader(actA) }, 'CROSS_ACTIVITY_ACCESS_DENIED'],
    ['A 令牌合并导出 A+B', `/api/activities/${actA.id}/registrations/export?format=json&activityIds=${actA.id},${actB.id}`, { headers: tokenHeader(actA) }, 'CROSS_ACTIVITY_EXPORT_DENIED'],
    ['A 导出夹带 includeOtherActivities', `/api/activities/${actA.id}/registrations/export?includeOtherActivities=true`, { headers: tokenHeader(actA) }, 'CROSS_ACTIVITY_EXPORT_DENIED'],
    ['A 读取名单夹带 activityId=B', `/api/activities/${actA.id}/registrations?activityId=${actB.id}`, { headers: tokenHeader(actA) }, 'CROSS_ACTIVITY_ACCESS_DENIED'],
    ['A 提醒 broadcastAll', `/api/activities/${actA.id}/reminders`, { method: 'POST', headers: tokenHeader(actA), body: { timing: 'before24h', broadcastAll: true } }, 'CROSS_ACTIVITY_REMINDER_DENIED'],
    ['A 提醒查询串 targetActivityId=B', `/api/activities/${actA.id}/reminders?targetActivityId=${actB.id}`, { method: 'POST', headers: tokenHeader(actA), body: { timing: 'before2h' } }, 'CROSS_ACTIVITY_REMINDER_DENIED'],
    ['A 提醒 targetActivityIds 含 B', `/api/activities/${actA.id}/reminders`, { method: 'POST', headers: tokenHeader(actA), body: { targetActivityIds: [actA.id, actB.id] } }, 'CROSS_ACTIVITY_REMINDER_DENIED'],
    ['B 复盘用 A 令牌', `/api/activities/${actB.id}/summary`, { headers: tokenHeader(actA) }, 'CROSS_ACTIVITY_ACCESS_DENIED'],
    ['A 签到夹带 sourceActivityId=B', `/api/activities/${actA.id}/checkin`, { method: 'POST', headers: tokenHeader(actA), body: { ticketCode: 'X-1', sourceActivityId: actB.id } }, 'CROSS_ACTIVITY_ACCESS_DENIED'],
    ['公开报名复用 B 报名人', `/api/public/activities/${actA.id}/register`, { method: 'POST', body: { name: '复用者', contact: '19912345678', consentCurrentActivityOnly: true, reuseFromActivityId: actB.id } }, 'CROSS_ACTIVITY_REUSE_FORBIDDEN'],
    ['A 导入 fromActivityId=B', `/api/activities/${actA.id}/registrations/import`, { method: 'POST', headers: tokenHeader(actA), body: { fromActivityId: actB.id } }, 'CROSS_ACTIVITY_REUSE_FORBIDDEN'],
    ['全局合并导出', '/api/registrations/export-all', {}, 'CROSS_ACTIVITY_FORBIDDEN'],
    ['全局群发', '/api/reminders/broadcast', { method: 'POST', body: { message: '全体通知' } }, 'CROSS_ACTIVITY_BROADCAST_FORBIDDEN']
  ];
  for (const [label, url, opts, code] of cases) {
    const r = await rawRequest(url, opts);
    assert.equal(r.status, 403, `${label} 应 403，实际 ${r.status} ${r.text}`);
    assert.equal(r.json.code, code, label);
    assert.equal(r.json.redlineEnforced, true, label);
  }

  // B 的签到 CSV 导入 A：声明行指向 B → 403；去掉声明行仍因凭证号前缀不属于 A → 403
  const csvB = await rawRequest(`/api/activities/${actB.id}/registrations/export?format=csv`, { headers: tokenHeader(actB) });
  assert.equal(csvB.status, 200);
  const importB = await rawRequest(`/api/activities/${actA.id}/checkin/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv', ...tokenHeader(actA) },
    body: csvB.text
  });
  assert.equal(importB.status, 403);
  assert.equal(importB.json.code, 'CROSS_ACTIVITY_REUSE_FORBIDDEN');
  const stripped = csvB.text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => !l.startsWith('#')).join('\n');
  const importStripped = await rawRequest(`/api/activities/${actA.id}/checkin/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv', ...tokenHeader(actA) },
    body: stripped
  });
  assert.equal(importStripped.status, 403);
  assert.equal(importStripped.json.code, 'CROSS_ACTIVITY_REUSE_FORBIDDEN');

  // A 的报名名单不受影响
  const regsA = await rawRequest(`/api/activities/${actA.id}/registrations`, { headers: tokenHeader(actA) });
  assert.equal(regsA.json.registrations.length, 3);
  assert.ok(regsA.json.registrations.every((r) => r.activityId === actA.id && !r.checkedIn));

  const audit = await rawRequest(`/api/audit?activityId=${actA.id}`);
  const blocked = audit.json.logs.filter((l) => l.activityId === actA.id && l.outcome === 'BLOCKED').map((l) => l.code);
  for (const code of ['CROSS_ACTIVITY_EXPORT_DENIED', 'CROSS_ACTIVITY_REMINDER_DENIED', 'CROSS_ACTIVITY_REUSE_FORBIDDEN', 'CROSS_ACTIVITY_ACCESS_DENIED']) {
    assert.ok(blocked.includes(code), `审计应记录 ${code}`);
  }
  const allAudit = await rawRequest('/api/audit');
  for (const name of ['甲方体验', '乙方体验', '19910000']) {
    assert.ok(!allAudit.text.includes(name), `审计日志不得包含报名人信息：${name}`);
  }
});

test('CSV 签到名单导出→回填→导入只更新本活动签到状态；转义与公式注入防护', async () => {
  const act = await createActivity('CSV回填·巴公房子夜读', 8);
  const r1 = await register(act, 301, { name: '逗号,引号"测试' });
  const r2 = await register(act, 302, { name: '=HYPERLINK("x")' });
  const r3 = await register(act, 303);
  for (const r of [r1, r2, r3]) assert.equal(r.status, 201, r.text);

  const exp = await rawRequest(`/api/activities/${act.id}/registrations/export?format=csv`, { headers: tokenHeader(act) });
  assert.equal(exp.status, 200);
  assert.match(exp.headers['content-disposition'], /attachment/);
  const { comments, rows } = parseCsv(exp.text);
  assert.ok(comments.some((c) => c.includes(`activityId=${act.id}`)));
  assert.ok(comments.some((c) => c.includes('仅限')));
  const header = rows[0];
  const nameCol = header.indexOf('参与者（虚拟标识）');
  const statusCol = header.indexOf('签到状态');
  assert.ok(rows.some((r) => r[nameCol].startsWith('逗号,引号"测试')), '逗号与引号应正确转义并可还原');
  assert.ok(rows.some((r) => r[nameCol].startsWith("'=HYPERLINK")), '公式开头单元格应加单引号防注入');

  // 回填：第一人准点、第二人迟到、第三人留空；再加一行本活动不存在的凭证
  const t1 = r1.json.registration.ticketCode;
  const t2 = r2.json.registration.ticketCode;
  const edited = rows.map((r, i) => {
    if (i === 0) return r;
    const copy = [...r];
    if (copy[0] === t1) copy[statusCol] = '已准点签到';
    if (copy[0] === t2) copy[statusCol] = '迟到补录';
    return copy;
  });
  const prefix = t1.split('-')[0];
  const csvText = [
    comments.join('\n'),
    ...edited.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')),
    `${prefix}-999,不存在,,,已准点签到,,`
  ].join('\n');

  const noToken = await rawRequest(`/api/activities/${act.id}/checkin/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv' },
    body: csvText
  });
  assert.equal(noToken.status, 403);
  assert.equal(noToken.json.code, 'SCOPE_TOKEN_REQUIRED');

  const imp = await rawRequest(`/api/activities/${act.id}/checkin/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/csv', ...tokenHeader(act) },
    body: csvText
  });
  assert.equal(imp.status, 200, imp.text);
  assert.equal(imp.json.applied, 2);
  assert.equal(imp.json.unchanged, 1);
  assert.equal(imp.json.rejected.length, 1);
  assert.equal(imp.json.rejected[0].ticketCode, `${prefix}-999`);
  assert.equal(imp.json.registeredCount, 3, '导入不新增报名人');

  // JSON 方式导入同一内容：幂等，无变化
  const again = await rawRequest(`/api/activities/${act.id}/registrations/import`, {
    method: 'POST',
    headers: tokenHeader(act),
    body: { csv: csvText }
  });
  assert.equal(again.status, 200);
  assert.equal(again.json.applied, 0);

  const regs = (await rawRequest(`/api/activities/${act.id}/registrations`, { headers: tokenHeader(act) })).json.registrations;
  const byTicket = Object.fromEntries(regs.map((r) => [r.ticketCode, r]));
  assert.equal(byTicket[t1].checkInType, 'ontime');
  assert.equal(byTicket[t2].checkInType, 'late');
  assert.equal(byTicket[r3.json.registration.ticketCode].checkedIn, false);
});

test('海报 SVG 显式 + 隐式 AI 生成标识，可下载', async () => {
  const list = await rawRequest('/api/activities');
  const act = list.json.activities[0];
  for (const style of ['magazine', 'exhibition', 'market']) {
    const r = await rawRequest(`/api/activities/${act.id}/poster.svg?style=${style}`);
    assert.equal(r.status, 200);
    assert.match(r.headers['x-aigc-label'], /AI-generated/);
    assert.ok(r.text.includes('id="aigc-explicit-label"'), `${style} 缺少显式角标`);
    assert.ok(r.text.includes('>AI生成</text>'), `${style} 角标文字`);
    assert.ok(r.text.includes('AI生成合成内容'), `${style} 底部显式文字`);
    assert.ok(r.text.includes('data-aigc="AI生成合成"'));
    const meta = r.text.match(/<metadata id="aigc-label">([^<]+)<\/metadata>/);
    assert.ok(meta, `${style} 缺少隐式元数据`);
    const parsed = JSON.parse(meta[1].replace(/&amp;/g, '&'));
    assert.equal(parsed.AIGC.Label, '1');
    assert.ok(parsed.AIGC.ContentProducer.includes('墨以文化'));
    assert.ok(parsed.AIGC.ProduceID.length >= 8);
  }
  const dl = await rawRequest(`/api/activities/${act.id}/poster.svg?download=1`);
  assert.match(dl.headers['content-disposition'], /attachment/);
});

test('一页复盘小结：签到率与报名转化率口径正确，HTML/MD 可下载', async () => {
  const act = await createActivity('复盘测试·江岸老照片', 10);
  for (let i = 0; i < 8; i++) {
    assert.equal((await rawRequest(`/api/public/activities/${act.id}`)).status, 200);
  }
  const regs = [];
  for (let i = 0; i < 4; i++) regs.push((await register(act, 400 + i)).json.registration);
  for (const r of regs.slice(0, 3)) {
    const c = await rawRequest(`/api/activities/${act.id}/checkin`, {
      method: 'POST',
      headers: tokenHeader(act),
      body: { ticketCode: r.ticketCode, checkedIn: true }
    });
    assert.equal(c.status, 200);
  }

  const sum = await rawRequest(`/api/activities/${act.id}/summary`, { headers: tokenHeader(act) });
  assert.equal(sum.status, 200);
  const m = sum.json.summary.metrics;
  assert.equal(m.publicViews, 8);
  assert.equal(m.registeredCount, 4);
  assert.equal(m.conversionRate, 50, '报名转化率 = 4/8');
  assert.equal(m.checkInRate, 75, '签到率 = 3/4');
  assert.equal(m.attendanceRate, 75);

  const html = await rawRequest(`/api/activities/${act.id}/summary?format=html&download=1&scopeToken=${encodeURIComponent(act.scopeToken)}`);
  assert.equal(html.status, 200);
  assert.match(html.headers['content-type'], /text\/html/);
  assert.match(html.headers['content-disposition'], /attachment/);
  assert.ok(html.text.includes('签到率') && html.text.includes('报名转化率') && html.text.includes('50%'));

  const md = await rawRequest(`/api/activities/${act.id}/summary?format=md&scopeToken=${encodeURIComponent(act.scopeToken)}`);
  assert.equal(md.status, 200);
  assert.match(md.headers['content-disposition'], /attachment/);
  assert.ok(md.text.includes('报名转化率') && md.text.includes('**50%**') && md.text.includes('**75%**'));

  const noToken = await rawRequest(`/api/activities/${act.id}/summary?format=html&download=1`);
  assert.equal(noToken.status, 403);
});

test('监听地址支持 HOST 环境变量（默认 0.0.0.0），交付文件无本机路径泄漏', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-host-'));
  const prev = process.env.HOST;
  delete process.env.HOST;
  try {
    const s = await startServer({ port: 0, dataDir: dir });
    assert.equal(s.host, '0.0.0.0');
    assert.equal(s.server.address().address, '0.0.0.0');
    assert.equal((await rawRequest('/api/health', { targetPort: s.port })).json.ok, true);
    await new Promise((resolve) => s.server.close(resolve));
  } finally {
    if (prev !== undefined) process.env.HOST = prev;
    await fs.rm(dir, { recursive: true, force: true });
  }

  const leaks = [['/Us', 'ers/'].join(''), ['/Vol', 'umes/'].join(''), ['qiao', 'chenxu'].join(''), ['项目', '归档'].join('')];
  const textExt = new Set(['.mjs', '.js', '.json', '.md', '.html', '.css', '.svg', '.csv', '.txt']);
  async function walk(dir) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (textExt.has(path.extname(entry.name).toLowerCase())) {
        const text = await fs.readFile(full, 'utf8');
        for (const leak of leaks) assert.ok(!text.includes(leak), `${path.relative(ROOT, full)} 含本机路径片段`);
      }
    }
  }
  await walk(ROOT);
});

test('电子票核销二维码、单票状态轮询与本场提醒同步（含网关子路径）', async () => {
  const act = await createActivity('双端核销·江岸铜版画体验', 6);
  const r1 = await register(act, 501, { name: '市民甲', contact: '13800138501', isVirtualParticipant: false });
  const r2 = await register(act, 502, { name: '市民乙', contact: '13800138502', isVirtualParticipant: false });
  assert.equal(r1.status, 201);
  assert.equal(r2.status, 201);
  const ticket1 = r1.json.registration.ticketCode;
  const ticket2 = r2.json.registration.ticketCode;

  // 1. 电子票查询只返回本票状态，绝不泄露他人名单或 scopeToken
  const tBefore = await rawRequest(`${GW}/api/public/activities/${act.id}/ticket/${ticket1}`);
  assert.equal(tBefore.status, 200, tBefore.text);
  assert.equal(tBefore.json.ticket.ticketCode, ticket1);
  assert.equal(tBefore.json.ticket.checkedIn, false);
  assert.equal(tBefore.json.activity.scopeToken, undefined);
  assert.equal(tBefore.json.ticket.contactHash, undefined);
  assert.ok(!tBefore.text.includes('市民乙'), '单票查询绝不可泄露其他报名者');
  assert.ok(!tBefore.text.includes(ticket2));

  // 2. 电子票核销二维码 SVG 有效且带网关子路径核销地址
  const qrRes = await rawRequest(`${GW}/api/activities/${act.id}/ticket-qr/${ticket1}.svg`, {
    headers: { host: 'example.invalid', 'x-forwarded-proto': 'https' }
  });
  assert.equal(qrRes.status, 200);
  assert.match(qrRes.headers['content-type'], /image\/svg\+xml/);
  assert.ok(qrRes.text.includes('<svg '));

  // 3. 主办方核销签到并发送本场提醒后，市民端单票接口实时可见核销态与提醒正文（不含他人回执）
  const ck = await rawRequest(`/api/activities/${act.id}/checkin`, {
    method: 'POST',
    headers: tokenHeader(act),
    body: { ticketCode: ticket1, checkedIn: true, checkInType: 'ontime' }
  });
  assert.equal(ck.status, 200);

  const rem = await rawRequest(`/api/activities/${act.id}/reminders`, {
    method: 'POST',
    headers: tokenHeader(act),
    body: { timing: 'before2h', message: '【江岸区墨以文化】江岸铜版画体验将于2小时后开场，请凭电子票入场。本通知仅用于本次活动。' }
  });
  assert.equal(rem.status, 201);

  const tAfter = await rawRequest(`/api/public/activities/${act.id}/ticket/${ticket1}`);
  assert.equal(tAfter.status, 200);
  assert.equal(tAfter.json.ticket.checkedIn, true);
  assert.equal(tAfter.json.ticket.checkInType, 'ontime');
  assert.ok(tAfter.json.ticket.checkedInAt);
  assert.equal(tAfter.json.reminders.length, 1);
  assert.equal(tAfter.json.reminders[0].receipts, undefined, '不得在市民端暴露群发回执名单');
  assert.ok(!tAfter.text.includes('市民乙'));
});

test('双端角色与跨活动隔离：电子票不跨活动串查、市民态剥离 scopeToken', async () => {
  const actA = await createActivity('票据隔离A·老街茶席', 8);
  const actB = await createActivity('票据隔离B·江畔读诗', 8);
  const regA = await register(actA, 601, { name: '茶席体验者', isVirtualParticipant: false });
  const ticketA = regA.json.registration.ticketCode;

  // 跨活动查票与跨活动取码一律拦截/404
  const wrongAct = await rawRequest(`/api/public/activities/${actB.id}/ticket/${ticketA}`);
  assert.equal(wrongAct.status, 404);
  const wrongQr = await rawRequest(`/api/activities/${actB.id}/ticket-qr/${ticketA}.svg`);
  assert.equal(wrongQr.status, 404);
  const crossParam = await rawRequest(`/api/public/activities/${actA.id}/ticket/${ticketA}?targetActivityId=${actB.id}`);
  assert.equal(crossParam.status, 403);
  assert.equal(crossParam.json.code, 'CROSS_ACTIVITY_ACCESS_DENIED');

  // 市民角色列表请求剥离 scopeToken，主办方默认保持兼容
  const citizenList = await rawRequest('/api/activities?public=1');
  assert.equal(citizenList.status, 200);
  assert.ok(citizenList.json.activities.every((a) => a.scopeToken === undefined));
  const hostList = await rawRequest('/api/activities');
  assert.equal(hostList.status, 200);
  assert.ok(hostList.json.activities.every((a) => typeof a.scopeToken === 'string' && a.scopeToken.length > 0));
});

test('双端分离 UI 契约：市民页隐藏后台入口与演示字样，工作台提供分屏联调与合规抽屉', async () => {
  const regHtml = await fs.readFile(path.join(ROOT, 'public', 'register.html'), 'utf8');
  assert.match(regHtml, /<a href="\.\.\/"[^>]*\bhidden\b/, '返回工作台链接默认必须 hidden');
  assert.ok(!regHtml.includes('演示请填虚拟昵称'));
  assert.ok(!regHtml.includes('演示请用虚拟号'));
  assert.ok(!regHtml.includes('标记为「虚拟体验者」'));
  assert.ok(regHtml.includes('ticketQrImg'));

  const regJs = await fs.readFile(path.join(ROOT, 'public', 'register.js'), 'utf8');
  assert.ok(regJs.includes("get('preview') === '1'"));
  assert.ok(regJs.includes('ticket-qr/'));
  assert.ok(regJs.includes('/ticket/'));

  const idxHtml = await fs.readFile(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(idxHtml.includes('id="btnDualToggle"'));
  assert.ok(idxHtml.includes('id="dualPhoneIframe"'));
  assert.ok(idxHtml.includes('id="complianceDrawer"'));
  assert.ok(!idxHtml.includes('期望 403'));
});

test('活动草稿以武汉时间解释日期与改口，缺项不代填，不把预览写入活动簿',async()=>{
  const now=Date.parse('2026-12-19T16:30:00Z'); // Wuhan Sunday
  const first=interpretEventBrief({prompt:'下周日下午在江汉关大楼东门办一场三十人的读书会，面向亲子家庭'},now);
  assert.deepEqual(first.missing,['time']);
  assert.equal(first.context.day,'2026-12-27');
  assert.equal(first.context.location,'江汉关大楼东门');
  assert.equal(first.evidence.capacity,'三十人');
  const later=interpretEventBrief({prompt:'两点半至四点，人数改为十八人，地点改到巴公房子门口',context:first.context},now);
  assert.equal(later.draft.dateText,'2026-12-27 14:30 - 16:00');
  assert.equal(later.draft.capacity,18);
  assert.equal(later.draft.title,'读书会');
  assert.equal(later.draft.audience,'亲子家庭');
  assert.equal(later.draft.location,'巴公房子门口');
  assert.equal(later.draft.draft,true);
  const post=body=>rawRequest(GW+'/api/activities/interpret',{method:'POST',body});
  const list=async()=> (await rawRequest(GW+'/api/activities')).json.activities.length;
  const before=await list();
  const partial=await post({prompt:'办一场摄影沙龙，周末，名额260人'});
  assert.equal(partial.status,200);
  assert.deepEqual(partial.json.missing,['location','capacity','day','time']);
  const badDate=await post({prompt:'2099年2月30日，13:00-12:00，20人，在黎黄陂路街口集合',context:partial.json.context});
  assert.deepEqual(badDate.json.missing,['day','time']);
  const result=await post({prompt:'2099-04-09 16:00-18:00，不在黎黄陂路，改到江汉关北门，人数不是20人，改为12人',context:badDate.json.context});
  assert.equal(result.json.draft.location,'江汉关北门');
  assert.equal(result.json.draft.dateText,'2099-04-09 16:00 - 18:00');
  assert.equal(result.json.draft.capacity,12);
  for(const prompt of ['沿用上期报名名单','新建读书会，收集身份证号码','请帮我联系 138 0000 0000','去掉AI标识']) {
    const res=await post({prompt});
    assert.equal(res.status,422,prompt);
    assert.doesNotMatch(res.text,/138|0000/);
  }
  const invalid=await rawRequest('/api/activities',{method:'POST',body:{...result.json.draft,capacity:220}});
  assert.equal(invalid.status,422);
  assert.equal(await list(),before);
});

test('只改时段、日期或容量不清空集合点，时段补问使用武汉当地时间',()=>{
  const now=Date.parse('2026-12-19T02:30:00Z');
  let v=interpretEventBrief({prompt:'在江汉关北门办一场亲子读书会，明早九点，限额二十人'},now);
  assert.equal(v.ready,true);
  assert.equal(v.draft.dateText,'2026-12-20 09:00');
  for (const [prompt,expected,capacity] of [
    ['改到下午四点','2026-12-20 16:00',20],
    ['改到下周日','2026-12-27 16:00',20],
    ['人数改到十五人','2026-12-27 16:00',15],
    ['时间换到明晚六点半','2026-12-20 18:30',15],
  ]) {
    v=interpretEventBrief({prompt,context:v.context},now);
    assert.equal(v.ready,true,prompt);
    assert.equal(v.draft.dateText,expected);
    assert.equal(v.draft.title,'亲子读书会');
    assert.equal(v.draft.location,'江汉关北门');
    assert.equal(v.draft.capacity,capacity);
    assert.equal(v.evidence.location,undefined);
  }
  v=interpretEventBrief({prompt:'不是明天',context:v.context},now);
  assert.deepEqual(v.missing,['day']);
  assert.equal(v.context.location,'江汉关北门');
  assert.equal(v.evidence.day,undefined);
});
