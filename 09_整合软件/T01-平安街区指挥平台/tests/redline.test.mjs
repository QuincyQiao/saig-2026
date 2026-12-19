import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { setup } from './http.mjs'
import { seed } from '../lib/core.mjs'
import { searchCaptures } from '../lib/trace-search.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const stateText = (dir) => JSON.stringify(new SqlState(path.join(dir,'district')).read())
test('所有写接口统一深层拦截图片、文件和非 JSON 载荷，不落盘', async (t) => {
  const { post, call, dataDir } = await setup(t)
  const before = stateText(dataDir)
  const base = '/api/alerts/' + seed.alerts[0].id
  for (const route of [
    '/api/alerts/ingest',
    base + '/review',
    base + '/override',
    base + '/dispatch',
    base + '/patrol-report',
    '/api/trace',
    '/api/search',
    '/api/search/export',
    '/api/synth/run',
    '/api/ai/judge',
    '/api/reset',
    '/unknown',
  ]) {
    for (const key of ['image', 'imageBase64', 'imageDataUrl', 'dataUrl', 'file', 'buffer', 'Image_Base64']) {
      const r = await post(route, { metadata: [{ [key]: null }] }, 400)
      assert.match(r.error, /禁止上传/)
    }
  }
  for (const content of [
    'multipart/form-data; boundary=separator',
    'image/png',
    'image/svg+xml',
    'application/octet-stream',
  ]) {
    const r = await post('/api/alerts/ingest', 'binary', 400, { 'content-type': content })
    assert.match(r.error, /合成演练/)
  }
  await call('PUT', '/api/config/08', { image: null }, 400)
  await call('PATCH', '/api/captures/CAP-001/review', { file: 'abc' }, 400)
  await post('/api/reset', { note: 'data:image/png;base64,abc' }, 400)
  await post('/api/synth/run', { module: '#03', image: 'a'.repeat(280000) }, 400)
  await post('/api/alerts/ingest', '{bad', 400)
  assert.equal(stateText(dataDir), before)
})
test('检索、导出、演练、跨镜拒绝身份与未知姓名，零回显零落盘', async (t) => {
  const { post, dataDir } = await setup(t)
  const before = stateText(dataDir)
  for (const q of [
    '姓名查询',
    '张三',
    '李明穿红衣',
    '王小华',
    '身份证号',
    '人 脸 检 索',
    '查人',
    '手机号',
    '138' + '0000' + '1234',
    '４２０１０２１９９００１０１００２Ｘ',
    '查这个人的身份',
    '他是谁',
    '证件照片',
    '护照',
    'face match',
  ]) {
    assert.throws(() => searchCaptures({ q }), { status: 422 })
    for (const url of ['/api/search', '/api/search/export', '/api/synth/run']) {
      const r = await post(url, url === '/api/synth/run' ? { module: '#09', queryText: q } : { q }, 422)
      assert.equal(r.ok, false)
      assert.doesNotMatch(r.error, /李明|王小华|1234/)
    }
  }
  await post('/api/search', { q: '红色上衣', name: '示例' }, 422)
  await post('/api/trace', { appearance: { faceId: 'x' } }, 422)
  await post('/api/alerts/ingest', { module: '#09', pointId: 'PT-01', metrics: { queryText: '赵子明' } }, 422)
  await post('/api/ai/judge', { scenario: { module: '#09', metrics: { queryText: '查人' } } }, 422)
  assert.equal(stateText(dataDir), before)
  for (const capture of seed.captures) {
    assert.equal(capture.maskTopRatio, 0.22)
    assert.doesNotMatch(
      JSON.stringify(capture),
      /"(?:name|personId|identity|face|idCard|phone|biometric|address)"\s*:/i,
    )
  }
})
test('遮面与包裹默认关闭、跨夜、边界、短停留、正常装束与入队门控', async (t) => {
  const { get, post, put } = await setup(t)
  const run = (caseType, captureTime = '23:00', durationSec = 31) =>
    post('/api/synth/run', { module: '#08', caseType, captureTime, durationSec, pushToBoard: true })
  const off = await run('full_mask_stay')
  assert.equal(off.gate, 'off')
  assert.equal(off.alert, null)
  const incoming = { module: '#08', pointId: 'PT-01', caseType: 'oversize_parcel', captureTime: '23:00' }
  await post('/api/alerts/ingest', incoming, 422)
  await put('/api/config/08', { enabled: true, start: '22:30', end: '02:00', minStaySec: 30 })
  const outside = await run('oversize_parcel', '02:01')
  assert.equal(outside.gate, 'outside')
  assert.equal(outside.triggered, false)
  await post('/api/alerts/ingest', { ...incoming, captureTime: '12:00' }, 422)
  for (const type of ['hanfu', 'cosplay', 'cap_mask']) {
    const r = await run(type)
    assert.equal(r.triggered, false)
    assert.equal(r.suggestedAlert, null)
    assert.deepEqual(r.detections, [])
    assert.doesNotMatch(JSON.stringify(r), new RegExp(type))
    await post('/api/alerts/ingest', { ...incoming, caseType: type }, 422)
  }
  assert.equal((await run('full_mask_stay', '22:30', 29)).triggered, false)
  assert.equal((await get('/api/alerts')).total, 18)
  assert.ok((await run('full_mask_stay', '22:30', 30)).alertId)
  assert.ok((await run('oversize_parcel', '02:00', 0)).alertId)
  assert.equal((await get('/api/alerts')).total, 20)
  await put('/api/config/08', { enabled: false })
  assert.equal(
    (await post('/api/ai/judge', { scenario: { module: '#08', metrics: incoming } })).decision,
    'NO_ALERT',
  )
})
test('CSP 严格、拒绝越界、错误响应不暴露内部路径', async (t) => {
  const { get, request, put, post, dataDir } = await setup(t)
  const before = stateText(dataDir)
  for (const url of ['/', '/api/state', '/api/shot/CAP-002.svg', '/api/missing']) {
    const r = await request('GET', url)
    assert.equal(
      r.headers['content-security-policy'],
      "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'self'",
    )
    assert.equal(r.headers['x-content-type-options'], 'nosniff')
    assert.equal(r.headers['x-frame-options'], 'SAMEORIGIN')
    r.resume()
  }
  for (const url of [
    '/../suite.json',
    '/%2e%2e/server.mjs',
    '/saig26/suite/T01/~abc/..%2fdata/seed.json',
    '//api/state',
    '/%zz',
  ])
    await get(url, 400)
  await get('/data/seed.json', 404)
  await get('/server.mjs', 404)
  await put('/api/config/08', { enabled: 'false' }, 400)
  await put('/api/config/08', { start: '26:00' }, 400)
  await put('/api/config/01', { thresholds: { blue: 40, yellow: 20, orange: 90, red: 110 } }, 400)
  await put('/api/config/02', { polygon: [[1, 2]] }, 400)
  await put('/api/config/05', { zones: ['unknown'] }, 400)
  await put('/api/config/03', {}, 404)
  await post('/api/synth/run', { module: '#01', peopleCount: -1 }, 400)
  await post('/api/synth/run', { module: '#10' }, 400)
  await post('/api/synth/run', { module: '#02', pointId: 'PT-11' }, 400)
  await post('/api/search', { q: '26:00 红衣' }, 400)
  await post('/api/trace', { targetId: 'CAP-001', minScore: 1.1 }, 400)
  await post('/api/ai/judge', { model: 'custom', queue: true }, 400)
  await post('/api/alerts/ingest', { pointId: 'PT-02', module: '#03', status: 'resolved' }, 400)
  assert.equal(stateText(dataDir), before)
})
test('整目录源码、文档与数据脱敏、无外链和凭据', () => {
  const forbidden = [
    '江岸区公安' + '分局',
    '奇装' + '异服',
    '/Use' + 'rs/',
    '/Vol' + 'umes/',
    'qiaochen' + 'xu',
  ]
  const patterns = [
    /-{5}BEGIN [A-Z ]*PRIVATE KEY-{5}/,
    /\b(?:sk-|ghp_|AKIA)[A-Za-z0-9_-]{16,}/,
    /\b(?:api[_-]?key|access[_-]?token|secret|password)\s*[:=]\s*['"][^'"]{6,}/i,
    /https?:\/\/(?!(?:localhost|127\.0\.0\.1|0\.0\.0\.0|www\.w3\.org)(?=[:/?'"\s]|$))/i,
  ]
  const files = fs.readdirSync(root, { recursive: true, withFileTypes: true })
  for (const f of files) {
    if (!f.isFile()) continue
    const file = path.join(f.parentPath, f.name)
    const bytes = fs.readFileSync(file)
    let content = bytes.toString('utf8')
    // Only the reviewed PNGs contain C2PA metadata with certificate and source-type URIs.
    const approved = {
      'public/street/bagong.png':'9545fa8f094017ca809f0b104c6386242ee892205ede0fe5ca89e36fd613d435',
      'public/street/rain.png':'18f3a6fb4bfb32d136c1a057f28d8cf2a621e1222eb61fbd6b20476d779aeafb',
    }[path.relative(root,file)]
    if (approved) {
      assert.equal(createHash('sha256').update(bytes).digest('hex'),approved)
      assert.match(content,/trainedAlgorithmicMedia/)
      content = content.replace(/http:\/\/(?:cv\.iptc\.org|(?:ocsp|crt)-c2pa\.ssl\.com)/g,'')
    }
    for (const term of forbidden)
      assert.equal(content.toLowerCase().includes(term.toLowerCase()), false, f.name)
    for (const p of patterns) assert.doesNotMatch(content, p, f.name)
  }
})
