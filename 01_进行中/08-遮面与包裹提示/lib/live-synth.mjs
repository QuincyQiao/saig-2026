// #08 遮面与包裹提示 · 现场程序化随机合成压测引擎（纯数值/布尔参数 -> 现场绘制 PNG -> 仅送纯 PNG 字节入 vision-fallback 推理）
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { decode } from './codec.mjs';
import { analyze } from './vision-fallback.mjs';

const ALLOWED_KEYS = new Set(['seed', 'mask', 'package']);
const MAX_STRING_LEN = 64;
const W = 500;
const H = 300;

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

function encodeRgbPng(width, height, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 3 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function fillRect(rgb, x, y, w, h, c) {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w)), y1 = Math.min(H, Math.ceil(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const i = (py * W + px) * 3;
      rgb[i] = c[0]; rgb[i + 1] = c[1]; rgb[i + 2] = c[2];
    }
  }
}

function fillEllipse(rgb, cx, cy, rx, ry, c) {
  const x0 = Math.max(0, Math.floor(cx - rx)), y0 = Math.max(0, Math.floor(cy - ry));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx)), y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      const dx = (px - cx) / Math.max(rx, 0.5), dy = (py - cy) / Math.max(ry, 0.5);
      if (dx * dx + dy * dy <= 1) {
        const i = (py * W + px) * 3;
        rgb[i] = c[0]; rgb[i + 1] = c[1]; rgb[i + 2] = c[2];
      }
    }
  }
}

const COATS = [[53, 136, 136], [218, 109, 74], [98, 123, 186], [238, 193, 90], [120, 169, 128]];
const PARCEL_COLORS = [[180, 112, 56], [133, 57, 82], [37, 131, 119], [55, 92, 129]];

function renderScenePng({ mask, hasPackage, seed }) {
  const r = makeRng(seed);
  const rgb = Buffer.alloc(W * H * 3);

  // 街区傍晚背景：浅灰蓝街道中景，确保与人体轮廓和箱包有清晰对比
  const sky = [152 + (seed % 16), 166 + (seed % 14), 184];
  const road = [148 + (seed % 14), 156 + (seed % 12), 166];
  fillRect(rgb, 0, 0, W, 112, sky);
  // 两侧远景建筑剪影（保留中间人物活动走廊干净对比）
  fillRect(rgb, 0, 18, 92, 94, [66, 72, 90]);
  fillRect(rgb, W - 92, 22, 92, 90, [62, 68, 86]);
  for (let y = 112; y < H; y++) {
    const k = 1 - ((y - 112) / (H - 112)) * 0.14;
    fillRect(rgb, 0, y, W, 1, [Math.round(road[0] * k), Math.round(road[1] * k), Math.round(road[2] * k)]);
  }

  // 主体人体定位：严格契合 locate() 的肩/腰/双腿/头比例
  const size = Math.round(196 + (r() - 0.5) * 18); // ~187..205
  const cx = Math.round(250 + (r() - 0.5) * 44);   // 228..272
  const top = Math.round(272 - size);
  const coat = COATS[seed % COATS.length];
  const pants = [26, 36, 54];
  const shoe = [14, 18, 28];

  // 分离双腿（x ± 0.082 * size，中间留足背景缝隙）
  const legOff = size * 0.082;
  const legW = size * 0.056;
  fillRect(rgb, cx - legOff - legW * 0.5, top + size * 0.52, legW, size * 0.45, pants);
  fillRect(rgb, cx + legOff - legW * 0.5, top + size * 0.52, legW, size * 0.45, pants);
  // 鞋底（top + 0.96..0.995 * size）
  fillRect(rgb, cx - legOff - legW * 0.65, top + size * 0.955, legW * 1.3, size * 0.04, shoe);
  fillRect(rgb, cx + legOff - legW * 0.65, top + size * 0.955, legW * 1.3, size * 0.04, shoe);

  // 躯干与双肩（±0.145 * size，高度 0.21..0.52 * size）
  fillRect(rgb, cx - size * 0.15, top + size * 0.21, size * 0.30, size * 0.31, coat);
  // 手臂（向下贴近侧翼，若带大件包裹则朝向包裹一侧）
  const parcelSign = (seed % 2 === 0) ? 1 : -1;
  fillRect(rgb, cx - size * 0.20, top + size * 0.24, size * 0.055, size * 0.25, coat);
  fillRect(rgb, cx + size * 0.145, top + size * 0.24, size * 0.055, size * 0.25, coat);

  // 颈部（细颈，便于 taper 判定）
  fillRect(rgb, cx - size * 0.032, top + size * 0.165, size * 0.064, size * 0.05, mask ? [22, 28, 42] : [224, 168, 130]);

  // 头部区域（y = top + 0.01..0.165 * size）
  if (mask) {
    // 全脸不透明遮挡（深炭黑全罩头盔/面罩，零暖肤色像素露出）
    const maskTone = (seed % 3 === 0) ? [224, 232, 238] : [20, 26, 40];
    fillEllipse(rgb, cx, top + size * 0.088, size * 0.072, size * 0.082, maskTone);
    // 横向护目条（维持高不透明覆盖率与强边缘对比）
    fillRect(rgb, cx - size * 0.052, top + size * 0.072, size * 0.104, size * 0.024, [38, 46, 62]);
  } else {
    // 正常未遮挡：自然暖肤色轮廓（无五官）
    fillEllipse(rgb, cx, top + size * 0.095, size * 0.068, size * 0.074, [232, 174, 134]);
    // 顶部发冠（仅覆盖上方小部分，确保上下半脸大面积暖肤露脸）
    fillEllipse(rgb, cx, top + size * 0.032, size * 0.068, size * 0.028, [34, 32, 36]);
  }

  // 超大件包裹（精确落在 parcel() 检测窗口内且紧贴手部，与背景对比强）
  if (hasPackage) {
    const pColor = PARCEL_COLORS[seed % PARCEL_COLORS.length];
    const xStart = parcelSign > 0 ? (cx + size * 0.19) : (cx - size * 0.54);
    const pW = size * 0.35;
    const pY = top + size * 0.50;
    const pH = size * 0.39;
    fillRect(rgb, xStart, pY, pW, pH, pColor);
    // 提手连接手部
    fillRect(rgb, parcelSign > 0 ? (cx + size * 0.17) : (cx - size * 0.25), top + size * 0.46, size * 0.08, size * 0.05, [30, 34, 44]);
  }

  // 底部合规水印条（位于人体脚底之下）
  fillRect(rgb, 0, H - 18, W, 18, [16, 26, 44]);
  return encodeRgbPng(W, H, rgb);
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

export function runLiveSynth(body = {}) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const mask = body.mask !== undefined ? Boolean(body.mask) : ((seed % 2) === 0);
  const hasPackage = body.package !== undefined ? Boolean(body.package) : ((seed % 3) === 0);

  const synthStart = performance.now();
  const pngBuf = renderScenePng({ mask, hasPackage, seed });
  const synthMs = +(performance.now() - synthStart).toFixed(1);
  const imageSha256 = crypto.createHash('sha256').update(pngBuf).digest('hex').slice(0, 16);

  // 严格仅送 PNG 字节流解码后交由 vision-fallback.mjs 真实像素分析
  const detStart = performance.now();
  const decoded = decode(pngBuf);
  const bodies = analyze(decoded, null);
  const elapsedMs = +(performance.now() - detStart).toFixed(1);

  const primary = bodies[0] || null;
  const detectedMask = Boolean(primary?.covered);
  const detectedPackage = Boolean(primary?.parcel);

  const cues = [];
  if (detectedMask) cues.push('全脸遮挡特征（待持续停留核验）');
  if (detectedPackage) cues.push('携带超大件包裹轮廓');

  return {
    ok: true,
    seed,
    params: { mask, package: hasPackage },
    width: W,
    height: H,
    synthMs,
    elapsedMs,
    imageSha256,
    imageDataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
    detection: {
      engine: 'Node',
      bodyCount: bodies.length,
      bodies,
      covered: detectedMask,
      coverage: primary?.coverage ?? 0,
      parcel: primary?.parcel ?? null,
      cues,
      advisory: cues.length ? `审慎关注提示（待人工复核）：${cues.join(' + ')}` : '常规通行状态（未触发关注提示）',
    },
    hiddenTruthCheck: {
      generatedMask: mask,
      detectedMask,
      generatedPackage: hasPackage,
      detectedPackage,
      matched: detectedMask === mask && detectedPackage === hasPackage,
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；遮面覆盖率与大件包裹体积由纯像素算法实时测量。',
  };
}
