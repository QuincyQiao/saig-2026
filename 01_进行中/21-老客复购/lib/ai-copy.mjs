/**
 * #21 陶仙居老客复购 · AI 个性化回访话术 / 生日祝福 / 沉睡唤醒优惠策略生成模块
 *
 * 策略：
 * 1. 优先通过共享工作网关 POST /work/21（deepseek-flash）结合老客真实偏好、口味备注、沉睡天数、
 *    积分余额与当月生日状态，动态生成自然温和、各不相同的回访语与优惠券策略；
 * 2. 生成结果必须经过现有 validateCopyCompliance 与 checkAdAndPromoCompliance 强校验
 *    （严禁极限词、医疗/养生/功效词、刷好评、虚假促销或虚假返现承诺）；
 * 3. 严守红线 1（未经顾客同意 / 已退订绝不发消息），未通过校验或离线/超时平滑回退本地合规引擎。
 */

import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { checkAdAndPromoCompliance } from './ai-judge.mjs';
import {
  CHANNEL_LABELS,
  FREQUENCY_LABELS,
  assertCanSendMessage,
  validateCopyCompliance
} from '../src/compliance.mjs';
import { renderReminderCopy, sendEligibility } from '../src/domain.mjs';
import { MENU_ITEMS, POINTS_RULES } from '../src/seed.mjs';
import { DAY, shopMonth } from '../src/time.mjs';

const WEB_AI_SENSITIVE_RE = /(?:[0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|passport|id\s*card|sk-[a-z0-9_-]{10,}/gi;
const CASHBACK_OR_REFUND_RE = /(?:返现|现金红包|全额退款|免费吃|免单|好评返|删评)/;

const COPY_SCHEMA = {
  message: '35至90字温和自然、各不相同的老顾客问候/生日祝福/唤醒回访正文（末尾可自然提示回复TD退订）；严禁极限词、医疗养生功效词、刷好评或虚假返现',
  strategy: '不超过45字的唤醒节奏与权益策略建议（切勿在文本中出现任何极限词或功效词）',
  couponAdvice: '不超过26字的合理券面额或积分礼遇建议',
  toneNote: '不超过18字的表达风格说明'
};

function sanitizeInputText(str, maxLen = 120) {
  return String(str || '')
    .replace(WEB_AI_SENSITIVE_RE, '[已隐去]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function buildLocalFallback({member, unusedCoupons, scene, daysSinceLastVisit, isBirthdayMonth, templateContent, recent, turn}) {
  const dish=sanitizeInputText(member.favoriteDish,32) || '热面';
  const person=sanitizeInputText(member.nickname,20) || '街坊';
  const preference=member.tasteNote && member.tasteNote!=='标准口味' ? sanitizeInputText(member.tasteNote,18) : '';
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
  const dishes=[`下次来陶仙居点${dish}${care}。`,`路过小店想吃${dish}时，欢迎进来坐坐。`,
    `您喜欢的${dish}，得空再来尝尝吧。`,`惦记那份${dish}的话，来店里慢慢吃${care}。`];
  dishes[0]=preference?dishes[0]:`下次来陶仙居，欢迎再尝尝${dish}。`;
  const fingerprint=[person,dish,preference,occasion,member.visitCount,member.pointsBalance,voucher?.id,daysSinceLastVisit].join('|');
  let offset=Array.from(fingerprint).reduce((h,c)=>(Math.imul(h,31)+c.codePointAt(0))>>>0,17)+turn;
  let message=templateContent?renderReminderCopy(templateContent,member,unusedCoupons):'';
  if(!message)for(let k=0;k<12;k++){
    const n=offset+k;
    const parts=[openings[n%3],dishes[n%4],offer];
    if(n%2) [parts[1],parts[2]]=[parts[2],parts[1]];
    message=parts.join('')+'回复TD可退订。';
    if(!recent.includes(message)) break;
  }
  const strategy={birthday:'生日当月送一声问候，权益以顾客卡内记录为准。',wakeup:`距上次到店${daysSinceLastVisit}天，结合常点口味轻声问候。`,regular:'结合常点菜品和已有积分，在约定频次内提醒。',welcome:'首次问候不催消费，说明熟客卡如何使用。'}[occasion];
  const couponAdvice=voucher?`可使用「${voucher.title}」`:`本次没有可用券，累计满 ${POINTS_RULES.milestoneStep} 分可获${POINTS_RULES.milestoneCoupon.title}。`;
  const toneNote={birthday:'生日祝福',wakeup:'久别问候',regular:'街坊口吻',welcome:'新客欢迎'}[occasion];
  return {message,strategy,couponAdvice,toneNote};
}

function factualMessage(text,member,unusedCoupons) {
  if (/(?:\d[ -]?){9,}|模型|引擎|latency/i.test(text) || /(?:deep\s*seek|gemini|gpt[-_ .\d]*|astra|qwen|kimi|\bglm\b|chatgpt|claude|openai|doubao|模型(?:名称|代号|编号)|推理引擎|\b[A-Z]+(?:_[A-Z0-9]+)+\b|\b[0-9a-f]{48,}\b|sha[- ]?256|\b\d+(?:\.\d+)?\s*ms\b|\d+\s*毫秒)/iu.test(text.normalize('NFKC'))) return false;
  const coupons=Array.from(text.matchAll(/满\s*(\d+)\s*(?:元)?减\s*(\d+)/g));
  if(coupons.some(([,min,off])=>!unusedCoupons.some(c=>c.minSpend===Number(min)&&c.discountAmount===Number(off))))return false;
  if(!unusedCoupons.length && /(?:有|领|送|已发|剩余|待使用|使用).{0,8}券/.test(text))return false;
  return Array.from(text.matchAll(/(\d+)\s*(?:个|点)?积分/g)).every(([,n])=>Number(n)===member.pointsBalance);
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
export async function generatePersonalizedOutreach({ state, body = {}, now = new Date() }) {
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

  const member = existingMember || {
    id: 'CUSTOM-PREVIEW',
    nickname: sanitizeInputText(body.nickname || '老街坊', 20) || '老街坊',
    favoriteDish: sanitizeInputText(body.favoriteDish || MENU_ITEMS[0].name, 30) || MENU_ITEMS[0].name,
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

  const eligibility = existingMember
    ? sendEligibility(state, existingMember, now, body.channel || null)
    : assertCanSendMessage(member, body.channel || null);

  const unusedCoupons = existingMember
    ? state.coupons.filter(
        (c) => c.memberId === existingMember.id && c.status === 'unused' && Date.parse(c.expiresAt) >= now.getTime()
      )
    : (Array.isArray(body.unusedCoupons) ? body.unusedCoupons : []);

  const computedDormant = existingMember && existingMember.lastVisitAt
    ? Math.max(0, Math.floor((now.getTime() - Date.parse(existingMember.lastVisitAt)) / DAY))
    : null;
  const daysSinceLastVisit = !existingMember && Number.isFinite(Number(body.daysSinceLastVisit))
    ? Number(body.daysSinceLastVisit)
    : computedDormant;

  const isBirthdayMonth = member.birthdayMonth === currentMonth;
  const scene = ['birthday', 'wakeup', 'regular'].includes(body.scene)
    ? body.scene
    : (isBirthdayMonth ? 'birthday' : (Number.isFinite(daysSinceLastVisit) && daysSinceLastVisit >= 21 ? 'wakeup' : 'regular'));

  const tpl = body.templateId ? state.templates.find((t) => t.id === body.templateId) : null;
  const recent=existingMember?state.reminders.filter(m=>m.memberId===member.id).slice(-12).map(m=>m.content):[];
  const turn=Math.max(0,Math.min(1000000,Math.trunc(+body.variant || 0)));
  const fallback = buildLocalFallback({recent,turn,
    member,
    unusedCoupons,
    scene,
    daysSinceLastVisit,
    isBirthdayMonth,
    templateContent: tpl ? tpl.content : ''
  });

  const preferLocal = Boolean(body.preferLocal || (existingMember && !eligibility.allowed));
  const customNote = sanitizeInputText(body.customNote || body.prompt || '', 120);

  // 未经顾客授权/已退订：如果调用方声明 requireConsent，直接拦截；否则仍严守策略建议 SKIP_NO_CONSENT
  if (!eligibility.allowed && body.requireConsent === true) {
    return {
      ok: false,
      status: 403,
      code: eligibility.code,
      reason: eligibility.reason,
      canSend: false
    };
  }

  let fallbackReason = preferLocal ? 'prefer_local' : null;

  if (!preferLocal) {
    if (!isWorkAiAvailable()) {
      fallbackReason = process.env.SAIG_AI_OFFLINE === '1' ? 'offline_mode' : 'ai_unavailable';
    } else {
      const recentCopies = existingMember
        ? state.reminders
            .filter((r) => r.memberId === existingMember.id && r.status === 'sent')
            .slice(-3)
            .map((r) => sanitizeInputText(r.content, 70))
        : [];

      const action = scene === 'birthday'
        ? 'birthday_greeting'
        : scene === 'wakeup'
          ? 'dormant_wakeup'
          : 'outreach_copy';

      const aiRes = await callWorkAI('21', {
        action,
        input: {
          nickname: sanitizeInputText(member.nickname, 20),
          favoriteDish: sanitizeInputText(member.favoriteDish, 32),
          tasteNote: sanitizeInputText(member.tasteNote, 40),
          visitCount: Number(member.visitCount || 0),
          pointsBalance: Number(member.pointsBalance || 0),
          daysSinceLastVisit,
          isBirthdayMonth,
          scene,
          canSend: Boolean(existingMember && eligibility.allowed),
          consentChannelLabel: CHANNEL_LABELS[member.consentChannel] || '不接收',
          frequencyLabel: FREQUENCY_LABELS[member.frequencyCap] || '不接收',
          unusedCoupons: unusedCoupons.slice(0, 2).map((c) => ({
            title: sanitizeInputText(c.title, 28),
            minSpend: c.minSpend,
            discountAmount: c.discountAmount
          })),
          ...(customNote ? { customNote } : {}),
          ...(recentCopies.length > 0 ? { avoidRecentCopies: recentCopies } : {})
        },
        context: {
          shopName: '陶仙居鱼籽炸酱面',
          menuItems: MENU_ITEMS.map((m) => `${m.name}(${m.price}元)`).slice(0, 8),
          rules: [
            '根据老客偏好菜品、口味习惯、沉睡天数或当月生日，写出自然温和、有街坊人情味、各不相同的 35 至 90 字回访语',
            '末尾自然附一句退订提示（如回TD可退订），不催促不轰炸',
            '严禁绝对化夸大词、医疗养生功效表述、刷好评诱导或虚假返现承诺',
            '若 canSend 为 false，strategy 必须明确提醒尊重未经同意绝不发送红线'
          ]
        },
        schema: COPY_SCHEMA
      });

      if (!aiRes.ok || !aiRes.data || typeof aiRes.data !== 'object') {
        fallbackReason = aiRes.reason || 'ai_unavailable';
      } else {
        const aiMsg = typeof aiRes.data.message === 'string' ? aiRes.data.message : (typeof aiRes.data.copy === 'string' ? aiRes.data.copy : '');
        const aiStrategy = typeof aiRes.data.strategy === 'string' ? aiRes.data.strategy.trim().slice(0, 80) : '';
        const aiCouponAdvice = typeof aiRes.data.couponAdvice === 'string' ? aiRes.data.couponAdvice.trim().slice(0, 50) : '';
        const aiToneNote = typeof aiRes.data.toneNote === 'string' ? aiRes.data.toneNote.trim().slice(0, 30) : '';

        const checked = validateGeneratedCopy(aiMsg, aiStrategy);
        if (checked.ok && !recent.includes(checked.message) && !String(body.previous||'').includes(checked.message) && factualMessage(checked.message,member,unusedCoupons) && factualMessage(aiStrategy,member,unusedCoupons)) {
          const modelName = aiRes.model || 'deepseek-flash';
          const safeStrategy = eligibility.allowed
            ? (aiStrategy || fallback.strategy)
            : `红线拦截：${eligibility.reason}（严禁发送）`;
          return {
            ok: true,
            status: 200,
            memberId: member.id,
            nickname: member.nickname,
            scene,
            message: /退订/.test(checked.message) ? checked.message : checked.message+' 回复TD可退订。',
            strategy: safeStrategy,
            couponAdvice: aiCouponAdvice && validateCopyCompliance(aiCouponAdvice).ok && factualMessage(aiCouponAdvice,member,unusedCoupons) ? aiCouponAdvice : fallback.couponAdvice,
            toneNote: aiToneNote && validateCopyCompliance(aiToneNote).ok && factualMessage(aiToneNote,member,unusedCoupons) ? aiToneNote : fallback.toneNote,
            compliance: checked.compliance,
            canSend: Boolean(existingMember && eligibility.allowed),
            consentCode: eligibility.code,
            sendBlockReason: eligibility.allowed ? null : eligibility.reason,
            usedAi: true,
            modelSource: modelName,
            model_source: modelName,
            fallbackUsed: false,
            fallbackReason: null,
            latencyMs: Math.max(1, Date.now() - started)
          };
        }
        fallbackReason = checked.reason ? `ai_${checked.reason}` : 'inconsistent_or_repeated';
      }
    }
  }

  const localCompliance = validateCopyCompliance(fallback.message);
  return {
    ok: true,
    status: 200,
    memberId: member.id,
    nickname: member.nickname,
    scene,
    message: fallback.message,
    strategy: eligibility.allowed ? fallback.strategy : `红线拦截：${eligibility.reason}（严禁发送）`,
    couponAdvice: fallback.couponAdvice,
    toneNote: fallback.toneNote,
    compliance: localCompliance,
    canSend: Boolean(existingMember && eligibility.allowed),
    consentCode: eligibility.code,
    sendBlockReason: eligibility.allowed ? null : eligibility.reason,
    usedAi: false,
    modelSource: 'local-copy-engine',
    model_source: 'local-copy-engine',
    fallbackUsed: !preferLocal && fallbackReason !== 'offline_mode' && fallbackReason !== 'ai_unavailable',
    fallbackReason,
    latencyMs: Math.max(1, Date.now() - started)
  };
}
