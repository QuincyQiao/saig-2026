// 与门店图文工作台共用 PNG 国际文本块格式。复用同版 SVG 的作品标识。
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (u8) => { let c = 0xffffffff; for (const b of u8) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function itxt(key, text) {
  const enc = new TextEncoder();
  const data = new Uint8Array([...enc.encode(key), 0, 0, 0, 0, 0, ...enc.encode(text)]);
  const type = enc.encode('iTXt');
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  out.set(type, 4); out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

export async function labelPNG(blob,svg) {
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml');
  const {AIGC}=JSON.parse(doc.querySelector('metadata')?.textContent||'{}');
  if (!AIGC?.ProduceID || !blob) throw Error('标识不完整，请刷新物料后再导出');
  const chunks=[itxt('AIGC',JSON.stringify({AIGC})),itxt('Description',AIGC.LabelText)];
  return new Blob([blob.slice(0,33),...chunks,blob.slice(33)],{type:'image/png'});
}
