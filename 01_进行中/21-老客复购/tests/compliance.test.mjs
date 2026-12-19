import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, jsonReq } from './http.mjs';
import { assertCanSendMessage, validateCopyCompliance } from '../src/compliance.mjs';

test('红线 2 单元测试：极限词、医疗养生功效词、刷好评表述全部拦截，正常面馆文案通过', () => {
  const forbiddenSamples = [
    '陶仙居是武汉最正宗的鱼籽炸酱面',
    '本店全网第一鱼籽炸酱面欢迎品尝',
    '采用顶级食材与独家配方现熬炸酱',
    '绝对好吃，全城唯一',
    '热乎鱼籽面吃了养胃健脾、增强免疫力',
    '手工酸梅汤具有排毒降血压功效，滋补养生',
    '欢迎到店五星返现、刷好评送卤蛋'
  ];

  for (const sample of forbiddenSamples) {
    const res = validateCopyCompliance(sample);
    assert.equal(res.ok, false, `预期应拦截违规文案：${sample}`);
    assert.ok(res.violations.length >= 1);
  }

  const cleanSamples = [
    '林小满您好，这周您常点的招牌鱼籽炸酱面现煮出锅，路过门口欢迎进屋吃碗热乎面。回复TD可随时退订。',
    '陈桂芳阿姨生日快乐！陶仙居给您备好一张满25减8生日面券，本月进店可用。',
    '手工酸梅汤今日备足，搭配武汉芝麻热干面爽口解腻，欢迎常来坐坐。'
  ];

  for (const sample of cleanSamples) {
    const res = validateCopyCompliance(sample);
    assert.equal(res.ok, true, `正常合规文案不应被误拦：${sample}`);
    assert.equal(res.violations.length, 0);
  }
});

test('红线 1 单元测试：未授权、渠道为不接收、已退订、渠道不匹配一律硬拒绝', () => {
  assert.equal(
    assertCanSendMessage({ nickname: '甲', status: 'active', consent: false, consentChannel: 'none' }).allowed,
    false
  );
  assert.equal(
    assertCanSendMessage({ nickname: '乙', status: 'active', consent: true, consentChannel: 'none' }).allowed,
    false
  );
  assert.equal(
    assertCanSendMessage({
      nickname: '丙',
      status: 'unsubscribed',
      consent: false,
      consentChannel: 'none',
      unsubscribedAt: '2026-12-10T10:00:00.000Z'
    }).allowed,
    false
  );
  assert.equal(
    assertCanSendMessage(
      { nickname: '丁', status: 'active', consent: true, consentChannel: 'wechat', unsubscribedAt: null },
      'sms'
    ).allowed,
    false
  );
  assert.equal(
    assertCanSendMessage(
      { nickname: '戊', status: 'active', consent: true, consentChannel: 'wechat', unsubscribedAt: null },
      'wechat'
    ).allowed,
    true
  );
});

test('红线 1 + 红线 2 端到端 API 硬拦截与合规审计落盘验证', async () => {
  const env = await startTestServer();
  try {
    // 1. 未勾选同意的会员（M1013 仅积分未授权）-> 后端必须 403 硬拒绝，不产生发送记录，并记入合规日志
    const beforeState = await jsonReq(env.baseUrl, '/api/state');
    const initialReminders = beforeState.data.recentReminders.length;

    const noConsentRes = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: {
        memberId: 'M1013',
        customMessage: '朱文博您好，欢迎再来吃碗招牌鱼籽炸酱面，回复TD退订。'
      }
    });
    assert.equal(noConsentRes.status, 403);
    assert.equal(noConsentRes.data.ok, false);
    assert.equal(noConsentRes.data.code, 'CONSENT_REQUIRED');

    // 2. 已退订老客（M1034）-> 后端必须 403 硬拒绝
    const unsubRes = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: {
        memberId: 'M1034',
        customMessage: '沈志远您好，好久不见欢迎进店吃面。'
      }
    });
    assert.equal(unsubRes.status, 403);
    assert.equal(unsubRes.data.code, 'MEMBER_UNSUBSCRIBED');

    // 3. 授权渠道不匹配（M1003 仅授权 wechat，却尝试走 sms）-> 后端 403 硬拒绝
    const mismatchRes = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: {
        memberId: 'M1003',
        channel: 'sms',
        customMessage: '林小满您好，欢迎来吃面。'
      }
    });
    assert.equal(mismatchRes.status, 403);
    assert.equal(mismatchRes.data.code, 'CHANNEL_MISMATCH');

    // 4. 对已授权老客（M1003）发送含极限词+功效词文案 -> 后端 422 硬拦截
    const badCopyRes = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: {
        memberId: 'M1003',
        customMessage: '林小满您好，本店最正宗武汉第一鱼籽炸酱面，独家配方还能养胃滋补！'
      }
    });
    assert.equal(badCopyRes.status, 422);
    assert.equal(badCopyRes.data.ok, false);
    assert.equal(badCopyRes.data.code, 'COPY_COMPLIANCE_VIOLATION');
    assert.ok(badCopyRes.data.violations.some((v) => v.word === '最正宗'));
    assert.ok(badCopyRes.data.violations.some((v) => v.word === '养胃'));

    // 5. 保存含禁用词的消息模板 -> 同样 422 硬拦截
    const badTplRes = await jsonReq(env.baseUrl, '/api/templates', {
      method: 'POST',
      body: {
        name: '顶级老字号回访',
        content: '{name}您好，来吃绝对第一的好吃炸酱面，好评返现5元。'
      }
    });
    assert.equal(badTplRes.status, 422);
    assert.equal(badTplRes.data.code, 'COPY_COMPLIANCE_VIOLATION');

    // 确认以上 5 次拦截均未发出任何消息
    const midState = await jsonReq(env.baseUrl, '/api/state');
    assert.equal(midState.data.recentReminders.length, initialReminders);

    // 6. 对已授权老客（M1003）按授权渠道发送合规文案 -> 201 成功送达
    const okSendRes = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: {
        memberId: 'M1003',
        templateId: 'TPL-01'
      }
    });
    assert.equal(okSendRes.status, 201);
    assert.equal(okSendRes.data.ok, true);
    assert.equal(okSendRes.data.reminder.channel, 'wechat');
    assert.equal(okSendRes.data.reminder.compliancePassed, true);

    // 7. 核对合规审计日志确实记录了拦截留痕
    const logsRes = await jsonReq(env.baseUrl, '/api/compliance/logs');
    const blockedSends = logsRes.data.logs.filter((l) => l.type === 'BLOCKED_SEND');
    const blockedCopies = logsRes.data.logs.filter((l) => l.type === 'BLOCKED_COPY');
    assert.ok(blockedSends.length >= 4, '应记录未授权/已退订/渠道不匹配拦截日志');
    assert.ok(blockedCopies.length >= 3, '应记录极限词/功效词发送与模板拦截日志');
  } finally {
    await env.close();
  }
});
