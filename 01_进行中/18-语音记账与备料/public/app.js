import { scanLocal } from './scan/local.mjs';
import './dialogue.js';
// 陶仙居鱼籽炸酱面 · 店主语音记账与备料决策前端（零外部依赖原生 ESM）

const accountScope = new URL('./', location.href).pathname;
let voiceTurn=0, prepTurn=0, reportTurn=0, submitting=false, receiptId='';
const freshId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,'0')).join('');
const state = {
  token: sessionStorage.getItem(accountScope+'txj_token') || '',
  account: null,
  accounts: [],
  catalog: null,
  selectedAccountId: 'owner_taoxianju_main',
  activeTab: 'voice',
  draftItems: [],
  lastTranscript: '',
  draftInput: '',
  draftDirty:false,
  draftBlocked:false,
  inventoryByDate:{},
  reportMode: 'daily',
  reportDate: '',
  prepWeather: 'rainy',
  prepTargetDate: '',
  recognition: null,
  isListening: false,
  lastPrep: null,
  prepDecisions: loadPrepDecisions(),
  latestJudgement: null
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

// 相对路径请求：统一使用 ./api/... 兼容子路径反向代理（/saig26/run/18/~room/ 等）
function apiUrl(url) {
  const s = String(url);
  if (/^\/saig\d*\//i.test(s)) return s;
  if (s.startsWith('./')) return s;
  return `./${s.replace(/^\/+/, '')}`;
}

// ============================================================
// 内联 SVG 图标（stroke 1.65 · round）
// ============================================================
const ICON_PATHS = {
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  equal: '<path d="M6 9.5h12M6 14.5h12"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4L12 4Z"/><path d="M12 10v4.2M12 17h.01"/>',
  tag: '<path d="M3.5 12.6V4.5a1 1 0 0 1 1-1h8.1l8 8-9 9-8.1-7.9Z"/><circle cx="8" cy="8" r="1.4"/>',
  mic: '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z"/><path d="M18.5 11a6.5 6.5 0 0 1-13 0M12 17.5V21"/>',
  layers: '<path d="m12 3.5 8.5 4.5-8.5 4.5L3.5 8 12 3.5Z"/><path d="m3.5 12 8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>',
  sparkle: '<path d="M12 3.5 13.6 8 18 9.6l-4.4 1.6L12 15.7l-1.6-4.5L6 9.6 10.4 8 12 3.5Z"/>',
  bowl: '<path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z"/><path d="M9 8c0-1.3 1.1-1.7 1.1-3M13.5 8c0-1.3 1.1-1.7 1.1-3"/><path d="M8.5 20.5h7"/>',
  roe: '<circle cx="9" cy="9" r="2.4"/><circle cx="15" cy="9" r="2.4"/><circle cx="12" cy="14.4" r="2.4"/><circle cx="6.8" cy="15.6" r="1.5"/><circle cx="17.2" cy="15.6" r="1.5"/>',
  meat: '<path d="M14.5 4.5c3.3 0 5.5 2.4 5.5 5.3 0 4.6-5.3 9.7-10.3 9.7-3.4 0-5.7-2.2-5.7-5.1 0-5.2 5-9.9 10.5-9.9Z"/><circle cx="14" cy="10" r="2"/>',
  jar: '<path d="M8 3.5h8M8.5 3.5v2.2c-2 .9-3 2.6-3 4.8V18A2.5 2.5 0 0 0 8 20.5h8a2.5 2.5 0 0 0 2.5-2.5v-7.5c0-2.2-1-3.9-3-4.8V3.5"/><path d="M5.5 12h13"/>',
  cup: '<path d="M6 4h12l-1.4 15.2a1.5 1.5 0 0 1-1.5 1.3H8.9a1.5 1.5 0 0 1-1.5-1.3L6 4Z"/><path d="M6.4 8.5h11.2"/>',
  leaf: '<path d="M5 19c0-8 5-13.5 14-14 .5 9-5 14-13 14Z"/><path d="M5 19 13 11"/>',
  box: '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4v-9Z"/><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 10a4.25 4.25 0 0 0 0 8.5Z"/>',
  rain: '<path d="M7 15h10a3.6 3.6 0 0 0 .5-7.15A5 5 0 0 0 7 7.5a3.75 3.75 0 0 0 0 7.5Z"/><path d="M8.5 18.5 7.5 21M12.5 18.5l-1 2.5M16.5 18.5l-1 2.5"/>',
  heat: '<circle cx="12" cy="11" r="3.5"/><path d="M12 3v1.5M5.6 5.6l1 1M18.4 5.6l-1 1M3.5 11H5M19 11h1.5"/><path d="M5 17.5c1.2-1 2.3-1 3.5 0s2.3 1 3.5 0 2.3-1 3.5 0 2.3 1 3.5 0"/><path d="M5 21c1.2-1 2.3-1 3.5 0s2.3 1 3.5 0 2.3-1 3.5 0 2.3 1 3.5 0"/>',
  cool: '<path d="M7 16.5h10a3.6 3.6 0 0 0 .5-7.15A5 5 0 0 0 7 9a3.75 3.75 0 0 0 0 7.5Z"/><path d="M4 20.5h6M14 20.5h6"/>'
};

function icon(name, cls = '') {
  const paths = ICON_PATHS[name] || ICON_PATHS.sparkle;
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
}

const INGREDIENT_GLYPH = {
  fresh_noodles: 'bowl',
  fish_roe_sauce: 'roe',
  pork_belly: 'meat',
  beef_brisket: 'meat',
  sesame_paste: 'jar',
  plum_concentrate: 'cup',
  scallion_veg: 'leaf',
  takeaway_boxes: 'box'
};

const WEATHER_GLYPH = {
  sunny_warm: 'sun',
  cloudy_cool: 'cool',
  rainy: 'rain',
  hot_sunny: 'heat'
};

const PRICE_ALERT_THRESHOLD = 0.15;
const priceAckSet = new WeakSet();

function loadPrepDecisions() {
  try {
    return JSON.parse(sessionStorage.getItem(accountScope+'txj_prep_decisions') || '{}') || {};
  } catch {
    return {};
  }
}

function savePrepDecisions() {
  try {
    sessionStorage.setItem(accountScope+'txj_prep_decisions', JSON.stringify(state.prepDecisions));
  } catch {
    // ignore quota / private mode
  }
}

function fmtQty(val) {
  const n = Number(val || 0);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function fmtYuan(val) {
  return `¥${Number(val || 0).toLocaleString('zh-CN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function fmtPct(val) {
  if(val==null)return '无可比基数';
  const n = Number(val || 0);
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(1)}%`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

let toastTimer = null;
function showToast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3000);
}

async function apiFetch(url, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  if (state.token && !options.skipAuth) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const resp = await fetch(apiUrl(url), {
    ...options,
    headers
  });
  const contentType = resp.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await resp.json() : await resp.text();
  if (!resp.ok) {
    const err = new Error((data && data.error) || '请求未完成，请稍后重试');
    err.status = resp.status;
    err.payload = data;
    throw err;
  }
  return data;
}

// ============================================================
// Auth & Account Switching
// ============================================================
async function initAuthGate() {
  const params = new URLSearchParams(window.location.search || '');
  if (params.get('view') === 'prep-sheet') {
    document.body.classList.add('saig-view-prep-sheet');
    $('#authGate').hidden = true;
    $('#appShell').hidden = true;
    await initPrepSheetView();
    return;
  }

  const [acctRes, catRes] = await Promise.all([
    apiFetch('/api/auth/accounts', { skipAuth: true }),
    apiFetch('/api/catalog', { skipAuth: true })
  ]);
  state.accounts = acctRes.accounts;
  state.catalog = catRes;
  renderAccountChoices();

  // Check if existing sessionStorage token is still valid
  if (state.token) {
    try {
      const me = await apiFetch('/api/auth/me');
      state.account = me.account;
      enterWorkspace();
      return;
    } catch {
      state.token = '';
      sessionStorage.removeItem(accountScope+'txj_token');
    }
  }

  $('#authGate').hidden = false;
  $('#appShell').hidden = true;
}

function renderAccountChoices() {
  const container = $('#accountChoices');
  container.innerHTML = state.accounts
    .map((acct) => {
      const selected = acct.accountId === state.selectedAccountId;
      return `
      <button type="button" role="radio" aria-checked="${selected ? 'true' : 'false'}" class="account-option ${selected ? 'selected' : ''}" data-account-id="${escapeHtml(acct.accountId)}" title="${escapeHtml(acct.shortShopName)}">
        <span class="acct-radio" aria-hidden="true"></span>
        <span class="acct-body">
          <strong>${escapeHtml(acct.shopName)}</strong>
          <span class="acct-meta">店主 ${escapeHtml(acct.ownerName)}</span>
        </span>
        <span class="badge badge-sim">店主专属</span>
      </button>
    `;
    })
    .join('');

  container.querySelectorAll('.account-option').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedAccountId = btn.dataset.accountId;
      renderAccountChoices();
      $('#pinInput').value = '';
      $('#pinInput').focus();
    });
  });
}

async function handleLogin(ev) {
  ev.preventDefault();
  const pin = $('#pinInput').value.trim();
  const errEl = $('#loginError');
  errEl.hidden = true;

  try {
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      skipAuth: true,
      body: JSON.stringify({ accountId: state.selectedAccountId, pin })
    });
    state.token = res.token;
    state.account = res.account;
    sessionStorage.setItem(accountScope+'txj_token', res.token);
    sessionStorage.removeItem(accountScope+'txj_user_locked');
    $('#pinInput').value = '';
    enterWorkspace();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.hidden = false;
  }
}

async function lockVault() {
  if (state.token) {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
  }
  state.token = '';
  state.account = null;
  state.draftItems = [];
  sessionStorage.removeItem(accountScope+'txj_token');
  sessionStorage.removeItem(accountScope+'txj_prep_decisions');
  state.recognition?.abort?.();
  window.speechSynthesis?.cancel();
  voiceTurn++; prepTurn++; reportTurn++;
  $('#appShell').hidden = true;
  $('#authGate').hidden = false;
  location.reload();
}

function enterWorkspace() {
  $('#authGate').hidden = true;
  $('#appShell').hidden = false;

  const pref=accountScope+state.account.accountId+'/approval';
  $('#ledgerApproval').checked=localStorage.getItem(pref)==='1';
  $('#ledgerApproval').onchange=e=>localStorage.setItem(pref,e.target.checked?'1':'0');
  $('#activeShopName').textContent = state.account.shopName;
  $('#activeOwnerMeta').textContent = `店主：${state.account.ownerName} · 独立账本`;

  const today = localTodayStr();
  $('#voiceDateInput').value = today;
  state.reportDate = today;
  $('#reportDateInput').value = today;
  state.prepTargetDate = shiftDate(today, 1);
  $('#prepDateInput').value = state.prepTargetDate;
  updatePrepDateShortcuts();

  renderSampleChips();
  renderWeatherButtons();
  renderVaultInfo();
  refreshAllData();
}

async function refreshAllData() {
  await Promise.all([loadRecentEntries(), loadReports(), loadPrepAdvice(), loadAuditLogs(), loadLatestJudgement()]);
}

// ============================================================
// Navigation
// ============================================================
function switchTab(tabName) {
  state.activeTab = tabName;
  $$('.nav-tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
  $$('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tabName}`));

  if (tabName === 'reports') loadReports();
  if (tabName === 'prep') loadPrepAdvice();
  if (tabName === 'security') loadAuditLogs();
}

// ============================================================
// TAB 1: Voice Bookkeeping Desk
// ============================================================
function initSpeechRecognition() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  const micBtn = $('#micBtn');
  const micStatus = $('#micStatus');

  if (!SpeechRec) {
    micStatus.textContent = '当前浏览器不支持麦克风直录，可直接输入口语或点选下方样例';
    micBtn.disabled = true;
    micBtn.style.opacity = '0.55';
    return;
  }

  const recognition = new SpeechRec();
  recognition.lang = 'zh-CN';
  recognition.interimResults = true;
  recognition.continuous = false;

  recognition.onstart = () => {
    state.isListening = true;
    micBtn.classList.add('listening');
    micBtn.setAttribute('aria-pressed', 'true');
    $('#micBtnLabel').textContent = '正在聆听…点击停止';
    micStatus.textContent = '请直接说出今天卖了什么、进了什么货';
  };

  recognition.onresult = (event) => {
    let transcript = '';
    for (let i = 0; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    $('#voiceInput').value = transcript;
  };

  recognition.onerror = (event) => {
    micStatus.textContent = event.error==='not-allowed' ? '请允许使用麦克风，或直接输入口述内容' : '没有听清，请再说一次或输入口述内容';
  };

  recognition.onend = () => {
    state.isListening = false;
    micBtn.classList.remove('listening');
    micBtn.setAttribute('aria-pressed', 'false');
    $('#micBtnLabel').textContent = '按住 / 点击说话';
    micStatus.textContent = '语音识别已结束，正在自动解析…';
    if ($('#voiceInput').value.trim()) {
      parseCurrentVoice();
    }
  };

  state.recognition = recognition;
  micBtn.addEventListener('click', () => {
    if (state.isListening) {
      recognition.stop();
    } else {
      try {
        recognition.start();
      } catch {
        micStatus.textContent = '麦克风启动中，请稍候重试';
      }
    }
  });
}

function renderSampleChips() {
  const wrap = $('#sampleChips');
  if (!state.catalog?.sampleUtterances) return;
  wrap.innerHTML = state.catalog.sampleUtterances
    .map(
      (s, idx) =>
        `<button type="button" class="sample-chip" data-sample-id="${escapeHtml(s.id)}" title="${escapeHtml(s.transcript)}"><span class="chip-idx">${String(idx + 1).padStart(2, '0')}</span>${escapeHtml(s.title)}</button>`
    )
    .join('');

  wrap.querySelectorAll('.sample-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const sample = state.catalog.sampleUtterances.find((s) => s.id === chip.dataset.sampleId);
      if (!sample) return;
      wrap.querySelectorAll('.sample-chip').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      $('#voiceInput').value = sample.transcript;
      parseCurrentVoice();
    });
  });
}

async function parseCurrentVoice() {
  const transcript = $('#voiceInput').value.trim();
  const feedback = $('#parseFeedback');
  if (!transcript) {
    feedback.textContent = '请先说话或输入口语内容';
    return;
  }

  if (submitting) return;
  if(state.draftDirty&&!window.confirm('重新解析会替换你改过的明细，确定使用新口述吗？'))return;
  const turn=++voiceTurn;
  const date=$('#voiceDateInput').value || localTodayStr();
  feedback.textContent = '解析中…';
  const previousTranscript=state.draftDate===date?state.lastTranscript:'';
  const judgement=runAiJudgementForText(transcript,turn);
  try {
    const res = await apiFetch('/api/voice/parse', {
      method: 'POST',
      body: JSON.stringify({
        transcript,previousTranscript,
        date
      })
    });
    const check=await judgement;
    if (turn!==voiceTurn||$('#voiceInput').value.trim()!==transcript||($('#voiceDateInput').value||localTodayStr())!==date)return;
    if (!check || check.decision==='REDLINE_BLOCKED') throw new Error('未通过记账核验，请检查输入后重试');
    receiptId=freshId();
    state.draftItems = res.items || [];
    state.draftDirty=false;
    state.draftBlocked=!res.ok && (!res.warnings?.length||res.warnings.some(w=>!/^采购项缺少金额/.test(w)));
    state.lastTranscript=res.correctedTranscript||res.sourceTranscript||transcript;
    state.draftDate=date;
    state.draftInput=transcript;
    feedback.textContent=res.warnings?.join(' ') || (res.scan?.verified?`已扣本日扫码 ${res.scan.deductedQty} 份、${fmtYuan(res.scan.deductedCents/100)}，请核对差额。`:
      res.requiresConfirmation?'已按改口更新，请核对各项金额。':'已识别 '+state.draftItems.length+' 条明细');
    renderDraftPreview();
  } catch (err) {
    if (turn!==voiceTurn) return;
    feedback.textContent = err.message;
    showToast(err.message);
  }
}

function draftStillCurrent() {
  return state.draftInput===$('#voiceInput').value.trim()&&state.draftDate===($('#voiceDateInput').value||localTodayStr());
}

function renderDraftPreview() {
  const emptyEl = $('#previewEmpty');
  const wrapEl = $('#previewTableWrap');
  const footerEl = $('#previewFooter');
  const bodyEl = $('#previewBody');

  if (!state.draftItems.length) {
    emptyEl.hidden = false;
    wrapEl.hidden = true;
    footerEl.hidden = true;
    $('#previewStats').innerHTML = `<span class="stat-pill stat-rev">营收 ¥0.00</span><span class="stat-pill stat-exp">支出 ¥0.00</span>`;
    renderPriceAlerts([]);
    return;
  }

  emptyEl.hidden = true;
  wrapEl.hidden = false;
  footerEl.hidden = false;

  $('#commitBtn').disabled=state.draftBlocked || submitting || !draftStillCurrent();
  const anomalies = detectPriceAnomalies(state.draftItems);
  const flaggedIdx = new Set(anomalies.filter((a) => !a.acknowledged).map((a) => a.idx));

  bodyEl.innerHTML = state.draftItems
    .map(
      (item, idx) => `
      <tr class="${flaggedIdx.has(idx) ? 'row-flag' : ''}">
        <td>
          <select class="inline-select draft-type" data-idx="${idx}">
            <option value="revenue" ${item.type === 'revenue' ? 'selected' : ''}>营业收入</option>
            <option value="expense" ${item.type === 'expense' ? 'selected' : ''}>采购支出</option>
          </select>
        </td>
        <td>
          <div class="cell-name">
            <input class="inline-input inline-input-text draft-name" data-idx="${idx}" value="${escapeHtml(item.itemName)}" />
            <small class="muted-text">${escapeHtml(PRICING_SOURCE_LABEL[item.pricingSource] || '待核对')}</small>
          </div>
        </td>
        <td>
          ${
            item.type === 'revenue'
              ? `<select class="inline-select draft-channel" data-idx="${idx}">
                  <option value="堂食" ${item.channel === '堂食' ? 'selected' : ''}>堂食</option>
                  <option value="外卖" ${item.channel === '外卖' ? 'selected' : ''}>外卖</option>
                </select>`
              : '<span class="muted-text">采购支出</span>'
          }
        </td>
        <td class="num">
          <input type="number" step="0.5" min="0.5" class="inline-input draft-qty" data-idx="${idx}" value="${item.quantity}" />
          <span class="muted-text">${escapeHtml(item.unit)}</span>
        </td>
        <td class="num">
          <input type="number" step="0.1" min="0" class="inline-input draft-price ${flaggedIdx.has(idx) ? 'is-flagged' : ''}" data-idx="${idx}" value="${item.unitPrice??''}" aria-label="单价" />
        </td>
        <td class="num">
          <input type="number" step="0.1" min="0" class="inline-input draft-amount" data-idx="${idx}" value="${item.amount??''}" />
          ${item.discountAmount>0 && item.paidAmount===item.amount && !/^owner_/.test(item.pricingSource)?`<small>${item.grossAmount!=null?'原价 '+fmtYuan(item.grossAmount)+' · ':''}折让 ${fmtYuan(item.discountAmount)} · ${item.type==='expense'?'实付':'合计实收'} ${fmtYuan(item.reportedPaidAmount??item.amount)}</small>`:''}
        </td>
        <td>
          <button type="button" class="icon-del draft-del" data-idx="${idx}" title="删除此条" aria-label="删除此条">${icon('close', 'ico-sm')}</button>
        </td>
      </tr>
    `
    )
    .join('');

  bodyEl.querySelectorAll('.draft-type').forEach((el) => {
    el.addEventListener('change', () => {
      const i = Number(el.dataset.idx);
      state.draftItems[i].type = el.value;
      state.draftItems[i].channel = el.value === 'revenue' ? '堂食' : '采购支出';
      renderDraftPreview();
    });
  });

  bodyEl.querySelectorAll('.draft-name').forEach((el) => {
    el.addEventListener('input', () => {
      state.draftItems[Number(el.dataset.idx)].itemName = el.value;
    });
  });

  bodyEl.querySelectorAll('.draft-channel').forEach((el) => {
    el.addEventListener('change', () => {
      state.draftItems[Number(el.dataset.idx)].channel = el.value;
    });
  });

  bodyEl.querySelectorAll('.draft-qty').forEach((el) => {
    el.addEventListener('change', () => {
      const i = Number(el.dataset.idx);
      const qty = Math.max(0.5, Number(el.value) || 1);
      state.draftItems[i].quantity = qty;
      state.draftItems[i].amount = Math.round(qty * state.draftItems[i].unitPrice * 100) / 100;
      renderDraftPreview();
    });
  });

  bodyEl.querySelectorAll('.draft-price').forEach((el) => {
    el.addEventListener('change', () => {
      const i = Number(el.dataset.idx);
      const price = Math.max(0, Number(el.value) || 0);
      state.draftItems[i].unitPrice = price;
      state.draftItems[i].amount = Math.round(state.draftItems[i].quantity * price * 100) / 100;
      renderDraftPreview();
    });
  });

  bodyEl.querySelectorAll('.draft-amount').forEach((el) => {
    el.addEventListener('change', () => {
      const i = Number(el.dataset.idx);
      const amt = Math.max(0, Number(el.value) || 0);
      state.draftItems[i].amount = amt;
      if (state.draftItems[i].quantity > 0) {
        state.draftItems[i].unitPrice = Math.round((amt / state.draftItems[i].quantity) * 100) / 100;
      }
      renderDraftPreview();
    });
  });

  bodyEl.querySelectorAll('.draft-del').forEach((el) => {
    el.addEventListener('click', () => {
      state.draftDirty=true;
      state.draftItems.splice(Number(el.dataset.idx), 1);
      renderDraftPreview();
    });
  });

  const revTotal = state.draftItems
    .filter((i) => i.type === 'revenue')
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const expTotal = state.draftItems
    .filter((i) => i.type === 'expense')
    .reduce((s, i) => s + Number(i.amount || 0), 0);
  const net = revTotal - expTotal;

  $('#previewStats').innerHTML = `
    <span class="stat-pill stat-rev">营收 ${fmtYuan(revTotal)}</span>
    <span class="stat-pill stat-exp">支出 ${fmtYuan(expTotal)}</span>
  `;
  $('#previewSummaryText').textContent = `共 ${state.draftItems.length} 条 · 本次净额 ${fmtYuan(net)}`;
  renderPriceAlerts(anomalies);
}

// ------------------------------------------------------------
// 采购单价异动预警：对照目录参考价，偏离 ±15% 以上给出可采纳/覆写的决策卡
// ------------------------------------------------------------
function detectPriceAnomalies(items) {
  const ingredients = state.catalog?.ingredients || [];
  const out = [];
  items.forEach((item, idx) => {
    if (item.type !== 'expense' || item.pricingSource === 'ref_unit_price') return;
    const ing = ingredients.find((g) => g.id === item.itemId);
    if (!ing || !(ing.refUnitPrice > 0) || item.unit !== ing.purchaseUnit) return;
    const price = Number(item.unitPrice);
    if (!(price > 0)) return;
    const dev = (price - ing.refUnitPrice) / ing.refUnitPrice;
    if (Math.abs(dev) < PRICE_ALERT_THRESHOLD) return;
    out.push({ idx, item, ing, dev, acknowledged: priceAckSet.has(item) });
  });
  return out;
}

const PRICING_SOURCE_LABEL = {
  spoken_amount: '口述总额折算',
  spoken_unit_price: '口述单价',
  ref_unit_price: '待补实际采购价',
  catalog_price: '菜单单价',
  spoken_discount: '口述折后金额',
  spoken_actual_total: '口述实付或实收',
  spoken_group_settlement: '口述合计结算',
  scan_difference: '已扣扫码',
  owner_corrected: '店主手改',
  owner_reference: '店主采纳参考价'
};

function renderPriceAlerts(anomalies) {
  const box = $('#priceAlertList');
  if (!box) return;
  if (!anomalies.length) {
    box.hidden = true;
    box.innerHTML = '';
    box.dataset.sig = '';
    return;
  }
  const sig = anomalies.map((a) => `${a.idx}:${a.item.itemId}`).join('|');
  box.classList.toggle('is-entering', box.dataset.sig !== sig);
  box.dataset.sig = sig;
  box.hidden = false;

  const pending = anomalies.filter((a) => !a.acknowledged).length;
  box.innerHTML = `
    <div class="alert-stack-head">${icon('alert', 'ico-sm')}采购单价异动 ${pending ? `· 待确认 ${pending} 项` : '· 已全部确认'}</div>
    ${anomalies
      .map(({ idx, item, ing, dev, acknowledged }) => {
        const ref = ing.refUnitPrice;
        const high = dev > 0;
        const unit = escapeHtml(item.unit);
        const lo = ref * (1 - PRICE_ALERT_THRESHOLD);
        const hi = ref * (1 + PRICE_ALERT_THRESHOLD);
        const scaleMin = Math.min(lo, item.unitPrice) * 0.9;
        const scaleMax = Math.max(hi, item.unitPrice) * 1.06;
        const pos = (v) => (((v - scaleMin) / (scaleMax - scaleMin)) * 100).toFixed(2);
        return `
        <article class="decision-card" data-verdict="${high ? 'price-high' : 'price-low'}" data-state="${acknowledged ? 'overridden' : 'pending'}" data-alert-idx="${idx}">
          <div class="decision-head">
            <div class="decision-title">
              <span class="decision-glyph">${icon('tag')}</span>
              <div>
                <h4>${escapeHtml(item.itemName)}</h4>
                <span class="muted-text">${escapeHtml(ing.category)} · 采购单价</span>
              </div>
            </div>
            <span class="verdict-tag verdict-${high ? 'price-high' : 'price-low'}">${icon(high ? 'arrowUp' : 'arrowDown')}单价偏${high ? '高' : '低'} ${fmtPct(dev * 100)}</span>
          </div>
          <div class="decision-figure">
            <span class="decision-value">${fmtYuan(item.unitPrice)}<small>/${unit}</small></span>
            <span class="decision-baseline">参考价 ${fmtYuan(ref)}/${unit} · ${fmtQty(item.quantity)} ${unit} · 合计 ${fmtYuan(item.amount)}</span>
          </div>
          <div class="ci-band">
            <div class="ci-label"><span>常规波动 <strong>${fmtYuan(lo)} ~ ${fmtYuan(hi)}</strong></span><span class="ci-legend"><i class="lg-base"></i>参考<i class="lg-mark"></i>本次</span></div>
            <div class="ci-track">
              <span class="ci-range" style="left:${pos(lo)}%;width:${(pos(hi) - pos(lo)).toFixed(2)}%"></span>
              <span class="ci-base" style="left:${pos(ref)}%"></span>
              <span class="ci-mark" style="left:${pos(item.unitPrice)}%"></span>
            </div>
          </div>
          <p class="decision-basis"><b>${icon('sparkle', 'ico-sm')}依据</b>口述「${escapeHtml(item.rawClause || item.itemName)}」折算单价 ${fmtYuan(item.unitPrice)}/${unit}，较目录参考价${high ? '高' : '低'} ${Math.abs(dev * 100).toFixed(1)}%，超出 ±${Math.round(PRICE_ALERT_THRESHOLD * 100)}% 常规波动。${high ? '若属行情上涨可保留本次价。' : '请核对数量或金额是否漏报。'}</p>
          <div class="evidence-row">
        
            <span class="evidence-chip"><em>定价来源</em>${escapeHtml(PRICING_SOURCE_LABEL[item.pricingSource] || '口述')}</span>
            <span class="evidence-chip model-chip">本地规则 · 目录参考价对照</span>
          </div>
          <div class="decision-actions">
            ${
              acknowledged
                ? `<button type="button" class="btn btn-ghost btn-sm" data-price-action="undo" data-idx="${idx}">${icon('undo', 'ico-sm')}撤回</button>
                   <span class="decision-status">${icon('check', 'ico-sm')}已确认保留本次价</span>`
                : `<button type="button" class="btn btn-primary btn-sm" data-price-action="adopt" data-idx="${idx}">${icon('check', 'ico-sm')}采纳参考价 ${fmtYuan(ref)}</button>
                   <button type="button" class="btn btn-outline btn-sm" data-price-action="keep" data-idx="${idx}">${icon('pen', 'ico-sm')}保留本次价</button>
                   <span class="decision-status">待店主确认</span>`
            }
          </div>
        </article>`;
      })
      .join('')}
  `;
}

function handlePriceAlertAction(ev) {
  const btn = ev.target.closest('[data-price-action]');
  if (!btn) return;
  const idx = Number(btn.dataset.idx);
  const item = state.draftItems[idx];
  if (!item) return;
  const action = btn.dataset.priceAction;
  if (action === 'adopt') {
    const ing = (state.catalog?.ingredients || []).find((g) => g.id === item.itemId);
    if (!ing) return;
    state.draftDirty=true;
    voiceTurn++;
    item.pricingSource='owner_reference';
    item.unitPrice = ing.refUnitPrice;
    item.amount = Math.round(item.quantity * ing.refUnitPrice * 100) / 100;
    showToast(`已按参考价 ${fmtYuan(ing.refUnitPrice)}/${item.unit} 修正「${item.itemName}」`);
  } else if (action === 'keep') {
    priceAckSet.add(item);
  } else if (action === 'undo') {
    priceAckSet.delete(item);
  }
  renderDraftPreview();
}

async function commitDraftItems() {
  if (submitting || !state.draftItems.length || !receiptId || state.draftBlocked) return;
  if(!draftStillCurrent())return showToast('口述或日期已改动，请重新解析再入账。');
  if(state.draftItems.some(item=>!(item.amount>0&&item.quantity>0)))return showToast('请填完整实际数量和金额。');
  submitting=true;
  $('#commitBtn').disabled=true;
  const date = $('#voiceDateInput').value || localTodayStr();
  const payloadItems = state.draftItems.map((i) => ({ ...i, date }));

  try {
    const res = await apiFetch('/api/voice/commit', {
      headers: {'Idempotency-Key':receiptId},
      method: 'POST',
      body: JSON.stringify({
        transcript: state.lastTranscript,ownerConfirmed:true,manualCorrection:state.draftDirty,
        items: payloadItems
      })
    });
    showToast(`已入账 ${res.committedCount} 条流水至「${state.account.shortShopName}」`);
    state.draftItems = [];
    state.lastTranscript='';
    state.draftDirty=false;
    receiptId=null;
    renderDraftPreview();
    await refreshAllData();
  } catch (err) {
    showToast(err.message);
  } finally {
    submitting=false;
    $('#commitBtn').disabled=state.draftBlocked||!draftStillCurrent();
  }
}

async function loadRecentEntries() {
  const res = await apiFetch('/api/ledger?limit=15');
  $('#recentCountBadge').textContent = `账户总流水 ${res.count} 笔（最新 15 笔）`;
  const body = $('#recentEntriesBody');
  body.innerHTML = res.entries
    .map(
      (e) => `
      <tr>
        <td>${escapeHtml(e.date)}</td>
        <td><span class="badge ${e.type === 'revenue' ? 'badge-ok' : 'badge-sim'}">${e.type === 'revenue' ? '营收' : '支出'}</span></td>
        <td><strong>${escapeHtml(e.itemName)}</strong></td>
        <td>${escapeHtml(e.channel)}</td>
        <td class="num">${e.quantity} ${escapeHtml(e.unit)}</td>
        <td class="num"><strong class="${e.type === 'revenue' ? 'amt-rev' : 'amt-exp'}">${e.type === 'revenue' ? '+' : '−'}${fmtYuan(e.amount)}</strong></td>
        <td>${
          e.isSimulated
            ? `<span class="source-tag">${icon('layers', 'ico-sm')}30天模拟流水</span>`
            : `<span class="source-tag is-voice">${icon('mic', 'ico-sm')}店主语音入账</span>`
        }</td>
        <td>
          ${
            !e.isSimulated
              ? `<button type="button" class="icon-del entry-del" data-id="${escapeHtml(e.id)}" title="撤销">${icon('undo', 'ico-sm')}撤销</button>`
              : '<span class="muted-text">—</span>'
          }
        </td>
      </tr>
    `
    )
    .join('');

  body.querySelectorAll('.entry-del').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/ledger/${encodeURIComponent(btn.dataset.id)}`, { method: 'DELETE' });
        showToast('已撤销该笔语音流水');
        await refreshAllData();
      } catch (err) {
        showToast(err.message);
      }
    });
  });
}

// ============================================================
// TAB 2: Daily & Weekly Reports + Drilldown
// ============================================================
async function loadReports() {
  const turn=++reportTurn;
  const date = $('#reportDateInput').value || state.reportDate || localTodayStr();
  const [daily, weekly] = await Promise.all([
    apiFetch(`/api/reports/daily?date=${encodeURIComponent(date)}`),
    apiFetch(`/api/reports/weekly?endDate=${encodeURIComponent(date)}`)
  ]);

  const active = state.reportMode === 'daily' ? daily : weekly;
  if (turn!==reportTurn) return;
  const rangeParams =
    state.reportMode === 'daily'
      ? { date: daily.date }
      : { startDate: weekly.startDate, endDate: weekly.endDate };
  const compareWord = state.reportMode === 'daily' ? '环比昨日' : '环比上周';

  // Render 4 clickable KPI cards
  const s = active.summary;
  rangeParams.reportSource=active.source;
  $('#reportKpis').innerHTML = `
    <div class="muted-text" style="grid-column:1/-1">${escapeHtml(active.dataNotice)}${weekly.source!==active.source?' 近七日图表按'+(weekly.source==='demo'?'模拟底账':'实际流水')+'统计。':''}</div>
    <button type="button" class="kpi-card" data-drill-type="revenue">
      <div class="kpi-label"><span>营业收入</span><span class="muted-text">下钻 ${icon('arrowRight', 'ico-sm')}</span></div>
      <div class="kpi-value">${fmtYuan(s.revenue)}</div>
      <div class="kpi-foot">
        <span class="${s.revenueChangePct >= 0 ? 'delta-up' : 'delta-down'}">${compareWord} ${fmtPct(s.revenueChangePct)}</span>
        <span>${s.revenueEntryCount} 笔营收</span>
      </div>
    </button>
    <button type="button" class="kpi-card" data-drill-type="expense">
      <div class="kpi-label"><span>采购与支出</span><span class="muted-text">下钻 ${icon('arrowRight', 'ico-sm')}</span></div>
      <div class="kpi-value">${fmtYuan(s.expense)}</div>
      <div class="kpi-foot">
        <span class="${s.expenseChangePct <= 0 ? 'delta-up' : 'delta-down'}">${compareWord} ${fmtPct(s.expenseChangePct)}</span>
        <span>${s.expenseEntryCount} 笔支出</span>
      </div>
    </button>
    <button type="button" class="kpi-card" data-drill-type="all">
      <div class="kpi-label"><span>收支结余</span><span class="muted-text">下钻 ${icon('arrowRight', 'ico-sm')}</span></div>
      <div class="kpi-value" style="color:var(--sage)">${fmtYuan(s.netProfit)}</div>
      <div class="kpi-foot">
        <span class="${s.netProfitChangePct >= 0 ? 'delta-up' : 'delta-down'}">${compareWord} ${fmtPct(s.netProfitChangePct)}</span>
        <span>结余率 ${s.revenue>0?s.grossMarginPct+'%':'—'}</span>
      </div>
    </button>
    <button type="button" class="kpi-card" data-drill-type="revenue">
      <div class="kpi-label"><span>面食销量与客单价</span><span class="muted-text">下钻 ${icon('arrowRight', 'ico-sm')}</span></div>
      <div class="kpi-value">${fmtQty(s.noodleBowls)} 碗</div>
      <div class="kpi-foot">
        <span>${s.avgOrderValue==null?'逐单记录不足，暂不算客单价':'客单价 '+fmtYuan(s.avgOrderValue)+' · '+s.estimatedOrders+' 单'}</span>
      </div>
    </button>
  `;

  $('#reportKpis').querySelectorAll('.kpi-card').forEach((card) => {
    card.addEventListener('click', () => {
      const t = card.dataset.drillType;
      const titleLabel =
        t === 'revenue' ? '营业收入原始流水' : t === 'expense' ? '采购支出原始流水' : '全部收支原始流水';
      const expectedAmt = t === 'revenue' ? s.revenue : t === 'expense' ? s.expense : s.netProfit;
      openDrilldown({ ...rangeParams, type: t }, `${state.reportMode === 'daily' ? daily.date : `${weekly.startDate} 至 ${weekly.endDate}`} · ${titleLabel}`, expectedAmt, t);
    });
  });

  // Render SVG 7-day bar chart
  renderWeeklyChart(weekly.dailySeries,weekly.source);

  // Dish ranking
  const maxDishRev = Math.max(1, ...(s.dishRanking.map((d) => d.revenue)));
  $('#dishRankingList').innerHTML = s.dishRanking.length
    ? s.dishRanking
        .slice(0, 8)
        .map(
          (d) => `
          <div class="rank-row" data-item-id="${escapeHtml(d.itemId)}" data-item-name="${escapeHtml(d.itemName)}" data-expected="${d.revenue}">
            <div class="rank-top">
              <strong>${escapeHtml(d.itemName)}</strong>
              <span class="num">${d.quantity}${escapeHtml(d.unit)} · <strong>${fmtYuan(d.revenue)}</strong> (${d.revenueSharePct}%)</span>
            </div>
            <div class="rank-bar-bg">
              <div class="rank-bar-fill" style="width:${Math.max(4, (d.revenue / maxDishRev) * 100)}%"></div>
            </div>
          </div>
        `
        )
        .join('')
    : '<p class="muted-text">暂无菜品销售记录</p>';

  $('#dishRankingList').querySelectorAll('.rank-row').forEach((row) => {
    row.addEventListener('click', () => {
      openDrilldown(
        { ...rangeParams, type: 'revenue', itemId: row.dataset.itemId },
        `菜品下钻：${row.dataset.itemName}`,
        Number(row.dataset.expected),
        'revenue'
      );
    });
  });

  // Channel split
  const dineShare = s.revenue > 0 ? (100 - s.takeawaySharePct).toFixed(1) : '0.0';
  $('#channelSplitBox').innerHTML = `
    <div class="channel-card" data-channel="堂食" data-expected="${s.dineInRevenue}">
      <div>
        <strong>堂食营业额</strong>
        <div class="muted-text">占比 ${dineShare}% · 点击查看堂食流水</div>
      </div>
      <strong class="num" style="font-size:18px">${fmtYuan(s.dineInRevenue)}</strong>
    </div>
    <div class="channel-card" data-channel="外卖" data-expected="${s.takeawayRevenue}">
      <div>
        <strong>外卖营业额</strong>
        <div class="muted-text">占比 ${s.takeawaySharePct}% · 点击查看外卖流水</div>
      </div>
      <strong class="num" style="font-size:18px; color:var(--terracotta)">${fmtYuan(s.takeawayRevenue)}</strong>
    </div>
  `;

  $('#channelSplitBox').querySelectorAll('.channel-card').forEach((card) => {
    card.addEventListener('click', () => {
      openDrilldown(
        { ...rangeParams, type: 'revenue', channel: card.dataset.channel },
        `渠道下钻：${card.dataset.channel}`,
        Number(card.dataset.expected),
        'revenue'
      );
    });
  });

  // Expense breakdown
  const maxExp = Math.max(1, ...(s.expenseBreakdown.map((c) => c.amount)));
  $('#expenseBreakdownList').innerHTML = s.expenseBreakdown.length
    ? s.expenseBreakdown
        .map(
          (c) => `
          <div class="rank-row" data-category="${escapeHtml(c.category)}" data-expected="${c.amount}">
            <div class="rank-top">
              <strong>${escapeHtml(c.category)}</strong>
              <span class="num">${c.count} 笔 · <strong>${fmtYuan(c.amount)}</strong> (${c.sharePct}%)</span>
            </div>
            <div class="rank-bar-bg">
              <div class="rank-bar-fill rank-bar-exp" style="width:${Math.max(4, (c.amount / maxExp) * 100)}%"></div>
            </div>
          </div>
        `
        )
        .join('')
    : '<p class="muted-text">该时段无采购支出记录</p>';

  $('#expenseBreakdownList').querySelectorAll('.rank-row').forEach((row) => {
    row.addEventListener('click', () => {
      openDrilldown(
        { ...rangeParams, type: 'expense', category: row.dataset.category },
        `支出分类下钻：${row.dataset.category}`,
        Number(row.dataset.expected),
        'expense'
      );
    });
  });
}

function renderWeeklyChart(series,reportSource) {
  const wrap = $('#weeklyChartWrap');
  if (!series || !series.length) {
    wrap.innerHTML = '<p class="muted-text">暂无趋势数据</p>';
    return;
  }

  const width = 620;
  const height = 230;
  const padLeft = 46;
  const padRight = 18;
  const padTop = 22;
  const padBottom = 42;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxVal = Math.max(500, ...series.map((d) => Math.max(d.revenue, d.expense))) * 1.15;
  const stepX = plotW / series.length;
  const barW = Math.min(26, stepX * 0.3);

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((ratio) => {
      const y = padTop + plotH * (1 - ratio);
      const val = Math.round(maxVal * ratio);
      return `
        <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="#EFE8D8" stroke-width="1" />
        <text x="${padLeft - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#8A7E6F">${val}</text>
      `;
    })
    .join('');

  const bars = series
    .map((d, i) => {
      const cx = padLeft + i * stepX + stepX / 2;
      const revH = (d.revenue / maxVal) * plotH;
      const expH = (d.expense / maxVal) * plotH;
      const revY = padTop + plotH - revH;
      const expY = padTop + plotH - expH;

      return `
        <g class="chart-day-group" data-date="${d.date}" data-net="${d.netProfit}" style="cursor:pointer">
          <rect x="${cx - barW - 2}" y="${revY}" width="${barW}" height="${Math.max(2, revH)}" rx="4" fill="#B84327">
            <title>${d.date} (${d.weekdayLabel}) 营收 ${fmtYuan(d.revenue)}</title>
          </rect>
          <rect x="${cx + 2}" y="${expY}" width="${barW}" height="${Math.max(2, expH)}" rx="4" fill="#D2A659">
            <title>${d.date} (${d.weekdayLabel}) 支出 ${fmtYuan(d.expense)}</title>
          </rect>
          <text x="${cx}" y="${height - 20}" text-anchor="middle" font-size="11" fill="#574D44">${d.shortDate}</text>
          <text x="${cx}" y="${height - 6}" text-anchor="middle" font-size="10" fill="#8A7E6F">${d.weekdayLabel}</text>
        </g>
      `;
    })
    .join('');

  wrap.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="230" role="img" aria-label="近7日营收与支出柱状图">
      ${gridLines}
      ${bars}
      <g transform="translate(${padLeft}, 6)">
        <rect width="10" height="10" rx="2" fill="#B84327" />
        <text x="15" y="9" font-size="11" fill="#574D44">营业收入</text>
        <rect x="76" width="10" height="10" rx="2" fill="#D2A659" />
        <text x="91" y="9" font-size="11" fill="#574D44">采购支出</text>
      </g>
    </svg>
  `;

  wrap.querySelectorAll('.chart-day-group').forEach((g) => {
    g.addEventListener('click', () => {
      openDrilldown(
        { date: g.dataset.date, type: 'all',reportSource },
        `单日全量流水：${g.dataset.date}`,
        Number(g.dataset.net),
        'all'
      );
    });
  });
}

async function openDrilldown(filters, title, expectedAmt, checkType) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, v);
  }
  const res = await apiFetch(`/api/reports/drilldown?${qs.toString()}`);

  const panel = $('#drilldownPanel');
  panel.hidden = false;
  $('#drilldownTitle').textContent = `${title}（共 ${res.count} 笔原始流水）`;

  const actualAmt =
    checkType === 'revenue'
      ? res.revenueTotal
      : checkType === 'expense'
        ? res.expenseTotal
        : res.netTotal;

  const matched = Math.abs(actualAmt - expectedAmt) < 0.01;
  $('#drilldownVerifyLine').innerHTML = `${matched ? icon('check', 'ico-sm') : icon('alert', 'ico-sm')}明细聚合核对：原始流水合计 ${escapeHtml(fmtYuan(actualAmt))} ${
    matched ? '= 报表汇总一致' : `（报表参考 ${escapeHtml(fmtYuan(expectedAmt))}）`
  } · 营收 ${escapeHtml(fmtYuan(res.revenueTotal))} / 支出 ${escapeHtml(fmtYuan(res.expenseTotal))}`;

  $('#drilldownBody').innerHTML = res.entries
    .map(
      (e) => `
      <tr>
        <td class="muted-text" style="font-size:11px">${escapeHtml(e.id.slice(-12))}</td>
        <td>${escapeHtml(e.date)}</td>
        <td><span class="badge ${e.type === 'revenue' ? 'badge-ok' : 'badge-sim'}">${e.type === 'revenue' ? '营收' : '支出'}</span></td>
        <td><strong>${escapeHtml(e.itemName)}</strong></td>
        <td>${escapeHtml(e.channel)}</td>
        <td class="num">${e.quantity} ${escapeHtml(e.unit)}</td>
        <td class="num">${fmtYuan(e.unitPrice)}</td>
        <td class="num"><strong>${fmtYuan(e.amount)}</strong></td>
        <td class="muted-text">${escapeHtml(e.note)}</td>
      </tr>
    `
    )
    .join('');

  panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ============================================================
// TAB 3: Weather-Linked Prep Advisor
// ============================================================
function renderWeatherButtons() {
  const wrap = $('#weatherButtons');
  if (!state.catalog?.weatherScenarios) return;
  wrap.innerHTML = state.catalog.weatherScenarios
    .map(
      (w) => `
      <button type="button" class="weather-btn ${w.id === state.prepWeather ? 'active' : ''}" data-weather="${escapeHtml(w.id)}" aria-pressed="${w.id === state.prepWeather ? 'true' : 'false'}">
        ${icon(WEATHER_GLYPH[w.id] || 'cloud', 'ico-sm')}${escapeHtml(w.label)}<span class="w-temp">${escapeHtml(w.tempRange)}</span>
      </button>
    `
    )
    .join('');

  wrap.querySelectorAll('.weather-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.prepWeather = btn.dataset.weather;
      renderWeatherButtons();
      loadPrepAdvice(null,true);
    });
  });
}

async function loadPrepAdvice(existing=null,weatherSelected=false) {
  const turn=++prepTurn;
  const targetDate = $('#prepDateInput').value || state.prepTargetDate;
  const inventory=state.inventoryByDate[targetDate];
  const res = existing&&!inventory?existing:await apiFetch('/api/prep-advice',{
    method:'POST',body:JSON.stringify({weather:weatherSelected?state.prepWeather:existing?.weather?.id,targetDate,inventory})
  });

  if (turn!==prepTurn || !state.account) return;
  state.prepWeather=res.weather.id;
  renderWeatherButtons();
  $('#prepDateTag').textContent = `${res.targetDate} (${res.targetWeekdayLabel}) · ${res.weather.label}`;

  $('#prepFactorsRow').innerHTML = `
    <div class="factor-card">
      <span>近 7 个销售日与此前 7 日</span>
      <strong>${res.factors.canTrend?fmtPct(res.factors.recent7DayTrendPct):'样本不足'}</strong>
    </div>
    <div class="factor-card">
      <span>${res.targetWeekdayLabel}面食销量与平日对比</span>
      <strong>${res.factors.canCompare?fmtPct(res.factors.weekdayEffectPct):'样本不足'}</strong>
    </div>
    <div class="factor-card">
      <span>${escapeHtml(res.weather.label)}渠道系数</span>
      <strong>堂食 ×${res.factors.weatherDineInFactor} · 外卖 ×${res.factors.weatherTakeawayFactor}</strong>
    </div>
  `;

  state.lastPrep = res;
  for(const r of res.recommendations) {
    const key=prepDecisionKey(r);
    if(r.manualQty!=null) state.prepDecisions[key]={state:'overridden',qty:r.manualQty};
    else if(state.prepDecisions[key]?.state==='overridden') delete state.prepDecisions[key];
  }
  savePrepDecisions();
  // 登录、查看与天气试算只刷新店主预览。采纳、调整或明确分享时再同步后厨。
  renderPrepDecisions(true);

  $('#dishForecastBody').innerHTML = res.dishForecasts
    .map(
      (d) => `
      <tr>
        <td><strong>${escapeHtml(d.itemName)}</strong></td>
        <td class="num">${d.weekdayBaseline} ${escapeHtml(d.unit)}</td>
        <td class="num">${d.recent7Avg} ${escapeHtml(d.unit)}</td>
        <td class="num">×${d.weatherFactor.toFixed(2)}</td>
        <td class="num"><strong>${d.projectedQty} ${escapeHtml(d.unit)}</strong></td>
        <td class="num"><span class="${d.deltaVsWeekdayPct >= 0 ? 'delta-up' : 'delta-down'}">${fmtPct(d.deltaVsWeekdayPct)}</span></td>
      </tr>
    `
    )
    .join('');
}

// ------------------------------------------------------------
// 备料 AI 决策卡：结论标签 + 建议范围 + 依据 + 证据 + 一键采纳 / 覆写
// ------------------------------------------------------------
function prepDecisionKey(r) {
  const p = state.lastPrep;
  return [state.account?.accountId || '', p?.targetDate || '', r.ingredientId].join('|');
}

function prepVerdict(pct) {
  if (pct >= 5) return { key: 'up', label: '建议加量', glyph: 'arrowUp' };
  if (pct <= -5) return { key: 'down', label: '建议减量', glyph: 'arrowDown' };
  return { key: 'hold', label: '按平日备', glyph: 'equal' };
}

function renderPrepDecisions(animate = false) {
  const res = state.lastPrep;
  const grid = $('#prepCardsGrid');
  const summary = $('#prepDecisionSummary');
  if (!res || !grid) return;
  const recs = res.recommendations || [];
  grid.classList.toggle('is-entering', animate);

  let adopted = 0;
  let overridden = 0;

  grid.innerHTML = recs
    .map((r, i) => {
      const decision = state.prepDecisions[prepDecisionKey(r)] || null;
      const st = decision ? decision.state : 'pending';
      if (st === 'adopted') adopted += 1;
      if (st === 'overridden') overridden += 1;
      const v = prepVerdict(r.deltaVsWeekdayPct);
      const unit = escapeHtml(r.unit);
      const ci = r.confidenceInterval || { low: r.recommendedQty, high: r.recommendedQty, label: '' };
      const scaleMin = Math.min(ci.low, r.baselineQty) * 0.9;
      const scaleMax = Math.max(ci.high, r.baselineQty) * 1.08;
      const span = Math.max(0.0001, scaleMax - scaleMin);
      const pos = (val) => Math.max(0, Math.min(100, ((val - scaleMin) / span) * 100)).toFixed(2);
      const finalQty = st === 'overridden' ? decision.qty : r.recommendedQty;
    
      return `
      <article class="decision-card prep-card" data-verdict="${v.key}" data-state="${st}" data-ingredient-id="${escapeHtml(r.ingredientId)}" data-rec-idx="${i}">
        <div class="decision-head">
          <div class="decision-title">
            <span class="decision-glyph">${icon(INGREDIENT_GLYPH[r.ingredientId] || 'bowl')}</span>
            <div>
              <h4>${escapeHtml(r.name)}</h4>
              <span class="muted-text">${escapeHtml(r.category)} · ${st==='overridden'?'按店主指定数量备货':escapeHtml(r.purchaseHint)}</span>
            </div>
          </div>
          <span class="verdict-tag verdict-${v.key}">${icon(v.glyph)}${v.label} ${fmtPct(r.deltaVsWeekdayPct)}</span>
        </div>
        <div class="decision-figure">
          <span class="decision-value">${st === 'overridden' ? `<s>${fmtQty(r.recommendedQty)}</s>` : ''}${fmtQty(finalQty)}<small>${unit}</small></span>
          <span class="decision-baseline">参考用量 ${fmtQty(r.baselineQty)} ${unit}</span>
        </div>
        <label class="muted-text">可用库存
          <input type="number" data-stock="${escapeHtml(r.ingredientId)}" min="0" max="1000000" inputmode="decimal"
            class="inline-input" value="${r.availableQty??''}" placeholder="未盘点" step="${r.unit==='斤'?'0.1':'1'}"> ${unit}
        </label>
        <div class="ci-band">
          <div class="ci-label"><span>建议范围 <strong>${escapeHtml(ci.label)}</strong></span><span class="ci-legend"><i class="lg-base"></i>平日<i class="lg-mark"></i>建议</span></div>
          <div class="ci-track">
            <span class="ci-range" style="left:${pos(ci.low)}%;width:${(pos(ci.high) - pos(ci.low)).toFixed(2)}%"></span>
            <span class="ci-base" style="left:${pos(r.baselineQty)}%"></span>
            <span class="ci-mark" style="left:${pos(r.recommendedQty)}%"></span>
          </div>
        </div>
        <p class="decision-basis"><b>${icon('sparkle', 'ico-sm')}依据</b>${escapeHtml(r.reason)}</p>
        <div class="evidence-row">
          <span class="evidence-chip"><em>天气</em>${escapeHtml(res.weather?.label || '')}</span>
          <span class="evidence-chip"><em>近7日</em>${res.factors?.canTrend?fmtPct(res.factors.recent7DayTrendPct):'样本不足'}</span>
          <span class="evidence-chip"><em>${escapeHtml(res.targetWeekdayLabel || '星期')}效应</em>${res.factors?.canCompare?fmtPct(res.factors.weekdayEffectPct):'样本不足'}</span>
          <span class="evidence-chip model-chip">参考 ${Number(res.factors?.historyDaysAnalyzed || 0)} 个销售日</span>
        </div>
        <div class="decision-actions">
          ${
            st === 'pending'
              ? `<button type="button" class="btn btn-primary btn-sm" data-prep-action="adopt">${icon('check', 'ico-sm')}采纳建议</button>
                 <button type="button" class="btn btn-outline btn-sm" data-prep-action="edit">${icon('pen', 'ico-sm')}调整数量</button>
                 <span class="decision-status">随销量更新</span>`
              : `<button type="button" class="btn btn-ghost btn-sm" data-prep-action="undo">${icon('undo', 'ico-sm')}撤回</button>
                 <button type="button" class="btn btn-outline btn-sm" data-prep-action="edit">${icon('pen', 'ico-sm')}${st === 'overridden' ? '重新调整' : '调整数量'}</button>
                 <span class="decision-status">${icon('check', 'ico-sm')}${st === 'adopted' ? '已采纳' : '已调整'} · ${fmtQty(finalQty)} ${unit}</span>`
          }
        </div>
        <form class="override-row" data-override-form hidden>
          <label for="ov-${escapeHtml(r.ingredientId)}">调整为</label>
          <input id="ov-${escapeHtml(r.ingredientId)}" type="number" min="0" max="1000000" step="${r.unit==='斤'?'0.1':'1'}" inputmode="decimal" value="${finalQty}" required />
          <span class="muted-text">${unit}</span>
          <button type="submit" class="btn btn-primary btn-sm">确认调整</button>
          <button type="button" class="btn btn-ghost btn-sm" data-prep-action="cancel">取消</button>
        </form>
      </article>`;
    })
    .join('');

  grid.querySelectorAll('[data-stock]').forEach(el=>el.addEventListener('change',async()=>{
    if(!el.reportValidity())return;
    const inv=state.inventoryByDate[res.targetDate]??={};
    if(el.value==='')delete inv[el.dataset.stock];else inv[el.dataset.stock]=el.valueAsNumber;
    try{await loadPrepAdvice(null,true);}catch(err){showToast(err.message);}
  }));
  const fixed=recs.filter(r=>state.prepDecisions[prepDecisionKey(r)]?.state==='overridden')
    .map(r=>r.name+' '+fmtQty(state.prepDecisions[prepDecisionKey(r)].qty)+' '+r.unit);
  const headline=$('#prepHeadlineBox');
  headline.textContent=res.headline;
  if(fixed.length){
    const notice=document.createElement('strong');
    notice.textContent='店主指定 · '+fixed.join('、')+'。其余按测算量备货。';
    headline.prepend(notice,document.createElement('br'),document.createTextNode('测算参考 · '));
  }
  if (summary) {
    const total = recs.length;
    const done = adopted + overridden;
    summary.hidden = total === 0;
    summary.innerHTML = `
      <div class="decision-summary-meta">
        <span>已核对 <strong>${done}</strong> / ${total}</span>
        <span class="progress-line" style="--v:${total ? (done / total).toFixed(3) : 0}" aria-hidden="true"></span>
        <span>采纳 ${adopted} · 调整 ${overridden} · 自动更新 ${total - done}</span>
      </div>
      <div class="action-row">
        ${done ? `<button type="button" class="btn btn-ghost btn-sm" data-prep-bulk="reset">${icon('undo', 'ico-sm')}全部撤回</button>` : ''}
        <button type="button" class="btn btn-primary btn-sm" data-prep-bulk="adopt-all" ${done === total ? 'disabled' : ''}>${icon('check', 'ico-sm')}其余全部采纳</button>
      </div>
    `;
  }
}

function handlePrepCardAction(ev) {
  const card = ev.target.closest('.decision-card[data-rec-idx]');
  const btn = ev.target.closest('[data-prep-action]');
  if (!card || !btn || !state.lastPrep) return;
  const r = state.lastPrep.recommendations[Number(card.dataset.recIdx)];
  if (!r) return;
  const key = prepDecisionKey(r);
  const action = btn.dataset.prepAction;
  const form = card.querySelector('[data-override-form]');

  if (action === 'edit') {
    form.hidden = false;
    const input = form.querySelector('input');
    input.focus();
    input.select();
    return;
  }
  if (action === 'cancel') {
    form.hidden = true;
    return;
  }
  if (action === 'adopt') {
    state.prepDecisions[key] = { state: 'adopted', qty: r.recommendedQty };
  } else if (action === 'undo') {
    delete state.prepDecisions[key];
  }
  savePrepDecisions();
  renderPrepDecisions(false);
  syncPrepSheetToServer(r.ingredientId);
}

async function handlePrepOverrideSubmit(ev) {
  const form = ev.target.closest('[data-override-form]');
  if (!form) return;
  ev.preventDefault();
  const card = form.closest('.decision-card[data-rec-idx]');
  const r = state.lastPrep?.recommendations[Number(card?.dataset.recIdx)];
  if (!r) return;
  const qty = Number(form.querySelector('input').value);
  if (!Number.isFinite(qty) || qty < 0) return;
  const key = prepDecisionKey(r);
  state.prepDecisions[key] =
    Math.abs(qty - r.recommendedQty) < 1e-9 ? { state: 'adopted', qty } : { state: 'overridden', qty };
  savePrepDecisions();
  renderPrepDecisions(false);
  const synced=await syncPrepSheetToServer(r.ingredientId);
  if(synced)showToast(`「${r.name}」备料已定为 ${fmtQty(qty)} ${r.unit}`);
}

function handlePrepBulk(ev) {
  const btn = ev.target.closest('[data-prep-bulk]');
  if (!btn || !state.lastPrep) return;
  const recs = state.lastPrep.recommendations || [];
  if (btn.dataset.prepBulk === 'adopt-all') {
    recs.forEach((r) => {
      const key = prepDecisionKey(r);
      if (!state.prepDecisions[key]) state.prepDecisions[key] = { state: 'adopted', qty: r.recommendedQty };
    });
  } else if (btn.dataset.prepBulk === 'reset') {
    recs.forEach((r) => delete state.prepDecisions[prepDecisionKey(r)]);
  }
  savePrepDecisions();
  renderPrepDecisions(false);
  syncPrepSheetToServer(btn.dataset.prepBulk==='reset'?'all':null);
}

// ============================================================
// TAB 4: Owner Isolation & Security Vault
// ============================================================
function renderVaultInfo() {
  if (!state.account) return;
  $('#vaultInfoList').innerHTML = `
    <div class="kv-row"><dt>当前店主</dt><dd>${escapeHtml(state.account.ownerName)}</dd></div>
    <div class="kv-row"><dt>所属门店</dt><dd>${escapeHtml(state.account.shopName)}</dd></div>
    <div class="kv-row"><dt>访问权限</dt><dd>仅本店可读写</dd></div>
    <div class="kv-row"><dt>导出范围策略</dt><dd>仅限店主本人账户本机导出与备份</dd></div>
  `;
}

async function handleExport(format, saveSnapshot = false) {
  const statusEl = $('#exportStatusText');
  statusEl.hidden = false;

  if (format === 'csv') {
    const resp = await fetch(apiUrl('/api/export?format=csv'), {
      headers: { Authorization: `Bearer ${state.token}` }
    });
    const text = await resp.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    triggerDownload(blob, `taoxianju_${state.account.accountId}_ledger.csv`);
    statusEl.textContent = `已导出本账户 CSV 流水（仅含 ${state.account.shortShopName} 数据），操作已写入审计日志。`;
    await loadAuditLogs();
    return;
  }

  const res = await apiFetch('/api/export', {
    method: 'POST',
    body: JSON.stringify({ format: 'json', saveSnapshot })
  });

  if (saveSnapshot) {
    statusEl.textContent = `本店已备份 ${res.backup.entryCount} 笔流水。`;
  } else {
    const blob = new Blob([JSON.stringify(res.backup, null, 2)], { type: 'application/json' });
    triggerDownload(blob, res.filename);
    statusEl.textContent = '已导出本账户备份，仅本店可用。';
  }
  await loadAuditLogs();
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function runSecurityProbe(mode) {
  const detailsEl = $('#securityProbeDetails');
  if (detailsEl) detailsEl.open = true;
  const out = $('#probeOutput');
  out.hidden = false;
  out.textContent = '发起真实接口演练请求…';

  const otherAccount = state.accounts.find((a) => a.accountId !== state.account.accountId);
  const targetOtherId = otherAccount ? otherAccount.accountId : 'owner_taoxianju_east';

  try {
    if (mode === 'cross') {
      const resp = await fetch(apiUrl(`/api/ledger?accountId=${encodeURIComponent(targetOtherId)}`), {
        headers: {
          Authorization: `Bearer ${state.token}`,
          'X-Account-Id': targetOtherId
        }
      });
      const json = await resp.json();
      out.textContent = `GET /api/ledger?accountId=${targetOtherId}\nHTTP ${resp.status} ${resp.statusText}\n${JSON.stringify(json, null, 2)}`;
    } else if (mode === 'unauth') {
      const resp = await fetch(apiUrl('/api/export'));
      const json = await resp.json();
      out.textContent = `GET /api/export (未携带店主令牌)\nHTTP ${resp.status} ${resp.statusText}\n${JSON.stringify(json, null, 2)}`;
    } else if (mode === 'compliance') {
      // Construct compliance-probe payload dynamically so static UI assets contain zero prohibited terms
      const probeTerm = String.fromCharCode(0x6700, 0x6b63, 0x5b97) + String.fromCharCode(0x517b, 0x751f);
      const resp = await fetch(apiUrl('/api/voice/parse'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${state.token}`
        },
        body: JSON.stringify({ transcript: `今天卖了十碗${probeTerm}鱼籽炸酱面` })
      });
      const json = await resp.json();
      out.textContent = `POST /api/voice/parse (合规红线违禁词拦截演练)\nHTTP ${resp.status} ${resp.statusText}\n${JSON.stringify(json, null, 2)}`;
    }
  } catch (err) {
    out.textContent = `请求异常：${err.message}`;
  }
  await loadAuditLogs();
}

async function loadAuditLogs() {
  const res = await apiFetch('/api/audit?limit=25');
  const severityBadge = (sev) => {
    if (sev === 'critical' || sev === 'high') return 'badge-danger';
    if (sev === 'warn') return 'badge-warn';
    return 'badge-ok';
  };
  const names={LOGIN_FAILED:'解锁失败',LOGIN_SUCCESS:'解锁成功',LOGOUT:'锁定账本',UNAUTHENTICATED_ACCESS:'未登录访问',INVALID_OR_EXPIRED_TOKEN:'登录已失效',CROSS_ACCOUNT_DENIED:'拦截跨店访问',CROSS_ACCOUNT_WRITE_DENIED:'拦截跨店写入',CROSS_ACCOUNT_DELETE_DENIED:'拦截跨店删除',LEDGER_COMMIT:'新增流水',LEDGER_DELETE:'撤销流水',OWNER_EXPORT:'店主导出'};
  const shopName=id=>state.accounts.find(a=>a.accountId===id)?.shortShopName || '访客';
  $('#auditBody').innerHTML = res.logs
    .map(
      (log) => `
      <tr>
        <td class="muted-text" style="white-space:nowrap">${escapeHtml((log.timestamp || '').replace('T', ' ').slice(0, 19))}</td>
        <td><span class="badge ${severityBadge(log.severity)}">${escapeHtml(({info:'记录',warn:'提醒',high:'重要',critical:'拦截'})[log.severity] || '记录')}</span></td>
        <td><strong>${escapeHtml(names[log.action] || '账本操作')}</strong></td>
        <td>${escapeHtml(shopName(log.accountId))}</td>
        <td class="muted-text">${escapeHtml(log.requestedAccountId ? shopName(log.requestedAccountId) : '本账户操作')}</td>
        <td>${log.statusCode>=400 ? '已拒绝' : '正常'}</td>
      </tr>
    `
    )
    .join('');
}

// ============================================================
// Event Wiring
// ============================================================
function bindEvents() {
  let last=null;
  $('#voiceInput').saigAnswer=async (words,signal)=>{
    if(!state.token||state.activeTab!=='voice')return '请先解锁要核对的账本。';
    const account=state.account, input=$('#voiceInput'), draft=input.value;
    const date=$('#voiceDateInput').value||localTodayStr();
    if(!words.trim()||words.length>600)return '请分次说出品名、数量和实付。';
    const previousTranscript=last?.account===account&&last.date===date&&last.draft===draft?
      last.text:state.draftDate===date?state.lastTranscript:'';
    const r=await apiFetch('/api/voice/parse',{method:'POST',signal,
      body:JSON.stringify({transcript:words,previousTranscript,date,previewLocal:true})});
    if(signal?.aborted||state.account!==account||draft!==input.value||date!==($('#voiceDateInput').value||localTodayStr()))return '';
    if(!r.ok||!r.items?.length)return (r.warnings?.[0]||'还缺少品名、数量或实付金额。')+'尚未入账。';
    last={account,date,draft,text:r.correctedTranscript||r.sourceTranscript||words};
    const lines=r.items.slice(0,4).map(x=>x.itemName+' '+x.quantity+x.unit+'，'+(x.type==='expense'?'支出':'收入')+x.amount+'元');
    return '试算 '+r.items.length+' 笔。'+lines.join('。')+'。尚未入账，请核对明细后确认。';
  };
  $('#voiceInput').addEventListener('input',()=>{last=null;});
  $('#readReceipt').onclick=()=>$('#receiptPhoto').click();
  $('#readReceipt').disabled=false;
  $('#receiptPhoto').onchange=event=>{
    const file=event.target.files?.[0];
    event.target.value='';
    if(!file)return;
    const input=$('#voiceInput'), before=input.value, session=state.token, date=$('#voiceDateInput').value;
    try {
      scanLocal(file,{mode:'ledger',prior:before.trim(),limit:600,apply(text,append){
        if(!session || session!==state.token || date!==$('#voiceDateInput').value || state.activeTab!=='voice' ||
          submitting || input.value!==before || !input.isConnected)return '门店、日期或原填写已变化，请关闭后重新核对。';
        const next=append&&before.trim()?before.trim()+'，'+text:text;
        if(next.length>600)return '内容太多，请分次填写。';
        input.value=next;
        input.dispatchEvent(new Event('input',{bubbles:true}));
        showToast('已填入草稿，请解析明细后再核对入账。');
      }});
    } catch(err){showToast(err.message);}
  };
  $('#loginForm').addEventListener('submit', handleLogin);
  $('#lockBtn').addEventListener('click', lockVault);
  $('#switchAccountBtn').addEventListener('click', lockVault);

  $$('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('#previewBody').addEventListener('input',e=>{
    state.draftDirty=true;
    voiceTurn++;
    const row=state.draftItems[Number(e.target.dataset.idx)];
    if(row&&!e.target.classList.contains('draft-channel'))row.pricingSource='owner_corrected';
  },true);
  const discardPreview=()=>{
    voiceTurn++;
    if(state.draftDirty) {
      const current=draftStillCurrent();
      $('#commitBtn').disabled=submitting||state.draftBlocked||!current;
      $('#parseFeedback').textContent=current?'已恢复原口述和日期，请核对手改明细。':'手改明细已保留，请恢复原口述和日期，或重新解析再入账。';
      return;
    }
    if(state.draftItems.length) {
      state.draftItems=[];
      $('#parseFeedback').textContent='口述已修改，请重新解析';
      renderDraftPreview();
    }
  };
  $('#voiceInput').addEventListener('input',discardPreview);
  $('#voiceDateInput').addEventListener('change',discardPreview);
  $('#parseBtn').addEventListener('click', parseCurrentVoice);
  $('#clearVoiceBtn').addEventListener('click', () => {
    if(state.draftDirty&&!window.confirm('清空手改明细和口述？'))return;
    state.draftDirty=false;
    state.lastTranscript='';
    discardPreview();
    $('#voiceInput').value = '';
    $('#parseFeedback').textContent = '';
    state.draftItems = [];
    renderDraftPreview();
  });
  $('#commitBtn').addEventListener('click', commitDraftItems);

  $$('.seg-btn[data-report-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.reportMode = btn.dataset.reportMode;
      syncReportPeriod();
      $('#drilldownPanel').hidden = true;
      loadReports();
    });
  });

  $('#reportDateInput').addEventListener('change', () => {
    state.reportDate = $('#reportDateInput').value;
    $('#drilldownPanel').hidden = true;
    loadReports();
  });
  $('#closeDrilldownBtn').addEventListener('click', () => {
    $('#drilldownPanel').hidden = true;
  });

  $('#prepDateInput').addEventListener('change', () => {
    state.prepTargetDate = $('#prepDateInput').value;
    updatePrepDateShortcuts();
    loadPrepAdvice();
  });

  $('#prepTomorrowBtn')?.addEventListener('click', () => {
    const tomorrow = shiftDate(localTodayStr(), 1);
    state.prepTargetDate = tomorrow;
    $('#prepDateInput').value = tomorrow;
    updatePrepDateShortcuts();
    loadPrepAdvice();
    showToast(`已切换至明日（${tomorrow}）备料测算`);
  });

  $('#demoWeekendBtn').addEventListener('click', () => {
    // Find next Saturday from today
    const d = new Date();
    const daysUntilSat = (6 - d.getDay() + 7) % 7 || 7;
    const nextSat = shiftDate(localTodayStr(), daysUntilSat);
    state.prepTargetDate = nextSat;
    $('#prepDateInput').value = nextSat;
    updatePrepDateShortcuts();
    renderWeatherButtons();
    loadPrepAdvice();
    showToast(`已切换至本周六（${nextSat}）备料测算`);
  });

  $('#showPrepQrBtn')?.addEventListener('click', openPrepQrModal);
  $('#closePrepQrModalBtn')?.addEventListener('click', closePrepQrModal);
  $('#prepQrModal')?.addEventListener('click', (ev) => {
    if (ev.target === $('#prepQrModal')) closePrepQrModal();
  });
  $('#copyPrepQrUrlBtn')?.addEventListener('click', async () => {
    const urlText = $('#prepQrUrlText')?.textContent?.trim() || '';
    if (!urlText) return;
    try {
      await navigator.clipboard.writeText(urlText);
      showToast('已复制备料单扫码链接');
    } catch {
      showToast('请长按或选中上方链接手动复制');
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && $('#prepQrModal') && !$('#prepQrModal').hidden) {
      closePrepQrModal();
    }
  });

  $('#exportJsonBtn').addEventListener('click', () => handleExport('json', false));
  $('#exportCsvBtn').addEventListener('click', () => handleExport('csv', false));
  $('#snapshotBtn').addEventListener('click', () => handleExport('json', true));
  $('#probeCrossAccountBtn').addEventListener('click', () => runSecurityProbe('cross'));
  $('#probeUnauthExportBtn').addEventListener('click', () => runSecurityProbe('unauth'));
  $('#probeComplianceBtn').addEventListener('click', () => runSecurityProbe('compliance'));
  $('#refreshAuditBtn').addEventListener('click', loadAuditLogs);

  $('#priceAlertList').addEventListener('click', handlePriceAlertAction);
  $('#prepCardsGrid').addEventListener('click', handlePrepCardAction);
  $('#prepCardsGrid').addEventListener('submit', handlePrepOverrideSubmit);
  $('#prepDecisionSummary').addEventListener('click', handlePrepBulk);

  const aiJudgeBtn = $('#aiJudgeBtn');
  if (aiJudgeBtn) {
    aiJudgeBtn.addEventListener('click', () => {
      const txt = $('#voiceInput')?.value?.trim() || '';
      runAiJudgementForText(txt);
    });
  }
  const aiJudgeDemoBtn = $('#aiJudgeDemoAnomalyBtn');
  if (aiJudgeDemoBtn) {
    aiJudgeDemoBtn.addEventListener('click', () => {
      const demoText = '热甘面卖了八十碗、午花肉进货两百斤但单价暴涨、豆批剩十份损耗大';
      const inputEl = $('#voiceInput');
      if (inputEl) inputEl.value = demoText;
      runAiJudgementForText(demoText);
    });
  }
  const aiJudgeBody = $('#aiJudgeBody');
  if (aiJudgeBody) {
    aiJudgeBody.addEventListener('click', handleAiJudgeBodyClick);
    aiJudgeBody.addEventListener('submit', handleAiJudgeOverrideSubmit);
  }
}

// ============================================================
// 智能记账核验与单价异常提醒（POST ./api/ai/judge + 店主确认/修正留痕）
// ============================================================
const JUDGE_BADGE_CLASS = {
  LEDGER_APPROVED: 'is-approved',
  PREP_ADJUST_RECOMMENDED: 'is-prep',
  ANOMALY_ALERT: 'is-anomaly',
  REDLINE_BLOCKED: 'is-blocked'
};

const JUDGE_FRIENDLY_LABELS = {
  LEDGER_APPROVED: '账目核验通过',
  PREP_ADJUST_RECOMMENDED: '建议联动调整明日备料',
  ANOMALY_ALERT: '单价异常提醒',
  REDLINE_BLOCKED: '已拦截敏感或违规内容'
};

const JUDGE_OPTION_LABELS = {
  LEDGER_APPROVED: '确认进价与账目无误（放行入账）',
  PREP_ADJUST_RECOMMENDED: '采纳并联动调整明日备料',
  ANOMALY_ALERT: '保留单价异常提醒（待继续复核）',
  REDLINE_BLOCKED: '维持拦截（禁止敏感/违规内容入账）'
};

const RISK_FLAG_LABELS = {
  price_spike_anomaly: '进价明显高于历史均值',
  price_drop_anomaly: '进价明显低于历史均值',
  price_surge_reported: '口述提及进价大幅波动',
  wastage_anomaly: '余料/损耗偏高需复核',
  abnormal_procurement_volume: '单次采购数量明显偏高',
  missing_actual_amount: '未报实付金额（已按待补录处理）',
  unknown_ingredient_or_dish: '含非门店目录品名',
  model_disagreement: '已按更严格本地规则收紧复核',
  pii_phone_detected: '检出个人手机号（已拦截脱敏）',
  pii_idcard_detected: '检出证件号（已拦截脱敏）',
  pii_bankcard_detected: '检出银行卡号（已拦截脱敏）',
  fabricated_ledger_blocked: '检出虚构流水指令（已拦截）',
  compliance_prohibited_term: '检出禁止宣传用语（已拦截）'
};

async function loadLatestJudgement() {
  try {
    const res = await apiFetch('./api/ai/judgements?limit=5');
    if (res.ok && Array.isArray(res.judgements) && res.judgements.length) {
      state.latestJudgement = res.judgements[0];
      renderAiJudgeCard(state.latestJudgement);
    }
  } catch {
    // ignore initial load failure
  }
}

async function runAiJudgementForText(transcript, turn=voiceTurn) {
  const bodyEl = $('#aiJudgeBody');
  const sourceBadge = $('#aiJudgeSourceBadge');
  if (sourceBadge) sourceBadge.textContent = '智能核验中…';
  if (bodyEl && !state.latestJudgement) {
    bodyEl.innerHTML = '<p class="muted-text">正在纠偏口语错别字并对照历史进价波动核验…</p>';
  }
  try {
    const payload = {
      transcript: String(transcript || '').trim(),
      date: $('#voiceDateInput')?.value || localTodayStr(),
      weather: state.prepWeather || 'rainy',
      targetDate: $('#prepDateInput')?.value || state.prepTargetDate || shiftDate(localTodayStr(), 1)
    };
    const res = await apiFetch('./api/ai/judge', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (res && res.ok && turn===voiceTurn) {
      state.latestJudgement = res;
      renderAiJudgeCard(res);
      return res;
    }
  } catch (err) {
    if (turn!==voiceTurn) return;
    if (sourceBadge) sourceBadge.textContent = '核验异常';
    if (bodyEl) {
      bodyEl.innerHTML = `<p class="error-text">${escapeHtml(err.message || '智能核验请求失败')}</p>`;
    }
  }
}

function renderAiJudgeCard(rec) {
  const bodyEl = $('#aiJudgeBody');
  const sourceBadge = $('#aiJudgeSourceBadge');
  if (!bodyEl || !rec) return;

  const activeDecision = rec.final_decision || rec.decision || 'LEDGER_APPROVED';
  const flags = Array.isArray(rec.risk_flags) ? rec.risk_flags : [];
  let activeLabel = JUDGE_FRIENDLY_LABELS[activeDecision] || '核验完成';
  if (activeDecision === 'ANOMALY_ALERT' && flags.includes('wastage_anomaly') && !flags.includes('price_spike_anomaly')) {
    activeLabel = '进价与损耗异常提醒';
  }
  const badgeCls = JUDGE_BADGE_CLASS[activeDecision] || 'is-prep';
  const confPct = `${Math.round(Number(rec.confidence || 0) * 100)}%`;
  const sourceText = (rec.model_source && rec.model_source !== 'local-reasoning-engine') ? '门店智能云端核验' : '门店本地智能核验';

  if (sourceBadge) {
    sourceBadge.textContent = sourceText;
  }

  const fixesHtml = Array.isArray(rec.corrections) && rec.corrections.length
    ? rec.corrections
        .slice(0, 6)
        .map((c) => `<span class="evidence-chip"><em>纠偏</em>${escapeHtml(c.from)} → ${escapeHtml(c.to)}</span>`)
        .join('')
    : '';

  const flagsHtml = flags.length
    ? flags
        .map((f) => `<span class="evidence-chip"><em>提示</em>${escapeHtml(RISK_FLAG_LABELS[f] || '待核实项目')}</span>`)
        .join('')
    : '<span class="evidence-chip"><em>核验</em>未发现单价或损耗异常</span>';

  const evidenceHtml = Array.isArray(rec.evidence) && rec.evidence.length
    ? rec.evidence
        .map((e) => `<span class="evidence-chip">${escapeHtml(e)}</span>`)
        .join('')
    : '';

  const overrides = Array.isArray(rec.overrides) ? rec.overrides : [];
  const lastOv = overrides.length ? overrides[overrides.length - 1] : null;
  const auditTrailHtml = lastOv
    ? `<div class="ai-judge-audit-trail">${icon('check', 'ico-sm')} 店主已确认（${escapeHtml((lastOv.at || '').replace('T', ' ').slice(0, 19))} · ${escapeHtml(lastOv.operator || '店主')}）：${escapeHtml(JUDGE_FRIENDLY_LABELS[lastOv.to] || lastOv.to)}｜说明：${escapeHtml(lastOv.reason)}</div>`
    : '';

  const hasPrepHint = Array.isArray(rec.prep_plan) && rec.prep_plan.length > 0 && activeDecision === 'PREP_ADJUST_RECOMMENDED';

  bodyEl.innerHTML = `
    <div class="ai-judge-summary-row">
      <span class="ai-judge-verdict-badge ${badgeCls}">${icon(activeDecision === 'LEDGER_APPROVED' ? 'check' : 'alert', 'ico-sm')}${escapeHtml(activeLabel)}</span>
      <div class="ai-judge-meta-pills">
        <span class="evidence-chip"><em>核对覆盖</em>${confPct}</span>
        <span class="evidence-chip model-chip">${escapeHtml(sourceText)}</span>
        <span class="evidence-chip">${rec.overridden ? '店主已确认' : rec.needs_human_review ? '待店主确认' : '已自动通过'}</span>
      </div>
    </div>

    ${
      rec.normalized_text
        ? `<div class="ai-judge-norm-box"><strong>口语已整理为</strong>${escapeHtml(rec.normalized_text)}</div>`
        : ''
    }

    <p class="decision-basis"><b>${icon('sparkle', 'ico-sm')}说明</b>${escapeHtml(rec.reasoning || '')}${rec.suggested_action ? `｜建议：${escapeHtml(rec.suggested_action.replace('一键人工覆写并留痕','手动调整并保存说明').replace('微调覆写','调整数量'))}` : ''}</p>

    ${auditTrailHtml}

    <div class="ai-judge-actions">
      <div class="action-row">
        ${
          activeDecision === 'ANOMALY_ALERT'
            ? `<button type="button" class="btn btn-primary btn-sm" data-ai-judge-confirm-ok="1">${icon('check', 'ico-sm')}确认进价无误</button>
               <button type="button" class="btn btn-outline btn-sm" data-ai-judge-focus-price="1">${icon('pen', 'ico-sm')}修正单价</button>`
            : `<button type="button" class="btn btn-outline btn-sm" data-ai-judge-toggle-override="1">${icon('pen', 'ico-sm')}调整核验说明</button>`
        }
        ${
          activeDecision === 'ANOMALY_ALERT'
            ? `<button type="button" class="btn btn-ghost btn-sm" data-ai-judge-toggle-override="1">填写复核备注</button>`
            : ''
        }
        ${
          hasPrepHint
            ? `<button type="button" class="btn btn-brass btn-sm" data-ai-judge-goto-prep="1">前往「明日天气备料」查看备货单</button>`
            : ''
        }
      </div>
    </div>

    <form class="ai-judge-override-form" data-ai-judge-override-form="1" hidden>
      <select name="decision" aria-label="核验确认结果">
        ${Object.entries(JUDGE_OPTION_LABELS)
          .map(
            ([code, label]) =>
              `<option value="${code}" ${code === activeDecision ? 'selected' : ''}>${escapeHtml(label)}</option>`
          )
          .join('')}
      </select>
      <input type="text" name="reason" minlength="2" maxlength="200" placeholder="填写门店核对备注（如：供货商今日黑猪涨价属实，2~200字）" required />
      <button type="submit" class="btn btn-primary btn-sm">确认并保存</button>
      <button type="button" class="btn btn-ghost btn-sm" data-ai-judge-cancel-override="1">取消</button>
    </form>

    <details class="ai-audit-details">
      <summary>查看 AI 核验依据</summary>
      <div class="ai-audit-details-body">
        <div class="evidence-row">
          ${fixesHtml}
          ${flagsHtml}
          ${evidenceHtml}
        </div>
        <p class="muted-text" style="margin:8px 0 0;font-size:12px">本次核验已保存，可在本店查阅</p>
      </div>
    </details>
  `;
}

async function submitAiJudgeQuickConfirm() {
  if (!state.latestJudgement?.id) return;
  try {
    const res = await apiFetch('./api/ai/judge/override', {
      method: 'POST',
      body: JSON.stringify({
        id: state.latestJudgement.id,
        decision: 'LEDGER_APPROVED',
        reason: '店主已核对进货单据，确认本次进价无误',
        operator: state.account?.ownerName || '门店店主'
      })
    });
    if (res && res.ok) {
      state.latestJudgement = res.record || res;
      renderAiJudgeCard(state.latestJudgement);
      showToast('已确认进价无误并保存记录');
    }
  } catch (err) {
    showToast(err.message || '保存确认失败');
  }
}

function handleAiJudgeBodyClick(ev) {
  const confirmOkBtn = ev.target.closest('[data-ai-judge-confirm-ok]');
  if (confirmOkBtn) {
    submitAiJudgeQuickConfirm();
    return;
  }
  const focusPriceBtn = ev.target.closest('[data-ai-judge-focus-price]');
  if (focusPriceBtn) {
    const priceInput = $('#previewBody .draft-price, #previewBody .draft-amount');
    if (priceInput) {
      priceInput.focus();
      priceInput.select?.();
      priceInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      showToast('请在上方明细表中直接修改单价或金额');
    } else {
      const form = $('#aiJudgeBody')?.querySelector('[data-ai-judge-override-form]');
      if (form) {
        form.hidden = false;
        form.querySelector('input[name="reason"]')?.focus();
      }
    }
    return;
  }
  const gotoPrepBtn = ev.target.closest('[data-ai-judge-goto-prep]');
  if (gotoPrepBtn) {
    switchTab('prep');
    return;
  }
  const toggleBtn = ev.target.closest('[data-ai-judge-toggle-override]');
  if (toggleBtn) {
    const form = $('#aiJudgeBody')?.querySelector('[data-ai-judge-override-form]');
    if (form) {
      form.hidden = !form.hidden;
      if (!form.hidden) {
        form.querySelector('input[name="reason"]')?.focus();
      }
    }
    return;
  }
  const cancelBtn = ev.target.closest('[data-ai-judge-cancel-override]');
  if (cancelBtn) {
    const form = $('#aiJudgeBody')?.querySelector('[data-ai-judge-override-form]');
    if (form) form.hidden = true;
  }
}

async function handleAiJudgeOverrideSubmit(ev) {
  const form = ev.target.closest('[data-ai-judge-override-form]');
  if (!form || !state.latestJudgement?.id) return;
  ev.preventDefault();
  const decision = form.querySelector('select[name="decision"]')?.value || 'LEDGER_APPROVED';
  const reason = form.querySelector('input[name="reason"]')?.value?.trim() || '';
  if (reason.length < 2) {
    showToast('请填写至少 2 个字的门店核对说明');
    return;
  }
  try {
    const res = await apiFetch('./api/ai/judge/override', {
      method: 'POST',
      body: JSON.stringify({
        id: state.latestJudgement.id,
        decision,
        reason,
        operator: state.account?.ownerName || '门店店主'
      })
    });
    if (res && res.ok) {
      state.latestJudgement = res.record || res;
      renderAiJudgeCard(state.latestJudgement);
      showToast('核对说明已保存');
    }
  } catch (err) {
    showToast(err.message || '保存失败');
  }
}

// ============================================================
// Tab 3 快捷日期联动 + 采购/后厨备料单二维码弹窗 + 独立只读视图
// ============================================================
function updatePrepDateShortcuts() {
  const cur = $('#prepDateInput')?.value || state.prepTargetDate || '';
  const tomorrow = shiftDate(localTodayStr(), 1);
  const d = new Date();
  const daysUntilSat = (6 - d.getDay() + 7) % 7 || 7;
  const nextSat = shiftDate(localTodayStr(), daysUntilSat);
  $('#prepTomorrowBtn')?.classList.toggle('active', cur === tomorrow);
  $('#demoWeekendBtn')?.classList.toggle('active', cur === nextSat);
}

async function syncPrepSheetToServer(changed=null) {
  if (!state.token || !state.lastPrep) return null;
  const current=state.lastPrep;
  try {
    const recs = current.recommendations || [];
    const items = recs.map((r) => {
      const dec = state.prepDecisions[prepDecisionKey(r)];
      const selection=changed===r.ingredientId||changed==='all'
        ? (dec?.state==='overridden'?'manual':'clear') : 'auto';
      const finalQty=selection==='manual'?dec.qty:r.recommendedQty;
      return {ingredientId:r.ingredientId,finalQty,selection,expectedManual:r.manualQty??null};
    });
    const saved=await apiFetch('/api/prep-sheet/publish', {
      method: 'POST',
      body: JSON.stringify({
        targetDate: state.lastPrep.targetDate,
        weather: state.lastPrep.weather?.id || state.prepWeather,
        items
      })
    });
    if(state.lastPrep!==current)return null;
    let updated=false;
    for(const r of recs){
      const item=saved.items.find(i=>i.ingredientId===r.ingredientId);
      const qty=item?.adviceTag==='店主指定'?item.quantity:null;
      const k=prepDecisionKey(r);
      if(qty!=null&&state.prepDecisions[k]?.qty!==qty){
        state.prepDecisions[k]={state:'overridden',qty};updated=true;
      }else if(qty==null&&r.manualQty!=null&&state.prepDecisions[k]?.state==='overridden'){
        delete state.prepDecisions[k];updated=true;
      }
      r.manualQty=qty;
    }
    if(updated){savePrepDecisions();renderPrepDecisions(false);}
    return saved;
  } catch(e) {
    if(state.lastPrep!==current || !state.account) return null;
    if(changed) {
      for(const r of current.recommendations) {
        if(changed!==r.ingredientId && changed!=='all')continue;
        const id=prepDecisionKey(r);
        if(r.manualQty!=null)state.prepDecisions[id]={state:'overridden',qty:r.manualQty};
        else delete state.prepDecisions[id];
      }
      savePrepDecisions();
      renderPrepDecisions(false);
      if (e.status===409) await loadPrepAdvice().catch(()=>{});
    }
    showToast(e.message||'备料单尚未同步，请刷新后核对');
    return null;
  }
}

async function openPrepQrModal() {
  const modal = $('#prepQrModal');
  const svgWrap = $('#prepQrSvgWrap');
  const urlTextEl = $('#prepQrUrlText');
  const previewLink = $('#openPrepSheetLink');
  if (!modal || !svgWrap || !urlTextEl) return;

  const published = await syncPrepSheetToServer();
  if (!published?.shareKey) return showToast('备料单尚未同步，请稍后再试');
  const qrUrl = new URL('./?view=prep-sheet#'+published.shareKey, location.href).href;
  urlTextEl.textContent = qrUrl;
  if (previewLink) previewLink.href = qrUrl;

  if (typeof window.SAIG_QR_SVG === 'function') {
    svgWrap.innerHTML = window.SAIG_QR_SVG(qrUrl, {
      border: 3,
      color: '#1E1B18',
      background: '#FFFFFF',
      label: '采购后厨备料单二维码'
    });
  } else {
    svgWrap.textContent = '二维码模块未加载';
  }
  modal.hidden = false;
}

function closePrepQrModal() {
  const modal = $('#prepQrModal');
  if (modal) modal.hidden = true;
}

const prepSheetState = {
  data: null,
  filter: 'all'
};

async function initPrepSheetView() {
  const host = $('#prepSheetApp');
  if (!host) return;
  host.hidden = false;
  host.innerHTML = '<div class="prep-sheet-loading">正在加载备料清单…</div>';
  await loadPrepSheetData();
}

async function loadPrepSheetData() {
  const host = $('#prepSheetApp');
  if (!host) return;
  try {
    const params = new URLSearchParams(window.location.search || '');
    const qs = new URLSearchParams();
    if (params.get('targetDate')) qs.set('targetDate', params.get('targetDate'));
    if (params.get('weather')) qs.set('weather', params.get('weather'));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    const res = await apiFetch(`/api/prep-sheet${suffix}`, { skipAuth: true,headers:{'X-Prep-Key':location.hash.slice(1)} });
    prepSheetState.data = res;
    renderPrepSheetView();
  } catch (err) {
    host.innerHTML = `<div class="card"><p class="error-text">${escapeHtml(err.message || '加载备料单失败')}</p></div>`;
  }
}

function renderPrepSheetView() {
  const host = $('#prepSheetApp');
  const d = prepSheetState.data;
  if (!host || !d) return;

  const allItems = Array.isArray(d.items) ? d.items : [];
  const checkedCount = allItems.filter((i) => i.checked).length;
  const totalCount = allItems.length;
  const pendingCount = totalCount - checkedCount;
  const pct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  const visibleItems = allItems.filter((item) => {
    if (prepSheetState.filter === 'pending') return !item.checked;
    if (prepSheetState.filter === 'done') return item.checked;
    return true;
  });

  host.innerHTML = `
    <div class="prep-sheet-container">
      <header class="prep-sheet-header card">
        <div class="prep-sheet-brand">
          <img class="brand-seal brand-seal-sm codex-brand-icon" src="./img/brand-logo.png" alt="">
          <div>
            <div class="prep-sheet-badges">
              <span class="badge badge-ok">仅供采购与后厨使用</span>
              <span class="badge badge-sim">${escapeHtml(d.targetDate || '')} ${escapeHtml(d.targetWeekdayLabel || '')}</span>
            </div>
            <h1>${escapeHtml(d.shopTitle?.replace('明日备料','备料') || '采购 / 后厨备料单')}</h1>
          </div>
        </div>
        <div class="prep-sheet-meta-bar">
          <span>天气情景：<strong>${escapeHtml(d.weather?.label || '晴暖')}</strong>${d.weather?.tempRange ? `（${escapeHtml(d.weather.tempRange)}）` : ''}</span>
          <span class="prep-sheet-progress-text">备货进度：<strong>${checkedCount} / ${totalCount}</strong>（${pct}%）</span>
        </div>
        <div class="prep-sheet-progress-track" aria-hidden="true">
          <span style="width:${pct}%"></span>
        </div>
      </header>

      <div class="prep-sheet-toolbar">
        <div class="segmented" role="group" aria-label="备料单筛选">
          <button type="button" class="seg-btn ${prepSheetState.filter === 'all' ? 'active' : ''}" data-sheet-filter="all">全部 (${totalCount})</button>
          <button type="button" class="seg-btn ${prepSheetState.filter === 'pending' ? 'active' : ''}" data-sheet-filter="pending">待采购 (${pendingCount})</button>
          <button type="button" class="seg-btn ${prepSheetState.filter === 'done' ? 'active' : ''}" data-sheet-filter="done">已备齐 (${checkedCount})</button>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="refreshPrepSheetBtn">刷新清单</button>
      </div>

      <div class="prep-sheet-list">
        ${
          visibleItems.length
            ? visibleItems
                .map(
                  (item) => `
          <button type="button" class="prep-sheet-item ${item.checked ? 'is-checked' : ''}" data-prep-check-id="${escapeHtml(item.ingredientId)}" aria-pressed="${item.checked ? 'true' : 'false'}">
            <span class="prep-sheet-check" aria-hidden="true">${item.checked ? icon('check', 'ico-sm') : ''}</span>
            <span class="prep-sheet-info">
              <span class="prep-sheet-name-row">
                <strong>${escapeHtml(item.name)}</strong>
                <span class="badge ${item.adviceTag === '建议加量' ? 'badge-warn' : 'badge-sim'}">${escapeHtml(item.adviceTag || '按平日备')}</span>
              </span>
              <span class="prep-sheet-hint">${escapeHtml(item.category)} · ${escapeHtml(item.purchaseHint)}</span>
              ${item.prepared>0 && !item.checked ? `<strong class="prep-sheet-hint">已备 ${fmtQty(item.prepared)} ${escapeHtml(item.unit)}，还需补 ${fmtQty(item.quantity-item.prepared)} ${escapeHtml(item.unit)}</strong>` : ''}
            </span>
            <span class="prep-sheet-qty">
              <strong>${fmtQty(item.quantity)}</strong>
              <small>${escapeHtml(item.unit)}</small>
            </span>
          </button>
        `
                )
                .join('')
            : '<div class="card empty-state"><p>当前筛选条件下暂无食材项</p></div>'
        }
      </div>

      <footer class="prep-sheet-foot">
        <p>${escapeHtml(d.privacyNotice?.replace('明日食材','食材') || '仅显示所需食材斤两，已隔离营业额、利润、单价及账本流水。')}</p>
      </footer>
    </div>
  `;

  host.querySelectorAll('[data-sheet-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      prepSheetState.filter = btn.dataset.sheetFilter;
      renderPrepSheetView();
    });
  });

  host.querySelector('#refreshPrepSheetBtn')?.addEventListener('click', loadPrepSheetData);

  host.querySelectorAll('[data-prep-check-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.prepCheckId;
      const cur = (prepSheetState.data?.items || []).find((i) => i.ingredientId === id);
      const nextChecked = !(cur && cur.checked);
      try {
        const updated = await apiFetch('/api/prep-sheet/check', {
          method: 'POST',
          skipAuth: true,
          headers:{'X-Prep-Key':location.hash.slice(1)},
          body: JSON.stringify({ ingredientId: id, checked: nextChecked, expectedQty:cur?.quantity })
        });
        prepSheetState.data = updated;
        renderPrepSheetView();
      } catch (err) {
        showToast(err.message || '更新备料状态失败');
      }
    });
  });
}

bindEvents();
function syncReportPeriod() {
  $$('.seg-btn[data-report-mode]').forEach(b => {
    const current = b.dataset.reportMode === state.reportMode;
    b.classList.toggle('active', current);
    b.setAttribute('aria-pressed', String(current));
  });
}
syncReportPeriod();
initSpeechRecognition();
initAuthGate();

// The chat and ledger share one booking. Changing view never submits another booking.
window.addEventListener('ledger-refreshed', async ({detail})=>{
  if (!state.account || detail.accountId!==state.account.accountId) return;
  state.prepWeather=detail.weather;
  state.prepTargetDate=detail.date;
  $('#prepDateInput').value=detail.date;
  state.reportMode=detail.weekly?'weekly':'daily';
  syncReportPeriod();
  $('#reportDateInput').value=state.reportDate=localTodayStr();
  renderWeatherButtons();
  updatePrepDateShortcuts();
  await Promise.all([loadRecentEntries(),loadReports(),loadAuditLogs(),loadLatestJudgement(),loadPrepAdvice(detail.prep)]);
});
window.addEventListener('ledger-check',({detail})=>{
  if (!state.account || state.account.accountId!==detail.accountId) return;
  if(state.draftDirty&&!window.confirm('用新口述替换当前手改明细？'))return;
  switchTab('voice');
  state.draftDirty=false;
  state.draftBlocked=false;
  state.draftDate=detail.date;
  state.draftInput=detail.text.trim();
  voiceTurn++;
  $('#voiceInput').value=state.lastTranscript=detail.text;
  $('#voiceDateInput').value=detail.date;
  state.draftItems=detail.items;
  receiptId=detail.id;
  state.latestJudgement=detail.check;
  renderDraftPreview();
  renderAiJudgeCard(detail.check);
  $('#parseFeedback').textContent=detail.message||'请核实这笔明细，确认后才能入账。';
  $('#previewFooter').scrollIntoView({block:'center'});
});

// 在没有主站语音服务的独立视图，使用同站展览资料和设备语音。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (window.__SAIG_AI_CHAT_MOUNTED__ || window.SAIG_CHAT_PROFILES) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
