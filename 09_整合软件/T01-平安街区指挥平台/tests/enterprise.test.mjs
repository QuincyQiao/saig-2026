import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { setup, pair } from './http.mjs'
import { parseCsv } from '../lib/enterprise-kit.mjs'

const ent = '/api/enterprise/'
const inbound = '/api/integrations/alert-webhook'
const shifts = '/api/shifts/handover'
const shift = {
  outgoingDuty: '岗亭-A01', incomingDuty: '岗亭-B02', shiftWindow: '08:00-16:00',
  unresolvedCount: 3, notes: '=1+2',
}
const event = {
  sourceSystem: 'box-01', module: '#01', pointId: 'PT-01', severity: 'high',
  summary: '+合成客流,复核', metrics: { peopleCount: 128 },
}
function environment(t, key, value) {
  const prev = process.env[key]
  process.env[key] = value
  t.after(() => {
    if (prev === undefined) delete process.env[key]
    else process.env[key] = prev
  })
}
async function lock(api) {
  await api.post(ent + 'lock-mode', { commercialMode: true, adminPin: '4598' })
  const { token } = await api.post(ent + 'login', { staffId: 'admin', pin: '4598' })
  return { authorization: 'Bearer ' + token }
}
const signed = (key, raw) => ({
  'X-Signature-256': 'sha256=' + createHmac('sha256', key).update(raw).digest('hex'),
})
test('企业配置和部署文件一致，锁定后区分指挥席与巡检岗', async t => {
  const api = await setup(t)
  const { get, post, put, call } = api
  const config = await get(ent + 'config')
  assert.equal(config.appId, 'T01')
  assert.equal(config.syntheticOnly, true)
  assert.deepEqual(config.roles, ['commander', 'patrol'])
  assert.deepEqual(config.adminRoles, ['commander'])
  const deploy = await get(ent + 'deploy-kit')
  assert.equal(deploy.port, 8901)
  for (const file of ['Dockerfile', 'docker-compose.yml', '.env.example', 'start-enterprise.sh']) {
    assert.equal(deploy.files[file], fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'))
    assert.match(deploy.files[file], /pingan-t01/)
    assert.match(deploy.files[file], /8901/)
  }
  const base = '/api/alerts/ALT-20261218-001/'
  const owner = await lock(api)
  await post(ent + 'staff', { dutyCode: '岗亭-A', id: 'U-01', role: 'patrol', pin: '2547' }, 200, owner)
  const { token } = await post(ent + 'login', { id: 'U-01', pin: '2547' })
  const patrol = { authorization: 'Bearer ' + token }
  for (const [headers, status] of [[{}, 401], [patrol, 403]]) {
    for (const url of [base + 'review', base + 'dispatch', base + 'override', '/api/reset',
      '/api/ai/judge', '/api/synth/run', '/api/alerts/ingest', shifts, ent + 'go-live'])
      await post(url, {}, status, headers)
    await put('/api/config/08', { enabled: true }, status, headers)
    await call('PATCH', '/api/captures/CAP-001/review', {}, status, headers)
    await get('/api/export/audit.csv', status, headers)
    await get(ent + 'backup', status, headers)
  }
  await post(base + 'review', { action: 'confirm' }, 200, owner)
  await post(base + 'dispatch', { unitId: 'U-01' }, 200, owner)
  await post(base + 'patrol-report', { unitId: 'U-01', action: 'accept' }, 200, patrol)
  await post(ent + 'logout', {}, 200, owner)
  await post('/api/reset', {}, 401, owner)
})
test('所有新增入口含 DELETE 和恢复均先执行红线与 UTF-8 字节上限检查', async t => {
  const { call, post, get, dataDir } = await setup(t)
  const before = await get('/api/state')
  for (const [method, url] of [['POST', inbound], ['POST', shifts], ['PUT', ent + 'config'],
    ['POST', ent + 'restore'], ['DELETE', ent + 'staff/test'], ['POST', ent + 'webhooks']]) {
    for (const field of ['imageUrl', 'rawBinary', 'data_url', 'jpgBase64', 'captureImage', 'bytes']) {
      await call(method, url, { extra: [{ [field]: 'x' }] }, 400)
    }
    for (const field of ['人脸特征', 'face_id', 'personId', 'name', 'id_card', '姓名', 'contactPhone', 'passport']) {
      await call(method, url, { extra: { [field]: 'x' } }, 422)
    }
    await call(method, url, { extra: 'data:application/octet-stream;base64,AAAA' }, 400)
    await call(method, url, '{}', 400, { 'content-type': 'multipart/form-data' })
    await call(method, url, { extra: '字'.repeat(22000) }, 400)
  }
  await post(ent + 'logout', '{}'.padEnd(65536))
  await post(ent + 'logout', '{}'.padEnd(65537), 400)
  await post(shifts, { ...shift, incomingDuty: '李明' }, 422)
  await post(shifts, { ...shift, notes: '王小明接班' }, 422)
  await post(inbound, { ...event, summary: '李明' }, 422)
  await post(ent + 'logout', { payload: Array(48).fill(65) }, 400)
  await post(shifts, { ...shift, notes: '138' + '12345678' }, 422)
  await post(shifts, { ...shift, unresolvedCount: -1 }, 400)
  await post(inbound, { ...event, severity: 'bad' }, 400)
  await post(inbound, { ...event, metrics: { unknown: [1, 2, 3] } }, 400)
  await post(inbound, { ...event, module: '#08', metrics: { caseType: 'oversize_parcel' } }, 422)
  assert.equal((await get('/api/state')).revision, before.revision)
  assert.deepEqual(fs.readdirSync(path.join(dataDir, 'backups')), [])
})
test('外部接入按原始字节验签，环境密钥优先，拒绝错误签名且不回显密钥', async t => {
  const api = await setup(t)
  const owner = await lock(api)
  const key = randomBytes(16).toString('hex')
  const raw = JSON.stringify(event, null, 2)
  const config = await api.put(ent + 'config', { ingestSecret: key }, 200, owner)
  assert.equal(config.hasIngestSecret, true)
  assert.ok(!JSON.stringify(config).includes(key))
  api.close()
  const { get, post } = await setup(t, api.dataDir)
  await post(inbound, raw, 401)
  await post(inbound, raw, 401, signed(key, JSON.stringify(event)))
  await post(inbound, raw, 401, { 'X-Signature-256': 'bad' })
  const { alert } = await post(inbound, raw, 200, signed(key, raw))
  assert.equal(alert.sourceSystem, event.sourceSystem)
  assert.equal(alert.status, 'pending')
  assert.equal(alert.metrics.peopleCount, 128)
  const other = randomBytes(16).toString('hex')
  environment(t, 'T01_INGEST_SECRET', other)
  await post(inbound, raw, 401, signed(key, raw))
  await post(inbound, raw, 200, signed(other, raw))
  assert.equal((await get('/api/alerts', 200, owner)).total, 20)
  assert.ok(!JSON.stringify(await get(ent + 'backup', 200, owner)).includes(key))
})
test('高危和紧急告警发 SSE，企业微信、钉钉和飞书推送通过本地 HTTP 替身验证', async t => {
  environment(t, 'ENTERPRISE_ALLOW_LAN_WEBHOOK', '1')
  const { post, request, get } = await setup(t)
  const target = http.createServer(async (req, res) => {
    let raw = ''
    for await (const chunk of req) raw += chunk
    messages.push(JSON.parse(raw))
    res.end('{}')
  })
  const messages = []
  const orig = http.request
  t.mock.method(http, 'request', (opts, ...args) => {
    if (!(opts instanceof URL)) return orig(opts, ...args)
    const [options, cb] = args
    const { agent, ...rest } = options
    return orig({ ...rest, createConnection: () => pair(target) }, cb)
  })
  for (const channel of ['wecom', 'dingtalk', 'feishu'])
    await post(ent + 'webhooks', { channel, events: ['alert_updated'], url: 'http://127.0.0.1/' + channel })
  const stream = await request('GET', '/api/events')
  t.after(() => stream.destroy())
  let received = ''
  stream.setEncoding('utf8')
  stream.on('data', chunk => { received += chunk })
  await post(inbound, { ...event, severity: 'medium' })
  assert.equal(messages.length, 0)
  const { alert } = await post(inbound, event)
  await post(inbound, { ...event, severity: 'critical' })
  assert.equal(messages.length, 6)
  assert.ok(messages.some(m => m.markdown?.content))
  assert.ok(messages.some(m => m.markdown?.text))
  assert.ok(messages.some(m => m.msg_type === 'text'))
  assert.ok((await get(ent + 'webhooks/logs')).logs.every(log => log.ok))
  assert.match(received, /event: alert_updated/)
  assert.ok(received.includes(alert.id))
})
test('交接班重启可读、逐条校验哈希链，CSV 含 BOM 并转义公式', async t => {
  const api = await setup(t)
  const { handover } = await api.post(shifts, shift)
  await api.post(inbound, event)
  api.close()
  const { get } = await setup(t, api.dataDir)
  assert.deepEqual((await get(shifts)).handovers, [handover])
  const { auditLog } = await get('/api/state')
  let previous = '0'
  for (const { hash, ...entry } of auditLog) {
    assert.equal(entry.previousHash, previous)
    assert.equal(hash, createHash('sha256').update(JSON.stringify(entry)).digest('hex'))
    previous = hash
  }
  assert.equal(auditLog.at(-2).id, handover.id)
  const alerts = await get('/api/export/alerts.csv')
  const audit = await get('/api/export/audit.csv')
  for (const text of [alerts, audit]) assert.equal(text.charCodeAt(0), 0xfeff)
  assert.equal(parseCsv(alerts).rows[0].summary, "'" + event.summary)
  assert.equal(parseCsv(audit).rows.at(-2).notes, "'" + shift.notes)
})
test('备份不带图片、账号及连接信息，上线清空队列，签名恢复且不回滚审计链', async t => {
  const { post, get, put } = await setup(t)
  await post(shifts, shift)
  await put('/api/config/08', { enabled: true })
  await post(inbound, event)
  await post('/api/synth/run', { module: '#07', pushToBoard: true })
  const before = await get('/api/state')
  const backup = await get(ent + 'backup')
  assert.ok(Buffer.byteLength(JSON.stringify(backup)) < 65536)
  assert.doesNotMatch(JSON.stringify(backup), /dataUrl|base64|shotUrl|image|contactPhone|address|webhooks|pinHash|staff|personId|silhouetteHash/i)
  const live = await post(ent + 'go-live', { confirm: true })
  const empty = await get('/api/state')
  assert.equal(empty.alerts.length, 0)
  assert.equal(empty.handovers.length, 0)
  assert.ok(empty.patrolUnits.every(u => !u.alertId))
  await post(ent + 'restore', { ...backup, mac: '0'.repeat(64) }, 422)
  await post(ent + 'restore', { ...backup, data: { image: 'x' } }, 400)
  await post(ent + 'restore', { backup })
  const after = await get('/api/state')
  assert.deepEqual(after.alerts, before.alerts)
  assert.deepEqual(after.handovers, before.handovers)
  assert.equal(after.config.module08.enabled, false)
  assert.equal(after.auditLog.at(-1).previousHash, empty.auditLog.at(-1).hash)
  await post(ent + 'restore', { localBackup: live.backup })
  await get(ent + 'backup')
})
test('超过 64 KiB 的台账仅凭本机签名快照恢复，不放宽上传限制', async t => {
  const { post, get, request } = await setup(t)
  for (let n = 0; n < 18; n++) await post(inbound, { ...event, severity: 'low' })
  const res = await request('GET', ent + 'backup')
  assert.equal(res.headers['x-local-backup'], 'latest.json')
  let raw = ''
  res.setEncoding('utf8')
  for await (const part of res) raw += part
  assert.ok(Buffer.byteLength(raw) > 65536)
  await post(ent + 'restore', raw, 400)
  await post(ent + 'go-live', { confirm: true })
  await post(ent + 'restore', { localBackup: '../state.json' }, 422)
  await post(ent + 'restore', { localBackup: 'latest.json' })
  assert.equal((await get('/api/alerts')).total, 36)
})
