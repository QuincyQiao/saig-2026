import { reading } from './labels.mjs'
// 巡逻手机端组件：接单出发 → 到达现场 → 选卡回传，经 SSE 与指挥席同步
import { signOut } from './duty.js'
import { S, api, url, showId, confirmBox, refresh, subscribe, onLive, esc, ic, hm, ago, toast, report, badge, sevBadge, setBusy, cleanNote, alertOf, unitOf, cat, UNIT_STATUS, DISPATCH, STATUS } from './core.js'

const KEY = 'saig.t01.patrolUnit'
const NEXT = {
  dispatched: { action: 'accept', label: '接单出发', icon: 'nav' },
  accepted: { action: 'arrive', label: '到达现场', icon: 'pin' },
  arrived: { action: 'report', label: '提交现场核验回传', icon: 'send' },
}

export function createPatrol(root, { immersive = false } = {}) {
  const P = { unit: null, card: null, lastAlert: undefined, busy: false }
  const q = new URLSearchParams(location.search).get('unit')
  P.unit = /^U-0[1-3]$/.test(q || '') ? q : null
  try {
    P.unit ||= localStorage.getItem(KEY)
  } catch {
    /* 隐私模式下忽略 */
  }
  root.innerHTML = `<div class="pt${immersive ? ' pt-immersive' : ''}">
    <header class="pt-head">
      <div class="pt-brand"><svg class="pt-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l10.4 4v8.2c0 6.3-4.3 11.4-10.4 13.8C9.9 26.6 5.6 21.5 5.6 15.2V7z" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="1.7" stroke-linejoin="round"/><circle cx="16" cy="15.4" r="5.6" fill="none" stroke="#93C5FD" stroke-width="1.3"/><path d="M16 15.4l4.2-3.8" stroke="#1D4ED8" stroke-width="1.7" stroke-linecap="round"/><circle cx="16" cy="15.4" r="1.4" fill="#1D4ED8"/></svg>
        <div><b>江岸智巡 · 巡逻端</b><small data-r="unitName"></small></div></div>
      <span class="live" data-r="live"><i></i><span class="live-t">实时</span></span>
      ${S.locked && immersive ? '<button class="btn btn-sm" type="button" data-sign-out>退出</button>' : ''}
    </header>
    <div class="pt-units" data-r="units" role="tablist" aria-label="值勤巡逻组"></div>
    <div class="pt-body">
      <div data-r="task"></div>
      <div class="pt-report" data-r="reportBox" hidden>
        <h4>${ic('shield')}选择现场核验卡</h4>
        <div class="pt-cards" data-r="cards"></div>
        <textarea data-r="note" maxlength="140" rows="2" placeholder="现场简报（选填，140 字内）" aria-label="现场简报"></textarea>
      </div>
      <div class="pt-cta" data-r="cta"></div>
      <section class="pt-hist"><h4>${ic('history')}本组近期任务</h4><div data-r="hist"></div></section>
      <p class="pt-foot">${ic('lock')}合成演练 · 处置由指挥席人工结案</p>
    </div>
  </div>`
  const r = (n) => root.querySelector(`[data-r="${n}"]`)
  const live = r('live')
  const setLive = (v) => {
    live.dataset.state = v
    live.querySelector('.live-t').textContent = v === 'live' ? '实时' : v === 'offline' ? '离线' : '连接中'
  }
  setLive(S.live)
  onLive(setLive)

  function setUnit(id) {
    if (!id || id === P.unit) return
    P.unit = id
    P.card = null
    P.lastAlert = undefined
    r('note').value = ''
    try {
      localStorage.setItem(KEY, id)
    } catch {
      /* 忽略 */
    }
    render()
  }

  function render() {
    if (!S.state) return
    const units = S.state.patrolUnits
    if (!units.some((u) => u.id === P.unit)) P.unit = (units.find((u) => u.alertId) || units[0]).id
    const unit = unitOf(P.unit)
    r('unitName').textContent = showId(unit.id) + ' ' + unit.name
    r('units').innerHTML = units
      .map((u) => {
        const st = UNIT_STATUS[u.status] || UNIT_STATUS.available
        return `<button type="button" role="tab" class="pt-unit${u.id === P.unit ? ' is-on' : ''}" data-unit="${u.id}" aria-selected="${u.id === P.unit}"><b class="num">${showId(u.id)}</b><span><i class="dot tone-${st.tone}"></i>${st.label}</span></button>`
      })
      .join('')
    const a = unit.alertId ? alertOf(unit.alertId) : null
    const d = a?.dispatch?.unitId === unit.id ? a.dispatch : null
    if (P.lastAlert !== undefined && a && P.lastAlert !== a.id) {
      toast(`${showId(unit.id)} 收到新任务 · ${a.pointName}`, 'info', 3200)
      root.querySelector('.pt').classList.add('has-new')
      setTimeout(() => root.querySelector('.pt')?.classList.remove('has-new'), 1600)
    }
    if (P.lastAlert !== (a?.id || null)) {
      r('note').value = ''
      P.card = null
    }
    P.lastAlert = a?.id || null
    const task = r('task')
    if (a && d) {
      const c = cat(a.module)
      const at = (s) => d.reports?.find((x) => x.status === s)?.at
      const order = ['dispatched', 'accepted', 'arrived', 'reported']
      const idx = order.indexOf(d.status)
      const steps = [['派发', d.at], ['接单', at('accepted')], ['到场', at('arrived')], ['回传', at('reported')]]
      task.innerHTML = `<article class="pt-task">
        <div class="pt-task-top">${badge(DISPATCH[d.status] || d.status, d.status === 'dispatched' ? 'amber' : 'sky')}${sevBadge(a.severity)}<span class="pt-ago num">${ago(d.at)}</span></div>
        <figure class="shot shot-pt"><img ${window.DutyNet.attr()}="${esc(url(a.shotUrl))}" alt="合成演练抓拍" decoding="async"><figcaption class="shot-tag"><span>${ic('lock')}合成演练画面</span></figcaption></figure>
        <h3><span class="code num">${esc(showId(a.id))}</span>${esc(c?.name || a.categoryName)}</h3>
        <div class="pt-where">${ic('pin')}<b>${esc(a.pointName)}</b><span class="mono">${esc(showId(a.camera))}</span></div>
        <p class="pt-sum">${esc(reading(a.summary))}</p>
        ${d.note ? `<div class="pt-note">${ic('flag')}<div><small>指挥席备注</small><span>${esc(reading(d.note))}</span></div></div>` : ''}
        <ol class="steps-row pt-steps">${steps.map(([l, t], i) => `<li class="${i <= idx ? 'is-done' : ''}${i === idx + 1 ? ' is-next' : ''}"><i></i><span>${l}</span><time class="num">${t ? hm(t) : '—'}</time></li>`).join('')}</ol>
      </article>`
      const nx = NEXT[d.status]
      r('reportBox').hidden = d.status !== 'arrived'
      if (d.status === 'arrived') {
        r('cards').innerHTML = S.state.patrolCards
          .map((c) => `<button type="button" class="pt-kcard${P.card === c.id ? ' is-on' : ''}" data-card="${c.id}" aria-pressed="${P.card === c.id}"><span class="mono">${showId(c.id)}</span><b>${esc(c.name)}</b></button>`)
          .join('')
      }
      r('cta').innerHTML = nx ? `<button type="button" class="btn btn-primary btn-xl" data-step="${nx.action}"${nx.action === 'report' && !P.card ? ' disabled' : ''}>${ic(nx.icon)}${nx.label}</button>` : ''
    } else {
      r('reportBox').hidden = true
      P.card = null
      task.innerHTML = `<div class="pt-idle">${ic('radio', 'pt-idle-ic')}<b>待命中</b><span>指挥席派单后将自动推送到本机</span></div>`
      r('cta').innerHTML = ''
    }
    const hist = S.state.alerts
      .filter((x) => x.dispatch?.unitId === unit.id && x.id !== a?.id)
      .sort((x, y) => Date.parse(y.dispatch.at) - Date.parse(x.dispatch.at))
      .slice(0, 4)
    r('hist').innerHTML = hist.length
      ? hist
          .map((x) => {
            const card = x.dispatch.reports?.find((rp) => rp.cardId)?.cardId
            const cn = card ? S.state.patrolCards.find((c) => c.id === card)?.name : ''
            return `<div class="pt-h"><span class="code num">${esc(showId(x.id))}</span><div><b>${esc(x.pointName)}</b><small>${cn ? '核验：' + esc(cn) + ' · ' : ''}${hm(x.dispatch.at)}</small></div>${badge(STATUS[x.status]?.label || x.status, STATUS[x.status]?.tone || 'muted')}</div>`
          })
          .join('')
      : `<div class="empty-mini">暂无记录</div>`
  }

  async function step(btn) {
    const unit = unitOf(P.unit)
    const a = unit?.alertId && alertOf(unit.alertId)
    if (!a || P.busy) return
    const action = btn.dataset.step
    const body = { unitId: unit.id, action }
    if (action === 'report') {
      if (!P.card) return toast('请先选择现场核验卡', 'warn')
      body.cardId = P.card
      const note = cleanNote(r('note').value)
      if (note) body.note = note
    }
    if (action === 'report' && !await confirmBox({ title:'确认回传现场情况',
      text:['事件 ' + showId(a.id), a.pointName, S.state.patrolCards.find(c => c.id === P.card)?.name, body.note].filter(Boolean).join(' · '),
      ok:'确认回传', tone:'primary' })) return
    P.busy = true
    setBusy(btn, true)
    try {
      await api(`api/alerts/${a.id}/patrol-report`, { method: 'POST', body })
      toast({ accept: '已接单出发', arrive: '已到达现场', report: '核验结果已回传指挥席' }[action], 'ok')
      if (action === 'report') {
        P.card = null
        r('note').value = ''
      }
      await refresh('patrol')
    } catch (e) {
      report(e)
    } finally {
      P.busy = false
      setBusy(btn, false)
    }
  }

  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-sign-out]')) return signOut()
    const u = e.target.closest('[data-unit]')
    if (u) return setUnit(u.dataset.unit)
    const c = e.target.closest('[data-card]')
    if (c) {
      P.card = c.dataset.card
      root.querySelectorAll('[data-card]').forEach((b) => {
        b.classList.toggle('is-on', b === c)
        b.setAttribute('aria-pressed', String(b === c))
      })
      const go = root.querySelector('[data-step="report"]')
      if (go) go.disabled = false
      return
    }
    const s = e.target.closest('[data-step]')
    if (s) step(s)
  })
  subscribe(render)
  return { render, setUnit, get unit() {
    return P.unit
  } }
}
