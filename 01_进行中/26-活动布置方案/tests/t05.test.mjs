import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAppServer } from '../server.mjs';
import { encodePNG } from '../lib/t05/png.mjs';
import * as D from '../src/design.js';
import { rmbUpper } from '../src/quote27/rmb.mjs';
import { lineCents, totals } from '../src/quote27/calc.mjs';

// 160×120 合成图：浅灰背景 + 一个装置色块
function png({ color = [31, 92, 78], cut = 0 } = {}) {
  const W = 160, H = 120, data = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 3, inBox = x >= 40 && x < 120 - cut && y >= 30 && y < 95;
    const c = inBox ? color : [220, 218, 212];
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
  }
  return 'data:image/png;base64,' + encodePNG({ width: W, height: H, data }).toString('base64');
}

describe('T05 四步打通：报价核对 / 施工打卡 / 印刷出图 / 项目持久化', () => {
  let server, base, tmp;
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fn26-t05-'));
    server = createAppServer({ dataDir: tmp, env: { ...process.env, SAIG_AI_OFFLINE: '1' } }).server;
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => { await new Promise((r) => server.close(r)); fs.rmSync(tmp, { recursive: true, force: true }); });

  it('② 报价核对：模拟 5 处错漏（面积、单价、漏项、税点、大小写）全部揪出，一键修正后归零', async () => {
    const s = D.generate(D.fresh(0));
    D.addItem(s, 'ledscreen');
    const draft = D.quoteDraft(s);
    const ai = draft.rows.findIndex((r) => r.mode === 'area');
    draft.rows[ai].area = Number((draft.rows[ai].area * 0.8).toFixed(3));
    const pi = draft.rows.findIndex((r, i) => r.mode === 'count' && i !== ai);
    draft.rows[pi].unitCents = Math.round(draft.rows[pi].unitCents * 1.2);
    draft.rows[pi].subtotalCents = lineCents(draft.rows[pi]);
    draft.rows.splice(draft.rows.findIndex((r) => r.name.startsWith('展陈桌')), 1);
    draft.taxRate = 3;
    Object.assign(draft, totals(draft.rows, draft.taxRate));
    draft.uppercase = rmbUpper(draft.totalCents + 10000);
    const out = await (await post('/api/t05/quote-audit', { scene: s, draft, variant: 'A' })).json();
    assert.equal(out.ok, false);
    for (const g of ['面积或尺寸算错', '单价偏离价目表', '漏掉点位', '税点不对', '大小写金额不一致']) assert.ok(out.groups.includes(g), g);
    assert.equal(out.verdict.decision, 'QUOTE_FIX_NEEDED');
    assert.match(out.verdict.verdict_label, /^找到 \d+ 处问题/);
    const fixed = { ...out.fixed, rows: out.fixed.rows.map((r) => ({ ...r })) };
    const again = await (await post('/api/t05/quote-audit', { scene: s, draft: fixed })).json();
    assert.equal(again.ok, true);
    assert.equal(again.upperCheck.expected, D.bill(s).uppercase);
    const list = (await (await fetch(base + '/api/t05/quote-audit')).json()).records;
    assert.equal(list.length, 2);
  });

  it('③ 施工打卡：已装好 / 缺项 / 与效果图不符 自动判定，可改判，进度落盘', async () => {
    const ref = png();
    const cases = [['P01', png(), 'done'], ['P02', png({ cut: 50 }), 'missing'], ['P03', png({ color: [200, 70, 40] }), 'mismatch']];
    for (const [pointId, photo160, want] of cases) {
      const out = await (await post('/api/t05/checkins', { variant: 'A', pointId, pointName: '测试点位', photo160, ref160: ref, photo: photo160 })).json();
      assert.equal(out.record.status, want, pointId);
      assert.ok(out.record.detail.length > 4 && out.notice.includes('仅限项目内部'));
    }
    const recs = (await (await fetch(base + '/api/t05/checkins')).json()).records;
    assert.equal(recs.length, 3);
    const ov = await (await post(`/api/t05/checkins/${recs[0].id}/override`, { status: 'done' })).json();
    assert.equal(ov.record.label, '已装好');
    const bad = await post('/api/t05/checkins', { pointId: 'P01', photo160: 'data:image/jpeg;base64,xx', ref160: ref });
    assert.ok(bad.status >= 400);
  });

  it('④ 印刷出图：单项 PDF 带出血、裁切线、材质标注并按编号命名；批量打包 10 份', async () => {
    const s = D.generate(D.fresh(0));
    const rows = D.printItems(s);
    const res = await post('/api/t05/prepress/pdf', { row: rows[0], ctx: { theme: s.theme, title: s.title, kind: s.kind } });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/pdf');
    const name = decodeURIComponent(res.headers.get('x-file-name'));
    assert.equal(name, `HN-01_主背景板_${rows[0].w}x${rows[0].h}mm_哑光喷绘布.pdf`);
    const pdf = Buffer.from(await res.arrayBuffer());
    assert.equal(pdf.subarray(0, 8).toString('latin1'), '%PDF-1.4');
    const text = pdf.toString('latin1');
    assert.ok(text.includes('/TrimBox') && text.includes('/BleedBox') && text.includes('% Crop Marks'));
    const low = await post('/api/t05/prepress/pdf', { row: rows[6], design: png() });
    assert.equal(low.status, 422, '低清图应被拦下');
    const proof = { row: rows[6], ctx: { theme: 1, title: s.title, kind: s.kind } };
    const { result } = await (await post('/api/t05/prepress/check', proof)).json();
    assert.ok(result.ok && result.needsReview);
    assert.equal((await post('/api/t05/prepress/pdf', proof)).status, 409);
    const release = { ...proof, operator: '印前负责人', confirmed: true, note: '已按正确尺寸重新出样', proofKey: result.proofKey };
    assert.equal((await post('/api/t05/prepress/release', release)).status, 200);
    const zipRes = await post('/api/t05/prepress/batch', { rows: rows.slice(0, 10), ctx: { theme: 1, title: s.title, kind: s.kind } });
    assert.equal(zipRes.status, 200);
    const zip = Buffer.from(await zipRes.arrayBuffer());
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    const count = (zip.toString('latin1').match(/%PDF-1\.4/g) || []).length;
    assert.equal(count, 10);
    const items = await (await fetch(base + '/api/t05/prepress/items')).json();
    assert.equal(items.standard.length, 10);
  });

  it('工作台项目（多方案）持久化：保存后重开服务仍在', async () => {
    const a = D.generate(D.fresh(1));
    const b = D.makeVariant(a, 'B', 'cheaper').variant;
    assert.equal((await post('/api/t05/project', { project: { venueIndex: 1, variants: [a, b], active: 1, proposalId: 'P26-001' } })).status, 200);
    const again = createAppServer({ dataDir: tmp, env: { ...process.env, SAIG_AI_OFFLINE: '1' } }).server;
    await new Promise((r) => again.listen(0, '127.0.0.1', r));
    const got = await (await fetch(`http://127.0.0.1:${again.address().port}/api/t05/project`)).json();
    await new Promise((r) => again.close(r));
    assert.equal(got.project.variants.length, 2);
    assert.equal(got.project.variants[1].name, '方案 B');
  });
});
