// 18-语音记账与备料：共享 AI 网关业务推理封装（直连 POST /work/18 -> deepseek-flash，离线平滑回退本地引擎）
import { callWorkAI, isWorkAiAvailable } from './saig-work-ai.mjs';
import { MENU_ITEMS, INGREDIENTS, MENU_BY_ID, INGREDIENT_BY_ID } from './catalog.mjs';
import { checkComplianceText, checkCompliancePayload } from './compliance.mjs';
import { parseVoiceUtterance, roundMoney } from './voice-parser.mjs';

const VALID_CHANNELS = new Set(['堂食', '外卖', '采购支出']);

function systemCopy(value) {
  return /(?:deep\s*seek|gemini|gpt[-_ .\d]*|astra|qwen|kimi|\bglm\b|chatgpt|claude|openai|doubao|模型(?:名称|代号|编号)|推理引擎|\b[A-Z]+(?:_[A-Z0-9]+)+\b|\b[0-9a-f]{48,}\b|sha[- ]?256|\b\d+(?:\.\d+)?\s*ms\b|\d+\s*毫秒)/iu.test(String(value || '').normalize('NFKC'));
}

function sanitizeAiLedgerItems(rawItems, targetDate, rawTranscript) {
  if (!Array.isArray(rawItems) || !rawItems.length) return [];
  const out = [];
  for (const row of rawItems.slice(0, 20)) {
    if (!row || typeof row !== 'object') continue;
    const type = row.type === 'expense' ? 'expense' : row.type === 'revenue' ? 'revenue' : null;
    if (!type) continue;

    const rawId = String(row.itemId || '').trim();
    const menuMatch = type === 'revenue' ? MENU_BY_ID[rawId] : null;
    const ingMatch = type === 'expense' ? INGREDIENT_BY_ID[rawId] : null;

    let quantity = Number(row.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) quantity = 1;
    quantity = roundMoney(quantity);

    let unitPrice = Number(row.unitPrice);
    let amount = Number(row.amount);

    if ((!Number.isFinite(amount) || amount <= 0) && Number.isFinite(unitPrice) && unitPrice > 0) {
      amount = roundMoney(quantity * unitPrice);
    }
    if ((!Number.isFinite(amount) || amount <= 0) && menuMatch) {
      unitPrice = menuMatch.price;
      amount = roundMoney(quantity * unitPrice);
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) continue;
    amount = roundMoney(amount);

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      unitPrice = roundMoney(amount / quantity);
    } else {
      unitPrice = roundMoney(unitPrice);
    }

    const itemName = String(
      row.itemName || (menuMatch ? menuMatch.name : ingMatch ? ingMatch.name : '')
    ).trim().slice(0, 24);
    if (!itemName) continue;

    const category = String(
      row.category ||
      (menuMatch ? menuMatch.category : ingMatch ? ingMatch.category : type === 'revenue' ? '其他餐品' : '其他采购')
    ).trim().slice(0, 16);

    const unit = String(
      row.unit ||
      (menuMatch ? menuMatch.unit : ingMatch ? ingMatch.purchaseUnit : type === 'revenue' ? '份' : '项')
    ).trim().slice(0, 8);

    let channel = String(row.channel || '').trim();
    if (type === 'expense') {
      channel = '采购支出';
    } else if (!VALID_CHANNELS.has(channel) || channel === '采购支出') {
      channel = '堂食';
    }

    const pricingSource = [
      'spoken_amount',
      'spoken_unit_price',
      'spoken_actual_total',
      'spoken_group_settlement',
      'catalog_price',
      'ref_unit_price'
    ].includes(row.pricingSource)
      ? row.pricingSource
      : 'spoken_amount';

    const note = String(row.note || (type === 'expense' ? 'AI语音记账采购' : 'AI语音记账')).trim().slice(0, 32);
    const rawClause = String(row.rawClause || rawTranscript).trim().slice(0, 80);

    out.push({
      type,
      itemId: menuMatch ? menuMatch.id : ingMatch ? ingMatch.id : type === 'revenue' ? 'custom_dish' : 'custom_procurement',
      itemName,
      category,
      channel,
      quantity,
      unit,
      unitPrice,
      amount,
      pricingSource,
      confidence: menuMatch || ingMatch ? 0.96 : 0.9,
      rawClause,
      date: targetDate,
      note
    });
  }
  return out;
}

function summarizeItems(items) {
  const revenueCents = items
    .filter((i) => i.type === 'revenue')
    .reduce((acc, i) => acc + Math.round(i.amount * 100), 0);
  const expenseCents = items
    .filter((i) => i.type === 'expense')
    .reduce((acc, i) => acc + Math.round(i.amount * 100), 0);
  return {
    revenueTotal: revenueCents / 100,
    expenseTotal: expenseCents / 100,
    netTotal: (revenueCents - expenseCents) / 100,
    itemCount: items.length
  };
}

/**
 * 语音/口语记账解析：优先调用 POST /work/18 做错别字/方言谐音纠偏与复合多笔账结构化拆解，
 * 离线或校验未通过时平滑回退本地 parseVoiceUtterance。
 */
export async function parseVoiceWithWorkAI(rawTranscript, { date, env = process.env } = {}) {
  const transcript = String(rawTranscript || '').trim();
  // 先跑本地解析（内含 422 合规红线硬拦截，确保违规文本绝不外发大模型）
  const local = parseVoiceUtterance(transcript, { date });
  local.requiresConfirmation=Boolean(local.warnings?.length || local.items?.some(i=>i.pricingSource==='ref_unit_price') ||
    /大概|差不多|好像|十几|几十|将近|估计|多[杯份斤碗]|左右/.test(transcript));
  if (!transcript || !isWorkAiAvailable(env)) {
    return { ...local, aiMode: 'local-fallback', aiModel: 'local-fallback' };
  }

  const targetDate = local.date || date || new Date().toISOString().slice(0, 10);
  const schema = {
    normalizedTranscript: '纠偏后的清晰中文记账原句（修正错别字、方言谐音和口语口癖，忠实保留所有真实数字与渠道，绝不编造金额）',
    corrections: [{ from: '原始错词', to: '纠偏词' }],
    items: [
      {
        type: 'revenue 或 expense',
        itemId: '匹配 menu.id 或 ingredients.id，未匹配用 custom_dish 或 custom_procurement',
        itemName: '标准菜名或原料名',
        category: '分类名',
        channel: '堂食 / 外卖 / 采购支出',
        quantity: '数量数字',
        unit: '单位（碗/份/杯/斤/箱等）',
        unitPrice: '单价数字（若只说总价则按总价除数量算，若营收未提价格用菜单标准价）',
        amount: '该笔总金额数字（保留真实数字绝不编造）',
        pricingSource: 'spoken_amount / spoken_unit_price / catalog_price / ref_unit_price',
        note: '时段或简短备注'
      }
    ],
    warnings: ['若某笔缺少金额或有歧义的温和提醒']
  };

  const res = await callWorkAI('18', {
    action: 'voice_parse',
    input: { transcript, date: targetDate },
    context: {
      menu: MENU_ITEMS.map(({ id, name, category, unit, price }) => ({ id, name, category, unit, price })),
      ingredients: INGREDIENTS.map(({ id, name, category, purchaseUnit, refUnitPrice }) => ({
        id, name, category, purchaseUnit, refUnitPrice
      }))
    },
    schema,
    timeoutMs: Number(env.SAIG_AI_WORK_TIMEOUT_MS || 18000),
    env
  });

  if (!res.ok || !res.data || typeof res.data !== 'object') {
    return { ...local, aiMode: 'local-fallback', aiModel: 'local-fallback', fallbackReason: res.reason || 'work-ai-failed' };
  }

  if (!checkCompliancePayload(res.data).ok || [res.data.normalizedTranscript, res.data.warnings,
    ...(Array.isArray(res.data.items) ? res.data.items.map(i=>[i?.itemName,i?.note,i?.unit,i?.category]) : [])
  ].some(systemCopy)) {
    return { ...local, aiMode: 'local-fallback', aiModel: 'local-fallback', fallbackReason: 'compliance-guard' };
  }

  const d = res.data;
  const aiModel = res.model || 'deepseek-flash';
  const normalizedTranscript =
    typeof d.normalizedTranscript === 'string' && d.normalizedTranscript.trim()
      ? d.normalizedTranscript.trim().slice(0, 400)
      : local.normalizedTranscript;

  const aiItems = sanitizeAiLedgerItems(d.items, targetDate, transcript);

  // 若大模型给的 normalizedTranscript 经本地二次解析更完整，或模型未直接拆出合法 items，则借助纠偏文本补充
  let chosenItems = aiItems;
  if (!chosenItems.length && normalizedTranscript && normalizedTranscript !== transcript) {
    try {
      const reparsed = parseVoiceUtterance(normalizedTranscript, { date: targetDate });
      if (reparsed.ok && reparsed.items.length >= local.items.length) {
        chosenItems = reparsed.items;
      }
    } catch {
      // ignore compliance/parse failure on reparsed text
    }
  }

  if (!chosenItems.length) {
    return { ...local, aiMode: 'local-fallback', aiModel: 'local-fallback', fallbackReason: 'empty-ai-items' };
  }

  const aiCorrections = Array.isArray(d.corrections)
    ? d.corrections
        .filter((c) => c && typeof c === 'object' && String(c.from || '').trim() && String(c.to || '').trim())
        .slice(0, 12)
        .map((c) => ({ from: String(c.from).trim().slice(0, 24), to: String(c.to).trim().slice(0, 24) }))
    : [];

  const mergedCorrections = [...local.corrections];
  for (const c of aiCorrections) {
    if (!mergedCorrections.some((x) => x.from === c.from && x.to === c.to)) {
      mergedCorrections.push(c);
    }
  }

  const aiWarnings = Array.isArray(d.warnings)
    ? d.warnings.map((w) => String(w || '').trim()).filter(Boolean).slice(0, 6)
    : [];

  const result = {
    ok: true,
    transcript,
    normalizedTranscript,
    corrections: mergedCorrections,
    date: targetDate,
    items: chosenItems,
    // A remote correction that changes any financial fact is a proposal for the owner, never an automatic booking.
    requiresConfirmation: Boolean(local.requiresConfirmation || aiWarnings.length || chosenItems.length!==local.items.length ||
      chosenItems.some((i,n)=>{
        const prev=local.items[n];
        return !prev || ['itemId','amount','type','quantity','channel'].some(k=>prev[k]!==i[k]);
      })),
    summary: summarizeItems(chosenItems),
    warnings: aiWarnings,
    aiNormalized: true,
    aiMode: aiModel,
    aiModel
  };

  if (!checkCompliancePayload(result).ok) {
    return { ...local, aiMode: 'local-fallback', aiModel: 'local-fallback', fallbackReason: 'compliance-post-check' };
  }
  return result;
}

function formatUpdatedPurchaseHint(ingredientId, qty, fallbackHint) {
  const n = Number(qty || 0);
  if (ingredientId === 'fresh_noodles') return `约 ${Math.ceil(n / 3)} 斤鲜碱面`;
  if (ingredientId === 'fish_roe_sauce') return `约 ${Math.ceil(n / 20)} 盒鱼籽酱`;
  if (ingredientId === 'pork_belly') return `约 ${n} 斤五花肉`;
  if (ingredientId === 'sesame_paste') return `约 ${n} 斤纯芝麻酱`;
  if (ingredientId === 'beef_brisket') return `约 ${n} 斤牛腩`;
  if (ingredientId === 'plum_concentrate') return `约 ${Math.max(1, Math.ceil(n / 15))} 壶原浆`;
  if (ingredientId === 'scallion_veg') return `约 ${n} 斤配菜`;
  if (ingredientId === 'takeaway_boxes') return `约 ${(n / 100).toFixed(1)} 箱打包盒`;
  return fallbackHint || '';
}

function summarizeRecentProcurement(ledger) {
  const entries = Array.isArray(ledger?.entries) ? ledger.entries : [];
  const dates = [...new Set(entries.map((e) => e.date))].sort().slice(-3);
  const dateSet = new Set(dates);
  const byIng = new Map();
  for (const e of entries) {
    if (e.type !== 'expense' || !dateSet.has(e.date)) continue;
    const key = e.itemId || e.itemName;
    const cur = byIng.get(key) || { ingredientId: e.itemId, name: e.itemName, recent3dQty: 0, unit: e.unit };
    cur.recent3dQty = roundMoney(cur.recent3dQty + (Number(e.quantity) || 0));
    byIng.set(key, cur);
  }
  return [...byIng.values()].slice(0, 12);
}

/**
 * 次日备料建议增强：优先调用 POST /work/18，结合当前销量趋势、天气情景与近期采购库存
 * 动态生成具体可执行的备料调整方案；离线或校验不通过平滑回退本地测算结果。
 */
export async function enhancePrepAdviceWithWorkAI(localAdvice, ledger, { inventory = null, env = process.env } = {}) {
  if (!localAdvice || localAdvice.factors?.historyDaysAnalyzed===0 || !isWorkAiAvailable(env)) {
    return { ...localAdvice, aiMode: 'local-fallback', aiModel: 'local-fallback' };
  }

  const schema = {
    headline: '不超过140字的明日整体备料与采购核心建议，给出清晰执行方向',
    actionPlan: ['具体可执行的备料/采购/后厨动作，3到5条，每条不超过60字'],
    adjustments: [
      {
        ingredientId: '必须来自 baselineRecommendations 中的 ingredientId',
        recommendedQty: '调整后的建议备料数量（正数，围绕基线合理浮动）',
        reason: '结合近7日销量走势、明日天气与库存储备的动态备料理由（不超过100字）'
      }
    ]
  };

  const res = await callWorkAI('18', {
    action: 'prep_advice',
    input: {
      targetDate: localAdvice.targetDate,
      targetWeekdayLabel: localAdvice.targetWeekdayLabel,
      weather: {
        id: localAdvice.weather?.id,
        label: localAdvice.weather?.label,
        tempRange: localAdvice.weather?.tempRange,
        summary: localAdvice.weather?.summary
      },
      inventory: inventory && typeof inventory === 'object' ? inventory : null
    },
    context: {
      factors: localAdvice.factors,
      dishForecasts: (localAdvice.dishForecasts || []).map(({ itemId, itemName, weekdayBaseline, recent7Avg, projectedQty, deltaVsWeekdayPct }) => ({
        itemId, itemName, weekdayBaseline, recent7Avg, projectedQty, deltaVsWeekdayPct
      })),
      recentProcurement: summarizeRecentProcurement(ledger),
      baselineRecommendations: (localAdvice.recommendations || []).map(({ ingredientId, name, unit, baselineQty, recommendedQty, deltaVsWeekdayPct }) => ({
        ingredientId, name, unit, baselineQty, recommendedQty, deltaVsWeekdayPct
      }))
    },
    schema,
    timeoutMs: Number(env.SAIG_AI_WORK_TIMEOUT_MS || 18000),
    env
  });

  if (!res.ok || !res.data || typeof res.data !== 'object') {
    return { ...localAdvice, aiMode: 'local-fallback', aiModel: 'local-fallback', fallbackReason: res.reason || 'work-ai-failed' };
  }
  if (!checkCompliancePayload(res.data).ok || [res.data.headline, res.data.actionPlan,
    ...(Array.isArray(res.data.adjustments) ? res.data.adjustments.map(a=>a?.reason) : [])
  ].some(systemCopy)) {
    return { ...localAdvice, aiMode: 'local-fallback', aiModel: 'local-fallback', fallbackReason: 'compliance-guard' };
  }

  const d = res.data;
  const aiModel = res.model || 'deepseek-flash';
  const adjMap = new Map();
  if (Array.isArray(d.adjustments)) {
    for (const row of d.adjustments) {
      if (!row || typeof row !== 'object') continue;
      const id = String(row.ingredientId || '').trim();
      if (!id) continue;
      adjMap.set(id, row);
    }
  }

  const nextRecommendations = (localAdvice.recommendations || []).map((rec) => {
    const adj = adjMap.get(rec.ingredientId);
    if (!adj) return rec;
    const isIntUnit = ['份', '杯份', '套'].includes(rec.unit);
    const roundDec = (v) => (isIntUnit ? Math.round(v) : Math.round(v * 10) / 10);

    let nextQty = rec.recommendedQty;
    const candidateQty = Number(adj.recommendedQty);
    if (
      Number.isFinite(candidateQty) &&
      candidateQty >= Math.max(1, rec.recommendedQty * 0.5) &&
      candidateQty <= rec.recommendedQty * 1.8
    ) {
      nextQty = roundDec(candidateQty);
    }
    const lowQty = roundDec(nextQty * 0.92);
    const highQty = roundDec(nextQty * 1.08);
    const deltaPct = rec.baselineQty > 0 ? roundMoney(((nextQty - rec.baselineQty) / rec.baselineQty) * 100) : 0;
    const reason = typeof adj.reason === 'string' && adj.reason.trim() && checkComplianceText(adj.reason).ok
      ? adj.reason.trim().slice(0, 140)
      : rec.reason;

    return {
      ...rec,
      recommendedQty: nextQty,
      confidenceInterval: {
        low: lowQty,
        high: highQty,
        label: `${lowQty} ~ ${highQty} ${rec.unit}`
      },
      deltaVsWeekdayPct: deltaPct,
      purchaseHint: formatUpdatedPurchaseHint(rec.ingredientId, nextQty, rec.purchaseHint),
      reason
    };
  });

  const headline = typeof d.headline === 'string' && d.headline.trim() && checkComplianceText(d.headline).ok
    ? d.headline.trim().slice(0, 200)
    : localAdvice.headline;

  const actionPlan = Array.isArray(d.actionPlan)
    ? d.actionPlan
        .map((x) => String(x || '').trim().slice(0, 90))
        .filter((x) => x && checkComplianceText(x).ok)
        .slice(0, 6)
    : [];

  return {
    ...localAdvice,
    headline,
    actionPlan,
    recommendations: nextRecommendations,
    aiMode: aiModel,
    aiModel
  };
}
