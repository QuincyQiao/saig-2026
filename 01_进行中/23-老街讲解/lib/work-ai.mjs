// 模型选择档案条目及重点句。所有展签、史实和追问均从本地双语原文提取。
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { getBuildings, getBuildingById, loadArchive } from './qa.mjs';
import { guideQuery, narrate } from './narration.mjs';

function scrubGatewaySensitive(str) {
  // 防止史料标签中的文号/长数字误触发网关敏感号码拦截（真实返回给前端的出处对象仍原样取自本地档案）
  return String(str || '').replace(/\d{7,}/g, (m) => `${m.slice(0, 4)}…`);
}

function buildCompactArchive(lang) {
  const en = lang === 'en';
  return getBuildings().map((b) => {
    const nullMsg = en ? 'Not specified in verified archive' : '未在核验资料中写明';
    return {
      id: b.id,
      name: en ? b.name.en : b.name.zh,
      altName: en ? b.name.zh : b.name.en,
      category: b.category,
      year: en ? b.year.en : b.year.zh,
      address: en ? b.address.en : b.address.zh,
      price: b.price?.raw === null ? nullMsg : (en ? b.price.en : b.price.zh),
      hours: b.hours?.raw === null ? nullMsg : (en ? b.hours.en : b.hours.zh),
      summary: scrubGatewaySensitive(en ? b.summary.en : b.summary.zh),
      builder: b.builder ? `${en ? b.builder.en : b.builder.zh} [${b.builder.ref}]` : null,
      architect: b.architect ? `${en ? b.architect.en : b.architect.zh} [${b.architect.ref}]` : null,
      metro: b.metro ? `${en ? b.metro.en : b.metro.zh} [${b.metro.ref}]` : null,
      duration: b.duration ? (en ? b.duration.en : b.duration.zh) : null,
      nearby: (b.nearby || []).map((n) => {
        const nb = getBuildingById(n.id);
        return nb ? `${en ? nb.name.en : nb.name.zh}(~${n.distanceM}m)` : n.id;
      }),
      sources: (b.sources || []).map((s) => ({
        id: s.id,
        page: s.page || null,
        fact: scrubGatewaySensitive(en ? s.factSummaryEn : s.factSummary)
      }))
    };
  });
}

export async function askHeritageWithWorkAI({question='',lang,buildingId,repeat,env=process.env}={}) {
  const raw=typeof question==='string'?question.trim():'';
  const input={question:raw,lang,buildingId,repeat};
  const local=guideQuery(input);
  const offline=reason=>{
    const result=narrate(local,input);
    return {...result,citations:result.sources,model_source:'local-archive-engine',
      aiMode:'local-fallback',aiModel:'local-fallback',fallbackReason:reason};
  };
  if(!raw || raw.length>240 || /[\u200b-\u200f\u202a-\u202e]/u.test(raw))return offline('invalid-input');
  if(!isWorkAiAvailable(env))return offline('offline');
  if(local.unverified){
    if(local.lang==='zh')local.answer='暂无确切资料。当前史料库未收录该信息，暂不编造。';
    return offline('not_in_verified_archive');
  }
  const archive=loadArchive();
  const compact=buildCompactArchive(local.lang);
  const res=await callWorkAI('23',{
    action:'heritage_qa',
    input:{question:scrubGatewaySensitive(raw.replace(/[^\s]+@[^\s]+/gu,'…')),lang:local.lang,currentBuildingId:buildingId||null,
      focusedBuildingIds:local.matchedBuildings.map(b=>b.id)},
    context:{sourceDocument:archive.meta.sourceDocument,checkedAt:archive.meta.checkedAt,
      buildingCount:compact.length,archive:compact,followUps:local.followUps},
    schema:{unverified:'资料未记载则为 true，切勿猜测',sourceIds:['仅排序已提供的引文编号，最相关的排在最前'],
      highlight:'本次单栋讲解的 summary 重点句序号，从0开始；无合适句子省略',followUps:['按相关性排列已有追问，不添加新的追问']},
    timeoutMs:1250,env
  });
  const d=res?.data;
  if(!res?.ok || !d || d.unverified || !Array.isArray(d.sourceIds) || !local.sources.some(s=>d.sourceIds.includes(s.id))){
    return offline(res?.reason||'no-grounded-sources');
  }
  const result=narrate(local,input,d);
  const model=res.model||'deepseek-flash';
  return {...result,citations:result.sources,model_source:model,aiMode:model,aiModel:model};
}
