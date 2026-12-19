// 菜品示意图：纯手写原创 SVG（俯视碗面），AI 辅助绘制，按《人工智能生成合成内容标识办法》在元数据中标识。
const C = {
  rim: '#f6efe4', rimLine: '#decab0', inner: '#fcf8f2', shadow: 'rgba(80,50,20,.12)',
  noodle: '#e8c474', noodleDark: '#d2a24c', sauce: '#7a4526', sauceHi: '#a45d32', roe: '#ee8a3a', roeHi: '#f9c27d',
  green: '#629848', chili: '#c63a2f', broth: '#efd5a4', brothClear: '#f4e8ca', sesame: '#c99858',
};

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function wrap(body, { title, bg = '#ece2cf' } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="${title}示意图"><title>${title}（示意图·AI辅助绘制）</title><metadata>AIGC: AI辅助绘制的原创示意图，非实拍</metadata><defs><radialGradient id="g-bg" cx="50%" cy="42%" r="65%"><stop offset="0%" stop-color="#fbf6ec"/><stop offset="100%" stop-color="${bg}"/></radialGradient></defs><rect width="120" height="120" fill="url(#g-bg)"/>${body}</svg>`;
}

function bowl(inner, { id, liquid = C.inner, steam = false } = {}) {
  const sheen = `<path d="M29 44 A36 36 0 0 1 68 25" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>`;
  const steamPaths = steam
    ? `<path d="M40 24 c -3 -5, 3 -9, 0 -14 M58 21 c -3 -5, 3 -9, 0 -14 M76 24 c -3 -5, 3 -9, 0 -14" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>`
    : '';
  return `<defs><clipPath id="cl-${id}"><circle cx="60" cy="60" r="38"/></clipPath><radialGradient id="g-${id}" cx="42%" cy="36%" r="65%"><stop offset="0%" stop-color="#fffdf9"/><stop offset="100%" stop-color="${C.rim}"/></radialGradient></defs>
<ellipse cx="62" cy="65" rx="50" ry="49" fill="${C.shadow}"/>
<circle cx="60" cy="60" r="48" fill="url(#g-${id})" stroke="${C.rimLine}" stroke-width="1.3"/>
<circle cx="60" cy="60" r="45.6" fill="none" stroke="#b88635" stroke-width=".7" opacity=".55"/>
<circle cx="60" cy="60" r="43.6" fill="none" stroke="#b84327" stroke-width="1.1" stroke-dasharray="2.2 3.4" opacity=".5"/>
<circle cx="60" cy="60" r="39" fill="${liquid}"/>
<g clip-path="url(#cl-${id})">${inner}</g>
<circle cx="60" cy="60" r="39" fill="none" stroke="rgba(120,80,40,.22)" stroke-width="1.5"/>${sheen}${steamPaths}`;
}

function noodles(seed, { color = C.noodle, dark = C.noodleDark, width = 3.4, n = 11, flat = false } = {}) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const y = 26 + i * (68 / n) + r() * 4;
    const a = 6 + r() * 7;
    const ph = r() * 20;
    const d = `M18 ${y.toFixed(1)} C ${36 + ph} ${(y - a).toFixed(1)}, ${48 + ph} ${(y + a).toFixed(1)}, ${66 + ph / 2} ${y.toFixed(1)} S ${92} ${(y - a).toFixed(1)}, 104 ${(y + (flat ? 0 : a / 2)).toFixed(1)}`;
    out += `<path d="${d}" fill="none" stroke="${i % 3 === 0 ? dark : color}" stroke-width="${width}" stroke-linecap="round"/>`;
  }
  return out;
}

function dots(seed, n, { cx = 60, cy = 60, rad = 14, r0 = 1.4, r1 = 2.1, fill = C.roe, hi = C.roeHi } = {}) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const t = r() * Math.PI * 2;
    const d = Math.sqrt(r()) * rad;
    const x = cx + Math.cos(t) * d, y = cy + Math.sin(t) * d * 0.9;
    const rr = r0 + r() * (r1 - r0);
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(2)}" fill="${fill}"/>`;
    if (hi && i % 2 === 0) out += `<circle cx="${(x - rr * 0.35).toFixed(1)}" cy="${(y - rr * 0.35).toFixed(1)}" r="${(rr * 0.38).toFixed(2)}" fill="${hi}"/>`;
  }
  return out;
}

function scallion(seed, n, { cx = 60, cy = 60, rad = 30 } = {}) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const t = r() * Math.PI * 2, d = 8 + r() * rad;
    const x = cx + Math.cos(t) * d, y = cy + Math.sin(t) * d;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" fill="none" stroke="${C.green}" stroke-width="1.35"/>`;
  }
  return out;
}

function blob(cx, cy, r, seed, fill) {
  const g = rng(seed);
  const pts = [];
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * Math.PI * 2;
    const rr = r * (0.82 + g() * 0.3);
    pts.push([cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 0.92]);
  }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[(i + 1) % pts.length];
    const q = pts[i];
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
    d += ` Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  return `<path d="${d}Z" fill="${fill}"/>`;
}

const ART = {
  zhajiang: () => bowl(
    noodles(11) + blob(60, 58, 17.5, 3, C.sauce) + blob(57, 55, 9.5, 5, C.sauceHi) + dots(21, 30, { rad: 12.5, cy: 57 }) +
    `<path d="M72 40 l7 -4" stroke="${C.green}" stroke-width="2.4" stroke-linecap="round"/>` + scallion(7, 7, { rad: 26 }),
    { id: 'zj' }),
  shrimp: () => {
    let s = noodles(15) + blob(60, 60, 13.5, 8, C.sauce) + dots(33, 20, { rad: 10.5 });
    const shrimp = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-9 0 a9 9 0 1 1 9 9" fill="none" stroke="#f09266" stroke-width="6.2" stroke-linecap="round"/><path d="M-9 0 a9 9 0 1 1 9 9" fill="none" stroke="#fde0ca" stroke-width="1.4" stroke-dasharray="2 3"/><path d="M0 9 l5 3 l-1 -6z" fill="#e07043"/></g>`;
    s += shrimp(42, 46, -20) + shrimp(80, 50, 70) + shrimp(60, 80, 160);
    return bowl(s + scallion(4, 6), { id: 'sh' });
  },
  beef: () => {
    let s = `<rect width="120" height="120" fill="${C.broth}"/>` + noodles(22, { color: '#f1dba4', dark: '#e2c27f', width: 2.6, n: 7 });
    const slice = (x, y, rot, k) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse rx="14" ry="7.5" fill="#8c4b38"/><path d="M-10 -1 q10 -5 20 0 M-9 3 q9 -3 18 1" stroke="#c27a60" stroke-width="1.2" fill="none" opacity=".85"/><ellipse rx="14" ry="7.5" fill="none" stroke="#6e3626" stroke-width="${k}"/></g>`;
    s += slice(48, 46, -18, 1) + slice(72, 50, 25, 1) + slice(56, 70, 8, 1) + slice(77, 72, -30, 1);
    s += scallion(12, 9);
    s += `<circle cx="42" cy="39" r="3.4" fill="#fff" opacity=".4"/><circle cx="82" cy="78" r="2.3" fill="#fff" opacity=".4"/>`;
    return bowl(s, { id: 'bf', liquid: C.broth, steam: true });
  },
  reganmian: () => bowl(
    noodles(31, { color: '#e3b866', dark: '#cf9d48', width: 3.8, n: 12 }) +
    `<path d="M40 52 C 50 40, 70 44, 78 56 C 84 66, 70 76, 58 72 C 46 70, 36 62, 40 52Z" fill="#b8773a" opacity=".86"/>` +
    blob(66, 58, 8.5, 9, C.sauce) + dots(41, 11, { cx: 66, cy: 58, rad: 6.5 }) +
    dots(42, 14, { rad: 22, fill: '#d24b2f', hi: null, r0: 1.4, r1: 2 }) + scallion(13, 10) + dots(51, 22, { rad: 26, fill: C.sesame, hi: null, r0: 0.65, r1: 0.95 }),
    { id: 'rg' }),
  chili: () => bowl(
    `<rect width="120" height="120" fill="#eab27c"/>` + noodles(61, { color: '#f4e7cf', dark: '#e9d6b4', width: 3.2, n: 12 }) +
    `<path d="M20 70 C 40 60, 60 80, 100 64 L100 100 L20 100Z" fill="${C.chili}" opacity=".58"/>` +
    blob(58, 54, 11, 12, C.sauce) + dots(63, 17, { cx: 58, cy: 54, rad: 9 }) +
    dots(64, 16, { rad: 28, fill: '#a3241b', hi: null, r0: 1.2, r1: 1.8 }) + scallion(15, 6),
    { id: 'cy' }),
  tomato: () => {
    let s = `<rect width="120" height="120" fill="#f1b591"/>` + noodles(71, { color: '#f3dca6', dark: '#e8c98a', width: 2.8, n: 8 });
    const tom = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-10 0 a10 10 0 0 1 20 0z" fill="#d94a34"/><path d="M-7 -1 a7 7 0 0 1 14 0z" fill="#ef7b5c"/><circle cx="-3" cy="-3" r="1" fill="#f7d77d"/><circle cx="3" cy="-3" r="1" fill="#f7d77d"/></g>`;
    s += tom(46, 48, -15) + tom(76, 56, 30) + tom(58, 76, 190);
    s += blob(72, 38, 8, 2, '#f6d860') + blob(40, 70, 7, 4, '#f6d860') + blob(68, 74, 6, 6, '#fbe9a6');
    return bowl(s + scallion(17, 6), { id: 'tm', liquid: '#f1b591', steam: true });
  },
  wonton: () => {
    let s = `<rect width="120" height="120" fill="${C.brothClear}"/>`;
    const w = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-11 2 C -12 -8, 12 -8, 11 2 C 6 10, -6 10, -11 2Z" fill="#fbf4e6" stroke="#e5d6bb" stroke-width="1"/><path d="M-6 0 q6 -6 12 0" fill="none" stroke="#e5d6bb" stroke-width="1"/><circle cx="0" cy="2" r="3.2" fill="#e9c2a8"/></g>`;
    for (const [x, y, r] of [[44, 44, -20], [68, 40, 15], [84, 60, 80], [40, 66, 40], [62, 62, -5], [70, 82, 120], [48, 84, 200]]) s += w(x, y, r);
    s += scallion(19, 10) + `<path d="M30 50 h6 M86 80 h5" stroke="#4d7d3a" stroke-width="1.6" stroke-linecap="round"/>`;
    return bowl(s, { id: 'wt', liquid: C.brothClear, steam: true });
  },
  egg: () => `<ellipse cx="62" cy="67" rx="40" ry="34" fill="${C.shadow}"/><ellipse cx="60" cy="62" rx="40" ry="33" fill="#f5eee3" stroke="#e1d3bf" stroke-width="1.2"/>
<g transform="translate(46 60) rotate(-12)"><ellipse rx="17" ry="13" fill="#8a5428"/><ellipse rx="17" ry="13" fill="none" stroke="#6f3f1c" stroke-width="1.2"/><path d="M-12 -2 q12 -8 24 0" stroke="#b3713a" stroke-width="2" fill="none"/></g>
<g transform="translate(74 64) rotate(8)"><ellipse rx="16" ry="12.5" fill="#9b6333"/><ellipse rx="10.5" ry="8.5" fill="#f2e3c9"/><circle r="5.8" fill="#f0b63d"/><circle cx="-1.5" cy="-1.5" r="2.2" fill="#fae08c"/></g>`,
  tofu: () => {
    let s = `<ellipse cx="62" cy="67" rx="42" ry="34" fill="${C.shadow}"/><ellipse cx="60" cy="62" rx="42" ry="33" fill="#f5eee3" stroke="#e1d3bf" stroke-width="1.2"/>`;
    const t = (x, y, rot) => {
      let g = `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-14" y="-9" width="28" height="18" rx="3" fill="#b9833f"/>`;
      for (let i = -10; i <= 10; i += 5) g += `<path d="M${i} -9 l-4 18" stroke="#efd2a0" stroke-width="1.6"/>`;
      return g + `<rect x="-14" y="-9" width="28" height="18" rx="3" fill="none" stroke="#8d5d26" stroke-width="1"/></g>`;
    };
    s += t(44, 54, -12) + t(74, 52, 14) + t(58, 74, 4) + scallion(25, 4, { rad: 22 });
    return s;
  },
  lotus: () => {
    let s = `<ellipse cx="62" cy="67" rx="42" ry="34" fill="${C.shadow}"/><ellipse cx="60" cy="62" rx="42" ry="33" fill="#f5eee3" stroke="#e1d3bf" stroke-width="1.2"/>`;
    const l = (x, y, r) => {
      let g = `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#c69a6a"/><circle r="${r - 2}" fill="#dcbb8f"/>`;
      g += `<circle r="${r * 0.18}" fill="#8f6440"/>`;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        g += `<circle cx="${(Math.cos(a) * r * 0.55).toFixed(1)}" cy="${(Math.sin(a) * r * 0.55).toFixed(1)}" r="${(r * 0.16).toFixed(1)}" fill="#8f6440"/>`;
      }
      return g + '</g>';
    };
    s += l(44, 58, 15) + l(74, 54, 14) + l(62, 76, 12);
    return s;
  },
  cucumber: () => {
    let s = `<ellipse cx="62" cy="67" rx="42" ry="34" fill="${C.shadow}"/><ellipse cx="60" cy="62" rx="42" ry="33" fill="#f5eee3" stroke="#e1d3bf" stroke-width="1.2"/>`;
    const r = rng(81);
    for (let i = 0; i < 9; i++) {
      const x = 34 + r() * 50, y = 44 + r() * 34, rot = r() * 180;
      s += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)})"><path d="M-9 -4 L8 -6 L10 4 L-8 6Z" fill="#4f8a3f"/><path d="M-6 -2 L6 -3 L7 2 L-5 3Z" fill="#cfe3b0"/></g>`;
    }
    s += dots(82, 12, { rad: 24, cy: 62, fill: C.chili, hi: null, r0: 0.9, r1: 1.4 }) + dots(83, 10, { rad: 24, cy: 62, fill: '#f3ecd8', hi: null, r0: 1, r1: 1.5 });
    return s;
  },
  ricewine: () => {
    let s = `<ellipse cx="62" cy="65" rx="38" ry="37" fill="${C.shadow}"/><circle cx="60" cy="60" r="36" fill="#f5eee3" stroke="#e1d3bf" stroke-width="1.2"/><circle cx="60" cy="60" r="29" fill="#f3e6c7"/>`;
    s += `<path d="M38 58 q8 -6 16 0 t16 0 t14 0" stroke="#e8d6ae" stroke-width="2" fill="none"/><path d="M40 68 q8 -5 16 0 t16 0" stroke="#e8d6ae" stroke-width="2" fill="none"/>`;
    s += dots(91, 22, { rad: 18, fill: '#e59a2f', hi: '#f6c25b', r0: 0.9, r1: 1.5 });
    s += `<path d="M93 48 q10 0 10 12 q0 12 -10 12" fill="none" stroke="#e1d3bf" stroke-width="4"/>`;
    s += `<path d="M48 25 c -2 -4, 2 -7, 0 -11 M66 24 c -2 -4, 2 -7, 0 -11" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".55"/>`;
    return s;
  },
  mungbean: () => {
    let s = `<ellipse cx="62" cy="65" rx="38" ry="37" fill="${C.shadow}"/><circle cx="60" cy="60" r="36" fill="#f5eee3" stroke="#e1d3bf" stroke-width="1.2"/><circle cx="60" cy="60" r="29" fill="#cfdcae"/>`;
    s += dots(95, 42, { rad: 22, fill: '#7f9e52', hi: '#b4ce88', r0: 1.3, r1: 2 });
    s += `<rect x="46" y="44" width="10" height="9" rx="2" fill="#fff" opacity=".75" transform="rotate(12 51 48)"/><rect x="66" y="64" width="9" height="8" rx="2" fill="#fff" opacity=".65" transform="rotate(-18 70 68)"/>`;
    return s;
  },
  box: () => `<ellipse cx="62" cy="92" rx="36" ry="8" fill="${C.shadow}"/>
<path d="M30 46 L60 34 L90 46 L60 58Z" fill="#d8b78f"/><path d="M30 46 L60 58 L60 92 L30 80Z" fill="#c49c6c"/><path d="M90 46 L60 58 L60 92 L90 80Z" fill="#b38a5b"/>
<path d="M36 60 L54 67" stroke="#b84327" stroke-width="2" stroke-linecap="round"/><circle cx="75" cy="68" r="6" fill="none" stroke="#7d5a33" stroke-width="1.4"/>`,
  bowl: () => bowl(noodles(5) + scallion(3, 8), { id: 'bw' }),
};

export const ART_KINDS = Object.keys(ART);

const PHOTO_MAP = {
  zhajiang: 'dish-yuzi-zhajiang',
  shrimp: 'dish-xia-yuzi',
  beef: 'dish-beef-soup',
  reganmian: 'dish-hot-dry',
  chili: 'dish-chili-yuzi',
  tomato: 'dish-tomato-egg',
  wonton: 'dish-wonton',
  egg: 'dish-egg',
  tofu: 'dish-tofu',
  lotus: 'dish-lotus',
  cucumber: 'dish-cucumber',
  ricewine: 'dish-rice-wine',
  mungbean: 'dish-mungbean',
  plum: 'dish-plum',
  doupi: 'dish-doupi',
};

const cache = new Map();
let uid = 0;
export function dishArt(kind, title = '菜品') {
  const safe = String(title || '菜品').replace(/[<>&"]/g, '');
  const photo = PHOTO_MAP[kind];
  if (photo) {
    return `<img class="dish-art dish-photo" src="./img/dishes/${photo}.webp" alt="${safe}" loading="lazy" decoding="async">`;
  }
  const k = ART[kind] ? kind : 'bowl';
  const key = k + '|' + title;
  if (!cache.has(key)) cache.set(key, wrap(ART[k](), { title }));
  // 每个实例用独立的 defs id，避免隐藏元素里的同名定义让裁切或渐变失效
  const n = ++uid;
  return cache.get(key)
    .replace(/cl-(\w+)/g, `cl${n}-$1`)
    .replace(/g-(\w+)/g, `g${n}-$1`);
}

// 门店印记：朱红方印 + 内框 + 面碗与筷子，纯几何绘制，不依赖字体
export function logoSvg() {
  return `<img class="codex-brand-icon" src="./img/brand-logo.png" alt="陶仙居">`;
}
