import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { ASSETS } from '../lib/designs.mjs';
import { svgFor, pdfFor, xhsBundlePdf, buildDoc } from '../lib/render.mjs';
import { DEFAULT_COPY } from '../lib/copy.mjs';
import { pdfInfo } from '../lib/pdf.mjs';
import { auditSvg, auditPdf, auditAll, svgTexts, svgAigc } from '../lib/audit.mjs';
import { checkText, checkOriginalSVG } from '../lib/compliance.mjs';
import { AI_LABEL, AI_LABEL_LINE1 } from '../lib/aigc.mjs';
import { resetFonts } from '../lib/fonts.mjs';

const MM = 72 / 25.4;
const copy = structuredClone(DEFAULT_COPY);
const posters = ASSETS.filter((a) => a.kind === 'poster');
const xhs = ASSETS.filter((a) => a.kind === 'xhs');

test('交付范围：2 张海报 + 1 张菜单 + 6 张小红书 = 9 张图', () => {
  assert.equal(ASSETS.length, 9);
  assert.equal(posters.length, 2);
  assert.equal(ASSETS.filter((a) => a.kind === 'menu').length, 1);
  assert.equal(xhs.length, 6);
});

test('2 张 A2 竖版海报：成品 420×594mm + 四边 3mm 出血 = 426×600mm', () => {
  const titles = [];
  for (const a of posters) {
    const svg = svgFor(a.id, copy);
    assert.match(svg, /width="426mm" height="600mm" viewBox="0 0 426 600"/);
    assert.match(svg, /data-trim="420x594" data-bleed="3"/);
    titles.push(svgTexts(svg).join('|'));
  }
  assert.ok(titles[0].includes('一碗滚烫的') && titles[0].includes('江城老味道') && titles[0].includes('招牌鱼籽炸酱面'));
  assert.ok(titles[1].includes('晨起一碗热干面') && titles[1].includes('鲜卤配酸梅汤'));
});

test('可印刷 PDF：TrimBox=420×594mm、BleedBox=426×600mm、裁切线、MediaBox 含裁切标记区', () => {
  for (const a of posters) {
    const pdf = pdfFor(a.id, copy);
    assert.equal(pdf.subarray(0, 8).toString(), '%PDF-1.6');
    assert.ok(pdf.subarray(-6).toString().includes('%%EOF'));
    const { boxes, pages } = pdfInfo(pdf);
    assert.equal(pages, 1);
    const [tx0, ty0, tx1, ty1] = boxes.TrimBox;
    const [bx0, by0, bx1, by1] = boxes.BleedBox;
    assert.ok(Math.abs((tx1 - tx0) / MM - 420) < 0.05 && Math.abs((ty1 - ty0) / MM - 594) < 0.05, 'TrimBox');
    assert.ok(Math.abs((bx1 - bx0) / MM - 426) < 0.05 && Math.abs((by1 - by0) / MM - 600) < 0.05, 'BleedBox');
    assert.ok(Math.abs((tx0 - bx0) / MM - 3) < 0.05, '出血 3mm');
    assert.ok(boxes.MediaBox[2] > bx1 && boxes.MediaBox[3] > by1, 'MediaBox 留出裁切线区域');
    assert.ok(pdf.includes('/Separation /All'), '裁切线使用套准色');
  }
});

test('PDF 是合法结构：xref 偏移正确、内容流可解压', () => {
  const pdf = pdfFor('poster-1', copy);
  const s = pdf.toString('latin1');
  const startxref = Number(/startxref\n(\d+)/.exec(s)[1]);
  assert.equal(s.slice(startxref, startxref + 4), 'xref');
  const entries = [...s.slice(startxref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  for (const [i, off] of entries.entries()) assert.ok(s.startsWith(`${i + 1} 0 obj`, off), `对象 ${i + 1} 偏移`);
  const m = /\/Length (\d+) \/Filter \/FlateDecode >>\nstream\n/.exec(s);
  const start = m.index + m[0].length;
  assert.ok(inflateSync(pdf.subarray(start, start + Number(m[1]))).length > 0);
});

test('新菜单：A3 + 出血；含 招牌拌面 / 武汉特色小吃 / 冰镇饮品 / 实惠双人套餐 及价格', () => {
  const svg = svgFor('menu', copy);
  assert.match(svg, /data-trim="297x420" data-bleed="3"/);
  const t = svgTexts(svg);
  for (const k of ['招牌拌面', '武汉特色小吃', '冰镇饮品', '实惠双人套餐']) assert.ok(t.includes(k), k);
  for (const s of copy.menu.sections) for (const it of s.items) assert.ok(t.includes(`¥${it.price}`), `${it.name} 价格`);
  for (const c of copy.menu.combos) assert.ok(t.includes(`¥${c.price}`), `${c.name} 套餐价`);
  const { boxes } = pdfInfo(pdfFor('menu', copy));
  assert.ok(Math.abs((boxes.TrimBox[2] - boxes.TrimBox[0]) / MM - 297) < 0.05);
});

test('6 张小红书图文：3:4 竖版 900×1200，1 封面 + 5 正文，合集 PDF 6 页', () => {
  for (const [i, a] of xhs.entries()) {
    const svg = svgFor(a.id, copy);
    assert.match(svg, /width="900" height="1200" viewBox="0 0 900 1200"/);
    assert.ok(svgTexts(svg).includes(`0${i + 1} / 06`));
  }
  assert.ok(svgTexts(svgFor('xhs-01', copy)).some((t) => t.includes('一碗鱼籽炸酱面')), '封面标题');
  const { pages, info } = pdfInfo(xhsBundlePdf(copy));
  assert.equal(pages, 6);
  assert.ok(info.Subject.includes(AI_LABEL));
});

test('红线3：9 张图全部带显式 AI 角标（文字高度 ≥ 最短边 5%）与 SVG/PDF 元数据隐式标识', () => {
  for (const a of ASSETS) {
    const svg = svgFor(a.id, copy);
    const checks = [...auditSvg(a, svg), ...auditPdf(a, pdfFor(a.id, copy))];
    for (const c of checks) assert.ok(c.ok, `${a.id} ${c.label} ${c.detail}`);
    assert.ok(svgTexts(svg).includes(AI_LABEL_LINE1));
    const meta = svgAigc(svg);
    assert.equal(meta.Label, '1');
    assert.equal(meta.LabelText, AI_LABEL);
    const { info, xmp } = pdfInfo(pdfFor(a.id, copy));
    assert.equal(JSON.parse(info.AIGC).Label, '1');
    assert.ok(xmp.includes('<aigc:AIGC>') && info.Keywords.includes('AIGC'));
  }
});

test('红线1：全部 9 张图画面文字静态扫描 0 命中', () => {
  let n = 0;
  for (const a of ASSETS) for (const t of svgTexts(svgFor(a.id, copy))) { n++; assert.deepEqual(checkText(t), [], `${a.id}: ${t}`); }
  assert.ok(n > 100, `扫描了 ${n} 段文字`);
});

test('红线2：全部插画为原创矢量（无 <image>、无位图、无外链、带原创声明）', () => {
  for (const a of ASSETS) {
    const svg = svgFor(a.id, copy);
    assert.deepEqual(checkOriginalSVG(svg), [], a.id);
    assert.ok(!/https?:\/\/(?!www\.w3\.org|purl\.org)/.test(svg.replace(/xmlns(:\w+)?="[^"]+"/g, '')), `${a.id} 不含外部 URL`);
  }
});

test('渲染器硬拦截：即使绕过保存接口，含违禁词的文案也无法生成图片', () => {
  const bad = structuredClone(copy);
  bad.poster1.titleB = '武汉第一碗';
  assert.throws(() => svgFor('poster-1', bad), (e) => e.status === 422);
  assert.throws(() => pdfFor('poster-1', bad), (e) => e.status === 422);
  const bad2 = structuredClone(copy);
  bad2.xhs.cards[1].points[0] = '碱水面：养胃好消化';
  assert.throws(() => buildDoc('xhs-02', bad2), (e) => e.status === 422);
});

test('一键体检：9/9 全检通过', () => {
  const r = auditAll(copy);
  assert.equal(r.total, 9);
  assert.equal(r.passed, 9);
  assert.ok(r.ok, r.summary);
});

test('无字体回退模式：仍输出带 AI 标识的 SVG/PDF（STSong-Light 标准字体）', () => {
  const prev = process.env.SAIG_NO_FONT_OUTLINE;
  process.env.SAIG_NO_FONT_OUTLINE = '1';
  resetFonts();
  try {
    const svg = svgFor('xhs-01', copy);
    assert.ok(svg.includes(`>${AI_LABEL_LINE1}</text>`));
    const pdf = pdfFor('poster-1', copy);
    assert.ok(pdf.includes('/STSong-Light'));
    for (const c of auditPdf(ASSETS[0], pdf)) assert.ok(c.ok, c.label);
  } finally {
    if (prev === undefined) delete process.env.SAIG_NO_FONT_OUTLINE; else process.env.SAIG_NO_FONT_OUTLINE = prev;
    resetFonts();
  }
});
