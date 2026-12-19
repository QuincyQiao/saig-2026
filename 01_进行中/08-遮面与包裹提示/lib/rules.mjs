import {randomUUID} from 'node:crypto'
export const limits=Object.freeze({frames:4,seconds:30,gap:12})
export const defaults={enabled:false,windows:[{start:'20:00',end:'06:00'}]}
const hm=/^(?:[01]\d|2[0-3]):[0-5]\d$/
const minute=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5))
export const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k))
export function validWindows(windows){
  if(!Array.isArray(windows)||!windows.length||windows.length>4)return false
  if(!windows.every(w=>exact(w,['start','end'])&&[w.start,w.end].every(t=>typeof t==='string'&&hm.test(t))&&w.start!==w.end))return false
  const occupied=new Set()
  for(const {start,end} of windows){
    for(let m=minute(start);m!==minute(end);m=(m+1)%1440){
      if(occupied.has(m))return false
      occupied.add(m)
    }
  }
  return occupied.size<1440
}
export function windowAt({enabled,windows},time){
  if(enabled!==true||!/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time))return -1
  const t=time.slice(0,5)
  return windows.findIndex(({start,end})=>start<end?t>=start&&t<end:t>=start||t<end)
}
const seconds=t=>minute(t)*60+Number(t.slice(-2))
function nearby(a,b){
  const [x,y,w,h]=a,[u,v,s,t]=b
  return Math.abs(x+w/2-u-s/2)<w*.39&&Math.abs(y+h-v-t)<h*.13&&Math.abs(h-t)<h*.21
}

// Continuity is spatial and local to one short sequence. Never join two runs.
export function measure(bodies,time,slot,digest,previous){
  const gap=previous?(seconds(time)-seconds(previous.time)+86400)%86400:0
  const reset=!previous?'':slot!==previous.slot?'生效时段切换':
    previous.seen.includes(digest)?'重复画面':gap===0?'抓拍时间相同':gap>limits.gap?'采样间隔过长':''
  const continuous=!!previous && !reset
  const seen=[...(continuous?previous.seen:[]),digest].slice(-32)
  // 同一前帧的观测只能延续一次。两个相邻轮廓不能共用一段停留时间。
  const remaining=continuous?[...previous.tracks]:[]
  const tracks=bodies.filter(b=>b.covered).map(b=>{
    const i=remaining.findIndex(p=>nearby(p.anchor,b.box)&&nearby(p.box,b.box))
    const prior=i<0?null:remaining.splice(i,1)[0]
    return {box:b.box,anchor:prior?prior.anchor:b.box,started:prior?.started||time,duration:prior?prior.duration+gap:0,count:prior?prior.count+1:1,coverage:b.coverage}
  }).sort((a,b)=>b.duration-a.duration)
  const load=bodies.find(b=>b.parcel)?.parcel,stay=tracks[0]
  const findings=[]
  if(slot>=0&&stay?.duration>=limits.seconds&&stay.count>=limits.frames)findings.push('stay')
  if(slot>=0&&load)findings.push('load')
  const marks=[...(findings.includes('stay')?[stay.box]:[]),...(findings.includes('load')?[load.box]:[])]
  const continuing=continuous&&previous.findings.join()===findings.join()&&marks.every((box,i)=>nearby(previous.marks[i],box))
  return {memory:{time,slot,tracks,seen,findings,marks,event:continuing?previous.event:null},report:{findings,started:stay?.started||null,
    restart:reset||(continuous&&previous.tracks.length&&stay?.count===1?'位置改变，需重新计时':''),
    duration:stay?.duration||0,count:stay?.count||0,
    coverage:stay?.coverage||0,area:load?.area||0,volume:load?.volume||0,
    marks}}
}
export function canReview(status,action){
  return (status==='pending'&&['confirm','exclude','release'].includes(action))||
    (status==='confirm'&&['exclude','release'].includes(action))||(status==='exclude'&&action==='release')
}
export function newEvent(time,findings){
  return {event:randomUUID(),time,findings,status:'pending',created:Date.now(),actions:[]}
}
