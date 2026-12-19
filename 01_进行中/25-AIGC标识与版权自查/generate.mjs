import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {deflateSync} from 'node:zlib'
import {chunk,samplePNG} from './lib/png.mjs'
import {sampleJPEG,segment} from './lib/jpeg.mjs'
import {metadata} from './lib/image.mjs'

const palettes=[
  ['e9ceaf','fff0c9','d34c2d','ba9373','598887','215469','183451','75a3a2'],
  ['70a9bb','fbebce','fff6df','91aaa9','48818c','28516d','172f50','4f92a1'],
  ['e59576','ffdfaf','fff7c0','cf8863','b74f3d','753c45','312944','d98259'],
  ['23355b','a699ad','ffeece','827b95','455479','27385a','142137','42577b'],
  ['bac8a8','fbf5d5','ed8141','a2b297','689681','296856','143c40','81b7a7'],
  ['e3d8c1','fffaf0','cf4838','b0b4aa','778888','42505a','232e38','a9bab4']
].map(p=>p.map(s=>s.match(/../g).map(c=>parseInt(c,16))))
const font={
 A:[14,17,17,31,17,17,17],I:[31,4,4,4,4,4,31],G:[15,16,16,23,17,17,15],C:[15,16,16,16,16,16,15],
 M:[17,27,21,21,17,17,17],D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],' ':[0,0,0,0,0,0,0]
}
const mix=(a,b,k)=>a.map((v,i)=>v*(1-k)+b[i]*k)
function poster(index,w,h,label){
  const p=palettes[index%6],buf=Buffer.alloc(w*h*3)
  let seed=187+index
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  function put(x,y,c,grain=0){
    const i=(y*w+x)*3
    for(let k=0;k<3;k++)buf[i+k]=Math.max(0,Math.min(255,c[k]+grain))
  }
  const sx=w*(index%3===1?.31:.68),sy=h*(.26+.055*(index%4)),r=h*(.115+index%3*.023)
  for(let x=0;x<w;x++){
    const ridges=Array.from({length:4},(_,k)=>{
      const t=x/w*8+index*2.3+k*4.1
      return h*(.39+.098*k+.085*Math.sin(t)+.046*Math.cos(t*2.17)+.018*Math.sin(t*6.3)+.008*Math.sin(t*13)+.007*random())
    })
    for(let y=0;y<h;y++){
      const v=y/h
      let c=mix(p[0],p[1],Math.min(1,v*1.55))
      if((x-sx)**2+(y-sy)**2<r*r)c=p[2]
      for(let k=0;k<4;k++)if(y>=ridges[k])c=mix(p[3+k],p[1],Math.min(.65,(y-ridges[k])/h*1.95))
      if(v>.755)c=mix(p[7],p[6],(v-.755)*2.65)
      put(x,y,c,random()*9-4)
    }
  }
  for(let i=0;i<650;i++){
    const y=Math.floor((.76+.24*random())*h),x=Math.floor(random()*w)
    const len=Math.floor(1+random()*w*.085)
    const c=Math.abs(x+len/2-sx)<r*random()?mix(p[1],p[2],random()):mix(p[7],p[6],random()*.42)
    for(let j=x;j<Math.min(w,x+len);j++)put(j,y,c)
  }
  for(let i=0;i<5;i++){
    const x=Math.floor(w*((index%3===1?.68:.21)+random()*.15)),y=Math.floor(h*(.13+random()*.16))
    for(let j=-6;j<=6;j++)put(x+j,y-Math.round(2*Math.sin(Math.abs(j)*.42)),p[6])
  }
  if(label){
    const text=['AIGC','AI MADE','AI'][index%3],s=index%2+2
    const bw=(text.length*6+5)*s,bh=11*s,left=index%4<2?14:w-14-bw,top=h-bh-13
    const [bg,fg]=index%3===1?[[255,248,231],[22,34,53]]:[[20,36,53],[255,251,235]]
    for(let y=0;y<bh;y++)for(let x=0;x<bw;x++)put(left+x,top+y,bg)
    ;[...text].forEach((ch,j)=>font[ch].forEach((mask,y)=>{
      for(let x=0;x<5;x++)if(mask&(16>>x))for(let i=0;i<s*s;i++)put(left+(3+j*6+x)*s+i%s,top+(2+y)*s+Math.floor(i/s),fg)
    }))
  }
  return buf
}
export const samples=Array.from({length:24},(_,i)=>{
  const group=Math.floor(i/6),jpg=i%2===1
  return {name:'江岸-'+String(i+1).padStart(2,'0')+(jpg?'.jpg':'.png'),visible:group<=1,implicit:group===0||group===2}
})
export function generate(i){
  const {name,visible,implicit}=samples[i],jpg=name.endsWith('.jpg')
  const w=480,h=320
  const b=(jpg?sampleJPEG:samplePNG)(poster(i,w,h,visible),w,h)
  if(!implicit)return b
  const json=JSON.stringify(metadata('MoYi Studio','MY-'+(100+i)))
  const block=jpg?[
    ()=>segment(254,Buffer.from('AIGC='+json)),
    ()=>segment(225,Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:AIGC>'+json+'</dc:AIGC></rdf:Description></rdf:RDF></x:xmpmeta>')),
    ()=>{
      const desc=Buffer.from('AIGC='+json+'\0')
      const exif=Buffer.from('45786966000049492a000800000001000e010200000000001a00000000000000','hex')
      exif.writeUInt32LE(desc.length,20)
      return segment(225,Buffer.concat([exif,desc]))
    }
  ][(i%6-1)/2]():[
    ()=>chunk('tEXt',Buffer.from('AIGC\0'+json)),
    ()=>chunk('iTXt',Buffer.from('AIGC\0\0\0\0\0'+json)),
    ()=>chunk('zTXt',Buffer.concat([Buffer.from('AIGC\0\0'),deflateSync(json)]))
  ][i%6/2]()
  const at=jpg?20:33
  return Buffer.concat([b.subarray(0,at),block,b.subarray(at)])
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  mkdirSync(new URL('./samples/',import.meta.url),{recursive:true})
  samples.forEach(({name},i)=>writeFileSync(new URL('./samples/'+name,import.meta.url),generate(i)))
}
