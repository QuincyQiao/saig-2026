// #06 管制刀具识别 · 现场随机合成压测（验证非硬编码）
(() => {
  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <div class="ls-bar">
        <span class="ls-title">🎲 现场随机合成压测 <span class="ls-tag">验证非硬编码</span></span>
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
          <button id="ls-run" class="ls-btn" type="button">🎲 随机生成新场景并实时检测</button>
          <button id="ls-toggle" class="ls-btn ls-btn-ghost" type="button">展开/收起</button>
        </div>
      </div>
      <div id="ls-body" class="ls-body">
        <div id="ls-err" class="ls-error"></div>
        <div class="ls-grid">
          <div class="ls-stage">
            <canvas id="ls-canvas" width="720" height="450"></canvas>
            <div class="ls-watermark">AI现场程序化合成 · 金属度/长宽比/锥度实时像素检测</div>
          </div>
          <div class="ls-info">
            <div class="ls-metrics">
              <div class="ls-metric"><div class="ls-metric-label">实时涉械置信度</div><div id="ls-m-conf" class="ls-metric-val ls-warn">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">触发研判</div><div id="ls-m-hit" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">像素检测耗时</div><div id="ls-m-ms" class="ls-metric-val">-</div></div>
              <div class="ls-metric"><div class="ls-metric-label">金属度 / 长宽比</div><div id="ls-m-feat" class="ls-metric-val">-</div></div>
            </div>
            <div id="ls-truth" class="ls-truth">点击按钮，现场按随机种子与角度绘制全新模拟道具/干扰物 PNG，仅送纯 PNG 字节流进像素几何算法分析。</div>
            <div id="ls-meta" class="ls-meta"></div>
          </div>
        </div>
        <div class="ls-compliance">
          <span>遵循公安数据红线，公网版仅支持程序化随机合成压测，不接收真实监控图。</span>
          <span>疑似持械提示 · 待人工复核</span>
        </div>
      </div>
    `;
    const header = document.querySelector('header');
    if (header && header.parentNode) header.parentNode.insertBefore(host, header.nextSibling);
    else document.body.prepend(host);

    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const canvas = document.getElementById('ls-canvas');
    const ctx = canvas.getContext('2d');
    document.getElementById('ls-toggle').addEventListener('click', () => bodyEl.classList.toggle('ls-open'));

    btnRun.addEventListener('click', async () => {
      btnRun.disabled = true;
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
        if (!resp.ok || !data.ok) throw new Error(data.error || `HTTP ${resp.status}`);

        const det = data.detection;
        document.getElementById('ls-m-conf').textContent = `${det.confidence}%`;
        const hitEl = document.getElementById('ls-m-hit');
        hitEl.textContent = det.triggered ? '疑似持械提示' : '低于阈值(日常物)';
        hitEl.className = `ls-metric-val ${det.triggered ? 'ls-danger' : 'ls-ok'}`;
        document.getElementById('ls-m-ms').textContent = `${data.elapsedMs} ms`;
        const ft = det.features;
        document.getElementById('ls-m-feat').textContent = ft ? `金属${ft.metal}% / 比${ft.ratio}` : '无高金属区';

        const chk = data.hiddenTruthCheck;
        document.getElementById('ls-truth').textContent =
          `真值核验：生成条件=${chk.generatedHasBlade ? '含模拟长刃' : '纯干扰物(' + chk.distractor + ')'}，实测=${chk.detectedBlade ? '触发涉械提示' : '未触发（排除误报）'}（${chk.matched ? '一致✓' : '偏差'}）` +
          (ft ? `｜刀尖锥度${ft.tip}% · 握柄${ft.grip}% · 边缘${ft.edge}%` : '');
        document.getElementById('ls-meta').textContent =
          `Seed=${data.seed} | 角度=${data.params.angle}° | PNG SHA-256=${data.imageSha256} | 检测=${data.elapsedMs}ms`;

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
      } catch (e) {
        errEl.textContent = `压测失败：${e.message}`;
      } finally {
        btnRun.disabled = false;
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
