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

function buildLocalFallback({ member, unusedCoupons, scene, daysSinceLastVisit, isBirthdayMonth, templateContent }) {
  const dish = member.favoriteDish || MENU_ITEMS[0].name;
  const taste = member.tasteNote && member.tasteNote !== '标准口味' ? `（记得您爱吃${member.tasteNote}）` : '';
  const couponHint = unusedCoupons.length > 0
    ? `您账户里还有${unusedCoupons[0].title}（${unusedCoupons[0].code}）待使用`
    : `目前已有 ${member.pointsBalance ?? 0} 积分，每消费满 ${POINTS_RULES.milestoneStep} 分可领满减回馈券`;

  let message = '';
  let strategy = '';
  let couponAdvice = '';
  let toneNote = '街坊温和熟客口吻';

  if (templateContent) {
    message = renderReminderCopy(templateContent, member, unusedCoupons);
  }

  if (!message) {
    if (scene === 'birthday' || isBirthdayMonth) {
      message = `${member.nickname}您好，祝您生日快乐！陶仙居惦记着您常点的${dish}${taste}，${couponHint}，这月得空欢迎顺路回来热乎嗦一碗。回TD可退订`;
      strategy = '生日当月温和问候一次，搭配满 25 减 8 生日专享券引导堂食回访。';
      couponAdvice = '生日月满 25 减 8 券（每年 1 张）';
      toneNote = '温暖轻盈生日祝福';
    } else if (scene === 'wakeup' || (Number.isFinite(daysSinceLastVisit) && daysSinceLastVisit >= 21)) {
      const daysTxt = Number.isFinite(daysSinceLastVisit) ? `已有 ${daysSinceLastVisit} 天` : '有阵子';
      message = `${member.nickname}您好，${daysTxt}没见您来陶仙居吃${dish}啦${taste}。${couponHint}，午晚饭点路过随时欢迎回来坐坐，回TD可退订`;
      strategy = '面向沉睡超 21 天老客轻触达一次，突出熟悉菜品记忆与现有券/积分，不频繁打扰。';
      couponAdvice = unusedCoupons.length > 0 ? `优先核销现有「${unusedCoupons[0].title}」` : '满 25 减 5 老客回馈券（毛利安全线内）';
      toneNote = '不打扰式轻唤醒问候';
    } else {
      message = `${member.nickname}您好，谢谢一直照顾陶仙居小馆！您喜欢的${dish}每天照常现煮现拌${taste}，${couponHint}，得空常来嗦面。回TD可退订`;
      strategy = '按顾客授权频次维持温和互动，巩固常点菜品习惯并提醒积分里程碑。';
      couponAdvice = '消费 1 元积 1 分，满 100 分自动赠满 25 减 5 券';
      toneNote = '日常老友暖心问候';
    }
  } else {
    strategy = isBirthdayMonth
      ? '结合当月生日券温和提醒一次，避免重复推送。'
      : (Number.isFinite(daysSinceLastVisit) && daysSinceLastVisit >= 21
        ? `老客已 ${daysSinceLastVisit} 天未到店，建议在午饭前温和唤醒一次。`
        : '按授权频次维护熟客到店习惯，控制礼貌节制。');
    couponAdvice = unusedCoupons.length > 0
      ? `核销「${unusedCoupons[0].title}」`
      : '满 25 减 5 积分里程碑回馈券';
  }

  return { message, strategy, couponAdvice, toneNote };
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
    pointsBalance: Number.isFinite(Number(body.pointsBalance)) ? Number(body.pointsBalance) : 60,
    visitCount: Number.isFinite(Number(body.visitCount)) ? Number(body.visitCount) : 3,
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
  const daysSinceLastVisit = Number.isFinite(Number(body.daysSinceLastVisit))
    ? Number(body.daysSinceLastVisit)
    : computedDormant;

  const isBirthdayMonth = member.birthdayMonth === currentMonth;
  const scene = ['birthday', 'wakeup', 'regular'].includes(body.scene)
    ? body.scene
    : (isBirthdayMonth ? 'birthday' : (Number.isFinite(daysSinceLastVisit) && daysSinceLastVisit >= 21 ? 'wakeup' : 'regular'));

  const tpl = body.templateId ? state.templates.find((t) => t.id === body.templateId) : null;
  const fallback = buildLocalFallback({
    member,
    unusedCoupons,
    scene,
    daysSinceLastVisit,
    isBirthdayMonth,
    templateContent: tpl ? tpl.content : ''
  });

  const preferLocal = Boolean(body.preferLocal);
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
          canSend: eligibility.allowed,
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
        if (checked.ok) {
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
            message: checked.message,
            strategy: safeStrategy,
            couponAdvice: aiCouponAdvice && validateCopyCompliance(aiCouponAdvice).ok ? aiCouponAdvice : fallback.couponAdvice,
            toneNote: aiToneNote || fallback.toneNote,
            compliance: checked.compliance,
            canSend: eligibility.allowed,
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
        fallbackReason = `ai_${checked.reason}`;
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
    canSend: eligibility.allowed,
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
