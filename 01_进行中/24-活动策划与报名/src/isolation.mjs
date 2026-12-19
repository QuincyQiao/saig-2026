import crypto from 'node:crypto';

/**
 * 红线安全隔离模块：
 * 1. 每个活动拥有独立的 scopeToken，严格绑定 activityId；
 * 2. 禁止任何跨活动查询、导出、复用或跨活动发送提醒；
 * 3. 禁止二次营销或引流性质的群发提醒；
 * 4. 报名信息强制单次活动授权勾选，并对敏感联系方式进行最小化展示。
 */

const SCOPE_SECRET = process.env.ACTIVITY_SCOPE_SECRET || 'jiangan-moyi-cultural-scope-v1-local';

export const SECONDARY_MARKETING_PATTERNS = [
  /下期活动/,
  /下一期/,
  /其他活动/,
  /新活动推荐/,
  /跨活动/,
  /促销/,
  /优惠券/,
  /折扣/,
  /加微信群领/,
  /转发集赞/,
  /买一送一/,
  /新品上线/,
  /商业推广/,
  /年卡/,
  /会员充值/,
  /拉新/,
  /导流/,
  /拼团/
];

/**
 * 为活动生成唯一的、不可跨活动复用的作用域令牌
 */
export function generateScopeToken(activityId, nonce = crypto.randomBytes(12).toString('hex')) {
  const sig = crypto
    .createHmac('sha256', SCOPE_SECRET)
    .update(`${activityId}:${nonce}`)
    .digest('hex')
    .slice(0, 24);
  return `act_${activityId}_${nonce}_${sig}`;
}

/**
 * 解析并校验 scopeToken 是否属于目标 activityId
 */
export function verifyActivityScope(activity, providedToken) {
  if (!activity || !activity.id) {
    return {
      ok: false,
      code: 'ACTIVITY_NOT_FOUND',
      status: 404,
      message: '活动不存在。'
    };
  }
  if (!providedToken || typeof providedToken !== 'string') {
    return {
      ok: false,
      code: 'SCOPE_TOKEN_REQUIRED',
      status: 403,
      message: '安全拦截：缺少本活动专属隔离令牌（X-Activity-Scope-Token），禁止读取或操作报名数据。'
    };
  }
  if (providedToken !== activity.scopeToken) {
    const looksLikeOtherActivity = providedToken.startsWith('act_') && !providedToken.startsWith(`act_${activity.id}_`);
    return {
      ok: false,
      code: looksLikeOtherActivity ? 'CROSS_ACTIVITY_ACCESS_DENIED' : 'INVALID_SCOPE_TOKEN',
      status: 403,
      message: looksLikeOtherActivity
        ? '红线硬拦截：检测到跨活动令牌访问请求！报名信息严格按活动 ID 隔离，禁止跨活动查询、导出或复用。'
        : '安全拦截：活动隔离令牌无效，拒绝访问报名数据。'
    };
  }
  return { ok: true };
}

/**
 * 校验提醒内容是否包含二次营销、跨活动引流或非本次活动通知
 */
export function validateReminderMessage(message, activity) {
  const text = String(message || '').trim();
  if (!text) {
    return {
      ok: false,
      code: 'EMPTY_REMINDER_MESSAGE',
      status: 400,
      message: '提醒内容不能为空。'
    };
  }
  for (const pattern of SECONDARY_MARKETING_PATTERNS) {
    if (pattern.test(text)) {
      return {
        ok: false,
        code: 'SECONDARY_MARKETING_BLOCKED',
        status: 403,
        message: `红线硬拦截：提醒内容触发二次营销/跨活动引流规则（命中「${pattern.source}」），报名信息仅授权用于「${activity.title}」本次活动必要通知。`
      };
    }
  }
  return { ok: true };
}

/**
 * 对联系方式做最小化脱敏（若已是虚拟掩码号则保持，否则中间四位掩码）
 */
export function maskContact(contact) {
  const raw = String(contact || '').trim();
  if (!raw) return '未提供（虚拟）';
  if (/^\d{2,3}\*{4}\d{2,4}$/.test(raw)) return raw;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 11) {
    return `${digits.slice(0, 3)}****${digits.slice(7)}`;
  }
  if (raw.length > 4) {
    return `${raw.slice(0, 2)}****${raw.slice(-2)}`;
  }
  return '****';
}

/**
 * 计算联系方式的局部作用域哈希（含 activityId 加盐，防跨活动碰撞关联用户身份）
 */
// 同一号码的不同写法（空格、短横线、括号、+86/0086 前缀）视为同一人，防止换写法重复占位
function normalizeContact(contact, { legacy = false } = {}) {
  const original = String(contact || '').trim().toLowerCase().replace(/\s+/g, '');
  if (legacy) return original;
  const compact = original.normalize('NFKC');
  if (!/^\+?[\d()-]+$/.test(compact)) return original;
  const digits = compact.replace(/\D/g, '');
  const cn = digits.match(/^(?:0086|86)(1[3-9]\d{9})$/);
  return cn ? cn[1] : digits;
}

export function computeScopedContactHash(activityId, contact, options) {
  const normalized = normalizeContact(contact, options);
  return crypto
    .createHmac('sha256', `${SCOPE_SECRET}:contact:${activityId}`)
    .update(normalized)
    .digest('hex')
    .slice(0, 20);
}

/**
 * 构造安全审计条目
 */
export function createAuditEntry({ activityId, action, outcome, code, detail, actor = 'organizer' }) {
  return {
    id: `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    timestamp: new Date().toISOString(),
    activityId: activityId || 'GLOBAL',
    action,
    outcome, // 'ALLOWED' | 'BLOCKED'
    code,
    detail,
    actor
  };
}

/**
 * 跨活动参数探测：请求体或查询串里任何指向「其他活动」的字段都视为越权，
 * 覆盖导出合并、群发、导入复用、报名人信息复制等常见变体。
 */
const CROSS_SCALAR_KEYS = [
  'activityId',
  'targetActivityId',
  'fromActivityId',
  'sourceActivityId',
  'otherActivityId',
  'mergeActivityId',
  'reuseFromActivityId',
  'copyFromActivityId'
];
const CROSS_LIST_KEYS = ['activityIds', 'targetActivityIds', 'mergeWith', 'includeActivities'];
const CROSS_FLAG_KEYS = ['includeOtherActivities', 'broadcastAll', 'allActivities', 'crossActivity', 'reuseParticipants'];

function isTruthyFlag(v) {
  return v === true || v === 1 || v === 'true' || v === '1' || v === 'yes';
}

function toList(v) {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === 'string') return v.split(',').map((x) => x.trim()).filter(Boolean);
  return [];
}

export function detectCrossActivityRequest(activityId, { query = null, body = null } = {}) {
  const sources = [];
  if (query && typeof query.get === 'function') {
    const obj = {};
    for (const key of [...CROSS_SCALAR_KEYS, ...CROSS_LIST_KEYS, ...CROSS_FLAG_KEYS]) {
      const all = query.getAll(key);
      if (all.length) obj[key] = all.length === 1 ? all[0] : all;
    }
    sources.push(['query', obj]);
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) sources.push(['body', body]);

  for (const [where, src] of sources) {
    for (const key of CROSS_FLAG_KEYS) {
      if (isTruthyFlag(src[key])) return { where, param: key, value: String(src[key]) };
    }
    for (const key of CROSS_SCALAR_KEYS) {
      for (const v of toList(src[key])) {
        if (v !== activityId) return { where, param: key, value: v };
      }
    }
    for (const key of CROSS_LIST_KEYS) {
      const foreign = toList(src[key]).find((v) => v !== activityId);
      if (foreign) return { where, param: key, value: foreign };
    }
  }
  return null;
}

/**
 * 凭证号前缀（活动 ID 派生），用于识别 CSV 中混入的其他活动凭证
 */
export function ticketPrefixFor(activityOrId) {
  if (activityOrId && typeof activityOrId === 'object') {
    if (activityOrId.ticketPrefix) return String(activityOrId.ticketPrefix).toUpperCase();
    activityOrId = activityOrId.id;
  }
  return String(activityOrId || '').replace(/^act-/, '').slice(0, 4).toUpperCase();
}
