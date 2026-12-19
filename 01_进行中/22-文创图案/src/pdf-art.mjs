// Translate whitelisted SVG vector primitives (including sanitized AI motif SVGs) to pure PDF 1.4 vector operators.
import { cmyk } from './print-layout.mjs';

const n = (x) => {
  if (!Number.isFinite(x)) return '0';
  const r = Number(x.toFixed(5));
  return Object.is(r, -0) ? '0' : String(r);
};
const numbers = (text) =>
  (String(text || '').match(/-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/gi) || []).map(Number).filter(Number.isFinite);

const k = 0.55228475;

function safeHex(hex) {
  const s = String(hex || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s;
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
  return '#2B2320';
}

function rounded(x, y, w, h, rx, ry) {
  rx = Math.max(0, Math.min(rx || 0, Math.abs(w) / 2));
  ry = Math.max(0, Math.min(ry || rx || 0, Math.abs(h) / 2));
  const r = x + w;
  const b = y + h;
  const a = rx * (1 - k);
  const d = ry * (1 - k);
  return `${n(x + rx)} ${n(y)} m ${n(r - rx)} ${n(y)} l ${n(r - a)} ${n(y)} ${n(r)} ${n(y + d)} ${n(r)} ${n(y + ry)} c ` +
    `${n(r)} ${n(b - ry)} l ${n(r)} ${n(b - d)} ${n(r - a)} ${n(b)} ${n(r - rx)} ${n(b)} c ` +
    `${n(x + rx)} ${n(b)} l ${n(x + a)} ${n(b)} ${n(x)} ${n(b - d)} ${n(x)} ${n(b - ry)} c ` +
    `${n(x)} ${n(y + ry)} l ${n(x)} ${n(y + d)} ${n(x + a)} ${n(y)} ${n(x + rx)} ${n(y)} c h`;
}

function pathData(d) {
  const toks = String(d || '').match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) || [];
  let i = 0;
  let cmd = '';
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let lc = null;
  let lq = null;
  const out = [];
  const num = () => {
    const v = parseFloat(toks[i++]);
    return Number.isFinite(v) ? v : 0;
  };
  const emit = (op, ...args) => out.push(...args.map(n), op);

  while (i < toks.length) {
    if (/[A-Za-z]/.test(toks[i])) cmd = toks[i++];
    if (!cmd) { i++; continue; }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;

    if (C === 'Z') {
      emit('h');
      x = sx;
      y = sy;
      lc = null;
      lq = null;
      cmd = '';
      continue;
    }
    if (C === 'M') {
      if (i + 1 >= toks.length) break;
      x = ox + num();
      y = oy + num();
      sx = x;
      sy = y;
      emit('m', x, y);
      cmd = rel ? 'l' : 'L';
      lc = null;
      lq = null;
      continue;
    }
    if (C === 'L') {
      if (i + 1 >= toks.length) break;
      x = ox + num();
      y = oy + num();
      emit('l', x, y);
      lc = null;
      lq = null;
      continue;
    }
    if (C === 'H') {
      if (i >= toks.length) break;
      x = ox + num();
      emit('l', x, y);
      lc = null;
      lq = null;
      continue;
    }
    if (C === 'V') {
      if (i >= toks.length) break;
      y = oy + num();
      emit('l', x, y);
      lc = null;
      lq = null;
      continue;
    }
    if (C === 'C') {
      if (i + 5 >= toks.length) break;
      const x1 = ox + num(), y1 = oy + num();
      const x2 = ox + num(), y2 = oy + num();
      const nx = ox + num(), ny = oy + num();
      emit('c', x1, y1, x2, y2, nx, ny);
      lc = [x2, y2];
      lq = null;
      x = nx;
      y = ny;
      continue;
    }
    if (C === 'S') {
      if (i + 3 >= toks.length) break;
      const x1 = lc ? 2 * x - lc[0] : x;
      const y1 = lc ? 2 * y - lc[1] : y;
      const x2 = ox + num(), y2 = oy + num();
      const nx = ox + num(), ny = oy + num();
      emit('c', x1, y1, x2, y2, nx, ny);
      lc = [x2, y2];
      lq = null;
      x = nx;
      y = ny;
      continue;
    }
    if (C === 'Q') {
      if (i + 3 >= toks.length) break;
      const qx = ox + num(), qy = oy + num();
      const nx = ox + num(), ny = oy + num();
      emit('c', (x + 2 * qx) / 3, (y + 2 * qy) / 3, (nx + 2 * qx) / 3, (ny + 2 * qy) / 3, nx, ny);
      lq = [qx, qy];
      lc = null;
      x = nx;
      y = ny;
      continue;
    }
    if (C === 'T') {
      if (i + 1 >= toks.length) break;
      const qx = lq ? 2 * x - lq[0] : x;
      const qy = lq ? 2 * y - lq[1] : y;
      const nx = ox + num(), ny = oy + num();
      emit('c', (x + 2 * qx) / 3, (y + 2 * qy) / 3, (nx + 2 * qx) / 3, (ny + 2 * qy) / 3, nx, ny);
      lq = [qx, qy];
      lc = null;
      x = nx;
      y = ny;
      continue;
    }
    if (C === 'A') {
      if (i + 6 >= toks.length) break;
      const rx = Math.abs(num());
      const ry = Math.abs(num());
      num(); // x-axis-rotation
      num(); // large-arc
      const sweep = num();
      const u = ox + num();
      const w = oy + num();
      if (rx > 0.0001 && ry > 0.0001) {
        const dx = (u - x) / 2;
        const dy = (w - y) / 2;
        const sign = sweep ? 1 : -1;
        const a = (sign * dy * rx) / ry;
        const b = (-sign * dx * ry) / rx;
        const mx = x + dx + a;
        const my = y + dy + b;
        emit('c', x + k * a, y + k * b, mx - k * dx, my - k * dy, mx, my);
        emit('c', mx + k * dx, my + k * dy, u + k * a, w + k * b, u, w);
      } else {
        emit('l', u, w);
      }
      lc = null;
      lq = null;
      x = u;
      y = w;
      continue;
    }
    i++;
  }
  return out.join(' ');
}

function pointsPath(ptsStr, close) {
  const nums = numbers(ptsStr);
  const segs = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    segs.push(`${n(nums[i])} ${n(nums[i + 1])} ${i === 0 ? 'm' : 'l'}`);
  }
  if (!segs.length) return '';
  return segs.join(' ') + (close ? ' h' : '');
}

function shape(tag, a) {
  const x = +a.x || 0;
  const y = +a.y || 0;
  const w = +a.width || 0;
  const h = +a.height || 0;
  switch (tag) {
    case 'line':
      return `${n(+a.x1 || 0)} ${n(+a.y1 || 0)} m ${n(+a.x2 || 0)} ${n(+a.y2 || 0)} l`;
    case 'rect':
      return a.rx || a.ry ? rounded(x, y, w, h, +(a.rx || a.ry), +(a.ry || a.rx)) : `${n(x)} ${n(y)} ${n(w)} ${n(h)} re`;
    case 'circle':
    case 'ellipse': {
      const cx = +a.cx || 0;
      const cy = +a.cy || 0;
      const rx = +(a.r ?? a.rx ?? 0);
      const ry = +(a.r ?? a.ry ?? 0);
      if (rx <= 0 || ry <= 0) return '';
      return rounded(cx - rx, cy - ry, 2 * rx, 2 * ry, rx, ry);
    }
    case 'polygon':
      return pointsPath(a.points, true);
    case 'polyline':
      return pointsPath(a.points, false);
    case 'path':
      return pathData(a.d);
    default:
      return '';
  }
}

function textOp(a, raw) {
  const str = raw
    .replaceAll('·', '/')
    .replace(/&(\w+);/g, (_, key) => ({ lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" })[key] || '');
  const size = +a['font-size'] || 10;
  const spacing = +a['letter-spacing'] || 0;
  const anchor = ({ middle: 0.5, end: 1 })[a['text-anchor']] || 0;
  const width = Array.from(str).reduce((s, c) => s + spacing + size * (c.charCodeAt(0) < 128 ? 0.5 : 1), 0);
  const hex = Buffer.from(str, 'utf16le').swap16().toString('hex');
  return `BT /F2 ${n(size)} Tf ${n(spacing)} Tc 1 0 0 -1 ${n((+a.x || 0) - width * anchor)} ${n(+a.y || 0)} Tm <${hex}> Tj ET`;
}

function emitTransform(str, out) {
  for (const [, op, args] of String(str || '').matchAll(/(translate|scale|rotate|skewX|skewY|matrix)\(([^)]*)\)/g)) {
    const v = numbers(args);
    if (!v.length) continue;
    if (op === 'translate') {
      out.push(`1 0 0 1 ${n(v[0])} ${n(v[1] ?? 0)} cm`);
    } else if (op === 'scale') {
      out.push(`${n(v[0])} 0 0 ${n(v[1] ?? v[0])} 0 0 cm`);
    } else if (op === 'rotate') {
      const rad = (v[0] * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      if (v.length >= 3) {
        const cx = v[1], cy = v[2];
        out.push(`1 0 0 1 ${n(cx)} ${n(cy)} cm ${n(c)} ${n(s)} ${n(-s)} ${n(c)} 0 0 cm 1 0 0 1 ${n(-cx)} ${n(-cy)} cm`);
      } else {
        out.push(`${n(c)} ${n(s)} ${n(-s)} ${n(c)} 0 0 cm`);
      }
    } else if (op === 'skewX') {
      out.push(`1 0 ${n(Math.tan((v[0] * Math.PI) / 180))} 1 0 0 cm`);
    } else if (op === 'skewY') {
      out.push(`1 ${n(Math.tan((v[0] * Math.PI) / 180))} 0 1 0 0 cm`);
    } else if (op === 'matrix' && v.length === 6) {
      out.push(`${v.map(n).join(' ')} cm`);
    }
  }
}

export function drawVectors(svg, height, scale, opacities, palette) {
  const out = [`q ${n(scale)} 0 0 -${n(scale)} 0 ${n(height)} cm`];
  const stack = [{ fill: '#000000' }];
  const ink = (hex, op) => cmyk(safeHex(hex)).map((v) => v / 100).join(' ') + ' ' + op;
  const clean = String(svg || '').replace(/<!--[\s\S]*?-->|<defs>[\s\S]*?<\/defs>/g, '');

  for (const [, tag, attrs, raw] of clean.matchAll(/<(\/?\w+)([^>]*)>([^<]*)/g)) {
    if (tag === '/text') continue;
    if (tag === '/g') {
      if (stack.length > 1) {
        out.push('Q');
        stack.pop();
      }
      continue;
    }
    if (tag.startsWith('/')) continue;

    const selfClosed = /\/\s*$/.test(attrs);
    const props = Object.fromEntries(Array.from(attrs.matchAll(/([\w-]+)="([^"]*)"/g), (m) => [m[1], m[2]]));
    const a = { ...stack.at(-1), ...props };

    out.push('q');
    if (props.class?.startsWith('architecture-')) out.push('% ' + props.class + '\n');
    if (props.transform) emitTransform(props.transform, out);
    if (props['clip-path']) out.push(rounded(196, 84, 408, 408, 204, 204), 'W n');

    const opVal = props.opacity !== undefined
      ? Number(props.opacity)
      : (props['fill-opacity'] !== undefined ? Number(props['fill-opacity']) : (props['stroke-opacity'] !== undefined ? Number(props['stroke-opacity']) : null));
    if (opVal !== null && Number.isFinite(opVal) && opVal >= 0 && opVal < 0.999) {
      const clamped = Math.max(0, Math.min(1, opVal));
      const key = 'a' + Math.round(clamped * 100);
      opacities.set(key, Number(clamped.toFixed(2)));
      out.push('/' + key + ' gs');
    }

    if (tag === 'g') {
      if (selfClosed) {
        out.push('Q');
      } else {
        stack.push(a);
      }
      continue;
    }

    if (String(a.fill || '').startsWith('url(')) {
      // Same 40-unit repeat as the emblem's lattice.
      out.push(ink(palette.bg, 'k'), '0 0 800 600 re f', ink(palette.accent, 'K'), ink(palette.primary, 'k'));
      opacities.set('a28', 0.28);
      out.push('/a28 gs 0.85 w');
      for (let y = 0; y < 600; y += 40) {
        for (let x = 0; x < 800; x += 40) {
          out.push(`q 1 0 0 1 ${x} ${y} cm 20 0 m 40 20 l 20 40 l 0 20 l h S 14 14 12 12 re S 18 18 4 4 re f Q`);
        }
      }
    } else {
      const fill = a.fill && a.fill !== 'none' && tag !== 'line' && tag !== 'polyline';
      const stroke = a.stroke && a.stroke !== 'none';
      if (fill) out.push(ink(a.fill, 'k'));
      if (stroke) {
        const sw = Number.isFinite(+a['stroke-width']) ? +a['stroke-width'] : 1;
        const dashRaw = a['stroke-dasharray'] && a['stroke-dasharray'] !== 'none'
          ? numbers(a['stroke-dasharray']).map(n).join(' ')
          : '';
        out.push(ink(a.stroke, 'K'), n(sw), 'w', `[${dashRaw}] 0 d`);
        if (a['stroke-linecap'] === 'round') out.push('1 J');
        if (a['stroke-linejoin'] === 'round') out.push('1 j');
      }
      if (tag === 'text') {
        out.push(textOp(a, raw));
      } else {
        const geom = shape(tag, a);
        if (geom) out.push(geom, fill ? (stroke ? 'B' : 'f') : stroke ? 'S' : 'n');
      }
    }
    out.push('Q');
  }
  while (stack.length > 1) {
    out.push('Q');
    stack.pop();
  }
  return out.join(' ') + ' Q';
}
