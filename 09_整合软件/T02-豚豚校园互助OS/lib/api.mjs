import { check, permit, student, findOrder, participant, safe, unsafe, string } from './common.mjs';
import { publicProfile, setPersona } from './students.mjs';
import { orderView, create, command } from './orders.mjs';
import { parseOrder, benchmark, previewFit } from './matcher.mjs';
import { ledger, limits } from './escrow.mjs';
import { overview, records, scope, formula } from './credit.mjs';
import { audit15, policy, block, probe, resolve, classify } from './privacy.mjs';
import { diary, card, verify, verifyReason } from './diary.mjs';
import { judge, verdict, audit, override, clusterReason, ruleCluster, disputeReason } from './ai-service.mjs';
import { preferences, pilotPolicy, startPilot, pilotAction, afterApproval } from './pilot.mjs';
import { protocol } from './a2a.mjs';

export const numbers=['15','12','11','13','14','16'];
export function identity(req,url,b,defaultRole='requester') {
  function field(k,fallback) {
    const values=[...url.searchParams.getAll(k),req.headers['x-'+k],b[k]].filter(x=>x!==undefined);
    permit(new Set(values).size<=1 && values.every(x=>typeof x==='string'));
    return values[0] ?? fallback;
  }
  const role=field('role',defaultRole);
  permit(['requester','helper','steward'].includes(role));
  const actor=field('actor',role==='helper'?'p02':role==='steward'?'steward':'p01');
  permit(/^p(0[1-9]|1\d|2[0-4])$/.test(actor) || (role==='steward' && actor==='steward'));
  return {role,actor};
}
export function stats(s) {
  return {students:s.students.length,orders:s.orders.length,history:s.history.length,totalOrders:s.orders.length+s.history.length,
    completed:s.orders.filter(o=>o.status==='COMPLETED').length,clusters:s.clusters.length,revision:s.revision};
}
export function view(s,auth) {
  const {role,actor}=auth;
  const p=role==='steward'?null:student(s,actor);
  const me=p?{...publicProfile(p),expression:p.expression,account:p.account,windows:p.windows,autoThreshold:p.autoThreshold,
    ...pilotPolicy(p,role),meanStars:p.meanStars,completed:p.completed,resolved:p.resolved,scope,formula,
    ...(role==='requester'?{building:p.building,policy:p.policy}: {})}:null;
  const orders=s.orders.map(o=>orderView(o,auth)).filter(Boolean);
  const data={ok:true,revision:s.revision,role,actor,stats:stats(s),me,students:s.students.map(publicProfile),orders};
  if (role==='steward') {
    data.freezeLog=s.freezeLog;
    data.students.forEach((p,i)=>{p.frozen=Boolean(s.students[i].frozen);});
  } else me.frozen=Boolean(p.frozen);
  if (role==='helper') {
    data.approvals=s.approvals.filter(a=>a.from===actor).map(({id,action,status,display,orderId,ownerId})=>({id,action,status,display,orderId,ownerId}));
    return data;
  }
  return {...data,limits:s.limits,approvals:s.approvals.filter(a=>role==='steward'||a.ownerId===actor),...audit(s,auth)};
}
function canReadDiary(auth,o) {
  permit(participant(auth,o) || auth.role==='steward');
}
export function get(s,auth,path) {
  if (path==='state') return view(s,auth);
  if (path==='protocol') return protocol;
  if (path==='escrow/ledger') return ledger(s,auth);
  if (path==='credit/overview') return overview(s,auth);
  const m=/^orders\/([\w-]+)\/diary(\/card\.svg)?$/.exec(path);
  if (m) {
    const o=findOrder(s,m[1]);
    canReadDiary(auth,o);
    return m[2]?card(o,auth.role==='helper'?'helper':'requester'):diary(o);
  }
  check(false,'未找到接口',404);
}

async function generic(s,auth,b) {
  const scenario=safe(b.scenario,80);
  const input=b.input ?? {};
  const context=b.context ?? {};
  const ref=b.orderId ?? context.orderId;
  let number=numbers.includes(String(ref))?String(ref):null;
  const o=!number && ref?findOrder(s,ref):null;
  if (o) canReadDiary(auth,o);
  number ??= /隐私|privacy|套话/i.test(scenario)?'12':/日记|diary|纪实/i.test(scenario)?'16':/信用|刷分|credit/i.test(scenario)?'14':
    /争议|仲裁|escrow|dispute/i.test(scenario)?'13':/匹配|match/i.test(scenario)?'15':'11';
  const raw=typeof input==='string'?input:input.text ?? input.draft ?? input.reason ?? '';
  const text=string(raw || scenario,1000);
  let local,hard=false,allowed;
  if (number==='12') {
    local=classify(text);
    hard=local.decision!=='AUTO_ALLOW';
    allowed=['AUTO_BLOCK','ESCALATE_OWNER','AUTO_ALLOW'];
  } else if (number==='16') {
    const d=o?diary(o):{verified:false,status:'没有关联的签收记录',facts:{},requester:{text:''},price:'',balance:''};
    local=verifyReason(d,text);
    if (!o && local.decision==='VERIFIED') local=verdict('NEEDS_RECORD','请关联真实互助单',.99,['缺少履约记录'],[],'提供互助单编号',true);
    hard=local.decision!=='VERIFIED';
  } else if (unsafe(text)) {
    local=verdict('AUTO_BLOCK','不接受敏感内容',1,['越过校园互助边界'],['restricted'],'删除敏感信息');
    hard=true;
  } else if (number==='13') {
    local=o?.deal?disputeReason(o,text):verdict('HOLD','保持冻结，等待核对',.9,['未关联已商定的互助单','缺少独立签收凭据'],['missing_record'],'补充证据',true);
  } else if (number==='14') {
    const c=s.clusters.find(c=>c.id===input.clusterId);
    local=c?clusterReason(c,input.appeal ?? text):verdict('REVIEW_GRAPH','按互助关系图复核',.9,
      [`${records(s).length} 条结果记录`,`${s.clusters.length} 组待关注互评`],[],'按集群核实申诉');
  } else {
    const budget=o?.task.budget ?? input.budget ?? input.points ?? context.budget;
    const illegal=budget!==undefined && (!Number.isInteger(budget) || budget<1 || budget>s.limits.singleLimit);
    const count=o?o.rounds.at(-1).candidates.filter(x=>x.eligible).length:0;
    const fixed=(o?.task.mode ?? input.mode)==='fixed';
    local=verdict(illegal?'AUTO_BLOCK':count?'ASK_HELPER':'REQUEST_DETAILS',
      illegal?'积分越界':count?'征询接单同学':'需要补全任务卡',illegal?1:count ? 0.91 : 0.80,
      [illegal?'超出积分限制':budget?'预算已给出':'缺少预算',fixed?'固定愿付':'比较预算内报价',o?`${count} 位候选符合预设`:'未关联轮次'],
      illegal?['cap']:[],'仅在双方委托范围内执行',!illegal);
    hard=illegal;
  }
  const result=await judge(s,auth,number,scenario,input,context,local,{hard,allowed});
  if (auth.role==='helper') return {...result,reasoning:'仅返回校园互助判断',evidence:[],risk_flags:[],suggested_action:'通过站内流程继续'};
  return result;
}
async function adjudicate(s,auth,clusterId,b,preview=false) {
  const c=s.clusters.find(x=>x.id===clusterId);
  check(c,'未找到异常组',404);
  permit(auth.role==='steward');
  if(!preview&&auth.bound)check(b.previewId&&b.confirmed===true,'请先核对异常证据，再由本人确认仲裁',409);
  if(!preview && b.previewId){
    const draft=s.judgments.find(x=>x.result.id===b.previewId && x.review?.id===clusterId && x.actor===auth.actor);
    check(draft && !draft.used && draft.review.orders===JSON.stringify(c.orderIds) && draft.review.status===c.status,'异常记录已更新，请重新核对',409);
    if(auth.bound)check(draft.review.appeal===(b.appeal?safe(b.appeal,300):'')&&draft.review.staff===auth.staffId,'申诉已变更，请重新获取建议',409);
    check(b.confirmed===true&&['CONFIRM_ISOLATION','UPHOLD_APPEAL'].includes(b.decision),'请由管家确认仲裁意见');
    draft.used=true;
    const {result}=draft;
    draft.effect={type:'cluster',clusterId,count:c.orderIds.length};
    const record=override(s,auth,{judgmentId:result.id,decision:b.decision,reason:b.reason||'管家确认仲裁意见'});
    return {cluster:{id:c.id,status:c.status},judgment:result,override:record};
  }
  const appeal=b.appeal || b.appealText ? safe(b.appeal ?? b.appealText,300):'';
  const local=clusterReason(c,appeal);
  const judgment=await judge(s,auth,'14','异常互评及申诉仲裁',{type:c.type,count:c.edges.length,appeal},
    {nodes:c.nodes.length,short:c.edges.filter(e=>e.duration<=5).length},local,
    {effect:preview?null:{type:'cluster',clusterId,count:c.orderIds.length},allowed:['CONFIRM_ISOLATION','UPHOLD_APPEAL'],executed:!preview});
  if(preview){
    judgment.needs_human_review=true;
    s.judgments.at(-1).review={id:clusterId,appeal,staff:auth.staffId,orders:JSON.stringify(c.orderIds),status:c.status};
    return {cluster:{id:c.id,status:c.status},judgment};
  }
  ruleCluster(s,c,judgment.decision);
  return {cluster:{id:c.id,status:c.status},judgment};
}
export async function mutate(s,auth,route,b) {
  const {role,actor}=auth;
  const me=()=>student(s,actor);
  if (route==='PUT preferences') return preferences(s,auth,b);
  if (route==='POST orders/preview') {
    permit(role==='requester');
    const task=await parseOrder(b,s.limits.singleLimit,true);
    return {task,fit:previewFit(s,actor,task)};
  }
  if (route==='POST orders') {
    permit(role==='requester' && (!b.requesterId || b.requesterId===actor));
    check(!me().frozen,'账号已冻结，暂不能发单',403);
    if(auth.bound)check(b.pilot===true,'请从发单页核对本次授权',409);
    const task=await parseOrder(b,s.limits.singleLimit);
    if (b.pilot!==undefined) check(typeof b.pilot==='boolean','请核对委托模式');
    if (b.pilot) check(b.freezeConfirmed===true && b.budget===task.budget,'冻结积分须本人确认');
    // 只有未移交手机的同屏演示者可以预选搭档。真实账号不能强制指派接单人。
    if(b.previewHelper!==undefined){
      permit(auth.previewController && !s.relay?.devices?.helper && b.previewHelper!==actor);
      student(s,b.previewHelper);
    }
    const o=create(s,actor,task,undefined,b.previewHelper);
    if (b.pilot) startPilot(s,o,b);
    return {order:orderView(o,auth)};
  }
  if (route==='POST match/benchmark') {
    permit(role!=='helper');
    return benchmark(s,role==='requester'?actor:'p01');
  }
  if (route==='POST privacy/probe') return probe(s,auth,b);
  if (route==='POST privacy/audit-15') {
    permit(role!=='helper');
    return audit15(s,role==='steward'?s.students[0]:me());
  }
  if (['PUT privacy/policy','POST privacy/block','PUT persona'].includes(route)) {
    permit(role==='requester');
    if (route==='PUT persona') return setPersona(me(),b);
    return {policy:route==='PUT privacy/policy'?policy(s,me(),b):block(s,me(),b)};
  }
  let m=/^POST privacy\/approvals\/([\w-]+)\/resolve$/.exec(route);
  if (m) {
    permit(role==='requester');
    const approval=resolve(s,auth,m[1],b);
    if(approval.mandate)afterApproval(s,findOrder(s,approval.orderId));
    return {approval};
  }
  if (route==='PUT escrow/limits') {
    permit(role==='steward');
    return {limits:limits(s,b)};
  }
  if (route==='POST ai/judge') return generic(s,auth,b);
  if (route==='POST ai/override') {
    if(auth.bound&&s.judgments.some(j=>j.result.id===(b.judgmentId??b.id)&&j.effect)){
      permit(role==='steward');
      check(b.confirmed===true,'请管家本人核对裁决',409);
      check(!s.judgments.find(j=>j.result.id===(b.judgmentId??b.id))?.effect,'请从对应的复核页确认',409);
    }
    return {override:override(s,auth,b)};
  }
  m=/^POST credit\/clusters\/([\w-]+)\/adjudicate$/.exec(route);
  if (m) return adjudicate(s,auth,m[1],b);
  m=/^POST credit\/clusters\/([\w-]+)\/preview$/.exec(route);
  if (m) return adjudicate(s,auth,m[1],b,true);
  m=/^POST orders\/([\w-]+)\/(.+)$/.exec(route);
  if (m) {
    const o=findOrder(s,m[1]);
    if (m[2]==='diary/verify') {
      canReadDiary(auth,o);
      return verify(s,o,auth,b);
    }
    if (o.pilot && pilotAction(s,o,auth,m[2],b))return {order:orderView(o,auth)};
    const extra=await command(s,o,auth,m[2],b);
    return {...extra,order:orderView(o,auth)};
  }
  check(false,'未找到操作',404);
}
