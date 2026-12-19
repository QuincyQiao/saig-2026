import {createHash} from "node:crypto"
import {decode} from './codec.mjs'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
const run=promisify(execFile)
const binary=fileURLToPath(new URL('../vision/maskpack',import.meta.url))
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const round=n=>Math.round(n*1000)/1000
function pixels({rgb,w,h}){
  const at=(x,y)=>3*(clamp(y|0,0,h-1)*w+clamp(x|0,0,w-1))
  const diff=(i,j)=>Math.abs(rgb[i]-rgb[j])+Math.abs(rgb[i+1]-rgb[j+1])+Math.abs(rgb[i+2]-rgb[j+2])
  return {rgb,w,h,at,diff}
}

// Bilateral contrast at shoulders, head and separated lower legs. No fixed
// foreground colour or dependence on filenames, captions or frame numbers.
function locate({w,h,at,diff},hint){
  let best=null,peak=0
  const step=Math.max(2,Math.round(h/160))
  const low=hint?hint.size*.88:h*.34, high=hint?hint.size*1.12:h*.97
  for(let size=low;size<=high;size+=step*3){
    const stride=Math.max(2,Math.round(size/78))
    const off=f=>Math.round(f*size)*3
    const leg=off(.082),outside=off(.15),shoulder=off(.125),side=off(.225),cheek=off(.038),rim=off(.091)
    const x0=hint?hint.x-.055*size:.23*size, x1=hint?hint.x+.055*size:w-x0
    const y0=hint?hint.top-.06*size:0, y1=hint?hint.top+.06*size:h-size
    for(let top=Math.max(0,y0);top<=Math.min(y1,h-size);top+=stride){
      for(let x=Math.max(.23*size,x0);x<=Math.min(x1,w-.23*size);x+=stride){
        const a=at(x,top+size*.81),b=at(x,top+size*.916)
        const legs=i=>Math.min(176,diff(i-leg,i),diff(i+leg,i))+
          Math.min(176,diff(i-leg,i-outside),diff(i+leg,i+outside))-Math.min(125,diff(i-leg,i+leg))
        const span=i=>Math.min(215,diff(i-leg,i-side),diff(i+leg,i+side))-Math.min(90,diff(i-leg,i+leg))*.35
        const feet=Math.max(legs(a),span(a))+Math.max(legs(b),span(b))
        if(feet<128&&!hint)continue
        const torso=i=>Math.min(175,diff(i-shoulder,i-side),diff(i+shoulder,i+side))
        const head=i=>Math.min(185,diff(i-cheek,i-rim),diff(i+cheek,i+rim))
        const crown=diff(at(x,top+size*.027),at(x,top-size*.014))
        const edge=head(at(x,top+size*.073))+head(at(x,top+size*.11))
        const chest=torso(at(x,top+size*.24))+torso(at(x,top+size*.38))
        const shin=legs(at(x,top+size*.711)),ankle=legs(at(x,top+size*.958))
        const sole=at(x,top+size*.98),floor=at(x,top+size*1.01)
        const base=Math.min(190,diff(sole-leg,floor-leg),diff(sole+leg,floor+leg))
        const waist=at(x,top+size*.47),knee=at(x,top+size*.58)
        const divide=Math.min(175,diff(waist-leg,knee-leg),diff(waist+leg,knee+leg))
        const neck=at(x,top+size*.193)
        const taper=Math.min(170,diff(neck-leg,neck+leg)+diff(neck-leg,neck-side),diff(neck+leg,neck+side))
        if(!hint&&(chest<90||edge<76))continue
        const score=feet*.49+chest*.64+edge*.68+Math.min(crown,140)*.8+base*1.1+size/h*115+shin*.63+ankle*.6+divide+taper*.65
        if(score<510)continue
        let alignment=0
        for(let j=0;j<9;j++){
          const k=at(x,top+size*(.63+j*.041))
          alignment+=clamp(Math.max(legs(k),span(k)),0,240)
          alignment+=Math.min(132,head(at(x,top+size*(.04+j*.012))))
          alignment+=Math.min(140,torso(at(x,top+size*(.215+j*.029))))
        }
        const merit=score+alignment*.53-(hint?0:Math.abs(x/w-.5)*1480+(1-(top+size)/h)*1280)
        if(merit>peak){best={x,top,size,score:Math.round(merit)};peak=merit}
      }
    }
  }
  return peak>1580?best:null
}

function proposals(img,native){
  const {w,h}=img, result=[]
  for(const p of native?.poses||[]){
    const [neck,,l,r,,,wl,wr,,,,,al,ar]=p
    if(!(neck||l&&r)||!(al||ar))continue
    const [nx,ny]=neck||[(l[0]+r[0])/2,(l[1]+r[1])/2]
    const size=(Math.max(al?.[1]||0,ar?.[1]||0)-ny)*h/.79
    if(size<h*.16||size>h*1.12)continue
    result.push({x:nx*w,top:ny*h-size*.165,size,hands:[wl,wr].filter(Boolean).map(([x,y])=>[x*w,y*h])})
  }
  for(const [x,y,b,d] of native?.bodies||[]){
    if(d<.16||b*w>d*h*.95||result.some(a=>Math.abs(a.x-(x+b/2)*w)<a.size*.22))continue
    result.push({x:(x+b/2)*w,top:y*h,size:d*h})
  }
  return result
}

// Check both bands. Even a narrow open band vetoes the full-cover condition.
// A positive also needs a closed silhouette and consistent opaque material.
function coverage({rgb,at,diff},{x,top,size}){
  let exposed=0,opaque=0,total=0,upper=0,lower=0,strong=0
  const rows=[]
  for(let row=0;row<16;row++){
    let open=0,edge=0
    const y=top+(.041+row*.0068)*size
    const mid=at(x,y)
    for(let col=-7;col<=7;col++){
      const i=at(x+col*size*.0058,y),r=rgb[i],g=rgb[i+1],b=rgb[i+2]
      const warm=r>48&&r>g*1.065&&r>b*1.09&&r-g>7&&g>=b*.87&&r-b>13&&g>r*.36
      if(warm){open++;exposed++}
      const light=.3*r+.59*g+.11*b
      if(!warm&&(light<87||light>153||Math.max(r,g,b)-Math.min(r,g,b)>48))opaque++
      total++
    }
    for(const s of [-1,1])if(diff(mid,at(x+s*.092*size,y))>61)edge++
    if(edge===2)strong++
    if(row<9)upper+=open
    else lower+=open
    rows.push(open)
  }
  const ratio=opaque/total
  const partial=upper>=12||lower>=12||rows.some((n,i)=>n>=5&&rows[i+1]>=5)
  return {coverage:round(ratio),covered:!partial&&exposed/total<.065&&ratio>=.83&&strong>=7}
}

// Connected colour regions in either flank, with short gaps bridged for
// seams and straps. Reject weak contrast, other bodies and detached objects.
function parcel(img,body,others,objects){
  const {at,diff,w,h}=img,{x,top,size,hands}=body
  let best=null
  for(const sign of [-1,1]){
    const X=i=>x+sign*(i+10)*size/100,Y=j=>top+(j+20)*size/100
    const n=60,m=91
    const grid=Array.from({length:n*m},(_,i)=>at(X(i%n),Y(i/n|0)))
    for(const a of [10,19,28,37])for(const b of [27,39,49,58]){
      const seed=grid[b*n+a], mask=new Uint8Array(n*m)
      for(let i=0;i<grid.length;i++)if(diff(seed,grid[i])<34)mask[i]=1
      let first=n,last=0,lo=m,hi=0,count=0
      const todo=[b*n+a]
      mask[b*n+a]=0
      while(todo.length){
        const i=todo.pop(),u=i%n,v=i/n|0
        count++;first=Math.min(first,u);last=Math.max(last,u);lo=Math.min(lo,v);hi=Math.max(hi,v)
        for(const d of [1,-1,2,-2,3,-3,4,-4,5,-5]){
          if(u+d>=0&&u+d<n&&mask[i+d]){mask[i+d]=0;todo.push(i+d)}
          if(mask[i+d*n]){mask[i+d*n]=0;todo.push(i+d*n)}
        }
      }
      const bw=last-first+1,bh=hi-lo+1
      if(count<360||bw<21||bh<24||bw>54||bh>54||first>17||last>=n-1||hi>=m-1||lo<6||lo>47||hi<42||count<bw*bh*.43)continue
      const left=Math.min(X(first),X(last)),right=Math.max(X(first),X(last)),y=Y(lo),bottom=Y(hi)
      if(left<0||right>w||others.some(o=>o!==body&&o.x>left&&o.x<right&&o.top<bottom&&o.top+o.size>y))continue
      const cx=(left+right)/2,cy=(y+bottom)/2
      const salient=objects.some(([u,v,s,t])=>cx>=u*w&&cx<=(u+s)*w&&cy>=v*h&&cy<=(v+t)*h)
      const gap=(u,v)=>Math.hypot(u-clamp(u,left,right),v-clamp(v,y,bottom))/size
      const near=hands?.length?Math.min(...hands.map(pt=>gap(...pt))):gap(x+sign*.19*size,top+.49*size)
      if(near>.145)continue
      const contrast=[at(cx,y-size*.043),at(cx,bottom+size*.043),at(X(last+5),cy),at(X(first-5),cy)].filter(i=>diff(seed,i)>45).length
      const area=bw*bh/3400,volume=area*Math.min(bw,bh)/34
      if(contrast<(salient?2:3)||area<.255||volume<.20)continue
      if(!best||area>best.area)best={area:round(area),volume:round(volume),salient,box:[left/w,y/h,(right-left)/w,(bottom-y)/h].map(round)}
    }
  }
  return best
}

export function analyze(image,native=null){
  const img=pixels(image),{w,h}=img
  if(w<60||h<96||w>4*h||h>4*w)return []
  const hints=proposals(img,native)
  const main=locate(img)
  const candidates=hints.map(b=>{
    // Preserve the better-aligned full image silhouette within an agreeing
    // native human proposal. Use wrist points for contact in both cases.
    if(main&&Math.abs(main.x-b.x)<b.size*.18&&Math.abs(main.top-b.top)<b.size*.12&&Math.abs(main.size-b.size)<b.size*.28)
      return {...main,hands:b.hands}
    const fine=locate(img,b)
    return fine?{...fine,hands:b.hands}:b
  })
  if(main&&!candidates.length)candidates.push(main)
  return candidates.slice(0,8).map(b=>{
    const {x,top,size}=b
    const box=[(x-size*.17)/w,top/h,.34*size/w,size/h].map(round)
    return {box,...coverage(img,b),parcel:parcel(img,b,candidates,native?.objects||[])}
  })
}
let available=true
async function apple(bytes){
  if(process.platform!=='darwin'||!available||process.env.FORCE_NODE_FALLBACK==='1')return null
  try{
    const child=run(binary,[],{timeout:620,killSignal:'SIGKILL',maxBuffer:100000})
    child.child.stdin.on('error',()=>{})
    child.child.stdin.end(bytes)
    return JSON.parse((await child).stdout)
  }catch{available=false;return null}
}
export async function infer(bytes){
  const start=performance.now()
  const image=decode(bytes)
  const native=await apple(bytes)
  const bodies=analyze(image,native)
  return {bodies,digest:createHash('sha256').update(image.rgb).digest('hex'),engine:native?'Vision + Node':'Node',ms:Math.ceil(performance.now()-start)}
}
