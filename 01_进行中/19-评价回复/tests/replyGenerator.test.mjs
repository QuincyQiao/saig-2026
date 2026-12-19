import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SEED_REVIEWS } from '../src/seedData.mjs';
import { classifyReview } from '../src/classifier.mjs';
import { generateReplyDraft, BANNED_CLICHES, textSimilarity } from '../src/replyGenerator.mjs';
import { checkReplyCompliance } from '../src/compliance.mjs';

describe('「一评一策」个性化回复生成引擎', () => {
  it('全部 64 条评价生成的回复草稿 100% 合规且零套话', () => {
    const recentReplies = [];
    for (let i = 0; i < SEED_REVIEWS.length; i++) {
      const r = SEED_REVIEWS[i];
      const cls = classifyReview(r.content, r.rating);
      const gen = generateReplyDraft(r, cls, { recentReplies, variantSeed: i });

      assert.ok(gen.draft.length >= 25, `${r.id} 回复过短`);
      assert.equal(gen.compliance.ok, true, `${r.id} 回复触发违规：${JSON.stringify(gen.compliance.violations)}`);
      assert.equal(gen.clicheFree, true, `${r.id} 含禁用套话：${gen.draft}`);
      for (const cliche of BANNED_CLICHES) {
        assert.ok(!gen.draft.includes(cliche), `${r.id} 命中套话 ${cliche}`);
      }
      // 再次独立过合规器（确保不泄露该订单 customerName）
      const check = checkReplyCompliance(gen.draft, { customerName: r.customerName });
      assert.equal(check.ok, true, `${r.id} 复检失败：${JSON.stringify(check.violations)}`);

      recentReplies.unshift(gen.draft);
      if (recentReplies.length > 8) recentReplies.pop();
    }
  });

  it('针对不同具体问题（超时坨面、洒漏、漏配菜、偏咸、好评）生成有针对性的差异化内容', () => {
    const rClump = SEED_REVIEWS[0]; // 等了一小时坨成一团
    const gClump = generateReplyDraft(rClump, classifyReview(rClump.content, rClump.rating), { tone: 'sincere', variantSeed: 1 });
    assert.ok(/(坨|底油|分装|超时|一小时|高峰)/.test(gClump.draft), `应回应坨面/超时问题：${gClump.draft}`);

    const rSpill = SEED_REVIEWS[1]; // 炸酱袋破了洒满袋子
    const gSpill = generateReplyDraft(rSpill, classifyReview(rSpill.content, rSpill.rating), { tone: 'sincere', variantSeed: 2 });
    assert.ok(/(洒|封口|防漏|打包)/.test(gSpill.draft), `应回应洒漏包装问题：${gSpill.draft}`);

    const rMissing = SEED_REVIEWS[3]; // 少放卤蛋没给筷子（且含手机号地址）
    const gMissing = generateReplyDraft(rMissing, classifyReview(rMissing.content, rMissing.rating), { tone: 'sincere', variantSeed: 3 });
    assert.ok(/(卤蛋|筷子|餐具|漏|核单|小票)/.test(gMissing.draft), `应回应少配菜问题：${gMissing.draft}`);
    assert.ok(!gMissing.draft.includes('13800138099'), '绝不能在回复中回显顾客手机号');
    assert.ok(!gMissing.draft.includes('501室'), '绝不能在回复中回显顾客门牌地址');

    const rSalty = SEED_REVIEWS[18]; // 略微偏咸
    const gSalty = generateReplyDraft(rSalty, classifyReview(rSalty.content, rSalty.rating), { tone: 'concise', variantSeed: 4 });
    assert.ok(/(咸|少盐|清淡)/.test(gSalty.draft), `应回应偏咸问题：${gSalty.draft}`);

    const rPos = SEED_REVIEWS[34]; // 鱼籽大方、面酱分装
    const gPos = generateReplyDraft(rPos, classifyReview(rPos.content, rPos.rating), { tone: 'neighborly', variantSeed: 5 });
    assert.ok(/(鱼籽|分装|脆)/.test(gPos.draft), `应回应好评细节：${gPos.draft}`);
  });

  it('支持 3 种语气微调且连续同情绪回复具备去重差异化', () => {
    const r = SEED_REVIEWS[0];
    const cls = classifyReview(r.content, r.rating);
    const sincere = generateReplyDraft(r, cls, { tone: 'sincere', variantSeed: 1 }).draft;
    const neighborly = generateReplyDraft(r, cls, { tone: 'neighborly', variantSeed: 1 }).draft;
    const concise = generateReplyDraft(r, cls, { tone: 'concise', variantSeed: 1 }).draft;

    assert.notEqual(sincere, neighborly);
    assert.notEqual(sincere, concise);
    assert.notEqual(neighborly, concise);

    // 连续生成多条好评回复时，去重机制应避免完全撞句
    const posDrafts = [];
    for (const pr of SEED_REVIEWS.slice(34, 40)) {
      const g = generateReplyDraft(pr, classifyReview(pr.content, pr.rating), {
        tone: 'neighborly',
        recentReplies: posDrafts
      });
      for (const prev of posDrafts) {
        assert.ok(textSimilarity(g.draft, prev) < 0.72, `连续回复相似度过高：\nA: ${g.draft}\nB: ${prev}`);
      }
      posDrafts.push(g.draft);
    }
  });

  it('连续点击「换一种说法」在好/中/差评与三种语气下均切换不同表达且 100% 合规', () => {
    const samples = [
      SEED_REVIEWS[0],  // 反讽超时坨面差评（REV-001）
      SEED_REVIEWS[18], // 偏咸中评
      SEED_REVIEWS[34]  // 鱼籽好评
    ];
    for (const sample of samples) {
      const cls = classifyReview(sample.content, sample.rating);
      for (const tone of ['concise', 'sincere', 'neighborly']) {
        const seen = [];
        let seed = 3;
        for (let step = 0; step < 4; step++) {
          const gen = generateReplyDraft(sample, cls, {
            tone,
            regenerate: step > 0,
            previousDraft: seen[0] || '',
            excludeDrafts: seen,
            variantSeed: seed
          });
          seed += 1;
          assert.equal(gen.compliance.ok, true, `${sample.id}/${tone} 第 ${step + 1} 版合规失败`);
          assert.equal(gen.clicheFree, true, `${sample.id}/${tone} 第 ${step + 1} 版含套话`);
          if (seen.length > 0) {
            assert.notEqual(gen.draft, seen[0], `${sample.id}/${tone} 换一种说法不能与上一版完全相同`);
          }
          seen.unshift(gen.draft);
        }
        assert.ok(new Set(seen).size >= 4, `${sample.id}/${tone} 连续 4 次换说法应产生 4 种不同表达，实际 ${new Set(seen).size}`);
      }
    }
  });
});
