import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  exportProvenanceMarkdown
} from '../src/compliance.mjs';
import { generateThreePatterns } from '../src/svg-patterns.mjs';
import { generatePrintSvg } from '../src/print-layout.mjs';
import { generatePrintPdf } from '../src/pdf-generator.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const samplesDir = path.join(rootDir, 'samples');

const SAMPLE_CONFIGS = [
  {
    dirName: '01-巴公房子红砖斜角',
    presetId: 'bagong_house',
    paletteId: 'vintage_red_brick',
    heroStyleId: 'woodcut_engraving'
  },
  {
    dirName: '02-江汉关百年钟楼',
    presetId: 'jianghan_customs',
    paletteId: 'jiangtan_cyan',
    heroStyleId: 'flat_geometric'
  },
  {
    dirName: '03-黎黄陂路里份拱门',
    presetId: 'lihuangpi_archway',
    paletteId: 'warm_gold_foil',
    heroStyleId: 'emblem_pattern'
  }
];

fs.mkdirSync(samplesDir, { recursive: true });

const manifestRows = [];

for (let i = 0; i < SAMPLE_CONFIGS.length; i++) {
  const cfg = SAMPLE_CONFIGS[i];
  const outDir = path.join(samplesDir, cfg.dirName);
  fs.mkdirSync(outDir, { recursive: true });

  const themeSpec = buildThemeSpec({ presetId: cfg.presetId });
  const palette = resolvePalette(cfg.paletteId);
  const projectId = `SAMPLE-0${i + 1}`;
  const patterns = generateThreePatterns(themeSpec, palette, projectId);
  const project = {
    id: projectId,
    createdAt: '2026-12-18T11:30:00.000Z',
    themeSpec,
    palette,
    aiLabel: AIGC_LABEL,
    patterns
  };
  const provenance = buildProvenanceRecords(project);

  // 1. Save all 3 pattern SVGs
  for (const p of patterns) {
    const fname = `图案-${p.styleName}.svg`;
    fs.writeFileSync(path.join(outDir, fname), p.svg, 'utf8');
  }

  // 2. Save print-ready SVGs and binary PDFs for all 3 products using the hero style
  const heroPattern = patterns.find((p) => p.styleId === cfg.heroStyleId) || patterns[0];
  for (const productId of Object.keys(PRODUCT_SPECS)) {
    const spec = PRODUCT_SPECS[productId];
    const svgFront = generatePrintSvg(productId, heroPattern, themeSpec, palette, {
      side: 'front',
      showGuides: true
    });
    fs.writeFileSync(
      path.join(outDir, `印刷稿-${spec.name}-${spec.trimWidthMm}x${spec.trimHeightMm}mm-出血${spec.bleedMm}mm.svg`),
      svgFront,
      'utf8'
    );

    if (productId === 'postcard') {
      const svgBack = generatePrintSvg('postcard', heroPattern, themeSpec, palette, {
        side: 'back',
        showGuides: true
      });
      fs.writeFileSync(
        path.join(outDir, `印刷稿-${spec.name}-背面邮票与故事-${spec.trimWidthMm}x${spec.trimHeightMm}mm-出血${spec.bleedMm}mm.svg`),
        svgBack,
        'utf8'
      );
    }

    const pdfBuf = generatePrintPdf(productId, heroPattern, themeSpec, palette);
    fs.writeFileSync(
      path.join(outDir, `印刷稿-${spec.name}-${spec.trimWidthMm}x${spec.trimHeightMm}mm-出血${spec.bleedMm}mm.pdf`),
      pdfBuf
    );
  }

  // 3. Save provenance CSV & Markdown
  fs.writeFileSync(path.join(outDir, '素材来源与合规登记表.csv'), exportProvenanceCsv(provenance), 'utf8');
  fs.writeFileSync(path.join(outDir, '素材来源与合规登记表.md'), exportProvenanceMarkdown(project, provenance), 'utf8');

  manifestRows.push({
    dir: cfg.dirName,
    theme: themeSpec.name,
    palette: palette.name,
    heroStyle: heroPattern.styleName,
    files: fs.readdirSync(outDir).sort()
  });
}

// Write top-level samples index README
const indexLines = [
  '# 离线交付样例总览（samples/）',
  '',
  `> 所有图案与印刷稿均为纯本地程序生成，100% 标注「${AIGC_LABEL}」，矢量图形均为程序原创，史料页码与版权自查见各组登记表。`,
  '',
  '| 套装目录 | 江岸老街主题 | 配色方案 | 印刷打样主选风格 | 包含交付文件数 |',
  '| --- | --- | --- | --- | --- |',
  ...manifestRows.map(
    (r) => `| \`${r.dir}/\` | ${r.theme} | ${r.palette} | ${r.heroStyle} | ${r.files.length} 个（3套主图案SVG + 3款产品印刷SVG/PDF + 素材来源CSV/MD） |`
  ),
  ''
];
fs.writeFileSync(path.join(samplesDir, 'README.md'), indexLines.join('\n'), 'utf8');

console.log(`已生成 3 套完整离线交付样例至: ${samplesDir}`);
for (const r of manifestRows) {
  console.log(`- ${r.dir}: ${r.files.length} files`);
}
