import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { startTestServer } from './http.mjs';

test('端到端全流程：引导陪聊 -> 保真整理 -> 改写 -> 本人确认封存 -> NFC/QR -> 口令启封 -> 重启持久化', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'markyin-e2e-'));
  const { server, baseUrl, fetch } = await startTestServer(dataDir);
  let createdId = '';
  let ownerToken = '';
  const passphrase = 'wuhan2036';

  try {
    // 1. Landing page & health check
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.ok(homeHtml.includes('Mark 印 · 十年时光信笺'));

    const guideRes = await fetch(`${baseUrl}/api/guide`).then((r) => r.json());
    assert.equal(guideRes.steps.length, 5);

    // 2. Compose 3-minute guided draft
    const composeRes = await fetch(`${baseUrl}/api/drafts/compose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authorAlias: '江城虚拟旅人',
        step1_moment: '此刻坐在长江大桥边的石阶上吹风，晚霞很柔和，心情出奇地平静',
        step2_smallThing: '今天在旧书摊淘到一本夹着银杏叶的诗集，觉得像收到一份巧合的礼物',
        step3_keywords: ['平静', '温柔', '一直出发'],
        step4_question: '十年后的你，是否还愿意为了看一场日落专门绕路走十分钟',
        step5_tone: 'poetic',
        moodTag: 'calm',
        seasonTag: 'autumn',
        elapsedSeconds: 142,
      }),
    });
    assert.equal(composeRes.status, 200);
    const { draft, previewSvg } = await composeRes.json();
    assert.equal(draft.withinThreeMinutes, true);
    assert.equal(draft.fidelityReport.fidelityScore, 100);
    assert.ok(previewSvg.includes('AI 辅助生成矢量插画'));

    // 3. User manually adds a personal sentence and re-evaluates fidelity
    const customLetter = `${draft.fullLetter}\n\n附言：别忘了去吃一碗热干面。`;
    const fidRes = await fetch(`${baseUrl}/api/drafts/fidelity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ letterText: customLetter, answers: draft.answers }),
    }).then((r) => r.json());
    assert.equal(fidRes.fidelityReport.fidelityScore, 100);

    // 4. Owner confirms and seals -> HTTP 201 + NFC NDEF + QR + AI-labeled SVG
    const sealRes = await fetch(`${baseUrl}/api/capsules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerConfirmed: true,
        passphrase,
        title: draft.title,
        salutation: draft.salutation,
        authorAlias: draft.authorAlias,
        elapsedSeconds: draft.elapsedSeconds,
        tone: draft.tone,
        toneLabel: draft.toneLabel,
        moodTag: draft.moodTag,
        seasonTag: draft.seasonTag,
        keywords: draft.keywords,
        answers: draft.answers,
        letterText: customLetter,
      }),
    });
    assert.equal(sealRes.status, 201);
    const sealed = await sealRes.json();
    createdId = sealed.capsule.id;
    ownerToken = sealed.ownerToken;

    assert.equal(sealed.capsule.ownerConfirmed, true);
    assert.equal(sealed.capsule.visibility, 'private');
    assert.equal(sealed.ndef.fitsNtag215, true);
    assert.ok(sealed.nfcUrl.endsWith(`/capsule/${createdId}`));
    assert.ok(sealed.qrSvg.includes('<svg'));
    assert.ok(sealed.artSvg.includes('AI 辅助生成矢量插画'));

    // 5. Unlock via passphrase on NFC capsule endpoint
    const unlockRes = await fetch(`${baseUrl}/api/capsules/${createdId}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase }),
    });
    assert.equal(unlockRes.status, 200);
    const unlocked = await unlockRes.json();
    assert.ok(unlocked.capsule.letterText.includes('别忘了去吃一碗热干面'));
    assert.ok(unlocked.artSvg.includes('一直出发'));

    // 6. Access via Owner Token header
    const tokenRead = await fetch(`${baseUrl}/api/capsules/${createdId}`, {
      headers: { 'X-Capsule-Token': ownerToken },
    });
    assert.equal(tokenRead.status, 200);
    const tokenData = await tokenRead.json();
    assert.equal(tokenData.capsule.viewerRole, 'owner');

    // 7. NFC kit endpoint returns NDEF + QR without leaking letterText
    const nfcKitRes = await fetch(`${baseUrl}/api/capsules/${createdId}/nfc`);
    assert.equal(nfcKitRes.status, 200);
    const nfcKitText = await nfcKitRes.text();
    assert.ok(!nfcKitText.includes('热干面'));
    assert.ok(nfcKitText.includes('NTAG215'));
  } finally {
    server.close();
  }

  // 8. Restart server on same dataDir and confirm persistence works cleanly
  const { server: server2, baseUrl: baseUrl2, fetch: fetchRestarted } = await startTestServer(dataDir);
  try {
    const persistedRead = await fetchRestarted(`${baseUrl2}/api/capsules/${createdId}`, {
      headers: { 'X-Capsule-Passphrase': passphrase },
    });
    assert.equal(persistedRead.status, 200);
    const persistedBody = await persistedRead.json();
    assert.ok(persistedBody.capsule.letterText.includes('别忘了去吃一碗热干面'));
  } finally {
    server2.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});
