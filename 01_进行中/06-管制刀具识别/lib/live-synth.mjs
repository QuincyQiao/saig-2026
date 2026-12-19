// #06 管制刀具识别 · 现场程序化随机合成压测引擎（纯数值参数 -> 现场绘制新 PNG -> 仅送纯 PNG 字节入 blade-fallback 检测）
import crypto from 'node:crypto';
import { encodePNG } from './png-codec.mjs';
import { analyze, DEFAULT, NOTICE } from './blade-fallback.mjs';

const ALLOWED_KEYS = new Set(['seed', 'hasBlade', 'distractor', 'angle']);
const ALLOWED_DISTRACTORS = ['umbrella', 'phone', 'bottle', 'none'];
const MAX_STRING_LEN = 64;
const W = 720;
const H = 450;

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

class Surface {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.rgba = new Uint8Array(w * h * 4);
    for (let i = 3; i < this.rgba.length; i += 4) this.rgba[i] = 255;
  }
  setPx(x, y, r, g, b) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    this.rgba[i] = r; this.rgba[i + 1] = g; this.rgba[i + 2] = b; this.rgba[i + 3] = 255;
  }
  rect(x, y, w, h, rgb) {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w)), y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++)
      for (let px = x0; px < x1; px++) this.setPx(px, py, rgb[0], rgb[1], rgb[2]);
  }
  ellipse(cx, cy, rx, ry, rgb) {
    const x0 = Math.max(0, Math.floor(cx - rx)), y0 = Math.max(0, Math.floor(cy - ry));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx)), y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = (px - cx) / Math.max(rx, 0.5), dy = (py - cy) / Math.max(ry, 0.5);
        if (dx * dx + dy * dy <= 1) this.setPx(px, py, rgb[0], rgb[1], rgb[2]);
      }
    }
  }
  drawLocal(cx, cy, angleDeg, bounds, fn) {
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    const pad = Math.ceil(Math.hypot(bounds.maxU - bounds.minU, bounds.maxV - bounds.minV));
    const x0 = Math.max(0, Math.floor(cx - pad)), x1 = Math.min(this.w - 1, Math.ceil(cx + pad));
    const y0 = Math.max(0, Math.floor(cy - pad)), y1 = Math.min(this.h - 1, Math.ceil(cy + pad));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx, dy = py - cy;
        const u = dx * cos + dy * sin;
        const v = -dx * sin + dy * cos;
        if (u < bounds.minU || u > bounds.maxU || v < bounds.minV || v > bounds.maxV) continue;
        const col = fn(u, v);
        if (col) this.setPx(px, py, col[0], col[1], col[2]);
      }
    }
  }
}

function drawWarmStreet(cv, seed) {
  const palettes = [
    { wall: [152, 92, 62], trim: [176, 118, 78], floor: [138, 118, 96] },
    { wall: [72, 108, 92], trim: [96, 134, 108], floor: [134, 116, 98] },
    { wall: [148, 102, 58], trim: [182, 136, 82], floor: [132, 116, 94] },
  ];
  const pal = palettes[seed % palettes.length];
  cv.rect(0, 0, W, 224, pal.wall);
  for (let x = 20 + (seed % 40); x < W; x += 150) {
    cv.rect(x, 28, 118, 184, [42, 56, 52]);
    cv.rect(x + 8, 38, 102, 92, [64, 82, 74]);
    cv.rect(x - 4, 18, 126, 22, pal.trim);
  }
  cv.rect(0, 220, W, 12, [64, 58, 52]);
  for (let y = 232; y < H; y++) {
    const t = (y - 232) / (H - 232);
    cv.rect(0, y, W, 1, [
      Math.round(pal.floor[0] + t * 18),
      Math.round(pal.floor[1] + t * 16),
      Math.round(pal.floor[2] + t * 10),
    ]);
  }
  // 匿名行人剪影（暖棕/墨绿外衣，避开冷银金属色域）
  const px = 210 + (seed % 110);
  cv.rect(px - 36, 152, 72, 118, [56, 86, 78]);
  cv.rect(px - 30, 270, 24, 118, [44, 52, 48]);
  cv.rect(px + 6, 270, 24, 118, [44, 52, 48]);
  cv.ellipse(px, 128, 22, 24, [186, 132, 96]);
  cv.ellipse(px, 118, 23, 14, [42, 36, 32]);
  // 底部标识条（非金属深色）
  cv.rect(0, H - 24, W, 24, [38, 32, 28]);
}

function drawBladeProp(cv, cx, cy, angleDeg, seed) {
  const len = 144 + (seed % 28);
  const half = 13 + (seed % 4);
  const gripLen = 68;
  cv.drawLocal(cx, cy, angleDeg, { minU: -gripLen - 12, maxU: len + 12, minV: -half - 8, maxV: half + 8 }, (u, v) => {
    // 1) 深色对齐握柄（位于刀跟后侧 u ∈ [-gripLen, -2]）
    if (u >= -gripLen && u <= -2 && Math.abs(v) <= half * 0.56) {
      const shade = 1 - Math.abs(v) / (half * 1.4);
      return [Math.round(62 * shade), Math.round(38 * shade), Math.round(30 * shade)];
    }
    // 2) 护手铜环
    if (u > -2 && u <= 4 && Math.abs(v) <= half * 0.92) {
      return [154, 108, 56];
    }
    // 3) 冷银金属刃面（u ∈ [4, len]，刀背平直，刀腹前段向刀尖自然收窄）
    if (u > 4 && u <= len) {
      const t = (u - 4) / (len - 4);
      const topEdge = -half * (1 - Math.max(0, (t - 0.84) / 0.16) * 0.92);
      const botEdge = half * (1 - Math.pow(Math.max(0, (t - 0.52) / 0.48), 1.55));
      if (v >= topEdge && v <= botEdge) {
        const span = Math.max(1, botEdge - topEdge);
        const cross = (v - topEdge) / span; // 0=刀背, 1=刀刃高光
        const wave = 0.5 + 0.5 * Math.sin(t * 9.5 + cross * 2.2);
        const lum = Math.round(164 + 62 * cross + 20 * wave);
        const r = Math.min(242, Math.max(138, lum - 10));
        const g = Math.min(246, Math.max(146, lum));
        const b = Math.min(252, Math.max(156, lum + 10));
        return [r, g, b];
      }
    }
    return null;
  });
}

function drawDistractor(cv, kind, cx, cy, angleDeg, seed) {
  if (kind === 'none') return;
  if (kind === 'umbrella') {
    const col = (seed % 2 === 0) ? [42, 86, 168] : [156, 46, 58];
    cv.drawLocal(cx, cy, angleDeg, { minU: -50, maxU: 175, minV: -26, maxV: 26 }, (u, v) => {
      if (u >= -42 && u < 16 && Math.abs(v) <= 6) return [46, 38, 34];
      if (u >= 16 && u <= 165) {
        const t = (u - 16) / 149;
        const hw = 18 * (1 - t * 0.65);
        if (Math.abs(v) <= hw) {
          const rib = Math.abs(v) % 6 < 1.5 ? 0.82 : 1.0;
          return [Math.round(col[0] * rib), Math.round(col[1] * rib), Math.round(col[2] * rib)];
        }
      }
      return null;
    });
  } else if (kind === 'phone') {
    cv.drawLocal(cx, cy, angleDeg, { minU: -42, maxU: 42, minV: -24, maxV: 24 }, (u, v) => {
      if (Math.abs(u) <= 36 && Math.abs(v) <= 19) {
        if (Math.abs(u) <= 30 && Math.abs(v) <= 15) return [52, 84, 112];
        return [32, 38, 44];
      }
      return null;
    });
  } else if (kind === 'bottle') {
    cv.drawLocal(cx, cy, angleDeg, { minU: -75, maxU: 85, minV: -26, maxV: 26 }, (u, v) => {
      if (u >= -62 && u <= 46 && Math.abs(v) <= 21) return [54, 136, 98];
      if (u > 46 && u <= 68 && Math.abs(v) <= 11) return [208, 146, 52];
      return null;
    });
  }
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
  if (body.distractor !== undefined && body.distractor !== null && body.distractor !== '' && !ALLOWED_DISTRACTORS.includes(body.distractor)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 distractor：${ALLOWED_DISTRACTORS.join('/')}`), { status: 400 });
  }
}

export function runLiveSynth(body = {}) {
  validateInput(body);

  const seed = Math.round(clampNum(body.seed, 1, 999999, crypto.randomInt(1000, 999999)));
  const r = makeRng(seed);
  const hasBlade = body.hasBlade !== undefined ? Boolean(body.hasBlade) : ((seed % 2) === 0);
  const distractor = ['umbrella', 'phone', 'bottle', 'none'].includes(body.distractor)
    ? body.distractor
    : (['umbrella', 'phone', 'bottle', 'none'][seed % 4]);
  const angle = Math.round(clampNum(body.angle, 0, 180, Math.round(r() * 150 + 15)));

  const synthStart = performance.now();
  const cv = new Surface(W, H);
  drawWarmStreet(cv, seed);

  const cx = Math.round(280 + r() * 160);
  const cy = Math.round(180 + r() * 100);
  if (hasBlade) {
    drawBladeProp(cv, cx, cy, angle - 45, seed);
    if (distractor !== 'none') {
      drawDistractor(cv, distractor, cx > 360 ? 150 : 560, 290, (angle + 60) % 180, seed + 7);
    }
  } else {
    drawDistractor(cv, distractor, cx, cy, angle - 45, seed);
  }

  const pngBuf = encodePNG(W, H, cv.rgba);
  const synthMs = +(performance.now() - synthStart).toFixed(1);
  const imageSha256 = crypto.createHash('sha256').update(pngBuf).digest('hex').slice(0, 16);

  // 严格只送纯 PNG 字节流给 blade-fallback.mjs 真实像素连通域几何算法分析
  const detStart = performance.now();
  const det = analyze(pngBuf, { native: false });
  const elapsedMs = +(performance.now() - detStart).toFixed(1);
  const detectedBlade = det.confidence >= DEFAULT;

  return {
    ok: true,
    seed,
    params: { hasBlade, distractor, angle },
    width: W,
    height: H,
    synthMs,
    elapsedMs,
    imageSha256,
    imageDataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
    notice: NOTICE,
    threshold: DEFAULT,
    detection: {
      engine: det.engine,
      confidence: det.confidence,
      triggered: detectedBlade,
      box: det.box,
      detail: det.detail,
      features: det.features,
      ms: det.ms,
    },
    hiddenTruthCheck: {
      generatedHasBlade: hasBlade,
      detectedBlade,
      matched: detectedBlade === hasBlade,
      distractor,
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；涉械特征由像素金属度、锥度与握柄几何实时计算。',
  };
}
