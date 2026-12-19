// #07 图片轨迹溯源 · 现场随机合成压测（随机验证）
(() => {
  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <button type="button" class="ls-bar" id="ls-toggle" aria-expanded="false" aria-controls="ls-body">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
        <span class="ls-title">合成演练 · 跨镜头检索</span>
        <span class="ls-tag">展开演练</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div id="ls-body" class="ls-body">
        <div class="ls-controls">
          <label class="ls-field">目标衣着
            <select id="ls-color">
              <option value="red" selected>酒红冲锋衣</option>
              <option value="blue">深蓝风衣</option>
              <option value="amber">明黄外套</option>
              <option value="green">翠绿夹克</option>
            </select>
          </label>
          <label class="ls-field">出现点位数 <input id="ls-cams" type="number" min="3" max="5" value="4" /></label>
          <label class="ls-field">纯干扰图数 <input id="ls-dist" type="number" min="2" max="6" value="3" /></label>
          <button id="ls-run" class="ls-btn" type="button">运行合成演练</button>
        </div>
        <div id="ls-err" class="ls-error"></div>
        <div class="ls-metrics">
          <div class="ls-metric"><div class="ls-metric-label">跨镜命中数 / 图库数</div><div id="ls-m-hit" class="ls-metric-val ls-ok">-</div></div>
          <div class="ls-metric"><div class="ls-metric-label">演练编号</div><div id="ls-m-ms" class="ls-metric-val">-</div></div>
        </div>
        <div id="ls-truth" class="ls-truth">切换目标和点位数，检查候选次序与检出范围。</div>
        <details class="ls-proof"><summary>验真信息</summary><div id="ls-meta" class="ls-meta"></div></details>
        <div id="ls-thumbs" class="ls-thumbs"></div>
        <div class="ls-compliance">
          <span>演练仅用合成画面，结果待人工核对。</span>
          <span>零人脸API · 头部22%强制遮蔽 · 纯外观特征重排</span>
        </div>
      </div>
    `;
    if (document.documentElement.dataset.product === '07') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=backpack" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const ribbon = document.querySelector('.compliance-ribbon') || document.querySelector('header');
    if (ribbon && ribbon.parentNode) ribbon.parentNode.insertBefore(host, ribbon.nextSibling);
    else document.body.prepend(host);

    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const thumbsEl = document.getElementById('ls-thumbs');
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
      detail.textContent = '切换目标和点位数，检查候选次序与检出范围。';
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
          targetColor: document.getElementById('ls-color').value,
          cameras: Number(document.getElementById('ls-cams').value) || 4,
          distractors: Number(document.getElementById('ls-dist').value) || 3,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        const det = data.detection;
        const chk = data.hiddenTruthCheck;
        document.getElementById('ls-m-hit').textContent = `${det.matchedCount} / ${det.totalGallery} 张`;
        document.getElementById('ls-m-ms').textContent = String(data.seed);
        document.getElementById('ls-truth').textContent =
          `目标「${data.params.targetColorLabel}」召回 ${chk.truePositives}/${chk.expectedTargetFrames}（召回率 ${chk.recallPct}% · 精确率 ${chk.precisionPct}% · 误报 ${chk.falsePositives}），实时轨迹：${(det.trajectoryChain || '未达阈值').replace(/CAM-?(\d+)/gi,'机位 $1')}`;
        document.getElementById('ls-meta').textContent =
          `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;

        thumbsEl.innerHTML = '';
        const qCard = document.createElement('div');
        qCard.className = 'ls-thumb ls-hit';
        const qImg = document.createElement('img');
        qImg.src = data.imageDataUrl;
        qImg.alt = '现场合成目标截片';
        const qCap = document.createElement('div');
        qCap.className = 'ls-thumb-cap';
        qCap.textContent = `检索目标（${data.params.targetColorLabel} · 遮头22%）`;
        qCard.append(qImg, qCap);
        thumbsEl.append(qCard);

        for (const h of det.ranked || []) {
          const card = document.createElement('div');
          card.className = `ls-thumb${h.matched ? ' ls-hit' : ''}`;
          const img = document.createElement('img');
          img.src = h.imageDataUrl;
          img.alt = h.cameraName;
          const cap = document.createElement('div');
          cap.className = 'ls-thumb-cap';
          cap.textContent = `${h.matched ? '✓命中' : '排除'} ${h.score}% · ${h.cameraName.replace(/CAM-?(\d+)/gi,'机位 $1')} ${h.timestamp}`;
          card.append(img, cap);
          thumbsEl.append(card);
        }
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
