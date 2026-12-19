import { readApiBody, parseJson } from './lib/synthetic-input.mjs';
import { judgeSynthetic } from './lib/synthetic-judge.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { VisionEngine } from './lib/vision-engine.mjs';
import { buildTrajectory, computePredictedRoute } from './lib/trajectory.mjs';
import { LocalStore, assertNoRedLineViolation } from './lib/store.mjs';
import { runLiveSynth as runLiveSynth07 } from './lib/live-synth.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml; charset=utf-8'
};

export const COMPLIANCE_META = {
  offlineOnly: true,
  appearanceOnlyNoBiometrics: true,
  noIdentityOutput: true,
  headMaskRatio: 0.22,
  advisoryNotice: '辅助线索提示 · 待人工复核（系统不自动定性、不自动处置）',
  displayNotice: '平安街区 · 公开模拟版 · 仅使用合成样例',
  syntheticDataNotice: '全部内置抓拍图均为本地脚本生成的 AI 合成模拟抓拍图，不含真实监控画面'
};

function loadManifest(rootDir) {
  const manifestPath = path.join(rootDir, 'samples', 'manifest.json');
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function sendJson(res, statusCode, payload) {
  assertNoRedLineViolation(payload);
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Offline-Only': 'true',
    'X-Privacy-Policy': 'NO-BIOMETRIC-APPEARANCE-ONLY'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 16 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const cl = Number(req.headers['content-length']);
    if (Number.isFinite(cl) && cl > maxBytes) {
      reject(Object.assign(new Error(maxBytes <= 16384 ? '请求体超过 16KB 上限' : '请求体过大'), { status: 413 }));
      req.resume();
      return;
    }
    const chunks = [];
    let total = 0;
    let rejected = false;
    req.on('data', (chunk) => {
      if (rejected) return;
      total += chunk.length;
      if (total > maxBytes) {
        rejected = true;
        reject(Object.assign(new Error(maxBytes <= 16384 ? '请求体超过 16KB 上限' : '请求体过大'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (rejected) return;
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(Object.assign(new Error('无效的 JSON 请求体'), { status: 400 }));
      }
    });
    req.on('error', (err) => { if (!rejected) reject(err); });
  });
}

function serveSafeFile(res, baseDir, relPath) {
  const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const abs = path.resolve(baseDir, normalized);
  if (!abs.startsWith(path.resolve(baseDir))) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(abs).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.png' || ext === '.jpg' ? 'public, max-age=3600' : 'no-cache'
  });
  fs.createReadStream(abs).pipe(res);
}

function getLanInfo(server, req) {
  const ifs = os.networkInterfaces();
  const lanIps = [];
  for (const list of Object.values(ifs)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal && !info.address.startsWith('169.254.')) {
        lanIps.push(info.address);
      }
    }
  }
  lanIps.sort((a, b) => {
    const score = (ip) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : ip.startsWith('172.') ? 2 : 3);
    return score(a) - score(b);
  });
  const addr = server.address();
  const port = (addr && typeof addr === 'object' ? addr.port : null) || Number(process.env.PORT || 8807);
  const reqHost = (req?.headers?.host || '').split(':')[0];
  const preferredIp = (reqHost && reqHost !== '127.0.0.1' && reqHost !== 'localhost' && reqHost !== '0.0.0.0')
    ? reqHost
    : (lanIps[0] || '127.0.0.1');
  return {
    lanIp: preferredIp,
    lanIps,
    port,
    lanUrl: `http://${preferredIp}:${port}`
  };
}

function buildAssistCardData(session, { capturesById, cameras, presetsById }) {
  const confirmedHits = (session.hits || []).filter((h) => h.reviewStatus === 'confirmed');
  const confirmedTrajectory = buildTrajectory({
    hits: confirmedHits,
    capturesById,
    cameras,
    reviews: session.reviews || {}
  });
  const nodes = confirmedTrajectory.nodes;
  if (confirmedTrajectory.confirmedCameras < 2 || confirmedTrajectory.timeConflicts) return null;

  const lastNode = nodes[nodes.length - 1];
  const preset = session.presetId ? presetsById.get(session.presetId) : null;
  const appearanceTags = preset?.appearanceTags?.length
    ? preset.appearanceTags
    : (lastNode.dimensions || []).filter(Boolean);

  return {
    cardId: session.assistCard?.cardId || `AST-${Date.now().toString(36).toUpperCase()}`,
    sessionId: session.id,
    generatedAt: session.assistCard?.generatedAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    anonymousLabel: session.anonymousLabel,
    category: session.category,
    headMasked: Boolean(session.headMasked),
    headMaskRatio: session.headMaskRatio ?? 0.22,
    appearanceOnlyNotice: session.headMasked
      ? '已强制遮蔽顶部22%头部区域 · 仅展示衣着与随身包外观（零人脸/无身份信息）'
      : '纯物品/车辆外观特征 · 仅作街面协查提示（无身份信息）',
    advisoryNotice: COMPLIANCE_META.advisoryNotice,
    queryPreview: session.queryPreview,
    appearanceTags,
    confirmedCount: confirmedTrajectory.confirmedCameras,
    confirmedChain: confirmedTrajectory.summaryChain,
    confirmedNodes: nodes.map((n) => ({
      seq: n.seq,
      circleLabel: n.circleLabel,
      captureId: n.captureId,
      cameraId: n.cameraId,
      cameraName: n.cameraName,
      area: n.area,
      mapX: n.mapX,
      mapY: n.mapY,
      timestamp: n.timestamp,
      shortTime: n.shortTime,
      score: n.score,
      bbox: n.bbox,
      headMasked: Boolean(n.headMasked),
      headMaskRatio: n.headMaskRatio ?? 0.22,
      imageFile: `/${String(n.imageFile || '').replace(/^\/+/, '')}`
    })),
    lastAppearance: {
      captureId: lastNode.captureId,
      cameraId: lastNode.cameraId,
      cameraName: lastNode.cameraName,
      area: lastNode.area,
      timestamp: lastNode.timestamp,
      shortTime: lastNode.shortTime,
      score: lastNode.score,
      bbox: lastNode.bbox,
      headMasked: Boolean(lastNode.headMasked),
      headMaskRatio: lastNode.headMaskRatio ?? 0.22,
      imageFile: `/${String(lastNode.imageFile || '').replace(/^\/+/, '')}`
    },
    predictedRoute: session.sourceKind==='upload' ? null : confirmedTrajectory.predictedRoute,
    status: session.assistCard?.status || 'active',
    resolutionLabel: session.assistCard?.resolutionLabel || '',
    resolutionNote: session.assistCard?.resolutionNote || '',
    unitLabel: session.assistCard?.unitLabel || '',
    resolvedAt: session.assistCard?.resolvedAt || null,
    dispositions: Array.isArray(session.assistCard?.dispositions) ? session.assistCard.dispositions : []
  };
}

export function createAppServer(options = {}) {
  const rootDir = options.rootDir || ROOT_DIR;
  const manifest = loadManifest(rootDir);
  const capturesById = new Map(manifest.captures.map((c) => [c.id, c]));
  const presetsById = new Map(manifest.queryPresets.map((p) => [p.id, p]));
  const store = new LocalStore(rootDir, options.dataDir || null);
  const vision = new VisionEngine(rootDir,null,store.dataDir);

  // Warm local index on startup
  const indexInfo = vision.ensureIndex(manifest.captures);

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(urlObj.pathname);
      const method = req.method || 'GET';

      if (req.method === 'POST' && ['/api/ai/judge', '/api/upload', '/api/test'].includes(pathname)) {
        try {
          const raw = await readApiBody(req, res);
          if (pathname !== '/api/ai/judge') return sendJson(res, 404, { ok: false, error: '接口不存在' });
          if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
            throw Object.assign(new Error('仅接受 JSON'), { status: 415 });
          }
          const payload = parseJson(raw);
          const verdict = await judgeSynthetic(payload);
          return sendJson(res, 200, verdict);
        } catch (err) {
          return sendJson(res, err.status || 500, { ok: false, error: err.message });
        }
      }

      // --- API Routes ---
      if (method === 'GET' && pathname === '/api/health') {
        const vh = vision.checkSwiftHealth();
        const lan = getLanInfo(server, req);
        return sendJson(res, 200, {
          storage:'sqlite', aiSocket: Boolean(process.env.SAIG_AI_SOCKET), syntheticOnly: true, ok: true,
          service: 'saig-07-cross-camera-appearance-trajectory',
          timestamp: new Date().toISOString(),
          visionEngine: vh.engine,
          swiftAvailable: vh.swiftAvailable,
          headMaskRatio: vh.headMaskRatio,
          indexedCaptures: manifest.captures.length,
          cameraCount: manifest.cameras.length,
          indexElapsedMs: indexInfo.elapsedMs,
          lanIp: lan.lanIp,
          lanIps: lan.lanIps,
          lanUrl: lan.lanUrl,
          board10OutboxCount: store.listBoard10Outbox().length,
          compliance: COMPLIANCE_META
        });
      }

      if (method === 'GET' && pathname === '/api/bootstrap') {
        const vh = vision.checkSwiftHealth();
        const lan = getLanInfo(server, req);
        return sendJson(res, 200, {
          ok: true,
          compliance: COMPLIANCE_META,
          engine: vh,
          lanIp: lan.lanIp,
          lanUrl: lan.lanUrl,
          board10OutboxCount: store.listBoard10Outbox().length,
          cameras: manifest.cameras,
          queryPresets: manifest.queryPresets,
          captures: manifest.captures,
          recentSessions: store.listSessions().slice(0, 15).map((s) => ({
            id: s.id,
            createdAt: s.createdAt,
            anonymousLabel: s.anonymousLabel,
            category: s.category,
            queryPreview: s.queryPreview,
            hitCount: s.hits.length,
            activeNodeCount: s.trajectory.nodeCount,
            confirmedCount: s.trajectory?.confirmedCount ?? s.hits.filter((h) => h.reviewStatus === 'confirmed').length,
            hasAssistCard: Boolean(s.assistCard),
            assistStatus: s.assistCard?.status || null,
            elapsedMs: s.elapsedMs,
            engine: s.engine
          }))
        });
      }

      if (method === 'GET' && pathname === '/api/sessions') {
        return sendJson(res, 200, { ok: true, sessions: store.listSessions(), compliance: COMPLIANCE_META });
      }

      // Street Assist Card lookup (specific session or latest ready session)
      if (method === 'GET' && pathname === '/api/assist/latest') {
        const sessions = store.listSessions();
        const target = sessions.find((s) => s.assistCard)
          || sessions.find((s) => (s.hits || []).filter((h) => h.reviewStatus === 'confirmed').length >= 2)
          || sessions[0]
          || null;

        // 查询不能创建检索、确认候选或替人员签发协查卡。
        if (!target) {
          return sendJson(res, 200, { ok: true, ready: false, assistCard: null, cameras: manifest.cameras, compliance: COMPLIANCE_META });
        }
        const confirmedCount = new Set((target.hits || []).filter(h=>h.reviewStatus==='confirmed').map(h=>h.cameraId)).size;
        const card = confirmedCount >= 2 ? target.assistCard || null : null;
        return sendJson(res, 200, {
          ok: true,
          ready: Boolean(card),
          confirmedCount,
          minRequired: 2,
          assistCard: card,
          sessionSummary: {
            id: target.id,
            anonymousLabel: target.anonymousLabel,
            category: target.category,
            headMasked: target.headMasked,
            auditLog: target.auditLog || []
          },
          cameras: manifest.cameras,
          compliance: COMPLIANCE_META
        });
      }

      const assistGetMatch = /^\/api\/sessions\/([^/]+)\/assist$/.exec(pathname);
      if (method === 'GET' && assistGetMatch) {
        const session = store.getSession(assistGetMatch[1]);
        if (!session) return sendJson(res, 404, { ok: false, error: '未找到该检索会话' });
        const confirmedCount = new Set((session.hits || []).filter(h=>h.reviewStatus==='confirmed').map(h=>h.cameraId)).size;
        const card = confirmedCount >= 2 ? session.assistCard || null : null;
        return sendJson(res, 200, {
          ok: true,
          ready: Boolean(card),
          confirmedCount,
          minRequired: 2,
          assistCard: card,
          sessionSummary: {
            id: session.id,
            anonymousLabel: session.anonymousLabel,
            category: session.category,
            headMasked: session.headMasked,
            auditLog: session.auditLog || []
          },
          cameras: manifest.cameras,
          compliance: COMPLIANCE_META
        });
      }

      const singleSessionMatch = /^\/api\/sessions\/([^/]+)$/.exec(pathname);
      if (method === 'GET' && singleSessionMatch) {
        const id = singleSessionMatch[1];
        const session = store.getSession(id);
        if (!session) return sendJson(res, 404, { ok: false, error: '未找到该检索记录' });
        return sendJson(res, 200, { ok: true, session, compliance: COMPLIANCE_META });
      }

      if (method === 'GET' && pathname === '/api/board10/outbox') {
        return sendJson(res, 200, { ok: true, clues: store.listBoard10Outbox(), compliance: COMPLIANCE_META });
      }

      if (method === 'POST' && pathname === '/api/reindex') {
        const refreshed = vision.ensureIndex(manifest.captures, true);
        return sendJson(res, 200, {
          ok: true,
          engine: refreshed.engine,
          count: refreshed.items.length,
          elapsedMs: refreshed.elapsedMs
        });
      }

      if (method === 'POST' && pathname === '/api/live-synth') {
        try {
          const body = await readJsonBody(req, 16384);
          const result = runLiveSynth07(body);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, err?.status || 400, { ok: false, error: err?.message || '压测参数无效' });
        }
      }

      if (method === 'POST' && pathname === '/api/search') {
        const body = await readJsonBody(req);
        const threshold = Number.isFinite(Number(body.threshold)) ? Math.max(40, Math.min(95, Number(body.threshold))) : 74;
        let category = ['person', 'object', 'auto'].includes(body.category) ? body.category : 'auto';
        let queryImageAbs = null, searchObjects;
        let queryPreview = null;
        let crop = null;
        let anonymousLabel = '';
        let sourceKind = 'upload';
        let presetMeta = null;

        if (body.presetId) {
          const preset = presetsById.get(body.presetId);
          if (!preset) return sendJson(res, 400, { ok: false, error: '无效的内置目标示例 ID' });
          presetMeta = preset;
          category = preset.category;
          queryImageAbs = path.join(rootDir, preset.imageFile);
          queryPreview = `/${preset.imageFile}`;
          anonymousLabel = preset.anonymousTitle;
          sourceKind = 'preset';
        } else if (body.captureId) {
          const cap = capturesById.get(body.captureId);
          if (!cap) return sendJson(res, 400, { ok: false, error: '无效的抓拍图 ID' });
          queryImageAbs = path.join(rootDir, cap.imageFile);
          queryPreview = `/${cap.imageFile}`;
          if (body.crop && typeof body.crop === 'object') {
            crop = {
              x: Math.max(0, Math.min(0.95, Number(body.crop.x) || 0)),
              y: Math.max(0, Math.min(0.95, Number(body.crop.y) || 0)),
              w: Math.max(0.03, Math.min(1, Number(body.crop.w) || 0.2)),
              h: Math.max(0.03, Math.min(1, Number(body.crop.h) || 0.2))
            };
          }
          anonymousLabel = String(body.anonymousLabel || '').trim() || `外观目标（框选自 ${cap.id} · ${cap.cameraName}）`;
          sourceKind = 'capture-crop';
        } else {
          return sendJson(res, 400, { ok: false, error: '请提供 presetId、captureId 或本地上传图片 imageDataUrl' });
        }

        const result = vision.search({
          searchObjects,
          queryImagePath: queryImageAbs,
          crop,
          category,
          threshold,
          captures: manifest.captures
        });

        const enrichedHits = result.hits.map((h) => {
          const cap = capturesById.get(h.imageId);
          return {
            ...h,
            cameraId: cap?.cameraId || '',
            cameraName: cap?.cameraName || '',
            timestamp: cap?.timestamp || '',
            epochSec: cap?.epochSec || 0,
            description: cap?.description || '',
            imageFile: cap ? `/${cap.imageFile}` : '',
            isSynthetic: cap?.isSynthetic ?? true,
            reviewStatus: 'pending',
            reviewNote: ''
          };
        });

        const enrichedNearMiss = result.nearMissHits.map((h) => {
          const cap = capturesById.get(h.imageId);
          return {
            ...h,
            cameraId: cap?.cameraId || '',
            cameraName: cap?.cameraName || '',
            timestamp: cap?.timestamp || '',
            imageFile: cap ? `/${cap.imageFile}` : ''
          };
        });

        const reviews = {};
        const trajectory = buildTrajectory({
          hits: enrichedHits,
          capturesById,
          cameras: manifest.cameras,
          reviews
        });

        // Compute optional self-evaluation recall metrics for built-in presets
        let benchmark = null;
        if (presetMeta) {
          const expectedSet = new Set(presetMeta.expectedCaptureIds);
          const matchedSet = new Set(enrichedHits.map((h) => h.imageId));
          const tp = [...expectedSet].filter((id) => matchedSet.has(id)).length;
          const fp = [...matchedSet].filter((id) => !expectedSet.has(id)).length;
          benchmark = {
            expectedCount: expectedSet.size,
            truePositives: tp,
            falsePositives: fp,
            recallPct: Math.round((tp / Math.max(1, expectedSet.size)) * 1000) / 10,
            precisionPct: matchedSet.size ? Math.round((tp / matchedSet.size) * 1000) / 10 : 0
          };
        }

        const session = {
          id: `SES-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          createdAt: new Date().toISOString(),
          sourceKind,
          presetId: body.presetId || null,
          anonymousLabel,
          category,
          threshold,
          crop,
          queryPreview,
          engine: result.engine,
          elapsedMs: result.elapsedMs,
          headMasked: result.queryFeature.headMasked,
          headMaskRatio: result.headMaskRatio,
          advisoryNotice: COMPLIANCE_META.advisoryNotice,
          hits: enrichedHits,
          nearMissHits: enrichedNearMiss,
          scoreBands: result.scoreBands,
          reviews,
          auditLog: [
            {
              at: new Date().toISOString(),
              action: 'SEARCH_CREATED',
              detail: `离线纯外观检索完成：引擎 ${result.engine}，耗时 ${result.elapsedMs}ms，命中 ${enrichedHits.length} 张候选抓拍图（待人工复核）`
            }
          ],
          trajectory,
          benchmark,
          assistCard: null,
          board10Pushes: []
        };

        store.saveSession(session);
        return sendJson(res, 200, { ok: true, session, compliance: COMPLIANCE_META });
      }

      // Officer manual review endpoint: confirm or reject any candidate hit -> recompute trajectory live
      const reviewMatch = /^\/api\/sessions\/([^/]+)\/review$/.exec(pathname);
      if (method === 'POST' && reviewMatch) {
        const sessionId = reviewMatch[1];
        const body = await readJsonBody(req);
        const session = store.getSession(sessionId);
        if (!session) return sendJson(res, 404, { ok: false, error: '未找到检索会话' });

        const captureId = String(body.captureId || '');
        const status = body.status;
        const note = String(body.note || '').slice(0, 120);
        if (!['pending', 'confirmed', 'rejected'].includes(status)) {
          return sendJson(res, 400, { ok: false, error: '复核状态仅支持 pending / confirmed / rejected' });
        }
        const hit = session.hits.find((h) => h.imageId === captureId);
        if (!hit) return sendJson(res, 404, { ok: false, error: '该会话中无此抓拍图' });

        if (hit.reviewStatus === status && (hit.reviewNote || '') === note) {
          return sendJson(res, 200, { ok: true, session, compliance: COMPLIANCE_META });
        }
        if (session.assistCard?.resolvedAt) {
          return sendJson(res, 409, { ok: false, error: '街面已回传，原轨迹已归档。请另行检索。' });
        }
        session.reviews[captureId] = { status, note, reviewedAt: new Date().toISOString() };
        hit.reviewStatus = status;
        hit.reviewNote = note;

        const statusLabel = status === 'confirmed' ? '确认关联' : status === 'rejected' ? '排除误检' : '重置待复核';
        session.auditLog.unshift({
          at: new Date().toISOString(),
          action: `REVIEW_${status.toUpperCase()}`,
          captureId,
          detail: `值班人员复核 ${captureId}：${statusLabel}${note ? `（备注：${note}）` : ''}`
        });

        session.trajectory = buildTrajectory({
          hits: session.hits,
          capturesById,
          cameras: manifest.cameras,
          reviews: session.reviews
        });

        if (session.assistCard) {
          session.assistCard = buildAssistCardData(session, { capturesById, cameras: manifest.cameras, presetsById });
        }

        store.saveSession(session);
        return sendJson(res, 200, { ok: true, session, compliance: COMPLIANCE_META });
      }

      // Generate Mobile Street Assist Card (requires >=2 confirmed trajectory points)
      const assistCreateMatch = /^\/api\/sessions\/([^/]+)\/assist-card$/.exec(pathname);
      if (method === 'POST' && assistCreateMatch) {
        const session = store.getSession(assistCreateMatch[1]);
        if (!session) return sendJson(res, 404, { ok: false, error: '未找到检索会话' });

        const confirmedCount = new Set((session.hits || []).filter(h=>h.reviewStatus==='confirmed').map(h=>h.cameraId)).size;
        if (confirmedCount < 2) {
          return sendJson(res, 400, {
            ok: false,
            error: `需先在中栏轨迹图确认 ≥2 个点位后方可生成街面协查卡（当前已确认 ${confirmedCount} 个）`
          });
        }

        const assistCard = session.assistCard || buildAssistCardData(session, { capturesById, cameras: manifest.cameras, presetsById });
        if (!assistCard) return sendJson(res, 409, {ok:false,error:'请先核对不同点位的抓拍时间，排除同时出现的冲突记录。'});
        if (!session.assistCard) {
          session.assistCard = assistCard;
          const last = assistCard.lastAppearance;
          session.auditLog.unshift({
            at: new Date().toISOString(),
            action: 'ASSIST_CARD_GENERATED',
            detail: `生成街面协查卡（手机端）${assistCard.cardId}：已确认 ${assistCard.confirmedCount} 个点位，最后出现 ${last.cameraId} ${last.cameraName} (${last.shortTime})${session.headMasked ? "，头部22%强制遮蔽" : "，仅核对物品外观"}`
          });
          store.saveSession(session);
        }

        const lan = getLanInfo(server, req);
        const assistPath = `/assist.html?session=${encodeURIComponent(session.id)}`;
        return sendJson(res, 200, {
          ok: true,
          assistCard,
          assistPath,
          lanAssistUrl: `${lan.lanUrl}${assistPath}`,
          session,
          compliance: COMPLIANCE_META
        });
      }

      // Street officer mobile disposition callback (已拦截协助 / 寻回物品)
      const assistActionMatch = /^\/api\/sessions\/([^/]+)\/assist-action$/.exec(pathname);
      if (method === 'POST' && assistActionMatch) {
        const body = await readJsonBody(req);
        const session = store.getSession(assistActionMatch[1]);
        if (!session) return sendJson(res, 404, { ok: false, error: '未找到检索会话' });

        const action = String(body.action || '');
        const note = String(body.note || '').trim().slice(0, 140);
        const unit = String(body.unit || '街面巡防组-01').trim().slice(0, 40);
        if (!['intercepted_assist', 'item_recovered'].includes(action)) {
          return sendJson(res, 400, { ok: false, error: '仅支持 intercepted_assist（已拦截协助）或 item_recovered（寻回物品）' });
        }

        if (session.assistCard?.resolvedAt) {
          const previous = session.assistCard.dispositions?.[0];
          if (previous?.action === action && previous.unit === unit && previous.note === note) {
            return sendJson(res, 200, { ok: true, assistCard: session.assistCard, session, compliance: COMPLIANCE_META });
          }
          return sendJson(res, 409, { ok: false, error: '本次协查已有现场回传，请刷新核对。' });
        }
        if ((body.cardId && body.cardId !== session.assistCard?.cardId) ||
            (body.updatedAt && body.updatedAt !== session.assistCard?.updatedAt)) {
          return sendJson(res,409,{ok:false,error:'协查点位已变，请重新打开最新协查卡。'});
        }
        if (!session.assistCard) {
          const built = buildAssistCardData(session, { capturesById, cameras: manifest.cameras, presetsById });
          if (!built) {
            return sendJson(res, 400, { ok: false, error: '需先确认 ≥2 个点位并生成协查卡后方可回传处置' });
          }
          session.assistCard = built;
        }

        const label = action === 'intercepted_assist' ? '已拦截协助' : '寻回物品';
        const nowIso = new Date().toISOString();
        const disposition = {
          at: nowIso,
          action,
          label,
          unit,
          note
        };
        session.assistCard.status = action;
        session.assistCard.resolutionLabel = label;
        session.assistCard.resolutionNote = note;
        session.assistCard.unitLabel = unit;
        session.assistCard.resolvedAt = nowIso;
        session.assistCard.updatedAt = nowIso;
        session.assistCard.dispositions = [disposition, ...(session.assistCard.dispositions || [])].slice(0, 20);

        session.auditLog.unshift({
          at: nowIso,
          action: action === 'intercepted_assist' ? 'STREET_INTERCEPTED_ASSIST' : 'STREET_ITEM_RECOVERED',
          source: 'mobile-assist',
          detail: `街面民警手机端回传：【${label}】（${unit}）${note ? ` 备注：${note}` : ''}`
        });

        store.saveSession(session);
        return sendJson(res, 200, {
          ok: true,
          assistCard: session.assistCard,
          session,
          compliance: COMPLIANCE_META
        });
      }

      // Push anonymous clue packet to #10 Unified Board (offline-first local outbox + localhost attempt)
      const pushBoardMatch = /^\/api\/sessions\/([^/]+)\/push-board10$/.exec(pathname);
      if (method === 'POST' && pushBoardMatch) {
        const body = await readJsonBody(req);
        const session = store.getSession(pushBoardMatch[1]);
        if (!session) return sendJson(res, 404, { ok: false, error: '未找到检索会话' });

        if (!['preset','capture-crop'].includes(session.sourceKind)) return sendJson(res,403,{ok:false,error:'仅内置合成线索可上报'});
        const nodes = (session.trajectory?.nodes || []).filter(n=>n.reviewStatus !== 'rejected');
        const confirmedNodes = nodes.filter((n) => n.reviewStatus === 'confirmed');
        const activeList = confirmedNodes.length ? confirmedNodes : nodes;
        if (!activeList.length) {
          return sendJson(res, 400, { ok: false, error: '当前检索会话暂无有效轨迹线索可推送' });
        }

        const lastNode = activeList[activeList.length - 1];
        const predictedRoute = computePredictedRoute(confirmedNodes, [], manifest.cameras);

        const nowIso = new Date().toISOString();
        const cluePacket = {
          clueId: 'CLUE-07-'+crypto.createHash('sha256').update(JSON.stringify([session.id,activeList.map(n=>[n.captureId,n.reviewStatus])])).digest('hex').slice(0,24),
          sourceOrder: '07-图片轨迹溯源',
          categoryCode: '#07',
          categoryName: '跨镜头纯外观轨迹线索',
          sessionId: session.id,
          anonymousLabel: session.anonymousLabel,
          category: session.category,
          headMasked: Boolean(session.headMasked),
          headMaskRatio: session.headMaskRatio ?? 0.22,
          confirmedCount: confirmedNodes.length,
          activeNodeCount: nodes.length,
          lastPointId: lastNode.cameraId,
          lastPointName: lastNode.cameraName,
          lastTimestamp: lastNode.timestamp,
          trajectoryChain: activeList.map((n) => `${n.circleLabel} ${n.shortTime} ${n.cameraId}`).join(' → '),
          predictedHeadline: predictedRoute?.headline || '',
          assistPath: `/assist.html?session=${encodeURIComponent(session.id)}`,
          note: String(body.note || '').trim().slice(0, 140),
          advisoryNotice: COMPLIANCE_META.advisoryNotice,
          pushedAt: nowIso
        };

        const receipt = (session.board10Pushes || []).find(p=>p.clueId === cluePacket.clueId && p.deliveredToBoard10);
        if (receipt) {
          return sendJson(res, 200, { ok:true, cluePacket:receipt, deliveredToBoard10:true, deliveryMode:receipt.deliveryMode,
            outboxCount:store.listBoard10Outbox().length, session, compliance:COMPLIANCE_META });
        }
        store.appendBoard10Clue(cluePacket);

        // Local-only check/push to #10 if running locally on 127.0.0.1
        const rawTarget = String(process.env.BOARD_10_URL || 'http://127.0.0.1:8810').trim();
        const isLocalTarget = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(rawTarget);
        let deliveredToBoard10 = false;
        let deliveryMode = 'local-outbox-queued';
        if (isLocalTarget) {
          try {
            const resp = await fetch(`${rawTarget.replace(/\/+$/, '')}/api/alerts/ingest`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              redirect:'error',
              body: JSON.stringify({
                syntheticOnly:true, categoryCode:'#07', externalId:cluePacket.clueId,
                sourceModule:'跨镜头外观线索', pointName:lastNode.cameraName, cameraCode:lastNode.cameraId,
                summary:confirmedNodes.length
                  ? `人工确认 ${confirmedNodes.length} 个关联点，最后记录于 ${lastNode.shortTime}。仅供核对外观与时间。`
                  : `${activeList.length} 个候选点均待人工复核，最后候选时间 ${lastNode.shortTime}。请勿据此认定关联。`
              }),
              signal: AbortSignal.timeout(450)
            });
            if (resp.ok && (await resp.json().catch(()=>null))?.ok === true) {
              deliveredToBoard10 = true;
              deliveryMode = 'live-board10-http';
            }
          } catch {
            // #10 offline or standalone mode: safely staged in the local database
          }
        }

        const pushRecord = { ...cluePacket, deliveredToBoard10, deliveryMode, board10Target: isLocalTarget ? rawTarget : 'local-outbox' };
        // 网络请求期间另一岗位可能已经修改复核结论或签收。只追加回执。
        const fresh = store.getSession(session.id);
        if (!fresh) return sendJson(res,409,{ok:false,error:'记录已更新，请刷新后核对回执。'});
        Object.assign(session, fresh);
        const prior = (session.board10Pushes || []).find(p=>p.clueId===pushRecord.clueId);
        if (prior && (prior.deliveredToBoard10 || !deliveredToBoard10)) {
          return sendJson(res,200,{ok:true,cluePacket:prior,deliveredToBoard10:prior.deliveredToBoard10,deliveryMode:prior.deliveryMode,
            outboxCount:store.listBoard10Outbox().length,session,compliance:COMPLIANCE_META});
        }
        session.board10Pushes = [pushRecord, ...(session.board10Pushes || []).filter(v=>v.clueId!==pushRecord.clueId)].slice(0, 20);
        session.auditLog.unshift({
          at: nowIso,
          action: 'PUSH_TO_BOARD_10',
          clueId: cluePacket.clueId,
          detail: `推送线索至 #10 统一看板（${cluePacket.clueId}）：${cluePacket.anonymousLabel}｜最后点位 ${lastNode.cameraId} ${lastNode.shortTime}（${deliveredToBoard10 ? '已实时送达 #10' : '已在本单留存，统一看板尚未回执'}）`
        });
        store.saveSession(session,fresh);

        return sendJson(res, 200, {
          ok: true,
          cluePacket: pushRecord,
          deliveredToBoard10,
          deliveryMode,
          outboxCount: store.listBoard10Outbox().length,
          session,
          compliance: COMPLIANCE_META
        });
      }

      // --- Static File Routes ---
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        return serveSafeFile(res, path.join(rootDir, 'public'), 'index.html');
      }
      if (method === 'GET' && pathname.startsWith('/samples/')) {
        return serveSafeFile(res, path.join(rootDir, 'samples'), pathname.slice('/samples/'.length));
      }
      if (method === 'GET' && pathname.startsWith('/data/uploads/')) {
        return serveSafeFile(res, path.join(rootDir, 'data', 'uploads'), pathname.slice('/data/uploads/'.length));
      }
      if (method === 'GET') {
        return serveSafeFile(res, path.join(rootDir, 'public'), pathname.replace(/^\/+/, ''));
      }

      res.writeHead(404);
      res.end('Not Found');
    } catch (err) {
      sendJson(res, err?.status || 400, { ok: false, error: err?.message || '请求处理失败' });
    }
  });

  return { server, vision, store, manifest };
}

// Start standalone if invoked directly
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const port = Number(process.env.PORT || 8807);
  const host = process.env.HOST || '0.0.0.0';
  const { server, vision } = createAppServer();
  const h = vision.checkSwiftHealth();
  server.listen(port, host, () => {
    console.log(`[SAIG #07] 平安街区 · 人与物图片轨迹溯源系统已就绪`);
    console.log(`[SAIG #07] 访问地址: http://127.0.0.1:${port}`);
    console.log(`[SAIG #07] 视觉引擎: ${h.engine} (在线模拟 | 头部22%强制遮蔽 | 零人脸API)`);
  });
}
