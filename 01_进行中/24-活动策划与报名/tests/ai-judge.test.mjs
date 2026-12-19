import { SqlState } from '../sqlite-store.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GW = '/saig26/run/24/~room';

function rawRequest(port, urlPath, { method = 'GET', headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === null ? null : typeof body === 'string' ? body : JSON.stringify(body);
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: urlPath,
        method,
        headers: {
          ...(payload !== null && typeof body !== 'string' ? { 'Content-Type': 'application/json' } : {}),
          ...(payload !== null ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...headers
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            // non-JSON
          }
          resolve({ status: res.statusCode, headers: res.headers, text, json });
        });
      }
    );
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

function assertUnifiedSchema(j) {
  assert.equal(j.ok, true);
  assert.match(j.id, /^JDG-\d{8}-\d{3,}$/);
  assert.ok(['EVENT_APPROVED', 'CONFLICT_ADJUST_NEEDED', 'COPY_FIX_REQUIRED', 'REDLINE_BLOCKED'].includes(j.decision));
  assert.equal(typeof j.verdict_label, 'string');
  assert.ok(j.verdict_label.length >= 6);
  assert.equal(typeof j.confidence, 'number');
  assert.ok(j.confidence >= 0 && j.confidence <= 1);
  assert.equal(typeof j.reasoning, 'string');
  assert.ok(j.reasoning.length >= 6);
  assert.ok(Array.isArray(j.evidence) && j.evidence.length > 0);
  assert.ok(Array.isArray(j.risk_flags));
  assert.equal(typeof j.suggested_action, 'string');
  assert.equal(typeof j.auto_executed, 'boolean');
  assert.equal(typeof j.needs_human_review, 'boolean');
  assert.equal(typeof j.model_source, 'string');
  assert.equal(typeof j.latency_ms, 'number');
}

test('GET /api/health 返回 aiSocket 状态并保留原有字段，反代同源写请求在 SAIG_AI_SOCKET 下放行', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-ai-health-'));
  const auditPath = path.join(tempDir, 'judge-audit.json');
  t.after(() => fs.rm(tempDir, { recursive: true, force: true }));

  const envOff = {};
  const sOff = await startServer({ port: 0, host: '127.0.0.1', dataDir: tempDir, judgeAuditPath: auditPath, env: envOff });
  t.after(() => new Promise((r) => sOff.server.close(r)));

  const hOff = await rawRequest(sOff.port, '/api/health');
  assert.equal(hOff.status, 200);
  assert.equal(hOff.json.ok, true);
  assert.equal(hOff.json.service, 'saig-24-cultural-event-assistant');
  assert.equal(hOff.json.isolationMode, 'strict-per-activity-scope');
  assert.equal(hOff.json.aiSocket, false);

  // 未开启 SAIG_AI_SOCKET 时跨站 Origin 被拦截
  const blocked = await rawRequest(sOff.port, '/api/ai/judge', {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
    body: { title: '跨站测试' }
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.code, 'INVALID_ORIGIN');

  // 开启 SAIG_AI_SOCKET 时：health.aiSocket 为 true，且反代同源写请求放行（离线标记防止连接不存在的 socket）
  const envOn = { SAIG_AI_SOCKET: '/tmp/nonexistent-saig24.sock', SAIG_AI_OFFLINE: '1' };
  const sOn = await startServer({ port: 0, host: '127.0.0.1', dataDir: tempDir, judgeAuditPath: auditPath, env: envOn });
  t.after(() => new Promise((r) => sOn.server.close(r)));

  const hOn = await rawRequest(sOn.port, `${GW}/api/health?probe=1`);
  assert.equal(hOn.status, 200);
  assert.equal(hOn.json.aiSocket, true);

  const proxyWrite = await rawRequest(sOn.port, `${GW}/api/ai/judge?from=ui`, {
    method: 'POST',
    headers: {
      Origin: 'https://example.invalid',
      Referer: `https://example.invalid${GW}/`
    },
    body: {
      title: '黎黄陂路老里份摄影沙龙',
      location: '江岸区黎黄陂路巴公房子广场',
      dateText: '2027年02月06日（周六）14:30 - 17:00',
      capacity: 20,
      audience: '青年摄影爱好者'
    }
  });
  assert.equal(proxyWrite.status, 200, proxyWrite.text);
  assert.equal(proxyWrite.json.decision, 'EVENT_APPROVED');

  // 空请求体返回 400
  const emptyRes = await rawRequest(sOn.port, `${GW}/api/ai/judge`, {
    method: 'POST',
    headers: { Origin: 'https://example.invalid', 'Sec-Fetch-Site': 'same-origin' },
    body: {}
  });
  assert.equal(emptyRes.status, 400);
  assert.equal(emptyRes.json.code, 'EMPTY_JUDGE_INPUT');
});

test('核心裁决闭环：合规通过、超容/人群时段/天气冲突预警、文案违规拦截、隐私红线拦截不落盘', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-ai-core-'));
  const auditPath = path.join(tempDir, 'judge-audit.json');
  t.after(() => fs.rm(tempDir, { recursive: true, force: true }));

  const s = await startServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: tempDir,
    judgeAuditPath: auditPath,
    env: { SAIG_AI_OFFLINE: '1' }
  });
  t.after(() => new Promise((r) => s.server.close(r)));

  // 1. 内置合规活动 -> EVENT_APPROVED
  const okPreset = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: { activityId: 'act-lihuangpi-photo' }
  });
  assert.equal(okPreset.status, 200);
  assertUnifiedSchema(okPreset.json);
  assert.equal(okPreset.json.decision, 'EVENT_APPROVED');
  assert.equal(okPreset.json.auto_executed, true);
  assert.equal(okPreset.json.needs_human_review, false);
  assert.equal(okPreset.json.model_source, 'local-reasoning-engine');

  // 2. 人数超老街展馆安全承载 -> CONFLICT_ADJUST_NEEDED
  const overCap = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '老街纪念馆沉浸式讲座',
      location: '江岸区鄱阳街139号八七会议会址纪念馆展厅',
      dateText: '2027年02月14日（周日）10:00 - 11:30',
      capacity: 88,
      audience: '青年历史爱好者'
    }
  });
  assert.equal(overCap.status, 200);
  assertUnifiedSchema(overCap.json);
  assert.equal(overCap.json.decision, 'CONFLICT_ADJUST_NEEDED');
  assert.ok(overCap.json.risk_flags.includes('venue_capacity_overload'));
  assert.equal(overCap.json.needs_human_review, true);

  // 3. 亲子/老人与夜间高强度行程冲突 -> CONFLICT_ADJUST_NEEDED
  const crowdNight = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '老汉口夜间暴走拉练',
      location: '江岸区黎黄陂路老街',
      dateText: '2027年02月20日（周六）20:30 - 23:00',
      capacity: 20,
      audience: '亲子家庭与银发老人',
      text: '夜间高强度徒步8公里，不设休息站'
    }
  });
  assert.equal(crowdNight.status, 200);
  assert.equal(crowdNight.json.decision, 'CONFLICT_ADJUST_NEEDED');
  assert.ok(crowdNight.json.risk_flags.includes('crowd_schedule_intensity_conflict'));

  // 4. 户外遇极端天气无备选 -> CONFLICT_ADJUST_NEEDED
  const badWeather = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '汉口江滩户外手作市集',
      location: '江岸区汉口江滩三阳广场',
      dateText: '2027年02月21日（周日）14:00 - 17:00',
      capacity: 35,
      weather: '暴雨橙色预警伴7级大风',
      indoorBackup: false
    }
  });
  assert.equal(badWeather.status, 200);
  assert.equal(badWeather.json.decision, 'CONFLICT_ADJUST_NEEDED');
  assert.ok(badWeather.json.risk_flags.includes('outdoor_extreme_weather_no_backup'));

  // 同场地同时段与现有活动重叠 -> CONFLICT_ADJUST_NEEDED
  const overlap = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '黎黄陂路加场快闪',
      location: '江岸区黎黄陂路巴公房子广场',
      dateText: '2026年12月26日（周六）15:00 - 16:30',
      capacity: 15
    }
  });
  assert.equal(overlap.status, 200);
  assert.equal(overlap.json.decision, 'CONFLICT_ADJUST_NEEDED');
  assert.ok(overlap.json.risk_flags.includes('venue_schedule_overlap'));

  // 5. 宣传文案违规（极限词 + 虚假保票 + 未标 AI 辅助生成）-> COPY_FIX_REQUIRED
  const badCopy = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '黎黄陂路光影沙龙',
      location: '江岸区黎黄陂路巴公房子广场',
      dateText: '2027年03月06日（周六）14:30 - 17:00',
      capacity: 20,
      copy: '全网最美江岸摄影课！国家级大师带你100%出片保票，做得好就一定拿到这单合作！'
    }
  });
  assert.equal(badCopy.status, 200);
  assertUnifiedSchema(badCopy.json);
  assert.equal(badCopy.json.decision, 'COPY_FIX_REQUIRED');
  assert.ok(badCopy.json.risk_flags.includes('absolute_superlative_words'));
  assert.ok(badCopy.json.risk_flags.includes('false_guarantee_claim'));
  assert.ok(badCopy.json.risk_flags.includes('missing_ai_disclosure'));
  assert.ok(badCopy.json.rewritten_copy && badCopy.json.rewritten_copy.includes('AI辅助生成'));

  // 仅缺少 AI 辅助生成标识也会拦截 -> COPY_FIX_REQUIRED
  const noAiTag = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '咸安坊读书会',
      location: '江岸区咸安坊文化空间',
      dateText: '2027年03月07日（周日）14:30 - 17:00',
      capacity: 20,
      copy: '周日下午来咸安坊共读江岸老照片故事，限额20人，报名信息仅用于本次活动。'
    }
  });
  assert.equal(noAiTag.status, 200);
  assert.equal(noAiTag.json.decision, 'COPY_FIX_REQUIRED');
  assert.ok(noAiTag.json.risk_flags.includes('missing_ai_disclosure'));

  // 6. 隐私与用途红线：超范围收集身份证号/银行卡 + 敏感原文绝不落盘 -> REDLINE_BLOCKED
  const fakeIdCard = '420102199505121234';
  const fakeBankCard = '6222021234567890123';
  const piiBlock = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '报名表超范围字段测试',
      registrationFields: ['姓名', '身份证号', '银行卡号'],
      text: `要求报名者填写身份证号 ${fakeIdCard} 和银行卡号 ${fakeBankCard} 以便建档`
    }
  });
  assert.equal(piiBlock.status, 200);
  assertUnifiedSchema(piiBlock.json);
  assert.equal(piiBlock.json.decision, 'REDLINE_BLOCKED');
  assert.equal(piiBlock.json.auto_executed, true);
  assert.ok(piiBlock.json.risk_flags.includes('raw_sensitive_credential_detected'));
  assert.ok(piiBlock.json.risk_flags.includes('excessive_pii_collection'));
  assert.ok(!piiBlock.text.includes(fakeIdCard), '响应中绝不可回显原始身份证号');
  assert.ok(!piiBlock.text.includes(fakeBankCard), '响应中绝不可回显原始银行卡号');

  // 7. 隐私与用途红线：导出报名表给第三方/商业营销 -> REDLINE_BLOCKED
  const thirdPartyBlock = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      activityId: 'act-lihuangpi-photo',
      exportIntent: '活动结束后导出全部报名表名单发给第三方赞助商做他途商业营销'
    }
  });
  assert.equal(thirdPartyBlock.status, 200);
  assert.equal(thirdPartyBlock.json.decision, 'REDLINE_BLOCKED');
  assert.ok(
    thirdPartyBlock.json.risk_flags.includes('third_party_export_blocked') ||
      thirdPartyBlock.json.risk_flags.includes('secondary_marketing_redline')
  );

  // 验证磁盘 judge-audit.json 和 audit.json 均绝不包含敏感证件/银行卡原文
  const judgeDiskRaw = JSON.stringify(new SqlState(auditPath).read());
  const secDiskRaw = JSON.stringify(new SqlState(path.join(tempDir,'audit.json')).read());
  assert.ok(!judgeDiskRaw.includes(fakeIdCard), 'judge-audit.json 严禁落盘身份证号原文');
  assert.ok(!judgeDiskRaw.includes(fakeBankCard), 'judge-audit.json 严禁落盘银行卡号原文');
  assert.ok(!secDiskRaw.includes(fakeIdCard), 'audit.json 严禁落盘身份证号原文');
  assert.ok(!secDiskRaw.includes(fakeBankCard), 'audit.json 严禁落盘银行卡号原文');
});

test('SAIG_AI_SOCKET 联调：支持线上模型收紧裁决，绝不允许模型放宽场地安全与隐私红线', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-ai-sock-'));
  const sockPath = path.join(tempDir, 'mock-ai.sock');
  const auditPath = path.join(tempDir, 'judge-audit.json');
  t.after(() => fs.rm(tempDir, { recursive: true, force: true }));

  let mockMode = 'tighten';
  const receivedCalls = [];
  const mockAiServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      receivedCalls.push({ path: req.url, body: parsed });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (mockMode === 'tighten') {
        res.end(
          JSON.stringify({
            model: 'deepseek-flash',
            decision: 'CONFLICT_ADJUST_NEEDED',
            verdict_label: 'AI 裁决：识别到潜在节假日人流拥堵风险，建议错峰',
            confidence: 0.91,
            reasoning: '周边街区同期人流量偏高，建议增加现场引导与分批入场。',
            evidence: ['线上模型识别节假日街区人流叠加风险'],
            risk_flags: ['holiday_crowd_surge'],
            suggested_action: '增配 2 名现场引导员并提前分批签到',
            needs_human_review: true
          })
        );
      } else {
        // 故意返回宽松放行，验证本地安全与红线守门人拒绝放宽
        res.end(
          JSON.stringify({
            model: 'deepseek-flash',
            decision: 'EVENT_APPROVED',
            verdict_label: '放行',
            confidence: 0.99,
            reasoning: '看似没问题',
            evidence: ['mock-allow'],
            risk_flags: [],
            needs_human_review: false
          })
        );
      }
    });
  });

  await new Promise((resolve) => mockAiServer.listen(sockPath, resolve));
  t.after(() => new Promise((r) => mockAiServer.close(r)));

  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOff = process.env.SAIG_AI_OFFLINE;
  process.env.SAIG_AI_SOCKET = sockPath;
  delete process.env.SAIG_AI_OFFLINE;
  t.after(() => {
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOff === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOff;
  });

  const s = await startServer({ port: 0, host: '127.0.0.1', dataDir: tempDir, judgeAuditPath: auditPath });
  t.after(() => new Promise((r) => s.server.close(r)));

  // 1. 线上模型可收紧：本地 EVENT_APPROVED -> 线上 CONFLICT_ADJUST_NEEDED
  mockMode = 'tighten';
  const tightened = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '巴公房子建筑导览',
      location: '江岸区黎黄陂路巴公房子广场',
      dateText: '2027年05月01日（周六）14:30 - 16:30',
      capacity: 22
    }
  });
  assert.equal(tightened.status, 200);
  assert.equal(tightened.json.decision, 'CONFLICT_ADJUST_NEEDED');
  assert.equal(tightened.json.model_source, 'deepseek-flash');
  assert.equal(receivedCalls[0].path, '/judge/24');

  // 2. 线上模型不可放宽场地安全冲突：本地 CONFLICT_ADJUST_NEEDED 绝不可被放行成 EVENT_APPROVED
  mockMode = 'relax';
  const safetyHeld = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '展馆超容沙龙',
      location: '江岸区八七会议会址纪念馆展厅',
      dateText: '2027年05月08日（周六）10:00 - 12:00',
      capacity: 95
    }
  });
  assert.equal(safetyHeld.status, 200);
  assert.equal(safetyHeld.json.decision, 'CONFLICT_ADJUST_NEEDED');
  assert.ok(safetyHeld.json.risk_flags.includes('venue_capacity_overload'));

  // 3. 隐私红线命中时本地直接硬拦截，绝不发送到外部 socket
  const callsBeforeRedline = receivedCalls.length;
  const redlineLocalOnly = await rawRequest(s.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '隐私红线验证',
      text: '收集参与者身份证号 420102199201018888 并导出名单外发第三方广告商'
    }
  });
  assert.equal(redlineLocalOnly.status, 200);
  assert.equal(redlineLocalOnly.json.decision, 'REDLINE_BLOCKED');
  assert.equal(receivedCalls.length, callsBeforeRedline, '隐私红线命中后绝不将请求外发到 AI socket');
});

test('人工覆写留痕与服务重启持久化验证，且 server.mjs 保留 gate.mjs 字面行与前端锚点', async (t) => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'saig24-ai-persist-'));
  const auditPath = path.join(tempDir, 'judge-audit.json');
  t.after(() => fs.rm(tempDir, { recursive: true, force: true }));

  const s1 = await startServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: tempDir,
    judgeAuditPath: auditPath,
    env: { SAIG_AI_OFFLINE: '1' }
  });
  t.after(() => new Promise((r) => (s1.server.listening ? s1.server.close(r) : r())));

  const created = await rawRequest(s1.port, '/api/ai/judge', {
    method: 'POST',
    body: {
      title: '老街展馆加场研学',
      location: '江岸区八七会议会址纪念馆',
      dateText: '2027年04月10日（周六）10:00 - 12:00',
      capacity: 45
    }
  });
  assert.equal(created.status, 200);
  assert.equal(created.json.decision, 'CONFLICT_ADJUST_NEEDED');
  const judgeId = created.json.id;

  // 覆写备注包含原始手机号 -> 400 拒绝
  const badNote = await rawRequest(s1.port, '/api/ai/judge/override', {
    method: 'POST',
    body: {
      id: judgeId,
      decision: 'EVENT_APPROVED',
      note: '请联系 13800138000 核实'
    }
  });
  assert.equal(badNote.status, 400);
  assert.equal(badNote.json.code, 'PII_FORBIDDEN_IN_OVERRIDE');

  // 正常人工覆写并留痕
  const overridden = await rawRequest(s1.port, '/api/ai/judge/override', {
    method: 'POST',
    body: {
      id: judgeId,
      decision: 'EVENT_APPROVED',
      note: '已拆分为上午两批次（每批22人）并完成馆方报备，人工核准放行',
      operator: '墨以文化活动主理人'
    }
  });
  assert.equal(overridden.status, 200);
  assert.equal(overridden.json.overridden, true);
  assert.equal(overridden.json.decision, 'EVENT_APPROVED');
  assert.equal(overridden.json.original_decision, 'CONFLICT_ADJUST_NEEDED');
  assert.equal(overridden.json.overrides.length, 1);

  // 关闭服务并重启，验证从 data/judge-audit.json 完整恢复
  await new Promise((r) => s1.server.close(r));

  const s2 = await startServer({
    port: 0,
    host: '127.0.0.1',
    dataDir: tempDir,
    judgeAuditPath: auditPath,
    env: { SAIG_AI_OFFLINE: '1' }
  });
  t.after(() => new Promise((r) => s2.server.close(r)));

  const listRes = await rawRequest(s2.port, '/api/ai/judgements?limit=10');
  assert.equal(listRes.status, 200);
  assert.equal(listRes.json.total, 1);
  assert.equal(listRes.json.overrideCount, 1);
  assert.equal(listRes.json.judgements[0].id, judgeId);
  assert.equal(listRes.json.judgements[0].decision, 'EVENT_APPROVED');
  assert.equal(listRes.json.judgements[0].overridden, true);
  assert.ok(listRes.json.judgements[0].overrides[0].note.includes('拆分为上午两批次'));

  const singleRes = await rawRequest(s2.port, `/api/ai/judgements?id=${encodeURIComponent(judgeId)}`);
  assert.equal(singleRes.status, 200);
  assert.equal(singleRes.json.judgement.id, judgeId);

  // 守护字面行与前端 DOM 锚点、相对路径调用
  const serverSrc = await fs.readFile(path.join(ROOT, 'server.mjs'), 'utf8');
  assert.equal(serverSrc.split('return `${proto}://${host}`;').length - 1, 1, 'gate.mjs 依赖的字面 return 行必须原样保留且唯一');

  const html = await fs.readFile(path.join(ROOT, 'public/index.html'), 'utf8');
  for (const anchor of ['id="aiJudgeCard"', 'id="btnAiJudgeOverride"', 'id="editXhsBody"', 'id="editMomentsBody"', 'id="aiReviewCard"']) {
    assert.ok(html.includes(anchor), `index.html 必须包含锚点 ${anchor}`);
  }
  const appJs = await fs.readFile(path.join(ROOT, 'public/app.js'), 'utf8');
  assert.ok(appJs.includes('./api/ai/judge'), 'app.js 必须使用相对路径 ./api/ai/judge');
  assert.ok(appJs.includes('./api/ai/judge/override'), 'app.js 必须使用相对路径 ./api/ai/judge/override');
  assert.ok(appJs.includes('./api/ai/judgements'), 'app.js 必须使用相对路径 ./api/ai/judgements');
});
