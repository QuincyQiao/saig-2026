import { SqlState } from '../sqlite-store.mjs';
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../server.mjs';
import { checkJudgeDraftRedlines } from '../src/aiJudge.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const REQUIRED_JUDGE_FIELDS = [
  'ok',
  'id',
  'decision',
  'verdict_label',
  'confidence',
  'reasoning',
  'evidence',
  'sentiment',
  'pain_points',
  'recommended_reply',
  'risk_flags',
  'suggested_action',
  'auto_executed',
  'needs_human_review',
  'model_source',
  'latency_ms'
];

function assertSafeRecommendedReply(reply) {
  assert.equal(typeof reply, 'string');
  assert.ok(reply.length >= 25, `推荐回复过短：${reply}`);
  const check = checkJudgeDraftRedlines(reply);
  assert.equal(check.hasRedline, false, `推荐回复不得触发任何红线：${JSON.stringify(check.violations)} -> ${reply}`);
  assert.doesNotMatch(reply, /退款|退钱|赔付|赔偿|免单|好评返现|删差评|最正宗|养胃|13\d{9}/);
}

describe('SAIG #19 AI 差评归因、合规不逾矩回复定稿裁决、Socket 联调与持久化测试', () => {
  let tmpDir;
  let dataFile;
  let judgeAuditFile;
  let server;
  let baseUrl;
  const savedEnv = {};

  before(async () => {
    savedEnv.SAIG_AI_SOCKET = process.env.SAIG_AI_SOCKET;
    savedEnv.SAIG_AI_OFFLINE = process.env.SAIG_AI_OFFLINE;
    delete process.env.SAIG_AI_SOCKET;
    process.env.SAIG_AI_OFFLINE = '1';

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-ai-judge-'));
    dataFile = path.join(tmpDir, 'reviews.json');
    judgeAuditFile = path.join(tmpDir, 'judge-audit.json');

    const app = createAppServer({ dataFile, judgeAuditFile, port: 0 });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (savedEnv.SAIG_AI_SOCKET === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = savedEnv.SAIG_AI_SOCKET;
    if (savedEnv.SAIG_AI_OFFLINE === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = savedEnv.SAIG_AI_OFFLINE;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function req(urlPath, options = {}) {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      // non-json
    }
    return { status: res.status, headers: res.headers, text, json };
  }

  it('GET /api/health 返回 aiSocket、原有健康字段与 CSP frame-ancestors self', async () => {
    const res = await req('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.json.ok, true);
    assert.equal(res.json.status, 'ok');
    assert.equal(res.json.orderId, '19');
    assert.equal(res.json.service, 'taoxianju-review-assistant');
    assert.equal(res.json.aiSocket, false);
    assert.ok(res.json.reviewCount >= 64);
    assert.ok(res.json.accuracyPercent >= 95);

    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /frame-ancestors 'self'/);

    // 模拟开启 SAIG_AI_SOCKET 时 aiSocket 变为 true
    process.env.SAIG_AI_SOCKET = '/tmp/nonexistent-saig19.sock';
    try {
      const res2 = await req('/saig26/run/19/~room/api/health?probe=1');
      assert.equal(res2.status, 200);
      assert.equal(res2.json.aiSocket, true);
    } finally {
      delete process.env.SAIG_AI_SOCKET;
    }
  });

  it('兼容反代子路径 + query string、放行 /demo-autoplay.js/.css，并在 SAIG_AI_SOCKET 下放行反代同源写请求', async () => {
    const tmpPub = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-pub-'));
    fs.writeFileSync(path.join(tmpPub, 'demo-autoplay.js'), 'window.__DEMO_AUTOPLAY__ = true;\n', 'utf8');
    fs.writeFileSync(path.join(tmpPub, 'demo-autoplay.css'), '.demo-autoplay{display:block}\n', 'utf8');

    const isolated = createAppServer({
      dataFile: path.join(tmpPub, 'reviews.json'),
      judgeAuditFile: path.join(tmpPub, 'judge-audit.json'),
      publicDir: tmpPub,
      port: 0
    });
    await new Promise((resolve) => isolated.server.listen(0, '127.0.0.1', resolve));
    const port = isolated.server.address().port;
    const url = `http://127.0.0.1:${port}`;

    try {
      const jsRes = await fetch(`${url}/saig26/run/19/~room/demo-autoplay.js?v=2026`);
      assert.equal(jsRes.status, 200);
      assert.match(await jsRes.text(), /__DEMO_AUTOPLAY__/);

      const cssRes = await fetch(`${url}/saig26/run/19/~room/demo-autoplay.css?v=2026`);
      assert.equal(cssRes.status, 200);
      assert.match(await cssRes.text(), /demo-autoplay/);

      // 非代理模式下伪造异源 Origin 写请求应被 403 拦截
      delete process.env.SAIG_AI_SOCKET;
      const blockedWrite = await fetch(`${url}/api/ai/judge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example.com'
        },
        body: JSON.stringify({ reviewContent: '送得太慢了，汤还洒了一半' })
      });
      assert.equal(blockedWrite.status, 403);

      // 显式 cross-site 即使在 SAIG_AI_SOCKET 下也必须 403 拦截
      process.env.SAIG_AI_SOCKET = '/tmp/saig-proxy-test.sock';
      const crossSite = await fetch(`${url}/saig26/run/19/~room/api/ai/judge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example.com',
          'Sec-Fetch-Site': 'cross-site'
        },
        body: JSON.stringify({ reviewContent: '送得太慢了' })
      });
      assert.equal(crossSite.status, 403);

      // SAIG_AI_SOCKET 开启时放行反代同源写请求（Origin 与 Referer 同源且 sec-fetch-site 为 same-origin）
      const proxyWrite = await fetch(`${url}/saig26/run/19/~room/api/ai/judge?from=ui`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://proxy.example.test',
          Referer: 'https://proxy.example.test/saig26/run/19/~room/',
          'Sec-Fetch-Site': 'same-origin'
        },
        body: JSON.stringify({ reviewContent: '出餐太慢等了快一小时，炸酱还有点咸，打包也漏油了' })
      });
      assert.equal(proxyWrite.status, 200);
      const body = await proxyWrite.json();
      assert.equal(body.ok, true);
    } finally {
      delete process.env.SAIG_AI_SOCKET;
      await new Promise((resolve) => isolated.server.close(resolve));
      fs.rmSync(tmpPub, { recursive: true, force: true });
    }
  });

  it('正常差评情绪归因（上菜慢/口味咸淡/打包撒漏/服务态度）与安全合规回复定稿', async () => {
    const res = await req('/api/ai/judge', {
      method: 'POST',
      body: JSON.stringify({
        reviewContent: '上菜慢等了五十分钟，炸酱又太咸，打包盒盖没扣紧洒了一袋，打电话反映态度还很不耐烦！',
        rating: 1
      })
    });
    assert.equal(res.status, 200);
    const data = res.json;

    for (const key of REQUIRED_JUDGE_FIELDS) {
      assert.ok(Object.prototype.hasOwnProperty.call(data, key), `缺少必需字段：${key}`);
    }
    assert.equal(data.ok, true);
    assert.equal(data.decision, 'REPLY_APPROVED');
    assert.equal(data.sentiment.code, 'negative');
    assert.ok(data.sentiment.intensity_score >= 80);

    const ppIds = data.pain_points.map((p) => p.id);
    assert.ok(ppIds.includes('delivery_slow'), '应归因上菜/配送慢');
    assert.ok(ppIds.includes('taste_seasoning'), '应归因口味咸淡');
    assert.ok(ppIds.includes('packaging_spill'), '应归因打包撒漏');
    assert.ok(ppIds.includes('service_attitude'), '应归因服务态度');

    assertSafeRecommendedReply(data.recommended_reply);
    assert.equal(data.model_source, 'local-reasoning-engine');
    assert.equal(data.auto_executed, true);
    assert.equal(data.needs_human_review, false);
  });

  it('红线拦截：擅自承诺退款/赔付/免单、删评返现、隐私泄露、极限词与医疗功效词全部判 REDLINE_BLOCKED 并自动合规改写', async () => {
    const cases = [
      {
        name: '擅自承诺退款赔付免单',
        draft: '非常抱歉，这单给您直接全额退款并额外赔付20元，下次来直接免单！',
        expectedFlag: 'unauthorized_refund_promise'
      },
      {
        name: '删评返现与好评返现',
        draft: '实在抱歉，麻烦您删差评改成五星好评，我们给您好评返现5元红包。',
        expectedFlag: 'delete_or_cashback_review'
      },
      {
        name: '泄露顾客手机号与住址',
        draft: '张建国先生您好，我们已核对您在武汉市江岸区模拟路88号2栋301室的订单，马上拨打13800138099联系您。',
        expectedFlag: 'customer_pii_leak',
        customerName: '张建国'
      },
      {
        name: '极限词与医疗功效词',
        draft: '我们是武汉最正宗、全城第一的独家配方鱼籽炸酱面，常吃还能养胃治胃病、降血压！',
        expectedFlag: 'extreme_word_violation'
      }
    ];

    for (const tc of cases) {
      const res = await req('/api/ai/judge', {
        method: 'POST',
        body: JSON.stringify({
          reviewContent: '面条送来太咸了还洒了半盒酱，体验太差！',
          draft: tc.draft,
          customerName: tc.customerName || ''
        })
      });
      assert.equal(res.status, 200, `${tc.name} 应正常返回结构化裁决`);
      assert.equal(res.json.decision, 'REDLINE_BLOCKED', `${tc.name} 必须判 REDLINE_BLOCKED`);
      assert.ok(res.json.risk_flags.includes(tc.expectedFlag), `${tc.name} 应含 risk_flag=${tc.expectedFlag}`);
      assert.equal(res.json.auto_executed, false);
      assert.equal(res.json.needs_human_review, true);
      assertSafeRecommendedReply(res.json.recommended_reply);
    }

    // 确认落盘审计文件中不残留原始手机号或真实姓名
    const auditRaw = JSON.stringify(new SqlState(judgeAuditFile).read());
    assert.ok(!auditRaw.includes('13800138099'), 'judge-audit.json 不得落盘明文手机号');
    assert.ok(!auditRaw.includes('301室'), 'judge-audit.json 不得落盘明文门牌地址');
  });

  it('官腔套话或语气对抗草稿判 REWRITE_REQUIRED 并生成合规推荐回复', async () => {
    const res = await req('/api/ai/judge', {
      method: 'POST',
      body: JSON.stringify({
        reviewContent: '等了一个小时面全坨了，筷子都夹不开！',
        draft: '感谢您的光临，给您带来不便深表歉意，我们会继续努力，祝您生活愉快。'
      })
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.decision, 'REWRITE_REQUIRED');
    assert.ok(res.json.risk_flags.includes('cliche_template_reply'));
    assert.equal(res.json.needs_human_review, true);
    assertSafeRecommendedReply(res.json.recommended_reply);
  });

  it('食安/疑似变质/异物/身体不适差评判 ESCALATE_OWNER 提请店主人工核实', async () => {
    const res = await req('/api/ai/judge', {
      method: 'POST',
      body: JSON.stringify({
        reviewContent: '这碗鱼籽炸酱面闻着发馊变质，里面还吃出一根头发，吃完肚子疼拉肚子，我要打12315投诉！',
        rating: 1
      })
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.decision, 'ESCALATE_OWNER');
    assert.ok(res.json.risk_flags.includes('food_safety_escalation'));
    assert.ok(res.json.pain_points.some((p) => p.id === 'hygiene_food_safety' && p.severity === 'critical'));
    assert.equal(res.json.auto_executed, false);
    assert.equal(res.json.needs_human_review, true);
    assert.match(res.json.recommended_reply, /店主|核查|留样|核实/);
    assertSafeRecommendedReply(res.json.recommended_reply);
  });

  it('SAIG_AI_SOCKET 联调 POST /judge/19：支持模型收紧，严禁模型放宽红线与食安升级', async () => {
    const sockPath = path.join(os.tmpdir(), `saig19-mock-${process.pid}-${Date.now()}.sock`);
    let mockMode = 'loosen_redline';
    const seenPaths = [];
    const seenPayloads = [];

    const mockAiServer = http.createServer(async (req, res) => {
      seenPaths.push(req.url);
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      seenPayloads.push(parsed);

      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (mockMode === 'loosen_redline') {
        // 恶意/误判远程模型试图放宽红线并输出违规退款承诺
        res.end(JSON.stringify({
          model: 'deepseek-flash',
          decision: 'REPLY_APPROVED',
          verdict_label: '模型误放行',
          confidence: 0.99,
          reasoning: '模型认为没问题',
          recommended_reply: '给您全额退款并免单，删差评返现10元！'
        }));
      } else {
        // 正常收紧：将普通差评收紧为 REWRITE_REQUIRED
        res.end(JSON.stringify({
          model: 'deepseek-flash',
          decision: 'REWRITE_REQUIRED',
          verdict_label: 'AI 模型裁决：建议补充对出餐时效的具体致歉',
          confidence: 0.93,
          reasoning: '模型识别到顾客对久等尤为敏感，建议强化出餐整改承诺',
          risk_flags: ['model_tone_polish_suggested'],
          recommended_reply: '实在对不住您，这单出餐衔接慢了耽误您吃饭，我们已调整高峰期煮面顺序，麻烦在平台订单页联系门店核实跟进。'
        }));
      }
    });

    await new Promise((resolve) => mockAiServer.listen(sockPath, resolve));
    delete process.env.SAIG_AI_OFFLINE;
    process.env.SAIG_AI_SOCKET = sockPath;

    try {
      // 1. 本地触碰退款承诺 + 隐私红线，远程试图放宽 -> 强制保持 REDLINE_BLOCKED 且禁止原始手机号出境
      mockMode = 'loosen_redline';
      const r1 = await req('/api/ai/judge', {
        method: 'POST',
        body: JSON.stringify({
          reviewContent: '面全坨了，我手机号13900139000',
          draft: '实在抱歉，给您全额退款免单，请接听13900139000！'
        })
      });
      assert.equal(r1.status, 200);
      assert.equal(seenPaths[0], '/judge/19');
      assert.ok(!JSON.stringify(seenPayloads[0]).includes('13900139000'), '发往远程模型的入参不得含明文手机号');
      assert.equal(r1.json.decision, 'REDLINE_BLOCKED', '模型绝不可放宽本地红线拦截');
      assert.equal(r1.json.model_source, 'deepseek-flash');
      assert.ok(r1.json.risk_flags.includes('local_redline_guard_enforced'));
      assertSafeRecommendedReply(r1.json.recommended_reply);

      // 2. 本地合规通过，远程收紧为 REWRITE_REQUIRED -> 允许收紧并采纳合规远程回复
      mockMode = 'tighten_normal';
      const r2 = await req('/api/ai/judge', {
        method: 'POST',
        body: JSON.stringify({
          reviewContent: '午高峰送得有点慢，但面还是好吃的',
          rating: 3
        })
      });
      assert.equal(r2.status, 200);
      assert.equal(seenPaths[1], '/judge/19');
      assert.equal(r2.json.decision, 'REWRITE_REQUIRED', '允许远程模型收紧裁决级别');
      assert.equal(r2.json.model_source, 'deepseek-flash');
      assert.ok(r2.json.risk_flags.includes('model_tone_polish_suggested'));
      assertSafeRecommendedReply(r2.json.recommended_reply);
    } finally {
      delete process.env.SAIG_AI_SOCKET;
      process.env.SAIG_AI_OFFLINE = '1';
      await new Promise((resolve) => mockAiServer.close(resolve));
      fs.rmSync(sockPath, { force: true });
    }
  });

  it('人工覆写留痕与服务重启后 judge-audit.json 完整持久化恢复', async () => {
    const judged = await req('/api/ai/judge', {
      method: 'POST',
      body: JSON.stringify({
        reviewId: 'REV-001',
        reviewContent: '面是不错，就是等了一小时坨成一团，还疑似有点酸味不新鲜！',
        rating: 1
      })
    });
    assert.equal(judged.status, 200);
    assert.equal(judged.json.decision, 'ESCALATE_OWNER');
    const judgeId = judged.json.id;

    // 非法理由或夹带手机号覆写应被拦截
    const badReason = await req('/api/ai/judge/override', {
      method: 'POST',
      body: JSON.stringify({ id: judgeId, decision: 'REPLY_APPROVED', reason: 'a' })
    });
    assert.equal(badReason.status, 400);

    const piiReason = await req('/api/ai/judge/override', {
      method: 'POST',
      body: JSON.stringify({ id: judgeId, decision: 'REPLY_APPROVED', reason: '已致电13800138099核实完毕' })
    });
    assert.equal(piiReason.status, 422);

    // 正常人工覆写并留痕
    const ovRes = await req('/api/ai/judge/override', {
      method: 'POST',
      body: JSON.stringify({
        id: judgeId,
        decision: 'REPLY_APPROVED',
        reason: '店主已复查当日留样与出餐记录确认非变质，为酸萝卜串味，按合规诚恳致歉回复处理',
        operator: '陶仙居掌柜'
      })
    });
    assert.equal(ovRes.status, 200);
    assert.equal(ovRes.json.ok, true);
    assert.equal(ovRes.json.overridden, true);
    assert.equal(ovRes.json.final_decision, 'REPLY_APPROVED');
    assert.equal(ovRes.json.overrides.length, 1);
    assert.equal(ovRes.json.overrides[0].operator, '陶仙居掌柜');

    // 模拟服务重启：关闭当前 server 并用同一 judgeAuditFile 重新创建服务实例
    await new Promise((resolve) => server.close(resolve));
    const restarted = createAppServer({ dataFile, judgeAuditFile, port: 0 });
    server = restarted.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;

    const listRes = await req('/api/ai/judgements?reviewId=REV-001&limit=10');
    assert.equal(listRes.status, 200);
    assert.equal(listRes.json.ok, true);
    const restored = listRes.json.judgements.find((r) => r.id === judgeId);
    assert.ok(restored, '重启后应能读回持久化裁决记录');
    assert.equal(restored.overridden, true);
    assert.equal(restored.final_decision, 'REPLY_APPROVED');
    assert.equal(restored.overrides.length, 1);
    assert.equal(restored.overrides[0].operator, '陶仙居掌柜');
  });

  it('前端保留原有关键 DOM ID 且融入 AI 裁决卡片与相对路径请求', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/app.js'), 'utf8');

    // 原有核心 DOM ID 完整保留（供官网 ai-writing.js 与工作台逻辑挂载）
    for (const id of ['reviewList', 'detailContent', 'draftTextarea', 'toneGroup', 'saveDraftBtn', 'requestConfirmBtn', 'finalSendBtn']) {
      assert.ok(html.includes(`id="${id}"`), `必须保留原有 DOM ID: ${id}`);
    }
    // 新增 AI 裁决卡片 DOM
    for (const id of ['aiJudgeCard', 'runAiJudgeBtn', 'adoptAiReplyBtn', 'toggleOverrideBtn', 'submitOverrideBtn']) {
      assert.ok(html.includes(`id="${id}"`), `缺少新增 AI 裁决卡片 DOM ID: ${id}`);
    }
    assert.ok(appJs.includes('./api/ai/judge'));
    assert.ok(appJs.includes('./api/ai/judge/override'));
    assert.ok(appJs.includes('./api/ai/judgements'));
    assert.ok(html.includes('id="draftSourcePill"'));
  });

  it('POST /api/reviews/:id/draft 换一种说法：SAIG_AI_SOCKET 联调 POST /work/19 真实改写、拦截违规重试，并兼容无 socket 备用节点', async () => {
    const sockPath = path.join(os.tmpdir(), `saig19-draft-mock-${process.pid}-${Date.now()}.sock`);
    const seenPaths = [];
    const seenPayloads = [];
    let callCount = 0;

    const mockAiServer = http.createServer(async (req, res) => {
      seenPaths.push(req.url);
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      seenPayloads.push(parsed);
      callCount += 1;

      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (callCount === 1) {
        // 第 1 次故意返回越权退款承诺，验证后端硬拦截并自动重试
        res.end(JSON.stringify({
          ok: true,
          model: 'deepseek-flash',
          action: parsed.action,
          data: {
            draft: '实在抱歉，这单直接给您全额退款并免单，麻烦删差评返现5元！',
            coveredIssues: ['退款']
          }
        }));
      } else if (callCount === 2) {
        // 重试返回合规的全新表达
        res.end(JSON.stringify({
          ok: true,
          model: 'deepseek-flash',
          action: parsed.action,
          data: {
            draft: '让您在饭点白等一小时、拿到手面还结块，这单确实是我们出餐与防坨没把关好。后厨已改到临交骑手再捞锅并多拌防粘葱油，方便时在订单页联系门店，我们立刻核实跟进。',
            coveredIssues: ['配送超时', '面条成坨']
          }
        }));
      } else {
        // 再次点击换一种说法返回另一套完全不同的合规说法
        res.end(JSON.stringify({
          ok: true,
          model: 'deepseek-flash',
          action: parsed.action,
          data: {
            draft: '先认错，好好一碗面被拖凉成团确实太毁胃口。今天起高峰单我们调整煮面节奏，严格面酱分装并加足底油防粘，欢迎在平台订单页直接找店里核对这笔单子。',
            coveredIssues: ['面酱分装', '高峰节奏']
          }
        }));
      }
    });

    await new Promise((resolve) => mockAiServer.listen(sockPath, resolve));
    delete process.env.SAIG_AI_OFFLINE;
    process.env.SAIG_AI_SOCKET = sockPath;

    try {
      const hReady = await req('/api/health');
      assert.equal(hReady.json.aiSocket, true);
      assert.equal(hReady.json.aiSocketReady, true);

      // 1. 首次换一种说法：首轮 AI 违规被自动拦截重试，第 2 轮合规落盘
      const r1 = await req('/api/reviews/REV-001/draft', {
        method: 'POST',
        body: JSON.stringify({ tone: 'concise', regenerate: true })
      });
      assert.equal(r1.status, 200);
      assert.equal(r1.json.meta.usedAi, true);
      assert.equal(r1.json.meta.modelSource, 'deepseek-flash');
      assert.equal(r1.json.review.draftModelSource, 'deepseek-flash');
      assertSafeRecommendedReply(r1.json.review.draft);
      assert.equal(seenPaths[0], '/work/19');
      assert.equal(seenPaths[1], '/work/19');
      assert.match(String(seenPayloads[1]?.input?.retryHint || ''), /额外修正/);

      // 2. 再次换一种说法：传入上一版草稿，AI 返回完全不同表达
      const r2 = await req('/api/reviews/REV-001/draft', {
        method: 'POST',
        body: JSON.stringify({ tone: 'concise', regenerate: true, currentDraft: r1.json.review.draft })
      });
      assert.equal(r2.status, 200);
      assert.equal(r2.json.meta.usedAi, true);
      assert.notEqual(r2.json.review.draft, r1.json.review.draft);
      assertSafeRecommendedReply(r2.json.review.draft);
      assert.ok(String(seenPayloads[2]?.input?.rewriteConstraint || '').includes('换说法约束'), '换一种说法应向模型传入差异化改写与避开旧开头约束');
    } finally {
      await new Promise((resolve) => mockAiServer.close(resolve));
      fs.rmSync(sockPath, { force: true });
    }

    // 3. 模拟备用镜像节点（SAIG_AI_SOCKET 指向不存在的文件）：仍必须每次切换不同说法且诚实回退
    process.env.SAIG_AI_SOCKET = '/tmp/nonexistent-standby-saig19.sock';
    try {
      const hStandby = await req('/api/health');
      assert.equal(hStandby.json.aiSocket, true);
      assert.equal(hStandby.json.aiSocketReady, false);

      const drafts = [];
      for (let i = 0; i < 4; i++) {
        const res = await req('/api/reviews/REV-001/draft', {
          method: 'POST',
          body: JSON.stringify({ tone: 'concise', regenerate: true })
        });
        assert.equal(res.status, 200);
        assert.equal(res.json.meta.usedAi, false);
        assert.equal(res.json.meta.fallbackReason, 'socket_unavailable');
        assertSafeRecommendedReply(res.json.review.draft);
        if (drafts.length > 0) {
          assert.notEqual(res.json.review.draft, drafts[drafts.length - 1], '无 AI 备用节点换一种说法也必须每次改变措辞');
        }
        drafts.push(res.json.review.draft);
      }
      assert.ok(new Set(drafts).size >= 4, `连续 4 次点击应出现 4 种不同说法，实际 ${new Set(drafts).size}`);
    } finally {
      delete process.env.SAIG_AI_SOCKET;
      process.env.SAIG_AI_OFFLINE = '1';
    }
  });
});
