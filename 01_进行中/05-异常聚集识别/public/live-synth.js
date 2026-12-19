// #05 异常聚集识别 · 合成演练 · 聚集趋势（默认收起的抽屉条）
(() => {
  const icon = (d, cls = '') =>
    `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

  function dataUrlToBlobUrl(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    const bin = atob(parts[1] || '');
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return URL.createObjectURL(new Blob([arr], { type: 'image/png' }));
  }

  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.setAttribute('aria-label', '程序化合成演练');
    host.innerHTML = `
      <button id="ls-toggle" class="ls-bar" type="button" aria-expanded="false" aria-controls="ls-body">
        ${icon('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 15.5 11 12l2.5 2.5L16 10"/>', 'ls-ico')}
        <span class="ls-title">合成演练 · 聚集趋势</span>
        <span class="ls-tag">合成画面 · 非真实监控</span>
        <span class="ls-spacer"></span>
        ${icon('<path d="m6 9 6 6 6-6"/>', 'ls-chev')}
      </button>
      <div id="ls-body" class="ls-body">
        <div class="ls-controls">
          <label class="ls-field">聚集人数 <input id="ls-count" type="number" min="4" max="30" value="16"></label>
          <label class="ls-field">分布形态
            <select id="ls-spread">
              <option value="tight" selected>紧密围聚</option>
              <option value="medium">中等聚散</option>
              <option value="loose">分散通行</option>
            </select>
          </label>
          <span class="ls-spacer"></span>
          <button id="ls-run" class="ls-btn" type="button">${icon('<path d="M8 5.5v13l10.5-6.5z"/>')}<span>生成并推演</span></button>
        </div>
        <p id="ls-err" class="ls-error" role="alert"></p>
        <div class="ls-grid">
          <div class="ls-stage">
            <canvas id="ls-canvas" width="960" height="540" aria-label="程序化合成广场画面与检测框"></canvas>
            <div class="ls-watermark">程序化合成 · 匿名团簇检测</div>
            <button type="button" id="ls-plate" class="ls-btn" hidden>切到算法图层核对</button>
          </div>
          <div class="ls-info">
            <div class="ls-metrics">
              <div class="ls-metric"><span class="ls-metric-label">实时检出人数</span><b id="ls-m-cnt" class="ls-metric-val">—</b></div>
              <div class="ls-metric"><span class="ls-metric-label">最大团簇 / 聚拢度</span><b id="ls-m-clu" class="ls-metric-val">—</b></div>
              <div class="ls-metric"><span class="ls-metric-label">聚集提示结论</span><b id="ls-m-ev" class="ls-metric-val">—</b></div>
              <div class="ls-metric"><span class="ls-metric-label">演练编号</span><b id="ls-m-ms" class="ls-metric-val">—</b></div>
            </div>
            <p id="ls-truth" class="ls-truth">按随机种子现场绘制广场人群分布，仅将像素送入检测器计算团簇与聚集提示。</p>
            <details class="ls-proof"><summary>验真信息</summary><p id="ls-meta" class="ls-meta"></p></details>
          </div>
        </div>
        <div class="ls-compliance">
          <span>仅支持程序化合成画面，不接收真实监控图</span>
          <span>仅匿名人体框统计 · 待人工复核</span>
        </div>
      </div>
    `;
    if (document.documentElement.dataset.product === '05') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=queue" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const footer = document.querySelector('main > footer');
    const main = document.querySelector('main');
    if (footer) footer.before(host);
    else if (main) main.append(host);
    else document.body.append(host);

    const bodyEl = document.getElementById('ls-body');
    const toggle = document.getElementById('ls-toggle');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');
    let lastBlobUrl = null;

    const setOpen = (open) => {
      bodyEl.classList.toggle('ls-open', open);
      host.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    };
    toggle.addEventListener('click', () => setOpen(!bodyEl.classList.contains('ls-open')));

    ctx.fillStyle = '#0E1728';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // 品牌站 AI 摄影示意：检测仍跑在合成像素上，可切回算法图层核对人体框。
    const plateBtn = document.getElementById('ls-plate');
    const plate = { algo: false, token: null, paint: null };
    plateBtn.parentElement.style.position ||= 'relative';
    plateBtn.addEventListener('click', () => { plate.algo = !plate.algo; plate.paint?.(); });

    btnRun.addEventListener('click', async () => {
      btnRun.disabled = true;
      errEl.textContent = '';
      setOpen(true);
      try {
        const seed = Math.floor(Math.random() * 900000) + 10000;
        const payload = {
          seed,
          groupCount: Number(document.getElementById('ls-count').value) || 16,
          spread: document.getElementById('ls-spread').value,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        const det = data.detection;
        document.getElementById('ls-m-cnt').textContent = `${det.totalBoxes} 人`;
        document.getElementById('ls-m-clu').textContent = `${det.largestCluster} 人 / ${det.density}%`;
        const evEl = document.getElementById('ls-m-ev');
        const evNames = (det.events || []).map((e) => e.type).join(' + ');
        evEl.textContent = evNames ? `触发：${evNames}` : '正常通行（未触发）';
        evEl.className = `ls-metric-val ${det.triggered ? 'ls-danger' : 'ls-ok'}`;
        document.getElementById('ls-m-ms').textContent = String(data.seed);

        const chk = data.hiddenTruthCheck;
        document.getElementById('ls-truth').textContent =
          `真值核验：生成 ${chk.generatedCount} 人，像素检测 ${chk.detectedCount} 人（误差 ${chk.absError} 人）｜${(det.events || []).map((e) => e.reason).join('；') || '人群分散，无聚集风险'}`;
        document.getElementById('ls-meta').textContent =
          `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;

        if (lastBlobUrl) URL.revokeObjectURL(lastBlobUrl);
        lastBlobUrl = dataUrlToBlobUrl(data.imageDataUrl);
        const plateKey = payload.spread === 'tight'
          ? (payload.groupCount >= 20 ? 'crowd' : (data.seed % 2 ? 'gather' : 'circle'))
          : payload.spread === 'medium' ? 'busy' : (payload.groupCount >= 20 ? 'busy' : 'quiet');
        const paintAlgo = () => {
          const img = new Image();
          img.onload = () => {
            if (plate.token !== token) return;
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            ctx.drawImage(img, 0, 0);
            for (const b of det.boxes || []) {
              const x = (b.cx - b.w / 2) * canvas.width;
              const y = (b.cy - b.h / 2) * canvas.height;
              const w = b.w * canvas.width, h = b.h * canvas.height;
              ctx.strokeStyle = 'rgba(11,18,32,0.82)';
              ctx.lineWidth = 4;
              ctx.strokeRect(x, y, w, h);
              ctx.strokeStyle = b.muted ? '#10B981' : (det.triggered ? '#EF4444' : '#38BDF8');
              ctx.lineWidth = 2;
              ctx.strokeRect(x, y, w, h);
            }
          };
          img.src = lastBlobUrl;
        };
        const paintPlate = () => {
          if (plate.token !== token) return;
          if (canvas.width !== 960 || canvas.height !== 540) { canvas.width = 960; canvas.height = 540; }
          window.StreetPlate.draw(ctx, plateKey, 0, 0, 960, 540, paintPlate);
        };
        const token = plate.token = Symbol();
        plate.paint = () => {
          const on = Boolean(window.StreetPlate);
          plateBtn.hidden = !on;
          plateBtn.textContent = plate.algo ? '切回 AI 示意画面' : '切到算法图层核对';
          plateBtn.setAttribute('aria-pressed', String(plate.algo));
          if (on && !plate.algo) paintPlate(); else paintAlgo();
        };
        plate.paint();
        if (window.StreetPlate) document.getElementById('ls-truth').textContent += '｜画面为 AI 示意场景，人数与聚拢度来自合成参数。';
      } catch (e) {
        errEl.textContent = `推演失败：${e.message}`;
      } finally {
        btnRun.disabled = false;
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
