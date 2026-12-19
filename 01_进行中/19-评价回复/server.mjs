import {ownerSession,digest} from './src/room-owner.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ReviewStore, evaluateClassifier } from './src/store.mjs';
import { classifyReview } from './src/classifier.mjs';
import { checkReplyCompliance, checkIncomingReviewIntegrity, maskPII } from './src/compliance.mjs';
import { checkJudgeDraftRedlines, createJudgeAuditStore, runReviewAiJudge, JUDGE_DECISIONS } from './src/aiJudge.mjs';
import { classifyReviewSmart } from './src/aiDraft.mjs';
import { isWorkAiAvailable } from './src/saig-work-ai.mjs';
import { isAiSocketReady } from './src/ai-judge-client.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_DATA_FILE = path.join(__dirname, 'data', 'reviews.json');
const DEFAULT_JUDGE_AUDIT_FILE = path.join(__dirname, 'data', 'judge-audit.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

export const DEFAULT_PORT = 8819;
export const DEFAULT_HOST = '0.0.0.0';

// 线上网关子路径：/saig26/run/19/~<room>/... 或 /saig26/run/19/...（网关可能原样转发，也可能已剥离前缀；两种都兼容）
export const GATEWAY_PREFIX_RE = /^\/saig26\/run\/\d+(?:\/~[A-Za-z0-9_.-]+)?(?=\/|$)/;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; media-src 'self' data: blob:; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"
};

function lanUrls(port) {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === 'IPv4' && !a.internal) {
        out.push(`http://${a.address}:${port}`);
      }
    }
  }
  return out;
}

function isTrustProxyMode() {
  return Boolean(process.env.SAIG_AI_SOCKET) || process.env.SAIG_TRUST_PROXY === '1';
}

function assertSameOriginForMutation(req) {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return;

  const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite === 'cross-site') {
    throw Object.assign(new Error('禁止跨站写操作'), {
      statusCode: 403,
      code: 'CROSS_SITE_FORBIDDEN'
    });
  }

  const origin = req.headers.origin;
  if (!origin) return;

  let originUrl;
  try {
    originUrl = new URL(origin);
  } catch {
    throw Object.assign(new Error('请求来源格式无效'), {
      statusCode: 403,
      code: 'INVALID_ORIGIN'
    });
  }

  const originHost = originUrl.host.toLowerCase();
  const allowedHosts = [req.headers['x-forwarded-host'], req.headers.host]
    .filter(Boolean)
    .map((h) => String(h).split(',')[0].trim().toLowerCase());

  if (allowedHosts.includes(originHost)) return;

  // 线上反代（gate.mjs 注入 SAIG_AI_SOCKET）下放行合法反代同源写请求
  if (isTrustProxyMode()) {
    if (fetchSite === 'same-origin') return;
    const referer = req.headers.referer;
    if (referer) {
      try {
        if (new URL(referer).origin === originUrl.origin) return;
      } catch {
        // ignore malformed referer
      }
    }
    if (!fetchSite || fetchSite === 'none') return;
  }

  throw Object.assign(new Error('仅允许同源页面发起写请求'), {
    statusCode: 403,
    code: 'ORIGIN_FORBIDDEN'
  });
}

/**
 * 去掉网关子路径前缀，返回 { prefix, path }；
 * 带前缀但缺尾斜杠（/saig26/run/19/~room）时 path 为空串，由调用方 301 补斜杠，保证相对路径资源能正确解析。
 */
export function stripGatewayPrefix(pathname) {
  const m = String(pathname || '/').match(GATEWAY_PREFIX_RE);
  if (!m) return { prefix: '', path: pathname || '/' };
  return { prefix: m[0], path: pathname.slice(m[0].length) };
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendText(res, statusCode, body, contentType, extraHeaders = {}) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function attachmentName(base, ext) {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const ascii = `taoxianju-review-ledger-${stamp}.${ext}`;
  const utf8 = encodeURIComponent(`${base}-${stamp}.${ext}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}

async function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 1024 * 512) {
        reject(Object.assign(new Error('Payload too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, relPath, method = 'GET', publicDir = PUBLIC_DIR) {
  let decoded;
  try {
    decoded = decodeURIComponent(relPath);
  } catch {
    return false;
  }
  if (decoded.includes('\0')) return false;
  const normalizedRel = path.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '').replace(/^\/+/, '');
  let fullPath = path.resolve(publicDir, `.${path.sep}${normalizedRel}`);

  // 明确放行 /demo-autoplay.js 与 /demo-autoplay.css（优先 publicDir，回退项目根目录）
  const isDemoAutoplay = normalizedRel === 'demo-autoplay.js' || normalizedRel === 'demo-autoplay.css';
  if (isDemoAutoplay && !fs.existsSync(fullPath)) {
    const rootCandidate = path.join(__dirname, normalizedRel);
    if (fs.existsSync(rootCandidate) && fs.statSync(rootCandidate).isFile()) {
      fullPath = rootCandidate;
    }
  }

  const inAllowedDir = fullPath.startsWith(publicDir + path.sep) || isDemoAutoplay;
  if (!inAllowedDir || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(fullPath);
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' || isDemoAutoplay ? 'no-cache' : 'public, max-age=300'
  });
  res.end(method === 'HEAD' ? undefined : content);
  return true;
}

export function createAppServer(options = {}) {
  const dataFile = options.dataFile || process.env.DATA_FILE || DEFAULT_DATA_FILE;
  const publicDir = options.publicDir || PUBLIC_DIR;
  const judgeAuditFile =
    options.judgeAuditFile ||
    process.env.JUDGE_AUDIT_FILE ||
    (options.dataFile ? path.join(path.dirname(dataFile), 'judge-audit.json') : DEFAULT_JUDGE_AUDIT_FILE);
  const access=ownerSession(options.ownerPin ?? process.env.SAIG_19_OWNER_PIN);
  const store = new ReviewStore(dataFile);
  const pendingReviews = new Map();
  const judgeStore = createJudgeAuditStore(judgeAuditFile);
  let activePort = Number(options.port ?? process.env.PORT ?? DEFAULT_PORT);
  const sseClients = new Set();
  function stillAllowed(client) {
    if (!client.authorized || client.authorized()) return true;
    sseClients.delete(client);
    client.res.end();
    return false;
  }
  let sseSeq = 0;

  function writeSse(client, event, data) {
    if(!stillAllowed(client))return;
    if (client.res.writableEnded || client.res.destroyed) return;
    if (client.res.writableLength > 2 * 1024 * 1024) {
      client.res.destroy();
      sseClients.delete(client);
      return;
    }
    client.res.write(`id: ${sseSeq}\nevent: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  function broadcastEvent(event, payload, { merchantOnly = false } = {}) {
    sseSeq += 1;
    for (const client of sseClients) {
      if (merchantOnly && client.role === 'customer') continue;
      writeSse(client, event, payload);
    }
  }

  function broadcastReviewChange(event, reviewId) {
    const rec = store.getReviewRecord(reviewId);
    if (!rec) return;
    sseSeq += 1;
    const merchantPayload = {
      review: store.toPublicReview(rec),
      alerts: store.getAlerts(),
      serverTime: Date.now()
    };
    const customerPayload = event === 'review_drafted'
      ? null
      : {
          review: store.toCustomerReview(rec),
          serverTime: Date.now()
        };
    for (const client of sseClients) {
      if (client.role === 'customer') {
        if (customerPayload) writeSse(client, event, customerPayload);
      } else {
        writeSse(client, event, merchantPayload);
      }
    }
  }

  const heartbeat = setInterval(() => {
    const now = Date.now();
    for (const client of sseClients) {
      if (stillAllowed(client) && !client.res.writableEnded && !client.res.destroyed) {
        client.res.write(`event: ping\ndata: ${now}\n\n`);
      }
    }
  }, 15000);
  heartbeat.unref();

  const server = http.createServer(async (req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    const method = (req.method || 'GET').toUpperCase();
    const { prefix, path: strippedPath } = stripGatewayPrefix(reqUrl.pathname);

    // 子路径缺尾斜杠：301 补齐，否则 index.html 内的相对资源会解析到上一级目录
    if (prefix && strippedPath === '') {
      res.writeHead(301, { ...SECURITY_HEADERS, Location: `${prefix}/${reqUrl.search}` });
      res.end();
      return;
    }
    const pathname = strippedPath || '/';

    try {
      assertSameOriginForMutation(req);
      if (pathname==='/api/owner/session') {
        const info=access.session(req,method==='POST' ? await readJsonBody(req) : {});
        if (method==='DELETE') for (const client of sseClients) stillAllowed(client);
        return sendJson(res,info.status,info);
      }
      const guest=reqUrl.searchParams.get('role')==='customer'||req.headers['x-store-role']==='customer';
      const fromCustomer=guest || !access.active(req);
      function receiptFor(body) {
        const key=req.headers['idempotency-key'];
        if (!key) return null;
        return {key:digest([method,pathname,fromCustomer?'customer':'owner',key].join('|')),digest:digest(JSON.stringify(body))};
      }
      const creation=method==='POST' && pathname==='/api/reviews';
      const readable=method==='GET' && (pathname==='/api/health' ||
        (reqUrl.searchParams.get('role')==='customer' && /^\/api\/(?:reviews(?:\/[^/]+)?|events)$/.test(pathname)));
      if (pathname.startsWith('/api/') && !creation && !readable && fromCustomer)
        return sendJson(res,guest?403:401,{code:'FORBIDDEN_ROLE',error:'请由店主解锁后操作'});
      if (access.locked && pathname==='/api/reset') return sendJson(res,403,{error:'正式门店不提供重置'});


      // ================= 健康检查 =================
      if (method === 'GET' && pathname === '/api/health') {
        const overview = store.getOverview();
        const hasAiSocket = Boolean(process.env.SAIG_AI_SOCKET);
        const socketReady = isAiSocketReady();
        return sendJson(res, 200, {
          ok: true,
          status: 'ok',
          service: 'taoxianju-review-assistant', storage:'sqlite',
          orderId: '19',
          storeName: '陶仙居鱼籽炸酱面',
          port: activePort,
          reviewCount: overview.counts.total,
          accuracyPercent: overview.accuracy.percentage,
          aiSocket: hasAiSocket,
          aiSocketReady: socketReady,
          aiWorkReady: isWorkAiAvailable(),
          aiMode: process.env.SAIG_AI_OFFLINE === '1' ? 'offline' : (socketReady || isWorkAiAvailable()) ? 'socket' : 'local',
          judgeEndpoint: './api/ai/judge',
          draftAiEndpoint: './api/reviews/:id/draft',
          timestamp: new Date().toISOString()
        });
      }

      // ================= 局域网地址与 SSE 实时推送 =================
      if (method === 'GET' && pathname === '/api/lan') {
        const relay = prefix || req.headers['x-forwarded-proto'] || req.headers['x-forwarded-host'];
        const urls = relay ? [] : lanUrls(activePort);
        return sendJson(res, 200, {
          port: activePort,
          urls,
          customerUrl: urls[0] ? `${urls[0]}/?view=customer` : ''
        });
      }

      if (method === 'GET' && pathname === '/api/events') {
        const role = reqUrl.searchParams.get('role') === 'customer' ? 'customer' : 'merchant';
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'Connection': 'keep-alive',
          'X-Accel-Buffering': 'no'
        });
        const client = { res, role };
        if (access.locked && (role==='merchant')) client.authorized=()=>access.active(req);
        sseClients.add(client);
        sseSeq += 1;
        writeSse(client, 'hello', { role, serverTime: Date.now() });
        req.on('close', () => {
          sseClients.delete(client);
        });
        return;
      }

      // ================= AI 差评归因与合规回复定稿裁决 =================
      if (method === 'POST' && pathname === '/api/ai/judge') {
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});
        const reviewRecord = body.reviewId ? store.getReviewRecord(String(body.reviewId)) : null;
        const result = await runReviewAiJudge({ body, reviewRecord, judgeStore });
        const auditAction =
          result.decision === 'REDLINE_BLOCKED'
            ? 'AI_JUDGE_REDLINE_BLOCKED'
            : result.decision === 'ESCALATE_OWNER'
              ? 'AI_JUDGE_ESCALATED'
              : 'AI_JUDGE_COMPLETED';
        store.logAudit(
          auditAction,
          `AI 裁决 ${result.id}：${result.decision}（来源：${result.model_source}）`,
          result.review_id || null
        );
        store.persist();
        return sendJson(res, 200, result);
      }

      if (method === 'POST' && pathname === '/api/ai/judge/override') {
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});
        const updated = judgeStore.applyOverride({
          id: body.id,
          decision: body.decision,
          reason: body.reason ?? body.note,
          operator: body.operator,
          finalReply: body.final_reply ?? body.finalReply
        });
        store.logAudit(
          'AI_JUDGE_OVERRIDDEN',
          `人工覆写裁决 ${updated.id} 为 ${updated.final_decision}（操作人：${updated.overrides.at(-1)?.operator || '陶仙居店主'}）`,
          updated.review_id || null
        );
        store.persist();
        return sendJson(res, 200, {
          ok: true,
          ...updated,
          record: updated
        });
      }

      if (method === 'GET' && pathname === '/api/ai/judgements') {
        const limit = Number(reqUrl.searchParams.get('limit') || 30);
        const reviewId = reqUrl.searchParams.get('reviewId') || '';
        const listed = judgeStore.listRecords({ limit, reviewId });
        return sendJson(res, 200, {
          ok: true,
          total: listed.total,
          decisions: JUDGE_DECISIONS,
          judgements: listed.items
        });
      }

      // ================= 总览与预警 =================
      if (method === 'GET' && pathname === '/api/overview') {
        return sendJson(res, 200, store.getOverview());
      }

      if (method === 'GET' && pathname === '/api/alerts') {
        return sendJson(res, 200, store.getAlerts());
      }

      // 明确禁止任何“生成假评价/刷好评”接口调用（红线 1 硬拦截）
      if (/^\/api\/(fake-reviews?|reviews\/(generate|generate-fake|brush|fake)|generate-reviews?|brush(-reviews?)?)(\/|$)/.test(pathname)) {
        store.state.complianceBlockCount += 1;
        store.logAudit('REDLINE_FAKE_REVIEW_BLOCKED', '硬拦截企图生成假评价/刷好评的请求');
        store.persist();
        return sendJson(res, 422, {
          error: '触及红线「不生成假评价、不刷好评」：本系统严禁生成虚假顾客好评或刷单评价',
          code: 'REDLINE_FAKE_OR_BRUSH',
          violations: [
            {
              code: 'REDLINE_FAKE_OR_BRUSH',
              category: 'FAKE_REVIEW_OR_BRUSH',
              label: '禁止生成假评价/刷好评',
              matches: [],
              reason: '系统永久禁止伪造顾客评价与刷好评功能'
            }
          ]
        });
      }

      // 确认知悉差评预警
      const ackMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/ack$/);
      if (method === 'POST' && ackMatch) {
        const id = decodeURIComponent(ackMatch[1]);
        const updated = store.acknowledgeAlert(id);
        if (!updated) return sendJson(res, 404, { error: '评价不存在' });
        broadcastEvent('alert_ack', { reviewId: id, alerts: store.getAlerts() }, { merchantOnly: true });
        return sendJson(res, 200, { review: updated, alerts: store.getAlerts() });
      }

      // ================= 评价列表与入库 =================
      if (method === 'GET' && pathname === '/api/reviews') {
        const role = reqUrl.searchParams.get('role') || 'merchant';
        if (role === 'customer') {
          const idsRaw = reqUrl.searchParams.get('ids') || '';
          const ids = idsRaw ? idsRaw.split(',').map((s) => s.trim()).filter(Boolean) : null;
          const limit = Number(reqUrl.searchParams.get('limit') || 30);
          return sendJson(res, 200, {
            role: 'customer',
            reviews: store.listCustomerReviews({
              q: reqUrl.searchParams.get('q') || '',
              limit,
              ids
            })
          });
        }
        const filters = {
          sentiment: reqUrl.searchParams.get('sentiment') || '',
          status: reqUrl.searchParams.get('status') || '',
          risk: reqUrl.searchParams.get('risk') || '',
          urgent: reqUrl.searchParams.get('urgent') || '',
          topic: reqUrl.searchParams.get('topic') || '',
          q: reqUrl.searchParams.get('q') || '',
          sort: reqUrl.searchParams.get('sort') || 'priority'
        };
        return sendJson(res, 200, {
          reviews: store.listReviews(filters),
          alerts: store.getAlerts()
        });
      }

      if (method === 'POST' && pathname === '/api/reviews') {
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});

        // 红线 1 硬拦截：禁止假评价/刷好评
        const integrity = checkIncomingReviewIntegrity(body);
        if (!integrity.ok) {
          store.state.complianceBlockCount += 1;
          store.logAudit('REDLINE_FAKE_REVIEW_BLOCKED', integrity.reason);
          store.persist();
          return sendJson(res, 422, {
            error: integrity.reason,
            code: 'REDLINE_FAKE_OR_BRUSH'
          });
        }

        // 两阶段发送硬拦截：禁止在录入评价时绕过店主确认自动发送
        if (body.autoSend === true || body.skipConfirm === true) {
          store.state.ownerConfirmBlockedCount += 1;
          store.logAudit('SEND_BLOCKED_AUTOSEND', '拦截录入评价时的自动直发请求（必须店主确认）');
          store.persist();
          return sendJson(res, 409, {
            error: '禁止绕过店主确认自动回复，所有回复必须先生成草稿并由店主确认后发出',
            code: 'OWNER_CONFIRM_REQUIRED'
          });
        }

        const content = String(body.content || '').trim();
        if (!content) {
          return sendJson(res, 400, { error: '评价内容不能为空' });
        }

        const rating = body.rating !== undefined && body.rating !== null && body.rating !== ''
          ? Number(body.rating)
          : null;
        if (rating !== null && (!Number.isFinite(rating) || rating < 1 || rating > 5)) {
          return sendJson(res, 400, { error: '星级需在 1 至 5 之间' });
        }

        const receipt=receiptFor(body);
        if (receipt && pendingReviews.has(receipt.key)) await pendingReviews.get(receipt.key);
        const previous=receipt && store.state.receipts?.[receipt.key];
        if(previous && previous.digest!==receipt.digest) return sendJson(res,409,{error:'此评价已经提交，请检查内容'});
        const task=previous ? Promise.resolve(store.getPublicReview(previous.id)) : store.addReviewAsync({
          content, receipt,
          rating,
          platform: body.platform || '美团外卖',
          author: body.author || '汉口食客',
          customerName: body.customerName || '',
          dishesOrdered: Array.isArray(body.dishesOrdered) ? body.dishesOrdered : undefined,
          autoDraft: true,
          preferLocal: !fromCustomer && Boolean(body.preferLocal)
        });
        if (receipt && !previous) pendingReviews.set(receipt.key,task);
        let review;
        try { review=await task; } finally { if (receipt && !previous) pendingReviews.delete(receipt.key); }
        if (!previous) broadcastReviewChange('review_created', review.id);
        if (fromCustomer) return sendJson(res,201,{review:store.getCustomerReview(review.id)});

        return sendJson(res, 201, {
          review,
          alerts: store.getAlerts(),
          triggeredUrgentAlert: review.isUrgentAlert
        });
      }

      // 单条评价详情
      const singleMatch = pathname.match(/^\/api\/reviews\/([^/]+)$/);
      if (method === 'GET' && singleMatch) {
        const id = decodeURIComponent(singleMatch[1]);
        const role = reqUrl.searchParams.get('role') || 'merchant';
        const review = role === 'customer'
          ? store.getCustomerReview(id)
          : store.getPublicReview(id);
        if (!review) return sendJson(res, 404, { error: '评价不存在' });
        return sendJson(res, 200, { review });
      }

      // 生成或微调草稿（生成仅进入 pending_owner_confirm 状态，绝不直发）
      const draftMatch = pathname.match(/^\/api\/reviews\/([^/]+)\/draft$/);
      if (draftMatch && method === 'POST') {
        const id = decodeURIComponent(draftMatch[1]);
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});

        if(typeof body.expectedHash==='string' && store.getReviewRecord(id)?.draftHash!==body.expectedHash)
          return sendJson(res,409,{code:'DRAFT_CHANGED',error:'草稿已由其他页面修改，请重新核对'});
        if (body.autoSend === true || body.skipConfirm === true) {
          store.state.ownerConfirmBlockedCount += 1;
          store.logAudit('SEND_BLOCKED_AUTOSEND', `拦截 ${id} 生成草稿时自动直发请求`, id);
          store.persist();
          return sendJson(res, 409, {
            error: '生成草稿后必须处于待店主确认状态，禁止绕过确认自动发出',
            code: 'OWNER_CONFIRM_REQUIRED'
          });
        }

        const result = await store.generateDraftForReviewAsync(id, {
          tone: body.tone,
          regenerate: Boolean(body.regenerate),
          preferLocal: Boolean(body.preferLocal),
          previewOnly: body.previewOnly === true,
          currentDraft: typeof body.currentDraft === 'string' ? body.currentDraft : ''
        });
        if (result.error === 'NOT_FOUND') return sendJson(res, 404, { error: '评价不存在' });
        if (result.error === 'ALREADY_SENT') {
          return sendJson(res, 409, { error: '该评价已由店主确认发出，无需重复生成', code: 'ALREADY_SENT' });
        }
        if (result.error === 'DRAFT_CHANGED') return sendJson(res, 409, {error:'草稿已有新修改，请核对后再生成',code:result.error});
        if (body.previewOnly !== true) broadcastReviewChange('review_drafted', id);
        return sendJson(res, 200, result);
      }

      // 保存店主手动修改的草稿（强制合规红线检测，违规返回 HTTP 422）
      if (draftMatch && method === 'PUT') {
        const id = decodeURIComponent(draftMatch[1]);
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});
        if(typeof body.expectedHash==='string' && store.getReviewRecord(id)?.draftHash!==body.expectedHash)
          return sendJson(res,409,{code:'DRAFT_CHANGED',error:'草稿已由其他页面修改，请重新核对'});
        const result = store.updateDraftForReview(id, body.draft, body.tone);
        if (result.error === 'NOT_FOUND') return sendJson(res, 404, { error: '评价不存在' });
        if (result.error === 'ALREADY_SENT') {
          return sendJson(res, 409, { error: '该评价已发出，无法修改', code: 'ALREADY_SENT' });
        }
        if (result.error === 'COMPLIANCE_VIOLATION') {
          return sendJson(res, 422, {
            error: result.compliance.violations.map((v) => v.reason).join('；'),
            code: 'COMPLIANCE_VIOLATION',
            violations: result.compliance.violations
          });
        }
        broadcastReviewChange('review_drafted', id);
        return sendJson(res, 200, result);
      }

      // 店主确认发出（两阶段硬拦截：未确认/无草稿/指纹不一致返回 HTTP 409；违规返回 HTTP 422）
      const sendMatch = pathname.match(/^\/api\/reviews\/([^/]+)\/send$/);
      if (sendMatch && method === 'POST') {
        const id = decodeURIComponent(sendMatch[1]);
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});

        // 若前端同时带了最新编辑草稿但还没保存，绝不允许直接绕过保存直接发，或者先拦截违规
        if (typeof body.draft === 'string') {
          const rec = store.getReviewRecord(id);
          if (!rec) return sendJson(res, 404, { error: '评价不存在' });
          const check = checkReplyCompliance(body.draft, { customerName: rec.customerName });
          if (!check.ok) {
            store.state.complianceBlockCount += 1;
            store.logAudit('COMPLIANCE_BLOCKED_ON_SEND', `拦截 ${id} 带违规内容的发送请求`, id);
            store.persist();
            return sendJson(res, 422, {
              error: check.violations.map((v) => v.reason).join('；'),
              code: 'COMPLIANCE_VIOLATION',
              violations: check.violations
            });
          }
        }

        const receipt=receiptFor(body);
        const previous=receipt && store.state.receipts?.[receipt.key];
        if(previous){
          if(previous.digest!==receipt.digest) return sendJson(res,409,{error:'提交内容已更改，请重新确认'});
          return sendJson(res,200,{review:store.getPublicReview(id),alerts:store.getAlerts()});
        }
        const result = store.confirmAndSend(id, {...body,receipt});
        if (result.error === 'NOT_FOUND') return sendJson(res, 404, { error: '评价不存在' });
        if (result.error === 'ALREADY_SENT') {
          return sendJson(res, 409, { error: '该评价已发出，请勿重复发送', code: 'ALREADY_SENT' });
        }
        if (result.error === 'OWNER_CONFIRM_REQUIRED' || result.error === 'DRAFT_HASH_MISMATCH') {
          return sendJson(res, 409, {
            error: result.reason,
            code: result.error
          });
        }
        if (result.error === 'COMPLIANCE_VIOLATION') {
          return sendJson(res, 422, {
            error: result.compliance.violations.map((v) => v.reason).join('；'),
            code: 'COMPLIANCE_VIOLATION',
            violations: result.compliance.violations
          });
        }
        broadcastReviewChange('review_sent', id);
        return sendJson(res, 200, {
          review: result.review,
          alerts: store.getAlerts()
        });
      }

      // ================= 合规校验与分类试测工具接口 =================
      if (method === 'POST' && pathname === '/api/compliance/check') {
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});
        let reviewCtx = {};
        if (body.reviewId) {
          const rec = store.getReviewRecord(body.reviewId);
          if (rec) reviewCtx = { customerName: rec.customerName };
        } else if (body.customerName) {
          reviewCtx = { customerName: body.customerName };
        }
        const text = body.text || body.draft || '';
        const check = checkReplyCompliance(text, reviewCtx);
        const guard=checkJudgeDraftRedlines(text,reviewCtx);
        if (guard.hasRedline) {check.ok=false;check.violations=guard.violations;}
        if (!check.ok && body.strict === true) {
          store.state.complianceBlockCount += 1;
          store.logAudit(
            'COMPLIANCE_BLOCKED_CHECK',
            `严格校验拦截回复草案：${check.violations.map((v) => v.label).join('、')}`,
            body.reviewId || null
          );
          store.persist();
          return sendJson(res, 422, {
            ok: false,
            code: 'COMPLIANCE_VIOLATION',
            error: check.violations.map((v) => v.reason).join('；'),
            violations: check.violations
          });
        }
        return sendJson(res, 200, check);
      }

      if (method === 'POST' && pathname === '/api/classify') {
        const body = await readJsonBody(req);
        if (!creation && !access.active(req)) return sendJson(res,401,{error:'登录已失效，请重新解锁'});
        const content = String(body.content || '').trim();
        if (!content) return sendJson(res, 400, { error: '内容不能为空' });
        const rating = body.rating !== undefined && body.rating !== null ? Number(body.rating) : null;
        const classification = await classifyReviewSmart(content, rating, {
          customerName: body.customerName || '',
          dishesOrdered: Array.isArray(body.dishesOrdered) ? body.dishesOrdered : undefined,
          preferLocal: Boolean(body.preferLocal)
        });
        return sendJson(res, 200, {
          classification,
          pii: maskPII(content, { customerName: body.customerName || '' }),
          model_source: classification.model_source || 'local-classifier',
          usedAi: Boolean(classification.usedAi)
        });
      }

      // ================= 复盘台账导出（脱敏）、审计日志与自测 =================
      if (method === 'GET' && (pathname === '/api/export/ledger.csv' || pathname === '/api/export.csv')) {
        return sendText(res, 200, store.exportLedgerCsv(), 'text/csv; charset=utf-8', {
          'Content-Disposition': attachmentName('陶仙居评价复盘台账', 'csv')
        });
      }

      if (method === 'GET' && (pathname === '/api/export/ledger.md' || pathname === '/api/export.md')) {
        return sendText(res, 200, store.exportLedgerMarkdown(), 'text/markdown; charset=utf-8', {
          'Content-Disposition': attachmentName('陶仙居评价复盘台账', 'md')
        });
      }

      if (method === 'GET' && pathname === '/api/audit') {
        const limit = Number(reqUrl.searchParams.get('limit') || 100);
        const action = reqUrl.searchParams.get('action') || '';
        const items = store.getAuditLog(500).filter((a) => !action || a.action.startsWith(action));
        return sendJson(res, 200, { items: items.slice(0, Math.max(1, Math.min(500, limit))) });
      }

      if (method === 'GET' && pathname === '/api/selftest') {
        const evalResult = evaluateClassifier();
        return sendJson(res, 200, {
          classifier: evalResult,
          thresholds: { required: 90, target: 95 },
          pass: evalResult.seed.percentage >= 95 && evalResult.validation.percentage >= 90
        });
      }

      if (method === 'POST' && pathname === '/api/reset') {
        store.resetToSeed();
        broadcastEvent('reset', { serverTime: Date.now() });
        return sendJson(res, 200, {
          ok: true,
          overview: store.getOverview(),
          alerts: store.getAlerts()
        });
      }

      // ================= 静态页面与资源 =================
      if ((method === 'GET' || method === 'HEAD') && (pathname === '/' || pathname === '/index.html')) {
        if (serveStatic(res, 'index.html', method, publicDir)) return;
      }

      if ((method === 'GET' || method === 'HEAD') && !pathname.startsWith('/api/')) {
        if (serveStatic(res, pathname.slice(1), method, publicDir)) return;
      }

      return sendJson(res, 404, { error: 'Not Found' });
    } catch (err) {
      const status = err.statusCode || 500;
      return sendJson(res, status, {
        ok: false,
        error: err.message || 'Internal Server Error',
        code: err.code || undefined,
        violations: err.violations || undefined
      });
    }
  });

  server.on('listening', () => {
    const addr = server.address();
    if (addr && typeof addr === 'object') {
      activePort = addr.port;
    }
  });

  server.on('close', () => {
    clearInterval(heartbeat);
    for (const client of sseClients) {
      try {
        client.res.end();
      } catch {
        // 忽略关闭异常
      }
    }
    sseClients.clear();
  });

  return { server, store, judgeStore };
}

// 直接运行 `node server.mjs` 时启动监听
const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(__filename);
if (isMain) {
  const HOST = process.env.HOST || DEFAULT_HOST;
  const PORT = Number(process.env.PORT || DEFAULT_PORT);
  const { server } = createAppServer({ port: PORT });
  server.listen(PORT, HOST, () => {
    console.log(`[陶仙居鱼籽炸酱面 · 外卖评价回复助手] 已启动：http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  });
}
