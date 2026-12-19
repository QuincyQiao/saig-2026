import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer as createHttpServer} from 'node:http'
import {Duplex} from 'node:stream'
import {makeServer} from '../server.mjs'
import {lineCents} from '../lib/calc.mjs'

function request(path, body, method = body == null ? 'GET' : 'POST', options = {env: {}}) {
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
      const header = raw.slice(0, idx)
      const content = raw.slice(idx + 4)
      resolve({status: Number(header.split(' ')[1]), body: content})
      socket.destroy()
    })
    server.emit('connection', socket)
    socket.push(Buffer.from(
      `${method} ${encodeURI(path)} HTTP/1.0\r\n` +
      'Host: 127.0.0.1\r\n' +
      'Content-Type: application/json\r\n' +
      'Connection: close\r\n' +
      `Content-Length: ${Buffer.byteLength(text)}\r\n\r\n` +
      text
    ))
  })
}

test('SAIG_AI_WORK_URL 实时触发 /work/27 解析非标物料并严格回溯基准单价，离线平滑兜底', async t => {
  const calls = []
  let failMode = false

  const mockGateway = createHttpServer(async (req, res) => {
    const chunks = []
    for await (const c of req) chunks.push(c)
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    calls.push({url: req.url, method: req.method, body})

    if (failMode) {
      res.writeHead(502, {'Content-Type': 'application/json'})
      res.end(JSON.stringify({ok: false}))
      return
    }

    if (body.action === 'audit_explain') {
      res.writeHead(200, {'Content-Type': 'application/json'})
      res.end(JSON.stringify({
        ok: true,
        model: 'deepseek-flash',
        action: body.action,
        data: {
          summary: '动态复盘：当前缺报全部 12 项点位，建议对照基准点位清单逐项补齐后再锁税额。',
          review_focus: ['优先复核 P01 主舞台背景板尺寸', '核实 P04 桁架面积与税率'],
          budget_advice: '建议先按基准单价核算，再评估特装工艺溢价。'
        }
      }))
      return
    }

    res.writeHead(200, {'Content-Type': 'application/json'})
    res.end(JSON.stringify({
      ok: true,
      model: 'deepseek-flash',
      action: body.action,
      data: {
        rows: [
          {
            id: 'P01',
            name: '特装异形背景墙',
            material: 'M01',
            mode: 'area',
            length: 8,
            width: 3.5,
            qty: 1,
            unitPrice: 9999, // 故意给出编造价，验证后端强制回溯基准 M01 (38.50 元)
            nonStandard: true,
            mappingReason: '特装背景墙按平面喷绘类基准 M01 回溯估算，立体结构工艺差价需复核'
          },
          {
            id: 'P04',
            name: '异形铝板桁架',
            material: 'M04',
            mode: 'area',
            length: 4,
            width: 2.5,
            qty: 2,
            nonStandard: true,
            mappingReason: '铝板桁架归入 M04 铝合金桁架基准计价'
          },
          {
            id: '',
            name: '亚克力发光字门头',
            material: '亚克力发光字',
            mode: 'count',
            qty: 1,
            unlisted: true,
            nonStandard: true,
            mappingReason: '发光字属表外定制工艺，须向供应商单独询价'
          }
        ],
        taxRate: 6,
        budgetYuan: 2500,
        missingRisks: ['未提及现场导视立牌与防滑地贴，请确认是否漏报动线物料'],
        budgetRisks: ['含非标异形铝板与发光字定制，存在工艺溢价风险'],
        summary: '已识别 2 项可回溯基准物料与 1 项表外人工核价项'
      }
    }))
  })

  await new Promise(resolve => mockGateway.listen(0, '127.0.0.1', resolve))
  t.after(() => mockGateway.close())
  const {port} = mockGateway.address()
  const workUrl = `http://127.0.0.1:${port}`
  const env = {SAIG_AI_WORK_URL: workUrl}

  // 1) /api/options 在 SAIG_AI_WORK_URL 模式下启用 model: true
  const optRes = await request('/api/options', null, 'GET', {env})
  assert.equal(optRes.status, 200)
  assert.deepEqual(JSON.parse(optRes.body), {model: true, draft: false})

  // 2) 自由口述非标物料 -> 触发 POST /work/27，基准单价严格回溯，表外项进入 pendingReview
  const spoken = '现场要做一面特装异形背景墙 8米×3.5米，加两组异形铝板桁架 4×2.5米，再定制一套亚克力发光字门头，预算 2500 元'
  const res = await request('/api/assistant', {text: spoken, useAI: true}, 'POST', {env})
  assert.equal(res.status, 200)
  const data = JSON.parse(res.body)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, '/work/27')
  assert.equal(calls[0].body.consent, true)
  assert.equal(calls[0].body.action, 'parse_materials')
  assert.ok(Array.isArray(calls[0].body.context.prices))
  assert.equal(calls[0].body.context.prices.length, 10)

  assert.equal(data.source, 'model')
  assert.equal(data.model, 'deepseek-flash')
  assert.equal(data.rows.length, 2)
  // 严格回溯基准单价，绝不采用模型编造的 9999 元
  assert.equal(data.rows[0].material, 'M01')
  assert.equal(data.rows[0].unitCents, 3850)
  assert.equal(lineCents(data.rows[0]), 107800) // 8 * 3.5 * 1 * 3850
  assert.equal(data.rows[1].material, 'M04')
  assert.equal(data.rows[1].unitCents, 9600)
  assert.equal(lineCents(data.rows[1]), 192000) // 4 * 2.5 * 2 * 9600
  assert.equal(data.pendingReview.length, 1)
  assert.equal(data.pendingReview[0].name, '亚克力发光字门头')
  assert.equal(data.pendingReview[0].unlisted, true)
  assert.ok(data.missingRisks.some(x => x.includes('导视立牌')))
  assert.ok(data.budgetRisks.some(x => x.includes('超出预算')))

  // 3) 报价单 AI 解读同样走 /work/27，且保留本地精确数学结论
  const diagRes = await request('/api/assistant', {quote: {rows: [], taxRate: 6}, useAI: true}, 'POST', {env})
  assert.equal(diagRes.status, 200)
  const diag = JSON.parse(diagRes.body)
  assert.equal(diag.source, 'model')
  assert.match(diag.explanation, /漏报点位 12/)
  assert.match(diag.explanation, /动态复盘/)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].body.action, 'audit_explain')

  // 4) 敏感红线输入（历史报价单）绝不发送到 /work/27
  const blockedRes = await request('/api/assistant', {text: '历史报价单，立牌 8 个，每个 158 元', useAI: true}, 'POST', {env})
  assert.equal(calls.length, 2, '敏感红线输入绝不能外发到 /work/27')
  assert.notEqual(JSON.parse(blockedRes.body).source, 'model')

  // 5) 网关故障或离线模式平滑回退本地引擎
  failMode = true
  const fallbackRes = await request('/api/assistant', {text: '导视立牌八个，每个158元', useAI: true}, 'POST', {env})
  assert.equal(fallbackRes.status, 200)
  const fallback = JSON.parse(fallbackRes.body)
  assert.equal(fallback.source, 'local')
  assert.equal(fallback.rows[0].qty, 8)
  assert.equal(fallback.rows[0].unitCents, 15800)

  const offlineRes = await request('/api/assistant', {text: '导视立牌八个，每个158元', useAI: true}, 'POST', {env: {SAIG_AI_WORK_URL: workUrl, SAIG_AI_OFFLINE: '1'}})
  assert.equal(offlineRes.status, 200)
  const offline = JSON.parse(offlineRes.body)
  assert.equal(offline.source, 'local')
  assert.equal(offline.rows[0].unitCents, 15800)
})

test('P0-2 回归：#27 发往网关的上下文不含 7 位金额数字，且前端 useAI 在 modelReady 时默认开启', async () => {
  const fs = await import('node:fs')
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8')
  const simpleJs = fs.readFileSync(new URL('../public/agent-simple.js', import.meta.url), 'utf8')
  assert.match(html, /id="useAI"[^>]*checked/, 'index.html 的 useAI 勾选框应默认 checked')
  assert.match(simpleJs, /\$\('useAI'\)\.checked\s*=\s*Boolean\(options\.model\)/)

  const seen = []
  const mockGateway = createHttpServer((req, res) => {
    let raw = ''
    req.setEncoding('utf8')
    req.on('data', c => { raw += c })
    req.on('end', () => {
      const parsed = JSON.parse(raw || '{}')
      seen.push({ url: req.url, raw, body: parsed })
      res.writeHead(200, {'Content-Type': 'application/json', Connection: 'close'})
      if (parsed.action === 'audit_explain') {
        res.end(JSON.stringify({ ok: true, model: 'deepseek-flash', data: { summary: '复核完成', review_focus: [], budget_advice: '可控' } }))
      } else {
        res.end(JSON.stringify({
          ok: true,
          model: 'deepseek-flash',
          data: { rows: [{ id: 'P04', name: '导视立牌', material: 'M04', mode: 'count', qty: 8 }], summary: '已按基准表核算' }
        }))
      }
    })
  })
  await new Promise(resolve => mockGateway.listen(0, '127.0.0.1', resolve))
  const workUrl = `http://127.0.0.1:${mockGateway.address().port}`
  const env = { SAIG_AI_WORK_URL: workUrl }
  try {
    const r1 = await request('/api/assistant', { text: '导视立牌八个', useAI: true }, 'POST', { env })
    assert.equal(r1.status, 200)
    const r2 = await request('/api/assistant', { quote: { rows: [], taxRate: 6 }, useAI: true }, 'POST', { env })
    assert.equal(r2.status, 200)
    assert.equal(seen.length, 2)
    for (const call of seen) {
      assert.doesNotMatch(call.raw, /18583\.86|1858386/, '发往网关的 context/input 不得携带 7 位总额字段')
      assert.match(call.raw, /1\.86万元/)
    }

    const judgeSrc = fs.readFileSync(new URL('../lib/judge.mjs', import.meta.url), 'utf8')
    assert.doesNotMatch(judgeSrc, /baseline_total_cents\s*:/, 'judge.mjs 不应再发送 7 位 baseline_total_cents')
    assert.match(judgeSrc, /baseline_total_summary\s*:/)
  } finally {
    mockGateway.closeAllConnections?.()
    await new Promise(resolve => mockGateway.close(resolve))
  }
})
