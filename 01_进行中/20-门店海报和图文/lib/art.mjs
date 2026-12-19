// 原创矢量插画库：全部由代码绘制（无位图、无外部素材、无人物肖像）。
// 每个插画在固定的本地坐标系中绘制，通过 place() 缩放摆放。
import { g, path, circle, ellipse, rect, line, lin, rad, rng, tf, M, rectCmds, ellipseCmds, text } from './scene.mjs';

export const C = {
  terracotta: '#B5432F', terraDeep: '#8E2F22', terraDark: '#5E1D14', clay: '#C9603F',
  paper: '#F4EAD5', paperLight: '#FBF5E8', paperDeep: '#E8D6B3',
  ink: '#2B1D16', inkSoft: '#5A4536',
  gold: '#F2B84B', goldDeep: '#D98E25', roe: '#EBA431', roeLight: '#FFE5A0', roeDark: '#B86F17',
  noodle: '#EFCB82', noodleLight: '#F8E0A6', noodleDark: '#D3A158',
  sauce: '#5E2C14', sauceDark: '#3E1B0B', sauceLight: '#8C4A22',
  green: '#6FA046', greenLight: '#B9DB86', plum: '#5B1A1A', plumLight: '#9A3A2A', celadon: '#5E7F6E', blue: '#2F5D7C',
};

// 将本地坐标插画按 (x, y, scale) 放置
export const place = (node, x, y, s = 1, rot = 0) => g([node], { tf: rot ? tf(M.t(x, y), M.r(rot), M.s(s)) : tf(M.t(x, y), M.s(s)) });

// 多个小圆合并为一个路径（纸纹、芝麻、气泡），减少节点
function dotsPath(pts) {
  const d = [];
  for (const [x, y, r] of pts) d.push(...ellipseCmds(x, y, r, r));
  return d;
}

// ---------- 纸纹 ----------
export function paperGrain(w, h, { color = '#7A5A3A', op = 0.08, n = 900, seed = 3, rmin = 0.15, rmax = 0.6 } = {}) {
  const r = rng(seed);
  const pts = [];
  for (let i = 0; i < n; i++) pts.push([r() * w, r() * h, rmin + r() * (rmax - rmin)]);
  return { t: 'path', d: dotsPath(pts), fill: color, op };
}

// ---------- 金色鱼籽 ----------
export function roe(x, y, r, k = 0) {
  return [
    circle(x, y, r, { fill: C.roe, stroke: C.roeDark, sw: r * 0.14 }),
    circle(x - r * 0.32, y - r * 0.34, r * 0.34, { fill: C.roeLight }),
    k % 3 === 0 ? circle(x + r * 0.3, y + r * 0.3, r * 0.18, { fill: '#F7C766', op: 0.8 }) : null,
  ];
}
export function roeCluster(cx, cy, rx, ry, n, r0, seed = 11) {
  const R = rng(seed);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R());
    pts.push([cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, r0 * (0.82 + R() * 0.36)]);
  }
  pts.sort((a, b) => a[1] - b[1]);
  return g(pts.map(([x, y, r], i) => roe(x, y, r, i)));
}

// ---------- 葱花、黄瓜丝 ----------
function scallions(cx, cy, rx, ry, n, seed) {
  const R = rng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R());
    const x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d, r = 7 + R() * 4;
    out.push(ellipse(x, y, r, r * 0.75, { fill: C.greenLight, stroke: C.green, sw: 3.4 }));
  }
  return out;
}
function cucumbers(cx, cy, n, seed) {
  const R = rng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = cx + (R() - 0.5) * 120, y = cy + (R() - 0.5) * 50, rot = -40 + R() * 80, len = 70 + R() * 40;
    out.push(g([rect(-len / 2, -5, len, 10, { rx: 5, fill: '#4F8A35' }), rect(-len / 2 + 4, -2, len - 8, 4, { rx: 2, fill: C.greenLight })], { tf: tf(M.t(x, y), M.r(rot)) }));
  }
  return out;
}

// ---------- 面条 ----------
function noodleStrands(seed, { x0 = 120, x1 = 880, y0 = 170, y1 = 420, n = 46, colors = [C.noodleLight, C.noodle, C.noodleDark], w = [8, 11] } = {}) {
  const R = rng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const sx = x0 + R() * (x1 - x0), sy = y0 + R() * (y1 - y0);
    const dx = 90 + R() * 160, amp = 18 + R() * 26, dir = R() > 0.5 ? 1 : -1;
    const d = `M${sx - dx} ${sy + amp * dir} C ${sx - dx * 0.5} ${sy - amp * dir * 1.4}, ${sx - dx * 0.1} ${sy + amp * dir * 1.6}, ${sx + dx * 0.25} ${sy} S ${sx + dx * 0.8} ${sy - amp * dir}, ${sx + dx} ${sy + amp * 0.3}`;
    out.push(path(d, { fill: 'none', stroke: colors[i % colors.length], sw: w[0] + R() * (w[1] - w[0]), cap: 'round' }));
  }
  return out;
}

// ---------- 蒸汽 ----------
export function steam(xs, top, bottom, { color = '#FFF4E0', op = 0.5, sw = 13 } = {}) {
  return g(xs.map((x, i) => {
    const h = bottom - top, a = i % 2 ? 22 : -22;
    return path(`M${x} ${bottom} C ${x + a} ${bottom - h * 0.25}, ${x - a} ${bottom - h * 0.45}, ${x} ${bottom - h * 0.6} S ${x - a} ${bottom - h * 0.9}, ${x + a * 0.5} ${top}`, { fill: 'none', stroke: color, sw, cap: 'round' });
  }), { op });
}

// ---------- 筷子 ----------
export function chopsticks(x1, y1, x2, y2, gap = 26) {
  const one = (ox, oy) => {
    const ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    const len = Math.hypot(x2 - x1, y2 - y1);
    return g([
      path(`M0 -9 L${len} -5 L${len} 5 L0 9 Z`, { fill: '#3B2418' }),
      path(`M${len * 0.72} -6 L${len} -5 L${len} 5 L${len * 0.72} 6 Z`, { fill: '#D9B98A' }),
      rect(len * 0.02, -9.5, len * 0.06, 19, { fill: C.gold }),
    ], { tf: tf(M.t(x1 + ox, y1 + oy), M.r(ang)) });
  };
  return g([one(0, 0), one(gap * 0.4, gap)]);
}

// ========== 1. 老汉口风味陶碗 · 鱼籽炸酱面（本地坐标约 0..1000 × 100..860）==========
export const ZJ_ANCHORS = { noodles: [360, 350], sauce: [430, 245], roe: [615, 190], greens: [215, 248] };
export function zhajiangBowl({ seed = 5, withSteam = true, withChopsticks = true } = {}) {
  const mound = [
    ['M', 112, 334], ['C', 150, 236, 320, 168, 500, 164], ['C', 680, 168, 850, 236, 888, 334],
    ['C', 888, 377, 713, 414, 500, 414], ['C', 287, 414, 112, 377, 112, 334], ['Z'],
  ];
  const band = [];
  // 碗身回纹带：沿二次曲线排布的小菱形与圆点
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    const x = (1 - t) * (1 - t) * 112 + 2 * (1 - t) * t * 500 + t * t * 888;
    const y = (1 - t) * (1 - t) * 420 + 2 * (1 - t) * t * 548 + t * t * 420;
    if (i % 2) band.push(path(`M${x} ${y - 13} L${x + 12} ${y} L${x} ${y + 13} L${x - 12} ${y} Z`, { fill: '#F1DDB8' }));
    else band.push(circle(x, y, 5.5, { fill: '#F1DDB8' }));
  }
  return g([
    ellipse(500, 862, 430, 46, { fill: '#2A0E08', op: 0.28 }),
    // 碗身
    path('M78 332 C 92 560, 258 768, 382 794 L 618 794 C 742 768, 908 560, 922 332 Z', {
      fill: lin(78, 0, 922, 0, [[0, '#D0613F'], [0.45, '#B5432F'], [1, '#6E2418']]),
    }),
    path('M110 410 Q 500 560 890 410', { fill: 'none', stroke: '#F1DDB8', sw: 4 }),
    path('M126 470 Q 500 628 874 470', { fill: 'none', stroke: '#F1DDB8', sw: 4 }),
    g(band, { op: 0.95 }),
    path('M160 520 Q 300 690 420 740', { fill: 'none', stroke: '#FFFFFF', sw: 18, cap: 'round', op: 0.12 }),
    // 圈足
    path('M392 790 L608 790 L596 842 Q500 856 404 842 Z', { fill: '#5E1D14' }),
    // 碗口（米白釉）
    ellipse(500, 332, 422, 92, { fill: '#EAD5AF' }),
    ellipse(500, 338, 398, 80, { fill: '#4A1E10' }),
    ellipse(500, 346, 380, 70, { fill: '#3A170C' }),
    // 面堆
    g([
      { t: 'path', d: mound, fill: lin(0, 164, 0, 414, [[0, '#F6D894'], [1, '#D9A75E']]) },
      ...noodleStrands(seed),
    ], { clip: mound }),
    // 黄瓜丝
    ...cucumbers(250, 262, 12, seed + 2),
    // 炸酱
    path('M360 236 C 368 196, 430 176, 486 180 C 548 172, 610 186, 628 222 C 646 258, 600 286, 540 282 C 486 300, 420 292, 386 270 C 362 258, 354 248, 360 236 Z', {
      fill: lin(0, 176, 0, 300, [[0, C.sauceLight], [1, C.sauceDark]]),
    }),
    { t: 'path', d: dotsPath([[410, 228, 9], [452, 206, 8], [498, 244, 10], [560, 212, 9], [596, 246, 8], [430, 262, 7], [520, 270, 8], [470, 222, 6]]), fill: '#9A5528' },
    { t: 'path', d: dotsPath([[404, 222, 3], [446, 200, 3], [492, 238, 3.5], [554, 206, 3], [514, 264, 3]]), fill: '#D9925A', op: 0.9 },
    // 鱼籽堆
    roeCluster(585, 208, 92, 36, 64, 11, seed + 7),
    // 葱花
    ...scallions(680, 268, 70, 34, 10, seed + 9),
    ...scallions(330, 300, 50, 20, 5, seed + 13),
    withChopsticks ? chopsticks(610, 300, 1060, 40) : null,
    withSteam ? steam([380, 500, 630], 30, 170, { op: 0.55 }) : null,
  ]);
}

// ========== 2. 白瓷蓝边碗 · 麻酱热干面 ==========
export function hotDryBowl({ seed = 21, withSteam = true } = {}) {
  const mound = [
    ['M', 118, 334], ['C', 160, 240, 320, 176, 500, 172], ['C', 680, 176, 840, 240, 882, 334],
    ['C', 882, 377, 707, 412, 500, 412], ['C', 293, 412, 118, 377, 118, 334], ['Z'],
  ];
  const R = rng(seed);
  const radish = [];
  for (let i = 0; i < 20; i++) {
    const x = 330 + R() * 340, y = 210 + R() * 120, s = 11 + R() * 6;
    radish.push(g([rect(-s / 2, -s / 2, s, s, { rx: 2, fill: i % 2 ? '#D9473A' : '#E8735A' })], { tf: tf(M.t(x, y), M.r(R() * 90)) }));
  }
  const sesame = [];
  for (let i = 0; i < 40; i++) sesame.push(ellipse(260 + R() * 480, 200 + R() * 140, 4, 2.2, { fill: '#FFF2D6' }));
  const pattern = [];
  for (let i = 0; i < 9; i++) {
    const x = 200 + i * 75;
    const y = 470 + Math.sin((i / 8) * Math.PI) * 60;
    pattern.push(path(`M${x - 22} ${y} C ${x - 10} ${y - 24}, ${x + 10} ${y - 24}, ${x + 22} ${y} C ${x + 10} ${y + 24}, ${x - 10} ${y + 24}, ${x - 22} ${y} Z`, { fill: 'none', stroke: C.blue, sw: 4 }));
    pattern.push(circle(x, y, 5, { fill: C.blue }));
  }
  return g([
    ellipse(500, 862, 430, 46, { fill: '#3A2A1A', op: 0.22 }),
    path('M78 332 C 92 560, 258 768, 382 794 L 618 794 C 742 768, 908 560, 922 332 Z', {
      fill: lin(78, 0, 922, 0, [[0, '#FFFDF7'], [0.55, '#F1E8D6'], [1, '#C9BBA0']]),
    }),
    path('M100 400 Q 500 560 900 400', { fill: 'none', stroke: C.blue, sw: 7 }),
    g(pattern, { op: 0.85 }),
    path('M300 760 Q 500 800 700 760', { fill: 'none', stroke: C.blue, sw: 5, op: 0.8 }),
    path('M392 790 L608 790 L596 842 Q500 856 404 842 Z', { fill: '#BFAF93' }),
    ellipse(500, 332, 422, 92, { fill: '#FFFDF8', stroke: C.blue, sw: 9 }),
    ellipse(500, 340, 396, 78, { fill: '#D8C9AA' }),
    g([
      { t: 'path', d: mound, fill: lin(0, 172, 0, 412, [[0, '#EDC777'], [1, '#C9924A']]) },
      ...noodleStrands(seed, { colors: ['#F2D08A', '#E0AE5E', '#C98E45'], n: 54, w: [7, 10] }),
    ], { clip: mound }),
    // 芝麻酱
    path('M300 250 C 360 200, 470 196, 540 220 C 620 200, 700 230, 690 270 C 680 310, 560 300, 500 312 C 420 324, 320 306, 300 280 C 294 268, 294 258, 300 250 Z', { fill: '#B87C43', op: 0.95 }),
    path('M330 262 C 400 236, 470 250, 520 240 C 580 228, 640 246, 660 262', { fill: 'none', stroke: '#DDAA6C', sw: 12, cap: 'round' }),
    path('M360 288 C 430 270, 520 292, 610 276', { fill: 'none', stroke: '#9B6230', sw: 8, cap: 'round' }),
    ...sesame,
    ...radish,
    ...scallions(560, 250, 140, 50, 14, seed + 3),
    withSteam ? steam([400, 520, 640], 40, 180, { op: 0.6 }) : null,
  ]);
}

// ========== 3. 冰镇酸梅汤玻璃杯（本地 0..400 × 0..900）==========
export function plumGlass({ seed = 31 } = {}) {
  const R = rng(seed);
  const glass = 'M60 110 L340 110 L312 846 Q200 870 88 846 Z';
  const liquid = [['M', 68, 230], ['L', 332, 230], ['L', 306, 830], ['Q', 200, 852, 94, 830], ['Z']];
  const ice = [];
  for (const [x, y, s, r] of [[120, 270, 86, -12], [230, 250, 80, 14], [170, 360, 74, 30], [260, 380, 66, -20]]) {
    ice.push(g([rect(-s / 2, -s / 2, s, s, { rx: 12, fill: '#FFFFFF', op: 0.28, stroke: '#FFFFFF', sw: 3 })], { tf: tf(M.t(x, y), M.r(r)) }));
  }
  const osmanthus = [];
  for (let i = 0; i < 14; i++) {
    const x = 90 + R() * 220, y = 226 + R() * 30;
    osmanthus.push(g([0, 90, 180, 270].map((a) => ellipse(0, -5, 3.6, 6, { fill: C.gold })).map((e, k) => g([e], { tf: M.r(k * 90) })), { tf: tf(M.t(x, y), M.r(R() * 90)) }));
  }
  const drops = [];
  for (let i = 0; i < 26; i++) drops.push([80 + R() * 230, 300 + R() * 520, 3 + R() * 5]);
  return g([
    ellipse(200, 856, 160, 22, { fill: '#2A0E08', op: 0.25 }),
    // 吸管
    g([rect(-11, -330, 22, 560, { rx: 11, fill: '#F4EAD5' }), rect(-11, -330, 22, 40, { rx: 11, fill: C.terracotta }), rect(-11, -250, 22, 30, { fill: C.terracotta }), rect(-11, -170, 22, 30, { fill: C.terracotta })], { tf: tf(M.t(250, 330), M.r(14)) }),
    { t: 'path', d: liquid, fill: lin(0, 230, 0, 850, [[0, '#A8452F'], [0.35, '#7A2420'], [1, '#3E1012']]) },
    ellipse(200, 232, 132, 16, { fill: '#C45A3C' }),
    ...ice,
    ...osmanthus,
    path(glass, { fill: '#FFFFFF', op: 0.12, stroke: '#FFF7EA', sw: 6 }),
    path('M92 140 L 116 800', { fill: 'none', stroke: '#FFFFFF', sw: 16, cap: 'round', op: 0.35 }),
    path('M300 160 L 286 520', { fill: 'none', stroke: '#FFFFFF', sw: 6, cap: 'round', op: 0.3 }),
    { t: 'path', d: dotsPath(drops), fill: '#FFFFFF', op: 0.35 },
    ellipse(200, 110, 140, 14, { fill: 'none', stroke: '#FFF7EA', sw: 5 }),
    path('M96 836 Q200 858 304 836 L 300 852 Q 200 874 100 852 Z', { fill: '#FFFFFF', op: 0.25 }),
  ]);
}

// ========== 4. 鲜卤：藕片 + 卤蛋（本地 0..600 × 0..300）==========
export function lotusSlice(x, y, r) {
  const holes = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
    holes.push(ellipse(x + Math.cos(a) * r * 0.56, y + Math.sin(a) * r * 0.5, r * 0.17, r * 0.15, { fill: '#5E2F14' }));
  }
  return g([
    ellipse(x, y, r, r * 0.88, { fill: '#9E5F2E' }),
    ellipse(x, y - r * 0.04, r * 0.94, r * 0.82, { fill: lin(x - r, y, x + r, y, [[0, '#D19A62'], [1, '#B07040']]) }),
    ...holes,
    ellipse(x, y, r * 0.13, r * 0.11, { fill: '#5E2F14' }),
  ]);
}
export function luPlate() {
  return g([
    ellipse(300, 210, 290, 70, { fill: '#2A0E08', op: 0.2 }),
    ellipse(300, 190, 290, 76, { fill: '#FBF5E8', stroke: C.blue, sw: 8 }),
    ellipse(300, 190, 230, 54, { fill: '#EEE3CC' }),
    lotusSlice(190, 150, 74),
    lotusSlice(300, 128, 70),
    lotusSlice(250, 196, 66),
    // 卤蛋（对半）
    ellipse(420, 178, 66, 48, { fill: '#8B4B23' }),
    ellipse(420, 174, 54, 38, { fill: '#C98E55' }),
    circle(420, 176, 24, { fill: '#E8A73A' }),
    ...scallions(320, 160, 140, 40, 6, 77),
  ]);
}

// ========== 5. 江城街景纹理（本地 0..2000 × 0..420，基线 y=360）==========
export function cityscape({ color = C.terraDark, op = 0.5, water = true } = {}) {
  const parts = [];
  const st = { fill: color };
  // 里分民居
  for (let i = 0; i < 9; i++) {
    const x = 40 + i * 70, h = 70 + ((i * 37) % 40);
    parts.push(rect(x, 360 - h, 62, h, st));
    parts.push(path(`M${x - 6} ${360 - h} L${x + 31} ${360 - h - 26} L${x + 68} ${360 - h} Z`, st));
  }
  // 江汉关钟楼
  parts.push(rect(700, 220, 180, 140, st));
  parts.push(rect(752, 120, 76, 100, st));
  parts.push(rect(762, 70, 56, 50, st));
  parts.push(path('M790 10 L812 70 L768 70 Z', st));
  // 黄鹤楼（五层飞檐）
  const tx = 1060;
  for (let k = 0; k < 5; k++) {
    const w = 190 - k * 30, y = 330 - k * 52;
    parts.push(rect(tx - w / 2 + 14, y - 30, w - 28, 34, st));
    parts.push(path(`M${tx - w / 2 - 24} ${y - 22} Q ${tx - w / 2} ${y - 28} ${tx - w / 2 + 10} ${y - 44} L ${tx + w / 2 - 10} ${y - 44} Q ${tx + w / 2} ${y - 28} ${tx + w / 2 + 24} ${y - 22} Z`, st));
  }
  parts.push(path(`M${tx - 10} 64 L${tx} 30 L${tx + 10} 64 Z`, st));
  parts.push(rect(tx - 110, 330, 220, 30, st));
  // 长江大桥：桥面 + 拱 + 桥头堡
  parts.push(rect(1240, 262, 760, 16, st));
  for (let k = 0; k < 6; k++) {
    const x = 1280 + k * 120;
    parts.push(path(`M${x} 278 L${x + 120} 278 L${x + 120} 360 L${x + 106} 360 Q ${x + 60} 290 ${x + 14} 360 L${x} 360 Z`, st));
  }
  for (const bx of [1240, 1960]) {
    parts.push(rect(bx - 22, 160, 44, 104, st));
    parts.push(path(`M${bx - 40} 168 L${bx} 120 L${bx + 40} 168 Z`, st));
    parts.push(rect(bx - 4, 96, 8, 26, st));
  }
  const out = [g(parts)];
  if (water) {
    for (let r = 0; r < 3; r++) {
      let d = `M0 ${378 + r * 16}`;
      for (let x = 0; x < 2000; x += 40) d += ` q 10 -8 20 0 t 20 0`;
      out.push(path(d, { fill: 'none', stroke: color, sw: 3 }));
    }
  }
  return g(out, { op });
}

// ---------- 印章 ----------
export function seal(x, y, s, chars = ['陶', '仙', '居', '面'], { fill = C.terracotta, fg = C.paperLight } = {}) {
  const cs = s * 0.36;
  return g([
    rect(x, y, s, s, { rx: s * 0.08, fill }),
    rect(x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, { rx: s * 0.05, fill: 'none', stroke: fg, sw: s * 0.025 }),
    text(x + s * 0.72, y + s * 0.47, chars[0], { size: cs, font: 'display', fill: fg, anchor: 'middle', wt: 0.03 }),
    text(x + s * 0.72, y + s * 0.85, chars[1], { size: cs, font: 'display', fill: fg, anchor: 'middle', wt: 0.03 }),
    text(x + s * 0.28, y + s * 0.47, chars[2], { size: cs, font: 'display', fill: fg, anchor: 'middle', wt: 0.03 }),
    text(x + s * 0.28, y + s * 0.85, chars[3], { size: cs, font: 'display', fill: fg, anchor: 'middle', wt: 0.03 }),
  ]);
}

// ---------- 小图标（贴士卡用）----------
export function icon(kind, x, y, s, color = C.terracotta) {
  const k = s / 100;
  const T = (n) => g([n], { tf: tf(M.t(x, y), M.s(k)) });
  if (kind === 'chili') return T(g([path('M30 30 C 70 20, 90 60, 60 90 C 50 100, 30 96, 40 80 C 56 60, 44 44, 30 30 Z', { fill: color }), path('M30 30 C 22 20, 26 10, 40 8', { fill: 'none', stroke: C.green, sw: 7, cap: 'round' })]));
  if (kind === 'bag') return T(g([rect(15, 35, 70, 58, { rx: 8, fill: color }), path('M32 35 C 32 10, 68 10, 68 35', { fill: 'none', stroke: color, sw: 7 })]));
  if (kind === 'info') return T(g([circle(50, 50, 42, { fill: color }), rect(45, 42, 10, 34, { rx: 4, fill: C.paperLight }), circle(50, 28, 6, { fill: C.paperLight })]));
  if (kind === 'ai') return T(g([rect(8, 18, 84, 64, { rx: 12, fill: color }), text(50, 63, 'AI', { size: 38, font: 'sansBold', fill: C.paperLight, anchor: 'middle' })]));
  if (kind === 'bowl') return T(g([path('M10 45 L90 45 C 88 75, 70 90, 50 90 C 30 90, 12 75, 10 45 Z', { fill: color }), path('M30 38 C 26 28, 34 22, 30 10 M50 38 C 46 28, 54 22, 50 10 M70 38 C 66 28, 74 22, 70 10', { fill: 'none', stroke: color, sw: 5, cap: 'round' })]));
  if (kind === 'cup') return T(g([path('M25 20 L75 20 L68 92 L32 92 Z', { fill: color }), rect(20, 12, 60, 10, { rx: 4, fill: color })]));
  if (kind === 'snack') return T(g([circle(50, 55, 36, { fill: color }), circle(50, 55, 13, { fill: C.paperLight })]));
  if (kind === 'pair') return T(g([circle(35, 30, 15, { fill: color }), circle(65, 30, 15, { fill: color }), path('M10 90 C 10 60, 60 60, 60 90 Z M40 90 C 40 60, 90 60, 90 90 Z', { fill: color })]));
  if (kind === 'swirl') return T(g([path('M50 15 C 85 15, 88 60, 60 66 C 38 70, 32 46, 50 42', { fill: 'none', stroke: color, sw: 8, cap: 'round' }), path('M44 34 L52 42 L42 50', { fill: 'none', stroke: color, sw: 8, cap: 'round', join: 'round' })]));
  return T(circle(50, 50, 40, { fill: color }));
}

// 虚线引导（菜单名与价格之间）
export function leader(x1, x2, y, color = C.inkSoft, w = 0.35, gap = 1.6) {
  if (x2 - x1 < 4) return null;
  return line(x1, y, x2, y, { stroke: color, sw: w, dash: [w, gap], cap: 'round', op: 0.7 });
}

// 双线装饰框 + 角花
export function frame(x, y, w, h, color, sw = 1, cornerSize = 10) {
  const c = cornerSize;
  const corners = [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].map(([cx, cy, sx, sy]) =>
    path(`M${cx + sx * c * 0.15} ${cy + sy * c} L${cx + sx * c * 0.15} ${cy + sy * c * 0.15} L${cx + sx * c} ${cy + sy * c * 0.15} M${cx + sx * c * 0.45} ${cy + sy * c * 0.45} L${cx + sx * c * 0.45 + sx * c * 0.25} ${cy + sy * c * 0.45} L${cx + sx * c * 0.45 + sx * c * 0.25} ${cy + sy * c * 0.45 + sy * c * 0.25}`, { fill: 'none', stroke: color, sw: sw * 1.4 }));
  return g([
    { t: 'path', d: rectCmds(x, y, w, h), fill: 'none', stroke: color, sw },
    { t: 'path', d: rectCmds(x + sw * 3, y + sw * 3, w - sw * 6, h - sw * 6), fill: 'none', stroke: color, sw: sw * 0.5 },
    ...corners,
  ]);
}
export { rad };
