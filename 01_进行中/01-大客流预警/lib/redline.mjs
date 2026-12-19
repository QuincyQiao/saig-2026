// 红线硬拦截：①不做人脸/身份 ②只提示、人工复核、不自动处置 ③在线模拟
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';

// —— 红线 1：人脸/身份相关接口（关键字拆分书写，避免本文件被自身扫描命中）——
const F = 'Face';
export const FACE_API_PATTERNS = [
  new RegExp(`VNDetect${F}`), new RegExp(`VN${F}`), new RegExp(`${F}Observation`), new RegExp(`${F}Landmark`),
  new RegExp(`${F}CaptureQuality`), new RegExp(`CIDetectorType${F}`), new RegExp(`${F}Detector\\b`),
  new RegExp(`${F.toLowerCase()}-api`), new RegExp(`detect${F}s?\\(`), new RegExp(`${F.toLowerCase()}_recognition`),
];

/** 静态扫描源码目录，返回人脸 API 命中列表（应为空） */
export function scanForFaceApi(root, dirs = ['vision', 'lib', 'public', 'tools'], files = ['server.mjs']) {
  const hits = [];
  const exts = new Set(['.swift', '.mjs', '.js', '.html', '.css', '.sh', '.json']);
  const visit = (p) => {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) { for (const f of fs.readdirSync(p)) visit(path.join(p, f)); return; }
    if (!exts.has(path.extname(p))) return;
    const text = fs.readFileSync(p, 'utf8');
    text.split('\n').forEach((line, i) => {
      for (const re of FACE_API_PATTERNS) if (re.test(line)) hits.push({ file: path.relative(root, p), line: i + 1, pattern: re.source });
    });
  };
  dirs.forEach((d) => visit(path.join(root, d)));
  files.forEach((f) => visit(path.join(root, f)));
  return hits;
}

/** 任何字段名命中即视为“身份信息”输出，硬拦截 */
const IDENTITY_KEY = new RegExp(
  `^(.*${F.toLowerCase()}.*|.*${F}.*|identity.*|idcard|idnumber|personname|realname|landmarks?|biometric.*|phone|mobile|plate|身份.*|姓名|证件.*)$`, 'i');

export class RedlineError extends Error {
  constructor(msg, code = 'REDLINE') { super(msg); this.code = code; this.status = 403; }
}

/** 递归检查输出对象，出现身份类字段直接抛错（拒绝输出） */
export function assertNoIdentity(obj, at = '$') {
  if (Array.isArray(obj)) { obj.forEach((v, i) => assertNoIdentity(v, `${at}[${i}]`)); return obj; }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (IDENTITY_KEY.test(k)) throw new RedlineError(`红线拦截：输出中出现身份/人脸类字段 ${at}.${k}，已拒绝输出`);
      assertNoIdentity(v, `${at}.${k}`);
    }
  }
  return obj;
}

/** 检测结果白名单清洗：只保留匿名编号 + 归一化人体框 + 置信度 */
export function sanitizeBoxes(boxes = []) {
  const clamp = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  return boxes
    .filter((b) => b && Number.isFinite(+b.x) && Number.isFinite(+b.y) && +b.w > 0 && +b.h > 0)
    .map((b, i) => ({
      id: `P${String(i + 1).padStart(3, '0')}`,
      x: +clamp(b.x).toFixed(4), y: +clamp(b.y).toFixed(4), w: +clamp(b.w).toFixed(4), h: +clamp(b.h).toFixed(4),
      confidence: +clamp(b.confidence ?? 1).toFixed(3),
      ...(b.manual ? { manual: true } : {}),
    }));
}

// —— 红线 2：只提示、人工复核 ——
export const REVIEW_STATUS = { pending: 'pending_review', confirmed: 'confirmed_by_human', falsePositive: 'false_positive', dismissed: 'dismissed' };
export const REVIEW_ACTIONS = {
  confirm: { text: '人工复核确认', status: REVIEW_STATUS.confirmed },
  false_positive: { text: '标注误报', status: REVIEW_STATUS.falsePositive },
  dismiss: { text: '解除提示', status: REVIEW_STATUS.dismissed },
};
/** 系统绝不执行的自动处置类动作（出现即 403） */
export const FORBIDDEN_AUTO_ACTIONS = /^(auto.*|dispatch.*|notify.*|alarm.*|block.*|lock.*|close.*|arrest.*|detain.*|broadcast.*|publish.*|punish.*|dispose.*|处置.*|派警.*|封控.*|自动.*)$/i;

// —— 红线 3：在线模拟 ——
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0']);
export function isLocalHost(host) {
  if (!host) return true;
  const h = String(host).replace(/:\d+$/, '').toLowerCase();
  return LOCAL_HOSTS.has(h) || h.startsWith('127.');
}

let guardInstalled = false;
/** 拦截一切非本机外联：fetch / http(s).request / http(s).get */
export function installOfflineGuard() {
  if (guardInstalled) return;
  guardInstalled = true;
  const deny = (target) => new RedlineError(`红线拦截：禁止外联第三方地址 ${target}（本系统 在线模拟）`, 'OFFLINE');
  const origFetch = globalThis.fetch;
  if (origFetch) {
    globalThis.fetch = (input, init) => {
      const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
      if (!isLocalHost(url.hostname)) return Promise.reject(deny(url.host));
      return origFetch(input, init);
    };
  }
  for (const mod of [http, https]) {
    for (const fn of ['request', 'get']) {
      const orig = mod[fn];
      mod[fn] = function guarded(...args) {
        const a = args[0];
        let host;
        if (typeof a === 'string' || a instanceof URL) host = new URL(a).hostname;
        else if (a && typeof a === 'object') host = a.hostname || a.host;
        if (!isLocalHost(host)) throw deny(host);
        return orig.apply(this, args);
      };
    }
  }
}
export function offlineGuardInstalled() { return guardInstalled; }

/** 浏览器端内容安全策略：禁止任何外部脚本/样式/连接 */
export const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
