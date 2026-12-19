import { eventNo, sceneLabel } from './labels.mjs';
// #10 统一预警看板 · 程序化多维演练流注入与街区动态风险重算（POST ./api/live-synth）
(() => {
  // 品牌站展示层：window.StreetPlate 存在时按告警类别/摘要匹配 AI 摄影示意，替换卡通示意抓拍（仅展示）。
  // 原 /api/shot 示意图保留为「算法图层」可切回核对；本地无 StreetPlate 时保持原样。
  const PLATE_NOTE = 'AI合成演练示意 · 按告警类别匹配场景，指标来自合成参数';
  function plateUrlForAlert(alert) {
    return window.StreetPlate?.alertUrl(alert) || '';
  }

  const SVG =
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const ICON_WAVE = `<svg ${SVG}><path d="M3 12h3l2.5-6 4 12 3-9 2 3H21"/></svg>`;
  const ICON_CHEV = `<svg ${SVG}><path d="m6 9 6 6 6-6"/></svg>`;
  const ICON_PLAY = `<svg ${SVG}><path d="M7 5.5v13l11-6.5z"/></svg>`;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toneOf(code) {
    if (code === 'critical') return 'ls-danger';
    if (code === 'high' || code === 'elevated') return 'ls-warn';
    return 'ls-ok';
  }

  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('section');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.setAttribute('aria-label', '程序化多维演练流与动态风险重算');
    host.innerHTML = `
      <button type="button" id="ls-toggle" class="ls-bar" aria-expanded="false" aria-controls="ls-body">
        <span class="ls-ico">${ICON_WAVE}</span>
        <span class="ls-title">合成演练 · 重算街区风险</span>
        <span class="ls-chip" id="ls-chip" title="街区综合风险指数">—</span>
        <span class="ls-chev">${ICON_CHEV}</span>
      </button>
      <div id="ls-body" class="ls-body" hidden>
        <div class="ls-controls">
          <label class="ls-field"><span>告警类别</span>
            <select id="ls-cat">
              <option value="" selected>随机 #01–#09</option>
              <option value="#01">#01 大客流</option>
              <option value="#02">#02 车流穿行</option>
              <option value="#03">#03 晕倒跌倒</option>
              <option value="#04">#04 肢体冲突</option>
              <option value="#05">#05 异常聚集</option>
              <option value="#06">#06 管制刀具</option>
              <option value="#07">#07 轨迹溯源</option>
              <option value="#08">#08 遮面包裹</option>
              <option value="#09">#09 抓拍检索</option>
            </select>
          </label>
          <label class="ls-field"><span>严重度</span>
            <select id="ls-sev">
              <option value="" selected>按规则推算</option>
              <option value="high">较高</option>
              <option value="medium">中等</option>
              <option value="low">较低</option>
            </select>
          </label>
          <button id="ls-run" class="ls-btn" type="button">${ICON_PLAY}<span>运行合成演练</span></button>
        </div>
        <div id="ls-err" class="ls-error" role="alert"></div>
        <div class="ls-metrics">
          <div class="ls-metric"><span class="ls-metric-label">街区风险指数</span><span id="ls-m-risk" class="ls-metric-val">—</span></div>
          <div class="ls-metric"><span class="ls-metric-label">等级 · 趋势</span><span id="ls-m-lv" class="ls-metric-val ls-metric-text">—</span></div>
          <div class="ls-metric"><span class="ls-metric-label">活跃 / 总量</span><span id="ls-m-act" class="ls-metric-val">—</span></div>
          <div class="ls-metric"><span class="ls-metric-label">演练编号</span><span id="ls-m-ms" class="ls-metric-val">—</span></div>
        </div>
        <div class="ls-result" id="ls-result" hidden>
          <figure class="ls-stage">
            <img id="ls-img" alt="演练告警模拟示意图">
            <figcaption class="ls-watermark">程序化合成 · 模拟示意</figcaption>
          </figure>
          <div class="ls-info">
            <p id="ls-truth" class="ls-truth"></p>
            <ol id="ls-top" class="ls-top"></ol>
            <details class="ls-proof"><summary>验真信息</summary><div id="ls-meta" class="ls-meta"></div></details>
          </div>
        </div>
        <div class="ls-compliance">合成场景 · 不接入真实监控与身份信息 · 仅作人工复核提示</div>
      </div>
    `;
    if (document.documentElement.dataset.product === '10') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=crowd" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }

    const slot = document.getElementById('lsMount');
    if (slot) {
      slot.appendChild(host);
    } else {
      const header = document.querySelector('header.app-header') || document.querySelector('header');
      if (header && header.parentNode) header.parentNode.insertBefore(host, header.nextSibling);
      else document.body.prepend(host);
    }

    const toggle = document.getElementById('ls-toggle');
    const bodyEl = document.getElementById('ls-body');
    const errEl = document.getElementById('ls-err');
    const btnRun = document.getElementById('ls-run');
    const imgEl = document.getElementById('ls-img');
    const chip = document.getElementById('ls-chip');
    const riskEl = document.getElementById('ls-m-risk');
    const lvEl = document.getElementById('ls-m-lv');
    const actEl = document.getElementById('ls-m-act');

    function setOpen(open) {
      bodyEl.hidden = !open;
      host.classList.toggle('ls-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    }

    toggle.addEventListener('click', () => setOpen(bodyEl.hidden));

    // Mirror the AI triage district risk so the collapsed bar always reflects live state.
    window.addEventListener('saig:triage', (e) => {
      const risk = e.detail?.districtRisk;
      if (!document.getElementById('ls-result').hidden) {
        document.getElementById('ls-top').innerHTML = (e.detail?.rankedQueue || []).slice(0,3)
          .map(q => `<li><span>${esc(eventNo(q.alertId))}</span><span class="ls-score">${esc(q.priority_score)} 分</span></li>`).join('');
      }
      if (!risk) return;
      chip.textContent = `${risk.districtRiskIndex}/100`;
      chip.className = `ls-chip ${toneOf(risk.riskLevel?.code)}`;
      actEl.textContent = `${risk.activeAlertsCount} / ${risk.totalAlerts}`;
      if (Number.parseInt(riskEl.textContent, 10) !== risk.districtRiskIndex) {
        riskEl.textContent = `${risk.districtRiskIndex}`;
        riskEl.className = `ls-metric-val ${toneOf(risk.riskLevel?.code)}`;
        lvEl.textContent = `${risk.riskLevel?.label || '—'}`;
      }
    });

    btnRun.addEventListener('click', async () => {
      btnRun.disabled = true;
      errEl.textContent = '';
      setOpen(true);
      try {
        const seed = Math.floor(Math.random() * 900000) + 10000;
        const payload = {
          seed,
          categoryCode: document.getElementById('ls-cat').value,
          severity: document.getElementById('ls-sev').value,
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        const ra = data.riskAnalytics;
        const tone = toneOf(ra.riskLevel?.code);
        const deltaStr = ra.riskDelta > 0 ? `+${ra.riskDelta}` : String(ra.riskDelta);
        riskEl.innerHTML = `${ra.afterRiskIndex}<small class="ls-delta${ra.riskDelta > 0 ? ' is-up' : ''}">${esc(deltaStr)}</small>`;
        riskEl.className = `ls-metric-val ${tone}`;
        lvEl.textContent = `${ra.riskLevel?.label || '—'} · ${ra.riskDelta > 0 ? '上升' : ra.riskDelta < 0 ? '下降' : '持平'}`;
        actEl.textContent = `${ra.activeAlertsCount} / ${ra.totalAlerts}`;
        document.getElementById('ls-m-ms').textContent = String(data.seed);
        chip.textContent = `${ra.afterRiskIndex}/100`;
        chip.className = `ls-chip ${tone}`;

        document.getElementById('ls-truth').innerHTML =
          `<b>${esc(eventNo(data.alert.id))}</b> · ${esc(data.alert.categoryCode)} ${esc(data.alert.pointName)}<br>${esc(sceneLabel(data.alert.summary))}`;
        document.getElementById('ls-top').textContent = '队列顺序更新中…';
        document.getElementById('ls-meta').textContent =
          `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;
        const plateShot = plateUrlForAlert(data.alert);
        const wm = imgEl.parentElement?.querySelector('.ls-watermark');
        let layerBtn = document.getElementById('ls-layer');
        if (plateShot) {
          if (!layerBtn) {
            layerBtn = document.createElement('button');
            layerBtn.type = 'button'; layerBtn.id = 'ls-layer'; layerBtn.className = 'ls-btn';
            layerBtn.style.cssText = 'margin-top:6px;font-size:12px';
            imgEl.parentElement.after(layerBtn);
          }
          let algo = false;
          const apply = () => {
            imgEl.src = algo ? data.imageDataUrl : plateShot;
            imgEl.alt = algo ? '演练告警模拟示意图' : '演练告警 AI合成演练示意';
            imgEl.title = algo ? '' : PLATE_NOTE;
            if (wm) wm.textContent = algo ? '程序化合成 · 模拟示意' : 'AI合成演练示意 · 指标来自合成参数';
            layerBtn.textContent = algo ? '切回 AI 摄影示意' : '切到算法图层';
          };
          layerBtn.onclick = () => { algo = !algo; apply(); };
          layerBtn.hidden = false;
          apply();
        } else {
          if (layerBtn) layerBtn.hidden = true;
          if (wm) wm.textContent = '程序化合成 · 模拟示意';
          imgEl.src = data.imageDataUrl;
        }
        document.getElementById('ls-result').hidden = false;

        window.dispatchEvent(new CustomEvent('saig:live-synth', { detail: data }));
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
