import { judgeWithAI } from './ai-judge-client.mjs';
import { check, id, now, unsafe, string, pick, safe, permit, findOrder } from './common.mjs';
import { split } from './escrow.mjs';

export function verdict(decision,verdict_label,confidence,evidence,risk_flags=[],suggested_action='记录判断',needs_human_review=false) {
  return {decision,verdict_label,confidence,reasoning:evidence.map(x=>x.replace(/。$/,'')).join('。'),evidence,risk_flags,
    suggested_action,auto_executed:false,needs_human_review};
}
function clean(x,depth=0) {
  if (depth>4) return null;
  if (typeof x==='string') return unsafe(x) ? '已隐去' : x.slice(0,500);
  if (Array.isArray(x)) return x.slice(0,12).map(y=>clean(y,depth+1));
  if (x && typeof x==='object') return Object.fromEntries(Object.entries(x).filter(([k])=>
    /^[\p{L}0-9_-]{1,40}$/u.test(k) && !/system|model|prompt|secret|key|token|phone|room|private|password|身份|手机|门牌|密钥/i.test(k)).slice(0,24).map(([k,v])=>[k,clean(v,depth+1)]));
  return x;
}
// 只有领域命令能传入 effect。通用判断永不直接改变余额、审批或交付事实。
export async function judge(s,auth,number,scenario,input,context,local,{allowed,hard=false,effect=null,executed=false,privateAudit=false}={}) {
  const started=Date.now();
  const r=await judgeWithAI({orderId:number,scenario,input:clean(input),context:clean({...context,allowed}),
    fallbackJudge:()=>local,skipRemote:hard || !process.env.SAIG_AI_SOCKET || process.env.SAIG_AI_OFFLINE==='true',timeoutMs:3500});
  const fields=['decision','verdict_label','reasoning','suggested_action','confidence','evidence','risk_flags','needs_human_review'];
  const valid=!hard && r.model_source!=='local-reasoning-engine' && (!allowed || allowed.includes(r.decision)) &&
    /^[A-Z][A-Z0-9_]{1,63}$/.test(r.decision) && fields.every(k=>[r[k]].flat().every(v=>typeof v!=='string' || (!unsafe(v) && v.length<500)));
  const result=Object.fromEntries(fields.map(k=>[k,(valid?r:local)[k]]));
  Object.assign(result,{ok:true,id:id('J'),orderId:number,scenario,at:now(),auto_executed:executed,
    model_source:valid?'deepseek-flash':'local-reasoning-engine',latency_ms:Date.now()-started});
  s.judgments.push({result,actor:auth.actor,role:auth.role,effect,privateAudit});
  return result;
}
export function disputeReason(o,text) {
  const report=Boolean(o.reportedAt);
  const missing=/未收到|没收到|失联|未履约|未送达|爽约|未取|取消/.test(text);
  const proof=/已签收|确认收到|确认收货|收货凭证|对方承认收到/.test(text);
  const partial=/部分|洒|漏|损|折半|一半|迟到|超时|延误/.test(text);
  const code=partial || (missing && proof) || (report && !proof && !missing)?'SPLIT':report && proof?'RELEASE':'REFUND';
  const evidence=[report?'存在交付回报，尚无主人确认':'无交付回报',partial?'存在部分履约或延误陈述':missing?'存在未履约陈述':proof?'提交了签收说明':'缺少独立收货凭据',`担保 ${o.deal.points} 积分`];
  return verdict(code,{REFUND:'建议全退',RELEASE:'建议全放',SPLIT:'建议按比例分账'}[code],
    proof && report && !missing ? 0.91 : 0.76,evidence,['disputed'],'保持冻结，按双方证据复核分账',true);
}
export function clusterReason(c,text) {
  const flash=c.edges.filter(e=>e.duration<=5).length;
  const plausible=/活动|社团|志愿|搬运|集中|比赛/.test(text) && /凭证|名单|签到|证明|核实|记录/.test(text) && !/买星|互刷|刷分|返现/.test(text);
  return verdict(plausible?'UPHOLD_APPEAL':'CONFIRM_ISOLATION',plausible?'采信申诉，恢复计分':'隔离异常互评',
    plausible?0.81:Math.min(.98,.75+c.edges.length*.015+flash*.01),
    [`${c.type} 涉及 ${c.nodes.length} 人、${c.edges.length} 笔互给五星`,`其中 ${flash} 笔快速完成`,plausible?'申诉说明含活动及佐证线索':'未提供充分的活动佐证线索'],
    plausible?[]:[c.type],plausible?'恢复星级权重':'暂停计星，保留申诉入口');
}
export function ruleCluster(s,c,decision) {
  const status=decision==='UPHOLD_APPEAL'?'released':'isolated';
  s.rulings[c.id]={status,orderIds:c.orderIds};
  c.status=status;
}
export function audit(s,auth) {
  const entries=s.judgments.filter(j=>auth.role==='steward' || (!j.privateAudit && auth.role!=='helper' && j.actor===auth.actor && j.role===auth.role));
  const ids=new Set(entries.map(j=>j.result.id));
  return {judgments:entries.slice(-60).map(j=>j.result),overrides:s.overrides.filter(x=>ids.has(x.judgmentId)).slice(-60)};
}
export function override(s,auth,b) {
  permit(auth.role!=='helper');
  const j=s.judgments.find(x=>x.result.id===(b.judgmentId ?? b.id));
  check(j,'未找到裁决',404);
  const e=j.effect;
  const decision=string(b.decision,64);
  check(/^[A-Z][A-Z0-9_]*$/.test(decision),'请输入大写裁决码');
  let ratio;
  if (e?.type==='dispute') {
    const o=findOrder(s,e.orderId);
    const dispute=s.disputes.find(d=>d.id===j.result.id);
    check(o.dispute?.judgmentId===j.result.id && dispute && !dispute.final,'该争议已关闭',409);
    permit(auth.role==='steward');
    pick(decision,['SPLIT','RELEASE','REFUND']);
    ratio=decision==='SPLIT'?b.ratio ?? 0.5:decision==='RELEASE'?1:0;
    split(s,o,ratio);
    if(auth.bound){
      dispute.final=true;
      o.dispute.note=dispute.note=safe(b.reason||'本人复核',160);
    }
    Object.assign(dispute,{status:'resolved',resolution:decision.toLowerCase(),resolvedAt:now(),resolvedBy:auth.staffId ?? auth.actor});
  } else if (e?.type==='cluster') {
    permit(auth.role==='steward' || (auth.actor===j.actor && auth.role===j.role));
    const c=s.clusters.find(x=>x.id===e.clusterId);
    check(c && c.orderIds.length===e.count && s.judgments.findLast(x=>x.effect?.clusterId===c.id)===j,'集群已变化，请重新裁决',409);
    ruleCluster(s,c,pick(decision,['CONFIRM_ISOLATION','UPHOLD_APPEAL']));
  } else permit(auth.role==='steward' || (auth.actor===j.actor && auth.role===j.role && !j.privateAudit));
  const item={id:id('V'),judgmentId:j.result.id,at:now(),actor:auth.actor,role:auth.role,decision,
    previous:s.overrides.findLast(x=>x.judgmentId===j.result.id)?.decision ?? j.result.decision,
    reason:b.reason?safe(b.reason,160):'人工复核',ratio:ratio ?? null};
  s.overrides.push(item);
  return item;
}
