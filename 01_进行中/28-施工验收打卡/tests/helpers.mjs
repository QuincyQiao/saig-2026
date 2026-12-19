// 测试辅助：临时数据目录 + 随机端口启动服务
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createApp } from '../server.mjs';
import { crc32 } from '../lib/png.mjs';

export async function startServer() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fn28-test-'));
  const server = createApp({ dataDir });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base, dataDir, server, store: server.store,
    async close() { await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); },
  };
}

export async function login(base, body) {
  const r = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json();
  return { status: r.status, ...d };
}

export const MANAGER = { projectId: 'P28-JA', role: 'manager', accessCode: 'PM8828' };
export const CREW = { projectId: 'P28-JA', role: 'crew', accessCode: '8828', crew: 'TB-01' };
export const OTHER_MANAGER = { projectId: 'P28-HK', role: 'manager', accessCode: 'PM1111' };

export function authed(base, token) {
  return async (p, opts = {}) => {
    const r = await fetch(base + p, {
      ...opts,
      headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}`, ...(opts.headers || {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const type = r.headers.get('content-type') || '';
    return { status: r.status, headers: r.headers, body: type.includes('json') ? await r.json() : await r.text() };
  };
}

/** 模拟浏览器 canvas.toDataURL 产物：RGBA + 各类过滤器（0~4 轮换） */
export function encodeRGBAWithFilters(width, height, rgba) {
  const stride = width * 4;
  const out = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const f = y % 5;
    out[y * (stride + 1)] = f;
    for (let x = 0; x < stride; x++) {
      const cur = rgba[y * stride + x];
      const a = x >= 4 ? rgba[y * stride + x - 4] : 0;
      const b = y > 0 ? rgba[(y - 1) * stride + x] : 0;
      const c = x >= 4 && y > 0 ? rgba[(y - 1) * stride + x - 4] : 0;
      let pred = 0;
      if (f === 1) pred = a; else if (f === 2) pred = b; else if (f === 3) pred = (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[y * (stride + 1) + 1 + x] = (cur - pred) & 0xff;
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(out)), chunk('IEND', Buffer.alloc(0))]);
}

/** RGB → RGBA 并放大到 w×h（最近邻），模拟手机拍照后经 canvas 缩放上传 */
export function toRGBA(img, w, h) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = Math.floor((x * img.width) / w), sy = Math.floor((y * img.height) / h);
      const s = (sy * img.width + sx) * 3, d = (y * w + x) * 4;
      out[d] = img.data[s]; out[d + 1] = img.data[s + 1]; out[d + 2] = img.data[s + 2]; out[d + 3] = 255;
    }
  }
  return out;
}
