// #08 遮面与包裹提示 · 合成演练 · 画面核验（默认折叠的底部演练抽屉）
(() => {
  const svg = (d) => `<svg class="ls-i" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  const ICON = {
    layers: 'M12 4 3.5 8.5 12 13l8.5-4.5Z M3.5 12.5 12 17l8.5-4.5 M3.5 16.5 12 21l8.5-4.5',
    run: 'M5 12a7 7 0 1 0 2.2-5.1 M5 5.5v4h4',
    down: 'M6 9.5l6 6 6-6',
  };
  const pct = (v) => `${Math.round((Number(v) || 0) * 100)}%`;

  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.setAttribute('aria-label', '合成演练 · 画面核验');
    host.innerHTML = `
      <button id="ls-toggle" class="ls-bar" type="button" aria-expanded="false" aria-controls="ls-body">
        <span class="ls-title">${svg(ICON.layers)}<span>合成演练 · 画面核验</span></span>
        <span class="ls-sub">随机种子现绘匿名人物，仅送 PNG 字节核验</span>
        <span class="ls-chev">${svg(ICON.down)}</span>
      </button>
      <div id="ls-body" class="ls-body" hidden>
        <div class="ls-controls">
          <label class="ls-field"><input id="ls-mask" type="checkbox" checked><span>模拟全脸遮挡</span></label>
          <label class="ls-field"><input id="ls-pkg" type="checkbox" checked><span>模拟携带超大件包裹</span></label>
          <button id="ls-run" class="ls-btn" type="button">${svg(ICON.run)}<span>运行合成演练</span></button>
        </div>
        <p id="ls-err" class="ls-error" role="alert"></p>
        <div class="ls-grid">
          <figure class="ls-stage">
            <canvas id="ls-canvas" width="500" height="300" aria-label="程序化合成画面"></canvas>
            <figcaption class="ls-watermark">AI 程序化合成 · 非真实监控画面</figcaption>
          </figure>
          <div class="ls-info">
            <dl class="ls-metrics">
              <div class="ls-metric"><dt>遮挡覆盖率</dt><dd id="ls-m-cov">—</dd></div>
              <div class="ls-metric"><dt>大件包裹测量</dt><dd id="ls-m-pkg">—</dd></div>
              <div class="ls-metric"><dt>演练编号</dt><dd id="ls-m-ms">—</dd></div>
              <div class="ls-metric"><dt>单帧测量结果</dt><dd id="ls-m-adv">—</dd></div>
            </dl>
            <p id="ls-truth" class="ls-truth">单帧核验不判断持续停留，不建立关注记录。</p>
            <details class="ls-proof"><summary>验真信息</summary><p id="ls-meta" class="ls-meta"></p></details>
          </div>
        </div>
        <p class="ls-compliance"><span>公网版仅支持程序化合成演练，不接收真实监控图</span><span>仅关注行为与物品特征 · 待人工复核</span></p>
      </div>
    `;
    if (document.documentElement.dataset.product === '08') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=parcel" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const anchor = document.querySelector('body > .foot');
    if (anchor) anchor.before(host);
    else document.body.append(host);

    const toggle = document.getElementById('ls-toggle');
    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');
    const setOpen = (open) => {
      bodyEl.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      host.classList.toggle('ls-open', open);
    };
    toggle.addEventListener('click', () => setOpen(bodyEl.hidden));
    const metric = (id, text, tone) => {
      const el = document.getElementById(id);
      el.textContent = text;
      el.className = tone ? `ls-${tone}` : '';
    };

    const screen=document.getElementById('screen');
    const allowed=()=>screen?.dataset.gate==='on';
    const refreshGate=()=>{host.hidden=!allowed();if(!allowed())setOpen(false)};
    new MutationObserver(refreshGate).observe(screen,{attributes:true,attributeFilter:['data-gate']})
    refreshGate()
    btnRun.addEventListener('click', async () => {
      if(!allowed())return;
      btnRun.disabled = true;
      errEl.textContent = '';
      setOpen(true);
      try {
        const seed = Math.floor(Math.random() * 900000) + 10000;
        const payload = {
          seed,
          mask: document.getElementById('ls-mask').checked,
          package: document.getElementById('ls-pkg').checked,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        if(!allowed())return;
        const det = data.detection;
        metric('ls-m-cov', `${pct(det.coverage)} · ${det.covered ? '全遮挡' : '未遮挡'}`, det.covered ? 'danger' : 'ok');
        metric('ls-m-pkg', det.parcel ? `面积 ${det.parcel.area} · 体积 ${det.parcel.volume}` : '未检出大件', det.parcel ? 'warn' : 'ok');
        metric('ls-m-ms', String(data.seed));
        metric('ls-m-adv', det.cues?.length ? det.cues.join(' + ') : '常规通行', det.cues?.length ? 'warn' : 'ok');

        const chk = data.hiddenTruthCheck;
        const yes = (v) => (v ? '是' : '否');
        const truth = document.getElementById('ls-truth');
        truth.textContent = `真值核验：生成（遮面 ${yes(chk.generatedMask)}，大件 ${yes(chk.generatedPackage)}）· 实测（遮面 ${yes(chk.detectedMask)}，大件 ${yes(chk.detectedPackage)}）→ ${chk.matched ? '双项一致' : '存在偏差'}`;
        truth.classList.toggle('ls-miss', !chk.matched);
        document.getElementById('ls-meta').textContent =
          `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;

        const img = new Image();
        const SP = window.StreetPlate && typeof window.StreetPlate.draw === 'function' ? window.StreetPlate : null;
        const plateKey = payload.mask ? 'mask' : payload.package ? 'box' : 'busy';
        let algoLayer = false;
        const drawPlate = () => {
          if (algoLayer || !SP) return;
          canvas.width = 640; canvas.height = 360;
          try { SP.draw(ctx, plateKey, 0, 0, 640, 360, drawPlate); } catch { algoLayer = true; img.onload(); }
        };
        if (SP) {
          let bar = document.getElementById('ls-layer');
          if (!bar) {
            bar = document.createElement('div');
            bar.id = 'ls-layer';
            bar.style.cssText = 'display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:12px';
            bar.innerHTML = '<button type="button" class="ls-btn" id="ls-layer-btn"></button><span id="ls-layer-note"></span>';
            canvas.after(bar);
          }
          const lb = document.getElementById('ls-layer-btn');
          const ln = document.getElementById('ls-layer-note');
          const sync = () => {
            lb.textContent = algoLayer ? '切回 AI 摄影示意' : '切到算法图层核对框位';
            ln.textContent = algoLayer ? '算法图层：服务端合成像素原帧 + 检出框（检测实际输入）' : 'AI合成演练示意 · 场景按生成参数匹配，覆盖率与体积来自合成像素';
            canvas.setAttribute('aria-label', algoLayer ? '程序化合成画面' : 'AI合成演练示意画面');
          };
          lb.onclick = () => { algoLayer = !algoLayer; sync(); if (algoLayer) { if (img.complete && img.naturalWidth) img.onload(); } else drawPlate(); };
          sync();
        }
        img.onload = () => {
          if (SP && !algoLayer) return drawPlate();
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          ctx.drawImage(img, 0, 0);
          for (const b of det.bodies || []) {
            if (Array.isArray(b.box)) {
              ctx.strokeStyle = b.covered ? '#EF4444' : '#38BDF8';
              ctx.lineWidth = 2;
              ctx.strokeRect(b.box[0] * canvas.width, b.box[1] * canvas.height, b.box[2] * canvas.width, b.box[3] * canvas.height);
            }
            if (b.parcel?.box) {
              const pb = b.parcel.box;
              ctx.strokeStyle = '#F59E0B';
              ctx.lineWidth = 3;
              ctx.strokeRect(pb[0] * canvas.width, pb[1] * canvas.height, pb[2] * canvas.width, pb[3] * canvas.height);
            }
          }
        };
        img.src = data.imageDataUrl;
      } catch (e) {
        errEl.textContent = `演练未完成：${e.message}`;
      } finally {
        btnRun.disabled = false;
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
