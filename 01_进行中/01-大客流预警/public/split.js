(function () {
  const btn = document.getElementById('qrOpen');
  const dlg = document.getElementById('qrDlg');
  const closeBtn = document.getElementById('qrClose');
  closeBtn.addEventListener('click', () => dlg.close());
  btn.addEventListener('click', async () => {
    let base = new URL('./', location.href).href;
    try {
      const r = await fetch('/api/health');
      const d = await r.json();
      if (new URL('./',location.href).pathname === '/' && ['127.0.0.1','localhost'].includes(location.hostname) && d && d.lanUrl) base = d.lanUrl;
    } catch {}
    const target = new URL('patrol.html', base).href;
    const mobilePage = document.createElement('a');
    mobilePage.href = target;
    mobilePage.textContent='在本机打开街面端';
    mobilePage.target='_blank'; mobilePage.rel='noopener';
    document.getElementById('qrUrl').replaceChildren(mobilePage);
    if (window.SAIG_QR_SVG) {
      document.getElementById('qrCanvas').innerHTML = window.SAIG_QR_SVG(target, { border: 2, label: '街面执勤限流端' });
    }
    dlg.showModal();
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
