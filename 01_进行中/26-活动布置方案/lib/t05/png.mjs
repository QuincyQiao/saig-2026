// 纯本地 PNG 编解码（零依赖，仅用 node:zlib）
// 解码支持：8 位深度、非隔行，灰度/RGB/调色板/灰度+α/RGBA（浏览器 canvas.toDataURL 产物即 RGBA）
import zlib from 'node:zlib';

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

function itxt(keyword, text) {
  return chunk('iTXt', Buffer.concat([
    Buffer.from(keyword, 'latin1'), Buffer.from([0, 0, 0, 0, 0]), Buffer.from(String(text), 'utf8'),
  ]));
}

/** image: {width,height,data: RGB Uint8Array}; meta: {keyword: utf8 text} 写入 iTXt 隐式标识 */
export function encodePNG(image, meta = {}) {
  const { width, height, data } = image;
  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const parts = [SIG, chunk('IHDR', ihdr)];
  for (const [k, v] of Object.entries(meta)) parts.push(itxt(k, v));
  parts.push(chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}

const MAX_DIM = 4096;

export function decodePNG(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(SIG)) {
    throw Object.assign(new Error('不是有效的 PNG 图片'), { code: 'BAD_PNG' });
  }
  let pos = 8, width = 0, height = 0, depth = 0, ctype = 0, interlace = 0;
  let palette = null, trns = null;
  const idat = [];
  const meta = {};
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      depth = data[8]; ctype = data[9]; interlace = data[12];
    } else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'iTXt') {
      const z = data.indexOf(0);
      const key = data.toString('latin1', 0, z);
      let p = z + 3;
      p = data.indexOf(0, p) + 1; // language tag
      p = data.indexOf(0, p) + 1; // translated keyword
      if (data[z + 1] === 0) meta[key] = data.toString('utf8', p);
    } else if (type === 'IEND') break;
  }
  if (!width || !height || width > MAX_DIM || height > MAX_DIM) throw Object.assign(new Error('PNG 尺寸非法或过大'), { code: 'BAD_PNG' });
  if (depth !== 8 || interlace !== 0) throw Object.assign(new Error('仅支持 8 位非隔行 PNG（页面上传会自动转换）'), { code: 'BAD_PNG' });
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!channels) throw Object.assign(new Error('不支持的 PNG 颜色类型'), { code: 'BAD_PNG' });
  const stride = width * channels;
  const expected = (stride + 1) * height;
  const raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expected + 1024 });
  if (raw.length < expected) throw Object.assign(new Error('PNG 数据不完整'), { code: 'BAD_PNG' });
  const px = Buffer.alloc(stride * height);
  const bpp = channels;
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let x = 0; x < stride; x++) {
      const r = raw[src + x];
      const a = x >= bpp ? px[dst + x - bpp] : 0;
      const b = y > 0 ? px[dst - stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[dst - stride + x - bpp] : 0;
      let v;
      switch (f) {
        case 0: v = r; break;
        case 1: v = r + a; break;
        case 2: v = r + b; break;
        case 3: v = r + ((a + b) >> 1); break;
        case 4: {
          const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
          v = r + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
          break;
        }
        default: throw Object.assign(new Error('PNG 过滤类型非法'), { code: 'BAD_PNG' });
      }
      px[dst + x] = v & 0xff;
    }
  }
  // 统一转为 RGB（透明像素合成到白底）
  const out = new Uint8Array(width * height * 3);
  for (let i = 0, n = width * height; i < n; i++) {
    let r, g, b, al = 255;
    const s = i * channels;
    if (ctype === 0) { r = g = b = px[s]; }
    else if (ctype === 4) { r = g = b = px[s]; al = px[s + 1]; }
    else if (ctype === 2) { r = px[s]; g = px[s + 1]; b = px[s + 2]; }
    else if (ctype === 6) { r = px[s]; g = px[s + 1]; b = px[s + 2]; al = px[s + 3]; }
    else {
      const idx = px[s];
      if (!palette || idx * 3 + 2 >= palette.length) { r = g = b = 0; }
      else { r = palette[idx * 3]; g = palette[idx * 3 + 1]; b = palette[idx * 3 + 2]; }
      if (trns && idx < trns.length) al = trns[idx];
    }
    if (al < 255) {
      r = Math.round((r * al + 255 * (255 - al)) / 255);
      g = Math.round((g * al + 255 * (255 - al)) / 255);
      b = Math.round((b * al + 255 * (255 - al)) / 255);
    }
    out[i * 3] = r; out[i * 3 + 1] = g; out[i * 3 + 2] = b;
  }
  return { width, height, data: out, meta };
}

export function dataUrlToBuffer(dataUrl) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(String(dataUrl || ''));
  if (!m) throw Object.assign(new Error('图片需为 PNG dataURL（页面会自动把手机照片转为 PNG）'), { code: 'BAD_PNG' });
  return Buffer.from(m[1], 'base64');
}
