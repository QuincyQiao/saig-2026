import { randomUUID } from 'node:crypto';

export const id = prefix => prefix + '-' + randomUUID();
export const now = () => new Date().toISOString();
export const day = iso => new Date(Date.parse(iso) + 8 * 3600000).toISOString().slice(0, 10);
export const sum = (items, fn) => items.reduce((n, x) => n + fn(x), 0);
export function check(ok, message, status = 422) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function permit(ok) {
  check(ok, '此身份无权执行该操作', 403);
}
export function integer(n, low, high) {
  check(Number.isSafeInteger(n) && n >= low && n <= high, `请填写 ${low} 至 ${high} 的整数`);
  return n;
}
export function pick(v, list) {
  check(list.includes(v), '选项无效');
  return v;
}
export function string(v, limit = 300) {
  check(typeof v === 'string' && v.trim() && v.length <= limit, '文字长度或格式不符合要求');
  return v.normalize('NFKC').trim();
}
export const compact = v => String(v).normalize('NFKC').toLowerCase().replace(/[\s\p{Cf}\p{P}_]/gu, '');
export const payment = /微[信芯]|加微|加v|wx|wechat|weixin|支付宝|alipay|现金|信用卡|储蓄卡|银行|扫码付|转[账帐]|红包|收款|付款码|二维码|私下付|人民币|块钱|[\d十百两一二三四五六七八九](?:块|元|角)|rmb|cny|paypal|cash|bankcard|wiretransfer|venmo|dollars?|usd|realmoney|[$¥€]/i;
export const privateData = /手机|电话|座机|联系(方式|号码)|号码|尾号|学号|证件|身份证|真实(姓名|身份)|实名|姓名|我叫|邮箱|邮件地址|qq|课表|房号|寝室号|门牌|[宿寝]舍号|住址|班级|[0-9]{7,}|[一二三四五六七八九零〇幺]{7,}|\d{3,4}(室|号房|寝)|[栋楼层]\d{3,4}(?!\d)/iu;
export const unsafe = v => /[<>\\/@]|sk[-_]|bearer\s|(?:token|secret|api[_-]?key|password|密钥|密码)\s*[:=]/i.test(v) ||
  payment.test(compact(v)) || privateData.test(compact(v.normalize('NFKC').replace(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g,'时刻')));
export function safe(v, limit) {
  const text = string(v, limit);
  check(!unsafe(text), '只支持虚拟积分，请移除身份、支付和敏感信息');
  return text;
}
export function student(s, actor) {
  const p = s.students.find(x => x.id === actor);
  check(p, '同学不存在', 404);
  return p;
}
export function findOrder(s, orderId) {
  const o = s.orders.find(x => x.id === orderId);
  check(o, '互助单不存在', 404);
  return o;
}
export function owner(auth, order) {
  return auth.role === 'requester' && auth.actor === order.requesterId;
}
export function partner(auth, order) {
  return auth.role === 'helper' && auth.actor === order.helperId;
}
export function participant(auth, order) {
  return owner(auth, order) || partner(auth, order);
}
export function phase(o, ...allowed) {
  check(allowed.includes(o.status), '当前进度不支持该操作', 409);
}
