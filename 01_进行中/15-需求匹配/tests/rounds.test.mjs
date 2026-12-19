import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CANDIDATES_PER_ROUND, LEVELS } from '../lib/domain.mjs';
import { clampMaxCandidates, planRound } from '../lib/matcher.mjs';
import { SEED_STUDENTS } from '../lib/students.mjs';
import { newEngine } from './helpers.mjs';

test('硬上限常量为 3，钳制函数对任意输入都 ≤3', () => {
  assert.equal(MAX_CANDIDATES_PER_ROUND, 3);
  for (const v of [3, 4, 10, 24, 999, '50', Infinity]) {
    const c = clampMaxCandidates(v);
    assert.ok(c.value <= 3);
    if (Number(v) > 3) assert.equal(c.clamped, true);
  }
  assert.equal(clampMaxCandidates(undefined).value, 3);
  assert.equal(clampMaxCandidates(-5).value, 1);
  assert.equal(clampMaxCandidates('abc').value, 3);
  assert.equal(clampMaxCandidates(2).value, 2);
});

test('planRound 即使传 100 也最多返回 3 人', () => {
  const plan = planRound(SEED_STUDENTS.map((s) => ({ ...s })), { category: 'food', building: 'LIB', window: { start: '12:00', end: '13:00' } }, { maxCandidates: 100 });
  assert.equal(plan.candidates.length, 3);
  assert.equal(plan.clamped, true);
});

test('每轮 ≤3、自动排除已询问者、逐轮扩圈直至全校，并统计钳制拦截', () => {
  const e = newEngine();
  const rq = e.createRequest({ text: '中午12:00-13:00帮我带份饭到薄荷苑4栋' });
  const asked = new Set();
  let prevLevel = 0;
  let prevRadius = 0;
  for (let i = 0; i < 4; i++) {
    const { round } = e.dispatchRound(rq.id, 10);
    assert.ok(round.candidates.length <= 3 && round.candidates.length >= 1);
    assert.equal(round.clamped, true);
    for (const c of round.candidates) {
      assert.ok(!asked.has(c.studentId), '同一求助不重复询问');
      asked.add(c.studentId);
    }
    assert.ok(round.level > prevLevel || round.level === LEVELS.length, '每轮扩圈');
    const radius = round.radius ?? Infinity;
    assert.ok(radius >= prevRadius);
    prevLevel = round.level;
    prevRadius = radius;
    for (const c of round.candidates) e.respond(rq.id, c.studentId, 'decline');
  }
  assert.equal(e.stats().clampBlocks, 4);
  assert.equal(e.stats().maxPerRound, 3);
});

test('未接单自动扩圈递补：第1轮全拒/超时 → 第2轮换一批且半径更大', () => {
  const e = newEngine();
  const rq = e.createRequest({ text: '打印讲义 青柚苑2栋 09:00-10:00' });
  const r1 = e.dispatchRound(rq.id).round;
  e.respond(rq.id, r1.candidates[0].studentId, 'decline');
  // 其余不回复，直接点下一轮 → 视为超时
  const r2 = e.dispatchRound(rq.id).round;
  assert.ok(r1.candidates.slice(1).every((c) => c.status === 'timeout'));
  assert.ok(r2.level > r1.level);
  assert.ok((r2.radius ?? Infinity) > r1.radius);
  const ids1 = new Set(r1.candidates.map((c) => c.studentId));
  assert.ok(r2.candidates.every((c) => !ids1.has(c.studentId)));
  assert.ok(r2.excluded.some((x) => x.code === 'asked' && /第1轮已询问/.test(x.reason)));
  e.respond(rq.id, r2.candidates[0].studentId, 'accept');
  assert.equal(e.getRequest(rq.id).status, 'matched');
  assert.equal(e.getRequest(rq.id).matched.round, 2);
  assert.throws(() => e.dispatchRound(rq.id), (err) => err.status === 409, '成交后不再打扰');
});

test('抗骚扰配额：被问次数计入每日配额，用尽后不再被派', () => {
  const e = newEngine();
  const target = e.state.students.find((s) => s.id === 'VS01');
  target.used = target.quota;
  const rq = e.createRequest({ text: '中午12:00-13:00帮我带份饭到薄荷苑4栋' });
  const { round } = e.dispatchRound(rq.id);
  assert.ok(!round.candidates.some((c) => c.studentId === 'VS01'));
  assert.ok(round.excluded.some((x) => x.studentId === 'VS01' && x.code === 'quota'));
  for (const c of round.candidates) assert.equal(e.state.students.find((s) => s.id === c.studentId).used, 1);
});

test('冷却：近 3 条求助内已被问 2 次的同学暂不打扰', () => {
  const e = newEngine();
  const st = () => e.listStudents().find((s) => s.id === 'VS23');
  assert.equal(st().cooling, true, '种子数据中紫苏豚刚连续帮过忙');
  for (let i = 0; i < 3; i++) e.createRequest({ text: `借个充电宝 第${i}次` });
  assert.equal(st().cooling, false, '过了冷却窗口后恢复');
});

test('防骚扰统计：相比全员群发节省的打扰次数', () => {
  const e = newEngine();
  const rq = e.createRequest({ text: '中午12:00-13:00帮我带份饭到薄荷苑4栋' });
  e.autoMatch(rq.id);
  const s = e.stats();
  assert.equal(s.broadcastWould, 24);
  assert.ok(s.asked >= 1 && s.asked <= 3 * e.getRequest(rq.id).rounds.length);
  assert.equal(s.saved, s.broadcastWould - s.asked);
  assert.ok(s.savedPct > 50);
});
