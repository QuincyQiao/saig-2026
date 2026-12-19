// 正常环境走 TCP。在禁止 bind 的沙箱中，同一 HTTP 服务通过成对的内存流
// 接收原生 ClientRequest，仍由 Node 解析报文、分块响应和长连接。
import { request } from 'node:http';
import { duplexPair, Readable } from 'node:stream';
import { startServer } from '../../server.mjs';

export async function testServer(options) {
  const config = { port: 0, host: '127.0.0.1', quiet: true, adminPin: '', ai: {}, ...options };
  try {
    const app = await startServer(config);
    return { ...app, fetch: globalThis.fetch };
  } catch (err) {
    if (err.code !== 'EPERM' || err.syscall !== 'listen') throw err;
  }
  console.info('当前环境禁止监听端口，使用进程内 HTTP 传输');
  const app = await startServer({ ...config, listen: false });
  const fetch = (url, { method, headers, body, signal } = {}) => new Promise((resolve, reject) => {
    const req = request(url, {
      method, headers, signal,
      createConnection() {
        const [client, peer] = duplexPair();
        app.server.emit('connection', peer);
        client.once('close', () => peer.destroy());
        return client;
      },
    }, res => resolve(new Response(Readable.toWeb(res), { status: res.statusCode, headers: res.headers })));
    req.once('error', reject);
    req.end(body);
  });
  return { ...app, fetch };
}
