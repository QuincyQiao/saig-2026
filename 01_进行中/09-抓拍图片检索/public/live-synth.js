// #09 抓拍图片检索 · 合成抓拍演练（参数生成合成抓拍 PNG，像素特征建临时索引，自然语言条件检索并核对真值）
(() => {
  const ICON = (id, cls = 'ls-i') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"></use></svg>`;

  function mount() {
    if (document.getElementById('ls-root')) return;
    const host = document.createElement('div');
    host.id = 'ls-root';
    host.className = 'ls-panel';
    host.innerHTML = `
      <div class="ls-bar">
        <button id="ls-toggle" class="ls-toggle" type="button" aria-expanded="false" aria-controls="ls-body">
          <span class="ls-mark">${ICON('flask')}</span>
          <span class="ls-title">合成抓拍演练</span>
          <span class="ls-tag">合成样例</span>
          <span id="ls-summary" class="ls-summary"></span>
          ${ICON('chevron', 'ls-i ls-chev')}
        </button>
      </div>
      <div id="ls-body" class="ls-body" hidden>
        <div class="ls-controls">
          <label class="ls-field"><span>上装颜色</span>
            <select id="ls-color">
              <option value="红" selected>红色外套</option>
              <option value="蓝">蓝色外套</option>
              <option value="黄">黄色外套</option>
              <option value="绿">绿色外套</option>
              <option value="白">白色外套</option>
            </select>
          </label>
          <label class="ls-field"><span>随身物品</span>
            <select id="ls-action">
              <option value="双肩包" selected>背双肩包</option>
              <option value="拉杆箱">拖拉杆箱</option>
              <option value="雨伞">撑雨伞</option>
              <option value="电动车">骑电动车</option>
            </select>
          </label>
          <label class="ls-field"><span>合成张数</span><input id="ls-total" type="number" min="6" max="10" value="8" inputmode="numeric" /></label>
          <button id="ls-run" class="ls-btn" type="button">${ICON('flask')}<span>合成并检索</span></button>
        </div>
        <div id="ls-err" class="ls-error" role="alert"></div>
        <div class="ls-metrics">
          <div class="ls-metric"><div class="ls-metric-label">条件命中</div><div id="ls-m-hit" class="ls-metric-val">—</div></div>
          <div class="ls-metric"><div class="ls-metric-label">真值核对</div><div id="ls-m-truth" class="ls-metric-val">—</div></div>
          <div class="ls-metric"><div class="ls-metric-label">已索引</div><div id="ls-m-synth" class="ls-metric-val">—</div></div>
          <div class="ls-metric"><div class="ls-metric-label">演练编号</div><div id="ls-m-ms" class="ls-metric-val">—</div></div>
        </div>
        <p id="ls-truth" class="ls-truth" hidden></p>
        <details class="ls-proof"><summary>验真信息</summary><p id="ls-meta" class="ls-meta"></p></details>
        <div id="ls-thumbs" class="ls-thumbs"></div>
        <p class="ls-compliance">${ICON('sym-review')}<span>全部为程序化合成图 · 先遮蔽顶部 20% 再提取衣着与物品特征 · 零身份检索</span></p>
      </div>
    `;
    if (document.documentElement.dataset.product === '09') {
      const bar = host.querySelector('#ls-toggle');
      const row = document.createElement('div');
      row.className = 'ls-street-row';
      bar.replaceWith(row);
      row.append(bar);
      row.insertAdjacentHTML('beforeend', '<a class="ls-street" href="/?view=street&amp;scene=bicycle" target="_blank" rel="noopener noreferrer">摄像头与 AI 街景 ↗</a>');
    }
    const slot = document.getElementById('ls-slot');
    if (slot) slot.append(host);
    else (document.querySelector('main') || document.body).append(host);

    const $ = (id) => document.getElementById(id);
    const bodyEl = $('ls-body');
    const toggle = $('ls-toggle');
    const errEl = $('ls-err');
    const btnRun = $('ls-run');
    const thumbsEl = $('ls-thumbs');

    function setOpen(open) {
      bodyEl.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      host.classList.toggle('ls-open', open);
    }
    toggle.addEventListener('click', () => setOpen(bodyEl.hidden));

    function metric(id, text, cls = '') {
      const node = $(id);
      node.textContent = text;
      node.className = 'ls-metric-val' + (cls ? ' ' + cls : '');
    }

    btnRun.addEventListener('click', async () => {
      btnRun.disabled = true;
      btnRun.lastElementChild.textContent = '合成中…';
      errEl.textContent = '';
      setOpen(true);
      try {
        const seed = Math.floor(Math.random() * 900000) + 10000;
        const payload = {
          seed,
          queryColor: $('ls-color').value,
          queryAction: $('ls-action').value,
          totalFrames: Math.max(6, Math.min(10, Number($('ls-total').value) || 8)),
        };
        const resp = await fetch('./api/live-synth', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        });
        let data = {};
        try { data = await resp.json(); } catch {}
        if (!resp.ok || !data.ok) throw new Error(data.error || '暂时无法读取演练结果');

        const det = data.detection;
        const chk = data.hiddenTruthCheck;
        metric('ls-m-hit', `${det.hitCount} / ${det.totalIndexed} 张`, det.hitCount ? 'ls-ok' : 'ls-warn');
        metric('ls-m-truth', chk.matched ? `一致 · 正确命中 ${chk.truePositives}` : `偏差 · 正确命中 ${chk.truePositives} / 误命中 ${chk.falsePositives}`, chk.matched ? 'ls-ok' : 'ls-warn');
        metric('ls-m-synth', String(det.totalIndexed));
        metric('ls-m-ms', String(data.seed));
        const truth = $('ls-truth');
        truth.hidden = false;
        truth.className = 'ls-truth' + (chk.matched ? '' : ' ls-truth-warn');
        truth.textContent = `检索句「${data.params.queryText}」· 生成 ${chk.expectedCount} 张目标图，像素建索引后命中 ${chk.detectedCount} 张（正确命中 ${chk.truePositives} · 误命中 ${chk.falsePositives}）`;
        $('ls-meta').textContent = `演练编号 ${data.seed} · 图像 SHA-256${data.imageSha256?.length===16?'（前 16 位）':''}　${data.imageSha256 || '未返回校验值'}`;
        $('ls-summary').textContent = `${det.hitCount}/${det.totalIndexed} 命中`;

        const nodes = (det.gallery || []).map((item) => {
          const card = document.createElement('figure');
          card.className = `ls-thumb${item.matched ? ' ls-hit' : ''}`;
          const img = document.createElement('img');
          img.src = item.imageDataUrl;
          img.alt = `${item.cameraName} ${item.time} 合成抓拍`;
          img.loading = 'lazy';
          const cap = document.createElement('figcaption');
          cap.className = 'ls-thumb-cap';
          const state = document.createElement('b');
          state.className = item.matched ? 'ls-st ls-st-hit' : 'ls-st';
          state.textContent = item.matched ? '命中' : '未命中';
          const where = document.createElement('span');
          where.className = 'ls-where';
          where.textContent = `${item.cameraName} ${item.time}`;
          const sum = document.createElement('span');
          sum.className = 'ls-sum';
          sum.textContent = item.summary;
          cap.append(state, where, sum);
          card.append(img, cap);
          return card;
        });
        thumbsEl.replaceChildren(...nodes);
      } catch (e) {
        errEl.textContent = `合成演练未完成：${e.message}`;
      } finally {
        btnRun.disabled = false;
        btnRun.lastElementChild.textContent = '合成并检索';
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
