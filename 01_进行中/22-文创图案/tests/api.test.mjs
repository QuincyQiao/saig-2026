import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createAppServer } from '../server.mjs';
import { AIGC_LABEL } from '../src/presets.mjs';

import { testClient } from './http-helper.mjs';
let server;
let request;
let tmpDir;

test.before(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig22-test-'));
  server = createAppServer({ dataDir: tmpDir });
  request = await testClient(server);
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (tmpDir) {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('GET / returns HTTP 200 HTML studio and GET /api/health returns healthy status', async () => {
  const homeRes = await request(`/`);
  assert.equal(homeRes.status, 200);
  const html = await homeRes.text();
  assert.ok(html.includes('老街文创图案设计助手'));
  assert.ok(html.includes('SAIG-AIGC'));

  const healthRes = await request(`/api/health`);
  assert.equal(healthRes.status, 200);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.aigcLabel, AIGC_LABEL);
  assert.equal(health.redlines.length, 3);
});

test('POST /api/projects/generate creates 3 patterns, persists to data/, serves print SVGs/PDFs & provenance exports', async () => {
  const genRes = await request(`/api/projects/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      theme: '咸安坊红砖里份门楼',
      paletteId: 'vintage_red_brick'
    })
  });
  assert.equal(genRes.status, 201);
  const genBody = await genRes.json();
  assert.equal(genBody.ok, true);
  const project = genBody.project;
  assert.equal(project.patterns.length, 3);
  assert.equal(project.provenance.length, 3);

  // Verify persisted on disk
  const savedFile = path.join(tmpDir, 'projects.json');
  const saved = new SqlState(savedFile).read();
  assert.ok(saved);
  assert.ok(saved.projects.some((p) => p.id === project.id));

  // Download pattern SVG
  const patSvgRes = await request(`/api/projects/${project.id}/patterns/woodcut_engraving/svg?download=1`);
  assert.equal(patSvgRes.status, 200);
  assert.ok(patSvgRes.headers.get('content-type').includes('image/svg+xml'));
  const patSvg = await patSvgRes.text();
  assert.ok(patSvg.includes(AIGC_LABEL));

  // Verify all 3 product print SVGs & binary PDFs
  const productChecks = [
    { id: 'postcard', svgDim: 'width="154mm" height="106mm"' },
    { id: 'tote_bag', svgDim: 'width="350mm" height="390mm"' },
    { id: 'fridge_magnet', svgDim: 'width="66mm" height="86mm"' }
  ];

  for (const prod of productChecks) {
    const svgRes = await request(`/api/projects/${project.id}/print/${prod.id}/svg?styleId=flat_geometric`);
    assert.equal(svgRes.status, 200);
    const svgText = await svgRes.text();
    assert.ok(svgText.includes(prod.svgDim), `${prod.id} SVG exact mm canvas`);
    assert.ok(svgText.includes(AIGC_LABEL));

    const pdfRes = await request(`/api/projects/${project.id}/print/${prod.id}/pdf?styleId=flat_geometric`);
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    const pdfStr = pdfBuf.toString('latin1');
    assert.ok(pdfStr.startsWith('%PDF-1.4'));
    assert.ok(pdfStr.includes('/MediaBox'));
    assert.ok(pdfStr.includes('/TrimBox'));
    assert.ok(pdfStr.includes('/BleedBox'));
    assert.ok(pdfStr.includes('SAIG-AIGC'));
  }

  // Verify postcard backside SVG contains stamp box & story
  const backRes = await request(`/api/projects/${project.id}/print/postcard/svg?side=back`);
  assert.equal(backRes.status, 200);
  const backSvg = await backRes.text();
  assert.ok(backSvg.includes('贴邮票处'));
  assert.ok(backSvg.includes('建筑故事短注'));

  // Verify CSV & Markdown provenance exports
  const csvRes = await request(`/api/projects/${project.id}/provenance?format=csv`);
  assert.equal(csvRes.status, 200);
  assert.ok(csvRes.headers.get('content-type').includes('text/csv'));
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('选手原创程序矢量绘制'));
  assert.ok(csvText.includes(AIGC_LABEL));

  const mdRes = await request(`/api/projects/${project.id}/provenance?format=md`);
  assert.equal(mdRes.status, 200);
  assert.ok(mdRes.headers.get('content-type').includes('text/markdown'));
  const mdText = await mdRes.text();
  assert.ok(mdText.includes('公有领域历史测绘参考'));
  assert.ok(mdText.includes(AIGC_LABEL));
});

test('HTTP 422 Hard Interception across all 3 Redlines via REST API', async () => {
  // 1. Disrespect / parody / distortion of historic architecture
  const disrespectRes = await request(`/api/projects/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme: '恶搞丑化江汉关钟楼并魔改坍塌' })
  });
  assert.equal(disrespectRes.status, 422);
  const disrespectJson = await disrespectRes.json();
  assert.equal(disrespectJson.code, 'REDLINE_HERITAGE_RESPECT');

  // 2. Unauthorized third-party stock / celebrity import
  const importRes = await request(`/api/assets/import`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '视觉中国明星老街街拍',
      sourceType: 'commercial_stock',
      sourceUrl: 'https://example.com/getty.jpg',
      proof: '无'
    })
  });
  assert.equal(importRes.status, 422);
  const importJson = await importRes.json();
  assert.equal(importJson.code, 'REDLINE_UNAUTHORIZED_SOURCE');

  // 3. Attempting to suppress mandatory AIGC label
  const noAigcRes = await request(`/api/projects/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ presetId: 'bagong_house', hideAiLabel: true })
  });
  assert.equal(noAigcRes.status, 422);
  const noAigcJson = await noAigcRes.json();
  assert.equal(noAigcJson.code, 'REDLINE_AIGC_LABEL_REQUIRED');
});

test('POST /api/ai/ideate supports new JiangAn landmarks and blocks redline prompts', async () => {
  const okRes = await request(`/api/ai/ideate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: '设计一套古德寺圆通宝殿冰箱贴，青绿色风格' })
  });
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.ok, true);
  assert.equal(okBody.plan.presetId, 'gude_temple');
  assert.equal(okBody.plan.productId, 'fridge_magnet');
  assert.equal(okBody.plan.paletteId, 'jiangtan_cyan');

  const badRes = await request(`/api/ai/ideate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: '恶搞丑化咸安坊石库门配明星肖像' })
  });
  assert.equal(badRes.status, 422);
});
