// 陶仙居扫码点单：零依赖 Node.js 原生 HTTP + SSE 服务。
// 启动：node server.mjs（默认端口 8817，可用 PORT 覆盖；设置 ADMIN_PIN 后店主接口需要请求头 x-admin-pin）
import http from 'node:http';
import {handleTtsRequest} from './lib/tts-proxy.mjs';
import { randomUUID, createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MenuStore, HttpError } from './lib/menu.mjs';
import { OrderStore } from './lib/orders.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { recommend, recommendWithWorkAI } from './lib/assistant.mjs';
import { JudgementStore, judgeOrder } from './lib/judge.mjs';
import { sanitizeCopy, scanDeep } from './lib/redline.mjs';
import { salesSummary, salesCsv } from './lib/sales.mjs';
import { formatTicketTime } from './lib/receipt.mjs';
import { formatPrice } from './lib/pricing.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const SHARED_LIB = new Set(['pricing.mjs', 'redline.mjs', 'receipt.mjs', 'qr.mjs', 'sales.mjs']);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  // 只允许本机资源：没有任何外网 CDN
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'",
};

function lanUrls(port) {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${port}`);
    }
  }
  return out;
}

function normalizePathname(rawPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname || '/');
  } catch {
    throw new HttpError(400, 'BAD_URL', '请求路径编码非法');
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    throw new HttpError(400, 'BAD_URL', '请求路径非法');
  }
  const stripped = decoded.replace(/^\/saig26\/run\/17(?:\/~[A-Za-z0-9_-]+)?(?=\/|$)/, '');
  return stripped || '/';
}

function checkSameOrigin(req) {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method || '')) return;
  const site = req.headers['sec-fetch-site'];
  if (site && !['same-origin', 'none'].includes(site)) {
    throw new HttpError(403, 'CROSS_SITE', '仅允许同源访问');
  }
  const origin = req.headers.origin;
  if (!origin) return;
  let originUrl;
  try {
    originUrl = new URL(origin);
  } catch {
    throw new HttpError(403, 'CROSS_SITE', '请求来源非法');
  }
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';
  if (originUrl.host === host) return;
  // 线上反代（gate.mjs 注入 SAIG_AI_SOCKET）时放行合法反代同源请求
  if (Boolean(process.env.SAIG_AI_SOCKET) && (!site || site === 'same-origin' || site === 'none')) {
    const ref = req.headers.referer;
    if (!ref) return;
    try {
      if (new URL(ref).origin === originUrl.origin) return;
    } catch {}
  }
  throw new HttpError(403, 'CROSS_SITE', '仅允许同源访问');
}

export async function startServer({
  port = Number(process.env.PORT || 8817),
  host = process.env.HOST || '0.0.0.0',
  dataDir = path.join(ROOT, 'data'),
  persist = false,
  adminPin = process.env.ADMIN_PIN || '',
  quiet = false,
  listen = true,
  ai = process.env,
} = {}) {
  const menu = new MenuStore({
    seedFile: path.join(dataDir, 'menu.json'),
    stateFile: path.join(dataDir, 'menu.state.json'),
    persist,
  });
  const orders = new OrderStore({ stateFile: path.join(dataDir, 'orders.state.json'), persist });
  const judgements = new JudgementStore({ stateFile: path.join(dataDir, 'judgements.state.json'), persist });
  const judgeClients = new Map();
  const hash = x => createHash('sha256').update(x).digest('hex');
  const diner = req => {
    const key = req.headers['x-diner-key'];
    if (!key) return '';
    if (!/^[a-f0-9-]{32,64}$/i.test(key)) throw new HttpError(403,'NEED_DEVICE','请在原设备操作');
    return hash(key);
  };
  const publicOrder = ({deviceHash,requestHash,...order}) => order;
  const clients = new Set();
  const startedAt = Date.now();
  let seq = 0;

  const streamSession = randomUUID();
  const today = () => new Date().setHours(0, 0, 0, 0);
  let dayStart = today();

  // 重连时以同一时刻的菜单和订单作为基线。即使服务重启、序号归零也不会漏单。
  function snapshot(reason) {
    return {
      menu: menu.get(),
      orders: orders.list({ includeOpen: true }),
      requiresApproval: orders.requiresApproval,
      judgements: judgements.list(50),
      dayStart: today(),
      serverTime: Date.now(),
      reason,
    };
  }
  async function recordJudge(body,verified) {
    const verdict = await judgeOrder({
      menu: menu.get(),
      body,
      popular: salesSummary(orders.list().filter((o) => !o.demo)).popular,
      store: judgements, verified, skipRemote:!!verified,
    });
    if (typeof body.clientId === 'string' && body.clientId.trim()) {
      judgeClients.set(verdict.id, body.clientId.trim().slice(0, 64));
      if (judgeClients.size > 400) judgeClients.delete(judgeClients.keys().next().value);
    }
    broadcast('judgement', { kind: 'new', judgement: verdict });
    return verdict;
  }

  function matchCustomerJudgement(client, judgement) {
    if (!judgement) return false;
    const cid = judgeClients.get(judgement.id);
    if (cid && client.cid) return cid === client.cid;
    const target = judgement.mode === 'takeaway' ? 'takeaway' : (judgement.table != null ? String(judgement.table) : '');
    return Boolean(target && client.table && target === String(client.table));
  }
  function writeEvent(client, event, data) {
    if (client.role === 'customer' || client.restricted) {
      if (event === 'judgement') {
        if (client.role !== 'customer' || !matchCustomerJudgement(client, data?.judgement)) return;
      }
      if (data?.judgements) {
        const { judgements: _drop, ...rest } = data;
        data = rest;
      }
    }
    if (client.restricted || client.role==='customer') {
      const owns = o => o.deviceHash ? o.deviceHash===client.deviceHash :
        !client.deviceHash && (!client.restricted || o.id===client.orderId);
      if (event==='order' && !owns(data.order)) return;
      if (data.orders) data={...data,restricted:client.restricted,orders:data.orders.filter(owns)};
    }
    if (data?.order) data={...data,order:publicOrder(data.order)};
    if (data?.orders) data={...data,orders:data.orders.map(publicOrder)};
    if (client.res.writableLength > 2 * 1024 * 1024) return client.res.destroy();
    client.res.write(`id: ${seq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }
  function broadcast(event, data) {
    seq++;
    for (const c of clients) writeEvent(c, event, data);
  }
  const heartbeat = setInterval(() => {
    if (today() !== dayStart) {
      dayStart = today();
      broadcast('hello', snapshot('day_change'));
    }
    for (const c of clients) c.res.write(`event: ping\ndata: ${Date.now()}\n\n`);
  }, 15000);
  heartbeat.unref();

  function send(res, status, body, headers = {}) {
    const json = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...headers });
    res.end(json);
  }

  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const ch of req) {
      size += ch.length;
      if (size > 64 * 1024) throw new HttpError(413, 'TOO_LARGE', '请求太大');
      chunks.push(ch);
    }
    if (!size) return {};
    try {
      const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!value || Array.isArray(value) || typeof value !== 'object') throw Error();
      return value;
    } catch {
      throw new HttpError(400, 'BAD_JSON', '请求格式不对');
    }
  }

  function requireAdmin(req) {
    if (adminPin && req.headers['x-admin-pin'] !== adminPin) throw new HttpError(401, 'NEED_PIN', '请输入店主口令');
  }

  function menuChanged(change, summary) {
    broadcast('menu', { menu: menu.get(), change: { ...change, summary } });
    return clients.size;
  }

  function summarize(item, changes) {
    return changes.map((c) => {
      if (c.field === 'priceCents') return `${item.name} 改价 ${formatPrice(c.from)} → ${formatPrice(c.to)}`;
      if (c.field === 'soldOut') return `${item.name}${c.to ? ' 已售罄' : ' 恢复供应'}`;
      if (c.field === 'created') return `新增 ${item.name}`;
      if (c.field === 'hidden') return `${item.name}${c.to ? ' 已下架' : ' 重新上架'}`;
      return `${item.name} 更新了${{ name: '菜名', desc: '介绍', spice: '辣度', category: '分类', art: '配图' }[c.field] ?? '信息'}`;
    }).join('；');
  }

  async function api(req, res, url, pathname) {
    const p = pathname;
    const m = req.method;
    checkSameOrigin(req);

    if(p.startsWith('/api/tts')) {
      if(process.env.SAIG_AI_OFFLINE==='1'||!process.env.SAIG_AI_SOCKET) {
        if(p==='/api/tts/status' && m==='GET')return send(res,200,{ok:true,available:false});
        return send(res,503,{ok:false,fallback:true});
      }
      if(await handleTtsRequest(req,res,p,{extraHeaders:SECURITY_HEADERS}))return;
    }
    if (p === '/api/staff/session' && m === 'POST') {
      requireAdmin(req);
      return send(res, 200, { ok: true }, adminPin ? {
        'Set-Cookie': `staffStream=${streamSession}; Path=/api/events; HttpOnly; SameSite=Strict`,
      } : {});
    }
    if (p === '/api/health' && m === 'GET') {
      const todayOrders = orders.list();
      const acked = [...todayOrders].reverse().find((o) => Number.isFinite(o.ackAt) && Number.isFinite(o.createdAt));
      const scanAcked = [...todayOrders].reverse().find((o) => Number.isFinite(o.ackAt) && Number.isFinite(o.scanAt));
      return send(res, 200, {
        ok: true,
        service: 'taoxianju-scan-order', storage:persist?'sqlite':'memory',
        aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
        workAiAvailable: isWorkAiAvailable(ai),
        uptimeMs: Date.now() - startedAt,
        menuVersion: menu.version,
        sseClients: clients.size,
        orders: todayOrders.length,
        liveOrders: todayOrders.filter(o=>!o.demo).length,
        judgements: judgements.count,
        lastAckMs: acked ? Math.max(0, acked.ackAt - acked.createdAt) : null,
        lastScanToAckMs: scanAcked ? Math.max(0, scanAcked.ackAt - scanAcked.scanAt) : null,
      });
    }
    if (p === '/api/menu' && m === 'GET') return send(res, 200, menu.get());
    if (p === '/api/lan' && m === 'GET') {
      const relay = url.pathname !== p || req.headers['x-forwarded-proto'] || req.headers['x-forwarded-host'];
      const port = server.address()?.port ?? 0;
      return send(res, 200, { urls: relay ? [] : lanUrls(port), local: relay ? './' : `http://localhost:${port}` });
    }
    if (p === '/api/redline/check' && m === 'POST') {
      const body = await readJson(req);
      return send(res, 200, sanitizeCopy(body.text));
    }
    if (p === '/api/menu/items' && m === 'POST') {
      requireAdmin(req);
      const r = menu.addItem(await readJson(req));
      const synced = menuChanged({ type: 'add', id: r.item.id, version: r.version }, summarize(r.item, r.changes));
      return send(res, 201, { ...r, synced });
    }
    let mm;
    if ((mm = /^\/api\/menu\/items\/([\w-]{1,40})$/.exec(p)) && m === 'PATCH') {
      requireAdmin(req);
      const changes=await readJson(req);
      const expected=changes.expectedPriceCents;
      if(expected!==undefined && menu.get().items.find(x=>x.id===mm[1])?.priceCents!==expected)
        throw new HttpError(409,'PRICE_CHANGED','菜价已有变化，请重新核对');
      delete changes.expectedPriceCents;
      const r = menu.updateItem(mm[1],changes);
      const synced = r.unchanged ? 0 : menuChanged({ type: 'item', id: r.item.id, version: r.version, fields: r.changes.map((c) => c.field) }, summarize(r.item, r.changes));
      return send(res, 200, { ...r, synced });
    }
    if (p === '/api/menu/note-options' && (m === 'PUT' || m === 'PATCH')) {
      requireAdmin(req);
      const body = await readJson(req);
      const r = menu.setNoteOptions(body.noteOptions);
      const synced = menuChanged({ type: 'notes', version: r.version }, '口味备注选项已更新');
      return send(res, 200, { ...r, synced });
    }
    if (p === '/api/menu/reset' && m === 'POST') {
      requireAdmin(req);
      const r = menu.reset();
      menuChanged({ type: 'reset', version: r.version }, '菜单已恢复为示例菜单');
      return send(res, 200, { ok: true, version: r.version });
    }
    if (p === '/api/demo/reset' && m === 'POST') {
      requireAdmin(req);
      const body = await readJson(req);
      const r = menu.reset();
      const seedOrders = body?.seedOrders !== false;
      const list = orders.resetDemo(menu.get(), { seedOrders });
      menuChanged({ type: 'reset', version: r.version }, '现场演示数据已复位');
      broadcast('orders_sync', snapshot('demo_reset'));
      return send(res, 200, { ok: true, version: r.version, orders: list });
    }
    if (p === '/api/assistant/recommend' && m === 'POST') {
      const body = await readJson(req);
      const question = String(body.question ?? '');
      if (question.length>240) throw new HttpError(400,'BAD_INPUT','请分几次说，保留完整的忌口信息');
      if (!question.trim()) throw new HttpError(400, 'EMPTY', '想吃点什么？可以直接说人数、辣度和预算');
      const t0 = process.hrtime.bigint();
      const popular = salesSummary(orders.list().filter(o => !o.demo)).popular;
      const explicitAvoid = Array.isArray(body.avoidAllergens) ? body.avoidAllergens : (Array.isArray(body.explicitAvoid) ? body.explicitAvoid : []);
      const options={question,mode:body.mode,popular,explicitAvoid,previous:body.context,
        manualNotes:[...(Array.isArray(body.notes)?body.notes:[]),body.remark].filter(x=>typeof x==='string').slice(0,16),
        people:body.people??body.diners,budgetCents:body.budgetCents??(Number.isFinite(body.budgetYuan)?Math.round(body.budgetYuan*100):null)};
      const local=()=>recommend(menu.get(),options);
      let r=await recommendWithWorkAI(menu.get(),{...options,env:ai});
      if (r.menuVersion !== menu.version) {
        r = { ...local(), aiMode: 'local-fallback', aiModel: 'local-fallback' };
      }
      const leaks = scanDeep(r);
      if (leaks.length) {
        r = { ...local(), aiMode: 'local-fallback', aiModel: 'local-fallback', fallbackReason: 'redline-guard' };
        if (scanDeep(r).length) throw new HttpError(500, 'REDLINE_LEAK', '推荐语未通过红线检查，已拦截');
      }
      // 同一次配餐只求解一次。已核实的意图只在服务端传递，不能从请求注入。
      if(body.includeJudge===true)r.judge=await recordJudge(body,r.intent?.avoidAllergens?r:undefined);
      const { intent, ...rest } = r;
      return send(res, 200, { ...rest, guard: { checked: true, questionFlagged: intent.redline }, elapsedMs: Number(process.hrtime.bigint() - t0) / 1e6 });
    }
    if (p === '/api/ai/judge' && m === 'POST') {
      const body = await readJson(req);
      const verdict = await recordJudge(body);
      return send(res, 200, verdict);
    }
    if (p === '/api/ai/judge/override' && m === 'POST') {
      requireAdmin(req);
      const body = await readJson(req);
      const id = String(body.id ?? body.judgementId ?? body.judgment_id ?? '').trim();
      if (!id) throw new HttpError(400, 'BAD_INPUT', '缺少裁决记录编号 id');
      const { judgement, override } = judgements.override(id, {
        decision: body.decision,
        reason: body.reason ?? body.note ?? '',
        operator: body.operator ?? body.by ?? '值班店长',
      });
      broadcast('judgement', { kind: 'override', judgement, override });
      return send(res, 200, { ok: true, id: judgement.id, judgement, override, persisted: judgements.persist });
    }
    if (p === '/api/ai/judgements' && m === 'GET') {
      requireAdmin(req);
      const id = url.searchParams.get('id');
      if (id) {
        const j = judgements.get(id);
        if (!j) throw new HttpError(404, 'NOT_FOUND', '未找到对应的 AI 裁决记录');
        return send(res, 200, { ok: true, judgement: j });
      }
      const limit = Number(url.searchParams.get('limit') || 50);
      return send(res, 200, { ok: true, judgements: judgements.list(limit), total: judgements.count });
    }
    if (p === '/api/settings/approval' && m === 'POST') {
      requireAdmin(req);
      const body=await readJson(req);
      orders.setApproval(body.requiresApproval);
      broadcast('hello',snapshot('approval'));
      return send(res,200,{ok:true,requiresApproval:orders.requiresApproval});
    }
    if (p === '/api/orders' && m === 'POST') {
      const body = await readJson(req);
      // 响应丢失时，顾客重试同一张单只补发回执，不再次入厨。
      let fingerprint;
      const deviceHash=diner(req), receipt=deviceHash?{deviceHash}:{};
      const id=body.requestId??req.headers['idempotency-key'];
      if (id !== undefined) {
        if (!/^[a-f0-9-]{32,36}$/i.test(id)) throw new HttpError(400, 'BAD_INPUT', '下单标识不正确');
        fingerprint = hash(JSON.stringify(body));
        receipt.requestHash=hash(deviceHash+':'+id);
        const previous = orders.orders.find(o => o.requestHash===receipt.requestHash ||
          (!o.requestHash && !deviceHash && o.fingerprint===fingerprint));
        if (previous) {
          if(previous.fingerprint!==fingerprint)throw new HttpError(409,'BAD_INPUT','该订单已提交，请核对原订单');
          return send(res, 200, { order: publicOrder(previous), replayed: true });
        }
      }
      const order = orders.create(body, menu.get(), fingerprint,receipt,menu.store?.guard());
      broadcast('order', { kind: 'new', order });
      return send(res, 201, { order: publicOrder(order) });
    }
    if (p === '/api/orders/export.csv' && m === 'GET') {
      requireAdmin(req);
      const date = formatTicketTime(Date.now()).slice(0, 10);
      res.writeHead(200, {
        ...SECURITY_HEADERS, 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="orders-${date}.csv"`,
      });
      return res.end(salesCsv(orders.list().filter(o=>!o.demo)));
    }
    if (p === '/api/orders' && m === 'GET') {
      requireAdmin(req);
      return send(res, 200, { orders: orders.list({ active: url.searchParams.get('active') === '1' }).map(publicOrder) });
    }
    if ((mm = /^\/api\/orders\/([a-f0-9]{10})$/.exec(p)) && m === 'GET') {
      const o = orders.get(mm[1]);
      if (!o) throw new HttpError(404, 'NOT_FOUND', '没有这张单');
      if(o.deviceHash && o.deviceHash!==diner(req) && !(adminPin&&req.headers['x-admin-pin']===adminPin))
        throw new HttpError(403,'NEED_DEVICE','请在原下单设备查看');
      return send(res, 200, { order: publicOrder(o) });
    }
    if ((mm = /^\/api\/orders\/([a-f0-9]{10})\/ack$/.exec(p)) && m === 'POST') {
      requireAdmin(req);
      if(orders.get(mm[1])?.awaitingApproval) throw new HttpError(409,'NEED_APPROVAL','请先确认接单');
      const before = orders.get(mm[1])?.ackAt;
      const order = orders.ack(mm[1]);
      if (!before) broadcast('order', { kind: 'ack', order });
      return send(res, 200, { order: publicOrder(order) });
    }
    if ((mm = /^\/api\/orders\/([a-f0-9]{10})\/status$/.exec(p)) && m === 'PATCH') {
      requireAdmin(req);
      const body = await readJson(req);
      const previous=orders.get(mm[1]);
      if (previous?.status===body.status) return send(res,200,{order:publicOrder(previous),replayed:true});
      const order = orders.setStatus(mm[1], String(body.status ?? ''));
      broadcast('order', { kind: 'status', order });
      return send(res, 200, { order: publicOrder(order) });
    }
    if (p === '/api/events' && m === 'GET') {
      const deviceHash=diner(req);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        ...SECURITY_HEADERS,
      });
      const role = url.searchParams.get('role');
      const staff = req.headers['x-admin-pin'] === adminPin ||
        (req.headers.cookie ?? '').split(/;\s*/).includes('staffStream=' + streamSession);
      const restricted = !!adminPin && (role === 'customer' || !staff);
      const client = {
        res,
        restricted,
        deviceHash,
        role,
        table: url.searchParams.get('table') || '',
        cid: url.searchParams.get('cid') || '',
        orderId: url.searchParams.get('order'),
      };
      res.write('retry: 1000\n');
      writeEvent(client, 'hello', snapshot(req.headers['last-event-id'] ? 'reconnect' : 'connect'));
      clients.add(client);
      res.on('close', () => clients.delete(client));
      return;
    }
    throw new HttpError(404, 'NOT_FOUND', '接口不存在');
  }

  function serveStatic(req, res, pathname) {
    let rel = pathname;
    let file;
    if (rel.startsWith('/lib/')) {
      const name = rel.slice(5);
      if (!SHARED_LIB.has(name)) return send(res, 404, { error: 'NOT_FOUND' });
      file = path.join(ROOT, 'lib', name);
    } else {
      if (rel === '/' || rel === '') rel = '/index.html';
      file = path.normalize(path.join(PUBLIC_DIR, rel));
      if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, { error: 'FORBIDDEN' });
      if (!fs.existsSync(file) && (rel === '/demo-autoplay.js' || rel === '/demo-autoplay.css')) {
        const rootAlt = path.join(ROOT, rel.slice(1));
        if (fs.existsSync(rootAlt)) file = rootAlt;
      }
    }
    fs.readFile(file, (err, buf) => {
      if (err) return send(res, 404, { error: 'NOT_FOUND', message: '页面不存在' });
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
      if(rel==='/index.html' && req.url.startsWith('/saig26/'))
        buf=Buffer.from(buf.toString().replace('src="/app.js"','src="./app.js"'));
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (/^\/saig26\/run\/17(?:\/~[\w-]+)?$/.test(url.pathname)) {
        res.writeHead(308,{Location:url.pathname+'/'+url.search});return res.end();
      }
      const pathname = normalizePathname(url.pathname);
      if (pathname.startsWith('/api/')) await api(req, res, url, pathname);
      else if (req.method === 'GET' || req.method === 'HEAD') serveStatic(req, res, pathname);
      else send(res, 405, { error: 'METHOD_NOT_ALLOWED' });
    } catch (e) {
      if (e.code==='STORE_CONFLICT') {
        // A second process changed the store. Discard stale objects before the next request.
        Object.assign(menu, new MenuStore({seedFile:menu.seedFile,stateFile:menu.stateFile,persist}));
        Object.assign(orders, new OrderStore({stateFile:orders.stateFile,persist}));
        Object.assign(judgements, new JudgementStore({stateFile:judgements.stateFile,persist}));
        return send(res,409,{error:e.code,message:e.message});
      }
      if (e instanceof HttpError) return send(res, e.status, { error: e.code, message: e.message, ...e.extra });
      if (!quiet) console.error(e);
      send(res, 500, { error: 'SERVER_ERROR', message: '服务器出错了，请重试' });
    }
  });
  server.keepAliveTimeout = 5000;

  if (listen) await new Promise((resolve, reject) => {
    server.once('error', (error) => { clearInterval(heartbeat); reject(error); });
    server.listen(port, host, resolve);
  });
  const actualPort = server.address()?.port ?? 0;
  const url = `http://localhost:${actualPort}`;

  async function close() {
    clearInterval(heartbeat);
    for (const c of clients) c.res.end();
    clients.clear();
    await new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }

  return { server, url, port: actualPort, close, menu, orders, judgements, lanUrls: () => lanUrls(actualPort) };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
  const app = await startServer({ persist: true });
  const lan = app.lanUrls();
  console.log(`陶仙居扫码点单已启动`);
  console.log(`  三端联演   ${app.url}/`);
  console.log(`  顾客点单   ${app.url}/?view=customer&table=3`);
  console.log(`  后厨出单   ${app.url}/?view=kitchen`);
  console.log(`  店主后台   ${app.url}/?view=admin`);
  if (lan.length) console.log(`  同一 Wi-Fi 手机扫码   ${lan[0]}/?view=customer&table=3`);
  const stop = async () => {
    await app.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
