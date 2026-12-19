// Retain original glyph IDs. This particular static OFL font has no composite glyphs.
import { readFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
const font = readFileSync(new URL('../../assets/prepress/NotoSansSC-Medium.ttf',import.meta.url))
const u16=i=>font.readUInt16BE(i), u32=i=>font.readUInt32BE(i)
const tables={}
for(let i=12;i<12+16*u16(4);i+=16)
  tables[font.toString('ascii',i,i+4)] = font.subarray(u32(i+8),u32(i+8)+u32(i+12))
const { cmap,head,hhea,hmtx,loca,glyf }=tables
const map=new Map()
for(let i=4;i<4+8*cmap.readUInt16BE(2);i+=8){
  const pos=cmap.readUInt32BE(i+4)
  if(cmap.readUInt16BE(pos)!==12) continue
  for(let p=pos+16;p<pos+16+cmap.readUInt32BE(pos+12)*12;p+=12){
    const a=cmap.readUInt32BE(p), b=cmap.readUInt32BE(p+4)
    for(let c=a;c<=b;c++) map.set(c,cmap.readUInt32BE(p+8)+c-a)
  }
  break
}
const width=id=>hmtx.readUInt16BE(4*Math.min(id,hhea.readUInt16BE(34)-1))
const hex=id=>id.toString(16).padStart(4,'0')
function checksum(buf){
  let sum=0
  for(let i=0;i<buf.length;i+=4) sum=(sum+buf.readUInt32BE(i))>>>0
  return sum
}
function subset(ids){
  const offsets=Buffer.alloc(loca.length), pieces=[]
  let size=0
  for(let i=0;i<offsets.length;i+=4){
    offsets.writeUInt32BE(size,i)
    if(!ids.has(i/4)) continue
    const g=glyf.subarray(loca.readUInt32BE(i),loca.readUInt32BE(i+4))
    pieces.push(g)
    size+=g.length
  }
  const keep=['OS/2','cmap','gasp','glyf','head','hhea','hmtx','loca','maxp','name','post','prep']
  const data={...tables,head:Buffer.from(head),glyf:Buffer.concat(pieces),loca:offsets}
  data.head.writeUInt32BE(0,8)
  const dir=Buffer.alloc(12+keep.length*16)
  ;[1,0,12,128,3,64].forEach((v,i)=>dir.writeUInt16BE(v,i*2))
  let off=dir.length,check
  const parts=[dir]
  keep.forEach((tag,i)=>{
    const raw=data[tag], pad=Buffer.alloc((raw.length+3)&~3)
    raw.copy(pad)
    const p=12+i*16
    dir.write(tag,p)
    dir.writeUInt32BE(checksum(pad),p+4)
    dir.writeUInt32BE(off,p+8)
    dir.writeUInt32BE(raw.length,p+12)
    if(tag==='head') check=off+8
    parts.push(pad)
    off+=pad.length
  })
  const result=Buffer.concat(parts)
  result.writeUInt32BE((0xb1b0afba-checksum(result))>>>0,check)
  return result
}
export function face(){
  const used=new Map(),fallbackChars=[]
  const substitute=[63,0x3000,32,0x25a1].find(c=>map.get(c)) ?? map.keys().next().value
  function encode(str){
    let bytes='',units=0
    for(const ch of str){
      let c=ch.codePointAt(0),id=map.get(c)
      if(!id || c>65535) {
        if(!fallbackChars.includes(ch)) fallbackChars.push(ch)
        c=substitute
        id=map.get(c)
      }
      if(!/\s/u.test(ch) && loca.readUInt32BE(id*4)===loca.readUInt32BE(id*4+4))throw Error('印前字体缺少字形「'+ch+'」，请检查字体文件')
      used.set(id,c)
      bytes+=hex(id)
      units+=width(id)
    }
    return {bytes,units:units/1000}
  }
  function embed(add,stream){
    const chars=[...used.keys()].sort((a,b)=>a-b)
    const raw=subset(new Set([0,...chars]))
    const file=stream('/Filter /FlateDecode /Length1 '+raw.length,deflateSync(raw))
    const name='/HNPRNT+NotoSansSC-Medium'
    const desc=add(`<< /Type /FontDescriptor /FontName ${name} /Flags 4 /FontBBox [-1100 -400 3000 1900] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 733 /StemV 90 /FontFile2 ${file} 0 R >>`)
    const cid=add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont ${name} /FontDescriptor ${desc} 0 R /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /CIDToGIDMap /Identity /DW 1000 /W [${chars.map(i=>i+' ['+width(i)+']').join(' ')}] >>`)
    let code='/CIDInit /ProcSet findresource begin 12 dict begin begincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /HNUCS def /CMapType 2 def\n1 begincodespacerange <0000> <ffff> endcodespacerange\n'
    for(let i=0;i<chars.length;i+=100){
      const group=chars.slice(i,i+100)
      code+=group.length+' beginbfchar\n'+group.map(id=>'<'+hex(id)+'> <'+hex(used.get(id))+'>').join('\n')+'\nendbfchar\n'
    }
    const uni=stream('',code+'endcmap CMapName currentdict /CMap defineresource pop end end')
    return add(`<< /Type /Font /Subtype /Type0 /BaseFont ${name} /Encoding /Identity-H /DescendantFonts [${cid} 0 R] /ToUnicode ${uni} 0 R >>`)
  }
  return {encode,embed,fallbackChars}
}
