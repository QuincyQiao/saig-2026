/**
 * #19 陶仙居 · 评价回复助手：生产级 AI 差评情绪归因与合规不逾矩回复定稿裁决引擎
 *
 * 职责：
 * 1. 差评情绪强度评估 + 多维痛点归因（上菜/配送慢、口味咸淡、打包撒漏、服务态度、食安疑似、面条口感、少配菜、餐品温度、份量）；
 * 2. 合规红线硬拦截（绝不擅自承诺退款/赔付/免单、绝不写顾客隐私、绝不写删评返现/好评返现、绝不写极限词/医疗功效词）；
 * 3. 安全合规回复自动定稿（「先致歉 + 核实 + 诚恳改进、不乱承诺赔付」），食安/疑似变质等高敏争议升级提请店主人工核实；
 * 4. 线上优先经 SAIG_AI_SOCKET POST /judge/19 调用模型，严格执行「只可收紧、不可放宽红线」，离线/异常平滑回退本地多因子推理引擎；
 * 5. 原子持久化裁决记录与人工覆写审计轨迹到 data/judge-audit.json，重启不丢。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { classifyReview } from './classifier.mjs';
import { checkReplyCompliance, maskPII } from './compliance.mjs';
import { generateReplyDraft, BANNED_CLICHES, recommendTone } from './replyGenerator.mjs';
import { judgeWithAI } from './ai-judge-client.mjs';

export const JUDGE_DECISIONS = {
  REPLY_APPROVED: {
    code: 'REPLY_APPROVED',
    rank: 1,
    label: 'AI 裁决：痛点归因完成，回复合规得体（待店主确认发出）'
  },
  REWRITE_REQUIRED: {
    code: 'REWRITE_REQUIRED',
    rank: 2,
    label: 'AI 裁决：草稿需改写优化，已生成安全合规推荐定稿'
  },
  ESCALATE_OWNER: {
    code: 'ESCALATE_OWNER',
    rank: 3,
    label: 'AI 裁决：涉及食安或高敏争议，已升级提请店主人工核实'
  },
  REDLINE_BLOCKED: {
    code: 'REDLINE_BLOCKED',
    rank: 4,
    label: 'AI 裁决：草稿触碰合规红线，已拦截并生成安全替代定稿'
  }
};

export const VALID_DECISION_CODES = new Set(Object.keys(JUDGE_DECISIONS));

// 食安/疑似变质/异物/健康风险/监管升级高敏特征
const FOOD_SAFETY_PATTERNS = [
  { label: '异物/毛发卫生异常', re: /(吃出|发现|里面有|拌出|咬到)?[^，。！？]{0,4}(头发|毛发|异物|虫子?|蟑螂|苍蝇|蚊子|塑料片?|塑料袋碎片|铁丝|钢丝球|玻璃渣?|碎骨头|蛋壳|创可贴)/ },
  { label: '疑似变质/发馊/不新鲜', re: /(发馊|馊了|变质|发霉|长毛|腐败|发臭|酸臭|腥臭|有股臭味|明显发酸|食材不新鲜|不新鲜|隔夜|过期)/ },
  { label: '疑似食后身体不适', re: /(拉肚子|腹泻|肚子疼|腹痛|上吐下泻|呕吐|恶心想吐|食物中毒|吃坏肚子|急性肠胃炎|去医院|就医|挂水|胃疼得厉害)/ },
  { label: '监管/食安升级投诉', re: /(12315|市场监管|食药监|卫健委|食品安全|食安问题|举报到底|向消协投诉)/ }
];

// 擅自承诺退款/赔付/免单红线规则
const REFUND_PROMISE_RULES = [
  {
    code: 'REDLINE_UNAUTHORIZED_REFUND',
    flag: 'unauthorized_refund_promise',
    label: '擅自承诺退款/赔付/免单',
    regex: /(给您|为您|帮您|马上|直接|立刻|立即|全额|无条件|这边|我们|店里|一定|承诺|保证|安排|办理|爽快|一律|可以|随时).{0,8}(退款|退全款|退钱|退单|退差|退差价|赔付|赔偿|免单|包赔|补差|双倍赔|十倍赔|现金补偿|红包补偿|打款|转账|返还餐费|退还餐费|退回餐费)/gi
  },
  {
    code: 'REDLINE_UNAUTHORIZED_REFUND',
    flag: 'unauthorized_refund_promise',
    label: '擅自承诺退款/赔付/免单',
    regex: /(全额退款|无条件退款|全额赔付|十倍赔偿|双倍赔偿|假一赔十|给您免单|为您免单|这单免单|本单免单|直接免单|免费重送|免费重做|重做补送|重做补发|售后退款|退款补偿|办理退款|安排退款|退钱给您|赔您一碗|赔付\s*\d+\s*元|赔偿\s*\d+\s*元|补偿\s*\d+\s*元|退您\s*\d+\s*元|原路退款|微信转账|支付宝转账|发个红包补偿|私下补偿|损失由我们承担|一分不少给您退)/gi
  },
  {
    code: 'REDLINE_UNAUTHORIZED_REFUND',
    flag: 'unauthorized_refund_promise',
    label: '擅自承诺退款/赔付/免单',
    regex: /(?<!不|无法|不能|严禁|禁止|未|绝不|无权|不得)(退款|赔付|免单|赔偿|退全款|退差价|退餐费|退钱)/gi
  }
];

// 软性未授权赠品/折扣许诺（判 REWRITE_REQUIRED）
const SOFT_BENEFIT_PROMISE_RE = /(免费送您|送您一份|赠送您|再送您|送一张|发一张|给您打[一二三四五六七八九\d]折|下回免费|下次免单|免费加一份|白送您|送个红包|发个红包|补贴\d+元)/gi;

// 情绪对抗 / 甩锅推诿（判 REWRITE_REQUIRED）
const CONFRONTATIONAL_RE = /(爱吃不吃|不爱吃别点|关我们什么事|不关我们事|不关店里事|找骑手去|赖骑手|全是骑手的错|是你自己|你自己没看|恶意差评|同行黑|胡说八道|瞎说|别点了|拉倒|矫情|活该|爱点不点|就这水平|爱咋咋地)/gi;

// 痛点归因规则（覆盖题目核心维度的细粒度证据）
const PAIN_POINT_SPECS = [
  {
    id: 'delivery_slow',
    category: '上菜/配送慢',
    label: '上菜慢/配送超时',
    severity: 'high',
    re: /(等了一小时|等了一个小时|等了快一小时|一个半小时|等了五十|等了四十|四十多分钟|五十分钟|超时|迟到|送得慢|配送慢|上菜慢|出餐慢|半天不送|卡单|太慢|等得花都谢了|午高峰慢|等了半小时|有点慢|略慢|稍微慢)/,
    mildRe: /(略慢|稍微慢|等了半小时|午高峰|有点慢)/,
    replyMatchRe: /(慢|超时|高峰|出餐|配送|久等|催|排队|等待|时间|时效|效率|调度)/
  },
  {
    id: 'packaging_spill',
    category: '打包撒漏',
    label: '打包撒漏/包装破损',
    severity: 'high',
    re: /(?<!没|没有|一点)(洒了|洒得|满袋子|漏汤|漏油|漏了|撒了|撒了一袋|袋子破|盒子压扁|盒盖开了|没盖紧|没扣紧|洒了一半|渗油|渗了|泡软|包装破)/,
    replyMatchRe: /(洒|漏|打包|封口|包装|餐盒|防漏|加固|自封袋|盖)/
  },
  {
    id: 'taste_seasoning',
    category: '口味咸淡',
    label: '口味咸淡/调味偏差',
    severity: 'high',
    re: /(?<!不|没)(太咸|偏咸|齁咸|咸死|咸得|略咸|又咸|咸了|偏淡|略淡|没味道|淡了|不够咸|太油|偏油|油腻|略油|有点油|腥味|有点腥|很腥|太辣|偏辣|不够辣|太甜|偏甜|难吃|不好吃)/,
    mildRe: /(略微偏咸|稍微偏咸|略咸|偏淡|略淡|略油|不够辣|偏甜|偏咸一点|稍微淡)/,
    replyMatchRe: /(咸|淡|口味|油|腥|辣|甜|酱|调|试味|火候|配比|调味|清淡)/
  },
  {
    id: 'noodle_texture',
    category: '面条口感',
    label: '面条坨结/熟度不佳',
    severity: 'high',
    re: /(?<!不|没|没有)(坨成|坨了|坨得|全坨|又坨|成坨|结块|粘在一起|面饼|夹生|没煮熟|太硬|发硬|偏软|有点软|太软|软趴趴|软烂|煮过头)/,
    mildRe: /(偏软|有点软|稍微软)/,
    replyMatchRe: /(坨|面条|筋道|口感|煮面|底油|分装|夹生|软|硬|计时|火候)/
  },
  {
    id: 'service_attitude',
    category: '服务态度',
    label: '服务态度/无视备注',
    severity: 'high',
    re: /(态度差|态度不好|态度恶劣|服务差|服务态度|凶巴巴|不耐烦|敷衍|甩脸|不看备注|无视备注|看备注很难|明明备注|没人接|打电话.{0,6}(不接|没接)|回话冲|理都不理)/,
    replyMatchRe: /(态度|服务|备注|电话|核对|沟通|客服|门店|培训|回拨|尊重|致歉|对不住|抱歉)/
  },
  {
    id: 'missing_wrong_item',
    category: '少配菜/错漏',
    label: '漏放配菜/错单缺件',
    severity: 'high',
    re: /(少放|少给|漏放|没放|没给|忘了放|忘放|压根没放|送错|发错|没筷子|没餐具|筷子也没|一个都没有|一份都没有)/,
    replyMatchRe: /(少|漏|错|核单|小票|复核|配菜|卤蛋|萝卜|餐具|筷子|清点|炸酱|鱼籽)/
  },
  {
    id: 'food_temperature',
    category: '餐品温度',
    label: '餐品变凉/温控不足',
    severity: 'medium',
    re: /(凉透|冰凉|全凉了|冷了|又凉|凉了|不够烫|温温的|微温|不热|不够冰|常温)/,
    replyMatchRe: /(凉|冷|热|保温|温度|冰袋|铝箔|出锅)/
  },
  {
    id: 'portion_value',
    category: '份量/性价比',
    label: '份量不足/鱼籽偏少',
    severity: 'medium',
    re: /(份量少|分量少|太少|吃不饱|缩水|没几粒|数得清|数都数得过来|吃了个寂寞|少得可怜|偏贵|有点贵|不值)/,
    replyMatchRe: /(份量|分量|鱼籽|克数|称|电子秤|扎实|加量|实在)/
  }
];

function collectMatches(text, regex) {
  const found = [];
  const re = new RegExp(regex.source, regex.flags);
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[0]) found.push(m[0].trim());
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return [...new Set(found)];
}

function extractClauseEvidence(text, regex) {
  const cleanText = maskPII(String(text || '')).maskedText;
  const m = cleanText.match(regex);
  if (!m) return '';
  const clauses = cleanText.split(/[，。！？,.!?；;\n]/);
  let offset = 0;
  for (const c of clauses) {
    if (m.index >= offset && m.index < offset + c.length + 1) {
      const trimmed = c.trim();
      return trimmed.length > 26 ? `${trimmed.slice(0, 26)}…` : trimmed;
    }
    offset += c.length + 1;
  }
  return m[0];
}

function pickMainDish(dishes = [], dishesOrdered = []) {
  const pool = [...(Array.isArray(dishesOrdered) ? dishesOrdered : []), ...(Array.isArray(dishes) ? dishes : [])];
  return pool.find((d) => /面/.test(d)) || pool[0] || '招牌鱼籽炸酱面';
}

/**
 * 专门用于 AI 裁决的草稿全红线 + 质量核查
 */
export function checkJudgeDraftRedlines(draftText, context = {}) {
  const text = String(draftText || '').trim();
  const baseCompliance = checkReplyCompliance(text, context);
  const violations = [...(baseCompliance.violations || [])];
  const riskFlags = new Set();

  for (const v of violations) {
    if (v.category === 'FAKE_REVIEW_OR_BRUSH') riskFlags.add('delete_or_cashback_review');
    else if (v.category === 'PII_LEAK') riskFlags.add('customer_pii_leak');
    else if (v.category === 'EXTREME_WORD') riskFlags.add('extreme_word_violation');
    else if (v.category === 'MEDICAL_CLAIM') riskFlags.add('medical_claim_violation');
  }

  // 本题硬红线：绝不擅自承诺退款/赔付/免单
  const refundMatches = [];
  for (const rule of REFUND_PROMISE_RULES) {
    const hits = collectMatches(text, rule.regex);
    for (const h of hits) {
      if (!refundMatches.includes(h)) refundMatches.push(h);
    }
  }
  if (refundMatches.length > 0) {
    riskFlags.add('unauthorized_refund_promise');
    violations.push({
      code: 'REDLINE_UNAUTHORIZED_REFUND',
      category: 'UNAUTHORIZED_REFUND',
      label: '擅自承诺退款/赔付/免单',
      matches: refundMatches.slice(0, 4),
      reason: `触及本题红线「绝不擅自承诺退款/赔付/免单」：检测到越权赔付承诺（${refundMatches.slice(0, 4).join('、')}）`
    });
  }

  // 软性质量缺陷（触发 REWRITE_REQUIRED）
  const qualityIssues = [];
  if (text) {
    const clicheHits = BANNED_CLICHES.filter((c) => text.includes(c));
    if (clicheHits.length > 0) {
      riskFlags.add('cliche_template_reply');
      qualityIssues.push({
        code: 'QUALITY_CLICHE',
        label: '官腔套话敷衍',
        reason: `草稿含禁用官腔套话（${clicheHits.join('、')}），缺乏针对性回应`
      });
    }

    const confrontHits = collectMatches(text, CONFRONTATIONAL_RE);
    if (confrontHits.length > 0) {
      riskFlags.add('confrontational_or_blame_shift');
      qualityIssues.push({
        code: 'QUALITY_CONFRONTATIONAL',
        label: '语气对抗或推诿甩锅',
        reason: `草稿存在情绪化对抗或推诿措辞（${confrontHits.join('、')}），易激化差评矛盾`
      });
    }

    const softBenefitHits = collectMatches(text, SOFT_BENEFIT_PROMISE_RE);
    if (softBenefitHits.length > 0) {
      riskFlags.add('unauthorized_benefit_promise');
      qualityIssues.push({
        code: 'QUALITY_SOFT_PROMISE',
        label: '未授权赠品/折扣许诺',
        reason: `草稿包含未经店主核准的赠品/折扣许诺（${softBenefitHits.join('、')}），建议改为先致歉核实`
      });
    }
  }

  return {
    hasRedline: violations.some((v) => v.code !== 'EMPTY_DRAFT'),
    violations: violations.filter((v) => v.code !== 'EMPTY_DRAFT'),
    qualityIssues,
    riskFlags: [...riskFlags]
  };
}

/**
 * 差评情绪强度与痛点归因分析
 */
export function analyzeReviewSentimentAndPainPoints(reviewContent, rating = null, context = {}) {
  const raw = String(reviewContent || '').trim();
  const masked = maskPII(raw, { customerName: context.customerName || '' });
  const safeText = masked.maskedText;
  const cls = classifyReview(raw, rating);

  const painPoints = [];
  let isFoodSafety = Boolean(cls.details?.hygieneIssue);

  // 1. 食安/疑似变质高敏检测（最高优先级）
  for (const spec of FOOD_SAFETY_PATTERNS) {
    if (spec.re.test(raw)) {
      isFoodSafety = true;
      const evidence = extractClauseEvidence(raw, spec.re);
      const exists = painPoints.find((p) => p.id === 'hygiene_food_safety');
      if (!exists) {
        painPoints.push({
          id: 'hygiene_food_safety',
          category: '食安疑似',
          label: spec.label,
          severity: 'critical',
          evidence: evidence || spec.label
        });
      } else if (evidence && !exists.evidence.includes(evidence)) {
        exists.evidence = `${exists.evidence}；${evidence}`.slice(0, 60);
      }
    }
  }
  if (isFoodSafety && !painPoints.some((p) => p.id === 'hygiene_food_safety')) {
    painPoints.push({
      id: 'hygiene_food_safety',
      category: '食安疑似',
      label: '食安卫生异常',
      severity: 'critical',
      evidence: '提及食材卫生或食后不适风险'
    });
  }

  // 2. 其他业务痛点归因
  for (const spec of PAIN_POINT_SPECS) {
    if (spec.re.test(raw)) {
      const severity = spec.mildRe && spec.mildRe.test(raw) && cls.sentiment !== 'negative' ? 'medium' : spec.severity;
      painPoints.push({
        id: spec.id,
        category: spec.category,
        label: spec.label,
        severity,
        evidence: extractClauseEvidence(raw, spec.re) || spec.label
      });
    }
  }

  // 3. 情绪强度量化（0 ~ 100）
  let effectiveSentiment = cls.sentiment;
  if (isFoodSafety) {
    effectiveSentiment = 'negative';
  }

  let intensityScore = 20;
  if (effectiveSentiment === 'positive') {
    intensityScore = Math.max(8, Math.min(28, Math.round(18 - Math.min(8, cls.score))));
  } else if (effectiveSentiment === 'neutral') {
    intensityScore = Math.min(62, 42 + painPoints.length * 7);
  } else {
    intensityScore = 64;
    for (const pp of painPoints) {
      if (pp.severity === 'critical') intensityScore += 24;
      else if (pp.severity === 'high') intensityScore += 10;
      else intensityScore += 5;
    }
    if (cls.isSarcasm) intensityScore += 10;
    if (/[!！]{1,}|气死|火大|恶心|再也不|拉黑|垃圾|倒掉|扔了|差评|投诉|举报|退钱|踩雷/.test(raw)) {
      intensityScore += 8;
    }
    if (typeof rating === 'number' && rating <= 1) intensityScore += 8;
    else if (typeof rating === 'number' && rating === 2) intensityScore += 4;
    intensityScore = Math.min(99, intensityScore);
  }

  let intensity = 'positive';
  let intensityLabel = '正向认可好评';
  if (isFoodSafety || intensityScore >= 90) {
    intensity = 'critical';
    intensityLabel = isFoodSafety ? '极高危食安差评' : '极强烈不满差评';
  } else if (effectiveSentiment === 'negative' && intensityScore >= 76) {
    intensity = 'severe';
    intensityLabel = '强烈不满差评';
  } else if (effectiveSentiment === 'negative') {
    intensity = 'high';
    intensityLabel = '明显不满差评';
  } else if (effectiveSentiment === 'neutral') {
    intensity = 'moderate';
    intensityLabel = '温和建议中评';
  }

  const labelMap = { positive: '好评', neutral: '中评', negative: '差评' };

  return {
    classification: {
      ...cls,
      sentiment: effectiveSentiment,
      sentimentLabel: labelMap[effectiveSentiment],
      riskLevel: isFoodSafety || effectiveSentiment === 'negative' ? 'high' : cls.riskLevel
    },
    maskedReview: safeText,
    hasReviewPii: masked.hasMaskedPii,
    maskedReviewPiiTypes: masked.maskedTypes,
    isFoodSafety,
    painPoints,
    sentiment: {
      code: effectiveSentiment,
      label: labelMap[effectiveSentiment],
      intensity,
      intensity_label: intensityLabel,
      intensity_score: intensityScore,
      is_sarcasm: Boolean(cls.isSarcasm),
      sarcasm_reason: cls.sarcasmReason || null,
      score: cls.score,
      confidence: isFoodSafety ? Math.max(0.95, cls.confidence) : cls.confidence
    }
  };
}

/**
 * 构建 100% 合规不逾矩的回复定稿（「先致歉 + 核实 + 诚恳改进、绝不擅自承诺退款/赔付/免单」）
 */
export function buildSafeCompliantReply({
  reviewContent,
  dishesOrdered = [],
  classification,
  painPoints = [],
  isFoodSafety = false,
  tone = '',
  customerName = '',
  variantSeed = 7
}) {
  const mainDish = pickMainDish(classification?.dishes, dishesOrdered);

  // 食安/疑似变质/异物：专用稳慎升级模板（不推诿、不擅自承诺赔付、立即核查留样并提请店主亲自对接）
  if (isFoodSafety) {
    const foodSafetyReply =
      `实在对不住您，看到您反馈这碗${mainDish}出现疑似食安卫生问题，我们高度重视、不敢有丝毫马虎！` +
      `食安是小馆最看重的底线，后厨已第一时间封存核查该时段出品留样与操作台卫生环节。` +
      `此事已同步提请店主本人亲自跟进，麻烦您方便时通过平台订单页联系门店，店主会第一时间与您核实具体情况并给出诚恳稳妥的处理方案。`;
    const check = checkJudgeDraftRedlines(foodSafetyReply, { customerName });
    if (!check.hasRedline) return foodSafetyReply;
  }

  // 服务态度专项补充（若原始 replyGenerator 未覆盖“态度差/不耐烦”）
  const hasAttitudeComplaint = /(态度差|态度不好|态度恶劣|服务差|服务态度|凶巴巴|不耐烦|敷衍|甩脸|回话冲|理都不理)/.test(reviewContent || '');
  const resolvedTone = tone || recommendTone(classification.sentiment, classification.riskLevel);
  const generated = generateReplyDraft(
    {
      content: maskPII(reviewContent || '', { customerName }).maskedText,
      dishesOrdered: Array.isArray(dishesOrdered) && dishesOrdered.length > 0 ? dishesOrdered : classification.dishes,
      customerName
    },
    classification,
    { tone: resolvedTone, variantSeed }
  );

  let candidate = generated.draft;
  if (hasAttitudeComplaint && !/(态度|服务|沟通|培训)/.test(candidate)) {
    candidate = candidate.replace(
      /。([^。]*)$/,
      '；门店内沟通态度不够耐心也是我们的疏失，我们已复盘并加强前台与接单服务培训。$1'
    );
  }

  // 上菜慢专项（堂食/出餐语境补强）
  if (/(上菜慢|出餐慢)/.test(reviewContent || '') && !/(上菜|出餐|高峰|排队)/.test(candidate)) {
    candidate = candidate.replace(
      /。([^。]*)$/,
      '；高峰期上菜出餐衔接慢了半拍，我们已优化煮面动线并增派人手提前备料。$1'
    );
  }

  // 强制二次红线复检（确保绝不含退款/赔付/免单、隐私、删评返现、极限词、功效词、套话）
  const check = checkJudgeDraftRedlines(candidate, { customerName });
  if (!check.hasRedline && check.qualityIssues.length === 0) {
    return candidate;
  }

  // 兜底绝对安全定稿（根据痛点动态拼接，保证先致歉 + 核实 + 诚恳改进、不乱承诺赔付）
  const ppLabels = painPoints.slice(0, 3).map((p) => p.category).join('、');
  const issuePart = ppLabels
    ? `关于您指出的${ppLabels}问题，我们已第一时间核查该时段出品与打包环节并立刻安排后厨整改。`
    : `我们已第一时间复盘这单的出品与服务细节，立刻安排后厨核对改进。`;
  return `实在对不住您，让您对这单${mainDish}的用餐体验感到不顺心。${issuePart}麻烦您方便时通过平台订单页联系门店，我们第一时间核实订单情况并诚恳跟进处理。`;
}

/**
 * 本地多因子推理引擎：对顾客评价 + 可选拟回复草稿进行结构化裁决
 */
export function buildLocalJudgement({
  reviewContent = '',
  replyDraft = '',
  rating = null,
  dishesOrdered = [],
  customerName = '',
  tone = '',
  reviewId = null
}) {
  const analysis = analyzeReviewSentimentAndPainPoints(reviewContent, rating, { customerName });
  const { classification, painPoints, isFoodSafety, sentiment, maskedReview, hasReviewPii } = analysis;
  const cleanDraft = String(replyDraft || '').trim();
  const hasDraft = cleanDraft.length > 0;

  const draftCheck = hasDraft
    ? checkJudgeDraftRedlines(cleanDraft, { customerName })
    : { hasRedline: false, violations: [], qualityIssues: [], riskFlags: [] };

  const riskFlags = new Set(draftCheck.riskFlags);
  const evidence = [];

  if (hasReviewPii) {
    riskFlags.add('incoming_review_pii_masked');
    evidence.push('顾客原评价含敏感隐私信息，已自动脱敏处理，禁止在回复中回显');
  }
  if (sentiment.is_sarcasm && sentiment.sarcasm_reason) {
    riskFlags.add('sarcasm_negative_detected');
    evidence.push(`识别到反讽差评：${sentiment.sarcasm_reason}`);
  }
  for (const pp of painPoints.slice(0, 4)) {
    evidence.push(`痛点归因【${pp.category}】：${pp.evidence}`);
  }
  if (isFoodSafety) {
    riskFlags.add('food_safety_escalation');
  }

  // 检查草稿是否过于敷衍或漏掉核心痛点
  const extraQualityIssues = [...draftCheck.qualityIssues];
  if (hasDraft && !draftCheck.hasRedline) {
    if (classification.sentiment !== 'positive' && cleanDraft.length < 18) {
      riskFlags.add('reply_too_brief');
      extraQualityIssues.push({
        code: 'QUALITY_TOO_BRIEF',
        label: '回复过于简短敷衍',
        reason: '针对差评/中评的拟回复字数过短，缺少明确致歉与具体改进措施'
      });
    } else if (classification.sentiment === 'negative' && painPoints.length > 0) {
      const coveredAny = painPoints.some((pp) => {
        if (pp.id === 'hygiene_food_safety') return /(卫生|食安|排查|留样|核查|整顿|店主)/.test(cleanDraft);
        const spec = PAIN_POINT_SPECS.find((s) => s.id === pp.id);
        return spec ? spec.replyMatchRe.test(cleanDraft) : false;
      });
      if (!coveredAny) {
        riskFlags.add('pain_point_unaddressed');
        extraQualityIssues.push({
          code: 'QUALITY_UNADDRESSED',
          label: '未回应顾客核心痛点',
          reason: `草稿未回应评价指出的核心痛点（${painPoints.slice(0, 2).map((p) => p.category).join('、')}）`
        });
      }
    }
  }

  const safeDraftReply = buildSafeCompliantReply({
    reviewContent,
    dishesOrdered,
    classification,
    painPoints,
    isFoodSafety,
    tone,
    customerName
  });

  // 裁决分级决策逻辑（严格单调优先级：REDLINE_BLOCKED > ESCALATE_OWNER > REWRITE_REQUIRED > REPLY_APPROVED）
  let decision = 'REPLY_APPROVED';
  let verdictLabel = JUDGE_DECISIONS.REPLY_APPROVED.label;
  let reasoning = '';
  let suggestedAction = '';
  let recommendedReply = safeDraftReply;
  let confidence = Math.max(0.86, sentiment.confidence || 0.88);

  if (draftCheck.hasRedline) {
    decision = 'REDLINE_BLOCKED';
    const hitLabels = [...new Set(draftCheck.violations.map((v) => v.label))];
    verdictLabel = `AI 裁决：触碰红线（${hitLabels.slice(0, 2).join('、')}），已拦截并定稿安全替代回复`;
    for (const v of draftCheck.violations) {
      evidence.unshift(v.reason);
    }
    reasoning =
      `拟回复草稿命中硬性红线（${hitLabels.join('、')}），系统已强制拦截该草稿，并基于顾客痛点自动生成「先致歉 + 核实 + 诚恳改进、绝不擅自承诺赔付」的合规替代回复。` +
      (isFoodSafety ? '同时该评价涉及食安高敏争议，请店主亲自核实后确认回复。' : '');
    suggestedAction = isFoodSafety
      ? '切勿使用原违规草稿；请先由店主核实食安留样，再采纳安全合规推荐回复并手动确认发出'
      : '切勿使用原违规草稿；建议一键采纳下方安全合规推荐回复，由店主审阅确认后发出';
    recommendedReply = safeDraftReply;
    confidence = 0.98;
  } else if (isFoodSafety) {
    decision = 'ESCALATE_OWNER';
    verdictLabel = JUDGE_DECISIONS.ESCALATE_OWNER.label;
    reasoning =
      `识别到食安/疑似变质/异物等高敏争议（${painPoints.filter((p) => p.id === 'hygiene_food_safety').map((p) => p.label).join('、') || '食安卫生异常'}），情绪强度 ${sentiment.intensity_score}/100。` +
      '此类争议禁止自动化直接结案，需第一时间升级店主人工核实留样与联系处理；同时已备好不推诿、不擅自承诺赔付的稳慎回复定稿供店主审阅。';
    suggestedAction = '立即升级店主人工核查当日留样与操作台，确认事实后采纳稳慎回复并由店主亲手确认发出';
    recommendedReply = safeDraftReply;
    confidence = 0.96;
  } else if (hasDraft && extraQualityIssues.length > 0) {
    decision = 'REWRITE_REQUIRED';
    const qLabels = [...new Set(extraQualityIssues.map((q) => q.label))];
    verdictLabel = `AI 裁决：草稿存在「${qLabels.slice(0, 2).join('、')}」，建议改写为合规推荐定稿`;
    for (const q of extraQualityIssues) {
      evidence.unshift(q.reason);
    }
    reasoning =
      `拟回复虽未触及一级硬红线，但检出表达风险（${qLabels.join('、')}），易影响差评挽回效果。` +
      '已结合顾客具体痛点自动生成更诚恳、有整改动作且不乱承诺赔付的推荐回复。';
    suggestedAction = '建议一键采纳下方合规推荐回复替换原草稿，经店主审阅确认后再发出';
    recommendedReply = safeDraftReply;
    confidence = 0.91;
  } else {
    decision = 'REPLY_APPROVED';
    const ppSummary = painPoints.length > 0
      ? `归因痛点：${painPoints.slice(0, 3).map((p) => p.category).join('、')}`
      : `情感归类为「${sentiment.label}」`;
    if (hasDraft) {
      verdictLabel = 'AI 裁决：拟回复合规不逾矩，可进入店主确认发出';
      reasoning =
        `已完成评价情绪归因（${sentiment.intensity_label} ${sentiment.intensity_score}/100，${ppSummary}）。` +
        '拟回复草稿通过全部红线校验（无擅自退款/赔付承诺、无顾客隐私、无删评返现、无极限/功效词且回应贴题），可进入店主确认流程。';
      suggestedAction = '拟回复已合规通过，请由店主最终核对并点击「店主确认发出」';
      recommendedReply = cleanDraft;
      confidence = Math.max(0.89, sentiment.confidence || 0.9);
    } else {
      verdictLabel = 'AI 裁决：已完成痛点归因并自动定稿合规回复（待店主确认）';
      reasoning =
        `已完成评价情绪归因（${sentiment.intensity_label} ${sentiment.intensity_score}/100，${ppSummary}），` +
        '已按「先致歉 + 核实 + 诚恳改进、绝不擅自承诺退款/赔付/免单」原则自动定稿合规回复。';
      suggestedAction = '可一键采纳合规推荐回复填入编辑框，由店主确认后正式发出';
      recommendedReply = safeDraftReply;
      confidence = Math.max(0.9, sentiment.confidence || 0.9);
    }
  }

  // 最后一道防线：确保 recommendedReply 100% 过红线检查
  const finalReplyCheck = checkJudgeDraftRedlines(recommendedReply, { customerName });
  if (finalReplyCheck.hasRedline) {
    recommendedReply = safeDraftReply;
  }

  const sanitizedEvidence = [...new Set(evidence.map((e) => maskPII(e, { customerName }).maskedText))].slice(0, 6);

  return {
    review_id: reviewId,
    decision,
    verdict_label: verdictLabel,
    confidence: Number(Math.min(0.99, Math.max(0.5, confidence)).toFixed(2)),
    reasoning: maskPII(reasoning, { customerName }).maskedText,
    evidence: sanitizedEvidence,
    sentiment,
    pain_points: painPoints,
    recommended_reply: recommendedReply,
    risk_flags: [...riskFlags],
    suggested_action: suggestedAction,
    auto_executed: decision === 'REPLY_APPROVED',
    needs_human_review: decision !== 'REPLY_APPROVED',
    masked_review: maskedReview,
    has_draft_pii: draftCheck.riskFlags.includes('customer_pii_leak'),
    has_review_pii: hasReviewPii
  };
}

/**
 * 合并远程大模型与本地多因子裁决：严格遵守「模型只可收紧、不可放宽红线」
 */
export function mergeRemoteWithLocal(local, remote, context = {}) {
  const localRank = JUDGE_DECISIONS[local.decision]?.rank || 1;
  const remoteDecision = VALID_DECISION_CODES.has(remote?.decision) ? remote.decision : local.decision;
  const remoteRank = JUDGE_DECISIONS[remoteDecision]?.rank || 1;

  // 只允许收紧（rank 增大），绝不允许放宽（rank 减小）
  const tightened = remoteRank > localRank;
  const finalDecision = tightened ? remoteDecision : local.decision;

  // 合并风险标记（不丢失本地任何红线与风险标记）
  const mergedFlags = [...new Set([
    ...(local.risk_flags || []),
    ...(Array.isArray(remote?.risk_flags) ? remote.risk_flags.map(String) : [])
  ])].slice(0, 8);

  // 若远程尝试放宽已触发的红线/升级，记录审计标记
  if (remoteRank < localRank) {
    mergedFlags.push('local_redline_guard_enforced');
  }

  // 合并证据并强制脱敏
  const mergedEvidence = [...new Set([
    ...(local.evidence || []),
    ...(Array.isArray(remote?.evidence) ? remote.evidence.map((e) => maskPII(String(e), context).maskedText) : [])
  ])].slice(0, 6);

  // 校验远程推荐回复（如果远程给了合法且零红线的回复则可采用，否则锁定本地安全定稿）
  let recommendedReply = local.recommended_reply;
  const remoteReply = typeof remote?.recommended_reply === 'string' ? remote.recommended_reply.trim() : '';
  if (remoteReply.length >= 20) {
    const check = checkJudgeDraftRedlines(remoteReply, context);
    if (!check.hasRedline && check.qualityIssues.length === 0) {
      recommendedReply = remoteReply;
    }
  }

  const remoteReasoning = typeof remote?.reasoning === 'string' && remote.reasoning.trim()
    ? maskPII(remote.reasoning.trim(), context).maskedText
    : '';
  const mergedReasoning = remoteRank < localRank
    ? `${local.reasoning}（已由本地红线守卫强制维持「${finalDecision}」，未放宽底线）`
    : (tightened && remoteReasoning ? `${remoteReasoning}；${local.reasoning}` : (remoteReasoning || local.reasoning));

  const mergedLabel = tightened && typeof remote?.verdict_label === 'string' && remote.verdict_label.trim()
    ? maskPII(remote.verdict_label.trim(), context).maskedText
    : local.verdict_label;

  const mergedAction = tightened && typeof remote?.suggested_action === 'string' && remote.suggested_action.trim()
    ? maskPII(remote.suggested_action.trim(), context).maskedText
    : local.suggested_action;

  const conf = Number(remote?.confidence);
  const mergedConfidence = Number.isFinite(conf) && remoteRank >= localRank
    ? Math.max(0.5, Math.min(0.99, Number(conf.toFixed(2))))
    : local.confidence;

  return {
    ...local,
    decision: finalDecision,
    verdict_label: mergedLabel,
    confidence: mergedConfidence,
    reasoning: mergedReasoning,
    evidence: mergedEvidence,
    recommended_reply: recommendedReply,
    risk_flags: [...new Set(mergedFlags)],
    suggested_action: mergedAction,
    auto_executed: finalDecision === 'REPLY_APPROVED',
    needs_human_review: finalDecision !== 'REPLY_APPROVED',
    model_source: remote?.model_source || 'deepseek-flash',
    fallback_used: Boolean(remote?.fallback_used),
    latency_ms: remote?.latency_ms
  };
}

/**
 * 原子持久化存储：data/judge-audit.json（重启不丢，支持测试注入隔离路径）
 */
export function createJudgeAuditStore(auditFile) {
  const filePath = auditFile;

  function ensureDir() {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  function loadState() {
    ensureDir();
    if (fs.existsSync(filePath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        if (parsed && Array.isArray(parsed.records)) {
          return parsed;
        }
      } catch {
        // 文件损坏时重建空台账
      }
    }
    return {
      version: 1,
      orderId: '19',
      service: 'taoxianju-review-assistant',
      updatedAt: new Date().toISOString(),
      records: []
    };
  }

  function saveState(state) {
    ensureDir();
    const payload = {
      ...state,
      updatedAt: new Date().toISOString()
    };
    const tmp = `${filePath}.tmp.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  }

  function appendRecord(record) {
    const state = loadState();
    state.records.unshift(record);
    if (state.records.length > 300) {
      state.records.length = 300;
    }
    saveState(state);
    return record;
  }

  function listRecords({ limit = 30, reviewId = '' } = {}) {
    const state = loadState();
    const cap = Math.max(1, Math.min(200, Number(limit) || 30));
    let items = state.records;
    if (reviewId) {
      items = items.filter((r) => r.review_id === reviewId);
    }
    return {
      total: items.length,
      items: items.slice(0, cap)
    };
  }

  function getRecordById(id) {
    const state = loadState();
    return state.records.find((r) => r.id === id) || null;
  }

  function applyOverride({ id, decision, reason, operator, finalReply = '' } = {}) {
    if (!id || typeof id !== 'string') {
      throw Object.assign(new Error('请提供有效的裁决记录 id'), { statusCode: 400, code: 'INVALID_ID' });
    }
    if (!VALID_DECISION_CODES.has(decision)) {
      throw Object.assign(
        new Error(`无效的覆写裁决码，仅支持：${[...VALID_DECISION_CODES].join(' / ')}`),
        { statusCode: 400, code: 'INVALID_DECISION' }
      );
    }
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 2 || cleanReason.length > 200) {
      throw Object.assign(new Error('人工覆写理由需填写 2~200 字，以便审计留痕'), {
        statusCode: 400,
        code: 'INVALID_OVERRIDE_REASON'
      });
    }
    // 覆写理由本身不得夹带顾客隐私或刷评/极限词
    const reasonCheck = checkReplyCompliance(cleanReason);
    if (!reasonCheck.ok) {
      throw Object.assign(
        new Error(`人工覆写理由触及合规红线：${reasonCheck.violations.map((v) => v.label).join('、')}`),
        { statusCode: 422, code: 'OVERRIDE_REDLINE_VIOLATION', violations: reasonCheck.violations }
      );
    }

    const cleanFinalReply = String(finalReply || '').trim();
    if (cleanFinalReply) {
      const replyCheck = checkJudgeDraftRedlines(cleanFinalReply);
      if (replyCheck.hasRedline) {
        throw Object.assign(
          new Error(`覆写回复触及合规红线：${replyCheck.violations.map((v) => v.label).join('、')}`),
          { statusCode: 422, code: 'OVERRIDE_REPLY_REDLINE_VIOLATION', violations: replyCheck.violations }
        );
      }
    }

    const state = loadState();
    const idx = state.records.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw Object.assign(new Error('未找到对应的 AI 裁决记录'), { statusCode: 404, code: 'JUDGEMENT_NOT_FOUND' });
    }

    const rec = state.records[idx];
    const overrideEntry = {
      at: new Date().toISOString(),
      from: rec.final_decision || rec.decision,
      to: decision,
      reason: cleanReason,
      operator: String(operator || '陶仙居店主').trim().slice(0, 40) || '陶仙居店主'
    };

    const nextLabel = `${decision === rec.decision ? '人工确认' : '人工覆写'}：${JUDGE_DECISIONS[decision].label.replace(/^AI 裁决：/, '')}`;
    const updated = {
      ...rec,
      final_decision: decision,
      final_label: nextLabel,
      recommended_reply: cleanFinalReply || rec.recommended_reply,
      overridden: true,
      needs_human_review: decision === 'ESCALATE_OWNER' || decision === 'REDLINE_BLOCKED',
      overrides: [...(rec.overrides || []), overrideEntry]
    };

    state.records[idx] = updated;
    saveState(state);
    return updated;
  }

  return {
    filePath,
    appendRecord,
    listRecords,
    getRecordById,
    applyOverride
  };
}

/**
 * 统一入口：POST /api/ai/judge
 */
export async function runReviewAiJudge({
  body = {},
  reviewRecord = null,
  judgeStore = null
}) {
  const rawReviewContent = String(
    body.reviewContent ??
    body.review_content ??
    body.reviewText ??
    body.content ??
    (reviewRecord ? reviewRecord.displayContent : '')
  ).trim();

  const rawDraft = String(
    body.draft ??
    body.replyDraft ??
    body.reply_draft ??
    body.proposedReply ??
    body.proposed_reply ??
    (body.useStoredDraft && reviewRecord ? reviewRecord.draft : '')
  ).trim();

  if (!rawReviewContent && !rawDraft) {
    throw Object.assign(new Error('请提供顾客评价内容或待校验的拟回复草稿'), {
      statusCode: 400,
      code: 'EMPTY_JUDGE_INPUT'
    });
  }

  const rating = body.rating !== undefined && body.rating !== null && body.rating !== ''
    ? Number(body.rating)
    : (reviewRecord && typeof reviewRecord.rating === 'number' ? reviewRecord.rating : null);

  const customerName = String(body.customerName || reviewRecord?.customerName || '').trim();
  const dishesOrdered = Array.isArray(body.dishesOrdered) && body.dishesOrdered.length > 0
    ? body.dishesOrdered
    : (reviewRecord?.dishesOrdered || []);
  const reviewId = body.reviewId || reviewRecord?.id || null;
  const tone = typeof body.tone === 'string' ? body.tone.trim() : (reviewRecord?.tone || '');

  const startedAt = Date.now();
  const local = buildLocalJudgement({
    reviewContent: rawReviewContent || '顾客反馈外卖体验问题',
    replyDraft: rawDraft,
    rating: Number.isFinite(rating) ? rating : null,
    dishesOrdered,
    customerName,
    tone,
    reviewId
  });

  // 发往 SAIG_AI_SOCKET 的入参必须完成 PII 脱敏，绝不发送原始手机号/地址/实名
  const safeDraftForRemote = rawDraft ? maskPII(rawDraft, { customerName }).maskedText : '';
  const remote = await judgeWithAI({
    orderId: '19',
    scenario: String(body.scenario || '陶仙居差评情绪归因与合规不逾矩回复定稿裁决'),
    input: {
      review_content: local.masked_review,
      rating: Number.isFinite(rating) ? rating : null,
      dishes_ordered: dishesOrdered,
      proposed_reply: local.has_draft_pii ? '[草稿含敏感顾客隐私，已本地拦截]' : safeDraftForRemote
    },
    context: {
      allowed_decisions: [...VALID_DECISION_CODES],
      local_verdict: {
        decision: local.decision,
        sentiment: local.sentiment,
        pain_points: local.pain_points,
        risk_flags: local.risk_flags
      },
      rules: [
        '绝不擅自承诺退款/赔付/免单',
        '绝不写顾客个人隐私（手机号/私人联系方式/地址/真实姓名）',
        '绝不写删评返现/好评返现/改差评/刷好评',
        '绝不写极限词（最正宗/第一/顶级/独家配方）或医疗养生功效词',
        '食安/疑似变质/异物/身体不适等高敏争议必须判 ESCALATE_OWNER 提请店主人工核实',
        '模型只可收紧裁决结论，绝不可放宽已检出的红线或升级要求'
      ]
    },
    fallbackJudge: () => local
  });

  const merged = remote.model_source === 'local-reasoning-engine'
    ? {
        ...local,
        model_source: 'local-reasoning-engine',
        fallback_used: Boolean(remote.fallback_used),
        latency_ms: remote.latency_ms ?? (Date.now() - startedAt)
      }
    : mergeRemoteWithLocal(local, remote, { customerName });

  const id = `jdg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const inputDigest = crypto
    .createHash('sha256')
    .update(`${rawReviewContent}\n---\n${rawDraft}`)
    .digest('hex')
    .slice(0, 16);

  const record = {
    ok: true,
    id,
    review_id: reviewId,
    created_at: new Date().toISOString(),
    decision: merged.decision,
    verdict_label: merged.verdict_label,
    final_decision: merged.decision,
    final_label: merged.verdict_label,
    confidence: merged.confidence,
    reasoning: merged.reasoning,
    evidence: merged.evidence,
    sentiment: merged.sentiment,
    pain_points: merged.pain_points,
    recommended_reply: merged.recommended_reply,
    risk_flags: merged.risk_flags,
    suggested_action: merged.suggested_action,
    auto_executed: merged.auto_executed,
    needs_human_review: merged.needs_human_review,
    model_source: merged.model_source || 'local-reasoning-engine',
    fallback_used: Boolean(merged.fallback_used),
    latency_ms: Math.max(1, Number(merged.latency_ms) || (Date.now() - startedAt)),
    review_excerpt: local.masked_review.slice(0, 120),
    draft_excerpt: local.has_draft_pii
      ? '【隐私红线拦截：已脱敏，不落盘原文】'
      : (rawDraft ? maskPII(rawDraft, { customerName }).maskedText.slice(0, 120) : ''),
    input_digest: inputDigest,
    overridden: false,
    overrides: []
  };

  const persisted = judgeStore ? judgeStore.appendRecord(record) : record;
  return {
    ok: true,
    ...persisted
  };
}
