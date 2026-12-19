import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomInt } from 'node:crypto';
import { answerQuestion } from '../lib/qa.mjs';
import { inspectPrivacyPayload, inspectPrivacyText } from '../lib/privacy.mjs';
import { withServer } from './http.mjs';

const questions = [
  ['最晚几点交房？', 'stay_checkin_checkout', /12:00/],
  ['几点能拿房卡呀', 'stay_checkin_checkout', /14:00/],
  ['想提前 check-in 行不行？', 'stay_late_checkout', /空房/],
  ['麻烦我想晚点退', 'stay_late_checkout', /13:00/],
  ['早到能不能把箱子放一下', 'stay_luggage', /免费/],
  ['无线网的密码在哪儿', 'stay_wifi', /Bagong_Guest/],
  ['怎么连 Wi‑Fi 呀？', 'stay_wifi', /房卡套/],
  ['早饭在哪儿吃？到几点？', 'stay_breakfast', /一楼.*07:00.*10:00/],
  ['附近想吃热干面，推荐去哪儿？', 'nearby_jiqing_shanhaiguan', /吉庆街/],
  ['周边有没有馆子推荐', 'nearby_jiqing_shanhaiguan', /山海关路/],
  ['带娃能多放一张床吗', 'stay_children_extrabed', /部分套房/],
  ['公司报销怎么开票呀', 'stay_currency_invoice_parcel', /专票/],
  ['老妈腿脚不方便，有坡道吗', 'stay_accessibility', /电梯/],
  ['夜里几点开始要小声？', 'stay_quiet_hours', /22:00.*08:00/],
  ['隔壁吵醒我了', 'service_complaint_emergency', /值班经理/],
  ['有人晕倒了，帮忙叫救护车', 'service_first_aid', /请勿等待/],
  ['这栋楼是什么时候盖的？有出处吗？', 'bagong_overview', /1910.*巴诺夫/],
  ['酒店的地址能给我吗', 'bagong_location', /洞庭街/],
  ['主赛场走过去多远呀', 'nearby_pinghe_packing', /青岛路/],
  ['去汉口火车站打车的话多久', 'transport_hankou_station', /20–25/],
  ['去武汉站坐地铁怎么换乘', 'transport_wuhan_station', /岳家嘴/],
  ['港澳通行证可以办理入住吗', 'service_id_policy', /原件/],
  ['麻烦转人工', 'stay_front_desk_24h', /前台/],
  ['When can I get my room key?', 'stay_checkin_checkout', /14:00/],
  ['Could I check in early?', 'stay_late_checkout', /availability/],
  ['Can we check out later?', 'stay_late_checkout', /14:00/],
  ['Could you keep my suitcase after check-out?', 'stay_luggage', /free of charge/],
  ['I can’t get online. What’s the WLAN password?', 'stay_wifi', /key card sleeve/],
  ['Where do you serve brekkie?', 'stay_breakfast', /first-floor dining/],
  ['Where can we grab a bite to eat?', 'nearby_jiqing_shanhaiguan', /Jiqing/],
  ['Is there a lift or a step-free entrance?', 'stay_accessibility', /ramp/],
  ['Can I get a roll-away for my son?', 'stay_children_extrabed', /fee/],
  ['I need a VAT receipt for work', 'stay_currency_invoice_parcel', /invoice/],
  ['What’s the noise policy at night?', 'stay_quiet_hours', /22:00/],
  ['I need a first-aid kit right now', 'service_first_aid', /Do not wait/],
  ['Any idea how old 巴公房子 is?', 'bagong_overview', /Panoff.*1910/],
  ['Who were the Russian tea merchants?', 'bagong_overview', /Panoff/],
  ['How do I get to 武昌站 by taxi?', 'transport_wuchang_station', /25–35/],
  ['Nearest tube stop please', 'transport_metro', /Dazhi/],
  ['How long to get to WUH by cab?', 'transport_airport', /35–45/],
  ['Do I need a passport to check in?', 'service_id_policy', /original/],
  ['Could I speak to a real person?', 'stay_front_desk_24h', /desk/i],
  ['My room keycard is not working', 'service_urgent_maintenance', /room number/],
  ['Can I borrow an iron?', 'stay_laundry', /iron/i],
];

test('随机顺序回归 · 44 道口语及中英混合问题逐条核验首选条目、语种、内容与出处', () => {
  const random = questions.slice();
  while (random.length) {
    const [[q, id, evidence]] = random.splice(randomInt(random.length), 1);
    const result = answerQuestion(q);
    assert.equal(result.entryId, id, q);
    assert.equal(result.lang, /^[A-Za-z]/.test(q) ? 'en' : 'zh', q);
    assert.match(result.answer, evidence, q);
    if (id === 'bagong_overview') assert.match(result.source, /2026.*65/);
    if (id.startsWith('stay_')) assert.equal(result.sourceType, 'sample_policy');
  }
  console.log('Additional Q&A: ' + questions.length + '/' + questions.length);
});

test('复合问题保留独立要点，避免纯问路带出无关条目，手动锁定语言优先', () => {
  for (
    const [q, ids] of [
      ['几点入住退房，早餐在哪，WiFi 怎么连？', ['stay_checkin_checkout', 'stay_breakfast', 'stay_wifi']],
      ['Can I get an invoice and a rollaway bed?', [
        'stay_currency_invoice_parcel',
        'stay_children_extrabed',
      ]],
      ['巴公房子历史和早餐时间', ['bagong_overview', 'stay_breakfast']],
      ['去天河机场和汉口站要多久？', ['transport_airport', 'transport_hankou_station']],
      ['Can I take the subway to Wuhan Railway Station?', ['transport_wuhan_station']],
      ['酒店早餐在哪里吃？', ['stay_breakfast']],
      ['Where can I eat breakfast?', ['stay_breakfast']],
      ['早餐几点？有免费Wi-Fi吗？', ['stay_breakfast', 'stay_wifi']],
      ['What time is breakfast and is WiFi free?', ['stay_breakfast', 'stay_wifi']],
      ['Is the venue wheelchair accessible?', ['stay_accessibility']],
    ]
  ) assert.deepEqual(answerQuestion(q).matchedIds.sort(), ids.sort(), q);
  assert.match(answerQuestion('早餐几点', { lang: 'en' }).answer, /Breakfast/);
  assert.match(answerQuestion('quiet hours', { lang: 'zh' }).answer, /静音/);
});

test('库外事实拒答且不夹带史实、价格或未经核实的服务', () => {
  for (
    const q of [
      '巴公房子1910年总造价是多少？',
      '巴公房子有几层楼',
      '巴公房子1932年发生了啥',
      '请问早餐多少钱一位？',
      '今晚还有空房吗',
      '附近有没有健身房',
      '你好，明天的天气预报？',
      'What is the WiFi speed in Mbps?',
      'Does the hotel have a swimming pool?',
      'Who designed Bagong House in 1910?',
      'What is the price of an extra bed?',
      'Is breakfast included in my room rate?',
      'Can I book an accessible room?',
    ]
  ) {
    const a = answerQuestion(q);
    assert.equal(a.matched, false, q);
    assert.equal(a.handoffRecommended, true);
    assert.doesNotMatch(a.answer, /1910|Panoff|巴诺夫|14:00/);
  }
});

function api(url, get, headers = {}) {
  return async (route, body, status = 200) => {
    const res = await get(
      url + '/api/' + route,
      body === undefined ? { headers } : {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    assert.equal(res.status, status, route);
    return res.json();
  };
}

test('证件文本、照片、嵌套键和非字符串字段拒收，不回显、不入工单、不发模型', async () => {
  let calls = 0;
  const inputs = [
    '０'.repeat(17) + 'Ｘ',
    '000000 0000-00-00 000X',
    '0'.repeat(15),
    'E A 00 00 000',
    'G00000000',
    'H00000000',
    'M00000000',
    'C00000000',
    'L00000000',
    'T00000000',
    '回乡证 H 0000-0000-00',
    '台胞证00000000',
    '港澳通行证 C0000 0000',
    '台湾通行证 T00000000',
    '护\u200b照：AB00X00YZ',
    'A000000(0)',
    '能拍一下我的身份证给你吗',
    '我可以上传港澳通行证吗',
    '证件照',
    'Can I attach a scan of my ID?',
    'Here is a photo of my travel permit',
    'Can I send you my passport?',
    'data:image/jpeg;base64,AAAA',
    'passport.png',
    '000000000',
    'P<CHNEXAMPLE<<<<',
  ];
  for (const value of inputs) {
    assert.equal(inspectPrivacyText(value).blocked, true, value);
    assert.equal(answerQuestion(value).blocked, true);
  }
  for (
    const q of [
      'What documents do I need at check-in?',
      '没带护照怎么入住',
      'Can I take photos here?',
      '入住需要带什么证件？',
      'Wi-Fi 怎么连？',
      'Breakfast 07:00–10:00?',
      'SAIG2026在哪',
      '退房能延到13:30吗？',
    ]
  ) {
    assert.equal(inspectPrivacyText(q).blocked, false, q);
  }
  await withServer(async (url, get) => {
    const send = api(url, get);
    for (
      const input of [
        ...inputs.map((message) => ({ message })),
        { message: '早餐', nested: [{ passportNo: 'masked' }] },
        { room: 100000000 },
        { guestNote: '早餐', id_photo: null },
        { recentMessages: [{ text: '证件照' }] },
        { document: { front: 'masked' } },
        { ['H' + '0'.repeat(8)]: 'masked' },
      ]
    ) {
      assert.equal(inspectPrivacyPayload(input).blocked, true);
      for (const route of ['chat', 'handoff']) {
        const blocked = await send(route, input, 422);
        assert.match(blocked.alert.zh, /前台/);
        assert.match(blocked.alert.en, /front desk/);
        assert.doesNotMatch(JSON.stringify(blocked), /masked|00000|data:image|id_photo|passportNo/);
      }
    }
    const file = await get(url + '/api/handoff', {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body: 'ignored',
    });
    assert.equal(file.status, 422);
    assert.equal((await send('tickets')).total, 0);
    assert.equal(calls, 0);
  }, {
    env: aiEnv(),
    request: async () => {
      calls++;
    },
  });
});

function aiEnv() {
  return {
    SAIG_AI_BASE_URL: 'https://example.invalid/v1',
    SAIG_AI_API_KEY: randomBytes(16).toString('hex'),
    SAIG_AI_MODEL: 'test',
  };
}

test('前台登录与工单状态流转，刷新可查、隔离其他会话、拒绝越权及含证件的回复', async () => {
  const token = randomBytes(24).toString('hex');
  await withServer(async (url, get) => {
    const headers = { 'X-Guest-Session': randomBytes(16).toString('hex') };
    const guest = api(url, get, headers);
    const other = api(url, get, { 'X-Guest-Session': randomBytes(16).toString('hex') });
    const staff = api(url, get, { Authorization: 'Bearer ' + token });
    const { ticket } = await guest('handoff', { guestNote: 'Please bring towels', room: '302' }, 201);
    assert.equal(ticket.status, 'pending');
    assert.equal(ticket.lang, 'en');
    const path = 'handoff/' + ticket.id + '/';
    const query = 'tickets?id=' + ticket.id;
    assert.equal((await other(query)).total, 0);
    await api(url, get)('tickets', undefined, 403);
    await guest(path + 'reply', { reply: 'testing' }, 403);
    assert.equal((await staff('tickets')).pendingCount, 1);
    assert.equal((await staff(path + 'accept', {})).ticket.status, 'processing');
    await staff(path + 'accept', {}, 409);
    await staff(path + 'resolve', {}, 409);
    await staff(path + 'reply', { reply: 'ID photo' }, 422);
    await staff(path + 'reply', { reply: 'Thanks', staffName: '回乡证 H00000000' }, 422);
    const fresh = api(url, get, headers);
    const t = (await fresh(query)).tickets[0];
    assert.equal(t.status, 'processing');
    assert.equal(t.replies.length, 0);
    assert.equal(t.owner, undefined);
    assert.equal((await staff(path + 'reply', { reply: 'Towels delivered.' })).ticket.status, 'replied');
    await staff(path + 'resolve', {});
    const done = (await fresh(query)).tickets[0];
    assert.equal(done.status, 'resolved');
    assert.equal(done.replies[0].content, 'Towels delivered.');
    assert.ok(done.createdAt <= done.acceptedAt && done.acceptedAt <= done.resolvedAt);
    await staff(path + 'reply', { reply: 'again' }, 409);
  }, { env: { SAIG_DESK_TOKEN: token } });
});

test('模型仅选用双语知识库润色措辞，不发送原始问题，拒绝新事实和异常结果', async () => {
  const calls = [];
  let output = '[0]';
  const request = async (url, init) => {
    calls.push({ url, init });
    if (output === 'timeout') throw new Error();
    if (output === 'busy') return { ok: false };
    return Response.json({ choices: [{ message: { content: output } }] });
  };
  const env = aiEnv();
  await withServer(async (url, get) => {
    const send = api(url, get);
    for (const message of ['早餐在哪？我叫Zeta', 'What time is breakfast? Room 987.']) {
      const result = await send('chat', { message });
      const local = answerQuestion(message);
      assert.equal(result.polished, true);
      assert.notEqual(result.answer, local.answer);
      assert.equal(result.source, local.source);
      assert.match(result.answer, /07:00.*10:00/);
      assert.doesNotMatch(calls.at(-1).init.body, /Zeta|987|早餐在哪|What time is breakfast/);
      assert.equal(calls.at(-1).url.pathname, '/v1/chat/completions');
      assert.equal(calls.at(-1).init.redirect, 'error');
    }
    await send('chat', { message: 'How much is breakfast?' });
    await send('chat', { message: '急救箱在哪' });
    await send('chat', { message: '我的护照号是E00000000' }, 422);
    assert.equal(calls.length, 2);
    for (output of ['Breakfast at 03:00', '[99]', '[0,"passport"]', 'timeout', 'busy']) {
      const message = 'What time is breakfast?';
      const result = await send('chat', { message });
      assert.equal(result.answer, answerQuestion(message).answer);
    }
    assert.equal(calls.length, 7);
  }, { env, request });
});
