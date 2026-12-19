import {diningFacts,messageProblem,isSettled,exampleOrder} from '../lib/member-facts.mjs';
import { DAY, shopDate, shopMonth, shopYear, expiresOn } from './time.mjs';
import {
  CHANNEL_LABELS,
  FREQUENCY_LABELS,
  VALID_CONSENT_CHANNELS,
  assertCanSendMessage,
  validateCopyCompliance
} from './compliance.mjs';
import { MENU_ITEMS, POINTS_RULES } from './seed.mjs';

function round2(n) {
  return Math.round(n * 100) / 100;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

// 门店单笔金额上限同时限制达标发券循环，拒绝厘、负数及非十进制输入。
function validMoney(value) {
  return ['string', 'number'].includes(typeof value) && /^\d+(?:\.\d{1,2})?$/.test(String(value))
    && Number(value) > 0 && Number(value) <= 10000;
}

const validCap = cap => typeof cap === 'string' && cap !== 'none' && Object.hasOwn(FREQUENCY_LABELS, cap);

function sanitizeMockPhone(raw, seq) {
  return typeof raw === 'string' && /^模拟号-\d{1,6}$/.test(raw)
    ? raw : '模拟号-' + String(seq - 1000).padStart(4, '0');
}

function appendComplianceLog(state, entry, now) {
  const log = {
    id: `CL-${state.counters.logSeq++}`,
    createdAt: now.toISOString(),
    ...entry
  };
  state.complianceLogs.push(log);
  return log;
}

function issueCouponIfNotExists(state, member, spec, dedupeKey, now) {
  if (dedupeKey && state.coupons.some((c) => c.dedupeKey === dedupeKey)) {
    return null;
  }
  const seq = state.counters.couponSeq++;
  const prefix = spec.type === 'BIRTHDAY' ? 'TXJ-BD' : 'TXJ-JF';
  const code = `${prefix}-${member.id}-${seq}`;
  const coupon = {
    id: `CPN-${seq}`,
    code,
    memberId: member.id,
    type: spec.type,
    title: spec.title,
    minSpend: spec.minSpend,
    discountAmount: spec.discountAmount,
    status: 'unused',
    issuedAt: now.toISOString(),
    expiresAt: expiresOn(now, spec.validDays),
    usedAt: null,
    usedOrderId: null,
    redeemedAmount: 0,
    dedupeKey: dedupeKey || null
  };
  state.coupons.push(coupon);
  return coupon;
}

/**
 * 一步自愿入会
 */
export function enrollMember(state, payload = {}, now = new Date()) {
  const nickname = typeof payload.nickname === 'string' ? payload.nickname.trim() : '';
  if (!nickname) {
    return { ok: false, status: 400, code: 'NICKNAME_REQUIRED', reason: '请填写您的称呼（如：李阿姨、王先生）' };
  }
  if (nickname.length > 20) {
    return { ok: false, status: 400, code: 'NICKNAME_TOO_LONG', reason: '称呼请控制在 20 字以内' };
  }

  const birthdayMonth = ['string', 'number'].includes(typeof payload.birthdayMonth)
    ? Number(payload.birthdayMonth) : NaN;
  if (!Number.isInteger(birthdayMonth) || birthdayMonth < 1 || birthdayMonth > 12) {
    return { ok: false, status: 400, code: 'INVALID_BIRTHDAY_MONTH', reason: '请选择 1-12 月的生日月份' };
  }

  const favoriteDish =
    typeof payload.favoriteDish === 'string' && payload.favoriteDish.trim()
      ? payload.favoriteDish.trim()
      : '';
  const tasteNote =
    typeof payload.tasteNote === 'string' ? payload.tasteNote.trim().slice(0, 40) : '标准口味';

  // 严格授权判定：仅当顾客明确同意且选择有效通知渠道时，consent 才为 true
  const rawChannel = typeof payload.consentChannel === 'string' ? payload.consentChannel : 'none';
  const consent = payload.consent === true && VALID_CONSENT_CHANNELS.has(rawChannel)
    && (payload.frequencyCap === undefined || validCap(payload.frequencyCap));
  const consentChannel = consent ? rawChannel : 'none';
  const frequencyCap = consent ? payload.frequencyCap ?? 'biweekly_1' : 'none';
  const seq = state.counters.memberSeq++;
  const memberId = `M${seq}`;
  const mockPhone = sanitizeMockPhone(payload.mockPhone, seq);
  const nowIso = now.toISOString();

  const member = {
    id: memberId,
    nickname,
    mockPhone,
    isSimulated: true,
    favoriteDish,
    tasteNote: tasteNote || '标准口味',
    birthdayMonth,
    consent,
    consentChannel,
    frequencyCap,
    status: 'active',
    joinedAt: nowIso,
    unsubscribedAt: null,
    pointsBalance: POINTS_RULES.welcomePoints,
    totalPointsEarned: POINTS_RULES.welcomePoints,
    visitCount: 0,
    totalSpent: 0,
    lastVisitAt: null
  };

  state.members.push(member);

  const ledgerEntry = {
    id: `PL-${state.counters.ledgerSeq++}`,
    memberId,
    type: 'WELCOME',
    delta: POINTS_RULES.welcomePoints,
    balanceAfter: member.pointsBalance,
    orderId: null,
    note: '自愿入会赠送欢迎积分',
    createdAt: nowIso
  };
  state.pointsLedger.push(ledgerEntry);

  const newlyIssuedCoupons = [];
  const currentMonth = shopMonth(now);
  const currentYear = shopYear(now);
  if (birthdayMonth === currentMonth) {
    const bdCoupon = issueCouponIfNotExists(
      state,
      member,
      POINTS_RULES.birthdayCoupon,
      `${memberId}:BD:${currentYear}`,
      now
    );
    if (bdCoupon) newlyIssuedCoupons.push(bdCoupon);
  }

  appendComplianceLog(
    state,
    {
      type: consent ? 'CONSENT_GRANTED' : 'ENROLLED_NO_MSG',
      memberId,
      memberName: nickname,
      channel: consentChannel,
      detail: consent
        ? `顾客一步自愿入会，明确同意通过「${CHANNEL_LABELS[consentChannel]}」接收提醒（频次：${FREQUENCY_LABELS[frequencyCap]}）`
        : '顾客一步自愿入会（仅享积分与券，明确选择不接收任何提醒消息）'
    },
    now
  );

  return {
    ok: true,
    status: 201,
    member,
    ledgerEntry,
    newlyIssuedCoupons
  };
}

/**
 * 一键退订（实时同步至店主工作台，立即生效）
 */
export function unsubscribeMember(state, memberId, { source = 'h5_one_click', note = '' } = {}, now = new Date()) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) {
    return { ok: false, status: 404, code: 'MEMBER_NOT_FOUND', reason: '未找到该会员' };
  }

  const nowIso = now.toISOString();
  const prevChannel = member.consentChannel;
  member.consent = false;
  member.consentChannel = 'none';
  member.frequencyCap = 'none';
  member.status = 'unsubscribed';
  member.unsubscribedAt = member.unsubscribedAt || nowIso;

  const sourceLabel =
    source === 'reply_td'
      ? '顾客回复「TD/退订」触发一键退订'
      : '顾客在会员卡页面点击「一键退订」';

  const log = appendComplianceLog(
    state,
    {
      type: 'UNSUBSCRIBED',
      memberId: member.id,
      memberName: member.nickname,
      channel: 'none',
      detail: `${sourceLabel}（原渠道：${CHANNEL_LABELS[prevChannel] || '无'}），系统已立即禁止向该顾客发送任何消息${note ? `；备注：${note}` : ''}`
    },
    now
  );

  return {
    ok: true,
    status: 200,
    member,
    log
  };
}

/**
 * 顾客主动重新开启提醒授权（仅限顾客端主动操作）
 */
export function resubscribeMember(
  state,
  memberId,
  { consent, consentChannel, frequencyCap = 'biweekly_1' } = {},
  now = new Date()
) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) {
    return { ok: false, status: 404, code: 'MEMBER_NOT_FOUND', reason: '未找到该会员' };
  }
  if (consent !== true || !validCap(frequencyCap)) {
    return { ok: false, status: 403, code: 'CONSENT_REQUIRED', reason: '需顾客主动同意并选择频次' };
  }
  if (!VALID_CONSENT_CHANNELS.has(consentChannel)) {
    return { ok: false, status: 400, code: 'INVALID_CHANNEL', reason: '请选择微信服务通知或短信提醒' };
  }

  const cap = frequencyCap;
  member.consent = true;
  member.consentChannel = consentChannel;
  member.frequencyCap = cap;
  member.status = 'active';
  member.unsubscribedAt = null;

  const log = appendComplianceLog(
    state,
    {
      type: 'CONSENT_GRANTED',
      memberId: member.id,
      memberName: member.nickname,
      channel: consentChannel,
      detail: `顾客在手机端主动重新授权通过「${CHANNEL_LABELS[consentChannel]}」接收提醒（频次：${FREQUENCY_LABELS[cap]}）`
    },
    now
  );

  return {
    ok: true,
    status: 200,
    member,
    log
  };
}

/**
 * 顾客在消息收件箱模拟回复（回复 TD / 退订 / 取消 即刻触发退订）
 */
export function handleCustomerReply(state, memberId, text, now = new Date()) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) {
    return { ok: false, status: 404, code: 'MEMBER_NOT_FOUND', reason: '未找到该会员' };
  }
  const clean = typeof text === 'string' ? text.trim() : '';
  if (!clean) {
    return { ok: false, status: 400, code: 'EMPTY_REPLY', reason: '请输入回复内容' };
  }

  if (/^(td|t|退订|取消|停发|不收了|不再接收)$/i.test(clean)) {
    const res = unsubscribeMember(state, memberId, { source: 'reply_td', note: `回复内容：${clean}` }, now);
    return {
      ...res,
      action: 'UNSUBSCRIBED',
      replyFeedback: '已收到您的退订指令，陶仙居已立即停止向您发送任何消息提醒；您的积分与券到店仍可正常使用。'
    };
  }

  return {
    ok: true,
    status: 200,
    action: 'ACKNOWLEDGED',
    member,
    replyFeedback: `已收到您的留言「${clean}」。如需停止所有到店提醒，回复 TD 或点击上方「一键退订」即可立即生效。`
  };
}

/**
 * 券核销前置严格校验（有效期、未核销状态、归属、使用门槛、防超额）
 */
export function verifyCoupon(state, { memberId, couponCode, subtotal }, now = new Date()) {
  const code = typeof couponCode === 'string' ? couponCode.trim().toUpperCase() : '';
  if (!code) {
    return { ok: false, status: 400, code: 'COUPON_CODE_REQUIRED', reason: '请输入券码' };
  }

  if (!validMoney(subtotal)) {
    return { ok: false, status: 400, code: 'INVALID_SUBTOTAL', reason: '消费金额须为 0.01 至 10000 元，至多两位小数' };
  }

  const amount = Number(subtotal);
  const coupon = state.coupons.find((c) => c.code.toUpperCase() === code);
  if (!coupon) {
    return { ok: false, status: 404, code: 'COUPON_NOT_FOUND', reason: `未找到券码「${code}」` };
  }

  if (coupon.memberId !== memberId) {
    return {
      ok: false,
      status: 403,
      code: 'COUPON_OWNER_MISMATCH',
      reason: `券码「${code}」不属于当前选中的会员，不可跨人核销`,
      coupon
    };
  }

  if (coupon.status === 'used') {
    return {
      ok: false,
      status: 409,
      code: 'COUPON_ALREADY_USED',
      reason: `券码「${code}」已于 ${coupon.usedAt?.slice(0, 16).replace('T', ' ')} 在订单 ${coupon.usedOrderId} 中核销，严禁重复核销`,
      coupon
    };
  }

  const isExpired = coupon.status !== 'unused' || !(Date.parse(coupon.expiresAt) >= +now);
  if (isExpired) {
    return {
      ok: false,
      status: 400,
      code: 'COUPON_EXPIRED',
      reason: `券码「${code}」已过有效期（截止 ${String(coupon.expiresAt).slice(0, 10)}），不可核销`,
      coupon
    };
  }

  if (!(Date.parse(coupon.issuedAt) <= +now)) {
    return { ok: false, status: 400, code: 'COUPON_NOT_ACTIVE', reason: '该券尚未生效' };
  }
  if (amount < coupon.minSpend) {
    return {
      ok: false,
      status: 400,
      code: 'COUPON_THRESHOLD_NOT_MET',
      reason: `「${coupon.title}」需消费满 ¥${coupon.minSpend} 可用，当前消费仅 ¥${round2(amount)}`,
      coupon
    };
  }

  // 防超额核销：实减金额不能超过本单消费额
  const discountAmount = round2(Math.min(coupon.discountAmount, amount));
  const finalAmount = round2(amount - discountAmount);

  return {
    ok: true,
    status: 200,
    code: 'COUPON_VALID',
    reason: `核销校验通过：${coupon.title}，立减 ¥${discountAmount}`,
    coupon,
    discountAmount,
    finalAmount
  };
}

/**
 * 到店消费记账 + 原子化券核销 + 自动累计积分 + 达标自动发券/生日券
 */
export function createOrderAndRedeem(
  state,
  { memberId, items = [], subtotal, couponCode = '' } = {},
  now = new Date()
) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) {
    return { ok: false, status: 404, code: 'MEMBER_NOT_FOUND', reason: '未找到对应会员' };
  }

  if (!Array.isArray(items) || typeof couponCode !== 'string') {
    return { ok: false, status: 400, code: 'INVALID_ORDER', reason: '请核对明细与券码' };
  }
  let normalizedItems = [];
  let computedSubtotal = 0;

  if (items.length > 0) {
    for (const raw of items) {
      const qty = raw?.qty ?? 1;
      const price = validMoney(raw?.price) ? Number(raw.price) : NaN;
      const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
      if (!name || !Number.isFinite(price) || !Number.isSafeInteger(qty) || qty <= 0) {
        return { ok: false, status: 400, code: 'INVALID_ITEMS', reason: '菜品明细或数量无效' };
      }
      normalizedItems.push({ name, price: round2(price), qty });
      computedSubtotal += Math.round(price * 100) * qty;
    }
    computedSubtotal /= 100;
  } else {
    computedSubtotal = validMoney(subtotal) ? Number(subtotal) : NaN;
    if (Number.isFinite(computedSubtotal) && computedSubtotal > 0) {
      normalizedItems = [{ name: '门店堂食消费', price: computedSubtotal, qty: 1 }];
    }
  }

  if (!validMoney(computedSubtotal)) {
    return { ok: false, status: 400, code: 'INVALID_SUBTOTAL', reason: '消费金额须为 0.01 至 10000 元，至多两位小数' };
  }

  let redeemedCoupon = null;
  let discountAmount = 0;

  if (couponCode && String(couponCode).trim()) {
    const check = verifyCoupon(
      state,
      { memberId: member.id, couponCode: String(couponCode).trim(), subtotal: computedSubtotal },
      now
    );
    if (!check.ok) {
      // 如果因过期失败，顺带持久化标记该券为 expired
      if (check.code === 'COUPON_EXPIRED' && check.coupon && check.coupon.status === 'unused') {
        check.coupon.status = 'expired';
      }
      appendComplianceLog(
        state,
        {
          type: 'COUPON_REDEEM_BLOCKED',
          memberId: member.id,
          memberName: member.nickname,
          channel: 'pos',
          code: check.code,
          detail: `核销拦截（${String(couponCode).trim().toUpperCase()}）：${check.reason}`
        },
        now
      );
      return check;
    }
    redeemedCoupon = check.coupon;
    discountAmount = check.discountAmount;
  }

  // --- 原子更新开始 ---
  const nowIso = now.toISOString();
  const orderId = `ORD-${state.counters.orderSeq++}`;
  const finalAmount = round2(computedSubtotal - discountAmount);
  const pointsEarned = Math.floor(finalAmount / POINTS_RULES.yuanPerPoint);

  if (redeemedCoupon) {
    redeemedCoupon.status = 'used';
    redeemedCoupon.usedAt = nowIso;
    redeemedCoupon.usedOrderId = orderId;
    redeemedCoupon.redeemedAmount = discountAmount;
  }

  const prevTotalPoints = member.totalPointsEarned;
  member.pointsBalance += pointsEarned;
  member.totalPointsEarned += pointsEarned;
  member.visitCount += 1;
  member.totalSpent = round2(member.totalSpent + finalAmount);
  member.lastVisitAt = nowIso;

  const order = {
    id: orderId,
    memberId: member.id,
    memberName: member.nickname,
    items: normalizedItems,
    subtotal: computedSubtotal,
    discountAmount,
    finalAmount,
    couponIdUsed: redeemedCoupon ? redeemedCoupon.id : null,
    couponCodeUsed: redeemedCoupon ? redeemedCoupon.code : null,
    pointsEarned,
    createdAt: nowIso
  };
  state.orders.push(order);

  const ledgerEntry = {
    id: `PL-${state.counters.ledgerSeq++}`,
    memberId: member.id,
    type: 'EARN',
    delta: pointsEarned,
    balanceAfter: member.pointsBalance,
    orderId,
    note: redeemedCoupon
      ? `到店消费实付 ¥${finalAmount}（核销 ${redeemedCoupon.code} 减 ¥${discountAmount}）`
      : `到店消费实付 ¥${finalAmount}`,
    createdAt: nowIso
  };
  state.pointsLedger.push(ledgerEntry);

  // 自动发券逻辑 1：累计积分每跨过 100 分门槛自动发放满减回馈券
  const newlyIssuedCoupons = [];
  const step = POINTS_RULES.milestoneStep;
  const prevBucket = Math.floor(prevTotalPoints / step);
  const nextBucket = Math.floor(member.totalPointsEarned / step);
  for (let b = prevBucket + 1; b <= nextBucket; b++) {
    const milestone = b * step;
    const reward = issueCouponIfNotExists(
      state,
      member,
      POINTS_RULES.milestoneCoupon,
      `${member.id}:M${milestone}`,
      now
    );
    if (reward) newlyIssuedCoupons.push(reward);
  }

  // 自动发券逻辑 2：当月生日且今年尚未发放生日券，自动发放
  const currentMonth = shopMonth(now);
  const currentYear = shopYear(now);
  if (member.birthdayMonth === currentMonth) {
    const bd = issueCouponIfNotExists(
      state,
      member,
      POINTS_RULES.birthdayCoupon,
      `${member.id}:BD:${currentYear}`,
      now
    );
    if (bd) newlyIssuedCoupons.push(bd);
  }

  return {
    ok: true,
    status: 201,
    order,
    member,
    redeemedCoupon,
    ledgerEntry,
    newlyIssuedCoupons
  };
}

/**
 * 批量核发当月生日券（幂等去重：同一年同一人绝不重复发）
 */
export function issueBirthdayCouponsForMonth(state, now = new Date()) {
  const currentMonth = shopMonth(now);
  const currentYear = shopYear(now);
  const eligible = state.members.filter((m) => m.birthdayMonth === currentMonth);

  const issuedCoupons = [];
  let skippedCount = 0;

  for (const member of eligible) {
    const dedupeKey = `${member.id}:BD:${currentYear}`;
    const issued = issueCouponIfNotExists(state, member, POINTS_RULES.birthdayCoupon, dedupeKey, now);
    if (issued) {
      issuedCoupons.push({
        ...issued,
        memberName: member.nickname
      });
    } else {
      skippedCount += 1;
    }
  }

  return {
    ok: true,
    status: 200,
    month: currentMonth,
    year: currentYear,
    eligibleCount: eligible.length,
    issuedCount: issuedCoupons.length,
    skippedCount,
    issuedCoupons
  };
}

/**
 * 渲染个性化文案
 */
export function renderReminderCopy(templateContent, member, memberUnusedCoupons = []) {
  const couponSummary =
    memberUnusedCoupons.length > 0
      ? memberUnusedCoupons
          .slice(0, 2)
          .map(c=>c.title)
          .join('、')
      : '暂无可用券';

  return String(templateContent || '')
    .replaceAll('{name}', member.nickname)
    .replaceAll('{favoriteDish}', member.favoriteDish||'店内菜品')
    .replaceAll('{points}', String(member.pointsBalance))
    .replaceAll('{couponSummary}', couponSummary);
}

/**
 * 新增消息模板（强制通过红线 2 文案合规校验）
 */
export function createMessageTemplate(state, { name, scene = '日常到店', content } = {}, now = new Date()) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanContent = typeof content === 'string' ? content.trim() : '';
  if (!cleanName) {
    return { ok: false, status: 400, code: 'TEMPLATE_NAME_REQUIRED', reason: '请填写模板名称' };
  }

  const nameCheck = validateCopyCompliance(cleanName);
  const contentCheck = validateCopyCompliance(cleanContent);
  const sceneCheck = validateCopyCompliance(scene);
  if (!nameCheck.ok || !contentCheck.ok || !sceneCheck.ok) {
    const violations = [...nameCheck.violations, ...contentCheck.violations, ...sceneCheck.violations];
    const reason = [nameCheck, contentCheck, sceneCheck].find(check => !check.ok).message;
    appendComplianceLog(
      state,
      {
        type: 'BLOCKED_COPY',
        memberId: null,
        memberName: '模板管理',
        channel: 'template',
        code: 'COPY_COMPLIANCE_VIOLATION',
        detail: `保存模板「${cleanName}」被红线拦截：${reason}`
      },
      now
    );
    return {
      ok: false,
      status: 422,
      code: 'COPY_COMPLIANCE_VIOLATION',
      violations,
      reason
    };
  }

  const template = {
    id: `TPL-${String(state.counters.templateSeq++).padStart(2, '0')}`,
    name: cleanName,
    scene: typeof scene === 'string' && scene.trim() ? scene.trim() : '日常到店',
    content: cleanContent,
    createdAt: now.toISOString()
  };
  state.templates.push(template);

  return { ok: true, status: 201, template };
}

export function memberFacts(state,member,now=new Date()){
  const menu=state.menu||MENU_ITEMS;
  const h=diningFacts(state.orders,member,menu,now);
  const coupons=state.coupons.filter(c=>c.memberId===member.id&&c.status==='unused'&&!c.usedAt&&
    Date.parse(c.expiresAt)>=+now&&(!c.issuedAt||Date.parse(c.issuedAt)<=+now));
  const days=h.lastVisitAt?Math.floor((+now-Date.parse(h.lastVisitAt))/DAY):null;
  return {menu,coupons,days,balance:member.pointsBalance,birthday:member.birthdayMonth===shopMonth(now),
    dish:h.dish,source:h.source,purchases:h.count,netCents:h.amountCents,simulated:h.simulated,
    lastDishes:h.lastDishes,purchasedDishes:h.purchasedDishes,hours:state.shop?.hours||''};
}

export function sendEligibility(state, member, now, channel = null) {
  const guard = assertCanSendMessage(member, channel);
  if (!guard.allowed) return guard;
  const cap = member.frequencyCap;
  const monthly = cap === 'monthly_2';
  const cutoff = +now - (cap === 'weekly_1' ? 7 : 14) * DAY;
  const count = state.reminders.filter(r => r.memberId === member.id && r.status === 'sent' &&
    (monthly ? shopDate(Date.parse(r.createdAt)).slice(0, 7) === shopDate(now).slice(0, 7)
      : Date.parse(r.createdAt) > cutoff)).length;
  if (!validCap(cap) || count >= (monthly ? 2 : 1)) {
    return { allowed: false, code: 'FREQUENCY_LIMIT', channel: null, reason: '已到授权频次上限或频次无效，暂停提醒' };
  }
  return guard;
}

/**
 * 发送个性化到店提醒（双重红线硬拦截）
 * 1) 未经明确同意 / 已退订 / 渠道不匹配 -> 403 拒绝 + 记录 BLOCKED_SEND
 * 2) 含极限词 / 功效词 / 刷好评 -> 422 拒绝 + 记录 BLOCKED_COPY
 */
export function sendReminder(
  state,
  { memberId, templateId = null, customMessage = '', channel = null, checkOnly = false } = {},
  now = new Date()
) {
  const member = state.members.find((m) => m.id === memberId);

  // --- 红线 1：授权硬拦截 ---
  const consentGuard = sendEligibility(state, member, now, channel);
  if (!consentGuard.allowed) {
    const log = appendComplianceLog(
      state,
      {
        type: 'BLOCKED_SEND',
        memberId: member ? member.id : memberId || null,
        memberName: member ? member.nickname : '未知顾客',
        channel: channel || (member ? member.consentChannel : 'none'),
        code: consentGuard.code,
        detail: `拦截原因：${consentGuard.reason}`
      },
      now
    );
    return {
      ok: false,
      status: member ? 403 : 404,
      code: consentGuard.code,
      reason: consentGuard.reason,
      complianceLog: log
    };
  }

  // 组装最终发送内容
  const facts=memberFacts(state,member,now);
  let rawText = typeof customMessage === 'string' ? customMessage.trim() : '';
  if (!rawText && templateId) {
    const tpl = state.templates.find((t) => t.id === templateId);
    if (!tpl) {
      const reason = '未找到选中的消息模板';
      const code = 'TEMPLATE_NOT_FOUND';
      const complianceLog = appendComplianceLog(state, { type: 'BLOCKED_COPY', memberId, memberName: member.nickname,
        channel: consentGuard.channel, code, detail: reason }, now);
      return { ok: false, status: 422, code, reason, complianceLog };
    }
    rawText = tpl.content;
  }

  const renderedText = renderReminderCopy(rawText,{...member,favoriteDish:facts.dish},facts.coupons);

  // --- 红线 2：文案合规硬拦截 ---
  const copyCheck = validateCopyCompliance(renderedText);
  if (!copyCheck.ok) {
    const log = appendComplianceLog(
      state,
      {
        type: 'BLOCKED_COPY',
        memberId: member.id,
        memberName: member.nickname,
        channel: consentGuard.channel,
        code: 'COPY_COMPLIANCE_VIOLATION',
        detail: `拦截原因：${copyCheck.message}`
      },
      now
    );
    return {
      ok: false,
      status: 422,
      code: 'COPY_COMPLIANCE_VIOLATION',
      violations: copyCheck.violations,
      reason: copyCheck.message,
      complianceLog: log
    };
  }

  const issue=messageProblem(renderedText,facts);
  if(issue){
    const code='REMINDER_FACTS_CHANGED';
    const complianceLog=appendComplianceLog(state,{type:'BLOCKED_COPY',memberId,memberName:member.nickname,
      channel:consentGuard.channel,code,detail:issue},now);
    return {ok:false,status:422,code,reason:issue+'，请更新原稿再确认。',complianceLog};
  }
  if (checkOnly === true) {
    return { ok: true, status: 200, checkedOnly: true, reason: '预检通过，未发送' };
  }
  const reminder = {
    id: `REM-${state.counters.reminderSeq++}`,
    memberId: member.id,
    memberName: member.nickname,
    channel: consentGuard.channel,
    templateId: templateId || null,
    content: renderedText,
    status: 'sent',
    compliancePassed: true,
    simulated:true,
    createdAt: now.toISOString()
  };
  state.reminders.push(reminder);

  return {
    ok: true,
    status: 201,
    reminder
  };
}

// 在独立的待提交列表中逐人验证。失败时只保留审计，连提醒序号也不消耗。
export function sendBatch(state, payload, now = new Date()) {
  const items = payload.items ?? (Array.isArray(payload.memberIds)
    ? payload.memberIds.map(memberId => ({ memberId })) : null);
  if (!Array.isArray(items) || !items.length || items.length > 100 ||
      items.some(item => typeof item?.memberId !== 'string' || !item.memberId.trim()) ||
      new Set(items.map(item => item.memberId)).size !== items.length) {
    return { ok: false, status: 400, code: 'INVALID_BATCH', sentCount: 0, reason: '请选择 1 至 100 位不同会员' };
  }
  const staged = { ...state, counters: { ...state.counters }, reminders: [...state.reminders] };
  const checks = items.map(item => sendReminder(staged, {
    memberId: item.memberId,
    channel: payload.channel ?? item.channel,
    templateId: item.templateId ?? payload.templateId,
    customMessage: item.customMessage ?? payload.customMessage
  }, now));
  const blocked = checks.filter(r => !r.ok);
  if (blocked.length) {
    const status = blocked.some(r => r.status === 403 || r.code === 'MEMBER_NOT_FOUND') ? 403 : 422;
    return { ok: false, status, code: 'BATCH_BLOCKED', reason: '整批未发送，请核对下列会员',
      sentCount: 0, blockedCount: blocked.length,
      blocked: checks.flatMap((r, i) => r.ok ? [] : [{ memberId: items[i].memberId, ...r }]) };
  }
  state.reminders = staged.reminders;
  state.counters.reminderSeq = staged.counters.reminderSeq;
  return { ok: true, status: 201, sentCount: items.length, blockedCount: 0, reminders: checks.map(r => r.reminder) };
}

/**
 * 复购率与核心经营统计（支持逐人/逐笔原始流水下钻复核）
 */
export function computeAnalytics(
  state,
  { windowDays = 30, dormantThresholdDays = 21 } = {},
  now = new Date()
) {
  const days = Math.max(1, Math.min(365, Math.floor(Number(windowDays) || 30)));
  const dormantDays = Math.max(1, Number(dormantThresholdDays) || 21);

  const windowEndMs = now.getTime();
  const windowStartMs = windowEndMs - days * 86400000;
  const memberById = new Map(state.members.map((m) => [m.id, m]));

  // 1) 窗口内全部订单
  const sales=state.orders.filter(o=>isSettled(o,now));
  const windowOrders = sales
    .filter((o) => {
      const t = new Date(o.createdAt).getTime();
      return t >= windowStartMs && t <= windowEndMs;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  // 按会员聚合窗口内消费
  const byMemberWindow = new Map();
  for (const ord of windowOrders) {
    if (!byMemberWindow.has(ord.memberId)) {
      const m = memberById.get(ord.memberId);
      byMemberWindow.set(ord.memberId, {
        memberId: ord.memberId,
        nickname: m ? m.nickname : ord.memberName,
        mockPhone: m ? m.mockPhone : '',
        favoriteDish: m ? m.favoriteDish : '',
        orderCount: 0,
        totalSpent: 0,
        usedCouponCount: 0,
        orders: []
      });
    }
    const bucket = byMemberWindow.get(ord.memberId);
    bucket.orderCount += 1;
    bucket.totalSpent = round2(bucket.totalSpent + ord.finalAmount);
    if (ord.couponIdUsed) bucket.usedCouponCount += 1;
    bucket.orders.push(ord);
  }

  const allActiveBuyers = Array.from(byMemberWindow.values()).sort(
    (a, b) => b.orderCount - a.orderCount || b.totalSpent - a.totalSpent
  );
  const repeatBuyers = allActiveBuyers.filter((b) => b.orderCount >= 2);
  const singleBuyers = allActiveBuyers.filter((b) => b.orderCount === 1);

  const repurchaseRate =
    allActiveBuyers.length === 0 ? 0 : round4(repeatBuyers.length / allActiveBuyers.length);

  // 同一滚动窗口内按会员聚合。每一对相邻订单贡献一个间隔，单次消费不计入周期。
  const intervals = [];
  const rfm = allActiveBuyers.map(({ memberId, nickname, orders, orderCount, totalSpent }) => {
    const times = orders.map(o => Date.parse(o.createdAt));
    const gaps = times.slice(1).map((t, i) => (times[i] - t) / DAY);
    for (const gap of gaps) intervals.push(gap);
    return { memberId, nickname, recencyDays: Math.floor((windowEndMs - times[0]) / DAY),
      frequency: orderCount, monetary: totalSpent,
      cycleDays: gaps.length ? round1((times[0] - times.at(-1)) / DAY / gaps.length) : null };
  });
  intervals.sort((a, b) => a - b);
  const mid = Math.floor(intervals.length / 2);
  const cycle = {
    intervalCount: intervals.length,
    medianDays: intervals.length ? round1((intervals[mid] + intervals[intervals.length - 1 - mid]) / 2) : null,
    averageDays: intervals.length ? round1(intervals.reduce((a, b) => a + b, 0) / intervals.length) : null
  };

  // 2) 窗口客单价 (AOV)
  const totalRevenueWindow = round2(windowOrders.reduce((sum, o) => sum + o.finalAmount, 0));
  const aovValue = windowOrders.length === 0 ? 0 : round2(totalRevenueWindow / windowOrders.length);

  // 3) 核销带动复购提升（全周期核销过券的消费会员 vs 未核销过券的消费会员）
  const ordersByMemberAll = new Map();
  for (const ord of sales) {
    if (Date.parse(ord.createdAt) > windowEndMs) continue;
    if (!ordersByMemberAll.has(ord.memberId)) {
      ordersByMemberAll.set(ord.memberId, []);
    }
    ordersByMemberAll.get(ord.memberId).push(ord);
  }

  const couponCohortMembers = [];
  const nonCouponCohortMembers = [];

  for (const m of state.members) {
    const mOrders = (ordersByMemberAll.get(m.id) || []).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    if (mOrders.length === 0) continue; // 仅统计有消费记录的会员
    const hasRedeemedCoupon = mOrders.some((o) => Boolean(o.couponIdUsed));
    const entry = {
      memberId: m.id,
      nickname: m.nickname,
      mockPhone: m.mockPhone,
      totalOrders: mOrders.length,
      isRepeat: mOrders.length >= 2,
      totalSpent: round2(mOrders.reduce((s, o) => s + o.finalAmount, 0)),
      couponOrders: mOrders.filter((o) => Boolean(o.couponIdUsed)).length,
      orders: mOrders
    };
    if (hasRedeemedCoupon) {
      couponCohortMembers.push(entry);
    } else {
      nonCouponCohortMembers.push(entry);
    }
  }

  const couponRepeatCount = couponCohortMembers.filter((m) => m.isRepeat).length;
  const nonCouponRepeatCount = nonCouponCohortMembers.filter((m) => m.isRepeat).length;
  const couponRepeatRate =
    couponCohortMembers.length === 0 ? 0 : round4(couponRepeatCount / couponCohortMembers.length);
  const nonCouponRepeatRate =
    nonCouponCohortMembers.length === 0
      ? 0
      : round4(nonCouponRepeatCount / nonCouponCohortMembers.length);
  const liftPercentagePoints = round1((couponRepeatRate - nonCouponRepeatRate) * 100);

  const usedCoupons = state.coupons.filter((c) => c.status === 'used');
  const unusedValidCoupons = state.coupons.filter(
    (c) => c.status === 'unused' && new Date(c.expiresAt).getTime() >= windowEndMs
  );
  const expiredCoupons = state.coupons.filter(
    (c) => c.status === 'expired' || (c.status === 'unused' && new Date(c.expiresAt).getTime() < windowEndMs)
  );
  const totalDiscountGranted = round2(usedCoupons.reduce((sum, c) => sum + (c.redeemedAmount || 0), 0));

  // 4) 退订率与授权分布
  const unsubscribedMembers = state.members
    .filter((m) => m.status === 'unsubscribed')
    .map((m) => ({
      memberId: m.id,
      nickname: m.nickname,
      mockPhone: m.mockPhone,
      unsubscribedAt: m.unsubscribedAt,
      visitCount: m.visitCount,
      pointsBalance: m.pointsBalance
    }))
    .sort((a, b) => new Date(b.unsubscribedAt || 0).getTime() - new Date(a.unsubscribedAt || 0).getTime());

  const consentedActiveCount = state.members.filter(
    (m) => m.status === 'active' && m.consent === true && VALID_CONSENT_CHANNELS.has(m.consentChannel)
  ).length;
  const noConsentActiveCount = state.members.filter(
    (m) => m.status === 'active' && (!m.consent || m.consentChannel === 'none')
  ).length;
  const unsubscribeRate =
    state.members.length === 0 ? 0 : round4(unsubscribedMembers.length / state.members.length);

  // 5) 待唤醒老客名单（曾消费且距离最近一次到店超过 dormantDays 天）
  const dormantRegulars = state.members
    .filter((m) => m.lastVisitAt !== null)
    .map((m) => {
      const daysSinceLastVisit = Math.floor(
        (windowEndMs - new Date(m.lastVisitAt).getTime()) / 86400000
      );
      const unusedCoupons = state.coupons.filter(
        (c) =>
          c.memberId === m.id &&
          c.status === 'unused' &&
          new Date(c.expiresAt).getTime() >= windowEndMs
      );
      const canSend = sendEligibility(state, m, now).allowed;
      return {
        memberId: m.id,
        nickname: m.nickname,
        mockPhone: m.mockPhone,
        favoriteDish: m.favoriteDish,
        lastVisitAt: m.lastVisitAt,
        daysSinceLastVisit,
        visitCount: m.visitCount,
        pointsBalance: m.pointsBalance,
        unusedCouponsCount: unusedCoupons.length,
        unusedCouponCodes: unusedCoupons.map((c) => c.code),
        status: m.status,
        consent: m.consent,
        consentChannel: m.consentChannel,
        canSendReminder: canSend
      };
    })
    .filter((m) => m.daysSinceLastVisit >= dormantDays)
    .sort((a, b) => b.daysSinceLastVisit - a.daysSinceLastVisit);

  // 6) 近 N 天每日订单与复购订单趋势（供纯 SVG 图表渲染）
  const repeatMemberIdSet = new Set(repeatBuyers.map((b) => b.memberId));
  const dailyMap = new Map();
  for (let i = days; i >= 0; i--) {
    const d = new Date(windowEndMs - i * 86400000);
    const key = shopDate(d);
    dailyMap.set(key, { date: key, orders: 0, repeatOrders: 0, revenue: 0 });
  }
  for (const ord of windowOrders) {
    const key = shopDate(Date.parse(ord.createdAt));
    if (dailyMap.has(key)) {
      const item = dailyMap.get(key);
      item.orders += 1;
      if (repeatMemberIdSet.has(ord.memberId)) item.repeatOrders += 1;
      item.revenue = round2(item.revenue + ord.finalAmount);
    }
  }

  // 7) 合规统计摘要
  const complianceSummary = {
    blockedSendsCount: state.complianceLogs.filter((l) => l.type === 'BLOCKED_SEND').length,
    blockedCopyCount: state.complianceLogs.filter((l) => l.type === 'BLOCKED_COPY').length,
    blockedRedemptionsCount: state.complianceLogs.filter((l) => l.type === 'COUPON_REDEEM_BLOCKED').length,
    totalSentReminders: state.reminders.filter((r) => r.status === 'sent').length
  };

  return {
    rfm, cycle,
    exampleOrders:windowOrders.filter(exampleOrder).length,recordedOrders:windowOrders.filter(o=>!exampleOrder(o)).length,
    windowDays: days,
    windowStart: new Date(windowStartMs).toISOString(),
    windowEnd: new Date(windowEndMs).toISOString(),
    repurchase: {
      formula: `${days}天内到店消费≥2次的会员数 ÷ ${days}天内有消费的会员总数 × 100%`,
      repeatBuyersCount: repeatBuyers.length,
      activeBuyersCount: allActiveBuyers.length,
      rate: repurchaseRate,
      ratePercent: allActiveBuyers.length ? round1(100 * repeatBuyers.length / allActiveBuyers.length) : 0,
      repeatBuyers,
      singleBuyers,
      allActiveBuyers
    },
    aov: {
      formula: `${days}天内实付订单总额 ÷ ${days}天内总订单笔数`,
      totalRevenue: totalRevenueWindow,
      orderCount: windowOrders.length,
      value: aovValue,
      orders: windowOrders
    },
    couponLift: {
      formula: '核销过券会员历史复购率（累计≥2次占比） − 未核销券会员历史复购率',
      couponCohort: {
        totalMembers: couponCohortMembers.length,
        repeatMembers: couponRepeatCount,
        repeatRate: couponRepeatRate,
        repeatRatePercent: round1(couponRepeatRate * 100),
        members: couponCohortMembers
      },
      nonCouponCohort: {
        totalMembers: nonCouponCohortMembers.length,
        repeatMembers: nonCouponRepeatCount,
        repeatRate: nonCouponRepeatRate,
        repeatRatePercent: round1(nonCouponRepeatRate * 100),
        members: nonCouponCohortMembers
      },
      liftPercentagePoints,
      totalCouponsIssued: state.coupons.length,
      totalCouponsUsed: usedCoupons.length,
      unusedValidCouponsCount: unusedValidCoupons.length,
      expiredCouponsCount: expiredCoupons.length,
      redemptionRatePercent:
        state.coupons.length === 0 ? 0 : round1((usedCoupons.length / state.coupons.length) * 100),
      totalDiscountGranted
    },
    unsubscribe: {
      formula: '已退订会员数 ÷ 会员总数 × 100%',
      unsubscribedCount: unsubscribedMembers.length,
      totalMembers: state.members.length,
      consentedActiveCount,
      noConsentActiveCount,
      rate: unsubscribeRate,
      ratePercent: round1(unsubscribeRate * 100),
      unsubscribedMembers
    },
    dormantRegulars: {
      thresholdDays: dormantDays,
      totalCount: dormantRegulars.length,
      remindableCount: dormantRegulars.filter((m) => m.canSendReminder).length,
      blockedCount: dormantRegulars.filter((m) => !m.canSendReminder).length,
      list: dormantRegulars
    },
    dailyTrend: Array.from(dailyMap.values()),
    complianceSummary
  };
}

/**
 * 获取单个会员的完整档案（含订单、卡券、积分账本、消息收件箱、合规记录）
 */
export function getMemberDetail(state, memberId, now = new Date()) {
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return null;

  const nowMs = now.getTime();
  const coupons = state.coupons
    .filter((c) => c.memberId === memberId)
    .map((c) => {
      const effectiveStatus =
        c.status === 'unused' && new Date(c.expiresAt).getTime() < nowMs ? 'expired' : c.status;
      return { ...c, effectiveStatus };
    })
    .sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());

  const orders = state.orders
    .filter((o) => o.memberId === memberId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const pointsLedger = state.pointsLedger
    .filter((p) => p.memberId === memberId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const reminders = state.reminders
    .filter((r) => r.memberId === memberId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const complianceLogs = state.complianceLogs
    .filter((l) => l.memberId === memberId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const eligibility = sendEligibility(state, member, now);

  return {
    member,
    sendEligibility: eligibility,
    coupons,
    orders,
    pointsLedger,
    reminders,
    complianceLogs
  };
}
