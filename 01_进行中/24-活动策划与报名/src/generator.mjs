import {schedule} from './event-flow.mjs';
import {draftEdition,safeDraft,productionCalendar} from './plan-copy.mjs';
/**
 * 江岸区文化活动策划案、多渠道宣传文案与复盘小结生成引擎
 * 在线优先直连共享工作网关 POST /work/24（deepseek-flash）针对任意主题动态生成完整策划案与差异化多渠道文案，
 * 离线或单测无网关时平滑回退本地结构化编排引擎。
 */

import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';

const CATEGORY_PROFILES = {
  photography: {
    keywords: ['摄影', '拍照', '街拍', '影像', '胶片', '镜头'],
    label: '城市人文与影像沙龙',
    defaultStyle: 'magazine',
    tone: '红砖民国人文 · 克制雅致',
    positioningSuffix: '以“行走阅读＋镜头定格”为核心体验，将江岸百年建筑肌理转化为年轻人可感知、可传播的城市美学共创现场。',
    audience: '武汉本地青年摄影爱好者、城市漫步（Citywalk）社群成员、高校建筑/设计专业学生及汉口老街区文化关注者',
    highlights: [
      '红砖拱窗与老里份光影黄金机位导览，由在地人文向导拆解建筑年代细节',
      '15分钟快闪构图微课堂＋分组采风任务卡，零基础手机也能拍出画报质感',
      '现场即拍即评与明信片小展，每位参与者带走一张专属江岸光影纪念卡'
    ],
    materials: [
      { category: '导览装备', item: '无线讲解耳麦套装', qtyFn: (c) => `${c + 2} 副（含2副备用）`, owner: '物料组', note: '出发前检查电量，在集合点试音' },
      { category: '视觉物料', item: '红砖色手举引导牌 & 签到台立牌', qtyFn: () => '2 套', owner: '视觉组', note: '含本活动专属报名/签到二维码' },
      { category: '体验道具', item: '老里份采风任务卡（牛皮纸印制）', qtyFn: (c) => `${c + 5} 张`, owner: '策划组', note: '标注3个推荐机位与安全提示' },
      { category: '文创伴手', item: '墨以文化江岸建筑明信片 & 纸质贴纸', qtyFn: (c) => `${c} 份`, owner: '物料组', note: '签到核验后发放' },
      { category: '后勤保障', item: '瓶装饮用水、一次性雨衣、急救包', qtyFn: (c) => `水 ${c + 6} 瓶 / 雨衣 ${c} 件 / 急救包 1 套`, owner: '场务组', note: '应对户外天气变化' }
    ],
    routeZones: [
      { zone: '签到集结区（开场前20分钟）', flow: '入口核验本活动签到码 → 领取耳麦与采风任务卡 → 破冰分组（每组6-8人）', staff: '接待签到 1 人 + 物料分发 1 人' },
      { zone: '建筑导览与实拍动线（主体90分钟）', flow: '主地标开篇讲述 → 3处特色巷弄机位轮转拍摄 → 摄影导师流动点拨构图与用光', staff: '人文主讲 1 人 + 摄影指导 1 人 + 收尾压队安全员 1 人' },
      { zone: '经许可的作品交流区（尾声40分钟）', flow: '精选作品投屏/传阅互评 → 颁发最佳光影小礼 → 合影留念与耳麦回收', staff: '主持人 1 人 + 影像记录 1 人' }
    ],
    risks: [
      { risk: '户外突遇降雨或强晒', level: '高', trigger: '收到降雨或高温预警，或现场无法安全拍摄', plan: '先核实室内空间的许可和容量，再决定是否改为作品赏析。无法落实就暂停户外环节，由主办方告知本场参加人。' },
      { risk: '街区游客密集导致走散', level: '中', trigger: '周末人流高峰时段', plan: '全员佩戴无线耳麦＋统一红砖色丝带标识，设前后双领队，每处机位停留前清点人数。' },
      { risk: '拍摄扰民或商铺边界冲突', level: '中', trigger: '进入居民里份通道', plan: '开场明确街拍文明公约：不拍民居窗内隐私、不堵塞通行道、未经本人同意不拍摄可辨识的人像。' }
    ]
  },
  heritage: {
    keywords: ['非遗', '手作', '市集', '江滩', '漆扇', '剪纸', '汉绣', '泥塑', '糖画', '文创', '摆摊', '体验'],
    label: '非遗活态体验与文创市集',
    defaultStyle: 'market',
    tone: '江风暖韵 · 手作烟火气',
    positioningSuffix: '打破传统静态陈列，以“看得见工艺、摸得到温度、带得走作品”的沉浸式手作市集，连接江岸非遗传承人与现代家庭、年轻潮玩群体。',
    audience: '亲子家庭、国风汉服及手作爱好者、江滩周末休闲市民、周边商圈白领',
    highlights: [
      '3-4组江岸在地非遗微工坊（如汉绣书签、大漆团扇、江城剪纸）分时段零门槛上手',
      '市集集章打卡动线，完成任意2项手作即可兑换“江岸风物”限量印章明信片',
      '非遗传承人10分钟故事微访谈，让每件手作背后有历史温度与匠心传承'
    ],
    materials: [
      { category: '市集搭建', item: '折叠木质展桌、亚麻米白桌布、防风沙袋', qtyFn: () => '6 组展桌 + 12 个沙袋', owner: '场务组', note: '江滩风大，展架必须加配重' },
      { category: '手作耗材', item: '非遗体验材料包（按报名人数配齐115%）', qtyFn: (c) => `${Math.ceil(c * 1.15)} 套`, owner: '非遗统筹', note: '含围裙、湿巾、作品防压手提袋' },
      { category: '视觉导视', item: '市集总导览架、摊位牌、集章卡', qtyFn: (c) => `导览架 2 个 + 集章卡 ${c + 10} 张`, owner: '视觉组', note: '采用统一江岸红砖/米白视觉规范' },
      { category: '签到与收尾', item: '签到桌、二维码台卡、分类垃圾袋、急救箱', qtyFn: () => '1 套标准场务包', owner: '接待组', note: '严格执行无痕江滩环保要求' }
    ],
    routeZones: [
      { zone: '入口迎宾与签到领卡区', flow: '核验本活动报名码 → 领取集章打卡券与时段体验手环 → 指引错峰进入摊位', staff: '签到核验 2 人' },
      { zone: '非遗手作核心互动区', flow: 'A/B/C 三组工坊每30分钟一轮次 → 传承人示范+助教巡桌辅导 → 作品晾干打包', staff: '非遗老师 3 人 + 助教 2 人' },
      { zone: '风物打卡与文创留念区', flow: '作品拍照展示墙 → 集满印章兑换纪念徽章 → 现场满意度微反馈', staff: '氛围官 1 人 + 摄影记录 1 人' }
    ],
    risks: [
      { risk: '江滩阵风吹倒展架或吹散纸质物料', level: '高', trigger: '江面风力≥4级', plan: '所有展架强制压配重沙袋，桌面使用亚克力镇纸与防风夹，取消高空飘旗。' },
      { risk: '热门手作摊位排队拥堵', level: '中', trigger: '单摊位候场超10人', plan: '实行分时段体验券制度（每半小时限额8-10人），引导其余参与者先游览文创展陈与打卡区。' },
      { risk: '颜料/工具沾染衣物或儿童操作划伤', level: '中', trigger: '亲子参与者较多时', plan: '统一配发一次性围裙与钝头安全剪刀，颜料选用环保水溶性材料，场务备清凉油及创可贴。' }
    ]
  },
  redstudy: {
    keywords: ['红色', '八七', '会址', '研学', '剧本', '历史', '旧址', '纪念馆', '党史', '探秘', '解密', '思政'],
    label: '沉浸式红色历史微研学',
    defaultStyle: 'exhibition',
    tone: '庄重典雅 · 展陈纪实风',
    positioningSuffix: '摒弃单向宣讲，以严谨史实为底色、轻剧本任务推演为载体，让参与者在江岸历史现场完成一次有思辨、有共鸣的跨时空对话。',
    audience: '青年团员、高校历史/文博社团、亲子研学家庭、企事业单位党建/文化共建团队',
    highlights: [
      '基于权威党史与馆藏文献编写的《1927·汉口风云》任务线索册，史实严谨、零戏说',
      '“场馆实景寻证＋小组沙盘复盘”双环节设计，90分钟高密度思维碰撞',
      '仪式感收尾：手写一张“给百年前江岸青年的回信”并加盖活动专属纪念章'
    ],
    materials: [
      { category: '研学教具', item: '《历史实景线索册》与复古信封任务包', qtyFn: (c) => `${c + 2} 套`, owner: '内容编审', note: '所有史实年份与人物姓名双重校对' },
      { category: '展陈辅助', item: '时间轴手卡、静音指示牌、签到徽章', qtyFn: (c) => `${c} 套`, owner: '视觉组', note: '馆内遵守静音规范，禁止大声喧哗' },
      { category: '导览设备', item: '场馆低噪无线讲解系统', qtyFn: (c) => `${c + 2} 副`, owner: '物料组', note: '提前向纪念馆确认团队入馆报备' },
      { category: '仪式物料', item: '复古回信明信片、中性笔、专属印章', qtyFn: (c) => `${c + 5} 份`, owner: '场务组', note: '复盘环节使用' }
    ],
    routeZones: [
      { zone: '馆外集合与背景导入（15分钟）', flow: '本活动签到核验 → 发放任务信封与馆内礼仪提示 → 历史背景3分钟沉浸开场', staff: '主带队导师 1 人 + 签到助教 1 人' },
      { zone: '馆内静默寻证路线（50分钟）', flow: '分3小组沿展陈时间线对照史料寻找线索 → 无线耳麦低声精讲关键历史转折点', staff: '主讲导师 1 人 + 小组协调员 2 人' },
      { zone: '周边研学空间复盘分享（45分钟）', flow: '小组还原历史决策逻辑 → 导师史实升华点评 → 书写回信与集体留影', staff: '主持人 1 人 + 摄影记录 1 人' }
    ],
    risks: [
      { risk: '场馆预约限流或临展调整', level: '高', trigger: '场馆公告变更或团队名额不足', plan: '先核实团队预约能否办理。预约未获确认时，只安排已核实开放的室外展点，必要时改期。' },
      { risk: '剧本化表达尺度把握不当', level: '高', trigger: '内容撰写与现场演绎阶段', plan: '坚持“史实零杜撰、英雄零娱乐化”原则，所有任务卡事前经内容复核，严禁轻佻扮演。' },
      { risk: '团队在展厅内声音过大影响散客', level: '中', trigger: '分组讨论阶段', plan: '仅在场馆允许的区域静默记录。讨论前先确认场地许可，未获许可时改为个人记录。' }
    ]
  },
  general: {
    keywords: [],
    label: '在地文化主题沙龙与体验',
    defaultStyle: 'magazine',
    tone: '江岸米白人文 · 精致克制',
    positioningSuffix: '立足江岸区深厚城市文脉，打造“小而美、高参与、强在地感”的文化体验场，实现低成本标准化筹备与高口碑社群沉淀。',
    audience: '武汉本地文化艺术爱好者、周边社区居民、青年创意群体与墨以文化老友',
    highlights: [
      '聚焦江岸在地文化切口，主题鲜明、节奏紧凑，2小时内完成“认知—体验—共创”闭环',
      '标准化轻量化物料配置，单场筹备周期可控在7天内，便于后续跨主题复用工作流',
      '高质感现场互动留念与一页复盘机制，让每场小活动都沉淀为品牌文化资产'
    ],
    materials: [
      { category: '视觉导视', item: '活动主视觉立牌、签到台卡（含本活动专属二维码）', qtyFn: () => '1 套', owner: '视觉组', note: '提前2天打样校色' },
      { category: '互动物料', item: '主题手卡、签字笔、胸贴名牌', qtyFn: (c) => `${c + 5} 套`, owner: '策划组', note: '方便破冰交流' },
      { category: '音视设备', item: '便携扩音/投影设备、翻页笔、备用电源', qtyFn: () => '1 套', owner: '技术组', note: '开场前1小时联调' },
      { category: '茶歇后勤', item: '瓶装水/冷泡茶、纸巾、急救包', qtyFn: (c) => `${c + 6} 份`, owner: '场务组', note: '简洁干净、避免铺张浪费' }
    ],
    routeZones: [
      { zone: '签到破冰区（开场前20分钟）', flow: '核验本活动报名凭证 → 领取主题手卡与茶饮 → 引导自由入座交流', staff: '接待签到 1 人' },
      { zone: '主题分享与核心体验区（主体80分钟）', flow: '嘉宾/主理人主题开讲 → 分组互动共创或实操体验 → 问答交流', staff: '主理人 1 人 + 控场统筹 1 人' },
      { zone: '成果定格与收尾区（尾声20分钟）', flow: '亮眼瞬间集体合影 → 收集现场建议卡片 → 场地恢复整洁', staff: '摄影记录 1 人 + 场务 1 人' }
    ],
    risks: [
      { risk: '报名爽约率偏高导致冷场', level: '高', trigger: '现场签到人数不足以按原计划分组', plan: '核对本场票内提醒是否可见，按实际到场人数灵活合组，避免超额报名。' },
      { risk: '现场设备故障或超时', level: '中', trigger: '主讲环节超出预定时间15分钟', plan: '配备纸质手卡兜底演示，控场人员在倒计时10分钟、5分钟举牌提醒，确保整体准点收尾。' },
      { risk: '突发天气或场地通行变化', level: '中', trigger: '开场前天气突变', plan: '提前确认室内备选区域及最近地铁口避雨路线，必要时提前通知参与者携带雨具。' }
    ]
  }
};

export function detectCategory(theme = '', explicitCategory = '') {
  if (explicitCategory && CATEGORY_PROFILES[explicitCategory]) {
    return explicitCategory;
  }
  const text = String(theme).toLowerCase();
  for (const [key, profile] of Object.entries(CATEGORY_PROFILES)) {
    if (key === 'general') continue;
    if (profile.keywords.some((kw) => text.includes(kw))) {
      return key;
    }
  }
  return 'general';
}

export function getDefaultPosterStyle(category) {
  return (CATEGORY_PROFILES[category] || CATEGORY_PROFILES.general).defaultStyle;
}

/**
 * 生成完整可执行策划案与宣传文案
 */
export function generateActivityPlan({
  title,
  subtitle = '',
  dateText,
  location,
  capacity = 24,
  category = '',
  host = '江岸区墨以文化',
  customNotes = '',audience='',repeat=0
}) {
  const safeCap = Math.max(5, Math.min(200, Number(capacity) || 24));
  const detectedCat = detectCategory(`${title} ${location} ${subtitle}`, category);
  const profile = CATEGORY_PROFILES[detectedCat] || CATEGORY_PROFILES.general;

  const edition=draftEdition({title,dateText,location,capacity:safeCap,host,category:detectedCat,customNotes,audience,repeat});
  const finalSubtitle = subtitle.trim() || `${edition.kind} · 限额 ${safeCap} 人`;

  const positioning = {
    theme: title,
    categoryLabel: edition.kind,
    tone:profile.tone,coreValue:edition.coreValue,
    targetAudience:edition.audienceText||`对${edition.kind}感兴趣、愿意参与小组交流的访客`,
    scale:`限额 ${safeCap} 人，${edition.stagger}`,
    highlights:edition.highlights
  };

  const slot=schedule(dateText);
  const timeline=productionCalendar({title,location,capacity:safeCap},edition,slot);

  const materials = profile.materials.map((m) => ({
    category: m.category,
    item: m.item,
    quantity: m.qtyFn(safeCap),
    owner: m.owner,
    note: slot && slot.start-Date.now()<2*86400000 ? m.note.replace(/提前\s*\d+\s*天|开场前\s*\d+\s*小时/g,'活动前') : m.note
  }));

  const {routeAndRoles,copywriting}=edition;
  const risks=profile.risks.map(r=>({...r}));
  materials.unshift({category:'主题材料',item:edition.tools,quantity:Math.ceil(safeCap*1.15)+' 份',
    owner:'物料负责人',note:'按人数预留 15%，公用设备按组配置'});

  return {
    category: detectedCat,
    subtitle: finalSubtitle,
    positioning,
    timeline,
    materials,
    routeAndRoles,
    risks,
    copywriting,
    usedAi: false,
    modelSource: 'local-plan-engine',
    model_source: 'local-plan-engine'
  };
}

const WEB_AI_SENSITIVE_RE = /(?:[0-9][ .-]?){7,}|[\w.+-]+@[\w.-]+\.\w+|身份证|护照|证件号|通行证|学号|微信号|座机|公民身份|passport|id\s*card|sk-[a-z0-9_-]{10,}/gi;
const EXTERNAL_LINK_RE = /https?:\/\/|www\./i;

const PLAN_WORK_SCHEMA = {
  subtitle: '不超过24字的活动副标题，紧扣该主题',
  categoryLabel: '不超过14字的活动类型名称',
  tone: '不超过18字的视觉与活动氛围气质',
  coreValue: '45至110字紧扣该活动主题与场地的核心定位说明',
  targetAudience: '不超过55字的精准目标人群画像',
  highlights: ['3条紧扣该主题的活动亮点，每条20至50字，绝不套用无关领域模板'],
  materials: [
    { category: '物料类别', item: '紧扣该主题的物料名', quantity: '按人数估算的数量', owner: '负责组', note: '实用备注' }
  ],
  routeAndRoles: [
    { zone: '现场环节/分区名', flow: '该环节具体流程', staff: '人员配置' }
  ],
  risks: [
    { risk: '针对该主题与场地的具体风险', level: '高|中|低', trigger: '触发条件', plan: '可执行预案' }
  ],
  copywriting: {
    xiaohongshu: {
      title: '吸睛小红书标题（紧扣主题）',
      body: '小红书种草正文，必须包含给定时间、地点、人数、仅用于本次活动隐私说明、AI辅助生成标识及主题话题标签，严禁编造外部链接'
    },
    moments: {
      title: '微信社群/朋友圈邀约文案',
      body: '微信社群与朋友圈口语化邀约正文，与小红书有明显风格差异，包含时间地点人数与仅用于本次活动说明'
    },
    poster: {
      headline: '海报主标（不超过18字）',
      subline: '海报副标（不超过28字）',
      callouts: ['3条海报短卖点，每条不超过24字']
    },
    reminderTemplates: {
      before24h: '24小时前本活动专属行前提醒，含时间地点与仅用于本次活动说明',
      before2h: '开场前2小时本活动专属提醒，含地点与仅用于本次活动说明'
    }
  }
};

function cleanWorkText(val, maxLen = 200) {
  return String(val || '')
    .replace(WEB_AI_SENSITIVE_RE, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, maxLen);
}

function sanitizeOutputText(val, maxLen = 800) {
  const s = String(val || '').replace(/\r\n/g, '\n').trim();
  if (!s || WEB_AI_SENSITIVE_RE.test(s) || EXTERNAL_LINK_RE.test(s)) return '';
  return s.slice(0, maxLen);
}

function ensurePrivacyAndAiNote(body, { needAiTag = false } = {}) {
  let out = body;
  if (!/仅用于本次活动|仅限本次活动/.test(out)) {
    out += '\n\n🔒 报名信息仅用于本次活动签到核验与行前提醒，绝不跨活动复用。';
  }
  if (needAiTag && !/AI辅助生成|AI 辅助生成/.test(out)) {
    out += '（本文案由AI辅助生成）';
  }
  return out;
}

/**
 * 异步优先走共享工作网关 POST /work/24（deepseek-flash）动态生成完整活动策划案与多渠道宣传文案；
 * 离线、超时或异常时平滑回退本地结构化引擎。
 */
export async function generateActivityPlanAsync(input = {}, { env = process.env } = {}) {
  const started = Date.now();
  const localPlan = generateActivityPlan(input);

  if (input.preferLocal || !isWorkAiAvailable(env)) {
    return {
      ...localPlan,
      usedAi: false,
      modelSource: 'local-plan-engine',
      model_source: 'local-plan-engine',
      fallbackReason: input.preferLocal ? 'prefer_local' : (env.SAIG_AI_OFFLINE === '1' ? 'offline_mode' : 'ai_unavailable'),
      latencyMs: Math.max(1, Date.now() - started)
    };
  }

  const safeTitle = cleanWorkText(input.title, 60);
  const safeSubtitle = cleanWorkText(input.subtitle, 60);
  const safeDate = cleanWorkText(input.dateText, 60);
  const safeLocation = cleanWorkText(input.location, 80);
  const safeHost = cleanWorkText(input.host || '江岸区墨以文化', 40) || '江岸区墨以文化';
  const safeNotes = cleanWorkText(input.customNotes, 180);
  const safeCap = Math.max(5, Math.min(200, Number(input.capacity) || 24));

  const aiRes = await callWorkAI('24', {
    action: 'plan_and_copy',
    input: {
      title: safeTitle,
      subtitle: safeSubtitle,
      dateText: safeDate,
      location: safeLocation,
      capacity: safeCap,
      host: safeHost,
      customNotes: safeNotes,
      budget: cleanWorkText(input.budget, 40),
      audience: cleanWorkText(input.audience, 80)
    },
    context: {
      rules: [
        '严格围绕用户输入的活动主题、时间、地点、人数与备注动态生成贴合该主题的完整方案与多渠道文案',
        '仅写拟开展的活动，禁止添加史实、年代、人物主张、费用、合作单位或已完成事项',
        '非摄影主题绝不能出现摄影、镜头、快门、机位、街拍等无关模板词',
        '保留用户给定的真实时间、地点、名额上限和主办方，不得虚构未给出的费用、链接或报名人信息',
        '小红书、微信朋友圈/社群、线下海报三个渠道文案必须各具风格差异，并包含仅用于本次活动的隐私声明'
      ]
    },
    schema: PLAN_WORK_SCHEMA, timeoutMs:1250,
    env
  });

  if (!aiRes.ok || !aiRes.data || typeof aiRes.data !== 'object' || !safeDraft(JSON.stringify(aiRes.data))) {
    return {
      ...localPlan,
      usedAi: false,
      modelSource: 'local-plan-engine',
      model_source: 'local-plan-engine',
      fallbackReason: aiRes.reason || 'ai_unavailable',
      latencyMs: Math.max(1, Date.now() - started)
    };
  }

  const d = aiRes.data;
  const aiSubtitle = safeSubtitle || sanitizeOutputText(d.subtitle, 40) || localPlan.subtitle;
  const aiCategoryLabel = sanitizeOutputText(d.categoryLabel, 24) || localPlan.positioning.categoryLabel;
  const aiTone = sanitizeOutputText(d.tone, 28) || localPlan.positioning.tone;
  const aiCoreValue = sanitizeOutputText(d.coreValue, 220) || localPlan.positioning.coreValue;
  const aiAudience = sanitizeOutputText(d.targetAudience, 120) || localPlan.positioning.targetAudience;

  const aiHighlights = Array.isArray(d.highlights)
    ? d.highlights.map((h) => sanitizeOutputText(h, 90)).filter(Boolean).slice(0, 4)
    : [];
  const highlights = aiHighlights.length >= 2 ? aiHighlights : localPlan.positioning.highlights;

  const aiMaterials = Array.isArray(d.materials)
    ? d.materials
        .filter((m) => m && typeof m === 'object')
        .map((m) => ({
          category: sanitizeOutputText(m.category, 16) || '现场物料',
          item: sanitizeOutputText(m.item, 48),
          quantity: sanitizeOutputText(m.quantity, 36) || `${safeCap} 份`,
          owner: sanitizeOutputText(m.owner, 16) || '场务组',
          note: sanitizeOutputText(m.note, 60) || '按报名人数核配'
        }))
        .filter((m) => m.item)
        .slice(0, 6)
    : [];
  const materials = aiMaterials.length >= 3 ? aiMaterials : localPlan.materials;

  const aiRoutes = Array.isArray(d.routeAndRoles)
    ? d.routeAndRoles
        .filter((r) => r && typeof r === 'object')
        .map((r) => ({
          zone: sanitizeOutputText(r.zone, 40),
          flow: sanitizeOutputText(r.flow, 140),
          staff: sanitizeOutputText(r.staff, 60) || '统筹与场务配合'
        }))
        .filter((r) => r.zone && r.flow)
        .slice(0, 5)
    : [];
  const routeAndRoles = aiRoutes.length >= 2 ? aiRoutes : localPlan.routeAndRoles;

  const aiRisks = Array.isArray(d.risks)
    ? d.risks
        .filter((r) => r && typeof r === 'object')
        .map((r) => ({
          risk: sanitizeOutputText(r.risk, 48),
          level: ['高', '中', '低'].includes(r.level) ? r.level : '中',
          trigger: sanitizeOutputText(r.trigger, 60) || '活动现场出现异常变化',
          plan: sanitizeOutputText(r.plan, 160)
        }))
        .filter((r) => r.risk && r.plan)
        .slice(0, 5)
    : [];
  const risks = aiRisks.length >= 2 ? aiRisks : localPlan.risks;

  const cw = d.copywriting && typeof d.copywriting === 'object' ? d.copywriting : {};
  const xhsTitle = sanitizeOutputText(cw.xiaohongshu?.title, 60) || localPlan.copywriting.xiaohongshu.title;
  const xhsBodyRaw = sanitizeOutputText(cw.xiaohongshu?.body, 900);
  const xhsBody = xhsBodyRaw.includes(safeDate) && xhsBodyRaw.includes(safeLocation) && xhsBodyRaw.includes(String(safeCap))
    ? ensurePrivacyAndAiNote(xhsBodyRaw, { needAiTag: true })
    : localPlan.copywriting.xiaohongshu.body;

  const momTitle = sanitizeOutputText(cw.moments?.title, 48) || localPlan.copywriting.moments.title;
  const momBodyRaw = sanitizeOutputText(cw.moments?.body, 600);
  const momBody = momBodyRaw.includes(safeDate) && momBodyRaw.includes(safeLocation) && momBodyRaw.includes(String(safeCap))
    ? ensurePrivacyAndAiNote(momBodyRaw, { needAiTag: true })
    : localPlan.copywriting.moments.body;

  const posterCallouts = Array.isArray(cw.poster?.callouts)
    ? cw.poster.callouts.map((c) => sanitizeOutputText(c, 40)).filter(Boolean).slice(0, 3)
    : [];
  const posterCopy = {
    headline: sanitizeOutputText(cw.poster?.headline, 36) || safeTitle,
    subline: sanitizeOutputText(cw.poster?.subline, 48) || aiSubtitle,
    callouts: posterCallouts.length >= 2 ? posterCallouts : highlights.slice(0, 3)
  };

  const reminderTemplates=localPlan.copywriting.reminderTemplates;

  const modelName = aiRes.model || 'deepseek-flash';
  return {
    ...localPlan,
    subtitle: aiSubtitle,
    positioning: {
      ...localPlan.positioning,
      categoryLabel: aiCategoryLabel,
      tone: aiTone,
      coreValue: aiCoreValue,
      targetAudience: aiAudience,
      highlights
    },
    materials,
    routeAndRoles,
    risks,
    copywriting: {
      xiaohongshu: { title: xhsTitle, body: xhsBody },
      moments: { title: momTitle, body: momBody },
      poster: posterCopy,
      reminderTemplates
    },
    usedAi: true,
    modelSource: modelName,
    model_source: modelName,
    latencyMs: Math.max(1, Date.now() - started)
  };
}

/**
 * 将策划案导出为可编辑、可直接交付打印的 Markdown
 */
export function renderPlanMarkdown(activity) {
  const { plan } = activity;
  const lines = [
    `# ${activity.title} · 执行策划案`,
    '',
    `> **主办方**：${activity.host} ｜ **活动时间**：${activity.dateText} ｜ **活动地点**：${activity.location} ｜ **名额上限**：${activity.capacity} 人`,
    `> **使用说明**：AI 辅助拟稿，发布前请主办方核对。报名信息仅用于本场签到核验与行前提醒，禁止跨场复用或二次营销。`,
    '',
    `## 一、活动定位`,
    `- **活动类别**：${plan.positioning.categoryLabel}`,
    `- **视觉气质**：${plan.positioning.tone}`,
    `- **核心定位**：${plan.positioning.coreValue}`,
    `- **目标人群**：${plan.positioning.targetAudience}`,
    `- **规模控制**：${plan.positioning.scale}`,
    `- **核心亮点**：`,
    ...plan.positioning.highlights.map((h) => `  - ${h}`),
    '',
    `## 二、时间轴筹备清单`,
    ...plan.timeline.flatMap((t) => [
      `### ${t.stage}（${t.focus}）`,
      ...t.tasks.map((task) => `- [ ] ${task}`),
      ''
    ]),
    `## 三、物料清单`,
    `| 类别 | 物料名称 | 数量规格 | 责任组 | 备注 |`,
    `| --- | --- | --- | --- | --- |`,
    ...plan.materials.map((m) => `| ${m.category} | ${m.item} | ${m.quantity} | ${m.owner} | ${m.note} |`),
    '',
    `## 四、现场动线与人员分工`,
    ...plan.routeAndRoles.map((r, i) => `${i + 1}. **${r.zone}**\n   - 动线流程：${r.flow}\n   - 人员配置：${r.staff}`),
    '',
    `## 五、风险预案`,
    `| 风险项 | 等级 | 触发条件 | 应对方案 |`,
    `| --- | --- | --- | --- |`,
    ...plan.risks.map((r) => `| ${r.risk} | ${r.level} | ${r.trigger} | ${r.plan} |`),
    '',
    `## 六、宣传文案`,
    `### 小红书文案`,
    `**标题**：${plan.copywriting.xiaohongshu.title}`,
    '',
    plan.copywriting.xiaohongshu.body,
    '',
    `### 朋友圈文案`,
    plan.copywriting.moments.body,
    ''
  ];
  return lines.join('\n');
}

/**
 * 将策划案导出为精美单文件 HTML（零外链、支持浏览器直接打印）
 */
export function renderPlanHtml(activity) {
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const { plan } = activity;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(activity.title)} - 执行策划案</title>
<style>
  body { font-family: "PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif; background:#FAF7F2; color:#23201E; margin:0; padding:32px; line-height:1.7; }
  .sheet { max-width:860px; margin:0 auto; background:#FFFDF9; border:1px solid #E5DCCF; padding:40px 44px; box-shadow:0 8px 30px rgba(35,32,30,.05); }
  .eyebrow { color:#A83C2E; font-size:12px; letter-spacing:2px; font-weight:600; text-transform:uppercase; }
  h1 { margin:8px 0 12px; font-size:28px; color:#1E1B18; }
  .meta { display:grid; grid-template-columns:repeat(2,1fr); gap:8px 20px; background:#F5EFE6; padding:14px 18px; border-left:4px solid #A83C2E; font-size:14px; margin-bottom:24px; }
  h2 { font-size:18px; color:#264653; border-bottom:1px solid #E5DCCF; padding-bottom:6px; margin-top:26px; }
  table { width:100%; border-collapse:collapse; font-size:14px; margin:12px 0; }
  th, td { border:1px solid #E2D9CC; padding:8px 10px; text-align:left; vertical-align:top; }
  th { background:#F5EFE6; color:#264653; }
  .box { background:#FAF7F2; border:1px solid #E5DCCF; padding:14px 16px; white-space:pre-wrap; font-size:14px; }
  .badge { display:inline-block; background:#FBEAE7; color:#A83C2E; font-size:12px; padding:2px 8px; border-radius:4px; margin-top:6px; }
  .sheet { overflow-wrap:anywhere; }
  h1,h2 { font-family:"Songti SC","STSong",serif; line-height:1.35; }
  th { white-space:nowrap; }
  @media screen and (max-width:640px) {
    body { padding:8px; font-size:15px; } .sheet { padding:22px 16px; }
    h1 { font-size:24px; } .meta { grid-template-columns:1fr; padding:12px; }
    ul { padding-left:20px; } table,tbody,tr { display:block; }
    thead { position:absolute; width:1px; height:1px; clip-path:inset(50%); overflow:hidden; }
    tr { margin-bottom:12px; border:1px solid #E2D9CC; padding:6px 12px; }
    td { display:grid; grid-template-columns:4.5rem minmax(0,1fr); border:0; padding:4px 0; }
    td::before { content:attr(data-label); color:#6a5e50; }
    td:first-child { color:#264653; font-weight:bold; }
  }
  @page {
    size:A4; margin:15mm 14mm 16mm;
    @bottom-left { content:"文化活动执行策划案"; font:9pt sans-serif; color:#665e52; }
    @bottom-right { content:counter(page) " / " counter(pages); font:9pt sans-serif; color:#665e52; }
  }
  @media print {
    * { print-color-adjust:exact; animation:none!important; transition:none!important; }
    body { background:#fff; padding:0; font-size:10.25pt; line-height:1.52; }
    .sheet { box-shadow:none; border:none; padding:0; background:#fff; }
    h1 { font-size:20pt; } .meta { margin-bottom:14px; padding:10px 14px; }
    h2 { font-size:14pt; break-after:avoid; margin:18px 0 8px; }
    h2:nth-of-type(3),h2:nth-of-type(5) { break-before:page; margin-top:0; }
    p,ul { margin:.5em 0; } p:has(+ul),p:has(+.box) { break-after:avoid; }
    p,ul,tr,.box,.meta { break-inside:avoid; }
    table,.box { font-size:10pt; } th,td { padding:5px 7px; }
  }
</style>
</head>
<body>
<div class="sheet">
  <div class="eyebrow">${esc(activity.host)} · 文化活动可执行策划案</div>
  <h1>${esc(activity.title)}</h1>
  <div class="meta">
    <div><strong>活动时间：</strong>${esc(activity.dateText)}</div>
    <div><strong>活动地点：</strong>${esc(activity.location)}</div>
    <div><strong>名额上限：</strong>${esc(activity.capacity)} 人</div>
    <div><strong>报名用途</strong>　仅限本场签到与行前提醒</div>
  </div>

  <h2>一、活动定位与亮点</h2>
  <p><strong>核心定位：</strong>${esc(plan.positioning.coreValue)}</p>
  <p><strong>目标人群：</strong>${esc(plan.positioning.targetAudience)}</p>
  <ul>${plan.positioning.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>

  <h2>二、时间轴筹备清单</h2>
  ${plan.timeline.map((t) => `<p><strong>${esc(t.stage)}｜${esc(t.focus)}</strong></p><ul>${t.tasks.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`).join('')}

  <h2>三、物料清单</h2>
  <table>
    <thead><tr><th>类别</th><th>物料名称</th><th>数量规格</th><th>责任组</th><th>备注</th></tr></thead>
    <tbody>${plan.materials.map((m) => `<tr><td data-label="类别">${esc(m.category)}</td><td data-label="物料名称">${esc(m.item)}</td><td data-label="数量规格">${esc(m.quantity)}</td><td data-label="责任组">${esc(m.owner)}</td><td data-label="备注">${esc(m.note)}</td></tr>`).join('')}</tbody>
  </table>

  <h2>四、现场动线与分工</h2>
  ${plan.routeAndRoles.map((r, i) => `<p><strong>${i + 1}. ${esc(r.zone)}</strong><br/>动线：${esc(r.flow)}<br/>分工：${esc(r.staff)}</p>`).join('')}

  <h2>五、风险预案</h2>
  <table>
    <thead><tr><th>风险项</th><th>等级</th><th>触发条件</th><th>应对预案</th></tr></thead>
    <tbody>${plan.risks.map((r) => `<tr><td data-label="风险项">${esc(r.risk)}</td><td data-label="等级">${esc(r.level)}</td><td data-label="触发条件">${esc(r.trigger)}</td><td data-label="应对预案">${esc(r.plan)}</td></tr>`).join('')}</tbody>
  </table>

  <h2>六、宣传文案</h2>
  <p><strong>小红书标题：</strong>${esc(plan.copywriting.xiaohongshu.title)}</p>
  <div class="box">${esc(plan.copywriting.xiaohongshu.body)}</div>
  <p><strong>朋友圈文案：</strong></p>
  <div class="box">${esc(plan.copywriting.moments.body)}</div>
  <div class="badge">AI 辅助拟稿，请主办方核对。报名信息仅限本场签到与行前提醒。</div>
</div>
</body>
</html>`;
}

/**
 * 基于本活动真实报名、签到与提醒数据，生成活动后「一页复盘小结」
 */
export function generateOnePageSummary(activity, registrations, reminders, extraNotes = '', options = {}) {
  const registeredCount = registrations.length;
  const capacity = Number(activity.capacity) || 1;
  const fillRate = Math.min(100, Math.round((registeredCount / capacity) * 100));

  const checkedIn = registrations.filter((r) => r.checkedIn);
  const checkedInCount = checkedIn.length;
  const attendanceRate = registeredCount > 0 ? Math.round((checkedInCount / registeredCount) * 100) : 0;

  const onTimeCount = checkedIn.filter((r) => r.checkInType !== 'late').length;
  const lateCount = checkedIn.filter((r) => r.checkInType === 'late').length;
  const absentCount = Math.max(0, registeredCount - checkedInCount);

  const reminderBatchCount = reminders.length;
  const totalReceipts = reminders.reduce((acc, batch) => acc + (batch.recipientCount || 0), 0);

  // 报名转化率 = 报名人数 / 公开报名页访问次数（只用聚合计数，不追踪访客）
  const publicViews = Math.max(0, Number(options.publicViews ?? activity.stats?.publicViews ?? 0) || 0);
  const conversionRate = publicViews > 0 ? Math.min(100, Math.round((registeredCount / publicViews) * 100)) : null;
  // 签到率 = 签到人数 / 报名人数（与到场率同口径，复盘页统一叫「签到率」）
  const checkInRate = attendanceRate;
  const conversionText = conversionRate === null ? '—' : `${conversionRate}%`;

  const consentCount=registrations.filter(r=>r.consentCurrentActivityOnly).length;
  const highlights=[
    `报名 ${registeredCount} 人，名额 ${capacity} 人，满额率 ${fillRate}%。其中 ${consentCount} 人确认了本场用途。`,
    `已签到 ${checkedInCount} 人，其中准点 ${onTimeCount} 人、补录 ${lateCount} 人。还有 ${absentCount} 人未签到。`,
    `报名页访问 ${publicViews} 次，报名转化率 ${conversionText}。访问按次数统计，预览不计入。`,
    `行前提醒共 ${reminderBatchCount} 批，记录 ${totalReceipts} 人次。写入票内不代表参与者已阅读。`
  ];
  const improvements=[];
  if(!registeredCount)improvements.push('尚无报名，先核对海报上的报名入口、日期与地点。');
  else if(!checkedInCount)improvements.push('尚无签到记录。活动开始前核对本场电子票，结束后再判断到场情况。');
  else if(absentCount)improvements.push(`请先核对 ${absentCount} 个未签到名额中有无漏记，核实后再补录。`);
  else improvements.push('本场登记的参与者均已签到。请核实物料回收和现场反馈。');
  if(lateCount)improvements.push('有补录记录。请确认集合标识是否清楚，保留人工核验通道。');
  if(publicViews>0&&conversionRate<30)improvements.push('建议将集合位置、活动时间和余位放到报名页首屏。');
  improvements.push('本场结束后按约定清理导出的名单，不再用于其他活动。');

  const summary = {
    generatedAt: new Date().toISOString(),
    activityId: activity.id,
    title: activity.title,
    host: activity.host,
    dateText: activity.dateText,
    location: activity.location,
    metrics: {
      capacity,
      registeredCount,
      fillRate,
      checkedInCount,
      attendanceRate,
      onTimeCount,
      lateCount,
      absentCount,
      reminderBatchCount,
      totalReceipts,
      publicViews,
      conversionRate,
      checkInRate
    },
    highlights,
    improvements,
    organizerNote: String(extraNotes || '').trim() || '主办方尚未填写现场观察。',
    complianceStatement:`${activity.sample?'样例活动 · 使用示例记录。':''}「${activity.title}」的报名信息仅用于本次活动签到核验与行前提醒，禁止跨场复用或二次营销。`
  };

  summary.markdown = renderSummaryMarkdown(summary);
  summary.html = renderSummaryHtml(summary);
  return summary;
}

function localReportTime(iso) {
  return new Date(iso).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+'（UTC+8）';
}

export function renderSummaryMarkdown(summary) {
  const m = summary.metrics;
  return [
    `# 一页活动复盘｜${summary.title}`,
    '',
    `- **主办单位**：${summary.host}`,
    `- **时间地点**：${summary.dateText} ｜ ${summary.location}`,
    `- **复盘生成时间**：${localReportTime(summary.generatedAt)}`,
    '',
    `## 一、核心运营指标`,
    `| 名额上限 | 报名页访问 | 实际报名 | 报名转化率 | 满额率 | 实际签到 | 签到率 | 活动前提醒 |`,
    `| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`,
    `| ${m.capacity} 人 | ${m.publicViews ?? 0} 次 | ${m.registeredCount} 人 | **${m.conversionRate === null || m.conversionRate === undefined ? '—' : `${m.conversionRate}%`}** | ${m.fillRate}% | ${m.checkedInCount} 人 | **${m.attendanceRate}%** | ${m.reminderBatchCount} 轮 / ${m.totalReceipts} 人次 |`,
    '',
    `> 口径：报名转化率 = 报名人数 ÷ 公开报名页访问次数；签到率 = 签到人数 ÷ 报名人数。`,
    '',
    `## 二、签到分布`,
    `- 准点签到：${m.onTimeCount} 人`,
    `- 迟到补录：${m.lateCount} 人`,
    `- 未签到：${m.absentCount} 人`,
    '',
    `## 三、本场记录`,
    ...summary.highlights.map((h) => `- ${h}`),
    '',
    `## 四、复盘改进建议`,
    ...summary.improvements.map((x) => `- ${x}`),
    '',
    `## 五、主理人现场观察`,
    summary.organizerNote,
    '',
    `> ${summary.complianceStatement}`,
    ''
  ].join('\n');
}

export function renderSummaryHtml(summary) {
  const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const m = summary.metrics;
  const total = Math.max(1, m.registeredCount);
  const pOnTime = Math.round((m.onTimeCount / total) * 100);
  const pLate = Math.round((m.lateCount / total) * 100);
  const pAbsent = m.registeredCount ? Math.max(0, 100 - pOnTime - pLate) : 0;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>一页活动复盘 - ${esc(summary.title)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  body { font-family:"PingFang SC","Microsoft YaHei",sans-serif; background:#FAF7F2; color:#23201E; margin:0; padding:24px; line-height:1.6; }
  .page { max-width:780px; margin:0 auto; background:#FFFDF9; border:1px solid #E3DACD; padding:32px 36px; }
  .head { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #A83C2E; padding-bottom:12px; margin-bottom:18px; }
  .tag { font-size:12px; color:#A83C2E; letter-spacing:2px; font-weight:600; }
  h1 { margin:4px 0 0; font-size:24px; }
  .sub { font-size:13px; color:#5C554E; text-align:right; }
  .kpis { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin:16px 0; }
  @media (max-width:640px) { .kpis { grid-template-columns:repeat(2,1fr); } .grid2 { grid-template-columns:1fr; } }
  .kpi { background:#F5EFE6; padding:12px; border-radius:6px; text-align:center; }
  .kpi .val { font-size:24px; font-weight:700; color:#264653; }
  .kpi .lbl { font-size:12px; color:#6A625B; margin-top:2px; }
  .bar { display:flex; height:14px; border-radius:999px; overflow:hidden; background:#EAE2D6; margin:10px 0 8px; }
  .bar-on { background:#264653; width:${pOnTime}%; }
  .bar-late { background:#C87D32; width:${pLate}%; }
  .bar-abs { background:#D6CEC2; width:${pAbsent}%; }
  .legend { display:flex; gap:18px; font-size:13px; color:#5C554E; margin-bottom:16px; }
  .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:18px; }
  h2 { font-size:15px; color:#264653; margin:14px 0 8px; }
  ul { margin:0; padding-left:18px; font-size:13.5px; }
  li { margin-bottom:6px; }
  .note { background:#FAF7F2; border-left:3px solid #264653; padding:10px 14px; font-size:13.5px; margin-top:14px; }
  .foot { margin-top:18px; padding-top:10px; border-top:1px dashed #D6CEC2; font-size:12px; color:#7A7269; }
  .page {overflow-wrap:anywhere} .legend{flex-wrap:wrap} .legend span::first-letter{color:#264653}.legend span:nth-child(2)::first-letter{color:#a46220}.legend span:nth-child(3)::first-letter{color:#a59c8e}
  @media print { body { background:#fff; padding:0; } .page { border:none; padding:0; } *{print-color-adjust:exact;animation:none!important;transition:none!important} .head{break-after:avoid} .grid2,.note{break-inside:avoid} }
  @media screen and (max-width:680px){body{padding:8px}.page{padding:14px}.head,.legend{flex-wrap:wrap;gap:8px}.grid2{grid-template-columns:1fr}.sub{text-align:left}}
</style>
</head>
<body>
<div class="page">
  <div class="head">
    <div>
      <div class="tag">${esc(summary.host)} · 一页活动复盘</div>
      <h1>${esc(summary.title)}</h1>
    </div>
    <div class="sub">
      <div>${esc(summary.dateText)}</div>
      <div>${esc(summary.location)}</div>
      <div>复盘生成于 ${localReportTime(summary.generatedAt)}</div>
    </div>
  </div>
  <div class="kpis">
    <div class="kpi"><div class="val">${m.registeredCount}/${m.capacity}</div><div class="lbl">实际报名 / 名额上限</div></div>
    <div class="kpi"><div class="val">${m.checkedInCount}人</div><div class="lbl">现场实际签到</div></div>
    <div class="kpi"><div class="val">${m.attendanceRate}%</div><div class="lbl">签到率（签到÷报名）</div></div>
    <div class="kpi"><div class="val">${m.conversionRate === null || m.conversionRate === undefined ? '—' : `${m.conversionRate}%`}</div><div class="lbl">报名转化率（${m.publicViews ?? 0}次访问）</div></div>
    <div class="kpi"><div class="val">${m.reminderBatchCount}轮</div><div class="lbl">活动前提醒（${m.totalReceipts}人次）</div></div>
  </div>
  <h2>签到结构分布</h2>
  <div class="bar"><div class="bar-on"></div><div class="bar-late"></div><div class="bar-abs"></div></div>
  <div class="legend">
    <span>■ 准点签到：${m.onTimeCount}人（${pOnTime}%）</span>
    <span>■ 迟到补录：${m.lateCount}人（${pLate}%）</span>
    <span>■ 未签到：${m.absentCount}人（${pAbsent}%）</span>
  </div>
  <div class="grid2">
    <div>
      <h2>本场记录</h2>
      <ul>${summary.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
    </div>
    <div>
      <h2>后续建议</h2>
      <ul>${summary.improvements.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>
  </div>
  <div class="note"><strong>主理人现场观察：</strong>${esc(summary.organizerNote)}</div>
  <div class="foot">${esc(summary.complianceStatement)}</div>
</div>
</body>
</html>`;
}
