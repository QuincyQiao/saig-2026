/* SAIG 2026 #22 江岸区墨以文化 · 老街文创图案设计助手 · 老板极简对话前端引擎（纯离线 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__SAIG_SIMPLE_LOADED__) return;
  window.__SAIG_SIMPLE_LOADED__ = true;

  const PRESET_CHIPS = [
    {label:'汉口江滩荻花冰箱贴',prompt:'汉口江滩荻花冰箱贴，青绿徽章风格'},
    {label:'八七会议会址明信片',prompt:'八七会议会址明信片，红砖版画风格'},
    {
      label: '巴公房子红砖秋日明信片',
      prompt: '设计一套巴公房子红砖秋日明信片，复古红砖配色，背面附带百年建筑故事短注'
    },
    {
      label: '黎黄陂路里份帆布袋',
      prompt: '设计一套黎黄陂路里份拱门帆布袋，暖金箔配色，体现街头博物馆法桐光影与红砖拱券'
    },
    {
      label: '江汉关钟楼冰箱贴',
      prompt: '设计一套江汉关百年钟楼冰箱贴，江滩青绿配色，R4圆角金属磁贴规格'
    },
    {
      label: '咸安坊石库门明信片',
      prompt: '设计一套咸安坊石库门里份明信片，复古红砖配色，突出麻石门框与砖雕门额'
    },
    {
      label: '古德寺圆通宝殿冰箱贴',
      prompt: '设计一套古德寺圆通宝殿冰箱贴，江滩青绿配色，展现九座佛塔与玫瑰圆窗'
    },
    {
      label: '平和打包厂帆布袋',
      prompt: '设计一套平和打包厂红砖旧址帆布袋，暖金箔配色，呈现弧形街角与红砖柱列'
    }
  ];

  const CARRIER_LABELS = {
    postcard: '明信片（148×100mm · 3mm出血）',
    tote_bag: '帆布袋（340×380mm · 5mm出血）',
    fridge_magnet: '冰箱贴（60×80mm · 3mm出血 R4圆角）'
  };

  const CHIP_ICONS = { postcard: 'postcard', tote_bag: 'tote', fridge_magnet: 'magnet' };

  function ico(name, cls) {
    return `<svg class="ico${cls ? ' ' + cls : ''}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  }

  function chipCarrier(label) {
    if (/帆布袋/.test(label)) return 'tote_bag';
    if (/冰箱贴/.test(label)) return 'fridge_magnet';
    return 'postcard';
  }

  // 对话卡内的 SVG 与专业工作台共用 id（如 #cardShadow）；工作台隐藏时引用会失效，故按卡片作用域重命名
  let svgScopeSeq = 0;
  function scopeSvgIds(svg) {
    const raw = String(svg || '');
    const ids = [...raw.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    if (!ids.length) return raw;
    const suffix = `-c${++svgScopeSeq}`;
    let out = raw;
    for (const idName of new Set(ids)) {
      const esc = idName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out
        .replace(new RegExp(`(\\sid=")${esc}(")`, 'g'), `$1${idName}${suffix}$2`)
        .replace(new RegExp(`url\\(#${esc}\\)`, 'g'), `url(#${idName}${suffix})`)
        .replace(new RegExp(`(href=")#${esc}(")`, 'g'), `$1#${idName}${suffix}$2`);
    }
    return out;
  }

  function setBtnContent(btn, iconName, text) {
    btn.innerHTML = `${ico(iconName)}<span>${escapeHtml(text)}</span>`;
  }

  let voice;
  let isBusy = false;
  let attachedFile = null; // { name, size, ext, textContent, isText }
  let cachedMeta = null;
  let cachedProjectsCount = 0;
  let recognition = null;
  let isRecording = false;
  let wasDemoRunning = false;

  let modeBarEl;
  let simpleBtnEl;
  let proBtnEl;
  let shellEl;
  let chatFeedEl;
  let statusCountEl;
  let textareaEl;
  let sendBtnEl;
  let fileInputEl;
  let filePillEl;
  let fileLabelEl;
  let noticeEl;
  let voiceBtnEl;
  let clearBtnEl;
  let composerCardEl;

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function hasProOverrideParam() {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    return /(?:[?&#]|^)(?:autodemo=1|manual=1|embed(?:=|&|$)|mode=pro|pro=1)/i.test(combined);
  }

  function hasSimpleOverrideParam() {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    return /(?:[?&#]|^)(?:mode=simple|simple=1)/i.test(combined);
  }

  function isDemoActiveNow() {
    const bar = document.getElementById('saig-demo-bar');
    if (bar && !bar.hidden) return true;
    if (window.__SAIG_DEMO__ && typeof window.__SAIG_DEMO__.isRunning === 'function') {
      return Boolean(window.__SAIG_DEMO__.isRunning());
    }
    return false;
  }

  function setMode(mode) {
    const isSimple = mode === 'simple';
    if(!isSimple)voice?.hangup();
    document.body.classList.toggle('saig-mode-simple', isSimple);
    if (simpleBtnEl && proBtnEl) {
      simpleBtnEl.classList.toggle('is-active', isSimple);
      proBtnEl.classList.toggle('is-active', !isSimple);
    }
    if (isSimple) {
      refreshLiveContext();
    }
  }

  function showNotice(msg) {
    if (!noticeEl) return;
    if (!msg) {
      noticeEl.textContent = '';
      noticeEl.hidden = true;
      return;
    }
    noticeEl.textContent = msg;
    noticeEl.hidden = false;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function apiJson(url, options = {}) {
    const transport=url.endsWith('/projects/generate')?(url,opts)=>window.MoyiWork.send(url,opts,'生成当前设计并自动套版。'):fetch;
    const res = await transport(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok, data };
  }

  async function refreshLiveContext() {
    try {
      const [metaRes, prjRes] = await Promise.all([
        apiJson('./api/meta'),
        apiJson('./api/projects')
      ]);
      if (metaRes.ok) {
        cachedMeta = metaRes.data;
      }
      if (prjRes.ok) {
        cachedProjectsCount = (prjRes.data.projects || []).length;
      }
      if (statusCountEl) {
        const presetCount = cachedMeta?.presets?.length || 3;
        const prodCount = cachedMeta?.products?.length || 3;
        statusCountEl.textContent = `${presetCount} 个主题 / ${prodCount} 种载体 · 已存档 ${cachedProjectsCount} 个方案`;
      }
    } catch {
      if (statusCountEl) {
        statusCountEl.textContent = '文创工坊就绪';
      }
    }
  }

  function clearAttachment() {
    attachedFile = null;
    if (fileInputEl) fileInputEl.value = '';
    if (filePillEl) filePillEl.hidden = true;
    if (fileLabelEl) fileLabelEl.textContent = '';
  }

  function extractLineValue(text, keys) {
    for (const key of keys) {
      const re = new RegExp(`(?:^|\\n)\\s*(?:[-*]\\s*)?${key}\\s*[：:]\\s*([^\\n]+)`, 'i');
      const m = text.match(re);
      if (m && m[1]) return m[1].trim();
    }
    return '';
  }

  function parseBossIntent(rawText, fileObj) {
    const fileText = fileObj?.isText ? String(fileObj.textContent || '') : '';
    const merged = [rawText, fileText].filter(Boolean).join('\n').trim();

    // 提取明信片背面自定义故事
    let customStory = extractLineValue(merged, ['故事', '背面故事', '建筑故事', '短注', '文案']);
    if (!customStory) {
      const storyMatch = merged.match(/(?:背面写|附带故事|故事写)[：:，,\s]*([^。\n]{6,90})/);
      if (storyMatch && storyMatch[1]) {
        customStory = storyMatch[1].trim();
      }
    }

    // 提取主题词（支持结构化字段或自然语言去指令前缀）
    let theme = extractLineValue(merged, ['主题', '文创主题', '设计主题', '地标']);
    if (!theme) {
      const baseLine = (rawText || '').trim() || fileText.split(/\r?\n/).find((l) => l.trim()) || '';
      theme = baseLine.split(/[,，。；;\n]/)[0]
        .replace(/^(?:请帮我|帮我|给我|我要|想做|设计一套|设计一个|设计|生成一套|生成|定制一套|定制)\s*/i, '')
        .replace(/[，,。；;].*?(?:配色|背面|附带|采用|风格|规格|去掉|隐藏).*$/g, '')
        .trim();
      if (!theme && fileObj?.name) {
        theme = fileObj.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      }
    }
    if (!theme) {
      theme = '巴公房子红砖秋日明信片';
    }

    theme = theme.replace(/(?:明信片|帆布袋|冰箱贴|磁贴|托特包)$/, '').trim() || theme;

    // 判断载体偏好
    let productId = 'postcard';
    if (/帆布袋|布袋|托特包|手提袋/.test(merged)) {
      productId = 'tote_bag';
    } else if (/冰箱贴|磁贴|磁吸/.test(merged)) {
      productId = 'fridge_magnet';
    } else if (/明信片|邮票/.test(merged)) {
      productId = 'postcard';
    }

    // 判断主图案风格偏好
    let styleId = 'woodcut_engraving';
    if (/扁平|几何|海报/.test(merged)) {
      styleId = 'flat_geometric';
    } else if (/印章|纹样|回纹|徽章/.test(merged)) {
      styleId = 'emblem_pattern';
    }

    // 判断配色偏好
    let paletteId = '';
    if (/咸安坊|石库门/.test(merged)) {
      paletteId = 'vintage_red_brick';
    } else if (/古德寺|圆通宝殿/.test(merged)) {
      paletteId = 'jiangtan_cyan';
    } else if (/平和打包|水塔/.test(merged)) {
      paletteId = 'warm_gold_foil';
    } else if (/江滩|青绿|石青|黛青|青色/.test(merged)) {
      paletteId = 'jiangtan_cyan';
    } else if (/暖金|金箔|鎏金|金色|暖黄/.test(merged)) {
      paletteId = 'warm_gold_foil';
    } else if (/红砖|复古|朱砂|砖红|秋日/.test(merged)) {
      paletteId = 'vintage_red_brick';
    } else if (/江汉关|钟楼/.test(merged)) {
      paletteId = 'jiangtan_cyan';
    } else if (/黎黄陂|里份|拱门/.test(merged)) {
      paletteId = 'warm_gold_foil';
    } else {
      paletteId = 'vintage_red_brick';
    }

    // 检查是否触碰关闭 AI 标识意图
    const wantsHideAiLabel = /(?:隐藏|去掉|移除|关闭|不要|取消)\s*(?:AI|AIGC|SAIG-AIGC|生成|水印).*?(?:标识|水印|标记|标签)?/i.test(merged);

    // 匹配内置预设（仅在主题完全匹配预设名时才绑定 presetId，避免覆盖自定义主题名）
    const matchedPreset = cachedMeta?.presets?.find((p) => p.name === theme);

    return {
      theme,
      presetId: matchedPreset ? matchedPreset.id : '',
      customStory,
      notes: fileObj ? `参考本地素材：${fileObj.name}` : '',
      productId,
      styleId,
      paletteId,
      hideAiLabel: wantsHideAiLabel,
      rawMerged: merged
    };
  }

  function appendUserBubble(text, fileObj) {
    const msgEl = document.createElement('div');
    msgEl.className = 'saig-msg saig-msg-user';

    const bubble = document.createElement('div');
    bubble.className = 'saig-bubble-user';

    const metaLines = [];
    if (fileObj) {
      metaLines.push(`已投喂参考素材：${fileObj.name}`);
    }
    if (metaLines.length) {
      const metaEl = document.createElement('div');
      metaEl.className = 'saig-bubble-meta';
      metaEl.textContent = metaLines.join(' · ');
      bubble.appendChild(metaEl);
    }

    const bodyEl = document.createElement('div');
    bodyEl.textContent = text.trim() || `请依据上传的素材「${fileObj?.name || ''}」生成江岸老街文创图案`;
    bubble.appendChild(bodyEl);

    msgEl.appendChild(bubble);
    chatFeedEl.appendChild(msgEl);
    msgEl.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block: 'end' });
  }

  function createStepsCard() {
    const msgEl = document.createElement('div');
    msgEl.className = 'saig-msg saig-msg-agent';

    const stepsCard = document.createElement('div');
    stepsCard.className = 'saig-steps-card';
    stepsCard.innerHTML = `
      <div class="saig-steps-title">
        <span class="saig-steps-label">${ico('ai')}文创设计 Agent 执行轨迹</span>
        <span class="saig-steps-status">处理中…</span>
      </div>
      <div class="saig-steps-list">
        <div class="saig-step-item" data-step="1">
          <div class="saig-step-dot">1</div>
          <div>
            <div class="saig-step-name">1. 解析老街主题与载体</div>
            <div class="saig-step-detail">等待解析…</div>
          </div>
        </div>
        <div class="saig-step-item" data-step="2">
          <div class="saig-step-dot">2</div>
          <div>
            <div class="saig-step-name">2. 红线合规检查</div>
            <div class="saig-step-detail">自有/公有素材 · 原貌守护 · AI 标识</div>
          </div>
        </div>
        <div class="saig-step-item" data-step="3">
          <div class="saig-step-dot">3</div>
          <div>
            <div class="saig-step-name">3. 生成 3 套主图案与载体套版</div>
            <div class="saig-step-detail">自动排版与印刷预检</div>
          </div>
        </div>
      </div>
    `;

    msgEl.appendChild(stepsCard);
    chatFeedEl.appendChild(msgEl);

    const statusBadge = stepsCard.querySelector('.saig-steps-status');

    function setStep(num, state, detailText) {
      const item = stepsCard.querySelector(`[data-step="${num}"]`);
      if (!item) return;
      item.classList.remove('is-active', 'is-done', 'is-blocked', 'is-skipped');
      if (state) item.classList.add(state);
      const dot = item.querySelector('.saig-step-dot');
      if (dot) {
        if (state === 'is-done') dot.innerHTML = ico('check');
        else if (state === 'is-blocked') dot.innerHTML = ico('alert');
        else dot.textContent = String(num);
      }
      if (detailText) {
        const detailEl = item.querySelector('.saig-step-detail');
        if (detailEl) detailEl.textContent = detailText;
      }
    }

    function setOverallStatus(text) {
      if (statusBadge) statusBadge.textContent = text;
    }

    return { msgEl, setStep, setOverallStatus };
  }

  function buildBlockedCard(status, data, stageName) {
    const card = document.createElement('div');
    card.className = 'saig-blocked-card';

    const redline = window.MoyiDisplay.text(data?.redline || '素材或标识不符合要求');
    const code = data?.code || 'REDLINE_BLOCKED';
    const msg = data?.message || '请求未通过本地合规审查，已被系统硬拦截。';

    let suggestion = '建议改用江岸老街历史建筑（如巴公房子、江汉关钟楼、黎黄陂路、咸安坊等）的正向典雅设计表达，并使用本地原创矢量或公有领域历史测绘参考素材。';
    if (code === 'REDLINE_AIGC_LABEL_REQUIRED') {
      suggestion = '根据《人工智能生成合成内容标识办法》，所有 AI 辅助生成的文创图案与印刷稿必须显式保留「SAIG-AIGC」标识，无法关闭或移除。请去掉隐藏标识的指令后重试。';
    } else if (code === 'REDLINE_UNAUTHORIZED_SOURCE') {
      suggestion = '系统严禁使用第三方商用图库（如视觉中国、Getty 等）、外部网络抓取图片或明星/他人肖像。请用文字描述地标和配色。';
    }

    card.innerHTML = `
      <div class="saig-blocked-head">
        <h3 class="saig-blocked-title">${ico('ban')}已暂停打样：${escapeHtml(redline)}</h3>
        <span class="saig-blocked-code">已暂停</span>
      </div>
      <p class="saig-blocked-msg"><strong>拦截阶段：</strong>${escapeHtml(stageName)}<br/><strong>具体原因：</strong>${escapeHtml(msg)}</p>
      <div class="saig-blocked-tip">${ico('bulb')}<div><strong>调整建议：</strong>${escapeHtml(suggestion)}</div></div>
      <div class="saig-result-footer">
        <div class="saig-footer-links">
          <button type="button" class="saig-btn saig-btn-sm" data-retry-preset="2">改试：巴公房子明信片</button>
          <button type="button" class="saig-btn saig-btn-sm" data-retry-preset="3">改试：黎黄陂路帆布袋</button>
        </div>
        <button type="button" class="saig-btn saig-btn-teal" data-open-pro="section-provenance">${ico('workbench')}打开专业工作台查看红线核验${ico('arrow')}</button>
      </div>
    `;
    return card;
  }

  async function generateAndSyncWorkbench(intent) {
    const result=await apiJson('./api/projects/generate',{method:'POST',body:JSON.stringify({
      theme:intent.theme,customStory:intent.customStory,paletteId:intent.paletteId,
      notes:intent.rawMerged,hideAiLabel:intent.hideAiLabel
    })});
    if(!result.ok) return result;
    const project=result.data.project;
    await window.openStudioProject(project.id,intent.styleId,intent.productId);
    return {ok:true,project};
  }

  async function fetchAllCarrierPreviews(projectId, styleId) {
    const productIds = ['postcard', 'tote_bag', 'fridge_magnet'];
    const results = await Promise.all(
      productIds.map((pid) =>
        apiJson(`./api/projects/${encodeURIComponent(projectId)}/print/${encodeURIComponent(pid)}/preview?styleId=${encodeURIComponent(styleId)}`)
      )
    );
    return results.filter((r) => r.ok).map((r) => r.data);
  }

  function renderCarrierCardsHtml(projectId, styleId, preferredProductId, previews) {
    return previews
      .map((pv) => {
        const s = pv.spec || {};
        const isPref = pv.productId === preferredProductId;
        const base = `./api/projects/${encodeURIComponent(projectId)}/print/${encodeURIComponent(pv.productId)}`;
        const styleQ = `styleId=${encodeURIComponent(styleId)}`;
        return `
          <div class="saig-carrier-card ${isPref ? 'is-preferred' : ''}" data-carrier-id="${escapeHtml(pv.productId)}">
            <div class="saig-carrier-head">
              <span class="saig-carrier-name">${ico(CHIP_ICONS[pv.productId] || 'layers')}${escapeHtml(s.name || pv.productId)}${isPref ? `<span class="saig-pref-mark" title="优先载体">${ico('star')}</span>` : ''}</span>
              <span class="saig-carrier-dim">${escapeHtml(s.trimWidthMm)}×${escapeHtml(s.trimHeightMm)}mm · +${escapeHtml(s.bleedMm)}mm出血</span>
            </div>
            <div class="saig-carrier-mockup">${scopeSvgIds(pv.mockupSvg)}</div>
            <p class="saig-carrier-note">${escapeHtml(s.printNote || '')}</p>
            <div class="saig-carrier-actions">
              <a class="saig-btn saig-btn-sm saig-btn-primary" href="${base}/pdf?${styleQ}&download=1" download>${ico('file')}印刷 PDF</a>
              <a class="saig-btn saig-btn-sm" href="${base}/svg?${styleQ}&side=front&download=1" download>${ico('vector')}印刷 SVG</a>
              ${pv.productId === 'postcard' ? `<a class="saig-btn saig-btn-sm" href="${base}/svg?${styleQ}&side=back&download=1" download>${ico('flip')}背面 SVG</a>` : ''}
            </div>
          </div>
        `;
      })
      .join('');
  }

  function buildResultCard(project, previews, intent) {
    const card = document.createElement('div');
    card.className = 'saig-result-card';
    card.dataset.projectId = project.id;
    card.dataset.selectedStyle = intent.styleId;
    card.dataset.preferredProduct = intent.productId;

    const paletteId = project.palette?.id || 'vintage_red_brick';
    const aiInfo = project.aiDesign || project.themeSpec?.aiDesign || null;
    const aiBadgeHtml = aiInfo
      ? `<span class="saig-tag saig-tag-aigc">${ico('sparkle')}AI 辅助设计 · ${escapeHtml(aiInfo.compositionLabel || '')} · ${escapeHtml(aiInfo.motifName || '')}</span>`
      : '';
    const firstProv = project.provenance?.[0] || {};
    const carriersHtml = renderCarrierCardsHtml(project.id, intent.styleId, intent.productId, previews);

    const patternsHtml = project.patterns
      .map((pat) => {
        const isSelected = pat.styleId === intent.styleId;
        const svgDownloadUrl = `./api/projects/${encodeURIComponent(project.id)}/patterns/${encodeURIComponent(pat.styleId)}/svg?download=1`;
        return `
          <article class="saig-pattern-card ${isSelected ? 'is-selected' : ''}" data-card-style="${escapeHtml(pat.styleId)}">
            <div class="saig-pattern-canvas">${scopeSvgIds(pat.svg)}</div>
            <div class="saig-pattern-body">
              <div class="saig-pattern-title-row">
                <span class="saig-pattern-name">${escapeHtml(pat.styleName)}</span>
                <span class="saig-pattern-selected-badge">${ico('check')}当前套版</span>
              </div>
              <p class="saig-pattern-desc">${escapeHtml(pat.description)}</p>
              <div class="saig-pattern-foot">
                <span class="saig-tag saig-tag-aigc">${ico('shield')}SAIG-AIGC</span>
                <a class="saig-btn saig-btn-sm" href="${svgDownloadUrl}" download>${ico('download')}下载矢量 SVG</a>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    card.innerHTML = `
      <div class="saig-result-head">
        <div class="saig-result-main">
          <div class="saig-result-badges">
            <span class="saig-tag saig-tag-brick"><span class="saig-palette-dot is-${escapeHtml(paletteId)}"></span>${escapeHtml(project.palette?.name || '经典配色')}</span>
            <span class="saig-tag">优先载体：${escapeHtml(CARRIER_LABELS[intent.productId] || '明信片')}</span>
            ${aiBadgeHtml}
            <span class="saig-tag saig-tag-aigc">${ico('shield')}${escapeHtml(project.aiLabel)}</span>
          </div>
          <h2 class="saig-result-title">${escapeHtml(project.themeSpec.name)}</h2>
          <div class="saig-result-meta">
            <span>${ico('landmark')}${escapeHtml(project.themeSpec.location)}（${escapeHtml(project.themeSpec.builtYear)}）</span>
            <span>${ico('folder')}方案编号：<code>${escapeHtml(project.id)}</code></span>
          </div>
          <p class="saig-result-note">${escapeHtml(project.themeSpec.architecturalNote)} · ${escapeHtml(project.themeSpec.historicalSource)}</p>
        </div>
        <button type="button" class="saig-btn saig-btn-primary" data-open-pro="section-print">选择印刷规格</button>
      </div>

      <div class="saig-section-block">
        <div class="saig-section-head">
          <span class="saig-section-title">${ico('layers')}3 套矢量主图案</span>
          <span class="saig-section-sub">点选切换下方套版</span>
        </div>
        <div class="saig-patterns-grid">${patternsHtml}</div>
      </div>

      <div class="saig-section-block">
        <div class="saig-section-head">
          <span class="saig-section-title">${ico('ruler')}三大载体套版</span>
          <span class="saig-section-sub">MediaBox / TrimBox / BleedBox</span>
        </div>
        <div class="saig-carriers-grid">${carriersHtml}</div>
      </div>

      <div class="saig-aigc-verify-box">
        <div>
          ${ico('shield')}<strong>SAIG-AIGC 标识核验与素材溯源：</strong>
          ${escapeHtml(firstProv.aiLabelStatus || project.aiLabel)} · ${escapeHtml(firstProv.sourceType || '选手原创程序矢量绘制 / 公有领域历史测绘参考')}
        </div>
        <div class="saig-footer-links">
          <a class="saig-btn saig-btn-sm" href="./api/projects/${encodeURIComponent(project.id)}/provenance?format=csv&download=1" download>来源表 CSV</a>
          <a class="saig-btn saig-btn-sm" href="./api/projects/${encodeURIComponent(project.id)}/provenance?format=md&download=1" download>来源表 MD</a>
        </div>
      </div>

      <div class="saig-result-footer">
        <div class="saig-footer-links">
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="section-patterns" data-project-id="${escapeHtml(project.id)}">查看 3 套主图详情</button>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="section-provenance" data-project-id="${escapeHtml(project.id)}">查看《素材来源登记表》</button>
          <button type="button" class="saig-btn saig-btn-sm" data-send-proof="${escapeHtml(project.id)}">发客户/印厂选样</button>
        </div>
        <button type="button" class="saig-btn saig-btn-teal" data-open-pro="section-print" data-project-id="${escapeHtml(project.id)}" data-product-id="${escapeHtml(intent.productId)}">
          ${ico('workbench')}展开专业印刷套版与导出工作台${ico('arrow')}
        </button>
      </div>
    `;

    return card;
  }

  async function jumpToProWorkbench(sectionId, projectId, productId, styleId) {
    if (projectId) await window.openStudioProject(projectId,styleId,productId);
    setMode('pro');
    const targetEl = sectionId ? document.getElementById(sectionId) : null;
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth' });
    }
  }

  async function handleBossSubmit(rawText, fileSnapshot) {
    if (isBusy) return;
    isBusy = true;
    const turn=voice.begin();
    const speak=text=>voice.say(text,'zh','studio',turn);
    if (sendBtnEl) sendBtnEl.disabled = true;
    showNotice('');

    try {
      appendUserBubble(rawText, fileSnapshot);
      clearAttachment();

      const steps = createStepsCard();

      const intent=parseBossIntent(rawText,fileSnapshot);
      const aiIdeateReason='';
      const carrierShort = CARRIER_LABELS[intent.productId]?.split('（')[0] || '明信片';
      steps.setStep(1, 'is-done', `主题「${intent.theme}」 · 优先载体：${carrierShort}${aiIdeateReason ? ' · ' + aiIdeateReason : ''}`);

      // Step 2: 实时调用 ./api/compliance/check 进行三道红线核验
      steps.setStep(2, 'is-active', '核验自有/公有素材、建筑原貌尊重与 SAIG-AIGC 标识…');
      speak(`正在为${window.MoyiDisplay.text(intent.theme)}核对素材和标识。`);

      const complianceRes = await apiJson('./api/compliance/check', {
        method: 'POST',
        body: JSON.stringify({
          presetId: intent.presetId,
          theme: intent.theme,
          customStory: intent.customStory,
          notes: intent.rawMerged,
          paletteId: intent.paletteId,
          hideAiLabel: intent.hideAiLabel || undefined
        })
      });

      if (!complianceRes.ok) {
        steps.setStep(2,'is-blocked','请核对来源和标识');
        speak(window.MoyiDisplay.text(complianceRes.data.message||'请核对来源和标识。'));
        steps.setStep(3, 'is-skipped', '已中止矢量与印刷生成');
        steps.setOverallStatus('已暂停打样');
        steps.msgEl.appendChild(buildBlockedCard(complianceRes.status, complianceRes.data, '主题与标识红线检查'));
        steps.msgEl.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block: 'end' });
        return;
      }

      steps.setStep(2, 'is-done', '三道红线全部通过 · SAIG-AIGC 已锁定');

      // Step 3: 生成 3 套矢量主图案 + 三大载体套版并同步原工作台
      steps.setStep(3, 'is-active', '正在绘制 3 套 SVG 矢量主图并排布三大载体出血套版…');
      const genResult = await generateAndSyncWorkbench(intent);
      if (!genResult.ok || !genResult.project) {
        steps.setStep(3, 'is-blocked', '暂时无法打样');
        steps.setOverallStatus('已暂停打样');
        steps.msgEl.appendChild(buildBlockedCard(genResult.status || 422, genResult.data || {}, '矢量生成'));
        steps.msgEl.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block: 'end' });
        return;
      }

      const project = genResult.project;
      speak(`${project.themeSpec.shortName}的三套设计已完成。${project.palette.name}配色将用于${carrierShort}。`);
      const previews = await fetchAllCarrierPreviews(project.id, intent.styleId);
      steps.setStep(3, 'is-done', `已生成 3 套主图 + ${previews.length} 种载体（已同步工作台）`);
      steps.setOverallStatus('生成完成 · 合规已存证');

      const resultCard = buildResultCard(project, previews, intent);
      speak('可以切换纹样查看三种实物效果，送印前请核对出血和材质。');
      steps.msgEl.appendChild(resultCard);
      refreshLiveContext();
      resultCard.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block: 'end' });
    } catch (err) {
      showNotice(`处理失败：${err?.message || '请确认本地服务正常运行'}`);
    } finally {
      isBusy = false;
      voice.finish(turn);
      if (sendBtnEl) sendBtnEl.disabled = false;
    }
  }

  async function attachLocalFile(file) {
    if (!file) return;
    if (file.size > 512 * 1024) {
      showNotice('参考素材文件请控制在 512KB 以内。');
      return;
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const isText = ['txt', 'md', 'markdown', 'json', 'csv', 'svg'].includes(ext) || /^text\//i.test(file.type);
    if (!isText || ext === 'svg') {
      showNotice('请使用纯文本需求单。为避免误用第三方图稿，图片不参与套版。');
      return;
    }
    let textContent = '';
    if (isText) {
      textContent = await file.text();
    }
    attachedFile = {
      name: file.name,
      size: file.size,
      ext,
      isText,
      textContent
    };
    if (fileLabelEl && filePillEl) {
      const kb = Math.max(1, Math.round(file.size / 1024));
      fileLabelEl.textContent = `${file.name}（${kb} KB）`;
      filePillEl.hidden = false;
    }
    showNotice(`已读取本地参考素材「${file.name}」，点击右侧发送即可核验来源并生成文创图案。`);
  }

  function buildUI() {
    // 1. 顶部固定切换胶囊（挂载在 body 下）
    modeBarEl = document.createElement('div');
    modeBarEl.className = 'saig-mode-bar';
    modeBarEl.setAttribute('role', 'navigation');
    modeBarEl.setAttribute('aria-label', '双视图模式切换');

    simpleBtnEl = document.createElement('button');
    simpleBtnEl.type = 'button';
    simpleBtnEl.className = 'saig-mode-btn';
    setBtnContent(simpleBtnEl, 'chat', '极简对话');

    proBtnEl = document.createElement('button');
    proBtnEl.type = 'button';
    proBtnEl.className = 'saig-mode-btn';
    setBtnContent(proBtnEl, 'workbench', '印前工作台');

    modeBarEl.append(simpleBtnEl, proBtnEl);
    document.body.prepend(modeBarEl);

    // 2. 极简对话舞台（挂载在 body 下）
    shellEl = document.createElement('section');
    shellEl.className = 'saig-simple-shell';
    shellEl.setAttribute('aria-label', '极简对话创作界面');

    const stage = document.createElement('div');
    stage.className = 'saig-simple-stage';

    const welcomeCard = document.createElement('div');
    welcomeCard.className = 'saig-welcome-card';
    welcomeCard.innerHTML = `
      <div class="saig-welcome-head">
        <img class="saig-brand-seal codex-brand-icon" src="./art/brand-logo.png" alt="">
        <div>
          <div class="saig-welcome-eyebrow">江岸区墨以文化 · 印前打样</div>
          <h1 class="saig-welcome-title">想把老街的哪一处带回家？</h1>
          <p class="saig-welcome-sub">说出主题、配色和想做的物件，也可以拖入文字需求单。选好纹样后，可逐件下载印刷稿和素材来源表。</p>
        </div>
      </div>
      <div class="saig-quick-row">
        <div class="saig-quick-label">打样示例</div>
        <div class="saig-chips">
          ${PRESET_CHIPS.map((c, idx) => `<button type="button" class="saig-chip" data-chip-idx="${idx}">${ico(CHIP_ICONS[chipCarrier(c.label)])}<span>${escapeHtml(c.label)}</span></button>`).join('')}
        </div>
      </div>
      <div class="saig-status-strip">
        <span class="saig-status-pill" id="saigSimpleStatusCount">正在连接文创工坊…</span>
        <span class="saig-status-pill saig-status-pill-gold">${ico('shield')}红线守护：自有/公有素材 · 尊重建筑原貌 · 强制 SAIG-AIGC 标识</span>
      </div>
    `;

    chatFeedEl = document.createElement('div');
    chatFeedEl.className = 'saig-chat-feed';
    chatFeedEl.setAttribute('aria-live', 'polite');

    const composerWrap = document.createElement('div');
    composerWrap.className = 'saig-composer-wrap';

    composerCardEl = document.createElement('div');
    composerCardEl.className = 'saig-composer-card';

    const dropHint = document.createElement('div');
    dropHint.className = 'saig-drop-hint';
    dropHint.textContent = '松开鼠标即可导入本地自有/公有领域参考素材（.txt / .md）';

    filePillEl = document.createElement('div');
    filePillEl.className = 'saig-file-pill';
    filePillEl.hidden = true;
    fileLabelEl = document.createElement('span');
    const fileRemoveBtn = document.createElement('button');
    fileRemoveBtn.type = 'button';
    fileRemoveBtn.className = 'saig-file-remove';
    fileRemoveBtn.setAttribute('aria-label', '移除已选素材');
    fileRemoveBtn.innerHTML = ico('close');
    filePillEl.append(fileLabelEl, fileRemoveBtn);

    noticeEl = document.createElement('div');
    noticeEl.className = 'saig-composer-notice';
    noticeEl.hidden = true;

    textareaEl = document.createElement('textarea');
    textareaEl.className = 'saig-textarea';
    textareaEl.rows = 2;
    textareaEl.placeholder = '例如：巴公房子红砖秋日明信片，复古红砖配色';

    fileInputEl = document.createElement('input');
    fileInputEl.type = 'file';
    fileInputEl.className = 'saig-file-input';
    fileInputEl.accept = '.txt,.md,.markdown,.json,.csv,text/plain,text/markdown';
    fileInputEl.hidden = true;

    const actionsRow = document.createElement('div');
    actionsRow.className = 'saig-composer-actions';

    const toolsGroup = document.createElement('div');
    toolsGroup.className = 'saig-composer-tools';

    const fileBtn = document.createElement('button');
    fileBtn.type = 'button';
    fileBtn.className = 'saig-btn saig-btn-sm';
    setBtnContent(fileBtn, 'clip', '导入文字需求单');

    voiceBtnEl = document.createElement('button');
    voiceBtnEl.type = 'button';
    voiceBtnEl.className = 'saig-btn saig-btn-sm saig-btn-voice';
    setBtnContent(voiceBtnEl, 'mic', '语音输入');

    clearBtnEl = document.createElement('button');
    clearBtnEl.type = 'button';
    clearBtnEl.className = 'saig-btn saig-btn-sm';
    setBtnContent(clearBtnEl, 'eraser', '清空对话');

    toolsGroup.append(fileBtn, voiceBtnEl, clearBtnEl);

    sendBtnEl = document.createElement('button');
    sendBtnEl.type = 'button';
    sendBtnEl.className = 'saig-btn saig-btn-primary';
    sendBtnEl.innerHTML = `<span>生成文创图案</span>${ico('send')}`;

    actionsRow.append(toolsGroup, sendBtnEl);
    composerCardEl.append(dropHint, filePillEl, noticeEl, textareaEl, fileInputEl, actionsRow);
    composerWrap.appendChild(composerCardEl);

    stage.append(welcomeCard, chatFeedEl, composerWrap);
    shellEl.appendChild(stage);
    document.body.appendChild(shellEl);

    statusCountEl = document.getElementById('saigSimpleStatusCount');

    // 事件绑定（全部使用 addEventListener）
    simpleBtnEl.addEventListener('click', () => setMode('simple'));
    proBtnEl.addEventListener('click', () => setMode('pro'));

    welcomeCard.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-chip-idx]');
      if (!chip) return;
      const item = PRESET_CHIPS[Number(chip.dataset.chipIdx)];
      if (!item) return;
      textareaEl.value = '';
      handleBossSubmit(item.prompt, attachedFile);
    });

    fileBtn.addEventListener('click', () => fileInputEl.click());
    fileInputEl.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) attachLocalFile(file);
    });
    fileRemoveBtn.addEventListener('click', () => {
      clearAttachment();
      showNotice('');
    });

    voiceBtnEl.hidden=true;
    voice=window.makeStudioVoice(textareaEl,toolsGroup,text=>{textareaEl.value='';return handleBossSubmit(text,attachedFile)});
    clearBtnEl.addEventListener('click',()=>voice.hangup());

    window.addEventListener('studio-reset',()=>{
      clearBtnEl.click();
      textareaEl.value='';
      refreshLiveContext();
    });
    clearBtnEl.addEventListener('click', () => {
      chatFeedEl.innerHTML = '';
      clearAttachment();
      showNotice('');
    });

    const submitNow = () => {
      if(isBusy) return;
      const val = textareaEl.value;
      if (!val.trim() && !attachedFile) {
        showNotice('请输入老街文创主题，或点击上方快捷场景芯片 / 拖放本地参考素材。');
        return;
      }
      textareaEl.value = '';
      handleBossSubmit(val, attachedFile);
    };

    sendBtnEl.addEventListener('click', submitNow);
    textareaEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        submitNow();
      }
    });

    // 拖放支持
    ['dragenter', 'dragover'].forEach((ev) => {
      composerCardEl.addEventListener(ev, (e) => {
        e.preventDefault();
        composerCardEl.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      composerCardEl.addEventListener(ev, (e) => {
        e.preventDefault();
        composerCardEl.classList.remove('is-dragover');
      });
    });
    composerCardEl.addEventListener('drop', (e) => {
      const file = e.dataTransfer?.files?.[0];
      if (file) attachLocalFile(file);
    });

    // 结果卡片交互委托
    chatFeedEl.addEventListener('click', async (e) => {
      // 点击下载链接时不触发父卡片切换
      if (e.target.closest('a[download]')) return;

      // 切换主图案风格并实时刷新三大载体预览与工作台同步
      const patCard = e.target.closest('[data-card-style]');
      if (patCard) {
        const resultCard = patCard.closest('.saig-result-card');
        if (!resultCard) return;
        const nextStyle = patCard.dataset.cardStyle;
        const projectId = resultCard.dataset.projectId;
        const prefProd = resultCard.dataset.preferredProduct || 'postcard';
        if (!nextStyle || !projectId || resultCard.dataset.selectedStyle === nextStyle) return;

        resultCard.dataset.selectedStyle = nextStyle;
        resultCard.querySelectorAll('[data-card-style]').forEach((el) => {
          el.classList.toggle('is-selected', el.dataset.cardStyle === nextStyle);
        });

        const carriersGrid = resultCard.querySelector('.saig-carriers-grid');
        if (carriersGrid) {
          const previews = await fetchAllCarrierPreviews(projectId, nextStyle);
          if (resultCard.dataset.selectedStyle!==nextStyle) return;
          carriersGrid.innerHTML = renderCarrierCardsHtml(projectId, nextStyle, prefProd, previews);
        }

        // 同步原工作台当前选中风格
        const proPat = document.querySelector(`#patterns-grid .pattern-card[data-style="${nextStyle}"]`);
        if (proPat && document.querySelector('.history-chip.active')?.dataset.pid===projectId) proPat.click();
        return;
      }

      // 拦截后快捷重试合规方案
      const retryBtn = e.target.closest('[data-retry-preset]');
      if (retryBtn) {
        const item = PRESET_CHIPS[Number(retryBtn.dataset.retryPreset)];
        if (item) handleBossSubmit(item.prompt, null);
        return;
      }

      // 发客户/印厂选样确认
      const proofBtn = e.target.closest('[data-send-proof]');
      if (proofBtn) {
        const resultCard = proofBtn.closest('.saig-result-card');
        const projectId = proofBtn.dataset.sendProof || resultCard?.dataset.projectId || '';
        const styleId = resultCard?.dataset.selectedStyle || '';
        if (projectId) await window.openStudioProject(projectId, styleId);
        setMode('pro');
        if (typeof window.openProofQrModal === 'function') {
          window.openProofQrModal();
        }
        return;
      }

      // 展开专业工作台
      const proBtn = e.target.closest('[data-open-pro]');
      if (proBtn) {
        const resultCard = proBtn.closest('.saig-result-card');
        const projectId = proBtn.dataset.projectId || resultCard?.dataset.projectId || '';
        const productId = proBtn.dataset.productId || resultCard?.dataset.preferredProduct || '';
        const styleId = resultCard?.dataset.selectedStyle || '';
        await jumpToProWorkbench(proBtn.dataset.openPro, projectId, productId, styleId);
      }
    });
  }

  function startDemoWatcher() {
    const syncDemo = () => {
      const running = isDemoActiveNow();
      if (running && !wasDemoRunning) {
        setMode('pro');
      }
      wasDemoRunning = running;
    };

    window.addEventListener('hashchange', () => {
      if (hasProOverrideParam()) {
        setMode('pro');
      }
    });

    const observer = new MutationObserver(syncDemo);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden']
    });
    setInterval(syncDemo, 320);
  }

  function init() {
    buildUI();
    if (hasSimpleOverrideParam() && !hasProOverrideParam() && !isDemoActiveNow()) {
      setMode('simple');
    } else {
      setMode('pro');
    }
    refreshLiveContext();
    // View changes are explicit user actions.
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
