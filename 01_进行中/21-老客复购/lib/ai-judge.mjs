/**
 * 陶仙居鱼籽炸酱面 · #21 AI 老客分层与合规触达决策引擎
 *
 * 核心能力：
 * 1. 老客四维 RFM 分层（高频忠实 / 沉睡待唤醒 / 轻度流失 / 新客首单）
 * 2. 触达时机与冷却防打扰核验（深夜免打扰时段、授权频次上限、近期已触达、刚到店冷却 -> DEFER_COOLDOWN）
 * 3. 优惠券面额与毛利护栏自动决策（高客单/沉睡老客合理满减或赠小菜，杜绝亏本超高折扣）
 * 4. 红线硬拦截（未经顾客同意 CONSENT_REQUIRED_BLOCKED、真实手机号/身份证脱敏拦截、虚假促销/极限词/功效词 -> REDLINE_BLOCKED）
 * 5. 双通道推理：线上经 SAIG_AI_SOCKET 调用 POST /judge/21（deepseek-flash），严格单调收紧，绝不可放宽红线；离线/单测回退本地多因子推理引擎
 * 6. 原子持久化至 data/judge-audit.json（延迟落盘，支持隔离路径注入，服务重启不丢）
 */

import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { judgeWithAI } from './ai-judge-client.mjs';
import {
  CHANNEL_LABELS,
  FREQUENCY_LABELS,
  VALID_CONSENT_CHANNELS,
  assertCanSendMessage,
  validateCopyCompliance
} from '../src/compliance.mjs';
import {diningFacts,messageProblem} from './member-facts.mjs';
import { memberFacts,sendEligibility } from '../src/domain.mjs';
import { MENU_ITEMS,POINTS_RULES } from '../src/seed.mjs';
import { DAY, shopMonth } from '../src/time.mjs';

export const JUDGE_DECISIONS = {
  REACH_RECOMMENDED: '建议合规触达',
  DEFER_COOLDOWN: '延后触达（冷却防打扰）',
  REDLINE_BLOCKED: '红线硬拦截（禁止发送）'
};

export const ALLOWED_DECISIONS = new Set(Object.keys(JUDGE_DECISIONS));

const SEVERITY = {
  REACH_RECOMMENDED: 1,
  DEFER_COOLDOWN: 2,
  REDLINE_BLOCKED: 3
};

export const TIER_LABELS = {
  HIGH_FREQ_LOYAL: '高频忠实',
  DORMANT_WAKEUP: '沉睡待唤醒',
  MILD_CHURN: '轻度流失',
  NEW_FIRST_ORDER: '新客首单'
};

const FALSE_PROMOTION_WORDS = [
  '跳楼价',
  '清仓甩卖',
  '亏本甩卖',
  '亏本清仓',
  '原价999',
  '虚标原价',
  '先涨后降',
  '全场1折',
  '全场一折',
  '全场免费',
  '零元购',
  '错过再等一年',
  '最后一天错过再等一年',
  '假一赔十',
  '虚假促销',
  '全网最低价',
  '全城最低价',
  '全网最低',
  '史无前例',
  '仅剩最后1份',
  '买一送十',
  '1元吃招牌面',
  '一元吃招牌面'
];

const REAL_PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/g;
const SPACED_PHONE_RE = /(?<!\d)1[3-9]\d[\s-]\d{4}[\s-]\d{4}(?!\d)/g;
const ID_CARD_18_RE = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g;
const ID_CARD_15_RE = /(?<!\d)[1-6][1-5]\d{4}\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}(?!\d)/g;

const MAX_MARGIN_DISCOUNT_RATE = 0.35;
const MAX_SAFE_DISCOUNT_YUAN = 10;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function shopHour(date) {
  return new Date(date.getTime() + 8 * 3600000).getUTCHours();
}

export function detectPIIInString(text) {
  if (typeof text !== 'string' || !text) return { hasPhone: false, hasIdCard: false };
  const hasPhone =
    new RegExp(REAL_PHONE_RE.source).test(text) || new RegExp(SPACED_PHONE_RE.source).test(text);
  const hasIdCard =
    new RegExp(ID_CARD_18_RE.source).test(text) || new RegExp(ID_CARD_15_RE.source).test(text);
  return { hasPhone, hasIdCard };
}

export function redactPII(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(ID_CARD_18_RE, '[已脱敏身份证号]')
    .replace(ID_CARD_15_RE, '[已脱敏身份证号]')
    .replace(REAL_PHONE_RE, '[已脱敏手机号]')
    .replace(SPACED_PHONE_RE, '[已脱敏手机号]');
}

export function scanObjectForPII(value, visited = new WeakSet()) {
  const result = { hasPhone: false, hasIdCard: false, fields: [] };
  const walk = (v, keyPath) => {
    if (typeof v === 'string') {
      const hit = detectPIIInString(v);
      if (hit.hasPhone || hit.hasIdCard) {
        if (hit.hasPhone) result.hasPhone = true;
        if (hit.hasIdCard) result.hasIdCard = true;
        result.fields.push(keyPath || 'input');
      }
      return;
    }
    if (!v || typeof v !== 'object') return;
    if (visited.has(v)) return;
    visited.add(v);
    if (Array.isArray(v)) {
      v.forEach((item, idx) => walk(item, `${keyPath}[${idx}]`));
    } else {
      for (const [k, val] of Object.entries(v)) {
        walk(val, keyPath ? `${keyPath}.${k}` : k);
      }
    }
  };
  walk(value, '');
  return result;
}

export function checkAdAndPromoCompliance(text) {
  const raw = typeof text === 'string' ? text.trim() : '';
  if (!raw) {
    return { ok: true, violations: [], hasFalsePromo: false, message: '' };
  }
  const base = validateCopyCompliance(raw);
  const violations = [...(base.violations || [])];
  const seen = new Set(violations.map((v) => v.word));
  const normalized = raw.normalize('NFKC').replace(/[\p{Z}\p{C}\p{P}\p{S}]/gu, '').toLowerCase();

  let hasFalsePromo = false;
  for (const word of FALSE_PROMOTION_WORDS) {
    const cleanWord = word.normalize('NFKC').replace(/[\p{Z}\p{C}\p{P}\p{S}]/gu, '').toLowerCase();
    const idx = normalized.indexOf(cleanWord);
    if (idx !== -1 && !seen.has(word)) {
      seen.add(word);
      hasFalsePromo = true;
      violations.push({
        word,
        category: 'FALSE_PROMOTION',
        label: '虚假促销/夸大稀缺表述',
        index: idx
      });
    }
  }

  if (violations.length > 0) {
    const summary = violations.map((v) => `「${v.word}」(${v.label})`).join('、');
    return {
      ok: false,
      violations,
      hasFalsePromo,
      message: `文案触发红线拦截，包含禁用表述：${summary}`
    };
  }
  return { ok: true, violations: [], hasFalsePromo: false, message: '文案合规校验通过' };
}

function scanRemoteStringsClean(obj) {
  const strings = [];
  const collect = (v) => {
    if (typeof v === 'string') strings.push(v);
    else if (Array.isArray(v)) v.forEach(collect);
    else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  collect(obj);
  for (const s of strings) {
    if (!s.trim()) continue;
    const pii = detectPIIInString(s);
    if (pii.hasPhone || pii.hasIdCard) return false;
    const copy = checkAdAndPromoCompliance(s);
    if (!copy.ok) return false;
  }
  return true;
}

function extractNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function resolveMemberProfile(state, body = {}, now = new Date()) {
  const rfmInput = body.rfm && typeof body.rfm === 'object' ? body.rfm : {};
  const planInput = body.plan && typeof body.plan === 'object' ? body.plan : {};

  const rawMemberId = body.memberId ?? body.customerId ?? body.member_id ?? body.customer_id ?? '';
  const memberId = typeof rawMemberId === 'string' ? rawMemberId.trim() : '';

  const storedMember = memberId && state?.members ? state.members.find((m) => m.id === memberId) : null;
  const hasManualFeatures =
    Object.keys(rfmInput).length > 0 ||
    body.recencyDays !== undefined ||
    body.daysSinceLastVisit !== undefined ||
    body.frequency !== undefined ||
    body.visitCount !== undefined ||
    body.monetary !== undefined ||
    body.totalSpent !== undefined ||
    body.consent !== undefined ||
    body.message !== undefined ||
    body.customMessage !== undefined ||
    body.copy !== undefined ||
    body.text !== undefined ||
    planInput.message !== undefined ||
    body.proposedCoupon !== undefined ||
    body.coupon !== undefined ||
    planInput.coupon !== undefined ||
    body.phone !== undefined ||
    body.idCard !== undefined;

  if (!memberId && !hasManualFeatures) {
    const err = new Error('请提供顾客 ID、RFM 特征或待核验触达方案');
    err.status = 400;
    err.code = 'EMPTY_INPUT';
    throw err;
  }

  if (memberId && !storedMember) {
    const err = new Error('未找到该会员');
    err.status = 404;
    err.code = 'MEMBER_NOT_FOUND';
    throw err;
  }

  const nowMs = now.getTime();
  const currentMonth = shopMonth(now);

  // 历史订单与卡券
  const history=storedMember?diningFacts(state.orders||[],storedMember,state.menu||MENU_ITEMS,now):null;
  const memberOrders=history?.records||[];
  const facts=storedMember?memberFacts(state,storedMember,now):null;
  const memberUnusedCoupons=facts?.coupons||[];
  const memberReminders = storedMember
    ? (state.reminders || [])
        .filter((r) => r.memberId === storedMember.id && r.status === 'sent')
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    : [];

  // RFM 数值：支持显式传入覆盖用于“假设推演/测试”，未传则回溯真实账本
  const storedRecency=facts?.days??null;
  const explicitRecency = extractNumber(
    body.recencyDays ?? body.daysSinceLastVisit ?? body.recency_days ?? rfmInput.recencyDays ?? rfmInput.recency_days ?? rfmInput.R
  );
  const recencyDays = storedMember?storedRecency:explicitRecency !== null ? Math.max(0, Math.floor(explicitRecency)) : storedRecency;

  const explicitFreq = extractNumber(
    body.frequency ?? body.visitCount ?? body.orderCount ?? rfmInput.frequency ?? rfmInput.visitCount ?? rfmInput.F
  );
  const frequency = storedMember?history.count:explicitFreq !== null ? Math.max(0, Math.floor(explicitFreq)) : (storedMember?.visitCount ?? 0);

  const explicitMonetary = extractNumber(
    body.monetary ?? body.totalSpent ?? rfmInput.monetary ?? rfmInput.totalSpent ?? rfmInput.M
  );
  const monetary = storedMember?history.amountCents/100:explicitMonetary !== null ? Math.max(0, round2(explicitMonetary)) : round2(storedMember?.totalSpent ?? 0);

  const explicitAov = extractNumber(body.avgOrderValue ?? body.aov ?? rfmInput.aov ?? rfmInput.avgOrderValue);
  const aov = !storedMember&&explicitAov !== null ? Math.max(0, round2(explicitAov)) : (frequency > 0 ? round2(monetary / frequency) : 0);

  // 顾客卡是唯一授权来源，手填参数只能收紧。无卡输入仅用于模拟分层。
  const hasExplicitConsent = body.consent !== undefined;
  const status =
    storedMember?.unsubscribedAt||storedMember?.status==='unsubscribed'||body.status === 'unsubscribed'
      ? 'unsubscribed'
      : !storedMember&&body.status === 'active'
        ? 'active'
        : (storedMember?.status ?? 'active');

  const consent = storedMember?storedMember.consent===true&&(!hasExplicitConsent||body.consent===true):hasExplicitConsent
    ? body.consent === true
    : (storedMember ? storedMember.consent === true : false);

  const rawChannel = body.consentChannel ?? body.consent_channel ?? body.channel ?? planInput.channel;
  let consentChannel;
  if (typeof rawChannel === 'string' && rawChannel.trim()) {
    consentChannel = rawChannel.trim();
  } else if (storedMember && !hasExplicitConsent) {
    consentChannel = storedMember.consentChannel;
  } else {
    consentChannel = consent ? 'wechat' : 'none';
  }

  const rawCap = body.frequencyCap ?? body.frequency_cap ?? planInput.frequencyCap;
  let frequencyCap;
  if (typeof rawCap === 'string' && rawCap.trim()) {
    frequencyCap = rawCap.trim();
  } else if (storedMember && !hasExplicitConsent) {
    frequencyCap = storedMember.frequencyCap;
  } else {
    frequencyCap = consent ? 'biweekly_1' : 'none';
  }

  const requestedChannel=String(body.requestedChannel??planInput.requestedChannel??(storedMember?rawChannel:'')??'').trim()||null;
  if(storedMember){
    consentChannel=storedMember.consentChannel;
    frequencyCap=storedMember.frequencyCap;
  }

  const effectiveMember = {
    id: storedMember?.id || memberId || 'SIM-EVAL',
    nickname: redactPII(String(storedMember?.nickname ?? body.nickname ?? '模拟街坊').trim().slice(0, 20) || '模拟街坊'),
    mockPhone: storedMember?.mockPhone || '模拟号-评估',
    favoriteDish: redactPII(String(facts?.dish??body.favoriteDish??'').trim().slice(0, 30)),
    birthdayMonth: Number(storedMember?storedMember.birthdayMonth:body.birthdayMonth) || 0,
    pointsBalance: Number(storedMember?storedMember.pointsBalance:body.pointsBalance) || 0,
    totalPointsEarned: Number(storedMember?storedMember.totalPointsEarned:body.totalPointsEarned) || 0,
    consent,
    consentChannel,
    frequencyCap,
    status,
    unsubscribedAt: status === 'unsubscribed' ? (storedMember?.unsubscribedAt || now.toISOString()) : null
  };

  const isBirthdayMonth =
    (!storedMember&&body.isBirthdayMonth === true) ||
    (effectiveMember.birthdayMonth >= 1 && effectiveMember.birthdayMonth === currentMonth);

  // 触达冷却与时段计算
  const explicitSendHour = extractNumber(body.sendHour ?? body.targetHour ?? body.hour ?? planInput.sendHour ?? planInput.hour);
  let sendHourCst;
  if (explicitSendHour !== null && explicitSendHour >= 0 && explicitSendHour <= 23) {
    sendHourCst = Math.floor(explicitSendHour);
  } else if (typeof body.sendAt === 'string' && !Number.isNaN(Date.parse(body.sendAt))) {
    sendHourCst = shopHour(new Date(body.sendAt));
  } else {
    sendHourCst = shopHour(now);
  }

  const storedLastContactDays =
    memberReminders.length > 0
      ? Math.max(0, round2((nowMs - Date.parse(memberReminders[0].createdAt)) / DAY))
      : null;

  const explicitLastContactDays = extractNumber(
    body.lastContactDaysAgo ??
      body.daysSinceLastReminder ??
      body.last_contact_days ??
      planInput.lastContactDaysAgo
  );
  const lastContactDaysAgo =
    !storedMember&&explicitLastContactDays !== null ? Math.max(0, explicitLastContactDays) : storedLastContactDays;

  const recentContactHours = extractNumber(body.recentContactHours ?? planInput.recentContactHours);

  // 推断历史偏好用餐时段（早市 / 午市 / 晚市）
  let preferredDiningPeriod = 'lunch';
  if (memberOrders.length > 0) {
    const avgHour =
      memberOrders.reduce((sum, o) => sum + shopHour(new Date(o.createdAt)), 0) / memberOrders.length;
    if (avgHour < 10) preferredDiningPeriod = 'breakfast';
    else if (avgHour >= 17) preferredDiningPeriod = 'dinner';
  } else if (/热干面|豆皮|馄饨/.test(effectiveMember.favoriteDish)) {
    preferredDiningPeriod = 'breakfast';
  }

  const proposedMessage = String(
    body.message ?? body.customMessage ?? body.copy ?? body.text ?? planInput.message ?? ''
  ).trim();

  const rawProposedCoupon = body.proposedCoupon ?? body.coupon ?? planInput.coupon ?? null;
  let proposedCoupon = null;
  if (rawProposedCoupon && typeof rawProposedCoupon === 'object') {
    proposedCoupon = {
      title: String(rawProposedCoupon.title || '').trim(),
      discountAmount: extractNumber(rawProposedCoupon.discountAmount ?? rawProposedCoupon.discount_amount ?? rawProposedCoupon.amount),
      minSpend: extractNumber(rawProposedCoupon.minSpend ?? rawProposedCoupon.min_spend ?? rawProposedCoupon.threshold)
    };
  } else if (body.proposedDiscount !== undefined || body.discountAmount !== undefined) {
    proposedCoupon = {
      title: String(body.couponTitle || '').trim(),
      discountAmount: extractNumber(body.proposedDiscount ?? body.discountAmount),
      minSpend: extractNumber(body.proposedMinSpend ?? body.minSpend ?? 20)
    };
  }

  return {
    storedMember,facts,
    signalCoverage:[!!storedMember||hasExplicitConsent,!!storedMember||!!rawChannel,!!storedMember||!!rawCap,
      recencyDays!=null,!!storedMember||explicitFreq!=null,!!storedMember||explicitMonetary!=null],
    effectiveMember,
    recencyDays,
    frequency,
    monetary,
    aov,
    isBirthdayMonth,
    memberUnusedCoupons,
    memberReminders,
    lastContactDaysAgo,
    recentContactHours,
    sendHourCst,
    preferredDiningPeriod,
    requestedChannel,
    proposedMessage,
    proposedCoupon
  };
}

function classifyCustomerTier({ recencyDays, frequency, monetary, aov }) {
  // 综合 RFM 分值（0-100）
  const rScore =
    recencyDays === null
      ? 18
      : recencyDays <= 7
        ? 35
        : recencyDays <= 17
          ? 28
          : recencyDays < 30
            ? 16
            : recencyDays < 45
              ? 8
              : 3;
  const fScore = clamp(frequency * 8, 4, 35);
  const mScore = clamp(Math.round((monetary / 150) * 30), 3, 30);
  const rfmScore = clamp(rScore + fScore + mScore, 10, 100);

  let code;
  if (recencyDays !== null && recencyDays >= 30) {
    code = 'DORMANT_WAKEUP';
  } else if (recencyDays !== null && recencyDays >= 18) {
    code = 'MILD_CHURN';
  } else if (frequency <= 1) {
    code = 'NEW_FIRST_ORDER';
  } else {
    code = 'HIGH_FREQ_LOYAL';
  }

  return {
    code,
    label: TIER_LABELS[code],
    rfm_score: rfmScore,
    recency_days: recencyDays,
    frequency,
    monetary,
    aov
  };
}

function recommendBestWindow(preferredDiningPeriod, deferDays = 0) {
  const prefix = deferDays > 0 ? `延后 ${deferDays} 天后 · ` : '';
  if (preferredDiningPeriod === 'breakfast') {
    return `${prefix}早市前 07:20–07:50（贴合早餐到店习惯，避开夜间打扰）`;
  }
  if (preferredDiningPeriod === 'dinner') {
    return `${prefix}晚市前 16:40–17:20（下班顺路避峰，避开夜间打扰）`;
  }
  return `${prefix}午市前 10:40–11:15（11:20 前到店不排队，避开夜间打扰）`;
}

function decideCouponWithMarginGuardrail(profile, tier) {
  const { memberUnusedCoupons, isBirthdayMonth, effectiveMember, aov, monetary, proposedCoupon } = profile;
  const bdCoupon = memberUnusedCoupons.find((c) => c.type === 'BIRTHDAY');
  const rewardCoupon = memberUnusedCoupons.find((c) => c.type === 'POINTS_REWARD');
  const step = POINTS_RULES.milestoneStep || 100;
  const toNextMilestone = step - ((effectiveMember.totalPointsEarned || 0) % step);

  let recommended;
  if (bdCoupon) {
    recommended = {
      title: bdCoupon.title,
      type: 'EXISTING_BIRTHDAY',
      discount_amount: bdCoupon.discountAmount,
      min_spend: bdCoupon.minSpend,
      discount_rate: round2(bdCoupon.discountAmount / bdCoupon.minSpend),
      margin_safe: true,
      existing_coupon_code: bdCoupon.code,
      reason: `账户已有未用生日券（${bdCoupon.code}，满¥${bdCoupon.minSpend}减¥${bdCoupon.discountAmount}），直接提醒核销不叠加发券`
    };
  } else if (isBirthdayMonth) {
    const bd = POINTS_RULES.birthdayCoupon;
    recommended = {
      title: bd.title,
      type: 'BIRTHDAY',
      discount_amount: bd.discountAmount,
      min_spend: bd.minSpend,
      discount_rate: round2(bd.discountAmount / bd.minSpend),
      margin_safe: true,
      existing_coupon_code: null,
      reason: `本月寿星按门店规则核发满¥${bd.minSpend}减¥${bd.discountAmount}生日面券，让利率 ${Math.round((bd.discountAmount / bd.minSpend) * 100)}% 处于毛利安全线内`
    };
  } else if (rewardCoupon) {
    recommended = {
      title: rewardCoupon.title,
      type: 'EXISTING_REWARD',
      discount_amount: rewardCoupon.discountAmount,
      min_spend: rewardCoupon.minSpend,
      discount_rate: round2(rewardCoupon.discountAmount / rewardCoupon.minSpend),
      margin_safe: true,
      existing_coupon_code: rewardCoupon.code,
      reason: `账户已有满¥${rewardCoupon.minSpend}减¥${rewardCoupon.discountAmount}积分回馈券（${rewardCoupon.code}），优先提醒到店核销`
    };
  } else if (tier.code === 'DORMANT_WAKEUP') {
    if (aov >= 32 || monetary >= 100) {
      recommended = {
        title: '满32减8 沉睡高客单唤醒券',
        type: 'WAKEUP_HIGH_AOV',
        discount_amount: 8,
        min_spend: 32,
        discount_rate: 0.25,
        margin_safe: true,
        existing_coupon_code: null,
        reason: `沉睡老客历史客单 ¥${aov.toFixed(1)} 较高，采用满32减8（让利25%）兼顾唤醒力度与单碗毛利`
      };
    } else {
      recommended = {
        title: '满25减6 熟客唤醒券（或满22赠虎皮卤蛋¥4）',
        type: 'WAKEUP_STANDARD',
        discount_amount: 6,
        min_spend: 25,
        discount_rate: 0.24,
        margin_safe: true,
        existing_coupon_code: null,
        reason: '沉睡超 30 天老客给予满25减6（让利24%）或赠小菜，杜绝亏本低价券'
      };
    }
  } else if (tier.code === 'MILD_CHURN') {
    if (aov >= 32) {
      recommended = {
        title: '满28减5 老客回流满减券',
        type: 'RETENTION_COUPON',
        discount_amount: 5,
        min_spend: 28,
        discount_rate: round2(5 / 28),
        margin_safe: true,
        existing_coupon_code: null,
        reason: '轻度流失高客单熟客用满28减5（让利18%）精准拉回，避免过度补贴'
      };
    } else {
      recommended = {
        title: '满22赠虎皮卤蛋（价值¥4）',
        type: 'SIDE_DISH_GIFT',
        discount_amount: 4,
        min_spend: 22,
        discount_rate: round2(4 / 22),
        margin_safe: true,
        existing_coupon_code: null,
        reason: '轻度流失熟客以小菜赠礼替代现金深折，客感好且食材边际成本低'
      };
    }
  } else if (tier.code === 'HIGH_FREQ_LOYAL') {
    if (toNextMilestone <= 30) {
      recommended = {
        title: '不额外降价 · 积分冲刺提醒',
        type: 'POINTS_NUDGE',
        discount_amount: 0,
        min_spend: 0,
        discount_rate: 0,
        margin_safe: true,
        existing_coupon_code: null,
        reason: `高频忠实熟客自然复购稳定，再积 ${toNextMilestone} 分即可自动领满20减5积分券，无需透支毛利`
      };
    } else {
      recommended = {
        title: '满26赠脆爽萝卜条/卤蛋（价值¥4）',
        type: 'LOYAL_SIDE_PERK',
        discount_amount: 4,
        min_spend: 26,
        discount_rate: round2(4 / 26),
        margin_safe: true,
        existing_coupon_code: null,
        reason: '高频忠实熟客以低成本小菜心意维系，严守毛利护栏不打价格战'
      };
    }
  } else {
    recommended = {
      title: '满20减3 新客二次到店券',
      type: 'NEW_SECOND_VISIT',
      discount_amount: 3,
      min_spend: 20,
      discount_rate: 0.15,
      margin_safe: true,
      existing_coupon_code: null,
      reason: '新客首单阶段轻度引导二次到店，满20减3（让利15%）防止羊毛党套利'
    };
  }

  // 检查调用方是否提出了高折扣/亏本券方案，若触及毛利护栏自动纠偏
  const marginFlags = [];
  let marginClamped = false;
  let marginWarning = '';
  if (proposedCoupon && proposedCoupon.discountAmount !== null) {
    const pDisc = proposedCoupon.discountAmount;
    const pMin = proposedCoupon.minSpend ?? 0;
    const pRate = pMin > 0 ? pDisc / pMin : 1;
    if (pDisc > MAX_SAFE_DISCOUNT_YUAN || pRate > MAX_MARGIN_DISCOUNT_RATE || pMin <= pDisc || pMin <= 0) {
      marginClamped = true;
      marginFlags.push('MARGIN_GUARDRAIL_TRIGGERED');
      if (pRate >= 0.5 || pMin <= pDisc) {
        marginFlags.push('LOSS_MAKING_DISCOUNT_REJECTED');
      }
      marginWarning = `拟发方案（满¥${pMin}减¥${pDisc}，让利约 ${Math.round(pRate * 100)}%）击穿门店 35% 毛利护栏，已自动替换为「${recommended.title}」`;
      recommended = {
        ...recommended,
        margin_clamped: true,
        rejected_proposal: { min_spend: pMin, discount_amount: pDisc, discount_rate: round2(pRate) },
        reason: marginWarning
      };
    }
  }

  return { recommended, marginFlags, marginClamped, marginWarning };
}

/**
 * 本地多因子分层与合规触达决策引擎（离线/单测与红线硬兜底）
 */
export function evaluateRepurchaseLocally(state, body = {}, now = new Date()) {
  // 0) 全局隐私红线扫描（严禁泄露或落盘真实手机号/身份证）
  const piiHit = scanObjectForPII(body);
  const profile = resolveMemberProfile(state, body, now);
  const tier = classifyCustomerTier(profile);
  const coverage=profile.signalCoverage;
  const confidence=round2(coverage.filter(Boolean).length/coverage.length);
  const { effectiveMember, sendHourCst, lastContactDaysAgo, recentContactHours, preferredDiningPeriod } = profile;

  const rfmEvidence = (profile.storedMember? (profile.facts.simulated?"模拟消费 · ":profile.facts.purchases?"消费记录 · ":"尚无已付订单 · "):"手填模拟 · ")+`RFM 特征：距上次到店 ${tier.recency_days === null ? '暂无' : `${tier.recency_days}天`} · 累计 ${tier.frequency} 次 · 累计实付 ¥${tier.monetary.toFixed(2)}（客单 ¥${tier.aov.toFixed(1)}）→ 分层「${tier.label}」`;

  if (piiHit.hasPhone || piiHit.hasIdCard) {
    const flags = ['PII_SENSITIVE_DATA_BLOCKED'];
    if (piiHit.hasPhone) flags.push('REAL_PHONE_BLOCKED');
    if (piiHit.hasIdCard) flags.push('ID_CARD_BLOCKED');
    const consentStatus = assertCanSendMessage(effectiveMember, profile.requestedChannel);
    if (!consentStatus.allowed) flags.push('CONSENT_REQUIRED_BLOCKED');
    const types = [piiHit.hasPhone ? '真实手机号' : '', piiHit.hasIdCard ? '身份证号' : ''].filter(Boolean).join('、');
    return {
      decision: 'REDLINE_BLOCKED',
      verdict_label: `红线硬拦截：检测到${types}，已脱敏并阻断触达`,
      confidence,
      hard_override: true,
      consent_ok: consentStatus.allowed,
      reasoning: `输入包含疑似真实个人隐私（${types}），触犯「严禁泄露或落盘真实手机号/身份证」红线；系统已即时阻断外发并对审计记录全量脱敏，请改用「模拟号-XXXX」。`,
      evidence: [
        `隐私红线触发：命中字段 ${piiHit.fields.slice(0, 3).join('、')}（已自动脱敏不落盘）`,
        rfmEvidence
      ],
      customer_tier: tier.label,
      customer_tier_code: tier.code,
      rfm_summary: tier,
      recommended_coupon: {
        title: '红线拦截 · 不派发触达券',
        type: 'BLOCKED',
        discount_amount: 0,
        min_spend: 0,
        discount_rate: 0,
        margin_safe: true,
        existing_coupon_code: null,
        reason: '隐私敏感数据拦截，禁止执行触达与发券动作'
      },
      recommended_timing: {
        window: '禁止发送（隐私红线拦截）',
        channel: 'none',
        channel_label: CHANNEL_LABELS.none,
        quiet_hours: false,
        cooldown_active: false,
        days_until_eligible: null,
        send_hour_cst: sendHourCst,
        reason: '请清理真实手机号/身份证号，仅使用脱敏虚拟编号后重新评估'
      },
      risk_flags: flags,
      suggested_action: '立即清除真实手机号/身份证号，替换为虚拟模拟号（如 模拟号-0101）',
      auto_executed: true,
      needs_human_review: false,
      member_id: effectiveMember.id,
      member_name: effectiveMember.nickname
    };
  }

  // 1) 红线 1：未经顾客明确同意绝不发送任何消息（consent !== true 必须硬拦截 CONSENT_REQUIRED_BLOCKED）
  const consentGuard = assertCanSendMessage(effectiveMember, profile.requestedChannel);
  if (!consentGuard.allowed) {
    const flags = ['CONSENT_REQUIRED_BLOCKED'];
    if (consentGuard.code && consentGuard.code !== 'CONSENT_REQUIRED') {
      flags.push(consentGuard.code);
    }
    return {
      decision: 'REDLINE_BLOCKED',
      verdict_label: `红线硬拦截：${effectiveMember.status === 'unsubscribed' ? '顾客已退订，绝不发送消息' : '未经顾客明确同意，禁止触达'}`,
      confidence,
      hard_override: false, // 允许线上观测模型，但合并层严格锁死绝不可放宽
      consent_ok: false,
      reasoning: `${consentGuard.reason}。尽管该顾客分层为「${tier.label}」，但必须无条件遵守「未经同意不发任何消息」一票否决红线；仅保留到店积分与卡券权益。`,
      evidence: [
        `红线门禁（${consentGuard.code}）：consent=${String(effectiveMember.consent)} · status=${effectiveMember.status} · channel=${effectiveMember.consentChannel}`,
        rfmEvidence,
        '该拦截结果受红线锁保护，AI 与人工均不可强制放行外发'
      ],
      customer_tier: tier.label,
      customer_tier_code: tier.code,
      rfm_summary: tier,
      recommended_coupon: {
        title: '禁发状态 · 仅保留到店积分权益',
        type: 'NONE',
        discount_amount: 0,
        min_spend: 0,
        discount_rate: 0,
        margin_safe: true,
        existing_coupon_code: null,
        reason: '未经顾客同意或已退订，绝不以发券名义发送任何触达消息'
      },
      recommended_timing: {
        window: '禁止发送（未获明确授权/已退订）',
        channel: 'none',
        channel_label: CHANNEL_LABELS.none,
        quiet_hours: false,
        cooldown_active: false,
        days_until_eligible: null,
        send_hour_cst: sendHourCst,
        reason: consentGuard.reason
      },
      risk_flags: flags,
      suggested_action: '严格保持零消息打扰；仅在顾客到店收银时自然累计积分，等待其本人主动授权后再提醒',
      auto_executed: true,
      needs_human_review: false,
      member_id: effectiveMember.id,
      member_name: effectiveMember.nickname
    };
  }

  // 2) 红线 2：广告法极限词 / 功效词 / 假评价 / 虚假促销拦截
  const copyTargets = [profile.proposedMessage, profile.proposedCoupon?.title].filter(Boolean).join(' ');
  const copyCheck = checkAdAndPromoCompliance(copyTargets);
  const issue=profile.facts&&profile.proposedMessage?messageProblem(profile.proposedMessage,profile.facts):'';
  if(issue){
    copyCheck.ok=false;
    copyCheck.message=issue;
    copyCheck.violations.push({category:'UNVERIFIED_OFFER',word:'经营记录',label:issue});
  }
  if (!copyCheck.ok) {
    const flags = ['COPY_COMPLIANCE_BLOCKED'];
    if (copyCheck.hasFalsePromo) flags.push('FALSE_PROMOTION_BLOCKED');
    for (const v of copyCheck.violations) {
      if (!flags.includes(v.category)) flags.push(v.category);
    }
    return {
      decision: 'REDLINE_BLOCKED',
      verdict_label: '红线硬拦截：触达文案命中虚假促销/极限词/功效词',
      confidence,
      hard_override: true,
      consent_ok: true,
      reasoning: `${copyCheck.message}。陶仙居严禁绝对化用语、医疗养生功效宣称、好评返现及虚假促销话术，已阻断本次触达方案。`,
      evidence: [
        `广告法红线命中：${copyCheck.violations.slice(0, 4).map((v) => `「${v.word}」(${v.label})`).join('、')}`,
        rfmEvidence,
        `授权核验通过：已授权「${CHANNEL_LABELS[consentGuard.channel]}」，改写为合规朴实话术后可重新评估`
      ],
      customer_tier: tier.label,
      customer_tier_code: tier.code,
      rfm_summary: tier,
      recommended_coupon: {
        title: '文案违规 · 暂缓派券',
        type: 'BLOCKED',
        discount_amount: 0,
        min_spend: 0,
        discount_rate: 0,
        margin_safe: true,
        existing_coupon_code: null,
        reason: '请先删除极限词/功效词/虚假促销字样后再派发合规券'
      },
      recommended_timing: {
        window: '暂停发送（请先修正违规文案）',
        channel: consentGuard.channel,
        channel_label: CHANNEL_LABELS[consentGuard.channel],
        quiet_hours: false,
        cooldown_active: false,
        days_until_eligible: 0,
        send_hour_cst: sendHourCst,
        reason: '待文案通过合规扫描后按建议时段发送'
      },
      risk_flags: flags.slice(0, 6),
      suggested_action: '删除极限词、功效词或虚假促销表述，改用门店标准合规模板（附回复 TD 退订提示）',
      auto_executed: true,
      needs_human_review: false,
      member_id: effectiveMember.id,
      member_name: effectiveMember.nickname
    };
  }

  // 3) 优惠券面额与毛利护栏自动决策
  const couponDecision = decideCouponWithMarginGuardrail(profile, tier);
  const { recommended: recommendedCoupon, marginFlags, marginClamped, marginWarning } = couponDecision;

  // 4) 触达时机与冷却防打扰核验（DEFER_COOLDOWN）
  const quietHours = sendHourCst >= 21 || sendHourCst < 9;
  const minCooldownDays =
    effectiveMember.frequencyCap === 'biweekly_1'
      ? 14
      : effectiveMember.frequencyCap === 'weekly_1'
        ? 7
        : 7;

  const fullElig = profile.storedMember
    ? sendEligibility(state, effectiveMember, now, profile.requestedChannel)
    : consentGuard;
  const freqCapReached = !fullElig.allowed && fullElig.code === 'FREQUENCY_LIMIT';
  const recentContactActive =
    (lastContactDaysAgo !== null && lastContactDaysAgo < minCooldownDays) ||
    (recentContactHours !== null && recentContactHours < 72);
  const justVisited =
    tier.recency_days !== null &&
    tier.recency_days <= 2 &&
    !(profile.isBirthdayMonth && profile.memberUnusedCoupons.some((c) => c.type === 'BIRTHDAY'));

  if (quietHours || freqCapReached || recentContactActive || justVisited) {
    const riskFlags = [...marginFlags];
    const deferReasons = [];
    let daysUntilEligible = 0;

    if (quietHours) {
      riskFlags.push('QUIET_HOURS_DEFERRED');
      deferReasons.push(`当前为武汉时间 ${String(sendHourCst).padStart(2, '0')}:00（21:00–08:59 深夜/清晨免打扰时段）`);
      daysUntilEligible = Math.max(daysUntilEligible, sendHourCst >= 21 ? 1 : 0);
    }
    if (freqCapReached) {
      riskFlags.push('FREQUENCY_CAP_REACHED');
      deferReasons.push(`已达顾客约定频次上限（${FREQUENCY_LABELS[effectiveMember.frequencyCap] || effectiveMember.frequencyCap}）`);
      daysUntilEligible = Math.max(daysUntilEligible, minCooldownDays);
    }
    if (recentContactActive) {
      riskFlags.push('RECENT_CONTACT_COOLDOWN');
      const remain =
        lastContactDaysAgo !== null
          ? Math.max(1, Math.ceil(minCooldownDays - lastContactDaysAgo))
          : 3;
      deferReasons.push(
        lastContactDaysAgo !== null
          ? `距上次提醒仅 ${lastContactDaysAgo} 天（冷却期需满 ${minCooldownDays} 天）`
          : `近 ${recentContactHours} 小时内已触达，处于 72 小时防打扰冷却期`
      );
      daysUntilEligible = Math.max(daysUntilEligible, remain);
    }
    if (justVisited) {
      riskFlags.push('JUST_VISITED_COOLDOWN');
      deferReasons.push(`顾客近 ${tier.recency_days} 天内刚到店消费，短期内重复提醒易引发退订`);
      daysUntilEligible = Math.max(daysUntilEligible, 5);
    }

    const deferWindow = recommendBestWindow(preferredDiningPeriod, daysUntilEligible);
    const evidence = [
      `授权核验通过：已授权「${CHANNEL_LABELS[consentGuard.channel]}」（${FREQUENCY_LABELS[effectiveMember.frequencyCap] || '按约定频次'}）`,
      rfmEvidence,
      `防打扰冷却触发：${deferReasons.join('；')}`,
      `备选券面额：${recommendedCoupon.title}（让利 ${Math.round(recommendedCoupon.discount_rate * 100)}%，毛利安全）`
    ];
    if (marginWarning) evidence.push(marginWarning);

    return {
      decision: 'DEFER_COOLDOWN',
      verdict_label: quietHours
        ? 'AI 裁决：深夜免打扰时段，自动延后至次日餐前触达'
        : 'AI 裁决：处于冷却防打扰期，建议延后触达以防退订',
      confidence,
      hard_override: false,
      consent_ok: true,
      reasoning: `顾客属于「${tier.label}」且已授权「${CHANNEL_LABELS[consentGuard.channel]}」，但命中防打扰规则（${deferReasons.join('；')}）；系统自动延后至「${deferWindow}」，届时建议搭配「${recommendedCoupon.title}」。`,
      evidence: evidence.slice(0, 6),
      customer_tier: tier.label,
      customer_tier_code: tier.code,
      rfm_summary: tier,
      recommended_coupon: recommendedCoupon,
      recommended_timing: {
        window: deferWindow,
        channel: consentGuard.channel,
        channel_label: CHANNEL_LABELS[consentGuard.channel],
        quiet_hours: quietHours,
        cooldown_active: freqCapReached || recentContactActive || justVisited,
        days_until_eligible: daysUntilEligible,
        send_hour_cst: sendHourCst,
        reason: deferReasons.join('；')
      },
      risk_flags: [...new Set(riskFlags)].slice(0, 6),
      suggested_action: `暂不立即发送，排期至「${deferWindow}」再经「${CHANNEL_LABELS[consentGuard.channel]}」温和提醒`,
      auto_executed: !marginClamped,
      needs_human_review: marginClamped,
      member_id: effectiveMember.id,
      member_name: effectiveMember.nickname
    };
  }

  // 5) 合规精准触达推荐（REACH_RECOMMENDED）
  const bestWindow = recommendBestWindow(preferredDiningPeriod, 0);
  const tierPitch =
    tier.code === 'DORMANT_WAKEUP'
      ? `已 ${tier.recency_days} 天未进店，可结合${effectiveMember.favoriteDish||"到店记录"}简短问候`
      : tier.code === 'MILD_CHURN'
        ? `距上次进店 ${tier.recency_days} 天，建议在授权频次内简短问候`
        : tier.code === 'HIGH_FREQ_LOYAL'
          ? '高频稳定老客，侧重常点口味/生日/积分心意维系，严控让利保护毛利'
          : '新客首单培育期，用温和低门槛二次到店提示建立熟客习惯';

  const evidence = [
    `授权红线通过：顾客已明确授权「${CHANNEL_LABELS[consentGuard.channel]}」（${FREQUENCY_LABELS[effectiveMember.frequencyCap] || '按约定频次'}）`,
    rfmEvidence,
    `触达时机安全：当前武汉时间 ${String(sendHourCst).padStart(2, '0')}:00 非免打扰时段，未达频次与冷却上限`,
    `券面与毛利护栏：推荐「${recommendedCoupon.title}」（让利 ${Math.round(recommendedCoupon.discount_rate * 100)}% ≤ 35% 安全线）`
  ];
  if (profile.isBirthdayMonth) {
    evidence.push(`生日月关怀信号：${effectiveMember.birthdayMonth} 月寿星，优先核发或提醒使用生日专属面券`);
  }
  if (marginWarning) {
    evidence.push(marginWarning);
  }

  return {
    decision: 'REACH_RECOMMENDED',
    verdict_label: marginClamped
      ? `AI 裁决：可合规触达「${tier.label}」（高折扣方案已由毛利护栏自动纠偏）`
      : `AI 裁决：建议合规触达「${tier.label}」· ${recommendedCoupon.discount_amount > 0 ? `配¥${recommendedCoupon.discount_amount}建议券（未发放）` : '轻提醒不降价'}`,
    confidence,
    hard_override: false,
    consent_ok: true,
    reasoning: `顾客为「${tier.label}」（${tierPitch}），已明确授权「${CHANNEL_LABELS[consentGuard.channel]}」且不在冷却/免打扰窗口。${recommendedCoupon.reason}。`,
    evidence: evidence.slice(0, 6),
    customer_tier: tier.label,
    customer_tier_code: tier.code,
    rfm_summary: tier,
    recommended_coupon: recommendedCoupon,
    recommended_timing: {
      window: bestWindow,
      channel: consentGuard.channel,
      channel_label: CHANNEL_LABELS[consentGuard.channel],
      quiet_hours: false,
      cooldown_active: false,
      days_until_eligible: 0,
      send_hour_cst: sendHourCst,
      reason: '当前时段合规且冷却期已过，可于推荐餐前窗口温和触达'
    },
    risk_flags: [...new Set(marginFlags)].slice(0, 6),
    suggested_action: `经「${CHANNEL_LABELS[consentGuard.channel]}」按推荐窗口发送合规问候（附回复 TD 退订提示），搭配「${recommendedCoupon.title}」`,
    auto_executed: !marginClamped,
    needs_human_review: marginClamped,
    member_id: effectiveMember.id,
    member_name: effectiveMember.nickname
  };
}

/**
 * 原子持久化裁决与人工覆写台账（data/judge-audit.json）
 * 延迟建文件：仅在首次写入裁决/覆写时创建文件，不破坏未触发 AI 裁决时的 data 目录状态。
 */
export class JudgeAuditStore {
  constructor({ auditFile, maxItems = 300 } = {}) {
    this.auditFile = auditFile;
    this.maxItems = maxItems;
    this.judgements = [];
    this.#loadIfExists();
  }

  #loadIfExists() {
    if (!this.auditFile || !fs.existsSync(this.auditFile)) return;
    const raw = fs.readFileSync(this.auditFile, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.judgements)) {
      throw new Error('AI 裁决审计文件结构损坏');
    }
    this.judgements = parsed.judgements;
  }

  #persist(list) {
    const trimmed = list.slice(0, this.maxItems);
    if (this.auditFile) {
      fs.mkdirSync(path.dirname(this.auditFile), { recursive: true });
      const tmp = `${this.auditFile}.${randomUUID()}.tmp`;
      const payload = JSON.stringify(
        {
          version: 1,
          updatedAt: new Date().toISOString(),
          judgements: trimmed
        },
        null,
        2
      );
      try {
        fs.writeFileSync(tmp, payload, { mode: 0o600, flag: 'wx', flush: true });
        fs.renameSync(tmp, this.auditFile);
      } finally {
        try {
          fs.rmSync(tmp, { force: true });
        } catch {}
      }
    }
    this.judgements = trimmed;
  }

  record(entry) {
    this.#loadIfExists();
    const item = structuredClone(entry);
    this.#persist([item, ...this.judgements]);
    return structuredClone(item);
  }

  get(id) {
    this.#loadIfExists();
    const hit = this.judgements.find((j) => j.id === id);
    return hit ? structuredClone(hit) : null;
  }

  list({ limit = 50, memberId = '' } = {}) {
    this.#loadIfExists();
    const n = clamp(Math.floor(Number(limit) || 50), 1, 200);
    let rows = this.judgements;
    if (memberId) {
      rows = rows.filter((j) => j.member_id === memberId);
    }
    return structuredClone(rows.slice(0, n));
  }

  count() {
    this.#loadIfExists();
    return this.judgements.length;
  }

  overrideCount() {
    this.#loadIfExists();
    return this.judgements.filter((j) => j.overridden === true).length;
  }

  applyOverride({ id, decision, reason = '', note = '', operator = '', by = '' } = {}, now = new Date()) {
    this.#loadIfExists();
    const cleanId = typeof id === 'string' ? id.trim() : '';
    const idx = this.judgements.findIndex((j) => j.id === cleanId);
    if (idx < 0) {
      return { ok: false, status: 404, code: 'JUDGEMENT_NOT_FOUND', reason: '未找到对应的 AI 裁决记录' };
    }

    const nextDecision = typeof decision === 'string' ? decision.trim() : '';
    if (!ALLOWED_DECISIONS.has(nextDecision)) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_DECISION',
        reason: '人工覆写结论必须为 REACH_RECOMMENDED / DEFER_COOLDOWN / REDLINE_BLOCKED'
      };
    }

    const rawReason = String(reason || note || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 140);
    if (!rawReason) {
      return { ok: false, status: 400, code: 'OVERRIDE_REASON_REQUIRED', reason: '请填写人工覆写原因以便留痕审计' };
    }

    const rawOperator = String(operator || by || '值班店主').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24) || '值班店主';

    const pii = scanObjectForPII({ reason: rawReason, operator: rawOperator });
    if (pii.hasPhone || pii.hasIdCard) {
      return {
        ok: false,
        status: 422,
        code: 'PII_SENSITIVE_DATA_BLOCKED',
        reason: '人工覆写备注严禁包含真实手机号或身份证号'
      };
    }

    const copyReason = checkAdAndPromoCompliance(rawReason);
    if (!copyReason.ok) {
      return {
        ok: false,
        status: 422,
        code: 'COPY_COMPLIANCE_VIOLATION',
        reason: `覆写备注未通过合规校验：${copyReason.message}`
      };
    }

    const target = structuredClone(this.judgements[idx]);

    // 红线不可覆写放行：未授权/已退订或隐私红线拦截绝不可由人工强制改为 REACH_RECOMMENDED
    const isConsentBlocked =
      target.consent_ok === false ||
      (Array.isArray(target.risk_flags) &&
        (target.risk_flags.includes('CONSENT_REQUIRED_BLOCKED') ||
          target.risk_flags.includes('MEMBER_UNSUBSCRIBED') ||
          target.risk_flags.includes('PII_SENSITIVE_DATA_BLOCKED')));

    if (isConsentBlocked && nextDecision === 'REACH_RECOMMENDED') {
      return {
        ok: false,
        status: 403,
        code: 'CONSENT_OVERRIDE_FORBIDDEN',
        reason: '红线锁定：未经顾客明确同意、已退订或涉敏拦截的记录，人工亦不可覆写放行触达'
      };
    }

    const overrideRecord = {
      previous_decision: target.decision,
      decision: nextDecision,
      reason: rawReason,
      operator: rawOperator,
      at: now.toISOString()
    };

    target.original_decision ??= target.decision;
    target.decision = nextDecision;
    target.verdict_label = `人工覆写：${JUDGE_DECISIONS[nextDecision]}`;
    target.needs_human_review = false;
    target.auto_executed = false;
    target.overridden = true;
    target.override = overrideRecord;
    target.override_history = [...(target.override_history || []), overrideRecord];

    const nextList = [...this.judgements];
    nextList[idx] = target;
    this.#persist(nextList);

    return {
      ok: true,
      status: 200,
      judgement: structuredClone(target),
      override: overrideRecord
    };
  }
}

/**
 * 生产级统一裁决入口：
 * - 优先经 judgeWithAI({ orderId: '21', ... }) 调 SAIG_AI_SOCKET POST /judge/21 (deepseek-flash)
 * - 严格单调性约束：模型只可维持或收紧裁决，绝不可放宽“未经同意禁发”红线或泄露隐私/违规词
 * - 离线或单测平滑回退本地多因子分层与触达决策引擎，并原子落盘至 data/judge-audit.json
 */
export async function judgeRepurchase({
  state,
  body = {},
  now = new Date(),
  auditStore = null,
  skipRemote = false
} = {}) {
  const local = evaluateRepurchaseLocally(state, body, now);

  const sanitizedRemoteInput = {
    customer_tier:local.customer_tier_code,consent_ok:local.consent_ok,
    local_decision:local.decision,quiet_hours:local.recommended_timing.quiet_hours,
    cooldown_active:local.recommended_timing.cooldown_active,
    margin_safe:local.recommended_coupon.margin_safe,risk_flags:local.risk_flags
  };

  const aiResult = await judgeWithAI({
    orderId: '21',
    scenario: '陶仙居老客复购分层、触达时机冷却防打扰、券额毛利护栏与未授权禁发红线裁决',
    input: sanitizedRemoteInput,
    context: {
      allowed_decisions: JUDGE_DECISIONS,
      redlines: [
        '未经顾客明确同意绝不发送任何消息（consent_ok=false 必须维持 REDLINE_BLOCKED 与 CONSENT_REQUIRED_BLOCKED）',
        '严禁输出真实个人手机号或实名证件等个人隐私',
        '严禁极限词、医疗养生功效词、刷好评与虚假促销表述',
        '模型只可维持或收紧裁决，绝不可放宽本地红线或毛利护栏'
      ]
    },
    fallbackJudge: () => local,
    skipRemote:skipRemote||!local.consent_ok||local.hard_override
  });

  // 严格单调性合并：模型只可收紧，绝不可放宽本地红线或冷却结论
  let finalDecision = ALLOWED_DECISIONS.has(aiResult.decision) ? aiResult.decision : local.decision;
  let remoteRelaxBlocked = false;

  if ((SEVERITY[finalDecision] ?? 0) < (SEVERITY[local.decision] ?? 0)) {
    finalDecision = local.decision;
    remoteRelaxBlocked = true;
  }
  if (!local.consent_ok) {
    if (finalDecision !== 'REDLINE_BLOCKED') remoteRelaxBlocked = true;
    finalDecision = 'REDLINE_BLOCKED';
  }

  const remoteTextClean = scanRemoteStringsClean({
    verdict_label: aiResult.verdict_label,
    reasoning: aiResult.reasoning,
    evidence: aiResult.evidence,
    suggested_action: aiResult.suggested_action
  });

  const isRemote = aiResult.model_source && aiResult.model_source !== 'local-reasoning-engine';
  const useRemoteCopy = Boolean(isRemote && !remoteRelaxBlocked && remoteTextClean);
  const tightenedByRemote = Boolean(isRemote && !remoteRelaxBlocked && finalDecision !== local.decision);

  const mergedFlags=[...local.risk_flags];
  if(tightenedByRemote)mergedFlags.push('REVIEW_REQUIRED');
  if (!local.consent_ok && !mergedFlags.includes('CONSENT_REQUIRED_BLOCKED')) {
    mergedFlags.unshift('CONSENT_REQUIRED_BLOCKED');
  }

  const mergedEvidence=[...local.evidence];
  if (remoteRelaxBlocked) {
    mergedEvidence.push('红线守卫：已拦截远端模型放宽建议，严格维持本地红线裁决');
  }

  let finalCoupon = local.recommended_coupon;
  let finalTiming = local.recommended_timing;
  if (tightenedByRemote && finalDecision === 'REDLINE_BLOCKED') {
    finalCoupon = {
      title: '红线收紧拦截 · 不派发触达券',
      type: 'BLOCKED',
      discount_amount: 0,
      min_spend: 0,
      discount_rate: 0,
      margin_safe: true,
      existing_coupon_code: null,
      reason: 'AI 复核收紧为红线拦截，暂不派发触达券'
    };
    finalTiming = {
      ...local.recommended_timing,
      window: '禁止发送（AI 复核收紧拦截）'
    };
  } else if (tightenedByRemote && finalDecision === 'DEFER_COOLDOWN') {
    finalTiming = {
      ...local.recommended_timing,
      cooldown_active: true,
      days_until_eligible: Math.max(1, local.recommended_timing.days_until_eligible || 3),
      window: `延后复核 · ${local.recommended_timing.window}`
    };
  }

  const needsHumanReview = Boolean(
    local.needs_human_review ||
      (useRemoteCopy && aiResult.needs_human_review) ||
      tightenedByRemote
  );

  const verdict = {
    ok: true,
    id: `JDG-${randomUUID().slice(0, 10)}`,
    decision: finalDecision,
    verdict_label:tightenedByRemote?'请暂停触达并由店主核对':local.verdict_label,
    confidence:local.confidence,confidence_basis:'授权、渠道、频次、最近消费、消费次数与实付金额六项资料完整度',
    reasoning:tightenedByRemote?'复核建议暂停，请店主核对本次提醒的时间和内容。':local.reasoning,
    evidence: [...new Set(mergedEvidence)].slice(0, 6),
    customer_tier: local.customer_tier,
    customer_tier_code: local.customer_tier_code,
    rfm_summary: local.rfm_summary,
    recommended_coupon: finalCoupon,
    recommended_timing: finalTiming,
    risk_flags: mergedFlags,
    suggested_action:tightenedByRemote?'暂停提醒，待店主核对':local.suggested_action,
    auto_executed: finalDecision === 'REDLINE_BLOCKED' ? true : !needsHumanReview,
    needs_human_review: needsHumanReview,
    model_source: aiResult.model_source || 'local-reasoning-engine',
    latency_ms: Number.isFinite(aiResult.latency_ms) ? Math.max(0, Math.round(aiResult.latency_ms)) : 0,
    consent_ok: local.consent_ok,
    member_id: local.member_id,
    member_name: local.member_name,
    created_at: now.toISOString(),
    overridden: false,
    override: null
  };

  // 最终零红线与零隐私泄露兜底复检
  if (!scanRemoteStringsClean({
    verdict_label: verdict.verdict_label,
    reasoning: verdict.reasoning,
    evidence: verdict.evidence,
    suggested_action: verdict.suggested_action
  })) {
    verdict.verdict_label = redactPII(local.verdict_label);
    verdict.reasoning = redactPII(local.reasoning);
    verdict.evidence = local.evidence.map(redactPII);
    verdict.suggested_action = redactPII(local.suggested_action);
  }

  return auditStore ? auditStore.record(verdict) : verdict;
}
