import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_COPY, validateStructure, comboDetail, assertCopy, mergePatch } from '../lib/copy.mjs';
import { svgFor, xhsPostText } from '../lib/render.mjs';
import { svgTexts } from '../lib/audit.mjs';
import { checkText } from '../lib/compliance.mjs';

const copy = () => structuredClone(DEFAULT_COPY);

test('价格表结构正确、套餐价低于单点合计', () => {
  assert.deepEqual(validateStructure(copy()), []);
  for (const cb of DEFAULT_COPY.menu.combos) {
    const d = comboDetail(DEFAULT_COPY, cb);
    assert.ok(d.save > 0, `${cb.name} 省 ${d.save}`);
    assert.equal(d.sum - d.price, d.save);
  }
  assert.equal(comboDetail(DEFAULT_COPY, DEFAULT_COPY.menu.combos[0]).sum, 60);
});

test('非法价格与“伪实惠”套餐被拒绝（HTTP 400 类错误）', () => {
  const c = copy();
  c.menu.sections[0].items[0].price = -1;
  assert.ok(validateStructure(c).some((e) => e.includes('价格非法')));
  const c2 = copy();
  c2.menu.combos[0].price = 999;
  assert.ok(validateStructure(c2).some((e) => e.includes('不能称“实惠”')));
  assert.throws(() => assertCopy(c2), (e) => e.status === 400);
});

test('现场改价：菜单价格变更联动海报价签与小红书价格页', () => {
  const c = copy();
  c.menu.sections[0].items[0].price = 20;
  assert.ok(svgTexts(svgFor('poster-1', c)).includes('¥20'));
  assert.ok(svgTexts(svgFor('menu', c)).includes('¥20'));
  assert.ok(svgTexts(svgFor('xhs-05', c)).includes('¥20'));
});

test('现场改字：标题修改后立即体现在画面中，超长自动缩字不溢出', () => {
  const c = mergePatch(copy(), { poster1: { titleB: '江城热面香' } });
  assert.ok(svgTexts(svgFor('poster-1', c)).includes('江城热面香'));
  const long = mergePatch(copy(), { poster1: { titleB: '一碗热乎乎的江城老味道鱼籽面' } });
  const m = /data-text="一碗热乎乎的江城老味道鱼籽面" data-size="([\d.]+)"/.exec(svgFor('poster-1', long));
  assert.ok(m && Number(m[1]) < 64, '自动缩小字号');
});

test('小红书文案：标题 ≤20 字、话题标签格式、商家口吻并声明 AI 图片', () => {
  const p = DEFAULT_COPY.xhs.post;
  assert.ok([...p.title].length <= 20);
  assert.ok(p.tags.length >= 5 && p.tags.length <= 10);
  for (const t of p.tags) assert.match(t, /^#\S+$/);
  assert.ok(p.body.includes('AI 辅助生成'));
  assert.ok(p.body.includes('以门店公示为准'));
  const text = xhsPostText(DEFAULT_COPY);
  assert.deepEqual(checkText(text), []);
  assert.equal(DEFAULT_COPY.xhs.cards.length, 6);
  const c = copy();
  c.xhs.post.title = '这是一个超过二十个字的小红书标题会被拒绝的示例哦';
  assert.ok(validateStructure(c).some((e) => e.includes('20 字')));
});
