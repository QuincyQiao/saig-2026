// 领域常量：互助类别、四维权重、扩圈层级、防骚扰硬上限、虚拟积分上限
export const MAX_CANDIDATES_PER_ROUND = 3; // 硬上限：每轮最多问 3 只豚豚
export const MAX_POINTS_PER_REQUEST = 50; // 单笔虚拟积分上限
export const DEFAULT_POINTS = 10;
export const MAX_ROUNDS = 8; // 24 名同学 / 每轮 3 人
export const COOLDOWN_LIMIT = 2; // 近期被派单 ≥2 次 → 冷却，不再打扰

export const WEIGHTS = Object.freeze({ distance: 0.3, time: 0.25, willing: 0.25, credit: 0.2 });
export const WEIGHT_LABELS = { distance: '距离近', time: '空闲匹配', willing: '意愿契合', credit: '信用响应' };

export const CATEGORIES = [
  { id: 'food', name: '带饭', kw: ['带饭', '带份', '外卖', '食堂', '奶茶', '早餐', '早饭', '午饭', '晚饭', '夜宵', '打包', '饭', '面', '粉', '咖啡', '拿铁', '饮品', '买水', '果茶', '汉堡'] },
  { id: 'parcel', name: '取快递', kw: ['快递', '包裹', '驿站', '取件', '代取'] },
  { id: 'print', name: '打印资料', kw: ['打印', '复印', '讲义', '扫描', '实验报告', '论文', '带资料', '送资料', '取资料', '资料', '课件', '文件'] },
  { id: 'study', name: '学习答疑', kw: ['答疑', '作业', '高数', '线代', '讲题', '复习', '考试', '题目', '英语', '概率'] },
  { id: 'tech', name: '电脑求助', kw: ['电脑', '装系统', '网络', 'wifi', 'WiFi', '软件', '蓝屏', '笔记本', '代码', '编程', '打印机故障', '打印机卡纸', '打印机连不上', '打印机坏', '打印机维修', '设备故障', '故障', '卡纸', '驱动', '报错', '连不上', '维修'] },
  { id: 'move', name: '搬运帮手', kw: ['搬运', '搬家', '纸箱', '搬', '行李', '箱子', '抬', '扛'] },
  { id: 'sport', name: '运动搭子', kw: ['跑步', '羽毛球', '篮球', '健身', '打球', '陪练', '夜跑', '乒乓'] },
  { id: 'photo', name: '拍摄活动', kw: ['拍照','拍摄','摄影','跟拍','合影','合照','拍视频','社团照片','拍张照'] },
  { id: 'delivery', name: '取送物品', kw: ['取书','取图书','还书','借还','还图书','归还','送书','代拿','送东西','取物','送物','取东西','拿书','送到服务台'] },
  { id: 'other', name: '其他互助', kw: [] },
  { id: 'lend', name: '借物品', kw: ['借', '充电器', '雨伞', '计算器', '数据线', '充电宝', '尺子'] }
];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const categoryName = (id) => CATEGORIES.find((c) => c.id === id)?.name || id;

// 扩圈层级：每轮自动外扩一级；本圈不足 3 人时同轮内继续外扩补位
export const LEVELS = [
  { level: 1, name: '精准圈', radius: 600, timeGap: 0, minWilling: 0.5 },
  { level: 2, name: '扩圈①', radius: 1200, timeGap: 30, minWilling: 0.3 },
  { level: 3, name: '扩圈②', radius: 2000, timeGap: 60, minWilling: 0.15 },
  { level: 4, name: '全校圈', radius: Infinity, timeGap: Infinity, minWilling: 0 }
];

// ---------- 可配置权重：任意非负输入 → 四维归一化为 100% ----------
export const WEIGHT_KEYS = Object.freeze(['distance', 'time', 'willing', 'credit']);

/**
 * 归一化权重：接受百分数（30）或小数（0.3），负数/非数字视为 0；
 * 全为 0 或缺失时回退默认。结果保留 4 位小数，且四项之和严格等于 1。
 */
export function normalizeWeights(input, fallback = WEIGHTS) {
  const src = input && typeof input === 'object' ? input : {};
  const raw = WEIGHT_KEYS.map((k) => {
    const v = Number(src[k]);
    return Number.isFinite(v) && v > 0 ? Math.min(v, 1e6) : 0;
  });
  const sum = raw.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return { ...fallback };
  const r4 = WEIGHT_KEYS.map((_, i) => Math.round((raw[i] / sum) * 10000));
  const maxI = r4.indexOf(Math.max(...r4));
  r4[maxI] += 10000 - r4.reduce((a, b) => a + b, 0); // 舍入残差补到最大项，保证和恰为 1
  const out = {};
  WEIGHT_KEYS.forEach((k, i) => (out[k] = r4[i] / 10000));
  return out;
}

export const weightsToPct = (w) => Object.fromEntries(WEIGHT_KEYS.map((k) => [k, Math.round(w[k] * 1000) / 10]));
export const sameWeights = (a, b) => WEIGHT_KEYS.every((k) => Math.abs((a?.[k] ?? -1) - (b?.[k] ?? -2)) < 1e-4);
