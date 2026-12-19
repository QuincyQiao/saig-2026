// #03 晕倒跌倒识别 · 现场随机合成压测（随机验证）
(() => {
  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <button type="button" class="ls-bar" id="ls-toggle" aria-expanded="false" aria-controls="ls-body">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
        <span class="ls-title">合成演练 · 持续低姿</span>
        <span class="ls-tag">展开演练</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div id="ls-body" class="ls-body">
        <div class="ls-controls">
          <label class="ls-field">目标姿态
            <select id="ls-fallen">
              <option value="true" selected>模拟倒地/晕倒</option>
              <option value="false">模拟正常站立/坐姿</option>
            </select>
          </label>
          <label class="ls-field">周围旁观人数
            <input id="ls-bystanders" type="number" min="1" max="6" value="2" />
          </label>
          <button id="ls-run" class="ls-btn" type="button">运行合成演练</button>
        </div>
        <div id="ls-err" class="ls-error"></div>
        <div class="ls-grid">
          <div class="ls-stage">
            <canvas id="ls-canvas" width="640" height="420"></canvas>
            <div class="ls-watermark">合成演练 · 非实景</div>
          </div>
          <div class="ls-info">
            <div class="ls-metrics">
              <div class="ls-metric"><div class="ls-metric-label">实时姿态研判</div><div id="ls-m-st" class="ls-metric-val ls-warn">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">连续倒地时长</div><div id="ls-m-dur" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">演练编号</div><div id="ls-m-ms" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">主轴倾角 / 宽高比</div><div id="ls-m-ang" class="ls-metric-val">-</div></div>
            </div>
            <div id="ls-truth" class="ls-truth">用连续三帧核对姿态变化和持续时间。</div>
            <details class="ls-proof"><summary>验真信息</summary><div id="ls-meta" class="ls-meta"></div></details>
          </div>
        </div>
        <div class="ls-compliance">
          <span>演练仅用合成画面，结果待人工核对。</span>
          <span>零人脸识别 · 仅输出匿名骨架与救助提醒</span>
        </div>
      </div>
    `;
    if (document.documentElement.dataset.product === '03') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=fall" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const top = document.querySelector('header.topbar') || document.querySelector('header');
    if (top && top.parentNode) top.parentNode.insertBefore(host, top.nextSibling);
    else document.body.prepend(host);

    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');

    // 品牌站注入 window.StreetPlate 时，演练结果展示 AI 摄影示意画面（按设定场景匹配），
    // 合成像素与检测结果不变，可一键切回算法图层核对框/骨架；本地无此对象保持原样。
    const plate = () => (typeof window !== 'undefined' && window.StreetPlate) || null;
    const plateKey = (p) => p.fallen ? (p.seed % 2 ? 'fall' : 'sidefall') : (p.seed % 2 ? 'walk' : 'sit');
    const stageEl = host.querySelector('.ls-stage');
    const markEl = host.querySelector('.ls-watermark');
    const markText = markEl ? markEl.textContent : '';
    let lastAlgo = null, lastKey = null, showAlgo = false;
    const layerBtn = document.createElement('button');
    layerBtn.type = 'button';
    layerBtn.hidden = true;
    layerBtn.style.cssText = 'position:absolute;top:10px;right:10px;padding:4px 9px;border:0;border-radius:5px;background:#ffffffeb;color:#112e4b;font-size:12px;cursor:pointer';
    layerBtn.addEventListener('click', () => { showAlgo = !showAlgo; paint(); });
    if (stageEl) stageEl.append(layerBtn);
    function paint() {
      const photo = !!(plate() && lastKey && !showAlgo);
      layerBtn.hidden = !(plate() && lastKey && lastAlgo);
      layerBtn.textContent = photo ? '切到算法图层核对' : '切回 AI 摄影画面';
      if (markEl) markEl.textContent = photo ? 'AI 摄影示意 · 指标来自合成参数' : markText;
      if (photo) {
        if (canvas.width !== 960 || canvas.height !== 540) { canvas.width = 960; canvas.height = 540; }
        plate().draw(ctx, lastKey, 0, 0, canvas.width, canvas.height, paint);
      } else if (lastAlgo) lastAlgo();
    }
    const toggle = host.querySelector('#ls-toggle');
    const detail = host.querySelector('#ls-truth');
    const proof = host.querySelector('.ls-proof');
    const result = host.querySelector('.ls-grid, .ls-metrics');
    const reflect = () => {
      const open = bodyEl.classList.contains('ls-open');
      toggle.setAttribute('aria-expanded', String(open));
      toggle.querySelector('.ls-tag').textContent = open ? '收起演练' : '展开演练';
    };
    toggle.addEventListener('click', () => {bodyEl.classList.toggle('ls-open'); reflect();});
    const reset = () => {
      detail.textContent = '用连续三帧核对姿态变化和持续时间。';
      errEl.textContent = '';
      if(proof) {proof.open=false;proof.hidden=true;}
      if(result && !result.contains(detail)) result.hidden=true;
      host.querySelector('#ls-thumbs')?.replaceChildren();
    };
    host.querySelector('.ls-controls').addEventListener('input',reset);
    reset();

    btnRun.addEventListener('click', async () => {
      reset();
      const fields = [...host.querySelectorAll('input,select')];
      if (fields.some(el=>!el.checkValidity() || (el.type==='number'&&!el.value))) {
        errEl.textContent = '请核对输入值是否在允许范围内。'; return;
      }
      fields.forEach(el=>el.disabled=true);
      btnRun.disabled = true;
      btnRun.textContent = '演练中…';
      errEl.textContent = '';
      bodyEl.classList.add('ls-open');
      try {
        const seed = Math.floor(Math.random() * 900000) + 10000;
        const payload = {
          seed,
          fallen: document.getElementById('ls-fallen').value === 'true',
          bystanders: Number(document.getElementById('ls-bystanders').value) || 2,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        const det = data.detection;
        const stEl = document.getElementById('ls-m-st');
        stEl.textContent = det.primaryPostureLabel || '-';
        stEl.className = `ls-metric-val ${det.isFallSuspected ? 'ls-danger' : 'ls-ok'}`;
        document.getElementById('ls-m-dur').textContent = `${det.continuousFallSec} 秒（${det.alertTriggered ? '触发救助提醒' : '未触发'}）`;
        document.getElementById('ls-m-ms').textContent = String(data.seed);
        const p0 = det.persons?.[0];
        document.getElementById('ls-m-ang').textContent = p0?.metrics
          ? `${p0.metrics.torsoAngleDeg}° / ${p0.metrics.bboxAspectRatio}`
          : '-';

        const chk = data.hiddenTruthCheck;
        const tl = (det.timeline || []).map((f) => `第 ${f.tSec} 秒 ${f.isFallSuspected ? '倒地' : '正常'}`).join(' → ');
        document.getElementById('ls-truth').textContent =
          `设定为${chk.generatedFallen ? '倒地' : '正常'}，像素检出为${chk.detectedFallen ? '疑似倒地' : '正常'}（${chk.matched ? '完全一致✓' : '存在偏差'}），时序帧：${tl}`;
        document.getElementById('ls-meta').textContent =
          `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;

        const img = new Image();
        lastAlgo = null;
        lastKey = plateKey(payload);
        showAlgo = false;
        const drawAlgo = () => {
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          ctx.drawImage(img, 0, 0);
          for (const p of det.persons || []) {
            const b = p.bbox;
            if (b) {
              ctx.strokeStyle = p.isFallSuspected ? '#ef4444' : '#22c55e';
              ctx.lineWidth = 3;
              ctx.strokeRect(b.x * canvas.width, b.y * canvas.height, b.width * canvas.width, b.height * canvas.height);
            }
            ctx.fillStyle = '#38bdf8';
            for (const kp of p.keypoints || []) {
              ctx.beginPath();
              ctx.arc(kp.x * canvas.width, kp.y * canvas.height, 4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        };
        img.onload = () => { lastAlgo = drawAlgo; paint(); };
        img.src = data.imageDataUrl;
        if (result) result.hidden=false;
        if (proof) proof.hidden=false;
      } catch (e) {
        errEl.textContent = '本轮未取得完整结果，请核对设置后重试。';
      } finally {
        fields.forEach(el=>el.disabled=false);
        btnRun.textContent = '运行合成演练';
        btnRun.disabled = false;
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
