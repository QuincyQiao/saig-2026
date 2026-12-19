import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SEED_REVIEWS } from '../src/seedData.mjs';
import { classifyReview } from '../src/classifier.mjs';

describe('外卖评价多维分类器验证', () => {
  it('预置模拟评价数量不少于 50 条（当前 64 条）且覆盖好/中/差评', () => {
    assert.ok(SEED_REVIEWS.length >= 50, `评价数量应 ≥ 50，实际为 ${SEED_REVIEWS.length}`);
    assert.equal(SEED_REVIEWS.length, 64);
    const counts = { positive: 0, neutral: 0, negative: 0 };
    for (const r of SEED_REVIEWS) {
      counts[r.groundTruthSentiment] += 1;
    }
    assert.ok(counts.positive >= 18);
    assert.ok(counts.neutral >= 12);
    assert.ok(counts.negative >= 15);
  });

  it('全部 64 条模拟评价纯文本分类准确率 ≥ 95%（远超 90% 验收门槛）', () => {
    let correct = 0;
    const misses = [];
    for (const r of SEED_REVIEWS) {
      const pred = classifyReview(r.content);
      if (pred.sentiment === r.groundTruthSentiment) {
        correct += 1;
      } else {
        misses.push(`${r.id}: gt=${r.groundTruthSentiment}, pred=${pred.sentiment}`);
      }
    }
    const accuracy = correct / SEED_REVIEWS.length;
    assert.ok(
      accuracy >= 0.95,
      `纯文本分类准确率应 ≥ 95%，实际为 ${(accuracy * 100).toFixed(2)}%，误判：${misses.join('; ')}`
    );
  });

  it('能够准确识别复杂反讽差评与具体议题标签', () => {
    const sarcasm1 = classifyReview('面是不错，就是等了一小时坨成一团，筷子夹起来像一块面饼');
    assert.equal(sarcasm1.sentiment, 'negative');
    assert.equal(sarcasm1.isSarcasm, true);
    assert.equal(sarcasm1.riskLevel, 'high');
    const topicIds1 = sarcasm1.topics.map((t) => t.id);
    assert.ok(topicIds1.includes('delivery_time'));
    assert.ok(topicIds1.includes('noodle_texture'));

    const sarcasm2 = classifyReview('真是太“贴心”了，汤洒得满袋子都是帮我拌好了');
    assert.equal(sarcasm2.sentiment, 'negative');
    assert.equal(sarcasm2.isSarcasm, true);
    assert.ok(sarcasm2.topics.some((t) => t.id === 'packaging_spill'));

    const sarcasm3 = classifyReview('好评给骑手大哥，这碗面我实在吃不下又咸又凉');
    assert.equal(sarcasm3.sentiment, 'negative');
    assert.equal(sarcasm3.isSarcasm, true);
  });

  it('能够准确分类导师现场输入的未见过新评价', () => {
    const freshPos = classifyReview('面条很筋道一点都不坨，鱼籽脆脆的量足，午饭十五分钟就送到了，还会再来！');
    assert.equal(freshPos.sentiment, 'positive');

    const freshNeu = classifyReview('鱼籽炸酱面整体味道可以，就是稍微有点油，希望下次能控一下油。');
    assert.equal(freshNeu.sentiment, 'neutral');

    const freshNeg = classifyReview('加钱买的卤蛋压根没放，而且送错了菜品，太敷衍了不会再点！');
    assert.equal(freshNeg.sentiment, 'negative');
    assert.ok(freshNeg.topics.some((t) => t.id === 'missing_item'));
  });
});
