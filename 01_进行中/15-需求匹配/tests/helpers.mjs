import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Engine } from '../lib/engine.mjs';
import { createApp } from '../server.mjs';

export function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'tuntun15-'));
}

export function newEngine() {
  return new Engine({ dataDir: tmpDir() });
}

export async function startServer() {
  const dataDir = tmpDir();
  const { server, engine } = createApp({ dataDir });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, p, body) => {
    const res = await fetch(base + p, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, text, headers: res.headers };
  };
  return { server, engine, dataDir, base, call, close: () => new Promise((r) => server.close(r)) };
}
