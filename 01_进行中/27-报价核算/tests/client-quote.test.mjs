import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import {Duplex} from 'node:stream'
import {mkdtempSync, readFileSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {makeServer} from '../server.mjs'
import {simulate} from '../lib/audit.mjs'

function request(path, body, method = body == null ? 'GET' : 'POST', options = {}, {host = '127.0.0.1', origin = ''} = {}) {
  const server = makeServer(options)
  const text = body == null ? '' : typeof body === 'string' ? body : JSON.stringify(body)
  return new Promise((resolve, reject) => {
    const chunks = []
    const socket = new Duplex({
      read() {},
      write(chunk, encoding, cb) {chunks.push(chunk); cb()}
    })
    socket.on('error', reject)
    socket.on('finish', () => {
      const raw = Buffer.concat(chunks).toString()
      const idx = raw.indexOf('\r\n\r\n')
      const headerBlock = raw.slice(0, idx)
      const content = raw.slice(idx + 4)
      const lines = headerBlock.split('\r\n')
      const status = Number(lines[0].split(' ')[1])
      const headers = {}
      for (const line of lines.slice(1)) {
        const sep = line.indexOf(':')
        if (sep > 0) headers[line.slice(0, sep).trim().toLowerCase()] = line.slice(sep + 1).trim()
      }
      resolve({status, headers, body: content})
      socket.destroy()
    })
    server.emit('connection', socket)
    const extra = origin ? `Origin: ${origin}\r\n` : ''
    socket.push(Buffer.from(
      `${method} ${encodeURI(path)} HTTP/1.0\r\n` +
      `Host: ${host}\r\n` +
      'Content-Type: application/json\r\n' +
      extra +
      'Connection: close\r\n' +
      `Content-Length: ${Buffer.byteLength(text)}\r\n\r\n` +
      text
    ))
  })
}

function makeTempFiles(t) {
  const dir = mkdtempSync(join(tmpdir(), 'saig27-cq-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  return {
    auditFile: join(dir, 'judge-audit.json'),
    clientQuotesFile: join(dir, 'client-quotes.json')
  }
}

test('局域网私网 IPv4 同源放行、跨站 Origin 严格 403、分屏路由与私有模块隐藏', async t => {
  const files = makeTempFiles(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, ...files}

  for (const [host, origin] of [
    ['192.168.1.25:8827', 'http://192.168.1.25:8827'],
    ['10.10.2.8:8827', 'http://10.10.2.8:8827'],
    ['172.16.0.9:8827', 'http://172.16.0.9:8827']
  ]) {
    const ok = await request('/api/meta', null, 'GET', opts, {host, origin})
    assert.equal(ok.status, 200)
    assert.equal(JSON.parse(ok.body).ok, true)
  }

  for (const [host, origin] of [
    ['192.168.1.25:8827', 'https://evil.example'],
    ['192.168.1.25:8827', 'http://192.168.1.99:8827'],
    ['127.0.0.1:8827', 'http://192.168.1.25:8827'],
    ['8.8.8.8:8827', 'http://8.8.8.8:8827']
  ]) {
    const blocked = await request('/api/meta', null, 'GET', opts, {host, origin})
    assert.equal(blocked.status, 403)
  }

  for (const p of ['/split', '/split.html', '/qr.js', '/dual-shell.css', '/quote/CQ-20261218-TEST']) {
    const r = await request(p, null, 'GET', opts)
    assert.equal(r.status, 200, `${p} should return 200`)
    assert.match(r.headers['content-security-policy'], /frame-ancestors 'self'/)
  }

  assert.equal((await request('/lib/client-quotes.mjs', null, 'GET', opts)).status, 404)
})

test('对外正式报价单核验门禁、严格白名单脱敏与落盘', async t => {
  const files = makeTempFiles(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, ...files}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)

  // 未核对通过的错漏单不允许直接生成对外正式报价单
  const dirtyRes = await request('/api/client-quotes', {quote: simulate(base)}, 'POST', opts)
  assert.equal(dirtyRes.status, 400)

  // 包含隐私手机号或历史底价红线时必须 403 拦截
  const redlineQuote = structuredClone(base.quote)
  redlineQuote.rows[0].name = '客户底价外传 13800138000'
  const redRes = await request('/api/client-quotes', {quote: redlineQuote}, 'POST', opts)
  assert.equal(redRes.status, 403)

  // 核对通过的标准报价单成功生成，且严格脱敏剔除底价与核错记录
  const pubRes = await request('/api/client-quotes', {quote: base.quote, projectTitle: '江城造物节'}, 'POST', opts)
  assert.equal(pubRes.status, 200)
  const pub = JSON.parse(pubRes.body)
  assert.equal(pub.ok, true)
  assert.equal(pub.quote.totalCents, 1858386)
  assert.equal(pub.quote.status, 'pending')

  const getRes = await request(`/api/client-quotes/${pub.quote.id}`, null, 'GET', opts)
  assert.equal(getRes.status, 200)
  const got = JSON.parse(getRes.body).quote
  assert.equal(got.id, pub.quote.id)
  for (const forbiddenKey of ['baseline', 'issues', 'override', 'judgement', 'risk_flags', 'reasoning', 'reference']) {
    assert.equal(forbiddenKey in got, false, `脱敏对外报价单不应包含 ${forbiddenKey}`)
  }
  assert.equal('material' in got.rows[0], false, '对外行项目不应暴露内部基准编码')
  assert.equal(got.rows[0].materialName, '高清喷绘布')
})

test('客户在线议价与确认签认实时落盘，且隐私输入触发红线拦截', async t => {
  const files = makeTempFiles(t)
  const opts = {env: {SAIG_AI_OFFLINE: '1'}, ...files}
  const base = JSON.parse((await request('/api/baseline', null, 'GET', opts)).body)

  const pub = JSON.parse((await request('/api/client-quotes', {quote: base.quote}, 'POST', opts)).body)
  const qid = pub.quote.id

  // 议价中含手机号触发 403 拦截且不落盘
  const badPii = await request(`/api/client-quotes/${qid}/respond`, {
    action: 'negotiate',
    clientName: '李总',
    note: '请联系 13912345678 沟通优惠'
  }, 'POST', opts)
  assert.equal(badPii.status, 403)
  assert.equal(JSON.stringify(new SqlState(files.clientQuotesFile).read()).includes('139'+'12345678'), false)

  // 正常提交议价诉求
  const negRes = await request(`/api/client-quotes/${qid}/respond`, {
    action: 'negotiate',
    clientName: '主办方采购组',
    expectedTotalYuan: '18000',
    note: '希望含税总价控制在 18,000 元以内'
  }, 'POST', opts)
  assert.equal(negRes.status, 200)
  const neg = JSON.parse(negRes.body).quote
  assert.equal(neg.status, 'negotiating')
  assert.equal(neg.clientResponse.expectedTotalCents, 1800000)

  // 客户最终确认签认，并用新 server 实例模拟重启校验持久化
  const confRes = await request(`/api/client-quotes/${qid}/respond`, {
    action: 'confirm',
    clientName: '主办方项目总监'
  }, 'POST', opts)
  assert.equal(confRes.status, 200)
  assert.equal(JSON.parse(confRes.body).quote.status, 'confirmed')

  const reloadRes = await request(`/api/client-quotes/${qid}`, null, 'GET', opts)
  assert.equal(reloadRes.status, 200)
  const reloaded = JSON.parse(reloadRes.body).quote
  assert.equal(reloaded.status, 'confirmed')
  assert.equal(reloaded.clientResponse.clientName, '主办方项目总监')
})
