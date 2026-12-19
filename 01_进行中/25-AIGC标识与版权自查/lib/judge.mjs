import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { inspect, classifyArtwork, completeRecord, scanCopyrightRedlines } from './image.mjs'
import { judgeWithAI } from './ai-judge-client.mjs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
export const DEFAULT_JUDGE_AUDIT_PATH = path.resolve(__dirname, '../data/judge-audit.json')
const SAMPLES_DIR = path.resolve(__dirname, '../samples')

export const DECISIONS = {
  ORIGINAL_VERIFIED: {
    rank: 1,
    category: 'ORIGINAL_NON_AI',
    risk_level: 'LOW',
    label: '未检出明确的生成信号，请核对来源'
  },
  COMPLIANT_PASS: {
    rank: 1,
    category: 'PASS',
    risk_level: 'LOW',
    label: '已检出画面角标与隐式标识，使用许可另核'
  },
  LABEL_REQUIRED: {
    rank: 2,
    category: 'NEED_LABEL',
    risk_level: 'MEDIUM',
    label: 'AI 裁决：识别为 AI 作品但缺少合规标识，须补标后发布'
  },
  HIGH_RISK_BLOCKED: {
    rank: 3,
    category: 'REDLINE_BLOCKED',
    risk_level: 'CRITICAL',
    label: 'AI 裁决：触发版权高危或禁用素材红线，已硬拦截禁止发布'
  }
}

export const VALID_DECISIONS = Object.keys(DECISIONS)

function cleanText(s, maxLen = 300) {
  return typeof s === 'string'
    ? s.replace(/[\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen)
    : ''
}

// Only the server can attach a saved inspection. JSON from a client cannot supply this key.
const savedInspection = Symbol('savedInspection')
export function registeredInput(row) {
  const { id: recordId, name, type, source, license, declaration } = row
  return { recordId, name, type, source, license, declaration, [savedInspection]: row }
}

function buildInfoFromPayload(input = {}) {
  const meta = {
    name: cleanText(input.name || input.filename || input.sampleName || '', 180),
    type: cleanText(input.type || '', 60),
    source: cleanText(input.source || '', 180),
    license: cleanText(input.license || '', 120),
    declaration: cleanText(input.declaration || input.notes || input.description || '', 400),
    explicit_disclosure: Boolean(input.explicit_disclosure)
  }

  if (input[savedInspection]) return { info: input[savedInspection], meta, inspected: true }

  // Case 1: Base64 image provided -> real byte-level inspection
  if (typeof input.image === 'string' && input.image.trim()) {
    const buf = Buffer.from(input.image, 'base64')
    if (!buf.length || buf.length > 24 * 1024 * 1024) {
      throw Object.assign(new Error('图片数据为空或超过 24 MB 限制'), { statusCode: 400 })
    }
    const inspected = inspect(buf, input.preview || null, false, meta)
    return { info: inspected, meta, inspected: true }
  }

  // Case 2: Sample filename provided -> inspect real sample file safely
  if (typeof input.sampleName === 'string' && input.sampleName.trim()) {
    const base = path.basename(input.sampleName.trim())
    const full = path.resolve(SAMPLES_DIR, base)
    if (!full.startsWith(SAMPLES_DIR + path.sep) || !fs.existsSync(full)) {
      throw Object.assign(new Error('样例文件不存在'), { statusCode: 404 })
    }
    const buf = fs.readFileSync(full)
    if (!meta.name) meta.name = base
    const inspected = inspect(buf, null, false, meta)
    return { info: inspected, meta, inspected: true }
  }

  // Case 3: Pre-scanned result or metadata/declaration object
  const scan = input.scan && typeof input.scan === 'object' ? input.scan : input
  const rawMetaObj = input.metadata && typeof input.metadata === 'object' ? input.metadata : null
  const extraMetaTexts = []
  if (typeof input.metadata === 'string' && input.metadata.trim()) {
    extraMetaTexts.push(cleanText(input.metadata, 400))
  } else if (rawMetaObj) {
    extraMetaTexts.push(cleanText(JSON.stringify(rawMetaObj), 500))
  }
  if (Array.isArray(scan.metadata_texts)) {
    for (const t of scan.metadata_texts) extraMetaTexts.push(cleanText(String(t), 300))
  }

  const record = scan.record && typeof scan.record === 'object'
    ? scan.record
    : (rawMetaObj && (rawMetaObj.Label !== undefined || rawMetaObj.ContentProducer !== undefined) ? rawMetaObj : null)

  const sources = Array.isArray(scan.sources) ? scan.sources.map(String) : []
  const implicitFromMeta = Boolean(
    scan.implicit === true ||
    record?.Label !== undefined ||
    sources.some((s) => /AIGC|IPTC|C2PA|AI-Generator/i.test(s)) ||
    extraMetaTexts.some((t) => /trainedAlgorithmicMedia|c2pa\.ai|stable\s*diffusion|comfyui|midjourney|dall[·\- ]?e|aigc/i.test(t) && !/非\s*AI|non[-\s]?ai/i.test(t))
  )
  const visibleVal = typeof scan.visible === 'boolean' ? scan.visible : (scan.visible === null ? null : false)
  const completeVal = completeRecord(record)

  const aiSignals = Array.isArray(scan.ai_signals) ? scan.ai_signals.map(String) : []
  if (implicitFromMeta && aiSignals.length === 0) {
    aiSignals.push(sources.length ? `隐式标识检出（${sources.join('、')}）` : '检出 AIGC 隐式元数据')
  }
  const nonAiSignals = Array.isArray(scan.non_ai_signals) ? scan.non_ai_signals.map(String) : []
  for (const t of extraMetaTexts) {
    if (/\b(?:canon|nikon|sony|fujifilm|leica|iphone|exposuretime|fnumber)\b/i.test(t)) {
      nonAiSignals.push('相机拍摄 EXIF 元数据特征')
    }
    if (/\b(?:photoshop|procreate|krita|clip\s+studio|illustrator|figma|inkscape)\b/i.test(t) && !/firefly|ai/i.test(t)) {
      nonAiSignals.push('专业手绘/矢量软件元数据特征')
    }
  }

  const baseInfo = {
    format: cleanText(scan.format || (meta.name.toLowerCase().endsWith('.svg') ? 'SVG' : meta.name.toLowerCase().endsWith('.jpg') || meta.name.toLowerCase().endsWith('.jpeg') ? 'JPEG' : 'PNG'), 16) || 'UNKNOWN',
    width: Number(scan.width) || 0,
    height: Number(scan.height) || 0,
    visible: visibleVal,
    implicit: implicitFromMeta,
    complete: completeVal,
    protected: Boolean(scan.protected || implicitFromMeta || sources.length > 0),
    box: scan.box || null,
    record,
    sources,
    ai_signals: [...new Set(aiSignals)],
    non_ai_signals: [...new Set(nonAiSignals)],
    metadata_texts: extraMetaTexts
  }

  const classification = classifyArtwork(baseInfo, meta)
  return {
    info: { ...baseInfo, classification, compliance_conclusion: classification.label },
    meta,
    inspected: false
  }
}

export function runLocalSingleJudge(input = {}) {
  const { info, meta, inspected } = buildInfoFromPayload(input)
  const cls = info.classification || classifyArtwork(info, meta)
  const decision = cls.code
  const protectedBytes = Boolean(info.protected)
  const evidence = inspected ? [] : ['仅依据自报信息初筛，尚未查验原件']

  if (meta.name) evidence.push(`作品文件：${meta.name}（${info.format}${info.width && info.height ? ` ${info.width}×${info.height}` : ''}）`)
  if (info.visible === true) {
    evidence.push(`显式角标：已检出（${info.box?.side || '角落'}${info.box?.text ? ` · ${info.box.text}` : ''}）`)
  } else if (info.visible === false) {
    evidence.push('显式角标：未检出')
  } else {
    evidence.push('显式角标：待人工复核')
  }
  if (info.implicit) {
    evidence.push(`隐式元数据：已检出（${info.sources?.join('、') || 'AIGC 元数据'}${info.complete ? ' · 国标7字段完整' : ''}）`)
  } else {
    evidence.push('隐式元数据：未检出 AIGC/生成器指纹')
  }
  if (meta.source || meta.license) {
    evidence.push(`来源与许可声明：${meta.source || '未填'} / ${meta.license || '未填'}`)
  }

  let verdict_label = DECISIONS[decision].label
  let confidence = 0.92
  let reasoning = ''
  let suggested_action = ''
  let auto_executed = true
  let needs_human_review = false
  let hard_override = false
  const risk_flags = [...(cls.risk_flags || [])]
  if (protectedBytes && !risk_flags.includes('protected_original_bytes')) {
    risk_flags.push('protected_original_bytes')
  }

  if (decision === 'HIGH_RISK_BLOCKED') {
    confidence = 0.98
    hard_override = true
    needs_human_review = true
    const detailStr = (cls.copyright_details || []).join('；') || '命中版权高危红线'
    for (const d of cls.copyright_details || []) evidence.push(`版权红线：${d}`)
    verdict_label = 'AI 裁决：触发版权高危/禁用素材红线，已硬拦截禁止发布'
    reasoning = `${detailStr}。依据赛题红线（严禁使用明星或未授权他人肖像、严禁抄袭受保护商标/未授权商业图库、严禁去除他人标识），已执行硬拦截并留痕审计。`
    suggested_action = '立即停止使用该素材并替换为自有原创、已获正式授权或公有领域素材；严禁对他人作品执行去标操作。'
  } else if (decision === 'ORIGINAL_VERIFIED') {
    needs_human_review = true
    for (const signal of (cls.non_ai_signals || []).slice(0, 2)) evidence.push('来源线索：' + signal)
    reasoning = '当前材料没有明确的生成信号。仅凭没有检出标识，无法证明原创、实拍或授权状态。'
    suggested_action = '保留底稿、拍摄记录及授权凭据。若使用过生成工具，请补充声明并复核双标。'
  } else if (decision === 'COMPLIANT_PASS') {
    needs_human_review = !info.complete
    if (!info.complete) verdict_label = '已检出第三方标识，七字段待复核'
    reasoning = info.complete
      ? '已检出画面角标，文件内标识包含七个字段。检测结果不证明权属或授权范围。'
      : '已检出画面角标与第三方隐式标识，未确认七个字段完整。'
    suggested_action = '保留原始字节，禁止覆写已有标识。核对来源、许可范围和有效期后再使用。'
  } else {
    // LABEL_REQUIRED
    const bothMissing = !info.implicit && info.visible !== true
    const onlyVisible = info.visible === true && !info.implicit
    const onlyImplicit = info.implicit && info.visible !== true
    confidence = bothMissing ? 0.94 : 0.93
    needs_human_review = bothMissing || info.visible === null
    if (info.implicit && info.visible === true && !info.complete) {
      verdict_label = '隐式标识字段不完整'
      reasoning = '已检出角标，但文件内标识缺少字段或关键值为空。'
      suggested_action = '请向原生成方索取字段完整的版本，禁止覆盖现有标识。'
    } else if (onlyVisible) {
      verdict_label = 'AI 裁决：仅检出显式角标、缺隐式元数据，须无损补写隐式标识'
      reasoning = '画面已检出显式 AI 角标，但文件元数据中未检出隐式 AIGC 标识，不满足《人工智能生成合成内容标识办法》显隐双标要求，定级为中风险待补标。'
      suggested_action = protectedBytes
        ? '检测到已有 Producer 保护标记，禁止覆盖原文件；请在合规发布链路补全元数据备案。'
        : '确认自有版权后，可使用本工具无损插入国标 TC260 隐式元数据块（仅新增块，原像素字节零篡改）。'
    } else if (onlyImplicit) {
      verdict_label = 'AI 裁决：仅检出隐式标识、缺显式角标，须补充显式标识提示'
      reasoning = `文件已检出隐式 AI 元数据（${info.sources?.join('、') || 'AI 生成器指纹'}），但画面未检出显式 AI 角标，定级为中风险待补标；同时严格保护原有隐式字节不被覆盖。`
      suggested_action = '保留原有隐式标识与原文件字节不动，在画面边角补充清晰可见的“AI生成”显式角标或发布周边显式提示后方可发布。'
    } else {
      verdict_label = 'AI 裁决：声明为 AI 生成但显隐标识双缺，高风险须先补双标'
      reasoning = '作品来源/声明指向 AI 生成或辅助合成，但既未检出画面显式角标也未检出文件隐式 AIGC 元数据，不符合法规发布要求，定级为高风险待补标。'
      suggested_action = '先使用本工具无损补写国标七字段隐式元数据，并在画面边角添加显式 AI 标识后重新自查放行。'
    }
  }

  const pending = value => !value || /待确认|未知|未填|不详|待核|unknown|pending/i.test(value)
  if (!inspected) risk_flags.push('unverified_scan')
  if (pending(meta.source)) risk_flags.push('source_pending')
  if (pending(meta.license)) risk_flags.push('license_pending')
  if (info.visible === null) {
    risk_flags.push('visibility_pending')
    if (!hard_override) {
      verdict_label = '画面角标待人工复核'
      reasoning = '当前画面无法可靠识别角标，请核对原件。'
      suggested_action = '核对渲染后的角标位置和可读性，并保留现有标识。'
    }
  }
  if (risk_flags.some(flag => flag !== 'protected_original_bytes')) needs_human_review = true
  if (!inspected && !hard_override) verdict_label = '自报初筛，待原件复核'
  if (needs_human_review && !hard_override) auto_executed = false

  return {
    decision,
    category: DECISIONS[decision].category,
    verdict_label,
    confidence: Number(confidence.toFixed(2)),
    reasoning,
    evidence: evidence.slice(0, 6),
    risk_level: cls.risk_level,
    risk_flags: [...new Set(risk_flags)].slice(0, 6),
    suggested_action,
    auto_executed,
    needs_human_review,
    hard_override,
    protected_bytes: protectedBytes,
    inspection: {
      ...(input[savedInspection] ? { recordId: info.id, sha256: info.sha256 } : {}),
      name: meta.name || '未命名作品',
      format: info.format,
      width: info.width,
      height: info.height,
      visible: info.visible,
      implicit: info.implicit,
      complete: info.complete,
      protected: protectedBytes,
      box: info.box || null,
      sources: info.sources || [],
      ai_signals: cls.ai_signals || [],
      non_ai_signals: cls.non_ai_signals || [],
      conclusion: info.conclusion || cls.label
    }
  }
}

export function runLocalJudge(input = {}) {
  // Batch mode: evaluate array of items and aggregate compliance verdict
  if (Array.isArray(input.items) && input.items.length > 0) {
    const results = input.items.map((item, idx) => {
      const r = runLocalSingleJudge(item)
      return {
        index: idx,
        ...(r.inspection.recordId ? { recordId: r.inspection.recordId, sha256: r.inspection.sha256 } : {}),
        name: item.name || item.filename || item.sampleName || `作品-${idx + 1}`,
        decision: r.decision,
        category: r.category,
        risk_level: r.risk_level,
        confidence: r.confidence,
        verdict_label: r.verdict_label,
        risk_flags: r.risk_flags,
        visible: r.inspection.visible,
        implicit: r.inspection.implicit,
        needs_human_review: r.needs_human_review,
        protected_bytes: r.protected_bytes
      }
    })
    const counts = {
      COMPLIANT_PASS: 0,
      ORIGINAL_VERIFIED: 0,
      LABEL_REQUIRED: 0,
      HIGH_RISK_BLOCKED: 0
    }
    for (const r of results) counts[r.decision] = (counts[r.decision] || 0) + 1

    let overallDecision = 'COMPLIANT_PASS'
    let risk_level = 'LOW'
    if (counts.HIGH_RISK_BLOCKED > 0) {
      overallDecision = 'HIGH_RISK_BLOCKED'
      risk_level = 'CRITICAL'
    } else if (counts.LABEL_REQUIRED > 0) {
      overallDecision = 'LABEL_REQUIRED'
      risk_level = results.some((r) => r.risk_level === 'HIGH') ? 'HIGH' : 'MEDIUM'
    } else if (counts.COMPLIANT_PASS === 0 && counts.ORIGINAL_VERIFIED > 0) {
      overallDecision = 'ORIGINAL_VERIFIED'
      risk_level = 'LOW'
    }

    const allFlags = [...new Set(results.flatMap((r) => r.risk_flags))].slice(0, 6)
    const total = results.length
    const needsReview = results.some(r => r.needs_human_review)
    const verdict_label =
      overallDecision === 'HIGH_RISK_BLOCKED'
        ? `批量裁决（${total} 件）：拦截 ${counts.HIGH_RISK_BLOCKED} 件版权高危素材`
        : overallDecision === 'LABEL_REQUIRED'
          ? `批量裁决（${total} 件）：${counts.LABEL_REQUIRED} 件 AI 作品待补标，${counts.COMPLIANT_PASS + counts.ORIGINAL_VERIFIED} 件仍须核对来源`
          : `批量裁决（${total} 件）：已完成初筛（双标 AI ${counts.COMPLIANT_PASS} 件 / 原创非 AI ${counts.ORIGINAL_VERIFIED} 件）`

    return {
      decision: overallDecision,
      category: DECISIONS[overallDecision].category,
      verdict_label,
      confidence: 0.95,
      reasoning: `已完成 ${total} 件作品逐项显隐标识与版权风险核查：双标 AI ${counts.COMPLIANT_PASS} 件、未检出明确信号 ${counts.ORIGINAL_VERIFIED} 件、待补标 AI ${counts.LABEL_REQUIRED} 件、版权高危拦截 ${counts.HIGH_RISK_BLOCKED} 件。`,
      evidence: [
        `双标 AI：${counts.COMPLIANT_PASS} 件`,
        `未检出明确信号：${counts.ORIGINAL_VERIFIED} 件`,
        `AI 缺标/单标待补标：${counts.LABEL_REQUIRED} 件`,
        `版权高危/禁用素材拦截：${counts.HIGH_RISK_BLOCKED} 件`
      ],
      risk_level,
      risk_flags: allFlags,
      suggested_action:
        counts.HIGH_RISK_BLOCKED > 0
          ? '先剔除版权高危拦截项，再对缺标 AI 作品按需无损补标；保留原件，逐项核对来源。'
          : counts.LABEL_REQUIRED > 0
            ? '仅对标注为待补标的 AI 作品补齐缺失的显式/隐式标识，已标作品与原创非 AI 作品保持原字节不动。'
            : '逐项核对来源声明与许可范围，保留原件和登记记录。',
      auto_executed: !needsReview,
      needs_human_review: needsReview,
      hard_override: counts.HIGH_RISK_BLOCKED > 0,
      protected_bytes: results.some((r) => r.protected_bytes),
      batch_summary: { total, counts, items: results }
    }
  }

  return runLocalSingleJudge(input)
}

function mergeRemoteVerdict(local, remote) {
  // No remote prose, invented evidence or permission changes enter the receipt.
  const result = {
    ...local, model_source: remote.model_source, latency_ms: remote.latency_ms, fallback_used: false
  }
  if (remote.decision === 'HIGH_RISK_BLOCKED' && remote.risk_flags?.includes('semantic_license_conflict')) {
    return {
      ...result, decision: 'HIGH_RISK_BLOCKED', category: 'REDLINE_BLOCKED', risk_level: 'CRITICAL',
      verdict_label: '授权范围待复核，暂停使用', needs_human_review: true, auto_executed: false,
      reasoning: '补充核查提示授权范围可能存在冲突，尚需核验原始凭据。',
      suggested_action: '暂停使用，逐项核对授权用途、地域与期限。',
      risk_flags: [...new Set([...local.risk_flags, 'semantic_license_conflict'])]
    }
  }
  return result
}

export async function judgeCompliance(input = {}, { env = process.env } = {}) {
  const started = Date.now()
  const local = runLocalJudge(input)

  const skipRemote =
    env.SAIG_AI_OFFLINE === '1' ||
    process.env.SAIG_AI_OFFLINE === '1' ||
    local.hard_override === true ||
    (!env.SAIG_AI_SOCKET && !process.env.SAIG_AI_SOCKET && !env.SAIG_AI_HTTP_URL && !process.env.SAIG_AI_HTTP_URL)

  if (skipRemote) {
    return {
      ok: true,
      ...local,
      model_source: 'local-reasoning-engine',
      fallback_used: false,
      latency_ms: Math.max(1, Date.now() - started)
    }
  }

  // Filenames, original bytes, user declarations and embedded metadata stay local.
  const check = local.inspection
  const sanitizedInput = {
    inspection: check ? {
      format: ['PNG', 'JPEG', 'SVG'].includes(check.format) ? check.format : 'UNKNOWN',
      visible: check.visible, implicit: check.implicit, complete: check.complete, protected: check.protected
    } : null,
    license_kind: /商用授权|商业授权/.test(input.license) ? 'commercial'
      : /自有版权/.test(input.license) ? 'self_declared' : 'other',
    batch_summary: local.batch_summary
      ? { total: local.batch_summary.total, counts: local.batch_summary.counts } : null
  }

  const remote = await judgeWithAI({
    orderId: '25',
    scenario: 'AIGC 作品显隐标识核查与版权合规风险自动定级',
    input: sanitizedInput,
    context: {
      allowed_decisions: VALID_DECISIONS,
      local_verdict: {
        decision: local.decision,
        risk_level: local.risk_level,
        confidence: local.confidence,
        risk_flags: local.risk_flags
      },
      rules: [
        '遵循《人工智能生成合成内容标识办法》，区分已合规双标 AI、待补标 AI、原创自绘/实拍非 AI、版权高危禁用四类状态',
        '无 AI 元数据指纹、无显式角标且未声明 AI 的普通自绘/实拍/公有领域作品必须判为 ORIGINAL_VERIFIED，严禁误判漏标',
        '涉及明星/未授权他人肖像、受保护商标、未授权商业图库或去标指令必须拦截为 HIGH_RISK_BLOCKED',
        '不得放宽本地结果。只有授权类别存在冲突才建议复核，使用 HIGH_RISK_BLOCKED 和 semantic_license_conflict。不得输出作品名或臆测事实。'
      ]
    },
    fallbackJudge: () => local
  })

  if (remote.model_source === 'local-reasoning-engine') {
    return {
      ok: true,
      ...local,
      model_source: 'local-reasoning-engine',
      fallback_used: Boolean(remote.fallback_used),
      latency_ms: Math.max(1, remote.latency_ms ?? Date.now() - started)
    }
  }

  const merged = mergeRemoteVerdict(local, remote)
  return {
    ok: true,
    ...merged,
    latency_ms: Math.max(1, merged.latency_ms ?? Date.now() - started)
  }
}

function formatStamp(d = new Date()) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

export function createJudgeAuditStore(filePath = DEFAULT_JUDGE_AUDIT_PATH) {
  const resolvedPath = path.resolve(filePath)
  const MAX_RECORDS = 200

  function loadState() {
    if (!fs.existsSync(resolvedPath)) {
      return { version: 1, seq: 0, records: [] }
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'))
      if (parsed && Array.isArray(parsed.records)) {
        return {
          version: Number(parsed.version) || 1,
          seq: Number(parsed.seq) || parsed.records.length,
          records: parsed.records
        }
      }
    } catch {
      // Corrupt JSON falls back cleanly without crashing service startup
    }
    return { version: 1, seq: 0, records: [] }
  }

  let state = loadState()

  function persist() {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true })
    const tmp = `${resolvedPath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { encoding: 'utf8', flush: true, mode: 0o600 })
    fs.renameSync(tmp, resolvedPath)
  }

  return {
    filePath: resolvedPath,
    count: () => state.records.length,
    overrideCount: () => state.records.filter((r) => r.overridden).length,
    list: (limit = 20) => {
      const n = Math.max(1, Math.min(100, Number(limit) || 20))
      return state.records.slice(0, n)
    },
    get: (id) => state.records.find((r) => r.id === id) ?? null,
    recordJudgement(verdict, meta = {}) {
      const now = new Date()
      const iso = now.toISOString()
      state.seq += 1
      const id = `JDG-${formatStamp(now)}-${String(state.seq).padStart(3, '0')}`
      const entry = {
        ok: true,
        id,
        createdAt: iso,
        updatedAt: iso,
        targetName: cleanText(meta.name || verdict.inspection?.name || (verdict.batch_summary ? `批量 ${verdict.batch_summary.total} 件` : '未命名作品'), 160),
        source: cleanText(meta.source || '', 120),
        license: cleanText(meta.license || '', 120),
        decision: verdict.decision,
        original_decision: verdict.decision,
        category: verdict.category || DECISIONS[verdict.decision]?.category || 'NEED_LABEL',
        verdict_label: verdict.verdict_label,
        confidence: verdict.confidence,
        reasoning: verdict.reasoning,
        evidence: verdict.evidence || [],
        risk_level: verdict.risk_level || DECISIONS[verdict.decision]?.risk_level || 'MEDIUM',
        risk_flags: verdict.risk_flags || [],
        suggested_action: verdict.suggested_action || '',
        auto_executed: Boolean(verdict.auto_executed),
        needs_human_review: Boolean(verdict.needs_human_review),
        model_source: verdict.model_source || 'local-reasoning-engine',
        fallback_used: Boolean(verdict.fallback_used),
        latency_ms: Number(verdict.latency_ms) || 1,
        protected_bytes: Boolean(verdict.protected_bytes),
        inspection: verdict.inspection || null,
        batch_summary: verdict.batch_summary || null,
        overridden: false,
        overrides: []
      }
      state.records.unshift(entry)
      if (state.records.length > MAX_RECORDS) state.records.length = MAX_RECORDS
      persist()
      return entry
    },
    applyOverride({ id, decision, note, operator } = {}) {
      const rec = state.records.find((r) => r.id === id)
      if (!rec) {
        return { ok: false, statusCode: 404, error: '找不到该 AI 裁决记录' }
      }
      if (!VALID_DECISIONS.includes(decision)) {
        return { ok: false, statusCode: 400, error: `无效裁决结论，允许值：${VALID_DECISIONS.join(' | ')}` }
      }
      // Redline guard: never allow overriding a mark-removal prohibition into a pass
      if (
        (rec.risk_flags || []).includes('mark_removal_prohibited') &&
        decision !== 'HIGH_RISK_BLOCKED'
      ) {
        return { ok: false, statusCode: 403, error: '严禁放行涉及去除/擦除他人标识的红线记录' }
      }
      const cleanNote = cleanText(note || '版权合规审核员人工复核覆写', 240)
      const cleanOperator = cleanText(operator || '合规审核员', 60)
      const noteRedline = scanCopyrightRedlines([cleanNote])
      if (noteRedline.some((h) => h.flag === 'mark_removal_prohibited')) {
        return { ok: false, statusCode: 403, error: '人工覆写理由不得包含去除他人标识指令' }
      }

      const at = new Date().toISOString()
      const auditItem = {
        at,
        operator: cleanOperator,
        from: rec.decision,
        to: decision,
        note: cleanNote
      }

      rec.decision = decision
      rec.category = DECISIONS[decision].category
      rec.risk_level = DECISIONS[decision].risk_level
      rec.verdict_label = '人工覆写留痕：' + DECISIONS[decision].label.replace(/^AI 裁决：/, '')
      rec.overridden = true
      rec.needs_human_review = false
      rec.auto_executed = true
      rec.updatedAt = at
      rec.overrides.push(auditItem)
      persist()
      return { ok: true, statusCode: 200, judgement: rec }
    }
  }
}
