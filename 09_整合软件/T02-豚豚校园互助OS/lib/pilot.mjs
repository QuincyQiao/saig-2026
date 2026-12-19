import {check, findOrder, id, integer, now, owner, permit, phase, student} from './common.mjs';
import {atDailyLimit} from './students.mjs';
import {emit} from './a2a.mjs';
import {bargain, localBargain} from './bargain.mjs';
import {current, expand, commitMandate} from './orders.mjs';
import {resolve} from './privacy.mjs';
import {cancel} from './escrow.mjs';

const actions=['spend','meet','location'];
const timeAfter=ms=>new Date(Date.now()+ms).toISOString();
const active=o=>o.pilot && ['MATCHING','NEGOTIATING'].includes(o.status);
const pending=(s,o)=>s.approvals.filter(a=>o.pilot.approvalIds.includes(a.id));
function stricter(p,role){return Boolean(p.manual?.[role]);}
function policy(p,role){
  return {requireManual:stricter(p,role),...(role==='helper'?{autoThreshold:p.autoThreshold}:{autoBudget:p.autoBudget??50})};
}
export function preferences(s,auth,b){
  permit(auth.role!=='steward');
  const {actor,role}=auth;
  const p=student(s,actor);
  permit(!p.frozen);
  if (b.autoThreshold!==undefined) {permit(role==='helper');p.autoThreshold=integer(b.autoThreshold,1,50);}
  if (b.autoBudget!==undefined) {permit(role==='requester');p.autoBudget=integer(b.autoBudget,1,50);}
  if (b.requireManual!==undefined) {
    check(typeof b.requireManual==='boolean','请指定审批方式');
    p.manual??={};p.manual[role]=b.requireManual;
  }
  // 新规则只能缩小在途订单的自动授权范围，放宽仅影响以后发起的邀约。
  for (const o of s.orders.filter(active)) {
    const a=o.pilot;
    if (role==='requester' && o.requesterId===actor) {
      a.ceiling=Math.min(a.ceiling,p.autoBudget??50);
      a.manual ||= stricter(p,role);
    } else if (role==='helper' && a.target===actor) {
      a.floor=Math.max(a.floor,p.autoThreshold);
      a.manual ||= stricter(p,role);
    } else continue;
    if (a.phase==='grace' && !allowed(s,o,a.points)) pause(a);
  }
  return {preferences:policy(p,role)};
}
export {policy as pilotPolicy};
function context(s,o,c) {
  const h=student(s,c.id);
  const load=s.orders.filter(x=>x.id!==o.id&&x.helperId===h.id && x.escrow.status==='FROZEN').length;
  return {seed:o.id+'/'+current(o).round+'/'+h.id,mode:o.task.mode,budget:o.task.budget,
    ceiling:o.pilot.ceiling,floor:h.autoThreshold,load,meters:c.meters,willingness:h.willingness,
    requester:o.voices[o.requesterId].persona,helper:o.voices[h.id].persona,expression:o.voices[h.id].expression};
}
function ready(s,o,c){
  const p=student(s,o.requesterId),h=student(s,c.id);
  return !p.frozen && !h.frozen && (o.helperId===h.id||!atDailyLimit(s,h)) && !p.policy.blacklist.includes(h.id) &&
    !h.policy.blacklist.includes(p.id) && c.parts.availability>0 && h.willingness>=65 && context(s,o,c).load<3;
}
function select(s,o,publicHandoff) {
  const a=o.pilot,round=current(o);
  const ranked=round.candidates.filter(c=>ready(s,o,c)).map(c=>{
    const input=context(s,o,c);
    const projected=localBargain(input).at(-1).points;
    return {c,priority:Number(c.paired)*1000+Number(input.floor<=Math.min(a.ceiling,o.task.budget))*500+c.score-projected*1.25};
  }).sort((x,y)=>y.priority-x.priority);
  const c=ranked[0]?.c;
  if(!c){
    // No recipient and no disclosure. Keep only the submitted public scope so
    // the requester can extend the search without re-entering the same terms.
    if(publicHandoff!==undefined)a.unmatchedHandoff=publicHandoff;
    a.phase='empty';return;
  }
  const h=student(s,c.id);
  a.target=h.id;
  a.floor=h.autoThreshold;
  a.manual ||= stricter(h,'helper');
  // 发布按钮本身是发单人对本单公开条款的委托，不产生代签的隐私审批。
  // 非选中同学只收到匿名任务；额外询问、楼栋及旧客户端仍走逐项本人授权。
  if(publicHandoff!==undefined){
    check(publicHandoff===o.task.destination && !o.task.buildingNo,'公共交接点已变化',409);
    check(student(s,o.requesterId).policy.whitelist.includes('building'),'你已关闭交接点分享，请先调整隐私设置',409);
    a.publicTerms={ownerId:o.requesterId,orderId:o.id,target:a.target,round:round.round,
      meeting:publicHandoff,day:o.task.deliveryDay,time:o.task.deadline,budget:o.task.budget,mode:o.task.mode};
    o.locations[h.id]=publicHandoff;
    a.authorizedAt=now();
    a.phase='planning';
    return;
  }
  a.phase='privacy';
  for(const action of actions){
    const approval={id:id('A'),ownerId:o.requesterId,from:h.id,orderId:o.id,action,status:'PENDING',at:now(),mandate:true};
    a.approvalIds.push(approval.id);
    s.approvals.push(approval);
  }
}
function closeApprovals(s,o) {
  for(const a of pending(s,o)) if(a.status==='PENDING')Object.assign(a,{status:'REJECTED',display:'邀约已结束',resolvedAt:now()});
}
export function startPilot(s,o,b={}) {
  const p=student(s,o.requesterId),prior=o.pilot;
  check(b.requireManual===undefined || typeof b.requireManual==='boolean','请指定审批方式');
  const ceiling=Math.min(integer(b.autoBudget??50,1,50),prior?.ceiling??50,p.autoBudget??50,o.task.budget);
  o.pilot={phase:'matching',ceiling,manual:Boolean(prior?.manual||b.requireManual||stricter(p,'requester')),approvalIds:[],requestedAt:now()};
  select(s,o,b.publicHandoff);
}
export function afterApproval(s,o) {
  if (!active(o)||o.pilot.phase!=='privacy')return;
  const a=o.pilot,list=pending(s,o);
  if (list.some(x=>x.status==='REJECTED')) {
    closeApprovals(s,o);
    a.phase='denied';return;
  }
  if (list.length===3 && list.every(x=>x.status==='APPROVED')) {
    a.phase='planning';a.authorizedAt=now();
  }
}
function allowed(s,o,n) {
  const a=o.pilot,h=student(s,a.target),p=student(s,o.requesterId);
  return !a.manual && !stricter(p,'requester')&&!stricter(h,'helper') && n>=Math.max(a.floor,h.autoThreshold) &&
    n<=Math.min(a.ceiling,p.autoBudget??50,s.limits.singleLimit,o.task.budget);
}
export function pilotAction(s,o,auth,path,b) {
  const a=o.pilot;
  if(path==='consent'){
    permit(owner(auth,o));
    check(a.phase==='privacy' && b.target===a.target && b.confirmed===true,'请本人确认本次接单人和授权范围',409);
    check(Array.isArray(b.actions) && actions.every(k=>b.actions.includes(k)) && b.actions.length===3,'请逐项核对授权');
    check(b.budget===o.task.budget&&b.meeting===o.task.destination&&b.time===o.task.deadline,'授权内容与订单不一致',409);
    for(const row of pending(s,o))if(row.status==='PENDING') resolve(s,auth,row.id,{approved:true});
    afterApproval(s,o);
    return true;
  }
  if (path==='pause') {
    permit(owner(auth,o) || (auth.role==='helper' && a.target===auth.actor));
    check(active(o) && ['bargain','planning','grace'].includes(a.phase) &&
      (a.phase!=='grace' || (auth.receivedAt??Date.now())<Date.parse(a.undoUntil)), '自动协商已经结束',409);
    a.manual=true;
    a.pausedBy=auth.actor;
    if (a.phase==='grace') pause(a);
    return true;
  }
  if(path==='undo'){
    permit(owner(auth,o)|| (auth.role==='helper' && a.target===auth.actor && a.phase==='grace'));
    check(active(o) && (a.phase!=='grace'||(auth.receivedAt??Date.now())<Date.parse(a.undoUntil)),'已超过撤销时间',409);
    closeApprovals(s,o);
    cancel(s,o);a.phase='cancelled';a.cancelledBy=auth.actor;a.cancelledAt=now();
    delete a.plan;delete a.undoUntil;delete a.nextAt;
    return true;
  }
  if (path==='match/expand'){
    permit(owner(auth,o));
    check(active(o)&&['denied','empty','manual','blocked','privacy'].includes(a.phase),'正在协商，请等本轮结束',409);
    if (b.publicHandoff!==undefined) check((a.publicTerms||a.unmatchedHandoff===b.publicHandoff) && b.publicHandoff===o.task.destination &&
      b.budget===o.task.budget && b.time===o.task.deadline && b.deliveryDay===o.task.deliveryDay,'请核对换人后的交接安排',409);
    closeApprovals(s,o);expand(s,o);startPilot(s,o,{publicHandoff:b.publicHandoff});return true;
  }
  if(['negotiate','accept'].includes(path)){
    permit(auth.role==='helper' && auth.actor===a.target);
    check(a.phase==='manual' && (path==='accept'||['counter','accept'].includes(b.action)),'尚未进入本人确认环节',409);
    requireConsent(s,o);
    if (path==='accept'||b.action==='accept') check((b.meeting??o.task.destination)===o.task.destination && (b.time??o.task.deadline)===o.task.deadline,'请重新授权变更的交接安排',409);
  }
  if (path==='owner-confirm') requireConsent(s,o);
  return false;
}
function requireConsent(s,o) {
  const a=o.pilot;
  const list=pending(s,o);
  const t=a.publicTerms;
  const consent=t ? t.ownerId===o.requesterId && t.orderId===o.id && t.target===a.target && t.round===current(o).round &&
    t.meeting===o.task.destination && t.time===o.task.deadline && t.day===o.task.deliveryDay && t.budget===o.task.budget &&
    t.mode===o.task.mode && !o.task.buildingNo : actions.every(action=>list.some(x=>x.action===action&&x.status==='APPROVED'&&
    x.ownerId===o.requesterId&&x.orderId===o.id&&x.from===a.target));
  check(consent &&
    o.locations[a.target]===o.task.destination && student(s,o.requesterId).policy.whitelist.includes('building'),'本次授权不完整或已经变更',409);
  const c=current(o).candidates.find(x=>x.id===a.target);
  check(c&&ready(s,o,c),'伙伴当前无法接单，请更换候选人',409);
}
function pause(a) {
  a.phase='manual';
  delete a.undoUntil;
  delete a.nextAt;
}
function install(s,o,plan) {
  const a=o.pilot,r=current(o);
  for(const c of r.candidates){
    const v=o.voices[c.id],ok=ready(s,o,c);
    const input=context(s,o,c);
    const t=c.id===a.target?plan.turns[0]:localBargain(input)[0];
    const eligible=ok&&(c.id===a.target||input.floor<=input.budget);
    const text=eligible?t.text:c.parts.availability?'这次的条件不太合适，我就不占名额了。':'这个时段我走不开，先让顺路的伙伴看看。';
    emit(o,'task.quote',c.id,o.requesterId,{persona:v.persona,eligible,points:t.points,text});
    r.offers.push({id:c.id,eligible,points:t.points,text,persona:v.persona});
  }
  o.status='NEGOTIATING';
  Object.assign(a,{phase:'bargain',source:plan.source,plan:plan.turns,index:1,nextAt:timeAfter(680)});
}
function advance(s,o) {
  const a=o.pilot;
  if(a.phase==='grace') {
    if(!allowed(s,o,a.points)){pause(a);return;}
    commitMandate(s,o,a.target,a.points);
    a.phase='done';a.committedAt=now();a.automatic=true;
    delete a.undoUntil;delete a.nextAt;
    return;
  }
  const turn=a.plan[a.index++];
  const buyer=turn.role==='requester';
  const from=buyer?o.requesterId:a.target,to=buyer?a.target:o.requesterId;
  const {points,text}=turn;
  emit(o,'task.counter',from,to,{persona:o.voices[from].persona,points,text});
  if(!buyer) Object.assign(current(o).offers.find(x=>x.id===a.target),{points,text});
  if(a.index<a.plan.length){a.nextAt=timeAfter(680);return;}
  a.points=points;
  delete a.plan;
  if(!allowed(s,o,points)){pause(a);return;}
  a.phase='grace';a.undoUntil=a.nextAt=timeAfter(3000);
}
// 网络等待不占写队列。每次只提交一轮，断电重启按已落盘的下一步继续。
export function runPilots(store) {
  const working=new Set();
  let closed=false;
  async function step(o) {
    const a=o.pilot;
    const original=current(o).round;
    working.add(o.id);
    try {
      const plan=a.phase==='planning'?await bargain(context(store.read(),o,current(o).candidates.find(c=>c.id===a.target))):null;
      if(closed)return;
      await store.write(s=>{
        const row=findOrder(s,o.id);
        const next=row.pilot;
        if (!active(row)||current(row).round!==original||next.target!==a.target||next.phase!==a.phase||next.index!==a.index)return;
        try {requireConsent(s,row);}
        catch {next.phase='blocked';delete next.plan;delete next.nextAt;delete next.undoUntil;return;}
        if(plan)install(s,row,plan);else advance(s,row);
      });
    } finally {working.delete(o.id);}
  }
  function tick(){
    if(closed)return;
    for(const o of store.read().orders){
      if(working.size>=6)break;
      if(!active(o)||working.has(o.id))continue;
      const a=o.pilot;
      if(a.phase==='planning'||(['bargain','grace'].includes(a.phase)&&Date.parse(a.nextAt)<=Date.now()))
        step(o).catch(()=>console.error('协商暂时中断，稍后将恢复'));
    }
  }
  const timer=setInterval(tick,90).unref();
  return ()=>{closed=true;clearInterval(timer);};
}
