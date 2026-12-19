// 合成演练画面：浅色白昼老街区 · 工程示意风格（1920 × 1080 输出，viewBox 1280 × 720）
function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function hashSeed(id) {
  let h = 2166136261
  for (const ch of String(id || 'SIM')) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 16777619)
  }
  return Math.abs(h)
}

import { eventNumber } from '../public/labels.mjs'
import { seed } from './core.mjs'

// 衣着与物品颜色（仅描述外观，不涉及身份）
const ink = {
  红: '#D9534F',
  蓝: '#3B76C4',
  黄: '#E9B949',
  绿: '#3E9B76',
  黑: '#2F3742',
  灰: '#8C97A6',
  白: '#F4F6F9',
  紫: '#9A7CC9',
  橙: '#E7894A',
}
const INK_DARK = '#0F172A'
const INK_MID = '#334155'
const INK_SOFT = '#64748B'
const OUTLINE = 'stroke="#475569" stroke-opacity=".28" stroke-width="1.5"'

const num = (v, d = 1) => (Number.isFinite(+v) ? +(+v).toFixed(d) : 0)
const text = (x, y, v, size = 20, color = INK_DARK, extra = '') =>
  `<text x="${num(x)}" y="${num(y)}" font-size="${size}" fill="${color}" ${extra}>${escapeXml(v)}</text>`
const rect = (x, y, w, h, color, r = 4, attr = '') =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(Math.max(0, w))}" height="${num(Math.max(0, h))}" rx="${r}" fill="${color}" ${attr}/>`
const line = (d, color = '#475569', width = 3, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
const repeat = (n, fn) => Array.from({ length: Math.max(0, n) }, (_, i) => fn(i)).join('')

function figure(x, y, k = 1, p = {}, masked = false, angle = 0) {
  const coat = ink[p.upper] || '#7FA6C2',
    legs = ink[p.lower] || '#56657A',
    item = p.items?.[0]
  const body =
    p.bottom === '长裙'
      ? `<path d="M-18 52H18L34 114H-34Z" fill="${legs}" ${OUTLINE}/>`
      : line('M-10 58L-15 115M10 58L16 115', legs, 17)
  const itemInk = ink[item?.color] || '#8C97A6'
  const accessory = !item
    ? ''
    : item.kind === '雨伞'
      ? `<path d="M-54 0Q0 -78 54 0Z" fill="${itemInk}" ${OUTLINE}/>` + line('M40 0V55', '#64748B', 3)
      : item.kind === '电动车'
        ? `<circle cx="-46" cy="101" r="19" fill="none" stroke="#334155" stroke-width="6"/><circle cx="44" cy="101" r="19" fill="none" stroke="#334155" stroke-width="6"/>` +
          line('M-46 101H39L46 52H28', itemInk, 9)
        : item.kind === '拉杆箱'
          ? line('M31 46H47V83', '#94A3B8', 3) + rect(32, 72, 34, 48, itemInk, 6, OUTLINE)
          : rect(-20, 14, 40, 42, itemInk, 9, OUTLINE)
  return `<g transform="translate(${num(x)} ${num(y)}) rotate(${num(angle)}) scale(${num(k, 3)})">
    <ellipse cy="121" rx="39" ry="8" fill="#94A3B8" opacity=".32"/>
    ${body}${line('M-18 12L-30 50M18 12L29 51', coat, 12)}${rect(-22, 0, 44, 63, coat, 11, OUTLINE)}
    ${masked ? '' : `<circle cy="-19" r="16" fill="#DCE2E8" ${OUTLINE}/>`}${accessory}</g>`
}

function frame(b, color) {
  const x = b.x * 1280,
    y = b.y * 720,
    w = b.w * 1280,
    h = b.h * 720
  const title = String(b.label).replace(/\s*km\/h/g,' 千米每小时').replace(/(\d)\s*s\b/g,'$1 秒')
    .replace(/^(\d+)\s*人/, '约 $1 人').replace(/ · ([蓝黄橙红])$/, ' · 客流$1级')
  const caption = title + ' · 框选置信度 ' + Math.round(num(b.score, 3) * 100) + '%'
  const cw = Math.min(530, caption.length * 17 + 21)
  const cx = Math.min(x, 1270 - cw)
  return (
    rect(x, y, w, h, color, 6, `fill-opacity=".06" stroke="${color}" stroke-width="2.5"`) +
    line(`M${num(x)} ${num(y + 24)}v-24h24 M${num(x + w - 24)} ${num(y + h)}h24v-24`, color, 5) +
    rect(cx, y - 34, cw, 30, color, 6) +
    text(cx + 10, y - 12, caption, 18, '#FFFFFF')
  )
}

// 白昼老街：浅灰白立面、淡暖窗格、浅石板路面与柔和透视线
const FACADE = ['#F1ECE3', '#EAE4D9', '#F4F0E9', '#E6E0D4', '#EEE8DE', '#E9E3D8', '#F2EDE5']
const TRIM = ['#D9D0C1', '#D3CAB9', '#DDD5C7']
function city(n) {
  const far = repeat(14, (i) => {
    const h = 70 + ((n >> (i % 20)) & 31) * 2,
      x = i * 96 - 20
    return rect(x, 214 - h, 88, h, '#E4EAF1', 2)
  })
  const near = repeat(7, (i) => {
    const h = 150 + ((n >> (i * 3)) & 47),
      x = i * 188 - 34,
      w = 180,
      top = 236 - h
    const wall = FACADE[(i + (n & 3)) % FACADE.length]
    const trim = TRIM[i % TRIM.length]
    const cols = 4,
      rows = Math.max(2, Math.floor((h - 70) / 44))
    const windows = repeat(cols * rows, (j) => {
      const c = j % cols,
        r = Math.floor(j / cols)
      const warm = (n >> ((i + j) % 24)) & 1 && (i + j) % 3 === 0
      return rect(x + 18 + c * 40, top + 30 + r * 44, 24, 30, warm ? '#F3E6CC' : '#DCE6EE', 3, `stroke="${trim}" stroke-width="2"`)
    })
    return (
      rect(x, top, w, h, wall, 0, `stroke="${trim}" stroke-width="1"`) +
      rect(x - 4, top - 6, w + 8, 10, trim, 1) +
      rect(x, top + 16, w, 3, trim, 0, 'opacity=".55"') +
      windows +
      rect(x + 12, 200, w - 24, 30, '#E3EAF1', 2, 'stroke="#CBD5E1" stroke-width="1.5"') +
      rect(x + 8, 192, w - 16, 9, i % 2 ? '#C9D7E3' : '#E2D3BC', 2)
    )
  })
  const trees = [70, 640, 1210]
    .map(
      (tx) =>
        line(`M${tx} 236V196`, '#B8A68A', 5) +
        `<circle cx="${tx}" cy="182" r="26" fill="#CFE3CF"/><circle cx="${tx - 14}" cy="192" r="16" fill="#C3DBC4"/>`,
    )
    .join('')
  return (
    rect(0, 0, 1280, 720, 'url(#sky)', 0) +
    far +
    near +
    rect(0, 228, 1280, 18, '#E9E4DB', 0) +
    line('M0 246H1280', '#CBD2DA', 2) +
    trees +
    rect(0, 246, 1280, 474, 'url(#road)', 0) +
    repeat(17, (i) => line('M640 200L' + (i * 200 - 960) + ' 720', '#CDD5DE', 1, 'opacity=".75"')) +
    repeat(12, (i) => line('M0 ' + (250 + i * i * 4) + 'h1280', '#D5DCE3', 1, 'opacity=".8"')) +
    line('M-60 656L1320 259', '#FFFFFF', 18, 'stroke-dasharray="60 40" opacity=".95"') +
    line('M0 510L1280 209M0 700L1280 311', '#C3CCD6', 3)
  )
}

function scene(code, m, row, f, n) {
  const small = (i, x, y) => figure(x + Math.sin(i + n) * 10, y, 0.38 + (i % 3) * 0.05)
  switch (code) {
    case '#01': {
      const grid =
        m.heatGrid ||
        Array.from({ length: 6 }, (_, y) =>
          Array.from({ length: 10 }, (_, x) => Math.max(0, 6 - Math.abs(x - 4) - Math.abs(y - 2))),
        )
      return (
        grid
          .map((r, y) =>
            r
              .map((v, x) =>
                rect(
                  250 + x * 76,
                  262 + y * 51,
                  72,
                  47,
                  v >= 5 ? '#EF4444' : v >= 3 ? '#F59E0B' : '#3B82F6',
                  6,
                  'opacity="' + num(Math.min(0.42, (Number(v) || 0) * 0.08), 2) + '"',
                ),
              )
              .join(''),
          )
          .join('') +
        repeat(Math.min(72, m.peopleCount ?? 35), (i) => small(i, 280 + ((i * 79) % 690), 264 + ((i * 53) % 224))) +
        line('M82 442l115 -42m-46 -7l46 7l-24 34M1030 407l124 -45m-42 -7l42 7l-22 35', '#1D4ED8', 6) +
        text(58, 500, '入 ' + (m.entryCount ?? '—'), 22, INK_MID) +
        text(1090, 440, '出 ' + (m.exitCount ?? '—'), 22, INK_MID)
      )
    }
    case '#02': {
      const zone = m.polygon || seed.config.module02.polygon
      const x = (f.x ?? 0.5) * 1280,
        y = (f.y ?? (m.inRestrictedZone === false ? 0.85 : 0.57)) * 720
      const twoWheels = !['car', 'motor'].includes(m.vehicleType)
      const bike =
        '<circle cx="-81" cy="19" r="35" fill="#F8FAFC" stroke="#334155" stroke-width="7"/><circle cx="81" cy="19" r="35" fill="#F8FAFC" stroke="#334155" stroke-width="7"/>' +
        line('M-81 19L-23 -37L18 19H-81M18 19L62 -24L81 19M62 -24L53 -54H29M-42 -41H-7', '#D97706', 11)
      return (
        `<polygon points="${zone.map(([px, py]) => num(px * 1280) + ',' + num(py * 720)).join(' ')}" fill="#DC2626" fill-opacity=".07" stroke="#DC2626" stroke-opacity=".7" stroke-dasharray="12 8" stroke-width="3"/>` +
        text(150, 320, '步行禁行区', 22, '#B91C1C') +
        (m.vehicleType === 'pedestrian'
          ? figure(x, y - 90)
          : `<g transform="translate(${num(x)} ${num(y - 14)}) rotate(-13)">` +
            (twoWheels
              ? bike
              : rect(-122, -56, 244, 92, '#CBD5E1', 24, OUTLINE) +
                rect(-74, -50, 126, 80, '#94A3B8', 12) +
                rect(93, -37, 18, 54, '#FCD34D')) +
            line('M130 0h146m-32 -22l32 22l-32 22', '#B45309', 7) +
            '</g>') +
        text(900, 456, m.vehicleType === 'pedestrian' ? '行人' : (m.speedKmh ?? 0) + ' km/h', 30, INK_DARK, 'font-weight="600"')
      )
    }
    case '#03':
      return (
        (m.postureType === 'fall' && f.lowSeconds !== 0
          ? figure(500, 420, 2, m, false, -87)
          : figure(608, 392, 0.95, m, false, -15)) +
        text(445, 561, '连续低姿  ' + (f.lowSeconds ?? m.lowSeconds ?? m.durationSec ?? 0) + ' 秒', 26, INK_DARK, 'font-weight="600"')
      )
    case '#04': {
      const energy = Number.isFinite(+(f.motionEnergy ?? m.intensity)) ? +(f.motionEnergy ?? m.intensity) : 0.75
      const parts = m.participants ?? 2
      return (
        repeat(parts, (i) =>
          figure(390 + (i * 490) / Math.max(1, parts - 1), 324 + (i % 2) * 39, 1.45, {}, false, (i % 2 ? 1 : -1) * energy * 18),
        ) +
        line(
          'M355 255h' + num(185 * energy) + 'l-24 -18m24 18l-24 18M927 255h-' + num(185 * energy) + 'l24 -18m-24 18l24 18',
          '#DC2626',
          6,
        ) +
        text(927, 586, 'Δ ' + (f.offsetSec ?? 0) + ' s', 22, INK_MID)
      )
    }
    case '#05':
      return (
        rect(40, 280, 222, 310, '#047857', 18, 'fill-opacity=".05" stroke="#047857" stroke-opacity=".7" stroke-dasharray="9 8" stroke-width="3"') +
        text(62, 320, '白名单 · 排队区', 20, '#047857') +
        repeat(6, (i) => small(i, 95 + (i % 2) * 77, 365 + Math.floor(i / 2) * 70)) +
        '<ellipse cx="640" cy="418" rx="330" ry="140" stroke="#B45309" stroke-opacity=".75" stroke-width="3" fill="#F59E0B" fill-opacity=".1"/>' +
        repeat(Math.min(45, f.peopleCount ?? m.crowdPeak ?? 22), (i) =>
          small(i, 640 + Math.sin(i * 2.4) * Math.sqrt(i) * 41, 389 + Math.cos(i * 2.4) * Math.sqrt(i) * 16),
        )
      )
    case '#06': {
      const blade = m.itemType === 'prop_blade'
      const shape = blade ? '<path d="M0 0H160L210 -23H0Z" fill="url(#metal)" stroke="#64748B" stroke-width="1.5"/>' : line('M0 -8H187', '#7C8AA0', 18)
      return (
        figure(476, 290, 2.2) +
        `<g transform="translate(562 448) rotate(-19)">${shape}</g>` +
        line('M815 342L891 235', '#B45309', 2, 'stroke-dasharray="5 6"') +
        rect(890, 110, 340, 220, '#FFFFFF', 14, 'stroke="#B45309" stroke-width="2.5"') +
        text(914, 150, '局部放大 · 反光 ' + Math.round(100 * (Number(m.reflectivity) || 0)) + '%', 20, INK_MID) +
        `<g transform="translate(925 271) rotate(-12) scale(1.32)">${shape}</g>`
      )
    }
    case '#08':
      return (
        figure(546, 277, 2.16) +
        (m.caseType === 'full_mask_stay' ? rect(510, 200, 72, 76, '#94A3B8', 26) : '') +
        (m.caseType === 'oversize_parcel'
          ? rect(618, 338, 335, 214, '#D8BE98', 10, 'stroke="#A16207" stroke-opacity=".7" stroke-width="4"') +
            line('M786 339V553M621 400H950', '#C4A274', 12)
          : '') +
        text(844, 266, m.gate === 'off' ? '提示关闭' : m.gate === 'outside' ? '时段外' : '仅核对停留与体积', 22, INK_MID)
      )
    default: {
      const people = row.people ||
        m.rankedResults?.slice(0, 2).map((c) => c.people[c.matchedIndex]) || [m.candidates?.[0] || seed.captures[0]]
      const veil =
        rect(0, 0, 1280, 158.4, 'url(#veil)', 0) +
        line('M0 158.4H1280', '#CBD5E1', 2) +
        text(44, 127, '匿名遮蔽 22%    /    仅比较衣着与随身物品', 21, '#475569')
      if (!people.length) return veil + text(508, 385, '未命中合成片段', 32, INK_SOFT)
      return (
        people
          .map(
            (p, i) =>
              figure(people.length === 1 ? 640 : 383 + i * 512, 197, 3.17, p, true) +
              rect(people.length === 1 ? 471 : 235 + i * 512, 606, 360, 42, '#FFFFFF', 10, 'fill-opacity=".9" stroke="#E2E8F0"') +
              text(
                people.length === 1 ? 483 : 247 + i * 512,
                635,
                [p.upper + p.garment, p.lower + p.bottom, ...(p.items || []).map((a) => a.color + a.kind)].join(' · '),
                20,
                INK_MID,
              ),
          )
          .join('') + veil
      )
    }
  }
}

export function renderShotSvg(row, index) {
  const code = row.module || '#09',
    m = row.metrics || {},
    n = hashSeed(row.seed ?? row.id)
  const color =
    row.triggered === false
      ? '#64748B'
      : ['#1D4ED8', '#C2410C', '#DC2626', '#DC2626', '#B45309', '#B91C1C', '#0F5E8C', '#B45309', '#1D4ED8'][+code.slice(1) - 1]
  const cat = seed.categories.find((c) => c.code === code)
  const f = row.timelineFrames?.[index ?? m.keyFrame] || {}
  const box = {
    1: [0.19, 0.35, 0.61, 0.45],
    2: [0.37, 0.395, 0.26, 0.225],
    3: [0.31, 0.49, 0.41, 0.22],
    4: [0.24, 0.3, 0.52, 0.49],
    5: [0.22, 0.32, 0.58, 0.5],
    6: [0.41, 0.46, 0.23, 0.2],
    7: [0.34, 0.29, 0.32, 0.55],
    8: [0.47, 0.44, 0.29, 0.35],
    9: [0.34, 0.29, 0.32, 0.55],
  }[+code.slice(1)]
  const [x, y, w, h] = box
  const boxes =
    row.detections ??
    (row.people || [{}]).map((_, i) => ({
      x: row.people?.length > 1 ? 0.18 + 0.4 * i : x,
      y,
      w: row.people?.length > 1 ? 0.24 : w,
      h,
      label: cat.shortName,
      score: row.confidence ?? 1,
    }))
  const observed = row.timestamp || row.createdAt
  const stamp = (typeof observed === 'string' && /(?:Z|[+-]\d\d:\d\d)$/.test(observed) && Number.isFinite(Date.parse(observed))
    ? new Date(Date.parse(observed) + 8 * 3600000).toISOString()
    : String(observed || '合成演练')).slice(0,19).replace('T',' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1280 720" font-family="PingFang SC, -apple-system, sans-serif" font-weight="500">
  <defs>
  <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#E7F0F9"/><stop offset=".55" stop-color="#F4F7FB"/><stop offset="1" stop-color="#FAF8F4"/></linearGradient>
  <linearGradient id="road" x2="0" y2="1"><stop stop-color="#EEF1F4"/><stop offset="1" stop-color="#DDE3E9"/></linearGradient>
  <linearGradient id="metal"><stop stop-color="#9DB4CA"/><stop offset=".58" stop-color="#FFFFFF"/><stop offset="1" stop-color="#8FB0CE"/></linearGradient>
  <pattern id="veil" width="18" height="18" patternUnits="userSpaceOnUse"><rect width="18" height="18" fill="#EDF1F5"/><path d="M0 18L18 0M-4 4L4 -4M14 22L22 14" stroke="#D9DFE7" stroke-width="5"/></pattern>
  </defs>
  ${city(n)}${scene(code, m, row, f, n)}${boxes.map((b) => frame(b, color)).join('')}
  ${rect(0, 0, 1280, 76, '#FFFFFF', 0, 'fill-opacity=".94"')}${line('M0 76H1280', '#E2E8F0', 1.5)}${rect(42, 25, 6, 26, color, 3)}${text(64, 47, (eventNumber(row) ? eventNumber(row) + '   ' : '') + cat.name, 24, INK_DARK, 'font-weight="600"')}
  ${text(466, 47, (row.camera || '').replace(/^CAM-/, '机位 ') + '   /   ' + (row.pointName || ''), 21, INK_MID)}${text(950, 47, stamp, 20, INK_SOFT)}
  ${rect(0, 664, 1280, 56, '#FFFFFF', 0, 'fill-opacity=".94"')}${line('M0 664H1280', '#E2E8F0', 1.5)}${text(40, 700, '江岸平安街区    /    AI 程序合成 · 演练画面', 21, '#1D4ED8')}
  ${text(905, 700, '仅作提示    ·    须经人工复核', 20, INK_SOFT)}
  </svg>`
}
