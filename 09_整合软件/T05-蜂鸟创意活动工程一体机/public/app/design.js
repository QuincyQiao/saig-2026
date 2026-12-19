// 蜂鸟活动 · 方案数据模型（场地、点位、配色、灯光、报价）—— 浏览器与服务端共用的纯函数
import { audit, snapshot } from './quote27/audit.mjs'
import { yuan, toCents, areaText } from './quote27/calc.mjs'
import { rmbUpper } from './quote27/rmb.mjs'
import baseline from './quote27/baseline.js'

export { yuan, toCents, rmbUpper }
export const WATERMARK = '效果图示意 · AI 生成合成'
export const cash = n => '¥' + Number(yuan(Math.max(0, Math.round(n)))).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const cashShort = n => '¥' + Math.round(Number(n) / 100).toLocaleString('zh-CN')
export const clone = x => structuredClone(x)
export const round = n => Math.round(n * 1000) / 1000

// [名称, 深色主调, 点缀色, 浅底色, 辅助色]
export const themes = [
  ['松绿', '#1F5C4E', '#E3A04B', '#F6F1E6', '#86BBA8'],
  ['群青', '#253FA0', '#FF7A4D', '#F4F2EC', '#9DB4F5'],
  ['酒红', '#6E1E35', '#E2B567', '#FBF1E4', '#C9748A'],
  ['暖橘', '#C9542A', '#24463C', '#FFF4E6', '#F2B07E'],
  ['黑金', '#1A1A1D', '#C9A45C', '#F4EFE6', '#77777C']
]
export const lightings = {
  daylight: '自然日光',
  warm: '暖光氛围',
  stage: '舞台灯光'
}

// 灯光单独记住上一档。撤掉效果时不回滚点位、配色或报价，也不把已撤的灯光再存回去。
export function setLighting(s, mode, restoring=false) {
  if (!Object.hasOwn(lightings,mode)) throw Error('请选择已有灯光方案')
  if (mode===s.lighting) return
  if (restoring || mode==='daylight' || s.lighting==='daylight') delete s.previousLighting
  else s.previousLighting=s.lighting
  s.lighting=mode
}

export const categoryNames = { M: '美陈与印刷', F: '桌椅家具', L: '灯光音响', S: '搭建与运输', D: '设计服务', X: '其他物料与服务' }
export const codeCategory = (code = '') => (categoryNames[String(code)[0]] ? String(code)[0] : 'X')

export const extraPrices = [
  { code: 'M11', name: '拍照打卡墙（花艺拱门）', mode: 'count', unitCents: 260000 },
  { code: 'M12', name: '绿植花艺造景组', mode: 'count', unitCents: 48000 },
  { code: 'F01', name: '宴会椅（含椅套）', mode: 'count', unitCents: 1800 },
  { code: 'F03', name: '洽谈圆桌椅（1 桌 4 椅）', mode: 'count', unitCents: 14000 },
  { code: 'F04', name: 'VIP 沙发茶几组', mode: 'count', unitCents: 68000 },
  { code: 'F05', name: '演讲台（含麦架）', mode: 'count', unitCents: 32000 },
  { code: 'F06', name: '休息长凳', mode: 'count', unitCents: 16000 },
  { code: 'F07', name: '茶歇甜品台（含台裙摆台）', mode: 'count', unitCents: 120000 },
  { code: 'L01', name: '面光灯（200W LED）', mode: 'count', unitCents: 18000 },
  { code: 'L02', name: '染色帕灯（180W RGBW）', mode: 'count', unitCents: 11000 },
  { code: 'L03', name: '轨道射灯组', mode: 'count', unitCents: 15000 },
  { code: 'L04', name: '音箱 + 无线麦套装', mode: 'count', unitCents: 180000 },
  { code: 'L05', name: '调音台', mode: 'count', unitCents: 65000 },
  { code: 'L06', name: '配电箱 + 过线槽', mode: 'count', unitCents: 58000 },
  { code: 'L07', name: 'LED 高清屏（P2.5 租赁）', mode: 'area', unitCents: 45000 },
  { code: 'L08', name: '氛围串灯（10 米/组）', mode: 'count', unitCents: 18000 },
  { code: 'S01', name: '舞台地台（木结构包边）', mode: 'area', unitCents: 12000 },
  { code: 'S02', name: '搭建撤场人工（含电工）', mode: 'count', unitCents: 65000 },
  { code: 'S03', name: '物料往返运输', mode: 'count', unitCents: 80000 },
  { code: 'S04', name: '一米线隔离带套装', mode: 'count', unitCents: 26000 },
  { code: 'D01', name: '主题与空间策划设计', mode: 'count', unitCents: 168000 },
  { code: 'D02', name: '延展物料平面设计', mode: 'count', unitCents: 36000 }
]
export function defaultPrices() {
  return [...clone(baseline.prices), ...clone(extraPrices)]
}

// type: [名称, 价目编码, 长m, 高m, 深m, 单位, 计价面(face 立面 / floor 地面 / 数字=固定第二边), 单件功率kW, 单件座位, 印刷规格]
export const kinds = {
  back: ['主视觉背景', 'M01', 6.0, 3.2, 0.45, '面', 'face', 0, 0, { bleed: 50, safe: 100, min: 72, material: '哑光喷绘布', process: '520灯布哑光喷绘' }],
  stage: ['舞台地台', 'S01', 8.0, 0.45, 3.0, '座', 'floor', 0, 0, null],
  truss: ['灯光桁架', 'M04', 6.8, 3.9, 0.4, '组', 0.6, 0, 0, null],
  ledscreen: ['LED 大屏', 'L07', 4.0, 2.25, 0.3, '块', 'face', 1.2, 0, null],
  carpet: ['地毯', 'M10', 2.0, 0.02, 6.0, '片', 'floor', 0, 0, null],
  arch: ['拍照打卡墙', 'M11', 3.0, 2.7, 0.7, '座', 'face', 0.1, 0, { bleed: 30, safe: 60, min: 100, material: '写真覆板', process: '写真覆板异形裁切' }],
  greenery: ['绿植花艺', 'M12', 1.1, 1.4, 0.7, '组', 'face', 0, 0, null],
  refreshment: ['茶歇甜品台', 'F07', 2.4, 0.9, 0.8, '张', 'face', 0.2, 0, null],
  fairylight: ['氛围串灯', 'L08', 8.0, 3.4, 0.3, '组', 'face', 0.05, 0, null],
  desk: ['签到台', 'M06', 1.8, 1.0, 0.65, '张', 'face', 0, 0, { bleed: 20, safe: 30, min: 150, material: 'KT板', process: '写真裱板' }],
  sign: ['导视立牌', 'M03', 0.6, 1.6, 0.45, '块', 'face', 0, 0, { bleed: 20, safe: 35, min: 150, material: 'PVC雪弗板', process: 'UV平板直喷' }],
  panel: ['展板', 'M02', 1.2, 2.0, 0.4, '面', 'face', 0, 0, { bleed: 20, safe: 40, min: 150, material: 'PP合成纸', process: '高清写真覆哑膜' }],
  flag: ['道旗', 'M09', 0.65, 2.6, 0.45, '面', 'face', 0, 0, { bleed: 20, safe: 35, min: 150, material: '双面刀旗布', process: '热升华双面' }],
  table: ['展陈桌', 'M06', 1.8, 0.8, 0.7, '张', 'face', 0, 0, null],
  seating: ['座椅', 'F01', 4.0, 0.85, 3.0, '把', 'face', 0, 1, null],
  lounge: ['洽谈圆桌', 'F03', 1.8, 0.75, 1.8, '组', 'face', 0, 4, null],
  vip: ['VIP 沙发', 'F04', 2.2, 0.8, 1.4, '组', 'face', 0, 3, null],
  podium: ['演讲台', 'F05', 0.8, 1.15, 0.6, '座', 'face', 0.02, 0, null],
  bench: ['休息长凳', 'F06', 1.8, 0.45, 0.5, '条', 'face', 0, 2, null],
  washlight: ['面光灯', 'L01', 1.2, 2.6, 0.6, '盏', 'face', 0.2, 0, null],
  parlight: ['染色帕灯', 'L02', 1.2, 0.5, 0.5, '盏', 'face', 0.18, 0, null],
  tracklight: ['轨道射灯', 'L03', 1.6, 3.0, 0.3, '组', 'face', 0.1, 0, null],
  speaker: ['音箱', 'L04', 0.7, 1.9, 0.6, '套', 'face', 1.5, 0, null],
  avdesk: ['调音台', 'L05', 1.6, 1.0, 0.8, '套', 'face', 0.3, 0, null],
  power: ['配电箱', 'L06', 0.7, 1.2, 0.45, '套', 'face', 0, 0, null],
  barrier: ['一米线', 'S04', 2.0, 0.95, 0.4, '套', 'face', 0, 0, null]
}
export const typeName = type => kinds[type]?.[0] || type
// 地面层 / 悬挂层：不参与碰撞
export const LAYER_FREE = new Set(['carpet', 'stage', 'truss', 'fairylight', 'ledscreen', 'back'])
// 按“组”记数量的点位（加减时改数量，而不是新增点位）
export const GROUPED = new Set(['seating', 'washlight', 'parlight', 'tracklight'])

// 内置场地（照片为公开授权素材或 AI 生成示意底图，相机参数用于实景合成透视）
export const venues = [
  {
    key: 'hall', label: '钢构展厅 · 市集', venue: '钢构展厅', kind: '市集', title: '江城造物节',
    w: 16, d: 12, people: 120, budget: 18000, theme: 0, photo: './assets/venue/hall.jpg',
    credit: '场地照：Brian Wangenheim / Unsplash',
    cam: { vx: 0.513, vy: 0.516, f: 0.5, hc: 1.6, z0: 1.4 },
    brief: '120 人手作市集，橘色搭墨绿，要主视觉、展陈桌、签到导视和道旗，预算 18000 元。'
  },
  {
    key: 'art', label: '天窗画廊 · 展览', venue: '天窗画廊', kind: '展览', title: '光的形状',
    w: 10, d: 7, people: 60, budget: 12000, theme: 1, photo: './assets/venue/gallery.jpg',
    credit: '场地照：Julia Taubitz / Unsplash',
    cam: { vx: 0.53, vy: 0.539, f: 0.52, hc: 1.6, z0: 3.4 },
    brief: '60 人设计展，群青蓝，保留自然采光，做主视觉墙、4 幅展板配射灯，预算 12000 元。'
  },
  {
    key: 'conf', label: '滨江多功能厅 · 发布会', venue: '滨江多功能厅', kind: '发布会', title: '滨江创想发布会',
    w: 18, d: 12, people: 100, budget: 28000, theme: 0, photo: './assets/venue/conf.jpg',
    credit: '场地底图：AI 生成示意（无真实场地与肖像）',
    cam: { vx: 0.497, vy: 0.547, f: 0.5, hc: 1.7, z0: 2.2 },
    brief: '100 人新品发布会，要舞台、主背景、演讲台、灯光架、VIP 沙发和观众座椅，预算 28000 元。'
  }
]
export const CUSTOM_CAM = { vx: 0.5, vy: 0.5, f: 0.55, hc: 1.6, z0: 1.5 }

export function point(type, id, x, y, opts = {}) {
  const [label, material, L, H, D, unit] = kinds[type]
  return {
    id, type, name: opts.name || label, material,
    x: round(x), y: round(y),
    length: round(opts.length ?? L), width: round(opts.height ?? H), depth: round(opts.depth ?? D),
    unit, qty: opts.qty ?? 1, ...(opts.extra || {})
  }
}

// 所有入口共用同一布局分类。这里只选布置与配色，不为新场地填充尺寸。
const layouts = {
  市集:0, 快闪:0, 展览:1, 展会:1, 沙龙:1, 发布会:2, 年会:2, 论坛:2,
  婚礼:2, 庆典:2, 路演:2, 会议:2, 开幕式:2
}
export const venuePreset = kind => layouts[kind] ?? 0

export function fresh(index = 0) {
  const v = venues[index] || venues[0]
  return {
    id: 'A', name: '方案 A',
    venueIndex: venues.indexOf(v), venue: v.venue, title: v.title, kind: v.kind, brief: v.brief,
    w: v.w, d: v.d, people: v.people, budget: v.budget, theme: v.theme, lighting: 'daylight',
    cam: { ...v.cam }, photo: v.photo, credit: v.credit,
    prices: defaultPrices(), taxRate: baseline.quote.taxRate,
    pt: [], zones: [], services: [], surcharge: true, seq: 0, version: 0
  }
}

const sep = (p, q, g = 0) => Math.abs(p.x - q.x) * 2 >= p.length + q.length + 2 * g - 1e-6 || Math.abs(p.y - q.y) * 2 >= p.depth + q.depth + 2 * g - 1e-6
export const bounded = (s, p) => p.x >= p.length / 2 - 1e-6 && p.y >= p.depth / 2 - 1e-6 && p.x + p.length / 2 <= s.w + 1e-6 && p.y + p.depth / 2 <= s.d + 1e-6
const solid = p => !LAYER_FREE.has(p.type)

// 只计算标出通道的连续直行宽度，不以侧边另一块空地代替被占用的通道。
export function markedAisles(s) {
  return s.pt.filter(p => p.type === 'carpet' && /通道/.test(p.name)).map(p => {
    const left = p.x - p.length / 2, right = p.x + p.length / 2
    const blocks = [...s.pt, ...(s.zones || [])].filter(q => solid(q) && !sep(p, q))
    const intervals = blocks.map(q => [q.x - q.length / 2, q.x + q.length / 2]).sort((a,b) => a[0]-b[0])
    let cursor = left, clear = 0
    for (const [a,b] of intervals) {
      clear = Math.max(clear, a - cursor)
      cursor = Math.max(cursor,b)
    }
    return { path:p, blocks, clear:round(Math.max(clear,right - cursor)) }
  })
}

export function errors(s) {
  const problems = []
  if (!s.pt.length) problems.push('还没有放任何物品')
  const all = [...s.pt, ...(s.zones || [])]
  all.forEach((p, i) => {
    if (!bounded(s, p)) problems.push(p.id + ' 超出场地')
    if (!solid(p)) return
    for (const q of all.slice(0, i)) {
      if (!solid(q)) continue
      if (!sep(q, p)) problems.push(q.id + ' 与 ' + p.id + ' 重叠')
    }
  })
  for (const {path,blocks} of markedAisles(s)) {
    for (const q of blocks) problems.push(`${q.id} ${q.name} 占用 ${path.id} 通道，请调整落位`)
  }
  return problems
}

function clampInside(s, p) {
  p.length = round(Math.min(p.length, s.w - 0.2))
  p.depth = round(Math.min(p.depth, s.d - 0.2))
  p.x = round(Math.min(Math.max(p.x, p.length / 2 + 0.05), s.w - p.length / 2 - 0.05))
  p.y = round(Math.min(Math.max(p.y, p.depth / 2 + 0.05), s.d - p.depth / 2 - 0.05))
}

export function place(s, p) {
  clampInside(s, p)
  if (solid(p)) {
    const others = s.pt.filter(q => solid(q) || (q.type === 'carpet' && /通道/.test(q.name)))
    const free = o => bounded(s, o) && others.every(q => sep(q, o, 0.15))
    if (!free(p)) {
      let best = Infinity, xy = null
      const step = Math.max(0.15, Math.max(s.w, s.d) / 70)
      for (let x = p.length / 2 + 0.1; x <= s.w - p.length / 2 - 0.1; x += step) {
        for (let y = p.depth / 2 + 0.1; y <= s.d - p.depth / 2 - 0.1; y += step) {
          const dist = (p.x - x) ** 2 + (p.y - y) ** 2 * 1.3
          if (dist < best && free({ ...p, x, y })) { best = dist; xy = [x, y] }
        }
      }
      if (xy) { p.x = round(xy[0]); p.y = round(xy[1]) }
    }
  }
  s.pt.push(p)
  return p
}

const nextId = s => 'P' + String(++s.seq).padStart(2, '0')
export function seatBlock(qty, maxLen) {
  const cols = Math.max(2, Math.min(14, Math.floor(maxLen / 0.55)))
  const rows = Math.max(1, Math.ceil(qty / cols))
  return { length: round(Math.min(maxLen, cols * 0.55)), depth: round(rows * 0.9), rows, cols }
}

// 默认布置：按场地尺寸与活动类型给出一版干净可落地的方案
export function generate(s) {
  s.pt = []; s.zones = []; s.services = []; s.seq = 0; s.version = (s.version || 0) + 1
  const { w, d, kind } = s
  const add = (type, x, y, opts) => place(s, point(type, nextId(s), x, y, opts))
  const layout = venuePreset(kind), market = layout===0, expo = layout===1, launch = layout===2
  const backL = round(Math.min(expo ? 5 : 8, w * (expo ? 0.5 : 0.44)))
  const backH = expo ? 2.7 : launch ? 3.6 : 3.2
  if (launch) {
    const stageL = round(Math.min(w * 0.56, backL + 2))
    add('stage', w / 2, 2.15, { length: stageL, depth: 3 })
  }
  add('back', w / 2, 0.4, { length: backL, height: backH })
  if (!expo) add('truss', w / 2, 0.62, { length: round(backL + 0.9), height: round(backH + 0.6) })

  if (launch) {
    add('podium', w / 2 - backL * 0.32, 2.3)
    const halfAisle = 1, sofaWidth = kinds.vip[2]
    const inner = halfAisle + .25 + sofaWidth / 2
    const vipXs = (['会议','论坛','路演'].includes(kind) ? [] : [-(inner + sofaWidth + .25), -inner, inner]).filter(dx => Math.abs(dx) + sofaWidth/2 + .15 <= w/2)
    vipXs.forEach((dx, i) => add('vip', w / 2 + dx, 4.6, { name: '贵宾沙发 ' + (i + 1) }))
    const total = Math.max(4, Math.ceil(s.people * (vipXs.length ? .96 : 1) / 4) * 4)
    const half = Math.ceil(total / 2)
    for (const [fx, qty, name] of [[0.27, half, '观众席 左'], [0.73, total - half, '观众席 右']]) {
      const blk = seatBlock(qty, Math.min(w * 0.36, 6.4))
      add('seating', w * fx, Math.min(d - blk.depth / 2 - 1.6, 5.6 + blk.depth / 2), { name, qty, length: blk.length, depth: blk.depth, extra: { rows: blk.rows, cols: blk.cols } })
    }
    add('carpet', w / 2, round(3.7 + (d - 3.7) / 2), { length: halfAisle * 2, depth: round(d - 3.9), name: '中央通道地毯' })
    add('washlight', w * 0.1, 3.6, { qty: 3, name: '左侧面光灯' })
    add('washlight', w * 0.9, 3.6, { qty: 3, name: '右侧面光灯' })
    add('parlight', w / 2 - backL / 2 - 0.4, 1.05, { qty: 4, name: '左侧染色帕灯' })
    add('parlight', w / 2 + backL / 2 + 0.4, 1.05, { qty: 4, name: '右侧染色帕灯' })
    add('speaker', w / 2 - backL / 2 - 1.6, 2.4, { name: '左主音箱' })
    add('speaker', w / 2 + backL / 2 + 1.6, 2.4, { name: '右主音箱' })
    add('avdesk', w * 0.86, d - 1.1)
  }
  if (market) {
    const blk = seatBlock(24, Math.min(w * 0.34, 5.6))
    add('seating', w / 2, 1.9 + blk.depth / 2, { name: '分享会座椅', qty: 24, length: blk.length, depth: blk.depth, extra: { rows: blk.rows, cols: blk.cols } })
    const rows = kind === '快闪' ? 2 : s.people > 180 ? 4 : 3
    let n = 0
    for (let r = 0; r < rows; r++) for (const fx of [0.17, 0.83]) {
      n++
      add('table', w * fx, d * (0.4 + r * 0.15), { name: '展陈桌 ' + String(n).padStart(2, '0') })
    }
    add('lounge', w * 0.38, d * 0.7, { name: '洽谈圆桌 1' })
    add('lounge', w * 0.62, d * 0.7, { name: '洽谈圆桌 2' })
    add('washlight', w / 2 - backL / 2 - 0.9, 1.55, { qty: 2, name: '左侧面光灯' })
    add('washlight', w / 2 + backL / 2 + 0.9, 1.55, { qty: 2, name: '右侧面光灯' })
    add('parlight', w * 0.1, 0.6, { qty: 3, name: '左侧染色帕灯' })
    add('parlight', w * 0.9, 0.6, { qty: 3, name: '右侧染色帕灯' })
    add('speaker', w / 2 - backL / 2 - 0.9, 0.5, { name: '主音箱' })
    add('flag', w * 0.05, d * 0.86, { name: '道旗 1' })
    add('flag', w * 0.95, d * 0.86, { name: '道旗 2' })
  }
  if (expo) {
    let n = 0
    for (const fy of kind==='沙龙' ? [.38] : [.38,.62]) for (const fx of [0.16, 0.84]) {
      n++
      add('panel', w * fx, d * fy, { name: '作品展板 ' + String(n).padStart(2, '0') })
    }
    add('tracklight', w * 0.16, d * 0.24, { qty: 2, name: '左侧轨道射灯' })
    add('tracklight', w * 0.84, d * 0.24, { qty: 2, name: '右侧轨道射灯' })
    add('washlight', w / 2 - backL / 2 - 0.8, 1.2, { qty: 1, name: '左侧面光灯' })
    add('washlight', w / 2 + backL / 2 + 0.8, 1.2, { qty: 1, name: '右侧面光灯' })
    if(kind==='沙龙'){
      const qty=Math.max(1,Math.min(s.people,Math.floor(w*.52/.55)*Math.floor(d*.35/.9)))
      const blk=seatBlock(qty,w*.52)
      add('seating',w*.5,d*.49,{name:'交流席',qty,length:blk.length,depth:blk.depth,extra:{rows:blk.rows,cols:blk.cols}})
    }else add('bench', w * 0.5, d * 0.52, { name: '休息长凳' })
    add('table', w * 0.62, d * 0.8, { name: '留言长桌' })
    add('lounge', w * 0.84, d * 0.84, { name: '洽谈圆桌' })
  }
  add('desk', w * (expo ? 0.3 : 0.2), d - 0.75, { name: launch ? '嘉宾签到台' : '签到台' })
  add('sign', w * (expo ? 0.08 : 0.88), d - 0.5, { name: '入口导视' })
  add('power', 0.45, d * 0.5, { name: '配电箱' })

  s.services = [
    { id: 'E01', name: '搭建撤场人工（含电工）', material: 'S02', unit: '人天', qty: launch ? 6 : market ? 4 : 2 },
    { id: 'E02', name: '物料往返运输', material: 'S03', unit: '车次', qty: launch || market ? 2 : 1 }
  ]
  return s
}

const has = (s, type) => s.pt.some(p => p.type === type)
// 点位编辑器允许非分组物料也填数量。盘点、增减和报价始终以同一个 qty 为准。
const count = (s, type) => s.pt.reduce((n,p) => n + (p.type === type ? p.qty : 0), 0)
export const countType = count
const backOf = s => s.pt.find(p => p.type === 'back')
const stageOf = s => s.pt.find(p => p.type === 'stage')

// 新物品的默认落点（交给 place 自动避让）
function slotFor(s, type, n) {
  const { w, d } = s, back = backOf(s), stage = stageOf(s)
  const bx = back?.x ?? w / 2, bl = back?.length ?? w * 0.4
  const side = n % 2 ? 1 : -1
  switch (type) {
    case 'arch': return [n % 2 ? w * 0.3 : w * 0.7, d * 0.56, {}]
    case 'greenery': {
      const slots = [[bx - bl / 2 - 0.7, 0.5], [bx + bl / 2 + 0.7, 0.5], [w * 0.34, d * 0.6], [w * 0.66, d * 0.6], [w * 0.2, d * 0.3], [w * 0.8, d * 0.3]]
      const [x, y] = slots[n % slots.length]
      return [x, y, {}]
    }
    case 'ledscreen': {
      const L = round(Math.min(bl * 0.62, 6)), H = round(L * 9 / 16)
      const y = stage ? stage.y - stage.depth / 2 + 0.5 : (back ? back.y + 0.45 : 0.6)
      if (n === 0) return [bx, y, { length: L, height: H, extra: { elev: stage ? 1.0 : 0.6 } }]
      return [side > 0 ? w * 0.86 : w * 0.14, d * 0.28, { length: 2.4, height: 1.35, extra: { elev: 0.9 } }]
    }
    case 'refreshment': return [n % 2 ? w * 0.26 : w * 0.74, d * 0.5, {}]
    case 'fairylight': {
      const ys = [0.34, 0.56, 0.78, 0.22]
      return [w / 2, d * ys[n % ys.length], { length: round(w * 0.82) }]
    }
    case 'panel': return [n % 2 ? w * 0.84 : w * 0.16, d * (0.35 + 0.14 * Math.floor(n / 2)), { name: '展板 ' + String(n + 1).padStart(2, '0') }]
    case 'table': return [n % 2 ? w * 0.83 : w * 0.17, d * (0.4 + 0.13 * Math.floor(n / 2)), { name: '展陈桌 ' + String(n + 1).padStart(2, '0') }]
    case 'lounge': return [n % 2 ? w * 0.62 : w * 0.38, d * 0.72, { name: '洽谈圆桌 ' + (n + 1) }]
    case 'vip': return [w * (0.5 + side * 0.17 * Math.ceil(n / 2)), (stage ? stage.y + stage.depth / 2 + 1.2 : d * 0.35), { name: 'VIP 沙发 ' + (n + 1) }]
    case 'bench': return [w * (0.5 + side * 0.15), d * 0.55, {}]
    case 'stage': return [w / 2, (back ? back.y + back.depth / 2 + 1.6 : 2), { length: round(Math.min(w * 0.5, bl + 1.6)), depth: 2.6 }]
    case 'back': return [w / 2, 0.4, { length: round(Math.min(w * 0.44, 8)) }]
    case 'truss': return [bx, (back?.y ?? 0.4) + 0.22, { length: round(bl + 0.9), height: round((back?.width ?? 3.2) + 0.6) }]
    case 'podium': return [bx - bl * 0.3, stage ? stage.y : 2, {}]
    case 'desk': return [w * 0.2, d - 0.8, {}]
    case 'sign': return [w * 0.88, d - 0.5, {}]
    case 'flag': return [n % 2 ? w * 0.95 : w * 0.05, d * (0.86 - 0.18 * Math.floor(n / 2)), { name: '道旗 ' + (n + 1) }]
    case 'carpet': return [w / 2, d * 0.66, { length: 2, depth: round(d * 0.5) }]
    case 'speaker': return [side > 0 ? bx + bl / 2 + 1.4 : bx - bl / 2 - 1.4, 1.2, {}]
    case 'avdesk': return [w * 0.86, d - 1.1, {}]
    case 'barrier': return [w * 0.5, d - 0.5, {}]
    case 'power': return [0.45, d * 0.5, {}]
    default: return [w / 2, d / 2, {}]
  }
}

function resizeSeating(p) {
  // 6.05 / 0.55 有浮点误差，不能每次调整数量都少一列或改窄手填的座区。
  p.cols = Math.max(1,Math.min(14,Math.floor((p.length+1e-6)/0.55)))
  p.rows = Math.ceil(p.qty/p.cols)
  if (!p.manualSize) p.depth = round(p.rows*0.9)
}

export function addItem(s, type, qty, allowed = () => true) {
  if (!Object.hasOwn(kinds,type)) return null
  const name = typeName(type)
  if (GROUPED.has(type)) {
    const existing = s.pt.filter(p => p.type === type && allowed(p))
    const n = qty || (type === 'seating' ? 20 : 2)
    if (existing.length) {
      const target = existing.reduce((a, b) => (a.qty <= b.qty ? a : b))
      target.qty += n
      if (type === 'seating') {
        resizeSeating(target)
        target.y = round(Math.min(s.d - target.depth / 2 - 0.3, Math.max(target.depth / 2 + 0.3, target.y)))
      }
      return `加了 ${n} ${kinds[type][5]}${name}`
    }
    if (type === 'seating') {
      const blk = seatBlock(n, Math.min(s.w * 0.4, 6))
      const back = backOf(s)
      place(s, point('seating', nextId(s), s.w / 2, (back ? back.y + 1.6 : 1.5) + blk.depth / 2, { qty: n, name: '座椅区', length: blk.length, depth: blk.depth, extra: { rows: blk.rows, cols: blk.cols } }))
    } else {
      const [x, y] = slotFor(s, type, 0)
      const back = backOf(s)
      const px = type === 'tracklight' ? s.w * 0.16 : back ? back.x - back.length / 2 - 0.8 : x
      place(s, point(type, nextId(s), px, type === 'tracklight' ? s.d * 0.25 : (back?.y ?? 0.4) + 0.9, { qty: n }))
    }
    return `加了 ${n} ${kinds[type][5]}${name}`
  }
  const n = Math.max(1, Math.min(qty || 1, type === 'table' || type === 'panel' ? 12 : 6))
  const single = ['back', 'stage', 'truss', 'carpet', 'avdesk', 'power']
  if (single.includes(type) && has(s, type)) return `已经有${name}了`
  for (let i = 0; i < n; i++) {
    const k = count(s, type)
    const [x, y, opts] = slotFor(s, type, k)
    place(s, point(type, nextId(s), x, y, opts))
  }
  return `加了 ${n} ${kinds[type][5]}${name}`
}

export function removeItem(s, type, qty, allowed = () => true) {
  const name = typeName(type)
  const list = s.pt.filter(p => p.type === type && allowed(p))
  if (!list.length) return null
  let n = qty ?? list.reduce((a,p) => a+p.qty,0), removed = 0
  for (const p of list.reverse()) {
    if (!n) break
    const take = Math.min(p.qty,n)
    setPointQty(s,p.id,p.qty-take)
    n -= take
    removed += take
  }
  return removed ? '减了 ' + removed + ' ' + kinds[type][5] + name : null
}

export function setQty(s, type, qty) {
  const cur = count(s, type)
  if (qty === cur) return null
  return qty > cur ? addItem(s, type, qty - cur) : removeItem(s, type, cur - qty)
}

export function setPointQty(s, id, qty) {
  const p = s.pt.find(x => x.id === id)
  if (!p) return
  if (qty <= 0) { s.pt.splice(s.pt.indexOf(p), 1); return }
  p.qty = Math.min(500, Math.round(qty))
  if (p.type === 'seating') resizeSeating(p)
}

// 手填点位不参加自动减配，显式锁定的点位也不能通过口语直接改写。
function listed(source, keys, value) {
  return keys.some(k => Array.isArray(source?.[k]) && source[k].includes(value))
}
export function lockedPoint(s,p,guards={},automatic=false) {
  return p.locked === true || p.protected === true || (automatic && Boolean(p.manual || p.manualSize)) ||
    [s,guards].some(v => listed(v,['lockedIds','lockedPointIds','protectedIds','locked','lockedItems'],p.id) ||
      listed(v,['lockedTypes','protectedTypes','locked','lockedItems'],p.type))
}
const keepType = (s,type,guards) => lockedPoint(s,{type},guards)

// 创意建议也走现有的本地物料库和点位布局，不允许额外改动保护项。
export function beautify(s,guards={}) {
  const changes = []
  for (const [type,n] of [['arch',1],['greenery',2],['fairylight',2],['ledscreen',1]]) {
    if (changes.length >= 2) break
    if (!has(s,type) && !keepType(s,type,guards)) changes.push(addItem(s,type,n))
  }
  if (s.lighting === 'daylight' && !guards.holdLighting && !guards.lighting) {
    setLighting(s,'warm')
    changes.push('灯光换成暖光氛围')
  }
  return changes.filter(Boolean)
}

// 每一步都按原账本重新计税，记录实际被减掉的点位，回放时不能换到同类的锁定点。
const TRIM_STEPS = [
  ['parlight', 2, 2], ['fairylight', 1, 0], ['greenery', 1, 0], ['ledscreen', 1, 0], ['washlight', 2, 2],
  ['flag', 1, 0], ['refreshment', 1, 0], ['lounge', 1, 0], ['panel', 1, 2], ['vip', 1, 1], ['arch', 1, 0],
  ['bench', 1, 0], ['tracklight', 1, 1], ['speaker', 1, 1], ['barrier', 1, 0], ['table', 1, 4]
]
export function trimPlan(s, targetYuan, guards={}) {
  const t=clone(s), actions=[]
  const targetCents=toCents(targetYuan)
  let totalCents=bill(t).totalCents
  for (const [type,step,keep] of TRIM_STEPS) {
    const list=t.pt.filter(p => p.type===type && !lockedPoint(t,p,guards,true)).reverse()
    let left=count(t,type)-keep
    for (const p of list) {
      if (totalCents<=targetCents || left<=0) break
      const before=p.qty
      // 只试算当前点位可去掉的数量；大批量时二分查找最少的减配步数。
      const limit=Math.min(left,before)
      const tryQty = n => {
        p.qty=before-n
        if (!p.qty) t.pt.splice(t.pt.indexOf(p),1)
        const cents=bill(t).totalCents
        if (!p.qty) t.pt.push(p)
        p.qty=before
        return cents
      }
      let lo=1, hi=Math.ceil(limit/step)
      while (lo<hi) {
        const mid=Math.floor((lo+hi)/2)
        if (tryQty(mid*step)<=targetCents) hi=mid
        else lo=mid+1
      }
      const qty=Math.min(limit,hi*step)
      const next=tryQty(qty)
      if (next>=totalCents) continue
      setPointQty(t,p.id,before-qty)
      actions.push({op:'remove',type,pointId:p.id,qty,from:before})
      left-=qty
      totalCents=next
    }
    if (totalCents<=targetCents) break
  }
  return { actions,totalCents,targetCents,reached:totalCents<=targetCents,overCents:Math.max(0,totalCents-targetCents) }
}
export function describeActions(actions) {
  const summary=new Map()
  for (const a of actions) summary.set(a.type,(summary.get(a.type)||0)+a.qty)
  return [...summary].map(([type,n]) => '减 ' + n + ' ' + kinds[type][5] + typeName(type)).join('、')
}

// 草稿只上送数量与锁定信息，服务端也能先核对目标。不依赖场地尺寸、单价或渲染。
export function quantityTarget(s,a,guards={}) {
  const {type,op,pointId,qty,from}=a
  if (!Object.hasOwn(kinds,type) || !['add','remove','set'].includes(op) ||
      (qty!=null && (!Number.isSafeInteger(qty) || qty<0 || qty>500 || (!qty && op!=='set'))) ||
      (qty==null && (op==='set' || op==='add' && GROUPED.has(type)))) throw Error('请确认物料、操作和准确的数量')
  const name=typeName(type), unit=kinds[type][5]
  const point=pointId && s.pt.find(p=>p.id===pointId && p.type===type)
  if (pointId && !point) throw Error('目标点位已变动，请重新选择')
  const now=point ? point.qty : count(s,type)
  if (from!=null && now!==from) throw Object.assign(Error((pointId||name)+'当前是 '+now+' '+unit+'，与起始数量不一致，请确认目标总数'),
    {pending:{type,op:'set',...(pointId&&{pointId})}})
  const want=op==='set'?qty:op==='remove'?now-(qty??now):now+(qty??1)
  if (want===now) return null
  if (want<0) throw Error(name+'当前只有 '+now+' '+unit+'，请确认减少数量')
  const allowed=p=>!lockedPoint(s,p,guards)
  const list=s.pt.filter(p=>p.type===type)
  const fixed=list.filter(p=>!allowed(p)).reduce((n,p)=>n+p.qty,0)
  if (keepType(s,type,guards) || (point ? !allowed(point) : want<fixed || GROUPED.has(type) && now>0 && now===fixed))
    throw Error((pointId||name)+'有锁定或要求保留的点位，请核对可调整数量')
  if (point && want>500) throw Error('单个点位最多 500 '+unit)
  if (['back','stage','truss','carpet','avdesk','power'].includes(type) && want>1 && want>now) throw Error(name+'请保留一个，重复布置需手动确认位置')
  return {name,unit,now,want,point,allowed}
}
function changeQuantity(s,a,guards) {
  const {type,pointId}=a
  const target=quantityTarget(s,a,guards)
  if (!target) return null
  const {name,unit,now,want,point,allowed}=target
  if (point) {
    setPointQty(s,point.id,want)
  } else {
    if (want<now) removeItem(s,type,now-want,allowed)
    else addItem(s,type,want-now,allowed)
    if (count(s,type)!==want) throw Error(name+'无法一次调整到 '+want+' '+unit+'，请分批核对落位')
  }
  if (s.pt.length>300 || new Set(s.pt.map(p=>p.id)).size!==s.pt.length || s.pt.some(p=>p.qty>500)) throw Error('请核对点位编号、数量和可用空间')
  return (pointId ? pointId+' ' : '')+name+' '+now+' → '+want+' '+unit
}
function runActions(s,actions,guards) {
  return actions.map(a=>changeQuantity(s,a,guards)).filter(Boolean)
}
export function applyActions(s, actions=[],guards={}) {
  const work=clone(s)
  const messages=runActions(work,actions,guards)
  if (messages.length) Object.assign(s,work)
  return messages
}

// 所有试算均以独立副本为输入。失败、空操作和纯询问不改变点位、seq 或版本。
export function simulateIntent(s,intent) {
  const next=clone(s), changes=[]
  if (intent.people!=null && intent.people!==next.people) {
    if (!Number.isSafeInteger(intent.people) || intent.people<1 || intent.people>3000) throw Error('请填写 1 至 3000 的预计人数')
    changes.push('人数 '+next.people+' → '+intent.people)
    next.people=intent.people
  }
  changes.push(...runActions(next,intent.actions||[],intent))
  if (intent.lighting && intent.lighting!==next.lighting) {
    setLighting(next,intent.lighting,intent.restoreLighting)
    changes.push('灯光换成'+lightings[next.lighting])
  }
  if (intent.theme!=null && intent.theme!==next.theme) {
    if (!Number.isInteger(intent.theme) || !themes[intent.theme]) throw Error('请选择已有配色')
    next.theme=intent.theme
    changes.push('配色换成'+themes[next.theme][0])
  }
  if (intent.beautify) changes.push(...beautify(next,intent))
  if (intent.budget!=null && intent.budget!==next.budget) {
    if (!(Number.isFinite(intent.budget) && intent.budget>0 && intent.budget<=1e10)) throw Error('请确认新的预算总额')
    changes.push('预算 '+cash(toCents(next.budget||0))+' → '+cash(toCents(intent.budget)))
    next.budget=intent.budget
  }
  let plan=null
  if (intent.trim) {
    const guards={...intent,protectedTypes:[...(intent.protectedTypes||[]),...(intent.actions||[]).map(a=>a.type)]}
    const current=bill(next).totalCents
    const goal=intent.budget || (intent.flavor==='cheaper' ? Math.floor(current*0.8)/100 : next.budget)
    if (!goal) throw Object.assign(Error('请说明想控制在多少元以内'),{pending:{field:'budget'}})
    plan=trimPlan(next,goal,guards)
    if (plan.actions.length) {
      runActions(next,plan.actions,guards)
      if (bill(next).totalCents!==plan.totalCents) throw Error('减配结果与账本不符，请重新核价')
      changes.push(describeActions(plan.actions))
    }
  }
  if (changes.length && JSON.stringify(next.pt)===JSON.stringify(s.pt) &&
      ['people','theme','lighting','budget'].every(k=>s[k]===next[k])) return {next:clone(s),changes:[],plan}
  if (changes.length) next.version=(s.version||0)+1
  return {next,changes,plan}
}

// 供已有调用方直接编辑；试算、查询、另建版本必须走独立副本。
export function applyIntent(s,intent) {
  if (intent.createVariant || (intent.readOnly && !intent.inspirationDraft)) return []
  const {next,changes}=simulateIntent(s,intent)
  if (changes.length) Object.assign(s,next)
  return changes
}

// 新方案（B/C…）：复制当前方案，并让它和原方案拉开差异
export function makeVariant(src, letter, flavor) {
  const v = clone(src)
  v.id = letter; v.name = '方案 ' + letter; v.version = 1
  const changes = []
  if (flavor === 'cheaper') {
    const target = Math.floor(bill(src).totalCents / 100 * 0.8)
    const plan = trimPlan(v, target)
    applyActions(v, plan.actions)
    if (plan.actions.length) changes.push(describeActions(plan.actions))
    if (v.lighting === 'stage') { setLighting(v,'warm'); changes.push('灯光换成暖光氛围') }
  } else {
    v.theme = (src.theme + 1) % themes.length
    changes.push('配色换成' + themes[v.theme][0])
    const order = ['daylight', 'warm', 'stage']
    setLighting(v,flavor === 'richer' ? 'stage' : order[(order.indexOf(src.lighting) + 1) % 3])
    changes.push('灯光换成' + lightings[v.lighting])
    changes.push(...beautify(v).filter(c => !c.startsWith('灯光')))
  }
  return { variant: v, changes }
}

export function inspectProduction(s) {
  const area = round(s.w * s.d)
  const seats = s.pt.reduce((n, p) => n + (kinds[p.type]?.[8] || 0) * p.qty, 0)
  const powerKw = round(s.pt.reduce((n, p) => n + (kinds[p.type]?.[7] || 0) * p.qty, 0))
  // 主通道：场地中线附近最宽的空档（只算落地的家具类物品）
  const stage = stageOf(s)
  const front = Math.max(stage ? stage.y + stage.depth / 2 : 0, s.d * 0.45)
  const blocks = s.pt.filter(p => solid(p) && !['washlight', 'parlight', 'speaker', 'power', 'flag', 'sign', 'greenery', 'podium'].includes(p.type) && p.y > front && p.y < s.d - 1.2)
    .map(p => [p.x - p.length / 2, p.x + p.length / 2]).sort((a, b) => a[0] - b[0])
  let aisle = 0, cursor = 0
  const gaps = []
  for (const [a, b] of blocks) { if (a > cursor) gaps.push([cursor, a]); cursor = Math.max(cursor, b) }
  if (cursor < s.w) gaps.push([cursor, s.w])
  for (const [a, b] of gaps) {
    if (a < s.w * 0.75 && b > s.w * 0.25 && a > 0.01 && b < s.w - 0.01) aisle = Math.max(aisle, b - a)
  }
  if (!blocks.length) aisle = s.w
  if (!aisle) aisle = Math.max(0, ...gaps.map(([a, b]) => b - a))
  const paths = markedAisles(s)
  aisle = paths.length ? Math.min(...paths.map(p => p.clear)) : round(aisle)
  const needPower = powerKw > 10 ? '63A 三相电 + 电工值守' : powerKw > 3.5 ? '32A 独立配电箱' : powerKw > 0 ? '16A 专线插座' : '无需额外用电'
  return { area, seats, powerKw, aisle, needPower, perPerson: round(area / Math.max(1, s.people)) }
}

// 报价：所有金额来自价目表，按 #27 同一口径计算并自检
function effectivePrices(s) {
  const prices = new Map((s.prices || defaultPrices()).map(p => [p.code, p]))
  for (const [i, item] of (s.extraItems || []).entries()) {
    const code = item.material || item.code || item.id || 'X' + (i + 1)
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(code)) throw Error('非标物料编码无效')
    if (prices.has(code)) continue
    const mode = item.mode || 'count'
    if (!['count', 'area'].includes(mode) || !Number.isSafeInteger(item.unitCents) || item.unitCents <= 0 || !item.name)
      throw Error('请填写非标物料名称、计价方式与单价')
    prices.set(code, { code, name: item.name, mode, unitCents: item.unitCents, unit: item.unit || (mode === 'area' ? '㎡' : '项') })
  }
  return [...prices.values()]
}

export function billPoints(s, prices = effectivePrices(s)) {
  const pts = s.pt.map(p => {
    const k = kinds[p.type]
    const dim = k[6]
    const width = dim === 'floor' ? p.depth : typeof dim === 'number' ? dim : p.width
    return { id: p.id, name: p.name, material: p.material, length: p.length, width: round(width), depth: p.depth, qty: p.qty, x: p.x, y: p.y, unit: p.unit, type: p.type }
  })
  for (const svc of s.services || []) pts.push({ ...svc, length: null, width: null, depth: null })
  if (s.surcharge) {
    pts.push({ id: 'D01', name: '主题与空间策划设计', material: 'D01', unit: '套', qty: 1, length: null, width: null, depth: null })
    const ext = s.pt.filter(p => kinds[p.type]?.[9]).reduce((n, p) => n + 1, 0)
    if (ext) pts.push({ id: 'D02', name: '延展物料平面设计', material: 'D02', unit: '款', qty: ext, length: null, width: null, depth: null })
  }
  for (const [i, item] of (s.extraItems || []).entries()) {
    const material = item.material || item.code || item.id || 'X' + (i + 1)
    const price = prices.find(p => p.code === material)
    const area = price.mode === 'area'
    const id = String(item.id || 'X' + String(i + 1).padStart(2, '0'))
    const category = Object.hasOwn(categoryNames, item.category) ? item.category : codeCategory(material)
    if (pts.some(p => p.id.toUpperCase() === id.toUpperCase())) throw Error('点位编号重复 ' + id)
    pts.push({ id, name: item.name || price.name, material, type: 'extra', category,
      unit: price.unit || item.unit || '项', qty: item.qty ?? 1, depth: null,
      length: area ? item.length ?? item.area : null, width: area ? item.width ?? (item.area != null ? 1 : null) : null })
  }
  return pts
}

export function bill(s) {
  const prices = effectivePrices(s)
  const rows = billPoints(s, prices).map(p => {
    const m = prices.find(k => k.code === p.material)
    if (!m || m.unitCents == null) throw Error(p.name + ' 缺少单价')
    const area = m.mode === 'area'
    return {
      id: p.id, name: p.name, material: p.material, mode: m.mode, type: p.type,
      length: area ? p.length : null, width: area ? p.width : null, depth: p.depth, qty: p.qty,
      x: p.x, y: p.y, unit: area ? '㎡' : p.unit, itemUnit: p.unit,
      unitCents: m.unitCents, materialName: m.name, category: p.category || codeCategory(m.code), categoryName: categoryNames[p.category || codeCategory(m.code)],
      kw: kinds[p.type]?.[7] || 0, seats: (kinds[p.type]?.[8] || 0) * p.qty, printable: Boolean(kinds[p.type]?.[9])
    }
  })
  const points = rows.map(({ id, name, material, mode, length, width, qty }) => ({ id, name, material, mode, length, width, qty }))
  const base = { points, prices, quote: { taxRate: s.taxRate, rows } }
  const result = snapshot(base, base.quote)
  const report = audit(base, result)
  if (!report.ok) throw Error(report.issues[0].message)
  const breakdown = { M: 0, F: 0, L: 0, S: 0, D: 0 }
  result.rows.forEach(r => { breakdown[r.category] = (breakdown[r.category] || 0) + r.subtotalCents })
  return {
    title: s.title, venue: s.venue, version: 'V' + (s.version || 1), concept: describe(s), brief: s.brief || '', notes: '',
    steps: schedule(s), prices, breakdown, ...result
  }
}

// 核价用计费面，施工清单用实物长、高、深。地台、地毯与按件计价的构件尤其不能混用两种口径。
export function materialList(s,quote=bill(s)){
  const points=new Map(s.pt.map(p=>[p.id,p]))
  return quote.rows.map(row=>{
    const point=points.get(row.id)
    if(!point)return {...row,unit:row.itemUnit||row.unit}
    return {...row,length:point.length,width:point.width,depth:point.depth,unit:point.unit||row.itemUnit||row.unit}
  })
}

export function categoriesOf(b) {
  const total = Object.values(b.breakdown).reduce((a, c) => a + c, 0) || 1
  return Object.entries(b.breakdown).filter(([, v]) => v > 0).map(([code, amountCents]) => ({
    code, name: categoryNames[code], amountCents, percent: Math.round(amountCents / total * 100)
  }))
}

export function schedule(s) {
  const tasks=[['back','主视觉'],['truss','桁架'],['stage','舞台'],['power','配电']].filter(([type])=>has(s,type)).map(([,name])=>name)
  const prep=[['seating','核对座席'],['table','摆设展桌'],['panel','校正展板'],['speaker','试音']].filter(([type])=>has(s,type)).map(([,name])=>name)
  if(['washlight','parlight','tracklight'].some(k=>has(s,k)))prep.push('试灯')
  const arrival={市集:'开市迎客',快闪:'引导排队与体验',展览:'开展迎宾',展会:'引导观展与洽谈',沙龙:'签到与交流入座',发布会:'嘉宾签到入座',年会:'分区签到入席',论坛:'嘉宾与观众分流入场',婚礼:'迎宾与仪式入场',庆典:'迎宾与仪式准备',路演:'项目签到与演示准备',会议:'按席签核对入场',开幕式:'核对仪式队列与入场顺序'}
  return [
    {time:'09:00',action:['进场放线',...tasks.map(name=>'布置'+name)].join('，'),role:'搭建组'},
    {time:'11:30',action:[...prep,'复核通道与出口'].join('，'),role:'现场执行'},
    {time:'14:00',action:arrival[s.kind]||'引导入场',role:'现场执行'},
    {time:'16:30',action:'撤场清点，场地复原',role:'项目经理'}
  ]
}

export function highlights(s) {
  const seen = new Map()
  for (const p of s.pt) {
    if (['power', 'carpet', 'truss', 'barrier', 'avdesk'].includes(p.type)) continue
    const k = typeName(p.type)
    seen.set(k, (seen.get(k) || 0) + (GROUPED.has(p.type) ? p.qty : 1))
  }
  return [...seen.entries()].slice(0, 10).map(([k, n]) => (n > 1 ? `${k} ×${n}` : k))
}

export function describe(s) {
  const prod = inspectProduction(s)
  const hl = highlights(s).slice(0, 5).join('、')
  return `${s.venue} ${s.w}×${s.d} 米，${s.people} 人${s.kind}。${hl}；主通道约 ${prod.aisle} 米，${themes[s.theme][0]}配色，${lightings[s.lighting]}。`
}

// ② 报价核对：从当前方案生成一份可编辑的报价单（带面积列与大写金额）
export function quoteDraft(s) {
  const b = bill(s)
  return {
    taxRate: s.taxRate,
    rows: b.rows.map(r => ({
      id: r.id, name: r.name, material: r.material, mode: r.mode,
      length: r.length, width: r.width, area: r.mode === 'area' ? Number(areaText(r)) : null,
      qty: r.qty, unitCents: r.unitCents, subtotalCents: r.subtotalCents
    })),
    subtotalCents: b.subtotalCents, taxCents: b.taxCents, totalCents: b.totalCents, uppercase: b.uppercase
  }
}
export function auditBase(s) {
  const b = bill(s)
  const rows = b.rows.map(({ id, name, material, mode, length, width, qty, unitCents, subtotalCents }) => ({ id, name, material, mode, length, width, qty, unitCents, subtotalCents }))
  return {
    points: rows.map(({ id, name, material, mode, length, width, qty }) => ({ id, name, material, mode, length, width, qty })),
    prices: b.prices.map(({ code, name, mode, unitCents }) => ({ code, name, mode, unitCents })),
    quote: { taxRate: s.taxRate, rows, subtotalCents: b.subtotalCents, taxCents: b.taxCents, totalCents: b.totalCents, uppercase: b.uppercase }
  }
}

// ③ 施工打卡：现场需要逐个确认的点位
export function checkPoints(s) {
  return s.pt.map(p => ({ id: p.id, type: p.type, name: p.name, qty: p.qty, unit: p.unit, size: `${p.length}×${p.depth} 米` }))
}

// ④ 印刷出图：标准 10 项印刷尺寸表，与方案里的印刷物料自动对齐
export const STANDARD_PRINT = [
  { id: 'HN-01', name: '主背景板', w: 6000, h: 3000, bleed: 50, safe: 100, material: '哑光喷绘布', process: '520灯布哑光喷绘', min: 72, from: 'back' },
  { id: 'HN-02', name: '签到墙', w: 4000, h: 2400, bleed: 40, safe: 80, material: '黑底喷绘布', process: '高精喷绘', min: 72, from: 'arch' },
  { id: 'HN-03', name: '门头桁架', w: 5000, h: 1200, bleed: 30, safe: 60, material: '防水喷绘布', process: '户外喷绘包边', min: 72, from: 'truss' },
  { id: 'HN-04', name: '易拉宝', w: 800, h: 2000, bleed: 20, safe: 40, material: 'PP合成纸', process: '高清写真覆哑膜', min: 150, from: 'panel' },
  { id: 'HN-05', name: '导视立牌', w: 600, h: 1600, bleed: 20, safe: 35, material: 'PVC雪弗板', process: 'UV平板直喷', min: 150, from: 'sign' },
  { id: 'HN-06', name: '摊位眉板', w: 2000, h: 400, bleed: 20, safe: 30, material: 'KT板', process: '写真裱板', min: 150, from: 'desk' },
  { id: 'HN-07', name: '手举牌', w: 400, h: 300, bleed: 3, safe: 10, material: 'PVC雪弗板', process: 'UV直喷裁切', min: 300, from: null },
  { id: 'HN-08', name: '嘉宾证', w: 90, h: 130, bleed: 3, safe: 6, material: '铜版纸', process: '300g铜版纸覆哑膜', min: 300, from: null },
  { id: 'HN-09', name: '桌面台卡', w: 150, h: 210, bleed: 3, safe: 8, material: '白卡纸', process: '350g白卡纸覆哑膜', min: 300, from: null },
  { id: 'HN-10', name: '邀请函折页', w: 210, h: 140, bleed: 3, safe: 6, material: '特种纸', process: '250g特种纸压痕对折', min: 300, from: null }
]
export function printItems(s) {
  const rows=STANDARD_PRINT.map(r=>({...r,linked:null,qty:1}))
  const groups=new Map()
  for(const p of s.pt){
    const rule=kinds[p.type]?.[9]
    // 只有明确带印刷面的构件才能联动。灯光桁架不是门头画面。
    if(!rule)continue
    const w=round(p.length*1000),h=round(p.width*1000)
    const key=[p.type,w,h,p.material].join('|')
    const same=groups.get(key)
    if(same){same.qty+=p.qty;continue}
    let row=rows.find(r=>r.from===p.type&&!r.linked)
    if(!row){
      const ref=STANDARD_PRINT.find(r=>r.from===p.type)
      row={...ref,id:'HN-'+(rows.length+1),from:p.type,name:ref?.name||'迎宾道旗'}
      rows.push(row)
    }
    const name=({desk:'签到台正面',panel:'展板画面',arch:'拍照打卡墙',flag:'迎宾道旗'})[p.type]||row.name
    Object.assign(row,rule,{name,w,h,qty:p.qty,linked:p.id})
    groups.set(key,row)
  }
  return rows
}
