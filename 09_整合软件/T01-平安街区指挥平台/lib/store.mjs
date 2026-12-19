import { SqlState } from '../sqlite-store.mjs';
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import {
  seed,
  manual,
  keys,
  one,
  num,
  object,
  fail,
  validateConfig,
  safeText,
  nowLocal,
  category,
  point,
  inspect,
} from './core.mjs'
import { eventNumber, reading } from '../public/labels.mjs'
import { runSyntheticScenario } from './synth-engine.mjs'
import { reviews } from './trace-search.mjs'
import { groupAlerts, active, scalarMetrics, localJudge } from './ai-judge.mjs'

const defaultDir = fileURLToPath(new URL('../data/runtime', import.meta.url))
export const cards = [
  { id: 'CARD-01', name: '通道畅通' },
  { id: 'CARD-02', name: '现场需协助' },
  { id: 'CARD-03', name: '已引导分流' },
  { id: 'CARD-04', name: '未见异常' },
]
const statuses = { pending: '待复核', confirmed: '已确认', false_positive: '误报', resolved: '已处置' }
const actions = {
  confirm: 'confirmed',
  false_positive: 'false_positive',
  resolved: 'resolved',
  reopen: 'pending',
}
const digest = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex')
const iso = () => new Date().toISOString()
const id = (prefix) => prefix + '-' + randomUUID()
const lookup = (list, id) => list.find((a) => a.id === id) ?? fail('未找到指定记录', 404)
const note = (v) => (v === undefined || v === '' ? '' : safeText(v))
function append(s, action, details = {}, role = 'system', at = iso()) {
  const prev = s.auditLog.at(-1)
  const event = { seq: (prev?.seq ?? 0) + 1, at, role, action, ...details, previousHash: prev?.hash ?? '0' }
  const entry = { ...event, hash: digest(event) }
  s.auditLog.push(entry)
  if (details.alertId) lookup(s.alerts, details.alertId).auditLog.push(entry)
}
function fresh() {
  const state = { ...structuredClone(seed), synthHistory: [], handovers: [], auditLog: [], patrolCards: cards, automation: { requireApproval: false }, receipts: [] }
  const initial = state.alerts
    .flatMap((a) => a.auditLog.map((e) => ({ ...e, alertId: a.id })))
    .sort((a, b) => a.at.localeCompare(b.at))
  for (const a of state.alerts) a.auditLog = []
  for (const { action, role, at, ...info } of initial) append(state, action, info, role, at)
  regroup(state)
  return state
}
function regroup(s) {
  const previous = new Map(s.alerts.map(a => [a.id, a.duplicate_group_id + ':' + a.deduplicated_count]))
  for (const a of s.alerts) {
    a.duplicate_group_id = null
    a.deduplicated_count = 0
  }
  for (const g of groupAlerts(s.alerts))
    for (const a of g.members) {
      a.duplicate_group_id = g.id
      a.deduplicated_count = g.members.length - 1
      if (a.judgment && previous.get(a.id) !== g.id + ':' + a.deduplicated_count) {
        // Preserve the original audit entry. A changed group must not show stale evidence.
        a.judgment = { ...localJudge(a, s, g), latency_ms: 0 }
        if (a.workflow && a.workflow.approval !== 'approved') a.workflow.draft = a.judgment.suggested_action
      }
    }
}
function unpack(raw) {
  let snapshot
  try { snapshot = JSON.parse(raw) } catch { throw Error('台账校验失败，文件为空或不完整，已停止写入') }
  const { state, hash } = snapshot ?? {}
  if (!Array.isArray(state?.auditLog) || digest(state) !== hash) throw Error('台账校验失败，已停止写入')
  let previousHash = '0'
  for (const { hash, ...event } of state.auditLog) {
    if (event.previousHash !== previousHash || digest(event) !== hash) throw Error('审计链校验失败')
    previousHash = hash
  }
  return state
}
function directory(requested) {
  function writable(dir) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
    const probe = path.join(dir, '.probe-' + randomUUID())
    fs.writeFileSync(probe, '', { flag: 'wx', mode: 0o600 })
    fs.unlinkSync(probe)
    return dir
  }
  try {
    return writable(requested)
  } catch {
    // A fresh demo may use the temporary location. Do not replace an existing
    // duty ledger or locked installation with an empty demo when access fails.
    if (fs.statSync(requested, { throwIfNoEntry:false })?.isDirectory() &&
        fs.readdirSync(requested).some(name => ['saig.sqlite','state.json','enterprise.json','.session-secret','ended-sessions.json'].includes(name)))
      throw Error('已存在值班台账或岗位配置，目录不可写，请恢复访问后重试')
    return writable(path.join(os.tmpdir(), 'saig-t01-' + digest(path.resolve(requested)).slice(0, 20)))
  }
}
// The plan is advisory. None of these steps may change review or patrol status.
function plan(s, a, judgment) {
  const high = ['critical', 'high'].includes(a.severity)
  const prior = s.alerts.find(x => x.id !== a.id && active(x) &&
    x.duplicate_group_id === a.duplicate_group_id &&
    (x.severity === a.severity || x.severity === 'critical') &&
    ['queued', 'sent', 'board'].includes(x.workflow?.notification))
  return {
    key: a.id,
    draft: judgment.suggested_action,
    approval: s.automation.requireApproval ? 'pending' : 'automatic',
    notification: s.automation.requireApproval ? 'held' : !high ? 'board' : prior ? 'merged' : 'queued',
    ...(prior && high && { mergedWith: prior.id }),
  }
}
function insert(s, r) {
  const at = iso(),
    alertId = id('ALT')
  const { dataUrl, suggestedAlert, elapsedMs, ok, ...fields } = r
  const a = {
    ...fields,
    ...manual,
    id: alertId,
    status: 'pending',
    createdAt: at,
    updatedAt: at,
    dispatch: null,
    auditLog: [],
    shotUrl: './api/shot/' + alertId + '.svg',
  }
  s.alerts.unshift(a)
  regroup(s)
  const group = { id: a.duplicate_group_id, members: s.alerts.filter(x => x.duplicate_group_id === a.duplicate_group_id) }
  a.judgment = { ...localJudge(a, s, group), latency_ms: 0 }
  a.workflow = plan(s, a, a.judgment)
  append(s, 'created', {
    priority: a.judgment.priority_score, approval: a.workflow.approval, notification: a.workflow.notification,
    alertId, groupId: a.duplicate_group_id, module: a.module, pointId: a.pointId,
    ...(a.sourceSystem && { sourceSystem: a.sourceSystem }),
  })
  return a
}
function release(s, a) {
  if (!a.dispatch) return
  const u = lookup(s.patrolUnits, a.dispatch.unitId)
  if (u.alertId === a.id) Object.assign(u, { status: 'available', alertId: null })
  a.dispatch.status = 'closed'
}
// Keep immutable seed material and rendered shots out of the transfer format.
function backupPayload(state) {
  const alerts = state.alerts.map(a => {
    if (!seed.alerts.some(row => row.id === a.id)) return a
    const { id, status, updatedAt, judgment, override, dispatch, auditLog, workflow } = a
    return { id, status, updatedAt, judgment, override, dispatch, auditLog, workflow }
  })
  const captureReviews = state.captures.filter(c => c.reviewedAt)
    .map(({ id, review, reviewedAt }) => ({ id, review, reviewedAt }))
  const patrolUnits = state.patrolUnits.map(({ id, status, alertId }) => ({ id, status, alertId }))
  const { config, handovers, synthHistory, auditLog } = state
  const data = JSON.parse(JSON.stringify({
    syntheticOnly: true, alerts, config, handovers, synthHistory, patrolUnits, captureReviews, auditLog,
    automation: state.automation, receipts: state.receipts,
  }, (key, v) => {
    if (key === 'shotUrl') return undefined
    if (v?.shotUrl && v.people) {
      const { id, review, reviewedAt, score, components, matchedIndex, chips } = v
      return { id, review, reviewedAt, score, components, matchedIndex, chips }
    }
    return v
  }))
  inspect(data)
  return data
}
function markInterrupted(s) {
  // After an interrupted write the receiver may already have accepted the message.
  // Never resend without verification.
  let changed = false
  for (const a of s.alerts) {
    if (a.workflow?.notification !== 'queued') continue
    a.workflow.notification = 'interrupted'
    append(s, 'notify_interrupted', { alertId: a.id })
    changed = true
  }
  return changed
}
function restoredState(data) {
  inspect(data)
  if (data.syntheticOnly !== true) fail('仅支持合成台账')
  const next = fresh()
  next.config = structuredClone(data.config)
  next.config.module08.enabled = false
  next.handovers = data.handovers
  next.automation = { requireApproval: data.automation?.requireApproval === true }
  next.receipts = data.receipts ?? []
  next.synthHistory = data.synthHistory
  for (const row of data.captureReviews) Object.assign(lookup(next.captures, row.id), row)
  for (const unit of data.patrolUnits) Object.assign(lookup(next.patrolUnits, unit.id), unit)
  next.alerts = data.alerts.map(a => {
    const base = next.alerts.find(row => row.id === a.id)
    if (base) return { ...base, ...a }
    for (const key of ['candidates', 'rankedResults']) {
      if (a.metrics[key]) a.metrics[key] = a.metrics[key].map(c => ({ ...lookup(seed.captures, c.id), ...c }))
    }
    for (const row of [...a.timelineFrames, ...(a.metrics.trajectory ?? [])]) {
      if (row.id?.startsWith('CAP-')) row.shotUrl = lookup(seed.captures, row.id).shotUrl
    }
    return { ...a, shotUrl: './api/shot/' + a.id + '.svg' }
  })
  regroup(next)
  return next
}
export function dutyCode(value) {
  const code = safeText(value, 32)
  if (!/^(?:演练|值班|执勤|指挥|巡逻|巡检|岗亭|东门|西门|南门|北门|机动|白班|夜班|早班|晚班|[岗组班席队号甲乙丙丁一二三四五六七八九十A-Za-z0-9_-])+$/.test(code))
    fail('请使用演练或岗亭代号', 422)
  return code
}
export function createStore({ dataDir = process.env.DATA_DIR || process.env.SAIG_DATA_DIR || defaultDir } = {}) {
  const dir = directory(dataDir)
  const file = path.join(dir, 'state.json')
  const ledger = new SqlState(path.join(dir,'district'))
  // 台账的告警、回执和审计分行保存，仍校验原有整本摘要与事件链。
  function snapshot() {
    try {
      const row=ledger.read()
      if (row===undefined) return null
      const { seal:hash, ...state }=row
      return JSON.stringify({state,hash})
    } catch (error) {
      throw Error('台账校验失败，已停止写入',{cause:error})
    }
  }
  let raw=snapshot()
  const original=raw??(fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null)
  let state=original===null ? fresh() : unpack(original)
  const current=()=>{
    let body
    try { body=snapshot() } catch { fail('台账已变化，已暂停写入',409) }
    if (body!==raw) fail('台账已变化，请重新加载服务',409)
    return body
  }
  state.handovers ??= []
  state.automation ??= { requireApproval: false }
  state.receipts ??= []
  let request = null
  function save(next) {
    current()
    const hash=digest(next)
    ledger.write({...next, seal:hash})
    raw=JSON.stringify({state:next,hash})
    state = next
  }
  const interrupted = markInterrupted(state)
  if (state.config.module08.enabled) {
    state.config.module08.enabled = false
    append(state, 'restart_disable_08')
    save(state)
  } else if (raw === null || interrupted) save(state)
  function change(fn) {
    const next = structuredClone(state)
    const result = fn(next)
    // 业务变更与幂等回执在同一数据库事务内提交。
    if (request) {
      const ref = result?.runId || result?.id
      next.receipts.push({ ...request, ref, seq: next.auditLog.length })
      if (next.receipts.length > 512) next.receipts.shift()
    }
    save(next)
    return result
  }
  function mutate(alertId, fn) {
    return change((s) => {
      const a = lookup(s.alerts, alertId)
      fn(a, s)
      a.updatedAt = iso()
      return a
    })
  }
  return {
    dataDir: dir,
    // Mutations are synchronous. Never hold the request context across an await.
    once(stamp, write) {
      request = stamp
      try { return write() } finally { request = null }
    },
    verify() {
      const disk=current()
      return { total: unpack(disk).auditLog.length }
    },
    getBackupPayload() {
      current()
      return backupPayload(state)
    },
    applyRestorePayload(data) {
      const next = restoredState(data)
      if (state.automation.requireApproval) next.automation.requireApproval = true
      // Restore the business view without rolling the local audit chain back.
      next.auditLog = [...state.auditLog]
      markInterrupted(next)
      append(next, 'restore', { restoredHead: data.auditLog.at(-1)?.hash ?? '0' }, 'commander')
      save(next)
    },
    goLive({ keepCatalog }) {
      const next = fresh()
      next.automation = structuredClone(state.automation)
      if (keepCatalog) next.config = structuredClone(state.config)
      next.config.module08.enabled = false
      next.alerts = []
      for (const u of next.patrolUnits) Object.assign(u, { alertId: null, status: 'available' })
      next.auditLog = [...state.auditLog]
      append(next, 'go_live', { keepCatalog }, 'commander')
      save(next)
    },
    handover(body) {
      const fields = ['outgoingDuty', 'incomingDuty', 'shiftWindow', 'unresolvedCount', 'notes']
      keys(body, fields)
      const window = safeText(body.shiftWindow, 64)
      if (!/^[0-9T Z年月日时分点至:：+~～—–.-]+$|^(?:早|中|晚|夜|白|日)班$/.test(window))
        fail('请填写交接时段')
      const row = {
        id: id('HND'), at: iso(), outgoingDuty: dutyCode(body.outgoingDuty),
        incomingDuty: dutyCode(body.incomingDuty), shiftWindow: window,
        unresolvedCount: num(body.unresolvedCount, 0, 1000000, true), notes: note(body.notes),
      }
      if (row.outgoingDuty === row.incomingDuty) fail('交班岗与接班岗不能相同', 422)
      row.openAlertIds = state.alerts.filter(active).map(a => a.id)
      row.openAtHandover = row.openAlertIds.length
      if (request && row.unresolvedCount !== row.openAtHandover) fail('未结队列已变化，请核对后重新交班', 409)
      return change(s => {
        s.handovers.unshift(row)
        append(s, 'handover', row, 'commander', row.at)
        return row
      })
    },
    get state() {
      return state
    },
    reset() {
      // Restore the original alert histories without re-recording seed operations.
      const next = fresh()
      next.automation = structuredClone(state.automation)
      next.auditLog = [...state.auditLog]
      append(next, 'reset', {}, 'commander')
      if (request) next.receipts.push({ ...request, seq:next.auditLog.length })
      save(next)
      return state
    },
    policy(body) {
      const { requireApproval } = keys(body, ['requireApproval'])
      one(requireApproval, [true, false])
      return change(s => {
        s.automation = { requireApproval }
        append(s, 'approval_policy', { requireApproval }, 'commander')
        return s.automation
      })
    },
    approve(alertId, body) {
      keys(body, ['confirm'])
      if (body.confirm !== true) fail('请人工确认审批', 422)
      return mutate(alertId, (a, s) => {
        if (!active(a) || a.workflow?.approval !== 'pending') fail('此提示已审批或已关闭', 409)
        const p = plan({ ...s, automation: { requireApproval: false } }, a, a.judgment)
        a.workflow = { ...p, approval: 'approved', approvedAt: iso() }
        append(s, 'routine_approved', { alertId }, 'commander')
      })
    },
    delivered(alertId, logs) {
      return mutate(alertId, (a, s) => {
        if (a.workflow?.notification !== 'queued') fail('通知状态已变化', 409)
        const failed = logs.filter(x => !x.ok).length
        a.workflow.notification = !logs.length ? 'board' : failed === 0 ? 'sent' : failed === logs.length ? 'failed' : 'partial'
        if (logs.length) append(s, 'notify', { alertId, channels: logs.length, failed })
      })
    },
    configure(module, patch) {
      return change((s) => {
        const key = 'module' + module
        s.config[key] = validateConfig(module, patch, s.config[key])
        append(s, 'config_updated', { module, config: s.config[key] }, 'commander')
        return s.config
      })
    },
    run(params) {
      const r = runSyntheticScenario(params, state)
      return change((s) => {
        const alert = params.pushToBoard && r.triggered ? insert(s, r) : null
        const record = {
          id: id('RUN'),
          at: iso(),
          module: r.module,
          seed: r.seed,
          pointId: r.pointId,
          triggered: r.triggered,
          gate: r.gate,
          summary: r.summary,
          metrics: scalarMetrics(r.metrics),
          elapsedMs: r.elapsedMs,
          alertId: alert?.id ?? null,
          ...manual,
        }
        s.synthHistory.unshift(record)
        s.synthHistory.length = Math.min(s.synthHistory.length, 200)
        append(s, 'synth_run', { runId: record.id, module: r.module, triggered: r.triggered }, 'commander')
        return { ...r, runId: record.id, alertId: record.alertId, alert }
      })
    },
    ingest(body, sourceSystem) {
      inspect(body)
      const {
        module,
        categoryCode,
        pointId,
        metrics = {},
        severity,
        confidence,
        summary,
        caseType,
        captureTime,
        durationSec,
      } = keys(body, [
        'module',
        'categoryCode',
        'pointId',
        'metrics',
        'severity',
        'confidence',
        'summary',
        'caseType',
        'captureTime',
        'durationSec',
        'seed',
        ...Object.keys(manual),
      ])
      if (!module && !categoryCode) fail('请指定演练模块')
      for (const [key, value] of Object.entries(manual))
        if (Object.hasOwn(body, key) && body[key] !== value) fail('合成与人工复核约束不可修改')
      const cat = category(module ?? categoryCode)
      if (categoryCode && categoryCode !== cat.code) fail('模块不一致')
      point(pointId)
      object(metrics)
      const p = { module: cat.code, pointId, seed: body.seed }
      if (cat.code === '#09') keys(metrics, ['queryText'])
      for (const k of Object.keys(cat.params)) if (Object.hasOwn(metrics, k)) p[k] = metrics[k]
      if (cat.code === '#08') {
        p.caseType = caseType ?? metrics.caseType ?? fail('请指定合成核验场景')
        p.captureTime = captureTime ?? metrics.captureTime ?? nowLocal().slice(11, 16)
        p.durationSec = durationSec ?? metrics.durationSec ?? 0
      }
      if (cat.code === '#05' && metrics.captureTime) p.captureTime = metrics.captureTime
      const r = runSyntheticScenario(p, state)
      if (!r.triggered) fail('未达到提示条件或模块时段未开启', 422)
      if (summary !== undefined) {
        if (['#07', '#08', '#09'].includes(cat.code)) fail('仅允许使用系统生成的提示摘要', 422)
        r.summary = safeText(summary)
      }
      if (sourceSystem) r.sourceSystem = sourceSystem
      if (severity !== undefined) r.severity = one(severity, ['low', 'medium', 'high', 'critical'])
      if (confidence !== undefined) r.confidence = num(confidence, 0, 1)
      return change((s) => insert(s, r))
    },
    review(alertId, body) {
      const { action, note: msg } = keys(body, ['action', 'note'])
      one(action, Object.keys(actions))
      return mutate(alertId, (a, s) => {
        if (action === 'reopen' ? active(a) : !active(a) || actions[action] === a.status)
          fail('当前状态不支持该操作', 409)
        if (action === 'confirm' && a.workflow?.approval === 'pending') fail('请先审批预案，审批不代替复核', 409)
        if (action === 'resolved' && (a.status !== 'confirmed' ||
            (a.dispatch && !['reported', 'closed'].includes(a.dispatch.status)))) fail('请先人工复核并等待现场回传', 409)
        const from = a.status
        a.status = actions[action]
        if (!active(a) || action === 'reopen') release(s, a)
        regroup(s)
        append(s, action, { alertId, from, to: a.status, note: note(msg) }, 'commander')
      })
    },
    override(alertId, body) {
      const { overrideDecision, overrideReason } = keys(body, ['overrideDecision', 'overrideReason'])
      return mutate(alertId, (a, s) => {
        if (!a.judgment || !active(a)) fail('请先研判待办提示', 409)
        const decision = safeText(overrideDecision, 48)
        if (/auto|抓捕|执法|定性|自动/i.test(decision)) fail('只允许人工复核建议')
        a.override = {
          overrideDecision: decision,
          overrideReason: safeText(overrideReason),
          at: iso(),
          ...manual,
        }
        append(s, 'override', { alertId, ...a.override, originalDecision: a.judgment.decision }, 'commander')
      })
    },
    judgments(snapshot, result, alertId) {
      if (snapshot !== state) fail('裁决期间台账有更新，请重试', 409)
      return change((s) => {
        const rows = alertId ? [{ ...result, memberIds: [alertId] }] : result.queue
        for (const row of rows)
          for (const key of row.memberIds) {
            const a = lookup(s.alerts, key)
            // Queue ranking uses one representative. Keep each member's evidence tied to its own shot.
            const own = row.alertId && row.alertId !== a.id ? {
              ...localJudge(a, s, { id:a.duplicate_group_id, members:row.memberIds }),
              alertId:a.id, latency_ms:0,
            } : row
            a.judgment = own
            if (a.workflow && a.workflow.approval !== 'approved') a.workflow.draft = own.suggested_action
            a.updatedAt = iso()
            append(s, 'ai_judge', { alertId: key, judgment: own })
          }
        return result
      })
    },
    dispatch(alertId, body) {
      const { unitId, note: msg } = keys(body, ['unitId', 'note'])
      return mutate(alertId, (a, s) => {
        if (!active(a) || (a.dispatch && !['closed', 'reported'].includes(a.dispatch.status)))
          fail('请勿重复派巡或派发已结提示', 409)
        if (a.workflow?.approval === 'pending') fail('预案尚未审批', 409)
        const unit = lookup(s.patrolUnits, unitId)
        if (unit.alertId) fail('该巡逻组已有任务', 409)
        // Older local clients use the explicit combined “确认并派巡” command.
        if (a.status === 'pending') {
          a.status = 'confirmed'
          append(s, 'confirm', { alertId, from: 'pending', to: a.status, note: '人工确认并派巡' }, 'commander')
        }
        a.dispatch = { unitId, at: iso(), status: 'dispatched', reports: [], note: note(msg) }
        Object.assign(unit, { alertId, status: 'dispatched' })
        append(s, 'dispatch', { alertId, unitId, note: a.dispatch.note }, 'commander')
      })
    },
    patrolReport(alertId, body) {
      const {
        unitId,
        action,
        status,
        cardId,
        note: msg,
      } = keys(body, ['unitId', 'action', 'status', 'cardId', 'note'])
      const step = one(action ?? status, [
        'accept',
        'arrive',
        'report',
        'accepted',
        'arrived',
        'reported',
        'verify',
      ])
      const to =
        { accept: 'accepted', arrive: 'arrived', report: 'reported', verify: 'reported' }[step] ?? step
      return mutate(alertId, (a, s) => {
        const unit = lookup(s.patrolUnits, unitId)
        if (
          !active(a) ||
          unit.alertId !== alertId ||
          a.dispatch?.unitId !== unitId ||
          { dispatched: 'accepted', accepted: 'arrived', arrived: 'reported' }[a.dispatch.status] !== to
        )
          fail('任务不匹配或回传顺序不正确', 409)
        if (to === 'reported')
          one(
            cardId,
            cards.map((c) => c.id),
          )
        else if (cardId !== undefined) fail('核验时再选现场卡')
        const report = { at: iso(), status: to, note: note(msg), cardId: cardId ?? null }
        a.dispatch.reports.push(report)
        a.dispatch.status = to
        if (to === 'reported') Object.assign(unit, { status: 'available', alertId: null })
        else unit.status = to
        append(s, to, { alertId, unitId, ...report }, 'patrol')
      })
    },
    reviewCapture(captureId, body) {
      const { review, note: msg } = keys(body, ['review', 'note'])
      return change((s) => {
        const c = lookup(s.captures, captureId)
        c.review = one(review, reviews)
        c.reviewedAt = iso()
        append(s, 'capture_review', { captureId, review, note: note(msg) }, 'commander')
        return c
      })
    },
    buildReport: (day) => buildReport(state, day),
  }
}

export function buildReport(s, day = nowLocal().slice(0, 10)) {
  if (
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    fail('日期无效')
  const today = (t) => nowLocal(Date.parse(t)).startsWith(day)
  const alerts = s.alerts.filter((a) => today(a.createdAt))
  const auditLog = s.auditLog.filter((e) => today(e.at))
  const statusCounts = Object.fromEntries(
    Object.keys(statuses).map((k) => [k, alerts.filter((a) => a.status === k).length]),
  )
  const counts = (list, k, id) =>
    list.map((v) => ({ name: v.name, id: v[id], count: alerts.filter((a) => a[k] === v[id]).length }))
  const byCategory = counts(s.categories, 'module', 'code'),
    byPoint = counts(s.points, 'pointId', 'id')
  const count = (k) => auditLog.filter((e) => e.action === k).length
  const stats = {
    total: alerts.length,
    ...statusCounts,
    dispatches: count('dispatch'),
    reports: count('reported'),
    judgments: count('ai_judge') + auditLog.filter(e => e.action === 'created' && Number.isFinite(e.priority)).length,
    overrides: count('override'),
    runs: count('synth_run'),
  }
  const row = (values) => '| ' + values.join(' | ') + ' |'
  const handovers = s.handovers.filter(h => today(h.at))
  const pendingReports = new Map()
  let returnedDispatches = 0
  for (const e of s.auditLog) {
    if (e.action === 'dispatch') pendingReports.set(e.alertId, e)
    if (e.action !== 'reported') continue
    const dispatch = pendingReports.get(e.alertId)
    if (dispatch && dispatch.unitId === e.unitId && today(dispatch.at)) returnedDispatches++
    pendingReports.delete(e.alertId)
  }
  const displayId = id => eventNumber(s.alerts.find(a => a.id === id)) || String(id ?? '').replace(/^ALT-(?:\d{8}-)?/, '事件 ').replace(/^CAP-/, '抓拍 ').replace(/^U-/, '组 ').slice(0,11)
  const labels = { confirm: '人工确认', false_positive: '误报', resolved: '已处置', reopen: '重新复核',
    override: '修订建议', dispatch: '派巡', accepted: '接单', arrived: '到场', reported: '回传',
    config_updated: '调整参数', capture_review: '复核线索', synth_run: '合成演练', handover: '交接班',
    reset: '重置演练', restore: '恢复台账', go_live: '清空演练', approval_policy: '调整审批', routine_approved: '审批预案' }
  const markdown = [
    '# 江岸平安街区 · 值班日报',
    '',
    day + '　·　东八区　·　合成演练',
    '',
    '> 所有结论均由人工复核。统计按入队日归集，操作按发生日计数。',
    '',
    '## 一、值班概览',
    '',
    row(['提示', '待复核', '已确认', '误报', '已处置', '派巡', '回传', '研判', '覆写', '演练']),
    row(Array(10).fill('---:')),
    row(Object.values(stats)),
    '',
    '当日派巡回传率　' + (stats.dispatches ? Math.round(100 * returnedDispatches / stats.dispatches) + '%（' + returnedDispatches + '/' + stats.dispatches + '）' : '当日无派巡'),
    '',
    '## 二、类别与点位分布',
    '',
    row(['感知类别', '条数', '点位', '条数']),
    row(['---', '---:', '---', '---:']),
    ...byCategory.map((c, i) => row([c.name, c.count, byPoint[i].name, byPoint[i].count])),
    '',
    '## 三、值班明细',
    '',
    row(['时刻', '编号', '点位', '提示', '当前状态', '研判建议', '人工覆写', '派巡']),
    row(Array(8).fill('---')),
    ...alerts.map((a) =>
      row([
        nowLocal(Date.parse(a.createdAt)).slice(11),
        displayId(a.id),
        a.pointName,
        a.categoryName,
        statuses[a.status],
        reading(a.judgment?.verdict_label ?? '—'),
        reading(a.override?.overrideDecision ?? '—'),
        displayId(a.dispatch?.unitId) || '—',
      ]),
    ),
    '',
    '## 四、处置与复核记录',
    '',
    ...auditLog
      .filter((e) => e.role !== 'system')
      .map(
        (e) =>
          '- ' +
          nowLocal(Date.parse(e.at)).slice(11) +
          '　' +
          displayId(e.alertId || e.captureId) +
          '　' +
          (labels[e.action] || '值班操作') +
          '　' +
          reading(e.overrideReason || e.note || cards.find(c => c.id === e.cardId)?.name || ''),
      ),
    '',
    '## 五、交接班',
    ...handovers.map(h => '- ' + reading(h.outgoingDuty) + ' → ' + reading(h.incomingDuty) + '　' + h.shiftWindow +
      '　未结 ' + (h.openAtHandover ?? h.unresolvedCount) + ' 条　' + reading(h.notes)),
    ...(!handovers.length ? ['当日无交接记录。'] : []),
  ].join('\n')
  return {
    ok: true,
    ...manual,
    day,
    generatedAt: iso(),
    handovers,
    returnedDispatches,
    stats,
    byCategory,
    byPoint,
    alerts,
    patrolUnits: s.patrolUnits,
    auditLog,
    markdown,
  }
}
