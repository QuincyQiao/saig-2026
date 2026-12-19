import {prepareSpeech,reconcileScans,postedEntry,simulated,signedValue} from './spoken-ledger.mjs';
import { randomUUID } from 'node:crypto';
import { number, oneOf, requireThat, shopDate, str, maskPII } from './compliance.mjs';

// 示例采购规格。每份 BOM 直接按采购单位计量，整包装在汇总后取整。
export const ingredients = [
  ['fresh_noodles','手工碱面/鲜面条','斤',4.5,'手工碱面 碱面 鲜面条 面条 鲜碱面'],
  ['fish_roe_sauce','鱼籽酱料','盒',78,'鱼籽酱 鱼子酱 鱼子 鱼籽'],
  ['pork_belly','五花肉','斤',16,'五花肉 猪肉 肉末 肉馅'],
  ['beef_brisket','牛腩','斤',38,'牛腩 牛肉 牛腱'],
  ['sesame_paste','纯芝麻酱','桶',120,'芝麻酱 麻酱'],
  ['plum_concentrate','酸梅汤原浆','壶',28,'酸梅原浆 乌梅原浆'],
  ['scallion_veg','小葱与配菜','斤',4,'小葱 葱花 香菜 青菜 黄瓜 配菜 萝卜丁'],
  ['eggs','鸡蛋','板',22,'鸡蛋 土鸡蛋'],
  ['tofu','豆干','斤',6,'豆干 香干 豆制品'],
  ['shrimp','鲜虾仁','斤',32,'鲜虾 虾仁'],
  ['rice','米粉','斤',3.8,'米粉'],
  ['wine','酒酿','斤',7,'酒酿 米酒'],
  ['lotus','莲藕','斤',4,'莲藕 藕片'],
  ['tomato','番茄','斤',4,'西红柿 番茄'],
  ['mung','绿豆','斤',6,'绿豆'],
  ['flour','面粉','斤',3,'面粉 馄饨皮'],
  ['seasoning_oil','食用油','桶',65,'菜籽油 食用油'],
  ['takeaway_boxes','外卖打包盒','箱',85,'打包盒 餐盒']
].map(([id,name,purchaseUnit,refUnitPrice,aliases])=>({id,name,purchaseUnit,refUnitPrice,aliases:[name,...aliases.split(' ')]}));
const noodle = {fresh_noodles:1/3};
const roe = {fish_roe_sauce:1/20};
const bom = {
  'yuzi-zhajiang':{...noodle,...roe,pork_belly:0.08}, 'xia-yuzi':{...noodle,...roe,shrimp:0.12},
  'beef-soup':{...noodle,beef_brisket:0.18,scallion_veg:0.04},
  'hot-dry':{...noodle,fish_roe_sauce:0.02,pork_belly:0.04,sesame_paste:0.004,scallion_veg:0.03},
  'chili-yuzi':{rice:0.35,...roe}, 'tomato-egg':{...noodle,eggs:1/30,tomato:0.2},
  wonton:{pork_belly:0.18,flour:0.15}, egg:{eggs:1/30}, tofu:{tofu:0.14},
  lotus:{lotus:0.2}, cucumber:{scallion_veg:0.34}, 'rice-wine':{wine:0.25}, mungbean:{mung:0.08},
  plum:{plum_concentrate:1/15}, doupi:{rice:0.16,eggs:1/30,pork_belly:0.04}, box:{takeaway_boxes:0.01}
};

// 沿用语音记账基线的中文数字、金额、量词与口语分句解析。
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
const QTY_UNITS = ['公斤', '碗', '份', '杯', '个', '斤', '两', '公斤', '盒', '箱', '桶', '提', '袋', '瓶', '壶', '把', '板', '套', '包', '根', '只', '张', '项', '单'];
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
    .replace(/(?<=[碗份杯个斤面蛋粉元块])(?=进货|买了|进了|采购)|(?<=[元块])(?=卖了)/g, '｜')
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
    `(?:每|(?<![零一二三四五六七八九十百])一)(${QTY_UNIT_PATTERN})(${NUM_CHAR_CLASS}+(?:块钱|块|元)(?:半|[0-9零〇一二两三四五六七八九](?:毛|角)?)?)`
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
  [/鱼子炸江面|鱼籽炸江面|鱼子炸酱面|鱼籽杂酱面|渔籽炸酱面|于子炸酱面|鱼子杂酱面/g, '鱼籽炸酱面'],
  [/热甘面|惹干面|热干绵/g, '热干面'],
  [/红烧牛肉绵|红少牛肉面|红烧牛腩面/g, '红烧牛肉面'],
  [/三鲜豆批|三先豆皮/g, '三鲜豆皮'],
  [/酸眉汤|酸莓汤|酸梅糖/g, '酸梅汤'],
  [/淡酒|蛋九/g, '蛋酒'],
  [/鲁蛋|炉蛋|卤旦/g, '卤蛋'],
  [/秘鲁豆干|密卤豆干|秘卤豆甘/g, '秘卤豆干'],
  [/手工简面|手工减面|手工碱绵|建面/g, '手工碱面'],
  [/鲜面调|先面条|线面条/g, '鲜面条'],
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

function matchItem(catalog, clause) {
  let longest = 0, item;
  for (const candidate of catalog) for (const alias of [candidate.name, ...candidate.aliases]) {
    if (alias.length > longest && clause.includes(alias)) { item = candidate; longest = alias.length; }
  }
  return item;
}
function allocate(group, total) {
  const sum = group.reduce((n,x)=>n+x.amountCents,0);
  let cumulative = 0, paid = 0;
  for (const entry of group) {
    cumulative += entry.amountCents;
    const subtotal = Math.round(total*cumulative/sum);
    entry.amountCents = subtotal - paid;
    entry.pricingSource = 'spoken_total';
    paid = subtotal;
  }
}
export function parseVoice(transcript, menu, date = shopDate(),options={}) {
  const raw = str(transcript,1200);
  requireThat(/^\d{4}-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().startsWith(date) && date <= shopDate(), '记账日期无效');
  const {text,corrections} = normalizeAsrNoise(raw);
  const speech=prepareSpeech(text,parseSpokenNumber,parseMoneyPhrase,str(options.previousTranscript,1200,true));
  corrections.push(...speech.corrections);
  const entries = [], alerts = [], unresolved = speech.issues;
  let channel = '堂食', intent;
  const clauses = splitUtterance(speech.text);
  for (const original of clauses) {
    const {clause,details}=speech.settlement(original);
    channel = detectChannel(clause) || channel;
    const dish = matchItem(menu.filter(d=>!d.system),clause);
    const ing = matchItem(ingredients,clause) ?? (/肉/.test(clause)&&!dish?{id:'meat',name:'肉类'}:null);
    const hint = detectIntentHint(clause);
    const unitPrice = extractUnitPrice(clause);
    const rest = unitPrice ? clause.replace(unitPrice.matched,'') : clause;
    const money = parseMoneyPhrase(rest);
    const count = extractQuantityUnit(money ? rest.replace(money.matched,'') : rest);
    const amount = money || extractTrailingBareNumber(rest,count);
    const expense = hint==='expense' || (!hint && (ing && (!dish || /斤|箱|桶|壶|板|盒/.test(count?.unit)) ||
      !dish && intent==='expense' || /煤气|液化气|电费|水费/.test(clause)));
    const type = expense ? 'expense' : 'revenue';
    if (!dish && !ing && amount && /实收|共收|合计|一共|共花|总共|收了|花了/.test(clause) && entries.at(-1)?.type===type) {
      let start = entries.length-1;
      while (entries[start-1]?.type===type) start--;
      if(start===entries.length-1&&entries[start].paidAmount!=null&&Math.round(entries[start].paidAmount*100)!==Math.round(amount.amount*100)){
        unresolved.push('该笔结算与前述单价或实付不符，请明确更正金额。');continue;
      }
      allocate(entries.slice(start),Math.round(amount.amount*100));
      continue;
    }
    intent = hint ?? type;
    const item = expense ? ing : dish;
    if(!item&&!expense&&count)unresolved.push('未识别售出菜品，请使用当前菜单名称。');
    const quantity = count?.quantity ?? (unitPrice ? 1 : 0);
    const unit = count?.unit || unitPrice?.unit || (quantity ? '份' : '笔');
    const total = amount ? amount.amount : unitPrice ? quantity*unitPrice.unitPrice :
      dish && !expense ? quantity*dish.priceCents/100 : 0;
    if (item&&!expense&&!count)unresolved.push(item.name+'缺少销量，请确认实际份数。');
    if (!total || (!item && !amount) || (!hint && !item && !expense && !/营业额|实收/.test(clause))) {
      if (count || item || amount || /[0-9一二两三四五六七八九十]/.test(clause)) unresolved.push(maskPII(clause));
      continue;
    }
    number(total,0.01,1e7,false);
    number(quantity,0,100000,false);
    entries.push({id:randomUUID(),date,source:'voice',type,itemId:item?.id ?? 'misc',
      itemName:item?.name ?? maskPII(clause).slice(0,32),quantity,qty:quantity,unit,
      amountCents:Math.round(total*100),channel:expense?'采购支出':channel,
      pricingSource:amount?'spoken_amount':unitPrice?'spoken_unit_price':'catalog_price',...details});
  }
  const scan=reconcileScans(entries,speech,options.ledger,date);
  for (const entry of entries) {
    const ing = ingredients.find(i=>i.id===entry.itemId);
    entry.amount = entry.amountCents/100;
    entry.unitPrice = entry.qty ? roundMoney(entry.amount/entry.qty) : null;
    if (entry.type!=='expense' || !ing || !entry.qty) continue;
    const ref = ing.refUnitPrice * (entry.unit==='公斤' && ing.purchaseUnit==='斤' ? 2 : 1);
    if (entry.unit!==ing.purchaseUnit && ref===ing.refUnitPrice) continue;
    const diff = roundMoney((entry.unitPrice/ref-1)*100);
    if (Math.abs(diff)>=12) alerts.push({type:'unit_price',itemId:ing.id,itemName:ing.name,
      unitPrice:entry.unitPrice,refUnitPrice:ref,changePct:diff,
      message:ing.name+'单价较参考价'+(diff>0?'上涨':'下降')+Math.abs(diff)+'%，请核对数量和单位'});
  }
  if(!entries.length&&!unresolved.length)unresolved.push('请说明卖出或采购的品名、份数和实际金额。');
  return {entries,alerts,corrections,unresolved,scan,sourceTranscript:maskPII(speech.source),normalizedTranscript:maskPII(speech.text),
    requiresConfirmation:!!(unresolved.length||alerts.length||corrections.length||scan?.verified),ledgerSummary:summary(entries)};
}
export function summary(rows) {
  let revenueCents=0,expenseCents=0;
  for (const row of rows) {
    if (row.type==='revenue') revenueCents+=row.amountCents;
    else expenseCents+=row.amountCents;
  }
  return {itemCount:rows.length,revenueCents,expenseCents,netCents:revenueCents-expenseCents,
    revenueTotal:revenueCents/100,expenseTotal:expenseCents/100,netTotal:(revenueCents-expenseCents)/100};
}
export function reports(ledger, today=shopDate()) {
  const start=shopDate(-6,Date.parse(today));
  const actual=ledger.filter(e=>!simulated(e)&&postedEntry(e)&&e.date>=start&&e.date<=today);
  return {daily:{date:today,...summary(actual.filter(e=>e.date===today))},
    weekly:{start,end:today,...summary(actual)}};
}
export function addOrderRevenue(state,order,{action='sale',items=order.items,boxQty=order.boxQty,
    amountCents=order.paidCents,costCents=order.costCents}={}) {
  const label={sale:'扫码点单',add:'加菜',refund:'退菜',payment:'清台收款'}[action];
  state.ledger.unshift({id:randomUUID(),type:'revenue',source:'order',action,date:shopDate(),
    orderDate:shopDate(0,Date.parse(order.createdAt)),
    orderId:order.id,itemName:order.tableNo+' '+label,amountCents,amount:amountCents/100,
    paymentMethod:order.paymentMethod,costCents:order.paidAt?costCents:0,
    items:items.map(({itemId,qty})=>({itemId,qty})),boxQty});
}
const factors = {sunny:[1.06,1.03,1.15],cloudy:[1,1,1],rainy:[0.88,1.12,0.76],cold:[0.98,1.28,0.6],hot:[1.02,0.72,1.48]};
export function setWeather(state,b) {
  if(b.weather!==undefined)state.weather=oneOf(b.weather,Object.keys(factors));
  if(b.isWeekend!==undefined)state.isWeekend=oneOf(b.isWeekend,[true,false]);
  if(b.resetOverrides===true)state.overrides={};
  for(const key of ['overrides','inventory']){
    if(b[key]===undefined)continue;
    const patch=b[key];
    requireThat(patch && typeof patch==='object' && !Array.isArray(patch),'请按清单填写备料和库存');
    const next={...state[key]};
    for (const [id,n] of Object.entries(patch)) {
      const ing=ingredients.find(i=>i.id===id);
      requireThat(ing,'原料编号无效');
      if(n===null){delete next[id];continue;}
      number(n,0,100000,false);
      if(key==='inventory')requireThat(ing.purchaseUnit==='斤'?Number.isInteger(n*10):Number.isInteger(n),
        ing.name+'请按'+ing.purchaseUnit+'填写可用库存');
      next[id]=n;
    }
    state[key]=next;
  }
}

// 数量按原单日冲减，收入按实收日另算。清台付款、作废、未知菜品不增加有效历史日。
export function forecast(state,today=shopDate()) {
  const tomorrow=shopDate(1,Date.parse(today)),start=shopDate(-30,Date.parse(today));
  const weekend=state.isWeekend??[0,6].includes(new Date(tomorrow).getUTCDay());
  const weather=state.weather;
  const ids=new Set(state.menu.map(d=>d.id));
  const actual=new Map(),demo=new Map(),live=new Map(),voice=new Map();
  function add(row,id,n) {
    if(ids.has(id)&&Number.isFinite(n))row.set(id,(row.get(id)||0)+n);
  }
  for(const e of state.ledger){
    const date=e.orderDate??e.date;
    if(e.type!=='revenue'||date<start||date>today||!postedEntry(e)||e.quantityVerified===false||e.action==='payment')continue;
    let row;
    if(date===today) {
      if(simulated(e))continue;
      row=e.source==='order'?live:voice;
    }else{
      const series=simulated(e)?demo:actual;
      if(!series.has(date))series.set(date,new Map());
      row=series.get(date);
    }
    for(const item of e.items??[e])add(row,item.itemId,signedValue(e,item.qty??item.quantity));
    add(row,'box',signedValue(e,e.boxQty));
  }
  const active=days=>[...days.values()].filter(day=>[...day].some(([id,n])=>id!=='box'&&n>0));
  const real=active(actual);
  const history=real.length?real:active(demo);
  const historyDays=history.length;
  const historySource=real.length?'actual':historyDays?'demo':'none';
  const historyNotice=historyDays?(real.length?'实际销量':'模拟底账')+'共 '+historyDays+' 个销售日'+
    (historyDays<7?'，历史偏少。':'。'):'没有已结束的销售日，仅按今日已确认销量估算。';
  const dishes=state.menu.map(d=>{
    const sum=history.reduce((n,row)=>n+Math.max(0,row.get(d.id)||0),0);
    const ordered=Math.max(0,live.get(d.id)||0),spoken=Math.max(0,voice.get(d.id)||0);
    const weatherFactor=factors[weather][d.id==='mungbean'||d.id==='plum'?2:d.soup?1:0];
    // 当日未收档，不用半日销量拉低真实均值。没有已结销售日时单列模拟参考或只用今日量。
    const avg=historyDays?sum/historyDays:0;
    const baseline=real.length?Math.max(avg,(sum+ordered+spoken)/(historyDays+1)):
      avg+(ordered+spoken)/Math.max(1,historyDays);
    const expected=roundMoney(baseline*weatherFactor*(weekend?1.16:1));
    return {itemId:d.id,name:d.name,dailyAvg:roundMoney(avg),live:ordered,voice:spoken,weatherFactor,expected};
  });
  const items=ingredients.map(ing=>{
    const uses=dishes.filter(d=>bom[d.itemId]?.[ing.id]);
    const raw=uses.reduce((n,d)=>n+bom[d.itemId][ing.id]*d.expected,0);
    const scale=ing.purchaseUnit==='斤'?10:1;
    const override=state.overrides?.[ing.id];
    const availableQty=state.inventory?.[ing.id]??null;
    const suggestedQty=Math.ceil(Math.max(0,raw-(availableQty??0))*scale-1e-8)/scale||0;
    const qty=override??suggestedQty;
    const todayQty=uses.reduce((n,d)=>n+d.live+d.voice,0);
    const reason=uses.map(d=>d.name+' 日均'+d.dailyAvg+'、扫码'+d.live+'、语音'+d.voice+'、天气×'+d.weatherFactor).join('；')+
      (weekend?'，周末×1.16':'，工作日')+'，需求'+roundMoney(raw)+ing.purchaseUnit+
      (availableQty==null?'，可用库存未填':'，扣库存'+availableQty+ing.purchaseUnit)+
      (override!==undefined?'，店主指定'+qty:'，按规格补'+suggestedQty)+ing.purchaseUnit;
    return {id:ing.id,ingredientId:ing.id,name:ing.name,unit:ing.purchaseUnit,purchaseUnit:ing.purchaseUnit,
      qty,suggestedQty,purchaseQty:qty,manual:override!==undefined,availableQty,requiredQty:roundMoney(raw),
      todayQty,estimatedCost:roundMoney(qty*ing.refUnitPrice),reason};
  });
  const sold=dishes.filter(d=>d.itemId!=='box');
  const unmapped=sold.filter(d=>d.expected>0&&!bom[d.itemId]).map(d=>d.name);
  return {date:tomorrow,weather,isWeekend:weekend,historyDays,historySource,historyNotice,unmapped,dishes,items,
    liveOrderQty:sold.reduce((n,d)=>n+d.live,0),voiceQty:sold.reduce((n,d)=>n+d.voice,0),
    estimatedCost:roundMoney(items.reduce((n,i)=>n+i.estimatedCost,0))};
}
