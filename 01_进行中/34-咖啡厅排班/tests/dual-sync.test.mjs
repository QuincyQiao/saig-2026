import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {handler} from '../server.mjs'
import {createService} from '../service.mjs'

const base = Date.parse('2026-12-18T09:00:00+08:00')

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
        resolve({status, headers: resHeaders, data, text})
      },
    }
    Promise.resolve(h(req, res)).catch(reject)
  })
}

test('Host 白名单放行局域网私网 IPv4，仍拒绝公网与跨站 Origin 写入', async () => {
  const h = handler(createService({clock: () => base}))
  for (const host of ['192.168.1.25:8834', '10.0.0.8:8834', '172.16.0.9:8834', '172.31.255.2:8834', 'localhost:8834']) {
    const r = await call(h, 'GET', '/api/health', undefined, {host})
    assert.equal(r.status, 200, host)
    assert.equal(typeof r.data.revision, 'number')
  }
  for (const badHost of ['172.32.0.1:8834', '8.8.8.8:8834', 'evil.example']) {
    const r = await call(h, 'GET', '/api/health', undefined, {host: badHost})
    assert.equal(r.status, 403, badHost)
  }
  const sameLanWrite = await call(h, 'PUT', '/api/announcement', {text: '请按时休息'}, {
    host: '192.168.1.25:8834',
    origin: 'http://192.168.1.25:8834',
  })
  assert.equal(sameLanWrite.status, 200)
  const crossOriginWrite = await call(h, 'PUT', '/api/announcement', {text: '请按时休息'}, {
    host: '192.168.1.25:8834',
    origin: 'http://other.example',
  })
  assert.equal(crossOriginWrite.status, 403)
})

test('GET /api/qrcode 与 /qr.js 返回有效二维码且携带角色与同胞编号', async () => {
  const h = handler(createService({clock: () => base}))
  const qrJs = await call(h, 'GET', '/qr.js')
  assert.equal(qrJs.status, 200)
  assert.match(qrJs.text, /SAIG_QR_SVG/)
  const svgRes = await call(h, 'GET', '/api/qrcode?role=partner&emp=3')
  assert.equal(svgRes.status, 200)
  assert.match(svgRes.headers['content-type'], /image\/svg\+xml/)
  assert.match(svgRes.text, /<svg[^>]+role="img"/)
  const jsonRes = await call(h, 'GET', '/api/qrcode?role=partner&emp=3&format=json')
  assert.equal(jsonRes.status, 200)
  assert.equal(jsonRes.data.ok, true)
  assert.match(jsonRes.data.url, /\?role=partner&emp=3$/)
  assert.match(jsonRes.data.svg, /<svg/)
})

test('出勤确认、请假 AI 自动补位联动递增 revision 与脱敏事件动态', async () => {
  const svc = createService({clock: () => base})
  const h = handler(svc)
  const h0 = (await call(h, 'GET', '/api/health')).data
  const s0 = (await call(h, 'GET', '/api/state')).data
  const target = s0.slots.find(s => s.employeeId === 1)
  assert.ok(target)

  const cRes = await call(h, 'POST', `/api/shifts/${target.id}/confirm?role=partner&emp=1`, {day: target.day, employeeId: 1})
  assert.equal(cRes.status, 200)
  assert.equal(cRes.data.confirmed, true)

  const h1 = (await call(h, 'GET', '/api/health')).data
  assert.ok(h1.revision > h0.revision)
  assert.equal(h1.events[0].type, 'confirm')
  assert.equal(h1.events[0].shiftId, target.id)

  const lRes = await call(h, 'POST', `/api/shifts/${target.id}/leave?role=partner&emp=1`, {day: target.day, employeeId: 1})
  assert.equal(lRes.status, 200)
  assert.notEqual(lRes.data.employeeId, 1)
  assert.equal(lRes.data.confirmed, undefined)

  const h2 = (await call(h, 'GET', '/api/health')).data
  assert.ok(h2.revision > h1.revision)
  assert.equal(h2.events[0].type, 'leave_filled')
  assert.equal(h2.events[0].shiftId, target.id)
})

test('同胞端角色接口严格脱敏，拦截店长管理写操作与越权确认他人班次', async () => {
  const h = handler(createService({clock: () => base}))
  const mgrState = (await call(h, 'GET', '/api/state')).data
  const pState = (await call(h, 'GET', '/api/state?role=partner&emp=1')).data
  assert.equal(pState.employees.length, 1)
  assert.equal(pState.employees[0].id, 1)
  assert.ok(pState.slots.every(s => s.employeeId === 1))
  assert.equal(pState.judgement, null)

  const otherSlot = mgrState.slots.find(s => s.employeeId && s.employeeId !== 1)
  assert.ok(otherSlot)
  const crossConfirm = await call(h, 'POST', `/api/shifts/${otherSlot.id}/confirm?role=partner&emp=1`, {day: otherSlot.day})
  assert.equal(crossConfirm.status, 403)

  assert.equal((await call(h, 'POST', '/api/schedule?role=partner&emp=1', {day: mgrState.today, scope: 'week'})).status, 403)
  assert.equal((await call(h, 'POST', '/api/fill?role=partner&emp=1', {day: mgrState.today, period: 0})).status, 403)
  assert.equal((await call(h, 'PUT', '/api/lessons/0?role=partner&emp=1', {text: '请先检查设备'})).status, 403)
  assert.equal((await call(h, 'GET', '/api/settlement.csv?role=partner&emp=1')).status, 403)
  assert.equal((await call(h, 'POST', '/api/ai/judge?role=partner&emp=1', {mode: 'audit', day: mgrState.today})).status, 403)
})
