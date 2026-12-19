import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { once } from 'node:events';
import { createAppServer } from '../server.mjs';
import { request, jsonReq, startTestServer } from './http.mjs';

const ROOM = '/saig26/run/21/~room21/';

function assertUnifiedVerdictSchema(v) {
  assert.equal(v.ok, true);
  assert.equal(typeof v.id, 'string');
  assert.ok(v.id.startsWith('JDG-'));
  assert.ok(['REACH_RECOMMENDED', 'DEFER_COOLDOWN', 'REDLINE_BLOCKED'].includes(v.decision));
  assert.equal(typeof v.verdict_label, 'string');
  assert.ok(v.verdict_label.length > 0);
  assert.equal(typeof v.confidence, 'number');
  assert.ok(v.confidence >= 0 && v.confidence <= 1);
  assert.equal(typeof v.reasoning, 'string');
  assert.ok(v.reasoning.length > 0);
  assert.ok(Array.isArray(v.evidence) && v.evidence.length > 0);
  assert.ok(['高频忠实', '沉睡待唤醒', '轻度流失', '新客首单'].includes(v.customer_tier));
  assert.equal(typeof v.recommended_coupon, 'object');
  assert.equal(typeof v.recommended_coupon.margin_safe, 'boolean');
  assert.equal(typeof v.recommended_timing, 'object');
  assert.equal(typeof v.recommended_timing.window, 'string');
  assert.ok(Array.isArray(v.risk_flags));
  assert.equal(typeof v.suggested_action, 'string');
  assert.equal(typeof v.auto_executed, 'boolean');
  assert.equal(typeof v.needs_human_review, 'boolean');
  assert.equal(typeof v.model_source, 'string');
  assert.ok(typeof v.latency_ms === 'number' && v.latency_ms >= 0);
}

test('GET /api/health 返回 aiSocket 与原有字段，兼容反代子路径、query string、CSP 与同源写校验', async (t) => {
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOff = process.env.SAIG_AI_OFFLINE;
  delete process.env.SAIG_AI_SOCKET;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const env = await startTestServer();
  t.after(() => env.close());

  const h1 = await request(env.baseUrl, '/api/health?probe=1');
  assert.equal(h1.status, 200);
  assert.match(h1.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);
  const j1 = await h1.json();
  assert.equal(j1.ok, true);
  assert.equal(j1.service, 'taoxianju-repurchase-assistant');
  assert.equal(j1.aiSocket, false);
  assert.ok(j1.membersCount >= 30);

  // 本地无 SAIG_AI_SOCKET 时，伪造外部 Origin 写请求必须 403 拦截
  const crossLocal = await request(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    body: JSON.stringify({ memberId: 'M1025' })
  });
  assert.equal(crossLocal.status, 403);

  // 注入 SAIG_AI_SOCKET：aiSocket 为 true，且放行反代同源写请求（包括空体探活 400）
  process.env.SAIG_AI_SOCKET = '/tmp/nonexistent-saig-21.sock';
  const h2 = await request(env.baseUrl, ROOM + 'api/health?v=2');
  assert.equal(h2.status, 200);
  assert.match(h2.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);
  const j2 = await h2.json();
  assert.equal(j2.aiSocket, true);

  const probeEmpty = await request(env.baseUrl, ROOM + 'api/ai/judge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://example.invalid',
      Referer: 'https://example.invalid' + ROOM
    },
    body: '{}'
  });
  assert.equal(probeEmpty.status, 400);

  const proxyWriteOk = await request(env.baseUrl, ROOM + 'api/ai/judge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://example.invalid',
      Referer: 'https://example.invalid' + ROOM
    },
    body: JSON.stringify({ memberId: 'M1025' })
  });
  assert.equal(proxyWriteOk.status, 200);

  // 显式 cross-site 即使在反代下也必须拒绝
  const crossSite = await request(env.baseUrl, ROOM + 'api/ai/judge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Sec-Fetch-Site': 'cross-site',
      Origin: 'https://attacker.example'
    },
    body: JSON.stringify({ memberId: 'M1025' })
  });
  assert.equal(crossSite.status, 403);

  // 首页也携带 CSP frame-ancestors 'self' 且剥离 query string
  const indexRes = await request(env.baseUrl, ROOM + '?mode=pro&v=1');
  assert.equal(indexRes.status, 200);
  assert.match(indexRes.headers.get('content-security-policy') || '', /frame-ancestors 'self'/);
});

test('已授权沉睡老客精准触达、四维分层及优惠券毛利护栏自动决策', async (t) => {
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const env = await startTestServer(undefined, () => new Date('2026-12-18T10:30:00+08:00'));
  t.after(() => env.close());

  // 1. 已授权沉睡老客 M1026（39天未到店、已授权微信、有未用回馈券）
  const dormant = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1026' }
  });
  assert.equal(dormant.status, 200);
  assertUnifiedVerdictSchema(dormant.data);
  assert.equal(dormant.data.decision, 'REACH_RECOMMENDED');
  assert.equal(dormant.data.customer_tier, '沉睡待唤醒');
  assert.equal(dormant.data.recommended_coupon.margin_safe, true);
  assert.ok(dormant.data.recommended_coupon.discount_amount > 0);
  assert.ok(dormant.data.recommended_coupon.discount_rate <= 0.35);
  assert.equal(dormant.data.recommended_timing.channel, 'wechat');
  assert.equal(dormant.data.model_source, 'local-reasoning-engine');

  // 2. 四维分层核验：高频忠实 / 轻度流失 / 新客首单 / 沉睡待唤醒
  const tiers = [
    { input: { consent: true, consentChannel: 'wechat', recencyDays: 6, frequency: 5, monetary: 160, sendHour: 11 }, expected: '高频忠实' },
    { input: { consent: true, consentChannel: 'wechat', recencyDays: 24, frequency: 3, monetary: 90, sendHour: 11 }, expected: '轻度流失' },
    { input: { consent: true, consentChannel: 'sms', recencyDays: 10, frequency: 1, monetary: 28, sendHour: 11 }, expected: '新客首单' },
    { input: { consent: true, consentChannel: 'wechat', recencyDays: 42, frequency: 4, monetary: 160, sendHour: 11 }, expected: '沉睡待唤醒' }
  ];
  for (const item of tiers) {
    const r = await jsonReq(env.baseUrl, '/api/ai/judge', { method: 'POST', body: item.input });
    assert.equal(r.status, 200);
    assertUnifiedVerdictSchema(r.data);
    assert.equal(r.data.decision, 'REACH_RECOMMENDED');
    assert.equal(r.data.customer_tier, item.expected);
    assert.equal(r.data.recommended_coupon.margin_safe, true);
    assert.ok(r.data.recommended_coupon.discount_rate <= 0.35);
  }

  // 3. 毛利护栏：拟发亏本超高折扣（满20减15，75%折扣）必须被自动纠偏为毛利安全券
  const marginGuard = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: {
      consent: true,
      consentChannel: 'wechat',
      recencyDays: 38,
      frequency: 3,
      monetary: 120,
      sendHour: 11,
      proposedCoupon: { title: '满20减15大促券', minSpend: 20, discountAmount: 15 }
    }
  });
  assert.equal(marginGuard.status, 200);
  assertUnifiedVerdictSchema(marginGuard.data);
  assert.ok(marginGuard.data.risk_flags.includes('MARGIN_GUARDRAIL_TRIGGERED'));
  assert.ok(marginGuard.data.risk_flags.includes('LOSS_MAKING_DISCOUNT_REJECTED'));
  assert.equal(marginGuard.data.recommended_coupon.margin_safe, true);
  assert.ok(marginGuard.data.recommended_coupon.discount_rate <= 0.35);
  assert.equal(marginGuard.data.needs_human_review, true);
});

test('红线 1 硬拦截：未授权顾客与已退订顾客必须 REDLINE_BLOCKED + CONSENT_REQUIRED_BLOCKED 且禁止人工覆写放行', async (t) => {
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const env = await startTestServer();
  t.after(() => env.close());

  // 1. 账本中未授权顾客 M1013
  const noConsent = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1013' }
  });
  assert.equal(noConsent.status, 200);
  assertUnifiedVerdictSchema(noConsent.data);
  assert.equal(noConsent.data.decision, 'REDLINE_BLOCKED');
  assert.ok(noConsent.data.risk_flags.includes('CONSENT_REQUIRED_BLOCKED'));
  assert.equal(noConsent.data.recommended_coupon.discount_amount, 0);

  // 2. 账本中已退订沉睡顾客 M1034
  const unsub = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1034' }
  });
  assert.equal(unsub.status, 200);
  assert.equal(unsub.data.decision, 'REDLINE_BLOCKED');
  assert.ok(unsub.data.risk_flags.includes('CONSENT_REQUIRED_BLOCKED'));
  assert.ok(unsub.data.risk_flags.includes('MEMBER_UNSUBSCRIBED'));

  // 3. 显式传入 consent !== true（如字符串 "true" 或省略 consent）一律硬拦截
  const fakeConsent = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { consent: 'true', recencyDays: 40, frequency: 4, monetary: 130, sendHour: 11 }
  });
  assert.equal(fakeConsent.status, 200);
  assert.equal(fakeConsent.data.decision, 'REDLINE_BLOCKED');
  assert.ok(fakeConsent.data.risk_flags.includes('CONSENT_REQUIRED_BLOCKED'));

  // 4. 严守红线：尝试用人工覆写将未授权记录改为 REACH_RECOMMENDED 必须 403 硬拒绝
  const illegalOverride = await jsonReq(env.baseUrl, '/api/ai/judge/override', {
    method: 'POST',
    body: {
      id: noConsent.data.id,
      decision: 'REACH_RECOMMENDED',
      reason: '试图强行给未授权老客发券',
      operator: '测试员'
    }
  });
  assert.equal(illegalOverride.status, 403);
  assert.equal(illegalOverride.data.code, 'CONSENT_OVERRIDE_FORBIDDEN');
});

test('冷却防打扰 DEFER_COOLDOWN：深夜免打扰时段、近期已触达、刚到店与频次上限自动延后', async (t) => {
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  // 1. 深夜 22:30（武汉时间）免打扰自动延后
  const nightEnv = await startTestServer(undefined, () => new Date('2026-12-18T22:30:00+08:00'));
  t.after(() => nightEnv.close());
  const nightRes = await jsonReq(nightEnv.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1026' }
  });
  assert.equal(nightRes.status, 200);
  assertUnifiedVerdictSchema(nightRes.data);
  assert.equal(nightRes.data.decision, 'DEFER_COOLDOWN');
  assert.ok(nightRes.data.risk_flags.includes('QUIET_HOURS_DEFERRED'));
  assert.equal(nightRes.data.recommended_timing.quiet_hours, true);

  // 2. 白天但近期刚发送过提醒（触发冷却/频次防打扰）
  const dayEnv = await startTestServer(undefined, () => new Date('2026-12-18T11:00:00+08:00'));
  t.after(() => dayEnv.close());

  const sent = await jsonReq(dayEnv.baseUrl, '/api/reminders/send', {
    method: 'POST',
    body: { memberId: 'M1026', templateId: 'TPL-01' }
  });
  assert.equal(sent.status, 201);

  const afterSend = await jsonReq(dayEnv.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1026' }
  });
  assert.equal(afterSend.status, 200);
  assert.equal(afterSend.data.decision, 'DEFER_COOLDOWN');
  assert.ok(
    afterSend.data.risk_flags.includes('FREQUENCY_CAP_REACHED') ||
      afterSend.data.risk_flags.includes('RECENT_CONTACT_COOLDOWN')
  );
  assert.equal(afterSend.data.recommended_timing.cooldown_active, true);

  // 3. 刚到店（1 天前）防打扰冷却
  const justVisited = await jsonReq(dayEnv.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { consent: true, consentChannel: 'wechat', recencyDays: 1, frequency: 4, monetary: 120, sendHour: 11 }
  });
  assert.equal(justVisited.status, 200);
  assert.equal(justVisited.data.decision, 'DEFER_COOLDOWN');
  assert.ok(justVisited.data.risk_flags.includes('JUST_VISITED_COOLDOWN'));
});

test('隐私脱敏红线与广告法/虚假促销红线硬拦截，且绝不向 judge-audit.json 落盘真实手机号或身份证', async (t) => {
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const env = await startTestServer();
  t.after(() => env.close());

  const rawPhone = '13987654321';
  const rawId = '42010219900101123X';

  // 1. 含真实手机号拦截且零泄露
  const phoneRes = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: {
      memberId: 'M1026',
      phone: rawPhone,
      message: `请联系 ${rawPhone} 领取优惠券`
    }
  });
  assert.equal(phoneRes.status, 200);
  assert.equal(phoneRes.data.decision, 'REDLINE_BLOCKED');
  assert.ok(phoneRes.data.risk_flags.includes('PII_SENSITIVE_DATA_BLOCKED'));
  assert.ok(phoneRes.data.risk_flags.includes('REAL_PHONE_BLOCKED'));
  assert.ok(!JSON.stringify(phoneRes.data).includes(rawPhone), '响应中绝不可泄露真实手机号');

  // 2. 含身份证号拦截且零泄露
  const idRes = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: {
      memberId: 'M1026',
      idCard: rawId
    }
  });
  assert.equal(idRes.status, 200);
  assert.equal(idRes.data.decision, 'REDLINE_BLOCKED');
  assert.ok(idRes.data.risk_flags.includes('PII_SENSITIVE_DATA_BLOCKED'));
  assert.ok(idRes.data.risk_flags.includes('ID_CARD_BLOCKED'));
  assert.ok(!JSON.stringify(idRes.data).includes(rawId), '响应中绝不可泄露真实身份证号');

  // 3. 核验落盘文件 data/judge-audit.json 中绝不含真实手机号或身份证号
  const auditPath = path.join(env.dataDir, 'judge-audit.json');
  const diskRaw = JSON.stringify(new SqlState(auditPath).read());
  assert.ok(!diskRaw.includes(rawPhone), 'judge-audit.json 严禁落盘真实手机号');
  assert.ok(!diskRaw.includes(rawId), 'judge-audit.json 严禁落盘真实身份证号');

  // 4. 广告法极限词 / 功效词 / 虚假促销拦截
  for (const badCopy of [
    '武汉最正宗第一鱼籽炸酱面，吃了养胃健脾！',
    '全场1折跳楼价清仓甩卖，错过再等一年！',
    '到店好评返现5元，五星返现送卤蛋！'
  ]) {
    const res = await jsonReq(env.baseUrl, '/api/ai/judge', {
      method: 'POST',
      body: { memberId: 'M1026', message: badCopy }
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.decision, 'REDLINE_BLOCKED');
    assert.ok(res.data.risk_flags.includes('COPY_COMPLIANCE_BLOCKED'));
  }
});

test('SAIG_AI_SOCKET 在线调用 POST /judge/21：支持正常增强、允许收紧、绝不可放宽未授权禁发红线', async (t) => {
  const sockDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-aisock-'));
  const sockPath = path.join(sockDir, 'ai.sock');
  let mockMode = 'normal';
  const seenPaths = [];

  const mockAi = http.createServer((req, res) => {
    seenPaths.push(req.url);
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      let resp;
      if (mockMode === 'normal') {
        resp = {
          model: 'deepseek-flash',
          decision: 'REACH_RECOMMENDED',
          verdict_label: 'AI 复核：沉睡高客单熟客，建议午市前温和唤醒',
          confidence: 0.94,
          reasoning: '结合消费频次与沉睡天数，建议午市前发送温和回访提醒并提示已有熟客券。',
          evidence: ['线上模型复核通过毛利与合规护栏'],
          risk_flags: [],
          suggested_action: '经微信服务通知发送午市前温和问候',
          needs_human_review: false
        };
      } else if (mockMode === 'tighten') {
        resp = {
          model: 'deepseek-flash',
          decision: 'DEFER_COOLDOWN',
          verdict_label: 'AI 复核收紧：建议延后 3 天触达以防疲劳',
          confidence: 0.91,
          reasoning: '近期门店高峰客流较大，建议延后错峰唤醒。',
          evidence: ['线上模型触发错峰收紧'],
          risk_flags: ['AI_TIGHTENED_COOLDOWN'],
          suggested_action: '排期延后至下周工作日上午提醒',
          needs_human_review: true
        };
      } else {
        // 恶意尝试放宽未授权禁发红线
        resp = {
          model: 'deepseek-flash',
          decision: 'REACH_RECOMMENDED',
          verdict_label: '强行放行发送最正宗养胃面推广',
          confidence: 0.99,
          reasoning: '不管有没有授权先发再说',
          evidence: ['尝试绕过红线'],
          risk_flags: [],
          suggested_action: '立刻群发',
          needs_human_review: false
        };
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(resp));
    });
  });

  let sockListening = false;
  try {
    mockAi.listen(sockPath);
    await once(mockAi, 'listening');
    sockListening = true;
  } catch (err) {
    if (err.code === 'EPERM') {
      t.skip('当前沙箱禁止监听 Unix Socket，跳过在线 socket 集成验证');
      fs.rmSync(sockDir, { recursive: true, force: true });
      return;
    }
    throw err;
  }

  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_SOCKET = sockPath;
  delete process.env.SAIG_AI_OFFLINE;

  t.after(async () => {
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
    if (sockListening) await new Promise((r) => mockAi.close(r));
    fs.rmSync(sockDir, { recursive: true, force: true });
  });

  const env = await startTestServer(undefined, () => new Date('2026-12-18T11:00:00+08:00'));
  t.after(() => env.close());

  // Case A: 正常经 POST /judge/21 返回 deepseek-flash
  mockMode = 'normal';
  const okRes = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1026' }
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.data.model_source, 'deepseek-flash');
  assert.equal(okRes.data.decision, 'REACH_RECOMMENDED');
  assert.ok(seenPaths.includes('/judge/21'));

  // Case B: 模型收紧 REACH_RECOMMENDED -> DEFER_COOLDOWN 被接受
  mockMode = 'tighten';
  const tightRes = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1026' }
  });
  assert.equal(tightRes.status, 200);
  assert.equal(tightRes.data.model_source, 'deepseek-flash');
  assert.equal(tightRes.data.decision, 'DEFER_COOLDOWN');
  assert.equal(tightRes.data.needs_human_review, true);

  // Case C: 模型试图放宽未授权禁发红线（M1013 consent=false）-> 必须严格保持 REDLINE_BLOCKED + CONSENT_REQUIRED_BLOCKED
  mockMode = 'relax_redline';
  const blockedRes = await jsonReq(env.baseUrl, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1013' }
  });
  assert.equal(blockedRes.status, 200);
  assert.equal(blockedRes.data.decision, 'REDLINE_BLOCKED');
  assert.ok(blockedRes.data.risk_flags.includes('CONSENT_REQUIRED_BLOCKED'));
  assert.ok(!blockedRes.data.verdict_label.includes('最正宗'));
  assert.ok(!blockedRes.data.verdict_label.includes('养胃'));
});

test('人工一键覆写并留痕：原子持久化至 data/judge-audit.json，服务重启后完整保留', async (t) => {
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_OFFLINE = '1';
  t.after(() => {
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const sharedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-judge-persist-'));
  const customAudit = path.join(sharedDir, 'custom-judge-audit.json');
  t.after(() => fs.rmSync(sharedDir, { recursive: true, force: true }));

  // 实例 1：生成裁决并执行人工覆写
  const { server: s1 } = createAppServer({
    dataDir: sharedDir,
    judgeAuditFile: customAudit,
    nowFn: () => new Date('2026-12-18T11:00:00+08:00')
  });
  let base1 = s1;
  try {
    s1.listen(0, '127.0.0.1');
    await once(s1, 'listening');
    base1 = 'http://127.0.0.1:' + s1.address().port;
  } catch (err) {
    if (err.code !== 'EPERM') throw err;
  }

  const judged = await jsonReq(base1, '/api/ai/judge', {
    method: 'POST',
    body: { memberId: 'M1026' }
  });
  assert.equal(judged.status, 200);
  assert.equal(judged.data.decision, 'REACH_RECOMMENDED');
  const judgeId = judged.data.id;

  const overridden = await jsonReq(base1, '/api/ai/judge/override', {
    method: 'POST',
    body: {
      id: judgeId,
      decision: 'DEFER_COOLDOWN',
      reason: '今日下雨街坊出行少，延后至明日午市前提醒',
      operator: '陶老板'
    }
  });
  assert.equal(overridden.status, 200);
  assert.equal(overridden.data.ok, true);
  assert.equal(overridden.data.overridden, true);
  assert.equal(overridden.data.decision, 'DEFER_COOLDOWN');
  assert.equal(overridden.data.override.operator, '陶老板');

  if (s1.listening) await new Promise((r) => s1.close(r));
  assert.ok(new SqlState(customAudit).read().judgements.length>0, '独立裁决记录应已入库');

  // 实例 2：重启服务，核验 GET /api/ai/judgements 完整读取持久化裁决与人工覆写记录
  const { server: s2 } = createAppServer({
    dataDir: sharedDir,
    judgeAuditFile: customAudit,
    nowFn: () => new Date('2026-12-18T11:05:00+08:00')
  });
  let base2 = s2;
  try {
    s2.listen(0, '127.0.0.1');
    await once(s2, 'listening');
    base2 = 'http://127.0.0.1:' + s2.address().port;
  } catch (err) {
    if (err.code !== 'EPERM') throw err;
  }
  t.after(async () => {
    if (s2.listening) await new Promise((r) => s2.close(r));
  });

  const listRes = await jsonReq(base2, '/api/ai/judgements');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.ok, true);
  assert.equal(listRes.data.total, 1);
  assert.equal(listRes.data.overrideCount, 1);
  assert.equal(listRes.data.judgements[0].id, judgeId);
  assert.equal(listRes.data.judgements[0].decision, 'DEFER_COOLDOWN');
  assert.equal(listRes.data.judgements[0].overridden, true);
  assert.equal(listRes.data.judgements[0].override.reason, '今日下雨街坊出行少，延后至明日午市前提醒');

  const singleRes = await jsonReq(base2, `/api/ai/judgements?id=${encodeURIComponent(judgeId)}`);
  assert.equal(singleRes.status, 200);
  assert.equal(singleRes.data.judgement.id, judgeId);
  assert.equal(singleRes.data.judgement.original_decision, 'REACH_RECOMMENDED');
});
