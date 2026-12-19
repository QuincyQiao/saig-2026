// 18-语音记账与备料：共享 AI 网关业务推理封装（直连 POST /work/18 -> deepseek-flash，离线平滑回退本地引擎）
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import {verifyVoiceProposal,voiceWorkSpec} from './spoken-ledger.mjs';
import { MENU_ITEMS, INGREDIENTS } from './catalog.mjs';
import { checkCompliancePayload } from './compliance.mjs';
import { parseVoiceUtterance } from './voice-parser.mjs';


function systemCopy(value) {
  return /(?:deep\s*seek|gemini|gpt[-_ .\d]*|astra|qwen|kimi|\bglm\b|chatgpt|claude|openai|doubao|模型(?:名称|代号|编号)|推理引擎|\b[A-Z]+(?:_[A-Z0-9]+)+\b|\b[0-9a-f]{48,}\b|sha[- ]?256|\b\d+(?:\.\d+)?\s*ms\b|\d+\s*毫秒)/iu.test(String(value || '').normalize('NFKC'));
}

export async function parseVoiceWithWorkAI(rawTranscript,options={}) {
  const {env=process.env,work=callWorkAI}=options;
  const transcript=String(rawTranscript||'').trim();
  const local=parseVoiceUtterance(transcript,options);
  const fallback=reason=>({...local,aiMode:'local-fallback',aiModel:'local-fallback',fallbackReason:reason});
  if(!transcript || (work===callWorkAI&&!isWorkAiAvailable(env)) || options.previousTranscript ||
      /(?:\d[ -]*){7,}|联系人|电话|地址|我叫|微信|住在|订单号|身份证|银行卡|@|扫码/.test(transcript) ||
      (local.ok && !local.corrections.length && local.items.length===1 && !local.items[0].itemId.startsWith('custom_')))return fallback('local');
  const spec=voiceWorkSpec(transcript,MENU_ITEMS,INGREDIENTS);
  const timeoutMs=Math.max(1,Math.min(1150,Number(env.SAIG_AI_WORK_TIMEOUT_MS)||1150));
  let res,timer;
  try{
    res=await Promise.race([work('18',{...spec,timeoutMs,env}),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})]);
  }catch{return fallback('work-error');}finally{clearTimeout(timer);}
  if(!res?.ok||!res.data||!checkCompliancePayload(res.data).ok||systemCopy(res.data.normalizedTranscript)||
      systemCopy(JSON.stringify(res.data.corrections)))return fallback('invalid-proposal');
  const verified=verifyVoiceProposal(transcript,res.data,MENU_ITEMS,INGREDIENTS,
    text=>parseVoiceUtterance(text,options),local);
  if(!verified)return fallback('unverified-fields');
  const aiModel=res.model||'work';
  return {...verified,transcript,aiNormalized:true,aiMode:aiModel,aiModel};
}

// 模型负责排出需要先复核的食材。需求、库存和补购量只能由账本、配方与盘点计算。
export async function enhancePrepAdviceWithWorkAI(localAdvice, _ledger, {env=process.env,work=callWorkAI}={}) {
  const fallback=reason=>({...localAdvice,aiMode:'local-fallback',aiModel:'local-fallback',fallbackReason:reason});
  if(!localAdvice?.factors?.historyDaysAnalyzed || work===callWorkAI&&!isWorkAiAvailable(env))return fallback('local');
  const baselineRecommendations=localAdvice.recommendations.map(({ingredientId,unit,grossQty,availableQty,recommendedQty,deltaVsWeekdayPct})=>
    ({ingredientId,unit,grossQty,availableQty,recommendedQty,deltaVsWeekdayPct}));
  const timeoutMs=Math.max(1,Math.min(1150,Number(env.SAIG_AI_WORK_TIMEOUT_MS)||1150));
  let timer,res;
  try{
    res=await Promise.race([work('18',{
      action:'prep_advice',input:{targetDate:localAdvice.targetDate,weather:localAdvice.weather.id},
      context:{factors:localAdvice.factors,baselineRecommendations},
      schema:{priorities:['选出最需要盘点的 3 到 5 个 ingredientId，按紧急程度排序，不改数量']},
      timeoutMs,env
    }),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})]);
  }catch{return fallback('work-error');}finally{clearTimeout(timer);}
  const d=res?.data;
  if(!res?.ok||!d||!checkCompliancePayload(d).ok||[d.headline,d.actionPlan].some(systemCopy))return fallback('invalid-proposal');
  const priorities=d.priorities??(Array.isArray(d.adjustments)?d.adjustments.map(row=>row?.ingredientId):[]);
  const byId=new Map(localAdvice.recommendations.map(r=>[r.ingredientId,r]));
  if(!Array.isArray(priorities)||!priorities.length||priorities.length>byId.size||priorities.some(id=>!byId.has(id)))
    return fallback('unverified-fields');
  const order=[...new Set([...priorities,...byId.keys()])].slice(0,Math.max(3,Math.min(5,priorities.length)));
  const actionPlan=order.map(id=>{
    const r=byId.get(id);
    return r.name+'预计用 '+r.grossQty+' '+r.unit+'，'+(r.availableQty==null?'先盘点再采购。':
      '库存 '+r.availableQty+' '+r.unit+'，'+r.purchaseHint+'。');
  });
  const aiModel=res.model||'work';
  return {...localAdvice,headline:'【AI动态备料】'+localAdvice.headline,actionPlan,aiMode:aiModel,aiModel};
}
