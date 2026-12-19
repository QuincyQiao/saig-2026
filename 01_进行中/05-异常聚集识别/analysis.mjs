import {createHash} from 'node:crypto'

export const defaults = {
  enabled:true, zones:[
    {name:'陶仙居午市排队区',start:'11:30',end:'13:30',points:[[.16,.26],[.456,.26],[.456,.60],[.16,.60]]},
    {name:'街头艺人表演区',start:'19:00',end:'20:30',points:[[.57,.51],[.85,.51],[.85,.82],[.57,.82]]}
  ]
}
export function check(ok,message='参数不符合要求') {
  if(!ok) throw Object.assign(new Error(message),{status:400})
}
export function fields(obj,keys) {
  check(obj && typeof obj==='object' && Object.keys(obj).sort().join('|')===keys.split(' ').sort().join('|'))
}
const clock=/^(?:[01]\d|2[0-3]):[0-5]\d$/
const cross=([a,b],[c,d],[e,f])=>(c-a)*(f-b)-(d-b)*(e-a)
export function validateRules(value) {
  fields(value,'enabled zones')
  check(typeof value.enabled==='boolean' && Array.isArray(value.zones) && value.zones.length<=10)
  const names=new Set()
  value.zones.forEach(z=>{
    fields(z,'name start end points')
    check(typeof z.name==='string' && !names.has(z.name))
    check(defaults.zones.some(d=>d.name===z.name) || /^自定义区域 ([1-9]|10)$/.test(z.name))
    names.add(z.name)
    check(typeof z.start==='string' && typeof z.end==='string' && clock.test(z.start)&&clock.test(z.end)&&z.start!==z.end,'请填写不同的起止时刻')
    const p=z.points,n=p?.length
    check(Array.isArray(p)&&n>=3&&n<=24&&p.every(v=>Array.isArray(v)&&v.length===2&&v.every(a=>Number.isFinite(a)&&a>=0&&a<=1)),'请在画面内选择 3 至 24 个顶点')
    let area=0
    for(let i=0;i<n;i++){
      const a=p[i],b=p[(i+1)%n]
      area+=cross([0,0],a,b)
      check(a[0]!==b[0]||a[1]!==b[1],'顶点重复')
      for(let j=i+2;j<n;j++){
        if(!i&&j===n-1)continue
        const c=p[j],d=p[(j+1)%n]
        const separated=[0,1].some(k=>Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.max(c[k],d[k])<Math.min(a[k],b[k]))
        check(separated || cross(a,b,c)*cross(a,b,d)>0 || cross(c,d,a)*cross(c,d,b)>0,'区域边线不能相交')
      }
    }
    check(Math.abs(area)>.0002,'区域太小')
  })
  return value
}
export function inside({cx:x,cy:y},points) {
  let result=false
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j]
    if(Math.abs(cross([a,b],[c,d],[x,y]))<1e-10 && (x-a)*(x-c)<=0 && (y-b)*(y-d)<=0)return true
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a) result=!result
  }
  return result
}
export function active(zone,time) {
  const m=time.slice(0,5),{start,end}=zone
  return start<end ? m>=start&&m<end : m>=start||m<end
}
const distance=(a,b)=>Math.hypot(a.cx-b.cx,a.cy-b.cy)
// Largest connected group, so bystanders do not mask a dense core.
function spatial(points) {
  const remaining=new Set(points)
  let best=[],sum=0
  for(const a of points){
    let near=Infinity
    for(const b of points)if(a!==b)near=Math.min(near,distance(a,b))
    sum+=near
    if(!remaining.delete(a))continue
    const group=[a]
    for(const b of group)for(const c of remaining)if(distance(b,c)<=.105){
      remaining.delete(c);group.push(c)
    }
    if(group.length>best.length)best=group
  }
  const mean=points.length>1?sum/points.length:1
  const center={cx:0,cy:0}
  for(const p of best){center.cx+=p.cx/best.length;center.cy+=p.cy/best.length}
  const radius=Math.sqrt(best.reduce((r,p)=>r+distance(p,center)**2,0)/best.length)
  return {density:Math.max(0,Math.round(100*(1-mean/.20))),center,
    dense:best.length>=8 && radius<=.135,group:best.length}
}
// 触发、复核与试算使用同一统计口径。静默范围改变后重新找基线。
export const windowSeconds=120, dwellSeconds=180, maxGapSeconds=45
export function baseline(frames,target) {
  let base=null
  for(let i=frames.length-1;i>=0;i--){
    const prev=frames[i], next=frames[i+1]??target
    if(target.sec-prev.sec>windowSeconds || next.sec<=prev.sec ||
       JSON.stringify(prev.zones)!==JSON.stringify(target.zones))break
    if(!base||prev.count<base.count)base=prev
  }
  return base
}
export function riseThreshold(previous){
  if(!previous)return null
  const count=previous.count
  const absolute=Math.max(14,count+10)
  const relative=count>=3 ? Math.max(10, Math.ceil(count*22/10)) : Infinity
  return Math.min(absolute,relative)
}
export function analyze(key,source,rules,series='') {
  const frames=[],events=[]
  let anchor, surge=false, dwell=false
  for(const {time,boxes,image,engine} of source){
    const sec=time.split(':').reduce((t,v)=>60*t+Number(v),0)
    const zones=rules.enabled?rules.zones.filter(z=>active(z,time)):[]
    const marked=boxes.map(b=>({...b,muted:zones.some(z=>inside(b,z.points))}))
    const valid=marked.filter(b=>!b.muted),count=valid.length
    const {density,center,dense,group}=spatial(valid)
    const last=frames.at(-1)
    if(!dense||!anchor||sec<=last.sec||sec-last.sec>maxGapSeconds||JSON.stringify(zones.map(z=>z.name))!==JSON.stringify(last.zones)||distance(anchor.center,center)>.075){
      anchor=dense?{center,sec}:null
      dwell=false
    }
    const duration=anchor?sec-anchor.sec:0
    const frame={time,sec,boxes:marked,image,engine,count,density,duration,group,zones:zones.map(z=>z.name)}
    const base=baseline(frames,frame)
    const rise=base&&count>=riseThreshold(base)
    function hint(type,reason){
      const id=createHash('sha256').update(JSON.stringify([series,key,type,frame])).digest('hex').slice(0,24)
      events.push({id,type,reason,index:frames.length,status:'聚集提示 · 待人工复核'})
    }
    if(rise&&!surge)hint('短时突增', (sec-base.sec)+' 秒内从 '+base.count+' 人增至 '+count+' 人')
    if(duration>=dwellSeconds&&!dwell)hint('滞留围聚',group+' 人紧密围聚已持续 '+duration+' 秒')
    surge=!!rise
    dwell=duration>=dwellSeconds
    frames.push(frame)
  }
  return {key,frames,events}
}
