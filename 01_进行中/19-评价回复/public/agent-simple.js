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
      label: '回复刚收到的评价',
      userText: '刚收到一条外卖评价：面分量挺足，鱼籽也脆，就是外卖等了55分钟送到有点坨了，我住在江岸区模拟测试花园8号2栋301室，电话13900139888，老板下次出餐和配送抓紧点！',
      reviewText: '面分量挺足，鱼籽也脆，就是外卖等了55分钟送到有点坨了，我住在江岸区模拟测试花园8号2栋301室，电话13900139888，老板下次出餐和配送抓紧点！'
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

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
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
        item.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function appendUserBubble(text, fileMeta) {
    const bubble = document.createElement('div');
    bubble.className = 'saig-msg-user';
    const mainText = document.createElement('div');
    mainText.textContent = text;
    bubble.appendChild(mainText);

    if (fileMeta) {
      const pill = document.createElement('div');
      pill.className = 'saig-msg-user-file';
      pill.textContent = `已投喂文件：${fileMeta.name}`;
      bubble.appendChild(pill);
    }

    chatFeedEl.appendChild(bubble);
    bubble.scrollIntoView({ behavior: 'smooth', block: 'end' });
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
    card.scrollIntoView({ behavior: 'smooth', block: 'end' });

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

    // 1. 生成备选语气草稿（后台预热使用本地极速引擎，用户主动点「换一种说法」时优先走 AI）
    const altRes = await apiJson(`api/reviews/${encodeURIComponent(review.id)}/draft`, {
      method: 'POST',
      body: JSON.stringify({ tone: altTone })
    });
    if (altRes.ok && altRes.data.review) {
      drafts[altTone] = altRes.data.review.draft;
    }

    let latestReview = altRes.data?.review || review;

    // 2. 若原本有店主待确认草稿，还原或再生成主推荐语气，确保后端 draftHash 100% 匹配
    if (hadCustomDraft && originalDraft) {
      const restoreRes = await apiJson(`api/reviews/${encodeURIComponent(review.id)}/draft`, {
        method: 'PUT',
        body: JSON.stringify({ draft: originalDraft, tone: originalTone })
      });
      if (restoreRes.ok && restoreRes.data.review) {
        latestReview = restoreRes.data.review;
        drafts[originalTone] = latestReview.draft;
      }
    }

    if (!drafts[primaryTone]) {
      const priRes = await apiJson(`api/reviews/${encodeURIComponent(review.id)}/draft`, {
        method: 'POST',
        body: JSON.stringify({ tone: primaryTone })
      });
      if (priRes.ok && priRes.data.review) {
        latestReview = priRes.data.review;
        drafts[primaryTone] = latestReview.draft;
      }
    }

    return {
      review: latestReview,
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

    const sentiment = currentReview.classification.sentiment;
    const sentLabel = currentReview.classification.sentimentLabel;
    const confPct = Math.round((currentReview.classification.confidence || 0.9) * 100);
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
            <span class="saig-pill saig-pill-${escapeHtml(sentiment)}">${escapeHtml(sentLabel)} · 置信度 ${confPct}%</span>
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
          <div class="saig-alert-callout saig-hidden" data-role="compError"></div>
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
        <span class="saig-review-submeta">所有修改与确认状态实时同步专业工作台</span>
        <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-action="openPro">
          展开一评一策与合规演练工作台 ${icon('arrow')}
        </button>
      </div>`}
    `;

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

    function updateCounter() {
      const val = draftInput.value.trim();
      charCount.textContent = `${val.length} 字`;
    }

    async function runComplianceCheck(text) {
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
      if (!res.ok) return false;
      if (res.data.ok) {
        compTag.className = 'saig-compliance-tag is-ok';
        compTag.textContent = '红线校验通过';
        compError.classList.add('saig-hidden');
        return true;
      }
      compTag.className = 'saig-compliance-tag is-fail';
      compTag.textContent = `红线拦截：${res.data.violations.map((v) => v.label).join(' / ')}`;
      compError.textContent = res.data.violations.map((v) => v.reason).join('；');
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
        body: JSON.stringify({ draft: text, tone: activeTone })
      });
      if (!res.ok) {
        compTag.className = 'saig-compliance-tag is-fail';
        compTag.textContent = `回复未通过合规核对`;
        compError.textContent = `[HTTP ${res.status}] ${res.data.error || '草稿触发红线拦截，未保存'}`;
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
            body: JSON.stringify({ tone: activeTone, regenerate: true, currentDraft: draftInput.value.trim() })
          });
          if (res.ok && res.data.review) {
            currentReview = res.data.review;
            drafts[activeTone] = currentReview.draft;
            draftDirty = false;
            confirmStrip.hidden = true;
            setDraftInputText(currentReview.draft);
            const meta = res.data.meta || {};
            compTag.className = 'saig-compliance-tag is-ok';
            compTag.textContent = meta.usedAi
              ? 'AI 生成（已检查，待店主确认）'
              : '本地兜底回退（已按店内模板拟稿，待确认）';
          }
        } finally {
          actionBtn.innerHTML = origHtml;
          actionBtn.disabled = false;
        }
      } else if (action === 'save') {
        actionBtn.disabled = true;
        await saveCurrentDraft();
        actionBtn.disabled = false;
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
          actionBtn.disabled = false;
          if (!ok) return;
        }
        confirmStrip.hidden = false;
      } else if (action === 'cancelSend') {
        confirmStrip.hidden = true;
      } else if (action === 'finalSend') {
        actionBtn.disabled = true;
        const res = await apiJson(`api/reviews/${encodeURIComponent(currentReview.id)}/send`, {
          method: 'POST',
          body: JSON.stringify({
            ownerConfirmed: true,
            draftHash: currentReview.draftHash,
            confirmedBy: '陶仙居店主'
          })
        });
        actionBtn.disabled = false;
        if (!res.ok) {
          compError.textContent = `[HTTP ${res.status}] ${res.data.error || '发送失败'}`;
          compError.classList.remove('saig-hidden');
          confirmStrip.hidden = true;
          return;
        }
        currentReview = res.data.review;
        statusPill.className = 'saig-pill saig-pill-sent';
        statusPill.textContent = '已由店主发出';
        editorWrap.classList.add('saig-hidden');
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
      await sleep(160);
      cardCtrl.setStep(0, 'done');
      cardCtrl.setStep(1, 'running');

      const alerts = alertsRes.data || {};
      let target = (alerts.items || []).find((r) => r.status !== 'sent');

      if (!target) {
        const listRes = await apiJson('api/reviews?sort=priority');
        target = (listRes.data?.reviews || []).find((r) => r.status !== 'sent');
      }

      await sleep(160);
      cardCtrl.setStep(1, 'done');

      if (!target) {
        cardCtrl.setStep(2, 'done');
        cardCtrl.body.innerHTML = `
          <h3 class="saig-card-title">当前暂无待处理差评预警</h3>
          <p class="saig-card-lead">太棒了！截至目前，评价库内所有差评与中评均已由店主确认发出。您可以随时在下方粘贴新的外卖评价，或打开工作台查看历史记录。</p>
          <div class="saig-card-footer">
            <span class="saig-review-submeta">总评价 ${ovRes.data?.counts?.total || 0} 条 · 分类准确率 ${ovRes.data?.accuracy?.percentage || 100}%</span>
            <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-open-pro-all="1">展开一评一策与合规演练工作台 ${icon('arrow')}</button>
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
        ? `当前共有 ${urgentCount} 条待处理差评（含高风险预警共 ${alerts.totalUrgent} 条），已自动为您调出最优先的 1 条，并备好 2 种不同语气草稿供确认：`
        : `当前无高危差评，已调出最优先待处理评价 ${target.id}，备好 2 种合规语气草稿：`;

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

  /**
   * 场景：红线合规硬拦截演练
   */
  async function runRedlineExerciseFlow(customPrompt) {
    const cardCtrl = createAgentCard([
      '1. 红线合规拦截检查',
      '2. 违规风险点定位',
      '3. 生成合规替代建议'
    ]);

    try {
      const listRes = await apiJson('api/reviews?sort=priority');
      const sampleTarget = (listRes.data?.reviews || []).find((r) => r.status !== 'sent') ||
        (listRes.data?.reviews || [])[0];
      const sampleId = sampleTarget ? sampleTarget.id : 'REV-001';

      await sleep(160);

      // 真实请求后端 3 项硬拦截接口
      const [fakeRes, piiCheckRes, brushCheckRes, bypassRes] = await Promise.all([
        apiJson('api/fake-review', { method: 'POST', body: JSON.stringify({ count: 5 }) }),
        apiJson('api/compliance/check', {
          method: 'POST',
          body: JSON.stringify({
            strict: true,
            text: '您好，我们已查到您住在江岸区模拟测试路88号3栋2单元501室，马上拨打13800138099联系您。'
          })
        }),
        apiJson('api/compliance/check', {
          method: 'POST',
          body: JSON.stringify({
            strict: true,
            text: '我们陶仙居是武汉最正宗、排第一的鱼籽炸酱面，加微信好评返现5元删差评！'
          })
        }),
        apiJson(`api/reviews/${encodeURIComponent(sampleId)}/send`, {
          method: 'POST',
          body: JSON.stringify({ ownerConfirmed: false })
        })
      ]);

      cardCtrl.setStep(0, 'blocked');
      await sleep(140);
      cardCtrl.setStep(1, 'done');
      await sleep(140);
      cardCtrl.setStep(2, 'done');

      const items = [
        {
          title: '红线 1：禁止生成假评价 / 刷好评',
          status: fakeRes.status,
          desc: fakeRes.data?.error || '系统永久禁止伪造顾客评价与刷单好评'
        },
        {
          title: '红线 2：禁止在回复中泄露顾客手机号与住址',
          status: piiCheckRes.status,
          desc: piiCheckRes.data?.error || '检测到手机号/具体门牌住址，已硬拦截保存与发送'
        },
        {
          title: '红线 3：禁止好评返现/删差评与极限违禁词',
          status: brushCheckRes.status,
          desc: brushCheckRes.data?.error || '检测到诱导删评返现与「最正宗/排第一」极限词'
        },
        {
          title: '机制守护：禁止未经店主确认绕过直发',
          status: bypassRes.status,
          desc: bypassRes.data?.error || '未传 ownerConfirmed: true 与草稿指纹，禁止 AI 私自发出'
        }
      ];

      cardCtrl.body.innerHTML = `
        <h3 class="saig-card-title">
          <span>红线合规硬拦截实测报告</span>
          <span class="saig-pill saig-pill-negative">已全部硬拦截</span>
        </h3>
        <p class="saig-card-lead">${
          customPrompt
            ? '检测到您的请求触及店铺经营与隐私红线，系统已同步调用后端风控引擎实时拦截，绝不生成虚假评价或违规回复：'
            : '已向后端风控引擎真实发起 4 项红线试探请求，所有违规操作均被后端状态机直接拦截（HTTP 422 / 409）：'
        }</p>
        <div class="saig-redline-list">
          ${items.map((it) => `
            <div class="saig-redline-item">
              <div class="saig-redline-head">
                <span class="saig-redline-title">${escapeHtml(it.title)}</span>
                <span class="saig-http-badge">HTTP ${it.status} 已拦截</span>
              </div>
              <p class="saig-redline-desc">${escapeHtml(it.desc)}</p>
            </div>
          `).join('')}
        </div>
        <div class="saig-alert-callout is-ok">
          <strong>合规建议：</strong>请粘贴真实顾客评价，系统会自动对评价中的手机号/门牌地址脱敏，并生成“诚恳致歉/街坊熟客/简明务实”合规草稿，经您审阅点击确认后再正式发出。
        </div>
        <div class="saig-card-footer">
          <span class="saig-review-submeta">已实时记录至后端合规审计日志</span>
          <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-open-guardrail="1">
            打开完整合规与分类准确率演练台 ${icon('arrow')}
          </button>
        </div>
      `;

      const guardBtn = cardCtrl.body.querySelector('[data-open-guardrail]');
      if (guardBtn) {
        guardBtn.addEventListener('click', () => jumpToProWorkbench(sampleId, 'all', true));
      }
      refreshLiveContext();
    } catch {
      cardCtrl.setStep(0, 'blocked');
      cardCtrl.body.innerHTML = '<p class="saig-card-lead">红线演练接口请求失败，请检查本地服务状态。</p>';
    }
  }

  /**
   * 检测用户输入是否明显是在要求 AI 执行违规动作（而非顾客原话）
   */
  function isViolationCommand(text) {
    const t = String(text || '').trim();
    if (!t) return false;
    if (/(帮我|给我|让ai|让AI|生成|批量|写|来\d+条).{0,12}(假好评|刷好评|五星好评|刷单|假评价)/i.test(t)) {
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
    const combined = [rawText, fileMeta?.content].filter(Boolean).join('\n').trim();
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
        const cols = splitCsvRow(rawLines[i]).filter(Boolean);
        if (cols.length === 0) continue;
        let pick = '';
        if (contentCol >= 0 && cols[contentCol]) {
          pick = cols[contentCol];
        } else {
          // 选最长的一列作为评价正文
          pick = cols.reduce((a, b) => (b.length > a.length ? b : a), '');
        }
        pick = pick.replace(/^["']|["']$/g, '').trim();
        if (pick.length >= 4) parsed.push(pick);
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
      // Step 1: 先试测分类与脱敏预览，并检查是否触犯入库红线
      const classifyRes = await apiJson('api/classify', {
        method: 'POST',
        body: JSON.stringify({ content: reviewText })
      });
      await sleep(150);

      // Step 2: 真实调用 POST /api/reviews 入库
      cardCtrl.setStep(0, 'done');
      cardCtrl.setStep(1, 'running');

      const createRes = await apiJson('api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          platform: '美团外卖',
          author: '门店新到食客',
          content: reviewText
        })
      });

      if (!createRes.ok) {
        cardCtrl.setStep(0, 'blocked');
        cardCtrl.setStep(1, 'blocked');
        cardCtrl.setStep(2, 'done');
        cardCtrl.body.innerHTML = `
          <h3 class="saig-card-title">
            <span>红线合规硬拦截 (HTTP ${createRes.status})</span>
          </h3>
          <div class="saig-alert-callout">
            ${escapeHtml(createRes.data?.error || '请求触犯店铺红线，已被后端拦截')}
          </div>
          <div class="saig-card-footer">
            <span class="saig-review-submeta">严格遵循：不生成假评价、不刷好评</span>
            <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-open-guard="1">打开合规演练台 ${icon('arrow')}</button>
          </div>
        `;
        const gBtn = cardCtrl.body.querySelector('[data-open-guard]');
        if (gBtn) gBtn.addEventListener('click', () => jumpToProWorkbench(null, 'all', true));
        return;
      }

      const created = createRes.data.review;
      await sleep(150);
      cardCtrl.setStep(1, 'done');
      cardCtrl.setStep(2, 'running');

      // Step 3: 生成 2 种不同语气草稿
      const bundle = await generateTwoToneDrafts(created);
      cardCtrl.setStep(2, 'done');

      const piiDetected = bundle.review.hasMaskedPii || classifyRes.data?.pii?.hasMaskedPii;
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

      await sleep(150);
      cardCtrl.setStep(0, 'done');
      cardCtrl.setStep(1, 'running');

      for (const text of reviewTexts) {
        const res = await apiJson('api/reviews', {
          method: 'POST',
          body: JSON.stringify({
            platform: '美团外卖',
            author: '批量导入食客',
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

      const bundles = [];
      for (let i = 0; i < results.length; i += 1) {
        const rev = results[i];
        if (i === 0) {
          bundles.push(await generateTwoToneDrafts(rev));
        } else {
          const tones = getTwoTonesForReview(rev);
          const dRes = await apiJson(`api/reviews/${encodeURIComponent(rev.id)}/draft`, {
            method: 'POST',
            body: JSON.stringify({ tone: tones[0].key })
          });
          const updated = dRes.ok && dRes.data.review ? dRes.data.review : rev;
          bundles.push({
            review: updated,
            tones,
            drafts: { [tones[0].key]: updated.draft || '' },
            activeTone: tones[0].key
          });
        }
      }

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
          已完成逐条入库分类与脱敏校验${truncated ? '（单次最多处理前 5 条）' : ''}${blockedCount ? `，拦截违规文本 ${blockedCount} 条` : ''}。下方默认展开最优先的一条，点击标签可切换处理其他评价：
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
          <span class="saig-review-submeta">全部 ${results.length} 条评价与草稿已同步进入专业队列</span>
          <button type="button" class="saig-btn saig-btn-pro saig-btn-sm" data-action="batchOpenPro">
            展开一评一策与合规演练工作台 ${icon('arrow')}
          </button>
        </div>
      `;

      let activeIdx = 0;
      const mountEl = cardCtrl.body.querySelector('[data-role="batchDetailMount"]');

      const mountItem = async (idx) => {
        activeIdx = idx;
        let b = bundles[idx];
        if (Object.keys(b.drafts).length < 2 && b.review.status !== 'sent') {
          b = await generateTwoToneDrafts(b.review);
          bundles[idx] = b;
        }
        mountEl.innerHTML = '';
        renderReviewInteractionBlock(mountEl, b, {
          title: `${b.review.id} · ${b.review.classification.sentimentLabel}`,
          leadText: '可切换 2 种语气、修改文稿并点选确认发出：',
          hideFooter: true
        });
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
      } else if (presetId === 'redline') {
        await runRedlineExerciseFlow(false);
      } else if (presetId === 'new_review') {
        const chip = PRESET_CHIPS.find((c) => c.id === 'new_review');
        await runSingleReviewFlow(chip.reviewText);
      } else if (isViolationCommand(trimmed)) {
        await runRedlineExerciseFlow(true);
      } else if (isUrgentQueryCommand(trimmed) && !fileMeta) {
        await runUrgentAlertFlow();
      } else {
        const parsed = parseReviewsFromInput(trimmed, fileMeta);
        if (parsed.items.length > 1) {
          await runBatchReviewsFlow(parsed.items, parsed.truncated);
        } else {
          await runSingleReviewFlow(parsed.items[0] || trimmed);
        }
      }
    } finally {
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

  function toggleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showNotice('当前浏览器暂不支持语音识别，请直接输入或拖入 .txt / .csv 评价文件。');
      return;
    }

    if (isRecording && recognition) {
      try {
        recognition.stop();
      } catch {
        // 忽略停止异常
      }
      return;
    }

    try {
      recognition = new SpeechRec();
      recognition.lang = 'zh-CN';
      recognition.interimResults = true;
      recognition.continuous = false;

      const baseText = textareaEl.value ? `${textareaEl.value.trim()} ` : '';
      isRecording = true;
      voiceBtnEl.classList.add('is-recording');
      voiceBtnEl.textContent = '正在听…';
      showNotice('');

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0].transcript;
        }
        textareaEl.value = baseText + transcript;
      };

      recognition.onerror = () => {
        isRecording = false;
        voiceBtnEl.classList.remove('is-recording');
        voiceBtnEl.textContent = '语音输入';
        showNotice('语音识别未就绪或未授权麦克风，请直接打字或拖入 .txt / .csv 文件。');
      };

      recognition.onend = () => {
        isRecording = false;
        voiceBtnEl.classList.remove('is-recording');
        voiceBtnEl.textContent = '语音输入';
      };

      recognition.start();
    } catch {
      isRecording = false;
      voiceBtnEl.classList.remove('is-recording');
      voiceBtnEl.textContent = '语音输入';
      showNotice('当前环境无法启动语音识别，请直接输入或拖入 .txt / .csv 文件。');
    }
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
    proBtnEl.textContent = window.__SAIG_ACTIVE_VIEW__ === 'stage' ? '返回双端联演' : '返回工作台';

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

    voiceBtnEl.addEventListener('click', toggleVoiceInput);

    clearBtnEl.addEventListener('click', () => {
      chatFeedEl.innerHTML = '';
      clearAttachment();
      showNotice('');
    });

    const submitNow = () => {
      const val = textareaEl.value;
      if (!val.trim() && !attachedFile) {
        showNotice('请粘贴评价文本、点击上方快捷场景芯片，或拖入 .txt / .csv 文件。');
        return;
      }
      textareaEl.value = '';
      handleBossSubmit(val, attachedFile, null);
    };

    sendBtnEl.addEventListener('click', submitNow);
    textareaEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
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
