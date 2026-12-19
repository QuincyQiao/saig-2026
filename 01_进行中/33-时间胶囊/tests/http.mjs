import http from 'node:http';
import { duplexPair } from 'node:stream';
import { once } from 'node:events';
import { createAppServer } from '../server.mjs';

// Exercise both Node HTTP parsers, including body streams and response headers,
// even in a sandbox without permission to open a listening TCP socket.
function inProcessFetch(server, url, { method, headers, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, {
      method, headers,
      createConnection() {
        const [client, peer] = duplexPair();
        server.emit('connection', peer);
        return client;
      },
    }, async res => {
      try {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        resolve(new Response(Buffer.concat(chunks), { status: res.statusCode, headers: res.headers }));
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
    req.end(body);
  });
}

export async function startTestServer(dataDir, seedDemo = true) {
  const { server, store } = createAppServer({ dataDir, seedDemo });
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return { server, store, baseUrl: `http://127.0.0.1:${server.address().port}`, fetch };
  } catch (error) {
    if (error.code !== 'EPERM' || error.syscall !== 'listen') throw error;
    console.info('TCP listen EPERM · 使用进程内 HTTP 测试');
    return { server, store, baseUrl: 'http://127.0.0.1:8833', fetch: inProcessFetch.bind(null, server) };
  }
}
