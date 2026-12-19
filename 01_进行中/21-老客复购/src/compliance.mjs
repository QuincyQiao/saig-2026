/**
 * 陶仙居鱼籽炸酱面 · 合规硬拦截器
 * 红线 1：未经顾客明确同意绝不发任何消息（未勾选同意、选“不接收”或已退订一律硬拦截）
 * 红线 2：严禁极限词、医疗/养生/功效类表述、假评价/刷好评诱导
 */

export const FORBIDDEN_RULES = [
  {
    category: 'SUPERLATIVE',
    label: '极限词/绝对化用语',
    words: [
      '最正宗',
      '最地道', '第1', 'no1', '最好', '最佳', '最强', '最美味', '最受欢迎', '最鲜', '最香', '最优', '最实惠', '最便宜', '最划算', '首屈一指', '顶尖', '首选', '销量冠军',
      '最好吃',
      '第一',
      '全网第一',
      '武汉第一',
      '全城第一',
      '顶级',
      '极品',
      '绝对',
      '独家配方',
      '独家秘方',
      '唯一',
      '史上最',
      '国家级',
      '天花板',
      '冠军',
      '吊打',
      '秒杀',
      '绝无仅有',
      '极致',
      '无敌',
      '全城最',
      '全国最',
      '百年唯一',
      '100%纯天然'
    ]
  },
  {
    category: 'MEDICAL_EFFICACY',
    label: '医疗/养生/功效类说法',
    words: [
      '养胃',
      '护胃',
      '健脾', '健胃', '暖胃', '润肺', '补肾', '降三高', '降糖', '降压', '降脂', '通便', '抗氧化', '减脂', '助消化', '促进消化', '提高免疫', '增强体质', '治愈', '抗衰',
      '治病',
      '治疗',
      '预防',
      '免疫力',
      '增强免疫',
      '抗癌',
      '防癌',
      '抗衰老',
      '美容养颜',
      '滋补',
      '补血',
      '补气',
      '降血压',
      '降血糖',
      '降血脂',
      '减肥',
      '瘦身',
      '排毒',
      '安神',
      '助眠',
      '延年益寿',
      '保健',
      '药膳',
      '疗效',
      '功效',
      '调理肠胃',
      '祛湿',
      '消炎',
      '止痛',
      '补钙',
      '强身健体',
      '清热解毒',
      '养生'
    ]
  },
  {
    category: 'FAKE_REVIEW',
    label: '刷好评/假评价诱导',
    words: [
      '刷好评', '好评有礼', '好评返', '五星好评送', '虚假评价',
      '好评返现',
      '五星返现',
      '全五星送',
      '代写好评',
      '假评价',
      '刷单',
      '点赞返券',
      '好评送面'
    ]
  }
];

export const VALID_CONSENT_CHANNELS = new Set(['wechat', 'sms']);

export const CHANNEL_LABELS = {
  wechat: '微信服务通知',
  sms: '短信提醒',
  none: '不接收任何消息'
};

export const FREQUENCY_LABELS = {
  weekly_1: '每周最多 1 次',
  biweekly_1: '每两周最多 1 次',
  monthly_2: '每月最多 2 次',
  none: '不接收'
};

/**
 * 校验文案合规性（红线 2）
 * @param {string} text
 * @returns {{ ok: boolean, violations: Array<{ word: string, category: string, label: string, index: number }>, message: string }}
 */
export function validateCopyCompliance(text) {
  const raw = typeof text === 'string' ? text : '';
  const trimmed = raw.normalize('NFKC').replace(/[\p{Z}\p{C}\p{P}\p{S}]/gu, '').trim();
  if (!trimmed) {
    return {
      ok: false,
      violations: [
        {
          word: '(空文案)',
          category: 'EMPTY_COPY',
          label: '文案不能为空',
          index: 0
        }
      ],
      message: '发送内容不能为空'
    };
  }

  const normalized = trimmed.toLowerCase();
  const violations = [];
  const seen = new Set();

  for (const rule of FORBIDDEN_RULES) {
    for (const word of rule.words) {
      const idx = normalized.indexOf(word.toLowerCase().replaceAll('%', ''));
      if (idx !== -1 && !seen.has(word)) {
        seen.add(word);
        violations.push({
          word,
          category: rule.category,
          label: rule.label,
          index: idx
        });
      }
    }
  }

  if (violations.length > 0) {
    const summary = violations.map((v) => `「${v.word}」(${v.label})`).join('、');
    return {
      ok: false,
      violations,
      message: `文案触发红线拦截，包含禁用表述：${summary}`
    };
  }

  return {
    ok: true,
    violations: [],
    message: '文案合规校验通过（无极限词、无医疗养生功效词、无刷好评表述）'
  };
}

/**
 * 校验顾客消息授权（红线 1）
 * 未经顾客明确同意、选择“不接收”或已退订，一律硬拒绝。
 * @param {object|null|undefined} member
 * @param {string|null|undefined} requestedChannel
 * @returns {{ allowed: boolean, code: string, channel: string|null, reason: string }}
 */
export function assertCanSendMessage(member, requestedChannel = null) {
  if (!member) {
    return {
      allowed: false,
      code: 'MEMBER_NOT_FOUND',
      channel: null,
      reason: '未找到对应会员记录，禁止发送消息'
    };
  }

  if (member.status === 'unsubscribed' || member.unsubscribedAt) {
    return {
      allowed: false,
      code: 'MEMBER_UNSUBSCRIBED',
      channel: null,
      reason: `顾客「${member.nickname}」已退订消息提醒，红线硬拦截：绝不发送任何消息`
    };
  }

  if (member.status !== 'active' || member.consent !== true || member.frequencyCap === 'none') {
    return {
      allowed: false,
      code: 'CONSENT_REQUIRED',
      channel: null,
      reason: `顾客「${member.nickname}」未明确勾选同意接收消息，红线硬拦截：绝不发送任何消息`
    };
  }

  if (!VALID_CONSENT_CHANNELS.has(member.consentChannel)) {
    return {
      allowed: false,
      code: 'CHANNEL_DISABLED',
      channel: null,
      reason: `顾客「${member.nickname}」授权渠道为「不接收」，红线硬拦截：绝不发送任何消息`
    };
  }

  const effectiveChannel = requestedChannel ?? member.consentChannel;
  if (!VALID_CONSENT_CHANNELS.has(effectiveChannel)) {
    return {
      allowed: false,
      code: 'INVALID_CHANNEL',
      channel: null,
      reason: `发送渠道无效（${effectiveChannel}），禁止发送`
    };
  }

  if (requestedChannel && requestedChannel !== member.consentChannel) {
    return {
      allowed: false,
      code: 'CHANNEL_MISMATCH',
      channel: null,
      reason: `顾客「${member.nickname}」仅授权「${CHANNEL_LABELS[member.consentChannel]}」，不得改由「${CHANNEL_LABELS[requestedChannel] || requestedChannel}」发送`
    };
  }

  return {
    allowed: true,
    code: 'CONSENT_OK',
    channel: member.consentChannel,
    reason: `顾客已明确授权通过「${CHANNEL_LABELS[member.consentChannel]}」接收提醒`
  };
}
