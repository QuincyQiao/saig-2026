// #02 车流与穿行识别 · 现场随机合成压测（随机验证）
(() => {
  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <button type="button" class="ls-bar" id="ls-toggle" aria-expanded="false" aria-controls="ls-body">
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
        <span class="ls-title">合成演练 · 车辆穿行</span>
        <span class="ls-tag">展开演练</span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div id="ls-body" class="ls-body">
        <div class="ls-controls">
          <label class="ls-field">机动车 <input id="ls-cars" type="number" min="0" max="8" value="2" /></label>
          <label class="ls-field">非机动车 <input id="ls-bikes" type="number" min="0" max="8" value="2" /></label>
          <label class="ls-field">行人 <input id="ls-peds" type="number" min="0" max="10" value="3" /></label>
          <label class="ls-field"><input id="ls-intrusion" type="checkbox" checked /> 模拟闯入禁行区</label>
          <button id="ls-run" class="ls-btn" type="button">运行合成演练</button>
        </div>
        <div id="ls-err" class="ls-error"></div>
        <div class="ls-grid">
          <div class="ls-stage">
            <canvas id="ls-canvas" width="960" height="540"></canvas>
            <div class="ls-watermark">合成演练 · 非实景</div>
          </div>
          <div class="ls-info">
            <div class="ls-metrics">
              <div class="ls-metric"><div class="ls-metric-label">实测三类计数</div><div id="ls-m-cnt" class="ls-metric-val ls-ok">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">闯入/穿行提示</div><div id="ls-m-alt" class="ls-metric-val ls-warn">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">演练编号</div><div id="ls-m-ms" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">数据来源</div><div id="ls-m-eng" class="ls-metric-val">-</div></div>
            </div>
            <div id="ls-truth" class="ls-truth">设置三类目标数量，核对禁行区内的识别结果。</div>
            <details class="ls-proof"><summary>验真信息</summary><div id="ls-meta" class="ls-meta"></div></details>
          </div>
        </div>
        <div class="ls-compliance">
          <span>演练仅用合成画面，结果待人工核对。</span>
          <span>零车牌/人脸识别 · 仅作人工复核提示</span>
        </div>
      </div>
    `;
    if (document.documentElement.dataset.product === '02') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=traffic" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const ribbon = document.querySelector('.compliance-ribbon') || document.querySelector('header');
    if (ribbon && ribbon.parentNode) ribbon.parentNode.insertBefore(host, ribbon.nextSibling);
    else document.body.prepend(host);

    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');

    // 品牌站注入 window.StreetPlate 时，演练结果展示 AI 摄影示意画面（按设定场景匹配），
    // 合成像素与检测结果不变，可一键切回算法图层核对框/骨架；本地无此对象保持原样。
    const plate = () => (typeof window !== 'undefined' && window.StreetPlate) || null;
    const plateKey = (p) => {
      if (p.intrusion && p.bikes > 0) return p.seed % 2 ? 'scooter' : 'trike';
      if (p.cars >= p.bikes && p.cars > 0) return 'cars';
      if (p.bikes > 0) return 'bike';
      return 'busy';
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
      detail.textContent = '设置三类目标数量，核对禁行区内的识别结果。';
      errEl.textContent = '';
      if(proof) {proof.open=false;proof.hidden=true;}
      if(result && !result.contains(detail)) result.hidden=true;
      host.querySelector('#ls-thumbs')?.replaceChildren();
    };
    host.querySelector('.ls-controls').addEventListener('input',reset);
    reset();

    const COLOR = { motor_vehicle: '#f97316', non_motor_vehicle: '#eab308', pedestrian: '#38bdf8' };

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
          cars: Number(document.getElementById('ls-cars').value) || 0,
          bikes: Number(document.getElementById('ls-bikes').value) || 0,
          pedestrians: Number(document.getElementById('ls-peds').value) || 0,
          intrusion: document.getElementById('ls-intrusion').checked,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        const c = data.detection.counts || {};
        document.getElementById('ls-m-cnt').textContent = `车${c.motor_vehicle || 0} / 非${c.non_motor_vehicle || 0} / 人${c.pedestrian || 0}`;
        const alts = data.detection.alerts || [];
        const altEl = document.getElementById('ls-m-alt');
        altEl.textContent = alts.length ? `${alts.length} 条闯入提示` : '0 条（合规通行）';
        altEl.className = `ls-metric-val ${alts.length ? 'ls-danger' : 'ls-ok'}`;
        document.getElementById('ls-m-ms').textContent = String(data.seed);
        document.getElementById('ls-m-eng').textContent = '合成画面';

        const chk = data.hiddenTruthCheck;
        document.getElementById('ls-truth').textContent =
          `生成 ${chk.generatedTotal} 个目标（车${chk.generatedCounts.motor_vehicle}/非${chk.generatedCounts.non_motor_vehicle}/人${chk.generatedCounts.pedestrian}），像素实测 ${chk.detectedTotal} 个（误差 ${chk.absError}）；禁行闯入预期=${chk.generatedIntrusion ? '有' : '无'}，检出为${chk.detectedIntrusion ? '有' : '无'}（${chk.intrusionMatched ? '一致✓' : '偏差'}）`;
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
          // 叠加禁行区轮廓
          for (const z of data.zones || []) {
            if (!Array.isArray(z.points) || z.points.length < 3) continue;
            ctx.beginPath();
            z.points.forEach((pt, idx) => {
              const px = pt.x * canvas.width, py = pt.y * canvas.height;
              if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            });
            ctx.closePath();
            ctx.strokeStyle = z.type === 'no_entry' ? 'rgba(239,68,68,0.8)' : 'rgba(56,189,248,0.6)';
            ctx.lineWidth = 2;
            ctx.stroke();
          }
          // 叠加检测框
          ctx.font = 'bold 13px sans-serif';
          for (const d of data.detection.detections || []) {
            const b = d.bbox;
            const x = b.x * canvas.width, y = b.y * canvas.height;
            const w = b.w * canvas.width, h = b.h * canvas.height;
            ctx.strokeStyle = d.intrusion ? '#ef4444' : (COLOR[d.cls] || '#38bdf8');
            ctx.lineWidth = d.intrusion ? 3 : 2;
            ctx.strokeRect(x, y, w, h);
            const txt = `${d.labelZh}${d.intrusion ? '·闯入' : ''}`;
            ctx.fillStyle = d.intrusion ? 'rgba(220,38,38,0.9)' : 'rgba(15,23,42,0.82)';
            ctx.fillRect(x, Math.max(0, y - 18), txt.length * 13 + 10, 18);
            ctx.fillStyle = '#fff';
            ctx.fillText(txt, x + 4, Math.max(13, y - 4));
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
