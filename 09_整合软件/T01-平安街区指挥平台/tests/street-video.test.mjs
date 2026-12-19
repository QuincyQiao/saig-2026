import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import defaultApi, {
  PROVIDERS,
  StreetVideoError,
  validateStreetVideoBody,
  validateByokKey,
  buildStreetVideoPrompt,
  createStreetVideoService,
  startStreetVideo,
  getStreetVideoJob,
  fetchStreetVideoMedia,
} from '../lib/street-video.mjs'
import { SCENES, PLACES, LIGHTS, DENSITIES } from '../lib/street-image.mjs'

const BYOK_SAMPLE = ['zq', 'TEST', 'byok', 'KEY', '9x7w5v3u'].join('')
const JOB = 'ab12'.repeat(6)
const TOKEN = 'c'.repeat(48)
const MP4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(12), Buffer.alloc(2000, 7)])
const base = { provider: 'dashscope', scene: 'fall', place: 'bagong', light: 'day', density: 'low', consent: true }

/** 在临时 Unix socket 上启动 mock 网关，按 handler 自定义回包，并记录所有请求。 */
async function mockGateway(t, handler) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sv-'))
  const socketPath = path.join(dir, 'ai.sock')
  const seen = []
  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', c => chunks.push(c))
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      const rec = { method: req.method, url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : null }
      seen.push(rec)
      handler(rec, res)
    })
  })
  await new Promise(r => server.listen(socketPath, r))
  t.after(() => new Promise(r => server.close(() => { fs.rmSync(dir, { recursive: true, force: true }); r() })))
  return { socketPath, seen }
}

const json = (res, status, obj) => {
  const buf = Buffer.from(JSON.stringify(obj))
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': buf.length })
  res.end(buf)
}

function happyGateway(rec, res) {
  if (rec.method === 'POST' && rec.url === '/video/byok') {
    return json(res, 202, { ok: true, jobId: JOB, accessToken: TOKEN, status: 'pending', provider: rec.body.provider, syntheticOnly: true, aigcLabel: 'x' })
  }
  if (rec.url === `/video/byok/${JOB}?token=${TOKEN}`) {
    return json(res, 200, { ok: true, jobId: JOB, status: 'ready', provider: 'dashscope', bytes: MP4.length, duration: 5, syntheticOnly: true })
  }
  if (rec.url === `/video/byok/${JOB}/media?token=${TOKEN}`) {
    const range = rec.headers.range
    if (range === 'bytes=0-15') {
      res.writeHead(206, { 'Content-Type': 'video/mp4', 'Content-Range': `bytes 0-15/${MP4.length}`, 'Accept-Ranges': 'bytes', 'Content-Length': 16 })
      return res.end(MP4.subarray(0, 16))
    }
    if (range) {
      res.writeHead(416, { 'Content-Type': 'video/mp4', 'Content-Range': `bytes */${MP4.length}`, 'Content-Length': 0 })
      return res.end()
    }
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': MP4.length })
    return res.end(MP4)
  }
  json(res, 404, { ok: false, code: 'not-found', error: '任务不存在、已过期或访问令牌不匹配' })
}

const expectErr = async (fn, status, code) => {
  try {
    await fn()
  } catch (err) {
    assert.ok(err instanceof StreetVideoError, String(err))
    assert.equal(err.status, status)
    assert.equal(err.expose, true)
    if (code) assert.equal(err.code, code)
    assert.equal(String(err.message).includes(BYOK_SAMPLE.slice(2, 10)), false)
    return err
  }
  assert.fail('expected StreetVideoError')
}

test('PROVIDERS 冻结且只含 4 家内置厂商', () => {
  assert.deepEqual([...PROVIDERS], ['dashscope', 'ark', 'minimax', 'gemini'])
  assert.ok(Object.isFrozen(PROVIDERS))
  assert.equal(typeof defaultApi.startStreetVideo, 'function')
})

test('validateStreetVideoBody 严格白名单、默认值与拒绝多余字段', () => {
  assert.deepEqual(validateStreetVideoBody(base), {
    provider: 'dashscope', scene: 'fall', place: 'bagong', light: 'day', density: 'low', duration: 5, model: '',
  })
  assert.equal(validateStreetVideoBody({ ...base, duration: 6, model: 'wan2.2-t2v-plus' }).model, 'wan2.2-t2v-plus')
  assert.equal(validateStreetVideoBody({ ...base, model: '' }).model, '')
  for (const p of PROVIDERS) assert.equal(validateStreetVideoBody({ ...base, provider: p }).provider, p)
  const bad = [
    [null, 'bad-body'], [[], 'bad-body'], ['text', 'bad-body'], [new Map(), 'bad-body'],
    [{ ...base, consent: 'true' }, 'no-consent'], [{ ...base, consent: false }, 'no-consent'],
    [{ ...base, provider: 'openai' }, 'bad-enum'], [{ ...base, scene: 'face' }, 'bad-enum'],
    [{ ...base, place: 'x' }, 'bad-enum'], [{ ...base, light: 1 }, 'bad-enum'], [{ ...base, density: 'max' }, 'bad-enum'],
    [{ ...base, duration: 10 }, 'bad-duration'], [{ ...base, duration: '5' }, 'bad-duration'],
    [{ ...base, model: 'a b' }, 'bad-model'], [{ ...base, model: 'x' }, 'bad-model'], [{ ...base, model: 7 }, 'bad-model'],
    [{ ...base, provider: 'gemini', model: 'veo:evil' }, 'bad-model'],
    [{ ...base, prompt: '自由文本' }, 'unknown-field'], [{ ...base, image: null }, 'unknown-field'],
    [{ ...base, baseUrl: 'internal' }, 'unknown-field'], [{ ...base, [Symbol('x')]: 1 }, 'unknown-field'],
  ]
  for (const [body, code] of bad) {
    assert.throws(() => validateStreetVideoBody(body), e => e instanceof StreetVideoError && e.status === 400 && e.code === code, code)
  }
  const { consent, ...noConsent } = base
  assert.ok(consent)
  assert.throws(() => validateStreetVideoBody(noConsent), { status: 400, code: 'unknown-field' })
})

test('validateByokKey 长度、可见 ASCII、无空白', () => {
  assert.equal(validateByokKey(BYOK_SAMPLE), BYOK_SAMPLE)
  assert.equal(validateByokKey('x'.repeat(256)).length, 256)
  assert.throws(() => validateByokKey(''), { status: 401, code: 'no-key' })
  assert.throws(() => validateByokKey(undefined), { status: 401, code: 'no-key' })
  for (const k of ['short', 'x'.repeat(257), 'has space1', 'line\nbreak1', 'tab\tbreak1', '中文密钥中文密钥', 12345678, {}]) {
    const err = (() => { try { validateByokKey(k) } catch (e) { return e } })()
    assert.equal(err.status, 400)
    assert.equal(err.code, 'bad-key')
    if (typeof k === 'string') assert.equal(err.message.includes(k), false)
  }
})

test('buildStreetVideoPrompt 全组合 ≤900、远景背影、无链接', () => {
  for (const scene of SCENES) for (const place of PLACES) for (const light of LIGHTS) for (const density of DENSITIES) {
    for (const duration of [5, 6]) {
      const p = buildStreetVideoPrompt({ scene, place, light, density, duration })
      assert.ok(p.length <= 900, `${p.length}`)
      assert.match(p, /fixed high-angle/)
      assert.match(p, /no recognizable faces/)
      assert.match(p, /no watermark/)
      assert.match(p, new RegExp(`${duration} seconds`))
      assert.doesNotMatch(p, /https?:|www\./)
    }
  }
  assert.match(buildStreetVideoPrompt({ scene: 'crowd', place: 'river', light: 'dusk', density: 'high' }), /5 seconds/)
  assert.throws(() => buildStreetVideoPrompt({ scene: 'x', place: 'river', light: 'dusk', density: 'high' }), { status: 400 })
})

test('startStreetVideo 经 socket 转发：模板提示词、密钥仅在请求头、回包规范化', async (t) => {
  const gw = await mockGateway(t, happyGateway)
  const svc = createStreetVideoService({ socketPath: gw.socketPath })
  const r = await svc.startStreetVideo({ ...base, provider: 'minimax', duration: 6 }, BYOK_SAMPLE)
  assert.deepEqual(r, {
    ok: true, jobId: JOB, accessToken: TOKEN, status: 'pending', provider: 'minimax', syntheticOnly: true,
    aigcLabel: 'AI 生成 · 合成演练 · 自带密钥实测',
  })
  const rec = gw.seen[0]
  assert.equal(rec.method, 'POST')
  assert.equal(rec.url, '/video/byok')
  assert.equal(rec.headers['x-byok-key'], BYOK_SAMPLE)
  assert.deepEqual(Object.keys(rec.body).sort(), ['consent', 'duration', 'model', 'order', 'prompt', 'provider'])
  assert.equal(rec.body.consent, true)
  assert.equal(rec.body.order, 'T01')
  assert.equal(rec.body.duration, 6)
  assert.equal(rec.body.prompt, buildStreetVideoPrompt({ scene: 'fall', place: 'bagong', light: 'day', density: 'low', duration: 6 }))
  assert.equal(JSON.stringify(rec.body).includes(BYOK_SAMPLE), false)
  assert.equal(JSON.stringify(r).includes(BYOK_SAMPLE), false)
})

test('非法参数 400 / 缺密钥 401 均不触达网关', async (t) => {
  const gw = await mockGateway(t, happyGateway)
  const svc = createStreetVideoService({ socketPath: gw.socketPath })
  await expectErr(() => svc.startStreetVideo({ ...base, extra: 1 }, BYOK_SAMPLE), 400, 'unknown-field')
  await expectErr(() => svc.startStreetVideo(base, ''), 401, 'no-key')
  await expectErr(() => svc.startStreetVideo(base, 'bad key 123'), 400, 'bad-key')
  await expectErr(() => svc.getStreetVideoJob('XYZ', TOKEN), 400, 'bad-id')
  await expectErr(() => svc.getStreetVideoJob(JOB, 'nothex'), 400, 'bad-id')
  await expectErr(() => svc.getStreetVideoJob(JOB + '/../x', TOKEN), 400, 'bad-id')
  await expectErr(() => svc.fetchStreetVideoMedia(JOB, TOKEN + 'z'), 400, 'bad-id')
  assert.equal(gw.seen.length, 0)
})

test('离线或未配置 socket 返回 503，网关不可达返回 503', async () => {
  const off = createStreetVideoService({ socketPath: '/nonexistent.sock', offline: () => true })
  await expectErr(() => off.startStreetVideo(base, BYOK_SAMPLE), 503, 'offline')
  await expectErr(() => off.getStreetVideoJob(JOB, TOKEN), 503, 'offline')
  await expectErr(() => off.fetchStreetVideoMedia(JOB, TOKEN), 503, 'offline')
  await expectErr(() => createStreetVideoService({}).startStreetVideo(base, BYOK_SAMPLE), 503, 'offline')
  const dead = createStreetVideoService({ socketPath: path.join(os.tmpdir(), 'sv-missing-' + process.pid + '.sock') })
  await expectErr(() => dead.startStreetVideo(base, BYOK_SAMPLE), 503, 'net-error')
})

test('网关错误透传状态码，回显含密钥片段时改用通用文案', async (t) => {
  let reply = [401, { ok: false, code: 'auth', error: '上游拒绝了该密钥' }]
  const gw = await mockGateway(t, (rec, res) => json(res, reply[0], reply[1]))
  const svc = createStreetVideoService({ socketPath: gw.socketPath })
  let err = await expectErr(() => svc.startStreetVideo(base, BYOK_SAMPLE), 401, 'auth')
  assert.equal(err.message, '上游拒绝了该密钥')
  reply = [401, { ok: false, code: 'auth', error: 'invalid key ' + BYOK_SAMPLE.slice(3, 11) }]
  err = await expectErr(() => svc.startStreetVideo(base, BYOK_SAMPLE), 401, 'auth')
  assert.equal(err.message.includes(BYOK_SAMPLE.slice(3, 11)), false)
  reply = [429, { ok: false, code: 'busy', error: '同时进行的视频任务已满，请稍后再试' }]
  await expectErr(() => svc.startStreetVideo(base, BYOK_SAMPLE), 429, 'busy')
  reply = [500, { ok: false }]
  await expectErr(() => svc.startStreetVideo(base, BYOK_SAMPLE), 502)
  reply = [202, { ok: true, jobId: 'bad', accessToken: TOKEN }]
  await expectErr(() => svc.startStreetVideo(base, BYOK_SAMPLE), 502, 'bad-payload')
  reply = [404, { ok: false, code: 'not-found', error: '任务不存在、已过期或访问令牌不匹配' }]
  await expectErr(() => svc.getStreetVideoJob(JOB, TOKEN), 404, 'not-found')
  reply = [200, { ok: true, jobId: JOB, status: 'failed', error: 'leak Bearer ' + BYOK_SAMPLE }]
  const failed = await svc.getStreetVideoJob(JOB, TOKEN)
  assert.equal(failed.status, 'failed')
  assert.equal(failed.error.includes(BYOK_SAMPLE), false)
  assert.equal(failed.mediaUrl, undefined)
  reply = [200, { ok: true, jobId: JOB, status: 'running', provider: 'ark' }]
  const running = await svc.getStreetVideoJob(JOB, TOKEN)
  assert.equal(running.status, 'running')
  assert.equal(running.mediaUrl, undefined)
  assert.equal(gw.seen.every(r => r.method !== 'GET' || !('x-byok-key' in r.headers)), true)
})

test('getStreetVideoJob ready 时补同源 mediaUrl', async (t) => {
  const gw = await mockGateway(t, happyGateway)
  const svc = createStreetVideoService({ socketPath: gw.socketPath })
  const job = await svc.getStreetVideoJob(JOB, TOKEN)
  assert.equal(job.status, 'ready')
  assert.equal(job.bytes, MP4.length)
  assert.equal(job.syntheticOnly, true)
  assert.equal(job.aigcLabel, 'AI 生成 · 合成演练 · 自带密钥实测')
  assert.equal(job.mediaUrl, './api/street/video/jobs/' + JOB + '/media?token=' + TOKEN)
  assert.equal(gw.seen[0].url, `/video/byok/${JOB}?token=${TOKEN}`)
})

test('fetchStreetVideoMedia 全量 200、Range 206 转发、416、HEAD 与类型校验', async (t) => {
  const gw = await mockGateway(t, happyGateway)
  const svc = createStreetVideoService({ socketPath: gw.socketPath })
  const full = await svc.fetchStreetVideoMedia(JOB, TOKEN)
  assert.equal(full.status, 200)
  assert.equal(full.headers['Content-Type'], 'video/mp4')
  assert.equal(full.headers['Accept-Ranges'], 'bytes')
  assert.equal(full.headers['Content-Length'], String(MP4.length))
  assert.ok(Buffer.isBuffer(full.body) && full.body.equals(MP4))
  const part = await svc.fetchStreetVideoMedia(JOB, TOKEN, 'bytes=0-15')
  assert.equal(part.status, 206)
  assert.equal(part.headers['Content-Range'], `bytes 0-15/${MP4.length}`)
  assert.ok(part.body.equals(MP4.subarray(0, 16)))
  assert.equal(gw.seen.at(-1).headers.range, 'bytes=0-15')
  const outOfRange = await svc.fetchStreetVideoMedia(JOB, TOKEN, 'bytes=99999-')
  assert.equal(outOfRange.status, 416)
  assert.equal(outOfRange.headers['Content-Range'], `bytes */${MP4.length}`)
  const ignored = await svc.fetchStreetVideoMedia(JOB, TOKEN, 'bytes=0-1\r\nX: y')
  assert.equal(ignored.status, 200)
  assert.equal(gw.seen.at(-1).headers.range, undefined)
  const head = await svc.fetchStreetVideoMedia(JOB, TOKEN, undefined, 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.body.length, 0)
  assert.equal(head.headers['Content-Length'], String(MP4.length))
  await expectErr(() => svc.fetchStreetVideoMedia(JOB, 'd'.repeat(48)), 404)
})

test('媒体回包非 MP4 被拦截', async (t) => {
  let mode = 'html'
  const gw = await mockGateway(t, (rec, res) => {
    if (mode === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<html></html>') }
    res.writeHead(200, { 'Content-Type': 'video/mp4' })
    res.end(Buffer.alloc(100, 1))
  })
  const svc = createStreetVideoService({ socketPath: gw.socketPath })
  await expectErr(() => svc.fetchStreetVideoMedia(JOB, TOKEN), 502, 'bad-mime')
  mode = 'nomagic'
  await expectErr(() => svc.fetchStreetVideoMedia(JOB, TOKEN), 502, 'bad-magic')
})

test('默认导出读取 SAIG_AI_SOCKET / SAIG_AI_OFFLINE', async (t) => {
  const gw = await mockGateway(t, happyGateway)
  const saved = { s: process.env.SAIG_AI_SOCKET, o: process.env.SAIG_AI_OFFLINE }
  t.after(() => {
    for (const [k, v] of [['SAIG_AI_SOCKET', saved.s], ['SAIG_AI_OFFLINE', saved.o]]) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v
    }
  })
  process.env.SAIG_AI_SOCKET = gw.socketPath
  delete process.env.SAIG_AI_OFFLINE
  const r = await startStreetVideo({ ...base, provider: 'gemini' }, BYOK_SAMPLE)
  assert.equal(r.provider, 'gemini')
  assert.equal((await getStreetVideoJob(r.jobId, r.accessToken)).status, 'ready')
  assert.equal((await fetchStreetVideoMedia(r.jobId, r.accessToken, 'bytes=0-15')).status, 206)
  process.env.SAIG_AI_OFFLINE = '1'
  await expectErr(() => startStreetVideo(base, BYOK_SAMPLE), 503, 'offline')
  await expectErr(() => defaultApi.getStreetVideoJob(JOB, TOKEN), 503, 'offline')
})

test('并发上限 429', async (t) => {
  const held = []
  const gw = await mockGateway(t, (rec, res) => held.push(res))
  const svc = createStreetVideoService({ socketPath: gw.socketPath, maxConcurrent: 1 })
  const first = svc.startStreetVideo(base, BYOK_SAMPLE)
  await new Promise(r => setTimeout(r, 50))
  await expectErr(() => svc.startStreetVideo(base, BYOK_SAMPLE), 429, 'busy')
  json(held[0], 202, { ok: true, jobId: JOB, accessToken: TOKEN, status: 'pending' })
  assert.equal((await first).jobId, JOB)
})

test('源码零外部链接、零本机路径、零密钥', () => {
  const src = fs.readFileSync(fileURLToPath(new URL('../lib/street-video.mjs', import.meta.url)), 'utf8')
  assert.doesNotMatch(src, /https?:\/\//i)
  assert.doesNotMatch(src, /\/(?:Users|Volumes|home)\//)
  assert.doesNotMatch(src, /\b(?:sk-|AIza|ghp_|AKIA)[A-Za-z0-9_-]{8,}/)
  assert.doesNotMatch(src, /console\.|process\.stdout|writeFile|appendFile/)
})
