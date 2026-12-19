import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CreditLedgerStore } from './lib/credit-judge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

/**
 * 反代前缀剥离：兼容 /saig26/run/14/~room/... 子路径部署。
 */
export function normalizePathname(rawPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname || '/');
  } catch {
    throw Object.assign(new Error('请求路径编码非法'), { status: 400 });
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    throw Object.assign(new Error('请求路径非法'), { status: 400 });
  }
  const stripped = decoded.replace(/^\/saig26\/run\/14(?:\/~[A-Za-z0-9_-]+)?(?=\/|$)/, '');
  return stripped || '/';
}

function parseOptionalInt(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
}

function sendJson(res, status, data) {
  const blob = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': blob.length,
    'Cache-Control': 'no-store'
  });
  res.end(blob);
}

async function readJsonBody(req, maxBytes = 262144) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw Object.assign(new Error('Payload too large'), { status: 413 });
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 });
  }
}

function serveStatic(res, reqPath) {
  const cleanRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, cleanRel);
  if (!resolved.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    res.writeHead(404);
    return res.end('Not Found');
  }
  const ext = path.extname(resolved).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store'
  });
  fs.createReadStream(resolved).pipe(res);
}

export function createAppServer({ dataDir = path.join(__dirname, 'data') } = {}) {
  const store = new CreditLedgerStore(dataDir);
  const sseClients = new Set();
  let sseSeq = 0;

  function writeSse(client, eventName, data) {
    if (client.res.destroyed || client.res.writableEnded) {
      sseClients.delete(client);
      return;
    }
    try {
      client.res.write(`id: ${sseSeq}\nevent: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }

  function broadcastState(reason = 'update') {
    sseSeq += 1;
    for (const client of sseClients) {
      const stateOpts = client.role === 'actor' && Number.isInteger(client.actorId)
        ? { role: 'actor', actorId: client.actorId }
        : {};
      writeSse(client, 'state', { ok: true, reason, ...store.getPublicState(stateOpts) });
    }
  }

  const heartbeat = setInterval(() => {
    for (const client of sseClients) {
      if (client.res.destroyed || client.res.writableEnded) {
        sseClients.delete(client);
        continue;
      }
      try {
        client.res.write(`event: ping\ndata: ${Date.now()}\n\n`);
      } catch {
        sseClients.delete(client);
      }
    }
  }, 15000);
  heartbeat.unref();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = normalizePathname(url.pathname);
      const method = req.method || 'GET';
      const actorRole = String(req.headers['x-actor-role'] || '').trim().toLowerCase();
      const headerActorId = parseOptionalInt(req.headers['x-actor-id']);

      if (pathname === '/api/health' && method === 'GET') {
        const s = store.getPublicState();
        return sendJson(res, 200, {
          ok: true,
          service: 'saig14-credit-governance',
          mode: 'node',
          port: Number(process.env.PORT || 8814),
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
          sseClients: sseClients.size,
          summary: s.summary,
          aiStats: s.aiStats,
          time: new Date().toISOString()
        });
      }

      if (pathname === '/api/events' && method === 'GET') {
        const qRole = url.searchParams.get('role');
        const qActor = parseOptionalInt(url.searchParams.get('actorId'));
        const isActorStream = (qRole === 'actor' || qRole === 'a' || qRole === 'b') && Number.isInteger(qActor);
        if (qRole === 'actor' && !Number.isInteger(qActor)) {
          return sendJson(res, 400, { ok: false, error: 'actorId 参数无效' });
        }
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        res.write('retry: 3000\n\n');
        const client = { res, role: isActorStream ? 'actor' : (qRole || 'dual'), actorId: isActorStream ? qActor : null };
        sseClients.add(client);
        sseSeq += 1;
        const initOpts = client.role === 'actor' ? { role: 'actor', actorId: client.actorId } : {};
        writeSse(client, 'state', { ok: true, reason: 'init', ...store.getPublicState(initOpts) });
        const cleanup = () => sseClients.delete(client);
        req.on('close', cleanup);
        res.on('close', cleanup);
        return;
      }

      if (pathname === '/api/state' && method === 'GET') {
        const qRole = url.searchParams.get('role');
        const qActor = parseOptionalInt(url.searchParams.get('actorId'));
        if (qRole === 'actor' && !Number.isInteger(qActor)) {
          return sendJson(res, 400, { ok: false, error: 'actorId 参数无效' });
        }
        const stateOpts = (qRole === 'actor' || Number.isInteger(qActor)) && Number.isInteger(qActor)
          ? { role: 'actor', actorId: qActor }
          : {};
        return sendJson(res, 200, { ok: true, ...store.getPublicState(stateOpts) });
      }

      if (pathname === '/api/entries' && method === 'POST') {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.entry)) return sendJson(res, 400, { ok: false, error: 'entry 必须为数组' });
        if (headerActorId !== null) {
          if (!Number.isInteger(headerActorId)) {
            return sendJson(res, 403, { ok: false, error: '无效的 X-Actor-Id' });
          }
          const [action, targetId, payload] = body.entry;
          if (Number.isInteger(action)) {
            if (headerActorId !== Number(targetId)) {
              return sendJson(res, 403, { ok: false, error: '写隔离拦截：只能以本人身份提交评价（X-Actor-Id 不匹配）' });
            }
          } else if (action === 'create') {
            if (headerActorId !== Number(payload?.from) && headerActorId !== Number(payload?.to)) {
              return sendJson(res, 403, { ok: false, error: '写隔离拦截：只能创建本人参与的互助任务' });
            }
          } else if (['done', 'cancel', 'breach'].includes(action)) {
            const targetOrder = store.getOrderById(targetId);
            if (targetOrder && targetOrder.from !== headerActorId && targetOrder.to !== headerActorId) {
              return sendJson(res, 403, { ok: false, error: '写隔离拦截：只能操作本人参与的订单' });
            }
          }
        }
        const stateOpts = Number.isInteger(headerActorId) ? { role: 'actor', actorId: headerActorId } : {};
        const state = store.applyEntry(body.entry, stateOpts);
        broadcastState('entry');
        return sendJson(res, 200, { ok: true, state });
      }

      if (pathname === '/api/cases/appeal' && method === 'POST') {
        const body = await readJsonBody(req);
        const effectiveActorId = Number.isInteger(headerActorId)
          ? headerActorId
          : parseOptionalInt(body.actorId);
        if (Number.isNaN(effectiveActorId)) {
          return sendJson(res, 400, { ok: false, error: 'actorId 参数无效' });
        }
        const resAppeal = store.applyAppeal({
          key: body.key,
          orderId: body.orderId,
          appealText: body.appealText,
          reason: body.reason,
          actorId: effectiveActorId,
          role: actorRole || body.role || 'actor'
        });
        broadcastState('appeal');
        return sendJson(res, 200, resAppeal);
      }

      if (pathname === '/api/cases/decision' && method === 'POST') {
        if (actorRole === 'a' || actorRole === 'b') {
          return sendJson(res, 403, { ok: false, error: '写隔离拦截：同学手机端禁止直接裁决异常案件，请通过申诉通道提交' });
        }
        const body = await readJsonBody(req);
        const resDec = store.applyReviewDecision({
          key: body.key,
          decision: body.decision,
          reason: body.reason,
          reviewer: body.reviewer
        });
        broadcastState('decision');
        return sendJson(res, 200, resDec);
      }

      if (pathname === '/api/cases/ai-adjudicate' && method === 'POST') {
        if (actorRole === 'a' || actorRole === 'b') {
          return sendJson(res, 403, { ok: false, error: '写隔离拦截：同学手机端禁止直接触发 AI 仲裁放行，请提交申诉由治理台审核' });
        }
        const body = await readJsonBody(req);
        const result = await store.adjudicateCase({
          key: String(body.key || ''),
          appealText: String(body.appealText || ''),
          autoApply: body.autoApply !== false,
          skipRemote: body.skipRemote === true
        });
        broadcastState('ai-adjudicate');
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/ai/judge' && method === 'POST') {
        const body = await readJsonBody(req);
        const input = body.input ?? body.text ?? '';
        if (!String(input).trim()) return sendJson(res, 400, { ok: false, error: '待裁决内容不能为空' });
        const result = await store.judgeRaw({
          scenario: String(body.scenario || '互评反刷分与信用仲裁'),
          input,
          context: body.context || {},
          skipRemote: body.skipRemote === true
        });
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/import' && method === 'POST') {
        if (actorRole === 'a' || actorRole === 'b') {
          return sendJson(res, 403, { ok: false, error: '写隔离拦截：同学手机端禁止批量导入' });
        }
        const body = await readJsonBody(req, 1024 * 1024);
        const resImp = store.importBatch(String(body.text || ''), String(body.format || 'auto'));
        if (resImp.ok) broadcastState('import');
        return sendJson(res, resImp.ok ? 200 : 400, resImp);
      }

      if (pathname === '/api/report' && method === 'GET') {
        return sendJson(res, 200, store.getReport());
      }

      if (pathname === '/api/reset' && method === 'POST') {
        const body = await readJsonBody(req);
        const state = store.reset(Boolean(body.clearLog));
        broadcastState('reset');
        return sendJson(res, 200, { ok: true, state });
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { ok: false, error: 'Not Found' });
      }

      return serveStatic(res, pathname);
    } catch (err) {
      return sendJson(res, err.status || 400, { ok: false, error: err.message || '请求错误' });
    }
  });

  server.on('close', () => {
    clearInterval(heartbeat);
    for (const client of sseClients) {
      try { client.res.end(); } catch {}
    }
    sseClients.clear();
  });

  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 8814);
  const host = process.env.HOST || '127.0.0.1';
  const server = createAppServer();
  server.listen(port, host, () => {
    console.log(`SAIG #14 backend listening on http://${host}:${port}`);
  });
}
