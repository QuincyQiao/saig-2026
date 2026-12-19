// 同一虚拟校园的在线互助单。演示房间、扫码凭据和各人的收件箱互相隔离。
import {notifier,subscription} from './notify.mjs'
import {authorize,preferences,startTalk,desk,protect,visibleMessages} from './negotiation.mjs'
import {createHash,randomUUID} from 'node:crypto'
import {SqlState} from './sqlite-store.mjs'
import {check,fields,students,comments,parseTask} from './campus.mjs'
import {fresh,transition,record,stats,terminal} from './order.mjs'
import {emit,report,validate} from './protocol.mjs'

export function createDispatch(file,write,{suggest,eligible},now=Date.now,transport,store=new SqlState(file)){
 const db=store.read({devices:[],jobs:[]})
 const {devices,jobs}=db, listeners=new Set()
 const notifications=notifier(file+'.vapid',transport)
 const armed=d=>!!d?.subscription
 const device=key=>devices.find(d=>d.key===key)
 const jobOf=d=>d.trace&&jobs.find(j=>j.order.trace===d.trace)
 const online=d=>d?.role==='helper'&&((d.visible!==false&&now()-d.seen<32000)||(armed(d)&&!(d.retryAfter>now())))
 const active=d=>online(d)&&(!d.trace||terminal.includes(jobOf(d)?.order.stage))
 const revision=d=>jobOf(d)?.order.revision||d.revision
 const seatOrder=[...students].sort((a,b)=>b.credit-a.credit)
 // 隔离访问凭据。浏览器只拿自己的角色、当前邀请和该角色可见的字段。
 function view(d){
  const j=jobOf(d), own=d.role==='requester'
  const {ranking,...s}=j?.order||fresh()
  Object.assign(s,{live:true,role:d.role,profile:d.profile,revision:revision(d),epoch:0})
  if(j&&s.stage==='matching'){
   if(j.target)s.suggestion=j.plan
   else if(own)s.preview=suggest(j.order)
  }
  if(j?.practice)s.simulation=true
  if(!own){
   s.notifications=armed(d)
   s.pushStatus=d.alert?.status
   s.testStatus=d.test?.status
   delete s.rules
   s.matches=s.matches.filter(m=>m.id===d.profile)
   s.messages=[]
   if(s.task&&!s.route){
    const {meal,remarks,deadline,budget}=s.task
    s.task={meal,remarks,deadline,budget}
   }
   s.wallet={received:s.wallet.received}
  }
  if(!own)s.conditions=d.conditions
  return protect(s,d.role)
 }
 const coordinator=desk(()=>jobs.map(j=>j.order),(prev,next)=>{
   const j=jobs.find(j=>j.order===prev)
   if(j){j.order=next;save()}
 },now)
 function save(){
  try{write(file,db)}catch(e){
   const current=store.read({devices:[],jobs:[]})
   devices.splice(0,devices.length,...current.devices)
   jobs.splice(0,jobs.length,...current.jobs)
   throw e
  }
  schedule();coordinator.wake()
  for(const wake of [...listeners])wake()
 }
 function idle(d){
  d.trace=null;d.revision=randomUUID()
 }
 function reserveProfile(d){
  const taken=new Set(devices.filter(x=>x!==d&&x.role==='helper'&&(armed(x)||online(x)||(x.trace&&!terminal.includes(jobOf(x)?.order.stage)))).map(x=>x.profile))
  if(!d.profile||taken.has(d.profile)){
   // 新设备没有既定身份时，优先分配等待中订单匹配的虚拟路线，不更改老用户的档案。
   const waiting=jobs.find(j=>j.order.stage==='matching'&&!j.target&&!j.skipped.includes(d.key))
   const route=waiting&&suggest(waiting.order,id=>!taken.has(id))
   const seat=route?students.find(p=>p.id===route.id):seatOrder.find(p=>!taken.has(p.id))
   check(seat,'目前 72 位虚拟同学都在接单，请稍后再试。')
   d.profile=seat.id
   d.revision=randomUUID()
  }
 }
 function release(j){
  if(j.target){
   const prev=device(j.target)
   if(prev?.trace===j.order.trace)idle(prev)
   j.target=null;j.plan=null
  }
 }
 function bump(d){
  if(!d.trace)d.revision=randomUUID()
 }
 function unsubscribe(d){
  delete d.subscription;delete d.retryAfter;delete d.test;delete d.alert
  bump(d)
 }
 function notify(d,kind){
  const slot=kind==='test'?'test':'alert'
  const record=d[slot]={receipt:randomUUID(),status:'sending',at:now(),queuedAt:d[slot]?.due?d[slot].at:now()}
  notifications.push(d.subscription,{kind,receipt:record.receipt}).catch(()=>'failed').then(status=>{
   if(d[slot]!==record||record.status!=='sending')return
   record.status=status
   if(status==='expired')delete d.subscription
   if(status==='failed')d.retryAfter=now()+60000
   if(status==='accepted')delete d.retryAfter
   bump(d);distribute();save()
  })
 }
 // 由服务器计时，在所有页面休眠时也能触发测试、超时改派和模拟进度。
 let timer
 function schedule(){
  if(timer)return
  const waiting=jobs.some(j=>j.order.stage==='matching'||(j.practice&&['pickup','delivery'].includes(j.order.stage)))
  if(waiting||devices.some(d=>d.test?.status==='scheduled')){
   timer=setTimeout(()=>{timer=null;if(distribute())save();else schedule()},1000)
   timer.unref()
  }
 }
 function distribute(){
  for(const d of devices)if(armed(d)&&d.test?.status==='scheduled'&&now()>=d.test.due)notify(d,'test')
  let changed=false
  for(const j of jobs){
   if(j.practice){
    for(const [stage,action,delay] of [['pickup','picked',4000],['delivery','delivered',9000]]){
     if(j.order.stage===stage&&now()-j.practice>=delay){
      j.order=transition(j.order,'/api/action',{revision:j.order.revision,role:'helper',action});changed=true
     }
    }
    continue
   }
   const s=j.order
   if(s.stage!=='matching')continue
   if(now()-j.created>15*60*1000){
    j.order=transition(s,'/api/action',{revision:s.revision,action:'cancel',role:'requester'})
    j.archive=record(j.order,'等待接单超时')
    release(j);changed=true;continue
   }
   if(j.target){
    if(online(device(j.target))&&now()-j.sent<60000)continue
    // 离线或超时只撤回本次邀请，绝不代替本人接单。
    const id=j.plan.id
    emit(s,'OwnerConsentRequest','home',id,{decision:'closed'})
    j.skipped.push(j.target)
    release(j)
    s.revision=randomUUID();changed=true
   }
   const pool=devices.filter(d=>active(d)&&!j.skipped.includes(d.key))
   const plan=suggest(s,id=>pool.some(d=>d.profile===id))
   if(!plan)continue
   const recipient=pool.find(d=>d.profile===plan.id)
   j.plan=plan;j.target=recipient.key;j.sent=now()
   recipient.trace=s.trace
   s.revision=randomUUID()
   emit(s,'OwnerConsentRequest','home',plan.id,{decision:'ask'})
   startTalk(s,plan,recipient.conditions)
   if(armed(recipient))notify(recipient,'invitation')
   changed=true
  }
  return changed
 }
 function session(key,body){
  const presets=Object.hasOwn(body,'conditions')
  fields(body,presets?['role','conditions']:['role'])
  const prefs=presets?preferences(body.conditions):null
  check(['requester','helper','resume'].includes(body.role))
  let d=device(key)
  const role=body.role==='resume'?d?.role||'requester':body.role
  if(!d){
   d={key:randomUUID(),role,revision:randomUUID()}
  }else if(d.trace&&role!==d.role)check(false,'请先完成当前互助单')
  if(role==='helper'&&!d.trace)reserveProfile(d)
  if(role!==d.role){d.role=role;idle(d)}
  // Returning to the same device never resets a stricter preference.
  if(role==='helper'&&!d.trace&&prefs)d.conditions??=prefs
  if(role==='requester'){delete d.profile;if(armed(d))unsubscribe(d)}
  d.seen=now();d.visible=true
  if(!device(d.key))devices.push(d)
  // 只回收不再活动的会话和已归档历史，进行中的交接保留。
  for(let i=devices.length-1;i>=0;i--){
   const old=devices[i],order=jobOf(old)?.order
   if(!armed(old)&&now()-old.seen>7200000&&(!order||terminal.includes(order.stage)))devices.splice(i,1)
  }
  for(let i=jobs.length-1,n=0;i>=0;i--){
   const j=jobs[i]
   if(j.archive&&!devices.some(x=>x.trace===j.order.trace)&&(!device(j.owner)||++n>100))jobs.splice(i,1)
  }
  distribute();save()
  return {...view(d),liveKey:d.key}
 }
 function read(path,key,url,res,send){
  const d=device(key)
  check(d,'请重新打开互助页面')
  if(path==='key'){
   check(d.role==='helper')
   return send(200,{publicKey:notifications.publicKey()})
  }
  if(path==='state'){
   if(d.role==='helper'&&!d.trace)reserveProfile(d)
   if(url.searchParams.get('visible')==='1')d.visible=true
   d.seen=now()
   if(distribute())save()
   const since=url.searchParams.get('since')
   if(since!==revision(d)+':0')return send(200,view(d))
   if(!url.searchParams.has('wait'))return send(200,{unchanged:true})
   // 保持一笔请求。新单、改派和收餐都由服务端立即唤醒对应手机。
   const close=()=>{listeners.delete(wake);clearTimeout(timer)}
   function wake(timeout=false){
    if(!timeout&&since===revision(d)+':0')return
    close()
    if(!res.destroyed)send(200,since===revision(d)+':0'?{unchanged:true}:view(d))
   }
   const timer=setTimeout(()=>wake(true),10000)
   listeners.add(wake);res.once('close',close)
   return
  }
  check(d.role==='requester','仅发单端可查看本人历史')
  const mine=jobs.filter(j=>j.owner===d.key)
  if(path==='history'){
   const records=mine.map(j=>j.archive).filter(Boolean).reverse()
   return send(200,{stats:stats(records.filter(r=>!r.simulation)),records:records.map(({messages,...r})=>r)})
  }
  if(path==='protocol-log.json'){
   const trace=url.searchParams.get('trace')||d.trace
   const j=mine.find(j=>j.order.trace===trace)
   check(j,'未找到本人的订单')
   const {stage}=j.order,messages=visibleMessages(j.order)
   const {audit,...summary}=report(messages,trace)
   return send(200,{trace_id:trace,stage,protocol_version:'1.0',messages,report:summary,audit})
  }
  check(false)
 }
 function post(path,key,body){
  if(path==='session')return session(key,body)
  if(path==='receipt'){
   fields(body,['receipt','event'])
   check(typeof body.receipt==='string'&&body.receipt.length===36&&['shown','opened'].includes(body.event))
   for(const dest of devices)for(const entry of [dest.test,dest.alert]){
    if(entry?.receipt===body.receipt&&now()-entry.at<10*60*1000){
     if(entry.status!=='opened')entry.status=body.event
     delete dest.retryAfter;bump(dest);save()
     return {ok:true}
    }
   }
   return {ok:false}
  }
  const d=device(key)
  check(d,'请重新打开互助页面')
  d.seen=now()
  if(path==='preview'){
   check(d.role==='requester'&&!jobOf(d),'只有空闲发单端可核对新需求')
   fields(body,['text'])
   return parseTask(body.text)
  }
  if(path==='validate')return {valid:validate(body)}
  if(path==='away'){
   fields(body,[])
   d.visible=false
   if(!armed(d)&&d.role==='helper')d.seen=now()-33000
   // 切后台、刷新时给现有邀请留出重连窗口，不取消已接的单。
   const j=jobOf(d)
   if(j?.target===d.key&&j.order.stage==='matching'){d.seen=now();d.visible=true}
   save();return {ok:true}
  }
  if(path==='notify'||path==='test'){
   check(d.role==='helper','请先开启顺路接单')
   if(path==='test'){
    fields(body,[])
    check(armed(d)&&!d.trace,'请在空闲时开启系统通知')
    check(!d.test||now()-(d.test.queuedAt||d.test.at||0)>20000,'测试已安排，请稍候')
    delete d.alert
    d.test={status:'scheduled',at:now(),due:now()+15000}
   }else{
    fields(body,['subscription'])
    if(body.subscription===null)unsubscribe(d)
    else{
     const sub=subscription(body.subscription)
     check(!devices.some(x=>x!==d&&x.subscription?.endpoint===sub.endpoint),'此设备已在其他会话订阅')
     d.subscription=sub;delete d.retryAfter;delete d.alert;delete d.test
    }
   }
   bump(d);save()
   return view(d)
  }
  if(distribute())save()
  const own=d.role==='requester',j=jobOf(d)
  if(path==='conditions'){
   fields(body,['revision','conditions'])
   check(!own&&revision(d)===body.revision&&(!j||j.target===key&&j.order.stage==='matching'&&j.order.mandate),'请在接单前设置')
   d.conditions=preferences(body.conditions)
   if(j)startTalk(j.order,j.plan,d.conditions)
   else bump(d)
   distribute();save()
   return view(d)
  }
  if(path==='screen'||path==='send'){
   const sending=path==='send'
   const delegated=sending&&Object.hasOwn(body,'mandate')
   fields(body,['revision','text','handoff',...(sending?['mode','cloud','plans']:[]),...(delegated?['mandate']:[])])
   const digest=createHash('sha256').update(JSON.stringify(body)).digest('hex')
   if(delegated&&own&&j?.owner===key&&j.order.mandate?.id&&j.order.mandate.id===body.mandate?.id){
    check(j.order.mandate.receipt===digest,'请勿以同一请求更改互助单')
    return view(d)
   }
   check(own&&!j&&body.revision===d.revision,'只有空闲发单端可发单')
   const blank={...fresh(),live:true}
   const draft=transition(blank,'/api/parse-task',{revision:blank.revision,text:body.text})
   const s=transition(draft,'/api/action',{revision:draft.revision,action:'dispatch',handoff:body.handoff})
   if(!sending){
    const pass=s.matches.filter(m=>m.pass)
    const ready=pass.filter(m=>devices.some(x=>active(x)&&x.profile===m.id))
    return {task:s.task,matches:ready.length?ready:pass}
   }
   check(body.mode==='self'&&typeof body.cloud==='boolean'&&Array.isArray(body.plans)&&body.plans.length<=24)
   s.cloud=body.cloud
   s.ranking=body.plans.filter(p=>eligible(s,p)).map(({id,units,arrival})=>({id,units,arrival}))
   if(delegated){authorize(s,body.mandate);s.mandate.receipt=digest}
   jobs.push({order:s,owner:key,skipped:[],created:now()})
   d.trace=s.trace
  }else{
   check(j&&(own?j.owner===key:j.target===key),'本机没有这份邀请')
   const s=j.order
   if(path==='practice'){
    fields(body,['revision'])
    check(own&&!s.mandate&&s.stage==='matching'&&!j.target&&s.revision===body.revision,'已有新进度，已保留当前订单')
    const plan=suggest(s)
    check(plan,'没有符合条件的模拟同学')
    const copy=structuredClone(s)
    emit(copy,'OwnerConsentRequest','home',plan.id,{decision:'ask'})
    j.order=transition(copy,'/api/action',{revision:s.revision,action:'accept',id:plan.id,units:plan.units,arrival:plan.arrival})
    j.practice=now()
   }else if(path==='reset'){
    fields(body,['revision'])
    check(body.revision===s.revision&&(terminal.includes(s.stage)||!s.mandate&&s.stage==='review'),'该单尚未结算')
    if(!j.archive)j.archive=record(s)
    if(j.practice)j.archive.simulation=true
    idle(d)
   }else{
    check(path==='action')
    if(j.practice)check(own&&body.action!=='rematch','模拟订单不能改派给其他手机')
    const allowed=own?['rematch','cancel','confirm','review']:['accept','decline','withdraw','picked','delivered','review']
    check([...allowed,'pause','undo','approve'].includes(body.action)&&(!body.role||body.role===d.role),'此操作属于另一方')
    if(['accept','decline'].includes(body.action)){
     const p=j.plan
     check(p&&p.id===body.id&&p.id===d.profile&&(body.action==='decline'||(p.units===body.units&&p.arrival===body.arrival)),'邀请已变更')
    }
    if(body.action==='review'&&j.reviewAt&&body.revision===j.reviewAt)body.revision=s.revision
    j.order=transition(s,'/api/action',body,now())
    if(body.action==='review'&&!j.reviewAt)j.reviewAt=s.revision
    if(j.practice&&body.action==='review'){
     j.order=transition(j.order,'/api/action',{revision:j.order.revision,action:'review',role:'helper',stars:5,comment:comments[1]})
    }
    if(['withdraw','decline','rematch'].includes(body.action)){
     j.skipped.push(j.target);release(j)
    }
    if(terminal.includes(j.order.stage)||j.archive)j.archive=record(j.order)
    if(j.archive&&j.practice)j.archive.simulation=true
   }
  }
  distribute();save()
  return view(d)
 }
 schedule();coordinator.wake()
 return {read,post,stop:()=>{coordinator.stop();clearTimeout(timer)}}
}
