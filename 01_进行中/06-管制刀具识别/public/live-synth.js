// #06 管制刀具识别 · 现场随机合成压测（随机验证）
(() => {
  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <button type="button" class="ls-bar" id="ls-toggle" aria-expanded="false" aria-controls="ls-body">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
        <span class="ls-title">合成演练 · 器物轮廓</span>
        <span class="ls-tag">展开演练</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div id="ls-body" class="ls-body">
        <div class="ls-controls">
          <label class="ls-field">目标场景
            <select id="ls-blade">
              <option value="true" selected>含疑似金属长刃</option>
              <option value="false">不含刀具(纯干扰物对照)</option>
            </select>
          </label>
          <label class="ls-field">干扰物
            <select id="ls-dist">
              <option value="umbrella" selected>长柄伞</option>
              <option value="phone">手机</option>
              <option value="bottle">水瓶</option>
              <option value="none">无</option>
            </select>
          </label>
          <label class="ls-field">角度° <input id="ls-angle" type="number" min="0" max="180" value="35" /></label>
          <button id="ls-run" class="ls-btn" type="button">运行合成演练</button>
        </div>
        <div id="ls-err" class="ls-error"></div>
        <div class="ls-grid">
          <div class="ls-stage">
            <canvas id="ls-canvas" width="720" height="450"></canvas>
            <div class="ls-watermark">合成演练 · 非实景</div>
          </div>
          <div class="ls-info">
            <div class="ls-metrics">
              <div class="ls-metric"><div class="ls-metric-label">实时涉械置信度</div><div id="ls-m-conf" class="ls-metric-val ls-warn">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">触发研判</div><div id="ls-m-hit" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">演练编号</div><div id="ls-m-ms" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">金属度 / 长宽比</div><div id="ls-m-feat" class="ls-metric-val">-</div></div>
            </div>
            <div id="ls-truth" class="ls-truth">改变道具角度，观察相似物是否造成误报。</div>
            <details class="ls-proof"><summary>验真信息</summary><div id="ls-meta" class="ls-meta"></div></details>
          </div>
        </div>
        <div class="ls-compliance">
          <span>演练仅用合成画面，结果待人工核对。</span>
          <span>疑似持械提示 · 待人工复核</span>
        </div>
      </div>
    `;
    if (document.documentElement.dataset.product === '06') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=umbrella" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const header = document.querySelector('header');
    if (header && header.parentNode) header.parentNode.insertBefore(host, header.nextSibling);
    else document.body.prepend(host);

    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');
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
      detail.textContent = '改变道具角度，观察相似物是否造成误报。';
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
          hasBlade: document.getElementById('ls-blade').value === 'true',
          distractor: document.getElementById('ls-dist').value,
          angle: Number(document.getElementById('ls-angle').value) || 35,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        const det = data.detection;
        document.getElementById('ls-m-conf').textContent = `${det.confidence}%`;
        const hitEl = document.getElementById('ls-m-hit');
        hitEl.textContent = det.triggered ? '疑似持械提示' : '低于提示线';
        hitEl.className = `ls-metric-val ${det.triggered ? 'ls-danger' : 'ls-ok'}`;
        document.getElementById('ls-m-ms').textContent = String(data.seed);
        const ft = det.features;
        document.getElementById('ls-m-feat').textContent = ft ? `金属${ft.metal}% / 比${ft.ratio}` : '无高金属区';

        const chk = data.hiddenTruthCheck;
        document.getElementById('ls-truth').textContent =
          `设定为${chk.generatedHasBlade ? '含模拟长刃' : '纯干扰物(' + document.getElementById('ls-dist').selectedOptions[0].textContent + ')'}，检出为${chk.detectedBlade ? '触发涉械提示' : '未触发'}（${chk.matched ? '一致✓' : '偏差'}）` +
          (ft ? `，刀尖锥度${ft.tip}% · 握柄${ft.grip}% · 边缘${ft.edge}%` : '');
        document.getElementById('ls-meta').textContent =
          `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;

        const img = new Image();
        img.onload = () => {
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          ctx.drawImage(img, 0, 0);
          if (det.box) {
            ctx.strokeStyle = det.triggered ? '#ef4444' : '#38bdf8';
            ctx.lineWidth = 3;
            ctx.strokeRect(det.box.x, det.box.y, det.box.w, det.box.h);
          }
        };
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
