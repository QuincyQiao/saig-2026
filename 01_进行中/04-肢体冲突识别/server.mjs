import { readApiBody, parseJson } from './lib/synthetic-input.mjs';
import { judgeSynthetic } from './lib/synthetic-judge.mjs';
import http from 'node:http';
import { setImmediate as yieldToIO } from 'node:timers/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { VisionEngine } from './lib/vision-engine.mjs';
import { AlertStore } from './lib/store.mjs';
import { evaluateConflictSequence, DEFAULT_THRESHOLD } from './lib/sequence-evaluator.mjs';
import { runLiveSynth as runLiveSynth04 } from './lib/live-synth.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const SAMPLES_DIR = path.join(ROOT, 'samples');
const MANIFEST_PATH = path.join(SAMPLES_DIR, 'manifest.json');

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
  '.heic': 'image/heic',
  '.svg': 'image/svg+xml'
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Offline-Only': 'true',
    'X-Face-Recognition': 'disabled',
    'X-Advisory-Only': 'true'
  });
  res.end(body);
}

function readBody(req, maxBytes = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const cl = Number(req.headers['content-length']);
    if (Number.isFinite(cl) && cl > maxBytes) {
      reject(Object.assign(new Error(maxBytes <= 16384 ? '请求体超过 16KB 上限' : 'Payload too large'), { status: 413 }));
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
        reject(Object.assign(new Error(maxBytes <= 16384 ? '请求体超过 16KB 上限' : 'Payload too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!rejected) resolve(Buffer.concat(chunks)); });
    req.on('error', (err) => { if (!rejected) reject(err); });
  });
}

function pickLanIPv4() {
  const ifs = os.networkInterfaces();
  const candidates = [];
  for (const list of Object.values(ifs)) {
    for (const info of list || []) {
      if (!info || info.family !== 'IPv4' || info.internal) continue;
      candidates.push(info.address);
    }
  }
  return (
    candidates.find(ip => ip.startsWith('192.168.')) ||
    candidates.find(ip => ip.startsWith('10.')) ||
    candidates.find(ip => /^172\.(1[6-9]|2\d|3[01])\./.test(ip)) ||
    candidates[0] ||
    null
  );
}

function toPatrolTaskView(alert) {
  const frames = Array.isArray(alert.contextFrames) ? alert.contextFrames : [];
  const keyIndices = [1,3,5,7,9].filter(idx => frames[idx]?.imageUrl && !frames[idx].placeholder);
  const keyframes = (keyIndices.length ? keyIndices.map(i => frames[i]) : frames.slice(0, 5)).map(f => ({
    slotIndex: f.slotIndex,
    role: f.role,
    roleLabel: f.roleLabel,
    offsetLabel: f.offsetLabel,
    imageUrl: f.imageUrl,
    conflictScore: f.conflictScore
  }));
  return {
    id: alert.id,
    cameraId: alert.cameraId,
    cameraLocation: alert.cameraLocation,
    createdAt: alert.createdAt,
    timestampDisplay: alert.timestampDisplay,
    snapshotUrl: alert.snapshotUrl,
    personCount: alert.personCount,
    participantIds: alert.participantIds,
    conflictScore: alert.conflictScore,
    sceneLabel: alert.sceneLabel,
    advisoryStatus: alert.advisoryStatus,
    reason: alert.reason,
    reviewState: alert.reviewState,
    reviewLabel: alert.reviewLabel,
    dispatchState: alert.dispatchState || 'none',
    dispatchLabel: alert.dispatchLabel || '未派单',
    dispatchedAt: alert.dispatchedAt,
    dispatchedAtDisplay: alert.dispatchedAtDisplay,
    dispatchedUnit: alert.dispatchedUnit || '街面快反组-01',
    dispatchNote: alert.dispatchNote || '',
    patrolReport: alert.patrolReport || null,
    patrolHistory: alert.patrolHistory || [],
    contextFrameCount: alert.contextFrameCount || frames.length,
    keyframes
  };
}

async function pushAlertToBoard10(alert, board10Url) {
  const targetUrl = board10Url || process.env.SAIG_BOARD10_URL || 'http://127.0.0.1:8810/api/alerts/ingest';
  if (!['sequence_monitor','sample_test'].includes(alert.sourceType) ||
      !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//.test(targetUrl))
    return {ok:false,pushed:false,skipped:true,message:'仅内置合成样例可同步本机看板'};
  const payload = {
    syntheticOnly:true, sourceOrder:'04', categoryCode:'#04', sourceModule:'多人互动复核',
    externalId:alert.id, cameraCode:alert.cameraId, pointName:alert.cameraLocation.replace(/-CAM\d+$/i,''),
    severity:'high',
    summary:`${alert.personCount} 人近距离接触，互动风险评分 ${alert.conflictScore} 分。` +
      (new Set(alert.contextFrames.map(f=>f.imageUrl)).size>1 ? '请结合连续画面排除表演与嬉闹。' : '仅有单图，无法核对动作持续性。')
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const resp = await fetch(targetUrl, {
      redirect:'error',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const text = await resp.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch {}
    return {
      ok: true,
      pushed: resp.ok && parsed?.ok === true,
      statusCode: resp.status,
      targetUrl,
      response: parsed || text.slice(0, 200),
      payload
    };
  } catch (err) {
    return {
      ok: true,
      pushed: false,
      offlineFallback: true,
      targetUrl,
      message: '10号预警看板当前未连接（已本机留存上报快照，不阻塞快核处置）',
      error: String(err?.message || err),
      payload
    };
  } finally {
    clearTimeout(timer);
  }
}

function loadManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return { samples: [], sequences: [], sampleCount: 0, sequenceCount: 0 };
  }
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

function safeResolveUnder(baseDir, relPath) {
  const cleaned = String(relPath || '').replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep) && resolved !== path.resolve(baseDir)) {
    return null;
  }
  return resolved;
}

function serveStaticFile(res, filePath) {
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const data = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': data.length,
    'Cache-Control': ext === '.png' || ext === '.jpg' ? 'public, max-age=300' : 'no-cache'
  });
  res.end(data);
}

function saveBase64Upload(uploadsDir, imageBase64, filename = 'upload.png') {
  let rawB64 = String(imageBase64 || '');
  let ext = path.extname(filename || '').toLowerCase();
  const match = rawB64.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.*)$/s);
  if (match) {
    const mimeExt = match[1].toLowerCase().replace('jpeg', 'jpg');
    if (!ext) ext = `.${mimeExt}`;
    rawB64 = match[2];
  }
  if (!['.png', '.jpg', '.jpeg', '.webp', '.heic'].includes(ext)) {
    ext = '.png';
  }
  const buf = Buffer.from(rawB64, 'base64');
  if (buf.length < 16) {
    throw new Error('Invalid or empty image payload');
  }
  const id = `upload_${Date.now()}_${crypto.randomBytes(3).toString('hex')}${ext}`;
  const fullPath = path.join(uploadsDir, id);
  fs.writeFileSync(fullPath, buf,{mode:0o600});
  return { id, fullPath, url: `/uploads/${id}` };
}

export async function createServerContext(options = {}) {
  const dataDir = options.dataDir || path.join(ROOT, 'data');
  const engine = new VisionEngine(options.engineOptions || {});
  const store = new AlertStore(dataDir);
  const manifest = loadManifest();

  const firstSample = manifest.samples?.[0]?.relativePath
    ? path.join(ROOT, manifest.samples[0].relativePath)
    : null;
  await engine.warmup(firstSample);

  // 两段演示逐帧分析。帧间让出事件循环，首页和输入控件可以先加载。
  async function prepareInitialAlerts() {
    if (store.state.seeded || store.state.alerts.length || !manifest.sequences?.length) return;
    const startupEngine = {
      async analyzeImage(file) {
        await yieldToIO();
        return engine.analyzeImage(file);
      }
    };
    const seedSeqIds = ['SEQ-02', 'SEQ-01'];
    const baseTime = Date.now();
    for (let sIdx = 0; sIdx < seedSeqIds.length; sIdx++) {
      const seqId = seedSeqIds[sIdx];
      const seq = manifest.sequences.find(s => s.id === seqId);
      if (!seq) continue;
      const evalRes = await evaluateConflictSequence({
        engine: startupEngine,
        sequenceId: seq.id,
        sequenceName: seq.name,
        cameraId: seq.cameraId,
        cameraLocation: seq.cameraLocation,
        conflictThreshold: store.getConfig().conflictThreshold,
        frames: seq.frames.map(f => ({
          ...f,
          absPath: path.join(ROOT, f.relativePath)
        }))
      });
      if (evalRes.conflictTriggered && evalRes.triggerInfo) {
        store.createAlert({
          cameraId: seq.cameraId,
          cameraLocation: seq.cameraLocation,
          snapshotUrl: evalRes.triggerInfo.snapshotUrl,
          sourceType: 'sequence_monitor',
          sequenceId: seq.id,
          sequenceName: seq.name,
          detection: evalRes.triggerInfo.detection,
          contextFrames: evalRes.contextFrames,
          timestamp: new Date(baseTime - (1 - sIdx) * 90000)
        });
      }
    }
    store.markSeeded();
  }

  const ready = prepareInitialAlerts();
  if (!options.serveWhilePreparing) await ready;
  let cachedBenchmark = null;

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
      let pathname = decodeURIComponent(urlObj.pathname).replace(/^\/saig26\/run\/[^/]+\/~room(?=\/|$)/, '') || '/';
      if (pathname.startsWith('/public/api/')) {
        pathname = pathname.slice('/public'.length);
      }
      const method = (req.method || 'GET').toUpperCase();
      // 所有业务请求共享同一批完整结果，不能读到半份记录或提前改动阈值。
      if (pathname.startsWith('/api/')) await ready;

      if (req.method === 'POST' && ['/api/ai/judge', '/api/upload', '/api/test'].includes(pathname)) {
        try {
          const raw = await readApiBody(req, res);
          if (pathname !== '/api/ai/judge') return sendJson(res, 404, { ok: false, error: '接口不存在' });
          if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
            throw Object.assign(new Error('仅接受 JSON'), { status: 415 });
          }
          const payload = parseJson(raw);
          const verdict = await judgeSynthetic(payload, store.getConfig().conflictThreshold);
          return sendJson(res, 200, verdict);
        } catch (err) {
          return sendJson(res, err.status || 500, { ok: false, error: err.message });
        }
      }

      // Health endpoint
      if (method === 'GET' && pathname === '/api/health') {
        const curManifest = loadManifest();
        const lanIp = pickLanIPv4();
        const portPart = urlObj.port || String(req.headers.host || '').split(':')[1] || String(server.address()?.port || process.env.PORT || 8804);
        const lanUrl = lanIp ? `http://${lanIp}:${portPart}/` : null;
        return sendJson(res, 200, {
          storage:'sqlite', aiSocket: Boolean(process.env.SAIG_AI_SOCKET), syntheticOnly: true, ok: true,
          service: 'SAIG-2026-Order04-PhysicalConflictDetection',
          displayNotice: '平安街区 · 公开模拟版 · 仅使用合成样例',
          offlineOnly: true,
          faceRecognitionDisabled: true,
          faceApiUsed: false,
          advisoryOnly: true,
          autoDisposition: false,
          revision: store.getRevision(),
          lanIp,
          lanUrl,
          engine: engine.getStatus(),
          config: store.getConfig(),
          dataset: {
            sampleCount: curManifest.sampleCount || 0,
            conflictCount: curManifest.conflictCount || 0,
            nonConflictCount: curManifest.nonConflictCount || 0,
            categoryCounts: curManifest.categoryCounts || {},
            sequenceCount: curManifest.sequenceCount || 0,
            totalSequenceFrames: curManifest.totalSequenceFrames || 0
          },
          alertStats: store.getStats(),
          timestamp: new Date().toISOString()
        });
      }

      // Config endpoints
      if (method === 'GET' && pathname === '/api/config') {
        return sendJson(res, 200, { ok: true, config: store.getConfig() });
      }
      if ((method === 'PATCH' || method === 'PUT' || method === 'POST') && pathname === '/api/config') {
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const updated = store.updateConfig(body);
        return sendJson(res, 200, { ok: true, config: updated });
      }

      // Dataset manifest endpoint
      if (method === 'GET' && pathname === '/api/samples') {
        const curManifest = loadManifest();
        return sendJson(res, 200, { ok: true, ...curManifest });
      }

      // Full 28-scene offline benchmark
      if ((method === 'POST' || method === 'GET') && pathname === '/api/benchmark') {
        if (method === 'GET' && cachedBenchmark) {
          return sendJson(res, 200, cachedBenchmark);
        }
        const curManifest = loadManifest();
        const items = [];
        let tp = 0, fn = 0, fp = 0, tn = 0;
        let totalMs = 0, maxMs = 0;
        const categoryBreakdown = {};

        for (const sample of curManifest.samples || []) {
          const absPath = path.join(ROOT, sample.relativePath);
          const result = await engine.analyzeImage(absPath);
          const predictedConflict = Boolean(result.isConflictSuspected);
          const expectedConflict = Boolean(sample.expectedConflict);
          const correct = predictedConflict === expectedConflict;

          if (expectedConflict && predictedConflict) tp++;
          else if (expectedConflict && !predictedConflict) fn++;
          else if (!expectedConflict && predictedConflict) fp++;
          else tn++;

          if (!categoryBreakdown[sample.category]) {
            categoryBreakdown[sample.category] = { total: 0, correct: 0, falseAlarms: 0, missed: 0 };
          }
          categoryBreakdown[sample.category].total++;
          if (correct) categoryBreakdown[sample.category].correct++;
          if (!expectedConflict && predictedConflict) categoryBreakdown[sample.category].falseAlarms++;
          if (expectedConflict && !predictedConflict) categoryBreakdown[sample.category].missed++;

          totalMs += result.inferenceMs || 0;
          if ((result.inferenceMs || 0) > maxMs) maxMs = result.inferenceMs || 0;

          items.push({
            id: sample.id,
            title: sample.title,
            category: sample.category,
            subCategory: sample.subCategory,
            cameraLocation: sample.cameraLocation,
            imageUrl: `/${sample.relativePath}`,
            expectedConflict,
            predictedConflict,
            correct,
            conflictScore: result.conflictScore,
            personCount: result.personCount,
            inferenceMs: result.inferenceMs,
            engine: result.engine,
            sceneClass: result.sceneClass,
            sceneLabel: result.sceneLabel,
            summaryMetrics: result.summaryMetrics,
            persons: result.persons,
            pairInteractions: result.pairInteractions
          });
        }

        const conflictTotal = tp + fn;
        const nonConflictTotal = fp + tn;
        const recallPct = conflictTotal > 0 ? Number(((tp / conflictTotal) * 100).toFixed(2)) : 0;
        const fprPct = nonConflictTotal > 0 ? Number(((fp / nonConflictTotal) * 100).toFixed(2)) : 0;
        const accuracyPct = items.length > 0 ? Number((((tp + tn) / items.length) * 100).toFixed(2)) : 0;
        const avgInferenceMs = items.length > 0 ? Number((totalMs / items.length).toFixed(2)) : 0;

        cachedBenchmark = {
          ok: true,
          evaluatedAt: new Date().toISOString(),
          engineMode: engine.getStatus().mode,
          offlineOnly: true,
          faceApiUsed: false,
          summary: {
            totalSamples: items.length,
            conflictSamples: conflictTotal,
            nonConflictSamples: nonConflictTotal,
            tp, fn, fp, tn,
            recallPct,
            falsePositiveRatePct: fprPct,
            accuracyPct,
            avgInferenceMs,
            maxInferenceMs: Number(maxMs.toFixed(2)),
            meetsRecallTarget80: recallPct >= 80,
            meetsFprTarget10: fprPct <= 10,
            meetsLatencyTarget1000ms: maxMs <= 1000,
            categoryBreakdown
          },
          items
        };
        return sendJson(res, 200, cachedBenchmark);
      }

      // Live procedural synthetic test (safe numeric/enum params only, zero external image upload)
      if (method === 'POST' && pathname === '/api/live-synth') {
        try {
          const raw = await readBody(req, 16384);
          let body = {};
          if (raw.length) {
            try {
              body = JSON.parse(raw.toString('utf8'));
            } catch {
              throw Object.assign(new Error('JSON 格式错误'), { status: 400 });
            }
          }
          const result = await runLiveSynth04(body);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, err.status || 400, { ok: false, error: err.message });
        }
      }

      // Single image analysis (sample or live mentor upload)
      if (method === 'POST' && pathname === '/api/analyze') {
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        let absPath = null;
        let snapshotUrl = null;
        let sourceType = 'mentor_live_upload';
        let analyzer = engine;

        if (body.samplePath) {
          const clean = String(body.samplePath).replace(/^\/+/, '');
          const resolved = safeResolveUnder(SAMPLES_DIR, clean.replace(/^samples\//, ''));
          if (!resolved || !fs.existsSync(resolved)) {
            return sendJson(res, 400, { ok: false, error: 'Invalid samplePath' });
          }
          absPath = resolved;
          snapshotUrl = `/samples/${path.relative(SAMPLES_DIR, resolved).split(path.sep).join('/')}`;
          sourceType = 'sample_test';
        } else {
          return sendJson(res, 400, { ok: false, error: 'Provide either samplePath or imageBase64' });
        }

        const observation = await analyzer.analyzeImage(absPath);
        const threshold = store.getConfig().conflictThreshold ?? DEFAULT_THRESHOLD;
        const analysis = { ...observation, threshold, isConflictSuspected: observation.personCount >= 2 && observation.conflictScore >= threshold };
        const cameraLocation = body.cameraLocation || '黎黄陂路北口-CAM01（导师现场测图）';
        const cameraId = body.cameraId || 'CAM-LIVE-01';

        let emittedAlert = null;
        if (analysis.isConflictSuspected && body.emitAlert === true) {
          emittedAlert = store.createAlert({
            cameraId,
            cameraLocation,
            snapshotUrl,
            sourceType,
            detection: analysis
          });
        }

        return sendJson(res, 200, {
          ok: analysis.ok,
          snapshotUrl,
          cameraLocation,
          emittedAlert,
          advisoryStatus: analysis.isConflictSuspected ? '冲突提示 · 待人工复核' : '单帧未达提示门槛，需结合前后动作',
          advisoryDisclaimer: '所有识别结果仅作「冲突提示 · 待人工复核」，系统不自动定性、不自动处置',
          autoDisposition: false,
          analysis
        });
      }

      // Evaluate a built-in 11+ frame temporal sequence by ID
      const seqMatch = pathname.match(/^\/api\/sequences\/([A-Za-z0-9_-]+)\/evaluate$/);
      if (method === 'POST' && seqMatch) {
        const seqId = seqMatch[1];
        const curManifest = loadManifest();
        const seq = (curManifest.sequences || []).find(s => s.id === seqId);
        if (!seq) {
          return sendJson(res, 404, { ok: false, error: `Sequence not found: ${seqId}` });
        }
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const threshold = body.conflictThreshold ?? store.getConfig().conflictThreshold;

        const evalRes = await evaluateConflictSequence({
          engine,
          sequenceId: seq.id,
          sequenceName: seq.name,
          cameraId: seq.cameraId,
          cameraLocation: seq.cameraLocation,
          conflictThreshold: threshold,
          frames: seq.frames.map(f => ({
            ...f,
            absPath: path.join(ROOT, f.relativePath)
          }))
        });

        let createdAlert = null;
        if (body.emitAlert === true && evalRes.conflictTriggered && evalRes.triggerInfo) {
          createdAlert = store.createAlert({
            cameraId: seq.cameraId,
            cameraLocation: seq.cameraLocation,
            snapshotUrl: evalRes.triggerInfo.snapshotUrl,
            sourceType: 'sequence_monitor',
            sequenceId: seq.id,
            sequenceName: seq.name,
            detection: evalRes.triggerInfo.detection,
            contextFrames: evalRes.contextFrames
          });
        }

        return sendJson(res, 200, {
          ...evalRes,
          createdAlert
        });
      }

      // Alerts list & human review endpoints
      if (method === 'GET' && pathname === '/api/alerts') {
        return sendJson(res, 200, {
          ok: true,
          advisoryOnly: true,
          autoDisposition: false,
          revision: store.getRevision(),
          stats: store.getStats(),
          alerts: store.listAlerts()
        });
      }

      if (method === 'GET' && pathname === '/api/patrol/tasks') {
        return sendJson(res, 200, {
          ok: true,
          advisoryOnly: true,
          autoDisposition: false,
          revision: store.getRevision(),
          stats: store.getStats(),
          tasks: store.listPatrolTasks().map(toPatrolTaskView)
        });
      }

      const singleAlertMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)$/);
      if (method === 'GET' && singleAlertMatch) {
        const alert = store.getAlert(singleAlertMatch[1]);
        if (!alert) {
          return sendJson(res, 404, { ok: false, error: 'Alert not found' });
        }
        return sendJson(res, 200, { ok: true, revision: store.getRevision(), alert });
      }

      const reviewMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/review$/);
      if (method === 'POST' && reviewMatch) {
        const alertId = reviewMatch[1];
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const current = store.getAlert(alertId);
        if (!current) return sendJson(res,404,{ok:false,error:'未找到原提示'});
        if (body.auto === true || body.humanConfirmed === false)
          return sendJson(res,403,{ok:false,error:'必须由人员确认'});
        if (current.reviewState === body.action || current.reviewState === 'dismissed' ||
          (current.reviewState !== 'pending_review' && body.action === 'confirmed_mediate') ||
          (current.reviewState === 'marked_false_positive' && body.action !== 'dismissed'))
          return sendJson(res,409,{ok:false,error:'状态已变更，请刷新查看当前进度'});
        try {
          const updated = store.reviewAlert(alertId, body.action, body.note || '');
          if (!updated) {
            return sendJson(res, 404, { ok: false, error: 'Alert not found' });
          }
          let board10 = null;
          if (body.action === 'confirmed_mediate' && body.pushToBoard10 === true) {
            board10 = await pushAlertToBoard10(updated, options.board10Url);
            store.recordBoard10Push(alertId, board10);
          }
          return sendJson(res, 200, { ok: true, revision: store.getRevision(), alert: updated, stats: store.getStats(), board10 });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      const dispatchMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/dispatch$/);
      if (method === 'POST' && dispatchMatch) {
        const alertId = dispatchMatch[1];
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const current = store.getAlert(alertId);
        if (!current) return sendJson(res,404,{ok:false,error:'未找到原提示'});
        if (body.auto === true || body.humanConfirmed === false)
          return sendJson(res,403,{ok:false,error:'必须由人员确认'});
        if (current.reviewState !== 'pending_review' || current.dispatchState !== 'none')
          return sendJson(res,409,{ok:false,error:'状态已变更，请刷新查看当前进度'});
        const updated = store.dispatchAlert(alertId, {
          unit: body.unit || '街面快反组-01',
          note: body.note || ''
        });
        if (!updated) {
          return sendJson(res, 404, { ok: false, error: 'Alert not found' });
        }
        let board10 = null;
        if (body.pushToBoard10 !== false) {
          board10 = await pushAlertToBoard10(updated, options.board10Url);
          store.recordBoard10Push(alertId, board10);
        }
        return sendJson(res, 200, {
          ok: true,
          revision: store.getRevision(),
          alert: updated,
          patrolTask: toPatrolTaskView(updated),
          stats: store.getStats(),
          board10
        });
      }

      const patrolMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/(?:patrol-report|field-feedback)$/);
      if (method === 'POST' && patrolMatch) {
        const alertId = patrolMatch[1];
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const current = store.getAlert(alertId);
        if (!current) return sendJson(res,404,{ok:false,error:'未找到原提示'});
        if (body.auto === true || body.humanConfirmed === false)
          return sendJson(res,403,{ok:false,error:'必须由人员确认'});
        if (current.dispatchState === body.status ||
          ['dismissed','marked_false_positive'].includes(current.reviewState) ||
          !(['dispatched','reinforcement_requested'].includes(current.dispatchState) ||
            (current.dispatchState === 'none' && body.status === 'false_alarm_performance')) ||
          (body.unit && current.dispatchedUnit && current.dispatchedUnit !== body.unit))
          return sendJson(res,409,{ok:false,error:'状态已变更，请刷新查看当前进度'});
        try {
          const updated = store.submitPatrolReport(alertId, {
            status: body.status,
            note: body.note || '',
            unit: body.unit || ''
          });
          if (!updated) {
            return sendJson(res, 404, { ok: false, error: 'Alert not found' });
          }
          let board10 = null;
          if (body.pushToBoard10 === true) {
            board10 = await pushAlertToBoard10(updated, options.board10Url);
            store.recordBoard10Push(alertId, board10);
          }
          return sendJson(res, 200, {
            ok: true,
            revision: store.getRevision(),
            alert: updated,
            patrolTask: toPatrolTaskView(updated),
            stats: store.getStats(),
            board10
          });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      const board10Match = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/push-board10$/);
      if (method === 'POST' && board10Match) {
        const alertId = board10Match[1];
        const alert = store.getAlert(alertId);
        if (!alert) {
          return sendJson(res, 404, { ok: false, error: 'Alert not found' });
        }
        const board10 = await pushAlertToBoard10(alert, options.board10Url);
        store.recordBoard10Push(alertId, board10);
        return sendJson(res, 200, {
          ok: true,
          revision: store.getRevision(),
          alert,
          board10
        });
      }

      if (method === 'POST' && pathname === '/api/alerts/reset') {
        store.resetAlerts();
        return sendJson(res, 200, { ok: true, revision: store.getRevision(), stats: store.getStats(), alerts: [] });
      }

      // Static routes
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        if (pathname === '/' && (urlObj.searchParams.has('patrol.html') || urlObj.searchParams.get('role') === 'patrol' || urlObj.searchParams.get('view') === 'patrol')) {
          return serveStaticFile(res, path.join(PUBLIC_DIR, 'patrol.html'));
        }
        if (pathname === '/' && urlObj.searchParams.get('view') === 'split') {
          return serveStaticFile(res, path.join(PUBLIC_DIR, 'split.html'));
        }
        return serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'));
      }
      if (method === 'GET' && (pathname === '/patrol.html' || pathname === '/split.html' || pathname === '/qr.js' || pathname === '/styles.css' || pathname === '/app.js' || pathname === '/ui-theme.js' || pathname === '/ui-theme.css' || pathname === '/live-synth.js' || pathname === '/live-synth.css')) {
        return serveStaticFile(res, path.join(PUBLIC_DIR, pathname.slice(1)));
      }
      if (method === 'GET' && pathname.startsWith('/public/')) {
        const target = safeResolveUnder(PUBLIC_DIR, pathname.slice('/public/'.length));
        return serveStaticFile(res, target);
      }
      if (method === 'GET' && pathname.startsWith('/samples/')) {
        const target = safeResolveUnder(SAMPLES_DIR, pathname.slice('/samples/'.length));
        return serveStaticFile(res, target);
      }
      if (method === 'GET' && pathname.startsWith('/uploads/')) {
        const target = safeResolveUnder(store.uploadsDir, pathname.slice('/uploads/'.length));
        return serveStaticFile(res, target);
      }

      return sendJson(res, 404, { ok: false, error: `Route not found: ${method} ${pathname}` });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: String(err.message || err) });
    }
  });

  return {
    server,
    ready,
    engine,
    store,
    close: () => new Promise((resolve) => {
      engine.shutdown();
      server.close(() => resolve());
    })
  };
}

// Direct CLI execution
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 8804);
  const host = process.env.HOST || '0.0.0.0';
  const ctx = await createServerContext({ serveWhilePreparing: true });
  ctx.server.listen(port, host, () => {
    const status = ctx.engine.getStatus();
    console.log(`[SAIG #04 激烈肢体冲突识别] 在线模拟服务已启动: http://${host}:${port}`);
    console.log(`  推理引擎: ${status.mode} (${status.requestClass}) | 人脸API: 禁用 | 仅作冲突提示待人工复核`);
  });

  const graceful = async () => {
    await ctx.close();
    process.exit(0);
  };
  process.on('SIGINT', graceful);
  process.on('SIGTERM', graceful);
  await ctx.ready;
}
