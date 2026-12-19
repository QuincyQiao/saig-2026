import {statedQuantity} from './assistant.mjs'
import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync
} from 'node:fs'
import {dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'
import {audit, categories, repair, snapshot} from './audit.mjs'
import {lineCents, toCents, totals, yuan} from './calc.mjs'
import {rmbUpper} from './rmb.mjs'
import {normalize as normalizeSpoken,privateText,statedSize} from './assistant.mjs'
import {proof,digest,requestKey,conflict} from './quote-proof.mjs'
import {judgeWithAI} from './ai-judge-client.mjs'
import {callWorkAI, isWorkAiAvailable} from './saig-work-ai.mjs'

const DEFAULT_AUDIT_FILE = fileURLToPath(new URL('../data/judge-audit.json', import.meta.url))
const MAX_AUDIT_RECORDS = 200

const SEVERITY = Object.freeze({
  QUOTE_APPROVED: 0,
  OVER_BUDGET_WARN: 1,
  FIX_REQUIRED: 2,
  REDLINE_BLOCKED: 3
})

const ALLOWED_DECISIONS = new Set(Object.keys(SEVERITY))
const ALLOWED_OVERRIDE_DECISIONS = new Set([
  'QUOTE_APPROVED',
  'FIX_REQUIRED',
  'OVER_BUDGET_WARN',
  'REDLINE_BLOCKED',
  'HUMAN_APPROVED',
  'HUMAN_REJECTED'
])

const SPOKEN_RULES = [
  // 1) 非标金属/铝板/异形/高分子板材 -> 严格归类映射最接近的基准展板/结构物料，严禁漏识别或虚报单价
  {
    code: 'M02',
    mode: 'area',
    nonStandard: true,
    category: '非标金属/铝板展板',
    canonicalName: '非标铝板展板',
    re: /拉丝铝板|铝塑板|异形铝板|非标铝板|金属铝板|铝板|金属板|镀锌板|不锈钢板/
  },
  {
    code: 'M02',
    mode: 'area',
    nonStandard: true,
    category: '非标异形/高分子展板',
    canonicalName: '非标异形展板',
    re: /异形展板|雪弗板|PVC板|芙蓉板|亚克力(?:展)?板/i
  },
  {
    code: 'M02',
    mode: 'area',
    nonStandard: true,
    category: '非标亚克力面材',
    canonicalName: '非标亚克力展板',
    re: /亚克力(?!桌牌)(?=.*(?:[x×*✕乘]|㎡|平方|米|cm|厘米|宽|长))/i
  },
  {
    code: 'M04',
    mode: 'area',
    nonStandard: true,
    category: '非标结构架',
    canonicalName: '非标结构桁架',
    re: /雷亚架|TRUSS架|异形桁架|门头桁架|铝合金架|铝架/i
  },
  {
    code: 'M07',
    mode: 'count',
    nonStandard: true,
    category: '非标亚克力小件',
    canonicalName: '非标亚克力标识牌',
    re: /亚克力(?!桌牌)(?:牌|立牌|桌签|台卡|标识)?/i
  },
  // 2) 标准基准物料与常见口语别名 -> 严格回溯 data/baseline.json (M01~M10)
  {
    code: 'M01',
    mode: 'area',
    nonStandard: false,
    category: '平面喷绘',
    canonicalName: '主视觉背板',
    pointId: 'P01',
    re: /主视觉背板|主KV背板|主舞台背板|主舞台背景板|舞台背景|背景板|背景布|背景墙|喷绘背板|高清喷绘布|喷绘布|宝丽布|刀刮布|黑底布/i
  },
  {
    code: 'M02',
    mode: 'area',
    nonStandard: false,
    category: '展板覆画',
    canonicalName: 'KT板/写真覆板',
    pointId: 'P02',
    re: /入口签到墙|合影打卡墙|签到墙|签到板|打卡墙|合影墙|KT板|写真覆板|写真板|泡沫板|展板/i
  },
  {
    code: 'M04',
    mode: 'area',
    nonStandard: false,
    category: '桁架搭建',
    canonicalName: '铝合金桁架',
    pointId: 'P04',
    re: /铝合金桁架|展位桁架|舞台桁架|桁架/
  },
  {
    code: 'M03',
    mode: 'count',
    nonStandard: false,
    category: '导视立牌',
    canonicalName: '双面立牌',
    pointId: 'P03',
    re: /双面立牌|导视立牌|出口指示牌|导视牌|出口牌|指示牌|立牌|易拉宝|水牌|门型展架|X展架/i
  },
  {
    code: 'M05',
    mode: 'area',
    nonStandard: false,
    category: '地面导视',
    canonicalName: '防滑地贴',
    pointId: 'P05',
    re: /防滑地贴|动线地贴|引导地贴|地贴/
  },
  {
    code: 'M06',
    mode: 'count',
    nonStandard: false,
    category: '展陈桌椅',
    canonicalName: '签到台/展陈桌',
    pointId: 'P06',
    re: /签到台|接待台|咨询台|市集展桌|展陈桌|展桌|长条桌|桌子/
  },
  {
    code: 'M07',
    mode: 'count',
    nonStandard: false,
    category: '桌面标识',
    canonicalName: '亚克力桌牌',
    pointId: 'P07',
    re: /亚克力桌牌|展商桌牌|桌牌|台卡|桌签|席卡/
  },
  {
    code: 'M08',
    mode: 'area',
    nonStandard: false,
    category: '发光灯箱',
    canonicalName: '灯箱软膜',
    pointId: 'P08',
    re: /灯箱软膜|主题灯箱|卡布灯箱|软膜灯箱|发光灯箱|灯箱/
  },
  {
    code: 'M09',
    mode: 'count',
    nonStandard: false,
    category: '户外道旗',
    canonicalName: '定制道旗',
    pointId: 'P09',
    re: /定制道旗|沿街道旗|注水道旗|道旗|刀旗/
  },
  {
    code: 'M10',
    mode: 'area',
    nonStandard: false,
    category: '地毯铺装',
    canonicalName: '活动地毯',
    pointId: 'P10',
    re: /活动地毯|舞台地毯|地毯|红毯|展毯/
  },
  // 3) 常见活动配套项（基准表无对应价目时严禁虚报单价，显式标为未入表待核价）
  {
    code: null,
    mode: 'count',
    nonStandard: false,
    unlisted: true,
    category: '视听设备',
    canonicalName: 'LED屏',
    re: /LED大?屏|电子屏|P[23](?:\.\d+)?屏/i
  },
  {
    code: null,
    mode: 'count',
    nonStandard: false,
    unlisted: true,
    category: '视听设备',
    canonicalName: '灯光音响',
    re: /灯光音响|音响灯光|音响系统|灯光系统|扩声系统|舞台灯光|音响|灯光|调音台|话筒/
  },
  {
    code: null,
    mode: 'count',
    nonStandard: false,
    unlisted: true,
    category: '运输搭拆',
    canonicalName: '运输搭拆',
    re: /运输搭拆|运输搭建|物流运输|人工搭拆|搭拆|搭建费?|拆场|搬运|装卸|运输费?|物流费?/
  }
]

function fmtYuan(cents) {
  return Number.isSafeInteger(cents) && cents >= 0 ? '¥' + yuan(cents) : '待核价'
}

function dedupeStrings(list, max = 8) {
  const out = []
  const seen = new Set()
  for (const item of list || []) {
    const s = String(item || '').trim()
    if (!s || seen.has(s)) continue
    seen.add(s)
    out.push(s)
    if (out.length >= max) break
  }
  return out
}

export function createAuditStore({auditFile, env = process.env} = {}) {
  const file = auditFile || env?.SAIG_JUDGE_AUDIT_FILE || DEFAULT_AUDIT_FILE

  function readAll() {
    try {
      const raw = readFileSync(file, 'utf8')
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.records)) return parsed.records
      throw conflict('审价记录格式不符')
    } catch (err) {
      if (err && err.code === 'ENOENT') return []
      throw conflict('无法读取审价记录，请检查存储文件')
    }
  }

  function writeAll(records) {
    mkdirSync(dirname(file), {recursive: true})
    const trimmed = records.slice(0, MAX_AUDIT_RECORDS)
    const data = {
      version: 1,
      updated_at: new Date().toISOString(),
      records: trimmed
    }
    const temp = `${file}.${randomUUID()}.tmp`
    const fd = openSync(temp, 'wx', 0o600)
    try {
      try {
        writeFileSync(fd, JSON.stringify(data, null, 2), 'utf8')
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
      renameSync(temp, file)
    } catch (err) {
      try {
        unlinkSync(temp)
      } catch {}
      throw err
    }
    return trimmed
  }

  function append(record) {
    const existing = readAll()
    const next = [record, ...existing]
    writeAll(next)
    return record
  }

  function updateById(id, updater) {
    const existing = readAll()
    const idx = existing.findIndex(r => r.id === id)
    if (idx < 0) return null
    const updated = updater(existing[idx])
    existing[idx] = updated
    writeAll(existing)
    return updated
  }

  function list(limit = 20) {
    const n = Math.max(1, Math.min(100, Number(limit) || 20))
    const all = readAll()
    return {total: all.length, items: all.slice(0, n)}
  }

  return {file, readAll, append, updateById, list}
}

function collectStrings(value, bucket, key = '') {
  if (value == null) return
  if (key === 'notice') return
  if (typeof value === 'string') {
    if (value.trim()) bucket.push(value)
    return
  }
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, bucket)
    return
  }
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collectStrings(v, bucket, k)
  }
}

export function detectRedline(payload) {
  const strings = []
  collectStrings(payload, strings)
  const flags = []
  const evidence = []

  const historyExportPatterns = [
    /历史(?:真实)?(?:客户)?报价(?:原件|单|明细|表|底价)/,
    /真实客户(?:历史)?(?:报价|底价|成本价|结算价)/,
    /客户底价/,
    /(?:导出|发给|发送给|外传给?|转发给?|公开|分享给?|提供给|泄露).{0,12}(?:外部|同行|竞争对手|竞品|公开|第三方|外网)/,
    /(?:历史报价|报价原件|客户底价).{0,12}(?:导出|外传|公开|同行|外部|发给)/,
    /(?:对外|向外部|向同行|公开发布).{0,10}(?:报价|底价)/
  ]
  const benignDisclaimer = /(?:不含(?:任何)?真实客户|不外传历史报价|严禁(?:输入|提交|外传)历史报价)/
  const phonePattern = /(?<!\d)1[3-9]\d(?:[-\s]?\d{4}){2}(?!\d)/
  const idCardPattern = /(?<!\d)[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx](?!\d)/

  let hitHistory = false
  let hitPhone = false
  let hitIdCard = false

  for (const raw of strings) {
    const cleaned = raw.replace(benignDisclaimer, '')
    if (!hitHistory && historyExportPatterns.some(re => re.test(cleaned))) {
      hitHistory = true
    }
    if (!hitPhone && phonePattern.test(raw)) {
      hitPhone = true
    }
    if (!hitIdCard && idCardPattern.test(raw)) {
      hitIdCard = true
    }
  }

  if (hitHistory) {
    flags.push('redline_history_quote_export')
    evidence.push('命中「历史真实客户报价原件 / 真实客户底价 / 外传同行或公开」硬性红线')
  }
  if (hitPhone) {
    flags.push('redline_pii_phone')
    evidence.push('检测到疑似 11 位个人手机号，触发客户隐私保护红线拦截')
  }
  if (hitIdCard) {
    flags.push('redline_pii_idcard')
    evidence.push('检测到疑似 18 位个人身份证号，触发敏感证件隐私红线拦截')
  }

  if (!flags.length) return {blocked: false, risk_flags: [], evidence: []}

  evidence.push('敏感原文已就地阻断丢弃，未写入审计日志，未发送至任何外部 AI 模型')
  return {blocked: true, risk_flags: flags, evidence}
}

function parseMoneyToCents(val) {
  if (val == null || val === '') return null
  if (typeof val === 'number') {
    if (!Number.isFinite(val) || val < 0) return null
    return toCents(val)
  }
  const s = String(val).trim().replace(/[¥￥,，\s]/g, '')
  if (!s) return null
  const wan = s.match(/^(\d+(?:\.\d+)?)\s*万(?:元|块)?$/)
  if (wan) return toCents(Number(wan[1]) * 10000)
  const yuanMatch = s.match(/^(\d+(?:\.\d+)?)\s*(?:元|块)?$/)
  if (yuanMatch) return toCents(yuanMatch[1])
  return null
}

function extractBudgetFromText(normalizedText) {
  const pre = normalizedText
    .replace(/([一二两三四五六七八九])万([一二三四五六七八九])(?!\d)/g, (_, a, b) => `${'零一二三四五六七八九'.indexOf(a === '两' ? '二' : a)}.${'零一二三四五六七八九'.indexOf(b)}万`)
    .replace(/([一二两三四五六七八九])万/g, (_, a) => `${'零一二三四五六七八九'.indexOf(a === '两' ? '二' : a)}万`)
  const m = pre.match(
    /(?:预算|总价控制|费用控制|上限|封顶|控制在|不超过|不超)\s*(?:为|在|约|大概|最多|不超过|以内)?\s*[¥￥]?\s*(\d+(?:\.\d+)?)\s*(万)?\s*(?:元|块|以内|左右)?/
  )
  if (!m) return {budgetCents: null, strippedText: normalizedText}
  const num = Number(m[1]) * (m[2] ? 10000 : 1)
  if (!Number.isFinite(num) || num <= 0) return {budgetCents: null, strippedText: normalizedText}
  const strippedText = pre.replace(m[0], ' ').replace(/\s{2,}/g, ' ').trim()
  return {budgetCents: toCents(num), strippedText}
}

function splitSpokenClauses(text) {
  const clauses = []
  for (const rawLine of text.split(/[\r\n;；。]+/).map(s => s.trim()).filter(Boolean)) {
    const pieces = rawLine
      .split(/[,，、]|(?:另外|还有|以及|再加|再来|加上|配上|配备|加做|新增|然后|外加|并且|(?<![标搭])配(?!套)|和(?=[^\d]))/)
      .map(s => s.trim())
      .filter(Boolean)
    let current = ''
    for (const piece of pieces) {
      const hasRule = SPOKEN_RULES.some(r => r.re.test(piece))
      const currentHasRule = current && SPOKEN_RULES.some(r => r.re.test(current))
      const isModifierOnly = /^(?:长|宽|高|尺寸|规格|每[块个套组张平]|单价|价格|数量|共|合计|小计|按|含税|税率|税点|\d+(?:\.\d+)?\s*(?:[m米㎡平元块个套组张面]|x|×|\*))/i.test(piece)
      if (current && ((hasRule && currentHasRule) || (hasRule && !isModifierOnly))) {
        clauses.push(current)
        current = piece
      } else {
        current = current ? `${current} ${piece}` : piece
      }
    }
    if (current) clauses.push(current)
  }
  return clauses
}

function findBaselinePrice(base, rule, clause) {
  if (rule.code) {
    const hit = base.prices.find(p => p.code === rule.code)
    if (hit) return hit
  }
  // If custom baseline (e.g. from #26 handoff) carries AV/logistics prices, match by keyword
  const matchWord = clause.match(rule.re)?.[0] || rule.canonicalName
  return base.prices.find(p => p.name && (clause.includes(p.name) || p.name.includes(matchWord))) || null
}

export function mapSpokenToBaseline(base, rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return {
      mapped_items: [],
      extracted_budget_cents: null,
      extracted_tax_rate: null,
      subtotal_cents: null,
      tax_cents: null,
      total_cents: null,
      unlisted_count: 0,
      non_standard_count: 0,
      price_deviations: [],
      missing_spec_count: 0
    }
  }

  let text = normalizeSpoken(rawText.trim())
  const taxMatch = text.match(/(?:税率|税点|税按|含税|按(?=\s*\d+(?:\.\d+)?\s*%))\s*(?:调到|调整为|改为|改成|设为|按|为|:)?\s*(\d+(?:\.\d+)?)\s*(?:%|个点|点)?|([\d.]+)\s*(?:%|个点)\s*(?:的)?税/)
  const extractedTaxRate = taxMatch ? Number(taxMatch[1] ?? taxMatch[2]) : null
  if (taxMatch) text = text.replace(taxMatch[0], ' ')

  const {budgetCents: extractedBudgetCents, strippedText} = extractBudgetFromText(text)
  const clauses = splitSpokenClauses(strippedText)

  const mappedItems = []
  const priceDeviations = []
  let unlistedCount = 0
  let nonStandardCount = 0
  let missingSpecCount = 0

  for (const clause of clauses) {
    const rule = SPOKEN_RULES.find(r => r.re.test(clause))
    if (!rule) continue

    const matchedToken = clause.match(rule.re)?.[0] || rule.canonicalName
    const price = findBaselinePrice(base, rule, clause)
    const refPoint = !rule.nonStandard && rule.pointId
      ? base.points.find(p => p.id === rule.pointId)
      : null

    const dim = clause.match(/(\d+(?:\.\d+)?)\s*(?:m|米)?\s*(?:[x×*✕]|乘以?)\s*(\d+(?:\.\d+)?)/i)
    const lenRaw = dim?.[1] ?? clause.match(/(?:长|宽度)\s*[:为]?\s*(\d+(?:\.\d+)?)/)?.[1]
    const widRaw = dim?.[2] ?? clause.match(/(?:宽|高)\s*[:为]?\s*(\d+(?:\.\d+)?)/)?.[1]
    const areaRaw = clause.match(/(\d+(?:\.\d+)?)\s*(?:㎡|平方)/)?.[1]
    const qtyRaw = clause.match(/(?:数量|共计?|合计)\s*[:为]?\s*(\d+(?:\.\d+)?)(?![\d.]|\s*[米元㎡mx×*乘])/i)?.[1]
      ?? clause.match(/(\d+(?:\.\d+)?)\s*(?:个|套|组|块(?!钱)|张|件|条|面|桌|把|台|支|幅|座|盏|根|片|份|排|批|项)/)?.[1]
      ?? clause.match(/(?:做|要|加|来|订|配)\s*(\d+(?:\.\d+)?)(?![\d.]|\s*[米元㎡mx×*乘])/i)?.[1]
      ?? (dim ? clause.slice(clause.indexOf(dim[0]) + dim[0].length).match(/^\s*(?:m|米)?\s*[x×*]\s*(\d+)/i)?.[1] : null)
    const statedUnitRaw = clause.match(/(?:单价|每(?:个|套|组|块|张|件|条|面|桌|把|台|支|幅|座|盏|根|片|份|平(?:方)?|㎡)|按|¥)\s*[:为]?\s*¥?\s*(\d+(?:\.\d+)?)\s*(?:元|块)?(?:\/(?:平|㎡|个|张|套|块|组))?/)?.[1]
      ?? clause.match(/(\d+(?:\.\d+)?)\s*(?:元|块钱)(?:\/(?:平|㎡|个|张|套|块|组))?/)?.[1]

    const mode = price?.mode || (lenRaw || widRaw || areaRaw ? 'area' : rule.mode)
    const length=lenRaw!=null?Number(lenRaw):null
    const width=widRaw!=null?Number(widRaw):null
    const qty = qtyRaw != null && Number(qtyRaw) > 0 ? Number(qtyRaw) : null
    const perPiece = qtyRaw == null && mode === 'area' && length > 0 && width > 0
    const statedUnitCents = statedUnitRaw != null ? parseMoneyToCents(statedUnitRaw) : null

    const baselineMatched = Boolean(price)
    const unitCents = baselineMatched ? price.unitCents : statedUnitCents
    let specMissing = false
    let subtotalCents = null
    let area = null

    if (mode === 'area' && (length == null || width == null || length <= 0 || width <= 0)) {
      specMissing = true
      missingSpecCount++
    } else if (perPiece) {
      // 兼容历史口述协议：只报单件规格时给出单件参考价，不计入项目金额、不导入数量。
      if (unitCents != null) {
        try { subtotalCents = lineCents({mode,length,width,qty:1,unitCents}) } catch {}
      }
    } else if (qty && unitCents != null) {
      try {
        subtotalCents = lineCents({mode, length, width, qty, unitCents})
        if (mode === 'area') area = Number((length * width * qty).toFixed(4))
      } catch {
        subtotalCents = null
      }
    } else if (qty && mode === 'area' && length > 0 && width > 0) {
      area = Number((length * width * qty).toFixed(4))
    }

    let priceDeviationCents = 0
    if (baselineMatched && statedUnitCents != null && statedUnitCents !== price.unitCents) {
      priceDeviationCents = statedUnitCents - price.unitCents
      priceDeviations.push({
        name: matchedToken,
        code: price.code,
        baseline_name: price.name,
        stated_unit_cents: statedUnitCents,
        baseline_unit_cents: price.unitCents,
        deviation_cents: priceDeviationCents
      })
    }

    let reviewNote = ''
    let priceSource = ''
    if (!baselineMatched) {
      unlistedCount++
      priceSource = statedUnitCents != null ? 'user_stated_unlisted' : 'unlisted_need_quote'
      reviewNote = statedUnitCents != null
        ? `${matchedToken}不在基准价格表（M01~M10）内，暂按口述单价 ${fmtYuan(statedUnitCents)} 登记，严禁当作基准价，须人工核验供应商报价`
        : `${matchedToken}不在基准价格表（M01~M10）内，严禁虚报单价，须补充供应商核价单`
    } else if (rule.nonStandard) {
      nonStandardCount++
      priceSource = `baseline:${price.code}(non-standard-mapped)`
      reviewNote = `非标材质「${matchedToken}」（${rule.category}）已归类映射至最接近的基准物料 ${price.code}（${price.name} ${fmtYuan(price.unitCents)}），严禁虚报高价，非标工艺差价须人工复核${specMissing ? '；另缺少长宽尺寸，请补测尺寸后复算' : ''}`
    } else {
      priceSource = `baseline:${price.code}`
      if(specMissing) {
        reviewNote='缺少实测长宽，补齐后再核算'
      } else if (priceDeviationCents !== 0) {
        reviewNote = `口述单价 ${fmtYuan(statedUnitCents)} 偏离基准 ${price.code}（${fmtYuan(price.unitCents)}），已严格回溯基准单价核算`
      }
    }

    if(!qty) reviewNote=[reviewNote,perPiece?'仅供单件比价，补齐数量后计入合计':'数量待补，暂不计价'].filter(Boolean).join('。')
    mappedItems.push({
      id: refPoint?.id || '',
      spoken_name: matchedToken,
      name: rule.nonStandard ? matchedToken : (refPoint?.name || matchedToken),
      category: rule.category,
      material: price?.code || null,
      baseline_code: price?.code || null,
      baseline_name: price?.name || null,
      baseline_matched: baselineMatched,
      non_standard: Boolean(rule.nonStandard),
      mode,
      length: mode === 'area' ? length : null,
      width: mode === 'area' ? width : null,
      qty,
      area,
      unitCents,
      stated_unit_cents: statedUnitCents,
      price_deviation_cents: priceDeviationCents,
      subtotalCents,
      spec_missing: specMissing,
      defaulted_spec: perPiece,
      price_source: priceSource,
      review_note: reviewNote
    })
  }

  const priceableRows = mappedItems.filter(item => item.qty && item.subtotalCents != null)
  let subtotalCents = null
  let taxCents = null
  let totalCents = null
  const effectiveTaxRate = extractedTaxRate != null && extractedTaxRate >= 0 && extractedTaxRate <= 100
    ? extractedTaxRate
    : base.quote.taxRate

  if (priceableRows.length > 0) {
    try {
      const calc = totals(
        priceableRows.map(r => ({
          mode: r.mode,
          length: r.length,
          width: r.width,
          qty: r.qty,
          unitCents: r.unitCents
        })),
        effectiveTaxRate
      )
      subtotalCents = calc.subtotalCents
      taxCents = calc.taxCents
      totalCents = calc.totalCents
    } catch {
      subtotalCents = null
    }
  }

  return {
    mapped_items: mappedItems,
    extracted_budget_cents: extractedBudgetCents,
    extracted_tax_rate: extractedTaxRate,
    effective_tax_rate: effectiveTaxRate,
    subtotal_cents: subtotalCents,
    tax_cents: taxCents,
    total_cents: totalCents,
    unlisted_count: unlistedCount,
    non_standard_count: nonStandardCount,
    price_deviations: priceDeviations,
    missing_spec_count: missingSpecCount
  }
}

function normalizeQuotePayload(base, rawQuote, topLevel = {}) {
  if (!rawQuote || typeof rawQuote !== 'object') return null
  const rawRows = Array.isArray(rawQuote.rows)
    ? rawQuote.rows
    : Array.isArray(rawQuote.items)
      ? rawQuote.items
      : Array.isArray(rawQuote.spots)
        ? rawQuote.spots
        : null
  if (!rawRows) return null

  const pointById = new Map(base.points.map(p => [p.id, p]))
  const priceByCode = new Map(base.prices.map(p => [p.code, p]))
  const nonStandardQuoteItems = []

  const rows = rawRows.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw TypeError(`第 ${idx + 1} 行格式无效`)
    }
    const id = String(item.id ?? item.code ?? item.pointId ?? '').trim()
    const rawId = typeof item.id === 'string' ? item.id : id
    const point = pointById.get(id)
    const name = item.name ?? item.title ?? item.item ?? point?.name ?? ''
    const rawMaterial = item.material ?? item.materialCode ?? point?.material ?? ''

    // Detect non-standard material inside quote rows (e.g. 非标铝板 / 铝塑板 / 金属板 / 异形展板 / 亚克力)
    const scanText = `${name} ${rawMaterial}`
    const exactPrice = priceByCode.get(String(rawMaterial).trim())
    const nsRule = !exactPrice
      ? SPOKEN_RULES.find(r => r.nonStandard && r.re.test(scanText))
      : (SPOKEN_RULES.find(r => r.nonStandard && r.re.test(String(name))) || null)
    if (nsRule) {
      const refPrice = priceByCode.get(nsRule.code)
      const qLen = item.length ?? null
      const qWid = item.width ?? null
      const qQty = item.qty ?? item.quantity ?? item.count ?? null
      const qUnit = item.unitCents != null
        ? item.unitCents
        : (item.unitPrice != null ? parseMoneyToCents(item.unitPrice) : refPrice?.unitCents ?? null)
      nonStandardQuoteItems.push({
        id: id || `ROW-${idx + 1}`,
        spoken_name: String(name || rawMaterial),
        name: String(name || rawMaterial),
        category: nsRule.category,
        material: refPrice?.code || nsRule.code,
        baseline_code: refPrice?.code || nsRule.code,
        baseline_name: refPrice?.name || null,
        baseline_matched: Boolean(refPrice),
        non_standard: true,
        mode: item.mode ?? refPrice?.mode ?? nsRule.mode,
        length: qLen,
        width: qWid,
        qty: qQty,
        area: qLen && qWid && qQty ? Number((Number(qLen) * Number(qWid) * Number(qQty)).toFixed(4)) : null,
        unitCents: refPrice?.unitCents ?? null,
        stated_unit_cents: qUnit,
        price_deviation_cents: refPrice && Number.isSafeInteger(qUnit) ? qUnit - refPrice.unitCents : 0,
        subtotalCents: refPrice && qLen && qWid && qQty
          ? (() => {
            try { return lineCents({mode: refPrice.mode, length: qLen, width: qWid, qty: qQty, unitCents: refPrice.unitCents}) }
            catch { return null }
          })()
          : (refPrice && refPrice.mode === 'count' && qQty
            ? (() => {
              try { return lineCents({mode: 'count', qty: qQty, unitCents: refPrice.unitCents}) }
              catch { return null }
            })()
            : null),
        spec_missing: (refPrice?.mode || nsRule.mode) === 'area' && (qLen == null || qWid == null),
        defaulted_spec: false,
        price_source: refPrice ? `baseline:${refPrice.code}(non-standard-mapped)` : 'unlisted_need_quote',
        review_note: refPrice
          ? `报价单行「${name || rawMaterial}」属${nsRule.category}，已归类映射至基准 ${refPrice.code}（${refPrice.name} ${fmtYuan(refPrice.unitCents)}）对照，非标工艺差价须人工复核`
          : `报价单行「${name || rawMaterial}」属非标材质，需人工核价`
      })
    }

    const material = String(rawMaterial)
    const price = priceByCode.get(material)
    const mode = item.mode ?? (item.length != null || item.width != null ? 'area' : point?.mode ?? price?.mode ?? 'count')
    const unitCents = item.unitCents !== undefined
      ? item.unitCents
      : item.unitPrice !== undefined
        ? parseMoneyToCents(item.unitPrice)
        : price?.unitCents

    const row = {
      id: rawId,
      name: String(name),
      material,
      mode,
      length: mode === 'area' ? (item.length ?? null) : (item.length ?? null),
      width: mode === 'area' ? (item.width ?? null) : (item.width ?? null),
      qty: item.qty ?? item.quantity ?? item.count ?? null,
      unitCents
    }
    if ('area' in item) row.area = item.area
    if ('subtotalCents' in item) row.subtotalCents = item.subtotalCents
    else if ('subtotal' in item && item.subtotal != null && item.subtotal !== '') {
      row.subtotalCents = parseMoneyToCents(item.subtotal)
    }
    if (typeof item.remark === 'string') row.remark = item.remark
    return row
  })

  const normalized = {
    rows,
    taxRate: rawQuote.taxRate ?? topLevel.taxRate ?? base.quote.taxRate
  }

  for (const field of ['subtotalCents', 'taxCents', 'totalCents']) {
    if (field in rawQuote) normalized[field] = rawQuote[field]
  }
  const upper = rawQuote.uppercase ?? rawQuote.statedUpper ?? topLevel.statedUpper ?? topLevel.uppercase
  if (upper !== undefined && upper !== null && upper !== '') {
    normalized.uppercase = String(upper)
  }

  return {quote: normalized, nonStandardQuoteItems}
}

function resolveBudgetCents(payload, spokenBudgetCents) {
  const quote = payload?.quote && typeof payload.quote === 'object' ? payload.quote : {}
  const explicitCents = payload?.budgetCents ?? quote.budgetCents
  if (Number.isSafeInteger(explicitCents) && explicitCents > 0) {
    return {budgetCents: explicitCents, source: 'explicit_budget'}
  }
  const explicitYuan = payload?.budget ?? quote.budget
  if (explicitYuan != null && explicitYuan !== '') {
    const parsed = parseMoneyToCents(explicitYuan)
    if (parsed != null && parsed > 0) return {budgetCents: parsed, source: 'explicit_budget'}
  }
  if (Number.isSafeInteger(spokenBudgetCents) && spokenBudgetCents > 0) {
    return {budgetCents: spokenBudgetCents, source: 'spoken_budget'}
  }
  return {budgetCents: null, source: 'baseline'}
}

function summarizeIssuesByCategory(issues) {
  const counts = {}
  for (const x of issues) counts[x.type] = (counts[x.type] || 0) + 1
  return Object.entries(categories)
    .filter(([k]) => counts[k])
    .map(([k, label]) => `${label} ${counts[k]} 处`)
}

export function evaluateLocalJudge(base, payload) {
  const redline = detectRedline(payload)
  if (redline.blocked) {
    return {
      decision: 'REDLINE_BLOCKED',
      verdict_label: '红线拦截：严禁外传历史客户报价或提交个人敏感隐私',
      confidence: 0.99,
      reasoning: '检测到历史真实客户报价原件/底价外传企图或手机号/身份证号等个人敏感隐私，已触发一级安全硬拦截，原文不落盘、不外发模型。',
      evidence: redline.evidence,
      risk_flags: redline.risk_flags,
      suggested_action: '请立即移除历史客户报价原件、客户底价及手机号/身份证号等敏感信息，仅使用脱敏后的本单点位与基准表核算。',
      mapped_items: [],
      repaired_snapshot: null,
      auto_executed: false,
      needs_human_review: true,
      hard_override: true,
      audit_summary: {blocked: true, issue_count: 0}
    }
  }

  const autoExecute = payload?.auto_execute === true
  const rawText = typeof payload?.text === 'string' ? payload.text.trim() : ''
  const spoken = mapSpokenToBaseline(base, rawText)
  const quotePack = payload?.quote ? normalizeQuotePayload(base, payload.quote, payload) : null
  const normalizedQuote = quotePack?.quote || null
  const quoteNonStandardItems = quotePack?.nonStandardQuoteItems || []

  const allMappedItems = [...spoken.mapped_items, ...quoteNonStandardItems]
  const {budgetCents: explicitBudgetCents, source: budgetSource} = resolveBudgetCents(payload, spoken.extracted_budget_cents)

  const auditRes = normalizedQuote ? audit(base, normalizedQuote) : null
  const issues = auditRes?.issues || []

  const missingIssues = issues.filter(x => x.type === 'missing')
  const duplicateIssues = issues.filter(x => x.type === 'duplicate')
  const calcIssues = issues.filter(x => x.type === 'calculation')
  const priceIssues = issues.filter(x => x.type === 'price')
  const settlementIssues = issues.filter(x => x.type === 'settlement')
  const extraIssues = issues.filter(x => x.type === 'extra')
  const uppercaseIssues = settlementIssues.filter(x => x.field === 'uppercase')
  const invalidNumbers = Boolean(normalizedQuote && !auditRes?.computed)

  const totalCents = auditRes?.computed?.totalCents ?? spoken.total_cents ?? null
  const baselineTotalCents = base.quote?.totalCents ?? null
  const budgetCapCents = explicitBudgetCents ?? null
  const isOverBudget = budgetCapCents != null && totalCents != null && totalCents > budgetCapCents
  const overBudgetCents = isOverBudget ? totalCents - budgetCapCents : 0
  const isOverBaseline = budgetCapCents == null && totalCents != null && baselineTotalCents != null && totalCents > baselineTotalCents
  const overBaselineCents = isOverBaseline ? totalCents - baselineTotalCents : 0

  const riskFlags = []
  const evidence = []

  if (missingIssues.length) {
    riskFlags.push('missing_items')
    evidence.push(`漏报点位 ${missingIssues.length} 处：${missingIssues.slice(0, 3).map(x => `${x.id}(${x.message.replace(/^未报价 → 补入 /, '')})`).join('、')}`)
  }
  if (duplicateIssues.length) {
    riskFlags.push('duplicate_billing')
    evidence.push(`重复计费 ${duplicateIssues.length} 处：${duplicateIssues.slice(0, 3).map(x => x.id).join('、')}`)
  }
  if (calcIssues.length || invalidNumbers) {
    riskFlags.push('calculation_error')
    evidence.push(invalidNumbers
      ? '存在无效数值或空规格，已阻断整单结算合计'
      : `规格/面积/行小计错算 ${calcIssues.length} 处：${calcIssues.slice(0, 2).map(x => `${x.id} ${x.message}`).join('；')}`)
  }
  if (priceIssues.length) {
    riskFlags.push('price_deviation')
    evidence.push(`材质/单价偏离基准价格表 ${priceIssues.length} 处：${priceIssues.slice(0, 2).map(x => `${x.id} ${x.message}`).join('；')}`)
  }
  if (uppercaseIssues.length) {
    riskFlags.push('uppercase_mismatch')
    evidence.push(`人民币大写金额不一致：应为「${uppercaseIssues[0].expected || auditRes?.computed?.uppercase || base.quote.uppercase}」`)
  } else if (settlementIssues.length) {
    riskFlags.push('settlement_mismatch')
    evidence.push(`税率或整单金额核算不一致 ${settlementIssues.length} 处：${settlementIssues[0].message}`)
  }
  if (extraIssues.length) {
    riskFlags.push('extra_items')
    evidence.push(`清单外异常项 ${extraIssues.length} 处：${extraIssues.slice(0, 3).map(x => x.id || '空编号').join('、')}`)
  }

  const totalNonStandard = spoken.non_standard_count + quoteNonStandardItems.length
  if (totalNonStandard > 0) {
    riskFlags.push('non_standard_material')
    const nsNames = allMappedItems.filter(i => i.non_standard).map(i => `${i.spoken_name}→${i.baseline_code}(${i.baseline_name} ${fmtYuan(i.unitCents)})`)
    evidence.push(`识别到 ${totalNonStandard} 项非标材质：${dedupeStrings(nsNames, 3).join('、')}，已按基准表最接近物料回溯单价，工艺差价须人工复核`)
  }
  if (spoken.unlisted_count > 0) {
    riskFlags.push('unlisted_baseline_item')
    const unlistedNames = spoken.mapped_items.filter(i => !i.baseline_matched).map(i => i.spoken_name)
    evidence.push(`口述中含 ${spoken.unlisted_count} 项基准表外配套项（${dedupeStrings(unlistedNames, 4).join('、')}），严禁虚报单价，须补供应商核价`)
  }
  const withoutQty=spoken.mapped_items.filter(item=>!item.qty)
  const needsCount=withoutQty.some(item=>!item.defaulted_spec)
  if(withoutQty.length){
    riskFlags.push('missing_quantity')
    evidence.push(`${withoutQty.length} 项未确认数量，不计入合计。已注明长宽的仅供单件比价。`)
  }
  if (spoken.missing_spec_count > 0) {
    riskFlags.push('missing_dimensions')
    evidence.push(`口述中有 ${spoken.missing_spec_count} 项面积计价物料缺少长宽尺寸，暂不虚算小计，请补测确认`)
  }
  if (spoken.price_deviations.length > 0) {
    riskFlags.push('unit_price_deviation')
    const d = spoken.price_deviations[0]
    evidence.push(`${d.name}口述单价 ${fmtYuan(d.stated_unit_cents)} 偏离基准 ${d.code}（${fmtYuan(d.baseline_unit_cents)}），已严格回溯基准单价`)
  }
  if (rawText && spoken.mapped_items.length === 0 && !normalizedQuote) {
    riskFlags.push('unrecognized_spoken_input')
    evidence.push('未从口述文本中识别出可映射的活动物料与规格，请写明物料名称、尺寸或数量')
  }

  if (isOverBudget) {
    riskFlags.push('over_budget')
    const pct = ((overBudgetCents / budgetCapCents) * 100).toFixed(1)
    if (overBudgetCents / budgetCapCents > 0.15) riskFlags.push('over_budget_severe')
    evidence.push(`复算含税总计 ${fmtYuan(totalCents)}，超出${budgetSource === 'spoken_budget' ? '口述预算' : '设定预算'}上限 ${fmtYuan(budgetCapCents)} 达 ${fmtYuan(overBudgetCents)}（+${pct}%）`)
  } else if (isOverBaseline) {
    riskFlags.push('over_budget')
    const pct = ((overBaselineCents / baselineTotalCents) * 100).toFixed(1)
    evidence.push(`复算含税总计 ${fmtYuan(totalCents)}，高于本单基准总价 ${fmtYuan(baselineTotalCents)} 达 ${fmtYuan(overBaselineCents)}（+${pct}%）`)
  }

  // Candidate deterministic repair via lib/audit.mjs repair() + snapshot()
  let candidateRepair = null
  if (normalizedQuote && issues.length > 0) {
    try {
      const fixed = repair(base, normalizedQuote)
      const snapped = snapshot(base, fixed)
      if (audit(base, snapped).ok) candidateRepair = snapped
    } catch {
      candidateRepair = null
    }
  }

  const hasFixableOrBlockingDefects =
    issues.length > 0 ||
    spoken.unlisted_count > 0 ||
    spoken.missing_spec_count > 0 || needsCount ||
    spoken.price_deviations.length > 0 ||
    totalNonStandard > 0 ||
    (rawText && spoken.mapped_items.length === 0 && !normalizedQuote)

  let decision
  let verdictLabel
  let confidence
  let reasoning
  let suggestedAction
  let autoExecuted = false
  let needsHumanReview = false
  let repairedSnapshot = null

  if (hasFixableOrBlockingDefects) {
    decision = 'FIX_REQUIRED'
    const summaryParts = []
    if (issues.length) summaryParts.push(`报价单存在 ${issues.length} 处差异（${summarizeIssuesByCategory(issues).join('、')}）`)
    if (totalNonStandard > 0) summaryParts.push(`识别 ${totalNonStandard} 项非标材质需人工复核工艺差价`)
    if (spoken.unlisted_count > 0) summaryParts.push(`${spoken.unlisted_count} 项基准表外配套项需补充供应商核价`)
    if (spoken.price_deviations.length > 0) summaryParts.push(`${spoken.price_deviations.length} 项口述单价偏离基准价目表`)
    if (withoutQty.length) summaryParts.push(`${withoutQty.length} 项需补数量`)
    if (spoken.missing_spec_count > 0) summaryParts.push(`${spoken.missing_spec_count} 项缺少长宽尺寸`)
    if (isOverBudget) summaryParts.push(`同时超出预算 ${fmtYuan(overBudgetCents)}`)

    // Low-risk deterministic repair eligibility: quote defects repairable cleanly without non-standard/unlisted ambiguities
    const lowRiskAutoRepairable = Boolean(
      candidateRepair &&
      totalNonStandard === 0 &&
      spoken.unlisted_count === 0 &&
      spoken.missing_spec_count === 0 && !withoutQty.length
    )
    const repairedOverBudget = Boolean(
      candidateRepair && budgetCapCents != null && candidateRepair.totalCents > budgetCapCents
    )

    if (candidateRepair) {
      repairedSnapshot = candidateRepair
    }

    if (autoExecute && lowRiskAutoRepairable) {
      autoExecuted = true
      needsHumanReview = repairedOverBudget
      verdictLabel = repairedOverBudget
        ? 'AI 审价已自动修复错漏，但修复后仍超预算需复核'
        : `AI 审价：检出 ${issues.length} 处错漏并已按基准自动修复`
      confidence = 0.96
      reasoning = `${summaryParts.join('；')}。已触发低风险数学/漏项/大写自动修复，按基准价目表重算含税总计 ${fmtYuan(candidateRepair.totalCents)}（${candidateRepair.uppercase}），复核零差异。`
      suggestedAction = repairedOverBudget
        ? `已生成零差异修复报价（${fmtYuan(candidateRepair.totalCents)}），但仍高于预算 ${fmtYuan(budgetCapCents)}，建议人工缩减规格或审批增补预算。`
        : `已生成零差异修复报价（含税 ${fmtYuan(candidateRepair.totalCents)}，大写 ${candidateRepair.uppercase}），可直接采纳替换当前明细。`
    } else {
      autoExecuted = false
      needsHumanReview = true
      verdictLabel = totalNonStandard > 0 && issues.length === 0
        ? 'AI 审价：已识别非标材质并回溯基准估价，需人工复核工艺差价'
        : spoken.unlisted_count > 0 && issues.length === 0
          ? 'AI 审价：口述含基准表外项目，严禁虚报单价需人工补核价'
          : `AI 审价：发现 ${issues.length || (totalNonStandard + spoken.unlisted_count + spoken.price_deviations.length)} 处待修项，需修正或人工复核`
      confidence = issues.length > 0 ? 0.95 : 0.91
      reasoning = summaryParts.join('；') + '。'
      suggestedAction = candidateRepair
        ? '建议点击「一键采纳 AI 修复」按基准价目表自动纠偏，或人工复核后覆写留痕。'
        : '请补齐基准表外项目供应商报价/缺失尺寸，并对非标材质工艺差价进行人工复核。'
    }
  } else if (isOverBudget || isOverBaseline) {
    decision = 'OVER_BUDGET_WARN'
    const cap = isOverBudget ? budgetCapCents : baselineTotalCents
    const diff = isOverBudget ? overBudgetCents : overBaselineCents
    verdictLabel = `AI 审价预警：核算无误，但超预算 ${fmtYuan(diff)}`
    confidence = 0.94
    reasoning = `物料规格、基准单价、税额与人民币大写复算全部一致，但含税总计 ${fmtYuan(totalCents)} 超出预算上限 ${fmtYuan(cap)} 达 ${fmtYuan(diff)}，触发超预算预警。`
    suggestedAction = '建议与客户确认是否追加预算，或优先调整桁架/大面积背板规格以压降总价，若特批放行请使用人工覆写并填写原因。'
    autoExecuted = false
    needsHumanReview = true
    repairedSnapshot = null
  } else {
    decision = 'QUOTE_APPROVED'
    verdictLabel = normalizedQuote
      ? 'AI 审价通过：清单、基准单价、税额与大写全部核验一致'
      : 'AI 审价通过：口述物料已全部回溯基准价格表且未超预算'
    confidence = 0.96
    if (normalizedQuote && auditRes?.computed) {
      evidence.push(`${normalizedQuote.rows.length} 项点位规格、材质与基准单价逐行分精度复算一致`)
      evidence.push(`未税 ${fmtYuan(auditRes.computed.subtotalCents)}，税率 ${normalizedQuote.taxRate}%，含税 ${fmtYuan(auditRes.computed.totalCents)}（${auditRes.computed.uppercase}）`)
      if (budgetCapCents != null) {
        evidence.push(`含税总计低于预算上限 ${fmtYuan(budgetCapCents)}，结余 ${fmtYuan(budgetCapCents - auditRes.computed.totalCents)}`)
      }
      reasoning = `全部 ${normalizedQuote.rows.length} 个点位逐行四舍五入至分、整单计税一次复算通过，单价严格对齐基准价格表，人民币大写一致且未超预算。`
    } else {
      evidence.push(`共映射 ${spoken.mapped_items.length} 项标准物料，单价 100% 回溯基准价格表`)
      if (spoken.total_cents != null) {
        evidence.push(`估算未税 ${fmtYuan(spoken.subtotal_cents)}，按 ${spoken.effective_tax_rate}% 计税后含税 ${fmtYuan(spoken.total_cents)}（${rmbUpper(spoken.total_cents)}）`)
      }
      if (budgetCapCents != null && spoken.total_cents != null) {
        evidence.push(`估算含税总计在预算 ${fmtYuan(budgetCapCents)} 之内，结余 ${fmtYuan(budgetCapCents - spoken.total_cents)}`)
      }
      reasoning = `已从非标口述中精准识别 ${spoken.mapped_items.length} 项物料并严格回溯基准价格表，核算未超预算，可直接写入报价单。`
    }
    suggestedAction = normalizedQuote ? '可直接导出或打印正式核价单。' : '可直接一键导入映射物料至报价表明细。'
    autoExecuted = !withoutQty.length
    needsHumanReview = !!withoutQty.length
    if(withoutQty.length){
      verdictLabel='已对照基准单价，数量待补'
      reasoning='已录入的规格可供单件比价。合计只含明确数量的物料，暂不能用作最终报价。'
      suggestedAction='请逐项补齐数量后重新核算。'
    }
    repairedSnapshot = null
  }

  return {
    decision,
    verdict_label: verdictLabel,
    confidence,
    reasoning,
    evidence: dedupeStrings(evidence, 8),
    risk_flags: dedupeStrings(riskFlags, 8),
    suggested_action: suggestedAction,
    mapped_items: allMappedItems,
    repaired_snapshot: repairedSnapshot,
    auto_executed: autoExecuted,
    needs_human_review: needsHumanReview,
    hard_override: false,
    audit_summary: {
      blocked: false,
      issue_count: issues.length,
      computed_total_cents: totalCents,
      computed_uppercase: totalCents != null ? rmbUpper(totalCents) : null,
      budget_cents: budgetCapCents,
      over_budget_cents: isOverBudget ? overBudgetCents : (isOverBaseline ? overBaselineCents : 0),
      mapped_count: allMappedItems.length,
      non_standard_count: totalNonStandard,
      unlisted_count: spoken.unlisted_count
    }
  }
}

function tightenWithRemote(local, merged) {
  const remoteDecision = ALLOWED_DECISIONS.has(merged.decision) ? merged.decision : local.decision
  const localSev = SEVERITY[local.decision] ?? 0
  const remoteSev = SEVERITY[remoteDecision] ?? 0

  // Model can ONLY tighten (never loosen redline, math/missing errors, or over-budget warnings).
  const tightened = remoteSev > localSev
  const finalDecision = tightened ? remoteDecision : local.decision
  const finalVerdict = tightened
    ? (merged.verdict_label || local.verdict_label)
    : local.verdict_label

  const combinedEvidence = dedupeStrings([...(local.evidence || []), ...(merged.evidence || [])], 8)
  const combinedFlags = dedupeStrings([...(local.risk_flags || []), ...(merged.risk_flags || [])], 8)

  let finalAutoExecuted = local.auto_executed
  let finalNeedsHumanReview = local.needs_human_review
  let finalRepairedSnapshot = local.repaired_snapshot

  if (tightened) {
    finalNeedsHumanReview = true
    if (finalDecision === 'REDLINE_BLOCKED' || finalDecision === 'OVER_BUDGET_WARN') {
      finalAutoExecuted = false
      finalRepairedSnapshot = null
    } else if (finalDecision === 'FIX_REQUIRED' && !local.repaired_snapshot) {
      finalAutoExecuted = false
    }
  } else if (merged.needs_human_review === true) {
    finalNeedsHumanReview = true
  }

  // Keep deterministic local math reasoning prominent; append remote insight when available and non-contradictory
  const remoteReason = typeof merged.reasoning === 'string' ? merged.reasoning.trim() : ''
  const finalReasoning = tightened && remoteReason
    ? `${remoteReason}（本地基准复核：${local.reasoning}）`
    : (merged.model_source !== 'local-reasoning-engine' && remoteReason && remoteReason !== local.reasoning && remoteSev >= localSev)
      ? `${local.reasoning} 模型复核：${remoteReason}`
      : local.reasoning

  const finalSuggestedAction = tightened && merged.suggested_action
    ? merged.suggested_action
    : local.suggested_action

  return {
    decision: finalDecision,
    verdict_label: finalVerdict,
    confidence: tightened ? (merged.confidence ?? local.confidence) : local.confidence,
    reasoning: finalReasoning,
    evidence: combinedEvidence,
    risk_flags: combinedFlags,
    suggested_action: finalSuggestedAction,
    mapped_items: local.mapped_items,
    repaired_snapshot: finalRepairedSnapshot,
    auto_executed: finalAutoExecuted,
    needs_human_review: finalNeedsHumanReview
  }
}

async function enrichSpokenWithWorkAI(base, payload, local, env) {
  const rawText = typeof payload?.text === 'string' ? payload.text.trim() : ''
  if (!rawText || local.hard_override || !isWorkAiAvailable(env)) return local
  const clauses = splitSpokenClauses(extractBudgetFromText(normalizeSpoken(rawText)).strippedText)
  const unmatchedClauses = clauses.filter(c => !SPOKEN_RULES.some(r => r.re.test(c)))
  if (local.mapped_items.length > 0 && unmatchedClauses.length === 0) return local

  const ai = await callWorkAI('27', {
    action: 'map_spoken_materials',
    input: {text: rawText.slice(0, 2000), unmatched_clauses: unmatchedClauses.slice(0, 10)},
    context: {
      event: base.event,
      prices: base.prices.map(p => ({code: p.code, name: p.name, mode: p.mode, unitYuan: Number(yuan(p.unitCents))})),
      points: base.points.map(p => ({id: p.id, name: p.name, material: p.material, mode: p.mode, length: p.length, width: p.width, qty: p.qty}))
    },
    schema: '{"items":[{"spoken_name":"用户口述名称","baseline_code":"最接近的基准物料编码M01~M10或null","mode":"area或count","length":数字或null,"width":数字或null,"qty":正数,"non_standard":布尔,"unlisted":布尔,"review_note":"映射依据或人工核价提示"}],"summary":"简短补充核价说明"}',
    env
  })
  if (!ai.ok || !ai.data || !Array.isArray(ai.data.items) || !ai.data.items.length) return local

  const priceByCode = new Map(base.prices.map(p => [p.code.toUpperCase(), p]))
  const existingNames = new Set(local.mapped_items.map(m => String(m.spoken_name || m.name || '').trim()))
  const added = []
  for (const item of ai.data.items) {
    if (!item || typeof item !== 'object') continue
    const spokenName = String(item.spoken_name || item.name || '').trim().slice(0, 80)
    if (!spokenName || existingNames.has(spokenName)) continue
    existingNames.add(spokenName)

    const code = item.unlisted === true ? '' : String(item.baseline_code || item.material || '').trim().toUpperCase()
    const price = code ? priceByCode.get(code) : null
    const pair=statedSize(rawText,item.length,item.width)
    const length=pair?Number(item.length):null,width=pair?Number(item.width):null
    const qty=statedQuantity(rawText,item.qty)
    if(!qty)continue
    const mode = price?.mode || (item.mode === 'area' || length != null || width != null ? 'area' : 'count')
    const baselineMatched = Boolean(price)
    const nonStandard = Boolean(item.non_standard) || (baselineMatched && !spokenName.includes(price.name))
    const specMissing = mode === 'area' && (length == null || width == null)
    const unitCents = baselineMatched ? price.unitCents : null
    let subtotalCents = null
    let area = null
    if (!specMissing && unitCents != null) {
      try {
        subtotalCents = lineCents({mode, length, width, qty, unitCents})
        if (mode === 'area') area = Number((length * width * qty).toFixed(4))
      } catch { subtotalCents = null }
    } else if (mode === 'area' && length && width) {
      area = Number((length * width * qty).toFixed(4))
    }

    const aiNote = typeof item.review_note === 'string' ? item.review_note.trim().slice(0, 140) : ''
    const reviewNote = !baselineMatched
      ? `${spokenName} 属基准价格表外定制项，严禁虚报单价，须人工核价${aiNote ? '（' + aiNote + '）' : ''}`
      : nonStandard
        ? `非标物料「${spokenName}」已由 AI 映射至基准 ${price.code}（${price.name} ${fmtYuan(price.unitCents)}）回溯核算，非标工艺差价须人工复核${aiNote ? '；' + aiNote : ''}`
        : (aiNote || `已按基准 ${price.code}（${price.name} ${fmtYuan(price.unitCents)}）回溯核算`)

    added.push({
      id: '',
      spoken_name: spokenName,
      name: spokenName,
      category: baselineMatched ? (nonStandard ? 'AI识别非标材质' : 'AI识别标准物料') : '表外待核价项',
      material: price?.code || null,
      baseline_code: price?.code || null,
      baseline_name: price?.name || null,
      baseline_matched: baselineMatched,
      non_standard: nonStandard,
      mode,
      length: mode === 'area' ? length : null,
      width: mode === 'area' ? width : null,
      qty,
      area,
      unitCents,
      stated_unit_cents: null,
      price_deviation_cents: 0,
      subtotalCents,
      spec_missing: specMissing,
      defaulted_spec: false,
      price_source: baselineMatched ? `baseline:${price.code}(ai-mapped)` : 'unlisted_need_quote',
      review_note: reviewNote
    })
  }
  if (!added.length) return local

  const mergedItems = [...local.mapped_items, ...added]
  const flags = new Set((local.risk_flags || []).filter(f => f !== 'unrecognized_spoken_input'))
  const evidence = [...(local.evidence || []).filter(e => !e.includes('未从口述文本中识别出'))]
  const addedNs = added.filter(i => i.non_standard)
  const addedUnlisted = added.filter(i => !i.baseline_matched)
  const addedMissingSpec = added.filter(i => i.spec_missing)
  if (addedNs.length) {
    flags.add('non_standard_material')
    evidence.push(`AI 解析补充 ${addedNs.length} 项非标材质（${addedNs.map(x => `${x.spoken_name}→${x.baseline_code}`).join('、')}），单价严格回溯基准表，工艺差价待人工复核`)
  }
  if (addedUnlisted.length) {
    flags.add('unlisted_baseline_item')
    evidence.push(`AI 解析识别 ${addedUnlisted.length} 项表外定制项（${addedUnlisted.map(x => x.spoken_name).join('、')}），严禁虚报单价，需人工核价`)
  }
  if (addedMissingSpec.length) flags.add('missing_dimensions')

  let computedTotal = local.audit_summary?.computed_total_cents ?? null
  if (!payload?.quote) {
    const priceable = mergedItems.filter(i => i.qty && i.subtotalCents != null)
    if (priceable.length) {
      try {
        const calc = totals(priceable.map(r => ({mode: r.mode, length: r.length, width: r.width, qty: r.qty, unitCents: r.unitCents})), base.quote.taxRate)
        computedTotal = calc.totalCents
      } catch { /* keep previous */ }
    }
  }
  const budgetCap = local.audit_summary?.budget_cents ?? null
  const overBudget = budgetCap != null && computedTotal != null && computedTotal > budgetCap
  if (overBudget) {
    flags.add('over_budget')
    evidence.push(`补充映射后按基准价复算含税 ${fmtYuan(computedTotal)}，超出预算 ${fmtYuan(budgetCap)} 达 ${fmtYuan(computedTotal - budgetCap)}`)
  }

  let decision = local.decision
  if (addedNs.length || addedUnlisted.length || addedMissingSpec.length) {
    if ((SEVERITY[decision] ?? 0) < SEVERITY.FIX_REQUIRED) decision = 'FIX_REQUIRED'
  } else if (overBudget && (SEVERITY[decision] ?? 0) < SEVERITY.OVER_BUDGET_WARN) {
    decision = 'OVER_BUDGET_WARN'
  } else if (local.risk_flags?.includes('unrecognized_spoken_input') && !overBudget) {
    decision = 'QUOTE_APPROVED'
  }

  const aiSummary = typeof ai.data.summary === 'string' && ai.data.summary.trim() ? ai.data.summary.trim() : ''
  return {
    ...local,
    decision,
    needs_human_review: decision !== 'QUOTE_APPROVED' ? true : local.needs_human_review,
    auto_executed: decision === 'QUOTE_APPROVED' ? true : local.auto_executed,
    verdict_label: addedUnlisted.length
      ? 'AI 审价：已动态识别表外定制物料，严禁虚报单价需人工核价'
      : addedNs.length
        ? 'AI 审价：已动态解析非标物料并回溯基准价，需复核工艺差价'
        : local.verdict_label,
    reasoning: aiSummary ? `${aiSummary}（${local.reasoning}）` : local.reasoning,
    evidence: dedupeStrings(evidence, 8),
    risk_flags: dedupeStrings([...flags], 8),
    mapped_items: mergedItems,
    audit_summary: {
      ...local.audit_summary,
      computed_total_cents: computedTotal,
      computed_uppercase: computedTotal != null ? rmbUpper(computedTotal) : local.audit_summary?.computed_uppercase ?? null,
      over_budget_cents: overBudget ? computedTotal - budgetCap : (local.audit_summary?.over_budget_cents ?? 0),
      mapped_count: mergedItems.length,
      non_standard_count: (local.audit_summary?.non_standard_count ?? 0) + addedNs.length,
      unlisted_count: (local.audit_summary?.unlisted_count ?? 0) + addedUnlisted.length
    }
  }
}

const pending=new WeakMap()
export async function judgeQuote({base,payload,store,env=process.env}){
  const key=requestKey(payload?.idempotencyKey)
  if(!key||!store)return judgeOnce({base,payload,store,env})
  const hash=digest(payload)
  const match=store.readAll().find(r=>r.requestKey===key)
  if(!pending.has(store))pending.set(store,new Map())
  const jobs=pending.get(store),running=jobs.get(key)
  if(match&&match.requestHash!==hash||running&&running.hash!==hash)throw conflict('同一操作编号下报价内容不一致')
  if(match)return {...match.replay,effective_decision:match.effective_decision,overridden:match.overridden,override:match.override,duplicate:true}
  if(running)return {...await running.job,duplicate:true}
  const job=judgeOnce({base,payload,store,env,key,hash})
  jobs.set(key,{hash,job})
  try{return await job}finally{jobs.delete(key)}
}

async function judgeOnce({base,payload,store,env,key,hash}){
  const started=Date.now()
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw TypeError('请提供 JSON 对象，包含 quote 报价单或 text 非标口述')
  }
  const hasQuote = Boolean(payload.quote && typeof payload.quote === 'object')
  const hasText = typeof payload.text === 'string' && payload.text.trim().length > 0
  if (!hasQuote && !hasText) {
    throw TypeError('请提供待审报价单 quote 或非标口述需求 text')
  }

  let local = evaluateLocalJudge(base, payload)
  const privateInput=!!payload.reference||payload.localOnly===true||hasText&&privateText(payload.text)
  if (hasText&&!hasQuote&&!privateInput&&!local.hard_override) {
    try {
      local = await enrichSpokenWithWorkAI(base, payload, local, env)
    } catch { /* keep local */ }
  }

  const safeAmountSummary = (cents) => {
    if (!Number.isFinite(cents)) return null
    const yuanVal = cents / 100
    if (Math.abs(yuanVal) >= 10000) return `${(yuanVal / 10000).toFixed(2)}万元`
    return `${Math.round(yuanVal)}元`
  }

  // Only sanitized, non-redline structured summaries may be sent over SAIG_AI_SOCKET
  // 业务网关仅见当前核查的分类计数。禁止发送清单、客户名、原始口述、单价、金额与差异原文。
  const remoteInput={
    local_decision:local.decision,local_risk_flags:local.risk_flags,
    audit_summary:{issue_count:local.audit_summary?.issue_count??0,
      mapped_count:local.audit_summary?.mapped_count??0,non_standard_count:local.audit_summary?.non_standard_count??0,
      unlisted_count:local.audit_summary?.unlisted_count??0},
    price_sources:local.mapped_items.map(i=>({baseline_matched:i.baseline_matched,non_standard:i.non_standard,mode:i.mode}))
  }
  const remaining=1300-(Date.now()-started)
  const aiResult = await judgeWithAI({
    orderId: '27',
    scenario: hasQuote?'核对报价差异分类并给出复核顺序':'物料清单映射基准价与报价自动审价裁决',
    input: remoteInput,
    context: {
      event: base.event,
      baseline_tax_rate: base.quote.taxRate,
      baseline_total_summary: safeAmountSummary(base.quote.totalCents),
      allowed_decisions: ['QUOTE_APPROVED', 'OVER_BUDGET_WARN', 'FIX_REQUIRED', 'REDLINE_BLOCKED'],
      strict_rule: '模型只能收紧不能放宽本地数学错漏、超预算或红线判定；单价严禁虚报，必须回溯基准表。'
    },
    fallbackJudge: () => local,
    skipRemote: local.hard_override===true||privateInput||remaining<90,timeoutMs:Math.max(1,remaining),
    env
  })

  const final = local.hard_override ? local : tightenWithRemote(local, aiResult)
  const id = 'jdg_' + randomUUID().slice(0, 12)
  const createdAt = new Date().toISOString()

  const response = {
    ok: true,
    id,
    decision: final.decision,
    verdict_label: final.verdict_label,
    confidence: final.confidence,
    reasoning: final.reasoning,
    evidence: final.evidence,
    risk_flags: final.risk_flags,
    suggested_action: final.suggested_action,
    mapped_items: final.mapped_items,
    repaired_snapshot: final.repaired_snapshot,
    auto_executed: final.auto_executed,
    needs_human_review: final.needs_human_review,
    model_source: local.hard_override ? 'local-reasoning-engine' : aiResult.model_source,
    latency_ms: aiResult.latency_ms,
    audit_summary: local.audit_summary,
    created_at: createdAt
  }

  // Persist sanitized audit trail atomically; NEVER persist raw sensitive redline text
  if (store) {
    const persisted = {
      id,quoteHash:proof(base,payload),requestKey:key,requestHash:hash,replay:key?response:undefined,
      created_at: createdAt,
      scenario: local.hard_override
        ? '红线安全拦截（原文已脱敏丢弃）'
        : String(payload.scenario || (hasQuote && hasText ? '报价单+口述综合审价' : hasQuote ? '报价单自动审价' : '非标口述基准映射审价')).slice(0, 80),
      input_summary: local.hard_override
        ? '[REDACTED: 命中安全/隐私红线，原文未落盘]'
        : {
            has_quote: hasQuote,
            has_text: hasText,
            row_count: hasQuote ? (payload.quote.rows || payload.quote.items || payload.quote.spots || []).length : 0,
            mapped_count: final.mapped_items.length,
            computed_total_cents: local.audit_summary.computed_total_cents,
            budget_cents: local.audit_summary.budget_cents
          },
      ai_decision: final.decision,
      effective_decision: final.decision,
      verdict_label: final.verdict_label,
      confidence: final.confidence,
      reasoning: final.reasoning,
      evidence: final.evidence,
      risk_flags: final.risk_flags,
      auto_executed: final.auto_executed,
      needs_human_review: final.needs_human_review,
      model_source: response.model_source,
      latency_ms: response.latency_ms,
      overridden: false,
      override: null,
      overrides: []
    }
    store.append(persisted)
  }

  return response
}

export function overrideJudgement({store, payload}) {
  if (!store) throw Error('审计存储未初始化')
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw TypeError('请提交有效的覆写 JSON')
  }
  const id = String(payload.id || payload.judgement_id || '').trim()
  if (!id) throw TypeError('请提供待覆写的裁决编号 id')

  const overrideDecision = String(payload.override_decision || payload.decision || '').trim()
  if (!ALLOWED_OVERRIDE_DECISIONS.has(overrideDecision)) {
    throw TypeError('无效的覆写结论码，允许 QUOTE_APPROVED / FIX_REQUIRED / OVER_BUDGET_WARN / REDLINE_BLOCKED / HUMAN_APPROVED / HUMAN_REJECTED')
  }

  const reason = String(payload.reason || '').trim()
  if (!reason || reason.length > 500) {
    throw TypeError('请填写 1 到 500 字的人工覆写原因')
  }

  const original=store.readAll().find(r=>r.id===id)
  if(!original)throw conflict('未找到本次核对记录',404)
  if(original.ai_decision==='REDLINE_BLOCKED'||original.effective_decision==='REDLINE_BLOCKED')throw conflict('隐私保护拦截不能改为通过',403)
  const operator=String(payload.operator||'').trim().slice(0,40)
  if(!operator)throw TypeError('请填写实际复核人姓名')

  // Guard override reason against leaking phone numbers, ID cards, or historical client pricing
  const redline = detectRedline({reason, operator})
  if (redline.blocked) {
    throw TypeError('人工覆写原因严禁包含历史客户底价、手机号或身份证号等敏感隐私信息')
  }

  const entry = {
    override_decision: overrideDecision,
    reason,
    operator,
    overridden_at: new Date().toISOString()
  }

  const updated = store.updateById(id, rec => ({
    ...rec,
    overridden: true,
    effective_decision: overrideDecision,
    override: entry,
    overrides: [...(rec.overrides || []), entry]
  }))

  if (!updated) {
    const err = Error('未找到对应的 AI 裁决记录：' + id)
    err.status = 404
    throw err
  }

  return {
    ok: true,
    id: updated.id,
    ai_decision: updated.ai_decision,
    effective_decision: updated.effective_decision,
    overridden: true,
    override: entry,
    record: publicJudgement(updated)
  }
}

function publicJudgement({replay,requestKey,requestHash,quoteHash,...record}){return record}
export function listJudgements({store, limit = 20}) {
  if (!store) return {ok: true, total: 0, items: []}
  const {total, items} = store.list(limit)
  return {ok: true, total, items:items.map(publicJudgement)}
}
