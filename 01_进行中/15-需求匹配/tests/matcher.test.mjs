import test from 'node:test';
import assert from 'node:assert/strict';
import { WEIGHTS } from '../lib/domain.mjs';
import { scoreStudent, planRound, timeFit, distanceScore, explain } from '../lib/matcher.mjs';
import { parseRequestText } from '../lib/parse.mjs';
import { SEED_STUDENTS } from '../lib/students.mjs';

const req = { category: 'food', building: 'MH4', window: { start: '12:00', end: '13:00' } };
const base = { id: 'X', name: '虚拟同学·测试豚', building: 'MH4', slots: [['12:00', '13:00']], prefs: { food: 1 }, helpful: 0.3, credit: 100, rr: 1, quota: 5, cooldown: 0, used: 0 };

test('四维权重为 距离30% / 空闲25% / 意愿25% / 信用20%', () => {
  assert.deepEqual({ ...WEIGHTS }, { distance: 0.3, time: 0.25, willing: 0.25, credit: 0.2 });
  const sc = scoreStudent({ ...base, building: 'MH4' }, req);
  assert.equal(sc.parts.distance, 30);
  assert.equal(sc.parts.time, 25);
  assert.equal(sc.parts.willing, 25);
  assert.equal(sc.parts.credit, 20);
  assert.equal(sc.total, 100);
});

test('单维度单调：更近/时段更合/更愿意/信用更高 → 总分更高', () => {
  const s = (o) => scoreStudent({ ...base, ...o }, req).total;
  assert.ok(s({ building: 'MH4' }) > s({ building: 'QY5' }));
  assert.ok(s({ slots: [['12:00', '13:00']] }) > s({ slots: [['12:30', '14:00']] }));
  assert.ok(s({ slots: [['12:30', '14:00']] }) > s({ slots: [['15:00', '16:00']] }));
  assert.ok(s({ prefs: { food: 0.9 } }) > s({ prefs: { food: 0.4 } }));
  assert.ok(s({ credit: 98 }) > s({ credit: 70 }));
  assert.ok(s({ rr: 0.95 }) > s({ rr: 0.5 }));
  assert.ok(distanceScore(0) === 1 && distanceScore(2000) === 0);
  assert.equal(timeFit([['11:00', '14:00']], req.window).frac, 1);
});

test('排序按加权总分降序，理由为可读人话', () => {
  const pool = SEED_STUDENTS.map((s) => ({ ...s }));
  const plan = planRound(pool, req, {});
  assert.ok(plan.candidates.length >= 1 && plan.candidates.length <= 3);
  for (let i = 1; i < plan.candidates.length; i++) assert.ok(plan.candidates[i - 1].score >= plan.candidates[i].score);
  const top = plan.candidates[0];
  assert.equal(top.studentId, 'VS01', '同楼、饭点空闲、常接带饭、信用98的青柠豚排第一');
  assert.match(top.reasonText, /薄荷苑4栋/);
  assert.match(top.reasonText, /12:00-13:00|11:40-13:30/);
  assert.match(top.reasonText, /常接带饭互助/);
  assert.match(top.reasonText, /信用98分/);
  assert.match(top.reasonText, /最大优势/);
  const sum = Object.values(top.breakdown).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - top.score) < 0.21, '分项拆解之和等于总分');
});

test('理由覆盖距离（米/步行分钟）、空闲时段、意愿、信用四个维度', () => {
  const st = { ...base, building: 'MH7', slots: [['12:10', '13:40']], prefs: { food: 0.7 }, credit: 95, rr: 0.9 };
  const sc = scoreStudent(st, req);
  const bits = explain(st, req, sc);
  assert.equal(bits.length, 4);
  assert.match(bits[0], /距薄荷苑4栋仅\d+m（步行约\d+分钟）/);
  assert.match(bits[1], /12:10-13:40空闲/);
  assert.match(bits[2], /愿意接带饭/);
  assert.match(bits[3], /信用95分·响应率90%/);
});

test('未入选同学都有原因（延后/超半径/没空/意愿低/配额/冷却/发起人）', () => {
  const pool = SEED_STUDENTS.map((s) => ({ ...s }));
  pool[1] = { ...pool[1], used: pool[1].quota }; // 配额满
  const plan = planRound(pool, { ...req, requesterId: 'VS09' }, {});
  assert.equal(plan.candidates.length + plan.excluded.length, pool.length);
  for (const x of plan.excluded) assert.ok(x.reason && x.reason.length > 4, x.studentId);
  const codes = new Set(plan.excluded.map((x) => x.code));
  for (const c of ['quota', 'cooldown', 'self']) assert.ok(codes.has(c), c);
  assert.ok(codes.has('radius') || codes.has('time') || codes.has('rank'));
  assert.match(plan.excluded.find((x) => x.code === 'quota').reason, /配额用尽/);
  assert.match(plan.excluded.find((x) => x.code === 'cooldown').reason, /冷却/);
});

test('求助文本解析：类别/地点/时段/积分', () => {
  const p = parseRequestText('中午12:00-13:00帮我从薄荷食堂带份饭到薄荷苑4栋，10积分');
  assert.equal(p.category, 'food');
  assert.equal(p.building, 'MH4');
  assert.deepEqual([p.window.start, p.window.end], ['12:00', '13:00']);
  assert.equal(p.points, 10);
  assert.equal(parseRequestText('电脑蓝屏了，青柚苑5栋').category, 'tech');
  assert.equal(parseRequestText('去驿站取快递').category, 'parcel');
  assert.equal(parseRequestText('晚上帮我讲高数').window.start, '19:00');
  assert.equal(parseRequestText('下午3点半借个伞').window.start, '15:30');
  const p2 = parseRequestText('今晚9点前去图书馆借书，给15分');
  assert.equal(p2.category, 'lend');
  assert.equal(p2.building, 'LIB');
  assert.equal(p2.window.end, '21:00');
  assert.equal(p2.window.start, '20:00');
  assert.equal(p2.points, 15);
  assert.equal(parseRequestText('帮买杯瑞幸生椰拿铁送到东区宿舍，十积分').category, 'food');
  assert.equal(parseRequestText('帮买杯瑞幸生椰拿铁送到东区宿舍，十积分').building, 'QY2');
  assert.equal(parseRequestText('帮买杯瑞幸生椰拿铁送到东区宿舍，十积分').points, 10);
  const p3 = parseRequestText('下晚自习帮我去图书馆打印实验报告，给二十五积分');
  assert.equal(p3.category, 'print');
  assert.equal(p3.building, 'LIB');
  assert.equal(p3.window.start, '21:15');
  assert.equal(p3.points, 25);
  assert.equal(parseRequestText('下午两点半帮我到薄荷食堂买份热干面').window.start, '14:30');
});

test('截止时间向前匹配；改口和积分冲突单独核对',()=>{
  const a=parseRequestText('不是下午三点，改成五点前送到图书馆，预算8积分，改成5积分')
  assert.deepEqual([a.window.start,a.window.end,a.points],['16:00','17:00',5])
  assert.ok(parseRequestText('帮我带杯咖啡，三积分或者五积分').conflict)
  assert.ok(parseRequestText('帮我拿资料，51积分，改成5积分').conflict)
})
