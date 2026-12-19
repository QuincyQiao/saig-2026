import {face} from './font.mjs'
export const fmt=v=>{
  if(!Number.isFinite(v)||Math.abs(v)>1e8)throw Error('无效坐标')
  return String(+v.toFixed(6))
}
const number=/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g
function nums(s){
  if(s.replace(number,'').replace(/[,\s]/g,''))throw Error('无效矢量参数')
  return (s.match(number)||[]).map(Number)
}
const line=(...a)=>a.map(fmt).join(' ')
function path(s){
  const tokens=s.match(new RegExp(number.source+'|[A-Za-z]','g'))||[]
  let i=0,x=0,y=0,X=0,Y=0,cmd,out='',prev,cx,cy
  const read=()=>Number(tokens[i++])
  while(i<tokens.length){
    if(/[a-z]/i.test(tokens[i][0]))cmd=tokens[i++]
    const c=cmd?.toUpperCase(), dx=c===cmd?0:x,dy=c===cmd?0:y
    if(c==='Z'){x=X;y=Y;out+='h ';cmd=null}
    else if(c==='H'||c==='V'||c==='M'||c==='L'){
      if(c!=='V')x=read()+dx
      if(c!=='H')y=read()+dy
      out+=line(x,y)+(c==='M'?' m ':' l ')
      if(c==='M'){X=x;Y=y;cmd=cmd==='M'?'L':'l'}
    }else if(['Q','C','S','T'].includes(c)){
      const quad=c==='Q'||c==='T', refl=c==='T'||c==='S'
      const mirror=quad?['Q','T'].includes(prev):['C','S'].includes(prev)
      let a=refl?(mirror?2*x-cx:x):read()+dx,b=refl?(mirror?2*y-cy:y):read()+dy
      cx=quad?a:read()+dx;cy=quad?b:read()+dy
      const u=read()+dx,v=read()+dy
      out+=(quad?line((2*a+x)/3,(2*b+y)/3,(2*a+u)/3,(2*b+v)/3,u,v):line(a,b,cx,cy,u,v))+' c '
      x=u;y=v
    }else throw Error('请将 SVG 弧线和特殊路径转换为贝塞尔曲线')
    prev=c
  }
  return out
}
const colors={black:'000000',white:'ffffff',red:'ff0000',blue:'0000ff',green:'008000',yellow:'ffff00',orange:'ffa500',gray:'808080',grey:'808080',purple:'800080',pink:'ffc0cb',cyan:'00ffff',magenta:'ff00ff'}
function color(str,stroke=false){
  let val=colors[str]||str.replace(/^#/,'')
  if(/^rgb\(/.test(str))val=nums(str.slice(4,-1)).map(c=>c.toString(16).padStart(2,'0')).join('')
  if(val.length===3) val=val.replace(/./g,x=>x+x)
  if(!/^[0-9a-f]{6}$/i.test(val))throw Error('请使用 SVG 纯色填充')
  return line(...val.match(/../g).map(c=>parseInt(c,16)/255))+(stroke?' RG ':' rg ')
}
function transform(s){
  let result=''
  const rest=s.replace(/(translate|scale|rotate|matrix)\s*\(([^()]*)\)/g,(_,fn,p)=>{
    const [x,y,z,...args]=nums(p)
    if(fn==='matrix'&&args.length===3)result+=line(x,y,z,...args)+' cm '
    else if(fn==='translate')result+=line(1,0,0,1,x,y??0)+' cm '
    else if(fn==='scale')result+=line(x,0,0,y??x,0,0)+' cm '
    else if(fn==='rotate'){
      const c=Math.cos(x*Math.PI/180),s=Math.sin(x*Math.PI/180),a=y??0,b=z??0
      result+=line(c,s,-s,c,a-a*c+b*s,b-b*c-a*s)+' cm '
    }else throw Error('不支持此 SVG 变换')
    return ''
  })
  if(rest.replace(/[,\s]/g,''))throw Error('不支持此 SVG 变换')
  return result
}
const px=s=>{
  const m=String(s).match(/^([\d.]+)(px|pt|cm|mm|in)?$/)
  if(!m)throw Error('请使用绝对尺寸或 viewBox')
  return +m[1]*({pt:96/72,cm:96/2.54,mm:96/25.4,in:96}[m[2]]||1)
}
export const forbidden=()=>Object.assign(Error('仅限本机，已阻止外传或外部资源'),{status:403})
// 仅文字节点可使用三种 XML 字面转义。属性、实体声明、脚本、引用和外部资源仍一律拒绝。
export function svg(buf,font=face()){
  let src=buf.toString('utf8').trim().replace(/^<\?xml\s[^>]*\?>/,'').replace(/<!--[\s\S]*?-->/g,'').trim()
  const literalOnly=src.replace(/(<text\b[^<>]*>)([^<>]*)(<\/text>)/g,(_,start,body,end)=>start+body.replace(/&(?:amp|lt|gt);/g,'')+end)
  if(buf.length>4e6||/<!|<\?|&|\\|url\s*\(|(?:href|src|on\w+)\s*=|<\s*(?:script|image|style|foreignObject)|(?:https?:|\/\/)/i.test(literalOnly.replace(/xmlns=["']http:\/\/www.w3.org\/2000\/svg["']/g,'')))throw forbidden()
  const stack=[],ops=[]
  let view,width,height,count=0,sample=false
  const invalid=()=>{throw Error('请导入基础矢量 SVG，文字可转曲，移除样式与特效')}
  for(const tok of src.match(/<[^>]*>|[^<]+|</g)||[]){
    if(!tok.trim())continue
    if(tok.startsWith('</')){
      const last=stack.pop()
      if(!last||tok!=='</'+last.tag+'>')invalid()
      ops.push('Q')
      continue
    }
    const parent=stack.at(-1)
    if(!tok.startsWith('<')){
      if(parent?.tag!=='text')invalid()
      const text=tok.replace(/&(amp|lt|gt);/g,(_,key)=>({amp:'&',lt:'<',gt:'>'}[key]))
      const {bytes,units}=font.encode(text), size=px(parent['font-size']||16)
      const x=+(parent.x||0)-units*size*({'middle':.5,end:1}[parent['text-anchor']]||0)
      ops.push(`BT /F ${fmt(size)} Tf 1 0 0 -1 ${line(x,+(parent.y||0))} Tm <${bytes}> Tj ET`)
      count++
      continue
    }
    const match=tok.match(/^<(svg|g|rect|circle|ellipse|line|path|polygon|polyline|text)\b([\s\S]*?)(\/?)>$/)
    if(!match||stack.length>64||(!parent&&(view||match[1]!=='svg'))||(parent&&(!['svg','g'].includes(parent.tag)||match[1]==='svg')))invalid()
    const [,tag,raw,closed]=match,a={tag}
    const unused=raw.replace(/\s+([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g,(_,k,v,u)=>{
      if(!/^(id|xmlns|version|width|height|viewBox|x|y|cx|cy|rx|ry|r|d|x1|y1|x2|y2|points|transform|fill|fill-rule|stroke|stroke-width|stroke-linecap|stroke-linejoin|text-anchor|font-family|font-size|font-weight)$/.test(k)||Object.hasOwn(a,k))invalid()
      a[k]=v??u
      return ''
    })
    if(unused.trim())invalid()
    for(const k of ['fill','fill-rule','stroke','stroke-width','stroke-linecap','stroke-linejoin','font-size','text-anchor'])a[k]??=parent?.[k]
    if(tag==='svg'){
      sample=a.id==='hn-ai-design'
      view=a.viewBox?nums(a.viewBox):[0,0,px(a.width),px(a.height)]
      width=a.width&&a.width!=='100%'?px(a.width):view[2]
      height=a.height&&a.height!=='100%'?px(a.height):view[3]
      if(view.length!==4||![width,height,view[2],view[3]].every(v=>v>0&&v<=1e7))invalid()
    }
    ops.push('q '+transform(a.transform||''))
    const fill=(a.fill||'black')!=='none',stroke=a.stroke&&a.stroke!=='none'
    if(fill)ops.push(color(a.fill||'black'))
    if(stroke)ops.push(color(a.stroke,true)+fmt(px(a['stroke-width']||1))+' w '+({round:1,square:2}[a['stroke-linecap']]||0)+' J '+({round:1,bevel:2}[a['stroke-linejoin']]||0)+' j')
    let shape=''
    const x=+(a.x||0),y=+(a.y||0)
    if(tag==='rect'){
      const w=a.width==='100%'?view[2]:px(a.width),h=a.height==='100%'?view[3]:px(a.height)
      const rx=Math.min(px(a.rx??a.ry??0),w/2),ry=Math.min(px(a.ry??a.rx??0),h/2)
      if(rx&&ry){
        const right=x+w,bottom=y+h,u=.55228475*rx,v=.55228475*ry
        shape=line(x+rx,y)+' m '+line(right-rx,y)+' l '+line(right-rx+u,y,right,y+ry-v,right,y+ry)+' c '+
          line(right,bottom-ry)+' l '+line(right,bottom-ry+v,right-rx+u,bottom,right-rx,bottom)+' c '+
          line(x+rx,bottom)+' l '+line(x+rx-u,bottom,x,bottom-ry+v,x,bottom-ry)+' c '+
          line(x,y+ry)+' l '+line(x,y+ry-v,x+rx-u,y,x+rx,y)+' c h'
      }else shape=line(x,y,w,h)+' re'
    }
    if(tag==='circle'||tag==='ellipse'){
      const X=+(a.cx||0),Y=+(a.cy||0),r=px(a.r??a.rx),s=px(a.r??a.ry),u=r*.55228475,v=s*.55228475
      shape=line(X+r,Y)+' m '+line(X+r,Y+v,X+u,Y+s,X,Y+s)+' c '+line(X-u,Y+s,X-r,Y+v,X-r,Y)+' c '+line(X-r,Y-v,X-u,Y-s,X,Y-s)+' c '+line(X+u,Y-s,X+r,Y-v,X+r,Y)+' c h'
    }
    if(tag==='line')shape=line(+(a.x1||0),+(a.y1||0))+' m '+line(+(a.x2||0),+(a.y2||0))+' l'
    if(tag==='path')shape=path(a.d)
    if(tag==='polygon'||tag==='polyline')shape=path('M'+a.points+(tag==='polygon'?'Z':''))
    if(shape){
      ops.push(shape+' '+(fill?(stroke?'B':'f')+(a['fill-rule']==='evenodd'?'*':''):stroke?'S':'n'))
      count++
    }
    if(!closed)stack.push(a)
    else ops.push('Q')
  }
  if(stack.length||!count)invalid()
  return {type:'svg',width,height,view,sample,ops:ops.join('\n')}
}
