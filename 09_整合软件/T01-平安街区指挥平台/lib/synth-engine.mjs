import {
  seed,
  manual,
  keys,
  one,
  num,
  bool,
  fail,
  category,
  point,
  time,
  inWindow,
  inspect,
  validateConfig,
  clamp,
  round,
} from './core.mjs'
import { traceByAppearance, searchCaptures, examples } from './trace-search.mjs'
import { renderShotSvg } from './shot-svg.mjs'

const options = {
  vehicleType: [
    'car',
    'motor',
    'motorcycle',
    'bike',
    'bicycle',
    'ebike',
    'e_bike',
    'scooter',
    'non_motor',
    'pedestrian',
  ],
  postureType: ['fall', 'squat', 'sit', 'tie_shoe'],
  motionType: ['conflict', 'hug', 'dance', 'playful'],
  mode: ['surge', 'loiter', 'whitelist_queue', 'whitelist_show'],
  itemType: ['prop_blade', 'umbrella', 'selfie_stick', 'baguette', 'fan'],
  caseType: ['full_mask_stay', 'oversize_parcel', 'hanfu', 'cosplay', 'cap_mask'],
}
export function listScenarios() {
  return seed.categories.map((c) => {
    const key = Object.keys(c.params).find((k) => options[k])
    return {
      ...structuredClone(c),
      module: c.code,
      ...manual,
      presets: key ? options[key] : ['default', 'quiet', 'peak'],
      presetKey: key || null,
      ...(c.code === '#09' ? { examples } : {}),
      ...(c.code === '#07' ? { targets: [...new Set(seed.captures.map((r) => r.targetTrackId))] } : {}),
    }
  })
}
const sequence = (n, build) => Array.from({ length: n }, (_, index) => ({ index, ...build(index) }))
const unit = (v) => {
  num(v, 0, 100)
  return v > 1 ? v / 100 : v
}
function rng(n) {
  let x = n || 1
  return () => {
    x ^= x << 13
    x ^= x >>> 17
    x ^= x << 5
    return (x >>> 0) / 4294967296
  }
}
function crowd(p, c, r) {
  const t = validateConfig('01', { thresholds: p.thresholds ?? c.thresholds }, c).thresholds
  const count = num(p.peopleCount, 0, 10000, true)
  const level = (n) =>
    Object.keys(t)
      .reverse()
      .find((k) => n >= t[k]) || 'normal'
  const entryCount = Math.floor(count * (0.08 + r() * 0.16)),
    exitCount = Math.floor(count * (0.05 + r() * 0.1))
  const heatGrid = Array.from({ length: 6 }, () => Array(10).fill(0))
  for (let i = 0; i < count; i++) heatGrid[Math.floor((r() + r()) * 3)][Math.floor((r() + r()) * 5)]++
  const timelineFrames = sequence(11, (i) => {
    const n = Math.max(
      0,
      Math.round(
        count + ((entryCount - exitCount) * i) / (1 + 0.15 * i) + Math.sin(i * 0.63) * count * 0.025,
      ),
    )
    return { offsetSec: i * 60, peopleCount: n, level: level(n) }
  })
  const triggered = count >= t.blue
  return {
    triggered,
    score: 0.95,
    label:
      count + ' 人 · ' + { normal: '常态', blue: '蓝', yellow: '黄', orange: '橙', red: '红' }[level(count)],
    box: [0.19, 0.35, 0.61, 0.45],
    kind: 'crowd',
    timelineFrames,
    metrics: {
      peopleCount: count,
      thresholds: t,
      level: level(count),
      entryCount,
      exitCount,
      density: round(count / 55),
      heatGrid,
      forecast: timelineFrames.map((f) => f.peopleCount),
    },
  }
}
// Select a synthetic ground contact inside (or outside) the drawn polygon.
function vehiclePosition(polygon, inside) {
  const test = (x, y) => {
    let hit = false
    polygon.forEach(([a, b], i) => {
      const [c, d] = polygon[(i + 1) % polygon.length]
      if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit
    })
    return hit
  }
  const center = inside ? [0.5, 0.57] : [0.5, 0.84]
  if (test(...center) === inside) return center
  let best,
    distance = Infinity
  for (let i = 1; i < 100; i++)
    for (let j = 1; j < 100; j++) {
      const x = i / 100,
        y = j / 100
      if (test(x, y) !== inside) continue
      const d = (x - center[0]) ** 2 + (y - center[1]) ** 2
      if (d < distance) {
        best = [x, y]
        distance = d
      }
    }
  return best ?? fail('禁行区无法容纳指定演练位置')
}
function vehicle(p, c) {
  const type = one(p.vehicleType, options.vehicleType)
  const speed = num(p.speedKmh, 0, 160)
  const zone = bool(p.inRestrictedZone)
  const pedestrian = type === 'pedestrian',
    motor = ['car', 'motorcycle', 'motor'].includes(type)
  const fast = !motor && !pedestrian && speed > c.speedLimit
  const triggered = !pedestrian && (zone || fast)
  const v = round(speed / 3.6)
  const [cx, cy] = vehiclePosition(c.polygon, zone)
  const timelineFrames = sequence(9, (i) => ({
    offsetSec: (i - 4) * 0.25,
    x: round(clamp(cx + ((i - 4) * v) / 90)),
    y: round(clamp(cy - ((i - 4) * v) / 300)),
  }))
  return {
    triggered,
    score: pedestrian ? 0.18 : 0.92,
    label: (pedestrian ? '行人' : motor ? '机动车' : '非机动车') + ' · ' + speed + ' km/h',
    box: [
      round(Math.max(0, Math.min(0.74, cx - 0.13))),
      round(Math.max(0, Math.min(0.775, cy - 0.175))),
      0.26,
      0.225,
    ],
    kind: 'vehicle',
    timelineFrames,
    metrics: {
      keyFrame: 4,
      vehicleType: type,
      speedKmh: speed,
      inRestrictedZone: zone,
      speedLimit: c.speedLimit,
      highSpeed: fast,
      polygon: c.polygon,
      velocity: { x: round(v * 0.958), y: round(-v * 0.287), unit: 'm/s' },
      counts: { motor: +motor, nonMotor: +(!motor && !pedestrian), pedestrian: +pedestrian },
    },
  }
}
function posture(p, c, r) {
  const type = one(p.postureType, options.postureType),
    duration = num(p.durationSec, 0, 600, true)
  const ratio = { fall: 2.65, squat: 1.12, sit: 0.87, tie_shoe: 1.36 }[type]
  const timelineFrames = sequence(duration + 1, (i) => ({
    offsetSec: i - duration,
    aspectRatio: round(i ? ratio + r() * 0.08 : 0.45),
    lowSeconds: ratio >= 1.8 ? i : 0,
  }))
  const low = timelineFrames.at(-1).lowSeconds
  const triggered = low > 10
  return {
    triggered,
    score: round(clamp(0.12 + low / 18) * 0.96),
    label: low ? '持续低姿 ' + low + ' s' : '日常姿态排除',
    box: [0.31, 0.49, 0.41, 0.22],
    kind: 'posture',
    timelineFrames,
    metrics: {
      postureType: type,
      durationSec: duration,
      lowSeconds: low,
      thresholdSec: 10,
      aspectRatio: timelineFrames.at(-1).aspectRatio,
      excluded: type !== 'fall',
    },
  }
}
function motion(p) {
  const type = one(p.motionType, options.motionType),
    intensity = unit(p.intensity),
    n = num(p.participants, 1, 12, true)
  const opposition = { conflict: 0.96, hug: 0.13, dance: 0.18, playful: 0.38 }[type]
  const timelineFrames = sequence(11, (i) => ({
    offsetSec: i - 5,
    motionEnergy: round(intensity * Math.exp(-((i - 5) ** 2) / 12)),
    opposition,
    participants: n,
  }))
  const score = round(clamp(opposition * 0.53 + intensity * 0.4 + Math.min(n, 5) * 0.02))
  const triggered = n >= 2 && score >= 0.78 && intensity >= 0.55
  return {
    triggered,
    score,
    label: n + ' 人 · ' + (triggered ? '对向剧烈动作' : '动作未达提示条件'),
    kind: 'motion',
    box: [0.24, 0.3, 0.52, 0.49],
    timelineFrames,
    metrics: {
      motionType: type,
      participants: n,
      intensity,
      opposition,
      excluded: type !== 'conflict',
      keyFrame: 5,
    },
  }
}
function gathering(p, c, r) {
  const mode = one(p.mode, options.mode),
    peak = num(p.crowdPeak, 0, 2000, true),
    enabled = bool(p.whitelistEnabled ?? c.whitelistEnabled)
  const captureTime = time(p.captureTime ?? '15:30'),
    zone = mode.split('_')[1] || 'street'
  const whitelistHit = enabled && c.zones.includes(zone) && inWindow(captureTime, c.start, c.end)
  const steady = mode === 'loiter'
  const timelineFrames = sequence(13, (i) => ({
    offsetSec: (i - 12) * 30,
    peopleCount: Math.round(peak * (steady ? 0.94 + 0.005 * i : 0.16 + 0.84 * (i / 12) ** 1.65)),
    cohesion: round((steady ? 0.83 : 0.23 + 0.052 * i) + r() * 0.06),
  }))
  const increase = peak - timelineFrames[6].peopleCount
  const dwellSec = timelineFrames.filter((f) => f.cohesion > 0.8 && f.peopleCount >= 12).length * 30 - 30
  const triggered = !whitelistHit && (increase >= 15 || dwellSec >= 300)
  return {
    triggered,
    score: whitelistHit ? 0.08 : round(clamp(0.36 + increase / 50 + Math.max(0, dwellSec) / 650)),
    label: whitelistHit ? '白名单区域 · 排除' : peak + ' 人 · ' + (steady ? '滞留' : '聚拢'),
    box: [0.22, 0.32, 0.58, 0.5],
    kind: 'gathering',
    timelineFrames,
    metrics: {
      mode,
      crowdPeak: peak,
      captureTime,
      whitelistEnabled: enabled,
      whitelistHit,
      zone,
      increase,
      dwellSec: Math.max(0, dwellSec),
      cohesion: timelineFrames.at(-1).cohesion,
    },
  }
}
function longItem(p, c, r) {
  const itemType = one(p.itemType, options.itemType),
    reflectivity = unit(p.reflectivity)
  const [aspectRatio, edge, tip] = {
    prop_blade: [8.9, 0.92, 0.94],
    umbrella: [10, 0.31, 0.12],
    selfie_stick: [24, 0.74, 0.1],
    baguette: [5, 0.17, 0.26],
    fan: [3.7, 0.36, 0.12],
  }[itemType]
  const score = round(
    reflectivity * 0.35 + edge * 0.23 + tip * 0.27 + Number(aspectRatio > 6 && aspectRatio < 15) * 0.15,
  )
  const triggered = score >= 0.76 && reflectivity >= 0.48
  const crop = { x: 0.41, y: 0.46, w: 0.23, h: 0.2 }
  return {
    triggered,
    score,
    label: triggered ? '疑似反光长条物' : '常见物品或证据不足',
    box: Object.values(crop),
    kind: 'object',
    timelineFrames: sequence(6, (i) => ({
      offsetSec: (i - 5) / 5,
      glint: round(reflectivity * (0.8 + 0.2 * r())),
    })),
    metrics: { itemType, reflectivity, aspectRatio, edge, tip, crop, excluded: itemType !== 'prop_blade' },
  }
}
function trace(p, c, r, index) {
  const n = num(p.camerasCount, 4, 9, true)
  const ref = index.find((x) => x.targetTrackId === p.targetKey || x.id === p.targetKey)
  if (!ref) fail('未知合成目标')
  const ranked = traceByAppearance({ targetId: ref.id, minScore: 0 }, index).candidates
  const selected = [...new Set([ref.camera, ...ranked.map((x) => x.camera)])].slice(0, n)
  const result = traceByAppearance(
    { targetId: p.targetKey, minScore: 0.76 },
    index.filter((x) => selected.includes(x.camera)),
  )
  return {
    triggered: result.cameraCount >= 2,
    score: result.confidence,
    label: result.cameraCount + ' 镜 · 外观相似',
    box: [0.34, 0.28, 0.32, 0.56],
    kind: 'appearance',
    timelineFrames: result.trajectory.map((t, index) => ({ ...t, index })),
    metrics: { ...result, targetKey: p.targetKey, camerasCount: n, maskTopRatio: 0.22 },
  }
}
function cautious(p, c) {
  const type = one(p.caseType, options.caseType),
    duration = num(p.durationSec, 0, 3600, true),
    t = time(p.captureTime)
  const gate = !c.enabled ? 'off' : !inWindow(t, c.start, c.end) ? 'outside' : 'on'
  const parcel = type === 'oversize_parcel',
    stay = type === 'full_mask_stay' && duration >= c.minStaySec
  const triggered = gate === 'on' && (parcel || stay)
  const label =
    gate === 'off'
      ? '提示关闭'
      : gate === 'outside'
        ? '时段外'
        : !triggered
          ? '无提示'
          : parcel
            ? '超大包裹轮廓'
            : '全脸遮挡持续停留'
  return {
    triggered,
    score: triggered ? 0.85 : 0,
    label,
    gate,
    kind: parcel ? 'parcel' : 'stay',
    box: parcel ? [0.47, 0.44, 0.29, 0.35] : [0.35, 0.29, 0.25, 0.5],
    timelineFrames: sequence(6, (i) => ({
      offsetSec: Math.round(duration * (i / 5 - 1)),
      durationSec: Math.round((duration * i) / 5),
    })),
    metrics: {
      gate,
      captureTime: t,
      durationSec: duration,
      minStaySec: c.minStaySec,
      caseType: parcel || type === 'full_mask_stay' ? type : 'excluded',
      excluded: !parcel && !stay,
    },
  }
}
function search(p, c, r, index) {
  if (typeof p.queryText !== 'string' || !p.queryText.trim()) fail('请输入检索条件', 422)
  const { rankedResults, parsedFilters, total } = searchCaptures({ q: p.queryText }, index)
  return {
    triggered: total > 0,
    score: rankedResults[0]?.score || 0,
    label: total + ' 条外观线索',
    kind: 'semantic',
    box: total > 1 ? [0.18, 0.28, 0.24, 0.56] : [0.34, 0.28, 0.32, 0.56],
    timelineFrames: rankedResults.map(({ id, shotUrl, timestamp, score }, index) => ({
      index,
      id,
      shotUrl,
      timestamp,
      score,
    })),
    metrics: { parsedFilters, rankedResults, total, maskTopRatio: 0.22 },
  }
}
const builders = [crowd, vehicle, posture, motion, gathering, longItem, trace, cautious, search]
export function runSyntheticScenario(params, configState = seed.config) {
  const start = performance.now()
  inspect(params)
  const cat = category(params.module)
  keys(params, [
    'module',
    'seed',
    'pointId',
    'preset',
    'pushToBoard',
    ...Object.keys(cat.params),
    ...(cat.code === '#05' ? ['captureTime'] : []),
  ])
  const mod = cat.code.slice(1),
    config = configState.config ?? configState
  const cfg = { ...seed.config['module' + mod], ...config['module' + mod] }
  if (mod === '08') validateConfig('08', cfg)
  const { thresholds, whitelistEnabled, ...base } = cat.params
  const p = { ...base, ...params }
  const key = Object.keys(base).find((k) => options[k])
  if (p.preset && p.preset !== 'default') {
    if (key) p[key] = params[key] ?? one(p.preset, options[key])
    else {
      const quiet = one(p.preset, ['peak', 'quiet']) === 'quiet'
      if (mod === '01') p.peopleCount = params.peopleCount ?? (quiet ? 12 : 140)
      if (mod === '07') p.camerasCount = params.camerasCount ?? (quiet ? 4 : 6)
      if (mod === '09') p.queryText = params.queryText ?? (quiet ? '紫色外套' : examples[0])
    }
  }
  if (params.pushToBoard !== undefined) bool(params.pushToBoard)
  const randomSeed = num(p.seed ?? Math.floor(Math.random() * 0xffffffff), 0, 0xffffffff, true)
  const out = builders[+mod - 1](p, cfg, rng(randomSeed), configState.captures ?? seed.captures)
  const { triggered, score, metrics, timelineFrames, label, kind, gate } = out
  const pt = point(
    p.pointId ?? metrics.rankedResults?.[0]?.pointId ?? metrics.trajectory?.[0]?.pointId ?? 'PT-' + mod,
  )
  const [x, y, w, h] = out.box
  const detections =
    (mod === '08' && !triggered) || (mod === '09' && !triggered)
      ? []
      : [{ x, y, w, h, label, score, kind, ...manual }]
  if (mod === '09' && metrics.total > 1)
    detections.push({
      ...detections[0],
      x: 0.58,
      score: metrics.rankedResults[1].score,
      label: '相似线索 02',
    })
  const severity = !triggered
    ? 'low'
    : mod === '01'
      ? { red: 'critical', orange: 'high', yellow: 'medium', blue: 'low' }[metrics.level]
      : cat.riskWeight >= 0.9
        ? 'high'
        : 'medium'
  const result = {
    ok: true,
    ...manual,
    module: cat.code,
    categoryCode: cat.code,
    categoryName: cat.name,
    pointId: pt.id,
    pointName: pt.name,
    camera: pt.cameras[0],
    seed: randomSeed,
    summary: pt.name + ' · ' + label + ' · ' + (triggered ? '待人工复核' : '未触发'),
    severity,
    confidence: score,
    triggered,
    gate,
    detections,
    timelineFrames,
    metrics,
  }
  // Keep the suggested payload replayable without sending rendered bytes back.
  const inputs = Object.fromEntries(Object.keys(cat.params).map((k) => [k, p[k] ?? metrics[k]]))
  if (mod === '05') inputs.captureTime = metrics.captureTime
  const suggestedAlert = triggered
    ? {
        module: cat.code,
        pointId: pt.id,
        seed: randomSeed,
        severity,
        confidence: score,
        metrics: inputs,
        ...manual,
      }
    : null
  const dataUrl = 'data:image/svg+xml;base64,' + Buffer.from(renderShotSvg(result)).toString('base64')
  return { ...result, suggestedAlert, dataUrl, elapsedMs: round(performance.now() - start) }
}
