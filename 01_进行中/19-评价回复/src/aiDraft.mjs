/**
 * #19 陶仙居 · AI 评价深度语义分析 + 回复草稿拟写与「换一种说法」智能改写模块
 *
 * 通道策略：
 * 1. 优先通过 SAIG_AI_SOCKET / SAIG_AI_WORK_URL 调用共享工作网关 POST /work/19（deepseek-flash），
 *    对任意自由输入的顾客评价（含反讽、复合差评、新菜品、表扬细节）进行真实语义分析，
 *    并直接生成针对具体细节、自然真诚、各不相同的店主回复草稿；
 * 2. 模型输出必须经过现有 checkReplyCompliance 与 checkJudgeDraftRedlines 红线强校验
 *    （禁承诺退款/赔付/免单、禁承诺增派人手、禁顾客隐私、禁删评返现、禁极限/功效词、禁官腔套话）；
 *    首轮未达标自动收紧提示重试 1 次；
 * 3. 若未挂载 SAIG_AI_SOCKET/SAIG_AI_WORK_URL（离线/单测）或模型异常/超时/不合规，
 *    平滑回退至本地分类器与多变体去重引擎，诚实标注 model_source。
 */

import { classifyReview, TOPIC_CATALOG } from './classifier.mjs';
import { checkReplyCompliance, maskPII } from './compliance.mjs';
import { checkJudgeDraftRedlines } from './aiJudge.mjs';
import {
  generateReplyDraft,
  recommendTone,
  textSimilarity,
  TONE_LABELS,
  BANNED_CLICHES
} from './replyGenerator.mjs';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';

const TONE_GUIDES = {
  sincere: '诚恳致歉补救（态度真诚有担当，先正视评价里的具体体验，再给出可执行后厨/打包改进，邀请通过平台订单页联系门店核实）',
  neighborly: '幽默街坊熟客（武汉街坊面馆老板口吻，亲切接地气、有烟火气，自然真诚但不油滑不敷衍）',
  concise: '简明务实（直奔主题、干脆利落，句句落在具体体验与改进动作上，不啰嗦不打官腔）'
};

const REWRITE_ANGLES = [
  '写法A（共情切入）：先站在顾客角度说出吃这顿饭的糟心感，再自然带出后厨/打包的具体改进，不要用“改进：”这类清单冒号格式',
  '写法B（直认动作）：第一句直接承认这单疏漏并点明原因，第二句说明具体调整做法，最后邀请通过平台订单页联系门店',
  '写法C（手艺人惜食口吻）：从武汉小面馆老板爱惜自家手艺的角度切入，不绕弯子讲清怎么把口感或包装守住，语气自然有温度',
  '写法D（极简短句风）：全文用3到4句干脆利落的短句写完，节奏明快，一句点问题、一句说改法、一句给联系渠道',
  '写法E（细节对标风）：紧扣评价里提到的具体餐品与细节逐一回应，用生活化口语重新组织，不用书面腔',
  '写法F（复盘交代风）：像掌柜复盘完这单来给顾客一个实在交代，换用全新的动词和开头，不重复之前任何套路句'
];

// 与 web_ai.py sensitive() 保持严格对齐，避免输入触发 422
const WEB_AI_SENSITIVE_RE = /(?:[0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|passport|id\s*card|sk-[a-z0-9_-]{10,}/gi;

const systemCopy = /(?:deep\s*seek|gemini|gpt[-_ .\d]*|astra|qwen|kimi|\bglm\b|chatgpt|claude|openai|doubao|模型(?:名称|代号|编号)|推理引擎|\b[A-Z]+(?:_[A-Z0-9]+)+\b|\b[0-9a-f]{48,}\b|sha[- ]?256|\b\d+(?:\.\d+)?\s*ms\b|\d+\s*毫秒)/iu;
function normalizeText(str) {
  return String(str || '').replace(/\s+/g, '').trim();
}

export function sanitizeForWebAi(text, customerName = '') {
  const masked = maskPII(String(text || ''), { customerName }).maskedText;
  return masked
    .replace(/\d+\*{2,}\d+/g, '[已隐去]')
    .replace(WEB_AI_SENSITIVE_RE, '[已隐去]')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractOpeningAvoidPhrase(draft) {
  const clean = String(draft || '').trim();
  if (!clean) return '';
  const firstClause = clean.split(/[，。！？；\n]/)[0] || clean;
  return firstClause.slice(0, 16);
}

export function buildAiDraftPrompt({
  review,
  classification,
  tone,
  regenerate = false,
  currentDraft = '',
  variantSeed = 0,
  attempt = 0,
  retryHint = ''
}) {
  const toneLabel = TONE_LABELS[tone] || TONE_LABELS.sincere;
  const toneGuide = TONE_GUIDES[tone] || TONE_GUIDES.sincere;
  const sentimentLabel = classification?.sentimentLabel || '评价';
  const sarcasmHint = classification?.isSarcasm ? '（含反讽，请按差评认真回应，切勿当好评）' : '';
  const dishes = Array.isArray(review?.dishesOrdered) && review.dishesOrdered.length > 0
    ? review.dishesOrdered.slice(0, 3).join('、')
    : '招牌鱼籽炸酱面';
  const safeContent = sanitizeForWebAi(review?.content || review?.displayContent || '', review?.customerName || '').slice(0, 220);

  const angleIdx = Math.abs((Number(variantSeed) || 0) + attempt * 2) % REWRITE_ANGLES.length;
  const lines = [
    `评价分类：${sentimentLabel}${sarcasmHint}`,
    `目标语气：${toneLabel}——${toneGuide}`,
    `所点餐品：${dishes}`,
    `模拟评价：${safeContent}`,
    `表达风格：${REWRITE_ANGLES[angleIdx]}。`,
    '写作约束：45至95字自然中文正文，回应评价里的具体细节，禁用“感谢您的光临/祝您生活愉快/我们会继续努力/期待您的再次光临”等套话，不承诺退款赔付免单或增派人手，不写顾客姓名号码地址。'
  ];

  // 不整段复述上一版正文（防止低温度模型锚定复读），仅指明避开上一版开头与表达结构
  const safePrev = sanitizeForWebAi(currentDraft, review?.customerName || '');
  if (regenerate && safePrev) {
    const prevOpener = extractOpeningAvoidPhrase(safePrev);
    lines.push(`换说法约束（第${(Math.abs(Number(variantSeed) || 0) % 9) + 1}版）：必须彻底换一种句式、顺序与词汇重新写，严禁以“${prevOpener}”开头，也不要复用上一版的原句。`);
  }

  if (retryHint) {
    lines.push(`额外修正：${retryHint}`);
  }

  return lines.join('\n').slice(0, 940);
}

export function validateAiDraftCandidate(aiText, {
  review,
  currentDraft = '',
  excludeDrafts = [],
  regenerate = false
}) {
  const clean = String(aiText || '').replace(/\r\n/g, '\n').trim();
  if (systemCopy.test(clean.normalize('NFKC'))) return {ok:false,reason:'non_business',hint:'仅保留顾客可以直接阅读的中文回复'};
  if (clean.length < 20 || clean.length > 260) {
    return { ok: false, reason: 'length_out_of_range', hint: '请将回复控制在45至110字以内' };
  }

  const compliance = checkReplyCompliance(clean, { customerName: review?.customerName || '' });
  if (!compliance.ok) {
    return { ok: false, reason: 'compliance_failed', hint: '严禁包含极限词、功效词、返现删评或任何顾客隐私信息' };
  }

  const redline = checkJudgeDraftRedlines(clean, { customerName: review?.customerName || '' });
  if (redline.hasRedline) {
    return { ok: false, reason: 'redline_failed', hint: '严禁承诺退款、赔付、免单或现金补偿，仅致歉并说明可执行改进与联系门店核实' };
  }

  const hitCliche = BANNED_CLICHES.find((c) => clean.includes(c));
  if (hitCliche) {
    return { ok: false, reason: 'cliche_hit', hint: `不要使用“${hitCliche}”等套话，改用自然口语` };
  }

  if (/增派人手/.test(clean)) {
    return { ok: false, reason: 'unverified_staffing', hint: '不要承诺增派人手，改为说明后厨流程与打包改进' };
  }

  if (regenerate) {
    const norm = normalizeText(clean);
    const prevList = [currentDraft, ...(Array.isArray(excludeDrafts) ? excludeDrafts : [])]
      .filter((s) => typeof s === 'string' && s.trim());

    for (let i = 0; i < Math.min(prevList.length, 4); i++) {
      if (normalizeText(prevList[i]) === norm) {
        return { ok: false, reason: 'identical_to_previous', hint: '不能与上一版完全相同，请彻底更换开头和整句表达' };
      }
    }

    if (currentDraft && textSimilarity(clean, currentDraft) >= 0.56) {
      return { ok: false, reason: 'too_similar_to_previous', hint: '与上一版措辞过于接近，请彻底改换句式、开头和切入角度' };
    }
  }

  return { ok: true, draft: clean, compliance };
}

const SENTIMENT_LABELS = { positive: '好评', neutral: '中评', negative: '差评' };
const VALID_TOPIC_IDS = new Set(TOPIC_CATALOG.map((t) => t.id));
const TOPIC_LABEL_BY_ID = Object.fromEntries(TOPIC_CATALOG.map((t) => [t.id, t.label]));

const CLASSIFY_SCHEMA = {
  sentiment: 'positive|neutral|negative',
  score: '数字，-5到5，负向为负、正向为正',
  confidence: '数字，0.6到0.99',
  riskLevel: 'high|medium|low（差评必须为high）',
  isSarcasm: '布尔值，是否包含反讽/明褒暗贬/夸骑手贬餐品',
  sarcasmReason: '若为反讽请用不超过30字说明理由，否则null',
  topics: [{ id: '议题ID（优先从availableTopics选取）', label: '中文议题名' }],
  dishes: ['评价提及的具体菜品或饮品名，支持新菜品'],
  aspects: [{ id: '维度英文标识', label: '维度中文名', polarity: 'positive|negative|mixed', evidence: '不超过20字原文依据' }],
  painPoints: ['不超过18字的核心痛点短语'],
  summary: '不超过45字的语义摘要（切勿在文中复述禁用极限词或功效词）',
  suggestedDraft: '45至95字自然真诚、紧扣该评价具体细节的店主回复草稿；严禁承诺退款/赔付/免单/增派人手，严禁删评返现/好评返现，严禁隐私/极限词/功效词/官腔套话'
};

const DRAFT_SCHEMA = {
  draft: '45至105字自然真诚的武汉面馆店主回复正文，针对该评价具体菜品和体验细节定制；严禁承诺退款/赔付/免单/增派人手，严禁删评返现，严禁顾客隐私/极限词/功效词/官腔套话',
  coveredIssues: ['本条回复回应的具体要点短语，1至4项']
};

function getUnavailableReason(env = process.env) {
  if (env.SAIG_AI_OFFLINE === '1' || env.SAIG_AI_OFFLINE === 'true') return 'offline_mode';
  if (env.SAIG_AI_SOCKET) return 'socket_unavailable';
  return 'not_configured';
}

function normalizeTopicsFromAi(rawTopics, fallbackTopics) {
  if (!Array.isArray(rawTopics) || rawTopics.length === 0) return fallbackTopics;
  const out = [];
  const seen = new Set();
  for (const item of rawTopics) {
    if (!item) continue;
    const rawId = typeof item === 'string' ? item.trim() : String(item.id || '').trim();
    const rawLabel = typeof item === 'string'
      ? (TOPIC_LABEL_BY_ID[rawId] || rawId)
      : String(item.label || TOPIC_LABEL_BY_ID[rawId] || rawId).trim();
    const id = VALID_TOPIC_IDS.has(rawId)
      ? rawId
      : (rawId ? rawId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 32) : `custom_${out.length + 1}`);
    const label = sanitizeForWebAi(rawLabel).slice(0, 16);
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label });
    if (out.length >= 5) break;
  }
  return out.length > 0 ? out : fallbackTopics;
}

function normalizeAspectsFromAi(rawAspects, fallbackAspects, customerName = '') {
  if (!Array.isArray(rawAspects) || rawAspects.length === 0) return fallbackAspects;
  const out = [];
  for (const a of rawAspects) {
    if (!a || typeof a !== 'object') continue;
    const label = sanitizeForWebAi(a.label || '', customerName).slice(0, 14);
    const polarity = ['positive', 'negative', 'mixed'].includes(a.polarity) ? a.polarity : 'negative';
    const evidence = sanitizeForWebAi(a.evidence || '', customerName).slice(0, 26);
    if (!label) continue;
    out.push({
      id: String(a.id || `aspect_${out.length + 1}`).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 24),
      label,
      polarity,
      evidence: evidence || label
    });
    if (out.length >= 6) break;
  }
  return out.length > 0 ? out : fallbackAspects;
}

/**
 * 评价智能语义分析（在线优先调用 POST /work/19 -> deepseek-flash，离线或异常平滑回退本地分类器）
 */
export async function classifyReviewSmart(content, rating = null, options = {}) {
  const started = Date.now();
  const text = String(content || '').trim();
  const customerName = options.customerName || '';
  const local = classifyReview(text, rating);

  if (options.preferLocal || !text || !isWorkAiAvailable()) {
    return {
      ...local,
      painPoints: (local.aspects || []).filter((a) => a.polarity !== 'positive').map((a) => a.evidence || a.label).slice(0, 4),
      summary: '',
      usedAi: false,
      modelSource: 'local-classifier',
      model_source: 'local-classifier',
      fallbackReason: options.preferLocal ? 'prefer_local' : getUnavailableReason(),
      latencyMs: Math.max(1, Date.now() - started)
    };
  }

  const safeContent = sanitizeForWebAi(text, customerName).slice(0, 500);
  const safeDishes = Array.isArray(options.dishesOrdered)
    ? options.dishesOrdered.map((d) => sanitizeForWebAi(d, customerName).slice(0, 24)).filter(Boolean).slice(0, 6)
    : [];

  const aiRes = await callWorkAI('19', {
    action: 'analyze_review',
    input: {
      content: safeContent,
      rating: typeof rating === 'number' && Number.isFinite(rating) ? rating : null,
      dishesOrdered: safeDishes
    },
    context: {
      storeName: '陶仙居鱼籽炸酱面',
      availableTopics: TOPIC_CATALOG.map((t) => ({ id: t.id, label: t.label })),
      rules: [
        '精准识别反讽（明褒暗贬/夸骑手贬餐品/引号反话）、复合差评、新菜品名和真实赞美细节',
        '凡涉及异物/头发/虫/发馊/拉肚子等食安疑虑，sentiment 必须为 negative 且 riskLevel 为 high',
        'suggestedDraft 严禁承诺退款、赔付、免单或增派人手，严禁删评返现、隐私、极限词、功效词和官腔套话'
      ]
    },
    schema: CLASSIFY_SCHEMA
  });

  if (!aiRes.ok || !aiRes.data || typeof aiRes.data !== 'object' || systemCopy.test([
    aiRes.data.summary,aiRes.data.sarcasmReason,aiRes.data.painPoints,aiRes.data.suggestedDraft,
    ...(Array.isArray(aiRes.data.aspects)?aiRes.data.aspects.map(a=>a?.evidence):[])
  ].join(' ').normalize('NFKC'))) {
    return {
      ...local,
      painPoints: (local.aspects || []).filter((a) => a.polarity !== 'positive').map((a) => a.evidence || a.label).slice(0, 4),
      summary: '',
      usedAi: false,
      modelSource: 'local-classifier',
      model_source: 'local-classifier',
      fallbackReason: aiRes.reason || 'ai_unavailable',
      latencyMs: Math.max(1, Date.now() - started)
    };
  }

  const d = aiRes.data;
  let sentiment = ['positive', 'neutral', 'negative'].includes(d.sentiment) ? d.sentiment : local.sentiment;
  // 食安高敏红线底线守卫：不可降级
  if (local.details?.hygieneIssue) {
    sentiment = 'negative';
  }
  const isSarcasm = typeof d.isSarcasm === 'boolean' ? (d.isSarcasm || local.isSarcasm) : local.isSarcasm;
  const sarcasmReason = isSarcasm
    ? (typeof d.sarcasmReason === 'string' && d.sarcasmReason.trim()
      ? sanitizeForWebAi(d.sarcasmReason, customerName).slice(0, 60)
      : (local.sarcasmReason || '识别到反讽或明褒暗贬表达'))
    : null;

  let riskLevel = ['high', 'medium', 'low'].includes(d.riskLevel) ? d.riskLevel : local.riskLevel;
  if (sentiment === 'negative' || local.details?.hygieneIssue) {
    riskLevel = 'high';
  } else if (sentiment === 'neutral' && local.riskLevel === 'medium') {
    riskLevel = 'medium';
  }

  const parsedScore = Number(d.score);
  const score = Number.isFinite(parsedScore)
    ? Number(Math.max(-5, Math.min(5, parsedScore)).toFixed(2))
    : local.score;
  const parsedConf = Number(d.confidence);
  const confidence = Number.isFinite(parsedConf)
    ? Number(Math.max(0.5, Math.min(0.99, parsedConf > 1 ? parsedConf / 100 : parsedConf)).toFixed(2))
    : local.confidence;

  const topics = normalizeTopicsFromAi(d.topics, local.topics);
  const aiDishes = Array.isArray(d.dishes)
    ? [...new Set(d.dishes.map((x) => sanitizeForWebAi(String(x || ''), customerName).slice(0, 24)).filter(Boolean))].slice(0, 6)
    : [];
  const dishes = aiDishes.length > 0 ? aiDishes : local.dishes;
  const aspects = normalizeAspectsFromAi(d.aspects, local.aspects, customerName);
  const painPoints = Array.isArray(d.painPoints) && d.painPoints.length > 0
    ? d.painPoints.map((p) => sanitizeForWebAi(String(p || ''), customerName).slice(0, 28)).filter(Boolean).slice(0, 5)
    : aspects.filter((a) => a.polarity !== 'positive').map((a) => a.evidence || a.label).slice(0, 4);
  const summary = typeof d.summary === 'string' && d.summary.trim()
    ? sanitizeForWebAi(d.summary, customerName).slice(0, 80)
    : '';

  // 若模型同步返回了建议回复，也必须通过红线强校验才可留用
  let aiSuggestedDraft = '';
  if (typeof d.suggestedDraft === 'string' && d.suggestedDraft.trim()) {
    const checked = validateAiDraftCandidate(d.suggestedDraft, {
      review: { customerName },
      regenerate: false
    });
    if (checked.ok) {
      aiSuggestedDraft = checked.draft;
    }
  }

  const modelName = aiRes.model || 'deepseek-flash';
  return {
    ...local,
    sentiment,
    sentimentLabel: SENTIMENT_LABELS[sentiment] || local.sentimentLabel,
    score,
    confidence,
    riskLevel,
    isSarcasm,
    sarcasmReason,
    topics,
    dishes,
    aspects,
    painPoints,
    summary,
    ...(aiSuggestedDraft ? { aiSuggestedDraft } : {}),
    usedAi: true,
    modelSource: modelName,
    model_source: modelName,
    latencyMs: Math.max(1, Date.now() - started)
  };
}

/**
 * 智能生成/改写回复草稿（线上优先调用 POST /work/19 -> deepseek-flash，不可用/不合规时平滑回退本地多变体引擎）
 */
export async function generateSmartReplyDraft({
  review,
  classification,
  tone: requestedTone,
  regenerate = false,
  preferLocal = false,
  currentDraft = '',
  excludeDrafts = [],
  recentReplies = [],
  variantSeed = 0
}) {
  const started = Date.now();
  const tone = TONE_LABELS[requestedTone]
    ? requestedTone
    : recommendTone(classification.sentiment, classification.riskLevel);
  const toneLabel = TONE_LABELS[tone];
  const toneGuide = TONE_GUIDES[tone] || TONE_GUIDES.sincere;

  let fallbackReason = preferLocal ? 'prefer_local' : null;

  if (!preferLocal) {
    if (!isWorkAiAvailable()) {
      fallbackReason = getUnavailableReason();
    } else {
      const safeContent = sanitizeForWebAi(review?.content || review?.displayContent || '', review?.customerName || '').slice(0, 400);
      const dishes = (Array.isArray(review?.dishesOrdered) && review.dishesOrdered.length > 0
        ? review.dishesOrdered
        : (classification?.dishes || ['招牌鱼籽炸酱面']))
        .map((d) => sanitizeForWebAi(d, review?.customerName || '').slice(0, 24))
        .filter(Boolean)
        .slice(0, 5);
      const safePrev = sanitizeForWebAi(currentDraft, review?.customerName || '');
      const prevOpener = extractOpeningAvoidPhrase(safePrev);
      const safeRecent = (Array.isArray(recentReplies) ? recentReplies : [])
        .slice(0, 3)
        .map((r) => extractOpeningAvoidPhrase(sanitizeForWebAi(r, review?.customerName || '')))
        .filter(Boolean);

      // First pass and any compliance rewrite share one deadline.
      const budget = Math.max(1,Math.min(1250,Number(process.env.SAIG_AI_WORK_TIMEOUT_MS)||1250));
      let retryHint = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        const angleIdx = Math.abs((Number(variantSeed) || 0) + attempt * 2) % REWRITE_ANGLES.length;
        const rewriteConstraint = regenerate && safePrev
          ? `换说法约束（第${(Math.abs(Number(variantSeed) || 0) % 9) + 1}版）：必须彻底换一种句式、顺序与词汇重写，严禁以“${prevOpener}”开头，也不要复用上一版原句。`
          : '';
        const extraFix = retryHint ? `额外修正：${retryHint}` : '';

        const left = budget - (Date.now()-started);
        if (left<=0) {fallbackReason='timeout';break;}
        const aiRes = await callWorkAI('19', {
          timeoutMs:left,
          action: regenerate ? 'rewrite_reply' : 'draft_reply',
          input: {
            reviewContent: safeContent,
            dishes,
            sentiment: classification?.sentiment || 'neutral',
            sentimentLabel: classification?.sentimentLabel || '评价',
            isSarcasm: Boolean(classification?.isSarcasm),
            sarcasmReason: classification?.sarcasmReason || null,
            topics: (classification?.topics || []).map((t) => t.label).slice(0, 5),
            painPoints: (classification?.painPoints || (classification?.aspects || []).filter((a) => a.polarity !== 'positive').map((a) => a.evidence || a.label)).slice(0, 5),
            tone,
            toneLabel,
            toneGuide,
            styleAngle: REWRITE_ANGLES[angleIdx],
            regenerate: Boolean(regenerate),
            ...(rewriteConstraint ? { rewriteConstraint } : {}),
            ...(extraFix ? { retryHint: extraFix } : {})
          },
          context: {
            storeName: '陶仙居鱼籽炸酱面',
            avoidOpenings: [...new Set([prevOpener, ...safeRecent].filter(Boolean))].slice(0, 5),
            redlines: [
              '45至105字自然口语中文，紧扣顾客提到的具体菜品与细节',
              '严禁承诺退款、赔付、免单、补偿金额或增派人手',
              '严禁诱导好评返现、删差评、改评价或刷好评',
              '严禁出现顾客真实姓名、电话号码、社交账号、住址或订单编号',
              '严禁使用绝对化夸大词或医疗养生功效表述',
              '严禁使用感谢您的光临、祝您生活愉快、我们会继续努力、期待您的再次光临等套话'
            ]
          },
          schema: DRAFT_SCHEMA
        });

        if (!aiRes.ok) {
          fallbackReason = aiRes.reason || 'ai_unavailable';
          break;
        }

        const candidateRaw =
          (typeof aiRes.data?.draft === 'string' && aiRes.data.draft) ||
          (typeof aiRes.data?.reply === 'string' && aiRes.data.reply) ||
          (typeof aiRes.data?.result === 'string' && aiRes.data.result) ||
          '';

        const checked = validateAiDraftCandidate(candidateRaw, {
          review,
          currentDraft,
          excludeDrafts,
          regenerate
        });

        if (checked.ok) {
          let maxSimRecent = 0;
          for (const prev of recentReplies) {
            const s = textSimilarity(checked.draft, prev);
            if (s > maxSimRecent) maxSimRecent = s;
          }
          if (maxSimRecent>=0.95) {
            retryHint='请根据本单内容换个切入点，避免与已用答复重复';
            fallbackReason='ai_repeated';continue;
          }
          const coveredIssues = Array.isArray(aiRes.data?.coveredIssues) && aiRes.data.coveredIssues.length > 0
            ? aiRes.data.coveredIssues.map((x) => sanitizeForWebAi(String(x || '')).slice(0, 24)).filter(Boolean).slice(0, 4)
            : ['ai_work_draft'];
          const modelName = aiRes.model || 'deepseek-flash';
          return {
            draft: checked.draft,
            tone,
            toneLabel,
            compliance: checked.compliance,
            maxSimilarityToRecent: Number(maxSimRecent.toFixed(3)),
            clicheFree: true,
            coveredIssues,
            usedFallback: false,
            usedAi: true,
            modelSource: modelName,
            model_source: modelName,
            fallbackUsed: false,
            fallbackReason: null,
            latencyMs: Math.max(1, Date.now() - started)
          };
        }

        retryHint = checked.hint || '请换一种全新且合规的说法重新拟写';
        fallbackReason = `ai_${checked.reason}`;
      }
    }
  }

  const local = generateReplyDraft(review, classification, {
    tone,
    recentReplies,
    previousDraft: currentDraft,
    excludeDrafts,
    variantSeed,
    regenerate
  });

  return {
    ...local,
    usedAi: false,
    modelSource: 'local-reply-engine',
    model_source: 'local-reply-engine',
    fallbackUsed: !preferLocal && fallbackReason !== 'offline_mode' && fallbackReason !== 'not_configured',
    fallbackReason,
    latencyMs: Math.max(1, Date.now() - started)
  };
}
