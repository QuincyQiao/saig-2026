import test from 'node:test';
import assert from 'node:assert/strict';
import { POINTS, POINT_MAP, shotOpts } from '../lib/points.mjs';
import { render, mulberry32 } from '../lib/raster.mjs';
import { analyze, TH } from '../lib/engine.mjs';
import { encodePNG, decodePNG } from '../lib/png.mjs';
import { encodeRGBAWithFilters, toRGBA } from './helpers.mjs';

const shot = (p, sc, n = 0) => render(p.spec, { ...shotOpts(p.id, sc, n), ...p.scenarios[sc].opts });
const EXPECT_TYPE = { missing: 'missing', color: 'color', tilt: 'tilt', shift: 'shift', text: 'text' };

test('全部 20 点位 × 6 类场景：合格/缺项/色偏/歪斜/偏移/错字 判定 100% 准确', () => {
  const confusion = {};
  for (const p of POINTS) {
    for (const [sc, def] of Object.entries(p.scenarios)) {
      for (const n of [0, 1]) {
        const r = analyze(p, shot(p, sc, n));
        confusion[`${sc}->${r.verdict}`] = (confusion[`${sc}->${r.verdict}`] || 0) + 1;
        assert.equal(r.verdict, def.expect, `${p.id}/${sc}#${n} 期望 ${def.expect} 实得 ${r.verdict}：${r.issues.map((i) => i.detail).join('；')}`);
        if (sc === 'ok') assert.equal(r.issues.length, 0, `${p.id} 合格样例不应有差异点`);
        else assert.ok(r.issues.some((i) => i.type === EXPECT_TYPE[sc]), `${p.id}/${sc} 应输出 ${EXPECT_TYPE[sc]} 差异点`);
      }
    }
  }
  assert.equal(confusion['ok->pass'], POINTS.length * 2);
});

test('缺项：输出缺失物料名与数量核对（如灯箱 3→2）并标框', () => {
  const p = POINT_MAP.get('S02');
  const r = analyze(p, shot(p, 'missing'));
  assert.equal(r.verdict, 'missing');
  const miss = r.issues.find((i) => i.type === 'missing');
  assert.equal(miss.key, 'lb3');
  assert.match(miss.detail, /灯箱数量 应有 3 实测 2/);
  assert.deepEqual(miss.bbox.length, 4);
  assert.equal(r.needsReview, true);
});

test('明显与效果图不符：主色调偏差给出期望色与实测色', () => {
  const p = POINT_MAP.get('G03');
  const r = analyze(p, shot(p, 'color'));
  const c = r.issues.find((i) => i.type === 'color');
  assert.equal(r.verdict, 'mismatch');
  assert.match(c.detail, /期望警示橙 #F27A1A，实测接近工程蓝/);
  assert.ok(r.similarity < 60, `整体相似度应明显下降 ${r.similarity}`);
});

test('横幅歪斜：倾角估计误差 ≤ 1.5°', () => {
  for (const id of ['S01', 'S03', 'M03', 'D01']) {
    const p = POINT_MAP.get(id);
    const deg = p.scenarios.tilt.opts.rotate[Object.keys(p.scenarios.tilt.opts.rotate)[0]];
    const r = analyze(p, shot(p, 'tilt'));
    const t = r.issues.find((i) => i.type === 'tilt');
    assert.ok(t, `${id} 应识别歪斜`);
    assert.ok(Math.abs(Math.abs(t.evidence.tiltDeg) - Math.abs(deg)) <= 1.5, `${id} 倾角 ${t.evidence.tiltDeg} vs ${deg}`);
    assert.ok(Math.abs(t.evidence.tiltDeg) > TH.tiltDeg);
  }
});

test('摆位偏移：给出位移量与方向，标框落在实际位置', () => {
  const p = POINT_MAP.get('M01');
  const r = analyze(p, shot(p, 'shift'));
  const s = r.issues.find((i) => i.type === 'shift');
  assert.ok(Math.abs(s.evidence.dx - -60) <= 8, `dx=${s.evidence.dx}`);
  assert.match(s.detail, /左/);
});

test('文字错版：逐字字形核对定位错字位置', () => {
  const p = POINT_MAP.get('G01'); // 江岸冬日市集 → 江岸冬曰市集
  const r = analyze(p, shot(p, 'text'));
  const t = r.issues.find((i) => i.type === 'text');
  assert.ok(t, '应识别错字');
  assert.deepEqual(t.evidence.wrong.map((w) => w.index), [4]);
  assert.match(t.detail, /期望「日」/);
});

test('现场清单项核查：自检未勾选即记缺项', () => {
  const p = POINT_MAP.get('D02');
  const r = analyze(p, shot(p, 'ok'), { [p.checklist[1].id]: false });
  assert.equal(r.verdict, 'missing');
  assert.ok(r.issues.some((i) => i.type === 'checklist' && i.label === p.checklist[1].label));
});

test('换图上传：与点位无关的实拍类图片不会被判合格', () => {
  const rnd = mulberry32(42);
  const img = { width: 400, height: 300, data: new Uint8Array(400 * 300 * 3) };
  for (let y = 0; y < 300; y++) for (let x = 0; x < 400; x++) {
    const i = (y * 400 + x) * 3;
    img.data[i] = 60 + x / 3 + rnd() * 30; img.data[i + 1] = 90 + y / 4 + rnd() * 30; img.data[i + 2] = 120 + rnd() * 40;
  }
  for (const p of POINTS.slice(0, 6)) {
    const r = analyze(p, img);
    assert.notEqual(r.verdict, 'pass', `${p.id} 无关图片不应通过`);
    assert.equal(r.needsReview, true);
  }
  // 用其他点位的合格照片冒充：同样判不符/缺项
  const r2 = analyze(POINT_MAP.get('S01'), shot(POINT_MAP.get('D03'), 'ok'));
  assert.notEqual(r2.verdict, 'pass');
});

test('任意分辨率 RGBA（浏览器 canvas 产物，含 0~4 全部过滤器）可解码并保持判定一致', () => {
  const p = POINT_MAP.get('M02');
  for (const sc of ['ok', 'missing', 'color']) {
    const img = shot(p, sc);
    const png = encodeRGBAWithFilters(640, 480, toRGBA(img, 640, 480));
    const dec = decodePNG(png);
    assert.equal(dec.width, 640);
    assert.equal(analyze(p, dec).verdict, p.scenarios[sc].expect, sc);
  }
});

test('PNG 编解码往返无损，并写入隐式标识', () => {
  const img = shot(POINTS[0], 'ok');
  const dec = decodePNG(encodePNG(img, { AIGC: 'AI合成', Watermark: '内部施工验收留存 · 严禁外传' }));
  assert.deepEqual(Buffer.from(dec.data), Buffer.from(img.data));
  assert.equal(dec.meta.AIGC, 'AI合成');
  assert.equal(dec.meta.Watermark, '内部施工验收留存 · 严禁外传');
  assert.throws(() => decodePNG(Buffer.from('not a png')), /PNG/);
});

test('结果可解释：含阈值、逐元素匹配率、说明文本', () => {
  const p = POINT_MAP.get('S01');
  const r = analyze(p, shot(p, 'ok'));
  assert.equal(r.checks.length, p.spec.elements.length);
  for (const c of r.checks) assert.ok(c.matchRatio >= TH.present, `${c.key} ${c.matchRatio}`);
  assert.ok(r.explain.length >= 4);
  assert.ok(r.similarity >= 80);
  assert.equal(typeof r.thresholds.colorDist, 'number');
});
