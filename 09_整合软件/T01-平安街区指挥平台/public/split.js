// 视图 5：双端同屏（左：指挥席精简派单 · 右：巡逻手机端实时联动）
import { S, api, url, showId, confirmBox, refresh, subscribe, esc, ic, hm, pct, toast, report, badge, sevBadge, phaseBadge, setBusy, cleanNote, alertOf, cat, isActive, phase, sortScore, priorityOf, UNIT_STATUS, TIER } from './core.js'

export function initSplit(root, phone, { openQr }) {
  const X = { sel: null }
  root.innerHTML = `<header class="panel-head"><h2>${ic('command')}指挥席 · 派单与告警流</h2><button type="button" class="btn btn-sm" data-qr>${ic('qr')}扫码连手机巡逻端</button></header>
    <div class="sp-units" data-r="units"></div>
    <div class="sp-body">
      <ul class="alist sp-list" data-r="list" role="listbox" aria-label="活跃告警"></ul>
      <div class="sp-detail" data-r="detail"></div>
    </div>
    <div class="sp-ctl" data-r="ctl">
      <div class="note-row"><input type="text" data-r="note" maxlength="140" placeholder="派单备注（选填）" aria-label="派单备注"><select data-r="unit" aria-label="选择巡逻组"></select></div>
      <div class="actions" data-r="btns"></div>
    </div>`
  const r = (n) => root.querySelector(`[data-r="${n}"]`)

  function list() {
    return S.state.alerts.filter((a) => isActive(a)).sort((a, b) => sortScore(b) - sortScore(a))
  }
  function render() {
    if (!S.state || document.getElementById('view-split').hidden) return
    const items = list()
    if (!items.some((a) => a.id === X.sel)) X.sel = items[0]?.id || null
    r('units').innerHTML = S.state.patrolUnits
      .map((u) => {
        const st = UNIT_STATUS[u.status] || UNIT_STATUS.available
        const a = u.alertId && alertOf(u.alertId)
        return `<button type="button" class="sp-unit tone-${st.tone}${phone.unit === u.id ? ' is-on' : ''}" data-unit="${u.id}"><b class="num">${showId(u.id)}</b><span>${esc(u.name)}</span>${badge(st.label, st.tone)}<small>${a ? esc(showId(a.id) + ' ' + a.pointName) : '待命'}</small></button>`
      })
      .join('')
    r('list').innerHTML =
      items
        .map((a) => {
          const pr = priorityOf(a)
          return `<li class="arow tone-${a.severity === 'medium' ? 'amber' : a.severity === 'low' ? 'sky' : 'red'}${a.id === X.sel ? ' is-sel' : ''}" data-id="${a.id}" role="option" aria-selected="${a.id === X.sel}" tabindex="0"><span class="arow-sev"></span><div class="arow-main"><div class="arow-l1"><span class="code num">${esc(showId(a.id))}</span><b>${esc(cat(a.module)?.shortName || '')}</b></div><div class="arow-l2"><span>${esc(a.pointName)}</span><span class="sep">·</span><time class="num">${hm(a.createdAt)}</time></div></div><div class="arow-side">${phaseBadge(a)}${pr != null ? `<span class="prio tone-${TIER[a.judgment.risk_tier]?.tone || 'muted'}"><b class="num">${pr}</b></span>` : ''}</div></li>`
        })
        .join('') || `<li class="empty-row">${ic('check')}暂无活跃告警</li>`
    const a = X.sel && alertOf(X.sel)
    r('detail').innerHTML = a
      ? `<figure class="shot"><img ${window.DutyNet.attr()}="${esc(url(a.shotUrl))}" alt="合成演练画面" decoding="async"><figcaption class="shot-tag"><span>${ic('lock')}合成演练画面</span></figcaption></figure>
        <div class="ad-title"><span class="code num">${esc(showId(a.id))}</span><h3>${esc(cat(a.module)?.name || '')}</h3>${sevBadge(a.severity)}${phaseBadge(a)}</div>
        <div class="ad-meta"><span>${esc(a.pointName)}</span><span class="mono">${esc(showId(a.camera))}</span><span class="mono">${esc(showId(a.id))}</span></div>
        ${a.judgment ? `<div class="sp-judge tone-${TIER[a.judgment.risk_tier]?.tone}">${ic('cpu')}<b>${esc(a.override?.overrideDecision || a.judgment.verdict_label)}</b><span class="num">复核优先级 ${a.judgment.priority_score} 分</span>${a.override ? badge('人工覆写', 'sky') : ''}</div>` : ''}
        ${a.dispatch ? `<div class="sp-disp">${ic('nav')}<b>${esc(showId(a.dispatch.unitId))}</b><span>${esc({ dispatched: '待接单', accepted: '已接单出发', arrived: '已到达现场', reported: '已回传 · 待结案', closed: '已结束' }[a.dispatch.status] || '')}</span></div>` : ''}`
      : `<div class="empty">${ic('check')}<span>暂无活跃告警</span></div>`
    const sel = r('unit')
    const free = S.state.patrolUnits.filter((u) => !u.alertId)
    const prev = sel.value
    sel.innerHTML = S.state.patrolUnits.map((u) => `<option value="${u.id}"${u.alertId ? ' disabled' : ''}>${esc(showId(u.id) + ' ' + u.name)}</option>`).join('')
    sel.value = free.some((u) => u.id === prev) ? prev : free[0]?.id || ''
    const held = a?.workflow?.approval === 'pending'
    const canDispatch = a?.status === 'confirmed' && (!a.dispatch || a.dispatch.status === 'closed')
    sel.hidden = !canDispatch
    r('ctl').hidden = !a
    const buttons = []
    if (a) {
      if (held) buttons.push(`<button type="button" class="btn btn-primary" data-act="approve">${ic('check')}审批预案与通知</button>`)
      else if (a.status === 'pending') buttons.push(`<button type="button" class="btn btn-primary" data-act="confirm">${ic('check')}人工确认</button>`)
      if (canDispatch) buttons.push(`<button type="button" class="btn btn-primary" data-act="dispatch"${free.length ? '' : ' disabled'}>${ic('send')}派发巡逻</button>`)
      if (a.status === 'confirmed' && ['confirmed','reported'].includes(phase(a))) buttons.push(`<button type="button" class="btn btn-success" data-act="resolved">${ic('done')}人工结案</button>`)
      buttons.push(`<button type="button" class="btn" data-act="false_positive">${ic('ban')}标为误报</button>`)
    }
    r('btns').innerHTML = buttons.join('')
  }
  async function act(kind, btn) {
    const a = X.sel && alertOf(X.sel)
    if (!a) return
    let note = cleanNote(r('note').value)
    const unitId = r('unit').value
    const team = kind === 'dispatch' ? S.state.patrolUnits.find(u => u.id === unitId)?.name : ''
    const label = btn.textContent.trim()
    if (!await confirmBox({ title:label, alert:a, note, onNote:kind === 'approve' ? null : v => { note = v; r('note').value = v },
      text:({ confirm:'转为已确认。派巡需另行操作。', dispatch:'将任务派发至' + team + '，等待现场回传。',
        approve:'只放行预案与通知，仍需人工复核。', resolved:'确认已处置，结束本次跟进。', false_positive:'记录为误报并结束跟进。' })[kind],
      ok:label, tone:kind === 'false_positive' ? 'danger' : 'primary' })) return
    if (a.updatedAt !== alertOf(a.id)?.updatedAt || X.sel !== a.id) return toast('记录已更新，请重新核对','warn')
    setBusy(btn, true)
    try {
      if (kind === 'approve') {
        await api(`api/alerts/${a.id}/approve`, { method:'POST', body:{confirm:true} })
        toast('已审批，仍需人工复核', 'ok')
      } else if (kind === 'dispatch') {
        if (!unitId) return toast('暂无空闲巡逻组', 'warn')
        await api(`api/alerts/${a.id}/dispatch`, { method: 'POST', body: note ? { unitId, note } : { unitId } })
        phone.setUnit(unitId)
        toast(`已派发至${team}，等待接单`, 'ok')
      } else {
        await api(`api/alerts/${a.id}/review`, { method: 'POST', body: note ? { action: kind, note } : { action: kind } })
        toast(kind === 'resolved' ? '已人工结案' : kind === 'confirm' ? '已人工确认' : '已标为误报', 'ok')
      }
      r('note').value = ''
      await refresh('split')
    } catch (e) {
      report(e)
    } finally {
      setBusy(btn, false)
    }
  }
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-qr]')) return openQr()
    const u = e.target.closest('[data-unit]')
    if (u) {
      phone.setUnit(u.dataset.unit)
      return render()
    }
    const row = e.target.closest('[data-id]')
    if (row) {
      if (X.sel !== row.dataset.id) r('note').value = ''
      X.sel = row.dataset.id
      return render()
    }
    const b = e.target.closest('[data-act]')
    if (b) act(b.dataset.act, b)
  })
  subscribe(render)
  return { render }
}
