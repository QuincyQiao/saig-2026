import { deflateSync, inflateSync } from 'node:zlib'
export const W = 960, H = 540, size = W * H * 3
function uint(n) {
  const buf = Buffer.alloc(4)
  buf.writeUInt32BE(n)
  return buf
}
function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name), data])
  return Buffer.concat([uint(data.length), body, uint(crc32(body))])
}
export function encode(rgb) {
  const ihdr = Buffer.concat([uint(W), uint(H), Buffer.from([8,2,0,0,0])])
  const scan = Buffer.alloc(size+H)
  for (let y=0; y<H; y++) rgb.copy(scan, (3*W+1)*y+1, 3*W*y, 3*W*(y+1))
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',ihdr),
    chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))])
}
// Only used on the local generator's fixed-layout, single-IDAT PNGs.
export function sampleRGB(png) {
  const scan = inflateSync(png.subarray(41,41+png.readUInt32BE(33)), {maxOutputLength:size+H})
  const rgb = Buffer.alloc(size)
  for (let y=0; y<H; y++) scan.copy(rgb, 3*W*y, (3*W+1)*y+1, (3*W+1)*(y+1))
  return rgb
}
const coats = new Set([0xef674d,0x275399,0x22786d,0xffb537,0x8b5cac,0x394055])
export const palette = Array.from(coats)
// Components in the synthetic illustration palette only. Never guess on photos.
export function clusters(rgb) {
  const mask = new Uint8Array(W*H)
  for (let i=0; i<mask.length; i++) {
    const p=3*i
    mask[i]=coats.has((rgb[p]<<16)|(rgb[p+1]<<8)|rgb[p+2])
  }
  const boxes=[]
  for (let i=0;i<mask.length;i++) {
    if (!mask[i]) continue
    const stack=[i]
    mask[i]=0
    let left=W,right=0,top=H,bottom=0,area=0
    while(stack.length) {
      const p=stack.pop(), x=p%W,y=Math.floor(p/W)
      left=Math.min(left,x);right=Math.max(right,x)
      top=Math.min(top,y);bottom=Math.max(bottom,y);area++
      for(const q of [p-1,p+1,p-W,p+W]) if(mask[q]) {
        mask[q]=0;stack.push(q)
      }
    }
    if(area>=110 && right-left>=12 && right-left<=20 && bottom-top>=10 && bottom-top<=18)
      boxes.push({cx:(left+right)/2/W,cy:(top+bottom)/2/H,w:24/W,h:38/H})
  }
  return boxes
}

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

