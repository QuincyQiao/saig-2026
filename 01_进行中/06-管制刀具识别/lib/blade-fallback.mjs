// All proposals come from pixels. Coordinates are in the original raster, top-left origin.
import {decodePNG, encodePNG} from './png-codec.mjs'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
export const NOTICE='疑似持械提示 · 待人工复核'
export const DEFAULT=75
const binary=fileURLToPath(new URL('../vision/blade',import.meta.url))
const clip=x=>Math.min(1,Math.max(0,x))
const pct=x=>Math.round(100*clip(x))
const bound=(n,max)=>Math.max(0,Math.min(max,n))

function vision(bytes,deadline) {
  const r=spawnSync(binary,[],{input:bytes,timeout:Math.max(1,deadline),killSignal:'SIGKILL',maxBuffer:65536})
  if(r.status===0) try {return JSON.parse(r.stdout)} catch {}
  return {}
}

// Connected regions in three silver luminance ranges and a colour-coherent pass.
// A separate colour pass keeps matte objects available for side-by-side review.
function proposals({width:w,height:h,rgba},context) {
  const n=w*h,Y=new Uint8Array(n),metal=new Uint8Array(n),mask=new Uint8Array(n)
  const queue=new Int32Array(n), candidates=[]
  for(let i=0,p=0;i<n;i++,p+=4){
    const r=rgba[p],g=rgba[p+1],b=rgba[p+2]
    const chroma=Math.max(r,g,b)-Math.min(r,g,b)
    Y[i]=(77*r+150*g+29*b)>>8
    metal[i]=pct(clip((48-chroma)/26)*clip((b-r+24)/22)*clip((Y[i]-60)/66))
  }
  const minL=Math.max(21,Math.min(w,h)*.044), maxL=Math.max(w,h)*.87
  for(let pass=0;pass<5;pass++){
    for(let i=0;i<n;i++){
      mask[i]=+(rgba[i*4+3]>180 && (pass===3 ? Math.max(rgba[4*i],rgba[4*i+1],rgba[4*i+2])-Math.min(rgba[4*i],rgba[4*i+1],rgba[4*i+2])>51 :
        pass===2 ? Y[i]>47 :
        pass===4 ? metal[i]>32 && Y[i]>=146 :
        metal[i]>37 && Y[i]> (pass===0 ? 100 : 164) && Y[i]< (pass===0 ? 253 : 239)))
    }
    for(let start=0;start<n;start++){
      if(!mask[start])continue
      let count=1,x1=w,y1=h,x2=0,y2=0,sx=0,sy=0,xx=0,yy=0,xy=0
      queue[0]=start;mask[start]=0
      for(let j=0;j<count;j++){
        const i=queue[j],x=i%w,y=(i/w)|0
        x1=Math.min(x1,x);y1=Math.min(y1,y);x2=Math.max(x2,x);y2=Math.max(y2,y)
        sx+=x;sy+=y;xx+=x*x;yy+=y*y;xy+=x*y
        for(let a=0;a<4;a++){
          if((a===0&&!x)||(a===1&&x===w-1))continue
          const k=i+(a===0?-1:a===1?1:a===2?-w:w)
          if(!mask[k])continue
          if(pass===2){
            const p=i*4,q=k*4
            if(Math.abs(rgba[p]-rgba[q])+Math.abs(rgba[p+1]-rgba[q+1])+Math.abs(rgba[p+2]-rgba[q+2])>41)continue
          }
          queue[count++]=k;mask[k]=0
        }
      }
      if(count<55 || count>n*.24 || Math.hypot(x2-x1,y2-y1)<minL)continue
      const mx=sx/count,my=sy/count
      const theta=.5*Math.atan2(2*(xy-sx*my),xx-sx*mx-yy+sy*my)
      const dx=Math.cos(theta),dy=Math.sin(theta)
      let lo=Infinity,hi=-Infinity,silver=0,peak=0,low=255
      for(let j=0;j<count;j++){
        const i=queue[j],u=(i%w-mx)*dx+(((i/w)|0)-my)*dy
        lo=Math.min(lo,u);hi=Math.max(hi,u)
        silver+=metal[i];peak=Math.max(peak,Y[i]);low=Math.min(low,Y[i])
      }
      const len=hi-lo+1, thick=count/len, ratio=len/thick
      if(len<minL||len>maxL||thick<2.4||ratio<1.45||ratio>55) continue
      // Cross sections along the principal axis. Separate straight back from taper.
      const N=12,top=new Float64Array(N).fill(Infinity),bottom=new Float64Array(N).fill(-Infinity)
      for(let j=0;j<count;j++){
        const i=queue[j],x=i%w-mx,y=((i/w)|0)-my
        const b=((x*dx+y*dy-lo)*N/len)|0,t=y*dx-x*dy
        top[b]=Math.min(top[b],t);bottom[b]=Math.max(bottom[b],t)
      }
      const widths=top.map((v,i)=>bottom[i]-v+1)
      const density=clip(thick*N/widths.reduce((a,b)=>a+b,0))
      if(!Number.isFinite(density)||density<.4)continue
      function pixel(u,t){
        const x=Math.round(mx+u*dx-t*dy),y=Math.round(my+u*dy+t*dx)
        return x>=0&&y>=0&&x<w&&y<h ? y*w+x : -1
      }
      function side(row,sign){
        let err=0,contrast=0
        for(let i=1;i<N-1;i++){
          const u=lo+(i+.5)*len/N
          const inner=Y[pixel(u,row[i]-sign*Math.min(2,widths[i]*.35))]
          const outer=Y[pixel(u,row[i]+sign*3)]
          contrast+=clip((Math.abs(inner-outer)||0)/65)
          err+=Math.abs(row[i]-row[1]-(row[N-2]-row[1])*(i-1)/(N-3))
        }
        return {straight:clip(1-err/((N-2)*(.13*thick+1))),edge:contrast/(N-2)}
      }
      const a=side(top,-1),b=side(bottom,1)
      const straight=Math.max(a.straight,b.straight),edge=(a.edge+b.edge)/2
      const metalScore=silver/(count*100)
      // Contrast inside the object avoids measuring only anti-aliased background pixels.
      let sum=0,sum2=0,total=0
      for(let j=1;j<24;j++){
        const slot=Math.floor(j*N/24)
        for(let k=1;k<=5;k++){
          const i=pixel(lo+len*j/24,top[slot]+widths[slot]*k/6)
          if(i>=0){sum+=Y[i];sum2+=Y[i]*Y[i];total++}
        }
      }
      const variation=total?Math.sqrt(Math.max(0,sum2/total-(sum/total)**2)):0
      const shine=clip((peak-low-12)/80)*clip((peak-140)/80)*(.4+.6*clip(variation/12))
      const aspect=clip((ratio-1.45)/1.7)*clip((23-ratio)/10)
      const body=(widths[4]+widths[5]+widths[6]+widths[7])/4
      const rectangle=clip(1-Math.max(0,Math.abs(ratio-2.5)-.45)/1.1)*straight*clip((density-.75)*5)
      for(const sign of [1,-1]){
        const base=sign===1?lo:hi
        const tipWidth=sign===1?widths[11]:widths[0]
        const heel=sign===1?widths[1]:widths[10]
        const shoulder=sign===1?widths[8]:widths[3]
        const taper=clip((1-tipWidth/body)*1.8)*clip((heel/body-.64)*3)*clip((shoulder/body-.31)*2)
        // Probe the extension past the heel for a narrower, darker, aligned grip.
        const gripWidth=Math.max(3,Math.min(body*.78,len*.14))
        let dark=0,flanks=0
        const measurements=[]
        for(let j=0;j<6;j++){
          const u=base-sign*(3+j*len*.045)
          const center=pixel(u,0)
          if(center>=0 && Y[center]<148 && metal[center]<46){
            let span=1
            for(const direction of [-1,1]){
              for(let step=1;step<=Math.min(64,body*1.35);step++){
                const k=pixel(u,direction*step)
                if(k<0 || Math.abs(Y[k]-Y[center])>44 || metal[k]>46) break
                span++
              }
            }
            if(span>2) measurements.push(span/body)
          }
          for(const v of [-.25,0,.25]){
            const i=pixel(u,v*gripWidth)
            if(i>=0)dark+=clip((148-Y[i])/68)*(1-metal[i]/125)
          }
          for(const v of [-1,1]){
            const i=pixel(u,v*Math.max(body*.65,gripWidth))
            if(i>=0)flanks+=clip(Math.abs(Y[i]-Y[pixel(u,0)])/52)||0
          }
        }
        measurements.sort((a,b)=>a-b)
        const widthRatio=measurements[measurements.length>>1]||0
        const neck=clip((widthRatio-.08)*5)*clip((1.35-widthRatio)*2)
        const grip=dark/18*(.55+.45*flanks/12)*.75+.25*neck
        const gx=mx+base*dx,gy=my+base*dy
        const wrist=(context.grips||[]).some(([x,y])=>Math.hypot(x*w-gx,y*h-gy)<len*.45+14)
        const salient=(context.regions||[]).some(([x,y,a,b])=>mx/w>=x&&mx/w<=x+a&&my/h>=y&&my/h<=y+b)
        // A bright, equal-width continuation beyond the tip suggests a banded tube.
        let continuation=0
        for(let j=0;j<4;j++){
          for(const k of [-.3,0,.3]){
            const i=pixel((sign===1?hi:lo)+sign*(7+len*.05*j),k*body)
            if(i>=0 && Y[i]>160 && Math.abs(Y[i]-sum/total)<45)continuation++
          }
        }
        const blade=Math.max(taper,rectangle*.96)
        let score=(.30*metalScore+.09*shine+.15*edge+.09*straight+.18*blade+.13*grip+.06*Math.max(aspect,rectangle))
        score*= (.66+.34*metalScore)*(.76+.24*blade)*(.72+.28*Math.max(aspect,rectangle))*(.67+.33*density)
        // Ignore isolated glints, give broad blades credit for a continuous long edge.
        score+=.055*rectangle*edge*shine*metalScore
        score*=1-.12*rectangle*(1-shine)-.29*continuation/12
        const relativeLength=len*600/Math.max(380,Math.min(w,h))
        score*=.55+.45*clip((relativeLength-30)/65)
        score+= (wrist ? .035 : 0)+(salient ? .012 : 0)
        const features={metal:pct(metalScore),shine:pct(shine),edge:pct(edge),straight:pct(straight),tip:pct(taper),wide:pct(rectangle),grip:pct(grip),widthRatio:+widthRatio.toFixed(2),ratio:+ratio.toFixed(1)}
        const confidence=Math.min(99,pct(score))
        candidates.push({confidence,features,wrist,salient,box:{x:x1,y:y1,w:x2-x1+1,h:y2-y1+1},
          focus:confidence+clip(len/160)*.5+edge*.25})
      }
    }
  }
  return candidates.sort((a,b)=>b.focus-a.focus)
}

function crop(img,box,zoom) {
  const {width:w,height:h,rgba}=img
  // For a detail panel half as wide as the original, 1/6 of the raster is 3x.
  const cw=Math.min(w,Math.max(16,Math.round(w/(2*zoom)))),ch=Math.min(h,Math.max(16,Math.round(h/zoom)))
  const x=bound(Math.round(box.x+(box.w-cw)/2),w-cw),y=bound(Math.round(box.y+(box.h-ch)/2),h-ch)
  const out=new Uint8Array(cw*ch*4)
  for(let j=0;j<ch;j++){
    const k=((j+y)*w+x)*4
    out.set(rgba.subarray(k,k+cw*4),j*cw*4)
  }
  return {x,y,w:cw,h:ch,zoom,png:'data:image/png;base64,'+encodePNG(cw,ch,out).toString('base64')}
}

export function analyze(bytes,{native=true}={}) {
  const start=performance.now(),img=decodePNG(bytes),{width,height}=img
  const context=native ? vision(bytes,Math.floor(480-(performance.now()-start))) : {}
  const engine=context.pose||context.saliency ? 'Vision + Node' : 'Node'
  const best=proposals(img,context)[0]
  const box=best?.box??{x:Math.floor(width*.4),y:Math.floor(height*.4),w:Math.ceil(width*.2),h:Math.ceil(height*.2)}
  const detail=crop(img,box,box.w<=width/6 && box.h<=height/3?3:2.5)
  return {notice:NOTICE,width,height,engine,box,detail,confidence:best?.confidence??0,features:best?.features??null,
    wrist:!!best?.wrist,salient:!!best?.salient,ms:Math.ceil(performance.now()-start)}
}

export {proposals,crop}
