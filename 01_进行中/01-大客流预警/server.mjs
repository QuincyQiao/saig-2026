import { readApiBody, parseJson } from './lib/synthetic-input.mjs';
import { judgeSynthetic } from './lib/synthetic-judge.mjs';
// 平安街区 · 大客流风险提示看板 —— 在线模拟服务（Node.js v22 ESM，零外部依赖）
// 启动：PORT=8801 node server.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Service, SAMPLES_DIR } from './lib/service.mjs';
import { runLiveSynth } from './lib/live-synth.mjs';
import { visionStatus, ROOT } from './lib/engine.mjs';
import { installOfflineGuard, offlineGuardInstalled, scanForFaceApi, CSP, assertNoIdentity, REVIEW_ACTIONS } from './lib/redline.mjs';
import { DEFAULT_THRESHOLDS, LEVELS, REVIEW_LABEL } from './public/js/core.mjs';

const PUBLIC_DIR = path.join(ROOT, 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
};
const MAX_BODY = 30 * 1024 * 1024;
const LIVE_SYNTH_MAX_BODY = 16384;

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}

function readBody(req, maxBytes = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const cl = Number(req.headers['content-length']);
    if (Number.isFinite(cl) && cl > maxBytes) {
      reject(Object.assign(new Error(maxBytes <= LIVE_SYNTH_MAX_BODY ? '请求体超过 16KB 上限' : '请求体过大（上限 30MB）'), { status: 413 }));
      req.resume();
      return;
    }
    let size = 0;
    let rejected = false;
    const chunks = [];
    req.on('data', (c) => {
      if (rejected) return;
      size += c.length;
      if (size > maxBytes) {
        rejected = true;
        reject(Object.assign(new Error(maxBytes <= LIVE_SYNTH_MAX_BODY ? '请求体超过 16KB 上限' : '请求体过大（上限 30MB）'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (rejected) return;
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(Object.assign(new Error('JSON 格式错误'), { status: 400 })); }
    });
    req.on('error', (err) => { if (!rejected) reject(err); });
  });
}

function serveFile(res, base, rel) {
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base + path.sep) && file !== base) return send(res, 403, { ok: false, error: '禁止访问' });
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, { ok: false, error: '未找到' });
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });
}

function pickLanIp() {
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const info of list || []) {
      if (info && info.family === 'IPv4' && !info.internal) return info.address;
    }
  }
  return '127.0.0.1';
}

export function createApp({ dataDir = process.env.DATA_DIR || path.join(ROOT, 'data') } = {}) {
  installOfflineGuard();
  const svc = new Service({ dataDir });

  const routes = [
    ['GET', /^\/api\/health$/, (m, b, url, req) => {
      const vs = visionStatus();
      const hdrHost = String(req?.headers?.host || '');
      const portMatch = hdrHost.match(/:(\d+)$/);
      const port = portMatch ? portMatch[1] : String(process.env.PORT || 8801);
      const lanIp = vs.photoModel ? '127.0.0.1' : pickLanIp();
      return {
        storage: 'sqlite', aiSocket: Boolean(process.env.SAIG_AI_SOCKET), syntheticOnly: !vs.photoModel, ok: true, service: '平安街区 · 大客流风险提示', version: '1.0.0', time: new Date().toISOString(),
        offline: true, offlineGuard: offlineGuardInstalled(), externalDependencies: 0,
        lanIp, lanUrl: `http://${lanIp}:${port}/`,
        vision: vs, label: REVIEW_LABEL, scope: '平安街区 · 公开模拟版 · 仅使用合成样例',
      };
    }],
    ['GET', /^\/api\/meta$/, () => ({ levels: LEVELS, defaultThresholds: DEFAULT_THRESHOLDS, reviewActions: REVIEW_ACTIONS, label: REVIEW_LABEL })],
    ['GET', /^\/api\/samples$/, () => ({
      note: svc.manifest.note, scope: svc.manifest.scope,
      items: svc.manifest.items.map(({ gtBoxes, gtTrackIds, ...rest }) => rest),
    })],
    ['GET', /^\/api\/samples\/([\w.-]+)\/truth$/, (m) => {
      const it = svc.manifest.items.find((i) => i.id === m[1] || i.file === m[1]);
      if (!it) throw Object.assign(new Error('未知样本'), { status: 404 });
      return { file: it.file, gtCount: it.gtCount, gtBoxes: it.gtBoxes, gtFlow: it.gtFlow || null };
    }],
    ['GET', /^\/api\/points$/, () => ({ points: svc.points })],
    ['GET', /^\/api\/points\/([\w-]+)$/, (m) => ({ point: svc.getPoint(m[1]), current: svc.recompute(m[1]), last: svc.last[m[1]] || null })],
    ['PUT', /^\/api\/points\/([\w-]+)$/, (m, b) => svc.updatePoint(m[1], b)],
    ['POST', /^\/api\/points\/([\w-]+)\/reset$/, (m, b) => svc.resetPoint(m[1], b)],
    ['POST', /^\/api\/demo\/reset$/, () => svc.resetDemo()],
    ['GET', /^\/api\/thresholds$/, () => ({ thresholds: svc.thresholds, defaults: DEFAULT_THRESHOLDS })],
    ['PUT', /^\/api\/thresholds$/, (m, b) => svc.setThresholds(b.thresholds || b)],
    ['POST', /^\/api\/detect$/, async (m, b) => assertNoIdentity((await svc.detect(b)).det)],
    ['POST', /^\/api\/analyze$/, (m, b) => svc.analyze(b)],
    ['POST', /^\/api\/live-synth$/, (m, b) => runLiveSynth(b, svc)],
    ['GET', /^\/api\/trend\/([\w-]+)$/, (m) => svc.trend(m[1])],
    ['GET', /^\/api\/series\/([\w-]+)$/, (m) => { svc.getPoint(m[1]); return { series: svc.series[m[1]] || [] }; }],
    ['GET', /^\/api\/alerts$/, () => ({ alerts: [...svc.alerts].reverse(), label: REVIEW_LABEL })],
    ['POST', /^\/api\/alerts\/([\w-]+)\/review$/, (m, b) => svc.review(m[1], b)],
    ['POST', /^\/api\/alerts\/([\w-]+)\/dispatch$/, (m, b) => svc.dispatch(m[1], b)],
    ['POST', /^\/api\/alerts\/([\w-]+)\/field-feedback$/, (m, b) => svc.fieldFeedback(m[1], b)],
    ['GET', /^\/api\/dispatches$/, () => ({ dispatches: [...svc.dispatches].reverse(), alerts: [...svc.alerts].reverse(), label: REVIEW_LABEL })],
    ['GET', /^\/api\/patrol$/, () => svc.patrolState()],
    ['GET', /^\/api\/ledger$/, () => ({ ledger: [...svc.ledger].reverse(), note: '处置台账仅记录值班人员人工操作；系统不自动处置' })],
    ['GET', /^\/api\/accuracy$/, (m, b, url) => svc.accuracy({ engine: url.searchParams.get('engine') || 'auto' })],
    ['GET', /^\/api\/redline$/, () => {
      const faceHits = scanForFaceApi(ROOT);
      return {
        faceApiHits: faceHits, faceApiClean: faceHits.length === 0,
        identityOutput: '检测结果白名单仅含匿名编号 P001… 与归一化人体框；出现身份/人脸字段即拒绝输出',
        reviewOnly: `所有结果标注「${REVIEW_LABEL}」，autoDisposition=false；台账仅由人工点击写入`,
        offline: { guard: offlineGuardInstalled(), csp: CSP, externalDependencies: 0 },
        syntheticOnly: '内置样本全部程序化合成，画面显式标识 + PNG 元数据隐式标识',
      };
    }],
  ];

  const server = http.createServer(async (req, res) => {
    res.setHeader('content-security-policy', CSP);
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('referrer-policy', 'no-referrer');
    const url = new URL(req.url, 'http://localhost');
    const p = decodeURIComponent(url.pathname);
    try {
      if (req.method === 'POST' && ['/api/ai/judge', '/api/upload', '/api/test'].includes(p)) {
        try {
          const raw = await readApiBody(req, res);
          if (p !== '/api/ai/judge') return send(res, 404, { ok: false, error: '接口不存在' });
          if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
            throw Object.assign(new Error('仅接受 JSON'), { status: 415 });
          }
          const payload = parseJson(raw);
          const verdict = await judgeSynthetic(payload, '01', '大客流预警', { count: ['人数', svc.thresholds.red.count], density: ['密度', svc.thresholds.red.density] });
          return send(res, 200, verdict);
        } catch (err) {
          return send(res, err.status || 500, { ok: false, error: err.message });
        }
      }

      if (p.startsWith('/api/')) {
        for (const [method, re, fn] of routes) {
          const m = p.match(re);
          if (!m) continue;
          if (req.method !== method) continue;
          const body = method === 'GET' ? {} : await readBody(req, p === '/api/live-synth' ? LIVE_SYNTH_MAX_BODY : MAX_BODY);
          const out = await fn(m, body, url, req);
          return send(res, 200, out);
        }
        return send(res, 404, { ok: false, error: '接口不存在' });
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { ok: false, error: '不支持的方法' });
      if (p === '/' && (url.search === '?patrol.html' || url.searchParams.get('role') === 'patrol')) {
        return serveFile(res, PUBLIC_DIR, 'patrol.html');
      }
      if (p === '/' || p === '/index.html') return serveFile(res, PUBLIC_DIR, 'index.html');
      if (p.startsWith('/samples/')) return serveFile(res, SAMPLES_DIR, p.slice('/samples/'.length));
      return serveFile(res, PUBLIC_DIR, p.slice(1));
    } catch (e) {
      const status = e.status || 500;
      send(res, status, { ok: false, error: e.message, code: e.code || undefined });
    }
  });
  return { server, svc };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 8801);
  const host = visionStatus().photoModel ? '127.0.0.1' : process.env.HOST || '0.0.0.0';
  const { server } = createApp();
  server.listen(port, host, () => {
    const vs = visionStatus();
    const lanIp = vs.photoModel ? '127.0.0.1' : pickLanIp();
    console.log(`[平安街区·大客流风险提示] http://${host === '0.0.0.0' ? 'localhost' : host}:${port} (LAN: http://${lanIp}:${port})`);
    console.log(`[引擎] ${vs.available ? 'Apple Vision 就绪' : `Apple Vision 不可用：${vs.reason}`}`);
    console.log('[红线] 不做人脸识别 · 只作风险提示待人工复核 · 在线模拟');
  });
}
