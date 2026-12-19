import { readApiBody, parseJson } from './lib/api-body.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createStore } from './lib/store.mjs';
import { renderShotSvg } from './lib/shotSvg.mjs';
import { runLiveSynth as runLiveSynth10 } from './lib/live-synth.mjs';
import { judgeBoardAlert } from './lib/ai-judge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'self'",
};

function isPrivateOrLoopbackIpv4(ip) {
  const m = String(ip || '').match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const o = m.slice(1).map(Number);
  if (o.some((n) => n < 0 || n > 255)) return false;
  if (o[0] === 127) return true;
  if (o[0] === 10) return true;
  if (o[0] === 192 && o[1] === 168) return true;
  if (o[0] === 172 && o[1] >= 16 && o[1] <= 31) return true;
  if (o[0] === 169 && o[1] === 254) return true;
  return false;
}

export function isAllowedLocalOrPrivateIp(rawAddr) {
  if (!rawAddr) return true;
  let addr = String(rawAddr).trim().toLowerCase();
  if (addr.startsWith('::ffff:')) addr = addr.slice(7);
  if (addr === '::1' || addr === '127.0.0.1' || addr === 'localhost') return true;
  if (isPrivateOrLoopbackIpv4(addr)) return true;
  if (addr.startsWith('fe80:') || addr.startsWith('fc') || addr.startsWith('fd')) return true;
  return false;
}

export function isAllowedLocalHost(hostHeader) {
  if (!hostHeader) return true;
  const raw = String(hostHeader).trim();
  // Support [::1]:port or hostname:port
  let hostname = raw;
  if (hostname.startsWith('[')) {
    const idx = hostname.indexOf(']');
    if (idx < 0) return false;
    hostname = hostname.slice(1, idx);
  } else {
    hostname = hostname.replace(/:\d+$/, '');
  }
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '0.0.0.0') return true;
  if (/^[a-z0-9-]+\.local$/.test(h)) return true;
  return isPrivateOrLoopbackIpv4(h);
}

function isAllowedOrigin(originHeader) {
  if (!originHeader) return true;
  try {
    const u = new URL(originHeader);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    return isAllowedLocalHost(u.host);
  } catch {
    return false;
  }
}

export function getLanIps() {
  const result = [];
  const ifaces = os.networkInterfaces();
  for (const list of Object.values(ifaces)) {
    if (!Array.isArray(list)) continue;
    for (const info of list) {
      if (info && info.family === 'IPv4' && !info.internal && isPrivateOrLoopbackIpv4(info.address)) {
        result.push(info.address);
      }
    }
  }
  return [...new Set(result)];
}

function buildCorsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin || !isAllowedOrigin(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(body);
}

function sendText(res, statusCode, contentType, text, extraHeaders = {}) {
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(text);
}

function computeCounts(alerts) {
  return {
    total: alerts.length,
    pending: alerts.filter((a) => a.status === 'pending').length,
    confirmed: alerts.filter((a) => a.status === 'confirmed').length,
    false_positive: alerts.filter((a) => a.status === 'false_positive').length,
    resolved: alerts.filter((a) => a.status === 'resolved').length,
  };
}

export function createAppServer({ store = createStore(), publicDir = PUBLIC_DIR } = {}) {
  const resolvedPublicDir = path.resolve(publicDir);
  const sseClients = new Set();

  const broadcastEvent = (eventName, payload) => {
    const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const clientRes of sseClients) {
      try {
        clientRes.write(data);
      } catch {
        sseClients.delete(clientRes);
      }
    }
  };

  const server = http.createServer(async (req, res) => {
    const corsHeaders = buildCorsHeaders(req);
    try {
      // LAN / Localhost network boundary guard
      const remoteAddr = req.socket?.remoteAddress;
      if (!isAllowedLocalOrPrivateIp(remoteAddr) || !isAllowedLocalHost(req.headers.host)) {
        return sendJson(res, 403, { ok: false, error: '仅放行本机及局域网私网段访问（拒绝公网来源）' });
      }
      if (req.headers.origin && !isAllowedOrigin(req.headers.origin)) {
        return sendJson(res, 403, { ok: false, error: '禁止非本地/非局域网来源的跨域请求' });
      }

      if (req.method === 'OPTIONS') {
        res.writeHead(204, {
          ...SECURITY_HEADERS,
          ...corsHeaders,
          'Cache-Control': 'no-store',
        });
        return res.end();
      }

      const reqUrl = new URL(req.url || '/', 'http://localhost');
      const pathname = decodeURIComponent(reqUrl.pathname);
      const method = req.method || 'GET';

      const bytes = method === 'POST' && pathname.startsWith('/api/')
        ? await readApiBody(req, res, pathname === '/api/live-synth' ? 16384 : 65536) : null;

      // Health check + LAN info for offline QR
      if (method === 'GET' && pathname === '/api/health') {
        const state = store.getState();
        const lanIps = req.headers['x-forwarded-proto'] ? [] : getLanIps();
        const localPort = server.address()?.port || Number(process.env.PORT) || 8810;
        const lanUrl = lanIps.length > 0 ? `http://${lanIps[0]}:${localPort}/` : null;
        return sendJson(
          res,
          200,
          {
            ok: true,
            storage: 'sqlite', service: 'SAIG-2026-10-Unified-Alert-Board',
            mode: '100%-local-offline',
            aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
            alertsCount: state.alerts.length,
            lastUpdatedAt: state.lastUpdatedAt,
            complianceNotice: state.meta.complianceNotice,
            lanIps,
            lanUrl,
          },
          corsHeaders
        );
      }

      // Local SSE stream for real-time dual-end sync
      if (method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-store',
          Connection: 'keep-alive',
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, ts: Date.now() })}\n\n`);
        sseClients.add(res);
        req.on('close', () => {
          sseClients.delete(res);
        });
        return;
      }

      // List alerts + metadata
      if (method === 'GET' && pathname === '/api/alerts') {
        const state = store.getState();
        const category = reqUrl.searchParams.get('category') || '';
        const status = reqUrl.searchParams.get('status') || '';
        const pointId = reqUrl.searchParams.get('pointId') || '';
        const search = reqUrl.searchParams.get('search') || '';
        const filtered = store.listAlerts({ category, status, pointId, search });
        return sendJson(
          res,
          200,
          {
            ok: true,
            meta: state.meta,
            categories: state.categories,
            points: state.points,
            alerts: filtered,
            totalCount: state.alerts.length,
            filteredCount: filtered.length,
            counts: computeCounts(state.alerts),
            filteredCounts: computeCounts(filtered),
            lastUpdatedAt: state.lastUpdatedAt,
          },
          corsHeaders
        );
      }

      // Single alert detail
      const singleAlertMatch = pathname.match(/^\/api\/alerts\/([^/]+)$/);
      if (method === 'GET' && singleAlertMatch) {
        const alert = store.getAlertById(singleAlertMatch[1]);
        if (!alert) {
          return sendJson(res, 404, { ok: false, error: '未找到指定提示记录' }, corsHeaders);
        }
        return sendJson(res, 200, { ok: true, alert }, corsHeaders);
      }

      // Ingest alert from #01-#09 local modules
      if (method === 'POST' && pathname === '/api/alerts/ingest') {
        const body = parseJson(bytes);
        // 本机旧版双端演练走显式的回环来源。正式摘要、无来源请求和反代一律按合成协议验证。
        const loopback = ['::1','127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
        const legacy = loopback && !('x-forwarded-proto' in req.headers) && !('forwarded' in req.headers) &&
          !('x-forwarded-for' in req.headers) && /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(req.headers.origin || '') &&
          body?.syntheticOnly === undefined && typeof body?.snapshotDataUrl === 'string' &&
          /^data:image\/(?:png|jpeg|jpg|webp);base64,/i.test(body.snapshotDataUrl);
        const allowed = new Set(['syntheticOnly','sourceOrder','eventType','categoryCode','sourceModule','eventId',
          'externalId','regionLabel','location','pointId','pointName','cameraCode','severity','confidence','confidenceHint','summary','sceneHint']);
        const json = /^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '');
        const valid = json && (body?.syntheticOnly === true || legacy) && Object.entries(body).every(([key,value]) => {
          if (legacy && key === 'snapshotDataUrl') return true;
          return allowed.has(key) && ['string','boolean','number'].includes(typeof value) &&
            !/data:|base64|[a-z]+:\/\/|[A-Za-z0-9+/=]{90,}/i.test(String(value));
        });
        if (!valid) return sendJson(res, 400, {ok:false, error:'仅可提交合成事件摘要，不能附带媒体或身份字段'}, corsHeaders);
        // #01 的旧协议保留本地机位编号。地图只按全名准确匹配，不借用街区坐标。
        const incoming = body?.syntheticOnly === true && body.categoryCode === '#01' &&
          body.sourceOrder === '#01' && ['bagong','lihuangpi','gate'].includes(body.pointId)
          ? { ...body, pointId: '' } : body;
        let replayed = false;
        const alert = store.ingestAlert(incoming, { onReplay: () => { replayed = true; } });
        const state = store.getState();
        if (!replayed) broadcastEvent('alert_updated', { type: 'ingest', alertId: alert.id, status: alert.status });
        return sendJson(
          res,
          replayed ? 200 : 201,
          {
            ok: true,
            alert,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // Command center dispatch to patrol mobile end
      const dispatchMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/dispatch$/);
      if (method === 'POST' && dispatchMatch) {
        const body = parseJson(bytes);
        if (body.expectedRevision != null && body.expectedRevision !== store.getAlertById(dispatchMatch[1])?.auditLog?.length)
          return sendJson(res, 409, { ok: false, error: '记录已更新，请重新核对当前工单' }, corsHeaders);
        const result = store.dispatchAlert(dispatchMatch[1], {
          patrolUnit: body.patrolUnit,
          priority: body.priority,
          operator: body.operator,
          note: body.note,
        });
        const state = store.getState();
        broadcastEvent('alert_updated', {
          type: 'dispatch',
          alertId: result.alert.id,
          status: result.alert.status,
          patrolUnit: result.alert.dispatch?.patrolUnit,
        });
        return sendJson(
          res,
          200,
          {
            ok: true,
            ...result,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // Patrol mobile end report (accept en-route or submit resolved/no-anomaly + photo)
      const patrolMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/patrol-report$/);
      if (method === 'POST' && patrolMatch) {
        const body = parseJson(bytes);
        if (body.expectedRevision != null && body.expectedRevision !== store.getAlertById(patrolMatch[1])?.auditLog?.length)
          return sendJson(res, 409, { ok: false, error: '记录已更新，请重新核对当前工单' }, corsHeaders);
        const result = store.patrolReport(patrolMatch[1], {
          stage: body.stage,
          outcome: body.outcome,
          operator: body.operator,
          patrolUnit: body.patrolUnit,
          note: body.note,
          photoDataUrl: body.photoDataUrl,
          photoLabel: body.photoLabel,
        });
        const state = store.getState();
        broadcastEvent('alert_updated', {
          type: 'patrol_report',
          alertId: result.alert.id,
          status: result.alert.status,
          patrolStatus: result.alert.dispatch?.patrolStatus,
        });
        return sendJson(
          res,
          200,
          {
            ok: true,
            ...result,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // Human review action (kept compatible with all existing tests)
      const actionMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/action$/);
      if (method === 'POST' && actionMatch) {
        const body = parseJson(bytes);
        if (body.expectedRevision != null && body.expectedRevision !== store.getAlertById(actionMatch[1])?.auditLog?.length)
          return sendJson(res, 409, { ok: false, error: '记录已更新，请重新核对当前工单' }, corsHeaders);
        const result = store.applyAction(actionMatch[1], {
          action: body.action,
          operator: body.operator,
          note: body.note,
        });
        const state = store.getState();
        broadcastEvent('alert_updated', {
          type: 'action',
          alertId: result.alert.id,
          status: result.alert.status,
        });
        return sendJson(
          res,
          200,
          {
            ok: true,
            ...result,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // AI risk triage / single-alert decision support
      if (method === 'POST' && pathname === '/api/ai/judge') {
        const body = parseJson(bytes);
        const state = store.getState();
        const mode = body.mode === 'triage' || !body.alertId ? 'triage' : 'single';
        const alert = body.alertId ? store.getAlertById(body.alertId) : null;
        if (body.alertId && !alert) {
          return sendJson(res, 404, { ok: false, error: '未找到指定提示记录' }, corsHeaders);
        }
        const verdict = await judgeBoardAlert({ alert, mode, state });
        return sendJson(res, 200, verdict, corsHeaders);
      }

      // Human override of AI recommendation (append-only audit)
      const overrideMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/override$/);
      if (method === 'POST' && overrideMatch) {
        const body = parseJson(bytes);
        const result = store.overrideAlert(overrideMatch[1], {
          decision: body.decision,
          operator: body.operator,
          note: body.note,
        });
        const state = store.getState();
        broadcastEvent('alert_updated', {
          type: 'ai_override',
          alertId: result.alert.id,
          status: result.alert.status,
        });
        return sendJson(
          res,
          200,
          {
            ok: true,
            ...result,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // Live synthetic multi-dimensional alert stream + dynamic risk recomputation
      if (method === 'POST' && pathname === '/api/live-synth') {
        const body = parseJson(bytes);
        const result = runLiveSynth10(body, store);
        const state = store.getState();
        broadcastEvent('alert_updated', {
          type: 'live_synth',
          alertId: result.alert.id,
          status: result.alert.status,
          districtRiskIndex: result.riskAnalytics.districtRiskIndex,
        });
        return sendJson(
          res,
          201,
          {
            ...result,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // Simulate new incoming alert
      if (method === 'POST' && pathname === '/api/alerts/simulate') {
        const body = parseJson(bytes);
        const alert = store.simulateAlert({
          categoryCode: body.categoryCode || '',
          pointId: body.pointId || '',
        });
        const state = store.getState();
        broadcastEvent('alert_updated', {
          type: 'simulate',
          alertId: alert.id,
          status: alert.status,
        });
        return sendJson(
          res,
          201,
          {
            ok: true,
            alert,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // Auto-generated shift report
      if (method === 'GET' && pathname === '/api/report') {
        const report = store.buildReport({day:reqUrl.searchParams.get('day') || ''});
        if (reqUrl.searchParams.get('format') === 'md') {
          return sendText(res, 200, 'text/markdown; charset=utf-8', report.markdown, {
            'Content-Disposition': 'attachment; filename="duty-report.md"',
          });
        }
        return sendJson(res, 200, { ok: true, report }, corsHeaders);
      }

      // Reset sample state
      if (method === 'POST' && pathname === '/api/reset') {
        const state = store.resetState();
        broadcastEvent('alert_updated', { type: 'reset' });
        return sendJson(
          res,
          200,
          {
            ok: true,
            message: '已重置为初始 18 条江岸老街区模拟提示数据',
            totalCount: state.alerts.length,
            counts: computeCounts(state.alerts),
          },
          corsHeaders
        );
      }

      // Locally generated watermarked SVG snapshot
      const shotMatch = pathname.match(/^\/api\/shot\/([^/]+)\.svg$/);
      if (method === 'GET' && shotMatch) {
        const alert = store.getAlertById(shotMatch[1]);
        if (!alert) {
          return sendJson(res, 404, { ok: false, error: '未找到对应模拟抓拍图' });
        }
        const state = store.getState();
        const point = state.points.find((p) => p.id === alert.pointId);
        const svg = renderShotSvg(alert, point);
        return sendText(res, 200, 'image/svg+xml; charset=utf-8', svg);
      }

      // Reject unknown API routes
      if (pathname.startsWith('/api/')) {
        return sendJson(res, 404, { ok: false, error: `未知接口: ${method} ${pathname}` });
      }

      // Serve local static files from public/
      if (method === 'GET' || method === 'HEAD') {
        const isPatrolQuery =
          pathname === '/' &&
          (reqUrl.search === '?patrol.html' ||
            reqUrl.searchParams.get('portal') === 'patrol' ||
            reqUrl.searchParams.get('role') === 'patrol');
        const relPath = isPatrolQuery
          ? 'patrol.html'
          : pathname === '/'
            ? 'index.html'
            : pathname.replace(/^\/+/, '');
        const filePath = path.resolve(resolvedPublicDir, relPath);
        if (!filePath.startsWith(resolvedPublicDir + path.sep) && filePath !== resolvedPublicDir) {
          return sendJson(res, 403, { ok: false, error: '禁止访问该路径' });
        }
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath).toLowerCase();
          const mime = MIME_TYPES[ext] || 'application/octet-stream';
          const content = fs.readFileSync(filePath);
          res.writeHead(200, {
            ...SECURITY_HEADERS,
            'Content-Type': mime,
            'Cache-Control': 'no-cache',
          });
          if (method === 'HEAD') {
            return res.end();
          }
          return res.end(content);
        }
        return sendJson(res, 404, { ok: false, error: '静态文件不存在' });
      }

      return sendJson(res, 405, { ok: false, error: '不支持的请求方法' });
    } catch (err) {
      const code = err?.statusCode || err?.status || 500;
      return sendJson(
        res,
        code,
        {
          ok: false,
          error: err?.message || '服务内部异常',
        },
        corsHeaders
      );
    }
  });

  server.on('close', () => {
    for (const clientRes of sseClients) {
      try {
        clientRes.end();
      } catch {}
    }
    sseClients.clear();
  });

  return server;
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
  }
})();

if (isMain) {
  const port = Number(process.env.PORT || 8810);
  const host = process.env.HOST || '0.0.0.0';
  const server = createAppServer();
  server.listen(port, host, () => {
    const displayHost = host === '0.0.0.0' ? '127.0.0.1' : host;
    const lanIps = getLanIps();
    console.log(`[SAIG #10 统一预警看板] 在线模拟服务已启动: http://${displayHost}:${port}`);
    if (lanIps.length > 0 && host === '0.0.0.0') {
      console.log(`[局域网巡逻端入口] http://${lanIps[0]}:${port}/patrol.html （双端联演: http://${lanIps[0]}:${port}/split.html）`);
    }
    console.log('[合规提示] 仅作人工复核提示 · 不做人脸识别与身份比对 · 公开模拟版 · 仅使用合成样例');
  });
}
