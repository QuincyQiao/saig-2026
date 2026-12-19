import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { Duplex, PassThrough } from 'node:stream';
import { once } from 'node:events';
import { createAppServer } from '../server.mjs';

// 禁止绑定端口的运行环境仍经由 Node HTTP 客户端、解析器和实际 server 请求处理器。
export function memoryRequest(server, pathname, options = {}) {
  const incoming = new PassThrough();
  const outgoing = new PassThrough();
  const client = Duplex.from({ readable: outgoing, writable: incoming });
  const peer = Duplex.from({ readable: incoming, writable: outgoing });
  server.emit('connection', peer);
  return new Promise((resolve, reject) => {
    const req = http.request({
      path: pathname, method: options.method, headers: { ...options.headers, Connection: 'close' },
      createConnection: () => client
    }, res => {
      const chunks = [];
      res.on('data', chunk => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        resolve(new Response(Buffer.concat(chunks), { status: res.statusCode, headers: res.headers }));
        client.destroy();
        peer.destroy();
      });
    });
    req.on('error', reject);
    if (options.body instanceof PassThrough) options.body.pipe(req);
    else req.end(options.body);
  });
}

export async function startTestServer(dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-')),
  nowFn = () => new Date('2026-12-18T12:00:00+08:00')) {
  const { server, store } = createAppServer({ dataDir, nowFn });
  let baseUrl;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    baseUrl = 'http://127.0.0.1:' + server.address().port;
  } catch (err) {
    if (err.code !== 'EPERM') throw err;
    baseUrl = server;
  }
  return {
    baseUrl, dataDir, store,
    async close(cleanup = true) {
      if (server.listening) await new Promise(resolve => server.close(resolve));
      if (cleanup) fs.rmSync(dataDir, { recursive: true, force: true });
    }
  };
}

export function request(baseUrl, pathname, options) {
  return typeof baseUrl === 'string' ? fetch(baseUrl + pathname, options) : memoryRequest(baseUrl, pathname, options);
}

export async function jsonReq(baseUrl, pathname, options = {}) {
  const res = await request(baseUrl, pathname, {
    headers: { 'Content-Type': 'application/json' }, ...options,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  return { status: res.status, data: await res.json() };
}
