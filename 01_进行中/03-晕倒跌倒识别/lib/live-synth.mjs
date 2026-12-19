// #03 晕倒跌倒识别 · 现场程序化随机合成压测引擎（纯数值参数 -> 现场绘制多帧 PNG -> 仅送纯 PNG 像素入检测器）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { encodePNG } from './png-codec.mjs';
import { analyzeImageJSFallback } from './js-pose-fallback.mjs';

const ALLOWED_KEYS = new Set(['seed', 'fallen', 'bystanders']);
const MAX_STRING_LEN = 64;
const W = 640;
const H = 420;

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

class Canvas2D {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.buf = new Uint8Array(w * h * 4);
    for (let i = 3; i < this.buf.length; i += 4) this.buf[i] = 255;
  }
  blend(x, y, r, g, b, a = 1) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4;
    if (a >= 0.999) {
      this.buf[i] = r; this.buf[i + 1] = g; this.buf[i + 2] = b; this.buf[i + 3] = 255;
      return;
    }
    const inv = 1 - a;
    this.buf[i] = Math.round(this.buf[i] * inv + r * a);
    this.buf[i + 1] = Math.round(this.buf[i + 1] * inv + g * a);
    this.buf[i + 2] = Math.round(this.buf[i + 2] * inv + b * a);
    this.buf[i + 3] = 255;
  }
  fillRect(x, y, w, h, color, alpha = 1) {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w)), y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++)
      for (let px = x0; px < x1; px++) this.blend(px, py, color[0], color[1], color[2], alpha);
  }
  fillCircle(cx, cy, radius, color, alpha = 1) {
    const x0 = Math.max(0, Math.floor(cx - radius - 1)), y0 = Math.max(0, Math.floor(cy - radius - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + radius + 1)), y1 = Math.min(this.h - 1, Math.ceil(cy + radius + 1));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d = Math.hypot(px - cx, py - cy);
        if (d <= radius + 0.8) {
          const cov = Math.max(0, Math.min(1, radius + 0.6 - d));
          this.blend(px, py, color[0], color[1], color[2], alpha * cov);
        }
      }
    }
  }
  fillEllipse(cx, cy, rx, ry, color, alpha = 1) {
    const x0 = Math.max(0, Math.floor(cx - rx - 1)), y0 = Math.max(0, Math.floor(cy - ry - 1));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx + 1)), y1 = Math.min(this.h - 1, Math.ceil(cy + ry + 1));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const d = Math.hypot((px - cx) / Math.max(rx, 0.5), (py - cy) / Math.max(ry, 0.5));
        if (d <= 1.05) this.blend(px, py, color[0], color[1], color[2], alpha * Math.max(0, Math.min(1, (1.03 - d) * 14)));
      }
    }
  }
  drawCapsule(x1, y1, x2, y2, r1, r2, color, alpha = 1) {
    const dx = x2 - x1, dy = y2 - y1, lenSq = dx * dx + dy * dy;
    const maxR = Math.max(r1, r2);
    const minX = Math.max(0, Math.floor(Math.min(x1, x2) - maxR - 2));
    const maxX = Math.min(this.w - 1, Math.ceil(Math.max(x1, x2) + maxR + 2));
    const minY = Math.max(0, Math.floor(Math.min(y1, y2) - maxR - 2));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(y1, y2) + maxR + 2));
    for (let py = minY; py <= maxY; py++) {
      for (let px = minX; px <= maxX; px++) {
        const t = lenSq > 1e-4 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq)) : 0;
        const r = r1 + (r2 - r1) * t;
        const d = Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
        if (d <= r + 0.9) this.blend(px, py, color[0], color[1], color[2], alpha * Math.max(0, Math.min(1, r + 0.65 - d)));
      }
    }
  }
}

const THEMES = [
  { wallTop: [212, 217, 224], wallBot: [194, 200, 210], groundTop: [176, 178, 182], groundBot: [156, 160, 166], hy: 142 },
  { wallTop: [204, 218, 226], wallBot: [188, 204, 212], groundTop: [174, 180, 178], groundBot: [152, 160, 158], hy: 138 },
  { wallTop: [218, 216, 210], wallBot: [200, 198, 192], groundTop: [182, 180, 174], groundBot: [162, 160, 154], hy: 146 },
];

const FALL_POSES = [
  {
    head: [176, 306], neck: [200, 309], ls: [212, 298], rs: [214, 320],
    le: [250, 290], re: [254, 330], lw: [288, 296], rw: [294, 334],
    hip: [314, 314], lh: [314, 304], rh: [314, 324], lk: [390, 302], rk: [392, 328], la: [464, 308], ra: [468, 332],
  },
  {
    head: [460, 312], neck: [434, 314], ls: [420, 304], rs: [420, 324],
    le: [452, 292], re: [384, 336], lw: [484, 296], rw: [350, 338],
    hip: [322, 316], lh: [322, 306], rh: [322, 326], lk: [248, 310], rk: [244, 328], la: [178, 314], ra: [174, 332],
  },
  {
    head: [188, 308], neck: [212, 310], ls: [226, 298], rs: [226, 322],
    le: [198, 278], re: [202, 342], lw: [174, 272], rw: [178, 348],
    hip: [324, 314], lh: [324, 304], rh: [324, 324], lk: [396, 296], rk: [398, 334], la: [466, 294], ra: [468, 340],
  },
];

const NORMAL_POSES = [
  {
    head: [320, 108], neck: [320, 132], ls: [294, 146], rs: [346, 146],
    le: [284, 198], re: [356, 198], lw: [280, 246], rw: [360, 246],
    hip: [320, 232], lh: [304, 234], rh: [336, 234], lk: [302, 298], rk: [338, 298], la: [300, 360], ra: [340, 360],
  },
  {
    head: [318, 112], neck: [316, 136], ls: [304, 150], rs: [328, 150],
    le: [282, 196], re: [350, 192], lw: [264, 236], rw: [368, 224],
    hip: [314, 236], lh: [304, 236], rh: [324, 236], lk: [288, 296], rk: [342, 294], la: [268, 358], ra: [362, 356],
  },
  {
    head: [320, 142], neck: [320, 164], ls: [296, 178], rs: [344, 178],
    le: [288, 222], re: [352, 222], lw: [300, 250], rw: [340, 250],
    hip: [320, 254], lh: [304, 254], rh: [336, 254], lk: [300, 292], rk: [340, 292], la: [298, 354], ra: [342, 354],
  },
];

const JACKETS = [[38, 92, 178], [188, 56, 66], [34, 136, 112], [204, 128, 36], [116, 64, 168]];

function transformPose(pose, dx, dy, scale = 1, mirror = false) {
  const out = {};
  for (const [k, [px, py]] of Object.entries(pose)) {
    const mx = mirror ? (640 - px) : px;
    out[k] = [320 + (mx - 320) * scale + dx, 240 + (py - 240) * scale + dy];
  }
  return out;
}

function drawFigure(cv, pose, style, scale = 1) {
  const jacket = style.jacket || [42, 92, 168];
  const trousers = style.trousers || [46, 52, 64];
  const skin = style.skin || [222, 184, 152];
  const hair = style.hair || [44, 40, 38];
  const { head, neck, ls, rs, le, re, lw, rw, hip, lh, rh, lk, rk, la, ra } = pose;
  const s = scale;
  cv.drawCapsule(ls[0], ls[1], le[0], le[1], 11 * s, 9 * s, jacket);
  cv.drawCapsule(le[0], le[1], lw[0], lw[1], 9 * s, 7 * s, jacket);
  cv.drawCapsule(lh[0], lh[1], lk[0], lk[1], 14 * s, 11 * s, trousers);
  cv.drawCapsule(lk[0], lk[1], la[0], la[1], 11 * s, 8 * s, trousers);
  cv.drawCapsule(rh[0], rh[1], rk[0], rk[1], 14 * s, 11 * s, trousers);
  cv.drawCapsule(rk[0], rk[1], ra[0], ra[1], 11 * s, 8 * s, trousers);
  cv.drawCapsule(lh[0], lh[1], rh[0], rh[1], 13 * s, 13 * s, trousers);
  const shMid = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
  cv.drawCapsule(shMid[0], shMid[1], hip[0], hip[1], 24 * s, 21 * s, jacket);
  cv.drawCapsule(ls[0], ls[1], lh[0], lh[1], 13 * s, 12 * s, jacket);
  cv.drawCapsule(rs[0], rs[1], rh[0], rh[1], 13 * s, 12 * s, jacket);
  cv.drawCapsule(ls[0], ls[1], rs[0], rs[1], 12 * s, 12 * s, jacket);
  cv.drawCapsule(rs[0], rs[1], re[0], re[1], 11 * s, 9 * s, jacket);
  cv.drawCapsule(re[0], re[1], rw[0], rw[1], 9 * s, 7 * s, jacket);
  cv.drawCapsule(neck[0], neck[1], head[0], head[1], 8 * s, 8 * s, skin);
  cv.fillCircle(head[0], head[1], 17 * s, skin);
  cv.fillEllipse(head[0], head[1] - 6 * s, 16 * s, 11 * s, hair, 0.92);
}

function renderFramePng({ fallen, bystanders, seed, frameIdx }) {
  const r = makeRng(seed + frameIdx * 131);
  const cv = new Canvas2D(W, H);
  const th = THEMES[seed % THEMES.length];

  for (let y = 0; y < H; y++) {
    const isWall = y < th.hy;
    const t = isWall ? (y / th.hy) : ((y - th.hy) / (H - th.hy));
    const c0 = isWall ? th.wallTop : th.groundTop;
    const c1 = isWall ? th.wallBot : th.groundBot;
    const rv = Math.round(c0[0] * (1 - t) + c1[0] * t);
    const gv = Math.round(c0[1] * (1 - t) + c1[1] * t);
    const bv = Math.round(c0[2] * (1 - t) + c1[2] * t);
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      cv.buf[i] = rv; cv.buf[i + 1] = gv; cv.buf[i + 2] = bv; cv.buf[i + 3] = 255;
    }
  }
  cv.fillRect(0, th.hy - 2, W, 4, [144, 148, 154], 0.65);

  // 远景旁观者（位于上方远景且比例较小，与前景主角不粘连，保证真实背景人流同时不影响主目标连通域）
  const slots = [76, 146, 496, 566, 224, 418];
  for (let b = 0; b < bystanders; b++) {
    const bx = slots[b % slots.length] + (r() - 0.5) * 26 - 320;
    const by = -96 + (r() - 0.5) * 14;
    const bp = transformPose(NORMAL_POSES[b % 2], bx, by, 0.34, r() > 0.5);
    drawFigure(cv, bp, { jacket: [152, 158, 166], trousers: [132, 138, 146], skin: [188, 174, 162], hair: [120, 122, 126] }, 0.34);
  }

  // 前景主目标
  const dx = Math.round((r() - 0.5) * 70) + frameIdx * (fallen ? 2 : 12);
  const dy = Math.round((r() - 0.5) * 22);
  const mirror = (seed % 2) === 1;
  const basePose = fallen ? FALL_POSES[seed % FALL_POSES.length] : NORMAL_POSES[seed % NORMAL_POSES.length];
  const mainPose = transformPose(basePose, dx, dy, 0.96 + (r() - 0.5) * 0.06, mirror);
  drawFigure(cv, mainPose, { jacket: JACKETS[seed % JACKETS.length], trousers: [44, 50, 62] }, 1.0);

  // 顶部与底部显式合成标识条
  cv.fillRect(0, 0, W, 24, [18, 24, 34], 0.85);
  cv.fillRect(0, H - 26, W, 26, [18, 24, 34], 0.88);
  return encodePNG(W, H, cv.buf);
}

function validateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('请求体必须为 JSON 对象'), { status: 400 });
  }
  const unknown = Object.keys(body).filter((k) => !ALLOWED_KEYS.has(k));
  if (unknown.length > 0) {
    throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或未知字段：${unknown.join(', ')}`), { status: 400 });
  }
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或对象字段：${k}`), { status: 400 });
    }
    if (typeof v === 'string' && v.length > MAX_STRING_LEN) {
      throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或超长字符串字段（${k} 超过 ${MAX_STRING_LEN} 字符）`), { status: 400 });
    }
  }
}

export async function runLiveSynth(body = {}, { thresholdSec = 10 } = {}) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const fallen = body.fallen !== undefined ? Boolean(body.fallen) : ((seed % 2) === 0);
  const bystanders = clampInt(body.bystanders, 1, 6, 1 + (seed % 4));

  const synthStart = performance.now();
  const times = [0, 6, 12];
  const frameBufs = times.map((_, idx) => renderFramePng({ fallen, bystanders, seed, frameIdx: idx }));
  const synthMs = +(performance.now() - synthStart).toFixed(1);

  const keyPng = frameBufs[2];
  const imageSha256 = crypto.createHash('sha256').update(keyPng).digest('hex').slice(0, 16);

  // 将现场合成的 3 帧 PNG 写入系统临时目录送入本单真实像素姿态检测器，完成后立即清理零留存
  const detStart = performance.now();
  const frameResults = [];
  for (let i = 0; i < frameBufs.length; i++) {
    const tmpFile = path.join(os.tmpdir(), `saig03-live-${process.pid}-${Date.now()}-${i}-${crypto.randomBytes(2).toString('hex')}.png`);
    try {
      fs.writeFileSync(tmpFile, frameBufs[i]);
      const res = analyzeImageJSFallback(tmpFile);
      frameResults.push({ tSec: times[i], ...res });
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  }
  const elapsedMs = +(performance.now() - detStart).toFixed(1);

  const keyDet = frameResults[frameResults.length - 1];
  let started = null;
  for (const frame of frameResults) {
    if (!frame.isFallSuspected) started = null;
    else if (started == null) started = frame.tSec;
  }
  const continuousFallSec = started == null ? 0 : keyDet.tSec - started;
  const alertTriggered = continuousFallSec > thresholdSec;

  return {
    ok: true,
    seed,
    params: { fallen, bystanders, thresholdSec },
    width: W,
    height: H,
    synthMs,
    elapsedMs,
    imageSha256,
    imageDataUrl: `data:image/png;base64,${keyPng.toString('base64')}`,
    detection: {
      engine: keyDet.engine,
      isFallSuspected: keyDet.isFallSuspected,
      primaryPostureClass: keyDet.primaryPostureClass,
      primaryPostureLabel: keyDet.primaryPostureLabel,
      advisoryNotice: keyDet.advisoryNotice,
      continuousFallSec,
      alertTriggered,
      persons: keyDet.persons,
      timeline: frameResults.map((f) => ({
        tSec: f.tSec,
        isFallSuspected: f.isFallSuspected,
        postureLabel: f.primaryPostureLabel,
        inferenceMs: f.inferenceMs,
      })),
    },
    hiddenTruthCheck: {
      generatedFallen: fallen,
      detectedFallen: Boolean(keyDet.isFallSuspected),
      matched: Boolean(keyDet.isFallSuspected) === fallen,
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；跌倒研判由像素惯性主轴与骨架几何实时算得。',
  };
}
