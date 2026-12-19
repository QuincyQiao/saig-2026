import { polish } from './lib/polish.mjs';
import { judgeWithAI } from './lib/ai-judge-client.mjs';
import { isWorkAiAvailable } from './lib/saig-work-ai.mjs';
import { chatWithWorkAI } from './lib/work-ai.mjs';
import { createEnterpriseKit, toCsv } from './lib/enterprise-kit.mjs';
import { answerStream } from './lib/sentence-stream.mjs';
import { guestSessions, resolveGuest } from './lib/guest-session.mjs';
import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inspectPrivacyPayload, privacyVerdict, redactNote, PRIVACY_ALERT } from './lib/privacy.mjs';
import { inferIntent, routing, getKnowledgeBaseStats, loadKnowledgeBase } from './lib/qa.mjs';
import { qrSvg } from './lib/qr.mjs';
import { handleTtsRequest } from './lib/tts-proxy.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PRIVACY_MODULE_PATH = path.join(__dirname, 'lib', 'privacy.mjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        chunks.length = 0;
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function formatDateStamp(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}${mm}${dd}`;
}

function getLanIp() {
  const candidates = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal) candidates.push(a.address);
    }
  }
  return candidates.find((ip) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)) || candidates[0] || '';
}

const dispatch = ['DISPATCH_FRONT_DESK', 'DISPATCH_URGENT'];

async function judge(message, qa, preview = false) {
  const local = inferIntent(message, qa);
  const result = await judgeWithAI({
    orderId: 32, scenario: '巴公房子中英住客意图识别、隐私检查和工单分派',
    input: { language: qa.lang, category:local.category },
    context: {
      choices: ['AUTO_ANSWER',...dispatch,'REDLINE_BLOCKED'],
      decisions: 'AUTO_ANSWER 仅指南可答；DISPATCH_FRONT_DESK 需服务或待核实；DISPATCH_URGENT 紧急设施医疗安全；REDLINE_BLOCKED 证件隐私。依据请用中英双语，禁止复述个人信息。',
      topics: qa.matchedIds?.filter(id=>!id.startsWith('kb-')), signals: local.evidence.filter(e=>!e.startsWith('指南')),
    },
    // A missing gateway decision must not be reported as a model verdict.
    fallbackJudge: () => ({ ...local, decision: 'UNCLASSIFIED' }),
    skipRemote: !process.env.SAIG_AI_SOCKET || qa.progress!==undefined || qa.sourceType==='desk',
    // 紧急求助和明确的单条指南尽快返回，开放式咨询才等待较长的意图复核。
    timeoutMs: local.ticket_priority === 'P1' ? 650 : (qa.transferPreview || qa.matchedIds?.length===1) ? 400 :
      preview ? Number(process.env.SAIG_AI_TIMEOUT_MS || process.env.SAIG_AI_WORK_TIMEOUT_MS || 6500) : 1250,
  });
  const { decision, reasoning, evidence, risk_flags, confidence, latency_ms } = result;
  if (decision === 'REDLINE_BLOCKED') return { ...privacyVerdict(), model_source: result.model_source, latency_ms };
  // The gateway can escalate. It cannot suppress a local hazard or invent an FAQ answer.
  if (result.model_source !== 'local-reasoning-engine' &&
      (dispatch.includes(decision) || decision === 'AUTO_ANSWER') &&
      (preview || decision===local.decision) &&
      !(local.ticket_priority === 'P1' && decision !== local.decision) &&
      !(decision === 'AUTO_ANSWER' && local.decision !== decision) &&
      !inspectPrivacyPayload([reasoning, evidence, risk_flags], true).blocked) {
    return {
      ...local, ok: true, decision, confidence, confidence_available:result.confidence_available, latency_ms,
      needs_human_review: local.needs_human_review || result.needs_human_review ||
        (result.confidence_available ? confidence < 0.7 : decision !== local.decision),
      model_source: result.model_source, ...routing(decision, local.category),
    };
  }
  return { ...local, ok: true, model_source: 'local-reasoning-engine', latency_ms };
}

const departments = {
  housekeeping: '客房服务组 / Housekeeping',
  engineering: '工程维修组 / Engineering',
  frontdesk: '一楼前台 / Front desk',
};
const csvFields = ['id', 'createdAt', 'status', 'ticket_priority', 'category', 'department',
  'room', 'guestNote', 'acceptedAt', 'resolvedAt', 'note', 'updatedAt'];

function saveJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file + '.tmp', JSON.stringify(value), { mode: 0o600, flush: true });
  fs.renameSync(file + '.tmp', file);
}

function kbItem(body, old) {
  if (!Object.keys(body).some(key => /^(category|(title|question|answer|keywords|source)(Zh|En))$/.test(key))) return null;
  const item = { id: old?.id ?? 'kb-' + randomUUID(), sourceType: 'desk',
    category: body.category ?? old?.category ?? 'faq' };
  if (!['faq', 'nearby', 'stay', 'transport', 'service'].includes(item.category)) return null;
  for (const lang of ['Zh', 'En']) {
    const title = 'title' + lang, answer = 'answer' + lang, source = 'source' + lang;
    const keywords = 'keywords' + lang;
    const values = {
      [title]: body[title] ?? body['question' + lang] ?? old?.[title],
      [answer]: body[answer] ?? old?.[answer],
      [source]: body[source] ?? old?.[source] ?? (lang === 'Zh' ? '前台指南' : 'Front desk guide'),
    };
    for (const [key, value] of Object.entries(values)) {
      if (typeof value !== 'string' || !value.trim() || value.length > (key === answer ? 2000 : 160)) return null;
      item[key] = redactNote(value.trim());
    }
    const terms = body[keywords] ?? old?.[keywords] ?? [];
    if (!Array.isArray(terms) || terms.length > 32 ||
        terms.some(t => typeof t !== 'string' || !t.trim() || t.length > 80)) return null;
    item[keywords] = [...new Set(terms.map(t => redactNote(t.trim())))];
  }
  return item;
}

// Keep the kit's PINs and opaque integration credentials out of the guest text
// classifier. Its public branding and staff fields must also reject documents.
async function readEnterpriseJson(req) {
  const body = await readJsonBody(req, 1024 ** 2);
  const fields = structuredClone(body);
  if (!fields || typeof fields !== 'object' || Array.isArray(fields)) throw new Error('Invalid input');
  for (const key of ['pin', 'adminPin']) {
    if (/^\d{4,16}$/.test(fields[key])) delete fields[key];
  }
  for (const key of ['id', 'staffId', 'webhookId']) {
    if (typeof fields[key] !== 'string') continue;
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(fields[key]) &&
        inspectPrivacyPayload(fields[key], true).blocked) throw new Error('Invalid identifier');
    delete fields[key];
  }
  for (const obj of [fields, fields.ai, fields.config?.ai]) {
    if (typeof obj?.apiKey === 'string' && /^[\w.-]+$/.test(obj.apiKey)) delete obj.apiKey;
    // Do not mistake an integration's numeric IP and port for a document number.
    for (const key of ['url', 'baseUrl']) {
      if (typeof obj?.[key] === 'string' && URL.canParse(obj[key])) {
        const url = new URL(obj[key]);
        obj[key] = url.pathname + url.search;
      }
    }
  }
  if (inspectPrivacyPayload(fields, true).blocked) throw new Error('Private input');
  return body;
}

export function createAppServer({ env = process.env, request = fetch, dataDir = env.DATA_DIR || path.join(__dirname, 'data') } = {}) {
  const sessions = guestSessions();
  const deskToken = env.SAIG_DESK_TOKEN?.trim();
  const kitEnv = { ...process.env, ...env };
  let kit;
  function enterprise() {
    return kit ??= createEnterpriseKit({
      appId: '32', appTitle: '巴公房子 · 中英文住客礼宾助手', port: 8832, dataDir,
      roles: ['desk', 'guest'], adminRoles: ['desk'], syntheticOnly: false,
      webhookEvents: ['urgent.ticket'], env: kitEnv,
    });
  }
  // Do not create credentials on an unused demo installation. Always load
  // existing locks before serving any requests, including after a restart.
  if (kitEnv.ENTERPRISE_LOCK === '1' || kitEnv.ENTERPRISE_ADMIN_PIN ||
      fs.existsSync(path.join(dataDir, 'enterprise.json'))) enterprise();

  async function notifyUrgent(ticket) {
    if (ticket.ticket_priority !== 'P1') return;
    const { id, category } = ticket;
    try {
      const enterpriseKit = enterprise();
      await enterpriseKit.dispatchWebhook('urgent.ticket', {
        title: 'P1 紧急工单 / Urgent ticket', severity: 'critical',
        summary: id + ' · 请立即登录前台处理 / Please check the desk now',
        payload: { id, category, priority: 'P1' },
      });
    } catch {
      console.error('Urgent ticket notification failed');
    }
  }

  const seed = loadKnowledgeBase();
  const kbFile = path.join(dataDir, 'custom-kb.json');
  let items = fs.existsSync(kbFile) ? JSON.parse(fs.readFileSync(kbFile, 'utf8')) : [];
  const catalog = () => ({ ...seed, entries: [...items, ...seed.entries] });
  let kb = catalog();
  const file = path.join(dataDir, 'tickets.json');
  let state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { seq: 0, tickets: [], audit: [] };
  // Single server per room. Publish a new snapshot only after the atomic rename succeeds.
  function commit(change) {
    const next = structuredClone(state);
    const value = change(next);
    saveJson(file, next);
    state = next;
    return value;
  }
  let privacyInterceptCount = 0;
  const startedAt = Date.now();

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const rawPath = decodeURIComponent(reqUrl.pathname);
      const prefixMatch = rawPath.match(/^(\/saig26\/run\/32\/~[^/]+)/);
      const gatewayPrefix = prefixMatch?.[1] || String(req.headers['x-forwarded-prefix'] || '').match(/^(\/saig26\/run\/32\/~[\w.-]+)\/?$/)?.[1] || '';
      const pathname = rawPath.replace(/^\/saig26\/run\/32\/~[^/]+\//, '/');
      const method = (req.method || 'GET').toUpperCase();
      if (['GET', 'HEAD'].includes(method) && rawPath === prefixMatch?.[1]) {
        res.writeHead(302, { Location: reqUrl.pathname + '/' + reqUrl.search });
        return res.end();
      }
      const isLocked = () => Boolean(kit?.getSession(req).commercialMode);
      const legacyDesk = deskToken && req.headers.authorization === 'Bearer ' + deskToken;
      const deny = () => sendJson(res, 403, { ok: false, error: 'Access denied / 无权操作' });
      if (pathname.startsWith('/api/enterprise/')) {
        const enterpriseKit = enterprise();
        // An installation using the old desk token must not allow an anonymous
        // visitor to take over by setting the first administrator PIN.
        if (deskToken && !isLocked() && !legacyDesk &&
            !(method === 'GET' && ['/api/enterprise/session', '/api/enterprise/config'].includes(pathname))) return deny();
        return await enterpriseKit.handleRequest(req, res, pathname, reqUrl, { readJson: readEnterpriseJson });
      }
      const demo = !deskToken && !isLocked();
      const activePort = server.address()?.port || Number(env.PORT || 8832);
      const lan = getLanIp();

      // 1. 健康检查
      if (method === 'GET' && pathname === '/api/health') {
        const stats = getKnowledgeBaseStats(kb);
        const { tickets } = state;
        return sendJson(res, 200, {
          ok: true,
          service: 'bagong-house-bilingual-concierge',
          orderId: '#32',
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
          workAiAvailable: isWorkAiAvailable(env),
          uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
          kbEntries: stats.totalEntries,
          privacyGuard: 'dual-regex-active',
          demo,commercialMode:isLocked(),
          lan,
          port: activePort,
          ticketsTotal: tickets.length,
          ticketsPending: tickets.filter((t) => t.status === 'pending').length,
          privacyInterceptCount,
        });
      }

      if (await handleTtsRequest(req, res, pathname, { defaultRole: 'warm', defaultLang: 'zh' })) {
        return;
      }

      // 1.5 局域网扫码体验二维码（零依赖 SVG）
      if (method === 'GET' && pathname === '/api/qrcode') {
        const qrRole = reqUrl.searchParams.get('role') === 'desk' ? 'desk' : 'guest';
        const hdrHost = req.headers['x-forwarded-host'] || req.headers.host || '';
        const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
        const isLocalHost = !hdrHost || /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(hdrHost);
        const targetUrl = gatewayPrefix || !isLocalHost
          ? `${proto}://${hdrHost || `127.0.0.1:${activePort}`}${gatewayPrefix}/?role=${qrRole}`
          : lan
            ? `http://${lan}:${activePort}/?role=${qrRole}`
            : `http://127.0.0.1:${activePort}/?role=${qrRole}`;
        const svg = qrSvg(targetUrl, {
          label: qrRole === 'desk' ? '巴公房子前台工单台二维码' : '巴公房子外宾住客双语助手二维码',
        });
        if (reqUrl.searchParams.get('format') === 'svg') {
          res.writeHead(200, {
            'Content-Type': 'image/svg+xml; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end(svg);
          return;
        }
        return sendJson(res, 200, { ok: true, role: qrRole, url: targetUrl, lan, svg });
      }

      // 2. 知识库统计与出处清单
      if (method === 'GET' && pathname === '/api/kb/stats') {
        return sendJson(res, 200, {
          ok: true,
          demoControls: demo && fs.existsSync(path.join(PUBLIC_DIR, 'demo-autoplay.js')),
          ...getKnowledgeBaseStats(kb),
        });
      }

      // Each guest tab uses a random capability, sent only as a header. In demo mode,
      // the desk view sends X-Desk-Role: 1 to manage tickets across guest devices;
      // in production (SAIG_DESK_TOKEN set), strict Bearer token verification applies.
      const session = req.headers['x-guest-session'] || '';
      if (session && !/^[a-f0-9]{32}$/.test(session)) {
        return sendJson(res, 400, { ok: false, error: 'Invalid session' });
      }
      const isDesk = () => isLocked() ? kit.getSession(req).staff?.role === 'desk'
        : deskToken ? legacyDesk : req.headers['x-desk-role'] === '1';
      const requireDesk = () => {
        if (session) { deny(); return false; }
        if (isLocked()) return kit.enforceRole(req, res, ['desk']).allowed;
        if (isDesk() || (!deskToken && !session)) return true;
        deny();
        return false;
      };
      const desk = !session && isDesk();
      const visible = (t) => desk || (session ? t.owner === session : demo && !t.owner);
      const publicTicket = ({ owner, note, history, ...ticket }) =>
        desk ? { ...ticket, note, history } : ticket;
      const action = pathname.match(/^\/api\/handoff\/(BG-\d{8}-\d+)\/(accept|reply|resolve)$/);
      const ai = pathname === '/api/ai/judge';
      const override = pathname === '/api/ai/judge/override';
      const kbPath = pathname === '/api/kb';
      const kbId = pathname.match(/^\/api\/kb\/([\w-]+)$/)?.[1];
      const editKb = (kbPath && method === 'POST') || (kbId && ['PATCH', 'DELETE'].includes(method));
      const statusId = method === 'PATCH' && pathname.match(/^\/api\/tickets\/(BG-\d{8}-\d+)\/status$/)?.[1];
      if (method === 'GET' && kbPath) {
        if (!requireDesk()) return;
        return sendJson(res, 200, { ok: true, items, total: items.length });
      }
      if (method === 'GET' && pathname === '/api/export/tickets.csv') {
        if (!requireDesk()) return;
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
          'Content-Disposition': 'attachment; filename="tickets.csv"', 'X-Content-Type-Options': 'nosniff' });
        return res.end(toCsv(csvFields, state.tickets.filter(visible)));
      }
      const management = editKb || statusId || action || override;
      if (session && management && !(demo && override)) return deny();
      if (editKb || statusId || (method === 'POST' &&
          (ai || override || pathname === '/api/chat' || pathname === '/api/handoff' || action))) {
        if (management && isLocked() && !requireDesk()) return;
        if (management && req.headers['sec-fetch-site'] === 'cross-site') return deny();
        const rejectPrivate = (privacy) => {
          privacyInterceptCount++;
          if (ai || override) return sendJson(res, 200, privacyVerdict());
          const { alert, category } = privacy;
          return sendJson(res, 422, {
            ok: false,
            blocked: true,
            code: 'PRIVACY_ID_BLOCKED',
            category,
            alert,
            answer: alert.zh + '\n' + alert.en,
          });
        };
        const emptyDelete = method === 'DELETE' && !req.headers['transfer-encoding'] && !Number(req.headers['content-length']);
        if (!emptyDelete && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
          req.resume();
          return rejectPrivate({ alert: PRIVACY_ALERT, category: 'doc_upload_intent' });
        }
        const body = emptyDelete ? {} : await readJsonBody(req);
        // Re-check after reading the body in case the lock or session changed.
        if (management && (editKb || statusId || isLocked()) && !requireDesk()) return;
        // Only a validated internal ticket reference may contain a long digit sequence.
        const ref = override && typeof body?.ticket_id === 'string' && /^BG-\d{8}-\d{3,9}$/.test(body.ticket_id)
          ? body.ticket_id : null;
        const privacy = inspectPrivacyPayload(ref ? { ...body, ticket_id: null } : body, pathname !== '/api/chat');
        if (privacy.blocked) return rejectPrivate(privacy);
        if (!body || Array.isArray(body) || typeof body !== 'object') {
          return sendJson(res, 400, { ok: false, error: 'Expected a JSON object' });
        }
        const field = (name, max) => typeof body[name] === 'string' ? redactNote(body[name].trim()).slice(0, max) : '';
        const invalid = () => sendJson(res, 400, { ok: false, error: 'Invalid request / 请检查输入' });
        // The caller chooses a key per intentional send. Persist only digests and a reference.
        const key = req.headers['idempotency-key'];
        if (key && !/^[\w.-]{8,128}$/.test(key)) return invalid();
        const hash = value => createHash('sha256').update(value).digest('hex');
        const receipt = key && hash(JSON.stringify([pathname,session || (desk?'desk':'anonymous'),key]));
        const digest = receipt && hash(JSON.stringify(body));
        const replay = () => {
          const r = state.receipts?.[receipt];
          if (!receipt || !r) return false;
          const found = state.tickets.find(t=>t.id===r.id && visible(t));
          if (!found || r.digest!==digest) { sendJson(res,409,{ok:false,error:'请重新确认本次操作'});return true; }
          sendJson(res,r.status,{ok:true,blocked:false,replayed:true,ticket:publicTicket(found),
            ...(r.replyId ? {latestReply:found.replies.find(x=>x.id===r.replyId)} : {})});
          return true;
        };
        function remember(next, id, status, replyId) {
          if (!receipt) return;
          next.receipts ??= {};
          next.receipts[receipt]={id,status,digest,replyId};
        }
        if ((pathname==='/api/handoff' || (ai && body.auto_execute===true) || (action && desk)) && replay()) return;
        if (editKb) {
          const index = items.findIndex(item => item.id === kbId);
          if (kbId && index < 0) return sendJson(res, 404, { ok: false, error: 'Entry not found' });
          const next = items.slice();
          let item;
          if (method === 'DELETE') {
            next.splice(index, 1);
          } else {
            item = kbItem(body, items[index]);
            if (!item) return invalid();
            if (index < 0) next.unshift(item);
            else next[index] = item;
          }
          saveJson(kbFile, next);
          items = next;
          kb = catalog();
          return sendJson(res, method === 'POST' ? 201 : 200, { ok: true, item, id: item?.id ?? kbId });
        }

        if (statusId) {
          const index = state.tickets.findIndex(t => t.id === statusId);
          if (index < 0) return sendJson(res, 404, { ok: false, error: 'Ticket not found' });
          const prev = state.tickets[index];
          if (!desk && prev.owner) return deny();
          const { status, department = prev.department ?? 'frontdesk', note = '' } = body;
          if (!['assigned', 'resolved'].includes(status) || typeof department !== 'string' ||
              !Object.hasOwn(departments, department) || typeof note !== 'string' || note.length > 800) return invalid();
          if (!(status === 'assigned' ? prev.status === 'pending' :
              ['assigned', 'processing', 'replied'].includes(prev.status))) {
            return sendJson(res, 409, { ok: false, error: 'Invalid transition / 工单状态已变更' });
          }
          const at = new Date().toISOString();
          const ticket = commit(next => {
            const t = next.tickets[index];
            t.status = status;
            t.department = department;
            t.assigned_team = departments[department];
            t.acceptedAt ??= at;
            t.updatedAt = at;
            if (status === 'resolved') t.resolvedAt = at;
            const clean = field('note', 800);
            if (clean) t.note = clean;
            (t.history ??= []).push({ status, department, note: clean, at });
            return t;
          });
          const { owner, ...updated } = ticket;
          return sendJson(res, 200, { ok: true, ticket: updated });
        }

        function guestTurn(message) {
          // A manually submitted card carries its own reviewed details. It can
          // be an earlier message, so later draft items must not leak into it.
          const reviewed = pathname==='/api/handoff' && Object.hasOwn(body,'contextSummary');
          const previous = body.resetContext === true || reviewed ? {} : sessions.get(session);
          if (reviewed && body.contextSummary) message=field('contextSummary',460)+'。'+message;
          const tickets = session ? state.tickets.filter(t=>t.owner===session) : [];
          return resolveGuest(message,{kb,lang:body.lang,previous,tickets,repeat:body.repeat});
        }

        if (pathname === '/api/chat') {
          const message = typeof body.message === 'string' ? body.message.trim() : '';
          if (!message || body.message.length > 2000) {
            return sendJson(res, 400, { ok: false, error: 'Please enter a short question / 请输入简短问题' });
          }
          const turn = guestTurn(message);
          const local = turn.qa;
          let result = await chatWithWorkAI(message,{lang:body.lang,repeat:body.repeat,localQa:local,kb,env});
          if (!isWorkAiAvailable(env) && !['1','true'].includes(env.SAIG_AI_OFFLINE) &&
              !turn.readOnly && !turn.askDesk && !local.partial && !local.needHandoff &&
              local.replyLang!=='bilingual' && local.sourceType!=='desk') {
            result = await polish(result,env,request);
          }
          sessions.save(session,turn.next);
          return await answerStream(req,res,{ok:true,blocked:false,timestamp:new Date().toISOString(),...result},sendJson);
        }

        const { tickets } = state;
        if (override && !demo && !desk) return deny();
        if (override && (!dispatch.includes(body.decision) || (body.ticket_id != null && !ref))) return invalid();

        function applyOverride(ticket, next) {
          const at = new Date().toISOString();
          const entry = {
            ticket_id: ticket.id, at, actor: desk ? 'staff' : 'demo',
            from: ticket.decision, to: body.decision,
          };
          next.audit.push(entry);
          ticket.overrides.push(entry);
          Object.assign(ticket, routing(body.decision, ticket.category), {
            decision: body.decision, updatedAt: at, needs_human_review: false,
            ...(ticket.department && { assigned_team: departments[ticket.department] }),
          });
        }

        if (ref) {
          const index = tickets.findIndex(t => t.id === ref && visible(t));
          if (index < 0) return sendJson(res, 404, { ok: false, error: 'Ticket not found' });
          if (!desk && (session || tickets[index].owner)) return deny();
          if (tickets[index].status === 'resolved' || tickets[index].decision === body.decision)
            return sendJson(res, 409, { ok: false, error: 'Check ticket status / 请核对工单状态' });
          const ticket = commit(next => {
            applyOverride(next.tickets[index], next);
            return next.tickets[index];
          });
          void notifyUrgent(ticket);
          return sendJson(res, 200, { ok: true, overridden: true, ticket: publicTicket(ticket) });
        }

        if (ai || override || pathname === '/api/handoff') {
          const manual = pathname === '/api/handoff';
          const execute = manual || override || body.auto_execute === true;
          if (execute && !demo && !session && !desk) return deny();
          const supplied = manual ? field('contextSummary', 460) : '';
          const message = manual ? field('guestNote', 500) || supplied || '转前台'
            : body.message ?? body.question ?? body.text ?? body.input?.message;
          if (typeof message !== 'string' || !message.trim() || message.length > 2000) return invalid();
          const turn = guestTurn(message);
          let qa = turn.qa;
          const contextSummary = manual && Object.hasOwn(body,'contextSummary') ? supplied : qa.handoffSummary || '';
          // A status check always reads the owning session and never queues another ticket.
          if (turn.readOnly && (ai || manual)) {
            sessions.save(session,turn.next);
            const verdict = {...inferIntent('',qa), ok:true, model_source:'local-reasoning-engine', latency_ms:0};
            return await answerStream(req,res,{...verdict,qa,answer:qa.answer},sendJson);
          }
          const signal = turn.text || message;
          const urgent = inferIntent(signal,qa).ticket_priority==='P1';
          const [verdict, assisted] = await Promise.all([
            judge(signal, qa, ai && !execute),
            ai && !urgent && !turn.readOnly && isWorkAiAvailable(env) && qa.matchedIds?.length>1
              ? chatWithWorkAI(message, { lang:body.lang,repeat:body.repeat,localQa:qa,kb,env })
              : null
          ]);
          if (verdict.blocked) {
            privacyInterceptCount++;
            return sendJson(res, manual ? 422 : 200, verdict);
          }
          // A guide match may be incidental (e.g. a trapped guest mentioning the lift).
          if (verdict.ticket_priority === 'P1' && qa.entryId !== 'service_first_aid' && !qa.transferPreview) {
            const en = qa.lang === 'en';
            const local = text => text.split(' / ')[Number(en)] || text;
            const repair = verdict.category === 'maintenance' &&
              /空调|暖气|马桶|淋浴|热水|air[ -]?con|\ba\/?c\b|heater|toilet|shower|hot water/i.test(message) &&
              !/电梯|消防|漏|淹|爆|触电|停电|断电|跳闸|困|lock|elevator|lift|leak|burst|flood|power|electric|trapped|stuck/i.test(message);
            const answer = repair
              ? (en ? 'I’m sorry about the trouble. Add your room number below and send the request to reception for an engineering visit. You’ll see the reply here.'
                : '给您添麻烦了。请在下方补充房号并提交，方便前台联系工程人员上门维修。前台的回复会显示在这里。')
              : /[\p{Script=Han}]/u.test(message) && /[a-z]{2}/i.test(message)
                ? verdict.suggested_action.replace(' / ','\n')
                : local(verdict.suggested_action);
            const others = repair && qa.matchedIds.some(id=>id!=='service_urgent_maintenance') ?
              '\n\n'+qa.answer : '';
            qa = { ...qa, lang: qa.lang, answer:answer+others, title: local(verdict.verdict_label),
              source: local(verdict.assigned_team), sourceType: 'service', handoffRecommended: true,
              handoffPrompt: repair ? (en ? 'Priority repair request' : '优先安排工程报修')
                : (en ? 'Notify reception as well' : '同步通知前台') };
          } else if (ai) {
            qa = assisted || qa;
          }
          if (ai) sessions.save(session,turn.next);
          if (!execute || (ai && verdict.decision === 'AUTO_ANSWER')) {
            return await answerStream(req,res,{ ...verdict, qa, answer: qa.answer },sendJson);
          }

          if (override && isLocked() && !requireDesk()) return;
          if (isLocked() && !session && !isDesk()) return deny();
          // Re-read the current queue after awaiting the model. Never evict an open ticket.
          if (replay()) return;
          const queue = state.tickets;
          const evict = queue.length >= 100 ? queue.findLastIndex(t => t.status === 'resolved') : -1;
          if (queue.length >= 100 && evict < 0)
            return sendJson(res, 503, { ok: false, error: 'Desk queue full / 请直接联系前台' });
          const now = new Date();
          const decision = manual && verdict.decision === 'AUTO_ANSWER' ? 'DISPATCH_FRONT_DESK' : verdict.decision;
          const room = field('room', 24) || turn.room;
          const ticket = commit(next => {
            if (evict >= 0) {
              const [removed]=next.tickets.splice(evict,1);
              for (const [k,v] of Object.entries(next.receipts || {})) if (v.id===removed.id) delete next.receipts[k];
            }
            const t = {
              id: `BG-${formatDateStamp(now)}-${String(++next.seq).padStart(3, '0')}`,
              createdAt: now.toISOString(), updatedAt: now.toISOString(), status: 'pending',
              owner: session, lang: qa.lang, category: verdict.category,
              room: room || (qa.lang === 'en' ? 'Lobby / Unspecified' : '大堂/未填房号'),
              guestNote: redactNote(message).slice(0, 500), contextSummary, replies: [], overrides: [],
              decision, ...routing(decision, verdict.category), model_source: verdict.model_source,
              needs_human_review: verdict.needs_human_review, confidence: verdict.confidence, confidence_available:verdict.confidence_available===true,
            };
            if (demo && !session) t.sessionId = field('sessionId', 64);
            if (override) applyOverride(t, next);
            remember(next,t.id,manual ? 201 : 200);
            next.tickets.unshift(t);
            return t;
          });
          sessions.save(session,/^\d{2,4}$/.test(room || '') ? {room} : null);
          void notifyUrgent(ticket);
          const response = {
            ...verdict, decision: ticket.decision, ...routing(ticket.decision, ticket.category),
            needs_human_review: ticket.needs_human_review,
            auto_executed: ai, overridden: override, ticket: publicTicket(ticket),
          };
          if (qa.transferPreview) {
            qa.answerZh='已提交前台，可在本次会话查看进度。';
            qa.answerEn='Your request has been submitted to reception. You can check its progress here.';
            qa.answer=qa.replyLang==='bilingual'?qa.answerZh+'\n\n'+qa.answerEn:qa.lang==='en'?qa.answerEn:qa.answerZh;
            qa.transferPreview=false;
            qa.handoffRecommended=qa.needHandoff=false;
          }
          return sendJson(res, manual ? 201 : 200, { ...response, blocked: false, qa, answer: qa.answer });
        }

        if (!desk && (!demo || session)) return deny();
        const index = tickets.findIndex(t => t.id === action[1] && visible(t));
        const ticket = structuredClone(tickets[index]);
        if (!ticket) return sendJson(res, 404, { ok: false, error: 'Ticket not found / 未找到工单' });
        if (!desk && ticket.owner) return deny();
        const op = action[2];
        if (
          ticket.status === 'resolved' || (op === 'accept' && ticket.status !== 'pending') ||
          (op === 'resolve' && ticket.status !== 'replied')
        ) {
          return sendJson(res, 409, { ok: false, error: 'Status changed / 工单状态已变更' });
        }
        const time = new Date().toISOString();
        let latestReply;
        if (op === 'reply') {
          const content = field('reply', 800);
          if (!content) return sendJson(res, 400, { ok: false, error: 'Reply required / 请输入回复' });
          latestReply = {
            id: 'RP-' + (ticket.replies.length + 1),
            staffName: field('staffName', 48) || (ticket.lang === 'en' ? 'Front desk' : '一楼前台'),
            content,
            repliedAt: time,
          };
          ticket.replies.push(latestReply);
        }
        ticket.acceptedAt ??= time;
        if (op === 'resolve') ticket.resolvedAt = time;
        ticket.status = { accept: 'processing', reply: 'replied', resolve: 'resolved' }[op];
        ticket.updatedAt = time;
        commit(next => { next.tickets[index] = ticket; remember(next,ticket.id,200,latestReply?.id); });
        return sendJson(res, 200, { ok: true, ticket: publicTicket(ticket), latestReply });
      }

      if (method === 'GET' && pathname === '/api/tickets') {
        if (isLocked()) {
          if ((desk || !session || req.headers['x-desk-role']) && !requireDesk()) return;
        } else if ((!demo && !session && !desk) || (req.headers.authorization && !desk)) return deny();
        const id = reqUrl.searchParams.get('id');
        const label = reqUrl.searchParams.get('sessionId');
        const filtered = state.tickets.filter((t) =>
          visible(t) && (!id || id === t.id) &&
          (!label || label === t.sessionId)
        );
        return sendJson(res, 200, {
          ok: true,
          demo,
          desk,
          total: filtered.length,
          pendingCount: filtered.filter((t) => t.status === 'pending').length,
          tickets: filtered.map(publicTicket),
          ...(desk ? { audit: state.audit } : {}),
        });
      }

      // 7. 前后端同源共享证件隐私拦截模块
      if (method === 'GET' && pathname === '/lib/privacy.mjs') {
        const content = fs.readFileSync(PRIVACY_MODULE_PATH);
        res.writeHead(200, {
          'Content-Type': MIME_TYPES['.mjs'],
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end(content);
        return;
      }

      // 8. 静态资源服务（严格限制在 public 目录内）
      if ((method === 'GET' || method === 'HEAD') &&
          (['/', '/index.html', '/concierge.css', '/concierge.mjs', '/ui.mjs', '/voice.mjs', '/guest.mjs', '/desk.mjs',
           '/ui-theme.js', '/ui-theme.css',
           '/qr.js', '/conversation.js', '/conversation.css', '/house.css', '/demo-autoplay.js', '/demo-autoplay.css',
           '/enterprise-console.js', '/enterprise-console.css', '/qr-scanner.js', '/manifest.json', '/icon.svg'].includes(pathname) || /^\/img\/[a-z0-9-]+\.(?:webp|jpe?g|png)$/i.test(pathname))) {
        const relPath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        const resolved = path.resolve(PUBLIC_DIR, relPath);
        if (!resolved.startsWith(PUBLIC_DIR + path.sep) && resolved !== path.join(PUBLIC_DIR, 'index.html')) {
          return sendJson(res, 403, { ok: false, error: 'Forbidden' });
        }
        if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
          const ext = path.extname(resolved).toLowerCase();
          const mime = MIME_TYPES[ext] || 'application/octet-stream';
          res.writeHead(200, {
            'Content-Type': mime,
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
          });
          if (method === 'HEAD') {
            res.end();
          } else {
            fs.createReadStream(resolved).pipe(res);
          }
          return;
        }
      }

      return sendJson(res, 404, { ok: false, error: 'Not Found' });
    } catch (err) {
      const status = err?.statusCode || 500;
      return sendJson(res, status, {
        ok: false,
        error: status === 500 ? 'Internal Server Error' : err.message,
      });
    }
  });

  return server;
}

const isDirectRun = process.argv[1] &&
  import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;

if (isDirectRun) {
  const port = Number(process.env.PORT || 8832);
  const server = createAppServer();
  const host = process.env.HOST || '0.0.0.0';
  server.listen(port, host, () => {
    const activePort = server.address().port;
    const localHost = host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host;
    const lan = getLanIp();
    console.log(
      `[#32 巴公房子中英文住客助手] Local server listening on http://${localHost}:${activePort}` +
      (lan ? ` (LAN: http://${lan}:${activePort})` : ''),
    );
  });
}
