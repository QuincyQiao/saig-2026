import {staffAccess} from './lib/staff-access.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {guideQuery,narrate} from './lib/narration.mjs';
import {answerStream} from './lib/sentence-stream.mjs';
import { getBuildings, getBuildingById, loadArchive } from './lib/qa.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { askHeritageWithWorkAI } from './lib/work-ai.mjs';
import { createAuditStore, DEFAULT_AUDIT_PATH, judgeHistoricalQuery } from './lib/judge.mjs';
import { qrSvg } from './lib/qr.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const SOURCES_MD_PATH = path.resolve(__dirname, '出处清单.md');
const DEFAULT_QA_LOG_PATH = path.resolve(__dirname, 'data', 'qa-log.jsonl');
const STATIC_ALLOWLIST = new Set([
  '/index.html',
  '/styles.css',
  '/conversation.js','/conversation.css','/guide.js','/guide.css',
  '/app.js',
  '/voice-player.js',
  '/tour.html',
  '/curator.html',
  '/qr.js',
  '/demo-autoplay.js',
  '/demo-autoplay.css'
]);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8'
};

export function stripBasePath(rawPath) {
  return String(rawPath || '/').replace(/^\/saig26\/run\/[^/]+(?:\/~[^/]+)?(?=\/|$)/, '') || '/';
}

/** 选取本机局域网 IPv4 地址，优先常见内网段，用于门牌二维码扫码直达 */
export function pickLanIPv4() {
  const nets = os.networkInterfaces();
  const candidates = [];
  for (const list of Object.values(nets)) {
    for (const addr of list || []) {
      if (addr && addr.family === 'IPv4' && !addr.internal && addr.address) {
        candidates.push(addr.address);
      }
    }
  }
  const preferred = candidates.find((ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));
  return preferred || candidates[0] || '127.0.0.1';
}

function extractGatewayPrefix(rawPathname) {
  const match = String(rawPathname || '').match(/^(\/saig26\/run\/[^/]+(?:\/~[^/]+)?)(?=\/|$)/);
  return match ? match[1] : '';
}

function resolveTourBaseUrl(req, url, fallbackPort) {
  const fwdHost = req.headers['x-forwarded-host']
    ? String(req.headers['x-forwarded-host']).split(',')[0].trim()
    : '';
  const fwdProto = req.headers['x-forwarded-proto']
    ? String(req.headers['x-forwarded-proto']).split(',')[0].trim()
    : 'https';
  const forwarded=String(req.headers['x-forwarded-prefix']||'').split(',')[0].trim().replace(/\/+$/,'');
  const prefix = extractGatewayPrefix(decodeURIComponent(url.pathname)) ||
    (/^\/[a-zA-Z0-9_.~/-]+$/.test(forwarded)&&!forwarded.includes('..')&&!forwarded.includes('//')?forwarded:'');
  if (fwdHost && /^[\w.\-:\[\]]+$/.test(fwdHost)) {
    return `${fwdProto === 'http' ? 'http' : 'https'}://${fwdHost}${prefix}/tour.html`;
  }
  const rawHost = String(req.headers.host || '').trim();
  const hostname = rawHost.replace(/:\d+$/, '').toLowerCase();
  if (rawHost && prefix) return `http://${rawHost}${prefix}/tour.html`;
  if (rawHost && !['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(hostname)) {
    return `http://${rawHost}${prefix}/tour.html`;
  }
  const portPart = (rawHost.match(/:(\d+)$/)?.[1]) || String(fallbackPort || 8823);
  return `http://${pickLanIPv4()}:${portPart}${prefix}/tour.html`;
}

/** 游客提问日志脱敏：掩码手机号、证件号、邮箱与控制字符，绝不记录身份或网络信息 */
export function sanitizeQaQuestion(rawText) {
  const clean = String(rawText || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const masked = clean
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[已脱敏邮箱]')
    .replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, '1**********')
    .replace(/(?<!\d)\d{15,18}[Xx]?(?!\d)/g, '[已脱敏证件号]');
  return masked.length > 200 ? `${masked.slice(0, 200)}…` : masked;
}

function createQaLogStore(logFilePath) {
  const readAll = () => {
    if (!fs.existsSync(logFilePath)) return [];
    const raw = fs.readFileSync(logFilePath, 'utf8');
    const rows = [];
    for (const line of raw.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === 'object') rows.push(parsed);
      } catch {
        // 忽略损坏行，保证历史日志可用
      }
    }
    return rows;
  };

  const receipts=logFilePath+'.receipts';
  const acknowledged=()=>new Set(fs.existsSync(receipts)?fs.readFileSync(receipts,'utf8').split('\n').filter(Boolean):[]);
  return {
    acknowledge(id){
      if(!readAll().some(row=>row.id===id&&row.unverified))return false;
      if(!acknowledged().has(id))fs.appendFileSync(receipts,id+'\n',{mode:0o600});
      return true;
    },
    append(entry) {
      fs.mkdirSync(path.dirname(logFilePath), { recursive: true });
      fs.appendFileSync(logFilePath, JSON.stringify(entry) + '\n', 'utf8');
      return entry;
    },
    list({ limit = 60, onlyUnverified = false } = {}) {
      const ack=acknowledged();
      const all=readAll().map(row=>({...row,acknowledged:ack.has(row.id)}));
      const unverifiedCount = all.filter((item) => item.unverified === true).length;
      const filtered = onlyUnverified ? all.filter((item) => item.unverified === true) : all;
      const cap = Math.max(1, Math.min(200, Number(limit) || 60));
      return {
        total: all.length,
        unverifiedCount,
        logs: filtered.slice(-cap).reverse()
      };
    }
  };
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendText(res, status, text) {
  const body = Buffer.from(String(text), 'utf8');
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function isAllowedOrigin(req, env) {
  if (!req.headers.origin) return true;
  let originHost = '';
  try {
    originHost = new URL(req.headers.origin).host;
  } catch {
    return false;
  }
  const allowedHosts = new Set(
    [
      req.headers.host,
      ...(req.headers['x-forwarded-host'] ? String(req.headers['x-forwarded-host']).split(',') : [])
    ]
      .filter(Boolean)
      .map((h) => String(h).trim())
  );
  if (allowedHosts.has(originHost)) return true;
  const trustProxy = Boolean(env.SAIG_AI_SOCKET || process.env.SAIG_AI_SOCKET) || env.SAIG_TRUST_PROXY === '1';
  if (
    trustProxy &&
    (req.headers['sec-fetch-site'] === 'same-origin' ||
      originHost === 'example.invalid' ||
      originHost.endsWith('.example.invalid'))
  ) {
    return true;
  }
  return false;
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        // Drain the remainder so the client can receive the 413 response.
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size > maxBytes) return;
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        const body = JSON.parse(raw);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
        resolve(body);
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function isAllowedStaticPath(clean) {
  if (STATIC_ALLOWLIST.has(clean)) return true;
  if (clean === '/audio/manifest.json') return true;
  if (/^\/audio\/c_[0-9a-f]{8,16}\.mp3$/i.test(clean)) return true;
  if (/^\/img\/[a-z0-9-]+\.(?:webp|jpe?g|png)$/i.test(clean)) return true;
  return false;
}

function serveStatic(res, reqPath, headOnly = false) {
  const clean = reqPath === '/' ? '/index.html' : reqPath;
  if (!isAllowedStaticPath(clean)) {
    return sendText(res, 404, 'Not Found');
  }
  const resolved = path.resolve(PUBLIC_DIR, `.${clean}`);
  if (!resolved.startsWith(PUBLIC_DIR + path.sep)) {
    return sendText(res, 403, 'Forbidden');
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    return sendText(res, 404, 'Not Found');
  }
  const ext = path.extname(resolved).toLowerCase();
  const content = fs.readFileSync(resolved);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': content.length,
    'Cache-Control': 'no-cache'
  });
  res.end(headOnly ? undefined : content);
}

// The model may order complete cited clauses and choose a fixed introduction.
// Never send a visitor's question, accept generated prose or alter a citation.
export async function arrange(result, env = process.env, request = fetch) {
  if (result.unverified || result.matchedBuildings.length !== 1 || !result.sources.length) return result;
  const { SAIG_AI_BASE_URL: base, SAIG_AI_API_KEY: key, SAIG_AI_MODEL: model } = env;
  if (!base || !key || !model) return result;
  try {
    const url = new URL(base);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return result;
    if (url.username || url.password || url.search || url.hash) return result;
    if (!url.pathname.endsWith('/chat/completions')) url.pathname = url.pathname.replace(/\/+$/, '') + '/chat/completions';
    const name = result.lang === 'en' ? result.matchedBuildings[0].nameEn : result.matchedBuildings[0].name;
    if (!result.answer.startsWith(name + ' · ')) return result;
    const clauses = result.answer.slice(name.length + 3).split('\n');
    const leads = result.lang === 'en' ? ['', 'Archive guide ·', 'A closer look at'] : ['', '据公开资料', '走近'];
    const response = await request(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(1250),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 100,
        messages: [
          {
            role: 'system',
            content:
              'Organize this guide for fluent narration. Return only JSON with lead (index into leads) and order (all clause indices once, zero-based). Put visitor notices last. No prose.'
          },
          { role: 'user', content: JSON.stringify({ name, leads, clauses }) }
        ]
      })
    });
    if (!response.ok) return result;
    const { lead, order } = JSON.parse((await response.json()).choices[0].message.content);
    if (
      !Number.isInteger(lead) ||
      leads[lead] === undefined ||
      !Array.isArray(order) ||
      order.length !== clauses.length ||
      new Set(order).size !== clauses.length ||
      order.some((i) => !Number.isInteger(i) || i < 0 || i >= clauses.length)
    ) {
      return result;
    }
    const prefix = leads[lead] ? leads[lead] + (result.lang === 'en' ? ' ' : lead === 1 ? '，' : '') : '';
    return { ...result, answer: prefix + name + ' · ' + order.map((i) => clauses[i]).join('\n') };
  } catch {
    return result;
  }
}

export function createServer({ env = process.env, request = fetch, auditFilePath, dataDir, qaLogPath } = {}) {
  const resolvedAuditPath =
    auditFilePath ||
    (dataDir ? path.join(dataDir, 'judge-audit.json') : env.SAIG_JUDGE_AUDIT_PATH || DEFAULT_AUDIT_PATH);
  const resolvedQaLogPath =
    qaLogPath ||
    (dataDir ? path.join(dataDir, 'qa-log.jsonl') : env.SAIG_QA_LOG_PATH || DEFAULT_QA_LOG_PATH);
  const auditStore = createAuditStore(resolvedAuditPath);
  const qaLogStore = createQaLogStore(resolvedQaLogPath);
  const access=staffAccess({appId:'moyi-23',appTitle:'老街导览编辑室',dataDir:dataDir||path.dirname(resolvedQaLogPath),env});

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = stripBasePath(decodeURIComponent(url.pathname));
      const method = (req.method || 'GET').toUpperCase();
      if(method==='GET'&&pathname==='/'&&!url.pathname.endsWith('/')){
        res.writeHead(302,{Location:url.pathname+'/'+url.search});return res.end();
      }
      if(await access.handle(req,res,url,pathname,{
        privateApi:/^\/api\/(?:curator\/|ai\/(?:judgements|judge\/override))/.test(pathname),
        privatePage:pathname==='/curator.html'
      }))return;

      if ((method === 'GET' || method === 'HEAD') && pathname === '/api/health') {
        const archive = loadArchive();
        const hasSocket = Boolean(env.SAIG_AI_SOCKET);
        const offline = env.SAIG_AI_OFFLINE === '1';
        const payload = {
          ok: true,
          service: 'jiangan-old-street-story-agent',
          orderId: '#23',
          aiSocket: hasSocket,
          workAiAvailable: isWorkAiAvailable(env),
          aiMode: offline ? 'offline' : hasSocket ? 'socket' : 'local-reasoning-engine',
          judgeEndpoint: './api/ai/judge',
          judgementCount: auditStore.count(),
          overrideCount: auditStore.overrideCount(),
          buildingCount: archive.buildings.length,
          sourceDocument: archive.meta.sourceDocument,
          checkedAt: archive.meta.checkedAt,
          reviewedAt: archive.meta.reviewedAt,
          timestamp: new Date().toISOString()
        };
        if (method === 'HEAD') {
          const body = JSON.stringify(payload);
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': Buffer.byteLength(body),
            'Cache-Control': 'no-store'
          });
          return res.end();
        }
        return sendJson(res, 200, payload);
      }

      if (method === 'GET' && pathname === '/api/buildings') {
        const id = url.searchParams.get('id');
        const archive = loadArchive();
        if (id) {
          const item = getBuildingById(id);
          if (!item) return sendJson(res, 404, { ok: false, error: 'Building not found' });
          return sendJson(res, 200, { ok: true, meta: archive.meta, building: item });
        }
        return sendJson(res, 200, {
          ok: true,
          meta: archive.meta,
          count: archive.buildings.length,
          buildings: getBuildings()
        });
      }

      if (method === 'GET' && pathname === '/api/sources') {
        const download = url.searchParams.get('download');
        const markdown = fs.existsSync(SOURCES_MD_PATH) ? fs.readFileSync(SOURCES_MD_PATH, 'utf8') : '';
        if (download === '1' || download === 'true') {
          const buf = Buffer.from(markdown, 'utf8');
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            'Content-Type': 'text/markdown; charset=utf-8',
            'Content-Disposition':
              "attachment; filename=\"sources-list.md\"; filename*=UTF-8''%E5%87%BA%E5%A4%84%E6%B8%85%E5%8D%95.md",
            'Content-Length': buf.length
          });
          res.end(buf);
          return;
        }
        const archive = loadArchive();
        const items = archive.buildings.map((b) => ({
          order: b.order,
          id: b.id,
          name: b.name,
          address: b.address,
          year: b.year,
          price: b.price,
          hours: b.hours,
          page: b.page,
          sources: b.sources,
          nullFields: [...(b.price.raw === null ? ['price'] : []), ...(b.hours.raw === null ? ['hours'] : [])]
        }));
        return sendJson(res, 200, {
          ok: true,
          meta: archive.meta,
          count: items.length,
          items,
          markdown
        });
      }

      if (method === 'POST' && pathname === '/api/ask') {
        if (!isAllowedOrigin(req, env)) {
          return sendJson(res, 403, { ok: false, error: 'Invalid origin' });
        }
        const body = await readJsonBody(req);
        const question = typeof body.question === 'string' ? body.question : '';
        const lang = body.lang === 'en' ? 'en' : body.lang === 'zh' ? 'zh' : undefined;
        const rawBuildingId = typeof body.buildingId === 'string' ? body.buildingId.trim() : '';
        const validBuilding = rawBuildingId ? getBuildingById(rawBuildingId) : null;
        const buildingId = validBuilding ? validBuilding.id : undefined;
        let result;
        const query={question,lang,buildingId,repeat:body.repeat};
        if (isWorkAiAvailable(env)) {
          result = await askHeritageWithWorkAI({...query,env});
        } else {
          const localRes = narrate(await arrange(guideQuery(query), env, request),query);
          result = {
            ...localRes,
            citations: localRes.sources || [],
            model_source: 'local-archive-engine',
            aiMode: 'local-fallback',
            aiModel: 'local-fallback'
          };
        }
        const cleanQuestion = sanitizeQaQuestion(question);
        if (cleanQuestion) {
          const primaryBuilding = result.matchedBuildings?.[0] || validBuilding || null;
          const primaryName = primaryBuilding
            ? (typeof primaryBuilding.name === 'string' ? primaryBuilding.name : primaryBuilding.name?.zh || null)
            : null;
          qaLogStore.append({
            id: `QAL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            buildingId: primaryBuilding ? primaryBuilding.id : null,
            buildingName: primaryName,
            matchedBuildingIds: (result.matchedBuildings || []).map((b) => b.id),
            question: cleanQuestion,
            lang: result.lang,
            unverified: Boolean(result.unverified),
            guardReason: result.unverified ? result.guardReason || 'not_in_verified_archive' : null,
            sourceIds: (result.sources || []).map((s) => s.id),
            model_source: result.model_source || 'local-archive-engine',
            channel: ['tour', 'curator', 'pc'].includes(body.channel) ? body.channel : 'pc',
            createdAt: new Date().toISOString()
          });
        }
        return answerStream(req,res,{ok:true,question,...result},sendJson);
      }

      if (method==='POST' && pathname==='/api/curator/acknowledge'){
        if(!isAllowedOrigin(req,env) || (!access.hasSession(req)&&env.CURATOR_PIN&&req.headers['x-curator-pin']!==env.CURATOR_PIN))
          return sendJson(res,403,{ok:false,error:'需要策展室权限'});
        const {id}=await readJsonBody(req);
        return qaLogStore.acknowledge(id)?sendJson(res,200,{ok:true,id}):sendJson(res,404,{ok:false,error:'未找到待核查记录'});
      }
      if (method === 'GET' && pathname === '/api/curator/logs') {
        const reqRole = String(req.headers['x-saig-role'] || url.searchParams.get('role') || '').toLowerCase();
        if (reqRole === 'visitor' || reqRole === 'tour') {
          return sendJson(res, 403, { ok: false, error: 'Curator role required' });
        }
        const expectedPin = env.CURATOR_PIN || '';
        if (!access.hasSession(req) && expectedPin && String(req.headers['x-curator-pin'] || '') !== expectedPin) {
          return sendJson(res, 403, { ok: false, error: 'Invalid curator pin' });
        }
        const limit = url.searchParams.get('limit');
        const onlyUnverified =
          url.searchParams.get('unverified') === '1' || url.searchParams.get('filter') === 'unverified';
        const data = qaLogStore.list({ limit, onlyUnverified });
        const fallbackPort = server.address()?.port || Number(env.PORT) || 8823;
        return sendJson(res, 200, {
          ok: true,
          lanIp: pickLanIPv4(),
          tourBaseUrl: resolveTourBaseUrl(req, url, fallbackPort),
          ...data
        });
      }

      const qrMatch = pathname.match(/^\/api\/buildings\/([A-Za-z0-9_-]{1,64})\/qrcode\.svg$/);
      if ((method === 'GET' || method === 'HEAD') && qrMatch) {
        const building = getBuildingById(qrMatch[1]);
        if (!building) {
          return sendJson(res, 404, { ok: false, error: 'Building not found' });
        }
        const fallbackPort = server.address()?.port || Number(env.PORT) || 8823;
        const baseParam = url.searchParams.get('base');
        let tourBase = resolveTourBaseUrl(req, url, fallbackPort);
        if (baseParam && /^https?:\/\/[A-Za-z0-9._:-]+(?:\/[^\s?#]*)?$/.test(baseParam)) {
          tourBase = baseParam.endsWith('.html') ? baseParam : `${baseParam.replace(/\/+$/, '')}/tour.html`;
        }
        const targetUrl = `${tourBase}?b=${encodeURIComponent(building.id)}`;
        const svg = qrSvg(targetUrl, {
          border: 3,
          color: '#1E1D1A',
          background: '#FFFDF8',
          label: `${building.name.zh} 扫码导览二维码`
        });
        const buf = Buffer.from(svg, 'utf8');
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'image/svg+xml; charset=utf-8',
          'Content-Length': buf.length,
          'Cache-Control': 'no-store'
        });
        return res.end(method === 'HEAD' ? undefined : buf);
      }

      if (method === 'POST' && pathname === '/api/ai/judge') {
        if (!isAllowedOrigin(req, env)) {
          return sendJson(res, 403, { ok: false, error: 'Invalid origin' });
        }
        const body = await readJsonBody(req);
        const rawQuestion =
          body.question ?? body.query ?? body.text ?? body.message ?? body.input?.question ?? body.input?.message;
        const question = typeof rawQuestion === 'string' ? rawQuestion.trim() : '';
        if (!question) {
          return sendJson(res, 400, {
            ok: false,
            error: '请输入待定位与核验的提问内容 / Question is required'
          });
        }
        const lang = body.lang === 'en' ? 'en' : body.lang === 'zh' ? 'zh' : undefined;
        const buildingId = typeof body.buildingId === 'string' ? body.buildingId : undefined;
        const verdict = await judgeHistoricalQuery({ question, lang, buildingId, env });
        const saved = auditStore.recordJudgement(verdict, { question });
        return sendJson(res, 200, saved);
      }

      if (method === 'POST' && pathname === '/api/ai/judge/override') {
        if (!isAllowedOrigin(req, env)) {
          return sendJson(res, 403, { ok: false, error: 'Invalid origin' });
        }
        const body = await readJsonBody(req);
        const result = auditStore.applyOverride({
          id: typeof body.id === 'string' ? body.id.trim() : '',
          decision: typeof body.decision === 'string' ? body.decision.trim() : '',
          buildingId: typeof body.buildingId === 'string' ? body.buildingId.trim() : undefined,
          note: typeof body.note === 'string' ? body.note : undefined,
          operator: typeof body.operator === 'string' ? body.operator : undefined
        });
        if (!result.ok) {
          return sendJson(res, result.statusCode, { ok: false, error: result.error });
        }
        return sendJson(res, 200, {
          ...result.judgement,
          ok: true,
          overridden: true,
          judgement: result.judgement
        });
      }

      if (method === 'GET' && pathname === '/api/ai/judgements') {
        const id = url.searchParams.get('id');
        if (id) {
          const item = auditStore.get(id);
          if (!item) return sendJson(res, 404, { ok: false, error: 'Judgement not found' });
          return sendJson(res, 200, { ok: true, judgement: item });
        }
        const limit = url.searchParams.get('limit');
        return sendJson(res, 200, {
          ok: true,
          total: auditStore.count(),
          overrideCount: auditStore.overrideCount(),
          judgements: auditStore.list(limit)
        });
      }

      const singleJudgeMatch = pathname.match(/^\/api\/ai\/judgements\/([A-Za-z0-9_-]{1,64})$/);
      if (method === 'GET' && singleJudgeMatch) {
        const item = auditStore.get(singleJudgeMatch[1]);
        if (!item) return sendJson(res, 404, { ok: false, error: 'Judgement not found' });
        return sendJson(res, 200, { ok: true, judgement: item });
      }

      if (method === 'GET' || method === 'HEAD') {
        const targetPath = pathname === '/' && url.search.startsWith('?tour.html') ? '/tour.html' : pathname;
        return serveStatic(res, targetPath, method === 'HEAD');
      }

      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
    } catch (err) {
      const code = err instanceof URIError ? 400 : err?.statusCode || 500;
      sendJson(res, code, {
        ok: false,
        error: code === 413 ? 'Payload too large' : code === 400 ? 'Invalid request' : 'Internal Server Error'
      });
    }
  });
  return server;
}

const resolvedArgv = (() => {
  try {
    return process.argv[1] ? fs.realpathSync(process.argv[1]) : '';
  } catch {
    return process.argv[1] ? path.resolve(process.argv[1]) : '';
  }
})();
const resolvedSelf = (() => {
  try {
    return fs.realpathSync(__filename);
  } catch {
    return __filename;
  }
})();
const isMain = Boolean(resolvedArgv) && resolvedArgv === resolvedSelf;

if (isMain) {
  const port = Number(process.env.PORT || 8823);
  const host = process.env.HOST || '0.0.0.0';
  const server = createServer();
  server.listen(port, host, () => {
    const lanIp = pickLanIPv4();
    console.log(
      `江岸老街故事讲解智能体已启动: http://${host}:${port} (局域网扫码: http://${lanIp}:${port}/curator.html) · AI=${process.env.SAIG_AI_SOCKET ? 'socket' : 'local-reasoning-engine'}`
    );
  });
}
