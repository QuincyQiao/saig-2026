import { Duplex } from 'node:stream';
import { once } from 'node:events';

// Keep the real network path on hosts that permit loopback. Restricted runners
// can still exercise node:http parsing, routing, headers and binary framing.
export async function testClient(server) {
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const base = 'http://127.0.0.1:' + server.address().port;
    return (url, options) => fetch(new URL(url, base), options);
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    console.info('Loopback unavailable. Testing node:http over in-memory Duplex.');
    return (url, options = {}) => requestInMemory(server, url, options);
  }
}

export async function requestInMemory(server, url, { method = 'GET', body = '' } = {}) {
  const chunks = [];
  const socket = new Duplex({
    read() {},
    write(chunk, encoding, done) { chunks.push(chunk); done(); }
  });
  server.emit('connection', socket);
  const finished = once(socket, 'finish');
  socket.push(`${method} ${url} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`);
  await finished;
  socket.destroy();
  const bytes = Buffer.concat(chunks);
  const split = bytes.indexOf('\r\n\r\n');
  const [statusLine, ...headers] = bytes.toString('latin1', 0, split).split('\r\n');
  const status = Number(statusLine.split(' ')[1]);
  return new Response(bytes.subarray(split + 4), {
    status, headers: headers.map(line => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)])
  });
}
