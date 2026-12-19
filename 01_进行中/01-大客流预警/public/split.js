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
