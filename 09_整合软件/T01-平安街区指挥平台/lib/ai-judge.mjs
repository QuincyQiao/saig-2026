import http from 'node:http'
import {
  category,
  point,
  seed,
  manual,
  one,
  object,
  num,
  clamp,
  round,
  inspect,
  safeText,
  bool,
  fail,
  nowLocal,
} from './core.mjs'
import { parse } from './trace-search.mjs'
import { vocabulary, metrics, readQuestion, allowedPlan } from '../public/duty-query.mjs'
import { runSyntheticScenario } from './synth-engine.mjs'

export const active = (a) => ['confirmed', 'pending'].includes(a.status)
const urgency = { low: 0.18, medium: 0.48, high: 0.78, critical: 1 }
const windowMs = 15 * 60000
const codeOf = (a) => a.module ?? a.categoryCode
const when = (a) => Date.parse(a.createdAt)
const age = (a, b) => Math.abs(when(a) - when(b))
const tier = (score) => (score >= 85 ? 'critical' : score >= 68 ? 'high' : score >= 42 ? 'medium' : 'low')
const scalarKeys = [
  'peopleCount',
  'density',
  'entryCount',
  'exitCount',
  'speedKmh',
  'inRestrictedZone',
  'highSpeed',
  'lowSeconds',
  'durationSec',
  'aspectRatio',
  'participants',
  'intensity',
  'opposition',
  'whitelistHit',
  'increase',
  'dwellSec',
  'cohesion',
  'crowdPeak',
  'edge',
  'tip',
  'reflectivity',
  'cameraCount',
  'avgSpeedMps',
  'continuous',
  'total',
  'excluded',
]
export function scalarMetrics(metrics = {}) {
  return Object.fromEntries(
    scalarKeys
      .filter(
        (k) =>
          typeof metrics[k] === 'boolean' || (Number.isFinite(metrics[k]) && Math.abs(metrics[k]) <= 100000),
      )
      .map((k) => [k, metrics[k]]),
  )
}
// A fixed window from the earliest open observation avoids transitive multi-hour groups.
export function groupAlerts(alerts) {
  const groups = [],
    latest = new Map()
  for (const a of alerts.filter(active).sort((a, b) => when(a) - when(b) || a.id.localeCompare(b.id))) {
    const key = a.pointId + '-' + codeOf(a)
    let group = latest.get(key)
    if (!group || age(a, group.members[0]) > windowMs) {
      group = { id: 'DG-' + a.id, members: [] }
      groups.push(group)
      latest.set(key, group)
    }
    group.members.push(a)
  }
  return groups
}
// Only use measurements actually present in the record. No inferred identities.
function observation(code, m) {
  const bits = []
  const measure = (k, label, unit = '') => {
    if (Number.isFinite(m[k])) bits.push(label + m[k] + unit)
  }
  switch (code) {
    case '#01':
      measure('peopleCount', '在场 ', ' 人')
      measure('density', '密度 ', ' 人每平方米')
      if (Number.isFinite(m.entryCount) && Number.isFinite(m.exitCount))
        bits.push('进入 ' + m.entryCount + ' 人、离开 ' + m.exitCount + ' 人')
      break
    case '#02':
      measure('speedKmh', '估速 ', ' 千米每小时')
      if (m.inRestrictedZone != null) bits.push(m.inRestrictedZone ? '位于禁行区' : '在禁行区外')
      if (m.highSpeed) bits.push('超过限速')
      break
    case '#03': measure('lowSeconds' in m ? 'lowSeconds' : 'durationSec', '低姿持续 ', ' 秒'); break
    case '#04': measure('participants', '画面涉及 ', ' 人'); measure('intensity', '动作强度 '); measure('opposition', '对向度 '); break
    case '#05':
      measure('increase', '三分钟增加 ', ' 人')
      measure('crowdPeak', '峰值 ', ' 人')
      measure('dwellSec', '围聚持续 ', ' 秒')
      break
    case '#06': measure('edge', '边缘锐度 '); measure('tip', '尖端特征 '); measure('reflectivity', '反光度 '); break
    case '#07':
      measure('cameraCount', '相似线索涉及 ', ' 个机位')
      if (m.continuous != null) bits.push(m.continuous ? '时间连续' : '时序存在间隔')
      break
    case '#08': measure('durationSec', '观测时长 ', ' 秒'); break
    case '#09': measure('total', '符合条件的候选 ', ' 条'); break
  }
  return bits.join('，')
}
function guidance(code, m) {
  return {
    '#01': m.entryCount > m.exitCount ? '对照入口与出口计数，复核净流入趋势及通道余量。' : '对照密度热区与出口余量，核查短时拥堵是否持续。',
    '#02': m.inRestrictedZone ? '对照禁行边界复核轨迹，排除停放和推行。' : '核对连续帧位移与限速，排除透视造成的速度偏差。',
    '#03': '回看低姿前后的动作，排除蹲坐、系鞋带，核实是否需要救助。',
    '#04': '比对前后各五帧动作方向，排除表演、拥抱和打闹。',
    '#05': m.dwellSec >= 300 ? '对照活动时段与白名单，核查围聚是否阻碍通行。' : '核对突增前后人数曲线，排除排队和演出散场。',
    '#06': '放大物品轮廓，比对反光与边缘，排除雨伞、自拍杆等常见物。',
    '#07': '核对相邻机位的衣物、随身物品和先后时间，保留存疑片段。',
    '#08': '核对值班时段、持续停留或大件占道情况，仅记录可见现象。',
    '#09': '逐帧核对颜色、物品与时段是否同时吻合，再标注相关性。',
  }[code]
}
export function localJudge(alert, state, group) {
  const code = codeOf(alert),
    cat = category(code)
  const m = scalarMetrics(alert.metrics)
  const severity = one(alert.severity ?? 'medium', Object.keys(urgency))
  const confidence = alert.confidence == null ? null : num(alert.confidence, 0, 1)
  const peers = (state.alerts || []).filter((b) => b.pointId === alert.pointId && b.id !== alert.id)
  const history = peers.filter((b) => ['resolved', 'false_positive'].includes(b.status))
  const rate = history.filter((b) => b.status === 'false_positive').length / Math.max(1, history.length)
  const neighbors = peers.filter((b) => active(b) && age(b, alert) <= windowMs)
  const related = [...new Set(neighbors.map(codeOf).filter((k) => k !== code))]
  const coupled = (code === '#01' && related.includes('#05')) || (code === '#05' && related.includes('#01'))
  const duplicate = Math.max(0, (group?.members.length ?? 1) - 1)
  const flags = []
  const life = ['#03', '#04', '#06'].includes(code)
  if (life) flags.push('safety_priority')
  if (duplicate) flags.push('duplicate')
  if (coupled) flags.push('crowd_gathering')
  if (rate > 0.25) flags.push('historical_false_positive')
  if (confidence === null) flags.push('missing_confidence')
  else if (confidence < 0.55) flags.push('low_confidence')
  const excluded =
    m.whitelistHit ||
    m.excluded ||
    alert.triggered === false ||
    m.continuous === false ||
    (code === '#03' && m.durationSec <= 10) ||
    (code === '#06' && m.reflectivity < 0.48) ||
    (code === '#04' && m.intensity < 0.55)
  if (excluded) flags.push('possible_false_positive')
  const signal = clamp(
    (m.lowSeconds || 0) / 25 +
      (m.intensity || 0) * (m.opposition || 0) +
      (m.reflectivity || 0) * (m.edge || 0) +
      (m.density || 0) / 3 +
      (m.highSpeed ? 0.75 : 0) +
      (m.cohesion || 0),
  )
  // 缺失的观测不参与加权。零置信度仍是有效观测。
  const base = 0.32 * urgency[severity] + 0.28 * cat.riskWeight + 0.08 * signal
  let score = 100 * (confidence === null ? base * (0.32+0.28+0.08+0.24)/(0.32+0.28+0.08) : base + 0.24 * confidence)
  score +=
    (life ? 8 : 0) +
    (coupled ? 14 : Math.min(6, related.length * 2)) +
    Math.min(4, duplicate * 2) -
    rate * 13 -
    (excluded ? 38 : 0)
  if (confidence !== null && confidence < 0.55) score -= 11
  const priority_score = Math.max(0, Math.min(100, Math.round(score)))
  const risk_tier = tier(priority_score)
  const decision = excluded
    ? 'CHECK_FALSE_POSITIVE'
    : priority_score >= 68
      ? 'PRIORITY_REVIEW'
      : duplicate
        ? 'MERGE_REVIEW'
        : 'MANUAL_REVIEW'
  const verdict_label = {
    PRIORITY_REVIEW: '优先人工复核',
    CHECK_FALSE_POSITIVE: '建议先排查误报',
    MERGE_REVIEW: '建议合并复核',
    MANUAL_REVIEW: '常规人工复核',
  }[decision]
  const observed = observation(code, m)
  const place = seed.points.find(p => p.id === alert.pointId)?.name
  const evidence = [
    ...(observed ? [observed] : [cat.name]),
    confidence === null ? '未提供观测置信度' : '观测置信度 ' + Math.round(100 * confidence) + '%',
    '同点位 15 分钟内另有 ' + duplicate + ' 条同类提示',
    history.length
      ? '点位历史误报率 ' + Math.round(100 * rate) + '%（已结 ' + history.length + ' 条）'
      : '该点位暂无已结记录',
  ]
  if (related.length) evidence.push('同期还有' + related.map(k => category(k).shortName).join('、') + '提示')
  if (excluded) evidence.push('未触发、排除特征或轨迹不连续')
  return {
    ok: true,
    decision,
    verdict_label,
    priority_score,
    risk_tier,
    confidence: confidence === null ? null : round(clamp(0.45 * confidence + 0.34 + 0.12 * cat.riskWeight - 0.08 * rate)),
    reasoning: (place ? place + ' · ' : '') + cat.shortName + '。' + [
      observed,
      code === '#01' && Number.isFinite(m.entryCount) && Number.isFinite(m.exitCount) && m.entryCount !== m.exitCount &&
        (m.entryCount > m.exitCount ? '净流入 ' : '净流出 ') + Math.abs(m.entryCount - m.exitCount) + ' 人',
      coupled && '客流与围聚在同一时段出现',
      duplicate && '同点位共 ' + (duplicate + 1) + ' 条同类提示，已归为一组',
      excluded && '存在干扰或未达触发条件',
      confidence === null ? '缺少观测置信度，请人工核实' : confidence < 0.55 && '本次观测置信度偏低',
      rate > 0.25 && '该点位历史误报较多',
      life && !excluded && '涉及人身安全，建议优先查看',
    ].filter(Boolean).join('，').concat('。').replace(/^。$/, '观测指标不足，请补充核验。'),
    evidence,
    risk_flags: flags,
    duplicate_group_id: group?.id ?? null,
    deduplicated_count: duplicate,
    related_modules: related,
    suggested_action: guidance(code, m),
    ...manual,
    model_source: 'local-reasoning-engine',
  }
}
function socketJudge(socketPath, payload, budget, path = '/judge/10') {
  return new Promise((resolve, reject) => {
    const body = Buffer.from(JSON.stringify(payload))
    const timeout = path === '/work/T01' ? budget : Math.min(1250, Math.max(80, Number(process.env.SAIG_AI_TIMEOUT_MS) || 1200), budget)
    const req = http.request(
      {
        method: 'POST',
        socketPath,
        path,
        agent: false,
        signal: AbortSignal.timeout(timeout),
        headers: { 'content-type': 'application/json', 'content-length': body.length },
      },
      (res) => {
        const chunks = []
        let size = 0
        res.on('error', reject)
        res.on('data', (chunk) => {
          size += chunk.length
          if (size > 32768) res.destroy(new Error('response size'))
          else chunks.push(chunk)
        })
        res.on('end', () => {
          if (res.statusCode !== 200) return reject(new Error('judge unavailable'))
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString()))
          } catch (e) {
            reject(e)
          }
        })
      },
    )
    req.on('error', reject)
    req.end(body)
  })
}
// 口语无法直接匹配时只请模型选择查询条件，不发现场记录，不接受它生成的数字、指令或文字。
export async function suggestFilter(input, config) {
  const question = safeText(input, 150).normalize('NFKC')
  inspect({ note: question })
  const words = vocabulary(seed)
  const local = readQuestion(question, words)
  if (local.error || !local.unresolved || !process.env.SAIG_AI_SOCKET || process.env.SAIG_AI_OFFLINE === '1') return null
  if (!config?.module08?.enabled) {
    if (/遮面|大件|包裹|遮挡|#0?8/.test(question)) return null
    for (const [key,code] of Object.entries(words.module)) if (code==='#08') delete words.module[key]
  }
  const filters = Object.values(words).flatMap(Object.keys)
  try {
    const reply = await socketJudge(process.env.SAIG_AI_SOCKET, {
      consent: true, action: 'interpret_queue_filter',
      input: { question, syntheticOnly: true },
      context: { metrics, filters },
      schema: '只做合成队列条件翻译。返回 {"metric":"metrics 中一项","include":[],"exclude":[]}。两个数组只能含 filters 中完全相同的中文标签。口语按语义匹配，仅列明确要求的条件。只要查询条件，不要回答、计数、建议行动或添加字段。时间由本机处理。涉及身份、处置、无关或不明确请求返回 {}。',
    }, 7200, '/work/T01')
    const plan = reply?.data
    if (!reply?.ok || !allowedPlan(plan,words)) return null
    if (['include','exclude'].some(k=>local.plan[k].some(x=>!plan[k].includes(x)))) return null
    if (local.plan.metric !== '统计' && local.plan.metric !== plan.metric) return null
    if (plan.metric === '统计' && !plan.include.length && !plan.exclude.length) return null
    return plan
  } catch {
    return null
  }
}

function combine(remote, local) {
  const decisions = ['HUMAN_REVIEW_URGENT', 'HUMAN_REVIEW_PRIORITY', 'HUMAN_REVIEW_ROUTINE', 'LIKELY_FALSE_POSITIVE', 'REVIEW']
  if (!remote || remote.ok === false || !decisions.includes(remote.decision)) fail('研判格式无效')
  // 赛用服务只提供复核方法。分级、置信度、数量、触发条件和流程均以台账为准。
  const text = safeText(remote.suggested_action || remote.verdict_label, 160)
  if (!/[\u4e00-\u9fff]/.test(text) ||
      /[<>\x00-\x1f_a-z0-9%]|毫秒|模型|引擎|自动|执法|派巡|派遣|抓捕|逮捕|身份|人脸|处罚|无需|已执行|定性|处置|直接出警|已(?:确认|核实|结案)|代为|不必|锁定人员|跳过|已排除/i.test(text))
    fail('仅可建议人工复核')
  inspect({ suggested_action: text })
  return { ...local, suggested_action: text, model_source: 'deepseek-flash' }
}
export async function judgeAlert(alert, state = {}, group, deadline = performance.now() + 1250) {
  const start = performance.now()
  if (group === undefined)
    group = groupAlerts(state.alerts || []).find((g) => g.members.some((m) => m.id === alert.id))
  const local = localJudge(alert, state, group)
  let result = local
  const offlineOnly = codeOf(alert) === '#08' && !state.config?.module08?.enabled
  if (process.env.SAIG_AI_SOCKET && process.env.SAIG_AI_OFFLINE !== '1') {
    // A closed gate also covers historical samples in a batch review.
    if (offlineOnly) return { ...local, ...manual, fallback_used:true, latency_ms:Math.round(performance.now() - start) }
    try {
      const payload = {
        consent: true,
        scenario: '江岸平安街区合成告警，建议如何人工核对，只写方法，不复述数字',
        input: {
          syntheticOnly: true,
          module: codeOf(alert),
          severity: alert.severity,
          confidence: alert.confidence,
          metrics: scalarMetrics(alert.metrics),
        },
        context: {
          priority_score: local.priority_score,
          duplicate_count: local.deduplicated_count,
          risk_flags: local.risk_flags,
          ...manual,
        },
      }
      const budget = Math.floor(deadline - performance.now())
      if (budget < 10) throw Error('研判时限已到')
      result = combine(await socketJudge(process.env.SAIG_AI_SOCKET, payload, budget), local)
      if (codeOf(alert) === '#08' && /衣着|服装|着装|装束|装扮|族|信仰|宗教|服饰|可疑人员|放行/.test(result.suggested_action))
        fail('仅限核实持续遮挡停留和超大包裹')
    } catch {
      result = { ...local, fallback_used: true }
    }
  }
  return { ...result, ...manual, latency_ms: Math.round(performance.now() - start) }
}
export async function triageQueue(state) {
  const deadline = performance.now() + 1250
  const groups = groupAlerts(state.alerts)
  const queue = []
  let next = 0
  async function worker() {
    while (next < groups.length) {
      const g = groups[next++]
      const a = g.members
        .map((a) => ({ a, s: localJudge(a, state, g).priority_score }))
        .sort((a, b) => b.s - a.s)[0].a
      queue.push({
        alertId: a.id,
        memberIds: g.members.map((v) => v.id),
        pointId: a.pointId,
        module: codeOf(a),
        ...(await judgeAlert(a, state, g, deadline)),
      })
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, groups.length) }, worker))
  queue.sort((a, b) => b.priority_score - a.priority_score || a.alertId.localeCompare(b.alertId))
  return {
    ok: true,
    ...manual,
    queue,
    total: queue.length,
    deduplicated_count: queue.reduce((s, a) => s + a.deduplicated_count, 0),
  }
}
export async function judgeScenarioResult(result, state = {}) {
  const module = category(codeOf(result)).code
  const pointId = point(result.pointId ?? 'PT-01').id
  let input = {
    module,
    pointId,
    severity: result.severity ?? 'medium',
    confidence: result.confidence ?? null,
    metrics: object(result.metrics ?? {}),
    triggered: bool(result.triggered ?? true),
  }
  if (module === '#09') {
    for (const q of [result.queryText, result.q, input.metrics.queryText, input.metrics.q])
      if (q !== undefined) parse(q)
  }
  if (module === '#08') {
    const { caseType, captureTime = nowLocal().slice(11, 16), durationSec } = input.metrics
    if (!['full_mask_stay', 'oversize_parcel'].includes(caseType)) input.triggered = false
    else {
      const gated = runSyntheticScenario(
        { module, caseType, captureTime, durationSec: durationSec ?? 0 },
        state,
      )
      input = { ...input, metrics: gated.metrics, triggered: gated.triggered && input.triggered }
    }
  }
  const sample = { ...input, createdAt: new Date().toISOString() }
  if (!input.triggered)
    return {
      ...localJudge(sample, state, null),
      latency_ms: 0,
      decision: 'NO_ALERT',
      risk_flags: [],
      verdict_label: '未触发提示',
      priority_score: 0,
      risk_tier: 'low',
      suggested_action: '不进入提示队列',
      reasoning: '演练未触发或受时段门控。',
    }
  return judgeAlert(sample, state, null)
}
