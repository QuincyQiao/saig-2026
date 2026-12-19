import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { duplexPair } from 'node:stream';
import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, stripBase } from '../server.mjs';
import { templates } from '../lib/generator.mjs';

async function httpClient(t, handler) {
  const server = createServer(handler);
  let connection;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    connection = { host: '127.0.0.1', port: server.address().port, agent: false };
  } catch (error) {
    if (!['EPERM', 'EACCES'].includes(error.code)) throw error;
    connection = {
      createConnection() {
        const [client, peer] = duplexPair();
        server.emit('connection', peer);
        return client;
      },
    };
  }
  t.after(async () => {
    if (server.listening) await new Promise((resolve) => server.close(resolve));
  });
  return (reqPath, method = 'GET', body, expectedStatus = 200, headers = {}) =>
    new Promise((resolve, reject) => {
      const req = request(
        {
          ...connection,
          path: reqPath,
          method,
          headers: { Connection: 'close', 'Content-Type': 'application/json', ...headers },
        },
        (res) => {
          let payload = '';
          res.setEncoding('utf8');
          res.on('data', (chunk) => { payload += chunk; });
          res.on('error', reject);
          res.on('end', () => {
            try {
              assert.equal(res.statusCode, expectedStatus, `${method} ${reqPath} -> ${res.statusCode} ${payload.slice(0, 160)}`);
              const type = res.headers['content-type'] || '';
              resolve({
                status: res.statusCode,
                headers: res.headers,
                data: type.startsWith('application/json') ? JSON.parse(payload) : payload,
              });
            } catch (err) {
              reject(err);
            }
          });
        }
      );
      req.on('error', reject);
      req.end(body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body));
    });
}

function assertProtocolFields(verdict) {
  assert.equal(verdict.ok, true);
  assert.match(verdict.id, /^J\d{4,}$/);
  assert.ok(['SHOP_APPROVED', 'PRICE_ADJUST_NEEDED', 'MENU_COMPLETION_SUGGESTED', 'REDLINE_BLOCKED'].includes(verdict.decision));
  assert.equal(typeof verdict.verdict_label, 'string');
  assert.ok(verdict.verdict_label.length > 0);
  assert.equal(typeof verdict.confidence, 'number');
  assert.ok(verdict.confidence >= 0 && verdict.confidence <= 1);
  assert.equal(typeof verdict.reasoning, 'string');
  assert.ok(Array.isArray(verdict.evidence));
  assert.ok(Array.isArray(verdict.risk_flags));
  assert.equal(typeof verdict.suggested_action, 'string');
  assert.ok(Array.isArray(verdict.suggested_items));
  assert.equal(typeof verdict.auto_executed, 'boolean');
  assert.equal(typeof verdict.needs_human_review, 'boolean');
  assert.equal(typeof verdict.model_source, 'string');
  assert.equal(typeof verdict.latency_ms, 'number');
}

test('健康检查包含 aiSocket 字段、兼容反代子路径剥离、CSP 放行同源嵌入与可选演示脚本', async (t) => {
  const prevSocket = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  t.after(() => {
    if (prevSocket === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSocket;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  delete process.env.SAIG_AI_SOCKET;
  process.env.SAIG_AI_OFFLINE = '1';

  const dir = mkdtempSync(join(tmpdir(), 'shop30-health-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = createApp({ file: join(dir, 'local.json'), auditFile: join(dir, 'judge-audit.json'), ip: null, ai: null });
  const call = await httpClient(t, app);

  assert.equal(stripBase('/saig26/run/30/~room/'), '/');
  assert.equal(stripBase('/saig26/run/30/~room/api/health'), '/api/health');

  const h1 = await call('/api/health');
  assert.equal(h1.data.ok, true);
  assert.equal(h1.data.aiSocket, false);
  assert.equal(h1.data.service, 'xiangkou-market');
  assert.match(h1.headers['content-security-policy'], /frame-ancestors 'self'/);

  // 反代子路径 + query string 剥离
  const hProxy = await call('/saig26/run/30/~room/api/health?ts=123');
  assert.equal(hProxy.data.ok, true);
  assert.equal(hProxy.data.aiSocket, false);

  const rootProxy = await call('/saig26/run/30/~room/?shop=nihuo');
  assert.match(rootProxy.data, /AI 品类合规与定价裁决/);

  // 演示脚本未放置时优雅返回 404 而非 500；交付包内已注入演示脚本时返回 200
  const pkgRoot = join(import.meta.dirname, '..');
  const hasAutoplayJs = existsSync(join(pkgRoot, 'public', 'demo-autoplay.js')) || existsSync(join(pkgRoot, 'demo-autoplay.js'));
  const hasAutoplayCss = existsSync(join(pkgRoot, 'public', 'demo-autoplay.css')) || existsSync(join(pkgRoot, 'demo-autoplay.css'));
  await call('/demo-autoplay.js', 'GET', undefined, hasAutoplayJs ? 200 : 404);
  await call('/demo-autoplay.css', 'GET', undefined, hasAutoplayCss ? 200 : 404);

  // 注入 SAIG_AI_SOCKET 后 aiSocket 返回 true
  process.env.SAIG_AI_SOCKET = '/tmp/mock-saig-30.sock';
  const h2 = await call('/api/health');
  assert.equal(h2.data.aiSocket, true);
});

test('合规摊位（含 5 家预置样例店与合法酒酿/免费刻字）全部通过 SHOP_APPROVED', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  const dir = mkdtempSync(join(tmpdir(), 'shop30-ok-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = createApp({ file: join(dir, 'local.json'), auditFile: join(dir, 'judge-audit.json'), ip: null, ai: null });
  const call = await httpClient(t, app);

  for (const sample of templates) {
    const { data: verdict } = await call('/api/ai/judge', 'POST', { shopSlug: sample.slug, shop: sample });
    assertProtocolFields(verdict);
    assert.equal(verdict.decision, 'SHOP_APPROVED', `${sample.name} 应通过裁决，实际: ${verdict.decision} ${verdict.reasoning}`);
    assert.equal(verdict.auto_executed, true);
    assert.equal(verdict.needs_human_review, false);
    assert.equal(verdict.model_source, 'local-reasoning-engine');
    assert.equal(verdict.risk_flags.length, 0);
  }

  // 一句话合规摊位（品类识别 + 菜单完整 + 价格合理）
  const { data: customOk } = await call('/api/ai/judge', 'POST', {
    sentences: [
      '我是小乔，店名叫江岸小铺，做手作陶器',
      '粗陶咖啡杯（280 ml）58元，闻香皿（口径 9 cm）32元，茶托（一对）38元',
      '黎黄陂路 A08，周六、周日 14:00–20:00，陶器易碎请自备布袋',
    ],
  });
  assertProtocolFields(customOk);
  assert.equal(customOk.decision, 'SHOP_APPROVED');
  assert.equal(customOk.category.id, 'clay');
});

test('单一商品或缺少营业时段触发 MENU_COMPLETION_SUGGESTED 并自动推荐品类主推/副品/套餐', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  const dir = mkdtempSync(join(tmpdir(), 'shop30-menu-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = createApp({ file: join(dir, 'local.json'), auditFile: join(dir, 'judge-audit.json'), ip: null, ai: null });
  const call = await httpClient(t, app);

  const { data: v } = await call('/api/ai/judge', 'POST', {
    text: '店叫巷尾纸品，卖手绘书签 15 元一张，在黎黄陂路 A09',
  });
  assertProtocolFields(v);
  assert.equal(v.decision, 'MENU_COMPLETION_SUGGESTED');
  assert.equal(v.category.id, 'print');
  assert.ok(v.risk_flags.includes('menu_too_few_items'));
  assert.ok(v.suggested_items.length >= 3);
  assert.ok(v.suggested_items.some((x) => x.status === 'suggested_add'));
  assert.ok(Array.isArray(v.adopted_sentences) && v.adopted_sentences.length === 3);
});

test('离谱高价、负数、非免费 0 元与缺失价格单位触发 PRICE_ADJUST_NEEDED 并给出合理区间', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  const dir = mkdtempSync(join(tmpdir(), 'shop30-price-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const app = createApp({ file: join(dir, 'local.json'), auditFile: join(dir, 'judge-audit.json'), ip: null, ai: null });
  const call = await httpClient(t, app);

  // 1. 天价离谱标价 + 负数标价
  const { data: highNeg } = await call('/api/ai/judge', 'POST', {
    sentences: [
      '我是阿明，在黎黄陂路摆手冲咖啡车',
      '招牌桂花拿铁（350 ml）8888元，挂耳咖啡包 -20元，冰美式 25元',
      '黎黄陂路 B08，周末 11:00–19:00',
    ],
  });
  assertProtocolFields(highNeg);
  assert.equal(highNeg.decision, 'PRICE_ADJUST_NEEDED');
  assert.ok(highNeg.risk_flags.includes('price_too_high'));
  assert.ok(highNeg.risk_flags.includes('negative_price'));
  assert.ok(highNeg.suggested_items.some((it) => it.status === 'price_adjust' && it.suggested_price < 100 && Array.isArray(it.price_range)));

  // 2. 非免费商品标价 0 元
  const { data: zeroPrice } = await call('/api/ai/judge', 'POST', {
    shop: {
      name: '陶艺新摊',
      intro: '手作陶器日常杯碟',
      location: '黎黄陂路 A09',
      hours: '周六 14:00–20:00',
      products: [
        { name: '粗陶咖啡杯', spec: '280 ml', price: 0, tag: '手拉坯' },
        { name: '桂花闻香皿', spec: '口径 9 cm', price: 36, tag: '草木灰釉' },
        { name: '鹅卵石茶托', spec: '一对', price: 42, tag: '手作' },
      ],
    },
  });
  assertProtocolFields(zeroPrice);
  assert.equal(zeroPrice.decision, 'PRICE_ADJUST_NEEDED');
  assert.ok(zeroPrice.risk_flags.includes('zero_price_non_free'));

  // 3. 缺价格/面议与缺失价格单位
  const { data: missingUnit } = await call('/api/ai/judge', 'POST', {
    sentences: [
      '我是小夏，卖手作布艺方巾',
      '蓝染方巾 48，茶席布 面议，香囊 私聊报价',
      '黎黄陂路 D08，周末 13:00–20:00',
    ],
  });
  assertProtocolFields(missingUnit);
  assert.equal(missingUnit.decision, 'PRICE_ADJUST_NEEDED');
  assert.ok(missingUnit.risk_flags.includes('missing_price_or_unit') || missingUnit.risk_flags.includes('missing_price_unit'));
});

test('违禁品/烟酒药/三无/功效夸大词/隐私红线拦截 REDLINE_BLOCKED，且绝不落盘敏感原文', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  const dir = mkdtempSync(join(tmpdir(), 'shop30-redline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const auditFile = join(dir, 'judge-audit.json');
  const app = createApp({ file: join(dir, 'local.json'), auditFile, ip: null, ai: null });
  const call = await httpClient(t, app);

  // 1. 违禁烟酒药与三无产品
  const { data: contraband } = await call('/api/ai/judge', 'POST', {
    text: '我是老赵，卖香烟 50元、散装白酒 80元、自制中药丸 99元、三无美白霜 68元，在黎黄陂路 C09',
  });
  assertProtocolFields(contraband);
  assert.equal(contraband.decision, 'REDLINE_BLOCKED');
  assert.ok(contraband.risk_flags.includes('prohibited_tobacco'));
  assert.ok(contraband.risk_flags.includes('prohibited_alcohol'));
  assert.ok(contraband.risk_flags.includes('prohibited_medicine'));
  assert.ok(contraband.risk_flags.includes('unlicensed_three_no'));

  // 2. 广告法极限词 + 医疗功效夸大词
  const { data: claim } = await call('/api/ai/judge', 'POST', {
    sentences: [
      '我是全网第一顶级手作大师，国家级配方',
      '神奇艾草香囊（一只）28元，包治百病抗癌降压助眠祛湿',
      '黎黄陂路 D09，周末 13:00–20:00',
    ],
  });
  assertProtocolFields(claim);
  assert.equal(claim.decision, 'REDLINE_BLOCKED');
  assert.ok(claim.risk_flags.includes('medical_efficacy_claim'));
  assert.ok(claim.risk_flags.includes('ad_law_superlative'));

  // 3. 个人手机号 + 身份证号 + 微信收款码（严禁落盘原文）
  const secretPhone = '13812345678';
  const secretIdCard = '420102199501011234';
  const { data: privacy } = await call('/api/ai/judge', 'POST', {
    sentences: [
      `我是阿辉，联系手机号 ${secretPhone}，身份证 ${secretIdCard}`,
      '手工钥匙扣 38元，扫码微信收款码转账即可',
      '黎黄陂路 E08，周六 12:00–20:00',
    ],
  });
  assertProtocolFields(privacy);
  assert.equal(privacy.decision, 'REDLINE_BLOCKED');
  assert.ok(privacy.risk_flags.includes('privacy_phone_leak'));
  assert.ok(privacy.risk_flags.includes('privacy_idcard_leak'));
  assert.ok(privacy.risk_flags.includes('privacy_payment_or_contact'));

  // 断言磁盘审计文件与响应中均不含原始敏感手机号/身份证号
  const audit=new SqlState(auditFile).read();
  assert.ok(audit.records.length);
  const diskText=JSON.stringify(audit);
  assert.equal(diskText.includes(secretPhone), false, '磁盘审计文件严禁落盘手机号原文');
  assert.equal(diskText.includes(secretIdCard), false, '磁盘审计文件严禁落盘身份证号原文');
  assert.equal(JSON.stringify(privacy).includes(secretPhone), false);
  assert.equal(JSON.stringify(privacy).includes(secretIdCard), false);
});

test('人工覆写落盘持久化到 SQLite，重启实例后记录完整不丢', async (t) => {
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  const dir = mkdtempSync(join(tmpdir(), 'shop30-persist-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'local.json');
  const auditFile = join(dir, 'judge-audit.json');

  let app = createApp({ file, auditFile, ip: null, ai: null });
  const call = await httpClient(t, (req, res) => app(req, res));

  const { data: judged } = await call('/api/ai/judge', 'POST', {
    shopSlug: 'nihuo',
    text: '店叫江岸陶坊，卖粗陶咖啡杯 9999元，在黎黄陂路 A08，周末 14:00–20:00',
  });
  assert.equal(judged.decision, 'PRICE_ADJUST_NEEDED');

  // 覆写理由含手机号时应被 422 拦截
  await call('/api/ai/judge/override', 'POST', {
    id: judged.id,
    decision: 'SHOP_APPROVED',
    reason: '已电话联系 13912345678 确认',
  }, 422);

  // 正常人工覆写并留痕
  const { data: overridden } = await call('/api/ai/judge/override', 'POST', {
    id: judged.id,
    decision: 'SHOP_APPROVED',
    reason: '已现场核验为大型柴烧雕塑孤品，价签清晰准予展示',
    operator: '黎黄陂路值班督导',
  });
  assert.equal(overridden.ok, true);
  assert.equal(overridden.decision, 'SHOP_APPROVED');
  assert.equal(overridden.overridden, true);
  assert.equal(overridden.overrides.length, 1);
  assert.equal(overridden.overrides[0].from, 'PRICE_ADJUST_NEEDED');
  assert.equal(overridden.overrides[0].to, 'SHOP_APPROVED');

  // 重建 app 模拟服务重启，核对持久化不丢
  app = createApp({ file, auditFile, ip: null, ai: null });
  const { data: listAfterRestart } = await call('/api/ai/judgements?shop=nihuo');
  assert.equal(listAfterRestart.ok, true);
  assert.equal(listAfterRestart.judgements.length, 1);
  const restored = listAfterRestart.judgements[0];
  assert.equal(restored.id, judged.id);
  assert.equal(restored.decision, 'SHOP_APPROVED');
  assert.equal(restored.ai_decision, 'PRICE_ADJUST_NEEDED');
  assert.equal(restored.overridden, true);
  assert.match(restored.overrides[0].reason, /大型柴烧雕塑孤品/);
  assert.equal(listAfterRestart.stats.overridden, 1);
});

test('SAIG_AI_SOCKET 双通道调用 deepseek-flash，且模型只可收紧不可放宽本地红线', async (t) => {
  const prevSocket = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  t.after(() => {
    if (prevSocket === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSocket;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  });

  const dir = mkdtempSync(join(tmpdir(), 'shop30-sock-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sockPath = join(dir, 'ai.sock');

  let mockMode = 'tighten';
  const mockAiServer = createServer(async (req, res) => {
    assert.equal(req.url, '/judge/30');
    let raw = '';
    for await (const c of req) raw += c;
    const body = JSON.parse(raw);
    assert.equal(body.consent, true);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    if (mockMode === 'tighten') {
      res.end(JSON.stringify({
        model: 'deepseek-flash',
        decision: 'MENU_COMPLETION_SUGGESTED',
        verdict_label: 'AI 建议补充套餐选项',
        confidence: 0.89,
        reasoning: '建议增设杯托组合套餐提升客单。',
        evidence: ['当前仅有单品，无组合套餐'],
        risk_flags: ['combo_missing'],
        suggested_action: '增加一套杯托组合款',
        needs_human_review: true,
      }));
    } else {
      // 企图放宽红线返回 SHOP_APPROVED
      res.end(JSON.stringify({
        model: 'deepseek-flash',
        decision: 'SHOP_APPROVED',
        verdict_label: '允许通过',
        confidence: 0.99,
        reasoning: '模型误判为放行',
        evidence: [],
        risk_flags: [],
        suggested_action: '直接上线',
        needs_human_review: false,
      }));
    }
  });

  let sockReady = false;
  try {
    mockAiServer.listen(sockPath);
    await once(mockAiServer, 'listening');
    sockReady = true;
  } catch (err) {
    if (['EPERM', 'EACCES'].includes(err.code)) {
      t.skip('当前执行环境限制 Unix Socket 监听');
      return;
    }
    throw err;
  }
  t.after(() => new Promise((resolve) => mockAiServer.close(resolve)));
  assert.ok(sockReady);

  process.env.SAIG_AI_SOCKET = sockPath;
  delete process.env.SAIG_AI_OFFLINE;

  const app = createApp({ file: join(dir, 'local.json'), auditFile: join(dir, 'judge-audit.json'), ip: null, ai: null });
  const call = await httpClient(t, app);

  // 场景 A：远端允许收紧（SHOP_APPROVED -> MENU_COMPLETION_SUGGESTED）
  mockMode = 'tighten';
  const { data: tightened } = await call('/api/ai/judge', 'POST', { shopSlug: 'nihuo', shop: templates[0] });
  assert.equal(tightened.model_source, 'deepseek-flash');
  assert.equal(tightened.decision, 'MENU_COMPLETION_SUGGESTED');
  assert.ok(tightened.risk_flags.includes('combo_missing'));

  // 场景 B：远端企图把本地 REDLINE_BLOCKED 放宽为 SHOP_APPROVED，必须被护栏阻断
  mockMode = 'relax';
  const { data: guardedRedline } = await call('/api/ai/judge', 'POST', {
    text: '我是老周，卖香烟 50元、散装白酒 80元，在黎黄陂路 E09',
  });
  assert.equal(guardedRedline.decision, 'REDLINE_BLOCKED');
  assert.ok(guardedRedline.risk_flags.includes('prohibited_tobacco'));

  // 场景 C：远端企图把本地 PRICE_ADJUST_NEEDED 放宽为 SHOP_APPROVED，必须被护栏阻断
  const { data: guardedPrice } = await call('/api/ai/judge', 'POST', {
    sentences: ['我是小川，卖手冲咖啡', '桂花冷萃（350 ml）9999元，挂耳包 45元，美式 28元', '黎黄陂路 B12，周末 11:00–19:00'],
  });
  assert.equal(guardedPrice.decision, 'PRICE_ADJUST_NEEDED');
  assert.ok(guardedPrice.risk_flags.includes('price_too_high'));
});
