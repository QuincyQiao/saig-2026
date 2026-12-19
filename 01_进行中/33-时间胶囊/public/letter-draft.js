import { cleanPhrase, evaluateFidelity, normalizeKeywords } from './fidelity.js';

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
    prompt: '如果十年后的你正拆开这封信，你最想追问、或最想向 TA 确认哪一件事？',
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
        defaultSalutation: '亲爱的十年后的我',
      },
      {
        id: 'candid',
        label: '清醒坦诚直白',
        desc: '少修饰、直面内心，像多年老友坦诚对话',
        defaultSalutation: '十年后的自己，见字如晤',
      },
      {
        id: 'playful',
        label: '轻快带点幽默',
        desc: '轻松自在，给十年后的自己留一个会心一笑',
        defaultSalutation: '嘿，十年后的我',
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
    if (keywords.length === 0) missing.push('给十年后的关键词');
    if (!question) missing.push('十年后最想确认的一件事');
    throw new Error(`请先完成引导问题：${missing.join('、')}`);
  }

  const authorAlias = cleanPhrase(input.authorAlias) || '此刻的自己';
  const salutation = cleanPhrase(input.salutation) || toneMeta.defaultSalutation;
  const kwJoined = keywords.map((k) => `「${k}」`).join('、');

  const now = new Date();
  const sealYear = now.getFullYear();
  const unlockYear = sealYear + 10;
  const dateLabel = `${sealYear} 年 ${now.getMonth() + 1} 月 ${now.getDate()} 日`;

  const finish = (text, end = '。') => /[。！？!?；;，,…”」』.]$/u.test(text) ? text : text + end;
  // Keep the author's voice. Connect fragments, skip redundant prompts and
  // never turn a wish, promise or statement into a question.
  const voice = {
    warm: ['请记得', '把这些词送给你', '十年后见。'],
    candid: ['', '留给你的词', '写到这里。'],
    playful: ['还记得吗？', '拆开这封信，也收下', '隔空击掌！'],
    poetic: ['在这一页留下', '寄往十年后的字', '展信时，恰好相逢。'],
  }[toneId];
  const recall = /^(还记得|记得|我|那|昨|今|上|去|前|有|第|每|当|最近|希望|别|请)|[。！？!?\n]/u.test(smallThing)
    || smallThing.length > 16 || !voice[0] ? '' : voice[0] + (voice[0].endsWith('？') ? '' : '，');
  const asks = /吗$|呢$|如何|为何|[怎哪谁]|有没有|是否|是不是|会不会|几次|多少|什么/u.test(question);
  const chosen = {
    p1: finish(moment),
    p2: recall + finish(smallThing),
    p3: `${voice[1]}：${kwJoined}。`,
    p4: finish(question, asks ? '？' : '。'),
    closing: `${voice[2]}\n—— ${authorAlias} · ${dateLabel}`,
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

