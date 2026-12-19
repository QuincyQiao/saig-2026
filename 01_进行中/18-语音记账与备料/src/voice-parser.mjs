import {prepareSpeech,reconcileScans} from './spoken-ledger.mjs';
import { MENU_ITEMS, INGREDIENTS, MENU_BY_ID, INGREDIENT_BY_ID } from './catalog.mjs';
import { checkComplianceText } from './compliance.mjs';

const CN_DIGITS = {
  '零': 0, '〇': 0,
  '一': 1, '幺': 1, '壹': 1,
  '二': 2, '两': 2, '俩': 2, '贰': 2,
  '三': 3, '叁': 3,
  '四': 4, '肆': 4,
  '五': 5, '伍': 5,
  '六': 6, '陆': 6,
  '七': 7, '柒': 7,
  '八': 8, '捌': 8,
  '九': 9, '玖': 9
};

const CN_UNITS = {
  '十': 10, '拾': 10,
  '百': 100, '佰': 100,
  '千': 1000, '仟': 1000,
  '万': 10000
};

const NUM_CHAR_CLASS = '[0-9\\.零〇一幺壹二两俩贰三叁四肆五伍六陆七柒八捌九玖十拾百佰千仟万半几]';

export function roundMoney(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

/**
 * Parse a Chinese/Arabic spoken number string (without currency units) into a JS Number.
 * Supports: 38, 三十八, 两, 俩, 半, 一百二 (120), 二百四 (240), 一千五 (1500),
 * 十五点五, 十几 (15), 二十几 (25), 二百零五 (205).
 */
export function parseSpokenNumber(raw) {
  if (raw === null || raw === undefined) return null;
  let str = String(raw).trim();
  if (!str) return null;

  if (/^\d+(\.\d+)?$/.test(str)) {
    return Number(str);
  }

  if (str === '半') return 0.5;
  if (str === '俩' || str === '两') return 2;

  // Handle "十几" -> 15, "二十几" -> 25
  if (/^十几$/.test(str)) return 15;
  const tensJi = str.match(/^([一二两三四五六七八九])十几$/);
  if (tensJi) {
    return CN_DIGITS[tensJi[1]] * 10 + 5;
  }

  // Handle decimal point with 点: "十二点五" / "3点5"
  if (str.includes('点')) {
    const [intPart, decPart] = str.split('点');
    const intVal = intPart ? parseSpokenNumber(intPart) : 0;
    if (intVal === null) return null;
    let decStr = '';
    for (const ch of decPart) {
      if (/\d/.test(ch)) decStr += ch;
      else if (ch in CN_DIGITS) decStr += String(CN_DIGITS[ch]);
    }
    return Number(`${intVal}.${decStr || '0'}`);
  }

  // Handle trailing "半" like "两半" or "三半"
  let addHalf = false;
  if (str.endsWith('半') && str.length > 1) {
    addHalf = true;
    str = str.slice(0, -1);
  }

  // Handle Arabic + Chinese unit like "2百4" -> normalize digits first if mixed
  if (/^\d+$/.test(str)) {
    return Number(str) + (addHalf ? 0.5 : 0);
  }

  let total = 0;
  let current = 0;
  let lastUnit = 0;
  let sawZero = false;
  let matchedAny = false;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch in CN_DIGITS) {
      matchedAny = true;
      const d = CN_DIGITS[ch];
      if (d === 0) {
        sawZero = true;
        current = 0;
      } else {
        current = d;
      }
    } else if (ch in CN_UNITS) {
      matchedAny = true;
      const unit = CN_UNITS[ch];
      if (unit === 10000) {
        total = (total + current) * unit;
        current = 0;
        lastUnit = unit;
        sawZero = false;
      } else {
        if (current === 0 && unit === 10 && total === 0) {
          current = 1;
        }
        total += current * unit;
        current = 0;
        lastUnit = unit;
        sawZero = false;
      }
    } else if (/\d/.test(ch)) {
      matchedAny = true;
      current = current * 10 + Number(ch);
    }
  }

  if (!matchedAny) return null;

  // Spoken shorthand: "一百二" -> 120, "二百四" -> 240, "两千三" -> 2300 (when no 零 before final digit)
  if (current > 0 && lastUnit >= 100 && !sawZero && current < 10) {
    total += current * (lastUnit / 10);
  } else {
    total += current;
  }

  return total + (addHalf ? 0.5 : 0);
}

/**
 * Parse Chinese currency phrases such as:
 * "二百四", "二百四十块", "十八块五", "三块五毛", "四块半", "一块二", "五毛", "120元", "35.5元"
 */
export function parseMoneyPhrase(text) {
  if (!text) return null;
  const s = text.trim();

  // Pattern 1: X块Y毛Z分 / X元Y角 / X块Y / X块半
  const fullMoneyRe = new RegExp(
    `(${NUM_CHAR_CLASS}+)(?:块钱|块|元)(?:(半)|([0-9零〇一二两三四五六七八九])(?:毛|角)?(?:([0-9零〇一二两三四五六七八九])分)?)?`
  );
  const m1 = s.match(fullMoneyRe);
  if (m1) {
    const yuan = parseSpokenNumber(m1[1]);
    if (yuan !== null) {
      let extra = 0;
      if (m1[2] === '半') {
        extra += 0.5;
      } else if (m1[3]) {
        const jiao = parseSpokenNumber(m1[3]);
        if (jiao !== null) extra += jiao * 0.1;
      }
      if (m1[4]) {
        const fen = parseSpokenNumber(m1[4]);
        if (fen !== null) extra += fen * 0.01;
      }
      return {
        amount: roundMoney(yuan + extra),
        matched: m1[0],
        index: m1.index
      };
    }
  }

  // Pattern 2: X毛Y分 / 五毛钱
  const jiaoOnlyRe = /([0-9零〇一二两三四五六七八九十]+)(?:毛钱|毛|角)(?:([0-9零〇一二两三四五六七八九])分)?/;
  const m2 = s.match(jiaoOnlyRe);
  if (m2) {
    const jiao = parseSpokenNumber(m2[1]);
    const fen = m2[2] ? parseSpokenNumber(m2[2]) : 0;
    if (jiao !== null) {
      return {
        amount: roundMoney(jiao * 0.1 + (fen || 0) * 0.01),
        matched: m2[0],
        index: m2.index
      };
    }
  }

  return null;
}

/**
 * Parse quantity + unit phrases such as "三十八碗", "三斤半", "半斤", "俩个", "两箱", "15份".
 */
const QTY_UNITS = ['碗', '份', '杯', '个', '斤', '两', '公斤', '盒', '箱', '桶', '提', '袋', '瓶', '壶', '把', '板', '套', '包', '根', '只', '张', '项', '单'];
const QTY_UNIT_PATTERN = QTY_UNITS.join('|');

function extractQuantityUnit(text) {
  // Handle "X斤半" / "一斤半" / "三碗半"
  const halfAfterUnit = new RegExp(`(${NUM_CHAR_CLASS}+)(${QTY_UNIT_PATTERN})半`);
  const mh = text.match(halfAfterUnit);
  if (mh) {
    const base = parseSpokenNumber(mh[1]);
    if (base !== null) {
      return {
        quantity: roundMoney(base + 0.5),
        unit: mh[2],
        matched: mh[0],
        index: mh.index
      };
    }
  }

  // Handle "半斤" / "半箱" / "半桶"
  const halfBefore = new RegExp(`半(${QTY_UNIT_PATTERN})`);
  const mhb = text.match(halfBefore);
  if (mhb) {
    return {
      quantity: 0.5,
      unit: mhb[1],
      matched: mhb[0],
      index: mhb.index
    };
  }

  // Handle normal "<num><unit>"
  const normalRe = new RegExp(`(${NUM_CHAR_CLASS}+)(${QTY_UNIT_PATTERN})`);
  const mn = text.match(normalRe);
  if (mn) {
    const numStr = mn[1];
    // Avoid misreading "两" as unit when it's actually "两碗" (handled because unit matches 碗)
    const val = parseSpokenNumber(numStr);
    if (val !== null && val > 0) {
      return {
        quantity: val,
        unit: mn[2],
        matched: mn[0],
        index: mn.index
      };
    }
  }

  // Handle colloquial "俩<item>" without measure word, e.g. "俩卤蛋"
  const liaMatch = text.match(/俩(?=[\u4e00-\u9fa5])/);
  if (liaMatch) {
    return {
      quantity: 2,
      unit: null,
      matched: '俩',
      index: liaMatch.index
    };
  }

  return null;
}

// Build sorted alias lookup tables (longest alias first to avoid partial match collision)
const MENU_ALIASES = MENU_ITEMS.flatMap((item) =>
  item.aliases.map((alias) => ({ alias, item }))
).sort((a, b) => b.alias.length - a.alias.length);

const INGREDIENT_ALIASES = INGREDIENTS.flatMap((item) =>
  item.aliases.map((alias) => ({ alias, item }))
).sort((a, b) => b.alias.length - a.alias.length);

function matchMenuItem(clause) {
  for (const entry of MENU_ALIASES) {
    if (clause.includes(entry.alias)) {
      return { item: entry.item, alias: entry.alias };
    }
  }
  return null;
}

function matchIngredient(clause) {
  for (const entry of INGREDIENT_ALIASES) {
    if (clause.includes(entry.alias)) {
      return { item: entry.item, alias: entry.alias };
    }
  }
  return null;
}

const EXPENSE_KEYWORDS = [
  '进货', '采购', '补货', '买了', '买来', '买回', '拿货', '进了', '进了点', '进了些',
  '花了', '花费', '支出', '付了', '付款', '交了', '缴费', '开销', '成本', '批发', '购入', '购进', '买'
];

const REVENUE_KEYWORDS = [
  '卖了', '卖出', '售出', '销售', '出了', '走了', '点了', '堂食', '外卖', '美团', '饿了么',
  '营收', '营业额', '收入', '收了', '实收', '入账', '流水', '开了'
];

const TAKEAWAY_KEYWORDS = ['外卖', '美团', '饿了么', '线上', '打包', '骑手', '外送'];
const DINEIN_KEYWORDS = ['堂食', '店内', '到店', '店里', '堂吃'];

function detectIntentHint(clause) {
  const hasExpense = EXPENSE_KEYWORDS.some((kw) => clause.includes(kw));
  const hasRevenue = /(?<!外)卖|共收|收到/.test(clause) || REVENUE_KEYWORDS.some((kw) => clause.includes(kw));
  // Explicit spending verb takes priority when paired with ingredient or "花了/买了/进货/交了"
  if (hasExpense && !hasRevenue) return 'expense';
  if (hasRevenue && !hasExpense) return 'revenue';
  if (hasExpense && hasRevenue) {
    // e.g. "早上进货...花了..." vs "卖了...实收..."
    if (/(?:进货|采购|补货|买了|花了|交了|支出|批发|购入)/.test(clause)) return 'expense';
    return 'revenue';
  }
  return null;
}

function detectChannel(clause) {
  if (TAKEAWAY_KEYWORDS.some((kw) => clause.includes(kw))) return '外卖';
  if (DINEIN_KEYWORDS.some((kw) => clause.includes(kw))) return '堂食';
  return null;
}

/**
 * Split a spoken Chinese utterance into logical item clauses while preserving context markers.
 */
function splitUtterance(text) {
  let normalized = text
    .replace(/[；;。\n\r]+/g, '｜')
    .replace(/[，,、]+/g, '｜')
    // Split on common spoken transition words
    .replace(/(?:另外|外加|加上|再加|还有|以及|顺便|同时|然后|接着|此外|又买了|又进了|又卖了|又出了)/g, (m) => {
      if (m.startsWith('又')) return `｜${m}`;
      return '｜';
    })
    // Split "和"/"跟" when connecting a subsequent numbered item, e.g. "十八碗鱼籽炸酱面和十二杯酸梅汤"
    .replace(/(?<=[\u4e00-\u9fa50-9])(?:和|跟)(?=[0-9零〇一二两俩三四五六七八九十百千万半几])/g, '｜');

  return normalized
    .split('｜')
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Detect standalone settlement/total clause like "实收五百八十块" or "总共收了1200元" or "一共花了三百二"
 */
function parseStandaloneTotalClause(clause, hasPriorItems = false, currentIntent = null) {
  const hasItem = matchMenuItem(clause) || matchIngredient(clause);
  if (hasItem) return null;

  const money = parseMoneyPhrase(clause) || extractTrailingBareNumber(clause);
  if (!money || money.amount <= 0) return null;

  const remName = extractFallbackName(clause, [money.matched]);
  const isStrictRevenue = /(?:实收|共收|总共收|一共收|合计收|收款|总营收|营业额)/.test(clause);
  const isStrictExpense = /(?:共花|总共花|一共花|合计花|总支出|一共付|共付)/.test(clause);
  const isContextualRevenue =
    hasPriorItems &&
    remName === '' &&
    /(?:收了|进账|入账|总共|一共|合计)/.test(clause) &&
    !/(?:花了|花费|付了|付款|支出|交了)/.test(clause);
  const isContextualExpense =
    hasPriorItems &&
    remName === '' &&
    /(?:花了|花费|付了|付款|支出|总共|一共|合计)/.test(clause) &&
    !/(?:收了|进账|入账)/.test(clause);

  if (!isStrictRevenue && !isStrictExpense && !isContextualRevenue && !isContextualExpense) {
    return null;
  }

  let type;
  if (isStrictExpense) type = 'expense';
  else if (isStrictRevenue) type = 'revenue';
  else if (/(?:花了|花费|付了|付款|支出)/.test(clause)) type = 'expense';
  else if (/(?:收了|进账|入账)/.test(clause)) type = 'revenue';
  else type = currentIntent === 'expense' ? 'expense' : 'revenue';

  return {
    type,
    amount: money.amount,
    raw: clause
  };
}

/**
 * Extract a bare spoken number used as money after verbs/items, e.g.:
 * "五花肉花了二百四" -> 240, "手工碱面一百二" -> 120, "打包盒两箱一百七" -> 170
 */
function extractTrailingBareNumber(clause, excludeSpan = null) {
  let working = clause;
  if (excludeSpan && excludeSpan.matched) {
    working = working.replace(excludeSpan.matched, ' '.repeat(excludeSpan.matched.length));
  }

  // First prefer number right after 花了/用了/收了/实收/一共/共/计/付了
  const afterVerb = working.match(
    new RegExp(`(?:花了|花费|用了|付了|交了|实收|共收|收了|一共|总共|合计|计)[^0-9零〇一二两俩三四五六七八九十百千万]{0,2}(${NUM_CHAR_CLASS}+)(?=$|[ ,，;；。]|块|元|钱|整|人民币)`)
  );
  if (afterVerb) {
    const val = parseSpokenNumber(afterVerb[1]);
    if (val !== null && val > 0) {
      return { amount: roundMoney(val), matched: afterVerb[1] };
    }
  }

  // Otherwise take trailing number at the end of clause (e.g., "手工碱面一百二", "打包盒两箱一百七")
  const trailing = working.trim().match(new RegExp(`(${NUM_CHAR_CLASS}+)$`));
  if (trailing) {
    const val = parseSpokenNumber(trailing[1]);
    if (val !== null && val > 0) {
      return { amount: roundMoney(val), matched: trailing[1] };
    }
  }

  return null;
}

/**
 * Extract unit price pattern like "四块五一斤", "每碗二十二块", "15块一箱", "一斤十六块"
 */
function extractUnitPrice(clause) {
  // Pattern A: "<money>一<unit>" or "<money>/<unit>"
  const pA = new RegExp(
    `(${NUM_CHAR_CLASS}+(?:块钱|块|元)(?:半|[0-9零〇一二两三四五六七八九](?:毛|角)?)?)(?:一|每|\\/)(${QTY_UNIT_PATTERN})`
  );
  const mA = clause.match(pA);
  if (mA) {
    const money = parseMoneyPhrase(mA[1]);
    if (money) {
      return { unitPrice: money.amount, unit: mA[2], matched: mA[0] };
    }
  }

  // Pattern B: "每<unit><money>" or "一<unit><money>"
  const pB = new RegExp(
    `(?:每|一)(${QTY_UNIT_PATTERN})(${NUM_CHAR_CLASS}+(?:块钱|块|元)(?:半|[0-9零〇一二两三四五六七八九](?:毛|角)?)?)`
  );
  const mB = clause.match(pB);
  if (mB) {
    const money = parseMoneyPhrase(mB[2]);
    if (money) {
      return { unitPrice: money.amount, unit: mB[1], matched: mB[0] };
    }
  }

  return null;
}

const ASR_HOMOPHONE_FIXES = [
  [/鱼子炸酱面|鱼籽杂酱面|渔籽炸酱面|于子炸酱面|鱼子杂酱面/g, '鱼籽炸酱面'],
  [/热甘面|惹干面|热干绵/g, '热干面'],
  [/红烧牛肉绵|红少牛肉面|红烧牛腩面/g, '红烧牛肉面'],
  [/三鲜豆批|三先豆皮/g, '三鲜豆皮'],
  [/酸眉汤|酸莓汤|酸梅糖/g, '酸梅汤'],
  [/淡酒|蛋九/g, '蛋酒'],
  [/鲁蛋|炉蛋|卤旦/g, '卤蛋'],
  [/秘鲁豆干|密卤豆干|秘卤豆甘/g, '秘卤豆干'],
  [/手工简面|手工减面|手工碱绵|建面/g, '手工碱面'],
  [/鲜面条|先面条|线面条/g, '鲜面条'],
  [/午花肉|五画肉|五花漏/g, '五花肉'],
  [/牛南|牛男|牛栏/g, '牛腩'],
  [/酸梅汤原江|酸梅原浆/g, '酸梅汤原浆'],
  [/纯芝麻将|芝蔴酱/g, '纯芝麻酱'],
  [/美团儿|没团/g, '美团'],
  [/饿了吗|俄了么/g, '饿了么'],
  [/液化汽|煤气罐/g, '液化气']
];

export function normalizeAsrNoise(raw) {
  let text = String(raw || '').normalize('NFKC').trim();
  const corrections = [];
  if (!text) return { text: '', corrections };

  const cleanedFiller = text
    .replace(/(?:那个啥|然后的话|大概吧|反正就是|哎呀|嗯嗯|嗯|呃|那个)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (cleanedFiller !== text) {
    corrections.push({ from: '口癖/语气词', to: '已滤除口语噪声' });
    text = cleanedFiller;
  }

  for (const [re, target] of ASR_HOMOPHONE_FIXES) {
    const m = text.match(re);
    if (m) {
      corrections.push({ from: m[0], to: target });
      text = text.replace(re, target);
    }
  }
  return { text, corrections };
}

/**
 * Main entry: parse a Chinese spoken bookkeeping transcript into structured ledger items.
 */
export function parseVoiceUtterance(transcript, options = {}) {
  const rawText = String(transcript || '').trim();
  if (!rawText) {
    return {
      ok: false,
      transcript: '',
      normalizedTranscript: '',
      corrections: [],
      items: [],
      summary: { revenueTotal: 0, expenseTotal: 0, netTotal: 0, itemCount: 0 },
      warnings: ['请输入或说出记账内容']
    };
  }

  const compliance = checkComplianceText([options.previousTranscript,rawText].filter(Boolean).join('，'));
  if (!compliance.ok) {
    const terms = compliance.hits.map((h) => `「${h.term}」`).join('、');
    const err = new Error(`语音文本触发合规红线拦截，包含禁止使用的词汇：${terms}`);
    err.statusCode = 422;
    err.code = 'COMPLIANCE_VIOLATION';
    err.violations = compliance.hits;
    throw err;
  }

  const { text, corrections } = normalizeAsrNoise(rawText);
  const targetDate = options.date || new Date().toISOString().slice(0, 10);
  const speech=prepareSpeech(text,parseSpokenNumber,parseMoneyPhrase,options.previousTranscript);
  const clauses = splitUtterance(speech.text);
  corrections.push(...speech.corrections);

  let currentIntent = null; // 'revenue' | 'expense'
  let currentChannel = '堂食';
  let currentTimeTag = '';
  const items = [];
  const warnings = speech.issues;
  for (const rawClause of clauses) {
    const {clause,details}=speech.settlement(rawClause.trim());
    if (!clause) continue;

    // Update time-of-day tag if mentioned
    const timeMatch = clause.match(/(早上|上午|中午|下午|晚上|晚市|午市|早市|收工)/);
    if (timeMatch) currentTimeTag = timeMatch[1];

    // Update channel if mentioned
    const channelHint = detectChannel(clause);
    if (channelHint) currentChannel = channelHint;

    // Check standalone total reconciliation clause (e.g. "实收五百八十块", ", 收了二千零四十块")
    const standaloneTotal = parseStandaloneTotalClause(clause, items.length > 0, currentIntent);
    if (standaloneTotal) {
      // Apply reconciliation to the most recent contiguous group of the same type
      const groupIndices = [];
      for (let i = items.length - 1; i >= 0; i--) {
        if (items[i].type === standaloneTotal.type) {
          groupIndices.unshift(i);
        } else {
          break;
        }
      }
      if (groupIndices.length === 1) {
        const target = items[groupIndices[0]];
        if (target.paidAmount != null && Math.round(target.paidAmount * 100) !== Math.round(standaloneTotal.amount * 100)) {
          warnings.push('该笔结算与前述单价或实付不符，请明确更正金额。'); continue;
        }
        target.amount = standaloneTotal.amount;
        if (target.quantity > 0) {
          target.unitPrice = roundMoney(target.amount / target.quantity);
        }
        target.pricingSource = 'spoken_actual_total';
      } else if (groupIndices.length > 1) {
        const currentSum = groupIndices.reduce((acc, idx) => acc + items[idx].amount, 0);
        if (currentSum > 0) {
          let allocatedCents = 0;
          const targetCents = Math.round(standaloneTotal.amount * 100);
          groupIndices.forEach((idx, pos) => {
            if (pos === groupIndices.length - 1) {
              const remCents = targetCents - allocatedCents;
              items[idx].amount = remCents / 100;
            } else {
              const shareCents = Math.round((items[idx].amount / currentSum) * targetCents);
              allocatedCents += shareCents;
              items[idx].amount = shareCents / 100;
            }
            if (items[idx].quantity > 0) {
              items[idx].unitPrice = roundMoney(items[idx].amount / items[idx].quantity);
            }
            items[idx].pricingSource = 'spoken_group_settlement';
          });
        }
      } else {
        // Record as standalone lumped entry
        items.push({
          type: standaloneTotal.type,
          itemId: standaloneTotal.type === 'revenue' ? 'misc_revenue' : 'utilities_misc',
          itemName: standaloneTotal.type === 'revenue' ? '零散营业收入' : '零散门店支出',
          category: standaloneTotal.type === 'revenue' ? '汇总营收' : '门店杂费',
          channel: standaloneTotal.type === 'revenue' ? currentChannel : '采购支出',
          quantity: 1,
          unit: '笔',
          unitPrice: standaloneTotal.amount,
          amount: standaloneTotal.amount,
          pricingSource: 'spoken_actual_total',
          rawClause: clause,
          note: currentTimeTag || '语音录入'
        });
      }
      continue;
    }

    // Check if clause is purely a channel/context intro like "今天堂食卖了" or "早上进货"
    const intentHint = detectIntentHint(clause);
    if (intentHint) currentIntent = intentHint;

    const menuMatch = matchMenuItem(clause);
    const ingredientMatch = matchIngredient(clause);

    // Determine whether this clause is revenue or expense
    let type = null;
    if (intentHint === 'expense') {
      type = 'expense';
    } else if (intentHint === 'revenue') {
      type = 'revenue';
    } else if (ingredientMatch && !menuMatch) {
      type = 'expense';
    } else if (menuMatch && !ingredientMatch) {
      type = currentIntent === 'expense' ? 'expense' : 'revenue';
    } else if (currentIntent) {
      type = currentIntent;
    }

    // Handle ambiguity where an item name exists in BOTH menu & ingredient (e.g. 豆干, 鸡蛋, 牛肉)
    if (menuMatch && ingredientMatch) {
      // If explicit intent says expense OR unit is procurement-like (斤/箱/桶/板/袋) OR spent verb exists -> expense
      const qtyPreview = extractQuantityUnit(clause);
      const isProcurementUnit = qtyPreview && ['斤', '公斤', '箱', '桶', '提', '板', '袋', '包'].includes(qtyPreview.unit);
      if (intentHint === 'expense' || currentIntent === 'expense' || isProcurementUnit) {
        type = 'expense';
      } else {
        type = 'revenue';
      }
    }

    // Extract unit price first (e.g., "四块五一斤") so it doesn't confuse total money extraction
    const unitPriceInfo = extractUnitPrice(clause);
    const clauseWithoutUnitPrice = unitPriceInfo
      ? clause.replace(unitPriceInfo.matched, ' ')
      : clause;

    // Extract explicit money (with 元/块/毛)
    const explicitMoney = parseMoneyPhrase(clauseWithoutUnitPrice);
    const clauseWithoutMoney = explicitMoney
      ? clauseWithoutUnitPrice.replace(explicitMoney.matched, ' ')
      : clauseWithoutUnitPrice;

    // Extract quantity + unit
    const qtyInfo = extractQuantityUnit(clauseWithoutMoney);

    // Extract bare money number (like "五花肉花了二百四" or "手工碱面一百二")
    const bareMoney = !explicitMoney
      ? extractTrailingBareNumber(clauseWithoutMoney, qtyInfo)
      : null;

    const moneyInfo = explicitMoney || bareMoney;

    // If neither known item nor money/qty was found, skip pure intro clause (e.g. "今天收工记个账")
    if (!menuMatch && !ingredientMatch && !moneyInfo && !qtyInfo) {
      continue;
    }

    // Build structured entry
    if (type === 'revenue' || (!type && menuMatch)) {
      const itemObj = menuMatch ? menuMatch.item : null;
      if(itemObj&&!qtyInfo)warnings.push(itemObj.name+'缺少销量，请核实数量后录入。');
      const quantity = qtyInfo ? qtyInfo.quantity : 1;
      const unit = (qtyInfo && qtyInfo.unit) || (itemObj ? itemObj.unit : '份');
      let unitPrice = unitPriceInfo
        ? unitPriceInfo.unitPrice
        : itemObj
          ? itemObj.price
          : moneyInfo
            ? roundMoney(moneyInfo.amount / quantity)
            : 0;

      let amount = 0;
      let pricingSource = 'catalog_price';

      if (moneyInfo && (/(?:实收|收了|卖了|一共|总共|共|块|元)/.test(clause) || !itemObj)) {
        // Explicit money stated for revenue
        amount = moneyInfo.amount;
        if (quantity > 0) {
          unitPrice = roundMoney(amount / quantity);
        }
        pricingSource = 'spoken_amount';
      } else if (unitPriceInfo) {
        amount = roundMoney(quantity * unitPriceInfo.unitPrice);
        pricingSource = 'spoken_unit_price';
      } else if (itemObj) {
        amount = roundMoney(quantity * itemObj.price);
        pricingSource = 'catalog_price';
      }

      const fallbackName = itemObj
        ? itemObj.name
        : extractFallbackName(clause, [qtyInfo?.matched, moneyInfo?.matched, unitPriceInfo?.matched]);

      if (amount <= 0 && !itemObj) {
        warnings.push(`未能识别金额：${clause}`);
        continue;
      }

      items.push({
        type: 'revenue',
        itemId: itemObj ? itemObj.id : 'custom_dish',
        itemName: fallbackName || '堂食餐品',
        category: itemObj ? itemObj.category : '其他餐品',
        channel: channelHint || currentChannel || '堂食',
        quantity,
        unit,
        unitPrice: unitPrice==null?null:roundMoney(unitPrice),
        amount: amount==null?null:roundMoney(amount),
        pricingSource,
        ...details,
        rawClause,
        date: targetDate,
        note: currentTimeTag ? `${currentTimeTag}语音记账` : '语音记账'
      });
      currentIntent = 'revenue';
    } else {
      // Expense / procurement
      const ingObj = ingredientMatch ? ingredientMatch.item : null;
      const quantity = qtyInfo ? qtyInfo.quantity : 1;
      const unit = (qtyInfo && qtyInfo.unit) || (ingObj ? ingObj.purchaseUnit : '项');

      let amount = 0;
      let unitPrice = 0;
      let pricingSource = 'spoken_amount';

      if (unitPriceInfo && !explicitMoney) {
        unitPrice = unitPriceInfo.unitPrice;
        amount = roundMoney(quantity * unitPrice);
        pricingSource = 'spoken_unit_price';
      } else if (moneyInfo) {
        amount = moneyInfo.amount;
        unitPrice = quantity > 0 ? roundMoney(amount / quantity) : amount;
        pricingSource = 'spoken_amount';
      } else if (ingObj && qtyInfo) {
        pricingSource = 'ref_unit_price'; // 保留品名与数量供补录，参考价不能当成交价。
        amount=null;
        unitPrice=null;
      }

      const fallbackName = ingObj
        ? ingObj.name
        : extractFallbackName(clause, [qtyInfo?.matched, moneyInfo?.matched, unitPriceInfo?.matched]);

      if (amount <= 0) {
        warnings.push('采购项缺少金额：'+clause);
        if(pricingSource!=='ref_unit_price')continue;
      }

      items.push({
        type: 'expense',
        itemId: ingObj ? ingObj.id : 'custom_procurement',
        itemName: !ingObj && /^(?:买|进|拿货)?肉$/.test(fallbackName)?'肉类':fallbackName || '原料采购',
        category: ingObj ? ingObj.category : '其他采购',
        channel: '采购支出',
        quantity,
        unit,
        unitPrice: unitPrice==null?null:roundMoney(unitPrice),
        amount: amount==null?null:roundMoney(amount),
        pricingSource,
        ...details,
        rawClause,
        date: targetDate,
        note: currentTimeTag ? `${currentTimeTag}采购` : '语音记账采购'
      });
      currentIntent = 'expense';
    }
  }

  const scan=reconcileScans(items,speech,options.ledger,targetDate);
  const revenueCents = items
    .filter((i) => i.type === 'revenue')
    .reduce((acc, i) => acc + Math.round(i.amount * 100), 0);
  const expenseCents = items
    .filter((i) => i.type === 'expense')
    .reduce((acc, i) => acc + Math.round(i.amount * 100), 0);

  return {
    ok: items.length > 0 && !warnings.length,
    transcript: rawText,
    sourceTranscript: speech.source,
    normalizedTranscript: speech.text,
    scan,requiresConfirmation:!!(warnings.length||corrections.length||scan?.verified||items.some(i=>i.pricingSource==='ref_unit_price')),
    corrections,
    date: targetDate,
    items,
    summary: {
      revenueTotal: revenueCents / 100,
      expenseTotal: expenseCents / 100,
      netTotal: (revenueCents - expenseCents) / 100,
      itemCount: items.length
    },
    warnings
  };
}

function extractFallbackName(clause, removeTokens) {
  let clean = clause;
  for (const tok of removeTokens) {
    if (tok) clean = clean.replace(tok, '');
  }
  clean = clean
    .replace(/(?:今天|今日|昨晚|早上|上午|中午|下午|晚上|晚市|午市|早市|收工|另外|还有|外加|又|顺便|一共|总共|合计|实收|进账|入账|收款|收了|卖了|卖出|出了|走了|进货|采购|补货|买了|进了|花了|花费|付了|付款|交了|堂食|外卖|美团|饿了么|打包|块|元|毛|角|分)/g, '')
    .replace(/[0-9零〇一二两俩三四五六七八九十百千万点半\s]/g, '')
    .trim();
  return clean.slice(0, 14);
}

// 12 representative spoken Chinese bookkeeping test cases (used in UI one-click demo & automated tests)
export const SAMPLE_UTTERANCES = [
  {
    id: 'sample_01',
    title: '混说：多菜品销量 + 早市两项进货',
    transcript: '今天卖了三十八碗鱼籽炸酱面、十五碗热干面、二十杯酸梅汤，另外早上进货五花肉花了二百四、手工碱面一百二',
    expected: {
      itemCount: 5,
      revenueTotal: 38 * 22 + 15 * 10 + 20 * 8, // 836 + 150 + 160 = 1146
      expenseTotal: 240 + 120 // 360
    }
  },
  {
    id: 'sample_02',
    title: '外卖实收折算（美团通道）',
    transcript: '中午美团外卖出了二十二碗鱼籽炸酱面、十碗热干面，实收五百六十块',
    expected: {
      itemCount: 2,
      revenueTotal: 560,
      expenseTotal: 0,
      channel: '外卖'
    }
  },
  {
    id: 'sample_03',
    title: '口语小数与半斤进货',
    transcript: '早上采购五花肉十五斤花了二百四十块，小葱三斤半花了十四块，打包盒两箱一百七',
    expected: {
      itemCount: 3,
      revenueTotal: 0,
      expenseTotal: 240 + 14 + 170 // 424
    }
  },
  {
    id: 'sample_04',
    title: '单价乘数量采购（四块五一斤）',
    transcript: '早上进了三十斤手工碱面四块五一斤，另外补了两盒鱼籽酱一百五十六块',
    expected: {
      itemCount: 2,
      revenueTotal: 0,
      expenseTotal: 30 * 4.5 + 156 // 135 + 156 = 291
    }
  },
  {
    id: 'sample_05',
    title: '堂食热汤面与小吃加料',
    transcript: '晚市堂食卖了十二碗红烧牛肉面、十六份三鲜豆皮、八碗蛋酒、俩卤蛋',
    expected: {
      itemCount: 4,
      revenueTotal: 12 * 24 + 16 * 12 + 8 * 6 + 2 * 3, // 288 + 192 + 48 + 6 = 534
      expenseTotal: 0
    }
  },
  {
    id: 'sample_06',
    title: '多渠道同句切换（堂食 + 饿了么外卖）',
    transcript: '今天堂食走了二十五碗鱼籽炸酱面，饿了么外卖出了十八碗鱼籽炸酱面和十二杯酸梅汤',
    expected: {
      itemCount: 3,
      revenueTotal: 25 * 22 + 18 * 22 + 12 * 8, // 550 + 396 + 96 = 1042
      expenseTotal: 0
    }
  },
  {
    id: 'sample_07',
    title: '水电杂费与干货调料支出',
    transcript: '今天交了水电费三百八十块，又买了一桶纯芝麻酱一百二、食用油两桶一百三',
    expected: {
      itemCount: 3,
      revenueTotal: 0,
      expenseTotal: 380 + 120 + 130 // 630
    }
  },
  {
    id: 'sample_08',
    title: '带毛角小数采购（半斤/块五）',
    transcript: '菜市场买半斤香菜花了三块五，鸡蛋两板花了四十四块五',
    expected: {
      itemCount: 2,
      revenueTotal: 0,
      expenseTotal: 3.5 + 44.5 // 48
    }
  },
  {
    id: 'sample_09',
    title: '全天简报（营收 + 牛肉与酸梅原浆进货）',
    transcript: '今天全天卖了四十碗热干面、十八碗红烧牛肉面、二十五份秘卤豆干，顺便进了六斤牛腩二百二十八块、三壶酸梅汤原浆八十四块',
    expected: {
      itemCount: 5,
      revenueTotal: 40 * 10 + 18 * 24 + 25 * 5, // 400 + 432 + 125 = 957
      expenseTotal: 228 + 84 // 312
    }
  },
  {
    id: 'sample_10',
    title: '口语近似数（十几碗 + 补货煤气）',
    transcript: '下午零散卖了十几碗热干面和六杯酸梅汤，晚上换了液化气花了九十五块',
    expected: {
      itemCount: 3,
      revenueTotal: 15 * 10 + 6 * 8, // 198
      expenseTotal: 95
    }
  },
  {
    id: 'sample_11',
    title: '高客流周末晚市混记',
    transcript: '周六堂食卖了五十二碗鱼籽炸酱面、三十碗热干面、三十五杯冰镇酸梅汤、二十个卤蛋，晚上临时补货打包盒一箱八十五块',
    expected: {
      itemCount: 5,
      revenueTotal: 52 * 22 + 30 * 10 + 35 * 8 + 20 * 3, // 1144 + 300 + 280 + 60 = 1784
      expenseTotal: 85
    }
  },
  {
    id: 'sample_12',
    title: '雨天外卖专场 + 鲜面条加急补货',
    transcript: '下雨天外卖出了三十碗鱼籽炸酱面、十六碗红烧牛肉面，紧急进货鲜面条二十斤九十块、小葱五斤十八块五',
    expected: {
      itemCount: 4,
      revenueTotal: 30 * 22 + 16 * 24, // 660 + 384 = 1044
      expenseTotal: 90 + 18.5 // 108.5
    }
  }
];


// 提交时以店主当前账本重新核算。模型分句、原始表单和扫码声明都不能替代销售凭据。
export function verifyVoiceCommit(transcript,items,ledger,{ownerConfirmed=false,manualCorrection=false}={}) {
  const reject=message=>{throw Object.assign(new Error(message),{statusCode:422});};
  const date=items[0]?.date;
  const parsed=parseVoiceUtterance(transcript,{ledger,date});
  const manual=ownerConfirmed===true && manualCorrection===true;
  const blocked=parsed.warnings.find(w=>!manual||!/^采购项缺少金额/.test(w));
  if(blocked)reject(blocked);
  if(!parsed.items.length||items.some(i=>i.date!==date))reject('请按同一营业日重新核对口述明细。');
  if(parsed.requiresConfirmation && ownerConfirmed!==true)reject('有改口、待核实或扫码扣减项目，请店主核实后确认。');
  const canEdit=manual&&!parsed.scan?.verified;
  if(!canEdit&&items.length!==parsed.items.length)reject('明细与口述或最新扫码流水不符，请重新预览并核对。');
  // 删除或重排某行时，让其余原样保留的行仍使用服务端复算的品名、折让和价格依据。
  const remaining=[...parsed.items];
  return items.map((item,i)=>{
    const matches=row=>row&&row.type===item.type&&row.itemId===item.itemId&&
      row.quantity===Number(item.quantity)&&row.amount===Number(item.amount)&&
      ['channel','unit','itemName'].every(k=>item[k]==null||row[k]===item[k])&&
      (item.unitPrice==null||Number(item.unitPrice)===row.unitPrice);
    const at=canEdit?remaining.findIndex(matches):matches(parsed.items[i])?i:-1;
    if(at>=0){
      const row=canEdit?remaining.splice(at,1)[0]:parsed.items[i];
      return {...row,accountId:item.accountId,note:item.note||row.note};
    }
    if(!canEdit)reject('明细与口述或最新扫码流水不符，请重新预览并核对。');
    if(!(Number(item.quantity)>0&&Number(item.amount)>0))reject('请填写实际数量和成交金额。');
    const expense=item.type==='expense';
    const found=(expense?INGREDIENTS:MENU_ITEMS).find(x=>x.name===item.itemName);
    return {...item,itemId:found?.id??(expense?'custom_procurement':'custom_dish'),
      category:found?.category??(expense?'其他采购':'其他餐品'),
      unitPrice:roundMoney(Number(item.amount)/Number(item.quantity)),pricingSource:'owner_corrected',
      grossAmount:null,discountAmount:null,quotedUnitPrice:null,reportedPaidAmount:null,paidAmount:Number(item.amount)};
  });
}
