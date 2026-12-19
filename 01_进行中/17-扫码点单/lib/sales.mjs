import { formatTicketTime, statusText } from './receipt.mjs';

export function salesSummary(orders) {
  let count = 0, revenueCents = 0, takeaway = 0;
  const dishes = new Map();
  for (const o of orders) {
    if (o.status === 'cancelled' || o.awaitingApproval || o.rejectedAt || o.voidedAt) continue;
    count++;
    revenueCents += o.totalCents;
    if (o.mode === 'takeaway') takeaway++;
    for (const line of o.lines) {
      const dish = dishes.get(line.id) ?? { id: line.id, qty: 0, cents: 0 };
      dish.name = line.name;
      dish.qty += line.qty;
      dish.cents += line.subtotalCents;
      dishes.set(line.id, dish);
    }
  }
  const popular = [...dishes.values()].sort((a, b) => b.qty - a.qty || b.cents - a.cents);
  return { count, revenueCents, takeaway, takeawayRate: count ? Math.round(1000 * takeaway / count) / 10 : 0, popular };
}

function cell(value) {
  const raw = String(value).replace(/[\r\n\t]/g, ' ');
  const text = /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
  return '"' + text.replaceAll('"', '""') + '"';
}

const amount = cents => Math.trunc(cents / 100) + '.' + String(cents % 100).padStart(2, '0');
export function salesCsv(orders) {
  const rows = [['下单时间','单号','方式','桌号','状态','菜品明细（单价×数量）','菜品金额（元）','盒数','盒费（元）','订单合计（元）','计入营收（元）']];
  for (const o of orders) {
    rows.push([formatTicketTime(o.createdAt), '#' + o.no, o.mode === 'dine' ? '堂食' : '打包', o.table ?? '',
      (o.demo ? '演示 · ' : '') + statusText(o.status), o.lines.map(l => l.name + ' ' + amount(l.unitCents) + '×' + l.qty).join(' / '),
      amount(o.itemsCents), o.boxCount, amount(o.boxCents), amount(o.totalCents), amount(o.status === 'cancelled'||o.awaitingApproval||o.rejectedAt||o.voidedAt ? 0 : o.totalCents)]);
  }
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
