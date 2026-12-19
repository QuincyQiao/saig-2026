import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const tmp = mkdtempSync(join(tmpdir(), 'saig20-dynamic-'));
process.env.DATA_DIR = join(tmp, 'data');
process.env.DELIVERABLES_DIR = join(tmp, 'deliverables');

const { sanitizeSvgFragment, sanitizedSvgToSceneNodes } = await import('../lib/svg-sanitizer.mjs');
const { checkOriginalSVG } = await import('../lib/compliance.mjs');
const { start } = await import('../server.mjs');

let server, base;

before(async () => {
  server = await start(0);
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  rmSync(tmp, { recursive: true, force: true });
});

async function apiReq(path, opt = {}) {
  const r = await fetch(base + path, {
    ...opt,
    headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) },
    body: opt.body ? JSON.stringify(opt.body) : undefined,
  });
  const ct = r.headers.get('content-type') || '';
  return {
    status: r.status,
    ct,
    body: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()),
  };
}

test('SVG 净化器安全测试：彻底剥离 script / foreignObject / image / use / iframe / style / on* / javascript: / url(http / href，保留合法几何元素', () => {
  const malicious = `
    <svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
      <script>alert('xss')</script>
      <style>body{background:url(https://evil.example/a.png)}</style>
      <foreignObject width="100" height="100"><div onclick="evil()">hack</div></foreignObject>
      <iframe src="https://evil.example"></iframe>
      <image href="https://evil.example/pic.png" width="100" height="100"/>
      <use xlink:href="#evil" href="javascript:alert(1)"/>
      <g transform="translate(10 20) rotate(15)" onclick="steal()" style="fill:red">
        <path d="M20 120 Q100 40 180 120 Z" fill="#F2B84B" stroke="#5E1D14" stroke-width="2.5" onload="alert(2)" href="javascript:evil()"/>
        <circle cx="100" cy="90" r="24" fill="#B5432F" opacity="0.85" onmouseover="bad()"/>
        <rect x="40" y="130" width="120" height="14" rx="4" fill="url(https://evil.example/g)" stroke="#F2B84B"/>
        <polygon points="100,15 115,45 85,45" fill="#EBA431"/>
      </g>
    </svg>
  `;

  const res = sanitizeSvgFragment(malicious);
  assert.ok(res.elementCount >= 4, `合法几何元素应被保留，实际 ${res.elementCount}`);
  assert.ok(res.strippedCount > 0, '应记录被剥离的危险标签/属性');

  // 危险标签与属性必须完全消失
  assert.ok(!/<script/i.test(res.svg), '不得残留 <script>');
  assert.ok(!/alert\(/i.test(res.svg), '不得残留脚本内容');
  assert.ok(!/<foreignobject/i.test(res.svg), '不得残留 <foreignObject>');
  assert.ok(!/<iframe/i.test(res.svg), '不得残留 <iframe>');
  assert.ok(!/<image/i.test(res.svg), '不得残留 <image>');
  assert.ok(!/<use/i.test(res.svg), '不得残留 <use>');
  assert.ok(!/<style/i.test(res.svg), '不得残留 <style>');
  assert.ok(!/\bon[a-z]+\s*=/i.test(res.svg), '不得残留 on* 事件属性');
  assert.ok(!/javascript:/i.test(res.svg), '不得残留 javascript:');
  assert.ok(!/url\s*\(/i.test(res.svg), '不得残留 url(...)');
  assert.ok(!/href\s*=/i.test(res.svg), '不得残留 href / xlink:href');
  assert.ok(!/style\s*=/i.test(res.svg), '不得残留 style 属性');

  // 合法矢量几何元素与属性必须完整保留
  assert.ok(res.svg.includes('<path d="M20 120 Q100 40 180 120 Z" fill="#F2B84B" stroke="#5E1D14" stroke-width="2.5"/>'));
  assert.ok(res.svg.includes('<circle cx="100" cy="90" r="24" fill="#B5432F" opacity="0.85"/>'));
  assert.ok(res.svg.includes('<polygon points="100 15 115 45 85 45" fill="#EBA431"/>'));
  assert.ok(res.svg.includes('transform="translate(10 20) rotate(15)"'));

  // 场景图转换（供 PDF 渲染）正常产出路径节点
  const nodes = sanitizedSvgToSceneNodes(res.svg);
  assert.ok(Array.isArray(nodes) && nodes.length > 0);
});

test('临时 HTTP mock server (SAIG_AI_WORK_URL) 联调：两个不同自由主题均走 /work/20 并产出明显不同的视觉/色彩/SVG，且必含 AI辅助生成 标识', async () => {
  const receivedCalls = [];
  const mockServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      receivedCalls.push({ url: req.url, payload });
      const prompt = String(payload?.input?.prompt || '');
      let data;
      if (prompt.includes('冬至')) {
        data = {
          poster1: {
            kicker: '陶仙居 · 冬至暖汤季',
            titleA: '冬至吃碗热汤面',
            titleB: '金籽浓酱暖寒宵',
            dish: '冬至热汤鱼籽炸酱面',
            dishEn: 'WINTER SOLSTICE HOT NOODLES · WUHAN',
            slogan: '冬至现煮热气足，买二送一享团圆',
            highlights: ['冬至限定：买二送一以门店公示为准', '滚烫热汤：现煮碱水面带热气', '金黄鱼籽：粒粒分明口感饱满', '手炒肉酱：甜面酱慢火炒香'],
          },
          poster2: {
            kicker: '冬至团圆餐 · 陶仙居',
            titleA: '冬至结伴吃热面',
            titleB: '鲜卤莲藕配热饮',
            intro: '冬至限定热汤鱼籽面与麻酱热干面搭配鲜卤藕片，现点现煮，活动规则以门店公示为准。',
            slogan: '冬至 · 趁热开动',
          },
          xhs: {
            cards: [
              { kicker: '冬至限定', title: '冬至这碗热汤面\n暖到心里去', subtitle: '买二送一 · 现点现煮', points: [] },
              { kicker: '冬至配料', title: '一碗热面四样料', subtitle: '热汤配鱼籽炸酱', points: ['碱水面：现煮现捞', '炸酱：慢火手炒', '鱼籽：金黄爆香', '葱花：清爽提香'] },
              { kicker: '吃法指南', title: '热汤拌面四步走', subtitle: '趁热拌匀更入味', points: ['先闻香：热气扑面', '轻翻拌：酱香裹面', '咬鱼籽：粒粒弹牙', '配卤味：鲜香解腻'] },
              { kicker: '冬至搭档', title: '热干面配鲜卤藕', subtitle: '冬日江城好搭配', points: ['麻酱热干面：芝麻酱现调', '鲜卤藕片：粉糯入味', '冰镇酸梅汤：解腻爽口'] },
              { kicker: '透明价目', title: '冬至双人套餐价', subtitle: '以门店公示为准', points: [] },
              { kicker: '冬至贴士', title: '到店吃面小提醒', subtitle: '冬至团圆 · 陶仙居', points: ['辣度：不辣微辣中辣可选', '打包：面汤分装防坨', '过敏：芝麻鱼籽提前告知', '声明：AI辅助生成示意，以实物为准'] },
            ],
            post: {
              title: '冬至限定｜热汤鱼籽炸酱面买二送一',
              body: '冬至来陶仙居吃一碗热腾腾的鱼籽炸酱面，活动期间买二送一（以门店公示为准）。本笔记配图为 AI辅助生成 创意示意，实物以门店出品为准。',
              tags: ['#冬至美食', '#陶仙居', '#武汉鱼籽炸酱面'],
            },
          },
          visualTheme: {
            palette: { bg: '#8C1D18', bg2: '#4A0D0B', accent: '#C84B28', gold: '#F7C948', ink: '#2B1612', paper: '#FDF2DC', band: '#320B08' },
            layoutStyle: 'classic_frame',
            promoBadge: '买二送一',
            motifName: '冬至饺子祥云纹',
            // 故意混入恶意脚本与事件属性，验证服务端强制净化！
            motifSvg: '<g><script>alert("xss")</script><path d="M40 120 Q100 50 160 120 Q100 142 40 120 Z" fill="#F7C948" stroke="#FDF2DC" stroke-width="3" onload="evil()"/><circle cx="100" cy="64" r="14" fill="#C84B28"/></g>',
          },
        };
      } else {
        data = {
          poster1: {
            kicker: '陶仙居 · 毕业季校园特辑',
            titleA: '青春散场不散味',
            titleB: '毕业夏日学生餐',
            dish: '毕业季双人学生套餐',
            dishEn: 'GRADUATION SUMMER JOURNAL · WUHAN',
            slogan: '和同窗再吃一碗江城热面',
            highlights: ['学生专享：实惠套餐明码标价', '冰爽酸梅：乌梅山楂现熬冰镇', '现煮碱面：筋道爽滑不坨面', '手账海报：校园打卡有仪式感'],
          },
          poster2: {
            kicker: '夏日毕业搭 · 陶仙居',
            titleA: '同窗相聚双人桌',
            titleB: '拌面冰饮清爽配',
            intro: '毕业季约上室友吃一桌江城特色：鱼籽炸酱面配麻酱热干面与冰镇酸梅汤，价格以门店公示为准。',
            slogan: '毕业季 · 青春同行',
          },
          xhs: {
            cards: [
              { kicker: '毕业季手账', title: '离开武汉前\n再吃一次陶仙居', subtitle: '学生套餐 · 清爽夏日风', points: [] },
              { kicker: '套餐亮点', title: '青春记忆四重味', subtitle: '面香配冰饮', points: ['碱水面：现点现煮', '炸酱：肉丁饱满', '鱼籽：金黄弹口', '酸梅汤：冰爽带桂花香'] },
              { kicker: '同窗吃法', title: '毕业聚餐四步走', subtitle: '拍完合照趁热拌', points: ['先打卡：记录校园味', '拌匀面：酱香裹满', '分卤藕：一起分享', '干一杯：冰镇酸梅汤'] },
              { kicker: '夏日推荐', title: '清爽冰饮配热面', subtitle: '武汉夏日吃面搭子', points: ['麻酱热干面：香气浓郁', '鲜卤藕片：爽脆入味', '冰镇酸梅汤：酸甜爽口'] },
              { kicker: '学生价目', title: '结伴点套餐更划算', subtitle: '明码标价以门店公示为准', points: [] },
              { kicker: '毕业留念', title: '到店聚餐小贴士', subtitle: '祝同学们前程似锦', points: ['辣度：不辣微辣中辣任选', '打包：面酱分装带回宿舍', '提醒：芝麻鱼籽过敏请告知', '声明：AI辅助生成示意，以实物为准'] },
            ],
            post: {
              title: '毕业季｜和同窗来陶仙居吃学生套餐',
              body: '毕业季清爽夏日手账风上新，和同窗结伴来陶仙居吃鱼籽炸酱面配冰镇酸梅汤。注：配图含 AI辅助生成 创意示意，价格以门店公示为准。',
              tags: ['#武汉毕业季', '#学生套餐', '#陶仙居'],
            },
          },
          visualTheme: {
            palette: { bg: '#1F6F69', bg2: '#134647', accent: '#4FB3A2', gold: '#F4D06F', ink: '#172E2D', paper: '#F1F8F5', band: '#0E3334' },
            layoutStyle: 'warm_card',
            promoBadge: '毕业特惠',
            motifName: '毕业季星芒浪花纹',
            motifSvg: '<g><polygon points="100,24 114,68 160,68 122,94 136,138 100,112 64,138 78,94 40,68 86,68" fill="#F4D06F" stroke="#134647" stroke-width="2"/><path d="M26 164 Q63 146 100 164 T174 164" fill="none" stroke="#4FB3A2" stroke-width="4"/></g>',
          },
        };
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, model: 'deepseek-flash', data }));
    });
  });

  await new Promise((resolve) => mockServer.listen(0, '127.0.0.1', resolve));
  const mockUrl = `http://127.0.0.1:${mockServer.address().port}`;
  const prevUrl = process.env.SAIG_AI_WORK_URL;
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_WORK_URL = mockUrl;
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_OFFLINE;

  try {
    // 主题 1：冬至限定热汤鱼籽炸酱面买二送一 · 暖金国潮风
    const r1 = await apiReq('/api/ai/generate-campaign', {
      method: 'POST',
      body: { prompt: '冬至限定热汤鱼籽炸酱面买二送一 · 暖金国潮风', style: 'guochao', mood: 'festive' },
    });
    assert.equal(r1.status, 200);
    assert.equal(r1.body.ok, true);
    assert.equal(r1.body.model_source, 'deepseek-flash');
    assert.equal(r1.body.fallback_used, false);
    assert.equal(r1.body.visualTheme.layoutStyle, 'classic_frame');
    assert.ok(!/<script|onload=/i.test(r1.body.visualTheme.motifSvg), '持久化 motifSvg 不得包含恶意脚本');

    const svg1 = (await apiReq('/api/assets/poster-1.svg')).body.toString('utf8');
    const pdf1 = (await apiReq('/api/assets/poster-1.pdf')).body;
    assert.ok(svg1.includes('#8C1D18'), '主题1海报应渲染冬至暖红配色');
    assert.ok(svg1.includes('data-layout-style="classic_frame"'));
    assert.ok(svg1.includes('data-ai-motif="1"'));
    assert.ok(svg1.includes('M40 120 Q100 50 160 120 Q100 142 40 120 Z'), '主题1海报应包含净化后的定制矢量路径');
    assert.ok(!/<script|onload=/i.test(svg1), '渲染出的海报 SVG 绝不含 XSS');
    assert.ok(svg1.includes('AI 辅助生成图片') && svg1.includes('data-aigc='), '必须强制保留 AI辅助生成 显式与隐式标识');
    assert.deepEqual(checkOriginalSVG(svg1), [], '原创矢量规范必须全部通过');
    assert.equal(pdf1.subarray(0, 5).toString(), '%PDF-', '动态海报印刷 PDF 应合法生成');

    // 主题 2：毕业季学生套餐 · 清爽夏日手账风
    const r2 = await apiReq('/api/ai/generate-campaign', {
      method: 'POST',
      body: { prompt: '毕业季学生套餐 · 清爽夏日手账风', style: 'journal', mood: 'fresh' },
    });
    assert.equal(r2.status, 200);
    assert.equal(r2.body.model_source, 'deepseek-flash');
    assert.equal(r2.body.visualTheme.layoutStyle, 'warm_card');

    const svg2 = (await apiReq('/api/assets/poster-1.svg')).body.toString('utf8');
    const xhs2 = (await apiReq('/api/assets/xhs-01.svg')).body.toString('utf8');
    assert.ok(svg2.includes('#1F6F69'), '主题2海报应渲染清爽夏日青绿配色');
    assert.ok(svg2.includes('data-layout-style="warm_card"'));
    assert.ok(svg2.includes('100 24 114 68 160 68'), '主题2海报应包含毕业季星芒多边形矢量');
    assert.ok(svg2.includes('AI 辅助生成图片'), '主题2必须强制保留 AI辅助生成 标识');
    assert.ok(xhs2.includes('#1F6F69') && xhs2.includes('AI 辅助生成图片'));
    assert.deepEqual(checkOriginalSVG(svg2), []);

    // 验证两张海报完全不同（非写死模板）
    assert.notEqual(svg1, svg2);
    assert.ok(!svg2.includes('#8C1D18'));
    assert.ok(!svg1.includes('#1F6F69'));

    // 验证 mock server 确实收到了两次 /work/20 调用
    assert.equal(receivedCalls.length, 2);
    assert.equal(receivedCalls[0].url, '/work/20');
    assert.equal(receivedCalls[1].url, '/work/20');

    // 验证恢复默认会清除 visualTheme
    const reset = await apiReq('/api/copy/reset', { method: 'POST' });
    assert.equal(reset.status, 200);
    assert.equal(reset.body.copy.visualTheme, undefined);
    const defaultSvg = (await apiReq('/api/assets/poster-1.svg')).body.toString('utf8');
    assert.ok(!defaultSvg.includes('data-ai-motif="1"'));
  } finally {
    mockServer.close();
    if (prevUrl === undefined) delete process.env.SAIG_AI_WORK_URL; else process.env.SAIG_AI_WORK_URL = prevUrl;
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET; else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff;
  }
});

test('离线兜底引擎：不同主题产出不同配色、版式与定制矢量，且合规门禁拦截/净化违禁词', async () => {
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  try {
    const a = await apiReq('/api/ai/generate-campaign', {
      method: 'POST',
      body: { prompt: '冬至限定热汤鱼籽面 · 暖金国潮风', style: 'guochao' },
    });
    assert.equal(a.status, 200);
    assert.equal(a.body.fallback_used, true);
    const svgA = (await apiReq('/api/assets/poster-1.svg')).body.toString('utf8');

    const b = await apiReq('/api/ai/generate-campaign', {
      method: 'POST',
      body: { prompt: '毕业季学生套餐 · 清爽夏日手账风', style: 'journal' },
    });
    assert.equal(b.status, 200);
    const svgB = (await apiReq('/api/assets/poster-1.svg')).body.toString('utf8');

    assert.notEqual(a.body.visualTheme.palette.bg, b.body.visualTheme.palette.bg);
    assert.notEqual(a.body.visualTheme.layoutStyle, b.body.visualTheme.layoutStyle);
    assert.notEqual(a.body.visualTheme.motifSvg, b.body.visualTheme.motifSvg);
    assert.notEqual(svgA, svgB);

    // 含极限词/功效词：strictCompliance 模式直接 422 拒绝，默认模式自动净化并 0 违规落盘
    const strict = await apiReq('/api/ai/generate-campaign', {
      method: 'POST',
      body: { prompt: '武汉最正宗养胃鱼籽炸酱面', strictCompliance: true },
    });
    assert.equal(strict.status, 422);
    assert.equal(strict.body.error, 'COMPLIANCE_BLOCKED');

    const autoClean = await apiReq('/api/ai/generate-campaign', {
      method: 'POST',
      body: { prompt: '武汉最正宗养胃鱼籽炸酱面' },
    });
    assert.equal(autoClean.status, 200);
    assert.ok(autoClean.body.compliance.purifiedCount > 0);
    const audit = await apiReq('/api/audit');
    assert.equal(audit.status, 200);
    assert.equal(audit.body.copy.hits.length, 0);
    assert.equal(audit.body.post.hits.length, 0);

    await apiReq('/api/copy/reset', { method: 'POST' });
  } finally {
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE; else process.env.SAIG_AI_OFFLINE = prevOff;
  }
});
