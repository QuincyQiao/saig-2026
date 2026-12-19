import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../server.mjs';

test('AI 活动策展生图：/api/art-pack、/api/ai/generate-image 合规生图与红线拦截', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saig24-img-'));
  const { server, port } = await startServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: dir,
    env: { ...process.env, SAIG_AI_OFFLINE: '1' },
  });
  const base = `http://127.0.0.1:${port}`;

  try {
    const h = await (await fetch(`${base}/api/health`)).json();
    assert.equal(h.ok, true);
    assert.equal(h.imageAi, false);

    const pack = await (await fetch(`${base}/api/art-pack`)).json();
    assert.equal(pack.ok, true);
    assert.equal(pack.curated.length, 2);

    const imgRes = await fetch(`${base}/art/24-salon-lhuangpi.jpg`);
    assert.equal(imgRes.status, 200);
    const buf = Buffer.from(await imgRes.arrayBuffer());
    assert.ok(buf.length > 10000);
    assert.ok(buf.subarray(0, 512).includes('AIGC:'));

    const badRes = await fetch(`${base}/api/ai/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '收集身份证和明星肖像海报' }),
    });
    assert.equal(badRes.status, 422);

    const okRes = await fetch(`${base}/api/ai/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '汉口江滩非遗手作市集水彩插画' }),
    });
    assert.equal(okRes.status, 200);
    const data = await okRes.json();
    assert.equal(data.ok, true);
    assert.equal(data.ref, 'art:riverfront-market');
  } finally {
    await new Promise((r) => server.close(r));
    rmSync(dir, { recursive: true, force: true });
  }
});
