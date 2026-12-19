import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { startTestServer } from './http.mjs';

test('SAIG #33 共享工作网关 POST /work/33 动态写信、忠实度强校验、敏感隔离与离线回退', async () => {
  const saved = {
    SAIG_AI_SOCKET: process.env.SAIG_AI_SOCKET,
    SAIG_AI_WORK_URL: process.env.SAIG_AI_WORK_URL,
    SAIG_AI_OFFLINE: process.env.SAIG_AI_OFFLINE,
  };
  delete process.env.SAIG_AI_SOCKET;
  delete process.env.SAIG_AI_WORK_URL;
  delete process.env.SAIG_AI_OFFLINE;

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'markyin-work33-'));
  const { server, baseUrl, fetch } = await startTestServer(dataDir);

  let mode = 'faithful';
  const seen = [];

  const mockWork = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    seen.push({ url: req.url, body });

    res.writeHead(200, { 'Content-Type': 'application/json' });
    const inp = body.input || {};
    if (mode === 'faithful') {
      res.end(JSON.stringify({
        ok: true,
        model: 'deepseek-flash',
        action: body.action,
        data: {
          title: '写给十年后依然爱海风的自己',
          paragraphs: [
            { stepKey: 'step1_moment', text: `今晚灯影轻晃，我很想把此刻定格给你看：${inp.moment}。风声里带着一点余温，也藏着不慌不忙的勇气。` },
            { stepKey: 'step2_smallThing', text: `如果十年后的记忆开始模糊，请替我翻出这一页——${inp.smallThing}。正是这样不起眼的瞬间，悄悄托住了我的日常。` },
            { stepKey: 'step3_keywords', text: `我想把「${(inp.keywords || []).join('」、「')}」折进这封信的夹层里，愿你在奔波之后依然记得最初的节奏。` },
            { stepKey: 'step4_question', text: `合上信封之前，还想隔着十年轻轻问你一句：${inp.question}` },
          ],
          closing: '愿我们在十年后的重逢里，眼底仍有今天的光。',
        },
      }));
      return;
    }

    if (mode === 'partial_omit') {
      // 故意漏掉最后一个关键词，验证服务端自动补足后忠实度仍为 100%
      res.end(JSON.stringify({
        ok: true,
        model: 'deepseek-flash',
        action: body.action,
        data: {
          title: '十年信笺',
          paragraphs: [
            { stepKey: 'step1_moment', text: `留给未来的一刻：${inp.moment}。` },
            { stepKey: 'step2_smallThing', text: `记得那件温暖的小事：${inp.smallThing}。` },
            { stepKey: 'step3_keywords', text: `愿你常怀「${(inp.keywords || [])[0] || ''}」前行。` },
            { stepKey: 'step4_question', text: `想听听十年后的回答：${inp.question}` },
          ],
          closing: '十年后再会。',
        },
      }));
      return;
    }

    // 严重偏离原话（胡乱编造） -> 必须直接回退本地引擎
    res.end(JSON.stringify({
      ok: true,
      model: 'deepseek-flash',
      action: body.action,
      data: {
        title: '虚构故事',
        paragraphs: [
          { stepKey: 'step1_moment', text: '今天在巴黎埃菲尔铁塔下遇到了一位陌生画家。' },
          { stepKey: 'step2_smallThing', text: '我们一起去爬了阿尔卑斯山。' },
          { stepKey: 'step3_keywords', text: '祝你发大财。' },
          { stepKey: 'step4_question', text: '你买游艇了吗？' },
        ],
        closing: '再见。',
      },
    }));
  });

  await new Promise((resolve) => mockWork.listen(0, '127.0.0.1', resolve));
  process.env.SAIG_AI_WORK_URL = `http://127.0.0.1:${mockWork.address().port}`;

  const samplePayload = {
    salutation: '给十年后在江边吹风的阿屿',
    authorAlias: '阿屿（2026）',
    moodTag: 'hopeful',
    seasonTag: 'autumn',
    step1_moment: '此刻坐在汉口江滩的长椅上听轮渡汽笛，秋风吹得衣领微微扬起，心里忽然松快下来',
    step2_smallThing: '傍晚在老巷口买到最后一块刚出炉的桂花米糕，热乎乎地揣在兜里暖了一路',
    step3_keywords: ['自在', '留白', '保持热忱'],
    step4_question: '十年后的你，还会不会在加班后的夜晚专门绕去江边吹十分钟风？',
    step5_tone: 'warm',
    elapsedSeconds: 98,
  };

  try {
    // 1. 忠实度 100% 的 AI 现场创作
    mode = 'faithful';
    const r1 = await fetch(`${baseUrl}/api/drafts/compose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });
    assert.equal(r1.status, 200);
    const j1 = await r1.json();
    assert.equal(j1.usedAi, true);
    assert.equal(j1.model_source, 'deepseek-flash');
    assert.equal(j1.draft.fidelityReport.fidelityScore, 100);
    assert.equal(j1.draft.title, '写给十年后依然爱海风的自己');
    assert.ok(j1.draft.fullLetter.includes('风声里带着一点余温'));
    assert.ok(j1.draft.fullLetter.includes(samplePayload.step1_moment));
    assert.ok(j1.draft.fullLetter.includes(samplePayload.step2_smallThing));
    assert.ok(j1.draft.fullLetter.includes(samplePayload.step4_question));
    assert.equal(seen[0].url, '/work/33');
    assert.equal(seen[0].body.action, 'compose_letter');
    assert.equal(seen[0].body.input.salutation, samplePayload.salutation);

    // 2. 模型漏掉部分关键词时，服务端自动补足确保忠实度 100%
    mode = 'partial_omit';
    const r2 = await fetch(`${baseUrl}/api/drafts/compose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });
    assert.equal(r2.status, 200);
    const j2 = await r2.json();
    assert.equal(j2.usedAi, true);
    assert.equal(j2.draft.fidelitySupplemented, true);
    assert.equal(j2.draft.fidelityReport.fidelityScore, 100);
    for (const kw of samplePayload.step3_keywords) {
      assert.ok(j2.draft.fullLetter.includes(kw));
    }

    // 3. 模型严重虚构、遗漏过半原话时，直接回退本地引擎保底忠实度 100%
    mode = 'hallucinate';
    const r3 = await fetch(`${baseUrl}/api/drafts/compose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });
    assert.equal(r3.status, 200);
    const j3 = await r3.json();
    assert.equal(j3.usedAi, false);
    assert.equal(j3.model_source, 'local-composer');
    assert.equal(j3.draft.fidelityReport.fidelityScore, 100);
    assert.ok(!j3.draft.fullLetter.includes('埃菲尔铁塔'));

    // 4. 含敏感手机号时绝不外发远程模型
    const seenBeforePii = seen.length;
    const rPii = await fetch(`${baseUrl}/api/drafts/compose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...samplePayload,
        step1_moment: '今天换了新号13800138999，心情不错',
      }),
    });
    assert.equal(rPii.status, 200);
    const jPii = await rPii.json();
    assert.equal(seen.length, seenBeforePii, '含隐私凭据的草稿严禁外发至远程 AI 网关');
    assert.equal(jPii.usedAi, false);
    assert.equal(jPii.draft.fallbackReason, 'sensitive_input_local_only');

    // 5. 离线模式平滑回退
    process.env.SAIG_AI_OFFLINE = '1';
    const rOff = await fetch(`${baseUrl}/api/drafts/compose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(samplePayload),
    });
    assert.equal(rOff.status, 200);
    const jOff = await rOff.json();
    assert.equal(jOff.usedAi, false);
    assert.equal(jOff.model_source, 'local-composer');
    assert.equal(jOff.draft.fidelityReport.fidelityScore, 100);
  } finally {
    await new Promise((resolve) => mockWork.close(resolve));
    server.close();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
