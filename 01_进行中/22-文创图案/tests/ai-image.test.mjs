import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAppServer } from '../server.mjs';

test('AI 文创画作生图：/api/art-pack、/api/ai/generate-image 合规生图与红线拦截', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saig22-img-'));
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  const server = createAppServer({ dataDir: dir });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const h = await (await fetch(`${base}/api/health`)).json();
    assert.equal(h.ok, true);
    assert.equal(h.imageAi, false);

    const pack = await (await fetch(`${base}/api/art-pack`)).json();
    assert.equal(pack.ok, true);
    assert.equal(pack.curated.length, 3);

    const imgRes = await fetch(`${base}/art/22-bagong-woodblock.jpg`);
    assert.equal(imgRes.status, 200);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    assert.ok(buf.length > 10000);
    assert.ok(buf.subarray(0, 512).includes('AIGC:'));

    const badRes = await fetch(`${base}/api/ai/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '迪士尼米奇涂鸦恶搞巴公房子' }),
    });
    assert.equal(badRes.status, 422);

    const okRes = await fetch(`${base}/api/ai/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '江汉关钟楼青瓷金浪纹样', style: 'woodblock-print' }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(data.ok, true);
    assert.equal(data.ref, 'art:jianghan-celadon');
  } finally {
    await new Promise((r) => server.close(r));
    rmSync(dir, { recursive: true, force: true });
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff;
  }
});
