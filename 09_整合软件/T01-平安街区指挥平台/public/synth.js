// 视图 2：九维演练舱
import { sampleQuery } from './labels.mjs'
import { S, showId, visibleMetric, api, refresh, subscribe, esc, ic, pct, fix, hms, toast, report, badge, sevBadge, setBusy, ENUM, gate08, cleanNote } from './core.js'
import { judgeCard, viz, afterViz, facts } from './widgets.js'
import { selectAlert, setStatusFilter } from './command.js'

const $ = (s) => document.querySelector(s)
const Y = { mod: '#01', by: {}, result: null, judge: null, judging: false, pushed: null, running: false }
let goView = () => {}

const sc = () => S.scenarios?.scenarios || []
const scOf = (code) => sc().find((s) => s.module === code)

const OPT = {
  vehicleType: [['ebike', '电动自行车', 1], ['bicycle', '自行车', 1], ['scooter', '滑板车', 1], ['motorcycle', '摩托车', 1], ['car', '小汽车', 1], ['pedestrian', '行人', 0]],
  postureType: [['fall', '跌倒', 1], ['squat', '蹲下', 0], ['sit', '坐下', 0], ['tie_shoe', '系鞋带', 0]],
  motionType: [['conflict', '冲突', 1], ['hug', '拥抱', 0], ['dance', '跳舞', 0], ['playful', '打闹', 0]],
  mode: [['surge', '通道突增', 1], ['loiter', '街角围聚', 1], ['whitelist_queue', '白名单排队', 0], ['whitelist_show', '白名单表演', 0]],
  itemType: [['prop_blade', '长刀道具', 1], ['umbrella', '雨伞', 0], ['selfie_stick', '自拍杆', 0], ['baguette', '法棍', 0], ['fan', '扇子', 0]],
  caseType: [['full_mask_stay', '全脸遮挡久留', 1], ['oversize_parcel', '超大包裹', 1], ['hanfu', '常规通行一', 0], ['cosplay', '常规通行二', 0], ['cap_mask', '局部遮挡', 0]],
}

function defaults(code) {
  const s = scOf(code)
  const p = structuredClone(s?.params || {})
  const suggested = S.state.alerts.find(a => a.module === code)?.pointId || S.state.points[0]?.id
  const base = { pointId: ['#07', '#09'].includes(code) ? '' : suggested, seed: crypto.getRandomValues(new Uint32Array(1))[0] }
  if (code === '#01') {
    p.thresholds = { ...(S.state?.config?.module01?.thresholds || p.thresholds) }
    p.override = false
  }
  if (code === '#05') p.captureTime ??= hms(Date.now()).slice(0,5)
  if (code === '#08') p.captureTime = S.state?.config?.module08?.start || hms(Date.now()).slice(0,5)
  return { ...base, ...p }
}
const P = () => (Y.by[Y.mod] ||= defaults(Y.mod))

// ---------- 表单 ----------
const out = (name, v, unit = '') => `<b class="num" data-out="${name}">${esc(v)}${unit}</b>`
function range(name, label, min, max, step, v, unit = '') {
  return `<label class="field"><span>${label} ${out(name, v, unit)}</span><input type="range" name="${name}" min="${min}" max="${max}" step="${step}" value="${v}" data-unit="${unit}"></label>`
}
function choice(name, label, v) {
  const opts = OPT[name]
  const grp = (hit) =>
    opts
      .filter((o) => !!o[2] === hit)
      .map(([k, l]) => `<button type="button" class="opt${v === k ? ' is-on' : ''}${hit ? ' opt-hit' : ' opt-ctl'}" data-name="${name}" data-v="${k}" aria-pressed="${v === k}">${esc(l)}</button>`)
      .join('')
  return `<div class="field"><span>${label}</span><div class="optgroup"><span class="og-k">提示样例</span>${grp(true)}</div><div class="optgroup"><span class="og-k">对照样例</span>${grp(false)}</div></div>`
}
const toggle = (name, label, on) => `<label class="switch"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span></span>${label}</label>`
const timeF = (name, label, v) => `<label class="field"><span>${label}</span><input type="time" name="${name}" value="${esc(v || '')}"></label>`

function formHtml() {
  const code = Y.mod,
    p = P()
  const pts = S.state.points
  const head = `<div class="field-row">
    <label class="field"><span>点位</span><select name="pointId">${['#07', '#09'].includes(code) ? `<option value="">自动（按命中点位）</option>` : ''}${pts.map((x) => `<option value="${x.id}"${p.pointId === x.id ? ' selected' : ''}>${esc(showId(x.id))} ${esc(x.name)}</option>`).join('')}</select></label>
    <label class="field field-seed"><span>演练编号</span><span class="seed-row"><input type="number" name="seed" min="0" max="4294967295" step="1" value="${p.seed}"><button type="button" class="icon-btn" data-shuffle title="更换演练编号">${ic('shuffle')}</button></span></label>
  </div>`
  let body = ''
  switch (code) {
    case '#01': {
      const t = p.thresholds
      body =
        range('peopleCount', '客流人数', 0, 300, 1, p.peopleCount, ' 人') +
        `<div class="presets">${[['quiet', '平峰', 12], ['default', '默认', 92], ['peak', '高峰', 140]].map(([k, l, n]) => `<button type="button" class="chip" data-preset-n="${n}">${l} <b class="num">${n}</b></button>`).join('')}</div>` +
        toggle('override', '临时覆盖四级阈值', p.override) +
        `<div class="thr-grid"${p.override ? '' : ' hidden'} data-thr>${['blue', 'yellow', 'orange', 'red'].map((k) => `<label class="field"><span class="lv lv-${k}">${{ blue: '蓝', yellow: '黄', orange: '橙', red: '红' }[k]}级</span><input type="number" name="thr.${k}" min="1" max="10000" value="${t[k]}"></label>`).join('')}</div>`
      break
    }
    case '#02': {
      const c = S.state.config.module02
      body = choice('vehicleType', '车型', p.vehicleType) + range('speedKmh', '车速', 0, 80, 1, p.speedKmh, ' km/h') + toggle('inRestrictedZone', '位于禁行区内', p.inRestrictedZone) + `<p class="hint-line">${ic('info')}非机动车限速 <b class="num">${c.speedLimit}</b> km/h · 禁行区 ${c.polygon.length} 顶点（参数配置）</p>`
      break
    }
    case '#03':
      body = choice('postureType', '姿态', p.postureType) + range('durationSec', '持续时长（超过 10 秒提示）', 0, 60, 1, p.durationSec, ' 秒')
      break
    case '#04':
      body = choice('motionType', '动作类型', p.motionType) + range('intensity', '动作强度', 0, 1, 0.01, p.intensity) + range('participants', '参与人数', 1, 12, 1, p.participants, ' 人')
      break
    case '#05': {
      const c = S.state.config.module05
      body = choice('mode', '聚集模式', p.mode) + range('crowdPeak', '峰值人数', 0, 300, 1, p.crowdPeak, ' 人') + `<div class="field-row">${timeF('captureTime', '抓拍时刻', p.captureTime)}<div class="field field-sw">${toggle('whitelistEnabled', '白名单启用', p.whitelistEnabled)}</div></div><p class="hint-line">${ic('info')}白名单时段 <b class="num">${esc(c.start)}–${esc(c.end)}</b> · ${c.zones.map((z) => ENUM.zone[z]).join('、') || '无区域'}</p>`
      break
    }
    case '#06':
      body = choice('itemType', '物品类型', p.itemType) + range('reflectivity', '反光度', 0, 1, 0.01, p.reflectivity)
      break
    case '#07': {
      const s = scOf('#07')
      const caps = S.state.captures
      body = `<label class="field"><span>跨镜目标</span><select name="targetKey"><optgroup label="轨迹组">${(s.targets || []).map((t) => `<option value="${t}"${p.targetKey === t ? ' selected' : ''}>${esc(showId(t))}</option>`).join('')}</optgroup><optgroup label="参考抓拍">${caps.map((c) => `<option value="${c.id}"${p.targetKey === c.id ? ' selected' : ''}>${esc(showId(c.id))} · ${c.time} · ${esc(c.pointName)} · ${esc(c.upper + c.garment)}</option>`).join('')}</optgroup></select></label>` + range('camerasCount', '参与镜头', 4, 9, 1, p.camerasCount, ' 路') + `<p class="hint-line">${ic('eye-off')}纯外观特征 · 顶部 22% 匿名遮蔽 · 零人脸</p>`
      break
    }
    case '#08': {
      const c = S.state.config.module08,
        g = gate08()
      body =
        `<div class="gate-card tone-${g.tone}">
          <div class="gate-row">${ic('power')}<div class="gate-txt"><b>审慎提示 · ${esc(g.label)}</b><small class="num">生效 ${esc(c.start)}–${esc(c.end)} · 最短停留 ${c.minStaySec} 秒</small></div>
          <label class="switch switch-amber"><input type="checkbox" data-gate-toggle${c.enabled ? ' checked' : ''}><span></span>值班员手动开启</label></div>
          <div class="field-row"><label class="field"><span>生效起</span><input type="time" data-gate="start" value="${esc(c.start)}"></label><label class="field"><span>生效止</span><input type="time" data-gate="end" value="${esc(c.end)}"></label><button type="button" class="btn btn-sm" data-gate-save>保存时段</button></div>
          <p class="cfg-note">${ic('info')}默认关闭，重启自动恢复关闭</p>
        </div>` +
        choice('caseType', '核验场景', p.caseType) +
        range('durationSec', '停留时长', 0, 600, 1, p.durationSec, ' 秒') +
        `<div class="field-row">${timeF('captureTime', '抓拍时刻', p.captureTime)}</div>`
      break
    }
    case '#09': {
      const ex = scOf('#09')?.examples || S.state.examples || []
      body = `<label class="field"><span>中文外观描述</span><textarea name="queryText" rows="3" maxlength="180">${esc(p.queryText)}</textarea></label><div class="examples examples-sm">${ex.map((q) => `<button type="button" class="chip" data-q="${esc(q)}">${esc(sampleQuery(q))}</button>`).join('')}</div>`
      break
    }
  }
  return head + body
}

function renderRail() {
  $('#synthRail').innerHTML = sc()
    .map(
      (s) =>
        `<button type="button" class="rail-item${s.module === Y.mod ? ' is-on' : ''}" data-mod="${s.module}" aria-pressed="${s.module === Y.mod}"><span class="code num">${s.module}</span><span class="rail-name">${esc(s.name.replace(/提示$/, ''))}</span>${s.module === '#08' ? `<span class="badge tone-${gate08().tone}">${esc(gate08().label)}</span>` : ''}</button>`,
    )
    .join('')
}
function renderForm() {
  const s = scOf(Y.mod)
  $('#synthTitle').innerHTML = `<span class="code num">${Y.mod}</span>${esc(s?.name || '')}`
  $('#synthWeight').textContent = '风险权重 ' + (s?.riskWeight ?? '—')
  $('#synthForm').innerHTML = formHtml()
}

function payload() {
  const p = P(),
    code = Y.mod
  const b = { module: code }
  if (p.pointId) b.pointId = p.pointId
  if (Number.isInteger(+p.seed) && String(p.seed) !== '') b.seed = Math.max(0, Math.min(4294967295, Math.floor(+p.seed)))
  const pick = (...k) => k.forEach((x) => (b[x] = p[x]))
  if (code === '#01') {
    b.peopleCount = +p.peopleCount
    if (p.override) b.thresholds = Object.fromEntries(Object.entries(p.thresholds).map(([k, v]) => [k, Math.round(+v)]))
  }
  if (code === '#02') pick('vehicleType', 'speedKmh', 'inRestrictedZone')
  if (code === '#03') pick('postureType', 'durationSec')
  if (code === '#04') pick('motionType', 'intensity', 'participants')
  if (code === '#05') pick('mode', 'crowdPeak', 'whitelistEnabled', 'captureTime')
  if (code === '#06') pick('itemType', 'reflectivity')
  if (code === '#07') pick('targetKey', 'camerasCount')
  if (code === '#08') pick('caseType', 'durationSec', 'captureTime')
  if (code === '#09') b.queryText = String(p.queryText || '').trim()
  for (const k of ['speedKmh', 'durationSec', 'intensity', 'participants', 'crowdPeak', 'reflectivity', 'camerasCount']) if (k in b) b[k] = +b[k]
  return b
}

function scenarioOf(r, q) {
  const metrics = {}
  for (const [k, v] of Object.entries(r.metrics || {})) if ((typeof v === 'number' && Number.isFinite(v)) || typeof v === 'boolean') metrics[k] = v
  for (const k of ['ok', 'syntheticOnly', 'needs_human_review', 'auto_executed']) delete metrics[k]
  if (r.module === '#08') Object.assign(metrics, { caseType: r.metrics.caseType, captureTime: r.metrics.captureTime })
  if (r.module === '#09' && q) metrics.queryText = q
  return { module: r.module, pointId: r.pointId, severity: r.severity, confidence: r.confidence, triggered: r.triggered, metrics }
}

function running(busy) {
  Y.running = busy
  $('#synthForm').inert = $('#synthRail').inert = busy
  setBusy($('#btnPreview'), busy)
  setBusy($('#btnRun'), busy)
  const push = $('#synthResult [data-push]')
  if (push) push.disabled = busy
}
function clearPreview() {
  if (!Y.result) return
  Y.result = Y.judge = Y.pushed = null
  Y.judging = false
  renderResult()
}
function noAlert(r) {
  if (r.gate === 'off') return '值班员尚未开启提示。本次仅展示合成样例。'
  if (r.gate === 'outside') return '抓拍时刻不在生效时段内。'
  if (r.module === '#08') return r.metrics.caseType === 'full_mask_stay' ?
    '持续停留未达到 ' + r.metrics.minStaySec + ' 秒。' : '对照样例不符合这两类提示条件。'
  if (r.metrics.whitelistHit) return '样例命中当前时段的白名单。'
  if (r.module === '#03' && !r.metrics.excluded) return '持续时间未超过 ' + r.metrics.thresholdSec + ' 秒。'
  return '当前观测值未达到提示条件。'
}

async function run({ preview = false } = {}) {
  if (Y.running) return
  const body = payload()
  if (body.module === '#09' && !body.queryText) return toast('请输入外观描述', 'warn')
  running(true)
  try {
    body.pushToBoard = !preview
    const r = await api('api/synth/run', { method: 'POST', body })
    if (r.replayed && r.alertId) {
      await refresh('ingest')
      setStatusFilter('all')
      selectAlert(r.alertId, { review:true })
      goView('command')
      toast('上次操作已成功，已定位原提示', 'ok')
      return
    }
    Y.result = r
    Y.pushed = r.alertId
    if (r.alert) {
      Y.judge = r.alert.judgment
      Y.judging = false
      await refresh('synth')
      renderResult()
      toast(r.alert.workflow?.approval === 'pending' ? '提示已入队，请先审批预案' : '提示已入队，等待人工复核', 'ok')
      return
    }
    Y.judge = null
    if (!r.triggered) {
      Y.judging = false
      renderResult()
      return
    }
    Y.judging = true
    renderResult()
    try {
      Y.judge = await api('api/ai/judge', { method: 'POST', body: { scenario: scenarioOf(r, body.queryText) } })
    } catch (e) {
      Y.judge = null
      if (e.status !== 409) report(e, 'AI 预判未完成')
    }
    Y.judging = false
    renderResult()
  } catch (e) {
    Y.judging = false
    if (e.status === 422) toast('合规拦截：' + e.message, 'warn', 4200)
    else report(e)
  } finally {
    running(false)
  }
}

async function push(btn) {
  const r = Y.result
  if (!r?.suggestedAlert || Y.pushed || btn.disabled || Y.running) return
  running(true)
  setBusy(btn, true)
  try {
    const { alert } = await api('api/alerts/ingest', { method: 'POST', body: r.suggestedAlert })
    Y.pushed = alert.id
    renderResult()
    await refresh('ingest')
    toast('已将预览提示加入队列 · ' + showId(alert.id), 'ok')
    setStatusFilter('all')
    selectAlert(alert.id, { review:true })
    goView('command')
  } catch (e) {
    report(e)
  } finally {
    setBusy(btn, false)
    running(false)
  }
}

function renderResult() {
  const box = $('#synthResult')
  const r = Y.result
  if (!r || r.module !== Y.mod) {
    box.innerHTML = `<div class="panel res-empty">${ic('synth')}<b>${esc(scOf(Y.mod)?.name || '')}</b><span>调整参数后运行合成演练</span></div>` + historyHtml()
    return
  }
  const dets = (r.detections || [])
    .map((d, i) => `<tr><td class="num">${i + 1}</td><td>${esc(visibleMetric(d.label))}</td><td class="mono">${esc(({crowd:'人群',vehicle:'车辆',posture:'姿态',motion:'动作',gathering:'聚集',object:'物品',appearance:'外观',parcel:'大件',stay:'停留',semantic:'外观检索'})[d.kind] || '检测区域')}</td><td class="num">${fix(d.score)}</td><td class="num">${fix(d.x)}</td><td class="num">${fix(d.y)}</td><td class="num">${fix(d.w)}</td><td class="num">${fix(d.h)}</td></tr>`)
    .join('')
  const trig = r.triggered ? badge('触发提示', 'red') : badge('未触发', 'green')
  const pushBtn = r.triggered && r.suggestedAlert
    ? Y.pushed
      ? `<button type="button" class="btn btn-block" data-view-alert>${ic('arrow-right')}已推送 · 在指挥台查看</button>`
      : `<button type="button" class="btn btn-primary btn-block" data-push>${ic('send')}将预览提示加入队列</button>`
    : `<button type="button" class="btn btn-block" disabled>${ic('ban')}未触发 · 不进入告警流</button>`
  box.innerHTML = `
    <div class="res-grid">
      <section class="panel res-shot">
        <header class="panel-head"><h2>${ic('scan')}合成画面<span class="t-sub mono">${esc(r.pointName)}</span></h2><span class="head-note num">演练编号 ${r.seed}</span></header>
        <figure class="shot"><img src="${r.dataUrl}" alt="1920 × 1080 合成演练画面" decoding="async"><figcaption class="shot-tag"><span class="num">1920 × 1080</span><span>${ic('lock')}合成演练画面</span></figcaption></figure>
        <div class="res-status">${trig}${r.triggered ? sevBadge(r.severity) + `<span class="kv">框选置信度 <b class="num">${pct(r.confidence)}%</b></span>` : ''}<span class="kv">${esc(r.pointName)} · <span class="mono">${esc(showId(r.camera))}</span></span>${r.gate ? badge('门控 ' + (ENUM.gate[r.gate] || r.gate), r.gate === 'on' ? 'amber' : 'muted') : ''}</div>
        <p class="res-sum">${esc(visibleMetric(r.summary))}</p>
      </section>
      <section class="panel res-side">
        <header class="panel-head"><h2>${ic('cpu')}${r.triggered ? 'AI 预判建议' : '未入队原因'}</h2></header>
        ${!r.triggered ? `<div class="judge-empty">${ic('info')}<span>${esc(noAlert(r))}</span></div>` : Y.judging ? `<div class="judge-empty">${ic('cpu')}<span>AI 正在预判…</span></div>` : Y.judge ? judgeCard(Y.judge, { title: 'AI 预判', foot: false }) : `<div class="judge-empty">${ic('info')}<span>暂无预判</span></div>`}
        <div class="res-push">${pushBtn}</div>
      </section>
      <section class="panel res-viz"><header class="panel-head"><h2>${ic('layers')}专属指标</h2></header><div class="res-viz-in">${viz(r, { src: r.dataUrl })}${facts(r.metrics)}</div></section>
      <section class="panel res-dets"><header class="panel-head"><h2>${ic('target')}检测框明细</h2><span class="head-note">${r.detections.length} 个 · 归一化坐标</span></header>
        ${dets ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>#</th><th>标签</th><th>类型</th><th>分数</th><th>横坐标</th><th>纵坐标</th><th>宽度</th><th>高度</th></tr></thead><tbody>${dets}</tbody></table></div>` : `<div class="empty-mini">${r.module === '#08' ? '排除样例或门控关闭 · 不产生检测框' : '无检测框'}</div>`}
      </section>
    </div>` + historyHtml()
  afterViz(box, r)
}

function historyHtml() {
  const h = (S.state?.synthHistory || []).slice(0, 8)
  if (!h.length) return ''
  return `<section class="panel res-hist"><header class="panel-head"><h2>${ic('history')}最近演练</h2><span class="head-note">保留最近 200 次</span></header><div class="table-wrap"><table class="tbl"><thead><tr><th>时刻</th><th>模块</th><th>点位</th><th>结果</th><th>摘要</th><th>演练编号</th></tr></thead><tbody>${h
    .map((x) => `<tr><td class="num">${hms(x.at)}</td><td class="num">${esc(x.module)}</td><td class="mono">${esc(showId(x.pointId))}</td><td>${x.triggered ? badge(x.alertId ? '已入队' : '触发', x.alertId ? 'sky' : 'red') : badge('未触发', 'green')}</td><td class="ell">${esc(visibleMetric(x.summary))}</td><td class="num">${x.seed}</td></tr>`)
    .join('')}</tbody></table></div></section>`
}

async function gateSave(patch, msg) {
  if (Y.running) return
  running(true)
  clearPreview()
  try {
    await api('api/config/08', { method: 'PUT', body: patch })
    await refresh('config')
    toast(msg, 'ok')
  } catch (e) {
    report(e)
  } finally { running(false) }
  renderRail()
  renderForm()
}

export function initSynth({ go }) {
  goView = go
  $('#synthRail').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mod]')
    if (!b) return
    Y.mod = b.dataset.mod
    renderRail()
    renderForm()
    renderResult()
  })
  const form = $('#synthForm')
  form.addEventListener('submit', (e) => e.preventDefault())
  form.addEventListener('input', (e) => {
    clearPreview()
    const t = e.target
    if (!t.name) return
    const p = P()
    if (t.name.startsWith('thr.')) p.thresholds[t.name.slice(4)] = +t.value
    else if (t.type === 'checkbox') {
      p[t.name] = t.checked
      if (t.name === 'override') form.querySelector('[data-thr]').hidden = !t.checked
    } else p[t.name] = t.type === 'range' || t.type === 'number' ? (t.value === '' ? '' : +t.value) : t.value
    const o = form.querySelector(`[data-out="${t.name}"]`)
    if (o) o.textContent = t.value + (t.dataset.unit || '')
  })
  form.addEventListener('click', (e) => {
    if (e.target.closest('[data-name],[data-q],[data-shuffle]')) clearPreview()
    const o = e.target.closest('[data-name]')
    if (o) {
      P()[o.dataset.name] = o.dataset.v
      form.querySelectorAll(`[data-name="${o.dataset.name}"]`).forEach((b) => {
        b.classList.toggle('is-on', b === o)
        b.setAttribute('aria-pressed', String(b === o))
      })
      return
    }
    if (e.target.closest('[data-shuffle]')) {
      const v = Math.floor(Math.random() * 4294967295)
      P().seed = v
      form.querySelector('[name="seed"]').value = v
      return
    }
    const pn = e.target.closest('[data-preset-n]')
    if (pn) {
      P().peopleCount = +pn.dataset.presetN
      const r = form.querySelector('[name="peopleCount"]')
      r.value = pn.dataset.presetN
      r.dispatchEvent(new Event('input', { bubbles: true }))
      return
    }
    const q = e.target.closest('[data-q]')
    if (q) {
      P().queryText = sampleQuery(q.dataset.q)
      form.querySelector('[name="queryText"]').value = P().queryText
      return
    }
    if (e.target.closest('[data-gate-save]')) {
      const start = form.querySelector('[data-gate="start"]').value,
        end = form.querySelector('[data-gate="end"]').value
      if (!start || !end) return toast('请填写完整时段', 'warn')
      gateSave({ start, end }, '#08 生效时段已保存')
    }
  })
  form.addEventListener('change', (e) => {
    if (e.target.matches('[data-gate-toggle]')) gateSave({ enabled: e.target.checked }, e.target.checked ? '#08 已由值班员手动开启' : '#08 已关闭')
  })
  $('#btnPreview').addEventListener('click', () => run({ preview: true }))
  $('#btnRun').addEventListener('click', run)
  $('#synthResult').addEventListener('click', (e) => {
    const p = e.target.closest('[data-push]')
    if (p) return push(p)
    if (e.target.closest('[data-view-alert]') && Y.pushed) {
      setStatusFilter('all')
      selectAlert(Y.pushed, { review:true })
      goView('command')
    }
  })
  subscribe((why) => {
    if ($('#view-synth').hidden) return
    renderRail()
    if (why === 'config' || why === 'config_updated') { clearPreview(); renderForm() }
    if (!Y.result || Y.result.module !== Y.mod) renderResult()
    else {
      const h = $('#synthResult .res-hist')
      if (h) h.outerHTML = historyHtml() || '<span hidden></span>'
    }
  })
}

export function enterSynth() {
  if (!S.state || !S.scenarios) return
  renderRail()
  renderForm()
  renderResult()
}
export { cleanNote }
