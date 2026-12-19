// #07 图片轨迹溯源 · 现场程序化随机合成压测引擎（纯数值/枚举参数 -> 现场绘制多点位新抓拍图集+目标截片 -> 送入 appearance-fallback 实时重排）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { matchFallback, HEAD_MASK_RATIO } from './appearance-fallback.mjs';

const ALLOWED_KEYS = new Set(['seed', 'targetColor', 'cameras', 'distractors']);
const MAX_STRING_LEN = 64;
const W = 480;
const H = 270;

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

const COLOR_SPECS = {
  red:   { name: '酒红冲锋衣', upper: [206, 36, 48],  lower: [194, 158, 92],  bag: [34, 44, 62] },
  blue:  { name: '深蓝风衣',   upper: [28, 86, 212],  lower: [226, 224, 216], bag: [216, 112, 34] },
  amber: { name: '明黄外套',   upper: [236, 174, 24], lower: [32, 54, 134],   bag: [176, 42, 62] },
  green: { name: '翠绿夹克',   upper: [24, 162, 82],  lower: [32, 34, 42],    bag: [228, 194, 66] },
};
const COLOR_KEYS = ['red', 'blue', 'amber', 'green'];
const CAM_NAMES = [
  { id: 'CAM-01', name: '黎黄陂路北口' },
  { id: 'CAM-02', name: '巴公房子广场' },
  { id: 'CAM-03', name: '延庆里巷口' },
  { id: 'CAM-04', name: '江汉路步行段' },
  { id: 'CAM-05', name: '沿江步道南侧' },
];

class Canvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.rgba = new Uint8Array(w * h * 4);
    for (let i = 3; i < this.rgba.length; i += 4) this.rgba[i] = 255;
  }
  rect(x, y, w, h, rgb) {
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.ceil(x + w)), y1 = Math.min(this.h, Math.ceil(y + h));
    for (let py = y0; py < y1; py++) {
      let off = (py * this.w + x0) * 4;
      for (let px = x0; px < x1; px++, off += 4) {
        this.rgba[off] = rgb[0]; this.rgba[off + 1] = rgb[1]; this.rgba[off + 2] = rgb[2]; this.rgba[off + 3] = 255;
      }
    }
  }
  ellipse(cx, cy, rx, ry, rgb) {
    const x0 = Math.max(0, Math.floor(cx - rx)), y0 = Math.max(0, Math.floor(cy - ry));
    const x1 = Math.min(this.w - 1, Math.ceil(cx + rx)), y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = (px - cx) / Math.max(rx, 0.5), dy = (py - cy) / Math.max(ry, 0.5);
        if (dx * dx + dy * dy <= 1) {
          const off = (py * this.w + px) * 4;
          this.rgba[off] = rgb[0]; this.rgba[off + 1] = rgb[1]; this.rgba[off + 2] = rgb[2]; this.rgba[off + 3] = 255;
        }
      }
    }
  }
}

function drawStreetBg(cv, camIdx, seed) {
  const sky = [166 + (camIdx * 5) % 18, 178 + (seed % 12), 192];
  const ground = [158 + (camIdx * 4) % 16, 158 + (camIdx * 3) % 14, 156];
  cv.rect(0, 0, cv.w, Math.floor(cv.h * 0.27), sky);
  // 扫描区 y ∈ [0.28H, 0.93H] 保持干净均匀行底色以便前景准确分割
  for (let y = Math.floor(cv.h * 0.27); y < cv.h; y++) {
    const k = 1 - ((y - cv.h * 0.27) / (cv.h * 0.73)) * 0.08;
    cv.rect(0, y, cv.w, 1, [Math.round(ground[0] * k), Math.round(ground[1] * k), Math.round(ground[2] * k)]);
  }
  cv.rect(0, cv.h - 14, cv.w, 14, [24, 32, 46]);
}

function drawFigure(cv, cx, topY, h, spec) {
  const w = Math.round(h * 0.44);
  const headR = Math.round(h * 0.10);
  // 顶部 22% 头部轮廓（无五官，后续检索还会强制遮蔽）
  cv.ellipse(cx, topY + headR, headR, headR * 1.05, [212, 176, 148]);
  cv.ellipse(cx, topY + headR * 0.55, headR * 1.02, headR * 0.58, [46, 42, 40]);
  // 上衣
  cv.rect(cx - w * 0.46, topY + h * 0.21, w * 0.92, h * 0.37, spec.upper);
  // 侧背小包色块（增加外观辨识维度）
  cv.rect(cx + w * 0.14, topY + h * 0.34, w * 0.26, h * 0.18, spec.bag);
  // 下装双腿
  cv.rect(cx - w * 0.36, topY + h * 0.58, w * 0.30, h * 0.39, spec.lower);
  cv.rect(cx + w * 0.06, topY + h * 0.58, w * 0.30, h * 0.39, spec.lower);
}

function renderQueryPng(colorKey) {
  const qW = 96, qH = 192;
  const cv = new Canvas(qW, qH);
  cv.rect(0, 0, qW, qH, [158, 160, 162]);
  drawFigure(cv, Math.round(qW / 2), 10, qH - 18, COLOR_SPECS[colorKey]);
  return encodeRgbaPng(qW, qH, cv.rgba);
}

function renderCapturePng({ camIdx, includeTarget, targetColor, seed, r }) {
  const cv = new Canvas(W, H);
  drawStreetBg(cv, camIdx, seed);
  const otherColors = COLOR_KEYS.filter((k) => k !== targetColor);

  const slots = [92, 238, 386];
  const shuffled = [...slots].sort(() => r() - 0.5);
  if (includeTarget) {
    const tx = shuffled[0] + Math.round((r() - 0.5) * 30);
    const th = 128 + Math.round(r() * 16);
    const ty = Math.round(H * 0.34 + r() * 26);
    drawFigure(cv, tx, ty, th, COLOR_SPECS[targetColor]);
    // 1 名干扰行人
    const dx = shuffled[1] + Math.round((r() - 0.5) * 26);
    const dColor = otherColors[Math.floor(r() * otherColors.length)];
    drawFigure(cv, dx, Math.round(H * 0.35 + r() * 24), 124 + Math.round(r() * 14), COLOR_SPECS[dColor]);
  } else {
    // 纯干扰抓拍图：2 名非目标颜色行人
    for (let j = 0; j < 2; j++) {
      const dx = shuffled[j] + Math.round((r() - 0.5) * 26);
      const dColor = otherColors[(camIdx + j + seed) % otherColors.length];
      drawFigure(cv, dx, Math.round(H * 0.34 + r() * 24), 124 + Math.round(r() * 14), COLOR_SPECS[dColor]);
    }
  }
  return encodeRgbaPng(W, H, cv.rgba);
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
  if (body.targetColor !== undefined && body.targetColor !== null && body.targetColor !== '' && !COLOR_KEYS.includes(body.targetColor)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 targetColor：${COLOR_KEYS.join('/')}`), { status: 400 });
  }
}

function makeAnonCaptureId(seed, idx) {
  const hex = crypto.createHash('sha256').update(`cap:${seed}:${idx}`).digest('hex').slice(0, 2).toUpperCase();
  return `CAP-${String(idx + 1).padStart(2, '0')}${hex}`;
}

export function runLiveSynth(body = {}) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const r = makeRng(seed);
  const targetColor = COLOR_KEYS.includes(body.targetColor) ? body.targetColor : COLOR_KEYS[seed % COLOR_KEYS.length];
  const cameras = clampInt(body.cameras, 3, 5, 3 + (seed % 3));
  const distractors = clampInt(body.distractors, 2, 6, 3);

  const synthStart = performance.now();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig07-live-'));
  try {
    const queryBuf = renderQueryPng(targetColor);
    const queryPath = path.join(tmpDir, 'query.png');
    fs.writeFileSync(queryPath, queryBuf);
    const imageSha256 = crypto.createHash('sha256').update(queryBuf).digest('hex').slice(0, 16);

    const rawSpecs = [];
    const baseMin = 14 * 60 + 5 + (seed % 20);
    for (let i = 0; i < cameras; i++) {
      const cam = CAM_NAMES[i % CAM_NAMES.length];
      const pngBuf = renderCapturePng({ camIdx: i, includeTarget: true, targetColor, seed: seed + i * 17, r });
      const mm = baseMin + i * 4;
      const timeStr = `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}:12`;
      rawSpecs.push({
        cameraId: cam.id,
        cameraName: cam.name,
        timestamp: timeStr,
        pngBuf,
        hasTarget: true,
      });
    }
    for (let j = 0; j < distractors; j++) {
      const cam = CAM_NAMES[(cameras + j) % CAM_NAMES.length];
      const pngBuf = renderCapturePng({ camIdx: cameras + j, includeTarget: false, targetColor, seed: seed + 500 + j * 23, r });
      const mm = baseMin + j * 3 + 2;
      const timeStr = `${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}:40`;
      rawSpecs.push({
        cameraId: cam.id,
        cameraName: cam.name,
        timestamp: timeStr,
        pngBuf,
        hasTarget: false,
      });
    }

    // 按 seed 确定性打乱顺序并分配不可区分的匿名抓拍编号（不暴露目标/干扰身份）
    for (let i = rawSpecs.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [rawSpecs[i], rawSpecs[j]] = [rawSpecs[j], rawSpecs[i]];
    }

    const frames = rawSpecs.map((spec, idx) => {
      const id = makeAnonCaptureId(seed, idx);
      const fpath = path.join(tmpDir, `${id}.png`);
      fs.writeFileSync(fpath, spec.pngBuf);
      return {
        imageId: id,
        cameraId: spec.cameraId,
        cameraName: spec.cameraName,
        timestamp: spec.timestamp,
        imagePath: fpath,
        hasTarget: spec.hasTarget,
        imageDataUrl: `data:image/png;base64,${spec.pngBuf.toString('base64')}`,
        sha256: crypto.createHash('sha256').update(spec.pngBuf).digest('hex').slice(0, 12),
      };
    });
    const synthMs = +(performance.now() - synthStart).toFixed(1);

    // 严格仅送 PNG 文件路径进入本单 appearance-fallback 真实像素特征提取与跨镜相似度重排
    const detStart = performance.now();
    const galleryItems = frames.map((f) => ({ imageId: f.imageId, imagePath: f.imagePath, proposals: [] }));
    const res = matchFallback({
      queryImagePath: queryPath,
      crop: null,
      category: 'person',
      galleryItems,
      minScore: 0,
    });
    const elapsedMs = +(performance.now() - detStart).toFixed(1);

    const frameById = new Map(frames.map((f) => [f.imageId, f]));
    const threshold = 74;
    const ranked = (res.hits || []).map((h) => {
      const meta = frameById.get(h.imageId);
      return {
        imageId: h.imageId,
        cameraId: meta.cameraId,
        cameraName: meta.cameraName,
        timestamp: meta.timestamp,
        score: h.score,
        matched: h.score >= threshold,
        bbox: h.bbox,
        headMasked: h.headMasked,
        dimensions: h.dimensions,
        imageDataUrl: meta.imageDataUrl,
        sha256: meta.sha256,
      };
    });
    const matchedHits = ranked.filter((h) => h.matched);
    const trajectory = [...matchedHits].sort((a, b) => a.timestamp.localeCompare(b.timestamp));

    const tp = matchedHits.filter((h) => frameById.get(h.imageId)?.hasTarget).length;
    const fp = matchedHits.filter((h) => !frameById.get(h.imageId)?.hasTarget).length;
    const recallPct = Math.round((tp / Math.max(1, cameras)) * 1000) / 10;
    const precisionPct = matchedHits.length ? Math.round((tp / matchedHits.length) * 1000) / 10 : 0;

    return {
      ok: true,
      seed,
      params: { targetColor, targetColorLabel: COLOR_SPECS[targetColor].name, cameras, distractors, threshold },
      synthMs,
      elapsedMs,
      imageSha256,
      imageDataUrl: `data:image/png;base64,${queryBuf.toString('base64')}`,
      headMaskRatio: HEAD_MASK_RATIO,
      detection: {
        engine: res.engine,
        totalGallery: frames.length,
        matchedCount: matchedHits.length,
        ranked,
        trajectoryChain: trajectory.map((t) => `${t.timestamp} ${t.cameraName}(${t.score}%)`).join(' → '),
      },
      hiddenTruthCheck: {
        expectedTargetFrames: cameras,
        distractorFrames: distractors,
        truePositives: tp,
        falsePositives: fp,
        recallPct,
        precisionPct,
      },
      complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；跨镜重排严格遮蔽顶部22%头部区域，仅用衣着与空间色块计算。',
    };
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}
