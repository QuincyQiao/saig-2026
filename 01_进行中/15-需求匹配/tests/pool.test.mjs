import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_STUDENTS } from '../lib/students.mjs';
import { BUILDINGS, getBuilding, distanceMeters } from '../lib/campus.mjs';
import { CATEGORY_IDS } from '../lib/domain.mjs';
import { guardStudent, scanPrivacy } from '../lib/guard.mjs';

test('虚拟同学池至少 24 名，且 id 唯一', () => {
  assert.ok(SEED_STUDENTS.length >= 24);
  assert.equal(new Set(SEED_STUDENTS.map((s) => s.id)).size, SEED_STUDENTS.length);
});

test('每名同学特征完整：楼栋坐标/空闲时段/意愿偏好/信用/响应率/冷却/每日配额', () => {
  for (const s of SEED_STUDENTS) {
    assert.ok(getBuilding(s.building), `${s.id} 楼栋存在`);
    assert.ok(Array.isArray(s.slots) && s.slots.length >= 1);
    for (const [a, b] of s.slots) assert.match(a, /^\d{2}:\d{2}$/), assert.match(b, /^\d{2}:\d{2}$/), assert.ok(a < b);
    assert.ok(Object.keys(s.prefs).length >= 1);
    for (const [k, v] of Object.entries(s.prefs)) assert.ok(CATEGORY_IDS.includes(k)) , assert.ok(v >= 0 && v <= 1);
    assert.ok(s.credit >= 0 && s.credit <= 100);
    assert.ok(s.rr >= 0 && s.rr <= 1);
    assert.ok(Number.isInteger(s.quota) && s.quota >= 1);
    assert.ok(Number.isInteger(s.cooldown) && s.cooldown >= 0);
  }
});

test('池子有多样性：覆盖多个区域、距离跨度大、意愿覆盖全部类别', () => {
  const zones = new Set(SEED_STUDENTS.map((s) => getBuilding(s.building).zone));
  assert.ok(zones.size >= 4);
  const ds = SEED_STUDENTS.map((s) => distanceMeters(s.building, 'MH4'));
  assert.ok(Math.max(...ds) - Math.min(...ds) > 800, '距离跨度 >800m');
  const cats = new Set(SEED_STUDENTS.flatMap((s) => Object.keys(s.prefs)));
  for (const c of CATEGORY_IDS) assert.ok(cats.has(c), `有人常接 ${c}`);
  assert.ok(new Set(SEED_STUDENTS.map((s) => s.credit)).size >= 10);
});

test('全部为「虚拟同学」：名称前缀、虚拟标记、无真实信息', () => {
  for (const s of SEED_STUDENTS) {
    assert.match(s.name, /^虚拟同学·/);
    assert.equal(s.virtual, true);
    assert.equal(guardStudent(s).ok, true, `${s.id} 通过红线检查`);
    assert.deepEqual(scanPrivacy(JSON.stringify(s)), []);
  }
  for (const b of BUILDINGS) assert.doesNotMatch(b.name, /\d{3,4}(室|房)/, '楼栋不精确到门牌');
});
