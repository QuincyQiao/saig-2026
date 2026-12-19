// 平安街区 · 大客流风险提示 —— 前后端共用的纯函数分析内核（浏览器与 Node 同一份代码）
// 坐标统一为归一化 [0,1]，左上角原点；人体框 {x,y,w,h}；落脚点 = 框底边中点。

export const REVIEW_LABEL = '风险提示 · 待人工复核';

export const LEVELS = [
  { key: 'blue', name: '蓝', title: '常态', color: '#2563EB', text: '蓝色 · 常态' },
  { key: 'yellow', name: '黄', title: '关注', color: '#EAB308', text: '黄色 · 关注' },
  { key: 'orange', name: '橙', title: '拥挤提示', color: '#EA580C', text: '橙色 · 拥挤提示' },
  { key: 'red', name: '红', title: '高风险待复核', color: '#DC2626', text: '红色 · 高风险待复核' },
];
export const LEVEL_INDEX = { blue: 0, yellow: 1, orange: 2, red: 3 };

/** 默认阈值（演示用，现场由值班人员按点位实际情况调整）；人数或密度任一达到即触发该级 */
export const DEFAULT_THRESHOLDS = {
  yellow: { count: 18, density: 0.3 },
  orange: { count: 30, density: 0.5 },
  red: { count: 45, density: 0.75 },
};

const clamp01 = (v) => Math.max(0, Math.min(1, v));

export function footPoint(b) { return [clamp01(b.x + b.w / 2), clamp01(b.y + b.h)]; }

export function pointInPolygon([px, py], poly) {
  // 画面最右、最下沿仍属于画面。内部共享边维持半开判定，避免相邻区域重复计数。
  if (px === 1) px -= Number.EPSILON;
  if (py === 1) py -= Number.EPSILON;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** 多边形归一化面积（鞋带公式） */
export function polygonArea(poly) {
  let s = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) s += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  return Math.abs(s) / 2;
}

/** ROI 实地面积（㎡）：优先使用标定值 areaM2，否则按画面覆盖面积等比推算 */
export function roiAreaM2(roi, frameAreaM2 = 200) {
  if (roi.areaM2 > 0) return roi.areaM2;
  return +(polygonArea(roi.polygon) * frameAreaM2).toFixed(2);
}

export function validateThresholds(th) {
  const errs = [];
  for (const k of ['yellow', 'orange', 'red']) {
    const t = th?.[k];
    if (!t || !(t.count > 0) || !(t.density > 0)) errs.push(`${k} 阈值须为正数`);
  }
  if (!errs.length) {
    if (!(th.yellow.count < th.orange.count && th.orange.count < th.red.count)) errs.push('人数阈值须满足 黄 < 橙 < 红');
    if (!(th.yellow.density < th.orange.density && th.orange.density < th.red.density)) errs.push('密度阈值须满足 黄 < 橙 < 红');
  }
  return errs;
}

/** 四级预警判定：人数或密度任一达到阈值即进入该级（取最高级） */
export function levelFor({ count, density }, th = DEFAULT_THRESHOLDS) {
  let lv = 'blue';
  for (const k of ['yellow', 'orange', 'red']) {
    if (count >= th[k].count || (density != null && density >= th[k].density)) lv = k;
  }
  return lv;
}

export function levelMeta(key) { return LEVELS[LEVEL_INDEX[key] ?? 0]; }

export function maxLevel(levels) {
  return levels.reduce((m, l) => (LEVEL_INDEX[l] > LEVEL_INDEX[m] ? l : m), 'blue');
}

/** 某级别对应 ROI 的等效人数阈值（人数阈值与密度×面积取小） */
export function effectiveCountThreshold(levelKey, th, areaM2) {
  const t = th[levelKey];
  const byDensity = areaM2 > 0 ? Math.ceil(t.density * areaM2) : Infinity;
  return Math.min(t.count, byDensity);
}

/** 区域统计：人数、面积、密度、预警级别（框内匿名编号列表） */
export function roiStats(boxes, roi, { frameAreaM2 = 200, thresholds = DEFAULT_THRESHOLDS } = {}) {
  const ids = boxes.filter((b) => pointInPolygon(footPoint(b), roi.polygon)).map((b) => b.id);
  const areaM2 = roiAreaM2(roi, frameAreaM2);
  const density = areaM2 > 0 ? +(ids.length / areaM2).toFixed(3) : 0;
  const level = levelFor({ count: ids.length, density }, thresholds);
  return { roiId: roi.id, name: roi.name, count: ids.length, areaM2, density, level, ids };
}

/** 整体分析：整帧 + 各 ROI，最终级别取最高 */
export function analyzeFrame(boxes, point, thresholds = DEFAULT_THRESHOLDS) {
  const frameAreaM2 = point.frameAreaM2 || 200;
  const rois = (point.rois || []).map((r) => roiStats(boxes, r, { frameAreaM2, thresholds }));
  const totalDensity = +(boxes.length / frameAreaM2).toFixed(3);
  const frameLevel = levelFor({ count: boxes.length, density: totalDensity }, thresholds);
  const level = rois.length ? maxLevel(rois.map((r) => r.level)) : frameLevel;
  const primary = rois[0] || { roiId: 'frame', name: '整帧', count: boxes.length, areaM2: frameAreaM2, density: totalDensity, level: frameLevel };
  return { total: boxes.length, totalDensity, frameLevel, rois, primary, level, label: REVIEW_LABEL };
}

// ---------------- 出入口虚拟拌线：轨迹关联 + 穿越计数 ----------------

function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }

/**
 * 判断从 p0 移动到 p1 是否穿越拌线 a→b。
 * 约定：沿 a→b 方向看，右手侧为「进」侧（图像坐标 y 向下，水平线 a 左 b 右时，自上而下穿越记为进）。
 * @returns {1|-1|0} 1=进，-1=出，0=未穿越
 */
export function crossingDirection(p0, p1, line) {
  const { a, b } = line;
  const d0 = cross(a, b, p0), d1 = cross(a, b, p1);
  if (d0 === 0 || d1 === 0 || (d0 > 0) === (d1 > 0)) return 0;
  const e0 = cross(p0, p1, a), e1 = cross(p0, p1, b);
  if ((e0 > 0) === (e1 > 0)) return 0; // 未与线段相交（越过延长线不算）
  const dir = d1 > 0 ? 1 : -1;
  return line.invert ? -dir : dir;
}

/**
 * 帧间匿名轨迹关联（贪心最近邻 + 匀速预测），返回新轨迹与本帧穿越事件。
 * 轨迹编号 T001… 仅为匿名序号，不携带任何身份信息。
 * @param {{tracks:{tid:string,p:number[],v:number[],miss:number}[], nextId:number}} state
 * @param {number[][]} points 本帧落脚点（归一化）
 */
export function updateTracks(state, points, lines = [], { maxDist = 0.06, aspect = 16 / 9 } = {}) {
  const prev = state?.tracks || [];
  let nextId = state?.nextId || 1;
  const pairs = [];
  prev.forEach((t, i) => {
    const pred = [t.p[0] + t.v[0], t.p[1] + t.v[1]];
    points.forEach((p, j) => {
      const d = Math.hypot((p[0] - pred[0]) * aspect, p[1] - pred[1]); // 以画面高度为单位
      if (d <= maxDist) pairs.push([d, i, j]);
    });
  });
  pairs.sort((a, b) => a[0] - b[0]);
  const usedT = new Set(), usedP = new Set();
  const tracks = [];
  const events = [];
  for (const [, i, j] of pairs) {
    if (usedT.has(i) || usedP.has(j)) continue;
    usedT.add(i); usedP.add(j);
    const t = prev[i], p = points[j];
    for (const ln of lines) {
      const dir = crossingDirection(t.p, p, ln);
      if (dir) events.push({ tid: t.tid, lineId: ln.id, dir: dir > 0 ? 'in' : 'out' });
    }
    tracks.push({ tid: t.tid, p, v: [p[0] - t.p[0], p[1] - t.p[1]], miss: 0 });
  }
  points.forEach((p, j) => {
    if (!usedP.has(j)) tracks.push({ tid: `T${String(nextId++).padStart(3, '0')}`, p, v: [0, 0], miss: 0 });
  });
  prev.forEach((t, i) => {
    if (!usedT.has(i) && t.miss < 1) tracks.push({ ...t, p: [t.p[0] + t.v[0], t.p[1] + t.v[1]], miss: t.miss + 1 });
  });
  return { state: { tracks, nextId }, events };
}

// ---------------- 高斯密度热力图 ----------------

/**
 * 以人体落脚点为中心叠加二维高斯核，sigma 随框高自适应（近大远小）。
 * @returns {{gw:number, gh:number, grid:Float32Array, max:number}} grid 已归一化到 [0,1]
 */
export function densityGrid(boxes, { gw = 96, gh = 54, sigmaScale = 0.8 } = {}) {
  const grid = new Float32Array(gw * gh);
  for (const b of boxes) {
    const cx = (b.x + b.w / 2) * gw, cy = (b.y + b.h * 0.85) * gh;
    const sx = Math.max(1.2, b.h * gh * sigmaScale * 0.6), sy = Math.max(1.0, b.h * gh * sigmaScale * 0.45);
    const x0 = Math.max(0, Math.floor(cx - 3 * sx)), x1 = Math.min(gw - 1, Math.ceil(cx + 3 * sx));
    const y0 = Math.max(0, Math.floor(cy - 3 * sy)), y1 = Math.min(gh - 1, Math.ceil(cy + 3 * sy));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const dx = (x + 0.5 - cx) / sx, dy = (y + 0.5 - cy) / sy;
        grid[y * gw + x] += Math.exp(-0.5 * (dx * dx + dy * dy));
      }
  }
  let max = 0;
  for (const v of grid) if (v > max) max = v;
  // 以 2.2 人重叠作为满色上限，避免稀疏场景被归一化成“满屏红”
  const norm = Math.max(max, 2.2);
  for (let i = 0; i < grid.length; i++) grid[i] = grid[i] / norm;
  return { gw, gh, grid, max: +max.toFixed(3) };
}

/** 蓝 → 绿 → 黄 → 红 渐变（v∈[0,1]），返回 [r,g,b,a(0-255)] */
export function heatColor(v) {
  v = clamp01(v);
  const stops = [
    [0, [37, 99, 235]], [0.35, [22, 163, 74]], [0.65, [234, 179, 8]], [1, [220, 38, 38]],
  ];
  let i = 0;
  while (i < stops.length - 2 && v > stops[i + 1][0]) i++;
  const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
  const t = (v - t0) / (t1 - t0);
  const c = c0.map((x, k) => Math.round(x + (c1[k] - x) * t));
  const alpha = v < 0.04 ? 0 : Math.round(Math.min(1, v * 2.2) * 255);
  return [...c, alpha];
}

// ---------------- 未来 10 分钟趋势预测 ----------------

/** 加权最小二乘线性回归（越新的点权重越大） */
export function weightedRegression(xs, ys, decay = 0.85) {
  const n = xs.length;
  if (n === 0) return { slope: 0, intercept: 0, resid: 0 };
  if (n === 1) return { slope: 0, intercept: ys[0], resid: 0 };
  let sw = 0, sx = 0, sy = 0;
  const w = xs.map((_, i) => Math.pow(decay, n - 1 - i));
  for (let i = 0; i < n; i++) { sw += w[i]; sx += w[i] * xs[i]; sy += w[i] * ys[i]; }
  const mx = sx / sw, my = sy / sw;
  let sxx = 0, sxy = 0;
  for (let i = 0; i < n; i++) { sxx += w[i] * (xs[i] - mx) ** 2; sxy += w[i] * (xs[i] - mx) * (ys[i] - my); }
  const slope = sxx > 0 ? sxy / sxx : 0;
  const intercept = my - slope * mx;
  let se = 0;
  for (let i = 0; i < n; i++) se += w[i] * (ys[i] - (intercept + slope * xs[i])) ** 2;
  return { slope, intercept, resid: Math.sqrt(se / sw) };
}

/**
 * 基于最近时间序列（移动窗口加权回归）+ 出入口净流量，预测未来 horizon 分钟人数。
 * @param {{t:number, value:number, netFlow?:number}[]} series t 为毫秒时间戳
 * @param {{horizonMin?:number, windowSize?:number, thresholdCounts?:{orange:number, red:number}}} opt
 */
export function forecast(series, { horizonMin = 10, windowSize = 10, thresholdCounts = null } = {}) {
  const pts = [...series].sort((a, b) => a.t - b.t).slice(-windowSize);
  if (!pts.length) return { ok: false, reason: '暂无时间序列数据', points: [] };
  const t0 = pts[pts.length - 1].t;
  const xs = pts.map((p) => (p.t - t0) / 60000);
  const ys = pts.map((p) => p.value);
  const reg = weightedRegression(xs, ys);
  // 净流量斜率：近窗口内（进 - 出）/ 分钟
  const spanMin = xs.length > 1 ? xs[xs.length - 1] - xs[0] : 0;
  const flowSum = pts.slice(1).reduce((s, p) => s + (p.netFlow || 0), 0);
  const hasFlow = pts.some((p) => p.netFlow);
  const flowSlope = hasFlow && spanMin > 0 ? flowSum / spanMin : null;
  const slope = flowSlope == null ? reg.slope : 0.65 * reg.slope + 0.35 * flowSlope;
  const current = ys[ys.length - 1];
  const base = 0.5 * current + 0.5 * reg.intercept; // 当前观测与回归拟合值折中，抑制单帧抖动
  const points = [];
  for (let k = 1; k <= horizonMin; k++) {
    const v = Math.max(0, base + slope * k);
    const band = reg.resid * Math.sqrt(1 + k / Math.max(1, pts.length)) + 0.15 * Math.abs(slope) * k;
    points.push({ minute: k, t: t0 + k * 60000, value: +v.toFixed(1), lo: +Math.max(0, v - band).toFixed(1), hi: +(v + band).toFixed(1) });
  }
  const eta = {};
  const msgs = [];
  if (thresholdCounts) {
    for (const k of ['orange', 'red']) {
      const thr = thresholdCounts[k];
      if (thr == null) continue;
      if (current >= thr) { eta[k] = 0; continue; }
      if (slope > 0.05) {
        const m = (thr - base) / slope;
        eta[k] = m <= horizonMin ? +Math.max(0, m).toFixed(1) : null;
      } else eta[k] = null;
    }
    if (eta.red === 0) msgs.push(`当前已达红色阈值（${thresholdCounts.red} 人）`);
    else if (eta.red != null) msgs.push(`预计约 ${eta.red} 分钟后触达红色阈值（${thresholdCounts.red} 人）`);
    if (eta.orange === 0 && eta.red !== 0) msgs.push(`当前已达橙色阈值（${thresholdCounts.orange} 人）`);
    else if (eta.orange != null && eta.orange > 0) msgs.push(`预计约 ${eta.orange} 分钟后触达橙色阈值（${thresholdCounts.orange} 人）`);
    if (!msgs.length) msgs.push(slope > 0.05 ? '人数缓升，未来 10 分钟内预计不触达橙/红阈值' : '人数平稳或回落，未来 10 分钟内预计不触达橙/红阈值');
  }
  return {
    ok: true, method: hasFlow ? '移动窗口加权回归 + 出入口净流量' : '移动窗口加权回归',
    windowSize: pts.length, slopePerMin: +slope.toFixed(2), regressionSlope: +reg.slope.toFixed(2),
    flowSlope: flowSlope == null ? null : +flowSlope.toFixed(2), current, points, eta,
    message: msgs.join('；'), label: REVIEW_LABEL,
  };
}
