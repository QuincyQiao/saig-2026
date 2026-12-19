// #05 异常聚集识别 · 现场程序化随机合成压测引擎（纯数值参数 -> 现场绘制广场聚集 PNG -> 仅送纯 PNG 字节入检测器）
import crypto from 'node:crypto';
import { W, H, encode, sampleRGB, clusters, palette } from '../vision/pixels.mjs';
import { analyze, defaults } from '../analysis.mjs';

const ALLOWED_KEYS = new Set(['seed', 'groupCount', 'spread']);
const ALLOWED_SPREADS = ['tight', 'medium', 'loose'];
const MAX_STRING_LEN = 64;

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

function drawRect(rgb, x, y, w, h, hex) {
  const end = Math.min(W, Math.round(x + w));
  const bottom = Math.min(H, Math.round(y + h));
  const r = (hex >> 16) & 255, g = (hex >> 8) & 255, b = hex & 255;
  for (let j = Math.max(0, Math.round(y)); j < bottom; j++) {
    for (let i = Math.max(0, Math.round(x)); i < end; i++) {
      const p = 3 * (j * W + i);
      rgb[p] = r; rgb[p + 1] = g; rgb[p + 2] = b;
    }
  }
}

function drawOval(rgb, x, y, a, b, hex) {
  for (let j = -b; j <= b; j++) {
    const r = Math.round(a * Math.sqrt(Math.max(0, 1 - (j / b) ** 2)));
    drawRect(rgb, x - r, y + j, r * 2 + 1, 1, hex);
  }
}

function drawPlazaBg(rgb, seed) {
  const tones = [0xe2dfd2, 0xd8e1e6, 0xdfe2d8];
  const base = tones[seed % tones.length];
  drawRect(rgb, 0, 0, W, H, base);
  for (let y = 0; y < H; y += 28) {
    for (let x = -(y % 2) * 24; x < W; x += 48) {
      drawRect(rgb, x, y, 47, 27, [0xdad9cd, 0xd4d8d4, 0xdedcd0, 0xd6dad8][(Math.abs(x * 7 + y * 3 + seed)) % 4]);
    }
  }
  // 广场边界与街区建筑上沿（严避 palette 外套六色）
  drawRect(rgb, 0, 0, W, 94, 0xcedde4);
  drawRect(rgb, 24, 12, 220, 74, 0x375b72);
  drawRect(rgb, 270, 12, 200, 74, 0x45697b);
  drawRect(rgb, 510, 12, 210, 74, 0x3b5f73);
  drawRect(rgb, 748, 12, 190, 74, 0x4c6f82);
  drawRect(rgb, 0, 118, W, 8, 0xb8bcb6);
  drawRect(rgb, 0, 466, W, 74, 0x586775);
  drawRect(rgb, 0, 462, W, 5, 0xfff5dc);
  // 底部程序化合成标识条
  drawRect(rgb, 14, 498, 220, 28, 0x1e293b);
}

function drawPerson(rgb, x, y, idx) {
  drawOval(rgb, x + 4, y + 12, 11, 5, 0xa3aaa4);
  for (const d of [-1, 1]) {
    drawRect(rgb, x + d * 4 - 2, y + 5, 5, 11, 0x324556);
    drawRect(rgb, x + d * 4 - 2, y + 14, 5, 3, 0x252f41);
  }
  drawOval(rgb, x, y, 8, 7, palette[idx % palette.length]);
  drawOval(rgb, x, y - 8, 6, 6, 0xdda27e);
  drawOval(rgb, x, y - 10, 6, 5, [0x293544, 0x513737, 0x383337][idx % 3]);
}

function sampleCrowdPoints(groupCount, spread, seed) {
  const r = makeRng(seed + 19);
  const cfg = {
    tight: { radiusX: 98, radiusY: 74, minDist: 25 },
    medium: { radiusX: 195, radiusY: 120, minDist: 36 },
    loose: { radiusX: 360, radiusY: 145, minDist: 56 },
  }[spread] || { radiusX: 180, radiusY: 110, minDist: 34 };

  // 尽量将中心放在中段/左侧通道（避开默认白名单午市/演出时段冲突，使时间 10:15:00 下能真实触发聚集分析）
  const cx = spread === 'loose' ? 480 : Math.round(250 + r() * 440);
  const cy = spread === 'loose' ? 285 : Math.round(230 + r() * 120);
  const pts = [];
  let minD = cfg.minDist;
  for (let pass = 0; pass < 3 && pts.length < groupCount; pass++) {
    let guard = 0;
    while (pts.length < groupCount && guard++ < 8000) {
      const ang = r() * Math.PI * 2;
      const rad = Math.sqrt(r());
      const px = Math.round(cx + Math.cos(ang) * cfg.radiusX * rad * (1 + pass * 0.22));
      const py = Math.round(cy + Math.sin(ang) * cfg.radiusY * rad * (1 + pass * 0.22));
      if (px < 72 || px > W - 72 || py < 142 || py > 432) continue;
      if (pts.every(([qx, qy]) => Math.hypot(px - qx, py - qy) >= minD)) {
        pts.push([px, py]);
      }
    }
    minD = Math.max(22, minD - 4);
  }
  return pts;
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
  if (body.spread !== undefined && body.spread !== null && body.spread !== '' && !ALLOWED_SPREADS.includes(body.spread)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 spread：${ALLOWED_SPREADS.join('/')}`), { status: 400 });
  }
}

export function runLiveSynth(body = {}, rules = defaults) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const spread = ['tight', 'medium', 'loose'].includes(body.spread) ? body.spread : (['tight', 'medium', 'loose'][seed % 3]);
  const defaultN = spread === 'tight' ? 16 : (spread === 'medium' ? 12 : 8);
  const groupCount = clampInt(body.groupCount, 4, 30, defaultN);

  const synthStart = performance.now();
  const rgb = Buffer.alloc(W * H * 3);
  drawPlazaBg(rgb, seed);
  const pts = sampleCrowdPoints(groupCount, spread, seed);
  pts.forEach(([x, y], i) => drawPerson(rgb, x, y, seed + i));
  const pngBuf = encode(rgb);
  const synthMs = +(performance.now() - synthStart).toFixed(1);
  const imageSha256 = crypto.createHash('sha256').update(pngBuf).digest('hex').slice(0, 16);

  // 严格仅将 PNG 字节流送入解码与像素色域聚集检测器
  const detStart = performance.now();
  const decodedRgb = sampleRGB(pngBuf);
  const detectedBoxes = clusters(decodedRgb);

  // 构造短时基线帧 + 持续滞留帧，走本单真实 analysis.mjs 算法计算团簇、密度与告警事件
  const baseCount = Math.min(3, detectedBoxes.length);
  const syntheticSeries = [
    { time: '10:12:00', boxes: detectedBoxes.slice(0, baseCount), image: null, engine: 'Node.js 像素聚集引擎' },
    { time: '10:12:30', boxes: detectedBoxes, image: null, engine: 'Node.js 像素聚集引擎' },
    { time: '10:14:00', boxes: detectedBoxes, image: null, engine: 'Node.js 像素聚集引擎' },
    { time: '10:15:30', boxes: detectedBoxes, image: null, engine: 'Node.js 像素聚集引擎' },
  ];
  const analyzed = analyze('live-synth', syntheticSeries, rules || defaults, `live-${seed}`);
  const latestFrame = analyzed.frames.at(-1);
  const elapsedMs = +(performance.now() - detStart).toFixed(1);

  return {
    ok: true,
    seed,
    params: { groupCount: pts.length, requestedCount: groupCount, spread },
    width: W,
    height: H,
    synthMs,
    elapsedMs,
    imageSha256,
    imageDataUrl: `data:image/png;base64,${pngBuf.toString('base64')}`,
    detection: {
      engine: 'Node.js 像素聚集引擎',
      totalBoxes: detectedBoxes.length,
      validCount: latestFrame.count,
      density: latestFrame.density,
      largestCluster: latestFrame.group,
      durationSec: latestFrame.duration,
      boxes: latestFrame.boxes,
      events: analyzed.events,
      triggered: analyzed.events.length > 0,
    },
    hiddenTruthCheck: {
      generatedCount: pts.length,
      detectedCount: detectedBoxes.length,
      absError: Math.abs(detectedBoxes.length - pts.length),
      expectedDenseAlert: spread === 'tight' && pts.length >= 10,
      detectedAlert: analyzed.events.length > 0,
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；聚集团簇与密度由 PNG 像素检测器实时计算。',
  };
}
