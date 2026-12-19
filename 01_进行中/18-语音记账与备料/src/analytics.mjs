import {
  MENU_ITEMS,
  MENU_BY_ID,
  INGREDIENT_BY_ID,
  RECIPE_BOM,
  WEATHER_SCENARIOS
} from './catalog.mjs';
import { formatLocalDate, shiftDateStr, getWeekday } from './seed.mjs';
import { roundMoney } from './voice-parser.mjs';
import { postedEntry,simulated as isDemo,signedValue } from './spoken-ledger.mjs';

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function toCents(n) {
  return Math.round((Number(n) || 0) * 100);
}

function fromCents(c) {
  return Math.round(c) / 100;
}

function calcGrowthPct(current, previous) {
  if (!previous) return null;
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
    const cents = signedValue(e,e.amountCents??toCents(e.amount));
    if (e.type === 'revenue') {
      revenueCents += cents;
      revenueEntryCount += 1;
      const sold=e.action==='payment'||e.quantityVerified===false||e.unit==='笔'?0:signedValue(e,Number(e.quantity)||0);
      totalSoldUnits += sold;
      if (e.channel === '外卖') {
        takeawayCents += cents;
      } else {
        dineInCents += cents;
      }
      if (['yuzi_zhajiangmian', 'reganmian', 'niuroumian'].includes(e.itemId)) {
        noodleBowls += sold;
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
      d.quantity = roundMoney(d.quantity + sold);
      d.revenueCents += cents;
      if (e.channel === '外卖') d.takeawayQty = roundMoney(d.takeawayQty + sold);
      else d.dineInQty = roundMoney(d.dineInQty + sold);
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
  // 口述汇总通常没有订单号。缺少逐单关联时只展示已核实销量。
  const receipts=entries.filter(e=>e.type==='revenue');
  const estimatedOrders=receipts.length&&receipts.every(e=>e.orderId)?new Set(receipts.map(e=>e.orderId)).size:null;
  const avgOrderValue=estimatedOrders?roundMoney(fromCents(revenueCents)/estimatedOrders):null;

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

function reportRange(entries,start,end) {
  const rows=entries.filter(e=>postedEntry(e)&&e.date>=start&&e.date<=end);
  const actual=rows.filter(e=>!isDemo(e));
  const source=actual.length?'actual':rows.length?'demo':'empty';
  const dataNotice=source==='actual'?'本期只计店主实际入账，排除模拟底账。':
    source==='demo'?'本期仅有模拟底账，供演示使用。':'本期没有已入账流水。';
  return {source,dataNotice,rows:actual.length?actual:rows};
}

/**
 * Build Daily Report for targetDate with comparison vs yesterday.
 */
export function buildDailyReport(ledger, targetDate = null) {
  const entries = ledger.entries || [];
  const allDates = [...new Set(entries.map((e) => e.date))].sort();
  const date = targetDate || allDates[allDates.length - 1] || formatLocalDate(new Date());
  const prevDate = shiftDateStr(date, -1);

  const {source,dataNotice,rows:dayEntries}=reportRange(entries,date,date);
  const prevEntries=entries.filter(e=>postedEntry(e)&&isDemo(e)===(source==='demo')&&e.date===prevDate);

  const current = aggregateEntries(dayEntries);
  const previous = aggregateEntries(prevEntries);

  return {
    reportType: 'daily',
    date,
    weekdayLabel: WEEKDAY_NAMES[getWeekday(date)],
    compareDate: prevDate,
    weather: ledger.dailyWeather?.[date] || null,
    source,dataNotice,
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

  const {source,dataNotice,rows:weekEntries}=reportRange(entries,start,end);
  const prevWeekEntries=entries.filter(e=>postedEntry(e)&&isDemo(e)===(source==='demo')&&e.date>=prevStart&&e.date<=prevEnd);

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
    source,dataNotice,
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
  if(!filters.raw){
    rows=rows.filter(postedEntry);
    const demo=filters.reportSource?filters.reportSource==='demo':rows.every(isDemo);
    rows=rows.filter(e=>isDemo(e)===demo);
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
    .reduce((acc,e)=>acc+signedValue(e,e.amountCents??toCents(e.amount)),0);
  const expenseCents = sorted
    .filter((e) => e.type === 'expense')
    .reduce((acc,e)=>acc+signedValue(e,e.amountCents??toCents(e.amount)),0);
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
  const weatherId = Object.hasOwn(WEATHER_SCENARIOS,options.weather) ? options.weather : 'rainy';
  const weather = WEATHER_SCENARIOS[weatherId];

  const targetWeekday = getWeekday(targetDate);
  const targetWeekdayLabel = WEEKDAY_NAMES[targetWeekday];
  const isTargetWeekend = targetWeekday === 0 || targetWeekday === 6;

  // Build daily dish sales map from historical revenue entries
  const dailyDishQty = new Map(); // date -> { dishId: qty }
  const dailyTakeawayBowls = new Map(); // date -> takeaway noodle bowls
  const dailyTotalBowls = new Map(); // date -> total noodle bowls

  // 账本可能同时带有演示底账和店主真实记录。已有真实销量时只按真实销售日推算。
  const realDays=new Map(),demoDays=new Map();
  for (const e of entries) {
    const date=e.orderDate||e.date;
    if (e.type!=='revenue'||!date||date>=targetDate||!postedEntry(e)||e.action==='payment'||e.quantityVerified===false)continue;
    const days=isDemo(e)?demoDays:realDays;
    for(const line of e.items??[e]){
      const id=line.itemId,qty=signedValue(e,Number(line.quantity??line.qty));
      if(!Object.hasOwn(MENU_BY_ID,id)||!Number.isFinite(qty)||!qty)continue;
      if(!days.has(date))days.set(date,{sales:{},takeaway:0});
      const day=days.get(date);
      day.sales[id]=(day.sales[id]||0)+qty;
      if(['yuzi_zhajiangmian','reganmian','niuroumian'].includes(id)&&
        (e.channel==='外卖'||e.diningType==='takeout'))day.takeaway+=qty;
    }
  }
  const simulated=!realDays.size&&demoDays.size>0;
  for(const [date,day] of (simulated?demoDays:realDays)){
    const sales=Object.fromEntries(Object.entries(day.sales).filter(([,qty])=>qty>0));
    if(!Object.keys(sales).length)continue;
    dailyDishQty.set(date,sales);
    const bowls=['yuzi_zhajiangmian','reganmian','niuroumian'].reduce((n,id)=>n+(sales[id]||0),0);
    dailyTotalBowls.set(date,bowls);
    dailyTakeawayBowls.set(date,Math.max(0,Math.min(day.takeaway,bowls)));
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

  // 库存与配方需使用同一备料单位。未知库存不等于零，不把进货历史当库存。
  const stock=options.inventory??{};
  if(typeof stock!=='object'||Array.isArray(stock)||Object.keys(stock).some(id=>!recommendations.some(r=>r.ingredientId===id)))
    throw Object.assign(new Error('请按备料清单填写库存。'),{statusCode:400});
  for(const rec of recommendations){
    const value=stock[rec.ingredientId];
    const quantity=typeof value==='object'&&value!==null?value.quantity:value;
    const digits=rec.unit==='斤'?1:0;
    if(value!=null&&(typeof quantity!=='number'||!Number.isFinite(quantity)||quantity<0||quantity>1e6||
      roundDec(quantity,digits)!==quantity||value.unit&&value.unit!==rec.unit))
      throw Object.assign(new Error('请核对'+rec.name+'库存，用'+rec.unit+'填写非负数量。'),{statusCode:400});
    rec.grossQty=rec.recommendedQty;
    rec.availableQty=quantity??null;
    rec.purchaseQty=null;
    if(quantity==null){
      rec.reason+=' 库存未填，采购前请盘点。';
      continue;
    }
    const deduct=n=>roundDec(Math.max(0,n-quantity),digits);
    const n=deduct(rec.grossQty);
    rec.recommendedQty=rec.purchaseQty=n;
    const low=deduct(rec.confidenceInterval.low),high=deduct(rec.confidenceInterval.high);
    rec.confidenceInterval={low,high,label:low+' ~ '+high+' '+rec.unit};
    rec.purchaseHint=n>0 ? (prepOrder.find(s=>s.id===rec.ingredientId)?.purchaseHint(n) || '补 '+n+' 套打包盒') : '无需补购';
    rec.reason+=' 扣除可用库存 '+quantity+' '+rec.unit+'，还需补 '+n+' '+rec.unit+'。';
  }
  const dataNotice=sortedDates.length ?
    (simulated?'模拟底账':'店主实际销量')+'共 '+sortedDates.length+' 个销售日'+
    (sortedDates.length<14?'，样本不足，暂不推断周趋势。':'，未纳入无明细日期。') :
    '没有可核实的菜品销量。';
  const noodleRec = recommendations.find((r) => r.ingredientId === 'fresh_noodles');
  const boxRec = recommendations.find((r) => r.ingredientId === 'takeaway_boxes');

  const headline = sortedDates.length
    ? `${targetDate} ${targetWeekdayLabel}，按${weather.label}情景估算。${isTargetWeekend||targetWeekday===5?dayComparison:trendComparison}。鲜面条建议备 ${noodleRec.recommendedQty} 份，外卖打包盒 ${boxRec.recommendedQty} 套。已扣已填库存，未填项请先盘点。`
    : '目标日期前没有可用的销售流水。请先录入销量，或在盘点后填写本次备料数量。';

  return {
    targetDate,
    targetWeekdayLabel,
    isWeekend: isTargetWeekend,
    weather,
    dataNotice,
    headline:dataNotice+headline,
    factors: {
      recent7DayTrendPct: trendPct,
      weekdayEffectPct,
      weatherDineInFactor: weather.dineInFactor,
      weatherTakeawayFactor: weather.takeawayFactor,
      historyDaysAnalyzed: sortedDates.length, realDays:simulated?0:sortedDates.length, simulatedDays:simulated?sortedDates.length:0, canCompare, canTrend
    },
    dishForecasts,
    recommendations
  };
}
