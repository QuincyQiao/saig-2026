import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { scryptSync } from 'node:crypto';
import { getShareBaseUrl } from '../server.mjs';
import { composeLetterDraft, evaluateFidelity, INTERVIEW_STEPS } from '../lib/letterComposer.mjs';
import { renderQRCodeSvg } from '../lib/qrcode.mjs';
import { startTestServer } from './http.mjs';

const read = file => fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const prefix = '/saig26/run/33/~room-test';
const passphrase = '十年后再来读信';
const letterText = '我还记得那年窗前的那一片晚霞。';
const payload = { ownerConfirmed: true, passphrase, letterText };
const post = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'markyin-prod-'));
  const { server, baseUrl, fetch, store } = await startTestServer(dir, false);
  t.after(() => {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return { store, baseUrl, request: (route, opts) => fetch(baseUrl + route, opts) };
}

test('保留网关注入字面行；只替换 HTTP 回环主机，保留房间、协议和端口', t => {
  const source = read('server.mjs');
  const literal = 'return `${proto}://${host}`;';
  assert.equal(source.split(literal).length, 2);
  assert.ok(source.includes("const host = process.env.HOST || '0.0.0.0'"));
  const injected = source.slice(source.indexOf('function getBaseUrl'), source.indexOf('function extractAuth'))
    .replace(literal, 'return `${proto}://${host}' + prefix + '`;').replace('export function', 'function');
  const share = Function('os', injected + '\nreturn getShareBaseUrl;')(os);
  const ipv4 = address => ({ family: 'IPv4', address, internal: false });
  t.mock.method(os, 'networkInterfaces', () => ({
    lo0: [{ ...ipv4('127.0.0.1'), internal: true }], utun0: [ipv4('100.64.1.1')],
    en0: [{ family: 'IPv6', address: '::1' }, ipv4('192.168.10.7')],
  }));
  for (const host of ['localhost:8833', '127.0.0.1:8833', undefined]) {
    assert.equal(share({ headers: { host } }, 8833), 'http://192.168.10.7:8833' + prefix);
  }
  for (const host of ['localhost.example.test', '127.0.0.10', '10.0.1.5:8080', 'example.test']) {
    assert.equal(share({ headers: { host } }), 'http://' + host + prefix);
  }
  for (const host of ['localhost', 'example.test']) {
    assert.equal(share({ headers: { host, 'x-forwarded-proto': 'https' } }), 'https://' + host + prefix);
  }
  os.networkInterfaces.mock.mockImplementation(() => ({}));
  assert.equal(getShareBaseUrl({ headers: {} }, 8833), 'http://127.0.0.1:8833');
});

test('首页、卡片、404、解锁与授权在根路径及房间下均可解析', async t => {
  const { request } = await fixture(t);
  const { capsule } = await (await request('/api/capsules', post(payload))).json();
  const home = await (await request('/')).text();
  const card = await (await request('/capsule/' + capsule.id)).text();
  const missing = await request('/capsule/missing');
  assert.equal(missing.status, 404);
  const errorPage = await missing.text();
  for (const source of [home, card, errorPage, read('public/app.js'), read('public/demo-autoplay.js')]) {
    assert.doesNotMatch(source, /(?:href=|src=|fetch\()['"`]\//);
  }
  assert.doesNotMatch(read('public/demo-autoplay.js'), /ownerConfirmCheckbox|confirmSealBtn/);
  assert.doesNotMatch(read('一页说明.md'), /file:\/\/|\/Users\/|\/Volumes\//);
  for (const room of ['', prefix]) {
    const root = 'https://gateway.test' + room + '/';
    const page = root + 'capsule/' + capsule.id;
    for (const [html, url, back] of [[home, root, './'], [card, page, '../'], [errorPage, page, '../']]) {
      assert.ok(html.includes('href="' + back + '"'));
      assert.equal(new URL(back, url).href, root);
      assert.ok(html.includes('href="' + back + 'styles.css"'));
      for (const [, file] of html.matchAll(/(?:href="|src="|from ')([^"']+\.(?:js|css))["']/g)) {
        const resolved = new URL(file, url);
        assert.ok(resolved.href.startsWith(root));
        assert.equal((await request(resolved.pathname.slice(room.length))).status, 200);
      }
    }
    for (const action of ['unlock', 'visibility']) {
      assert.ok(card.includes("fetch('../api/capsules/' + encodeURIComponent(boot.capsuleId) + '/" + action + "'"));
      const url = new URL('../api/capsules/' + capsule.id + '/' + action, page);
      assert.equal(url.href, root + 'api/capsules/' + capsule.id + '/' + action);
      const res = await request(url.pathname.slice(room.length), post({ passphrase, visibility: 'private' }));
      assert.equal(res.status, 200);
      assert.equal((await res.json()).capsule.letterText, letterText);
    }
  }
});

test('三分钟访谈保留换行与标点，改写后逐字匹配率下降', () => {
  assert.equal(INTERVIEW_STEPS.length, 5);
  assert.equal(INTERVIEW_STEPS.reduce((sum, step) => sum + step.targetSeconds, 0), 120);
  const draft = composeLetterDraft({
    step1_moment: '窗前  有风！', step2_smallThing: '在站台\n我没等到他。',
    step3_keywords: ['勇气'], step4_question: '你还好吗？', elapsedSeconds: 180,
  });
  assert.ok(draft.fullLetter.includes('在站台\n我没等到他。'));
  assert.ok(draft.fullLetter.includes('窗前  有风！'));
  assert.equal(draft.fidelityReport.exactCount, 4);
  const report = evaluateFidelity(draft.fullLetter.replace('没等到', '等到'), draft.answers);
  assert.equal(report.fidelityScore, 75);
  assert.equal(report.anchors[1].exactMatch, false);
  assert.equal(evaluateFidelity('', {}).fidelityScore, 0);
});

test('封存、解锁、卡页及 NFC 接口使用同一 LAN URL，二进制只包含地址，封面与配图带有 AI 标识', async t => {
  const { request, baseUrl } = await fixture(t);
  t.mock.method(os, 'networkInterfaces', () => ({ en1: [{ family: 'IPv4', address: '10.2.3.4', internal: false }] }));
  const sealed = await (await request('/api/capsules', post(payload))).json();
  const id = sealed.capsule.id;
  const url = baseUrl.replace('127.0.0.1', '10.2.3.4') + '/capsule/' + id;
  const api = '/api/capsules/' + id;
  const unlocked = await (await request(api + '/unlock', post({ passphrase }))).json();
  const kit = await (await request(api + '/nfc')).json();
  const page = await (await request('/capsule/' + id)).text();
  assert.ok(page.includes(url));
  assert.ok(page.includes('downloadNdefBtn'));
  for (const item of [sealed, unlocked, kit]) {
    assert.equal(item.nfcUrl, url);
    assert.equal(item.ndef.webNfcJson.records[0].data, url);
    assert.equal(item.qrSvg.match(/<path d="([^"]+)/)[1], renderQRCodeSvg(url).match(/<path d="([^"]+)/)[1]);
    const raw = Buffer.from(item.ndef.ndefHex.replaceAll(' ', ''), 'hex');
    assert.deepEqual([...raw.subarray(0, 5)], [0xd1, 1, raw.length - 4, 0x55, 3]);
    assert.equal('http://' + raw.subarray(5).toString(), url);
    assert.ok(item.ndef.fitsNtag215);
  }
  for (const svg of [sealed.artSvg, unlocked.artSvg, await (await request(api + '/svg')).text()]) {
    assert.match(svg, /<metadata>[\s\S]*aiGenerated>true/);
    assert.match(svg, /data-ai-label="true"[\s\S]*<text [^>]+>AI 辅助生成矢量插画/);
  }
});

test('随机盐 scrypt，连续错试跨接口限流，冷却结束可启封', async t => {
  const { request, store } = await fixture(t);
  const first = store.sealCapsule(payload);
  const second = store.sealCapsule(payload);
  const saved = store.findById(first.capsule.id);
  assert.notEqual(saved.passphraseSalt, store.findById(second.capsule.id).passphraseSalt);
  assert.equal(saved.passphraseHash, scryptSync(passphrase, saved.passphraseSalt, 32).toString('hex'));
  assert.ok(!JSON.stringify(saved).includes(passphrase));
  const api = '/api/capsules/' + saved.id;
  const now = Date.now();
  t.mock.method(Date, 'now', () => now);
  for (const endpoint of ['/unlock', '/visibility', '/svg', '', '/unlock']) {
    const opts = endpoint === '' || endpoint === '/svg'
      ? { headers: { 'X-Capsule-Passphrase': 'wrong' } } : post({ passphrase: 'wrong' });
    assert.equal((await request(api + endpoint, opts)).status, 403);
  }
  const limited = await request(api + '/unlock', post({ passphrase }));
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('retry-after'), '60');
  assert.ok(!(await limited.text()).includes(letterText));
  assert.equal((await request(api + '/visibility', post({ passphrase }))).status, 429);
  assert.equal((await request(api, { headers: { 'X-Capsule-Token': first.ownerToken } })).status, 200);
  Date.now.mock.mockImplementation(() => now + 61_000);
  assert.equal((await request(api + '/unlock', post({ passphrase }))).status, 200);
});

test('只公开定稿，不泄露删去的访谈原话，撤回立即恢复所有正文接口 403', async t => {
  const { request } = await fixture(t);
  const secret = '从草稿删除的私人经历';
  const { capsule, ownerToken } = await (await request('/api/capsules', post({
    ...payload, answers: { step2_smallThing: secret }, publicConsent: true, visibility: 'public',
  }))).json();
  const api = '/api/capsules/' + capsule.id;
  const detail = '/api/public/capsules/' + capsule.id;
  const page = '/capsule/' + capsule.id;
  assert.equal((await request(detail)).status, 403);
  assert.equal((await request(api + '/visibility', post({ ownerToken, visibility: 'public', publicConsent: true }))).status, 200);
  for (const url of [api, detail, api + '/preview', page, '/api/public/capsules']) {
    const res = await request(url);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const text = await res.text();
    assert.ok(text.includes(letterText));
    assert.ok(!text.includes(secret));
  }
  assert.equal((await request(api + '/visibility', post({ ownerToken, visibility: 'private' }))).status, 200);
  for (const url of [api, detail, api + '/preview', api + '/svg?full=1']) {
    const res = await request(url);
    assert.equal(res.status, 403);
    assert.ok(!(await res.text()).includes(letterText));
  }
  assert.ok(!(await (await request(page)).text()).includes(letterText));
  assert.deepEqual((await (await request('/api/public/capsules')).json()).capsules, []);
});
