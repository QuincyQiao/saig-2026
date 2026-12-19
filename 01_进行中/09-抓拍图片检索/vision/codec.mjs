// Small offline codec. Browser import normalizes EXIF, progressive JPEG and
// interlaced images via Canvas before submitting PNG.
import { inflateSync, deflateSync } from 'node:zlib'
const signature = Buffer.from('89504e470d0a1a0a','hex')
function dimensions(w,h){
  if(!w || !h || w>5000 || h>5000 || w*h>8000000) throw Error('size')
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
  const n=({0:1,2:3,3:1,4:2,6:4})[b[25]], parts=[]
  if(!n||b[24]!==8||b[28]) throw Error('format')
  let palette
  for(let p=8;p<b.length;){
    const len=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8)
    if(b.readUInt32BE(p+8+len)!==crc32(b.subarray(p+4,p+8+len))) throw Error('crc')
    const val=b.subarray(p+8,p+8+len)
    if(type==='IDAT') parts.push(val)
    if(type==='PLTE') palette=val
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
        for(let q=0;q<3;q++) rgb[j++]=b[25]===3?palette[raw[k]*3+q]:raw[k+(n<3?0:q)]
      }
    }
  }
  return {w,h,rgb}
}
// Sequential baseline JPEG, 8-bit gray or interleaved YCbCr, nearest chroma.
const zig=[0,1,8,16,9,2,3,10,17,24,32,25,18,11,4,5,12,19,26,33,40,48,41,34,27,20,13,6,7,14,21,28,35,42,49,56,57,50,43,36,29,22,15,23,30,37,44,51,58,59,52,45,38,31,39,46,53,60,61,54,47,55,62,63]
const basis=Array.from({length:64},(_,i)=>Math.cos((2*(i>>3)+1)*(i%8)*Math.PI/16)*(i%8?0.5:Math.SQRT1_2/2))
function idct(input,tmp,out){
  for(let y=0;y<64;y+=8) for(let x=0;x<8;x++){
    let s=0
    for(let k=0;k<8;k++)s+=input[y+k]*basis[x*8+k]
    tmp[y+x]=s
  }
  for(let x=0;x<8;x++) for(let y=0;y<64;y+=8){
    let s=0
    for(let k=0;k<8;k++)s+=tmp[k*8+x]*basis[y+k]
    out[y+x]=s
  }
}
function jpeg(b){
  let p=2,w,h,mx=1,my=1,interval=0,components=[]
  const tables={},quant={}
  const check=ok=>{if(!ok) throw Error('jpeg')}
  while(p<b.length){
    check(b[p++]===255)
    while(b[p]===255)p++
    const tag=b[p++],end=p+b.readUInt16BE(p)
    p+=2;check(end>=p&&end<=b.length)
    if(tag===0xdb) while(p<end){
      const id=b[p++];check(id<4);quant[id]=b.subarray(p,p+64);p+=64
    }
    if(tag===0xc4) while(p<end){
      const id=b[p++],map=tables[id]=new Map(),counts=b.subarray(p,p+16)
      p+=16
      let key=1
      for(const count of counts){
        key*=2
        for(let j=0;j<count;j++)map.set(key++,b[p++])
      }
    }
    if(tag===0xc0){
      check(b[p++]===8);h=b.readUInt16BE(p);w=b.readUInt16BE(p+2);p+=4;dimensions(w,h)
      const count=b[p++];check(count===1||count===3)
      components=[]
      for(let i=0;i<count;i++){
        const id=b[p++],a=b[p]>>4,d=b[p++]&15,q=b[p++]
        check(a&&d&&a<=2&&d<=2)
        mx=Math.max(mx,a);my=Math.max(my,d)
        components.push({id,a,d,q,dc:0,blocks:Array.from({length:a*d},()=>new Float64Array(64))})
      }
    }
    if(tag===0xdd)interval=b.readUInt16BE(p)
    if(tag!==0xda){p=end;continue}
    check(w&&b[p++]===components.length)
    for(const c of components){
      check(c.id===b[p++]);c.d=tables[b[p]>>4];c.ac=tables[16+(b[p++]&15)]
      c.rows=c.blocks.length/c.a
    }
    p=end
    const rgb=new Uint8ClampedArray(w*h*3),block=new Float64Array(64),tmp=new Float64Array(64)
    let bits=0,byte,mcu=0
    function bit(){
      if(!bits){check(p<b.length);byte=b[p++];if(byte===255)check(b[p++]===0);bits=8}
      return byte>>--bits&1
    }
    function symbol(map){
      let code=1
      for(let i=0;i<16;i++){code=code*2+bit();if(map.has(code))return map.get(code)}
      throw Error('code')
    }
    function read(n){
      check(n<=16)
      let val=0
      for(let j=0;j<n;j++)val=val*2+bit()
      return n&&val<2**(n-1)?val+1-2**n:val
    }
    function sample(c,x,y){
      if(!c)return 0
      x=Math.floor(x*c.a/mx);y=Math.floor(y*c.rows/my)
      return c.blocks[(y>>3)*c.a+(x>>3)][(y&7)*8+(x&7)]
    }
    for(let top=0;top<h;top+=8*my) for(let left=0;left<w;left+=8*mx){
      if(interval&&mcu&&mcu%interval===0){
        bits=0;check(b[p++]===255&&(b[p++]&248)===208)
        for(const c of components)c.dc=0
      }
      mcu++
      for(const c of components) for(const out of c.blocks){
        block.fill(0)
        const q=quant[c.q]
        c.dc+=read(symbol(c.d));block[0]=c.dc*q[0]
        for(let k=1;k<64;k++){
          const s=symbol(c.ac)
          if(!s)break
          k+=s>>4;check(k<64);block[zig[k]]=read(s&15)*q[k]
        }
        idct(block,tmp,out)
      }
      for(let y=0;y<8*my&&top+y<h;y++)for(let x=0;x<8*mx&&left+x<w;x++){
        const Y=128+sample(components[0],x,y),u=sample(components[1],x,y),v=sample(components[2],x,y)
        const i=((top+y)*w+left+x)*3
        rgb[i]=Y+1.402*v;rgb[i+1]=Y-.344136*u-.714136*v;rgb[i+2]=Y+1.772*u
      }
    }
    return {w,h,rgb:Buffer.from(rgb.buffer)}
  }
  throw Error('jpeg')
}
export function decode(b){
  if(b.subarray(0,8).equals(signature))return png(b)
  if(b[0]===255&&b[1]===216)return jpeg(b)
  throw Error('format')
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

