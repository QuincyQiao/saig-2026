// 严格白名单 SVG 净化器 + 场景图转换器（零 XSS、零外部资源、兼容 SVG 与 PDF 渲染）
// 仅放行安全矢量几何标签与几何/样式属性，彻底剥离 script / foreignObject / image / use / iframe / style / on* / javascript: / url(http / href / xlink:href
import { parsePath, ellipseCmds, rectCmds, M, tf } from './scene.mjs';

export const ALLOWED_SVG_TAGS = new Set([
  'g', 'path', 'circle', 'ellipse', 'rect', 'line', 'polyline', 'polygon',
]);

export const ALLOWED_SVG_ATTRS = new Set([
  'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height',
  'x1', 'y1', 'x2', 'y2', 'points',
  'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-dasharray', 'opacity', 'fill-opacity', 'stroke-opacity', 'transform',
]);

const CONTAINER_TAGS = new Set(['g']);
const NUMERIC_ATTRS = new Set(['cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2', 'stroke-width']);
const NON_NEGATIVE_ATTRS = new Set(['r', 'rx', 'ry', 'width', 'height', 'stroke-width']);
const OPACITY_ATTRS = new Set(['opacity', 'fill-opacity', 'stroke-opacity']);

// 必须连同标签体一起整块删除的危险/非几何元素
const DROP_WITH_BODY_TAGS = [
  'script', 'style', 'foreignobject', 'iframe', 'object', 'embed', 'applet',
  'noscript', 'template', 'textarea', 'title', 'desc', 'metadata', 'defs',
  'filter', 'lineargradient', 'radialgradient', 'pattern', 'mask', 'clippath',
  'symbol', 'text', 'tspan', 'textpath', 'image', 'use', 'a', 'audio', 'video',
  'canvas', 'math', 'animate', 'animatetransform', 'animatemotion', 'set', 'handler',
];

const SAFE_NAMED_COLORS = {
  none: 'none',
  black: '#1A1A1A',
  white: '#FFFFFF',
  red: '#C83E2B',
  crimson: '#A82626',
  maroon: '#6E1E1A',
  coral: '#E46E52',
  orange: '#E07A2F',
  gold: '#E5B24C',
  yellow: '#F0C75E',
  amber: '#D8922B',
  green: '#3F7D58',
  olive: '#6B7A3B',
  teal: '#2D7D7B',
  cyan: '#4DA6B8',
  blue: '#2F5D8A',
  navy: '#1D3557',
  indigo: '#3A4A8A',
  purple: '#6B4C8A',
  violet: '#7E57A6',
  pink: '#D87A90',
  brown: '#6E4229',
  tan: '#CFA87A',
  beige: '#EFE3CE',
  ivory: '#FAF6EE',
  cream: '#F8F0DF',
  gray: '#777777',
  grey: '#777777',
  silver: '#B8B8B8',
};

function decodeEntities(s) {
  return String(s ?? '')
    .replace(/&#x([0-9a-f]+);?/gi, (_, h) => {
      const cp = parseInt(h, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#([0-9]+);?/g, (_, d) => {
      const cp = parseInt(d, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function escapeAttr(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function fmtNum(v) {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
}

export function sanitizeHexColor(val, fallback = '#B5432F') {
  const s = decodeEntities(String(val ?? '')).trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    const [, a, b, c] = s;
    return `#${a}${a}${b}${b}${c}${c}`.toUpperCase();
  }
  const rgbMatch = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(s);
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((x) => clamp(Number(x), 0, 255).toString(16).padStart(2, '0'))
      .join('');
    return `#${hex}`.toUpperCase();
  }
  const named = SAFE_NAMED_COLORS[s.toLowerCase()];
  if (named && named !== 'none') return named;
  return fallback;
}

function sanitizeColor(raw) {
  const s = decodeEntities(raw).trim();
  if (!s) return null;
  if (/javascript:|vbscript:|data:|url\s*\(|expression\s*\(/i.test(s)) return null;
  if (s.toLowerCase() === 'none') return 'none';
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    const [, a, b, c] = s;
    return `#${a}${a}${b}${b}${c}${c}`.toUpperCase();
  }
  const rgbMatch = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(s);
  if (rgbMatch) {
    const hex = [rgbMatch[1], rgbMatch[2], rgbMatch[3]]
      .map((x) => clamp(Number(x), 0, 255).toString(16).padStart(2, '0'))
      .join('');
    return `#${hex}`.toUpperCase();
  }
  const named = SAFE_NAMED_COLORS[s.toLowerCase()];
  if (named) return named;
  return null;
}

function sanitizeTransform(raw) {
  const s = decodeEntities(raw).trim();
  if (!s || /javascript:|vbscript:|data:|url\s*\(|expression\s*\(/i.test(s)) return null;
  const re = /\b(translate|scale|rotate|skewX|skewY|matrix)\s*\(([^()]*)\)/gi;
  const out = [];
  let matchedLen = 0;
  let m;
  while ((m = re.exec(s)) !== null) {
    const fnRaw = m[1];
    const fn = fnRaw.toLowerCase() === 'skewx'
      ? 'skewX'
      : fnRaw.toLowerCase() === 'skewy'
        ? 'skewY'
        : fnRaw.toLowerCase();
    const nums = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (!nums.length || nums.some((n) => !Number.isFinite(n))) return null;
    if (fn === 'translate' && (nums.length === 1 || nums.length === 2)) {
      out.push(`translate(${nums.map((n) => fmtNum(clamp(n, -2000, 2000))).join(' ')})`);
    } else if (fn === 'scale' && (nums.length === 1 || nums.length === 2)) {
      out.push(`scale(${nums.map((n) => fmtNum(clamp(n, -20, 20))).join(' ')})`);
    } else if (fn === 'rotate' && (nums.length === 1 || nums.length === 3)) {
      out.push(`rotate(${nums.map((n, i) => fmtNum(clamp(n, i === 0 ? -3600 : -2000, i === 0 ? 3600 : 2000))).join(' ')})`);
    } else if ((fn === 'skewX' || fn === 'skewY') && nums.length === 1) {
      out.push(`${fn}(${fmtNum(clamp(nums[0], -85, 85))})`);
    } else if (fn === 'matrix' && nums.length === 6) {
      out.push(`matrix(${nums.map((n) => fmtNum(clamp(n, -2000, 2000))).join(' ')})`);
    } else {
      return null;
    }
    matchedLen += m[0].length;
  }
  const residual = s.replace(re, '').trim();
  if (!out.length || matchedLen === 0 || residual.length > 0) return null;
  return out.join(' ');
}

function sanitizeAttrValue(name, rawValue) {
  const val = decodeEntities(rawValue).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!val) return null;
  if (/javascript:|vbscript:|data:|url\s*\(|expression\s*\(|<|>/i.test(val)) return null;

  if (NUMERIC_ATTRS.has(name)) {
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    const min = NON_NEGATIVE_ATTRS.has(name) ? 0 : -2000;
    return fmtNum(clamp(n, min, 2000));
  }
  if (OPACITY_ATTRS.has(name)) {
    const n = Number(val);
    if (!Number.isFinite(n)) return null;
    return fmtNum(clamp(n, 0, 1));
  }
  if (name === 'fill' || name === 'stroke') {
    return sanitizeColor(val);
  }
  if (name === 'stroke-linecap') {
    const v = val.toLowerCase();
    return ['butt', 'round', 'square'].includes(v) ? v : null;
  }
  if (name === 'stroke-linejoin') {
    const v = val.toLowerCase();
    return ['miter', 'round', 'bevel'].includes(v) ? v : null;
  }
  if (name === 'stroke-dasharray') {
    if (val.toLowerCase() === 'none') return 'none';
    const nums = val.split(/[\s,]+/).filter(Boolean).map(Number);
    if (!nums.length || nums.length > 16 || nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
    return nums.map((n) => fmtNum(clamp(n, 0, 500))).join(' ');
  }
  if (name === 'd') {
    if (val.length > 8000) return null;
    if (!/^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\sEe]+$/.test(val)) return null;
    if (!/[Mm]/.test(val)) return null;
    return val.replace(/\s+/g, ' ').trim();
  }
  if (name === 'points') {
    if (val.length > 4000) return null;
    if (!/^[0-9.,+\-\sEe]+$/.test(val)) return null;
    const nums = val.split(/[\s,]+/).filter(Boolean).map(Number);
    if (nums.length < 4 || nums.length % 2 !== 0 || nums.some((n) => !Number.isFinite(n))) return null;
    return nums.map((n) => fmtNum(clamp(n, -2000, 2000))).join(' ');
  }
  if (name === 'transform') {
    return sanitizeTransform(val);
  }
  return null;
}

function parseAttributes(rawAttrStr, strippedReasons) {
  const attrs = [];
  const seen = new Set();
  const attrRe = /([A-Za-z_:][A-Za-z0-9_.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = attrRe.exec(rawAttrStr)) !== null) {
    const rawName = m[1];
    const name = rawName.toLowerCase();
    const rawVal = m[2] ?? m[3] ?? m[4] ?? '';
    if (name.startsWith('on') || name === 'href' || name === 'xlink:href' || name === 'style' || !ALLOWED_SVG_ATTRS.has(name)) {
      strippedReasons.push(`attr:${rawName}`);
      continue;
    }
    if (seen.has(name)) continue;
    const cleanVal = sanitizeAttrValue(name, rawVal);
    if (cleanVal == null) {
      strippedReasons.push(`val:${rawName}`);
      continue;
    }
    seen.add(name);
    attrs.push([name, cleanVal]);
  }
  return attrs;
}

/**
 * 严格白名单净化 SVG 片段（仅保留安全矢量几何元素与安全属性）。
 * 返回 { svg, elementCount, strippedCount, strippedReasons, usedFallback }
 */
export function sanitizeSvgFragment(rawSvg, { fallbackSvg = '', maxElements = 80 } = {}) {
  const strippedReasons = [];
  let src = String(rawSvg ?? '');

  // 1) 移除 XML 声明、DOCTYPE、注释、CDATA
  src = src
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');

  // 2) 整块删除危险/非几何元素及其内部全部内容（多轮至稳定，防嵌套绕过）
  for (let pass = 0; pass < 4; pass++) {
    const prev = src;
    for (const tag of DROP_WITH_BODY_TAGS) {
      const pairRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
      const selfRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
      src = src.replace(pairRe, () => { strippedReasons.push(`tag:${tag}`); return ''; });
      src = src.replace(selfRe, () => { strippedReasons.push(`tag:${tag}`); return ''; });
    }
    if (src === prev) break;
  }

  // 3) 剥离外层 <svg ...> / </svg> 包装（保留内部安全几何图形）
  src = src.replace(/<\/?svg\b[^>]*>/gi, '');

  // 4) 逐标签严格白名单解析并重建良构 XML
  const out = [];
  const stack = [];
  let elementCount = 0;
  const tagRe = /<\s*(\/?)\s*([A-Za-z][A-Za-z0-9:_-]*)([^>]*?)\s*(\/?)\s*>/g;
  let m;

  while ((m = tagRe.exec(src)) !== null) {
    const isClose = m[1] === '/';
    const rawTag = m[2];
    const tag = rawTag.toLowerCase();
    const attrStr = m[3] || '';
    const isSelfClose = m[4] === '/';

    if (!ALLOWED_SVG_TAGS.has(tag)) {
      strippedReasons.push(`tag:${rawTag}`);
      continue;
    }

    if (isClose) {
      if (CONTAINER_TAGS.has(tag) && stack.length && stack[stack.length - 1] === tag) {
        stack.pop();
        out.push(`</${tag}>`);
      }
      continue;
    }

    if (elementCount >= maxElements) {
      strippedReasons.push('limit:maxElements');
      break;
    }

    const cleanAttrs = parseAttributes(attrStr, strippedReasons);
    const attrMap = Object.fromEntries(cleanAttrs);

    // 关键几何属性完整性检查（缺失必选几何数据的空节点跳过）
    if (tag === 'path' && !attrMap.d) continue;
    if (tag === 'circle' && !attrMap.r) continue;
    if (tag === 'ellipse' && (!attrMap.rx || !attrMap.ry)) continue;
    if (tag === 'rect' && (!attrMap.width || !attrMap.height)) continue;
    if ((tag === 'polyline' || tag === 'polygon') && !attrMap.points) continue;

    const serializedAttrs = cleanAttrs.map(([k, v]) => ` ${k}="${escapeAttr(v)}"`).join('');

    if (CONTAINER_TAGS.has(tag)) {
      if (isSelfClose) continue;
      if (stack.length >= 6) {
        strippedReasons.push('limit:depth');
        continue;
      }
      stack.push(tag);
      out.push(`<${tag}${serializedAttrs}>`);
    } else {
      elementCount += 1;
      out.push(`<${tag}${serializedAttrs}/>`);
    }
  }

  while (stack.length) {
    out.push(`</${stack.pop()}>`);
  }

  let svg = out.join('');
  // 清理空的 <g ...></g>
  for (let i = 0; i < 4; i++) {
    const next = svg.replace(/<g(?:\s+[^>]*)?><\/g>/g, '');
    if (next === svg) break;
    svg = next;
  }

  if (elementCount === 0 && fallbackSvg) {
    const fb = sanitizeSvgFragment(fallbackSvg, { fallbackSvg: '', maxElements });
    return {
      svg: fb.svg,
      elementCount: fb.elementCount,
      strippedCount: strippedReasons.length,
      strippedReasons: strippedReasons.slice(0, 20),
      usedFallback: true,
    };
  }

  return {
    svg,
    elementCount,
    strippedCount: strippedReasons.length,
    strippedReasons: strippedReasons.slice(0, 20),
    usedFallback: false,
  };
}

// ---------- 将已净化的安全 SVG 转为 #20 场景图节点（同步支持印刷 PDF 渲染） ----------
function parseTransformMatrix(str) {
  if (!str) return null;
  const re = /\b(translate|scale|rotate|skewX|skewY|matrix)\s*\(([^()]*)\)/g;
  const ops = [];
  let m;
  while ((m = re.exec(str)) !== null) {
    const fn = m[1];
    const a = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number);
    if (fn === 'translate') ops.push(M.t(a[0] || 0, a[1] || 0));
    else if (fn === 'scale') ops.push(M.s(a[0] ?? 1, a[1] ?? a[0] ?? 1));
    else if (fn === 'rotate') ops.push(M.r(a[0] || 0, a[1] || 0, a[2] || 0));
    else if (fn === 'skewX') ops.push([1, 0, Math.tan(((a[0] || 0) * Math.PI) / 180), 1, 0, 0]);
    else if (fn === 'skewY') ops.push([1, Math.tan(((a[0] || 0) * Math.PI) / 180), 0, 1, 0, 0]);
    else if (fn === 'matrix' && a.length === 6) ops.push(a);
  }
  return ops.length ? tf(...ops) : null;
}

// 将含 A/a 弧线命令的路径安全降级为线段，再交给 scene.mjs parsePath（保证 PDF 永不报错）
function normalizePathForPdf(d) {
  if (!/[Aa]/.test(d)) return parsePath(d);
  const toks = String(d).match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?/g) || [];
  let out = '';
  let i = 0;
  let cmd = '';
  const nextNum = () => toks[i++] ?? '0';
  while (i < toks.length) {
    if (/[A-Za-z]/.test(toks[i])) {
      cmd = toks[i++];
      if (cmd === 'Z' || cmd === 'z') { out += 'Z '; continue; }
      if (cmd === 'A' || cmd === 'a') {
        // rx ry xRot largeArc sweep x y -> 转为 L/l x y
        nextNum(); nextNum(); nextNum(); nextNum(); nextNum();
        const x = nextNum();
        const y = nextNum();
        out += `${cmd === 'A' ? 'L' : 'l'} ${x} ${y} `;
        continue;
      }
      out += cmd + ' ';
      continue;
    }
    if (cmd === 'A' || cmd === 'a') {
      nextNum(); nextNum(); nextNum(); nextNum(); nextNum();
      const x = nextNum();
      const y = nextNum();
      out += `${cmd === 'A' ? 'L' : 'l'} ${x} ${y} `;
    } else {
      out += toks[i++] + ' ';
    }
  }
  return parsePath(out);
}

function pointsToCmds(ptsStr, close) {
  const nums = String(ptsStr || '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
  const cmds = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    cmds.push([i === 0 ? 'M' : 'L', nums[i], nums[i + 1]]);
  }
  if (close && cmds.length >= 2) cmds.push(['Z']);
  return cmds;
}

export function sanitizedSvgToSceneNodes(sanitizedSvg) {
  const root = { t: 'g', children: [], inherited: { fill: '#2B1D16', stroke: null, sw: 1, op: 1 } };
  const stack = [root];
  const tagRe = /<\s*(\/?)\s*([a-z]+)([^>]*?)\s*(\/?)\s*>/g;
  let m;

  while ((m = tagRe.exec(String(sanitizedSvg || ''))) !== null) {
    const isClose = m[1] === '/';
    const tag = m[2];
    const attrStr = m[3] || '';
    if (isClose) {
      if (tag === 'g' && stack.length > 1) stack.pop();
      continue;
    }
    const attrs = {};
    const attrRe = /([a-z-]+)="([^"]*)"/g;
    let am;
    while ((am = attrRe.exec(attrStr)) !== null) attrs[am[1]] = am[2];

    const parent = stack[stack.length - 1];
    const inh = parent.inherited;
    const fill = attrs.fill !== undefined ? attrs.fill : inh.fill;
    const stroke = attrs.stroke !== undefined ? (attrs.stroke === 'none' ? null : attrs.stroke) : inh.stroke;
    const sw = attrs['stroke-width'] !== undefined ? Number(attrs['stroke-width']) : inh.sw;
    const localOp = attrs.opacity !== undefined ? Number(attrs.opacity) : 1;
    const fillOp = attrs['fill-opacity'] !== undefined ? Number(attrs['fill-opacity']) : 1;
    const strokeOp = attrs['stroke-opacity'] !== undefined ? Number(attrs['stroke-opacity']) : 1;
    const mat = parseTransformMatrix(attrs.transform);

    if (tag === 'g') {
      const gNode = {
        t: 'g',
        children: [],
        op: localOp,
        inherited: { fill, stroke, sw, op: inh.op * localOp },
      };
      if (mat) gNode.tf = mat;
      parent.children.push(gNode);
      stack.push(gNode);
      continue;
    }

    let cmds = null;
    if (tag === 'path' && attrs.d) cmds = normalizePathForPdf(attrs.d);
    else if (tag === 'circle') cmds = ellipseCmds(Number(attrs.cx || 0), Number(attrs.cy || 0), Number(attrs.r || 0), Number(attrs.r || 0));
    else if (tag === 'ellipse') cmds = ellipseCmds(Number(attrs.cx || 0), Number(attrs.cy || 0), Number(attrs.rx || 0), Number(attrs.ry || 0));
    else if (tag === 'rect') cmds = rectCmds(Number(attrs.x || 0), Number(attrs.y || 0), Number(attrs.width || 0), Number(attrs.height || 0), Number(attrs.rx || attrs.ry || 0));
    else if (tag === 'line') cmds = [['M', Number(attrs.x1 || 0), Number(attrs.y1 || 0)], ['L', Number(attrs.x2 || 0), Number(attrs.y2 || 0)]];
    else if (tag === 'polyline') cmds = pointsToCmds(attrs.points, false);
    else if (tag === 'polygon') cmds = pointsToCmds(attrs.points, true);

    if (!cmds || !cmds.length) continue;

    const effOp = clamp(localOp * (fill && fill !== 'none' ? fillOp : strokeOp), 0, 1);
    const pNode = {
      t: 'path',
      d: cmds,
      fill: tag === 'line' ? 'none' : (fill || 'none'),
      op: effOp,
    };
    if (stroke && stroke !== 'none') {
      pNode.stroke = stroke;
      pNode.sw = Number.isFinite(sw) ? sw : 1;
      if (attrs['stroke-linecap']) pNode.cap = attrs['stroke-linecap'];
      if (attrs['stroke-linejoin']) pNode.join = attrs['stroke-linejoin'];
      if (attrs['stroke-dasharray'] && attrs['stroke-dasharray'] !== 'none') {
        pNode.dash = attrs['stroke-dasharray'].split(/[\s,]+/).map(Number).filter(Number.isFinite);
      }
    }
    if (mat) {
      parent.children.push({ t: 'g', tf: mat, children: [pNode] });
    } else {
      parent.children.push(pNode);
    }
  }

  return root.children;
}
