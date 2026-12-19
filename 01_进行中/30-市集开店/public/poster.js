import {street} from './art.js'

export const stockLabels={available:'有货',low:'余量不多',soldout:'已售罄'}
const escapeXml=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function wrap(text,width){
  const lines=[]
  let line='',size=0
  for(const ch of text){
    const n=ch.charCodeAt(0)<128?0.62:1
    if(size+n>width){lines.push(line);line='';size=0}
    line+=ch;size+=n
  }
  if(line)lines.push(line)
  return lines
}

// 预览、矢量下载与 PNG 共用一份可独立打开的 SVG，不依赖网络字体和外链。
export function posterSvg(shop,qr,menu=true){
  const ink='#2F241C',muted='#6A5B4C',brick='#B84A32',pine='#1E5B53',paper='#FFFCF5',hair='#E3D6C3'
  const serif='Songti SC,STSong,Noto Serif CJK SC,serif'
  const text=(x,y,size,str,color=ink,weight=400,anchor='start',family)=>
    '<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'"'+(family?' font-family="'+family+'"':'')+'>'+escapeXml(str)+'</text>'
  const rule=y=>'<path d="M58 '+y+'h784" stroke="'+hair+'" stroke-width="2" stroke-dasharray="6 6"/>'
  const scene=street(shop.theme,'sky').replace('<svg ','<svg width="510" height="242" x="390" y="0" ')
  // 市集遮阳棚花边：砖红与米白相间，下缘为圆弧。
  let awning=''
  for(let x=0;x<900;x+=60){
    awning+='<rect x="'+x+'" y="0" width="30" height="16" fill="'+brick+'"/><rect x="'+(x+30)+'" y="0" width="30" height="16" fill="#F6E6DC"/>'+
      '<path d="M'+x+' 16a15 10 0 0 0 30 0Z" fill="'+brick+'"/><path d="M'+(x+30)+' 16a15 10 0 0 0 30 0Z" fill="#F6E6DC"/>'
  }
  let body='<rect width="900" height="252" fill="#F2E7D4"/>'+scene+awning+
    '<rect x="58" y="52" width="10" height="10" rx="2" fill="'+brick+'"/>'+text(80,62,22,'巷口市集   /   武汉 · 黎黄陂路',brick,600)
  const titles=wrap(shop.name,7)
  let y=titles.length===1?162:138
  const titleSize=titles.length===1?Math.min(60,Math.floor(350/[...shop.name].length)):46
  for(const line of titles){body+=text(58,y,titleSize,line,ink,700,'start',serif);y+=56}
  body+='<path d="M0 252h900" stroke="'+hair+'" stroke-width="2"/>'
  y=Math.max(304,y+50)
  const stall=shop.stall?'<rect x="58" y="'+(y-30)+'" width="8" height="38" rx="2" fill="'+pine+'"/>':''
  body+=stall
  const indent=shop.stall?80:58
  for(const line of wrap(shop.location+(shop.stall?'  ·  '+shop.stall+' 号摊':''),22)){
    body+=text(indent,y,32,line,ink,600);y+=44
  }
  for(const line of wrap(shop.hours||'出摊时间待确认',25)){
    body+=text(indent,y,26,line,muted);y+=40
  }
  y+=6
  body+=rule(y)
  if(menu){
    y+=20
    body+=text(58,y+26,22,'摊上好物',pine,700,'start',serif)+text(842,y+26,20,'价目',muted,400,'end')
    y+=44
    for(const p of shop.products){
      const rows=wrap(p.name,16)
      y+=50
      body+=text(842,y,36,p.price?'¥ '+p.price:'免费',brick,700,'end')
      for(const line of rows){body+=text(58,y,32,line,ink,600);y+=39}
      for(const line of wrap([p.spec,p.tag,stockLabels[p.stock]].filter(Boolean).join('  ·  '),30)){
        body+=text(58,y,24,line,muted);y+=34
      }
      body+=rule(y)
    }
  }
  y+=40
  const size=Number(qr.match(/viewBox="0 0 (\d+)/)?.[1])
  if(!size)throw Error('二维码生成失败，请重试')
  const side=size*Math.floor(344/size)
  body+='<rect x="'+(450-side/2-26)+'" y="'+(y-26)+'" width="'+(side+52)+'" height="'+(side+52)+'" rx="22" fill="#fff" stroke="'+hair+'" stroke-width="2"/>'
  body+=qr.replace(/ width="\d+" height="\d+"/,' x="'+(450-side/2)+'" y="'+y+'" width="'+side+'" height="'+side+'"')
  y+=side+76
  body+=text(450,y,30,'扫码看店  ·  向摊主提问',pine,700,'middle')
  body+=text(450,y+44,22,'同一局域网内可用  ·  价格与余量以店铺页为准',muted,400,'middle')
  const h=y+132
  body+='<rect y="'+(h-64)+'" width="900" height="64" fill="'+pine+'"/>'+text(450,h-24,20,'虚构摊位演示   /   原创插画 · AI 生成','#F3EDE2',400,'middle')
  return '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="'+h+'" viewBox="0 0 900 '+h+'" font-family="PingFang SC,Microsoft YaHei,Noto Sans CJK SC,sans-serif"><rect width="900" height="'+h+'" fill="'+paper+'"/>'+body+'</svg>'
}

export const imageSrc=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
export async function downloadPoster(svg,name,png){
  let blob=new Blob([svg],{type:'image/svg+xml;charset=utf-8'})
  if(png){
    const img=new Image()
    img.src=imageSrc(svg)
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=img.naturalWidth*2
    canvas.height=img.naturalHeight*2
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
    blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    if(!blob)throw Error('PNG 导出失败，请下载 SVG')
  }
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name+(png?'.png':'.svg')
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
