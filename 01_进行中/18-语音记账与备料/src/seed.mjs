import { MENU_ITEMS, INGREDIENT_BY_ID, WEATHER_SCENARIOS } from './catalog.mjs';
import { roundMoney } from './voice-parser.mjs';

/**
 * Deterministic PRNG (Mulberry32) so 30-day simulated ledger is reproducible and auditable.
 */
function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function formatLocalDate(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateStr(dateStr, deltaDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return formatLocalDate(dt);
}

export function getWeekday(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getDay(); // 0=Sun, 6=Sat
}

const WEATHER_KEYS = ['sunny_warm', 'sunny_warm', 'cloudy_cool', 'rainy', 'cloudy_cool', 'sunny_warm'];

/**
 * Generate 30 days of realistic simulated business ledger entries for an owner account.
 * Clearly tagged as virtual simulated data (isSimulated: true).
 */
export function generateSimulatedLedger({
  accountId,
  shopName,
  seed = 202618,
  scaleFactor = 1.0,
  endDateStr = formatLocalDate(new Date()),
  days = 30
}) {
  const rng = createRng(seed);
  const entries = [];
  const dailyWeather = {};

  // Baseline weekday dish volumes for 主店 (scaleFactor=1.0)
  const baseVolumes = {
    yuzi_zhajiangmian: 64,
    reganmian: 46,
    niuroumian: 24,
    sanxian_doupi: 26,
    suanmeitang: 34,
    mijiu: 18,
    ludan: 36,
    dougan: 20
  };

  let seq = 1;

  for (let offset = days - 1; offset >= 0; offset--) {
    const dateStr = shiftDateStr(endDateStr, -offset);
    const weekday = getWeekday(dateStr);
    const isWeekend = weekday === 0 || weekday === 6;
    const isFriday = weekday === 5;

    // Gentle upward trend over 30 days (+6% from day 1 to day 30)
    const trendFactor = 0.97 + ((days - 1 - offset) / Math.max(days - 1, 1)) * 0.08;
    const weekendFactor = isWeekend ? 1.23 : isFriday ? 1.09 : 1.0;

    // Deterministic weather history
    const weatherId = WEATHER_KEYS[(offset + seed) % WEATHER_KEYS.length];
    const weather = WEATHER_SCENARIOS[weatherId];
    dailyWeather[dateStr] = {
      date: dateStr,
      weatherId,
      label: weather.label,
      tempRange: weather.tempRange
    };

    let dayNoodleBowls = 0;
    let dayYuziBowls = 0;
    let dayReganBowls = 0;
    let dayBeefBowls = 0;
    let dayPlumCups = 0;
    let dayTakeawayBowls = 0;

    for (const dish of MENU_ITEMS) {
      const base = (baseVolumes[dish.id] || 15) * scaleFactor;
      const wFactor = weather.dishFactors[dish.id] || 1.0;
      const noise = 0.93 + rng() * 0.14;
      const totalQty = Math.max(4, Math.round(base * trendFactor * weekendFactor * wFactor * noise));

      // Split into 堂食 vs 外卖 (rainy days shift more to takeaway)
      const baseTakeawayRatio = dish.id === 'mijiu' ? 0.22 : 0.34;
      const takeawayRatio = Math.min(
        0.58,
        Math.max(0.18, baseTakeawayRatio * (weather.takeawayFactor / weather.dineInFactor))
      );
      const takeawayQty = Math.max(1, Math.round(totalQty * takeawayRatio));
      const dineInQty = Math.max(1, totalQty - takeawayQty);

      if (['yuzi_zhajiangmian', 'reganmian', 'niuroumian'].includes(dish.id)) {
        dayNoodleBowls += dineInQty + takeawayQty;
        dayTakeawayBowls += takeawayQty;
      }
      if (dish.id === 'yuzi_zhajiangmian') dayYuziBowls += dineInQty + takeawayQty;
      if (dish.id === 'reganmian') dayReganBowls += dineInQty + takeawayQty;
      if (dish.id === 'niuroumian') dayBeefBowls += dineInQty + takeawayQty;
      if (dish.id === 'suanmeitang') dayPlumCups += dineInQty + takeawayQty;

      // Dine-in entry
      entries.push({
        id: `${accountId}_sim_${String(seq++).padStart(5, '0')}`,
        accountId,
        date: dateStr,
        createdAt: `${dateStr}T20:15:00+08:00`,
        type: 'revenue',
        itemId: dish.id,
        itemName: dish.name,
        category: dish.category,
        channel: '堂食',
        quantity: dineInQty,
        unit: dish.unit,
        unitPrice: dish.price,
        amount: roundMoney(dineInQty * dish.price),
        source: 'simulated_30d',
        isSimulated: true,
        weatherId,
        note: `[模拟流水] ${shopName} 堂食日结`
      });

      // Takeaway entry
      entries.push({
        id: `${accountId}_sim_${String(seq++).padStart(5, '0')}`,
        accountId,
        date: dateStr,
        createdAt: `${dateStr}T20:30:00+08:00`,
        type: 'revenue',
        itemId: dish.id,
        itemName: dish.name,
        category: dish.category,
        channel: '外卖',
        quantity: takeawayQty,
        unit: dish.unit,
        unitPrice: dish.price,
        amount: roundMoney(takeawayQty * dish.price),
        source: 'simulated_30d',
        isSimulated: true,
        weatherId,
        note: `[模拟流水] ${shopName} 外卖日结`
      });
    }

    // Daily ingredient procurement based on actual daily consumption (realistic ~38-44% food cost)
    const addProcurement = (ingId, qty, unitOverride, priceOverride, noteSuffix = '早市采购') => {
      const ing = INGREDIENT_BY_ID[ingId];
      const unit = unitOverride || ing.purchaseUnit;
      const unitPrice = priceOverride !== undefined ? priceOverride : ing.refUnitPrice;
      const amount = roundMoney(qty * unitPrice);
      entries.push({
        id: `${accountId}_sim_${String(seq++).padStart(5, '0')}`,
        accountId,
        date: dateStr,
        createdAt: `${dateStr}T06:45:00+08:00`,
        type: 'expense',
        itemId: ing.id,
        itemName: ing.name,
        category: ing.category,
        channel: '采购支出',
        quantity: roundMoney(qty),
        unit,
        unitPrice: roundMoney(unitPrice),
        amount,
        source: 'simulated_30d',
        isSimulated: true,
        weatherId,
        note: `[模拟流水] ${noteSuffix}`
      });
    };

    // Fresh noodles every day (1 斤 ≈ 3 碗)
    const noodleJin = Math.max(12, Math.round((dayNoodleBowls / 3) * (0.98 + rng() * 0.08)));
    addProcurement('fresh_noodles', noodleJin, '斤', 4.5, '手工碱面早配');

    // Pork belly for zha-jiang meat sauce every day
    const porkJin = Math.max(6, Math.round((dayYuziBowls * 0.16 + 3) * (0.95 + rng() * 0.1)));
    addProcurement('pork_belly', porkJin, '斤', 16, '鲜五花肉采购');

    // Scallion & fresh vegetables every day
    const vegJin = Math.max(5, Math.round((dayNoodleBowls * 0.075) * (0.95 + rng() * 0.12)));
    addProcurement('scallion_veg', vegJin, '斤', 4, '小葱黄瓜配菜');

    // Fish roe sauce every 2 days
    if (offset % 2 === 0) {
      const roeBoxes = Math.max(2, Math.round((dayYuziBowls * 2) / 20));
      addProcurement('fish_roe_sauce', roeBoxes, '盒', 78, '鱼籽酱料补货');
    }

    // Beef brisket every 2 days
    if (offset % 2 === 1) {
      const beefJin = Math.max(4, Math.round((dayBeefBowls * 2 * 0.22)));
      addProcurement('beef_brisket', beefJin, '斤', 38, '牛腩原料采购');
    }

    // Sesame paste every 4 days
    if (offset % 4 === 0) {
      const pasteBuckets = Math.max(1, Math.round((dayReganBowls * 4 * 0.09) / 10));
      addProcurement('sesame_paste', pasteBuckets, '桶', 120, '纯芝麻酱整桶补货');
    }

    // Plum concentrate every 3 days
    if (offset % 3 === 0) {
      const plumPots = Math.max(2, Math.round((dayPlumCups * 3) / 15));
      addProcurement('plum_concentrate', plumPots, '壶', 28, '酸梅汤原浆补货');
    }

    // Eggs & tofu every 2 days
    if (offset % 2 === 0) {
      addProcurement('eggs_tofu', Math.max(2, Math.round(3 * scaleFactor)), '板', 22, '鸡蛋豆干补货');
    }

    // Takeaway boxes every 3 days
    if (offset % 3 === 1) {
      const boxes = Math.max(1, Math.round((dayTakeawayBowls * 3) / 100));
      addProcurement('takeaway_boxes', boxes, '箱', 85, '汤面分离打包盒');
    }

    // Seasoning & oil every 5 days
    if (offset % 5 === 2) {
      addProcurement('seasoning_oil', Math.max(1, Math.round(2 * scaleFactor)), '桶', 65, '黄豆酱/食用油补货');
    }

    // Utilities every 7 days
    if (offset % 7 === 0) {
      addProcurement('utilities_misc', 1, '项', Math.round(320 * scaleFactor), '门店水电燃气周结');
    }
  }

  return {
    meta: {
      accountId,
      shopName,
      dataSource: 'VIRTUAL_SIMULATED_DATA',
      dataNotice: '本账本初始 30 天流水为系统生成的虚拟模拟经营数据，仅供演示与测试使用。',
      generatedAt: new Date().toISOString(),
      periodStart: shiftDateStr(endDateStr, -(days - 1)),
      periodEnd: endDateStr,
      days
    },
    dailyWeather,
    entries
  };
}
