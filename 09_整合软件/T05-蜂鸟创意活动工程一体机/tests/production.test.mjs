import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { listen, fetch, connection } from './http.mjs';
import { createAppServer } from '../server.mjs';
import { encodePNG } from '../lib/t05/png.mjs';
import { parseFlexibleCsv, defaults } from '../lib/prepress/table.mjs';
import { makePdf } from '../lib/prepress/index.mjs';
import { decodeAsset, MAX_ASSET } from '../lib/t05/assets.mjs';
import { auditQuote } from '../lib/t05/quote.mjs';
import * as D from '../src/design.js';
import { books } from '../src/books.js';
import { zipSync, strToU8 } from '../src/zip.js';

const admin = { authorization: 'Bearer test-admin' };
const api = '/api/t05/', projects = '/api/projects', proposals = '/api/proposals';
const checkins = api + 'checkins', tasks = api + 'crew/tasks', print = api + 'prepress/';
const price = api + 'baseline', project = api + 'project', ent = '/api/enterprise/';
const text = '下周三武汉天地中庭办 150 人新品快闪，场地 14x10 米，预算 2.5 万，要主背景、打卡墙、4 张展陈桌、茶歇台和暖光串灯';
const item = { code: 'C01', mode: 'count', name: '主持', unit: '场', unitCents: 55678 };
const sheet = '编号,物料,宽mm,高mm,出血mm,安全mm,材质,工艺,最低DPI,数量\nHN-31,专属背板,300,200,3,5,纸板,印刷,150,5\n';
const image = encodePNG({ width: 160, height: 120, data: new Uint8Array(160 * 120 * 3) });
const photo = 'data:image/png;base64,' + image.toString('base64');
const svg = '<svg viewBox="0 0 300 200"><rect width="300" height="200" fill="#dfdfdf"/></svg>';
const sign = { signerName: '代表甲', company: '样例单位', proposalVersion: 1 };

async function fixture(t, opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't05-prod-'));
  let server, base, kit;
  const env = { ENTERPRISE_LOCK: '1', ENTERPRISE_API_TOKEN: 'test-admin', SAIG_AI_OFFLINE: '1', ...opts };
  const close = () => new Promise(resolve => server.close(resolve));
  async function restart() {
    if (server) await close();
    ({ server, enterpriseKit: kit } = createAppServer({ dataDir: dir, env }));
    base = await listen(server);
  }
  await restart();
  t.after(async () => { await close(); fs.rmSync(dir, { force: true, recursive: true }); });
  async function request(route, body, status = 200, headers = admin, method = body === undefined ? 'GET' : 'POST', signal) {
    const raw = Buffer.isBuffer(body) || typeof body === 'string';
    const res = await fetch(base + route, { method, headers: { ...(!raw && body !== undefined && { 'content-type': 'application/json' }), ...headers },
      body: raw ? body : JSON.stringify(body), signal });
    if (res.status !== status) assert.fail(method + ' ' + route + ' expected ' + status + ' got ' + res.status + ' ' + (await res.text()).slice(0,200));
    return res;
  }
  async function j(...args) { return (await request(...args)).json(); }
  const put = (url, body, status) => j(url, body, status, admin, 'PUT');
  const del = (url, status, headers) => j(url, undefined, status, headers, 'DELETE');
  async function staff(role) {
    await j(ent + 'staff', { id: role, name: role, role, pin: '1234' });
    const result = await j(ent + 'login', { id: role, pin: '1234' }, 200, {});
    return { authorization: 'Bearer ' + result.token };
  }
  return { j, put, del, request, restart, dir, staff, kit };
}

test('新建项目元数据、空内容、品牌白名单与两种反代前缀', async t => {
  const { j, request, put, restart } = await fixture(t, { PUBLIC_BASE_PATH: '/portal/t05/' });
  const brand = { brandName: '样例创意', contactPhone: '00000000', accentColor: '#285a41', address: '样例地址' };
  await put(ent + 'config', brand);
  const meta = { name: '测试快闪', eventType: '快闪', people: 150, budget: '25000', status: '准备', notes: '需复尺' };
  const { project: m } = await j(projects, meta);
  await restart();
  const data = await j('/portal/t05' + project);
  assert.equal(data.project, null);
  assert.equal(data.projectId, m.id);
  assert.equal(data.projectMeta.latestSignoff, null);
  for (const [k,v] of Object.entries(meta)) assert.equal(data.projectMeta[k], v);
  assert.equal(data.enterprise.commercialMode, true);
  assert.equal(data.enterprise.brand.contactPhone, brand.contactPhone);
  assert.equal(data.baseline.isCustom, false);
  assert.doesNotMatch(JSON.stringify(data), /test-admin|pinHash|apiKey/);
  const lan = await j('/api/lan-info');
  assert.ok(lan.clientUrl.includes('/portal/t05/client.html?id=' + data.proposalId));
  const headers = { ...admin, 'x-forwarded-prefix': '/events/room/', 'x-forwarded-proto': 'https' };
  const proxy = await j('/events/room/api/lan-info', undefined, 200, headers);
  assert.ok(proxy.crewUrl.startsWith('https:') && proxy.crewUrl.endsWith('/events/room/crew.html?project=' + m.id));
  for (const name of ['crew', 'crew.html', 'client.html']) {
    const res = await request('/events/room/' + name, undefined, 200, headers);
    assert.match(res.headers.get('content-security-policy'), /script-src 'self'/);
    const html = await res.text();
    if (name.startsWith('crew')) assert.match(html, /qr-scanner\.js/);
    else assert.match(html, /电子确认回执/);
  }
});

test('价库按编码合并、无效变更整批拒绝，微信需求继承价库并贯穿非标计价、审单和 Excel', async t => {
  const { j, put, del, restart } = await fixture(t);
  const old = await j(price + '.json');
  const m = { ...old.prices.find(p => p.code === 'M01'), unitCents: 11500 };
  const area = { code: 'X01', mode: 'area', name: '异形木作', unit: '㎡', unitCents: 12033 };
  const body = { taxRate: 9, prices: [m, item, area] };
  const result = await put(price, body);
  assert.equal(result.count, old.prices.length + 2);
  await restart();
  for (const invalid of [{ taxRate: 101 }, { prices: [item,item] }, { prices: [{ ...item, unitCents: 2.4 }] },
    { prices: [{ ...m, mode: 'count' }] }, { prices: [{ ...item, name: '=X' }] }, { prices: [] }])
    await put(price, { ...body, ...invalid }, 422);
  const saved = await j(price + '.json');
  assert.equal(saved.isCustom, true);
  assert.deepEqual(saved.prices, result.prices);
  assert.deepEqual((await j(project)).baseline.prices, result.prices);
  await j('/api/ai/brief', { text: '   ' }, 400);
  const { brief, scene, model_source } = await j('/api/ai/brief', { text });
  assert.equal(model_source, 'local-reasoning-engine');
  assert.deepEqual([brief.venue, brief.w, brief.d, brief.people, brief.budget, brief.lighting],
    ['武汉天地中庭', 14, 10, 150, 25000, 'warm']);
  assert.match(brief.title, /新品快闪/);
  assert.equal(D.countType(scene, 'table'), 4);
  for (const type of ['back','arch','refreshment','fairylight']) assert.ok(D.countType(scene, type));
  assert.deepEqual(D.errors(scene), []);
  assert.equal(scene.taxRate, 9);
  assert.equal(D.bill(scene).rows.find(r => r.material === 'M01').unitCents, m.unitCents);
  const before = D.bill(scene);
  scene.extraItems = [{ code: 'C01', qty: 2 }, { id: 'Q02', material: 'X01', length: 2, width: 1.5, qty: 3 },
    { name: '摄影', mode: 'count', qty: 1, unitCents: 38888, code: 'Q03' }];
  const b = D.bill(scene), draft = D.quoteDraft(scene);
  const delta = 2 * item.unitCents + 9 * area.unitCents + 38888;
  assert.equal(b.subtotalCents - before.subtotalCents, delta);
  assert.equal(D.categoriesOf(b).find(c => c.code === 'X').amountCents, delta);
  assert.equal(draft.rows.find(r => r.id === 'Q02').area, 9);
  assert.ok(auditQuote(D.auditBase(scene), draft).ok);
  draft.rows.at(-2).unitCents = 3;
  const audit = await j(api + 'quote-audit', { scene, draft });
  assert.equal(audit.fixed.rows.find(r => r.id === 'Q02').unitCents, area.unitCents);
  const checked = await j(api + 'quote-audit', { scene, draft: audit.fixed });
  assert.ok(checked.ok);
  assert.equal(checked.computed.totalCents, b.totalCents);
  const xlsx = books({ ...b, title: '新品快闪（仅示例价目）' }, zipSync, strToU8,
    { brandName: '样例公司', contactPhone: '000123', isOfficial: true });
  for (const file of Object.values(xlsx)) {
    const xml = Buffer.from(file).toString();
    assert.match(xml, /样例公司/);
    assert.match(xml, /000123/);
    assert.doesNotMatch(xml, /仅示例价目/);
  }
  for (const name of ['design.js','books.js']) assert.deepEqual(fs.readFileSync(new URL('../src/' + name, import.meta.url)), fs.readFileSync(new URL('../public/app/' + name, import.meta.url)));
  await del(price);
  assert.deepEqual(await j(price + '.json'), old);
});

test('外部报价表保留错误数字、大写和带逗号的名称，支持中英文、分与元', async t => {
  const { j } = await fixture(t);
  const url = api + 'quote-import';
  const scene = D.generate(D.fresh(0));
  await j(project, { project: { variants: [scene] } });
  const out = await j(url, { text: '编号\t名称\t计价\t长\t宽\t面积\t数量\t单价\t小计\t税率\t大写\nP01\t背板\t面积\t3\t2\t5\t1\t38.50\t190\t9%\t壹元整' });
  assert.equal(out.draft.rows[0].unitCents, 3850);
  assert.equal(out.draft.rows[0].subtotalCents, 19000);
  assert.equal(out.draft.rows[0].area, 5);
  assert.equal(out.draft.rows[0].material, scene.pt[0].material);
  assert.equal(out.draft.uppercase, '壹元整');
  assert.equal(out.draft.taxRate, 9);
  const { groups } = await j(api + 'quote-audit', { scene, draft: out.draft });
  assert.ok(groups.includes('大小写金额不一致') && groups.includes('面积或尺寸算错'));
  const imported = await j(url, { text: 'id,name,mode,qty,unitCents,subtotalCents\nA01,"客座,摄影",count,2,120000,240000' });
  assert.equal(imported.draft.rows[0].name, '客座,摄影');
  assert.equal(imported.draft.totalCents, 254400);
  assert.ok(imported.warnings.length);
  await j(url, { text: 'abc' }, 422);
});

test('模型优先顺序与离线隔离，模拟企业回调和本机套接字，不调用外网', async t => {
  const offline = await fixture(t);
  let calls = 0;
  const mock = async ({ prompt }) => {
    calls++;
    assert.doesNotMatch(prompt, /secret-photo/);
    return '{"reasoning":"建议复核入口净宽"}';
  };
  offline.kit.callEnterpriseAi = mock;
  await offline.j('/api/ai/brief', { text });
  await offline.j('/api/ai/think', {});
  assert.equal(calls, 0);
  const online = await fixture(t, { SAIG_AI_OFFLINE: '0' });
  online.kit.callEnterpriseAi = mock;
  for (const route of ['brief','judge','think','modify']) {
    const result = await online.j('/api/ai/' + route, { text, state: { photo: 'secret-photo' } });
    assert.equal(result.model_source, 'enterprise-byok');
  }
  assert.equal(calls, 4);
  online.kit.callEnterpriseAi = async () => { throw Error('断开'); };
  assert.equal((await online.j('/api/ai/modify', { text })).model_source, 'local-reasoning-engine');
  const receiver = http.createServer((req,res) => { req.resume(); res.end('{"model":"local-socket","reasoning":"复核通道"}'); });
  const original = http.request;
  t.mock.method(http, 'request', (url,...args) => url.socketPath === 'test-socket'
    ? original({ path: url.path, method: 'POST', createConnection: () => Object.assign(connection(receiver), { setTimeout() { return this; } }) }, ...args)
    : original(url,...args));
  const socket = await fixture(t, { SAIG_AI_OFFLINE: '0', SAIG_AI_SOCKET: 'test-socket' });
  socket.kit.callEnterpriseAi = mock;
  assert.equal((await socket.j('/api/ai/think', {})).model_source, 'local-socket');
  assert.equal(calls, 4);
});

test('锁权无凭据 401，已登录跨角色 403，分享令牌不能管理项目', async t => {
  const { j, staff, request, del } = await fixture(t);
  const crew = await staff('crew'), client = await staff('client');
  const share = projects + '/default/share-tokens';
  const assets = api + 'projects/default/assets';
  const keys = await j(share, {});
  for (const route of [price + '.json', print + 'state', tasks, checkins + '/events', checkins + '/img/photo', assets + '/img']) {
    await j(route, undefined, 401, {});
    await j(route, undefined, 403, client);
  }
  for (const route of [share, assets, api + 'quote-import', print + 'import-csv', '/api/ai/brief', checkins + '/bad/override']) {
    await j(route, {}, 401, {});
    await j(route, {}, 403, crew);
  }
  for (const route of [price, print + 'state']) {
    await request(route, {}, 401, {}, 'PUT');
    await request(route, {}, 403, crew, 'PUT');
  }
  for (const route of [price, checkins + '/bad']) {
    await del(route, 401, {});
    await del(route, 403, crew);
  }
  await j(tasks, undefined, 200, crew);
  await j(tasks + '?k=' + keys.clientToken, undefined, 401, {});
  await j(project, undefined, 401, { 'x-crew-token': keys.crewToken });
  await j(share, { rotate: true }, 401, { 'x-client-token': keys.clientToken });
  await j(proposals + '/P26-001/feedback', { action: 'approve' }, 401, { 'x-client-token': keys.crewToken });
  await j(projects + '/default/client-signoff', sign, 401, {});
});

test('跨项目令牌、轮换、白标、多方案允许字段与签收摘要校验', async t => {
  const { j, put, restart } = await fixture(t);
  await put(ent + 'config', { brandName: '设计事务所', contactPhone: '0100000', accentColor: '#883333' });
  const { project: a } = await j(projects, { name: '项目甲', clientName: '甲方内部信息' });
  const root = projects + '/' + a.id, share = root + '/share-tokens';
  const variants = ['A','B','C'].map((id,i) => ({ id, name: '方案 ' + id, totalCents: 10000 + i * 2000,
    renderImage: photo, mapImage: photo, themeName: '松绿', concept: '新品系列', highlights: ['入口导视'],
    internal: { secret: '隐藏字段' }, unitCents: 1, categories: [{ name: '搭建', percent: 100, unitCents: 20, formatted: { internal: 1 } }] }));
  const sent = await j(proposals, { title: '新品', variants, totalCents: 10000, internal: { unitCents: 20 } });
  const keys = await j(share, {});
  assert.equal(keys.proposalId, sent.id);
  assert.ok(keys.clientPath.includes(keys.clientToken) && keys.crewPath.includes(keys.crewToken));
  assert.notEqual(keys.clientToken, keys.crewToken);
  await restart();
  assert.deepEqual(await j(share, {}), keys);
  const client = { 'x-client-token': keys.clientToken };
  const path = proposals + '/' + sent.id;
  const view = await j(path + '/client', undefined, 200, client);
  assert.equal(view.brand.brandName, '设计事务所');
  assert.equal(view.proposal.variants.length, 3);
  assert.doesNotMatch(JSON.stringify(view), /internal|隐藏字段|unitCents|甲方内部信息|paymentQr/);
  const { project: b } = await j(projects, { name: '项目乙' });
  const other = await j(proposals, { totalCents: 22200 });
  await j(proposals + '/' + other.id + '/feedback', { action: 'approve' }, 401, client);
  await j(projects + '/' + b.id + '/client-signoff', sign, 401, client);
  await j(tasks + '?project=' + b.id + '&k=' + keys.crewToken, undefined, 401, {});
  await j(path + '/feedback?k=' + keys.clientToken, { comment: '改灯光', variantId: 'B' }, 200, {});
  const url = root + '/client-signoff';
  const body = { ...sign, proposalId: sent.id, variantId: 'B', totalCents: 12000 };
  await j(url, { ...body, updatedAt: view.proposal.updatedAt }, 409, client);
  await j(url, { ...body, totalCents: 10000 }, 409, client);
  await j(url, { ...body, variantId: 'D' }, 409, client);
  const { signoff } = await j(url, body, 200, client);
  assert.equal(signoff.totalCents, 12000);
  assert.equal(signoff.variantName, '方案 B');
  const approved = await j(path + '/feedback', { ...body, action: 'approve' }, 200, client);
  assert.equal(approved.status, 'approved');
  assert.equal(approved.event.feedback.variantId, 'B');
  const receipt = (await j(path + '/client', undefined, 200, client)).latestSignoff;
  assert.equal(receipt.sha256, signoff.sha256);
  assert.equal(receipt.signerName, sign.signerName);
  assert.equal((await j(path + '/client', undefined, 200, {})).latestSignoff, null);
  const backup = await j(ent + 'backup');
  const record = backup.data.workspaces.find(w => w.id === a.id).signoffs[0];
  assert.equal(createHash('sha256').update(JSON.stringify(record.order)).digest('hex'), receipt.sha256);
  assert.ok(!JSON.stringify(backup).includes(keys.clientToken));
  delete backup.sha256;
  record.signerName = '替换签署人';
  await j(ent + 'restore', backup, 422);
  const rotated = await j(share, { rotate: true });
  assert.notEqual(rotated.crewToken, keys.crewToken);
  await j(url, body, 401, client);
  await j(path + '/feedback', { comment: '旧链接' }, 401, client);
  await j(tasks + '?project=' + a.id + '&k=' + keys.crewToken, undefined, 401, {});
  await j(root + '/activate', {});
  assert.equal((await j(project)).projectMeta.latestSignoff.sha256, receipt.sha256);
});

async function events(request, url, headers, signal) {
  const res = await request(url, undefined, 200, headers, 'GET', signal);
  assert.match(res.headers.get('content-type'), /event-stream/);
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let buf = '';
  async function next(name) {
    while (!buf.includes('\n\n')) {
      const { done, value } = await reader.read();
      assert.equal(done, false);
      buf += decoder.decode(value, { stream: true });
    }
    const end = buf.indexOf('\n\n');
    const [event,data] = buf.slice(0,end).split('\n');
    buf = buf.slice(end + 2);
    assert.equal(event, 'event: ' + name);
    return JSON.parse(data.slice(6));
  }
  await next('connected');
  return () => next('checkin_updated');
}

test('施工点位脱敏，实拍有无参考图、跨项目读写、改判与删除均实时推送', { timeout: 7000 }, async t => {
  const { j, del, request } = await fixture(t);
  const { project: m } = await j(projects, { name: '搭建', clientName: '禁止下发', venue: '中庭', notes: '甲方隐私' });
  const scene = D.generate(D.fresh(2));
  const prod = D.inspectProduction(scene);
  await j(project, { project: { variants: [scene], active: 0 } });
  const keys = await j(projects + '/' + m.id + '/share-tokens', {});
  const crew = { 'x-crew-token': keys.crewToken };
  const suffix = '?project=' + m.id;
  const read = () => j(tasks + suffix, undefined, 200, crew);
  let result = await read();
  assert.equal(result.powerSpec, prod.needPower);
  assert.equal(result.summary.total, scene.pt.length);
  assert.doesNotMatch(JSON.stringify(result), /unitCents|totalCents|clientName|禁止下发|甲方隐私|budget|prices|taxRate/);
  const ctrl = new AbortController();
  try {
    const receive = await events(request, checkins + '/events' + suffix + '&k=' + keys.crewToken, {}, ctrl.signal);
    const desktop = await events(request, checkins + '/events', admin, ctrl.signal);
    await j(projects, { name: '临时切换' });
    const body = { pointId: 'P01', realPhoto: true, photo, manualStatus: 'done', note: '到场', operatorName: '师傅甲' };
    await j(checkins + suffix, { ...body, photo160: 'bad', ref160: photo }, 400, crew);
    await j(checkins + suffix, { ...body, manualStatus: 'bad' }, 400, crew);
    await j(checkins + suffix, { ...body, pointId: 'P888' }, 400, crew);
    const { record } = await j(checkins + suffix, body, 200, crew);
    assert.equal(record.status, 'done');
    assert.equal(record.metrics, null);
    const event = await receive();
    assert.equal(event.action, 'create');
    assert.deepEqual(await desktop(), event);
    assert.doesNotMatch(JSON.stringify(event), /师傅甲|到场|photo/);
    assert.equal((await read()).summary.done, 1);
    assert.equal((await j(checkins)).records.length, 0);
    const imageUrl = checkins + '/' + record.id + '/photo' + suffix;
    assert.deepEqual(Buffer.from(await (await request(imageUrl, undefined, 200, crew)).arrayBuffer()), image);
    await j(imageUrl, undefined, 401, { 'x-client-token': keys.clientToken });
    await j(api + 'projects/' + m.id + '/assets/' + record.assetId + '?k=' + keys.clientToken, undefined, 401, {});
    await j(projects + '/' + m.id + '/activate', {});
    const override = checkins + '/' + record.id + '/override';
    await j(override, { status: 'missing', remark: '补装' });
    assert.equal((await receive()).action, 'override');
    result = await read();
    assert.equal(result.summary.missing, 1);
    assert.equal(result.points[0].latestCheckin.remark, '补装');
    assert.equal(result.points[0].latestCheckin.operatorName, '师傅甲');
    await del(checkins + '/' + record.id);
    assert.equal((await receive()).action, 'delete');
    assert.equal((await read()).summary.pending, scene.pt.length);
    await j(imageUrl, undefined, 404, crew);
    const withRef = await j(checkins, { ...body, photo160: photo, ref160: photo, manualStatus: 'missing' }, 200, crew);
    assert.equal(withRef.record.status, 'missing');
    assert.match(withRef.record.detail, /AI 参考/);
    assert.ok(withRef.record.metrics);
  } finally { ctrl.abort(); }
});

test('项目资产二进制与 JSON、文件类型/上限、印刷状态、复制和备份恢复', async t => {
  const { request, j, put, restart, dir } = await fixture(t);
  const { project: a } = await j(projects, { name: '原项目' });
  const assets = api + 'projects/' + a.id + '/assets';
  const keys = await j(projects + '/' + a.id + '/share-tokens', {});
  const file = await j(assets, Buffer.from(svg), 200, { ...admin, 'content-type': 'application/octet-stream' });
  assert.equal(file.mime, 'image/svg+xml');
  assert.equal(file.size, Buffer.byteLength(svg));
  assert.equal(file.url, '.' + assets + '/' + file.assetId);
  const imageRoute = file.url.slice(1);
  assert.equal(await (await request(imageRoute + '?k=' + keys.clientToken, undefined, 200, {})).text(), svg);
  await j(assets, { base64: image.toString('base64'), mime: 'image/jpeg' }, 415);
  await j(assets, { dataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg onload="x()"></svg>').toString('base64') }, 415);
  await j(assets, Buffer.from('bad'), 415, { ...admin, 'content-type': 'image/png' });
  assert.throws(() => decodeAsset(Buffer.alloc(MAX_ASSET + 1)), e => e.status === 413);
  const img = await j(assets, { mime: 'image/png', base64: image.toString('base64') });
  assert.deepEqual(Buffer.from(await (await request(img.url.slice(1), undefined, 200, { 'x-crew-token': keys.crewToken })).arrayBuffer()), image);
  const state = { customRows: parseFlexibleCsv(sheet), selectedIds: ['HN-31'], designAssets: { 'HN-31': file.assetId } };
  await put(print + 'state', { ...state, designAssets: { 'HN-31': 'unknown' } }, 422);
  await put(print + 'state', state);
  await j(checkins, { pointId: 'P01', photo, realPhoto: true, manualStatus: 'done' });
  await restart();
  assert.deepEqual(await j(print + 'state'), { ok: true, ...state });
  const backup = await j(ent + 'backup');
  assert.ok(!JSON.stringify(backup).includes(image.toString('base64')));
  assert.ok(!JSON.stringify(backup).includes(keys.crewToken));
  const { project: copy } = await j(projects + '/' + a.id + '/duplicate', {});
  assert.deepEqual(await j(print + 'state'), { ok: true, ...state });
  assert.equal((await j(checkins)).records.length, 0);
  const copied = imageRoute.replace(a.id, copy.id);
  await j(copied + '?k=' + keys.clientToken, undefined, 401, {});
  assert.equal(await (await request(copied)).text(), svg);
  const reset = await j(ent + 'go-live', { confirm: true });
  assert.ok(reset.backup);
  const folder = path.join(dir, 'projects', a.id);
  assert.ok(!fs.existsSync(path.join(folder,'tokens.json')));
  assert.deepEqual(fs.readdirSync(path.join(folder,'blobs')), []);
  assert.deepEqual((await j(print + 'state')).customRows, []);
  const bad = structuredClone(backup);
  delete bad.sha256;
  bad.data.workspaces.at(-1).assets[0].sha256 = 'bad';
  await j(ent + 'restore', bad, 422);
  await j(ent + 'restore', backup);
  await j(imageRoute + '?k=' + keys.clientToken, undefined, 401, {});
  assert.equal(await (await request(imageRoute)).text(), svg);
  assert.deepEqual(await j(print + 'state'), { ok: true, ...state });
  assert.equal((await j(checkins)).records.length, 1);
  assert.equal((await request(print + 'batch', {})).headers.get('content-type'), 'application/zip');
});

test('1–40 行定制尺寸，替换稿检查、缺字清单、批量拒绝低清与下单 CSV 实际内容', async t => {
  const { j, request } = await fixture(t);
  const csv = print + 'import-csv';
  const { rows } = await j(csv, { csv: sheet });
  assert.equal(rows[0].qty, 5);
  const many = n => sheet.split('\n')[0] + '\n' + Array.from({ length: n }, (_,i) =>
    sheet.split('\n')[1].replace('31',String(10 + i))).join('\n');
  assert.equal((await j(csv, many(40), 200, { ...admin, 'content-type': 'text/csv' })).rows.length, 40);
  for (const value of [many(41), many(0), sheet.replace('300,200','0,200'), sheet + sheet.split('\n')[1]])
    await j(csv, { csv: value }, 422);
  const upload = api + 'projects/default/assets';
  const { assetId } = await j(upload, Buffer.from(svg), 200, { ...admin, 'content-type': 'image/svg+xml' });
  const low = await j(upload, image, 200, { ...admin, 'content-type': 'image/png' });
  const row = rows[0];
  assert.equal((await j(print + 'check', { row, assetId })).result.type, 'svg');
  const pdf = await request(print + 'pdf', { row, assetId });
  assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(), '%PDF-');
  assert.ok(makePdf(defaults[0], { title: '𠮷野' }).fallbackChars.includes('𠮷'));
  const rare = await request(print + 'pdf', { row: { ...row, material: '𠮷纸' }, ctx: { title: '𠮷野' } });
  assert.ok(decodeURIComponent(rare.headers.get('x-fallback-chars')).includes('𠮷'));
  await j(print + 'pdf', { row, assetId: low.assetId }, 422);
  const bad = await j(print + 'batch', { rows: [...rows, defaults[0]], designs: { 'HN-31': photo, 'HN-01': { assetId: low.assetId } } }, 422);
  assert.deepEqual(bad.failedIds, ['HN-31','HN-01']);
  await j(print + 'batch', { rows, assetId: low.assetId, strict: true }, 422);
  await j(print + 'pdf', { row, assetId }, 409);
  const proof = (await j(print + 'check', { row, assetId })).result;
  assert.equal(proof.needsReview, true);
  await j(print + 'release', { row, assetId, proofKey: proof.proofKey, operator: '复核员', note: '更换矢量稿并复查出血', confirmed: true });
  const zip = Buffer.from(await (await request(print + 'batch', { rows, assetId })).arrayBuffer());
  assert.ok(zip.includes(Buffer.from('生产下单汇总.csv')));
  assert.ok(zip.includes(Buffer.from('HN-31,专属背板,300×200,3,纸板,印刷,5,0.06,项目设计稿 ' + assetId)));
});
