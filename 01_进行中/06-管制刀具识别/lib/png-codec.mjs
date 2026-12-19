// Local adaptation of #03 PNG codec, bounded to the workbench raster size.
import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

// Precompute CRC32 table
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

/**
 * Encode RGBA Uint8Array into a valid 8-bit RGBA PNG Buffer.
 */
export function encodePNG(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // Filter type 0 (None)
    const srcOffset = y * stride;
    raw.set(rgba.subarray(srcOffset, srcOffset + stride), rowStart + 1);
  }

  const idat = zlib.deflateSync(raw, { level: 1 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0))
  ]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Decode standard 8-bit RGB/RGBA/Grayscale/Palette PNG Buffer into { width, height, rgba }.
 */
export function decodePNG(buf) {
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('Invalid PNG signature');
  }
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let palette = null;
  const idatChunks = [];

  let ended = false;
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > buf.length) break;
    const data = buf.subarray(dataStart, dataEnd);
    if (crc32(buf.subarray(pos+4, dataEnd)) !== buf.readUInt32BE(dataEnd) ||
        (pos === 8 && type !== 'IHDR')) throw Error('Invalid PNG chunk');
    if (type === 'IHDR') {
      if (pos !== 8 || len !== 13 || data[10] || data[11] || data[12]) throw Error('Invalid PNG header');
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      ended = true;
      break;
    }
    pos = dataEnd + 4;
  }

  if (!ended || width < 16 || height < 16 || Math.max(width,height) > 1440 || width*height > 1250000)
    throw Error('Invalid dimensions');
  if (bitDepth !== 8) {
    throw new Error(`Unsupported PNG bit depth: ${bitDepth}`);
  }

  const channelsMap = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const bpp = channelsMap[colorType];
  if (!bpp) {
    throw new Error(`Unsupported PNG color type: ${colorType}`);
  }

  const stride = width * bpp;
  const size = height*(stride+1);
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks), {maxOutputLength: size});
  if (inflated.length !== size || (colorType===3 && !palette)) throw Error('Invalid pixel data');
  const recon = new Uint8Array(height * stride);

  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = inflated[src++];
    if (filter>4) throw Error("Invalid filter");
    const rowOff = y * stride;
    for (let x = 0; x < stride; x++) {
      const rawVal = inflated[src++];
      const a = x >= bpp ? recon[rowOff + x - bpp] : 0;
      const b = y > 0 ? recon[rowOff - stride + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[rowOff - stride + x - bpp] : 0;
      let val = rawVal;
      if (filter === 1) val = (rawVal + a) & 0xff;
      else if (filter === 2) val = (rawVal + b) & 0xff;
      else if (filter === 3) val = (rawVal + ((a + b) >>> 1)) & 0xff;
      else if (filter === 4) val = (rawVal + paethPredictor(a, b, c)) & 0xff;
      recon[rowOff + x] = val;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, p = 0; i < width * height; i++, p += 4) {
    if (colorType === 6) {
      rgba[p] = recon[i * 4];
      rgba[p + 1] = recon[i * 4 + 1];
      rgba[p + 2] = recon[i * 4 + 2];
      rgba[p + 3] = recon[i * 4 + 3];
    } else if (colorType === 2) {
      rgba[p] = recon[i * 3];
      rgba[p + 1] = recon[i * 3 + 1];
      rgba[p + 2] = recon[i * 3 + 2];
      rgba[p + 3] = 255;
    } else if (colorType === 0) {
      const g = recon[i];
      rgba[p] = g; rgba[p + 1] = g; rgba[p + 2] = g; rgba[p + 3] = 255;
    } else if (colorType === 4) {
      const g = recon[i * 2];
      rgba[p] = g; rgba[p + 1] = g; rgba[p + 2] = g; rgba[p + 3] = recon[i * 2 + 1];
    } else if (colorType === 3 && palette) {
      const idx = recon[i] * 3;
      rgba[p] = palette[idx];
      rgba[p + 1] = palette[idx + 1];
      rgba[p + 2] = palette[idx + 2];
      rgba[p + 3] = 255;
    }
  }

  return { width, height, rgba };
}
