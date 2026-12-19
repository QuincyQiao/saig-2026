import test from 'node:test';
import assert from 'node:assert/strict';

import {
  INTERVIEW_STEPS,
  VIRTUAL_SAMPLE_SCRIPTS,
  composeLetterDraft,
  evaluateFidelity,
} from '../lib/letterComposer.mjs';
import { generateCommemorativeSvg, generateSealedCoverSvg } from '../lib/svgArt.mjs';
import { buildNfcNdefPackage } from '../lib/nfcNdef.mjs';
import { encodeQRMatrix, renderQRCodeSvg } from '../lib/qrcode.mjs';

test('引导访谈包含 5 步且全部示例均为虚拟人物设定', () => {
  assert.equal(INTERVIEW_STEPS.length, 5);
  assert.ok(VIRTUAL_SAMPLE_SCRIPTS.length >= 3);
  for (const sample of VIRTUAL_SAMPLE_SCRIPTS) {
    assert.match(sample.personaLabel, /虚拟示例/);
  }
});

test('信件整理 3 分钟内完成且 100% 忠实保留用户原话锚点', () => {
  const input = {
    authorAlias: '测试虚拟人·小禾',
    step1_moment: '此刻在图书馆三楼靠窗位置，刚下完雨空气很清冽，心里难得松弛',
    step2_smallThing: '昨天给阳台那盆迷迭香换了新土，闻到淡淡香气突然笑了出来',
    step3_keywords: ['从容', '专注', '好好吃饭'],
    step4_question: '十年后的你，是否还留着周末独自去散步看云的习惯',
    step5_tone: 'warm',
    elapsedSeconds: 126,
  };

  const draft = composeLetterDraft(input);
  assert.equal(draft.isDraft, true);
  assert.equal(draft.persisted, false);
  assert.equal(draft.withinThreeMinutes, true);
  assert.equal(draft.fidelityReport.fidelityScore, 100);
  assert.equal(draft.fidelityReport.exactCount, draft.fidelityReport.totalAnchors);

  // Verify user's exact words are preserved verbatim in the letter
  assert.ok(draft.fullLetter.includes(input.step1_moment));
  assert.ok(draft.fullLetter.includes(input.step2_smallThing));
  assert.ok(draft.fullLetter.includes(input.step4_question));
  for (const kw of input.step3_keywords) {
    assert.ok(draft.fullLetter.includes(kw));
  }

  // Manual user edit preserves fidelity scoring
  const edited = draft.fullLetter.replace('写下这封信的时候', '在这个安静的傍晚');
  const editedReport = evaluateFidelity(edited, draft.answers);
  assert.equal(editedReport.fidelityScore, 100);
});

test('定制 SVG 纪念配图包含显式 AI 辅助生成标识与合规元数据，且私密封面零泄露', () => {
  const artSvg = generateCommemorativeSvg({
    capsuleId: 'cap-unit-1',
    title: '写给 2036 年的自己',
    authorAlias: '林栖（虚拟示例）',
    sealYear: 2026,
    unlockYear: 2036,
    moodTag: 'hopeful',
    seasonTag: 'autumn',
    keywords: ['从容', '好奇', '留白'],
  });

  assert.ok(artSvg.includes('<svg'));
  assert.ok(artSvg.includes('data-ai-generated="true"'));
  assert.ok(artSvg.includes('AI 辅助生成矢量插画'));
  assert.ok(artSvg.includes('人工智能生成合成内容标识办法'));
  assert.ok(artSvg.includes('从容'));

  const sealedSvg = generateSealedCoverSvg({
    capsuleId: 'cap-secret-1',
    sealYear: 2026,
    unlockYear: 2036,
  });
  assert.ok(sealedSvg.includes('data-ai-generated="true"'));
  assert.ok(sealedSvg.includes('AI 辅助生成矢量插画'));
  assert.ok(sealedSvg.includes('私密封存'));
  assert.ok(!sealedSvg.includes('林栖'));
});

test('NFC NTAG215 NDEF URI 记录编码与 TLV 容量校验正确', () => {
  const httpPkg = buildNfcNdefPackage('http://localhost:8833/capsule/cap-1234abcd', {
    capsuleId: 'cap-1234abcd',
    sealYear: 2026,
    unlockYear: 2036,
  });
  assert.equal(httpPkg.uriPrefixCode, '0x03');
  assert.equal(httpPkg.fitsNtag215, true);
  assert.ok(httpPkg.tlvHex.startsWith('03 '));
  assert.ok(httpPkg.tlvHex.endsWith(' FE'));
  assert.equal(httpPkg.webNfcJson.records[0].recordType, 'url');
  assert.equal(httpPkg.webNfcJson.records[0].data, 'http://localhost:8833/capsule/cap-1234abcd');

  const httpsPkg = buildNfcNdefPackage('https://markyin.example/capsule/cap-1234abcd');
  assert.equal(httpsPkg.uriPrefixCode, '0x04');
  assert.equal(httpsPkg.fitsNtag215, true);
});

test('纯本地零依赖 QR Code 矩阵与 SVG 编码有效', () => {
  const url = 'http://127.0.0.1:8833/capsule/cap-abcdef12';
  const qr = encodeQRMatrix(url);
  assert.ok(qr.version >= 2 && qr.version <= 10);
  assert.equal(qr.size, qr.version * 4 + 17);
  // Top-left finder core (2..4, 2..4) must be dark (1)
  assert.equal(qr.modules[3][3], 1);
  // Dark module at (size - 8, 8)
  assert.equal(qr.modules[qr.size - 8][8], 1);

  const svg = renderQRCodeSvg(url);
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<path d="M'));
  assert.ok(!svg.includes('http://cdn'));
});
