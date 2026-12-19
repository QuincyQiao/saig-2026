import { reading } from './labels.mjs'
// 视图 1：综合指挥台（态势图 · 画面检视 · 告警流与人工复核闭环）
import {
  S,
  api,
  url,
  refresh,
  subscribe,
  esc,
  ic,
  hms,
  hm,
  pct,
  dur,
  toast,
  report,
  badge,
  sevBadge,
  phaseBadge,
  cat,
  pointOf,
  alertOf,
  unitOf,
  isActive,
  phase,
  pointRisk,
  priorityOf,
  sortScore,
  gate08,
  frameMetric,
  frameLabel,
  defaultFrame,
  cleanNote,
  confirmBox, showId, taskLabel,
  setBusy,
  SEV,
  ROLE,
  ACTION,
  DISPATCH,
  UNIT_STATUS,
  TIER,
} from './core.js'
import { vocabulary, readQuestion, localPlan, answerQueue, clarify } from './duty-query.mjs'
import { mountMap } from './map.js'
import { judgeCard, viz, afterViz, facts, bars, spark, frameValues } from './widgets.js'

const $ = (s) => document.querySelector(s)
const narrow = () => matchMedia('(max-width: 1099px)').matches
export const U = {
  sel: null,
  point: null,
  module: null,
  status: 'all',
  mode: 'single',
  frame: 0,
  frameFor: null,
  sort: 'priority',
  expanded: new Set(),
  col: 'alerts',
  lower: 'map',
  filterOpen: false,
  judging: new Set(),
  ovr: { open: false, decision: '', reason: '' },
  detailKey: '',
  inspKey: '',
}
let map
let goView = () => {}

export function selectAlert(id, { frame, review = false } = {}) {
  if (U.sel !== id) {
    $('#noteInput').value = ''
    $('#alertDetail').scrollTop = 0
  }
  if (review && narrow()) {
    setCol('review')
    window.scrollTo({top:0,behavior:'instant'})
  }
  U.sel = id
  const a = alertOf(id)
  if (a && U.frameFor !== id) {
    U.frameFor = id
    U.frame = frame ?? defaultFrame(a)
  }
  U.ovr = { open: false, decision: '', reason: '' }
  render()
}
export function setStatusFilter(s) {
  U.status = s
  U.point = null
  U.module = null
  render()
}

function current() {
  return U.sel ? alertOf(U.sel) : null
}

function filtered() {
  let list = S.state.alerts.slice()
  if (U.point) list = list.filter((a) => a.pointId === U.point)
  if (U.module) list = list.filter((a) => a.module === U.module)
  const by = {
    all: () => true,
    pending: (a) => a.status === 'pending',
    confirmed: (a) => phase(a) === 'confirmed',
    patrol: (a) => ['patrol', 'reported'].includes(phase(a)),
    closed: (a) => a.status === 'resolved' || a.status === 'false_positive',
  }
  list = list.filter(by[U.status] || by.all)
  if (U.sort === 'priority') list.sort((a, b) => sortScore(b) - sortScore(a) || Date.parse(b.createdAt) - Date.parse(a.createdAt))
  else list.sort((a, b) => Number(isActive(b)) - Number(isActive(a)) || Date.parse(b.createdAt) - Date.parse(a.createdAt))
  return list
}

function ensureSelection() {
  const all = filtered()
  if (U.sel && all.some((a) => a.id === U.sel)) return
  const pick = all.filter(isActive).sort((a, b) => sortScore(b) - sortScore(a))[0] || all[0]
  const selected = pick?.id || null
  if (selected !== U.sel) {
    $('#noteInput').value = ''
    U.ovr = { open: false, decision: '', reason: '' }
    $('#alertDetail').scrollTop = 0
  }
  U.sel = selected
  U.frameFor = null
  if (pick) {
    U.frameFor = pick.id
    U.frame = defaultFrame(pick)
  }
}

// ---------- 渲染 ----------
export function render() {
  if (!S.state) return
  ensureSelection()
  renderMap()
  renderDims()
  renderUnits()
  renderChips()
  renderFilters()
  renderList()
  renderDetail()
  renderActions()
  renderInspector()
  renderLower()
  const pending = S.state.alerts.filter((a) => a.status === 'pending').length
  $('#cmdTabAlerts').textContent = pending ? String(pending) : ''
  autoJudge()
}

function renderMap() {
  const a = current()
  map.points(S.state.points, { risk: pointRisk, selected: U.point || a?.pointId })
  const related = a?.metrics?.trajectory?.length
  if (S.traceOverlay && S.traceOverlay.label !== a?.id) S.traceOverlay = null
  map.trajectory(related && S.traceOverlay ? a.metrics.trajectory : null, { labels: false })
  const btn = $('#btnTraceOverlay')
  btn.hidden = !related
  btn.title = related ? '查看事件 ' + showId(a.id) + ' 的轨迹' : '当前事件无跨镜轨迹'
  btn.setAttribute('aria-pressed', String(!!S.traceOverlay))
  btn.classList.toggle('is-on', !!S.traceOverlay)
  const p = U.point ? pointOf(U.point) : a ? pointOf(a.pointId) : null
  const foot = $('#mapFoot')
  if (p) {
    const r = pointRisk(p.id)
    foot.innerHTML = `<div class="pt-card tone-${r.tone}"><span class="pt-dot"></span><div class="pt-txt"><b>${esc(p.name)}</b><small><span class="num">${esc(showId(p.id))}</span> · 活跃 <span class="num">${r.active}</span> · 待复核 <span class="num">${r.pending}</span></small></div>${
      U.point ? `<button type="button" class="icon-btn" data-clear="point" title="取消点位筛选">${ic('x')}</button>` : `<button type="button" class="chip" data-pt-filter="${p.id}" title="只看该点位告警">${ic('filter')}筛选</button>`
    }</div>`
  } else foot.innerHTML = ''
}

function renderDims() {
  const g = gate08()
  const nf = (U.point ? 1 : 0) + (U.module ? 1 : 0)
  const fb = $('#btnFilter')
  fb.innerHTML = `${ic('filter')}<span>筛选</span>${nf ? `<span class="qn num">${nf}</span>` : ''}${ic('chev-down', 'ic-chev')}`
  fb.setAttribute('aria-expanded', String(U.filterOpen))
  fb.classList.toggle('is-on', !!nf)
  $('#qFilter').hidden = !U.filterOpen
  const ps = $('#ptSelect')
  ps.innerHTML = `<option value="">全部点位</option>` + S.state.points.map((p) => {
    const r = pointRisk(p.id)
    return `<option value="${p.id}">${esc(showId(p.id) + ' ' + p.name)}${r.pending ? ' · 待复核 ' + r.pending : ''}</option>`
  }).join('')
  ps.value = U.point || ''
  $('#dimStrip').innerHTML = S.state.categories
    .map((c) => {
      const list = S.state.alerts.filter((a) => a.module === c.code)
      const pending = list.filter((a) => a.status === 'pending').length
      const act = list.filter(isActive)
      const top = act.reduce((m, a) => Math.max(m, SEV[a.severity].rank), 0)
      const tone = pending ? (top >= 3 ? 'red' : 'amber') : act.length ? 'sky' : 'green'
      const extra = c.code === '#08' ? `<span class="badge tone-${g.tone} badge-gate">${esc(g.label)}</span>` : ''
      return `<button type="button" class="dim tone-${tone}${U.module === c.code ? ' is-on' : ''}" data-mod="${c.code}" aria-pressed="${U.module === c.code}" title="${esc(c.name + ' · ' + c.description + ' · 待复核 ' + pending)}">
        <span class="dim-top"><span class="dim-code num">${c.code}</span>${extra}<b class="dim-n num">${pending}</b></span><span class="dim-name">${esc(c.shortName)}</span>
      </button>`
    })
    .join('')
}

function renderUnits() {
  const units = S.state.patrolUnits
  $('#unitSummary').textContent = '空闲 ' + units.filter((u) => u.status === 'available').length + ' / ' + units.length
  $('#unitList').innerHTML = units
    .map((u) => {
      const st = UNIT_STATUS[u.status] || UNIT_STATUS.available
      const a = u.alertId ? alertOf(u.alertId) : null
      return `<button type="button" class="unit tone-${st.tone}" data-unit="${u.id}"${a ? '' : ' disabled'}>
        <span class="unit-id num">${esc(showId(u.id))}</span><span class="unit-name">${esc(u.name)}</span>
        <span class="unit-task">${a ? `<span class="code num">${esc(showId(a.id))}</span>${esc(a.pointName)}` : '待命'}</span>
        ${badge(st.label, st.tone)}
      </button>`
    })
    .join('')
}

function renderChips() {
  const all = S.state.alerts
  const n = {
    all: all.length,
    pending: all.filter((a) => a.status === 'pending').length,
    confirmed: all.filter((a) => phase(a) === 'confirmed').length,
    patrol: all.filter((a) => ['patrol', 'reported'].includes(phase(a))).length,
    closed: all.filter((a) => a.status === 'resolved' || a.status === 'false_positive').length,
  }
  const L = { all: '全部', pending: '待复核', confirmed: '已确认', patrol: '派巡中', closed: '已闭环' }
  $('#statusChips').innerHTML = Object.keys(L)
    .map(
      (k) =>
        `<button type="button" role="tab" class="schip${U.status === k ? ' is-on' : ''}" data-status="${k}" aria-selected="${U.status === k}">${L[k]}<b class="num">${n[k]}</b></button>`,
    )
    .join('')
  const sb = $('#btnSort')
  sb.innerHTML = `${ic(U.sort === 'priority' ? 'cpu' : 'clock')}<span>${U.sort === 'priority' ? '按复核优先级' : '按告警时间'}</span>`
  sb.classList.toggle('is-on', U.sort === 'priority')
  sb.insertAdjacentHTML('beforeend',ic('chev-down'))
  for (const b of document.querySelectorAll('#sortOptions [data-sort]')) b.setAttribute('aria-current', String(b.dataset.sort === U.sort))
  $('#alertTotal').textContent = String(n.all)
}

function renderFilters() {
  const parts = []
  if (U.point) {
    const p = pointOf(U.point)
    parts.push(`<span class="ftag ftag-x">${ic('pin')}<b>${esc(showId(p.id))} ${esc(p.name)}</b><button type="button" data-clear="point" title="清除">${ic('x')}</button></span>`)
  }
  if (U.module) {
    const c = cat(U.module)
    parts.push(`<span class="ftag ftag-x">${ic('layers')}<b>${esc(c.code)} ${esc(c.shortName)}</b><button type="button" data-clear="module" title="清除">${ic('x')}</button></span>`)
  }
  const box = $('#activeFilters')
  box.innerHTML = parts.join('')
  box.hidden = !parts.length
}

function groupInfo(list) {
  // AI 优先级排序时按去重组折叠，代表条目优先取研判代表
  const groups = new Map()
  for (const a of list) {
    if (!a.duplicate_group_id || !isActive(a)) continue
    if (!groups.has(a.duplicate_group_id)) groups.set(a.duplicate_group_id, [])
    groups.get(a.duplicate_group_id).push(a)
  }
  const rep = new Map()
  for (const [gid, members] of groups) {
    if (members.length < 2) continue
    const byJudge = members.find(m => m.id === U.sel && !U.expanded.has(gid))
    rep.set(gid, (byJudge || members.slice().sort((a, b) => sortScore(b) - sortScore(a))[0]).id)
  }
  return { groups, rep }
}

function renderList() {
  const list = filtered()
  const { groups, rep } = groupInfo(list)
  const fold = U.sort === 'priority'
  const rows = []
  for (const a of list) {
    const gid = a.duplicate_group_id
    const members = gid ? groups.get(gid) || [] : []
    const isRep = gid && rep.get(gid) === a.id
    const folded = fold && gid && rep.has(gid) && !isRep && !U.expanded.has(gid)
    if (folded) continue
    const c = cat(a.module)
    const pr = priorityOf(a)
    const tier = a.judgment ? TIER[a.judgment.risk_tier] : null
    const sev = SEV[a.severity]
    const dupe =
      members.length > 1
        ? isRep && fold
          ? `<button type="button" class="dupe" data-expand="${esc(gid)}" title="同点位同类 15 分钟内重复提示">${ic(U.expanded.has(gid) ? 'chev-down' : 'layers')}+${members.length - 1} 同类</button>`
          : `<span class="dupe dupe-sub">${fold ? '同组' : '重复 ×' + members.length}</span>`
        : ''
    rows.push(`<li class="arow tone-${sev.tone}${a.id === U.sel ? ' is-sel' : ''}${isActive(a) ? '' : ' is-closed'}${fold && gid && !isRep && rep.has(gid) ? ' is-member' : ''}" data-id="${a.id}" role="option" aria-selected="${a.id === U.sel}" tabindex="0">
      <span class="arow-sev" aria-hidden="true"></span>
      <div class="arow-main">
        <div class="arow-l1"><b>${esc(c?.shortName || a.categoryName)}</b><span class="sev-word">${sev.label}</span>${dupe}</div>
        <div class="arow-l2"><span class="num event-code">${esc(showId(a.id))}</span><span class="sep">·</span><span>${esc(a.pointName)}</span><span class="sep">·</span><time class="num">${hm(a.createdAt)}</time></div>
      </div>
      <div class="arow-side">
        ${phaseBadge(a)}
        ${pr != null ? `<span class="prio tone-${tier?.tone || 'muted'}" title="复核优先级"><span>复核优先级</span><b class="num">${pr}</b>分</span>` : `<span class="sevtxt tone-${sev.tone}">${sev.label}</span>`}
      </div>
    </li>`)
  }
  $('#alertList').innerHTML = rows.join('') || `<li class="empty-row">${ic('check')}当前筛选下没有告警</li>`
}

function dispatchSteps(a) {
  const d = a.dispatch
  if (!d) return ''
  const unit = unitOf(d.unitId)
  const at = (s) => d.reports?.find((r) => r.status === s)?.at
  const order = ['dispatched', 'accepted', 'arrived', 'reported']
  const idx = d.status === 'closed' ? 4 : order.indexOf(d.status)
  const steps = [
    ['派发', d.at],
    ['接单', at('accepted')],
    ['到场', at('arrived')],
    ['回传', at('reported')],
  ]
  const card = d.reports?.find((r) => r.cardId)?.cardId
  const cardName = card ? S.state.patrolCards.find((c) => c.id === card)?.name : ''
  return `<div class="steps">
    <div class="steps-head">${ic('nav')}<b>${esc(showId(d.unitId))} ${esc(unit?.name || '')}</b><span>${esc(DISPATCH[d.status] || d.status)}</span>${cardName ? badge('核验：' + cardName, 'green') : ''}</div>
    <ol class="steps-row">${steps.map(([l, t], i) => `<li class="${i <= idx ? 'is-done' : ''}${i === idx + 1 ? ' is-next' : ''}"><i></i><span>${l}</span><time class="num">${t ? hm(t) : '—'}</time></li>`).join('')}</ol>
    ${d.note ? `<p class="steps-note">${ic('flag')}${esc(reading(d.note))}</p>` : ''}
  </div>`
}

const OVR_PRESETS = ['优先人工复核', '合并复核', '先排查误报', '常规人工复核', '暂缓观察']
function renderDetail() {
  const a = current()
  const box = $('#alertDetail')
  if (!a) {
    box.innerHTML = `<div class="empty">${ic('check')}<span>暂无告警</span></div>`
    U.detailKey = ''
    return
  }
  const key = a.id + '|' + a.deduplicated_count + '|' + a.workflow?.notification + '|' + a.updatedAt + '|' + a.auditLog.length + '|' + U.judging.has(a.id) + '|' + (a.override?.at || '')
  if (key === U.detailKey) return
  const auditOpen = box.querySelector('details.audit')?.open
  U.detailKey = key
  const c = cat(a.module)
  const j = a.judgment && { ...a.judgment, duplicate_group_id: a.duplicate_group_id, deduplicated_count: a.deduplicated_count }
  const judging = U.judging.has(a.id)
  const audit = a.auditLog
    .slice()
    .reverse()
    .map(
      (e) =>
        `<li class="role-${esc(e.role)}"><time class="num">${hms(e.at)}</time><span class="who">${esc(ROLE[e.role] || '值班岗')}</span><b>${esc(ACTION[e.action] || '值班操作')}</b>${
          e.note || e.overrideDecision || e.unitId || e.cardId ? `<span class="what">${esc(reading(e.overrideDecision ? e.overrideDecision + ' · ' + (e.overrideReason || '') : taskLabel(e)))}</span>` : ''
        }</li>`,
    )
    .join('')
  box.innerHTML = `
    <div class="ad-head">
      <div class="ad-kicker"><span class="code num">事件 ${esc(showId(a.id))}</span>${sevBadge(a.severity)}${phaseBadge(a)}</div>
      <div class="ad-title"><h3>${esc(c?.name || a.categoryName)}</h3></div>
      <div class="ad-meta"><span>${ic('pin')}${esc(a.pointName)}</span><span>${ic('camera')}<span class="mono">${esc(showId(a.camera))}</span></span><span>${ic('clock')}<time class="num">${hms(a.createdAt)}</time></span></div>
      <p class="ad-sum">${esc(reading(a.summary))}</p>
      ${a.module === '#08' && !S.state.config.module08.enabled ? '<p class="ad-sum">历史演练记录 · 当前提示功能已关闭</p>' : ''}
    </div>
    ${dispatchSteps(a)}
    ${a.workflow && isActive(a) ? `<div class="flow-summary"><span>${ic('check')}已分级</span><span>${a.workflow.approval === 'pending' ? '预案待审批' : a.workflow.approval === 'approved' ? '预案已审批' : '已拟预案'}</span>
      <span>${({held:'通知暂缓', queued:'正在通知', board:'已通知值班席', merged:'同组已合并通知', sent:'已推送', failed:'通知失败', partial:'部分推送失败', interrupted:'待核对推送'})[a.workflow.notification] || '等待核对'}</span></div>` : ''}
    ${
      j
        ? judgeCard(j, { override: a.override })
        : `<div class="judge-empty">${ic('cpu')}<span>${judging ? 'AI 正在研判…' : '尚未研判'}</span>${judging ? '' : `<button type="button" class="btn btn-sm btn-ai" data-judge>${ic('cpu')}AI 研判</button>`}</div>`
    }
    ${
      j
        ? `<details class="other-tools"${U.ovr.open ? ' open' : ''}><summary>${ic('more')}更多研判操作</summary><div class="judge-tools"><button type="button" class="link-btn" data-judge>${ic('refresh')}重新研判</button><button type="button" class="link-btn" data-ovr-toggle aria-expanded="${U.ovr.open}">${ic('edit')}人工覆写建议</button></div></details>
      <div class="ovr-form"${U.ovr.open ? '' : ' hidden'}>
        <div class="chips">${OVR_PRESETS.map((p) => `<button type="button" class="chip${U.ovr.decision === p ? ' is-on' : ''}" data-ovr-preset="${p}">${p}</button>`).join('')}</div>
        <input type="text" id="ovrDecision" maxlength="48" placeholder="覆写结论" value="${esc(U.ovr.decision)}" aria-label="覆写结论">
        <input type="text" id="ovrReason" maxlength="140" placeholder="覆写理由（必填）" value="${esc(U.ovr.reason)}" aria-label="覆写理由">
        <div class="ovr-foot"><span>原研判保留并行展示</span><button type="button" class="btn btn-sm btn-primary" data-ovr-submit>${ic('check')}提交覆写</button></div>
      </div>`
        : ''
    }
    <details class="audit"${auditOpen ? ' open' : ''}>
      <summary>${ic('history')}审计时间线<b class="num">${a.auditLog.length}</b><span class="hash-note">逐条留痕</span>${ic('chev-down', 'ic-chev')}</summary>
      <ol class="audit-list">${audit}</ol>
    </details>`
}

function renderActions() {
  const a = current()
  const box = $('#actionBtns')
  const sel = $('#unitSelect')
  const bar = $('#actionBar')
  if (!a) {
    bar.hidden = true
    return
  }
  bar.hidden = false
  const ph = phase(a)
  const units = S.state.patrolUnits
  const held = a.workflow?.approval === 'pending'
  const canDispatch = a.status === 'confirmed' && (!a.dispatch || a.dispatch.status === 'closed')
  const freeUnits = units.filter((u) => !u.alertId)
  const prev = sel.value
  sel.innerHTML = units.map((u) => `<option value="${u.id}"${u.alertId ? ' disabled' : ''}>${esc(showId(u.id) + ' ' + u.name)}${u.alertId ? ' · ' + (UNIT_STATUS[u.status]?.label || '执勤') : ''}</option>`).join('')
  sel.value = freeUnits.some((u) => u.id === prev) ? prev : freeUnits[0]?.id || ''
  sel.hidden = !canDispatch
  const B = (act, label, icon, cls = '', dis = false) => `<button type="button" class="btn ${cls}" data-act="${act}"${dis ? ' disabled' : ''}>${ic(icon)}${label}</button>`
  let html = ''
  if (!isActive(a)) {
    html = B('reopen', '重新打开', 'refresh')
  } else {
    if (held) html += B('approve', '审批预案与通知', 'check', 'btn-primary')
    else if (a.status === 'pending') html += B('confirm', '人工确认', 'check', 'btn-primary')
    if (canDispatch) html += B('dispatch', a.status === 'pending' ? '确认并派巡' : '派发巡逻', 'send', a.status === 'confirmed' && ph !== 'reported' ? 'btn-primary' : '', !freeUnits.length)
    html += B('false_positive', '标为误报', 'ban')
    if (a.status === 'confirmed' && ['confirmed', 'reported'].includes(ph)) html += B('resolved', '已处置 · 人工结案', 'done', ph === 'reported' ? 'btn-success' : '')
  }
  box.innerHTML = html
}

function renderInspector() {
  const a = current()
  const single = U.mode === 'single'
  $('#inspSingle').hidden = !single
  $('#inspQuad').hidden = single
  document.querySelectorAll('#inspMode [data-mode]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.mode === U.mode)
    b.setAttribute('aria-selected', String(b.dataset.mode === U.mode))
  })
  if (!single) return renderQuad()
  if (!a) {
    $('#inspTitle').innerHTML = ic('scan') + '暂无匹配画面'
    $('#inspSingle').hidden = true
    $('#inspImg').removeAttribute('src')
    $('#inspImg').removeAttribute('data-evidence')
    $('#inspImg').dataset.src = ''
    $('#film').replaceChildren()
    $('#inspFacts').replaceChildren()
    $('#inspFacts').dataset.key = ''
    U.inspKey = ''
    return
  }
  const c = cat(a.module)
  const frames = a.timelineFrames || []
  const n = frames.length
  if (U.frame >= n) U.frame = Math.max(0, n - 1)
  $('#inspTitle').innerHTML = `<span class="code num">${esc(showId(a.id))}</span>${esc(c?.shortName || '')}<span class="t-sub">${esc(a.pointName)} · <span class="mono">${esc(showId(a.camera))}</span></span>`
  const src = url(a.shotUrl) + (n ? '?frame=' + U.frame : '')
  const img = $('#inspImg')
  if (img.dataset.src !== src) {
    img.dataset.src = src
    img.removeAttribute('src')
    img.alt = (a.pointName || '') + ' · ' + a.categoryName + ' · AI 合成演练'
    img.classList.add('is-loading')
    img.setAttribute(window.DutyNet.attr(), src)
  }
  const fm = frameMetric(a.module)
  const vals = frameValues(a)
  const f = frames[U.frame]
  const fv = f && f[fm.key] != null ? fmtVal(f[fm.key]) : null
  $('#inspFrameTag').innerHTML = `<span>${ic('lock')}AI 演练</span>${fv != null ? `<span>${esc(fm.label)} <b class="num">${esc(fv)}</b></span>` : ''}`
  // 时间轴：切帧按钮 · 滑块 · 帧格（≤16 帧）或趋势条（>16 帧）
  const film = $('#film')
  if (n > 1) {
    const chart = n > 16 ? (n <= 40 ? bars(vals, { h: 40, marker: U.frame, tone: toneOf(a), frames: true, hot: a.metrics?.keyFrame }) : spark(vals, { h: 40, marker: U.frame, tone: toneOf(a) })) : ''
    const cells =
      n <= 16
        ? `<div class="film-cells">${frames
            .map(
              (fr, i) =>
                `<button type="button" class="fc${i === U.frame ? ' is-cur' : ''}${i === a.metrics?.keyFrame ? ' is-key' : ''}" data-frame="${i}" title="${esc('第 ' + (i + 1) + ' 帧 · ' + frameLabel(fr, a.module) + ' · ' + fm.label + ' ' + fmtVal(fr[fm.key]))}" aria-label="第 ${i + 1} 帧" aria-pressed="${i === U.frame}"><span class="num">${i + 1}</span></button>`,
            )
            .join('')}</div>`
        : ''
    const key = a.id + '|' + n
    if (U.inspKey !== key) {
      U.inspKey = key
      film.innerHTML = `<div class="film-head"><div class="film-nav"><button type="button" class="icon-btn" data-step="-1" title="上一帧（←）">${ic('chev-left')}</button><button type="button" class="icon-btn" data-step="1" title="下一帧（→）">${ic('chev-right')}</button></div>
        <input type="range" class="film-range" id="filmRange" min="0" max="${n - 1}" step="1" value="${U.frame}" aria-label="拖动切换帧"><span class="film-cur" id="filmCur"></span></div>
        <div class="film-chart" id="filmChart"></div><div class="film-cells-wrap" id="filmCells"></div>`
    }
    $('#filmChart').innerHTML = chart
    $('#filmCells').innerHTML = cells
    $('#filmRange').value = String(U.frame)
    $('#filmRange').setAttribute('aria-valuetext', frameLabel(f, a.module) + '，第 ' + (U.frame + 1) + ' 帧')
    $('#filmCur').innerHTML = `<b class="num">${esc(frameLabel(f, a.module))}</b><span class="num"> · ${U.frame + 1}/${n} 帧</span>`
    film.hidden = false
  } else {
    U.inspKey = ''
    film.innerHTML = ''
    film.hidden = true
  }
  const fk = a.id + '|' + U.frame + '|' + a.updatedAt
  const fx = $('#inspFacts')
  if (fx.dataset.key !== fk) {
    fx.dataset.key = fk
    fx.innerHTML = viz(a, { src: url(a.shotUrl), frame: U.frame }) + facts(a.metrics)
    afterViz(fx, a)
  }
}
const toneOf = (a) => SEV[a.severity]?.tone || 'sky'
function renderLower() {
  const m = U.lower === 'metrics'
  $('#lowerMap').hidden = m
  $('#lowerMetrics').hidden = !m
  $('#mapTools').hidden = m
  document.querySelectorAll('#lowerTabs [data-lower]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.lower === U.lower)
    b.setAttribute('aria-selected', String(b.dataset.lower === U.lower))
  })
}
function fmtVal(v) {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2)
  if (typeof v === 'boolean') return v ? '是' : '否'
  return v == null ? '—' : String(v)
}

function renderQuad() {
  const all = S.state.alerts
  const seen = new Set()
  const picks = []
  for (const a of all.filter(isActive).sort((a, b) => sortScore(b) - sortScore(a))) {
    if (seen.has(a.pointId)) continue
    seen.add(a.pointId)
    picks.push(a)
    if (picks.length === 4) break
  }
  for (const a of all.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))) {
    if (picks.length >= 4) break
    if (!seen.has(a.pointId)) {
      seen.add(a.pointId)
      picks.push(a)
    }
  }
  // 切换选中告警时保留已解码的画面，避免四路同时清空。
  if (U.mode === 'quad') $('#inspTitle').textContent = '重点机位 · ' + picks.length + ' 路合成演练'
  const key = picks.map((a) => a.id + a.status + a.shotUrl).join(',')
  const box = $('#inspQuad')
  if (box.dataset.key === key) {
    box.querySelectorAll('.qtile').forEach(tile => tile.classList.toggle('is-sel',tile.dataset.id === U.sel))
    return
  }
  box.dataset.key = key
  box.innerHTML = picks
    .map((a, i) => {
      const c = cat(a.module)
      return `<button type="button" class="qtile tone-${toneOf(a)}${a.id === U.sel ? ' is-sel' : ''}" data-id="${a.id}" aria-label="切换到 ${esc(a.pointName)} 单帧精检">
        <img ${window.DutyNet.attr()}="${esc(url(a.shotUrl))}" alt="${esc(a.pointName)} · ${esc(c?.shortName)} · AI 合成演练" loading="eager" decoding="async">
        <span class="q-bot" style="background:var(--panel)"><span class="code num">${i + 1} · ${esc(showId(a.camera))}</span><b>${esc(c?.shortName || '')}</b><span>${esc(a.pointName)}</span>${phaseBadge(a)}</span>
      </button>`
    })
    .join('')
}

// ---------- 动作 ----------
async function judgeOne(id, { silent = false } = {}) {
  if (U.judging.has(id)) return
  U.judging.add(id)
  U.detailKey = ''
  renderDetail()
  try {
    await api('api/ai/judge', { method: 'POST', body: { alertId: id } })
    await refresh('judge')
    if (!silent) toast('AI 研判已更新 · ' + id.slice(-3), 'ok')
  } catch (e) {
    if (e.status === 409) {
      await refresh('judge').catch(() => {})
      if (!silent) toast('台账刚有更新，请再试一次', 'warn')
    } else if (!silent) report(e)
  } finally {
    U.judging.delete(id)
    U.detailKey = ''
    renderDetail()
  }
}
const autoTried = new Set()
function autoJudge() {
  // 选中尚未研判的活跃告警时，自动请 AI 先给出分级建议（仍需人工最终确认）
  const a = current()
  if (!a || !isActive(a) || autoTried.has(a.id) || S.role !== 'commander') return
  if (document.getElementById('view-command').hidden) return
  const missing = S.state.alerts.filter(x => isActive(x) && !x.judgment && !autoTried.has(x.id))
  if (!missing.length) return
  missing.forEach(x => autoTried.add(x.id))
  api('api/ai/judge', { method: 'POST', body: { queue: true } })
    .then(() => {
      if (!U.interacted && document.activeElement === document.body && !$('#noteInput').value) U.sel = null
      return refresh('judge')
    })
    .catch(e => { if (e.status !== 409) toast('自动研判未完成，可在队列中重新分级', 'warn') })
}

async function triage(btn) {
  setBusy(btn, true)
  try {
    const r = await api('api/ai/judge', { method: 'POST', body: { queue: true } })
    U.sort = 'priority'
    U.expanded.clear()
    await refresh('triage')
    if (r.queue?.[0]) selectAlert(r.queue[0].alertId)
    toast(`AI 已分级 ${r.total} 组 · 折叠重复 ${r.deduplicated_count} 条`, 'ok')
  } catch (e) {
    report(e)
  } finally {
    setBusy(btn, false)
  }
}

async function act(kind, btn) {
  const a = current()
  if (!a) return
  const labels = { confirm:'人工确认', approve:'审批预案与通知', dispatch:'派发巡逻', false_positive:'标为误报', resolved:'确认已处置', reopen:'重新打开' }
  const unitId = $('#unitSelect').value
  let note = cleanNote($('#noteInput').value)
  const detail = {
    dispatch: '将任务发给' + (unitOf(unitId)?.name || '所选巡逻组') + '，等待接单与现场回传。',
    approve: '仅批准预案并放行通知。仍需单独人工复核。',
    confirm: '记录人工复核结果，转为已确认。派巡和结案都需要另行操作。',
    false_positive: '记录为误报并结束跟进。相关巡逻组将被释放，历史记录保留。',
    resolved: '确认处置完毕，关闭本次跟进。已记录的回传与操作将保留。',
    reopen: '重新放入待复核队列，保留历史记录。',
  }[kind]
  if (!await confirmBox({ title: labels[kind], text: detail, alert: a, frame: U.frame, note,
    onNote:kind === 'approve' ? null : v => { note = v; $('#noteInput').value = v },
    tone: kind === 'false_positive' ? 'danger' : 'primary', ok:kind === 'confirm' ? '确认复核结果' : labels[kind] })) return
  if (a.id !== current()?.id || a.updatedAt !== current()?.updatedAt) return toast('记录已变化，请重新核对', 'warn')
  const withNote = (b) => (note ? { ...b, note } : b)
  setBusy(btn, true)
  try {
    if (kind === 'approve') {
      await api(`api/alerts/${a.id}/approve`, { method:'POST', body:{ confirm:true } })
      toast('预案已审批，等待人工复核', 'ok')
    } else if (kind === 'dispatch') {
      if (!unitId) throw Object.assign(new Error('暂无空闲巡逻组'), { status: 0 })
      await api(`api/alerts/${a.id}/dispatch`, { method: 'POST', body: withNote({ unitId }) })
      toast(`已派发 ${unitOf(unitId)?.name || '巡逻组'} · ${a.pointName}`, 'ok')
    } else {
      await api(`api/alerts/${a.id}/review`, { method: 'POST', body: withNote({ action: kind }) })
      toast({ confirm: '已人工确认', false_positive: '已标为误报', resolved: '已人工结案', reopen: '已重新打开' }[kind] + ' · ' + showId(a.id), 'ok', 4000)
    }
    if (kind !== 'approve') $('#noteInput').value = ''
    if (kind === 'confirm' && U.status === 'pending') U.status = 'all'
    await refresh('action')
  } catch (e) {
    if (e.status === 409) await refresh('stale').catch(() => {})
    if (e.status === 0) toast(e.message, 'warn')
    else report(e)
  } finally {
    setBusy(btn, false)
  }
}

async function submitOverride(btn) {
  const a = current()
  const decision = cleanNote($('#ovrDecision')?.value).slice(0, 48)
  const reason = cleanNote($('#ovrReason')?.value)
  if (!decision || !reason) return toast('请填写覆写结论与理由', 'warn')
  setBusy(btn, true)
  try {
    await api(`api/alerts/${a.id}/override`, { method: 'POST', body: { overrideDecision: decision, overrideReason: reason } })
    U.ovr = { open: false, decision: '', reason: '' }
    U.detailKey = ''
    toast('人工覆写已记录，原研判保留', 'ok')
    await refresh('override')
  } catch (e) {
    report(e)
  } finally {
    setBusy(btn, false)
  }
}

function setFrame(i) {
  const a = current()
  const n = a?.timelineFrames?.length || 0
  if (!n) return
  U.frame = Math.max(0, Math.min(n - 1, i))
  renderInspector()
}

async function toggleOverlay() {
  if (S.traceOverlay) {
    S.traceOverlay = null
    return render()
  }
  const a = current()
  if (!a?.metrics?.trajectory?.length) return
  S.traceOverlay = { nodes: a.metrics.trajectory, label: a.id }
  render()
}

async function answerDutyQuestion(text, signal) {
  if (!S.state) return '正在读取合成队列，请稍后再问。'
  const words = vocabulary(S.state)
  const parsed = readQuestion(text, words)
  if (parsed.error) return parsed.error
  const filters = () => [U.point,U.module,U.status].join('|')
  const start = filters(), selected = U.sel
  let plan = parsed.plan
  if (parsed.unresolved) {
    let suggested
    try {
      const result = await api('api/ai/filter', { method:'POST', body:{ question:text } })
      suggested = result.filter
    } catch { /* 仍可在当前合成记录中核对完整的查询条件。 */ }
    plan = suggested || localPlan(text, words)
    if (!plan) return clarify
    // 首屏自动分级可能改变当前选中行。只有解释单条时，回答才依赖选中行。
    if (signal?.aborted || !S.state || start !== filters() ||
        (plan.metric==='当前解释' && selected!==U.sel)) return '筛选或选中项已经变化，请重新提问。'
  }
  return answerQueue({ rows:filtered(), all:S.state.alerts, plan, minutes:parsed.minutes,
    words, selected:U.sel, score:sortScore, scoped:!!(U.point || U.module || U.status!=='all') })
}

export function initCommand({ go }) {
  const panel = $('.col-alerts')
  if (panel) {
    const connect = () => {
      const field = panel.querySelector('.saig-alert-question :is(textarea,input)')
      if (field) field.saigAnswer = answerDutyQuestion
    }
    new MutationObserver(connect).observe(panel, {childList:true})
    connect()
  }
  goView = go
  map = mountMap($('#cmdMap'), {
    id: 'cm',
    onPick(id) {
      U.point = U.point === id ? null : id
      const lead = S.state.alerts.filter((a) => a.pointId === id && isActive(a)).sort((a, b) => sortScore(b) - sortScore(a))[0]
      if (U.point && lead) selectAlert(lead.id)
      else render()
      if (U.point && narrow()) setCol('alerts')
    },
  })
  $('#btnTraceOverlay').addEventListener('click', toggleOverlay)
  $('#mapFoot').addEventListener('click', (e) => {
    const f = e.target.closest('[data-pt-filter]')
    if (f) {
      U.point = f.dataset.ptFilter
      render()
    }
    if (e.target.closest('[data-clear="point"]')) {
      U.point = null
      render()
    }
  })
  $('#dimStrip').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mod]')
    if (!b) return
    U.module = U.module === b.dataset.mod ? null : b.dataset.mod
    const lead = U.module && filtered()[0]
    if (lead) selectAlert(lead.id)
    else render()
  })
  $('#unitList').addEventListener('click', (e) => {
    const b = e.target.closest('[data-unit]')
    const u = b && unitOf(b.dataset.unit)
    if (u?.alertId) selectAlert(u.alertId)
  })
  $('#statusChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-status]')
    if (b) {
      U.status = b.dataset.status
      render()
    }
  })
  for (const name of ['pointerdown','keydown','focusin']) {
    $('#view-command').addEventListener(name, () => { U.interacted = true }, { once: true })
  }
  const sortMenu = open => {
    $('#sortOptions').hidden = !open
    $('#btnSort').setAttribute('aria-expanded', String(open))
  }
  $('#btnSort').addEventListener('click', () => sortMenu($('#sortOptions').hidden))
  $('#sortOptions').addEventListener('click', event => {
    const item = event.target.closest('[data-sort]')
    if (item) {
      U.sort = item.dataset.sort
      render()
    }
    sortMenu(false)
    $('#btnSort').focus()
  })
  document.addEventListener('click', event => {
    if (!event.target.closest('.queue-sort')) sortMenu(false)
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('#sortOptions').hidden) { sortMenu(false); $('#btnSort').focus() }
  })
  $('#btnFilter').addEventListener('click', () => {
    U.filterOpen = !U.filterOpen
    renderDims()
  })
  $('#ptSelect').addEventListener('change', (e) => {
    U.point = e.target.value || null
    const lead = U.point && S.state.alerts.filter((a) => a.pointId === U.point && isActive(a)).sort((a, b) => sortScore(b) - sortScore(a))[0]
    if (lead) selectAlert(lead.id)
    else render()
  })
  $('#lowerTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lower]')
    if (!b) return
    U.lower = b.dataset.lower
    renderLower()
  })
  $('#activeFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-clear]')
    if (!b) return
    U[b.dataset.clear] = null
    render()
  })
  const list = $('#alertList')
  list.addEventListener('click', (e) => {
    const x = e.target.closest('[data-expand]')
    if (x) {
      e.stopPropagation()
      const g = x.dataset.expand
      U.expanded.has(g) ? U.expanded.delete(g) : U.expanded.add(g)
      return renderList()
    }
    const row = e.target.closest('[data-id]')
    if (row) {
      selectAlert(row.dataset.id)
      if (narrow()) {
        setCol('review')
        window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
      }
    }
  })
  list.addEventListener('keydown', (e) => {
    const row = e.target.closest('[data-id]')
    if (!row) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      selectAlert(row.dataset.id)
      if (narrow()) setCol('review')
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const sib = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling
      if (sib?.dataset.id) {
        selectAlert(sib.dataset.id)
        list.querySelector(`[data-id="${sib.dataset.id}"]`)?.focus()
      }
    }
  })
  const detail = $('#alertDetail')
  detail.addEventListener('click', (e) => {
    if (e.target.closest('[data-judge]')) return judgeOne(U.sel)
    if (e.target.closest('[data-ovr-toggle]')) {
      U.ovr.open = !U.ovr.open
      U.detailKey = ''
      return renderDetail()
    }
    const p = e.target.closest('[data-ovr-preset]')
    if (p) {
      U.ovr.decision = p.dataset.ovrPreset
      const inp = $('#ovrDecision')
      if (inp) inp.value = U.ovr.decision
      detail.querySelectorAll('[data-ovr-preset]').forEach((b) => b.classList.toggle('is-on', b === p))
      return
    }
    const s = e.target.closest('[data-ovr-submit]')
    if (s) submitOverride(s)
  })
  detail.addEventListener('input', (e) => {
    if (e.target.id === 'ovrDecision') U.ovr.decision = e.target.value
    if (e.target.id === 'ovrReason') U.ovr.reason = e.target.value
  })
  $('#actionBtns').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]')
    if (b) act(b.dataset.act, b)
  })
  $('#noteInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      $('#actionBtns .btn-primary, #actionBtns .btn-success')?.click()
    }
  })
  $('#btnTriage').addEventListener('click', (e) => triage(e.currentTarget))
  const prepare = (e) => {
    if (U.mode === 'single' && e.target.closest('[data-mode="quad"]')) renderQuad()
  }
  $('#inspMode').addEventListener('pointerover', prepare)
  $('#inspMode').addEventListener('focusin', prepare)
  $('#inspMode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]')
    if (!b) return
    U.mode = b.dataset.mode
    renderInspector()
  })
  $('#inspQuad').addEventListener('click', (e) => {
    const t = e.target.closest('[data-id]')
    if (!t) return
    U.mode = 'single'
    selectAlert(t.dataset.id)
  })
  const film = $('#film')
  film.addEventListener('click', (e) => {
    const f = e.target.closest('[data-frame]')
    if (f) return setFrame(+f.dataset.frame)
    const s = e.target.closest('[data-step]')
    if (s) setFrame(U.frame + +s.dataset.step)
  })
  film.addEventListener('input', (e) => {
    if (e.target.id === 'filmRange') setFrame(+e.target.value)
  })
  $('#inspFacts').addEventListener('click', (e) => {
    const f = e.target.closest('[data-frame]')
    if (f) setFrame(+f.dataset.frame)
  })
  $('#inspSingle').addEventListener('keydown', (e) => {
    if (e.target.matches('input, textarea, select')) return
    if (e.key === 'ArrowLeft') setFrame(U.frame - 1)
    if (e.key === 'ArrowRight') setFrame(U.frame + 1)
  })
  const img = $('#inspImg')
  img.addEventListener('load', () => img.classList.remove('is-loading'))
  img.addEventListener('error', () => img.classList.remove('is-loading'))
  const zoom = () => {
    const a = current()
    if (!a) return
    const dlg = document.getElementById('dlgShot')
    document.getElementById('shotFull').setAttribute(window.DutyNet.attr(), img.dataset.src || url(a.shotUrl))
    document.getElementById('shotTitle').textContent = `${a.module} ${a.categoryName} · ${a.pointName} · ${showId(a.camera)}`
    dlg.showModal()
  }
  $('#btnZoom').addEventListener('click', zoom)
  img.addEventListener('click', zoom)
  $('#cmdTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-col]')
    if (b) setCol(b.dataset.col)
  })
  setCol(U.col)
  subscribe(() => {
    if (!document.getElementById('view-command').hidden) render()
  })
}
function setCol(col) {
  U.col = col
  $('#cmdGrid').dataset.col = col
  document.querySelectorAll('#cmdTabs [data-col]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.col === col)
    b.setAttribute('aria-selected', String(b.dataset.col === col))
  })
}
export function enterCommand() {
  U.detailKey = ''
  U.inspKey = ''
  const fx = document.getElementById('inspFacts')
  if (fx) fx.dataset.key = ''
  const q = document.getElementById('inspQuad')
  if (q) q.dataset.key = ''
  render()
}
