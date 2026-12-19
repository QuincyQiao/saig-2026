// 场景图：一份设计描述，同时编译为 SVG 与 PDF（保证两种格式像素级一致）。
import { glyphFor, measure, wrap } from './fonts.mjs';

// ---------- 路径 ----------
export function parsePath(d) {
  if (Array.isArray(d)) return d;
  const toks = String(d).match(/[MmLlHhVvCcSsQqTtZz]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) || [];
  const out = [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, lc = null, lq = null;
  const num = () => parseFloat(toks[i++]);
  while (i < toks.length) {
    if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === 'Z') { out.push(['Z']); x = sx; y = sy; lc = lq = null; continue; }
    if (C === 'M') { x = ox + num(); y = oy + num(); sx = x; sy = y; out.push(['M', x, y]); cmd = rel ? 'l' : 'L'; lc = lq = null; continue; }
    if (C === 'L') { x = ox + num(); y = oy + num(); out.push(['L', x, y]); lc = lq = null; continue; }
    if (C === 'H') { x = ox + num(); out.push(['L', x, y]); lc = lq = null; continue; }
    if (C === 'V') { y = oy + num(); out.push(['L', x, y]); lc = lq = null; continue; }
    if (C === 'C') {
      const a = [ox + num(), oy + num(), ox + num(), oy + num(), ox + num(), oy + num()];
      out.push(['C', ...a]); lc = [a[2], a[3]]; x = a[4]; y = a[5]; lq = null; continue;
    }
    if (C === 'S') {
      const c1 = lc ? [2 * x - lc[0], 2 * y - lc[1]] : [x, y];
      const a = [ox + num(), oy + num(), ox + num(), oy + num()];
      out.push(['C', c1[0], c1[1], ...a]); lc = [a[0], a[1]]; x = a[2]; y = a[3]; lq = null; continue;
    }
    if (C === 'Q') {
      const a = [ox + num(), oy + num(), ox + num(), oy + num()];
      out.push(['Q', ...a]); lq = [a[0], a[1]]; x = a[2]; y = a[3]; lc = null; continue;
    }
    if (C === 'T') {
      const c1 = lq ? [2 * x - lq[0], 2 * y - lq[1]] : [x, y];
      const a = [ox + num(), oy + num()];
      out.push(['Q', c1[0], c1[1], ...a]); lq = c1; x = a[0]; y = a[1]; lc = null; continue;
    }
    i++; // 未知指令，跳过
  }
  return out;
}

const K = 0.5522847498;
export function ellipseCmds(cx, cy, rx, ry) {
  return [
    ['M', cx + rx, cy],
    ['C', cx + rx, cy + K * ry, cx + K * rx, cy + ry, cx, cy + ry],
    ['C', cx - K * rx, cy + ry, cx - rx, cy + K * ry, cx - rx, cy],
    ['C', cx - rx, cy - K * ry, cx - K * rx, cy - ry, cx, cy - ry],
    ['C', cx + K * rx, cy - ry, cx + rx, cy - K * ry, cx + rx, cy],
    ['Z'],
  ];
}
export function rectCmds(x, y, w, h, r = 0) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  if (!r) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  const k = r * (1 - K);
  return [
    ['M', x + r, y], ['L', x + w - r, y], ['C', x + w - k, y, x + w, y + k, x + w, y + r],
    ['L', x + w, y + h - r], ['C', x + w, y + h - k, x + w - k, y + h, x + w - r, y + h],
    ['L', x + r, y + h], ['C', x + k, y + h, x, y + h - k, x, y + h - r],
    ['L', x, y + r], ['C', x, y + k, x + k, y, x + r, y], ['Z'],
  ];
}

// ---------- 变换 ----------
export const M = {
  id: () => [1, 0, 0, 1, 0, 0],
  mul: (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ],
  t: (x, y) => [1, 0, 0, 1, x, y],
  s: (sx, sy = sx) => [sx, 0, 0, sy, 0, 0],
  r: (deg, cx = 0, cy = 0) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return M.mul(M.mul(M.t(cx, cy), [c, s, -s, c, 0, 0]), M.t(-cx, -cy));
  },
};
// tf('t', x, y) 等组合
export function tf(...ops) {
  let m = M.id();
  for (const o of ops) m = M.mul(m, o);
  return m;
}

// ---------- 节点构造 ----------
export const rect = (x, y, w, h, st = {}) => ({ t: 'path', d: rectCmds(x, y, w, h, st.rx || 0), ...st });
export const circle = (cx, cy, r, st = {}) => ({ t: 'path', d: ellipseCmds(cx, cy, r, r), ...st });
export const ellipse = (cx, cy, rx, ry, st = {}) => ({ t: 'path', d: ellipseCmds(cx, cy, rx, ry), ...st });
export const path = (d, st = {}) => ({ t: 'path', d: parsePath(d), ...st });
export const line = (x1, y1, x2, y2, st = {}) => ({ t: 'path', d: [['M', x1, y1], ['L', x2, y2]], fill: 'none', ...st });
export const g = (children, st = {}) => ({ t: 'g', children: children.flat(Infinity).filter(Boolean), ...st });
export const image = (x, y, w, h, href, st = {}) => ({ t: 'image', x, y, w, h, href: String(href || ''), preserveAspectRatio: st.preserveAspectRatio || 'xMidYMid slice', ...st });
export const text = (x, y, str, st = {}) => ({ t: 'text', x, y, text: String(str), size: 10, font: 'sans', fill: '#000', anchor: 'start', ls: 0, ...st });
export const lin = (x1, y1, x2, y2, stops) => ({ grad: 'linear', x1, y1, x2, y2, stops });
export const rad = (cx, cy, r, stops) => ({ grad: 'radial', cx, cy, r, stops });

// 多行文本块：自动断行；返回 g 节点与实际高度
export function textBlock(x, y, str, maxW, st = {}) {
  const size = st.size || 10, lh = st.lh || size * 1.6, ls = st.ls || 0;
  const lines = wrap(str, st.font || 'sans', size, maxW, ls).slice(0, st.maxLines || 99);
  const nodes = lines.map((ln, i) => text(st.anchor === 'middle' ? x + 0 : x, y + i * lh, ln, { ...st, lh: undefined, maxLines: undefined }));
  return { node: g(nodes), height: lines.length * lh, lines };
}

// 自动缩字：文本超宽时缩小字号（现场改字不会溢出版面）
export function fitText(x, y, str, maxW, st = {}) {
  let size = st.size || 10;
  const min = st.minSize || size * 0.5;
  while (size > min && measure(str, st.font || 'sans', size, st.ls || 0) > maxW) size *= 0.96;
  return text(x, y, str, { ...st, size, minSize: undefined });
}

// 文本排版 -> 字形放置（两种渲染器共用）
export function layoutText(n) {
  const chars = [...n.text];
  const ls = n.ls || 0;
  const out = [];
  if (n.dir === 'v') {
    let y = n.y;
    for (const ch of chars) {
      const gl = glyphFor(n.font, ch);
      out.push({ ch, gl, x: n.x - (gl.adv * n.size) / 2, y: y + n.size * 0.88 });
      y += n.size + ls;
    }
    return { glyphs: out, width: n.size };
  }
  const w = measure(n.text, n.font, n.size, ls);
  let x = n.x - (n.anchor === 'middle' ? w / 2 : n.anchor === 'end' ? w : 0);
  for (const ch of chars) {
    const gl = glyphFor(n.font, ch);
    out.push({ ch, gl, x, y: n.y });
    x += gl.adv * n.size + ls;
  }
  return { glyphs: out, width: w };
}

export function collectText(nodes, out = []) {
  for (const n of [].concat(nodes)) {
    if (!n) continue;
    if (n.t === 'text') out.push(n.text);
    if (n.t === 'g') collectText(n.children, out);
  }
  return out;
}

export function walk(nodes, fn) {
  for (const n of [].concat(nodes)) {
    if (!n) continue;
    fn(n);
    if (n.t === 'g') walk(n.children, fn);
  }
}

// 可复现的伪随机（纸纹、鱼籽分布）
export function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
