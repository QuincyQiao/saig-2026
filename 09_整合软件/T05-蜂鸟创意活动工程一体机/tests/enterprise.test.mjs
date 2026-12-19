import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';
import { parseCsv, toCsv } from '../lib/enterprise-kit.mjs';
import { encodePNG } from '../lib/t05/png.mjs';
import { fresh, generate, quoteDraft } from '../src/design.js';
import { mountQuote } from '../public/app/ui/quote.js';
import { listen, fetch, connection } from './http.mjs';

async function fixture(t, options = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 't05-enterprise-'));
  const env = { SAIG_AI_OFFLINE: '1', ...options };
  let server, base;
  const stop = () => new Promise(resolve => server.close(resolve));
  async function restart() {
    if (server) await stop();
    server = createAppServer({ dataDir, env }).server;
    base = await listen(server);
  }
  await restart();
  t.after(async () => { await stop(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  async function api(route, body, status = 200, token, extra = {}) {
    const headers = { ...extra };
    if (token) headers.authorization = 'Bearer ' + token;
    const init = { headers };
    if (body !== undefined) {
      init.method = 'POST';
      headers['content-type'] = typeof body === 'string' ? 'text/csv' : 'application/json';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    const res = await fetch(base + route, init);
    const text = await res.text();
    assert.equal(res.status, status, route + ' ' + text.slice(0, 100));
    return res.headers.get('content-type').startsWith('text/csv') ? text : JSON.parse(text);
  }
  return { api, restart, read: file => new SqlState(path.join(dataDir,file)).read() };
}
const projects = '/api/projects', proposals = '/api/proposals', csv = '/api/t05/baseline.csv';
const upload = '/api/t05/baseline/import-csv', audit = '/api/t05/quote-audit', checkins = '/api/t05/checkins';
const scene = generate(fresh(0)), draft = quoteDraft(scene);
const publish = { title: '测试活动', totalCents: draft.totalCents, internal: { quote: draft } };
const sign = { signerName: '甲方代表', company: '示例单位', proposalVersion: 1, note: '确认本版' };
const material = 'code,name,unit,unitCents,taxRate\r\nM01,"喷绘,布",㎡,5167,9\r\n';
const photo = 'data:image/png;base64,' + encodePNG({ width: 160, height: 120, data: new Uint8Array(160*120*3) }).toString('base64');

test('锁权、代理前缀、角色与部署配置，不能通过查询参数写入', async t => {
  const { api } = await fixture(t, { ENTERPRISE_LOCK: '1', ENTERPRISE_ADMIN_PIN: '4567' });
  const cfg = await api('/saig26/suite/T05/~test/api/enterprise/config');
  assert.equal(cfg.appId, 'T05');
  assert.deepEqual(cfg.roles, ['designer', 'crew', 'client']);
  assert.equal(cfg.syntheticOnly, false);
  assert.equal(cfg.commercialMode, true);
  for (const route of [projects, proposals, proposals + '/P26-001', csv, checkins, '/api/t05/project',
    audit, '/api/ai/audit', '/api/enterprise/backup', '/api/lan-info']) await api(route, undefined, 401);
  for (const route of [proposals + '?role=client', projects, upload, '/api/ai/judge', proposals + '/P26-001/feedback',
    projects + '/default/client-signoff']) await api(route, {}, 401);
  for (const route of [proposals + '?role=client', proposals + '/P26-001/client', proposals + '/P26-001?role=client']) {
    assert.doesNotMatch(JSON.stringify(await api(route)), /internal|unitCents/);
  }
  const login = async (id, pin) => (await api('/api/enterprise/login', { id, pin })).token;
  const admin = await login('admin', '4567');
  const deploy = await api('/api/enterprise/deploy-kit', undefined, 200, admin);
  assert.equal(deploy.port, 8826);
  assert.match(deploy.files['docker-compose.yml'], /8905:8826/);
  for (const f of ['Dockerfile','docker-compose.yml','.env.example','start-enterprise.sh']) {
    assert.match(deploy.files[f], /fengniao-t05/);
    assert.match(deploy.files[f], /8826/);
  }
  for (const role of ['crew','client']) {
    await api('/api/enterprise/staff', { id: role, role, name: role, pin: '2345' }, 200, admin);
    const token = await login(role, '2345');
    await api(proposals + '?role=client', publish, 403, token);
    await api(csv, undefined, 403, token);
    await api(checkins, undefined, role === 'crew' ? 200 : 403, token);
    await api(checkins + '/reset', {}, 403, token);
    await api(projects + '/default/client-signoff', sign, role === 'client' ? 200 : 403, token);
  }
  await api(projects, { name: '活动' }, 200, admin);
  await api('/api/enterprise/logout', {}, 200, admin);
  await api(projects, undefined, 401, admin);
});

test('独立工作区、旧链接、复制与归档，切换及重启后保留各自业务记录', async t => {
  const { api, restart, read } = await fixture(t);
  const a = (await api(projects, { name: '活动甲', clientName: '示例单位', venue: '展厅', eventDate: '2027-02-01' })).project;
  const root = projects + '/' + a.id;
  assert.equal(read('projects-index.json').activeProjectId, a.id);
  const { id } = await api(proposals, publish);
  await api('/api/t05/project', { project: { variants: [scene], proposalId: id } });
  await api(audit, { scene, draft });
  await api(checkins, { pointId: 'P1', photo160: photo, ref160: photo });
  await api(root + '/client-signoff', sign);
  const b = (await api(projects, { name: '活动乙' })).project;
  assert.equal((await api('/api/t05/project')).project, null);
  assert.equal((await api(proposals)).proposals.length, 0);
  assert.equal((await api(checkins)).records.length, 0);
  assert.equal((await api(audit)).records.length, 0);
  await api(proposals, { id, ...publish }, 409);
  await api(audit, { scene, draft }, 409, null, { 'X-Project-Id': a.id });
  assert.notEqual((await api(proposals, { ...publish, title: '另一份' })).id, id);
  assert.equal((await api(proposals + '/' + id + '/client')).proposal.title, publish.title);
  const copy = (await api(root + '/duplicate', {})).project;
  assert.ok(!copy.latestSignoff);
  assert.equal((await api(checkins)).records.length, 0);
  assert.equal((await api(audit)).records.length, 1);
  assert.notEqual((await api('/api/t05/project')).project.proposalId, id);
  await api(root + '/activate', {});
  await restart();
  assert.equal((await api(projects)).activeProjectId, a.id);
  assert.equal((await api('/api/t05/project')).project.proposalId, id);
  assert.equal((await api(checkins)).records[0].pointId, 'P1');
  assert.equal((await api(audit)).records.length, 1);
  await api(root + '/archive', {});
  await api(root + '/activate', {}, 409);
  await api(proposals + '/' + id + '/client', undefined, 409);
  assert.equal((await api(projects + '/' + b.id + '/activate', {})).activeProjectId, b.id);
});

test('物料库 CSV 往返、整批校验、按企业单价和税率复核并修正', async t => {
  const { api, restart, read } = await fixture(t);
  const initial = parseCsv(await api(csv));
  await api(upload, { csv: toCsv(initial.headers, initial.rows) });
  await api(upload, material);
  assert.equal(read('custom-baseline.json').taxRate, 9);
  await restart();
  const output = await api(csv);
  const row = parseCsv(output).rows.find(r => r.code === 'M01');
  assert.equal(row.name, '喷绘,布');
  assert.equal(row.unitCents, '5167');
  for (const bad of ['件,100,9', '㎡,-1,9', '㎡,5.2,9', '㎡,1,101', '㎡,1,', '㎡,1,6', '㎡,1,9,9']) {
    await api(upload, { csv: material + 'M02,展板,' + bad }, 422);
  }
  assert.equal(await api(csv), output);
  const result = await api(audit, { scene, draft });
  assert.equal(result.ok, false);
  assert.equal(result.fixed.rows.find(r => r.material === 'M01').unitCents, 5167);
  assert.equal(result.fixed.taxRate, 9);
  assert.equal((await api(audit, { scene, draft: result.fixed })).ok, true);
});

test('甲方确认绑定整单和版本，反馈与签署分别发送脱敏 Webhook', async t => {
  const { api, restart } = await fixture(t, { ENTERPRISE_ALLOW_LAN_WEBHOOK: '1' });
  const events = [];
  const receiver = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    events.push(JSON.parse(Buffer.concat(chunks)));
    res.end('ok');
  });
  // 仅把测试接收端绑定到内存流，仍由企业组件发起 POST、读取响应、写入投递日志。
  const request = http.request;
  t.mock.method(http, 'request', (url, options, callback) => {
    if (url.hostname === 'receiver.test') {
      options = { ...options, agent: undefined, createConnection: () => connection(receiver) };
    }
    return request(url, options, callback);
  });
  await api('/api/enterprise/webhooks', { name: '设计组', channel: 'custom', url: 'http://receiver.test/events',
    events: ['client.signoff', 'client.feedback'] });
  const { project } = await api(projects, { name: '发布会' });
  const route = projects + '/' + project.id + '/client-signoff';
  await api(route, sign, 409);
  const proposal = await api(proposals, publish);
  await api(route, { ...sign, proposalVersion: 2 }, 409);
  await api(route, { ...sign, signerName: '' }, 422);
  const { signoff } = await api(route, sign);
  assert.match(signoff.sha256, /^[a-f0-9]{64}$/);
  assert.equal(signoff.proposalId, proposal.id);
  await api(proposals + '/' + proposal.id + '/feedback', { comment: '修改背景板' });
  const changed = await api(proposals, { ...publish, id: proposal.id, live: true, totalCents: 65000 });
  assert.equal(changed.version, 2);
  await api(route, { ...sign, proposalVersion: 2 }, 409);
  await api(route, sign, 409);
  await restart();
  assert.deepEqual(events.map(e => e.event), ['client.signoff', 'client.feedback']);
  assert.equal(events[0].payload.sha256, signoff.sha256);
  assert.doesNotMatch(JSON.stringify(events), /unitCents|内部|修改背景板|甲方代表|示例单位/);
  assert.deepEqual((await api('/api/enterprise/webhooks/logs')).logs.map(l => l.ok), [true, true]);
  const backup = await api('/api/enterprise/backup');
  const record = backup.data.workspaces.find(w => w.id === project.id).signoffs[0];
  assert.deepEqual(record.order.proposal.internal.quote, draft);
  assert.equal(record.order.proposal.totalCents, draft.totalCents);
  assert.equal(createHash('sha256').update(JSON.stringify(record.order)).digest('hex'), signoff.sha256);
  assert.deepEqual((await api(projects)).projects.find(p => p.id === project.id).latestSignoff, signoff);
  assert.equal(backup.enterpriseConfig.webhooks[0].urlMasked, 'http://receiver.test/***');
  assert.ok(!JSON.stringify(backup).includes('http://receiver.test/events'));
});

test('转正式营业清空样例、多项目恢复、价库保留选项和损坏备份拒绝', async t => {
  const { api, restart } = await fixture(t);
  await api(upload, material);
  const before = await api(csv);
  const { project } = await api(projects, { name: '备份项目' });
  const { id } = await api(proposals, publish);
  await api(projects + '/' + project.id + '/client-signoff', sign);
  await api(checkins, { pointId: 'P1', photo160: photo, ref160: photo, photo });
  const backup = await api('/api/enterprise/backup');
  assert.equal(backup.data.workspaces.length, 2);
  const reset = await api('/api/enterprise/go-live', { confirm: true, keepCatalog: true });
  assert.match(reset.backup, /^pre-golive-/);
  await restart();
  assert.equal(await api(csv), before);
  assert.equal((await api(proposals)).proposals.length, 0);
  assert.equal((await api(checkins)).records.length, 0);
  await api(proposals + '/' + id + '/client', undefined, 404);
  await api('/api/enterprise/go-live', { confirm: true, keepCatalog: false });
  assert.notEqual(await api(csv), before);
  await api('/api/enterprise/restore', { ...backup, sha256: 'bad' }, 422);
  const broken = structuredClone(backup);
  delete broken.sha256;
  broken.data.workspaces.at(-1).signoffs[0].order.proposal.totalCents = 1;
  await api('/api/enterprise/restore', broken, 422);
  assert.equal((await api(proposals)).proposals.length, 0);
  await api('/api/enterprise/restore', { backup });
  await restart();
  assert.equal(await api(csv), before);
  assert.equal((await api(projects)).activeProjectId, project.id);
  assert.equal((await api(checkins)).records[0].photo, photo);
  assert.equal((await api(proposals)).latestId, id);
  await api(projects + '/default/activate', {});
  assert.equal((await api(proposals)).latestId, 'P26-001');
});

test('主动修正后，工作台、发布方案和甲方确认的金额一致', async t => {
  const { api } = await fixture(t);
  await api(upload, material);
  const current = structuredClone(scene);
  const handlers = {};
  const root = { addEventListener: (name, fn) => { handlers[name] = fn; } };
  const click = id => handlers.click({ target: { closest: () => ({ id, dataset: {} }) } });
  const quote = mountQuote(root, {
    cur: () => current, sceneLite: s => s, toast() {}, esc: String,
    api: (url, data) => api(url.slice(1), data),
    commit: mutate => { mutate(); quote.render(); }
  });
  quote.render();
  await click('qAudit');
  assert.equal(quoteDraft(current).totalCents, draft.totalCents);
  await click('qFix');
  const fixed = quoteDraft(current);
  assert.notEqual(fixed.totalCents, draft.totalCents);
  assert.equal(fixed.taxRate, 9);
  assert.equal((await api(audit, { scene: current, draft: fixed })).ok, true);
  const sent = await api(proposals, { totalCents: fixed.totalCents, taxRate: fixed.taxRate, internal: { quote: fixed } });
  const view = await api(proposals + '/' + sent.id + '/client');
  assert.equal(view.proposal.totalCents, fixed.totalCents);
  assert.equal(view.proposal.internal, undefined);
  const { signoff } = await api(projects + '/' + view.projectId + '/client-signoff', { ...sign, proposalId: sent.id });
  assert.equal(signoff.totalCents, fixed.totalCents);
});
