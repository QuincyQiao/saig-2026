// 输入边界在路由和领域函数间共享。错误只携带可公开字段。
export function requireThat(condition, message, status = 400, extra = {}) {
  if (!condition) throw Object.assign(new Error(message), { status, extra });
}
export function str(value, max = 120, optional = false) {
  if (optional && value == null) return '';
  requireThat(typeof value === 'string' && value.length <= max && (optional || value.trim()) &&
    !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(value), '文本为空、过长或包含无效字符');
  return value.trim();
}
export function strings(value = [], limit = 24, max = 50) {
  requireThat(Array.isArray(value) && value.length <= limit, '列表无效或过长');
  return value.map(x => str(x, max));
}
export function oneOf(value, choices) {
  requireThat(choices.includes(value), '无效选项');
  return value;
}
export function number(value, min, max, integer = true) {
  requireThat((integer ? Number.isSafeInteger(value) : Number.isFinite(value)) && value >= min && value <= max, '数值超出允许范围');
  return value;
}
export function cents(yuan) {
  const n = number(yuan, 0, 1e7, false) * 100;
  requireThat(Math.abs(n - Math.round(n)) < 1e-6, '金额最多两位小数');
  return Math.round(n);
}
export function shopDate(offset = 0, now = Date.now()) {
  return new Date(now + 28800000 + offset * 86400000).toISOString().slice(0, 10);
}
export function lookup(list, id) {
  const row = list.find(x => x.id === id);
  requireThat(row, '找不到对应记录', 404);
  return row;
}
const pii = [
  /[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,
  /(?:微信|威信|薇信|微号|v信|vx|wx|wechat|qq|扣扣)(?:号|id)?[\s:是为]*[-_a-z0-9]{4,}/gi,
  /(?:\+?86[ -]?)?(?:1[3-9](?:[ .-]*\d){9}|0\d{2,3}[- ]?\d{7,8})/g,
  /(?:\d[\s-]*){7,}[Xx]?/g,
  /[\p{Script=Han}]{1,16}(?:大道|街|路|巷|小区|花园|公寓|大厦|苑|村)[\d一二三四五六七八九十A-Z号座幢栋楼单元室房户\s-]+/gu,
  /\d+(?:号楼|栋|幢|单元|室)[\d号座幢栋楼单元室房户\s-]*/g,
  /(?:住址|地址|住在|送到我家|身份证号?)[ :是为]*[^,。!;\n]{2,45}/g,
  /(?:姓[名氏]|联系人|收货人|我叫|真实姓名|顾客姓名)[ :是为]*[\p{Script=Han}]{2,4}/gu,
  /[\p{Script=Han}]{1,3}(?:先生|女士|小姐)/gu,
  /(?:订单号|单号)[ :是为]*[\w-]+/g
];
export function maskPII(text) {
  let clean = text.normalize('NFKC').replace(/\p{Cf}/gu, '');
  for (const re of pii) clean = clean.replace(re, '***');
  return clean;
}
const EXTREME = [
  '最正宗', '正宗第一', '全武汉最好吃', '全武汉第一', '全国第一', '全市第一', '第一', '顶级', '绝无仅有',
  '独一无二', '独家秘方', '唯一', '最好吃', '最好', '最佳', '最优', '最强', '最棒', '最地道', '最美味',
  '最受欢迎', '最火', '最便宜', '最低价', '最新鲜', '最高级', '最大', '最香', '最鲜', '天花板', '极品',
  '极致', '首选', '首家', '冠军', '王牌', '国家级', '世界级', '史上', '万能', '百分百', '100%', '无敌',
  '神级', '全网', '销量冠军', '遥遥领先', '老字号',
];
// 功效类说法（普通食品不得宣传保健、治疗功能）
const EFFICACY = [
  '滋补', '养生', '养生治病', '健脾', '养胃', '暖胃', '护胃', '治胃病', '治病', '治愈', '防病', '祛病',
  '降三高', '降血压', '降血糖', '降血脂', '降压', '降糖', '降脂', '降酸',
  '润肺', '祛湿', '去湿', '排毒', '清热解毒', '清热', '去火', '降火', '败火', '消暑', '解暑', '开胃',
  '助消化', '美容', '养颜', '补钙', '补血', '补气', '补肾', '壮阳', '减肥', '瘦身', '刮油', '增强免疫',
  '提高免疫', '免疫力', '抗衰', '抗癌', '防癌', '抗病毒', '消炎', '延年益寿', '长寿', '安神', '助眠',
  '治疗', '根治', '疗效', '药膳', '食疗', '保健', '调理', '活血', '护肝', '养肝', '益气', '强身',
];
// 假评价、刷好评话术
const FAKE_REVIEW = [
  '好评如潮', '五星好评', '好评返现', '晒图返现', '刷单', '刷好评', '万人推荐', '回头客都说', '吃过的都说',
  '人气王', '网红爆款', '爆款', '顾客评价', '食客评价',
];

const rules = [
  ['extreme', '极限词', new RegExp(EXTREME.join('|')+'|第[1壹]|top1|no1|最[佳棒牛纯高正强好火热爆]|顶尖|独家配方|首屈一指|100%', 'i')],
  ['efficacy', '功效宣传', new RegExp(EFFICACY.join('|')+'|改善睡眠|促进?消化|减脂|三高克星|补脑|滋阴|功效|预防疾病|增强体质|调节血糖')],
  ['fake_review', '虚假或诱导评价', new RegExp(FAKE_REVIEW.join('|')+'|刷.{0,3}评|假评|虚假好评|[伪编]造.{0,3}评|代写.{0,3}评|水军|[删撤改].{0,5}评|差评.{0,5}[删撤改]|改成五星|好评.{0,5}[返送奖礼]|[求给买].{0,3}(好评|五星)|[月已]售[0-9一二三四五六七八九十百千万]')],
  ['refund', '赔付承诺', /退款|退钱|退还|退费|全额退|退.{0,5}[元款钱]|赔偿|赔付|补偿|补发|补送|赔您|赔你|免单|免费重做|原路退|退给/],
  ['cashback', '返现或利益诱导', /返现|返利|返款|返现金|返钱|返.{0,4}元|红包|转账|现金回馈|返钱|返券/]
];
export function audit(text) {
  const norm = text.normalize('NFKC').replace(/\p{Cf}/gu, '');
  const compact = norm.replace(/[^\p{L}\p{N}%]/gu, '');
  const hits = [];
  if (maskPII(norm) !== norm || /1[3-9]\d{9}/.test(compact))
    hits.push({ category: 'pii', label: '个人信息', word: '***' });
  for (const [category, label, re] of rules) {
    const match = compact.match(re);
    if (match) hits.push({ category, label, word: match[0] });
  }
  return hits;
}
export function guard(text, suggestion = '请改用菜品、口味或做法的客观描述') {
  const hits = audit(text);
  requireThat(!hits.length, '文案未通过合规检查', 422, { hits, violations: hits, cleanSuggestion: suggestion });
}
