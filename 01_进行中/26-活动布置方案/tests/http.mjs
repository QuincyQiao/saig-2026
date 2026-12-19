// 优先使用真实回环端口。禁止监听时，用内存双工流跑同一套 Node HTTP 编解码和 SSE。
import http from 'node:http';
import { duplexPair, Readable } from 'node:stream';
import { once } from 'node:events';

const local = new Map();
let nextPort = 18000;

export async function listen(server, memory = process.env.SAIG_TEST_MEMORY === '1') {
  if (!memory) try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
  } catch (error) {
    if (error.code !== 'EPERM' && error.code !== 'EACCES') throw error;
    console.info('监听受限，使用进程内 HTTP 双工流');
  }
  const base = 'http://127.0.0.1:' + nextPort++;
  local.set(base, server);
  server.once('close', () => local.delete(base));
  return base;
}

export function connection(server) {
  const [client, socket] = duplexPair();
  client.on('close', () => socket.destroy());
  socket.on('close', () => client.destroy());
  server.emit('connection', socket);
  return client;
}

export function fetch(url, { method = 'GET', body, headers, signal } = {}) {
  const server = local.get(new URL(url).origin);
  if (!server) return globalThis.fetch(url, { method, body, headers, signal });
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, headers, signal, createConnection: () => connection(server) }, res => {
      const stream = method === 'HEAD' || res.statusCode === 204 ? null : Readable.toWeb(res);
      resolve(new Response(stream, { status: res.statusCode, headers: res.headers }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

// 受限环境只替换测试端点的连接方式，保留 HTTP 请求、响应、超时和断连处理。
export async function listenStub(t, server, socketPath) {
  if (process.env.SAIG_TEST_MEMORY !== '1') try {
    server.listen(socketPath);
    await once(server, 'listening');
    return;
  } catch (error) {
    if (!['EPERM', 'EACCES', 'ENAMETOOLONG'].includes(error.code)) throw error;
  }
  const request = http.request;
  t.mock.method(http, 'request', (opts, ...args) => opts.socketPath === socketPath
    ? request({ ...opts, socketPath: undefined, createConnection: () => connection(server) }, ...args)
    : request(opts, ...args));
}
