// #04 肢体冲突识别 · 现场程序化随机合成压测引擎（纯数值参数 -> 现场绘制多人序列 PNG -> 仅送纯 PNG 像素入检测器）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { encodePNG } from './png-codec.mjs';
import { analyzeImageJSFallback } from './vision-fallback.mjs';

const ALLOWED_KEYS = new Set(['seed', 'conflict', 'crowdSize']);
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
        if (d <= radius + 0.8) this.blend(px, py, color[0], color[1], color[2], alpha * Math.max(0, Math.min(1, radius + 0.6 - d)));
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

const PALETTES = [
  { jacket: [34, 92, 196], trousers: [44, 50, 62], skin: [228, 190, 158], hair: [42, 38, 36] },   // blue (hue ~219, bucket 7)
  { jacket: [196, 48, 56], trousers: [48, 52, 60], skin: [222, 184, 152], hair: [38, 34, 34] },   // red (hue ~357, bucket 0)
  { jacket: [32, 146, 88], trousers: [46, 52, 58], skin: [226, 188, 156], hair: [48, 42, 38] },   // green (hue ~149, bucket 5)
  { jacket: [208, 128, 28], trousers: [50, 54, 64], skin: [224, 186, 154], hair: [44, 38, 36] },  // amber (hue ~33, bucket 1)
  { jacket: [122, 64, 178], trousers: [44, 48, 60], skin: [228, 192, 160], hair: [40, 36, 36] },  // purple (hue ~271, bucket 9)
  { jacket: [26, 138, 156], trousers: [46, 52, 62], skin: [224, 186, 156], hair: [46, 40, 38] },  // teal (hue ~188, bucket 6)
];
// 保证对抗双方始终跨 >=3 个色相桶，绝不粘连
const CLASH_PAIRS = [[0, 1], [0, 3], [2, 1], [4, 3], [5, 1], [4, 2]];

const THEMES = [
  { wallTop: [212, 218, 226], wallBot: [194, 202, 212], groundTop: [178, 180, 184], groundBot: [158, 162, 168], hy: 146 },
  { wallTop: [202, 216, 224], wallBot: [186, 202, 210], groundTop: [174, 180, 178], groundBot: [152, 160, 158], hy: 140 },
  { wallTop: [220, 218, 212], wallBot: [202, 200, 194], groundTop: [184, 182, 176], groundBot: [164, 162, 156], hy: 148 },
];

function buildPose({ cx, groundY = 346, scale = 0.92, leanX = 0, lArm = [-12, 34, -14, 66], rArm = [12, 34, 14, 66], lLeg = [-14, 0, -16, 0], rLeg = [14, 0, 16, 0] }) {
  const s = scale;
  const hipY = groundY - 94 * s;
  const shY = hipY - 80 * s;
  const shX = cx + leanX * s;
  const shHalf = 19 * s;
  const hipHalf = 13 * s;
  const hip = [cx, hipY];
  const lh = [cx - hipHalf, hipY + 3 * s];
  const rh = [cx + hipHalf, hipY + 3 * s];
  const ls = [shX - shHalf, shY];
  const rs = [shX + shHalf, shY];
  const neck = [shX, shY - 12 * s];
  const head = [shX + leanX * 0.16 * s, shY - 30 * s];
  const le = [ls[0] + lArm[0] * s, ls[1] + lArm[1] * s];
  const lw = [ls[0] + lArm[2] * s, ls[1] + lArm[3] * s];
  const re = [rs[0] + rArm[0] * s, rs[1] + rArm[1] * s];
  const rw = [rs[0] + rArm[2] * s, rs[1] + rArm[3] * s];
  const lk = [cx + lLeg[0] * s, hipY + (46 - lLeg[1]) * s];
  const la = [cx + lLeg[2] * s, groundY - lLeg[3] * s];
  const rk = [cx + rLeg[0] * s, hipY + (46 - rLeg[1]) * s];
  const ra = [cx + rLeg[2] * s, groundY - rLeg[3] * s];
  return { head, neck, ls, rs, le, re, lw, rw, hip, lh, rh, lk, rk, la, ra };
}

function drawPerson(cv, pose, pal) {
  const { jacket, trousers, skin, hair } = pal;
  const { head, neck, ls, rs, le, re, lw, rw, hip, lh, rh, lk, rk, la, ra } = pose;
  cv.drawCapsule(lh[0], lh[1], lk[0], lk[1], 10, 8.5, trousers);
  cv.drawCapsule(lk[0], lk[1], la[0], la[1], 8.5, 6.5, trousers);
  cv.drawCapsule(rh[0], rh[1], rk[0], rk[1], 10, 8.5, trousers);
  cv.drawCapsule(rk[0], rk[1], ra[0], ra[1], 8.5, 6.5, trousers);
  cv.drawCapsule(lh[0], lh[1], rh[0], rh[1], 10, 10, trousers);
  cv.drawCapsule(ls[0], ls[1], le[0], le[1], 8, 6.5, jacket);
  cv.drawCapsule(le[0], le[1], lw[0], lw[1], 6.5, 5.5, jacket);
  cv.fillCircle(lw[0], lw[1], 5, skin);
  const shMid = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
  cv.drawCapsule(shMid[0], shMid[1], hip[0], hip[1], 20, 17, jacket);
  cv.drawCapsule(ls[0], ls[1], lh[0], lh[1], 10, 9.5, jacket);
  cv.drawCapsule(rs[0], rs[1], rh[0], rh[1], 10, 9.5, jacket);
  cv.drawCapsule(ls[0], ls[1], rs[0], rs[1], 9.5, 9.5, jacket);
  cv.drawCapsule(rs[0], rs[1], re[0], re[1], 8, 6.5, jacket);
  cv.drawCapsule(re[0], re[1], rw[0], rw[1], 6.5, 5.5, jacket);
  cv.fillCircle(rw[0], rw[1], 5, skin);
  cv.drawCapsule(neck[0], neck[1], head[0], head[1], 6.5, 6.5, skin);
  cv.fillCircle(head[0], head[1], 14, skin);
  cv.fillEllipse(head[0], head[1] - 5, 13, 9, hair, 0.92);
}

function renderSequenceFrame({ conflict, crowdSize, seed, frameIdx }) {
  const r = makeRng(seed + frameIdx * 97);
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
  cv.fillRect(0, th.hy - 2, W, 4, [150, 154, 160], 0.65);

  const [pA, pB] = CLASH_PAIRS[seed % CLASH_PAIRS.length];
  const restPals = [0, 1, 2, 3, 4, 5].filter((i) => i !== pA && i !== pB);
  const palOrder = [pA, pB, ...restPals];
  const pickPal = (i) => PALETTES[palOrder[i % palOrder.length]];
  const centerShift = Math.round((r() - 0.5) * 44);
  const midX = 320 + centerShift;

  const actors = [];
  if (conflict) {
    // 核心 2 名对抗人员：近距离推搡/挥臂突刺 + 宽弓步前倾
    const gap = frameIdx === 0 ? 124 : (frameIdx === 1 ? 114 : 118);
    const intensity = frameIdx === 0 ? 0.85 : 1.0;
    actors.push({
      pose: buildPose({
        cx: midX - gap * 0.5,
        groundY: 344 + Math.round((r() - 0.5) * 6),
        scale: 1.0,
        leanX: 22 * intensity,
        lArm: [-24, 16, -34, 38],
        rArm: [38 * intensity, -8 * intensity, 76 * intensity, -14 * intensity],
        lLeg: [-28, 2, -36, 0],
        rLeg: [22, 2, 30, 0],
      }),
      pal: pickPal(0),
    });
    actors.push({
      pose: buildPose({
        cx: midX + gap * 0.5,
        groundY: 344 + Math.round((r() - 0.5) * 6),
        scale: 1.0,
        leanX: -16 * intensity,
        lArm: [-36 * intensity, -4 * intensity, -72 * intensity, -10 * intensity],
        rArm: [28, 12, 42, -14 * intensity],
        lLeg: [-24, 2, -30, 0],
        rLeg: [28, 2, 36, 0],
      }),
      pal: pickPal(1),
    });
    // 其余旁观者站两侧安全间距
    const sideSlots = [72, 568, 146, 494];
    for (let i = 2; i < crowdSize; i++) {
      const sx = sideSlots[(i - 2) % sideSlots.length] + Math.round((r() - 0.5) * 14);
      actors.push({
        pose: buildPose({ cx: sx, groundY: 342, scale: 0.86, leanX: 0 }),
        pal: pickPal(i),
      });
    }
  } else {
    // 友好通行/交谈/同步舞蹈，无冲撞
    const span = Math.min(500, Math.max(190, (crowdSize - 1) * 96));
    const startX = 320 - span * 0.5;
    const step = crowdSize > 1 ? span / (crowdSize - 1) : 0;
    const syncDance = (seed % 3) === 0;
    for (let i = 0; i < crowdSize; i++) {
      const x = startX + i * step + Math.round((r() - 0.5) * 12) + frameIdx * 4;
      actors.push({
        pose: buildPose({
          cx: Math.max(66, Math.min(574, x)),
          groundY: 344 + Math.round((r() - 0.5) * 6),
          scale: crowdSize >= 5 ? 0.80 : 0.88,
          leanX: Math.round((r() - 0.5) * 4),
          lArm: syncDance ? [-22, -16, -30, -34] : [-10, 32, -12, 62],
          rArm: syncDance ? [22, -16, 30, -34] : [10, 32, 12, 62],
          lLeg: [-11, 0, -12, 0],
          rLeg: [11, 0, 12, 0],
        }),
        pal: pickPal(i),
      });
    }
  }

  for (const a of actors) drawPerson(cv, a.pose, a.pal);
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

export async function runLiveSynth(body = {}) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const conflict = body.conflict !== undefined ? Boolean(body.conflict) : ((seed % 2) === 0);
  const crowdSize = clampInt(body.crowdSize, 2, 6, 2 + (seed % 3));

  const synthStart = performance.now();
  const frameBufs = [0, 1, 2].map((frameIdx) => renderSequenceFrame({ conflict, crowdSize, seed, frameIdx }));
  const synthMs = +(performance.now() - synthStart).toFixed(1);

  const keyPng = frameBufs[1];
  const imageSha256 = crypto.createHash('sha256').update(keyPng).digest('hex').slice(0, 16);

  const detStart = performance.now();
  const frameResults = [];
  for (let i = 0; i < frameBufs.length; i++) {
    const tmpFile = path.join(os.tmpdir(), `saig04-live-${process.pid}-${Date.now()}-${i}-${crypto.randomBytes(2).toString('hex')}.png`);
    try {
      fs.writeFileSync(tmpFile, frameBufs[i]);
      const res = analyzeImageJSFallback(tmpFile);
      frameResults.push({ frameIndex: i, ...res });
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  }
  const elapsedMs = +(performance.now() - detStart).toFixed(1);
  const keyDet = frameResults[1];
  const peakScore = Math.max(...frameResults.map((f) => f.conflictScore || 0));
  const detectedConflict = frameResults.some((f) => f.isConflictSuspected);

  return {
    ok: true,
    seed,
    params: { conflict, crowdSize },
    width: W,
    height: H,
    synthMs,
    elapsedMs,
    imageSha256,
    imageDataUrl: `data:image/png;base64,${keyPng.toString('base64')}`,
    detection: {
      engine: keyDet.engine,
      isConflictSuspected: detectedConflict,
      conflictScore: peakScore,
      sceneClass: keyDet.sceneClass,
      sceneLabel: keyDet.sceneLabel,
      personCount: keyDet.personCount,
      persons: keyDet.persons,
      pairInteractions: keyDet.pairInteractions,
      timeline: frameResults.map((f) => ({
        frameIndex: f.frameIndex,
        conflictScore: f.conflictScore,
        isConflictSuspected: f.isConflictSuspected,
        sceneLabel: f.sceneLabel,
      })),
    },
    hiddenTruthCheck: {
      generatedConflict: conflict,
      detectedConflict,
      matched: detectedConflict === conflict,
      generatedCrowd: crowdSize,
      detectedCrowd: keyDet.personCount,
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；冲突得分由多人体色块骨架突刺/站距算法实时算得。',
  };
}
