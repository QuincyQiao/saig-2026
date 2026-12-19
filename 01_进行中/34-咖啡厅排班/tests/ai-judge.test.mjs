import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, rmSync, readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Readable} from 'node:stream'
import {handler, persistent} from '../server.mjs'

process.env.SAIG_AI_OFFLINE = '1'

function call(h, method, url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? [] : [Buffer.from(JSON.stringify(body))]
    const req = Readable.from(payload)
    Object.assign(req, {
      method,
      url,
      headers: {
        host: '127.0.0.1:8834',
        ...(body !== undefined ? {'content-type': 'application/json'} : {}),
        ...headers,
      },
    })
    let status = 200
    const resHeaders = {}
    const res = {
      get statusCode() { return status },
      set statusCode(v) { status = v },
      setHeader(k, v) { resHeaders[k.toLowerCase()] = v },
      end(chunk = '') {
        const text = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
        let data = text
        try { data = JSON.parse(text) } catch {}
        resolve({status, headers: resHeaders, data})
      },
    }
    Promise.resolve(h(req, res)).catch(reject)
  })
}

function makeFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'saig34-judge-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const fixedNow = () => Date.UTC(2026, 11, 18, 2, 0, 0) // 2026-12-18 10:00 CST
  const svc = persistent(dir, fixedNow)
  return {dir, svc, h: handler(svc), fixedNow}
}

test('GET /api/health 返回服务名与 aiSocket 状态且兼容反代子路径', async t => {
  const {h} = makeFixture(t)
  const r = await call(h, 'GET', '/saig26/run/34/~room123/api/health')
  assert.equal(r.status, 200)
  assert.equal(r.data.ok, true)
  assert.equal(r.data.service, 'inclusive-cafe-shift')
  assert.equal(typeof r.data.aiSocket, 'boolean')
})

test('POST /api/ai/judge 正常排班返回 SCHEDULE_APPROVED 且字段齐全', async t => {
  const {h} = makeFixture(t)
  const day = '2026-12-18'
  const r = await call(h, 'POST', '/api/ai/judge', {mode: 'audit', day})
  assert.equal(r.status, 200)
  assert.equal(r.data.ok, true)
  assert.equal(r.data.decision, 'SCHEDULE_APPROVED')
  assert.equal(r.data.model_source, 'local-reasoning-engine')
  assert.ok(r.data.confidence >= 0 && r.data.confidence <= 1)
  assert.ok(r.data.verdict_label && r.data.reasoning && r.data.suggested_action)
  assert.ok(Array.isArray(r.data.evidence) && Array.isArray(r.data.risk_flags))
})

test('POST /api/ai/judge 检测未完成培训员工调班并拦截给出零冲突替代', async t => {
  const {h} = makeFixture(t)
  const day = '2026-12-18'
  const state = await call(h, 'GET', `/api/state?day=${day}`)
  const target = state.data.slots.find(s => s.day === day && s.employeeId !== null)
  assert.ok(target)
  // 同胞19（id=19）初始尚未完成三门培训
  const r = await call(h, 'POST', '/api/ai/judge', {
    mode: 'swap',
    day,
    swaps: [{shiftId: target.id, employeeId: 19}],
  })
  assert.equal(r.status, 200)
  assert.equal(r.data.decision, 'REBALANCE_REQUIRED')
  assert.ok(r.data.risk_flags.length > 0)
  assert.ok(r.data.recommended_swaps.length >= 1)
})

test('POST /api/ai/judge 突发缺勤自动生成零冲突替补并支持 auto_execute 落盘', async t => {
  const {h} = makeFixture(t)
  const day = '2026-12-18'
  const state = await call(h, 'GET', `/api/state?day=${day}`)
  const target = state.data.slots.find(s => s.day === day && s.employeeId !== null)
  assert.ok(target)
  const origEmp = target.employeeId
  const r = await call(h, 'POST', '/api/ai/judge', {
    mode: 'absence',
    day,
    shiftId: target.id,
    employeeId: origEmp,
    auto_execute: true,
  })
  assert.equal(r.status, 200)
  assert.equal(r.data.decision, 'REBALANCE_REQUIRED')
  assert.equal(r.data.auto_executed, true)
  assert.ok(r.data.applied.length >= 1)
  const after = await call(h, 'GET', `/api/state?day=${day}`)
  const updated = after.data.slots.find(s => s.id === target.id)
  assert.notEqual(updated.employeeId, origEmp)
})

test('POST /api/ai/judge 隐私红线与不尊重称谓硬拦截且绝不落盘原文', async t => {
  const {h, dir} = makeFixture(t)
  const secretPhone = '13912345678'
  const r1 = await call(h, 'POST', '/api/ai/judge', {
    mode: 'audit',
    day: '2026-12-18',
    note: `请联系手机号 ${secretPhone} 核对排班`,
  })
  assert.equal(r1.status, 200)
  assert.equal(r1.data.decision, 'REDLINE_BLOCKED')
  assert.equal(r1.data.auto_executed, false)
  assert.ok(r1.data.risk_flags.includes('PHONE_NUMBER') || r1.data.risk_flags.includes('PERSONAL_INFO_REQUEST'))

  const badTerm = '\u6b8b\u969c\u5458\u5de5'
  const r2 = await call(h, 'POST', '/api/ai/judge', {
    mode: 'audit',
    day: '2026-12-18',
    note: `给${badTerm}安排班次`,
  })
  assert.equal(r2.status, 200)
  assert.equal(r2.data.decision, 'REDLINE_BLOCKED')
  assert.ok(r2.data.risk_flags.includes('NON_HONORIFIC_TERM'))

  const rawDisk = JSON.stringify(new SqlState(join(dir, 'cafe.json')).read())
  assert.equal(rawDisk.includes(secretPhone), false)
  assert.equal(rawDisk.includes(badTerm), false)
})

test('POST /api/ai/judge/override 人工一键覆写留痕持久化，重启后不丢', async t => {
  const {h, dir, fixedNow} = makeFixture(t)
  const day = '2026-12-18'
  const j = await call(h, 'POST', '/api/ai/judge', {mode: 'audit', day})
  assert.equal(j.status, 200)
  const ov = await call(h, 'POST', '/api/ai/judge/override', {
    judgementId: j.data.id,
    decision: 'REBALANCE_REQUIRED',
    reason: '班长结合现场客流峰值建议微调下午班次',
  })
  assert.equal(ov.status, 200)
  assert.equal(ov.data.overridden, true)
  assert.equal(ov.data.final_decision, 'REBALANCE_REQUIRED')
  assert.equal(ov.data.overrides.length, 1)

  // 重启加载同一数据目录，确认裁决与覆写留痕完整恢复
  const h2 = handler(persistent(dir, fixedNow))
  const listRes = await call(h2, 'GET', '/api/ai/judgements')
  assert.equal(listRes.status, 200)
  const found = (listRes.data.judgements || []).find(x => x.id === j.data.id)
  assert.ok(found)
  assert.equal(found.overridden, true)
  assert.equal(found.final_decision, 'REBALANCE_REQUIRED')
  assert.equal(found.overrides.length, 1)
  const detail = await call(h2, 'GET', `/api/ai/judgements/${j.data.id}`)
  assert.equal(detail.status, 200)
  assert.equal(detail.data.overridden, true)
})
