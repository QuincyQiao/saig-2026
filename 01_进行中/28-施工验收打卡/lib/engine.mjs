// 透明可解释的「效果图 vs 现场图」比对验收引擎（纯本地、零依赖）
// 步骤：重采样→光照归一→逐元素区域色彩匹配→位移搜索→横幅倾角拟合→字形点阵核对→清单项核查→整体色彩分布
import { W, H, render, resample, hexToRgb, rgbToHex, textLayout, glyphBits } from './raster.mjs';
import { COLOR_NAME } from './points.mjs';

export const ENGINE_VERSION = 'fn-diff-1.0';
export const TH = {
  colorDist: 58,      // 像素与期望色距离阈值（RGB 欧氏距离）
  present: 0.6,       // 期望区域匹配率 ≥ 0.6 视为「在位」
  shiftFound: 0.7,    // 位移搜索后匹配率 ≥ 0.7 视为「找到但移位」
  shiftMin: 12,       // 位移 ≥ 12px（约画面 4%）视为摆位偏移
  shiftGain: 0.12,    // 移位后匹配率提升 ≥ 0.12 才判偏移
  absentBg: 0.5,      // 区域 ≥ 50% 像素呈「底层背景色」→ 缺项
  tiltDeg: 3.5,       // 横幅倾角 > 3.5° → 歪斜
  glyphBitsDiff: 3,   // 单字 15 点位中 ≥ 3 点不一致 → 文字错版
  globalSim: 55,      // 整体相似度 < 55 且无元素问题 → 疑似拍错点位
};

const dist = (a, i, c) => {
  const dr = a[i] - c[0], dg = a[i + 1] - c[1], db = a[i + 2] - c[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
};

const refCache = new Map();
function reference(point) {
  if (!refCache.has(point.id)) {
    const full = render(point.spec);
    const without = point.spec.elements.map((_, idx) => render({ ...point.spec, elements: point.spec.elements.map((e, k) => (k === idx ? { ...e, w: 0, h: 0 } : e)) }).data);
    refCache.set(point.id, { full, without });
  }
  return refCache.get(point.id);
}

function normalizeLight(photo, ref) {
  // 只用参考图中「背景」像素估计光照增益（中位数比值，抗遮挡）
  const ratios = [[], [], []];
  for (let i = 0; i < W * H; i += 7) {
    if (ref.id[i] !== -1) continue;
    for (let c = 0; c < 3; c++) ratios[c].push((photo.data[i * 3 + c] + 1) / (ref.data[i * 3 + c] + 1));
  }
  const gain = ratios.map((r) => {
    if (!r.length) return 1;
    r.sort((a, b) => a - b);
    return Math.min(1.6, Math.max(0.6, r[r.length >> 1]));
  });
  const data = new Uint8Array(photo.data.length);
  for (let i = 0; i < data.length; i++) data[i] = Math.min(255, Math.round(photo.data[i] / gain[i % 3]));
  return { data, gain };
}

function bboxOf(el) { return [el.x, el.y, el.w, el.h]; }
function iou(a, b) {
  const x0 = Math.max(a[0], b[0]), y0 = Math.max(a[1], b[1]);
  const x1 = Math.min(a[0] + a[2], b[0] + b[2]), y1 = Math.min(a[1] + a[3], b[1] + b[3]);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  return inter / Math.min(a[2] * a[3], b[2] * b[3]);
}

function matchFraction(img, pixels, rgb, dx = 0, dy = 0) {
  let hit = 0, n = 0;
  for (const i of pixels) {
    const x = (i % W) + dx, y = Math.floor(i / W) + dy;
    if (x < 0 || y < 0 || x >= W || y >= H) continue;
    n++;
    if (dist(img, (y * W + x) * 3, rgb) < TH.colorDist) hit++;
  }
  return { f: n ? hit / n : 0, inBounds: n / pixels.length };
}

function estimateTilt(img, el, rgb) {
  // 在扩展框内逐列寻找「期望色」上边缘，鲁棒直线拟合求倾角
  const pad = 26;
  const x0 = Math.max(0, Math.round(el.x)), x1 = Math.min(W, Math.round(el.x + el.w));
  const y0 = Math.max(0, Math.round(el.y - pad)), y1 = Math.min(H, Math.round(el.y + el.h + pad));
  const pts = [];
  for (let x = x0; x < x1; x += 2) {
    for (let y = y0; y < y1 - 1; y++) {
      if (dist(img, (y * W + x) * 3, rgb) < TH.colorDist && dist(img, ((y + 1) * W + x) * 3, rgb) < TH.colorDist) { pts.push([x, y]); break; }
    }
  }
  if (pts.length < 8) return null;
  const fit = (ps) => {
    const n = ps.length, mx = ps.reduce((s, p) => s + p[0], 0) / n, my = ps.reduce((s, p) => s + p[1], 0) / n;
    let sxy = 0, sxx = 0;
    for (const [x, y] of ps) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; }
    const k = sxx ? sxy / sxx : 0;
    return { k, b: my - k * mx };
  };
  let f = fit(pts);
  const kept = pts.filter(([x, y]) => Math.abs(y - (f.k * x + f.b)) < 5);
  if (kept.length >= 8) f = fit(kept);
  return { deg: (Math.atan(f.k) * 180) / Math.PI, samples: pts.length };
}

function checkGlyphs(img, el, dx, dy) {
  const layout = textLayout(el, el.text);
  const trgb = hexToRgb(el.textColor || '#FFFFFF');
  const wrong = [];
  layout.chars.forEach((ch, ci) => {
    const bits = glyphBits(ch.codePointAt(0));
    let diff = 0;
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < 3; gx++) {
        const cu = 0.12 + ((gx + 0.5) / 3) * 0.76;
        const u = layout.x + ci * layout.cell + cu * layout.cell;
        const v = layout.y + ((gy + 0.5) / 5) * layout.h;
        let on = 0, n = 0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const x = Math.round(el.x + u + dx + ox * 0.5), y = Math.round(el.y + v + dy + oy * 0.5);
            if (x < 0 || y < 0 || x >= W || y >= H) continue;
            n++;
            if (dist(img, (y * W + x) * 3, trgb) < 50) on++;
          }
        }
        const seen = n && on / n >= 0.5 ? 1 : 0;
        if (seen !== ((bits >> (gy * 3 + gx)) & 1)) diff++;
      }
    }
    if (diff >= TH.glyphBitsDiff) wrong.push({ index: ci + 1, char: ch, diffBits: diff });
  });
  return wrong;
}

function hueHist(data, step = 3) {
  const h = new Float64Array(13);
  let n = 0;
  for (let i = 0; i < W * H; i += step) {
    const r = data[i * 3] / 255, g = data[i * 3 + 1] / 255, b = data[i * 3 + 2] / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let bin = 12;
    if (d > 0.18 && mx > 0.2) {
      let hu = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hu = (hu * 60 + 360) % 360;
      bin = Math.floor(hu / 30);
    }
    h[bin]++; n++;
  }
  return Array.from(h, (v) => v / n);
}

function gridSimilarity(a, b) {
  const gx = 16, gy = 12, cw = W / gx, ch = H / gy;
  let total = 0;
  for (let j = 0; j < gy; j++) {
    for (let i = 0; i < gx; i++) {
      const sa = [0, 0, 0], sb = [0, 0, 0];
      let n = 0;
      for (let y = j * ch; y < (j + 1) * ch; y += 2) {
        for (let x = i * cw; x < (i + 1) * cw; x += 2) {
          const p = (y * W + x) * 3;
          for (let c = 0; c < 3; c++) { sa[c] += a[p + c]; sb[c] += b[p + c]; }
          n++;
        }
      }
      total += Math.hypot((sa[0] - sb[0]) / n, (sa[1] - sb[1]) / n, (sa[2] - sb[2]) / n);
    }
  }
  const mean = total / (gx * gy);
  return Math.round(100 * Math.exp(-mean / 60));
}

const cname = (hex) => COLOR_NAME[hex] || hex;
function nearestName(rgb) {
  let best = null, bd = 1e9;
  for (const hex of Object.keys(COLOR_NAME)) {
    const c = hexToRgb(hex);
    const d = Math.hypot(rgb[0] - c[0], rgb[1] - c[1], rgb[2] - c[2]);
    if (d < bd) { bd = d; best = hex; }
  }
  return bd < 70 ? COLOR_NAME[best] : rgbToHex(rgb);
}

/**
 * 比对：point（含效果图规格与清单）+ photo（任意尺寸 RGB）+ selfCheck（{itemId:boolean}）
 */
export function analyze(point, photoIn, selfCheck = {}) {
  const ref = reference(point);
  const photo0 = resample(photoIn);
  const { data: img, gain } = normalizeLight(photo0, ref.full);
  const els = point.spec.elements;
  const checks = [];
  const issues = [];

  els.forEach((el, idx) => {
    const body = [], all = [];
    for (let i = 0; i < W * H; i++) {
      if (ref.full.id[i] !== idx) continue;
      all.push(i);
      if (!ref.full.text[i]) body.push(i);
    }
    if (body.length < 30) return;
    const step = Math.max(1, Math.floor(body.length / 500));
    const sample = body.filter((_, k) => k % step === 0);
    const rgb = hexToRgb(el.color);
    const here = matchFraction(img, sample, rgb).f;
    // 位移搜索（±64px，步长 4），排除同色兄弟元素的位置
    const siblings = els.filter((o, k) => k !== idx && o.color === el.color).map(bboxOf);
    let best = { f: here, dx: 0, dy: 0 };
    for (let dy = -64; dy <= 64; dy += 4) {
      for (let dx = -64; dx <= 64; dx += 4) {
        if (!dx && !dy) continue;
        const bb = [el.x + dx, el.y + dy, el.w, el.h];
        if (siblings.some((s) => iou(bb, s) > 0.3)) continue;
        const m = matchFraction(img, sample, rgb, dx, dy);
        if (m.inBounds < 0.8) continue;
        const d = Math.hypot(dx, dy);
        if (m.f > best.f + 1e-9 || (Math.abs(m.f - best.f) < 1e-9 && d < Math.hypot(best.dx, best.dy))) best = { f: m.f, dx, dy };
      }
    }
    const shiftDist = Math.hypot(best.dx, best.dy);
    const check = { key: el.key, label: el.label, group: el.group || null, expectColor: el.color, matchRatio: +here.toFixed(3), bestShift: [best.dx, best.dy], bestRatio: +best.f.toFixed(3), result: 'ok' };
    const bbox = bboxOf(el);
    const push = (type, detail, extra = {}) => {
      check.result = type;
      issues.push({ type, key: el.key, label: el.label, group: el.group || null, detail, bbox: extra.bbox || bbox, evidence: extra.evidence || {} });
    };

    // ① 横幅倾角
    if (el.tilt) {
      const t = estimateTilt(img, el, rgb);
      check.tiltDeg = t ? +t.deg.toFixed(1) : null;
      if (t && Math.abs(t.deg) > TH.tiltDeg && (here >= 0.35 || best.f >= 0.35)) {
        push('tilt', `${el.label}歪斜约 ${Math.abs(t.deg).toFixed(1)}°（阈值 ${TH.tiltDeg}°），与效果图水平安装不符`, { evidence: { tiltDeg: +t.deg.toFixed(1), samples: t.samples } });
        checks.push(check);
        return;
      }
    }
    // ② 在位/偏移
    const moved = shiftDist >= TH.shiftMin && best.f >= TH.shiftFound && best.f - here >= TH.shiftGain;
    if (moved) {
      push('shift', `${el.label}摆位偏移 ${Math.round(shiftDist)}px（约画面 ${Math.round((shiftDist / W) * 100)}%，方向 ${best.dx > 0 ? '右' : best.dx < 0 ? '左' : ''}${best.dy > 0 ? '下' : best.dy < 0 ? '上' : ''}），区域匹配率 ${Math.round(here * 100)}% → 移位后 ${Math.round(best.f * 100)}%`,
        { bbox: [el.x + best.dx, el.y + best.dy, el.w, el.h], evidence: { dx: best.dx, dy: best.dy, ratioHere: here, ratioMoved: best.f } });
    } else if (here >= TH.present) {
      if (el.text) {
        // 允许 ±3px 对位微调（拍摄抖动），取差异最小的对位
        let wrong = null;
        for (let oy = -3; oy <= 3 && (!wrong || wrong.length); oy++) {
          for (let ox = -3; ox <= 3; ox++) {
            const w = checkGlyphs(img, el, ox, oy);
            const score = (ws) => ws.reduce((s, x) => s + x.diffBits, 0) + ws.length * 100;
            if (!wrong || score(w) < score(wrong)) wrong = w;
            if (!wrong.length) break;
          }
        }
        if (wrong.length) {
          push('text', `${el.label}文字与效果图「${el.text}」不一致：第 ${wrong.map((w) => w.index).join('、')} 字字形不符（期望「${wrong.map((w) => w.char).join('')}」）`, { evidence: { wrong } });
        }
      }
    } else {
      // ③ 缺项 vs 色偏：看区域像素更接近「底层背景」还是其他颜色
      const under = ref.without[idx];
      let bgLike = 0, sr = 0, sg = 0, sb = 0;
      for (const i of sample) {
        const u = [under[i * 3], under[i * 3 + 1], under[i * 3 + 2]];
        if (dist(img, i * 3, u) < TH.colorDist) bgLike++;
        sr += img[i * 3]; sg += img[i * 3 + 1]; sb += img[i * 3 + 2];
      }
      const fu = bgLike / sample.length;
      const mean = [sr / sample.length, sg / sample.length, sb / sample.length];
      if (fu >= TH.absentBg) {
        push('missing', `${el.label}缺失：期望区域 ${Math.round(fu * 100)}% 像素为底层背景色，未检出${cname(el.color)}物料`, { evidence: { bgRatio: fu } });
      } else {
        push('color', `${el.label}主色偏差：期望${cname(el.color)} ${el.color}，实测接近${nearestName(mean)} ${rgbToHex(mean)}（匹配率 ${Math.round(here * 100)}%）`, { evidence: { expect: el.color, measured: rgbToHex(mean), ratio: here } });
      }
    }
    checks.push(check);
  });

  // 数量核对（如灯箱 3 → 2）
  const groups = {};
  for (const e of els) if (e.group) groups[e.group] = (groups[e.group] || 0) + 1;
  for (const [g, n] of Object.entries(groups)) {
    const miss = issues.filter((i) => i.group === g && i.type === 'missing').length;
    if (miss) issues.filter((i) => i.group === g && i.type === 'missing').forEach((i) => { i.detail += `；${g}数量 应有 ${n} 实测 ${n - miss}`; });
  }

  // 现场清单项核查
  for (const item of point.checklist) {
    if (selfCheck[item.id] === false) issues.push({ type: 'checklist', key: item.id, label: item.label, detail: `自检清单未完成：${item.label}`, bbox: null, evidence: {} });
  }

  // 整体色彩分布
  const sim = gridSimilarity(img, ref.full.data);
  const ha = hueHist(img), hb = hueHist(ref.full.data);
  const hueOverlap = Math.round(ha.reduce((s, v, k) => s + Math.min(v, hb[k]), 0) * 100);
  if (!issues.some((i) => i.type !== 'checklist') && sim < TH.globalSim) {
    issues.push({ type: 'global', key: 'scene', label: '整体画面', detail: `整体画面相似度仅 ${sim}%（阈值 ${TH.globalSim}%），疑似拍错点位或整体布置与效果图不符`, bbox: [0, 0, W, H], evidence: { sim } });
  }

  const hasMissing = issues.some((i) => i.type === 'missing' || i.type === 'checklist');
  const hasMismatch = issues.some((i) => ['color', 'tilt', 'shift', 'text', 'global'].includes(i.type));
  const verdict = hasMissing ? 'missing' : hasMismatch ? 'mismatch' : 'pass';
  return {
    engine: ENGINE_VERSION,
    verdict,
    verdictLabel: { pass: '合格完成', missing: '缺项漏装', mismatch: '与效果图不符' }[verdict],
    needsReview: verdict !== 'pass',
    similarity: sim,
    hueOverlap,
    gain: gain.map((g) => +g.toFixed(3)),
    issues,
    checks,
    explain: [
      `光照归一增益 R${gain[0].toFixed(2)} G${gain[1].toFixed(2)} B${gain[2].toFixed(2)}（背景像素中位数比值）`,
      `逐元素核对 ${checks.length} 项：在位 ${checks.filter((c) => c.result === 'ok').length}，异常 ${checks.filter((c) => c.result !== 'ok').length}`,
      `整体 16×12 区域色彩相似度 ${sim}%，色相分布重合 ${hueOverlap}%`,
      `自检清单 ${point.checklist.length - issues.filter((i) => i.type === 'checklist').length}/${point.checklist.length} 项完成`,
    ],
    thresholds: TH,
  };
}
