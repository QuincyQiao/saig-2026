// Baseline & Progressive JPEG luminance decoder + sample encoder.
// The reader only needs luminance, consuming chroma blocks where interleaved to stay in sync.
const zig = [0,1,8,16,9,2,3,10,17,24,32,25,18,11,4,5,12,19,26,33,40,48,41,34,27,20,13,6,7,14,21,28,35,42,49,56,57,50,43,36,29,22,15,23,30,37,44,51,58,59,52,45,38,31,39,46,53,60,61,54,47,55,62,63]
const basis = zig.map(k => Float64Array.from(zig, (_,p) => {
  const u=k%8,v=k>>3
  return (u?1:Math.SQRT1_2)*(v?1:Math.SQRT1_2)/4 *
    Math.cos((p%8+.5)*u*Math.PI/8)*Math.cos(((p>>3)+.5)*v*Math.PI/8)
}))
export function segment(id, body) {
  const h=Buffer.from([255,id,0,0])
  h.writeUInt16BE(body.length+2,2)
  return Buffer.concat([h,body])
}
const word = n => [n>>8,n&255]
export function sampleJPEG(rgb,w,h) {
  const q=zig.map(k=>Math.round(4+1.3*(k%8+(k>>3))))
  const dc=Array.from({length:12},(_,i)=>i), ac=[0,240]
  for(let r=0;r<16;r++) for(let s=1;s<=10;s++) ac.push(16*r+s)
  const table=(id,size,symbols)=>[id,...Array.from({length:16},(_,i)=>i+1===size?symbols.length:0),...symbols]
  const bytes=[], prev=[0,0,0], block=new Float64Array(64)
  let bits=0,n=0
  function push(value,count) {
    bits=bits<<count | value
    n+=count
    while(n>=8) {
      const b=bits>>>(n-=8)&255
      bytes.push(b)
      if(b===255) bytes.push(0)
    }
  }
  for(let y=0;y<h;y+=8) for(let x=0;x<w;x+=8) for(let c=0;c<3;c++) {
    for(let p=0;p<64;p++){
      const i=(Math.min(h-1,y+(p>>3))*w+Math.min(w-1,x+p%8))*3
      const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
      block[p]=[.299*r+.587*g+.114*b-128,-.168736*r-.331264*g+.5*b,.5*r-.418688*g-.081312*b][c]
    }
    let zeros=0
    for(let k=0;k<64;k++) {
      let sum=0
      for(let p=0;p<64;p++) sum+=block[p]*basis[k][p]
      let val=Math.round(sum/q[k])
      if(!k) {const diff=val-prev[c];prev[c]=val;val=diff}
      else if(!val){zeros++;continue}
      const size=32-Math.clz32(Math.abs(val))
      if(!k) push(size,4)
      else {
        while(zeros>=16){push(1,8);zeros-=16}
        push(ac.indexOf(16*zeros+size),8)
        zeros=0
      }
      push(val<0?val+(1<<size)-1:val,size)
    }
    if(zeros) push(0,8)
  }
  if(n) push((1<<(8-n))-1,8-n)
  return Buffer.concat([Buffer.from([255,216]),
    segment(224,Buffer.from([74,70,73,70,0,1,1,0,0,1,0,1,0,0])),
    segment(219,Buffer.from([0,...q])),
    segment(192,Buffer.from([8,...word(h),...word(w),3,1,17,0,2,17,0,3,17,0])),
    segment(196,Buffer.from([...table(0,4,dc),...table(16,8,ac)])),
    segment(218,Buffer.from([3,1,0,2,0,3,0,0,63,0])),
    Buffer.from(bytes),Buffer.from([255,217])])
}

export function jpegParts(buf) {
  const parts=[]
  let i=2
  while(i<buf.length && parts.length<8192) {
    if(buf[i++]!==255) break
    while(buf[i]===255)i++
    const id=buf[i++]
    if(id===217){
      if(i!==buf.length) throw Error('JPEG 尾部存在额外数据，暂停处理')
      return parts
    }
    const len=buf.readUInt16BE(i)
    if(len<2||i+len>buf.length)break
    const body=buf.subarray(i+2,i+len)
    i+=len
    const part={id,body,end:i}
    parts.push(part)
    if(id===218) {
      while(i<buf.length) {
        if(buf[i]!==255){i++;continue}
        if(buf[i+1]===0 || (buf[i+1]>=208&&buf[i+1]<=215)){i+=2;continue}
        break
      }
      part.scan=buf.subarray(part.end,i)
    }
  }
  throw Error('JPEG 段损坏或不完整')
}

function parseDqt(b, quant) {
  for(let i=0;i<b.length;){
    const info=b[i++], prec=info>>4, tid=info&15
    if(tid>3)return false
    const bytes=prec?128:64
    if(i+bytes>b.length)return false
    if(prec){
      const arr=new Uint16Array(64)
      for(let k=0;k<64;k++)arr[k]=b.readUInt16BE(i+k*2)
      quant[tid]=arr
    }else quant[tid]=b.subarray(i,i+64)
    i+=bytes
  }
  return true
}

function parseDht(b, tables) {
  for(let i=0;i<b.length;){
    const id=b[i++]
    if(i+16>b.length)return false
    const tree=tables[id]=new Map()
    const sizes=b.subarray(i,i+16)
    i+=16
    let code=0
    for(let s=1;s<=16;s++){
      for(let t=0;t<sizes[s-1];t++){
        if(i>=b.length)return false
        tree.set((1<<s)+code++,b.readUInt8(i++))
      }
      code*=2
    }
  }
  return true
}

function makeBitReader(scan) {
  let pos=0,bits=0,left=0
  function read(n) {
    while(left<n){
      if(pos>=scan.length)throw Error('JPEG 熵编码提前结束')
      const b=scan.readUInt8(pos++)
      if(b===255){
        if(pos>=scan.length)throw Error('JPEG 熵编码损坏')
        const next=scan[pos++]
        if(next!==0)throw Error('JPEG 熵编码损坏')
      }
      bits=bits<<8 | b
      left+=8
    }
    return bits>>>(left-=n)&((1<<n)-1)
  }
  function symbol(tree) {
    if(!tree)throw Error('JPEG 缺少霍夫曼表')
    let code=1
    for(let i=1;i<=16;i++) {
      code=code*2+read(1)
      const val=tree.get(code)
      if(val!==undefined)return val
    }
    throw Error('JPEG 编码表不匹配')
  }
  function signed(n) {
    if(!n)return 0
    if(n>12)throw Error('JPEG 系数无效')
    const v=read(n)
    return v<(1<<(n-1))?v+1-(1<<n):v
  }
  function restart() {
    left=0
    if(scan[pos++]!==255||(scan[pos++]&248)!==208)throw Error('JPEG 重启段无效')
  }
  return {read,symbol,signed,restart}
}

function decodeProgressiveY(parts, frame, w, h) {
  const compCount=frame[5]
  if(!compCount||compCount>4)return null
  const frameComps=new Map()
  let firstComp=null,maxX=1,maxY=1
  for(let j=0;j<compCount;j++){
    const id=frame[6+j*3], sampling=frame[7+j*3], qid=frame[8+j*3]
    const cx=sampling>>4, cy=sampling&15
    if(!cx||!cy||cx>4||cy>4)return null
    const info={id,x:cx,y:cy,qid,last:0}
    frameComps.set(id,info)
    if(!firstComp)firstComp=info
    if(cx>maxX)maxX=cx
    if(cy>maxY)maxY=cy
  }
  if(!firstComp||firstComp.x!==maxX||firstComp.y!==maxY)return null

  const mcuCols=Math.ceil(w/(8*maxX)), mcuRows=Math.ceil(h/(8*maxY))
  const strideX=mcuCols*firstComp.x, strideY=mcuRows*firstComp.y
  const totalBlocks=strideX*strideY
  if(totalBlocks>600000)return null
  const coeffs=Array.from({length:totalBlocks},()=>new Int16Array(64))
  const nonInterleavedW=Math.ceil(w/8), nonInterleavedH=Math.ceil(h/8)

  const quant={}, tables={}
  let interval=0
  for(const part of parts){
    const {id,body,scan}=part
    if(id===221&&body.length>=2)interval=body.readUInt16BE()
    else if(id===219){if(!parseDqt(body,quant))return null}
    else if(id===196){if(!parseDht(body,tables))return null}
    else if(id===218&&scan){
      const ns=body[0]
      if(!ns||body.length<1+2*ns+3)return null
      const ss=body[1+2*ns], se=body[2+2*ns], ahal=body[3+2*ns]
      const ah=ahal>>4, al=ahal&15
      const scanComps=[]
      for(let j=0;j<ns;j++){
        const cid=body[1+2*j], t=body[2+2*j]
        const fc=frameComps.get(cid)
        if(!fc)return null
        fc.last=0
        scanComps.push({fc,dc:tables[t>>4],ac:tables[16+(t&15)]})
      }
      // Non-interleaved scan for chroma can be safely skipped
      if(ns===1&&scanComps[0].fc!==firstComp)continue

      const {read,symbol,signed,restart}=makeBitReader(scan)
      const p1=1<<al, m1=-p1
      let mcu=0, eobrun=0

      const decodeAcFirst=(blk,ac)=>{
        if(eobrun>0){eobrun--;return}
        for(let k=ss;k<=se;k++){
          const rs=symbol(ac), r=rs>>4, s=rs&15
          if(s===0){
            if(r===15){k+=15;continue}
            eobrun=(1<<r)+(r?read(r):0)-1
            break
          }
          k+=r
          if(k>se)throw Error('JPEG 渐进系数越界')
          blk[k]=signed(s)<<al
        }
      }
      const decodeAcRefine=(blk,ac)=>{
        let k=ss
        const refineNz=(idx)=>{
          if(read(1))blk[idx]+=blk[idx]>0?p1:m1
        }
        if(eobrun===0){
          while(k<=se){
            const rs=symbol(ac), r=rs>>4, s=rs&15
            let newVal=0
            if(s!==0){
              if(s!==1)throw Error('JPEG 渐进精化幅值无效')
              newVal=read(1)?p1:m1
            }else if(r!==15){
              eobrun=(1<<r)+(r?read(r):0)
              break
            }
            let zeros=r
            while(k<=se){
              if(blk[k]!==0){
                refineNz(k)
              }else{
                if(zeros===0)break
                zeros--
              }
              k++
            }
            if(s!==0&&k<=se)blk[k]=newVal
            k++
          }
        }
        if(eobrun>0){
          while(k<=se){
            if(blk[k]!==0)refineNz(k)
            k++
          }
          eobrun--
        }
      }

      if(ns>1){
        for(let my=0;my<mcuRows;my++)for(let mx=0;mx<mcuCols;mx++){
          if(interval&&mcu&&mcu%interval===0){
            restart()
            for(const sc of scanComps)sc.fc.last=0
            eobrun=0
          }
          mcu++
          for(const sc of scanComps){
            const fc=sc.fc
            for(let v=0;v<fc.y;v++)for(let u=0;u<fc.x;u++){
              if(ah===0){
                fc.last+=signed(symbol(sc.dc))
                if(fc===firstComp){
                  const bx=mx*fc.x+u, by=my*fc.y+v
                  coeffs[by*strideX+bx][0]=fc.last<<al
                }
              }else{
                const bit=read(1)
                if(fc===firstComp){
                  const bx=mx*fc.x+u, by=my*fc.y+v
                  coeffs[by*strideX+bx][0]|=bit<<al
                }
              }
            }
          }
        }
      }else{
        const sc=scanComps[0]
        for(let by=0;by<nonInterleavedH;by++)for(let bx=0;bx<nonInterleavedW;bx++){
          if(interval&&mcu&&mcu%interval===0){
            restart()
            sc.fc.last=0
            eobrun=0
          }
          mcu++
          const blk=coeffs[by*strideX+bx]
          if(ss===0){
            if(ah===0){
              sc.fc.last+=signed(symbol(sc.dc))
              blk[0]=sc.fc.last<<al
            }else{
              blk[0]|=read(1)<<al
            }
          }else if(ah===0){
            decodeAcFirst(blk,sc.ac)
          }else{
            decodeAcRefine(blk,sc.ac)
          }
        }
      }
    }
  }

  const q=quant[firstComp.qid]
  if(!q)return null
  const gray=new Uint8ClampedArray(w*h), block=new Float64Array(64)
  const topLimit=h*.32, botStart=h*.68
  for(let by=0;by<nonInterleavedH;by++){
    const py0=by*8
    if(py0>=topLimit&&py0+8<botStart)continue
    for(let bx=0;bx<nonInterleavedW;bx++){
      const c=coeffs[by*strideX+bx]
      block.fill(128+c[0]*q[0]/8)
      for(let k=1;k<64;k++){
        const amp=c[k]*q[k]
        if(amp)for(let p=0;p<64;p++)block[p]+=amp*basis[k][p]
      }
      const px0=bx*8
      for(let p=0;p<64;p++){
        const px=px0+(p%8), py=py0+(p>>3)
        if(px<w&&py<h)gray[py*w+px]=block[p]
      }
    }
  }
  return gray
}

export function jpegGray(parts,w,h) {
  const sof=parts.find(p=>[192,193,194].includes(p.id))
  const frame=sof?.body
  const scans=parts.filter(p=>p.scan)
  if(!frame||frame[0]!==8||!scans.length)return null
  if(sof.id===194||scans.length>1){
    try{return decodeProgressiveY(parts,frame,w,h)}catch{return null}
  }
  if(scans[0].body[0]!==frame[5])return null
  const quant={},tables={},components=[]
  let interval=0
  for(const {id,body:b} of parts){
    if(id===218)break
    if(id===221)interval=b.readUInt16BE()
    if(id===219){if(!parseDqt(b,quant))return null}
    if(id===196){if(!parseDht(b,tables))return null}
  }
  const {body,scan}=scans[0]
  for(let j=0;j<body[0];j++){
    let k=6
    while(k<frame.length&&frame[k]!==body[2*j+1])k+=3
    const sampling=frame.readUInt8(k+1), t=body[2*j+2]
    components.push({x:sampling>>4,y:sampling&15,q:quant[frame[k+2]],dc:tables[t>>4],ac:tables[16+(t&15)],last:0})
  }
  if(!components.length||components.length>4||components.some(c=>!c.x||!c.y||c.x>4||c.y>4))throw Error('JPEG 采样无效')
  const first=components[0]
  if(components.some(c=>c.x>first.x||c.y>first.y))return null
  const {symbol,signed,restart}=makeBitReader(scan)
  const gray=new Uint8ClampedArray(w*h), block=new Float64Array(64)
  const topLimit=h*.32, botStart=h*.68
  let mcu=0
  for(let y=0;y<h;y+=8*first.y)for(let x=0;x<w;x+=8*first.x){
    if(interval&&mcu&&mcu%interval===0){
      restart()
      for(const c of components)c.last=0
    }
    mcu++
    for(const c of components)for(let v=0;v<c.y;v++)for(let u=0;u<c.x;u++){
      c.last+=signed(symbol(c.dc))
      const by=y+8*v
      const draw=c===first && (by<topLimit || by+8>=botStart)
      if(draw)block.fill(128+c.last*c.q[0]/8)
      for(let k=1;k<64;k++) {
        const token=symbol(c.ac)
        if(!token)break
        k+=token>>4
        if(k>=64)throw Error('JPEG 系数越界')
        const amp=signed(token&15)*c.q[k]
        if(draw&&amp)for(let p=0;p<64;p++)block[p]+=amp*basis[k][p]
      }
      if(draw)for(let p=0;p<64;p++){
        const px=x+8*u+p%8,py=by+(p>>3)
        if(px<w&&py<h)gray[py*w+px]=block[p]
      }
    }
  }
  return gray
}
