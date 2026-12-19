import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { createEnterpriseKit, toCsv } from './lib/enterprise-kit.mjs'
import { createStore, dutyCode } from './lib/store.mjs'
import { listScenarios } from './lib/synth-engine.mjs'
import { searchCaptures, traceByAppearance, exportClues, examples } from './lib/trace-search.mjs'
import { judgeAlert, triageQueue, judgeScenarioResult, suggestFilter } from './lib/ai-judge.mjs'
import { eventNumber } from './public/labels.mjs'
import { startStreetVideo, getStreetVideoJob, fetchStreetVideoMedia } from './lib/street-video.mjs'
import { generateStreet } from './lib/street-image.mjs'
import { renderShotSvg } from './lib/shot-svg.mjs'
import { inspect, safeText, manual, fail, keys, object, uploadError, one, num, category, point } from './lib/core.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const suite = JSON.parse(fs.readFileSync(path.join(here, 'suite.json')))
if (suite.syntheticOnly !== true) throw Error('指挥平台仅允许合成模式')
const pkg = JSON.parse(fs.readFileSync(path.join(here, 'package.json')))
const CSP =
  "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'self'"
const mime = {
  '.mp4': 'video/mp4',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
}
function send(res, data, type = 'application/json', status = 200) {
  res.writeHead(status, { 'Content-Type': type + '; charset=utf-8' })
  res.end(type === 'application/json' && !Buffer.isBuffer(data) ? JSON.stringify(data) : data)
}
function bodyOf(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let length = 0
    req.on('error', reject)
    req.on('data', (chunk) => {
      length += chunk.length
      if (length > 64 * 1024) {
        reject(Object.assign(new Error(uploadError + '，请求上限 64 KiB'), { status: 400 }))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (length > 64 * 1024) return
      try {
        const raw = Buffer.concat(chunks)
        const value = length ? JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) : {}
        inspect(value)
        resolve({ body: object(value), raw })
      } catch (e) {
        reject(
          e.status ? e : Object.assign(new Error('仅接受合成演练 JSON，禁止上传图片或文件'), { status: 400 }),
        )
      }
    })
  })
}
function route(req) {
  const raw = req.url.split('?')[0]
  if (!/^\/(?!\/)/.test(raw) || raw.includes('\\') || /%2f|%5c|%00/i.test(raw)) fail('路径无效')
  let pathname
  try {
    pathname = decodeURIComponent(raw)
  } catch {
    fail('路径编码无效')
  }
  if (pathname.split('/').some((k) => k.startsWith('.'))) fail('路径无效')
  return pathname.replace(/^\/saig26\/(?:suite\/T01|run\/(?:0[1-9]|10))(?:\/~[\w-]+)?(?=\/|$)/, '') || '/'
}
function staticFile(req, res, dir, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1)
  const type = mime[path.extname(relative)]
  const file = path.resolve(dir, relative)
  if (
    !type ||
    !file.startsWith(dir + path.sep) ||
    !fs.existsSync(file) ||
    !fs.realpathSync(file).startsWith(dir + path.sep) ||
    !fs.statSync(file).isFile()
  )
    fail('资源不存在', 404)
  const { size } = fs.statSync(file)
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes' }
  let start = 0, end = size - 1
  const range = req.headers.range
  if (range !== undefined) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range)
    if (match) {
      start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
      if (match[1] && match[2]) end = Math.min(end, Number(match[2]))
    }
    if (!match || start > end) {
      res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + size, 'Content-Length': 0 })
      return res.end()
    }
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size
  }
  res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 })
  if (req.method === 'HEAD' || !size) return res.end()
  const stream = fs.createReadStream(file, { start, end })
  res.once('close', () => stream.destroy())
  stream.on('error', () => res.destroy()).pipe(res)
}
const find = (rows, id) => rows.find((r) => r.id === id) ?? fail('未找到指定记录', 404)
function filterAlerts(rows, query) {
  keys(query, ['module', 'status', 'pointId', 'severity'])
  if (query.module) category(query.module)
  if (query.pointId) point(query.pointId)
  if (query.status) one(query.status, ['pending', 'confirmed', 'resolved', 'false_positive'])
  if (query.severity) one(query.severity, ['low', 'medium', 'high', 'critical'])
  return rows.filter((a) => Object.entries(query).every(([k, v]) => a[k] === v))
}
const commander = ['commander']
const webhookPath = '/api/integrations/alert-webhook'
function verifySignature(req, raw, secret) {
  const signature = req.headers['x-signature-256']
  if (!secret && signature === undefined) return
  const hex = /^(?:sha256=)?([a-f0-9]{64})$/i.exec(signature ?? '')?.[1]
  if (!secret || !hex || !timingSafeEqual(Buffer.from(hex, 'hex'), createHmac('sha256', secret).update(raw).digest()))
    fail('告警签名无效', 401)
}
function externalAlert(store, body) {
  const { sourceSystem, module, pointId, severity, summary, metrics } = keys(body,
    ['sourceSystem', 'module', 'pointId', 'severity', 'summary', 'metrics', 'eventId', 'syntheticOnly'])
  if (Object.hasOwn(body, 'syntheticOnly') && body.syntheticOnly !== true) fail('只接受合成事件')
  if (body.eventId !== undefined && (typeof body.eventId !== 'string' || !/^[\w.-]{1,72}$/.test(body.eventId))) fail('事件编号无效')
  const source = safeText(sourceSystem, 48)
  if (!/^[a-z0-9_.-]+$/i.test(source)) fail('请使用来源系统代号')
  const cat = category(module)
  point(pointId)
  one(severity, ['low', 'medium', 'high', 'critical'])
  safeText(summary)
  const allowed = Object.keys(cat.params).filter(k => !['thresholds', 'whitelistEnabled'].includes(k))
  if (module === '#05') allowed.push('captureTime')
  keys(metrics, allowed)
  if (Object.values(metrics).some(v => v == null || typeof v === 'object')) fail('请提供合成标量指标')
  if (!Object.keys(metrics).length) fail('请提供合成观测值', 422)
  const event = { module, pointId, severity, metrics }
  // Sensitive modules retain their locally generated description and time gates.
  if (!['#07', '#08', '#09'].includes(module)) event.summary = summary
  return store.ingest(event, source)
}
const alertColumns = ['id', 'createdAt', 'updatedAt', 'sourceSystem', 'module', 'pointId', 'severity',
  'status', 'summary', 'unitId', 'patrolStatus', 'syntheticOnly']
const auditColumns = ['seq', 'at', 'role', 'action', 'alertId', 'captureId', 'module', 'pointId',
  'unitId', 'note', 'outgoingDuty', 'incomingDuty', 'shiftWindow', 'unresolvedCount', 'notes', 'previousHash', 'hash']
function csv(res, filename, columns, rows) {
  res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"')
  send(res, toCsv(columns, rows), 'text/csv')
}
export function createServerApp({ dataDir, publicDir = path.join(here, 'public') } = {}) {
  const store = createStore({ dataDir })
  const dir = fs.realpathSync(publicDir)
  const streams = new Map()
  // Two commander screens may ask to rank the same snapshot when they open together.
  const rankings = new WeakMap()
  const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')
  // The kit owns authentication; its logout list is process-local. Remember only
  // ended ticket digests across restarts, outside the exportable incident ledger.
  const endedFile = path.join(store.dataDir, 'ended-sessions.json')
  const ended = new Map(fs.existsSync(endedFile) ? JSON.parse(fs.readFileSync(endedFile, 'utf8')) : [])
  function checkLogout(req, logout) {
    const ticket = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization || '')?.[1] ??
      req.headers.cookie?.split(/;\s*/).find(v => v.startsWith('saig_ent_' + suite.id + '='))?.split('=')[1]
    if (!ticket) return
    const key = digest(ticket)
    if (ended.has(key)) {
      delete req.headers.authorization
      delete req.headers.cookie
      return
    }
    if (!logout) return
    const { staff } = enterpriseKit.getSession(req)
    if (!staff || ticket === process.env.ENTERPRISE_API_TOKEN) return
    const now = Date.now()
    // One day covers the kit's 12-hour lifetime. Never store the credential itself.
    for (const [k, until] of ended) if (until <= now) ended.delete(k)
    ended.set(key, now + 86400000)
    try {
      fs.writeFileSync(endedFile + '.tmp', JSON.stringify([...ended]), { mode:0o600, flush:true })
      fs.renameSync(endedFile + '.tmp', endedFile)
    } catch {
      ended.delete(key)
      fail('注销未保存，请检查台账目录后重试', 503)
    }
  }
  const restricted = (req) => {
    const user = enterpriseKit.getSession(req)
    return user.commercialMode && user.staff?.role === 'patrol' ? user.staff : null
  }
  const assigned = (staff, a) => !staff || !!a?.dispatch && a.dispatch.unitId === staff.id
  const brief = a => {
    const { id, module, categoryName, severity, pointName, pointId, camera, status, createdAt, updatedAt, summary, shotUrl, dispatch } = a
    return { id, eventNo: eventNumber(a), module, categoryName, severity, pointName, pointId, camera, status, createdAt, updatedAt, summary, shotUrl, dispatch, ...manual }
  }
  const publicState = (state, staff) => {
    const { receipts, ...view } = state
    if (!staff) return { ...view, suite, examples, revision: state.auditLog.length }
    const units = state.patrolUnits.filter(u => u.id === staff.id)
    if (!units.length) fail('当前巡逻岗未绑定巡逻组，请联系指挥席', 403)
    return { suite, patrolUnits: units, patrolCards: state.patrolCards, categories: state.categories,
      alerts: state.alerts.filter(a => assigned(staff, a)).map(brief), revision: state.auditLog.length }
  }
  function broadcast(event, payload) {
    const data =
      'event: ' +
      event +
      '\ndata: ' +
      JSON.stringify({ ...payload, revision: store.state.auditLog.length }) +
      '\n\n'
    for (const [res, req] of streams) {
      const session = enterpriseKit.getSession(req)
      if (session.commercialMode && !session.authenticated) { res.end(); streams.delete(res); continue }
      const staff = restricted(req)
      if (staff && !payload.reset && !assigned(staff, store.state.alerts.find(a => a.id === payload.alertId))) continue
      if (res.writableLength > 262144) {
        res.destroy()
        streams.delete(res)
      } else res.write(data)
    }
  }
  function refresh() {
    for (const event of ['alert_updated', 'config_updated', 'patrol_updated', 'capture_updated', 'handover_updated'])
      broadcast(event, { reset: true })
  }
  const enterpriseKit = createEnterpriseKit({
    appId: suite.id, appTitle: suite.title, roles: suite.roles, adminRoles: commander, syntheticOnly: true,
    dataDir: store.dataDir, port: 8901, deploymentDir: here, webhookEvents: ['alert_updated'],
    getBackupPayload: store.getBackupPayload,
    onGoLiveReset(options) {
      store.goLive(options)
      refresh()
    },
    applyRestorePayload(data) {
      store.applyRestorePayload(data)
      refresh()
    },
  })
  function stream(req, res) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.write('retry: 1500\nevent: ready\ndata: {"ok":true}\n\n')
    streams.set(res, req)
    const heartbeat = setInterval(() => res.write(': keepalive\n\n'), 15000)
    heartbeat.unref()
    res.on('close', () => {
      clearInterval(heartbeat)
      streams.delete(res)
    })
  }
  // A board update is always local. External delivery requires an explicitly configured destination.
  async function progress(alert, enrich = true) {
    const { id: alertId, module, pointId, severity, sourceSystem } = alert
    if (enrich && process.env.SAIG_AI_SOCKET && process.env.SAIG_AI_OFFLINE !== '1') {
      const snapshot = store.state
      const row = await judgeAlert(alert, snapshot)
      if (store.state === snapshot) store.judgments(snapshot, row, alertId)
    }
    let current = store.state.alerts.find(x => x.id === alertId)
    if (!current) fail('台账刚刚变更，请刷新', 409)
    if (current.workflow?.notification === 'queued' && current.status === 'pending') {
      const logs = await enterpriseKit.dispatchWebhook('alert_updated', {
        title: '合成演练 · ' + (severity === 'critical' ? '危急' : '高危') + ' · ' + current.pointName,
        summary: current.summary, severity, payload: { alertId, module, pointId, sourceSystem, idempotencyKey: alertId, ...manual },
      }).catch(() => [{ ok: false }])
      current = store.delivered(alertId, logs)
    }
    broadcast('alert_updated', { alertId, module, pointId, severity })
    return current
  }
  async function handle(req, res) {
    const method = req.method
    const content = req.headers['content-type'] || ''
    if (/multipart\/|image\//i.test(content)) fail(uploadError)
    const write = !['GET', 'HEAD'].includes(method)
    if (write && req.headers['sec-fetch-site'] === 'cross-site') fail('禁止跨站写入', 403)
    if (write && content && !/^application\/json(?:\s*;|$)/i.test(content)) fail(uploadError)
    const { body, raw } = write ? await bodyOf(req) : { body: {} }
    const pathname = route(req)
    const url = new URL(req.url, 'http://localhost')
    const q = Object.fromEntries(url.searchParams)
    const job = /^\/api\/street\/video\/jobs\/([a-f0-9]{16,32})$/.exec(pathname)
    const media = /^\/api\/street\/video\/jobs\/([a-f0-9]{16,32})\/media$/.exec(pathname)
    // Only the bounded hex ticket on a video read may resemble encoded media.
    if (!write && (job || media) && /^[a-f0-9]{16,64}$/.test(q.token)) {
      const { token, ...other } = q
      inspect(other)
    } else inspect(q)
    if (pathname.startsWith('/api/')) checkLogout(req, method === 'POST' && pathname === '/api/enterprise/logout')
    if (pathname.startsWith('/api/enterprise/')) {
      if (pathname === '/api/enterprise/config' && method === 'PUT' &&
          (Object.hasOwn(body, 'syntheticOnly') || Object.hasOwn(body.config ?? {}, 'syntheticOnly')))
        fail('仅合成模式不可修改')
      if (pathname === '/api/enterprise/webhooks' && method === 'POST' && body.channelLabel) {
        body.name = safeText(body.channelLabel, 48)
        delete body.channelLabel
      }
      if (pathname === '/api/enterprise/restore' && body.localBackup === 'latest.json' && body.expectedHash) {
        const file = path.join(store.dataDir, 'backups', 'latest.json')
        if (!enterpriseKit.enforceRole(req, res, commander).allowed) return
        const saved = fs.existsSync(file) && JSON.parse(fs.readFileSync(file, 'utf8'))
        if (!saved || saved.sha256 !== body.expectedHash || saved.mac !== body.mac)
          fail('请选择本机最近一次导出的完整备份', 409)
      }
      if (pathname === '/api/enterprise/staff' && method === 'POST') {
        if (body.dutyCode !== undefined) body.dutyCode = dutyCode(body.dutyCode)
        if (body.id !== undefined) dutyCode(body.id)
        if (body.role === 'commander' && store.state.patrolUnits.some(u => u.id === body.id)) fail('巡逻组编号仅供巡逻岗绑定', 422)
        if (body.role === 'patrol' && !store.state.patrolUnits.some(u => u.id === body.id))
          fail('请选择有效的巡逻组编号', 422)
      }
      const done = await enterpriseKit.handleRequest(req, res, pathname, url, { readJson: () => body })
      if (write && res.statusCode === 200 && /\/(lock-mode|logout|staff)(\/|$)/.test(pathname)) {
        for (const [stream, client] of streams) {
          const session = enterpriseKit.getSession(client)
          if (session.commercialMode && !session.authenticated) {
            stream.write('event: session_changed\ndata: {}\n\n')
            stream.end()
            streams.delete(stream)
          }
        }
      }
      return done
    }
    const webhook = method === 'POST' && pathname === webhookPath
    const session = enterpriseKit.getSession(req)
    const staff = restricted(req)
    const patrolWrite = method === 'POST' && /^\/api\/alerts\/[\w-]+\/patrol-report$/.test(pathname)
    if (webhook) {
      if (!/^application\/json(?:\s*;|$)/i.test(content)) fail('接入仅接受合成事件', 415)
      const secret = enterpriseKit.ingestSecret()
      if (session.commercialMode && !secret) fail('请先配置事件验签', 401)
      verifySignature(req, raw, secret)
    } else if (pathname.startsWith('/api/') && pathname !== '/api/health') {
      const shared = method === 'GET' && /^\/api\/(state|events|alerts(?:\/[\w-]+)?|shot\/[\w-]+\.svg)$/.test(pathname)
      if (!enterpriseKit.enforceRole(req, res, shared ? suite.roles : patrolWrite ? ['patrol'] : commander).allowed) return
      if (staff && patrolWrite && staff.id !== body.unitId) fail('仅能处理本组任务', 403)
    }
    if (!write && !pathname.startsWith('/api/')) return staticFile(req, res, dir, pathname)
    if (method === 'POST' && pathname === '/api/street/video/generate') {
      if (!enterpriseKit.enforceRole(req, res, commander).allowed) return
      const job = await startStreetVideo(body, req.headers['x-byok-key'])
      return send(res, job, 'application/json', 202)
    }
    const token = q.token || req.headers['x-byok-token']
    if (method === 'GET' && job) return send(res, await getStreetVideoJob(job[1], token))
    if (!write && media) {
      const result = await fetchStreetVideoMedia(media[1], token, req.headers.range)
      res.writeHead(result.status, result.headers)
      return res.end(method === 'HEAD' ? undefined : result.body)
    }
    const state = store.state
    const json = (v) => send(res, { ok: true, ...manual, ...v })
    const key = (webhook && body.eventId) || req.headers['idempotency-key']
    let stamp
    if (write && key !== undefined) {
      if (typeof key !== 'string' || !/^[\w.:-]{1,96}$/.test(key)) fail('提交编号无效')
      const scope = webhook ? body.sourceSystem : session.staff?.id || 'demo'
      stamp = { hash: digest([scope, method, pathname, key]), sha256: digest(body) }
      const receipt = state.receipts.find(r => r.hash === stamp.hash)
      if (receipt) {
        if (receipt.sha256 !== stamp.sha256) fail('同一提交编号不能更换内容', 409)
        if (pathname === '/api/reset') return json({ replayed: true, state: publicState(state, null) })
        const alert = state.alerts.find(a => a.id === receipt.ref || a.id === state.synthHistory.find(r => r.id === receipt.ref)?.alertId)
        if (staff && !assigned(staff, alert)) fail('仅能处理本组任务', 403)
        const run = state.synthHistory.find(r => r.id === receipt.ref)
        const replay = run ? { ...run, runId: run.id, alertId: run.alertId, dataUrl: alert?.shotUrl } : {}
        return json({ ...replay, replayed: true, alert: staff ? brief(alert) : alert,
          handover: state.handovers.find(h => h.id === receipt.ref), capture: state.captures.find(c => c.id === receipt.ref),
          ...(staff || webhook ? {} : { automation: state.automation, config: state.config, patrolUnits: state.patrolUnits }) })
      }
    }
    const commit = writeFn => store.once(stamp, writeFn)
    const markdown = (v) => send(res, v, 'text/markdown')
    if (method === 'GET') {
      if (pathname === '/api/health')
        return json({
          suite: suite.id,
          service: pkg.name,
          version: pkg.version,
          aiSocket: Boolean(process.env.SAIG_AI_SOCKET),
        })
      if (pathname === '/api/audit/verify') return json(store.verify())
      if (pathname === '/api/shifts/handover') return json({ handovers: state.handovers })
      if (pathname === '/api/export/alerts.csv')
        return csv(res, 'alerts.csv', alertColumns, filterAlerts(state.alerts, q).map(a => ({
          ...a, syntheticOnly: true, unitId: a.dispatch?.unitId, patrolStatus: a.dispatch?.status,
        })))
      if (pathname === '/api/export/audit.csv') return csv(res, 'audit.csv', auditColumns, state.auditLog)
      if (pathname === '/api/events') return stream(req, res)
      if (pathname === '/api/state')
        return json(publicState(state, staff))
      if (pathname === '/api/alerts') {
        const alerts = filterAlerts(staff ? state.alerts.filter(a => assigned(staff, a)).map(brief) : state.alerts, q)
        return json({ alerts, total: alerts.length })
      }
      if (pathname === '/api/synth/scenarios')
        return json({ scenarios: listScenarios(), examples, config: state.config, points: state.points })
      if (pathname === '/api/captures') {
        const result = searchCaptures(q, state.captures)
        return json({ captures: result.rankedResults, total: result.total, examples })
      }
      if (pathname === '/api/report') {
        keys(q, ['day', 'format'])
        const report = store.buildReport(q.day)
        return one(q.format ?? 'json', ['md', 'json']) === 'md' ? markdown(report.markdown) : json(report)
      }
      const detail = pathname.match(/^\/api\/alerts\/([\w-]+)$/)
      if (detail) {
        const alert = find(state.alerts, detail[1])
        if (!assigned(staff, alert)) fail('仅能查看本组任务', 403)
        return json({ alert: staff ? brief(alert) : alert })
      }
      const shot = pathname.match(/^\/api\/shot\/([\w-]+)\.svg$/)
      if (shot) {
        keys(q, ['frame'])
        const record = find([...state.alerts, ...state.captures], shot[1])
        if (!assigned(staff, record)) fail('仅能查看本组画面', 403)
        const frame =
          q.frame === undefined
            ? undefined
            : num(Number(q.frame), 0, (record.timelineFrames?.length ?? 0) - 1, true)
        return send(res, renderShotSvg(record, frame), 'image/svg+xml')
      }
    }
    if (method === 'POST') {
      if (pathname === webhookPath) {
        const alert = commit(() => externalAlert(store, body))
        return json({ alert: await progress(alert) })
      }
      if (pathname === '/api/shifts/handover') {
        const handover = commit(() => store.handover(body))
        broadcast('handover_updated', { id: handover.id })
        return json({ handover })
      }
      if (pathname === '/api/trace') return json(traceByAppearance(body, state.captures))
      if (pathname === '/api/search' || pathname === '/api/search/export') {
        const result = searchCaptures(body, state.captures)
        if (pathname === '/api/search') return json(result)
        const md = exportClues(result.exportData)
        return one(body.format ?? q.format ?? 'json', ['md', 'json']) === 'md'
          ? markdown(md)
          : json({ ...result.exportData, markdown: md, total: result.total })
      }
      if (pathname === '/api/street/generate') {
        const result = await generateStreet(body)
        if (!enterpriseKit.enforceRole(req, res, commander).allowed) return
        return json(result)
      }
      if (pathname === '/api/synth/run') {
        const result = commit(() => store.run(body))
        broadcast('synth_run', {
          module: result.module,
          runId: result.runId,
          alertId: result.alertId,
          triggered: result.triggered,
        })
        if (result.alert) result.alert = await progress(result.alert)
        return json(result)
      }
      if (pathname === '/api/alerts/ingest') {
        const alert = commit(() => store.ingest(body))
        return json({ alert: await progress(alert) })
      }
      const action = pathname.match(/^\/api\/alerts\/([\w-]+)\/(review|override|dispatch|patrol-report|approve)$/)
      if (action) {
        const [, id, verb] = action
        const current = find(state.alerts, id)
        if (staff && !assigned(staff, current)) fail('仅能处理本组任务', 403)
        if (verb === 'dispatch' && (session.commercialMode || stamp || state.automation.requireApproval) &&
            current.status !== 'confirmed') fail('请先人工复核确认', 409)
        const alert = commit(() => store[verb === 'patrol-report' ? 'patrolReport' : verb](id, body))
        if (verb === 'approve') return json({ alert: await progress(alert, false) })
        broadcast('alert_updated', { alertId: id, action: verb })
        if (alert.dispatch) broadcast('patrol_updated', { alertId: id, unitId: alert.dispatch.unitId })
        return json(staff ? { alert: brief(alert), patrolUnits: store.state.patrolUnits.filter(u => u.id === staff.id) } : { alert, patrolUnits: store.state.patrolUnits })
      }
      if (pathname === '/api/ai/filter') {
        keys(body, ['question'])
        const filter = await suggestFilter(body.question, state.config)
        if (!enterpriseKit.enforceRole(req, res, commander).allowed) return
        return json({ filter })
      }
      if (pathname === '/api/ai/judge') {
        keys(body, ['alertId', 'queue', 'mode', 'scenario'])
        const queue = body.queue === true || body.mode === 'queue'
        if (Number(queue) + Number(body.alertId != null) + Number(body.scenario != null) !== 1)
          fail('请选择单条提示、队列或演练指标')
        if (body.scenario) return json(await judgeScenarioResult(object(body.scenario), state))
        if (queue && !rankings.has(state)) rankings.set(state, { pending: triageQueue(state) })
        const batch = queue && rankings.get(state)
        try {
          const decision = batch
            ? await batch.pending
            : await judgeAlert(find(state.alerts, body.alertId), state)
          if (!enterpriseKit.enforceRole(req, res, commander).allowed) return
          if (batch?.committed) {
            if (batch.committed !== store.state) fail('复核记录已更新，请刷新后重试', 409)
            return json(decision)
          }
          store.judgments(state, decision, body.alertId)
          if (batch) batch.committed = store.state
          broadcast('alert_updated', { alertId: body.alertId, queue })
          return json(decision)
        } finally {
          if (batch) rankings.delete(state)
        }
      }
      if (pathname === '/api/reset') {
        keys(body, [])
        const next = commit(() => store.reset())
        refresh()
        return json({ state: publicState(next, null) })
      }
    }
    if (method === 'PUT' && pathname === '/api/config/automation') {
      const automation = commit(() => store.policy(body))
      broadcast('config_updated', { automation })
      return json({ automation })
    }
    const config = pathname.match(/^\/api\/config\/(01|02|05|08)$/)
    if (method === 'PUT' && config) {
      const result = commit(() => store.configure(config[1], body))
      broadcast('config_updated', { module: config[1] })
      return json({ config: result })
    }
    const capture = pathname.match(/^\/api\/captures\/([\w-]+)\/review$/)
    if (method === 'PATCH' && capture) {
      const result = commit(() => store.reviewCapture(capture[1], body))
      broadcast('capture_updated', { captureId: result.id })
      return json({ capture: result })
    }
    fail('接口不存在', 404)
  }
  const server = http.createServer({ requestTimeout: 15000, headersTimeout: 10000 }, (req, res) => {
    res.setHeader('Content-Security-Policy', CSP)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    handle(req, res).catch((e) => {
      req.resume()
      if (res.headersSent) return res.destroy()
      send(
        res,
        { ok: false, syntheticOnly: true, error: e.status ? e.message : '服务暂不可用，请检查本地台账' },
        'application/json',
        e.status || 500,
      )
    })
  })
  server.server = server
  server.store = store
  return server
}
if (process.argv[1] && fs.existsSync(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createServerApp().listen(Number(process.env.PORT || 8901), process.env.HOST || '127.0.0.1')
}
