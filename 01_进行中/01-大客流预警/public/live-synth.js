// #01 大客流预警 · 现场随机合成压测（随机验证）
(() => {
  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <button type="button" class="ls-bar" id="ls-toggle" aria-expanded="false" aria-controls="ls-body">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
        <span class="ls-title">合成演练 · 客流分布</span>
        <span class="ls-tag">展开演练</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div id="ls-body" class="ls-body">
        <div class="ls-controls">
          <label class="ls-field">态势
            <select id="ls-scenario">
              <option value="normal">常态(8-18人)</option>
              <option value="crowded" selected>拥挤(25-38人)</option>
              <option value="congested">高密(44-58人)</option>
            </select>
          </label>
          <label class="ls-field">人数
            <input id="ls-count" type="number" min="5" max="65" value="32" />
          </label>
          <label class="ls-field">场景
            <select id="ls-scene">
              <option value="bagong">巴公房子广场</option>
              <option value="lihuangpi">黎黄陂路街口</option>
            </select>
          </label>
          <button id="ls-run" class="ls-btn" type="button">运行合成演练</button>
        </div>
        <div id="ls-err" class="ls-error"></div>
        <div class="ls-grid">
          <div class="ls-stage">
            <canvas id="ls-canvas" width="640" height="360"></canvas>
            <div class="ls-watermark">合成演练 · 非实景</div>
          </div>
          <div class="ls-info">
            <div class="ls-metrics">
              <div class="ls-metric"><div class="ls-metric-label">实时检出人数</div><div id="ls-m-det" class="ls-metric-val ls-ok">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">预警态势级别</div><div id="ls-m-lv" class="ls-metric-val ls-warn">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">演练编号</div><div id="ls-m-ms" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">数据来源</div><div id="ls-m-eng" class="ls-metric-val">-</div></div>
            </div>
            <div id="ls-truth" class="ls-truth">调整人数和场景，核对识别人数与重点区域密度。</div>
            <details class="ls-proof"><summary>验真信息</summary><div id="ls-meta" class="ls-meta"></div></details>
          </div>
        </div>
        <div class="ls-compliance">
          <span>演练仅用合成画面，结果待人工核对。</span>
          <span>仅显示匿名编号</span>
        </div>
      </div>
    `;
    if (document.documentElement.dataset.product === '01') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=crowd" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const header = document.querySelector('header');
    if (header && header.parentNode) header.parentNode.insertBefore(host, header.nextSibling);
    else document.body.prepend(host);

    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const scenarioEl = document.getElementById('ls-scenario');
    const countEl = document.getElementById('ls-count');
    const sceneEl = document.getElementById('ls-scene');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');

    // 品牌站注入 window.StreetPlate 时，演练结果展示 AI 摄影示意画面（按设定场景匹配），
    // 合成像素与检测结果不变，可一键切回算法图层核对框/骨架；本地无此对象保持原样。
    const plate = () => (typeof window !== 'undefined' && window.StreetPlate) || null;
    const plateKey = (p) => {
      const n = +p.count || 0;
      if (n <= 10) return 'quiet';
      if (n <= 22) return 'busy';
      return p.scene === 'lihuangpi' ? 'river' : 'crowd';
    };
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

    scenarioEl.addEventListener('change', () => {
      const defaults = { normal: 14, crowded: 32, congested: 50 };
      countEl.value = String(defaults[scenarioEl.value] || 30);
    });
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
      detail.textContent = '调整人数和场景，核对识别人数与重点区域密度。';
      errEl.textContent = '';
      if(proof) {proof.open=false;proof.hidden=true;}
      if(result && !result.contains(detail)) result.hidden=true;
      host.querySelector('#ls-thumbs')?.replaceChildren();
    };
    host.querySelector('.ls-controls').addEventListener('input',reset);
    reset();

    async function run() {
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
          scenario: scenarioEl.value,
          count: Number(countEl.value) || 30,
          scene: sceneEl.value,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        document.getElementById('ls-m-det').textContent = `${data.detection.count} 人`;
        document.getElementById('ls-m-lv').textContent = data.analysis?.levelText || '-';
        document.getElementById('ls-m-ms').textContent = String(data.seed);
        document.getElementById('ls-m-eng').textContent = '合成画面';

        const chk = data.hiddenTruthCheck;
        document.getElementById('ls-truth').textContent =
          `设定  ${chk.generatedCount} 人，检出 ${chk.detectedCount} 人，绝对误差 ${chk.absError} 人（准确率 ${chk.accuracyPct}%），主区域密度 ${data.analysis?.primary?.density ?? 0} 人/㎡`;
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
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.font = '12px sans-serif';
          for (const b of data.detection.boxes || []) {
            const x = b.x * canvas.width;
            const y = b.y * canvas.height;
            const w = b.w * canvas.width;
            const h = b.h * canvas.height;
            ctx.strokeRect(x, y, w, h);
            ctx.fillStyle = 'rgba(2, 132, 199, 0.8)';
            ctx.fillRect(x, Math.max(0, y - 15), 36, 15);
            ctx.fillStyle = '#fff';
            ctx.fillText(b.id, x + 3, Math.max(11, y - 4));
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
    }

    btnRun.addEventListener('click', run);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
