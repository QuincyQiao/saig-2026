// 渲染入口：任何产物输出前都强制过一遍合规自检（命中即抛 422，不产出文件）
import { ASSETS, assetById } from './designs.mjs';
import { collectText } from './scene.mjs';
import { renderSVG } from './svg.mjs';
import { renderPDF } from './pdf.mjs';
import { checkText, ComplianceError } from './compliance.mjs';
import { assertCopy } from './copy.mjs';

export function buildDoc(id, copy) {
  const a = assetById(id);
  if (!a) { const e = new Error(`未知图片：${id}`); e.status = 404; throw e; }
  const doc = a.build(copy);
  const hits = [];
  for (const t of collectText(doc.nodes)) hits.push(...checkText(t, `${id} 画面文字`));
  if (hits.length) throw new ComplianceError(hits);
  return doc;
}
export function svgFor(id, copy) {
  assertCopy(copy);
  return renderSVG(buildDoc(id, copy));
}
export function pdfFor(id, copy) {
  assertCopy(copy);
  const doc = buildDoc(id, copy);
  return renderPDF([doc], { id, title: doc.title });
}
export function xhsBundlePdf(copy) {
  assertCopy(copy);
  const docs = ASSETS.filter((a) => a.kind === 'xhs').map((a) => buildDoc(a.id, copy));
  return renderPDF(docs, { id: 'xhs-bundle', title: '小红书图文 6 张合集（AI 辅助生成图片 · 合规标识）' });
}
export function xhsPostText(copy) {
  const p = copy.xhs.post;
  return `${p.title}\n\n${p.body}\n\n${p.tags.join(' ')}\n`;
}
