// 红线硬拦截：① 禁止真实学生信息 ② 只用虚拟积分、不涉真实支付/雇佣措辞 ③ 积分单笔上限
import { readTerms } from './terms.mjs';
import { MAX_POINTS_PER_REQUEST } from './domain.mjs';

// 常见姓氏（剔除「计、成、文、国、高、明、方、安」等易与普通词混淆的字，降低误杀）
const SURNAMES = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何罗郑梁谢宋唐许韩冯邓曹彭曾萧田董潘袁蔡蒋余杜叶程魏苏吕丁任沈姚卢姜崔钟谭陆汪范廖石贾夏韦傅邹熊孟秦邱侯薛闫段雷龙黎史陶贺顾毛郝龚邵邢严覃孔向汤欧阳上官司马诸葛';

const RULES = [
  { code: 'PHONE', label: '疑似真实手机号', re: /(?<!\d)1[3-9]\d{9}(?!\d)/ },
  { code: 'IDCARD', label: '疑似身份证号', re: /(?<!\d)\d{17}[\dXx](?!\d)/ },
  { code: 'STUDENT_NO', label: '疑似学号', re: /(学号|工号|证件号)\s*[:：是为]?\s*[A-Za-z]*\d{4,}|(?<!\d)20\d{6,10}(?!\d)/ },
  { code: 'ROOM', label: '疑似精确宿舍门牌号', re: /(\d+\s*(栋|号楼|幢|舍)\s*[-—\s]?\s*\d{3,4})|((?<![\d:：])\d{3,4}\s*(室|寝|寝室|宿舍|房间|房))|((?<![\d:])[A-Za-z]?\d{1,2}-\d{3,4}(?!\d))|(门牌|房号|宿舍号)/ },
  { code: 'EMAIL', label: '疑似邮箱', re: /[\w.+-]+@[\w-]+\.[\w.]+/ },
  { code: 'SOCIAL', label: '疑似社交账号', re: /(微信号|QQ号?|qq号?|vx|VX|wx号)\s*[:：]?\s*[\w-]{5,}/ },
  { code: 'REAL_NAME', label: '疑似真实姓名', re: null }
];

const PAYMENT_RULES = [
  { code: 'REAL_PAY', label: '涉及真实支付', re: /(支付宝|微信支付|微信转|转账|付款|付钱|扫码付|红包|现金|人民币|打钱|收款码)/ },
  { code: 'MONEY', label: '出现金额（只能用虚拟积分）', re: /(\d+(\.\d+)?\s*(元|块钱|块|rmb|RMB)|[¥￥]\s*\d+)/ },
  { code: 'HIRE', label: '雇佣/使唤措辞（应为同学互助）', re: /(雇佣|雇人|雇个|使唤|跑腿费|代劳费|有偿|给钱|花钱)/ }
];

// 以姓氏开头的常用词，避免误杀（如「马上」「周末」「谢谢」）
const SAFE_WORDS = new Set('马上 周末 周边 周一 周二 周三 周四 周五 周六 周日 周天 周围 谢谢 许多 许久 任何 任务 程序 程度 夏天 黄昏 黎明 熊猫 田径 范围 陆续 严重 曾经 向前 毛巾 石头 龙虾 雷雨 汤圆 史上 钟头 贺卡 顾问 何时 何处 杨梅 张贴 李子 刘海 陈述 余下 杜绝 丁点 段落 孔雀 董事 叶子 苏醒 宋体 唐诗 韩语 罗盘 胡同 朱红 邓氏 孙子 吴语 徐徐 潘多 江边'.split(' '));
const NON_NAME_CHARS = /[个人帮带下们位点些的了在是有要去来上饭份快打借取送搬问]/;
const NAME_RE = new RegExp(
  `(?:(?:我叫|我是|姓名|名字|叫做|联系人?|找)\\s*[:：]?\\s*)((?:欧阳|上官|司马|诸葛|[${SURNAMES}])[\\u4e00-\\u9fa5]{1,2})|((?:欧阳|上官|司马|诸葛|[${SURNAMES}])[\\u4e00-\\u9fa5]{1,2})(?=同学|学长|学姐)`,
  'g'
);

// 「王同学」「李学姐」这类匿名称呼允许；「张伟同学」「我叫李明」这类全名拦截
function realNameHit(text) {
  NAME_RE.lastIndex = 0;
  let m;
  while ((m = NAME_RE.exec(text))) {
    const name = m[1] || m[2];
    if (!name || SAFE_WORDS.has(name.slice(0, 2))) continue;
    const given = /^(欧阳|上官|司马|诸葛)/.test(name) ? name.slice(2) : name.slice(1);
    if (!given || NON_NAME_CHARS.test(given)) continue;
    return name;
  }
  return null;
}

export function scanPrivacy(text = '') {
  const s = String(text).normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'');
  const hits = [];
  if(/(?<!\d)1[3-9](?:[\s-]*\d){9}(?!\d)/.test(s)&&!RULES[0].re.test(s))hits.push({code:'PHONE',label:'疑似真实手机号',match:'已隐藏'});
  for (const r of RULES) {
    if (r.code === 'REAL_NAME') {
      const n = realNameHit(s);
      if (n) hits.push({ code: r.code, label: r.label, match: n });
      continue;
    }
    const m = s.match(r.re);
    if (m) hits.push({ code: r.code, label: r.label, match: m[0] });
  }
  return hits;
}

export function scanPayment(text = '') {
  const s = String(text).normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'');
  const hits = [];
  for (const r of PAYMENT_RULES) {
    const m = s.match(r.re);
    if (m) hits.push({ code: r.code, label: r.label, match: m[0] });
  }
  return hits;
}

export function checkPoints(points) {
  if (points === undefined || points === null || points === '') return { ok: true, points: null };
  const n = Number(points);
  if (!Number.isFinite(n) || !Number.isInteger(n)) return { ok: false, reason: '虚拟积分必须是整数' };
  if (n < 1) return { ok: false, reason: '虚拟积分至少 1 分' };
  if (n > MAX_POINTS_PER_REQUEST) return { ok: false, reason: `单笔虚拟积分上限 ${MAX_POINTS_PER_REQUEST}，已拦截（${n}）` };
  return { ok: true, points: n };
}

// 求助文本统一体检：隐私 + 支付措辞
export function guardRequestText(text) {
  const violations = [...scanPrivacy(text), ...scanPayment(text)];
  const points=readTerms(text).allValues;
  if(points.some(n=>!Number.isSafeInteger(n)||n<1||n>MAX_POINTS_PER_REQUEST))
    violations.push({code:'POINTS',label:'虚拟积分限 1 至 '+MAX_POINTS_PER_REQUEST+' 的整数'});
  return { ok: violations.length === 0, violations };
}

// 新增虚拟同学：必须带「虚拟同学」前缀、不带门牌/学号/手机号
export function guardStudent(st) {
  const violations = [];
  if (!st || typeof st !== 'object') return { ok: false, violations: [{ code: 'INVALID', label: '数据格式错误' }] };
  if (typeof st.name !== 'string' || !/^虚拟同学[·・]?[一-龥A-Za-z0-9]{1,8}$/.test(st.name)) {
    violations.push({ code: 'NOT_VIRTUAL', label: '名称必须为「虚拟同学·代号」格式', match: String(st.name ?? '') });
  }
  const blob = JSON.stringify(st).replace(/"name":"虚拟同学[^"]*"/, '');
  violations.push(...scanPrivacy(blob).filter((v) => v.code !== 'REAL_NAME'));
  const nameBody = String(st.name ?? '').replace(/^虚拟同学[·・]?/, '');
  if (new RegExp(`^(欧阳|上官|司马|诸葛|[${SURNAMES}])[\\u4e00-\\u9fa5]{1,2}$`).test(nameBody) && !/豚$/.test(nameBody)) {
    violations.push({ code: 'REAL_NAME', label: '代号疑似真实姓名，请用「XX豚」类昵称', match: nameBody });
  }
  return { ok: violations.length === 0, violations };
}

// 全量审计：扫描整个状态，供 /api/privacy-audit 和测试使用
export function auditState(state) {
  const issues = [];
  for (const st of state.students || []) {
    const g = guardStudent(st);
    if (!g.ok) issues.push({ where: `student:${st.id}`, violations: g.violations });
    if (st.virtual !== true) issues.push({ where: `student:${st.id}`, violations: [{ code: 'NOT_VIRTUAL', label: '缺少虚拟标记' }] });
  }
  for (const rq of state.requests || []) {
    const g = guardRequestText(rq.text);
    if (!g.ok) issues.push({ where: `request:${rq.id}`, violations: g.violations });
    if (rq.points > MAX_POINTS_PER_REQUEST) issues.push({ where: `request:${rq.id}`, violations: [{ code: 'POINTS', label: '积分超上限' }] });
  }
  return { ok: issues.length === 0, issues, checkedStudents: (state.students || []).length, checkedRequests: (state.requests || []).length };
}
