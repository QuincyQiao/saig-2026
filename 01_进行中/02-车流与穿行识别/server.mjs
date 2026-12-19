import { readApiBody, parseJson } from './lib/synthetic-input.mjs';
import { judgeSynthetic } from './lib/synthetic-judge.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { getVisionHealth, detectImage, detectBatch } from './lib/vision-engine.mjs';
import { runLiveSynth as runLiveSynth02 } from './lib/live-synth.mjs';

let photos = null;

import {
  ADVISORY_BADGE,
  ADVISORY_DISCLAIMER,
  evaluateFrameIntrusion,
  analyzeSequence,
  computeTrafficFlowStats,
  evaluateBenchmark
} from './lib/analytics.mjs';
import {
  ROOT,
  UPLOADS_DIR,
  ensureDataDirs,
  assertNoRedLineViolation,
  loadManifest,
  buildDefaultZonesMap,
  loadZones,
  saveZonesFile,
  validateZoneList,
  loadReviewsState,
  recordReviewAction,
  recordDispatchAction,
  recordUploadEntry,
  loadDetectionCache,
  saveDetectionCache
} from './lib/store.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(ROOT, 'public');

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
};

function sendJson(res, status, obj) {
  assertNoRedLineViolation(obj);
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { ok: false, error: String(message) });
}

function serveStaticFile(res, baseDir, relPath) {
  const safeRel = path.normalize(relPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const absPath = path.join(baseDir, safeRel);
  if (!absPath.startsWith(baseDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(absPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
    'Cache-Control': baseDir === UPLOADS_DIR ? 'no-store' : ext === '.png' || ext === '.jpg' ? 'public, max-age=300' : 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  fs.createReadStream(absPath).pipe(res);
}

function getLanIp() {
  const ifs = os.networkInterfaces();
  const candidates = [];
  for (const list of Object.values(ifs)) {
    for (const info of list || []) {
      if (info && info.family === 'IPv4' && !info.internal) {
        candidates.push(info.address);
      }
    }
  }
  const priv = candidates.find((ip) => /^192\.168\./.test(ip) || /^10\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip));
  return priv || candidates[0] || '127.0.0.1';
}

// 劝导结果只记入本单。统一看板仅接收同一条待复核摘要，有自己的人工处置流程。
async function pushToOrder10(record, action) {
  const base = String(process.env.ORDER10_URL || 'http://127.0.0.1:8810').replace(/\/+$/, '');
  const targetUrl = `${base}/api/alerts/ingest`;
  const previous = record.pushedTo10;
  if (previous?.ok && action === 'persuade') return previous;
  const fallback = {
    attempted: false, ok: false, offlineQueued: true, targetUrl, statusCode:null, boardAlertId:null,
    pushedAt:new Date().toISOString(), message:'已记录在本单，统一看板尚未回执'
  };
  if (!record.synthetic || !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/.test(base)) return fallback;
  const payload = {
    syntheticOnly:true, sourceOrder:'#02', categoryCode:'#02', sourceModule:'步行区车辆提示',
    externalId:record.cycle || record.alertId, cameraCode:record.cameraId, pointName:record.cameraName,
    summary:`${record.cameraName} · ${record.title}。请核对禁行区边界和通行方向。`
  };
  try {
    const resp = await fetch(targetUrl, {
      method:'POST', headers:{'Content-Type':'application/json'}, redirect:'error',
      body:JSON.stringify(payload), signal:AbortSignal.timeout(800)
    });
    const data = await resp.json().catch(()=>null);
    if (!resp.ok || !data?.ok || !data.alert?.id) return {...fallback,attempted:true,statusCode:resp.status};
    return {...fallback,attempted:true,ok:true,offlineQueued:false,statusCode:resp.status,
      boardAlertId:data.alert.id, message:'统一看板已收录事件摘要'};
  } catch { return {...fallback,attempted:true}; }
}

export function createApp() {
  ensureDataDirs();
  const manifest = loadManifest();
  const sending = new Set();
  const cameraById = Object.fromEntries(manifest.cameras.map((c) => [c.id, c]));
  const captureById = Object.fromEntries(manifest.captures.map((c) => [c.id, c]));
  const sequenceById = Object.fromEntries(manifest.sequences.map((s) => [s.id, s]));

  let zonesByCamera = loadZones(manifest);
  const visionHealth = getVisionHealth(true);

  // Load or build detection cache across all 28 samples
  let detectionsById = loadDetectionCache(visionHealth.engine, manifest.generatedAt);
  if (!detectionsById || Object.keys(detectionsById).length < manifest.captures.length) {
    const batchInputs = manifest.captures.map((c) => ({
      id: c.id,
      imagePath: path.join(ROOT, c.imageFile)
    }));
    const batchRes = detectBatch(batchInputs);
    detectionsById = {};
    for (const item of batchRes.items) {
      detectionsById[item.id] = {
        id: item.id,
        engine: batchRes.engine,
        width: item.width,
        height: item.height,
        counts: item.counts,
        detections: item.detections,
        elapsedMs: item.elapsedMs
      };
    }
    saveDetectionCache(batchRes.engine, manifest.generatedAt, detectionsById);
  }

  function evaluateAllState() {
    const frameEvalMap = {};
    const allFrameAlerts = [];

    for (const cap of manifest.captures) {
      const det = detectionsById[cap.id];
      const camZones = zonesByCamera[cap.cameraId] || [];
      const evalRes = evaluateFrameIntrusion(det?.detections || [], camZones, {
        captureId: cap.id,
        cameraId: cap.cameraId,
        cameraName: cap.cameraName,
        timestamp: cap.timestamp
      });
      frameEvalMap[cap.id] = evalRes;
      // Include single-frame alerts in the primary alert feed (sequence alerts come from sequence analysis to avoid duplicates)
      if (!cap.sequenceId) {
        allFrameAlerts.push(...evalRes.alerts);
      }
    }

    const sequenceAnalyses = manifest.sequences.map((seq) => {
      const cam = cameraById[seq.cameraId];
      const camZones = zonesByCamera[seq.cameraId] || [];
      const frameEntries = seq.frameIds.map((fid) => ({
        capture: captureById[fid],
        detection: detectionsById[fid]
      }));
      return analyzeSequence(seq, frameEntries, camZones, cam);
    });

    const allSequenceAlerts = sequenceAnalyses.flatMap((sa) => sa.alerts);
    const reviewsState = loadReviewsState();
    const combinedAlerts = [...allSequenceAlerts, ...allFrameAlerts].map((a) => {
      const cap = a.captureId ? captureById[a.captureId] : null;
      return {
        ...a,
        imageUrl: a.imageUrl || (cap ? `/${cap.imageFile}` : ''),
        review: reviewsState.reviews[a.id] || {
          alertId: a.id,
          decision: 'pending',
          labelZh: '待人工复核',
          note: '',
          updatedAt: null
        },
        dispatch: reviewsState.dispatches[a.id] || null
      };
    });

    const flowStats = computeTrafficFlowStats(manifest, detectionsById, frameEvalMap, sequenceAnalyses);
    const benchmark = evaluateBenchmark(manifest, detectionsById, frameEvalMap, sequenceAnalyses);

    return {
      frameEvalMap,
      sequenceAnalyses,
      alerts: combinedAlerts,
      flowStats,
      benchmark,
      reviewsState
    };
  }

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(urlObj.pathname);

      const postApi = req.method === 'POST' && pathname.startsWith('/api/');
      // 仅本机识图入口接收较大照片，研判及其他接口保持原限制。
      const limit = false /* no public image import */ ? (photos ? 15 * 1024 * 1024 : 128 * 1024) : pathname === '/api/live-synth' ? 16384 : 65536;
      const raw = postApi ? await readApiBody(req, res, limit) : null;
      if (postApi && pathname === '/api/ai/judge') {
        if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return sendError(res, 415, '仅接受 JSON');
        const payload = parseJson(raw);
        const verdict = await judgeSynthetic(payload, '02', '车流与穿行提示', { count: ['车辆数', 20], vehicleCount: ['车辆数', 20], intrusions: ['禁行区穿行次数', 1], speed: ['车速', 30] });
        return sendJson(res, 200, verdict);
      }

      // Static routes
      if (req.method === 'GET' && pathname === '/') {
        return serveStaticFile(res, PUBLIC_DIR, 'index.html');
      }
      if (req.method === 'GET' && pathname.startsWith('/samples/')) {
        return serveStaticFile(res, path.join(ROOT, 'samples'), pathname.slice('/samples/'.length));
      }
      if (req.method === 'GET' && pathname.startsWith('/uploads/')) {
        return serveStaticFile(res, UPLOADS_DIR, pathname.slice('/uploads/'.length));
      }
      if (req.method === 'GET' && !pathname.startsWith('/api/')) {
        return serveStaticFile(res, PUBLIC_DIR, pathname.slice(1));
      }

      // API routes
      if (req.method === 'GET' && pathname === '/api/health') {
        const addr = server.address();
        const activePort = (addr && typeof addr === 'object' ? addr.port : null) || Number(process.env.PORT || 8802);
        const lanIp = photos ? '127.0.0.1' : getLanIp();
        const lanUrl = `http://${lanIp}:${activePort}/`;
        return sendJson(res, 200, {
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET), syntheticOnly: !photos, ok: true,
          project: 'SAIG 2026 #02 车流统计与机动车、非机动车穿行识别',
          vision: getVisionHealth(),
          sampleCount: manifest.captures.length,
          sequenceCount: manifest.sequences.length,
          cameraCount: manifest.cameras.length,
          advisoryBadge: ADVISORY_BADGE,
          advisoryDisclaimer: ADVISORY_DISCLAIMER,
          lanIp,
          lanUrl,
          patrolUrl: `${lanUrl}patrol.html`,
          splitUrl: `${lanUrl}split.html`,
          redLines: {
            zeroPersonalIdApi: true,
            advisoryHumanReviewOnly: true,
            offlineLocalOnly: true,
            syntheticWatermarkedSamplesOnly: true
          }
        });
      }

      if (req.method === 'GET' && pathname === '/api/bootstrap') {
        const state = evaluateAllState();
        const capturesEnriched = manifest.captures.map((cap) => {
          const det = detectionsById[cap.id];
          const ev = state.frameEvalMap[cap.id];
          return {
            ...cap,
            engine: det?.engine || visionHealth.engine,
            elapsedMs: det?.elapsedMs || 0,
            counts: det?.counts || { motor_vehicle: 0, non_motor_vehicle: 0, pedestrian: 0 },
            detections: ev?.detections || [],
            alerts: (ev?.alerts || []).map((a) => ({
              ...a,
              review: state.reviewsState.reviews[a.id] || {
                alertId: a.id,
                decision: 'pending',
                labelZh: '待人工复核',
                note: '',
                updatedAt: null
              }
            }))
          };
        });

        return sendJson(res, 200, {
          ok: true,
          vision: getVisionHealth(),
          notice: manifest.notice,
          watermarkText: manifest.watermarkText,
          advisoryBadge: ADVISORY_BADGE,
          advisoryDisclaimer: ADVISORY_DISCLAIMER,
          cameras: manifest.cameras,
          zonesByCamera,
          captures: capturesEnriched,
          sequences: state.sequenceAnalyses,
          alerts: state.alerts,
          flowStats: state.flowStats,
          benchmark: state.benchmark,
          reviews: state.reviewsState.reviews,
          dispatches: state.reviewsState.dispatches,
          auditLog: state.reviewsState.auditLog,
          recentUploads: state.reviewsState.recentUploads
        });
      }

      if (req.method === 'GET' && pathname === '/api/benchmark') {
        const state = evaluateAllState();
        return sendJson(res, 200, {
          ok: true,
          engine: visionHealth.engine,
          benchmark: state.benchmark
        });
      }

      const sampleAnalyzeMatch = pathname.match(/^\/api\/samples\/([^/]+)\/analyze$/);
      if (req.method === 'GET' && sampleAnalyzeMatch) {
        const capId = sampleAnalyzeMatch[1];
        const cap = captureById[capId];
        if (!cap) return sendError(res, 404, `Sample not found: ${capId}`);
        const fresh = urlObj.searchParams.get('fresh') === '1';
        let det = detectionsById[capId];
        if (fresh || !det) {
          const live = detectImage(path.join(ROOT, cap.imageFile));
          det = {
            id: capId,
            engine: live.engine,
            width: live.width,
            height: live.height,
            counts: live.counts,
            detections: live.detections,
            elapsedMs: live.elapsedMs
          };
          detectionsById[capId] = det;
        }
        const camZones = zonesByCamera[cap.cameraId] || [];
        const ev = evaluateFrameIntrusion(det.detections, camZones, {
          captureId: cap.id,
          cameraId: cap.cameraId,
          cameraName: cap.cameraName,
          timestamp: cap.timestamp
        });
        return sendJson(res, 200, {
          ok: true,
          capture: cap,
          engine: det.engine,
          elapsedMs: det.elapsedMs,
          counts: det.counts,
          zones: camZones,
          detections: ev.detections,
          alerts: ev.alerts
        });
      }

      const seqAnalyzeMatch = pathname.match(/^\/api\/sequences\/([^/]+)\/analyze$/);
      if (req.method === 'GET' && seqAnalyzeMatch) {
        const seqId = seqAnalyzeMatch[1];
        const seq = sequenceById[seqId];
        if (!seq) return sendError(res, 404, `Sequence not found: ${seqId}`);
        const cam = cameraById[seq.cameraId];
        const camZones = zonesByCamera[seq.cameraId] || [];
        const frameEntries = seq.frameIds.map((fid) => ({
          capture: captureById[fid],
          detection: detectionsById[fid]
        }));
        const analysis = analyzeSequence(seq, frameEntries, camZones, cam);
        return sendJson(res, 200, { ok: true, analysis });
      }

      if (req.method === 'GET' && pathname === '/api/zones') {
        return sendJson(res, 200, { ok: true, zonesByCamera });
      }

      const zonePutMatch = pathname.match(/^\/api\/zones\/([^/]+)$/);
      if (req.method === 'PUT' && zonePutMatch) {
        const cameraId = zonePutMatch[1];
        if (!cameraById[cameraId]) return sendError(res, 404, `Unknown cameraId: ${cameraId}`);
        const body = parseJson(await readApiBody(req, res, 15 * 1024 * 1024));
        const validated = validateZoneList(body.zones);
        zonesByCamera = { ...zonesByCamera, [cameraId]: validated };
        saveZonesFile(zonesByCamera);
        const state = evaluateAllState();
        return sendJson(res, 200, {
          ok: true,
          cameraId,
          zones: validated,
          zonesByCamera,
          alerts: state.alerts,
          flowStats: state.flowStats,
          benchmark: state.benchmark
        });
      }

      const zoneResetMatch = pathname.match(/^\/api\/zones\/([^/]+)\/reset$/);
      if (req.method === 'POST' && zoneResetMatch) {
        const cameraId = zoneResetMatch[1];
        if (!cameraById[cameraId]) return sendError(res, 404, `Unknown cameraId: ${cameraId}`);
        const defaults = buildDefaultZonesMap(manifest);
        zonesByCamera = { ...zonesByCamera, [cameraId]: defaults[cameraId] };
        saveZonesFile(zonesByCamera);
        const state = evaluateAllState();
        return sendJson(res, 200, {
          ok: true,
          cameraId,
          zones: zonesByCamera[cameraId],
          zonesByCamera,
          alerts: state.alerts,
          flowStats: state.flowStats,
          benchmark: state.benchmark
        });
      }


      if (req.method === 'POST' && pathname === '/api/live-synth') {
        try {
          const body = parseJson(raw);
          const cameraId = cameraById[body.cameraId] ? body.cameraId : 'CAM-01';
          const result = runLiveSynth02(body, {
            cameraId,
            cameraName: cameraById[cameraId]?.name || '黎黄陂路步行街口',
            zones: zonesByCamera[cameraId] || []
          });
          return sendJson(res, 200, result);
        } catch (err) {
          return sendError(res, err.status || 400, err.message || 'Bad Request');
        }
      }

      if (req.method === 'POST' && pathname === '/api/reviews') {
        const body = parseJson(raw);
        const before = evaluateAllState();
        const current = before.reviewsState;
        if (body.auto === true || body.humanConfirmed === false) return sendError(res,403,'需值班人员人工复核');
        if (!before.alerts.some(a=>a.id===body.alertId) && !current.recentUploads?.some(u=>u.alerts?.some(a=>a.id===body.alertId)))
          return sendError(res,404,'未找到原始提示');
        const prior = current.dispatches?.[body.alertId];
        if ((prior && !(prior.status === 'persuaded' && body.decision === 'confirmed')) || sending.has(body.alertId))
          return sendError(res,409,'已进入派单流程，请先查看街面进度');
        const state = recordReviewAction({
          alertId: body.alertId,
          decision: body.decision,
          note: body.note,
          cameraId: body.cameraId,
          captureId: body.captureId,
          title: body.title
        });
        return sendJson(res, 200, {
          ok: true,
          review: state.reviews[body.alertId],
          reviews: state.reviews,
          auditLog: state.auditLog
        });
      }

      if (req.method === 'GET' && pathname === '/api/patrol/tasks') {
        const state = evaluateAllState();
        const dispatchesMap = state.reviewsState.dispatches || {};
        const seen = new Set();
        const tasks = [];

        // 1) Already dispatched / persuaded alerts first
        for (const d of Object.values(dispatchesMap)) {
          seen.add(d.alertId);
          const liveAlert = state.alerts.find((a) => a.id === d.alertId);
          tasks.push({
            ...d,
            imageUrl: d.imageUrl || liveAlert?.imageUrl || '',
            bbox: d.bbox || liveAlert?.bbox || null,
            footPoint: d.footPoint || liveAlert?.footPoint || null,
            severity: liveAlert?.severity || 'high',
            statusBadge: ADVISORY_BADGE
          });
        }

        // 2) Active alerts not yet dispatched (show as standby candidates for patrol terminal)
        for (const a of state.alerts) {
          if (seen.has(a.id)) continue;
          const cap = a.captureId ? captureById[a.captureId] : null;
          tasks.push({
            alertId: a.id,
            status: 'pending_dispatch',
            statusLabelZh: '待指挥席派发 / 可直接劝导',
            cameraId: a.cameraId,
            cameraName: a.cameraName || cameraById[a.cameraId]?.name || a.cameraId,
            captureId: a.captureId || '',
            sequenceId: a.sequenceId || '',
            zoneName: a.zoneName || '步行禁行区',
            targetClass: a.targetClass || (a.eventType === 'high_speed_weaving' ? 'non_motor_vehicle' : 'motor_vehicle'),
            targetLabelZh: a.targetLabelZh || (a.eventType === 'high_speed_weaving' ? '非机动车' : '机动车'),
            title: a.title,
            detail: a.detail,
            imageUrl: a.imageUrl || (cap ? `/${cap.imageFile}` : ''),
            bbox: a.bbox || null,
            footPoint: a.footPoint || null,
            dispatchedAt: null,
            persuadedAt: null,
            persuadedNote: '',
            pushedTo10: null,
            updatedAt: a.timestamp,
            severity: a.severity || 'high',
            statusBadge: ADVISORY_BADGE
          });
        }

        const priority = { dispatched: 0, pending_dispatch: 1, persuaded: 2 };
        tasks.sort((x, y) => {
          const px = priority[x.status] ?? 9;
          const py = priority[y.status] ?? 9;
          if (px !== py) return px - py;
          return String(y.updatedAt || '').localeCompare(String(x.updatedAt || ''));
        });

        return sendJson(res, 200, {
          ok: true,
          advisoryBadge: ADVISORY_BADGE,
          advisoryDisclaimer: ADVISORY_DISCLAIMER,
          counts: {
            total: tasks.length,
            dispatched: tasks.filter((t) => t.status === 'dispatched').length,
            persuaded: tasks.filter((t) => t.status === 'persuaded').length,
            standby: tasks.filter((t) => t.status === 'pending_dispatch').length,
            pushed10: tasks.filter((t) => t.pushedTo10?.ok).length
          },
          tasks
        });
      }

      const dispatchMatch = pathname.match(/^\/api\/alerts\/([^/]+)\/(dispatch|persuade)$/);
      if (req.method === 'POST' && dispatchMatch) {
        const alertId = dispatchMatch[1];
        const routeAction = dispatchMatch[2];
        const body = parseJson(raw);
        const action = routeAction === 'persuade' || body.action === 'persuade' || body.action === 'complete'
          ? 'persuade'
          : 'dispatch';

        const state = evaluateAllState();
        const existingDispatch = state.reviewsState.dispatches?.[alertId];
        let targetAlert = state.alerts.find((a) => a.id === alertId);

        if (!targetAlert && existingDispatch) {
          targetAlert = {
            ...existingDispatch,
            id: existingDispatch.alertId
          };
        }
        const uploaded = state.reviewsState.recentUploads?.find(u=>u.alerts?.some(a=>a.id===alertId));
        targetAlert ||= uploaded?.alerts.find(a=>a.id===alertId);
        if (!targetAlert) return sendError(res,404,'未找到原始提示');
        if (body.auto === true || body.humanConfirmed === false) return sendError(res,403,'仅允许人工确认操作');
        if (state.reviewsState.reviews?.[alertId]?.decision === 'dismissed')
          return sendError(res,409,'该提示已被人工排除');
        if (action === 'persuade' && existingDispatch?.status !== 'dispatched')
          return sendError(res,409,'请等待指挥席派发任务');
        if (sending.has(alertId) || (action === 'dispatch' && existingDispatch))
          return sendError(res,409,'该提示已派发，请查看任务进度');

        const cap = targetAlert.captureId ? captureById[targetAlert.captureId] : null;
        const enrichedAlert = {
          ...targetAlert,
          imageUrl: targetAlert.imageUrl || (cap ? `/${cap.imageFile}` : '')
        };

        sending.add(alertId);
        let push10;
        try {
          push10 = await pushToOrder10({
            ...enrichedAlert, alertId, cycle:state.reviewsState.reviews?.[alertId]?.cycle, pushedTo10:existingDispatch?.pushedTo10,
            synthetic: !uploaded && state.alerts.some(a=>a.id===alertId)
          }, action);
        } finally { sending.delete(alertId); }

        const result = recordDispatchAction({
          alert: enrichedAlert,
          action,
          note: body.note || '',
          operatorRole: body.operatorRole || '街口劝导员',
          push10
        });

        return sendJson(res, 200, {
          ok: true,
          dispatch: result.dispatch,
          dispatches: result.state.dispatches,
          reviews: result.state.reviews,
          auditLog: result.state.auditLog,
          push10
        });
      }

      return sendError(res, 404, `Unknown endpoint: ${req.method} ${pathname}`);
    } catch (err) {
      return sendError(res, err.status || 500, err.message || 'Internal Server Error');
    }
  });

  return { server, manifest, getZones: () => zonesByCamera };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  const PORT = Number(process.env.PORT || 8802);
  const HOST = photos ? '127.0.0.1' : process.env.HOST || '0.0.0.0';
  const { server } = createApp();
  server.listen(PORT, HOST, () => {
    const h = getVisionHealth();
    const lanIp = photos ? '127.0.0.1' : getLanIp();
    console.log(`[SAIG #02] 车流统计与穿行识别模拟工作台已启动: http://127.0.0.1:${PORT} (监听 ${HOST}:${PORT})`);
    console.log(`[SAIG #02] 局域网协同: 双端同屏 http://${lanIp}:${PORT}/split.html | 街口劝导手机端 http://${lanIp}:${PORT}/patrol.html`);
    console.log(`[SAIG #02] 视觉引擎: ${h.engine} | 红线状态: 零人脸API · 仅作人工复核提示 · 在线模拟`);
  });
}
