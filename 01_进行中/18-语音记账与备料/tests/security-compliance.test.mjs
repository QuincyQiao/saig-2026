import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAppServer } from '../server.mjs';
import { checkComplianceText } from '../src/compliance.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

async function startTestServer() {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-test-'));
  const { server, store } = createAppServer({ dataDir: tempDataDir });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    tempDataDir,
    store,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    }
  };
}

test('HTTP server serves GET / (200) and /api/health (200)', async () => {
  const ctx = await startTestServer();
  try {
    const homeRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(homeRes.status, 200);
    const html = await homeRes.text();
    assert.ok(html.includes('陶仙居鱼籽炸酱面'));

    const healthRes = await fetch(`${ctx.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    assert.equal(health.dataMode, 'VIRTUAL_SIMULATED_DATA');
    assert.equal(health.isolationMode, 'STRICT_LOCAL_OWNER_ACCOUNT');
  } finally {
    await ctx.close();
  }
});

test('Red-line #1: unauthenticated and cross-account access to /api/ledger, /api/reports, /api/export are hard-rejected with 401/403 and audited', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Unauthenticated requests MUST return 401
    for (const endpoint of ['/api/ledger', '/api/reports', '/api/reports/daily', '/api/reports/weekly', '/api/export', '/api/prep-advice']) {
      const r = await fetch(`${ctx.baseUrl}${endpoint}`);
      assert.equal(r.status, 401, `Expected 401 for unauthenticated GET ${endpoint}`);
    }

    // 2. Wrong PIN rejected with 401
    const badLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_main', pin: '0000' })
    });
    assert.equal(badLogin.status, 401);

    // 3. Log into Store A and Store B separately
    const loginA = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_main', pin: '8818' })
    }).then((r) => r.json());
    assert.equal(loginA.ok, true);

    const loginB = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_east', pin: '6626' })
    }).then((r) => r.json());
    assert.equal(loginB.ok, true);

    // 4. Verify separate per-owner ledger files on disk
    const fileA = path.join(ctx.tempDataDir, 'accounts', 'owner_taoxianju_main', 'ledger.json');
    const fileB = path.join(ctx.tempDataDir, 'accounts', 'owner_taoxianju_east', 'ledger.json');
    assert.equal(fs.existsSync(fileA), true);
    assert.equal(fs.existsSync(fileB), true);

    // 5. Cross-account access with Store A's token targeting Store B MUST return 403
    for (const urlPath of [
      '/api/ledger?accountId=owner_taoxianju_east',
      '/api/reports?accountId=owner_taoxianju_east',
      '/api/reports/daily?accountId=owner_taoxianju_east',
      '/api/export?accountId=owner_taoxianju_east'
    ]) {
      const res = await fetch(`${ctx.baseUrl}${urlPath}`, {
        headers: { Authorization: `Bearer ${loginA.token}` }
      });
      assert.equal(res.status, 403, `Expected 403 for cross-account GET ${urlPath}`);
    }

    // Cross-account header check
    const crossHeaderRes = await fetch(`${ctx.baseUrl}/api/ledger`, {
      headers: {
        Authorization: `Bearer ${loginA.token}`,
        'X-Account-Id': 'owner_taoxianju_east'
      }
    });
    assert.equal(crossHeaderRes.status, 403);

    // Cross-account write check
    const crossWriteRes = await fetch(`${ctx.baseUrl}/api/voice/commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginA.token}`
      },
      body: JSON.stringify({
        accountId: 'owner_taoxianju_east',
        items: [{ type: 'revenue', itemName: '鱼籽炸酱面', quantity: 2, amount: 44 }]
      })
    });
    assert.equal(crossWriteRes.status, 403);

    // 6. Commit an entry to Store A -> must ONLY appear in Store A, NEVER in Store B
    const commitA = await fetch(`${ctx.baseUrl}/api/voice/commit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginA.token}`
      },
      body: JSON.stringify({
        transcript: '今天卖了五碗鱼籽炸酱面',
        items: [{ type: 'revenue', itemId: 'yuzi_zhajiangmian', itemName: '鱼籽炸酱面', quantity: 5, unit: '碗', unitPrice: 22, amount: 110, channel: '堂食', date: '2026-12-18' }]
      })
    });
    assert.equal(commitA.status, 201);
    const commitData = await commitA.json();
    const entryAId = commitData.entries[0].id;

    // Store B attempting to delete Store A's entry -> 403 Forbidden
    const crossDeleteRes = await fetch(`${ctx.baseUrl}/api/ledger/${encodeURIComponent(entryAId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${loginB.token}` }
    });
    assert.equal(crossDeleteRes.status, 403);

    // Store B ledger does NOT contain Store A's entry
    const ledgerB = await fetch(`${ctx.baseUrl}/api/ledger`, {
      headers: { Authorization: `Bearer ${loginB.token}` }
    }).then((r) => r.json());
    assert.equal(ledgerB.entries.some((e) => e.id === entryAId), false);
    assert.ok(ledgerB.entries.every((e) => e.accountId === 'owner_taoxianju_east'));

    // 7. Owner-only export & local snapshot for Store A succeeds and contains ownership attestation
    const exportA = await fetch(`${ctx.baseUrl}/api/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginA.token}`
      },
      body: JSON.stringify({ format: 'json', saveSnapshot: true })
    });
    assert.equal(exportA.status, 200);
    const exportPayload = await exportA.json();
    assert.equal(exportPayload.backup.ownershipAttestation.scope, 'OWNER_ONLY_LOCAL_ACCOUNT');
    assert.equal(exportPayload.backup.ownershipAttestation.accountId, 'owner_taoxianju_main');
    assert.ok(exportPayload.snapshotFile.startsWith('data/accounts/owner_taoxianju_main/backups/'));

    // 8. Audit log recorded both UNAUTHENTICATED_ACCESS and CROSS_ACCOUNT_DENIED
    const auditA = await fetch(`${ctx.baseUrl}/api/audit?limit=50`, {
      headers: { Authorization: `Bearer ${loginA.token}` }
    }).then((r) => r.json());
    const actions = new Set(auditA.logs.map((l) => l.action));
    assert.ok(actions.has('UNAUTHENTICATED_ACCESS'), 'Audit log should record 401 attempts');
    assert.ok(actions.has('CROSS_ACCOUNT_DENIED'), 'Audit log should record 403 cross-account attempts');
    assert.ok(actions.has('OWNER_EXPORT'), 'Audit log should record owner export');
  } finally {
    await ctx.close();
  }
});

test('Red-line #2: API hard-blocks extreme superlatives, medical/efficacy claims, and fake-review wording', async () => {
  const ctx = await startTestServer();
  try {
    const login = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_main', pin: '8818' })
    }).then((r) => r.json());

    const forbiddenSamples = [
      '今天卖了十碗最正宗鱼籽炸酱面',
      '武汉第一独家配方热干面卖了二十碗',
      '顶级养生功效酸梅汤卖了十五杯',
      '给顾客刷好评返现花了五十块'
    ];

    for (const transcript of forbiddenSamples) {
      const res = await fetch(`${ctx.baseUrl}/api/voice/parse`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${login.token}`
        },
        body: JSON.stringify({ transcript })
      });
      assert.equal(res.status, 422, `Expected 422 compliance rejection for: ${transcript}`);
      const json = await res.json();
      assert.equal(json.code, 'COMPLIANCE_VIOLATION');
    }
  } finally {
    await ctx.close();
  }
});

test('Red-line #2 static scan: zero prohibited extreme/efficacy/fake-review terms in UI and domain copy', () => {
  const filesToScan = [
    'public/index.html',
    'public/styles.css',
    'public/app.js',
    'src/catalog.mjs',
    'src/analytics.mjs',
    'src/seed.mjs',
    'src/voice-parser.mjs',
    '一页说明.md'
  ];

  for (const rel of filesToScan) {
    const content = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8');
    const check = checkComplianceText(content);
    assert.equal(
      check.ok,
      true,
      `Prohibited terms found in ${rel}: ${JSON.stringify(check.hits)}`
    );
  }
});
