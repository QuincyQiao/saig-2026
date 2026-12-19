// 两本工作簿共用同一版式。金额和公式缓存只来自 #27，Excel 负责编辑后的重算。
const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006'
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
const first = 5 // 标题、场地与版本、说明、列名之后的首条明细
const col = i => String.fromCharCode(65 + i)

function escapeXml(value) {
  return String(value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/gu, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const ink = '162F30', green = '096255', orange = 'B94326'
const fonts = [
  [ink, 10], ['FFFFFF', 16, true], ['FFFFFF', 11, true], ['FFFFFF', 10, true],
  [green, 10, true], [orange, 10, true], ['445F59', 10], [ink, 10, true]
]
const fills = ['none', 'gray125', ink, orange, 'E6F0E8', green, 'FFF0E7', 'F5F8F6']
const styles = {
  normal: [0, 0, 'general', 0, 0],
  title: [1, 2, 'left', 0, 0], tag: [2, 3, 'center', 0, 0],
  meta: [4, 4, 'left', 0, 0], note: [6, 7, 'left', 0, 0],
  head: [3, 5, 'center', 0, 2], label: [4, 4, 'center'],
  text: [0, 0, 'left'], center: [0, 0, 'center'], code: [4, 0, 'center'],
  measure: [0, 0, 'right', 164], qty: [7, 0, 'right'],
  input: [5, 6, 'right'], rate: [5, 6, 'right', 165], price: [5, 6, 'right', 4],
  money: [0, 0, 'right', 4], amount: [7, 7, 'right', 4],
  summary: [7, 4, 'right', 4], snapshot: [3, 2, 'left', 0, 0], totalLabel: [3, 2, 'center', 0, 0],
  total: [2, 3, 'right', 4, 0]
}
const styleIds = Object.keys(styles)

function styleXml() {
  const fontXml = fonts.map(([color, size, bold]) =>
    `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Microsoft YaHei"/></font>`)
  const fillXml = fills.map((color, i) => i < 2
    ? `<fill><patternFill patternType="${color}"/></fill>`
    : `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`)
  const xfs = Object.values(styles).map(([font, fill, align, fmt = 0, border = 1]) => {
    const wrap = align === 'right' ? 'shrinkToFit="1"' : 'wrapText="1"'
    const indent = align === 'left' ? ' indent="1"' : ''
    return `<xf xfId="0" fontId="${font}" fillId="${fill}" borderId="${border}" numFmtId="${fmt}" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" ${wrap}${indent}/></xf>`
  })
  return `<styleSheet xmlns="${main}">
    <numFmts count="2"><numFmt numFmtId="164" formatCode="0.00##"/><numFmt numFmtId="165" formatCode="0.00##%"/></numFmts>
    <fonts count="${fonts.length}">${fontXml.join('')}</fonts>
    <fills count="${fills.length}">${fillXml.join('')}</fills>
    <borders count="3"><border/><border><bottom style="thin"><color rgb="FFD8E4DE"/></bottom></border><border><right style="thin"><color rgb="FFFFFFFF"/></right></border></borders>
    <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
    <cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
    <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
  </styleSheet>`
}

const text = (value, style = 'text', span = 1) => ({ text: String(value ?? ''), style, span })
const number = (value, style = 'measure', formula) => ({
  value: value == null || value === '' ? null : Number(value), style, formula, span: 1
})
function money(cents, formula, style = 'money') {
  const digits = Number.isSafeInteger(cents) ? String(Math.abs(cents)).padStart(3, '0') : ''
  const value = digits ? (cents < 0 ? '-' : '') + digits.slice(0, -2) + '.' + digits.slice(-2) : null
  return { value, style, formula, span: 1 }
}

function cellXml(cell, address) {
  const attrs = `r="${address}" s="${styleIds.indexOf(cell.style)}"`
  if (cell.text != null) {
    const literal = cell.text.replace(/_x[0-9a-f]{4}_/gi, s => '_x005F' + s)
    return `<c ${attrs} t="inlineStr"><is><t xml:space="preserve">${escapeXml(literal)}</t></is></c>`
  }
  const f = cell.formula ? `<f>${escapeXml(cell.formula)}</f>` : ''
  const v = cell.value != null && Number.isFinite(Number(cell.value)) ? `<v>${cell.value}</v>` : ''
  return `<c ${attrs}>${f}${v}</c>`
}

function textHeight(cell, width) {
  const [font, , align] = styles[cell.style]
  const size = fonts[font][1]
  const inner = width - (align === 'left' ? 4 : 1.5)
  let lines = 0
  for (const line of cell.text.split(/\r\n?|\n/)) {
    let units = 0
    for (const ch of line) units += ch === '\t' ? 4 : ch.codePointAt(0) < 128 ? 1.1 : 2.1
    lines += Math.max(1, Math.ceil(units * size / (10 * inner)))
  }
  return Math.ceil(lines * size * 1.6 + 8)
}

function validation(range, rule, message) {
  return `<dataValidation type="custom" showErrorMessage="1" errorTitle="请检查输入" error="${message}" sqref="${range}"><formula1>${escapeXml(rule)}</formula1></dataValidation>`
}

function worksheet(data, name, widths, note, headings, body, footer = [], checks = []) {
  const n = widths.length, last = col(n - 1)
  const wide = n > 4
  const tagWidth = wide ? 2 : 1
  const meta = [data.brand?.contactPhone && `联系电话　${data.brand.contactPhone}`, data.venue && `场地　${data.venue}`, data.version != null && `版本　${data.version}`].filter(Boolean)
  const rows = [
    [text(data.title, 'title', n - tagWidth), text(name, 'tag', tagWidth)],
    [text(meta.join('　　　　'), 'meta', n)],
    typeof note === 'string' ? [text(note, 'note', n)] : note,
    headings.map(h => text(h, 'head')),
    ...body, ...footer
  ]
  const merges = []
  const rowXml = rows.map((cells, i) => {
    const r = i + 1
    let x = 0, height = [40, 25, 27, 30][i] ?? 26
    const content = cells.map(cell => {
      const address = col(x) + r
      const end = x + cell.span
      if (cell.span > 1) merges.push(`<mergeCell ref="${address}:${col(end - 1)}${r}"/>`)
      if (cell.text != null) {
        const width = widths.slice(x, end).reduce((a, b) => a + b)
        height = Math.max(height, textHeight(cell, width))
      }
      x = end
      return cellXml(cell, address)
    })
    return `<row r="${r}" ht="${Math.min(height, 409)}" customHeight="1">${content.join('')}</row>`
  })
  const columns = widths.map((w, i) => `<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`)
  const range = `A1:${last}${rows.length}`
  const filter = body.length ? `<autoFilter ref="A4:${last}${4 + body.length}"/>` : ''
  const validations = checks.length ? `<dataValidations count="${checks.length}">${checks.join('')}</dataValidations>` : ''
  const xml = `<worksheet xmlns="${main}">
    <sheetPr><tabColor rgb="FF${wide ? ink : orange}"/><pageSetUpPr fitToPage="1"/></sheetPr>
    <dimension ref="${range}"/>
    <sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A5" sqref="A5"/></sheetView></sheetViews>
    <sheetFormatPr defaultRowHeight="20"/>
    <cols>${columns.join('')}</cols>
    <sheetData>${rowXml.join('')}</sheetData>
    ${filter}<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>
    ${validations}
    <printOptions horizontalCentered="1"/>
    <pageMargins left="0.3" right="0.3" top="0.4" bottom="0.5" header="0.2" footer="0.25"/>
    <pageSetup paperSize="9" orientation="${wide ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>
    <headerFooter><oddFooter>&amp;L&amp;A&amp;R第 &amp;P 页，共 &amp;N 页</oddFooter></headerFooter>
  </worksheet>`
  return { name, xml, printArea: `$A$1:$${last}$${rows.length}` }
}

function point(row) {
  return [text(row.id, 'code'), text(row.name), text(row.material, 'center'), text(row.materialName)]
}

function materialSheets(data) {
  const materials = worksheet(data, '物料清单',
    [9, 16, 22, 11, 20, 9, 9, 9, 9, 9, 8, 9, 10, 9, 10],
    '含美陈、桌椅、灯光音响、施工安全全量配置。尺寸与坐标以米为单位，含额定功率(kW)、座位数与印制标识。',
    ['点位', '分类', '物料名称', '材质编码', '材质', '面宽', '高度', '进深', '坐标 X', '坐标 Y', '数量', '单位', '功率kW', '座位数', '需印制'],
    (data.materials || data.rows).map(r => [
      text(r.id, 'code'), text(r.categoryName || '美陈制作', 'center'), text(r.name), text(r.material, 'center'), text(r.materialName),
      number(r.length), number(r.width), number(r.depth),
      number(r.x), number(r.y), number(r.qty, 'qty'), text(r.unit, 'center'),
      number(r.kw ?? 0), number(r.seats ?? 0, 'qty'), text(r.printable ? '是（#29）' : '—', 'center')
    ]))
  const notes = []
  if (data.brief) notes.push([text('活动需求', 'label'), text(data.brief, 'text', 2)])
  if (data.engineering) notes.push([text('工程体检', 'label'), text(data.engineering, 'text', 2)])
  if (data.notes) notes.push([text('现场复核', 'label'), text(data.notes, 'text', 2)])
  const concept = data.concept ? [text('活动构思', 'label'), text(data.concept, 'note', 2)] : '现场执行'
  const flow = worksheet(data, '活动流程', [21, 65, 21],
    concept, ['建议时段', '活动安排', '负责岗位'],
    (data.steps ?? []).map(s => [text(s.time, 'code'), text(s.action), text(s.role, 'center')]), notes)
  return [materials, flow]
}

function quoteSheets(data) {
  const { rows, prices } = data
  const priceEnd = first + Math.max(1, prices.length) - 1
  const priceChecks = prices.length ? [
    validation(`D5:D${priceEnd}`, 'AND(COUNT(D5)=1,D5>=0,D5=ROUND(D5,2))', '单价须为非负数，最多两位小数。')
  ] : []
  const priceSheet = worksheet(data, '价目表', [17, 36, 23, 23],
    '按编码修改单价后，报价明细会自动更新。含美陈(M)、桌椅(F)、灯光音响(L)、施工(S)、设计(D)五大类。',
    ['材质编码', '材质名称', '计价方式', '未税单价（元）'],
    prices.map(p => [text(p.code, 'code'), text(p.name), text(p.mode === 'area' ? '按面积（㎡）' : '按数量', 'center'),
      money(p.unitCents, null, 'price')]), [], priceChecks)

  const codes = `'价目表'!$A$5:$A$${priceEnd}`
  const amounts = `'价目表'!$D$5:$D$${priceEnd}`
  const table = `'价目表'!$A$5:$D$${priceEnd}`
  const items = rows.map((r, i) => {
    const k = first + i, area = r.mode === 'area'
    const lookup = `IF(COUNTIF(${codes},C${k})<>1,"核对编码",IF(COUNTIFS(${codes},C${k},${amounts},"<>")=0,"请补单价",VLOOKUP(C${k},${table},4,FALSE)))`
    const factors = area ? `F${k}*G${k}*H${k}` : `H${k}`
    const required = area ? `COUNT(F${k}:H${k},J${k})=4` : `COUNT(H${k},J${k})=2`
    const line = `IF(${required},ROUND(${factors}*J${k},2),"待核对")`
    return [...point(r), text(area ? '面积' : '数量', 'center'), number(r.length), number(r.width),
      number(r.qty, 'input'), text(r.unit, 'center'), money(r.unitCents, lookup), money(r.subtotalCents, line, 'amount')]
  })
  const s = first + rows.length
  const lines = `K${first}:K${s-1}`
  const subtotal = rows.length ? `IF(COUNT(${lines})=ROWS(${lines}),ROUND(SUM(${lines}),2),"待核对")` : '0'
  const tax = `IF(COUNT(K${s},$K$3)=2,ROUND(K${s}*$K$3,2),"待核对")`
  const total = `IF(COUNT(K${s}:K${s+1})=2,ROUND(SUM(K${s}:K${s+1}),2),"待核对")`
  const footer = [
    [text('按面积计价时，计价面积为面宽 × 高度 × 数量。按数量计价时，直接用数量乘单价。', 'note', 8),
      text('未税合计（元）', 'label', 2), money(data.subtotalCents, subtotal, 'summary')],
    [text('每项金额四舍五入到分，税额按未税合计计算。', 'note', 8),
      text('税额（元）', 'label', 2), money(data.taxCents, tax, 'summary')],
    [text(`人民币大写（导出快照，修改后不联动）　${data.uppercase}`, 'snapshot', 8),
      text('含税合计（元）', 'totalLabel', 2), money(data.totalCents, total, 'total')]
  ]
  const checks = [validation('K3', 'AND(COUNT(K3)=1,K3>=0,K3<=1,K3=ROUND(K3,6))', '税率须在 0% 至 100% 之间，百分数最多四位小数。')]
  if (rows.length) checks.push(validation(`H5:H${s-1}`, 'AND(COUNT(H5)=1,H5>0,H5=ROUND(H5,4))', '数量须大于零，最多四位小数。'))
  const quote = worksheet(data, '报价明细',
    [10, 24, 13, 22, 10, 11, 11, 10, 13, 16, 18],
    [text('面宽和高度以米为单位。数量和税率可在本页修改，单价请在「价目表」中修改。', 'note', 9),
      text('税率', 'label'), number(data.taxRate / 100, 'rate')],
    ['点位', '物料名称', '材质编码', '材质', '计价', '面宽', '高度', '数量', '计价单位', '单价（元）', '小计（元）'],
    items, footer, checks)
  return [quote, priceSheet]
}

function pack(sheets, zipSync, strToU8) {
  const parts = {}
  function add(path, xml) {
    parts[path] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml)
  }
  const types = [`<Override PartName="/xl/workbook.xml" ContentType="${mime}.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="${mime}.styles+xml"/>`]
  const links = [`<Relationship Id="styles" Type="${rel}/styles" Target="styles.xml"/>`]
  const tabs = [], names = []
  sheets.forEach(({ name, xml, printArea }, i) => {
    const id = i + 1, path = `worksheets/sheet${id}.xml`
    add('xl/' + path, xml)
    types.push(`<Override PartName="/xl/${path}" ContentType="${mime}.worksheet+xml"/>`)
    links.push(`<Relationship Id="rId${id}" Type="${rel}/worksheet" Target="${path}"/>`)
    tabs.push(`<sheet name="${name}" sheetId="${id}" r:id="rId${id}"/>`)
    names.push(`<definedName name="_xlnm.Print_Area" localSheetId="${i}">'${name}'!${printArea}</definedName>`,
      `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${name}'!$1:$4</definedName>`)
  })
  add('[Content_Types].xml', `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types.join('')}</Types>`)
  add('_rels/.rels', `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  add('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${pkg}/relationships">${links.join('')}</Relationships>`)
  add('xl/styles.xml', styleXml())
  add('xl/workbook.xml', `<workbook xmlns="${main}" xmlns:r="${rel}">
    <bookViews><workbookView activeTab="0"/></bookViews>
    <sheets>${tabs.join('')}</sheets><definedNames>${names.join('')}</definedNames>
    <calcPr calcId="0" calcMode="auto" fullCalcOnLoad="1"/>
  </workbook>`)
  return zipSync(parts)
}

export function books(data, zipSync, strToU8, brand = data.brand) {
  if (brand) {
    const title = brand.isOfficial ? String(data.title || '').replace(/[（(]?仅示例价目[）)]?/g, '').trim() : data.title
    data = { ...data, brand, title: [brand.brandName || brand.companyName, title].filter(Boolean).join('  ·  ') }
  }
  return {
    materials: pack(materialSheets(data), zipSync, strToU8),
    quote: pack(quoteSheets(data), zipSync, strToU8)
  }
}
