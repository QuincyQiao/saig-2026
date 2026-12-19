// #09 抓拍图片检索 · 现场程序化随机合成压测引擎（纯参数 -> 带位置/尺度/色值扰动与背景噪声的现场合成 PNG -> 前景连通域真实像素提取建索引 -> 自然语言实时检索）
import crypto from 'node:crypto';
import { encode } from '../vision/codec.mjs';
import { analyze } from '../vision/features.mjs';
import { parse, match, cameras, cameraId, describe, notice } from '../public/query.mjs';

const ALLOWED_KEYS = new Set(['seed', 'queryColor', 'queryAction', 'totalFrames', 'query']);
const MAX_STRING_LEN = 64;
const W = 720;
const H = 420;

const COLOR_RGB = {
  '红': [224, 38, 46],
  '蓝': [34, 96, 214],
  '黄': [236, 200, 42],
  '绿': [36, 168, 92],
  '白': [242, 244, 246],
  '黑': [30, 34, 42],
};
const UPPER_KEYS = ['红', '蓝', '黄', '绿', '白'];
const LOWER_KEYS = ['黑', '蓝', '白', '绿'];
const ACTIONS = ['双肩包', '拉杆箱', '雨伞', '电动车'];

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function jitterRgb(base, r, delta = 10) {
  return [
    clampByte(base[0] + (r() * 2 - 1) * delta),
    clampByte(base[1] + (r() * 2 - 1) * delta),
    clampByte(base[2] + (r() * 2 - 1) * delta),
  ];
}

function validateInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('请求体必须为 JSON 对象'), { status: 400 });
  }
  const unknown = Object.keys(body).filter((k) => !ALLOWED_KEYS.has(k));
  if (unknown.length > 0) {
    throw Object.assign(
      new Error(`仅接受有限数值/枚举参数，不接受图片或未知字段：${unknown.join(', ')}`),
      { status: 400 },
    );
  }
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined || v === null) continue;
    if (typeof v === 'object') {
      throw Object.assign(new Error(`参数 ${k} 仅接受有限数值/枚举，不接受对象或二进制数据`), { status: 400 });
    }
    if (typeof v === 'string' && v.length > MAX_STRING_LEN) {
      throw Object.assign(new Error(`仅接受有限数值/枚举参数，不接受图片或超长字符串字段（${k} 超过 ${MAX_STRING_LEN} 字符）`), { status: 400 });
    }
  }
  if (body.queryColor !== undefined && body.queryColor !== null && body.queryColor !== '' && !UPPER_KEYS.includes(body.queryColor)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 queryColor：${UPPER_KEYS.join('/')}`), { status: 400 });
  }
  if (body.queryAction !== undefined && body.queryAction !== null && body.queryAction !== '' && !ACTIONS.includes(body.queryAction)) {
    throw Object.assign(new Error(`仅接受有限枚举参数 queryAction：${ACTIONS.join('/')}`), { status: 400 });
  }
}

function fillRectNoisy(rgb, x, y, w, h, c, r, noiseAmp = 4) {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w)), y1 = Math.min(H, Math.ceil(y + h));
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const i = (py * W + px) * 3;
      const n = noiseAmp > 0 ? Math.round((r() * 2 - 1) * noiseAmp) : 0;
      rgb[i] = clampByte(c[0] + n);
      rgb[i + 1] = clampByte(c[1] + n);
      rgb[i + 2] = clampByte(c[2] + n);
    }
  }
}

function fillEllipseNoisy(rgb, cx, cy, rx, ry, c, r, noiseAmp = 4, topHalfOnly = false) {
  const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(W, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(H, Math.ceil(topHalfOnly ? cy : cy + ry));
  const rx2 = rx * rx || 1, ry2 = ry * ry || 1;
  for (let py = y0; py < y1; py++) {
    const dy = py - cy;
    const ny = (dy * dy) / ry2;
    for (let px = x0; px < x1; px++) {
      const dx = px - cx;
      if ((dx * dx) / rx2 + ny <= 1) {
        const i = (py * W + px) * 3;
        const n = noiseAmp > 0 ? Math.round((r() * 2 - 1) * noiseAmp) : 0;
        rgb[i] = clampByte(c[0] + n);
        rgb[i + 1] = clampByte(c[1] + n);
        rgb[i + 2] = clampByte(c[2] + n);
      }
    }
  }
}

function drawStreet(rgb, camIdx, seed, r) {
  const walls = [[142, 162, 174], [154, 158, 168], [138, 160, 158], [150, 154, 168]];
  const grounds = [[164, 168, 170], [156, 162, 166], [160, 168, 164], [152, 158, 164]];
  const wallBase = jitterRgb(walls[(camIdx + seed) % walls.length], r, 6);
  const groundBase = jitterRgb(grounds[(camIdx + seed) % grounds.length], r, 6);
  // Wall band + subtle architectural facade panels (natural contrast, noisy background)
  fillRectNoisy(rgb, 0, 0, W, 156, wallBase, r, 7);
  const panelCol = wallBase.map((v) => clampByte(v - 22));
  const glassCol = wallBase.map((v) => clampByte(v - 12));
  for (let x = 18 + (seed % 34); x < W; x += 140) {
    fillRectNoisy(rgb, x, 18, 104, 120, panelCol, r, 6);
    fillRectNoisy(rgb, x + 10, 30, 84, 58, glassCol, r, 6);
  }
  // Curb + textured pavement with per-pixel sensor noise
  fillRectNoisy(rgb, 0, 152, W, 8, wallBase.map((v) => clampByte(v + 16)), r, 5);
  fillRectNoisy(rgb, 0, 160, W, H - 182, groundBase, r, 8);
  // Subtle paving tile seams
  const seamCol = groundBase.map((v) => clampByte(v - 14));
  for (let y = 195; y < H - 30; y += 52) {
    fillRectNoisy(rgb, 0, y, W, 2, seamCol, r, 4);
  }
  fillRectNoisy(rgb, 0, H - 22, W, 22, [30, 62, 76], r, 4);
}

// Natural multi-part silhouette rendering with XY jitter, scale jitter, RGB ±10 jitter, and micro-noise.
// Zero single-pixel sentinel markers.
function drawJitteredPerson(rgb, cx, top, scale, spec, r) {
  const s = scale;
  const upperRgb = jitterRgb(COLOR_RGB[spec.upper] || COLOR_RGB['红'], r, 10);
  const lowerRgb = jitterRgb(COLOR_RGB[spec.lower] || COLOR_RGB['黑'], r, 10);
  const itemRgb = jitterRgb(COLOR_RGB[spec.itemColor] || COLOR_RGB['黑'], r, 10);
  const skinRgb = jitterRgb([216, 162, 126], r, 9);
  const shoeRgb = jitterRgb([34, 42, 52], r, 6);
  const y = top;

  // Umbrella: curved dome canopy above head/left shoulder + shaft (multi-thousand-pixel natural shape)
  if (spec.action === '雨伞') {
    fillRectNoisy(rgb, cx - 45 * s, y - 22 * s, 4 * s, 126 * s, [46, 54, 64], r, 4);
    fillEllipseNoisy(rgb, cx - 46 * s, y - 2 * s, 68 * s, 38 * s, itemRgb, r, 5, true);
    fillRectNoisy(rgb, cx - 108 * s, y - 8 * s, 124 * s, 10 * s, itemRgb, r, 5);
  }

  // E-scooter: two round wheels + colored fairing body + handlebar on left side
  if (spec.action === '电动车') {
    const wheelRim = jitterRgb([148, 162, 164], r, 6);
    const tireDark = jitterRgb([24, 34, 44], r, 5);
    fillEllipseNoisy(rgb, cx - 134 * s, y + 194 * s, 22 * s, 22 * s, tireDark, r, 4);
    fillEllipseNoisy(rgb, cx - 134 * s, y + 194 * s, 12 * s, 12 * s, wheelRim, r, 4);
    fillEllipseNoisy(rgb, cx - 64 * s, y + 194 * s, 22 * s, 22 * s, tireDark, r, 4);
    fillEllipseNoisy(rgb, cx - 64 * s, y + 194 * s, 12 * s, 12 * s, wheelRim, r, 4);
    fillRectNoisy(rgb, cx - 144 * s, y + 146 * s, 88 * s, 46 * s, itemRgb, r, 5);
    fillRectNoisy(rgb, cx - 146 * s, y + 132 * s, 56 * s, 14 * s, tireDark, r, 4);
    fillRectNoisy(rgb, cx - 64 * s, y + 114 * s, 8 * s, 46 * s, tireDark, r, 4);
    fillRectNoisy(rgb, cx - 76 * s, y + 108 * s, 36 * s, 7 * s, tireDark, r, 4);
  }

  // Head & hair (top 20% will be blacked out by analyze() before feature extraction)
  fillEllipseNoisy(rgb, cx, y + 21 * s, 19 * s, 21 * s, skinRgb, r, 4);
  fillEllipseNoisy(rgb, cx, y + 14 * s, 20 * s, 14 * s, [34, 38, 44], r, 4, true);

  // Torso & shoulders
  fillRectNoisy(rgb, cx - 32 * s, y + 44 * s, 64 * s, 74 * s, upperRgb, r, 5);
  // Upper sleeves (left & right)
  const sleeveH = spec.garment === 'T恤' ? 34 * s : 68 * s;
  fillRectNoisy(rgb, cx - 44 * s, y + 48 * s, 16 * s, sleeveH, upperRgb, r, 5);
  fillRectNoisy(rgb, cx + 28 * s, y + 48 * s, 16 * s, sleeveH, upperRgb, r, 5);
  // Exposed forearms when wearing short-sleeve T-shirt
  if (spec.garment === 'T恤') {
    fillRectNoisy(rgb, cx - 42 * s, y + 82 * s, 14 * s, 36 * s, skinRgb, r, 5);
    fillRectNoisy(rgb, cx + 28 * s, y + 82 * s, 14 * s, 36 * s, skinRgb, r, 5);
  }

  // Lower body: long skirt vs two separate trouser legs
  if (spec.bottom === '长裙') {
    fillRectNoisy(rgb, cx - 38 * s, y + 118 * s, 76 * s, 74 * s, lowerRgb, r, 5);
    fillRectNoisy(rgb, cx - 22 * s, y + 190 * s, 14 * s, 16 * s, skinRgb, r, 4);
    fillRectNoisy(rgb, cx + 8 * s, y + 190 * s, 14 * s, 16 * s, skinRgb, r, 4);
  } else {
    fillRectNoisy(rgb, cx - 27 * s, y + 118 * s, 22 * s, 86 * s, lowerRgb, r, 5);
    fillRectNoisy(rgb, cx + 5 * s, y + 118 * s, 22 * s, 86 * s, lowerRgb, r, 5);
  }

  // Normal dark shoes (zero reflective sole markers)
  fillRectNoisy(rgb, cx - 29 * s, y + 202 * s, 24 * s, 16 * s, shoeRgb, r, 4);
  fillRectNoisy(rgb, cx + 5 * s, y + 202 * s, 24 * s, 16 * s, shoeRgb, r, 4);

  // Backpack: framed pack + pocket shading + warm brass/tan clasp rectangle (area ~110px, noisy)
  if (spec.action === '双肩包') {
    const seamCol = [26, 38, 52];
    const claspRgb = jitterRgb([232, 194, 138], r, 8);
    fillRectNoisy(rgb, cx - 22 * s, y + 60 * s, 44 * s, 58 * s, seamCol, r, 4);
    fillRectNoisy(rgb, cx - 20 * s, y + 62 * s, 40 * s, 54 * s, itemRgb, r, 5);
    fillRectNoisy(rgb, cx - 16 * s, y + 68 * s, 32 * s, 5 * s, itemRgb.map((v) => clampByte(v + 36)), r, 4);
    fillRectNoisy(rgb, cx - 16 * s, y + 96 * s, 32 * s, 16 * s, itemRgb.map((v) => clampByte(v - 28)), r, 4);
    fillRectNoisy(rgb, cx - 7 * s, y + 78 * s, 14 * s, 8 * s, claspRgb, r, 5);
  }

  // Rolling suitcase: upright wheeled case + telescoping handle on right side
  if (spec.action === '拉杆箱') {
    const trimCol = [28, 42, 54];
    fillRectNoisy(rgb, cx + 76 * s, y + 118 * s, 6 * s, 36 * s, [56, 66, 76], r, 4);
    fillRectNoisy(rgb, cx + 55 * s, y + 150 * s, 54 * s, 60 * s, trimCol, r, 4);
    fillRectNoisy(rgb, cx + 57 * s, y + 152 * s, 50 * s, 56 * s, itemRgb, r, 5);
    for (const rx of [65, 77, 89]) {
      fillRectNoisy(rgb, cx + rx * s, y + 160 * s, 3 * s, 40 * s, itemRgb.map((v) => clampByte(v + 28)), r, 4);
    }
    fillEllipseNoisy(rgb, cx + 66 * s, y + 213 * s, 6 * s, 6 * s, trimCol, r, 3);
    fillEllipseNoisy(rgb, cx + 98 * s, y + 213 * s, 6 * s, 6 * s, trimCol, r, 3);
  }
}

export function runLiveSynth(body = {}) {
  validateInput(body);

  const seed = clampInt(body.seed, 1, 999999, crypto.randomInt(1000, 999999));
  const r = makeRng(seed);
  const queryColor = UPPER_KEYS.includes(body.queryColor) ? body.queryColor : UPPER_KEYS[seed % UPPER_KEYS.length];
  const queryAction = ACTIONS.includes(body.queryAction) ? body.queryAction : ACTIONS[seed % ACTIONS.length];
  const totalFrames = clampInt(body.totalFrames, 6, 10, 8);
  const customQuery = typeof body.query === 'string' && body.query.trim() ? body.query.trim() : '';
  const queryText = customQuery || `穿${queryColor}色外套 ${queryAction}`;

  // 先用本单真实 query.mjs 解析器校验检索句（拦截任何身份查询企图）
  const filters = parse(queryText);

  const synthStart = performance.now();
  const targetCount = Math.min(3, Math.max(2, Math.floor(totalFrames / 3)));
  const targetIndices = new Set();
  while (targetIndices.size < targetCount) {
    targetIndices.add(Math.floor(r() * totalFrames));
  }

  const rawFrames = [];
  for (let i = 0; i < totalFrames; i++) {
    const isTarget = targetIndices.has(i);
    const otherUpper = UPPER_KEYS.filter((c) => c !== queryColor);
    const otherAction = ACTIONS.filter((a) => a !== queryAction);
    const spec = isTarget
      ? {
          upper: queryColor,
          lower: LOWER_KEYS[(seed + i) % LOWER_KEYS.length],
          garment: '外套',
          bottom: '裤子',
          action: queryAction,
          itemColor: ['黑', '红', '蓝', '白'][(seed + i) % 4],
        }
      : {
          upper: otherUpper[(seed + i) % otherUpper.length],
          lower: LOWER_KEYS[(seed + i * 2) % LOWER_KEYS.length],
          garment: i % 2 === 0 ? '外套' : 'T恤',
          bottom: '裤子',
          action: otherAction[(seed + i) % otherAction.length],
          itemColor: ['黑', '蓝', '绿', '白'][(seed + i) % 4],
        };

    const camIdx = (seed + i) % cameras.length;
    const cam = cameraId(camIdx);
    const hh = 9 + ((seed + i * 2) % 10);
    const mm = (seed * 7 + i * 11) % 60;
    const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;

    const rgb = Buffer.alloc(W * H * 3);
    drawStreet(rgb, camIdx, seed + i, r);
    // Position jitter (±18px XY) + scale jitter (0.92..1.08) + RGB ±10 jitter inside drawJitteredPerson
    const baseCx = 300 + r() * 140;
    const baseTop = 122 + r() * 28;
    const cx = Math.round(baseCx + (r() * 2 - 1) * 18);
    const top = Math.round(baseTop + (r() * 2 - 1) * 18);
    const scale = +(0.92 + r() * 0.16).toFixed(3);
    drawJitteredPerson(rgb, cx, top, scale, spec, r);

    const pngBuf = encode({ w: W, h: H, rgb });
    const groundTruth = {
      camera: cam,
      time: timeStr,
      people: [{
        upper: spec.upper,
        lower: spec.lower,
        garment: spec.bottom === '长裙' ? '上衣' : spec.garment,
        bottom: spec.bottom,
        items: spec.action ? [{ kind: spec.action, color: spec.itemColor }] : [],
      }],
    };
    rawFrames.push({
      id: `LIVE-${String(i + 1).padStart(2, '0')}`,
      camera: cam,
      cameraName: cameras[camIdx],
      time: timeStr,
      groundTruth,
      pngBuf,
      sha256: crypto.createHash('sha256').update(pngBuf).digest('hex').slice(0, 12),
    });
  }
  const synthMs = +(performance.now() - synthStart).toFixed(1);

  // 严格只把纯 PNG 字节送入 vision/features.mjs 的 analyze() 建立临时索引，再走 query.mjs match() 检索
  const detStart = performance.now();
  const indexed = rawFrames.map((f) => {
    const feat = analyze(f.pngBuf, { sample: true, useNative: false });
    return {
      id: f.id,
      camera: f.camera,
      cameraName: f.cameraName,
      time: f.time,
      engine: feat.engine,
      people: feat.people,
      summary: feat.people.map(describe).join(' ｜ '),
      sha256: f.sha256,
    };
  });
  const hits = indexed.filter((row) => match(row, filters));
  const elapsedMs = +(performance.now() - detStart).toFixed(1);

  const hitSet = new Set(hits.map((h) => h.id));
  const expectedIds = rawFrames.filter((f) => match(f.groundTruth, filters)).map((f) => f.id);
  const tp = expectedIds.filter((id) => hitSet.has(id)).length;
  const fp = hits.filter((h) => !expectedIds.includes(h.id)).length;

  const gallery = indexed.map((row, idx) => ({
    ...row,
    matched: hitSet.has(row.id),
    imageDataUrl: `data:image/png;base64,${rawFrames[idx].pngBuf.toString('base64')}`,
  }));
  const firstHit = gallery.find((g) => g.matched);

  return {
    ok: true,
    seed,
    params: { queryColor, queryAction, queryText, totalFrames },
    notice,
    synthMs,
    elapsedMs,
    imageSha256: rawFrames[0]?.sha256 || '',
    imageDataUrl: firstHit?.imageDataUrl || gallery[0]?.imageDataUrl || '',
    detection: {
      engine: '前景连通域与区域像素统计（临时实时索引）',
      parsedFilters: filters,
      totalIndexed: indexed.length,
      hitCount: hits.length,
      hits,
      gallery,
    },
    hiddenTruthCheck: {
      expectedCount: expectedIds.length,
      detectedCount: hits.length,
      truePositives: tp,
      falsePositives: fp,
      matched: tp === expectedIds.length && fp === 0,
    },
    complianceNotice: '遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图；每张新图均带随机坐标/尺度/色彩扰动与背景噪声，先遮蔽顶部20%再由前景连通域与区域像素统计提取衣着及随身物品特征。',
  };
}
