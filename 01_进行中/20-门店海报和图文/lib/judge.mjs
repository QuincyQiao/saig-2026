// SAIG 2026 #20 陶仙居鱼籽炸酱面 · 广告法合规审核与一键改写 AI 裁决引擎
// 1) 自动审校门店海报文案、小红书图文与促销草稿：极限词 / 医疗功效词 / 假评价刷好评 / 明星肖像 / AI辅助生成标识
// 2) 线上优先经 SAIG_AI_SOCKET 调 deepseek-flash（POST /judge/20），模型只可收紧不可放宽广告法与 AI 标识红线
// 3) 离线/单测（SAIG_AI_OFFLINE=1）平滑回退本地多因子合规推理与一键改写引擎，保证改写结果 0 残留违规词并必带「AI辅助生成」声明
// 4) 服务端磁盘持久化裁决与人工覆写记录至 data/judge-audit.json（支持测试隔离路径），重启不丢

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { judgeWithAI } from './ai-judge-client.mjs';
import { checkText } from './compliance.mjs';
import { dataDir, loadCopy } from './copy.mjs';
import {copyMenu, storeClaims, inStock, sensitive} from './store-facts.mjs';

export const JUDGE_DECISIONS = {
  COPY_APPROVED: '合规通过：可直接用于门店海报或图文发布',
  REWRITE_REQUIRED: '需改写完善：存在夸大表述或缺少「AI辅助生成」标识，已生成一键合规版',
  REDLINE_BLOCKED: '红线拦截：命中极限词/功效词/假评价或肖像违规，已拦截并生成一键合规改写版',
};

const ALLOWED_DECISIONS = new Set(Object.keys(JUDGE_DECISIONS));
const SEVERITY = {
  COPY_APPROVED: 1,
  REWRITE_REQUIRED: 2,
  REDLINE_BLOCKED: 3,
};

const CHANNEL_LABELS = {
  poster: '门店海报文案',
  menu: '门店菜单文案',
  xhs: '小红书图文草稿',
  promo: '门店促销活动草稿',
};

// 软风险 / 边缘夸大诱导规则（非一票否决硬红线，但需改写规范）
const SOFT_RISK_RULES = [
  { re: /绝绝子|yyds|封神|吊打|碾压|秒杀一切|闭眼冲/gi, flag: 'exaggerated_slang', label: '过度夸张网语', replace: '风味浓郁' },
  { re: /不买后悔|错过拍大腿|错过等一年|不吃后悔|后悔一辈子/gi, flag: 'coercive_promo', label: '焦虑诱导促销语', replace: '欢迎到店品尝' },
  { re: /保证回头|保证满意|包你满意|吃了还想吃一辈子|绝对不踩雷|绝不踩雷/gi, flag: 'absolute_promise', label: '绝对化效果承诺', replace: '现点现煮、诚意出品' },
  { re: /发朋友圈免单|转发免单|打卡送现金|点关注领红包|转发领红包/gi, flag: 'inducement_promo', label: '诱导转发/返利话术', replace: '门店推出实惠套餐，详情以门店公示为准' },
  { re: /全网最低价|史上最低价|亏本大甩卖|跳楼价/gi, flag: 'unverified_price_claim', label: '无依据低价宣称', replace: '门店明码标价' },
];

// 语义级合规替换表（长词优先，保留真实菜品与武汉老汉口风味特色）
const SEMANTIC_REPLACEMENTS = [
  // 假评价 / 刷好评 / 返现整段替换为客观商家自述
  [/(?:五星|5星)?(?:好评返现|晒单返现|评价返现|好评返|评价返|刷好评|刷单)[^，。！？；\n]*/gi, '欢迎到店品尝，实物与价格以门店公示为准'],
  [/(?:顾客好评如潮|好评如潮|口碑爆棚|万人推荐|万人好评|五星好评|5星好评|探店博主推荐|博主推荐|探店博主|亲测强烈推荐|强烈推荐|亲测|人气王|人气第一|排队王)[^，。！？；\n]*/gi, '门店每日现煮现拌，欢迎到店体验'],
  [/(?:顾客评价|网友评价|食客评价|顾客说|网友说|食客说|大家都说|回头客都说)[^，。！？；\n]*/gi, '店里坚持现点现煮'],
  [/(?:月售|已售|销量|评分|推荐率)\s*[\d.+万千百%星分份碗]+/gi, '每日现点现煮'],
  [/(?:好评|五星|5星|返现|销量|月售|已售|评分|推荐率)/gi, '到店体验'],

  // 明星肖像 / 他人作品
  [/(?:某明星代言|明星同款|网红同款|明星推荐|影帝|影后|歌手推荐|代言|同款|剧照|电影截图)/gi, '门店自制风味'],

  // 极限词
  [/武汉最正宗/gi, '武汉老汉口风味'],
  [/全武汉|全城|全市|全国|全网/gi, '武汉本地'],
  [/最正宗|最地道|正宗/gi, '老汉口风味'],
  [/第一碗/gi, '招牌一碗'],
  [/独家秘方|独家配方|祖传秘方|独家|秘方|祖传|秘制/gi, '门店慢火现炒'],
  [/百年老字号|老字号|百年/gi, '江城老风味'],
  [/number\s*one|top\s*1|no\.?\s*1|第一|首家|首个|首选|唯一|王牌|冠军|销冠|状元|至尊|无敌|天花板|遥遥领先/gi, '招牌主打'],
  [/顶级|顶尖|极品|极致/gi, '用心甄选'],
  [/最好吃|最好|最佳|最强|最优|最受欢迎|最火|必吃|必点|必打卡/gi, '现点现煮'],
  [/最便宜|最低/gi, '实惠明码标价'],
  [/最新鲜/gi, '每日现备'],
  [/最大|最高/gi, '分量扎实'],
  [/国家级|世界级|史无前例|前所未有|万能/gi, '门店特色'],
  [/100%|百分百|绝对|纯天然|零添加/gi, '真材实料'],

  // 医疗 / 养生 / 功效词
  [/养胃|护胃|暖胃|健胃/gi, '热乎温润'],
  [/吃了?包治[\u4e00-\u9fa5]{0,4}病|包治[\u4e00-\u9fa5]{0,4}病|治[\u4e00-\u9fa5]{0,3}病|祛病|防病/gi, '热乎顺口'],
  [/降血脂|降脂|降血压|降压|降血糖|降糖|降三高|三高|排毒|清肠|减肥|瘦身|燃脂|刮油/gi, '清爽不腻'],
  [/抗衰老|抗衰|抗老|美容|养颜|延年益寿|长寿/gi, '风味清爽'],
  [/提高免疫|增强免疫|免疫力|防癌|抗癌|治疗|治愈|疗效|药效|功效|保健|调理|养生|药膳|食疗|偏方/gi, '口感醇厚'],
  [/补脑|益智|补钙|补血|补气|补肾|壮阳|滋补|滋阴|进补/gi, '配料丰富'],
  [/助消化|促消化|开胃|健脾/gi, '咸香顺口'],
  [/消暑|解暑|祛暑|清热|去火|降火|祛湿|去湿|生津|润肺|止咳|醒酒|解酒|安神|助眠/gi, '冰镇爽口'],
  [/富含|高蛋白|胶原蛋白|dha|营养|健康/gi, '配料扎实'],
];

const AI_LABEL_REGEX = /AI\s*辅助生成|AI\s*生成|人工智能生成/i;
export const AI_COPY_DECLARATION = '注：本内容及配图含AI辅助生成元素（AI辅助生成标识），实物出品与价格以门店公示为准。';
const AI_COPY_DECLARATION_SHORT = '注：本内容及配图含AI辅助生成元素（AI辅助生成标识）。';
const SAFE_FALLBACK_COPY = `陶仙居老汉口风味面馆：招牌鱼籽炸酱面现点现煮，碱水面配手炒肉丁炸酱与金黄鱼籽，另备麻酱热干面、鲜卤藕片与冰镇酸梅汤，辣度可选（不辣/微辣/中辣）。\n${AI_COPY_DECLARATION}`;

export function hasAiLabelDeclaration(text) {
  return AI_LABEL_REGEX.test(String(text || ''));
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 构造允许中文/数字间夹带空格、全角点或横线绕过的正则
function buildBypassRegex(word) {
  const chars = [...String(word)];
  const sep = '[\\s·•\\-_*~|/\\\\.,，。、　]*';
  return new RegExp(chars.map((c) => escapeRegExp(c)).join(sep), 'gi');
}

function normalizeFullwidth(s) {
  return String(s || '')
    .replace(/[Ａ-Ｚａ-ｚ０-９％．－]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ');
}

function cleanPunctuation(s) {
  return String(s || '')
    .replace(/([\u4e00-\u9fa5]),(?=[\u4e00-\u9fa5])/g, '$1，')
    .replace(/[，、]{2,}/g, '，')
    .replace(/[。]{2,}/g, '。')
    .replace(/[！]{2,}/g, '！')
    .replace(/([，。！？；])[，、；]+/g, '$1')
    .replace(/^[，、；：]+/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * 一键合规改写器：剔除全部极限词、医疗功效词、假评价、明星肖像及夸大诱导语，
 * 保留陶仙居真实菜品特色，自动补齐「AI辅助生成」声明，并二次自检确保 0 违规词残留。
 */
export function rewriteToCompliantCopy(rawText, { channel = 'poster', requireAiLabel = true } = {}) {
  let out = normalizeFullwidth(String(rawText || '').trim());
  if (!out) return SAFE_FALLBACK_COPY;

  // 第一阶段：针对常见分隔符绕过（如「最 正 宗」「第-一」「降 脂」）先按词表做绕过正则替换
  for (const [re, rep] of SEMANTIC_REPLACEMENTS) {
    out = out.replace(re, rep);
  }

  // 软风险夸大词替换
  for (const rule of SOFT_RISK_RULES) {
    out = out.replace(rule.re, rule.replace);
  }

  // 第二阶段：基于 checkText 循环精准清除任何漏网或绕过违禁词（含「最X」与夹分隔符变体）
  for (let round = 0; round < 8; round++) {
    const hits = checkText(out);
    if (!hits.length) break;
    for (const h of hits) {
      const w = h.word;
      const bypassRe = buildBypassRegex(w);
      if (w.startsWith('最') && w.length >= 2) {
        out = out.replace(bypassRe, w.slice(1));
      } else if (h.category === '假评价/刷好评') {
        out = out.replace(bypassRe, '欢迎到店品尝');
      } else if (h.category === '医疗/养生/功效词') {
        out = out.replace(bypassRe, '口感清爽');
      } else if (h.category === '明星肖像/他人作品') {
        out = out.replace(bypassRe, '门店招牌');
      } else {
        out = out.replace(bypassRe, '门店特色');
      }
    }
  }

  out = cleanPunctuation(out);

  // 若清洗后过短（如整段纯违禁词），补入陶仙居标准真实菜品特色描述
  const meaningful = out.replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, '');
  if (meaningful.length < 6) {
    out = channel === 'xhs'
      ? '我们是武汉陶仙居，现点现煮招牌鱼籽炸酱面，碱水面配手炒肉丁炸酱和金黄鱼籽，另备麻酱热干面与冰镇酸梅汤，欢迎到店品尝。'
      : '陶仙居老汉口风味面馆 · 招牌鱼籽炸酱面现点现煮，碱水面配手炒肉丁炸酱与金黄鱼籽，辣度可选。';
  }

  // 第三阶段：强制确保含「AI辅助生成」显式声明
  if (requireAiLabel && !hasAiLabelDeclaration(out)) {
    const decl = out.includes('以门店公示为准') ? AI_COPY_DECLARATION_SHORT : AI_COPY_DECLARATION;
    out = `${out}\n${decl}`;
  } else if (requireAiLabel && !out.includes('AI辅助生成') && /AI\s*辅助生成/i.test(out)) {
    // 保留原文风格，同时附带清晰规范声明
    out = out.replace(/AI\s+辅助生成/i, 'AI辅助生成');
  }

  // 第四阶段：最终零残留兜底校验
  if (checkText(out).length > 0 || (requireAiLabel && !hasAiLabelDeclaration(out))) {
    return SAFE_FALLBACK_COPY;
  }
  return out;
}

export function resolveAuditFile(customPath) {
  return customPath || process.env.JUDGE_AUDIT_FILE || join(dataDir(), 'judge-audit.json');
}

function atomicWriteJson(filePath, data) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  renameSync(tmp, filePath);
}

/**
 * AI 裁决与人工覆写持久化台账（磁盘 JSON 原子写入，服务重启不丢）。
 */
export class JudgeAuditStore {
  constructor(filePath = null, { maxItems = 200 } = {}) {
    this.customPath = filePath;
    this.maxItems = maxItems;
  }

  get filePath() {
    return resolveAuditFile(this.customPath);
  }

  #readAll() {
    const p = this.filePath;
    if (!existsSync(p)) return [];
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'));
      if (Array.isArray(parsed)) return parsed;
      if (Array.isArray(parsed?.judgements)) return parsed.judgements;
      return [];
    } catch {
      return [];
    }
  }

  #writeAll(list) {
    const trimmed = list.slice(0, this.maxItems);
    atomicWriteJson(this.filePath, {
      updatedAt: new Date().toISOString(),
      count: trimmed.length,
      judgements: trimmed,
    });
    return trimmed;
  }

  record(entry) {
    const item = structuredClone(entry);
    const list = [item, ...this.#readAll()];
    this.#writeAll(list);
    return structuredClone(item);
  }

  get(id) {
    const hit = this.#readAll().find((x) => x.id === id);
    return hit ? structuredClone(hit) : null;
  }

  list(limit = 50) {
    const n = Math.max(1, Math.min(200, Number(limit) || 50));
    return this.#readAll().slice(0, n);
  }

  count() {
    return this.#readAll().length;
  }

  override(id, { decision, reason = '', note = '', operator = '', by = '', adoptedCopy = '' } = {}) {
    const list = this.#readAll();
    const idx = list.findIndex((x) => x.id === id);
    if (idx < 0) {
      const e = new Error('未找到对应的 AI 裁决记录');
      e.status = 404;
      throw e;
    }

    const nextDecision = String(decision || '').trim();
    if (!ALLOWED_DECISIONS.has(nextDecision)) {
      const e = new Error('人工覆写结论必须是有效裁决码（COPY_APPROVED / REWRITE_REQUIRED / REDLINE_BLOCKED）');
      e.status = 400;
      throw e;
    }

    const cleanReason = String(reason || note || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 160);
    if (!cleanReason) {
      const e = new Error('请填写人工覆写原因以便留痕审计');
      e.status = 400;
      throw e;
    }
    const reasonHits = checkText(cleanReason, '人工覆写原因');
    if (reasonHits.length) {
      const e = new Error(`覆写原因未通过合规检查：命中 ${reasonHits.map((h) => h.word).join('、')}`);
      e.status = 422;
      e.hits = reasonHits;
      throw e;
    }

    const cleanOp = String(operator || by || '门店运营复核员').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 32) || '门店运营复核员';
    const cleanAdopted = String(adoptedCopy || '').trim().slice(0, 1200);
    if (cleanAdopted) {
      const adoptedHits = checkText(cleanAdopted, '采纳文案');
      if (adoptedHits.length) {
        const e = new Error(`采纳文案仍含违禁词：${adoptedHits.map((h) => h.word).join('、')}`);
        e.status = 422;
        e.hits = adoptedHits;
        throw e;
      }
    }

    const target = structuredClone(list[idx]);
    const rec = {
      previousDecision: target.decision,
      decision: nextDecision,
      reason: cleanReason,
      operator: cleanOp,
      adopted_copy: cleanAdopted || target.rewritten_copy || '',
      at: new Date().toISOString(),
    };

    target.original_decision ??= target.decision;
    target.decision = nextDecision;
    target.verdict_label = `人工覆写：${JUDGE_DECISIONS[nextDecision]}`;
    target.needs_human_review = false;
    target.overridden = true;
    target.override = rec;
    target.override_history = [...(target.override_history || []), rec];
    if (cleanAdopted) target.rewritten_copy = cleanAdopted;

    list[idx] = target;
    this.#writeAll(list);
    return { judgement: structuredClone(target), override: rec };
  }
}

export function extractInputText(body = {}) {
  const parts = [];
  if (typeof body.text === 'string' && body.text.trim()) parts.push(body.text.trim());
  if (typeof body.copy === 'string' && body.copy.trim()) parts.push(body.copy.trim());
  if (typeof body.draft === 'string' && body.draft.trim()) parts.push(body.draft.trim());
  if (typeof body.content === 'string' && body.content.trim()) parts.push(body.content.trim());
  if (!parts.length) {
    if (typeof body.title === 'string' && body.title.trim()) parts.push(body.title.trim());
    if (typeof body.body === 'string' && body.body.trim()) parts.push(body.body.trim());
    if (Array.isArray(body.tags) && body.tags.length) parts.push(body.tags.join(' '));
    else if (typeof body.tags === 'string' && body.tags.trim()) parts.push(body.tags.trim());
  }
  return parts.join('\n').trim().slice(0, 2000);
}

/**
 * 本地多因子广告法合规与 AI 标识推理引擎（无外网/单测回退与不可放宽红线底座）。
 */
export function evaluateCopyLocally(body = {},copy=loadCopy()) {
  const rawText = extractInputText(body);
  if (!rawText) {
    const e = new Error('请提供待审核的门店海报文案、小红书图文或促销活动草稿（text）');
    e.status = 400;
    throw e;
  }

  const rawChannel = String(body.channel || body.target || 'poster').trim().toLowerCase();
  const channel = CHANNEL_LABELS[rawChannel] ? rawChannel : 'poster';
  const channelLabel = CHANNEL_LABELS[channel];
  const requireAiLabel = body.requireAiLabel !== false && body.aiGenerated !== false;

  // 因子 1：广告法极限词 / 医疗养生功效词 / 假评价刷好评 / 明星肖像强检
  const menu=copyMenu(copy),primary=menu.find(d=>d.id===copy.poster1.priceItem);
  const facts=storeClaims(rawText,menu,copy.store,primary?[primary]:[]);
  const hardHits=checkText(rawText,channelLabel);
  const subject=facts.mentions.find(m=>inStock(m.dish))?.dish||(primary&&inStock(primary)?primary:null);
  const factCopy=[copy.store.name,subject&&subject.name+' '+subject.price+' 元 / '+(subject.unit||'套'),copy.store.service,
    copy.store.hours&&'营业时间 '+copy.store.hours,'价格以门店公示为准。',requireAiLabel&&AI_COPY_DECLARATION]
    .filter(Boolean).join(' · ');

  // 因子 2：边缘夸大 / 诱导转发 / 无依据低价软风险扫描
  const softHits = [];
  for (const rule of SOFT_RISK_RULES) {
    const m = rawText.match(rule.re);
    if (m && m.length) {
      softHits.push({ flag: rule.flag, label: rule.label, matches: [...new Set(m)] });
    }
  }

  // 因子 3：AI 辅助生成显式标识完整性检查
  const aiLabelPresent = hasAiLabelDeclaration(rawText);
  const missingAiLabel = requireAiLabel && !aiLabelPresent;

  // 因子 4：生成零残留违规词的一键合规改写版
  let rewrittenCopy = (hardHits.length || softHits.length || missingAiLabel)
    ? rewriteToCompliantCopy(rawText, { channel, requireAiLabel })
    : rawText;

  // 风险标记与命中证据
  if(facts.hits.length||storeClaims(rewrittenCopy,menu,copy.store,primary?[primary]:[]).hits.length)rewrittenCopy=factCopy;
  const riskFlags=facts.hits.map(h=>'store_'+h.category);
  const evidence=facts.hits.map(h=>h.label);
  for(const id of facts.checkedPrices){
    const d=menu.find(d=>d.id===id);
    evidence.push(d.name+'与菜单一致，¥'+d.price+'/'+(d.unit||'套'));
  }

  if (hardHits.length) {
    const byCat = new Map();
    for (const h of hardHits) {
      if (!byCat.has(h.category)) byCat.set(h.category, []);
      byCat.get(h.category).push(h.word);
    }
    for (const [cat, words] of byCat.entries()) {
      const uniq = [...new Set(words)];
      evidence.push(`命中${cat}（${uniq.join('、')}）`);
      if (cat === '极限词') riskFlags.push('ad_law_superlative');
      else if (cat.includes('功效')) riskFlags.push('food_health_claim');
      else if (cat.includes('假评价')) riskFlags.push('fake_review_or_rebate');
      else if (cat.includes('明星')) riskFlags.push('celebrity_portrait_risk');
    }
  }

  for (const sh of softHits) {
    riskFlags.push(sh.flag);
    evidence.push(`检测到${sh.label}（${sh.matches.slice(0, 3).join('、')}）`);
  }

  if (missingAiLabel) {
    riskFlags.push('missing_ai_label');
    evidence.push('未检测到「AI辅助生成」显式声明（依《人工智能生成合成内容标识办法》必须标注）');
  } else if (requireAiLabel) {
    evidence.push('已包含「AI辅助生成」合规标识声明');
  }

  if (!hardHits.length && !softHits.length) {
    evidence.push('广告法极限词、功效词、假评价及明星肖像全量扫描 0 命中');
  } else {
    evidence.push('已自动剔除违规词并保留陶仙居真实菜品特色，生成零违禁词合规改写版');
  }

  // 综合裁决
  let decision = 'COPY_APPROVED';
  let verdictLabel = 'AI 裁决：文案合规，可直接发布或印制';
  let reasoning = '';
  let suggestedAction = '';
  let needsHumanReview = false;
  let autoExecuted = true;
  // 旧接口保留数值字段，语义是四组可复核规则的通过率。
  const checks={wording:!hardHits.length,tone:!softHits.length,label:!missingAiLabel,store:!facts.hits.length};
  const confidence=Object.values(checks).filter(Boolean).length/Object.keys(checks).length;

  if (hardHits.length > 0) {
    decision = 'REDLINE_BLOCKED';
    const cats = [...new Set(hardHits.map((h) => h.category))];
    verdictLabel = `AI 裁决：红线拦截（命中 ${hardHits.length} 处违规词），已生成一键合规改写版`;
    reasoning = `${channelLabel}命中${cats.join('、')}共 ${hardHits.length} 处${missingAiLabel ? '且缺少「AI辅助生成」声明' : ''}，触发《广告法》与赛事零容忍红线；已拦截原稿并生成零违规词、含「AI辅助生成」标识的合规改写版。`;
    suggestedAction = '禁止直接发布原稿，请点击「一键采纳合规版」替换文案后再印制/发布';
    needsHumanReview = true;
    autoExecuted = false;
  } else if(facts.hits.length){
    decision='REWRITE_REQUIRED';
    verdictLabel='请核对门店信息后采用';
    reasoning=[...new Set(facts.hits.map(h=>h.label))].join('。')+'。已按登记资料整理候选文案。';
    suggestedAction='请核对商品、价签、营业时间和活动依据，原稿未修改。';
    needsHumanReview=true;
    autoExecuted=false;
  } else if (softHits.length > 0 || missingAiLabel) {
    decision = 'REWRITE_REQUIRED';
    const reasons = [];
    if (softHits.length) reasons.push(`含 ${softHits.length} 类夸大/诱导表达`);
    if (missingAiLabel) reasons.push('缺少「AI辅助生成」显式声明');
    verdictLabel = 'AI 裁决：建议改写完善，已自动生成合规版（含AI辅助生成声明）';
    reasoning = `${channelLabel}未触发硬红线，但${reasons.join('且')}；已保留门店菜品信息并自动生成补齐「AI辅助生成」声明的合规改写版。`;
    suggestedAction = '建议点击「一键采纳合规版」，确保发布内容规范且 AI 标识齐全';
    needsHumanReview = false;
    autoExecuted = true;
  } else {
    decision = 'COPY_APPROVED';
    verdictLabel = '已通过本次检查，请店主确认';
    reasoning = `${channelLabel}未发现极限词、医疗功效词、假评价或明星肖像风险，且「AI辅助生成」合规标识齐全，请店主核实后再使用。`;
    suggestedAction = '请店主核对后采用，当前未发布';
    needsHumanReview = false;
    autoExecuted = true;
  }

  return {
    decision,
    verdict_label: verdictLabel,
    confidence,checks,
    reasoning,
    evidence: evidence.slice(0, 6),
    risk_flags: [...new Set(riskFlags)],
    rewritten_copy: rewrittenCopy,
    suggested_action: suggestedAction,
    auto_executed: autoExecuted,
    needs_human_review: needsHumanReview,
    hard_override: false,
    channel,
    channel_label: channelLabel,
    ai_label_present: aiLabelPresent,
    hits: hardHits.map((h) => ({ word: h.word, category: h.category, law: h.law })),
    original_excerpt: sensitive(rawText)?'已隐藏敏感内容':rawText.slice(0,140),
  };
}

/**
 * 统一 AI 合规裁决入口：
 * 线上经 SAIG_AI_SOCKET 调 deepseek-flash（POST /judge/20），模型只可收紧不可放宽广告法与 AI 标识红线；
 * 离线/单测回退本地多因子引擎，并自动持久化到 data/judge-audit.json。
 */
export async function judgeCopy(body = {}, { store = null, skipRemote = false } = {}) {
  const local = evaluateCopyLocally(body);

  const aiResult = await judgeWithAI({
    orderId: '20',
    scenario: `陶仙居门店海报/小红书图文广告法合规审核、AI辅助生成标识核查与一键改写（${local.channel_label}）`,
    input: {
      channel: local.channel,
      checks:local.checks,
      local_decision: local.decision,
      hard_hits:[...new Set(local.hits.map(h=>h.category))],
      ai_label_present: local.ai_label_present,
      risk_flags:local.risk_flags,
    },
    context: {
      allowed_decisions: JUDGE_DECISIONS,
      rules: '模型只可收紧不可放宽广告法红线（极限词/功效词/假评价/明星肖像）与「AI辅助生成」标识要求；若输出 rewritten_copy 必须 0 违禁词且保留陶仙居真实菜品特色并包含「AI辅助生成」声明。',
    },
    fallbackJudge: () => local,
    skipRemote,
  });

  // 严格单调性收紧校验：模型绝不可放宽红线或 AI 标识结论
  let finalDecision = ALLOWED_DECISIONS.has(aiResult.decision) ? aiResult.decision : local.decision;
  let remoteRelaxBlocked = false;
  if ((SEVERITY[finalDecision] ?? 0) < (SEVERITY[local.decision] ?? 0)) {
    finalDecision = local.decision;
    remoteRelaxBlocked = true;
  }

  const isRemote = aiResult.model_source && aiResult.model_source !== 'local-reasoning-engine';
  const useRemote = isRemote && !remoteRelaxBlocked;

  // 远端只收紧审核级别，事实和改写均由门店资料生成。
  const finalRewritten=local.rewritten_copy;
  const needsHumanReview = Boolean(
    local.needs_human_review
    || aiResult.needs_human_review
    || finalDecision === 'REDLINE_BLOCKED'
    || finalDecision !== local.decision
  );

  const stricter=useRemote&&local.decision!==finalDecision;
  const verdict = {
    ok: true,
    id: 'jdg20-' + randomUUID().slice(0, 10),
    decision: finalDecision,
    verdict_label:stricter?'请店主复核后采用':local.verdict_label,
    confidence:local.confidence,checks:local.checks,
    reasoning:stricter?'复核建议收紧发布条件，请核对商品说明和标识。':local.reasoning,
    evidence:local.evidence,
    risk_flags:stricter?[...local.risk_flags,'manual_review']:local.risk_flags,
    rewritten_copy:finalRewritten,
    suggested_action:stricter?'核对后由店主决定是否采用':local.suggested_action,
    auto_executed: finalDecision !== 'REDLINE_BLOCKED' && !needsHumanReview,
    needs_human_review: needsHumanReview,
    model_source: aiResult.model_source || 'local-reasoning-engine',
    latency_ms: Number.isFinite(aiResult.latency_ms) ? aiResult.latency_ms : 0,
    channel: local.channel,
    channel_label: local.channel_label,
    ai_label_present: local.ai_label_present,
    hits: local.hits,
    original_excerpt: local.original_excerpt,
    createdAt: new Date().toISOString(),
    overridden: false,
    override: null,
  };

  return store ? store.record(verdict) : verdict;
}
