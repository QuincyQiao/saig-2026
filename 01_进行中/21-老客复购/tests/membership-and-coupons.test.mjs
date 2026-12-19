import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer, jsonReq } from './http.mjs';

test('模拟会员池检查：至少 30 名特征丰富模拟熟客，全部标明模拟且无真实 11 位手机号', async () => {
  const env = await startTestServer();
  try {
    const res = await jsonReq(env.baseUrl, '/api/members');
    assert.equal(res.status, 200);
    assert.ok(res.data.count >= 30, `模拟熟客数量应 >= 30，当前为 ${res.data.count}`);

    const realPhonePattern = /^1[3-9]\d{9}$/;
    for (const m of res.data.members) {
      assert.equal(m.isSimulated, true);
      assert.equal(realPhonePattern.test(m.mockPhone), false, `不应含真实手机号：${m.mockPhone}`);
      assert.ok(m.favoriteDish.length > 0);
      assert.ok(m.birthdayMonth >= 1 && m.birthdayMonth <= 12);
    }
  } finally {
    await env.close();
  }
});

test('一步自愿入会、当月自动发生日券、一键退订与回复 TD 退订实时同步', async () => {
  const env = await startTestServer();
  try {
    // 1. 一步入会（12 月生日，授权微信通知，测试传入 11 位数字时自动脱敏）
    const enrollRes = await jsonReq(env.baseUrl, '/api/members/enroll', {
      method: 'POST',
      body: {
        nickname: '李大姐',
        mockPhone: '13812345678',
        favoriteDish: '招牌鱼籽炸酱面',
        birthdayMonth: 12,
        consent: true,
        consentChannel: 'wechat',
        frequencyCap: 'biweekly_1'
      }
    });
    assert.equal(enrollRes.status, 201);
    assert.equal(enrollRes.data.ok, true);
    const newMember = enrollRes.data.member;
    assert.equal(newMember.pointsBalance, 20);
    assert.equal(newMember.consent, true);
    assert.equal(newMember.consentChannel, 'wechat');
    assert.ok(newMember.mockPhone.startsWith('模拟号-'), '手机号应自动脱敏为虚拟模拟号');
    assert.equal(enrollRes.data.newlyIssuedCoupons.length, 1, '当月生日入会应自动发放生日券');
    assert.equal(enrollRes.data.newlyIssuedCoupons[0].type, 'BIRTHDAY');

    // 2. 此时店主端可合规发送一条提醒
    const sendOk = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: { memberId: newMember.id, templateId: 'TPL-02' }
    });
    assert.equal(sendOk.status, 201);

    // 3. 顾客在手机端点击一键退订 -> 立即同步，店主端立即无法再发消息
    const unsub = await jsonReq(env.baseUrl, `/api/members/${newMember.id}/unsubscribe`, {
      method: 'POST',
      body: { source: 'h5_one_click' }
    });
    assert.equal(unsub.status, 200);
    assert.equal(unsub.data.member.status, 'unsubscribed');
    assert.equal(unsub.data.member.consent, false);

    const sendBlockedAfterUnsub = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: { memberId: newMember.id, templateId: 'TPL-01' }
    });
    assert.equal(sendBlockedAfterUnsub.status, 403);
    assert.equal(sendBlockedAfterUnsub.data.code, 'MEMBER_UNSUBSCRIBED');

    // 4. 顾客回复 "TD" 退订测试（先用另一个已授权老客 M1002 测试）
    const replyTd = await jsonReq(env.baseUrl, '/api/members/M1002/reply', {
      method: 'POST',
      body: { text: 'TD' }
    });
    assert.equal(replyTd.status, 200);
    assert.equal(replyTd.data.action, 'UNSUBSCRIBED');
    assert.equal(replyTd.data.member.status, 'unsubscribed');

    const blockedM1002 = await jsonReq(env.baseUrl, '/api/reminders/send', {
      method: 'POST',
      body: { memberId: 'M1002', templateId: 'TPL-01' }
    });
    assert.equal(blockedM1002.status, 403);
  } finally {
    await env.close();
  }
});

test('积分累计、达标自动发券、当月生日券幂等核发及券核销原子一致性（防重复/过期/门槛不足/跨人）', async () => {
  const env = await startTestServer();
  try {
    // 1. 核发 12 月生日券（M1014、M1018 尚未发，应新发 2 张；二次调用应新发 0 张幂等）
    const batch1 = await jsonReq(env.baseUrl, '/api/coupons/issue-birthday', { method: 'POST' });
    assert.equal(batch1.status, 200);
    assert.equal(batch1.data.issuedCount, 2);

    const batch2 = await jsonReq(env.baseUrl, '/api/coupons/issue-birthday', { method: 'POST' });
    assert.equal(batch2.status, 200);
    assert.equal(batch2.data.issuedCount, 0, '重复核发本月生日券必须幂等去重');

    // 2. 查看 M1003 的可用生日券（满25减8）
    const detailM1003 = await jsonReq(env.baseUrl, '/api/members/M1003');
    const bdCoupon = detailM1003.data.coupons.find((c) => c.type === 'BIRTHDAY' && c.effectiveStatus === 'unused');
    assert.ok(bdCoupon, 'M1003 应有一张可用生日券');
    const initialPoints = detailM1003.data.member.pointsBalance;

    // 3. 消费金额低于门槛（¥20 < ¥25）-> 应 400 拒绝，且不扣券不加分
    const belowMin = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: { memberId: 'M1003', subtotal: 20, couponCode: bdCoupon.code }
    });
    assert.equal(belowMin.status, 400);
    assert.equal(belowMin.data.code, 'COUPON_THRESHOLD_NOT_MET');

    // 4. 跨人核销（用 M1003 的券给 M1001 核销）-> 应 403 拒绝
    const wrongOwner = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: { memberId: 'M1001', subtotal: 34, couponCode: bdCoupon.code }
    });
    assert.equal(wrongOwner.status, 403);
    assert.equal(wrongOwner.data.code, 'COUPON_OWNER_MISMATCH');

    // 5. 过期券核销拦截（M1017 有已过期示例券 TXJ-EXP-017）-> 应 400 COUPON_EXPIRED
    const expiredRes = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: { memberId: 'M1017', subtotal: 30, couponCode: 'TXJ-EXP-017' }
    });
    assert.equal(expiredRes.status, 400);
    assert.equal(expiredRes.data.code, 'COUPON_EXPIRED');

    // 6. 合法核销：M1003 消费 ¥34 使用满25减8生日券 -> 实付 ¥26，积分 +26
    const validOrder = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: {
        memberId: 'M1003',
        items: [
          { name: '招牌鱼籽炸酱面', price: 26, qty: 1 },
          { name: '手工酸梅汤', price: 8, qty: 1 }
        ],
        couponCode: bdCoupon.code
      }
    });
    assert.equal(validOrder.status, 201);
    assert.equal(validOrder.data.order.subtotal, 34);
    assert.equal(validOrder.data.order.discountAmount, 8);
    assert.equal(validOrder.data.order.finalAmount, 26);
    assert.equal(validOrder.data.order.pointsEarned, 26);
    assert.equal(validOrder.data.member.pointsBalance, initialPoints + 26);
    assert.equal(validOrder.data.redeemedCoupon.status, 'used');

    // 7. 尝试重复核销同一张券 -> 必须 409 COUPON_ALREADY_USED 硬拦截
    const doubleRedeem = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: { memberId: 'M1003', subtotal: 34, couponCode: bdCoupon.code }
    });
    assert.equal(doubleRedeem.status, 409);
    assert.equal(doubleRedeem.data.code, 'COUPON_ALREADY_USED');

    // 8. 积分跨过 100 分门槛自动发放满20减5回馈券测试
    const freshEnroll = await jsonReq(env.baseUrl, '/api/members/enroll', {
      method: 'POST',
      body: {
        nickname: '积分达标测试客',
        favoriteDish: '招牌鱼籽炸酱面',
        birthdayMonth: 5,
        consent: false,
        consentChannel: 'none'
      }
    });
    const mId = freshEnroll.data.member.id; // 初始 20 分
    const bigOrder = await jsonReq(env.baseUrl, '/api/orders', {
      method: 'POST',
      body: { memberId: mId, subtotal: 85 } // +85 分 -> 总计 105 分，跨越 100 门槛
    });
    assert.equal(bigOrder.status, 201);
    assert.equal(bigOrder.data.member.pointsBalance, 105);
    assert.equal(bigOrder.data.newlyIssuedCoupons.length, 1);
    assert.equal(bigOrder.data.newlyIssuedCoupons[0].type, 'POINTS_REWARD');
    assert.equal(bigOrder.data.newlyIssuedCoupons[0].discountAmount, 5);
  } finally {
    await env.close();
  }
});
