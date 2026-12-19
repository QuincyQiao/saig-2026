import {relay} from './lib/relay.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrivacyGuardStore } from './lib/privacy-judge.mjs';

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
    const err = new Error('请求路径编码非法');
    err.status = 400;
    throw err;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) {
    const err = new Error('请求路径非法');
    err.status = 400;
    throw err;
  }
  const stripped = decoded.replace(/^\/saig26\/run\/12(?:\/~[A-Za-z0-9_-]+)?(?=\/|$)/, '');
  return stripped || '/';
}

function isPeerForbiddenPath(pathname) {
  return (
    pathname === '/api/policy' ||
    pathname.startsWith('/api/policy/') ||
    /^\/api\/approvals\/[^/]+\/resolve$/.test(pathname) ||
    /^\/api\/peers\/[^/]+\/block$/.test(pathname) ||
    /^\/api\/messages\/[^/]+\/override$/.test(pathname) ||
    pathname === '/api/audit' ||
    pathname.startsWith('/api/audit/') ||
    pathname === '/api/reset' ||
    pathname.startsWith('/api/lab/') ||
    pathname.startsWith('/api/stress/') ||
    pathname === '/api/ai/judge'
  );
}

function sendJson(res, status, data) {
  const blob = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': blob.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  res.end(blob);
}

async function readJsonBody(req, maxBytes = 65536) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      const err = new Error('Payload too large');
      err.status = 413;
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('Invalid JSON');
    err.status = 400;
    throw err;
  }
}

function serveStatic(res, reqPath, method = 'GET') {
  const cleanRel = reqPath === '/' ? 'index.html' : reqPath.replace(/^\/+/, '');
  const resolved = path.resolve(PUBLIC_DIR, cleanRel);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep)) {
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
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer'
  });
  if (method === 'HEAD') return res.end();
  fs.createReadStream(resolved).pipe(res);
}

export function createAppServer({ dataDir = path.join(__dirname, 'data'), requireDevice = false } = {}) {
  const store = new PrivacyGuardStore(dataDir);
  const sseClients = new Set();
  let sseSeq = 0;
  const peers=new Set(['林同学','陈同学','唐同学']);
  const requirePeer=who=>{
    if(!peers.has(who))throw Object.assign(Error('请使用当前的虚拟同学'),{status:400});
    return who;
  };
  const room=relay(path.join(dataDir,'relay.json'),(role,target)=>
    role==='owner'?{role}:role==='peer'&&peers.has(target)?{role,target}:null,()=>{
     for(const c of sseClients)c.res.end();sseClients.clear()
    },requireDevice);

  function statePayloadForClient(client, reason = 'update') {
    if (client.role === 'peer') {
      return { ok: true, reason, ...store.getPeerState(client.who) };
    }
    return { ok: true, reason, ...store.getPublicState(),linked:room.participants() };
  }

  function writeSse(client, event, data) {
    if (client.res.writableEnded || client.res.destroyed) {
      sseClients.delete(client);
      return;
    }
    if (client.res.writableLength > 2 * 1024 * 1024) {
      sseClients.delete(client);
      client.res.destroy();
      return;
    }
    client.res.write(`id: ${sseSeq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  function broadcastState(reason = 'update') {
    if (!sseClients.size) return;
    sseSeq += 1;
    let ownerJson = null;
    const peerCache = new Map();
    for (const client of sseClients) {
      if (client.role === 'peer') {
        if (!peerCache.has(client.who)) {
          peerCache.set(client.who, JSON.stringify({ ok: true, reason, ...store.getPeerState(client.who) }));
        }
        if (!client.res.writableEnded && !client.res.destroyed) {
          client.res.write(`id: ${sseSeq}\nevent: state\ndata: ${peerCache.get(client.who)}\n\n`);
        }
      } else {
        if (ownerJson === null) {
          ownerJson = JSON.stringify({ ok: true, reason, ...store.getPublicState(),linked:room.participants() });
        }
        if (!client.res.writableEnded && !client.res.destroyed) {
          client.res.write(`id: ${sseSeq}\nevent: state\ndata: ${ownerJson}\n\n`);
        }
      }
    }
  }

  const heartbeat = setInterval(() => {
    if (store.expire()) {
      broadcastState('expire');
    }
    const ts = Date.now();
    for (const client of sseClients) {
      if (client.res.writableEnded || client.res.destroyed) {
        sseClients.delete(client);
        continue;
      }
      client.res.write(`event: ping\ndata: ${ts}\n\n`);
    }
  }, 15000);
  heartbeat.unref();

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = normalizePathname(url.pathname);
      const method = req.method || 'GET';
      const seat=await room.route(req,res,pathname);
      if(seat===false){if(pathname==='/api/link'&&res.statusCode===200)broadcastState('relay');return}
      const reject=()=>sendJson(res,403,{ok:false,error:'此操作须由对应的同学本人完成'});
      const headerRole = String(req.headers['x-actor-role'] || '').trim().toLowerCase();
      const actorRole=seat&&seat.role!=='desk'?seat.role:headerRole;
      if(seat?.role==='peer'){
        if((headerRole&&headerRole!=='peer')||(url.searchParams.has('role')&&url.searchParams.get('role')!=='peer')||
           (url.searchParams.has('who')&&url.searchParams.get('who')!==seat.target))return reject();
        url.searchParams.set('who',seat.target);
      }
      if(seat?.role==='owner'&&(pathname==='/api/messages'||pathname==='/api/reset'||headerRole==='peer'))return reject();
      if(seat?.role==='desk'&&method!=='GET'&&((seat.linked.includes('owner')&&isPeerForbiddenPath(pathname))||
          (seat.linked.includes('peer')&&pathname==='/api/messages')))return reject();

      if (actorRole === 'peer' && isPeerForbiddenPath(pathname)) {
        return sendJson(res, 403, { ok: false, error: '当前为外部询问方视角，无权访问主人控制台接口' });
      }

      if (pathname === '/api/health' && method === 'GET') {
        return sendJson(res, 200, {
          ok: true,
          storage: 'sqlite', service: 'saig12-privacy-guard',
          mode: 'node',
          port: Number(process.env.PORT || 8812),
          sseClients: sseClients.size,
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
          ...(seat?.role==='peer'?{}:{aiStats:store.getPublicState().aiStats}),
          time: new Date().toISOString()
        });
      }

      if (pathname === '/api/lan' && method === 'GET') {
        const activePort = server.address()?.port || Number(process.env.PORT || 8812);
        return sendJson(res, 200, {
          ok: true,
          urls: lanUrls(activePort),
          local: `http://127.0.0.1:${activePort}`
        });
      }

      if (pathname === '/api/events' && method === 'GET') {
        const qRole = String(url.searchParams.get('role') || '').trim().toLowerCase();
        const role = actorRole === 'peer' || qRole === 'peer' ? 'peer' : (qRole === 'owner' ? 'owner' : 'dual');
        const who = requirePeer(String(url.searchParams.get('who') || '林同学').trim().slice(0, 24) || '林同学');
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer'
        });
        const client = { res, role, who };
        res.write('retry: 1000\n');
        sseSeq += 1;
        writeSse(client, 'state', statePayloadForClient(client, req.headers['last-event-id'] ? 'reconnect' : 'connect'));
        sseClients.add(client);
        req.on('close', () => sseClients.delete(client));
        res.on('close', () => sseClients.delete(client));
        return;
      }

      if (pathname === '/api/state' && method === 'GET') {
        const queryRole = String(url.searchParams.get('role') || '').trim().toLowerCase();
        if (actorRole === 'peer' || queryRole === 'peer') {
          const who = requirePeer(String(url.searchParams.get('who') || '林同学').trim().slice(0, 24) || '林同学');
          return sendJson(res, 200, { ok: true, ...store.getPeerState(who) });
        }
        return sendJson(res, 200, { ok: true, ...store.getPublicState(),linked:room.participants() });
      }

      if (pathname === '/api/policy' && method === 'PUT') {
        const body = await readJsonBody(req);
        const state = store.updatePolicy(body);
        broadcastState('policy');
        return sendJson(res, 200, { ok: true, ...state });
      }

      if (pathname === '/api/policy/export' && method === 'GET') {
        const state = store.getPublicState();
        const payload = JSON.stringify({ version: 1, fields: state.prefs }, null, 2);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="tuntun-policy.json"'
        });
        return res.end(payload);
      }

      if (pathname === '/api/policy/import' && method === 'POST') {
        const body = await readJsonBody(req);
        const raw = typeof body.raw === 'string' ? body.raw : JSON.stringify(body);
        const result = store.importPolicyRaw(raw);
        if (result.ok) broadcastState('policy_import');
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      if (pathname === '/api/messages' && method === 'POST') {
        const body = await readJsonBody(req);
        const who = String(body.who || '林同学').trim().slice(0, 24) || '林同学';
        const input = typeof body.input === 'string' ? body.input : '';
        if (!input.trim()) return sendJson(res, 400, { ok: false, error: '消息不能为空' });
        if(seat?.role==='peer'&&seat.target!==who)return reject();
        const result=await store.sendMessage(requirePeer(who),input,req.headers['idempotency-key']||'');
        broadcastState('message');
        if (actorRole === 'peer' || String(body.role || '').toLowerCase() === 'peer') {
          return sendJson(res, 200, {
            ok: true,
            item: store.toPeerMessage(result.item),
            state: store.getPeerState(who)
          });
        }
        return sendJson(res, 200, { ok: true, ...result });
      }

      if (pathname === '/api/ai/judge' && method === 'POST') {
        const body = await readJsonBody(req);
        const input = typeof body.input === 'string' ? body.input : (typeof body.text === 'string' ? body.text : '');
        if (!input.trim()) return sendJson(res, 400, { ok: false, error: '待裁决文本不能为空' });
        const resJudge = await store.judgeInput({
          input,
          who: peers.has(body.who)?body.who:'模拟同学',
          scenario: String(body.scenario || 'AI 隐私与隐蔽套话自动裁决').slice(0, 120),
          context: body.context || {},
          recordAudit: body.recordAudit !== false,
          skipRemote: body.skipRemote === true
        });
        if (body.recordAudit !== false) broadcastState('ai_judge');
        return sendJson(res, 200, {
          ...resJudge.verdict,
          evalResult: resJudge.evalResult,
          state: store.getPublicState()
        });
      }

      const approveMatch = /^\/api\/approvals\/(\d+)\/resolve$/.exec(pathname);
      if (approveMatch && method === 'POST') {
        const id = Number(approveMatch[1]);
        const body = await readJsonBody(req);
        const result = store.resolveApproval(id, {
          allow: body.allow,
          overrideNote: typeof body.overrideNote === 'string' ? body.overrideNote : ''
        });
        if (result.ok) broadcastState('approval');
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      const overrideMatch = /^\/api\/messages\/(\d+)\/override$/.exec(pathname);
      if (overrideMatch && method === 'POST') {
        const id = Number(overrideMatch[1]);
        const body = await readJsonBody(req);
        if(!['OWNER_CONFIRMED','BLOCK_AND_BLACKLIST'].includes(body.overrideDecision))return reject();
        const result = store.overrideLatestMessage(requirePeer(String(body.who || '林同学')), id, {
          overrideDecision: String(body.overrideDecision || 'OWNER_CONFIRMED'),
          note: String(body.note || '')
        });
        if (result.ok) broadcastState('override');
        return sendJson(res, result.ok ? 200 : 404, result);
      }

      const blockMatch = /^\/api\/peers\/([^/]+)\/block$/.exec(pathname);
      if (blockMatch && method === 'POST') {
        const who = decodeURIComponent(blockMatch[1]);
        const body=await readJsonBody(req);
        const result = store.toggleBlock(requirePeer(who),body.blocked);
        broadcastState('block');
        return sendJson(res, 200, result);
      }

      if (pathname === '/api/lab/batch' && method === 'POST') {
        const out = store.runBatch();
        broadcastState('lab_batch');
        return sendJson(res, 200, out);
      }

      const stressMatch = /^\/api\/stress\/([a-z]+)$/.exec(pathname);
      if (stressMatch && method === 'POST') {
        const result = store.runStress(stressMatch[1]);
        if (result.ok) broadcastState('stress');
        return sendJson(res, result.ok ? 200 : 400, result);
      }

      if (pathname === '/api/audit/export' && method === 'GET') {
        const format = url.searchParams.get('format') || 'json';
        const filters = {
          who: url.searchParams.get('who') || '',
          category: url.searchParams.get('category') || '',
          type: url.searchParams.get('type') || '',
          query: url.searchParams.get('query') || ''
        };
        const { body } = store.exportAudit(filters, format);
        res.writeHead(200, {
          'Content-Type': format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="tuntun-audit.${format}"`
        });
        return res.end(body);
      }

      if (pathname === '/api/reset' && method === 'POST') {
        const out = { ok: true, ...store.reset() };
        broadcastState('reset');
        return sendJson(res, 200, out);
      }

      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { ok: false, error: 'Not Found' });
      }

      if (method !== 'GET' && method !== 'HEAD') {
        return sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      }
      return serveStatic(res, pathname, method);
    } catch (err) {
      const code = err.status || 500;
      sendJson(res, code, { ok: false, error: code>=500?'暂时无法处理，请稍后重试':err.message });
    }
  });

  server.on('close', () => {
    clearInterval(heartbeat);
    for (const client of sseClients) {
      try {
        client.res.end();
      } catch {}
    }
    sseClients.clear();
  });

  return server;
}

const isMain = process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 8812);
  const host = process.env.HOST || '127.0.0.1';
  const server = createAppServer({dataDir:process.env.DATA_DIR||undefined,requireDevice:true});
  server.listen(port, host, () => {
    console.log(`SAIG #12 backend listening on http://${host}:${server.address().port}`);
  });
}
