import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSimulatedLedger } from '../src/seed.mjs';
import {
  buildDailyReport,
  buildWeeklyReport,
  queryDrilldown,
  buildPrepAdvice
} from '../src/analytics.mjs';
import { checkCompliancePayload } from '../src/compliance.mjs';

const ledger = generateSimulatedLedger({
  accountId: 'owner_taoxianju_main',
  shopName: '陶仙居鱼籽炸酱面 · 户部巷主店',
  seed: 202618,
  scaleFactor: 1.0,
  endDateStr: '2026-12-18',
  days: 30
});

test('30-day simulated ledger covers 30 calendar days and is clearly marked as virtual simulated data', () => {
  assert.equal(ledger.meta.dataSource, 'VIRTUAL_SIMULATED_DATA');
  assert.equal(ledger.meta.days, 30);
  const distinctDates = new Set(ledger.entries.map((e) => e.date));
  assert.equal(distinctDates.size, 30);
  assert.ok(ledger.entries.every((e) => e.isSimulated === true));
  assert.ok(ledger.entries.some((e) => e.type === 'revenue' && e.channel === '堂食'));
  assert.ok(ledger.entries.some((e) => e.type === 'revenue' && e.channel === '外卖'));
  assert.ok(ledger.entries.some((e) => e.type === 'expense'));
});

test('daily and weekly report aggregates reconcile to the exact cent with raw ledger entries & drilldown', () => {
  const daily = buildDailyReport(ledger, '2026-12-18');
  const rawDay = ledger.entries.filter((e) => e.date === '2026-12-18');
  const expectedDayRev =
    rawDay.filter((e) => e.type === 'revenue').reduce((s, e) => s + Math.round(e.amount * 100), 0) / 100;
  const expectedDayExp =
    rawDay.filter((e) => e.type === 'expense').reduce((s, e) => s + Math.round(e.amount * 100), 0) / 100;

  assert.equal(daily.summary.revenue, expectedDayRev);
  assert.equal(daily.summary.expense, expectedDayExp);
  assert.equal(daily.summary.netProfit, Math.round((expectedDayRev - expectedDayExp) * 100) / 100);
  assert.equal(
    Math.round((daily.summary.dineInRevenue + daily.summary.takeawayRevenue) * 100),
    Math.round(daily.summary.revenue * 100)
  );

  // Drilldown verification for daily revenue
  const dayDrill = queryDrilldown(ledger, { date: '2026-12-18', type: 'revenue' });
  assert.equal(dayDrill.revenueTotal, daily.summary.revenue);

  // Weekly report verification (2026-12-12 .. 2026-12-18)
  const weekly = buildWeeklyReport(ledger, '2026-12-18');
  assert.equal(weekly.startDate, '2026-12-12');
  assert.equal(weekly.endDate, '2026-12-18');
  assert.equal(weekly.dailySeries.length, 7);

  const seriesRevSum =
    weekly.dailySeries.reduce((s, d) => s + Math.round(d.revenue * 100), 0) / 100;
  const seriesExpSum =
    weekly.dailySeries.reduce((s, d) => s + Math.round(d.expense * 100), 0) / 100;

  assert.equal(weekly.summary.revenue, seriesRevSum);
  assert.equal(weekly.summary.expense, seriesExpSum);

  // Dish ranking sum equals total weekly revenue
  const dishSum =
    weekly.summary.dishRanking.reduce((s, d) => s + Math.round(d.revenue * 100), 0) / 100;
  assert.equal(dishSum, weekly.summary.revenue);

  // Drilldown for top dish matches ranking revenue exactly
  const topDish = weekly.summary.dishRanking[0];
  const dishDrill = queryDrilldown(ledger, {
    startDate: weekly.startDate,
    endDate: weekly.endDate,
    type: 'revenue',
    itemId: topDish.itemId
  });
  assert.equal(dishDrill.revenueTotal, topDish.revenue);
  assert.equal(dishDrill.totalQuantity, topDish.quantity);
});

test('weather-linked prep advice provides explainable rationales, confidence intervals, and directional sensitivity', () => {
  // 2026-12-19 is Saturday (weekend), 2026-12-22 is Tuesday (weekday)
  const satRainy = buildPrepAdvice(ledger, { weather: 'rainy', targetDate: '2026-12-19' });
  const tueSunny = buildPrepAdvice(ledger, { weather: 'sunny_warm', targetDate: '2026-12-22' });
  const satHot = buildPrepAdvice(ledger, { weather: 'hot_sunny', targetDate: '2026-12-19' });
  const satCool = buildPrepAdvice(ledger, { weather: 'cloudy_cool', targetDate: '2026-12-19' });

  assert.equal(satRainy.isWeekend, true);
  assert.equal(satRainy.targetWeekdayLabel, '周六');
  assert.ok(satRainy.headline.length > 25);
  assert.ok(satRainy.recommendations.length >= 6);

  for (const rec of satRainy.recommendations) {
    assert.ok(rec.recommendedQty > 0);
    assert.ok(rec.confidenceInterval.low <= rec.recommendedQty);
    assert.ok(rec.confidenceInterval.high >= rec.recommendedQty);
    assert.ok(rec.reason.length >= 18, `Reason too short for ${rec.name}`);
  }

  // Weekend increases noodle demand compared to weekday
  const satNoodles = satRainy.recommendations.find((r) => r.ingredientId === 'fresh_noodles');
  const tueNoodles = tueSunny.recommendations.find((r) => r.ingredientId === 'fresh_noodles');
  assert.ok(
    satNoodles.recommendedQty > tueNoodles.recommendedQty,
    `Expected Saturday noodles (${satNoodles.recommendedQty}) > Tuesday (${tueNoodles.recommendedQty})`
  );

  // Rainy Saturday increases takeaway boxes compared to sunny warm weekday
  const satRainyBoxes = satRainy.recommendations.find((r) => r.ingredientId === 'takeaway_boxes');
  const tueSunnyBoxes = tueSunny.recommendations.find((r) => r.ingredientId === 'takeaway_boxes');
  assert.ok(
    satRainyBoxes.recommendedQty > tueSunnyBoxes.recommendedQty,
    `Expected rainy Saturday boxes (${satRainyBoxes.recommendedQty}) > sunny Tuesday (${tueSunnyBoxes.recommendedQty})`
  );

  // Hot weather increases 酸梅汤原浆 vs cool weather; cool weather increases 牛腩 vs hot weather
  const hotPlum = satHot.recommendations.find((r) => r.ingredientId === 'plum_concentrate');
  const coolPlum = satCool.recommendations.find((r) => r.ingredientId === 'plum_concentrate');
  assert.ok(hotPlum.recommendedQty > coolPlum.recommendedQty);

  const hotBeef = satHot.recommendations.find((r) => r.ingredientId === 'beef_brisket');
  const coolBeef = satCool.recommendations.find((r) => r.ingredientId === 'beef_brisket');
  assert.ok(coolBeef.recommendedQty > hotBeef.recommendedQty);

  // Compliance check on all generated advice payloads
  for (const payload of [satRainy, tueSunny, satHot, satCool]) {
    const check = checkCompliancePayload(payload);
    assert.equal(check.ok, true, `Prep advice violated compliance: ${JSON.stringify(check.violations)}`);
  }
});
