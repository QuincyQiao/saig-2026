import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { once } from 'node:events'
import {
  generateStreet, createStreetImageService, validateStreetBody, buildStreetPrompt, parseGatewayReply,
  SCENES, PLACES, LIGHTS, DENSITIES, StreetImageError,
} from '../lib/street-image.mjs'

const ok = { scene: 'crowd', place: 'bagong', light: 'day', density: 'medium', consent: true }

function png(width, height, pad = 2048) {
  const ihdr = Buffer.alloc(25)
  ihdr.writeUInt32BE(13, 0); ihdr.write('IHDR', 4, 'latin1')
  ihdr.writeUInt32BE(width, 8); ihdr.writeUInt32BE(height, 12)
  ihdr[16] = 8; ihdr[17] = 2
  const iend = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82])
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ihdr, Buffer.alloc(pad), iend])
}
function jpeg(width, height, pad = 2048) {
  const sof = Buffer.from([0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0])
  return Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0]), sof, Buffer.alloc(pad), Buffer.from([0xff, 0xd9])])
}

async function fakeGateway(t, handler) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't01si-'))
  const sock = path.join(dir, 'ai.sock')
  const calls = []
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      calls.push({ method: req.method, url: req.url, body })
      handler(req, res, body, calls.length)
    })
  })
  server.listen(sock)
  await once(server, 'listening')
  t.after(() => { server.closeAllConnections?.(); server.close(); fs.rmSync(dir, { recursive: true, force: true }) })
  return { sock, calls }
}
const json = (res, code, obj) => {
  const blob = Buffer.from(JSON.stringify(obj))
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': blob.length })
  res.end(blob)
}

test('严格拒绝非法入参', () => {
  const bad = [
    null, undefined, 'x', [], 42,
    { ...ok, consent: false },
    { ...ok, consent: 'true' },
    { scene: 'crowd', place: 'bagong', light: 'day', density: 'medium' },
    { ...ok, prompt: '任意文字' },
    { ...ok, image: 'data:image/png;base64,AAAA' },
    { ...ok, style: 'x' },
    { ...ok, scene: 'riot' },
    { ...ok, scene: 'CROWD' },
    { ...ok, place: 'hankou' },
    { ...ok, light: 'night' },
    { ...ok, density: 2 },
    { ...ok, scene: ['crowd'] },
    Object.assign(Object.create({ evil: 1 }), ok),
    JSON.parse('{"scene":"crowd","place":"bagong","light":"day","density":"medium","consent":true,"__proto__":{"x":1}}'),
    { ...ok, [Symbol('s')]: 1 },
  ]
  for (const body of bad) {
    assert.throws(() => validateStreetBody(body), err => err instanceof StreetImageError && err.status === 400 && /[一-龥]/.test(err.message), JSON.stringify(body))
  }
})

test('全部枚举组合都能生成安全模板，且不含敏感字眼或用户文本', () => {
  const banned = /人脸|面部|面孔|五官|脸|身份|识别|监控|摄像头|证件|车牌|号码|姓名|真实|警|抓捕|血|暴力|武器|http|\/Users\/|\/Volumes\//
  let n = 0
  for (const scene of SCENES) for (const place of PLACES) for (const light of LIGHTS) for (const density of DENSITIES) {
    const p = buildStreetPrompt(validateStreetBody({ scene, place, light, density, consent: true }))
    assert.ok(p.length > 80 && p.length <= 800)
    assert.doesNotMatch(p, banned, `${scene}/${place}/${light}/${density}`)
    assert.match(p, /武汉/)
    assert.match(p, /虚构/)
    assert.match(p, /背影/)
    assert.match(p, /高机位/)
    assert.match(p, /拼贴/)
    n++
  }
  assert.equal(n, 10 * 3 * 3 * 3)
})

test('模拟 socket 成功：只发模板文字、T01、consent、16:9，返回 data URL 并透传网关缓存标记', async t => {
  const img = png(1536, 1024)
  const gw = await fakeGateway(t, (req, res, body, n) => json(res, 200, { ok: true, mime: 'image/png', b64: img.toString('base64'), cached: n > 1, aigc_label: 'AI辅助生成', provider: 'x', model: 'y' }))
  const svc = createStreetImageService({ socketPath: gw.sock, cacheSize: 0 })
  const r = await svc.generateStreet({ ...ok })
  assert.deepEqual(Object.keys(r).sort(), ['cached', 'image'])
  assert.equal(r.cached, false)
  assert.equal(r.image, `data:image/png;base64,${img.toString('base64')}`)
  assert.equal(gw.calls.length, 1)
  const call = gw.calls[0]
  assert.equal(call.method, 'POST')
  assert.equal(call.url, '/image')
  assert.deepEqual(Object.keys(call.body).sort(), ['aspect', 'consent', 'order', 'prompt'])
  assert.equal(call.body.consent, true)
  assert.equal(call.body.order, 'T01')
  assert.equal(call.body.aspect, '16:9')
  assert.equal(call.body.prompt, buildStreetPrompt(ok))
  const again = await svc.generateStreet({ ...ok })
  assert.equal(again.cached, true, '网关缓存命中时如实标记')
})

test('JPEG 成功与本地缓存命中不再访问网关', async t => {
  const img = jpeg(1280, 720)
  const gw = await fakeGateway(t, (req, res) => json(res, 200, { ok: true, mime: 'image/jpeg', b64: img.toString('base64'), cached: false }))
  const svc = createStreetImageService({ socketPath: gw.sock })
  const body = { scene: 'fall', place: 'river', light: 'dusk', density: 'low', consent: true }
  const a = await svc.generateStreet(body)
  assert.match(a.image, /^data:image\/jpeg;base64,/)
  assert.equal(a.cached, false)
  const b = await svc.generateStreet({ ...body })
  assert.equal(b.cached, true)
  assert.equal(b.image, a.image)
  assert.equal(gw.calls.length, 1)
})

test('模拟 socket 失败：上游错误、坏格式、类型不符、竖图、过小均抛安全中文错误', async t => {
  const cases = [
    [(res) => json(res, 502, {}), 502],
    [(res) => json(res, 429, {}), 429],
    [(res) => json(res, 422, {}), 422],
    [(res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end('<html>') }, 502],
    [(res) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end('{oops') }, 502],
    [(res) => json(res, 200, { ok: false }), 502],
    [(res) => json(res, 200, { ok: true, mime: 'image/svg+xml', b64: png(1600, 900).toString('base64') }), 502],
    [(res) => json(res, 200, { ok: true, mime: 'image/jpeg', b64: png(1600, 900).toString('base64') }), 502],
    [(res) => json(res, 200, { ok: true, mime: 'image/png', b64: png(900, 1600).toString('base64') }), 502],
    [(res) => json(res, 200, { ok: true, mime: 'image/png', b64: png(1600, 900, 0).toString('base64') }), 502],
    [(res) => json(res, 200, { ok: true, mime: 'image/png', b64: '###not-base64###' }), 502],
    [(res) => res.destroy(), 503],
  ]
  for (const [handler, status] of cases) {
    const gw = await fakeGateway(t, (req, res) => handler(res))
    const svc = createStreetImageService({ socketPath: gw.sock, cacheSize: 0 })
    await assert.rejects(svc.generateStreet({ ...ok }), err => {
      assert.ok(err instanceof StreetImageError)
      assert.equal(err.status, status)
      assert.match(err.message, /[一-龥]/)
      assert.doesNotMatch(err.message, /sock|\/|Error|ECONN|http/i)
      return true
    })
  }
})

test('超大响应被截断拒绝', async t => {
  const gw = await fakeGateway(t, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    const chunk = Buffer.alloc(1024 * 1024, 65)
    let i = 0
    const pump = () => { while (i++ < 20) { if (!res.write(chunk)) return res.once('drain', pump) } res.end() }
    res.on('error', () => {})
    pump()
  })
  const svc = createStreetImageService({ socketPath: gw.sock })
  await assert.rejects(svc.generateStreet({ ...ok }), err => err.status === 502 && /大小/.test(err.message))
})

test('超时返回 504', async t => {
  const gw = await fakeGateway(t, () => {})
  const svc = createStreetImageService({ socketPath: gw.sock, timeoutMs: 1000 })
  await assert.rejects(svc.generateStreet({ ...ok }), err => err.status === 504)
})

test('socket 不存在与离线模式返回 503', async () => {
  const missing = createStreetImageService({ socketPath: path.join(os.tmpdir(), 'no-such-t01.sock') })
  await assert.rejects(missing.generateStreet({ ...ok }), err => err.status === 503)
  const none = createStreetImageService({ socketPath: '' })
  await assert.rejects(none.generateStreet({ ...ok }), err => err.status === 503)
  const prev = process.env.SAIG_AI_OFFLINE
  process.env.SAIG_AI_OFFLINE = '1'
  try { await assert.rejects(generateStreet({ ...ok }), err => err.status === 503) }
  finally { if (prev === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prev }
  await assert.rejects(generateStreet({ ...ok, extra: 1 }), err => err.status === 400)
})

test('并发上限、同组合合并与频率限制', async t => {
  const img = png(1536, 1024)
  const pending = []
  const gw = await fakeGateway(t, (req, res) => pending.push(() => json(res, 200, { ok: true, mime: 'image/png', b64: img.toString('base64') })))
  let clock = 0
  const svc = createStreetImageService({ socketPath: gw.sock, maxConcurrent: 2, perWindow: 3, windowMs: 60_000, cacheSize: 0, now: () => clock })
  const a = svc.generateStreet({ ...ok })
  const a2 = svc.generateStreet({ ...ok })
  const b = svc.generateStreet({ ...ok, scene: 'queue' })
  await assert.rejects(svc.generateStreet({ ...ok, scene: 'parcel' }), err => err.status === 429)
  while (pending.length < 2) await new Promise(r => setImmediate(r))
  pending.splice(0).forEach(f => f())
  const [ra, ra2, rb] = await Promise.all([a, a2, b])
  assert.equal(ra.cached, false)
  assert.equal(ra2.cached, true)
  assert.equal(ra2.image, ra.image)
  assert.ok(rb.image)
  assert.equal(gw.calls.length, 2)
  const c = svc.generateStreet({ ...ok, scene: 'umbrella' })
  while (pending.length < 1) await new Promise(r => setImmediate(r))
  pending.splice(0).forEach(f => f())
  await c
  await assert.rejects(svc.generateStreet({ ...ok, scene: 'bicycle' }), err => err.status === 429 && /频繁/.test(err.message))
  clock = 60_000
  const d = svc.generateStreet({ ...ok, scene: 'bicycle' })
  while (pending.length < 1) await new Promise(r => setImmediate(r))
  pending.splice(0).forEach(f => f())
  assert.ok((await d).image)
})

test('parseGatewayReply 直接校验', () => {
  const b64 = png(1600, 900).toString('base64')
  assert.equal(parseGatewayReply(200, 'application/json; charset=utf-8', JSON.stringify({ ok: true, mime: 'image/png', b64, cached: 'yes' })).cached, false)
  assert.throws(() => parseGatewayReply(200, 'application/json', JSON.stringify({ ok: true, mime: 'image/png', b64: b64 + '=' })), err => err.status === 502)
})
