import { streetView } from './street/live.mjs'
import { reading } from './labels.mjs'
import { sessionGate, failure, initDuty, handoverRows } from './duty.js'
// 入口：路由、顶栏、实时同步、值班日报、扫码联巡、参数配置
import { S, api, refresh, subscribe, onLive, connectEvents, esc, ic, hm, hms, toast, report, badge, setBusy, confirmBox, download, todayCST, showId, ymd, taskLabel, STATUS, ACTION, ROLE } from './core.js'
import { initCommand, enterCommand, setStatusFilter } from './command.js'
import { initSynth, enterSynth } from './synth.js'
import { initTrace, enterTrace } from './trace.js'
import { createPatrol } from './patrol.js'
import { initSplit } from './split.js'

const $ = (s) => document.querySelector(s)
const VIEWS = ['command', 'street', 'synth', 'trace', 'patrol', 'split']
const params = new URLSearchParams(location.search)
S.role = params.get('role') === 'patrol' ? 'patrol' : 'commander'
let view = VIEWS.includes(params.get('view')) ? params.get('view') : 'command'
let patrolMain, patrolSplit, split
let reportVersion = 0

function go(v, { push = true } = {}) {
  if (!VIEWS.includes(v) || (S.locked && ['split','patrol'].includes(v))) v = 'command'
  if (S.role === 'patrol') v = 'patrol'
  view = v
  for (const name of VIEWS) $('#view-' + name).hidden = name !== v
  document.querySelectorAll('#viewNav [data-view]').forEach((b) => {
    b.classList.toggle('is-on', b.dataset.view === v)
    b.setAttribute('aria-current', b.dataset.view === v ? 'page' : 'false')
  })
  for (const b of document.querySelectorAll('#navMobile [data-go]')) b.setAttribute('aria-current', b.dataset.go === v ? 'page' : 'false')
  document.body.dataset.view = v
  if (push && S.role === 'commander') {
    const u = new URL(location.href)
    u.searchParams.set('view', v)
    if (v !== 'trace') u.searchParams.delete('tab')
    history.replaceState(null, '', u)
  }
  streetView(v === 'street' && !!S.state)
  if (!S.state) return
  if (v === 'command') enterCommand()
  if (v === 'synth') enterSynth()
  if (v === 'trace') enterTrace()
  if (v === 'patrol') patrolMain.render()
  if (v === 'split') {
    split.render()
    patrolSplit.render()
  }
}

function renderTop() {
  if (!S.state) return
  const n = S.state.alerts.filter((a) => a.status === 'pending').length
  $('#pillPendingNum').textContent = String(n)
  const pill = $('#pillPending')
  pill.classList.toggle('is-zero', !n)
  pill.title = n ? '待复核 ' + n + ' 条 · 点击筛选' : '暂无待复核告警'
}

// ---------- 值班日报 ----------
let reportDay = todayCST()
let reportData = null
async function loadReport(day) {
  const version = ++reportVersion
  reportDay = day
  reportData = null
  $('#btnReportPrint').disabled = $('#btnReportMd').disabled = true
  $('#reportDate').value = day
  const prior = [...S.state.alerts.map(a => ymd(a.createdAt)), ...S.state.auditLog.map(a => ymd(a.at))].filter(d => d < todayCST()).sort().at(-1)
  const days = [todayCST(), prior].filter(Boolean)
  $('#reportDays').innerHTML = days.map((d) => `<button type="button" data-day="${d}" class="${d === day ? 'is-on' : ''}">${d === todayCST() ? '今日' : '上个有记录日'} <span class="num">${d.slice(5)}</span></button>`).join('')
  const body = $('#reportBody')
  body.innerHTML = `<div class="empty">${ic('radio')}<span>正在生成日报</span></div>`
  try {
    const data = await api('api/report?day=' + encodeURIComponent(day))
    if (version !== reportVersion) return
    reportData = data
    $('#btnReportPrint').disabled = $('#btnReportMd').disabled = false
    body.innerHTML = reportHtml(reportData)
  } catch (e) {
    if (version !== reportVersion) return
    body.innerHTML = `<div class="empty">${ic('alert')}<span>${esc(e.message)}</span></div>`
  }
}
function reportHtml(r) {
  const s = r.stats
  const tiles = [['提示', s.total], ['待复核', s.pending, 'amber'], ['已确认', s.confirmed, 'sky'], ['误报', s.false_positive], ['已处置', s.resolved, 'green'], ['派巡', s.dispatches], ['回传', s.reports], ['智能研判', s.judgments], ['人工覆写', s.overrides], ['演练', s.runs], ['交接班', r.handovers.length]]
  const returned = r.returnedDispatches
  const rate = s.dispatches ? Math.round(100 * returned / s.dispatches) + '%' : '—'
  const maxC = Math.max(1, ...r.byCategory.map((c) => c.count)),
    maxP = Math.max(1, ...r.byPoint.map((p) => p.count))
  const bar = (n, max) => `<svg class="meter tone-sky" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true"><rect class="meter-bg" width="100" height="6" rx="3"/><rect class="meter-fg" width="${((100 * n) / max).toFixed(1)}" height="6" rx="3"/></svg>`
  const dist = (rows, max, key) => `<table class="tbl tbl-dist"><thead><tr><th>${key}</th><th>条数</th><th class="w-bar">分布</th></tr></thead><tbody>${rows.map((x) => `<tr><td><span class="mono">${esc(showId(x.id))}</span> ${esc(x.name)}</td><td class="num">${x.count}</td><td>${bar(x.count, max)}</td></tr>`).join('')}</tbody></table>`
  const ops = r.auditLog.filter((e) => e.role !== 'system')
  return `<div class="rep">
    <div class="rep-meta"><span>${esc(r.day)} · 东八区 · 合成演练</span><span>生成于 <time class="num">${hms(r.generatedAt)}</time></span><span>${ic('shield')}处置由值班人员确认</span><span>提示按入队日统计，操作按发生日统计</span></div>
    <div class="rep-tiles">${tiles.map(([k, v, t]) => `<div class="rep-tile${t ? ' tone-' + t : ''}"><span>${k}</span><b class="num">${v}</b></div>`).join('')}<div class="rep-tile tone-green rep-rate"><span>当日派巡回传率</span><b class="num">${rate}</b><small class="num">${returned}/${s.dispatches}</small></div></div>
    <div class="rep-two"><section><h4>九类分布</h4><div class="table-wrap">${dist(r.byCategory, maxC, '感知类别')}</div></section><section><h4>点位统计</h4><div class="table-wrap">${dist(r.byPoint, maxP, '点位')}</div></section></div>
    <section><h4>处置明细 <span class="num">${r.alerts.length}</span></h4><div class="table-wrap"><table class="tbl"><thead><tr><th>时刻</th><th>编号</th><th>点位</th><th>提示</th><th>状态</th><th>AI 建议</th><th>人工覆写</th><th>派巡</th></tr></thead><tbody>${
      r.alerts.map((a) => `<tr><td class="num">${hm(a.createdAt)}</td><td class="mono">${esc(showId(a.id))}</td><td>${esc(a.pointName)}</td><td>${esc(a.categoryName)}</td><td>${badge(STATUS[a.status]?.label || a.status, STATUS[a.status]?.tone || 'muted')}</td><td>${esc(reading(a.judgment?.verdict_label || '—'))}</td><td>${esc(reading(a.override?.overrideDecision || '—'))}</td><td class="mono">${esc(showId(a.dispatch?.unitId) || '—')}</td></tr>`).join('') || '<tr><td colspan="8" class="empty-cell">当日暂无提示</td></tr>'
    }</tbody></table></div></section>
    <section><h4>交接班</h4>${handoverRows(r.handovers)}</section>
    <section><h4>当前巡逻组</h4><div class="rep-units">${r.patrolUnits.map((u) => `<span class="rep-unit"><b class="num">${esc(showId(u.id))}</b>${esc(u.name)}<em>${esc({ available: '空闲', dispatched: '待接单', accepted: '出发中', arrived: '现场处置' }[u.status] || u.status)}</em></span>`).join('')}</div></section>
    <section><h4>处置与复核记录 <span class="num">${ops.length}</span></h4><ol class="audit-list rep-audit">${ops.slice().reverse().map((e) => `<li><time class="num">${hms(e.at)}</time><span class="who">${esc(ROLE[e.role] || e.role)}</span><b>${esc(ACTION[e.action] || '值班操作')}</b><span class="what">${esc(showId(e.alertId || e.captureId))} ${esc(taskLabel(e))}</span></li>`).join('') || '<li class="empty-row">当日暂无人工操作</li>'}</ol></section>
  </div>`
}

// ---------- 扫码 ----------
function openQr() {
  const href = new URL('./?role=patrol', location.href).href
  const box = $('#qrBox')
  if (typeof window.SAIG_QR_SVG === 'function') box.innerHTML = window.SAIG_QR_SVG(href, { border: 2, color: '#0F172A', background: '#FFFFFF', label: '巡逻端二维码' })
  else box.textContent = '二维码组件未载入'
  $('#qrUrl').textContent = href
  $('#lnkQrOpen').href = href
  $('#dlgQr').showModal()
}

// ---------- 参数配置 ----------
const POLYS = {
  默认四边形: [[0.16, 0.5], [0.63, 0.29], [0.89, 0.56], [0.39, 0.84]],
  收窄巷道: [[0.3, 0.35], [0.7, 0.35], [0.62, 0.9], [0.38, 0.9]],
  全幅步行区: [[0.05, 0.4], [0.95, 0.4], [0.95, 0.95], [0.05, 0.95]],
}
let polyDraft = null
function drawPoly(poly) {
  $('#cfgPolyPrev').innerHTML = `<rect class="zone-bg" width="160" height="90" rx="4"/><polygon class="zone-poly" points="${poly.map(([x, y]) => (x * 160).toFixed(1) + ',' + (y * 90).toFixed(1)).join(' ')}"/>`
}
function fillConfig() {
  const c = S.state.config
  $('#cfgApproval').checked = !!S.state.automation?.requireApproval
  const t = c.module01.thresholds
  $('#cfgBlue').value = t.blue
  $('#cfgYellow').value = t.yellow
  $('#cfgOrange').value = t.orange
  $('#cfgRed').value = t.red
  $('#cfgSpeed').value = c.module02.speedLimit
  polyDraft = c.module02.polygon
  drawPoly(polyDraft)
  $('#cfgPolyPresets').innerHTML = Object.keys(POLYS).map((k) => `<button type="button" data-poly="${k}">${k}</button>`).join('')
  $('#cfgWlOn').checked = c.module05.whitelistEnabled
  $('#cfgZoneQueue').checked = c.module05.zones.includes('queue')
  $('#cfgZoneShow').checked = c.module05.zones.includes('show')
  $('#cfgWlStart').value = c.module05.start
  $('#cfgWlEnd').value = c.module05.end
  $('#cfgMaskOn').checked = c.module08.enabled
  $('#cfgMaskStart').value = c.module08.start
  $('#cfgMaskEnd').value = c.module08.end
  $('#cfgMaskStay').value = c.module08.minStaySec
  document.querySelector('.cfg-08').classList.toggle('is-on', c.module08.enabled)
  for (const m of ['01', '02', '05', '08']) $('#cfgMsg' + m).textContent = ''
}
function openDrawer(open) {
  const d = $('#drawerConfig')
  if (open) fillConfig()
  d.classList.toggle('is-open', open)
  d.setAttribute('aria-hidden', String(!open))
  $('#scrim').hidden = !open
  $('#btnConfig').classList.toggle('is-on', open)
  if (open) $('#btnDrawerClose').focus()
}
async function saveConfig(mod, btn) {
  const n = (id) => Math.round(+$(id).value)
  let body
  if (mod === '01') {
    body = { thresholds: { blue: n('#cfgBlue'), yellow: n('#cfgYellow'), orange: n('#cfgOrange'), red: n('#cfgRed') } }
    const v = Object.values(body.thresholds)
    if (v.some((x, i) => !(x >= 1) || (i && x <= v[i - 1]))) return ($('#cfgMsg01').textContent = '四级阈值需为严格递增的正整数')
  }
  if (mod === '02') body = { speedLimit: n('#cfgSpeed'), polygon: polyDraft }
  if (mod === '05') body = { whitelistEnabled: $('#cfgWlOn').checked, zones: [$('#cfgZoneQueue').checked && 'queue', $('#cfgZoneShow').checked && 'show'].filter(Boolean), start: $('#cfgWlStart').value, end: $('#cfgWlEnd').value }
  if (mod === '08') body = { enabled: $('#cfgMaskOn').checked, start: $('#cfgMaskStart').value, end: $('#cfgMaskEnd').value, minStaySec: n('#cfgMaskStay') }
  setBusy(btn, true)
  try {
    await api('api/config/' + mod, { method: 'PUT', body })
    await refresh('config')
    fillConfig()
    $('#cfgMsg' + mod).textContent = '已保存 · ' + hms(Date.now())
    toast('#' + mod + ' 参数已持久化', 'ok')
  } catch (e) {
    $('#cfgMsg' + mod).textContent = e.message
  } finally {
    setBusy(btn, false)
  }
}
async function resetLedger() {
  const ok = await confirmBox({ title: '恢复初始演练台账？', text: '告警、抓拍复核、巡逻状态与参数将恢复为种子数据；全局审计链保留并记录本次重置。', ok: '确认重置' })
  if (!ok) return
  try {
    await api('api/reset', { method: 'POST', body: {} })
    S.traceOverlay = null
    await refresh('reset')
    openDrawer(false)
    toast('演练台账已恢复初始状态', 'ok')
  } catch (e) {
    report(e)
  }
}

function bindChrome() {
  $('#viewNav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]')
    if (b) go(b.dataset.view)
  })
  $('#pillPending').addEventListener('click', () => {
    go('command')
    setStatusFilter('pending')
  })
  for (const link of [$('#btnAlertsCsv'), $('#btnAuditCsv')]) {
    link.onclick = async event => {
      event.preventDefault()
      try {
        const result = await window.DutyNet.request(link.href)
        if (!result.ok) throw Error('暂时无法导出，请检查登录状态后重试')
        const href = URL.createObjectURL(await result.blob())
        const anchor = Object.assign(document.createElement('a'), { href, download: link.download })
        anchor.click()
        setTimeout(() => URL.revokeObjectURL(href), 1000)
      } catch (error) { report(error) }
    }
  }
  $('#btnReport').addEventListener('click', () => {
    $('#dlgReport').showModal()
    loadReport(reportDay)
  })
  $('#reportDays').addEventListener('click', (e) => {
    const b = e.target.closest('[data-day]')
    if (b) loadReport(b.dataset.day)
  })
  $('#reportDate').addEventListener('change', (e) => e.target.value && loadReport(e.target.value))
  $('#btnReportMd').addEventListener('click', async (e) => {
    const btn = e.currentTarget
    setBusy(btn, true)
    try {
      download('值班日报-' + reportDay + '.md', await api('api/report?day=' + encodeURIComponent(reportDay) + '&format=md', { text: true }))
    } catch (err) {
      report(err)
    } finally {
      setBusy(btn, false)
    }
  })
  $('#btnReportPrint').addEventListener('click', () => {
    if (!reportData) return
    const area = $('#printArea')
    area.innerHTML = `<h1>江岸平安街区 · 值班日报</h1>` + $('#reportBody').innerHTML
    document.body.classList.add('printing')
    window.print()
  })
  window.addEventListener('afterprint', () => {
    document.body.classList.remove('printing')
    $('#printArea').innerHTML = ''
  })
  $('#btnQr').addEventListener('click', openQr)
  $('#moreQr').addEventListener('click', openQr)
  $('#btnCopyUrl').addEventListener('click', async () => {
    const t = $('#qrUrl').textContent
    try {
      await navigator.clipboard.writeText(t)
      toast('地址已复制', 'ok')
    } catch {
      const range = document.createRange()
      range.selectNodeContents($('#qrUrl'))
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      toast('已选中地址，可手动复制', 'info')
    }
  })
  document.querySelectorAll('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()))
  document.querySelectorAll('dialog').forEach((d) =>
    d.addEventListener('click', (e) => {
      if (e.target === d) d.close()
    }),
  )
  $('#btnConfig').addEventListener('click', () => openDrawer(!$('#drawerConfig').classList.contains('is-open')))
  $('#btnDrawerClose').addEventListener('click', () => openDrawer(false))
  $('#scrim').addEventListener('click', () => openDrawer(false))
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if ($('#drawerConfig').classList.contains('is-open')) openDrawer(false)
      menu(false)
    }
  })
  $('#drawerConfig').addEventListener('click', (e) => {
    const s = e.target.closest('[data-save]')
    if (s) return saveConfig(s.dataset.save, s)
    const p = e.target.closest('[data-poly]')
    if (p) {
      polyDraft = POLYS[p.dataset.poly]
      drawPoly(polyDraft)
      $('#cfgMsg02').textContent = '预设已选，保存后生效'
    }
  })
  $('#cfgMaskOn').addEventListener('change', (e) => document.querySelector('.cfg-08').classList.toggle('is-on', e.target.checked))
  $('#btnResetDrawer').addEventListener('click', resetLedger)
  const menu = (open) => {
    $('#moreMenu').hidden = !open
    $('#btnMore').setAttribute('aria-expanded', String(open))
  }
  const mobile = $('#navMobile')
  for (const b of document.querySelectorAll('#viewNav [data-view]')) {
    const name = b.dataset.view
    if (S.locked && ['split','patrol'].includes(name)) continue
    const item = document.createElement('button')
    item.className = 'menu-item'
    item.type = 'button'
    item.dataset.go = name
    item.setAttribute('role','menuitem')
    item.innerHTML = b.innerHTML
    if (name === 'split') item.querySelector('span').textContent = '演示模式 · 双端联动'
    item.onclick = () => { go(name); window.scrollTo(0,0) }
    mobile.append(item)
  }
  for (const [label, icon, action] of [['参数配置','sliders',() => openDrawer(true)],
      ['岗位与数据','building',() => window.SaigEnterprise?.open('auth')]]) {
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'menu-item'
    b.setAttribute('role','menuitem')
    b.innerHTML = ic(document.getElementById('i-' + icon) ? icon : 'shield') + label
    b.onclick = action
    mobile.append(b)
  }
  $('#moreMenu').addEventListener('click', event => { if (event.target.closest('.menu-item')) menu(false) })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !$('#moreMenu').hidden) { menu(false); $('#btnMore').focus() }
  })
  $('#btnMore').addEventListener('click', (e) => {
    e.stopPropagation()
    menu($('#moreMenu').hidden)
  })
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.menu-wrap')) menu(false)
  })
  $('#btnResetMenu').addEventListener('click', () => {
    menu(false)
    resetLedger()
  })
  $('#btnHealth').addEventListener('click', async () => {
    menu(false)
    try {
      const h = await api('api/health')
      toast(h.ok ? '服务已连接' : '连接异常', 'ok')
    } catch (e) {
      report(e)
    }
  })
  onLive((v) => {
    const el = $('#liveState')
    el.dataset.state = v
    const t = v === 'live' ? '在线' : v === 'offline' ? '离线' : '同步中'
    el.querySelector('.live-t').textContent = t
    el.title = '实时同步：' + t
  })
}

async function boot() {
  if (!await sessionGate()) return
  const immersive = S.role === 'patrol'
  if (immersive) {
    document.body.classList.add('role-patrol')
    view = 'patrol'
  }
  patrolMain = createPatrol($('#patrolMain'), { immersive })
  if (!immersive) {
    bindChrome()
    initDuty()
    initCommand({ go })
    initSynth({ go })
    initTrace()
    patrolSplit = createPatrol($('#patrolSplit'))
    split = initSplit($('#splitCmd'), patrolSplit, { openQr })
    subscribe(renderTop)
  }
  go(view, { push: false })
  try {
    const [, sc] = await Promise.all([refresh('boot'), immersive ? null : api('api/synth/scenarios')])
    S.scenarios = sc
  } catch (e) {
    failure(e)
    return
  }
  document.body.classList.remove('is-booting')
  $('#boot').hidden = true
  go(view, { push: false })
  connectEvents()
}
boot().catch(failure);

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: '#topbar .ent-slot',
      hideFloatingTrigger: true,
      theme: 'light',
      patrolUnits: () => S.state?.patrolUnits || [],
      csvActions: [
      { id: 'alerts', label: '巡检告警台账', exportUrl: './api/export/alerts.csv' },
      { id: 'audit', label: '安全审计日志', exportUrl: './api/export/audit.csv' }
      ]
    });
  };
  if (window.SaigEnterprise) bootEnt();
  else window.addEventListener('DOMContentLoaded', bootEnt, { once: true });
})();

// 仅在展厅未注入对话时加载同站作品导览，分屏里的子页面共用外层入口。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
