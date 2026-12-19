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
import {audit, modes, snapshot, validateShape} from './audit.mjs'
import {areaText, toCents} from './calc.mjs'
import {detectRedline} from './judge.mjs'
import {proof,digest,requestKey} from './quote-proof.mjs'

const DEFAULT_CLIENT_QUOTES_FILE = fileURLToPath(new URL('../data/client-quotes.json', import.meta.url))
const MAX_CLIENT_QUOTES = 100

function httpError(status, message) {
  const err = new Error(message)
  err.status = status
  return err
}

function cleanText(val, max = 120) {
  return String(val ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max)
}

/** 严格白名单脱敏：绝对剔除基准底价、内部错漏日志、审计差异与人工覆写留痕 */
export function sanitizeClientQuote(record) {
  if (!record || typeof record !== 'object') return null
  const rows = Array.isArray(record.rows) ? record.rows.map(r => ({
    id: String(r.id || ''),
    name: String(r.name || ''),
    materialName: String(r.materialName || ''),
    mode: r.mode === 'count' ? 'count' : 'area',
    modeLabel: r.mode === 'count' ? '数量' : '面积',
    length: r.mode === 'area' && r.length != null ? Number(r.length) : null,
    width: r.mode === 'area' && r.width != null ? Number(r.width) : null,
    qty: Number(r.qty),
    areaText: r.mode === 'area' ? (r.areaText != null ? String(r.areaText) : null) : null,
    unitCents: Number(r.unitCents),
    subtotalCents: Number(r.subtotalCents)
  })) : []

  const resp = record.clientResponse && typeof record.clientResponse === 'object' ? {
    action: record.clientResponse.action === 'negotiate' ? 'negotiate' : 'confirm',
    clientName: String(record.clientResponse.clientName || '未留姓名'),
    note: String(record.clientResponse.note || ''),
    expectedTotalCents: Number.isSafeInteger(record.clientResponse.expectedTotalCents)
      ? record.clientResponse.expectedTotalCents
      : null,
    updatedAt: String(record.clientResponse.updatedAt || '')
  } : null

  return {
    id: String(record.id || ''),
    quoteNo: String(record.quoteNo || 'FN-2026-027'),
    projectTitle: String(record.projectTitle || '江城造物节'),
    issuedAt: String(record.issuedAt || ''),
    validDays: Number.isFinite(Number(record.validDays)) ? Number(record.validDays) : 15,
    taxRate: Number(record.taxRate),
    rows,
    subtotalCents: Number(record.subtotalCents),
    taxCents: Number(record.taxCents),
    totalCents: Number(record.totalCents),
    uppercase: String(record.uppercase || ''),
    status: ['confirmed', 'negotiating'].includes(record.status) ? record.status : 'pending',
    clientResponse: resp,
    updatedAt: String(record.updatedAt || record.issuedAt || '')
  }
}

export function createClientQuoteStore({clientQuotesFile, env = process.env} = {}) {
  const file = clientQuotesFile || env.SAIG_CLIENT_QUOTES_FILE || DEFAULT_CLIENT_QUOTES_FILE

  function readStored() {
    try {
      const raw = readFileSync(file, 'utf8')
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed?.items)) throw Error()
      return parsed.items
    } catch(e) {
      if(e.code==='ENOENT')return []
      throw httpError(409,'无法读取报价档案，请先检查存储文件')
    }
  }
  const readAll=()=>readStored().map(sanitizeClientQuote).filter(Boolean)
  function prior(key,hash){
    if(!key)return null
    const old=readStored().find(item=>item.requestKey===key)
    if(old&&old.requestHash!==hash)throw httpError(409,'报价内容已经变动，请重新核对')
    return sanitizeClientQuote(old)
  }
  function matches(id,hash){
    return !!hash&&readStored().some(r=>r.id===id&&r.quoteHash===hash)
  }

  function writeAll(items) {
    mkdirSync(dirname(file), {recursive: true})
    const safeItems = items.filter(Boolean).map(r=>({...sanitizeClientQuote(r),requestKey:r.requestKey,requestHash:r.requestHash,quoteHash:r.quoteHash}))
    const payload = JSON.stringify({version: 1, items: safeItems}, null, 2) + '\n'
    const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`
    try {
      writeFileSync(tmp, payload, {mode: 0o600})
      try {
        const fd = openSync(tmp, 'r')
        try {
          fsyncSync(fd)
        } finally {
          closeSync(fd)
        }
      } catch {
        // 某些虚拟文件系统不支持 fsync，忽略即可
      }
      renameSync(tmp, file)
    } catch (err) {
      try {unlinkSync(tmp)} catch {}
      throw err
    }
    return safeItems
  }

  function list(limit = 20) {
    const n = Math.max(1, Math.min(100, Number(limit) || 20))
    const all = readAll()
    return {items: all.slice(0, n), total: all.length}
  }

  function getById(id) {
    const key = cleanText(id, 48)
    if (!key) return null
    return readAll().find(x => x.id === key) || null
  }

  function getLatest() {
    return readAll()[0] || null
  }

  function saveNew(record,internal={}) {
    const sanitized = sanitizeClientQuote(record)
    const current = readStored().filter(x => x.id !== sanitized.id)
    current.unshift({...sanitized,...internal})
    writeAll(current)
    return sanitized
  }

  function updateById(id, updater) {
    const key = cleanText(id, 48)
    const all = readStored()
    const idx = all.findIndex(x => x.id === key)
    if (idx < 0) return null
    const updated = sanitizeClientQuote(updater(all[idx]))
    all[idx] = {...all[idx],...updated}
    writeAll(all)
    return updated
  }

  return {file, readAll, list, getById, getLatest, saveNew, updateById,prior,matches}
}

/** 创建脱敏对外正式报价单（仅核对通过或经人工核准且无红线时放行） */
export function publishClientQuote({base, payload, store, judgeStore, required=false} = {}) {
  if (!payload || typeof payload !== 'object') throw httpError(400, '请提交有效的报价单生成请求')
  const rawQuote = payload.quote || payload
  const projectTitle = cleanText(payload.projectTitle || base?.event || '江城造物节', 60) || '江城造物节'

  // 1) 红线硬拦截：绝对禁止外传真实客户底价、历史报价原件或个人手机号/身份证
  const redline = detectRedline({projectTitle, quote: rawQuote,prices:base.prices})
  if (redline.blocked) {
    throw httpError(403, redline.evidence[0] || '命中安全红线，禁止生成对外报价单')
  }

  try {
    validateShape(rawQuote)
  } catch (e) {
    throw httpError(400, e.message || '报价单格式无效')
  }
  if (!rawQuote.rows.length) {
    throw httpError(400, '报价明细为空，无法生成对外正式报价单')
  }

  const auditRes = audit(base, rawQuote)
  if (!auditRes.computed) {
    throw httpError(400, '报价单存在无效数值，暂不能生成对外正式报价单')
  }

  // 既有签发可重试取回原单，但不再次签发。红线、算术错漏不接受人工放宽。
  const quoteHash=proof(base,{...payload,quote:rawQuote})
  const key=requestKey(payload.idempotencyKey),hash=digest([quoteHash,projectTitle,payload.judgementId||''])
  const prior=store.prior(key,hash)
  if(prior)return {ok:true,quote:prior,duplicate:true}
  const judgementId=cleanText(payload.judgementId,64)
  const latest=judgeStore?.readAll().find(r=>r.quoteHash===quoteHash)
  if(judgementId&&(!latest||latest.id!==judgementId))throw httpError(409,'报价或审批依据已经改变，请重新核对当前版本')
  if(latest&&[latest.ai_decision,latest.effective_decision].includes('REDLINE_BLOCKED'))throw httpError(403,'本版触发隐私保护，禁止对外出单')
  const reviewed=!!(latest?.overridden&&latest.override?.operator&&latest.override?.reason&&
    ['QUOTE_APPROVED','HUMAN_APPROVED'].includes(latest.effective_decision))
  if(!auditRes.ok)throw httpError(400,'请先核对并处理明细、税额和大写差异，再生成正式报价')
  if(latest?.effective_decision==='HUMAN_REJECTED')throw httpError(409,'本版已被退回，请重新核对')
  const cap=payload.budget!=null?toCents(String(payload.budget)):null
  if((required||cap!=null&&auditRes.computed.totalCents>cap||latest&&latest.effective_decision!=='QUOTE_APPROVED')&&!reviewed)
    throw httpError(409,'请由核价人员复核本版明细和预算并签名同意后再出单')

  // 3) 仅抽取对外正式报价单所需白名单字段，绝不写入底价/差异/覆写留痕
  const snap = snapshot(base, rawQuote)
  const priceMap = new Map((base.prices || []).map(p => [p.code, p.name]))
  const rows = snap.rows.map((r, idx) => {
    const mode = r.mode === 'count' ? 'count' : 'area'
    const materialName = cleanText(priceMap.get(r.material) || r.material || '标准物料', 40)
    let computedArea = null
    if (mode === 'area') {
      try {
        computedArea = r.area != null && r.area !== '' ? String(r.area) : areaText(r)
      } catch {
        computedArea = auditRes.areas?.[idx] ?? null
      }
    }
    return {
      id: cleanText(r.id, 24),
      name: cleanText(r.name, 60),
      materialName,
      mode,
      modeLabel: modes[mode] || '面积',
      length: mode === 'area' && r.length != null ? Number(r.length) : null,
      width: mode === 'area' && r.width != null ? Number(r.width) : null,
      qty: Number(r.qty),
      areaText: computedArea,
      unitCents: Number(r.unitCents),
      subtotalCents: Number(r.subtotalCents)
    }
  })

  const now = new Date()
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, '')
  const id = `CQ-${stamp}-${randomUUID().replaceAll('-','').toUpperCase()}`
  const quoteNo = `FN-${stamp}-${id.slice(-10)}`

  const record = store.saveNew({
    id,
    quoteNo,
    projectTitle,
    issuedAt: now.toISOString(),
    validDays: 15,
    taxRate: Number(snap.taxRate),
    rows,
    subtotalCents: Number(snap.subtotalCents),
    taxCents: Number(snap.taxCents),
    totalCents: Number(snap.totalCents),
    uppercase: String(snap.uppercase || ''),
    status: 'pending',
    clientResponse: null,
    updatedAt: now.toISOString()
  },{quoteHash,requestKey:key,requestHash:hash})

  return {ok: true, quote: record}
}

/** 客户在线确认签认或提交议价诉求 */
export function respondClientQuote({store, id, payload} = {}) {
  if (!payload || typeof payload !== 'object') throw httpError(400, '请提交有效的确认或议价请求')
  const action = cleanText(payload.action, 24)
  if (!['confirm', 'negotiate'].includes(action)) {
    throw httpError(400, '请选择签认或议价')
  }

  const clientName = cleanText(payload.clientName, 40)
  if(!clientName)throw httpError(400,'请填写本次核对人的姓名')
  const note = cleanText(payload.note, 300)

  // 防止客户或演示输入手机号/身份证/敏感词落盘
  const redline = detectRedline({clientName, note})
  if (redline.blocked) {
    throw httpError(403, redline.evidence[0] || '输入包含敏感隐私或受限内容，已拦截')
  }

  let expectedTotalCents = null
  if (payload.expectedTotalCents != null && payload.expectedTotalCents !== '') {
    const c = Number(payload.expectedTotalCents)
    if (!Number.isSafeInteger(c) || c <= 0) throw httpError(400, '期望含税总价须为大于 0 的整数分')
    expectedTotalCents = c
  } else if (payload.expectedTotalYuan != null && String(payload.expectedTotalYuan).trim() !== '') {
    try {
      const c = toCents(String(payload.expectedTotalYuan).trim())
      if (!Number.isSafeInteger(c) || c <= 0) throw Error('invalid')
      expectedTotalCents = c
    } catch {
      throw httpError(400, '期望含税总价（元）格式有误，请输入正数金额')
    }
  }

  if (action === 'negotiate' && !note && expectedTotalCents == null) {
    throw httpError(400, '提交议价诉求时，请填写议价说明或期望含税总价')
  }

  const updated = store.updateById(id, existing => {
    if(existing.status==='confirmed'){
      if(action==='confirm'&&existing.clientResponse?.clientName===clientName)return existing
      throw httpError(409,'此版已经签认，修改请联系商务重新出单')
    }
    if(Date.now()>Date.parse(existing.issuedAt)+existing.validDays*86400000)throw httpError(409,'报价已过有效期，请联系商务重新出单')
    if(action==='negotiate'&&existing.clientResponse?.action===action&&existing.clientResponse.clientName===clientName&&
       existing.clientResponse.note===note&&existing.clientResponse.expectedTotalCents===expectedTotalCents)return existing
    const now = new Date().toISOString()
    return {
      ...existing,
      status: action === 'confirm' ? 'confirmed' : 'negotiating',
      clientResponse: {
        action,
        clientName,
        note,
        expectedTotalCents,
        updatedAt: now
      },
      updatedAt: now
    }
  })

  if (!updated) throw httpError(404, '未找到对应的对外正式报价单')
  return {ok: true, quote: updated}
}
