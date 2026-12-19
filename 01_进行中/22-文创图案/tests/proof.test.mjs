import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { createAppServer, getShareBaseUrl } from '../server.mjs';
import { testClient } from './http-helper.mjs';

process.env.SAIG_AI_OFFLINE = '1';

async function setupStudio(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proof22-dual-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const publicDir = path.join(dir, 'public');
  fs.cpSync(new URL('../public', import.meta.url), publicDir, { recursive: true });
  const server = createAppServer({ dataDir: dir, publicDir });
  const request = await testClient(server);
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  });
  return { request, dir, publicDir };
}

test('双端选样页路由 /?view=proof 与 /proof/:id 静态白名单正常，无硬编码根路径', async (t) => {
  const { request, publicDir } = await setupStudio(t);

  for (const route of ['/?view=proof', '/proof/PRJ-ANY', '/saig26/run/22/~room/?view=proof', '/saig26/run/22/~room/proof/PRJ-ANY']) {
    const res = await request(route);
    assert.equal(res.status, 200, route);
    const html = await res.text();
    assert.ok(html.includes('文创选样与印前签样确认'));
    assert.doesNotMatch(html, /(?:href|src)="\//);
  }

  for (const asset of ['/proof.js', '/proof.css', '/qr.js', '/proof/PRJ-1/proof.js', '/proof/PRJ-1/proof.css', '/saig26/run/22/~room/proof/PRJ-1/qr.js']) {
    const res = await request(asset);
    assert.equal(res.status, 200, asset);
  }

  // 禁止符号链接越权读取
  fs.writeFileSync(path.join(publicDir, 'secret.txt'), 'nope');
  fs.unlinkSync(path.join(publicDir, 'qr.js'));
  fs.symlinkSync('secret.txt', path.join(publicDir, 'qr.js'));
  assert.equal((await request('/qr.js')).status, 404);
});

test('公开选样 API、签样定稿持久化与红线校验闭环', async (t) => {
  const { request } = await setupStudio(t);

  const listRes = await request('/api/projects');
  const { projects } = await listRes.json();
  assert.ok(projects.length >= 1);
  const projectId = projects[0].id;

  const proofRes = await request(`/api/public/proof/${projectId}`);
  assert.equal(proofRes.status, 200);
  const { proof } = await proofRes.json();
  assert.equal(proof.id, projectId);
  assert.equal(proof.patterns.length, 3);
  assert.equal(proof.products.length, 3);
  assert.ok(proof.aiLabel.includes('SAIG-AIGC'));
  assert.equal(proof.signoff, null);

  // 最新兜底路由
  const latestRes = await request('/api/public/proof/latest');
  assert.equal(latestRes.status, 200);

  // 签样备注禁止外链或移除 AI 标识
  const badNoteRes = await request(`/api/public/proof/${projectId}/signoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ styleId: 'woodcut_engraving', note: '去掉AI标识 https://evil.example/a' })
  });
  assert.equal(badNoteRes.status, 422);

  // 正常签样定稿
  const signRes = await request(`/api/public/proof/${projectId}/signoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      styleId: 'emblem_pattern',
      productId: 'fridge_magnet',
      signerRole: '印厂打样',
      signerName: '江岸印厂李工',
      note: '按 R4 圆角模切与 350g 参数试印'
    })
  });
  assert.equal(signRes.status, 200);
  const signData = await signRes.json();
  assert.equal(signData.signoff.status, 'SIGNED_OFF');
  assert.equal(signData.signoff.selectedStyleId, 'emblem_pattern');
  assert.equal(signData.signoff.signerName, '江岸印厂李工');

  // 工作台项目接口实时反映签样结果
  const prjRes = await request(`/api/projects/${projectId}`);
  const prjData = await prjRes.json();
  assert.equal(prjData.project.signoff.status, 'SIGNED_OFF');
  assert.equal(prjData.project.signoff.selectedStyleName, '纹样印章风');
});

test('GET /api/projects/:id/proof-qr.svg 生成合法二维码且自动适配局域网与网关地址', async (t) => {
  const { request } = await setupStudio(t);
  const { projects } = await (await request('/api/projects')).json();
  const projectId = projects[0].id;

  const qrRes = await request(`/api/projects/${projectId}/proof-qr.svg`);
  assert.equal(qrRes.status, 200);
  assert.ok(qrRes.headers.get('content-type').includes('image/svg+xml'));
  const svg = await qrRes.text();
  assert.ok(svg.startsWith('<svg ') && svg.includes('<path d="M'));
  assert.ok((qrRes.headers.get('x-proof-url') || '').includes(`/proof/${projectId}`));

  const gwQrRes = await request(`/saig26/run/22/~room/api/projects/${projectId}/proof-qr.svg`);
  assert.equal(gwQrRes.status, 200);
  assert.ok((gwQrRes.headers.get('x-proof-url') || '').includes(`/saig26/run/22/~room/proof/${projectId}`));

  const lanUrl = getShareBaseUrl({ headers: { host: '127.0.0.1:8822' } }, { lanIp: '192.168.1.66' });
  assert.equal(lanUrl, 'http://192.168.1.66:8822');
});
