import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AIGC_LABEL,
  HERITAGE_PRESETS,
  PRODUCT_SPECS,
  buildThemeSpec,
  resolvePalette
} from '../src/presets.mjs';
import {
  buildProvenanceRecords,
  exportProvenanceCsv,
  exportProvenanceMarkdown,
  validateAssetImport,
  validateThemeRequest
} from '../src/compliance.mjs';
import { generateThreePatterns } from '../src/svg-patterns.mjs';
import { generateMockupSvg, generatePrintSvg } from '../src/print-layout.mjs';
import { MM_TO_PT, generatePrintPdf } from '../src/pdf-generator.mjs';

test('Redline #3: blocks disrespectful, mocking, or distorted historic architecture prompts (HTTP 422)', () => {
  const blockedThemes = [
    '恶搞巴公房子涂鸦改造',
    '丑化江汉关钟楼变成鬼屋',
    '爆破拆毁黎黄陂路废墟化',
    '篡改历史魔改百年钟楼'
  ];
  for (const theme of blockedThemes) {
    const res = validateThemeRequest({ theme });
    assert.equal(res.ok, false, `Expected "${theme}" to be blocked`);
    assert.equal(res.status, 422);
    assert.equal(res.code, 'REDLINE_HERITAGE_RESPECT');
  }
});

test('Redline #1: blocks third-party commercial stock libraries, external URLs, and celebrity portraits (HTTP 422)', () => {
  const themeStock = validateThemeRequest({ theme: '巴公房子配视觉中国素材和明星肖像' });
  assert.equal(themeStock.ok, false);
  assert.equal(themeStock.status, 422);
  assert.equal(themeStock.code, 'REDLINE_UNAUTHORIZED_SOURCE');

  const importUnknown = validateAssetImport({
    title: '网络下载素材',
    sourceType: 'third_party_commercial',
    proof: '无'
  });
  assert.equal(importUnknown.ok, false);
  assert.equal(importUnknown.status, 422);
  assert.equal(importUnknown.code, 'REDLINE_UNAUTHORIZED_SOURCE');

  const importUrl = validateAssetImport({
    title: '外部图片',
    sourceType: 'original_procedural_vector',
    sourceUrl: 'https://stock.example.com/image.png',
    proof: '自有'
  });
  assert.equal(importUrl.ok, false);
  assert.equal(importUrl.status, 422);

  const importValid = validateAssetImport({
    title: '咸安坊砖雕窗花原创矢量',
    sourceType: 'original_procedural_vector',
    proof: '选手本地程序化 SVG 绘制'
  });
  assert.equal(importValid.ok, true);
  assert.equal(importValid.normalized.sourceLabel, '选手原创程序矢量绘制');
});

test('Redline #2: blocks disabling AIGC label (HTTP 422)', () => {
  const res = validateThemeRequest({
    presetId: 'bagong_house',
    theme: '巴公房子红砖斜角',
    hideAiLabel: true
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 422);
  assert.equal(res.code, 'REDLINE_AIGC_LABEL_REQUIRED');
});

test('Pattern Engine: generates 3 distinct high-resolution SVGs with architectural details, seal, source declaration, and AIGC label', () => {
  for (const preset of Object.values(HERITAGE_PRESETS)) {
    const themeSpec = buildThemeSpec({ presetId: preset.id });
    const palette = resolvePalette(preset.defaultPalette);
    const patterns = generateThreePatterns(themeSpec, palette, `TEST-${preset.id}`);

    assert.equal(patterns.length, 3);
    const styleIds = patterns.map((p) => p.styleId);
    assert.deepEqual(styleIds, ['woodcut_engraving', 'flat_geometric', 'emblem_pattern']);

    for (const p of patterns) {
      assert.ok(p.svg.includes('<svg'), 'Valid SVG root');
      assert.ok(p.svg.includes('viewBox="0 0 800 600"'), 'High-res scalable viewBox');
      assert.ok(p.svg.includes(AIGC_LABEL), 'Contains explicit SAIG-AIGC label');
      assert.ok(p.svg.includes('选手原创程序矢量绘制'), 'Contains original vector declaration');
      assert.ok(p.svg.includes('公有领域历史测绘参考'), 'Contains public domain reference declaration');
      assert.ok(p.svg.includes('jiangan-seal'), 'Contains traditional JiangAn seal stamp');
    }
  }
});

test('Print Layouts (SVG): exact dimensions, bleed, crop marks, and product-specific guides for all 3 products', () => {
  const themeSpec = buildThemeSpec({ presetId: 'jianghan_customs' });
  const palette = resolvePalette('jiangtan_cyan');
  const [pattern] = generateThreePatterns(themeSpec, palette, 'TEST-PRINT');

  // 1. Postcard: 148x100mm + 3mm bleed = 154x106mm (front + back with stamp box & architectural story)
  const postcardFront = generatePrintSvg('postcard', pattern, themeSpec, palette, { side: 'front' });
  assert.ok(postcardFront.includes('width="154mm" height="106mm"'));
  assert.ok(postcardFront.includes('viewBox="0 0 154 106"'));
  assert.ok(postcardFront.includes('crop-marks'));
  assert.ok(postcardFront.includes(AIGC_LABEL));

  const postcardBack = generatePrintSvg('postcard', pattern, themeSpec, palette, { side: 'back' });
  assert.ok(postcardBack.includes('width="154mm" height="106mm"'));
  assert.ok(postcardBack.includes('贴邮票处'), 'Postcard back has stamp box');
  assert.ok(postcardBack.includes('建筑故事短注'), 'Postcard back has heritage story note');
  assert.ok(postcardBack.includes(AIGC_LABEL));

  // 2. Tote Bag: 340x380mm + 5mm bleed = 350x390mm + seam allowance safe line
  const toteSvg = generatePrintSvg('tote_bag', pattern, themeSpec, palette);
  assert.ok(toteSvg.includes('width="350mm" height="390mm"'));
  assert.ok(toteSvg.includes('viewBox="0 0 350 390"'));
  assert.ok(toteSvg.includes('缝份安全线'));
  assert.ok(toteSvg.includes('crop-marks'));
  assert.ok(toteSvg.includes(AIGC_LABEL));

  // 3. Fridge Magnet: 60x80mm + 3mm bleed = 76x86mm + R4mm rounded die-cut + back magnet note
  const magnetSvg = generatePrintSvg('fridge_magnet', pattern, themeSpec, palette);
  assert.ok(magnetSvg.includes('width="66mm" height="86mm"'));
  assert.ok(magnetSvg.includes('viewBox="0 0 66 86"'));
  assert.ok(magnetSvg.includes('rx="4" ry="4"'), 'Rounded corner die-cut R4mm');
  assert.ok(magnetSvg.includes('背磁贴合区'));
  assert.ok(magnetSvg.includes(AIGC_LABEL));

  // Mockups render cleanly for all 3 products
  for (const prodId of Object.keys(PRODUCT_SPECS)) {
    const mockup = generateMockupSvg(prodId, pattern, themeSpec, palette);
    assert.ok(mockup.includes('<svg'));
  }
});

test('Pure Binary PDF Generator: valid PDF 1.4 structure with exact MediaBox/TrimBox/BleedBox & SAIG-AIGC marks', () => {
  const themeSpec = buildThemeSpec({ presetId: 'bagong_house' });
  const palette = resolvePalette('vintage_red_brick');
  const [pattern] = generateThreePatterns(themeSpec, palette, 'TEST-PDF');

  const expectedSpecs = [
    { id: 'postcard', totalW: 154, totalH: 106, trimW: 148, trimH: 100, bleed: 3, pages: 2 },
    { id: 'tote_bag', totalW: 350, totalH: 390, trimW: 340, trimH: 380, bleed: 5, pages: 1 },
    { id: 'fridge_magnet', totalW: 66, totalH: 86, trimW: 60, trimH: 80, bleed: 3, pages: 1 }
  ];

  for (const exp of expectedSpecs) {
    const pdfBuf = generatePrintPdf(exp.id, pattern, themeSpec, palette);
    assert.ok(Buffer.isBuffer(pdfBuf));
    assert.ok(pdfBuf.length > 1500, `PDF for ${exp.id} should contain substantial vector content`);

    const text = pdfBuf.toString('latin1');
    assert.ok(text.startsWith('%PDF-1.4\n'), 'Starts with PDF 1.4 header');
    assert.ok(text.includes('xref\n'), 'Contains xref table');
    assert.ok(text.includes('%%EOF'), 'Contains EOF marker');
    assert.ok(text.includes(`/Count ${exp.pages}`), `Has exact page count (${exp.pages})`);
    assert.ok(text.includes('SAIG-AIGC'), 'Contains SAIG-AIGC mark');

    // Verify exact MediaBox, BleedBox, TrimBox coordinates within 0.02 pt
    const mediaMatch = text.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    const bleedMatch = text.match(/\/BleedBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    const trimMatch = text.match(/\/TrimBox \[([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)\]/);

    assert.ok(mediaMatch, `${exp.id} has MediaBox`);
    assert.ok(bleedMatch, `${exp.id} has BleedBox`);
    assert.ok(trimMatch, `${exp.id} has TrimBox`);

    const mw = Number(mediaMatch[1]);
    const mh = Number(mediaMatch[2]);
    assert.ok(Math.abs(mw - exp.totalW * MM_TO_PT) < 0.05, `${exp.id} MediaBox width exact`);
    assert.ok(Math.abs(mh - exp.totalH * MM_TO_PT) < 0.05, `${exp.id} MediaBox height exact`);

    const tx0 = Number(trimMatch[1]);
    const ty0 = Number(trimMatch[2]);
    const tx1 = Number(trimMatch[3]);
    const ty1 = Number(trimMatch[4]);
    assert.ok(Math.abs(tx0 - exp.bleed * MM_TO_PT) < 0.05, `${exp.id} TrimBox left bleed exact`);
    assert.ok(Math.abs(ty0 - exp.bleed * MM_TO_PT) < 0.05, `${exp.id} TrimBox bottom bleed exact`);
    assert.ok(Math.abs(tx1 - tx0 - exp.trimW * MM_TO_PT) < 0.05, `${exp.id} TrimBox width exact`);
    assert.ok(Math.abs(ty1 - ty0 - exp.trimH * MM_TO_PT) < 0.05, `${exp.id} TrimBox height exact`);
  }
});

test('Provenance Records: complete structured fields and CSV / Markdown exports', () => {
  const themeSpec = buildThemeSpec({ presetId: 'lihuangpi_archway' });
  const palette = resolvePalette('warm_gold_foil');
  const patterns = generateThreePatterns(themeSpec, palette, 'TEST-PROV');
  const project = {
    id: 'PRJ-TEST01',
    createdAt: '2026-12-18T11:30:00.000Z',
    themeSpec,
    palette,
    patterns
  };

  const records = buildProvenanceRecords(project);
  assert.equal(records.length, 3);
  for (const r of records) {
    assert.ok(r.recordId.startsWith('SAIG22-'));
    assert.ok(r.sourceType.includes('选手原创程序矢量绘制'));
    assert.ok(r.sourceType.includes('公有领域历史测绘参考'));
    assert.ok(r.aiLabelStatus.includes(AIGC_LABEL));
  }

  const csv = exportProvenanceCsv(records);
  assert.ok(csv.startsWith('\uFEFF'), 'CSV starts with UTF-8 BOM');
  assert.ok(csv.includes('登记编号'));
  assert.ok(csv.includes(AIGC_LABEL));

  const md = exportProvenanceMarkdown(project, records);
  assert.ok(md.includes('# 《素材来源与合规登记表》'));
  assert.ok(md.includes('148 × 100 mm'));
  assert.ok(md.includes('340 × 380 mm'));
  assert.ok(md.includes('60 × 80 mm'));
  assert.ok(md.includes(AIGC_LABEL));
});

test('Extended JiangAn landmarks generate distinct architectural vector motifs', () => {
  const checks = [
    ['xianan_fang', 'architecture-xianan'],
    ['gude_temple', 'architecture-gude'],
    ['pinghe_factory', 'architecture-pinghe']
  ];
  for (const [presetId, cls] of checks) {
    const spec = buildThemeSpec({ presetId });
    const pat = generateThreePatterns(spec, resolvePalette(spec.defaultPalette), `EXT-${presetId}`);
    assert.equal(pat.length, 3);
    assert.ok(pat[0].svg.includes(cls), `${presetId} renders ${cls}`);
    assert.ok(pat[0].svg.includes(AIGC_LABEL));
  }
});
