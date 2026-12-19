import { eventNumber, reading } from './labels.mjs'
// 公共层：接口、实时同步、格式化、字典与小组件
export const BASE = new URL('./', location.href)
export const url = p => new URL(String(p).startsWith('/saig26/') ? p : String(p).replace(/^\/+/, ''), BASE).href

export class ApiError extends Error {
  constructor(status, message, data) {
    super(window.DutyNet.message(message, status))
    this.status = status
    this.data = data
  }
}

// Reuse a key after an ambiguous network failure, retire it after a definitive response.
const retryKeys = new Map()
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2, '0')).join('')
export async function api(path, { method = 'GET', body, text = false } = {}) {
  const init = { method, cache: 'no-store', headers: { accept: text ? 'text/markdown' : 'application/json' } }
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  const tracked = body && !path.startsWith('api/enterprise/') && !/^api\/(ai|search|trace)\b/.test(path)
  const op = tracked && [method, path, init.body].join(':')
  if (tracked) {
    if (!retryKeys.has(op)) retryKeys.set(op, newKey())
    init.headers['Idempotency-Key'] = retryKeys.get(op)
  }
  let res
  try {
    res = await window.DutyNet.request(url(path), init)
  } catch {
    throw new ApiError(0, '网络连接中断，请稍后重试')
  }
  if (text && res.ok) return res.text()
  let data = null
  try {
    data = await res.json()
  } catch {
    data = null
  }
  if (tracked && data && res.status < 500) retryKeys.delete(op)
  if (res.status === 401 && S.state && S.locked) location.reload()
  if (!res.ok || !data || data.ok === false)
    throw new ApiError(res.status, (data && data.error) || '请求未完成（' + res.status + '）', data)
  return data
}

// ---------- 全局状态 ----------
export const S = {
  state: null,
  scenarios: null,
  live: 'connecting',
  role: 'commander',
}
const subs = new Set()
export const subscribe = (fn) => (subs.add(fn), () => subs.delete(fn))
function emit(reason) {
  for (const fn of subs) {
    try {
      fn(reason)
    } catch (e) {
      // 单个视图异常不影响其他视图
      setTimeout(() => {
        throw e
      })
    }
  }
}

let inflight = null
let again = false
export async function refresh(reason = 'refresh') {
  if (inflight) {
    again = true
    return inflight
  }
  inflight = (async () => {
    try {
      const s = await api('api/state')
      S.state = s
      emit(reason)
    } finally {
      inflight = null
    }
    if (again) {
      again = false
      await refresh(reason)
    }
  })()
  return inflight
}

let timer = 0
export function scheduleRefresh(reason) {
  clearTimeout(timer)
  timer = setTimeout(() => refresh(reason).catch(() => {}), 90)
}

const liveSubs = new Set()
export const onLive = (fn) => liveSubs.add(fn)
const eventSubs = new Set()
export const onEvent = (fn) => eventSubs.add(fn)

export function connectEvents() {
  if (!('EventSource' in window)) return
  const es = window.DutyNet.events(url('api/events'))
  const setLive = (v) => {
    S.live = v
    liveSubs.forEach((fn) => fn(v))
  }
  es.addEventListener('session_changed', () => { es.close(); location.reload() })
  es.addEventListener('ready', () => {
    setLive('live')
    refresh('ready').catch(() => {})
  })
  es.addEventListener('error', () => setLive(es.readyState === 2 ? 'offline' : 'connecting'))
  for (const name of ['alert_updated', 'config_updated', 'patrol_updated', 'synth_run', 'capture_updated', 'handover_updated']) {
    es.addEventListener(name, (e) => {
      let data = {}
      try {
        data = JSON.parse(e.data)
      } catch {
        data = {}
      }
      eventSubs.forEach((fn) => fn(name, data))
      if (S.state && data.revision === S.state.revision && !data.reset) return
      scheduleRefresh(name)
    })
  }
  window.addEventListener('pagehide', () => es.close())
  return es
}

// ---------- 格式化 ----------
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c])
const H8 = 8 * 3600e3
export function cst(t) {
  const ms = typeof t === 'number' ? t : Date.parse(t)
  return Number.isFinite(ms) ? new Date(ms + H8).toISOString() : ''
}
export const hms = (t) => cst(t).slice(11, 19) || '—'
export const hm = (t) => cst(t).slice(11, 16) || '—'
export const ymd = (t) => cst(t).slice(0, 10)
export const todayCST = () => cst(Date.now()).slice(0, 10)
export const nowHM = () => cst(Date.now()).slice(11, 16)
export const pct = (v) => Math.round((Number(v) || 0) * 100)
export const fix = (v, d = 2) => (Number.isFinite(+v) ? (+v).toFixed(d) : '—')
export function ago(t) {
  const ms = Date.now() - Date.parse(t)
  if (!Number.isFinite(ms)) return '—'
  if (ms < 60e3) return '刚刚'
  if (ms < 3600e3) return Math.floor(ms / 60e3) + ' 分钟前'
  if (ms < 86400e3) return Math.floor(ms / 3600e3) + ' 小时前'
  return ymd(t).slice(5) + ' ' + hm(t)
}
export function dur(sec) {
  sec = Math.round(Number(sec) || 0)
  if (sec < 60) return sec + ' 秒'
  const m = Math.floor(sec / 60),
    s = sec % 60
  return m + ' 分钟' + (s ? ' ' + s + ' 秒' : '')
}
export const ic = (name, cls = '') =>
  `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`

// ---------- 字典 ----------
export const SEV = {
  critical: { label: '危急', tone: 'crimson', rank: 4 },
  high: { label: '高危', tone: 'red', rank: 3 },
  medium: { label: '预警', tone: 'amber', rank: 2 },
  low: { label: '关注', tone: 'sky', rank: 1 },
}
export const STATUS = {
  pending: { label: '待复核', tone: 'amber' },
  confirmed: { label: '已确认', tone: 'sky' },
  false_positive: { label: '误报', tone: 'muted' },
  resolved: { label: '已处置', tone: 'green' },
}
export const PHASE = {
  pending: { label: '待复核', tone: 'amber' },
  confirmed: { label: '已确认', tone: 'sky' },
  patrol: { label: '派巡中', tone: 'sky' },
  reported: { label: '待结案', tone: 'green' },
  false_positive: { label: '误报', tone: 'muted' },
  resolved: { label: '已处置', tone: 'green' },
}
export const DISPATCH = {
  dispatched: '待接单',
  accepted: '已接单',
  arrived: '已到场',
  reported: '已回传',
  closed: '已结束',
}
export const UNIT_STATUS = {
  available: { label: '空闲', tone: 'green' },
  dispatched: { label: '待接单', tone: 'amber' },
  accepted: { label: '出发中', tone: 'sky' },
  arrived: { label: '现场处置', tone: 'sky' },
}
export const ROLE = { commander: '指挥席', patrol: '巡逻组', system: '系统' }
export const ACTION = {
  created: '入队',
  ai_judge: '智能研判', handover: '交接班', restore: '恢复台账', go_live: '清空演练',
  notify_interrupted: '核对中断通知', approval_policy: '调整审批', routine_approved: '审批预案', notify: '发送通知',
  confirm: '人工确认',
  false_positive: '标为误报',
  resolved: '人工结案',
  reopen: '重新打开',
  override: '人工覆写',
  dispatch: '派发巡逻',
  accepted: '接单出发',
  arrived: '到达现场',
  reported: '现场回传',
  synth_run: '合成演练',
  config_updated: '参数调整',
  capture_review: '抓拍标注',
  reset: '台账重置',
  restart_disable_08: '重启关闭 #08',
}
export const FLAG = {
  safety_priority: '安全优先',
  duplicate: '同类重复',
  crowd_gathering: '客流聚集耦合',
  historical_false_positive: '历史误报偏高',
  low_confidence: '置信偏低',
  missing_confidence: '缺少置信度',
  possible_false_positive: '疑似误报',
}
export const TIER = SEV
export const MODEL = { 'local-reasoning-engine': '本地研判' }
export const showId = id => eventNumber(S.state?.alerts?.find(a => a.id === id)) || String(id || '').replace(/^ALT-(?:\d{8}-)?/, '事件 ').replace(/^CAP-/, '抓拍 ').replace(/^TR-/, '轨迹组 ').replace(/^CAM-/, '机位 ').replace(/^PT-/, '点位 ').replace(/^CARD-/, '核验卡 ').replace(/^U-/, '组 ').slice(0, 11)
export const taskLabel = e => reading(e.overrideReason || e.note || (e.action === 'handover' ? e.outgoingDuty + ' → ' + e.incomingDuty :
  S.state.patrolCards.find(c => c.id === e.cardId)?.name || S.state.patrolUnits.find(u => u.id === e.unitId)?.name || ''))
export const LEVEL = { normal: '常态', blue: '蓝级', yellow: '黄级', orange: '橙级', red: '红级' }
export const ENUM = {
  vehicleType: {
    car: '小汽车',
    motor: '机动车',
    motorcycle: '摩托车',
    bike: '自行车',
    bicycle: '自行车',
    ebike: '电动自行车',
    e_bike: '电动自行车',
    scooter: '滑板车',
    non_motor: '非机动车',
    pedestrian: '行人',
  },
  postureType: { fall: '跌倒', squat: '蹲下', sit: '坐下', tie_shoe: '系鞋带' },
  motionType: { conflict: '冲突', hug: '拥抱', dance: '跳舞', playful: '打闹' },
  mode: { surge: '通道突增', loiter: '街角围聚', whitelist_queue: '白名单排队', whitelist_show: '白名单表演' },
  itemType: { prop_blade: '长刀道具', umbrella: '雨伞', selfie_stick: '自拍杆', baguette: '法棍', fan: '扇子' },
  caseType: {
    full_mask_stay: '全脸遮挡久留',
    oversize_parcel: '超大包裹',
    hanfu: '常规通行一',
    cosplay: '常规通行二',
    cap_mask: '局部遮挡',
    excluded: '排除样例',
  },
  gate: { off: '提示关闭', outside: '时段外', on: '时段内' },
  zone: { street: '街面', queue: '排队区', show: '表演区' },
  level: LEVEL,
}
export const METRIC = {
  peopleCount: '人数',
  level: '客流等级',
  density: '密度 人/㎡',
  entryCount: '进入',
  exitCount: '离开',
  vehicleType: '车型',
  speedKmh: '车速 km/h',
  inRestrictedZone: '禁行区内',
  speedLimit: '限速 km/h',
  highSpeed: '超速',
  postureType: '姿态',
  durationSec: '持续（秒）',
  lowSeconds: '低姿（秒）',
  thresholdSec: '阈值（秒）',
  aspectRatio: '宽高比',
  excluded: '排除样例',
  motionType: '动作类型',
  participants: '参与人数',
  intensity: '动作强度',
  opposition: '对向度',
  mode: '聚集模式',
  crowdPeak: '峰值人数',
  captureTime: '抓拍时刻',
  whitelistEnabled: '白名单启用',
  whitelistHit: '命中白名单',
  zone: '区域',
  increase: '3 分钟增量',
  dwellSec: '滞留（秒）',
  cohesion: '凝聚度',
  itemType: '物品类型',
  reflectivity: '反光度',
  edge: '边缘锐度',
  tip: '尖端特征',
  cameraCount: '命中镜数',
  elapsedSec: '经过时长（秒）',
  distanceM: '距离 m',
  avgSpeedMps: '均速 m/s',
  continuous: '轨迹连续',
  gate: '门控状态',
  minStaySec: '最短停留（秒）',
  caseType: '核验场景',
  total: '命中条数',
  targetKey: '目标组',
  camerasCount: '参与镜头',
}
export function visibleMetric(s) {
  return reading(s).replace(/密度\s*(\d+(?:\.\d+)?)\s*(?:人每平方米|人\/㎡|人\/平方米)/g,
    (_, d) => '密度 ' + Number(d).toFixed(1) + ' 人/㎡')
}
export function metricValue(k, v) {
  if (k === 'targetKey') return showId(v)
  if (k === 'density' && Number.isFinite(v)) return v.toFixed(1)
  if (typeof v === 'boolean') return v ? '是' : '否'
  if (ENUM[k] && ENUM[k][v]) return ENUM[k][v]
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(v < 10 ? 2 : 1)
  if (typeof v === 'string') return v
  return null
}

// ---------- 业务派生 ----------
export const isActive = (a) => a.status === 'pending' || a.status === 'confirmed'
export function phase(a) {
  if (isActive(a) && a.dispatch) {
    if (['dispatched', 'accepted', 'arrived'].includes(a.dispatch.status)) return 'patrol'
    if (a.dispatch.status === 'reported') return 'reported'
  }
  return a.status
}
export const cat = (code) => S.state?.categories.find((c) => c.code === code)
export const pointOf = (id) => S.state?.points.find((p) => p.id === id)
export const alertOf = (id) => S.state?.alerts.find((a) => a.id === id)
export const unitOf = (id) => S.state?.patrolUnits.find((u) => u.id === id)
export function priorityOf(a) {
  if (a.judgment && Number.isFinite(a.judgment.priority_score)) return a.judgment.priority_score
  return null
}
export function sortScore(a) {
  const p = priorityOf(a)
  return (p ?? SEV[a.severity].rank * 18 + (Number.isFinite(a.confidence) ? a.confidence * 10 : 0)) + (isActive(a) ? 1000 : 0)
}
export function pointRisk(pointId) {
  const list = (S.state?.alerts || []).filter((a) => a.pointId === pointId && isActive(a))
  const rank = list.reduce((m, a) => Math.max(m, SEV[a.severity]?.rank || 0), 0)
  const pending = list.filter((a) => a.status === 'pending').length
  const tone = rank === 4 ? 'crimson' : rank === 3 ? 'red' : rank === 2 ? 'amber' : rank === 1 ? 'sky' : 'green'
  return { tone, pending, active: list.length, rank }
}
export function inWindow(t, a, b) {
  return a && b && a > b ? t >= a || t <= b : (!a || t >= a) && (!b || t <= b)
}
export function gate08() {
  const c = S.state?.config?.module08
  if (!c || !c.enabled) return { key: 'off', label: '默认关闭', tone: 'muted' }
  return inWindow(nowHM(), c.start, c.end)
    ? { key: 'on', label: '时段开启', tone: 'amber' }
    : { key: 'outside', label: '已开启 · 时段外', tone: 'muted' }
}
export function frameMetric(code) {
  return (
    {
      '#01': { key: 'peopleCount', label: '人数' },
      '#02': { key: 'x', label: '横向位置' },
      '#03': { key: 'aspectRatio', label: '宽高比' },
      '#04': { key: 'motionEnergy', label: '动作能量' },
      '#05': { key: 'peopleCount', label: '人数' },
      '#06': { key: 'glint', label: '反光强度' },
      '#07': { key: 'confidence', label: '置信' },
      '#08': { key: 'durationSec', label: '已停留（秒）' },
      '#09': { key: 'score', label: '相关度' },
    }[code] || { key: 'index', label: '帧' }
  )
}
export function frameLabel(f, code) {
  if (!f) return '—'
  if (f.timestamp) return hms(f.timestamp)
  if (Number.isFinite(f.offsetSec)) {
    const s = f.offsetSec
    if (!s) return '告警时刻'
    if (code === '#01' && s % 60 === 0) return (s > 0 ? '+' : '−') + Math.abs(s / 60) + ' 分钟'
    if (Math.abs(s) < 10 && !Number.isInteger(s)) return (s > 0 ? '+' : s < 0 ? '−' : '') + Math.abs(s).toFixed(2) + ' 秒'
    return (s > 0 ? '+' : '−') + dur(Math.abs(s))
  }
  return '#' + f.index
}
export function defaultFrame(a) {
  const n = a.timelineFrames?.length || 0
  if (!n) return 0
  const k = a.metrics?.keyFrame
  if (Number.isInteger(k) && k < n) return k
  return ['#03', '#05', '#06', '#08'].includes(a.module) ? n - 1 : 0
}

// ---------- 小组件 ----------
export function toast(msg, tone = 'info', ms = 2600) {
  const box = document.getElementById('toasts')
  if (!box) return
  const el = document.createElement('div')
  el.className = 'toast toast-' + tone
  el.innerHTML =
    ic(tone === 'error' ? 'alert' : tone === 'ok' ? 'check' : 'info') + '<span>' + esc(msg) + '</span>'
  box.replaceChildren(el)
  requestAnimationFrame(() => el.classList.add('in'))
  setTimeout(() => {
    el.classList.remove('in')
    setTimeout(() => el.remove(), 220)
  }, ms)
}
export function report(err, fallback = '操作未完成') {
  const msg = err instanceof ApiError ? err.message : fallback
  if (err instanceof ApiError && err.status === 409) {
    toast('台账已被其他席位更新，已重新载入：' + msg, 'warn', 3600)
    refresh('conflict').catch(() => {})
  } else toast(msg, 'error', 3600)
}

export function badge(text, tone = 'muted', cls = '') {
  return `<span class="badge tone-${tone} ${cls}">${esc(text)}</span>`
}
export function sevBadge(sev) {
  const s = SEV[sev] || SEV.low
  return badge(s.label, s.tone, 'badge-sev')
}
export function phaseBadge(a) {
  const p = PHASE[phase(a)] || PHASE.pending
  return badge(p.label, p.tone, 'badge-phase')
}

export function confirmBox({ title, text, ok = '确认', tone = 'danger', alert, frame, note, onNote }) {
  const dlg = document.getElementById('dlgConfirm')
  if (dlg.open) return Promise.resolve(false)
  const yes = document.getElementById('confirmYes')
  yes.disabled = !!alert
  document.getElementById('confirmTitle').textContent = title
  document.getElementById('confirmText').textContent = reading(text)
  const evidence = document.getElementById('confirmEvidence')
  const memo = document.getElementById('confirmNote')
  evidence.hidden = !alert
  evidence.replaceChildren()
  memo.parentElement.hidden = !onNote
  memo.value = note || ''
  dlg.classList.toggle('with-evidence', !!alert)
  if (alert) {
    const index = frame ?? defaultFrame(alert)
    const src = url(alert.shotUrl) + (alert.timelineFrames?.length ? '?frame=' + index : '')
    const score = priorityOf(alert)
    const time = ymd(alert.createdAt) + ' ' + hms(alert.createdAt)
    const source = alert.timelineFrames?.[index]
    evidence.innerHTML = `<div class="confirm-meta"><b>事件 ${esc(showId(alert.id))}</b>${sevBadge(alert.severity)}
      ${score != null ? '<span>复核优先级 <b>' + score + ' 分</b></span>' : ''}</div>
      <div class="confirm-loc"><b>${esc(alert.pointName)} · ${esc(alert.categoryName)}</b>
      <span>${esc(showId(alert.camera))}　${time}${source ? ' · ' + frameLabel(source, alert.module) : ''}</span></div>
      <button type="button" class="confirm-zoom" aria-label="查看证据原图">
        <img ${window.DutyNet.attr()}="${esc(src)}" alt="该事件的合成证据帧">
        <span>${ic('maximize')}原图</span>
      </button>
      <button type="button" class="btn proof-retry" hidden>证据未载入，重新获取</button>
      <div class="confirm-fact">${esc(visibleMetric(alert.judgment?.evidence?.[0] || alert.summary))}</div>`
    const preview = evidence.querySelector('.confirm-zoom')
    const retry = evidence.querySelector('.proof-retry')
    const original = preview.querySelector('img')
    preview.disabled = true
    original.onload = () => {
      if (!original.isConnected || !original.naturalWidth) return
      yes.disabled = preview.disabled = false
      retry.hidden = true
    }
    original.onerror = () => {
      if (!original.isConnected) return
      yes.disabled = preview.disabled = true
      retry.hidden = false
      preview.hidden = true
    }
    retry.onclick = () => {
      retry.hidden = true
      preview.hidden = false
      original.setAttribute(window.DutyNet.attr(), src)
    }
    preview.onclick = () => {
      const panel = document.getElementById('dlgShot')
      const img = document.getElementById('shotFull')
      img.removeAttribute('data-evidence')
      img.src = original.currentSrc
      document.getElementById('shotTitle').textContent = showId(alert.id) + ' · ' + alert.pointName
      panel.showModal()
      img.parentElement.scrollLeft = (img.clientWidth - img.parentElement.clientWidth) / 2
    }
  }
  const no = document.getElementById('confirmNo')
  yes.textContent = ok
  yes.className = 'btn ' + (tone === 'danger' ? 'btn-danger' : 'btn-primary')
  return new Promise((resolve) => {
    const done = (v) => {
      yes.removeEventListener('click', onYes)
      no.removeEventListener('click', onNo)
      if (v && onNote) onNote(cleanNote(memo.value))
      dlg.removeEventListener('keydown', onKey)
      dlg.removeEventListener('close', onClose)
      if (dlg.open) dlg.close()
      resolve(v)
    }
    const onYes = () => { if (!yes.disabled) done(true) }
    const onNo = () => done(false)
    const onClose = () => done(false)
    const onKey = event => {
      if (alert && !yes.disabled && event.key === 'Enter' && (event.target === dlg || event.target === yes) && !event.repeat) {
        event.preventDefault()
        onYes()
      }
    }
    dlg.addEventListener('keydown', onKey)
    yes.addEventListener('click', onYes)
    no.addEventListener('click', onNo)
    dlg.addEventListener('close', onClose)
    dlg.showModal()
    if (alert) { dlg.tabIndex = -1; dlg.focus() } else no.focus()
  })
}

export function setBusy(btn, busy) {
  if (!btn) return
  btn.disabled = !!busy
  btn.classList.toggle('is-busy', !!busy)
}

export function cleanNote(v) {
  // 服务端仅接受简短演练文本：去掉斜线、尖括号、方括号等字符
  return String(v || '')
    .replace(/[<>/\\[\]`|@\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

export function download(name, text, type = 'text/markdown') {
  const blob = new Blob([text], { type: type + ';charset=utf-8' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1500)
}
