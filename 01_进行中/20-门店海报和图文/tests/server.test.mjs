import { SqlState } from '../sqlite-store.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const tmp = mkdtempSync(join(tmpdir(), 'saig20-test-'));
process.env.DATA_DIR = join(tmp, 'data');
process.env.DELIVERABLES_DIR = join(tmp, 'deliverables');
const { start, route } = await import('../server.mjs');
let server, base;

before(async () => { server = await start(0); base = `http://127.0.0.1:${server.address().port}`; });
after(() => { server.close(); rmSync(tmp, { recursive: true, force: true }); });

const req = async (path, opt = {}) => {
  const r = await fetch(base + path, { ...opt, headers: { 'Content-Type': 'application/json' }, body: opt.body ? JSON.stringify(opt.body) : undefined });
  const ct = r.headers.get('content-type') || '';
  return { status: r.status, ct, body: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
};

test('GET / 返回 200 工作台页面；/api/health 正常', async () => {
  const r = await req('/');
  assert.equal(r.status, 200);
  assert.ok(r.body.toString().includes('一键 AI 标识与极限词合规体检'));
  const h = await req('/api/health');
  assert.equal(h.status, 200);
  assert.equal(h.body.ok, true);
  assert.equal(h.body.assets, 9);
});

test('node server.mjs 遵守 PORT 环境变量启动', async () => {
  const port = 20000 + Math.floor(Math.random() * 20000);
  const root = fileURLToPath(new URL('..', import.meta.url));
  const child = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  try {
    let ok = false;
    for (let i = 0; i < 50 && !ok; i++) {
      await new Promise((r) => setTimeout(r, 100));
      try { ok = (await fetch(`http://127.0.0.1:${port}/`)).status === 200; } catch { /* 尚未就绪 */ }
    }
    assert.ok(ok, `端口 ${port} 上 GET / 应返回 200`);
  } finally { child.kill(); }
});

test('资产接口：9 张图的 SVG / PDF 可下载', async () => {
  const r = await req('/api/assets');
  assert.equal(r.body.assets.length, 9);
  const svg = await req('/api/assets/poster-1.svg');
  assert.equal(svg.status, 200);
  assert.match(svg.ct, /image\/svg\+xml/);
  const pdf = await req('/api/assets/menu.pdf?download=1');
  assert.equal(pdf.status, 200);
  assert.equal(pdf.ct, 'application/pdf');
  assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
  assert.equal((await req('/api/xhs/bundle.pdf')).status, 200);
  assert.equal((await req('/api/assets/nope.svg')).status, 404);
});

test('红线硬拦截：保存含极限词/功效词/假评价的文案 → HTTP 422，数据不落盘', async () => {
  const before = await req('/api/copy');
  for (const patch of [{ poster1: { titleB: '武汉最正宗' } }, { poster2: { intro: '酸梅汤消暑养胃' } }, { xhs: { post: { body: '顾客好评如潮，五星推荐' } } }, { menu: { title: '顶级独家秘方菜单' } }]) {
    const r = await req('/api/copy', { method: 'PATCH', body: { patch } });
    assert.equal(r.status, 422, JSON.stringify(patch));
    assert.equal(r.body.error, 'COMPLIANCE_BLOCKED');
    assert.ok(r.body.hits.length > 0);
  }
  const put = await req('/api/copy', { method: 'PUT', body: { copy: { ...before.body.copy, store: { ...before.body.copy.store, name: '第一面馆' } } } });
  assert.equal(put.status, 422);
  const afterCopy = await req('/api/copy');
  assert.deepEqual(afterCopy.body.copy, before.body.copy, '被拦截的内容不得写入');
  const log = await req('/api/compliance/blocked');
  assert.ok(log.body.items.length >= 5, '拦截记录落盘');
});

test('实时预览与文案自检接口同样 422', async () => {
  const p = await req('/api/preview', { method: 'POST', body: { id: 'xhs-01', patch: { xhs: { cards: [{ kicker: '明星同款', title: 'x', subtitle: '', points: [] }] } } } });
  assert.equal(p.status, 422);
  const c = await req('/api/compliance/check', { method: 'POST', body: { text: '吃了能降脂抗衰老' } });
  assert.equal(c.status, 422);
  const ok = await req('/api/compliance/check', { method: 'POST', body: { text: '一碗滚烫的江城老味道' } });
  assert.equal(ok.status, 200);
});

test('合规修改可以保存并持久化到 data/，图片随之更新', async () => {
  const r = await req('/api/copy', { method: 'PATCH', body: { patch: { poster1: { titleB: '江城热面香' } } } });
  assert.equal(r.status, 200);
  assert.ok(new SqlState(join(process.env.DATA_DIR, 'copy.json')).read().rev>0);
  const svg = (await req('/api/assets/poster-1.svg')).body.toString();
  assert.ok(svg.includes('data-text="江城热面香"'));
  const reset = await req('/api/copy/reset', { method: 'POST' });
  assert.equal(reset.status, 200);
  assert.equal(reset.body.copy.poster1.titleB, '江城老味道');
});

test('一键体检 9/9 通过；一键导出写入 deliverables/', async () => {
  const a = await req('/api/audit');
  assert.equal(a.body.passed, 9);
  assert.equal(a.body.ok, true);
  const e = await req('/api/export', { method: 'POST' });
  assert.equal(e.status, 200);
  const d = process.env.DELIVERABLES_DIR;
  for (const f of ['海报/01-海报-江城老味道-A2.pdf', '海报/02-海报-晨起热干面-A2.svg', '菜单/03-新菜单-A3.pdf', '小红书/xhs-06-到店小贴士.svg', '小红书/小红书图文-6张合集.pdf', '小红书/小红书正文与话题.txt', 'manifest.json']) {
    assert.ok(existsSync(join(d, f)), f);
  }
  const man = JSON.parse(readFileSync(join(d, 'manifest.json'), 'utf8'));
  assert.equal(man.audit.passed, 9);
  const served = await req('/deliverables/' + encodeURIComponent('小红书') + '/' + encodeURIComponent('小红书正文与话题.txt'));
  assert.equal(served.status, 200);
  const trav = await req('/deliverables/..%2F..%2Fserver.mjs');
  assert.ok([403, 404].includes(trav.status), '禁止目录穿越');
});

test('小红书正文接口：可直接复制的文本 + 话题', async () => {
  const r = await req('/api/xhs/post');
  assert.ok(r.body.text.includes('#鱼籽炸酱面'));
  assert.deepEqual(r.body.hits, []);
  const m = await req('/api/menu');
  assert.equal(m.body.combos.length, 3);
});

test('网关反代子路径剥离、qr.js 静态资源与 GET /api/lan', async () => {
  assert.equal(route('/saig26/run/20/~room/'), '/');
  assert.equal(route('/saig26/run/20/~room/api/lan'), '/api/lan');
  assert.equal(route('/saig26/run/20/~room/qr.js?v=1'), '/qr.js');

  const qr = await req('/saig26/run/20/~room/qr.js');
  assert.equal(qr.status, 200);
  assert.ok(qr.body.toString().includes('SAIG_QR_SVG'));

  const lan = await req('/saig26/run/20/~room/api/lan');
  assert.equal(lan.status, 200);
  assert.equal(lan.body.ok, true);
  assert.equal(lan.body.port, server.address().port);
  assert.ok(Array.isArray(lan.body.ips));
  assert.ok(Array.isArray(lan.body.urls));
});

test('独立手机预览路由 /?view=preview 与改字后 rev 同步递增、界面清洗测试字眼', async () => {
  const page = await req('/?view=preview');
  assert.equal(page.status, 200);
  const html = page.body.toString();
  assert.ok(html.includes('id="preview-root"'));
  assert.ok(html.includes('id="qrModal"'));
  assert.ok(html.includes('src="qr.js"'));
  assert.ok(!html.includes('POST api/compliance/check → 422</small>'));
  assert.ok(!html.includes('data/blocked.jsonl</small>'));

  const before = await req('/api/copy');
  const r = await req('/api/copy', { method: 'PATCH', body: { patch: { poster1: { titleB: '汉口热面香' } } } });
  assert.equal(r.status, 200);
  const after = await req('/api/copy');
  assert.ok(after.body.meta.rev > before.body.meta.rev);
  await req('/api/copy/reset', { method: 'POST' });
});
