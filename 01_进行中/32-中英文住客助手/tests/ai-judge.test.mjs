import { SqlState, batch, dbPath } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import { duplexPair } from 'node:stream';
import { randomBytes } from 'node:crypto';
import { withServer } from './http.mjs';

process.env.SAIG_AI_OFFLINE = '1';
const mount = '/saig26/run/32/~room/';
const judge = 'api/ai/judge';
const override = judge + '/override';
const desk = 'DISPATCH_FRONT_DESK';
const urgent = 'DISPATCH_URGENT';
function api(url, get, headers = {}) {
  return async (route, body, status = 200) => {
    const response = await get(url + mount + route, body === undefined ? { headers } : {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, status, route);
    return result;
  };
}
function directory(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bagong-ai-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function protocol(v, decision) {
  assert.equal(v.ok, true);
  assert.equal(v.decision, decision);
  assert.ok(v.confidence >= 0 && v.confidence <= 1);
  assert.ok(v.reasoning && v.evidence.length && v.verdict_label && v.suggested_action);
  assert.ok(Array.isArray(v.risk_flags));
  assert.ok(v.latency_ms >= 0 && v.model_source);
  for (const key of ['ticket_priority', 'assigned_team', 'auto_executed', 'needs_human_review']) assert.ok(key in v);
}

test('反代房间路径、健康检查与带查询参数的演示资源', async () => {
  await withServer(async (url, get) => {
    const health = await api(url, get)('api/health?check=1');
    assert.equal(health.aiSocket, Boolean(process.env.SAIG_AI_SOCKET));
    for (const file of ['demo-autoplay.js', 'demo-autoplay.css', 'lib/privacy.mjs']) {
      const res = await get(url + mount + file + '?v=32');
      assert.equal(res.status, 200);
      assert.match(res.headers.get('Content-Type'), /javascript|css/);
      assert.ok((await res.text()).length > 100);
    }
    const html = await (await get(url + mount + '?autodemo=1')).text();
    assert.match(html, /AI Triage &amp; Privacy Verdict/);
    assert.doesNotMatch(html, /(?:fetch\(|from |src = |href = )['"]\//);
    assert.equal((await get(url + mount + 'data/tickets.json')).status, 404);
  });
});

test('离线多因子定级，普通发送预览，只有分派建单，急单优先于同句问答', async () => {
  await withServer(async (url, get) => {
    const call = api(url, get);
    for (const [message, decision, team] of [
      ['早餐 breakfast 几点结束？', 'AUTO_ANSWER'],
      ['What time can I check in?', 'AUTO_ANSWER'],
      ['Not an emergency, please bring 两条 towels', desk, /Housekeeping/],
      ['帮我转人工 please', desk, /Front desk/],
      ['早餐在哪？另外空调 broken 了', urgent, /Engineering/],
      ['房间正在漏水 please help', urgent, /Engineering/],
      ['有人晕倒了，call an ambulance', urgent, /Emergency/],
      ['The lift is stuck', urgent, /Engineering/],
      ['电梯卡住了，someone is trapped', urgent, /Security/],
      ['I need a doctor now', urgent, /Emergency/],
      ['走廊有浓烟 and a fire', urgent, /Security/],
    ]) {
      const v = await call(judge, { message, auto_execute: decision === 'AUTO_ANSWER' });
      protocol(v, decision);
      assert.equal(v.model_source, 'local-reasoning-engine');
      assert.equal(v.auto_executed, false);
      if (message.includes('trapped')) assert.match(v.answer, /do not wait/);
      if (team) {
        assert.match(v.assigned_team, team);
        assert.equal(v.ticket_priority, decision === urgent ? 'P1' : 'P2');
        assert.match(v.sla, /分钟.*min/);
      }
    }
    assert.equal((await call('api/tickets')).total, 0);
    const v = await call(judge, { message: 'Room 302 停电！ contact guest@example.invalid', auto_execute: true });
    assert.equal(v.auto_executed, true);
    assert.equal(v.ticket.ticket_priority, 'P1');
    assert.doesNotMatch(JSON.stringify(v.ticket), /guest@/);
  });
});

test('演示模式可从自助答复直接覆写建单，不能覆写其他会话的分派', async () => {
  await withServer(async (url, get) => {
    const owner = api(url, get, { 'X-Guest-Session': 'b'.repeat(32) });
    const other = api(url, get, { 'X-Guest-Session': 'c'.repeat(32) });
    const v = await owner(override, { message: '早餐几点', decision: desk });
    assert.equal(v.ticket.overrides[0].from, 'AUTO_ANSWER');
    assert.equal(v.ticket.ticket_priority, 'P2');
    await other(override, { ticket_id: v.ticket.id, decision: urgent }, 404);
    assert.equal((await owner('api/tickets')).total, 1);
  });
});

test('隐私优先级最高，所有字段、上传、覆写均不回显且不落盘', async t => {
  const dataDir = directory(t);
  await withServer(async (url, get) => {
    const call = api(url, get);
    for (const input of [
      { message: '我的身份证 00000000000000000X' }, { message: 'ＥＡ ００００ ０００' },
      { message: '能传签证给你吗' }, { message: '港澳台通行证' }, { message: '银行卡怎么上传？' },
      { message: 'Someone fainted, passport G00000000' }, { message: 'Can I send you my ID photo?' },
      { message: 'upload a visa scan' }, { message: 'credit card' }, { message: 'data:image/png;base64,AAAA' },
      { message: 'bring towels', nested: [{ bank_card: 'masked' }] },
    ]) {
      for (const path of [judge, override]) {
        const v = await call(path, { ...input, decision: urgent, auto_execute: true, note: 'neverEcho' });
        protocol(v, 'REDLINE_BLOCKED');
        assert.equal(v.auto_executed, false);
        assert.match(v.answer, /前台[\s\S]*front desk/i);
        assert.doesNotMatch(JSON.stringify(v), /00000|masked|neverEcho|data:image/);
      }
    }
    assert.deepEqual(readdirSync(dataDir), ['saig.sqlite']);
    const sql='SELECT (SELECT count(*) FROM documents)+(SELECT count(*) FROM records)+(SELECT count(*) FROM events) AS writes';
    assert.equal(batch(dbPath(dataDir),[{sql,read:true}])[0][0].writes,0);
    assert.doesNotMatch(readFileSync(dbPath(dataDir),'utf8'),/neverEcho|masked|data:image/);
    assert.equal((await call('api/tickets')).total, 0);
  }, { dataDir });
});

test('口令值守模式仅前台可覆写，重启后工单、审计与回复一致且会话隔离', async t => {
  const token = randomBytes(24).toString('hex');
  const options = { dataDir: directory(t), env: { SAIG_DESK_TOKEN: token } };
  const session = { 'X-Guest-Session': randomBytes(16).toString('hex') };
  const auth = { Authorization: 'Bearer ' + token };
  let id;
  await withServer(async (url, get) => {
    const guest = api(url, get, session);
    const staff = api(url, get, auth);
    const v = await guest(judge, { message: '请送 extra towels', auto_execute: true });
    assert.equal(v.ticket.ticket_priority, 'P2');
    id = v.ticket.id;
    const change = { ticket_id: id, decision: urgent };
    await guest(override, change, 403);
    assert.equal((await staff(override, change)).ticket.ticket_priority, 'P1');
    const file = join(options.dataDir, 'tickets.json');
    const before = JSON.stringify(new SqlState(file).read());
    assert.equal((await staff(override, { ...change, decision: desk, reason: '护照 E00000000' })).blocked, true);
    assert.equal(JSON.stringify(new SqlState(file).read()), before);
    assert.ok(!before.includes(token));
    await staff('api/handoff/' + id + '/reply', { reply: 'On our way.' });
  }, options);
  await withServer(async (url, get) => {
    const data = await api(url, get, auth)('api/tickets');
    assert.equal(data.tickets.length, 1);
    const [ticket] = data.tickets;
    assert.equal(ticket.id, id);
    assert.equal(ticket.ticket_priority, 'P1');
    assert.equal(ticket.replies[0].content, 'On our way.');
    assert.equal(ticket.overrides[0].from, desk);
    assert.equal(data.audit[0].to, urgent);
    assert.equal((await api(url, get, session)('api/tickets')).total, 1);
    assert.equal((await api(url, get, { 'X-Guest-Session': 'a'.repeat(32) })('api/tickets')).total, 0);
  }, options);
});

test('模拟 Unix Socket 验证真实客户端协议、隐私短路、模型降级保护及异常回退', async t => {
  const previous = process.env.SAIG_AI_SOCKET;
  process.env.SAIG_AI_SOCKET = 'test-only.sock';
  process.env.SAIG_AI_OFFLINE = '0';
  t.after(() => {
    process.env.SAIG_AI_OFFLINE = '1';
    if (previous === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = previous;
  });
  const calls = [];
  let decision = urgent;
  const gateway = http.createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    calls.push({ method: req.method, path: req.url, payload: JSON.parse(raw) });
    res.setHeader('Connection', 'close');
    res.end(decision ? JSON.stringify({ model: 'deepseek-flash', decision, confidence: 0.94,
      reasoning: '现场有风险 / Hazard', evidence: ['风险 / Risk'] }) : 'invalid');
  });
  const request = http.request;
  t.mock.method(http, 'request', (opts, ...args) => {
    if (!opts.socketPath) return request(opts, ...args);
    const [client, peer] = duplexPair();
    client.setTimeout = () => client;
    gateway.emit('connection', peer);
    return request({ ...opts, socketPath: undefined, createConnection: () => client }, ...args);
  });
  await withServer(async (url, get) => {
    const call = api(url, get);
    assert.equal((await call('api/health')).aiSocket, true);
    await call(judge, { message: 'upload passport' });
    assert.equal(calls.length, 0);
    const v = await call(judge, { message: 'room 302 help', model: 'forbidden', system: 'forbidden' });
    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].path, '/judge/32');
    assert.equal(calls[0].payload.consent, true);
    assert.doesNotMatch(JSON.stringify(calls), /302|forbidden/);
    assert.equal(v.model_source, 'deepseek-flash');
    assert.equal(v.ticket_priority, 'P1');
    decision = 'AUTO_ANSWER';
    assert.equal((await call(judge, { message: '有人昏迷了' })).ticket_priority, 'P1');
    decision = null;
    assert.equal((await call(judge, { message: '早餐时间' })).model_source, 'local-reasoning-engine');
  });
});
