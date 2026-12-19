// 待接单从下单计时，制作和待取从进入当前状态计时。
const limits = { pending: 60, cooking: 600, ready: 600 };
export function waitInfo(o, now) {
  const limit = limits[o.status];
  if (!limit) return null;
  const since = o.history?.at(-1)?.at ?? o.createdAt;
  const age = Math.max(0, now - since);
  return { age, late: age >= limit * 1000, key: o.id + ':' + o.status };
}

export function announcement(o, late = false) {
  const where = o.mode === 'takeaway' ? '打包' : o.table + '号桌';
  const status = { pending: '请接单', cooking: '请查看制作进度', ready: '请提醒取餐' };
  const items = o.lines.map(l => l.name + l.qty + '份').join('，');
  const detail = late ? status[o.status] : [items, ...o.notes, o.remark].filter(Boolean).join('，');
  return [late ? '超时提醒' : '新订单', Number(o.no) + '号', where, detail].join('，');
}
