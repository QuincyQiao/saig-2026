import { seed, manual, inspect, keys, object, fail, deny, inWindow, one, num, round } from './core.mjs'
export const examples = [
  '下午 3 点后穿红外套、背黑色双肩包的人',
  '14:00-16:00 平和打包厂东门 蓝外套打黑伞',
  '清晨 黎黄陂路北口 穿黄色T恤蓝裤子的单人',
  '中午 拖红色拉杆箱 穿红色短袖',
  '傍晚 咸安坊路口 白色长裙撑白色雨伞',
  '晚上 巴公房子广场 蓝外套骑白色电动车',
  '早上 2号摄像头 两人同行 其中一人穿白外套背红包',
  '上午 蓝色长裙 黄上衣',
  '16:00至17:00 绿色外套 黑裤子 蓝色行李箱',
  '凌晨 CAM-04 白外套 白色双肩包',
]
const periods = {
  凌晨: ['00:00', '05:59'],
  清晨: ['05:00', '08:59'],
  早上: ['05:00', '10:59'],
  早晨: ['05:00', '09:59'],
  上午: ['06:00', '11:59'],
  中午: ['11:00', '13:59'],
  下午: ['12:00', '17:59'],
  傍晚: ['17:00', '19:59'],
  晚上: ['18:00', '23:59'],
  夜间: ['18:00', '05:59'],
  深夜: ['22:00', '03:59'],
}
const digits = '零一二三四五六七八九'
const number = (s) =>
  /^\d+$/.test(s)
    ? +s
    : s.includes('十')
      ? (digits.indexOf(s.split('十')[0]) || 1) * 10 + digits.indexOf(s.split('十')[1])
      : digits.indexOf(s)
const pad = (n) => String(n).padStart(2, '0')
export function validTime(s) {
  return typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
}

export function parse(q = '') {
  if (typeof q !== 'string' || q.length > 180) deny()
  inspect({ q })
  let s = q
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '')
    .replaceAll('两', '二')
    .replace(/一件|一条|一顶|一把|一个人身穿|一个(?!人)|一只|一辆/g, '')
    .replaceAll('背负', '背')
    .replaceAll('身着', '穿')
    .replaceAll('携有', '带')
  if (/实名|名字|名叫|身份证|姓名|身份|人脸|识别|比对|查人|叫做|手机号|证件|住址|车牌|追踪|[0-9]{5,}/.test(s))
    deny()
  const f = { from: '', to: '', camera: '', items: [], count: 0 }
  for (const pt of seed.points) {
    const short = pt.name.replace(/广场|北口|东门|路口|里口$/, '').replace(/^(同兴|泰兴)$/, '$1里')
    for (const alias of [pt.name, short, pt.id.toLowerCase()]) {
      if (s.includes(alias)) {
        f.camera = pt.cameras[0]
        f.pointId = pt.id
        s = s.replace(alias, '')
        break
      }
    }
  }
  s = s.replace(
    /(?:cam-?0?|摄像头0?|点位0?)([1-9一二三四五六七八九])号?|(?:(?<!\d)0)?([1-9一二三四五六七八九])号(?:摄像头|机位|点位|镜头|相机|摄像机)|东门广场|地铁口|沿江步道|社区南门/gi,
    (m, a, b) => {
      f.camera =
        'CAM-0' + (a || b ? number(a || b) : ['东门广场', '地铁口', '沿江步道', '社区南门'].indexOf(m) + 1)
      return ''
    },
  )
  const part = Object.keys(periods).join('|'),
    clock =
      '([0-9]{1,2}|[零一二三四五六七八九十]{1,3})(?:点钟?|时|:)(半|[0-9]{1,2}分?|[零一二三四五六七八九十]{1,3}分)?'
  function time(period, a, b) {
    let h = number(a),
      m = b === '半' ? 30 : b ? number(b.replace('分', '')) : 0
    if (h < 12 && ['下午', '傍晚', '晚上', '夜间', '深夜'].includes(period)) h += 12
    if (h === 12 && period === '凌晨') h = 0
    const str = pad(h) + ':' + pad(m)
    if (!validTime(str)) fail('请输入有效时间')
    return str
  }
  s = s.replace(
    new RegExp(
      '(' + part + ')?' + clock + '(?:(?:-|~|—|至|到)(' + part + ')?' + clock + '|((?:以|之)?[前后]))?',
      'g',
    ),
    (_, p, h, m, p2, h2, m2, rel) => {
      const t = time(p, h, m)
      if (h2) {
        f.from = t
        f.to = time(p2 || p, h2, m2)
      } else if (rel?.endsWith('前')) f.to = t
      else if (rel) f.from = t
      else {
        f.from = t
        f.to = m ? t : t.slice(0, 3) + '59'
      }
      return ''
    },
  )
  s = s.replace(new RegExp(part, 'g'), (m) => {
    ;[f.from, f.to] = periods[m]
    return ''
  })
  s = s
    .replace(/暖色系|冷色系|深色系?|浅色系?/g, (v) => {
      f.palette = v[0]
      return ''
    })
    .replaceAll('藏青', '蓝')
    .replaceAll('防风衣', '外套')
    .replaceAll('双人', '二人')
    .replaceAll('上半身', '上身')
    .replaceAll('下半身', '下身')
  f.description = s.replace(/^[,。 、]+|[,。 、]+$/g, '')
  s = s.replace(
    /其中一人|单人|独自|独行|单独|([1-9一二三四五六七八九])[个位]?人(?:一起|结伴|同行|并行|同框)?/g,
    (m, n) => {
      if (m !== '其中一人') f.count = n ? number(n) : 1
      return ''
    },
  )
  s = s.replace(
    /(?:深|浅|藏|纯|大|天|亮|墨)?([红蓝黄白黑绿灰橙紫])色?(?:的)?(?:[款式])?(双肩背包|双肩包|背包|书包|包|拉杆箱|行李箱|旅行箱|电动车|电瓶车|电动自行车|雨伞|伞|长裙|裙子|连衣裙|牛仔裤|长裤|短裤|裤子|裤|外套|外衣|夹克|上衣|衣服|衣|短袖t恤|短袖|t恤衫?|卫衣|上装|下装)?|双肩背包|双肩包|背包|书包|拉杆箱|行李箱|旅行箱|电动车|电瓶车|电动自行车|雨伞|伞|长裙|裙子|连衣裙|外套|外衣|夹克|卫衣|短袖|t恤|上衣|牛仔裤|长裤|短裤|裤子/g,
    (m, color, type) => {
      type = type || (!color ? m : '上衣')
      const kind = type.endsWith('包')
        ? '双肩包'
        : type.endsWith('箱')
          ? '拉杆箱'
          : type.endsWith('车')
            ? '电动车'
            : type.endsWith('伞')
              ? '雨伞'
              : ''
      if (kind) f.items.push({ kind, color })
      else if (/裙|裤|下装/.test(type)) {
        f.lower = color
        f.bottom = type.includes('裙') ? '长裙' : type === '下装' ? null : '裤子'
      } else {
        f.upper = color
        f.garment = /外套|外衣|夹克/.test(type)
          ? '外套'
          : /短袖|t恤/.test(type)
            ? 'T恤'
            : type === '卫衣'
              ? '卫衣'
              : null
      }
      return ''
    },
  )
  s = s.replace(
    /摄像头|点位|色系|背着|拿着|穿着|推着|带着|提着|拉着|骑着|拖着|打着|携带|经过|请帮忙|请帮我|帮我|我要|我想|那个人|这个人|那位|这位|一下|找到|找出|寻找|查找|查询|检索|出现|抓拍图?|照片|图片|身穿|身上|上身|下身|行人|路人|人员|同行|结伴|一起|附近|今天|之间|时段|穿了|带有|从|[在有穿背带拿拖提拉推骑打撑的人和与、,。.?！!，找查看]/g,
    '',
  )
  if (s) deny()
  return f
}
export const reviews = [
  'pending',
  'confirmed',
  'rejected',
  'false_positive',
  'relevant',
  'irrelevant',
  'reviewed',
]
const facets = { upper: 0.32, garment: 0.14, lower: 0.22, bottom: 0.1, items: 0.22 }
const palette = { 暖: '红黄橙', 冷: '蓝绿紫', 深: '黑灰蓝紫', 浅: '白黄' }
const attr = ['upper', 'garment', 'lower', 'bottom']
const itemMatch = (a, b) => a.kind === b.kind && (!a.color || a.color === b.color)
function describe(p) {
  return [p.upper + p.garment, p.lower + p.bottom, ...p.items.map((a) => a.color + a.kind)]
}
function bounds(from, to) {
  for (const s of [from, to])
    if (s && !validTime(s)) {
      if (
        typeof s !== 'string' ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(s) ||
        !Number.isFinite(Date.parse(s))
      )
        fail('时间范围无效')
    }
  const stamp = (s) => Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(s) ? s : s + '+08:00')
  return (row) => {
    if (from && !validTime(from) && Date.parse(row.timestamp) < stamp(from)) return false
    if (to && !validTime(to) && Date.parse(row.timestamp) > stamp(to)) return false
    return inWindow(row.time, validTime(from) ? from : '', validTime(to) ? to : '')
  }
}
export function searchCaptures(params = {}, captureIndex = seed.captures) {
  inspect(params)
  if (Object.keys(object(params)).some((k) => !['q', 'camera', 'from', 'to', 'review', 'format'].includes(k)))
    deny()
  const { q = '', camera, from, to, review } = params
  const f = parse(q)
  if (camera) {
    f.camera = one(
      camera,
      seed.points.flatMap((p) => p.cameras),
    )
    f.pointId = seed.points.find((pt) => pt.cameras.includes(camera)).id
  }
  if (from !== undefined) f.from = from
  if (to !== undefined) f.to = to
  if (review && review !== 'all') f.review = one(review, reviews)
  const within = bounds(f.from, f.to)
  const rankedResults = []
  for (const row of captureIndex) {
    if (
      !within(row) ||
      (f.camera && row.camera !== f.camera) ||
      (f.count && row.peopleCount !== f.count) ||
      (f.review && row.review !== f.review)
    )
      continue
    const index = row.people.findIndex(
      (p) =>
        attr.every((k) => !f[k] || p[k] === f[k]) &&
        (!f.palette || palette[f.palette].includes(p.upper)) &&
        f.items.every((i) => p.items.some((a) => itemMatch(i, a))),
    )
    if (index < 0) continue
    const p = row.people[index]
    const chips = [row.time, row.pointName, row.peopleCount + '人', ...describe(p)]
    const specificity =
      attr.filter((k) => f[k]).length +
      f.items.length +
      Number(!!f.camera) +
      Number(!!f.count) +
      Number(!!(f.from || f.to))
    const score = round(
      Math.min(
        1,
        0.68 + 0.04 * specificity + 0.03 * (f.items.length === p.items.length) + 0.02 / row.peopleCount,
      ),
    )
    rankedResults.push({ ...row, matchedIndex: index, score, chips, ...manual })
  }
  rankedResults.sort((a, b) => b.score - a.score || a.timestamp.localeCompare(b.timestamp))
  const records = rankedResults.map(
    ({ id, timestamp, camera, pointName, score, chips, review, shotUrl }) => ({
      id,
      timestamp,
      camera,
      pointName,
      score,
      chips,
      review,
      shotUrl,
    }),
  )
  return {
    ok: true,
    ...manual,
    parsedFilters: f,
    rankedResults,
    total: records.length,
    examples,
    exportData: { ...manual, parsedFilters: f, records },
  }
}
import { reading } from '../public/labels.mjs'
export function exportClues(data) {
  return [
    '# 江岸平安街区 · 合成抓拍线索',
    '',
    '仅供人工复核 · 外观近似不能确认同一目标',
    '',
    '|时间|点位|外观与人数|匹配分|状态|合成图|',
    '|---|---|---|---:|---|---|',
    ...data.records.map(
      (r) =>
        '|' +
        [
          r.timestamp,
          r.pointName,
          r.chips.slice(2).join(' · '),
          r.score,
          reading(r.review),
          '[' + reading(r.id) + '](' + r.shotUrl + ')',
        ].join('|') +
        '|',
    ),
  ].join('\n')
}
function similarity(p, a) {
  let weight = 0,
    score = 0
  const components = {}
  for (const [key, w] of Object.entries(facets)) {
    if (a[key] == null) continue
    weight += w
    let v = p[key] === a[key] ? 1 : 0
    if (key === 'items') {
      const remaining = p.items.slice()
      let n = 0
      for (const item of a.items) {
        const i = remaining.findIndex((j) => itemMatch(item, j))
        if (i >= 0) {
          remaining.splice(i, 1)
          n++
        }
      }
      v = n / Math.max(a.items.length, p.items.length) || Number(!a.items.length && !p.items.length)
    }
    components[key] = round(v * w)
    score += v * w
  }
  if (!weight) fail('需提供外观条件')
  return { score: round(score / weight), components }
}
export function traceByAppearance(params = {}, captureIndex = seed.captures) {
  inspect(params)
  const {
    targetId,
    appearance,
    timeFrom,
    timeTo,
    minScore = 0.78,
  } = keys(params, ['targetId', 'appearance', 'timeFrom', 'timeTo', 'minScore'])
  num(minScore, 0, 1)
  const within = bounds(timeFrom, timeTo)
  const ref = captureIndex.find((c) => c.id === targetId || c.targetTrackId === targetId)
  const a = appearance ?? ref
  if (!a) fail('请选择合成抓拍或外观条件')
  if (appearance) {
    keys(a, [...attr, 'items', 'silhouetteHash'])
    for (const k of attr)
      if (a[k] != null)
        one(
          a[k],
          captureIndex.flatMap((c) => c.people.map((p) => p[k])),
        )
    if (a.items != null) {
      if (!Array.isArray(a.items) || a.items.length > 6) fail('随身物品无效')
      for (const i of a.items) {
        keys(i, ['color', 'kind'])
        one(i.kind, ['双肩包', '拉杆箱', '雨伞', '电动车'])
        if (i.color) one(i.color, [...'红蓝黄白黑绿灰橙紫'])
      }
    }
    similarity(seed.captures[0], a)
  }
  const candidates = []
  for (const row of captureIndex.filter(within)) {
    const best = row.people
      .map((p, matchedIndex) => ({ ...similarity(p, a), matchedIndex }))
      .sort((x, y) => y.score - x.score)[0]
    if (best.score >= minScore)
      candidates.push({ ...row, ...best, chips: describe(row.people[best.matchedIndex]), ...manual })
  }
  candidates.sort((x, y) => y.score - x.score || x.timestamp.localeCompare(y.timestamp))
  let distance = 0,
    elapsed = 0
  const trajectory = candidates
    .slice()
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .map((r, i, all) => {
      const prev = all[i - 1]
      const elapsedSec = i ? (Date.parse(r.timestamp) - Date.parse(prev.timestamp)) / 1000 : 0
      const distanceM = i ? Math.hypot(r.x - prev.x, r.y - prev.y) * 1.2 : 0
      distance += distanceM
      elapsed += elapsedSec
      const speedMps = elapsedSec ? round(distanceM / elapsedSec) : 0
      const continuous = !i || (elapsedSec > 0 && elapsedSec <= 900 && speedMps <= 6)
      return {
        id: r.id,
        timestamp: r.timestamp,
        camera: r.camera,
        pointId: r.pointId,
        pointName: r.pointName,
        x: r.x,
        y: r.y,
        score: r.score,
        elapsedSec,
        distanceM: round(distanceM),
        speedMps,
        continuous,
        confidence: round(r.score * (continuous ? 1 : 0.35)),
        shotUrl: r.shotUrl,
      }
    })
  const cameraCount = new Set(trajectory.map((t) => t.camera)).size
  const continuous = cameraCount > 1 && trajectory.every((t) => t.continuous)
  return {
    ok: true,
    ...manual,
    candidates,
    trajectory,
    cameraCount,
    elapsedSec: elapsed,
    distanceM: round(distance),
    avgSpeedMps: elapsed ? round(distance / elapsed) : 0,
    continuous,
    confidence: round(trajectory.reduce((n, t) => n + t.confidence, 0) / (trajectory.length || 1)),
    assessment: !trajectory.length
      ? '没有满足条件的合成片段'
      : continuous
        ? '外观相近，时间与位移可衔接，仍需逐帧人工核对'
        : '跨镜证据不足或位移不连续，请人工排除相似外观干扰',
  }
}
