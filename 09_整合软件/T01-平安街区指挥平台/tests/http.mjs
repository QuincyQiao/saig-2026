import http from 'node:http'
import { duplexPair } from 'node:stream'
import { once } from 'node:events'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createServerApp } from '../server.mjs'

process.env.SAIG_AI_OFFLINE = '1'
export function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig-t01-test-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return dir
}
export function pair(server) {
  const [client, upstream] = duplexPair()
  server.emit('connection', upstream)
  return client
}
let transport
export async function setup(t, dataDir = temp(t)) {
  const server = createServerApp({ dataDir })
  if (transport !== 'duplex') {
    try {
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      if (!transport) t.diagnostic('HTTP transport: TCP 127.0.0.1')
      transport = 'tcp'
    } catch (e) {
      if (!['EPERM', 'EACCES'].includes(e.code)) throw e
      transport = 'duplex'
      t.diagnostic('TCP ' + e.code + ' · HTTP transport: in-process duplexPair')
    }
  }
  const close = () => {
    if (server.listening) server.close()
    server.closeAllConnections()
  }
  t.after(close)
  const connection =
    transport === 'tcp'
      ? { host: '127.0.0.1', port: server.address().port, agent: false }
      : { createConnection: () => pair(server) }
  function request(method, path, body, headers = {}) {
    return new Promise((resolve, reject) => {
      const data = body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body)
      const req = http.request(
        {
          ...connection,
          method,
          path,
          headers: {
            connection: 'close',
            ...(data
              ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) }
              : {}),
            ...headers,
          },
        },
        resolve,
      )
      req.on('error', reject)
      req.end(data)
    })
  }
  async function call(method, path, body, expected = 200, headers) {
    const res = await request(method, path, body, headers)
    let text = ''
    res.setEncoding('utf8')
    for await (const s of res) text += s
    assert.equal(res.statusCode, expected, method + ' ' + path + ' ' + text.slice(0, 160))
    const result = res.headers['content-type'].startsWith('application/json') ? JSON.parse(text) : text
    return result
  }
  return {
    dataDir,
    close,
    request,
    call,
    get: (url, ...p) => call('GET', url, undefined, ...p),
    post: (url, ...p) => call('POST', url, ...p),
    put: (url, ...p) => call('PUT', url, ...p),
  }
}
