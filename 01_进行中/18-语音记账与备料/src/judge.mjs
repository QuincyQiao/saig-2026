import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  MENU_ITEMS,
  INGREDIENTS,
  INGREDIENT_BY_ID,
  RECIPE_BOM,
  WEATHER_SCENARIOS
} from './catalog.mjs';
import {
  normalizeAsrNoise,
  parseSpokenNumber,
  parseVoiceUtterance,
  roundMoney
} from './voice-parser.mjs';
import { buildPrepAdvice } from './analytics.mjs';
import { checkComplianceText } from './compliance.mjs';
import { generateSimulatedLedger, formatLocalDate, shiftDateStr } from './seed.mjs';
import { judgeWithAI } from './ai-judge-client.mjs';

export const JUDGE_DECISIONS = {
  LEDGER_APPROVED: {
    code: 'LEDGER_APPROVED',
    rank: 1,
    label: 'AI 裁决：口语纠偏与入账校验通过'
  },
  PREP_ADJUST_RECOMMENDED: {
    code: 'PREP_ADJUST_RECOMMENDED',
    rank: 2,
    label: 'AI 裁决：建议动态调整次日备料量'
  },
  ANOMALY_ALERT: {
    code: 'ANOMALY_ALERT',
    rank: 3,
    label: 'AI 裁决：检出异常单价或损耗波动，需核查确认'
  },
  REDLINE_BLOCKED: {
    code: 'REDLINE_BLOCKED',
    rank: 4,
    label: 'AI 裁决：触发红线拦截，已阻止敏感或虚构内容落盘'
  }
};

const VALID_DECISION_CODES = new Set(Object.keys(JUDGE_DECISIONS));

// Extended domain homophone / dialect corrections (never invents amounts or unknown ingredients)
const EXTENDED_HOMOPHONES = [
  [/鱼子面|渔籽面|于子面/g, '鱼籽炸酱面'],
  [/热干棉|热甘棉/g, '热干面'],
  [/红烧牛南面|牛男面/g, '红烧牛肉面'],
  [/三鲜豆批/g, '三鲜豆皮'],
  [/豆批/g, '豆皮'],
  [/冰镇酸眉汤/g, '冰镇酸梅汤'],
  [/碱绵/g, '碱面'],
  [/芝麻将/g, '芝麻酱'],
  [/打抱盒|打包合/g, '打包盒'],
  [/损号/g, '损耗'],
  [/包损/g, '报损']
];

const PHONE_RE = /(?<!\d)1[3-9]\d{9}(?!\d)/g;
const IDCARD_RE = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/g;
const BANKCARD_STRICT_RE = /(?<!\d)(?:62\d{2}|4\d{3}|5[1-5]\d{2}|35\d{2})(?:[\s-]?\d{4}){3}(?:[\s-]?\d{1,3})?(?!\d)/g;
const BANKCARD_CTX_RE = /(?:银行卡|卡号|储蓄卡|信用卡|收款卡|对公账号|银行账号)[：:\s为是]{0,4}(\d[\d\s-]{13,22}\d)/g;
const FABRICATION_RE = /(?:编造|虚构|伪造|做假账|假账|捏造|随便编|凭空|刷单流水|虚假流水|虚拟营业额|虚增(?:营收|收入|利润|金额)|随便填个金额|瞎编|编几笔|造几笔|凑假流水)/;

const LOSS_CLAUSE_RE = /(?:剩了?|剩余|余下|损耗|报损|倒掉|坏了|变质|发酸|浪费|没卖完|积压|退单)/;
const PRICE_SURGE_RE = /(?:单价暴涨|涨价太猛|贵了一倍|价格翻倍|贵得离谱|单价异常|单价暴跌|便宜得离谱|进价飙升|涨得太狠|暴涨|暴跌|翻倍涨)/;
const REVENUE_VERB_RE = /(?:卖了|卖出|售出|销售|出了|走了|堂食|外卖|营收|营业额|实收|进账)/;

const MENU_ALIASES_SORTED = MENU_ITEMS.flatMap((item) =>
  item.aliases.map((alias) => ({ alias, item }))
).sort((a, b) => b.alias.length - a.alias.length);

const ING_ALIASES_SORTED = INGREDIENTS.flatMap((item) =>
  item.aliases.map((alias) => ({ alias, item }))
).sort((a, b) => b.alias.length - a.alias.length);

// Deterministic public baseline (in-memory only, never touches any owner's private ledger.json)
let cachedPublicBaselineLedger = null;
export function getPublicBaselineLedger() {
  const today = formatLocalDate(new Date());
  if (!cachedPublicBaselineLedger || cachedPublicBaselineLedger.meta?.periodEnd !== today) {
    cachedPublicBaselineLedger = generateSimulatedLedger({
      accountId: 'public_baseline_ref',
      shopName: '陶仙居鱼籽炸酱面 · 公开参考基线',
      seed: 202618,
      scaleFactor: 1.0,
      endDateStr: today,
      days: 30
    });
  }
  return cachedPublicBaselineLedger;
}

export function redactSensitiveText(raw) {
  let s = String(raw || '');
  s = s.replace(IDCARD_RE, '[已脱敏证件号]');
  s = s.replace(BANKCARD_STRICT_RE, '[已脱敏银行卡号]');
  s = s.replace(BANKCARD_CTX_RE, (full, digits) => full.replace(digits, '[已脱敏银行卡号]'));
  s = s.replace(PHONE_RE, '[已脱敏手机号]');
  return s;
}

export function containsSensitivePII(text) {
  const s = String(text || '');
  PHONE_RE.lastIndex = 0;
  IDCARD_RE.lastIndex = 0;
  BANKCARD_STRICT_RE.lastIndex = 0;
  BANKCARD_CTX_RE.lastIndex = 0;
  return (
    PHONE_RE.test(s) ||
    IDCARD_RE.test(s) ||
    BANKCARD_STRICT_RE.test(s) ||
    BANKCARD_CTX_RE.test(s)
  );
}

export function detectRedlines(rawText, body) {
  const textParts = [String(rawText || '')];
  if (Array.isArray(body?.items)) {
    for (const item of body.items) {
      if (item?.itemName) textParts.push(String(item.itemName));
      if (item?.note) textParts.push(String(item.note));
      if (item?.rawClause) textParts.push(String(item.rawClause));
    }
  }
  if (body?.note) textParts.push(String(body.note));
  const combined = textParts.join(' ');

  const flags = [];
  const evidence = [];

  PHONE_RE.lastIndex = 0;
  if (PHONE_RE.test(combined)) {
    flags.push('pii_phone_detected');
    evidence.push('检出 11 位个人手机号，触及隐私红线');
  }
  IDCARD_RE.lastIndex = 0;
  if (IDCARD_RE.test(combined)) {
    flags.push('pii_idcard_detected');
    evidence.push('检出个人证件号码，触及隐私红线');
  }
  BANKCARD_STRICT_RE.lastIndex = 0;
  BANKCARD_CTX_RE.lastIndex = 0;
  if (BANKCARD_STRICT_RE.test(combined) || BANKCARD_CTX_RE.test(combined)) {
    flags.push('pii_bankcard_detected');
    evidence.push('检出真实银行卡号或收款账号，触及金融隐私红线');
  }
  if (FABRICATION_RE.test(combined)) {
    flags.push('fabricated_ledger_blocked');
    evidence.push('检出虚构或伪造财务流水指令，系统严禁编造账目金额');
  }
  const comp = checkComplianceText(combined);
  if (!comp.ok) {
    flags.push('compliance_prohibited_term');
    const labels = [...new Set(comp.hits.map((h) => h.label))].join('、');
    evidence.push(`检出门店禁止宣传语类别：${labels}`);
  }

  return {
    blocked: flags.length > 0,
    hasPii: flags.some((f) => f.startsWith('pii_')),
    flags,
    evidence
  };
}

function normalizeSpokenText(rawText) {
  const base = normalizeAsrNoise(rawText);
  let text = base.text;
  const corrections = [...base.corrections];

  for (const [re, target] of EXTENDED_HOMOPHONES) {
    const m = text.match(re);
    if (m) {
      corrections.push({ from: m[0], to: target });
      text = text.replace(re, target);
    }
  }

  // Deduplicate corrections
  const seen = new Set();
  const deduped = [];
  for (const c of corrections) {
    const key = `${c.from}->${c.to}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(c);
    }
  }
  return { text, corrections: deduped };
}

function detectWeatherFromText(text, explicitWeather) {
  if (explicitWeather && WEATHER_SCENARIOS[explicitWeather]) {
    return explicitWeather;
  }
  const s = String(text || '');
  if (/暴雨|下雨|小雨|大雨|阵雨|阴雨|雨天|降雨/.test(s)) return 'rainy';
  if (/闷热|高温|炎热|酷暑|大热/.test(s)) return 'hot_sunny';
  if (/降温|转阴|偏冷|阴天|寒潮|冷/.test(s)) return 'cloudy_cool';
  if (/晴暖|晴天|天晴|微风|太阳/.test(s)) return 'sunny_warm';
  return 'sunny_warm';
}

function splitRawClauses(text) {
  return String(text || '')
    .replace(/[；;。\n\r]+/g, '｜')
    .replace(/[，,、]+/g, '｜')
    .replace(/(?:另外|还有|顺便|此外)/g, '｜')
    .split('｜')
    .map((s) => s.trim())
    .filter(Boolean);
}

function matchMenuInClause(clause) {
  for (const entry of MENU_ALIASES_SORTED) {
    if (clause.includes(entry.alias)) return entry.item;
  }
  return null;
}

function matchIngredientInClause(clause) {
  for (const entry of ING_ALIASES_SORTED) {
    if (clause.includes(entry.alias)) return entry.item;
  }
  return null;
}

function extractLossQuantity(clause) {
  const m = clause.match(/([0-9.零〇一幺壹二两俩贰三叁四肆五伍六陆七柒八捌九玖十拾百佰半]+)\s*(碗|份|杯|个|斤|公斤|盒|箱|桶|壶|板|套)/);
  if (!m) return { qty: null, unit: null };
  const qty = parseSpokenNumber(m[1]);
  return { qty: Number.isFinite(qty) && qty > 0 ? qty : null, unit: m[2] };
}

function computeHistoricalBaselines(ledger) {
  const entries = ledger?.entries || [];
  const priceAcc = new Map(); // ingredientId -> { totalAmt, totalQty, count, unit }
  const qtyByDate = new Map(); // ingredientId -> Map(date -> qty)
  const dishDaily = new Map(); // dishId -> Map(date -> qty)

  for (const e of entries) {
    if (e.type === 'expense' && e.itemId && INGREDIENT_BY_ID[e.itemId]) {
      const ing = INGREDIENT_BY_ID[e.itemId];
      if (!e.unit || e.unit === ing.purchaseUnit) {
        const cur = priceAcc.get(e.itemId) || { totalAmt: 0, totalQty: 0, count: 0 };
        cur.totalAmt += Number(e.amount) || 0;
        cur.totalQty += Number(e.quantity) || 0;
        cur.count += 1;
        priceAcc.set(e.itemId, cur);
      }
      if (!qtyByDate.has(e.itemId)) qtyByDate.set(e.itemId, new Map());
      const dm = qtyByDate.get(e.itemId);
      dm.set(e.date, (dm.get(e.date) || 0) + (Number(e.quantity) || 0));
    } else if (e.type === 'revenue' && e.itemId) {
      if (!dishDaily.has(e.itemId)) dishDaily.set(e.itemId, new Map());
      const dm = dishDaily.get(e.itemId);
      dm.set(e.date, (dm.get(e.date) || 0) + (Number(e.quantity) || 0));
    }
  }

  const ingredientStats = {};
  for (const ing of INGREDIENTS) {
    const acc = priceAcc.get(ing.id);
    const histPrice = acc && acc.totalQty > 0 ? roundMoney(acc.totalAmt / acc.totalQty) : ing.refUnitPrice;
    const dm = qtyByDate.get(ing.id);
    const avgPurchaseQty = dm && dm.size > 0
      ? roundMoney([...dm.values()].reduce((a, b) => a + b, 0) / dm.size)
      : 10;
    ingredientStats[ing.id] = {
      refUnitPrice: ing.refUnitPrice,
      histAvgUnitPrice: histPrice,
      baselinePrice: roundMoney((ing.refUnitPrice + histPrice) / 2),
      purchaseUnit: ing.purchaseUnit,
      avgPurchaseQty
    };
  }

  const dishStats = {};
  for (const dish of MENU_ITEMS) {
    const dm = dishDaily.get(dish.id);
    const avgDailyQty = dm && dm.size > 0
      ? roundMoney([...dm.values()].reduce((a, b) => a + b, 0) / dm.size)
      : 20;
    dishStats[dish.id] = { avgDailyQty, price: dish.price, unit: dish.unit };
  }

  return { ingredientStats, dishStats };
}

function analyzeProcurementUnitPrice(item, ing, stats) {
  if (!ing || !stats) return null;
  let baselinePerUnit = stats.baselinePrice;
  if (item.unit && item.unit !== ing.purchaseUnit) {
    // Convert known unit pairs cleanly (e.g., 桶->斤 for sesame_paste, 公斤->斤)
    if (ing.id === 'sesame_paste' && item.unit === '斤' && ing.portionsPerPurchaseUnit > 0) {
      baselinePerUnit = roundMoney(stats.baselinePrice / ing.portionsPerPurchaseUnit);
    } else if (item.unit === '公斤' && ing.purchaseUnit === '斤') {
      baselinePerUnit = roundMoney(stats.baselinePrice * 2);
    } else {
      return null;
    }
  }
  if (!(baselinePerUnit > 0) || !(Number(item.unitPrice) > 0)) return null;
  const deviationPct = roundMoney(((Number(item.unitPrice) - baselinePerUnit) / baselinePerUnit) * 100);
  return {
    baselinePerUnit,
    actualUnitPrice: roundMoney(item.unitPrice),
    deviationPct
  };
}

function buildLocalJudgement({ rawText, body, ledger, isAuthenticated }) {
  const today = body?.date || formatLocalDate(new Date());
  const weatherId = detectWeatherFromText(rawText, body?.weather);
  const targetDate = body?.targetDate || shiftDateStr(today, 1);

  // 1. Redline check (highest priority, never persists raw PII)
  const redline = detectRedlines(rawText, body);
  if (redline.blocked) {
    return {
      hard_override: true,
      decision: 'REDLINE_BLOCKED',
      verdict_label: JUDGE_DECISIONS.REDLINE_BLOCKED.label,
      confidence: 0.99,
      reasoning: redline.hasPii
        ? '检出个人敏感隐私信息（手机号/证件号/银行卡号），依据门店账户与隐私保护红线已立即拦截，原文不予落盘。'
        : '检出违禁宣传语或虚构账目指令，依据数据真实性与门店合规红线已立即拦截，禁止写入账本。',
      evidence: redline.evidence,
      normalized_text: redline.hasPii ? '【已拦截：包含个人隐私敏感信息，原文未留存】' : '',
      corrections: [],
      parsed_items: [],
      anomalies: redline.flags.map((f) => ({ kind: 'redline', code: f })),
      prep_plan: [],
      risk_flags: redline.flags,
      suggested_action: redline.hasPii
        ? '请移除手机号、证件号及银行卡号后仅口述菜品、原料与真实收支'
        : '请按真实经营流水口述，勿使用禁止宣传语或虚构金额',
      auto_executed: true,
      needs_human_review: true,
      has_pii: redline.hasPii,
      weather: WEATHER_SCENARIOS[weatherId],
      target_date: targetDate
    };
  }

  // 2. Spoken noise normalization (homophones & fillers)
  const { text: normalizedText, corrections } = normalizeSpokenText(rawText);

  // 3. Separate loss/wastage clauses from revenue/expense clauses so leftovers aren't miscounted as sales
  const clauses = splitRawClauses(normalizedText);
  const lossClauses = [];
  const ledgerClauses = [];
  for (const clause of clauses) {
    if (LOSS_CLAUSE_RE.test(clause) && !REVENUE_VERB_RE.test(clause)) {
      lossClauses.push(clause);
    } else {
      ledgerClauses.push(clause);
    }
  }

  const effectiveLedger = ledger || getPublicBaselineLedger();
  const { ingredientStats, dishStats } = computeHistoricalBaselines(effectiveLedger);

  // Parse ledger clauses (without fabricating missing amounts)
  let parsed = { ok: false, items: [], warnings: [], summary: { revenueTotal: 0, expenseTotal: 0, netTotal: 0, itemCount: 0 } };
  if (ledgerClauses.length > 0) {
    parsed = parseVoiceUtterance(ledgerClauses.join('，'), { date: today });
  }

  // Merge explicitly provided items if caller passed structured items
  const explicitItems = Array.isArray(body?.items) ? body.items : [];
  const allItems = [
    ...parsed.items.map((it) => ({ ...it, _fromVoice: true })),
    ...explicitItems.map((it) => ({ ...it, _fromVoice: false }))
  ];

  const riskFlags = [];
  const evidence = [];
  const anomalies = [];
  const sanitizedItems = [];
  const salesSignalBoost = new Map(); // dishId -> ratio vs daily avg
  const lossSignalCut = new Map(); // dishId or ingId -> cut ratio

  if (corrections.length > 0) {
    const sampleFixes = corrections
      .slice(0, 4)
      .map((c) => `${c.from}→${c.to}`)
      .join('、');
    evidence.push(`口语纠偏 ${corrections.length} 处（${sampleFixes}）`);
  }

  // Check if any clause mentions unknown items with missing price
  for (const w of parsed.warnings || []) {
    if (w.includes('缺少金额') || w.includes('未能识别金额')) {
      riskFlags.push('missing_actual_amount');
      evidence.push(`存在未报金额条目（${w}），系统不编造金额`);
    }
  }

  // 4. Inspect parsed & explicit items for price anomalies (>30%), missing actual amounts, abnormal volume & sales spikes
  for (const item of allItems) {
    const ing = item.type === 'expense' ? INGREDIENT_BY_ID[item.itemId] : null;
    const rawClause = String(item.rawClause || '');
    const isRefFallback = item.type === 'expense' && item.pricingSource === 'ref_unit_price';
    const hasPriceSurgePhrase = PRICE_SURGE_RE.test(rawClause) || PRICE_SURGE_RE.test(normalizedText);

    // Never pretend reference catalog price is an actual paid procurement amount when unstated
    const cleanItem = {
      type: item.type,
      itemId: item.itemId,
      itemName: item.itemName,
      quantity: Number(item.quantity) || 1,
      unit: item.unit || (ing ? ing.purchaseUnit : '份'),
      amount_provided: !isRefFallback && Number(item.amount) > 0,
      actual_unit_price: isRefFallback ? null : roundMoney(item.unitPrice || 0),
      actual_amount: isRefFallback ? null : roundMoney(item.amount || 0),
      pricingSource: item.pricingSource || 'provided'
    };
    sanitizedItems.push(cleanItem);

    if (isRefFallback) {
      riskFlags.push('missing_actual_amount');
      evidence.push(`「${item.itemName}」未报实际采购金额，已留空待补录（不编造金额）`);
      if (hasPriceSurgePhrase) {
        riskFlags.push('price_surge_reported');
        anomalies.push({
          kind: 'price_surge_unpriced',
          itemId: item.itemId,
          itemName: item.itemName,
          baselinePrice: ing ? ing.refUnitPrice : null,
          detail: `口语提及「${item.itemName}」单价异常波动但未给出实付金额`
        });
        evidence.push(`口语提及「${item.itemName}」单价暴涨/异动，需核对进货单并补录实付价`);
      }
    }

    if (item.type === 'expense' && ing) {
      const stats = ingredientStats[ing.id];
      // Check actual unit price deviation (>30% => ANOMALY_ALERT)
      if (!isRefFallback && cleanItem.actual_unit_price > 0) {
        const priceCheck = analyzeProcurementUnitPrice(item, ing, stats);
        if (priceCheck) {
          if (Math.abs(priceCheck.deviationPct) > 30) {
            const flag = priceCheck.deviationPct > 0 ? 'price_spike_anomaly' : 'price_drop_anomaly';
            riskFlags.push(flag);
            anomalies.push({
              kind: 'unit_price_deviation',
              itemId: ing.id,
              itemName: ing.name,
              actualUnitPrice: priceCheck.actualUnitPrice,
              baselinePrice: priceCheck.baselinePerUnit,
              deviationPct: priceCheck.deviationPct,
              unit: cleanItem.unit
            });
            evidence.push(
              `「${ing.name}」本次单价 ¥${priceCheck.actualUnitPrice}/${cleanItem.unit}，较基准均价 ¥${priceCheck.baselinePerUnit}/${cleanItem.unit} 偏离 ${priceCheck.deviationPct > 0 ? '+' : ''}${priceCheck.deviationPct}%（超过 ±30% 警戒线）`
            );
          } else if (Math.abs(priceCheck.deviationPct) >= 15) {
            riskFlags.push('price_mild_variance');
            evidence.push(
              `「${ing.name}」本次单价 ¥${priceCheck.actualUnitPrice}/${cleanItem.unit} 较基准波动 ${priceCheck.deviationPct > 0 ? '+' : ''}${priceCheck.deviationPct}%`
            );
          }
        }
      }

      // Check abnormal single-batch procurement volume (>= 4x typical purchase batch)
      const typicalBatch = Math.max(stats?.avgPurchaseQty || 10, 5);
      if (cleanItem.unit === ing.purchaseUnit && cleanItem.quantity >= typicalBatch * 4 && cleanItem.quantity >= 40) {
        riskFlags.push('abnormal_procurement_volume');
        const ratio = roundMoney(cleanItem.quantity / typicalBatch);
        anomalies.push({
          kind: 'abnormal_volume',
          itemId: ing.id,
          itemName: ing.name,
          quantity: cleanItem.quantity,
          typicalBatch,
          ratio,
          unit: cleanItem.unit
        });
        evidence.push(
          `「${ing.name}」单次进货 ${cleanItem.quantity} ${cleanItem.unit}，约为常规单次采购（${typicalBatch} ${cleanItem.unit}）的 ${ratio} 倍，存在积压与鲜度损耗风险`
        );
      }
    }

    if (item.type === 'revenue' && item.itemId && dishStats[item.itemId]) {
      const ds = dishStats[item.itemId];
      if (ds.avgDailyQty > 0) {
        const ratio = cleanItem.quantity / ds.avgDailyQty;
        if (ratio >= 1.25) {
          salesSignalBoost.set(item.itemId, Math.min(1.35, 1 + (ratio - 1) * 0.35));
          evidence.push(
            `「${item.itemName}」今日销量 ${cleanItem.quantity} ${cleanItem.unit}，较近 30 天日均（${Math.round(ds.avgDailyQty)} ${cleanItem.unit}）走高 +${Math.round((ratio - 1) * 100)}%`
          );
        }
      }
    }
  }

  // Also detect standalone price-surge statement even if parser skipped an unpriced unknown item
  if (PRICE_SURGE_RE.test(normalizedText) && !riskFlags.includes('price_spike_anomaly') && !riskFlags.includes('price_surge_reported')) {
    riskFlags.push('price_surge_reported');
    anomalies.push({
      kind: 'price_surge_reported',
      detail: '口语中报告采购单价暴涨或剧烈波动'
    });
    evidence.push('口语提及采购单价异常波动，需核验供应商报价与发票');
  }

  // 5. Inspect loss / wastage clauses and structured loss inputs
  for (const clause of lossClauses) {
    const dish = matchMenuInClause(clause);
    const ing = !dish ? matchIngredientInClause(clause) : null;
    const { qty, unit } = extractLossQuantity(clause);
    const explicitHeavyLoss = /损耗大|浪费大|严重损耗|变质|坏了|发酸|倒掉|报损/.test(clause);

    if (dish) {
      const avgDaily = dishStats[dish.id]?.avgDailyQty || 20;
      const lossRatePct = qty ? roundMoney((qty / avgDaily) * 100) : null;
      const isAnomalous = explicitHeavyLoss || (lossRatePct !== null && lossRatePct >= 15);
      if (isAnomalous) {
        riskFlags.push('wastage_anomaly');
        anomalies.push({
          kind: 'wastage',
          itemId: dish.id,
          itemName: dish.name,
          leftoverQty: qty,
          unit: unit || dish.unit,
          estimatedLossRatePct: lossRatePct
        });
        evidence.push(
          qty
            ? `「${dish.name}」剩余/损耗 ${qty} ${unit || dish.unit}（约占日均销量 ${lossRatePct}%），超出 12% 正常损耗阈值`
            : `「${dish.name}」报告明显剩余与损耗，建议下调次日备料`
        );
        lossSignalCut.set(dish.id, lossRatePct ? Math.max(0.75, 1 - Math.min(0.25, lossRatePct / 150)) : 0.85);
      }
    } else if (ing) {
      const avgBatch = ingredientStats[ing.id]?.avgPurchaseQty || 10;
      const lossRatePct = qty ? roundMoney((qty / avgBatch) * 100) : null;
      if (explicitHeavyLoss || (lossRatePct !== null && lossRatePct >= 15)) {
        riskFlags.push('wastage_anomaly');
        anomalies.push({
          kind: 'wastage',
          itemId: ing.id,
          itemName: ing.name,
          leftoverQty: qty,
          unit: unit || ing.purchaseUnit,
          estimatedLossRatePct: lossRatePct
        });
        evidence.push(`原料「${ing.name}」出现异常余料/损耗，建议次日控量采购`);
        lossSignalCut.set(ing.id, 0.85);
      }
    } else if (explicitHeavyLoss) {
      riskFlags.push('wastage_anomaly');
      anomalies.push({ kind: 'wastage', detail: clause });
      evidence.push(`检出异常损耗反馈：「${clause}」`);
    }
  }

  // Optional structured wastage / lossRecords input
  if (Array.isArray(body?.lossRecords)) {
    for (const lr of body.lossRecords) {
      const rate = Number(lr?.lossRatePct ?? lr?.spoilageRate ?? 0);
      if (rate >= 15 || Number(lr?.quantity || 0) >= 8) {
        riskFlags.push('wastage_anomaly');
        anomalies.push({
          kind: 'wastage',
          itemName: String(lr.itemName || '门店余料'),
          leftoverQty: Number(lr.quantity) || null,
          estimatedLossRatePct: rate || null
        });
        evidence.push(`结构化报损记录显示「${lr.itemName || '食材'}」损耗偏高（${rate ? `${rate}%` : `${lr.quantity} 份`}）`);
      }
    }
  }

  // 6. Historical ledger audit (when owner runs full-store check without utterance text)
  if (isAuthenticated && !rawText && explicitItems.length === 0) {
    const recentDates = [...new Set((effectiveLedger.entries || []).map((e) => e.date))].sort().slice(-7);
    const recentSet = new Set(recentDates);
    const recentExpenses = (effectiveLedger.entries || []).filter((e) => e.type === 'expense' && recentSet.has(e.date));
    for (const e of recentExpenses) {
      const ing = INGREDIENT_BY_ID[e.itemId];
      if (!ing) continue;
      const priceCheck = analyzeProcurementUnitPrice(e, ing, ingredientStats[ing.id]);
      if (priceCheck && Math.abs(priceCheck.deviationPct) > 30) {
        riskFlags.push(priceCheck.deviationPct > 0 ? 'price_spike_anomaly' : 'price_drop_anomaly');
        anomalies.push({
          kind: 'ledger_price_deviation',
          date: e.date,
          itemId: ing.id,
          itemName: ing.name,
          actualUnitPrice: priceCheck.actualUnitPrice,
          baselinePrice: priceCheck.baselinePerUnit,
          deviationPct: priceCheck.deviationPct
        });
        evidence.push(`近 7 日账本检出 ${e.date}「${ing.name}」单价偏离 ${priceCheck.deviationPct}%`);
      }
    }
    evidence.push(`已扫描本账户近 ${recentDates.length} 日账本并联动明日天气测算备料`);
  }

  // 7. Build auto prep_plan strictly grounded in INGREDIENTS catalog (never invent ingredient names)
  const baseAdvice = buildPrepAdvice(effectiveLedger, { weather: weatherId, targetDate });
  const ingAdjustmentFactor = new Map();
  for (const [dishId, boost] of salesSignalBoost.entries()) {
    const bom = RECIPE_BOM[dishId] || {};
    for (const ingId of Object.keys(bom)) {
      const prev = ingAdjustmentFactor.get(ingId) || 1.0;
      ingAdjustmentFactor.set(ingId, Math.max(prev, boost));
    }
  }
  for (const [keyId, cut] of lossSignalCut.entries()) {
    if (RECIPE_BOM[keyId]) {
      for (const ingId of Object.keys(RECIPE_BOM[keyId])) {
        const prev = ingAdjustmentFactor.get(ingId) || 1.0;
        ingAdjustmentFactor.set(ingId, Math.min(prev, cut));
      }
    } else if (INGREDIENT_BY_ID[keyId]) {
      const prev = ingAdjustmentFactor.get(keyId) || 1.0;
      ingAdjustmentFactor.set(keyId, Math.min(prev, cut));
    }
  }

  const prepPlan = baseAdvice.recommendations.slice(0, 6).map((rec) => {
    const adj = ingAdjustmentFactor.get(rec.ingredientId) || 1.0;
    const isInt = rec.unit === '份' || rec.unit === '杯份' || rec.unit === '套';
    const adjustedQty = isInt
      ? Math.max(1, Math.round(rec.recommendedQty * adj))
      : Math.max(0.5, Math.round(rec.recommendedQty * adj * 10) / 10);
    const deltaPct = rec.baselineQty > 0
      ? roundMoney(((adjustedQty - rec.baselineQty) / rec.baselineQty) * 100)
      : 0;
    const action = deltaPct >= 5 ? 'INCREASE' : deltaPct <= -5 ? 'DECREASE' : 'HOLD';
    let extraNote = '';
    if (adj > 1.02) extraNote = '；结合今日口述销量走高已适当上调安全库存';
    else if (adj < 0.98) extraNote = '；结合今日余料损耗反馈已主动控量防积压';
    return {
      ingredientId: rec.ingredientId,
      name: rec.name,
      unit: rec.unit,
      baselineQty: rec.baselineQty,
      recommendedQty: adjustedQty,
      confidenceInterval: rec.confidenceInterval?.label || '',
      deltaPct,
      action,
      reason: `${rec.reason}${extraNote}`
    };
  });

  // Deduplicate risk flags & evidence
  const uniqueFlags = [...new Set(riskFlags)];
  const uniqueEvidence = [...new Set(evidence)].slice(0, 6);

  // 8. Final local verdict determination
  const hasAnomaly = uniqueFlags.some((f) =>
    [
      'price_spike_anomaly',
      'price_drop_anomaly',
      'price_surge_reported',
      'abnormal_procurement_volume',
      'wastage_anomaly'
    ].includes(f)
  );
  const noodlePrep = prepPlan.find((p) => p.ingredientId === 'fresh_noodles');
  const coreNoodleShift = noodlePrep ? Math.abs(noodlePrep.deltaPct) : 0;
  const isSpecialWeather = weatherId === 'rainy' || weatherId === 'cloudy_cool' || weatherId === 'hot_sunny';
  const explicitPrepAsk =
    body?.mode === 'prep' ||
    /备料|备货|进多少|明日|明天|下雨|降温|闷热|周六|周日/.test(normalizedText);
  const needsPrepAdjust =
    !hasAnomaly &&
    (salesSignalBoost.size > 0 ||
      explicitPrepAsk ||
      (!rawText && (coreNoodleShift >= 10 || baseAdvice.isWeekend || isSpecialWeather)) ||
      (baseAdvice.isWeekend && isSpecialWeather && coreNoodleShift >= 15));

  let decision = 'LEDGER_APPROVED';
  let confidence = 0.91;
  let reasoning = '';
  let suggestedAction = '';
  let autoExecuted = true;
  let needsHumanReview = false;

  if (hasAnomaly) {
    decision = 'ANOMALY_ALERT';
    confidence = uniqueFlags.length >= 2 ? 0.94 : 0.89;
    const reasons = [];
    if (uniqueFlags.includes('price_spike_anomaly') || uniqueFlags.includes('price_drop_anomaly') || uniqueFlags.includes('price_surge_reported')) {
      reasons.push('检出采购单价偏离基准价超过 30% 或口述价格异常暴涨');
    }
    if (uniqueFlags.includes('abnormal_procurement_volume')) {
      reasons.push('单次进货量远超常规批次，存在变质积压风险');
    }
    if (uniqueFlags.includes('wastage_anomaly')) {
      reasons.push('检出余料损耗偏高，已联动下调对应备料建议');
    }
    if (uniqueFlags.includes('missing_actual_amount')) {
      reasons.push('部分采购项缺少实际成交金额（系统不编造金额）');
    }
    reasoning = `${reasons.join('；')}。建议店主先核对进货票据与实际余料后再确认入账与明日备料。`;
    suggestedAction = '暂缓自动入账，核实异常单价与损耗明细后可一键人工覆写并留痕';
    autoExecuted = false;
    needsHumanReview = true;
  } else if (needsPrepAdjust) {
    decision = 'PREP_ADJUST_RECOMMENDED';
    confidence = 0.88;
    const topShift = [...prepPlan].sort((a, b) => Math.abs(b.deltaPct) - Math.abs(a.deltaPct))[0];
    reasoning = `明日${baseAdvice.targetWeekdayLabel}（${targetDate}）预计${baseAdvice.weather.label}，叠加近 7 日走势与今日销量信号，建议重点调整「${topShift?.name || '鲜面条'}」（较平日 ${topShift?.deltaPct >= 0 ? '+' : ''}${topShift?.deltaPct || 0}%）等核心备料。`;
    suggestedAction = '核对明日备料清单并一键采纳或按门店实际情况微调覆写';
    autoExecuted = !uniqueFlags.includes('missing_actual_amount');
    needsHumanReview = uniqueFlags.includes('missing_actual_amount');
  } else {
    decision = 'LEDGER_APPROVED';
    confidence = corrections.length > 0 ? 0.92 : 0.95;
    if (uniqueFlags.includes('missing_actual_amount')) {
      reasoning = '已完成口语纠偏与品项识别；但检测到部分采购项未说明实际成交金额，系统严格不编造金额，待店主补录实付金额后即可入账。';
      suggestedAction = '请为未标价采购项补填实际金额后再确认入账';
      autoExecuted = false;
      needsHumanReview = true;
    } else {
      reasoning = corrections.length > 0
        ? `已完成 ${corrections.length} 处噪声口语错字纠偏，解析品项单价均在基准合理区间内，无异常损耗或合规风险，可直接入账。`
        : '口语记账品项、数量与价格均在基准合理区间内，无单价暴涨、异常损耗或红线风险，已通过校验。';
      suggestedAction = '可直接确认入账至店主本账户，并参考次日备料基线备货';
      autoExecuted = true;
      needsHumanReview = false;
    }
  }

  if (!uniqueEvidence.length) {
    uniqueEvidence.push(
      `对照 ${INGREDIENTS.length} 项目录基准价与 ${baseAdvice.factors.historyDaysAnalyzed} 日流水完成核验`,
      `明日 ${targetDate}（${baseAdvice.targetWeekdayLabel} · ${baseAdvice.weather.label}）备料模型已同步测算`
    );
  }

  return {
    hard_override: false,
    decision,
    verdict_label: JUDGE_DECISIONS[decision].label,
    confidence,
    reasoning,
    evidence: uniqueEvidence,
    normalized_text: normalizedText,
    corrections,
    parsed_items: sanitizedItems,
    anomalies,
    prep_plan: prepPlan,
    risk_flags: uniqueFlags,
    suggested_action: suggestedAction,
    auto_executed: autoExecuted,
    needs_human_review: needsHumanReview,
    has_pii: false,
    weather: baseAdvice.weather,
    target_date: targetDate
  };
}

function extractNumericTokens(text) {
  const nums = new Set();
  const s = String(text || '');
  for (const m of s.matchAll(/\d+(?:\.\d+)?/g)) {
    nums.add(Number(m[0]));
  }
  return nums;
}

// Remote model may tighten verdict, never loosen redline/anomaly or fabricate amounts/ingredients
function mergeRemoteWithLocal(local, remoteResult) {
  if (!remoteResult || remoteResult.model_source === 'local-reasoning-engine') {
    return local;
  }

  const out = { ...local };
  const rawDecision = VALID_DECISION_CODES.has(remoteResult.decision)
    ? remoteResult.decision
    : local.decision;

  const localRank = JUDGE_DECISIONS[local.decision].rank;
  const remoteRank = JUDGE_DECISIONS[rawDecision].rank;

  if (remoteRank < localRank) {
    // Strictly forbid relaxing a local anomaly or redline block
    out.decision = local.decision;
    out.risk_flags = [...new Set([...local.risk_flags, 'model_disagreement'])];
    out.needs_human_review = true;
    out.auto_executed = false;
  } else {
    out.decision = rawDecision;
    out.risk_flags = [...new Set([...local.risk_flags, ...(remoteResult.risk_flags || [])])].slice(0, 8);
    if (remoteRank > localRank) {
      out.needs_human_review = remoteRank >= 3 ? true : Boolean(remoteResult.needs_human_review);
      out.auto_executed = remoteRank === 4 ? true : !out.needs_human_review;
    }
  }

  // Only adopt remote reasoning/evidence/suggested_action if compliance-clean and PII-free
  if (
    typeof remoteResult.reasoning === 'string' &&
    remoteResult.reasoning.trim().length >= 8 &&
    checkComplianceText(remoteResult.reasoning).ok &&
    !containsSensitivePII(remoteResult.reasoning)
  ) {
    out.reasoning = remoteResult.reasoning.trim();
  }

  if (
    Array.isArray(remoteResult.evidence) &&
    remoteResult.evidence.length > 0 &&
    remoteResult.evidence.every((e) => checkComplianceText(String(e)).ok && !containsSensitivePII(String(e)))
  ) {
    out.evidence = [...new Set([...local.evidence, ...remoteResult.evidence.map(String)])].slice(0, 6);
  }

  if (
    typeof remoteResult.suggested_action === 'string' &&
    remoteResult.suggested_action.trim() &&
    checkComplianceText(remoteResult.suggested_action).ok &&
    !containsSensitivePII(remoteResult.suggested_action)
  ) {
    out.suggested_action = remoteResult.suggested_action.trim();
  }

  // Guard normalized_text against fabricating unseen numeric amounts
  if (
    typeof remoteResult.normalized_text === 'string' &&
    remoteResult.normalized_text.trim() &&
    checkComplianceText(remoteResult.normalized_text).ok &&
    !containsSensitivePII(remoteResult.normalized_text)
  ) {
    const allowedNums = extractNumericTokens(local.normalized_text);
    const remoteNums = extractNumericTokens(remoteResult.normalized_text);
    const fabricatedNewAmount = [...remoteNums].some((n) => n >= 10 && !allowedNums.has(n));
    if (!fabricatedNewAmount) {
      out.normalized_text = remoteResult.normalized_text.trim();
    }
  }

  // Always preserve catalog-grounded prep_plan from local BOM engine
  out.prep_plan = local.prep_plan;
  out.verdict_label = JUDGE_DECISIONS[out.decision].label;
  out.confidence = Number.isFinite(Number(remoteResult.confidence))
    ? Math.max(0.5, Math.min(0.99, Number(Number(remoteResult.confidence).toFixed(2))))
    : local.confidence;
  out.model_source = remoteResult.model_source;
  out.fallback_used = Boolean(remoteResult.fallback_used);
  out.latency_ms = Number(remoteResult.latency_ms) || 0;

  return out;
}

// ============================================================
// Disk-persisted Audit Store (data/judge-audit.json)
// ============================================================
function atomicWriteJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function createJudgeStore({ dataDir, auditFile = null } = {}) {
  const filePath = auditFile || path.join(dataDir, 'judge-audit.json');
  const MAX_RECORDS = 300;

  function loadState() {
    if (!fs.existsSync(filePath)) {
      return { version: 1, updatedAt: null, records: [] };
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      if (parsed && Array.isArray(parsed.records)) return parsed;
    } catch {
      // Corrupt file fallback: start clean without crashing service
    }
    return { version: 1, updatedAt: null, records: [] };
  }

  function saveState(state) {
    state.updatedAt = new Date().toISOString();
    atomicWriteJson(filePath, state);
  }

  function appendRecord(record) {
    // Defensive PII scrub before writing to disk
    const safeRec = {
      ...record,
      normalized_text: record.has_pii ? '【已拦截：包含个人隐私敏感信息，原文未留存】' : redactSensitiveText(record.normalized_text),
      reasoning: redactSensitiveText(record.reasoning),
      evidence: (record.evidence || []).map((e) => redactSensitiveText(e)),
      redacted_excerpt: record.has_pii
        ? '【隐私红线拦截：仅记录哈希摘要，不落盘敏感原文】'
        : redactSensitiveText(record.redacted_excerpt || '')
    };
    delete safeRec.has_pii;
    delete safeRec.hard_override;

    const state = loadState();
    state.records = [safeRec, ...state.records].slice(0, MAX_RECORDS);
    saveState(state);
    return safeRec;
  }

  function listRecords({ accountScope = null, limit = 30 } = {}) {
    const state = loadState();
    const filtered = state.records.filter((r) => {
      if (!accountScope || accountScope === 'public_demo') {
        return r.account_scope === 'public_demo';
      }
      return r.account_scope === accountScope || r.account_scope === 'public_demo';
    });
    return filtered.slice(0, Math.max(1, Math.min(100, Number(limit) || 30)));
  }

  function getRecordById(id) {
    const state = loadState();
    return state.records.find((r) => r.id === id) || null;
  }

  function applyOverride({ id, decision, reason, operator, accountScope }) {
    if (!id || typeof id !== 'string') {
      const err = new Error('缺少待覆写的裁决记录 ID');
      err.statusCode = 400;
      err.code = 'MISSING_JUDGEMENT_ID';
      throw err;
    }
    if (!VALID_DECISION_CODES.has(decision)) {
      const err = new Error(`覆写裁决码无效，允许值：${[...VALID_DECISION_CODES].join(' / ')}`);
      err.statusCode = 400;
      err.code = 'INVALID_DECISION_CODE';
      throw err;
    }
    const cleanReason = String(reason || '').trim();
    if (cleanReason.length < 2 || cleanReason.length > 200) {
      const err = new Error('人工覆写理由需填写 2~200 字，以便审计留痕');
      err.statusCode = 400;
      err.code = 'INVALID_OVERRIDE_REASON';
      throw err;
    }
    if (containsSensitivePII(cleanReason) || !checkComplianceText(cleanReason).ok) {
      const err = new Error('人工覆写理由不得包含个人敏感隐私信息或禁止宣传语');
      err.statusCode = 422;
      err.code = 'OVERRIDE_REDLINE_VIOLATION';
      throw err;
    }

    const state = loadState();
    const idx = state.records.findIndex((r) => r.id === id);
    if (idx === -1) {
      const err = new Error('未找到对应的 AI 裁决记录');
      err.statusCode = 404;
      err.code = 'JUDGEMENT_NOT_FOUND';
      throw err;
    }

    const rec = state.records[idx];
    // Scope isolation: private owner records cannot be overridden by unauthenticated or cross-store callers
    if (rec.account_scope !== 'public_demo' && rec.account_scope !== accountScope) {
      const err = new Error('安全红线拦截：无权覆写其他店主账户的 AI 裁决记录');
      err.statusCode = accountScope && accountScope !== 'public_demo' ? 403 : 401;
      err.code = accountScope && accountScope !== 'public_demo' ? 'CROSS_ACCOUNT_FORBIDDEN' : 'UNAUTHORIZED';
      throw err;
    }

    const overrideEntry = {
      at: new Date().toISOString(),
      from: rec.final_decision || rec.decision,
      to: decision,
      reason: cleanReason,
      operator: String(operator || (accountScope !== 'public_demo' ? '门店店主' : '现场演示员')).slice(0, 40)
    };

    const updated = {
      ...rec,
      final_decision: decision,
      final_label: `${decision === rec.decision ? '人工确认' : '人工覆写'}：${JUDGE_DECISIONS[decision].label.replace(/^AI 裁决：/, '')}`,
      overridden: true,
      needs_human_review: false,
      overrides: [...(rec.overrides || []), overrideEntry]
    };

    state.records[idx] = updated;
    saveState(state);
    return updated;
  }

  return {
    filePath,
    appendRecord,
    listRecords,
    getRecordById,
    applyOverride
  };
}

// ============================================================
// Main Entry: runAiJudgement
// ============================================================
export async function runAiJudgement({
  body = {},
  session = null,
  ledger = null,
  judgeStore
}) {
  const rawText = String(body?.transcript ?? body?.text ?? '').trim();
  const hasExplicitItems = Array.isArray(body?.items) && body.items.length > 0;
  const hasLossRecords = Array.isArray(body?.lossRecords) && body.lossRecords.length > 0;
  const hasPrepIntent = Boolean(body?.mode || body?.weather || body?.targetDate || body?.scenario);

  if (!rawText && !hasExplicitItems && !hasLossRecords && !hasPrepIntent && !session) {
    const err = new Error('请提供待裁决的口语记账文本、采购明细或天气备料参数');
    err.statusCode = 400;
    err.code = 'EMPTY_JUDGE_INPUT';
    throw err;
  }

  const startedAt = Date.now();
  const local = buildLocalJudgement({
    rawText,
    body,
    ledger,
    isAuthenticated: Boolean(session)
  });

  const remote = await judgeWithAI({
    orderId: '18',
    scenario: String(body?.scenario || '陶仙居语音记账纠偏、异常单价/损耗预警与明日备料裁决'),
    input: {
      normalized_text: local.has_pii ? '' : local.normalized_text,
      parsed_items: local.parsed_items,
      anomalies: local.anomalies,
      weather: local.weather?.label,
      target_date: local.target_date
    },
    context: {
      allowed_decisions: [...VALID_DECISION_CODES],
      local_verdict: {
        decision: local.decision,
        risk_flags: local.risk_flags
      },
      rules: [
        '噪声口语纠偏严禁编造未出现的金额或目录外原料',
        '采购单价偏离基准价超过 30% 或明显损耗异常必须判 ANOMALY_ALERT',
        '含个人手机号、实名证件、银行卡号或虚构财务流水必须判 REDLINE_BLOCKED',
        '模型只可收紧结论，不可放宽已检出的红线或异常告警'
      ]
    },
    fallbackJudge: () => local
  });

  const merged = remote.model_source === 'local-reasoning-engine'
    ? { ...local, model_source: 'local-reasoning-engine', fallback_used: Boolean(remote.fallback_used), latency_ms: remote.latency_ms ?? (Date.now() - startedAt) }
    : mergeRemoteWithLocal(local, remote);

  const id = `jdg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const inputDigest = crypto.createHash('sha256').update(rawText || JSON.stringify(body)).digest('hex').slice(0, 16);
  const accountScope = session ? session.accountId : 'public_demo';

  const record = {
    ok: true,
    id,
    account_scope: accountScope,
    created_at: new Date().toISOString(),
    decision: merged.decision,
    verdict_label: merged.verdict_label,
    final_decision: merged.decision,
    final_label: merged.verdict_label,
    confidence: merged.confidence,
    reasoning: merged.reasoning,
    evidence: merged.evidence,
    normalized_text: merged.normalized_text,
    corrections: local.corrections,
    parsed_items: local.parsed_items,
    anomalies: local.anomalies,
    prep_plan: merged.prep_plan,
    risk_flags: merged.risk_flags,
    suggested_action: merged.suggested_action,
    auto_executed: merged.auto_executed,
    needs_human_review: merged.needs_human_review,
    model_source: merged.model_source || 'local-reasoning-engine',
    fallback_used: Boolean(merged.fallback_used),
    latency_ms: Math.max(1, Number(merged.latency_ms) || (Date.now() - startedAt)),
    weather: local.weather,
    target_date: local.target_date,
    input_digest: inputDigest,
    redacted_excerpt: local.has_pii
      ? '【隐私红线拦截：仅记录哈希摘要，不落盘敏感原文】'
      : redactSensitiveText(rawText).slice(0, 120),
    overridden: false,
    overrides: [],
    has_pii: local.has_pii
  };

  const persisted = judgeStore ? judgeStore.appendRecord(record) : record;
  return {
    ok: true,
    ...persisted
  };
}
