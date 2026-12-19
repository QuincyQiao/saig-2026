import { generateActivityPlan } from './generator.mjs';
import { generateScopeToken, computeScopedContactHash, maskContact } from './isolation.mjs';

/**
 * 3 个江岸区本地文化活动一键样例（全部使用虚拟体验者，零真实个人隐私）
 */
export const PRESET_THEMES = [
  {
    id: 'act-lihuangpi-photo',
    title: '黎黄陂路老里份建筑摄影沙龙',
    subtitle: '红砖拱窗下的百年汉口光影漫步',
    dateText: '2026年12月26日（周六）14:30 - 17:00',
    location: '江岸区黎黄陂路巴公房子广场及街头博物馆',
    capacity: 24,
    category: 'photography',
    posterStyle: 'magazine',
    host: '江岸区墨以文化',
    customNotes: '重点打卡巴公房子红砖立面、同兴里与咸安坊周边街区，手机与微单皆宜。'
  },
  {
    id: 'act-jiangtan-heritage',
    title: '汉口江滩非遗手作市集',
    subtitle: '江风与匠心相遇 · 汉绣/大漆/剪纸微工坊',
    dateText: '2026年12月27日（周日）10:00 - 16:30',
    location: '江岸区汉口江滩三阳广场林荫步道',
    capacity: 40,
    category: 'heritage',
    posterStyle: 'market',
    host: '江岸区墨以文化',
    customNotes: '分上午、下午两轮次开放手作材料包，现场集章兑换江岸风物明信片。'
  },
  {
    id: 'act-baqi-redstudy',
    title: '八七会址红色剧本微研学',
    subtitle: '1927·汉口风云实景史料寻证与思辨沙龙',
    dateText: '2027年01月02日（周六）09:30 - 12:00',
    location: '江岸区鄱阳街139号八七会议会址纪念馆及周边街区',
    capacity: 18,
    category: 'redstudy',
    posterStyle: 'exhibition',
    host: '江岸区墨以文化',
    customNotes: '全流程坚持史实严谨、馆内静默寻证，馆外研学空间复盘分享。'
  }
];

function makeVirtualReg(activityId, index, { nickname, phone, note, checkedIn, checkInType, hoursAgo }) {
  const createdAt = new Date(Date.now() - hoursAgo * 3600 * 1000).toISOString();
  return {
    id: `reg-${activityId.slice(-6)}-${String(index).padStart(2, '0')}`,
    activityId,
    name: `${nickname}（虚拟体验者）`,
    isVirtualParticipant: true,
    contactMasked: `${maskContact(phone)}（虚拟号）`,
    contactHash: computeScopedContactHash(activityId, phone),
    note,
    consentCurrentActivityOnly: true,
    consentText: '已勾选：仅授权用于本次活动签到核验与行前通知，不跨活动复用',
    createdAt,
    checkedIn,
    checkInType: checkedIn ? (checkInType || 'ontime') : null,
    checkedInAt: checkedIn ? new Date(Date.now() - Math.max(1, hoursAgo - 2) * 3600 * 1000).toISOString() : null,
    ticketCode: `${activityId.slice(4, 8).toUpperCase()}-${String(100 + index)}`
  };
}

export function buildSeedDataset() {
  const activities = PRESET_THEMES.map((preset) => {
    const plan = generateActivityPlan(preset);
    const scopeToken = generateScopeToken(preset.id, `seed${preset.id.slice(-4)}`);
    return {
      id: preset.id,
      title: preset.title,
      subtitle: plan.subtitle,
      dateText: preset.dateText,
      location: preset.location,
      capacity: preset.capacity,
      category: plan.category,
      posterStyle: preset.posterStyle,
      host: preset.host,
      scopeToken,
      status: 'active',sample:true,
      createdAt: new Date(Date.now() - 48 * 3600 * 1000).toISOString(),
      updatedAt: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      plan,
      summaryNote: ''
    };
  });

  const registrationsByActivity = {
    'act-lihuangpi-photo': {
      activityId: 'act-lihuangpi-photo',
      // 公开报名页访问次数（仅聚合计数，演示数据），用于复盘「报名转化率」
      publicViews: 18,
      registrations: [
        makeVirtualReg('act-lihuangpi-photo', 1, { nickname: '江岸影像01', phone: '19900001001', note: '自带微单，期待巴公房子机位', checkedIn: true, checkInType: 'ontime', hoursAgo: 36 }),
        makeVirtualReg('act-lihuangpi-photo', 2, { nickname: '里份漫步02', phone: '19900001002', note: '手机街拍新手，想学光影构图', checkedIn: true, checkInType: 'ontime', hoursAgo: 30 }),
        makeVirtualReg('act-lihuangpi-photo', 3, { nickname: '汉口光影03', phone: '19900001003', note: '建筑学专业学生', checkedIn: true, checkInType: 'ontime', hoursAgo: 25 }),
        makeVirtualReg('act-lihuangpi-photo', 4, { nickname: '红砖拾光04', phone: '19900001004', note: '周末城市漫步打卡', checkedIn: true, checkInType: 'late', hoursAgo: 18 }),
        makeVirtualReg('act-lihuangpi-photo', 5, { nickname: '江城快门05', phone: '19900001005', note: '已确认行前时间', checkedIn: false, checkInType: null, hoursAgo: 12 })
      ],
      reminders: [
        {
          id: 'rem-seed-01',
          activityId: 'act-lihuangpi-photo',
          timing: 'before24h',
          timingLabel: '开场前24小时提醒',
          channel: '站内/短信模拟通知（仅限本活动授权名单）',
          message: activities[0].plan.copywriting.reminderTemplates.before24h,
          sentAt: new Date(Date.now() - 6 * 3600 * 1000).toISOString(),
          recipientCount: 5,
          receipts: [
            { registrationId: 'reg--photo-01', name: '江岸影像01（虚拟体验者）', status: 'DELIVERED_SIMULATED' },
            { registrationId: 'reg--photo-02', name: '里份漫步02（虚拟体验者）', status: 'DELIVERED_SIMULATED' },
            { registrationId: 'reg--photo-03', name: '汉口光影03（虚拟体验者）', status: 'DELIVERED_SIMULATED' },
            { registrationId: 'reg--photo-04', name: '红砖拾光04（虚拟体验者）', status: 'DELIVERED_SIMULATED' },
            { registrationId: 'reg--photo-05', name: '江城快门05（虚拟体验者）', status: 'DELIVERED_SIMULATED' }
          ]
        }
      ]
    },
    'act-jiangtan-heritage': {
      activityId: 'act-jiangtan-heritage',
      // 公开报名页访问次数（仅聚合计数，演示数据），用于复盘「报名转化率」
      publicViews: 14,
      registrations: [
        makeVirtualReg('act-jiangtan-heritage', 1, { nickname: '江滩手作01', phone: '19900002001', note: '想体验大漆团扇', checkedIn: true, checkInType: 'ontime', hoursAgo: 28 }),
        makeVirtualReg('act-jiangtan-heritage', 2, { nickname: '汉绣书签02', phone: '19900002002', note: '亲子同行体验', checkedIn: true, checkInType: 'ontime', hoursAgo: 20 }),
        makeVirtualReg('act-jiangtan-heritage', 3, { nickname: '三阳剪纸03', phone: '19900002003', note: '对非遗文创感兴趣', checkedIn: false, checkInType: null, hoursAgo: 10 })
      ],
      reminders: []
    },
    'act-baqi-redstudy': {
      activityId: 'act-baqi-redstudy',
      // 公开报名页访问次数（仅聚合计数，演示数据），用于复盘「报名转化率」
      publicViews: 9,
      registrations: [
        makeVirtualReg('act-baqi-redstudy', 1, { nickname: '鄱阳寻证01', phone: '19900003001', note: '高校历史研学爱好者', checkedIn: true, checkInType: 'ontime', hoursAgo: 22 }),
        makeVirtualReg('act-baqi-redstudy', 2, { nickname: '江岸青年02', phone: '19900003002', note: '关注1927汉口史实', checkedIn: true, checkInType: 'ontime', hoursAgo: 16 }),
        makeVirtualReg('act-baqi-redstudy', 3, { nickname: '初心研学03', phone: '19900003003', note: '期待小组沙盘复盘', checkedIn: false, checkInType: null, hoursAgo: 8 })
      ],
      reminders: []
    }
  };

  return { activities, registrationsByActivity };
}
