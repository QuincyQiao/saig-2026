// Both inputs have already been resampled to the same camera frame. Results
// describe pixels only. Never mark a particular object missing from colour alone.
import {W,H} from './raster.mjs'

const step=10, cols=W/step, rows=H/step
const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
function location(x,y){
  const horizontal=x<W/3?'左':x>W*2/3?'右':''
  const vertical=y<H/3?'上':y>H*2/3?'下':''
  return (horizontal+vertical||'中央')+(horizontal&&vertical?'角':horizontal||vertical?'侧':'')
}

export function compareAreas(current,ref){
  const cells=[]
  for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step){
    const sum=[0,0,0]
    for(let v=y;v<y+step;v++)for(let u=x;u<x+step;u++){
      const i=3*(v*W+u)
      for(let c=0;c<3;c++)sum[c]+=current[i+c]-ref[i+c]
    }
    cells.push({x,y,mean:sum.map(n=>n/(step*step))})
  }
  // Reduce small changes in white balance without hiding a new background.
  const shift=[0,1,2].map(c=>clamp(median(cells.map(t=>t.mean[c])),-32,32))
  for(const tile of cells){
    const {x,y,mean}=tile
    let changed=0
    for(let v=y;v<y+step;v++)for(let u=x;u<x+step;u++){
      const i=3*(v*W+u)
      let error=0
      for(let c=0;c<3;c++)error+=Math.abs(current[i+c]-ref[i+c]-shift[c])
      if(error>155)changed++
    }
    tile.score=mean.reduce((s,v,c)=>s+Math.abs(v-shift[c]),0)/3
    tile.ratio=changed/(step*step)
  }
  const base=median(cells.map(c=>c.score))
  const spread=median(cells.map(c=>Math.abs(c.score-base)))
  const threshold=Math.max(36,base+3*spread)
  const mask=cells.map(c=>c.score>=threshold&&c.ratio>=.42 || c.ratio>=.85&&base<18)
  const groups=[]
  for(let i=0;i<cells.length;i++){
    if(!mask[i])continue
    const queue=[i],members=[]
    mask[i]=false
    while(queue.length){
      const pos=queue.pop(),col=pos%cols,row=Math.floor(pos/cols)
      members.push(cells[pos])
      for(const j of [col?pos-1:-1,col+1<cols?pos+1:-1,row?pos-cols:-1,row+1<rows?pos+cols:-1]){
        if(mask[j]){mask[j]=false;queue.push(j)}
      }
    }
    const size=members.reduce((n,c)=>n+c.ratio,0)
    // Drop isolated compression noise, thin borders and camera parallax.
    if(size<5)continue
    const xs=members.map(c=>c.x),ys=members.map(c=>c.y)
    const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)+step-x,h=Math.max(...ys)+step-y
    if(Math.min(w,h)<2*step||size*step*step/(w*h)<.19)continue
    const percent=Number((100*size/cells.length).toFixed(1))
    const label=location(x+w/2,y+h/2)
    groups.push({type:'region',label,bbox:[x,y,w,h],percent,
      detail:`${label}有集中变化，约占画面 ${percent}%。请对照框内物料、颜色与位置，排除遮挡或取景变化后复拍。`})
  }
  return groups.sort((a,b)=>b.percent-a.percent).slice(0,3)
}
