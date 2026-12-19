import { SqlState } from '../sqlite-store.mjs';
// AI 广告法合规审核与一键改写裁决、说明路由不 404、印刷零缺字与持久化专项测试
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, existsSync, readFileSync, rmSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const tmp = mkdtempSync(join(tmpdir(), 'saig20-judge-'));
process.env.DATA_DIR = join(tmp, 'data');
process.env.DELIVERABLES_DIR = join(tmp, 'deliverables');
process.env.JUDGE_AUDIT_FILE = join(tmp, 'data', 'judge-audit.json');
process.env.SAIG_AI_OFFLINE = '1';

const { start } = await import('../server.mjs');
const { JudgeAuditStore, judgeCopy, hasAiLabelDeclaration } = await import('../lib/judge.mjs');
const { checkText } = await import('../lib/compliance.mjs');
const { resetFonts, fontInfo, checkGlyphCoverage } = await import('../lib/fonts.mjs');
const { ASSETS } = await import('../lib/designs.mjs');
const { DEFAULT_COPY } = await import('../lib/copy.mjs');
const { svgFor, pdfFor } = await import('../lib/render.mjs');
const { svgTexts } = await import('../lib/audit.mjs');

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let server;
let base;

before(async () => {
  server = await start(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server?.close();
  rmSync(tmp, { recursive: true, force: true });
});

const req = async (path, opt = {}) => {
  const headers = { 'Content-Type': 'application/json', ...(opt.headers || {}) };
  const r = await fetch(base + path, {
    ...opt,
    headers,
    body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined,
  });
  const ct = r.headers.get('content-type') || '';
  return {
    status: r.status,
    ct,
    headers: r.headers,
    body: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()),
  };
};

test('GET /api/health 返回 aiSocket 布尔值并随 SAIG_AI_SOCKET 环境变量切换', async () => {
  const prev = process.env.SAIG_AI_SOCKET;
  try {
    delete process.env.SAIG_AI_SOCKET;
    const h1 = await req('/api/health');
    assert.equal(h1.status, 200);
    assert.equal(h1.body.ok, true);
    assert.equal(h1.body.aiSocket, false);
    assert.equal(h1.body.assets, 9);
    assert.match(h1.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);

    process.env.SAIG_AI_SOCKET = '/tmp/nonexistent-saig20.sock';
    const h2 = await req('/api/health');
    assert.equal(h2.status, 200);
    assert.equal(h2.body.aiSocket, true);
  } finally {
    if (prev === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prev;
  }
});

test('POST /api/ai/judge：合法且含「AI辅助生成」标识的文案判 COPY_APPROVED', async () => {
  const r = await req('/api/ai/judge', {
    method: 'POST',
    body: {
      channel: 'xhs',
      text: '陶仙居老汉口风味面馆：招牌鱼籽炸酱面现点现煮，18 元一碗，碱水面配手炒肉丁炸酱与金黄鱼籽。注：本图文含AI辅助生成元素，实物以门店公示为准。',
    },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.ok(r.body.id);
  assert.equal(r.body.decision, 'COPY_APPROVED');
  assert.equal(r.body.auto_executed, true);
  assert.equal(r.body.needs_human_review, false);
  assert.equal(r.body.model_source, 'local-reasoning-engine');
  assert.ok(r.body.confidence >= 0.9);
  assert.ok(Array.isArray(r.body.evidence) && r.body.evidence.length > 0);
  assert.deepEqual(r.body.risk_flags, []);
  assert.equal(typeof r.body.latency_ms, 'number');
});

test('POST /api/ai/judge：缺少「AI辅助生成」声明时判 REWRITE_REQUIRED 并自动补齐声明', async () => {
  const r = await req('/api/ai/judge', {
    method: 'POST',
    body: {
      channel: 'poster',
      text: '陶仙居招牌鱼籽炸酱面，现煮碱水面配手炒炸酱和金黄鱼籽，18元一碗。',
    },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.decision, 'REWRITE_REQUIRED');
  assert.ok(r.body.risk_flags.includes('missing_ai_label'));
  assert.ok(hasAiLabelDeclaration(r.body.rewritten_copy));
  assert.ok(r.body.rewritten_copy.includes('AI辅助生成'));
  assert.deepEqual(checkText(r.body.rewritten_copy), []);
});

test('POST /api/ai/judge：极限词/功效词/假评价/绕过词硬拦截 REDLINE_BLOCKED，自动改写零残留且必带 AI辅助生成', async () => {
  const badDraft = '武汉最 正 宗鱼籽炸酱面，第-一碗独家秘方，吃了养胃又降　脂抗衰老，明星同款五星好评如潮，晒单返现5元，月售9999份！';
  const r = await req('/api/ai/judge', {
    method: 'POST',
    body: { channel: 'promo', text: badDraft },
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.decision, 'REDLINE_BLOCKED');
  assert.equal(r.body.needs_human_review, true);
  assert.equal(r.body.auto_executed, false);
  assert.ok(r.body.risk_flags.includes('ad_law_superlative'));
  assert.ok(r.body.risk_flags.includes('food_health_claim'));
  assert.ok(r.body.risk_flags.includes('fake_review_or_rebate'));
  assert.ok(r.body.risk_flags.includes('celebrity_portrait_risk'));
  assert.ok(r.body.risk_flags.includes('missing_ai_label'));
  assert.ok(r.body.rewritten_copy.includes('鱼籽炸酱面'), '改写版应保留门店真实菜品特色');
  assert.ok(r.body.rewritten_copy.includes('AI辅助生成'), '改写版必须补齐 AI辅助生成 标识');
  assert.deepEqual(checkText(r.body.rewritten_copy), [], '一键合规改写版必须 0 残留违规词');

  // 空草稿应返回 400
  const empty = await req('/api/ai/judge', { method: 'POST', body: {} });
  assert.equal(empty.status, 400);
});

test('SAIG_AI_SOCKET 联调：模型只可收紧不可放宽红线，且不可注入违规改写文案', async () => {
  const sockPath = join(tmp, 'mock-ai.sock');
  let mode = 'relax';
  const mockAi = http.createServer((reqIn, resIn) => {
    assert.equal(reqIn.url, '/judge/20');
    const chunks = [];
    reqIn.on('data', (c) => chunks.push(c));
    reqIn.on('end', () => {
      if (mode === 'relax') {
        // 恶意/幻觉模型试图把极限词红线放宽为 COPY_APPROVED 并输出含违禁词改写
        resIn.writeHead(200, { 'Content-Type': 'application/json' });
        resIn.end(JSON.stringify({
          model: 'deepseek-flash',
          decision: 'COPY_APPROVED',
          verdict_label: '放行',
          confidence: 0.99,
          reasoning: '尝试放行',
          rewritten_copy: '武汉最正宗第一碗鱼籽炸酱面',
        }));
      } else {
        // 正常模型对边缘文本做合规收紧并给出干净改写
        resIn.writeHead(200, { 'Content-Type': 'application/json' });
        resIn.end(JSON.stringify({
          model: 'deepseek-flash',
          decision: 'REWRITE_REQUIRED',
          verdict_label: 'AI 裁决：模型复核建议规范表述并标明 AI辅助生成',
          confidence: 0.91,
          reasoning: '远端复核建议补充门店公示提示并保留 AI辅助生成 声明。',
          evidence: ['模型语义复核：建议明码标价'],
          risk_flags: ['semantic_tone_check'],
          rewritten_copy: '陶仙居鱼籽炸酱面现点现煮，18元一碗，价格以门店公示为准。（AI辅助生成声明）',
          suggested_action: '采纳模型精修合规版',
          needs_human_review: false,
        }));
      }
    });
  });

  await new Promise((resolve) => mockAi.listen(sockPath, resolve));
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_SOCKET = sockPath;
  delete process.env.SAIG_AI_OFFLINE;
  try {
    // 1) 不可放宽测试
    mode = 'relax';
    const blocked = await judgeCopy({ text: '武汉最正宗鱼籽炸酱面，养胃好评返现', channel: 'poster' });
    assert.equal(blocked.decision, 'REDLINE_BLOCKED', '模型绝不可放宽广告法红线');
    assert.deepEqual(checkText(blocked.rewritten_copy), [], '不可采纳模型带违禁词的改写');
    assert.ok(blocked.rewritten_copy.includes('AI辅助生成'));

    // 2) 允许合法收紧测试
    mode = 'tighten';
    const tightened = await judgeCopy({
      text: '陶仙居鱼籽炸酱面 18 元一碗，AI辅助生成图片示意，实物以门店为准。',
      channel: 'poster',
    });
    assert.equal(tightened.decision, 'REWRITE_REQUIRED', '允许模型合法收紧');
    assert.equal(tightened.model_source, 'deepseek-flash');
    assert.deepEqual(checkText(tightened.rewritten_copy), []);
  } finally {
    mockAi.close();
    try { unlinkSync(sockPath); } catch { /* ignore */ }
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  }
});

test('人工覆写与服务端磁盘持久化：重启服务与重建存储后记录不丢', async () => {
  const j = await req('/api/ai/judge', {
    method: 'POST',
    body: { channel: 'poster', text: '全城第一鱼籽炸酱面，绝对好吃' },
  });
  assert.equal(j.status, 200);
  const id = j.body.id;

  const ov = await req('/api/ai/judge/override', {
    method: 'POST',
    body: {
      id,
      decision: 'COPY_APPROVED',
      operator: '陶仙居店长',
      reason: '已采纳一键合规改写版并核对AI辅助生成标识',
      adopted_copy: j.body.rewritten_copy,
    },
  });
  assert.equal(ov.status, 200);
  assert.equal(ov.body.ok, true);
  assert.equal(ov.body.judgement.overridden, true);
  assert.equal(ov.body.judgement.decision, 'COPY_APPROVED');
  assert.equal(ov.body.judgement.override.operator, '陶仙居店长');
  assert.ok(new SqlState(process.env.JUDGE_AUDIT_FILE).read().judgements.length>0, '裁决审计文件必须落盘');

  // 模拟重启：全新 JudgeAuditStore 实例 + 独立启动的新 HTTP 服务
  const freshStore = new JudgeAuditStore(process.env.JUDGE_AUDIT_FILE);
  const reloaded = freshStore.get(id);
  assert.ok(reloaded, '重启后记录不可丢失');
  assert.equal(reloaded.overridden, true);
  assert.equal(reloaded.decision, 'COPY_APPROVED');
  assert.equal(reloaded.override.reason, '已采纳一键合规改写版并核对AI辅助生成标识');

  const s2 = await start(0);
  try {
    const r2 = await fetch(`http://127.0.0.1:${s2.address().port}/api/ai/judgements`);
    assert.equal(r2.status, 200);
    const data2 = await r2.json();
    assert.ok(data2.items.some((x) => x.id === id && x.overridden === true));
  } finally {
    s2.close();
  }
});

test('说明路由不 404 且完整兼容反代子路径 /saig26/run/20/~room/、自动演示静态资源与同源反代', async () => {
  const prefixes = ['', '/saig26/run/20/~room'];
  const routes = [
    ['/guide', 'text/html'],
    ['/docs', 'text/html'],
    ['/一页说明', 'text/html'],
    ['/一页说明.pdf', 'application/pdf'],
    ['/deliverables/一页说明.pdf', 'application/pdf'],
    ['/一页说明.md', 'text/markdown'],
    ['/api/guide', 'application/json'],
    ['/demo-autoplay.js?v=1', 'text/javascript'],
    ['/demo-autoplay.css?v=1', 'text/css'],
  ];
  for (const prefix of prefixes) {
    for (const [route, expectedCt] of routes) {
      const r = await req(prefix + route);
      assert.equal(r.status, 200, `${prefix + route} 应返回 200`);
      assert.ok(r.ct.includes(expectedCt), `${prefix + route} Content-Type 应含 ${expectedCt}，实际 ${r.ct}`);
      if (expectedCt === 'application/pdf') {
        assert.equal(r.body.subarray(0, 5).toString(), '%PDF-', `${prefix + route} 应为合法 PDF`);
      }
    }
  }

  // 反代子路径下 POST /api/ai/judge + SAIG_AI_SOCKET 同源放行
  const prevSock = process.env.SAIG_AI_SOCKET;
  process.env.SAIG_AI_SOCKET = '/tmp/mock-proxy.sock';
  try {
    const proxied = await req('/saig26/run/20/~room/api/ai/judge', {
      method: 'POST',
      headers: {
        Origin: 'https://example.invalid',
        Referer: 'https://example.invalid/saig26/run/20/~room/',
        'Sec-Fetch-Site': 'same-origin',
      },
      body: { text: '陶仙居招牌鱼籽炸酱面，现点现煮，AI辅助生成。' },
    });
    assert.equal(proxied.status, 200);
    assert.equal(proxied.body.ok, true);

    const crossSite = await req('/api/ai/judge', {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Sec-Fetch-Site': 'cross-site',
      },
      body: { text: '陶仙居鱼籽炸酱面' },
    });
    assert.equal(crossSite.status, 403);
  } finally {
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
  }
});

test('印刷中文字形零缺失：内置开源子集字库转曲全覆盖 + 回退模式全平台安全字体栈与符号不缺字', () => {
  const prevDir = process.env.SAIG_FONT_DIR;
  const prevNoOutline = process.env.SAIG_NO_FONT_OUTLINE;
  try {
    // 1) 强制仅使用项目自带 fonts/ 目录（模拟无系统字体的 Linux 服务器）
    process.env.SAIG_FONT_DIR = join(ROOT, 'fonts');
    delete process.env.SAIG_NO_FONT_OUTLINE;
    resetFonts();
    const info = fontInfo();
    assert.equal(info.mode, 'outline', '自带字库必须启用矢量转曲模式');
    const allTexts = [];
    for (const a of ASSETS) {
      const svg = svgFor(a.id, DEFAULT_COPY);
      assert.ok(!svg.includes('\uFFFD'), `${a.id} SVG 不得含乱码替换符`);
      assert.ok(svg.includes('<use href="#'), `${a.id} 应输出矢量转曲字形`);
      allTexts.push(...svgTexts(svg));
      if (a.kind !== 'xhs') {
        const pdf = pdfFor(a.id, DEFAULT_COPY);
        assert.ok(pdf.includes('/Subtype /Form'), `${a.id} 印刷 PDF 应包含矢量转曲 Form XObject`);
      }
    }
    const cov = checkGlyphCoverage(allTexts);
    assert.equal(cov.ok, true, `存在缺失字形：${cov.missingChars.join('')}`);
    assert.equal(cov.missingChars.length, 0);

    // 2) 强制回退模式（SAIG_NO_FONT_OUTLINE=1）：SVG 具备全平台安全中文字体回退链，PDF 绘制矢量圆点不丢「·」
    delete process.env.SAIG_FONT_DIR;
    process.env.SAIG_NO_FONT_OUTLINE = '1';
    resetFonts();
    const fbSvg = svgFor('poster-1', DEFAULT_COPY);
    assert.ok(fbSvg.includes('PingFang SC') && fbSvg.includes('Noto Sans CJK SC') && fbSvg.includes('Source Han Sans SC') && fbSvg.includes('Microsoft YaHei'));
    const fbPdf = pdfFor('poster-1', DEFAULT_COPY);
    assert.ok(fbPdf.includes('/STSong-Light'));
    assert.ok(!fbPdf.toString('latin1').includes('<00b7> Tj'), '回退 PDF 不应把 U+00B7 交给易缺字的 STSong-Light 渲染，而应矢量绘制');
  } finally {
    if (prevDir === undefined) delete process.env.SAIG_FONT_DIR;
    else process.env.SAIG_FONT_DIR = prevDir;
    if (prevNoOutline === undefined) delete process.env.SAIG_NO_FONT_OUTLINE;
    else process.env.SAIG_NO_FONT_OUTLINE = prevNoOutline;
    resetFonts();
  }
});
