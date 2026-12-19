import { reading } from './labels.mjs'
// 两个岗位共用登录。商业模式的身份由服务端会话决定。
import { S, api, esc, ic, hms, ymd, isActive, setBusy, toast, refresh, ACTION, ROLE, confirmBox, cleanNote } from './core.js'
const $ = id => document.getElementById(id)

export async function sessionGate() {
  const session = await api('api/enterprise/session')
  if (!session.commercialMode) return true
  S.locked = true
  if (session.authenticated) {
    S.role = session.staff.role
    S.staff = session.staff
    document.body.classList.add('locked')
    return true
  }
  const dlg = $('dutyLogin')
  dlg.addEventListener('cancel', event => event.preventDefault())
  dlg.showModal()
  $('loginForm').onsubmit = async event => {
    event.preventDefault()
    const btn = $('btnLogin')
    const staffId = $('dutyAccount').value.trim()
    setBusy(btn, true)
    $('loginMsg').textContent = ''
    try {
      await api('api/enterprise/login', { method: 'POST', body: { staffId, pin: $('dutyPin').value } })
      location.reload()
    } catch (error) {
      $('loginMsg').textContent = error.status === 401 ? '岗位编号或口令不正确' : error.message
      $('dutyPin').value = ''
      $('dutyPin').focus()
      setBusy(btn, false)
    }
  }
  return false
}

export function failure(error) {
  const boot = $('boot')
  boot.hidden = false
  boot.innerHTML = `<div class="boot-in" role="alert">${ic('alert')}<strong>未能载入值班台账</strong>
    <span>${esc(window.DutyNet.message(error.message, error.status))}</span><button class="btn btn-primary" id="retryBoot">重新连接</button></div>`
  $('retryBoot').onclick = () => location.reload()
}

export async function signOut() {
  try {
    await api('api/enterprise/logout', { method: 'POST', body: {} })
    location.reload()
  } catch { toast('退出失败，请检查连接后重试', 'warn') }
}

export function handoverRows(rows) {
  return rows.length ? rows.map(h => `<article class="shift-row">
    <header><time>${ymd(h.at)} ${hms(h.at)}</time><b>${esc(h.shiftWindow)}</b><span>未结 ${h.openAtHandover ?? h.unresolvedCount} 条</span></header>
    <strong>${esc(reading(h.outgoingDuty))} ${ic('arrow-right')} ${esc(reading(h.incomingDuty))}</strong>
    ${h.notes ? `<p>${esc(reading(h.notes))}</p>` : ''}
    ${h.openAtHandover != null && h.openAtHandover !== h.unresolvedCount ? `<small>交班填报 ${h.unresolvedCount} 条，以队列快照为准</small>` : ''}
  </article>`).join('') : '<p class="empty-mini">暂无交接记录</p>'
}

export function initDuty() {
  const dlg = $('dlgDuty')
  const pending = () => S.state.alerts.filter(isActive)
  let submittedCount
  function fill() {
    const list = pending()
    submittedCount = list.length
    $('openCount').textContent = list.length
    $('openMeta').textContent = '待复核 ' + list.filter(a => a.status === 'pending').length +
      ' 条 · 待跟进 ' + list.filter(a => a.status === 'confirmed').length + ' 条'
    $('openItems').innerHTML = list.map(a => `<li>${esc(a.pointName)} · ${esc(a.categoryName)}
      <time>${ymd(a.createdAt).slice(5)} ${hms(a.createdAt)}</time></li>`).join('') || '<li>当前没有未结提示</li>'
    $('shiftRows').innerHTML = handoverRows(S.state.handovers)
  }
  $('btnDuty').onclick = async () => {
    $('shiftMsg').textContent = ''
    fill()
    dlg.showModal()
    try { await refresh('shift'); fill() } catch (e) { $('shiftMsg').textContent = e.message }
  }
  $('shiftForm').onsubmit = async event => {
    event.preventDefault()
    const btn = $('submitShift')
    if (btn.disabled) return
    const values = Object.fromEntries(new FormData(event.currentTarget))
    const body = { ...values, notes: cleanNote(values.notes), unresolvedCount: submittedCount }
    if (!await confirmBox({ title: '确认交接班', text: values.outgoingDuty + ' → ' + values.incomingDuty + '，' + values.shiftWindow +
      '。交接后保留 ' + submittedCount + ' 条未结提示及全部处置记录。', ok: '签收交接', tone: 'primary' })) return
    setBusy(btn, true)
    try {
      await api('api/shifts/handover', { method: 'POST', body })
      $('shiftForm').reset()
      $('shiftMsg').textContent = '交接已记录，未结任务继续保留。'
      await refresh('shift')
      fill()
    } catch (e) {
      $('shiftMsg').textContent = e.message
      if (e.status === 409) { await refresh('shift'); fill() }
    } finally { setBusy(btn, false) }
  }
  $('proofOpen').onclick = async () => {
    $('proofBody').textContent = '正在核验台账…'
    $('dlgProof').showModal()
    try {
      const result = await api('api/audit/verify')
      if (result.total !== S.state.auditLog.length) await refresh('proof')
      $('proofBody').innerHTML = `<p class="proof-pass">${ic('shield')}已核对 ${result.total} 条记录，前后摘要一致</p>
        <p>校验方式为 SHA-256。核对能发现台账损坏或链条中断。</p>
        <ol>${S.state.auditLog.slice().reverse().map(e => `<li><b>${e.seq} · ${esc(ACTION[e.action] || '值班操作')}</b>
          <span>${esc(ROLE[e.role] || '值班岗')} · ${ymd(e.at)} ${hms(e.at)}</span><code>${esc(e.hash)}</code></li>`).join('')}</ol>`
    } catch (e) { $('proofBody').textContent = e.message }
  }
  $('cfgApproval').onchange = async event => {
    const el = event.currentTarget
    const requireApproval = el.checked
    el.disabled = true
    try {
      await api('api/config/automation', { method:'PUT', body:{ requireApproval } })
      await refresh('policy')
      toast(requireApproval ? '新预案需人工审批' : '新预案恢复自动流转，待审批项仍须签批', 'ok')
    } catch (e) { el.checked = !requireApproval; toast(e.message, 'warn') }
    finally { el.disabled = false }
  }
}
