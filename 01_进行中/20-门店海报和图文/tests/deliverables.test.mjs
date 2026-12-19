// 对已落盘的 deliverables/ 做静态全量扫描（交付前最后一道闸）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSETS } from '../lib/designs.mjs';
import { listFiles } from '../lib/export.mjs';
import { auditSvg, auditPdf, svgTexts, svgAigc } from '../lib/audit.mjs';
import { pdfInfo } from '../lib/pdf.mjs';
import { checkText, checkOriginalSVG } from '../lib/compliance.mjs';
import { pngReadText, pngSize, AI_LABEL } from '../lib/aigc.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const D = join(ROOT, 'deliverables');
const files = listFiles(D).map((f) => f.split('\\').join('/'));

test('deliverables/ 已落盘：2 海报 + 1 菜单（SVG+印刷 PDF）+ 6 小红书图 + 合集 PDF + 正文', () => {
  assert.ok(existsSync(D), '请先运行 node scripts/build-deliverables.mjs');
  for (const a of ASSETS) {
    assert.ok(files.includes(`${a.folder}/${a.file}.svg`), a.file);
    if (a.kind !== 'xhs') assert.ok(files.includes(`${a.folder}/${a.file}.pdf`), a.file + '.pdf');
  }
  for (const f of ['小红书/小红书图文-6张合集.pdf', '小红书/小红书正文与话题.txt', 'manifest.json', '合规体检报告.md', '预览.html']) assert.ok(files.includes(f), f);
  const man = JSON.parse(readFileSync(join(D, 'manifest.json'), 'utf8'));
  assert.equal(man.audit.passed, 9);
  assert.equal(man.aiLabel, AI_LABEL);
});

test('落盘 SVG/PDF 逐个通过 AI 标识、尺寸、原创性检查', () => {
  for (const a of ASSETS) {
    const svg = readFileSync(join(D, a.folder, `${a.file}.svg`), 'utf8');
    for (const c of auditSvg(a, svg)) assert.ok(c.ok, `${a.file} ${c.label}`);
    if (a.kind !== 'xhs') for (const c of auditPdf(a, readFileSync(join(D, a.folder, `${a.file}.pdf`)))) assert.ok(c.ok, `${a.file}.pdf ${c.label}`);
  }
  const bundle = pdfInfo(readFileSync(join(D, '小红书/小红书图文-6张合集.pdf')));
  assert.equal(bundle.pages, 6);
  assert.equal(JSON.parse(bundle.info.AIGC).Label, '1');
});

test('静态全量扫描：全部生成产物违禁词 0 命中', () => {
  let scanned = 0;
  const hits = [];
  for (const f of files) {
    const p = join(D, f);
    let texts = [];
    if (f.endsWith('.svg')) {
      const svg = readFileSync(p, 'utf8');
      texts = [...svgTexts(svg), /<desc>([\s\S]*?)<\/desc>/.exec(svg)?.[1] || '', JSON.stringify(svgAigc(svg))];
      assert.deepEqual(checkOriginalSVG(svg), [], f);
    } else if (f.endsWith('.pdf')) {
      const { info, xmp } = pdfInfo(readFileSync(p));
      texts = [...Object.values(info), xmp];
    } else if (f.endsWith('.png')) {
      const meta = pngReadText(readFileSync(p));
      assert.ok(meta.AIGC && JSON.parse(meta.AIGC).Label === '1', `${f} 缺少 PNG AIGC 元数据`);
      assert.equal(meta.Description, AI_LABEL);
      texts = Object.values(meta);
    } else if (/\.(txt|html|json)$/.test(f)) {
      texts = [readFileSync(p, 'utf8')];
    } else continue; // 合规体检报告.md 为规则说明文档，含规则名称，不属于对外发布内容
    for (const t of texts) { scanned++; hits.push(...checkText(t, f)); }
  }
  assert.ok(scanned > 100);
  assert.deepEqual(hits, []);
});

test('若已导出 PNG：小红书 1080×1440（3:4），全部带 AIGC 元数据', () => {
  const pngs = files.filter((f) => f.endsWith('.png'));
  for (const f of pngs.filter((x) => x.startsWith('小红书/'))) {
    const { width, height } = pngSize(readFileSync(join(D, f)));
    assert.equal(width * 4, height * 3, f);
  }
});
