import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';
import { checkReplyCompliance } from '../src/compliance.mjs';

describe('SAIG #19 共享工作网关 POST /work/19 动态语义分析、个性化拟稿、合规强校验与离线回退测试', () => {
  let tmpDir;
  let server;
  let baseUrl;
  const savedEnv = {};

  before(async () => {
    savedEnv.SAIG_AI_SOCKET = process.env.SAIG_AI_SOCKET;
    savedEnv.SAIG_AI_WORK_URL = process.env.SAIG_AI_WORK_URL;
    savedEnv.SAIG_AI_OFFLINE = process.env.SAIG_AI_OFFLINE;
    delete process.env.SAIG_AI_SOCKET;
    delete process.env.SAIG_AI_WORK_URL;
    delete process.env.SAIG_AI_OFFLINE;

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-work19-'));
    const app = createAppServer({
      dataFile: path.join(tmpDir, 'reviews.json'),
      judgeAuditFile: path.join(tmpDir, 'judge-audit.json'),
      port: 0
    });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    for (const key of ['SAIG_AI_SOCKET', 'SAIG_AI_WORK_URL', 'SAIG_AI_OFFLINE']) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function req(urlPath, options = {}) {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    const json = await res.json();
    return { status: res.status, json };
  }

  it('在线 SAIG_AI_WORK_URL 注入：自由评价（新菜品+反讽）触发 POST /work/19 返回动态语义与定制回复，违规回复硬拦截回退，离线平滑兜底', async () => {
    const seen = [];
    let forceViolatingDraft = false;

    const mockWorkServer = http.createServer(async (mreq, mres) => {
      const chunks = [];
      for await (const c of mreq) chunks.push(c);
      const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      seen.push({ url: mreq.url, body });

      mres.writeHead(200, { 'Content-Type': 'application/json' });
      if (body.action === 'analyze_review') {
        mres.end(JSON.stringify({
          ok: true,
          model: 'deepseek-flash',
          action: 'analyze_review',
          data: {
            sentiment: 'negative',
            score: -4.2,
            confidence: 0.96,
            riskLevel: 'high',
            isSarcasm: true,
            sarcasmReason: '借夸奖厨师刀工反讽新菜黑松露脆皮豆腐面分量缩水且汤汁洒漏',
            topics: [
              { id: 'packaging_spill', label: '包装洒漏' },
              { id: 'portion_taste', label: '份量口味' }
            ],
            dishes: ['黑松露脆皮豆腐面', '桂花藕粉'],
            aspects: [
              { id: 'packaging', label: '包装', polarity: 'negative', evidence: '桂花藕粉盖子裂开洒满袋' },
              { id: 'price', label: '份量', polarity: 'negative', evidence: '豆腐切得比纸还薄' }
            ],
            painPoints: ['桂花藕粉洒漏', '黑松露脆皮豆腐面份量薄'],
            summary: '顾客以反讽方式吐槽新品豆腐面份量偏薄及藕粉洒漏',
            suggestedDraft: '真不好意思让您这顿新品黑松露脆皮豆腐面和桂花藕粉吃得扫兴！豆腐切配克重偏薄和藕粉封盖不牢都是我们的疏漏，后厨已按标准重新复核新品称重并更换加厚防漏杯盖，方便时在订单页联系门店核实跟进。'
          }
        }));
        return;
      }

      if (forceViolatingDraft) {
        mres.end(JSON.stringify({
          ok: true,
          model: 'deepseek-flash',
          action: body.action,
          data: {
            draft: '非常抱歉，我们是最正宗第一面馆，马上增派人手并全额退款，请删差评返现10元还能养胃！'
          }
        }));
        return;
      }

      mres.end(JSON.stringify({
        ok: true,
        model: 'deepseek-flash',
        action: body.action,
        data: {
          draft: '实在对不住，您尝鲜点的黑松露脆皮豆腐面配桂花藕粉却遇到藕粉洒袋、豆腐片偏薄，确实毁了心情。厨房已把新品豆腐改回标准厚切称重，藕粉杯也换了双层防漏卡扣盖，麻烦在平台订单页联系店里，我们马上核查跟进。',
          coveredIssues: ['黑松露脆皮豆腐面称重', '桂花藕粉防漏杯盖']
        }
      }));
    });

    await new Promise((resolve) => mockWorkServer.listen(0, '127.0.0.1', resolve));
    const mockPort = mockWorkServer.address().port;
    process.env.SAIG_AI_WORK_URL = `http://127.0.0.1:${mockPort}`;

    try {
      const freeText = '大厨刀工真是“了不起”，黑松露脆皮豆腐面的豆腐切得透光，桂花藕粉更是热情到一路洒满整个外卖袋！';

      // 1. /api/classify 触发 POST /work/19
      const clsRes = await req('/api/classify', {
        method: 'POST',
        body: JSON.stringify({ content: freeText, rating: 2 })
      });
      assert.equal(clsRes.status, 200);
      assert.equal(clsRes.json.usedAi, true);
      assert.equal(clsRes.json.model_source, 'deepseek-flash');
      assert.equal(clsRes.json.classification.sentiment, 'negative');
      assert.equal(clsRes.json.classification.isSarcasm, true);
      assert.ok(clsRes.json.classification.dishes.includes('黑松露脆皮豆腐面'));
      assert.equal(seen[0].url, '/work/19');
      assert.equal(seen[0].body.action, 'analyze_review');
      assert.equal(seen[0].body.consent, true);

      // 2. 新建评价 + 起草回复触发 POST /work/19，返回定制细节回复并通过合规校验
      const createRes = await req('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({ content: freeText, rating: 2, author: '尝鲜食客' })
      });
      assert.equal(createRes.status, 201);
      const created = createRes.json.review;
      assert.equal(created.classification.model_source, 'deepseek-flash');
      assert.ok(created.dishesOrdered.includes('黑松露脆皮豆腐面'));

      const draftRes = await req(`/api/reviews/${encodeURIComponent(created.id)}/draft`, {
        method: 'POST',
        body: JSON.stringify({ tone: 'sincere' })
      });
      assert.equal(draftRes.status, 200);
      assert.equal(draftRes.json.meta.usedAi, true);
      assert.equal(draftRes.json.meta.model_source, 'deepseek-flash');
      assert.match(draftRes.json.review.draft, /黑松露脆皮豆腐面/);
      assert.match(draftRes.json.review.draft, /桂花藕粉/);
      assert.equal(checkReplyCompliance(draftRes.json.review.draft).ok, true);
      assert.ok(seen.some((s) => s.url === '/work/19' && s.body.action === 'draft_reply'));

      // 3. 若 AI 返回违规内容（承诺退款/增派人手/删评返现/极限词/功效词），必须拦截并平滑回退合规本地引擎
      forceViolatingDraft = true;
      const blockedRes = await req(`/api/reviews/${encodeURIComponent(created.id)}/draft`, {
        method: 'POST',
        body: JSON.stringify({ tone: 'concise', regenerate: true })
      });
      assert.equal(blockedRes.status, 200);
      assert.equal(blockedRes.json.meta.usedAi, false);
      assert.equal(blockedRes.json.meta.model_source, 'local-reply-engine');
      assert.equal(checkReplyCompliance(blockedRes.json.review.draft).ok, true);
      assert.doesNotMatch(blockedRes.json.review.draft, /退款|增派人手|删差评|最正宗|养胃/);
    } finally {
      delete process.env.SAIG_AI_WORK_URL;
      await new Promise((resolve) => mockWorkServer.close(resolve));
    }

    // 4. 离线模式平滑回退本地分类器与本地拟稿引擎
    process.env.SAIG_AI_OFFLINE = '1';
    try {
      const offCls = await req('/api/classify', {
        method: 'POST',
        body: JSON.stringify({ content: '面是不错，就是等了一小时坨成一团' })
      });
      assert.equal(offCls.status, 200);
      assert.equal(offCls.json.usedAi, false);
      assert.equal(offCls.json.model_source, 'local-classifier');
      assert.equal(offCls.json.classification.sentiment, 'negative');
    } finally {
      delete process.env.SAIG_AI_OFFLINE;
    }
  });
});

describe('P0-4 / P0-6 回归：#19 移除前端写死 preferLocal: true、区分 AI/回退状态、规则不含微信号', () => {
  it('前端无 preferLocal: true 且明确区分 AI 生成与本地兜底回退，裁决规则不含敏感词微信号', () => {
    const simpleJs = fs.readFileSync(new URL('../public/agent-simple.js', import.meta.url), 'utf8');
    const judgeSrc = fs.readFileSync(new URL('../src/aiJudge.mjs', import.meta.url), 'utf8');

    assert.doesNotMatch(simpleJs, /preferLocal\s*:\s*true/, 'agent-simple.js 不得写死 preferLocal: true');
    assert.match(simpleJs, /AI 生成（/);
    assert.match(simpleJs, /本地兜底回退（/);

    const rulesBlock = judgeSrc.match(/rules:\s*\[[\s\S]*?\]/)?.[0] || '';
    assert.ok(rulesBlock.length > 0);
    assert.doesNotMatch(rulesBlock, /微信号|证件号|身份证号|身份证/);
  });
});
