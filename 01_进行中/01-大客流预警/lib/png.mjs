// 零依赖 PNG 编解码（node:zlib），用于合成样本生成与本地回退检测。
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

function crc32(buf) {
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

/** iTXt（UTF-8）文本块，用于隐式标识（元数据） */
function itxt(keyword, text) {
  return chunk('iTXt', Buffer.concat([
    Buffer.from(keyword, 'latin1'), Buffer.from([0, 0, 0, 0, 0]), Buffer.from(text, 'utf8'),
  ]));
}

/**
 * 编码 RGBA 像素为 PNG
 * @param {{width:number,height:number,data:Uint8Array|Buffer}} img
 * @param {Record<string,string>} [text] 写入 iTXt 元数据
 */
export function encodePNG(img, text = {}) {
  const { width, height, data } = img;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    Buffer.from(data.buffer, data.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const parts = [SIG, chunk('IHDR', ihdr)];
  for (const [k, v] of Object.entries(text)) parts.push(itxt(k, v));
  parts.push(chunk('IDAT', zlib.deflateSync(raw, { level: 6 })));
  parts.push(chunk('IEND', Buffer.alloc(0)));
  return Buffer.concat(parts);
}

export function isPNG(buf) {
  return Buffer.isBuffer(buf) && buf.length > 8 && buf.subarray(0, 8).equals(SIG);
}

export function isJPEG(buf) {
  return Buffer.isBuffer(buf) && buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

/** 读取 PNG 文本元数据（tEXt / iTXt） */
export function readPNGText(buf) {
  const out = {};
  let p = 8;
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    const d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'tEXt') {
      const z = d.indexOf(0);
      out[d.toString('latin1', 0, z)] = d.toString('latin1', z + 1);
    } else if (type === 'iTXt') {
      const z = d.indexOf(0);
      const key = d.toString('latin1', 0, z);
      let q = z + 3; // compression flag + method
      q = d.indexOf(0, q) + 1; // language tag
      q = d.indexOf(0, q) + 1; // translated keyword
      out[key] = d.toString('utf8', q);
    }
    if (type === 'IEND') break;
    p += 12 + len;
  }
  return out;
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** 解码 8 位非隔行 PNG（灰度/RGB/调色板/灰度+A/RGBA）为 RGBA */
export function decodePNG(buf) {
  if (!isPNG(buf)) throw new Error('不是 PNG 文件');
  let p = 8;
  let width = 0, height = 0, depth = 0, ctype = 0, interlace = 0;
  let palette = null, trns = null;
  const idat = [];
  while (p + 8 <= buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    const d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      width = d.readUInt32BE(0); height = d.readUInt32BE(4);
      depth = d[8]; ctype = d[9]; interlace = d[12];
    } else if (type === 'PLTE') palette = d;
    else if (type === 'tRNS') trns = d;
    else if (type === 'IDAT') idat.push(d);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || interlace !== 0) throw new Error(`暂不支持的 PNG 格式（位深 ${depth}，隔行 ${interlace}），请在浏览器端转码后上传`);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!ch) throw new Error('未知 PNG 颜色类型');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * ch;
  const px = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const cur = px.subarray(y * stride, (y + 1) * stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0;
      const b = prev[i];
      const c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) v += paeth(a, b, c);
      cur[i] = v & 255;
    }
    prev = cur;
  }
  const out = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += ch) {
    let r, g, b, a = 255;
    if (ctype === 0) { r = g = b = px[j]; }
    else if (ctype === 2) { r = px[j]; g = px[j + 1]; b = px[j + 2]; }
    else if (ctype === 3) {
      const k = px[j];
      r = palette[k * 3]; g = palette[k * 3 + 1]; b = palette[k * 3 + 2];
      if (trns && k < trns.length) a = trns[k];
    } else if (ctype === 4) { r = g = b = px[j]; a = px[j + 1]; }
    else { r = px[j]; g = px[j + 1]; b = px[j + 2]; a = px[j + 3]; }
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = a;
  }
  return { width, height, data: out };
}

/** 读取 PNG/JPEG 尺寸（不解码像素） */
export function imageSize(buf) {
  if (isPNG(buf)) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), format: 'png' };
  if (isJPEG(buf)) {
    let p = 2;
    while (p < buf.length) {
      if (buf[p] !== 0xff) { p++; continue; }
      const m = buf[p + 1];
      const len = buf.readUInt16BE(p + 2);
      if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
        return { height: buf.readUInt16BE(p + 5), width: buf.readUInt16BE(p + 7), format: 'jpeg' };
      }
      p += 2 + len;
    }
  }
  return null;
}
