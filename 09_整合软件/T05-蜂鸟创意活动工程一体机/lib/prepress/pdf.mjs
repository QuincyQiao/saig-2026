import {face} from './font.mjs'
import {fmt} from './svg.mjs'
import {parseImage,inspect,warning} from './image.mjs'

const pt=72/25.4, margin=12, footer=18
const list=(...values)=>values.map(fmt).join(' ')
export function layout(row){
  const {w,h,bleed}=row
  const scale=((w+2*bleed+2*margin)*pt>14400||(h+2*bleed+margin+footer)*pt>14400)?10:1
  const b=bleed/scale,W=w/scale,H=h/scale,x=margin+b,y=footer+b
  const mw=W+2*x,mh=H+y+b+margin
  if(Math.max(mw,mh)*pt>14400)throw Error('幅面超出 1:10 缩尺上限')
  return {scale,b,W,H,x,y,mw,mh,MediaBox:[0,0,mw,mh],TrimBox:[x,y,x+W,y+H],BleedBox:[margin,footer,mw-margin,mh-margin]}
}
export const filename=r=>`${r.id}_${r.name}_${r.w}x${r.h}mm_${r.material}.pdf`

// Offsets and stream lengths are always byte counts, including embedded binary data.
function writer(){
  const objects=[null,null,null]
  const add=data=>objects.push(data)-1
  const stream=(dict,bytes)=>{
    const data=Buffer.from(bytes)
    return add(Buffer.concat([Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`),data,Buffer.from('\nendstream')]))
  }
  function finish(page,scale){
    objects[1]='<< /Type /Catalog /Pages 2 0 R'+(scale===10?' /Version /1.6':'')+' >>'
    objects[2]=`<< /Type /Pages /Count 1 /Kids [${page} 0 R] >>`
    const output=[Buffer.from('%PDF-1.4\n%âãÏÓ\n','latin1')]
    let offset=output[0].length,xref=`xref\n0 ${objects.length}\n0000000000 65535 f \n`
    for(let i=1;i<objects.length;i++){
      xref+=String(offset).padStart(10,'0')+' 00000 n \n'
      const part=Buffer.concat([Buffer.from(i+' 0 obj\n'),Buffer.from(objects[i]),Buffer.from('\nendobj\n')])
      output.push(part)
      offset+=part.length
    }
    output.push(Buffer.from(xref+`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`))
    return Buffer.concat(output)
  }
  return {add,stream,finish}
}

export function compile(row,buffer,font=face()){
  const img=parseImage(buffer,font)
  if(!inspect(row,img).ok)throw Object.assign(Error(row.id+' '+warning),{status:422})
  const l=layout(row),{scale,b,W,H,x,y,mw,mh}=l
  const {add,stream,finish}=writer()
  let resources='', commands=[]
  const put=s=>commands.push(s)
  const bw=W+2*b,bh=H+2*b
  put('q '+list(pt,0,0,pt,0,0)+' cm')
  put('q '+list(margin,footer,bw,bh)+' re W n')
  const [ox,oy,iw,ih]=img.view??[0,0,img.width,img.height]
  const zoom=Math.max(bw/iw,bh/ih),dx=(mw-iw*zoom)/2,dy=footer+(bh-ih*zoom)/2
  if(img.type==='svg'){
    put(list(zoom,0,0,-zoom,dx-ox*zoom,dy+(ih+oy)*zoom)+' cm')
    put(img.ops)
  }else{
    const dict=`/Type /XObject /Subtype /Image /Width ${iw} /Height ${ih} /BitsPerComponent 8`
    const mask=img.mask?' /SMask '+stream(dict+' /ColorSpace /DeviceGray /Filter /FlateDecode',img.mask)+' 0 R':''
    const index=stream(dict+' /ColorSpace /Device'+img.colors+' /Filter /'+img.filter+mask+(img.decode||''),img.data)
    resources='/XObject << /Im '+index+' 0 R >>'
    put(list(iw*zoom,0,0,ih*zoom,dx,dy)+' cm /Im Do')
  }
  put('Q')
  const line=(...v)=>put(list(...v.slice(0,2))+' m '+list(...v.slice(2))+' l S')
  put('% Crop Marks\n0 0 0 1 K 0.09 w')
  for(const u of [x,x+W]){
    line(u,footer-7,u,footer-1)
    line(u,mh-margin+1,u,mh-margin+7)
  }
  for(const v of [y,y+H]){
    line(margin-7,v,margin-1,v)
    line(mw-margin+1,v,mw-margin+7,v)
  }
  const safe=row.safe/scale
  put('% Safe ticks\n1 0 0 0 K 0.16 w')
  for(const u of [x+safe,x+W-safe])line(u,mh-margin+1,u,mh-margin+4)
  for(const v of [y+safe,y+H-safe])line(margin-4,v,margin-1,v)
  if(row.id==='HN-10'){
    put('% Fold\n0 1 0 0 K [1 0.6] 0 d')
    line(mw/2,footer-7,mw/2,footer-1)
    line(mw/2,mh-margin+1,mw/2,mh-margin+7)
    put('[] 0 d')
  }
  function label(str,u,v,size,max,ink='0 0 0 1'){
    const {bytes,units}=font.encode(str)
    const s=Math.min(size,max/units)
    put(ink+' k BT /F '+fmt(s)+' Tf 1 0 0 1 '+list(u,v)+' Tm <'+bytes+'> Tj ET')
  }
  const sz=Math.min(6,Math.max(3,mw/100))
  const title=`${row.id}   ${row.name}    成品 ${row.w} × ${row.h} mm    出血 ${row.bleed} mm    1:${scale}`
  const notes=`${row.material} / ${row.process}    CMYK印前参考    安全留白 ${row.safe} mm`+(row.id==='HN-10'?'    对折 '+row.w/2+' mm':'')
  label(title,margin,7.4,Math.min(4,sz),mw-2*margin)
  label(notes,margin,2.7,Math.min(3.5,sz),mw-2*margin)
  label(row.id+'     1:'+scale+(scale===10?'    含实际尺寸倍率，按成品框核对':'')+(img.sample?'    AI 辅助设计':''),x+1,mh-6,3,W-21)
  ;['1 0 0 0','0 1 0 0','0 0 1 0','0 0 0 1'].forEach((k,i)=>put(k+' k '+list(x+W-20+5*i,mh-7.5,4.5,4)+' re f'))
  put('Q')
  const content=stream('',commands.join('\n')+'\n'),f=font.embed(add,stream)
  const boxes=['MediaBox','TrimBox','BleedBox'].map(k=>'/'+k+' ['+list(...l[k].map(v=>v*pt))+']').join('\n')
  const page=add(`<< /Type /Page /Parent 2 0 R
${boxes}
${scale===10?'/UserUnit 10':''}
/Resources << /Font << /F ${f} 0 R >> ${resources} >>
/Contents ${content} 0 R >>`)
  return finish(page,scale)
}
