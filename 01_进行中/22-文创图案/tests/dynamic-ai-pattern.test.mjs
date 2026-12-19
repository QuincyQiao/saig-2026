import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { sanitizeSvgFragment } from '../src/svg-sanitizer.mjs';
import { createAppServer } from '../server.mjs';
import { AIGC_LABEL } from '../src/presets.mjs';
import { testClient } from './http-helper.mjs';

test('SVG 净化器安全测试：彻底剥离 script / onload / foreignObject / image / use / iframe / style / href / url(http，保留合法几何矢量', () => {
  const dirty = `
    <svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
      <script>window.pwn=1</script>
      <style>path{fill:url(http://evil.example/a)}</style>
      <foreignObject width="120" height="120"><body onload="evil()">xss</body></foreignObject>
      <iframe src="https://evil.example"></iframe>
      <image href="https://evil.example/a.png" width="50" height="50"/>
      <use xlink:href="javascript:alert(1)"/>
      <g transform="translate(8 12) rotate(30 100 100)" onclick="bad()" style="opacity:0">
        <path d="M 100 30 C 125 60 125 110 100 140 C 75 110 75 60 100 30 Z" fill="#A8384E" stroke="#2D1C21" stroke-width="2" onload="xss()" href="javascript:void(0)"/>
        <circle cx="100" cy="100" r="18" fill="#D8A24A" opacity="0.9" onmouseover="bad()"/>
        <ellipse cx="100" cy="148" rx="40" ry="10" fill="url(https://evil.example/b)" stroke="#2D1C21"/>
        <polyline points="40,160 100,145 160,160" fill="none" stroke="#246B64" stroke-width="2.5" stroke-linecap="round"/>
      </g>
    </svg>
  `;

  const res = sanitizeSvgFragment(dirty);
  assert.ok(res.elementCount >= 4, `合法几何元素应被保留，实际 ${res.elementCount}`);
  assert.ok(res.strippedCount > 0, '应记录被剥离的危险标签或属性');

  assert.ok(!/<script/i.test(res.svg));
  assert.ok(!/window\.pwn/i.test(res.svg));
  assert.ok(!/<foreignobject/i.test(res.svg));
  assert.ok(!/<iframe/i.test(res.svg));
  assert.ok(!/<image/i.test(res.svg));
  assert.ok(!/<use/i.test(res.svg));
  assert.ok(!/<style/i.test(res.svg));
  assert.ok(!/\bon[a-z]+\s*=/i.test(res.svg));
  assert.ok(!/javascript:/i.test(res.svg));
  assert.ok(!/url\s*\(/i.test(res.svg));
  assert.ok(!/href\s*=/i.test(res.svg));
  assert.ok(!/style\s*=/i.test(res.svg));

  assert.ok(res.svg.includes('<path d="M 100 30 C 125 60 125 110 100 140 C 75 110 75 60 100 30 Z" fill="#A8384E" stroke="#2D1C21" stroke-width="2"/>'));
  assert.ok(res.svg.includes('<circle cx="100" cy="100" r="18" fill="#D8A24A" opacity="0.9"/>'));
  assert.ok(res.svg.includes('<polyline points="40,160 100,145 160,160" fill="none" stroke="#246B64" stroke-width="2.5" stroke-linecap="round"/>'));
  assert.ok(res.svg.includes('transform="translate(8 12) rotate(30 100 100)"'));
});

test('临时 HTTP mock server (SAIG_AI_WORK_URL) 联调：两个不同自由主题调用 /work/22 并产出明显不同的 3 套图案、载体效果图与 PDF，且必含 AI辅助生成 标识', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig22-mock-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const calls = [];
  const mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      calls.push({ url: req.url, action: body.action, input: body.input });
      const text = String(body?.input?.theme || body?.input?.prompt || '');
      let data;
      if (text.includes('梅花')) {
        data = {
          themeName: '东湖梅花茶席',
          story: '寒梅暗香浮过疏枝，一盏清茶映着宣纸窗影。',
          sealText: '东湖梅韵',
          palette: ['#A62C46', '#69192D', '#DFA749', '#FCF4F2', '#2B181E'],
          paletteName: '绯梅金笺',
          composition: 'radial_medallion',
          motifName: '东湖五瓣寒梅团花',
          // 刻意夹带 script / foreignObject / onload 测试端到端强制净化
          motifSvg: '<g><script>alert(1)</script><foreignObject><img src=x onerror=alert(1)></foreignObject><path d="M 100 100 C 80 65 82 28 100 18 C 118 28 120 65 100 100 Z" fill="#A62C46" stroke="#2B181E" stroke-width="2" onload="evil()"/><circle cx="100" cy="100" r="16" fill="#DFA749"/><polygon points="100,126 122,158 78,158" fill="#69192D"/></g>',
          reason: '以东湖梅花五瓣团花为核心母题，结合放射对称构图与绯梅金笺配色。'
        };
      } else {
        data = {
          themeName: '江城夏夜荷灯',
          story: '夏夜微风轻拂翠叶，荷灯在水波间摇曳生辉。',
          sealText: '荷灯清夏',
          palette: ['#1E6B62', '#134642', '#E5B24C', '#F2F8F5', '#172C2A'],
          paletteName: '碧荷鎏金',
          composition: 'wave_tile',
          motifName: '碧池莲灯叠浪纹',
          motifSvg: '<g><ellipse cx="100" cy="126" rx="56" ry="18" fill="#1E6B62" stroke="#172C2A" stroke-width="2"/><polygon points="100,34 128,112 72,112" fill="#E5B24C" stroke="#134642" stroke-width="2"/><path d="M 28 158 Q 64 140 100 158 T 172 158" fill="none" stroke="#1E6B62" stroke-width="3.5" stroke-linecap="round"/></g>',
          reason: '以莲瓣荷灯与水波叠浪为核心母题，采用碧荷鎏金五色配色。'
        };
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, model: 'deepseek-flash', data }));
    });
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  t.after(() => mockServer.close());

  const prevUrl = process.env.SAIG_AI_WORK_URL;
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_WORK_URL = `http://127.0.0.1:${mockServer.address().port}`;
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_OFFLINE;

  t.after(() => {
    if (prevUrl === undefined) delete process.env.SAIG_AI_WORK_URL; else process.env.SAIG_AI_WORK_URL = prevUrl;
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET; else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const server = createAppServer({ dataDir: tmpDir });
  const request = await testClient(server);
  t.after(async () => { if (server.listening) await new Promise((r) => server.close(r)); });

  // 1) POST /api/ai/ideate 走 /work/22
  const ideateRes = await request('/api/ai/ideate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: '东湖梅花茶席帆布袋' }),
  });
  assert.equal(ideateRes.status, 200);
  const ideateBody = await ideateRes.json();
  assert.equal(ideateBody.mode, 'ai');
  assert.equal(ideateBody.model_source, 'deepseek-flash');
  assert.equal(ideateBody.plan.sealText, '东湖梅韵');

  // 2) POST /api/projects 生成主题 1（东湖梅花茶席）
  const r1 = await request('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme: '东湖梅花茶席' }),
  });
  assert.equal(r1.status, 201);
  const b1 = await r1.json();
  assert.equal(b1.model_source, 'deepseek-flash');
  assert.equal(b1.fallback_used, false);
  const p1 = b1.project;
  assert.equal(p1.patterns.length, 3);
  assert.equal(p1.themeSpec.sealText, '东湖梅韵');
  assert.equal(p1.palette.primary, '#A62C46');
  assert.equal(p1.aiDesign.composition, 'radial_medallion');

  for (const pat of p1.patterns) {
    assert.ok(pat.svg.includes('M 100 100 C 80 65 82 28 100 18'), `${pat.styleId} 应渲染 AI 定制梅花矢量母题`);
    assert.ok(pat.svg.includes('#A62C46'), `${pat.styleId} 应渲染 AI 专属绯梅配色`);
    assert.ok(pat.svg.includes(AIGC_LABEL), `${pat.styleId} 必须包含法定 AI辅助生成 标识`);
    assert.ok(!/<script|onload=|<foreignobject/i.test(pat.svg), `${pat.styleId} 绝不得残留 XSS payload`);
    assert.ok(!pat.svg.includes('architecture-bagong'), '自由主题不得退化为巴公房子写死图案');
  }

  // 验证 3 大载体 PDF 均能无错导出且无 NaN
  for (const prodId of ['postcard', 'tote_bag', 'fridge_magnet']) {
    const pdfRes = await request(`/api/projects/${p1.id}/print/${prodId}/pdf?styleId=flat_geometric`);
    assert.equal(pdfRes.status, 200);
    const pdfStr = Buffer.from(await pdfRes.arrayBuffer()).toString('latin1');
    assert.ok(pdfStr.startsWith('%PDF-1.4'));
    assert.ok(pdfStr.includes('SAIG-AIGC'));
    assert.doesNotMatch(pdfStr, /NaN|Infinity|undefined/);
  }

  // 3) POST /api/projects/generate 生成主题 2（江城夏夜荷灯）
  const r2 = await request('/api/projects/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme: '江城夏夜荷灯' }),
  });
  assert.equal(r2.status, 201);
  const b2 = await r2.json();
  assert.equal(b2.model_source, 'deepseek-flash');
  const p2 = b2.project;
  assert.equal(p2.themeSpec.sealText, '荷灯清夏');
  assert.equal(p2.palette.primary, '#1E6B62');
  assert.equal(p2.aiDesign.composition, 'wave_tile');

  for (const pat of p2.patterns) {
    assert.ok(pat.svg.includes('100,34 128,112 72,112'), `${pat.styleId} 应渲染 AI 定制荷灯矢量母题`);
    assert.ok(pat.svg.includes('#1E6B62'), `${pat.styleId} 应渲染 AI 专属碧荷配色`);
    assert.ok(pat.svg.includes(AIGC_LABEL), `${pat.styleId} 必须包含法定 AI辅助生成 标识`);
  }

  // 两套不同主题的 3 张图案均明显不同
  for (let i = 0; i < 3; i++) {
    assert.notEqual(p1.patterns[i].svg, p2.patterns[i].svg);
  }
  assert.ok(calls.length >= 3, `mock server 应收到 >=3 次 /work/22 调用，实际 ${calls.length}`);
  assert.ok(calls.every((c) => c.url === '/work/22'));
});

test('离线动态参数引擎：不同自由主题生成不同构图、配色、篆印与原创矢量，绝不输出同一写死图案', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'saig22-offline-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const server = createAppServer({ dataDir: tmpDir });
  const request = await testClient(server);
  t.after(async () => { if (server.listening) await new Promise((r) => server.close(r)); });

  const rA = await request('/api/projects/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme: '东湖疏影梅花茶席' }),
  });
  const rB = await request('/api/projects/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ theme: '长江青花帆影渡口' }),
  });
  assert.equal(rA.status, 201);
  assert.equal(rB.status, 201);
  const pA = (await rA.json()).project;
  const pB = (await rB.json()).project;

  assert.notEqual(pA.palette.primary, pB.palette.primary);
  assert.notEqual(pA.themeSpec.sealText, pB.themeSpec.sealText);
  assert.notEqual(pA.aiDesign.motifSvg, pB.aiDesign.motifSvg);
  assert.notEqual(pA.patterns[0].svg, pB.patterns[0].svg);
  assert.ok(!pA.patterns[0].svg.includes('architecture-bagong'));
  assert.ok(!pB.patterns[0].svg.includes('architecture-bagong'));
  assert.ok(pA.patterns[0].svg.includes(AIGC_LABEL));
  assert.ok(pB.patterns[0].svg.includes(AIGC_LABEL));

  // 离线动态生成的自定义主题同样能无错导出 PDF
  const pdfA = await request(`/api/projects/${pA.id}/print/postcard/pdf?styleId=emblem_pattern`);
  assert.equal(pdfA.status, 200);
  const pdfAStr = Buffer.from(await pdfA.arrayBuffer()).toString('latin1');
  assert.ok(pdfAStr.startsWith('%PDF-1.4'));
  assert.doesNotMatch(pdfAStr, /NaN|Infinity|undefined/);
});
