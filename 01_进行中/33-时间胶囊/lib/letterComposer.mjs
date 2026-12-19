import { cleanPhrase, evaluateFidelity, normalizeKeywords } from '../public/fidelity.js';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
export { evaluateFidelity, normalizeKeywords };

import { INTERVIEW_STEPS, composeLetterDraft } from '../public/letter-draft.js';
export { INTERVIEW_STEPS, composeLetterDraft };

export const VIRTUAL_SAMPLE_SCRIPTS = [
  {
    id: 'virtual-linqi',
    personaLabel: '虚拟示例人物 · 林栖（建筑系研究生）',
    authorAlias: '林栖（虚拟示例）',
    moodTag: 'hopeful',
    seasonTag: 'autumn',
    step1_moment: '此刻在东湖磨山脚下的长椅上，十月的桂花味刚散了一半，手里握着温热的豆浆，心里既踏实又对毕业后的日子满怀好奇',
    step2_smallThing: '前天整理旧速写本，翻到三年前随手画的一盏路灯，突然发现自己一直喜欢的其实都是安静发光的小事物',
    step3_keywords: ['从容', '好奇', '留白'],
    step4_question: '十年后的你，是不是还保持着随时掏出小本子画几笔的习惯，没有被忙碌磨平对街角光影的敏感？',
    step5_tone: 'warm',
    salutation: '亲爱的 2036 年的林栖',
  },
  {
    id: 'virtual-suwanning',
    personaLabel: '虚拟示例人物 · 苏晚宁（社区书店策展人）',
    authorAlias: '苏晚宁（虚拟示例）',
    moodTag: 'calm',
    seasonTag: 'winter',
    step1_moment: '此刻刚给社区小书店关上暖黄的吊灯，窗外风声很轻，今天虽然站了一整天，但心里很满、很稳',
    step2_smallThing: '下午有一位退休阿姨来借了本诗集，临走时悄悄在台历上留了一张手写纸条说「这里让人不怕变老」',
    step3_keywords: ['真诚', '松弛', '依然温柔'],
    step4_question: '十年后的你，还愿意为陌生人的一个小故事停下来泡一壶茶吗？',
    step5_tone: 'poetic',
    salutation: '致 2036 年冬夜的晚宁',
  },
  {
    id: 'virtual-zhouyuan',
    personaLabel: '虚拟示例人物 · 周予安（独立软件工程师）',
    authorAlias: '周予安（虚拟示例）',
    moodTag: 'determined',
    seasonTag: 'spring',
    step1_moment: '此刻在自家书桌前，刚把一台旧电脑清灰重装完，窗台上的薄荷抽出两片新叶，脑子比前几个月清醒很多',
    step2_smallThing: '上周下定决心关掉了三个无意义的焦虑群，每天晚上十一点前放下手机，睡眠居然一下子好了起来',
    step3_keywords: ['笃定', '健康', '不被催促'],
    step4_question: '十年后的你，是不是真的守住了自己的节奏，做了至少一件只因为热爱而坚持下来的作品？',
    step5_tone: 'candid',
    salutation: '2036 年的予安，你好',
  },
];

const SENSITIVE_LOCAL_ONLY_RE = /(?:[0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|银行卡|储蓄卡|信用卡|密码\s*[:：=]|sk-[a-z0-9_-]{10,}|passport|id\s*card|自杀|轻生|自残/i;

const LETTER_WORK_SCHEMA = {
  title: '不超过18字的信件标题（如“写给 2036 年的自己”或贴合内容的温润标题）',
  paragraphs: [
    { stepKey: 'step1_moment', text: '第一段：自然展开此刻的场景与心情，必须逐字完整保留 moment 原话，不虚构未提供的人物或经历' },
    { stepKey: 'step2_smallThing', text: '第二段：自然衔接那件想记住的小事，必须逐字完整保留 smallThing 原话，不虚构新人物或经历' },
    { stepKey: 'step3_keywords', text: '第三段：围绕留给十年后的关键词温柔寄语，必须逐字完整保留全部 keywords' },
    { stepKey: 'step4_question', text: '第四段：收束全信并向十年后的自己发出提问，必须逐字完整保留 question 原话' },
  ],
  closing: '不超过24字的收尾祝福语（不要写落款横线与日期，系统自动附落款）',
};

function ensureSentenceEnd(text, fallbackEnd = '。') {
  const s = cleanPhrase(text);
  if (!s) return '';
  return /[。！？!?；;…”」』.]$/.test(s) ? s : `${s}${fallbackEnd}`;
}

/**
 * 异步优先走共享 AI 网关 POST /work/33（deepseek-flash）撰写十年信件，
 * 并由服务端立即以 evaluateFidelity 强校验全部关键词与原话 100% 忠实保留；
 * 含敏感隐私输入、离线、超时或偏离原话过多时平滑回退本地模板引擎。
 */
export async function composeLetterDraftAsync(input = {}) {
  const started = Date.now();
  const baseDraft = composeLetterDraft(input);

  const combinedInput = [
    baseDraft.salutation,
    baseDraft.authorAlias,
    baseDraft.answers.step1_moment,
    baseDraft.answers.step2_smallThing,
    baseDraft.keywords.join('、'),
    baseDraft.answers.step4_question,
  ].join('\n');

  if (input.preferLocal || SENSITIVE_LOCAL_ONLY_RE.test(combinedInput) || !isWorkAiAvailable()) {
    return {
      ...baseDraft,
      usedAi: false,
      modelSource: 'local-composer',
      model_source: 'local-composer',
      fallbackReason: input.preferLocal
        ? 'prefer_local'
        : SENSITIVE_LOCAL_ONLY_RE.test(combinedInput)
          ? 'sensitive_input_local_only'
          : (process.env.SAIG_AI_OFFLINE === '1' ? 'offline_mode' : 'ai_unavailable'),
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  const toneMeta = INTERVIEW_STEPS[4].tones.find((t) => t.id === baseDraft.tone) || INTERVIEW_STEPS[4].tones[0];

  const aiRes = await callWorkAI('33', {
    action: 'compose_letter',
    input: {
      salutation: baseDraft.salutation,
      authorAlias: baseDraft.authorAlias,
      sealYear: baseDraft.sealYear,
      unlockYear: baseDraft.unlockYear,
      dateLabel: baseDraft.dateLabel,
      tone: baseDraft.tone,
      toneLabel: toneMeta.label,
      toneDesc: toneMeta.desc,
      moodTag: baseDraft.moodTag,
      seasonTag: baseDraft.seasonTag,
      moment: baseDraft.answers.step1_moment,
      smallThing: baseDraft.answers.step2_smallThing,
      keywords: baseDraft.keywords,
      question: baseDraft.answers.step4_question,
    },
    context: {
      rules: [
        '用第一人称写一封真挚动人、结构自然、绝不套话的写给十年后自己的中文信件',
        '必须完整逐字保留 moment、smallThing、所有 keywords 与 question 原话，不得删改或省略原话核心句',
        '严禁虚构用户未提供的人物姓名、地点、事件或编造经历，只围绕用户给定内容真诚润色与串联',
        '总字数建议在 220 至 620 字之间，语气严格契合 toneLabel 与 toneDesc',
      ],
    },
    schema: LETTER_WORK_SCHEMA,
  });

  if (!aiRes.ok || !aiRes.data || typeof aiRes.data !== 'object') {
    return {
      ...baseDraft,
      usedAi: false,
      modelSource: 'local-composer',
      model_source: 'local-composer',
      fallbackReason: aiRes.reason || 'ai_unavailable',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  const data = aiRes.data;
  const stepMap = new Map();
  if (Array.isArray(data.paragraphs)) {
    for (const item of data.paragraphs) {
      if (typeof item === 'string' && cleanPhrase(item)) {
        const orderKeys = ['step1_moment', 'step2_smallThing', 'step3_keywords', 'step4_question'];
        const nextKey = orderKeys.find((k) => !stepMap.has(k));
        if (nextKey) stepMap.set(nextKey, cleanPhrase(item));
      } else if (item && typeof item === 'object') {
        const key = String(item.stepKey || '').trim();
        const txt = cleanPhrase(item.text || item.content || '');
        if (key && txt) stepMap.set(key, txt);
      }
    }
  }

  // 若模型仅返回 fullLetter 字符串而非 4 段结构，也平滑拆段兼容
  if (stepMap.size === 0 && typeof data.fullLetter === 'string' && cleanPhrase(data.fullLetter).length >= 60) {
    const rawBlocks = cleanPhrase(data.fullLetter)
      .split(/\n{2,}/)
      .map((s) => cleanPhrase(s))
      .filter((s) => s && !s.startsWith(baseDraft.salutation) && !s.startsWith('——'));
    const orderKeys = ['step1_moment', 'step2_smallThing', 'step3_keywords', 'step4_question'];
    rawBlocks.slice(0, 4).forEach((blk, idx) => {
      if (orderKeys[idx]) stepMap.set(orderKeys[idx], blk);
    });
  }

  if (stepMap.size < 2) {
    return {
      ...baseDraft,
      usedAi: false,
      modelSource: 'local-composer',
      model_source: 'local-composer',
      fallbackReason: 'ai_incomplete_structure',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  const aiParagraphs = baseDraft.paragraphs.map((bp) => ({
    ...bp,
    text: stepMap.get(bp.stepKey) || bp.text,
  }));

  const rawClosingLine = cleanPhrase(data.closing || '')
    .split('\n')[0]
    .replace(/^——.*$/, '')
    .trim();
  const closingLine = rawClosingLine && rawClosingLine.length <= 45
    ? rawClosingLine
    : baseDraft.closing.split('\n')[0];
  const aiClosing = `${closingLine}\n—— ${baseDraft.authorAlias} · ${baseDraft.dateLabel}`;

  let aiFullLetter = `${baseDraft.salutation}：\n\n${aiParagraphs.map((p) => p.text).join('\n\n')}\n\n${aiClosing}`;
  if (SENSITIVE_LOCAL_ONLY_RE.test(aiFullLetter) || aiFullLetter.length > 1400) {
    return {
      ...baseDraft,
      usedAi: false,
      modelSource: 'local-composer',
      model_source: 'local-composer',
      fallbackReason: 'ai_redline_or_length',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // 立即用现有 fidelity 检查逐字忠实度
  let fidelityReport = evaluateFidelity(aiFullLetter, baseDraft.answers);
  let fidelitySupplemented = false;

  // 若模型遗漏超过一半锚点，直接回退本地引擎确保绝不偏离原话
  if (fidelityReport.totalAnchors > 0 && fidelityReport.exactCount < Math.ceil(fidelityReport.totalAnchors / 2)) {
    return {
      ...baseDraft,
      usedAi: false,
      modelSource: 'local-composer',
      model_source: 'local-composer',
      fallbackReason: 'ai_fidelity_too_low',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  // 若仅个别原话/关键词被轻度改写，在对应段落精准补足原话锚点，保证 100% 忠于原话
  if (fidelityReport.fidelityScore < 100) {
    const missingByStep = new Map();
    for (const anchor of fidelityReport.anchors) {
      if (!anchor.exactMatch) {
        const list = missingByStep.get(anchor.stepKey) || [];
        list.push(anchor.originalPhrase);
        missingByStep.set(anchor.stepKey, list);
      }
    }
    for (const para of aiParagraphs) {
      const missing = missingByStep.get(para.stepKey);
      if (!missing || missing.length === 0) continue;
      if (para.stepKey === 'step3_keywords') {
        const kws = missing.map((k) => `「${k}」`).join('、');
        para.text = `${ensureSentenceEnd(para.text)}也把${kws}原原本本留给十年后的你。`;
      } else if (para.stepKey === 'step4_question') {
        para.text = `${ensureSentenceEnd(para.text)}\n${ensureSentenceEnd(missing[0], '？')}`;
      } else {
        para.text = `${ensureSentenceEnd(para.text)}\n${ensureSentenceEnd(missing[0])}`;
      }
    }
    aiFullLetter = `${baseDraft.salutation}：\n\n${aiParagraphs.map((p) => p.text).join('\n\n')}\n\n${aiClosing}`;
    fidelityReport = evaluateFidelity(aiFullLetter, baseDraft.answers);
    fidelitySupplemented = true;
  }

  if (fidelityReport.fidelityScore < 100) {
    return {
      ...baseDraft,
      usedAi: false,
      modelSource: 'local-composer',
      model_source: 'local-composer',
      fallbackReason: 'ai_fidelity_failed',
      latencyMs: Math.max(1, Date.now() - started),
    };
  }

  const aiTitle = cleanPhrase(data.title || '');
  const finalTitle = aiTitle && aiTitle.length <= 24 && !SENSITIVE_LOCAL_ONLY_RE.test(aiTitle)
    ? aiTitle
    : baseDraft.title;
  const modelName = aiRes.model || 'deepseek-flash';

  return {
    ...baseDraft,
    title: finalTitle,
    paragraphs: aiParagraphs,
    closing: aiClosing,
    fullLetter: aiFullLetter,
    fidelityReport,
    fidelitySupplemented,
    usedAi: true,
    modelSource: modelName,
    model_source: modelName,
    latencyMs: Math.max(1, Date.now() - started),
  };
}
