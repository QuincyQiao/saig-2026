import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startServer, login, authed, MANAGER, CREW, OTHER_MANAGER } from './helpers.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

test('双端入口静态资源：split.html、qr.js、纯入口二维码 /api/qr.svg（零 token）', async (t) => {
  const s = await startServer();
  t.after(() => s.close());

  for (const p of ['/split.html', '/split.js', '/qr.js']) {
    const r = await fetch(s.base + p);
    assert.equal(r.status, 200, p);
  }
  const splitHtml = await (await fetch(s.base + '/split.html')).text();
  assert.match(splitHtml, /\?portal=crew&embed=1/);
  assert.match(splitHtml, /\?portal=manager&embed=1/);

  const appJs = fs.readFileSync(root + 'public/app.js', 'utf8');
  assert.match(appJs, /fn-auth-crew/);
  assert.match(appJs, /fn-auth-manager/);

  const qrRes = await fetch(`${s.base}/api/qr.svg?portal=crew`);
  assert.equal(qrRes.status, 200);
  assert.match(qrRes.headers.get('content-type') || '', /image\/svg\+xml/);
  const svg = await qrRes.text();
  assert.match(svg, /^<svg[^>]+http:\/\/www\.w3\.org\/2000\/svg/);
  assert.doesNotMatch(svg, /token|key|sig|auth|share/i);
});

test('整改工单持久化与闭环：经理下发整改 → 师傅实时获取并重拍合格自动结案', async (t) => {
  const s = await startServer();
  t.after(() => s.close());

  const mgr = authed(s.base, (await login(s.base, MANAGER)).token);
  const crew = authed(s.base, (await login(s.base, CREW)).token);
  const other = authed(s.base, (await login(s.base, OTHER_MANAGER)).token);

  // 未鉴权与跨项目访问 reworks 一律 403
  assert.equal((await fetch(`${s.base}/api/projects/P28-JA/reworks`)).status, 403);
  assert.equal((await other('/api/projects/P28-JA/reworks')).status, 403);

  // 经理对 M03 下发 P0 结构化整改单
  const rv = await mgr('/api/projects/P28-JA/points/M03/review', {
    method: 'POST',
    body: { action: 'rework', hazardLevel: 'P0', note: '横幅倾斜超差且桁架配重不足，立即调平加固' },
  });
  assert.equal(rv.status, 200);

  // 师傅端拉取待整改工单，且响应不含照片直链或外链
  const rwRes = await crew('/api/projects/P28-JA/reworks');
  assert.equal(rwRes.status, 200);
  const m03 = rwRes.body.reworks.find((x) => x.pointId === 'M03');
  assert.ok(m03, '师傅端应可见 M03 待整改工单');
  assert.equal(m03.hazardLevel, 'P0');
  assert.match(m03.reason, /立即调平加固/);
  assert.doesNotMatch(JSON.stringify(rwRes.body), /https?:\/\/|\/api\/photos\/|data:image\//i);

  // 师傅按要求重拍 M03 合格提交 → M03 工单自动结案
  const ci = await crew('/api/projects/P28-JA/checkins', {
    method: 'POST',
    body: { pointId: 'M03', simulate: 'ok', remark: '已调平并补足配重' },
  });
  assert.equal(ci.status, 201);
  assert.equal(ci.body.status, 'done');

  const rwAfter = await crew('/api/projects/P28-JA/reworks');
  assert.ok(!rwAfter.body.reworks.some((x) => x.pointId === 'M03'), 'M03 合格重拍后工单应自动关闭');
});

test('显式区分 AI 初审合格与现场负责人安全验收签认（signedOff）', async (t) => {
  const s = await startServer();
  t.after(() => s.close());

  const mgr = authed(s.base, (await login(s.base, MANAGER)).token);
  const crew = authed(s.base, (await login(s.base, CREW)).token);

  // 师傅打卡 S05 合格：status === 'done'（兼容旧断言），但 signedOff 为 false
  const ci = await crew('/api/projects/P28-JA/checkins', {
    method: 'POST',
    body: { pointId: 'S05', simulate: 'ok' },
  });
  assert.equal(ci.status, 201);
  assert.equal(ci.body.status, 'done');

  const beforeSign = await mgr('/api/projects/P28-JA/points/S05');
  assert.equal(beforeSign.body.status, 'done');
  assert.equal(beforeSign.body.signedOff, false);

  // 师傅无权替代负责人签认
  const crewSign = await crew('/api/projects/P28-JA/points/S05/signoff', { method: 'POST', body: {} });
  assert.equal(crewSign.status, 403);

  // 负责人实地人工签认
  const mgrSign = await mgr('/api/projects/P28-JA/points/S05/signoff', {
    method: 'POST',
    body: { note: '现场核验结构电气安全合格，予以签认' },
  });
  assert.equal(mgrSign.status, 200);
  assert.equal(mgrSign.body.signedOff, true);

  const afterSign = await mgr('/api/projects/P28-JA/points/S05');
  assert.equal(afterSign.body.status, 'done');
  assert.equal(afterSign.body.signedOff, true);
  assert.equal(afterSign.body.signoff.by, 'PM-01');
});

test('SSE /api/projects/:pid/events 仅推送轻量事件 {type, pointId, at}，且 /import-plan 仅经理可用并保持 20 点位', async (t) => {
  const s = await startServer();
  t.after(() => s.close());

  const mgrToken = (await login(s.base, MANAGER)).token;
  const crewToken = (await login(s.base, CREW)).token;
  const mgr = authed(s.base, mgrToken);
  const crew = authed(s.base, crewToken);

  // 建立 SSE 连接（凭证放 Header，URL 零 token）
  const ctrl = new AbortController();
  const sseRes = await fetch(`${s.base}/api/projects/P28-JA/events`, {
    headers: { Authorization: `Bearer ${crewToken}` },
    signal: ctrl.signal,
  });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);
  const reader = sseRes.body.getReader();
  t.after(async () => {
    ctrl.abort();
    try { await reader.cancel(); } catch {}
    s.server?.closeAllConnections?.();
  });
  const dec = new TextDecoder();

  const readUntil = async (needle) => {
    let acc = '';
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      const left = Math.max(10, deadline - Date.now());
      const chunk = await Promise.race([
        reader.read(),
        new Promise((r) => setTimeout(() => r({ value: undefined, done: true }), left)),
      ]);
      if (chunk.done) break;
      acc += dec.decode(chunk.value, { stream: true });
      if (acc.includes(needle)) return acc;
    }
    return acc;
  };

  const helloChunk = await readUntil('event: hello');
  assert.match(helloChunk, /"type":"hello"/);

  // 经理下发整改触发 SSE 推送
  await mgr('/api/projects/P28-JA/points/G03/review', {
    method: 'POST',
    body: { action: 'rework', hazardLevel: 'P1', note: '主色偏红请更换画面' },
  });
  const evChunk = await readUntil('"pointId":"G03"');
  const dataLine = evChunk.split('\n').find((l) => l.startsWith('data:') && l.includes('"G03"'));
  assert.ok(dataLine, 'SSE 应收到 G03 更新事件');
  const parsed = JSON.parse(dataLine.slice(5).trim());
  assert.deepEqual(Object.keys(parsed).sort(), ['at', 'pointId', 'type']);
  assert.equal(parsed.type, 'rework');
  assert.equal(parsed.pointId, 'G03');

  // 上游 #26/#27 交接单导入：师傅 403，经理 200，且 POINTS 仍严格为 20 个
  const samplePlan = {
    source: 'saig26-26',
    projectName: '冬日市集上游布置单',
    site: '江岸区广场',
    powerSummary: '总功率 18.5 kW',
    points: [
      { id: 'P-01', zone: '主舞台区', name: '主舞台背景桁架', size: '8m×4m×1套', materials: ['桁架', '喷绘'], crew: 'TB-01' },
      { id: 'P-02', zone: '导视牌区', name: '入口立牌指引', size: '0.8m×2m×2块', materials: ['KT板'], crew: 'TB-04' },
    ],
  };
  assert.equal((await crew('/api/projects/P28-JA/import-plan', { method: 'POST', body: samplePlan })).status, 403);
  const imp = await mgr('/api/projects/P28-JA/import-plan', { method: 'POST', body: samplePlan });
  assert.equal(imp.status, 200);
  assert.equal(imp.body.importedPlan.itemCount, 2);
  assert.equal(imp.body.progress.rows.length, 20);
  assert.equal((await mgr('/api/projects/P28-JA/points')).body.points.length, 20);
});
