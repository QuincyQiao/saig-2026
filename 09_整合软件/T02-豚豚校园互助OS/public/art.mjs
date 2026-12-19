// 豚豚校园 OS · 原创矢量资产：江豚标志、三种性格立绘、线性图标（stroke-width 1.65，圆角线帽）

const STROKE = 'fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"';

const PATHS = {
  match: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.6-.2 4.2 1.4 4.6 4.3"/>',
  shield: '<path d="M12 3l7 3v5.5c0 4.4-3 7.8-7 9.5-4-1.7-7-5.1-7-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
  chat: '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 16h-8l-4.5 3.5V16H5a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 5 5z"/><path d="M8 9.5h8M8 12.5h5"/>',
  escrow: '<rect x="3.5" y="6.5" width="17" height="13" rx="2.5"/><path d="M3.5 10.5h17M15 15h2.5"/><path d="M7.5 6.5V5.5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v1"/>',
  credit: '<circle cx="6" cy="7" r="2.2"/><circle cx="18" cy="7" r="2.2"/><circle cx="12" cy="17.5" r="2.2"/><path d="M8.2 7h7.6M7.1 9l3.8 6.6M16.9 9l-3.8 6.6"/>',
  diary: '<path d="M5 4.5h10.5A2.5 2.5 0 0 1 18 7v12.5H7.5A2.5 2.5 0 0 1 5 17z"/><path d="M5 17a2.5 2.5 0 0 1 2.5-2.5H18M9 8.5h5"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2.5v2.5M20 14v.01M14 20h.01M17 20h3v-3"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>',
  layout: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M9 4.5v15M15 4.5v15"/>',
  steward: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3"/>',
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  send: '<path d="M4 12l16-7-6 15-2.6-6.4z"/><path d="M11.4 13.6L20 5"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  spark: '<path d="M11 3.5l1.8 5 5 1.8-5 1.8-1.8 5-1.8-5-5-1.8 5-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  alert: '<path d="M12 4.5l8.5 15H3.5z"/><path d="M12 10.5v4M12 17.2v.01"/>',
  scale: '<path d="M12 4v16M8 20h8M5 7.5h14"/><path d="M5 7.5l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7.5l-2.5 6a2.5 2.5 0 0 0 5 0z"/>',
  eyeoff: '<path d="M4 4l16 16"/><path d="M9.9 5.3A9.7 9.7 0 0 1 12 5c5 0 8.5 4.5 9 7-.2 1-.9 2.3-2 3.6M6.6 6.6C4.6 8 3.4 10.1 3 12c.5 2.5 4 7 9 7 1.7 0 3.2-.5 4.5-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  star: '<path d="M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.3 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6.5A1.5 1.5 0 0 0 14.5 5h-8A1.5 1.5 0 0 0 5 6.5v8A1.5 1.5 0 0 0 6.5 16H8"/>',
  code: '<path d="M8.5 8L4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13"/>',
  list: '<path d="M9 6.5h10.5M9 12h10.5M9 17.5h10.5"/><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
  sliders: '<path d="M4.5 7h8.5M17 7h2.5M4.5 17h2.5M11 17h8.5"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  flag: '<path d="M6 21V4.5M6 5h11l-2.2 4 2.2 4H6"/>',
  box: '<path d="M4 7.5L12 4l8 3.5v9L12 20l-8-3.5z"/><path d="M4 7.5L12 11l8-3.5M12 11v9"/>',
  wave: '<path d="M3 9c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0M3 15c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0"/>',
  ban: '<circle cx="12" cy="12" r="8"/><path d="M6.4 6.4l11.2 11.2"/>',
  arrow: '<path d="M5 12h14M13.5 6.5L19 12l-5.5 5.5"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20 15.5l-4.5-4.5L7 19"/>',
  edit: '<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="M13 7l4 4"/>'
};

export function icon(name, size = 18) {
  return `<svg class="i" viewBox="0 0 24 24" width="${size}" height="${size}" ${STROKE} aria-hidden="true" focusable="false">${PATHS[name] || ''}</svg>`;
}

// 原创江豚标志：圆额、无背鳍、上扬嘴角，脚下一道江水
export function logo(size = 34) {
  return `<img class="codex-brand-icon t02-logo" src="./img/brand-logo.png" width="${size}" height="${size}" alt="">`;
}

export const PERSONA = {
  sun: { name: '阳光', desc: '热心爽快', bg: '#FFF2DE', accent: '#E89A33' },
  care: { name: '细心', desc: '核对周全', bg: '#E7F0FA', accent: '#DD7F70' },
  save: { name: '精打细算', desc: '省心省分', bg: '#E3F3EC', accent: '#3E9A72' }
};

function accessory(key, a) {
  if (key === 'sun') return `<circle cx="49" cy="14" r="5.2" fill="${a}"/><path d="M49 4.8v1.8M49 21.4v1.8M39.8 14h1.8M56.4 14h1.8M42.5 7.5l1.3 1.3M54.2 19.2l1.3 1.3M55.5 7.5l-1.3 1.3" stroke="${a}" stroke-width="1.65" stroke-linecap="round"/>`;
  if (key === 'care') return `<g fill="none" stroke="#2D4A5E" stroke-width="1.65" stroke-linecap="round"><circle cx="19.5" cy="30.5" r="4.6"/><path d="M24.1 30.2c1.6-.6 3.2-.6 4.6.2"/></g><path d="M47 13.5c-1.6-2.6-5.6-1.4-4.6 1.6.6 1.8 4.6 4.2 4.6 4.2s4-2.4 4.6-4.2c1-3-3-4.2-4.6-1.6z" fill="${a}"/>`;
  return `<path d="M25 21.4c-1.2-5.4 2-9.2 7.6-9.8.4 5.4-2.6 9.2-7.6 9.8z" fill="${a}"/><path d="M25.6 20.6c1.6-2.6 3.4-4.6 5.6-6.4" stroke="#E3F3EC" stroke-width="1.3" stroke-linecap="round" fill="none"/>`;
}

// 性格立绘：同一只原创江豚，按性格换配饰与底色
export function portrait(key = 'sun', size = 48) {
  const p = PERSONA[key] || PERSONA.sun;
  return `<svg class="portrait" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true" focusable="false">
<rect width="64" height="64" rx="18" fill="${p.bg}"/>
${accessory(key, p.accent)}
<path d="M9 37.6c0-9.8 7.4-16.6 17-16.6 7.6 0 13.8 2.6 19.4 7l6.6-5c1-.8 2.4.3 1.9 1.5l-2.3 5.8 4 4.4c.8.9 0 2.3-1.2 2l-6.9-1.8c-5 5-12.4 7.6-20.4 7.6C17.6 42.5 9 40.6 9 37.6z" fill="#6DB3C6" stroke="#185A6C" stroke-width="1.65" stroke-linejoin="round"/>
<path d="M11.2 40c5 2.4 12.4 3 18.8 1.8 4.6-.8 8.6-2.6 11.8-5.2-6 2.2-13.4 3-20 2.4-4.4-.4-7.8-1.3-10.6.9z" fill="#F4FBFC"/>
<circle cx="19.4" cy="30.6" r="1.9" fill="#0F2733"/><circle cx="18.8" cy="29.9" r=".6" fill="#fff"/>
<path d="M12.2 35.2c1.8 1.4 4 1.7 6 .9" stroke="#185A6C" stroke-width="1.65" stroke-linecap="round" fill="none"/>
<ellipse cx="22.6" cy="35.4" rx="2.6" ry="1.4" fill="#F29B86" opacity=".65"/>
<path d="M28 40.2l-2.2 5.6 5.4-4" fill="#5AA3B7" stroke="#185A6C" stroke-width="1.4" stroke-linejoin="round"/>
<path d="M4 53.5c4-2.4 8-2.4 12 0s8 2.4 12 0 8-2.4 12 0 8 2.4 12 0 8-2.4 12 0" stroke="#9FD3DE" stroke-width="1.65" stroke-linecap="round" fill="none"/>
</svg>`;
}

// 空状态小插画：一圈水纹
export function ripple(size = 56) {
  return `<svg viewBox="0 0 56 56" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="#9FC7D3" stroke-width="1.65" stroke-linecap="round">
<ellipse cx="28" cy="34" rx="20" ry="7"/><ellipse cx="28" cy="34" rx="11" ry="3.6" stroke="#136F8A"/>
<path d="M22 22c1.6-4.6 4-7 6-7s4.4 2.4 6 7" stroke="#136F8A"/></svg>`;
}
