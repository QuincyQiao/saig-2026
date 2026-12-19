import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';
import { duplexPair } from 'node:stream';
import { once } from 'node:events';
import { createAppServer } from '../server.mjs';

// Exercise Node's HTTP parser, routing and response writer even in a sandbox
// without TCP listen permission. Other listen errors must fail the test.
function inProcess(server, url, init = {}) {
  return new Promise((resolve, reject) => {
    const [client, peer] = duplexPair();
    server.emit('connection', peer);
    const req = http.request(url, {
      method: init.method,
      headers: { ...init.headers, connection: 'close' },
      createConnection: () => client,
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        resolve(new Response(Buffer.concat(chunks), { status: res.statusCode, headers: res.headers }));
        peer.destroy();
        client.destroy();
      });
    });
    req.on('error', reject);
    req.end(init.body);
  });
}

export async function withServer(fn, options = { env: {} }) {
  const dataDir = options.dataDir || mkdtempSync(join(tmpdir(), 'bagong-test-'));
  try {
    return await runServer(fn, { ...options, dataDir });
  } finally {
    if (!options.dataDir) rmSync(dataDir, { recursive: true, force: true });
  }
}

async function runServer(fn, options) {
  const server = createAppServer(options);
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
  } catch (error) {
    if (error.code !== 'EPERM') throw error;
    console.log('TCP listen EPERM · testing HTTP over in-process streams');
    return fn('http://127.0.0.1', (url, init) => inProcess(server, url, init), false);
  }
  try {
    await fn('http://127.0.0.1:' + server.address().port, fetch, true);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}
