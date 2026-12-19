// ④ 印刷出图：设计稿 + 尺寸表 → 带出血、裁切线、材质标注的 PDF（本机生成，设计稿不外传）
import { compile, filename } from './pdf.mjs';
import { validate, defaults } from './table.mjs';
import { parseImage, inspect } from './image.mjs';
import { face } from './font.mjs';
import { designSvg } from '../../src/prepress-design.js';
import { themes } from '../../src/design.js';

export { defaults, validate };
export { parseFlexibleCsv, validateState } from './table.mjs';
const pick = (r) => ({ id: r.id, name: r.name, w: Number(r.w), h: Number(r.h), bleed: Number(r.bleed), safe: Number(r.safe), material: r.material, process: r.process, min: Number(r.min) });

function designBuffer(row, ctx, design) {
  if (Buffer.isBuffer(design)) return design;
  if (design != null && typeof design !== 'string') throw Object.assign(Error('设计稿无效'), { status: 422 });
  if (design && typeof design === 'string') {
    if (design.startsWith('<')) return Buffer.from(design, 'utf8');
    const m = /^data:image\/(png|jpeg|jpg|svg\+xml);base64,([A-Za-z0-9+/=]+)$/.exec(design);
    if (!m) throw Object.assign(new Error('设计稿需为 PNG、JPEG 或 SVG'), { status: 400 });
    return Buffer.from(m[2], 'base64');
  }
  return Buffer.from(designSvg(row, themes[ctx.theme] || themes[0], ctx.title || '活动', ctx.kind || '活动'), 'utf8');
}

export function checkRow(rowIn, ctx = {}, design = null) {
  const [row] = validate([pick(rowIn)]);
  const font = face();
  const img = parseImage(designBuffer(row, ctx, design), font);
  const r = inspect(row, img);
  font.encode([row.name,row.material,row.process].join(' '));
  return { id: row.id, type: r.type, dpi: r.dpi ? Math.floor(r.dpi * 10) / 10 : null, ok: r.ok, min: row.min, fallbackChars: font.fallbackChars };
}

export function makePdf(rowIn, ctx = {}, design = null) {
  const [row] = validate([pick(rowIn)]);
  const font = face();
  const pdf = compile(row, designBuffer(row, ctx, design), font);
  return { name: filename(row), pdf, fallbackChars: font.fallbackChars };
}
