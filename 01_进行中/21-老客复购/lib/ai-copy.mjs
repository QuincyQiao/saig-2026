// 只让 /work/21 为占位符组织问候，个人资料和经营事实在店内装配。
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { checkAdAndPromoCompliance } from './ai-judge.mjs';
import {
  assertCanSendMessage,
  validateCopyCompliance
} from '../src/compliance.mjs';
import { memberFacts, renderReminderCopy, sendEligibility } from '../src/domain.mjs';
import { MENU_ITEMS } from '../src/seed.mjs';
import {messageProblem} from './member-facts.mjs';
import { writingPreferences } from '../public/audience.mjs';
import { shopMonth } from '../src/time.mjs';

const WEB_AI_SENSITIVE_RE = /(?:[0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|passport|id\s*card|sk-[a-z0-9_-]{10,}/gi;
const CASHBACK_OR_REFUND_RE = /(?:返现|现金红包|全额退款|免费吃|免单|好评返|删评)/;

const COPY_SCHEMA = {
  message:'20 至 90 字的到店问候，保留提供的占位符。不要增加菜名、优惠、日期、天气、地址、销量、口味或库存信息。'
};

async function requestGreeting(work,input,timeoutMs) {
  let timer;
  try{
    const {scene}=input;
    const action=scene==='birthday'?'birthday_greeting':scene==='wakeup'?'dormant_wakeup':'outreach_copy';
    return await Promise.race([work('21',{action,input,timeoutMs,schema:input.tone==='简短'?{message:COPY_SCHEMA.message.replace('20 至 90','12 至 32')}:COPY_SCHEMA}),
      new Promise(resolve=>{timer=setTimeout(()=>resolve({ok:false,reason:'timeout'}),timeoutMs);})]);
  }catch{return {ok:false,reason:'unavailable'};}
  finally{clearTimeout(timer);}
}

function sanitizeInputText(str, maxLen = 120) {
  return String(str || '')
    .replace(WEB_AI_SENSITIVE_RE, '[已隐去]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function buildLocalFallback({member, unusedCoupons, scene, daysSinceLastVisit, isBirthdayMonth, templateContent, recent, turn, brief}) {
  const dish=sanitizeInputText(member.favoriteDish,32);
  const person=sanitizeInputText(member.nickname,20) || '街坊';
  const preference=member.tasteNote?.match(/(?:少盐|免辣|少辣|不辣|少油|去葱)/)?.[0]||'';
  const voucher=unusedCoupons.slice().sort((a,b)=>Date.parse(a.expiresAt)-Date.parse(b.expiresAt))[0];
  const offer=voucher ? `您卡里的${voucher.title}还可以用，点单前出示就好。` :
    member.pointsBalance>0 ? `卡上有${member.pointsBalance}积分，结账时可继续累积。` : '';
  const occasion=isBirthdayMonth ? 'birthday' : scene==='wakeup' && daysSinceLastVisit>=21 ? 'wakeup' :
    member.visitCount>1 ? 'regular' : 'welcome';
  const openings={
    birthday:[`${person}，生日月快乐！`,`${person}您好，陶仙居祝您生日快乐！`,`${person}，送上本月的生日问候。`],
    wakeup:[`${person}，好一阵没见，近来可好？`,`${person}您好，街坊小店来问个好。`,`${person}，上次来店还是${daysSinceLastVisit}天前。`],
    welcome:[`${person}，谢谢您加入陶仙居熟客卡。`,`${person}您好，很高兴在陶仙居认识您。`,`${person}，欢迎您成为陶仙居的新街坊。`],
    regular:[`${person}，谢谢您常来照顾小店！`,`${person}，陶仙居给您问好。`,`${person}您好，感谢您惦记陶仙居。`]
  }[occasion];
  const care=preference ? `，想要${preference}可以提前告诉我们` : '';
  const dishes=dish?[
    `下次来陶仙居，欢迎尝尝${dish}${care}。`,`路过想吃${dish}时，欢迎进来坐坐。`,`得空来看看菜单，尝尝${dish}吧。`,`想吃${dish}的话，欢迎来店里慢慢吃${care}。`
  ]:['路过欢迎进店坐坐。','下次到店，欢迎告诉我们您喜欢的口味。','得空来看看店里的菜单吧。','想吃点什么，可以到店和我们聊聊。'];
  const fingerprint=[person,dish,preference,occasion,member.visitCount,member.pointsBalance,voucher?.id,daysSinceLastVisit].join('|');
  let offset=Array.from(fingerprint).reduce((h,c)=>(Math.imul(h,31)+c.codePointAt(0))>>>0,17)+turn;
  let message=templateContent?renderReminderCopy(templateContent,member,unusedCoupons):'';
  if(!message)for(let k=0;k<12;k++){
    const n=offset+k;
    const parts=[openings[n%3],brief?(dish?`欢迎来吃${dish}。`:'路过欢迎进店坐坐。'):dishes[n%4],brief?'':offer];
    if(n%2) [parts[1],parts[2]]=[parts[2],parts[1]];
    message=parts.join('')+'回复TD可退订。';
    if(!recent.includes(message)) break;
  }
  const strategy={birthday:'生日当月问候，仅引用顾客卡上的权益。',wakeup:'距上次到店'+daysSinceLastVisit+'天，适合简短问候。',regular:'按顾客约定的频次提醒。',welcome:'首次问候不催消费。'}[occasion];
  const couponAdvice=voucher?'现有「'+voucher.title+'」，请核对到期日。':'当前没有核实可用的券。';
  const toneNote={birthday:'生日祝福',wakeup:'久别问候',regular:'街坊口吻',welcome:'新客欢迎'}[occasion];
  return {message,strategy,couponAdvice,toneNote};
}

function factualMessage(text,facts) {
  if (/(?:\d[ -]?){9,}|模型|引擎|latency/i.test(text) || /(?:deep\s*seek|gemini|gpt[-_ .\d]*|astra|qwen|kimi|\bglm\b|chatgpt|claude|openai|doubao|模型(?:名称|代号|编号)|推理引擎|\b[A-Z]+(?:_[A-Z0-9]+)+\b|\b[0-9a-f]{48,}\b|sha[- ]?256|\b\d+(?:\.\d+)?\s*ms\b|\d+\s*毫秒)/iu.test(text.normalize('NFKC'))) return false;
  return !messageProblem(text,facts);
}
function validateGeneratedCopy(message, strategy = '') {
  const cleanMsg = String(message || '').replace(/\r\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleanMsg.length < 20 || cleanMsg.length > 180) {
    return { ok: false, reason: 'length_out_of_range' };
  }
  if (CASHBACK_OR_REFUND_RE.test(cleanMsg)) {
    return { ok: false, reason: 'cashback_or_refund_claim' };
  }
  const c1 = validateCopyCompliance(cleanMsg);
  if (!c1.ok) {
    return { ok: false, reason: 'compliance_violation', violations: c1.violations };
  }
  const c2 = checkAdAndPromoCompliance(cleanMsg);
  if (!c2.ok) {
    return { ok: false, reason: 'false_promo_violation', violations: c2.violations };
  }
  if (strategy) {
    const sc1 = validateCopyCompliance(strategy);
    const sc2 = checkAdAndPromoCompliance(strategy);
    if (!sc1.ok || !sc2.ok || CASHBACK_OR_REFUND_RE.test(strategy)) {
      return { ok: false, reason: 'strategy_compliance_violation' };
    }
  }
  return { ok: true, message: cleanMsg, compliance: c1 };
}

/**
 * 动态生成个性化老客回访语 / 生日祝福 / 唤醒优惠策略
 */
export async function generatePersonalizedOutreach({state,body={},now=new Date(),work=callWorkAI,timeoutMs=1100}) {
  const started = Date.now();
  const currentMonth = shopMonth(now);
  const existingMember = body.memberId
    ? state.members.find((m) => m.id === String(body.memberId).trim())
    : null;

  if (body.memberId && !existingMember) {
    return {
      ok: false,
      status: 404,
      code: 'MEMBER_NOT_FOUND',
      reason: '未找到对应会员记录'
    };
  }

  const profile = existingMember || {
    id: 'CUSTOM-PREVIEW',
    nickname: sanitizeInputText(body.nickname || '老街坊', 20) || '老街坊',
    favoriteDish: sanitizeInputText(body.favoriteDish,30),
    tasteNote: sanitizeInputText(body.tasteNote || '标准口味', 40) || '标准口味',
    birthdayMonth: Number.isInteger(Number(body.birthdayMonth)) ? Number(body.birthdayMonth) : null,
    consent: body.consent !== false,
    consentChannel: body.consent === false ? 'none' : (body.consentChannel || body.channel || 'wechat'),
    frequencyCap: body.consent === false ? 'none' : (body.frequencyCap || 'biweekly_1'),
    status: body.status === 'unsubscribed' ? 'unsubscribed' : 'active',
    unsubscribedAt: body.status === 'unsubscribed' ? now.toISOString() : null,
    pointsBalance: Number.isFinite(Number(body.pointsBalance)) ? Number(body.pointsBalance) : 0,
    visitCount: Number.isFinite(Number(body.visitCount)) ? Number(body.visitCount) : 0,
    lastVisitAt: null
  };

  // 自由输入仅作虚拟样例预览。实卡资料、渠道、积分和历史均取当前服务端快照。
  const eligibility=existingMember?sendEligibility(state,existingMember,now,body.channel||null):assertCanSendMessage(profile,body.channel||null);
  const facts=existingMember?memberFacts(state,existingMember,now):{
    dish:profile.favoriteDish,source:'手填模拟预览',menu:MENU_ITEMS,coupons:[],purchases:0,netCents:0,
    days:Number.isSafeInteger(body.daysSinceLastVisit)&&body.daysSinceLastVisit>=0?body.daysSinceLastVisit:null,
    birthday:profile.birthdayMonth===currentMonth,balance:profile.pointsBalance
  };
  if(!eligibility.allowed&&body.requireConsent===true)return {ok:false,status:403,code:eligibility.code,reason:eligibility.reason,canSend:false};
  const scene=facts.birthday?'birthday':facts.days>=21?'wakeup':'regular';
  const preferences=writingPreferences(body.customNote||body.prompt||'');
  const noDish=preferences.includes('不提菜名'),noOffer=preferences.includes('不提优惠');
  const brief=preferences.includes('简短');
  const member={...profile,visitCount:facts.purchases,favoriteDish:noDish?'':facts.dish,
    tasteNote:noDish?'':profile.tasteNote,pointsBalance:noOffer?0:facts.balance};
  const couponList=noOffer?[]:facts.coupons;
  const tpl=body.templateId?state.templates.find(t=>t.id===body.templateId):null;
  const recent=state.reminders.filter(r=>r.memberId===member.id).slice(-12).map(r=>r.content);
  if(body.previous)recent.push(String(body.previous));
  const turn=Math.max(0,Math.min(1000000,Math.trunc(+body.variant||0)));
  const local=buildLocalFallback({member,unusedCoupons:couponList,scene,daysSinceLastVisit:facts.days,
    isBirthdayMonth:facts.birthday,templateContent:tpl?.content,recent,turn,brief});
  const basis={source:(facts.simulated?'模拟底账 · ':'')+facts.source,recordedOrders:facts.purchases,paidCents:facts.netCents,
    daysSinceLastVisit:facts.days,validCoupons:facts.coupons.length,preview:!existingMember};
  const ready=!!existingMember&&eligibility.allowed;
  let message=local.message,usedAi=false,model='local-copy-engine',reason=null;
  const safe=txt=>factualMessage(txt,facts)&&validateGeneratedCopy(txt).ok&&
    !(noOffer&&/券|积分|优惠|促销|折扣|活动|权益/.test(txt))&&
    !(noDish&&(facts.dish&&txt.includes(facts.dish)||facts.menu.some(d=>d.name&&txt.includes(d.name))));
  if(!eligibility.allowed||body.preferLocal||tpl)reason='prefer_local';
  else if(work===callWorkAI&&!isWorkAiAvailable())reason='offline_mode';
  else{
    const result=await requestGreeting(work,{
      scene,nickname:'{name}',favoriteDish:member.favoriteDish?'{favoriteDish}':'',tasteNote:'',
      tone:brief?'简短':'亲切',variant:turn
    },timeoutMs);
    const text=result?.data?.message??result?.data?.copy;
    const raw=typeof text==='string'?text.trim():'';
    if(result?.ok&&raw.includes('{name}')&&(!!member.favoriteDish===raw.includes('{favoriteDish}'))&&
       !/[{}]/.test(raw.replaceAll('{name}','').replaceAll('{favoriteDish}',''))){
      const candidate=raw.replaceAll('{name}',()=>member.nickname).replaceAll('{favoriteDish}',()=>member.favoriteDish);
      const final=/退订/.test(candidate)?candidate:candidate+' 回复TD可退订。';
      if(candidate.trim().length>=12&&(!brief||candidate.length<=36)&&safe(final)&&!recent.includes(final)){
        usedAi=true;model=result.model||'work-21';message=final;
      }
    }
    if(!usedAi)reason=result?.reason||'inconsistent_or_repeated';
  }
  if(!safe(message)){
    message='陶仙居来问个好，路过时欢迎进店坐坐。回复TD可退订。';
    usedAi=false;model='local-copy-engine';reason='facts_changed';
  }
  return {ok:true,status:200,memberId:member.id,nickname:member.nickname,scene,message,basis,
    strategy:eligibility.allowed?local.strategy:'暂停提醒，'+eligibility.reason,
    couponAdvice:noOffer?'本次不提权益。':local.couponAdvice,toneNote:local.toneNote,
    compliance:validateCopyCompliance(message),canSend:ready,consentCode:eligibility.code,
    sendBlockReason:!eligibility.allowed?eligibility.reason:ready?null:'模拟预览不投递',
    usedAi,modelSource:model,model_source:model,fallbackUsed:!!reason&&!['prefer_local','offline_mode'].includes(reason),
    fallbackReason:reason,latencyMs:Date.now()-started};
}
