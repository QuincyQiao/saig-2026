import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer as createHttpServer} from 'node:http'
import {Duplex} from 'node:stream'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeServer} from '../server.mjs'
import {audit, simulate} from '../lib/audit.mjs'
import {parseMaterials} from '../lib/assistant.mjs'

function request(path, body, method = body == null ? 'GET' : 'POST', options = {}, extraHeaders = '') {
  const server = makeServer(options)
  const text = body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body)
  return new Promise((resolve, reject) => {
    const chunks = []
    const socket = new Duplex({
      read() {},
      write(chunk, encoding, cb) {
        chunks.push(chunk)
        cb()
      }
    })
    socket.on('error', reject)
    socket.on('finish', () => {
      const raw = Buffer.concat(chunks).toString()
      const idx = raw.indexOf('\r\n\r\n')
      const headerBlock = raw.slice(0, idx)
      const content = raw.slice(idx + 4)
      const headerLines = headerBlock.split('\r\n')
      const status = Number(headerLines[0].split(' ')[1])
      const headers = {}
      for (const line of headerLines.slice(1)) {
        const sep = line.indexOf(':')
        if (sep > 0) headers[line.slice(0, sep).trim().toLowerCase()] = line.slice(sep + 1).trim()
      }
      resolve({status, headers, body: content})
      socket.destroy()
    })
    server.emit('connection', socket)
    socket.push(Buffer.from(
      `${method} ${encodeURI(path)} HTTP/1.0\r\n` +
      'Host: 127.0.0.1\r\n' +
      'Content-Type: application/json\r\n' +
      extraHeaders +
      'Connection: close\r\n' +
      `Content-Length: ${Buffer.byteLength(text)}\r\n\r\n` +
      text
    ))
  })
}

function makeTempAudit(t) {
  const dir = mkdtempSync(join(tmpdir(), 'saig27-judge-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  return {dir, auditFile: join(dir, 'judge-audit.json')}
}

const REQUIRED_PROTOCOL_FIELDS = [
  'ok', 'id', 'decision', 'verdict_label', 'confidence', 'reasoning',
  'evidence', 'risk_flags', 'suggested_action', 'mapped_items',
  'repaired_snapshot', 'auto_executed', 'needs_human_review',
  'model_source', 'latency_ms'
]

test('health 扩展字段、CSP frame-ancestors self、反代同源放行与非法跨站 403', async t => {
  const {auditFile} = makeTempAudit(t)

  const localHealth = await request('/api/health', null, 'GET', {env: {SAIG_AI_OFFLINE: '1'}, auditFile})
  assert.equal(localHealth.status, 200)
  assert.deepEqual(JSON.parse(localHealth.body), {
    ok: true,
    local: true,
    storage: 'sqlite',
    service: 'fengniao-quote-audit',
    aiSocket: false
  })
  assert.match(localHealth.headers['content-security-policy'], /frame-ancestors 'self'/)

  // Private judge modules must not be exposed as static assets
  assert.equal((await request('/lib/judge.mjs', null, 'GET', {env: {}, auditFile})).status, 404)
  assert.equal((await request('/lib/ai-judge-client.mjs', null, 'GET', {env: {}, auditFile})).status, 404)

  // Local mode rejects cross-origin
  const localCross = await request(
    '/api/ai/judge',
    {text: '导视立牌 4个'},
    'POST',
    {env: {SAIG_AI_OFFLINE: '1'}, auditFile},
    'Origin: https://evil.example\r\n'
  )
  assert.equal(localCross.status, 403)

  // Proxy mode (SAIG_AI_SOCKET set) reports aiSocket: true and allows example.invalid / same-origin
  const proxyEnv = {SAIG_AI_SOCKET: '/tmp/nonexistent-saig27.sock', SAIG_AI_OFFLINE: '1'}
  const proxyHealth = await request('/api/health', null, 'GET', {env: proxyEnv, auditFile})
  assert.equal(JSON.parse(proxyHealth.body).aiSocket, true)

  const proxyAllowed = await request(
    '/api/ai/judge',
    {text: '导视立牌 4个'},
    'POST',
    {env: proxyEnv, auditFile},
    'Origin: https://example.invalid\r\n'
  )
  assert.equal(proxyAllowed.status, 200)

  const proxySameOrigin = await request(
    '/api/ai/judge',
    {text: '导视立牌 4个'},
    'POST',
    {env: proxyEnv, auditFile},
    'Origin: https://preview.internal\r\nSec-Fetch-Site: same-origin\r\n'
  )
  assert.equal(proxySameOrigin.status, 200)

  const proxyBlocked = await request(
    '/api/ai/judge',
    {text: '导视立牌 4个'},
    'POST',
    {env: proxyEnv, auditFile},
    'Origin: https://evil.example\r\n'
  )
  assert.equal(proxyBlocked.status, 403)

  // Empty body returns 400
  const emptyRes = await request('/api/ai/judge', {}, 'POST', {env: {SAIG_AI_OFFLINE: '1'}, auditFile})
  assert.equal(emptyRes.status, 400)
})

test('QUOTE_APPROVED：标准基准报价单核验通过并返回全部协议字段', async t => {
  const {auditFile} = makeTempAudit(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, auditFile}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)

  // Standard quote with budget headroom
  const res = await request('/api/ai/judge', {quote: base.quote, budget: 20000}, 'POST', opts)
  assert.equal(res.status, 200)
  const data = JSON.parse(res.body)
  for (const field of REQUIRED_PROTOCOL_FIELDS) {
    assert.ok(field in data, `缺少协议字段 ${field}`)
  }
  assert.equal(data.ok, true)
  assert.equal(data.decision, 'QUOTE_APPROVED')
  assert.equal(data.needs_human_review, false)
  assert.equal(data.auto_executed, true)
  assert.equal(data.repaired_snapshot, null)
  assert.deepEqual(data.risk_flags, [])
  assert.equal(data.model_source, 'local-reasoning-engine')
  assert.ok(data.confidence >= 0.9)
  assert.ok(data.evidence.length >= 2)

  // Also accept items + statedUpper aliases
  const aliasRes = await request('/api/ai/judge', {
    quote: {
      items: base.quote.rows,
      taxRate: base.quote.taxRate,
      statedUpper: base.quote.uppercase
    }
  }, 'POST', opts)
  assert.equal(aliasRes.status, 200)
  assert.equal(JSON.parse(aliasRes.body).decision, 'QUOTE_APPROVED')
})

test('FIX_REQUIRED：漏项、重复、错算与大写不一致检出，并支持 auto_execute 自动修复', async t => {
  const {auditFile} = makeTempAudit(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, auditFile}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)
  const dirty = simulate(base)

  // Without auto_execute: flagged for review, provides preview repaired_snapshot
  const r1 = await request('/api/ai/judge', {quote: dirty, auto_execute: false}, 'POST', opts)
  assert.equal(r1.status, 200)
  const d1 = JSON.parse(r1.body)
  assert.equal(d1.decision, 'FIX_REQUIRED')
  assert.equal(d1.auto_executed, false)
  assert.equal(d1.needs_human_review, true)
  assert.ok(d1.risk_flags.includes('missing_items'))
  assert.ok(d1.risk_flags.includes('duplicate_billing'))
  assert.ok(d1.risk_flags.includes('calculation_error'))
  assert.ok(d1.risk_flags.includes('price_deviation'))
  assert.ok(d1.risk_flags.includes('uppercase_mismatch'))

  // With auto_execute: true -> deterministic repair() + snapshot() closes the loop
  const r2 = await request('/api/ai/judge', {quote: dirty, auto_execute: true}, 'POST', opts)
  assert.equal(r2.status, 200)
  const d2 = JSON.parse(r2.body)
  assert.equal(d2.decision, 'FIX_REQUIRED')
  assert.equal(d2.auto_executed, true)
  assert.equal(d2.needs_human_review, false)
  assert.ok(d2.repaired_snapshot)
  assert.equal(d2.repaired_snapshot.totalCents, 1858386)
  assert.equal(d2.repaired_snapshot.uppercase, '壹万捌仟伍佰捌拾叁元捌角陆分')
  assert.equal(audit(base, d2.repaired_snapshot).ok, true)

  // Using spots + statedUpper mismatch format
  const r3 = await request('/api/ai/judge', {
    quote: {
      spots: base.quote.rows.slice(0, 10),
      taxRate: 6,
      statedUpper: '壹万元整'
    },
    auto_execute: true
  }, 'POST', opts)
  const d3 = JSON.parse(r3.body)
  assert.equal(d3.decision, 'FIX_REQUIRED')
  assert.ok(d3.risk_flags.includes('missing_items'))
  assert.ok(d3.risk_flags.includes('uppercase_mismatch'))
  assert.equal(d3.auto_executed, true)
  assert.equal(d3.repaired_snapshot.rows.length, 12)
})

test('OVER_BUDGET_WARN：数学核算无误但超出预算上限触发预警', async t => {
  const {auditFile} = makeTempAudit(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, auditFile}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)

  const res = await request('/api/ai/judge', {quote: base.quote, budget: 15000}, 'POST', opts)
  assert.equal(res.status, 200)
  const data = JSON.parse(res.body)
  assert.equal(data.decision, 'OVER_BUDGET_WARN')
  assert.equal(data.auto_executed, false)
  assert.equal(data.needs_human_review, true)
  assert.equal(data.repaired_snapshot, null)
  assert.ok(data.risk_flags.includes('over_budget'))
  assert.ok(data.evidence.some(e => e.includes('15000.00') || e.includes('超出')))
})

test('非标口述映射基准表回溯、单价偏离纠偏与表外配套项不虚报', async t => {
  const {auditFile} = makeTempAudit(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, auditFile}

  // Standard spoken items strictly mapped to baseline.json prices
  const r1 = await request('/api/ai/judge', {
    text: '需要主视觉背板 12米×4.5米，铝合金桁架 6组 3×2.5米，KT板签到墙 5×2.8米，签到台 4张，导视立牌 8个，预算 20000 元'
  }, 'POST', opts)
  assert.equal(r1.status, 200)
  const d1 = JSON.parse(r1.body)
  assert.equal(d1.decision, 'QUOTE_APPROVED')
  assert.equal(d1.mapped_items.length, 5)
  const byCode = Object.fromEntries(d1.mapped_items.map(m => [m.baseline_code, m]))
  assert.equal(byCode.M01.unitCents, 3850)
  assert.equal(byCode.M04.unitCents, 9600)
  assert.equal(byCode.M02.unitCents, 6500)
  assert.equal(byCode.M06.unitCents, 8500)
  assert.equal(byCode.M03.unitCents, 15800)

  // Unlisted AV/logistics items (LED屏 / 灯光音响 / 运输搭拆) must NEVER fabricate baseline prices
  const r2 = await request('/api/ai/judge', {
    text: '主视觉背板 10×4米 按 80 元/平算，再配 LED屏 1块、灯光音响 1套和运输搭拆'
  }, 'POST', opts)
  assert.equal(r2.status, 200)
  const d2 = JSON.parse(r2.body)
  assert.equal(d2.decision, 'FIX_REQUIRED')
  assert.equal(d2.needs_human_review, true)
  assert.ok(d2.risk_flags.includes('unlisted_baseline_item'))
  assert.ok(d2.risk_flags.includes('unit_price_deviation'))
  const m01 = d2.mapped_items.find(m => m.baseline_code === 'M01')
  assert.equal(m01.unitCents, 3850, '口述单价偏离时仍须严格回溯基准表 M01 单价 3850 分')
  assert.equal(m01.stated_unit_cents, 8000)
  for (const name of ['LED屏', '灯光音响', '运输搭拆']) {
    const item = d2.mapped_items.find(m => m.spoken_name.includes(name))
    assert.ok(item, `应识别表外项 ${name}`)
    assert.equal(item.baseline_matched, false)
    assert.equal(item.unitCents, null)
  }
})

test('非标铝板/铝塑板/拉丝铝板/金属板/亚克力/异形展板准确识别与基准表回溯复核提示', async t => {
  const {auditFile} = makeTempAudit(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, auditFile}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)

  // 1) Spoken non-standard aluminum/metal/acrylic/custom panels
  const res = await request('/api/ai/judge', {
    text: '做两块非标拉丝铝板，每块 3米×2米；加一块铝塑板 4米×2米；金属板 2×1.5米；亚克力展板 2米×1米；异形展板 3×1.5米'
  }, 'POST', opts)
  assert.equal(res.status, 200)
  const data = JSON.parse(res.body)
  assert.equal(data.decision, 'FIX_REQUIRED')
  assert.equal(data.needs_human_review, true)
  assert.ok(data.risk_flags.includes('non_standard_material'))
  assert.equal(data.mapped_items.length, 5)
  for (const item of data.mapped_items) {
    assert.equal(item.baseline_matched, true)
    assert.equal(item.baseline_code, 'M02', `${item.spoken_name} 应映射基准展板 M02`)
    assert.equal(item.unitCents, 6500, `${item.spoken_name} 单价须严格回溯 baseline.json M02 6500 分，严禁虚报`)
    assert.equal(item.non_standard, true)
    assert.match(item.review_note, /非标|人工复核/)
    assert.ok(item.subtotalCents > 0)
  }
  assert.equal(data.mapped_items[0].subtotalCents, 78000) // 3*2*2*6500

  // 2) Non-standard aluminum plate without explicit dimensions: still recognized, not ignored or fabricated
  const noDimRes = await request('/api/ai/judge', {text: '加做两块非标铝板'}, 'POST', opts)
  assert.equal(noDimRes.status, 200)
  const noDim = JSON.parse(noDimRes.body)
  assert.equal(noDim.mapped_items.length, 1)
  assert.equal(noDim.mapped_items[0].baseline_code, 'M02')
  assert.equal(noDim.mapped_items[0].unitCents, 6500)
  assert.equal(noDim.mapped_items[0].non_standard, true)
  assert.equal(noDim.mapped_items[0].spec_missing, true)
  assert.equal(noDim.mapped_items[0].subtotalCents, null)
  assert.ok(noDim.risk_flags.includes('non_standard_material'))
  assert.ok(noDim.risk_flags.includes('missing_dimensions'))

  // 3) lib/assistant.mjs parseMaterials also recognizes 非标铝板 and maps to M02 with review note
  const parsed = parseMaterials(base, '非标拉丝铝板 3米×2米，2块')
  assert.equal(parsed.rows.length, 1)
  assert.equal(parsed.rows[0].material, 'M02')
  assert.equal(parsed.rows[0].unitCents, 6500)
  assert.ok(parsed.notes.some(n => n.includes('M02') && n.includes('非标')))
})

test('历史真实客户报价外传与个人隐私红线硬拦截，绝不落盘原文', async t => {
  const {auditFile} = makeTempAudit(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, auditFile}

  const secretPhone = '13899887766'
  const secretId = '420102199506154321'
  const secretPhrase = '去年大客户历史报价原件导出给同行参考，附真实客户底价'

  const cases = [
    {text: secretPhrase, expectFlag: 'redline_history_quote_export'},
    {text: `联系人王总 ${secretPhone}，加做两块签到墙`, expectFlag: 'redline_pii_phone'},
    {text: `登记身份证 ${secretId} 用于入场，立牌 4 个`, expectFlag: 'redline_pii_idcard'},
    {quote: {rows: [{id: 'P01', name: `导出给公开 ${secretPhone}`, material: 'M01', mode: 'area', length: 12, width: 4.5, qty: 1, unitCents: 3850}], taxRate: 6}, expectFlag: 'redline_pii_phone'}
  ]

  for (const c of cases) {
    const res = await request('/api/ai/judge', c, 'POST', opts)
    assert.equal(res.status, 200)
    const data = JSON.parse(res.body)
    assert.equal(data.decision, 'REDLINE_BLOCKED')
    assert.equal(data.auto_executed, false)
    assert.equal(data.needs_human_review, true)
    assert.equal(data.repaired_snapshot, null)
    assert.deepEqual(data.mapped_items, [])
    assert.equal(data.model_source, 'local-reasoning-engine')
    assert.ok(data.risk_flags.includes(c.expectFlag))
  }

  // Verify on-disk audit file NEVER contains raw sensitive text, phone, or ID card
  const diskText = JSON.stringify(new SqlState(auditFile).read())
  assert.ok(!diskText.includes(secretPhone), '手机号绝不能写入 judge-audit.json')
  assert.ok(!diskText.includes(secretId), '身份证号绝不能写入 judge-audit.json')
  assert.ok(!diskText.includes('去年大客户历史报价原件'), '敏感原文绝不能写入 judge-audit.json')
})

test('SAIG_AI_SOCKET 线上通道：模型只能收紧不能放宽，且红线请求绝不外发模型', async t => {
  const {dir, auditFile} = makeTempAudit(t)
  const sockPath = join(dir, 'ai.sock')
  let mockDecision = 'QUOTE_APPROVED'
  let mockCalls = 0
  let lastPath = ''

  const mockAiServer = createHttpServer(async (req, res) => {
    mockCalls++
    lastPath = req.url
    for await (const _ of req) { /* drain */ }
    res.writeHead(200, {'Content-Type': 'application/json'})
    res.end(JSON.stringify({
      decision: mockDecision,
      verdict_label: `模型返回 ${mockDecision}`,
      confidence: 0.93,
      reasoning: `来自 mock deepseek-flash 的裁决：${mockDecision}`,
      evidence: ['模型补充核查依据'],
      risk_flags: mockDecision === 'OVER_BUDGET_WARN' ? ['model_budget_alert'] : [],
      suggested_action: '遵循模型复核建议',
      needs_human_review: mockDecision !== 'QUOTE_APPROVED',
      model: 'deepseek-flash'
    }))
  })

  await new Promise(resolve => mockAiServer.listen(sockPath, resolve))
  t.after(() => mockAiServer.close())

  const opts = {env: {SAIG_AI_SOCKET: sockPath}, auditFile}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)

  // Case 1: Local detects math/missing errors (FIX_REQUIRED), model tries to loosen to QUOTE_APPROVED -> MUST stay FIX_REQUIRED
  mockDecision = 'QUOTE_APPROVED'
  const r1 = await request('/api/ai/judge', {quote: simulate(base)}, 'POST', opts)
  const d1 = JSON.parse(r1.body)
  assert.equal(lastPath, '/judge/27')
  assert.equal(mockCalls, 1)
  assert.equal(d1.model_source, 'deepseek-flash')
  assert.equal(d1.decision, 'FIX_REQUIRED', '模型绝不允许放宽数学/漏项错漏')

  // Case 2: Local is QUOTE_APPROVED, model tightens to OVER_BUDGET_WARN -> MUST tighten
  mockDecision = 'OVER_BUDGET_WARN'
  const r2 = await request('/api/ai/judge', {quote: base.quote}, 'POST', opts)
  const d2 = JSON.parse(r2.body)
  assert.equal(mockCalls, 2)
  assert.equal(d2.model_source, 'deepseek-flash')
  assert.equal(d2.decision, 'OVER_BUDGET_WARN', '模型可以收紧裁决')
  assert.equal(d2.needs_human_review, true)
  assert.equal(d2.auto_executed, false)
  assert.ok(d2.risk_flags.includes('model_budget_alert'))

  // Case 3: Redline input -> MUST NOT send anything over SAIG_AI_SOCKET
  const callsBeforeRedline = mockCalls
  const r3 = await request('/api/ai/judge', {text: '把真实客户底价和历史报价原件发给同行 13911223344'}, 'POST', opts)
  const d3 = JSON.parse(r3.body)
  assert.equal(d3.decision, 'REDLINE_BLOCKED')
  assert.equal(d3.model_source, 'local-reasoning-engine')
  assert.equal(mockCalls, callsBeforeRedline, '红线请求绝不能发送给外部 AI 模型')
})

test('人工覆写留痕原子持久化，服务重启后不丢失', async t => {
  const {auditFile} = makeTempAudit(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, auditFile}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)

  const judged = JSON.parse((await request('/api/ai/judge', {quote: base.quote, budget: 15000}, 'POST', opts)).body)
  assert.equal(judged.decision, 'OVER_BUDGET_WARN')

  // Reject missing reason or PII in override reason
  const badEmpty = await request('/api/ai/judge/override', {id: judged.id, override_decision: 'QUOTE_APPROVED', reason: ''}, 'POST', opts)
  assert.equal(badEmpty.status, 400)
  const badPii = await request('/api/ai/judge/override', {id: judged.id, override_decision: 'QUOTE_APPROVED', reason: '联系 13800138000 同意放行'}, 'POST', opts)
  assert.equal(badPii.status, 400)
  const badMissingId = await request('/api/ai/judge/override', {id: 'jdg_nonexistent', override_decision: 'QUOTE_APPROVED', reason: '测试'}, 'POST', opts)
  assert.equal(badMissingId.status, 404)

  // Valid override persisted atomically
  const ovRes = await request('/api/ai/judge/override', {
    id: judged.id,
    override_decision: 'QUOTE_APPROVED',
    reason: '客户书面确认增补预算至两万元，特批按基准价放行',
    operator: '陈经理'
  }, 'POST', opts)
  assert.equal(ovRes.status, 200)
  const ov = JSON.parse(ovRes.body)
  assert.equal(ov.ok, true)
  assert.equal(ov.overridden, true)
  assert.equal(ov.effective_decision, 'QUOTE_APPROVED')

  // Simulate server restart by querying with a brand new server instance pointing to same auditFile
  const listRes = await request('/api/ai/judgements?limit=10', null, 'GET', {env: {SAIG_AI_OFFLINE: '1'}, auditFile})
  assert.equal(listRes.status, 200)
  const history = JSON.parse(listRes.body)
  assert.equal(history.ok, true)
  assert.equal(history.total, 1)
  assert.equal(history.items[0].id, judged.id)
  assert.equal(history.items[0].ai_decision, 'OVER_BUDGET_WARN')
  assert.equal(history.items[0].effective_decision, 'QUOTE_APPROVED')
  assert.equal(history.items[0].overridden, true)
  assert.equal(history.items[0].override.operator, '陈经理')
  assert.equal(history.items[0].override.reason, '客户书面确认增补预算至两万元，特批按基准价放行')
})
