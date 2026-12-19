import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { start } from '../server.mjs';

test('AI 实景美食生图：GET /api/art-pack、POST /api/ai/generate-image 合规生图与 422 拦截', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'saig20-img-'));
  const prevData = process.env.DATA_DIR;
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.DATA_DIR = dir;
  process.env.SAIG_AI_OFFLINE = '1';

  const server = await start(0, '127.0.0.1');
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const h = await (await fetch(`${base}/api/health`)).json();
    assert.equal(h.ok, true);
    assert.equal(h.imageAi, false);

    const pack = await (await fetch(`${base}/api/art-pack`)).json();
    assert.equal(pack.ok, true);
    assert.equal(pack.curated.length, 3);

    const artRes = await fetch(`${base}/art/20-hot-dry-noodles.jpg`);
    assert.equal(artRes.status, 200);
    const artBuf = Buffer.from(await artRes.arrayBuffer());
    assert.ok(artBuf.length > 10000);
    assert.ok(artBuf.subarray(0, 512).includes('AIGC:'), '艺术素材自带 AIGC 隐式标识');

    const badRes = await fetch(`${base}/api/ai/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '武汉最正宗第一碗养胃热干面' }),
    });
    assert.equal(badRes.status, 422);

    const okRes = await fetch(`${base}/api/ai/generate-image`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '金黄酥脆的三鲜豆皮配清晨蛋酒', apply: true }),
    });
    assert.equal(okRes.status, 200);
    const okData = await okRes.json();
    assert.equal(okData.ok, true);
    assert.equal(okData.ref, 'art:doupi-breakfast');
    assert.equal(okData.copy.visualTheme.heroArt, 'art:doupi-breakfast');

    const swRes = await fetch(`${base}/api/ai/hero-art`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: 'art:noodle-shop-morning' }),
    });
    assert.equal(swRes.status, 200);
    const swData = await swRes.json();
    assert.equal(swData.activeHeroArt, 'art:noodle-shop-morning');

    const subPack = await (await fetch(`${base}/saig26/run/20/~testroom/api/art-pack`)).json();
    assert.equal(subPack.ok, true);
    assert.equal(subPack.activeHeroArt, 'art:noodle-shop-morning');
  } finally {
    await new Promise((r) => server.close(r));
    rmSync(dir, { recursive: true, force: true });
    if (prevData === undefined) delete process.env.DATA_DIR; else process.env.DATA_DIR = prevData;
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff;
  }
});
