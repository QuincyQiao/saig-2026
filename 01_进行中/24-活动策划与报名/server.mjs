import {interpretEventBrief,checkEventPurpose,reviewScenario} from './src/event-brief.mjs';
import {isOpen,publicInfo,passPublicFields,checkPublicText,inAppMessage,dueStage} from './src/event-flow.mjs';
import {workOrders} from './src/work-order.mjs';
import {staffAccess} from './src/staff-access.mjs';
import http from 'node:http';
import { realpathSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ActivityStore } from './src/store.mjs';
import { PRESET_THEMES } from './src/seeds.mjs';
import {
  verifyActivityScope,
  validateReminderMessage,
  detectCrossActivityRequest
} from './src/isolation.mjs';
import { toCsv } from './src/csv.mjs';
import {
  generateActivityPlanAsync,
  renderPlanMarkdown,
  renderPlanHtml,
  generateOnePageSummary
} from './src/generator.mjs';
import { isWorkAiAvailable } from './src/saig-work-ai.mjs';
import { callImageAI, isImageAiAvailable } from './src/saig-image-ai.mjs';
import { listArtPack, generatedDir, pickFallbackArt, saveGeneratedImage } from './src/artpack.mjs';
import { renderPosterSvg, POSTER_STYLES } from './src/poster.mjs';
import { renderQrSvg } from './src/qrcode.mjs';
import {
  createJudgeAuditStore,
  judgeEventWithAI,
  normalizeJudgePayload
} from './src/ai-judge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_DIR = path.join(__dirname, 'public');
const DEFAULT_DATA_DIR = path.join(__dirname, 'data');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg'
};

// 静态页与接口统一安全头：禁止外部脚本、禁止被外站嵌入、链接带 scopeToken 时不外泄 Referer
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'"
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS
  });
  res.end(body);
}

function sendText(res, status, content, contentType, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    ...SECURITY_HEADERS,
    ...extraHeaders
  });
  res.end(content);
}

function attachmentHeader(filename) {
  const ascii = filename.replace(/[^A-Za-z0-9._-]/g, '_');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

async function readRawBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1024 * 1024) {
      const err = new Error('请求体过大。');
      err.status = 413;
      err.code = 'PAYLOAD_TOO_LARGE';
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readJsonBody(req) {
  const raw = (await readRawBody(req)).trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('JSON 格式无效。');
    err.status = 400;
    err.code = 'INVALID_JSON';
    throw err;
  }
}

// 注意：上海网关 gate.mjs 依赖下面 return 行的字面写法注入 /saig26/run/24/~<room> 前缀，请勿改写该行。
export function getBaseUrl(req) {
  const host = req.headers.host || `localhost:${process.env.PORT || 8824}`;
  const proto = req.headers['x-forwarded-proto'] || 'http';
  return `${proto}://${host}`;
}

/**
 * 从网卡列表里挑一个手机能直连的局域网 IPv4：
 * 优先 192.168.* > 10.* > 172.16-31.*，排除回环、链路本地 169.254.*，Tailscale 100.64/10 垫底。
 */
export function pickLanIPv4(interfaces = os.networkInterfaces()) {
  const candidates = [];
  for (const [name, list] of Object.entries(interfaces || {})) {
    for (const addr of list || []) {
      const family = typeof addr.family === 'number' ? `IPv${addr.family}` : addr.family;
      if (family !== 'IPv4' || addr.internal) continue;
      const ip = String(addr.address || '');
      if (!ip || ip.startsWith('127.') || ip.startsWith('169.254.')) continue;
      let score = 9;
      if (ip.startsWith('192.168.')) score = 1;
      else if (ip.startsWith('10.')) score = 2;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) score = 3;
      else if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) score = 8;
      if (/^(utun|tailscale|docker|veth|vmnet|bridge|llw|awdl)/i.test(name)) score += 4;
      candidates.push({ ip, score });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  return candidates[0]?.ip || null;
}

/**
 * 二维码 / 海报 / 分享链接用的基址：先取 getBaseUrl(req)（线上已被网关注入子路径），
 * 仅当它指向本机回环（http://127.0.0.1 或 http://localhost）时换成局域网 IPv4，保证现场手机扫码可达。
 */
export function getShareBaseUrl(req, { lanIp } = {}) {
  const base = getBaseUrl(req);
  // The gateway can inject the prefix into getBaseUrl itself, or pass
  // a stripped path and X-Forwarded-Prefix. Include it exactly once.
  const upstream=String(req.headers['x-forwarded-host']||'').split(',')[0].trim();
  const viaProxy=String(req.headers['x-forwarded-prefix']||'').split(',')[0].trim().replace(/\/+$/,'');
  const prefix=String(req.url||'').match(GATEWAY_PREFIX_RE)?.[0]||viaProxy||process.env.BASE_PATH||'';
  const origin=new URL(base);
  if(/^[a-z0-9.\-:\[\]]+$/i.test(upstream))origin.host=upstream;
  if(origin.pathname==='/'&&/^\/[a-z0-9_.~/-]+$/i.test(prefix)&&!prefix.includes('//')&&!prefix.includes('..'))
    return origin.origin+prefix.replace(/\/+$/,'');
  if(upstream)return origin.href.replace(/\/$/,'');
  if (!base.startsWith('http://127.0.0.1') && !base.startsWith('http://localhost')) return base;
  const ip = lanIp !== undefined ? lanIp : process.env.LAN_IP || pickLanIPv4();
  if (!ip) return base;
  return base.replace(/^http:\/\/(?:127\.0\.0\.1|localhost)(?=[:/]|$)/, `http://${ip}`);
}

// 网关子路径：/saig26/run/<题号>/~<房间>（若网关未剥离前缀则由服务端自行剥离）
export const GATEWAY_PREFIX_RE = /^\/saig26\/run\/[^/]+\/~[^/]+/;
const STATIC_ASSETS = new Set([
  'event.css','enterprise-console.css','qr-scanner.js','conversation.js','conversation.css','presentation.js','event.js','ticket.js',
  'styles.css',
  'app.js',
  'ui-theme.js',
  'ui-theme.css',
  'register.js',
  'register.html',
  'demo-autoplay.css',
  'demo-autoplay.js',
  'agent-simple.css',
  'agent-simple.js'
]);

/**
 * 把任意部署形态的路径还原为应用内路径：
 * /saig26/run/24/~room/api/x → /api/x；…/register/<id>/ → /register/<id>；…/styles.css → /styles.css
 */
export function normalizeAppPath(pathname, basePath = process.env.BASE_PATH || '') {
  let p = pathname || '/';
  const base = String(basePath || '').replace(/\/+$/, '');
  if (base && (p === base || p.startsWith(`${base}/`))) p = p.slice(base.length) || '/';
  const gw = p.match(GATEWAY_PREFIX_RE);
  if (gw) p = p.slice(gw[0].length) || '/';
  if (!p.startsWith('/api/')) {
    const apiIdx = p.indexOf('/api/');
    if (apiIdx > 0) return p.slice(apiIdx);
    const artIdx = p.indexOf('/art/');
    if (artIdx > 0) return p.slice(artIdx);
    if (p.startsWith('/art/')) return p;
    // 先认静态资源：/register/<id>/ 页面里的 ../register.js 会解析成 /register/register.js
    const file = p.slice(p.lastIndexOf('/') + 1);
    if (STATIC_ASSETS.has(file)) return `/${file}`;
    const reg = p.match(/\/register\/([^/]+)\/?$/);
    if (reg) return `/register/${reg[1]}`;
    if (p.endsWith('/') || p.endsWith('/index.html')) return '/';
  }
  return p;
}

function extractScopeToken(req, urlObj, body = null) {
  return (
    req.headers['x-activity-scope-token'] ||
    urlObj.searchParams.get('scopeToken') ||
    (body && typeof body.scopeToken === 'string' ? body.scopeToken : '') ||
    ''
  );
}

async function serveStaticFile(res, filePath) {
  try {
    const content = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      ...SECURITY_HEADERS
    });
    res.end(content);
  } catch {
    sendText(res, 404, 'Not Found', 'text/plain; charset=utf-8');
  }
}

function isAllowedOrigin(req, env = process.env) {
  const origin = req.headers.origin;
  if (!origin) return true;
  let originHost = '';
  try {
    originHost = new URL(origin).host;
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
  const trustProxy = Boolean(env.SAIG_AI_SOCKET) || env.SAIG_TRUST_PROXY === '1';
  if (trustProxy) {
    if (req.headers['sec-fetch-site'] === 'same-origin') return true;
    if (req.headers.referer) {
      try {
        if (new URL(req.headers.referer).host === originHost) return true;
      } catch {
        // ignore invalid referer
      }
    }
    if (originHost === 'example.invalid' || originHost.endsWith('.example.invalid')) return true;
  }
  return false;
}

/**
 * 构建 HTTP 服务实例（可供直接运行或测试导入）
 */
export function createApp({
  dataDir = DEFAULT_DATA_DIR,
  judgeAuditPath = null,
  env = process.env,
  port = Number(process.env.PORT || 8824)
} = {}) {
  const store = new ActivityStore(dataDir);
  const orders=workOrders(dataDir);
  const access=staffAccess({appId:'moyi-24',appTitle:'活动策划与报名',dataDir,env});
  const resolvedJudgeAuditPath =
    judgeAuditPath || env.SAIG_JUDGE_AUDIT_PATH || path.join(dataDir, 'judge-audit.json');
  const judgeAuditStore = createJudgeAuditStore(resolvedJudgeAuditPath);

  async function requireScopedActivity(req, res, urlObj, activityId, actionName, body = null) {
    const activity = await store.getActivity(activityId);
    const token = extractScopeToken(req, urlObj, body);
    const check = verifyActivityScope(activity, token);
    if (!check.ok) {
      await store.appendAudit({
        activityId: activityId || 'UNKNOWN',
        action: actionName,
        outcome: 'BLOCKED',
        code: check.code,
        detail: check.message
      });
      sendJson(res, check.status, {
        ok: false,
        code: check.code,
        error: check.message,
        redlineEnforced: true
      });
      return null;
    }
    return activity;
  }

  /**
   * 红线：作用域已校验后，再检查请求里是否夹带其他活动 ID / 全量标志，命中即 403 并写审计
   */
  async function denyCrossActivity(res, urlObj, activityId, actionName, code, body = null) {
    const hit = detectCrossActivityRequest(activityId, { query: urlObj.searchParams, body });
    if (!hit) return false;
    await store.appendAudit({
      activityId,
      action: actionName,
      outcome: 'BLOCKED',
      code,
      detail: `红线硬拦截：${hit.where === 'query' ? '查询参数' : '请求体'} ${hit.param}=${hit.value} 指向其他活动或全量范围，已拒绝。`
    });
    sendJson(res, 403, {
      ok: false,
      code,
      error: '红线硬拦截：报名信息只用于本活动，禁止跨活动导出、群发、导入或复用报名人信息！',
      offendingParam: hit.param,
      redlineEnforced: true
    });
    return true;
  }

  const responseFor=activity=>({ok:true,activity,usedAi:Boolean(activity.plan?.usedAi),
    model_source:activity.plan?.model_source||'local-plan-engine'});
  async function presentTicket(activityId,id) {
    const bucket=await store.getScopedBucket(activityId);
    const activity=await store.getActivity(activityId);
    const registration=bucket.registrations.find(row=>row.id===id);
    if(!registration)throw Object.assign(Error('本场报名凭证不存在'),{status:404});
    return {ok:true,registration,remainingSlots:activity.stats.remainingSlots,message:'报名成功！凭证仅限本次活动签到核验。'};
  }
  const notifyDue=async id=>{
    if(!orders.requiresApproval())await store.dispatchDue(id);
  };
  let timer;
  let ticking=false;
  async function runDue(){
    if(ticking||orders.requiresApproval())return;
    ticking=true;
    try{
      for(const activity of await store.listActivities())if(dueStage(activity))await notifyDue(activity.id);
    } catch{console.error('暂时未能写入票内提醒，将在下次检查时重试。')}
    finally{ticking=false}
  }

  const server = http.createServer(async (req, res) => {
    let urlObj;
    let rawPath;
    try {
      urlObj = new URL(req.url || '/', getBaseUrl(req));
      rawPath = decodeURIComponent(urlObj.pathname);
    } catch {
      return sendJson(res, 400, { ok: false, code: 'BAD_REQUEST', error: '请求路径无效。' });
    }
    const method = (req.method || 'GET').toUpperCase();

    // 网关子路径根（无结尾斜杠）→ 补斜杠，保证页面内相对路径解析到正确子目录
    const gwRoot = rawPath.match(GATEWAY_PREFIX_RE);
    if (method === 'GET' && gwRoot && rawPath === gwRoot[0]) {
      res.writeHead(301, { Location: `${urlObj.pathname}/${urlObj.search}` });
      return res.end();
    }
    const pathname = normalizeAppPath(rawPath);

    try {
      const sharedRead=method==='GET' && (['/api/presets','/api/activities'].includes(pathname)||
        /^\/api\/activities\/[^/]+\/(?:poster|qrcode|ticket-qr\/[^/]+)\.svg$/.test(pathname));
      if(await access.handle(req,res,urlObj,pathname,{
        privateApi:pathname.startsWith('/api/')&&!pathname.startsWith('/api/public/')&&pathname!=='/api/health'&&!sharedRead,
        privatePage:['/','/index.html'].includes(pathname)
      }))return;
      if(pathname==='/api/workflow/policy')return sendJson(res,200,await orders.policy(req,readJsonBody));
      // 1. 健康检查
      if ((method === 'GET' || method === 'HEAD') && pathname === '/api/health') {
        await store.init();
        const hasSocket = Boolean(env.SAIG_AI_SOCKET);
        const isOffline = env.SAIG_AI_OFFLINE === '1';
        const healthPayload = {
          ok: true,
          service: 'saig-24-cultural-event-assistant', storage:'sqlite',
          orderId: '#24',
          host: '江岸区墨以文化',
          port,
          isolationMode: 'strict-per-activity-scope',
          aiSocket: hasSocket,
          aiWorkReady: isWorkAiAvailable(env),
          imageAi: isImageAiAvailable(env),
          aiMode: isOffline ? 'offline' : (hasSocket || isWorkAiAvailable(env)) ? 'socket' : 'local-reasoning-engine',
          judgeEndpoint: './api/ai/judge',
          judgementCount: judgeAuditStore.count(),
          overrideCount: judgeAuditStore.overrideCount(),
          shareBaseUrl: getShareBaseUrl(req),
          timestamp: new Date().toISOString()
        };
        if (method === 'HEAD') {
          const body = JSON.stringify(healthPayload, null, 2);
          res.writeHead(200, {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': Buffer.byteLength(body),
            'Cache-Control': 'no-store',
            ...SECURITY_HEADERS
          });
          return res.end();
        }
        return sendJson(res, 200, healthPayload);
      }

      // 1.2 AI 策展插画主视觉生图与素材包
      if (method === 'GET' && pathname === '/api/art-pack') {
        return sendJson(res, 200, {
          ok: true,
          imageAi: isImageAiAvailable(env),
          ...listArtPack(dataDir),
        });
      }

      if (method === 'GET' && pathname.startsWith('/art/')) {
        const name = path.basename(pathname.slice('/art/'.length));
        if (/^[\w.-]+\.(?:jpg|jpeg|png)$/i.test(name)) {
          return await serveStaticFile(res, path.join(PUBLIC_DIR, 'art', name));
        }
        return sendJson(res, 404, { ok: false, error: '未找到艺术主图' });
      }

      if (method === 'GET' && pathname.startsWith('/api/generated/')) {
        const name = path.basename(pathname.slice('/api/generated/'.length));
        if (/^[a-f0-9]{12,64}\.(?:jpg|jpeg|png)$/i.test(name)) {
          return await serveStaticFile(res, path.join(generatedDir(dataDir), name));
        }
        return sendJson(res, 404, { ok: false, error: '未找到生成主图' });
      }

      if (method === 'POST' && pathname === '/api/ai/generate-image') {
        if (!isAllowedOrigin(req, env)) {
          return sendJson(res, 403, { ok: false, code: 'INVALID_ORIGIN', error: '写请求来源未通过同源校验，已拦截。' });
        }
        const body = await readJsonBody(req);
        const prompt = String(body.prompt || '').trim();
        if (!prompt) {
          return sendJson(res, 400, { ok: false, code: 'EMPTY_PROMPT', error: '请输入活动海报视觉画面描述' });
        }
        if (/身份证|护照|微信号|手机号|明星肖像|换脸|虚假抽奖|返现/.test(prompt)) {
          return sendJson(res, 422, { ok: false, code: 'COMPLIANCE_BLOCKED', error: '画面描述命中隐私或合规红线，已拦截。' });
        }
        const aiRes = await callImageAI('24', { prompt, style: 'exhibition-poster', aspect: '3:4', env });
        let ref = '';
        let imageUrl = '';
        let provider = 'local-art-pack';
        let model = 'event-art-curated';
        let cached = false;
        let fallbackUsed = false;
        if (aiRes.ok && aiRes.buffer) {
          const meta = saveGeneratedImage(aiRes.buffer, aiRes.mime, prompt, dataDir);
          ref = meta.ref;
          imageUrl = `./api/generated/${meta.filename}`;
          provider = aiRes.provider || 'minimax';
          model = aiRes.model || 'image-01';
          cached = Boolean(aiRes.cached);
        } else {
          const fb = pickFallbackArt(prompt);
          ref = `art:${fb.id}`;
          imageUrl = `./art/${fb.file}`;
          fallbackUsed = true;
        }
        return sendJson(res, 200, {
          ok: true,
          ref,
          imageUrl,
          provider,
          model,
          cached,
          fallback_used: fallbackUsed,
          aigcLabel: 'AI 辅助生成 · 墨以文化',
          latency_ms: aiRes.latencyMs || 0,
        });
      }

      // 1.5 AI 活动人群/场地冲突核查、文案合规审查与报名隐私红线裁决闭环
      if (method === 'POST' && pathname === '/api/ai/judge') {
        if (!isAllowedOrigin(req, env)) {
          return sendJson(res, 403, { ok: false, code: 'INVALID_ORIGIN', error: '写请求来源未通过同源校验，已拦截。' });
        }
        const body = await readJsonBody(req);
        const requestedActivityId =
          typeof body.activityId === 'string' && body.activityId.trim()
            ? body.activityId.trim()
            : typeof body.input?.activityId === 'string' && body.input.activityId.trim()
              ? body.input.activityId.trim()
              : null;
        const [activity, existingActivities] = await Promise.all([
          requestedActivityId ? store.getActivity(requestedActivityId) : Promise.resolve(null),
          store.listActivities()
        ]);
        const normalizedCheck = normalizeJudgePayload(body, activity);
        if (!normalizedCheck.hasAnySignal) {
          return sendJson(res, 400, {
            ok: false,
            code: 'EMPTY_JUDGE_INPUT',
            error: '请提供活动 ID、活动策划参数、宣传文案或报名隐私核查内容。'
          });
        }
        if (body.scenarioReview && !activity) return sendJson(res,404,{ok:false,error:'请重新选择本场活动。'});
        const scenario=reviewScenario(body);
        const verdict = await judgeEventWithAI(scenario, { activity, existingActivities, env });
        if (body.previewOnly===true) {
          const {input_summary,latency_ms,model_source,hard_override,hard_safety_floor,raw_sensitive_detected,...visible}=verdict;
          return sendJson(res,200,{...visible,previewOnly:true,auto_executed:false,
            source:model_source==='local-reasoning-engine'?'local':'assisted'});
        }
        const saved = judgeAuditStore.recordJudgement(verdict);
        if (saved.decision === 'REDLINE_BLOCKED') {
          await store.appendAudit({
            activityId: saved.activityId || 'GLOBAL',
            action: 'AI_JUDGE_REDLINE',
            outcome: 'BLOCKED',
            code: 'AI_PRIVACY_REDLINE_BLOCKED',
            detail: `AI 裁决（${saved.id}）触发报名隐私与单活动用途红线拦截，敏感原文未落盘。`
          });
        }
        return sendJson(res, 200, saved);
      }

      if (method === 'POST' && pathname === '/api/ai/judge/override') {
        if (!isAllowedOrigin(req, env)) {
          return sendJson(res, 403, { ok: false, code: 'INVALID_ORIGIN', error: '写请求来源未通过同源校验，已拦截。' });
        }
        const body = await readJsonBody(req);
        const result = judgeAuditStore.applyOverride({
          id: typeof body.id === 'string' ? body.id.trim() : typeof body.judgementId === 'string' ? body.judgementId.trim() : '',
          decision: typeof body.decision === 'string' ? body.decision.trim() : '',
          note: typeof body.note === 'string' ? body.note : typeof body.reason === 'string' ? body.reason : undefined,
          operator: typeof body.operator === 'string' ? body.operator : undefined
        });
        if (!result.ok) {
          return sendJson(res, result.statusCode, { ok: false, code: result.code, error: result.error });
        }
        await store.appendAudit({
          activityId: result.judgement.activityId || 'GLOBAL',
          action: 'AI_JUDGE_OVERRIDE',
          outcome: 'ALLOWED',
          code: 'HUMAN_OVERRIDE_RECORDED',
          detail: `人工覆写 AI 裁决 ${result.judgement.id} → ${result.judgement.decision} 并已落盘留痕。`
        });
        return sendJson(res, 200, {
          ...result.judgement,
          ok: true,
          overridden: true,
          judgement: result.judgement
        });
      }

      if (method === 'GET' && pathname === '/api/ai/judgements') {
        const id = urlObj.searchParams.get('id');
        if (id) {
          const item = judgeAuditStore.get(id);
          if (!item) return sendJson(res, 404, { ok: false, code: 'JUDGEMENT_NOT_FOUND', error: '未找到对应裁决记录。' });
          return sendJson(res, 200, { ok: true, judgement: item });
        }
        const activityId = urlObj.searchParams.get('activityId') || null;
        const limit = urlObj.searchParams.get('limit') || 20;
        return sendJson(res, 200, {
          ok: true,
          total: judgeAuditStore.count(),
          overrideCount: judgeAuditStore.overrideCount(),
          judgements: judgeAuditStore.list({ activityId, limit })
        });
      }

      const singleJudgeMatch = pathname.match(/^\/api\/ai\/judgements\/([A-Za-z0-9_-]{1,64})$/);
      if (method === 'GET' && singleJudgeMatch) {
        const item = judgeAuditStore.get(singleJudgeMatch[1]);
        if (!item) return sendJson(res, 404, { ok: false, code: 'JUDGEMENT_NOT_FOUND', error: '未找到对应裁决记录。' });
        return sendJson(res, 200, { ok: true, judgement: item });
      }

      // 2. 红线硬拦截：全局跨活动查询、合并导出、跨活动群发
      if (pathname === '/api/registrations' || pathname.startsWith('/api/registrations/')) {
        await store.appendAudit({
          activityId: 'GLOBAL',
          action: `${method} ${pathname}`,
          outcome: 'BLOCKED',
          code: 'CROSS_ACTIVITY_FORBIDDEN',
          detail: '红线硬拦截：禁止全局或跨活动查询、合并、导出报名信息！报名信息仅用于单次活动。'
        });
        return sendJson(res, 403, {
          ok: false,
          code: 'CROSS_ACTIVITY_FORBIDDEN',
          error: '红线硬拦截：禁止跨活动查询、合并或导出报名信息，每个活动的报名数据严格隔离！',
          redlineEnforced: true
        });
      }

      if (pathname === '/api/reminders/broadcast') {
        await store.appendAudit({
          activityId: 'GLOBAL',
          action: `${method} ${pathname}`,
          outcome: 'BLOCKED',
          code: 'CROSS_ACTIVITY_BROADCAST_FORBIDDEN',
          detail: '红线硬拦截：禁止跨活动群发通知或二次营销！'
        });
        return sendJson(res, 403, {
          ok: false,
          code: 'CROSS_ACTIVITY_BROADCAST_FORBIDDEN',
          error: '红线硬拦截：禁止向非本活动报名者群发通知或进行二次营销！',
          redlineEnforced: true
        });
      }

      // 3. 预设样例与风格元信息
      if (method === 'GET' && pathname === '/api/presets') {
        return sendJson(res, 200, {
          ok: true,
          presets: PRESET_THEMES,
          posterStyles: POSTER_STYLES
        });
      }

      // 4. 审计日志
      if (method === 'GET' && pathname === '/api/audit') {
        const activityId = urlObj.searchParams.get('activityId') || null;
        const logs = await store.listAuditLogs(activityId);
        return sendJson(res, 200, { ok: true, logs });
      }

      // 5. 活动列表与新建（仅主办方会话或本机演示态返回 scopeToken；市民角色请求剥离 scopeToken）
      if (method === 'GET' && pathname === '/api/activities') {
        const activities = await store.listActivities();
        const isCitizenRole = !access.authorized(req,urlObj) ||
          urlObj.searchParams.get('public') === '1' ||
          String(req.headers['x-client-role'] || '').toLowerCase() === 'citizen';
        const safeActivities = isCitizenRole
          ? activities.filter(isOpen).map(publicInfo)
          : activities;
        return sendJson(res, 200, { ok: true, activities: safeActivities });
      }

      if (method === 'POST' && pathname === '/api/activities/interpret') {
        if (!isAllowedOrigin(req,env)) return sendJson(res,403,{ok:false,code:'INVALID_ORIGIN'});
        const body = await readJsonBody(req);
        return sendJson(res,200,{ok:true,...interpretEventBrief(body)});
      }

      if (method === 'POST' && pathname === '/api/activities') {
        const body = await readJsonBody(req);
        const draft=Boolean(access.hasSession(req)||req.headers['idempotency-key']||req.headers.origin||body.draft);
        // Legacy local examples are kept separate from the publication path.
        const data=await orders.once(req,'event/create',body,{
          run:async()=>{
            const activity=await store.createActivity(body,{env,draft});
            return {data:responseFor(activity),ref:activity.id};
          },
          restore:async id=>responseFor(await store.getActivity(id))
        });
        return sendJson(res,data.pending?200:201,data);
      }

      const publish=pathname.match(/^\/api\/activities\/([^/]+)\/publish$/);
      if(method==='POST' && publish){
        const id=publish[1], body=await readJsonBody(req);
        const activity=await requireScopedActivity(req,res,urlObj,id,'PUBLISH',body);
        if(!activity||await denyCrossActivity(res,urlObj,id,'PUBLISH','CROSS_ACTIVITY_ACCESS_DENIED',body))return;
        if(body.confirmed!==true)return sendJson(res,422,{ok:false,error:'请主办方核对活动与票内提醒后确认发布。'});
        const data=await orders.once(req,'event/publish/'+id,body,{
          routine:false,
          run:async()=>({data:responseFor(await store.publish(id,body.version)),ref:id}),
          restore:async ref=>responseFor(await store.getActivity(ref))
        });
        await notifyDue(id);
        return sendJson(res,200,data);
      }

      if (method === 'POST' && pathname === '/api/activities/plan') {
        const body = await readJsonBody(req);
        const title = String(body.title || '').trim();
        const dateText = String(body.dateText || '').trim();
        const location = String(body.location || '').trim();
        if (!title || !dateText || !location) {
          return sendJson(res, 400, { ok: false, code: 'VALIDATION_ERROR', error: '请填写完整的活动主题、时间与地点。' });
        }
        checkEventPurpose(body);
        const plan = await generateActivityPlanAsync(body, { env });
        return sendJson(res, 200, {
          ok: true,
          plan,
          usedAi: Boolean(plan.usedAi),
          model_source: plan.model_source || 'local-plan-engine'
        });
      }

      // 6. 公开 H5 报名信息与提交（绝对不泄露 scopeToken 和他人名单）
      const publicActMatch = pathname.match(/^\/api\/public\/activities\/([^/]+)$/);
      if (method === 'GET' && publicActMatch) {
        const activity=await store.getActivity(publicActMatch[1]);
        const preview=access.authorized(req,urlObj)&&urlObj.searchParams.get('preview')==='1';
        if(!activity||(!isOpen(activity)&&!preview))return sendJson(res,404,{ok:false,error:'本场尚未开放报名。'});
        if(!preview && urlObj.searchParams.get('count')!=='0')await store.recordPublicView(activity.id);
        return sendJson(res,200,{ok:true,activity:publicInfo(activity)});
      }

      const publicRegMatch = pathname.match(/^\/api\/public\/activities\/([^/]+)\/register$/);
      if (method === 'POST' && publicRegMatch) {
        const body = await readJsonBody(req);
        // 红线：公开报名只接受本人当场填写，禁止携带其他活动 ID 复制历史报名人信息
        if (await denyCrossActivity(res, urlObj, publicRegMatch[1], 'SUBMIT_REGISTRATION', 'CROSS_ACTIVITY_REUSE_FORBIDDEN', body)) return;
        const activityId=publicRegMatch[1];
        const reply=await orders.once(req,'register/'+activityId,{...body,activityId},{
          routine:false,
          run:async()=>{
            const result=await store.submitRegistration(activityId,body);
            return {ref:result.registration.id,data:{ok:true,message:'报名成功！凭证仅限本次活动签到核验。',...result}};
          },
          restore:id=>presentTicket(activityId,id)
        });
        await notifyDue(activityId);
        return sendJson(res,201,reply);
      }

      // 公开 H5 单张电子票状态与本场已发提醒查询（绝不返回其他报名者信息或 scopeToken）
      const publicTicketMatch = pathname.match(/^\/api\/public\/activities\/([^/]+)\/ticket\/([^/]+)$/);
      if (method === 'GET' && publicTicketMatch) {
        const activityId = publicTicketMatch[1];
        if (await denyCrossActivity(res, urlObj, activityId, 'READ_PUBLIC_TICKET', 'CROSS_ACTIVITY_ACCESS_DENIED')) return;
        await notifyDue(activityId);
        const result = await store.getPublicTicketStatus(activityId, publicTicketMatch[2]);
        if (result.status === 'ACTIVITY_NOT_FOUND') {
          return sendJson(res, 404, { ok: false, code: 'ACTIVITY_NOT_FOUND', error: '活动不存在。' });
        }
        if (result.status === 'TICKET_NOT_FOUND') {
          return sendJson(res, 404, { ok: false, code: 'TICKET_NOT_FOUND', error: '未在本活动找到该电子票凭证。' });
        }
        return sendJson(res, 200, {
          ok: true,
          activity: result.activity,
          ticket: result.ticket,
          reminders: result.reminders
        });
      }

      // 7. 单活动路由匹配
      const actDetailMatch = pathname.match(/^\/api\/activities\/([^/]+)$/);
      if (actDetailMatch) {
        const id = actDetailMatch[1];
        if (method === 'GET') {
          const activity = await store.getActivity(id);
          if (!activity) {
            return sendJson(res, 404, { ok: false, code: 'ACTIVITY_NOT_FOUND', error: '活动不存在。' });
          }
          return sendJson(res, 200, { ok: true, activity });
        }
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          const activity = await store.updateActivity(id, body);
          if (!activity) {
            return sendJson(res, 404, { ok: false, code: 'ACTIVITY_NOT_FOUND', error: '活动不存在。' });
          }
          return sendJson(res, 200, { ok: true, activity });
        }
      }

      // 导出策划案 Markdown / HTML
      const planExportMatch = pathname.match(/^\/api\/activities\/([^/]+)\/export\/plan$/);
      if (method === 'GET' && planExportMatch) {
        const activity = await store.getActivity(planExportMatch[1]);
        if (!activity) {
          return sendJson(res, 404, { ok: false, code: 'ACTIVITY_NOT_FOUND', error: '活动不存在。' });
        }
        const format = (urlObj.searchParams.get('format') || 'md').toLowerCase();
        if (format === 'html') {
          const html = renderPlanHtml(activity);
          return sendText(res, 200, html, MIME_TYPES['.html'], {
            'Content-Disposition': `inline; filename="${activity.id}-plan.html"`
          });
        }
        const md = renderPlanMarkdown(activity);
        return sendText(res, 200, md, MIME_TYPES['.md'], {
          'Content-Disposition': `attachment; filename="${activity.id}-plan.md"`
        });
      }

      // 分享链接：本地运行时自动换成局域网地址，线上保持网关子路径
      const shareMatch = pathname.match(/^\/api\/activities\/([^/]+)\/share$/);
      if (method === 'GET' && shareMatch) {
        const activity = await store.getActivity(shareMatch[1]);
        if (!activity) {
          return sendJson(res, 404, { ok: false, code: 'ACTIVITY_NOT_FOUND', error: '活动不存在。' });
        }
        const shareBaseUrl = getShareBaseUrl(req);
        return sendJson(res, 200, {
          ok: true,
          activityId: activity.id,
          shareBaseUrl,
          registerUrl: `${shareBaseUrl}/register/${encodeURIComponent(activity.id)}`,
          lanRewritten: shareBaseUrl !== getBaseUrl(req)
        });
      }

      // 海报 SVG 生成
      const posterMatch = pathname.match(/^\/api\/activities\/([^/]+)\/poster\.svg$/);
      if (method === 'GET' && posterMatch) {
        const activity = await store.getActivity(posterMatch[1]);
        if (!activity || (!isOpen(activity)&&!access.authorized(req,urlObj))) {
          return sendText(res, 404, 'Activity Not Found', 'text/plain; charset=utf-8');
        }
        const style = urlObj.searchParams.get('style') || activity.posterStyle || 'magazine';
        const svg = renderPosterSvg(activity, { style, baseUrl: getShareBaseUrl(req) });
        const extra = { 'X-AIGC-Label': 'AI-generated; producer=moyi-event-assistant' };
        if (urlObj.searchParams.get('download') === '1') {
          extra['Content-Disposition'] = attachmentHeader(`${activity.id}-poster-AI生成.svg`);
        }
        return sendText(res, 200, svg, MIME_TYPES['.svg'], extra);
      }

      // 独立二维码 SVG 生成
      const qrMatch = pathname.match(/^\/api\/activities\/([^/]+)\/qrcode\.svg$/);
      if (method === 'GET' && qrMatch) {
        const activity = await store.getActivity(qrMatch[1]);
        if (!activity || (!isOpen(activity)&&!access.authorized(req,urlObj))) {
          return sendText(res, 404, 'Activity Not Found', 'text/plain; charset=utf-8');
        }
        const regUrl = `${getShareBaseUrl(req)}/register/${encodeURIComponent(activity.id)}`;
        const svg = renderQrSvg(regUrl, { sizePx: 200, fg: '#1E1B18', bg: '#FFFFFF' });
        return sendText(res, 200, svg, MIME_TYPES['.svg']);
      }

      // 电子票核销二维码 SVG 生成（严格限定本活动已存在凭证）
      const ticketQrMatch = pathname.match(/^\/api\/activities\/([^/]+)\/ticket-qr\/([^/]+)\.svg$/);
      if (method === 'GET' && ticketQrMatch) {
        const result = await store.getPublicTicketStatus(ticketQrMatch[1], ticketQrMatch[2]);
        if (result.status !== 'OK') {
          return sendText(res, 404, 'Ticket Not Found', 'text/plain; charset=utf-8');
        }
        const ticketUrl = `${getShareBaseUrl(req)}/register/${encodeURIComponent(result.activity.id)}?ticket=${encodeURIComponent(result.ticket.ticketCode)}`;
        const svg = renderQrSvg(ticketUrl, { sizePx: 200, fg: '#1E1B18', bg: '#FFFFFF' });
        return sendText(res, 200, svg, MIME_TYPES['.svg']);
      }

      // 受隔离作用域保护：导入本活动签到名单 CSV（只回填签到状态；跨活动来源一律 403）
      const regImportMatch = pathname.match(/^\/api\/activities\/([^/]+)\/(?:registrations|checkin)\/import$/);
      if (regImportMatch) {
        const activityId = regImportMatch[1];
        if (method !== 'POST') {
          return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', error: '请使用 POST 上传本活动签到 CSV。' });
        }
        const contentType = String(req.headers['content-type'] || '');
        let body = {};
        let csvText = '';
        if (/json/i.test(contentType)) {
          body = await readJsonBody(req);
          csvText = typeof body.csv === 'string' ? body.csv : '';
        } else {
          csvText = await readRawBody(req);
        }
        const activity = await requireScopedActivity(req, res, urlObj, activityId, 'IMPORT_CHECKIN_CSV', body);
        if (!activity) return;
        if (await denyCrossActivity(res, urlObj, activityId, 'IMPORT_CHECKIN_CSV', 'CROSS_ACTIVITY_REUSE_FORBIDDEN', body)) return;
        try {
          const reply=await orders.once(req,'import/'+activityId,{csvText},{
            run:async()=>{
              const result=await store.importCheckInCsv(activity,csvText);
              return {ref:result,data:{ok:true,activityId,...result}};
            },
            restore:result=>({ok:true,activityId,...result})
          });
          return sendJson(res,200,reply);
        } catch (err) {
          if (err.status === 403) {
            await store.appendAudit({
              activityId,
              action: 'IMPORT_CHECKIN_CSV',
              outcome: 'BLOCKED',
              code: err.code,
              detail: err.auditDetail || err.message
            });
            return sendJson(res, 403, { ok: false, code: err.code, error: err.message, redlineEnforced: true });
          }
          throw err;
        }
      }

      // 受隔离作用域保护：读取本活动报名名单与提醒日志
      const regListMatch = pathname.match(/^\/api\/activities\/([^/]+)\/registrations$/);
      if (method === 'GET' && regListMatch) {
        const activityId = regListMatch[1];
        const activity = await requireScopedActivity(req, res, urlObj, activityId, 'READ_REGISTRATIONS');
        if (!activity) return;
        if (await denyCrossActivity(res, urlObj, activityId, 'READ_REGISTRATIONS', 'CROSS_ACTIVITY_ACCESS_DENIED')) return;
        await notifyDue(activityId);
        const bucket = await store.getScopedBucket(activityId);
        return sendJson(res, 200, {
          ok: true,
          activityId,
          scopeVerified: true,
          isolationNotice: `当前仅展示「${activity.title}」（${activityId}）独立存储桶内的授权报名名单。`,
          registrations: bucket.registrations,
          reminders: bucket.reminders
        });
      }

      // 受隔离作用域保护：仅导出本活动核验单（CSV / JSON）
      const regExportMatch = pathname.match(/^\/api\/activities\/([^/]+)\/registrations\/export$/);
      if (method === 'GET' && regExportMatch) {
        const activityId = regExportMatch[1];
        const activity = await requireScopedActivity(req, res, urlObj, activityId, 'EXPORT_REGISTRATIONS');
        if (!activity) return;
        if (await denyCrossActivity(res, urlObj, activityId, 'EXPORT_REGISTRATIONS', 'CROSS_ACTIVITY_EXPORT_DENIED')) return;
        const bucket = await store.getScopedBucket(activityId);
        const format = (urlObj.searchParams.get('format') || 'csv').toLowerCase();

        await store.appendAudit({
          activityId,
          action: 'EXPORT_REGISTRATIONS',
          outcome: 'ALLOWED',
          code: 'SCOPED_EXPORT_ALLOWED',
          detail: `导出本活动「${activity.title}」签到核验名单（${bucket.registrations.length}条，已脱敏，仅限本活动使用）。`
        });

        if (format === 'json') {
          return sendJson(res, 200, {
            ok: true,
            usageRestriction: `仅限「${activity.title}」(${activityId}) 本次活动签到核验使用，严禁用于其他活动或二次营销`,
            activityId,
            exportedAt: new Date().toISOString(),
            registrations: bucket.registrations.map((r) => ({
              ticketCode: r.ticketCode,
              name: r.name,
              contactMasked: r.contactMasked,
              checkedIn: r.checkedIn,
              consentText: r.consentText
            }))
          });
        }

        const headerNotice = `# 用途声明：本名单仅限「${String(activity.title).replace(/[\r\n]/g, ' ')}」(${activityId}) 本次活动签到核验使用，严禁跨活动复用或二次营销`;
        const machineNotice = `# activityId=${activityId}; exportedAt=${new Date().toISOString()}; 回填签到列后可在本活动内导入，其他活动导入将被拒绝`;
        const table = toCsv([
          ['凭证号', '参与者（虚拟标识）', '脱敏联系方式', '单活动授权状态', '签到状态', '签到时间', '备注'],
          ...bucket.registrations.map((r) => [
            r.ticketCode,
            r.name,
            r.contactMasked,
            r.consentCurrentActivityOnly ? '仅限本活动' : '未授权',
            r.checkedIn ? (r.checkInType === 'late' ? '迟到补录' : '已准点签到') : '待签到',
            r.checkedInAt || '',
            String(r.note || '').replace(/[\r\n]/g, ' ')
          ])
        ]);
        return sendText(res, 200, `\uFEFF${headerNotice}\r\n${machineNotice}\r\n${table}\r\n`, MIME_TYPES['.csv'], {
          'Content-Disposition': attachmentHeader(`${activityId}-checkin-sheet.csv`)
        });
      }

      // 受隔离作用域保护：现场签到核验
      const checkInMatch = pathname.match(/^\/api\/activities\/([^/]+)\/checkin$/);
      if (method === 'POST' && checkInMatch) {
        const activityId = checkInMatch[1];
        const body = await readJsonBody(req);
        const activity = await requireScopedActivity(req, res, urlObj, activityId, 'CHECK_IN', body);
        if (!activity) return;
        if (await denyCrossActivity(res, urlObj, activityId, 'CHECK_IN', 'CROSS_ACTIVITY_ACCESS_DENIED', body)) return;

        const reply=await orders.once(req,'checkin/'+activityId,body,{
          run:async()=>{
            const registration=await store.toggleCheckIn(activityId,body);
            return {ref:registration.id,data:{ok:true,registration}};
          },
          restore:async id=>({ok:true,registration:(await presentTicket(activityId,id)).registration})
        });
        return sendJson(res,200,reply);
      }

      // 受隔离作用域保护：一键触发活动前提醒（含二次营销/跨活动硬拦截）
      const reminderMatch = pathname.match(/^\/api\/activities\/([^/]+)\/reminders$/);
      if (method === 'POST' && reminderMatch) {
        const activityId = reminderMatch[1];
        const body = await readJsonBody(req);
        const activity = await requireScopedActivity(req, res, urlObj, activityId, 'SEND_REMINDER', body);
        if (!activity) return;

        // 红线硬拦截：若请求体或查询串试图夹带其他活动 ID 或跨活动 / 全量群发标志
        if (await denyCrossActivity(res, urlObj, activityId, 'SEND_REMINDER', 'CROSS_ACTIVITY_REMINDER_DENIED', body)) return;

        const timing = body.timing === 'before2h' ? 'before2h' : 'before24h';
        const timingLabel = timing === 'before2h' ? '开场前2小时提醒' : '开场前24小时提醒';
        const defaultMsg = activity.publication?.state==='published'?inAppMessage(activity):
          activity.plan?.copywriting?.reminderTemplates?.[timing] ||
          `【${activity.host}】您报名的「${activity.title}」将于 ${activity.dateText} 在${activity.location}举行，欢迎准时到场签到。本通知仅用于本次活动。`;
        const message = String(body.message || defaultMsg).trim();

        // 红线硬拦截：检测二次营销、引流或下期活动推销
        const msgCheck = validateReminderMessage(message, activity);
        if (!msgCheck.ok) {
          await store.appendAudit({
            activityId,
            action: 'SEND_REMINDER',
            outcome: 'BLOCKED',
            code: msgCheck.code,
            detail: msgCheck.message
          });
          return sendJson(res, msgCheck.status, {
            ok: false,
            code: msgCheck.code,
            error: msgCheck.message,
            redlineEnforced: true
          });
        }

        checkPublicText(message);
        const reply=await orders.once(req,'reminder/'+activityId,body,{
          run:async()=>{
            const batch=await store.recordReminderBatch(activityId,{timing,timingLabel,message,
              registrationIds:body.registrationIds||null});
            return {ref:batch.id,data:{ok:true,batch}};
          },
          restore:async id=>({ok:true,batch:(await store.getScopedBucket(activityId)).reminders.find(row=>row.id===id)})
        });
        return sendJson(res,reply.pending?200:201,reply);
      }

      // 受隔离作用域保护：一键生成活动后「一页复盘小结」
      const summaryMatch = pathname.match(/^\/api\/activities\/([^/]+)\/summary$/);
      if (summaryMatch && (method === 'GET' || method === 'POST')) {
        const activityId = summaryMatch[1];
        const body = method === 'POST' ? await readJsonBody(req) : {};
        const activity = await requireScopedActivity(req, res, urlObj, activityId, 'GENERATE_SUMMARY', body);
        if (!activity) return;
        if (await denyCrossActivity(res, urlObj, activityId, 'GENERATE_SUMMARY', 'CROSS_ACTIVITY_ACCESS_DENIED', body)) return;

        let extraNotes = body.organizerNote !== undefined ? body.organizerNote : activity.summaryNote;
        if (method === 'POST' && body.organizerNote !== undefined) {
          checkPublicText(String(body.organizerNote));
          await store.updateActivity(activityId, { summaryNote: String(body.organizerNote) });
        }

        const bucket = await store.getScopedBucket(activityId);
        const summary = generateOnePageSummary(activity, bucket.registrations, bucket.reminders, extraNotes, {
          publicViews: bucket.publicViews
        });

        const format = (urlObj.searchParams.get('format') || 'json').toLowerCase();
        if (format === 'html') {
          const extra = urlObj.searchParams.get('download') === '1'
            ? { 'Content-Disposition': attachmentHeader(`${activityId}-一页复盘小结.html`) }
            : {};
          return sendText(res, 200, summary.html, MIME_TYPES['.html'], extra);
        }
        if (format === 'md') {
          return sendText(res, 200, summary.markdown, MIME_TYPES['.md'], {
            'Content-Disposition': attachmentHeader(`${activityId}-一页复盘小结.md`)
          });
        }
        return sendJson(res, 200, { ok: true, summary });
      }

      // 8. H5 独立报名页路由
      if (method === 'GET' && /^\/register\/[^/]+$/.test(pathname)) {
        return await serveStaticFile(res, path.join(PUBLIC_DIR, 'register.html'));
      }

      // 9. 主页与静态资源
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        return await serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'));
      }

      if (method === 'GET' && pathname === '/favicon.ico') {
        res.writeHead(204);
        return res.end();
      }

      if(method==='GET'&&pathname==='/register.html'){
        const html=await fs.readFile(path.join(PUBLIC_DIR,'register.html'),'utf8');
        return sendText(res,200,html.replace(/(href|src)="\.\.\//g,'$1="./'),MIME_TYPES['.html']);
      }
      if (method === 'GET' && STATIC_ASSETS.has(pathname.slice(1))) {
        return await serveStaticFile(res, path.join(PUBLIC_DIR, pathname.slice(1)));
      }

      return sendJson(res, 404, { ok: false, code: 'NOT_FOUND', error: `未找到路径：${pathname}` });
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error('[saig-24]', err);
      return sendJson(res, status, {
        ok: false,
        code: err.code || 'INTERNAL_ERROR',
        error: status >= 500 ? '服务器内部错误。' : err.message
      });
    }
  });

  server.on('listening',()=>{timer=setInterval(runDue,30000);timer.unref()});
  server.on('close',()=>clearInterval(timer));
  return { server, store, judgeAuditStore };
}

export async function startServer({
  port = Number(process.env.PORT || 8824),
  host = process.env.HOST || '0.0.0.0',
  dataDir = DEFAULT_DATA_DIR,
  judgeAuditPath = null,
  env = process.env
} = {}) {
  const { server, store, judgeAuditStore } = createApp({ dataDir, judgeAuditPath, env, port });
  await store.init();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      resolve();
    });
  });
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  return { server, store, judgeAuditStore, port: actualPort, host };
}

// 仅当直接运行 `node server.mjs` 时监听端口
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(__filename)) {
  const port = Number(process.env.PORT || 8824);
  startServer({ port })
    .then(({ port: p, host }) => {
      console.log(`江岸区墨以文化 · 文化活动策划和报名助手已启动：http://localhost:${p}（监听 ${host}）`);
      const lan = process.env.LAN_IP || pickLanIPv4();
      if (lan) console.log(`同一 Wi-Fi 手机扫码 / 访问：http://${lan}:${p}`);
    })
    .catch((err) => {
      console.error('启动失败:', err);
      process.exit(1);
    });
}
