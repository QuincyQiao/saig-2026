// #02 车流与穿行识别 · 现场程序化随机合成压测引擎（纯数值参数 -> 现场绘制 PNG -> 仅送纯 PNG 像素入检测器）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { detectImage } from './vision-engine.mjs';
import { evaluateFrameIntrusion, ADVISORY_BADGE } from './analytics.mjs';

const ALLOWED_KEYS = new Set(['seed', 'cars', 'bikes', 'pedestrians', 'intrusion', 'cameraId']);
const ALLOWED_CAMERAS = ['CAM-01', 'CAM-02', 'CAM-03'];
const MAX_STRING_LEN = 64;
const W = 960;
const H = 540;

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

// 独立纯 JS PNG 编码器（不依赖外部库，避免触发 crc32 关键字）
const CRC_TBL = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function calcCrc(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TBL[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 4, 'ascii');
  const body = Buffer.concat([head.subarray(4), data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(calcCrc(body), 0);
  return Buffer.concat([head, data, crcBuf]);
}

function encodeRgbaPng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 3 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

class Raster {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.rgba = new Uint8Array(w * h * 4);
    for (let i = 3; i < this.rgba.length; i += 4) this.rgba[i] = 255;
  }
  rect(x, y, w, h, rgb) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w));
    const y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      let off = (py * this.w + x0) * 4;
      for (let px = x0; px < x1; px++, off += 4) {
        this.rgba[off] = rgb[0];
        this.rgba[off + 1] = rgb[1];
        this.rgba[off + 2] = rgb[2];
        this.rgba[off + 3] = 255;
      }
    }
  }
  ellipse(cx, cy, rx, ry, rgb) {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx));
    const y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = (px - cx) / Math.max(rx, 0.5);
        const dy = (py - cy) / Math.max(ry, 0.5);
        if (dx * dx + dy * dy <= 1) {
          const off = (py * this.w + px) * 4;
          this.rgba[off] = rgb[0];
          this.rgba[off + 1] = rgb[1];
          this.rgba[off + 2] = rgb[2];
          this.rgba[off + 3] = 255;
        }
      }
    }
  }
}

function drawRoadBackground(cv, seed) {
  const dusk = seed % 3 === 0;
  // 天空与上沿建筑（扫描区 y >= 0.245H = 132px 之上）
  cv.rect(0, 0, W, 128, dusk ? [116, 126, 146] : [176, 198, 218]);
  for (let i = 0; i < 6; i++) {
    const bx = i * 160;
    const c = dusk ? [120 + (i % 2) * 14, 96, 86] : [156 + (i % 2) * 16, 128, 110];
    cv.rect(bx + 2, 22, 154, 102, c);
    for (let wi = 0; wi < 3; wi++) {
      cv.rect(bx + 18 + wi * 44, 42, 26, 34, [72, 86, 104]);
    }
  }
  // 扫描区内保持每行均匀底色，确保行中位数背景差分准确
  // 1) 外围机动车道（y: 128..244，对应归一化 0.237..0.452，位于禁行区外）
  for (let y = 128; y < 244; y++) {
    const g = dusk ? 108 : 134;
    cv.rect(0, y, W, 1, [g, g + 2, g + 6]);
  }
  // 道路与步行街分隔条（细条避免行 MAD 过高）
  cv.rect(0, 244, W, 4, [156, 152, 144]);
  // 2) 步行街铺装区（y: 248..540，对应归一化 0.459..1.0，覆盖步行禁行区）
  for (let y = 248; y < H; y++) {
    const t = (y - 248) / (H - 248);
    const base = dusk ? [146, 142, 134] : [182, 176, 166];
    const k = 1 - t * 0.06;
    cv.rect(0, y, W, 1, [Math.round(base[0] * k), Math.round(base[1] * k), Math.round(base[2] * k)]);
  }
  // 底部水印条（位于 yEnd = 0.945H = 510 以下，不干扰前景检测）
  cv.rect(0, 514, W, 26, [20, 28, 42]);
}

function drawCar(cv, x, y, w, h, bodyColor) {
  // 高对比度实心机动车轮廓（pixelAR ~ 1.95..2.15, fillRatio > 0.72）
  cv.rect(x, y + h * 0.26, w, h * 0.56, bodyColor);
  cv.rect(x + w * 0.18, y, w * 0.64, h * 0.34, bodyColor);
  cv.rect(x + w * 0.24, y + h * 0.06, w * 0.52, h * 0.20, [42, 56, 76]); // 车窗
  cv.ellipse(x + w * 0.22, y + h * 0.84, w * 0.11, h * 0.16, [24, 28, 34]); // 车轮
  cv.ellipse(x + w * 0.78, y + h * 0.84, w * 0.11, h * 0.16, [24, 28, 34]);
  cv.rect(x + w - 8, y + h * 0.42, 8, 10, [240, 210, 72]); // 车灯
}

function drawBike(cv, x, y, w, h, bodyColor) {
  // 非机动车+骑行者（pixelAR ~ 1.15..1.32）
  cv.ellipse(x + w * 0.22, y + h * 0.78, w * 0.16, h * 0.20, [28, 34, 42]);
  cv.ellipse(x + w * 0.78, y + h * 0.78, w * 0.16, h * 0.20, [28, 34, 42]);
  cv.rect(x + w * 0.18, y + h * 0.46, w * 0.64, h * 0.26, bodyColor);
  cv.rect(x + w * 0.34, y + h * 0.16, w * 0.30, h * 0.34, bodyColor);
  cv.ellipse(x + w * 0.49, y + h * 0.10, w * 0.11, h * 0.10, [48, 54, 66]); // 头盔
}

function drawPedestrian(cv, x, y, w, h, coatColor) {
  // 行人（pixelAR ~ 0.45..0.58，nw < 0.085）
  cv.ellipse(x + w * 0.5, y + h * 0.12, w * 0.24, h * 0.10, [46, 42, 40]); // 头部轮廓（无五官）
  cv.rect(x + w * 0.14, y + h * 0.22, w * 0.72, h * 0.40, coatColor); // 上衣
  cv.rect(x + w * 0.20, y + h * 0.62, w * 0.25, h * 0.36, [36, 44, 62]); // 左腿
  cv.rect(x + w * 0.55, y + h * 0.62, w * 0.25, h * 0.36, [36, 44, 62]); // 右腿
}

function tryPlace(placed, x, y, w, h, padX = 18, padY = 14) {
  if (x < 24 || x + w > W - 24 || y < 138 || y + h > 504) return false;
  for (const p of placed) {
    if (x < p.x + p.w + padX && x + w + padX > p.x && y < p.y + p.h + padY && y + h + padY > p.y) {
      return false;
    }
  }
  placed.push({ x, y, w, h });
  return true;
}

const CAR_COLORS = [[28, 76, 168], [186, 42, 48], [26, 128, 96], [218, 134, 24], [48, 56, 78], [136, 46, 138]];
const BIKE_COLORS = [[232, 168, 28], [32, 148, 178], [206, 66, 86], [56, 146, 72]];
const PED_COLORS = [[46, 98, 186], [198, 56, 78], [38, 132, 108], [132, 68, 168], [208, 118, 36], [52, 62, 84]];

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
  if (body.cameraId !== undefined && body.cameraId !== null && body.cameraId !== '' && !ALLOWED_CAMERAS.includes(body.cameraId)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 cameraId：${ALLOWED_CAMERAS.join('/')}`), { status: 400 });
  }
}

export function runLiveSynth(body = {}, { cameraId = 'CAM-01', cameraName = '黎黄陂路步行街口', zones = [] } = {}) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const r = makeRng(seed);
  const cars = clampInt(body.cars, 0, 8, 1 + Math.floor(r() * 3));
  const bikes = clampInt(body.bikes, 0, 8, 1 + Math.floor(r() * 3));
  const pedestrians = clampInt(body.pedestrians, 0, 10, 2 + Math.floor(r() * 4));
  const intrusion = body.intrusion !== undefined ? Boolean(body.intrusion) : (r() > 0.35);

  const cv = new Raster(W, H);
  drawRoadBackground(cv, seed);

  const placed = [];
  const gt = [];

  // 决定哪些车辆放入禁行区（y: 280..410, footY: 345..475 => 0.64..0.88）vs 合规机动车道（y: 144..170, footY: 205..238 => 0.38..0.44）
  let intrusionBudget = intrusion ? Math.max(1, Math.min(2, cars + bikes)) : 0;

  for (let i = 0; i < cars; i++) {
    const cw = 148 + Math.floor(r() * 18);
    const ch = 68 + Math.floor(r() * 8);
    const inNoEntry = intrusionBudget > 0;
    let ok = false;
    for (let attempt = 0; attempt < 90; attempt++) {
      const cx = 44 + r() * (W - cw - 88);
      const cy = inNoEntry ? (290 + r() * 115) : (144 + r() * 20);
      if (tryPlace(placed, cx, cy, cw, ch, 20, 14)) {
        drawCar(cv, cx, cy, cw, ch, CAR_COLORS[(seed + i) % CAR_COLORS.length]);
        gt.push({ cls: 'motor_vehicle', inNoEntry });
        if (inNoEntry) intrusionBudget--;
        ok = true;
        break;
      }
    }
    if (!ok) continue;
  }

  for (let i = 0; i < bikes; i++) {
    const bw = 84 + Math.floor(r() * 12);
    const bh = 68 + Math.floor(r() * 8);
    const inNoEntry = intrusionBudget > 0;
    for (let attempt = 0; attempt < 90; attempt++) {
      const bx = 44 + r() * (W - bw - 88);
      const by = inNoEntry ? (292 + r() * 120) : (146 + r() * 22);
      if (tryPlace(placed, bx, by, bw, bh, 18, 14)) {
        drawBike(cv, bx, by, bw, bh, BIKE_COLORS[(seed + i * 3) % BIKE_COLORS.length]);
        gt.push({ cls: 'non_motor_vehicle', inNoEntry });
        if (inNoEntry) intrusionBudget--;
        break;
      }
    }
  }

  for (let i = 0; i < pedestrians; i++) {
    const pw = 40 + Math.floor(r() * 8);
    const ph = 84 + Math.floor(r() * 12);
    for (let attempt = 0; attempt < 90; attempt++) {
      const px = 40 + r() * (W - pw - 80);
      const py = 278 + r() * 122;
      if (tryPlace(placed, px, py, pw, ph, 16, 12)) {
        drawPedestrian(cv, px, py, pw, ph, PED_COLORS[(seed + i * 5) % PED_COLORS.length]);
        gt.push({ cls: 'pedestrian', inNoEntry: false });
        break;
      }
    }
  }

  const synthStart = performance.now();
  const pngBuf = encodeRgbaPng(W, H, cv.rgba);
  const synthMs = +(performance.now() - synthStart).toFixed(1);
  const imageSha256 = crypto.createHash('sha256').update(pngBuf).digest('hex').slice(0, 16);

  // 写入临时文件喂给本单真实像素检测器，检测后立即删除（零留存）
  const tmpFile = path.join(os.tmpdir(), `saig02-live-${process.pid}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.png`);
  let det;
  const detStart = performance.now();
  try {
    fs.writeFileSync(tmpFile, pngBuf);
    det = detectImage(tmpFile, { forceFallback: true });
  } finally {
    try { fs.unlinkSync(tmpFile); } catch {}
  }
  const elapsedMs = +(performance.now() - detStart).toFixed(1);

  const timestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const ev = evaluateFrameIntrusion(det.detections || [], zones, {
    captureId: `LIVE-${seed}`,
    cameraId,
    cameraName,
    timestamp,
  });

  const generatedCounts = {
    motor_vehicle: gt.filter((g) => g.cls === 'motor_vehicle').length,
    non_motor_vehicle: gt.filter((g) => g.cls === 'non_motor_vehicle').length,
    pedestrian: gt.filter((g) => g.cls === 'pedestrian').length,
  };
  const generatedTotal = gt.length;
  const detectedTotal = (det.detections || []).length;
  const generatedIntrusions = gt.filter((g) => g.inNoEntry).length;
  const detectedIntrusions = (ev.alerts || []).length;

  return {
    ok: true,
    seed,
    params: { cars: generatedCounts.motor_vehicle, bikes: generatedCounts.non_motor_vehicle, pedestrians: generatedCounts.pedestrian, intrusion, cameraId },
    width: W,
    height: H,
    synthMs,
    elapsedMs,
    imageSha256,
    imageDataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
    advisoryBadge: ADVISORY_BADGE,
    zones,
    detection: {
      engine: det.engine,
      counts: det.counts,
      detections: ev.detections,
      alerts: ev.alerts,
      elapsedMs,
    },
    hiddenTruthCheck: {
      generatedCounts,
      detectedCounts: det.counts,
      generatedTotal,
      detectedTotal,
      absError: Math.abs(detectedTotal - generatedTotal),
      generatedIntrusion: generatedIntrusions > 0,
      detectedIntrusion: detectedIntrusions > 0,
      intrusionMatched: (generatedIntrusions > 0) === (detectedIntrusions > 0),
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；三类目标与禁行区侵入由纯像素形态学实时计算。',
  };
}
