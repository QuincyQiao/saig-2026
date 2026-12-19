import { computeAnalytics } from './domain.mjs';
import { assertCanSendMessage } from './compliance.mjs';

function cell(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[\s\p{C}]*[=+@-]/u.test(text.normalize('NFKC'))) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function exportCsv(kind, state, now, windowDays) {
  let rows;
  if (kind === 'members') {
    rows = [['会员ID','称呼','生日月','入会时间','授权状态','渠道','频次','退订时间','积分余额','累计积分','累计订单','累计实付'],
      ...state.members.map(m => [m.id, m.nickname, m.birthdayMonth, m.joinedAt,
        m.status === 'unsubscribed' ? '已退订' : assertCanSendMessage(m).allowed ? '已授权' : '未授权',
        m.consentChannel, m.frequencyCap, m.unsubscribedAt, m.pointsBalance, m.totalPointsEarned,
        m.visitCount, m.totalSpent.toFixed(2)])];
  } else if (kind === 'redemptions') {
    const orders = new Map(state.orders.map(o => [o.id, o]));
    rows = [['核销时间','订单ID','会员ID','券ID','券码','券名称','发券时间','截止时间','原价','抵扣','实付','新增积分'],
      ...state.coupons.filter(c => c.status === 'used').map(c => {
        const o = orders.get(c.usedOrderId);
        return [c.usedAt, o.id, c.memberId, c.id, c.code, c.title, c.issuedAt, c.expiresAt,
          o.subtotal.toFixed(2), c.redeemedAmount.toFixed(2), o.finalAmount.toFixed(2), o.pointsEarned];
      })];
  } else {
    const a = computeAnalytics(state, { windowDays }, now);
    const r = a.repurchase;
    const summary = [a.windowStart, a.windowEnd, r.repeatBuyersCount, r.activeBuyersCount, r.ratePercent + '%'];
    rows = [['窗口起点','窗口终点','复购人数','消费人数','复购率','会员ID','称呼','距上次天数','订单数','实付','平均间隔天','是否复购','订单ID列表'],
      ...a.rfm.map((m, i) => [...summary, m.memberId, m.nickname, m.recencyDays, m.frequency,
        m.monetary.toFixed(2), m.cycleDays, m.frequency >= 2 ? '是' : '否',
        r.allActiveBuyers[i].orders.map(o => o.id).join(' ')])];
    if (!a.rfm.length) rows.push([...summary, ...Array(8).fill('')]);
  }
  return '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
