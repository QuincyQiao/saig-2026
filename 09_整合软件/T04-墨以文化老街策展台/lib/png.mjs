import {crc32,deflateSync,inflateSync} from 'node:zlib'
export const signature=Buffer.from('89504e470d0a1a0a','hex')
export function chunk(type,body){
  const b=Buffer.alloc(body.length+12)
  b.writeUInt32BE(body.length)
  b.write(type,4,'ascii')
  body.copy(b,8)
  b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4)
  return b
}
export function samplePNG(rgb,w,h) {
  const head=Buffer.alloc(13)
  head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=2
  const rows=Buffer.alloc((w*3+1)*h)
  for(let y=0;y<h;y++)rgb.copy(rows,(w*3+1)*y+1,w*3*y,w*3*(y+1))
  return Buffer.concat([signature,chunk('IHDR',head),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))])
}
export function pngParts(buf){
  const parts=[]
  let i=8
  while(i+12<=buf.length&&parts.length<8192){
    const len=buf.readUInt32BE(i),type=buf.toString('ascii',i+4,i+8)
    if(i+12+len>buf.length||crc32(buf.subarray(i+4,i+8+len))!==buf.readUInt32BE(i+8+len))throw Error('PNG 长度或 CRC 错误')
    parts.push({type,body:buf.subarray(i+8,i+8+len),start:i})
    i+=12+len
    if(type==='IEND'&&i===buf.length&&len===0&&parts[0].type==='IHDR'&&parts[0].body.length===13&&parts.some(p=>p.type==='IDAT'))return parts
  }
  throw Error('PNG 数据不完整')
}
function paeth(a,b,c){
  const x=Math.abs(b-c),y=Math.abs(a-c),z=Math.abs(a+b-2*c)
  return x<=y&&x<=z?a:y<=z?b:c
}
function unfilterRows(data,offset,rows,stride,step){
  for(let y=0;y<rows;y++){
    const start=offset+y*(stride+1)+1,f=data[start-1]
    if(f>4)throw Error('PNG 滤波类型异常')
    if(f)for(let i=start;i<start+stride;i++){
      const a=i>=start+step?data[i-step]:0
      const b=y?data[i-stride-1]:0
      const c=y&&i>=start+step?data[i-stride-step-1]:0
      data[i]=(data[i]+(f===1?a:f===2?b:f===3?((a+b)>>1):paeth(a,b,c)))&255
    }
  }
}
function sampleLuma(data,start,x,channels,depth,type,palette,trns,bgLuma){
  const off=x*channels*depth,i=start+(off>>3),d=depth===16?2:1
  const value=depth<8?(data[i]>>(8-depth-(off%8)))&((1<<depth)-1):data[i]
  let luma,alpha=255
  if(type===3){
    const idx=value*3
    if(!palette||idx+2>=palette.length)return bgLuma
    luma=.299*palette[idx]+.587*palette[idx+1]+.114*palette[idx+2]
    alpha=trns?.[value]??255
  }else if(type===0||type===4){
    luma=depth<8?value*255/((1<<depth)-1):value
    if(type===4)alpha=data[i+d]
  }else{
    luma=.299*value+.587*data[i+d]+.114*data[i+2*d]
    if(type===6)alpha=data[i+3*d]
  }
  return bgLuma+(luma-bgLuma)*alpha/255
}
function chooseAlphaBackdrop(data,stride,w,h,channels,depth,type,palette,trns){
  if(type!==4&&type!==6&&!(type===3&&trns))return 255
  let transparent=0,opaque=0,brightSum=0
  const sy=Math.max(1,Math.floor(h/24)),sx=Math.max(1,Math.floor(w/24))
  for(let y=0;y<h;y+=sy){
    const start=y*(stride+1)+1
    for(let x=0;x<w;x+=sx){
      const off=x*channels*depth,i=start+(off>>3),d=depth===16?2:1
      const value=depth<8?(data[i]>>(8-depth-(off%8)))&((1<<depth)-1):data[i]
      let luma=255,alpha=255
      if(type===3){
        luma=palette&&value*3+2<palette.length?.299*palette[value*3]+.587*palette[value*3+1]+.114*palette[value*3+2]:255
        alpha=trns?.[value]??255
      }else if(type===4){
        luma=depth<8?value*255/((1<<depth)-1):value
        alpha=data[i+d]
      }else{
        luma=.299*value+.587*data[i+d]+.114*data[i+2*d]
        alpha=data[i+3*d]
      }
      if(alpha<16)transparent++
      else{opaque++;brightSum+=luma}
    }
  }
  const total=transparent+opaque
  if(total>0&&transparent/total>0.35&&opaque>0&&brightSum/opaque>195)return 24
  return 255
}
export function pngGray(parts,w,h){
  const header=parts[0].body,depth=header[8],type=header[9],interlace=header[12]
  const channels=[1,0,3,1,2,0,4][type]
  if(!channels||![1,2,4,8,16].includes(depth))throw Error('PNG 色彩类型无效')
  if(interlace>1)throw Error('PNG 交错方式无效')
  const palette=parts.find(p=>p.type==='PLTE')?.body
  const trns=parts.find(p=>p.type==='tRNS')?.body
  const step=Math.ceil(channels*depth/8)
  const idat=Buffer.concat(parts.filter(p=>p.type==='IDAT').map(p=>p.body))
  const gray=new Uint8ClampedArray(w*h)
  const topLimit=Math.ceil(h*.32),botStart=Math.floor(h*.68)
  if(interlace===0){
    const stride=Math.ceil(w*channels*depth/8)
    const data=inflateSync(idat,{maxOutputLength:(stride+1)*h})
    if(data.length!==(stride+1)*h)throw Error('PNG 数据长度异常')
    unfilterRows(data,0,h,stride,step)
    const bg=chooseAlphaBackdrop(data,stride,w,h,channels,depth,type,palette,trns)
    for(let y=0;y<h;y++){
      if(y>=topLimit&&y<botStart)continue
      const start=y*(stride+1)+1
      for(let x=0;x<w;x++)gray[y*w+x]=sampleLuma(data,start,x,channels,depth,type,palette,trns,bg)
    }
    return gray
  }
  // Adam7 interlaced PNG support (no external deps)
  const x0=[0,4,0,2,0,1,0],dx=[8,8,4,4,2,2,1],y0=[0,0,4,0,2,0,1],dy=[8,8,8,4,4,2,2]
  let expected=0
  const passes=[]
  for(let p=0;p<7;p++){
    const pw=w>x0[p]?Math.ceil((w-x0[p])/dx[p]):0
    const ph=h>y0[p]?Math.ceil((h-y0[p])/dy[p]):0
    const stride=pw?Math.ceil(pw*channels*depth/8):0
    passes.push({pw,ph,stride,offset:expected})
    if(pw&&ph)expected+=(stride+1)*ph
  }
  const data=inflateSync(idat,{maxOutputLength:expected+64})
  if(data.length!==expected)throw Error('PNG 交错数据长度异常')
  for(let p=0;p<7;p++){
    const {pw,ph,stride,offset}=passes[p]
    if(!pw||!ph)continue
    unfilterRows(data,offset,ph,stride,step)
    for(let py=0;py<ph;py++){
      const y=y0[p]+py*dy[p]
      if(y>=topLimit&&y<botStart)continue
      const start=offset+py*(stride+1)+1
      for(let px=0;px<pw;px++){
        const x=x0[p]+px*dx[p]
        gray[y*w+x]=sampleLuma(data,start,px,channels,depth,type,palette,trns,255)
      }
    }
  }
  return gray
}

function sampleRgbPixel(data,start,x,channels,depth,type,palette,trns,bg){
  const off=x*channels*depth,i=start+(off>>3),d=depth===16?2:1
  const v0=depth<8?(data[i]>>(8-depth-(off%8)))&((1<<depth)-1):data[i]
  let r=bg[0],g=bg[1],b=bg[2],a=255
  if(type===3){
    const idx=v0*3
    if(palette&&idx+2<palette.length){r=palette[idx];g=palette[idx+1];b=palette[idx+2]}
    a=trns?.[v0]??255
  }else if(type===0||type===4){
    const l=depth<8?Math.round(v0*255/((1<<depth)-1)):v0
    r=g=b=l
    if(type===4)a=data[i+d]
  }else{
    r=v0;g=data[i+d];b=data[i+2*d]
    if(type===6)a=data[i+3*d]
  }
  if(a===255)return [r,g,b]
  return [
    Math.round(bg[0]+(r-bg[0])*a/255),
    Math.round(bg[1]+(g-bg[1])*a/255),
    Math.round(bg[2]+(b-bg[2])*a/255)
  ]
}

export function decodePngRgb(buf,bg=[251,244,228]){
  const parts=pngParts(buf)
  const head=parts[0].body
  const w=head.readUInt32BE(0),h=head.readUInt32BE(4),depth=head[8],type=head[9],interlace=head[12]
  const channels=[1,0,3,1,2,0,4][type]
  if(!w||!h||w*h>32e6||!channels||![1,2,4,8,16].includes(depth)||interlace>1)throw Error('PNG 格式不支持解码')
  const palette=parts.find(p=>p.type==='PLTE')?.body
  const trns=parts.find(p=>p.type==='tRNS')?.body
  const step=Math.ceil(channels*depth/8)
  const idat=Buffer.concat(parts.filter(p=>p.type==='IDAT').map(p=>p.body))
  const rgb=Buffer.allocUnsafe(w*h*3)
  if(interlace===0){
    const stride=Math.ceil(w*channels*depth/8)
    const data=inflateSync(idat,{maxOutputLength:(stride+1)*h})
    if(data.length!==(stride+1)*h)throw Error('PNG 数据长度异常')
    unfilterRows(data,0,h,stride,step)
    for(let y=0;y<h;y++){
      const start=y*(stride+1)+1
      if(depth===8&&type===2){
        data.copy(rgb,y*w*3,start,start+w*3)
      }else{
        for(let x=0;x<w;x++){
          const [r,g,b]=sampleRgbPixel(data,start,x,channels,depth,type,palette,trns,bg)
          const o=(y*w+x)*3
          rgb[o]=r;rgb[o+1]=g;rgb[o+2]=b
        }
      }
    }
    return {width:w,height:h,rgb}
  }
  const x0=[0,4,0,2,0,1,0],dx=[8,8,4,4,2,2,1],y0=[0,0,4,0,2,0,1],dy=[8,8,8,4,4,2,2]
  let expected=0
  const passes=[]
  for(let p=0;p<7;p++){
    const pw=w>x0[p]?Math.ceil((w-x0[p])/dx[p]):0
    const ph=h>y0[p]?Math.ceil((h-y0[p])/dy[p]):0
    const stride=pw?Math.ceil(pw*channels*depth/8):0
    passes.push({pw,ph,stride,offset:expected})
    if(pw&&ph)expected+=(stride+1)*ph
  }
  const data=inflateSync(idat,{maxOutputLength:expected+64})
  if(data.length!==expected)throw Error('PNG 交错数据长度异常')
  for(let p=0;p<7;p++){
    const {pw,ph,stride,offset}=passes[p]
    if(!pw||!ph)continue
    unfilterRows(data,offset,ph,stride,step)
    for(let py=0;py<ph;py++){
      const y=y0[p]+py*dy[p],start=offset+py*(stride+1)+1
      for(let px=0;px<pw;px++){
        const x=x0[p]+px*dx[p]
        const [r,g,b]=sampleRgbPixel(data,start,px,channels,depth,type,palette,trns,bg)
        const o=(y*w+x)*3
        rgb[o]=r;rgb[o+1]=g;rgb[o+2]=b
      }
    }
  }
  return {width:w,height:h,rgb}
}
