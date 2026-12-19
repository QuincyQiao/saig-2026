import {crc32,inflateSync,deflateSync} from 'node:zlib'
import {svg} from './svg.mjs'

function bounds(w,h){
  if(!w||!h||w*h>64000000)throw Error('图片为空或超过 6400 万像素')
}
function jpeg(b){
  let i=2
  if(b.readUInt16BE(b.length-2)!==0xffd9)throw Error('JPEG 不完整')
  while(i<b.length-4){
    if(b[i++]!==255)break
    while(b[i]===255)i++
    const mark=b[i++],len=b.readUInt16BE(i)
    if(len<2||i+len>b.length)break
    if([192,193,194].includes(mark)){
      const height=b.readUInt16BE(i+3),width=b.readUInt16BE(i+5),ch=b[i+7]
      bounds(width,height)
      if(b[i+2]!==8||![1,3,4].includes(ch)||!b.includes(Buffer.from([255,218]),i+len))break
      return {type:'jpeg',width,height,colors:['','Gray','','RGB','CMYK'][ch],data:b,filter:'DCTDecode',
        decode:ch===4&&b.includes(Buffer.from('Adobe'))?' /Decode [1 0 1 0 1 0 1 0]':''}
    }
    i+=len
  }
  throw Error('JPEG 格式不支持或损坏')
}
function paeth(a,b,c){
  const p=a+b-c,u=Math.abs(p-a),v=Math.abs(p-b),w=Math.abs(p-c)
  return u<=v&&u<=w?a:v<=w?b:c
}
function png(b){
  const idat=[]
  let head,palette,alpha,end=false
  for(let i=8;i+12<=b.length;){
    const size=b.readUInt32BE(i), chunk=b.toString('ascii',i+4,i+8),data=b.subarray(i+8,i+8+size)
    if(i+size+12>b.length||crc32(b.subarray(i+4,i+8+size))!==b.readUInt32BE(i+8+size))throw Error('PNG 校验失败')
    if(chunk==='IHDR')head=data
    if(chunk==='PLTE')palette=data
    if(chunk==='tRNS')alpha=data
    if(chunk==='IDAT')idat.push(data)
    if(chunk==='IEND'){end=true;break}
    i+=12+size
  }
  if(!end||head?.length!==13||!idat.length)throw Error('PNG 不完整')
  const width=head.readUInt32BE(),height=head.readUInt32BE(4),depth=head[8],mode=head[9],ch=[1,0,3,1,2,0,4][mode]
  bounds(width,height)
  if(!ch||head[10]||head[11]||head[12]||!(depth===8||([0,3].includes(mode)&&[1,2,4].includes(depth))||(mode!==3&&depth===16)))throw Error('请使用非隔行 PNG')
  const stride=Math.ceil(width*ch*depth/8),step=Math.ceil(ch*depth/8),expected=(stride+1)*height
  if(expected>320000000)throw Error('请减小 PNG 位深或尺寸')
  const src=inflateSync(Buffer.concat(idat),{maxOutputLength:expected})
  if(src.length!==expected)throw Error('PNG 数据长度错误')
  const rgb=Buffer.alloc(width*height*3),mask=(mode===4||mode===6||alpha)?Buffer.alloc(width*height):null
  for(let y=0;y<height;y++){
    const start=y*(stride+1)+1,f=src[start-1]
    if(f>4)throw Error('PNG 滤波错误')
    for(let p=start;p<start+stride;p++){
      const a=p>=start+step?src[p-step]:0,b=y?src[p-stride-1]:0,c=y&&p>=start+step?src[p-stride-1-step]:0
      src[p]+=f===0?0:f===1?a:f===2?b:f===3?(a+b)>>1:paeth(a,b,c)
    }
    for(let x=0;x<width;x++){
      const bit=x*ch*depth,p=start+(bit>>3),j=y*width+x,d=depth===16?2:1
      const v=depth<8?(src[p]>>(8-depth-bit%8))&((1<<depth)-1):src[p]
      let r=v,g=v,b=v,t=255
      if(mode===3){
        if(!palette||3*v+2>=palette.length)throw Error('PNG 色表损坏')
        r=palette[v*3];g=palette[v*3+1];b=palette[v*3+2];t=alpha?.[v]??255
      }else{
        if(depth<8)r=g=b=v*255/((1<<depth)-1)
        if(ch>=3){g=src[p+d];b=src[p+d*2]}
        if(mode===4||mode===6)t=src[p+(ch-1)*d]
        else if(alpha){
          let match=true
          for(let k=0;k<ch;k++)if(alpha.readUInt16BE(k*2)!==(depth===16?src.readUInt16BE(p+2*k):k?src[p+k]:v))match=false
          if(match)t=0
        }
      }
      rgb[j*3]=r;rgb[j*3+1]=g;rgb[j*3+2]=b
      if(mask)mask[j]=t
    }
  }
  return {type:'png',width,height,data:deflateSync(rgb),mask:mask&&deflateSync(mask),colors:'RGB',filter:'FlateDecode'}
}
export function parseImage(b,font){
  if(b.subarray(0,8).toString('hex')==='89504e470d0a1a0a')return png(b)
  if(b[0]===255&&b[1]===216)return jpeg(b)
  if(b.toString('utf8',0,1024).trimStart().startsWith('<'))return svg(b,font)
  throw Error('仅支持 PNG / JPEG / SVG')
}
export const warning='分辨率不足以印刷，建议换图或缩尺'
export function inspect(row,img){
  const {width,height,type}=img
  const dpi=type==='svg'?null:Math.min(width/(row.w+2*row.bleed),height/(row.h+2*row.bleed))*25.4
  return {width,height,type,dpi,ok:dpi===null||dpi+1e-9>=row.min}
}
