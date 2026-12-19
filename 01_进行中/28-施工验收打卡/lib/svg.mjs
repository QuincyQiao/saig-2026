// 效果图 SVG（AI 生成合成内容显式+隐式标识）与现场照片防外传水印包装
import { W, H } from './raster.mjs';

export const WATERMARK = '内部施工验收留存 · 严禁外传';
export const AIGC_LABEL = 'AI生成示意效果图 · 依《人工智能生成合成内容标识办法》标识';
export const AIGC_SIM_LABEL = 'AI合成模拟现场照片 · 演示用 · 依《人工智能生成合成内容标识办法》标识';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function watermarkLayer(w, h, projectId, ref) {
  const line = `${WATERMARK} · ${projectId} · ${ref}`;
  return `<defs><pattern id="wm" width="250" height="96" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)">`
    + `<text x="4" y="40" font-size="13" font-family="sans-serif" fill="#1E2228" fill-opacity="0.16">${esc(WATERMARK)}</text></pattern></defs>`
    + `<rect width="${w}" height="${h}" fill="url(#wm)"/>`
    + `<rect x="0" y="${h - 22}" width="${w}" height="22" fill="#1E2228" fill-opacity="0.72"/>`
    + `<text x="8" y="${h - 7}" font-size="11" font-family="sans-serif" fill="#FFB27A">${esc(line)}</text>`;
}

export function effectSvg(point, projectId) {
  const S = 2; // 640×480 输出
  const parts = [];
  for (const b of point.spec.bg) parts.push(`<rect x="${b.x * S}" y="${b.y * S}" width="${b.w * S}" height="${b.h * S}" fill="${b.color}"/>`);
  for (const e of point.spec.elements) {
    const cx = (e.x + e.w / 2) * S, cy = (e.y + e.h / 2) * S;
    const tr = e.rot ? ` transform="rotate(${e.rot} ${cx} ${cy})"` : '';
    parts.push(`<g${tr} data-key="${esc(e.key)}"><rect x="${e.x * S}" y="${e.y * S}" width="${e.w * S}" height="${e.h * S}" rx="2" fill="${e.color}"/>`);
    if (e.text) {
      const fs = Math.min(e.h * S * 0.6, (e.w * S * 0.86) / [...e.text].length);
      parts.push(`<text x="${cx}" y="${cy + fs * 0.35}" font-size="${fs.toFixed(1)}" text-anchor="middle" font-weight="700" font-family="PingFang SC, Microsoft YaHei, sans-serif" fill="${e.textColor || '#FFFFFF'}">${esc(e.text)}</text>`);
    }
    parts.push('</g>');
  }
  const w = W * S, h = H * S;
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<metadata>{"aigc":true,"label":"${esc(AIGC_LABEL)}","producer":"蜂鸟施工验收打卡 · 本地规则生成","internalOnly":true,"project":"${esc(projectId)}","point":"${esc(point.id)}"}</metadata>`
    + parts.join('')
    + `<rect x="8" y="8" width="${AIGC_LABEL.length * 11 + 16}" height="24" rx="4" fill="#F27A1A"/>`
    + `<text x="16" y="25" font-size="12" font-family="sans-serif" fill="#FFFFFF" font-weight="700">${esc(AIGC_LABEL)}</text>`
    + watermarkLayer(w, h, projectId, `效果图 ${point.id}`)
    + '</svg>';
}

/** 现场照片仅以「内嵌水印 SVG」形式出库：防外传水印 + 内部隔离标记 + (模拟图)AI 标识 */
export function photoSvg(pngBuf, { width, height, projectId, photoId, synthetic }) {
  const w = 640, h = Math.round((640 * height) / width);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<metadata>{"internalOnly":true,"isolation":"project:${esc(projectId)}","watermark":"${esc(WATERMARK)}","photo":"${esc(photoId)}","aigc":${synthetic ? 'true' : 'false'}}</metadata>`
    + `<image href="data:image/png;base64,${pngBuf.toString('base64')}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none"/>`
    + (synthetic ? `<rect x="8" y="8" width="${AIGC_SIM_LABEL.length * 10.5 + 14}" height="22" rx="4" fill="#F27A1A"/><text x="15" y="23" font-size="11" font-family="sans-serif" fill="#FFFFFF" font-weight="700">${esc(AIGC_SIM_LABEL)}</text>` : '')
    + watermarkLayer(w, h, projectId, `照片 ${photoId}`)
    + '</svg>';
}
