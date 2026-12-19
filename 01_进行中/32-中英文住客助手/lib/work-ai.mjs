import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { inspectPrivacyText } from './privacy.mjs';
import { answerQuestion, answerFromEntries, loadKnowledgeBase, retrieveRelevantEntries } from './qa.mjs';
import { resolveGuest } from './guest-session.mjs';
import { guestAnswer } from './concierge-answer.mjs';

// Never pass utterances, room numbers, desk edits or prior messages to the gateway.
// It can order relevant guide records. It cannot compose facts or authorize tickets.
export async function chatWithWorkAI(message, {
  lang, localQa, repeat = 0, kbPath, kb = loadKnowledgeBase(kbPath), env = process.env,
} = {}) {
  const raw = String(message ?? '').trim();
  if (inspectPrivacyText(raw).blocked) return answerQuestion(raw,{lang,kb});
  const local = localQa || resolveGuest(raw,{kb,lang,repeat}).qa;
  const fallback = reason => ({...local, model_source:'local-kb-engine',
    aiMode:'local-fallback', aiModel:'local-fallback', fallbackReason:local.fallbackReason || reason});
  if (!raw || !isWorkAiAvailable(env)) return fallback('offline');
  const ids = local.matchedIds || [];
  if (!ids.length || local.partial || local.transferPreview || local.progress !== undefined) return fallback('local-only');
  const entries = new Map(kb.entries.map(e=>[e.id,e]));
  const safe = entry => entry && entry.sourceType !== 'desk' && entry.id !== 'service_id_policy';
  if (!ids.every(id=>safe(entries.get(id)))) return fallback('local-only');
  const pool = new Set(ids);
  for (const entry of retrieveRelevantEntries(raw,{kb,limit:6})) {
    if (pool.size === 6) break;
    if (safe(entry)) pool.add(entry.id);
  }
  const bilingual = local.replyLang === 'bilingual';
  const title = e => (local.lang==='en' ? e.titleEn : e.titleZh).slice(0,76);
  const kbEntries = [...pool].map(id=>({id,title:title(entries.get(id)), matched:ids.includes(id)}));
  const topics = ids.map(id=>title(entries.get(id)));
  if (ids.includes('service_urgent_maintenance') && /空调|air[ -]?con|\ba\/?c\b/i.test(raw)) topics.push('空调');
  const result = await callWorkAI('32',{
    action:'concierge_chat',
    input:{message:topics.join(' · '),lang:local.lang,bilingual},
    context:{kbEntries},
    schema:{matchedIds:['只排列 matched=true 的条目，紧急服务优先，其次按行程先后。不得遗漏、增补或生成正文。']},
    // 只给多条已核实的指南留出排序时间，单条直答沿用短时限。
    timeoutMs:ids.length===1 ? 400 : Number(env.SAIG_AI_WORK_TIMEOUT_MS || env.SAIG_AI_TIMEOUT_MS || 6500),env,
  }).catch(()=>({ok:false}));
  const order = result.data?.matchedIds;
  if (!result.ok || !Array.isArray(order) || order.length!==ids.length ||
      new Set(order).size!==ids.length || !order.every(id=>ids.includes(id))) return fallback('invalid-selection');
  let qa = local;
  if (order.join()!==ids.join()) {
    const ranked = order.map(id=>entries.get(id));
    const rendered = guestAnswer(raw,answerFromEntries(ranked,local.lang),repeat);
    const {answerZh,answerEn,title,source,sources,sourceType,entryId,category} = rendered;
    const answer = bilingual ? [answerZh, ranked.map(e=>e.titleEn).join(' · '),answerEn].join('\n\n') : rendered.answer;
    qa = {...local,answer,answerZh,answerEn,title,entryId,category,source,sourceType,sources,matchedIds:order};
  }
  const model = result.model || 'gateway';
  return {...qa,model_source:model,aiMode:model,aiModel:model};
}
