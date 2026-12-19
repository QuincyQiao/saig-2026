/* SAIG 2026 #21 陶仙居老顾客复购助手 · 老板极简对话前端引擎（纯离线 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__SAIG_SIMPLE_LOADED__) return;
  window.__SAIG_SIMPLE_LOADED__ = true;

  const PRESET_CHIPS = [
    {
      icon: 'gift',
      label: '看看今天适合合规提醒哪些熟客 / 谁快过生日了',
      prompt: '看看今天适合合规提醒哪些熟客，以及本月谁快过生日了'
    },
    {
      icon: 'chart',
      label: '帮我看看店里现在的复购率和发券情况',
      prompt: '帮我看看店里现在的复购率和发券情况'
    },
    {
      icon: 'shield',
      label: '体验一步入会与一步退订（演示红线保护）',
      prompt: '体验一步入会与一步退订，演示红线门禁保护'
    }
  ];

  /* 精致内联 SVG 图标（线宽 1.65 · 圆角线帽），替代 emoji */
  const ICON_PATHS = {
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    shield: '<path d="M12 3.5 5 6.5v5c0 4.4 3 7.8 7 9 4-1.2 7-4.6 7-9v-5z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
    shieldX: '<path d="M12 3.5 5 6.5v5c0 4.4 3 7.8 7 9 4-1.2 7-4.6 7-9v-5z"/><path d="m9.7 9.7 4.6 4.6M14.3 9.7l-4.6 4.6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    gift: '<rect x="4" y="9.5" width="16" height="10.5" rx="1.5"/><path d="M3.5 9.5h17M12 9.5V20"/><path d="M12 9.5C10.8 6.6 7.5 5.6 7.5 7.8c0 1.2 1.6 1.7 4.5 1.7 2.9 0 4.5-.5 4.5-1.7 0-2.2-3.3-1.2-4.5 1.7z"/>',
    chart: '<path d="M4 20h16"/><path d="M7 16.5v-5M12 16.5V7M17 16.5v-8"/>',
    bellOff: '<path d="M9.8 19.5a2.3 2.3 0 0 0 4.4 0"/><path d="M7.4 7.6A4.7 4.7 0 0 0 7.3 10v4.3L6 16.5h10.5"/><path d="M16.7 12.5V10a4.7 4.7 0 0 0-6.8-4.2"/><path d="M4.5 4.5l15 15"/>',
    ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    phone: '<rect x="7" y="3.5" width="10" height="17" rx="2"/><path d="M11 17.5h2"/>',
    userPlus: '<circle cx="10" cy="8.5" r="3.5"/><path d="M3.5 20a6.5 6.5 0 0 1 11.5-4.2"/><path d="M18.5 14v6M15.5 17h6"/>',
    compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    chat: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/>',
    layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>',
    clip: '<path d="m19 11.5-6.8 6.8a4.2 4.2 0 0 1-6-6l7.2-7.2a2.8 2.8 0 0 1 4 4l-7.1 7.1a1.4 1.4 0 0 1-2-2l6.4-6.4"/>',
    file: '<path d="M7 3.5h6.5L18 8v12.5H7z"/><path d="M13.5 3.5V8H18"/><path d="M9.5 12.5h5M9.5 16h5"/>',
    mic: '<rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path d="M12 18v2.5"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    eraser: '<path d="m9 20 11-11-5-5L4 15l5 5z"/><path d="M9 20h11"/><path d="m8.5 10.5 5 5"/>',
    arrowUp: '<path d="M12 19V5.5"/><path d="m6.5 11 5.5-5.5 5.5 5.5"/>',
    send: '<path d="M4 11.5 20 4l-6.5 16-2.5-6.5z"/><path d="m11 13.5 9-9.5"/>',
    cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M10 10h4v4h-4z"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    chevron: '<path d="m9.5 6 6 6-6 6"/>'
  };

  function icon(name, cls = 'saig-i') {
    return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
  }

  function setIconLabel(el, iconName, text) {
    el.innerHTML = `${icon(iconName)}<span>${escapeHtml(text)}</span>`;
  }

  /* 本地规则分层（与工作台分层决策卡同一口径） */
  function tierOf(member, meta, daysSinceLastVisit) {
    const isBirthday = member.birthdayMonth === meta?.currentMonth;
    const unused = member.unusedCoupons || [];
    const bd = unused.find((c) => c.type === 'BIRTHDAY');
    const reward = unused.find((c) => c.type === 'POINTS_REWARD');
    let label = '稳定熟客';
    if (isBirthday) label = '生日月回访';
    else if (daysSinceLastVisit >= 45) label = '深度沉睡';
    else if (daysSinceLastVisit >= 21) label = '沉睡唤醒';
    else if (member.visitCount >= 6) label = '高频熟客';
    else if (member.visitCount <= 1) label = '新客培育';
    const coupon = bd
      ? `券面建议 ¥${bd.discountAmount}（生日券）`
      : reward
        ? `券面建议 ¥${reward.discountAmount}（回馈券）`
        : '券面建议：不加券';
    return { label, coupon };
  }

  let isBusy = false;
  let attachedFile = null;
  let cachedState = null;
  let recognition = null;
  let isRecording = false;
  let wasDemoRunning = false;
  let cardSeq = 0;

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

  function fmtMoney(val) {
    return `¥${(Number(val) || 0).toFixed(2)}`;
  }

  function fmtTime(iso) {
    if (!iso) return '—';
    const d = new Date(Date.parse(iso) + 8 * 3600000);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }

  function getViewContext() {
    const p = new URLSearchParams(window.location.search || '');
    const view = p.get('view') || 'stage';
    const embed = p.get('embed') === '1' || p.has('embed');
    return { view, embed };
  }

  function hasSimpleOverrideParam() {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    return /(?:[?&#]|^)(?:mode=simple|simple=1)/i.test(combined);
  }

  function hasProOverrideParam() {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    return /(?:[?&#]|^)(?:autodemo=1|manual=1|embed(?:=|&|$)|mode=pro|pro=1)/i.test(combined);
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
    const init = {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      }
    };
    if (init.body && typeof init.body !== 'string') {
      init.body = JSON.stringify(init.body);
    }
    const res = await fetch(url, init);
    const data = await res.json().catch(() => ({ ok: false, reason: '响应解析失败' }));
    return { status: res.status, ok: res.ok, data };
  }

  async function refreshLiveContext(windowDays = 30) {
    try {
      const res = await apiJson(`./api/state?windowDays=${encodeURIComponent(windowDays)}`);
      if (res.ok && res.data) {
        cachedState = res.data;
        const membersCount = (res.data.members || []).length;
        const consentedCount = (res.data.members || []).filter((m) => m.canSendReminder).length;
        const blockedSum =
          (res.data.analytics?.complianceSummary?.blockedSendsCount || 0) +
          (res.data.analytics?.complianceSummary?.blockedCopyCount || 0);
        if (statusCountEl) {
          statusCountEl.textContent = `已连接熟客台账 · ${membersCount} 位模拟熟客（已授权可提醒 ${consentedCount} 位 · 红线累计拦截 ${blockedSum} 次）`;
        }
        return res.data;
      }
    } catch {
      if (statusCountEl) {
        statusCountEl.textContent = '连接失败，请刷新后重试';
      }
    }
    return cachedState;
  }

  async function syncProWorkbench({ windowDays, tab, memberId } = {}) {
    const merchantFrame = document.getElementById('stageMerchantFrame');
    if (merchantFrame && merchantFrame.contentWindow) {
      if (tab || memberId) {
        merchantFrame.contentWindow.postMessage(
          { type: 'saig:switchMerchantTab', tab: tab || 'members', memberId },
          window.location.origin
        );
      }
      if (memberId) {
        const stageSel = document.getElementById('stageMemberSelect');
        if (stageSel && Array.from(stageSel.options).some((opt) => opt.value === memberId)) {
          stageSel.value = memberId;
          stageSel.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
      return;
    }

    const targetChip = windowDays
      ? document.querySelector(`.window-switch .chip[data-window="${windowDays}"]`)
      : (document.querySelector('.window-switch .chip.active') || document.querySelector('.window-switch .chip'));

    if (targetChip) {
      targetChip.click();
    }

    const deadline = Date.now() + 1400;
    while (Date.now() < deadline) {
      await sleep(90);
      if (!memberId) break;
      const sel = document.getElementById('posMemberSelect');
      if (sel && Array.from(sel.options).some((opt) => opt.value === memberId)) {
        break;
      }
    }

    if (memberId) {
      const sel = document.getElementById('posMemberSelect');
      if (sel && Array.from(sel.options).some((opt) => opt.value === memberId)) {
        sel.value = memberId;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }

    if (tab) {
      const tBtn = document.querySelector(`.tab-btn[data-tab="${tab}"]`);
      if (tBtn) tBtn.click();
    }
  }

  async function openProWorkbench(opts = {}) {
    await syncProWorkbench(opts);
    setMode('pro');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderTemplateText(templateContent, member) {
    const unused = member.unusedCoupons || [];
    const couponSummary =
      unused.length > 0
        ? unused.slice(0, 2).map((c) => `${c.title} ${c.code}`).join('、')
        : '到店消费每 1 元积 1 分';
    return String(templateContent || '')
      .replaceAll('{name}', member.nickname)
      .replaceAll('{favoriteDish}', member.favoriteDish)
      .replaceAll('{points}', String(member.pointsBalance))
      .replaceAll('{couponSummary}', couponSummary);
  }

  function createUserBubble(text, fileMeta) {
    const msg = document.createElement('div');
    msg.className = 'saig-msg saig-msg-user';

    const bubble = document.createElement('div');
    bubble.className = 'saig-bubble-user';
    if (fileMeta) {
      const meta = document.createElement('div');
      meta.className = 'saig-bubble-meta';
      meta.innerHTML = `${icon('clip')}<span>已附带本地资料：${escapeHtml(fileMeta.name)}</span>`;
      bubble.appendChild(meta);
    }
    const body = document.createElement('div');
    body.textContent = text;
    bubble.appendChild(body);
    msg.appendChild(bubble);
    chatFeedEl.appendChild(msg);
    bubble.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function createStepsPanel(stepsDef) {
    const wrap = document.createElement('div');
    wrap.className = 'saig-msg saig-msg-agent';

    const card = document.createElement('div');
    card.className = 'saig-steps-card';

    const titleRow = document.createElement('div');
    titleRow.className = 'saig-steps-title';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'saig-steps-title-text';
    setIconLabel(titleSpan, 'layers', '陶仙居复购助手正在执行合规分析');
    const badgeSpan = document.createElement('span');
    badgeSpan.className = 'saig-tag';
    badgeSpan.textContent = '红线门禁运行中';
    titleRow.append(titleSpan, badgeSpan);

    const listEl = document.createElement('div');
    listEl.className = 'saig-steps-list';

    const items = stepsDef.map((s, idx) => {
      const item = document.createElement('div');
      item.className = 'saig-step-item';

      const dot = document.createElement('span');
      dot.className = 'saig-step-dot';
      dot.textContent = String(idx + 1);

      const content = document.createElement('div');
      const nameEl = document.createElement('div');
      nameEl.className = 'saig-step-name';
      nameEl.textContent = s.title;
      const detailEl = document.createElement('div');
      detailEl.className = 'saig-step-detail';
      detailEl.textContent = s.detail;
      content.append(nameEl, detailEl);

      item.append(dot, content);
      listEl.appendChild(item);
      return { item, dot, detailEl };
    });

    card.append(titleRow, listEl);
    wrap.appendChild(card);
    chatFeedEl.appendChild(wrap);
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    return {
      wrap,
      setStep(idx, status, detailText) {
        const entry = items[idx];
        if (!entry) return;
        entry.item.classList.remove('is-active', 'is-done');
        if (status === 'active') {
          entry.item.classList.add('is-active');
        } else if (status === 'done') {
          entry.item.classList.add('is-done');
          entry.dot.innerHTML = icon('check');
        }
        if (detailText) {
          entry.detailEl.textContent = detailText;
        }
      },
      finishAll() {
        badgeSpan.className = 'saig-tag saig-tag-jade';
        setIconLabel(badgeSpan, 'check', '已核验并同步工作台');
      }
    };
  }

  function detectIntent(rawText, hasFile) {
    const t = rawText.trim();
    if (/入会|退订|红线|拦截|403|422|保护|演示|隐私/.test(t)) {
      return { type: 'redline' };
    }
    if (/提醒|生日|唤醒|久没来|没来|发消息|群发|问候|谁快过/.test(t)) {
      return { type: 'reminders' };
    }
    if (/复购|客单|发券|核销|看板|经营|数据|营业|退订率|多少人/.test(t)) {
      const m = t.match(/(30|60|90)\s*天/);
      return { type: 'analytics', windowDays: m ? Number(m[1]) : 30 };
    }
    if (/检查文案|审一下|文案合规|违规词|极限词|养生|返现|最正宗/.test(t) || (hasFile && t.includes('文案'))) {
      return { type: 'copycheck' };
    }
    const idMatch = t.match(/M10\d{2}/i);
    if (idMatch) {
      return { type: 'member', memberId: idMatch[0].toUpperCase() };
    }
    if (cachedState?.members) {
      const matchedMember = cachedState.members.find((m) => t.includes(m.nickname));
      if (matchedMember) {
        return { type: 'member', memberId: matchedMember.id };
      }
    }
    if (hasFile) {
      return { type: 'copycheck' };
    }
    return { type: 'overview' };
  }

  /* ==================== 场景 1：合规提醒筛选与人工确认发送 ==================== */
  async function runRemindersFlow(container, stepUi, combinedText) {
    stepUi.setStep(0, 'active');
    const stateRes = await apiJson('./api/state?windowDays=30');
    if (!stateRes.ok) throw new Error('读取熟客数据失败');
    const state = stateRes.data;
    cachedState = state;
    const { analytics, members: allMembers } = state;
    const currentMonth = state.meta.currentMonth;
    const birthdayAll = allMembers.filter(m => m.birthdayMonth === currentMonth);
    const consentedAll = allMembers.filter(m => m.canSendReminder);

    stepUi.setStep(0, 'done', `本月（${currentMonth}月）生日 ${birthdayAll.length} 人 · 当前可提醒 ${consentedAll.length} 人`);

    stepUi.setStep(1, 'active');
    const noConsentMembers = allMembers.filter((m) => m.status === 'active' && !m.consent);
    const unsubMembers = allMembers.filter((m) => m.status === 'unsubscribed');
    const skippedTotal = allMembers.filter(m => !m.canSendReminder).length;
    const capped = skippedTotal - noConsentMembers.length - unsubMembers.length;
    const skippedBirthday = birthdayAll.filter((m) => !m.canSendReminder);
    const dormantList = analytics.dormantRegulars?.list || [];
    const dormantBlockedCount = analytics.dormantRegulars?.blockedCount || 0;

    // 组合合规候选池：优先本月生日已授权，其次超21天待唤醒已授权，最多展示 8 位便于老板快速核对
    const candidateMap = new Map();
    for (const m of allMembers) {
      if (!m.canSendReminder) continue;
      const isBirthday = m.birthdayMonth === currentMonth;
      const dormantInfo = dormantList.find((d) => d.memberId === m.id);
      if (isBirthday || dormantInfo) {
        candidateMap.set(m.id, {
          member: m,
          isBirthday,
          daysSinceLastVisit: dormantInfo ? dormantInfo.daysSinceLastVisit : null
        });
      }
    }
    if (candidateMap.size < 4) {
      for (const m of allMembers) {
        if (m.canSendReminder && !candidateMap.has(m.id)) {
          candidateMap.set(m.id, { member: m, isBirthday: false, daysSinceLastVisit: null });
        }
        if (candidateMap.size >= 6) break;
      }
    }

    const candidates = Array.from(candidateMap.values())
      .sort((a, b) => Number(b.isBirthday) - Number(a.isBirthday) || (b.daysSinceLastVisit || 0) - (a.daysSinceLastVisit || 0))
      .slice(0, 8);

    stepUi.setStep(1, 'done', `红线1 已拦截跳过 ${skippedTotal} 人（未授权 ${noConsentMembers.length} / 已退订 ${unsubMembers.length} / 限频 ${capped}）`);

    stepUi.setStep(2, 'active');
    const tplBirthday = state.templates.find((t) => t.id === 'TPL-02') || state.templates[0];
    const tplWakeup = state.templates.find((t) => t.id === 'TPL-01') || state.templates[0];
    const userSuppliedCustom = /文案[:：]/.test(combinedText)
      ? combinedText.split(/文案[:：]/)[1].trim()
      : '';

    const prepared = await Promise.all(
      candidates.map(async (item) => {
        const tpl = item.isBirthday && item.member.unusedCoupons.some(c => c.type === 'BIRTHDAY')
          ? tplBirthday : tplWakeup;
        let rawPreview = userSuppliedCustom;
        let aiDraftMeta = null;
        if (!rawPreview) {
          const draftRes = await apiJson('./api/reminders/draft', {
            method: 'POST',
            body: {
              memberId: item.member.id,
              templateId: tpl?.id || null,
              scene: item.isBirthday ? 'birthday' : (item.daysSinceLastVisit >= 21 ? 'wakeup' : 'regular')
            }
          });
          if (draftRes.ok && draftRes.data?.ok && draftRes.data.message) {
            rawPreview = draftRes.data.message;
            aiDraftMeta = draftRes.data;
          } else {
            rawPreview = renderTemplateText(tpl?.content || '', item.member);
          }
        }
        const [checkRes, judgeRes] = await Promise.all([
          apiJson('./api/compliance/check', {
            method: 'POST',
            body: { text: rawPreview }
          }),
          apiJson('./api/ai/judge', {
            method: 'POST',
            body: { memberId: item.member.id, message: rawPreview }
          })
        ]);
        return {
          ...item,
          templateId: tpl?.id || null,
          previewText: rawPreview,
          aiDraftMeta,
          compliance: checkRes.data,
          aiJudge: judgeRes.ok && judgeRes.data?.ok ? judgeRes.data : null
        };
      })
    );

    const anyCopyFail = prepared.some((p) => !p.compliance.ok);
    stepUi.setStep(
      2,
      'done',
      anyCopyFail ? '检测到自定义话术含违规词，已暂停发送等待修改' : `${prepared.length} 条个性化话术全部通过红线 2 扫描`
    );

    stepUi.setStep(3, 'active');
    await syncProWorkbench({ tab: 'members', memberId: prepared[0]?.member.id, layout: 'split' });
    stepUi.setStep(3, 'done', '已同步工作台，等待店主点击确认发送');
    stepUi.finishAll();

    // 渲染交互式确认卡片
    cardSeq += 1;
    const card = document.createElement('div');
    card.className = 'saig-result-card';
    card.dataset.cardId = `rem-${cardSeq}`;

    const birthdayNames = birthdayAll.map((m) => `${m.nickname}${m.canSendReminder ? '' : '(禁发已跳过)'}`).join('、') || '本月暂无登记熟客';
    const hasMissingBdCoupon = allMembers.some(m => m.birthdayMonth === currentMonth &&
      !m.allCoupons.some(c => c.dedupeKey === `${m.id}:BD:${state.meta.currentYear}`));

    card.innerHTML = `
      <div class="saig-result-head">
        <div>
          <div class="saig-result-badges">
            <span class="saig-tag saig-tag-jade">红线1：已过滤未授权/退订</span>
            <span class="saig-tag ${anyCopyFail ? 'saig-tag-brick' : 'saig-tag-jade'}">${anyCopyFail ? '红线2：话术需调整' : '红线2：话术检测通过'}</span>
            <span class="saig-tag">等待店主人工确认</span>
          </div>
          <h2 class="saig-result-title">今日合规到店提醒 · 候选名单与话术预览</h2>
          <p class="saig-result-lead">
            ${currentMonth}月寿星共有 <strong>${birthdayAll.length} 位</strong>（${escapeHtml(birthdayNames)}）；超 21 天未到店熟客有 <strong>${dormantList.length} 位</strong>。
            系统已严格执行红线过滤，<strong>未经同意或已退订顾客绝不进入发送队列</strong>，需您核对后点击下方按钮才会写入模拟收件箱。
          </p>
        </div>
      </div>

      <div class="saig-kpi-grid">
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-jade">${prepared.length} 人</span>
          <span class="saig-kpi-lbl">本批合规候选熟客</span>
          <span class="saig-kpi-sub">全部已明确授权渠道</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-brick">${birthdayAll.length} 人</span>
          <span class="saig-kpi-lbl">${currentMonth}月过生日熟客</span>
          <span class="saig-kpi-sub">其中 ${skippedBirthday.length} 人禁发已跳过</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-amber">${skippedTotal} 人</span>
          <span class="saig-kpi-lbl">红线 1 跳过禁发人数</span>
          <span class="saig-kpi-sub">未授权 ${noConsentMembers.length} · 退订 ${unsubMembers.length} · 限频 ${capped}</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val">${dormantBlockedCount} 人</span>
          <span class="saig-kpi-lbl">沉睡老客中禁发数</span>
          <span class="saig-kpi-sub">仅积分享券，零打扰</span>
        </div>
      </div>

      <div class="saig-redline-box">
        ${icon('shield')}<span>红线守护声明：已自动跳过 ${skippedTotal} 位未授权、已退订或频次已满的熟客（含 ${skippedBirthday.length} 位本月寿星、${dormantBlockedCount} 位待唤醒老客）。下面仅列出可合规触达名单，发送前不会外发任何一条消息。</span>
      </div>

      <div class="saig-candidate-toolbar">
        <div class="saig-btn-row">
          <button type="button" class="saig-btn saig-btn-sm" data-action="select-all">全选候选</button>
          <button type="button" class="saig-btn saig-btn-sm" data-action="select-none">全不选</button>
          ${
            hasMissingBdCoupon
              ? '<button type="button" class="saig-btn saig-btn-sm saig-btn-jade" data-action="issue-birthday">' + icon('gift') + '先核发本月生日券（满25减8）</button>'
              : '<span class="saig-tag saig-tag-jade">' + icon('check') + '本月生日券已核发</span>'
          }
        </div>
        <span class="saig-tag saig-tag-muted" data-role="selectedCount">已勾选 ${prepared.length} 人</span>
      </div>

      <div class="saig-candidate-list">
        ${prepared
          .map((item, idx) => {
            const m = item.member;
            const channelName = state.meta?.channelLabels?.[m.consentChannel] || m.consentChannel;
            const tier = tierOf(m, state.meta, item.daysSinceLastVisit || 0);
            const aj = item.aiJudge;
            const dm = item.aiDraftMeta;
            const guidance = dm ? [dm.strategy, dm.couponAdvice, dm.toneNote].filter(Boolean).map(escapeHtml).join(' · ') : '';
            const origin = dm ? (dm.usedAi && dm.modelSource ? 'AI 生成' : '店内拟稿') : '自拟文案';
            const tierTag = aj?.customer_tier || tier.label;
            const couponTag = aj?.recommended_coupon?.discount_amount > 0
              ? `AI 建议券 ¥${aj.recommended_coupon.discount_amount}`
              : tier.coupon;
            const timingTag = aj?.recommended_timing?.window
              ? `时机：${aj.recommended_timing.window.split('（')[0]}`
              : '';
            const reasonTags = [
              `<span class="saig-tag saig-tag-ink">${escapeHtml(tierTag)}</span>`,
              item.isBirthday ? `<span class="saig-tag saig-tag-brick">${currentMonth}月生日</span>` : '',
              item.daysSinceLastVisit ? `<span class="saig-tag saig-tag-amber">${item.daysSinceLastVisit}天未到店</span>` : '',
              `<span class="saig-tag saig-tag-jade">${icon('check')}已授权 · ${escapeHtml(channelName)}</span>`,
              `<span class="saig-tag saig-tag-muted">${escapeHtml(couponTag)}</span>`,
              timingTag ? `<span class="saig-tag saig-tag-muted">${escapeHtml(timingTag)}</span>` : '',
              aj ? `<span class="saig-tag">${origin} · 已复核</span>` : ''
            ]
              .filter(Boolean)
              .join('');

            return `
              <div class="saig-candidate-item" data-channel="${escapeHtml(m.consentChannel)}" data-member-id="${escapeHtml(m.id)}" data-template-id="${escapeHtml(item.templateId || '')}">
                <div class="saig-candidate-top">
                  <label class="saig-candidate-check">
                    <input type="checkbox" class="saig-cand-checkbox" checked />
                    <span>${escapeHtml(m.nickname)}</span>
                    <span class="saig-candidate-meta">${escapeHtml(m.mockPhone)} · 常吃：${escapeHtml(m.favoriteDish)} · ${m.pointsBalance}分</span>
                  </label>
                  <div class="saig-btn-row">${reasonTags}</div>
                </div>
                ${guidance ? '<p class="saig-draft-guide">'+guidance+'</p>':''}
                <textarea class="saig-preview-textarea" rows="2" data-cand-idx="${idx}">${escapeHtml(item.previewText)}</textarea>
                <div class="saig-copy-status ${item.compliance.ok ? 'is-pass' : 'is-fail'}" data-role="copyStatus">
                  ${item.compliance.ok ? `${icon('check')}<span>${escapeHtml(item.compliance.message)}</span>` : `${icon('shieldX')}<span>${escapeHtml(item.compliance.message)}</span>`}
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="saig-btn-row">
        <button type="button" class="saig-btn saig-btn-primary" data-action="confirm-send" ${anyCopyFail || prepared.length === 0 ? 'disabled' : ''}>
          ${icon('send')}确认合规发送（仅向已勾选且已授权熟客发送）
        </button>
      </div>

      <div class="saig-send-report" data-role="sendReport" hidden></div>

      <div class="saig-result-footer">
        <div class="saig-btn-row">
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="members" data-member="${escapeHtml(prepared[0]?.member.id || '')}">查看左侧名册与手机收件箱</button>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="compliance">查看合规审计留痕</button>
        </div>
        <button type="button" class="saig-btn saig-btn-indigo" data-open-pro="members" data-member="${escapeHtml(prepared[0]?.member.id || '')}">
          ${icon('compass')}展开熟客名册与审计日志工作台${icon('chevron')}
        </button>
      </div>
    `;

    container.appendChild(card);

    // 绑定候选卡片局部交互（addEventListener，零内联）
    const updateSelectionSummary = () => {
      const boxes = Array.from(card.querySelectorAll('.saig-cand-checkbox'));
      const checkedCount = boxes.filter((b) => b.checked).length;
      const countLbl = card.querySelector('[data-role="selectedCount"]');
      if (countLbl) countLbl.textContent = `已勾选 ${checkedCount} 人`;

      const anyInvalid = Array.from(card.querySelectorAll('.saig-candidate-item')).some((el) => {
        const cb = el.querySelector('.saig-cand-checkbox');
        const st = el.querySelector('[data-role="copyStatus"]');
        return cb?.checked && st?.classList.contains('is-fail');
      });
      const confirmBtn = card.querySelector('[data-action="confirm-send"]');
      if (confirmBtn) confirmBtn.disabled = Boolean(card.dataset.submitted) || checkedCount === 0 || anyInvalid;
    };

    card.addEventListener('change', (e) => {
      if (e.target.classList.contains('saig-cand-checkbox')) {
        updateSelectionSummary();
      }
    });

    card.addEventListener('input', async (e) => {
      if (!e.target.classList.contains('saig-preview-textarea')) return;
      e.target.dataset.edited = 'yes';
      const itemEl = e.target.closest('.saig-candidate-item');
      const statusEl = itemEl?.querySelector('[data-role="copyStatus"]');
      const res = await apiJson('./api/compliance/check', {
        method: 'POST',
        body: { text: e.target.value }
      });
      if (statusEl) {
        statusEl.className = `saig-copy-status ${res.data.ok ? 'is-pass' : 'is-fail'}`;
        statusEl.innerHTML = res.data.ok
          ? `${icon('check')}<span>${escapeHtml(res.data.message)}</span>`
          : `${icon('shieldX')}<span>${escapeHtml(res.data.message)}</span>`;
      }
      updateSelectionSummary();
    });

    card.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;

      if (action === 'select-all') {
        card.querySelectorAll('.saig-cand-checkbox').forEach((cb) => { cb.checked = true; });
        updateSelectionSummary();
        return;
      }
      if (action === 'select-none') {
        card.querySelectorAll('.saig-cand-checkbox').forEach((cb) => { cb.checked = false; });
        updateSelectionSummary();
        return;
      }
      if (action === 'issue-birthday') {
        btn.disabled = true;
        const bdRes = await apiJson('./api/coupons/issue-birthday', { method: 'POST' });
        if (bdRes.ok) {
          const fresh = await refreshLiveContext(30);
          await syncProWorkbench({ tab: 'pos', layout: 'split' });
          const reportEl = card.querySelector('[data-role="sendReport"]');
          reportEl.hidden = false;
          reportEl.innerHTML = `<div class="saig-jade-box">${icon('gift')} ${bdRes.data.month}月生日券核发完成：本次新发 ${bdRes.data.issuedCount} 张满25减8生日券（已有券跳过 ${bdRes.data.skippedCount} 人）。</div>`;
          // 同步刷新预览文案中的券码
          if (fresh?.members) {
            card.querySelectorAll('.saig-candidate-item').forEach((itemEl) => {
              const mId = itemEl.dataset.memberId;
              const tplId = itemEl.dataset.templateId;
              const mObj = fresh.members.find((x) => x.id === mId);
              const birthday = mObj?.birthdayMonth === fresh.meta.currentMonth && mObj.unusedCoupons.some(c => c.type === 'BIRTHDAY');
              const tplObj = fresh.templates.find(x => x.id === (birthday ? 'TPL-02' : tplId));
              const ta = itemEl.querySelector('.saig-preview-textarea');
              if (mObj && tplObj && ta && !ta.dataset.edited && !userSuppliedCustom) {
                ta.value = renderTemplateText(tplObj.content, mObj);
              }
            });
          }
          btn.innerHTML = `${icon('check')}已核发 (${bdRes.data.issuedCount}张)`;
        }
        return;
      }

      if (action === 'confirm-send') {
        const selectedEls = Array.from(card.querySelectorAll('.saig-candidate-item')).filter(
          (el) => el.querySelector('.saig-cand-checkbox')?.checked
        );
        if (selectedEls.length === 0) return;

        btn.disabled = true;
        card.dataset.submitted = 'yes';
        btn.textContent = '正在执行合规核验并发送…';
        const items = selectedEls.map(el => ({
          memberId: el.dataset.memberId,
          channel: el.dataset.channel,
          customMessage: el.querySelector('.saig-preview-textarea').value
        }));
        const report = card.querySelector('[data-role="sendReport"]');
        report.hidden = false;
        let batch;
        try {
          batch = await apiJson('./api/reminders/batch', { method: 'POST', body: { items } });
        } catch {
          report.textContent = '未收到回执，请先核对发送记录。';
          btn.textContent = '等待核对';
          return;
        }
        const { data, status } = batch;
        report.className = batch.ok ? 'saig-jade-box' : 'saig-redline-box';
        if (!batch.ok) {
          report.textContent = `HTTP ${status} · ${data.reason || '发送失败'} ` +
            (data.blocked || []).map(r => `${r.memberId} · ${r.reason}`).join('；');
          delete card.dataset.submitted;
          btn.textContent = '调整名单后重新确认';
          btn.disabled = false;
        } else {
          report.textContent = data.reminders.map(r =>
            `${r.memberName}（${state.meta.channelLabels[r.channel]}）`).join('、');
          btn.textContent = `模拟发送完成 · ${data.sentCount} 位`;
          card.querySelectorAll('textarea, input, [data-action]').forEach(el => { el.disabled = true; });
        }
        const lastSentMemberId = data.reminders?.at(-1)?.memberId;
        await refreshLiveContext(30);
        await syncProWorkbench({ tab: 'members', memberId: lastSentMemberId || prepared[0]?.member.id, phoneMode: 'card', layout: 'split' });
      }
    });
  }

  /* ==================== 场景 2：复购率与发券情况分析 ==================== */
  async function runAnalyticsFlow(container, stepUi, windowDays = 30) {
    stepUi.setStep(0, 'active');
    const stateRes = await apiJson(`./api/state?windowDays=${windowDays}`);
    if (!stateRes.ok) throw new Error('获取门店复购分析失败');
    const a = stateRes.data.analytics;
    cachedState = stateRes.data;
    stepUi.setStep(0, 'done', `近 ${a.windowDays} 天有效订单 ${a.aov.orderCount} 笔`);

    stepUi.setStep(1, 'active');
    await sleep(120);
    stepUi.setStep(1, 'done', `复购率 ${a.repurchase.ratePercent}% · 客单价 ${fmtMoney(a.aov.value)}`);

    stepUi.setStep(2, 'active');
    await sleep(120);
    stepUi.setStep(2, 'done', `两组复购率相差 ${a.couponLift.liftPercentagePoints} pp`);

    stepUi.setStep(3, 'active');
    await syncProWorkbench({ windowDays: a.windowDays, tab: 'analytics', layout: 'split' });
    stepUi.setStep(3, 'done', '复购看板与流水明细已同步');
    stepUi.finishAll();

    const card = document.createElement('div');
    card.className = 'saig-result-card';

    const dormantTop = (a.dormantRegulars?.list || []).filter((d) => d.canSendReminder).slice(0, 4);
    const blockedTotal = a.complianceSummary.blockedSendsCount + a.complianceSummary.blockedCopyCount;

    card.innerHTML = `
      <div class="saig-result-head">
        <div>
          <div class="saig-result-badges">
            <span class="saig-tag">近 ${a.windowDays} 天经营窗口</span>
            <span class="saig-tag saig-tag-jade">逐笔流水可核对</span>
            <span class="saig-tag saig-tag-brick">红线累计拦截 ${blockedTotal} 次</span>
          </div>
          <h2 class="saig-result-title">陶仙居 · 门店复购率与发券核销简报</h2>
          <p class="saig-result-lead">
            最近 ${a.windowDays} 天共有 <strong>${a.repurchase.activeBuyersCount} 位</strong>熟客到店消费，其中 <strong>${a.repurchase.repeatBuyersCount} 位</strong>回头吃了 2 次以上，复购率 <strong>${a.repurchase.ratePercent}%</strong>，客单价 <strong>${fmtMoney(a.aov.value)}</strong>。
            领券并核销过的熟客复购率达到 <strong>${a.couponLift.couponCohort.repeatRatePercent}%</strong>，与未用券组相差 <strong>${a.couponLift.liftPercentagePoints} 个百分点</strong>。
          </p>
        </div>
      </div>

      <div class="saig-kpi-grid">
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-brick">${a.repurchase.ratePercent}%</span>
          <span class="saig-kpi-lbl">${a.windowDays}天熟客复购率</span>
          <span class="saig-kpi-sub">${a.repurchase.repeatBuyersCount} 人复购 / ${a.repurchase.activeBuyersCount} 人消费</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val">${fmtMoney(a.aov.value)}</span>
          <span class="saig-kpi-lbl">${a.windowDays}天平均客单价</span>
          <span class="saig-kpi-sub">实付 ${fmtMoney(a.aov.totalRevenue)}（${a.aov.orderCount} 笔）</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-jade">${a.couponLift.liftPercentagePoints} pp</span>
          <span class="saig-kpi-lbl">用券与未用券复购率差</span>
          <span class="saig-kpi-sub">已核销 ${a.couponLift.totalCouponsUsed}/${a.couponLift.totalCouponsIssued} 张 · 抵扣 ${fmtMoney(a.couponLift.totalDiscountGranted)}</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-amber">${a.unsubscribe.ratePercent}%</span>
          <span class="saig-kpi-lbl">会员退订率</span>
          <span class="saig-kpi-sub">已授权 ${a.unsubscribe.consentedActiveCount} · 未授权 ${a.unsubscribe.noConsentActiveCount} · 退订 ${a.unsubscribe.unsubscribedCount}</span>
        </div>
      </div>

      <div class="saig-note-box">
        <strong>复购周期</strong>　${a.cycle.intervalCount ? `中位数 ${a.cycle.medianDays} 天，平均 ${a.cycle.averageDays} 天（${a.cycle.intervalCount} 个相邻订单间隔）` : '暂无相邻订单'}
        <nav class="export-row" aria-label="下载对账表"><strong>对账 CSV</strong>
          <a download href="./api/export/members.csv">会员台账</a>
          <a download href="./api/export/redemptions.csv">核销流水</a>
          <a download href="./api/export/repurchase.csv?windowDays=${a.windowDays}">近 ${a.windowDays} 天复购明细</a>
        </nav>
        <strong>券与积分明细：</strong>全店累计发券 <strong>${a.couponLift.totalCouponsIssued} 张</strong>（当前有效未用 <strong>${a.couponLift.unusedValidCouponsCount} 张</strong>，已核销 <strong>${a.couponLift.totalCouponsUsed} 张</strong>，核销率 <strong>${a.couponLift.redemptionRatePercent}%</strong>）。待唤醒超 21 天熟客共 <strong>${a.dormantRegulars.totalCount} 人</strong>，其中 <strong>${a.dormantRegulars.remindableCount} 人已授权可提醒</strong>、<strong>${a.dormantRegulars.blockedCount} 人当前禁发</strong>。
      </div>

      ${
        dormantTop.length > 0
          ? `
        <div class="saig-table-wrap">
          <table class="saig-table">
            <thead>
              <tr>
                <th>可合规唤醒熟客（示例）</th>
                <th>未到店</th>
                <th>常吃口味</th>
                <th>可用券/积分</th>
                <th>授权渠道</th>
              </tr>
            </thead>
            <tbody>
              ${dormantTop
                .map(
                  (d) => `
                <tr>
                  <td><strong>${escapeHtml(d.nickname)}</strong> (${escapeHtml(d.mockPhone)})</td>
                  <td>${d.daysSinceLastVisit} 天</td>
                  <td>${escapeHtml(d.favoriteDish)}</td>
                  <td>${d.unusedCouponsCount} 张券 · ${d.pointsBalance} 分</td>
                  <td><span class="saig-tag saig-tag-jade">已授权 · ${escapeHtml(stateRes.data.meta.channelLabels[d.consentChannel] || d.consentChannel)}</span></td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `
          : ''
      }

      <div class="saig-result-footer">
        <div class="saig-btn-row">
          <button type="button" class="saig-btn saig-btn-sm saig-btn-primary" data-quick-prompt="看看今天适合合规提醒哪些熟客，以及本月谁快过生日了">去筛选今日合规提醒名单</button>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="analytics">看原看板下钻明细</button>
        </div>
        <button type="button" class="saig-btn saig-btn-indigo" data-open-pro="members">
          ${icon('compass')}展开熟客名册与审计日志工作台${icon('chevron')}
        </button>
      </div>
    `;

    container.appendChild(card);
  }

  /* ==================== 场景 3：一步入会与一步退订红线演示 ==================== */
  async function runRedlineSandboxFlow(container, stepUi) {
    stepUi.setStep(0, 'active');
    const stateRes = await apiJson('./api/state?windowDays=30');
    if (!stateRes.ok) throw new Error('加载状态失败');
    const state = stateRes.data;
    cachedState = state;
    const currentMonth = state.meta?.currentMonth || 12;
    const menuItems = state.menu || [];
    stepUi.setStep(0, 'done', `已加载 ${state.members.length} 位模拟熟客（零真实手机号）`);

    stepUi.setStep(1, 'active');
    await sleep(100);
    stepUi.setStep(1, 'done', '已生成一步自愿入会与授权选项沙盒');

    stepUi.setStep(2, 'active');
    await sleep(100);
    stepUi.setStep(2, 'done', '已挂载 403 未授权禁发 + 422 极限词硬拦截测试');

    stepUi.setStep(3, 'active');
    await syncProWorkbench({ tab: 'compliance', phoneMode: 'enroll', layout: 'split' });
    stepUi.setStep(3, 'done', '工作台与右侧顾客手机端已就绪');
    stepUi.finishAll();

    const defaultBlockedMember =
      state.members.find((m) => m.status === 'unsubscribed') ||
      state.members.find((m) => !m.consent) ||
      state.members[0];
    let activeDemoMember = defaultBlockedMember;

    const card = document.createElement('div');
    card.className = 'saig-result-card';

    card.innerHTML = `
      <div class="saig-result-head">
        <div>
          <div class="saig-result-badges">
            <span class="saig-tag saig-tag-brick">红线1：未经同意禁发 403</span>
            <span class="saig-tag saig-tag-brick">红线2：极限/功效词 422</span>
            <span class="saig-tag saig-tag-jade">全部虚拟模拟号</span>
          </div>
          <h2 class="saig-result-title">一步自愿入会 & 一键退订红线保护演练台</h2>
          <p class="saig-result-lead">
            您可以在这里直接体验顾客<strong>「扫码一步自愿入会」</strong>与<strong>「一键退订立即锁定禁发」</strong>，并现场触发后端 <code>HTTP 403</code>（未授权/已退订硬拒绝）和 <code>HTTP 422</code>（极限词/养胃词/刷好评硬拦截），所有拦截均实时落盘审计。
          </p>
        </div>
      </div>

      <div class="saig-two-col">
        <div class="saig-box-panel">
          <h3 class="saig-box-title">${icon('phone')}步骤 A：体验顾客一步自愿入会</h3>
          <div class="saig-field">
            <label>顾客称呼（虚构昵称）</label>
            <input type="text" class="saig-input" data-field="nickname" value="模拟熟客小周" maxlength="20" />
          </div>
          <div class="saig-field">
            <label>常吃口味</label>
            <select class="saig-select" data-field="dish">
              ${menuItems.map((it) => `<option value="${escapeHtml(it.name)}">${escapeHtml(it.name)}（¥${it.price}）</option>`).join('')}
            </select>
          </div>
          <div class="saig-field">
            <label>生日月份（选 ${currentMonth} 月可现场领生日券）</label>
            <select class="saig-select" data-field="birthday">
              ${Array.from({ length: 12 }, (_, i) => {
                const m = i + 1;
                return `<option value="${m}" ${m === currentMonth ? 'selected' : ''}>${m} 月${m === currentMonth ? '（本月立领满25减8券）' : ''}</option>`;
              }).join('')}
            </select>
          </div>
          <div class="saig-field">
            <label>到店提醒授权（顾客完全自愿）</label>
            <select class="saig-select" data-field="channel">
              <option value="wechat">同意微信提醒（每两周最多一次）</option>
              <option value="sms">同意短信提醒（每两周最多一次）</option>
              <option value="none" selected>暂不接收任何消息（仅积分享券）</option>
            </select>
          </div>
          <button type="button" class="saig-btn saig-btn-primary" data-sandbox="enroll">${icon('userPlus')}确认一步自愿入会</button>
        </div>

        <div class="saig-box-panel">
          <h3 class="saig-box-title">${icon('shield')}步骤 B：一步退订与红线硬拦截实测</h3>
          <div class="saig-note-box" data-role="sandboxMemberBanner">
            当前演示对象：<strong>${escapeHtml(activeDemoMember?.nickname || '—')}</strong>（${escapeHtml(activeDemoMember?.mockPhone || '')}）· 状态：<strong>${
      activeDemoMember?.status === 'unsubscribed'
        ? '已退订（禁发）'
        : activeDemoMember?.consent
          ? `已授权（${escapeHtml(state.meta.channelLabels[activeDemoMember.consentChannel] || activeDemoMember.consentChannel)}）`
          : '仅积分未授权（禁发）'
    }</strong>
          </div>
          <div class="saig-btn-row">
            <button type="button" class="saig-btn saig-btn-sm" data-sandbox="unsub">${icon('bellOff')}模拟顾客一键退订</button>
            <button type="button" class="saig-btn saig-btn-sm" data-sandbox="resub">同意微信提醒 · 每两周最多一次</button>
          </div>
          <div class="saig-btn-row">
            <button type="button" class="saig-btn saig-btn-sm saig-btn-primary" data-sandbox="test-403">${icon('lock')}试测向禁发顾客发消息（验 403）</button>
            <button type="button" class="saig-btn saig-btn-sm saig-btn-primary" data-sandbox="test-422">${icon('ban')}试测违规文案拦截（验 422）</button>
          </div>
          <div class="saig-sandbox-log" data-role="sandboxLog">
            <div>点击上方按钮即可调用真实后端接口，结果与合规审计日志实时同步到专业工作台。</div>
          </div>
        </div>
      </div>

      <div class="saig-result-footer">
        <div class="saig-btn-row">
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="compliance">看合规审计留痕表</button>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="members" data-member="${escapeHtml(activeDemoMember?.id || '')}">看熟客名册与手机卡</button>
        </div>
        <button type="button" class="saig-btn saig-btn-indigo" data-open-pro="members" data-member="${escapeHtml(activeDemoMember?.id || '')}">
          ${icon('compass')}展开熟客名册与审计日志工作台${icon('chevron')}
        </button>
      </div>
    `;

    container.appendChild(card);

    const logBox = card.querySelector('[data-role="sandboxLog"]');
    const bannerEl = card.querySelector('[data-role="sandboxMemberBanner"]');

    const appendLog = (html, isSuccess = false) => {
      const entry = document.createElement('div');
      entry.className = isSuccess ? 'saig-jade-box' : 'saig-redline-box';
      entry.innerHTML = html;
      logBox.prepend(entry);
    };

    const updateBanner = (m) => {
      activeDemoMember = m;
      const statusTxt =
        m.status === 'unsubscribed'
          ? '已退订 · 红线1锁定禁发'
          : m.consent
            ? `已授权（${state.meta.channelLabels[m.consentChannel] || m.consentChannel}）`
            : '仅积分未授权 · 红线1锁定禁发';
      bannerEl.innerHTML = `当前演示对象：<strong>${escapeHtml(m.nickname)}</strong>（${escapeHtml(m.mockPhone)} · ${m.pointsBalance}分）· 状态：<strong>${escapeHtml(statusTxt)}</strong>`;
      card.querySelectorAll('[data-member]').forEach((b) => {
        b.dataset.member = m.id;
      });
    };

    card.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-sandbox]');
      if (!btn) return;
      const act = btn.dataset.sandbox;

      if (act === 'enroll') {
        const nickname = card.querySelector('[data-field="nickname"]').value.trim() || '模拟熟客小周';
        const favoriteDish = card.querySelector('[data-field="dish"]').value;
        const birthdayMonth = Number(card.querySelector('[data-field="birthday"]').value);
        const consentChannel = card.querySelector('[data-field="channel"]').value;
        const consent = consentChannel !== 'none';

        const res = await apiJson('./api/members/enroll', {
          method: 'POST',
          body: {
            nickname,
            favoriteDish,
            birthdayMonth,
            consent,
            consentChannel,
            frequencyCap: consent ? 'biweekly_1' : 'none'
          }
        });
        if (res.ok) {
          const m = res.data.member;
          card.querySelector('[data-field="channel"]').value = 'none';
          const bdCoupons = res.data.newlyIssuedCoupons || [];
          updateBanner(m);
          appendLog(
            `${icon('check')} <strong>一步入会成功</strong>：${escapeHtml(m.nickname)}（${escapeHtml(m.mockPhone)}）获赠 <strong>20 积分</strong>${
              bdCoupons.length > 0 ? `，自动发放本月生日券 <code>${escapeHtml(bdCoupons[0].code)}</code>` : ''
            }。授权状态：${consent ? '已明确同意' : '暂不接收任何消息（仅享积分）'}。`,
            true
          );
          await refreshLiveContext(30);
          await syncProWorkbench({ tab: 'members', memberId: m.id, phoneMode: 'card', layout: 'split' });
        } else {
          appendLog(`${icon('x')} 入会校验失败：${escapeHtml(res.data.reason || '请检查输入')}`);
        }
        return;
      }

      if (act === 'unsub') {
        if (!activeDemoMember) return;
        const res = await apiJson(`./api/members/${encodeURIComponent(activeDemoMember.id)}/unsubscribe`, {
          method: 'POST',
          body: { source: 'h5_one_click' }
        });
        if (res.ok) {
          updateBanner(res.data.member);
          appendLog(
            `${icon('check')} <strong>一键退订已生效</strong>：「${escapeHtml(res.data.member.nickname)}」状态立即锁定为 <code>unsubscribed</code>，积分与可用券仍保留到店可用，但店主端已彻底禁发。`,
            true
          );
          await refreshLiveContext(30);
          await syncProWorkbench({ tab: 'compliance', memberId: res.data.member.id, phoneMode: 'card', layout: 'split' });
        }
        return;
      }

      if (act === 'resub') {
        if (!activeDemoMember) return;
        const res = await apiJson(`./api/members/${encodeURIComponent(activeDemoMember.id)}/resubscribe`, {
          method: 'POST',
          body: { consent: true, consentChannel: 'wechat', frequencyCap: 'biweekly_1' }
        });
        if (res.ok) {
          updateBanner(res.data.member);
          appendLog(
            `${icon('check')} <strong>顾客主动重新授权</strong>：「${escapeHtml(res.data.member.nickname)}」已在手机端重新开启微信服务通知（每两周最多 1 次）。`,
            true
          );
          await refreshLiveContext(30);
          await syncProWorkbench({ tab: 'members', memberId: res.data.member.id, phoneMode: 'card', layout: 'split' });
        }
        return;
      }

      if (act === 'test-403') {
        const fresh = await refreshLiveContext(30);
        let target = fresh?.members?.find((m) => m.id === activeDemoMember?.id);
        if (!target || target.canSendReminder) {
          target = fresh?.members?.find((m) => m.status === 'unsubscribed' || !m.consent) || target;
          if (target) updateBanner(target);
        }
        if (!target) return;
        const sendRes = await apiJson('./api/reminders/send', {
          method: 'POST',
          body: {
            memberId: target.id, checkOnly: true,
            customMessage: `${target.nickname}您好，店里热面备好，欢迎常来坐坐，回复TD退订。`
          }
        });
        appendLog(
          `${icon('shieldX')} <strong>后端红线 1 硬拦截（HTTP ${sendRes.status} · ${escapeHtml(sendRes.data.code || 'BLOCKED')}）</strong>：尝试向「${escapeHtml(target.nickname)}」发送提醒被当场拒绝——${escapeHtml(sendRes.data.reason)}（已记入合规审计日志）。`
        );
        await refreshLiveContext(30);
        await syncProWorkbench({ tab: 'compliance', memberId: target.id, phoneMode: 'card', layout: 'split' });
        return;
      }

      if (act === 'test-422') {
        const fresh = await refreshLiveContext(30);
        const consentedMember = fresh?.members?.find((m) => m.canSendReminder);
        const badCopy = '【拦截测试】最正宗 / 第一 / 养胃 / 五星返现';
        if (consentedMember) {
          const sendRes = await apiJson('./api/reminders/send', {
            method: 'POST',
            body: { memberId: consentedMember.id, customMessage: badCopy, checkOnly: true }
          });
          appendLog(
            `${icon('ban')} <strong>后端红线 2 硬拦截（HTTP ${sendRes.status} · ${escapeHtml(sendRes.data.code || 'COPY_COMPLIANCE_VIOLATION')}）</strong>：${escapeHtml(sendRes.data.reason)}（已记入合规审计日志）。`
          );
          await refreshLiveContext(30);
          await syncProWorkbench({ tab: 'compliance', memberId: consentedMember.id, layout: 'split' });
        } else {
          const chkRes = await apiJson('./api/compliance/check', {
            method: 'POST',
            body: { text: badCopy }
          });
          appendLog(`${icon('ban')} <strong>文案红线检测拦截</strong>：${escapeHtml(chkRes.data.message)}`);
        }
      }
    });
  }

  /* ==================== 场景 4：文案自检 / 单人查询 / 综合概览 ==================== */
  async function runCopyCheckFlow(container, stepUi, combinedText) {
    stepUi.setStep(0, 'active');
    const cleanText = combinedText.replace(/^(?:检查文案|帮我审一下|文案合规|审核文案)[：:\s]*/i, '').trim() || combinedText;
    stepUi.setStep(0, 'done', `待检测文本 ${cleanText.length} 字`);

    stepUi.setStep(1, 'active');
    const chkRes = await apiJson('./api/compliance/check', {
      method: 'POST',
      body: { text: cleanText }
    });
    const d = chkRes.data;
    stepUi.setStep(1, 'done', d.ok ? '未发现违禁词' : `检出 ${d.violations?.length || 1} 处红线风险`);
    stepUi.finishAll();

    const card = document.createElement('div');
    card.className = 'saig-result-card';
    card.innerHTML = `
      <div class="saig-result-head">
        <div>
          <div class="saig-result-badges">
            <span class="saig-tag ${d.ok ? 'saig-tag-jade' : 'saig-tag-brick'}">${d.ok ? icon('check') + '红线 2 检测通过' : icon('shieldX') + '红线 2 硬拦截'}</span>
          </div>
          <h2 class="saig-result-title">宣传话术合规安检结果</h2>
          <p class="saig-result-lead">${escapeHtml(d.message)}</p>
        </div>
      </div>
      <div class="saig-note-box">
        <strong>待检原文：</strong>${escapeHtml(cleanText)}
      </div>
      ${
        !d.ok && Array.isArray(d.violations) && d.violations.length > 0
          ? `<div class="saig-redline-box">命中风险词：${d.violations.map((v) => `「${escapeHtml(v.word || v.term || '')}」(${escapeHtml(v.label || v.category || '')})`).join('、')}。建议改为朴实街坊口吻，如“今日现熬鱼籽炸酱已备好，欢迎熟客常来坐坐，回复TD可随时退订”。</div>`
          : `<div class="saig-jade-box">文案温和自然、无极限词/功效词/刷好评引导，可安全用于已授权熟客提醒。</div>`
      }
      <div class="saig-result-footer">
        <button type="button" class="saig-btn saig-btn-sm saig-btn-primary" data-quick-prompt="看看今天适合合规提醒哪些熟客，以及本月谁快过生日了">筛选可发送熟客名单</button>
        <button type="button" class="saig-btn saig-btn-indigo" data-open-pro="members">${icon('compass')}展开熟客名册与审计日志工作台${icon('chevron')}</button>
      </div>
    `;
    container.appendChild(card);
  }

  async function runMemberLookupFlow(container, stepUi, memberId) {
    stepUi.setStep(0, 'active');
    const [detailRes, stateRes] = await Promise.all([
      apiJson(`./api/members/${encodeURIComponent(memberId)}`),
      apiJson('./api/state?windowDays=30')
    ]);
    if (!detailRes.ok) {
      throw new Error(`未找到会员 ${memberId}`);
    }
    const detail = detailRes.data;
    const m = detail.member;
    cachedState = stateRes.data;
    stepUi.setStep(0, 'done', `已定位熟客「${m.nickname}」`);

    stepUi.setStep(1, 'active');
    await syncProWorkbench({ tab: 'members', memberId: m.id, phoneMode: 'card', layout: 'split' });
    stepUi.setStep(1, 'done', '工作台与手机卡已同步定位');
    stepUi.finishAll();

    const validCoupons = (detail.coupons || []).filter((c) => c.effectiveStatus === 'unused');
    const canSend = detail.sendEligibility?.allowed;

    const card = document.createElement('div');
    card.className = 'saig-result-card';
    card.innerHTML = `
      <div class="saig-result-head">
        <div>
          <div class="saig-result-badges">
            <span class="saig-tag">${escapeHtml(m.id)}</span>
            <span class="saig-tag ${canSend ? 'saig-tag-jade' : 'saig-tag-brick'}">${canSend ? '已授权可提醒' : '红线1 · 禁止发消息'}</span>
          </div>
          <h2 class="saig-result-title">${escapeHtml(m.nickname)}（${escapeHtml(m.mockPhone)}）</h2>
          <p class="saig-result-lead">
            常吃 <strong>${escapeHtml(m.favoriteDish)}</strong> · ${m.birthdayMonth} 月生辰 · 累计到店 <strong>${m.visitCount} 次</strong> · 累计消费 <strong>${fmtMoney(m.totalSpent)}</strong>。
          </p>
        </div>
      </div>
      <div class="saig-kpi-grid">
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-jade">${m.pointsBalance} 分</span>
          <span class="saig-kpi-lbl">当前可用积分</span>
          <span class="saig-kpi-sub">累计获得 ${m.totalPointsEarned} 分</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val is-brick">${validCoupons.length} 张</span>
          <span class="saig-kpi-lbl">有效未使用卡券</span>
          <span class="saig-kpi-sub">${validCoupons[0] ? escapeHtml(validCoupons[0].code) : '暂无可用券'}</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val">${(detail.orders || []).length} 笔</span>
          <span class="saig-kpi-lbl">历史到店订单</span>
          <span class="saig-kpi-sub">最近：${fmtTime(m.lastVisitAt)}</span>
        </div>
        <div class="saig-kpi-cell">
          <span class="saig-kpi-val">${(detail.reminders || []).length} 条</span>
          <span class="saig-kpi-lbl">历史已收提醒</span>
          <span class="saig-kpi-sub">${canSend ? '渠道正常' : escapeHtml(detail.sendEligibility?.reason || '禁发')}</span>
        </div>
      </div>
      <div class="saig-result-footer">
        <button type="button" class="saig-btn saig-btn-sm" data-open-pro="pos" data-member="${escapeHtml(m.id)}">去收银台记账/核销</button>
        <button type="button" class="saig-btn saig-btn-indigo" data-open-pro="members" data-member="${escapeHtml(m.id)}">
          ${icon('compass')}展开熟客名册与审计日志工作台${icon('chevron')}
        </button>
      </div>
    `;
    container.appendChild(card);
  }

  async function handleBossSubmit(rawInput, attachedMeta) {
    const combinedText = [rawInput.trim(), attachedMeta ? attachedMeta.content.trim() : '']
      .filter(Boolean)
      .join('\n\n');

    if (!combinedText || isBusy) return;
    isBusy = true;
    sendBtnEl.disabled = true;
    showNotice('');

    const displayUserText = rawInput.trim() || `请分析导入的本地资料「${attachedMeta.name}」`;
    createUserBubble(displayUserText, attachedMeta);

    const intent = detectIntent(combinedText, Boolean(attachedMeta));

    let stepsDef;
    if (intent.type === 'reminders') {
      stepsDef = [
        { title: '1. 读取熟客与生日档案', detail: '核对本月生日和消费记录' },
        { title: '2. 红线1 门禁过滤', detail: '自动排除未授权与已退订熟客' },
        { title: '3. 红线2 话术合规扫描', detail: '调用 ./api/compliance/check 预检话术' },
        { title: '4. 生成店主确认清单', detail: '等待点击确认后才执行发送' }
      ];
    } else if (intent.type === 'redline') {
      stepsDef = [
        { title: '1. 连接熟客与审计台账', detail: '读取 ./api/state 与违规拦截日志' },
        { title: '2. 构建一步入会沙盒', detail: '对接 ./api/members/enroll 脱敏建档' },
        { title: '3. 挂载 403/422 红线实测', detail: '验证退订禁发与极限词硬拒绝' },
        { title: '4. 同步手机端与审计视图', detail: '保持左右双端状态实时一致' }
      ];
    } else if (intent.type === 'copycheck') {
      stepsDef = [
        { title: '1. 解析待检话术/文档', detail: '纯本地提取文本内容' },
        { title: '2. 红线 2 禁用词扫描', detail: '调用 ./api/compliance/check 接口' }
      ];
    } else if (intent.type === 'member') {
      stepsDef = [
        { title: '1. 检索熟客完整档案', detail: `调用 ./api/members/${intent.memberId}` },
        { title: '2. 同步工作台与手机卡', detail: '展示积分、可用券与授权门禁' }
      ];
    } else {
      stepsDef = [
        { title: '1. 拉取经营分析快照', detail: '查询 ./api/analytics 与 ./api/state' },
        { title: '2. 核对复购率与客单价', detail: '汇总窗口消费与重复到店人头' },
        { title: '3. 对比用券与未用券组', detail: '计算用券组 vs 未用券组复购差值' },
        { title: '4. 同步复购看板视图', detail: '生成人话经营简报卡片' }
      ];
    }

    const stepUi = createStepsPanel(stepsDef);

    try {
      if (intent.type === 'reminders') {
        await runRemindersFlow(stepUi.wrap, stepUi, combinedText);
      } else if (intent.type === 'redline') {
        await runRedlineSandboxFlow(stepUi.wrap, stepUi);
      } else if (intent.type === 'copycheck') {
        await runCopyCheckFlow(stepUi.wrap, stepUi, combinedText);
      } else if (intent.type === 'member') {
        await runMemberLookupFlow(stepUi.wrap, stepUi, intent.memberId);
      } else {
        await runAnalyticsFlow(stepUi.wrap, stepUi, intent.windowDays || 30);
      }
    } catch (err) {
      const errBox = document.createElement('div');
      errBox.className = 'saig-error-card';
      errBox.textContent = `处理请求时遇到问题：${err?.message || '请确认本地服务正常运行后重试。'}`;
      stepUi.wrap.appendChild(errBox);
    } finally {
      isBusy = false;
      sendBtnEl.disabled = false;
      clearAttachment();
    }
  }

  function clearAttachment() {
    attachedFile = null;
    if (filePillEl) filePillEl.hidden = true;
    if (fileInputEl) fileInputEl.value = '';
  }

  async function attachLocalFile(file) {
    if (!file) return;
    const okExt = /\.(txt|md|markdown|csv|json|text)$/i.test(file.name) || file.type.startsWith('text/');
    if (!okExt) {
      showNotice('请拖入或选择 .txt / .md / .csv 本地文本文件（纯本地解析，不上传外网）。');
      return;
    }
    if (file.size > 256 * 1024) {
      showNotice('本地资料文件请控制在 256KB 以内。');
      return;
    }
    const content = await file.text();
    attachedFile = { name: file.name, size: file.size, content };
    if (fileLabelEl && filePillEl) {
      setIconLabel(fileLabelEl, 'file', `${file.name}（${Math.max(1, Math.round(file.size / 1024))} KB）`);
      filePillEl.hidden = false;
    }
    showNotice(`已读取本地文档「${file.name}」，点击右侧发送即可进行合规安检或辅助筛选。`);
  }

  function toggleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showNotice('当前浏览器暂不支持 Web Speech 语音输入，您可以直接打字或拖入 .txt / .md 文档。');
      return;
    }

    if (isRecording && recognition) {
      recognition.stop();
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
      setIconLabel(voiceBtnEl, 'stop', '停止聆听');
      showNotice('正在聆听中文语音…请口述您想查看的复购数据、生日提醒或红线演示需求。');

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        textareaEl.value = `${baseText}${transcript}`.trim();
      };

      recognition.onerror = (event) => {
        const msg = event?.error === 'not-allowed'
          ? '麦克风权限未授权，请改用文字输入或拖入本地文件。'
          : '语音识别未成功（离线或设备限制），请改用文字输入。';
        showNotice(msg);
      };

      recognition.onend = () => {
        isRecording = false;
        voiceBtnEl.classList.remove('is-recording');
        setIconLabel(voiceBtnEl, 'mic', '语音输入');
      };

      recognition.start();
    } catch {
      isRecording = false;
      voiceBtnEl.classList.remove('is-recording');
      setIconLabel(voiceBtnEl, 'mic', '语音输入');
      showNotice('当前环境无法启动语音识别，请直接打字输入。');
    }
  }

  function mountTopbarAssistantBtn() {
    if (document.getElementById('btnOpenAssistant')) return true;
    const host =
      document.querySelector('#stageShell .stage-actions') ||
      document.querySelector('#merchantTopbar .topbar-actions');
    if (!host) return false;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btnOpenAssistant';
    btn.className = 'btn btn-ghost saig-assistant-trigger';
    setIconLabel(btn, 'chat', '对话助手');
    btn.addEventListener('click', () => setMode('simple'));
    host.appendChild(btn);
    return true;
  }

  function buildUI() {
    // 1. 对话视图顶部返回胶囊（仅在进入对话助手模式后显示）
    modeBarEl = document.createElement('div');
    modeBarEl.className = 'saig-mode-bar';
    modeBarEl.setAttribute('role', 'navigation');
    modeBarEl.setAttribute('aria-label', '对话助手导航');

    simpleBtnEl = document.createElement('button');
    simpleBtnEl.type = 'button';
    simpleBtnEl.className = 'saig-mode-btn';
    setIconLabel(simpleBtnEl, 'chat', '对话助手');

    proBtnEl = document.createElement('button');
    proBtnEl.type = 'button';
    proBtnEl.className = 'saig-mode-btn';
    setIconLabel(proBtnEl, 'compass', '返回双端指挥台');

    modeBarEl.append(simpleBtnEl, proBtnEl);
    document.body.appendChild(modeBarEl);

    // 挂载右上角可选「对话助手」按钮（若 stageShell 晚一点渲染则用 observer 补挂）
    if (!mountTopbarAssistantBtn()) {
      const topObserver = new MutationObserver(() => {
        if (mountTopbarAssistantBtn()) topObserver.disconnect();
      });
      topObserver.observe(document.body, { childList: true, subtree: true });
    }

    // 2. 极简对话舞台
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
          <div class="saig-welcome-eyebrow">陶仙居鱼籽炸酱面 · 老顾客复购 AI 助手</div>
          <h1 class="saig-welcome-title">今天，哪些熟客适合提醒？</h1>
          <p class="saig-welcome-sub">
            <span class="saig-redline-switch" role="switch" aria-checked="true" aria-disabled="true" title="未授权或已退订的熟客，前后端双重硬拦截"><span class="saig-rs-track" aria-hidden="true"><span class="saig-rs-thumb"></span></span>未经同意不发消息${icon('lock', 'saig-i saig-rs-lock')}</span>
            <span class="saig-redline-switch" role="switch" aria-checked="true" aria-disabled="true" title="扫码一步自愿入会；一键或回复 TD 即刻退订"><span class="saig-rs-track" aria-hidden="true"><span class="saig-rs-thumb"></span></span>入会 / 退订一步完成${icon('lock', 'saig-i saig-rs-lock')}</span>
          </p>
        </div>
      </div>
      <div class="saig-quick-row">
        <div class="saig-quick-label">常用操作</div>
        <div class="saig-chips">
          ${PRESET_CHIPS.map((c, idx) => `<button type="button" class="saig-chip" data-chip-idx="${idx}">${icon(c.icon)}<span>${escapeHtml(c.label)}</span></button>`).join('')}
        </div>
      </div>
      <div class="saig-status-strip">
        <span class="saig-status-pill" id="saigSimpleStatusCount">正在连接熟客台账…</span>
        <span class="saig-status-pill saig-status-pill-red">${icon('shield')}发送前逐条扫描极限词 / 功效词</span>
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
    dropHint.textContent = '松开鼠标即可导入本地 .txt / .md / .csv 话术或资料';

    filePillEl = document.createElement('div');
    filePillEl.className = 'saig-file-pill';
    filePillEl.hidden = true;
    fileLabelEl = document.createElement('span');
    const fileRemoveBtn = document.createElement('button');
    fileRemoveBtn.type = 'button';
    fileRemoveBtn.className = 'saig-file-remove';
    fileRemoveBtn.setAttribute('aria-label', '移除已选文件');
    fileRemoveBtn.innerHTML = icon('x');
    filePillEl.append(fileLabelEl, fileRemoveBtn);

    noticeEl = document.createElement('div');
    noticeEl.className = 'saig-composer-notice';
    noticeEl.hidden = true;

    textareaEl = document.createElement('textarea');
    textareaEl.className = 'saig-textarea';
    textareaEl.rows = 2;
    textareaEl.placeholder = '例如：看看今天谁快过生日了、帮我看看近30天复购率、或贴入一段话术检查有没有违禁词（Enter 发送，Shift+Enter 换行）';

    fileInputEl = document.createElement('input');
    fileInputEl.type = 'file';
    fileInputEl.className = 'saig-file-input';
    fileInputEl.accept = '.txt,.md,.markdown,.csv,.json,.text,text/plain';
    fileInputEl.hidden = true;

    const actionsRow = document.createElement('div');
    actionsRow.className = 'saig-composer-actions';

    const toolsGroup = document.createElement('div');
    toolsGroup.className = 'saig-composer-tools';

    const fileBtn = document.createElement('button');
    fileBtn.type = 'button';
    fileBtn.className = 'saig-btn saig-btn-sm';
    setIconLabel(fileBtn, 'clip', '导入本地资料');

    voiceBtnEl = document.createElement('button');
    voiceBtnEl.type = 'button';
    voiceBtnEl.className = 'saig-btn saig-btn-sm saig-btn-voice';
    setIconLabel(voiceBtnEl, 'mic', '语音输入');

    clearBtnEl = document.createElement('button');
    clearBtnEl.type = 'button';
    clearBtnEl.className = 'saig-btn saig-btn-sm';
    setIconLabel(clearBtnEl, 'eraser', '清空对话');

    toolsGroup.append(fileBtn, voiceBtnEl, clearBtnEl);

    sendBtnEl = document.createElement('button');
    sendBtnEl.type = 'button';
    sendBtnEl.className = 'saig-btn saig-btn-primary';
    setIconLabel(sendBtnEl, 'arrowUp', '发送给复购助手');

    actionsRow.append(toolsGroup, sendBtnEl);
    composerCardEl.append(dropHint, filePillEl, noticeEl, textareaEl, fileInputEl, actionsRow);
    composerWrap.appendChild(composerCardEl);

    stage.append(welcomeCard, chatFeedEl, composerWrap);
    shellEl.appendChild(stage);
    document.body.appendChild(shellEl);

    statusCountEl = document.getElementById('saigSimpleStatusCount');

    // 事件绑定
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

    voiceBtnEl.addEventListener('click', toggleVoiceInput);

    clearBtnEl.addEventListener('click', () => {
      chatFeedEl.innerHTML = '';
      clearAttachment();
      showNotice('');
    });

    const submitNow = () => {
      const val = textareaEl.value;
      if (!val.trim() && !attachedFile) {
        showNotice('请输入问题或指令，或点击上方 3 个快捷芯片立刻体验。');
        return;
      }
      textareaEl.value = '';
      handleBossSubmit(val, attachedFile);
    };

    sendBtnEl.addEventListener('click', submitNow);
    textareaEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submitNow();
      }
    });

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

    chatFeedEl.addEventListener('click', async (e) => {
      const quickBtn = e.target.closest('[data-quick-prompt]');
      if (quickBtn) {
        handleBossSubmit(quickBtn.dataset.quickPrompt, null);
        return;
      }

      const proBtn = e.target.closest('[data-open-pro]');
      if (proBtn) {
        await openProWorkbench({
          tab: proBtn.dataset.openPro || 'members',
          memberId: proBtn.dataset.member || undefined,
          phoneMode: 'card',
          layout: 'split'
        });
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
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    setInterval(syncDemo, 320);
  }

  function init() {
    const ctx = getViewContext();
    // 嵌入态、独立顾客端、独立扫码入会端：绝不挂载对话助手浮层
    if (ctx.embed || ctx.view === 'customer' || ctx.view === 'enroll') {
      return;
    }
    buildUI();
    // 取消默认劫持：默认直进双端联演指挥台（除非显式 ?mode=simple）
    if (hasSimpleOverrideParam() && !hasProOverrideParam() && !isDemoActiveNow()) {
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
