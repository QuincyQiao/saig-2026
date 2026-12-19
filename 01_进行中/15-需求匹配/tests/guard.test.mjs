import test from 'node:test';
import assert from 'node:assert/strict';
import { scanPrivacy, scanPayment, guardRequestText, guardStudent, checkPoints, auditState } from '../lib/guard.mjs';
import { newEngine } from './helpers.mjs';

const codes = (t) => guardRequestText(t).violations.map((v) => v.code);

test('红线①：拦截真实手机号/学号/身份证/门牌号/邮箱/社交账号/真实姓名', () => {
  assert.ok(codes('有事打我13812345678').includes('PHONE'));
  assert.ok(codes('学号2023123456帮我取快递').includes('STUDENT_NO'));
  assert.ok(codes('身份证42010119990101123X').includes('IDCARD'));
  assert.ok(codes('送到薄荷苑4栋512室').includes('ROOM'));
  assert.ok(codes('送到4-512').includes('ROOM'));
  assert.ok(codes('放在321寝室门口').includes('ROOM'));
  assert.ok(codes('发我邮箱abc@school.edu.cn').includes('EMAIL'));
  assert.ok(codes('加微信号tuntun_2026').includes('SOCIAL'));
  assert.ok(codes('我叫李明，帮我带饭').includes('REAL_NAME'));
  assert.ok(codes('请联系张伟同学').includes('REAL_NAME'));
  assert.ok(codes('找欧阳娜娜借伞').includes('REAL_NAME'));
});

test('正常求助不误杀：时段、楼栋、匿名称呼、常用词', () => {
  for (const t of ['中午12:00-13:00帮我从薄荷食堂带份饭到薄荷苑4栋，10积分', '王同学帮我带饭', '马上要考试了谁能讲题', '谢谢同学们', '周末同学一起打球', '找人帮我取快递 17:30-18:30', '我是新生，求借充电宝']) {
    assert.deepEqual(guardRequestText(t).violations, [], t);
  }
});

test('红线②：只用虚拟积分，拦截真实支付/金额/雇佣措辞', () => {
  assert.ok(scanPayment('微信转账给你').some((v) => v.code === 'REAL_PAY'));
  assert.ok(scanPayment('给10元').some((v) => v.code === 'MONEY'));
  assert.ok(scanPayment('￥20').some((v) => v.code === 'MONEY'));
  assert.ok(scanPayment('跑腿费好说').some((v) => v.code === 'HIRE'));
  assert.ok(scanPayment('花钱使唤个人').some((v) => v.code === 'HIRE'));
  assert.deepEqual(scanPayment('奖励20虚拟积分'), []);
});

test('红线②：单笔虚拟积分上限 50', () => {
  assert.equal(checkPoints(50).ok, true);
  assert.equal(checkPoints(51).ok, false);
  assert.equal(checkPoints(0).ok, false);
  assert.equal(checkPoints(1.5).ok, false);
});

test('引擎硬拦截：含真实信息/超额积分的求助不入库并计数', () => {
  const e = newEngine();
  assert.throws(() => e.createRequest({ text: '帮我带饭，电话13912345678' }), (err) => err.status === 400 && err.extra.violations[0].code === 'PHONE');
  assert.throws(() => e.createRequest({ text: '帮我带饭', points: 100 }), (err) => err.status === 400 && /上限 50/.test(err.message));
  assert.throws(() => e.createRequest({ text: '帮我带饭给你5块钱' }), (err) => err.status === 400);
  assert.equal(e.state.requests.length, 0);
  assert.equal(e.state.stats.guardBlocks, 3);
});

test('只能新增「虚拟同学」，真实姓名/门牌被拒', () => {
  const e = newEngine();
  assert.throws(() => e.addStudent({ name: '张伟', building: 'MH1' }), (err) => err.status === 400);
  assert.throws(() => e.addStudent({ name: '虚拟同学·张伟', building: 'MH1' }), (err) => err.status === 400);
  assert.throws(() => e.addStudent({ name: '虚拟同学·橙子豚', building: 'MH1', tags: ['住4栋512'] }), (err) => err.status === 400);
  const st = e.addStudent({ name: '虚拟同学·橙子豚', building: 'MH1', prefs: { food: 0.8 } });
  assert.equal(st.virtual, true);
  assert.equal(e.state.students.length, 25);
  assert.equal(guardStudent(st).ok, true);
});

test('全量审计：种子数据 + 正常求助零告警；注入真实信息能被审计发现', () => {
  const e = newEngine();
  e.createRequest({ text: '中午帮我带份饭到薄荷苑4栋' });
  assert.equal(e.audit().ok, true);
  const bad = structuredClone(e.state);
  bad.students[0].name = '王小明';
  bad.requests[0].text = '电话13800001111';
  const r = auditState(bad);
  assert.equal(r.ok, false);
  assert.ok(r.issues.length >= 2);
  assert.deepEqual(scanPrivacy('虚拟同学·青柠豚'), []);
});
