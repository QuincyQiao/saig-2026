import { cleanPhrase, evaluateFidelity, normalizeKeywords } from '../public/fidelity.js';
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
export { evaluateFidelity, normalizeKeywords };

/**
 * Guided 5-step 3-minute interview companion & faithful Chinese letter composer.
 * Preserves the user's exact words via explicit verbatim anchor mapping.
 */

export const INTERVIEW_STEPS = [
  {
    id: 'step1_moment',
    index: 1,
    title: '此刻的坐标与心情',
    prompt: '先慢下来几秒钟：此刻你在哪里？周围是什么光线或声音，心里装着怎样的情绪？',
    subPrompt: '不用写得很文学，像给熟人发一条语音那样说就好。',
    placeholder: '例如：此刻在武汉东湖边的咖啡馆窗边，微风有点凉，刚忙完一阵，心里既松了口气又有点期待。',
    targetSeconds: 25,
    quickInspirations: [
      '此刻坐在窗边台灯下，外面刚下过小雨，有点累，但心里难得安静下来',
      '此刻在校园图书馆靠窗的位置，傍晚的风吹进来，对未来有一点忐忑也有一点光亮',
      '此刻刚结束一段忙碌的工作，手边放着一杯温热的茶，想趁今晚把心里的念头留下来',
    ],
  },
  {
    id: 'step2_smallThing',
    index: 2,
    title: '最想记住的小事',
    prompt: '今年或最近，有一件看似微小、但你很怕十年后会忘掉的具体小事吗？',
    subPrompt: '越具体的小事，十年后翻开时越有温度。',
    placeholder: '例如：上周五和朋友散步聊了三个小时，居然忘了看手机，回家路上觉得日子很踏实。',
    targetSeconds: 30,
    quickInspirations: [
      '前几天一个人沿着江边走了五公里，看到晚霞把水面染成橘金色，突然觉得慢下来也没关系',
      '今年第一次独立做完了一个一直拖延的小项目，虽然不完美，但按下完成键那一刻很骄傲',
      '某个加班后的深夜，楼下便利店阿姨多送了我一颗温热的茶叶蛋，让我记了好久',
    ],
  },
  {
    id: 'step3_keywords',
    index: 3,
    title: '给十年后的自己留几个词',
    prompt: '如果能把几个词刻在信封上，你会选什么？',
    subPrompt: '可点选推荐词，也可以完全换成你自己的词（1 至 3 个）。',
    placeholder: '输入 1 至 3 个关键词，用逗号或空格隔开，例如：从容、好奇、自在',
    targetSeconds: 20,
    suggestedKeywords: ['从容', '好奇', '松弛', '笃定', '真诚', '健康', '热爱', '不被催促', '依然温柔', '勇敢试错', '好好睡觉', '留白'],
  },
  {
    id: 'step4_question',
    index: 4,
    title: '十年后最想确认的一件事',
    prompt: '如果 2036 年的你正拆开这封信，你最想追问、或最想向 TA 确认哪一件事？',
    subPrompt: '可以是一个小小的约定，也可以是一句只问自己的话。',
    placeholder: '例如：十年后的你，是不是还留着那份想出发就出发的冲动，有没有好好照顾自己的身体？',
    targetSeconds: 30,
    quickInspirations: [
      '十年后的你，还在和当初珍惜的那些人保持联系吗？有没有按时吃饭、好好睡觉？',
      '十年后的你，回头看今年纠结的那些选择，是不是已经能笑着说一句「还好当时没放弃」？',
      '十年后的你，有没有学会不再总是苛责自己，允许生活偶尔绕一点远路？',
    ],
  },
  {
    id: 'step5_tone',
    index: 5,
    title: '选择语气与落款',
    prompt: '最后一小步：这封信想用哪种口吻寄给十年后的自己？',
    subPrompt: '系统会严格保留你的原话与真实意思，只按所选语气做轻度串联与润色，且保存前可逐句修改。',
    targetSeconds: 15,
    tones: [
      {
        id: 'warm',
        label: '温柔娓娓道来',
        desc: '像冬夜灯下慢慢写给自己的长信，柔和克制',
        defaultSalutation: '亲爱的 2036 年的我',
      },
      {
        id: 'candid',
        label: '清醒坦诚直白',
        desc: '少修饰、直面内心，像多年老友坦诚对话',
        defaultSalutation: '2036 年的自己，见字如晤',
      },
      {
        id: 'playful',
        label: '轻快带点幽默',
        desc: '轻松自在，给十年后的自己留一个会心一笑',
        defaultSalutation: '嘿，2036 年的资深版我',
      },
      {
        id: 'poetic',
        label: '诗意留白',
        desc: '干净疏朗、留有余韵，像一枚时光书签',
        defaultSalutation: '致十年后的我',
      },
    ],
  },
];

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

/**
 * Compose a faithful, emotionally grounded 10-year letter strictly anchored to the user's own words.
 */
export function composeLetterDraft(input = {}) {
  const toneId = ['warm', 'candid', 'playful', 'poetic'].includes(input.step5_tone)
    ? input.step5_tone
    : 'warm';
  const toneMeta = INTERVIEW_STEPS[4].tones.find((t) => t.id === toneId) || INTERVIEW_STEPS[4].tones[0];

  const moment = cleanPhrase(input.step1_moment);
  const smallThing = cleanPhrase(input.step2_smallThing);
  const keywords = normalizeKeywords(input.step3_keywords);
  const question = cleanPhrase(input.step4_question);

  if (!moment || !smallThing || keywords.length === 0 || !question) {
    const missing = [];
    if (!moment) missing.push('此刻的坐标与心情');
    if (!smallThing) missing.push('最想记住的小事');
    if (keywords.length === 0) missing.push('给 2036 年的关键词');
    if (!question) missing.push('十年后最想确认的一件事');
    throw new Error(`请先完成引导问题：${missing.join('、')}`);
  }

  const authorAlias = cleanPhrase(input.authorAlias) || '2026 年的自己';
  const salutation = cleanPhrase(input.salutation) || toneMeta.defaultSalutation;
  const kwJoined = keywords.map((k) => `「${k}」`).join('、');

  const now = new Date();
  const sealYear = now.getFullYear();
  const unlockYear = sealYear + 10;
  const dateLabel = `${sealYear} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日`;

  const finish = (text, end = '。') => /[。！？!?；;，,…”」』.]$/u.test(text) ? text : text + end;
  const lines = {
    warm: ['写下这封信的时候，想让你看见这一刻。', '还想和你说件小事。', '送你几个词', '隔着十年，想问问你。', '十年后见。'],
    candid: ['现在的我。', '记一件小事。', '留给你的词', '我想问你。', '写到这里。'],
    playful: [`来自 ${sealYear} 年的我，报个到！`, '考考你的记性，还记得这件事吗？', '随信附上', '最后一题，留给你来答。', '隔空击掌！'],
    poetic: ['把这一刻，折进纸里。', '也留一页给那天。', '寄往十年后的印章', '在信的末尾，留下一问。', '展信时，恰好相逢。'],
  };
  const [opening, memory, words, ask, goodbye] = lines[toneId];
  const chosen = {
    p1: `${opening}
${finish(moment)}`,
    p2: `${memory}
${finish(smallThing)}`,
    p3: `${words}：${kwJoined}。`,
    p4: `${ask}
${finish(question, '？')}`,
    closing: `${goodbye}
—— ${authorAlias} · ${dateLabel}`,
  };
  const paragraphs = [
    {
      id: 'p1',
      stepKey: 'step1_moment',
      stepLabel: '步骤 1 · 此刻坐标与心情',
      anchorText: moment,
      text: chosen.p1,
    },
    {
      id: 'p2',
      stepKey: 'step2_smallThing',
      stepLabel: '步骤 2 · 最想记住的小事',
      anchorText: smallThing,
      text: chosen.p2,
    },
    {
      id: 'p3',
      stepKey: 'step3_keywords',
      stepLabel: '步骤 3 · 关键词',
      anchorText: kwJoined,
      text: chosen.p3,
    },
    {
      id: 'p4',
      stepKey: 'step4_question',
      stepLabel: '步骤 4 · 十年后最想确认的事',
      anchorText: question,
      text: chosen.p4,
    },
  ];

  const fullLetter = `${salutation}：\n\n${paragraphs.map((p) => p.text).join('\n\n')}\n\n${chosen.closing}`;
  const fidelityReport = evaluateFidelity(fullLetter, {
    step1_moment: moment,
    step2_smallThing: smallThing,
    step3_keywords: keywords,
    step4_question: question,
  });

  const elapsedSeconds = Math.max(0, Number(input.elapsedSeconds || 0));

  return {
    isDraft: true,
    persisted: false,
    title: `写给 ${unlockYear} 年的自己`,
    salutation,
    authorAlias,
    sealYear,
    unlockYear,
    dateLabel,
    tone: toneId,
    toneLabel: toneMeta.label,
    moodTag: input.moodTag || 'warm',
    seasonTag: input.seasonTag || 'autumn',
    keywords,
    elapsedSeconds,
    withinThreeMinutes: elapsedSeconds <= 180,
    paragraphs,
    closing: chosen.closing,
    fullLetter,
    fidelityReport,
    answers: {
      step1_moment: moment,
      step2_smallThing: smallThing,
      step3_keywords: keywords,
      step4_question: question,
      step5_tone: toneId,
    },
    draftNotice: '当前为草稿预览态（尚未写入正式胶囊库，也未生成 NFC 卡）。可自由修改任意句子，仅在点击「本人确认并封存」后才正式保存。',
    usedAi: false,
    modelSource: 'local-composer',
    model_source: 'local-composer',
  };
}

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
