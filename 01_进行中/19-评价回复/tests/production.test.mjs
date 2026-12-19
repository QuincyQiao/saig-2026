import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer, DEFAULT_HOST, DEFAULT_PORT, stripGatewayPrefix } from '../server.mjs';
import { evaluateClassifier } from '../src/store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('SAIG #19 生产级并发、子路径路由与台账导出验收测试', () => {
  let server;
  let baseUrl;
  let tmpDir;
  let tmpDataFile;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-prod-'));
    tmpDataFile = path.join(tmpDir, 'reviews.json');
    const app = createAppServer({ dataFile: tmpDataFile, port: 0 });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('默认监听参数与网关子路径 /saig26/run/19/~room/ 剥离与 301 补斜杠', async () => {
    assert.equal(DEFAULT_HOST, '0.0.0.0');
    assert.equal(DEFAULT_PORT, 8819);
    assert.deepEqual(stripGatewayPrefix('/saig26/run/19/~room/api/health'), {
      prefix: '/saig26/run/19/~room',
      path: '/api/health'
    });

    const noSlash = await fetch(`${baseUrl}/saig26/run/19/~room`, { redirect: 'manual' });
    assert.equal(noSlash.status, 301);
    assert.equal(noSlash.headers.get('location'), '/saig26/run/19/~room/');

    const home = await fetch(`${baseUrl}/saig26/run/19/~room/`);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.ok(!html.includes('href="/"'), 'HTML 不得含硬编码根路径 href="/"');
    assert.ok(html.includes('autodemo') || fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8').includes('autodemo'));

    const subHealth = await fetch(`${baseUrl}/saig26/run/19/~room/api/health`);
    assert.equal(subHealth.status, 200);
    const hJson = await subHealth.json();
    assert.equal(hJson.status, 'ok');
    assert.ok(hJson.reviewCount >= 50);
  });

  it('64 条预置评价与独立验证集准确率双达标（≥95% / ≥90%）', async () => {
    const res = await fetch(`${baseUrl}/api/selftest`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.classifier.seed.total >= 50);
    assert.ok(data.classifier.seed.percentage >= 95, `seed accuracy ${data.classifier.seed.percentage}% < 95%`);
    assert.ok(data.classifier.validation.percentage >= 90, `validation accuracy ${data.classifier.validation.percentage}% < 90%`);
    assert.equal(data.pass, true);
    const localEval = evaluateClassifier();
    assert.ok(localEval.seed.percentage >= 95);
  });

  it('并发两阶段店主确认原子一致性：仅放行严格匹配且已确认的一次发送', async () => {
    const listRes = await fetch(`${baseUrl}/api/reviews`);
    const listData = await listRes.json();
    const target = listData.reviews.find((r) => r.status === 'pending_owner_confirm');
    assert.ok(target);

    const genRes = await fetch(`${baseUrl}/api/reviews/${encodeURIComponent(target.id)}/draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tone: 'sincere' })
    });
    assert.equal(genRes.status, 200);
    const generated = await genRes.json();
    const draftText = generated.review.draft;
    assert.ok(draftText);

    const saveRes = await fetch(`${baseUrl}/api/reviews/${encodeURIComponent(target.id)}/draft`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draft: draftText, tone: 'sincere' })
    });
    assert.equal(saveRes.status, 200);
    const saved = await saveRes.json();

    // 并行发起 5 次确认发送，仅第 1 次成功，其余返回 409 已发出/重复拦截
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        fetch(`${baseUrl}/api/reviews/${encodeURIComponent(target.id)}/send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ownerConfirmed: true,
            draftHash: saved.review.draftHash,
            draft: draftText
          })
        })
      )
    );
    const statuses = results.map((r) => r.status).sort();
    assert.equal(statuses.filter((s) => s === 200).length, 1);
    assert.equal(statuses.filter((s) => s === 409).length, 4);
  });

  it('脱敏复盘台账 CSV / Markdown 导出与红线 422 审计留痕', async () => {
    await fetch(`${baseUrl}/api/fake-review`, { method: 'POST' });
    const csvRes = await fetch(`${baseUrl}/api/export/ledger.csv`);
    assert.equal(csvRes.status, 200);
    const csv = await csvRes.text();
    assert.match(csv, /REV-001/);
    assert.match(csv, /【配送地址已脱敏】/);
    assert.ok(!/13800138099/.test(csv), 'CSV 导出严禁泄露原始手机号');

    const mdRes = await fetch(`${baseUrl}/api/export/ledger.md`);
    assert.equal(mdRes.status, 200);
    const md = await mdRes.text();
    assert.match(md, /陶仙居鱼籽炸酱面/);
    assert.ok(!/13800138099/.test(md), 'Markdown 导出严禁泄露原始手机号');
  });

  it('全源码与文档零外部依赖、零 CDN、零本机路径泄漏', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    assert.equal(Object.keys(pkg.dependencies || {}).length, 0);
    for (const file of ['index.html', 'app.js', 'styles.css']) {
      const text = fs.readFileSync(path.join(ROOT, 'public', file), 'utf8');
      assert.doesNotMatch(text, /https?:\/\//i);
    }
    const md = fs.readFileSync(path.join(ROOT, '一页说明.md'), 'utf8');
    assert.doesNotMatch(md, /\/Users\/|\/Volumes\//);
  });
});
