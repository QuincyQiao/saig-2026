// Small offline codec. Browser import normalizes EXIF, progressive JPEG and
// interlaced images via Canvas before submitting PNG.
import { inflateSync, deflateSync } from 'node:zlib'
const signature = Buffer.from('89504e470d0a1a0a','hex')
function dimensions(w,h){
  if(!w || !h || w>1200 || h>1200 || w*h>1000000) throw Error('size')
}
function chunk(type,data){
  const b=Buffer.alloc(data.length+12)
  b.writeUInt32BE(data.length); b.write(type,4); data.copy(b,8)
  b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4)
  return b
}
export function encode({w,h,rgb}){
  const head=Buffer.alloc(13)
  head.writeUInt32BE(w); head.writeUInt32BE(h,4); head[8]=8; head[9]=2
  const stride=w*3+1, scan=Buffer.alloc(h*stride)
  for(let y=0;y<h;y++) scan.set(rgb.subarray(y*w*3,(y+1)*w*3),y*stride+1)
  return Buffer.concat([signature,chunk('IHDR',head),chunk('IDAT',deflateSync(scan)),chunk('IEND',Buffer.alloc(0))])
}
function png(b){
  let w=b.readUInt32BE(16),h=b.readUInt32BE(20)
  dimensions(w,h)
  const n=b[25]===2?3:4, parts=[]
  if(b[24]!==8||b[26]||b[27]||b[28]) throw Error('format')
  for(let p=8;p<b.length;){
    const len=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8)
    if(b.readUInt32BE(p+8+len)!==crc32(b.subarray(p+4,p+8+len))) throw Error('crc')
    const val=b.subarray(p+8,p+8+len)
    if(type==='IDAT') parts.push(val)
    p+=len+12
    if(type==='IEND')break
  }
  const stride=w*n+1,raw=inflateSync(Buffer.concat(parts),{maxOutputLength:h*stride})
  if(raw.length!==h*stride) throw Error('length')
  const rgb=Buffer.alloc(w*h*3)
  let j=0
  for(let y=0;y<h;y++){
    const start=y*stride+1, filter=raw[start-1]
    if(filter>4)throw Error('filter')
    for(let i=start;i<start+w*n;i++){
      const a=i>=start+n?raw[i-n]:0,d=y?raw[i-stride]:0,c=y&&i>=start+n?raw[i-stride-n]:0
      let v=0
      if(filter===1)v=a
      if(filter===2)v=d
      if(filter===3)v=(a+d)>>1
      if(filter===4){
        const x=Math.abs(d-c),z=Math.abs(a-c),t=Math.abs(a+d-2*c)
        v=x<=z&&x<=t?a:z<=t?d:c
      }
      raw[i]+=v
      if((i-start+1)%n===0){
        const k=i-n+1
        for(let q=0;q<3;q++) rgb[j++]=raw[k+q]
      }
    }
  }
  return {w,h,rgb}
}
export function decode(b){
  if(!b.subarray(0,8).equals(signature)||b.length<45||b.toString('ascii',12,16)!=='IHDR'||b[25]!==2&&b[25]!==6)throw Error('format')
  return png(b)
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

