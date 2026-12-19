// 58mm 热敏后厨单：每行 32 个半角宽度（汉字算 2），前后端共用。
import { formatYuan } from './pricing.mjs';

export const RECEIPT_COLS = 32;

export function textWidth(s) {
  let w = 0;
  for (const ch of String(s)) w += charWidth(ch);
  return w;
}

function charWidth(ch) {
  const c = ch.codePointAt(0);
  if (c < 0x20) return 0;
  if (c < 0x7f) return 1;
  if (c >= 0xa0 && c < 0x0300) return 1; // ¥ · 等拉丁符号
  if (c >= 0xff61 && c <= 0xff9f) return 1; // 半角片假名
  return 2;
}

function padEnd(s, w) {
  return s + ' '.repeat(Math.max(0, w - textWidth(s)));
}
function padStart(s, w) {
  return ' '.repeat(Math.max(0, w - textWidth(s))) + s;
}
function center(s, w = RECEIPT_COLS) {
  const left = Math.max(0, Math.floor((w - textWidth(s)) / 2));
  return ' '.repeat(left) + s;
}
/** 按显示宽度折行 */
export function wrap(s, w) {
  const out = [];
  let line = '';
  for (const ch of String(s)) {
    if (textWidth(line + ch) > w) {
      out.push(line);
      line = '';
    }
    line += ch;
  }
  if (line || !out.length) out.push(line);
  return out;
}

const STATUS_TEXT = { pending: '待接单', cooking: '制作中', ready: '待取餐', served: '已上桌', done: '已取餐', cancelled: '已取消' };
export function statusText(s) {
  return STATUS_TEXT[s] ?? s;
}

export function formatTicketTime(ts) {
  const d = new Date(ts);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 生成后厨小票文本（每行 ≤ 32 宽） */
export function formatTicket(order, { shopName = '陶仙居鱼籽炸酱面', cols = RECEIPT_COLS } = {}) {
  const rule = '-'.repeat(cols);
  const L = [];
  L.push(center(shopName, cols));
  L.push(center('后厨单', cols));
  L.push(rule);
  const where = order.mode === 'takeaway' ? '打包自提' : `${order.table}号桌 堂食`;
  L.push(center(`#${order.no}  ${where}`, cols));
  L.push(rule);
  L.push(`下单 ${formatTicketTime(order.createdAt)}`);
  L.push(rule);
  const amountW = 8;
  const qtyW = 4;
  const nameW = cols - qtyW - amountW;
  for (const line of order.lines) {
    const nameParts = wrap(line.name, nameW);
    nameParts.forEach((part, i) => {
      if (i === 0) L.push(padEnd(part, nameW) + padStart('x' + line.qty, qtyW) + padStart(formatYuan(line.subtotalCents), amountW));
      else L.push(part);
    });
  }
  if (order.boxCount > 0) {
    L.push(padEnd('打包盒', nameW) + padStart('x' + order.boxCount, qtyW) + padStart(formatYuan(order.boxCents), amountW));
  }
  L.push(rule);
  L.push(padEnd('合计', cols - 12) + padStart('¥' + formatYuan(order.totalCents), 12));
  if (order.notes?.length || order.remark) {
    L.push(rule);
    const noteText = [...(order.notes ?? []), order.remark].filter(Boolean).join(' / ');
    for (const part of wrap('口味：' + noteText, cols)) L.push(part);
  }
  L.push(rule);
  L.push(center(order.mode === 'takeaway' ? '出餐后叫号取餐' : '出餐后送至桌位', cols));
  L.push('');
  return L.join('\n');
}
