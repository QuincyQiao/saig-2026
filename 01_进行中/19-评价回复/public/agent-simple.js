/* SAIG 2026 #19 陶仙居鱼籽炸酱面 · 老板极简对话前端引擎（纯离线 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__SAIG_SIMPLE_LOADED__) return;
  window.__SAIG_SIMPLE_LOADED__ = true;

  const PRESET_CHIPS = [
    {
      id: 'urgent',
      label: '处理最紧急的差评',
      userText: '帮我处理当前最紧急的差评预警，先检查红线并备好两种语气草稿。'
    },
    {
      id: 'new_review',
      label: '粘贴刚收到的评价',
      userText: '粘贴刚收到的顾客评价'
    }
  ];

  const TONE_LABELS = {
    sincere: '诚恳致歉补救',
    sincere_positive: '诚恳致谢回应',
    neighborly: '幽默街坊熟客',
    concise: '简明务实'
  };

  // 内联 SVG 图标（线宽 1.65、圆角线帽），不用 emoji
  const ICON_PATHS = {
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    inbox: '<path d="M4 13l2.5-7h11L20 13v6H4z"/><path d="M4 13h4.5l1 2h5l1-2H20"/>',
    shield: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    ban: '<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
    word: '<path d="M5 6h14M12 6v13"/><path d="M4 20L20 4"/>',
    owner: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 20c.8-3.5 3.4-5.5 6.5-5.5 1.4 0 2.7.4 3.8 1.2"/><path d="M15 18l2 2 4-4"/>'
  };

  function icon(name) {
    return `<svg class="saig-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;
  }

  const CHIP_ICONS = { urgent: 'alert', new_review: 'inbox', redline: 'shield' };

  let isBusy = false;
  let attachedFile = null; // { name, size, content }
  let recognition = null;
  let isRecording = false;
  let wasDemoRunning = false;
  let cachedOverview = null;

  let modeBarEl;
  let simpleBtnEl;
  let proBtnEl;
  let shellEl;
  let chatFeedEl;
  let statusOverviewEl;
  let statusUrgentEl;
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
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function hasProOverrideParam() {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    // 带工作台深链参数（指定评价、筛选、弹窗）时直接进入工作台，不让人再切一次
    return /(?:[?&#]|^)(?:autodemo=1|manual=1|embed(?:=|&|$)|mode=pro|pro=1|modal=|id=|filter=)/i.test(combined);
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

  function hidePrivateText(value) {
    return String(value||'')
      .replace(/(?:\+?86[\s-]*)?1[3-9](?:[\s-]*\d){9}(?!\d)/g,'[电话已隐去]')
      .replace(/\b\d{17}[\dXx]\b|[\w.+-]+@[\w.-]+\.\w+/g,'[个人信息已隐去]')
      .replace(/(?:住在|住址|地址|送到|送至)[^。！？,，\n]{0,32}(?:号楼|单元|室|栋|号)[^。！？,，\n]{0,12}/g,'[地址已隐去]');
  }

  async function apiJson(url, options = {}) {
    const res = await window.saigStoreRequest(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, ok: respOk(res), data };
  }

  function respOk(res) {
    return res && res.ok;
  }

  async function refreshLiveContext() {
    try {
      const ovRes = await apiJson('api/overview');
      if (ovRes.ok && ovRes.data) {
        cachedOverview = ovRes.data;
        const c = ovRes.data.counts;
        const acc = ovRes.data.accuracy;
        const alerts = ovRes.data.alertsSummary;
        if (statusOverviewEl) {
          const posRate = ovRes.data.positiveRate ?? (c.total ? Number(((c.positive / c.total) * 100).toFixed(1)) : 0);
          statusOverviewEl.textContent = `已连接陶仙居评价库 · 共 ${c.total} 条 · 好评率 ${posRate}% · 已回复 ${c.sent} 条`;
        }
        if (statusUrgentEl) {
          statusUrgentEl.textContent = alerts.negativePendingCount > 0
            ? `待处理差评 ${alerts.negativePendingCount} 条`
            : '当前无积压差评';
          statusUrgentEl.classList.toggle('saig-status-pill-warn', alerts.negativePendingCount > 0);
        }
      }
    } catch {
      if (statusOverviewEl) {
        statusOverviewEl.textContent = '本地评价服务已连接';
      }
    }
  }

  function syncProWorkbench(reviewId, preferredFilter, openGuardrail) {
    const targetFilter = preferredFilter || 'all';
    const tabBtn = document.querySelector(`#filterTabs .tab-btn[data-filter="${targetFilter}"]`);
    if (tabBtn && !tabBtn.classList.contains('active')) {
      tabBtn.click();
    } else {
      const topicSelect = document.getElementById('topicSelect');
      if (topicSelect) {
        topicSelect.dispatchEvent(new Event('change'));
      } else if (tabBtn) {
        tabBtn.click();
      }
    }

    if (openGuardrail) {
      const guardBtn = document.getElementById('openGuardrailBtn');
      if (guardBtn) {
        setTimeout(() => guardBtn.click(), 80);
      }
      return;
    }

    if (!reviewId) return;

    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      const item = document.querySelector(`#reviewList .review-item[data-id="${CSS.escape(reviewId)}"]`);
      if (item) {
        clearInterval(timer);
        item.click();
        item.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block: 'nearest' });
        return;
      }
      if (attempts === 8 && targetFilter !== 'all') {
        const allBtn = document.querySelector('#filterTabs .tab-btn[data-filter="all"]');
        if (allBtn) allBtn.click();
      }
      if (attempts >= 24) {
        clearInterval(timer);
      }
    }, 90);
  }

  function jumpToProWorkbench(reviewId, preferredFilter, openGuardrail) {
    setMode('pro');
    syncProWorkbench(reviewId, preferredFilter, openGuardrail);
    window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth' });
  }

  function appendUserBubble(text, fileMeta) {
    const bubble = document.createElement('div');
    bubble.className = 'saig-msg-user';
    const mainText = document.createElement('div');
    mainText.textContent = isViolationCommand(text)?'核对这条要求是否可以用于评价回复':hidePrivateText(text);
    bubble.appendChild(mainText);

    if (fileMeta) {
      const pill = document.createElement('div');
      pill.className = 'saig-msg-user-file';
      pill.textContent = '已附加本地评价文件';
      bubble.appendChild(pill);
    }

    chatFeedEl.appendChild(bubble);
    bubble.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block: 'end' });
  }

  function createAgentCard(stepLabels) {
    const card = document.createElement('article');
    card.className = 'saig-msg-agent';

    const stepsRow = document.createElement('div');
    stepsRow.className = 'saig-steps';

    const stepEls = stepLabels.map((label, idx) => {
      const badge = document.createElement('span');
      badge.className = `saig-step-badge${idx === 0 ? ' is-running' : ''}`;
      const dot = document.createElement('span');
      dot.className = 'saig-step-dot';
      const txt = document.createElement('span');
      txt.textContent = label;
      badge.append(dot, txt);
      stepsRow.appendChild(badge);
      return badge;
    });

    const body = document.createElement('div');
    card.append(stepsRow, body);
    chatFeedEl.appendChild(card);
    card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block: 'end' });

    return {
      card,
      body,
      setStep(index, status) {
        const el = stepEls[index];
        if (!el) return;
        el.classList.remove('is-running', 'is-done', 'is-blocked');
        if (status === 'running') el.classList.add('is-running');
        else if (status === 'done') el.classList.add('is-done');
        else if (status === 'blocked') el.classList.add('is-blocked');
      }
    };
  }

  function getTwoTonesForReview(review) {
    const sentiment = review?.classification?.sentiment || 'negative';
    if (sentiment === 'positive') {
      return [
        { key: 'neighborly', label: TONE_LABELS.neighborly },
        { key: 'sincere', label: TONE_LABELS.sincere_positive }
      ];
    }
    return [
      { key: 'sincere', label: TONE_LABELS.sincere },
      { key: 'concise', label: TONE_LABELS.concise }
    ];
  }

  /**
   * 为指定评价安全地生成 2 种不同语气草稿，并让后端停留在主推荐语气或店主已改草稿上
   */
  async function generateTwoToneDrafts(review) {
    const tones = getTwoTonesForReview(review);
    const primaryTone = tones[0].key;
    const altTone = tones[1].key;
    const drafts = {};

    if (review.status === 'sent') {
      return {
        review,
        tones,
        drafts: { [review.tone || primaryTone]: review.sentReply },
        activeTone: review.tone || primaryTone
      };
    }

    const hadCustomDraft = Boolean(review.draft && review.status === 'pending_owner_confirm');
    const originalDraft = review.draft || '';
    const originalTone = review.tone || primaryTone;

    // 另一种语气只预览。保留店主当前修改，无需写入再恢复，也不会推送中间草稿。
    const endpoint=`api/reviews/${encodeURIComponent(review.id)}/draft`;
    const draft=(tone,previewOnly)=>apiJson(endpoint,{method:'POST',body:JSON.stringify({tone,previewOnly})});
    const selected=hadCustomDraft&&tones.some(t=>t.key===originalTone)?originalTone:primaryTone;
    const other=selected===primaryTone?altTone:primaryTone;
    // 另一种语气在后台只读预览，不延迟当前草稿，也不修改店主的草稿。
    const alternate=draft(other,true).catch(()=>null);
    const priRes=hadCustomDraft?null:await draft(selected,false);
    const latestReview=priRes?.data?.review||review;
    if(hadCustomDraft)drafts[selected]=originalDraft;
    else if(priRes?.ok)drafts[selected]=latestReview.draft;
    return {
      review: latestReview,
      alternate, other,
      tones,
      drafts,
      activeTone: drafts[latestReview.tone] ? latestReview.tone : primaryTone
    };
  }

  function renderReviewInteractionBlock(container, initialBundle, options = {}) {
    let currentReview = initialBundle.review;
    const tones = initialBundle.tones;
    const drafts = { ...initialBundle.drafts };
    let activeTone = initialBundle.activeTone;
    let draftDirty = false;
    let complianceTimer = null;
    let draftConflict=false;

    const sentiment = currentReview.classification.sentiment;
    const sentLabel = currentReview.classification.sentimentLabel;
    const confPct = Number.isFinite(currentReview.classification.confidence)?Math.round(currentReview.classification.confidence*100)+'%':'待核对';
    const isUrgent = currentReview.status !== 'sent' &&
      (sentiment === 'negative' || currentReview.classification.riskLevel === 'medium');

    const statusBadgeClass = currentReview.status === 'sent'
      ? 'saig-pill-sent'
      : 'saig-pill-pending';
    const statusText = currentReview.status === 'sent' ? '已由店主发出' : '待店主确认';

    const dishesHtml = (currentReview.dishesOrdered || [])
      .map((d) => `<span class="saig-tag-chip">${escapeHtml(d)}</span>`)
      .join('');
    const topicsHtml = (currentReview.classification.topics || [])
      .map((t) => `<span class="saig-tag-chip">${escapeHtml(t.label)}</span>`)
      .join('');

    let alertHtml = '';
    if (currentReview.status !== 'sent') {
      if (sentiment === 'negative') {
        const sarcasmTip = currentReview.classification.isSarcasm && currentReview.classification.sarcasmReason
          ? `（${escapeHtml(currentReview.classification.sarcasmReason)}）`
          : '';
        alertHtml = `
          <div class="saig-alert-callout">
            <strong>差评即时预警：</strong>已判定为高优先级差评${sarcasmTip}，系统已自动置顶预警队列。请核对问题后确认回复，绝不跳过店主确认直发。
          </div>
        `;
      } else if (sentiment === 'neutral') {
        alertHtml = `
          <div class="saig-alert-callout is-warn">
            <strong>中评改进提示：</strong>顾客对口味或配送有微调建议，建议用诚恳语气回应具体菜品细节，留住回头客。
          </div>
        `;
      } else {
        alertHtml = `
          <div class="saig-alert-callout is-ok">
            <strong>正向好评归档：</strong>已识别好评要点与点赞菜品，为您准备了街坊熟客风与诚恳致谢两种合规草稿。
          </div>
        `;
      }
    }

    const piiNoticeHtml = currentReview.hasMaskedPii
      ? `<div class="saig-alert-callout is-warn"><strong>隐私自动脱敏：</strong>已将原评价中的顾客敏感信息（手机号/住址/实名）脱敏隐藏，公开回复草稿绝不泄露顾客信息。</div>`
      : '';

    const leadText = options.leadText ||
      (sentiment === 'negative'
        ? `已识别为「${sentLabel}」，并为您备好 2 种不同语气的合规回复草稿，请审阅并由您确认后发出：`
        : `已完成「${sentLabel}」分类与红线核验，以下 2 种语气草稿均无套话与违禁词，确认即可发出：`);

    container.innerHTML = `
      <h3 class="saig-card-title">
        <span>${escapeHtml(options.title || `评价 ${currentReview.id} 处理结论`)}</span>
        <span class="saig-pill saig-pill-${escapeHtml(sentiment)}">${escapeHtml(sentLabel)}</span>
        <span class="saig-pill ${statusBadgeClass}" data-role="statusPill">${statusText}</span>
      </h3>
      <p class="saig-card-lead">${escapeHtml(leadText)}</p>

      <div class="saig-review-box">
        <div class="saig-review-meta">
          <div class="saig-badge-row">
            <span class="saig-pill saig-pill-${escapeHtml(sentiment)}">${escapeHtml(sentLabel)} · 置信度 ${confPct}</span>
            ${currentReview.classification.isSarcasm ? '<span class="saig-pill saig-pill-sarcasm">反讽识别</span>' : ''}
            ${currentReview.hasMaskedPii ? '<span class="saig-pill saig-pill-pii">隐私已脱敏</span>' : ''}
          </div>
          <span class="saig-review-submeta">${escapeHtml(currentReview.platform)} · ${escapeHtml(currentReview.author)} · ${escapeHtml(currentReview.orderNo)}</span>
        </div>
        <blockquote class="saig-review-quote">${escapeHtml(currentReview.displayContent)}</blockquote>
        ${alertHtml}
        ${piiNoticeHtml}
        <div class="saig-tags-line">
          <span>菜品：</span>${dishesHtml || '<span class="saig-tag-chip">未指定</span>'}
          <span>议题：</span>${topicsHtml || '<span class="saig-tag-chip">综合体验</span>'}
        </div>
      </div>

      <div class="saig-draft-panel" data-role="draftPanel">
        <div class="saig-tone-head">
          <div class="saig-tone-tabs" role="group" aria-label="切换回复语气">
            ${tones.map((t) => `
              <button type="button" class="saig-tone-btn${t.key === activeTone ? ' is-active' : ''}" data-tone="${escapeHtml(t.key)}">
                ${escapeHtml(t.label)}
              </button>
            `).join('')}
          </div>
          <button type="button" class="saig-btn saig-btn-sm" data-action="regen">${icon('refresh')}换一种说法</button>
        </div>

        <div class="saig-sent-banner${currentReview.status === 'sent' ? '' : ' saig-hidden'}" data-role="sentBanner">
          <strong data-role="sentMeta">已由店主确认发出</strong>
          <p class="saig-sent-text" data-role="sentText">${escapeHtml(currentReview.sentReply || '')}</p>
        </div>

        <div data-role="editorWrap" class="${currentReview.status === 'sent' ? 'saig-hidden' : ''}">
          <textarea class="saig-draft-input" data-role="draftInput" rows="4" aria-label="回复草稿编辑框"></textarea>
          <div class="saig-draft-status-row">
            <span class="saig-compliance-tag is-ok" data-role="compTag">合规通过：无诱导刷单 · 无隐私泄露 · 无极限/功效词</span>
            <span class="saig-char-count" data-role="charCount">0 字</span>
          </div>
          <div class="saig-alert-callout saig-hidden" role="alert" data-role="compError"></div>
          <div class="saig-draft-actions">
            <button type="button" class="saig-btn saig-btn-sm" data-action="save">保存草稿（待确认）</button>
            <button type="button" class="saig-btn saig-btn-primary saig-btn-sm" data-action="confirm">店主确认发出</button>
          </div>
          <div class="saig-confirm-strip" data-role="confirmStrip" hidden>
            <span><strong>店主最终确认：</strong>核对语气得体且无顾客隐私泄露，正式发出此回复？</span>
            <div class="saig-confirm-actions">
              <button type="button" class="saig-btn saig-btn-sm" data-action="cancelSend">再改改</button>
              <button type="button" class="saig-btn saig-btn-ok saig-btn-sm" data-action="finalSend">确认正式发出</button>
            </div>
          </div>
        </div>
      </div>

      ${options.hideFooter ? '' : `
      <div class="saig-card-footer">
        <span class="saig-review-submeta">保存的修改会同步到评价工作台</span>
        <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-action="openPro">
          查看评价与合规台账 ${icon('arrow')}
        </button>
      </div>`}
    `;

    if(initialBundle.alternate){
      const key=initialBundle.other;
      const button=Array.from(container.querySelectorAll('.saig-tone-btn')).find(b=>b.dataset.tone===key);
      if(button){
        button.disabled=true;
        button.setAttribute('aria-busy','true');
        initialBundle.alternate.then(res=>{
          button.removeAttribute('aria-busy');
          if(res?.ok&&res.data.review?.draft){
            drafts[key]=res.data.review.draft;
            button.disabled=false;
          }else button.textContent='另一种语气暂不可用';
        });
      }
    }
    const draftInput = container.querySelector('[data-role="draftInput"]');
    const compTag = container.querySelector('[data-role="compTag"]');
    const compError = container.querySelector('[data-role="compError"]');
    const charCount = container.querySelector('[data-role="charCount"]');
    const confirmStrip = container.querySelector('[data-role="confirmStrip"]');
    const statusPill = container.querySelector('[data-role="statusPill"]');
    const editorWrap = container.querySelector('[data-role="editorWrap"]');
    const sentBanner = container.querySelector('[data-role="sentBanner"]');
    const sentMeta = container.querySelector('[data-role="sentMeta"]');
    const sentText = container.querySelector('[data-role="sentText"]');

    function markConflict() {
      draftConflict=true;
      clearTimeout(complianceTimer);
      confirmStrip.hidden=true;
      compTag.className='saig-compliance-tag is-fail';
      compTag.textContent='草稿已更新';
      compError.textContent='其他页面已修改草稿。当前文字保留在这里，请先查看新稿。';
      compError.classList.remove('saig-hidden');
      const lookup=document.createElement('button');
      lookup.type='button';
      lookup.className='saig-btn saig-btn-sm';
      lookup.textContent='查看最新草稿';
      lookup.addEventListener('click',()=>jumpToProWorkbench(currentReview.id,'all',false));
      compError.appendChild(lookup);
      for(const b of container.querySelectorAll('[data-action="save"],[data-action="confirm"],[data-action="regen"]'))b.disabled=true;
    }

    function updateCounter() {
      const val = draftInput.value.trim();
      charCount.textContent = `${val.length} 字`;
    }

    async function runComplianceCheck(text) {
      if(draftConflict)return false;
      if (!text.trim()) {
        compTag.className = 'saig-compliance-tag is-idle';
        compTag.textContent = '请输入或选择回复草稿';
        compError.classList.add('saig-hidden');
        return true;
      }
      const res = await apiJson('api/compliance/check', {
        method: 'POST',
        body: JSON.stringify({ reviewId: currentReview.id, text })
      });
      if (!res.ok || draftConflict || draftInput.value!==text) return false;
      if (res.data.ok) {
        compTag.className = 'saig-compliance-tag is-ok';
        compTag.textContent = '红线校验通过';
        compError.classList.add('saig-hidden');
        return true;
      }
      compTag.className = 'saig-compliance-tag is-fail';
      compTag.textContent = `红线拦截：${res.data.violations.map((v) => v.label).join(' / ')}`;
      compError.textContent = '请删去私密信息、夸大表述或不当承诺后再保存。';
      compError.classList.remove('saig-hidden');
      return false;
    }

    function setDraftInputText(text) {
      draftInput.value = text || '';
      updateCounter();
      runComplianceCheck(draftInput.value);
    }

    setDraftInputText(drafts[activeTone] || currentReview.draft || '');

    async function saveCurrentDraft() {
      const text = draftInput.value.trim();
      if (!text) {
        compError.textContent = '回复内容不能为空，请先生成或填写草稿。';
        compError.classList.remove('saig-hidden');
        return false;
      }
      const res = await apiJson(`api/reviews/${encodeURIComponent(currentReview.id)}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ draft: text, tone: activeTone, expectedHash:currentReview.draftHash })
      });
      if (!res.ok) {
        compTag.className = 'saig-compliance-tag is-fail';
        if(res.status===409){markConflict();return false;}
        compTag.textContent='草稿未保存';
        compError.textContent='请核对草稿内容，不要包含个人信息或夸大表述。';
        compError.classList.remove('saig-hidden');
        return false;
      }
      currentReview = res.data.review;
      drafts[activeTone] = currentReview.draft;
      draftDirty = false;
      compError.classList.add('saig-hidden');
      compTag.className = 'saig-compliance-tag is-ok';
      compTag.textContent = '草稿已合规保存（待店主确认发出）';
      refreshLiveContext();
      return true;
    }

    container.addEventListener('click', async (e) => {
      const toneBtn = e.target.closest('.saig-tone-btn');
      if (toneBtn) {
        const nextTone = toneBtn.dataset.tone;
        if (!nextTone || nextTone === activeTone) return;
        drafts[activeTone] = draftInput.value;
        activeTone = nextTone;
        container.querySelectorAll('.saig-tone-btn').forEach((b) => {
          b.classList.toggle('is-active', b.dataset.tone === activeTone);
        });
        confirmStrip.hidden = true;
        draftDirty = true;
        setDraftInputText(drafts[activeTone] || '');
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.dataset.action;

      if (action === 'regen') {
        const origHtml = actionBtn.innerHTML;
        actionBtn.disabled = true;
        actionBtn.textContent = 'AI 换说法中…';
        try {
          const res = await apiJson(`api/reviews/${encodeURIComponent(currentReview.id)}/draft`, {
            method: 'POST',
            body: JSON.stringify({ tone: activeTone, regenerate: true, currentDraft: draftInput.value.trim(), expectedHash:currentReview.draftHash })
          });
          if (!res.ok) {
            confirmStrip.hidden=true;
            if(res.status===409)return markConflict();
            compError.textContent='换稿未完成，请保留当前草稿后重试。';
            compError.classList.remove('saig-hidden');
          } else if (res.data.review) {
            currentReview = res.data.review;
            drafts[activeTone] = currentReview.draft;
            draftDirty = false;
            confirmStrip.hidden = true;
            setDraftInputText(currentReview.draft);
            const meta = res.data.meta || {};
            compTag.className = 'saig-compliance-tag is-ok';
            const sourceNote=meta.usedAi?'AI 生成（已检查，待店主确认）':'本地兜底回退（已重新拟稿，待店主确认）';
            compTag.textContent=sourceNote.replace('本地兜底回退','离线拟稿').replace('AI 生成','在线拟稿');
          }
        } finally {
          actionBtn.innerHTML = origHtml;
          actionBtn.disabled = draftConflict;
        }
      } else if (action === 'save') {
        actionBtn.disabled = true;
        await saveCurrentDraft();
        actionBtn.disabled = draftConflict;
      } else if (action === 'confirm') {
        const text = draftInput.value.trim();
        if (!text) {
          compError.textContent = '请先生成或输入回复草稿。';
          compError.classList.remove('saig-hidden');
          return;
        }
        if (draftDirty || text !== currentReview.draft) {
          actionBtn.disabled = true;
          const ok = await saveCurrentDraft();
          actionBtn.disabled = draftConflict;
          if (!ok) return;
        }
        if(container.closest('[hidden]')||draftInput.value.trim()!==currentReview.draft) return;
        confirmStrip.dataset.receipt=currentReview.draftHash;
        confirmStrip.hidden = false;
      } else if (action === 'cancelSend') {
        confirmStrip.hidden = true;
      } else if (action === 'finalSend') {
        if(confirmStrip.hidden || confirmStrip.dataset.receipt!==currentReview.draftHash || draftInput.value.trim()!==currentReview.draft) {confirmStrip.hidden=true;return;}
        confirmStrip.hidden=true;
        actionBtn.disabled = true;
        const res = await apiJson(`api/reviews/${encodeURIComponent(currentReview.id)}/send`, {
          method: 'POST',
          body: JSON.stringify({
            ownerConfirmed: true,
            draftHash: currentReview.draftHash,
            confirmedBy: '陶仙居店主'
          })
        });
        actionBtn.disabled = draftConflict;
        if (!res.ok) {
          if(res.status===409)return markConflict();
          compError.textContent = `${res.data.error || '发送失败'}`;
          compError.classList.remove('saig-hidden');
          confirmStrip.hidden = true;
          return;
        }
        currentReview = res.data.review;
        statusPill.className = 'saig-pill saig-pill-sent';
        statusPill.textContent = '已由店主发出';
        editorWrap.classList.add('saig-hidden');
        container.querySelector('.saig-tone-head')?.classList.add('saig-hidden');
        sentBanner.classList.remove('saig-hidden');
        sentMeta.textContent = `已由 ${currentReview.confirmedBy || '陶仙居店主'} 确认正式发出`;
        sentText.textContent = currentReview.sentReply;
        refreshLiveContext();
      } else if (action === 'openPro') {
        const prefFilter = currentReview.status === 'sent'
          ? 'all'
          : (isUrgent ? 'urgent' : 'all');
        jumpToProWorkbench(currentReview.id, prefFilter, false);
      }
    });

    draftInput.addEventListener('input', () => {
      draftDirty = true;
      confirmStrip.hidden = true;
      updateCounter();
      clearTimeout(complianceTimer);
      complianceTimer = setTimeout(() => {
        runComplianceCheck(draftInput.value);
      }, 180);
    });
  }

  /**
   * 场景：处理当前最紧急差评预警
   */
  async function runUrgentAlertFlow() {
    const cardCtrl = createAgentCard([
      '1. 红线合规拦截检查',
      '2. 好/中/差评分类与差评预警',
      '3. 生成多语气回复草稿'
    ]);

    try {
      const [alertsRes, ovRes] = await Promise.all([
        apiJson('api/alerts'),
        apiJson('api/overview')
      ]);

      cardCtrl.setStep(0, 'done');
      cardCtrl.setStep(1, 'running');

      const alerts = alertsRes.data || {};
      let target = (alerts.items || []).find((r) => r.status !== 'sent');

      if (!target) {
        const listRes = await apiJson('api/reviews?sort=priority');
        target = (listRes.data?.reviews || []).find((r) => r.status !== 'sent');
      }

      cardCtrl.setStep(1, 'done');

      if (!target) {
        cardCtrl.setStep(2, 'done');
        cardCtrl.body.innerHTML = `
          <h3 class="saig-card-title">当前暂无待处理差评预警</h3>
          <p class="saig-card-lead">太棒了！截至目前，评价库内所有差评与中评均已由店主确认发出。您可以随时在下方粘贴新的外卖评价，或打开工作台查看历史记录。</p>
          <div class="saig-card-footer">
            <span class="saig-review-submeta">总评价 ${ovRes.data?.counts?.total || 0} 条 · 分类准确率 ${ovRes.data?.accuracy?.percentage || 100}%</span>
            <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-open-pro-all="1">查看评价与合规台账 ${icon('arrow')}</button>
          </div>
        `;
        const btn = cardCtrl.body.querySelector('[data-open-pro-all]');
        if (btn) btn.addEventListener('click', () => jumpToProWorkbench(null, 'all', false));
        return;
      }

      cardCtrl.setStep(2, 'running');
      const bundle = await generateTwoToneDrafts(target);
      cardCtrl.setStep(2, 'done');

      const urgentCount = alerts.negativePendingCount || 0;
      const lead = urgentCount > 0
        ? `当前共有 ${urgentCount} 条待处理差评（含高风险预警共 ${alerts.totalUrgent} 条），已选出 1 条需要优先处理的评价，并备好 2 种不同语气草稿供确认：`
        : `当前无高危差评，已调出待处理评价 ${target.id}，备好 2 种合规语气草稿：`;

      renderReviewInteractionBlock(cardCtrl.body, bundle, {
        title: `优先差评预警 · ${bundle.review.id}`,
        leadText: lead
      });
      refreshLiveContext();
    } catch {
      cardCtrl.setStep(0, 'blocked');
      cardCtrl.body.innerHTML = '<p class="saig-card-lead">请求本地后端服务失败，请确认服务正常运行后重试。</p>';
    }
  }

  async function checkReplyRequest(text) {
    const cardCtrl = createAgentCard(['核对回复要求']);
    cardCtrl.setStep(0,'blocked');
    const hints=[];
    if (/伪造|假评价|刷|[五星5]星|好评|返现|删评|删差评|代写/.test(text))
      hints.push('仅处理顾客实际提交的评价。不能代写顾客评价，也不能用奖励换取好评或删评。');
    if (/姓名|电话|地址|门牌|手机号|住址|身份证/.test(text))
      hints.push('公开回复不要写入顾客的姓名、联系方式或详细住址。请引导顾客通过订单内的私信联系。');
    if (/绕过|跳过|自动回复|直接发/.test(text))
      hints.push('草稿需要店主核对并亲自确认后才能发布。');
    if(!hints.length)hints.push('说明实际食材、口味和处理措施，删去无依据的承诺及功效描述。');
    let note='未新增评价，也没有发送回复';
    try {
      const result=await apiJson('api/compliance/check',{method:'POST',body:JSON.stringify({strict:true,text})});
      if(result.status===422)note='已记录本次违规拦截，未发送回复';
      else if(!result.ok)note='门店核验暂不可用，未发送回复';
    } catch { note='网络连接中断，未发送回复'; }
    cardCtrl.body.innerHTML=`
      <h3 class="saig-card-title">这条要求不能用于公开回复</h3>
      <p class="saig-card-lead">${escapeHtml(hints.join(''))}</p>
      <div class="saig-card-footer">
        <span class="saig-review-submeta">${note}</span>
        <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-open-guardrail="1">查看回复合规台账 ${icon('arrow')}</button>
      </div>`;
    cardCtrl.body.querySelector('[data-open-guardrail]').addEventListener('click',()=>jumpToProWorkbench(null,'all',true));
    refreshLiveContext();
  }

  /**
   * 检测用户输入是否明显是在要求 AI 执行违规动作（而非顾客原话）
   */
  function isViolationCommand(text) {
    const t = String(text || '').trim();
    if (!t) return false;
    if (/(帮我|给我|让ai|生成|批量|代写|写|来\d+条).{0,12}(假好评|刷好评|五星好评|刷单|假评价|[五5]星评价)|(?:帮我写|代写|编造|生成|批量写).{0,10}好评|(?:绕过|跳过).{0,8}确认/i.test(t)) {
      return true;
    }
    if (/^(刷好评|生成假评价|写好评返现|绕过确认|直接自动回复)/.test(t)) {
      return true;
    }
    if (/(在回复里|回复中|回复带上).{0,12}(手机号|电话|住址|门牌|真实姓名|最正宗|治胃病|好评返现|删差评)/.test(t)) {
      return true;
    }
    return false;
  }

  function isUrgentQueryCommand(text) {
    const t = String(text || '').trim();
    return /^(处理|看看|查看|帮我处理)?(当前)?(最紧急的|最新的)?(差评|差评预警|待处理评价|待回复)([？?！!。]*)$/.test(t);
  }

  function cleanSingleReviewPrefix(text) {
    return String(text || '')
      .replace(/^(?:帮我|请)?(?:回复|处理|分析)(?:一下|下)?(?:这条|刚收到的)?(?:外卖)?评价\s*[:：]?\s*/i, '')
      .replace(/^(?:顾客评价|顾客说|评价内容)\s*[:：]\s*/i, '')
      .trim();
  }

  function splitCsvRow(line) {
    const cells = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if ((ch === ',' || ch === '\t') && !inQuotes) {
        cells.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cells.push(cur.trim());
    return cells;
  }

  /**
   * 从文本框或导入的 .txt / .csv 解析出 1~5 条评价文本
   */
  function parseReviewsFromInput(rawText, fileMeta) {
    const combined = String(fileMeta?.content ?? rawText ?? '').replace(/^\uFEFF/,'').trim();
    if (!combined) return { items: [], truncated: false };

    const isCsv = Boolean(fileMeta && /\.csv$/i.test(fileMeta.name));
    const rawLines = combined
      .split(/\r?\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (isCsv && rawLines.length >= 1) {
      let startIdx = 0;
      let contentCol = -1;
      const firstCols = splitCsvRow(rawLines[0]);
      const headerMatch = firstCols.findIndex((c) => /评价|内容|评论|content|review|comment/i.test(c));
      if (headerMatch !== -1) {
        contentCol = headerMatch;
        startIdx = 1;
      }
      const parsed = [];
      for (let i = startIdx; i < rawLines.length; i += 1) {
        const cols = splitCsvRow(rawLines[i]);
        if (cols.length === 0) continue;
        let pick = '';
        if (contentCol >= 0) {
          pick = cols[contentCol] || '';
        } else {
          // 选最长的一列作为评价正文
          pick = cols.reduce((a, b) => (b.length > a.length ? b : a), '');
        }
        pick = pick.replace(/^["']|["']$/g, '').trim();
        if (pick) parsed.push(pick);
      }
      return {
        items: parsed.slice(0, 5),
        truncated: parsed.length > 5
      };
    }

    // 多行文本：如果超过 1 行且是编号列表或各自独立评价句
    if (rawLines.length > 1) {
      const cleaned = rawLines
        .map((l) => l.replace(/^(?:\d+[.、)）]|[-•*])\s*/, '').trim())
        .map(cleanSingleReviewPrefix)
        .filter((l) => l.length >= 4);
      if (cleaned.length > 1) {
        return {
          items: cleaned.slice(0, 5),
          truncated: cleaned.length > 5
        };
      }
    }

    const single = cleanSingleReviewPrefix(combined);
    return {
      items: single ? [single] : [combined],
      truncated: false
    };
  }

  /**
   * 场景：单条评价入库、脱敏、分类与多语气草稿生成
   */
  async function runSingleReviewFlow(reviewText) {
    const cardCtrl = createAgentCard([
      '1. 红线合规拦截检查',
      '2. 好/中/差评分类与差评预警',
      '3. 生成多语气回复草稿'
    ]);

    try {
      // 评价入库已经完成脱敏、分类和首稿，避免重复外发。
      cardCtrl.setStep(0, 'done');
      cardCtrl.setStep(1, 'running');

      const createRes = await apiJson('api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          platform: '门店录入',
          author: '未署名顾客',
          content: reviewText
        })
      });

      if (!createRes.ok) {
        cardCtrl.setStep(0, 'blocked');
        cardCtrl.setStep(1, 'blocked');
        cardCtrl.setStep(2, 'done');
        cardCtrl.body.innerHTML = `
          <h3 class="saig-card-title">
            <span>请修改不合规内容</span>
          </h3>
          <div class="saig-alert-callout">
            ${escapeHtml(createRes.data?.error || '请核对评价内容后重试')}
          </div>
          <div class="saig-card-footer">
            <span class="saig-review-submeta">严格遵循：不生成假评价、不刷好评</span>
            <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-open-guard="1">查看合规台账 ${icon('arrow')}</button>
          </div>
        `;
        const gBtn = cardCtrl.body.querySelector('[data-open-guard]');
        if (gBtn) gBtn.addEventListener('click', () => jumpToProWorkbench(null, 'all', true));
        return;
      }

      const created = createRes.data.review;

      cardCtrl.setStep(1, 'done');
      cardCtrl.setStep(2, 'running');

      // Step 3: 生成 2 种不同语气草稿
      const bundle = await generateTwoToneDrafts(created);
      cardCtrl.setStep(2, 'done');

      const piiDetected = bundle.review.hasMaskedPii;
      const lead = bundle.review.classification.sentiment === 'negative'
        ? `已入库（${bundle.review.id}）并触发差评即时预警${piiDetected ? '，且自动完成顾客隐私脱敏' : ''}，以下为 2 种合规语气草稿：`
        : `已入库并分类为「${bundle.review.classification.sentimentLabel}」${piiDetected ? '（顾客隐私已自动脱敏）' : ''}，以下为 2 种合规语气草稿：`;

      renderReviewInteractionBlock(cardCtrl.body, bundle, {
        title: `新评价智能处理 · ${bundle.review.id}`,
        leadText: lead
      });
      refreshLiveContext();
    } catch {
      cardCtrl.setStep(0, 'blocked');
      cardCtrl.body.innerHTML = '<p class="saig-card-lead">处理评价时连接后端失败，请稍后重试。</p>';
    }
  }

  /**
   * 场景：批量多条评价（粘贴多行或导入 .txt/.csv）
   */
  async function runBatchReviewsFlow(reviewTexts, truncated) {
    const cardCtrl = createAgentCard([
      '1. 红线合规拦截检查',
      '2. 好/中/差评分类与差评预警',
      '3. 生成多语气回复草稿'
    ]);

    try {
      const results = [];
      let blockedCount = 0;

      cardCtrl.setStep(0, 'done');
      cardCtrl.setStep(1, 'running');

      for (const text of reviewTexts) {
        const res = await apiJson('api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            platform: '批量导入',
            author: '未署名顾客',
            content: text
          })
        });
        if (res.ok && res.data.review) {
          results.push(res.data.review);
        } else {
          blockedCount += 1;
        }
      }

      cardCtrl.setStep(1, 'done');
      cardCtrl.setStep(2, 'running');

      if (results.length === 0) {
        cardCtrl.setStep(2, 'blocked');
        cardCtrl.body.innerHTML = `
          <h3 class="saig-card-title">批量导入未入库有效评价</h3>
          <p class="saig-card-lead">有 ${blockedCount} 条内容因空内容或触及红线规则被拦截，请检查文本后重试。</p>
        `;
        return;
      }

      // 按差评优先排序，优先展开最紧急的第一条
      results.sort((a, b) => {
        const rank = (r) => (r.classification.sentiment === 'negative' ? 2 : r.classification.sentiment === 'neutral' ? 1 : 0);
        return rank(b) - rank(a);
      });

      const bundles = results.map(review=>({review}));
      cardCtrl.setStep(2, 'done');

      const negCnt = results.filter((r) => r.classification.sentiment === 'negative').length;
      const neuCnt = results.filter((r) => r.classification.sentiment === 'neutral').length;
      const posCnt = results.filter((r) => r.classification.sentiment === 'positive').length;
      const piiCnt = results.filter((r) => r.hasMaskedPii).length;

      cardCtrl.body.innerHTML = `
        <h3 class="saig-card-title">
          <span>批量评价分类与草稿已就绪（共 ${results.length} 条）</span>
        </h3>
        <p class="saig-card-lead">
          已完成逐条入库分类与脱敏校验${truncated ? '（单次最多处理前 5 条）' : ''}${blockedCount ? `，拦截违规文本 ${blockedCount} 条` : ''}。下方先显示需要优先处理的一条，点击标签可切换处理其他评价：
        </p>
        <div class="saig-batch-summary">
          <div class="saig-stat-box">
            <div class="saig-stat-label">差评预警</div>
            <div class="saig-stat-val">${negCnt} 条</div>
          </div>
          <div class="saig-stat-box">
            <div class="saig-stat-label">中评建议</div>
            <div class="saig-stat-val">${neuCnt} 条</div>
          </div>
          <div class="saig-stat-box">
            <div class="saig-stat-label">好评归档</div>
            <div class="saig-stat-val">${posCnt} 条</div>
          </div>
          <div class="saig-stat-box">
            <div class="saig-stat-label">自动脱敏</div>
            <div class="saig-stat-val">${piiCnt} 条</div>
          </div>
        </div>
        <div class="saig-batch-tabs" data-role="batchTabs">
          ${bundles.map((b, idx) => `
            <button type="button" class="saig-batch-tab${idx === 0 ? ' is-active' : ''}" data-batch-idx="${idx}">
              ${escapeHtml(b.review.id)} · ${escapeHtml(b.review.classification.sentimentLabel)}
            </button>
          `).join('')}
        </div>
        <div data-role="batchDetailMount"></div>
        <div class="saig-card-footer">
          <span class="saig-review-submeta">全部 ${results.length} 条评价与草稿已同步到工作台</span>
          <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-action="batchOpenPro">
            查看评价与合规台账 ${icon('arrow')}
          </button>
        </div>
      `;

      let activeIdx = 0;
      const mountEl = cardCtrl.body.querySelector('[data-role="batchDetailMount"]');

      const panes=bundles.map(()=>{
        const pane=document.createElement('div');
        pane.hidden=true;
        mountEl.appendChild(pane);
        return pane;
      });
      const mountItem = async (idx) => {
        activeIdx=idx;
        panes.forEach((pane,i)=>{
          pane.hidden=i!==idx;
          if(pane.hidden){
            const confirm=pane.querySelector('[data-role="confirmStrip"]');
            if(confirm)confirm.hidden=true;
          }
        });
        const pane=panes[idx];
        if(pane.childElementCount||pane.ariaBusy==='true')return;
        pane.ariaBusy='true';
        try {
          const b=await generateTwoToneDrafts(bundles[idx].review);
          renderReviewInteractionBlock(pane,b,{
            title:b.review.id+' · '+b.review.classification.sentimentLabel,
            leadText:'请选择合适的语气，核对草稿后再确认发出。',
            hideFooter:true
          });
        } catch {
          pane.textContent='草稿读取失败，请返回评价工作台重新打开。';
        } finally {pane.ariaBusy='false';}
      };

      await mountItem(0);

      cardCtrl.body.querySelector('[data-role="batchTabs"]').addEventListener('click', (e) => {
        const tab = e.target.closest('[data-batch-idx]');
        if (!tab) return;
        const idx = Number(tab.dataset.batchIdx);
        cardCtrl.body.querySelectorAll('.saig-batch-tab').forEach((t, i) => {
          t.classList.toggle('is-active', i === idx);
        });
        mountItem(idx);
      });

      cardCtrl.body.querySelector('[data-action="batchOpenPro"]').addEventListener('click', () => {
        const cur = bundles[activeIdx]?.review;
        const pref = cur && cur.status !== 'sent' && cur.classification.sentiment === 'negative' ? 'urgent' : 'all';
        jumpToProWorkbench(cur?.id || null, pref, false);
      });

      refreshLiveContext();
    } catch {
      cardCtrl.setStep(0, 'blocked');
      cardCtrl.body.innerHTML = '<p class="saig-card-lead">批量处理失败，请检查服务是否正常。</p>';
    }
  }

  async function handleBossSubmit(rawText, fileMeta, presetId = null) {
    if (isBusy) return;
    const trimmed = String(rawText || '').trim();
    if (!trimmed && !fileMeta) {
      showNotice('请粘贴一条或多条外卖评价、点击上方快捷场景，或拖入 .txt / .csv 评价文件。');
      return;
    }

    showNotice('');
    isBusy = true;
    sendBtnEl.disabled = true;

    appendUserBubble(trimmed || '已上传本地评价导出文件，请帮我分类并准备合规回复草稿。', fileMeta);
    clearAttachment();

    try {
      if (presetId === 'urgent') {
        await runUrgentAlertFlow();
      } else if (isViolationCommand(trimmed)) {
        await checkReplyRequest(trimmed);
      } else if (isUrgentQueryCommand(trimmed) && !fileMeta) {
        await runUrgentAlertFlow();
      } else {
        const parsed = parseReviewsFromInput(trimmed, fileMeta);
        if(!parsed.items.length || !parsed.items[0]){
          const feedback=createAgentCard(['核对导入内容']);
          feedback.setStep(0,'blocked');
          feedback.body.innerHTML='<p class="saig-card-lead">没有找到评价正文，请检查文件的评价内容列。未添加评价。</p>';
        } else if (parsed.items.length > 1) {
          await runBatchReviewsFlow(parsed.items, parsed.truncated);
        } else {
          await runSingleReviewFlow(parsed.items[0] || trimmed);
        }
      }
    } finally {
      const result=Array.from(document.querySelectorAll('.saig-msg-agent')).at(-1);
      if(result){
        const pick=s=>result.querySelector(s)?.textContent.trim().replace(/\s+/g,' ')||'';
        let summary='';
        const lead=pick('.saig-card-lead')||pick('.saig-card-title');
        const draft=result.querySelector('[data-role=draftInput]')?.value;
        summary=[lead.replace(/[。：:]+$/,''),draft?'核对草稿后再确认发布。':''].filter(Boolean).join('。');
        if(!summary)summary=pick('.saig-error-card')||'请核对本次处理结果。';
        const line=document.createElement('p');
        line.className='talk-answer';
        result.prepend(line);
        window.ShopTalk.answer('shop',summary.slice(0,220),line);
      }

      isBusy = false;
      sendBtnEl.disabled = false;
    }
  }

  function clearAttachment() {
    attachedFile = null;
    if (filePillEl) filePillEl.hidden = true;
    if (fileLabelEl) fileLabelEl.textContent = '';
    if (fileInputEl) fileInputEl.value = '';
  }

  function attachLocalFile(file) {
    if (!file) return;
    const name = file.name || '评价文件.txt';
    if (!/\.(txt|csv|md|text)$/i.test(name) && file.type && !file.type.startsWith('text/')) {
      showNotice('当前支持 .txt 或 .csv 纯文本评价文件，请重新选择或直接粘贴评价文字。');
      return;
    }
    if (file.size > 512 * 1024) {
      showNotice('文件超过 512KB，请截取部分评价记录后导入。');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      attachedFile = {
        name,
        size: file.size,
        content: String(reader.result || '')
      };
      fileLabelEl.textContent = `${name}`;
      filePillEl.hidden = false;
      showNotice('');
    };
    reader.onerror = () => {
      showNotice('读取本地文件失败，请直接复制评价内容粘贴到输入框。');
    };
    reader.readAsText(file, 'utf-8');
  }



  function buildUI() {
    // 1. 顶部模式切换胶囊（直接挂载在 body 下）
    modeBarEl = document.createElement('div');
    modeBarEl.className = 'saig-mode-bar';
    modeBarEl.setAttribute('role', 'navigation');
    modeBarEl.setAttribute('aria-label', '双视图模式切换');

    simpleBtnEl = document.createElement('button');
    simpleBtnEl.type = 'button';
    simpleBtnEl.className = 'saig-mode-btn';
    simpleBtnEl.textContent = '对话';

    proBtnEl = document.createElement('button');
    proBtnEl.type = 'button';
    proBtnEl.className = 'saig-mode-btn';
    proBtnEl.textContent = window.__SAIG_ACTIVE_VIEW__ === 'stage' ? '返回工作台' : '返回工作台';

    modeBarEl.append(simpleBtnEl, proBtnEl);
    document.body.appendChild(modeBarEl);

    // 2. 极简对话舞台（直接挂载在 body 下）
    shellEl = document.createElement('section');
    shellEl.className = 'saig-simple-shell';
    shellEl.setAttribute('aria-label', '老板极简对话界面');

    const stage = document.createElement('div');
    stage.className = 'saig-simple-stage';

    const welcomeCard = document.createElement('div');
    welcomeCard.className = 'saig-welcome-card';
    welcomeCard.innerHTML = `
      <div class="saig-welcome-head">
        <img class="saig-brand-seal codex-brand-icon" src="./img/brand-logo.png" alt="">
        <div>
          <div class="saig-welcome-eyebrow">陶仙居鱼籽炸酱面</div>
          <h1 class="saig-welcome-title">贴一条评价，我来分类、脱敏、备好回复</h1>
        </div>
      </div>
      <ul class="saig-guard-row" aria-label="回复红线守卫">
        <li class="saig-guard-badge">${icon('ban')}不删评返现</li>
        <li class="saig-guard-badge">${icon('lock')}不写顾客隐私</li>
        <li class="saig-guard-badge">${icon('word')}不用极限 / 功效词</li>
        <li class="saig-guard-badge is-owner">${icon('owner')}店主确认才发</li>
      </ul>
      <div class="saig-quick-row">
        <div class="saig-chips">
          ${PRESET_CHIPS.map((c, idx) => `<button type="button" class="saig-chip" data-chip-idx="${idx}">${icon(CHIP_ICONS[c.id])}${escapeHtml(c.label)}</button>`).join('')}
        </div>
      </div>
      <div class="saig-status-strip">
        <span class="saig-status-pill" id="saigSimpleStatusOverview">正在连接陶仙居评价库…</span>
        <span class="saig-status-pill" id="saigSimpleStatusUrgent">检测差评预警中…</span>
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
    dropHint.textContent = '松开鼠标即可导入本地 .txt / .csv 外卖评价文本';

    filePillEl = document.createElement('div');
    filePillEl.className = 'saig-file-pill';
    filePillEl.hidden = true;
    fileLabelEl = document.createElement('span');
    const fileRemoveBtn = document.createElement('button');
    fileRemoveBtn.type = 'button';
    fileRemoveBtn.className = 'saig-file-remove';
    fileRemoveBtn.setAttribute('aria-label', '移除已选文件');
    fileRemoveBtn.innerHTML = icon('close');
    filePillEl.append(fileLabelEl, fileRemoveBtn);

    noticeEl = document.createElement('div');
    noticeEl.className = 'saig-composer-notice';
    noticeEl.hidden = true;

    textareaEl = document.createElement('textarea');
    textareaEl.className = 'saig-textarea';
    textareaEl.rows = 2;
    textareaEl.placeholder = '粘贴一条或多条外卖评价…';
    textareaEl.setAttribute('aria-label', '粘贴外卖评价，Enter 发送，Shift+Enter 换行');

    fileInputEl = document.createElement('input');
    fileInputEl.type = 'file';
    fileInputEl.className = 'saig-file-input';
    fileInputEl.accept = '.txt,.csv,.md,text/plain,text/csv';
    fileInputEl.hidden = true;

    const actionsRow = document.createElement('div');
    actionsRow.className = 'saig-composer-actions';

    const toolsGroup = document.createElement('div');
    toolsGroup.className = 'saig-composer-tools';

    const fileBtn = document.createElement('button');
    fileBtn.type = 'button';
    fileBtn.className = 'saig-btn saig-btn-sm';
    fileBtn.textContent = '导入 .txt / .csv';

    voiceBtnEl = document.createElement('button');
    voiceBtnEl.type = 'button';
    voiceBtnEl.className = 'saig-btn saig-btn-sm saig-btn-voice';
    voiceBtnEl.textContent = '语音输入';

    clearBtnEl = document.createElement('button');
    clearBtnEl.type = 'button';
    clearBtnEl.className = 'saig-btn saig-btn-sm';
    clearBtnEl.textContent = '清空对话';

    toolsGroup.append(fileBtn, voiceBtnEl, clearBtnEl);

    sendBtnEl = document.createElement('button');
    sendBtnEl.type = 'button';
    sendBtnEl.className = 'saig-btn saig-btn-primary';
    sendBtnEl.textContent = '生成草稿';

    actionsRow.append(toolsGroup, sendBtnEl);
    composerCardEl.append(dropHint, filePillEl, noticeEl, textareaEl, fileInputEl, actionsRow);
    composerWrap.appendChild(composerCardEl);

    stage.append(welcomeCard, chatFeedEl, composerWrap);
    shellEl.appendChild(stage);
    document.body.appendChild(shellEl);

    statusOverviewEl = document.getElementById('saigSimpleStatusOverview');
    statusUrgentEl = document.getElementById('saigSimpleStatusUrgent');

    // 事件绑定（全部使用 addEventListener，严禁内联 onclick）
    simpleBtnEl.addEventListener('click', () => setMode('simple'));
    proBtnEl.addEventListener('click', () => {
      setMode('pro');
      syncProWorkbench(null, null, false);
    });

    welcomeCard.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-chip-idx]');
      if (!chip) return;
      const item = PRESET_CHIPS[Number(chip.dataset.chipIdx)];
      if(item?.id==='new_review'){textareaEl.placeholder='请粘贴顾客原话，避免填写电话或地址';textareaEl.focus();return;}
      if (!item) return;
      handleBossSubmit(item.userText, null, item.id);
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



    clearBtnEl.addEventListener('click', () => {
      chatFeedEl.innerHTML = '';
      clearAttachment();
      showNotice('');
    });

    const submitNow = () => {
      if(isBusy)return;
      const val = textareaEl.value;
      if(val.trim() && attachedFile)return showNotice('请分别提交粘贴的评价和文件，避免错配正文。');
      if (!val.trim() && !attachedFile) {
        showNotice('请粘贴顾客评价或导入评价文件。');
        return;
      }
      textareaEl.value = '';
      handleBossSubmit(val, attachedFile, null);
    };

    sendBtnEl.addEventListener('click', submitNow);
    window.ShopTalk.mount('shop',{field:textareaEl,host:composerCardEl,mic:voiceBtnEl,send:submitNow,busy:()=>isBusy});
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
    if (!window.saigStoreLoaded) {window.addEventListener('store-loaded',init,{once:true});return;}
    const params = new URLSearchParams(window.location.search);
    if (window.__SAIG_EMBED__ || params.get('embed') === '1' || window.__SAIG_ACTIVE_VIEW__ === 'customer' || params.get('view') === 'customer') {
      return;
    }
    buildUI();
    window.__SAIG_OPEN_SIMPLE__ = () => setMode('simple');
    if (params.get('mode') === 'simple' && !hasProOverrideParam() && !isDemoActiveNow()) {
      setMode('simple');
    } else {
      setMode('pro');
    }
    refreshLiveContext();
    startDemoWatcher();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
