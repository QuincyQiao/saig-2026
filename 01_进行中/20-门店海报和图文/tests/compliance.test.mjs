import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkText, checkDeep, assertCompliant, ComplianceError, normalize, checkOriginalSVG } from '../lib/compliance.mjs';
import { DEFAULT_COPY } from '../lib/copy.mjs';

const words = (t) => checkText(t).map((h) => h.word);

test('红线1：极限词全部拦截（最正宗/第一/顶级/绝对/独家秘方/最X）', () => {
  for (const t of ['武汉最正宗的炸酱面', '全城第一碗', '顶级鱼籽', '绝对好吃', '独家秘方炸酱', '独家配方', '最好吃的面', '最便宜', '正宗老汉口', 'No.1 面馆', 'TOP1 面馆', '百年老字号', '必吃面馆']) {
    assert.ok(checkText(t).length > 0, `应拦截：${t}`);
    assert.ok(checkText(t).every((h) => h.category && h.law), '命中需带类别与法规依据');
  }
});

test('红线1：医疗/养生/功效类说法全部拦截', () => {
  for (const t of ['养胃面', '吃了能降脂', '抗衰老', '养生汤', '酸梅汤消暑解暑', '提高免疫力', '鱼籽富含DHA补脑', '开胃又健脾', '健康营养']) {
    assert.ok(checkText(t).length > 0, `应拦截：${t}`);
  }
  assert.ok(checkText('鱼籽补脑').some((h) => h.category === '医疗/养生/功效词'));
});

test('红线1：假评价 / 刷好评拦截', () => {
  for (const t of ['顾客好评如潮', '五星好评返现', '网友说太好吃了', '月售 3000 份', '强烈推荐', '刷单']) {
    assert.ok(checkText(t).some((h) => h.category === '假评价/刷好评'), `应拦截：${t}`);
  }
});

test('红线2：明星肖像 / 他人作品相关表述拦截', () => {
  assert.ok(checkText('明星同款鱼籽面').some((h) => h.category === '明星肖像/他人作品'));
  assert.ok(checkText('某明星代言').length > 0);
});

test('绕过防护：空格、全角、分隔符插入同样命中', () => {
  assert.deepEqual(words('最 正 宗').includes('最正宗'), true);
  assert.ok(words('第-一').includes('第一'));
  assert.ok(words('ＮＯ．１').length > 0, '全角 NO.1');
  assert.ok(words('降　脂').includes('降脂'), '全角空格');
  assert.equal(normalize('ＡＢＣ'), 'abc');
});

test('合规文案不误伤：默认全部文案 0 命中', () => {
  assert.deepEqual(checkDeep(DEFAULT_COPY), []);
  for (const t of ['一碗滚烫的江城老味道', '晨起一碗热干面', '鲜卤配酸梅汤', '金黄鱼籽，入口轻轻爆开', '辣度可选：不辣 / 微辣 / 中辣']) assert.deepEqual(checkText(t), [], t);
});

test('assertCompliant 抛出 422 ComplianceError 并给出路径', () => {
  assert.throws(() => assertCompliant({ poster1: { titleB: '武汉最正宗' } }), (e) => {
    assert.ok(e instanceof ComplianceError);
    assert.equal(e.status, 422);
    assert.equal(e.hits[0].where, 'poster1.titleB');
    return true;
  });
  assert.equal(assertCompliant('一碗热干面'), true);
});

test('原创性检查：拒绝位图、外链、缺少声明的 SVG', () => {
  assert.ok(checkOriginalSVG('<svg><image href="star.jpg"/></svg>').length >= 2);
  assert.ok(checkOriginalSVG('<svg><use href="https://x.com/a.svg#a"/>原创矢量声明</svg>').some((s) => s.includes('外部链接')));
  assert.deepEqual(checkOriginalSVG('<svg><use href="#g1"/>原创矢量声明</svg>'), []);
});
