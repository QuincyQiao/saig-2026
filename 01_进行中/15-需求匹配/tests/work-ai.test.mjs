import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startServer } from './helpers.mjs';

function startMockWorkAI(handler) {
  return new Promise((resolve) => {
    const received = [];
    const srv = http.createServer((req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        let body = {};
        try { body = JSON.parse(raw); } catch {}
        received.push({ method: req.method, path: req.url, body });
        const out = handler(req, body);
        const status = out.status || 200;
        const payload = JSON.stringify(out.json ?? {});
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(payload);
      });
    });
    srv.listen(0, '127.0.0.1', () => {
      const url = `http://127.0.0.1:${srv.address().port}`;
      resolve({
        url,
        received,
        close: () => new Promise((r) => srv.close(r))
      });
    });
  });
}

test('Work AI 集成：POST /api/ai/parse-request、/api/requests、/api/dispatch-round 直连 /work/15 采用动态结果，离线/异常平滑回退', async () => {
  const prevUrl = process.env.SAIG_AI_WORK_URL;
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_OFFLINE;

  const mock = await startMockWorkAI((req, body) => {
    if (body.action === 'parse_and_match' || body.action === 'parse_request') {
      const text = String(body.input?.text || '');
      if (text.includes('3D打印机')) {
        return {
          status: 200,
          json: {
            ok: true,
            model: 'deepseek-flash',
            action: body.action,
            data: {
              normalizedText: '15:00-16:30创客楼3D打印机堵头报错求排查，愿出18虚拟积分',
              category: 'tech',
              skills: ['设备排障', '硬件调试'],
              building: 'CKL',
              start: '15:00',
              end: '16:30',
              points: 18,
              urgency: 'high',
              summary: '创客楼3D打印机堵头排障求助',
              candidateReasons: {
                VS05: '椰椰豚擅长设备维修与排障，下午刚好在东区有空，步行到创客楼最快。',
                VS18: '蓝莓豚熟悉硬件排查，下午3点后空闲时段完全覆盖本次调试。'
              }
            }
          }
        };
      }
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: body.action,
          data: {
            normalizedText: text,
            category: 'move',
            skills: ['搬运协助'],
            building: 'YS3',
            start: '16:30',
            end: '17:30',
            points: 12,
            urgency: 'normal',
            summary: '云杉苑搬运纸箱求助',
            candidateReasons: {}
          }
        }
      };
    }
    if (body.action === 'match_reasons') {
      const cands = body.context?.candidates || [];
      const candidateReasons = {};
      for (const c of cands) {
        candidateReasons[c.studentId] = `【AI定制】${c.name}与本次3D打印机排障高度契合，时段合适且信用可靠。`;
      }
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: 'match_reasons',
          data: { candidateReasons }
        }
      };
    }
    return { status: 502, json: {} };
  });

  const s = await startServer();
  try {
    process.env.SAIG_AI_WORK_URL = mock.url;

    // 1. 自由口语 parse-request 直连 /work/15
    const pr = await s.call('POST', '/api/ai/parse-request', {
      text: '创客楼那台3D打印机下午三点堵头老报错，谁懂硬件帮看看，给18积分'
    });
    assert.equal(pr.status, 200);
    assert.equal(pr.json.ok, true);
    assert.equal(pr.json.aiModel, 'deepseek-flash');
    assert.equal(pr.json.aiMode, 'deepseek-flash');
    assert.equal(pr.json.parsed.category, 'tech');
    assert.equal(pr.json.parsed.building, 'CKL');
    assert.equal(pr.json.parsed.points, 18);
    assert.deepEqual(pr.json.parsed.skills, ['设备排障', '硬件调试']);
    assert.equal(mock.received[0].path, '/work/15');
    assert.equal(mock.received[0].body.consent, true);
    assert.ok(Array.isArray(mock.received[0].body.context.candidatePool));
    assert.ok(mock.received[0].body.context.candidatePool.length >= 20);

    // 2. 红线内容绝不发给 /work/15
    const beforeCount = mock.received.length;
    const blocked = await s.call('POST', '/api/ai/parse-request', {
      text: '我叫李明，电话13812345678，帮我修打印机给20元'
    });
    assert.equal(blocked.status, 200);
    assert.equal(blocked.json.blocked, true);
    assert.equal(mock.received.length, beforeCount, '红线拦截请求不得外发大模型');

    // 3. 发单 + 派单直连 /work/15，采用动态分类与个性化匹配理由
    const created = await s.call('POST', '/api/requests', {
      text: '创客楼3D打印机堵头报错求懂行同学帮忙看看'
    });
    assert.equal(created.status, 200);
    assert.equal(created.json.aiMode, 'deepseek-flash');
    assert.equal(created.json.request.category, 'tech');
    assert.equal(created.json.request.building, 'CKL');
    assert.equal(created.json.request.points, 10,'没有明示积分时只用页面公示的默认值，模型无权替人增加出价');

    const dispatched = await s.call('POST', '/api/dispatch-round', { requestId: created.json.request.id });
    assert.equal(dispatched.status, 200);
    assert.equal(dispatched.json.aiMode, 'deepseek-flash');
    assert.ok(dispatched.json.round.candidates.length >= 1 && dispatched.json.round.candidates.length <= 3);
    assert.match(dispatched.json.round.candidates[0].reasonText, /【AI定制】/);

    // 4. 异常/离线平滑回退本地规则，且非预设求助仍准确分类
    delete process.env.SAIG_AI_WORK_URL;
    const offlineMove = await s.call('POST', '/api/ai/parse-request', {
      text: '下午4点半在云杉苑3栋帮忙搬运两个大纸箱，12积分'
    });
    assert.equal(offlineMove.status, 200);
    assert.equal(offlineMove.json.aiMode, 'local-fallback');
    assert.equal(offlineMove.json.aiModel, 'local-fallback');
    assert.equal(offlineMove.json.parsed.category, 'move');
    assert.equal(offlineMove.json.parsed.building, 'YS3');
    assert.equal(offlineMove.json.parsed.points, 12);

    const offlineDocs = await s.call('POST', '/api/ai/parse-request', {
      text: '帮我带资料去一号教学楼，10积分'
    });
    assert.equal(offlineDocs.status, 200);
    assert.equal(offlineDocs.json.aiMode, 'local-fallback');
    assert.equal(offlineDocs.json.parsed.category, 'print');
    assert.equal(offlineDocs.json.parsed.building, 'JX1');
  } finally {
    await s.close();
    await mock.close();
    if (prevUrl === undefined) delete process.env.SAIG_AI_WORK_URL;
    else process.env.SAIG_AI_WORK_URL = prevUrl;
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});

test('P0-7 回归：不传写死积分时正确解析 25 积分，且前端展示 skills/urgency/aiSummary/aiModel', async () => {
  const fs = await import('node:fs');
  const html = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const appJs = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

  assert.doesNotMatch(html, /id="reqPts"[^>]*value="10"/, '积分输入框不得写死 value="10"');
  assert.match(html, /id="reqPts"[^>]*value=""[^>]*placeholder="[^"]*AI[^"]*10"/);
  for (const field of ['r.skills', 'r.urgency', 'r.aiSummary', 'r.aiModel']) {
    assert.ok(appJs.includes(field), `前端 app.js 应渲染 ${field}`);
  }

  const prevUrl = process.env.SAIG_AI_WORK_URL;
  const prevSock = process.env.SAIG_AI_SOCKET;
  const prevOffline = process.env.SAIG_AI_OFFLINE;
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_OFFLINE;

  const mock = await startMockWorkAI((req, body) => {
    if (req.url === '/work/15' && (body.action === 'parse_request' || body.action === 'parse_and_match')) {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          data: {
            category: 'tech',
            building: 'MH4',
            start: '10:00',
            end: '11:00',
            points: 25,
            skills: ['网络排障', '路由器调试'],
            urgency: 'high',
            summary: '薄荷苑4栋急需排查宿舍 WiFi，愿付 25 虚拟积分'
          }
        }
      };
    }
    return { status: 404, json: { error: 'not found' } };
  });

  process.env.SAIG_AI_WORK_URL = mock.url;
  const s = await startServer();
  try {
    const res = await s.call('POST', '/api/requests', {
      text: '上午10点帮我修一下薄荷苑4栋宿舍WiFi，愿付 25 积分'
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.request.points, 25);
    assert.deepEqual(res.json.request.skills, ['网络排障', '路由器调试']);
    assert.equal(res.json.request.urgency, 'high');
    assert.match(res.json.request.aiSummary, /25 虚拟积分/);
    assert.equal(res.json.request.aiModel, 'deepseek-flash');

    // 离线不传 points 时同样从口语正确解析 25 积分而非写死 10
    delete process.env.SAIG_AI_WORK_URL;
    const offRes = await s.call('POST', '/api/requests', {
      text: '中午帮我从薄荷食堂带份面到薄荷苑4栋，愿付 25 积分'
    });
    assert.equal(offRes.status, 200);
    assert.equal(offRes.json.request.points, 25);
  } finally {
    await s.close();
    await mock.close();
    if (prevUrl === undefined) delete process.env.SAIG_AI_WORK_URL;
    else process.env.SAIG_AI_WORK_URL = prevUrl;
    if (prevSock === undefined) delete process.env.SAIG_AI_SOCKET;
    else process.env.SAIG_AI_SOCKET = prevSock;
    if (prevOffline === undefined) delete process.env.SAIG_AI_OFFLINE;
    else process.env.SAIG_AI_OFFLINE = prevOffline;
  }
});
