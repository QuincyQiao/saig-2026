import { randomUUID } from 'node:crypto'
import { check, fields, students, points, heavyNotes } from './campus.mjs'
import { bargain, localBargain } from './bargain.mjs'
import { emit } from './protocol.mjs'

// 仅有本人核对过的、与当前任务完全相符的一次性交接授权可以进入协商。
const integer=n=>Number.isSafeInteger(n)&&n>=1&&n<=50
export function authorize(s,a) {
  fields(a,['id','cap','manual','style','meal','pickup','destination','deadline','budget','point','consent'])
  const t=s.task
  check(typeof a.id==='string'&&/^[\da-f-]{36}$/.test(a.id)&&a.consent===true,'请本人核对本单再授权')
  check(['meal','pickup','destination','deadline','budget'].every(k=>a[k]===t[k])&&
    a.point===points[Number(t.destination.match(/\d+/)[0])%2],'交接信息有变化，请重新确认')
  check(integer(a.cap)&&a.cap<=t.budget&&typeof a.manual==='boolean'&&['save','care','sun'].includes(a.style),'自动成交上限应在本单预算内')
  s.mandate={id:a.id,cap:a.cap,manual:a.manual,style:a.style}
}
export function preferences(p) {
  fields(p,['min','manual','consent'])
  check(integer(p.min)&&typeof p.manual==='boolean'&&p.consent===true,'请核对最低积分和楼外交接条件')
  return {min:p.min,manual:p.manual}
}
export function startTalk(s,choice,conditions) {
  if(!s.mandate||!choice||!conditions||s.stage!=='matching')return false
  const id=choice.id,match=s.matches.find(m=>m.id===id)
  check(match?.pass&&!match.declined&&s.task.deadline>=choice.arrival&&match.earliest<=choice.arrival,'本次邀请已失效')
  const floor=Math.max(conditions.min,s.rules[id].min)
  s.helper=id
  s.stage='negotiating'
  s.revision=randomUUID()
  s.talk={phase:'thinking',turns:[],approvals:[],arrival:choice.arrival,
    manual:conditions.manual||s.mandate.manual||floor>s.mandate.cap}
  s.negotiator={floor,nextAt:0}
  return true
}
function context(s) {
  const p=students.find(x=>x.id===s.helper),m=s.matches.find(x=>x.id===s.helper)
  return {seed:s.trace+':'+s.helper,mode:s.handoff==='fixed'?'fixed':'max',budget:s.task.budget,
    floor:s.negotiator.floor,ceiling:s.mandate.cap,meters:m.meters,load:s.task.remarks.some(r=>heavyNotes.includes(r))?1:0,
    willingness:{很乐意:97,看行程:81,顺路就好:70}[p.willingness],requester:s.mandate.style,
    helper:['细节控','规划派','慢热派'].includes(p.trait)?'care':p.willingness==='顺路就好'?'save':'sun'}
}
function finalise(s) {
  const {talk:t,offer,task,mandate,helper}=s
  const auto=t.phase==='grace'
  const match=s.matches.find(m=>m.id===helper)
  check(match?.pass&&!match.declined&&offer.arrival===t.arrival&&t.arrival>=match.earliest&&t.arrival<=task.deadline&&
    integer(offer.units)&&offer.units<=task.budget&&offer.units>=s.rules[helper].min&&
    (s.handoff==='budget'||offer.units===task.budget)&&s.wallet.available>=offer.units&&!s.wallet.frozen,'成交条件已改变')
  check(auto?!t.manual&&offer.units<=mandate.cap&&offer.units>=s.negotiator.floor:
    t.phase==='approval'&&['requester','helper'].every(role=>t.approvals.includes(role)),'仍须双方确认')
  // 只记录两端事前委托或本次手动确认的生效。收餐、交付和评价永远不在此处触发。
  emit(s,'OwnerConsentRequest',helper,'home',{decision:'accept'})
  if(!s.live)for(const m of s.matches)if(m.pass&&!m.declined&&m.id!==helper)
    emit(s,'OwnerConsentRequest','home',m.id,{decision:'closed'})
  emit(s,'MutualConfirm','home',helper,{step:'start',role:'requester',...offer})
  emit(s,'MutualConfirm',helper,'home',{step:'start',role:'helper',...offer})
  const {pickup,destination}=task
  s.route=emit(s,'RouteShare','home',helper,{pickup,destination,point:points[Number(destination.match(/\d+/)[0])%2]})
  s.wallet.available-=offer.units;s.wallet.frozen=offer.units
  emit(s,'StatusSync','home',helper,{status:'frozen',units:offer.units})
  t.phase='agreed';t.by=auto?'mandate':'owners';delete t.until;delete s.negotiator
  s.stage='pickup'
}
export function decide(s,body,now) {
  fields(body,['action','role'])
  const t=s.talk
  check(s.stage==='negotiating'&&t&&['requester','helper'].includes(body.role),'本单不在协商中')
  if(body.action==='pause'){
    check(t.phase==='grace'&&now<t.until,'自动成交窗口已结束')
    t.manual=true;t.phase='approval';delete t.until
  }else{
    check(body.action==='approve'&&t.phase==='approval'&&!t.approvals.includes(body.role),'只可本人确认一次当前方案')
    t.approvals.push(body.role)
    if(t.approvals.length===2)finalise(s)
  }
}
function advance(s,now) {
  const t=s.talk,plan=s.negotiator
  if(t.phase==='grace'){finalise(s);return}
  const next=plan.rounds[t.turns.length]
  t.turns.push(next)
  if(next.role==='helper'){
    // v1 的 OfferNegotiate 仅允许接单方发出。还价随本轮协商保留，不伪造反向消息。
    s.offer=emit(s,'OfferNegotiate',s.helper,'home',{units:next.points,arrival:t.arrival,zone:'楼外公共区'})
  }
  if(t.turns.length<plan.rounds.length){t.phase='bargaining';plan.nextAt=now+760;return}
  t.manual||=s.offer.units>s.mandate.cap||s.offer.units<plan.floor
  t.phase=t.manual?'approval':'grace'
  if(!t.manual){t.until=now+3000;plan.nextAt=t.until}
  delete plan.rounds
}
// 单个定时器按落盘的下一步时间恢复。等待外部报价期间只认原订单的该位候选。
export function desk(entries,commit,now=Date.now) {
  let timer,stopped=false
  const running=new Set()
  const pending=s=>s.stage==='negotiating'&&s.negotiator&&s.talk.phase!=='approval'
  function tick(){
    timer=null
    if(stopped)return
    for(const s of entries()){
      if(!pending(s)||running.has(s.trace)||s.negotiator.nextAt>now())continue
      if(s.talk.phase==='thinking'){
        const c=context(s);running.add(s.trace)
        bargain(c).catch(()=>({turns:localBargain(c)})).then(({turns})=>{
          if(stopped||!entries().includes(s))return
          const n=structuredClone(s);n.negotiator.rounds=turns
          advance(n,now());n.revision=randomUUID();commit(s,n)
        }).finally(()=>{running.delete(s.trace);wake()})
      }else{
        const n=structuredClone(s)
        advance(n,now());n.revision=randomUUID();commit(s,n)
      }
    }
    wake()
  }
  function wake(){
    if(stopped||timer||!entries().some(pending))return
    timer=setTimeout(tick,50);timer.unref()
  }
  return {wake,stop:()=>{stopped=true;clearTimeout(timer)}}
}
export function visibleMessages(s){
  return s.stage==='done'?s.messages:s.messages.filter(m=>m.msg_type!=='MutualReview')
}
export function protect(s,role){
  delete s.negotiator;delete s.demoConditions
  if(s.mandate)s.mandate={active:true,...(role==='requester'||role==='demo'?{cap:s.mandate.cap,manual:s.mandate.manual}:{})}
  if(s.stage==='review'){
    s.reviews=Object.fromEntries(Object.entries(s.reviews).map(([r,v])=>[r,r===role?v:{pending:true}]))
    s.messages=visibleMessages(s)
  }
  return s
}
