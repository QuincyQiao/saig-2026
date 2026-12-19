import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_REQUESTS } from '../lib/scenarios.mjs';
import { newEngine } from './helpers.mjs';

test('内置 10 条现场求助：平均成交轮次 ≤3，且每轮 ≤3 人', () => {
  const e = newEngine();
  assert.equal(DEMO_REQUESTS.length, 10);
  const r = e.stressTest();
  assert.equal(r.valid, 10);
  assert.ok(r.avgRounds <= 3, `avg=${r.avgRounds}`);
  assert.ok(r.hitRate >= 90, `hit=${r.hitRate}`);
  assert.ok(r.maxPerRound <= 3);
  for (const x of r.results) for (const t of x.trace) assert.ok(t.picks.length <= 3);
  assert.equal(r.pass, true);
  assert.ok(r.saved > 150, '相比群发省下大量打扰');
});

test('结果稳定可复现，且压测在沙箱运行不污染现场数据', () => {
  const e = newEngine();
  const a = e.stressTest();
  const b = e.stressTest();
  assert.deepEqual(a.results.map((x) => x.round), b.results.map((x) => x.round));
  assert.equal(e.state.requests.length, 0);
  assert.ok(e.state.students.every((s) => s.used === 0));
});

test('高压模式（接单率×0.7）仍平均 ≤3 轮', () => {
  const r = newEngine().stressTest(null, { busy: true });
  assert.ok(r.avgRounds <= 3, `avg=${r.avgRounds}`);
});

test('导师现场随意改写的 10 条求助（多种类别/地点/时段）平均 ≤3 轮', () => {
  const cats = ['带饭', '取快递', '打印讲义', '讲高数作业', '修电脑', '搬箱子', '夜跑', '借充电宝'];
  const bl = ['薄荷苑1栋', '青柚苑5栋', '云杉苑8栋', '星湖苑6栋', '创客楼', '体育馆', '豚豚图书馆'];
  const e = newEngine();
  let total = 0;
  const N = 20;
  for (let k = 0; k < N; k++) {
    const lines = Array.from({ length: 10 }, (_, i) => {
      const h = ((k * 7 + i * 3) % 15) + 7;
      return `${cats[(k + i) % 8]} ${bl[(k * 3 + i) % 7]} ${h}:00-${h + 1}:00`;
    });
    const r = e.stressTest(lines);
    assert.ok(r.avgRounds <= 3, `batch ${k} avg=${r.avgRounds}`);
    assert.ok(r.maxPerRound <= 3);
    total += r.avgRounds;
  }
  assert.ok(total / N <= 2, `overall=${total / N}`);
});

test('压测台中含红线内容的求助被拦截、不参与派单', () => {
  const r = newEngine().stressTest(['帮我带饭 13812345678', '中午帮我带份饭到薄荷苑4栋', '给你20元帮我取快递']);
  assert.equal(r.blocked, 2);
  assert.equal(r.valid, 1);
  assert.ok(r.results[0].blocked && r.results[2].blocked);
});
