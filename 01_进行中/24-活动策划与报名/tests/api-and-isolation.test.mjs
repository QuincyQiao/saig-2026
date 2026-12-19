import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server.mjs';

let server;
let baseUrl;
let tempDir;

test.before(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-test-'));
  const started = await startServer({ port: 0, dataDir: tempDir });
  server = started.server;
  baseUrl = `http://127.0.0.1:${started.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

async function request(urlPath, { method = 'GET', headers = {}, body = null } = {}) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: {
      ...(body !== null ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body !== null ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json response
  }
  return { status: res.status, headers: res.headers, text, json };
}

test('首页、健康检查及 3 个内置江岸文化样例正常加载且全部为虚拟体验者', async () => {
  const home = await request('/');
  assert.equal(home.status, 200);
  assert.ok(home.text.includes('文化活动策划与报名助手'));
  assert.ok(!home.text.includes('https://cdn'), '前端严禁外部 CDN');

  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.json.ok, true);
  assert.equal(health.json.isolationMode, 'strict-per-activity-scope');

  const list = await request('/api/activities');
  assert.equal(list.status, 200);
  assert.equal(list.json.activities.length, 3);
  const titles = list.json.activities.map((a) => a.title);
  assert.ok(titles.some((t) => t.includes('黎黄陂路')));
  assert.ok(titles.some((t) => t.includes('汉口江滩')));
  assert.ok(titles.some((t) => t.includes('八七会址')));

  // 验证内置样例报名者全部标明「虚拟体验者」
  for (const act of list.json.activities) {
    const regs = await request(`/api/activities/${act.id}/registrations`, {
      headers: { 'X-Activity-Scope-Token': act.scopeToken }
    });
    assert.equal(regs.status, 200);
    assert.ok(regs.json.registrations.length > 0);
    for (const r of regs.json.registrations) {
      assert.equal(r.isVirtualParticipant, true);
      assert.ok(r.name.includes('虚拟体验者'), `样例报名者 ${r.name} 必须明确标注虚拟体验者`);
      assert.ok(r.contactMasked.includes('****'), '联系方式必须脱敏');
    }
  }
});

test('端到端核心业务闭环：新建活动 -> 海报 -> H5报名与防重/满额校验 -> 行前提醒 -> 签到 -> 一页复盘', async () => {
  // 1. 新建自定义江岸活动（名额上限 5 人方便测试满额拦截）
  const created = await request('/api/activities', {
    method: 'POST',
    body: {
      title: '咸安坊冬日黑胶读书沙龙',
      dateText: '2027年01月10日（周日）15:00 - 17:30',
      location: '江岸区咸安坊民国里份文化空间',
      capacity: 5,
      posterStyle: 'exhibition'
    }
  });
  assert.equal(created.status, 201);
  const act = created.json.activity;
  assert.ok(act.scopeToken.startsWith(`act_${act.id}_`));
  assert.ok(act.plan.timeline.length >= 6);
  assert.ok(act.plan.copywriting.xiaohongshu.body.includes('咸安坊冬日黑胶读书沙龙'));

  // 2. 验证策划案导出与 3 种 SVG 海报 + 二维码
  const mdRes = await request(`/api/activities/${act.id}/export/plan?format=md`);
  assert.equal(mdRes.status, 200);
  assert.ok(mdRes.text.includes('咸安坊冬日黑胶读书沙龙'));

  const posterRes = await request(`/api/activities/${act.id}/poster.svg?style=market`);
  assert.equal(posterRes.status, 200);
  assert.ok(posterRes.text.includes('<svg '));
  assert.ok(posterRes.text.includes('仅限本活动'));

  const qrRes = await request(`/api/activities/${act.id}/qrcode.svg`);
  assert.equal(qrRes.status, 200);
  assert.ok(qrRes.text.includes('<svg '));

  // 3. 公开 H5 报名页加载且绝不泄露 scopeToken 或名单
  const h5Page = await request(`/register/${act.id}`);
  assert.equal(h5Page.status, 200);
  assert.ok(h5Page.text.includes('仅授权用于本次活动通知'));

  const pubInfo = await request(`/api/public/activities/${act.id}`);
  assert.equal(pubInfo.status, 200);
  assert.equal(pubInfo.json.activity.scopeToken, undefined, '公开接口绝不可泄露 scopeToken');
  assert.equal(pubInfo.json.activity.registrations, undefined, '公开接口绝不可泄露他人报名名单');

  // 4. 未勾选单活动授权 -> 硬拦截 400
  const noConsent = await request(`/api/public/activities/${act.id}/register`, {
    method: 'POST',
    body: {
      name: '黑胶体验01',
      contact: '19900009001',
      consentCurrentActivityOnly: false
    }
  });
  assert.equal(noConsent.status, 400);
  assert.equal(noConsent.json.code, 'CONSENT_REQUIRED');

  // 5. 正常勾选授权提交报名
  const reg1 = await request(`/api/public/activities/${act.id}/register`, {
    method: 'POST',
    body: {
      name: '黑胶体验01',
      contact: '19900009001',
      note: '想听古典黑胶',
      isVirtualParticipant: true,
      consentCurrentActivityOnly: true
    }
  });
  assert.equal(reg1.status, 201);
  assert.ok(reg1.json.registration.name.includes('虚拟体验者'));
  const ticket1 = reg1.json.registration.ticketCode;

  // 6. 同一联系方式重复报名本活动 -> 拦截 409
  const dup = await request(`/api/public/activities/${act.id}/register`, {
    method: 'POST',
    body: {
      name: '黑胶体验01重复',
      contact: '19900009001',
      consentCurrentActivityOnly: true
    }
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.json.code, 'DUPLICATE_REGISTRATION');

  // 7. 填满剩余 4 个名额后，第 6 人报名触发名额上限拦截 409
  for (let i = 2; i <= 5; i++) {
    const r = await request(`/api/public/activities/${act.id}/register`, {
      method: 'POST',
      body: {
        name: `黑胶体验0${i}`,
        contact: `1990000900${i}`,
        consentCurrentActivityOnly: true
      }
    });
    assert.equal(r.status, 201);
  }
  const overflow = await request(`/api/public/activities/${act.id}/register`, {
    method: 'POST',
    body: {
      name: '黑胶体验06',
      contact: '19900009006',
      consentCurrentActivityOnly: true
    }
  });
  assert.equal(overflow.status, 409);
  assert.equal(overflow.json.code, 'CAPACITY_FULL');

  // 8. 一键触发活动前提醒（仅本活动授权名单）
  const rem = await request(`/api/activities/${act.id}/reminders`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': act.scopeToken },
    body: { timing: 'before24h' }
  });
  assert.equal(rem.status, 201);
  assert.equal(rem.json.batch.recipientCount, 5);
  assert.equal(rem.json.batch.receipts.length, 5);

  // 9. 现场凭证号签到
  const checkin = await request(`/api/activities/${act.id}/checkin`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': act.scopeToken },
    body: { ticketCode: ticket1, checkedIn: true, checkInType: 'ontime' }
  });
  assert.equal(checkin.status, 200);
  assert.equal(checkin.json.registration.checkedIn, true);

  // 10. 生成一页活动复盘小结（JSON / MD / HTML）
  const sum = await request(`/api/activities/${act.id}/summary`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': act.scopeToken },
    body: { organizerNote: '咸安坊现场氛围极佳，黑胶互动超时10分钟。' }
  });
  assert.equal(sum.status, 200);
  assert.equal(sum.json.summary.metrics.registeredCount, 5);
  assert.equal(sum.json.summary.metrics.checkedInCount, 1);
  assert.equal(sum.json.summary.metrics.attendanceRate, 20);
  assert.ok(sum.json.summary.html.includes('咸安坊现场氛围极佳'));
});

test('红线硬拦截专项：严格禁止跨活动查询、导出、复用、群发及二次营销', async () => {
  const list = await request('/api/activities');
  const [actA, actB] = list.json.activities;
  assert.ok(actA && actB && actA.id !== actB.id);

  // 1. 缺少 scopeToken 读取报名名单 -> 403
  const noToken = await request(`/api/activities/${actA.id}/registrations`);
  assert.equal(noToken.status, 403);
  assert.equal(noToken.json.code, 'SCOPE_TOKEN_REQUIRED');

  // 2. 用活动 A 的 scopeToken 查询活动 B 的报名名单 -> 403 跨活动拦截
  const crossRead = await request(`/api/activities/${actB.id}/registrations`, {
    headers: { 'X-Activity-Scope-Token': actA.scopeToken }
  });
  assert.equal(crossRead.status, 403);
  assert.equal(crossRead.json.code, 'CROSS_ACTIVITY_ACCESS_DENIED');
  assert.equal(crossRead.json.redlineEnforced, true);

  // 3. 用活动 A 的 scopeToken 导出活动 B 的名单 -> 403 跨活动拦截
  const crossExport = await request(`/api/activities/${actB.id}/registrations/export?format=csv`, {
    headers: { 'X-Activity-Scope-Token': actA.scopeToken }
  });
  assert.equal(crossExport.status, 403);
  assert.equal(crossExport.json.code, 'CROSS_ACTIVITY_ACCESS_DENIED');

  // 4. 用活动 A 的 scopeToken 向活动 B 发送提醒 -> 403 跨活动拦截
  const crossRemToken = await request(`/api/activities/${actB.id}/reminders`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': actA.scopeToken },
    body: { timing: 'before24h' }
  });
  assert.equal(crossRemToken.status, 403);
  assert.equal(crossRemToken.json.code, 'CROSS_ACTIVITY_ACCESS_DENIED');

  // 5. 全局跨活动查询/合并导出路由 -> 403
  const globalRead = await request('/api/registrations');
  assert.equal(globalRead.status, 403);
  assert.equal(globalRead.json.code, 'CROSS_ACTIVITY_FORBIDDEN');

  const globalExport = await request('/api/registrations/export-all');
  assert.equal(globalExport.status, 403);
  assert.equal(globalExport.json.code, 'CROSS_ACTIVITY_FORBIDDEN');

  // 6. 全局跨活动群发路由 -> 403
  const broadcast = await request('/api/reminders/broadcast', {
    method: 'POST',
    body: { message: '周末全员通知' }
  });
  assert.equal(broadcast.status, 403);
  assert.equal(broadcast.json.code, 'CROSS_ACTIVITY_BROADCAST_FORBIDDEN');

  // 7. 跨活动导入复用旧报名者 -> 403
  const crossImport = await request(`/api/activities/${actA.id}/registrations/import`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': actA.scopeToken },
    body: { fromActivityId: actB.id }
  });
  assert.equal(crossImport.status, 403);
  assert.equal(crossImport.json.code, 'CROSS_ACTIVITY_REUSE_FORBIDDEN');

  // 8. 在活动 A 提醒中试图夹带活动 B 的 targetActivityId 或活动 B 的报名者 ID -> 403
  const crossPayload = await request(`/api/activities/${actA.id}/reminders`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': actA.scopeToken },
    body: { timing: 'before24h', targetActivityId: actB.id }
  });
  assert.equal(crossPayload.status, 403);
  assert.equal(crossPayload.json.code, 'CROSS_ACTIVITY_REMINDER_DENIED');

  const regsB = await request(`/api/activities/${actB.id}/registrations`, {
    headers: { 'X-Activity-Scope-Token': actB.scopeToken }
  });
  const alienRegId = regsB.json.registrations[0].id;
  const alienRem = await request(`/api/activities/${actA.id}/reminders`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': actA.scopeToken },
    body: {
      timing: 'before24h',
      registrationIds: [alienRegId],
      message: `【江岸区墨以文化】「${actA.title}」活动准时开场提醒。`
    }
  });
  assert.equal(alienRem.status, 403);
  assert.equal(alienRem.json.code, 'CROSS_ACTIVITY_REMINDER_DENIED');

  // 9. 二次营销/引流关键词内容 -> 403 拦截
  const marketing = await request(`/api/activities/${actA.id}/reminders`, {
    method: 'POST',
    headers: { 'X-Activity-Scope-Token': actA.scopeToken },
    body: {
      timing: 'before24h',
      message: '欢迎参加下期活动，现在加微信群领优惠券享受早鸟折扣！'
    }
  });
  assert.equal(marketing.status, 403);
  assert.equal(marketing.json.code, 'SECONDARY_MARKETING_BLOCKED');

  // 10. 验证所有拦截均被记录到安全审计日志
  const audit = await request(`/api/audit?activityId=${actB.id}`);
  assert.equal(audit.status, 200);
  assert.ok(audit.json.logs.some((l) => l.outcome === 'BLOCKED' && l.code === 'CROSS_ACTIVITY_ACCESS_DENIED'));
});
