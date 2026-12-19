// #27 整单计税。CSV 按物料编码更新，未列出的物料保留原价。
import { parseCsv, toCsv } from '../enterprise-kit.mjs';
import { defaultPrices, fresh, kinds, toCents } from '../../src/design.js';
import { rateUnits } from '../../src/quote27/calc.mjs';

export const columns = ['code', 'name', 'unit', 'unitCents', 'taxRate'];
const units = {
  area: ['㎡', '平方米', 'm²', 'm2', 'area'],
  count: ['件', '个', '套', '张', '组', '台', '把', '块', '座', '盏', '条', '面', '款', '项', '人', '次', '天', '人天', '车次', '场', '场次', '小时', '人次', '米', '辆', '份', 'count']
};

export function defaultCatalog() {
  const byCode = new Map(Object.values(kinds).map(k => [k[1], k[5]]));
  for (const [code, unit] of Object.entries({ S02: '人天', S03: '车次', D01: '套', D02: '款' })) byCode.set(code, unit);
  return {
    taxRate: fresh(0).taxRate,
    prices: defaultPrices().map(p => ({ ...p, unit: p.mode === 'area' ? '㎡' : byCode.get(p.code) || '件' }))
  };
}

export function catalogCsv({ prices, taxRate }) {
  return toCsv(columns, prices.map(p => ({ ...p, taxRate })));
}

export function importCatalog(csv, current) {
  const invalid = message => { throw Object.assign(new Error(message), { status: 422 }); };
  let rows;
  try { ({ rows } = parseCsv(csv)); } catch { invalid('CSV 格式错误，请按导出模板填写'); }
  return mergeRows(rows, current);
}

export function updateCatalog({ prices, taxRate }, current = defaultCatalog()) {
  if (!Array.isArray(prices) || prices.some(p => !p || typeof p.code !== 'string' ||
      typeof p.name !== 'string' || typeof p.unit !== 'string' || !['area','count'].includes(p.mode) ||
      !Number.isSafeInteger(p.unitCents)) || !['number','string'].includes(typeof taxRate))
    throw Object.assign(new Error('请填写完整物料、整数分单价及税率'), { status: 422 });
  return mergeRows(prices.map(({ code, name, mode, unit, unitCents }) =>
    ({ code, name, mode, unit, unitCents: String(unitCents), taxRate: String(taxRate) })), current);
}

function mergeRows(rows, current) {
  const invalid = message => { throw Object.assign(new Error(message), { status: 422 }); };
  if (!rows.length) invalid('CSV 缺少物料数据');
  const prices = new Map(current.prices.map(p => [p.code, p]));
  const seen = new Set();
  let taxRate;
  for (const [i, row] of rows.entries()) {
    const fail = msg => invalid(`第 ${i + 2} 行：${msg}`);
    const code = (row.code ?? row['物料编码'] ?? row['编码'] ?? '').trim();
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,39}$/.test(code) || seen.has(code.toUpperCase())) fail('编码无效或重复');
    seen.add(code.toUpperCase());
    if (!prices.has(code) && current.prices.some(p => p.code.toUpperCase() === code.toUpperCase())) fail('编码大小写不符');
    const prev = prices.get(code);
    const name = (row.name ?? row['物料名称'] ?? row['名称'] ?? prev?.name ?? '').trim();
    if (!name || name.length > 100 || /^[=+@-]/.test(name)) fail('物料名称无效');
    const unit = (row.unit ?? row['单位'] ?? '').trim();
    const mode = Object.keys(units).find(k => units[k].includes(unit));
    if (!mode || (prev && prev.mode !== mode) || (row.mode && row.mode !== mode)) fail('单位与计价方式不符');
    const cents = row.unitCents ?? row['单价(分)'] ?? row['单价（分）'];
    const yuan = row.unitPrice ?? row.price ?? row['单价'] ?? row['单价(元)'] ?? row['单价（元）'];
    let unitCents;
    try {
      if (cents != null && yuan == null && /^\d+$/.test(cents.trim())) unitCents = Number(cents);
      if (yuan != null && cents == null && /^\d+(?:\.\d{1,2})?$/.test(yuan.trim())) unitCents = toCents(yuan.trim());
    } catch { fail('单价超出范围'); }
    if (!Number.isSafeInteger(unitCents) || unitCents <= 0) fail('单价须为正数，精确到分');
    const rate = (row.taxRate ?? row['税率'] ?? row['税率(%)'] ?? '').trim().replace(/%$/, '');
    try { rateUnits(rate); } catch { fail('税率须在 0 到 100 之间，最多四位小数'); }
    if (taxRate !== undefined && taxRate !== Number(rate)) fail('整单税率须一致');
    taxRate = Number(rate);
    prices.set(code, { code, name, mode, unit, unitCents });
  }
  return { prices: [...prices.values()], taxRate };
}
