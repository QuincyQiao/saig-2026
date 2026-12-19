// 巴公房子 · 双语礼宾官 Bagong House Bilingual Concierge —— 入口模块
// 三视图严格角色隔离：双端协同（默认宽屏）/ 住客手机端 / 前台工单台。
import { byId, closeModal, openModal, wireModalDismiss } from './ui.mjs';
import { initGuest } from './guest.mjs';
import { initDesk } from './desk.mjs';

const params = new URLSearchParams(location.search);
const roleParam = params.get('role');
const embed = params.get('embed') === '1';
const narrow = window.matchMedia('(max-width: 760px)').matches;
// 手机直接打开根地址时进入住客端；宽屏默认双端协同。
const mode = roleParam === 'guest' ? 'guest'
  : roleParam === 'desk' ? 'desk'
  : params.get('view') === 'split' || !narrow ? 'split' : 'guest';

document.body.dataset.mode = mode;
document.body.dataset.embed = embed ? '1' : '0';

// 彻底移除非当前角色的 DOM：住客端不存在任何前台工作台与覆写节点。
for (const [id, keep] of [['splitView', 'split'], ['guestView', 'guest'], ['deskView', 'desk']]) {
  if (mode !== keep) byId(id)?.remove();
}

// ---------------- 视图切换条 ----------------
const tpl = byId('viewSwitchTpl');
document.querySelectorAll('[data-slot="view-switch"]').forEach((slot) => {
  if (mode==='guest' || embed || !tpl) return slot.remove();
  slot.replaceWith(tpl.content.cloneNode(true));
});
document.querySelectorAll('.view-switch [data-view]').forEach((a) => {
  const active = a.dataset.view === mode;
  a.classList.toggle('active', active);
  if (active) a.setAttribute('aria-current', 'page');
});

// ---------------- 扫码客房体验（本地 SVG 二维码） ----------------
const qrModal = byId('qrModal');
const qrGuestBox = byId('qrGuestBox');
const qrDeskBox = byId('qrDeskBox');

async function fillQr(role, boxEl, urlEl) {
  const fallbackUrl = new URL('./?role=' + role, location.href).href;
  function showLink(url) {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = role === 'guest' ? '打开住客服务' : '打开前台工单';
    urlEl.replaceChildren(link);
  }
  try {
    const data = await (await fetch('./api/qrcode?role=' + role)).json();
    if (data.ok && data.svg) {
      boxEl.innerHTML = data.svg;
      showLink(data.url);
      return data.url;
    }
  } catch {}
  if (typeof window.SAIG_QR_SVG === 'function') boxEl.innerHTML = window.SAIG_QR_SVG(fallbackUrl, { label: role });
  showLink(fallbackUrl);
  return fallbackUrl;
}

async function loadQrCodes() {
  if (!qrGuestBox) return;
  const [guestUrl] = await Promise.all([
    fillQr('guest', qrGuestBox, byId('qrGuestUrl')),
    fillQr('desk', qrDeskBox, byId('qrDeskUrl')),
  ]);
  const mini = byId('miniQrBtn');
  if (mini && qrGuestBox.innerHTML) mini.innerHTML = qrGuestBox.innerHTML;
  if (guestUrl) byId('qrOpenGuestLink').href = guestUrl;
}

document.querySelectorAll('[data-do="qr"]').forEach((btn) => btn.addEventListener('click', () => {
  loadQrCodes();
  openModal(qrModal, '#btnCloseQrFoot');
}));

wireModalDismiss();
byId('btnAckPrivacy')?.addEventListener('click', () => closeModal(byId('privacyModal')));

// ---------------- 视图初始化 ----------------
if (mode === 'split') {
  document.querySelectorAll('iframe[data-start]').forEach(frame=>frame.src=frame.dataset.start);
  // 双端 iframe 秒级联动桥接
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.data?.type !== 'saig:tickets-changed') return;
    for (const id of ['frameGuest', 'frameDesk']) {
      try { byId(id)?.contentWindow?.postMessage({ type: 'saig:refresh' }, location.origin); } catch {}
    }
  });
  loadQrCodes();
} else if (mode === 'guest') {
  for (const key of ['deskLogin','qrModal','viewSwitchTpl']) byId(key)?.remove();
  initGuest({ embed });
} else {
  initDesk();
}

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (mode==='guest' || sp.get('embed') === '1') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: 'header.topbar .top-actions',
      hideFloatingTrigger: true,
      showProviderSettings: false,
      onSignedOut: function () { document.body.hidden=true; location.reload(); },
      onGoLiveCompleted: function () { location.reload(); },
      csvActions: [
      { id: 'tickets', label: '住客服务工单流水', exportUrl: './api/export/tickets.csv' }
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
