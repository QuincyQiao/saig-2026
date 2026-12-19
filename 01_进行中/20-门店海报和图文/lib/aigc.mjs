// 《人工智能生成合成内容标识办法》（2025-09-01 施行）+ GB 45438-2025 落地：
//  显式标识：画面角标文字含「AI」+「生成」，文字高度 ≥ 画面最短边 5%
//  隐式标识：文件元数据写入 AIGC 字段（Label / ContentProducer / ProduceID / ContentPropagator ...）
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';
import { g, rect, text } from './scene.mjs';
import { measure } from './fonts.mjs';

export const AI_LABEL = 'AI 辅助生成图片 · 合规标识';
export const AI_LABEL_LINE1 = 'AI 辅助生成图片';
export const AI_LABEL_LINE2 = '合规标识 · 依《人工智能生成合成内容标识办法》';
export const AI_LABEL_MIN_RATIO = 0.05; // 文字高度不低于画面最短边 5%
export const ORIGINAL_DECLARATION =
  '原创矢量声明：本图全部插画（陶碗面条、金色鱼籽、麻酱热干面、酸梅汤玻璃杯、江城街景纹理）均由本项目代码原创绘制；菜品与价格为自拟素材，未使用任何明星肖像、他人摄影或他人作品；字体为 SIL OFL 1.1 开源字体。';
export const PRODUCER = 'SAIG#20 陶仙居门店海报与图文生成器（本地离线 · 原创矢量）';
export const PROPAGATOR = '陶仙居鱼籽炸酱面（门店自有渠道：门店张贴 / 小红书 / 大众点评）';

export function aigcMeta(doc, contentText = '') {
  const h = createHash('sha256').update(doc.id + '\n' + contentText).digest('hex');
  return {
    Label: '1',
    LabelText: AI_LABEL,
    ContentProducer: PRODUCER,
    ProduceID: `TXJ20-${doc.id}-${h.slice(0, 12)}`,
    ReservedCode1: h.slice(0, 32),
    ContentPropagator: PROPAGATOR,
    PropagateID: `TXJ20-PUB-${doc.id}`,
    ReservedCode2: '',
    Basis: '《人工智能生成合成内容标识办法》/ GB 45438-2025',
    Original: ORIGINAL_DECLARATION,
  };
}

// 显式角标：放在成品线内安全区角落
export function aiBadge(doc, { corner = 'bl', margin, dark = true } = {}) {
  const short = Math.min(doc.trimW, doc.trimH);
  const S = +(short * 0.052).toFixed(3);
  const s2 = +(S * 0.3).toFixed(3);
  const pad = S * 0.42;
  const w1 = measure(AI_LABEL_LINE1, 'sansBold', S);
  const w2 = measure(AI_LABEL_LINE2, 'sans', s2);
  const w = Math.max(w1, w2) + pad * 2 + S * 0.25;
  const h = S * 1.12 + s2 * 1.55 + pad * 1.6;
  const m = margin ?? short * 0.035;
  const left = corner.includes('l');
  const top = corner.includes('t');
  const x = left ? doc.bleed + m : doc.bleed + doc.trimW - m - w;
  const y = top ? doc.bleed + m : doc.bleed + doc.trimH - m - h;
  const bg = dark ? '#24170F' : '#FBF4E6';
  const fg = dark ? '#FFF6E6' : '#24170F';
  const sub = dark ? '#E9C88A' : '#8A3324';
  return g([
    rect(x, y, w, h, { rx: S * 0.22, fill: bg, op: dark ? 0.9 : 0.95 }),
    rect(x, y, S * 0.16, h, { fill: '#E2A23B' }),
    text(x + pad + S * 0.2, y + pad * 0.8 + S * 0.9, AI_LABEL_LINE1, { size: S, font: 'sansBold', fill: fg, role: 'aigc-line1' }),
    text(x + pad + S * 0.2, y + pad * 0.8 + S * 1.12 + s2 * 1.2, AI_LABEL_LINE2, { size: s2, font: 'sans', fill: sub, role: 'aigc-line2' }),
  ], { attrs: { 'data-aigc-badge': AI_LABEL, 'aria-label': AI_LABEL, 'data-label-size': S, 'data-short-side': short } });
}

// ---------- PNG 隐式标识（iTXt 块，供导出 PNG 时使用） ----------
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td) >>> 0);
  return Buffer.concat([len, td, crc]);
}
export function pngInjectText(buf, entries) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('不是 PNG');
  const ihdrEnd = 8 + 8 + buf.readUInt32BE(8) + 4;
  const chunks = Object.entries(entries).map(([k, v]) =>
    chunk('iTXt', Buffer.concat([Buffer.from(k, 'latin1'), Buffer.from([0, 0, 0, 0, 0]), Buffer.from(String(v), 'utf8')])));
  return Buffer.concat([buf.subarray(0, ihdrEnd), ...chunks, buf.subarray(ihdrEnd)]);
}
export function pngReadText(buf) {
  const out = {};
  let p = 8;
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'iTXt' || type === 'tEXt') {
      const z = data.indexOf(0);
      const key = data.toString('latin1', 0, z);
      if (type === 'tEXt') out[key] = data.toString('latin1', z + 1);
      else {
        let q = z + 3;
        q = data.indexOf(0, q) + 1;
        q = data.indexOf(0, q) + 1;
        out[key] = data.toString('utf8', q);
      }
    }
    if (type === 'IEND') break;
    p += 12 + len;
  }
  return out;
}
export function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
