// 严格白名单 SVG 净化器（#22 老街文创图案设计助手 · 零 XSS、零外部资源、兼容矢量 SVG 与纯二进制 PDF 导出）
// 仅放行安全矢量几何标签与几何/样式属性，彻底剥离 script / foreignObject / image / use / iframe / style / on* / javascript: / url(http / href / xlink:href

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

const DROP_WITH_BODY_TAGS = [
  'script', 'style', 'foreignobject', 'iframe', 'object', 'embed', 'applet',
  'noscript', 'template', 'textarea', 'title', 'desc', 'metadata', 'defs',
  'filter', 'lineargradient', 'radialgradient', 'pattern', 'mask', 'clippath',
  'symbol', 'text', 'tspan', 'textpath', 'image', 'use', 'a', 'audio', 'video',
  'canvas', 'math', 'animate', 'animatetransform', 'animatemotion', 'set', 'handler',
];

const SAFE_NAMED_COLORS = {
  none: 'none',
  black: '#1E1D1A',
  white: '#FFFFFF',
  red: '#9B3B2B',
  crimson: '#A82626',
  maroon: '#5E2820',
  coral: '#D96B52',
  orange: '#D87A32',
  gold: '#C99A44',
  yellow: '#E8C25B',
  amber: '#C78A2B',
  green: '#3F6E58',
  olive: '#6B724E',
  teal: '#2A5C55',
  cyan: '#3E848C',
  blue: '#2D5278',
  navy: '#1D3354',
  indigo: '#37447A',
  purple: '#65467E',
  violet: '#785496',
  pink: '#C96E82',
  brown: '#6B4229',
  tan: '#C8A476',
  beige: '#EFE5D2',
  ivory: '#FAF7F2',
  cream: '#F5EFE2',
  gray: '#77716A',
  grey: '#77716A',
  silver: '#B8B2A8',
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

export function sanitizeHexColor(val, fallback = '#9B3B2B') {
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
    const pairs = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      pairs.push(`${fmtNum(clamp(nums[i], -2000, 2000))},${fmtNum(clamp(nums[i + 1], -2000, 2000))}`);
    }
    return pairs.join(' ');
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
 * 严格白名单净化 SVG 片段（仅保留安全矢量几何元素与属性，零 XSS 风险）。
 * @returns {{ svg: string, elementCount: number, strippedCount: number, strippedReasons: string[], usedFallback: boolean }}
 */
export function sanitizeSvgFragment(rawSvg, { fallbackSvg = '', maxElements = 80 } = {}) {
  const strippedReasons = [];
  let src = String(rawSvg ?? '');

  src = src
    .replace(/<\?[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');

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

  // 剥离外层 <svg> 壳（保留内部安全几何图形）
  src = src.replace(/<\/?svg\b[^>]*>/gi, '');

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
