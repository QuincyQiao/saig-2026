import {
  MENU_ITEMS,
  MENU_BY_ID,
  INGREDIENT_BY_ID,
  RECIPE_BOM,
  WEATHER_SCENARIOS
} from './catalog.mjs';
import { formatLocalDate, shiftDateStr, getWeekday } from './seed.mjs';
import { roundMoney } from './voice-parser.mjs';

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function toCents(n) {
  return Math.round((Number(n) || 0) * 100);
}

function fromCents(c) {
  return Math.round(c) / 100;
}

function calcGrowthPct(current, previous) {
  if (!previous) return current > 0 ? 100 : 0;
  return roundMoney(((current - previous) / Math.abs(previous)) * 100);
}

function aggregateEntries(entries) {
  let revenueCents = 0;
  let expenseCents = 0;
  let dineInCents = 0;
  let takeawayCents = 0;
  let totalSoldUnits = 0;
  let noodleBowls = 0;
  let revenueEntryCount = 0;
  let expenseEntryCount = 0;

  const dishMap = new Map();
  const expenseCatMap = new Map();

  for (const e of entries) {
    const cents = toCents(e.amount);
    if (e.type === 'revenue') {
      revenueCents += cents;
      revenueEntryCount += 1;
      totalSoldUnits += Number(e.quantity) || 0;
      if (e.channel === '外卖') {
        takeawayCents += cents;
      } else {
        dineInCents += cents;
      }
      if (['yuzi_zhajiangmian', 'reganmian', 'niuroumian'].includes(e.itemId)) {
        noodleBowls += Number(e.quantity) || 0;
      }

      const key = e.itemId || e.itemName;
      if (!dishMap.has(key)) {
        dishMap.set(key, {
          itemId: e.itemId,
          itemName: e.itemName,
          category: e.category || '餐品',
          unit: e.unit || '份',
          quantity: 0,
          revenueCents: 0,
          dineInQty: 0,
          takeawayQty: 0,
          entryIds: []
        });
      }
      const d = dishMap.get(key);
      d.quantity = roundMoney(d.quantity + (Number(e.quantity) || 0));
      d.revenueCents += cents;
      if (e.channel === '外卖') d.takeawayQty = roundMoney(d.takeawayQty + (Number(e.quantity) || 0));
      else d.dineInQty = roundMoney(d.dineInQty + (Number(e.quantity) || 0));
      d.entryIds.push(e.id);
    } else if (e.type === 'expense') {
      expenseCents += cents;
      expenseEntryCount += 1;
      const cat = e.category || '其他采购';
      if (!expenseCatMap.has(cat)) {
        expenseCatMap.set(cat, {
          category: cat,
          amountCents: 0,
          count: 0,
          entryIds: []
        });
      }
      const c = expenseCatMap.get(cat);
      c.amountCents += cents;
      c.count += 1;
      c.entryIds.push(e.id);
    }
  }

  const netCents = revenueCents - expenseCents;
  const grossMarginPct = revenueCents > 0 ? roundMoney((netCents / revenueCents) * 100) : 0;
  // Estimated order count: approx 1.35 items per ticket (or noodle bowls + snacks)
  const estimatedOrders = Math.max(
    revenueEntryCount > 0 ? 1 : 0,
    Math.round(noodleBowls * 0.85 + Math.max(0, totalSoldUnits - noodleBowls) * 0.25)
  );
  const avgOrderValue = estimatedOrders > 0 ? roundMoney(fromCents(revenueCents) / estimatedOrders) : 0;

  const dishRanking = [...dishMap.values()]
    .map((d) => ({
      itemId: d.itemId,
      itemName: d.itemName,
      category: d.category,
      unit: d.unit,
      quantity: d.quantity,
      dineInQty: d.dineInQty,
      takeawayQty: d.takeawayQty,
      revenue: fromCents(d.revenueCents),
      revenueSharePct: revenueCents > 0 ? roundMoney((d.revenueCents / revenueCents) * 100) : 0,
      entryCount: d.entryIds.length,
      entryIds: d.entryIds
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const expenseBreakdown = [...expenseCatMap.values()]
    .map((c) => ({
      category: c.category,
      amount: fromCents(c.amountCents),
      sharePct: expenseCents > 0 ? roundMoney((c.amountCents / expenseCents) * 100) : 0,
      count: c.count,
      entryIds: c.entryIds
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    revenue: fromCents(revenueCents),
    expense: fromCents(expenseCents),
    netProfit: fromCents(netCents),
    grossMarginPct,
    dineInRevenue: fromCents(dineInCents),
    takeawayRevenue: fromCents(takeawayCents),
    takeawaySharePct: revenueCents > 0 ? roundMoney((takeawayCents / revenueCents) * 100) : 0,
    totalSoldUnits: roundMoney(totalSoldUnits),
    noodleBowls: roundMoney(noodleBowls),
    estimatedOrders,
    avgOrderValue,
    entryCount: entries.length,
    revenueEntryCount,
    expenseEntryCount,
    dishRanking,
    expenseBreakdown
  };
}

/**
 * Build Daily Report for targetDate with comparison vs yesterday.
 */
export function buildDailyReport(ledger, targetDate = null) {
  const entries = ledger.entries || [];
  const allDates = [...new Set(entries.map((e) => e.date))].sort();
  const date = targetDate || allDates[allDates.length - 1] || formatLocalDate(new Date());
  const prevDate = shiftDateStr(date, -1);

  const dayEntries = entries.filter((e) => e.date === date);
  const prevEntries = entries.filter((e) => e.date === prevDate);

  const current = aggregateEntries(dayEntries);
  const previous = aggregateEntries(prevEntries);

  return {
    reportType: 'daily',
    date,
    weekdayLabel: WEEKDAY_NAMES[getWeekday(date)],
    compareDate: prevDate,
    weather: ledger.dailyWeather?.[date] || null,
    dataNotice: ledger.meta?.dataNotice || '模拟经营流水数据',
    summary: {
      ...current,
      revenueChangePct: calcGrowthPct(current.revenue, previous.revenue),
      expenseChangePct: calcGrowthPct(current.expense, previous.expense),
      netProfitChangePct: calcGrowthPct(current.netProfit, previous.netProfit),
      prevRevenue: previous.revenue,
      prevExpense: previous.expense,
      prevNetProfit: previous.netProfit
    },
    entries: dayEntries
  };
}

/**
 * Build 7-Day Weekly Report ending on endDate (inclusive) with comparison vs prior 7 days.
 */
export function buildWeeklyReport(ledger, endDate = null) {
  const entries = ledger.entries || [];
  const allDates = [...new Set(entries.map((e) => e.date))].sort();
  const end = endDate || allDates[allDates.length - 1] || formatLocalDate(new Date());
  const start = shiftDateStr(end, -6);

  const prevEnd = shiftDateStr(start, -1);
  const prevStart = shiftDateStr(prevEnd, -6);

  const weekEntries = entries.filter((e) => e.date >= start && e.date <= end);
  const prevWeekEntries = entries.filter((e) => e.date >= prevStart && e.date <= prevEnd);

  const current = aggregateEntries(weekEntries);
  const previous = aggregateEntries(prevWeekEntries);

  const dailySeries = [];
  for (let i = 6; i >= 0; i--) {
    const d = shiftDateStr(end, -i);
    const dEntries = weekEntries.filter((e) => e.date === d);
    const agg = aggregateEntries(dEntries);
    dailySeries.push({
      date: d,
      shortDate: d.slice(5),
      weekdayLabel: WEEKDAY_NAMES[getWeekday(d)],
      revenue: agg.revenue,
      expense: agg.expense,
      netProfit: agg.netProfit,
      dineInRevenue: agg.dineInRevenue,
      takeawayRevenue: agg.takeawayRevenue,
      noodleBowls: agg.noodleBowls,
      entryCount: dEntries.length,
      weather: ledger.dailyWeather?.[d] || null
    });
  }

  return {
    reportType: 'weekly',
    startDate: start,
    endDate: end,
    compareStartDate: prevStart,
    compareEndDate: prevEnd,
    dataNotice: ledger.meta?.dataNotice || '模拟经营流水数据',
    summary: {
      ...current,
      dailyAvgRevenue: roundMoney(current.revenue / 7),
      dailyAvgExpense: roundMoney(current.expense / 7),
      dailyAvgNetProfit: roundMoney(current.netProfit / 7),
      revenueChangePct: calcGrowthPct(current.revenue, previous.revenue),
      expenseChangePct: calcGrowthPct(current.expense, previous.expense),
      netProfitChangePct: calcGrowthPct(current.netProfit, previous.netProfit),
      prevRevenue: previous.revenue,
      prevExpense: previous.expense,
      prevNetProfit: previous.netProfit
    },
    dailySeries
  };
}

/**
 * Query exact raw transactions for drilldown verification from any report KPI / chart bar / dish row.
 */
export function queryDrilldown(ledger, filters = {}) {
  const { startDate, endDate, date, type, channel, itemId, category } = filters;
  let rows = ledger.entries || [];

  if (date) {
    rows = rows.filter((e) => e.date === date);
  } else {
    if (startDate) rows = rows.filter((e) => e.date >= startDate);
    if (endDate) rows = rows.filter((e) => e.date <= endDate);
  }
  if (type && type !== 'all') {
    rows = rows.filter((e) => e.type === type);
  }
  if (channel && channel !== 'all') {
    rows = rows.filter((e) => e.channel === channel);
  }
  if (itemId) {
    rows = rows.filter((e) => e.itemId === itemId);
  }
  if (category) {
    rows = rows.filter((e) => e.category === category);
  }

  // Sort newest first
  const sorted = [...rows].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });

  const revenueCents = sorted
    .filter((e) => e.type === 'revenue')
    .reduce((acc, e) => acc + toCents(e.amount), 0);
  const expenseCents = sorted
    .filter((e) => e.type === 'expense')
    .reduce((acc, e) => acc + toCents(e.amount), 0);
  const totalQuantity = roundMoney(sorted.reduce((acc, e) => acc + (Number(e.quantity) || 0), 0));

  return {
    filters,
    count: sorted.length,
    totalQuantity,
    revenueTotal: fromCents(revenueCents),
    expenseTotal: fromCents(expenseCents),
    netTotal: fromCents(revenueCents - expenseCents),
    entries: sorted
  };
}

/**
 * Explainable Next-Day Prep Recommendation Engine.
 * Combines:
 *  1) Last 7-day sales trend vs prior 7-day baseline
 *  2) Past 4-week weekday / weekend effect (e.g. Saturday vs Mon-Thu average)
 *  3) Selected tomorrow weather scenario (sunny_warm / cloudy_cool / rainy / hot_sunny)
 * Converts projected dish bowls into core ingredient prep quantities + confidence intervals + human-readable rationale.
 */
export function buildPrepAdvice(ledger, options = {}) {
  const entries = ledger.entries || [];
  const allDates = [...new Set(entries.map((e) => e.date))].sort();
  const latestDate = allDates[allDates.length - 1] || formatLocalDate(new Date());
  const targetDate = options.targetDate || shiftDateStr(latestDate, 1);
  const weatherId = WEATHER_SCENARIOS[options.weather] ? options.weather : 'rainy';
  const weather = WEATHER_SCENARIOS[weatherId];

  const targetWeekday = getWeekday(targetDate);
  const targetWeekdayLabel = WEEKDAY_NAMES[targetWeekday];
  const isTargetWeekend = targetWeekday === 0 || targetWeekday === 6;

  // Build daily dish sales map from historical revenue entries
  const dailyDishQty = new Map(); // date -> { dishId: qty }
  const dailyTakeawayBowls = new Map(); // date -> takeaway noodle bowls
  const dailyTotalBowls = new Map(); // date -> total noodle bowls

  for (const e of entries) {
    if (e.type !== 'revenue' || e.date>=targetDate) continue;
    if (!dailyDishQty.has(e.date)) dailyDishQty.set(e.date, {});
    const dayObj = dailyDishQty.get(e.date);
    dayObj[e.itemId] = (dayObj[e.itemId] || 0) + (Number(e.quantity) || 0);

    if (['yuzi_zhajiangmian', 'reganmian', 'niuroumian'].includes(e.itemId)) {
      dailyTotalBowls.set(e.date, (dailyTotalBowls.get(e.date) || 0) + (Number(e.quantity) || 0));
      if (e.channel === '外卖') {
        dailyTakeawayBowls.set(e.date, (dailyTakeawayBowls.get(e.date) || 0) + (Number(e.quantity) || 0));
      }
    }
  }

  const sortedDates = [...dailyDishQty.keys()].sort().slice(-30);
  const recent7Dates = sortedDates.slice(-7);
  const prev7Dates = sortedDates.slice(-14, -7);
  const weekdayDates = sortedDates.filter((d) => {
    const wd = getWeekday(d);
    return wd >= 1 && wd <= 4;
  });
  const sameTypeDates = sortedDates.filter((d) => {
    const wd = getWeekday(d);
    if (isTargetWeekend) return wd === 0 || wd === 6;
    if (targetWeekday === 5) return wd === 5;
    return wd >= 1 && wd <= 4;
  });

  const avgDishOverDates = (dates, dishId) => {
    if (!dates.length) return 0;
    const sum = dates.reduce((acc, d) => acc + (dailyDishQty.get(d)?.[dishId] || 0), 0);
    return sum / dates.length;
  };

  // Overall trend momentum (recent 7d noodle bowls vs prior 7d noodle bowls)
  const avgBowls = (dates) =>
    dates.length ? dates.reduce((acc, d) => acc + (dailyTotalBowls.get(d) || 0), 0) / dates.length : 0;

  const recent7Noodles = avgBowls(recent7Dates);
  const prev7Noodles = avgBowls(prev7Dates) || recent7Noodles;
  const rawTrendRatio = prev7Noodles > 0 ? recent7Noodles / prev7Noodles : 1;
  // Dampen extreme noise while preserving clear directional signal
  const trendMultiplier = prev7Dates.length<7 ? 1 : Math.max(0.9, Math.min(1.15, 1 + (rawTrendRatio - 1) * 0.65));
  const trendPct = prev7Dates.length<7 ? 0 : roundMoney((rawTrendRatio - 1) * 100);

  // Weekday / Weekend uplift measured from actual 30-day data
  const weekdayAvgNoodles = weekdayDates.length ? avgBowls(weekdayDates) : recent7Noodles;
  const sameTypeAvgNoodles = sameTypeDates.length ? avgBowls(sameTypeDates) : weekdayAvgNoodles;
  const weekdayEffectRatio = weekdayAvgNoodles > 0 ? sameTypeAvgNoodles / weekdayAvgNoodles : 1;
  const weekdayEffectPct = roundMoney((weekdayEffectRatio - 1) * 100);

  // Forecast each dish
  const dishForecasts = [];
  const ingredientDemand = {
    fresh_noodles: { baseline: 0, projected: 0 },
    fish_roe_sauce: { baseline: 0, projected: 0 },
    pork_belly: { baseline: 0, projected: 0 },
    beef_brisket: { baseline: 0, projected: 0 },
    sesame_paste: { baseline: 0, projected: 0 },
    plum_concentrate: { baseline: 0, projected: 0 },
    scallion_veg: { baseline: 0, projected: 0 }
  };

  for (const dish of MENU_ITEMS) {
    const weekdayBase = avgDishOverDates(weekdayDates.length ? weekdayDates : recent7Dates, dish.id);
    const sameTypeBase = sameTypeDates.length ? avgDishOverDates(sameTypeDates,dish.id) : weekdayBase;
    const dishWeatherFactor = weather.dishFactors[dish.id] || 1.0;

    // Projected quantity = same-day-type baseline * 7-day trend momentum * weather factor
    const projectedQty = Math.max(0, Math.round(sameTypeBase * trendMultiplier * dishWeatherFactor));
    const deltaPct = weekdayBase > 0 ? roundMoney(((projectedQty - weekdayBase) / weekdayBase) * 100) : 0;

    dishForecasts.push({
      itemId: dish.id,
      itemName: dish.name,
      unit: dish.unit,
      weekdayBaseline: Math.round(weekdayBase),
      recent7Avg: Math.round(avgDishOverDates(recent7Dates, dish.id)),
      projectedQty,
      deltaVsWeekdayPct: deltaPct,
      weatherFactor: dishWeatherFactor
    });

    const bom = RECIPE_BOM[dish.id] || {};
    for (const [ingId, perUnit] of Object.entries(bom)) {
      if (!ingredientDemand[ingId]) continue;
      ingredientDemand[ingId].baseline += weekdayBase * perUnit;
      ingredientDemand[ingId].projected += projectedQty * perUnit;
    }
  }

  // Takeaway packaging forecast
  const avgTakeawayWeekday = weekdayDates.length
    ? weekdayDates.reduce((acc, d) => acc + (dailyTakeawayBowls.get(d) || 0), 0) / weekdayDates.length
    : recent7Dates.reduce((sum,d)=>sum+(dailyTakeawayBowls.get(d)||0),0)/Math.max(1,recent7Dates.length);
  const avgTakeawaySameType = sameTypeDates.length
    ? sameTypeDates.reduce((acc, d) => acc + (dailyTakeawayBowls.get(d) || 0), 0) / sameTypeDates.length
    : avgTakeawayWeekday;
  const projectedTakeawayBoxes = Math.max(
    0,
    Math.round(avgTakeawaySameType * trendMultiplier * weather.takeawayFactor * 1.12) // +12% for sides/soup cups
  );
  const takeawayDeltaPct =
    avgTakeawayWeekday > 0
      ? roundMoney(((projectedTakeawayBoxes - avgTakeawayWeekday) / avgTakeawayWeekday) * 100)
      : 0;

  // Build explainable prep items with confidence intervals and plain-Chinese reasoning
  const canCompare = weekdayDates.length>0 && sameTypeDates.length>0 && weekdayAvgNoodles>0;
  const canTrend = prev7Dates.length===7 && recent7Dates.length===7 && avgBowls(prev7Dates)>0;
  const comparePct = value => value>0 ? '高 '+value+'%' : value<0 ? '低 '+Math.abs(value)+'%' : '持平';
  const dayComparison = !canCompare ? '同类日期不足，参考已有销售日' :
    (isTargetWeekend?'周末':targetWeekday===5?'周五':'周一到周四')+'面食日均销量与平日相比'+comparePct(weekdayEffectPct);
  const trendComparison = !canTrend ? '未满两个可比销售周，暂不调整趋势' :
    '近7个销售日面食销量比此前7日'+comparePct(trendPct);
  const buildReason = (ingId, baseVal, recVal, unitLabel) => {
    const pct = baseVal > 0 ? Math.round(((recVal - baseVal) / baseVal) * 100) : 0;
    const dirWord = pct >= 4 ? `上调约 ${pct}%` : pct <= -4 ? `下调约 ${Math.abs(pct)}%` : '调整';
    const dayReason = dayComparison;
    const trendReason = trendComparison;
    if (recVal<=0) return '本次测算不需加备，核对近期销量和现有余量后可手动调整。';
    if (ingId === 'fresh_noodles') {
      return `${targetWeekdayLabel}按${weather.label}情景计算（${weather.tempRange}），${dayReason}，且${trendReason}；鲜面条按主销三款面食合计需求测算，建议由平日 ${baseVal} ${unitLabel}${dirWord}至 ${recVal} ${unitLabel}（约 ${Math.ceil(recVal / 3)} 斤碱面）。`;
    }
    if (ingId === 'fish_roe_sauce') {
      return `招牌鱼籽炸酱面预计明日出餐 ${dishForecasts.find((d) => d.itemId === 'yuzi_zhajiangmian')?.projectedQty ?? 0} 碗，${dayReason}；鱼籽酱料按 1:1 份量加 5% 备损，建议准备 ${recVal} ${unitLabel}（约 ${Math.ceil(recVal / 20)} 盒）。`;
    }
    if (ingId === 'pork_belly') {
      return `按炸酱肉臊与三鲜豆皮配比反推，结合${dayReason}与${weather.label}面食需求，建议五花肉由平日 ${baseVal} ${unitLabel}${dirWord}至 ${recVal} ${unitLabel}，提前早市炒制肉臊。`;
    }
    if (ingId === 'beef_brisket') {
      const beefEffect = weather.dishFactors.niuroumian;
      const wNote =
        beefEffect >= 1.15
          ? `${weather.label}天气偏凉，热汤红烧牛肉面点单预计增幅明显`
          : beefEffect <= 0.85
            ? `${weather.label}气温偏高，热汤牛肉面需求回落，宜控量防剩`
            : `${weather.label}热汤面客流平稳`;
      return `${wNote}；结合${dayReason}，建议牛腩原料备货 ${recVal} ${unitLabel}（平日 ${baseVal} ${unitLabel}）。`;
    }
    if (ingId === 'sesame_paste') {
      return `热干面预计售出 ${dishForecasts.find((d) => d.itemId === 'reganmian')?.projectedQty ?? 0} 碗，按每碗 0.09 斤纯芝麻酱配比并留 8% 调制余量，建议备料 ${recVal} ${unitLabel}。`;
    }
    if (ingId === 'plum_concentrate') {
      const plumFactor = weather.dishFactors.suanmeitang;
      const wNote =
        plumFactor >= 1.2
          ? `${weather.label}（${weather.tempRange}）冷饮需求走强，酸梅汤点单预计上浮 ${Math.round((plumFactor - 1) * 100)}%`
          : plumFactor <= 0.75
            ? `${weather.label}气温较低，冰饮酸梅汤点单预计减少约 ${Math.round((1 - plumFactor) * 100)}%，减少熬制避免浪费`
            : '天气温和，饮品销量平稳';
      return `${wNote}；建议酸梅汤原浆备货 ${recVal} ${unitLabel}（约 ${Math.max(1, Math.ceil(recVal / 15))} 壶，平日 ${baseVal} ${unitLabel}）。`;
    }
    return `按堂食与外卖配菜消耗联动测算，${dayReason}，建议备料 ${recVal} ${unitLabel}（平日 ${baseVal} ${unitLabel}）。`;
  };

  const prepOrder = [
    { id: 'fresh_noodles', unit: '份', decimals: 0, buffer: 1.05, purchaseHint: (v) => `约 ${Math.ceil(v / 3)} 斤鲜碱面` },
    { id: 'fish_roe_sauce', unit: '份', decimals: 0, buffer: 1.05, purchaseHint: (v) => `约 ${Math.ceil(v / 20)} 盒鱼籽酱` },
    { id: 'pork_belly', unit: '斤', decimals: 1, buffer: 1.06, purchaseHint: (v) => `约 ${v} 斤五花肉` },
    { id: 'sesame_paste', unit: '斤', decimals: 1, buffer: 1.08, purchaseHint: (v) => `约 ${v} 斤纯芝麻酱` },
    { id: 'beef_brisket', unit: '斤', decimals: 1, buffer: 1.05, purchaseHint: (v) => `约 ${v} 斤牛腩` },
    { id: 'plum_concentrate', unit: '杯份', decimals: 0, buffer: 1.04, purchaseHint: (v) => `约 ${Math.max(1, Math.ceil(v / 15))} 壶原浆` },
    { id: 'scallion_veg', unit: '斤', decimals: 1, buffer: 1.06, purchaseHint: (v) => `约 ${v} 斤配菜` }
  ];

  const roundDec = (v, dec) => (dec === 0 ? Math.round(v) : Math.round(v * 10) / 10);

  const recommendations = prepOrder.map((spec) => {
    const ing = INGREDIENT_BY_ID[spec.id];
    const rawBase = Math.max(0, ingredientDemand[spec.id].baseline);
    const rawProj = Math.max(0, ingredientDemand[spec.id].projected * spec.buffer);
    const baselineQty = roundDec(rawBase, spec.decimals);
    const recommendedQty = roundDec(rawProj, spec.decimals);
    const lowQty = roundDec(recommendedQty * 0.92, spec.decimals);
    const highQty = roundDec(recommendedQty * 1.08, spec.decimals);
    const deltaPct = baselineQty > 0 ? roundMoney(((recommendedQty - baselineQty) / baselineQty) * 100) : 0;

    return {
      ingredientId: spec.id,
      name: ing.prepLabel,
      category: ing.category,
      unit: spec.unit,
      baselineQty,
      recommendedQty,
      confidenceInterval: {
        low: lowQty,
        high: highQty,
        label: `${lowQty} ~ ${highQty} ${spec.unit}`
      },
      deltaVsWeekdayPct: deltaPct,
      purchaseHint: recommendedQty>0 ? spec.purchaseHint(recommendedQty) : '暂不加备',
      reason: buildReason(spec.id, baselineQty, recommendedQty, spec.unit)
    };
  });

  // Add takeaway boxes recommendation
  const boxBase = Math.round(avgTakeawayWeekday);
  const boxLow = Math.round(projectedTakeawayBoxes * 0.9);
  const boxHigh = Math.round(projectedTakeawayBoxes * 1.12);
  const boxReason = boxBase||projectedTakeawayBoxes
    ? `按${weather.label}情景，外卖系数 ${weather.takeawayFactor}。参照同类销售日每天下单约 ${Math.round(avgTakeawaySameType)} 碗，另留 12% 余量，打包盒建议备 ${projectedTakeawayBoxes} 套。`
    : '近期没有可参考的外卖面食销量，暂不推算打包盒用量。';

  recommendations.push({
    ingredientId: 'takeaway_boxes',
    name: INGREDIENT_BY_ID.takeaway_boxes.prepLabel,
    category: INGREDIENT_BY_ID.takeaway_boxes.category,
    unit: '套',
    baselineQty: boxBase,
    recommendedQty: projectedTakeawayBoxes,
    confidenceInterval: {
      low: boxLow,
      high: boxHigh,
      label: `${boxLow} ~ ${boxHigh} 套`
    },
    deltaVsWeekdayPct: takeawayDeltaPct,
    purchaseHint: projectedTakeawayBoxes ? `共 ${projectedTakeawayBoxes} 套打包盒` : '暂不加备',
    reason: boxReason
  });

  const noodleRec = recommendations.find((r) => r.ingredientId === 'fresh_noodles');
  const boxRec = recommendations.find((r) => r.ingredientId === 'takeaway_boxes');

  const headline = sortedDates.length
    ? `${targetDate} ${targetWeekdayLabel}，按${weather.label}情景估算。${isTargetWeekend||targetWeekday===5?dayComparison:trendComparison}。鲜面条建议备 ${noodleRec.recommendedQty} 份，外卖打包盒 ${boxRec.recommendedQty} 套。采购前先扣除现有可用量。`
    : '目标日期前没有可用的销售流水。请先录入销量，或在盘点后填写本次备料数量。';

  return {
    targetDate,
    targetWeekdayLabel,
    isWeekend: isTargetWeekend,
    weather,
    dataNotice: ledger.meta?.dataNotice || '模拟经营流水数据',
    headline,
    factors: {
      recent7DayTrendPct: trendPct,
      weekdayEffectPct,
      weatherDineInFactor: weather.dineInFactor,
      weatherTakeawayFactor: weather.takeawayFactor,
      historyDaysAnalyzed: sortedDates.length, canCompare, canTrend
    },
    dishForecasts,
    recommendations
  };
}
