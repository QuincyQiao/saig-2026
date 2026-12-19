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
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'txj-prep-dual-'));
  const { server } = createAppServer({ dataDir: tempDataDir });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    tempDataDir,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    }
  };
}

test('GET /api/lan returns LAN URLs and public/qr.js provides offline SAIG_QR_SVG', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/lan`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.ok(Number.isInteger(data.port) && data.port > 0);
    assert.ok(Array.isArray(data.urls));
    assert.ok(String(data.local).startsWith('http://127.0.0.1:'));

    const qrRes = await fetch(`${ctx.baseUrl}/qr.js`);
    assert.equal(qrRes.status, 200);
    const qrJs = await qrRes.text();
    assert.match(qrJs, /SAIG_QR_SVG/);
  } finally {
    await ctx.close();
  }
});

test('GET /api/prep-sheet and POST /api/prep-sheet/check expose zero financial fields and persist check progress', async () => {
  const ctx = await startTestServer();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/prep-sheet`);
    assert.equal(res.status, 200);
    const sheet = await res.json();
    assert.equal(sheet.ok, true);
    assert.equal(sheet.view, 'prep-sheet');
    assert.ok(Array.isArray(sheet.items) && sheet.items.length >= 6);

    // 严禁暴露任何营业额、利润、单价或账本流水字段
    const rawJson = JSON.stringify(sheet);
    for (const forbiddenKey of [
      'revenue',
      'expense',
      'netProfit',
      'unitPrice',
      'refUnitPrice',
      'amount',
      'entries',
      'ledger',
      'accountId',
      'ownerName',
      'dishForecasts'
    ]) {
      assert.equal(rawJson.includes(`"${forbiddenKey}"`), false, `Leaked sensitive field ${forbiddenKey} in prep-sheet`);
    }

    const firstId = sheet.items[0].ingredientId;
    const checkRes = await fetch(`${ctx.baseUrl}/api/prep-sheet/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ingredientId: firstId, checked: true })
    });
    assert.equal(checkRes.status, 200);
    const checkedSheet = await checkRes.json();
    assert.equal(checkedSheet.checkedCount, 1);
    assert.equal(checkedSheet.items.find((i) => i.ingredientId === firstId)?.checked, true);

    // 再次 GET 仍保持勾选状态，且非目录食材ID被拒绝
    const reget = await fetch(`${ctx.baseUrl}/api/prep-sheet`).then((r) => r.json());
    assert.equal(reget.checkedCount, 1);

    const badCheck = await fetch(`${ctx.baseUrl}/api/prep-sheet/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ingredientId: 'unknown_hack_item', checked: true })
    });
    assert.equal(badCheck.status, 400);
  } finally {
    await ctx.close();
  }
});

test('POST /api/prep-sheet/publish enforces auth and syncs owner quantities without leaking financials; default workbench & compliance check pass', async () => {
  const ctx = await startTestServer();
  try {
    // 1. 未鉴权不可发布覆写备料单
    const unauthPub = await fetch(`${ctx.baseUrl}/api/prep-sheet/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetDate: '2026-12-20', weather: 'sunny_warm', items: [] })
    });
    assert.equal(unauthPub.status, 401);

    // 2. 登录后发布自定义斤两
    const login = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId: 'owner_taoxianju_main', pin: '8818' })
    }).then((r) => r.json());

    const pubRes = await fetch(`${ctx.baseUrl}/api/prep-sheet/publish`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${login.token}`
      },
      body: JSON.stringify({
        targetDate: '2026-12-20',
        weather: 'sunny_warm',
        items: [{ ingredientId: 'pork_belly', finalQty: 28.5 }]
      })
    });
    assert.equal(pubRes.status, 200);
    const published = await pubRes.json();
    assert.equal(published.targetDate, '2026-12-20');
    assert.equal(published.weather.id, 'sunny_warm');
    assert.equal(published.items.find((i) => i.ingredientId === 'pork_belly')?.quantity, 28.5);

    // 3. 验证前端默认不劫持至极简模式，且新增前端文件合规扫描全过
    const agentSimple = fs.readFileSync(path.join(PROJECT_ROOT, 'public/agent-simple.js'), 'utf8');
    assert.match(agentSimple, /店主门店工作台/);
    assert.match(agentSimple, /极简记账对话/);
    assert.match(agentSimple, /else\s*\{\s*setMode\('pro'\)/);

    for (const rel of ['public/index.html', 'public/app.js', 'public/agent-simple.js', 'public/qr.js']) {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8');
      const chk = checkComplianceText(content);
      assert.equal(chk.ok, true, `Prohibited terms in ${rel}: ${JSON.stringify(chk.hits)}`);
    }
  } finally {
    await ctx.close();
  }
});
