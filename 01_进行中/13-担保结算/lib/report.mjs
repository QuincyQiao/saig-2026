// 以北京时间的日界线截取累计余额，单列当日业务发生额。
import { cnDate, fmt, EscrowError, STATUS_LABELS, FINAL_STATUSES, ESCROW_ID } from './escrow.mjs';

export function dailyReport(engine, date, reconciliation = engine.reconcile()) {
  const s = engine.state;
  const today = cnDate(Date.parse(reconciliation.checkedAt));
  const firstDay = cnDate(Date.parse(s.meta.createdAt));
  const end = Date.parse(date + 'T23:59:59.999+08:00');
  if (!Number.isFinite(end) || cnDate(end) !== date || date > today || date < firstDay) {
    throw new EscrowError('INVALID_DATE', '请选择当前账期内的北京时间日期');
  }
  const asOf = date === today ? Date.parse(reconciliation.checkedAt) : end;
  const start = end + 1 - 86400000;
  const statuses = Object.entries(STATUS_LABELS).map(([status, label]) => ({ status, label, count: 0, amountCents: 0 }));
  const accounts = new Map(s.accounts.map(a => [a.id, {
    id: a.id, name: a.name, availableCents: 0, frozenCents: 0, settledCents: 0,
  }]));
  const movements = new Map();
  let issued = 0, pool = 0, opened = 0, released = 0, refunded = 0, frozen = 0;
  let todayFrozen = 0, todayReleased = 0, todayRefunded = 0, mismatches = 0;
  for (const r of s.ledger) {
    const t = Date.parse(r.time);
    if (t > asOf) continue;
    const n = r.amountCents;
    const incoming = accounts.get(r.debitAccount);
    if (r.action === 'ISSUE') {
      issued += n;
      incoming.availableCents += n;
      continue;
    }
    const m = movements.get(r.orderId) || { freeze: 0, release: 0, refund: 0 };
    movements.set(r.orderId, m);
    const owner = accounts.get(r.frozenAccount);
    if (r.action === 'FREEZE') {
      m.freeze += n;
      m.owner = r.creditAccount;
      if (r.debitAccount !== ESCROW_ID || r.creditAccount !== r.frozenAccount) mismatches++;
      pool += n;
      owner.frozenCents += n;
      owner.availableCents -= n;
      // 结算入账已在可用余额内。再次冻结时先扣已结算部分，避免循环使用重复计数。
      owner.settledCents = Math.max(0, owner.settledCents - n);
      if (t >= start) todayFrozen += n;
    } else {
      if (r.creditAccount !== ESCROW_ID || r.frozenAccount !== m.owner) mismatches++;
      pool -= n;
      owner.frozenCents -= n;
      incoming.availableCents += n;
      incoming.settledCents += n;
      if (r.debitAccount === m.owner) {
        m.refund += n;
        refunded += n;
        if (t >= start) todayRefunded += n;
      } else {
        m.release += n;
        m.runner = r.debitAccount;
        released += n;
        if (t >= start) todayReleased += n;
      }
    }
  }
  for (const o of s.orders) {
    const status = date === today ? o.status : o.history.findLast(h => Date.parse(h.at) <= asOf)?.status;
    if (!status) continue;
    const bucket = statuses.find(x => x.status === status);
    if (!bucket) { mismatches++; continue; }
    bucket.count++;
    bucket.amountCents += o.amountCents;
    opened += o.amountCents;
    const final = FINAL_STATUSES.includes(status);
    if (!final) frozen += o.amountCents;
    const m = movements.get(o.id);
    if (!m || m.owner !== o.requesterId || m.freeze !== o.amountCents ||
        (m.release && m.runner !== o.runnerId) ||
        m.release !== (final ? o.settlement.releasedCents : 0) ||
        m.refund !== (final ? o.settlement.refundedCents : 0) ||
        m.release + m.refund !== (final ? o.amountCents : 0)) mismatches++;
    movements.delete(o.id);
  }
  mismatches += movements.size;
  // 当日用实存余额与分录回放交叉核验，避免从同一组分录推算两侧而漏报差异。
  if (date === today) {
    for (const account of s.accounts) {
      const a = accounts.get(account.id);
      a.availableCents = account.available;
      a.frozenCents = account.frozen;
    }
    pool = s.escrow.balance;
  }
  let available = 0, held = 0, settled = 0, otherAvailable = 0;
  for (const a of accounts.values()) {
    a.otherAvailableCents = a.availableCents - a.settledCents;
    otherAvailable += a.otherAvailableCents;
    available += a.availableCents;
    held += a.frozenCents;
    settled += a.settledCents;
  }
  const checks = [
    ['发行总额 = 其他可用 + 冻结 + 已结算留存', s.meta.totalIssuedCents, otherAvailable + held + settled],
    ['发行流水 = 发行总额', issued, s.meta.totalIssuedCents],
    ['冻结明细 = 托管余额', held, pool],
    ['托管余额 = 未结单金额', pool, frozen],
    ['订单总额 = 未结 + 已放款 + 已退回', opened, frozen + released + refunded],
  ].map(([label, left, right]) => ({ label, left, right, diff: left - right }));
  return {
    date, firstDay, asOf: new Date(asOf).toISOString(), timeZone: 'UTC+08:00',
    ok: reconciliation.ok && !mismatches && checks.every(c => c.diff === 0),
    totals: { issued, available, otherAvailable, frozen: held, settled,
      pool, opened, released, refunded, difference: checks[0].diff },
    daily: { frozen: todayFrozen, released: todayReleased, refunded: todayRefunded },
    mismatches, checks, statuses, accounts: [...accounts.values()], reconciliation,
  };
}

export function reportCsv(r) {
  const t = r.totals;
  const rows = [
    ['日终对账核验报告', r.date, '北京时间', '截止时间（UTC）', r.asOf, r.ok ? '通过' : '异常'],
    ['发行总额','可用合计','其他可用','冻结','已结算留存','差额','托管余额','累计下单','累计放款','累计退回'],
    [t.issued,t.available,t.otherAvailable,t.frozen,t.settled,t.difference,t.pool,t.opened,t.released,t.refunded].map(fmt),
    ['本日冻结','本日放款','本日退回','订单异常笔数'],
    [fmt(r.daily.frozen),fmt(r.daily.released),fmt(r.daily.refunded),r.mismatches],
    ['截止日核验','左值','右值','差额'],
    ...r.checks.map(c => [c.label,fmt(c.left),fmt(c.right),fmt(c.diff)]),
    ['状态','状态码','单数','金额'],
    ...r.statuses.map(b => [b.label,b.status,b.count,fmt(b.amountCents)]),
    ['同学编号','姓名','可用合计','其他可用','冻结','已结算留存'],
    ...r.accounts.map(a => [a.id,a.name,fmt(a.availableCents),fmt(a.otherAvailableCents),fmt(a.frozenCents),fmt(a.settledCents)]),
    ['当前账本复核',r.reconciliation.checkedAt,'差额','结果'],
    ...r.reconciliation.checks.map(c => [c.id,c.name,c.diffText,c.ok ? '通过' : '异常']),
    ['审计链',r.reconciliation.audit.algorithm,r.reconciliation.audit.head,r.reconciliation.audit.ok ? '通过' : '异常'],
    ['单位为虚拟积分。可用合计含结算留存，含放款与退回，再冻结优先扣留存。'],
  ];
  return '\uFEFF' + rows.map(row => row.map(v => {
    const text = String(v);
    const safe = /^[=+@-]/.test(text) && !/^-\d+\.\d{2}$/.test(text) ? "'" + text : text;
    return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"','""') + '"' : safe;
  }).join(',')).join('\r\n') + '\r\n';
}
