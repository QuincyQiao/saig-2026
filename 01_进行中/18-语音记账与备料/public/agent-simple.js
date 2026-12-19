/* SAIG 2026 #18 陶仙居鱼籽炸酱面 · 老板极简对话前端引擎（纯离线 / 严格 CSP 兼容） */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__SAIG_SIMPLE_LOADED__) return;
  window.__SAIG_SIMPLE_LOADED__ = true;

  // 内联 SVG 图标（stroke 1.65 · round），替代 emoji
  const SAIG_ICONS = {
    mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M18.5 11a6.5 6.5 0 0 1-13 0M12 17.5V21"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    chart: '<path d="M4 20V11M10 20V5M16 20v-6M21 20H3"/>',
    rain: '<path d="M7 15h10a3.6 3.6 0 0 0 .5-7.15A5 5 0 0 0 7 7.5a3.75 3.75 0 0 0 0 7.5Z"/><path d="M8.5 18.5 7.5 21M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
    shield: '<path d="M12 3 5 5.8v5.4c0 4.4 3 8 7 9.8 4-1.8 7-5.4 7-9.8V5.8L12 3Z"/><path d="m9.2 12 2 2 3.8-4"/>',
    clip: '<path d="m20 11.5-7.8 7.8a5 5 0 0 1-7.1-7.1l8.1-8.1a3.3 3.3 0 0 1 4.7 4.7l-8.1 8.1a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/>',
    sparkle: '<path d="M12 3.5 13.6 8 18 9.6l-4.4 1.6L12 15.7l-1.6-4.5L6 9.6 10.4 8 12 3.5Z"/><path d="m18.5 15.5.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    alert: '<path d="M12 7v6M12 16.5h.01"/>',
    folder: '<path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4l2 2.5h8A1.5 1.5 0 0 1 20.5 9.5V17A1.5 1.5 0 0 1 19 18.5H5A1.5 1.5 0 0 1 3.5 17V7Z"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    ledger: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3"/><path d="M9 8h6M9 11.5h4"/>',
    bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z"/><path d="M9 8c0-1.3 1.1-1.7 1.1-3M13.5 8c0-1.3 1.1-1.7 1.1-3"/><path d="M8.5 20.5h7"/>',
    compass: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9h17M9 9v11"/>',
    chat: '<path d="M4.5 6.5A2 2 0 0 1 6.5 4.5h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H10l-4.5 3.5v-3.5h-1v-10Z"/>',
    eraser: '<path d="M4 16.5 13.5 7l5 5L11 19.5H6.5L4 16.5Z"/><path d="M9 11.5l5 5M11 19.5h9"/>',
    send: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    file: '<path d="M7 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V5a1.5 1.5 0 0 1 1-1.5Z"/><path d="M14 3.5V8h4.5"/>'
  };

  function svgIcon(name) {
    return `<svg class="saig-ico" viewBox="0 0 24 24" aria-hidden="true">${SAIG_ICONS[name] || SAIG_ICONS.sparkle}</svg>`;
  }

  function setIconLabel(el, iconName, label) {
    if (!el) return;
    el.innerHTML = `${svgIcon(iconName)}<span>${escapeHtml(label)}</span>`;
  }

  const PRESET_CHIPS = [
    {
      icon: 'mic',
      label: '报一笔今日收支',
      prompt: '今天卖了38碗鱼籽炸酱面、15碗热干面、20杯酸梅汤，早上进货鱼籽酱2盒156块、五花肉15斤240块'
    },
    {
      icon: 'chart',
      label: '看今日营收和利润',
      prompt: '看看今天的营业额和利润'
    },
    {
      icon: 'rain',
      label: '明日下雨怎么备料',
      prompt: '明天预计下雨，给个备料建议'
    }
  ];

  let accountsCache = [];
  let selectedAccountId = 'owner_taoxianju_main';
  let currentAccount = null;
  let attachedFile = null; // { name, size, content }
  let isBusy = false;
  let recognition = null;
  let isRecording = false;
  let wasDemoRunning = false;

  // DOM refs
  let modeBarEl;
  let simpleBtnEl;
  let proBtnEl;
  let shellEl;
  let authCardEl;
  let authAccountsEl;
  let authPinInputEl;
  let authFillHintBtnEl;
  let authSubmitBtnEl;
  let authErrorEl;
  let welcomeCardEl;
  let shopBadgeEl;
  let ownerSubEl;
  let statusPillEl;
  let switchBtnEl;
  let lockBtnEl;
  let chatFeedEl;
  let composerWrapEl;
  let composerCardEl;
  let filePillEl;
  let fileLabelEl;
  let noticeEl;
  let textareaEl;
  let fileInputEl;
  let voiceBtnEl;
  let clearBtnEl;
  let sendBtnEl;

  function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));
  }

  function fmtYuan(val) {
    return `¥${Number(val || 0).toLocaleString('zh-CN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
  }

  function fmtPct(val) {
    const n = Number(val || 0);
    const sign = n > 0 ? '+' : '';
    return `${sign}${n.toFixed(1)}%`;
  }

  function localTodayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function shiftDate(dateStr, days) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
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

  function getStoredToken() {
    try {
      return window.sessionStorage.getItem('txj_token') || '';
    } catch {
      return '';
    }
  }

  async function apiJson(url, options = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    const token = getStoredToken();
    if (token && !options.skipAuth) {
      headers.Authorization = `Bearer ${token}`;
    }
    // 相对路径：统一 ./api/... 兼容子路径反向代理（若已被网关重写为 /saig*/ 则保留）
    const rawUrl = String(url);
    const reqUrl = /^\/saig\d*\//i.test(rawUrl)
      ? rawUrl
      : rawUrl.startsWith('./')
        ? rawUrl
        : `./${rawUrl.replace(/^\/+/, '')}`;
    const resp = await fetch(reqUrl, {
      ...options,
      headers
    });
    const data = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok, data };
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

  function setMode(mode) {
    const isSimple = mode === 'simple';
    document.body.classList.toggle('saig-mode-simple', isSimple);
    if (simpleBtnEl && proBtnEl) {
      simpleBtnEl.classList.toggle('is-active', isSimple);
      proBtnEl.classList.toggle('is-active', !isSimple);
    }
    if (isSimple) {
      syncAuthState();
    }
  }

  function extractDemoDigits(hintText) {
    const match = String(hintText || '').match(/(\d{4})/);
    return match ? match[1] : '';
  }

  function renderAuthAccounts() {
    if (!authAccountsEl) return;
    if (!accountsCache.length) {
      authAccountsEl.innerHTML = '<div class="saig-section-note">正在加载门店账户列表…</div>';
      return;
    }
    authAccountsEl.innerHTML = accountsCache
      .map(
        (acct) => `
        <button type="button" class="saig-acct-btn ${acct.accountId === selectedAccountId ? 'is-selected' : ''}" data-saig-account="${escapeHtml(acct.accountId)}">
          <span class="saig-acct-name">${escapeHtml(acct.shopName)}</span>
          <span class="saig-acct-meta">店主：${escapeHtml(acct.ownerName)} · ${escapeHtml(acct.storagePath)}</span>
          <span class="saig-acct-hint">${escapeHtml(acct.demoHint || '演示账户')}</span>
        </button>
      `
      )
      .join('');

    const selected = accountsCache.find((a) => a.accountId === selectedAccountId) || accountsCache[0];
    if (selected && authFillHintBtnEl) {
      const digits = extractDemoDigits(selected.demoHint);
      authFillHintBtnEl.textContent = digits
        ? `一键填入演示口令 (${digits})`
        : '填入当前门店演示口令';
      authFillHintBtnEl.disabled = !digits;
    }
  }

  function updateAuthVisibility(account) {
    currentAccount = account || null;
    const unlocked = Boolean(currentAccount);
    if (authCardEl) authCardEl.hidden = unlocked;
    if (welcomeCardEl) welcomeCardEl.hidden = !unlocked;
    if (chatFeedEl) chatFeedEl.hidden = !unlocked;
    if (composerWrapEl) composerWrapEl.hidden = !unlocked;

    if (unlocked && currentAccount) {
      if (shopBadgeEl) {
        shopBadgeEl.textContent = `${currentAccount.shopName} · 店主 ${currentAccount.ownerName}`;
      }
      if (ownerSubEl) {
        ownerSubEl.textContent = `店主 ${currentAccount.ownerName}`;
      }
      if (statusPillEl) {
        statusPillEl.innerHTML = `${svgIcon('lock')}<span>账户隔离生效 · ${escapeHtml(currentAccount.storagePath)}</span>`;
      }
    }
  }

  async function syncAuthState() {
    try {
      if (!accountsCache.length) {
        const acctRes = await apiJson('/api/auth/accounts', { skipAuth: true });
        if (acctRes.ok && Array.isArray(acctRes.data.accounts)) {
          accountsCache = acctRes.data.accounts;
          if (accountsCache.length && !accountsCache.some((a) => a.accountId === selectedAccountId)) {
            selectedAccountId = accountsCache[0].accountId;
          }
          renderAuthAccounts();
        }
      }
    } catch {
      // ignore initial accounts fetch error
    }

    const token = getStoredToken();
    const appShell = document.getElementById('appShell');
    if (!token) {
      updateAuthVisibility(null);
      return null;
    }

    try {
      const meRes = await apiJson('/api/auth/me');
      if (meRes.ok && meRes.data.account) {
        // Ensure pro workbench is also synced if token exists
        if (appShell && appShell.hidden) {
          updateAuthVisibility(meRes.data.account);
        } else {
          updateAuthVisibility(meRes.data.account);
        }
        return meRes.data.account;
      }
    } catch {
      // ignore
    }

    updateAuthVisibility(null);
    return null;
  }

  async function waitForCondition(checkFn, timeoutMs = 4000, stepMs = 40) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const val = checkFn();
      if (val) return val;
      await sleep(stepMs);
    }
    return null;
  }

  async function handleSimpleLogin(ev) {
    if (ev) ev.preventDefault();
    if (!authPinInputEl || !authErrorEl || !authSubmitBtnEl) return;

    const pin = authPinInputEl.value.trim();
    authErrorEl.hidden = true;
    authErrorEl.textContent = '';

    if (!pin) {
      authErrorEl.textContent = '请输入 4 位店主私密口令';
      authErrorEl.hidden = false;
      return;
    }

    authSubmitBtnEl.disabled = true;
    authSubmitBtnEl.textContent = '正在校验口令…';

    try {
      // Trigger the native workbench auth form so app.js state.token & refreshAllData stay 100% in sync
      const nativeAcctBtn = document.querySelector(`#accountChoices .account-option[data-account-id="${selectedAccountId}"]`);
      if (nativeAcctBtn) {
        nativeAcctBtn.click();
      }
      const nativePinInput = document.getElementById('pinInput');
      const nativeLoginForm = document.getElementById('loginForm');
      const nativeLoginError = document.getElementById('loginError');
      const nativeAppShell = document.getElementById('appShell');

      if (nativePinInput && nativeLoginForm && nativeAppShell && nativeAppShell.hidden) {
        if (nativeLoginError) nativeLoginError.hidden = true;
        nativePinInput.value = pin;
        nativeLoginForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

        const outcome = await waitForCondition(() => {
          if (!nativeAppShell.hidden && getStoredToken()) return { ok: true };
          if (nativeLoginError && !nativeLoginError.hidden && nativeLoginError.textContent) {
            return { ok: false, error: nativeLoginError.textContent };
          }
          return null;
        }, 4500);

        if (outcome && !outcome.ok) {
          authErrorEl.textContent = outcome.error;
          authErrorEl.hidden = false;
          return;
        }
      }

      const acct = await syncAuthState();
      if (acct) {
        authPinInputEl.value = '';
      } else {
        authErrorEl.textContent = '口令校验未通过，请核对 4 位店主口令';
        authErrorEl.hidden = false;
      }
    } finally {
      authSubmitBtnEl.disabled = false;
      authSubmitBtnEl.textContent = '解锁进入记账助手';
    }
  }

  function triggerNativeLock() {
    const lockBtn = document.getElementById('lockBtn');
    if (lockBtn) {
      lockBtn.click();
    } else {
      try {
        window.sessionStorage.removeItem('txj_token');
      } catch {
        // ignore
      }
    }
    if (chatFeedEl) chatFeedEl.innerHTML = '';
    clearAttachment();
    showNotice('');
    updateAuthVisibility(null);
  }

  // Intent & Weather helpers
  function detectWeatherScenario(text) {
    const s = String(text || '');
    if (/暴雨|下雨|小雨|大雨|阵雨|阴雨|雨天|落雨|降雨/.test(s)) return 'rainy';
    if (/闷热|高温|炎热|酷暑|暴晒|大热/.test(s)) return 'hot_sunny';
    if (/降温|转阴|偏冷|阴天|寒潮|起风|冷/.test(s)) return 'cloudy_cool';
    if (/晴暖|晴天|天晴|微风|太阳/.test(s)) return 'sunny_warm';
    const activeWeatherBtn = document.querySelector('#weatherButtons .weather-btn.active');
    return activeWeatherBtn?.dataset?.weather || 'rainy';
  }

  function detectTargetDate(text) {
    const today = localTodayStr();
    const s = String(text || '');
    if (/后天/.test(s)) return shiftDate(today, 2);
    if (/周六|星期六/.test(s)) {
      const dt = new Date();
      const daysUntilSat = (6 - dt.getDay() + 7) % 7 || 7;
      return shiftDate(today, daysUntilSat);
    }
    if (/周日|星期天|星期日/.test(s)) {
      const dt = new Date();
      const daysUntilSun = (7 - dt.getDay()) % 7 || 7;
      return shiftDate(today, daysUntilSun);
    }
    return shiftDate(today, 1);
  }

  function detectIntent(text) {
    const s = String(text || '');
    const isReportAsk = /营业额|营收|收入|利润|净利|赚了多少|日报|周报|汇总|流水|账本/.test(s) &&
      !/卖了|卖出|出了|走了|进货|采购|补货|买了|进了|花了|付了|交了/.test(s);
    const isPrepAsk = /备料|备货|进多少|天气|下雨|晴天|降温|闷热/.test(s) &&
      !/卖了|卖出|出了|走了|进货|采购|补货|买了|进了|花了|付了|交了/.test(s);
    return {
      isReportAsk,
      isPrepAsk,
      preferWeekly: /周报|近7日|七天|这周|本周/.test(s)
    };
  }

  function normalizeTranscriptForParser(rawText, fileObj) {
    let combined = String(rawText || '').trim();
    if (fileObj && fileObj.content) {
      const lines = fileObj.content
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'));
      const fileText = lines.join('，');
      combined = combined ? `${combined}，${fileText}` : fileText;
    }
    return combined;
  }

  async function commitViaNativeWorkbench(transcript, dateStr) {
    const voiceInput = document.getElementById('voiceInput');
    const voiceDateInput = document.getElementById('voiceDateInput');
    const parseBtn = document.getElementById('parseBtn');
    const previewFooter = document.getElementById('previewFooter');
    const commitBtn = document.getElementById('commitBtn');
    const appShell = document.getElementById('appShell');

    if (voiceInput && parseBtn && commitBtn && appShell && !appShell.hidden) {
      if (voiceDateInput && dateStr) {
        voiceDateInput.value = dateStr;
      }
      voiceInput.value = transcript;
      parseBtn.click();

      const readyCommit = await waitForCondition(() => {
        return previewFooter && !previewFooter.hidden ? commitBtn : null;
      }, 3000);

      if (readyCommit) {
        readyCommit.click();
        await waitForCondition(() => previewFooter.hidden, 3500);
        await sleep(160);
        return true;
      }
    }
    return false;
  }

  function syncProWeatherAndReports(weatherId, targetDate, preferWeekly) {
    const weatherBtn = document.querySelector(`#weatherButtons .weather-btn[data-weather="${weatherId}"]`);
    const prepDateInput = document.getElementById('prepDateInput');
    if (prepDateInput && targetDate) {
      prepDateInput.value = targetDate;
      prepDateInput.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (weatherBtn) {
      weatherBtn.click();
    }

    const reportMode = preferWeekly ? 'weekly' : 'daily';
    const segBtn = document.querySelector(`.seg-btn[data-report-mode="${reportMode}"]`);
    if (segBtn) {
      segBtn.click();
    }
  }

  // Chat UI builders
  function appendUserBubble(displayText, fileObj) {
    const msg = document.createElement('div');
    msg.className = 'saig-msg saig-msg-user';

    const bubble = document.createElement('div');
    bubble.className = 'saig-bubble-user';

    if (fileObj) {
      const meta = document.createElement('div');
      meta.className = 'saig-bubble-meta';
      meta.innerHTML = `${svgIcon('clip')}<span>${escapeHtml(`已附带本地流水文本：${fileObj.name}`)}</span>`;
      bubble.appendChild(meta);
    }

    const body = document.createElement('div');
    body.textContent = displayText || `已投喂流水文本：${fileObj?.name || ''}`;
    bubble.appendChild(body);
    msg.appendChild(bubble);
    chatFeedEl.appendChild(msg);
    msg.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }

  function createAgentContainer() {
    const wrap = document.createElement('div');
    wrap.className = 'saig-msg saig-msg-agent';

    const stepsCard = document.createElement('div');
    stepsCard.className = 'saig-steps-card';
    stepsCard.innerHTML = `
      <div class="saig-steps-title">
        <span>${svgIcon('sparkle')}陶仙居经营小助手</span>
        <span class="saig-section-note" data-step-status>执行中…</span>
      </div>
      <div class="saig-steps-list">
        <div class="saig-step-item" data-step-idx="0">
          <span class="saig-step-dot">1</span>
          <div>
            <div class="saig-step-name">1. 店主账户校验</div>
            <div class="saig-step-detail" data-step-detail="0">校验当前专属账本令牌</div>
          </div>
        </div>
        <div class="saig-step-item" data-step-idx="1">
          <span class="saig-step-dot">2</span>
          <div>
            <div class="saig-step-name">2. 语音/文本拆解品项与金额</div>
            <div class="saig-step-detail" data-step-detail="1">等待拆解口述与意图</div>
          </div>
        </div>
        <div class="saig-step-item" data-step-idx="2">
          <span class="saig-step-dot">3</span>
          <div>
            <div class="saig-step-name">3. 记账落库与天气联动备料计算</div>
            <div class="saig-step-detail" data-step-detail="2">等待同步账本与测算</div>
          </div>
        </div>
      </div>
    `;

    wrap.appendChild(stepsCard);
    chatFeedEl.appendChild(wrap);
    wrap.scrollIntoView({ behavior: 'smooth', block: 'end' });

    const setStep = (idx, stateName, detailText) => {
      const item = stepsCard.querySelector(`[data-step-idx="${idx}"]`);
      const detail = stepsCard.querySelector(`[data-step-detail="${idx}"]`);
      if (item) {
        item.classList.remove('is-active', 'is-done', 'is-error');
        if (stateName === 'active') item.classList.add('is-active');
        if (stateName === 'done') item.classList.add('is-done');
        if (stateName === 'error') item.classList.add('is-error');
        const dot = item.querySelector('.saig-step-dot');
        if (dot) {
          if (stateName === 'done') dot.innerHTML = svgIcon('check');
          else if (stateName === 'error') dot.innerHTML = svgIcon('alert');
          else dot.textContent = String(idx + 1);
        }
      }
      if (detail && detailText) {
        detail.textContent = detailText;
      }
    };

    const setOverallStatus = (text) => {
      const el = stepsCard.querySelector('[data-step-status]');
      if (el) el.textContent = text;
    };

    return { wrap, setStep, setOverallStatus };
  }

  function renderErrorCard(wrap, title, message) {
    const card = document.createElement('div');
    card.className = 'saig-error-card';
    card.innerHTML = `<strong>${escapeHtml(title)}</strong><br/>${escapeHtml(message)}`;
    wrap.appendChild(card);
  }

  function renderResultCard(wrap, payload) {
    const {
      account,
      mode, // 'bookkeeping' | 'report' | 'prep' | 'empty'
      committedItems,
      parseSummary,
      recentLedger,
      dailyReport,
      weeklyReport,
      preferWeekly,
      prepAdvice,
      aiJudgement
    } = payload;

    const card = document.createElement('article');
    card.className = 'saig-result-card';

    const dailySum = dailyReport?.summary || {};
    const activeReport = preferWeekly && weeklyReport ? weeklyReport : dailyReport;
    const activeSum = activeReport?.summary || dailySum;
    const reportLabel = preferWeekly ? `近 7 日（${weeklyReport.startDate} ~ ${weeklyReport.endDate}）` : `今日（${dailyReport.date}）`;

    let headline = '';
    if (mode === 'bookkeeping') {
      headline = `已为您入账 ${committedItems.length} 笔流水（本次营收 ${fmtYuan(parseSummary.revenueTotal)}，采购 ${fmtYuan(parseSummary.expenseTotal)}），今日累计营业额 ${fmtYuan(dailySum.revenue)}、经营净利 ${fmtYuan(dailySum.netProfit)}`;
    } else if (mode === 'prep') {
      headline = `明日（${prepAdvice.targetDate} ${prepAdvice.targetWeekdayLabel} · ${prepAdvice.weather.label}）备料方案已算好，今日账面营业额 ${fmtYuan(dailySum.revenue)}、净利 ${fmtYuan(dailySum.netProfit)}`;
    } else if (mode === 'report') {
      headline = `${reportLabel}累计营业额 ${fmtYuan(activeSum.revenue)}，采购支出 ${fmtYuan(activeSum.expense)}，经营净利 ${fmtYuan(activeSum.netProfit)}（毛利率 ${activeSum.grossMarginPct}%）`;
    } else {
      headline = `已为您调出「${account.shortShopName}」今日经营摘要与明日天气备料参考`;
    }

    // Section 1: Bookkeeping items OR recent ledger entries
    let ledgerBlockHtml = '';
    if (committedItems.length) {
      ledgerBlockHtml = `
        <div class="saig-section-block">
          <div class="saig-section-head">
            <span class="saig-section-title">① 本次已记账明细（已写入本账户账本）</span>
            <span class="saig-section-note">共 ${committedItems.length} 笔 · 本次净入账 ${fmtYuan(parseSummary.netTotal)}</span>
          </div>
          <div class="saig-ledger-list">
            ${committedItems
              .map(
                (item) => `
              <div class="saig-ledger-row">
                <div class="saig-ledger-left">
                  <span class="saig-tag ${item.type === 'revenue' ? 'saig-tag-sage' : 'saig-tag-brick'}">${item.type === 'revenue' ? '营业收入' : '采购支出'}</span>
                  <strong>${escapeHtml(item.itemName)}</strong>
                  <span class="saig-section-note">${escapeHtml(item.channel)} · ${item.quantity} ${escapeHtml(item.unit)} × ${fmtYuan(item.unitPrice)}</span>
                </div>
                <span class="saig-ledger-right ${item.type === 'revenue' ? 'saig-amt-rev' : 'saig-amt-exp'}">
                  ${item.type === 'revenue' ? '+' : '-'}${fmtYuan(item.amount)}
                </span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `;
    } else {
      const previewRows = (recentLedger?.entries || []).slice(0, 4);
      ledgerBlockHtml = `
        <div class="saig-section-block">
          <div class="saig-section-head">
            <span class="saig-section-title">① 账户最新流水速览（${escapeHtml(account.shortShopName)}）</span>
            <span class="saig-section-note">账户共 ${recentLedger?.count || 0} 笔专属流水</span>
          </div>
          <div class="saig-ledger-list">
            ${previewRows.length
              ? previewRows
                  .map(
                    (e) => `
                <div class="saig-ledger-row">
                  <div class="saig-ledger-left">
                    <span class="saig-tag ${e.type === 'revenue' ? 'saig-tag-sage' : 'saig-tag-brick'}">${e.type === 'revenue' ? '营收' : '支出'}</span>
                    <strong>${escapeHtml(e.itemName)}</strong>
                    <span class="saig-section-note">${escapeHtml(e.date)} · ${escapeHtml(e.channel)} · ${e.quantity}${escapeHtml(e.unit)}</span>
                  </div>
                  <span class="saig-ledger-right ${e.type === 'revenue' ? 'saig-amt-rev' : 'saig-amt-exp'}">
                    ${e.type === 'revenue' ? '+' : '-'}${fmtYuan(e.amount)}
                  </span>
                </div>
              `
                  )
                  .join('')
              : '<div class="saig-section-note">暂无流水记录，可直接口述记一笔。</div>'}
          </div>
        </div>
      `;
    }

    // Section 2: Daily (or Weekly + Daily) revenue & profit summary
    const dineShare = activeSum.revenue > 0 ? (100 - Number(activeSum.takeawaySharePct || 0)).toFixed(1) : '0.0';
    const compareWord = preferWeekly ? '环比上周' : '环比昨日';
    const summaryBlockHtml = `
      <div class="saig-section-block">
        <div class="saig-section-head">
          <span class="saig-section-title">② ${preferWeekly ? '近 7 日营收与利润摘要' : '今日营收与利润摘要'}</span>
          <span class="saig-section-note">${escapeHtml(reportLabel)} · 堂食 ${dineShare}% / 外卖 ${activeSum.takeawaySharePct || 0}%</span>
        </div>
        <div class="saig-kpi-grid">
          <div class="saig-kpi-cell">
            <span class="saig-kpi-cell-label">营业收入</span>
            <strong class="saig-kpi-cell-val">${fmtYuan(activeSum.revenue)}</strong>
            <div class="saig-kpi-cell-sub">${compareWord} ${fmtPct(activeSum.revenueChangePct)}</div>
          </div>
          <div class="saig-kpi-cell">
            <span class="saig-kpi-cell-label">采购与支出</span>
            <strong class="saig-kpi-cell-val is-brick">${fmtYuan(activeSum.expense)}</strong>
            <div class="saig-kpi-cell-sub">${activeSum.expenseEntryCount || 0} 笔采购支出</div>
          </div>
          <div class="saig-kpi-cell">
            <span class="saig-kpi-cell-label">经营净利</span>
            <strong class="saig-kpi-cell-val is-sage">${fmtYuan(activeSum.netProfit)}</strong>
            <div class="saig-kpi-cell-sub">毛利率 ${activeSum.grossMarginPct || 0}%</div>
          </div>
          <div class="saig-kpi-cell">
            <span class="saig-kpi-cell-label">面食销量</span>
            <strong class="saig-kpi-cell-val">${activeSum.noodleBowls || 0} 碗</strong>
            <div class="saig-kpi-cell-sub">客单均价 ${fmtYuan(activeSum.avgOrderValue)}</div>
          </div>
        </div>
      </div>
    `;

    // Section 3: Tomorrow weather-linked prep advice
    const topRecs = (prepAdvice?.recommendations || []).slice(0, 4);
    const prepBlockHtml = prepAdvice
      ? `
      <div class="saig-section-block">
        <div class="saig-section-head">
          <span class="saig-section-title">③ 明日天气联动备料建议（${escapeHtml(prepAdvice.weather.label)} · ${escapeHtml(prepAdvice.weather.tempRange)}）</span>
          <span class="saig-section-note">${escapeHtml(prepAdvice.targetDate)} (${escapeHtml(prepAdvice.targetWeekdayLabel)}) · 堂食 ×${prepAdvice.factors.weatherDineInFactor} / 外卖 ×${prepAdvice.factors.weatherTakeawayFactor}</span>
        </div>
        <div class="saig-prep-headline">${escapeHtml(prepAdvice.headline)}</div>
        <div class="saig-prep-grid">
          ${topRecs
            .map(
              (r) => `
            <div class="saig-prep-item">
              <div class="saig-prep-top">
                <span class="saig-prep-name">${escapeHtml(r.name)}</span>
                <span class="saig-tag ${r.deltaVsWeekdayPct >= 5 ? 'saig-tag-ochre' : 'saig-tag-sage'}">较平日 ${fmtPct(r.deltaVsWeekdayPct)}</span>
              </div>
              <div class="saig-prep-qty">${r.recommendedQty} ${escapeHtml(r.unit)}</div>
              <div class="saig-prep-meta">${escapeHtml(r.purchaseHint)} · 置信区间 ${escapeHtml(r.confidenceInterval?.label || '')}</div>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `
      : '';

    const judgeBlockHtml = aiJudgement
      ? (() => {
          const dec = aiJudgement.final_decision || aiJudgement.decision || 'LEDGER_APPROVED';
          const tagCls = dec === 'ANOMALY_ALERT' || dec === 'REDLINE_BLOCKED'
            ? 'saig-tag-brick'
            : dec === 'PREP_ADJUST_RECOMMENDED'
              ? 'saig-tag-ochre'
              : 'saig-tag-sage';
          const friendlyTag = {
            LEDGER_APPROVED: '账目核验通过',
            PREP_ADJUST_RECOMMENDED: '建议联动调备料',
            ANOMALY_ALERT: '单价/损耗异常提醒',
            REDLINE_BLOCKED: '已拦截敏感或违规内容'
          }[dec] || '智能核验完成';
          const conf = `${Math.round(Number(aiJudgement.confidence || 0) * 100)}%`;
          const src = (aiJudgement.model_source && aiJudgement.model_source !== 'local-reasoning-engine') ? '门店云端智能核验' : '门店本地智能核验';
          return `
            <div class="saig-section-block">
              <div class="saig-section-head">
                <span class="saig-section-title">智能记账核验与单价提醒</span>
                <span class="saig-section-note">${escapeHtml(src)} · 置信 ${conf}</span>
              </div>
              <div class="saig-result-badges">
                <span class="saig-tag ${tagCls}">${escapeHtml(friendlyTag)}</span>
              </div>
              <div class="saig-section-note">${escapeHtml(aiJudgement.reasoning || '')}</div>
            </div>
          `;
        })()
      : '';

    const primaryTab = mode === 'prep' ? 'prep' : 'reports';

    card.innerHTML = `
      <div class="saig-result-head">
        <div>
          <div class="saig-result-badges">
            <span class="saig-tag saig-tag-sage">${svgIcon('check')}账目已隔离存储</span>
            <span class="saig-tag">${escapeHtml(account.shortShopName)} · ${escapeHtml(account.ownerName)}</span>
            <span class="saig-tag saig-tag-ochre">${escapeHtml(prepAdvice?.weather?.label || '天气联动测算')}</span>
          </div>
          <h3 class="saig-result-title">${escapeHtml(headline)}</h3>
          <div class="saig-result-meta">
            <span>${svgIcon('folder')}${escapeHtml(account.storagePath)}</span>
            <span>${svgIcon('clock')}统计日期 ${escapeHtml(dailyReport?.date || localTodayStr())}</span>
          </div>
        </div>
      </div>

      ${judgeBlockHtml}
      ${ledgerBlockHtml}
      ${summaryBlockHtml}
      ${prepBlockHtml}

      <div class="saig-result-footer">
        <div class="saig-footer-links">
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="voice">${svgIcon('ledger')}流水明细</button>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="prep">${svgIcon('bowl')}天气备料</button>
          <button type="button" class="saig-btn saig-btn-sm" data-open-pro="security">${svgIcon('lock')}账户安全锁</button>
        </div>
        <button type="button" class="saig-btn saig-btn-indigo" data-open-pro="${escapeHtml(primaryTab)}">展开完整账本与周报工作台${svgIcon('arrowRight')}</button>
      </div>
    `;

    wrap.appendChild(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  async function handleBossSubmit(rawText, fileObj) {
    if (isBusy) return;
    const text = String(rawText || '').trim();
    const combinedTranscript = normalizeTranscriptForParser(text, fileObj);
    if (!combinedTranscript) {
      showNotice('请输入经营口述，或点击上方快捷场景芯片 / 拖入 .txt 流水文件。');
      return;
    }

    isBusy = true;
    sendBtnEl.disabled = true;
    showNotice('');

    appendUserBubble(text || '（导入本地流水文本记账）', fileObj);
    const { wrap, setStep, setOverallStatus } = createAgentContainer();

    try {
      // Step 1: Verify owner account
      setStep(0, 'active', '正在核验店主口令与本地账本作用域…');
      const meRes = await apiJson('/api/auth/me');
      if (!meRes.ok || !meRes.data.account) {
        setStep(0, 'error', '登录状态已失效，请先重新解锁门店账本');
        setOverallStatus('需要重新解锁');
        updateAuthVisibility(null);
        renderErrorCard(wrap, '店主账户未解锁', '账目数据仅存于店主本人账户，请先输入 4 位口令解锁后再操作。');
        return;
      }
      const account = meRes.data.account;
      setStep(0, 'done', `已校验：${account.ownerName} · ${account.shortShopName}`);

      // Step 2: Parse voice/text items & intent
      setStep(1, 'active', '正在拆解菜品销量、采购原料与经营意图…');
      const intent = detectIntent(combinedTranscript);
      const today = localTodayStr();
      const targetWeather = detectWeatherScenario(combinedTranscript);
      const targetDate = detectTargetDate(combinedTranscript);

      let parsedItems = [];
      let parseSummary = { revenueTotal: 0, expenseTotal: 0, netTotal: 0, itemCount: 0 };

      // Run AI judgement early so PII/fabrication redlines block ledger commit cleanly
      const judgeRes = await apiJson('./api/ai/judge', {
        method: 'POST',
        body: JSON.stringify({
          transcript: combinedTranscript,
          date: today,
          weather: targetWeather,
          targetDate
        })
      });
      const aiJudgement = judgeRes.ok && judgeRes.data?.ok ? judgeRes.data : null;

      if (aiJudgement && aiJudgement.decision === 'REDLINE_BLOCKED') {
        setStep(1, 'error', '触发 AI 红线拦截');
        setStep(2, 'error', '已阻止写入且敏感原文不落盘');
        setOverallStatus('红线拦截');
        renderErrorCard(wrap, aiJudgement.verdict_label || '触发红线拦截', aiJudgement.reasoning || '包含敏感或虚构内容，已拦截。');
        return;
      }

      if (!intent.isReportAsk && !intent.isPrepAsk) {
        const parseRes = await apiJson('/api/voice/parse', {
          method: 'POST',
          body: JSON.stringify({ transcript: combinedTranscript, date: today })
        });

        if (parseRes.status === 422) {
          setStep(1, 'error', '触发合规红线拦截');
          setStep(2, 'error', '已中止写入并记录安全审计');
          setOverallStatus('合规拦截');
          const refreshAuditBtn = document.getElementById('refreshAuditBtn');
          if (refreshAuditBtn) refreshAuditBtn.click();
          renderErrorCard(wrap, '触发合规红线拦截 (HTTP 422)', parseRes.data.error || '包含禁止使用的词汇，已拦截。');
          return;
        }

        if (parseRes.ok && Array.isArray(parseRes.data.items)) {
          parsedItems = parseRes.data.items;
          parseSummary = parseRes.data.summary || parseSummary;
        }
      }

      if (parsedItems.length > 0) {
        setStep(1, 'done', `拆解出 ${parsedItems.length} 项（营收 ${fmtYuan(parseSummary.revenueTotal)} / 采购 ${fmtYuan(parseSummary.expenseTotal)}）`);
      } else if (intent.isPrepAsk) {
        setStep(1, 'done', `识别为明日天气备料测算（${targetDate}）`);
      } else if (intent.isReportAsk) {
        setStep(1, 'done', intent.preferWeekly ? '识别为近 7 日周报查询' : '识别为今日经营日报查询');
      } else {
        setStep(1, 'done', '未检测到具体品项金额，转为经营概览查询');
      }

      // Step 3: Commit ledger entries & fetch daily report + weather prep advice
      setStep(2, 'active', parsedItems.length ? '正在写入本账户账本并联动测算明日备料…' : '正在计算最新账面营收与明日天气备料…');

      let committedItems = [];
      if (parsedItems.length > 0) {
        const synced = await commitViaNativeWorkbench(combinedTranscript, today);
        if (synced) {
          committedItems = parsedItems;
        } else {
          // Fallback direct API commit if native shell is unavailable
          const commitRes = await apiJson('/api/voice/commit', {
            method: 'POST',
            body: JSON.stringify({
              transcript: combinedTranscript,
              items: parsedItems.map((item) => ({ ...item, date: today }))
            })
          });
          if (!commitRes.ok) {
            throw new Error(commitRes.data.error || '写入账户账本失败');
          }
          committedItems = commitRes.data.entries || parsedItems;
        }
      }

      syncProWeatherAndReports(targetWeather, targetDate, intent.preferWeekly);

      const [dailyRes, weeklyRes, prepRes, ledgerRes] = await Promise.all([
        apiJson(`/api/reports/daily?date=${encodeURIComponent(today)}`),
        apiJson(`/api/reports/weekly?endDate=${encodeURIComponent(today)}`),
        apiJson(`/api/prep-advice?weather=${encodeURIComponent(targetWeather)}&targetDate=${encodeURIComponent(targetDate)}`),
        apiJson('/api/ledger?limit=8')
      ]);

      if (!dailyRes.ok || !prepRes.ok) {
        throw new Error(dailyRes.data.error || prepRes.data.error || '读取经营报表与备料建议失败');
      }

      setStep(2, 'done', committedItems.length ? '已落库并同步刷新工作台与备料方案' : '已同步计算今日经营与明日备料');
      setOverallStatus('已完成');

      const resultMode = committedItems.length
        ? 'bookkeeping'
        : intent.isPrepAsk
          ? 'prep'
          : intent.isReportAsk
            ? 'report'
            : 'empty';

      renderResultCard(wrap, {
        account,
        mode: resultMode,
        committedItems,
        parseSummary,
        recentLedger: ledgerRes.ok ? ledgerRes.data : null,
        dailyReport: dailyRes.data,
        weeklyReport: weeklyRes.ok ? weeklyRes.data : null,
        preferWeekly: intent.preferWeekly,
        prepAdvice: prepRes.data,
        aiJudgement
      });
    } catch (err) {
      setStep(2, 'error', err.message || '处理异常');
      setOverallStatus('处理中断');
      renderErrorCard(wrap, '处理未完成', err.message || '请稍后重试或切换至专业过程工作台查看。');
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
    const okExt = /\.(txt|md|markdown|csv|text)$/i.test(file.name) || (file.type && file.type.startsWith('text/'));
    if (!okExt) {
      showNotice('请拖入或选择 .txt / .md 纯文本流水记录（纯本地解析，不上传外网）。');
      return;
    }
    if (file.size > 256 * 1024) {
      showNotice('流水文本请控制在 256KB 以内。');
      return;
    }
    const content = await file.text();
    attachedFile = { name: file.name, size: file.size, content };
    if (fileLabelEl && filePillEl) {
      fileLabelEl.textContent = `${file.name}（${Math.max(1, Math.round(file.size / 1024))} KB）`;
      filePillEl.hidden = false;
    }
    showNotice(`已载入本地流水文件「${file.name}」，点击右侧发送即可自动拆解记账并计算备料。`);
  }

  function toggleVoiceInput() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      showNotice('当前浏览器暂不支持 Web Speech 语音输入，您可以直接打字或拖入 .txt 流水文本。');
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
      setIconLabel(voiceBtnEl, 'stop', '停止语音');
      showNotice('正在聆听中文语音…请口述今天卖了什么、进货花了多少。');

      recognition.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        textareaEl.value = `${baseText}${transcript}`.trim();
      };

      recognition.onerror = (event) => {
        const msg = event?.error === 'not-allowed'
          ? '麦克风权限未授权，请改用文字输入或拖入 .txt 流水文本。'
          : '语音识别未成功（当前离线或设备限制），可直接打字或点上方快捷芯片。';
        showNotice(msg);
      };

      recognition.onend = () => {
        isRecording = false;
        voiceBtnEl.classList.remove('is-recording');
        setIconLabel(voiceBtnEl, 'mic', '语音记账');
      };

      recognition.start();
    } catch {
      isRecording = false;
      voiceBtnEl.classList.remove('is-recording');
      setIconLabel(voiceBtnEl, 'mic', '语音记账');
      showNotice('当前环境无法启动语音识别，请直接输入文字或拖入 .txt 流水文本。');
    }
  }

  function jumpToProWorkbench(tabName) {
    setMode('pro');
    const targetTab = tabName || 'reports';
    const tabBtn = document.querySelector(`.nav-tab[data-tab="${targetTab}"]`);
    if (tabBtn) tabBtn.click();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function buildUI() {
    // 1. Top mode switch capsule
    modeBarEl = document.createElement('div');
    modeBarEl.className = 'saig-mode-bar';
    modeBarEl.setAttribute('role', 'navigation');
    modeBarEl.setAttribute('aria-label', '双视图模式切换');

    proBtnEl = document.createElement('button');
    proBtnEl.type = 'button';
    proBtnEl.className = 'saig-mode-btn';
    proBtnEl.dataset.mode = 'pro';
    setIconLabel(proBtnEl, 'compass', '店主门店工作台');

    simpleBtnEl = document.createElement('button');
    simpleBtnEl.type = 'button';
    simpleBtnEl.className = 'saig-mode-btn';
    simpleBtnEl.dataset.mode = 'simple';
    setIconLabel(simpleBtnEl, 'chat', '极简记账对话');

    modeBarEl.append(proBtnEl, simpleBtnEl);
    document.body.appendChild(modeBarEl);

    // 2. Simple conversation shell
    shellEl = document.createElement('section');
    shellEl.className = 'saig-simple-shell';
    shellEl.setAttribute('aria-label', '老板极简对话界面');

    const stage = document.createElement('div');
    stage.className = 'saig-simple-stage';

    // 2A. Auth Gate Card (shown when owner has not unlocked their vault)
    authCardEl = document.createElement('div');
    authCardEl.className = 'saig-auth-card';
    authCardEl.innerHTML = `
      <div class="saig-welcome-head">
        <div class="saig-welcome-brand">
          <img class="saig-brand-seal codex-brand-icon" src="./img/brand-logo.png" alt="">
          <div>
            <div class="saig-welcome-eyebrow">TAOXIANJU · 门店私密账本</div>
            <h1 class="saig-welcome-title">陶仙居鱼籽炸酱面</h1>
            <p class="saig-welcome-sub">模拟演示流水 · 账目按店主账户本机隔离存储</p>
          </div>
        </div>
      </div>
      <div class="saig-auth-accounts" id="saigAuthAccounts"></div>
      <form class="saig-pin-panel" id="saigSimpleLoginForm">
        <input type="password" inputmode="numeric" maxlength="8" autocomplete="current-password" class="saig-pin-input" id="saigSimplePinInput" placeholder="4 位口令" aria-label="店主私密口令" />
        <button type="button" class="saig-btn" id="saigFillDemoPinBtn">一键填入演示口令</button>
        <button type="submit" class="saig-btn saig-btn-primary" id="saigSimpleLoginBtn">解锁进入记账助手</button>
      </form>
      <p class="saig-auth-error" id="saigSimpleAuthError" hidden></p>
    `;

    // 2B. Welcome & Quick Chips Card (shown after owner unlocks)
    welcomeCardEl = document.createElement('div');
    welcomeCardEl.className = 'saig-welcome-card';
    welcomeCardEl.hidden = true;
    welcomeCardEl.innerHTML = `
      <div class="saig-welcome-head">
        <div class="saig-welcome-brand">
          <img class="saig-brand-seal codex-brand-icon" src="./img/brand-logo.png" alt="">
          <div>
            <div class="saig-welcome-eyebrow" id="saigSimpleShopBadge">陶仙居鱼籽炸酱面 · 经营小助手</div>
            <h1 class="saig-welcome-title">说一句话记完今天流水，顺手看利润和明日备料</h1>
            <p class="saig-welcome-sub" id="saigSimpleOwnerSub">支持直接口述收支、查询今日营收利润、天气联动备料，也可拖入 .txt 流水记录。</p>
          </div>
        </div>
        <div class="saig-account-actions">
          <button type="button" class="saig-btn saig-btn-sm" id="saigSwitchAcctBtn">切换门店</button>
          <button type="button" class="saig-btn saig-btn-sm" id="saigLockVaultBtn">锁定账本</button>
        </div>
      </div>
      <div class="saig-quick-row">
        <div class="saig-quick-label">常用口述</div>
        <div class="saig-chips">
          ${PRESET_CHIPS.map((c, idx) => `<button type="button" class="saig-chip" data-chip-idx="${idx}">${svgIcon(c.icon)}${escapeHtml(c.label)}</button>`).join('')}
        </div>
      </div>
      <div class="saig-status-strip">
        <span class="saig-status-pill" id="saigSimpleStatusPill">${svgIcon('lock')}<span>账户隔离生效</span></span>
        <span class="saig-status-pill saig-status-pill-red">${svgIcon('shield')}<span>红线守护 · 账目仅存店主本人账户</span></span>
      </div>
    `;

    // 2C. Chat Feed
    chatFeedEl = document.createElement('div');
    chatFeedEl.className = 'saig-chat-feed';
    chatFeedEl.setAttribute('aria-live', 'polite');
    chatFeedEl.hidden = true;

    // 2D. Composer
    composerWrapEl = document.createElement('div');
    composerWrapEl.className = 'saig-composer-wrap';
    composerWrapEl.hidden = true;

    composerCardEl = document.createElement('div');
    composerCardEl.className = 'saig-composer-card';

    const dropHint = document.createElement('div');
    dropHint.className = 'saig-drop-hint';
    dropHint.textContent = '松开鼠标即可导入本地 .txt 流水记录（纯本地解析）';

    filePillEl = document.createElement('div');
    filePillEl.className = 'saig-file-pill';
    filePillEl.hidden = true;
    fileLabelEl = document.createElement('span');
    const fileRemoveBtn = document.createElement('button');
    fileRemoveBtn.type = 'button';
    fileRemoveBtn.className = 'saig-file-remove';
    fileRemoveBtn.setAttribute('aria-label', '移除已选流水文件');
    fileRemoveBtn.textContent = '×';
    filePillEl.append(fileLabelEl, fileRemoveBtn);

    noticeEl = document.createElement('div');
    noticeEl.className = 'saig-composer-notice';
    noticeEl.hidden = true;

    textareaEl = document.createElement('textarea');
    textareaEl.className = 'saig-textarea';
    textareaEl.rows = 2;
    textareaEl.placeholder = '比如：今天卖了38碗鱼籽炸酱面、15碗热干面，早上进货五花肉花了240块（Enter 发送，Shift+Enter 换行）';

    fileInputEl = document.createElement('input');
    fileInputEl.type = 'file';
    fileInputEl.accept = '.txt,.md,.markdown,.csv,.text,text/plain';
    fileInputEl.hidden = true;

    const actionsRow = document.createElement('div');
    actionsRow.className = 'saig-composer-actions';

    const toolsGroup = document.createElement('div');
    toolsGroup.className = 'saig-composer-tools';

    const fileBtn = document.createElement('button');
    fileBtn.type = 'button';
    fileBtn.className = 'saig-btn saig-btn-sm';
    setIconLabel(fileBtn, 'clip', '导入 .txt 流水');

    voiceBtnEl = document.createElement('button');
    voiceBtnEl.type = 'button';
    voiceBtnEl.className = 'saig-btn saig-btn-sm saig-btn-voice';
    setIconLabel(voiceBtnEl, 'mic', '语音记账');

    clearBtnEl = document.createElement('button');
    clearBtnEl.type = 'button';
    clearBtnEl.className = 'saig-btn saig-btn-sm';
    setIconLabel(clearBtnEl, 'eraser', '清空对话');

    toolsGroup.append(fileBtn, voiceBtnEl, clearBtnEl);

    sendBtnEl = document.createElement('button');
    sendBtnEl.type = 'button';
    sendBtnEl.className = 'saig-btn saig-btn-primary';
    setIconLabel(sendBtnEl, 'send', '发送并记账测算');

    actionsRow.append(toolsGroup, sendBtnEl);
    composerCardEl.append(dropHint, filePillEl, noticeEl, textareaEl, fileInputEl, actionsRow);
    composerWrapEl.appendChild(composerCardEl);

    stage.append(authCardEl, welcomeCardEl, chatFeedEl, composerWrapEl);
    shellEl.appendChild(stage);
    document.body.appendChild(shellEl);

    // Grab inner refs
    authAccountsEl = document.getElementById('saigAuthAccounts');
    authPinInputEl = document.getElementById('saigSimplePinInput');
    authFillHintBtnEl = document.getElementById('saigFillDemoPinBtn');
    authSubmitBtnEl = document.getElementById('saigSimpleLoginBtn');
    authErrorEl = document.getElementById('saigSimpleAuthError');
    shopBadgeEl = document.getElementById('saigSimpleShopBadge');
    ownerSubEl = document.getElementById('saigSimpleOwnerSub');
    statusPillEl = document.getElementById('saigSimpleStatusPill');
    switchBtnEl = document.getElementById('saigSwitchAcctBtn');
    lockBtnEl = document.getElementById('saigLockVaultBtn');

    // Event bindings (strictly addEventListener, zero inline handlers)
    simpleBtnEl.addEventListener('click', () => setMode('simple'));
    proBtnEl.addEventListener('click', () => setMode('pro'));

    authAccountsEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-saig-account]');
      if (!btn) return;
      selectedAccountId = btn.dataset.saigAccount;
      renderAuthAccounts();
      if (authPinInputEl) authPinInputEl.focus();
    });

    authFillHintBtnEl.addEventListener('click', () => {
      const acct = accountsCache.find((a) => a.accountId === selectedAccountId) || accountsCache[0];
      const digits = extractDemoDigits(acct?.demoHint);
      if (digits && authPinInputEl) {
        authPinInputEl.value = digits;
        authErrorEl.hidden = true;
        authPinInputEl.focus();
      }
    });

    document.getElementById('saigSimpleLoginForm').addEventListener('submit', handleSimpleLogin);
    switchBtnEl.addEventListener('click', triggerNativeLock);
    lockBtnEl.addEventListener('click', triggerNativeLock);

    welcomeCardEl.addEventListener('click', (e) => {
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
        showNotice('请输入经营口述，或点击上方快捷场景芯片 / 拖入 .txt 流水文件。');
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

    // Drag & drop support for .txt ledger files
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

    // Result card button delegation
    chatFeedEl.addEventListener('click', (e) => {
      const proBtn = e.target.closest('[data-open-pro]');
      if (proBtn) {
        jumpToProWorkbench(proBtn.dataset.openPro);
      }
    });
  }

  function startWatchers() {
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

    // Watch demo bar & native authGate/appShell hidden changes
    const observer = new MutationObserver(() => {
      syncDemo();
      if (document.body.classList.contains('saig-mode-simple')) {
        const appShell = document.getElementById('appShell');
        const hasToken = Boolean(getStoredToken());
        if (appShell && !appShell.hidden && hasToken && !currentAccount) {
          syncAuthState();
        } else if (appShell && appShell.hidden && !hasToken && currentAccount) {
          updateAuthVisibility(null);
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden']
    });

    setInterval(syncDemo, 320);
  }

  function hasSimpleExplicitParam() {
    const combined = `${window.location.search || ''}&${window.location.hash || ''}`;
    return /(?:[?&#]|^)(?:mode=simple|simple=1)/i.test(combined);
  }

  function isPrepSheetView() {
    try {
      return new URLSearchParams(window.location.search || '').get('view') === 'prep-sheet';
    } catch {
      return false;
    }
  }

  function init() {
    if (isPrepSheetView()) {
      setMode('pro');
      return;
    }
    buildUI();
    if (hasSimpleExplicitParam() && !hasProOverrideParam() && !isDemoActiveNow()) {
      setMode('simple');
    } else {
      setMode('pro');
    }
    syncAuthState();
    startWatchers();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
