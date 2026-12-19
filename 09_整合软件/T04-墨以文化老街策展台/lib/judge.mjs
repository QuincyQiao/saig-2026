import { check, find, id, now, publicText } from './common.mjs';
import { judgeWithAI } from './ai-judge-client.mjs';
import { verified } from './heritage.mjs';
import { designRisks } from './design-rules.mjs';
import { products } from './craft.mjs';
import { scanCopyrightRedlines } from './image.mjs';
import { eventScope } from './events.mjs';

const jobs={
  heritage:['23','建筑定位与史实证据边界'],
  craft:['22','主题适配、版权和印刷规格'],
  compliance:['25','原字节证据、显隐标识和版权风险'],
  event:['24','活动容量、场地冲突与本活动用途限制']
};
export function audit(db,entry) {
  const record={...entry,audit_id:id('audit'),at:now()};
  db.append('audits',record);
  db.change('judge_updated',{audit_id:record.audit_id,stage:record.stage});
  return record;
}
function factors(db,stage,input) {
  const evidence=[],flags=[],facts={};
  let hard=false;
  function risk(flag,block=true) {flags.push(flag);hard||=block;}
  if(stage==='heritage'){
    const answer=verified(input,db.buildings);
    facts.intents=answer.intents||[];
    facts.matches=answer.matchedBuildings.map(b=>b.id);
    evidence.push(`匹配 ${facts.matches.length} 处，${answer.sources.length} 条出处`,
      ...answer.sources.slice(0,4).map(s=>s.label));
    if(answer.unverified)risk(answer.guardReason||'unverified');
  } else if(stage==='craft'){
    const p=input.craftProjectId?find(db.data.projects,input.craftProjectId):input;
    const site=db.buildings.find(b=>b.id===p.buildingId);
    const spec=products.find(s=>s.id===(input.product||'postcard'));
    for(const r of designRisks(input))risk(r);
    if(p.buildingId&&!site)risk('unknown_building');
    if(!site&&!p.theme)risk('missing_theme',false);
    if(!spec||['widthMm','heightMm','bleedMm'].some(k=>input[k]!=null&&Number(input[k])!==spec[k]))risk('print_size');
    facts.hasTheme=Boolean(p.theme||site);facts.spec=spec;
    evidence.push(site?site.motif.name:'自由主题，使用原创几何图形',spec?`${spec.widthMm}×${spec.heightMm} mm，出血 ${spec.bleedMm} mm`:'载体不在工艺库','强制显式 AI 标识');
  } else if(stage==='compliance'){
    const key=input.assetId??input.inspectionId??input.ledgerId;
    const data=key?find(db.data.ledger,key):input;
    if(!key)risk('missing_vault_evidence',false);
    evidence.push(key?data.sha256:'仅依据声明，尚无原件',`显式 ${data.visible===true}，隐式 ${data.implicit===true}，七字段 ${data.complete===true}`);
    if(key&&data.code==='HIGH_RISK_BLOCKED')risk('copyright');
    if(data.code==='LABEL_REQUIRED'||!data.complete&&(data.visible||data.implicit))risk('label_required');
    for(const hit of scanCopyrightRedlines(JSON.stringify(input)))risk(hit.flag);
    if(key&&(!data.meta.source||!data.meta.license||data.visible===null))risk('manual_review',false);
    facts.code=key?data.code:'UNVERIFIED';
  } else {
    const a=input.activityId?find(db.data.activities,input.activityId):input;
    try {eventScope(input,input.activityId);}catch{risk('purpose_violation');}
    const count=input.activityId?db.registrations(a.id).registrations.length:0;
    const cap=Number(a.capacity??24);
    const date=a.dateText??a.date??a.startAt;
    if(!Number.isInteger(cap)||cap>200||cap<Math.max(count,1)||cap>Number(input.venueCapacity??200))risk('capacity');
    if(!date||!a.location||!a.title||date==='时间待定')risk('missing_event_detail',false);
    if(db.data.activities.some(x=>x.id!==a.id&&x.location===a.location&&x.dateText===date))risk('venue_conflict');
    if(!Array.isArray(a.approvedAssetIds??[])||(a.approvedAssetIds??[]).some(k=>!db.data.ledger.some(r=>r.id===k&&r.approvedForEvent)))risk('asset_unapproved');
    if(/未成年|儿童|亲子/.test(a.audience??'')&&/酒吧|深夜|成人专场/.test(String(a.title)+a.location))risk('audience_conflict');
    facts.hasTitle=Boolean(a.title);facts.capacity=Number.isInteger(cap)?cap:null;facts.enrolled=count;
    evidence.push(`报名 ${count} / 限额 ${cap}`,flags.includes('venue_conflict')?'场地时间重复':'核对现有场次','仅限本活动使用报名信息');
  }
  const review=flags.length>0;
  const local={decision:hard?'AUTO_BLOCK':review?'REVIEW':'AUTO_ALLOW',
    verdict_label:hard?'已拦截':review?'请人工复核':'自动通过',
    reasoning:review?flags.join('、'):evidence.join('；'),confidence:hard?.99:review?.64:Math.min(.97,.8+evidence.length*.04),
    evidence,risk_flags:flags,suggested_action:review?'核对证据并修正风险后重新提交':'保留依据并继续下一环节',
    auto_executed:!review||hard,needs_human_review:review,hard_override:hard};
  return {local,facts};
}
export async function judge(db,body) {
  const {stage}=body;
  check(Object.hasOwn(jobs,stage),'未知环节');
  const input=body.input??body;
  check(input&&typeof input==='object'&&!Array.isArray(input));
  const [orderId,scenario]=jobs[stage];
  const {local,facts}=factors(db,stage,input);
  const custom=stage==='heritage'&&facts.matches.some(id=>db.buildings.find(b=>b.id===id)?.custom);
  const response=await judgeWithAI({orderId,scenario,input:facts,
    context:{decision:local.decision,risk_flags:local.risk_flags,evidence_count:local.evidence.length},
    fallbackJudge:()=>local,skipRemote:custom||!process.env.SAIG_AI_SOCKET||process.env.SAIG_AI_OFFLINE==='true'});
  // Keep local evidence and UI wording even if a remote reply includes invented
  // text. A review recommendation has no authority over the underlying action.
  const {model_source,latency_ms}=response;
  const restrictive=['AUTO_BLOCK','REVIEW'].includes(response.decision);
  const needs_human_review=local.needs_human_review||response.needs_human_review||restrictive;
  const decision=local.hard_override?'AUTO_BLOCK':needs_human_review?'REVIEW':
    response.decision==='ALLOW_WITH_GUIDE'?'ALLOW_WITH_GUIDE':local.decision;
  const review=needs_human_review&&!local.needs_human_review;
  return audit(db,{ok:true,stage,type:'judge',...local,decision,needs_human_review,
    ...(review?{verdict_label:'请人工复核',risk_flags:[...local.risk_flags,'manual_review'],
      suggested_action:'请对照原始记录再次核对'}:{}),
    auto_executed:local.hard_override||!needs_human_review,model_source,latency_ms});
}
export function override(db,key,body) {
  const original=db.data.audits.find(r=>r.audit_id===key&&r.type==='judge');
  check(original,'无此裁决',404);
  const decision=publicText(body.decision??body.newDecision,64,true);
  if (/BLOCK|REJECT|DENY|STOP/i.test(original.decision)) {
    check(/^(?:(?:AUTO|MANUAL|HUMAN)_)?(?:REVIEW|HOLD|BLOCK|REJECT|DENY|STOP)$/i.test(decision),
      '拦截记录只能保留或转交复核，请修正风险后重新提交。',403);
  }
  return audit(db,{type:'override',stage:original.stage,original_audit_id:key,original_decision:original.decision,
    decision,reason:publicText(body.reason??'人工复核',240,true),actor:'curator'});
}
