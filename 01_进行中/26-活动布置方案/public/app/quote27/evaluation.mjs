// ② 报价核对：用 #27 同一套核算口径逐行复算，找出漏项、多算、面积、单价、税点和大小写问题
import { audit, repair } from './audit.mjs';
import { rmbUpper } from './rmb.mjs';
import { totals } from './calc.mjs';

const KIND = {
  missing: '漏掉点位', duplicate: '重复计费', extra: '清单外多算', price: '单价偏离价目表', calculation: '数量或小计算错'
};
function label(issue) {
  if (issue.type === 'settlement') {
    if (issue.field === 'taxRate') return '税点不对';
    if (issue.field === 'uppercase') return '大小写金额不一致';
    return '合计算错';
  }
  if (issue.field === 'area' || (issue.type === 'calculation' && issue.field === 'spec')) return '面积或尺寸算错';
  return KIND[issue.type] || '需要核对';
}

export function auditQuote(base, draft) {
  const q = { ...draft, rows: Array.isArray(draft?.rows) ? draft.rows.map((r) => ({ ...r })) : [] };
  const report = audit(base, q);
  const issues = report.issues.map((i) => ({ ...i, label: label(i), where: i.id === '整单' ? '整单' : i.id }));
  // 大写金额单独复核：报价单上写的大写必须等于按小写合计换算的结果
  let upperCheck = null;
  try {
    const t = totals(q.rows, q.taxRate);
    upperCheck = { expected: rmbUpper(t.totalCents), written: q.uppercase ?? null, ok: !q.uppercase || q.uppercase === rmbUpper(t.totalCents) };
  } catch {}
  const groups = [...new Set(issues.map((i) => i.label))];
  const fixed = repair(base, q);
  return { ok: issues.length === 0, issues, groups, upperCheck, computed: report.computed, fixed };
}

export function quoteVerdict(result) {
  if (result.ok) return { decision: 'QUOTE_OK', verdict_label: '报价单核对无误：合计、税点和大写金额都对得上', risk_flags: [], suggested_action: '可以导出报价表' };
  const head = result.groups.slice(0, 5).join('、');
  return {
    decision: 'QUOTE_FIX_NEEDED',
    verdict_label: `找到 ${result.issues.length} 处问题（${head}）`,
    risk_flags: result.groups,
    suggested_action: '点“一键修正”按价目表和点位清单改回正确数字'
  };
}

// 与企业版保持相同的 CSV 规则，历史单仅在本页解析。
function parseCsv(text) {
  if (typeof text !== 'string') throw new TypeError('CSV 必须是字符串');
  text = text.replace(/^\uFEFF/, '');
  const headers = [], rows = [];
  let record = [], value = '', quoted = false, closed = false;
  const finishField = () => {
    record.push(value);
    value = '';
    closed = false;
  };
  const finishRecord = () => {
    finishField();
    if (!headers.length) {
      if (new Set(record).size !== record.length) throw new SyntaxError('CSV 表头重复');
      for (const field of record) headers.push(field);
    } else {
      if (record.length !== headers.length) throw new SyntaxError('CSV 列数不一致');
      rows.push(Object.fromEntries(headers.map((key, i) => [key, record[i]])));
    }
    record = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',') {
      finishField();
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[++i] !== '\n') throw new SyntaxError('CSV 行尾必须是 CRLF 或 LF');
      finishRecord();
    } else if (closed) {
      throw new SyntaxError('CSV 闭引号后有多余字符');
    } else if (c === '"') {
      if (value) throw new SyntaxError('CSV 非引号字段含引号');
      quoted = true;
    } else {
      value += c;
    }
  }
  if (quoted) throw new SyntaxError('CSV 引号未闭合');
  if (closed || value || record.length) finishRecord();
  return { headers, rows };
}

function toCsv(headers, rows) {
  function cell(input) {
    let s = String(input ?? '');
    if (/^[=+@\t\r\n-]/.test(s)) s = "'" + s;
    return !s || /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }
  const lines = [headers.map(cell).join(',')];
  for (const row of rows) {
    lines.push(headers.map((key, i) => cell(Array.isArray(row) ? row[i] :
      Object.hasOwn(row, key) ? row[key] : '')).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}


import { areaText, lineCents, rateUnits, toCents } from './calc.mjs';

const aliases = {
  id: '编号|点位|点位编号|序号|id|pointid|no|code', name: '名称|物料|物料名称|项目名称|name|item',
  material: '材质编码|物料编码|编码|material|materialcode', mode: '计价|计价方式|mode|pricing',
  length: '长|长度|面宽|length|l', width: '宽|宽度|width|w', height: '高|高度|height|h', area: '面积|计价面积|area',
  qty: '数量|qty|quantity|count', unitCents: '单价分|unitcents', unit: '单价|未税单价|unitprice|price',
  subtotalCents: '小计分|subtotalcents', subtotal: '小计|金额|未税小计|subtotal|amount',
  taxRate: '税率|税点|taxrate|tax', uppercase: '大写|大写金额|人民币大写|uppercase|amountinwords',
  total: '总计|含税合计|合计|total', totalCents: 'totalcents|合计分'
};

export function importQuote(text, catalog, points = []) {
  const warnings = [];
  try {
    if (typeof text !== 'string' || !text.trim()) throw Error('请粘贴报价表');
    let csv = text.replace(/^\uFEFF/, '').replace(/(?:\r?\n)+$/, '');
    if (csv.split('\n')[0].includes('\t')) {
      const [head, ...lines] = csv.split(/\r?\n/).map(l => l.split('\t'));
      if (lines.some(l => l.length > head.length)) throw Error('报价表列数不一致');
      csv = toCsv(head, lines);
    }
    const { headers, rows } = parseCsv(csv);
    const fields = {};
    for (const h of headers) {
      const key = h.toLowerCase().replace(/[(（]分[)）]/g, '分').replace(/[(（][^）)]*[)）]|[\s_.%]/g, '');
      const k = Object.keys(aliases).find(k => aliases[k].split('|').includes(key));
      if (!k) continue;
      if (fields[k]) throw Error('报价表列重复 ' + h);
      fields[k] = h;
    }
    if (!fields.id || !fields.name || !(fields.unit || fields.unitCents) || !rows.length || rows.length > 1000)
      throw Error('请提供编号、名称、单价等表头及 1 至 1000 行数据');
    const draft = { rows: [] };
    for (const [i, raw] of rows.entries()) {
      const read = key => (raw[fields[key]] || '').trim();
      const value = key => read(key).replace(/^[¥￥]\s*/, '').replace(/,(?=\d{3}(?:[,.]|$))/g, '');
      const num = key => value(key) === '' ? null : /^\d+(?:\.\d+)?$/.test(value(key)) ? Number(value(key)) : read(key);
      const money = key => {
        const cents = key + 'Cents';
        if (read(cents)) return num(cents);
        try { return toCents(value(key)); }
        catch { warnings.push('第 ' + (i + 2) + ' 行金额无效，请核对'); return read(key); }
      };
      if (read('taxRate')) {
        const rate = read('taxRate').replace(/[%％]$/, '');
        rateUnits(rate);
        if (draft.taxRate != null && draft.taxRate !== +rate) warnings.push('税率不一致，暂取首行税率');
        else draft.taxRate = +rate;
      }
      if (read('uppercase')) draft.uppercase = read('uppercase');
      if (read('total') || read('totalCents')) draft.totalCents = money('total');
      const id = read('id'), name = read('name');
      if (/^(?:合计|总计|含税合计|total)$/i.test(id || name)) {
        if (read('subtotal') || read('subtotalCents')) draft.totalCents = money('subtotal');
        continue;
      }
      if (!id && !name && !read('unit') && !read('unitCents')) continue;
      const ref = points.find(p => p.id === id);
      const material = read('material') || ref?.material || catalog.prices.find(p => p.name === name || p.code === id)?.code || '';
      const price = catalog.prices.find(p => p.code === material);
      if (!material) warnings.push((id || name) + ' 未匹配物料编码');
      const rawMode = read('mode');
      const mode = /面积|平方|平米|㎡|area|m[²2]/i.test(rawMode) ? 'area' : /数量|件|count|^(?:按|计)?(?:套|项|组|个|台|把|张|块|面)(?:计价)?$/i.test(rawMode) ? 'count' :
        rawMode || price?.mode || (read('area') || read('length') ? 'area' : 'count');
      // 立面取高，地台和地毯取宽。三维表没有可确认的计费面时不能猜一个面积。
      let width=num('width') ?? num('height')
      if (mode==='area' && num('width')!=null && num('height')!=null) {
        const floor=['stage','carpet'].includes(ref?.type) || ['S01','M10'].includes(material) || /地台|^舞台$|地毯/.test(name)
        const face=['M01','M02','M03','M09','M11','L07'].includes(material) || /背景|喷绘|展板|大屏|墙面/.test(name)
        if (floor!==face) width=num(floor?'width':'height')
        else if (num('width')!==num('height')) {
          width=null
          warnings.push('第 '+(i+2)+' 行同时提供宽和高，请只保留计价所用的一列')
        }
      }
      const row = { id, name, material, mode, length: num('length'), width, area: num('area'),
        qty: num('qty'), unitCents: money('unit') };
      if(row.qty==null)warnings.push('第 '+(i+2)+' 行未提供数量，暂不计价')
      if (read('subtotal') || read('subtotalCents')) row.subtotalCents = money('subtotal');
      try {
        row.subtotalCents ??= lineCents(row);
        if (mode === 'area' && row.area == null) row.area = Number(areaText(row));
      } catch { warnings.push('第 ' + (i + 2) + ' 行规格或金额需核对'); }
      draft.rows.push(row);
    }
    if (!draft.rows.length) throw Error('报价表没有明细');
    if (draft.taxRate == null) { draft.taxRate = catalog.taxRate; warnings.push('未提供税率，已采用当前价库税率'); }
    try {
      const computed = totals(draft.rows, draft.taxRate);
      draft.subtotalCents = computed.subtotalCents;
      draft.taxCents = computed.taxCents;
      draft.totalCents ??= computed.totalCents;
      draft.uppercase ||= rmbUpper(draft.totalCents);
    } catch { warnings.push('整单暂时无法复算，请核对明细'); }
    return { ok: true, draft, warnings };
  } catch (error) { throw Object.assign(error, { status: 422 }); }
}
