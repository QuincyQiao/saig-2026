const $ = id => document.getElementById(id)
const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')

let meta = null
let activeQuoteId = null

function basePrefix() {
  return location.pathname.replace(/\/(?:split(?:\.html)?|index\.html)?$/, '/')
}

async function loadMeta() {
  try {
    const r = await fetch('api/meta')
    if (r.ok) meta = await r.json()
  } catch {}
}

function buildUrl(pathAndQuery) {
  let origin = location.origin
  if (/^(localhost|127\.0\.0\.1)$/i.test(location.hostname) && meta?.lanIp) {
    const portPart = location.port || String(meta.port || 8827)
    origin = `${location.protocol}//${meta.lanIp}:${portPart}`
  }
  return `${origin}${basePrefix()}${pathAndQuery.replace(/^\/+/, '')}`
}

function syncClientFrame(quoteId) {
  activeQuoteId=quoteId||''
  $('qrBtn').disabled=!activeQuoteId
  const target = activeQuoteId ? `./?view=quote&id=${encodeURIComponent(activeQuoteId)}&embed=1` : './?view=quote&embed=1'
  $('clientRoutePill').textContent = activeQuoteId?'已出单':'待出单'
  $('clientFrame').src = target
}

function renderQrCard(title, url, hint) {
  const svg = typeof window.SAIG_QR_SVG === 'function'
    ? window.SAIG_QR_SVG(url, {border: 2, label: title})
    : '<p>二维码组件加载中，请直接访问下方链接</p>'
  return `<div class="saig-qr-card">
    <strong>${esc(title)}</strong>
    <div>${svg}</div>
    <code>${esc(url)}</code>
    <p class="qr-card-hint">${esc(hint)}</p>
  </div>`
}

async function openQrDialog() {
  if (!meta) await loadMeta()
  if(!activeQuoteId)return
  const clientPath = activeQuoteId ? `quote/${encodeURIComponent(activeQuoteId)}` : '?view=quote'
  const clientUrl = buildUrl(clientPath)
  $('qrBody').innerHTML=activeQuoteId?renderQrCard('客户签认端',clientUrl,'请甲方代表扫码核对本版明细并签认'):'尚未生成客户报价单，请先核对当前报价。'
  const dlg = $('qrDialog')
  if (!dlg.open) dlg.showModal()
}

window.addEventListener('message', e => {
  if(e.origin!==location.origin||e.source!==$('staffFrame').contentWindow)return
  if(e.data?.type==='saig27_client_quote_published')syncClientFrame(e.data.id)
})
$('qrBtn').disabled=true
$('qrBtn').onclick = openQrDialog
$('qrClose').onclick = () => $('qrDialog').close()
$('qrDialog').onclick = e => {if (e.target.id === 'qrDialog') $('qrDialog').close()}
$('reloadSplitBtn').onclick = () => {
  $('staffFrame').src = './?embed=1'
  syncClientFrame(activeQuoteId)
}

await loadMeta()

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
