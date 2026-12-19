/**
 * 陶仙居鱼籽炸酱面 · 全模拟老顾客数据生成器（36名街坊熟客）
 * 声明：全部为虚构模拟会员数据（isSimulated: true），采用「模拟号-01XX」虚拟编号，不含任何真实手机号或个人隐私。
 */

import { shopDate, shopMonth, shopYear, expiresOn, DAY } from './time.mjs';
import { validateCopyCompliance } from './compliance.mjs';

export const MENU_ITEMS = [
  { id: 'D01', name: '招牌鱼籽炸酱面', price: 26, category: '主食面点' },
  { id: 'D02', name: '双份鱼籽炸酱面', price: 34, category: '主食面点' },
  { id: 'D03', name: '武汉芝麻热干面', price: 12, category: '主食面点' },
  { id: 'D04', name: '鲜肉小馄饨', price: 16, category: '主食面点' },
  { id: 'D05', name: '三鲜豆皮', price: 14, category: '街坊小吃' },
  { id: 'D06', name: '手工酸梅汤', price: 8, category: '冰爽饮品' },
  { id: 'D07', name: '冰镇绿豆汤', price: 7, category: '冰爽饮品' },
  { id: 'D08', name: '虎皮卤蛋', price: 4, category: '加料小菜' },
  { id: 'D09', name: '卤香豆腐干', price: 6, category: '加料小菜' },
  { id: 'D10', name: '脆爽萝卜条', price: 5, category: '加料小菜' }
];

export const POINTS_RULES = {
  yuanPerPoint: 1,
  welcomePoints: 20,
  milestoneStep: 100,
  milestoneCoupon: {
    title: '满20减5 老客积分回馈券',
    type: 'POINTS_REWARD',
    minSpend: 20,
    discountAmount: 5,
    validDays: 45
  },
  birthdayCoupon: {
    title: '满25减8 生日鱼籽面专属券',
    type: 'BIRTHDAY',
    minSpend: 25,
    discountAmount: 8,
    validDays: 30
  }
};

export const DEFAULT_TEMPLATES = [
  {
    id: 'TPL-01',
    name: '熟客回访 · 招牌口味提醒',
    scene: '老客回访',
    content:
      '{name}您好，好一阵没在陶仙居见您啦。这周您常点的{favoriteDish}照旧现熬酱料、现煮出锅，路过门口欢迎进屋吃碗热乎面。回复TD可随时退订提醒。',
    createdAt: null
  },
  {
    id: 'TPL-02',
    name: '生日月专属 · 生日面券到账',
    scene: '生日关怀',
    content:
      '{name}生日快乐！陶仙居给您备好一张满25减8生日面券（{couponSummary}），本月进店吃碗{favoriteDish}正合适。如不想收提醒，点退订或回TD即可停发。',
    createdAt: null
  },
  {
    id: 'TPL-03',
    name: '积分达标 · 回馈券提醒',
    scene: '积分回馈',
    content:
      '{name}您好，您在陶仙居当前已有{points}积分，账户里还有可用熟客券（{couponSummary}），午市晚市到店核销立减。随时可一键退订此类提醒。',
    createdAt: null
  },
  {
    id: 'TPL-04',
    name: '天凉加面 · 午市避峰提醒',
    scene: '日常到店',
    content:
      '{name}您好，最近早晚微凉，店里11:20前与13:10后人少不排队，{favoriteDish}配一碗热汤正好暖身。若不希望收到到店提醒，回复TD即刻退订。',
    createdAt: null
  },
  {
    id: 'TPL-05',
    name: '酸梅汤回归 · 街坊上新通知',
    scene: '应季搭配',
    content:
      '{name}您好，店里现熬手工酸梅汤今天备足了，配您的心头好{favoriteDish}爽口解腻，路过欢迎进店坐坐。回复TD随时退订，绝不打扰。',
    createdAt: null
  }
];

function round2(n) {
  return Math.round(n * 100) / 100;
}

function isoDaysAgo(baseDate, daysAgo, hour = 12, minute = 15) {
  const midnight = Date.parse(shopDate(baseDate) + 'T00:00:00+08:00');
  return new Date(Math.min(+baseDate, midnight - daysAgo * DAY + (60 * hour + minute) * 60000)).toISOString();
}


/**
 * 36 名特征丰富的模拟老顾客配置
 * visitDaysAgo: 每次到店距离当前基准日期的天数（从旧到新）
 * usedCouponOnVisitIdx: 哪次到店使用了优惠券（用来产生真实的“核销带动复购提升”数据）
 */
function buildMemberBlueprints(currentMonth, daysInMonthSoFar) {
  const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1;
  const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
  const mPlus2 = ((currentMonth + 1) % 12) + 1;
  const mPlus3 = ((currentMonth + 2) % 12) + 1;
  const mPlus4 = ((currentMonth + 3) % 12) + 1;
  const mPlus5 = ((currentMonth + 4) % 12) + 1;
  const mPlus6 = ((currentMonth + 5) % 12) + 1;

  return [
    // --- A组：30天内高频复购熟客（14位，消费>=2次，其中多位核销过券） ---
    {
      id: 'M1001',
      nickname: '陈桂芳阿姨',
      mockPhone: '模拟号-0101',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '少葱、多拌鱼籽酱',
      birthdayMonth: currentMonth,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 120,
      visits: [
        { daysAgo: 52, items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 11 },
        { daysAgo: 25, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 12 },
        { daysAgo: 14, items: ['双份鱼籽炸酱面', '脆爽萝卜条'], hour: 11 },
        { daysAgo: Math.min(5, daysInMonthSoFar), items: ['招牌鱼籽炸酱面', '卤香豆腐干'], hour: 12, useBirthdayCoupon: true }
      ]
    },
    {
      id: 'M1002',
      nickname: '周建军师傅',
      mockPhone: '模拟号-0102',
      favoriteDish: '双份鱼籽炸酱面',
      tasteNote: '重辣加蒜水',
      birthdayMonth: nextMonth,
      consent: true,
      consentChannel: 'sms',
      frequencyCap: 'weekly_1',
      status: 'active',
      joinedDaysAgo: 150,
      visits: [
        { daysAgo: 44, items: ['双份鱼籽炸酱面', '冰镇绿豆汤'], hour: 12 },
        { daysAgo: 22, items: ['双份鱼籽炸酱面', '虎皮卤蛋'], hour: 13, useRewardCoupon: true },
        { daysAgo: 11, items: ['招牌鱼籽炸酱面', '三鲜豆皮'], hour: 12 },
        { daysAgo: 3, items: ['双份鱼籽炸酱面', '手工酸梅汤'], hour: 12 }
      ]
    },
    {
      id: 'M1003',
      nickname: '林小满',
      mockPhone: '模拟号-0103',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '免香菜、配酸梅汤',
      birthdayMonth: currentMonth,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 95,
      hasUnusedBirthdayCoupon: true,
      visits: [
        { daysAgo: 40, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 18 },
        { daysAgo: 18, items: ['招牌鱼籽炸酱面', '鲜肉小馄饨'], hour: 18, useRewardCoupon: true },
        { daysAgo: 6, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 19 }
      ]
    },
    {
      id: 'M1004',
      nickname: '汉口老胡',
      mockPhone: '模拟号-0104',
      favoriteDish: '武汉芝麻热干面',
      tasteNote: '宽汤加醋',
      birthdayMonth: mPlus2,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 180,
      visits: [
        { daysAgo: 62, items: ['武汉芝麻热干面', '三鲜豆皮', '冰镇绿豆汤'], hour: 8 },
        { daysAgo: 28, items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 12, useRewardCoupon: true },
        { daysAgo: 16, items: ['武汉芝麻热干面', '鲜肉小馄饨'], hour: 9 },
        { daysAgo: 8, items: ['招牌鱼籽炸酱面', '卤香豆腐干'], hour: 12 },
        { daysAgo: 2, items: ['武汉芝麻热干面', '三鲜豆皮'], hour: 8 }
      ]
    },
    {
      id: 'M1005',
      nickname: '王晓燕',
      mockPhone: '模拟号-0105',
      favoriteDish: '鲜肉小馄饨',
      tasteNote: '少油清淡',
      birthdayMonth: mPlus3,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 88,
      visits: [
        { daysAgo: 35, items: ['鲜肉小馄饨', '三鲜豆皮'], hour: 12 },
        { daysAgo: 19, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 12, useRewardCoupon: true },
        { daysAgo: 4, items: ['鲜肉小馄饨', '脆爽萝卜条'], hour: 18 }
      ]
    },
    {
      id: 'M1006',
      nickname: '赵明凯',
      mockPhone: '模拟号-0106',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '加辣萝卜条',
      birthdayMonth: currentMonth,
      consent: true,
      consentChannel: 'sms',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 76,
      visits: [
        { daysAgo: 26, items: ['招牌鱼籽炸酱面', '脆爽萝卜条'], hour: 12 },
        { daysAgo: 12, items: ['双份鱼籽炸酱面', '手工酸梅汤'], hour: 12 },
        { daysAgo: Math.min(1, daysInMonthSoFar), items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 13, useBirthdayCoupon: true }
      ]
    },
    {
      id: 'M1007',
      nickname: '刘淑芬大姐',
      mockPhone: '模拟号-0107',
      favoriteDish: '三鲜豆皮',
      tasteNote: '豆皮煎脆些',
      birthdayMonth: mPlus4,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 110,
      visits: [
        { daysAgo: 48, items: ['三鲜豆皮', '冰镇绿豆汤'], hour: 9 },
        { daysAgo: 21, items: ['招牌鱼籽炸酱面', '三鲜豆皮'], hour: 11, useRewardCoupon: true },
        { daysAgo: 9, items: ['三鲜豆皮', '鲜肉小馄饨'], hour: 12 }
      ]
    },
    {
      id: 'M1008',
      nickname: '徐志强',
      mockPhone: '模拟号-0108',
      favoriteDish: '双份鱼籽炸酱面',
      tasteNote: '面硬一点',
      birthdayMonth: mPlus5,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'weekly_1',
      status: 'active',
      joinedDaysAgo: 132,
      visits: [
        { daysAgo: 55, items: ['双份鱼籽炸酱面', '虎皮卤蛋'], hour: 12 },
        { daysAgo: 24, items: ['双份鱼籽炸酱面', '手工酸梅汤'], hour: 12, useRewardCoupon: true },
        { daysAgo: 15, items: ['招牌鱼籽炸酱面', '卤香豆腐干'], hour: 18 },
        { daysAgo: 7, items: ['双份鱼籽炸酱面', '冰镇绿豆汤'], hour: 12 }
      ]
    },
    {
      id: 'M1009',
      nickname: '黄思雨',
      mockPhone: '模拟号-0109',
      favoriteDish: '手工酸梅汤',
      tasteNote: '酸梅汤少冰',
      birthdayMonth: mPlus6,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 65,
      visits: [
        { daysAgo: 27, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 13 },
        { daysAgo: 13, items: ['武汉芝麻热干面', '手工酸梅汤', '虎皮卤蛋'], hour: 12 },
        { daysAgo: 3, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 18 }
      ]
    },
    {
      id: 'M1010',
      nickname: '吴大勇',
      mockPhone: '模拟号-0110',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '多蒜多醋',
      birthdayMonth: prevMonth,
      consent: true,
      consentChannel: 'sms',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 102,
      visits: [
        { daysAgo: 38, items: ['招牌鱼籽炸酱面', '卤香豆腐干'], hour: 12 },
        { daysAgo: 20, items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 12, useRewardCoupon: true },
        { daysAgo: 5, items: ['双份鱼籽炸酱面'], hour: 19 }
      ]
    },
    {
      id: 'M1011',
      nickname: '孙嘉禾',
      mockPhone: '模拟号-0111',
      favoriteDish: '武汉芝麻热干面',
      tasteNote: '加卤汁多芝麻酱',
      birthdayMonth: currentMonth,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 80,
      hasUnusedBirthdayCoupon: true,
      visits: [
        { daysAgo: 23, items: ['武汉芝麻热干面', '鲜肉小馄饨'], hour: 8 },
        { daysAgo: 10, items: ['招牌鱼籽炸酱面', '脆爽萝卜条'], hour: 12 }
      ]
    },
    {
      id: 'M1012',
      nickname: '胡小桃',
      mockPhone: '模拟号-0112',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '微辣不加蒜',
      birthdayMonth: nextMonth,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 90,
      visits: [
        { daysAgo: 29, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 12, useRewardCoupon: true },
        { daysAgo: 14, items: ['招牌鱼籽炸酱面', '三鲜豆皮'], hour: 18 },
        { daysAgo: 2, items: ['鲜肉小馄饨', '卤香豆腐干'], hour: 12 }
      ]
    },
    {
      id: 'M1013',
      nickname: '朱文博',
      mockPhone: '模拟号-0113',
      favoriteDish: '双份鱼籽炸酱面',
      tasteNote: '标准口味',
      birthdayMonth: mPlus2,
      // 仅积分不接收消息（红线1测试样本：在店常吃但明确未同意消息）
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'active',
      joinedDaysAgo: 70,
      visits: [
        { daysAgo: 17, items: ['双份鱼籽炸酱面', '冰镇绿豆汤'], hour: 12 },
        { daysAgo: 6, items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 13 }
      ]
    },
    {
      id: 'M1014',
      nickname: '郑丽华',
      mockPhone: '模拟号-0114',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '少油多葱花',
      birthdayMonth: currentMonth,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 140,
      // 本月生日但故意先不发，供“核发本月生日券”一键演示触发！
      deferBirthdayCoupon: true,
      visits: [
        { daysAgo: 46, items: ['招牌鱼籽炸酱面', '冰镇绿豆汤'], hour: 12 },
        { daysAgo: 19, items: ['招牌鱼籽炸酱面', '卤香豆腐干'], hour: 12 },
        { daysAgo: 4, items: ['鲜肉小馄饨', '三鲜豆皮'], hour: 11 }
      ]
    },

    // --- B组：30天内单次到店会员（10位，构成复购率分母但暂未月内二次到店） ---
    {
      id: 'M1015',
      nickname: '杨明轩',
      mockPhone: '模拟号-0115',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '中辣',
      birthdayMonth: mPlus3,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 58,
      visits: [
        { daysAgo: 45, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 12 },
        { daysAgo: 22, items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 18 }
      ]
    },
    {
      id: 'M1016',
      nickname: '马丽娜',
      mockPhone: '模拟号-0116',
      favoriteDish: '鲜肉小馄饨',
      tasteNote: '多紫菜虾皮',
      birthdayMonth: mPlus4,
      consent: true,
      consentChannel: 'sms',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 50,
      visits: [
        { daysAgo: 25, items: ['鲜肉小馄饨', '三鲜豆皮'], hour: 12 }
      ]
    },
    {
      id: 'M1017',
      nickname: '高振华',
      mockPhone: '模拟号-0117',
      favoriteDish: '武汉芝麻热干面',
      tasteNote: '加酸豆角萝卜条',
      birthdayMonth: mPlus5,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 82,
      hasExpiredCoupon: true,
      visits: [
        { daysAgo: 60, items: ['武汉芝麻热干面', '虎皮卤蛋'], hour: 8 },
        { daysAgo: 24, items: ['招牌鱼籽炸酱面', '脆爽萝卜条'], hour: 12 }
      ]
    },
    {
      id: 'M1018',
      nickname: '罗小艺',
      mockPhone: '模拟号-0118',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '不吃辣',
      birthdayMonth: currentMonth,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 35,
      // 本月生日且暂未发券，供一键核发演示！
      deferBirthdayCoupon: true,
      visits: [
        { daysAgo: 15, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 12 }
      ]
    },
    {
      id: 'M1019',
      nickname: '何大鹏',
      mockPhone: '模拟号-0119',
      favoriteDish: '双份鱼籽炸酱面',
      tasteNote: '加蛋加豆腐干',
      birthdayMonth: prevMonth,
      consent: true,
      consentChannel: 'sms',
      frequencyCap: 'weekly_1',
      status: 'active',
      joinedDaysAgo: 42,
      visits: [
        { daysAgo: 16, items: ['双份鱼籽炸酱面', '虎皮卤蛋', '卤香豆腐干'], hour: 19 }
      ]
    },
    {
      id: 'M1020',
      nickname: '邓清清',
      mockPhone: '模拟号-0120',
      favoriteDish: '三鲜豆皮',
      tasteNote: '少油微辣',
      birthdayMonth: nextMonth,
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'active',
      joinedDaysAgo: 48,
      visits: [
        { daysAgo: 12, items: ['三鲜豆皮', '手工酸梅汤'], hour: 11 }
      ]
    },
    {
      id: 'M1021',
      nickname: '唐志敏',
      mockPhone: '模拟号-0121',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '多醋少麻',
      birthdayMonth: mPlus2,
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'active',
      joinedDaysAgo: 61,
      visits: [
        { daysAgo: 49, items: ['招牌鱼籽炸酱面'], hour: 12 },
        { daysAgo: 18, items: ['招牌鱼籽炸酱面', '冰镇绿豆汤'], hour: 12 }
      ]
    },
    {
      id: 'M1022',
      nickname: '曹雪梅',
      mockPhone: '模拟号-0122',
      favoriteDish: '鲜肉小馄饨',
      tasteNote: '不要葱花',
      birthdayMonth: mPlus6,
      // 已退订老客（退订后依然可以在店里消费积分，但绝不收到任何提醒）
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'unsubscribed',
      unsubscribedDaysAgo: 8,
      joinedDaysAgo: 105,
      visits: [
        { daysAgo: 42, items: ['鲜肉小馄饨', '手工酸梅汤'], hour: 12 },
        { daysAgo: 11, items: ['招牌鱼籽炸酱面', '鲜肉小馄饨'], hour: 18 }
      ]
    },
    {
      id: 'M1023',
      nickname: '冯国强',
      mockPhone: '模拟号-0123',
      favoriteDish: '武汉芝麻热干面',
      tasteNote: '多辣萝卜丁',
      birthdayMonth: mPlus3,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 31,
      visits: [
        { daysAgo: 9, items: ['武汉芝麻热干面', '三鲜豆皮', '虎皮卤蛋'], hour: 8 }
      ]
    },
    {
      id: 'M1024',
      nickname: '谢欣怡',
      mockPhone: '模拟号-0124',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '常温酸梅汤',
      birthdayMonth: mPlus4,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 26,
      visits: [
        { daysAgo: 23, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 12 }
      ]
    },

    // --- C组：沉睡/待唤醒老客（12位，最近一次消费在31~68天前） ---
    {
      id: 'M1025',
      nickname: '程大爷',
      mockPhone: '模拟号-0125',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '面煮软一些',
      birthdayMonth: currentMonth,
      consent: true,
      consentChannel: 'sms',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 165,
      hasUnusedBirthdayCoupon: true,
      visits: [
        { daysAgo: 92, items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 11 },
        { daysAgo: 58, items: ['招牌鱼籽炸酱面', '冰镇绿豆汤'], hour: 11 },
        { daysAgo: 34, items: ['招牌鱼籽炸酱面', '卤香豆腐干'], hour: 11 }
      ]
    },
    {
      id: 'M1026',
      nickname: '彭小川',
      mockPhone: '模拟号-0126',
      favoriteDish: '双份鱼籽炸酱面',
      tasteNote: '重辣',
      birthdayMonth: mPlus2,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 128,
      hasUnusedRewardCoupon: true,
      visits: [
        { daysAgo: 74, items: ['双份鱼籽炸酱面', '手工酸梅汤'], hour: 12 },
        { daysAgo: 39, items: ['双份鱼籽炸酱面', '虎皮卤蛋'], hour: 18 }
      ]
    },
    {
      id: 'M1027',
      nickname: '袁婷婷',
      mockPhone: '模拟号-0127',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '微辣加酸梅汤',
      birthdayMonth: mPlus5,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 112,
      hasUnusedRewardCoupon: true,
      visits: [
        { daysAgo: 68, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 13 },
        { daysAgo: 36, items: ['招牌鱼籽炸酱面', '三鲜豆皮'], hour: 12 }
      ]
    },
    {
      id: 'M1028',
      nickname: '曾伟东',
      mockPhone: '模拟号-0128',
      favoriteDish: '武汉芝麻热干面',
      tasteNote: '标准口味',
      birthdayMonth: prevMonth,
      consent: true,
      consentChannel: 'sms',
      frequencyCap: 'monthly_2',
      status: 'active',
      joinedDaysAgo: 145,
      hasExpiredCoupon: true,
      visits: [
        { daysAgo: 88, items: ['武汉芝麻热干面', '冰镇绿豆汤'], hour: 8 },
        { daysAgo: 47, items: ['招牌鱼籽炸酱面', '脆爽萝卜条'], hour: 12 }
      ]
    },
    {
      id: 'M1029',
      nickname: '潘雅静',
      mockPhone: '模拟号-0129',
      favoriteDish: '鲜肉小馄饨',
      tasteNote: '加香醋',
      birthdayMonth: nextMonth,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'biweekly_1',
      status: 'active',
      joinedDaysAgo: 98,
      visits: [
        { daysAgo: 61, items: ['鲜肉小馄饨', '三鲜豆皮'], hour: 12 },
        { daysAgo: 33, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 18 }
      ]
    },
    {
      id: 'M1030',
      nickname: '蔡明辉',
      mockPhone: '模拟号-0130',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '多炸酱',
      birthdayMonth: mPlus3,
      consent: true,
      consentChannel: 'wechat',
      frequencyCap: 'weekly_1',
      status: 'active',
      joinedDaysAgo: 108,
      visits: [
        { daysAgo: 71, items: ['招牌鱼籽炸酱面', '卤香豆腐干'], hour: 12 },
        { daysAgo: 42, items: ['双份鱼籽炸酱面'], hour: 12 }
      ]
    },
    {
      id: 'M1031',
      nickname: '田秀英',
      mockPhone: '模拟号-0131',
      favoriteDish: '三鲜豆皮',
      tasteNote: '少辣',
      birthdayMonth: mPlus6,
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'active',
      joinedDaysAgo: 92,
      visits: [
        { daysAgo: 53, items: ['三鲜豆皮', '鲜肉小馄饨'], hour: 11 }
      ]
    },
    {
      id: 'M1032',
      nickname: '董建华',
      mockPhone: '模拟号-0132',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '加虎皮卤蛋',
      birthdayMonth: mPlus4,
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'active',
      joinedDaysAgo: 84,
      visits: [
        { daysAgo: 44, items: ['招牌鱼籽炸酱面', '虎皮卤蛋'], hour: 12 }
      ]
    },
    {
      id: 'M1033',
      nickname: '廖文静',
      mockPhone: '模拟号-0133',
      favoriteDish: '手工酸梅汤',
      tasteNote: '不加冰',
      birthdayMonth: mPlus5,
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'active',
      joinedDaysAgo: 77,
      visits: [
        { daysAgo: 38, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 18 }
      ]
    },
    {
      id: 'M1034',
      nickname: '沈志远',
      mockPhone: '模拟号-0134',
      favoriteDish: '双份鱼籽炸酱面',
      tasteNote: '多葱多蒜',
      birthdayMonth: prevMonth,
      // 已退订老客（示范沉睡但已退订 -> 不可发提醒！）
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      status: 'unsubscribed',
      unsubscribedDaysAgo: 19,
      joinedDaysAgo: 134,
      visits: [
        { daysAgo: 66, items: ['双份鱼籽炸酱面', '冰镇绿豆汤'], hour: 12 },
        { daysAgo: 37, items: ['招牌鱼籽炸酱面', '脆爽萝卜条'], hour: 12 }
      ]
    },
    {
      id: 'M1035',
      nickname: '姜慧敏',
      mockPhone: '模拟号-0135',
      favoriteDish: '招牌鱼籽炸酱面',
      tasteNote: '免蒜',
      birthdayMonth: mPlus2,
      status: 'unsubscribed',
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      unsubscribedDaysAgo: 14,
      joinedDaysAgo: 118,
      visits: [
        { daysAgo: 59, items: ['招牌鱼籽炸酱面', '手工酸梅汤'], hour: 12 },
        { daysAgo: 35, items: ['鲜肉小馄饨', '三鲜豆皮'], hour: 12 }
      ]
    },
    {
      id: 'M1036',
      nickname: '傅海涛',
      mockPhone: '模拟号-0136',
      favoriteDish: '武汉芝麻热干面',
      tasteNote: '重麻重辣',
      birthdayMonth: mPlus3,
      status: 'unsubscribed',
      consent: false,
      consentChannel: 'none',
      frequencyCap: 'none',
      unsubscribedDaysAgo: 25,
      joinedDaysAgo: 140,
      visits: [
        { daysAgo: 79, items: ['武汉芝麻热干面', '虎皮卤蛋'], hour: 9 },
        { daysAgo: 51, items: ['招牌鱼籽炸酱面', '冰镇绿豆汤'], hour: 12 }
      ]
    }
  ];
}

export function createSeedStore(now = new Date()) {
  const baseDate = new Date(now);
  const currentMonth = shopMonth(baseDate);
  const currentYear = shopYear(baseDate);

  const priceMap = new Map(MENU_ITEMS.map((item) => [item.name, item.price]));

  const members = [];
  const orders = [];
  const coupons = [];
  const pointsLedger = [];
  const reminders = [];
  const complianceLogs = [];

  let orderSeq = 1001;
  let couponSeq = 101;
  let ledgerSeq = 1001;
  let logSeq = 1001;
  let reminderSeq = 1001;

  const daysInMonthSoFar = Number(shopDate(now).slice(-2)) - 1;
  const blueprints = buildMemberBlueprints(currentMonth, daysInMonthSoFar);

  for (const bp of blueprints) {
    const joinedAt = isoDaysAgo(baseDate, bp.joinedDaysAgo, 10, 30);
    const unsubscribedAt =
      bp.status === 'unsubscribed'
        ? isoDaysAgo(baseDate, bp.unsubscribedDaysAgo ?? 10, 15, 20)
        : null;

    let pointsBalance = POINTS_RULES.welcomePoints;
    let totalPointsEarned = POINTS_RULES.welcomePoints;
    let totalSpent = 0;
    let lastVisitAt = null;
    const issuedMilestones = new Set();

    // Welcome points ledger entry
    pointsLedger.push({
      id: `PL-${ledgerSeq++}`,
      memberId: bp.id,
      type: 'WELCOME',
      delta: POINTS_RULES.welcomePoints,
      balanceAfter: pointsBalance,
      orderId: null,
      note: '自愿入会赠送欢迎积分',
      createdAt: joinedAt
    });

    // Consent or enrollment compliance log
    complianceLogs.push({
      id: `CL-${logSeq++}`,
      type: bp.consent || bp.status === 'unsubscribed' ? 'CONSENT_GRANTED' : 'ENROLLED_NO_MSG',
      memberId: bp.id,
      memberName: bp.nickname,
      channel: bp.consent ? bp.consentChannel : 'none',
      detail:
        bp.consent || bp.status === 'unsubscribed'
          ? '顾客自愿扫码入会并明确勾选授权提醒渠道'
          : '顾客自愿入会（仅积分享券，明确勾选不接收任何消息）',
      createdAt: joinedAt
    });

    // Historical orders (chronological: oldest -> newest)
    const sortedVisits = [...bp.visits].sort((a, b) => b.daysAgo - a.daysAgo);
    for (const v of sortedVisits) {
      const createdAt = isoDaysAgo(baseDate, v.daysAgo, v.hour || 12, 10 + (orderSeq % 40));
      const orderId = `ORD-${orderSeq++}`;
      const lineItems = v.items.map((name) => ({
        name,
        price: priceMap.get(name) ?? 12,
        qty: 1
      }));
      const subtotal = round2(lineItems.reduce((sum, it) => sum + it.price * it.qty, 0));

      let couponIdUsed = null;
      let couponCodeUsed = null;
      let discountAmount = 0;

      if (v.useBirthdayCoupon && subtotal >= POINTS_RULES.birthdayCoupon.minSpend) {
        const cid = `CPN-${couponSeq++}`;
        const issuedAt = isoDaysAgo(baseDate, Math.min(daysInMonthSoFar, v.daysAgo + 4), 9, 0);
        const code = `TXJ-BD-${bp.id.slice(-3)}${currentMonth}`;
        discountAmount = Math.min(POINTS_RULES.birthdayCoupon.discountAmount, subtotal);
        coupons.push({
          id: cid,
          code,
          memberId: bp.id,
          type: 'BIRTHDAY',
          title: POINTS_RULES.birthdayCoupon.title,
          minSpend: POINTS_RULES.birthdayCoupon.minSpend,
          discountAmount: POINTS_RULES.birthdayCoupon.discountAmount,
          status: 'used',
          issuedAt,
          expiresAt: expiresOn(new Date(issuedAt), POINTS_RULES.birthdayCoupon.validDays),
          usedAt: createdAt,
          usedOrderId: orderId,
          redeemedAmount: discountAmount,
          dedupeKey: `${bp.id}:BD:${currentYear}`
        });
        couponIdUsed = cid;
        couponCodeUsed = code;
      } else if (v.useRewardCoupon && subtotal >= POINTS_RULES.milestoneCoupon.minSpend) {
        const cid = `CPN-${couponSeq++}`;
        const code = `TXJ-RW-${couponSeq}`;
        discountAmount = Math.min(POINTS_RULES.milestoneCoupon.discountAmount, subtotal);
        coupons.push({
          id: cid,
          code,
          memberId: bp.id,
          type: 'POINTS_REWARD',
          title: POINTS_RULES.milestoneCoupon.title,
          minSpend: POINTS_RULES.milestoneCoupon.minSpend,
          discountAmount: POINTS_RULES.milestoneCoupon.discountAmount,
          status: 'used',
          issuedAt: isoDaysAgo(baseDate, v.daysAgo + 8, 10, 0),
          expiresAt: expiresOn(baseDate, POINTS_RULES.milestoneCoupon.validDays - v.daysAgo - 8),
          usedAt: createdAt,
          usedOrderId: orderId,
          redeemedAmount: discountAmount,
          dedupeKey: `${bp.id}:SEED_RW:${couponSeq}`
        });
        couponIdUsed = cid;
        couponCodeUsed = code;
      }

      const finalAmount = round2(subtotal - discountAmount);
      const pointsEarned = Math.floor(finalAmount / POINTS_RULES.yuanPerPoint);

      pointsBalance += pointsEarned;
      totalPointsEarned += pointsEarned;
      totalSpent = round2(totalSpent + finalAmount);
      lastVisitAt = createdAt;

      orders.push({
        id: orderId,
        memberId: bp.id,
        memberName: bp.nickname,
        items: lineItems,
        subtotal,
        discountAmount,
        finalAmount,
        couponIdUsed,
        couponCodeUsed,
        pointsEarned,
        createdAt
      });

      pointsLedger.push({
        id: `PL-${ledgerSeq++}`,
        memberId: bp.id,
        type: 'EARN',
        delta: pointsEarned,
        balanceAfter: pointsBalance,
        orderId,
        note: couponCodeUsed
          ? `到店消费实付 ¥${finalAmount}（核销 ${couponCodeUsed} 减 ¥${discountAmount}）`
          : `到店消费实付 ¥${finalAmount}`,
        createdAt
      });

      // Track milestone crossings
      const milestone = Math.floor(totalPointsEarned / POINTS_RULES.milestoneStep) * POINTS_RULES.milestoneStep;
      if (milestone >= POINTS_RULES.milestoneStep && !issuedMilestones.has(milestone)) {
        issuedMilestones.add(milestone);
        const dedupeKey = `${bp.id}:M${milestone}`;
        const cid = `CPN-${couponSeq++}`;
        coupons.push({
          id: cid,
          code: `TXJ-JF-${bp.id.slice(-3)}${milestone}`,
          memberId: bp.id,
          type: 'POINTS_REWARD',
          title: POINTS_RULES.milestoneCoupon.title,
          minSpend: POINTS_RULES.milestoneCoupon.minSpend,
          discountAmount: POINTS_RULES.milestoneCoupon.discountAmount,
          status: 'unused',
          issuedAt: createdAt,
          expiresAt: expiresOn(new Date(createdAt), POINTS_RULES.milestoneCoupon.validDays),
          usedAt: null,
          usedOrderId: null,
          redeemedAmount: 0,
          dedupeKey
        });
      }
    }

    // Issue unused birthday coupons for selected current-month birthday members
    if (bp.hasUnusedBirthdayCoupon) {
      const cid = `CPN-${couponSeq++}`;
      const issuedAt = isoDaysAgo(baseDate, Math.min(3, daysInMonthSoFar), 9, 0);
      coupons.push({
        id: cid,
        code: `TXJ-BD-${bp.id.slice(-3)}${currentMonth}`,
        memberId: bp.id,
        type: 'BIRTHDAY',
        title: POINTS_RULES.birthdayCoupon.title,
        minSpend: POINTS_RULES.birthdayCoupon.minSpend,
        discountAmount: POINTS_RULES.birthdayCoupon.discountAmount,
        status: 'unused',
        issuedAt,
        expiresAt: expiresOn(new Date(issuedAt), POINTS_RULES.birthdayCoupon.validDays),
        usedAt: null,
        usedOrderId: null,
        redeemedAmount: 0,
        dedupeKey: `${bp.id}:BD:${currentYear}`
      });
    }

    // Issue unused reward coupon for dormant wake-up regulars
    if (bp.hasUnusedRewardCoupon) {
      const cid = `CPN-${couponSeq++}`;
      coupons.push({
        id: cid,
        code: `TXJ-HK-${bp.id.slice(-3)}`,
        memberId: bp.id,
        type: 'POINTS_REWARD',
        title: POINTS_RULES.milestoneCoupon.title,
        minSpend: POINTS_RULES.milestoneCoupon.minSpend,
        discountAmount: POINTS_RULES.milestoneCoupon.discountAmount,
        status: 'unused',
        issuedAt: isoDaysAgo(baseDate, 10, 10, 0),
        expiresAt: expiresOn(baseDate, 35),
        usedAt: null,
        usedOrderId: null,
        redeemedAmount: 0,
        dedupeKey: `${bp.id}:WAKEUP_SEED`
      });
    }

    // Issue expired coupons for testing/demonstrating expiry enforcement
    if (bp.hasExpiredCoupon) {
      const cid = `CPN-${couponSeq++}`;
      coupons.push({
        id: cid,
        code: `TXJ-EXP-${bp.id.slice(-3)}`,
        memberId: bp.id,
        type: 'POINTS_REWARD',
        title: '满20减5 老客回馈券（已过期示例）',
        minSpend: 20,
        discountAmount: 5,
        status: 'expired',
        issuedAt: isoDaysAgo(baseDate, 60, 10, 0),
        expiresAt: expiresOn(baseDate, -15),
        usedAt: null,
        usedOrderId: null,
        redeemedAmount: 0,
        dedupeKey: `${bp.id}:EXPIRED_SEED`
      });
    }

    if (bp.status === 'unsubscribed') {
      complianceLogs.push({
        id: `CL-${logSeq++}`,
        type: 'UNSUBSCRIBED',
        memberId: bp.id,
        memberName: bp.nickname,
        channel: 'none',
        detail: '顾客在会员卡页面点击「一键退订」，已立即停发所有渠道提醒',
        createdAt: unsubscribedAt
      });
    }

    members.push({
      id: bp.id,
      nickname: bp.nickname,
      mockPhone: bp.mockPhone,
      isSimulated: true,
      favoriteDish: bp.favoriteDish,
      tasteNote: bp.tasteNote,
      birthdayMonth: bp.birthdayMonth,
      consent: bp.consent,
      consentChannel: bp.consent ? bp.consentChannel : 'none',
      frequencyCap: bp.consent ? bp.frequencyCap : 'none',
      status: bp.status, // 'active' | 'unsubscribed'
      joinedAt,
      unsubscribedAt,
      pointsBalance,
      totalPointsEarned,
      visitCount: sortedVisits.length,
      totalSpent,
      lastVisitAt
    });
  }

  // Templates with compliance self-check
  const templates = DEFAULT_TEMPLATES.map((tpl) => {
    const check = validateCopyCompliance(tpl.content);
    if (!check.ok) {
      throw new Error(`Seed template ${tpl.id} failed compliance: ${check.message}`);
    }
    return {
      ...tpl,
      createdAt: isoDaysAgo(baseDate, 120, 9, 0)
    };
  });

  // Pre-seed 3 compliant delivered reminders (for active consented regulars)
  const seedReminders = [
    {
      memberId: 'M1001',
      memberName: '陈桂芳阿姨',
      channel: 'wechat',
      templateId: 'TPL-01',
      content: '陈桂芳阿姨您好，招牌鱼籽炸酱面照旧现煮出锅，回复 TD 可退订提醒。',
      daysAgo: 26
    },
    {
      memberId: 'M1003',
      memberName: '林小满',
      channel: 'wechat',
      templateId: 'TPL-01',
      content: '林小满您好，路过陶仙居欢迎进屋吃碗热乎面。回复 TD 随时退订。',
      daysAgo: 17
    },
    {
      memberId: 'M1002',
      memberName: '周建军师傅',
      channel: 'sms',
      templateId: 'TPL-04',
      content:
        '周建军师傅您好，最近早晚微凉，店里11:20前与13:10后人少不排队，双份鱼籽炸酱面配一碗热汤正好暖身。若不希望收到到店提醒，回复TD即刻退订。',
      daysAgo: 12
    }
  ];

  for (const r of seedReminders) {
    reminders.push({
      id: `REM-${reminderSeq++}`,
      memberId: r.memberId,
      memberName: r.memberName,
      channel: r.channel,
      templateId: r.templateId,
      content: r.content,
      status: 'sent',
      compliancePassed: true,
      createdAt: isoDaysAgo(baseDate, r.daysAgo, 10, 15)
    });
  }

  // Pre-seed 2 compliance hard-block audit logs so audit trail is demonstrably active
  complianceLogs.push({
    id: `CL-${logSeq++}`,
    type: 'BLOCKED_SEND',
    memberId: 'M1034',
    memberName: '沈志远',
    channel: 'wechat',
    code: 'MEMBER_UNSUBSCRIBED',
    detail: '拦截原因：顾客「沈志远」已退订消息提醒，红线硬拦截：绝不发送任何消息',
    createdAt: isoDaysAgo(baseDate, 4, 14, 10)
  });

  complianceLogs.push({
    id: `CL-${logSeq++}`,
    type: 'BLOCKED_COPY',
    memberId: 'M1003',
    memberName: '林小满',
    channel: 'wechat',
    code: 'COPY_COMPLIANCE_VIOLATION',
    detail: '拦截原因：文案触发红线拦截，包含禁用表述：「最正宗」(极限词/绝对化用语)、「养胃」(医疗/养生/功效类说法)',
    createdAt: isoDaysAgo(baseDate, 2, 16, 40)
  });

  // Sort orders & logs newest-first or keep chronological (we'll sort when querying, store clean)
  return {
    meta: {
      shopName: '陶仙居鱼籽炸酱面',
      appName: '老顾客复购助手',
      orderRef: 'SAIG-2026-#21',
      simulatedDataNotice: '本系统全部会员与流水均为虚构模拟数据，不含任何真实个人手机号或隐私。',
      seededAt: baseDate.toISOString(),
      version: 1
    },
    counters: {
      memberSeq: 1037,
      orderSeq,
      couponSeq,
      ledgerSeq,
      reminderSeq,
      logSeq,
      templateSeq: 6
    },
    members,
    orders,
    coupons,
    pointsLedger,
    templates,
    reminders,
    complianceLogs
  };
}
