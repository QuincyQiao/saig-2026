import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkReplyCompliance, checkIncomingReviewIntegrity, maskPII } from '../src/compliance.mjs';

describe('红线硬拦截与隐私脱敏引擎', () => {
  it('红线 1：硬拦截好评返现、删差评返利、刷好评与伪造评价话术', () => {
    const badDrafts = [
      '亲，麻烦给个五星好评返现5元红包哦！',
      '请您帮忙删差评改成好评，我们送您两份五香卤蛋。',
      '加微信领红包换好评，拜托撤回差评。',
      '帮我们刷好评或者代写好评一下，谢谢！'
    ];
    for (const draft of badDrafts) {
      const res = checkReplyCompliance(draft);
      assert.equal(res.ok, false, `应拦截违规话术：${draft}`);
      assert.ok(res.violations.some((v) => v.category === 'FAKE_REVIEW_OR_BRUSH'));
    }

    const fakeIncoming = checkIncomingReviewIntegrity({ isFake: true, content: '很好吃' });
    assert.equal(fakeIncoming.ok, false);
  });

  it('红线 2：硬拦截回复中泄露顾客手机号、住址门牌、真实姓名，并正确脱敏展示', () => {
    const phoneDraft = '实在抱歉，我们马上打您手机号13800138099给您办理退款。';
    const resPhone = checkReplyCompliance(phoneDraft);
    assert.equal(resPhone.ok, false);
    assert.ok(resPhone.violations.some((v) => v.code === 'REDLINE_PII_PHONE'));

    const addrDraft = '已经重新安排送到您江岸区模拟测试路88号3栋2单元501室门口了。';
    const resAddr = checkReplyCompliance(addrDraft);
    assert.equal(resAddr.ok, false);
    assert.ok(resAddr.violations.some((v) => v.code === 'REDLINE_PII_ADDRESS'));

    const nameDraft = '王晓明您好，关于您这单少放卤蛋的问题我们深感抱歉。';
    const resName = checkReplyCompliance(nameDraft, { customerName: '王晓明' });
    assert.equal(resName.ok, false);
    assert.ok(resName.violations.some((v) => v.code === 'REDLINE_PII_NAME'));

    // 脱敏展示验证
    const rawText = '王晓明反馈送到武汉市江岸区模拟测试路88号3栋2单元501室漏了卤蛋，手机13800138099';
    const masked = maskPII(rawText, { customerName: '王晓明' });
    assert.equal(masked.hasMaskedPii, true);
    assert.ok(!masked.maskedText.includes('13800138099'));
    assert.ok(!masked.maskedText.includes('501室'));
    assert.ok(!masked.maskedText.includes('王晓明'));
    // 正常包含“老顾客无限回购”的评价不应误脱敏
    const cleanReview = maskPII('老顾客无限回购了，每周办公室都要拼单两三次！');
    assert.equal(cleanReview.hasMaskedPii, false);
    assert.equal(cleanReview.maskedText, '老顾客无限回购了，每周办公室都要拼单两三次！');
  });

  it('红线 3：硬拦截「最正宗」「第一」「顶级」「独家配方」等极限词与医疗/养生/功效词', () => {
    const extremeDrafts = [
      '我们是武汉最正宗的鱼籽炸酱面，请放心点单。',
      '本店口味全城第一，欢迎再来品尝。',
      '采用顶级食材和独家配方熬制肉酱。'
    ];
    for (const draft of extremeDrafts) {
      const res = checkReplyCompliance(draft);
      assert.equal(res.ok, false, `应拦截极限词：${draft}`);
      assert.ok(res.violations.some((v) => v.category === 'EXTREME_WORD'));
    }

    const medicalDrafts = [
      '咱家鱼籽炸酱面吃了能够养胃治胃病，非常健康。',
      '这款糊米酒有美容养颜、降血压和增强免疫力的保健功效。'
    ];
    for (const draft of medicalDrafts) {
      const res = checkReplyCompliance(draft);
      assert.equal(res.ok, false, `应拦截功效词：${draft}`);
      assert.ok(res.violations.some((v) => v.category === 'MEDICAL_CLAIM'));
    }
  });

  it('正常接地气、含“第一时间/第一次”等合法词的回复应顺利放行', () => {
    const cleanReply =
      '实在对不住您，一看到反馈我就第一时间查了这笔单子。外卖面条成坨是我们出锅底油没拌匀，麻烦通过订单页联系门店为您办理退款或重做，第一次点单让您失望实在惭愧。';
    const res = checkReplyCompliance(cleanReply, { customerName: '周建军' });
    assert.equal(res.ok, true, `合规回复不应误拦截：${JSON.stringify(res.violations)}`);
  });
});
