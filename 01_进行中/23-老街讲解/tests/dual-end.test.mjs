import { SqlLog } from '../sqlite-store.mjs';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server.mjs';

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function closeServer(server) {
  if (server && server.listening) {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('双端协同角色隔离、门牌二维码与守卫工单回流（#23 老街讲解）', () => {
  let tmpDir;
  let server;
  let baseUrl;
  let qaLogPath;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig23-dual-test-'));
    qaLogPath = path.join(tmpDir, 'qa-log.jsonl');
    server = createServer({
      env: { SAIG_AI_OFFLINE: '1' },
      auditFilePath: path.join(tmpDir, 'judge-audit.json'),
      qaLogPath
    });
    baseUrl = await listen(server);
  });

  after(async () => {
    await closeServer(server);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('双端静态页面白名单与网关子路径可访问，且游客端严格角色隔离', async () => {
    const routes = [
      '/tour.html?b=bagong',
      '/curator.html',
      '/qr.js',
      '/styles.css',
      '/app.js',
      '/voice-player.js',
      '/audio/manifest.json',
      '/saig26/run/23/~room88/tour.html?b=bagong',
      '/saig26/run/23/~room88/curator.html'
    ];
    for (const r of routes) {
      const res = await fetch(`${baseUrl}${r}`);
      assert.equal(res.status, 200, `路由应返回 200: ${r}`);
    }

    const tourHtml = await (await fetch(`${baseUrl}/tour.html`)).text();
    assert.doesNotMatch(tourHtml, /出处清单\.md/);
    assert.doesNotMatch(tourHtml, /乾隆/);
    assert.doesNotMatch(tourHtml, /发单方/);
    assert.doesNotMatch(tourHtml, /https?:\/\//i);

    const indexHtml = await (await fetch(`${baseUrl}/index.html`)).text();
    assert.doesNotMatch(indexHtml, /发单方赛后择优合作/);
    assert.match(indexHtml, /href="\.\/tour\.html"/);
    assert.match(indexHtml, /href="\.\/curator\.html"/);
    const appJs = await (await fetch(`${baseUrl}/app.js`)).text();
    const quickBlock = appJs.split('quickPrompts: [')[1].split('],')[0];
    assert.doesNotMatch(quickBlock, /乾隆/);
    assert.doesNotMatch(appJs, /乾隆/);
  });

  it('GET /api/buildings/:id/qrcode.svg 生成有效 SVG 门牌二维码并拦截非法 ID', async () => {
    const okRes = await fetch(`${baseUrl}/api/buildings/bagong/qrcode.svg`);
    assert.equal(okRes.status, 200);
    assert.match(okRes.headers.get('content-type') || '', /image\/svg\+xml/);
    const svg = await okRes.text();
    assert.match(svg, /^<svg\s/);
    assert.match(svg, /<path\s+d=/);

    const notFoundRes = await fetch(`${baseUrl}/api/buildings/not-exist/qrcode.svg`);
    assert.equal(notFoundRes.status, 404);
  });

  it('POST /api/ask 脱敏写入 qa-log.jsonl，GET /api/curator/logs 实时回流且拦截游客角色越权', async () => {
    // 1. 游客正常提问（核验命中，记录 sourceIds）
    const r1 = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: '巴公房子地址在哪？',
        lang: 'zh',
        buildingId: 'bagong',
        channel: 'tour'
      })
    });
    const j1 = await r1.json();
    assert.equal(r1.status, 200);
    assert.equal(j1.unverified, false);
    assert.ok(j1.sources.length > 0);

    // 2. 游客超纲提问且夹带手机号与邮箱，触发守卫并脱敏落盘
    const r2 = await fetch(`${baseUrl}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: '巴公房子附近有什么密道？联系我13812345678或test@example.com',
        lang: 'zh',
        buildingId: 'bagong',
        channel: 'tour'
      })
    });
    const j2 = await r2.json();
    assert.equal(j2.unverified, true);

    assert.ok(new SqlLog(qaLogPath).read().length>0, '问答应已写入数据库');

    // 3. 游客角色请求策展日志接口应返回 403
    const denied = await fetch(`${baseUrl}/api/curator/logs`, {
      headers: { 'x-saig-role': 'visitor' }
    });
    assert.equal(denied.status, 403);

    // 4. 策展人拉取全部与仅守卫工单日志，验证脱敏与回流字段
    const curRes = await fetch(`${baseUrl}/api/curator/logs?limit=20`);
    assert.equal(curRes.status, 200);
    const curJson = await curRes.json();
    assert.equal(curJson.ok, true);
    assert.equal(curJson.total, 2);
    assert.equal(curJson.unverifiedCount, 1);
    assert.ok(curJson.lanIp);
    assert.match(curJson.tourBaseUrl, /\/tour\.html$/);

    const verifiedEntry = curJson.logs.find((l) => !l.unverified);
    assert.ok(verifiedEntry);
    assert.ok(verifiedEntry.sourceIds.length > 0);

    const maskedEntry = curJson.logs.find((l) => l.unverified);
    assert.ok(maskedEntry);
    assert.doesNotMatch(maskedEntry.question, /13812345678/);
    assert.doesNotMatch(maskedEntry.question, /test@example\.com/);
    assert.match(maskedEntry.question, /1\*{10}/);
    assert.match(maskedEntry.question, /\[已脱敏邮箱\]/);

    const guardOnly = await (await fetch(`${baseUrl}/api/curator/logs?unverified=1`)).json();
    assert.equal(guardOnly.logs.length, 1);
    assert.equal(guardOnly.logs[0].unverified, true);
    assert.equal(guardOnly.logs[0].buildingId, 'bagong');
  });
});
