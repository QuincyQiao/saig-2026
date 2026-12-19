import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSpokenNumber,
  parseMoneyPhrase,
  parseVoiceUtterance,
  SAMPLE_UTTERANCES
} from '../src/voice-parser.mjs';

test('parseSpokenNumber handles colloquial Chinese numbers accurately', () => {
  assert.equal(parseSpokenNumber('三十八'), 38);
  assert.equal(parseSpokenNumber('两'), 2);
  assert.equal(parseSpokenNumber('俩'), 2);
  assert.equal(parseSpokenNumber('半'), 0.5);
  assert.equal(parseSpokenNumber('十几'), 15);
  assert.equal(parseSpokenNumber('一百二'), 120);
  assert.equal(parseSpokenNumber('二百四'), 240);
  assert.equal(parseSpokenNumber('二百零五'), 205);
  assert.equal(parseSpokenNumber('一千五'), 1500);
  assert.equal(parseSpokenNumber('12.5'), 12.5);
});

test('parseMoneyPhrase parses yuan/kuai/mao/half expressions accurately', () => {
  assert.equal(parseMoneyPhrase('二百四十块')?.amount, 240);
  assert.equal(parseMoneyPhrase('三块五')?.amount, 3.5);
  assert.equal(parseMoneyPhrase('四块半')?.amount, 4.5);
  assert.equal(parseMoneyPhrase('十八块五')?.amount, 18.5);
  assert.equal(parseMoneyPhrase('五毛')?.amount, 0.5);
  assert.equal(parseMoneyPhrase('44.5元')?.amount, 44.5);
});

test('12 representative spoken bookkeeping utterances achieve >= 90% accuracy (target 12/12)', () => {
  assert.ok(SAMPLE_UTTERANCES.length >= 12, 'At least 12 spoken test utterances required');

  let passedCount = 0;
  const failures = [];

  for (const sample of SAMPLE_UTTERANCES) {
    const parsed = parseVoiceUtterance(sample.transcript, { date: '2026-12-18' });
    const countOk = parsed.items.length === sample.expected.itemCount;
    const revOk = Math.abs(parsed.summary.revenueTotal - sample.expected.revenueTotal) < 0.01;
    const expOk = Math.abs(parsed.summary.expenseTotal - sample.expected.expenseTotal) < 0.01;
    const channelOk = sample.expected.channel
      ? parsed.items.every((i) => i.type !== 'revenue' || i.channel === sample.expected.channel)
      : true;

    if (countOk && revOk && expOk && channelOk) {
      passedCount += 1;
    } else {
      failures.push({
        id: sample.id,
        transcript: sample.transcript,
        expected: sample.expected,
        actual: {
          itemCount: parsed.items.length,
          revenueTotal: parsed.summary.revenueTotal,
          expenseTotal: parsed.summary.expenseTotal,
          items: parsed.items.map((i) => `${i.type}:${i.itemName}x${i.quantity}=${i.amount}(${i.channel})`)
        }
      });
    }
  }

  const accuracy = passedCount / SAMPLE_UTTERANCES.length;
  assert.equal(
    failures.length,
    0,
    `Expected 12/12 spoken accuracy, got ${passedCount}/${SAMPLE_UTTERANCES.length}. Failures:\n${JSON.stringify(failures, null, 2)}`
  );
  assert.ok(accuracy >= 0.9, `Accuracy ${accuracy} must be >= 0.90`);
});

test('mixed revenue and expense utterance separates types, items, and channels cleanly', () => {
  const res = parseVoiceUtterance(
    '今天卖了三十八碗鱼籽炸酱面、十五碗热干面、二十杯酸梅汤，另外早上进货五花肉花了二百四、手工碱面一百二',
    { date: '2026-12-18' }
  );
  assert.equal(res.ok, true);
  assert.equal(res.items.length, 5);
  assert.equal(res.items.filter((i) => i.type === 'revenue').length, 3);
  assert.equal(res.items.filter((i) => i.type === 'expense').length, 2);
  assert.equal(res.summary.revenueTotal, 1146);
  assert.equal(res.summary.expenseTotal, 360);
  assert.equal(res.summary.netTotal, 786);
});

test('comma-separated standalone summary clause reconciles prior item without double counting', () => {
  const r1 = parseVoiceUtterance('今天卖了八十五碗鱼籽炸酱面，收了二千零四十块', { date: '2026-12-18' });
  assert.equal(r1.items.length, 1);
  assert.equal(r1.summary.revenueTotal, 2040);

  const r2 = parseVoiceUtterance('下午进货五花肉二十斤，花了三百六十块', { date: '2026-12-18' });
  assert.equal(r2.items.length, 1);
  assert.equal(r2.summary.expenseTotal, 360);

  const r3 = parseVoiceUtterance(
    '卖了一百二十碗招牌炸酱面，进账两千八百八，买小葱香菜花了四十五块五',
    { date: '2026-12-18' }
  );
  assert.equal(r3.items.length, 2);
  assert.equal(r3.summary.revenueTotal, 2880);
  assert.equal(r3.summary.expenseTotal, 45.5);
});

test('noisy ASR homophones and colloquial fillers resolve accurately 10/10', () => {
  const noisyCases = [
    ['呃那个今天卖了二十碗鱼子杂酱面和十碗热甘面', 20 * 22 + 10 * 10, 0],
    ['中午美团儿外卖出了十五碗渔籽炸酱面，然后的话实收三百二', 320, 0],
    ['早上进货午花肉十斤花了二百一，手工简面五十块', 0, 260],
    ['饿了吗外卖走了八碗红少牛肉面和十杯酸眉汤', 8 * 24 + 10 * 8, 0],
    ['晚市堂食卖了十二份三先豆皮、六碗淡酒、俩鲁蛋', 12 * 12 + 6 * 6 + 2 * 3, 0],
    ['买了一桶纯芝麻将一百二十块，换液化汽九十五块', 0, 215],
    ['下午卖了十六份秘鲁豆干和五杯酸梅糖', 16 * 5 + 5 * 8, 0],
    ['进了二十斤先面条花了九十块，牛南五斤一百九', 0, 280],
    ['那个啥早上采购小葱三斤半花了十四块，鸡蛋两板四十四块五', 0, 58.5],
    ['今天全天卖了三十碗于子炸酱面，又进了五斤牛栏一百八十块', 30 * 22, 180]
  ];
  for (const [text, expRev, expExp] of noisyCases) {
    const res = parseVoiceUtterance(text, { date: '2026-12-18' });
    assert.equal(res.ok, true, text);
    assert.ok(Math.abs(res.summary.revenueTotal - expRev) < 0.01, `${text}: rev ${res.summary.revenueTotal} != ${expRev}`);
    assert.ok(Math.abs(res.summary.expenseTotal - expExp) < 0.01, `${text}: exp ${res.summary.expenseTotal} != ${expExp}`);
  }
});
