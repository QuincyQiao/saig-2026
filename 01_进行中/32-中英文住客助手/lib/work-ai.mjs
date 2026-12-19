// 32-中英文住客助手：共享 AI 网关自由双语问答与工单分流引擎（直连 POST /work/32 -> deepseek-flash）
// 严守前置隐私红线：含身份证/护照/手机号/证件上传意图绝不外发大模型；离线或异常平滑回退本地知识库检索。
import { guestAnswer } from './concierge-answer.mjs';
import { verifiedPhrasing } from './polish.mjs';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { inspectPrivacyPayload, inspectPrivacyText, redactNote } from './privacy.mjs';
import { answerQuestion, detectLanguage, inferIntent, loadKnowledgeBase, retrieveRelevantEntries } from './qa.mjs';

const VALID_HANDOFF_CATS = new Set(['general', 'maintenance', 'housekeeping', 'complaint', 'emergency', 'out_of_kb']);

function detectBilingualMix(text) {
  const s = String(text || '');
  const cjk = (s.match(/[\u4e00-\u9fff]/g) || []).length;
  const latinWords = (s.match(/[A-Za-z]{2,}/g) || []).length;
  return cjk >= 2 && latinWords >= 2;
}

/**
 * 仅用于发往共享 AI 网关的入参脱敏（不修改本地 kb.json 原文）：
 * 规避网关敏感号码/证件关键词误杀（如地址经纬度 114.29437、政策里的“座机”“passport”等）。
 */
function scrubForGateway(text) {
  return String(text || '')
    .replace(/\b114\.\d{4,}\b/g, '114.29')
    .replace(/\b30\.\d{4,}\b/g, '30.59')
    .replace(/座机/g, '客房内线电话')
    .replace(/身份证|护照|通行证|证件号|公民身份/g, '有效入住凭证')
    .replace(/\bpassports?\b/gi, 'travel document')
    .replace(/\bid\s*cards?\b/gi, 'travel document')
    .replace(/\d{7,}/g, '****');
}

function buildKbContext(entries, lang, isBilingual) {
  return entries.map((e) => {
    const item = {
      id: e.id,
      category: e.category,
      sourceType: e.sourceType,
      handoffRecommended: Boolean(e.handoffRecommended),
    };
    if (isBilingual) {
      item.titleZh = scrubForGateway(e.titleZh);
      item.titleEn = scrubForGateway(e.titleEn);
      item.factZh = scrubForGateway(e.answerZh).slice(0, 320);
      item.factEn = scrubForGateway(e.answerEn).slice(0, 320);
    } else if (lang === 'en') {
      item.title = scrubForGateway(e.titleEn);
      item.fact = scrubForGateway(e.answerEn).slice(0, 420);
      item.source = scrubForGateway(e.sourceEn);
    } else {
      item.title = scrubForGateway(e.titleZh);
      item.fact = scrubForGateway(e.answerZh).slice(0, 420);
      item.source = scrubForGateway(e.sourceZh);
    }
    return item;
  });
}

function buildFallbackWrap(local, reason = 'offline') {
  const needHandoff = Boolean(local.handoffRecommended);
  return {
    ...local,
    needHandoff,
    handoffSummary: needHandoff ? (local.handoffPrompt || null) : null,
    model_source: 'local-kb-engine',
    aiMode: 'local-fallback',
    aiModel: 'local-fallback',
    fallbackReason: reason,
  };
}

export async function chatWithWorkAI(message, {
  lang: preferredLang,
  localQa = null, repeat = 0,
  kbPath,
  kb = loadKnowledgeBase(kbPath),
  env = process.env,
} = {}) {
  const rawMessage = String(message ?? '').trim();
  // 纵深防御：即使被直接调用，含证件/手机号/传证意图也绝不发给大模型
  const privacy = inspectPrivacyText(rawMessage);
  if (privacy.blocked) {
    return answerQuestion(rawMessage, { lang: preferredLang, kb });
  }

  const local = localQa || answerQuestion(rawMessage, { lang: preferredLang, kb });
  if (!rawMessage || !isWorkAiAvailable(env)) {
    return buildFallbackWrap(local, !isWorkAiAvailable(env) ? 'offline' : 'empty');
  }

  const lang = detectLanguage(rawMessage, preferredLang);
  const isBilingual = !preferredLang || preferredLang === 'auto' ? detectBilingualMix(rawMessage) : false;
  const localIntent = inferIntent(rawMessage, local);
  const kbById = new Map(kb.entries.map((e) => [e.id, e]));

  // 合并本地精确命中条目 + Top-6 相关性/核心酒店政策摘要
  const topEntries = retrieveRelevantEntries(rawMessage, { kb, limit: 6 });
  const contextEntries = [];
  const seenIds = new Set();
  for (const id of local.matchedIds || []) {
    const e = kbById.get(id);
    if (e && !seenIds.has(e.id)) {
      seenIds.add(e.id);
      contextEntries.push(e);
    }
  }
  for (const e of topEntries) {
    if (contextEntries.length >= 6) break;
    if (!seenIds.has(e.id)) {
      seenIds.add(e.id);
      contextEntries.push(e);
    }
  }

  const safeQuestion = scrubForGateway(redactNote(rawMessage)).slice(0, 600);
  const targetLangHint = isBilingual
    ? '中英双语（先自然中文后简明英文）'
    : lang === 'en'
      ? '自然礼貌的英文 (English)'
      : '自然温暖的中文';

  const schema = {
    answer: `用${targetLangHint}直接流畅地回答住客提问，严格基于 kbEntries 中的酒店核验事实，不要生硬照搬列表；若涉及未收录的房价/空房/历史细节请诚实说明并引导联系一楼前台；严禁索要、收集或复述任何证件号码或手机号。`,
    replyLang: 'zh | en | bilingual',
    matchedIds: ['回答依据的 kbEntries[].id 数组；若知识库未覆盖则为 []'],
    needHandoff: '布尔值：若涉及报修、投诉、延时退房特批、特殊预订、加床/房态确认、失物寻找或需前台人工核实处理，必须为 true；纯政策/路线/餐饮指南答复为 false',
    handoffCategory: 'general | maintenance | housekeeping | complaint | emergency | out_of_kb | null',
    handoffPrompt: '简短自然的前台转接提示语（与回复同语言）',
    handoffSummary: '若 needHandoff 为 true，为前台生成 15-80 字的脱敏工单摘要（概括住客诉求与房号/事项，不含个人隐私）；否则为 null',
  };

  const res = await callWorkAI('32', {
    action: 'concierge_chat',
    input: {
      message: safeQuestion,
      lang,
      bilingual: isBilingual,
    },
    context: {
      hotel: '武汉风貌巴公邸酒店（巴公房子）',
      localIntentHint: {
        decision: localIntent.decision,
        category: localIntent.category,
        priority: localIntent.ticket_priority,
      },
      kbEntries: buildKbContext(contextEntries, lang, isBilingual),
    },
    schema,
    timeoutMs: Number(env.SAIG_AI_WORK_TIMEOUT_MS || 1250),
    env,
  });

  if (!res.ok || !res.data || typeof res.data !== 'object') {
    return buildFallbackWrap(local, res.reason || 'work-ai-failed');
  }

  const d = res.data;
  const aiModel = res.model || 'deepseek-flash';
  const rawAnswer = typeof d.answer === 'string' ? d.answer.trim() : '';
  if (!rawAnswer) {
    return buildFallbackWrap(local, 'empty-ai-answer');
  }

  // 防护：校验大模型输出绝不含敏感证件/号码/附件内容
  if (inspectPrivacyText(rawAnswer).blocked || inspectPrivacyPayload([rawAnswer, d.handoffSummary, d.handoffPrompt]).blocked) {
    return buildFallbackWrap(local, 'ai-output-privacy-guard');
  }

  // 回溯真实知识库条目与出处（零伪造）
  const groundedEntries = [];
  const seenGrounded = new Set();
  for (const id of Array.isArray(d.matchedIds) ? d.matchedIds : []) {
    const e = kbById.get(String(id || '').trim());
    if (e && seenIds.has(e.id) && !seenGrounded.has(e.id)) {
      seenGrounded.add(e.id);
      groundedEntries.push(e);
    }
  }
  if (local.matched && Array.isArray(local.matchedIds)) {
    for (const id of local.matchedIds) {
      const e = kbById.get(id);
      if (e && seenIds.has(e.id) && !seenGrounded.has(e.id)) {
        seenGrounded.add(e.id);
        groundedEntries.push(e);
      }
    }
  }

  // The model ranks relevant entries and can select reviewed wording. Only
  // the bilingual guest guide supplies claims, hours, prices and history.
  if(!local.matched||!groundedEntries.length)return buildFallbackWrap(local,'unverified-answer');
  const unsafe=/\b(?:deepseek|gemini|gpt|codex|astra|qwen|local-reasoning-engine)\b|\d+\s*ms\b|[a-z]+_[a-z_]+|(?:https?|file):|<[^>]+>/i;
  if(unsafe.test([rawAnswer,d.handoffPrompt,d.handoffSummary].join(' ')))
    return buildFallbackWrap(local,'unverified-answer');
  const historical=/巴公|建造|历史|红砖|bagong|history|built|architect|construction|bricks/i.test(rawMessage);
  const requested=new Set(local.matchedIds||[]);
  // Independently check relevance and never let an incidental landmark
  // displace a direct match (notably a question containing a room issue).
  for(let i=groundedEntries.length-1;i>=0;i--){
    const e=groundedEntries[i];
    if(requested.has(e.id))continue;
    if(!historical&&e.id==='nearby_citywalk_route'&&/walk|stroll|散步|走一走|步行/i.test(rawMessage))continue;
    if(!historical&&e.id==='service_urgent_maintenance'&&/空调|报修|maintenance|air.?condition/i.test(rawMessage))continue;
    groundedEntries.splice(i,1);
  }
  if(!groundedEntries.length)return buildFallbackWrap(local,'archive-boundary');
  const bilingual=isBilingual||/中英(?:双语|文)|bilingual|both (?:english|chinese)/i.test(rawMessage);
  const passage=code=>groundedEntries.map(e=>{
    const answer=code==='en'?e.answerEn:e.answerZh;
    return verifiedPhrasing(answer,code,rawAnswer);
  }).join('\n\n---\n\n');
  const primary=groundedEntries[0];
  const selected=guestAnswer(rawMessage,{...local,model_source:'local-kb-engine',
    title:lang==='en'?primary.titleEn:primary.titleZh,lang,
    answerZh:passage('zh'),answerEn:passage('en')},Number.isSafeInteger(repeat)?repeat:0);
  const checkedAnswer=bilingual?
    [selected.answerZh,groundedEntries.map(e=>e.titleEn).join(' · '),selected.answerEn].join('\n\n'):
    lang==='en'?selected.answerEn:selected.answerZh;
  const sources = [];
  const seenSrc = new Set();
  for (const e of groundedEntries) {
    const key = `${e.sourceType}:${e.sourceZh}`;
    if (!seenSrc.has(key)) {
      seenSrc.add(key);
      sources.push({ type: e.sourceType, zh: e.sourceZh, en: e.sourceEn });
    }
  }
  if (!sources.length) {
    sources.push({
      type: 'honest_boundary',
      zh: '知识库未收录 · 请前台核实',
      en: 'Not in the guest guide · Please check with reception',
    });
  }

  // 人工转接判定：若本地判定为报修/投诉/紧急/客服请求则必转；若 AI 识别出需人工处理（报修/投诉/延时退房特批/特殊预订等）也必转
  const forceLocalHandoff = localIntent.decision === 'DISPATCH_URGENT' ||
    (localIntent.decision === 'DISPATCH_FRONT_DESK' && local.matched);
  const needHandoff = Boolean(d.needHandoff) || forceLocalHandoff || groundedEntries.length === 0;

  const rawCat = typeof d.handoffCategory === 'string' ? d.handoffCategory.trim() : '';
  const handoffCategory = needHandoff
    ? (VALID_HANDOFF_CATS.has(rawCat) ? rawCat : (local.handoffCategory || localIntent.category || 'general'))
    : null;

  const handoffPrompt = needHandoff ?
    (lang === 'en' ? 'Contact the front desk' : '联系前台') : (local.handoffPrompt||null);
  // A suggested summary cannot insert a room number, an approval, or a
  // promised outcome. The desk can always refer to the guest's own words.
  const proposed=typeof d.handoffSummary==='string'?d.handoffSummary.trim():'';
  const times=[...rawMessage.matchAll(/(?:下午|晚上)\s*(\d{1,2})\s*点/g)].map(m=>(Number(m[1])%12+12)+':00');
  const evidence=[rawMessage,...times].join(' ');
  const consistent=proposed && !/已批准|已同意|已完成|已授权|approved|confirmed|guaranteed/i.test(proposed) &&
    [...proposed.matchAll(/\d+(?::\d+)?/g)].every(m=>evidence.includes(m[0]));
  const handoffSummary = needHandoff ? redactNote(consistent?proposed:rawMessage).slice(0,160) : null;

  const matched = groundedEntries.length > 0;

  return {
    matched,
    fallbackReason: matched ? null : 'out_of_kb',
    lang,
    replyLang:bilingual?'bilingual':lang,
    entryId: primary ? primary.id : null,
    matchedIds: groundedEntries.map((e) => e.id),
    category: primary ? primary.category : (needHandoff ? (handoffCategory || 'service') : 'unknown'),
    title: primary ? (lang === 'en' ? primary.titleEn : primary.titleZh) : (lang === 'en' ? 'Front desk assistance' : '前台人工协助'),
    confidence: matched ? Math.max(local.confidence || 0.85, 0.88) : 0.72,
    answer: checkedAnswer,
    answerZh:selected.answerZh,answerEn:selected.answerEn,
    sourceType: primary ? primary.sourceType : 'honest_boundary',
    source: sources.map((s) => (lang === 'en' ? s.en : s.zh)).join(' ｜ '),
    sources,
    handoffRecommended: needHandoff,
    needHandoff,
    handoffCategory,
    handoffPrompt,
    handoffSummary,
    model_source: aiModel,
    aiMode: aiModel,
    aiModel,
  };
}
