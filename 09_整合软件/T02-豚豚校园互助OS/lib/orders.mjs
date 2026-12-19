import { randomUUID } from 'node:crypto';
import { check, id, now, phase, integer, student, permit, owner, partner, participant, safe, pick } from './common.mjs';
import { say, voice, atDailyLimit } from './students.mjs';
import { rank, publicPlace, time } from './matcher.mjs';
import { emit } from './a2a.mjs';
import { freeze, reduce, resetDeadline, confirmReceipt, refund } from './escrow.mjs';
import { review } from './credit.mjs';
import { judge, disputeReason, override, verdict } from './ai-service.mjs';

export function current(o) { return o.rounds.at(-1); }
export function invited(o,actor) { return current(o).candidates.some(c=>c.id===actor); }
export function create(s,requesterId,task,orderId=id('O'),preferred) {
  const p=student(s,requesterId);
  check(!p.frozen,'账号已冻结，暂不能发单',403);
  task.destination ??= '校园公共区';
  const o={id:orderId,traceId:randomUUID(),createdAt:now(),status:'MATCHING',requesterId,helperId:null,
    task,voices:{[p.id]:voice(p)},rounds:[],messages:[],reviews:{},locations:{}};
  freeze(s,o);
  expand(s,o,preferred);
  s.orders.unshift(o);
  return o;
}
export function expand(s,o,preferred) {
  phase(o,'MATCHING','NEGOTIATING');
  const candidates=rank(s,o,preferred);
  check(candidates.length,'暂时没有可询问的新伙伴',409);
  const round=o.rounds.length+1;
  o.rounds.push({round,candidates,offers:[]});
  o.status='MATCHING';
  const {category,item,budget,mode,deadline}=o.task;
  const v=o.voices[o.requesterId];
  for (const c of candidates) {
    o.voices[c.id]=voice(student(s,c.id));
    const text=say(v,`能帮忙${category}吗？${deadline} 前，${mode==='fixed'?'愿付':'最多'} ${budget} 积分。`);
    emit(o,'task.request',o.requesterId,c.id,{round,category,item,budget,mode,deadline,persona:v.persona,text});
  }
}
function proposal(o,h,points,eligible,type) {
  const v=o.voices[h.id];
  const text=say(v,eligible ? `${o.task.deadline} 前可以，${points} 积分，时间合适。`:'这次时间或条件不合适，先不接啦。');
  const payload={points,persona:v.persona,text,...(type==='task.quote'?{eligible}:{})};
  emit(o,type,h.id,o.requesterId,payload);
  return {id:h.id,eligible,points,text,persona:v.persona};
}
export function quote(s,o) {
  phase(o,'MATCHING');
  const {budget,mode}=o.task;
  const r=current(o);
  for (const c of r.candidates) {
    const h=student(s,c.id);
    const price=h.autoThreshold+Math.floor(c.meters/400)+({sun:1,care:2,save:0}[o.voices[c.id].persona]);
    const points=mode==='fixed'?budget:Math.min(budget,price);
    r.offers.push(proposal(o,h,points,c.eligible && !h.frozen && !atDailyLimit(s,h) && !blocked(s,o,h),'task.quote'));
  }
  o.status='NEGOTIATING';
}
function blocked(s,o,h) {
  return h.policy.blacklist.includes(o.requesterId) || student(s,o.requesterId).policy.blacklist.includes(h.id);
}
function checkHelper(s,o,auth,b) {
  permit(auth.role==='helper' && invited(o,auth.actor) && (!b.helperId || b.helperId===auth.actor));
  const h=student(s,auth.actor);
  check(!h.frozen,'账号已冻结，暂不能接单',403);
  check(!atDailyLimit(s,h),'今日接单数已达上限',409);
  permit(!blocked(s,o,h));
  const offer=current(o).offers.find(x=>x.id===h.id);
  check(offer?.eligible && s.orders.filter(x=>x.helperId===h.id && x.escrow.status==='FROZEN').length<3,'未通过空闲、意愿或负载筛选',409);
  const points=integer(b.points ?? offer.points,o.pilot?.phase==='manual'?1:h.autoThreshold,Math.min(o.task.budget,s.limits.singleLimit));
  check(o.task.mode==='max' || points===o.task.budget,'固定愿付不可改价');
  return {h,offer,points};
}
export function accept(s,o,auth,b) {
  phase(o,'MATCHING','NEGOTIATING');
  if (o.status==='MATCHING') quote(s,o);
  const {h,points,offer}=checkHelper(s,o,auth,b);
  check(b.confirmed===true,'请核对交接安排后接单');
  if (points!==offer.points) Object.assign(offer,proposal(o,h,points,true,'task.counter'));
  const deal={points,time:time(b.time ?? o.task.deadline),meeting:b.meeting ? publicPlace(b.meeting):o.locations[h.id] ?? '校园公共区'};
  check(deal.time<=o.task.deadline,'超过约定截止时间');
  recordAcceptance(s,o,h,deal,false);
}
function recordAcceptance(s,o,h,deal,automatic) {
  o.helperId=h.id;
  o.acceptedAt=now();
  o.deal=deal;
  o.status='AWAITING_OWNER';
  resetDeadline(s,o);
  const v=o.voices[h.id];
  if(o.pilot&&!automatic) {o.pilot.phase='waiting-owner';o.pilot.points=deal.points;}
  emit(o,'task.accept',h.id,o.requesterId,{...deal,persona:v.persona,text:say(v,automatic?'时间和积分都合适，这趟我来。':'我可以接，看看这样合适吗？')});
}
export function confirm(s,o,auth,b) {
  permit(owner(auth,o));
  phase(o,'AWAITING_OWNER');
  const {points,meeting,time:arrival}=o.deal;
  check(b.confirmed===true && (b.points ?? points)===points && (b.meeting===undefined || publicPlace(b.meeting)===meeting) &&
    (b.time===undefined || time(b.time)===arrival),'请明确确认接单人同意的积分、地点与时间');
  permit(!student(s,o.requesterId).frozen && !student(s,o.helperId).frozen && !blocked(s,o,student(s,o.helperId)));
  recordDeal(s,o,false);
}
function recordDeal(s,o,automatic) {
  reduce(s,o,o.deal.points);
  o.status='IN_PROGRESS';
  o.confirmedAt=now();
  resetDeadline(s,o);
  const v=o.voices[o.requesterId];
  if(o.pilot&&!automatic) {o.pilot.phase='done';o.pilot.automatic=false;o.pilot.committedAt=now();}
  emit(o,'owner.confirm',o.requesterId,o.helperId,{...o.deal,persona:v.persona,text:say(v,automatic?'就这么定了，交接后再确认收到。':'双方已商定，等交接回报。')});
}
// 自动路径只能履行既有委托，不构造主人确认请求。
export function commitMandate(s,o,target,points) {
  phase(o,'NEGOTIATING');
  const a=o.pilot;
  check(a?.phase==='grace' && a.target===target && !a.manual && a.authorizedAt &&
    Date.parse(a.undoUntil)<=Date.now() && points===a.points && points>=a.floor && points<=a.ceiling,'自动委托条件不满足',409);
  const {h,offer}=checkHelper(s,o,{role:'helper',actor:target},{points});
  check(offer.points===points && o.locations[target]===o.task.destination,'报价或授权地点已变化',409);
  recordAcceptance(s,o,h,{points,time:o.task.deadline,meeting:o.locations[target]},true);
  recordDeal(s,o,true);
}
export function deliver(o,auth) {
  permit(partner(auth,o));
  phase(o,'IN_PROGRESS');
  o.status='DELIVERY_REPORTED';
  o.reportedAt=now();
  o.expiresAt=null;
  emit(o,'delivery.report',o.helperId,o.requesterId,{text:'已报送达，等对方确认收到。'});
}
export async function dispute(s,o,auth,b) {
  permit(participant(auth,o) || auth.role==='steward');
  if (b.action==='settle') {
    phase(o,'DISPUTED');
    const {judgmentId,decision}=o.dispute;
    permit(auth.role==='steward');
    if(auth.bound)check(b.confirmed===true && b.judgmentId===judgmentId && b.decision && String(b.reason||'').trim(),'请本人核对当前争议后确认分账',409);
    return {override:override(s,auth,{...b,judgmentId,decision:b.decision ?? decision})};
  }
  phase(o,'IN_PROGRESS','DELIVERY_REPORTED');
  const text=safe(b.reason ?? '交接存在争议',300);
  const local=disputeReason(o,text);
  const judgment=await judge(s,auth,'13','互助违约责任及分账',{reason:text},{reported:Boolean(o.reportedAt),points:o.deal.points},local,
    {effect:{type:'dispute',orderId:o.id},allowed:['REFUND','RELEASE','SPLIT']});
  judgment.needs_human_review=true;
  const ratio=judgment.decision==='SPLIT' ? 0.5 :judgment.decision==='RELEASE'?1:0;
  o.dispute={judgmentId:judgment.id,decision:judgment.decision,proposedRatio:ratio,by:auth.actor,at:now()};
  s.disputes.unshift({id:judgment.id,orderId:o.id,reason:text,status:'open',createdAt:o.dispute.at,by:auth.actor});
  o.status='DISPUTED';
  o.escrow.status='DISPUTED';
  o.expiresAt=null;
  emit(o,'escrow.dispute',auth.role==='helper'?o.helperId:o.requesterId,auth.role==='helper'?o.requesterId:o.helperId,{text:'担保暂停结算，等待复核。'});
  return {judgment:auth.role==='helper' ? {...judgment,evidence:[],risk_flags:[],reasoning:'等待治理端复核'} : judgment};
}
export async function command(s,o,auth,path,b) {
  if (path==='negotiate' && ['accept','deliver'].includes(b.action)) path=b.action;
  if (path==='match/expand') {
    permit(owner(auth,o));
    expand(s,o);
  } else if (path==='negotiate') {
    if (b.action==='counter') {
      phase(o,'NEGOTIATING');
      const {h,offer,points}=checkHelper(s,o,auth,b);
      Object.assign(offer,proposal(o,h,points,true,'task.counter'));
    } else {
      permit(owner(auth,o));
      quote(s,o);
      const offers=current(o).offers.filter(x=>x.eligible).sort((a,b)=>a.points-b.points);
      const code=offers.length?'ASK_HELPER':'EXPAND';
      const local=verdict(code,offers.length?'建议询问接单同学':'建议扩大范围',offers.length ? 0.93 : 0.85,
        [o.task.mode==='max'?'预算内比较报价':'按固定愿付筛选',`${offers.length} 位满足条件`,offers.length?`最低报价 ${offers[0].points} 积分`:'无人符合预设'],[],'双方确认后生效',true);
      const judgment=await judge(s,auth,'11','自动议价与接单风险',{mode:o.task.mode,budget:o.task.budget,quotes:offers.map(x=>x.points)},{},local,{allowed:offers.length?['ASK_HELPER','EXPAND']:['EXPAND']});
      return {judgment,recommendedId:judgment.decision==='ASK_HELPER'?offers[0]?.id:null};
    }
  } else if (path==='accept') accept(s,o,auth,b);
  else if (path==='owner-confirm') confirm(s,o,auth,b);
  else if (path==='deliver') deliver(o,auth);
  else if (path==='confirm-delivery') {
    permit(owner(auth,o));
    if(auth.bound)check(b.confirmed===true&&b.points===o.escrow.frozen&&b.reportedAt===o.reportedAt,'请本人核对送达记录与放款积分',409);
    confirmReceipt(s,o);
  } else if (path==='timeout-refund') {
    permit(owner(auth,o) || auth.role==='steward');
    refund(s,o);
  } else if (path==='dispute') return dispute(s,o,auth,b);
  else if (path==='review') {
    permit(participant(auth,o));
    review(o,auth.role,b);
  } else check(false,'未知订单操作',404);
}

export function orderView(o,auth) {
  const helper=auth.role==='helper';
  const see=participant(auth,o) || auth.role==='steward';
  if (!see && !(helper && o.pilot?.target===auth.actor && o.status==='REFUNDED') && !(helper && !o.helperId && invited(o,auth.actor) && ['MATCHING','NEGOTIATING'].includes(o.status))) return null;
  const {id,requesterId,helperId,status,createdAt,expiresAt,escrow,confirmedAt,reportedAt,completedAt,dispute}=o;
  const {requester,helper:other}=o.reviews;
  const revealed=Boolean(requester && other);
  const reviews=revealed ? o.reviews : o.reviews[auth.role] ? {[auth.role]:o.reviews[auth.role]} : {};
  const {category,item,budget,mode,deadline}=o.task;
  const rounds=helper?[{round:current(o).round,candidates:[{id:auth.actor}],offers:current(o).offers.filter(x=>x.id===auth.actor)}]:o.rounds;
  const messages=helper?o.messages.filter(m=>m.from_agent===auth.actor || m.to_agent===auth.actor):o.messages;
  const task=helper?{category,item,budget,mode,deadline,deliveryDay:o.task.deliveryDay,destination:o.deal?.meeting ?? o.locations[auth.actor] ?? '校内公共区'}:o.task;
  const a=o.pilot;
  const pilot=a&&(!helper||a.target===auth.actor)?{phase:a.phase,target:a.target,index:a.index,points:a.points,
    undoUntil:a.undoUntil,publicHandoff:Boolean(a.publicTerms||a.unmatchedHandoff),requiresConfirmation:Boolean(a.manual),paused:Boolean(a.pausedBy) && ['planning','bargain'].includes(a.phase),automatic:a.automatic,committedAt:a.committedAt,
    ...(helper?{}:{ceiling:a.ceiling,manual:a.manual,approvalIds:a.approvalIds,source:a.source})}:undefined;
  return {id,requesterId,helperId,status,createdAt,expiresAt,escrow,confirmedAt,reportedAt,completedAt,dispute,task,pilot,invitationOnly:Boolean(o.pilot&&helper&&o.pilot.target!==auth.actor),
    rounds,round:current(o).round,candidates:rounds.at(-1).candidates,offers:rounds.at(-1).offers,messages,
    deal:o.deal,reviews,revealed,reviewed:{requester:Boolean(requester),helper:Boolean(other)},reviewOpen:status==='COMPLETED' && !revealed};
}
