// 江岸老街区浅色电子态势图（viewBox 0 0 840 520，坐标与后端点位一致）
import { esc, hms, dur, showId } from './core.js'

const ROADS = [
  { cls: 'r-lane', d: 'M 300 22 L 506 82 L 585 140 L 700 214 L 800 262' },
  { cls: 'r-lane', d: 'M 104 272 L 150 215 L 270 115 L 322 64' },
  { cls: 'r-lane', d: 'M 128 418 L 300 438 L 470 470 L 548 506' },
  { cls: 'r-lane', d: 'M 475 275 L 452 338' },
  { cls: 'r-lane', d: 'M 18 322 L 225 345' },
  { cls: 'r-lane', d: 'M 0 112 L 96 75 L 158 18' },
  { cls: 'r-lane', d: 'M 225 345 L 262 420' },
  { cls: 'r-sub', name: '南京路', d: 'M 335 265 L 225 345 L 128 418 L 60 470' },
  { cls: 'r-sub', name: '青岛路', d: 'M 418 345 L 475 275 L 585 140 L 636 78' },
  { cls: 'r-sub', name: '江汉路', d: 'M 500 240 L 565 320 L 686 432' },
  { cls: 'r-main', name: '黎黄陂路', d: 'M 506 82 L 420 175 L 335 265' },
  { cls: 'r-main', name: '鄱阳街', d: 'M 0 52 L 96 75 L 270 115 L 420 175 L 620 255 L 792 353' },
  { cls: 'r-main', name: '胜利街', d: 'M 0 180 L 150 215 L 335 265' },
  { cls: 'r-main', name: '洞庭街', d: 'M 335 265 L 475 275 L 565 320 L 734 402' },
  { cls: 'r-major', name: '沿江大道', d: 'M 520 520 C 630 470 740 400 840 318' },
]
const ROAD_LABELS = [
  { t: '沿江大道', x: 600, y: 492, r: -26 },
  { t: '胜利街', x: 244, y: 245, r: 15 },
  { t: '洞庭街', x: 640, y: 350, r: 26 },
  { t: '鄱阳街', x: 140, y: 78, r: 13 },
  { t: '黎黄陂路', x: 470, y: 112, r: -47 },
  { t: '南京路', x: 168, y: 380, r: -37 },
  { t: '青岛路', x: 536, y: 196, r: -51 },
  { t: '江汉路', x: 612, y: 358, r: 42 },
]
const MARKS = [
  { t: '巴公房子', poly: '430,192 488,216 446,240', x: 458, y: 258 },
  { t: '平和打包厂', poly: '628,118 690,128 684,160 622,152', x: 656, y: 112 },
  { t: '咸安坊', poly: '352,286 410,288 404,322 348,318', x: 379, y: 340 },
  { t: '江汉关', poly: '610,410 640,400 650,424 620,434', x: 604, y: 398, tower: [616, 394] },
]
const PARKS = [
  'M 520 520 C 630 470 740 400 840 318 L 840 350 C 770 410 670 478 560 520 Z',
  'M 214 150 L 252 160 L 244 192 L 206 182 Z',
  'M 690 250 L 742 268 L 732 300 L 682 284 Z',
]
// 点位标签偏移：避开道路与地标
const LABEL = {
  'PT-01': { dx: -14, dy: -12, a: 'end' },
  'PT-02': { dx: 0, dy: -20, a: 'middle' },
  'PT-03': { dx: -14, dy: -6, a: 'end' },
  'PT-04': { dx: -14, dy: 24, a: 'end' },
  'PT-05': { dx: 14, dy: 24, a: 'start' },
  'PT-06': { dx: 16, dy: -6, a: 'start' },
  'PT-07': { dx: 16, dy: -8, a: 'start' },
  'PT-08': { dx: 0, dy: 30, a: 'middle' },
  'PT-09': { dx: -12, dy: -14, a: 'end' },
}
// 同一点位多次经过时，序号圆标按固定扇位错开，避免叠压
const FAN = [
  [0, 0],
  [18, -14],
  [18, 14],
  [-18, 14],
  [-18, -14],
  [0, -24],
  [0, 24],
]

function prng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
let fabric = ''
function blocks() {
  if (fabric) return fabric
  const r = prng(20261218)
  let out = ''
  for (let gy = -2; gy < 18; gy++)
    for (let gx = -2; gx < 27; gx++) {
      if (r() < 0.12) continue
      const w = 22 + r() * 12,
        h = 18 + r() * 10
      const x = gx * 36 + r() * 4,
        y = gy * 32 + r() * 4
      out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2.5"/>`
    }
  fabric = out
  return out
}

function base(id) {
  const roads = ROADS.map((r) => `<path class="${r.cls}" d="${r.d}"/>`).join('')
  const casing = ROADS.map((r) => `<path class="${r.cls}-case" d="${r.d}"/>`).join('')
  const labels = ROAD_LABELS.map(
    (l) => `<text class="m-road" x="${l.x}" y="${l.y}" transform="rotate(${l.r} ${l.x} ${l.y})">${l.t}</text>`,
  ).join('')
  const marks = MARKS.map(
    (m) =>
      `<polygon class="m-mark" points="${m.poly}"/>` +
      (m.tower ? `<rect class="m-mark-tower" x="${m.tower[0]}" y="${m.tower[1]}" width="9" height="12" rx="1.5"/>` : '') +
      `<text class="m-mark-t" x="${m.x}" y="${m.y}">${m.t}</text>`,
  ).join('')
  return `
  <defs>
    <clipPath id="${id}-land"><path d="M0 0H840V340C770 410 670 478 560 520H0Z"/></clipPath>
  </defs>
  <rect class="m-bg" width="840" height="520"/>
  <g class="m-blocks" clip-path="url(#${id}-land)" transform="rotate(-9 420 260)">${blocks()}</g>
  <g class="m-parks">${PARKS.map((d) => `<path d="${d}"/>`).join('')}</g>
  <path class="m-river" d="M 560 520 C 670 478 770 410 840 350 L 840 520 Z"/>
  <path class="m-shore" d="M 560 520 C 670 478 770 410 840 350"/>
  <path class="m-flow" d="M 640 520 C 720 486 790 440 840 402"/>
  <path class="m-flow" d="M 740 520 C 780 500 815 476 840 458"/>
  <text class="m-river-t" x="770" y="490" transform="rotate(-36 770 490)">长 江</text>
  <g class="m-casing">${casing}</g>
  <g class="m-roads">${roads}</g>
  <g class="m-marks">${marks}</g>
  <g class="m-roadlabels">${labels}</g>
  <g class="m-compass" transform="translate(800 44)">
    <circle r="18"/><path class="m-n" d="M0 -12 L4.5 2 L0 -1.5 L-4.5 2 Z"/><path class="m-s" d="M0 12 L4.5 -2 L0 1.5 L-4.5 -2 Z"/>
    <text x="0" y="-23">N</text>
  </g>
  <g class="m-scale" transform="translate(22 494)">
    <path d="M0 0V6M0 3H83.3M83.3 0V6"/>
    <text x="0" y="-6">0</text><text x="83" y="-6" text-anchor="middle">100 m</text>
    <text class="m-scale-note" x="100" y="7">合成示意 · 非测绘</text>
  </g>
  <g class="m-traj"></g>
  <g class="m-pts"></g>
  <g class="m-traj-top"></g>`
}

export function mountMap(svg, { id, onPick, compact = false } = {}) {
  svg.innerHTML = base(id)
  svg.classList.toggle('smap-compact', compact)
  const desk = svg.id === 'cmdMap'
  const ptsLayer = svg.querySelector('.m-pts')
  const trajLayer = svg.querySelector('.m-traj')
  const nodeLayer = svg.querySelector('.m-traj-top')
  const pick = (e) => {
    const g = e.target.closest('[data-pt]')
    if (g && onPick) onPick(g.dataset.pt)
  }
  svg.addEventListener('click', pick)
  svg.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      pick(e)
    }
  })
  return {
    points(points, { risk, selected, dim } = {}) {
      ptsLayer.innerHTML = points
        .map((p) => {
          const r = risk ? risk(p.id) : { tone: 'sky', pending: 0 }
          const L = LABEL[p.id] || { dx: 0, dy: 26, a: 'middle' }
          const sel = selected === p.id
          const pin = desk ? {
            'PT-01': [-25,-13,'end'], 'PT-02':[0,-42,'middle'], 'PT-03':[-21,-8,'end'],
            'PT-04':[-16,34,'end'], 'PT-05':[-15,48,'middle'], 'PT-06':[20,38,'start'],
            'PT-07':[-18,32,'end'], 'PT-08':[-8,43,'middle'], 'PT-09':[-18,-18,'end']
          }[p.id] : null
          const faded = dim && dim.length && !dim.includes(p.id)
          return `<g class="m-pt tone-${r.tone}${sel ? ' is-sel' : ''}${faded ? ' is-dim' : ''}" data-pt="${p.id}" transform="translate(${p.x} ${p.y})" tabindex="0" role="button" aria-label="${esc(showId(p.id) + ' ' + p.name + (r.pending ? '，待复核 ' + r.pending : ''))}">
            <title>${esc(showId(p.id) + ' · ' + p.name + ' · ' + p.zone + ' · ' + p.cameras.map(showId).join('、'))}</title>
            ${sel ? '<circle class="m-pt-pulse" r="14"/>' : ''}
            <circle class="m-pt-hit" r="22"/>
            <circle class="m-pt-halo" r="${sel ? 14 : 11}"/>
            ${r.rank === 4 ? '<path class="m-pt-core" d="M0 -8L8 0 0 8 -8 0Z"/>' :
              r.rank === 3 ? '<rect class="m-pt-core" x="-5.5" y="-5.5" width="11" height="11" rx="1"/>' :
              r.rank === 2 ? '<path class="m-pt-core" d="M0 -7L7 6H-7Z"/>' : '<circle class="m-pt-core" r="5.5"/>'}
            ${r.pending ? `<g class="m-pt-badge badge-${['crimson','red'].includes(r.tone) ? 'red' : 'amber'}" transform="translate(${desk ? '21 -21' : '12 -12'})"><circle r="${desk ? 17 : 9}"/><text y="${desk ? 9 : 4}">${r.pending}</text></g>` : ''}
            ${!desk || r.active || sel ? `<text class="m-pt-label" x="${pin?.[0] ?? L.dx}" y="${pin?.[1] ?? L.dy}" text-anchor="${pin?.[2] ?? L.a}">${esc(compact || desk ? p.name.replace(/广场|路口|北口|东门|南口$/, '') : p.name)}</text>` : ''}
          </g>`
        })
        .join('')
    },
    // 轨迹：线段 + 方向箭头 + 有序号圆标；耗时/距离/速度放在悬停提示，不在图上铺文字
    trajectory(nodes) {
      if (!nodes || !nodes.length) {
        trajLayer.innerHTML = ''
        nodeLayer.innerHTML = ''
        return
      }
      const seen = {}
      const pts = nodes.map((n) => {
        const k = n.x + ',' + n.y
        const j = (seen[k] = (seen[k] ?? -1) + 1)
        const [ox, oy] = FAN[j % FAN.length]
        const ring = Math.floor(j / FAN.length) * 8
        return { ...n, px: n.x + ox + (ox ? Math.sign(ox) * ring : 0), py: n.y + oy - ring }
      })
      let casing = '',
        segs = '',
        heads = ''
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1],
          b = pts[i]
        const broken = b.continuous === false
        const d = `M${a.px} ${a.py}L${b.px} ${b.py}`
        const tip = broken
          ? `${i} → ${i + 1} · 断点 · 间隔 ${dur(b.elapsedSec)}`
          : `${i} → ${i + 1} · 耗时 ${dur(b.elapsedSec)} · ${Math.round(+b.distanceM || 0)} m · ${(+b.speedMps || 0).toFixed(1)} m/s`
        casing += `<path class="m-seg-case" d="${d}"/>`
        segs += `<g class="m-seg-g"><path class="m-seg${broken ? ' is-broken' : ''}" d="${d}"/><path class="m-seg-hit" d="${d}"><title>${esc(tip)}</title></path></g>`
        const len = Math.hypot(b.px - a.px, b.py - a.py)
        if (len > 34) {
          const ang = (Math.atan2(b.py - a.py, b.px - a.px) * 180) / Math.PI
          const mx = a.px + (b.px - a.px) * 0.55,
            my = a.py + (b.py - a.py) * 0.55
          heads += `<path class="m-head${broken ? ' is-broken' : ''}" d="M-6 -5L5 0L-6 5Z" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)}) rotate(${ang.toFixed(1)})"/>`
        }
      }
      const last = pts.length - 1
      const dots = pts
        .map(
          (p, i) =>
            `<g class="m-node${i === 0 ? ' is-start' : ''}${i === last && i ? ' is-end' : ''}${p.continuous === false ? ' is-broken' : ''}"${p.pointId ? ` data-pt="${esc(p.pointId)}"` : ''} transform="translate(${p.px} ${p.py})"><title>${esc(
              i + 1 + ' · ' + showId(p.camera) + ' · ' + (p.pointName || '') + ' · ' + hms(p.timestamp) + (i ? ' · 距上一镜 ' + dur(p.elapsedSec) : ' · 起点'),
            )}</title><circle r="${desk ? 18 : 9.5}"/><text y="${desk ? 9 : 3.8}">${i + 1}</text></g>`,
        )
        .join('')
      trajLayer.innerHTML = `<g class="m-segs-case">${casing}</g><g class="m-segs">${segs}</g><g class="m-heads">${heads}</g>`
      nodeLayer.innerHTML = `<g class="m-nodes">${dots}</g>`
    },
  }
}
