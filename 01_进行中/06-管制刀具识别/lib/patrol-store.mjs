import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { networkInterfaces } from 'node:os'

const BOARD10_INGEST_URL = process.env.BOARD10_INGEST_URL || 'http://127.0.0.1:8810/api/alerts/ingest'

const STREET_POINTS = [
  '江城茶铺门口 · 1号岗',
  '春日书屋巷口 · 2号岗',
  '花与咖啡转角 · 3号岗',
  '老街小站通道 · 4号岗',
  '黎黄陂路中段 · 5号岗',
  '巴公房子南侧 · 6号岗',
]

export function pointForSample(id) {
  const n = Number(String(id || '').replace(/\D/g, '')) || 1
  return STREET_POINTS[(n - 1) % STREET_POINTS.length]
}

export function listLanUrls(port) {
  const out = []
  const ifaces = networkInterfaces()
  for (const list of Object.values(ifaces)) {
    for (const info of list || []) {
      if (info && info.family === 'IPv4' && !info.internal && info.address) {
        out.push('http://'+info.address + ':' + port + '/')
      }
    }
  }
  out.sort((a, b) => {
    const score = u => (u.includes('192.168.') ? 0 : u.includes('10.') ? 1 : 2)
    return score(a) - score(b)
  })
  return out
}

export function isAllowedHost(host) {
  if (!host || !/^([a-z0-9.-]+)(:\d{1,5})?$/i.test(host)) return false
  const h = host.replace(/:\d{1,5}$/, '')
  if (h === '127.0.0.1' || h === 'localhost') return true
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (!m) return false
  const parts = m.slice(1).map(Number)
  if (parts.some(n => n > 255)) return false
  const [a, b] = parts
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
}

export function buildPlainEvidence(result) {
  if (!result || !result.features) {
    return '画面未检出清晰连续轮廓，已放大中心区域供人工复核。'
  }
  const f = result.features
  const parts = []
  parts.push(f.metal >= 52 ? '表面呈冷灰金属光泽' : '金属冷光偏弱，需留意木质或织物')
  if (f.ratio >= 13) parts.push('整体呈细长杆状，需排查长柄伞、自拍杆或拐杖')
  else if (f.wide >= 65) parts.push('轮廓宽平直边，需核对厨具或卷筒物件')
  else if (f.tip >= 70) parts.push('前端明显收尖，需结合握持姿态核查实物')
  if (f.grip >= 45) parts.push('尾端可见暗色疑似握把分段')
  else parts.push('未见明显独立握把分段')
  if (result.wrist) parts.push('目标位于人员手部近邻区域')
  return parts.slice(0, 3).join('；') + '。'
}

export function normalizeOutcome(raw) {
  const s = String(raw || '').trim()
  if (s === 'false_alarm' || s === 'false' || s === 'umbrella_selfie_false_alarm' || /误报|长柄伞|自拍杆/.test(s)) {
    return {
      code: 'false_alarm',
      outcomeText: '实为长柄伞/自拍杆误报',
      status: 'false_alarm',
      statusText: '一线核查：实为长柄伞/自拍杆误报',
    }
  }
  if (s === 'stabilized' || s === 'controlled' || s === 'checked' || /稳控|已核查/.test(s)) {
    return {
      code: 'stabilized',
      outcomeText: '已核查稳控',
      status: 'stabilized',
      statusText: '一线核查：已核查稳控',
    }
  }
  return null
}

export async function pushToBoard10(payload) {
  const targetUrl = process.env.BOARD10_INGEST_URL || BOARD10_INGEST_URL
  try {
    if (!payload || !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//.test(targetUrl)) return {ok:false, skipped:true}
    const res = await fetch(targetUrl, {
      redirect:'error',
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(500),
    })
    const data = await res.json().catch(()=>null)
    return { ok: res.ok && data?.ok === true, status: res.status,boardAlertId:data?.alert?.id||null }
  } catch {
    return { ok: false, skipped: true }
  }
}

export function createDispatchStore(dir) {
  const ledger = join(dir, 'dispatches.jsonl')
  const byId = new Map()
  const order = []
  const sceneMemory = new Map()

  if (existsSync(ledger)) {
    const lines = readFileSync(ledger, 'utf8').split('\n').filter(Boolean)
    for (const line of lines) {
      const evt = JSON.parse(line)
      if (evt.kind === 'dispatch' && evt.item?.id) {
        byId.set(evt.item.id, evt.item)
        if (!order.includes(evt.item.id)) order.push(evt.item.id)
      } else if (evt.kind === 'report' && evt.dispatchId && byId.has(evt.dispatchId)) {
        const d = byId.get(evt.dispatchId)
        d.reports = d.reports || []
        d.reports.push(evt.report)
        d.status = evt.status
        d.statusText = evt.statusText
        d.updatedAt = evt.report.time
      }
    }
  }

  function list() {
    return order.slice().reverse().map(id => {
      const item = byId.get(id)
      return {
        ...item,
        sceneDataUrl: sceneMemory.get(id) || null,
      }
    })
  }

  function get(id) {
    const item = byId.get(id)
    if (!item) return null
    return { ...item, sceneDataUrl: sceneMemory.get(id) || null }
  }

  function findLatestByRef(ref) {
    for (let i = order.length - 1; i >= 0; i--) {
      const item = byId.get(order[i])
      if (item && item.ref === ref) return get(item.id)
    }
    return null
  }

  function add({ ref, label, group, point, result, threshold, notice, note, operator, sceneDataUrl }) {
    const now = Date.now()
    const id = 'D-' + randomUUID().slice(0, 8)
    const item = {
      id,
      ref,
      label: String(label || '现场换图目标').slice(0, 32),
      group: group || 'upload',
      point: String(point || pointForSample(ref)).slice(0, 40),
      confidence: result.confidence,
      threshold,
      notice,
      box: result.box,
      width: result.width,
      height: result.height,
      detail: result.detail,
      sceneUrl: /^s\d\d$/.test(ref) ? '/samples/' + ref + '.png' : null,
      evidenceText: buildPlainEvidence(result),
      wrist: !!result.wrist,
      salient: !!result.salient,
      operator: String(operator || '指挥席-01').slice(0, 24),
      note: String(note || '').slice(0, 120),
      status: 'dispatched',
      statusText: '已下发街面核查 · 待一线回传',
      dispatchedAt: now,
      updatedAt: now,
      reports: [],
    }
    mkdirSync(dir, { recursive: true })
    appendFileSync(ledger, JSON.stringify({ kind: 'dispatch', item }) + '\n', { mode: 0o600 })
    byId.set(id, item)
    order.push(id)
    if (typeof sceneDataUrl === 'string' && sceneDataUrl.startsWith('data:image/png;base64,') && sceneDataUrl.length < 3000000) {
      sceneMemory.set(id, sceneDataUrl)
    }
    return get(id)
  }

  function addReport(dispatchId, { outcome, note = '', unit = '街面巡逻岗' }) {
    const norm = normalizeOutcome(outcome)
    if (!norm) return { error: '无效核查结果，仅支持「实为长柄伞/自拍杆误报」或「已核查稳控」', statusCode: 400 }
    const d = byId.get(dispatchId)
    if (!d) return { error: '未找到对应的核查下发单', statusCode: 404 }
    if (d.status !== 'dispatched') return {error:'该派单已回传，不能重复提交',statusCode:409}
    const report = {
      id: 'R-' + randomUUID().slice(0, 8),
      code: norm.code,
      outcomeText: norm.outcomeText,
      note: String(note || '').trim().slice(0, 160),
      unit: String(unit || '街面巡逻岗').trim().slice(0, 24) || '街面巡逻岗',
      time: Date.now(),
    }
    mkdirSync(dir, { recursive: true })
    appendFileSync(ledger, JSON.stringify({
      kind: 'report',
      dispatchId,
      status: norm.status,
      statusText: norm.statusText,
      report,
    }) + '\n', { mode: 0o600 })
    d.reports = d.reports || []
    d.reports.push(report)
    d.status = norm.status
    d.statusText = norm.statusText
    d.updatedAt = report.time
    return { dispatch: get(dispatchId), report }
  }

  function counts() {
    let active = 0
    for (const id of order) {
      if (byId.get(id)?.status === 'dispatched') active++
    }
    return { total: order.length, active }
  }

  return { list, get, findLatestByRef, add, addReport, counts }
}
