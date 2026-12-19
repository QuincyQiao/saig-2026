// 零依赖标准 ZIP 打包工具（STORE 无压缩模式 + UTF-8 文件名支持），兼容 Excel XLSX 与标准解压工具

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** 将字符串编码为 UTF-8 Uint8Array */
export function strToU8(str) {
  return new TextEncoder().encode(String(str ?? ''));
}

function writeU16(buf, offset, val) {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
}

function writeU32(buf, offset, val) {
  buf[offset] = val & 0xff;
  buf[offset + 1] = (val >>> 8) & 0xff;
  buf[offset + 2] = (val >>> 16) & 0xff;
  buf[offset + 3] = (val >>> 24) & 0xff;
}

/** 将 { [path]: Uint8Array } 同步打包为标准 ZIP 字节流 */
export function zipSync(files) {
  const entries = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0xf) << 5) | (now.getDate() & 0x1f);

  for (const [rawName, rawData] of Object.entries(files || {})) {
    const nameBytes = strToU8(rawName);
    const data = rawData instanceof Uint8Array ? rawData : strToU8(rawData);
    const crc = crc32(data);
    const localHeader = new Uint8Array(30 + nameBytes.length);
    writeU32(localHeader, 0, 0x04034b50);
    writeU16(localHeader, 4, 20);
    writeU16(localHeader, 6, 0x0800); // UTF-8 文件名标记
    writeU16(localHeader, 8, 0);      // STORE
    writeU16(localHeader, 10, dosTime);
    writeU16(localHeader, 12, dosDate);
    writeU32(localHeader, 14, crc);
    writeU32(localHeader, 18, data.length);
    writeU32(localHeader, 22, data.length);
    writeU16(localHeader, 26, nameBytes.length);
    writeU16(localHeader, 28, 0);
    localHeader.set(nameBytes, 30);

    entries.push({ nameBytes, data, crc, offset, localHeader });
    offset += localHeader.length + data.length;
  }

  const centralParts = [];
  let centralSize = 0;
  for (const e of entries) {
    const cd = new Uint8Array(46 + e.nameBytes.length);
    writeU32(cd, 0, 0x02014b50);
    writeU16(cd, 4, 20);
    writeU16(cd, 6, 20);
    writeU16(cd, 8, 0x0800);
    writeU16(cd, 10, 0);
    writeU16(cd, 12, dosTime);
    writeU16(cd, 14, dosDate);
    writeU32(cd, 16, e.crc);
    writeU32(cd, 20, e.data.length);
    writeU32(cd, 24, e.data.length);
    writeU16(cd, 28, e.nameBytes.length);
    writeU16(cd, 30, 0);
    writeU16(cd, 32, 0);
    writeU16(cd, 34, 0);
    writeU16(cd, 36, 0);
    writeU32(cd, 38, 0);
    writeU32(cd, 42, e.offset);
    cd.set(e.nameBytes, 46);
    centralParts.push(cd);
    centralSize += cd.length;
  }

  const eocd = new Uint8Array(22);
  writeU32(eocd, 0, 0x06054b50);
  writeU16(eocd, 4, 0);
  writeU16(eocd, 6, 0);
  writeU16(eocd, 8, entries.length);
  writeU16(eocd, 10, entries.length);
  writeU32(eocd, 12, centralSize);
  writeU32(eocd, 16, offset);
  writeU16(eocd, 20, 0);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let p = 0;
  for (const e of entries) {
    out.set(e.localHeader, p); p += e.localHeader.length;
    out.set(e.data, p); p += e.data.length;
  }
  for (const cd of centralParts) {
    out.set(cd, p); p += cd.length;
  }
  out.set(eocd, p);
  return out;
}
