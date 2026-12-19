import {quotePaper,printable,dateLabel} from './workbench.mjs'
import {yuan} from './lib/calc.mjs'

const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const groupDigits = text => String(text).replace(/\B(?=(\d{3})+\.)/g, ',')
const fmtMoney = cents => Number.isSafeInteger(cents) ? groupDigits(yuan(cents)) : '—'

function apiPrefix() {
  return /\/quote\/[A-Za-z0-9_-]+\/?$/.test(location.pathname) ? '../' : ''
}

function statusMeta(status) {
  if (status === 'confirmed') return {label: '客户已签认', cls: 'cq-st-ok'}
  if (status === 'negotiating') return {label: '客户议价沟通中', cls: 'cq-st-warn'}
  return {label: '待客户确认签认', cls: 'cq-st-pending'}
}

function formatSpec(r) {
  if (r.mode === 'area') {
    const dim = r.length != null && r.width != null ? `${r.length}m × ${r.width}m` : '按实测'
    const area = r.areaText ? `（${r.areaText} ㎡）` : ''
    return `${dim} · ${r.qty} 项${area}`
  }
  return `${r.qty} 件/套`
}

export async function renderClientQuoteView({quoteId, container, toast}) {
  const prefix = apiPrefix()
  let activeId = quoteId || ''
  const params=new URLSearchParams(location.search),embedded=params.get('embed')==='1',preview=params.get('preview')==='1'||embedded
  const headers=preview?{}:{'X-Role':'client'}
  let currentQuote = null
  let negotiateOpen = false
  let submitting = false
  let es = null
  let pollTimer = null
  const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('saig27_client_quotes') : null

  async function fetchQuote() {
    if(!activeId){currentQuote=null;return null}
    const url = `${prefix}api/client-quotes/${encodeURIComponent(activeId)}`
    const res = await fetch(url, {cache:'no-store',headers})
    if (res.status === 404) {
      currentQuote = null
      return null
    }
    const data = await res.json()
    if (!res.ok) throw Error(data.error || '加载正式报价单失败')
    currentQuote = data.quote || null
    if (currentQuote?.id && !activeId) activeId = currentQuote.id
    return currentQuote
  }

  function render() {
    container.hidden = false
    if (!currentQuote) {
      container.innerHTML = `
        <div class="cq-card cq-waiting">
          <div class="cq-brand-bar">
            <div class="cq-brand">
              <svg viewBox="0 0 40 36" width="28" height="25" aria-hidden="true"><path fill="#B47412" d="M1 2 24 12 21 21Z"/><path fill="#234B6E" d="m9 32 16-19 5-3 10 1-9 2-7 11Z"/><path fill="#7C9AB6" d="m0 14 12 2 7 7Z"/></svg>
              <span>蜂鸟创意 · 对外正式报价单</span>
            </div>
            <span class="cq-pill cq-st-pending">等待签发</span>
          </div>
          <h1>正式报价单准备中</h1>
          <p class="cq-wait-desc">请通过商务人员提供的本单专用二维码进入。</p>
          <div class="cq-privacy-note">本页只显示已签发的本单明细与价税合计。</div>
          <div class="cq-wait-actions">
            <button type="button" id="cqRefreshBtn" class="primary">立即刷新检查</button>
          </div>
        </div>`
      if(activeId){
        container.querySelector('.cq-pill').textContent='无法查看'
        container.querySelector('h1').textContent='报价链接不可用'
        container.querySelector('.cq-wait-desc').textContent='请联系商务人员核对报价单号，或扫描本次报价的二维码。'
      }
      container.querySelector('#cqRefreshBtn').onclick = () => refreshQuote(true)
      return
    }

    const q = currentQuote
    const st = statusMeta(q.status)
    const issuedDate=q.issuedAt?new Date(q.issuedAt).toLocaleDateString('zh-CN'):'签发日期待核'
    const resp = q.clientResponse
    const respTime=dateLabel(resp?.updatedAt)
    const closed=preview||q.status==='confirmed'||Date.now()>Date.parse(q.issuedAt)+q.validDays*86400000
    const paper=document.getElementById('report')
    paper.innerHTML=quotePaper({title:q.projectTitle,number:q.quoteNo,stamp:issuedDate,status:st.label,rows:q.rows,totals:q,receipt:resp,client:true})

    container.innerHTML = `
      <div class="cq-card">
        <div class="cq-brand-bar">
          <div class="cq-brand">
            <svg viewBox="0 0 40 36" width="28" height="25" aria-hidden="true"><path fill="#B47412" d="M1 2 24 12 21 21Z"/><path fill="#234B6E" d="m9 32 16-19 5-3 10 1-9 2-7 11Z"/><path fill="#7C9AB6" d="m0 14 12 2 7 7Z"/></svg>
            <div>
              <strong>蜂鸟创意 · 对外正式报价单</strong>
              <small>单号 ${esc(q.quoteNo)} · 签发 ${esc(issuedDate)} · 有效期 ${esc(q.validDays)} 天</small>
            </div>
          </div>
          <span class="cq-pill ${st.cls}">${esc(st.label)}</span>
        </div>

        <div class="cq-hero">
          <div class="cq-hero-title">
            <span class="cq-eyebrow">${preview?'客户报价预览':'客户报价单'}</span>
            <h1>${printable(q.projectTitle)} · 物料制作与搭建报价</h1>
          </div>
          <div class="cq-total-box">
            <div class="cq-total-main">
              <span>含税总计（税率 ${esc(q.taxRate)}%）</span>
              <strong>¥${esc(fmtMoney(q.totalCents))}</strong>
            </div>
            <div class="cq-total-sub">
              <span>未税小计 ¥${esc(fmtMoney(q.subtotalCents))}</span>
              <span>税额 ¥${esc(fmtMoney(q.taxCents))}</span>
            </div>
            <div class="cq-upper">人民币大写：<b>${esc(q.uppercase)}</b></div>
          </div>
        </div>

        <div class="cq-items-wrap">
          <div class="cq-section-head">
            <h2>正式报价明细</h2>
            <span>共 ${q.rows.length} 项</span>
          </div>
          <div class="cq-items-list">
            ${q.rows.map(r => `
              <article class="cq-row-card">
                <div class="cq-row-top">
                  <div class="cq-row-name"><code>${esc(r.id)}</code><strong>${printable(r.name)}</strong></div>
                  <strong class="cq-row-sub">¥${esc(fmtMoney(r.subtotalCents))}</strong>
                </div>
                <div class="cq-row-meta">
                  <span>材质：${printable(r.materialName)}</span>
                  <span>规格：${esc(formatSpec(r))}</span>
                  <span>单价：¥${esc(fmtMoney(r.unitCents))}${r.mode === 'area' ? '/㎡' : '/件'}</span>
                </div>
              </article>
            `).join('')}
          </div>
        </div>

        ${resp ? `
          <div class="cq-response-banner ${st.cls}">
            <div class="cq-rb-head">
              <strong>${resp.action === 'confirm' ? '已签认本报价单' : '已提交议价诉求'}</strong>
              <span>${printable(resp.clientName)} · ${esc(respTime)}</span>
            </div>
            ${resp.expectedTotalCents ? `<p class="cq-rb-line">期望含税总价：<b>¥${esc(fmtMoney(resp.expectedTotalCents))}</b></p>` : ''}
            ${resp.note ? `<p class="cq-rb-line">${printable(resp.note)}</p>` : ''}
          </div>
        ` : ''}

        <div class="cq-action-box" ${closed?'hidden':''}>
          <h2>客户在线确认与沟通</h2>
          <label class="cq-field">
            <span>确认人 / 单位代表</span>
            <input id="cqClientName" maxlength="40" placeholder="例如：主办方代表（请勿填写手机号或证件号）" value="">
          </label>
          <label class="q-ack"><input id="cqAcknowledged" type="checkbox">本人已核对上述规格、数量与价税合计，确认签认本版报价。</label>
          <div class="cq-action-btns">
            <button type="button" id="cqConfirmBtn" class="primary">确认签认报价</button>
            <button type="button" id="cqToggleNegotiateBtn" class="warm">${negotiateOpen ? '收起议价表单' : '提交议价诉求'}</button>
          </div>
          <form id="cqNegotiateForm" class="cq-neg-form" ${negotiateOpen ? '' : 'hidden'}>
            <label class="cq-field">
              <span>期望含税总价（元，选填）</span>
              <input id="cqExpectedYuan" inputmode="decimal" placeholder="例如：18000.00" value="${resp?.expectedTotalCents ? esc(yuan(resp.expectedTotalCents)) : ''}">
            </label>
            <label class="cq-field">
              <span>议价诉求或工艺调整说明</span>
              <textarea id="cqNote" rows="3" maxlength="300" placeholder="请填写预算目标或材质/尺寸调整意见（请勿填写手机号、身份证号）">${esc(resp?.action === 'negotiate' ? resp.note : '')}</textarea>
            </label>
            <button type="submit" id="cqSubmitNegBtn" class="warm">发送议价诉求至商务端</button>
          </form>
        </div>

        <div class="q-footer-actions"><span>${preview?'预览模式，请甲方代表本人扫码确认。':q.status==='confirmed'?'此版签认已记录。':closed?'报价已过有效期，请联系商务重新出单。':'请确认本版金额，或填写议价说明。'}</span><button id="cqPrint" type="button">打印报价单</button></div>
        <footer class="cq-footer">
          <span>报价编号 ${esc(q.quoteNo)}</span>
          <span>仅展示客户版明细，仅含对外正式单价、规格与含税总额</span>
        </footer>
      </div>`

    container.querySelector('#cqPrint').onclick=()=>window.print()
    const nameEl = container.querySelector('#cqClientName')
    const confirmBtn = container.querySelector('#cqConfirmBtn')
    const toggleBtn = container.querySelector('#cqToggleNegotiateBtn')
    const negForm = container.querySelector('#cqNegotiateForm')

    async function submitResponse(payload) {
      if(submitting||closed||!currentQuote?.id)return
      if(!payload.clientName){toast('请填写核对人的姓名');nameEl.focus();return}
      if(payload.action==='confirm'&&!payload.confirmed){toast('签认前请核对规格和金额并勾选确认');return}
      submitting = true
      confirmBtn.disabled = true
      const submitNegBtn = container.querySelector('#cqSubmitNegBtn')
      if (submitNegBtn) submitNegBtn.disabled = true
      try {
        const res = await fetch(`${prefix}api/client-quotes/${encodeURIComponent(currentQuote.id)}/respond`, {
          method: 'POST',
          headers: {'Content-Type': 'application/json',...headers},
          body: JSON.stringify(payload)
        })
        const data = await res.json()
        if (!res.ok) throw Error(data.error || '提交失败')
        currentQuote = data.quote
        negotiateOpen = false
        bc?.postMessage({type: 'responded', id: currentQuote.id, status: currentQuote.status})
        try {
          window.parent?.postMessage({type: 'saig27_client_quote_responded', id: currentQuote.id, status: currentQuote.status}, location.origin)
        } catch {}
        render()
        toast(payload.action === 'confirm' ? '已签认报价，状态已同步商务端' : '议价诉求已同步回商务端')
      } catch (err) {
        toast(err.message || '提交失败')
      } finally {
        submitting = false
        if (confirmBtn) confirmBtn.disabled = false
        if (submitNegBtn) submitNegBtn.disabled = false
      }
    }

    confirmBtn.onclick = () => {
      submitResponse({
        action:'confirm',confirmed:container.querySelector('#cqAcknowledged').checked,
        clientName: nameEl.value.trim()
      })
    }

    toggleBtn.onclick = () => {
      negotiateOpen = !negotiateOpen
      negForm.hidden = !negotiateOpen
      toggleBtn.textContent = negotiateOpen ? '收起议价表单' : '提交议价诉求'
    }

    negForm.onsubmit = e => {
      e.preventDefault()
      const expectedTotalYuan = container.querySelector('#cqExpectedYuan').value.trim()
      const note = container.querySelector('#cqNote').value.trim()
      submitResponse({
        action: 'negotiate',
        clientName: nameEl.value.trim(),
        expectedTotalYuan,
        note
      })
    }
  }

  async function refreshQuote(showToast = false) {
    try {
      const prev=currentQuote
      await fetchQuote()
      if(!showToast&&prev&&prev.id===currentQuote?.id&&prev.updatedAt===currentQuote.updatedAt)return
      render()
      if (showToast) toast(currentQuote?'已同步本版报价单':activeId?'请确认链接是否有效':'商务端尚未签发正式报价单')
    } catch (err) {
      if(!currentQuote){render();container.querySelector('.cq-wait-desc').textContent='此链接暂时无法打开，请联系商务人员核对报价编号。'}
      if (showToast) toast(err.message || '刷新失败')
    }
  }

  await refreshQuote(false)

  if (currentQuote&&activeId&&typeof EventSource !== 'undefined') {
    try {
      es = new EventSource(`${prefix}api/client-quotes/events`+(activeId?'?id='+encodeURIComponent(activeId):''))
      es.addEventListener('quote', ev => {
        try {
          const info = JSON.parse(ev.data)
          if (!quoteId || info.id === quoteId) {
            if (!quoteId && info.id) activeId = info.id
            refreshQuote(false)
          }
        } catch {}
      })
    } catch {}
  }

  if (bc) {
    bc.onmessage = e => {
      if (quoteId&&e.data?.id===quoteId) {
        if (!quoteId) activeId = e.data.id
        refreshQuote(false)
      }
    }
  }

  pollTimer = setInterval(() => {
    if(!submitting&&!document.hidden&&currentQuote&&activeId)refreshQuote(false)
  }, 4000)

  const cleanup = () => {
    clearInterval(pollTimer)
    try {es?.close()} catch {}
    try {bc?.close()} catch {}
  }
  window.addEventListener('pagehide', cleanup)
  window.addEventListener('beforeunload', cleanup)
}

export async function renderInlineSplitView({container, openQr}) {
  container.hidden = false
  let activeId = null
  const clientSrc = activeId ? `./?view=quote&id=${encodeURIComponent(activeId)}&embed=1` : './?view=quote&embed=1'
  container.innerHTML = `
    <header class="split-header">
      <div class="wrap flex">
        <div class="brand">
          <svg viewBox="0 0 40 36" width="32" height="29" aria-hidden="true"><path fill="#B47412" d="M1 2 24 12 21 21Z"/><path fill="#234B6E" d="m9 32 16-19 5-3 10 1-9 2-7 11Z"/><path fill="#7C9AB6" d="m0 14 12 2 7 7Z"/></svg>
          蜂鸟创意 · 双端分屏协同
        </div>
        <strong class="notice"><span>左侧核价，右侧预览客户所见的本版报价</span></strong>
        <nav aria-label="双端控制">
          <button type="button" id="inlineQrBtn" class="saig-qr-btn">客户扫码</button>
          <button type="button" id="inlineReloadBtn">刷新双端</button>
          <a class="nav-link" href="./">返回商务工作台</a>
        </nav>
      </div>
    </header>
    <main class="split-main">
      <section class="split-grid">
        <div class="split-desk-shell">
          <div class="saig-phone-notch">
            <span>内部商务核算端</span>
            <span class="split-pill">内部</span>
          </div>
          <iframe id="inlineStaffFrame" src="./?embed=1" title="内部商务核算端"></iframe>
        </div>
        <div class="saig-phone-shell split-phone-shell">
          <div class="saig-phone-notch">
            <span>客户手机端（390px 脱敏报价单）</span>
            <span class="split-pill client" id="inlineClientPill">${activeId?'已出单':'待出单'}</span>
          </div>
          <iframe id="inlineClientFrame" src="${esc(clientSrc)}" title="客户脱敏正式报价单"></iframe>
        </div>
      </section>
    </main>`

  const staffFrame = container.querySelector('#inlineStaffFrame')
  const clientFrame = container.querySelector('#inlineClientFrame')
  const clientPill = container.querySelector('#inlineClientPill')

  const syncClient = id => {
    activeId = id||''
    clientPill.textContent=id?'已出单':'待出单'
    container.querySelector('#inlineQrBtn').disabled=!id
    clientFrame.src = id?`./?view=quote&id=${encodeURIComponent(id)}&embed=1`:'./?view=quote&embed=1'
  }
  container.querySelector('#inlineQrBtn').disabled=true
  window.addEventListener('message', e => {
    if(e.origin!==location.origin||e.source!==staffFrame.contentWindow)return
    if(e.data?.type==='saig27_client_quote_published')syncClient(e.data.id)
  })
  container.querySelector('#inlineQrBtn').onclick = () => openQr(activeId)
  container.querySelector('#inlineReloadBtn').onclick = () => {
    staffFrame.src = './?embed=1'
    clientFrame.src = activeId ? `./?view=quote&id=${encodeURIComponent(activeId)}&embed=1` : './?view=quote&embed=1'
  }
}
