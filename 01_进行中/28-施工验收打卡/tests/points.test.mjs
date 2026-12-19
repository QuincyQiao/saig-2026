import test from 'node:test';
import assert from 'node:assert/strict';
import { POINTS, ZONES, CREWS } from '../lib/points.mjs';
import { effectSvg, AIGC_LABEL, WATERMARK } from '../lib/svg.mjs';

test('预置活动布置点位清单 ≥ 18 个，覆盖四大区域', () => {
  assert.ok(POINTS.length >= 18, `点位数 ${POINTS.length}`);
  assert.deepEqual(ZONES, ['主舞台区', '门头签到区', '市集摊位区', '导视牌区']);
  for (const z of ZONES) assert.ok(POINTS.filter((p) => p.zone === z).length >= 4, `${z} 点位不足`);
  assert.equal(new Set(POINTS.map((p) => p.id)).size, POINTS.length, '点位编号唯一');
});

test('每个点位含尺寸、核心物料、预期效果图、负责班组、自检清单', () => {
  for (const p of POINTS) {
    assert.match(p.size, /m/, `${p.id} 尺寸`);
    assert.ok(p.materials.length >= 2, `${p.id} 物料`);
    assert.ok(p.spec.elements.length >= 4, `${p.id} 效果图元素`);
    assert.ok(CREWS.some((c) => c.code === p.crew), `${p.id} 负责班组`);
    assert.ok(p.checklist.length >= 3, `${p.id} 清单`);
    assert.ok(['ok', 'missing', 'color', 'tilt', 'shift', 'text'].every((k) => p.scenarios[k]), `${p.id} 场景`);
  }
});

test('全部人员为虚拟施工班组代号（无真实姓名）', () => {
  for (const c of CREWS) assert.match(c.code, /^TB-\d{2}$/);
  for (const p of POINTS) assert.match(p.crew, /^TB-\d{2}$/);
});

test('效果图带 AI 生成合成内容显式+隐式标识，并带防外传水印', () => {
  const svg = effectSvg(POINTS[0], 'P28-JA');
  assert.ok(svg.includes(AIGC_LABEL), '显式标识');
  assert.match(svg, /<metadata>.*"aigc":true.*<\/metadata>/s, '隐式标识');
  assert.ok(svg.includes('人工智能生成合成内容标识办法'));
  assert.ok(svg.includes(WATERMARK), '水印');
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(svg), '无外部资源引用');
});
