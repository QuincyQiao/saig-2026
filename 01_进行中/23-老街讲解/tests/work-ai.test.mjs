import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../server.mjs';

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
        received.push({ method: req.method, path: req.url, body, rawBytes: Buffer.byteLength(raw) });
        const out = handler(req, body);
        res.writeHead(out.status || 200, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(out.json ?? {}));
      });
    });
    srv.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${srv.address().port}`,
        received,
        close: () => new Promise((r) => {
          srv.close(r);
          srv.closeAllConnections?.();
        })
      });
    });
  });
}

test('Work AI 集成：/api/ask 直连 /work/23 回答自由跨建筑中英文提问、验证真实出处与如实拒答，并离线平滑回退', async () => {
  let failMode = false;
  const mock = await startMockWorkAI((req, body) => {
    if (failMode) return { status: 502, json: {} };
    const q = String(body.input?.question || '');
    if (q.includes('乾隆') || q.includes('外星')) {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: 'heritage_qa',
          data: {
            unverified: true,
            guardReason: 'not_in_verified_archive',
            answer: '当前史料库未收录该信息，暂不编造。如果您对江岸老街感兴趣，可以了解已收录的巴公房子、江汉关博物馆或咸安坊。',
            buildingIds: [],
            sourceIds: [],
            followUps: ['巴公房子是谁建的？', '咸安坊有什么建筑特点？']
          }
        }
      };
    }
    if (body.input?.lang === 'en') {
      return {
        status: 200,
        json: {
          ok: true,
          model: 'deepseek-flash',
          action: 'heritage_qa',
          data: {
            unverified: false,
            answer: 'For a relaxed free stroll, you can compare Bagong House (1901–1910, triangular red-brick Russian-style apartments) [SRC-02] [G-01] with nearby Xian’an Fang (built from 1915, brick-and-timber Shikumen lifen houses) [SRC-02] [G-04].',
            buildingIds: ['bagong', 'xianan'],
            sourceIds: ['SRC-02', 'G-01', 'G-04'],
            followUps: ['How do I reach Bagong House by metro?']
          }
        }
      };
    }
    return {
      status: 200,
      json: {
        ok: true,
        model: 'deepseek-flash',
        action: 'heritage_qa',
        data: {
          unverified: false,
          answer: '带长辈悠闲逛江岸老街，建议把巴公房子和咸安坊放在一起看：巴公房子1901年始建、1910年建成，是三角形红砖俄式公寓 [SRC-02] [G-01]；咸安坊始建于1915年，是典型的砖木结构石库门里份建筑群 [SRC-02] [G-04]，两处外观游览均免费。',
          buildingIds: ['bagong', 'xianan'],
          sourceIds: ['SRC-02', 'G-01', 'G-04'],
          followUps: ['巴公房子附近还能步行逛哪些老建筑？', '坐地铁怎么去咸安坊？']
        }
      }
    };
  });

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'laojie-workai-'));
  const envOnline = { SAIG_AI_WORK_URL: mock.url };
  const srvOnline = createServer({ env: envOnline, dataDir });
  await new Promise((r) => srvOnline.listen(0, '127.0.0.1', r));
  const baseOnline = `http://127.0.0.1:${srvOnline.address().port}`;

  const srvOffline = createServer({ env: {}, dataDir });
  await new Promise((r) => srvOffline.listen(0, '127.0.0.1', r));
  const baseOffline = `http://127.0.0.1:${srvOffline.address().port}`;

  try {
    // 1. 自由跨建筑中文口语提问（原死板正则必然拒答）-> 通过 /work/23 流畅解答并附带真实出处
    const r1 = await fetch(`${baseOnline}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '带爸妈慢慢逛老街，巴公房子和咸安坊有什么不一样的看点呀？' })
    }).then((r) => r.json());
    assert.equal(r1.ok, true);
    assert.equal(r1.unverified, false);
    assert.equal(r1.model_source, 'deepseek-flash');
    assert.match(r1.answer, /巴公房子.*咸安坊/);
    assert.equal(r1.matchedBuildings.length, 2);
    assert.ok(r1.sources.length >= 2);
    assert.deepEqual(r1.citations, r1.sources);
    assert.equal(mock.received[0].path, '/work/23');
    assert.equal(mock.received[0].body.consent, true);
    assert.equal(mock.received[0].body.context.archive.length, 12);
    assert.ok(mock.received[0].rawBytes < 22000, `payload bytes=${mock.received[0].rawBytes} should stay < 22000`);
    // 模拟 web_ai.py sensitive()：剔除标准日期后确认载荷不含 7 位以上连续数字（绝不触发 422）
    const sentStr = JSON.stringify({
      action: mock.received[0].body.action,
      input: mock.received[0].body.input,
      context: mock.received[0].body.context
    });
    const safeDateRe = /(?<![0-9])(?:19|20)\d{2}[-./](?:0?[1-9]|1[0-2])(?:[-./](?:0?[1-9]|[12]\d|3[01]))?(?![0-9])/g;
    assert.doesNotMatch(sentStr.replace(safeDateRe, ' '), /([0-9][ .-]?){7,}/);

    // 2. 英文自由提问 -> 英文自然回答 + 真实出处
    const r2 = await fetch(`${baseOnline}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Could you compare Bagong House and Xianan Fang for a slow walk?' })
    }).then((r) => r.json());
    assert.equal(r2.ok, true);
    assert.equal(r2.lang, 'en');
    assert.equal(r2.unverified, false);
    assert.equal(r2.model_source, 'deepseek-flash');
    assert.match(r2.answer, /Bagong House.*Xian’an Fang/i);
    assert.ok(r2.citations.length >= 2);

    // 3. 史料库未收录信息 -> 模型如实拒答，零伪造出处
    const r3 = await fetch(`${baseOnline}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '听说江岸有座乾隆年间建的望江行宫，能讲讲吗？' })
    }).then((r) => r.json());
    assert.equal(r3.ok, true);
    assert.equal(r3.unverified, true);
    assert.match(r3.answer, /当前史料库未收录该信息，暂不编造/);
    assert.deepEqual(r3.sources, []);
    assert.deepEqual(r3.citations, []);
    assert.deepEqual(r3.matchedBuildings, []);

    // 4. 异常 502 / 离线平滑回退本地规则引擎
    failMode = true;
    const r4 = await fetch(`${baseOnline}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '巴公房子地址在哪？' })
    }).then((r) => r.json());
    assert.equal(r4.ok, true);
    assert.equal(r4.unverified, false);
    assert.equal(r4.model_source, 'local-archive-engine');
    assert.match(r4.answer, /洞庭街78号附近/);

    const r5 = await fetch(`${baseOffline}/api/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: '巴公房子地址在哪？' })
    }).then((r) => r.json());
    assert.equal(r5.ok, true);
    assert.equal(r5.model_source, 'local-archive-engine');
    assert.match(r5.answer, /洞庭街78号附近/);
  } finally {
    await Promise.all([
      new Promise((r) => { srvOnline.close(r); srvOnline.closeAllConnections?.(); }),
      new Promise((r) => { srvOffline.close(r); srvOffline.closeAllConnections?.(); }),
      mock.close()
    ]);
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
