const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let meta = null;

async function loadMeta() {
  try {
    const r = await fetch('./api/meta');
    if (r.ok) meta = await r.json();
  } catch { /* ignore */ }
}

function entryUrl(portal) {
  const basePath = location.pathname.replace(/\/(?:index\.html|split\.html)?$/, '/');
  let origin = location.origin;
  if (/^(localhost|127\.0\.0\.1)$/i.test(location.hostname) && meta?.lanIp) {
    const portPart = location.port || String(meta.port || 8828);
    origin = `${location.protocol}//${meta.lanIp}:${portPart}`;
  }
  return `${origin}${basePath}?portal=${portal}`;
}

function qrHtml(portal, label) {
  const url = entryUrl(portal);
  const svg = typeof window.SAIG_QR_SVG === 'function'
    ? window.SAIG_QR_SVG(url, { border: 2, label })
    : `<img alt="${esc(label)}" src="./api/qr.svg?portal=${encodeURIComponent(portal)}">`;
  return { url, svg };
}

async function openQr() {
  if (!meta) await loadMeta();
  const crew = qrHtml('crew', '施工师傅手机端');
  const mgr = qrHtml('manager', '项目经理指挥台');
  $('#qrModalBody').innerHTML = `
    <div class="saig-qr-grid">
      <div class="saig-qr-card">
        <b>施工师傅手机端</b>
        <div>${crew.svg}</div>
        <code>${esc(crew.url)}</code>
        <p class="small mute">请使用班组口令进入项目</p>
      </div>
      <div class="saig-qr-card">
        <b>项目经理指挥台</b>
        <div>${mgr.svg}</div>
        <code>${esc(mgr.url)}</code>
        <p class="small mute">请使用负责人口令进入项目</p>
      </div>
    </div>`;
  const dlg = $('#qrDialog');
  if (!dlg.open) dlg.showModal();
}

$('#qrBtn').onclick = openQr;
$('#qrClose').onclick = () => $('#qrDialog').close();
$('#qrDialog').addEventListener('click', (e) => { if (e.target.id === 'qrDialog') e.target.close(); });
$('#reloadBothBtn').onclick = () => {
  $('#crewFrame').src = './?portal=crew&embed=1';
  $('#mgrFrame').src = './?portal=manager&embed=1';
};

loadMeta();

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
