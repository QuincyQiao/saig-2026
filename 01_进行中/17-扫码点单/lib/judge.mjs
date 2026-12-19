// 陶仙居 #17 AI 配餐与忌口约束裁决引擎：
// 1) 复合口语（人数/预算/忌口过敏/辣度/打包堂食）约束求解与套餐配比校验（人均合理性、荤素汤主食平衡、价格严格回溯菜单）
// 2) 忌口/过敏原零违背强检（含忌口蛋等 0 违背，命中直接判 CONSTRAINT_VIOLATION 并给出合规替换）
// 3) 广告法极限词/功效词红线拦截（REDLINE_BLOCKED）
// 4) 线上经 SAIG_AI_SOCKET 调 deepseek-flash（只可收紧不可放宽）；离线/单测回退本地多因子引擎，裁决与人工覆写持久化落盘。

import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { judgeWithAI } from './ai-judge-client.mjs';
import { parseQuestion } from './assistant.mjs';
import { quote, formatPrice, yuanToCents, BOX_ID } from './pricing.mjs';
import { sanitizeCopy, scanDeep } from './redline.mjs';
import { getItemAllergens, findItemDietaryConflicts, hasDietaryConflict, allergenLabel } from './dietary.mjs';
import { writeState } from './storage.mjs';
import { HttpError } from './menu.mjs';

const MAIN_CATS = new Set(['noodle', 'wonton']);
const VEG_OR_BEAN_IDS = new Set(['tofu', 'lotus', 'cucumber', 'mungbean']);

export const JUDGE_DECISIONS = {
  COMBO_APPROVED: '合规套餐通过',
  CONSTRAINT_VIOLATION: '忌口/约束冲突，已切换合规替代',
  OVER_BUDGET_ADJUST: '超预算/配比失衡，已调整方案',
  REDLINE_BLOCKED: '命中广告法极限词/功效词红线拦截',
};

const ALLOWED_DECISIONS = new Set(Object.keys(JUDGE_DECISIONS));
const SEVERITY = {
  COMBO_APPROVED: 1,
  OVER_BUDGET_ADJUST: 2,
  CONSTRAINT_VIOLATION: 3,
  REDLINE_BLOCKED: 4,
};

const r2 = (n) => Math.round(n * 100) / 100;

export class JudgementStore {
  constructor({ stateFile = null, persist = false, maxItems = 200 } = {}) {
    this.stateFile = stateFile;
    this.persist = persist && !!stateFile;
    this.maxItems = maxItems;
    this.judgements = [];
    if (this.persist && fs.existsSync(stateFile)) {
      const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
      if (!Array.isArray(parsed?.judgements)) throw new Error('裁决台账存档损坏，请检查后重启');
      this.judgements = parsed.judgements;
    }
  }

  #commit(list) {
    const trimmed = list.slice(0, this.maxItems);
    if (this.persist) writeState(this.stateFile, { judgements: trimmed });
    this.judgements = trimmed;
  }

  record(entry) {
    const item = structuredClone(entry);
    this.#commit([item, ...this.judgements]);
    return structuredClone(item);
  }

  get(id) {
    const hit = this.judgements.find((j) => j.id === id);
    return hit ? structuredClone(hit) : null;
  }

  list(limit = 50) {
    const n = Math.max(1, Math.min(200, Number(limit) || 50));
    return structuredClone(this.judgements.slice(0, n));
  }

  get count() {
    return this.judgements.length;
  }

  override(id, { decision, reason = '', note = '', operator = '', by = '' } = {}) {
    const idx = this.judgements.findIndex((j) => j.id === id);
    if (idx < 0) throw new HttpError(404, 'NOT_FOUND', '未找到对应的 AI 裁决记录');
    const target = structuredClone(this.judgements[idx]);

    const nextDecision = String(decision || '').trim();
    if (!ALLOWED_DECISIONS.has(nextDecision)) {
      throw new HttpError(400, 'BAD_DECISION', '人工覆写结论必须是有效裁决码（COMBO_APPROVED / CONSTRAINT_VIOLATION / OVER_BUDGET_ADJUST / REDLINE_BLOCKED）');
    }

    const cleanReason = String(reason || note || '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 120);
    if (!cleanReason) throw new HttpError(400, 'EMPTY_REASON', '请填写人工覆写原因以便留痕审计');
    const redReason = sanitizeCopy(cleanReason);
    if (!redReason.ok) throw new HttpError(422, 'REDLINE', `覆写原因未通过红线检查：${redReason.message}`, { hits: redReason.hits });

    const cleanOp = String(operator || by || '值班店长').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 24) || '值班店长';
    const redOp = sanitizeCopy(cleanOp);
    if (!redOp.ok) throw new HttpError(422, 'REDLINE', `操作人名称未通过红线检查：${redOp.message}`, { hits: redOp.hits });

    const record = {
      previousDecision: target.decision,
      decision: nextDecision,
      reason: cleanReason,
      operator: cleanOp,
      at: Date.now(),
    };
    target.original_decision ??= target.decision;
    target.decision = nextDecision;
    target.verdict_label = `人工覆写：${JUDGE_DECISIONS[nextDecision]}`;
    target.needs_human_review = false;
    target.overridden = true;
    target.override = record;
    target.override_history = [...(target.override_history ?? []), record];

    const nextList = [...this.judgements];
    nextList[idx] = target;
    this.#commit(nextList);
    return { judgement: structuredClone(target), override: record };
  }

  clear() {
    this.#commit([]);
  }
}

function analyzeBalance(menu, lines, people, totalCents) {
  const byId = new Map(menu.items.map((it) => [it.id, it]));
  let mainsQty = 0;
  let sidesQty = 0;
  let drinksQty = 0;
  let hasSoup = false;
  let hasDryMain = false;
  let hasVegOrBean = false;
  let hasMeatOrProtein = false;

  for (const l of lines) {
    const it = byId.get(l.id);
    if (!it) continue;
    const qty = Number(l.qty) || 0;
    if (MAIN_CATS.has(it.category)) {
      mainsQty += qty;
      if (it.soup) hasSoup = true;
      else hasDryMain = true;
    } else if (it.category === 'side') {
      sidesQty += qty;
    } else if (it.category === 'drink') {
      drinksQty += qty;
      if (it.soup) hasSoup = true;
    }
    const allergens = getItemAllergens(it);
    if (VEG_OR_BEAN_IDS.has(it.id) || (!allergens.includes('pork') && !allergens.includes('beef') && !allergens.includes('seafood'))) {
      hasVegOrBean = true;
    }
    if (allergens.includes('pork') || allergens.includes('beef') || allergens.includes('seafood') || allergens.includes('soy') || allergens.includes('egg')) {
      hasMeatOrProtein = true;
    }
  }

  const perPersonCents = people > 0 ? Math.round(totalCents / people) : totalCents;
  const mainRatioOk = mainsQty >= people && mainsQty <= Math.max(people + 1, Math.ceil(people * 1.5));
  const balanced = mainRatioOk && (hasSoup || drinksQty > 0 || sidesQty > 0);
  const parts = [`主食 ${mainsQty} 份匹配 ${people} 人`];
  if (sidesQty) parts.push(`加码小菜 ${sidesQty} 份`);
  if (drinksQty) parts.push(`饮品 ${drinksQty} 份`);
  if (hasSoup && hasDryMain) parts.push('有汤有拌');
  else if (hasSoup) parts.push('含热汤');
  if (hasMeatOrProtein && hasVegOrBean) parts.push('荤素均衡');
  parts.push(`人均 ${formatPrice(perPersonCents)}`);

  return {
    mainsQty,
    sidesQty,
    drinksQty,
    hasSoup,
    hasDryMain,
    hasVegOrBean,
    hasMeatOrProtein,
    perPersonCents,
    mainRatioOk,
    balanced,
    summary: parts.join(' · '),
  };
}

function buildComboObject(menu, rawLines, { mode, people, budgetCents, notes, avoidAllergens, title }) {
  const byId = new Map(menu.items.map((it) => [it.id, it]));
  // 二次硬校验：绝不允许任何命中忌口/售罄的菜品进入推荐套餐
  for (const l of rawLines) {
    const it = byId.get(l.id);
    if (!it || it.hidden || it.soldOut || hasDietaryConflict(it, avoidAllergens)) return null;
  }
  const q = quote(menu, rawLines, mode);
  if (q.issues.length || !q.lines.length) return null;
  const enrichedLines = q.lines.map((l) => {
    const it = byId.get(l.id);
    return {
      ...l,
      category: it?.category ?? '',
      spice: it?.spice ?? 0,
      allergens: getItemAllergens(it),
    };
  });
  const balance = analyzeBalance(menu, enrichedLines, people, q.totalCents);
  const withinBudget = budgetCents === null ? true : q.totalCents <= budgetCents;
  const shortfallCents = budgetCents !== null && q.totalCents > budgetCents ? q.totalCents - budgetCents : 0;
  const uniqueMains = [...new Set(enrichedLines.filter((l) => MAIN_CATS.has(l.category)).map((l) => l.name))];
  const autoTitle = title || ((people > 1 ? `${people}人份 · ` : '') + (uniqueMains.slice(0, 2).join(' + ') || enrichedLines[0].name) + (uniqueMains.length > 2 ? '等' : ''));

  return {
    title: autoTitle,
    mode,
    people,
    items: enrichedLines,
    itemsCents: q.itemsCents,
    boxCount: q.boxCount,
    boxUnitCents: q.boxUnitCents,
    boxCents: q.boxCents,
    totalCents: q.totalCents,
    perPersonCents: balance.perPersonCents,
    budgetCents,
    withinBudget,
    shortfallCents,
    notes: [...notes],
    dietaryZeroViolation: true,
    avoidedTags: [...avoidAllergens],
    balance,
    menuVersion: menu.version,
  };
}

function solveCompliantCombo(menu, {
  compliantPool,
  people,
  budgetCents,
  mode,
  notes,
  intent,
  popular = [],
  avoidAllergens = [],
  preferredMainIds = [],
}) {
  const pack = mode === 'takeaway';
  const box = menu.items.find((i) => i.id === BOX_ID);
  const unitTotal = (it) => it.priceCents + (pack && it.box ? (box?.priceCents ?? 0) : 0);
  const hot = popular.filter((p) => p.qty > 0 && compliantPool.some((i) => i.id === p.id));

  const scoreItem = (it) => {
    const rank = hot.findIndex((x) => x.id === it.id);
    let s = intent.popular && rank >= 0 ? 14 / (rank + 1) : 0;
    if (it.signature) s += intent.askSignature ? 5 : 3;
    if (intent.wantSoup && it.soup) s += 6;
    if (intent.wantSoft && it.soft) s += 4;
    if (intent.preferSpicy) s += it.spice * 4;
    if (intent.preferMild && it.spice === 1) s += 5;
    if (preferredMainIds.includes(it.id)) s += 10;
    return s;
  };

  const mains = compliantPool.filter((i) => MAIN_CATS.has(i.category)).sort((a, b) => scoreItem(b) - scoreItem(a) || unitTotal(a) - unitTotal(b));
  if (!mains.length) return null;
  const sides = compliantPool.filter((i) => i.category === 'side').sort((a, b) => {
    const vegDiff = Number(VEG_OR_BEAN_IDS.has(b.id)) - Number(VEG_OR_BEAN_IDS.has(a.id));
    return vegDiff || unitTotal(a) - unitTotal(b);
  });
  const drinks = compliantPool.filter((i) => i.category === 'drink').sort((a, b) => scoreItem(b) - scoreItem(a) || unitTotal(a) - unitTotal(b));

  const cheapestMain = Math.min(...mains.map(unitTotal));
  const limit = budgetCents ?? Infinity;
  const minTotal = cheapestMain * people;

  // 若预算不足以买够人数份数的合规主食，诚实给出最低价合规替代套餐（withinBudget=false）
  if (minTotal > limit) {
    const lowest = [...mains].sort((a, b) => unitTotal(a) - unitTotal(b))[0];
    const picked = Array.from({ length: people }, () => ({ id: lowest.id, qty: 1 }));
    return buildComboObject(menu, picked, {
      mode, people, budgetCents, notes, avoidAllergens,
      title: `${people > 1 ? people + '人' : ''}最低合规替代 · ${lowest.name}`,
    });
  }

  // 在预算内求解平衡套餐：主食尽量荤素/汤拌兼顾，余量补配素小菜与饮品
  const picked = [];
  let left = limit;
  const preferredSafe = mains.filter((m) => preferredMainIds.includes(m.id)).slice(0, people);
  for (const m of preferredSafe) {
    if (unitTotal(m) + (people - picked.length - 1) * cheapestMain <= left) {
      picked.push(m);
      left -= unitTotal(m);
    }
  }

  while (picked.length < people) {
    const needAfter = people - picked.length - 1;
    const canPick = (it) => unitTotal(it) + needAfter * cheapestMain <= left;
    const hasSoupAlready = picked.some((p) => p.soup);
    const hasDryAlready = picked.some((p) => !p.soup);
    // 尽量丰富主食搭配：多人优先既有招牌/干拌又有热汤，且不重复
    let next = null;
    if (picked.length > 0 && !hasSoupAlready) {
      next = mains.find((m) => m.soup && !picked.includes(m) && canPick(m));
    } else if (picked.length > 0 && !hasDryAlready) {
      next = mains.find((m) => !m.soup && !picked.includes(m) && canPick(m));
    }
    next ??= mains.find((m) => !picked.includes(m) && canPick(m)) ?? mains.find(canPick);
    if (!next) break;
    picked.push(next);
    left -= unitTotal(next);
  }

  if (picked.length < people) return null;

  // 饮品需求优先满足
  if (intent.wantDrink && drinks.length) {
    const dr = drinks.find((d) => unitTotal(d) * people <= left) ?? drinks.find((d) => unitTotal(d) <= left);
    if (dr) {
      const count = unitTotal(dr) * people <= left ? people : 1;
      for (let i = 0; i < count; i++) {
        picked.push(dr);
        left -= unitTotal(dr);
      }
    }
  }

  // 配一道合规素小菜提升荤素均衡
  if (!intent.noSide && sides.length) {
    const side = sides.find((s) => unitTotal(s) <= left);
    if (side) {
      picked.push(side);
      left -= unitTotal(side);
    }
  }

  // 若未提饮品但主食全是干拌、预算充裕且有合规饮品，补一杯解腻甜汤
  if (!picked.some((p) => p.soup || p.category === 'drink') && drinks.length) {
    const dr = drinks.find((d) => unitTotal(d) <= left);
    if (dr && (budgetCents === null || left - unitTotal(dr) >= 0)) {
      picked.push(dr);
      left -= unitTotal(dr);
    }
  }

  const lines = picked.map((it) => ({ id: it.id, qty: 1 }));
  return buildComboObject(menu, lines, { mode, people, budgetCents, notes, avoidAllergens });
}

/**
 * 本地多因子约束求解与合规裁决引擎（无外网/离线回退与硬红线兜底）。
 */
export function evaluateOrderLocally(menu, body = {}, { popular = [] } = {}) {
  const question = String(body.question ?? body.text ?? body.query ?? body.requirement ?? '').trim().slice(0, 240);
  const copyText = String(body.copyText ?? '').trim().slice(0, 240);
  const remark = String(body.remark ?? '').trim().slice(0, 60);
  const bodyNotes = Array.isArray(body.notes) ? body.notes.map(String) : [];
  const explicitAvoid = Array.isArray(body.avoid ?? body.allergens ?? body.dietary)
    ? (body.avoid ?? body.allergens ?? body.dietary).map(String)
    : [];
  const rawCart = Array.isArray(body.cart ?? body.items) ? (body.cart ?? body.items) : [];

  if (!question && !copyText && !rawCart.length && !explicitAvoid.length) {
    throw new HttpError(400, 'EMPTY_INPUT', '请提供点餐需求或当前购物车菜品');
  }

  // ① 广告法极限词 / 功效词 / 假评价红线强检（最高优先级，模型不可放宽）
  const redlineTarget = [question, copyText, remark, ...bodyNotes].filter(Boolean).join(' ');
  const redCheck = sanitizeCopy(redlineTarget);
  if (!redCheck.ok) {
    const cats = [...new Set(redCheck.hits.map((h) => h.label))];
    const flags = [...new Set(redCheck.hits.map((h) => `redline_${h.category}`))];
    const evidence = [
      `红线守卫拦截：命中${cats.join('、')}（共 ${redCheck.hits.length} 处）`,
      '普通食品严格禁止广告法绝对化用语、功效宣称及虚假评价话术',
    ];
    if (redCheck.clean && sanitizeCopy(redCheck.clean).ok) {
      evidence.push(`合规表达参考：${redCheck.clean}`);
    }
    return {
      decision: 'REDLINE_BLOCKED',
      verdict_label: 'AI 裁决：命中极限词/功效词红线，已硬拦截',
      confidence: 0.99,
      hard_override: true,
      reasoning: `输入包含${cats.join('、')}等违规宣称，触发陶仙居一票否决红线，已自动阻断并拒绝以此作为推荐或营销依据。`,
      evidence,
      risk_flags: flags,
      suggested_action: '请删除绝对化用语或功效宣称，改按人数、预算、辣度与忌口需求重新点单',
      recommended_combo: null,
      dietary_check: {
        avoided: [],
        avoided_labels: [],
        violations: [],
        filtered_out_count: 0,
        zero_violation: true,
        has_allergy: false,
      },
      auto_executed: false,
      needs_human_review: false,
    };
  }

  // ② 解析复合口语需求与忌口/过敏原约束
  const combinedQuery = [question, remark, ...bodyNotes].filter(Boolean).join('，');
  const requestedMode = body.mode === 'takeaway' ? 'takeaway' : body.mode === 'dine' ? 'dine' : 'dine';
  const intent = parseQuestion(combinedQuery, menu, requestedMode, { explicitAvoid });

  const explicitPeople = Number(body.people);
  const people = Number.isInteger(explicitPeople) && explicitPeople >= 1 && explicitPeople <= 20
    ? explicitPeople
    : Math.max(1, Math.min(20, Number.isInteger(intent.people) ? intent.people : 1));

  let budgetCents = intent.budgetCents;
  if (Number.isSafeInteger(body.budgetCents) && body.budgetCents > 0) {
    budgetCents = body.budgetCents;
  } else if (body.budgetYuan !== undefined && body.budgetYuan !== null && String(body.budgetYuan).trim() !== '') {
    const c = yuanToCents(body.budgetYuan);
    if (c !== null && c > 0) budgetCents = c;
  } else if (body.budget !== undefined && body.budget !== null && String(body.budget).trim() !== '') {
    const c = yuanToCents(body.budget);
    if (c !== null && c > 0) budgetCents = c;
  }

  const mode = intent.mode;
  const pack = mode === 'takeaway';
  const avoidAllergens = intent.avoidAllergens;
  const byId = new Map(menu.items.map((it) => [it.id, it]));
  const box = byId.get(BOX_ID);
  const boxUnavailable = pack && (!box || box.soldOut || box.hidden);

  const visible = menu.items.filter((i) => !i.system && i.id !== BOX_ID && !i.hidden && sanitizeCopy(i.name).ok && sanitizeCopy(i.desc).ok);
  const excludedByDiet = visible.filter((i) => !i.soldOut && hasDietaryConflict(i, avoidAllergens));
  const compliantPool = visible.filter((i) =>
    !i.soldOut
    && i.spice <= intent.spiceMax
    && !intent.excluded.includes(i.id)
    && !hasDietaryConflict(i, avoidAllergens)
    && !(i.alcohol && (intent.elder || intent.kid))
    && !(pack && i.box && boxUnavailable)
  );

  const notes = [...new Set([...intent.notes, ...bodyNotes.filter((n) => (menu.noteOptions ?? []).includes(n))])];

  // ③ 审计当前购物车与口语点名菜品的忌口/售罄/辣度/价格/配比合规性
  const violations = [];
  const riskFlags = [];
  let priceMismatch = false;
  let cartQuote = null;
  let cartBalance = null;
  let cartOverBudget = false;
  let ratioImbalance = false;

  if (rawCart.length) {
    cartQuote = quote(menu, rawCart, mode);
    for (const iss of cartQuote.issues) {
      if (iss.type === 'sold_out') {
        violations.push({ id: iss.id, name: iss.name, type: 'sold_out', reason: '已售罄，不可下单' });
        riskFlags.push('sold_out_conflict');
      } else if (iss.type === 'missing') {
        violations.push({ id: iss.id, name: iss.name, type: 'missing', reason: '已下架或不存在' });
        riskFlags.push('missing_item');
      } else if (iss.type === 'price_changed') {
        priceMismatch = true;
        riskFlags.push('price_recalculated');
      }
    }
    for (const l of cartQuote.lines) {
      const it = byId.get(l.id);
      if (!it) continue;
      const dietHits = findItemDietaryConflicts(it, avoidAllergens);
      if (dietHits.length) {
        violations.push({
          id: it.id,
          name: it.name,
          type: 'allergen',
          allergens: dietHits,
          reason: `命中忌口/过敏原：${dietHits.map(allergenLabel).join('、')}`,
        });
        riskFlags.push('dietary_violation');
        for (const k of dietHits) riskFlags.push(`allergen_${k}`);
      } else if (it.spice > intent.spiceMax) {
        violations.push({ id: it.id, name: it.name, type: 'spice', reason: '辣度超出要求' });
        riskFlags.push('spice_conflict');
      }
    }
    cartBalance = analyzeBalance(menu, cartQuote.lines, people, cartQuote.totalCents);
    if (budgetCents !== null && cartQuote.totalCents > budgetCents) {
      cartOverBudget = true;
      riskFlags.push('over_budget');
    }
    if (!cartBalance.mainRatioOk) {
      ratioImbalance = true;
      riskFlags.push('ratio_imbalance');
    }
  }

  // 同时校验口语里主动点名、但与自身忌口/辣度/库存冲突的菜品（如“忌口蛋，来份番茄鸡蛋汤面”）
  for (const id of intent.mentioned) {
    if (violations.some((v) => v.id === id)) continue;
    const it = byId.get(id);
    if (!it) continue;
    if (it.soldOut) {
      violations.push({ id: it.id, name: it.name, type: 'sold_out', reason: '今日已售罄' });
      riskFlags.push('sold_out_conflict');
    } else {
      const dietHits = findItemDietaryConflicts(it, avoidAllergens);
      if (dietHits.length) {
        violations.push({
          id: it.id,
          name: it.name,
          type: 'allergen',
          allergens: dietHits,
          reason: `所点菜品含忌口/过敏原：${dietHits.map(allergenLabel).join('、')}`,
        });
        riskFlags.push('dietary_violation');
        for (const k of dietHits) riskFlags.push(`allergen_${k}`);
      } else if (it.spice > intent.spiceMax) {
        violations.push({ id: it.id, name: it.name, type: 'spice', reason: '辣度超出顾客要求' });
        riskFlags.push('spice_conflict');
      }
    }
  }

  // ④ 求解 0 违背合规套餐（全部价格经 quote() 严格回溯菜单，绝不编造）
  const preferredSafeMainIds = intent.mentioned.filter((id) => {
    const it = byId.get(id);
    return it && MAIN_CATS.has(it.category) && compliantPool.some((c) => c.id === id);
  });

  const cartIsValidAndClean = rawCart.length > 0 && violations.length === 0 && !cartOverBudget && !ratioImbalance && !boxUnavailable && cartQuote?.lines.length > 0;
  let recommendedCombo = null;
  if (cartIsValidAndClean) {
    recommendedCombo = buildComboObject(menu, cartQuote.lines.map((l) => ({ id: l.id, qty: l.qty })), {
      mode, people, budgetCents, notes, avoidAllergens, title: '当前购物车合规方案',
    });
  } else {
    recommendedCombo = solveCompliantCombo(menu, {
      compliantPool, people, budgetCents, mode, notes, intent, popular, avoidAllergens, preferredMainIds: preferredSafeMainIds,
    });
  }

  if (intent.allergy) riskFlags.push('allergy_cross_contact_check');
  if (recommendedCombo && !recommendedCombo.withinBudget) riskFlags.push('budget_insufficient');
  if (!recommendedCombo) riskFlags.push('no_compliant_combo');

  const uniqueFlags = [...new Set(riskFlags)];
  const avoidLabels = avoidAllergens.map(allergenLabel);

  // ⑤ 多因子汇总裁决结论、置信度与可读依据
  let decision = 'COMBO_APPROVED';
  let verdictLabel = 'AI 裁决：合规套餐已通过（忌口零违背）';
  let reasoning = '';
  let suggestedAction = '';
  let needsHumanReview = false;

  if (violations.length > 0 || !recommendedCombo) {
    decision = 'CONSTRAINT_VIOLATION';
    verdictLabel = recommendedCombo
      ? 'AI 裁决：命中忌口/约束冲突，已拦截并生成合规替换套餐'
      : 'AI 裁决：约束条件无可行解，需店员人工协助';
    const violDesc = violations.map((v) => `${v.name}（${v.reason}）`).join('；');
    reasoning = recommendedCombo
      ? `检测到约束冲突：${violDesc}。已硬过滤全部不合规菜品，自动切换为 0 违背替代套餐「${recommendedCombo.title}」（菜单实价 ${formatPrice(recommendedCombo.totalCents)}）。`
      : `按当前忌口与供应条件过滤后，在售菜单暂无完整合规主食${violDesc ? `（冲突项：${violDesc}）` : ''}，请店员现场核对原料。`;
    suggestedAction = recommendedCombo
      ? `一键采纳合规替换套餐（${formatPrice(recommendedCombo.totalCents)}）`
      : '请向店员确认食材或放宽条件后重新配餐';
    needsHumanReview = intent.allergy || !recommendedCombo || !recommendedCombo.withinBudget;
  } else if (cartOverBudget || ratioImbalance || (recommendedCombo && !recommendedCombo.withinBudget)) {
    decision = 'OVER_BUDGET_ADJUST';
    if (recommendedCombo && !recommendedCombo.withinBudget) {
      verdictLabel = 'AI 裁决：预算低于合规起价，已给最低合规替代';
      reasoning = `按${people}人${pack ? '打包' : '堂食'}${avoidLabels.length ? `（严格避开${avoidLabels.join('、')}）` : ''}核算，合规套餐最低需 ${formatPrice(recommendedCombo.totalCents)}，超出预算 ${formatPrice(recommendedCombo.shortfallCents)}；绝不以违背忌口或虚报低价凑单。`;
      suggestedAction = `建议提高预算至 ${formatPrice(recommendedCombo.totalCents)} 或减少份数`;
      needsHumanReview = true;
    } else if (cartOverBudget) {
      verdictLabel = 'AI 裁决：购物车超出预算上限，已给出预算内平衡方案';
      reasoning = `当前购物车菜单实价 ${formatPrice(cartQuote.totalCents)}，超出预算上限 ${formatPrice(budgetCents)}；已按人数与荤素均衡重排为「${recommendedCombo.title}」（实价 ${formatPrice(recommendedCombo.totalCents)}，含盒费一致）。`;
      suggestedAction = `一键替换为预算内套餐（省 ${formatPrice(cartQuote.totalCents - recommendedCombo.totalCents)}）`;
      needsHumanReview = intent.allergy;
    } else {
      verdictLabel = 'AI 裁决：主食与人数配比失衡，已给出平衡套餐建议';
      reasoning = `当前购物车共 ${cartBalance.mainsQty} 份主食，与 ${people} 人就餐配比失衡；已重排为「${recommendedCombo.title}」（${recommendedCombo.balance.summary}，菜单实价 ${formatPrice(recommendedCombo.totalCents)}）。`;
      suggestedAction = '一键采纳人数均衡的推荐套餐';
      needsHumanReview = intent.allergy;
    }
  } else {
    decision = 'COMBO_APPROVED';
    verdictLabel = intent.allergy
      ? 'AI 裁决：过敏原已零违背过滤（下单前请店员复核防交叉污染）'
      : 'AI 裁决：合规套餐已通过（忌口零违背）';
    reasoning = `已按 ${people} 人 · ${pack ? '打包' : '堂食'}${budgetCents !== null ? ` · 预算 ${formatPrice(budgetCents)} 以内` : ''}${avoidLabels.length ? ` · 严格避开 ${avoidLabels.join('、')}` : ''} 完成约束求解与菜单回溯核价，所推套餐「${recommendedCombo.title}」合计 ${formatPrice(recommendedCombo.totalCents)}，忌口零违背、配比均衡。`;
    suggestedAction = intent.allergy
      ? '先与店员确认锅具配料防交叉污染，再采纳合规套餐'
      : '可直接一键采纳合规套餐加入购物车';
    needsHumanReview = intent.allergy;
  }

  const evidence = [];
  evidence.push(
    `条件解析：${people}人 · ${pack ? '打包自提' : '堂食'}`
    + (budgetCents !== null ? ` · 预算 ${formatPrice(budgetCents)} 以内` : ' · 未限预算')
    + (intent.spiceMax === 0 ? ' · 不辣' : intent.spiceMax === 1 ? ' · 微辣' : ' · 辣度不限')
    + (avoidLabels.length ? ` · 忌口：${avoidLabels.join('、')}` : '')
  );
  if (avoidAllergens.length) {
    evidence.push(`忌口零违背强检：硬过滤 ${excludedByDiet.length} 道不合规菜品，合规套餐命中忌口数 0`);
  } else {
    evidence.push('忌口与库存强检：全部在售合规菜品均通过实时校验');
  }
  if (violations.length) {
    evidence.push(`拦截冲突项：${violations.map((v) => `${v.name}（${v.reason}）`).join('；')}`);
  }
  if (recommendedCombo) {
    evidence.push(
      `价格回溯菜单：实价合计 ${formatPrice(recommendedCombo.totalCents)}`
      + (recommendedCombo.boxCount ? `（含打包盒 ${recommendedCombo.boxCount} 个共 ${formatPrice(recommendedCombo.boxCents)}）` : '（堂食无盒费）')
      + ` · ${recommendedCombo.balance.summary}`
    );
  }
  if (priceMismatch) {
    evidence.push('检测到前端快照价与最新菜单不一致，已自动按实时菜单整数分重算');
  }

  // 多因子置信度
  let conf = 0.64;
  if (recommendedCombo?.dietaryZeroViolation) conf += 0.14;
  if (recommendedCombo?.withinBudget) conf += 0.10;
  if (recommendedCombo?.balance?.balanced) conf += 0.06;
  if (!priceMismatch) conf += 0.02;
  if (violations.length > 0 && recommendedCombo) conf += 0.02; // 明确冲突检出反而高置信
  if (intent.allergy) conf -= 0.12;
  if (recommendedCombo && !recommendedCombo.withinBudget) conf -= 0.10;
  if (!recommendedCombo) conf -= 0.18;
  conf = r2(Math.max(0.45, Math.min(0.98, conf)));

  return {
    decision,
    verdict_label: verdictLabel,
    confidence: conf,
    hard_override: false,
    reasoning,
    evidence: evidence.slice(0, 6),
    risk_flags: uniqueFlags.slice(0, 6),
    suggested_action: suggestedAction,
    recommended_combo: recommendedCombo,
    dietary_check: {
      avoided: avoidAllergens,
      avoided_labels: avoidLabels,
      violations,
      filtered_out_count: excludedByDiet.length,
      zero_violation: recommendedCombo ? recommendedCombo.dietaryZeroViolation : true,
      has_allergy: intent.allergy,
    },
    auto_executed: decision === 'COMBO_APPROVED' && !needsHumanReview,
    needs_human_review: needsHumanReview,
  };
}

/**
 * 生产级统一裁决入口：优先走 SAIG_AI_SOCKET (deepseek-flash)，只可收紧不可放宽忌口/价格/红线；
 * 离线或单测回退本地多因子约束求解引擎，并持久化落盘。
 */
export async function judgeOrder({ menu, body = {}, popular = [], store = null, skipRemote = false } = {}) {
  const local = evaluateOrderLocally(menu, body, { popular });
  const rawTable = body.table;
  const parsedTable = rawTable !== null && rawTable !== undefined && rawTable !== '' && rawTable !== 'takeaway'
    ? (Number.isInteger(Number(rawTable)) && Number(rawTable) > 0 ? Number(rawTable) : null)
    : null;
  const parsedMode = body.mode === 'takeaway' || rawTable === 'takeaway' ? 'takeaway' : 'dine';

  const aiResult = await judgeWithAI({
    orderId: '17',
    scenario: '陶仙居扫码点单复合口语约束求解、忌口零违背强检与广告法红线裁决',
    input: {
      question: String(body.question ?? body.text ?? '').slice(0, 240),
      mode: body.mode || 'dine',
      cart: Array.isArray(body.cart ?? body.items) ? (body.cart ?? body.items).slice(0, 20) : [],
      avoid: local.dietary_check.avoided,
      local_decision: local.decision,
      recommended_combo: local.recommended_combo
        ? {
            title: local.recommended_combo.title,
            items: local.recommended_combo.items.map((l) => ({ name: l.name, qty: l.qty, subtotalCents: l.subtotalCents })),
            totalCents: local.recommended_combo.totalCents,
            withinBudget: local.recommended_combo.withinBudget,
            balance: local.recommended_combo.balance.summary,
          }
        : null,
    },
    context: {
      allowed_decisions: JUDGE_DECISIONS,
      rules: '模型只可收紧不可放宽忌口/过敏原/预算/红线裁决；严禁编造菜单价格或推荐命中忌口的菜品；严禁极限词与功效宣称。',
      dietary_zero_violation: local.dietary_check.zero_violation,
      violations: local.dietary_check.violations,
    },
    fallbackJudge: () => local,
    skipRemote,
  });

  // 合并与严格单调性收紧校验（模型只可收紧，不可放宽本地忌口/预算/红线结论，且不可破坏零红线文案）
  let finalDecision = ALLOWED_DECISIONS.has(aiResult.decision) ? aiResult.decision : local.decision;
  let remoteRelaxBlocked = false;
  if ((SEVERITY[finalDecision] ?? 0) < (SEVERITY[local.decision] ?? 0)) {
    finalDecision = local.decision;
    remoteRelaxBlocked = true;
  }

  const remoteTextClean = scanDeep({
    verdict_label: aiResult.verdict_label,
    reasoning: aiResult.reasoning,
    evidence: aiResult.evidence,
    suggested_action: aiResult.suggested_action,
  }).length === 0;

  const useRemoteCopy = aiResult.model_source !== 'local-reasoning-engine' && !remoteRelaxBlocked && remoteTextClean;
  const needsHumanReview = Boolean(local.needs_human_review || aiResult.needs_human_review || (finalDecision !== local.decision));
  const mergedFlags = [...new Set([...(local.risk_flags ?? []), ...(useRemoteCopy ? (aiResult.risk_flags ?? []) : [])])].slice(0, 8);
  const mergedEvidence = [...new Set([...(local.evidence ?? []), ...(useRemoteCopy ? (aiResult.evidence ?? []) : [])])].slice(0, 6);

  const verdict = {
    ok: true,
    id: 'jdg-' + randomUUID().slice(0, 10),
    decision: finalDecision,
    verdict_label: useRemoteCopy && aiResult.verdict_label ? aiResult.verdict_label : (
      finalDecision === local.decision ? local.verdict_label : `AI 裁决：${JUDGE_DECISIONS[finalDecision]}`
    ),
    confidence: useRemoteCopy ? aiResult.confidence : local.confidence,
    reasoning: useRemoteCopy && aiResult.reasoning ? aiResult.reasoning : local.reasoning,
    evidence: mergedEvidence,
    risk_flags: mergedFlags,
    suggested_action: useRemoteCopy && aiResult.suggested_action ? aiResult.suggested_action : local.suggested_action,
    recommended_combo: finalDecision === 'REDLINE_BLOCKED' ? null : local.recommended_combo,
    dietary_check: local.dietary_check,
    auto_executed: finalDecision === 'COMBO_APPROVED' && !needsHumanReview,
    needs_human_review: needsHumanReview,
    model_source: aiResult.model_source || 'local-reasoning-engine',
    latency_ms: Number.isFinite(aiResult.latency_ms) ? aiResult.latency_ms : 0,
    table: parsedTable,
    mode: parsedMode,
    createdAt: Date.now(),
    overridden: false,
    override: null,
  };

  // 最终零红线兜底复检（绝不允许任何远端或本地文本泄漏违规极限词/功效词）
  if (scanDeep(verdict).length > 0) {
    verdict.verdict_label = local.verdict_label;
    verdict.reasoning = local.reasoning;
    verdict.evidence = local.evidence;
    verdict.suggested_action = local.suggested_action;
  }

  return store ? store.record(verdict) : verdict;
}
