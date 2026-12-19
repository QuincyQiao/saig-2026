import './dialogue.js';
import { answerMetrics, selectAudience, writingPreferences } from './audience.mjs';
import {apiRequest,StoreEvents,allowView,enableWorkspace,freshKey,rememberCard} from './store-session.mjs';
import { qrSvg } from './qr.mjs';

const urlParams = new URLSearchParams(window.location.search);
const rawView = urlParams.get('view');
const VIEW = ['stage','merchant','customer','enroll'].includes(rawView) ? rawView
  : (innerWidth<=680 && !urlParams.has('mode') ? 'enroll' : 'stage');
const EMBED = urlParams.get('embed') === '1' || urlParams.has('embed');
const PREVIEW = VIEW==='customer' && EMBED && urlParams.get('preview')==='1';
const MEMBER_PARAM = (urlParams.get('member') || '').trim();

document.body.dataset.view = VIEW;
document.body.dataset.embed = EMBED ? '1' : '0';

const appState = {
  data: null,
  windowDays: 30,
  activeTab: 'analytics',
  phoneSubTab: 'coupons', // 'coupons' | 'inbox' | 'points'
  selectedMemberId: MEMBER_PARAM || null,
  selectedMemberDetail: null,
  customerDetail: null,
  memberFilter: 'all',
  memberSearch: '',
  activeDrilldown: null,
  posCart: [],
  posVerifiedCoupon: null,
  composerCompliance: { ok: false, violations: [], message: '' },
  stagePhoneMode: 'card', // 'card' | 'enroll'
  stageMemberId: MEMBER_PARAM || null,
  stageMembers: [],
  lanInfo: null,
  aiJudgement: null,
  aiJudgementLoading: false,
  aiJudgementMemberId: null,
  aiOverrideOpen: false,
  aiHistory: [],
  aiHistoryMeta: { total: 0, overrideCount: 0 }
};

/* 精致内联 SVG 图标（线宽 1.65 · 圆角线帽） */
const ICON_PATHS = {
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  shield: '<path d="M12 3.5 5 6.5v5c0 4.4 3 7.8 7 9 4-1.2 7-4.6 7-9v-5z"/><path d="m9 12 2.2 2.2L15.5 10"/>',
  shieldX: '<path d="M12 3.5 5 6.5v5c0 4.4 3 7.8 7 9 4-1.2 7-4.6 7-9v-5z"/><path d="m9.7 9.7 4.6 4.6M14.3 9.7l-4.6 4.6"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  gift: '<rect x="4" y="9.5" width="16" height="10.5" rx="1.5"/><path d="M3.5 9.5h17M12 9.5V20"/><path d="M12 9.5C10.8 6.6 7.5 5.6 7.5 7.8c0 1.2 1.6 1.7 4.5 1.7 2.9 0 4.5-.5 4.5-1.7 0-2.2-3.3-1.2-4.5 1.7z"/>',
  repeat: '<path d="M4.5 11a7.5 7.5 0 0 1 13-4.6L19.5 8.5"/><path d="M19.5 4v4.5H15"/><path d="M19.5 13a7.5 7.5 0 0 1-13 4.6L4.5 15.5"/><path d="M4.5 20v-4.5H9"/>',
  receipt: '<path d="M6 3.5h12v17l-3-1.8-3 1.8-3-1.8-3 1.8z"/><path d="M9 8.5h6M9 12h6M9 15.5h3"/>',
  ticket: '<path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z"/><path d="M14.5 6.5v11" stroke-dasharray="1.6 2.4"/>',
  bell: '<path d="M9.8 19.5a2.3 2.3 0 0 0 4.4 0"/><path d="M6 16.5h12l-1.3-2.2V10a4.7 4.7 0 0 0-9.4 0v4.3z"/>',
  bellOff: '<path d="M9.8 19.5a2.3 2.3 0 0 0 4.4 0"/><path d="M7.4 7.6A4.7 4.7 0 0 0 7.3 10v4.3L6 16.5h10.5"/><path d="M16.7 12.5V10a4.7 4.7 0 0 0-6.8-4.2"/><path d="M4.5 4.5l15 15"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  coins: '<ellipse cx="10" cy="7.5" rx="5.5" ry="2.5"/><path d="M4.5 7.5v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5v-4"/><path d="M8.5 16.3c.5.1 1 .2 1.5.2 3 0 5.5-1.1 5.5-2.5"/><path d="M15.5 10.6c2.3.3 4 1.2 4 2.4v4c0 1.4-2.5 2.5-5.5 2.5-2.1 0-3.9-.5-4.8-1.3"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  chart: '<path d="M4 20h16"/><path d="M7 16.5v-5M12 16.5V7M17 16.5v-8"/>',
  chevron: '<path d="m9.5 6 6 6-6 6"/>',
  message: '<path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v8.5A1.5 1.5 0 0 1 19 17h-8l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5z"/>',
  pen: '<path d="M4.5 19.5h4l10-10-4-4-10 10z"/><path d="m13 7 4 4"/>',
  layers: '<path d="m12 4 8.5 4.5L12 13 3.5 8.5z"/><path d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path d="m3.5 16.5 8.5 4.5 8.5-4.5"/>',
  cpu: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/><path d="M10 10h4v4h-4z"/><path d="M9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3"/>',
  qr: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><path d="M14 14h2.5v2.5H14zM18 14h2.5v2.5H18zM14 18h2.5v2.5H14zM18 18h2.5v2.5H18z"/>'
};

function icon(name, cls = 'i') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function fmtMoney(val) {
  const n = Number(val) || 0;
  return `¥${n.toFixed(2)}`;
}

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(Date.parse(iso) + 8 * 3600000);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16).replace('T', ' ');
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(Date.parse(iso) + 8 * 3600000);
  if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

function toast(msg, type = 'info') {
  const stack = document.getElementById('toastStack');
  if (!stack) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3600);
}

async function api(url, options = {}) {
  const init = {
    headers: { 'Content-Type': 'application/json' },
    ...options
  };
  if (init.body && typeof init.body !== 'string') {
    init.body = JSON.stringify(init.body);
  }
  const resp = await apiRequest(url, init);
  const data = await resp.json().catch(() => ({ ok: false, reason: '响应解析失败' }));
  return { status: resp.status, ok: resp.ok, data };
}

function consentBadgeHtml(member) {
  if (member.status === 'unsubscribed') {
    return `<span class="badge badge-danger">${icon('bellOff')}已退订 · 禁发</span>`;
  }
  if (!member.consent || member.consentChannel === 'none') {
    return `<span class="badge badge-neutral">${icon('lock')}未授权 · 禁发</span>`;
  }
  if (member.canSendReminder === false) return `<span class="badge badge-neutral">${icon('clock')}频次已满</span>`;
  if (member.consentChannel === 'wechat') {
    return `<span class="badge badge-jade">${icon('check')}已授权 · 微信通知</span>`;
  }
  return `<span class="badge badge-amber">${icon('check')}已授权 · 短信提醒</span>`;
}

function connectSse(url, onEvent, onStatus) {
  if (typeof EventSource === 'undefined') return null;
  let es = null;
  let reconnectTimer = null;
  let lastPing = Date.now();
  const events = [
    'hello',
    'ping',
    'member_enrolled',
    'member_unsubscribed',
    'member_resubscribed',
    'member_replied',
    'order_created',
    'coupons_issued',
    'template_updated',
    'reminder_sent',
    'reminders_batch',
    'compliance_logged',
    'demo_reset'
  ];

  function open() {
    if (es) es.close();
    clearTimeout(reconnectTimer);
    lastPing = Date.now();
    es = new StoreEvents(url);
    for (const evName of events) {
      es.addEventListener(evName, (ev) => {
        lastPing = Date.now();
        if (evName === 'ping') {
          onStatus?.(true);
          return;
        }
        let payload = {};
        try { payload = JSON.parse(ev.data || '{}'); } catch {}
        if (evName === 'hello') onStatus?.(true);
        onEvent(evName, payload);
      });
    }
    es.onerror = () => {
      onStatus?.(false);
      if (es && es.readyState === EventSource.CLOSED) {
        reconnectTimer = setTimeout(open, 2000);
      }
    };
  }

  const watcher = setInterval(() => {
    if (Date.now() - lastPing > 38000) {
      onStatus?.(false);
      open();
    }
  }, 6000);
  open();
  return () => {
    clearInterval(watcher);
    clearTimeout(reconnectTimer);
    es?.close();
  };
}

function syncRootVisibility() {
  const stageEl = document.getElementById('stageShell');
  const topbarEl = document.getElementById('merchantTopbar');
  const wsEl = document.getElementById('workspace');
  const custEl = document.getElementById('customerView');
  const enrollEl = document.getElementById('enrollView');

  stageEl?.classList.toggle('hidden', VIEW !== 'stage');
  topbarEl?.classList.toggle('hidden', VIEW !== 'merchant' || EMBED);
  wsEl?.classList.toggle('hidden', VIEW !== 'merchant');
  custEl?.classList.toggle('hidden', VIEW !== 'customer');
  enrollEl?.classList.toggle('hidden', VIEW !== 'enroll');

  if (VIEW === 'merchant') {
    const backBtn = document.getElementById('btnBackToStage');
    if (backBtn) backBtn.classList.toggle('hidden', EMBED);
  }
}

/* ========================================================================
   视图 1：双端协同联演指挥台（?view=stage）
   ======================================================================== */
function buildStageUrl(query) {
  return `./${query}`;
}

function getBaseAppPath() {
  return new URL('./', window.location.href).pathname;
}

function initialMember(members) {
  return members.find(m=>m.id===MEMBER_PARAM) || members.find(m=>m.canSendReminder) || members[0];
}

async function loadStageMembers() {
  const res = await api('./api/state?windowDays=30');
  if (!res.ok) return;
  appState.stageMembers = res.data.members || [];
  renderStageMemberSelect();
}

function renderStageMemberSelect() {
  const sel = document.getElementById('stageMemberSelect');
  if (!sel) return;
  const members = appState.stageMembers || [];
  if (!members.some((m) => m.id === appState.stageMemberId)) {
    const fallback = initialMember(members);
    if (fallback) appState.stageMemberId = fallback.id;
  }
  sel.innerHTML = members
    .map((m) => {
      const statusTxt = m.status === 'unsubscribed' ? '已退订' : m.consent ? '已授权' : '未授权';
      return `<option value="${escapeHtml(m.id)}" ${m.id === appState.stageMemberId ? 'selected' : ''}>${escapeHtml(
        m.nickname
      )} (${escapeHtml(m.id)} · ${statusTxt} · ${m.pointsBalance}分)</option>`;
    })
    .join('');
}

function updateStageCustomerFrame(mode = appState.stagePhoneMode, memberId = appState.stageMemberId) {
  appState.stagePhoneMode = mode;
  appState.stageMemberId = memberId;
  const frame = document.getElementById('stageCustomerFrame');
  const tag = document.getElementById('stagePhoneTag');
  if (!frame) return;

  const targetSrc =
    mode === 'enroll'
      ? buildStageUrl('?view=enroll&embed=1')
      : buildStageUrl(`?view=customer&member=${encodeURIComponent(memberId)}&embed=1&preview=1`);

  if (frame.getAttribute('src') !== targetSrc) {
    frame.setAttribute('src', targetSrc);
  }
  if (tag) {
    tag.textContent = mode === 'enroll' ? '自愿入会' : '会员卡预览 · 只读';
  }
  document.querySelectorAll('[data-stage-phone]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.stagePhone === mode);
  });
}

async function openQrModal() {
  const dialog = document.getElementById('qrDialog');
  const bodyEl = document.getElementById('qrDialogBody');
  if (!dialog || !bodyEl) return;

  if (!appState.lanInfo && location.pathname==='/' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) {
    const lanRes = await api('./api/lan');
    if (lanRes.ok) appState.lanInfo = lanRes.data;
  }

  const basePath = getBaseAppPath();
  const lanUrls = basePath==='/' ? appState.lanInfo?.urls || [] : [];
  const defaultOrigin = lanUrls[0] || window.location.origin;
  const enrollUrl = `${defaultOrigin}${basePath}?view=enroll`;
  const customerUrl = `${defaultOrigin}${basePath}?view=customer&member=${encodeURIComponent(appState.stageMemberId)}`;

  const lanOptionsHtml =
    lanUrls.length > 0
      ? `
      <div class="qr-lan-bar">
        <label for="qrOriginSelect">扫码局域网入口</label>
        <select id="qrOriginSelect" class="input input-sm">
          ${lanUrls.map((u) => `<option value="${escapeHtml(u)}">${escapeHtml(u)}（局域网直连）</option>`).join('')}
          <option value="${escapeHtml(window.location.origin)}">${escapeHtml(window.location.origin)}（当前地址）</option>
        </select>
      </div>
    `
      : `<div class="qr-lan-bar"><span class="muted-line">扫一扫，在自己的手机上领卡</span></div>`;

  bodyEl.innerHTML = `
    ${lanOptionsHtml}
    <div class="saig-qr-grid" id="qrCardsGrid">
      <div class="saig-qr-card is-primary-qr">
        <span class="pill pill-guard">手机扫码</span>
        <h4>顾客一步自愿入会</h4>
        <div class="qr-svg-box" id="qrSvgEnroll">${qrSvg(enrollUrl, { label: '扫码一步入会二维码' })}</div>
        <code hidden id="qrUrlEnroll">${escapeHtml(enrollUrl)}</code>
        <div class="qr-card-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-copy-target="qrUrlEnroll">复制入会链接</button>
          <a class="btn btn-ghost btn-sm" href="./?view=enroll" target="_blank" rel="noopener">新窗口打开</a>
        </div>
      </div>
      <div hidden class="saig-qr-card">
        <span class="pill pill-sim">当前演示熟客 · ${escapeHtml(appState.stageMemberId)}</span>
        <h4>顾客独立熟客卡</h4>
        <div class="qr-svg-box" id="qrSvgCustomer">${qrSvg(customerUrl, { label: '顾客熟客卡二维码' })}</div>
        <code id="qrUrlCustomer">${escapeHtml(customerUrl)}</code>
        <div class="qr-card-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-copy-target="qrUrlCustomer">复制熟客卡链接</button>
          <a class="btn btn-ghost btn-sm" href="./?view=customer&member=${encodeURIComponent(appState.stageMemberId)}" target="_blank" rel="noopener">新窗口打开</a>
        </div>
      </div>
    </div>
  `;

  const originSel = document.getElementById('qrOriginSelect');
  if (originSel) {
    originSel.addEventListener('change', () => {
      const origin = originSel.value;
      const nextEnroll = `${origin}${basePath}?view=enroll`;
      const nextCust = `${origin}${basePath}?view=customer&member=${encodeURIComponent(appState.stageMemberId)}`;
      document.getElementById('qrSvgEnroll').innerHTML = qrSvg(nextEnroll, { label: '扫码一步入会二维码' });
      document.getElementById('qrUrlEnroll').textContent = nextEnroll;
      document.getElementById('qrSvgCustomer').innerHTML = qrSvg(nextCust, { label: '顾客熟客卡二维码' });
      document.getElementById('qrUrlCustomer').textContent = nextCust;
    });
  }

  bodyEl.querySelectorAll('[data-copy-target]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.copyTarget);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent);
        toast('已复制扫码链接到剪贴板', 'ok');
      } catch {
        toast('复制失败，请手动选中上方链接复制', 'err');
      }
    });
  });

  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', 'open');
  }
}

async function initStageView() {
  const stageEl = document.getElementById('stageShell');
  stageEl.innerHTML = `
    <header class="topbar stage-topbar">
      <div class="brand">
        <img class="brand-seal codex-brand-icon" src="./img/brand-logo.png" alt="">
        <div class="brand-text">
          <div class="brand-title-row">
            <h1>陶仙居鱼籽炸酱面</h1>
            <span class="brand-subtitle">熟客经营</span>
          </div>
          <div class="brand-meta">
            <span class="pill pill-sim">含模拟会员</span>
            <span class="pill pill-live" id="stageSseBadge">已连接</span>
          </div>
        </div>
      </div>

      <div class="stage-demo-controls" aria-label="指挥台外壳演示控制">
        <div class="stage-picker-wrap">
          <label for="stageMemberSelect">查看会员卡</label>
          <select id="stageMemberSelect" class="input input-sm"></select>
        </div>
        <div class="saig-role-bar stage-phone-switch">
          <div class="role-pills">
            <button type="button" class="is-active" data-stage-phone="card">会员卡预览</button>
            <button type="button" data-stage-phone="enroll">顾客入会</button>
          </div>
        </div>
      </div>

      <div class="topbar-actions stage-actions">
        <button type="button" class="btn btn-primary saig-qr-btn" id="qrBtn" data-do="qr">${icon('qr')}手机扫码入会</button>
        <button type="button" class="btn btn-ghost" hidden disabled id="stageResetBtn">重置模拟数据</button>
      </div>
    </header>

    <section class="stage-grid">
      <div class="stage-pane-left">
        <div class="stage-pane-head">
          <span>店主工作台</span>
          <a class="stage-open-link" href="./?view=merchant" target="_blank" rel="noopener">独立窗口打开</a>
        </div>
        <iframe id="stageMerchantFrame" class="stage-frame stage-frame-merchant" title="店主营销收银后台"></iframe>
      </div>

      <aside class="stage-pane-right" aria-label="右侧顾客真机视角">
        <div class="saig-phone-shell stage-phone-shell">
          <div class="saig-phone-notch">
            <span>顾客会员卡</span>
            <span class="pill pill-sim" id="stagePhoneTag">会员卡预览 · 只读</span>
          </div>
          <iframe id="stageCustomerFrame" class="stage-frame stage-frame-customer" title="顾客手机熟客卡"></iframe>
        </div>
      </aside>
    </section>
  `;

  await loadStageMembers();
  if (urlParams.get('enroll')==='1') document.getElementById('qrBtn').click();

  const merchantFrame = document.getElementById('stageMerchantFrame');
  merchantFrame.setAttribute('src', buildStageUrl('?view=merchant&embed=1'));
  updateStageCustomerFrame('card', appState.stageMemberId);

  document.getElementById('stageMemberSelect').addEventListener('change', (e) => {
    const id = e.target.value;
    updateStageCustomerFrame('card', id);
    merchantFrame.contentWindow?.postMessage({ type: 'saig:selectMember', memberId: id }, window.location.origin);
  });

  document.querySelectorAll('[data-stage-phone]').forEach((btn) => {
    btn.addEventListener('click', () => {
      updateStageCustomerFrame(btn.dataset.stagePhone, appState.stageMemberId);
    });
  });

  document.getElementById('qrBtn').addEventListener('click', openQrModal);
  document.getElementById('btnCloseQrDialog').addEventListener('click', () => {
    const d = document.getElementById('qrDialog');
    if (d?.open) d.close();
    else d?.removeAttribute('open');
  });

  document.getElementById('stageResetBtn').addEventListener('click', async () => {
    if (!confirm('重置会清除本次新增的会员、流水与审计记录。确认恢复模拟数据？')) return;
    const res = await api('./api/admin/reset-demo', { method: 'POST' });
    if (res.ok) {
      toast('已恢复初始模拟熟客数据', 'ok');
      appState.stageMemberId = null;
      await loadStageMembers();
      updateStageCustomerFrame('card', appState.stageMemberId);
    }
  });

  window.addEventListener('message', (e) => {
    if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'saig:merchantSelected' && e.data.memberId) {
      appState.stageMemberId = e.data.memberId;
      renderStageMemberSelect();
      if (appState.stagePhoneMode === 'card') {
        updateStageCustomerFrame('card', e.data.memberId);
      }
    } else if (e.data.type === 'saig:useCoupon' && e.data.code) {
      merchantFrame.contentWindow?.postMessage(
        { type: 'saig:useCoupon', memberId: e.data.memberId, code: e.data.code },
        window.location.origin
      );
    } else if (e.data.type === 'saig:switchMerchantTab' && e.data.tab) {
      merchantFrame.contentWindow?.postMessage(
        { type: 'saig:switchMerchantTab', tab: e.data.tab, memberId: e.data.memberId },
        window.location.origin
      );
    }
  });

  let stageRefreshTimer = null;
  connectSse(
    './api/events?role=stage',
    (evName, payload) => {
      if (evName === 'hello') return;
      clearTimeout(stageRefreshTimer);
      stageRefreshTimer = setTimeout(async () => {
        if (evName === 'member_enrolled' && payload.memberId) {
          appState.stageMemberId = payload.memberId;
          await loadStageMembers();
          updateStageCustomerFrame('card', payload.memberId);
          merchantFrame.contentWindow?.postMessage(
            { type: 'saig:selectMember', memberId: payload.memberId },
            window.location.origin
          );
          toast(`新熟客 ${payload.memberId} 已通过手机端扫码入会！`, 'ok');
          return;
        }
        await loadStageMembers();
      }, 90);
    },
    (online) => {
      const badge = document.getElementById('stageSseBadge');
      if (badge) {
        badge.textContent = online ? '已连接' : '重连中…';
        badge.classList.toggle('is-offline', !online);
      }
    }
  );
}

/* ========================================================================
   视图 2：独立店主营销收银后台（?view=merchant）
   ======================================================================== */
function getSelectedMember() {
  if (!appState.data) return null;
  return (
    appState.data.members.find((m) => m.id === appState.selectedMemberId) ||
    appState.data.members[0] ||
    null
  );
}

async function refreshState(preserveSelection = true) {
  const days = appState.windowDays;
  const res = await api(`./api/state?windowDays=${days}`);
  if (days !== appState.windowDays) return;
  if (!res.ok) {
    toast(res.data.reason || '加载数据失败', 'err');
    return;
  }
  appState.data = res.data;
  const cards=document.getElementById('draftCandidates');
  if (cards) {cards.hidden=true;cards.replaceChildren();}

  if (!preserveSelection || !appState.data.members.some((m) => m.id === appState.selectedMemberId)) {
    const first = initialMember(appState.data.members);
    appState.selectedMemberId = first ? first.id : null;
  }

  await refreshSelectedMemberDetail();
  renderAll();
  if (appState.selectedMemberId) {
    fetchAiJudgement(appState.selectedMemberId, { force: true });
  }
}

async function refreshSelectedMemberDetail() {
  if (!appState.selectedMemberId) {
    appState.selectedMemberDetail = null;
    return;
  }
  const id = appState.selectedMemberId;
  const res = await api(`./api/members/${encodeURIComponent(id)}`);
  if (id !== appState.selectedMemberId) return;
  if (res.ok) {
    appState.selectedMemberDetail = res.data;
  }
}

async function selectMember(memberId, { notifyParent = true, detail } = {}) {
  appState.selectedMemberId = memberId;
  appState.posVerifiedCoupon = null;
  const couponInput = document.getElementById('posCouponInput');
  if (couponInput) couponInput.value = '';
  document.getElementById('posCouponBanner')?.classList.add('hidden');

  if(detail) appState.selectedMemberDetail=detail;
  else await refreshSelectedMemberDetail();
  if(memberId!==appState.selectedMemberId)return;
  renderPosMemberSection();
  renderMembersTable();
  renderComposer();
  syncAnalyticsAiMemberPicker();
  fetchAiJudgement(memberId, { force: true });

  if (notifyParent && EMBED && window.parent !== window) {
    window.parent.postMessage({ type: 'saig:merchantSelected', memberId }, window.location.origin);
  }
}

function renderAll() {
  if (!appState.data) return;
  const { analytics, members, recentOrders, complianceLogs } = appState.data;

  document.getElementById('badgeRepurchaseRate').textContent = `${analytics.repurchase.ratePercent}%`;
  document.getElementById('badgeOrdersCount').textContent = `${analytics.aov.orderCount}笔`;
  document.getElementById('badgeMembersCount').textContent = `${members.length}人`;

  const blockedTotal =
    analytics.complianceSummary.blockedSendsCount + analytics.complianceSummary.blockedCopyCount;
  document.getElementById('badgeBlockedCount').textContent = `${blockedTotal}拦`;
  const guardBadge = document.getElementById('headerGuardBadge');
  if (guardBadge) guardBadge.textContent = `红线已拦截 ${blockedTotal} 次`;

  renderAnalytics();
  renderPosSection();
  renderMembersTable();
  renderComposer();
  renderComplianceLogs(complianceLogs, analytics.complianceSummary);

  document.getElementById('recentOrdersCount').textContent = `展示最新 ${Math.min(recentOrders.length, 20)} 笔`;
}

/* --- TAB 1: 复购看板 --- */
function renderAnalytics() {
  const { analytics } = appState.data;
  const { repurchase, aov, couponLift, unsubscribe, dormantRegulars, dailyTrend, rfm, cycle, windowDays } = analytics;

  document.getElementById('analyticsWindowDesc').textContent = `${fmtDate(analytics.windowStart)} ~ ${fmtDate(analytics.windowEnd)} · 现场登记 ${analytics.recordedOrders??0} 笔 · 模拟底账 ${analytics.exampleOrders??0} 笔`;
  document.getElementById('exportRepurchase').href = `./api/export/repurchase.csv?windowDays=${windowDays}`;
  document.getElementById('exportRepurchase').textContent = `近 ${windowDays} 天复购明细`;
  document.getElementById('cycleWindow').textContent = `近 ${windowDays} 天`;
  document.getElementById('cycleMetrics').innerHTML = cycle.intervalCount
    ? `中位数 <b>${cycle.medianDays} 天</b>　平均 <b>${cycle.averageDays} 天</b>`
    : '暂无相邻订单';
  document.getElementById('rfmSummary').textContent =
    `逐人核对 · ${rfm.length} 位消费会员 · ${cycle.intervalCount} 个相邻订单间隔`;
  document.getElementById('rfmRows').innerHTML =
    rfm
      .map(
        (m) => `
    <tr><td>${escapeHtml(m.nickname)} · ${escapeHtml(m.memberId)}</td>
      <td>${m.recencyDays} 天</td><td>${m.frequency} 笔</td><td>${fmtMoney(m.monetary)}</td>
      <td>${m.cycleDays === null ? '—' : m.cycleDays + ' 天'}</td></tr>`
      )
      .join('') || '<tr><td colspan="5">窗口内暂无消费</td></tr>';

  const cards = [
    {
      key: 'repurchase',
      icon: 'repeat',
      label: `${analytics.windowDays}天复购率`,
      value: `${repurchase.ratePercent}%`,
      accent: 'accent-clay',
      ratio: `${repurchase.repeatBuyersCount} 位复购会员 / ${repurchase.activeBuyersCount} 位消费会员`,
      formula: repurchase.formula
    },
    {
      key: 'aov',
      icon: 'receipt',
      label: `${analytics.windowDays}天客单价`,
      value: fmtMoney(aov.value),
      accent: '',
      ratio: `实付 ${fmtMoney(aov.totalRevenue)} / ${aov.orderCount} 笔订单`,
      formula: aov.formula
    },
    {
      key: 'couponLift',
      icon: 'ticket',
      label: '用券组复购差',
      value: `${couponLift.liftPercentagePoints >= 0 ? '+' : ''}${couponLift.liftPercentagePoints} 个百分点`,
      accent: 'accent-jade',
      ratio: `用券 ${couponLift.couponCohort.repeatRatePercent}% vs 未用券 ${couponLift.nonCouponCohort.repeatRatePercent}%`,
      formula: couponLift.formula
    },
    {
      key: 'unsubscribe',
      icon: 'bellOff',
      label: '会员退订率',
      value: `${unsubscribe.ratePercent}%`,
      accent: '',
      ratio: `已退订 ${unsubscribe.unsubscribedCount} 人 / 总会员 ${unsubscribe.totalMembers} 人`,
      formula: unsubscribe.formula
    }
  ];

  const kpiGrid = document.getElementById('kpiGrid');
  kpiGrid.innerHTML = cards
    .map(
      (c) => `
      <button type="button" class="kpi-card ${appState.activeDrilldown === c.key ? 'active' : ''}" data-drill="${c.key}">
        <span class="kpi-label"><span>${icon(c.icon)}${escapeHtml(c.label)}</span><span class="kpi-drill">核对明细${icon('chevron', 'i i-sm')}</span></span>
        <span class="kpi-value ${c.accent}">${escapeHtml(c.value)}</span>
        <span class="kpi-ratio">${escapeHtml(c.ratio)}</span>
        <span class="kpi-formula">${escapeHtml(c.formula)}</span>
      </button>
    `
    )
    .join('');

  kpiGrid.querySelectorAll('.kpi-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.drill;
      appState.activeDrilldown = appState.activeDrilldown === key ? null : key;
      renderAnalytics();
    });
  });

  renderDrilldown();
  renderTrendSvg(dailyTrend);
  renderDormantTable(dormantRegulars);
  syncAnalyticsAiMemberPicker();
  renderAnalyticsAiJudgeCard();
}

function renderDrilldown() {
  const box = document.getElementById('drilldownBox');
  const titleEl = document.getElementById('drilldownTitle');
  const formulaEl = document.getElementById('drilldownFormula');
  const bodyEl = document.getElementById('drilldownBody');

  if (!appState.activeDrilldown || !appState.data) {
    box.classList.add('hidden');
    return;
  }
  box.classList.remove('hidden');

  const { analytics } = appState.data;
  const key = appState.activeDrilldown;

  if (key === 'repurchase') {
    const r = analytics.repurchase;
    titleEl.textContent = `复购率原始明细复核（${r.repeatBuyersCount} ÷ ${r.activeBuyersCount} = ${r.ratePercent}%）`;
    formulaEl.textContent = `计算口径：${r.formula}`;
    bodyEl.innerHTML = `
      <div class="drilldown-stats">
        <span>分子（窗口内消费≥2次）：<strong>${r.repeatBuyersCount} 人</strong></span>
        <span>仅消费1次：<strong>${r.singleBuyers.length} 人</strong></span>
        <span>分母（窗口内消费会员总数）：<strong>${r.activeBuyersCount} 人</strong></span>
      </div>
      <div class="table-wrap compact-table">
        <table>
          <thead>
            <tr>
              <th>熟客</th>
              <th>窗口内消费次数</th>
              <th>归类</th>
              <th>窗口内实付</th>
              <th>原始订单号核对</th>
            </tr>
          </thead>
          <tbody>
            ${r.allActiveBuyers
              .map(
                (b) => `
              <tr>
                <td><strong>${escapeHtml(b.nickname)}</strong> <span class="text-muted mono">${escapeHtml(b.mockPhone)}</span></td>
                <td><strong>${b.orderCount} 次</strong></td>
                <td>${
                  b.orderCount >= 2
                    ? '<span class="badge badge-jade">计入分子（复购）</span>'
                    : '<span class="badge badge-neutral">仅计入分母</span>'
                }</td>
                <td class="mono">${fmtMoney(b.totalSpent)}</td>
                <td class="mono">${b.orders
                  .map((o) => `${o.id}(${fmtDate(o.createdAt)}, ¥${o.finalAmount})`)
                  .join(' · ')}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (key === 'aov') {
    const a = analytics.aov;
    titleEl.textContent = `客单价原始订单核对（${fmtMoney(a.totalRevenue)} ÷ ${a.orderCount} 笔 = ${fmtMoney(a.value)}）`;
    formulaEl.textContent = `计算口径：${a.formula}`;
    bodyEl.innerHTML = `
      <div class="table-wrap compact-table">
        <table>
          <thead>
            <tr>
              <th>订单号</th>
              <th>时间</th>
              <th>熟客</th>
              <th>菜品</th>
              <th>原价</th>
              <th>核销券</th>
              <th>实付金额</th>
            </tr>
          </thead>
          <tbody>
            ${a.orders
              .map(
                (o) => `
              <tr>
                <td class="mono">${escapeHtml(o.id)}</td>
                <td class="mono">${fmtTime(o.createdAt)}</td>
                <td>${escapeHtml(o.memberName)}</td>
                <td>${o.items.map((it) => `${escapeHtml(it.name)}×${it.qty}`).join('、')}</td>
                <td class="mono">${fmtMoney(o.subtotal)}</td>
                <td class="mono">${o.couponCodeUsed ? `${escapeHtml(o.couponCodeUsed)} (-¥${o.discountAmount})` : '—'}</td>
                <td class="mono"><strong>${fmtMoney(o.finalAmount)}</strong></td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (key === 'couponLift') {
    const c = analytics.couponLift;
    titleEl.textContent = `用券与未用券复购率差对照核对（${c.liftPercentagePoints} 个百分点）`;
    formulaEl.textContent = `计算口径：${c.formula}`;
    bodyEl.innerHTML = `
      <div class="drilldown-stats">
        <span>核销过券会员组：<strong>${c.couponCohort.repeatMembers} / ${c.couponCohort.totalMembers}（${c.couponCohort.repeatRatePercent}% 复购）</strong></span>
        <span>未核销券会员组：<strong>${c.nonCouponCohort.repeatMembers} / ${c.nonCouponCohort.totalMembers}（${c.nonCouponCohort.repeatRatePercent}% 复购）</strong></span>
        <span>全店已核销券：<strong>${c.totalCouponsUsed} / ${c.totalCouponsIssued} 张（抵扣 ${fmtMoney(c.totalDiscountGranted)}）</strong></span>
      </div>
      <div class="table-wrap compact-table">
        <table>
          <thead>
            <tr>
              <th>分组</th>
              <th>熟客</th>
              <th>历史消费次数</th>
              <th>用券订单数</th>
              <th>是否复购(≥2次)</th>
              <th>累计实付</th>
            </tr>
          </thead>
          <tbody>
            ${[
              ...c.couponCohort.members.map((m) => ({ ...m, group: '核销过券' })),
              ...c.nonCouponCohort.members.map((m) => ({ ...m, group: '未核销券' }))
            ]
              .map(
                (m) => `
              <tr>
                <td>${
                  m.group === '核销过券'
                    ? '<span class="badge badge-clay">核销过券</span>'
                    : '<span class="badge badge-neutral">未核销券</span>'
                }</td>
                <td><strong>${escapeHtml(m.nickname)}</strong></td>
                <td>${m.totalOrders} 次</td>
                <td>${m.couponOrders} 笔</td>
                <td>${m.isRepeat ? '<span class="badge badge-jade">是</span>' : '<span class="badge badge-neutral">否</span>'}</td>
                <td class="mono">${fmtMoney(m.totalSpent)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  } else if (key === 'unsubscribe') {
    const u = analytics.unsubscribe;
    titleEl.textContent = `退订率与授权状态核对（${u.unsubscribedCount} ÷ ${u.totalMembers} = ${u.ratePercent}%）`;
    formulaEl.textContent = `计算口径：${u.formula}`;
    bodyEl.innerHTML = `
      <div class="drilldown-stats">
        <span>已授权可提醒：<strong>${u.consentedActiveCount} 人</strong></span>
        <span>仅积分未授权：<strong>${u.noConsentActiveCount} 人</strong></span>
        <span>已一键退订：<strong>${u.unsubscribedCount} 人</strong></span>
      </div>
      <div class="table-wrap compact-table">
        <table>
          <thead>
            <tr>
              <th>已退订熟客</th>
              <th>模拟编号</th>
              <th>退订时间</th>
              <th>到店次数</th>
              <th>保留积分</th>
              <th>消息状态</th>
            </tr>
          </thead>
          <tbody>
            ${
              u.unsubscribedMembers.length === 0
                ? '<tr><td colspan="6" class="empty-state">暂无退订记录</td></tr>'
                : u.unsubscribedMembers
                    .map(
                      (m) => `
                <tr>
                  <td><strong>${escapeHtml(m.nickname)}</strong></td>
                  <td class="mono">${escapeHtml(m.mockPhone)}</td>
                  <td class="mono">${fmtTime(m.unsubscribedAt)}</td>
                  <td>${m.visitCount} 次</td>
                  <td class="mono">${m.pointsBalance} 分</td>
                  <td><span class="badge badge-danger">禁止发送</span></td>
                </tr>
              `
                    )
                    .join('')
            }
          </tbody>
        </table>
      </div>
    `;
  }
}

function renderTrendSvg(dailyTrend) {
  const container = document.getElementById('trendChart');
  if (!dailyTrend || dailyTrend.length === 0) {
    container.innerHTML = '<div class="empty-state">暂无订单趋势数据</div>';
    return;
  }

  const width = 520;
  const height = 210;
  const pad = { top: 18, right: 12, bottom: 30, left: 28 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxOrders = Math.max(3, ...dailyTrend.map((d) => d.orders));
  const stepX = plotW / dailyTrend.length;
  const barW = Math.max(4, Math.min(12, stepX * 0.64));

  const yTicks = [0, Math.ceil(maxOrders / 2), maxOrders];
  const gridLines = yTicks
    .map((tick) => {
      const y = pad.top + plotH - (tick / maxOrders) * plotH;
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${width - pad.right}" y2="${y.toFixed(1)}" stroke="#ece3d5" stroke-dasharray="3 3" />
        <text x="${pad.left - 6}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#8a7c70" font-size="10">${tick}</text>
      `;
    })
    .join('');

  const bars = dailyTrend
    .map((d, i) => {
      const x = pad.left + i * stepX + (stepX - barW) / 2;
      const hTotal = (d.orders / maxOrders) * plotH;
      const hRepeat = (d.repeatOrders / maxOrders) * plotH;
      const yTotal = pad.top + plotH - hTotal;
      const yRepeat = pad.top + plotH - hRepeat;
      const showLabel = i === 0 || i === Math.floor(dailyTrend.length / 2) || i === dailyTrend.length - 1;
      return `
        <g>
          <rect x="${x.toFixed(1)}" y="${yTotal.toFixed(1)}" width="${barW.toFixed(1)}" height="${hTotal.toFixed(1)}" rx="2" fill="#dfd2be">
            <title>${d.date}：总订单 ${d.orders} 笔（复购会员 ${d.repeatOrders} 笔），实付 ¥${d.revenue}</title>
          </rect>
          <rect x="${x.toFixed(1)}" y="${yRepeat.toFixed(1)}" width="${barW.toFixed(1)}" height="${hRepeat.toFixed(1)}" rx="2" fill="#a83828">
            <title>${d.date}：复购会员订单 ${d.repeatOrders} 笔</title>
          </rect>
          ${
            showLabel
              ? `<text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" fill="#8a7c70" font-size="10">${d.date.slice(5)}</text>`
              : ''
          }
        </g>
      `;
    })
    .join('');

  container.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="近${appState.data.analytics.windowDays}天消费与复购趋势图">
      ${gridLines}
      <line x1="${pad.left}" y1="${pad.top + plotH}" x2="${width - pad.right}" y2="${pad.top + plotH}" stroke="#d2c3ad" />
      ${bars}
    </svg>
  `;
}

function renderDormantTable(dormantRegulars) {
  document.getElementById(
    'dormantSummary'
  ).textContent = `共 ${dormantRegulars.totalCount} 位（可提醒 ${dormantRegulars.remindableCount} · 禁发 ${dormantRegulars.blockedCount}）`;

  const tbody = document.getElementById('dormantTableBody');
  if (dormantRegulars.list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty-state">近期老客到店活跃，暂无待唤醒名单</td></tr>';
    return;
  }

  tbody.innerHTML = dormantRegulars.list
    .map(
      (m) => `
      <tr>
        <td>
          <strong>${escapeHtml(m.nickname)}</strong>
          ${m.unusedCouponsCount > 0 ? `<span class="badge badge-clay">${m.unusedCouponsCount}券未用</span>` : ''}
        </td>
        <td class="mono">${m.daysSinceLastVisit} 天</td>
        <td>${escapeHtml(m.favoriteDish)}</td>
        <td>${consentBadgeHtml(m)}</td>
        <td>
          ${
            m.canSendReminder
              ? `<button type="button" class="btn btn-secondary btn-sm btn-wakeup" data-member="${m.memberId}">去提醒</button>`
              : `<button type="button" class="btn btn-ghost btn-sm btn-wakeup" data-member="${m.memberId}" title="该顾客未授权或已退订，点击可查看门禁拦截">禁发</button>`
          }
        </td>
      </tr>
    `
    )
    .join('');

  tbody.querySelectorAll('.btn-wakeup').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await selectMember(btn.dataset.member);
      switchMerchantTab('members');
    });
  });
}

/* --- TAB 2: 收银与核销 --- */
function renderPosSection() {
  const { menu, members, recentOrders } = appState.data;

  const sel = document.getElementById('posMemberSelect');
  sel.innerHTML = members
    .map(
      (m) =>
        `<option value="${m.id}" ${m.id === appState.selectedMemberId ? 'selected' : ''}>${escapeHtml(
          m.nickname
        )}（${escapeHtml(m.mockPhone)} · ${m.pointsBalance}分 · ${m.unusedCouponsCount}张可用券）</option>`
    )
    .join('');

  const picker = document.getElementById('menuPicker');
  picker.innerHTML = menu
    .map(
      (item) => `
      <button type="button" class="menu-item-btn" data-name="${escapeHtml(item.name)}" data-price="${item.price}">
        <span class="menu-item-name">${escapeHtml(item.name)}</span>
        <span class="menu-item-price">¥${item.price}</span>
      </button>
    `
    )
    .join('');

  picker.querySelectorAll('.menu-item-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const name = btn.dataset.name;
      const price = Number(btn.dataset.price);
      const existing = appState.posCart.find((i) => i.name === name);
      if (existing) existing.qty += 1;
      else appState.posCart.push({ name, price, qty: 1 });
      syncPosCartUI();
    });
  });

  renderPosMemberSection();
  syncPosCartUI(false);

  const tbody = document.getElementById('recentOrdersBody');
  tbody.innerHTML = recentOrders
    .slice(0, 20)
    .map(
      (o) => `
      <tr>
        <td class="mono">${escapeHtml(o.id)}</td>
        <td class="mono">${fmtTime(o.createdAt)}</td>
        <td><strong>${escapeHtml(o.memberName)}</strong></td>
        <td>${o.items.map((i) => `${escapeHtml(i.name)}×${i.qty}`).join('、')}</td>
        <td class="mono">${fmtMoney(o.subtotal)}</td>
        <td class="mono">${o.couponCodeUsed ? `<span class="badge badge-clay">${escapeHtml(o.couponCodeUsed)} -¥${o.discountAmount}</span>` : '—'}</td>
        <td class="mono"><strong>${fmtMoney(o.finalAmount)}</strong></td>
        <td class="mono text-jade">+${o.pointsEarned}</td>
      </tr>
    `
    )
    .join('');
}

function renderPosMemberSection() {
  const member = getSelectedMember();
  const hint = document.getElementById('posSelectedMemberHint');
  const listEl = document.getElementById('posCouponQuickList');
  if (!member) return;

  hint.textContent = `${member.nickname} · 当前积分 ${member.pointsBalance} 分 · 生日 ${member.birthdayMonth} 月`;
  const sel = document.getElementById('posMemberSelect');
  if (sel && sel.value !== member.id) sel.value = member.id;

  const coupons = [...(member.allCoupons || [])].sort(
    (a, b) =>
      Number(b.effectiveStatus === 'unused') - Number(a.effectiveStatus === 'unused') ||
      Date.parse(b.issuedAt) - Date.parse(a.issuedAt)
  );
  if (coupons.length === 0) {
    listEl.innerHTML = '<div class="muted-line">该熟客暂无卡券，本单实付每 1 元自动积 1 分。</div>';
    return;
  }

  listEl.innerHTML = coupons
    .map((c) => {
      const status = c.effectiveStatus || c.status;
      const tag =
        status === 'unused'
          ? '<span class="badge badge-jade">可用</span>'
          : status === 'used'
            ? '<span class="badge badge-neutral">已核销(点此可测防重复)</span>'
            : '<span class="badge badge-danger">已过期(点此可测拦截)</span>';
      return `
        <button type="button" class="coupon-pick-btn ${status !== 'unused' ? 'is-invalid' : ''}" data-code="${escapeHtml(c.code)}">
          <div>
            <strong>${escapeHtml(c.title)}</strong>
            <div class="mono text-muted" style="font-size:11px">${escapeHtml(c.code)} · 满¥${c.minSpend}减¥${c.discountAmount} · 止${fmtDate(c.expiresAt)}</div>
          </div>
          ${tag}
        </button>
      `;
    })
    .join('');

  listEl.querySelectorAll('.coupon-pick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('posCouponInput').value = btn.dataset.code;
      verifyPosCouponLive();
    });
  });
}

function syncPosCartUI(updateInput = true) {
  const cartEl = document.getElementById('posCartItems');
  const subtotalInput = document.getElementById('posSubtotalInput');

  if (appState.posCart.length === 0) {
    cartEl.textContent = '尚未点选菜品，可点击上方菜品或直接输入消费金额';
  } else {
    cartEl.innerHTML = appState.posCart
      .map(
        (it) =>
          `<span class="cart-pill">${escapeHtml(it.name)} ×${it.qty} <strong>¥${it.price * it.qty}</strong></span>`
      )
      .join('');
    if (updateInput) {
      const sum = appState.posCart.reduce((s, it) => s + it.price * it.qty, 0);
      subtotalInput.value = String(sum);
    }
  }
  updateSettlementPreview();
}

function updateSettlementPreview() {
  const subtotal = Math.max(0, Number(document.getElementById('posSubtotalInput').value) || 0);
  const couponCode = document.getElementById('posCouponInput').value.trim().toUpperCase();
  let discount = 0;

  if (
    appState.posVerifiedCoupon &&
    appState.posVerifiedCoupon.ok &&
    appState.posVerifiedCoupon.coupon?.code.toUpperCase() === couponCode &&
    subtotal >= appState.posVerifiedCoupon.coupon.minSpend
  ) {
    discount = Math.min(appState.posVerifiedCoupon.coupon.discountAmount, subtotal);
  }

  const finalAmount = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
  const points = Math.floor(finalAmount);

  document.getElementById('settleSubtotal').textContent = fmtMoney(subtotal);
  document.getElementById('settleDiscount').textContent = `-${fmtMoney(discount)}`;
  document.getElementById('settleFinal').textContent = fmtMoney(finalAmount);
  document.getElementById('settlePoints').textContent = `+${points} 分`;
}

async function verifyPosCouponLive() {
  const member = getSelectedMember();
  const couponCode = document.getElementById('posCouponInput').value.trim();
  const subtotal = Number(document.getElementById('posSubtotalInput').value) || 0;
  const banner = document.getElementById('posCouponBanner');

  if (!couponCode) {
    appState.posVerifiedCoupon = null;
    banner.classList.add('hidden');
    updateSettlementPreview();
    return;
  }

  if (subtotal <= 0) {
    banner.className = 'validation-banner err';
    banner.textContent = '请先点击菜品或输入大于 0 的消费金额，再校验券码门槛';
    banner.classList.remove('hidden');
    return;
  }

  const res = await api('./api/coupons/verify', {
    method: 'POST',
    body: { memberId: member?.id, couponCode, subtotal }
  });

  if (
    member?.id !== appState.selectedMemberId ||
    couponCode !== document.getElementById('posCouponInput').value.trim() ||
    subtotal !== Number(document.getElementById('posSubtotalInput').value)
  ) {
    return;
  }
  appState.posVerifiedCoupon = res.data;
  banner.classList.remove('hidden');
  if (res.ok && res.data.ok) {
    banner.className = 'validation-banner ok';
    banner.innerHTML = `${icon('check')}<span>${escapeHtml(res.data.reason)}</span>`;
  } else {
    banner.className = 'validation-banner err';
    banner.innerHTML = `${icon('x')}<span>校验未通过：${escapeHtml(res.data.reason)}</span>`;
  }
  updateSettlementPreview();
}

async function submitPosOrder() {
  const member = getSelectedMember();
  if (!member) return;

  const subtotal = Number(document.getElementById('posSubtotalInput').value);
  const couponCode = document.getElementById('posCouponInput').value.trim();
  if (!Number.isFinite(subtotal) || subtotal <= 0) {
    toast('请先选择菜品或输入消费金额', 'err');
    return;
  }

  const cartSum = appState.posCart.reduce((s, i) => s + i.price * i.qty, 0);
  const payload = {
    memberId: member.id,
    couponCode,
    items: appState.posCart.length > 0 && cartSum === subtotal ? appState.posCart : [],
    subtotal
  };

  const res = await api('./api/orders', { method: 'POST', body: payload });
  const receiptBox = document.getElementById('posReceiptBox');

  if (!res.ok) {
    const banner = document.getElementById('posCouponBanner');
    banner.className = 'validation-banner err';
    banner.innerHTML = `${icon('shieldX')}<span>未能结算：${escapeHtml(res.data.reason)}</span>`;
    banner.classList.remove('hidden');
    toast(res.data.reason || '核销/收银失败', 'err');
    await refreshState(true);
    return;
  }

  const { order, redeemedCoupon, newlyIssuedCoupons } = res.data;
  const extraCouponsHtml =
    newlyIssuedCoupons && newlyIssuedCoupons.length > 0
      ? `<div style="margin-top:6px"><strong>${icon('gift')} 自动触发发券：</strong>${newlyIssuedCoupons
          .map((c) => `${escapeHtml(c.title)}（<span class="mono">${escapeHtml(c.code)}</span>）`)
          .join('、')}</div>`
      : '';

  receiptBox.innerHTML = `
    <div><strong>${icon('check')} 结算成功 · 订单 ${escapeHtml(order.id)}</strong></div>
    <div>实付 <strong>${fmtMoney(order.finalAmount)}</strong>${
      redeemedCoupon ? `（已核销 ${escapeHtml(redeemedCoupon.code)} 抵扣 ¥${order.discountAmount}）` : ''
    } · 本次累计 <strong>+${order.pointsEarned} 分</strong>（当前余额 ${res.data.member.pointsBalance} 分）</div>
    ${extraCouponsHtml}
  `;
  receiptBox.classList.remove('hidden');

  appState.posCart = [];
  appState.posVerifiedCoupon = null;
  document.getElementById('posSubtotalInput').value = '';
  document.getElementById('posCouponInput').value = '';
  document.getElementById('posCouponBanner').classList.add('hidden');

  toast(`收银入账成功：${member.nickname} 实付 ${fmtMoney(order.finalAmount)}，+${order.pointsEarned} 分`, 'ok');
  await refreshState(true);
}

/* --- TAB 3: 老客与提醒 --- */
function renderMembersTable() {
  const { members, meta } = appState.data;
  const q = appState.memberSearch.trim().toLowerCase();

  let list = members;
  if (appState.memberFilter === 'consented') list = list.filter((m) => m.canSendReminder);
  else if (appState.memberFilter === 'birthday') list = list.filter((m) => m.birthdayMonth === meta.currentMonth);
  else if (appState.memberFilter === 'no_consent') list = list.filter((m) => m.status === 'active' && !m.consent);
  else if (appState.memberFilter === 'unsubscribed') list = list.filter((m) => m.status === 'unsubscribed');

  if (q) {
    list = list.filter(
      (m) =>
        m.nickname.toLowerCase().includes(q) ||
        m.mockPhone.toLowerCase().includes(q) ||
        m.favoriteDish.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
    );
  }

  const tbody = document.getElementById('memberTableBody');
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="empty-state">无匹配熟客记录</td></tr>';
    return;
  }

  tbody.innerHTML = list
    .map(
      (m) => `
      <tr class="${m.id === appState.selectedMemberId ? 'selected-row' : ''}" data-member="${m.id}">
        <td>
          <strong>${escapeHtml(m.nickname)}</strong>
          ${m.birthdayMonth === meta.currentMonth ? '<span class="badge badge-clay">本月生日</span>' : ''}
          <div class="mono text-muted" style="font-size:11px">${escapeHtml(m.mockPhone)} · 到店${m.visitCount}次</div>
        </td>
        <td>
          <div>${escapeHtml(m.favoriteDish)}</div>
          <div class="text-muted" style="font-size:11px">${escapeHtml(m.tasteNote || '')}</div>
        </td>
        <td class="mono">
          <strong>${m.pointsBalance}分</strong>
          <div class="text-muted" style="font-size:11px">${m.unusedCouponsCount}张可用券</div>
        </td>
        <td>${consentBadgeHtml(m)}</td>
      </tr>
    `
    )
    .join('');

  tbody.querySelectorAll('tr[data-member]').forEach((row) => {
    row.addEventListener('click', () => {
      selectMember(row.dataset.member);
    });
  });
}

function renderTemplateMessageForMember(templateContent, member) {
  if (!member) return templateContent || '';
  const couponSummary =
    member.unusedCoupons && member.unusedCoupons.length > 0
      ? member.unusedCoupons
          .slice(0, 2)
          .map(c=>c.title)
          .join('、')
      : '暂无可用券';
  return String(templateContent || '')
    .replaceAll('{name}', member.nickname)
    .replaceAll('{favoriteDish}', member.favoriteDish||'店内菜品')
    .replaceAll('{points}', String(member.pointsBalance))
    .replaceAll('{couponSummary}', couponSummary);
}

let copySequence=0, judgingSequence=0;
async function suggestCopy(member) {
  if (!member?.canSendReminder)return;
  const input=document.getElementById('composerMessageInput');
  const meter=document.getElementById('composerComplianceMeter');
  const turn=++copySequence;
  const previous=input.value;
  const original=input.dataset.binding;
  const btn=document.getElementById('newCopy');
  const variant=Number(input.dataset.variant || 0);
  meter.textContent='正在按常点口味和可用权益拟稿…';
  document.getElementById('btnSendReminder').disabled=true;
  btn.disabled=true;
  const res=await api('./api/reminders/draft',{method:'POST',body:{
    memberId:member.id,variant,requireConsent:true,interactive:true,
    previous:input.dataset.manual==='1'?'':previous
  }}).catch(()=>({ok:false,data:{reason:'暂未取得草稿，可保留原文或稍后重试。'}}));
  if (turn===copySequence) btn.disabled=!getSelectedMember()?.canSendReminder;
  if(turn!==copySequence || original!==input.dataset.binding || member.id!==appState.selectedMemberId || previous!==input.value || !getSelectedMember()?.canSendReminder)return;
  if(!res.ok || !res.data?.canSend || !res.data.message){
    meter.textContent=res.data?.reason || '请核对授权或手动填写';
    return;
  }
  if(previous&&input.dataset.manual==='1'&&!confirm('采用这版候选文案，替换当前手写内容？\n'+res.data.message)){
    await runLiveCopyCheck(previous);return;
  }
  input.value=res.data.message;
  const basis=res.data.basis;
  btn.textContent='换个说法';
  input.dataset.basis=basis?(res.data.usedAi?'AI 拟稿 · ':'店内拟稿 · ')+basis.source+' · 有效消费 '+basis.recordedOrders+' 笔 · 可用券 '+basis.validCoupons+' 张':'';
  input.dataset.variant=String(variant+1);
  input.dataset.manual='0';
  document.getElementById('composerTemplateSelect').value='';
  await runLiveCopyCheck(input.value);
}
function renderComposer() {
  const member = getSelectedMember();
  const { templates, recentReminders, meta } = appState.data;

  const tplSelect = document.getElementById('composerTemplateSelect');
  const prevTplId = tplSelect.value || '';
  tplSelect.innerHTML = '<option value="">按熟客偏好拟稿</option>'+templates
    .map((t) => `<option value="${t.id}" ${t.id === prevTplId ? 'selected' : ''}>[${escapeHtml(t.scene)}] ${escapeHtml(t.name)}</option>`)
    .join('');

  const targetLbl = document.getElementById('composerTargetLabel');
  const gateBox = document.getElementById('composerConsentGate');
  const sendBtn = document.getElementById('btnSendReminder');
  const msgInput = document.getElementById('composerMessageInput');

  if (!member) {
    targetLbl.textContent = '未选择熟客';
    renderTierDecision(null);
    return;
  }

  targetLbl.textContent = `${member.nickname}（${member.mockPhone}）`;
  renderTierDecision(member);

  if (member.canSendReminder) {
    gateBox.className = 'consent-gate-box allowed';
    gateBox.innerHTML = `${icon('shield')}<span><strong>顾客已授权</strong>：顾客已明确同意通过「${escapeHtml(
      meta.channelLabels[member.consentChannel]
    )}」接收提醒（频次上限：${escapeHtml(meta.frequencyLabels[member.frequencyCap] || '每两周最多1次')}）。</span>`;
    sendBtn.disabled = !appState.composerCompliance.ok;
    sendBtn.textContent = '确认写入站内会员卡';
  } else {
    gateBox.className = 'consent-gate-box blocked';
    gateBox.innerHTML = `${icon('lock')}<span><strong>暂停发送</strong>：${escapeHtml(
      member.sendBlockReason || '该顾客未授权或已退订，禁止发送任何消息'
    )}</span>`;
    sendBtn.disabled = true;
    sendBtn.textContent = '暂停发送';
  }

  const binding=[member.id,member.canSendReminder,member.consentChannel,member.status,member.frequencyCap,
    member.pointsBalance,member.visitCount,member.unusedCoupons?.map(c=>c.code).join('+')].join('|');
  const changed=msgInput.dataset.boundMember!==member.id;
  if(changed || msgInput.dataset.binding!==binding){
    msgInput.dataset.binding=binding;
    msgInput.dataset.boundMember=member.id;
    if(changed)msgInput.dataset.basis='';
    if(changed || !member.canSendReminder || msgInput.dataset.manual!=='1'){
      msgInput.value='';msgInput.dataset.manual='0';msgInput.dataset.variant='0';
      copySequence++;
      msgInput.dataset.basis='';
      appState.composerCompliance={ok:false};
      tplSelect.value='';
      document.getElementById('newCopy').textContent='按偏好拟稿';
      const meter=document.getElementById('composerComplianceMeter');
      meter.className='compliance-meter';
      if(member.canSendReminder) {
        meter.textContent='按偏好拟稿或选择模板，核对后再写入会员卡。';
      } else {
        sendBtn.disabled=true;
        document.getElementById('composerComplianceMeter').textContent='暂停拟稿，顾客可以在本人会员卡中修改提醒设置。';
      }
    }
  }
  document.getElementById('newCopy').disabled=!member.canSendReminder;
  msgInput.disabled=tplSelect.disabled=!member.canSendReminder;
  if(!msgInput.value.trim())sendBtn.disabled=true;

  const feedEl = document.getElementById('merchantReminderFeed');
  feedEl.innerHTML = recentReminders
    .slice(0, 8)
    .map(
      (r) => `
      <div class="reminder-item">
        <div class="reminder-meta">
          <span><strong>${escapeHtml(r.memberName)}</strong> · ${escapeHtml(meta.channelLabels[r.channel] || r.channel)}</span>
          <span class="mono">${fmtTime(r.createdAt)}</span>
        </div>
        <div>${escapeHtml(r.content)}</div>
      </div>
    `
    )
    .join('');
}

/* ==================== 熟客回访建议（后端真实 AI 裁决 + 留痕覆写） ==================== */
const DECISION_META = {
  REACH_RECOMMENDED: { label: '建议合规触达', pillCls: 'is-reach', sealCls: 'is-jade', icon: 'shield' },
  DEFER_COOLDOWN: { label: '延后防打扰', pillCls: 'is-defer', sealCls: 'is-brass', icon: 'clock' },
  REDLINE_BLOCKED: { label: '禁止发送', pillCls: 'is-block', sealCls: 'is-danger', icon: 'lock' }
};

function recommendedTemplateForDecision(member, meta, judgement) {
  const isBirthday = member.birthdayMonth === meta.currentMonth;
  const unused = member.unusedCoupons || [];
  const bdCoupon = unused.find((c) => c.type === 'BIRTHDAY');
  const rewardCoupon = unused.find((c) => c.type === 'POINTS_REWARD');
  if (isBirthday && bdCoupon) return 'TPL-02';
  if (judgement?.customer_tier_code === 'DORMANT_WAKEUP' || judgement?.customer_tier_code === 'MILD_CHURN') return 'TPL-01';
  if (rewardCoupon) return 'TPL-03';
  return 'TPL-04';
}

function syncAnalyticsAiMemberPicker() {
  const sel = document.getElementById('analyticsAiMemberSelect');
  if (!sel || !appState.data) return;
  const { members } = appState.data;
  sel.innerHTML = members
    .map(
      (m) =>
        `<option value="${m.id}" ${m.id === appState.selectedMemberId ? 'selected' : ''}>${escapeHtml(
          m.nickname
        )}（${m.status === 'unsubscribed' ? '已退订' : m.consent ? '已授权' : '未授权'} · ${m.visitCount}次）</option>`
    )
    .join('');
}

async function fetchAiHistory() {
  const res = await api('./api/ai/judgements?limit=8');
  if (res.ok && res.data?.ok) {
    appState.aiHistory = res.data.judgements || [];
    appState.aiHistoryMeta = {
      total: res.data.total || appState.aiHistory.length,
      overrideCount: res.data.overrideCount || 0
    };
  }
}

async function fetchAiJudgement(memberId, { force = false } = {}) {
  if (!memberId) return;
  if (!force && appState.aiJudgementMemberId === memberId && appState.aiJudgement) return;
  const turn=++judgingSequence;
  appState.aiJudgementLoading = true;
  appState.aiJudgementMemberId = memberId;
  appState.aiOverrideOpen = false;
  renderTierDecision(getSelectedMember());
  renderAnalyticsAiJudgeCard();

  const [judgeRes] = await Promise.all([
    api('./api/ai/judge', {
      method: 'POST',
      body: { memberId }
    }),
    fetchAiHistory()
  ]);

  if (turn!==judgingSequence || memberId !== appState.selectedMemberId) return;
  appState.aiJudgementLoading = false;
  if (judgeRes.ok && judgeRes.data?.ok) {
    appState.aiJudgement = judgeRes.data;
    await fetchAiHistory();
  } else {
    appState.aiJudgement = null;
    toast(judgeRes.data?.reason || 'AI 裁决请求失败', 'err');
  }
  renderTierDecision(getSelectedMember());
  renderAnalyticsAiJudgeCard();
}

async function submitAiOverride(container) {
  const j = appState.aiJudgement;
  if (!j || !j.id) {
    toast('请先完成一次 AI 决策后再执行人工覆写', 'err');
    return;
  }
  const decEl = container.querySelector('[data-ov-field="decision"]');
  const reasonEl = container.querySelector('[data-ov-field="reason"]');
  const opEl = container.querySelector('[data-ov-field="operator"]');
  const decision = decEl ? decEl.value : 'DEFER_COOLDOWN';
  const reason = reasonEl ? reasonEl.value.trim() : '';
  const operator = opEl ? opEl.value.trim() : '值班店主';
  if (!reason) {
    toast('请填写人工覆写原因以便留痕审计', 'err');
    return;
  }
  const res = await api('./api/ai/judge/override', {
    method: 'POST',
    body: { id: j.id, decision, reason, operator }
  });
  if (!res.ok || !res.data?.ok) {
    toast(res.data?.reason || '人工覆写未通过红线校验', 'err');
    return;
  }
  appState.aiJudgement = res.data.judgement || res.data;
  appState.aiOverrideOpen = false;
  await fetchAiHistory();
  toast(`已保存处理意见`, 'ok');
  renderTierDecision(getSelectedMember());
  renderAnalyticsAiJudgeCard();
}

function buildAiDecisionHtml(member, { showApplyDraft = false } = {}) {
  if (!member) return '';
  const j = appState.aiJudgement && appState.aiJudgement.member_id === member.id ? appState.aiJudgement : null;

  if (appState.aiJudgementLoading && !j) {
    return `
      <div class="td-head">
        <span class="td-verdict"><span class="td-seal is-brass">${icon('cpu')}</span>熟客回访建议</span>
        <span class="td-source">${icon('clock', 'i i-sm')}正在推理评估…</span>
      </div>
      <p class="td-reason">正在核对到店频次、授权与可用权益…</p>
    `;
  }

  if (!j) {
    return `
      <div class="td-head">
        <span class="td-verdict"><span class="td-seal is-brass">${icon('cpu')}</span>熟客回访建议</span>
        <button type="button" class="btn btn-secondary btn-sm" data-ai-action="refresh">${icon('cpu', 'i i-sm')}立即评估</button>
      </div>
      <p class="td-reason">点击「更新建议」查看回访时机和可用优惠。</p>
    `;
  }

  const dm = DECISION_META[j.decision] || DECISION_META.DEFER_COOLDOWN;

  const coupon = j.recommended_coupon || {};
  const timing = j.recommended_timing || {};
  const rfm = j.rfm_summary || {};
  const sourceLabel = j.model_source === 'local-reasoning-engine' ? '店内复核' : '在线复核';
  const couponVal = coupon.discount_amount > 0 ? `¥${coupon.discount_amount}` : '不派券';
  const couponSub = coupon.title || '按门店规则执行';
  const rfmText = `距上次到店 ${rfm.recency_days ?? '—'}天 · ${rfm.frequency ?? member.visitCount}次 · ¥${Number(rfm.monetary ?? member.totalSpent ?? 0).toFixed(0)}`;
  const riskFlags = Array.isArray(j.risk_flags) ? j.risk_flags.map(explainFlag) : [];
  const evidence = Array.isArray(j.evidence) ? j.evidence.map(line=>{
    if (/consent=|status=|channel=|门禁（/.test(line)) return member.status==='unsubscribed'?'顾客已退订，不再发送提醒。':member.consent?'依顾客授权的渠道和频次处理。':'仅使用积分权益，顾客未开通提醒。';
    return String(line).replace('RFM 特征','到店记录').replace(/[A-Z]+(?:_[A-Z]+)+/g,explainFlag);
  }) : [];

  const defaultOvDecision =
    j.decision === 'REACH_RECOMMENDED' ? 'DEFER_COOLDOWN' : j.consent_ok ? 'REACH_RECOMMENDED' : 'REDLINE_BLOCKED';

  const overrideFormHtml = appState.aiOverrideOpen
    ? `
      <div class="td-override-box">
        <div class="td-override-row">
          <div class="form-row" style="margin-bottom:0">
            <label>覆写结论（未授权顾客受红线锁保护不可放行）</label>
            <select class="input input-sm" data-ov-field="decision">
              <option value="DEFER_COOLDOWN" ${defaultOvDecision === 'DEFER_COOLDOWN' ? 'selected' : ''}>稍后再联系</option>
              <option value="REACH_RECOMMENDED" ${defaultOvDecision === 'REACH_RECOMMENDED' ? 'selected' : ''}>建议按约定提醒</option>
              <option value="REDLINE_BLOCKED" ${defaultOvDecision === 'REDLINE_BLOCKED' ? 'selected' : ''}>保持禁发</option>
            </select>
          </div>
          <div class="form-row" style="margin-bottom:0">
            <label>操作人</label>
            <input type="text" class="input input-sm" data-ov-field="operator" value="值班店主" maxlength="24" />
          </div>
        </div>
        <div class="form-row" style="margin-bottom:0">
          <label>修改处理意见的原因</label>
          <input type="text" class="input input-sm" data-ov-field="reason" placeholder="例如：今日下雨客流偏少，延后至明日午市前提醒" maxlength="120" />
        </div>
        <div class="td-actions-btns">
          <button type="button" class="btn btn-primary btn-sm" data-ai-action="submit-override">${icon('check', 'i i-sm')}确认覆写并落盘</button>
          <button type="button" class="btn btn-ghost btn-sm" data-ai-action="cancel-override">取消</button>
        </div>
      </div>
    `
    : '';

  const historyHtml =
    appState.aiHistory.length > 0
      ? `
      <details class="td-history-details">
        <summary>审核记录（共 ${appState.aiHistoryMeta.total} 条 · 人工调整 ${appState.aiHistoryMeta.overrideCount} 条）</summary>
        <div class="td-history-list">
          ${appState.aiHistory
            .slice(0, 6)
            .map((h) => {
              const hm = DECISION_META[h.decision] || DECISION_META.DEFER_COOLDOWN;
              return `
                <div class="td-history-item">
                  <span><strong>${escapeHtml(h.member_name || h.member_id)}</strong> · ${escapeHtml(h.customer_tier || '')} · <span class="mono">${escapeHtml(h.id)}</span></span>
                  <span>
                    <span class="td-decision-pill ${hm.pillCls}">${escapeHtml(hm.label)}</span>
                    ${h.overridden ? '<span class="badge badge-amber">已人工覆写</span>' : ''}
                  </span>
                </div>
              `;
            })
            .join('')}
        </div>
      </details>
    `
      : '';

  return `
    <div class="td-head">
      <div class="td-verdict-row">
        <span class="td-verdict"><span class="td-seal ${dm.sealCls}">${icon(dm.icon)}</span>${escapeHtml(j.customer_tier || '熟客分层')}</span>
        <span class="td-decision-pill ${dm.pillCls}">${escapeHtml(dm.label)}</span>
        ${j.overridden ? '<span class="badge badge-amber">人工已覆写</span>' : ''}
      </div>
      <div class="td-source-group">
        <span class="td-source" title="复核方式">${icon('cpu', 'i i-sm')}${escapeHtml(sourceLabel)}</span>
      </div>
    </div>

    <p class="td-verdict-sub">${escapeHtml(j.verdict_label || '')}</p>

    <div class="td-grid">
      <div class="td-cell">
        <span class="td-cell-lbl">到店记录</span>
        <span class="td-cell-val">${escapeHtml(j.customer_tier || '—')}</span>
        <span class="td-cell-lbl" style="margin:2px 0 0">${escapeHtml(rfmText)}</span>
      </div>
      <div class="td-cell">
        <span class="td-cell-lbl">建议触达时机</span>
        <span class="td-cell-val ${j.decision === 'REDLINE_BLOCKED' ? 'is-danger' : ''}">${escapeHtml(timing.window || '—')}</span>
        <span class="td-cell-lbl" style="margin:2px 0 0">渠道：${escapeHtml(timing.channel_label || '无')}</span>
      </div>
      <div class="td-cell">
        <span class="td-cell-lbl">建议券面额 · 毛利护栏</span>
        <span class="td-cell-val ${coupon.discount_amount > 0 ? 'is-clay' : ''}">${escapeHtml(couponVal)}</span>
        <span class="td-cell-lbl" style="margin:2px 0 0">${escapeHtml(couponSub)}${coupon.margin_safe ? ' · 毛利安全' : ''}</span>
      </div>
      <div class="td-cell">
        <span class="td-cell-lbl">顾客授权红线状态</span>
        <span class="td-cell-val">${consentBadgeHtml(member)}</span>
        <span class="td-cell-lbl" style="margin:2px 0 0">${j.consent_ok ? '按约定提醒' : '未获授权，不发送提醒'}</span>
      </div>
    </div>

    <p class="td-reason">${escapeHtml(j.reasoning || '')}</p>

    ${
      riskFlags.length > 0
        ? `<div class="td-risk-row">${riskFlags
            .map(
              (f) =>
                `<span class="td-risk-flag ${j.decision === 'REDLINE_BLOCKED' ? '' : 'is-warn'}">${icon(
                  j.decision === 'REDLINE_BLOCKED' ? 'lock' : 'clock',
                  'i i-sm'
                )}${escapeHtml(f)}</span>`
            )
            .join('')}</div>`
        : ''
    }

    <div class="td-evidence">
      ${evidence.map((ev) => `<span class="td-ev is-hit">${icon('check', 'i i-sm')}${escapeHtml(ev)}</span>`).join('')}
    </div>

    <div class="td-meter">
      <span>${j.needs_human_review?'请店主核对建议':'建议仅供参考，未发券或发送提醒'}</span>
    </div>

    ${
      j.overridden && j.override
        ? `<div class="td-override-badge"><strong>人工覆写留痕</strong>：由「${escapeHtml(
            j.override.operator
          )}」将 ${escapeHtml(DECISION_META[j.override.previous_decision]?.label||'待核对')} 覆写为 <strong>${escapeHtml(
            DECISION_META[j.override.decision]?.label||'待核对'
          )}</strong>（原因：${escapeHtml(j.override.reason)} · ${fmtTime(j.override.at)}）</div>`
        : ''
    }

    <div class="td-actions">
      <span>${icon('pen', 'i i-sm')} 建议动作：${escapeHtml(j.suggested_action || '')}</span>
      <div class="td-actions-btns">
        ${
          showApplyDraft
            ? `<button type="button" class="btn btn-ghost btn-sm" id="btnApplyTierDraft">${icon('layers', 'i i-sm')}按分层套用草稿</button>`
            : ''
        }
        <button type="button" class="btn btn-ghost btn-sm" data-ai-action="refresh">${icon('cpu', 'i i-sm')}重评</button>
        <button type="button" class="btn btn-secondary btn-sm" data-ai-action="toggle-override">${icon('pen', 'i i-sm')}调整建议</button>
      </div>
    </div>

    ${overrideFormHtml}
    ${historyHtml}
  `;
}

function renderTierDecision(member) {
  const box = document.getElementById('tierDecisionCard');
  if (!box) return;
  if (!member) {
    box.innerHTML = '';
    return;
  }
  const { meta } = appState.data;
  box.dataset.templateId = recommendedTemplateForDecision(member, meta, appState.aiJudgement);
  box.innerHTML = buildAiDecisionHtml(member, { showApplyDraft: true });
}

function renderAnalyticsAiJudgeCard() {
  const box = document.getElementById('analyticsAiJudgeBody');
  if (!box || !appState.data) return;
  const member = getSelectedMember();
  box.innerHTML = buildAiDecisionHtml(member, { showApplyDraft: false });
}

async function runLiveCopyCheck(text) {
  const id=appState.selectedMemberId;
  const revision=copySequence;
  appState.composerCompliance={ok:false};
  document.getElementById('btnSendReminder').disabled=true;
  const res = await api('./api/compliance/check', { method: 'POST', body: { text,memberId:id } })
    .catch(()=>({data:{ok:false,message:'暂时不能核验，请稍后重试。'}}));
  const meter = document.getElementById('composerComplianceMeter');
  const sendBtn = document.getElementById('btnSendReminder');
  const member = getSelectedMember();

  if (revision!==copySequence || id!==appState.selectedMemberId || document.getElementById('composerMessageInput').value !== text) return;
  appState.composerCompliance = res.data;
  if (res.data.ok) {
    meter.className = 'compliance-meter pass';
    meter.innerHTML = `${icon('check')}<span>${escapeHtml(document.getElementById('composerMessageInput').dataset.basis||'已检查授权、权益与文案')} · 仅写入站内收件箱</span>`;
  } else {
    meter.className = 'compliance-meter fail';
    meter.innerHTML = `${icon('shieldX')}<span><strong>请修改文案</strong>：${escapeHtml(res.data.message)}</span>`;
  }

  if (member && member.canSendReminder) {
    sendBtn.disabled = !res.data.ok;
  } else {
    sendBtn.disabled = true;
  }
}

async function sendReminderNow({ forceBackendTest = false, customMember = null, customText = null, resultTargetId = 'composerResult' } = {}) {
  const member = customMember || getSelectedMember();
  if (!member) return;

  const input=document.getElementById('composerMessageInput');
  if(!forceBackendTest && (input.dataset.boundMember!==member.id || !member.canSendReminder || !input.value.trim()))return;
  const customMessage = customText ?? document.getElementById('composerMessageInput').value;
  const resultBox = document.getElementById(resultTargetId);

  document.getElementById('btnSendReminder').disabled=true;
  const res = await api('./api/reminders/send', {
    method: 'POST',
    body: {
      memberId: member.id,
      channel: member.consentChannel,
      customMessage,
      checkOnly: forceBackendTest
    }
  });

  if (resultBox) {
    resultBox.classList.remove('hidden');
    if (res.data.checkedOnly) {
      resultBox.className = 'composer-result ok';
      resultBox.textContent = res.data.reason;
    } else if (res.ok && res.data.ok) {
      resultBox.className = 'composer-result ok';
      resultBox.innerHTML = `${icon('check')} 已写入「${escapeHtml(member.nickname)}」的会员卡收件箱（模拟渠道：${escapeHtml(
        appState.data.meta.channelLabels[res.data.reminder.channel]
      )}）。可在顾客端「消息盒子」实时查收或一键退订。`;
      toast(`已写入 ${member.nickname} 的演示收件箱`, 'ok');
    } else {
      resultBox.className = 'composer-result err';
      resultBox.textContent=res.data.reason || '本次提醒未发送';
      toast('本次提醒未发送，请核对授权和文案', 'err');
    }
  }

  await refreshState(true);
}

/* --- TAB 4: 合规审计 --- */
function explainFlag(flag) {
  const labels={QUIET_HOURS_DEFERRED:'免打扰时段',FREQUENCY_CAP_REACHED:'已达到约定频次',RECENT_CONTACT_COOLDOWN:'近期已联系',
    JUST_VISITED_COOLDOWN:'刚到店，稍后再联系',CONSENT_REQUIRED_BLOCKED:'未授权',CONSENT_REQUIRED:'未授权',MEMBER_UNSUBSCRIBED:'顾客已退订',
    FREQUENCY_LIMIT:'已达到约定频次',CHANNEL_MISMATCH:'不符合授权渠道',MARGIN_GUARDRAIL_TRIGGERED:'折扣超过门店上限',
    LOSS_MAKING_DISCOUNT_REJECTED:'避免亏损',REAL_PHONE_BLOCKED:'请移除联系方式',ID_CARD_BLOCKED:'请移除身份信息',
    FALSE_PROMOTION_BLOCKED:'优惠待核实',COPY_COMPLIANCE_VIOLATION:'文案需修改',COUPON_USED:'券已核销',COUPON_EXPIRED:'已过期',
    wechat:'微信通知',sms:'短信',none:'不接收',COUPON_NOT_FOUND:'未找到券',COUPON_WRONG_OWNER:'非本人卡券'};
  return labels[flag] || (/[\u4e00-\u9fff]/.test(flag)?flag:'需核对');
}
function renderComplianceLogs(logs, summary) {
  const pillsEl = document.getElementById('auditSummaryPills');
  pillsEl.innerHTML = `
    <span class="badge badge-danger">未授权禁发拦截 ${summary.blockedSendsCount}</span>
    <span class="badge badge-danger">违规文案拦截 ${summary.blockedCopyCount}</span>
    <span class="badge badge-amber">异常核销拦截 ${summary.blockedRedemptionsCount}</span>
    <span class="badge badge-jade">已写入模拟收件箱 ${summary.totalSentReminders} 条</span>
  `;

  const typeLabel = {
    BLOCKED_SEND: '<span class="badge badge-danger">红线1 · 禁发拦截</span>',
    BLOCKED_COPY: '<span class="badge badge-danger">红线2 · 违规文案拦截</span>',
    COUPON_REDEEM_BLOCKED: '<span class="badge badge-amber">券核销异常拦截</span>',
    UNSUBSCRIBED: '<span class="badge badge-neutral">顾客一键退订</span>',
    CONSENT_GRANTED: '<span class="badge badge-jade">顾客自愿授权</span>',
    ENROLLED_NO_MSG: '<span class="badge badge-neutral">入会(不收消息)</span>'
  };

  const tbody = document.getElementById('complianceLogBody');
  tbody.innerHTML = logs
    .map(
      (l) => `
      <tr>
        <td class="mono">${fmtTime(l.createdAt)}</td>
        <td>${typeLabel[l.type] || '操作记录'}</td>
        <td><strong>${escapeHtml(l.memberName || '—')}</strong> <span class="mono text-muted">${escapeHtml(l.memberId || '')}</span></td>
        <td class="mono">${escapeHtml(explainFlag(l.code || l.channel || '—'))}</td>
        <td>${l.type==='BLOCKED_COPY'?'文案已拦截，未向顾客发送。请核实优惠条件并删除夸大或功效描述。':escapeHtml(l.detail)}</td>
      </tr>
    `
    )
    .join('');
}

function switchMerchantTab(tabName) {
  appState.activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tabName);
  });
  document.querySelectorAll('.tab-panel').forEach((p) => {
    p.classList.toggle('active', p.id === `panel-${tabName}`);
  });
}

function bindMerchantEvents() {
  document.getElementById('btnBackToStage')?.addEventListener('click', () => {
    window.location.href = './?view=stage';
  });

  document.getElementById('btnResetDemo')?.addEventListener('click', async () => {
    if (!confirm('重置会清除本次新增的会员、流水与审计记录。确认恢复模拟数据？')) return;
    const res = await api('./api/admin/reset-demo', { method: 'POST' });
    if (res.ok) {
      appState.posCart = [];
      appState.activeDrilldown = null;
      document.getElementById('posReceiptBox').classList.add('hidden');
      document.getElementById('composerResult').classList.add('hidden');
      toast('已恢复初始模拟熟客数据', 'ok');
      await refreshState(false);
    }
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchMerchantTab(btn.dataset.tab));
  });

  document.querySelectorAll('.window-switch .chip').forEach((btn) => {
    btn.addEventListener('click', async () => {
      appState.windowDays = Number(btn.dataset.window);
      document.querySelectorAll('.window-switch .chip').forEach((c) => c.classList.toggle('active', c === btn));
      await refreshState(true);
    });
  });

  document.getElementById('btnCloseDrilldown').addEventListener('click', () => {
    appState.activeDrilldown = null;
    renderAnalytics();
  });

  document.getElementById('posMemberSelect').addEventListener('change', (e) => {
    selectMember(e.target.value);
  });

  document.getElementById('btnClearCart').addEventListener('click', () => {
    appState.posCart = [];
    document.getElementById('posSubtotalInput').value = '';
    syncPosCartUI(false);
  });

  document.getElementById('posSubtotalInput').addEventListener('input', () => {
    updateSettlementPreview();
  });

  document.getElementById('posCouponInput').addEventListener('input', () => {
    appState.posVerifiedCoupon = null;
    document.getElementById('posCouponBanner').classList.add('hidden');
    updateSettlementPreview();
  });
  document.getElementById('btnVerifyCoupon').addEventListener('click', verifyPosCouponLive);
  document.getElementById('btnSubmitOrder').addEventListener('click', async (e) => {
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await submitPosOrder();
    } finally {
      button.disabled = false;
    }
  });

  document.getElementById('btnIssueBirthdayBatch').addEventListener('click', async () => {
    const res = await api('./api/coupons/issue-birthday', { method: 'POST' });
    if (res.ok) {
      const { month, issuedCount, skippedCount } = res.data;
      toast(`${month}月生日券核发完成：新发 ${issuedCount} 张，已发跳过 ${skippedCount} 人`, 'ok');
      await refreshState(true);
    }
  });

  document.querySelectorAll('#memberFilterBar .chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.memberFilter = btn.dataset.filter;
      document.querySelectorAll('#memberFilterBar .chip').forEach((c) => c.classList.toggle('active', c === btn));
      renderMembersTable();
    });
  });

  document.getElementById('memberSearchInput').addEventListener('input', (e) => {
    appState.memberSearch = e.target.value;
    renderMembersTable();
  });

  document.getElementById('newCopy').addEventListener('click',()=>suggestCopy(getSelectedMember()));
  document.getElementById('composerTemplateSelect').addEventListener('change', (e) => {
    copySequence++;
    document.getElementById('newCopy').disabled=!getSelectedMember()?.canSendReminder;
    if(!e.target.value){suggestCopy(getSelectedMember());return;}
    document.getElementById('composerMessageInput').dataset.manual='1';
    const tpl = appState.data.templates.find((t) => t.id === e.target.value);
    const member = getSelectedMember();
    if (tpl && member) {
      const msg = renderTemplateMessageForMember(tpl.content, member);
      const field=document.getElementById('composerMessageInput');
      if(field.value&&field.value!==msg&&!confirm('采用模板并替换当前文案？\n'+msg)){e.target.value='';return;}
      field.dataset.basis='';
      field.value=msg;
      runLiveCopyCheck(msg);
    }
  });

  document.getElementById('composerMessageInput').addEventListener('input', (e) => {
    copySequence++;
    document.getElementById('newCopy').disabled=!getSelectedMember()?.canSendReminder;
    e.target.dataset.manual='1';e.target.dataset.basis='';runLiveCopyCheck(e.target.value);
  });

  document.getElementById('btnSendReminder').addEventListener('click', () => sendReminderNow());

  // 分层决策卡与看板 AI 裁决卡共享交互（套用草稿 / 重新评估 / 调整建议）
  const bindAiDecisionBox = (container) => {
    if (!container) return;
    container.addEventListener('click', async (e) => {
      if (e.target.closest('#btnApplyTierDraft')) {
        const member = getSelectedMember();
        const tplId = document.getElementById('tierDecisionCard').dataset.templateId;
        const tpl = appState.data?.templates.find((t) => t.id === tplId) || appState.data?.templates[0];
        if (!member || !tpl) return;
        const tplSelect = document.getElementById('composerTemplateSelect');
        const msgInput = document.getElementById('composerMessageInput');
        const next = renderTemplateMessageForMember(tpl.content, member);
        if (!member.canSendReminder || msgInput.dataset.boundMember!==member.id) return;
        if (msgInput.value && msgInput.value!==next && !confirm('采用候选并替换当前文案？\n'+next)) return;
        tplSelect.value = tpl.id;
        document.getElementById('newCopy').disabled=false;
        copySequence++;msgInput.dataset.manual='1';msgInput.dataset.basis='';msgInput.value = next;
        runLiveCopyCheck(msgInput.value);
        msgInput.focus({ preventScroll: true });
        return;
      }
      const actionBtn = e.target.closest('[data-ai-action]');
      if (!actionBtn) return;
      const act = actionBtn.dataset.aiAction;
      if (act === 'refresh') {
        if (appState.selectedMemberId) {
          await fetchAiJudgement(appState.selectedMemberId, { force: true });
        }
      } else if (act === 'toggle-override') {
        appState.aiOverrideOpen = !appState.aiOverrideOpen;
        renderTierDecision(getSelectedMember());
        renderAnalyticsAiJudgeCard();
      } else if (act === 'cancel-override') {
        appState.aiOverrideOpen = false;
        renderTierDecision(getSelectedMember());
        renderAnalyticsAiJudgeCard();
      } else if (act === 'submit-override') {
        actionBtn.disabled = true;
        try {
          await submitAiOverride(container);
        } finally {
          actionBtn.disabled = false;
        }
      }
    });
  };
  bindAiDecisionBox(document.getElementById('tierDecisionCard'));
  bindAiDecisionBox(document.getElementById('analyticsAiJudgeBody'));

  const analyticsAiPicker = document.getElementById('analyticsAiMemberSelect');
  if (analyticsAiPicker) {
    analyticsAiPicker.addEventListener('change', (e) => {
      selectMember(e.target.value);
    });
  }
  const btnAnalyticsRunAi = document.getElementById('btnAnalyticsRunAiJudge');
  if (btnAnalyticsRunAi) {
    btnAnalyticsRunAi.addEventListener('click', () => {
      if (appState.selectedMemberId) {
        fetchAiJudgement(appState.selectedMemberId, { force: true });
      }
    });
  }

  // 合规审计 Tab 折叠自检区内的红线试测按钮
  document.getElementById('btnTestForbiddenCopy').addEventListener('click', async () => {
    const consentedMember =
      appState.data?.members?.find((m) => m.id === appState.selectedMemberId && m.canSendReminder) ||
      appState.data?.members?.find((m) => m.canSendReminder);
    if (!consentedMember) {
      toast('当前没有已授权熟客，无法核验违规词拦截', 'err');
      return;
    }
    const badText = '【拦截测试】最正宗 / 第一 / 养胃 / 五星返现';
    await sendReminderNow({
      forceBackendTest: false,
      customMember: consentedMember,
      customText: badText,
      resultTargetId: 'auditSelfCheckResult'
    });
  });

  document.getElementById('btnTestBlockedSend').addEventListener('click', async () => {
    const selected = getSelectedMember();
    const target =
      selected && !selected.canSendReminder
        ? selected
        : appState.data?.members?.find((m) => m.status === 'unsubscribed' || !m.consent);
    if (!target) {
      toast('当前所有熟客均已授权，可先在顾客端退订一位后再核验禁发拦截', 'err');
      return;
    }
    await sendReminderNow({
      forceBackendTest: false,
      customMember: target,
      customText: `${target.nickname}您好，店里今日热面备好，欢迎常来坐坐，回复TD退订。`,
      resultTargetId: 'auditSelfCheckResult'
    });
  });

  document.getElementById('btnSaveTemplate').addEventListener('click', async () => {
    const name = document.getElementById('newTplName').value.trim();
    const content = document.getElementById('newTplContent').value.trim();
    const res = await api('./api/templates', {
      method: 'POST',
      body: { name, scene: '自定义', content }
    });
    if (res.ok) {
      document.getElementById('newTplName').value = '';
      document.getElementById('newTplContent').value = '';
      toast(`模板「${res.data.template.name}」校验通过并已保存`, 'ok');
      await refreshState(true);
    } else {
      toast(`模板被红线拦截：${res.data.reason}`, 'err');
      await refreshState(true);
    }
  });

  // 接收舞台外壳与对话助手的指令
  window.addEventListener('message', async (e) => {
    if (e.origin !== window.location.origin || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'saig:selectMember' && e.data.memberId) {
      await selectMember(e.data.memberId, { notifyParent: false });
    } else if (e.data.type === 'saig:switchMerchantTab' && e.data.tab) {
      switchMerchantTab(e.data.tab);
      if (e.data.memberId) {
        await selectMember(e.data.memberId, { notifyParent: false });
      }
    } else if (e.data.type === 'saig:useCoupon' && e.data.code) {
      if (e.data.memberId) {
        await selectMember(e.data.memberId, { notifyParent: false });
      }
      switchMerchantTab('pos');
      document.getElementById('posCouponInput').value = e.data.code;
      const subInput = document.getElementById('posSubtotalInput');
      if (!Number(subInput.value)) subInput.value = '34';
      await verifyPosCouponLive();
    }
  });
}

// 复用看板内的听写与通话。只展示候选草稿，顾客资料与原话均不发送给模型。
function bindRepeatQuestion() {
  const grid = document.getElementById('kpiGrid');
  const panel = document.getElementById('panel-analytics');
  const cards = document.createElement('div');
  cards.id='draftCandidates';
  cards.hidden=true;
  let revision=0;
  function connect() {
    const field=panel.querySelector('[data-saig-key=repeat] input');
    if (!field || field.saigAnswer) return;
    grid.before(cards);
    field.placeholder='查复购率，或为寿星拟问候';
    field.setAttribute('aria-label',field.placeholder);
    field.saigAnswer=async (message,signal)=>{
      const turn=++revision;
      const question=message.normalize('NFKC').trim();
      const state=appState.data;
      if (!state) return '正在读取门店记录。';
      cards.replaceChildren();cards.hidden=true;
      const stale=()=>turn!==revision||signal?.aborted||appState.activeTab!=='analytics'||state!==appState.data;
      if (/发送给|确认发送|帮我发出去|全部发送|群发|直接发|发出去|立即发|核发|核销|确认写入/.test(question))
        return '这里仅查统计和拟稿，不发送、不核销。请在对应工作区核对后手动确认。';
      if (!/问候|提醒|拟稿|草稿|生日|寿星|没来|未到店|唤醒|回访|到店文案|写一|只给/.test(question)||/退订率|退订占比/.test(question))
        return answerMetrics(question,state,async d=>{
          const r=await api('./api/state?windowDays='+d);
          return r.ok ? r.data.analytics : null;
        });
      const plan=selectAudience(state,question);
      if(plan.problem)return plan.problem;
      if(!plan.items.length)return plan.summary+'没有符合条件的可提醒顾客，未拟稿。';
      if(plan.countOnly||!/写|拟稿|草稿|生成|准备|文案|拟一|拟个/.test(question))
        return plan.summary+'没有生成或发送消息。';
      const recipients=plan.items;
      const suggestions=await Promise.all(recipients.map(async ({member})=>{
        const res=await api('./api/reminders/draft',{method:'POST',body:{
          memberId:member.id,requireConsent:true,interactive:recipients.length<=2,customNote:writingPreferences(question)
        }}).catch(()=>null);
        const draft=res?.data;
        if(!res?.ok||!draft?.message||draft.memberId!==member.id||!draft.canSend)return null;
        return {member,draft};
      }));
      if(stale())return '门店记录或选择已变化，请重新核对。';
      for(const item of suggestions.filter(Boolean)){
        const {member,draft}=item;
        const card=document.createElement('section');
        card.className='card';
        const title=document.createElement('strong');
        title.textContent=member.nickname+' · '+(draft.usedAi?'AI 拟稿':'店内拟稿');
        const text=document.createElement('p');
        text.textContent=draft.message;
        const use=document.createElement('button');
        use.type='button';use.className='btn btn-secondary btn-sm';
        use.textContent='带入此人的编辑框';
        use.onclick=async()=>{
          if (turn!==revision||state!==appState.data||!member.canSendReminder) return toast('记录已变化，请重新拟稿','err');
          const input=document.getElementById('composerMessageInput');
          if(input.value && input.value!==draft.message && !confirm('编辑框已有内容，确认换成这条草稿？'))return;
          use.disabled=true;
          try{
            const before=copySequence;
            const detail=await api('./api/members/'+encodeURIComponent(member.id));
            if(!detail.ok||!detail.data?.sendEligibility?.allowed||detail.data.member?.id!==member.id||before!==copySequence||stale())return toast('请重新核对授权与选择，已保留原文','err');
            await selectMember(member.id,{detail:detail.data});
            if(turn!==revision||state!==appState.data||input.dataset.boundMember!==member.id||!getSelectedMember()?.canSendReminder)
              return toast('会员或授权已变化，请重新核对','err');
            switchMerchantTab('members');
            copySequence++;
            input.value=draft.message;
            input.dataset.manual='1';
            input.dataset.basis=(draft.usedAi?'AI 拟稿':'店内拟稿')+' · '+draft.basis.source;
            document.getElementById('composerTemplateSelect').value='';
            input.focus();
            await runLiveCopyCheck(input.value);
          } finally { use.disabled=false; }
        };
        card.append(title,text,use);cards.append(card);
      }
      const count=cards.childElementCount;
      cards.hidden=!count;
      if(!count)return plan.summary+'授权或权益需复核，未取得有效草稿。';
      return plan.summary+`已准备 ${count} 份草稿，未发送。请核对后选择要编辑的内容。`;
    };
  }
  new MutationObserver(connect).observe(panel,{childList:true});
  connect();
}

async function initMerchantView() {
  bindRepeatQuestion();
  bindMerchantEvents();
  await refreshState(false);

  let timer = null;
  connectSse(
    './api/events?role=merchant',
    (evName, payload) => {
      if (evName === 'hello') return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await refreshState(true);
        if (evName === 'member_unsubscribed' && payload.memberId === appState.selectedMemberId) {
          toast('当前熟客刚刚退订，店主端已同步锁定禁发！', 'err');
        } else if (evName === 'member_resubscribed' && payload.memberId === appState.selectedMemberId) {
          toast('当前熟客已主动重新开启消息提醒授权', 'ok');
        }
      }, 80);
    },
    (online) => {
      const badge = document.getElementById('merchantSseBadge');
      if (badge) {
        badge.textContent = online ? '已连接' : '重连中…';
        badge.classList.toggle('is-offline', !online);
      }
    }
  );
}

/* ========================================================================
   视图 3：独立顾客手机卡（?view=customer&member=M1003，无任何全店下拉框）
   ======================================================================== */
function getCustomerMemberId() {
  return MEMBER_PARAM;
}

async function loadCustomerDetail() {
  const id = getCustomerMemberId();
  if (!id) {
    document.getElementById('phoneCardView').innerHTML =
      '<div class="empty-state"><p>请从自己的会员卡链接进入。</p><a class="btn btn-primary btn-sm" href="./?view=enroll">自愿入会</a></div>';
    return;
  }
  const res = await api(`./api/members/${encodeURIComponent(id)}?role=customer${PREVIEW?'&preview=1':''}`);
  if (!res.ok) {
    document.getElementById('phoneCardView').innerHTML = `
      <div class="empty-state">
        <p>${escapeHtml(res.data.reason || '未找到该熟客卡')}</p>
        <a class="btn btn-primary btn-sm" style="margin-top:12px" href="./?view=enroll">扫码一步入会领卡</a>
      </div>
    `;
    return;
  }
  appState.customerDetail = res.data;
  renderCustomerCard();
}

function renderCustomerCard() {
  const detail = appState.customerDetail;
  if (!detail) return;
  const { member, coupons, reminders, pointsLedger, meta } = detail;
  const validUnused = coupons.filter((c) => c.effectiveStatus === 'unused');

  document.getElementById('phoneVipCard').innerHTML = `
    <div class="vip-top">
      <div>
        <div class="vip-name">${escapeHtml(member.nickname)}</div>
        <div class="vip-id mono">${escapeHtml(member.mockPhone)} · 模拟熟客卡</div>
      </div>
      <span class="pill pill-sim" style="background:rgba(255,248,238,0.16);color:#fff8ee;border-color:rgba(255,248,238,0.3)">
        ${member.birthdayMonth}月生辰
      </span>
    </div>
    <div class="vip-stats">
      <div>
        <div class="vip-stat-val">${member.pointsBalance}</div>
        <div class="vip-stat-lbl">当前积分</div>
      </div>
      <div>
        <div class="vip-stat-val">${validUnused.length}</div>
        <div class="vip-stat-lbl">可用熟客券</div>
      </div>
      <div>
        <div class="vip-stat-val">${member.visitCount}</div>
        <div class="vip-stat-lbl">到店次数</div>
      </div>
    </div>
    <div class="vip-foot">
      <span>常吃：${escapeHtml(member.favoriteDish)}</span>
      <span>累计消费：${fmtMoney(member.totalSpent)}</span>
    </div>
  `;

  // 消息提醒授权开关卡片（已授权提供一键退订；未授权/已退订提供自主开关卡片）
  const consentBar = document.getElementById('phoneConsentBar');
  if (member.status === 'active' && member.consent) {
    consentBar.innerHTML = `
      <div class="consent-bar-row">
        <div class="consent-state is-on">
          <span class="rs-track" aria-hidden="true"><span class="rs-thumb"></span></span>
          <div>
            <div class="consent-state-title">消息提醒授权：已开启</div>
            <div class="consent-state-sub">${escapeHtml(
              meta.channelLabels[member.consentChannel]
            )} · ${escapeHtml(meta.frequencyLabels[member.frequencyCap] || '')}</div>
          </div>
        </div>
        <button type="button" class="btn btn-danger-outline btn-sm" id="btnPhoneOneClickUnsub">${icon('bellOff')}一键退订</button>
      </div>
    `;
    document.getElementById('btnPhoneOneClickUnsub').addEventListener('click', () => oneClickUnsubscribe(member.id));
  } else {
    const statusText =
      member.status === 'unsubscribed'
        ? `已退订所有消息（${fmtTime(member.unsubscribedAt)}）`
        : '当前仅积分享券，未授权任何消息';
    consentBar.innerHTML = `
      <div class="consent-switch-card">
        <div class="consent-bar-row">
          <div class="consent-state is-off">
            <span class="rs-track" aria-hidden="true"><span class="rs-thumb"></span></span>
            <div>
              <div class="consent-state-title">消息提醒授权：已关闭</div>
              <div class="consent-state-sub">${escapeHtml(statusText)}</div>
            </div>
          </div>
        </div>
        <div class="consent-optin-panel">
          <div class="consent-optin-row">
            <select id="customerOptInChannel" class="input input-sm" aria-label="接收渠道">
              <option value="wechat">微信服务通知</option>
              <option value="sms">短信提醒</option>
            </select>
            <select id="customerOptInFreq" class="input input-sm" aria-label="接收频次">
              <option value="biweekly_1">每两周最多1次</option>
              <option value="weekly_1">每周最多1次</option>
              <option value="monthly_2">每月最多2次</option>
            </select>
          </div>
          <button type="button" class="btn btn-secondary btn-sm btn-block" id="btnPhoneResub">${icon('bell')}自主开启消息提醒授权</button>
        </div>
      </div>
    `;
    document.getElementById('btnPhoneResub').addEventListener('click', () => {
      const ch = document.getElementById('customerOptInChannel').value;
      const freq = document.getElementById('customerOptInFreq').value;
      resubscribeFromPhone(member.id, ch, freq);
    });
  }

  document.getElementById('pTabCouponNum').textContent = String(validUnused.length);
  document.getElementById('pTabInboxNum').textContent = String(reminders.length);

  // Sub-panel 1: Coupons
  const couponsEl = document.getElementById('pPanel-coupons');
  if (coupons.length === 0) {
    couponsEl.innerHTML = '<div class="empty-state">暂无卡券，消费累计满 100 积分或生日月将自动发券</div>';
  } else {
    couponsEl.innerHTML = coupons
      .map((c) => {
        const st = c.effectiveStatus;
        const label = st === 'unused' ? (EMBED ? '去收银核销' : '出示核销') : st === 'used' ? '已核销' : '已过期';
        return `
          <div class="h5-coupon is-${st}">
            <div>
              <div style="font-weight:700;font-size:13px">${escapeHtml(c.title)}</div>
              <div class="mono text-muted" style="font-size:11px">${escapeHtml(c.code)} · 满¥${c.minSpend}可用 · 止${fmtDate(c.expiresAt)}</div>
            </div>
            <div style="text-align:right">
              <div class="h5-coupon-val">¥${c.discountAmount}</div>
              <button type="button" class="btn btn-ghost btn-sm btn-use-in-pos" data-code="${escapeHtml(c.code)}" data-status="${st}">${label}</button>
            </div>
          </div>
        `;
      })
      .join('');

    couponsEl.querySelectorAll('.btn-use-in-pos').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (EMBED && window.parent !== window) {
          window.parent.postMessage({ type: 'saig:useCoupon', memberId: member.id, code: btn.dataset.code }, window.location.origin);
          toast(`已将券码 ${btn.dataset.code} 传给店主收银台`, 'info');
        } else {
          toast(`请向店员出示券码：${btn.dataset.code}`, 'info');
        }
      });
    });
  }

  // Sub-panel 2: Inbox + Reply "TD"
  const inboxEl = document.getElementById('pPanel-inbox');
  const msgsHtml =
    reminders.length === 0
      ? '<div class="empty-state">暂无收到的门店消息提醒</div>'
      : reminders
          .map(
            (r) => `
        <div class="h5-msg">
          <div class="h5-msg-head">
            <span>${escapeHtml(meta.channelLabels[r.channel] || r.channel)}</span>
            <span class="mono">${fmtTime(r.createdAt)}</span>
          </div>
          <div>${escapeHtml(r.content)}</div>
          ${
            member.consent && member.status === 'active'
              ? `<div class="h5-msg-foot"><button type="button" class="btn btn-danger-outline btn-sm btn-msg-unsub">${icon('bellOff')}一键退订此类提醒</button></div>`
              : ''
          }
        </div>
      `
          )
          .join('');

  inboxEl.innerHTML = `
    ${msgsHtml}
    <div class="reply-box">
      <label style="display:block;font-size:11.5px;color:var(--ink-muted);margin-bottom:5px">模拟回复（输入 TD 或 退订 即刻退订）</label>
      <div class="input-with-btn">
        <input type="text" id="phoneReplyInput" class="input input-sm" placeholder="输入 TD 回复退订" />
        <button type="button" class="btn btn-secondary btn-sm" id="btnSendPhoneReply">回复</button>
        <button type="button" class="btn btn-danger-outline btn-sm" id="btnQuickReplyTd" title="一键发送 TD 退订">回复 TD</button>
      </div>
    </div>
  `;

  inboxEl.querySelectorAll('.btn-msg-unsub').forEach((b) => {
    b.addEventListener('click', () => oneClickUnsubscribe(member.id));
  });

  const submitReply = async (txt) => {
    const clean = (txt || '').trim();
    if (!clean) return;
    const res = await api(`./api/members/${encodeURIComponent(member.id)}/reply`, {
      method: 'POST',
      body: { text: clean }
    });
    if (res.ok) {
      toast(res.data.replyFeedback, res.data.action === 'UNSUBSCRIBED' ? 'ok' : 'info');
      const inputEl = document.getElementById('phoneReplyInput');
      if (inputEl) inputEl.value = '';
      await loadCustomerDetail();
    } else {
      toast(res.data.reason || '回复失败', 'err');
    }
  };

  document.getElementById('btnSendPhoneReply').addEventListener('click', () => {
    submitReply(document.getElementById('phoneReplyInput').value);
  });
  document.getElementById('btnQuickReplyTd').addEventListener('click', () => {
    submitReply('TD');
  });

  // Sub-panel 3: Points Ledger
  const pointsEl = document.getElementById('pPanel-points');
  pointsEl.innerHTML =
    pointsLedger.length === 0
      ? '<div class="empty-state">暂无积分记录</div>'
      : pointsLedger
          .map(
            (p) => `
      <div class="ledger-row">
        <div>
          <div style="font-weight:600">${escapeHtml(p.note)}</div>
          <div class="mono text-muted" style="font-size:11px">${fmtTime(p.createdAt)} · 余额 ${p.balanceAfter} 分</div>
        </div>
        <strong class="mono text-jade">+${p.delta}</strong>
      </div>
    `
          )
          .join('');

  if (PREVIEW) {
    document.body.classList.add('card-preview');
    document.querySelectorAll('#phoneCardView button:not(.phone-subtab),#phoneCardView input,#phoneCardView select').forEach(el=>el.disabled=true);
    const note=document.createElement('p');note.className='preview-note';
    note.textContent='会员卡预览。只有顾客本人可以修改提醒设置。';
    consentBar.replaceChildren(note);
  }
  const footerNote = document.getElementById('customerFooterNote');
  if (footerNote && !EMBED) {
    footerNote.innerHTML = `
      <span>仅展示您本人的熟客卡数据 · 无其他顾客隐私</span>
      <a href="./?view=enroll">新客扫码一步入会</a>
    `;
  }
}

async function oneClickUnsubscribe(memberId) {
  const res = await api(`./api/members/${encodeURIComponent(memberId)}/unsubscribe`, {
    method: 'POST',
    body: { source: 'h5_one_click' }
  });
  if (res.ok) {
    toast(`「${res.data.member.nickname}」已一键退订，店主工作台已实时锁定禁发`, 'ok');
    await loadCustomerDetail();
  } else {
    toast(res.data.reason || '退订失败', 'err');
  }
}

async function resubscribeFromPhone(memberId, consentChannel = 'wechat', frequencyCap = 'biweekly_1') {
  const res = await api(`./api/members/${encodeURIComponent(memberId)}/resubscribe`, {
    method: 'POST',
    body: { consent: true, consentChannel, frequencyCap }
  });
  if (res.ok) {
    toast(`「${res.data.member.nickname}」已自主开启消息提醒授权`, 'ok');
    await loadCustomerDetail();
  } else {
    toast(res.data.reason || '开启失败', 'err');
  }
}

async function initCustomerView() {
  document.querySelectorAll('.phone-subtab').forEach((btn) => {
    btn.addEventListener('click', () => {
      appState.phoneSubTab = btn.dataset.ptab;
      document.querySelectorAll('.phone-subtab').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.phone-subpanel').forEach((p) => {
        p.classList.toggle('active', p.id === `pPanel-${btn.dataset.ptab}`);
      });
    });
  });

  await loadCustomerDetail();
  if (!appState.customerDetail) return;

  const memberId = getCustomerMemberId();
  let timer = null;
  connectSse(
    `./api/events?role=customer&member=${encodeURIComponent(memberId)}${PREVIEW?'&preview=1':''}`,
    (evName) => {
      if (evName === 'hello') return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        await loadCustomerDetail();
        if (evName === 'reminder_sent') {
          toast('收到一条新的门店到店提醒，可在「消息盒子」查看', 'info');
        } else if (evName === 'order_created') {
          toast('门店收银入账已同步更新您的积分与卡券', 'ok');
        }
      }, 80);
    },
    (online) => {
      const dot = document.getElementById('customerSseDot');
      if (dot) {
        dot.textContent = online ? '本人视角 · 实时同步' : '重连中…';
        dot.classList.toggle('is-offline', !online);
      }
    }
  );
}

/* ========================================================================
   视图 4：独立顾客扫码一步入会页（?view=enroll）
   ======================================================================== */
async function initEnrollView() {
  const metaRes = await api('./api/enroll-meta');
  if (metaRes.ok) {
    const { menu, currentMonth } = metaRes.data;
    const dishSel = document.getElementById('enrollDish');
    dishSel.innerHTML = (menu || [])
      .map((m) => `<option value="${escapeHtml(m.name)}">${escapeHtml(m.name)}</option>`)
      .join('');

    const bdSel = document.getElementById('enrollBirthday');
    bdSel.innerHTML = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const isCur = m === currentMonth;
      return `<option value="${m}" ${isCur ? 'selected' : ''}>${m} 月${isCur ? '（本月立领生日券）' : ''}</option>`;
    }).join('');
  }

  document.querySelectorAll('input[name="enrollConsentChannel"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      const val = document.querySelector('input[name="enrollConsentChannel"]:checked').value;
      document.getElementById('enrollFreqRow').classList.toggle('hidden', val === 'none');
    });
  });

  const cardKey=freshKey();
  document.getElementById('enrollForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnSubmitEnroll');
    btn.disabled = true;

    try {
      const nickname = document.getElementById('enrollNickname').value.trim();
      const mockPhone = document.getElementById('enrollMockPhone').value.trim();
      const favoriteDish = document.getElementById('enrollDish').value;
      const birthdayMonth = Number(document.getElementById('enrollBirthday').value);
      const consentChannel = document.querySelector('input[name="enrollConsentChannel"]:checked').value;
      const consent = consentChannel !== 'none';
      const frequencyCap = consent ? document.getElementById('enrollFreq').value : 'none';

      const res = await api('./api/members/enroll', {
        method: 'POST', headers:{'Content-Type':'application/json','X-Member-Key':cardKey},
        body: {
          nickname,
          mockPhone,
          favoriteDish,
          birthdayMonth,
          consent,
          consentChannel,
          frequencyCap
        }
      });

      if (!res.ok) {
        toast(res.data.reason || '入会失败', 'err');
        return;
      }

      const newMember = res.data.member;
      rememberCard(newMember.id,cardKey);
      btn.dataset.completed='1';
      const bdNotice =
        res.data.newlyIssuedCoupons?.length > 0
          ? `，已自动发放本月生日券 ${res.data.newlyIssuedCoupons[0].code}`
          : '';
      toast(`欢迎「${newMember.nickname}」一步入会！赠 20 积分${bdNotice}`, 'ok');

      setTimeout(() => {
        const nextUrl = `./?view=customer&member=${encodeURIComponent(newMember.id)}${EMBED ? '&embed=1' : ''}`;
        window.location.href = nextUrl;
      }, 260);
    } finally {
      if(!btn.dataset.completed)btn.disabled = false;
    }
  });
}

/* ========================================================================
   启动分派
   ======================================================================== */
if (await allowView(PREVIEW?'stage':VIEW,MEMBER_PARAM,'./?view=enroll')) {
syncRootVisibility();
if (VIEW === 'stage') {
  initStageView();
} else if (VIEW === 'merchant') {
  initMerchantView();
} else if (VIEW === 'customer') {
  initCustomerView();
} else if (VIEW === 'enroll') {
  initEnrollView();
}

enableWorkspace();
}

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
