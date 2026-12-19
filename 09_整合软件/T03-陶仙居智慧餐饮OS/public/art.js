// 陶仙居视觉资产：线性图标、朱红印章、俯视碗面菜品示意图。
// 全部为原创手写 SVG（AI 辅助绘制），不引用任何外部字体或图片；菜品图在 <metadata> 中显式标注为示意图。

/* ---------- 线性图标：24 网格，stroke 1.65，圆角线帽 ---------- */
const I = {
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z"/><path d="M8.5 21h7"/><path d="M9.5 8.5 18 3.5"/><path d="M12.5 8.5 20.5 5"/>',
  receipt: '<path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21Z"/><path d="M9 8h6"/><path d="M9 11.5h6"/><path d="M9 15h3.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/><path d="M9 21h6"/>',
  message: '<path d="M4 5h16v11H9.5L5 19.5V16H4Z"/><path d="M8 9h8"/><path d="M8 12h5"/>',
  image: '<rect x="4" y="3.5" width="16" height="17" rx="1.5"/><path d="m4 16 5-4.5 4 3.5 3-2.5 4 3.5"/><circle cx="15" cy="8.5" r="1.4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.3A6.5 6.5 0 0 1 21.5 20"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5H14Z"/><path d="M19.5 14v.01"/><path d="M14 19.5h.01"/><path d="M17.5 17.5h2V20"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8.5 20h7"/><path d="M12 16v4"/>',
  split: '<rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M12 4.5v15"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="m6.5 6.5 11 11"/><path d="m17.5 6.5-11 11"/>',
  right: '<path d="m9.5 6 6 6-6 6"/>',
  down: '<path d="m6 9.5 6 6 6-6"/>',
  left: '<path d="m14.5 6-6 6 6 6"/>',
  download: '<path d="M12 4v11"/><path d="m7 10.5 5 5 5-5"/><path d="M5 20h14"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v9.5a1 1 0 0 0 1 1h3.5"/>',
  refresh: '<path d="M19.5 11A7.6 7.6 0 0 0 5.6 7"/><path d="M5 3.5V7.5h4"/><path d="M4.5 13a7.6 7.6 0 0 0 13.9 4"/><path d="M19 20.5v-4h-4"/>',
  spark: '<path d="M11 3.5 12.9 9 18.5 11l-5.6 1.9L11 18.5 9.1 12.9 3.5 11 9.1 9Z"/><path d="M18.5 15.5v5"/><path d="M16 18h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  cloud: '<path d="M7 18.5h10.2a4 4 0 0 0 .4-8A6 6 0 0 0 6 11.6a3.5 3.5 0 0 0 1 6.9Z"/>',
  rain: '<path d="M7 15h10.2a3.6 3.6 0 0 0 .4-7.2A5.6 5.6 0 0 0 6.4 8.7 3.2 3.2 0 0 0 7 15Z"/><path d="m9 18-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>',
  cold: '<path d="M12 3v18"/><path d="m4.2 7.5 15.6 9"/><path d="m4.2 16.5 15.6-9"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
  hot: '<path d="M10 14.3V5a2 2 0 0 1 4 0v9.3a4 4 0 1 1-4 0Z"/><path d="M12 9.5V17"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  shield: '<path d="M12 3 19.5 6v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6Z"/><path d="m9 12 2 2 4-4"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  send: '<path d="M4 11.5 20 4l-6.5 16-2.6-6.4Z"/><path d="M10.9 13.6 20 4"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8Z"/>',
  flame: '<path d="M12 21c-3.9 0-6.5-2.6-6.5-6 0-3.3 2.6-5 3.5-8.5 1.8 1.3 2.4 3 2.5 4.5 1-.7 1.7-2 1.8-3.5 2.6 1.9 5.2 4.6 5.2 7.5 0 3.4-2.6 6-6.5 6Z"/>',
  text: '<path d="m3 18.5 5-13 5 13"/><path d="M4.9 14h6.2"/><path d="M15.5 12.5a2.5 2.5 0 0 1 5 0v6"/><path d="M20.5 15h-3a1.8 1.8 0 0 0 0 3.6c1.6 0 3-1 3-3.6"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  alert: '<path d="M12 4 21 19.5H3Z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  bag: '<path d="M5 8h14l-1.2 12.5H6.2Z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  calendar: '<rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M4 10h16"/><path d="M8.5 3.5v4M15.5 3.5v4"/>',
  list: '<path d="M9 6.5h11M9 12h11M9 17.5h11"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  pot: '<path d="M4 10h16v5.5a4.5 4.5 0 0 1-4.5 4.5h-7A4.5 4.5 0 0 1 4 15.5Z"/><path d="M2 10h20"/><path d="M9 6.5c0-1.2 1.2-1.3 1.2-2.5M14 6.5c0-1.2 1.2-1.3 1.2-2.5"/>',
  chat: '<path d="M12 4c4.7 0 8.5 3 8.5 7s-3.8 7-8.5 7c-1 0-2-.1-2.9-.4L5 20l1-3.6C4.5 15.1 3.5 13.2 3.5 11c0-4 3.8-7 8.5-7Z"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  gift: '<rect x="4" y="9" width="16" height="11.5" rx="1"/><path d="M3 9h18M12 9v11.5"/><path d="M12 9C9.5 9 7 8 7 6a2 2 0 0 1 5 0c0-2.8 5-3 5 0 0 2-2.5 3-5 3"/>',
  pulse: '<path d="M3 12h4l2.5-6 4.5 12 2.5-6H21"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  ticket: '<path d="M4 6.5h16v3.2a2.3 2.3 0 0 0 0 4.6v3.2H4v-3.2a2.3 2.3 0 0 0 0-4.6Z"/><path d="M14.5 6.5v11" stroke-dasharray="1.6 2"/>'
};

export function icon(name, cls = '') {
  return `<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[name] || I.bowl}</svg>`;
}

/* ---------- 品牌：朱红方印 ---------- */
// 几何门店印记（面碗 + 筷子），不依赖字体，用于顶栏与 favicon
export function logoSvg(cls = 'logo') {
  return `<img class="${cls} codex-icon" src="./img/brand-logo.png" alt="陶仙居">`;
}

// 文字朱印「陶仙居印」：右起竖读，边缘做轻微残缺，模拟钤印
export function sealSvg(cls = 'seal') {
  return `<img class="${cls} codex-icon" src="./img/brand-seal.png" alt="陶仙居印">`;
}

/* ---------- 菜品俯视示意图 ---------- */
const C = {
  rim: '#F8F2E7', rimLine: '#DCC9AC', shadow: 'rgba(70,42,18,.14)', glaze: '#FDFAF4',
  noodle: '#E9C677', noodleDark: '#D2A24E', sauce: '#74401F', sauceHi: '#A35A2E', roe: '#EE8A3A', roeHi: '#FAC67F',
  green: '#5E9445', chili: '#C2392A', broth: '#EFD3A0', brothClear: '#F5E9CB', sesame: '#C99858', brass: '#B88635', vermilion: '#B84327'
};

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const f1 = n => n.toFixed(1);

function bowl(inner, { id, liquid = C.glaze, steam = false } = {}) {
  const steamPaths = steam ? '<g fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".6"><path d="M44 22c-3-5 3-8 0-13"/><path d="M60 19c-3-5 3-8 0-13"/><path d="M76 22c-3-5 3-8 0-13"/></g>' : '';
  return `<defs><clipPath id="cl-${id}"><circle cx="60" cy="60" r="38.5"/></clipPath><radialGradient id="g-${id}" cx="40%" cy="34%" r="70%"><stop offset="0%" stop-color="#FFFEFB"/><stop offset="100%" stop-color="${C.rim}"/></radialGradient><radialGradient id="s-${id}" cx="50%" cy="50%" r="50%"><stop offset="70%" stop-color="rgba(0,0,0,0)"/><stop offset="100%" stop-color="rgba(60,30,10,.22)"/></radialGradient></defs>
<ellipse cx="62.5" cy="66" rx="50" ry="48" fill="${C.shadow}"/>
<circle cx="60" cy="60" r="48.5" fill="url(#g-${id})" stroke="${C.rimLine}" stroke-width="1.2"/>
<circle cx="60" cy="60" r="46" fill="none" stroke="${C.brass}" stroke-width=".7" opacity=".6"/>
<circle cx="60" cy="60" r="43.8" fill="none" stroke="${C.vermilion}" stroke-width="1.2" stroke-dasharray="1.6 3.2" opacity=".55"/>
<circle cx="60" cy="60" r="39.5" fill="${liquid}"/>
<g clip-path="url(#cl-${id})">${inner}<circle cx="60" cy="60" r="39" fill="url(#s-${id})"/></g>
<circle cx="60" cy="60" r="39.5" fill="none" stroke="rgba(110,70,35,.25)" stroke-width="1.3"/>
<path d="M27 46a36 36 0 0 1 36-24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".6"/>${steamPaths}`;
}

function plate(inner, { round = false } = {}) {
  const base = round
    ? '<ellipse cx="62.5" cy="65" rx="41" ry="40" fill="' + C.shadow + '"/><circle cx="60" cy="60" r="40" fill="#F7F1E6" stroke="' + C.rimLine + '" stroke-width="1.2"/><circle cx="60" cy="60" r="36.5" fill="none" stroke="' + C.brass + '" stroke-width=".6" opacity=".55"/>'
    : '<ellipse cx="62.5" cy="67" rx="45" ry="36" fill="' + C.shadow + '"/><ellipse cx="60" cy="62" rx="45" ry="35" fill="#F7F1E6" stroke="' + C.rimLine + '" stroke-width="1.2"/><ellipse cx="60" cy="62" rx="40.5" ry="31" fill="none" stroke="' + C.brass + '" stroke-width=".6" opacity=".55"/><ellipse cx="60" cy="62" rx="38.5" ry="29.2" fill="none" stroke="' + C.vermilion + '" stroke-width=".9" stroke-dasharray="1.4 3" opacity=".45"/>';
  return base + inner + '<path d="M26 48a40 30 0 0 1 30-15" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".55"/>';
}

function noodles(seed, { color = C.noodle, dark = C.noodleDark, width = 3.4, n = 11, flat = false } = {}) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const y = 25 + i * (70 / n) + r() * 4, a = 6 + r() * 7, ph = r() * 20;
    out += `<path d="M17 ${f1(y)}C${f1(36 + ph)} ${f1(y - a)} ${f1(48 + ph)} ${f1(y + a)} ${f1(66 + ph / 2)} ${f1(y)}S92 ${f1(y - a)} 104 ${f1(y + (flat ? 0 : a / 2))}" fill="none" stroke="${i % 3 === 0 ? dark : color}" stroke-width="${width}" stroke-linecap="round"/>`;
  }
  return out;
}

function dots(seed, n, { cx = 60, cy = 60, rad = 14, r0 = 1.4, r1 = 2.1, fill = C.roe, hi = C.roeHi } = {}) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const t = r() * Math.PI * 2, d = Math.sqrt(r()) * rad;
    const x = cx + Math.cos(t) * d, y = cy + Math.sin(t) * d * 0.9, rr = r0 + r() * (r1 - r0);
    out += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${rr.toFixed(2)}" fill="${fill}"/>`;
    if (hi && i % 2 === 0) out += `<circle cx="${f1(x - rr * 0.35)}" cy="${f1(y - rr * 0.35)}" r="${(rr * 0.38).toFixed(2)}" fill="${hi}"/>`;
  }
  return out;
}

function scallion(seed, n, { cx = 60, cy = 60, rad = 30 } = {}) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const t = r() * Math.PI * 2, d = 8 + r() * rad;
    out += `<circle cx="${f1(cx + Math.cos(t) * d)}" cy="${f1(cy + Math.sin(t) * d)}" r="2.1" fill="none" stroke="${C.green}" stroke-width="1.3"/>`;
  }
  return out;
}

function blob(cx, cy, r, seed, fill) {
  const g = rng(seed), pts = [];
  for (let i = 0; i < 9; i++) {
    const t = (i / 9) * Math.PI * 2, rr = r * (0.82 + g() * 0.3);
    pts.push([cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 0.92]);
  }
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  pts.forEach((q, i) => {
    const p = pts[(i + 1) % pts.length];
    d += `Q${f1(q[0])} ${f1(q[1])} ${f1((p[0] + q[0]) / 2)} ${f1((p[1] + q[1]) / 2)}`;
  });
  return `<path d="${d}Z" fill="${fill}"/>`;
}

const ART = {
  zhajiang: () => bowl(noodles(11) + blob(60, 58, 17.5, 3, C.sauce) + blob(57, 55, 9.5, 5, C.sauceHi) +
    dots(21, 32, { rad: 12.5, cy: 57 }) + scallion(7, 7, { rad: 26 }) +
    `<path d="M73 39l7-4" stroke="${C.green}" stroke-width="2.4" stroke-linecap="round"/>`, { id: 'zj' }),
  shrimp: () => {
    const sh = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-9 0a9 9 0 1 1 9 9" fill="none" stroke="#EE8F63" stroke-width="6.2" stroke-linecap="round"/><path d="M-9 0a9 9 0 1 1 9 9" fill="none" stroke="#FDE0CA" stroke-width="1.3" stroke-dasharray="2 3"/><path d="M0 9l5 3-1-6Z" fill="#DE6E42"/></g>`;
    return bowl(noodles(15) + blob(60, 60, 13.5, 8, C.sauce) + dots(33, 20, { rad: 10.5 }) + sh(42, 46, -20) + sh(80, 50, 70) + sh(60, 81, 160) + scallion(4, 6), { id: 'sh' });
  },
  beef: () => {
    const slice = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><ellipse rx="14" ry="7.5" fill="#8A4A36"/><path d="M-10-1q10-5 20 0M-9 3q9-3 18 1" stroke="#C47C61" stroke-width="1.2" fill="none"/><ellipse rx="14" ry="7.5" fill="none" stroke="#6C3525"/></g>`;
    return bowl(`<rect width="120" height="120" fill="${C.broth}"/>` + noodles(22, { color: '#F1DBA4', dark: '#E2C27F', width: 2.6, n: 7 }) +
      slice(48, 46, -18) + slice(72, 50, 25) + slice(56, 70, 8) + slice(77, 72, -30) + scallion(12, 9) +
      '<circle cx="42" cy="39" r="3.4" fill="#fff" opacity=".4"/><circle cx="82" cy="79" r="2.3" fill="#fff" opacity=".4"/>', { id: 'bf', liquid: C.broth, steam: true });
  },
  reganmian: () => bowl(noodles(31, { color: '#E3B866', dark: '#CF9D48', width: 3.8, n: 12 }) +
    '<path d="M40 52C50 40 70 44 78 56c6 10-8 20-20 16-12-2-22-10-18-20Z" fill="#B8773A" opacity=".86"/>' +
    blob(66, 58, 8.5, 9, C.sauce) + dots(41, 11, { cx: 66, cy: 58, rad: 6.5 }) +
    dots(42, 14, { rad: 22, fill: '#D24B2F', hi: null, r0: 1.4, r1: 2 }) + scallion(13, 10) +
    dots(51, 24, { rad: 26, fill: C.sesame, hi: null, r0: 0.65, r1: 0.95 }), { id: 'rg' }),
  chili: () => bowl('<rect width="120" height="120" fill="#EAB27C"/>' + noodles(61, { color: '#F4E7CF', dark: '#E9D6B4', width: 3.2, n: 12 }) +
    `<path d="M20 70c20-10 40 10 80-6v36H20Z" fill="${C.chili}" opacity=".58"/>` + blob(58, 54, 11, 12, C.sauce) +
    dots(63, 17, { cx: 58, cy: 54, rad: 9 }) + dots(64, 18, { rad: 28, fill: '#A3241B', hi: null, r0: 1.2, r1: 1.8 }) + scallion(15, 6), { id: 'cy' }),
  tomato: () => {
    const tom = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-10 0a10 10 0 0 1 20 0Z" fill="#D94A34"/><path d="M-7-1a7 7 0 0 1 14 0Z" fill="#EF7B5C"/><circle cx="-3" cy="-3" r="1" fill="#F7D77D"/><circle cx="3" cy="-3" r="1" fill="#F7D77D"/></g>`;
    return bowl('<rect width="120" height="120" fill="#F1B591"/>' + noodles(71, { color: '#F3DCA6', dark: '#E8C98A', width: 2.8, n: 8 }) +
      tom(46, 48, -15) + tom(76, 56, 30) + tom(58, 76, 190) + blob(72, 38, 8, 2, '#F6D860') + blob(40, 70, 7, 4, '#F6D860') +
      blob(68, 74, 6, 6, '#FBE9A6') + scallion(17, 6), { id: 'tm', liquid: '#F1B591', steam: true });
  },
  wonton: () => {
    const w = (x, y, rot) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-11 2c-1-10 23-10 22 0-5 8-17 8-22 0Z" fill="#FBF4E6" stroke="#E5D6BB"/><path d="M-6 0q6-6 12 0" fill="none" stroke="#E5D6BB"/><circle cx="0" cy="2" r="3.2" fill="#E9C2A8"/></g>`;
    let s = `<rect width="120" height="120" fill="${C.brothClear}"/>`;
    for (const [x, y, r] of [[44, 44, -20], [68, 40, 15], [84, 60, 80], [40, 66, 40], [62, 62, -5], [70, 82, 120], [48, 84, 200]]) s += w(x, y, r);
    return bowl(s + scallion(19, 10) + '<path d="M30 50h6M86 80h5" stroke="#4D7D3A" stroke-width="1.6" stroke-linecap="round"/>', { id: 'wt', liquid: C.brothClear, steam: true });
  },
  egg: () => plate('<g transform="translate(45 60) rotate(-12)"><ellipse rx="17" ry="13" fill="#8A5428"/><ellipse rx="17" ry="13" fill="none" stroke="#6F3F1C" stroke-width="1.2"/><path d="M-12-2q12-8 24 0" stroke="#B3713A" stroke-width="2" fill="none"/></g><g transform="translate(75 64) rotate(8)"><ellipse rx="16" ry="12.5" fill="#9B6333"/><ellipse rx="10.5" ry="8.5" fill="#F2E3C9"/><circle r="5.8" fill="#F0B63D"/><circle cx="-1.5" cy="-1.5" r="2.2" fill="#FAE08C"/></g>'),
  tofu: () => {
    const t = (x, y, rot) => {
      let g = `<g transform="translate(${x} ${y}) rotate(${rot})"><rect x="-14" y="-9" width="28" height="18" rx="3" fill="#B9833F"/>`;
      for (let i = -10; i <= 10; i += 5) g += `<path d="M${i}-9l-4 18" stroke="#EFD2A0" stroke-width="1.6"/>`;
      return g + '<rect x="-14" y="-9" width="28" height="18" rx="3" fill="none" stroke="#8D5D26"/></g>';
    };
    return plate(t(44, 55, -12) + t(75, 53, 14) + t(59, 75, 4) + scallion(25, 4, { rad: 22 }));
  },
  lotus: () => {
    const l = (x, y, r) => {
      let g = `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#B98C5C"/><circle r="${r - 2}" fill="#DCBB8F"/><circle r="${f1(r * 0.18)}" fill="#8F6440"/>`;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        g += `<circle cx="${f1(Math.cos(a) * r * 0.56)}" cy="${f1(Math.sin(a) * r * 0.56)}" r="${f1(r * 0.16)}" fill="#8F6440"/>`;
      }
      return g + '</g>';
    };
    return plate(l(44, 58, 15) + l(75, 55, 14) + l(61, 77, 12));
  },
  cucumber: () => {
    const r = rng(81);
    let s = '';
    for (let i = 0; i < 9; i++) {
      s += `<g transform="translate(${f1(34 + r() * 50)} ${f1(46 + r() * 32)}) rotate(${Math.round(r() * 180)})"><path d="M-9-4 8-6l2 10-18 2Z" fill="#4F8A3F"/><path d="M-6-2 6-3l1 5-12 1Z" fill="#CFE3B0"/></g>`;
    }
    return plate(s + dots(82, 12, { rad: 24, cy: 62, fill: C.chili, hi: null, r0: 0.9, r1: 1.4 }) + dots(83, 10, { rad: 24, cy: 62, fill: '#F3ECD8', hi: null, r0: 1, r1: 1.5 }));
  },
  ricewine: () => plate('<circle cx="60" cy="60" r="29" fill="#F3E6C7"/><path d="M38 58q8-6 16 0t16 0 14 0M40 68q8-5 16 0t16 0" stroke="#E8D6AE" stroke-width="2" fill="none"/>' +
    dots(91, 24, { rad: 18, fill: '#E59A2F', hi: '#F6C25B', r0: 0.9, r1: 1.5 }) +
    '<path d="M93 48q10 0 10 12t-10 12" fill="none" stroke="#E1D3BF" stroke-width="4"/><g fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" opacity=".6"><path d="M48 25c-2-4 2-7 0-11"/><path d="M66 24c-2-4 2-7 0-11"/></g>', { round: true }),
  mungbean: () => plate('<circle cx="60" cy="60" r="29" fill="#CFDCAE"/>' + dots(95, 42, { rad: 22, fill: '#7F9E52', hi: '#B4CE88', r0: 1.3, r1: 2 }) +
    '<rect x="46" y="44" width="10" height="9" rx="2" fill="#fff" opacity=".75" transform="rotate(12 51 48)"/><rect x="66" y="64" width="9" height="8" rx="2" fill="#fff" opacity=".65" transform="rotate(-18 70 68)"/>', { round: true }),
  plum: () => plate('<circle cx="60" cy="60" r="29" fill="#8E3324"/><circle cx="60" cy="60" r="29" fill="none" stroke="#6E2418" stroke-width="2"/>' +
    '<path d="M38 52a24 24 0 0 1 18-18" fill="none" stroke="#C9644C" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>' +
    '<rect x="47" y="47" width="11" height="10" rx="2.4" fill="#F7E6DC" opacity=".55" transform="rotate(14 52 52)"/><rect x="64" y="58" width="10" height="9" rx="2.2" fill="#F7E6DC" opacity=".5" transform="rotate(-20 69 62)"/><rect x="52" y="66" width="9" height="8" rx="2" fill="#F7E6DC" opacity=".45" transform="rotate(30 56 70)"/>' +
    '<ellipse cx="72" cy="45" rx="4.6" ry="3.6" fill="#3E140C"/><ellipse cx="44" cy="69" rx="4.2" ry="3.3" fill="#3E140C"/>' +
    dots(97, 9, { rad: 20, fill: '#E9A23B', hi: null, r0: 0.8, r1: 1.2 }), { round: true }),
  doupi: () => {
    let grid = '';
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const x = 37 + i * 15.5, y = 41 + j * 13.5;
      grid += `<rect x="${x}" y="${y}" width="14.6" height="12.6" rx="1.4" fill="${(i + j) % 2 ? '#E7AF4C' : '#EDBC5A'}"/><path d="M${x + 2} ${y + 3}h10.6" stroke="#F7D98C" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>`;
    }
    return plate(`<rect x="35" y="39" width="50" height="45" rx="3" fill="#C9862F"/>${grid}` +
      dots(98, 10, { cx: 60, cy: 62, rad: 18, fill: '#9B5A3A', hi: null, r0: 1.1, r1: 1.7 }) + scallion(23, 7, { rad: 16 }));
  },
  box: () => `<ellipse cx="62" cy="92" rx="36" ry="8" fill="${C.shadow}"/><path d="M30 46 60 34l30 12-30 12Z" fill="#D8B78F"/><path d="M30 46 60 58v34L30 80Z" fill="#C49C6C"/><path d="M90 46 60 58v34l30-12Z" fill="#B38A5B"/><path d="m36 60 18 7" stroke="${C.vermilion}" stroke-width="2" stroke-linecap="round"/><circle cx="75" cy="68" r="6" fill="none" stroke="#7D5A33" stroke-width="1.4"/>`,
  bowl: () => bowl(noodles(5) + scallion(3, 8), { id: 'bw' })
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
  doupi: 'dish-doupi'
};
const cache = new Map();
let uid = 0;

export function dishArt(kind, title = '菜品') {
  const safe = String(title).replace(/[<>&"]/g, '');
  const photo = PHOTO_MAP[kind];
  if (photo) {
    return `<img class="dish-art dish-photo" src="./img/dishes/${photo}.webp" alt="${safe}" decoding="async">`;
  }
  const k = ART[kind] ? kind : 'bowl';
  if (!cache.has(k)) cache.set(k, ART[k]());
  const n = ++uid;
  const body = cache.get(k).replace(/(cl|g|s)-(\w+)/g, (_, p, id) => `${p}${n}-${id}`);
  return `<svg class="dish-art" viewBox="0 0 120 120" role="img" aria-label="${safe}示意图"><title>${safe}（示意图 · AI 辅助绘制）</title><metadata>AIGC: AI 辅助绘制的原创示意图，非实拍</metadata>${body}</svg>`;
}
