import { randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const id = prefix => prefix + '-' + randomUUID();
export const sha = data => createHash('sha256').update(data).digest('hex');
export const now = () => new Date().toISOString();
export const xml = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');

export function check(condition, message = '输入有误', status = 400) {
  if (!condition) throw Object.assign(new Error(message), {status});
}
export function find(rows, key) {
  const row = rows.find(x => x.id === key);
  check(row, '记录不存在', 404);
  return row;
}
export function str(value, limit = 80, required = false) {
  if (!required && value == null) return '';
  check(typeof value === 'string' && value.length <= limit && !/[\0-\x08\x0b-\x1f]/.test(value), '请检查文本类型和长度');
  check(!required || value.trim(), '缺少必要内容');
  return value.trim();
}
export function redact(value) {
  return String(value).replace(/[\w.+-]+@[\w.-]+\.\w+|(?:\d[ -]?){7,}X?|MY-[A-Z0-9]{4}|(?:微信|电话|姓名|我叫|住址|邮箱|联系我|weixin|wechat|phone|name is)[^，,。！？\n]*/gi,'[已隐去]');
}
export function publicText(value, limit, required = false) {
  const s = str(value, limit, required);
  check(redact(s) === s && !/(?:https?|file|javascript|data):|www\.|[<>]/i.test(s), '公开文本不可包含联系方式、链接或标签');
  return s;
}
export function csv(rows) {
  const cell = v => {
    const s = String(v ?? '').replace(/[\r\n\t]/g,' ');
    return '"' + (/^[\s\p{Cf}]*[=+\-@＝＋－＠]/u.test(s) ? "'" : '') + s.replaceAll('"','""') + '"';
  };
  return '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
