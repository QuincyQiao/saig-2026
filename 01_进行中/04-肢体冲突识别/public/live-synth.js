// #04 肢体冲突识别 · 现场随机合成压测（随机验证）
(() => {
  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <button type="button" class="ls-bar" id="ls-toggle" aria-expanded="false" aria-controls="ls-body">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
        <span class="ls-title">合成演练 · 多人互动</span>
        <span class="ls-tag">展开演练</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div id="ls-body" class="ls-body">
        <div class="ls-controls">
          <label class="ls-field">交互场景
            <select id="ls-conflict">
              <option value="true" selected>模拟激烈推搡/冲突</option>
              <option value="false">模拟友好通行/同步舞蹈</option>
            </select>
          </label>
          <label class="ls-field">画面人数
            <input id="ls-crowd" type="number" min="2" max="6" value="3" />
          </label>
          <button id="ls-run" class="ls-btn" type="button">运行合成演练</button>
        </div>
        <div id="ls-err" class="ls-error"></div>
        <div class="ls-grid">
          <div class="ls-stage">
            <canvas id="ls-canvas" width="640" height="420"></canvas>
            <div class="ls-watermark">合成演练 · 非实景</div>
            <button type="button" class="ls-btn" id="ls-plate" hidden style="position:absolute;right:8px;bottom:8px;padding:4px 10px;font-size:12px;z-index:2">切到算法图层核对</button>
          </div>
          <div class="ls-info">
            <div class="ls-metrics">
              <div class="ls-metric"><div class="ls-metric-label">实时冲突研判</div><div id="ls-m-st" class="ls-metric-val ls-warn">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">峰值冲突分</div><div id="ls-m-sc" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">演练编号</div><div id="ls-m-ms" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">检出匿名人数</div><div id="ls-m-pc" class="ls-metric-val">-</div></div>
            </div>
            <div id="ls-truth" class="ls-truth">对比三帧动作变化，核对风险提示与场景设定是否相符。</div>
            <details class="ls-proof"><summary>验真信息</summary><div id="ls-meta" class="ls-meta"></div></details>
          </div>
        </div>
        <div class="ls-compliance">
          <span>演练仅用合成画面，结果待人工核对。</span>
          <span>零人脸识别 · 仅14躯干四肢关节点与冲突提示</span>
        </div>
      </div>
    `;
    if (document.documentElement.dataset.product === '04') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=conflict" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const top = document.querySelector('header.topbar') || document.querySelector('header');
    if (top && top.parentNode) top.parentNode.insertBefore(host, top.nextSibling);
    else document.body.prepend(host);

    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');
    const plateBtn = document.getElementById('ls-plate');
    const plateState = { algo: false, token: null, paint: null };
    plateBtn.parentElement.style.position ||= 'relative';
    plateBtn.addEventListener('click', () => { plateState.algo = !plateState.algo; plateState.paint?.(); });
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
      detail.textContent = '对比三帧动作变化，核对风险提示与场景设定是否相符。';
      errEl.textContent = '';
      if(proof) {proof.open=false;proof.hidden=true;}
      plateBtn.hidden=true; plateState.token=null; plateState.paint=null;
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
          conflict: document.getElementById('ls-conflict').value === 'true',
          crowdSize: Number(document.getElementById('ls-crowd').value) || 3,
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
        stEl.textContent = det.sceneLabel || '-';
        stEl.className = `ls-metric-val ${det.isConflictSuspected ? 'ls-danger' : 'ls-ok'}`;
        document.getElementById('ls-m-sc').textContent = `${det.conflictScore} 分`;
        document.getElementById('ls-m-ms').textContent = String(data.seed);
        document.getElementById('ls-m-pc').textContent = `${det.personCount} 人`;

        const chk = data.hiddenTruthCheck;
        const tl = (det.timeline || []).map((f) => `帧${f.frameIndex + 1}:${f.conflictScore}分`).join(' → ');
        document.getElementById('ls-truth').textContent =
          `设定为${chk.generatedConflict ? '肢体冲突' : '非冲突对照'}（${chk.generatedCrowd}人），检出为${chk.detectedConflict ? '疑似冲突' : '已排除/正常'}（检出${chk.detectedCrowd}人，判定${chk.matched ? '一致✓' : '偏差'}），序列分：${tl}`;
        document.getElementById('ls-meta').textContent =
          `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;

        // 品牌站展示 AI 摄影示意；合成像素与检测结果不变，可切回算法图层核对框线与矢量。
        const plateKey = payload.conflict
          ? (data.seed % 2 ? 'conflict' : 'argue')
          : ['dance', 'walk', 'playful', 'hug'][data.seed % 4];
        const paintAlgo = () => {
          const img = new Image();
          img.onload = () => {
            if (plateState.token !== token) return;
            canvas.width = img.naturalWidth;
            canvas.height = img.naturalHeight;
            ctx.drawImage(img, 0, 0);
            for (const p of det.persons || []) {
              if (p.bbox) {
                ctx.strokeStyle = det.isConflictSuspected ? '#f97316' : '#38bdf8';
                ctx.lineWidth = 2;
                ctx.strokeRect(p.bbox.x * canvas.width, p.bbox.y * canvas.height, p.bbox.width * canvas.width, p.bbox.height * canvas.height);
              }
            }
            for (const pair of det.pairInteractions || []) {
              for (const v of pair.vectors || []) {
                ctx.beginPath();
                ctx.moveTo(v.fromX * canvas.width, v.fromY * canvas.height);
                ctx.lineTo(v.toX * canvas.width, v.toY * canvas.height);
                ctx.strokeStyle = pair.conflictScore >= 52 ? '#ef4444' : '#22c55e';
                ctx.lineWidth = pair.conflictScore >= 52 ? 3 : 2;
                ctx.stroke();
              }
            }
          };
          img.src = data.imageDataUrl;
        };
        const paintPlate = () => {
          if (plateState.token !== token) return;
          if (canvas.width !== 960 || canvas.height !== 540) { canvas.width = 960; canvas.height = 540; }
          window.StreetPlate.draw(ctx, plateKey, 0, 0, 960, 540, paintPlate);
        };
        const token = plateState.token = Symbol();
        plateState.paint = () => {
          const on = Boolean(window.StreetPlate);
          plateBtn.hidden = !on;
          plateBtn.textContent = plateState.algo ? '切回 AI 示意画面' : '切到算法图层核对';
          plateBtn.setAttribute('aria-pressed', String(plateState.algo));
          if (on && !plateState.algo) paintPlate(); else paintAlgo();
        };
        plateState.paint();
        if (window.StreetPlate) detail.textContent += '。画面为 AI 示意场景，人数与分数来自合成参数。';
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
