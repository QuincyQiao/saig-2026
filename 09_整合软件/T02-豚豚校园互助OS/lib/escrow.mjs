import { check, day, integer, now, phase, student, sum } from './common.mjs';
import { opening } from './students.mjs';
import { emit } from './a2a.mjs';

export function limits(s,b) {
  const c=s.limits;
  c.singleLimit=integer(b.singleLimit ?? b.perOrder ?? c.singleLimit,1,50);
  c.dailyLimit=integer(b.dailyLimit ?? c.dailyLimit,1,10000);
  c.timeoutSeconds=integer(b.timeoutSeconds ?? c.timeoutSeconds,1,604800);
  return c;
}
function transfer(s,o,type,amount,from,to,source='frozen',target='available') {
  if (amount===0) return;
  integer(amount,1,50);
  const a=student(s,from).account;
  const b=student(s,to).account;
  check(a[source]>=amount,'可用积分不足，无法记账',409);
  a[source]-=amount;
  b[target]+=amount;
  s.ledger.push({seq:s.ledger.length+1,orderId:o.id,type,at:now(),
    debit:{id:to,bucket:target,amount},credit:{id:from,bucket:source,amount}});
}
export function ledger(s,auth) {
  const replay=new Map(s.students.map(p=>[p.id,{available:s.openingPoints ?? opening,frozen:0}]));
  let debit=0,credit=0,valid=true;
  for (const [i,e] of s.ledger.entries()) {
    const d=e.debit,c=e.credit;
    debit+=d.amount;
    credit+=c.amount;
    valid &&= e.seq===i+1 && d.amount===c.amount && Number.isSafeInteger(d.amount) && d.amount>0 && d.amount<=50 &&
      [d,c].every(side=>['available','frozen'].includes(side.bucket) && replay.has(side.id));
    if (!valid) break;
    replay.get(c.id)[c.bucket]-=c.amount;
    replay.get(d.id)[d.bucket]+=d.amount;
    valid &&= replay.get(c.id)[c.bucket]>=0;
  }
  const accounts=s.students.map(({id,account})=>({id,...account}));
  const balanced=valid && debit===credit && accounts.every(a=>a.available===replay.get(a.id).available &&
    a.frozen===replay.get(a.id).frozen && a.frozen===sum(s.orders.filter(o=>o.requesterId===a.id),o=>o.escrow.frozen));
  const all=!auth || auth.role==='steward';
  const visible=e=>all || e.credit.id===auth.actor || e.debit.id===auth.actor;
  return {balanced,debit,credit,total:sum(accounts,a=>a.available+a.frozen),
    accounts:accounts.filter(a=>all || a.id===auth.actor),entries:s.ledger.filter(visible),
    ...(auth?.role==='helper'?{}:{limits:s.limits})};
}
export function resetDeadline(s,o) {
  // 邀约按接单时限过期。约定了日期的互助须等交接时刻过后再计算未履约的宽限期。
  const handoff=o.status==='IN_PROGRESS'&&o.task.deliveryDay&&o.deal ?
    Date.parse(o.task.deliveryDay+'T'+o.deal.time+':00+08:00'):0;
  o.expiresAt=new Date(Math.max(Date.now(),handoff||0)+s.limits.timeoutSeconds*1000).toISOString();
}
export function freeze(s,o) {
  const n=integer(o.task.budget,1,s.limits.singleLimit);
  // 样本单进入余额与总账，不占用同学当日新建额度。退款不重置当日额度。
  const today=day(now());
  const spent=sum(s.ledger.filter(e=>e.type==='FREEZE' && !e.orderId.startsWith('demo-') &&
    e.credit.id===o.requesterId && day(e.at)===today),e=>e.credit.amount);
  check(spent+n<=s.limits.dailyLimit,'已达当日累计冻结上限');
  transfer(s,o,'FREEZE',n,o.requesterId,o.requesterId,'available','frozen');
  o.escrow={status:'FROZEN',frozen:n,refunded:0,released:0};
  resetDeadline(s,o);
}
export function reduce(s,o,points) {
  integer(points,1,Math.min(o.escrow.frozen,s.limits.singleLimit));
  const diff=o.escrow.frozen-points;
  transfer(s,o,'CHANGE',diff,o.requesterId,o.requesterId);
  o.escrow.refunded+=diff;
  o.escrow.frozen=points;
}
export function confirmReceipt(s,o) {
  phase(o,'DELIVERY_REPORTED');
  const e=o.escrow;
  transfer(s,o,'RELEASE',e.frozen,o.requesterId,o.helperId);
  emit(o,'delivery.confirm',o.requesterId,o.helperId,{points:e.frozen});
  Object.assign(e,{status:'RELEASED',released:e.frozen,frozen:0});
  Object.assign(o,{status:'COMPLETED',completedAt:now(),expiresAt:null});
}
export function due(o) {
  return o.expiresAt && Date.parse(o.expiresAt)<=Date.now() && o.escrow.status==='FROZEN';
}
export function cancel(s,o) {
  phase(o,'MATCHING','NEGOTIATING');
  closeFrozen(s,o,'CANCEL_REFUND');
}
export function refund(s,o) {
  if (o.status==='REFUNDED') return;
  check(due(o),'尚未超时或正在核验、仲裁',409);
  closeFrozen(s,o,'TIMEOUT_REFUND');
}
function closeFrozen(s,o,type) {
  const e=o.escrow;
  if (o.pilot) {
    for (const a of s.approvals.filter(a=>a.orderId===o.id && a.status==='PENDING'))
      Object.assign(a,{status:'REJECTED',display:'邀约已结束',resolvedAt:now()});
    o.pilot.phase=type==='CANCEL_REFUND'?'cancelled':'expired';
    delete o.pilot.plan;delete o.pilot.nextAt;delete o.pilot.undoUntil;
  }
  transfer(s,o,type,e.frozen,o.requesterId,o.requesterId);
  for (const dest of o.helperId?[o.helperId]:o.rounds.at(-1).candidates.map(c=>c.id))
    emit(o,'escrow.refund',o.requesterId,dest,{points:e.frozen});
  Object.assign(e,{status:'REFUNDED',refunded:e.refunded+e.frozen,frozen:0});
  Object.assign(o,{status:'REFUNDED',expiresAt:null,closedAt:now()});
}
export function split(s,o,ratio) {
  phase(o,'DISPUTED','ARBITRATED');
  check(Number.isFinite(ratio) && ratio>=0 && ratio<=1,'接单人比例须在 0 到 1 之间');
  const e=o.escrow;
  const release=Math.round(o.deal.points*ratio), refund=o.deal.points-release;
  if (o.status==='DISPUTED') {
    transfer(s,o,'AWARD',release,o.requesterId,o.helperId);
    transfer(s,o,'RETURN',refund,o.requesterId,o.requesterId);
  } else {
    const delta=release-e.released;
    if (delta>0) transfer(s,o,'CORRECTION',delta,o.requesterId,o.helperId,'available');
    if (delta<0) transfer(s,o,'CORRECTION',-delta,o.helperId,o.requesterId,'available');
  }
  Object.assign(e,{status:!release?'REFUNDED':!refund?'RELEASED':'SPLIT',frozen:0,released:release,refunded:o.task.budget-release});
  emit(o,'escrow.settle',o.requesterId,o.helperId,{release,refund});
  Object.assign(o,{status:'ARBITRATED',closedAt:now()});
  o.dispute.ratio=ratio;
}
