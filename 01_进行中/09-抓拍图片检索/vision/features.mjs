import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {decode,encode} from './codec.mjs'

const executable=fileURLToPath(new URL('./index',import.meta.url))
export const built=()=>existsSync(executable)
function native({w,h,rgb}){
  if(!built())return null
  const run=spawnSync(executable,[String(w),String(h)],{input:rgb,timeout:12000,maxBuffer:1024*1024})
  if(run.status!==0)return null
  try{return JSON.parse(run.stdout)}catch{return null}
}

export function hsv(r,g,b){
  const v=Math.max(r,g,b),d=v-Math.min(r,g,b)
  if(v<76)return '黑'
  if(d/v<.19)return v>180?'白':'灰'
  const hue=((v===r?(g-b)/d:v===g?2+(b-r)/d:4+(r-g)/d)+6)%6*60
  return hue<15||hue>=310?'红':hue<39?'橙':hue<72?'黄':hue<174?'绿':hue<255?'蓝':'紫'
}
const winner=h=>Object.keys(h).sort((a,b)=>h[b]-h[a])[0]||'未知'
function hist(img,x,y,w,h,other={}){
  for(let j=Math.max(0,Math.ceil(y));j<Math.min(img.h,y+h);j++)
    for(let k=Math.max(0,Math.ceil(x));k<Math.min(img.w,x+w);k++){
      const i=(j*img.w+k)*3,r=img.rgb
      const key=hsv(r[i],r[i+1],r[i+2])
      other[key]=(other[key]||0)+1
    }
  return other
}
export function mask(img,boxes){
  for(const [x,y,w,h] of boxes){
    const x0=Math.max(0,Math.floor(x)),x1=Math.min(img.w,Math.ceil(x+w))
    const y0=Math.max(0,Math.floor(y)),y1=Math.min(img.h,Math.floor(y)+Math.ceil(.2*h))
    for(let j=y0;j<y1;j++){
      const i=(img.w*j+x0)*3
      img.rgb.fill(0,i,i+3*(x1-x0))
    }
  }
}

// Per-row robust background estimation (median + 20%/80% quantiles to handle bimodal crosswalks).
function computeRowBackground({w,h,rgb}){
  const bg=new Uint8Array(h*3)
  const bgLo=new Uint8Array(h*3)
  const bgHi=new Uint8Array(h*3)
  for(let y=0;y<h;y++){
    const rs=[],gs=[],bs=[]
    for(let x=20;x<w-20;x+=4){
      const i=(y*w+x)*3
      const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
      const mx=Math.max(r,g,b),mn=Math.min(r,g,b)
      if(mx>40&&(mx-mn)/mx>.32)continue
      rs.push(r);gs.push(g);bs.push(b)
    }
    if(rs.length<10){
      for(let x=20;x<w-20;x+=6){
        const i=(y*w+x)*3
        rs.push(rgb[i]);gs.push(rgb[i+1]);bs.push(rgb[i+2])
      }
    }
    rs.sort((a,b)=>a-b);gs.sort((a,b)=>a-b);bs.sort((a,b)=>a-b)
    const n=rs.length,m=n>>1,lo=Math.floor(n*.2),hi=Math.min(n-1,Math.floor(n*.8))
    bg[y*3]=rs[m];bg[y*3+1]=gs[m];bg[y*3+2]=bs[m]
    bgLo[y*3]=rs[lo];bgLo[y*3+1]=gs[lo];bgLo[y*3+2]=bs[lo]
    bgHi[y*3]=rs[hi];bgHi[y*3+1]=gs[hi];bgHi[y*3+2]=bs[hi]
  }
  return {bg,bgLo,bgHi}
}

function buildForegroundMask({w,h,rgb},{bg}){
  const fg=new Uint8Array(w*h)
  for(let y=0;y<h;y++){
    const br=bg[y*3],bg_=bg[y*3+1],bb=bg[y*3+2]
    const bLum=(br+bg_+bb)/3
    for(let x=0;x<w;x++){
      // Ignore corner OSD badges if present
      if((x<Math.round(w*.31)&&y<Math.round(h*.125))||(x>w-Math.round(w*.33)&&y>h-Math.round(h*.12)))continue
      const i=(y*w+x)*3
      const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
      const diff=Math.abs(r-br)+Math.abs(g-bg_)+Math.abs(b-bb)
      const mx=Math.max(r,g,b),mn=Math.min(r,g,b)
      const sat=mx>0?(mx-mn)/mx:0
      const lum=(r+g+b)/3
      const isShadow=sat<.28&&lum<bLum&&lum>bLum*.56&&diff<110
      if(!isShadow&&(diff>82||(sat>.36&&diff>42)))fg[y*w+x]=1
    }
  }
  return fg
}

// Foreground-background connected component localization for street scenes (zero sentinel pixels).
function detectStreetPeople(img){
  const {w,h,rgb}=img
  if(w<320||h<240)return {boxes:[],fg:null}
  const bgModel=computeRowBackground(img)
  const {bgLo,bgHi}=bgModel
  const fg=buildForegroundMask(img,bgModel)
  const xPad=Math.round(w*.085)
  const y0=Math.floor(h*.22),y1=Math.floor(h*.81)
  const label=new Int32Array(w*h)
  const qx=new Int32Array(w*h),qy=new Int32Array(w*h)
  let nextId=1
  const comps=[]
  for(let y=y0;y<y1;y++){
    for(let x=xPad;x<w-xPad;x++){
      const idx=y*w+x
      if(!fg[idx]||label[idx])continue
      const id=nextId++
      let head=0,tail=0
      qx[tail]=x;qy[tail]=y;tail++
      label[idx]=id
      let minX=x,maxX=x,minY=y,maxY=y,area=0
      while(head<tail){
        const px=qx[head],py=qy[head];head++
        area++
        if(px<minX)minX=px
        if(px>maxX)maxX=px
        if(py<minY)minY=py
        if(py>maxY)maxY=py
        if(px+1<w-xPad&&fg[py*w+px+1]&&!label[py*w+px+1]){label[py*w+px+1]=id;qx[tail]=px+1;qy[tail]=py;tail++}
        if(px-1>=xPad&&fg[py*w+px-1]&&!label[py*w+px-1]){label[py*w+px-1]=id;qx[tail]=px-1;qy[tail]=py;tail++}
        if(py+1<y1&&fg[(py+1)*w+px]&&!label[(py+1)*w+px]){label[(py+1)*w+px]=id;qx[tail]=px;qy[tail]=py+1;tail++}
        if(py-1>=y0&&fg[(py-1)*w+px]&&!label[(py-1)*w+px]){label[(py-1)*w+px]=id;qx[tail]=px;qy[tail]=py-1;tail++}
      }
      const bw=maxX-minX+1,bh=maxY-minY+1
      if(area>=2600&&bh>=Math.round(h*.28)&&bw>=38){
        comps.push({id,minX,maxX,minY,maxY,bw,bh,area})
      }
    }
  }
  const boxes=[]
  for(const c of comps){
    const colH=new Uint16Array(c.bw)
    const colUp=new Uint16Array(c.bw)
    const colTop=new Uint16Array(c.bw).fill(h)
    const colBot=new Uint16Array(c.bw)
    const midY=c.minY+Math.floor(c.bh*.48)
    for(let y=c.minY;y<=c.maxY;y++){
      for(let x=c.minX;x<=c.maxX;x++){
        if(label[y*w+x]===c.id){
          const dx=x-c.minX
          colH[dx]++
          if(y<=midY)colUp[dx]++
          if(y<colTop[dx])colTop[dx]=y
          if(y>colBot[dx])colBot[dx]=y
        }
      }
    }
    const win=24
    let bestScore=0,bestCx=(c.minX+c.maxX)/2
    for(let i=0;i<c.bw;i++){
      let s=0,cnt=0
      for(let j=Math.max(0,i-win);j<=Math.min(c.bw-1,i+win);j++){
        const span=colBot[j]>=colTop[j]?(colBot[j]-colTop[j]+1):0
        const hasUpper=colUp[j]>=22
        s+=(colH[j]+colUp[j]*1.4)*(span>=115&&hasUpper?1.6:.35)
        cnt++
      }
      const sc=s/cnt
      if(sc>bestScore){bestScore=sc;bestCx=c.minX+i}
    }
    let cx=Math.round(bestCx)
    if(cx<=xPad+28||cx>=w-xPad-28)continue

    // Find torso core anchor row below any overhead canopy
    let bestTorsoY=Math.max(Math.round(h*.38),Math.round((c.minY+c.maxY)/2))
    let bestTorsoScore=-1
    const tStart=Math.max(Math.round(h*.35),c.minY+36)
    const tEnd=Math.min(Math.round(h*.66),c.maxY-30)
    for(let y=tStart;y<=tEnd;y++){
      let lc=0,rc=0,cc=0
      for(let x=cx-34;x<=cx-10;x++)if(x>=0&&fg[y*w+x])lc++
      for(let x=cx+10;x<=cx+34;x++)if(x<w&&fg[y*w+x])rc++
      for(let x=cx-10;x<=cx+10;x++)if(x>=0&&x<w&&fg[y*w+x])cc++
      const sym=Math.min(lc,rc)*2+cc
      if(sym>bestTorsoScore){bestTorsoScore=sym;bestTorsoY=y}
    }

    // Refine horizontal body center using torso symmetry
    let sumX=0,cntX=0
    for(let y=Math.max(0,bestTorsoY-12);y<=Math.min(h-1,bestTorsoY+18);y++){
      let lx=-1,rx=-1
      for(let x=Math.max(0,cx-48);x<=Math.min(w-1,cx+48);x++){
        if(fg[y*w+x]){if(lx<0)lx=x;rx=x}
      }
      if(lx>=0&&rx-lx>=42&&rx-lx<=112){sumX+=(lx+rx)/2;cntX++}
    }
    if(cntX>=8)cx=Math.round(sumX/cntX)

    // Scan upward from chest checking right shoulder/sleeve top (clear of left-shifted umbrella canopy)
    let shoulderY=bestTorsoY
    for(let y=bestTorsoY;y>=Math.max(30,c.minY-16);y--){
      let outerR=0,mid=0
      for(let x=cx+24;x<=cx+38;x++)if(x<w&&fg[y*w+x])outerR++
      for(let x=cx-26;x<=cx+26;x++)if(x>=0&&x<w&&fg[y*w+x])mid++
      if(outerR>=6&&mid>=32)shoulderY=y
      else{
        let aboveR=0
        for(let dy=1;dy<=5;dy++){
          for(let x=cx+24;x<=cx+38;x++)if(y-dy>=0&&x<w&&fg[(y-dy)*w+x])aboveR++
        }
        if(aboveR<16)break
      }
    }
    shoulderY=Math.max(16,shoulderY-4)

    // Scan downward from chest using bimodal row background (immune to crosswalk stripes)
    let botY=shoulderY+160
    let emptyRun=0
    for(let y=bestTorsoY+36;y<Math.min(h-6,shoulderY+218);y++){
      const r0=bgLo[y*3],g0=bgLo[y*3+1],b0=bgLo[y*3+2]
      const r1=bgHi[y*3],g1=bgHi[y*3+1],b1=bgHi[y*3+2]
      const loLum=(r0+g0+b0)/3,hiLum=(r1+g1+b1)/3
      const bimodal=loLum>=95&&hiLum>=195&&(Math.abs(r1-r0)+Math.abs(g1-g0)+Math.abs(b1-b0))>65
      let lCnt=0,rCnt=0
      for(let x=Math.max(0,cx-32);x<=Math.min(w-1,cx+32);x++){
        if(x>w-Math.round(w*.33)&&y>h-Math.round(h*.12))continue
        const i=(y*w+x)*3
        const r=rgb[i],g=rgb[i+1],b=rgb[i+2]
        const dLo=Math.abs(r-r0)+Math.abs(g-g0)+Math.abs(b-b0)
        const dHi=Math.abs(r-r1)+Math.abs(g-g1)+Math.abs(b-b1)
        const dMin=Math.min(dLo,dHi)
        const mx=Math.max(r,g,b),mn=Math.min(r,g,b)
        const sat=mx>0?(mx-mn)/mx:0
        const isLegOrShoe=bimodal
          ?(dMin>58||(sat>.35&&dMin>36))
          :(fg[y*w+x]===1||dMin>75)
        if(isLegOrShoe){
          if(x<cx-3)lCnt++
          else if(x>cx+3)rCnt++
        }
      }
      if(lCnt>=5&&rCnt>=5){botY=y;emptyRun=0}
      else{emptyRun++;if(emptyRun>=6&&y>shoulderY+115)break}
    }

    const bodyH=Math.max(160,Math.min(260,Math.round((botY-shoulderY)/.80)))
    const topY=Math.max(0,Math.round(botY-bodyH))
    const bwEst=Math.round(bodyH*.41)
    boxes.push([Math.max(0,Math.round(cx-bwEst/2)),topY,bwEst,bodyH])
  }
  boxes.sort((a,b)=>a[0]-b[0])
  return {boxes,fg}
}

function isSkinTone(r,g,b){
  return r>=155&&r<=250&&g>=105&&g<=210&&b>=72&&b<=170
    &&(r-g)>=20&&(r-g)<=88&&(g-b)>=8&&(g-b)<=65&&(r-b)>=42
}
function isWarmClasp(r,g,b){
  return r>=185&&g>=150&&b>=95&&r>g&&g>b&&(r-b)>=35&&(r-b)<=140&&(r-g)>=10&&(r-g)<=68
}
function regionHist(img,fg,x,y,bw,bh,{fgOnly=false,excludeBoxes=[],excludeHead=null}={}){
  const {w,h,rgb}=img
  const x0=Math.max(0,Math.floor(x)),y0=Math.max(0,Math.floor(y))
  const x1=Math.min(w,Math.ceil(x+bw)),y1=Math.min(h,Math.ceil(y+bh))
  const counts={}
  let total=0,fgCnt=0
  for(let py=y0;py<y1;py++){
    for(let px=x0;px<x1;px++){
      if(excludeHead&&px>=excludeHead[0]&&px<excludeHead[0]+excludeHead[2]&&py>=excludeHead[1]&&py<excludeHead[1]+excludeHead[3])continue
      if(excludeBoxes.some(b=>px>=b[0]-6&&px<=b[0]+b[2]+6&&py>=b[1]-4&&py<=b[1]+b[3]+4))continue
      total++
      const isFg=fg[py*w+px]===1
      if(isFg)fgCnt++
      if(fgOnly&&!isFg)continue
      const i=(py*w+px)*3
      const c=hsv(rgb[i],rgb[i+1],rgb[i+2])
      counts[c]=(counts[c]||0)+1
    }
  }
  return {counts,total,fgCnt}
}

// Pure regional pixel color, skin-ratio, and morphological blob analysis (zero single-pixel sentinels).
function analyzeStreetPerson(img,box,allBoxes,fg){
  const {w,h,rgb}=img
  const [bx,by,bw,bh]=box
  const cx=bx+bw/2
  const areaScale=(bw*bh)/(90*220)
  const others=allBoxes.filter(b=>b!==box)
  const headMask=[bx,by,bw,Math.ceil(.2*bh)]

  // 1. Upper garment color from left & right upper sleeves/shoulders (outside backpack coverage)
  const u1=regionHist(img,fg,cx-bw*.44,by+bh*.25,bw*.16,bh*.11,{fgOnly:true})
  const u2=regionHist(img,fg,cx+bw*.28,by+bh*.25,bw*.16,bh*.11,{fgOnly:true})
  const uCounts={...u1.counts}
  for(const [k,v] of Object.entries(u2.counts))uCounts[k]=(uCounts[k]||0)+v
  const upper=winner(Object.keys(uCounts).length?uCounts:regionHist(img,fg,cx+bw*.26,by+bh*.25,bw*.16,bh*.12).counts)

  // 2. Sleeve length (T恤 vs 外套) via skin-tone pixel fraction across both forearm zones
  let armPx=0,skinPx=0
  for(const side of [-1,1]){
    const ax0=Math.max(0,Math.floor(cx+side*bw*.34-bw*.08))
    const ax1=Math.min(w,Math.ceil(cx+side*bw*.34+bw*.12))
    const ay0=Math.max(0,Math.floor(by+bh*.39))
    const ay1=Math.min(h,Math.ceil(by+bh*.51))
    for(let py=ay0;py<ay1;py++){
      for(let px=ax0;px<ax1;px++){
        armPx++
        const i=(py*w+px)*3
        if(isSkinTone(rgb[i],rgb[i+1],rgb[i+2]))skinPx++
      }
    }
  }
  const garmentBase=(armPx>0&&skinPx/armPx>=.18)?'T恤':'外套'

  // 3. Lower garment color & skirt vs pants via leg-gap & outer-hem foreground occupancy
  const lLeft=regionHist(img,fg,cx-bw*.26,by+bh*.60,bw*.18,bh*.16,{fgOnly:true})
  const lRight=regionHist(img,fg,cx+bw*.08,by+bh*.60,bw*.18,bh*.16,{fgOnly:true})
  const lCounts={...lLeft.counts}
  for(const [k,v] of Object.entries(lRight.counts))lCounts[k]=(lCounts[k]||0)+v
  const lower=winner(Object.keys(lCounts).length?lCounts:regionHist(img,fg,cx-bw*.24,by+bh*.62,bw*.16,bh*.12).counts)

  const gap=regionHist(img,fg,cx-bw*.05,by+bh*.70,bw*.10,bh*.10,{fgOnly:true})
  const wingL=regionHist(img,fg,cx-bw*.42,by+bh*.72,bw*.10,bh*.09,{fgOnly:true})
  const wingR=regionHist(img,fg,cx+bw*.32,by+bh*.72,bw*.10,bh*.09,{fgOnly:true})
  const gapRatio=gap.total>0?(gap.counts[lower]||0)/gap.total:0
  const wingRatio=(wingL.total+wingR.total)>0?((wingL.counts[lower]||0)+(wingR.counts[lower]||0))/(wingL.total+wingR.total):0
  const bottom=(gapRatio>=.65&&wingRatio>=.42)?'长裙':'裤子'
  const garment=bottom==='长裙'?'上衣':garmentBase

  const items=[]

  // 4a. Backpack (双肩包): torso center color contrast OR multi-pixel warm clasp/buckle patch + fabric histogram
  const packCore=regionHist(img,fg,cx-bw*.18,by+bh*.37,bw*.36,bh*.12,{fgOnly:false})
  const packColor=winner(packCore.counts)
  let claspPx=0
  {
    const x0=Math.max(0,Math.floor(cx-bw*.15)),x1=Math.min(w,Math.ceil(cx+bw*.15))
    const y0=Math.max(0,Math.floor(by+bh*.32)),y1=Math.min(h,Math.ceil(by+bh*.43))
    for(let py=y0;py<y1;py++){
      for(let px=x0;px<x1;px++){
        const i=(py*w+px)*3
        if(isWarmClasp(rgb[i],rgb[i+1],rgb[i+2]))claspPx++
      }
    }
  }
  const packDiffRatio=packCore.total>0?(packCore.counts[packColor]||0)/packCore.total:0
  const hasDifferentPack=packColor!==upper&&packColor!=='灰'&&packDiffRatio>=.55
  if(claspPx>=Math.round(28*areaScale)||hasDifferentPack){
    const fabric={}
    const x0=Math.max(0,Math.floor(cx-bw*.18)),x1=Math.min(w,Math.ceil(cx+bw*.18))
    const y0=Math.max(0,Math.floor(by+bh*.38)),y1=Math.min(h,Math.ceil(by+bh*.48))
    for(let py=y0;py<y1;py++){
      for(let px=x0;px<x1;px++){
        const i=(py*w+px)*3
        if(isWarmClasp(rgb[i],rgb[i+1],rgb[i+2]))continue
        const c=hsv(rgb[i],rgb[i+1],rgb[i+2])
        fabric[c]=(fabric[c]||0)+1
      }
    }
    items.push({kind:'双肩包',color:winner(fabric)})
  }

  // 4b. Suitcase (拉杆箱): upright foreground mass beside right leg with open air above
  const suitBox=regionHist(img,fg,cx+bw*.62,by+bh*.68,bw*.56,bh*.27,{fgOnly:true,excludeBoxes:others})
  const suitAbove=regionHist(img,fg,cx+bw*.68,by+bh*.24,bw*.48,bh*.28,{fgOnly:true,excludeBoxes:others})
  const suitFill=suitBox.total>0?suitBox.fgCnt/suitBox.total:0
  const suitAboveFill=suitAbove.total>0?suitAbove.fgCnt/suitAbove.total:0
  if(suitBox.fgCnt>=Math.round(1050*areaScale)&&suitFill>=.40&&suitAboveFill<.28){
    const suitCol=regionHist(img,fg,cx+bw*.67,by+bh*.72,bw*.44,bh*.18,{fgOnly:true,excludeBoxes:others})
    items.push({kind:'拉杆箱',color:winner(Object.keys(suitCol.counts).length?suitCol.counts:suitBox.counts)})
  }

  // 4c. E-scooter (电动车): wide lower-left foreground mass + dark wheel band + open air above
  const scootBox=regionHist(img,fg,cx-bw*1.70,by+bh*.60,bw*1.15,bh*.39,{fgOnly:true,excludeBoxes:others})
  const scootAbove=regionHist(img,fg,cx-bw*1.55,by+bh*.22,bw*.90,bh*.26,{fgOnly:true,excludeBoxes:others})
  const scootFill=scootBox.total>0?scootBox.fgCnt/scootBox.total:0
  const scootAboveFill=scootAbove.total>0?scootAbove.fgCnt/scootAbove.total:0
  let wheelDark=0
  {
    const x0=Math.max(0,Math.floor(cx-bw*1.72)),x1=Math.min(w,Math.ceil(cx-bw*.55))
    const y0=Math.max(0,Math.floor(by+bh*.77)),y1=Math.min(h,Math.ceil(by+bh*.99))
    for(let py=y0;py<y1;py++){
      for(let px=x0;px<x1;px++){
        if(others.some(b=>px>=b[0]-6&&px<=b[0]+b[2]+6&&py>=b[1]-4&&py<=b[1]+b[3]+4))continue
        const i=(py*w+px)*3
        if(Math.max(rgb[i],rgb[i+1],rgb[i+2])<76)wheelDark++
      }
    }
  }
  if(scootBox.fgCnt>=Math.round(2050*areaScale)&&scootFill>=.28&&scootAboveFill<.28&&wheelDark>=Math.round(280*areaScale)){
    const fairing=regionHist(img,fg,cx-bw*1.48,by+bh*.67,bw*.68,bh*.17,{fgOnly:true,excludeBoxes:others})
    items.push({kind:'电动车',color:winner(Object.keys(fairing.counts).length?fairing.counts:scootBox.counts)})
  }

  // 4d. Umbrella (雨伞): solid foreground canopy dome above head/left shoulder (outside masked head box)
  const umbBox=regionHist(img,fg,cx-bw*1.05,Math.max(0,by-bh*.16),bw*.92,bh*.18,{fgOnly:true,excludeBoxes:others,excludeHead:headMask})
  const umbFill=umbBox.total>0?umbBox.fgCnt/umbBox.total:0
  const umbTopCol=winner(umbBox.counts)
  const umbPurity=umbBox.fgCnt>0?(umbBox.counts[umbTopCol]||0)/umbBox.fgCnt:0
  const umbCore=regionHist(img,fg,cx-bw*.78,Math.max(0,by-bh*.11),bw*.55,bh*.11,{fgOnly:true,excludeBoxes:others,excludeHead:headMask})
  const umbCoreFill=umbCore.total>0?umbCore.fgCnt/umbCore.total:0
  if(umbBox.fgCnt>=Math.round(980*areaScale)&&umbFill>=.40&&umbCoreFill>=.58&&umbPurity>=.48){
    items.push({kind:'雨伞',color:umbTopCol})
  }

  return {upper,lower,garment,bottom,items}
}

// For a plain backdrop, estimate full-body boxes from foreground runs.
// Busy scenes fall back to an explicitly labelled center estimate.
function foreground({rgb,w,h}){
  const border=[]
  for(let x=0;x<w;x++)border.push(x,(h-1)*w+x)
  for(let y=1;y<h-1;y++)border.push(y*w,y*w+w-1)
  const bg=[0,1,2].map(k=>border.map(i=>rgb[i*3+k]).sort((a,b)=>a-b)[border.length>>1])
  const differs=i=>Math.abs(rgb[3*i]-bg[0])+Math.abs(rgb[3*i+1]-bg[1])+Math.abs(rgb[3*i+2]-bg[2])>90
  if(border.filter(differs).length>.16*border.length)return []
  const counts=new Uint32Array(w),top=new Uint32Array(w).fill(h),bottom=new Uint32Array(w)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(differs(y*w+x)){
    counts[x]++;top[x]=Math.min(top[x],y);bottom[x]=y
  }
  const boxes=[]
  for(let x=0;x<w;){
    if(counts[x]<.04*h){x++;continue}
    const left=x
    let y=h,end=0
    while(x<w&&counts[x]>=.04*h){
      y=Math.min(y,top[x]);end=Math.max(end,bottom[x]);x++
    }
    const width=x-left,height=end-y+1
    if(height>=h*.3&&width>=height*.15&&width<=height*.9)boxes.push([left,y,width,height])
  }
  return boxes
}
function appearance(img,region,tags){
  const [x,y,w,h]=region.box
  const area=(a,b,c,d,counts)=>hist(img,x+w*a,y+h*b,w*c,h*d,counts)
  const upper=winner(region.upper||area(.64,.25,.22,.22,area(.14,.25,.22,.22)))
  const lower=winner(region.lower||area(.24,.56,.52,.27))
  const bag=winner(region.bag||area(.36,.30,.28,.21))
  const items=[]
  if(tags.includes('backpack')||tags.includes('bag')||
    (bag!==upper&&bag!=='灰'&&area(.38,.33,.24,.15)[bag]>.024*w*h))
    items.push({kind:'双肩包',color:bag})
  if(tags.some(t=>['luggage','suitcase'].includes(t)))items.push({kind:'拉杆箱',color:winner(area(.88,.65,.38,.24))})
  if(tags.includes('umbrella'))items.push({kind:'雨伞',color:winner(area(-.4,-.2,1.8,.2))})
  if(tags.some(t=>['scooter','motorcycle','bicycle'].includes(t)))items.push({kind:'电动车',color:winner(area(-.3,.68,1.6,.18))})
  const sleeve=winner(area(.09,.41,.1,.08))
  const garment=tags.includes('t-shirt')?'T恤':tags.some(t=>['coat','jacket'].includes(t))||sleeve===upper?'外套':'上衣'
  const bottom=tags.some(t=>['skirt','dress'].includes(t))?'长裙':'裤子'
  return {upper,lower,garment,bottom,items}
}
// Imports are never served verbatim. Strip metadata, reduce the whole scene
// to a color mosaic and blank all estimated head regions again after averaging.
function preview(img,boxes){
  const {w,h,rgb}=img,s=Math.ceil(Math.max(w,h)/52)
  for(let y=0;y<h;y+=s)for(let x=0;x<w;x+=s){
    const sum=[0,0,0],right=Math.min(x+s,w),end=Math.min(y+s,h)
    for(let j=y;j<end;j++)for(let i=x;i<right;i++)
      for(let q=0;q<3;q++)sum[q]+=rgb[(j*w+i)*3+q]
    const avg=Buffer.from(sum.map(a=>Math.round(a/((end-y)*(right-x)))))
    for(let j=y;j<end;j++)rgb.fill(avg,(j*w+x)*3,(j*w+right)*3)
  }
  mask(img,boxes)
  return encode(img)
}
export function analyze(bytes,{sample=false,crop=null,useNative=true}={}){
  const img=decode(bytes)
  if(img.w<32||img.h<32)throw Error('small')
  const roi=crop?.map((a,i)=>Math.floor(a*(i%2?img.h:img.w)))
  const silhouettes=roi?[]:foreground(img)
  const result=!sample&&useNative&&!roi&&!silhouettes.length?native(img):null
  const detected=result?.people||[]
  const tags=result?.tags||[]
  const street=!roi&&!silhouettes.length&&!detected.length?detectStreetPeople(img):{boxes:[],fg:null}
  const center=[Math.floor(img.w/4),0,Math.floor(img.w/2),img.h]
  const regions=roi?[{box:roi}]:silhouettes.length?silhouettes.map(box=>({box})):detected.length?detected:street.boxes.length?street.boxes.map(box=>({box})):[{box:center}]
  const boxes=[...regions,...detected].map(p=>p.box)
  mask(img,boxes)
  const byStreet=!roi&&!silhouettes.length&&!detected.length&&street.boxes.length>0
  const people=regions.map(r=>byStreet?analyzeStreetPerson(img,r.box,street.boxes,street.fg):appearance(img,r,tags))
  const engine=roi?'手动框选':silhouettes.length?'前景估计':detected.length?'Apple Vision':byStreet?'模拟图像素':'中央估计'
  return {people,engine,tags,...(!sample&&{image:preview(img,boxes)})}
}
export {preview}
