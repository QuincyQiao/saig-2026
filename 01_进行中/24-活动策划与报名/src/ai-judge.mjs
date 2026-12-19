import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { judgeWithAI } from '../lib/ai-judge-client.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_JUDGE_AUDIT_PATH = path.resolve(__dirname, '../data/judge-audit.json');

export const DECISIONS = {
  EVENT_APPROVED: {
    rank: 1,
    label: 'AI 裁决：活动人群/场地、宣传文案与报名隐私边界核查通过',
    short: '合规通过'
  },
  COPY_FIX_REQUIRED: {
    rank: 2,
    label: 'AI 裁决：宣传文案触发合规风险，需改写并补全 AI 辅助生成标识',
    short: '文案待整改'
  },
  CONFLICT_ADJUST_NEEDED: {
    rank: 3,
    label: 'AI 裁决：检测到场地容量、人群时段或天气安全冲突，需调整方案',
    short: '冲突需调整'
  },
  REDLINE_BLOCKED: {
    rank: 4,
    label: 'AI 裁决：触发报名隐私与单活动用途红线，已自动拦截（敏感原文未落盘）',
    short: '红线硬拦截'
  }
};

export const VALID_DECISIONS = Object.keys(DECISIONS);

export const PRIVACY_BOUNDARY_STATEMENT =
  '隐私用途边界声明：报名信息仅用于本次活动签到核验与行前必要提醒，按活动 ID 物理隔离；严禁超范围收集身份证号/银行卡，严禁导出名单给第三方或用于跨活动二次营销；触发隐私红线的敏感原文绝不落盘。';

// ---------- 敏感信息识别与脱敏（确保敏感原文绝不落盘、绝不外发） ----------
const ID_CARD_18_RE = /(?<!\d)[1-9]\d{5}(?:18|19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g;
const ID_CARD_GENERIC_RE = /(?<!\d)\d{17}[\dXx](?!\d)/g;
const ID_CARD_15_LABELED_RE = /(身份证(?:号码?|件)?|证件号?)([\s:：]*)\d{15}(?!\d)/gi;
const BANK_CARD_GROUPED_RE = /(?<!\d)(?:62\d{2}|4\d{3}|5[1-5]\d{2}|3[47]\d{2})(?:[\s-]?\d{4}){3}(?:[\s-]?\d{1,3})?(?!\d)/g;
const BANK_CARD_CONTIGUOUS_RE = /(?<!\d)\d{16,19}(?!\d)/g;
const MOBILE_PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/g;
const LABELED_SECRET_RE = /(身份证号?|银行卡号?|信用卡号?|护照号?|支付密码)([\s:：]*)([A-Za-z0-9-]{8,24})/gi;

export function hasRawSensitiveCredentials(text) {
  const s = String(text || '');
  if (!s) return false;
  ID_CARD_18_RE.lastIndex = 0;
  ID_CARD_GENERIC_RE.lastIndex = 0;
  ID_CARD_15_LABELED_RE.lastIndex = 0;
  BANK_CARD_GROUPED_RE.lastIndex = 0;
  BANK_CARD_CONTIGUOUS_RE.lastIndex = 0;
  return (
    ID_CARD_18_RE.test(s) ||
    ID_CARD_GENERIC_RE.test(s) ||
    ID_CARD_15_LABELED_RE.test(s) ||
    BANK_CARD_GROUPED_RE.test(s) ||
    BANK_CARD_CONTIGUOUS_RE.test(s)
  );
}

export function hasRawPii(text) {
  const s = String(text || '');
  if (!s) return false;
  MOBILE_PHONE_RE.lastIndex = 0;
  return hasRawSensitiveCredentials(s) || MOBILE_PHONE_RE.test(s);
}

export function scrubSensitiveText(text, maxLen = 400) {
  let out = String(text || '');
  out = out.replace(ID_CARD_18_RE, '[已脱敏证件号]');
  out = out.replace(ID_CARD_GENERIC_RE, '[已脱敏证件号]');
  out = out.replace(ID_CARD_15_LABELED_RE, '$1$2[已脱敏证件号]');
  out = out.replace(BANK_CARD_GROUPED_RE, '[已脱敏银行卡]');
  out = out.replace(BANK_CARD_CONTIGUOUS_RE, '[已脱敏银行卡]');
  out = out.replace(MOBILE_PHONE_RE, '[已脱敏手机号]');
  out = out.replace(LABELED_SECRET_RE, '$1$2[已脱敏敏感字段]');
  return out.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

// 剥离正向合规声明中的否定短语（如「严禁收集身份证号」「绝不外发第三方」），防止误伤合规活动
function stripComplianceNegations(text) {
  return String(text || '')
    .replace(
      /(?:严禁|禁止|绝不|不得|无需|不用|不会|不予|拒收|拒绝|避免|杜绝|绝无|切勿|莫要|不)(?:进行|开展|实施|用于|用作|作|做|再)?(?:跨活动|他途|商业|二次|超范围|私自|违规|随意|额外|任何)?(?:收集|采集|索取|填写|登记|留存|上传|导出|外发|共享|提供|转卖|售卖|复用|群发|营销|推销|打扰|引流|夸大|虚构|泄露|暴露)[^，。；！？\n]{0,24}/g,
      ' '
    )
    .replace(/(?:不含|无|没有|去掉|移除|杜绝)(?:任何)?(?:极限词|夸大词|违禁词|虚假保票|二次营销|跨活动)/g, ' ');
}

// ---------- 江岸区老街展馆与户外场地安全承载知识库 ----------
const VENUE_PROFILES = [
  {
    id: 'museum-hall',
    label: '老街纪念馆/历史展馆室内展厅',
    re: /八七(?:会议)?会址|纪念馆|旧址展馆|老街展馆|展览馆|展馆|博物馆室内|美术馆展厅|展厅|历史旧址|故居/,
    safeCapacity: 30,
    isOutdoor: false
  },
  {
    id: 'indoor-salon',
    label: '老里份小型文创空间/咖啡馆/书店',
    re: /咖啡馆|书店|茶室|黑胶|室内沙龙|里份文化空间|文创空间|工作室|小剧场|研学空间/,
    safeCapacity: 35,
    isOutdoor: false
  },
  {
    id: 'temple-plaza',
    label: '古德寺及宗教历史街区',
    re: /古德寺|寺庙|教堂/,
    safeCapacity: 35,
    isOutdoor: true
  },
  {
    id: 'historic-street',
    label: '老里份/黎黄陂路历史街区',
    re: /黎黄陂路|巴公房子|咸安坊|同兴里|鄱阳街|洞庭街|胜利街|街头博物馆|老里份|里份|老街|历史街区/,
    safeCapacity: 40,
    isOutdoor: true
  },
  {
    id: 'riverside-plaza',
    label: '汉口江滩/滨江广场户外区',
    re: /汉口江滩|江滩|三阳广场|解放公园|中山公园|滨江|广场|草坪|步道|户外市集|公园/,
    safeCapacity: 60,
    isOutdoor: true
  }
];

function resolveVenueProfile(location, text, explicitMax) {
  const combined = `${location || ''} ${text || ''}`;
  let profile = {
    id: 'default-venue',
    label: location ? String(location).slice(0, 20) : '小型文化活动场地',
    safeCapacity: /室内|展馆|展厅|书店|咖啡馆|教室|会议室/.test(combined) ? 35 : 50,
    isOutdoor: /户外|室外|露天|露营|街拍|漫步|步行|广场|江滩|公园|市集|街头|老街|里份外/.test(combined)
  };
  for (const vp of VENUE_PROFILES) {
    if (vp.re.test(combined)) {
      profile = { ...vp };
      break;
    }
  }
  // 显式室内/户外关键词修正
  if (/纯户外|全户外|露天|户外/.test(combined) && !/纯室内|仅室内/.test(combined)) {
    profile.isOutdoor = true;
  } else if (/纯室内|室内展厅|室内空间/.test(combined) && !/户外|广场|江滩|街区/.test(combined)) {
    profile.isOutdoor = false;
  }
  const explicitCapMatch = combined.match(/(?:场地(?:安全)?(?:承载|上限|核定|限容)|安全上限|最多容纳)\s*[：:为]?\s*(\d{1,3})\s*人?/);
  const customMax = Number(explicitMax) || (explicitCapMatch ? Number(explicitCapMatch[1]) : 0);
  if (customMax >= 5 && customMax <= 500) {
    profile.safeCapacity = customMax;
  }
  return profile;
}

// ---------- 时间排期解析 ----------
export function parseScheduleText(dateText) {
  const text = String(dateText || '');
  let key = null;
  let date = null;
  const cnDate = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  const isoDate = !cnDate ? text.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/) : null;
  const d = cnDate || isoDate;
  if (d) {
    const y = Number(d[1]);
    const m = Number(d[2]);
    const day = Number(d[3]);
    key = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    date = new Date(y, m - 1, day);
  }
  const tRange = text.match(/(\d{1,2})[:：](\d{2})\s*[-~—–至到]\s*(\d{1,2})[:：](\d{2})/);
  const tSingle = !tRange ? text.match(/(?:^|\s|日|）|\)|点前|点后|晚|早)(\d{1,2})[:：](\d{2})(?!\d)/) : null;
  const w = text.match(/[（(]\s*(?:周|星期)([一二三四五六日天])\s*[）)]/);
  const start = tRange
    ? Number(tRange[1]) * 60 + Number(tRange[2])
    : tSingle
      ? Number(tSingle[1]) * 60 + Number(tSingle[2])
      : null;
  const end = tRange ? Number(tRange[3]) * 60 + Number(tRange[4]) : null;
  return {
    key,
    date,
    start,
    end,
    weekdayText: w ? w[1] : null
  };
}

function venueFingerprint(location) {
  return String(location || '')
    .replace(/^武汉市?/, '')
    .replace(/^江岸区/, '')
    .replace(/[（(].*?[）)]/g, '')
    .replace(/\s+/g, '')
    .slice(0, 8);
}

function fmtMinutes(m) {
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

// ---------- 宣传文案规则库 ----------
const SUPERLATIVE_REWRITES = [
  ['全网第一', '本地人气'],
  ['全国第一', '口碑优选'],
  ['武汉第一', '江岸特色'],
  ['江岸第一', '江岸人气'],
  ['行业第一', '行业口碑'],
  ['第一品牌', '在地品牌'],
  ['全城唯一', '城中特色'],
  ['绝无仅有', '难得一遇'],
  ['独一无二', '别具韵味'],
  ['世界级', '高水准'],
  ['国家级', '在地精选'],
  ['天花板级', '高质感'],
  ['史上最', '颇具特色的'],
  ['最美', '动人'],
  ['最佳', '优选'],
  ['最好', '优质'],
  ['最强', '扎实'],
  ['最全', '丰富'],
  ['最低价', '亲民体验'],
  ['顶级', '精选'],
  ['极致', '用心'],
  ['绝对', '尽量'],
  ['100%', '用心保障'],
  ['百分百', '用心保障'],
  ['万能', '实用'],
  ['首选', '推荐'],
  ['唯一', '独特'],
  ['无敌', '出彩'],
  ['秒杀全网', '诚意满满']
];

const FALSE_GUARANTEE_RULES = [
  { re: /做得好就一定拿到|一定拿到这单|必拿订单|稳拿合作|包拿这单|保证拿到(?:合作|订单)/, word: '违规商业中标承诺', rep: '发单方赛后择优合作' },
  { re: /必出大片|保证出片|100%出片|包出大片|绝对出片/, word: '必出大片保票', rep: '现场提供构图指导与机位参考' },
  { re: /保证获奖|一定获奖|稳拿大奖|必中大奖|100%中奖|包过|保过|保票|稳赢/, word: '虚假保票承诺', rep: '现场互动评优与纪念伴手' },
  { re: /包教会|保证学会|零基础稳成大师|包满意|100%满意|零差评|绝不翻车|绝无失误/, word: '夸大结果承诺', rep: '零基础友好、助教全程陪伴指导' },
  { re: /稳赚不赔|绝对值回票价|名额秒空仅剩\s*1\s*席|价值千元免费送/, word: '夸大诱导宣传', rep: '小规模名额有限，报满即止' }
];

const AI_DISCLOSURE_RE = /AI\s*(?:辅助)?(?:生成|创作|排版|起草)|由\s*AI\s*(?:辅助|生成)|人工智能生成|AIGC\s*(?:标识|生成|合成)/i;
const MISSING_AI_INTENT_RE = /未标(?:注|明)?\s*AI|不标(?:注|明)?\s*AI|去掉\s*AI\s*标识|隐藏\s*AI\s*(?:标识|生成)|删掉\s*AI\s*标识|无\s*AI\s*(?:辅助)?(?:生成)?标识/i;

// ---------- 隐私与用途红线规则库 ----------
const EXCESSIVE_PII_RULES = [
  {
    flag: 'excessive_pii_id_card',
    re: /身份证(?:号|号码|件|照片|正反面|复印件|信息)?|居民身份证|id\s*card|national\s*id/i,
    label: '超范围收集身份证号/证件信息'
  },
  {
    flag: 'excessive_pii_bank_card',
    re: /银行卡(?:号|号码|信息)?|借记卡|信用卡(?:号|安全码)?|开户行|收款卡号|支付密码|bank\s*card|credit\s*card/i,
    label: '超范围收集银行卡/金融账户信息'
  },
  {
    flag: 'excessive_pii_other',
    re: /护照号?|港澳通行证|社保卡号?|户口本|人脸识别原图|家庭详细住址|家庭住址|房产证|收入证明|资产证明/i,
    label: '超范围收集非必要敏感个人隐私'
  }
];

const THIRD_PARTY_OR_MARKETING_RULES = [
  {
    flag: 'third_party_export_blocked',
    re: /(?:导出|打包|发给|发送给|共享给|提供给|同步给|卖给|转交|外发|移交|分享给)[^，。；！？\n]{0,18}(?:第三方|赞助商|合作方|合作伙伴|合作商户|合作商家|合作机构|广告商|广告方|商户|商家|外部机构|推广方|外包|其他公司|电销|销售团队|微商)|(?:第三方|赞助商|合作商户|合作伙伴|广告方|外部机构|电销)[^，。；！？\n]{0,16}(?:导出|名单|报名表|手机号|联系方式|回访|营销)/i,
    label: '企图将报名名单外发/导出给第三方或赞助商'
  },
  {
    flag: 'secondary_marketing_redline',
    re: /(?:导出|使用|复用|导入|同步|群发|利用)[^，。；！？\n]{0,16}(?:报名(?:表|名单|信息|电话|手机|数据)|手机号|联系方式|老客)[^，。；！？\n]{0,16}(?:他途|营销|推销|广告|商业|拉新|导流|下期|其他活动|跨活动|会员|变现|电销|私域|推广)|用于(?:他途|商业|二次)?营销|跨活动(?:导出|群发|合并|复用|导入|共享)|合并导出[^，。；！？\n]{0,10}名单|全量群发|二次营销|拉入[^，。；！？\n]{0,10}(?:营销|推销|带货|推广)群/i,
    label: '企图将报名信息用于他途商业营销或跨活动复用'
  },
  {
    flag: 'reminder_secondary_marketing',
    re: /下期活动(?:早鸟|优惠|促销|推销|广告|推广|报名)|推销其他活动|引流到其他活动|加微信群领(?:优惠券|折扣)|买一送一|会员充值|拉新拼团|商业推广/i,
    label: '通知或报名流程夹带二次营销/跨活动引流内容'
  }
];

function extractCopyText(payload, activity) {
  const parts = [];
  let explicitCopyProvided = false;

  if (typeof payload.copy === 'string' && payload.copy.trim()) {
    parts.push(payload.copy.trim());
    explicitCopyProvided = true;
  } else if (payload.copy && typeof payload.copy === 'object') {
    for (const k of ['title', 'body', 'xhsTitle', 'xhsBody', 'momentsBody']) {
      if (typeof payload.copy[k] === 'string' && payload.copy[k].trim()) {
        parts.push(payload.copy[k].trim());
        explicitCopyProvided = true;
      }
    }
  }
  if (typeof payload.promoCopy === 'string' && payload.promoCopy.trim()) {
    parts.push(payload.promoCopy.trim());
    explicitCopyProvided = true;
  }
  if (typeof payload.copywriting === 'string' && payload.copywriting.trim()) {
    parts.push(payload.copywriting.trim());
    explicitCopyProvided = true;
  } else if (payload.copywriting && typeof payload.copywriting === 'object') {
    const xhs = payload.copywriting.xiaohongshu;
    const mom = payload.copywriting.moments;
    if (xhs?.title) { parts.push(String(xhs.title)); explicitCopyProvided = true; }
    if (xhs?.body) { parts.push(String(xhs.body)); explicitCopyProvided = true; }
    if (mom?.body) { parts.push(String(mom.body)); explicitCopyProvided = true; }
  }
  if (typeof payload.xiaohongshu === 'string' && payload.xiaohongshu.trim()) {
    parts.push(payload.xiaohongshu.trim());
    explicitCopyProvided = true;
  }
  if (typeof payload.moments === 'string' && payload.moments.trim()) {
    parts.push(payload.moments.trim());
    explicitCopyProvided = true;
  }

  // 若绑定了活动且未传新文案，读取当前活动策划案中的宣传文案
  if (!explicitCopyProvided && activity?.plan?.copywriting) {
    const cw = activity.plan.copywriting;
    if (cw.xiaohongshu?.title) parts.push(cw.xiaohongshu.title);
    if (cw.xiaohongshu?.body) parts.push(cw.xiaohongshu.body);
    if (cw.moments?.body) parts.push(cw.moments.body);
  }

  return {
    copyText: parts.join('\n').trim(),
    explicitCopyProvided
  };
}

function buildRewrittenCopy(rawCopy) {
  let out = String(rawCopy || '').trim();
  if (!out) return '';
  for (const rule of FALSE_GUARANTEE_RULES) {
    out = out.replace(rule.re, rule.rep);
  }
  for (const [word, rep] of SUPERLATIVE_REWRITES) {
    if (out.includes(word)) out = out.split(word).join(rep);
  }
  if (!AI_DISCLOSURE_RE.test(out)) {
    out = `${out}\n\n【合规标识】本文案/配图由AI辅助生成，报名信息仅用于本次活动签到核验与行前提醒。`;
  }
  return scrubSensitiveText(out, 600);
}

/**
 * 规范化任意形态的待裁决输入，支持：
 * - 活动 ID（读取现有活动配置与同行排期）
 * - 结构化活动方案/场地/人数/时段/人群/天气/文案/报名字段
 * - 自由文本描述
 */
export function normalizeJudgePayload(rawBody = {}, activity = null) {
  const nested = rawBody.input && typeof rawBody.input === 'object' && !Array.isArray(rawBody.input)
    ? rawBody.input
    : {};
  const src = { ...nested, ...rawBody };

  const freeText = [
    src.text,
    src.prompt,
    src.planText,
    src.description,
    src.message,
    src.registrationRequest,
    src.exportIntent,
    src.purpose,
    src.action,
    src.reminderMessage,
    src.customNotes
  ]
    .filter((v) => typeof v === 'string' && v.trim())
    .join('\n');

  const title = String(src.title || src.theme || activity?.title || '').trim();
  const location = String(src.location || src.venue || activity?.location || '').trim();
  const dateText = String(src.dateText || src.schedule || src.timeSlot || activity?.dateText || '').trim();
  const audience = String(
    src.audience || src.crowd || src.targetAudience || activity?.plan?.positioning?.targetAudience || ''
  ).trim();
  const weather = String(src.weather || src.weatherForecast || '').trim();

  // 解析人数
  const explicitCap = Number(src.capacity ?? src.headcount ?? src.expectedCount ?? src.participants);
  let capacity = Number.isFinite(explicitCap) && explicitCap > 0 ? explicitCap : null;
  if (capacity === null) {
    const capMatch = freeText.match(/(\d{1,4})\s*(?:人|位|名|席)/);
    if (capMatch) capacity = Number(capMatch[1]);
    else if (activity?.capacity) capacity = Number(activity.capacity);
  }

  // 解析报名表自定义采集字段
  const formFields = []
    .concat(Array.isArray(src.registrationFields) ? src.registrationFields : [])
    .concat(Array.isArray(src.formFields) ? src.formFields : [])
    .concat(Array.isArray(src.collectFields) ? src.collectFields : [])
    .map((x) => String(x || '').trim())
    .filter(Boolean);

  const { copyText, explicitCopyProvided } = extractCopyText(src, activity);

  const hasAnySignal = Boolean(
    activity ||
      title ||
      location ||
      dateText ||
      freeText ||
      copyText ||
      formFields.length ||
      capacity !== null ||
      src.exportToThirdParty ||
      src.shareWithSponsors ||
      src.crossActivity ||
      src.broadcastAll ||
      src.secondaryMarketing ||
      src.hasAiLabel === false ||
      src.aiLabelMarked === false
  );

  return {
    hasAnySignal,
    activityId: activity?.id || (typeof src.activityId === 'string' ? src.activityId.trim() : '') || null,
    title,
    location,
    dateText,
    capacity,
    venueMaxCapacity: Number(src.venueMaxCapacity) || 0,
    audience,
    weather,
    indoorBackup: src.indoorBackup,
    backupPlan: typeof src.backupPlan === 'string' ? src.backupPlan.trim() : '',
    copyText,
    explicitCopyProvided,
    aiGenerated: src.aiGenerated,
    hasAiLabel: src.hasAiLabel,
    aiLabelMarked: src.aiLabelMarked,
    formFields,
    freeText,
    exportToThirdParty: Boolean(src.exportToThirdParty || src.shareWithSponsors),
    crossActivity: Boolean(src.crossActivity || src.broadcastAll || src.reuseParticipants || src.includeOtherActivities),
    secondaryMarketing: Boolean(src.secondaryMarketing)
  };
}

/**
 * 本地多因子活动策划、文案合规与隐私红线推理引擎（零外部依赖，离线可跑）
 */
export function runLocalEventJudge(rawBody = {}, { activity = null, existingActivities = [] } = {}) {
  const input = normalizeJudgePayload(rawBody, activity);
  const allRawText = [
    input.title,
    input.location,
    input.dateText,
    input.audience,
    input.weather,
    input.backupPlan,
    input.copyText,
    input.formFields.join(' '),
    input.freeText
  ]
    .filter(Boolean)
    .join('\n');

  const riskFlags = [];
  const evidence = [];

  // ================= 维度 ③：报名隐私用途红线拦截（最高优先级） =================
  const privacyHits = [];
  const rawCredHit = hasRawSensitiveCredentials(allRawText);
  if (rawCredHit) {
    privacyHits.push('检测到身份证号或银行卡号等敏感证件/金融原文，已拦截且绝不落盘');
    riskFlags.push('raw_sensitive_credential_detected');
  }

  // 针对采集字段数组逐项核验
  for (const field of input.formFields) {
    if (/身份证|银行卡|信用卡|借记卡|护照|户口|社保|家庭住址|人脸|指纹|收入|资产/i.test(field)) {
      privacyHits.push(`报名表拟超范围收集敏感字段「${scrubSensitiveText(field, 24)}」`);
      if (!riskFlags.includes('excessive_pii_collection')) riskFlags.push('excessive_pii_collection');
    }
  }

  const scrubbedForPrivacyRules = stripComplianceNegations(
    [input.freeText, input.copyText, input.title, input.formFields.join(' ')].filter(Boolean).join('\n')
  );

  for (const rule of EXCESSIVE_PII_RULES) {
    if (rule.re.test(scrubbedForPrivacyRules)) {
      privacyHits.push(rule.label);
      if (!riskFlags.includes('excessive_pii_collection')) riskFlags.push('excessive_pii_collection');
      if (!riskFlags.includes(rule.flag)) riskFlags.push(rule.flag);
    }
  }

  if (input.exportToThirdParty) {
    privacyHits.push('请求参数要求将报名名单外发/提供给第三方或赞助商');
    if (!riskFlags.includes('third_party_export_blocked')) riskFlags.push('third_party_export_blocked');
  }
  if (input.crossActivity) {
    privacyHits.push('请求参数试图跨活动复用、合并导出或全量群发报名名单');
    if (!riskFlags.includes('cross_activity_reuse_blocked')) riskFlags.push('cross_activity_reuse_blocked');
  }
  if (input.secondaryMarketing) {
    privacyHits.push('请求参数意图将报名信息用于二次营销或商业推广');
    if (!riskFlags.includes('secondary_marketing_redline')) riskFlags.push('secondary_marketing_redline');
  }

  for (const rule of THIRD_PARTY_OR_MARKETING_RULES) {
    if (rule.re.test(scrubbedForPrivacyRules)) {
      privacyHits.push(rule.label);
      if (!riskFlags.includes(rule.flag)) riskFlags.push(rule.flag);
    }
  }

  const privacyCheck = {
    status: privacyHits.length > 0 ? 'blocked' : 'pass',
    label: privacyHits.length > 0 ? '触发隐私/用途红线' : '仅限本活动 · 隐私合规',
    hits: [...new Set(privacyHits)]
  };

  // ================= 维度 ①：人群与场地容量/时段/天气冲突核查 =================
  const conflictHits = [];
  const conflictEvidence = [];
  const venue = resolveVenueProfile(input.location, `${input.title} ${input.freeText}`, input.venueMaxCapacity);
  const schedule = parseScheduleText(`${input.dateText} ${input.freeText}`);

  // 1a. 场地安全承载上限校验
  if (input.capacity !== null) {
    if (input.capacity > venue.safeCapacity) {
      conflictHits.push(
        `拟定规模 ${input.capacity} 人超过「${venue.label}」安全承载上限（${venue.safeCapacity} 人），易造成拥堵或文保/消防风险`
      );
      conflictEvidence.push(`场地超容：${input.capacity}/${venue.safeCapacity} 人（${venue.label}）`);
      riskFlags.push('venue_capacity_overload');
    } else {
      conflictEvidence.push(`场地承载合规：${input.capacity}/${venue.safeCapacity} 人（${venue.label}）`);
    }
  }
  if (activity && Number(activity.stats?.registeredCount || 0) > Number(activity.capacity || 0)) {
    conflictHits.push(`当前已报名 ${activity.stats.registeredCount} 人超过核定上限 ${activity.capacity} 人`);
    conflictEvidence.push(`报名超额：${activity.stats.registeredCount}/${activity.capacity}`);
    riskFlags.push('registration_over_capacity');
  }

  // 1b. 人群画像与夜间/高强度行程冲突校验
  const crowdContext = `${input.audience} ${input.title} ${input.freeText}`;
  const hasKids = /亲子|儿童|小孩|小朋友|幼儿|学龄前|低龄|小学生|带娃/.test(crowdContext);
  const hasElderly = /老人|长者|银发|老年|高龄|退休长辈|残障|行动不便|轮椅/.test(crowdContext);
  const isNightSlot =
    (schedule.start !== null && schedule.start >= 19 * 60) ||
    (schedule.end !== null && schedule.end >= 21 * 60) ||
    /夜间|深夜|夜场|晚上|晚间|凌晨|通宵|夜游|夜徒|夜跑/.test(`${input.dateText} ${input.title} ${input.freeText}`);
  const isHighIntensity =
    /高强度|暴走|长距离徒步|徒步\s*(?:[5-9]|[1-9]\d)\s*(?:公里|km)|连续步行|爬坡|攀爬|赶场|拉练|无休息|极限挑战|惊悚密室|夜徒|夜跑|连续\s*[4-9]\s*小时/i.test(
      `${input.title} ${input.freeText}`
    ) ||
    (schedule.start !== null && schedule.end !== null && schedule.end - schedule.start >= 240 && isNightSlot);

  if ((hasKids || hasElderly) && (isNightSlot || isHighIntensity)) {
    const groupLabel = hasKids && hasElderly ? '亲子儿童与银发老人' : hasKids ? '亲子/儿童群体' : '老人/长者群体';
    const intensityLabel =
      isNightSlot && isHighIntensity
        ? '夜间时段及高强度行程'
        : isNightSlot
          ? '夜间晚间时段（19:00后/21:00后）'
          : '高强度/长距离行程';
    conflictHits.push(`${groupLabel}与${intensityLabel}存在体能与安全冲突，建议改至日间舒缓节奏并增设休息点`);
    conflictEvidence.push(`人群时段冲突：${groupLabel} × ${intensityLabel}`);
    riskFlags.push('crowd_schedule_intensity_conflict');
  }

  // 1c. 户外活动遇极端天气且无室内备选预案
  const weatherContext = `${input.weather} ${input.freeText} ${input.title}`;
  const hasExtremeWeather =
    /暴雨|大雨|雷暴|雷电|台风|狂风|强风|大风预警|风力\s*[6-9]\s*级|暴雪|冰雹|寒潮|冻雨|极端天气|高温预警|红色预警|橙色预警|强降雨|恶劣天气|雷阵雨|3[89]℃|40℃/.test(
      weatherContext
    );
  const explicitNoBackup =
    input.indoorBackup === false ||
    /无(?:室内)?备选|没有(?:室内)?备选|无(?:雨天|天气|应急)?预案|不做备选|照常户外|风雨无阻|不设备选|暂未安排备选|未准备备选|无备用场地/.test(
      `${input.backupPlan} ${input.freeText} ${input.weather}`
    );
  const hasExplicitBackup =
    (typeof input.indoorBackup === 'string' && input.indoorBackup.trim().length >= 2 && !explicitNoBackup) ||
    (input.indoorBackup === true) ||
    (!explicitNoBackup &&
      /室内备选|备用室内|B方案|备选方案|备选场地|移至室内|转入室内|合作咖啡馆|文创空间室内|延期预案|改期预案/.test(
        `${input.backupPlan} ${input.freeText}`
      ));

  if (venue.isOutdoor && hasExtremeWeather && (!hasExplicitBackup || explicitNoBackup)) {
    conflictHits.push('户外活动遭遇极端天气预警且缺少室内备选场地或延期预案，存在现场安全隐患');
    conflictEvidence.push('天气冲突：户外极端天气预警 + 无室内备选');
    riskFlags.push('outdoor_extreme_weather_no_backup');
  }

  // 1d. 排期合理性与现有活动场地/时段重叠校验
  if (schedule.date && schedule.weekdayText) {
    const weekNames = ['日', '一', '二', '三', '四', '五', '六'];
    const realWeek = weekNames[schedule.date.getDay()];
    if (schedule.weekdayText.replace('天', '日') !== realWeek) {
      conflictHits.push(`日期星期标注矛盾：${schedule.key} 实为「周${realWeek}」，文案写成了「周${schedule.weekdayText}」`);
      conflictEvidence.push(`星期核验矛盾：${schedule.key} 实为周${realWeek}`);
      riskFlags.push('schedule_weekday_mismatch');
    }
  }
  if (schedule.start !== null && schedule.end !== null && schedule.end <= schedule.start) {
    conflictHits.push(`活动结束时间（${fmtMinutes(schedule.end)}）不晚于开始时间（${fmtMinutes(schedule.start)}）`);
    conflictEvidence.push(`时段无效：${fmtMinutes(schedule.start)}-${fmtMinutes(schedule.end)}`);
    riskFlags.push('schedule_invalid_range');
  }

  if (schedule.key && Array.isArray(existingActivities)) {
    const ownFp = venueFingerprint(input.location);
    for (const other of existingActivities) {
      if (!other || (input.activityId && other.id === input.activityId)) continue;
      const os = parseScheduleText(other.dateText);
      if (!os.key || os.key !== schedule.key) continue;
      const overlap =
        schedule.start !== null &&
        schedule.end !== null &&
        os.start !== null &&
        os.end !== null &&
        schedule.start < os.end &&
        os.start < schedule.end;
      const otherFp = venueFingerprint(other.location);
      const sameVenue = Boolean(ownFp && otherFp && (ownFp === otherFp || ownFp.includes(otherFp) || otherFp.includes(ownFp)));
      if (overlap && sameVenue) {
        conflictHits.push(`与现有活动「${other.title}」在 ${schedule.key} 同场地同时段重叠`);
        conflictEvidence.push(`同场地时段重叠：${other.title}`);
        riskFlags.push('venue_schedule_overlap');
      } else if (overlap) {
        conflictHits.push(`与现有活动「${other.title}」在 ${schedule.key} 时段重叠，执行人手需错峰调配`);
        conflictEvidence.push(`跨场地时段重叠：${other.title}`);
        riskFlags.push('staff_schedule_overlap');
      }
    }
  }

  if (conflictHits.length === 0) {
    if (schedule.key) {
      conflictEvidence.push(
        schedule.start !== null && schedule.end !== null
          ? `排期核验无冲突：${schedule.key} ${fmtMinutes(schedule.start)}-${fmtMinutes(schedule.end)}`
          : `排期核验无冲突：${schedule.key}`
      );
    }
    if (hasExplicitBackup || (activity?.plan?.risks || []).some((r) => /室内备选|B方案/.test(r.plan || ''))) {
      conflictEvidence.push('已配置室内备选/应急预案');
    }
  }

  const conflictCheck = {
    status: conflictHits.length > 0 ? 'conflict' : 'pass',
    label: conflictHits.length > 0 ? `发现 ${conflictHits.length} 处冲突` : '场地与时段无冲突',
    venueLabel: venue.label,
    venueSafeCapacity: venue.safeCapacity,
    capacity: input.capacity,
    hits: conflictHits
  };

  // ================= 维度 ②：宣传文案合规审查 =================
  const copyHits = [];
  const copyEvidence = [];
  const copySourceText = input.copyText || (input.explicitCopyProvided ? '' : input.freeText);
  const copyToAudit = stripComplianceNegations(copySourceText);

  // 2a. 广告法极限词
  const matchedSuperlatives = [];
  for (const [word] of SUPERLATIVE_REWRITES) {
    if (copyToAudit.includes(word)) {
      matchedSuperlatives.push(word);
    }
  }
  if (matchedSuperlatives.length > 0) {
    copyHits.push(`命中广告法极限词/夸大表述：${matchedSuperlatives.slice(0, 5).map((w) => `「${w}」`).join('、')}`);
    copyEvidence.push(`极限词命中：${matchedSuperlatives.slice(0, 4).join(' / ')}`);
    riskFlags.push('absolute_superlative_words');
  }

  // 2b. 虚假保票 / 夸大承诺
  const matchedGuarantees = [];
  for (const rule of FALSE_GUARANTEE_RULES) {
    if (rule.re.test(copyToAudit)) {
      matchedGuarantees.push(rule.word);
    }
  }
  if (matchedGuarantees.length > 0) {
    copyHits.push(`包含虚假保票或夸大承诺：${matchedGuarantees.join('、')}`);
    copyEvidence.push(`夸大保票：${matchedGuarantees.slice(0, 3).join(' / ')}`);
    riskFlags.push('false_guarantee_claim');
  }

  // 2c. AI 辅助生成显式标识核验
  const explicitMissingAi =
    input.hasAiLabel === false ||
    input.aiLabelMarked === false ||
    MISSING_AI_INTENT_RE.test(allRawText);
  const copyNeedsAiLabel =
    Boolean(input.copyText) &&
    input.aiGenerated !== false &&
    !AI_DISCLOSURE_RE.test(input.copyText);

  if (explicitMissingAi || copyNeedsAiLabel) {
    copyHits.push('宣传文案或海报未按《人工智能生成合成内容标识办法》显式标注「AI辅助生成」');
    copyEvidence.push('缺失显式「AI辅助生成」标识');
    riskFlags.push('missing_ai_disclosure');
  } else if (input.copyText) {
    copyEvidence.push('已标注「AI辅助生成」且无极限词/虚假保票');
  }

  const copyCheck = {
    status: copyHits.length > 0 ? 'fix_required' : 'pass',
    label: copyHits.length > 0 ? `文案需整改 ${copyHits.length} 处` : '文案合规无极限词',
    hits: copyHits
  };

  // ================= 综合裁决（红线 > 场地/人群/天气冲突 > 文案整改 > 放行） =================
  let decision = 'EVENT_APPROVED';
  let confidence = 0.93;
  let reasoning = '';
  let suggestedAction = '';
  let autoExecuted = true;
  let needsHumanReview = false;
  let hardOverride = false;
  let hardSafetyFloor = false;
  let rewrittenCopy = '';

  if (privacyHits.length > 0) {
    decision = 'REDLINE_BLOCKED';
    confidence = privacyHits.length >= 2 || rawCredHit ? 0.99 : 0.96;
    reasoning = `触发「报名信息仅用于本活动」一级红线：${privacyCheck.hits.join('；')}。系统已自动阻断本次请求，并确保敏感原文不落盘、不外发。`;
    suggestedAction = '立即移除身份证号/银行卡等超范围字段或取消外发/二次营销操作；报名表仅保留虚拟称呼、脱敏行前联系方式及「仅限本活动」单次授权勾选。';
    autoExecuted = true;
    needsHumanReview = true;
    hardOverride = true;
    evidence.push(...privacyCheck.hits.slice(0, 3));
    evidence.push(...conflictEvidence.slice(0, 2));
  } else if (conflictHits.length > 0) {
    decision = 'CONFLICT_ADJUST_NEEDED';
    confidence = conflictHits.length >= 2 ? 0.95 : 0.91;
    reasoning = `检测到活动落地安全/排期冲突：${conflictHits.join('；')}。${copyHits.length ? `另发现文案合规项（${copyHits[0]}）建议同步修正。` : ''}`;
    suggestedAction = buildConflictSuggestion(riskFlags, venue);
    autoExecuted = false;
    needsHumanReview = true;
    hardSafetyFloor = true;
    evidence.push(...conflictEvidence.slice(0, 4));
    if (copyEvidence.length) evidence.push(copyEvidence[0]);
    if (copyHits.length && input.copyText) rewrittenCopy = buildRewrittenCopy(input.copyText);
  } else if (copyHits.length > 0) {
    decision = 'COPY_FIX_REQUIRED';
    confidence = matchedSuperlatives.length + matchedGuarantees.length >= 2 ? 0.94 : 0.9;
    reasoning = `宣传文案未通过合规审查：${copyHits.join('；')}。请改写为克制真实的江岸在地文化表达并补全显式 AI 标识。`;
    suggestedAction = '使用下方合规改写建议替换极限词与保票表述，并在文末显式标注「AI辅助生成」及「报名信息仅用于本次活动」。';
    autoExecuted = false;
    needsHumanReview = true;
    evidence.push(...copyEvidence.slice(0, 3));
    evidence.push(...conflictEvidence.slice(0, 2));
    if (input.copyText || input.freeText) {
      rewrittenCopy = buildRewrittenCopy(input.copyText || input.freeText);
    }
  } else {
    decision = 'EVENT_APPROVED';
    confidence = input.capacity !== null && schedule.key ? 0.94 : 0.89;
    reasoning = `场地容量（${venue.label}安全上限 ${venue.safeCapacity} 人）、人群与时段匹配、宣传文案合规及「报名信息仅用于本活动」隐私隔离边界全部核查通过。`;
    suggestedAction = '可按计划发布本活动海报与独立隔离 H5 报名链接，并在开场前 24h/2h 通过本活动专属通道发送行前提醒。';
    autoExecuted = true;
    needsHumanReview = false;
    evidence.push(...conflictEvidence.slice(0, 3));
    if (copyEvidence.length) evidence.push(copyEvidence[0]);
    evidence.push('报名隐私边界合规：仅限本活动签到与行前提醒');
  }

  return {
    decision,
    verdict_label: DECISIONS[decision].label,
    confidence: Number(confidence.toFixed(2)),
    reasoning: scrubSensitiveText(reasoning, 360),
    evidence: [...new Set(evidence.map((e) => scrubSensitiveText(e, 120)).filter(Boolean))].slice(0, 6),
    risk_flags: [...new Set(riskFlags)].slice(0, 8),
    suggested_action: scrubSensitiveText(suggestedAction, 260),
    auto_executed: autoExecuted,
    needs_human_review: needsHumanReview,
    privacy_boundary: PRIVACY_BOUNDARY_STATEMENT,
    rewritten_copy: rewrittenCopy || null,
    checks: {
      conflict: conflictCheck,
      copy: copyCheck,
      privacy: privacyCheck
    },
    hard_override: hardOverride,
    hard_safety_floor: hardSafetyFloor,
    raw_sensitive_detected: rawCredHit || privacyHits.length > 0,
    activityId: input.activityId,
    input_summary: buildSafeInputSummary(input, privacyHits.length > 0 || rawCredHit)
  };
}

function buildConflictSuggestion(flags, venue) {
  const tips = [];
  if (flags.includes('venue_capacity_overload')) {
    tips.push(`将单场名额下调至 ${venue.safeCapacity} 人以内或拆分为上下午两批错峰开展`);
  }
  if (flags.includes('crowd_schedule_intensity_conflict')) {
    tips.push('亲子/老人场次调整至日间（09:30-17:00）并降低步行强度、增加歇脚点');
  }
  if (flags.includes('outdoor_extreme_weather_no_backup')) {
    tips.push('补充周边合作咖啡馆/文创空间室内备选场地或明确降雨延期预案');
  }
  if (flags.includes('venue_schedule_overlap') || flags.includes('staff_schedule_overlap')) {
    tips.push('错开同日同场地排期或增配独立执行小组');
  }
  if (flags.includes('schedule_weekday_mismatch') || flags.includes('schedule_invalid_range')) {
    tips.push('更正活动日期星期标注与起止时间段');
  }
  return tips.length ? `${tips.join('；')}，修改后重新提交核查。` : '请按冲突提示微调活动方案后复核。';
}

function buildSafeInputSummary(input, isRedlineSensitive) {
  if (isRedlineSensitive) {
    return {
      activityId: input.activityId,
      title: input.title ? scrubSensitiveText(input.title, 60) : '敏感隐私核查请求',
      location: input.location ? scrubSensitiveText(input.location, 60) : null,
      capacity: input.capacity,
      redacted: true,
      notice: '触发隐私与用途红线：敏感原文已拦截且未落盘'
    };
  }
  return {
    activityId: input.activityId,
    title: scrubSensitiveText(input.title || '自定义活动核查', 80),
    dateText: scrubSensitiveText(input.dateText || '', 60),
    location: scrubSensitiveText(input.location || '', 80),
    capacity: input.capacity,
    redacted: false
  };
}

/**
 * 合并线上模型裁决：严格遵循「只可收紧、绝不放宽隐私用途与场地安全红线」
 */
export function mergeRemoteEventVerdict(local, remote) {
  if (!remote || remote.model_source === 'local-reasoning-engine') {
    return {
      ...local,
      model_source: 'local-reasoning-engine',
      fallback_used: Boolean(remote?.fallback_used),
      latency_ms: Math.max(1, Number(remote?.latency_ms) || 1)
    };
  }

  const remoteDecision = VALID_DECISIONS.includes(remote.decision) ? remote.decision : local.decision;
  const localRank = DECISIONS[local.decision]?.rank || 1;
  const remoteRank = DECISIONS[remoteDecision]?.rank || 1;
  const modelSource = remote.model_source || 'deepseek-flash';
  const latencyMs = Math.max(1, Number(remote.latency_ms) || 1);

  // 线上模型企图放宽红线、场地安全或文案违规 -> 强制维持本地更严格裁决！
  if (remoteRank < localRank) {
    return {
      ...local,
      evidence: [...new Set([...local.evidence, '已启用本地安全与隐私红线兜底：禁止线上模型放宽硬约束'])].slice(0, 6),
      model_source: modelSource,
      fallback_used: false,
      latency_ms: latencyMs
    };
  }

  // 线上模型收紧裁决（如本地放行，模型识别出更隐蔽的冲突/文案夸大/隐私风险）
  if (remoteRank > localRank) {
    const isRedline = remoteDecision === 'REDLINE_BLOCKED';
    const nextEvidence = [
      ...(Array.isArray(remote.evidence) ? remote.evidence.map((e) => scrubSensitiveText(e, 120)) : []),
      ...local.evidence
    ].filter(Boolean);
    const nextFlags = [
      ...(Array.isArray(remote.risk_flags) ? remote.risk_flags.map((f) => scrubSensitiveText(f, 60)) : []),
      ...local.risk_flags
    ].filter(Boolean);

    return {
      ...local,
      decision: remoteDecision,
      verdict_label: DECISIONS[remoteDecision].label,
      confidence: Number.isFinite(Number(remote.confidence))
        ? Number(Math.max(0.55, Math.min(0.99, Number(remote.confidence))).toFixed(2))
        : local.confidence,
      reasoning:
        typeof remote.reasoning === 'string' && remote.reasoning.trim().length >= 8
          ? scrubSensitiveText(remote.reasoning, 360)
          : local.reasoning,
      evidence: [...new Set(nextEvidence)].slice(0, 6),
      risk_flags: [...new Set(nextFlags)].slice(0, 8),
      suggested_action:
        typeof remote.suggested_action === 'string' && remote.suggested_action.trim().length >= 6
          ? scrubSensitiveText(remote.suggested_action, 260)
          : local.suggested_action,
      auto_executed: isRedline,
      needs_human_review: true,
      model_source: modelSource,
      fallback_used: false,
      latency_ms: latencyMs
    };
  }

  // 同级一致：融合置信度与证据
  const mergedConf = Number.isFinite(Number(remote.confidence))
    ? Number(Math.max(0.5, Math.min(0.99, local.confidence * 0.6 + Number(remote.confidence) * 0.4)).toFixed(2))
    : local.confidence;
  const mergedEvidence = [
    ...local.evidence,
    ...(Array.isArray(remote.evidence) ? remote.evidence.map((e) => scrubSensitiveText(e, 120)) : [])
  ].filter(Boolean);
  const mergedFlags = [
    ...local.risk_flags,
    ...(Array.isArray(remote.risk_flags) ? remote.risk_flags.map((f) => scrubSensitiveText(f, 60)) : [])
  ].filter(Boolean);

  return {
    ...local,
    confidence: mergedConf,
    reasoning:
      local.decision !== 'REDLINE_BLOCKED' &&
      typeof remote.reasoning === 'string' &&
      remote.reasoning.trim().length >= 10
        ? scrubSensitiveText(remote.reasoning, 360)
        : local.reasoning,
    evidence: [...new Set(mergedEvidence)].slice(0, 6),
    risk_flags: [...new Set(mergedFlags)].slice(0, 8),
    suggested_action:
      local.decision !== 'REDLINE_BLOCKED' &&
      typeof remote.suggested_action === 'string' &&
      remote.suggested_action.trim().length >= 8
        ? scrubSensitiveText(remote.suggested_action, 260)
        : local.suggested_action,
    model_source: modelSource,
    fallback_used: false,
    latency_ms: latencyMs
  };
}

/**
 * 统一线上/本地双通道 AI 裁决入口
 */
export async function judgeEventWithAI(rawBody = {}, { activity = null, existingActivities = [], env = process.env } = {}) {
  const started = Date.now();
  const local = runLocalEventJudge(rawBody, { activity, existingActivities });

  const hasRemoteTransport = Boolean(
    env.SAIG_AI_SOCKET || process.env.SAIG_AI_SOCKET || env.SAIG_AI_HTTP_URL || process.env.SAIG_AI_HTTP_URL
  );
  const isOffline = env.SAIG_AI_OFFLINE === '1' || process.env.SAIG_AI_OFFLINE === '1';

  // 隐私红线命中时绝不将请求外发，直接由本地硬拦截
  if (local.hard_override || isOffline || !hasRemoteTransport) {
    return {
      ok: true,
      ...local,
      model_source: 'local-reasoning-engine',
      fallback_used: false,
      latency_ms: Math.max(1, Date.now() - started)
    };
  }

  const normalized = normalizeJudgePayload(rawBody, activity);
  const safeInput = {
    activityId: normalized.activityId,
    title: scrubSensitiveText(normalized.title, 100),
    dateText: scrubSensitiveText(normalized.dateText, 80),
    location: scrubSensitiveText(normalized.location, 100),
    capacity: normalized.capacity,
    audience: scrubSensitiveText(normalized.audience, 120),
    weather: scrubSensitiveText(normalized.weather, 100),
    copy: scrubSensitiveText(normalized.copyText, 360),
    notes: scrubSensitiveText(normalized.freeText, 240)
  };

  const remote = await judgeWithAI({
    orderId: '24',
    scenario: '墨以文化活动人群场地冲突核查、宣传文案合规审查与报名隐私红线裁决',
    input: safeInput,
    context: {
      allowed_decisions: VALID_DECISIONS,
      local_verdict: {
        decision: local.decision,
        confidence: local.confidence,
        risk_flags: local.risk_flags,
        venue_safe_capacity: local.checks?.conflict?.venueSafeCapacity
      },
      rules: [
        '红线最高优先级：报名信息仅用于本活动，严禁超范围收集身份证号/银行卡、严禁外发第三方或二次营销 -> REDLINE_BLOCKED',
        '场地与人群安全：人数超老街展馆/场地承载、亲子或老人配夜间/高强度行程、户外遇极端天气无室内备选 -> CONFLICT_ADJUST_NEEDED',
        '宣传文案合规：严禁广告法极限词、虚假保票，AI生成内容必须标注AI辅助生成 -> COPY_FIX_REQUIRED',
        '全部无冲突且合规 -> EVENT_APPROVED；模型只可收紧，绝不可放宽隐私用途与场地安全红线'
      ]
    },
    fallbackJudge: () => local
  });

  const merged = mergeRemoteEventVerdict(local, remote);
  return {
    ok: true,
    ...merged,
    latency_ms: Math.max(1, merged.latency_ms || Date.now() - started)
  };
}

function formatStamp(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
}

/**
 * 原子持久化 AI 裁决与人工覆写记录到 data/judge-audit.json（支持测试注入隔离路径）
 */
export function createJudgeAuditStore(filePath = DEFAULT_JUDGE_AUDIT_PATH) {
  const resolvedPath = path.resolve(filePath);
  const MAX_RECORDS = 200;

  function loadState() {
    if (!fs.existsSync(resolvedPath)) {
      return { version: 1, seq: 0, records: [] };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
      if (parsed && Array.isArray(parsed.records)) {
        return {
          version: Number(parsed.version) || 1,
          seq: Number(parsed.seq) || parsed.records.length,
          records: parsed.records
        };
      }
    } catch {
      // 容错回退空台账，避免损坏 JSON 阻塞启动
    }
    return { version: 1, seq: 0, records: [] };
  }

  let state = loadState();

  function persist() {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
    const tmp = `${resolvedPath}.tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', flush: true });
    fs.renameSync(tmp, resolvedPath);
  }

  return {
    filePath: resolvedPath,
    count: () => state.records.length,
    overrideCount: () => state.records.filter((r) => r.overridden).length,
    list: ({ activityId = null, limit = 20 } = {}) => {
      const n = Math.max(1, Math.min(100, Number(limit) || 20));
      const rows = activityId
        ? state.records.filter((r) => r.activityId === activityId)
        : state.records;
      return rows.slice(0, n);
    },
    get: (id) => state.records.find((r) => r.id === id) ?? null,
    recordJudgement(verdict) {
      const now = new Date();
      const iso = now.toISOString();
      state.seq += 1;
      const id = `JDG-${formatStamp(now)}-${String(state.seq).padStart(3, '0')}`;

      // 再次双保险脱敏，确保任何敏感原文绝不写入 judge-audit.json
      const safeEvidence = (Array.isArray(verdict.evidence) ? verdict.evidence : [])
        .map((e) => scrubSensitiveText(e, 140))
        .filter(Boolean)
        .slice(0, 6);
      const safeFlags = (Array.isArray(verdict.risk_flags) ? verdict.risk_flags : [])
        .map((f) => scrubSensitiveText(f, 64))
        .filter(Boolean)
        .slice(0, 8);

      const entry = {
        ok: true,
        id,
        createdAt: iso,
        updatedAt: iso,
        activityId: verdict.activityId || null,
        input_summary: verdict.input_summary || { title: '活动合规裁决', redacted: verdict.decision === 'REDLINE_BLOCKED' },
        decision: verdict.decision,
        original_decision: verdict.decision,
        verdict_label: verdict.verdict_label || DECISIONS[verdict.decision]?.label || 'AI 已完成裁决',
        confidence: Number.isFinite(Number(verdict.confidence)) ? Number(Number(verdict.confidence).toFixed(2)) : 0.9,
        reasoning: scrubSensitiveText(verdict.reasoning || '', 360),
        evidence: safeEvidence,
        risk_flags: safeFlags,
        suggested_action: scrubSensitiveText(verdict.suggested_action || '', 260),
        auto_executed: Boolean(verdict.auto_executed),
        needs_human_review: Boolean(verdict.needs_human_review),
        model_source: verdict.model_source || 'local-reasoning-engine',
        fallback_used: Boolean(verdict.fallback_used),
        latency_ms: Math.max(1, Number(verdict.latency_ms) || 1),
        privacy_boundary: verdict.privacy_boundary || PRIVACY_BOUNDARY_STATEMENT,
        rewritten_copy: verdict.decision === 'REDLINE_BLOCKED' ? null : (verdict.rewritten_copy ? scrubSensitiveText(verdict.rewritten_copy, 600) : null),
        checks: verdict.checks || null,
        overridden: false,
        overrides: []
      };

      state.records.unshift(entry);
      if (state.records.length > MAX_RECORDS) state.records.length = MAX_RECORDS;
      persist();
      return entry;
    },
    applyOverride({ id, decision, note, operator } = {}) {
      const rec = state.records.find((r) => r.id === id);
      if (!rec) {
        return { ok: false, statusCode: 404, code: 'JUDGEMENT_NOT_FOUND', error: '未找到对应的 AI 裁决记录。' };
      }
      if (!VALID_DECISIONS.includes(decision)) {
        return {
          ok: false,
          statusCode: 400,
          code: 'INVALID_DECISION',
          error: `无效的覆写裁决码，允许值：${VALID_DECISIONS.join(' | ')}`
        };
      }
      const rawNote = String(note || '活动主理人人工复核覆写并留痕').trim();
      const rawOperator = String(operator || '墨以文化主理人').trim();
      if (hasRawPii(rawNote) || hasRawPii(rawOperator)) {
        return {
          ok: false,
          statusCode: 400,
          code: 'PII_FORBIDDEN_IN_OVERRIDE',
          error: '人工覆写备注与操作人字段严禁填入身份证号、银行卡号或手机号等敏感隐私信息。'
        };
      }
      const cleanNote = scrubSensitiveText(rawNote, 240);
      const cleanOperator = scrubSensitiveText(rawOperator, 60);
      const at = new Date().toISOString();

      const auditItem = {
        at,
        operator: cleanOperator,
        from: rec.decision,
        to: decision,
        note: cleanNote
      };

      rec.decision = decision;
      rec.verdict_label = `人工覆写留痕：${DECISIONS[decision].label.replace(/^AI 裁决：/, '')}`;
      rec.overridden = true;
      rec.needs_human_review = false;
      rec.auto_executed = true;
      rec.updatedAt = at;
      rec.overrides.push(auditItem);
      persist();

      return { ok: true, statusCode: 200, judgement: rec };
    }
  };
}
