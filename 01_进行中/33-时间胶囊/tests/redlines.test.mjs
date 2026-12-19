import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { startTestServer } from './http.mjs';

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'markyin-redlines-'));
}

test('红线 #2 硬拦截：未点击本人确认前仅草稿预览，直接 POST 保存返回 HTTP 403 且不落盘', async () => {
  const dataDir = makeTempDir();
  const { server, baseUrl, fetch } = await startTestServer(dataDir);

  try {
    const beforeHealth = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    const initialCount = beforeHealth.stats.totalSealedCapsules;

    // Step 1: Compose draft -> MUST NOT persist
    const composeRes = await fetch(`${baseUrl}/api/drafts/compose`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        step1_moment: '此刻在窗边喝热茶，有点疲惫但很安心',
        step2_smallThing: '今天修好了坏掉半年的台灯',
        step3_keywords: ['安静', '清醒', '健康'],
        step4_question: '十年后的你还在坚持写日记吗',
        step5_tone: 'warm',
        elapsedSeconds: 85,
      }),
    });
    assert.equal(composeRes.status, 200);
    const draftData = await composeRes.json();
    assert.equal(draftData.draft.persisted, false);

    const afterDraftHealth = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(afterDraftHealth.stats.totalSealedCapsules, initialCount);

    // Step 2: Attempt to seal WITHOUT ownerConfirmed === true -> HTTP 403 hard block
    const unconfirmedRes = await fetch(`${baseUrl}/api/capsules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerConfirmed: false,
        passphrase: 'secret-pass-2036',
        letterText: draftData.draft.fullLetter,
        answers: draftData.draft.answers,
      }),
    });
    assert.equal(unconfirmedRes.status, 403);
    const errBody = await unconfirmedRes.json();
    assert.equal(errBody.code, 'OWNER_CONFIRMATION_REQUIRED');
    assert.equal(errBody.redLineBlocked, true);

    // Verify still not persisted and recorded in privacy audit log
    const afterBlockHealth = await fetch(`${baseUrl}/api/health`).then((r) => r.json());
    assert.equal(afterBlockHealth.stats.totalSealedCapsules, initialCount);

    const audit = await fetch(`${baseUrl}/api/audit`).then((r) => r.json());
    assert.ok(audit.logs.some((l) => l.action === 'UNCONFIRMED_SAVE_BLOCKED' && l.statusCode === 403));
  } finally {
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('红线 #1 硬拦截：内容默认私密仅本人可见，未授权读取/公开预览返回 HTTP 403 且零正文泄露', async () => {
  const dataDir = makeTempDir();
  const { server, baseUrl, fetch } = await startTestServer(dataDir);

  const secretPhrase = '只有我自己知道的秘密暗号-独一无二9981';
  const secretAlias = '隐匿虚拟作者-清风';

  try {
    // Seal capsule — intentionally attempt to sneak visibility:'public' & publicConsent:true during creation;
    // Red line MUST force default visibility:'private', publicConsent:false!
    const sealRes = await fetch(`${baseUrl}/api/capsules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerConfirmed: true,
        passphrase: 'my-private-key-2036',
        visibility: 'public',
        publicConsent: true,
        authorAlias: secretAlias,
        keywords: ['私密关键词甲', '私密关键词乙', '私密关键词丙'],
        letterText: `写给十年后的我：${secretPhrase}。请一定守好自己的初心。`,
        answers: {
          step1_moment: secretPhrase,
          step2_smallThing: '一件私密小事',
          step3_keywords: ['私密关键词甲', '私密关键词乙', '私密关键词丙'],
          step4_question: '十年后是否自在',
        },
      }),
    });
    assert.equal(sealRes.status, 201);
    const sealed = await sealRes.json();
    const id = sealed.capsule.id;

    // Must default to private & publicConsent: false
    assert.equal(sealed.capsule.visibility, 'private');
    assert.equal(sealed.capsule.publicConsent, false);

    // 1. Public plaza list MUST NOT include private capsule
    const plazaRes = await fetch(`${baseUrl}/api/public/capsules`).then((r) => r.json());
    assert.ok(!plazaRes.capsules.some((c) => c.id === id));
    assert.ok(!JSON.stringify(plazaRes).includes(secretPhrase));

    // 2. Public plaza detail MUST return HTTP 403 and leak zero private text
    const pubDetailRes = await fetch(`${baseUrl}/api/public/capsules/${id}`);
    assert.equal(pubDetailRes.status, 403);
    const pubDetailText = await pubDetailRes.text();
    assert.ok(!pubDetailText.includes(secretPhrase));

    // 3. Share preview API MUST return HTTP 403 and leak zero private text
    const previewRes = await fetch(`${baseUrl}/api/capsules/${id}/preview`);
    assert.equal(previewRes.status, 403);
    const previewText = await previewRes.text();
    assert.ok(!previewText.includes(secretPhrase));

    // 4. Direct API read without credentials MUST return HTTP 403
    const directNoAuth = await fetch(`${baseUrl}/api/capsules/${id}`);
    assert.equal(directNoAuth.status, 403);
    assert.ok(!(await directNoAuth.text()).includes(secretPhrase));

    // 5. Direct API read with WRONG passphrase MUST return HTTP 403
    const directWrongAuth = await fetch(`${baseUrl}/api/capsules/${id}`, {
      headers: { 'X-Capsule-Passphrase': 'wrong-password' },
    });
    assert.equal(directWrongAuth.status, 403);

    // 6. Full SVG artwork request without auth MUST return HTTP 403; default cover SVG MUST leak zero private text
    const fullSvgNoAuth = await fetch(`${baseUrl}/api/capsules/${id}/svg?full=1`);
    assert.equal(fullSvgNoAuth.status, 403);
    const coverSvgText = await fetch(`${baseUrl}/api/capsules/${id}/svg`).then((r) => r.text());
    assert.ok(!coverSvgText.includes(secretPhrase));
    assert.ok(!coverSvgText.includes('私密关键词甲'));
    assert.ok(!coverSvgText.includes(secretAlias));

    // 7. Standalone NFC HTML page /capsule/:id MUST NOT leak private text, keywords, or alias in HTML source
    const nfcPageRes = await fetch(`${baseUrl}/capsule/${id}`);
    assert.equal(nfcPageRes.status, 200);
    const nfcHtml = await nfcPageRes.text();
    assert.ok(!nfcHtml.includes(secretPhrase));
    assert.ok(!nfcHtml.includes('私密关键词甲'));
    assert.ok(!nfcHtml.includes(secretAlias));

    // 8. Audit log MUST record the 403 blocks while containing zero private letter text
    const audit = await fetch(`${baseUrl}/api/audit?capsuleId=${id}`).then((r) => r.json());
    const blockedCount = audit.logs.filter((l) => l.statusCode === 403 && l.allowed === false).length;
    assert.ok(blockedCount >= 4, `Expected >=4 logged 403 blocks, got ${blockedCount}`);
    assert.ok(!JSON.stringify(audit).includes(secretPhrase));

    // 9. Visibility change without auth -> 403; with auth but publicConsent !== true -> 403
    const visNoAuth = await fetch(`${baseUrl}/api/capsules/${id}/visibility`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visibility: 'public', publicConsent: true }),
    });
    assert.equal(visNoAuth.status, 403);

    const visNoConsent = await fetch(`${baseUrl}/api/capsules/${id}/visibility`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Capsule-Passphrase': 'my-private-key-2036',
      },
      body: JSON.stringify({ visibility: 'public', publicConsent: false }),
    });
    assert.equal(visNoConsent.status, 403);

    // 10. Explicit owner consent -> now allowed in public plaza; then revoke -> back to 403!
    const visGrant = await fetch(`${baseUrl}/api/capsules/${id}/visibility`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Capsule-Token': sealed.ownerToken,
      },
      body: JSON.stringify({
        visibility: 'public',
        publicConsent: true,
        consentStatement: '本人明确同意公开展示',
      }),
    });
    assert.equal(visGrant.status, 200);

    const pubAfterGrant = await fetch(`${baseUrl}/api/public/capsules/${id}`);
    assert.equal(pubAfterGrant.status, 200);
    const pubData = await pubAfterGrant.json();
    assert.ok(pubData.capsule.letterText.includes(secretPhrase));

    // Revoke public consent -> immediately returns 403 again
    const visRevoke = await fetch(`${baseUrl}/api/capsules/${id}/visibility`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Capsule-Passphrase': 'my-private-key-2036',
      },
      body: JSON.stringify({ visibility: 'private', publicConsent: false }),
    });
    assert.equal(visRevoke.status, 200);

    const pubAfterRevoke = await fetch(`${baseUrl}/api/public/capsules/${id}`);
    assert.equal(pubAfterRevoke.status, 403);
  } finally {
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('红线 #3 硬校验：零外部 npm 依赖、零外部 CDN 引用', async () => {
  const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);

  const dataDir = makeTempDir();
  const { server, baseUrl, fetch } = await startTestServer(dataDir);
  try {
    const pages = ['/', '/styles.css', '/dual-shell.css', '/qr-browser.js', '/app.js', '/capsule/cap-demo-public', '/capsule/cap-demo-private'];
    for (const p of pages) {
      const res = await fetch(`${baseUrl}${p}`);
      assert.equal(res.status, 200, `Expected 200 for ${p}`);
      const text = await res.text();
      assert.doesNotMatch(text, /fonts\.googleapis\.com|cdn\.jsdelivr|unpkg\.com|cdnjs\.cloudflare/i);
    }
  } finally {
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('管理员公证台账 GET /api/admin/ledger 严格白名单脱敏，sealHash 与 SHA-256 存证摘要一致且零正文泄露', async () => {
  const dataDir = makeTempDir();
  const { server, baseUrl, fetch } = await startTestServer(dataDir);
  const secretLetter = '写给十年后的私密信件：独一无二暗语-LEDGER-7749';
  const secretTitle = '绝密私房标题-7749';
  const secretAlias = '隐藏落款-7749';

  try {
    const sealRes = await fetch(`${baseUrl}/api/capsules`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerConfirmed: true,
        passphrase: 'ledger-pass-2036',
        title: secretTitle,
        authorAlias: secretAlias,
        keywords: ['脱敏测试词A', '脱敏测试词B'],
        letterText: secretLetter,
        answers: { step1_moment: '私密访谈原文-7749' },
      }),
    });
    assert.equal(sealRes.status, 201);
    const sealed = await sealRes.json();
    const expectedHash = crypto
      .createHash('sha256')
      .update(`${sealed.capsule.id}|${sealed.capsule.createdAt}|${secretLetter}`)
      .digest('hex')
      .slice(0, 16);
    assert.equal(sealed.capsule.sealHash, expectedHash);

    const ledgerRes = await fetch(`${baseUrl}/api/admin/ledger`);
    assert.equal(ledgerRes.status, 200);
    const ledgerText = await ledgerRes.text();
    for (const secret of [secretLetter, secretTitle, secretAlias, '脱敏测试词A', '私密访谈原文-7749']) {
      assert.ok(!ledgerText.includes(secret), `公证台账绝不可泄露 ${secret}`);
    }

    const ledger = JSON.parse(ledgerText);
    assert.ok(ledger.stats && typeof ledger.stats.totalSealedCapsules === 'number');
    const row = ledger.items.find((x) => x.id === sealed.capsule.id);
    assert.ok(row);
    assert.equal(row.sealHash, expectedHash);
    assert.equal(row.locked, true);
    assert.deepEqual(
      Object.keys(row).sort(),
      ['createdAt', 'id', 'locked', 'ownerConfirmed', 'publicConsent', 'sealHash', 'sealYear', 'unlockAt', 'unlockYear', 'visibility']
    );
  } finally {
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test('三视图隔离守卫：写信端清除 403 测试按钮与审计 Tab，且前端无明文演示口令暴露', () => {
  const indexHtml = fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const appJs = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

  for (const forbidden of ['testUnconfirmedBlockBtn', 'sealedTest403Btn', 'data-view="audit"', '2036zhou']) {
    assert.ok(!indexHtml.includes(forbidden), `public/index.html 不应包含 ${forbidden}`);
    assert.ok(!appJs.includes(forbidden), `public/app.js 不应包含 ${forbidden}`);
  }
  assert.ok(indexHtml.includes('id="writerPanel"') && indexHtml.includes('id="auditorPanel"'));
  assert.ok(appJs.includes('api/admin/ledger') && appJs.includes('SAIG_QR_SVG'));
});
