import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startTestServer, jsonReq } from './http.mjs';
import { validateCopyCompliance } from '../src/compliance.mjs';

test('SAIG #21 共享工作网关 POST /work/21 个性化老客回访/生日/唤醒生成、合规拦截与未经同意红线守护', async (t) => {
  const saved = {
    SAIG_AI_SOCKET: process.env.SAIG_AI_SOCKET,
    SAIG_AI_WORK_URL: process.env.SAIG_AI_WORK_URL,
    SAIG_AI_OFFLINE: process.env.SAIG_AI_OFFLINE
  };
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_WORK_URL;
  delete process.env.SAIG_AI_OFFLINE;

  const env = await startTestServer();
  let mode = 'compliant';
  const seen = [];

  const mockWork = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seen.push({ url: req.url, body });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    const inp = body.input || {};
    if (mode === 'violate') {
      res.end(JSON.stringify({
        ok: true,
        model: 'deepseek-flash',
        action: body.action,
        data: {
          message: '武汉最正宗全城第一的养胃炸酱面，今天回来吃好评返现10元免单！',
          strategy: '强推极限词促销'
        }
      }));
      return;
    }

    res.end(JSON.stringify({
      ok: true,
      model: 'deepseek-flash',
      action: body.action,
      data: {
        message: `${inp.nickname}您好，这阵子转凉啦，惦记着您平时偏爱${inp.favoriteDish}（${inp.tasteNote || '按您常吃的口味'}），店里每天现煮现拌，午晚饭点路过欢迎回来热乎吃一碗，回TD可退订`,
        strategy: `针对沉睡 ${inp.daysSinceLastVisit ?? 30} 天的偏好老客，以熟悉菜品温和唤醒一次并搭配合理满减券。`,
        couponAdvice: '满 25 减 5 老客回馈券（毛利可控）',
        toneNote: '武汉街坊温和熟客问候'
      }
    }));
  });

  await new Promise((resolve) => mockWork.listen(0, '127.0.0.1', resolve));
  process.env.SAIG_AI_WORK_URL = `http://127.0.0.1:${mockWork.address().port}`;

  t.after(async () => {
    await new Promise((resolve) => mockWork.close(resolve));
    await env.close();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  // 1. 自由输入老客偏好与沉睡周期 -> 触发 POST /work/21 返回动态个性化回访语与唤醒策略
  const r1 = await jsonReq(env.baseUrl, '/api/reminders/draft', {
    method: 'POST',
    body: {
      nickname: '胡婆婆',
      favoriteDish: '清汤小葱细面',
      tasteNote: '免辣少盐加个溏心蛋',
      daysSinceLastVisit: 35,
      scene: 'wakeup'
    }
  });
  assert.equal(r1.status, 200);
  assert.equal(r1.data.ok, true);
  assert.equal(r1.data.usedAi, true);
  assert.equal(r1.data.model_source, 'deepseek-flash');
  assert.match(r1.data.message, /胡婆婆/);
  assert.match(r1.data.message, /清汤小葱细面/);
  assert.equal(validateCopyCompliance(r1.data.message).ok, true);
  assert.equal(seen[0].url, '/work/21');
  assert.equal(seen[0].body.action, 'dormant_wakeup');
  assert.equal(seen[0].body.consent, true);

  // 2. 使用 useAi: true 给已授权老客 M1003 发送 -> 触发 AI 生成并 201 成功送达
  const sendOk = await jsonReq(env.baseUrl, '/api/reminders/send', {
    method: 'POST',
    body: { memberId: 'M1003', useAi: true }
  });
  assert.equal(sendOk.status, 201);
  assert.equal(sendOk.data.aiMeta?.usedAi, true);
  assert.equal(sendOk.data.aiMeta?.model_source, 'deepseek-flash');
  assert.equal(validateCopyCompliance(sendOk.data.reminder.content).ok, true);

  // 3. 严守未经同意不发消息红线：对已退订老客 M1034 即使传 useAi: true 也必须 403 硬拦截且不外发
  const callsBeforeBlock = seen.length;
  const blockedSend = await jsonReq(env.baseUrl, '/api/reminders/send', {
    method: 'POST',
    body: { memberId: 'M1034', useAi: true }
  });
  assert.equal(blockedSend.status, 403);
  assert.equal(blockedSend.data.code, 'MEMBER_UNSUBSCRIBED');
  assert.equal(seen.length, callsBeforeBlock, '未经同意/已退订顾客不得触发 AI 发送外呼');

  // 4. 若 AI 返回极限词/功效词/返现违规文案，必须被合规校验器拦截并平滑回退本地合规引擎
  mode = 'violate';
  const rGuarded = await jsonReq(env.baseUrl, '/api/reminders/draft', {
    method: 'POST',
    body: { memberId: 'M1003', scene: 'birthday' }
  });
  assert.equal(rGuarded.status, 200);
  assert.equal(rGuarded.data.usedAi, false);
  assert.equal(rGuarded.data.model_source, 'local-copy-engine');
  assert.equal(validateCopyCompliance(rGuarded.data.message).ok, true);
  assert.doesNotMatch(rGuarded.data.message, /最正宗|第一|养胃|返现|免单/);

  // 5. 离线模式平滑回退本地引擎
  process.env.SAIG_AI_OFFLINE = '1';
  const rOff = await jsonReq(env.baseUrl, '/api/reminders/draft', {
    method: 'POST',
    body: { memberId: 'M1003', scene: 'wakeup' }
  });
  assert.equal(rOff.status, 200);
  assert.equal(rOff.data.usedAi, false);
  assert.equal(rOff.data.model_source, 'local-copy-engine');
  assert.equal(validateCopyCompliance(rOff.data.message).ok, true);
});

test('P0-4 / P0-8 回归：#21 前端渲染 strategy/couponAdvice/toneNote/modelSource，裁决红线不含身份证号', async () => {
  const fs = await import('node:fs');
  const simpleJs = fs.readFileSync(new URL('../public/agent-simple.js', import.meta.url), 'utf8');
  const judgeSrc = fs.readFileSync(new URL('../lib/ai-judge.mjs', import.meta.url), 'utf8');

  for (const key of ['dm.strategy', 'dm.couponAdvice', 'dm.toneNote', 'dm.modelSource']) {
    assert.ok(simpleJs.includes(key), `agent-simple.js 应渲染 ${key}`);
  }
  const redlinesBlock = judgeSrc.match(/redlines:\s*\[[\s\S]*?\]/)?.[0] || '';
  assert.ok(redlinesBlock.length > 0);
  assert.doesNotMatch(redlinesBlock, /身份证号|身份证|证件号|微信号/);
});
