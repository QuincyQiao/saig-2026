// 「一键 AI 标识与极限词合规体检」：逐图检查显式角标、隐式元数据、违禁词、原创性与印刷规格
import { ASSETS } from './designs.mjs';
import { svgFor, pdfFor, xhsPostText } from './render.mjs';
import { pdfInfo, UNIT_PT } from './pdf.mjs';
import { checkText, checkDeep, checkOriginalSVG } from './compliance.mjs';
import { AI_LABEL, AI_LABEL_LINE1, AI_LABEL_MIN_RATIO } from './aigc.mjs';
import { SPECS } from './designs.mjs';
import { checkGlyphCoverage } from './fonts.mjs';

const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export function svgTexts(svg) {
  const out = [];
  for (const m of svg.matchAll(/data-text="([^"]*)"/g)) out.push(unesc(m[1]));
  const t = /<title>([\s\S]*?)<\/title>/.exec(svg);
  if (t) out.push(unesc(t[1]));
  return out;
}
export function svgAigc(svg) {
  const m = /<aigc:AIGC>([\s\S]*?)<\/aigc:AIGC>/.exec(svg);
  try { return m ? JSON.parse(unesc(m[1])) : null; } catch { return null; }
}

const specFor = (kind) => (kind === 'poster' ? SPECS.A2 : kind === 'menu' ? SPECS.A3 : SPECS.XHS);

export function auditSvg(asset, svg) {
  const spec = specFor(asset.kind);
  const checks = [];
  const add = (key, label, ok, detail = '') => checks.push({ key, label, ok: !!ok, detail });
  const badge = /data-aigc-badge="([^"]+)"[^>]*data-label-size="([\d.]+)" data-short-side="([\d.]+)"/.exec(svg);
  const texts = svgTexts(svg);
  add('badge', '画面显式角标「AI 辅助生成图片 · 合规标识」', badge && unesc(badge[1]) === AI_LABEL && texts.includes(AI_LABEL_LINE1) && texts.some((t) => t.startsWith('合规标识')), badge ? '角标已绘制于成品线内角落' : '缺少角标');
  const ratio = badge ? +badge[2] / +badge[3] : 0;
  add('ratio', `角标文字高度 ≥ 画面最短边 ${AI_LABEL_MIN_RATIO * 100}%`, ratio >= AI_LABEL_MIN_RATIO, `实测 ${(ratio * 100).toFixed(2)}%`);
  const meta = svgAigc(svg);
  add('svgMeta', 'SVG 元数据隐式标识（AIGC 字段）', meta && meta.Label === '1' && meta.ContentProducer && meta.ProduceID && svg.includes(`data-aigc="${AI_LABEL}"`), meta ? `ProduceID ${meta.ProduceID}` : '缺少 AIGC 元数据');
  const hits = texts.flatMap((t) => checkText(t, asset.id));
  add('banned', '极限词 / 功效词 / 假评价 0 命中', hits.length === 0, hits.length ? hits.map((h) => h.word).join('、') : `扫描 ${texts.length} 段画面文字`);
  const orig = checkOriginalSVG(svg);
  add('original', '原创矢量：无位图 / 无外链 / 无他人素材', orig.length === 0, orig.join('；') || '全部插画为代码原创绘制');
  const sizeOk = svg.includes(`data-trim="${spec.trimW}x${spec.trimH}"`) && svg.includes(`data-bleed="${spec.bleed}"`)
    && svg.includes(`width="${spec.trimW + 2 * spec.bleed}${spec.unit === 'mm' ? 'mm' : ''}"`);
  add('size', asset.kind === 'xhs' ? '3:4 竖版 900×1200' : `成品 ${spec.trimW}×${spec.trimH}mm + 四边 ${spec.bleed}mm 出血`, sizeOk, `${spec.trimW + 2 * spec.bleed}×${spec.trimH + 2 * spec.bleed}${spec.unit}`);
  const cov = checkGlyphCoverage(texts);
  const noGarbled = !svg.includes('\uFFFD');
  const hasGlyphs = svg.includes('<use href="#') || (svg.includes('PingFang SC') && svg.includes('Microsoft YaHei'));
  add('glyphs', '中文字形完整（零缺字 / 零乱码）', cov.ok && noGarbled && hasGlyphs, cov.mode === 'outline' ? `已转曲 ${cov.coveredChars}/${cov.totalChars} 字` : '全平台安全字体回退链');
  return checks;
}

export function auditPdf(asset, pdf) {
  const spec = specFor(asset.kind);
  const checks = [];
  const add = (key, label, ok, detail = '') => checks.push({ key, label, ok: !!ok, detail });
  const { info, boxes, xmp } = pdfInfo(pdf);
  let meta = null;
  try { meta = JSON.parse(info.AIGC || 'null'); } catch { /* */ }
  add('pdfMeta', 'PDF 元数据隐式标识（Info /AIGC + XMP aigc:AIGC）', meta && meta.Label === '1' && (info.Subject || '').includes(AI_LABEL) && xmp.includes('aigc:AIGC') && xmp.includes(AI_LABEL), meta ? `ProduceID ${meta.ProduceID}` : '缺少');
  const k = UNIT_PT[spec.unit];
  const tb = boxes.TrimBox || [], bb = boxes.BleedBox || [];
  const near = (a, b) => Math.abs(a - b) < 0.6;
  const trimOk = tb.length === 4 && near(tb[2] - tb[0], spec.trimW * k) && near(tb[3] - tb[1], spec.trimH * k);
  const bleedOk = bb.length === 4 && near(bb[2] - bb[0], (spec.trimW + 2 * spec.bleed) * k) && near(bb[3] - bb[1], (spec.trimH + 2 * spec.bleed) * k);
  const marks = spec.bleed ? pdf.includes('/Separation /All') : true;
  add('pdfBoxes', spec.bleed ? 'PDF TrimBox / BleedBox / 裁切线' : 'PDF 页面尺寸 3:4', trimOk && bleedOk && marks, `Trim ${((tb[2] - tb[0]) / k).toFixed(1)}×${((tb[3] - tb[1]) / k).toFixed(1)}${spec.unit}`);
  const metaHits = checkDeep({ title: info.Title }, asset.id);
  add('pdfBanned', 'PDF 标题/元数据违禁词 0 命中', metaHits.length === 0, metaHits.map((h) => h.word).join('、'));
  return checks;
}

export function auditAll(copy) {
  const items = ASSETS.map((a) => {
    let checks;
    try {
      checks = [...auditSvg(a, svgFor(a.id, copy)), ...auditPdf(a, pdfFor(a.id, copy))];
    } catch (e) {
      checks = [{ key: 'render', label: '渲染（含合规拦截）', ok: false, detail: e.message }];
    }
    return { id: a.id, name: a.name, kind: a.kind, ok: checks.every((c) => c.ok), checks };
  });
  const postHits = checkText(xhsPostText(copy), '小红书正文');
  const copyHits = checkDeep(copy);
  const passed = items.filter((i) => i.ok).length;
  return {
    at: new Date().toISOString(),
    total: items.length,
    passed,
    ok: passed === items.length && postHits.length === 0 && copyHits.length === 0,
    summary: `${passed}/${items.length} 图全检通过；正文与话题 ${postHits.length ? '命中 ' + postHits.length + ' 处' : '0 命中'}；全部文案 ${copyHits.length ? '命中 ' + copyHits.length + ' 处' : '0 命中'}`,
    post: { ok: postHits.length === 0, hits: postHits },
    copy: { ok: copyHits.length === 0, hits: copyHits },
    items,
  };
}
