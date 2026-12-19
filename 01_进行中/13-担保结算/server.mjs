// SAIG 2026 · 订单 #13 互助单担保结算（沙盒）HTTP 服务
// 仅虚拟校园互助积分沙盒 · 不接真实支付 · 零外部依赖 · 可选本机 AI 套接字
// 启动：PORT=8813 node server.mjs   （默认 8813，默认仅监听 127.0.0.1，可用 HOST=0.0.0.0 开放局域网演示）

import {createHash} from 'node:crypto';
import { LedgerDB } from './lib/ledger-db.mjs';
import {relay} from './lib/relay.mjs';
import http from 'node:http';
import os from 'node:os';
import { readFile } from 'node:fs/promises';
import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import {
  EscrowEngine, EscrowError, SANDBOX_NOTICE, HARD_SINGLE_CAP_CENTS, MAX_DAILY_CAP_CENTS, cnDate, loadJson, fmt,
} from './lib/escrow.mjs';

import { adjudicate, checkRedline } from './lib/judge.mjs';
import { dailyReport, reportCsv } from './lib/report.mjs';

const caseVersion=o=>createHash('sha256').update(JSON.stringify([o.id,o.status,o.history,o.dispute,o.deliveryProof,o.aiJudgment?.judgment_id])).digest('hex');
const ROOT = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(ROOT, 'public');
const DIAGRAM_FILE = existsSync(join(ROOT, '状态流转图.svg'))
  ? join(ROOT, '状态流转图.svg')
  : join(PUBLIC_DIR, 'state-diagram.svg');
export const DEFAULT_PORT = 8813;
const VERSION = '1.0.0';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

// 本地纯离线：CSP 禁止页面连接任何外部域名
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Sandbox': 'virtual-points-only; no-real-payment',
};

/** 创建应用：从 SQLite 读取，首次启动校验并迁移原有账本或初始化虚拟账户。 */
export function createApp({
  dataFile = process.env.LEDGER_FILE || join(process.env.SAIG_DATA_DIR || join(ROOT,'data'), 'ledger.json'),
  seedFile = join(ROOT, 'data', 'seed.json'),
  now = Date.now,
  persist = true,
  requireDevice = false,
  publicOrigin = process.env.ESCROW_ORIGIN,
  roles = process.env.ESCROW_ROLES ? JSON.parse(process.env.ESCROW_ROLES) : undefined,
  auditKey = process.env.ESCROW_AUDIT_KEY || '',
} = {}) {
  const seed = loadJson(seedFile);
  const sseClients = new Set();
  let sseSeq = 0;
  const broadcastSse = (event, data) => {
    sseSeq += 1;
    const payload = `id: ${sseSeq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of sseClients) {
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(client);
        continue;
      }
      if (client.writableLength > 2 * 1024 * 1024) {
        sseClients.delete(client);
        try { client.destroy(); } catch {}
        continue;
      }
      try { client.write(client.campusStudent?`id: ${sseSeq}\nevent: state\ndata: {"ok":true}\n\n`:payload); } catch { sseClients.delete(client); }
    }
  };
  const sseHeartbeat = setInterval(() => {
    for (const client of sseClients) {
      if (client.writableEnded || client.destroyed) {
        sseClients.delete(client);
        continue;
      }
      try { client.write(`event: ping\ndata: ${Date.now()}\n\n`); } catch { sseClients.delete(client); }
    }
  }, 15000);
  sseHeartbeat.unref();
  const closeSse = () => {
    clearInterval(sseHeartbeat);
    for (const client of sseClients) {
      try { client.end(); } catch {}
    }
    sseClients.clear();
  };
  const db=persist ? new LedgerDB(dataFile) : null;
  const onChange = (state) => {
    db?.save(state);
    broadcastSse('state', { serverTime: Date.now(), orders: state.orders.length, guardLog: state.guardLog.length });
  };
  if (roles !== undefined && (!roles || !Object.keys(roles).length ||
      Object.entries(roles).some(([role, token]) => !/^(admin|risk|arb|S\d{2})$/.test(role) ||
        typeof token !== 'string' || !/^\S{16,}$/.test(token)) ||
      new Set(Object.values(roles)).size !== Object.keys(roles).length)) {
    throw new Error('ESCROW_ROLES 需要独立的角色令牌，每个至少 16 位');
  }
  if (publicOrigin) {
    publicOrigin = new URL(publicOrigin).origin;
    if (!/^https?:/.test(publicOrigin)) throw new Error('ESCROW_ORIGIN 必须是 HTTP 或 HTTPS 源');
  }
  const opts = { now, onChange, auditKey };
  function checked(state) {
    const engine=state ? new EscrowEngine({state,...opts}) : EscrowEngine.fromSeed(seed,opts);
    const { singleLimitCents, dailyLimitCents, timeoutSeconds } = engine.state.config;
    if (![singleLimitCents, dailyLimitCents, timeoutSeconds].every(Number.isInteger) ||
        singleLimitCents < 1 || singleLimitCents > HARD_SINGLE_CAP_CENTS || dailyLimitCents < 1 || dailyLimitCents > MAX_DAILY_CAP_CENTS ||
        timeoutSeconds < 5 || timeoutSeconds > 86400 || !engine.reconcile().ok ||
        engine.state.orders.some(o => !Number.isInteger(o.amountCents) || o.amountCents <= 0 || o.amountCents > HARD_SINGLE_CAP_CENTS)) {
      throw new Error('账本校验失败，请核验审计链、密钥、限额和分录，原文件已保留');
    }
    return engine;
  }
  const engine=checked(db?.read());
  function refresh() {
    if (!db) return;
    const current=new LedgerDB(dataFile);
    const snapshot=checked(current.read());
    if (!current.version) throw Error('账本校验失败，主记录缺失');
    engine.state=snapshot.state;
    Object.assign(db,current);
  }
  if (db && !db.version) {
    try { db.save(engine.state); }
    catch (e) { if (e.code!=='STORE_CONFLICT') throw e; refresh(); }
  }

  const room=relay(persist?dataFile+'.relay':null,(role,target)=>{
    if(role==='arb')return {role};
    if(['runner','requester'].includes(role)&&engine.state.accounts.some(a=>a.id===target))return {role,target};
  },()=>{for(const c of sseClients)c.end();sseClients.clear()},requireDevice,switched=>{
    if(!switched.some(role=>role==='requester'||role==='runner'))return;
    // A replacement phone must see the offer before it can accept on its own terms.
    for(const o of engine.state.orders)if(o.pendingTake)engine.withdrawOrder(o.id,{actorId:o.pendingTake.runnerId});
  });
  const handler = async (req, res) => {
    try {
      await route(req, res, { engine, db, refresh, seed, publicOrigin, roles, room,broadcastSse,sseClients, nextSseId: () => ++sseSeq });
    } catch (err) {
      if (err.code==='STORE_CONFLICT') {
        sendJson(res,409,{ok:false,error:{code:err.code,message:err.message}});
      } else if (err instanceof EscrowError) {
        sendJson(res, err.httpStatus, { ok: false, error: err.toJSON(), reconciliation: engine.reconcile() });
      } else if (err instanceof URIError) {
        sendJson(res, 400, { ok: false, error: { code: 'INVALID_URL', message: 'URL 编码非法' } });
      } else if (err instanceof SyntaxError || err?.code === 'BODY_TOO_LARGE') {
        sendJson(res, err?.code === 'BODY_TOO_LARGE' ? 413 : 400, { ok: false, error: { code: err?.code === 'BODY_TOO_LARGE' ? 'BODY_TOO_LARGE' : 'INVALID_JSON', message: err?.code === 'BODY_TOO_LARGE' ? '请求体过大' : '请求体不是合法 JSON' } });
      } else {
        console.error('[escrow] 内部错误', err);
        sendJson(res, 500, { ok: false, error: { code: 'INTERNAL', message: '服务器内部错误' } });
      }
    }
  };
  return { engine, seed, handler, dataFile:db?.path ?? dataFile, refresh, closeSse };
}

function sendJson(res, status, body) {
  if (res.headersSent) return;
  const text = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(text),
    ...SECURITY_HEADERS,
  });
  res.end(text);
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      if (size > limit) return;
      size += c.length;
      if (size > limit) {
        const e = new Error('too large');
        e.code = 'BODY_TOO_LARGE';
        reject(e);
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (size > limit) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolveBody({});
      try {
        const v = JSON.parse(raw);
        if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new SyntaxError('body must be object');
        resolveBody(v);
      } catch (e) {
        reject(e instanceof SyntaxError ? e : new SyntaxError(String(e)));
      }
    });
    req.on('error', reject);
  });
}

function idemKey(req, body) {
  return body.idempotencyKey ?? req.headers['idempotency-key'] ?? undefined;
}

async function serveFile(res, file, method) {
  try {
    const buf = await readFile(file);
    res.writeHead(200, {
      'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': buf.length,
      'Cache-Control': 'no-cache',
      ...SECURITY_HEADERS,
    });
    res.end(method === 'HEAD' ? undefined : buf);
  } catch {
    sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '文件不存在' } });
  }
}

function studentOrder(o){
  return {...o,caseVersion:caseVersion(o),aiJudgment:undefined,history:[],createKey:undefined};
}
function mutationResult(engine, r, status = 200, studentSide=false) {
  if(studentSide)return [status,{ok:true,order:studentOrder(r.order),replayed:r.replayed,txId:r.txId||'',firstProcessedAt:r.firstProcessedAt}];
  return [status, { ok: true, replayed: r.replayed, txId: r.txId || '', firstProcessedAt: r.firstProcessedAt, order: r.order, reconciliation: engine.reconcile() }];
}

// 没有配置令牌时保留单人沙盒契约。部署多人模式时令牌绑定角色，不能靠请求体自报身份。
function authorize(req, roles, op, body) {
  const fields = {
    create: ['requesterId','amount','title','automatic'], accept: ['runnerId'],
    receiving:['runnerId','automatic','minimum','revision'], reserve:['runnerId'], withdraw:['actorId'], deliver: ['actorId','note'], release: ['actorId'],
    dispute: ['actorId','reason','evidenceTags'], evidence: ['actorId','reason','evidenceTags'],
    resolve: ['decision','arbitrator','opinion','runnerPercent','runnerAmount'],
    config: ['reset','singleLimit','dailyLimit','timeoutSeconds','operator'],
    judge: ['orderId','disputeId','auto_execute','judgment_id'],
    override: ['orderId','disputeId','judgment_id','decision','reason','opinion','arbitrator','runnerPercent','runnerAmount'],
    timeout: [], reset: [],
  };
  const required = { receiving:body.runnerId,reserve:body.runnerId,withdraw:body.actorId,create: body.requesterId, accept: body.runnerId, deliver: body.actorId, release: body.actorId,
    dispute: body.actorId, evidence: body.actorId, resolve: 'arb', judge: 'arb', override: 'arb', config: 'risk', timeout: 'admin', reset: 'admin' }[op];
  const role = roles && Object.keys(roles).find(k => req.headers.authorization === 'Bearer ' + roles[k]);
  if ((roles && (!role || (role !== 'admin' && role !== required))) ||
      ('actorId' in body && !fields[op].includes('actorId') && body.actorId !== required)) {
    throw new EscrowError('FORBIDDEN_ACTOR', '无权执行该操作，请核对角色', 403);
  }
  if (Object.keys(body).some(k => !fields[op].includes(k) && !['actorId','idempotencyKey'].includes(k))) {
    throw new EscrowError('UNSUPPORTED_FIELD', '仅接受虚拟积分业务字段，禁止真实支付');
  }
}

// 轻量双端角色隔离（X-Demo-Role）：未带该头时完全兼容原有测试与 ESCROW_ROLES；带该头时严格拦截越权并写入风控日志。
const DEMO_ROLE_ALLOW = {
  dual: null,
  admin: null,
  requester: new Set(['withdraw','create', 'release', 'dispute', 'evidence']),
  runner: new Set(['withdraw','receiving','reserve','accept', 'deliver', 'dispute', 'evidence']),
  arb: new Set(['config', 'timeout', 'judge', 'override', 'resolve', 'reset']),
  risk: new Set(['config']),
};
function checkDemoRole(req, engine, op, body, orderId = '') {
  const raw = String(req.headers['x-demo-role'] || '').trim();
  if (!raw) return;
  const [rolePart, studentPart] = raw.split(':');
  const deny = (msg) => {
    engine.recordGuard('ROLE_GUARD', {
      op,
      orderId: orderId || body?.orderId || '',
      code: 'FORBIDDEN_ROLE',
      message: msg,
    });
    throw new EscrowError('FORBIDDEN_ROLE', msg, 403, { demoRole: raw, op });
  };
  if (!Object.hasOwn(DEMO_ROLE_ALLOW, rolePart)) {
    deny(`越权拦截：未知演示角色 [${raw}] 尝试执行 ${op}`);
  }
  const allowSet = DEMO_ROLE_ALLOW[rolePart];
  if (allowSet && !allowSet.has(op)) {
    deny(`越权拦截：角色 [${raw}] 禁止执行 ${op} 操作（已拒绝并记入风控日志）`);
  }
  if (studentPart) {
    const actor = op === 'create' ? body.requesterId : ['reserve','receiving','accept'].includes(op) ? body.runnerId : body.actorId;
    if (['requester', 'runner'].includes(rolePart) && actor && actor !== studentPart) {
      deny(`越权拦截：角色 [${raw}] 试图冒用 ${actor} 执行 ${op}`);
    }
  }
}

async function route(req, res, { engine, db, refresh, seed, publicOrigin, roles, room,broadcastSse,sseClients, nextSseId }) {
  if (!req.url.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) {
    throw new URIError('invalid request target');
  }
  const url = new URL(req.url, 'http://localhost');
  const path = decodeURIComponent(url.pathname).replace(/^\/saig26\/run\/13\/~[A-Za-z0-9_-]+\//, '/');
  const method = req.method || 'GET';

  if (!path.startsWith('/api/')) {
    if (method !== 'GET' && method !== 'HEAD') return sendJson(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '静态资源仅支持 GET' } });
    if (path === '/' || path === '/index.html') return serveFile(res, join(PUBLIC_DIR, 'index.html'), method);
    if (path === '/state-diagram.svg' || path === '/状态流转图.svg') return serveFile(res, DIAGRAM_FILE, method);
    if (path === '/offer.mjs' || path === '/app.js' || path === '/style.css' || path === '/ui-theme.js' || path === '/ui-theme.css' || path === '/qr.js' || path === '/demo-autoplay.js' || path === '/demo-autoplay.css' || path === '/brand-logo.png' || path === '/campus-delivery.webp') return serveFile(res, join(PUBLIC_DIR, path.slice(1)), method);
    return sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '文件不存在' } });
  }

  const write = ['POST','PUT','PATCH'].includes(method);
  const origin = req.headers.origin;
  const site = req.headers['sec-fetch-site'];
  const expected = publicOrigin || 'http://' + req.headers.host;
  if ((site && !['same-origin','none'].includes(site)) ||
      (origin !== undefined && origin !== expected && !(site === 'same-origin' && !publicOrigin && origin === 'https://' + req.headers.host))) {
    throw new EscrowError('CROSS_SITE', '仅允许同源访问', 403);
  }
  if (write && req.headers['content-type'] && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'])) {
    throw new EscrowError('INVALID_CONTENT_TYPE', '仅支持 JSON', 415);
  }
  const seat=await room.route(req,res,path,publicOrigin);
  if(seat===false){
    if(path==='/api/link'&&res.statusCode===200)broadcastSse('state',{serverTime:engine.now()});
    return;
  }
  const deny=msg=>{throw new EscrowError('FORBIDDEN_ROLE',msg||'请在本人的设备上操作',403)};
  const studentSide=seat?.role==='requester'||seat?.role==='runner';
  if(seat&&seat.role!=='desk'){
    const declared=req.headers['x-demo-role'];
    const expected=studentSide?seat.role+':'+seat.target:seat.role;
    if(declared&&declared!==expected)deny();
    req.headers['x-demo-role']=expected;
    if(studentSide&&!write&&!['/api/state','/api/events','/api/health'].includes(path))deny();
    if(path==='/api/reset'||path.endsWith('/timeout'))deny();
  }
  const body = write ? await readBody(req) : {};
  refresh();
  const m = path.match(/^\/api\/orders\/([A-Za-z0-9-]+)(?:\/(accept|reserve|withdraw|deliver|release|timeout|dispute|evidence|resolve))?$/);
  const op = m?.[2] || ({ '/api/ai/judge': 'judge', '/api/ai/judge/override': 'override',
    '/api/receiving':'receiving', '/api/orders': 'create', '/api/reset': 'reset', '/api/config': 'config', '/api/config/reset': 'config' })[path];
  if (write && op) {
    if(seat){
      const actionRole=['create','release'].includes(op)?'requester':['accept','reserve','receiving','deliver'].includes(op)?'runner':
        ['withdraw','dispute','evidence'].includes(op)?(engine.getOrder(m[1]).requesterId===body.actorId?'requester':'runner'):'arb';
      if(seat.role==='desk'&&seat.linked.includes(actionRole))deny('已交给对应手机，请在该设备操作');
      if(seat.role!=='desk'&&seat.role!==actionRole)deny();
      if(['timeout','reset'].includes(op))deny('到期由平台按约定时间处理，已发生的账目不能重置');
      if(op==='judge'&&body.auto_execute===true)deny('请先查看建议，再由仲裁员确认具体分配');
      if(op==='withdraw'){
        const held=engine.getOrder(m[1]).pendingTake;
        if(held && body.actorId!==held.runnerId && actionRole==='runner')deny();
      }
      if(op==='deliver'&&(typeof body.note!=='string'||!body.note.trim()))throw new EscrowError('PROOF_NEEDED','请填写实际交接情况',422);
      if(op==='release'){
        const o=engine.getOrder(m[1]);
        if(o.status==='IN_PROGRESS'&&o.deliveryProof&&req.headers['x-confirm-case']!==caseVersion(o))throw new EscrowError('STALE_EVIDENCE','送达凭证已更新，请重新核对',409);
        if(o.status==='IN_PROGRESS'&&!o.deliveryProof)throw new EscrowError('AWAIT_DELIVERY','请等待接单人提交送达凭证',409);
      }
      if(['resolve','override'].includes(op)){
        const o=engine.getOrder(m?.[1]||body.orderId);
        if(typeof body.arbitrator!=='string'||!body.arbitrator.trim()||typeof(body.opinion||body.reason)!=='string'||!(body.opinion||body.reason).trim())deny('请由仲裁员填写姓名与裁决理由');
        if(req.headers['x-confirm-case']!==caseVersion(o))throw new EscrowError('STALE_EVIDENCE','证据已有更新，请重新核对后作决定',409);
      }
      for(const field of ['title','note','reason','opinion','arbitrator','operator','evidenceTags']){
        const raw=String(body[field]||'').normalize('NFKC').replace(/[\s\u200b-\u200f]/g,'');
        if(/学号|身份证|真实姓名|私人电话|微信|\d{7,}|[\w.-]+@[\w.-]+\./.test(raw))throw new EscrowError('PRIVATE_DATA','仅使用虚拟材料，请移除身份和联系方式',422);
      }
      checkRedline(Object.fromEntries(['title','note','reason','opinion','evidenceTags'].filter(k=>body[k]).map(k=>[k,body[k]])));
    }
    if (op === 'judge' || op === 'override') checkRedline(body);
    checkDemoRole(req, engine, op, body, m?.[1] || '');
    authorize(req, roles, op, body);
    if (op === 'resolve') checkRedline(body);
    if (!engine.reconcile().ok) throw new EscrowError('INTEGRITY_ERROR', '账本核验异常，已暂停写入', 409);
  }

  if (method === 'POST' && (op === 'judge' || op === 'override')) {
    return sendJson(res, 200, await adjudicate(engine, body, op === 'override', idemKey(req, body)));
  }

  if (path === '/api/events' && method === 'GET') {
    res.campusStudent=studentSide;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...SECURITY_HEADERS,
    });
    sseClients.add(res);
    res.write(`id: ${nextSseId()}\nevent: hello\ndata: ${JSON.stringify({ ok: true, serverTime: engine.now(), ...(studentSide?{}:{orders:engine.state.orders.length}) })}\n\n`);
    req.on('close', () => sseClients.delete(res));
    res.on('close', () => sseClients.delete(res));
    return;
  }
  if (path === '/api/lan' && method === 'GET') {
    if(seat&&!/^((localhost|127\.0\.0\.1|\[::1\])(:\d+)?)$/.test(req.headers.host))return sendJson(res,200,{ok:true,urls:[]});
    const portPart = (req.headers.host || '').split(':')[1] || String(DEFAULT_PORT);
    const urls = [];
    for (const list of Object.values(os.networkInterfaces())) {
      for (const a of list ?? []) {
        if (a.family === 'IPv4' && !a.internal) urls.push(`http://${a.address}:${portPart}`);
      }
    }
    return sendJson(res, 200, { ok: true, urls });
  }
  if (path === '/api/health' && method === 'GET') {
    const rec = engine.reconcile();
    return sendJson(res, 200, {
      ok: true, service: 'campus-escrow', aiSocket: Boolean(process.env.SAIG_AI_SOCKET), version: VERSION, notice: SANDBOX_NOTICE,
      storage: db ? 'sqlite' : 'memory', revision:db?.version, sandbox: true, realPayment: false, externalCalls: false,
      singleLimit: engine.getConfig().singleLimit, dailyLimit: engine.getConfig().dailyLimit,
      reconciliationOk: rec.ok, students: engine.state.accounts.length, orders: engine.state.orders.length, time: new Date().toISOString(),
    });
  }
  if (path === '/api/state' && method === 'GET') {
    const snap = engine.snapshot();
    if(studentSide){
      const {today,serverTime,statusLabels,config,finalStatuses}=snap;
      const orders=snap.orders.filter(o=>seat.role==='runner'?
        o.runnerId===seat.target||o.status==='FROZEN_WAITING'&&o.requesterId!==seat.target&&(!o.pendingTake||o.pendingTake.runnerId===seat.target):o.requesterId===seat.target)
        .map(studentOrder);
      const ids=new Set([seat.target,...orders.flatMap(o=>[o.requesterId,o.runnerId])]);
      const accounts=snap.accounts.filter(a=>ids.has(a.id)).map(a=>a.id===seat.target?a:{id:a.id,name:a.name});
      return sendJson(res,200,{ok:true,today,serverTime,statusLabels,config,finalStatuses,accounts,orders,guardLog:[],ledger:[],configLog:[],authRequired:!!roles});
    }
    if(seat){
      snap.linked=seat.role==='desk'?seat.linked:[];
      snap.orders=snap.orders.map(o=>['DISPUTED','IN_PROGRESS'].includes(o.status)?{...o,caseVersion:caseVersion(o)}:o);
    }
    const report = dailyReport(engine, snap.today, snap.reconciliation);
    return sendJson(res, 200, { ok: true, ...snap, authRequired: !!roles, report });
  }
  if (path === '/api/audit' && method === 'GET') {
    const orderId = url.searchParams.get('orderId');
    const entries = engine.state.audit.filter(e => !orderId || e.details.orderId === orderId || e.details.ids?.includes(orderId));
    return sendJson(res, 200, { ok: true, audit: engine.reconcile().audit, entries });
  }
  if (/^\/api\/report(?:\.(csv|json))?$/.test(path) && method === 'GET') {
    const date = url.searchParams.get('date') ?? cnDate(engine.now());
    const report = dailyReport(engine, date);
    const format = path.split('.')[1] || url.searchParams.get('format');
    if (!format) return sendJson(res, 200, { ok: true, report });
    if (!['json','csv'].includes(format)) throw new EscrowError('INVALID_FORMAT', '请选择 JSON 或 CSV');
    res.writeHead(200, {
      ...SECURITY_HEADERS, 'Cache-Control': 'no-store',
      'Content-Disposition': `attachment; filename="escrow-report-${date}.${format}"`,
      'Content-Type': (format === 'csv' ? 'text/csv' : 'application/json') + '; charset=utf-8',
    });
    return res.end(format === 'csv' ? reportCsv(report) : JSON.stringify(report, null, 2));
  }
  if (path === '/api/reconcile' && method === 'GET') return sendJson(res, 200, { ok: true, reconciliation: engine.reconcile() });
  if (path === '/api/accounts' && method === 'GET') return sendJson(res, 200, { ok: true, accounts: engine.accountsView(), escrow: engine.state.escrow, mint: engine.state.mint });

  if (path === '/api/config') {
    if (method === 'GET') return sendJson(res, 200, { ok: true, config: engine.getConfig() });
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
      const config = body.reset === true ? engine.resetConfig(body.operator) : engine.updateConfig(body, body.operator);
      return sendJson(res, 200, { ok: true, config });
    }
  }
  if (path === '/api/config/reset' && method === 'POST') return sendJson(res, 200, { ok: true, config: engine.resetConfig(body.operator) });

  if ((path === '/api/ledger' || path === '/api/ledger.csv') && method === 'GET') {
    const orderId = url.searchParams.get('orderId') || '';
    if (path === '/api/ledger.csv' || url.searchParams.get('format') === 'csv') {
      const csv = engine.ledgerCsv(orderId);
      const name = `escrow-ledger${orderId ? '-' + orderId.replace(/[^A-Za-z0-9\-]/g, '') : ''}.csv`;
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
      return res.end(csv);
    }
    const rows = engine.ledgerFor(orderId);
    return sendJson(res, 200, { ok: true, orderId, count: rows.length, totalAmount: fmt(rows.reduce((s, r) => s + r.amountCents, 0)), ledger: rows });
  }

  if(path==='/api/receiving' && method==='POST'){
    const receiving=engine.setReceiving(body);
    return sendJson(res,200,{ok:true,receiving});
  }

  if (path === '/api/orders') {
    if (method === 'GET') return sendJson(res, 200, { ok: true, orders: engine.listOrders(Object.fromEntries(url.searchParams)) });
    if (method === 'POST') {
      const r = engine.createOrder({ requesterId: body.requesterId, amount: body.amount, title: body.title, automatic:body.automatic, idempotencyKey: idemKey(req, body) });
      const [, payload] = mutationResult(engine, r,200,studentSide);
      return sendJson(res, r.replayed ? 200 : 201, payload);
    }
  }

  if (m) {
    const [, id, action] = m;
    if (!action && method === 'GET') return sendJson(res, 200, { ok: true, order: engine.getOrder(id), ledger: engine.ledgerFor(id) });
    if (action && method === 'POST') {
      const key = idemKey(req, body);
      let r;
      if (action === 'accept') r = engine.acceptOrder(id, { runnerId: body.runnerId, idempotencyKey: key });
      else if(action==='reserve') r=engine.reserveOrder(id,{runnerId:body.runnerId,idempotencyKey:key});
      else if(action==='withdraw') r=engine.withdrawOrder(id,{actorId:body.actorId,idempotencyKey:key});
      else if (action === 'deliver') r = engine.deliverOrder(id, { actorId: body.actorId, note: body.note, idempotencyKey: key });
      else if (action === 'release') r = engine.releaseOrder(id, { actorId: body.actorId, idempotencyKey: key });
      else if (action === 'timeout') r = engine.timeoutOrder(id, { idempotencyKey: key });
      else if (action === 'dispute') r = engine.disputeOrder(id, { actorId: body.actorId, reason: body.reason, evidenceTags: body.evidenceTags, idempotencyKey: key });
      else if (action === 'evidence') r = engine.supplementDispute(id, { ...body, idempotencyKey: key });
      else if (action === 'resolve') r = engine.resolveOrder(id, { decision: body.decision, arbitrator: body.arbitrator, opinion: body.opinion, runnerPercent: body.runnerPercent, runnerAmount: body.runnerAmount, idempotencyKey: key });
      return sendJson(res, ...mutationResult(engine, r,200,studentSide));
    }
  }

  if (path === '/api/reset' && method === 'POST') {
    const snap = engine.reset(seed);
    return sendJson(res, 200, { ok: true, message: '沙盒已重置为初始状态（20 名虚拟同学、风控配置恢复 50.00 / 200.00）', reconciliation: snap.reconciliation });
  }

  return sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: `接口不存在：${method} ${path}` } });
}

/** 启动 HTTP 服务 + 每秒超时扫描（真实倒计时自动退回）。 */
export function startServer({ port = DEFAULT_PORT, host = '127.0.0.1', sweepMs = 250, ...appOpts } = {}) {
  const app = createApp(appOpts);
  const server = http.createServer(app.handler);
  const timer = setInterval(() => {
    try {
      const ids = app.engine.sweepTimeouts();
      app.engine.sweepReservations();
      if (ids.length) console.log(`[escrow] 超时自动退回：${ids.join(', ')}`);
    } catch (err) {
      if(err.code==='STORE_CONFLICT') {
        try { app.refresh(); } catch { console.error('[escrow] 账本同步失败'); }
      } else console.error('[escrow] 超时扫描失败', err);
    }
  }, sweepMs);
  timer.unref();
  return new Promise((resolveStart, reject) => {
    server.once('error', err => { clearInterval(timer); reject(err); });
    server.listen(port, host, () => {
      const addr = server.address();
      const url = `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${addr.port}`;
      resolveStart({
        ...app, server, url, port: addr.port,
        close: () => new Promise((r) => { clearInterval(timer); app.closeSse(); server.closeAllConnections?.(); server.close(() => r()); }),
      });
    });
  });
}

function isMain() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMain()) {
  const port = Number(process.env.PORT || DEFAULT_PORT);
  const host = process.env.HOST || '127.0.0.1';
  const app = await startServer({ port, host, requireDevice:true });
  console.log(`[escrow] ${SANDBOX_NOTICE}`);
  console.log(`[escrow] 互助单担保结算沙盒已启动：${app.url}  （账本：${app.dataFile}）`);
  const shutdown = async () => { await app.close(); process.exit(0); };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
