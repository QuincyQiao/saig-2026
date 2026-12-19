(() => {
  'use strict';

  const btn = document.getElementById('qrOpen');
  const dlg = document.getElementById('qrDlg');
  const closeBtn = document.getElementById('qrClose');
  const qrCanvas = document.getElementById('qrCanvas');
  const qrUrlEl = document.getElementById('qrUrl');

  if (!btn || !dlg) return;

  if (closeBtn) {
    closeBtn.addEventListener('click', () => dlg.close());
  }

  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });

  btn.addEventListener('click', async () => {
    let base = new URL('./', window.location.href).href;
    try {
      const r = await fetch('./api/health');
      const d = await r.json();
      if (d && d.lanUrl && location.pathname === '/split.html') base = d.lanUrl;
    } catch {
      // Fallback to current origin
    }
    const target = new URL('patrol.html', base).href;
    if (qrUrlEl) qrUrlEl.textContent = '扫码进入当前巡逻端';
    if (qrCanvas && typeof window.SAIG_QR_SVG === 'function') {
      qrCanvas.innerHTML = window.SAIG_QR_SVG(target, { border: 2, label: '巡逻手机端' });
    }
    if (typeof dlg.showModal === 'function') {
      dlg.showModal();
    } else {
      dlg.setAttribute('open', 'open');
    }
  });
})();

// 在没有主站语音服务的独立视图，使用同站展览资料和设备语音。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (window.__SAIG_AI_CHAT_MOUNTED__ || window.SAIG_CHAT_PROFILES) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
