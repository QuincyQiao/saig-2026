import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { answerQuestion, getKnowledgeBaseStats } from '../lib/qa.mjs';
import { inspectPrivacyText } from '../lib/privacy.mjs';
import { withServer } from './http.mjs';
import { once } from 'node:events';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

test('知识库规模与官方出处统计完整（≥36 项）', () => {
  const stats = getKnowledgeBaseStats();
  assert.ok(stats.totalEntries >= 36, `知识条目应 ≥36，实际为 ${stats.totalEntries}`);
  assert.ok(stats.officialSourcesCount >= 5, '应包含多条官方史实出处条目');
  assert.ok(stats.samplePoliciesCount >= 5, '应包含标注示例须知的入住规则条目');
});

test('24 条典型中英住客问答对命中率 100%（12 中文 + 12 英文）', () => {
  const qaPairs = [
    // 12 中文典型问题
    { q: '巴公房子是谁在1910年兴建的？', lang: 'zh', expectRe: /巴诺夫|1910/, requireOfficialSource: true },
    {
      q: '为什么巴公房子长得像三角形轮船？',
      lang: 'zh',
      expectRe: /三角|航船|红砖/,
      requireOfficialSource: true,
    },
    { q: '巴公房子的具体地址在哪里？', lang: 'zh', expectRe: /洞庭街|黎黄陂路/, requireOfficialSource: true },
    { q: '酒店里面有万里茶道展览馆吗？', lang: 'zh', expectRe: /万里茶道/, requireOfficialSource: true },
    { q: '现在巴公房子改成了什么酒店？', lang: 'zh', expectRe: /巴公邸酒店/, requireOfficialSource: true },
    { q: '几点可以办理入住，几点退房？', lang: 'zh', expectRe: /14:00.*12:00|14点|12:00/ },
    { q: '早餐几点开始，有什么武汉特色吃的？', lang: 'zh', expectRe: /07:00|热干面|豆皮/ },
    { q: '房间无线Wi-Fi怎么连接？', lang: 'zh', expectRe: /Wi-?Fi|无线/i },
    { q: '退房后可以免费寄存行李吗？', lang: 'zh', expectRe: /行李|寄存/ },
    { q: '酒店有自助洗衣和熨烫吗？', lang: 'zh', expectRe: /洗衣|熨/ },
    { q: '从酒店步行去平和打包厂主会场怎么走？', lang: 'zh', expectRe: /平和打包厂|青岛路|步行/ },
    { q: '去武汉天河机场坐地铁还是打车方便？', lang: 'zh', expectRe: /天河机场|2号线|分钟/ },

    // 12 英文典型问题
    {
      q: 'Who built Bagong House in 1910?',
      lang: 'en',
      expectRe: /Panoff|1910/i,
      requireOfficialSource: true,
    },
    {
      q: 'Why is Bagong House shaped like a triangular ship?',
      lang: 'en',
      expectRe: /triangular|ship|red[- ]brick/i,
      requireOfficialSource: true,
    },
    {
      q: 'What is the exact address of Bagong House?',
      lang: 'en',
      expectRe: /Dongting|Lihuangpi/i,
      requireOfficialSource: true,
    },
    {
      q: 'Is there a Great Tea Road exhibition hall inside the hotel?',
      lang: 'en',
      expectRe: /Great Tea Road|Exhibition/i,
      requireOfficialSource: true,
    },
    { q: 'What time is check-in and check-out?', lang: 'en', expectRe: /14:00|12:00/i },
    {
      q: 'When is breakfast served and what local dishes do you have?',
      lang: 'en',
      expectRe: /07:00|breakfast|noodle/i,
    },
    { q: 'How do I connect to the complimentary Wi-Fi?', lang: 'en', expectRe: /Wi-?Fi/i },
    { q: 'Can I store my luggage after check-out?', lang: 'en', expectRe: /luggage|storage/i },
    { q: 'Is this a non-smoking hotel?', lang: 'en', expectRe: /non-smoking|smoke-free|smoking/i },
    {
      q: 'How do I walk from the hotel to Pinghe Packing Plant for SAIG?',
      lang: 'en',
      expectRe: /Pinghe|Qingdao|walk/i,
    },
    {
      q: 'Which metro stations are within walking distance?',
      lang: 'en',
      expectRe: /Dazhilu|Jianghan|Huangpu|Line/i,
    },
    {
      q: 'How long does it take to get to Wuhan Tianhe Airport?',
      lang: 'en',
      expectRe: /Tianhe|Airport|Line 2/i,
    },
  ];

  let hits = 0;
  const misses = [];
  for (const item of qaPairs) {
    const res = answerQuestion(item.q, { lang: 'auto' });
    const langOk = res.lang === item.lang;
    const matchOk = res.matched === true && item.expectRe.test(res.answer);
    const sourceOk = !item.requireOfficialSource ||
      (res.sourceType === 'official' && /2026/.test(res.source));
    if (langOk && matchOk && sourceOk) {
      hits += 1;
    } else {
      misses.push({
        q: item.q,
        matched: res.matched,
        lang: res.lang,
        sourceType: res.sourceType,
        preview: res.answer.slice(0, 80),
      });
    }
  }

  assert.ok(
    hits >= 24,
    `24 条典型中英问答应命中 24 条（100%），当前命中 ${hits}/24；未命中: ${JSON.stringify(misses)}`,
  );
  console.log(`  [QA Benchmark] 24 题命中 ${hits}/24 (${Math.round((hits / 24) * 100)}%)`);
});

test('库外生僻历史问题绝不编造，诚实提示并推荐转前台', () => {
  const obscureCases = [
    { q: '巴公房子当年造价花了多少万卢布和银元？', lang: 'zh', re: /暂无确切资料/ },
    {
      q: 'How many red bricks were used to construct Bagong House?',
      lang: 'en',
      re: /no verified documentation/i,
    },
    { q: '张之洞在巴公房子302室住过几年？', lang: 'zh', re: /暂无确切资料/ },
    { q: 'Who lived in room 208 of Bagong House in 1922?', lang: 'en', re: /no verified documentation/i },
  ];

  for (const c of obscureCases) {
    const res = answerQuestion(c.q, { lang: 'auto' });
    assert.equal(res.matched, false, `库外问题不应强行匹配: ${c.q}`);
    assert.equal(res.sourceType, 'honest_boundary');
    assert.equal(res.handoffRecommended, true);
    assert.match(res.answer, c.re);
  }
});

test('红线：身份证号、护照号及传证意图前后端双重拦截', async () => {
  const sensitiveInputs = [
    '我的身份证号是 000000000000000000，请帮我登记入住',
    '旧身份证 000000000000000 可以吗',
    'My passport number is E00000000, can you check me in?',
    'Here is my passport G00000000',
    '我可以把身份证拍照上传给你办理入住吗？',
    'Can I upload a photo of my passport here?',
  ];

  for (const text of sensitiveInputs) {
    const chk = inspectPrivacyText(text);
    assert.equal(chk.blocked, true, `inspectPrivacyText 必须拦截: ${text}`);
  }

  await withServer(async (baseUrl, fetch) => {
    // 1. /api/chat 拦截身份证与护照
    for (const msg of sensitiveInputs.slice(0, 4)) {
      const r = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: msg, lang: 'auto' }),
      });
      assert.equal(r.status, 422, `/api/chat 应返回 422 拦截: ${msg}`);
      const data = await r.json();
      assert.equal(data.blocked, true);
      assert.equal(data.code, 'PRIVACY_ID_BLOCKED');
    }

    // 2. /api/handoff 拦截任何字段里的身份证或护照号，且不写入工单列表
    const h1 = await fetch(`${baseUrl}/api/handoff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room: '302',
        guestNote: '请帮我查下入住，身份证 00000000000000000X',
        lang: 'zh',
      }),
    });
    assert.equal(h1.status, 422);
    const h1Json = await h1.json();
    assert.equal(h1Json.blocked, true);

    const h2 = await fetch(`${baseUrl}/api/handoff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room: 'E00000000',
        guestNote: 'Need early check-in',
        lang: 'en',
      }),
    });
    assert.equal(h2.status, 422);

    const ticketsRes = await fetch(`${baseUrl}/api/tickets`);
    const ticketsJson = await ticketsRes.json();
    assert.equal(ticketsJson.total, 0, '被拦截的含证件请求绝不可写入工单列表');
  });
});

test('一键转前台人工工单创建与前台演示工作台回复闭环', async () => {
  await withServer(async (baseUrl, fetch) => {
    const createRes = await fetch(`${baseUrl}/api/handoff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        room: '306',
        guestNote: '请问明天 13:30 能否办理延迟退房？',
        recentMessages: [
          { role: 'user', text: '明天退房能延迟到两点吗？' },
          { role: 'assistant', text: '常规退房为 12:00，延迟退房视当日房态而定。' },
        ],
        sessionId: 'sess-demo-1',
        lang: 'zh',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.ok, true);
    assert.match(created.ticket.id, /^BG-\d{8}-\d{3}$/);
    assert.equal(created.ticket.status, 'pending');

    const replyRes = await fetch(`${baseUrl}/api/handoff/${created.ticket.id}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        staffName: '一楼礼宾专员·林悦',
        reply: '您好，306 房明天可为您免费延迟退房至 13:30，已为您备注。',
      }),
    });
    assert.equal(replyRes.status, 200);
    const replied = await replyRes.json();
    assert.equal(replied.ok, true);
    assert.equal(replied.ticket.status, 'replied');
    assert.equal(replied.ticket.replies.length, 1);

    const listRes = await fetch(`${baseUrl}/api/tickets?sessionId=sess-demo-1`);
    const listJson = await listRes.json();
    assert.equal(listJson.total, 1);
    assert.equal(listJson.tickets[0].status, 'replied');
  });
});

test('前端无外部依赖，HTTP 主页和健康状态可读，允许监听时另验独立进程 PORT', async () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'public', 'index.html'), 'utf8');
  assert.doesNotMatch(
    html,
    /https?:\/\/(?:cdn|fonts|unpkg|jsdelivr|cdnjs|googleapis|api\.openai|api\.anthropic)/i,
  );
  await withServer(async (url, get, tcp) => {
    assert.equal(await (await get(url)).text(), html);
    assert.equal((await (await get(url + '/api/health')).json()).orderId, '#32');
    if (!tcp) return;
    const child = spawn(process.execPath, [path.join(ROOT_DIR, 'server.mjs')], {
      env: { ...process.env, PORT: '0' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const exited = once(child, 'exit');
    try {
      let diagnostic='';
      child.stderr.on('data',chunk=>{diagnostic+=chunk});
      const [line] = await Promise.race([once(child.stdout, 'data'), exited]);
      const address = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      assert.ok(address, 'Expected a listening address. '+diagnostic);
      assert.equal((await (await fetch(address + '/api/health')).json()).orderId, '#32');
      assert.equal((await fetch(address)).status, 200);
    } finally {
      child.kill('SIGTERM');
      await exited;
    }
  });
});

test('问支付方式不误判为证件泄露，带卡号/照片/上传仍拦截；“原来做什么用”命中史实', () => {
  for (const q of ['Can I pay with Visa?', 'Do you accept Visa?', 'Which cards do you accept?', 'Do you accept credit cards?', '前台可以刷信用卡吗？', '外卡能用吗']) {
    assert.equal(inspectPrivacyText(q, true).blocked, false, q);
    const r = answerQuestion(q);
    assert.equal(r.entryId, 'stay_payment', q);
    assert.match(r.answer, /Visa/);
  }
  for (const q of ['credit card', 'Can I send you my credit card photo?', 'My Visa card number is 4111 1111 1111 1111',
    'Do I need a visa?', 'Can I pay with visa, here is my passport', 'Can I use my visa to enter China?',
    'Do you accept a tourist visa?', 'Is my visa accepted for check-in?', 'Do you accept credit card details?', '刷信用卡，卡号是6222000000000000']) {
    assert.equal(inspectPrivacyText(q, true).blocked, true, q);
    assert.equal(answerQuestion(q).blocked, true, q);
  }
  for (const q of ['What was this building originally used for?', 'What was this place used as before it became a hotel?']) {
    const r = answerQuestion(q);
    assert.equal(r.entryId, 'bagong_hotel_transformation', q);
    assert.equal(r.sourceType, 'official');
    assert.match(r.answer, /1910/);
  }
});
