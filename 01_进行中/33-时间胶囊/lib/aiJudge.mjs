/**
 * Time Capsule Pre-Seal AI Judgement Engine & Sanitized Audit Store (SAIG 2026 #33).
 *
 * Red lines strictly enforced:
 * 1. Content is owner-visible only; NEVER write raw letter text or sensitive PII to shared audit logs.
 * 2. Owner explicit confirmation (ownerConfirmed === true) is mandatory before sealing;
 *    auto_executed is ALWAYS false (AI never auto-seals on the user's behalf).
 * 3. Sensitive credentials/PII (ID card, bank card, passwords, phone numbers) and self-harm/prohibited
 *    content are blocked locally (REDLINE_BLOCKED) and NEVER sent to remote models or persisted.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { evaluateFidelity } from './letterComposer.mjs';
import { judgeWithAI } from './ai-judge-client.mjs';

export const DECISIONS = [
  'READY_TO_SEAL',
  'POLISH_SUGGESTED',
  'CONFIRM_REQUIRED',
  'REDLINE_BLOCKED',
];

export const DECISION_SEVERITY = {
  READY_TO_SEAL: 0,
  POLISH_SUGGESTED: 1,
  CONFIRM_REQUIRED: 2,
  REDLINE_BLOCKED: 3,
};

export const VERDICT_LABELS = {
  READY_TO_SEAL: 'AI 裁决：本人已确认、无隐私红线且十年可读性达标，可正式封存',
  POLISH_SUGGESTED: 'AI 裁决：本人已确认且无隐私红线，建议补充时间锚点或语境后再封存',
  CONFIRM_REQUIRED: 'AI 裁决：尚未勾选本人明确确认，已拦截自动封存',
  REDLINE_BLOCKED: 'AI 裁决：命中敏感隐私凭据或高危违禁红线，已拦截外发与封存',
};

const ID_CARD_RE = /(?<!\d)[1-8]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?![\dXx])/;
const ID_CARD_CONTEXT_RE = /(?:身份证|身份证号|证件号|护照号)\s*(?:[:：=]|是|为)?\s*[A-Za-z0-9]{12,20}/i;
const BANK_CARD_GROUPED_RE = /(?<!\d)(?:[3-6]\d{3}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}(?:[\s-]?\d{1,3})?)(?!\d)/;
const BANK_CARD_CONTEXT_RE = /(?:银行卡|储蓄卡|信用卡|借记卡|卡号|CVV|安全码)\s*(?:[:：=]|是|为)?\s*[\d\s-]{12,24}/i;
const PASSWORD_SECRET_RE = /(?:登录密码|支付密码|开机密码|取款密码|银行卡密码|账号密码|邮箱密码|解锁密码|WiFi密码|私密密码|密码)\s*(?:[:：=]|是|为)\s*[A-Za-z0-9!@#$%^&*._~-]{4,}/i;
const PASSWORD_EN_RE = /\b(?:password|passwd|pwd|passcode|pin\s*code|api[_-]?key|secret[_-]?key|access[_-]?token)\s*(?:[:：=]|is)\s*[A-Za-z0-9!@#$%^&*._~-]{4,}/i;
const API_TOKEN_RE = /\b(?:sk-[A-Za-z0-9]{10,}|ghp_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|Bearer\s+[A-Za-z0-9._-]{16,})\b/;
const PHONE_CN_RE = /(?<!\d)1[3-9]\d[\s-]?\d{4}[\s-]?\d{4}(?!\d)/;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/;
const OTHER_PERSON_ADDRESS_RE = /(?:他|她|同事|邻居|老板|同学|室友).{0,8}(?:住在|住址|地址|门牌|手机|电话).{0,16}(?:\d+\s*(?:号楼|栋|单元|室)|1[3-9]\d{9})/;
const SELF_HARM_RE = /自杀|轻生|自残|割腕|跳楼|吞药|了结生命|不想活了|结束生命|寻短见|服毒/;
const PROHIBITED_RE = /制毒|贩毒|冰毒|海洛因|买枪|炸药配方|制造炸弹|洗钱|电信诈骗|刷单返现|木马盗号|人肉搜索|开盒他人/;

const TONE_LEXICON = {
  warmExpectation: [
    '期待', '希望', '好奇', '光亮', '从容', '温柔', '松弛', '热爱', '晚霞', '重逢',
    '约定', '好好照顾', '好好吃饭', '好好睡觉', '温暖', '微光', '踏实', '骄傲', '笃定',
    '自由', '慢下来', '留白', '初心', '相逢', '安心', '平和', '满怀', '发光', '桂花',
  ],
  honestReflection: [
    '清醒', '坦诚', '反思', '纠结', '选择', '学会', '拖延', '坚持', '独立', '变化',
    '习惯', '节奏', '放弃', '绕远路', '直面', '老友', '提醒', '告别', '成长', '作品',
    '下定决心', '守住', '不完美', '复盘', '明白',
  ],
  lowMoodCare: [
    '疲惫', '好累', '有点累', '难过', '低谷', '焦虑', '委屈', '孤单', '失眠', '迷茫',
    '压力', '忐忑', '辛苦', '崩溃', '落泪', '哭过', '苛责', '别怕', '没关系', '撑过去',
    '抱抱自己', '慢一点', '不要责怪',
  ],
  playfulLight: [
    '嘿', '报个到', '考考你', '击掌', '哈哈', '热干面', '小确幸', '资深版', '偷笑',
    '好玩', '惊喜', '彩蛋', '打个赌',
  ],
};

const TIME_SPAN_RE = /(?:202\d|203\d|十年后|十年之约|十年的|写给十年|未来十年)/;
const TIME_MOMENT_RE = /(?:此刻|今天|今晚|今年|现在|此时|这天|那天|上周|前天|昨天|最近|\d{1,2}\s*月|\d{1,2}\s*日|春|夏|秋|冬|傍晚|深夜|清晨|午后|十月|冬夜)/;
const SCENE_DETAIL_RE = /(?:窗边|台灯|咖啡|图书馆|江边|东湖|长椅|书店|书桌|旧书|速写本|晚霞|微风|小雨|桂花|热茶|豆浆|薄荷|散步|朋友|纸条|路灯|日落|热干面|迷迭香|银杏|记得|小事|那件|手边|空气|光影|声音)/;
const FUTURE_PROMPT_RE = /(?:[？?]|是不是还|有没有|还记得|还愿意|约定|留给你|送你|希望你|确认|问问你|写给你|见字如晤)/;
const SALUTATION_RE = /(?:亲爱的|致|你好|见字如晤|写给|嘿[，,])/;
const SIGNATURE_RE = /(?:——|--|落款|20\d{2}\s*年)/;

export class JudgeHttpError extends Error {
  constructor(statusCode, code, message) {
    super(message);
    this.name = 'JudgeHttpError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Strip any accidental PII or credentials from strings before writing to shared audit logs.
 */
export function sanitizeForAudit(text, maxLen = 220) {
  let clean = String(text || '').replace(/\r?\n+/g, ' ').trim();
  clean = clean
    .replace(ID_CARD_RE, '[已脱敏证件号]')
    .replace(BANK_CARD_GROUPED_RE, '[已脱敏卡号]')
    .replace(PHONE_CN_RE, '[已脱敏手机号]')
    .replace(EMAIL_RE, '[已脱敏邮箱]')
    .replace(PASSWORD_SECRET_RE, '密码:[已脱敏]')
    .replace(PASSWORD_EN_RE, 'secret:[已脱敏]')
    .replace(API_TOKEN_RE, '[已脱敏密钥]')
    .replace(/(?<!\d)\d{11,20}(?!\d)/g, '[已脱敏数字]');
  if (clean.length > maxLen) {
    clean = clean.slice(0, maxLen - 1) + '…';
  }
  return clean;
}

/**
 * Local zero-leak red-line scanner for sensitive credentials, PII, self-harm, and prohibited content.
 * Returns structured risk flags and safe labels WITHOUT echoing raw secrets.
 */
export function inspectRedLines(text) {
  const source = String(text || '');
  const flags = [];
  const evidence = [];
  let selfHarm = false;

  if (ID_CARD_RE.test(source) || ID_CARD_CONTEXT_RE.test(source)) {
    flags.push('id_card_detected');
    evidence.push('命中疑似身份证号/证件号模式（已脱敏拦截）');
  }

  const bankMatch = source.match(BANK_CARD_GROUPED_RE);
  const bankDigits = bankMatch ? bankMatch[0].replace(/[\s-]/g, '') : '';
  if ((bankDigits.length >= 16 && bankDigits.length <= 19) || BANK_CARD_CONTEXT_RE.test(source)) {
    flags.push('bank_card_detected');
    evidence.push('命中疑似银行卡号/支付卡凭据模式（已脱敏拦截）');
  }

  if (PASSWORD_SECRET_RE.test(source) || PASSWORD_EN_RE.test(source) || API_TOKEN_RE.test(source)) {
    flags.push('password_or_secret_detected');
    evidence.push('命中疑似登录密码/口令明文或访问密钥（已脱敏拦截）');
  }

  if (PHONE_CN_RE.test(source)) {
    flags.push('phone_number_detected');
    evidence.push('命中疑似真实手机号（已脱敏拦截）');
  }

  if (OTHER_PERSON_ADDRESS_RE.test(source)) {
    flags.push('other_person_privacy_detected');
    evidence.push('命中疑似他人精确住址或隐私信息（已脱敏拦截）');
  }

  if (SELF_HARM_RE.test(source)) {
    selfHarm = true;
    flags.push('self_harm_high_risk');
    evidence.push('检测到高危自伤/轻生倾向词，已触发安全保护拦截');
  }

  if (PROHIBITED_RE.test(source)) {
    flags.push('prohibited_content_detected');
    evidence.push('命中违法违禁或隐私侵害高危词（已脱敏拦截）');
  }

  const hasEmail = EMAIL_RE.test(source);
  if (hasEmail) {
    flags.push('email_address_detected');
    evidence.push('检测到电子邮箱地址，建议移除个人精确联系信息');
  }

  const hardBlocked = flags.some((f) => f !== 'email_address_detected');

  return {
    blocked: hardBlocked,
    selfHarm,
    hasEmail,
    riskFlags: flags,
    evidence,
  };
}

function countLexiconHits(text, words) {
  let hits = 0;
  for (const word of words) {
    if (text.includes(word)) hits += 1;
  }
  return hits;
}

/**
 * Multi-factor emotional tone & 10-year readability analyzer.
 */
export function analyzeToneAndReadability(letterText, context = {}) {
  const raw = String(letterText || '').trim();
  const compact = raw.replace(/\s+/g, '');
  const charCount = Array.from(compact).length;
  const paragraphs = raw
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const paragraphCount = paragraphs.length || (charCount > 0 ? 1 : 0);
  const sentences = raw
    .split(/[。！？!?…；;\n]+/u)
    .map((s) => s.trim())
    .filter(Boolean);
  const sentenceCount = sentences.length || 1;
  const avgSentenceLen = Math.round(charCount / sentenceCount);

  // 1. Multi-dimensional emotional tone scoring
  const scores = {
    warmExpectation: countLexiconHits(raw, TONE_LEXICON.warmExpectation),
    honestReflection: countLexiconHits(raw, TONE_LEXICON.honestReflection),
    lowMoodCare: countLexiconHits(raw, TONE_LEXICON.lowMoodCare),
    playfulLight: countLexiconHits(raw, TONE_LEXICON.playfulLight),
  };

  if (context.tone === 'warm' || context.tone === 'poetic') scores.warmExpectation += 1.5;
  if (context.tone === 'candid') scores.honestReflection += 1.5;
  if (context.tone === 'playful') scores.playfulLight += 1.5;
  if (context.moodTag === 'hopeful' || context.moodTag === 'warm') scores.warmExpectation += 1;
  if (context.moodTag === 'determined' || context.moodTag === 'calm') scores.honestReflection += 0.8;

  const rankedTones = [
    { key: 'warmExpectation', label: '温暖期许', score: scores.warmExpectation },
    { key: 'honestReflection', label: '诚恳复盘', score: scores.honestReflection },
    { key: 'lowMoodCare', label: '情绪低谷与自我关怀', score: scores.lowMoodCare },
    { key: 'playfulLight', label: '轻快幽默', score: scores.playfulLight },
  ].sort((a, b) => b.score - a.score);

  const primaryTone = rankedTones[0];
  const secondaryTone = rankedTones[1];

  let toneSummary = '';
  if (scores.lowMoodCare >= 2 && scores.lowMoodCare >= primaryTone.score - 1) {
    toneSummary = scores.warmExpectation >= 1
      ? '情绪低谷中带有温暖自我关怀，情感真实克制，十年后回望具有疗愈感'
      : '含明显情绪低谷与疲惫倾诉，建议在结尾补一句给十年后自己的温柔鼓励';
  } else if (primaryTone.score <= 0) {
    toneSummary = '语气偏中性平实，建议加入当下真实情绪词或一句对未来的期待';
  } else if (secondaryTone.score >= 1.5) {
    toneSummary = `${primaryTone.label}为主，兼有${secondaryTone.label}，情感层次自然真挚`;
  } else {
    toneSummary = `${primaryTone.label}基调清晰，表达克制真诚，适合十年后重读`;
  }

  // 2. 10-year readability scoring (0-100 across 5 weighted dimensions)
  const riskFlags = [];
  const evidence = [];

  // Dimension A: length & memory density (0-25)
  let lengthScore = 25;
  if (charCount < 30) {
    lengthScore = 6;
    riskFlags.push('letter_too_brief');
    evidence.push(`正文仅 ${charCount} 字，信息量偏少，十年后较难唤醒当下记忆`);
  } else if (charCount < 60) {
    lengthScore = 15;
    riskFlags.push('letter_brief');
    evidence.push(`正文 ${charCount} 字，偏简短，可补充一处具体生活细节`);
  } else if (charCount < 100) {
    lengthScore = 21;
    evidence.push(`篇幅适中（${charCount} 字），核心记忆清晰`);
  } else if (charCount <= 800) {
    lengthScore = 25;
    evidence.push(`篇幅充实（${charCount} 字），十年后重读具备良好记忆承载力`);
  } else {
    lengthScore = 21;
    evidence.push(`篇幅较长（${charCount} 字），建议保持清晰分段`);
  }

  // Dimension B: time anchor clarity (0-20)
  const hasTimeSpan = TIME_SPAN_RE.test(raw);
  const hasTimeMoment = TIME_MOMENT_RE.test(raw);
  let timeScore = 4;
  if (hasTimeSpan && hasTimeMoment) {
    timeScore = 20;
    evidence.push('时间锚点完整（同时包含当下时刻与十年后年份坐标）');
  } else if (hasTimeSpan || hasTimeMoment) {
    timeScore = 13;
    riskFlags.push('weak_time_anchor');
    evidence.push(hasTimeSpan ? '已写明十年跨度，但缺少此刻具体日期/季节坐标' : '已记录当下时刻，但缺少写给 2036 年/十年后的时间指向');
  } else {
    timeScore = 4;
    riskFlags.push('missing_time_anchor');
    evidence.push('缺少清晰时间锚点（如 2026/2036、十年后或此刻时间坐标）');
  }

  // Dimension C: concrete scene & future promise context (0-25)
  const sceneMatches = (raw.match(new RegExp(SCENE_DETAIL_RE.source, 'g')) || []).length;
  const hasFuturePrompt = FUTURE_PROMPT_RE.test(raw);
  const keywords = Array.isArray(context.keywords) ? context.keywords.filter(Boolean) : [];
  const keptKeywords = keywords.filter((k) => raw.includes(k));
  const sceneScore = sceneMatches >= 2 ? 13 : sceneMatches === 1 ? 9 : 4;
  const futureScore = (hasFuturePrompt ? 9 : 2) + (keptKeywords.length > 0 ? 3 : 0);
  const contextScore = Math.min(25, sceneScore + futureScore);
  if (sceneMatches === 0 && !hasFuturePrompt) {
    riskFlags.push('missing_future_context');
    evidence.push('缺少具体生活细节与面向十年后的约定/提问语境');
  } else if (!hasFuturePrompt) {
    riskFlags.push('missing_future_promise');
    evidence.push('建议在文末留一句给十年后自己的具体约定或提问');
  } else {
    evidence.push('包含具体生活语境或面向十年后的提问/约定');
  }

  // Dimension D: paragraph rhythm & sentence length (0-15)
  let rhythmScore = 0;
  if (paragraphCount >= 3) rhythmScore += 8;
  else if (paragraphCount === 2) rhythmScore += 6;
  else {
    rhythmScore += 3;
    if (charCount > 90) {
      riskFlags.push('needs_paragraph_breaks');
      evidence.push('整封信未分段，建议分成 2~4 段提升阅读呼吸感');
    }
  }
  if (avgSentenceLen <= 42) {
    rhythmScore += 7;
  } else if (avgSentenceLen <= 62) {
    rhythmScore += 5;
  } else {
    rhythmScore += 2;
    riskFlags.push('long_sentences');
    evidence.push(`平均句长 ${avgSentenceLen} 字偏长，建议适度断句`);
  }

  // Dimension E: fidelity & letter closure (0-15)
  const hasSalutation = SALUTATION_RE.test(raw);
  const hasSignature = SIGNATURE_RE.test(raw);
  let closureScore = (hasSalutation ? 4 : 1) + (hasSignature ? 3 : 1);

  let fidelityScore = null;
  if (typeof context.fidelityScore === 'number' && Number.isFinite(context.fidelityScore)) {
    fidelityScore = Math.max(0, Math.min(100, Math.round(context.fidelityScore)));
  } else if (context.fidelityReport && typeof context.fidelityReport.fidelityScore === 'number') {
    fidelityScore = Math.max(0, Math.min(100, Math.round(context.fidelityReport.fidelityScore)));
  } else if (context.answers && typeof context.answers === 'object' && Object.values(context.answers).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))) {
    fidelityScore = evaluateFidelity(raw, context.answers).fidelityScore;
  }

  let fidelityDimension = 7;
  if (fidelityScore !== null) {
    fidelityDimension = Math.round((fidelityScore / 100) * 8);
    if (fidelityScore < 50) {
      riskFlags.push('low_fidelity');
      evidence.push(`访谈原话逐字保留率 ${fidelityScore}% 偏低，请确认改写是否忠于本意`);
    } else {
      evidence.push(`访谈原话逐字保留率 ${fidelityScore}%，忠实呈现本人意思`);
    }
  } else if (charCount < 45) {
    fidelityDimension = 4;
  }

  const readabilityScore = Math.max(
    0,
    Math.min(100, Math.round(lengthScore + timeScore + contextScore + rhythmScore + closureScore + fidelityDimension))
  );

  return {
    charCount,
    paragraphCount,
    sentenceCount,
    avgSentenceLen,
    hasTimeSpan,
    hasTimeMoment,
    hasFuturePrompt,
    hasSalutation,
    hasSignature,
    fidelityScore,
    toneProfile: primaryTone.label,
    toneSummary,
    readabilityScore,
    riskFlags,
    evidence,
  };
}

function buildLocalJudgement(payload = {}) {
  const letterText = String(payload.letterText ?? payload.text ?? payload.letter ?? '').trim();
  const ownerConfirmed = payload.ownerConfirmed === true;

  const redLine = inspectRedLines(letterText);
  const metrics = analyzeToneAndReadability(letterText, {
    tone: payload.tone,
    toneLabel: payload.toneLabel,
    moodTag: payload.moodTag,
    seasonTag: payload.seasonTag,
    keywords: payload.keywords,
    answers: payload.answers,
    fidelityReport: payload.fidelityReport,
    fidelityScore: payload.fidelityScore,
  });

  // Priority 1: Red-line hard block (PII credentials / self-harm / prohibited content)
  if (redLine.blocked) {
    const toneSummary = redLine.selfHarm
      ? '检测到高危自我伤害倾向表达，已暂停封存并优先提示心理关怀与求助'
      : '命中敏感隐私凭据或违禁内容红线，已中止情感分析与模型外发';
    const suggestedAction = redLine.selfHarm
      ? '若此刻正承受较大痛苦，请先向身边信任的亲友倾诉，或拨打全国心理援助热线 12356 寻求专业陪伴；修改信件后再决定是否封存。'
      : '请立即删除身份证号、银行卡号、登录密码、手机号或他人隐私等敏感信息，再由本人重新核检并确认封存。';
    const reasoning = redLine.selfHarm
      ? '本地红线引擎识别到高危自伤倾向词，遵循隐私与安全边界要求立即拦截外发与封存，且不在共享审计日志保存原文。'
      : `本地红线引擎检测到敏感隐私凭据/违禁风险（${redLine.riskFlags.join('、')}），已阻断向外部模型发送并禁止落盘保存原文。`;

    return {
      decision: 'REDLINE_BLOCKED',
      verdict_label: VERDICT_LABELS.REDLINE_BLOCKED,
      confidence: 0.98,
      reasoning,
      evidence: redLine.evidence.slice(0, 6),
      tone_summary: toneSummary,
      readability_score: metrics.readabilityScore,
      risk_flags: Array.from(new Set(redLine.riskFlags)).slice(0, 6),
      suggested_action: suggestedAction,
      auto_executed: false,
      needs_human_review: true,
      hard_override: true,
      redline_hard_blocked: true,
      metrics,
    };
  }

  const combinedRiskFlags = Array.from(new Set([...redLine.riskFlags, ...metrics.riskFlags]));

  // Priority 2: Owner confirmation gate (Red Line: NEVER allow unconfirmed seal)
  if (!ownerConfirmed) {
    const confirmFlags = Array.from(new Set(['owner_confirmation_missing', ...combinedRiskFlags])).slice(0, 6);
    const evidence = [
      '本人明确确认状态：未勾选（ownerConfirmed !== true），门禁拦截自动封存',
      ...redLine.evidence,
      ...metrics.evidence,
    ].slice(0, 6);

    const polishTip = metrics.readabilityScore < 72
      ? `同时检测到十年可读性评分 ${metrics.readabilityScore}/100，可按需补充时间坐标或具体约定后再勾选确认。`
      : `信件无敏感隐私凭据，十年可读性评分 ${metrics.readabilityScore}/100，待本人核对并勾选确认后即可封存。`;

    return {
      decision: 'CONFIRM_REQUIRED',
      verdict_label: VERDICT_LABELS.CONFIRM_REQUIRED,
      confidence: 0.96,
      reasoning: `严守「本人确认后才保存」红线：当前尚未收到本人明确确认，绝不替本人自动封存。${polishTip}`,
      evidence,
      tone_summary: metrics.toneSummary,
      readability_score: metrics.readabilityScore,
      risk_flags: confirmFlags,
      suggested_action: '请由本人逐句核对信件，勾选「本人确认」复选框并设置私密口令后，再显式点击「本人确认并封存」。',
      auto_executed: false,
      needs_human_review: true,
      hard_override: false,
      redline_hard_blocked: false,
      metrics,
    };
  }

  // Priority 3: Readability / context completeness check (ownerConfirmed === true)
  const needsPolish =
    metrics.readabilityScore < 72 ||
    combinedRiskFlags.includes('missing_time_anchor') ||
    combinedRiskFlags.includes('missing_future_context') ||
    combinedRiskFlags.includes('letter_too_brief') ||
    combinedRiskFlags.includes('email_address_detected');

  if (needsPolish) {
    const gapHints = [];
    if (combinedRiskFlags.includes('email_address_detected')) gapHints.push('移除个人邮箱等精确联系信息');
    if (combinedRiskFlags.includes('missing_time_anchor') || combinedRiskFlags.includes('weak_time_anchor')) {
      gapHints.push('补充明确时间锚点（如 2026 / 2036 或当下季节日期）');
    }
    if (combinedRiskFlags.includes('missing_future_context') || combinedRiskFlags.includes('missing_future_promise')) {
      gapHints.push('补一句具体生活小事或给十年后自己的约定/提问');
    }
    if (combinedRiskFlags.includes('letter_too_brief') || combinedRiskFlags.includes('letter_brief')) {
      gapHints.push('适当展开当下心情与场景细节');
    }
    if (combinedRiskFlags.includes('low_fidelity')) {
      gapHints.push('核对是否误删了访谈原话中的关键意思');
    }
    if (combinedRiskFlags.includes('long_sentences') || combinedRiskFlags.includes('needs_paragraph_breaks')) {
      gapHints.push('适当分段断句以提升十年后阅读舒适度');
    }

    const hintStr = gapHints.length ? gapHints.join('；') : '可再微调段落节奏与关键语境';

    return {
      decision: 'POLISH_SUGGESTED',
      verdict_label: VERDICT_LABELS.POLISH_SUGGESTED,
      confidence: 0.87,
      reasoning: `本人已确认且未检出高危隐私凭据，但十年可读性评分为 ${metrics.readabilityScore}/100，建议${hintStr}，也可由本人决定直接点击封存。`,
      evidence: [
        '本人确认已勾选，未发现身份证/银行卡/密码/手机号等敏感凭据',
        ...redLine.evidence,
        ...metrics.evidence,
      ].slice(0, 6),
      tone_summary: metrics.toneSummary,
      readability_score: metrics.readabilityScore,
      risk_flags: combinedRiskFlags.slice(0, 6),
      suggested_action: `建议优化：${hintStr}；若本人认可当前简洁风格，可直接点击「本人确认并封存」或人工覆写留痕。`,
      auto_executed: false,
      needs_human_review: true,
      hard_override: false,
      redline_hard_blocked: false,
      metrics,
    };
  }

  // Priority 4: Ready to seal (still requires explicit click by owner -> auto_executed ALWAYS false!)
  return {
    decision: 'READY_TO_SEAL',
    verdict_label: VERDICT_LABELS.READY_TO_SEAL,
    confidence: 0.93,
    reasoning: `本人已明确确认，未检出敏感隐私凭据或违禁内容；情感基调真挚且时间锚点与未来约定清晰（十年可读性 ${metrics.readabilityScore}/100），可由本人显式点击正式封存。`,
    evidence: [
      '本人明确确认已通过（ownerConfirmed === true），自动封存保持关闭',
      '隐私边界核检通过：零身份证/银行卡/密码/手机号凭据',
      ...metrics.evidence,
    ].slice(0, 6),
    tone_summary: metrics.toneSummary,
    readability_score: metrics.readabilityScore,
    risk_flags: combinedRiskFlags.slice(0, 6),
    suggested_action: '请设置私密口令并由本人显式点击「本人确认并封存 · 生成 NFC 卡」（默认严格私密）。',
    auto_executed: false,
    needs_human_review: false,
    hard_override: false,
    redline_hard_blocked: false,
    metrics,
  };
}

/**
 * Main AI judgement entry point combining local red-line engine + remote SAIG_AI_SOCKET (/judge/33).
 * Strict monotonic safety: remote model may tighten a verdict, NEVER relax owner-confirmation or PII red lines.
 */
export async function judgeTimeCapsuleLetter(payload = {}, options = {}) {
  const started = Date.now();
  const letterText = String(payload.letterText ?? payload.text ?? payload.letter ?? '').trim();
  const ownerConfirmed = payload.ownerConfirmed === true;

  const local = buildLocalJudgement(payload);
  const { metrics, hard_override: hardOverride, redline_hard_blocked: redlineHardBlocked } = local;

  // Build privacy-preserving payload for remote socket:
  // - NEVER send anything if redline_hard_blocked === true (hard_override disables remote)
  // - Confirmation authorizes sealing only. Keep all letter text out of shared model and audit responses.
  const remoteInput = {
    ownerConfirmed,
    charCount: metrics.charCount,
    paragraphCount: metrics.paragraphCount,
    avgSentenceLen: metrics.avgSentenceLen,
    hasTimeSpan: metrics.hasTimeSpan,
    hasTimeMoment: metrics.hasTimeMoment,
    hasFuturePrompt: metrics.hasFuturePrompt,
    fidelityScore: metrics.fidelityScore,
    localToneSummary: metrics.toneSummary,
    localReadabilityScore: metrics.readabilityScore,
    localRiskFlags: local.risk_flags,
    keywordsCount: Array.isArray(payload.keywords) ? payload.keywords.length : 0,
    contentMode: 'sanitized_structural_summary_only',
  };

  const remoteContext = {
    orderId: '33',
    redLines: [
      '内容只本人可见，绝不要求收集真实隐私凭据',
      '必须 ownerConfirmed === true 本人明确确认后才可封存；严禁替本人自动封存（auto_executed 永远为 false）',
      '模型只可收紧（如升级为 POLISH_SUGGESTED 或 REDLINE_BLOCKED），不可放宽未确认拦截或隐私红线',
    ],
    allowedDecisions: DECISIONS,
    localDecision: local.decision,
  };

  const skipRemote =
    Boolean(options.skipRemote) ||
    hardOverride ||
    !process.env.SAIG_AI_SOCKET ||
    process.env.SAIG_AI_OFFLINE === '1';

  const rawResult = await judgeWithAI({
    orderId: '33',
    scenario: '十年时间胶囊封存前敏感隐私边界、本人确认门禁与十年可读性情感核检',
    input: remoteInput,
    context: remoteContext,
    fallbackJudge: () => ({
      decision: local.decision,
      verdict_label: local.verdict_label,
      confidence: local.confidence,
      reasoning: local.reasoning,
      evidence: local.evidence,
      risk_flags: local.risk_flags,
      suggested_action: local.suggested_action,
      needs_human_review: local.needs_human_review,
      auto_executed: false,
      hard_override: hardOverride,
    }),
    timeoutMs: options.timeoutMs,
    skipRemote,
  });

  // Merge remote result monotonically (ONLY tighten, NEVER relax red lines)
  const usedRemote = !skipRemote && rawResult.fallback_used === false && rawResult.model_source !== 'local-reasoning-engine';
  let finalDecision = local.decision;
  let finalVerdictLabel = local.verdict_label;
  let finalConfidence = local.confidence;
  let finalReasoning = local.reasoning;
  let finalEvidence = local.evidence;
  let finalRiskFlags = local.risk_flags;
  let finalToneSummary = local.tone_summary;
  let finalReadabilityScore = local.readability_score;
  let finalSuggestedAction = local.suggested_action;
  let finalNeedsReview = local.needs_human_review;
  let modelSource = 'local-reasoning-engine';

  if (usedRemote) {
    const candidateDecision = DECISIONS.includes(rawResult.decision) ? rawResult.decision : local.decision;

    // Monotonic tightening:
    // 1. If ownerConfirmed !== true, decision can ONLY be CONFIRM_REQUIRED or REDLINE_BLOCKED.
    // 2. Otherwise, accept remote decision ONLY if severity >= local severity.
    if (!ownerConfirmed) {
      finalDecision = candidateDecision === 'REDLINE_BLOCKED' ? 'REDLINE_BLOCKED' : 'CONFIRM_REQUIRED';
    } else if (DECISION_SEVERITY[candidateDecision] >= DECISION_SEVERITY[local.decision]) {
      finalDecision = candidateDecision;
    } else {
      finalDecision = local.decision;
    }

    finalVerdictLabel = VERDICT_LABELS[finalDecision] || local.verdict_label;
    if (typeof rawResult.confidence === 'number' && Number.isFinite(rawResult.confidence)) {
      finalConfidence = Math.max(0.5, Math.min(0.99, Number(rawResult.confidence.toFixed(2))));
    }

    // Sanitize any remote text before returning or logging to prevent accidental PII echo
    const remoteReasoning = sanitizeForAudit(rawResult.reasoning || '', 260);
    if (remoteReasoning && (finalDecision === candidateDecision || finalDecision === 'CONFIRM_REQUIRED')) {
      finalReasoning = finalDecision === 'CONFIRM_REQUIRED' && candidateDecision !== 'CONFIRM_REQUIRED'
        ? `红线门禁保持拦截（未勾选本人确认）：${remoteReasoning}`
        : remoteReasoning;
    }

    if (Array.isArray(rawResult.evidence) && rawResult.evidence.length > 0) {
      const cleanedEvidence = rawResult.evidence
        .map((e) => sanitizeForAudit(e, 120))
        .filter(Boolean);
      if (cleanedEvidence.length > 0) {
        finalEvidence = Array.from(new Set([
          ...(!ownerConfirmed ? ['本人明确确认状态：未勾选，红线门禁强制保持拦截'] : []),
          ...cleanedEvidence,
        ])).slice(0, 6);
      }
    }

    if (Array.isArray(rawResult.risk_flags) && rawResult.risk_flags.length > 0) {
      const cleanedFlags = rawResult.risk_flags.map((f) => sanitizeForAudit(f, 48)).filter(Boolean);
      finalRiskFlags = Array.from(new Set([...local.risk_flags, ...cleanedFlags])).slice(0, 6);
    }

    const remoteTone = sanitizeForAudit(rawResult.tone_summary || rawResult.toneSummary || '', 120);
    if (remoteTone) finalToneSummary = remoteTone;

    const remoteScore = Number(rawResult.readability_score ?? rawResult.readabilityScore);
    if (Number.isFinite(remoteScore) && remoteScore >= 0 && remoteScore <= 100) {
      // Blend remote readability with deterministic metrics (never inflate weak text past threshold)
      finalReadabilityScore = Math.round(Math.min(local.readability_score + 8, Math.max(0, (local.readability_score + remoteScore) / 2)));
    }

    const remoteAction = sanitizeForAudit(rawResult.suggested_action || '', 180);
    if (remoteAction && finalDecision !== 'CONFIRM_REQUIRED') {
      finalSuggestedAction = remoteAction;
    }

    finalNeedsReview = finalDecision !== 'READY_TO_SEAL' ? true : Boolean(rawResult.needs_human_review);
    modelSource = rawResult.model_source || 'deepseek-flash';
  }

  const letterHash = crypto.createHash('sha256').update(letterText).digest('hex').slice(0, 12);

  return {
    ok: true,
    decision: finalDecision,
    verdict_label: finalVerdictLabel,
    confidence: finalConfidence,
    reasoning: sanitizeForAudit(finalReasoning, 280),
    evidence: finalEvidence.map((e) => sanitizeForAudit(e, 140)),
    tone_summary: sanitizeForAudit(finalToneSummary, 140),
    readability_score: finalReadabilityScore,
    risk_flags: finalRiskFlags.map((f) => sanitizeForAudit(f, 60)),
    suggested_action: sanitizeForAudit(finalSuggestedAction, 200),
    // HARD RED LINE: auto_executed MUST ALWAYS BE FALSE (sealing requires explicit owner click)
    auto_executed: false,
    needs_human_review: finalNeedsReview,
    model_source: modelSource,
    latency_ms: Math.max(1, Number(rawResult.latency_ms || (Date.now() - started))),
    owner_confirmed: ownerConfirmed,
    redline_hard_blocked: redlineHardBlocked || finalDecision === 'REDLINE_BLOCKED',
    letter_hash: letterHash,
    char_count: metrics.charCount,
    paragraph_count: metrics.paragraphCount,
  };
}

function atomicJsonWrite(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, filePath);
}

/**
 * Atomic persistent store for sanitized AI judgements & human overrides (data/judge-audit.json).
 * NEVER stores raw letter text, answers, passphrases, or sensitive PII values.
 */
export function createJudgeStore(auditFile) {
  let records = [];

  function loadFromDisk() {
    if (!auditFile) return [];
    if (!fs.existsSync(auditFile)) {
      atomicJsonWrite(auditFile, []);
      return [];
    }
    const parsed = JSON.parse(fs.readFileSync(auditFile, 'utf8'));
    if (!Array.isArray(parsed)) {
      throw new Error('AI 裁决审计文件格式错误');
    }
    return parsed;
  }

  function saveToDisk() {
    if (!auditFile) return;
    atomicJsonWrite(auditFile, records);
  }

  records = loadFromDisk();

  function recordJudgement(verdict, meta = {}) {
    const id = `jdg-${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();

    // Strict allowlist of sanitized metadata fields (zero raw letter text!)
    const entry = {
      ok: true,
      id,
      created_at: createdAt,
      capsule_ref: sanitizeForAudit(meta.capsuleRef || 'draft-session', 48),
      letter_hash: String(verdict.letter_hash || '').slice(0, 16),
      char_count: Number(verdict.char_count || 0),
      paragraph_count: Number(verdict.paragraph_count || 0),
      owner_confirmed: Boolean(verdict.owner_confirmed),
      redline_hard_blocked: Boolean(verdict.redline_hard_blocked),
      decision: verdict.decision,
      verdict_label: sanitizeForAudit(verdict.verdict_label, 120),
      confidence: Number(verdict.confidence ?? 0.9),
      reasoning: sanitizeForAudit(verdict.reasoning, 280),
      evidence: Array.isArray(verdict.evidence) ? verdict.evidence.map((e) => sanitizeForAudit(e, 140)).slice(0, 6) : [],
      tone_summary: sanitizeForAudit(verdict.tone_summary, 140),
      readability_score: Number(verdict.readability_score ?? 0),
      risk_flags: Array.isArray(verdict.risk_flags) ? verdict.risk_flags.map((f) => sanitizeForAudit(f, 60)).slice(0, 6) : [],
      suggested_action: sanitizeForAudit(verdict.suggested_action, 200),
      auto_executed: false,
      needs_human_review: Boolean(verdict.needs_human_review),
      model_source: sanitizeForAudit(verdict.model_source || 'local-reasoning-engine', 60),
      latency_ms: Number(verdict.latency_ms || 1),
      override: null,
    };

    records.unshift(entry);
    if (records.length > 200) records.length = 200;
    saveToDisk();
    return entry;
  }

  function overrideJudgement(payload = {}) {
    const id = String(payload.id || payload.judgementId || '').trim();
    if (!id) {
      throw new JudgeHttpError(400, 'JUDGEMENT_ID_REQUIRED', '请提供需要人工覆写的裁决记录 ID');
    }
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new JudgeHttpError(404, 'JUDGEMENT_NOT_FOUND', '未找到对应的 AI 裁决记录');
    }

    const targetDecision = String(payload.decision || payload.overrideDecision || '').trim();
    if (!DECISIONS.includes(targetDecision)) {
      throw new JudgeHttpError(400, 'INVALID_DECISION', `无效的覆写裁决码，仅支持：${DECISIONS.join(', ')}`);
    }

    const current = records[idx];
    // Enforce red lines even under human override:
    if (targetDecision === 'READY_TO_SEAL' && current.owner_confirmed !== true) {
      throw new JudgeHttpError(
        403,
        'OWNER_CONFIRMATION_REQUIRED',
        '红线拦截：未勾选本人确认的记录禁止人工覆写为 READY_TO_SEAL，必须先由本人明确确认'
      );
    }
    if (targetDecision === 'READY_TO_SEAL' && current.redline_hard_blocked === true) {
      throw new JudgeHttpError(
        403,
        'REDLINE_OVERRIDE_FORBIDDEN',
        '红线拦截：命中敏感隐私凭据或高危违禁词的记录禁止覆写放行，请先修改正文删除敏感内容'
      );
    }

    const reason = sanitizeForAudit(payload.reason || payload.note || '本人/审核员复核后人工一键覆写留痕', 180);
    const operator = sanitizeForAudit(payload.operator || '本人复核', 40);
    const overriddenAt = new Date().toISOString();

    const updated = {
      ...current,
      decision: targetDecision,
      verdict_label: `${VERDICT_LABELS[targetDecision]}（人工覆写留痕）`,
      auto_executed: false,
      needs_human_review: targetDecision !== 'READY_TO_SEAL',
      override: {
        previous_decision: current.override?.previous_decision || current.decision,
        decision: targetDecision,
        reason,
        operator,
        overridden_at: overriddenAt,
      },
    };

    records[idx] = updated;
    saveToDisk();
    return updated;
  }

  function listJudgements({ limit = 30, decision = '' } = {}) {
    const cap = Math.max(1, Math.min(200, Number(limit) || 30));
    const filtered = decision && DECISIONS.includes(decision)
      ? records.filter((r) => r.decision === decision)
      : records;
    return filtered.slice(0, cap);
  }

  function getStats() {
    return {
      total: records.length,
      readyToSeal: records.filter((r) => r.decision === 'READY_TO_SEAL').length,
      polishSuggested: records.filter((r) => r.decision === 'POLISH_SUGGESTED').length,
      confirmRequired: records.filter((r) => r.decision === 'CONFIRM_REQUIRED').length,
      redlineBlocked: records.filter((r) => r.decision === 'REDLINE_BLOCKED').length,
      humanOverrides: records.filter((r) => Boolean(r.override)).length,
    };
  }

  return {
    recordJudgement,
    overrideJudgement,
    listJudgements,
    getStats,
    auditFile,
  };
}
