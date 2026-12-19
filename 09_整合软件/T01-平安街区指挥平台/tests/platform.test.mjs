import { batch, dbPath } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { setup, pair, temp } from './http.mjs'
import { seed } from '../lib/core.mjs'
import { createStore } from '../lib/store.mjs'
import { judgeAlert } from '../lib/ai-judge.mjs'
import { runSyntheticScenario as run } from '../lib/synth-engine.mjs'
import { traceByAppearance } from '../lib/trace-search.mjs'

function manual(x) {
  assert.equal(x.needs_human_review, true)
  assert.equal(x.auto_executed, false)
  assert.equal(x.syntheticOnly, true)
}
test('入口、元数据、房间代理、健康与状态', async (t) => {
  const { get, request } = await setup(t)
  const prefix = '/saig26/suite/T01/~demo/'
  const headers = { host: 'localhost:49011', origin: 'http://localhost:49011' }
  assert.match(await get('/'), /江岸平安街区/)
  assert.match(await get(prefix), /智巡/)
  assert.match(await get(prefix + 'qr.js'), /SAIG_QR_SVG/)
  const health = await get(prefix + 'api/health', 200, headers)
  assert.equal(health.suite, 'T01')
  assert.equal(health.version, '1.0.0')
  const state = await get('/api/state')
  assert.deepEqual(state.suite, JSON.parse(fs.readFileSync(new URL('../suite.json', import.meta.url))))
  assert.deepEqual(
    [
      state.points.length,
      state.categories.length,
      state.alerts.length,
      state.captures.length,
      state.patrolUnits.length,
    ],
    [9, 9, 18, 48, 3],
  )
  assert.equal(new Set(state.alerts.map((a) => a.module)).size, 9)
  assert.equal(new Set(state.alerts.map((a) => a.pointId)).size, 9)
  const { alerts } = await get('/api/alerts?module=%2301&status=pending')
  assert.ok(alerts.length && alerts.every((a) => a.module === '#01' && a.status === 'pending'))
  assert.deepEqual((await get('/api/alerts/' + alerts[0].id)).alert, alerts[0])
  await get('/api/alerts/unknown', 404)
  await get('/api/shot/unknown.svg', 404)
  const r = await request('GET', '/api/health')
  r.resume()
  assert.equal(r.headers['x-frame-options'], 'SAMEORIGIN')
})
test('九类场景在 HTTP 层生成可复现的高清抓拍、帧序列和检测框', async (t) => {
  const { get, post } = await setup(t)
  const { scenarios } = await get('/api/synth/scenarios')
  assert.equal(scenarios.length, 9)
  const frames = new Set()
  for (const { module } of scenarios) {
    const params = { module, seed: 37 }
    const r = await post('/api/synth/run', params)
    manual(r)
    assert.equal(r.triggered, module !== '#08')
    assert.ok(r.elapsedMs >= 0 && r.timelineFrames.length >= 2)
    assert.equal(r.dataUrl, run(params).dataUrl)
    const svg = Buffer.from(r.dataUrl.split(',')[1], 'base64').toString()
    frames.add(svg)
    assert.match(svg, /1920.*1080/)
    assert.match(svg, /AI 程序合成/)
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
    if (['#07', '#09'].includes(module)) assert.match(svg, /匿名遮蔽 22%/)
    if (r.triggered) {
      assert.ok(r.detections.length)
      manual(r.suggestedAlert)
    }
    for (const b of r.detections) {
      manual(b)
      assert.ok(
        b.x >= 0 &&
          b.y >= 0 &&
          b.w + b.x <= 1 &&
          b.h + b.y <= 1 &&
          b.label &&
          b.kind &&
          b.score >= 0 &&
          b.score <= 1,
      )
    }
  }
  assert.equal(frames.size, 9)
  const s = await get('/api/state')
  assert.equal(s.synthHistory.length, 9)
  assert.equal(s.alerts.length, 18)
  for (const a of [...s.alerts, ...s.captures]) {
    const svg = await get('/api/shot/' + a.id + '.svg')
    assert.match(svg, /AI 程序合成/)
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/)
  }
})
test('客流逐级阈值、热力守恒、预测与车流双触发', async (t) => {
  const { put, post } = await setup(t)
  const thresholds = { blue: 20, yellow: 25, orange: 30, red: 35 }
  await put('/api/config/01', { thresholds })
  for (const [peopleCount, level] of [
    [19, 'normal'],
    [20, 'blue'],
    [25, 'yellow'],
    [30, 'orange'],
    [35, 'red'],
  ]) {
    const r = await post('/api/synth/run', { module: '#01', peopleCount, seed: 9 })
    assert.equal(r.metrics.level, level)
    assert.equal(
      r.metrics.heatGrid.flat().reduce((a, b) => a + b, 0),
      peopleCount,
    )
    assert.equal(r.timelineFrames.at(-1).offsetSec, 600)
  }
  const polygon = [
    [0.2, 0.2],
    [0.8, 0.2],
    [0.5, 0.8],
  ]
  await put('/api/config/02', { polygon, speedLimit: 20 })
  for (const [vehicleType, speedKmh, inRestrictedZone, expected] of [
    ['pedestrian', 5, true, false],
    ['car', 8, true, true],
    ['bike', 19, false, false],
    ['ebike', 26, false, true],
  ]) {
    const r = await post('/api/synth/run', { module: '#02', vehicleType, speedKmh, inRestrictedZone })
    assert.equal(r.triggered, expected)
    assert.deepEqual(r.metrics.polygon, polygon)
    assert.ok(r.metrics.velocity.x > 0)
  }
})
test('跌倒计时、动作片段和常见物品排除', async (t) => {
  const { post, get } = await setup(t)
  const scenario = (module, p) => run({ module, ...p })
  for (const postureType of ['fall', 'squat', 'sit', 'tie_shoe']) {
    const r = scenario('#03', { postureType, durationSec: 14 })
    assert.equal(r.triggered, postureType === 'fall')
    assert.equal(r.metrics.lowSeconds, r.triggered ? 14 : 0)
  }
  assert.equal(scenario('#03', { durationSec: 9 }).triggered, false)
  for (const motionType of ['conflict', 'dance', 'hug', 'playful']) {
    const r = scenario('#04', { motionType, intensity: 100 })
    assert.equal(r.triggered, motionType === 'conflict')
    assert.deepEqual(
      r.timelineFrames.map((f) => f.offsetSec),
      Array.from({ length: 11 }, (_, i) => i - 5),
    )
  }
  assert.equal(scenario('#04', { intensity: 0.12 }).triggered, false)
  assert.equal(scenario('#04', { participants: 1 }).triggered, false)
  const r = await post('/api/synth/run', { module: '#04', pushToBoard: true })
  assert.equal(r.alert.status, 'pending')
  assert.notEqual(
    await get('/api/shot/' + r.alert.id + '.svg?frame=0'),
    await get('/api/shot/' + r.alert.id + '.svg?frame=5'),
  )
  for (const itemType of ['prop_blade', 'umbrella', 'selfie_stick', 'baguette', 'fan']) {
    const r = scenario('#06', { itemType, reflectivity: 1 })
    assert.equal(r.triggered, itemType === 'prop_blade')
    assert.ok(r.metrics.crop.w > 0)
  }
  assert.equal(scenario('#06', { reflectivity: 0.1 }).triggered, false)
})
test('聚集曲线响应突增、滞留、区域及跨夜时段', async (t) => {
  const { put, post } = await setup(t)
  const simulate = (mode, params = {}) => post('/api/synth/run', { module: '#05', mode, ...params })
  for (const mode of ['surge', 'loiter', 'whitelist_queue', 'whitelist_show']) {
    const r = await simulate(mode)
    assert.equal(r.timelineFrames.length, 13)
    assert.equal(r.triggered, !mode.startsWith('whitelist'))
  }
  assert.equal((await simulate('surge', { crowdPeak: 8 })).triggered, false)
  await put('/api/config/05', { zones: ['queue'], start: '22:00', end: '05:00' })
  assert.equal((await simulate('whitelist_queue', { captureTime: '00:01' })).triggered, false)
  assert.equal(
    (await simulate('whitelist_queue', { captureTime: '00:01', whitelistEnabled: false })).triggered,
    true,
  )
  assert.equal((await simulate('whitelist_show', { captureTime: '00:01' })).triggered, true)
  assert.equal((await simulate('whitelist_queue', { captureTime: '15:30' })).triggered, true)
})
test('外观加权重排、时间串联、跨夜筛选及速度估计', async (t) => {
  const { post } = await setup(t)
  const r = await post('/api/trace', { targetId: 'CAP-001', minScore: 0.99 })
  manual(r)
  assert.equal(r.cameraCount, 6)
  assert.ok(r.continuous && r.avgSpeedMps > 0)
  assert.ok(
    r.trajectory.every((v, i) => !i || (v.timestamp > r.trajectory[i - 1].timestamp && v.elapsedSec > 0)),
  )
  const { upper, garment, lower, bottom, items } = seed.captures[0]
  const d = await post('/api/trace', { appearance: { upper, garment, lower, bottom, items }, minScore: 0.1 })
  assert.ok(d.candidates.every((v, i) => !i || v.score <= d.candidates[i - 1].score))
  assert.deepEqual(d.candidates[0].components, {
    upper: 0.32,
    garment: 0.14,
    lower: 0.22,
    bottom: 0.1,
    items: 0.22,
  })
  assert.equal(d.candidates.at(-1).score < 1, true)
  assert.equal(
    traceByAppearance({ targetId: 'TR-01', timeFrom: '15:09', timeTo: '15:16' }).candidates.length,
    2,
  )
  assert.equal(run({ module: '#07', camerasCount: 4 }).metrics.cameraCount, 4)
  assert.equal(
    traceByAppearance({ appearance: { items: [{ kind: '雨伞' }] }, timeFrom: '22:00', timeTo: '02:00' })
      .candidates.length,
    4,
  )
})
test('检索十例、组合筛选、同人特征、复核和线索包', async (t) => {
  const { post, get, call } = await setup(t)
  const { captures, examples } = await get('/api/captures')
  assert.equal(captures.length, 48)
  for (const c of captures) {
    assert.ok(Number.isFinite(Date.parse(c.timestamp)))
    assert.equal(c.timestamp.slice(11, 16), c.time)
    assert.equal(seed.points.find((p) => p.id === c.pointId).cameras[0], c.camera)
  }
  for (const targetId of new Set(captures.map((c) => c.targetTrackId))) {
    assert.ok(traceByAppearance({ targetId, minScore: 0.99 }).cameraCount >= 4)
  }
  assert.equal(examples.length, 10)
  for (const q of examples) {
    const r = await post('/api/search', { q })
    assert.ok(r.rankedResults.length > 0, q)
    assert.ok(r.rankedResults[0].chips.length > 2)
    assert.equal(r.exportData.records.length, r.total)
    manual(r)
  }
  const cross = await post('/api/search', { q: '晚上11点到凌晨2点' })
  assert.ok(
    cross.rankedResults.some((a) => a.time.startsWith('23')) &&
      cross.rankedResults.some((a) => a.time.startsWith('00')),
  )
  assert.equal((await post('/api/search', { q: '两人同行紫色卫衣背红色双肩包' })).total, 0)
  assert.equal(
    (await post('/api/search', { q: '巴公房子广场 红色外套 黑裤子', from: '15:00', to: '16:00' })).total,
    1,
  )
  await call('PATCH', '/api/captures/CAP-001/review', { review: 'confirmed' })
  const query = { camera: 'CAM-01', review: 'confirmed' }
  assert.equal((await get('/api/captures?review=confirmed')).total, 1)
  assert.equal((await post('/api/search/export', query)).records[0].id, 'CAP-001')
  assert.match(await post('/api/search/export?format=md', query), /CAP-001.svg/)
})
test('同类去重、跨类关联、历史误报及本地裁决', async (t) => {
  const { post, get } = await setup(t)
  const queue = await post('/api/ai/judge', { queue: true })
  manual(queue)
  assert.equal(queue.deduplicated_count, 2)
  assert.ok(queue.queue.every((r, i) => !i || r.priority_score <= queue.queue[i - 1].priority_score))
  assert.ok(queue.queue.some((r) => r.risk_flags.includes('crowd_gathering') && r.memberIds.length === 2))
  assert.ok(queue.queue.some((r) => r.risk_flags.includes('historical_false_positive')))
  assert.ok(queue.queue.some((r) => r.risk_flags.includes('safety_priority')))
  const r = await post('/api/ai/judge', { alertId: seed.alerts[0].id })
  manual(r)
  for (const k of [
    'decision',
    'verdict_label',
    'priority_score',
    'risk_tier',
    'confidence',
    'reasoning',
    'evidence',
    'risk_flags',
    'duplicate_group_id',
    'deduplicated_count',
    'suggested_action',
    'model_source',
    'latency_ms',
  ])
    assert.ok(Object.hasOwn(r, k), k)
  assert.equal(r.model_source, 'local-reasoning-engine')
  const scenario = {
    module: '#03',
    pointId: 'PT-03',
    severity: 'high',
    confidence: 0.94,
    metrics: { durationSec: 14 },
  }
  const hi = await post('/api/ai/judge', { scenario })
  const lo = await post('/api/ai/judge', {
    scenario: { ...scenario, metrics: { durationSec: 3, excluded: true } },
  })
  assert.ok(hi.priority_score > lo.priority_score && lo.risk_flags.includes('possible_false_positive'))
  const sample = { pointId: 'PT-04', module: '#03', metrics: { postureType: 'fall', durationSec: 17 } }
  const first = (await post('/api/alerts/ingest', sample)).alert
  const second = (await post('/api/alerts/ingest', sample)).alert
  assert.equal(second.duplicate_group_id, first.duplicate_group_id)
  assert.equal((await get('/api/alerts/' + first.id)).alert.deduplicated_count, 1)
  const at = Date.parse(first.createdAt)
  const isolated = await judgeAlert(second, {
    alerts: [second, { ...first, createdAt: new Date(at - 16 * 60000).toISOString() }],
  })
  assert.equal(isolated.deduplicated_count, 0)
})
test('裁决、确认、覆写、派巡、接单到场、合成卡回传与人工结案，重启可读', async (t) => {
  const { post, get, call, put, close, dataDir } = await setup(t)
  const alertId = seed.alerts[0].id
  const base = '/api/alerts/' + alertId
  const status = async () => (await get(base)).alert.status
  const unitId = seed.patrolUnits[0].id
  await post(base + '/override', { overrideDecision: '优先复核', overrideReason: '入口客流增加' }, 409)
  const ai = await post('/api/ai/judge', { alertId })
  assert.equal(await status(), 'pending')
  await post(base + '/review', { action: 'confirm', note: '复核相邻帧' })
  await post(base + '/override', { overrideDecision: '优先复核', overrideReason: '入口客流增加' })
  await post(base + '/dispatch', { unitId, note: '查看东侧入口' })
  await post(base + '/dispatch', { unitId }, 409)
  await post(base + '/patrol-report', { unitId, action: 'arrive' }, 409)
  await post(base + '/patrol-report', { unitId: 'U-02', action: 'accept' }, 409)
  for (const action of ['accept', 'arrive']) await post(base + '/patrol-report', { unitId, action })
  await post(base + '/patrol-report', { unitId, action: 'report', cardId: 'external' }, 400)
  await post(base + '/patrol-report', { unitId, action: 'report', cardId: 'CARD-03' })
  assert.equal(await status(), 'confirmed')
  await post(base + '/review', { action: 'resolved' })
  assert.equal(await status(), 'resolved')
  await post(base + '/review', { action: 'confirm' }, 409)
  await post(base + '/review', { action: 'reopen' })
  await post(base + '/review', { action: 'false_positive' })
  await call('PATCH', '/api/captures/CAP-001/review', { review: 'relevant' })
  await put('/api/config/08', { enabled: true, start: '20:00', end: '03:00' })
  await put('/api/config/01', { blue: 12, yellow: 31, orange: 42, red: 60 })
  await post('/api/synth/run', { module: '#08', captureTime: '01:00', pushToBoard: true })
  const daily = await get('/api/report')
  assert.equal(daily.stats.overrides, 1)
  assert.ok(daily.stats.reports >= 1 && daily.stats.runs >= 1)
  assert.match(await get('/api/report?format=md'), /入口客流增加/)
  assert.equal((await get('/api/report?day=2026-12-18')).stats.total >= 18, true)
  close()
  const again = await setup(t, dataDir)
  const state = await again.get('/api/state')
  assert.equal(state.config.module08.enabled, false)
  assert.equal(state.config.module08.end, '03:00')
  assert.equal(state.config.module01.thresholds.blue, 12)
  assert.equal(state.captures[0].review, 'relevant')
  assert.equal(state.synthHistory.length, 1)
  const restored = (await again.get(base)).alert
  assert.equal(restored.status, 'false_positive')
  assert.equal(restored.dispatch.reports.length, 3)
  assert.equal(restored.override.overrideReason, '入口客流增加')
  assert.equal(restored.judgment.decision, ai.decision)
  assert.equal(restored.auditLog.find((e) => e.action === 'override').overrideDecision, '优先复核')
  assert.equal(state.patrolUnits[0].status, 'available')
  const dispatches = (await again.get('/api/report')).stats.dispatches
  const reset = await again.post('/api/reset', {})
  assert.equal((await again.get('/api/report')).stats.dispatches, dispatches)
  assert.equal(reset.state.auditLog.length, state.auditLog.length + 1)
  assert.equal(reset.state.alerts.length, 18)
  assert.equal(reset.state.auditLog.at(-1).action, 'reset')
  assert.ok(reset.state.auditLog.some((e) => e.action === 'override'))
})
test('SSE 推送并携带当前台账修订号', { timeout: 4000 }, async (t) => {
  const { request, put, post } = await setup(t)
  const res = await request('GET', '/api/events')
  t.after(() => res.destroy())
  assert.match(res.headers['content-type'], /text\/event-stream/)
  const events = []
  let text = ''
  res.on('data', (chunk) => {
    text += chunk
    const parts = text.split('\n\n')
    text = parts.pop()
    for (const s of parts) {
      const name = s.match(/event: (.+)/)?.[1]
      if (name) events.push([name, JSON.parse(s.match(/data: (.+)/)[1])])
    }
  })
  await put('/api/config/08', { enabled: false })
  const r = await post('/api/synth/run', { module: '#01', pushToBoard: true })
  await post('/api/alerts/' + r.alert.id + '/dispatch', { unitId: 'U-01' })
  for (let n = 0; n < 40 && events.length < 6; n++) await new Promise((resolve) => setTimeout(resolve, 10))
  assert.deepEqual(
    events.map((e) => e[0]),
    ['ready', 'config_updated', 'synth_run', 'alert_updated', 'alert_updated', 'patrol_updated'],
  )
  assert.equal(events.at(-1)[1].alertId, r.alert.id)
  assert.ok(events.at(-1)[1].revision > events[1][1].revision)
})
test('Socket 协议只传标量，异常与不合规裁决回退', async (t) => {
  const orig = http.request
  const received = []
  let mode = 'ok'
  const target = http.createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    received.push([req.url, JSON.parse(body)])
    if (mode === '404') res.statusCode = 404
    res.end(
      JSON.stringify({
        decision: mode === 'unsafe' ? 'AUTO_ARREST' : 'REVIEW',
        confidence: 0.89,
        verdict_label: '建议核对现场',
        auto_executed: true,
        needs_human_review: false,
      }),
    )
  })
  t.mock.method(http, 'request', (opts, cb) => {
    if (!opts.socketPath) return orig(opts, cb)
    assert.equal(opts.method, 'POST')
    if (mode === 'unavailable') throw Error('unavailable')
    const { socketPath, agent, ...rest } = opts
    return orig({ ...rest, createConnection: () => pair(target) }, cb)
  })
  const prev = process.env.SAIG_AI_SOCKET
  t.after(() => {
    if (prev === undefined) delete process.env.SAIG_AI_SOCKET
    else process.env.SAIG_AI_SOCKET = prev
    process.env.SAIG_AI_OFFLINE = '1'
  })
  process.env.SAIG_AI_SOCKET = 'mock.sock'
  process.env.SAIG_AI_OFFLINE = '0'
  const { post } = await setup(t)
  const scenario = {
    module: '#01',
    metrics: { peopleCount: 88, secretText: '不应转发', nested: { x: 5 } },
    summary: '不应转发',
  }
  const r = await post('/api/ai/judge', { scenario })
  assert.equal(r.model_source, 'deepseek-flash')
  manual(r)
  assert.equal(received[0][0], '/judge/10')
  assert.deepEqual(received[0][1].input.metrics, { peopleCount: 88 })
  assert.doesNotMatch(JSON.stringify(received), /不应转发|dataUrl|base64|svg|shotUrl/)
  for (mode of ['404', 'unsafe', 'unavailable']) {
    const local = await post('/api/ai/judge', { scenario })
    assert.equal(local.model_source, 'local-reasoning-engine')
    manual(local)
  }
  mode = 'ok'
  process.env.SAIG_AI_OFFLINE = '1'
  const before = received.length
  await post('/api/ai/judge', { scenario })
  assert.equal(received.length, before)
})
test('篡改台账时拒绝覆盖，错误写入不污染内存', (t) => {
  const dataDir = temp(t)
  const store = createStore({ dataDir })
  const db=dbPath(dataDir)
  const read=()=>batch(db,[{sql:"SELECT value FROM records WHERE document='district' AND collection='auditLog' AND position=0",read:true}])[0][0].value
  const bad = JSON.stringify({...JSON.parse(read()),action:'已被修改'})
  batch(db,[{sql:"UPDATE records SET value=? WHERE document='district' AND collection='auditLog' AND position=0",args:[bad],expect:1}],{write:true})
  assert.throws(() => store.configure('08', { enabled: true }), /台账已变化/)
  assert.equal(store.state.config.module08.enabled, false)
  assert.throws(() => createStore({ dataDir }), /校验失败/)
  assert.equal(read(), bad)
})
test('九类建议可无图回送，关闭开关后旧建议无法绕过门控', async (t) => {
  const { put, post } = await setup(t)
  await put('/api/config/08', { enabled: true })
  for (const c of seed.categories) {
    const r = await post('/api/synth/run', { module: c.code, seed: 155 })
    const { alert } = await post('/api/alerts/ingest', r.suggestedAlert)
    assert.equal(alert.module, c.code)
    assert.equal(alert.status, 'pending')
    assert.deepEqual(alert.metrics, r.metrics)
    assert.equal(alert.dataUrl, undefined)
    if (c.code === '#08') {
      await put('/api/config/08', { enabled: false })
      await post('/api/alerts/ingest', r.suggestedAlert, 422)
    }
  }
})
test('配置数据目录不可写时回退到独立临时目录，重启复用原台账', (t) => {
  const dir = temp(t)
  const dataDir = path.join(dir, 'unavailable')
  fs.writeFileSync(dataDir, 'not a directory')
  t.mock.method(os, 'tmpdir', () => dir)
  const first = createStore({ dataDir })
  first.configure('02', { speedLimit: 18 })
  first.configure('08', { enabled: true })
  const resumed = createStore({ dataDir })
  assert.equal(resumed.state.config.module02.speedLimit, 18)
  assert.equal(resumed.state.config.module08.enabled, false)
  assert.equal(fs.readFileSync(dataDir, 'utf8'), 'not a directory')
})
