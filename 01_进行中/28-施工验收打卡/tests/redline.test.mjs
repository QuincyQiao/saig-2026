// 红线硬拦截：照片只用于项目内部 + 零外部依赖/CDN + AI 标识
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer, login, authed, MANAGER, CREW, OTHER_MANAGER } from './helpers.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const auditOf = (dir) => fs.readFileSync(path.join(dir, 'audit.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));

async function setup(t) {
  const s = await startServer();
  t.after(() => s.close());
  const m = await login(s.base, MANAGER);
  const api = authed(s.base, m.token);
  const r = await api('/api/projects/P28-JA/checkins', { method: 'POST', body: { pointId: 'S05', simulate: 'ok' } });
  return { s, token: m.token, api, photoId: r.body.checkin.photoId };
}

test('未带项目内部凭证访问 /api/photos/* → 403 并写审计', async (t) => {
  const { s, photoId } = await setup(t);
  for (const p of [`/api/photos/${photoId}`, '/api/photos/anything', '/api/photos/', `/api/photos/${photoId}/raw`]) {
    const r = await fetch(s.base + p);
    assert.equal(r.status, 403, p);
  }
  const bad = await fetch(`${s.base}/api/photos/${photoId}`, { headers: { Authorization: 'Bearer forged.token' } });
  assert.equal(bad.status, 403, '伪造令牌');
  const log = auditOf(s.dataDir).filter((e) => e.result === 'deny' && e.path.startsWith('/api/photos'));
  assert.ok(log.length >= 5);
  assert.ok(log.some((e) => e.targetPid === 'P28-JA'), '审计记录被访问项目');
});

test('/api/export-public 及各类公网外传/公开分享接口：无论是否带令牌一律 403', async (t) => {
  const { s, token, photoId } = await setup(t);
  const paths = [
    '/api/export-public', '/api/share', `/api/share/${photoId}`, '/api/public/photos', '/api/external/upload', '/api/publish',
    `/api/photos/${photoId}/public`, `/api/photos/${photoId}/share`, `/api/photos/${photoId}/link`,
    '/api/projects/P28-JA/export-public', '/api/projects/P28-JA/share', '/api/projects/P28-JA/publish', '/share/abc', '/public/x.png',
  ];
  for (const p of paths) {
    for (const headers of [{}, { Authorization: `Bearer ${token}` }]) {
      for (const method of ['GET', 'POST']) {
        const r = await fetch(s.base + p, { method, headers });
        assert.equal(r.status, 403, `${method} ${p} ${headers.Authorization ? '(带令牌)' : ''}`);
      }
    }
  }
  const log = auditOf(s.dataDir).filter((e) => e.kind === 'public_export');
  assert.equal(log.length, paths.length * 4);
});

test('跨项目读取照片/数据被隔离 → 403', async (t) => {
  const { s, photoId } = await setup(t);
  const other = authed(s.base, (await login(s.base, OTHER_MANAGER)).token);
  assert.equal((await other(`/api/photos/${photoId}`)).status, 403, '他项目令牌读本项目照片');
  for (const p of ['/progress', '/points', '/points/S05', '/points/S05/effect.svg', '/progress.csv', '/audit']) {
    assert.equal((await other('/api/projects/P28-JA' + p)).status, 403, p);
  }
  // 他项目自身数据可正常访问（隔离而非全局封禁）
  assert.equal((await other('/api/projects/P28-HK/progress')).status, 200);
  const deny = auditOf(s.dataDir).filter((e) => e.kind === 'cross_project');
  assert.ok(deny.length >= 7);
  assert.ok(deny.every((e) => e.pid === 'P28-HK' && e.targetPid === 'P28-JA'));
});

test('照片目录按项目隔离存储', async (t) => {
  const { s, photoId } = await setup(t);
  assert.ok(fs.existsSync(path.join(s.dataDir, 'photos', 'P28-JA', `${photoId}.png`)));
  assert.ok(!fs.existsSync(path.join(s.dataDir, 'photos', 'P28-HK', `${photoId}.png`)));
});

test('禁止 URL 携带凭证形成可转发外链 → 403', async (t) => {
  const { s, token, photoId } = await setup(t);
  for (const q of [`token=${token}`, `access_token=${token}`, 'sig=abc', 'share=1']) {
    assert.equal((await fetch(`${s.base}/api/photos/${photoId}?${q}`)).status, 403, q);
    assert.equal((await fetch(`${s.base}/api/projects/P28-JA/progress?${q}`, { headers: { Authorization: `Bearer ${token}` } })).status, 403, q);
  }
});

test('第三方页面跨源调用 → 403', async (t) => {
  const { s, token, photoId } = await setup(t);
  const r = await fetch(`${s.base}/api/photos/${photoId}`, { headers: { Authorization: `Bearer ${token}`, Origin: 'https://evil.example' } });
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});

test('项目内部凭证下可预览：照片带「内部施工验收留存 · 严禁外传」水印、隔离标记与 AI 标识、禁缓存', async (t) => {
  const { s, api, photoId } = await setup(t);
  const r = await api(`/api/photos/${photoId}`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /image\/svg\+xml/);
  assert.equal(r.headers.get('cache-control'), 'no-store, private');
  assert.equal(r.headers.get('x-internal-only'), 'project-scoped');
  assert.ok(r.body.includes('内部施工验收留存 · 严禁外传'));
  assert.match(r.body, /"isolation":"project:P28-JA"/);
  assert.match(r.body, /"internalOnly":true/);
  assert.match(r.body, /AI合成模拟现场照片/);
  assert.match(r.body, /人工智能生成合成内容标识办法/);
  // 存证 PNG 本身也写入隐式水印/隔离标记
  const { decodePNG } = await import('../lib/png.mjs');
  const meta = decodePNG(fs.readFileSync(path.join(s.dataDir, 'photos', 'P28-JA', `${photoId}.png`))).meta;
  assert.equal(meta.Watermark, '内部施工验收留存 · 严禁外传');
  assert.equal(meta.Isolation, 'project:P28-JA');
  const ok = auditOf(s.dataDir).find((e) => e.result === 'allow' && e.path === `/api/photos/${photoId}`);
  assert.ok(ok, '内部预览亦留审计');
});

test('效果图同样仅限项目令牌访问', async (t) => {
  const { s } = await setup(t);
  assert.equal((await fetch(`${s.base}/api/projects/P28-JA/points/S01/effect.svg`)).status, 403);
  const c = authed(s.base, (await login(s.base, CREW)).token);
  const r = await c('/api/projects/P28-JA/points/S01/effect.svg');
  assert.equal(r.status, 200);
  assert.match(r.body, /AI生成示意效果图/);
});

test('API 响应不含任何公开分享链接字段', async (t) => {
  const { api } = await setup(t);
  const bodies = [await api('/api/projects/P28-JA/progress'), await api('/api/projects/P28-JA/points/S05')];
  for (const b of bodies) assert.ok(!/shareUrl|publicUrl|https?:\/\//i.test(JSON.stringify(b.body)));
});

test('零外部 npm 依赖、零外部 CDN', () => {
  const pkg = JSON.parse(fs.readFileSync(root + 'package.json', 'utf8'));
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0);
  assert.equal(Object.keys(pkg.devDependencies || {}).length, 0);
  assert.ok(!fs.existsSync(root + 'node_modules'));
  const files = [
    'server.mjs', ...['lib', 'public'].flatMap(dir => fs.readdirSync(root + dir, { recursive: true })
      .map(f => dir + '/' + f).filter(f => fs.statSync(root + f).isFile())),
  ];
  for (const f of files) {
    const src = fs.readFileSync(root + f, 'utf8');
    for (const m of src.matchAll(/from\s+['"]([^'"]+)['"]/g)) assert.ok(m[1].startsWith('node:') || m[1].startsWith('.'), `${f} 引入外部模块 ${m[1]}`);
    const urls = [...src.matchAll(/https?:\/\/[^\s'"`)<]+/g)].map((x) => x[0]).filter((u) => !u.startsWith('http://www.w3.org/') && !/^https?:\/\/(local|127\.0\.0\.1|\$\{)/.test(u));
    assert.deepEqual(urls, [], `${f} 含外部 URL`);
  }
});
