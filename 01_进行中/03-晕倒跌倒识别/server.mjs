import { readApiBody, parseJson } from './lib/synthetic-input.mjs';
import { judgeSynthetic } from './lib/synthetic-judge.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { VisionEngine } from './lib/vision-engine.mjs';
import { AlertStore } from './lib/store.mjs';
import { evaluateSequence } from './lib/sequence-evaluator.mjs';
import { runLiveSynth as runLiveSynth03 } from './lib/live-synth.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
const SAMPLES_DIR = path.join(ROOT, 'samples');
const MANIFEST_PATH = path.join(SAMPLES_DIR, 'manifest.json');
const BOARD10_INGEST_URL = process.env.BOARD10_URL || 'http://127.0.0.1:8810/api/alerts/ingest';

function isPrivateIpv4(ip) {
  if (!ip) return false;
  if (ip.startsWith('192.168.') || ip.startsWith('10.')) return true;
  const m = ip.match(/^172\.(\d+)\./);
  return Boolean(m && Number(m[1]) >= 16 && Number(m[1]) <= 31);
}

function getLanInfo(server, req) {
  const addr = server.address();
  const port = (addr && typeof addr === 'object' && addr.port)
    ? addr.port
    : (Number(String(req?.headers?.host || '').split(':')[1]) || Number(process.env.PORT) || 8803);
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const list of Object.values(ifaces)) {
    for (const item of list || []) {
      if (item && item.family === 'IPv4' && !item.internal) {
        candidates.push(item.address);
      }
    }
  }
  candidates.sort((a, b) => (isPrivateIpv4(b) ? 1 : 0) - (isPrivateIpv4(a) ? 1 : 0));
  const lanIp = addr?.address === '127.0.0.1' ? '127.0.0.1' : candidates[0] || '127.0.0.1';
  const lanUrl = `http://${lanIp}:${port}/`;
  return {
    lanIp,
    port,
    lanUrl,
    patrolLanUrl: `http://${lanIp}:${port}/patrol.html`,
    splitLanUrl: `http://${lanIp}:${port}/split.html`
  };
}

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
    'X-Face-Recognition': 'disabled'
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
    'Cache-Control': filePath.startsWith(SAMPLES_DIR + path.sep) ? 'public, max-age=300' : 'no-store',
    'X-Content-Type-Options': 'nosniff'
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
  fs.writeFileSync(fullPath, buf, { mode: 0o600 });
  return { id, fullPath, url: `/uploads/${id}` };
}

export async function createServerContext(options = {}) {
  const dataDir = options.dataDir || path.join(ROOT, 'data');
  const engine = new VisionEngine(options.engineOptions || {});
  const store = new AlertStore(dataDir);
  const manifest = loadManifest();

  // Warm up Apple Vision worker on startup so live single-image inference is <50ms
  const firstSample = manifest.samples?.[0]?.relativePath
    ? path.join(ROOT, manifest.samples[0].relativePath)
    : null;
  await engine.warmup(firstSample);

  // Seed initial demo alerts from SEQ-01 and SEQ-04 on fresh data directory
  if (!store.state.seeded && store.state.alerts.length === 0 && manifest.sequences?.length) {
    const seedSeqIds = ['SEQ-01', 'SEQ-04'];
    for (const seqId of seedSeqIds) {
      const seq = manifest.sequences.find(s => s.id === seqId);
      if (!seq) continue;
      const evalRes = await evaluateSequence({
        engine,
        sequenceId: seq.id,
        sequenceName: seq.name,
        cameraId: seq.cameraId,
        cameraLocation: seq.cameraLocation,
        durationThresholdSec: store.getConfig().durationThresholdSec,
        frames: seq.frames.map(f => ({
          ...f,
          absPath: path.join(ROOT, f.relativePath)
        }))
      });
      if (evalRes.alertTriggered && evalRes.triggerInfo) {
        store.createAlert({
          cameraId: seq.cameraId,
          cameraLocation: seq.cameraLocation,
          durationSec: evalRes.triggerInfo.continuousFallSec,
          thresholdSec: evalRes.durationThresholdSec,
          snapshotUrl: `/${evalRes.triggerInfo.snapshotPath}`,
          sourceType: 'sequence_monitor',
          sequenceId: seq.id,
          detection: evalRes.triggerInfo.detection
        });
      }
    }
    store.markSeeded();
  }

  let cachedBenchmark = null;
  const sseClients = new Set();

  function broadcastSse(eventName, payload) {
    const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const clientRes of sseClients) {
      try {
        clientRes.write(msg);
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }

  const sseHeartbeat = setInterval(() => {
    for (const clientRes of sseClients) {
      try {
        clientRes.write(': ping\n\n');
      } catch {
        sseClients.delete(clientRes);
      }
    }
  }, 20000);
  if (typeof sseHeartbeat.unref === 'function') sseHeartbeat.unref();

  const server = http.createServer(async (req, res) => {
    try {
      const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
      const pathname = decodeURIComponent(urlObj.pathname);
      const method = (req.method || 'GET').toUpperCase();

      if (req.method === 'POST' && ['/api/ai/judge', '/api/upload', '/api/test'].includes(pathname)) {
        try {
          const raw = await readApiBody(req, res);
          if (pathname !== '/api/ai/judge') return sendJson(res, 404, { ok: false, error: '接口不存在' });
          if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
            throw Object.assign(new Error('仅接受 JSON'), { status: 415 });
          }
          const payload = parseJson(raw);
          const verdict = await judgeSynthetic(payload, '03', '疑似跌倒提示', { fallScore: ['跌倒评分', 0.7], duration: ['持续倒地', store.getConfig().durationThresholdSec], confidence: ['置信度', 0.75] });
          return sendJson(res, 200, verdict);
        } catch (err) {
          return sendJson(res, err.status || 500, { ok: false, error: err.message });
        }
      }

      // Health endpoint
      if (method === 'GET' && pathname === '/api/health') {
        const curManifest = loadManifest();
        const lan = getLanInfo(server, req);
        return sendJson(res, 200, {
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET), syntheticOnly: !engine.photos, ok: true,
          service: 'SAIG-2026-Order03-FallDetection',
          displayNotice: '平安街区 · 公开模拟版 · 仅使用合成样例',
          offlineOnly: true,
          faceRecognitionDisabled: true,
          faceApiUsed: false,
          advisoryOnly: true,
          autoDisposition: false,
          lanIp: lan.lanIp,
          lanUrl: lan.lanUrl,
          patrolLanUrl: lan.patrolLanUrl,
          splitLanUrl: lan.splitLanUrl,
          board10Target: BOARD10_INGEST_URL,
          engine: engine.getStatus(),
          config: store.getConfig(),
          dataset: {
            sampleCount: curManifest.sampleCount || 0,
            fallCount: curManifest.fallCount || 0,
            normalCount: curManifest.normalCount || 0,
            sequenceCount: curManifest.sequenceCount || 0
          },
          alertStats: store.getStats(),
          timestamp: new Date().toISOString()
        });
      }

      // Real-time SSE stream for command desk <-> street patrol phone sync
      if (method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Offline-Only': 'true'
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, stats: store.getStats(), alerts: store.listAlerts() })}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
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

      // Full dataset self-test benchmark
      if ((method === 'POST' || method === 'GET') && pathname === '/api/benchmark') {
        if (method === 'GET' && cachedBenchmark) {
          return sendJson(res, 200, cachedBenchmark);
        }
        const curManifest = loadManifest();
        const items = [];
        let tp = 0, fn = 0, fp = 0, tn = 0;
        let totalMs = 0, maxMs = 0;

        for (const sample of curManifest.samples || []) {
          const absPath = path.join(ROOT, sample.relativePath);
          const result = await engine.analyzeImage(absPath);
          const predictedFall = Boolean(result.isFallSuspected);
          const expectedFall = Boolean(sample.expectedFall);
          const correct = predictedFall === expectedFall;

          if (expectedFall && predictedFall) tp++;
          else if (expectedFall && !predictedFall) fn++;
          else if (!expectedFall && predictedFall) fp++;
          else tn++;

          totalMs += result.inferenceMs || 0;
          if ((result.inferenceMs || 0) > maxMs) maxMs = result.inferenceMs || 0;

          items.push({
            id: sample.id,
            title: sample.title,
            category: sample.category,
            cameraLocation: sample.cameraLocation,
            imageUrl: `/${sample.relativePath}`,
            expectedFall,
            predictedFall,
            correct,
            inferenceMs: result.inferenceMs,
            engine: result.engine,
            postureClass: result.primaryPostureClass,
            postureLabel: result.primaryPostureLabel,
            metrics: result.persons?.[0]?.metrics || null,
            bbox: result.persons?.[0]?.bbox || null,
            keypoints: result.persons?.[0]?.keypoints || []
          });
        }

        const fallTotal = tp + fn;
        const normalTotal = fp + tn;
        const recallPct = fallTotal > 0 ? Number(((tp / fallTotal) * 100).toFixed(2)) : 0;
        const fprPct = normalTotal > 0 ? Number(((fp / normalTotal) * 100).toFixed(2)) : 0;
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
            fallSamples: fallTotal,
            normalSamples: normalTotal,
            tp, fn, fp, tn,
            recallPct,
            falsePositiveRatePct: fprPct,
            accuracyPct,
            avgInferenceMs,
            maxInferenceMs: Number(maxMs.toFixed(2)),
            meetsRecallTarget85: recallPct >= 85,
            meetsFprTarget10: fprPct <= 10,
            meetsLatencyTarget1000ms: maxMs <= 1000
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
          const result = await runLiveSynth03(body, { thresholdSec: store.getConfig().durationThresholdSec });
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
        let sourceType = 'live_upload';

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

        const analysis = await engine.analyzeImage(absPath);
        const cfg = store.getConfig();
        const thresholdSec = Number(body.durationThresholdSec ?? cfg.durationThresholdSec);
        const simulatedDurationSec = !analysis.photoInput && body.simulateDurationSec !== undefined ? Number(body.simulateDurationSec) : null;
        const cameraLocation = body.cameraLocation || '黎黄陂路北口-CAM02（导师现场测试）';
        const cameraId = body.cameraId || 'CAM-LIVE-01';

        let emittedAlert = null;
        if (analysis.isFallSuspected && simulatedDurationSec !== null && simulatedDurationSec > thresholdSec && body.emitAlert !== false) {
          emittedAlert = store.createAlert({
            cameraId,
            cameraLocation,
            durationSec: simulatedDurationSec,
            thresholdSec,
            snapshotUrl,
            sourceType,
            detection: analysis
          });
          broadcastSse('alert_created', { alert: emittedAlert, stats: store.getStats() });
        }

        return sendJson(res, 200, {
          ok: analysis.ok,
          snapshotUrl,
          cameraLocation,
          durationThresholdSec: thresholdSec,
          simulatedDurationSec,
          wouldTriggerAlert: Boolean(analysis.isFallSuspected && simulatedDurationSec !== null && simulatedDurationSec > thresholdSec),
          emittedAlert,
          advisoryDisclaimer: '识别结果仅作「救助提醒 · 待人工复核」，系统不自动定性、不自动处置',
          analysis
        });
      }

      // Evaluate a built-in sequence by ID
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
        const thresholdSec = body.durationThresholdSec ?? store.getConfig().durationThresholdSec;

        const evalRes = await evaluateSequence({
          engine,
          sequenceId: seq.id,
          sequenceName: seq.name,
          cameraId: seq.cameraId,
          cameraLocation: seq.cameraLocation,
          durationThresholdSec: thresholdSec,
          frames: seq.frames.map(f => ({
            ...f,
            absPath: path.join(ROOT, f.relativePath)
          }))
        });

        let createdAlert = null;
        if (body.emitAlert && evalRes.alertTriggered && evalRes.triggerInfo) {
          createdAlert = store.createAlert({
            cameraId: seq.cameraId,
            cameraLocation: seq.cameraLocation,
            durationSec: evalRes.triggerInfo.continuousFallSec,
            thresholdSec: evalRes.durationThresholdSec,
            snapshotUrl: `/${evalRes.triggerInfo.snapshotPath}`,
            sourceType: 'sequence_monitor',
            sequenceId: seq.id,
            detection: evalRes.triggerInfo.detection
          });
          broadcastSse('alert_created', { alert: createdAlert, stats: store.getStats() });
        }

        return sendJson(res, 200, {
          ...evalRes,
          createdAlert
        });
      }

      // Evaluate a custom temporal sequence via REST API
      if (method === 'POST' && pathname === '/api/sequences/evaluate') {
        const raw = await readBody(req, (engine.photos ? 64 : 20) * 1024 * 1024);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        if (!Array.isArray(body.frames) || body.frames.length === 0) {
          return sendJson(res, 400, { ok: false, error: 'frames array is required' });
        }
        const resolvedFrames = [];
        for (let i = 0; i < body.frames.length; i++) {
          const f = body.frames[i];
          if (f.samplePath) {
            const clean = String(f.samplePath).replace(/^\/+/, '').replace(/^samples\//, '');
            const absPath = safeResolveUnder(SAMPLES_DIR, clean);
            if (!absPath || !fs.existsSync(absPath)) {
              return sendJson(res, 400, { ok: false, error: `Invalid samplePath at frame ${i}` });
            }
            resolvedFrames.push({
              tSec: Number(f.tSec ?? i * 3),
              note: f.note || `T=${f.tSec ?? i * 3}s`,
              absPath,
              relativePath: `samples/${path.relative(SAMPLES_DIR, absPath).split(path.sep).join('/')}`
            });
          } else {
            return sendJson(res, 400, { ok: false, error: `Frame ${i} requires samplePath or imageBase64` });
          }
        }

        const thresholdSec = body.durationThresholdSec ?? store.getConfig().durationThresholdSec;
        const evalRes = await evaluateSequence({
          engine,
          sequenceId: body.sequenceId || 'SEQ-CUSTOM',
          sequenceName: body.sequenceName || '自定义连续帧倒地验证',
          cameraId: body.cameraId || 'CAM-CUSTOM-01',
          cameraLocation: body.cameraLocation || '黎黄陂路北口-CAM02',
          durationThresholdSec: thresholdSec,
          frames: resolvedFrames
        });

        let createdAlert = null;
        if (body.emitAlert && evalRes.alertTriggered && evalRes.triggerInfo) {
          const snap = evalRes.triggerInfo.snapshotPath?.startsWith('/')
            ? evalRes.triggerInfo.snapshotPath
            : `/${evalRes.triggerInfo.snapshotPath}`;
          createdAlert = store.createAlert({
            cameraId: evalRes.cameraId,
            cameraLocation: evalRes.cameraLocation,
            durationSec: evalRes.triggerInfo.continuousFallSec,
            thresholdSec: evalRes.durationThresholdSec,
            snapshotUrl: snap,
            sourceType: 'custom_sequence',
            sequenceId: evalRes.sequenceId,
            detection: evalRes.triggerInfo.detection
          });
        }

        return sendJson(res, 200, { ...evalRes, createdAlert });
      }

      // Alerts list & human review endpoints
      if (method === 'GET' && pathname === '/api/alerts') {
        return sendJson(res, 200, {
          ok: true,
          advisoryOnly: true,
          autoDisposition: false,
          stats: store.getStats(),
          alerts: store.listAlerts()
        });
      }

      if (method === 'GET' && pathname === '/api/patrol/tasks') {
        const all = store.listAlerts();
        return sendJson(res, 200, {
          ok: true,
          advisoryOnly: true,
          autoDisposition: false,
          stats: store.getStats(),
          dispatchedTasks: all.filter(a => a.reviewState === 'confirmed_dispatch' && ['dispatched','arrived'].includes(a.dispatchState)),
          completedTasks: all.filter(a => a.dispatchState === 'rescued_120' || a.dispatchState === 'verified_safe'),
          pendingTasks: all.filter(a => a.reviewState === 'pending_review'),
          alerts: all
        });
      }

      const reviewMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/review$/);
      if (method === 'POST' && reviewMatch) {
        const alertId = reviewMatch[1];
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const current = store.getAlertById(alertId);
        if (!current) return sendJson(res,404,{ok:false,error:'未找到原提示'});
        if (body.auto === true || body.humanConfirmed === false)
          return sendJson(res,403,{ok:false,error:'必须由人员确认'});
        if (current.reviewState === body.action || current.reviewState === 'dismissed' ||
          (current.reviewState !== 'pending_review' && body.action === 'confirmed_dispatch') ||
          (current.reviewState === 'marked_normal' && body.action !== 'dismissed'))
          return sendJson(res,409,{ok:false,error:'状态已变更，请刷新查看当前进度'});
        try {
          const updated = store.reviewAlert(alertId, body.action, body.note || '', {
            patrolUnit: body.patrolUnit
          });
          if (!updated) {
            return sendJson(res, 404, { ok: false, error: 'Alert not found' });
          }
          const stats = store.getStats();
          broadcastSse(body.action === 'confirmed_dispatch' ? 'dispatch' : 'alert_updated', { alert: updated, stats });
          return sendJson(res, 200, { ok: true, alert: updated, stats });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      const dispatchMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/dispatch$/);
      if (method === 'POST' && dispatchMatch) {
        const alertId = dispatchMatch[1];
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const current = store.getAlertById(alertId);
        if (!current) return sendJson(res,404,{ok:false,error:'未找到原提示'});
        if (body.auto === true || body.humanConfirmed === false)
          return sendJson(res,403,{ok:false,error:'必须由人员确认'});
        if (current.reviewState !== 'pending_review' || current.dispatchState !== 'none')
          return sendJson(res,409,{ok:false,error:'状态已变更，请刷新查看当前进度'});
        const updated = store.dispatchAlert(alertId, {
          patrolUnit: body.patrolUnit || '街面救助小组-A1',
          note: body.note || ''
        });
        if (!updated) {
          return sendJson(res, 404, { ok: false, error: 'Alert not found' });
        }
        const stats = store.getStats();
        broadcastSse('dispatch', { alert: updated, stats });
        return sendJson(res, 200, { ok: true, alert: updated, stats });
      }

      const feedbackMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/field-feedback$/);
      if (method === 'POST' && feedbackMatch) {
        const alertId = feedbackMatch[1];
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const current = store.getAlertById(alertId);
        if (!current) return sendJson(res,404,{ok:false,error:'未找到原提示'});
        if (body.auto === true || body.humanConfirmed === false)
          return sendJson(res,403,{ok:false,error:'必须由人员确认'});
        if (current.reviewState !== 'confirmed_dispatch' ||
          !['dispatched','arrived'].includes(current.dispatchState) || body.stage === current.dispatchState ||
          (body.patrolUnit && current.patrolUnit && current.patrolUnit !== body.patrolUnit))
          return sendJson(res,409,{ok:false,error:'状态已变更，请刷新查看当前进度'});
        try {
          const updated = store.submitFieldFeedback(alertId, {
            stage: body.stage,
            note: body.note || '',
            patrolUnit: body.patrolUnit || ''
          });
          if (!updated) {
            return sendJson(res, 404, { ok: false, error: 'Alert not found' });
          }
          const stats = store.getStats();
          broadcastSse('field_feedback', { alert: updated, stats });
          return sendJson(res, 200, { ok: true, alert: updated, stats });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message });
        }
      }

      const pushBoardMatch = pathname.match(/^\/api\/alerts\/([A-Za-z0-9_-]+)\/(?:push-board10|report)$/);
      if (method === 'POST' && pushBoardMatch) {
        const alertId = pushBoardMatch[1];
        const alertItem = store.getAlertById(alertId);
        if (!alertItem) {
          return sendJson(res, 404, { ok: false, error: 'Alert not found' });
        }
        const raw = await readBody(req);
        const body = raw.length ? JSON.parse(raw.toString('utf8')) : {};
        const targetUrl = BOARD10_INGEST_URL;
        if (!['sequence_monitor','sample_test'].includes(alertItem.sourceType))
          return sendJson(res, 403, {ok:false,error:'仅内置合成样例可上报'});
        const payload = {
          syntheticOnly:true, sourceOrder:'#03', categoryCode:'#03', sourceModule:'倒地救助提醒',
          externalId:alertItem.id, pointName:alertItem.cameraLocation.replace(/-CAM\d+$/i,''),
          cameraCode:alertItem.cameraId, severity:'high',
          summary:`持续低姿 ${alertItem.durationSec} 秒，超过 ${alertItem.thresholdSec} 秒提示线。请先核实是否需要帮助。`
        };

        let delivered = false;
        let status = 'queued_offline';
        let message = '未检测到在线 #10 看板节点，已写入在线模拟联调队列（不影响本端闭环）';
        try {
          if (!/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//.test(targetUrl)) throw Error('仅限本机看板');
          const resp = await fetch(targetUrl, {
            redirect:'error',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(1200)
          });
          if (resp.ok && (await resp.json().catch(()=>null))?.ok === true) {
            delivered = true;
            status = 'pushed';
            message = '已实时上报至 #10 预警看板';
          } else {
            message = `#10 看板返回 ${resp.status}，已转入在线模拟联调队列`;
          }
        } catch {
          // Graceful local fallback when #10 is not running
        }

        const outboxPath = path.join(dataDir, 'board10-outbox.json');
        let outbox = [];
        try {
          if (fs.existsSync(outboxPath)) outbox = JSON.parse(fs.readFileSync(outboxPath, 'utf8'));
        } catch {}
        if (!Array.isArray(outbox)) outbox = [];
        outbox = outbox.filter(v => v.payload?.externalId !== payload.externalId);
        outbox.unshift({
          pushedAt: new Date().toISOString(),
          delivered,
          status,
          targetUrl,
          payload
        });
        fs.writeFileSync(outboxPath, JSON.stringify(outbox.slice(0, 50), null, 2), 'utf8');

        const updated = store.recordBoard10Push(alertId, { delivered, status, targetUrl, message });
        const stats = store.getStats();
        broadcastSse('board10_pushed', { alert: updated, stats });
        return sendJson(res, 200, { ok: true, delivered, status, message, alert: updated, stats, payload });
      }

      if (method === 'POST' && pathname === '/api/alerts/reset') {
        store.resetAlerts();
        broadcastSse('reset', { stats: store.getStats(), alerts: [] });
        return sendJson(res, 200, { ok: true, stats: store.getStats(), alerts: [] });
      }

      // Static routes (support ?patrol.html / ?role=patrol for dual-viewport mobile QA)
      if (method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
        const isPatrolQuery = urlObj.search === '?patrol.html'
          || urlObj.searchParams.has('patrol.html')
          || urlObj.searchParams.get('role') === 'patrol';
        return serveStaticFile(res, path.join(PUBLIC_DIR, isPatrolQuery ? 'patrol.html' : 'index.html'));
      }
      if (method === 'GET' && ['/patrol.html', '/split.html', '/qr.js', '/dual-shell.css', '/app.js', '/styles.css', '/ui-theme.js', '/ui-theme.css', '/patrol.js', '/split.js', '/live-synth.js', '/live-synth.css'].includes(pathname)) {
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
      return sendJson(res, err.status || 500, { ok: false, error: err.status ? err.message : '本机处理未完成，请检查输入后重试。' });
    }
  });

  return {
    server,
    engine,
    store,
    close: () => new Promise((resolve) => {
      clearInterval(sseHeartbeat);
      for (const clientRes of sseClients) {
        try { clientRes.end(); } catch {}
      }
      sseClients.clear();
      engine.shutdown();
      server.close(() => resolve());
    })
  };
}

// Direct CLI execution
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 8803);
  const ctx = await createServerContext();
  const host = ctx.engine.photos ? '127.0.0.1' : process.env.HOST || '0.0.0.0';
  ctx.server.listen(port, host, () => {
    const status = ctx.engine.getStatus();
    const lan = getLanInfo(ctx.server);
    console.log(`[SAIG #03 有人晕倒、跌倒识别] 在线模拟服务已启动: http://${host}:${port}`);
    console.log(`  本机指挥台: http://127.0.0.1:${port}/ | 双端同屏: http://127.0.0.1:${port}/split.html`);
    console.log(`  局域网救助手机端: ${lan.patrolLanUrl}`);
    console.log(`  推理引擎: ${status.mode} (${status.requestClass}) | 人脸API: 禁用 | 仅作救助提醒待人工复核`);
  });

  const graceful = async () => {
    await ctx.close();
    process.exit(0);
  };
  process.on('SIGINT', graceful);
  process.on('SIGTERM', graceful);
}
