import {decide,visibleMessages} from './negotiation.mjs'
import {randomUUID} from 'node:crypto'
import {check,fields,students,estimate,filter,parseTask,points,comments,defaultRules,ruleLimits,heavyNotes} from './campus.mjs'
import {emit,auditChain} from './protocol.mjs'

// 已派发、可撤单/换人的阶段（取餐前）；delivery 之后餐已在路上，只能走完交接结算。
export const cancellable=['matching','negotiating','share','freeze','pickup']
export const assigned=['negotiating','share','freeze','pickup']
export const terminal=['done','cancelled']

export function fresh(rules=defaultRules()) {
  return {revision:randomUUID(),trace:randomUUID(),stage:'idle',messages:[],matches:[],helper:null,
    task:null,offer:null,route:null,confirmed:[],reviews:{},cancel:null,opened:null,rules,
    wallet:{available:100,frozen:0,received:0}}
}
// 兼容 v1.0 落盘文件：补齐新增字段，不改动既有消息。
export function migrate(state) {
  const base=fresh()
  for(const k of ['cancel','opened']) if(!Object.hasOwn(state,k)) state[k]=null
  state.rules={...base.rules,...(state.rules||{})}
  for(const m of state.matches||[]) m.withdrawn??=false
  return state
}
const rulesOf=(s,id)=>s.rules?.[id]??students.find(p=>p.id===id).rules
const isHeavy=task=>task.remarks.some(x=>heavyNotes.includes(x))
function at(s,stage) { check(s.stage===stage,'当前阶段不允许此操作') }
function begin(s,stage) { s.stage=stage; s.confirmed=[] }
const pending=s=>s.matches.filter(m=>m.pass&&!m.declined)
function screen(s,m) {
  const {deadline,budget}=s.task
  return filter(students.find(p=>p.id===m.id),{meters:m.meters,earliest:m.earliest,deadline,budget,heavy:isHeavy(s.task)},rulesOf(s,m.id))
}
function matchAll(s) {
  const {meal,deadline,budget,remarks}=s.task
  const heavy=isHeavy(s.task)
  for(const person of students){
    const {id}=person
    const proposal=emit(s,'TaskProposal','home',id,{meal,deadline,budget,remarks,heavy,...estimate(s.task,person)})
    const reasons=filter(person,proposal,rulesOf(s,id))
    const result=emit(s,'RuleFilterResult',id,'home',{pass:!reasons.length,reasons})
    s.matches.push({id,...result,meters:proposal.meters,earliest:proposal.earliest,declined:false,withdrawn:false})
  }
  if(!s.live)for(const {pass,id} of s.matches) if(pass) emit(s,'OwnerConsentRequest','home',id,{decision:'ask'})
  begin(s,'matching')
}
// 主人规则变化后，由候选豚豚重新初筛；仅在结果变化时发 RuleFilterResult。
// 匹配阶段同步补问新通过者、关闭不再符合者；已接单者的进行中协商不受影响。
function refilter(s) {
  for(const m of s.matches){
    if(m.declined||m.id===s.helper) continue
    const reasons=screen(s,m),pass=!reasons.length
    if(pass===m.pass&&reasons.join()===m.reasons.join()) continue
    emit(s,'RuleFilterResult',m.id,'home',{pass,reasons})
    const was=m.pass
    Object.assign(m,{pass,reasons})
    if(s.stage==='matching'&&was!==pass) emit(s,'OwnerConsentRequest','home',m.id,{decision:pass?'ask':'closed'})
  }
}
function unfreeze(s) {
  const w=s.wallet
  if(!w.frozen) return
  emit(s,'StatusSync','home',s.helper,{status:'unfrozen',units:w.frozen})
  w.available+=w.frozen
  w.frozen=0
}
// 接单方放弃（withdraw）或发单方换人（release）：退回冻结、撤销已共享位置、按最新规则重派其余通过者。
function release(s,decision) {
  const id=s.helper
  emit(s,'OwnerConsentRequest',decision==='withdraw'?id:'home',decision==='withdraw'?'home':id,{decision})
  unfreeze(s)
  Object.assign(s.matches.find(x=>x.id===id),{declined:true,withdrawn:true})
  s.helper=null; s.offer=null; s.route=null; delete s.talk; delete s.negotiator
  refilter(s)
  begin(s,'matching')
  if(!s.live)for(const m of pending(s)) emit(s,'OwnerConsentRequest','home',m.id,{decision:'ask'})
}
export function cancelOrder(s,by='requester') {
  const from=s.stage
  if(s.helper){
    emit(s,'StatusSync','home',s.helper,{status:'cancelled',units:s.offer?.units??s.task.budget})
    unfreeze(s)
  } else for(const m of pending(s)) emit(s,'StatusSync','home',m.id,{status:'cancelled',units:s.task.budget})
  s.cancel={by,from}
  if(s.talk){s.talk.phase='cancelled';delete s.talk.until;delete s.negotiator}
  begin(s,'cancelled')
  return s
}
function sendRoute(s) {
    const {pickup,destination}=s.task
    s.route=emit(s,'RouteShare','home',s.helper,{pickup,destination,point:points[Number(destination.match(/\d+/)[0])%2]})
}
function reserve(s) {
    const {units}=s.offer,w=s.wallet
    check(w.available>=units,'可用虚拟积分不足')
    w.available-=units
    w.frozen=units
    emit(s,'StatusSync','home',s.helper,{status:'frozen',units})
    begin(s,'pickup')
}
function agreeOffer(s,body) {
    const {units,arrival}=body
    const {min}=rulesOf(s,s.helper)
    const {earliest}=s.matches.find(x=>x.id===s.helper)
    check(Number.isInteger(units)&&units>=min&&units<=50&&units<=s.task.budget,'积分必须符合接单规则、任务预算及 50 积分上限')
    check(typeof arrival==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(arrival)&&arrival>=earliest&&arrival<=s.task.deadline,'到达时间超出约定区间')
    s.offer=emit(s,'OfferNegotiate',s.helper,'home',{units,arrival,zone:'楼外公共区'})
}
function startPickup(s,body) {
  // One accepted offer, under the requester's previously issued public handoff terms.
  // All checks and effects run on the same unsaved snapshot, including after a rematch.
  check(s.handoff==='budget'||(s.handoff==='fixed'&&body.units===s.task.budget),'请遵守发单时约定的积分')
  agreeOffer(s,body)
  emit(s,'MutualConfirm','home',s.helper,{step:'start',role:'requester',...s.offer})
  emit(s,'MutualConfirm',s.helper,'home',{step:'start',role:'helper',...s.offer})
  sendRoute(s)
  reserve(s)
}
function confirm(s,body) {
  const {step,role}=body
  fields(body,['action','step','role'])
  check(['share','freeze','settle'].includes(step)&&['requester','helper'].includes(role),'需要指定确认事项与主人')
  at(s,step)
  // 送达就是带饭方的交接记录。收餐和结算在同一次状态更新中完成。
  if(step==='settle'){
    check(role==='requester','请由发单方确认收餐')
    const {units}=s.offer,w=s.wallet
    check(w.frozen===units&&!w.received,'本单冻结积分不符')
    emit(s,'MutualConfirm','home',s.helper,{step,role,...s.offer})
    w.received=units
    w.frozen=0
    emit(s,'StatusSync','home',s.helper,{status:'settled',units})
    begin(s,'review')
    return
  }
  check(!s.confirmed.includes(role),'该主人已确认')
  const [from,to]=role==='requester'?['home',s.helper]:[s.helper,'home']
  emit(s,'MutualConfirm',from,to,{step,role,...s.offer})
  s.confirmed.push(role)
  if(s.confirmed.length<2) return
  if(step==='share'){
    sendRoute(s)
    begin(s,'freeze')
  } else reserve(s)
}
function setRule(s,body) {
  fields(body,['id','maxMeters','min','heavy'])
  const {id,maxMeters,min,heavy}=body
  check(students.some(p=>p.id===id),'仅可调整虚拟同学的规则')
  const within=(v,[lo,hi])=>Number.isInteger(v)&&v>=lo&&v<=hi
  check(within(maxMeters,ruleLimits.maxMeters),'顺路距离上限需为 100–2000 m 的整数')
  check(within(min,ruleLimits.min),'最低积分门槛需为 1–50 的整数')
  check(typeof heavy==='boolean','是否接重物需为是或否')
  s.rules={...s.rules,[id]:{maxMeters,min,heavy}}
  if(s.matches.length&&!terminal.includes(s.stage)) refilter(s)
}
export function transition(state,path,request,now=Date.now()) {
  check(request?.revision===state.revision,'页面状态已变化，请刷新核对后再操作')
  const {revision,...body}=request
  if(path==='/api/reset'){fields(body,[]);return fresh(state.rules??defaultRules())}
  const s=structuredClone(state)
  s.revision=randomUUID()
  if(path==='/api/student-rule'){check(!s.mandate||terminal.includes(s.stage),'进行中请保留约定条件');setRule(s,body);return s}
  if(path==='/api/parse-task'){
    fields(body,['text'])
    at(s,'idle')
    s.task=parseTask(body.text)
    s.opened=new Date().toISOString()
    begin(s,'draft')
    return s
  }
  check(path==='/api/action')
  const {action,id}=body
  const candidate=s.matches.find(x=>x.id===id)
  switch(action){
    case 'dispatch':
      at(s,'draft')
      if(Object.hasOwn(body,'handoff')){
        fields(body,['action','handoff'])
        check(['fixed','budget'].includes(body.handoff),'只支持本单楼外交接和约定积分')
        s.handoff=body.handoff
      }else fields(body,['action'])
      matchAll(s)
      break
    case 'pause':case 'approve':decide(s,body,now);break
    case 'undo':
      fields(body,['action','role'])
      check(s.stage==='negotiating'&&s.talk?.phase==='grace'&&now<s.talk.until&&['helper','requester'].includes(body.role),'已过撤销时间')
      cancelOrder(s,body.role)
      break
    case 'accept':
      check(!s.mandate,'请按本次邀请的条件协商')
    case 'decline':
      fields(body,action==='accept'&&s.handoff?['action','id','units','arrival']:['action','id'])
      at(s,'matching')
      check(candidate?.pass&&!candidate.declined,'仅可操作通过初筛且尚未回复的虚拟同学')
      emit(s,'OwnerConsentRequest',id,'home',{decision:action})
      if(action==='decline'){candidate.declined=true;break}
      s.helper=id
      if(!s.live)for(const p of s.matches) if(p.pass&&!p.declined&&p.id!==id)
        emit(s,'OwnerConsentRequest','home',p.id,{decision:'closed'})
      if(s.handoff)startPickup(s,body)
      else begin(s,'negotiating')
      break
    case 'offer': {
      check(!s.mandate,'本单须按委托条件协商')
      fields(body,['action','units','arrival'])
      check(s.stage==='negotiating'||s.stage==='share','只能在授权公开前协商')
      agreeOffer(s,body)
      begin(s,'share')
      break
    }
    case 'confirm':check(!s.mandate||body.step==='settle','请核对本单成交方案');confirm(s,body);break
    case 'picked':
    case 'delivered':
      fields(body,['action','role'])
      check(body.role==='helper','须由带饭方操作')
      at(s,action==='picked'?'pickup':'delivery')
      emit(s,'StatusSync',s.helper,'home',{status:action,units:s.offer.units})
      begin(s,action==='picked'?'delivery':'settle')
      break
    case 'withdraw':
    case 'rematch':
      fields(body,['action','role'])
      check(body.role===(action==='withdraw'?'helper':'requester'),action==='withdraw'?'须由带饭方主人放弃':'须由发单方主人换人')
      check(assigned.includes(s.stage),'仅可在取餐前放弃或换人')
      release(s,action==='withdraw'?'withdraw':'release')
      break
    case 'cancel':
      fields(body,['action','role'])
      check(body.role==='requester','须由发单方主人撤单')
      check(cancellable.includes(s.stage),'已取餐或已结束的单不能撤销')
      cancelOrder(s)
      break
    case 'review':{
      fields(body,['action','role','stars','comment']);at(s,'review')
      const {role,stars,comment}=body
      check(['requester','helper'].includes(role)&&!Object.hasOwn(s.reviews,role),'主人无效或已评价')
      check(Number.isInteger(stars)&&stars>=1&&stars<=5&&comments.includes(comment),'请使用预设评价')
      const [from,to]=role==='requester'?['home',s.helper]:[s.helper,'home']
      s.reviews[role]=emit(s,'MutualReview',from,to,{role,stars,comment})
      if(Object.keys(s.reviews).length===2) begin(s,'done')
      break
    }
    default:check(false,'仅支持同学互助和虚拟积分操作')
  }
  return s
}
// 重置前把进行中的单安全收尾：已结算未互评按完成归档，其余撤单并退回冻结积分。
export function closeOut(state,reason) {
  if(['idle','draft',...terminal].includes(state.stage)) return null
  const s=structuredClone(state)
  if(s.stage!=='review') cancelOrder(s,'reset')
  return record(s,reason)
}
// 历史记录不含取餐点、楼栋等位置字段；完整消息流单独保存以便审计导出。
export function record(s,reason=null) {
  const done=s.stage==='done'||s.stage==='review'
  const log=visibleMessages(s)
  const stars=s.stage==='done'?Object.fromEntries(Object.entries(s.reviews).map(([k,v])=>[k,v.stars])):{}
  const {meal,deadline,budget,remarks}=s.task
  return {trace:s.trace,status:done?'completed':'cancelled',reason:done?null:reason??(s.cancel?.by==='requester'?'发单方撤单':s.cancel?.by==='helper'?'带饭方撤销接单':'重置演示时撤销'),
    cancelledFrom:done?null:s.cancel?.from??null,
    meal,deadline,budget,remarks,units:done?s.offer.units:0,arrival:s.offer?.arrival??null,
    helper:s.helper,stars,opened:s.opened,closed:new Date().toISOString(),
    messageCount:log.length,chainHead:auditChain(log,s.trace).at(-1)?.chain??null,messages:log}
}
export function stats(records) {
  const completed=records.filter(r=>r.status==='completed')
  const stars=completed.flatMap(r=>Object.values(r.stars))
  return {total:records.length,completed:completed.length,cancelled:records.length-completed.length,
    fulfillmentRate:records.length?Math.round(1000*completed.length/records.length)/10:0,
    totalUnits:completed.reduce((a,r)=>a+r.units,0),
    averageStars:stars.length?Math.round(10*stars.reduce((a,b)=>a+b,0)/stars.length)/10:null}
}
