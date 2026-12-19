// 统一计价：全程整数「分」，前端（/lib/pricing.mjs）与后端用同一份代码，零浮点。

export const BOX_ID = 'box';
export const MAX_QTY = 20;

/** "18" / "18.5" / "18.50" / 18 → 1800 / 1850 / 1850 / 1800；非法返回 null。只做字符串解析，不做浮点乘法。 */
export function yuanToCents(input) {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    input = String(input);
  }
  const s = String(input ?? '').trim().replace(/^[¥￥]/, '').replace(/元$/, '').trim();
  const m = /^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return null;
  const yuan = Number.parseInt(m[1], 10);
  const frac = m[2] ? Number.parseInt(m[2].padEnd(2, '0'), 10) : 0;
  return yuan * 100 + frac;
}

/** 1800 → "18"，1850 → "18.50"，5 → "0.05"。全站只用这一个函数显示金额。 */
export function formatYuan(cents) {
  if (!Number.isSafeInteger(cents)) throw new TypeError('金额必须是整数分');
  const neg = cents < 0;
  const abs = Math.abs(cents);
  const yuan = Math.trunc(abs / 100);
  const fen = abs % 100;
  const body = fen === 0 ? String(yuan) : `${yuan}.${String(fen).padStart(2, '0')}`;
  return (neg ? '-' : '') + body;
}

export function formatPrice(cents) {
  return '¥' + formatYuan(cents);
}

/** 中文读法，用于语音播报：1850 → "18元5角"，1805 → "18元零5分" */
export function speakYuan(cents) {
  const yuan = Math.trunc(cents / 100);
  const jiao = Math.trunc((cents % 100) / 10);
  const fen = cents % 10;
  let s = `${yuan}元`;
  if (jiao) s += `${jiao}角`;
  if (fen) s += `${jiao ? '' : '零'}${fen}分`;
  return s;
}

function mulCents(unit, qty) {
  const v = unit * qty;
  if (!Number.isSafeInteger(v)) throw new RangeError('金额溢出');
  return v;
}

/**
 * 按「当前菜单」核算一张单。
 * lines: [{ id, qty, unitCents? }]  unitCents 为顾客端看到的快照价（可选）
 * mode: 'dine' | 'takeaway'
 * 返回 { lines, boxCount, boxUnitCents, boxCents, itemsCents, totalCents, issues }
 * issues: [{ type:'sold_out'|'missing'|'price_changed'|'bad_qty', id, name, clientCents, currentCents }]
 */
export function quote(menu, rawLines, mode = 'dine') {
  const byId = new Map((menu?.items ?? []).map((it) => [it.id, it]));
  const merged = new Map();
  const issues = [];
  for (const l of rawLines ?? []) {
    const id = String(l?.id ?? '');
    const qty = Number(l?.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      issues.push({ type: 'bad_qty', id, name: byId.get(id)?.name ?? id, qty: l?.qty });
      continue;
    }
    if (id === BOX_ID) continue; // 打包盒由系统按规则自动计入，不接受手填
    const prev = merged.get(id);
    if (prev) prev.qty += qty;
    else merged.set(id, { id, qty, clientCents: l?.unitCents ?? null });
  }
  const lines = [];
  let itemsCents = 0;
  let boxCount = 0;
  for (const { id, qty, clientCents } of merged.values()) {
    const item = byId.get(id);
    if (qty > MAX_QTY) issues.push({ type: 'bad_qty', id, name: item?.name ?? id, qty });
    if (!item || item.hidden) {
      issues.push({ type: 'missing', id, name: id });
      continue;
    }
    if (item.soldOut || item.stock!=null && qty>item.stock) issues.push({ type: 'sold_out', id, name: item.name });
    if (clientCents !== null && clientCents !== undefined && clientCents !== item.priceCents) {
      issues.push({ type: 'price_changed', id, name: item.name, clientCents, currentCents: item.priceCents });
    }
    const subtotalCents = mulCents(item.priceCents, qty);
    itemsCents += subtotalCents;
    if (mode === 'takeaway' && item.box) boxCount += qty;
    lines.push({ id, name: item.name, qty, unitCents: item.priceCents, subtotalCents });
  }
  const box = byId.get(BOX_ID);
  if (boxCount && (!box || box.soldOut || box.hidden || box.stock!=null && boxCount>box.stock)) issues.push({ type: 'sold_out', id: BOX_ID, name: '打包盒' });
  const boxUnitCents = box ? box.priceCents : 0;
  const boxCents = mulCents(boxUnitCents, boxCount);
  return {
    mode,
    lines,
    itemsCents,
    boxCount,
    boxUnitCents,
    boxCents,
    totalCents: itemsCents + boxCents,
    issues,
  };
}

/** 把核算问题写成一句给顾客看的话 */
export function describeIssues(issues) {
  const parts = [];
  for (const i of issues) {
    if (i.type === 'price_changed') parts.push(`${i.name} ${formatPrice(i.clientCents)} → ${formatPrice(i.currentCents)}`);
    else if (i.type === 'sold_out') parts.push(`${i.name} 已售罄`);
    else if (i.type === 'missing') parts.push(`${i.name} 已下架`);
    else if (i.type === 'bad_qty') parts.push(`${i.name} 数量不对`);
  }
  return parts.join('；');
}
