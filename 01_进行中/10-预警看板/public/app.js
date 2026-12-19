window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
import { compileBoardSearch, selectBoard } from './query.mjs';
import { cameraLabel, eventNo, evidenceLabel, sceneLabel } from './labels.mjs';
(() => {
  'use strict';

  // All requests are relative so the board works behind a sub-path reverse proxy.
  const API = './api';

  // 品牌站展示层：window.StreetPlate 存在时按告警类别/摘要匹配 AI 摄影示意，替换卡通示意抓拍（仅展示）。
  // 原 /api/shot 示意图保留为「算法图层」可切回核对；本地无 StreetPlate 时保持原样。
  const PLATE_NOTE = 'AI合成演练示意 · 按告警类别匹配场景，指标来自合成参数';
  function plateUrlForAlert(alert) {
    return window.StreetPlate?.alertUrl(alert) || '';
  }

  const STATUS_LABELS = {
    pending: '待复核',
    confirmed: '已确认',
    false_positive: '误报',
    resolved: '已处置',
  };

  const SEVERITY_LABELS = { high: '较高', medium: '中等', low: '较低' };

  const TIER_LABELS = {
    critical: '一级优先',
    high: '二级关注',
    medium: '常态复核',
    low: '低优先',
  };

  const DECISION_LABELS = {
    PRIORITY_CONFIRM_DISPATCH: '优先人工核对',
    DEDUP_MERGE_REVIEW: '归并复核',
    VERIFY_FALSE_POSITIVE_RISK: '重点甄别误报',
    REVIEW_STANDARD_QUEUE: '常态队列复核',
    ALREADY_CLOSED_ARCHIVE: '已闭环归档',
    ESCALATE_MANUAL_TRIAGE: '加密人工分级',
    BALANCED_SHIFT_TRIAGE: '均衡值班分级',
  };

  const FLAG_LABELS = {
    life_safety_priority: '生命安全优先',
    multi_alert_deduplicated: '有同类提示',
    cross_category_resonance: '同点位多类提示',
    possible_false_positive: '疑似误报',
    elevated_district_risk: '街区风险抬升',
  };

  const RISK_LEVEL_TONE = { critical: 'red', high: 'amber', elevated: 'amber', low: 'sky' };

  const OVERRIDE_PRESETS = ['升级一级优先', '保持常态观察', '归并至主条目', '疑似误报待甄别'];

  const SVG_ATTRS =
    'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  const ICON = {
    ai: `<svg ${SVG_ATTRS}><rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v3M14 3v3M10 18v3M14 18v3M3 10h3M3 14h3M18 10h3M18 14h3"/></svg>`,
    arrow: `<svg ${SVG_ATTRS}><path d="M5 12h14M13 6l6 6-6 6"/></svg>`,
    refresh: `<svg ${SVG_ATTRS}><path d="M20.5 12a8.5 8.5 0 1 1-2.6-6.1"/><path d="M20.5 4v4.5H16"/></svg>`,
    layers: `<svg ${SVG_ATTRS}><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></svg>`,
    pen: `<svg ${SVG_ATTRS}><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>`,
    chevron: `<svg ${SVG_ATTRS}><path d="m6 9 6 6 6-6"/></svg>`,
    zoom: `<svg ${SVG_ATTRS}><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2M11 8.5v5M8.5 11h5"/></svg>`,
    lock: `<svg ${SVG_ATTRS}><rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
    phone: `<svg ${SVG_ATTRS}><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/></svg>`,
  };

  const appState = {
    meta: null,
    categories: [],
    points: [],
    allAlerts: [],
    selectedAlertId: null,
    selectedPointId: '',
    filterCategory: 'all',
    filterStatus: 'all',
    filterSearch: '',
    listSort: 'time',
    operatorCode: '值班员A',
    patrolUnit: '巡逻组-01',
    dispatchPriority: 'urgent',
    soundEnabled: true,
    newlyAddedId: null,
    activeMobileTab: 'map',
    latestReport: null,
    // AI
    triage: null,
    triageSig: '',
    triageTimer: null,
    triageLoading: false,
    triageError: '',
    aiScoreById: new Map(),
    aiDupById: new Map(),
    aiCache: new Map(),
    aiInflight: new Set(),
    flashLogId: null,
    detailSig: '',
  };

  const el = {
    kpiTotal: document.getElementById('kpiTotal'),
    kpiPending: document.getElementById('kpiPending'),
    kpiConfirmed: document.getElementById('kpiConfirmed'),
    kpiFalse: document.getElementById('kpiFalse'),
    kpiResolved: document.getElementById('kpiResolved'),
    kpiStrip: document.getElementById('kpiStrip'),
    filterCategory: document.getElementById('filterCategory'),
    filterStatus: document.getElementById('filterStatus'),
    filterSearch: document.getElementById('filterSearch'),
    activePointChip: document.getElementById('activePointChip'),
    activePointChipText: document.getElementById('activePointChipText'),
    btnClearPoint: document.getElementById('btnClearPoint'),
    btnShowAllPoints: document.getElementById('btnShowAllPoints'),
    btnSimulate: document.getElementById('btnSimulate'),
    btnReport: document.getElementById('btnReport'),
    qrBtn: document.getElementById('qrBtn'),
    qrModal: document.getElementById('qrModal'),
    qrModalCanvas: document.getElementById('qrModalCanvas'),
    qrModalUrl: document.getElementById('qrModalUrl'),
    btnCloseQrModal: document.getElementById('btnCloseQrModal'),
    btnSound: document.getElementById('btnSound'),
    btnSoundLabel: document.getElementById('btnSoundLabel'),
    btnReset: document.getElementById('btnReset'),
    shiftClock: document.getElementById('shiftClock'),
    aiTriageBar: document.getElementById('aiTriageBar'),
    listSortSeg: document.getElementById('listSortSeg'),
    mapPointsLayer: document.getElementById('mapPointsLayer'),
    mapFocusLayer: document.getElementById('mapFocusLayer'),
    alertList: document.getElementById('alertList'),
    listCountPill: document.getElementById('listCountPill'),
    mobileListBadge: document.getElementById('mobileListBadge'),
    detailBody: document.getElementById('detailBody'),
    detailStatusPill: document.getElementById('detailStatusPill'),
    reportModal: document.getElementById('reportModal'),
    reportContent: document.getElementById('reportContent'),
    btnCloseReport: document.getElementById('btnCloseReport'),
    btnExportMd: document.getElementById('btnExportMd'),
    btnPrintReport: document.getElementById('btnPrintReport'),
    shotLightbox: document.getElementById('shotLightbox'),
    lightboxTitle: document.getElementById('lightboxTitle'),
    lightboxImg: document.getElementById('lightboxImg'),
    btnCloseLightbox: document.getElementById('btnCloseLightbox'),
    toastContainer: document.getElementById('toastContainer'),
    mobileTabs: document.getElementById('mobileTabs'),
    panelMap: document.getElementById('panelMap'),
    panelList: document.getElementById('panelList'),
    panelDetail: document.getElementById('panelDetail'),
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(iso) {
    if (!iso) return '—';
    const m = String(iso).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})/);
    return m ? `${m[1]} ${m[2]}` : String(iso);
  }

  function formatShortTime(iso) {
    if (!iso) return '—';
    const m = String(iso).match(/T(\d{2}:\d{2}:\d{2})/);
    return m ? m[1] : String(iso);
  }

  // Display-only wording cleanup for upstream module labels.

  function shown(text) { return escapeHtml(sceneLabel(text)); }

  function isMobile() {
    return window.innerWidth <= 767;
  }

  function showToast(message, isError = false) {
    const div = document.createElement('div');
    div.className = `toast${isError ? ' toast-error' : ''}`;
    div.textContent = /Failed to fetch|network|aborted|timeout|load failed|unexpected/i.test(message) ? '连接中断，请刷新记录后再试' : sceneLabel(message);
    el.toastContainer.appendChild(div);
    setTimeout(() => {
      div.classList.add('is-leaving');
      setTimeout(() => div.remove(), 200);
    }, 3200);
  }

  function playLocalAlertTone() {
    if (!appState.soundEnabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.08, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.18);
      });
    } catch {
      // Ignore autoplay restrictions
    }
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json().catch(() => { throw Error('服务返回异常，请重试'); });
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  // ---------------------------------------------------------------------------
  // Filtering & ordering
  // ---------------------------------------------------------------------------

  function boardResults(text=appState.filterSearch, includePoint=true) {
    const s=appState;
    const ready=s.triage && s.triageSig===computeAlertsSig();
    const query=compileBoardSearch(text,s.allAlerts,s.categories,ready ? s.aiDupById : null);
    const rows=s.allAlerts.filter(a=>
      (s.filterCategory==='all' || s.filterCategory===a.categoryCode) &&
      (s.filterStatus==='all' || s.filterStatus===a.status) &&
      (!includePoint || !s.selectedPointId || s.selectedPointId===a.pointId));
    const result=selectBoard(rows,query,s.aiDupById,ready?s.aiScoreById:new Map());
    if (!query.problem && rows.length!==s.allAlerts.length) result.summary='在当前筛选中，'+result.summary;
    return result;
  }

  function getFilteredAlerts({ includePoint = true } = {}) {
    return boardResults(appState.filterSearch,includePoint).shown;
  }

  function renderQuery() {
    const panel=document.getElementById('boardQuery');
    panel.hidden=!appState.filterSearch.trim();
    if(panel.hidden) return;
    const {summary,top}=boardResults();
    document.getElementById('queryAnswer').textContent=summary;
    const btn=document.getElementById('queryFirst');
    btn.hidden=!top;
    btn.onclick=()=>{ if(top) jumpToAlert(top.id); };
  }

  function sortVisible(list) {
    if (appState.listSort !== 'ai' || appState.aiScoreById.size === 0) return list;
    const indexed = list.map((a, i) => ({ a, i }));
    indexed.sort((x, y) => {
      const sx = appState.aiScoreById.get(x.a.id)?.priority_score ?? -1;
      const sy = appState.aiScoreById.get(y.a.id)?.priority_score ?? -1;
      if (sx !== sy) return sy - sx;
      return x.i - y.i;
    });
    return indexed.map((x) => x.a);
  }

  function syncSelection(visibleAlerts) {
    if (visibleAlerts.length === 0) {
      appState.selectedAlertId = null;
      return;
    }
    const exists = visibleAlerts.some((a) => a.id === appState.selectedAlertId);
    if (!exists) {
      appState.selectedAlertId = visibleAlerts[0].id;
    }
  }

  // ---------------------------------------------------------------------------
  // Header widgets
  // ---------------------------------------------------------------------------

  function tickClock() {
    if (!el.shiftClock) return;
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    el.shiftClock.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function renderKpis() {
    const all = appState.allAlerts;
    el.kpiTotal.textContent = String(all.length);
    el.kpiPending.textContent = String(all.filter((a) => a.status === 'pending').length);
    el.kpiConfirmed.textContent = String(all.filter((a) => a.status === 'confirmed').length);
    el.kpiFalse.textContent = String(all.filter((a) => a.status === 'false_positive').length);
    el.kpiResolved.textContent = String(all.filter((a) => a.status === 'resolved').length);

    el.kpiStrip.querySelectorAll('.kpi-card').forEach((card) => {
      const target = card.getAttribute('data-status-filter');
      const on = target === appState.filterStatus;
      card.classList.toggle('active', on);
      card.setAttribute('aria-pressed', String(on));
    });
  }

  function renderCategoryOptions() {
    const current = appState.filterCategory;
    const opts = ['<option value="all">全部九类（#01–#09）</option>'];
    appState.categories.forEach((cat) => {
      const count = appState.allAlerts.filter((a) => a.categoryCode === cat.code).length;
      opts.push(
        `<option value="${escapeHtml(cat.code)}">${escapeHtml(cat.code)} ${escapeHtml(cat.name)} (${count})</option>`
      );
    });
    el.filterCategory.innerHTML = opts.join('');
    el.filterCategory.value = current;
  }

  function renderPointChip() {
    if (!appState.selectedPointId) {
      el.activePointChip.classList.add('hidden');
      return;
    }
    const pt = appState.points.find((p) => p.id === appState.selectedPointId);
    el.activePointChipText.textContent = pt ? pt.name : appState.selectedPointId;
    el.activePointChip.classList.remove('hidden');
  }

  // ---------------------------------------------------------------------------
  // Map
  // ---------------------------------------------------------------------------

  function renderMap() {
    const baseFiltered = getFilteredAlerts({ includePoint: false });
    const selectedAlert = appState.allAlerts.find((a) => a.id === appState.selectedAlertId);
    const unlocated = baseFiltered.filter(a => !a.pointId).length;
    document.getElementById('mapCoverage').textContent = unlocated ? `另有 ${unlocated} 条未标点位` : '江岸老街区';
    const activePointId = appState.selectedPointId || (selectedAlert ? selectedAlert.pointId : '');

    const activePt = appState.points.find((p) => p.id === activePointId);
    if (activePt) {
      const hasPending = baseFiltered.some((a) => a.pointId === activePt.id && a.status === 'pending');
      el.mapFocusLayer.innerHTML = `
        <g transform="translate(${activePt.x}, ${activePt.y})">
          <circle cx="0" cy="0" r="31" class="pulse-circle${hasPending ? ' pulse-urgent' : ''}"></circle>
          <circle cx="0" cy="0" r="34" fill="none" stroke="#255bd0" stroke-opacity="0.92" stroke-width="3" stroke-dasharray="4 4"></circle>
          <path d="M-36 0H-24M24 0H36M0 -36V-24M0 24V36" stroke="#255bd0" stroke-width="2.5" stroke-linecap="round"></path>
        </g>
      `;
    } else {
      el.mapFocusLayer.innerHTML = '';
    }

    const linked = document.getElementById('linkedPoint');
    linked.innerHTML = selectedAlert ? `
      <button class="map-current" type="button" id="openLinked">
        <span>当前选中 · ${escapeHtml(eventNo(selectedAlert.id))}</span>
        <strong>${escapeHtml(selectedAlert.pointName)} · ${escapeHtml(selectedAlert.categoryName)}</strong>
        <span>${escapeHtml(formatTime(selectedAlert.createdAt))} · ${STATUS_LABELS[selectedAlert.status]}${!activePt?' · 暂无地图坐标':''}</span>
        ${ICON.arrow}
      </button>` : `<div class="map-idle">当前条件无结果，请切换点位或清除筛选。</div>`;
    linked.querySelector('button')?.addEventListener('click', () => {
      if (isMobile()) setMobileTab('detail');
      el.detailBody.scrollTop = 0;
      document.getElementById('shotPreviewTrigger')?.focus({preventScroll:true});
    });
    const offsets = [[-3,-83],[-38,-82],[44,-81],[-33,32],[21,-74],[50,31],[-24,30],[0,31],[-30,-77]];
    const small = el.panelMap.clientWidth < 435;
    const size = small ? 26 : 22;
    el.mapPointsLayer.innerHTML = appState.points.map((pt, i) => {
      const subset = baseFiltered.filter(a => a.pointId === pt.id);
      const count = subset.length;
      const pending = subset.filter(a => a.status === 'pending');
      const high = pending.some(a => a.severity === 'high');
      const isActive = pt.id === activePointId;
      const tone = !count ? '#8699ae' : high ? '#c93247' : pending.length ? '#a85806' : '#087d64';
      const [dx,dy] = offsets[i] || [0,30];
      const width = pt.name.length * size + 22;
      return `<g class="map-point-group${isActive?' is-active':''}" data-point-id="${escapeHtml(pt.id)}" tabindex="0" role="button" aria-pressed="${appState.selectedPointId===pt.id}" aria-label="${escapeHtml(pt.name)}，${count} 条，其中 ${pending.length} 条待复核">
        <g transform="translate(${pt.x}, ${pt.y})">
          <circle r="38" fill="transparent"/>
          <g class="map-point-node">
            <circle class="map-point-ring" r="${isActive?26:23}" fill="${tone}" stroke="#fff" stroke-width="4"></circle>
            <text y="8.5" text-anchor="middle" fill="#fff" font-size="${count>9?20:25}" font-weight="700" class="map-num">${count}</text>
          </g>
          <g transform="translate(${dx-width/2},${dy})">
            <rect width="${width}" height="43" rx="10" fill="${isActive?'#214fc1':'#ffffff'}" fill-opacity="0.98" stroke="${isActive?'#214fc1':'#cad7e7'}" stroke-width="1.5"></rect>
            <text x="${width/2}" y="30" text-anchor="middle" fill="${isActive?'#fff':'#1b3955'}" font-size="${size}" font-weight="600">${escapeHtml(pt.name)}</text>
          </g>
        </g>
      </g>`;
    }).join('');
  }

  // ---------------------------------------------------------------------------
  // Queue
  // ---------------------------------------------------------------------------

  function renderAlertList(visibleAlerts) {
    renderQuery();
    el.listCountPill.textContent = `${visibleAlerts.length} 条`;
    el.mobileListBadge.textContent = String(visibleAlerts.length);

    if (visibleAlerts.length === 0) {
      el.alertList.innerHTML = '<div class="empty-state">没有符合当前条件的提示<button type="button" class="btn btn-ghost" id="clearFilters">清除筛选</button></div>';
      document.getElementById('clearFilters').onclick = () => {
        appState.filterCategory = appState.filterStatus = el.filterStatus.value = 'all';
        appState.filterSearch = el.filterSearch.value = appState.selectedPointId = '';
        renderAll();
      };
      return;
    }

    el.alertList.innerHTML = visibleAlerts
      .map((item) => {
        const isSelected = item.id === appState.selectedAlertId;
        const isNew = item.id === appState.newlyAddedId;
        const statusLabel = STATUS_LABELS[item.status] || item.status;
        const ai = appState.aiScoreById.get(item.id);
        const dup = appState.aiDupById.get(item.id);
        const isActive = item.status === 'pending' || item.status === 'confirmed';
        const dupBadge =
          dup && isActive && dup.primaryId !== item.id
            ? `<span class="mini-badge mini-dup" title="同点位同类别 ${dup.count} 条，主条目 ${escapeHtml(eventNo(dup.primaryId))}">可归并</span>`
            : '';
        const aiBadge = ai
          ? `<span class="ai-score tier-${escapeHtml(ai.risk_tier || 'medium')}" title="复核优先级 ${ai.priority_score}/100">${ai.priority_score} 分</span>`
          : '';

        return `
          <button type="button" class="alert-card st-${escapeHtml(item.status)}${isSelected ? ' selected' : ''}${isNew ? ' is-new' : ''}" data-alert-id="${escapeHtml(item.id)}" role="option" aria-selected="${isSelected ? 'true' : 'false'}">
            <div class="alert-card-top">
              <span class="cat-tag"><i class="sev-dot sev-${escapeHtml(item.severity || 'medium')}" title="${escapeHtml(SEVERITY_LABELS[item.severity] || '')}"></i><b>${escapeHtml(item.categoryCode)}</b>${escapeHtml(item.categoryName)}</span>
              <span class="card-badges">
                ${isNew ? '<span class="mini-badge mini-new">新到</span>' : ''}
                ${item.source === 'ingest' ? '<span class="mini-badge">上游</span>' : ''}
                ${dupBadge}
                ${aiBadge}
              </span>
              <span class="status-pill status-${escapeHtml(item.status)}">${escapeHtml(statusLabel)}</span>
            </div>
            <div class="alert-card-meta">
              <span class="alert-card-point">${escapeHtml(item.pointName)} · ${escapeHtml(eventNo(item.id))}</span>
              <span class="alert-card-time">${escapeHtml(formatShortTime(item.createdAt))}</span>
            </div>
            <p class="alert-card-summary">${shown(item.summary)}</p>
          </button>
        `;
      })
      .join('');
  }

  function renderSortSeg() {
    if (!el.listSortSeg) return;
    el.listSortSeg.querySelectorAll('.seg-btn').forEach((b) => {
      const on = b.getAttribute('data-sort') === appState.listSort;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  // ---------------------------------------------------------------------------
  // AI triage bar (POST ./api/ai/judge { mode: 'triage' })
  // ---------------------------------------------------------------------------

  function computeAlertsSig() {
    return appState.allAlerts.map((a) => `${a.id}:${a.updatedAt}:${a.status}:${a.auditLog.length}`).join('|');
  }

  function scheduleTriage(force = false) {
    clearTimeout(appState.triageTimer);
    appState.triageTimer = setTimeout(() => loadTriage(force), 260);
  }

  async function loadTriage(force = false) {
    const sig = computeAlertsSig();
    if (!force && sig === appState.triageSig && appState.triage) return;
    appState.triageLoading = true;
    el.aiTriageBar.classList.add('is-busy');
    try {
      const data = await apiFetch(`${API}/ai/judge`, {
        method: 'POST',
        body: JSON.stringify({ mode: 'triage' }),
      });
      if (sig !== computeAlertsSig()) return;
      appState.triage = data;
      appState.triageSig = sig;
      appState.triageError = '';
      appState.aiScoreById = new Map((data.rankedQueue || []).map((r) => [r.alertId, r]));
      const dupMap = new Map();
      (data.duplicateGroups || []).forEach((g) => {
        g.alertIds.forEach((id) => dupMap.set(id, { groupId: g.groupId, count: g.count, primaryId: g.primaryId }));
      });
      appState.aiDupById = dupMap;
      window.dispatchEvent(new CustomEvent('saig:triage', { detail: data }));
    } catch (err) {
      if (sig !== computeAlertsSig()) return;
      appState.triage = null;
      appState.aiScoreById.clear();
      appState.aiDupById.clear();
      appState.triageError = '请重试';
    } finally {
      appState.triageLoading = false;
      el.aiTriageBar.classList.remove('is-busy');
      renderTriageBar();
      renderAll();
    }
  }

  function renderTriageBar() {
    const bar = el.aiTriageBar;
    const t = appState.triage;
    bar.classList.remove('is-loading');
    if (!t) {
      bar.innerHTML = `
        <span class="ai-chip">${ICON.ai}分级去重</span>
        <span class="triage-placeholder">${escapeHtml(appState.triageError ? `研判暂不可用：${appState.triageError}` : '队列研判中…')}</span>
        <button type="button" class="icon-btn" data-ai-refresh aria-label="重新分级">${ICON.refresh}</button>
      `;
      return;
    }
    const risk = t.districtRisk || {};
    const idx = Number(risk.districtRiskIndex || 0);
    const tone = RISK_LEVEL_TONE[risk.riskLevel?.code] || 'sky';
    const activeCount = risk.activeAlertsCount ?? (t.rankedQueue || []).length;
    const groups = (t.duplicateGroups || []).length;
    const top = (t.rankedQueue || []).find(r => appState.allAlerts.some(a => a.id === r.alertId && a.status === 'pending'));
    const topAlert = top ? appState.allAlerts.find((a) => a.id === top.alertId) : null;

    const topBtn = top
      ? `<button type="button" class="triage-top" data-ai-jump="${escapeHtml(top.alertId)}" title="${shown(t.suggested_action || '')}">
          <span class="k">全区优先</span>
          <span class="triage-top-name">${escapeHtml(topAlert ? `${eventNo(topAlert.id)} · ${topAlert.pointName}` : eventNo(top.alertId))}</span>
          <span class="ai-score tier-${escapeHtml(top.risk_tier || 'high')}">${top.priority_score} 分</span>
          ${ICON.arrow}
        </button>`
      : '<span class="triage-placeholder">暂无待复核提示</span>';

    bar.innerHTML = `
      <span class="ai-chip" title="${shown(t.reasoning || '')}">${ICON.ai}分级去重</span>
      <div class="triage-metric triage-risk tone-${tone}" title="${escapeHtml(risk.trendDirection || '')}">
        <span class="k">街区风险</span>
        <b class="v">${idx}</b><span class="u">/100</span>
        <span class="meter" aria-hidden="true"><i style="transform:scaleX(${Math.max(0, Math.min(1, idx / 100))})"></i></span>
        <span class="lvl">${escapeHtml(risk.riskLevel?.label || '')}</span>
      </div>
      <div class="triage-metric">
        <span class="k">活跃</span><b class="v">${activeCount}</b>
      </div>
      <div class="triage-metric" title="15 分钟内同点位、同类别且仍待跟进的记录">
        <span class="k">可合看</span><b class="v">${Number(t.dedupSavedCount || 0)}</b><span class="u">条 · ${groups} 组</span>
      </div>
      ${topBtn}
      <span class="triage-end">

        <button type="button" class="icon-btn" data-ai-refresh aria-label="重新分级" title="重新分级">${ICON.refresh}</button>
      </span>
    `;
  }

  function jumpToAlert(id) {
    const target = appState.allAlerts.find((a) => a.id === id);
    if (!target) return;
    const visible = getFilteredAlerts({ includePoint: true });
    if (!visible.some((a) => a.id === id)) {
      appState.filterCategory = 'all';
      appState.filterStatus = 'all';
      appState.filterSearch = '';
      appState.selectedPointId = '';
      el.filterStatus.value = 'all';
      el.filterSearch.value = '';
    }
    appState.selectedAlertId = id;
    renderAll();
    const card = el.alertList.querySelector(`[data-alert-id="${CSS.escape(id)}"]`);
    if (card) card.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' });
    if (isMobile()) setMobileTab('detail');
  }

  // ---------------------------------------------------------------------------
  // AI verdict card (POST ./api/ai/judge { alertId }) + human override
  // ---------------------------------------------------------------------------

  function aiKey(alert) {
    return `${alert.id}|${computeAlertsSig()}`;
  }

  async function ensureAiJudge(alert, force = false) {
    const key = aiKey(alert);
    if (!force && (appState.aiCache.has(key) || appState.aiInflight.has(key))) return;
    appState.aiInflight.add(key);
    try {
      const data = await apiFetch(`${API}/ai/judge`, {
        method: 'POST',
        body: JSON.stringify({ alertId: alert.id }),
      });
      if (aiKey(alert) !== key) return;
      appState.aiCache.set(key, data);
    } catch (err) {
      appState.aiCache.set(key, { error: '未能读取研判依据，可重试或继续人工核对。' });
    } finally {
      appState.aiInflight.delete(key);
    }
    patchAiCard(alert.id);
  }

  function patchAiCard(alertId) {
    if (appState.selectedAlertId !== alertId) return;
    const slot = document.getElementById('aiCardSlot');
    const alert = appState.allAlerts.find((a) => a.id === alertId);
    if (!slot || !alert) return;
    const draft = captureOverrideDraft();
    slot.innerHTML = renderAiCard(alert);
    restoreOverrideDraft(draft);
    bindAiCard(alert);
  }

  function renderAiCard(alert) {
    const v = appState.aiCache.get(aiKey(alert));
    const ov = alert.aiOverride;

    if (!v) {
      return `
        <section class="ai-card is-loading" aria-label="AI 复核建议与优先级" aria-busy="true">
          <header class="ai-card-head"><span class="ai-chip">${ICON.ai}辅助研判</span><span class="ai-decision">研判中…</span></header>
          <div class="skeleton-line w80"></div>
          <div class="skeleton-line w60"></div>
          <div class="skeleton-line w90"></div>
        </section>
      `;
    }
    if (v.error) {
      return `
        <section class="ai-card is-error" aria-label="AI 复核建议与优先级">
          <header class="ai-card-head"><span class="ai-chip">${ICON.ai}辅助研判</span><span class="ai-decision">暂不可用</span>
            <button type="button" class="icon-btn" data-ai-retry aria-label="重新研判">${ICON.refresh}</button></header>
          <p class="ai-reason">${escapeHtml(v.error)}</p>
        </section>
      `;
    }

    const tier = v.risk_tier || 'medium';
    const conf = Number.isFinite(v.confidence) ? Math.round(v.confidence * 100) : null;
    const score = Number(v.priority_score || 0);
    const dupCount = Number(v.deduplicated_count || 1);
    const flags = (v.risk_flags || [])
      .map((f) => `<span class="flag-chip flag-${escapeHtml(f)}">${escapeHtml(FLAG_LABELS[f] || '需进一步复核')}</span>`)
      .join('');
    const evidence = (v.evidence || [])
      .map((e) => `<li class="evidence-chip">${shown(e)}</li>`)
      .join('');
    const presets = OVERRIDE_PRESETS.map(
      (p) => `<button type="button" class="quick-chip" data-ov-preset="${escapeHtml(p)}">${escapeHtml(p)}</button>`
    ).join('');

    return `
      <section class="ai-card tier-${escapeHtml(tier)}" aria-label="AI 复核建议与优先级">
        <header class="ai-card-head">
          <span class="ai-chip">${ICON.ai}辅助研判</span>
          <span class="ai-decision">${escapeHtml(DECISION_LABELS[v.decision] || (alert.status === 'confirmed' ? '处置跟进' : '供复核参考'))}</span>

        </header>

        <p class="ai-verdict">${shown(v.verdict_label || '')}</p>

        <details class="ai-basis"><summary>查看研判依据</summary>
        <div class="ai-metrics">
          <div class="ai-metric">
            <span class="k">复核优先级</span>
            <span class="v"><b>${score}</b><small>/100</small></span>
            <span class="tier-tag tier-${escapeHtml(tier)}">${escapeHtml(TIER_LABELS[tier] || '待核对')}</span>
          </div>
          <div class="ai-metric">
            <span class="k">来源检出参考</span>
            <span class="v">${conf == null ? '<small>未提供</small>' : `<b>${conf}</b><small>%</small>`}</span>
            <span ${conf == null ? 'hidden' : ''} class="conf-bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${conf}" aria-label="置信度"><i style="transform:scaleX(${conf / 100})"></i></span>
          </div>
          <div class="ai-metric">
            <span class="k">去重分组</span>
            <span class="v v-mono">${dupCount > 1 ? shown(v.duplicate_group_id) : '暂无同组'}</span>
            <span class="sub">${dupCount > 1 ? `${ICON.layers}同类 ${dupCount} 条` : '独立事件'}</span>
          </div>
        </div>

        ${flags ? `<div class="flag-row">${flags}</div>` : ''}

        <p class="ai-reason">${shown(v.reasoning || '')}</p>
        ${evidence ? `<ul class="ai-evidence">${evidence}</ul>` : ''}

        </details>
        <div class="ai-suggest"><span class="k">核对要点</span><span>${shown(v.suggested_action || '')}</span></div>

        ${
          ov
            ? `<div class="ai-override-state">${ICON.pen}<span>人工已覆写 <b>${escapeHtml(ov.decision)}</b> · ${escapeHtml(ov.operator)} · <span class="mono">${escapeHtml(formatShortTime(ov.timestamp))}</span></span></div>`
            : ''
        }

        <details class="ai-override" id="aiOverrideBox">
          <summary>${ICON.pen}<span>补充人工意见</span>${ICON.chevron}</summary>
          <div class="ai-override-body">
            <div class="quick-chips" role="group" aria-label="常用覆写结论">${presets}</div>
            <input type="text" id="ovDecisionInput" class="control-input" maxlength="64" placeholder="覆写结论" aria-label="覆写结论">
            <input type="text" id="ovNoteInput" class="control-input" maxlength="200" placeholder="覆写理由（写入审计时间线）" aria-label="覆写理由">
            <button type="button" class="btn btn-primary btn-block" id="btnSubmitOverride">${ICON.lock}保存至复核记录</button>
          </div>
        </details>
      </section>
    `;
  }

  function captureOverrideDraft() {
    const box = document.getElementById('aiOverrideBox');
    if (!box) return null;
    return {
      open: box.open,
      decision: document.getElementById('ovDecisionInput')?.value || '',
      note: document.getElementById('ovNoteInput')?.value || '',
    };
  }

  function restoreOverrideDraft(d) {
    if (!d) return;
    const box = document.getElementById('aiOverrideBox');
    if (!box) return;
    box.open = d.open;
    const dec = document.getElementById('ovDecisionInput');
    const note = document.getElementById('ovNoteInput');
    if (dec) dec.value = d.decision;
    if (note) note.value = d.note;
    syncPresetChips();
  }

  function syncPresetChips() {
    const dec = document.getElementById('ovDecisionInput');
    document.querySelectorAll('[data-ov-preset]').forEach((b) => {
      b.classList.toggle('active', !!dec && b.getAttribute('data-ov-preset') === dec.value.trim());
    });
  }

  function bindAiCard(alert) {
    const slot = document.getElementById('aiCardSlot');
    if (!slot) return;
    const retry = slot.querySelector('[data-ai-retry]');
    if (retry) retry.addEventListener('click', () => ensureAiJudge(alert, true));

    const dec = document.getElementById('ovDecisionInput');
    const note = document.getElementById('ovNoteInput');
    slot.querySelectorAll('[data-ov-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        if (dec) dec.value = b.getAttribute('data-ov-preset');
        syncPresetChips();
        if (note) note.focus();
      });
    });
    if (dec) dec.addEventListener('input', syncPresetChips);

    const submit = document.getElementById('btnSubmitOverride');
    if (submit) {
      submit.addEventListener('click', async () => {
        const decision = dec ? dec.value.trim() : '';
        if (decision.length < 2) {
          showToast('请先选择或填写覆写结论', true);
          if (dec) dec.focus();
          return;
        }
        const opInput = document.getElementById('operatorInput');
        const operator = (opInput ? opInput.value.trim() : '') || appState.operatorCode;
        submit.disabled = true;
        try {
          const data = await apiFetch(`${API}/alerts/${encodeURIComponent(alert.id)}/override`, {
            method: 'POST',
            body: JSON.stringify({ decision, operator, note: note ? note.value.trim() : '' }),
          });
          const box = document.getElementById('aiOverrideBox');
          if (box) box.open = false;
          if (dec) dec.value = '';
          if (note) note.value = '';
          replaceAlert(data.alert);
          appState.flashLogId = data.logEntry?.logId || null;
          appState.operatorCode = data.override?.operator || operator;
          renderAll();
          scheduleTriage(true);
          showToast(`已覆写 AI 建议：${decision}（已写入审计）`);
        } catch (err) {
          showToast(err.message, true);
          submit.disabled = false;
        }
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Detail panel
  // ---------------------------------------------------------------------------

  function patrolUnitOptions(current) {
    return [
      ['巡逻组-01', '老街北片'],
      ['巡逻组-02', '里分中段'],
      ['巡逻组-03', '沿江广场'],
    ]
      .map(([v, zone]) => `<option value="${v}"${current === v ? ' selected' : ''}>${v}（${zone}）</option>`)
      .join('');
  }

  function priorityOptions(current) {
    return `
      <option value="urgent"${current === 'urgent' ? ' selected' : ''}>紧急优先</option>
      <option value="normal"${current === 'normal' ? ' selected' : ''}>常规核查</option>
    `;
  }

  function renderTimeline(alert) {
    return [...alert.auditLog]
      .reverse()
      .map((log) => {
        const isOverride = log.action === 'ai_override';
        const fromText = log.fromStatus ? STATUS_LABELS[log.fromStatus] || log.fromStatus : '入队';
        const toText = STATUS_LABELS[log.toStatus] || log.toStatus;
        const sub = isOverride ? `AI 建议覆写 · 状态保持${escapeHtml(toText)}` : `${escapeHtml(fromText)} → ${escapeHtml(toText)}`;
        const flash = log.logId && log.logId === appState.flashLogId ? ' is-flash' : '';
        return `
          <li class="timeline-item act-${escapeHtml(log.action || 'log')} to-${escapeHtml(log.toStatus || '')}${flash}">
            <div class="timeline-head">
              <span class="timeline-action">${shown(log.actionLabel)}</span>
              <span class="timeline-time">${escapeHtml(formatTime(log.timestamp))}</span>
            </div>
            <div class="timeline-transition">${shown(log.operator)} · ${sub}</div>
            ${log.note ? `<p class="timeline-note">${shown(log.note)}</p>` : ''}
          </li>
        `;
      })
      .join('');
  }

  function renderCommandActions(alert) {
    const d = alert.dispatch || null;
    if (alert.status === 'pending') {
      return `
        <div class="dispatch-grid">
          <label class="field-row">
            <span class="field-label">指派巡逻单元</span>
            <select id="patrolUnitInput" class="control-select">${patrolUnitOptions(appState.patrolUnit)}</select>
          </label>
          <label class="field-row">
            <span class="field-label">派遣优先级</span>
            <select id="dispatchPriorityInput" class="control-select">${priorityOptions(appState.dispatchPriority)}</select>
          </label>
        </div>
        <div class="action-btn-row">
          <button type="button" class="btn btn-confirm" data-review-action="confirm">确认提示</button>
          <button type="button" class="btn btn-dispatch" id="btnDispatchOrder">确认并派遣</button>
          <button type="button" class="btn btn-false" data-review-action="false_positive">标为误报</button>
        </div>
      `;
    }
    if (alert.status === 'confirmed') {
      if (d?.patrolStatus === 'accepted') return `
        <div class="patrol-status-box"><span class="psb-dot"></span>
          <span>${shown(d.patrolUnit)} · ${shown(d.acceptedBy)} 已接单，等待现场回传</span>
          <a class="btn btn-sm btn-ghost" href="./patrol.html" target="_blank" rel="noopener">巡逻端</a>
        </div>`;
      const patrolStateText =
        d?.patrolStatus === 'accepted'
          ? `巡逻端已接单赶赴（${escapeHtml(d.acceptedBy || '巡逻员')} · ${escapeHtml(formatShortTime(d.acceptedAt))}），等待现场图回传结单`
          : d
            ? `已派发 ${escapeHtml(d.patrolUnit)} · ${escapeHtml(d.priority === 'urgent' ? '紧急优先' : '常规核查')}，等待巡逻端接单`
            : '已确认，待派发巡逻端接单处置';
      return `
        <div class="patrol-status-box">
          <span class="psb-dot" aria-hidden="true"></span>
          <span class="psb-text">${patrolStateText}</span>
          <a href="./patrol.html" target="_blank" rel="noopener" class="btn btn-sm btn-ghost">${ICON.phone}巡逻端</a>
        </div>
        <div class="dispatch-grid">
          <label class="field-row">
            <span class="field-label">派往巡逻单元</span>
            <select id="patrolUnitInput" class="control-select">${patrolUnitOptions(d?.patrolUnit || appState.patrolUnit)}</select>
          </label>
          <label class="field-row">
            <span class="field-label">派遣优先级</span>
            <select id="dispatchPriorityInput" class="control-select">${priorityOptions(d?.priority || appState.dispatchPriority)}</select>
          </label>
        </div>
        <div class="action-btn-row cols-2">
          <button type="button" class="btn btn-dispatch" id="btnDispatchOrder">${d ? '更新派警指令' : '派遣巡逻组'}</button>
          <button type="button" class="btn btn-false" data-review-action="false_positive">改判为误报</button>
        </div>
      `;
    }
    if (alert.status === 'resolved') {
      const outcomeLabel = d?.patrolOutcome === 'no_anomaly' ? '现场无异常 · 巡逻核查归档' : '现场处置闭环';
      const photo = d?.patrolPhotoDataUrl
        ? `
          <figure class="patrol-photo-card">
            <img src="${d.patrolPhotoDataUrl}" alt="巡逻现场回传核查图">
            <figcaption class="patrol-photo-cap">${escapeHtml(d.patrolPhotoLabel || '现场核查图')} · ${escapeHtml(d.reportedBy || '巡逻员')} · <span class="mono">${escapeHtml(formatTime(d.reportedAt || alert.updatedAt))}</span></figcaption>
          </figure>
        `
        : '';
      return `
        <div class="patrol-status-box is-done">
          <span class="psb-dot" aria-hidden="true"></span>
          <span class="psb-text">${escapeHtml(outcomeLabel)}${d?.patrolNote ? ` · ${escapeHtml(d.patrolNote)}` : ''}</span>
        </div>
        ${photo}
      `;
    }
    return `
      <div class="patrol-status-box is-false">
        <span class="psb-dot" aria-hidden="true"></span>
        <span class="psb-text">${d ? '人工改判误报，未接单的派遣已撤回' : '已由人工标记为误报，未派遣巡逻组'}</span>
      </div>
    `;
  }

  function captureDetailDraft() {
    const note = document.getElementById('noteInput');
    return {
      alertId: el.detailBody.getAttribute('data-alert-id') || '',
      note: note ? note.value : '',
      ov: captureOverrideDraft(),
    };
  }

  // 复核草稿限本页，按记录及其版本隔离，切换查询后可以返回继续填写。
  const detailDrafts = new Map();
  function renderDetail() {
    const alert = appState.allAlerts.find((a) => a.id === appState.selectedAlertId);
    const previous = captureDetailDraft();
    if (previous.alertId && previous.alertId !== alert?.id) {
      if (previous.note || previous.ov?.note || previous.ov?.decision)
        detailDrafts.set(previous.alertId,{...previous, version:el.detailBody.dataset.updatedAt});
      else detailDrafts.delete(previous.alertId);
    }
    if (!alert) {
      appState.detailSig = '';
      el.detailBody.removeAttribute('data-alert-id');
      el.detailStatusPill.textContent = '未选择';
      el.detailStatusPill.className = 'status-pill';
      el.detailBody.innerHTML = '<div class="empty-state">选择点位或队列条目</div>';
      return;
    }

    const sig = aiKey(alert);
    if (sig === appState.detailSig) {
      ensureAiJudge(alert);
      return;
    }
    appState.detailSig = sig;

    const sameAlert = previous.alertId === alert.id;
    const draft = sameAlert ? previous : detailDrafts.get(alert.id);
    detailDrafts.delete(alert.id);
    el.detailBody.dataset.updatedAt=alert.updatedAt;
    if (!sameAlert) el.detailBody.scrollTop = 0;

    const statusLabel = STATUS_LABELS[alert.status] || alert.status;
    el.detailStatusPill.textContent = statusLabel;
    el.detailStatusPill.className = `status-pill status-${alert.status}`;

    const algoShotUrl = `${API}/shot/${encodeURIComponent(alert.id)}.svg?v=${encodeURIComponent(alert.updatedAt)}`;
    const plateShot = plateUrlForAlert(alert);
    const usePlate = Boolean(plateShot) && !appState.algoLayer;
    const shotUrl = usePlate ? plateShot : algoShotUrl;
    const shotCaption = `${escapeHtml(alert.pointName)} · ${evidenceLabel(alert)}`;

    el.detailBody.setAttribute('data-alert-id', alert.id);
    el.detailBody.innerHTML = `
      <div class="detail-headline">
        <span class="detail-id">${escapeHtml(eventNo(alert.id))}</span>
        <span class="cat-tag"><i class="sev-dot sev-${escapeHtml(alert.severity || 'medium')}"></i><b>${escapeHtml(alert.categoryCode)}</b>${escapeHtml(alert.categoryName)}</span>
        <span class="sev-text sev-${escapeHtml(alert.severity || 'medium')}">${escapeHtml(SEVERITY_LABELS[alert.severity] || '')}</span>
      </div>

      <button type="button" class="shot-frame" id="shotPreviewTrigger" aria-label="放大查看模拟示意抓拍">
        <img src="${shotUrl}" alt="${escapeHtml(eventNo(alert.id))} ${usePlate ? 'AI合成演练示意' : evidenceLabel(alert)}"${usePlate ? ` title="${PLATE_NOTE}"` : ''}>
        <span class="shot-caption"><span>${shotCaption}</span><span class="shot-zoom">${ICON.zoom}</span></span>
      </button>
      ${plateShot ? `<div class="shot-layer" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0 2px;font-size:12px;opacity:.85"><button type="button" class="quick-chip" id="shotLayerToggle">${appState.algoLayer ? '切回 AI 摄影示意' : '切到算法图层（示意抓拍）'}</button><span>${appState.algoLayer ? '算法图层：服务端程序化示意抓拍与检出依据' : PLATE_NOTE}</span></div>` : ''}

      <div class="detail-summary-box">${shown(alert.summary)}</div>

      <details class="detail-more"><summary>${escapeHtml(formatTime(alert.createdAt))}　·　点位与检出依据</summary><dl class="detail-meta-grid">
        <div class="meta-item"><dt class="meta-key">点位 / 视角</dt><dd class="meta-val">${escapeHtml(alert.pointName)} · ${escapeHtml(cameraLabel(alert))}</dd></div>
        <div class="meta-item"><dt class="meta-key">产生时间</dt><dd class="meta-val mono">${escapeHtml(formatTime(alert.createdAt))}</dd></div>
        <div class="meta-item"><dt class="meta-key">参考区域</dt><dd class="meta-val">${escapeHtml(alert.cueMetrics?.regionLabel || '—')}</dd></div>
        <div class="meta-item"><dt class="meta-key">系统参考</dt><dd class="meta-val">${!alert.source || alert.syntheticScene || alert.source === 'simulated' ? '演练样例，未测置信度' : shown(alert.cueMetrics?.confidenceHint || '未提供')}</dd></div>
      </dl></details>

      <section class="review-box" aria-label="指挥席复核与派巡">
        <h3 class="box-title">指挥席复核 · 派巡<span class="box-title-note">一线处置由巡逻端闭环</span></h3>
        ${renderCommandActions(alert)}
        <details class="review-fields" ${['resolved','false_positive'].includes(alert.status)?'hidden':''}>
        <summary>值班记录 · ${shown(appState.operatorCode)}</summary>
        <div class="field-row">
          <div class="field-label-row">
            <label class="field-label" for="operatorInput">值班员代号</label>
            <div class="quick-chips">
              <button type="button" class="quick-chip" data-fill-operator="值班员A">A</button>
              <button type="button" class="quick-chip" data-fill-operator="值班员B">B</button>
              <button type="button" class="quick-chip" data-fill-operator="值班员C">C</button>
            </div>
          </div>
          <input type="text" id="operatorInput" class="control-input" maxlength="24" value="${escapeHtml(appState.operatorCode)}" placeholder="匿名代号，如 值班员A">
        </div>

        <div class="field-row">
          <label class="field-label" for="noteInput">研判 / 派警备注</label>
          <div class="quick-chips">
            <button type="button" class="quick-chip" data-fill-note="人工研判属实，请就近巡逻组立即前往核实引导">请巡逻组前往核实</button>
            <button type="button" class="quick-chip" data-fill-note="重点关注通道通行安全，请到达后拍照回传秩序情况">到达后拍照回传</button>
            <button type="button" class="quick-chip" data-fill-note="人工复核为正常游客/布展行为，判定误报归档">正常场景误报</button>
          </div>
          <textarea id="noteInput" class="review-textarea" maxlength="300" placeholder="指挥研判结论或派警要求"></textarea>
        </div>

        </details>
      </section>

      <div id="aiCardSlot">${renderAiCard(alert)}</div>
      <section class="timeline-box" aria-label="审计时间线">
        <h3 class="box-title">审计时间线<span class="count-pill">${alert.auditLog.length}</span><span class="box-title-note">${ICON.lock}按时间记录</span></h3>
        <ol class="timeline-list">${renderTimeline(alert)}</ol>
      </section>
    `;

    if (draft && (sameAlert || draft.version === alert.updatedAt) && appState.flashLogId !== alert.auditLog.at(-1)?.logId) {
      const noteInput = document.getElementById('noteInput');
      if (noteInput && draft.note) noteInput.value = draft.note;
      restoreOverrideDraft(draft.ov);
    }

    appState.flashLogId = null;
    bindDetail(alert, shotUrl, usePlate);
    bindAiCard(alert);
    ensureAiJudge(alert);
  }

  function checkAction(alert, { action, operator, note, patrolUnit, priority }) {
    const dialog = document.getElementById('actionCheck');
    const dispatch = action === 'dispatch';
    if (!operator) { showToast('请先在值班记录中填写匿名代号', true); return; }
    if (dialog.open) return;
    const words = dispatch ? (alert.dispatch ? '更新派遣' : alert.status === 'pending' ? '确认并派遣' : '派遣巡逻组')
      : action === 'confirm' ? '确认提示' : '标为误报';
    document.getElementById('actionTitle').textContent = words;
    document.getElementById('checkApply').textContent = dispatch ? '确认派遣' : action === 'confirm' ? '确认记录' : '确认误报';
    document.getElementById('actionBrief').innerHTML = `
      <strong>${escapeHtml(eventNo(alert.id))} · ${escapeHtml(alert.pointName)} · ${escapeHtml(alert.categoryName)}</strong>
      <span>${formatTime(alert.createdAt)} · ${evidenceLabel(alert)}</span>
      <p>${shown(alert.summary)}</p>`;
    const effect = dispatch
      ? `工单将发给${patrolUnit}（${priority === 'urgent' ? '紧急优先' : '常规核查'}），由接单人员回传处置结果。`
      : action === 'confirm' ? '只记录人工确认，本次不会派发工单。' :
        (alert.dispatch ? '将撤回未接收的工单，并记入误报归档。' : '将本条记录归为误报并结束跟进。');
    document.getElementById('actionEffect').textContent = `${operator} · ${effect}`;
    const input = document.getElementById('actionNote');
    input.value = note;
    dialog.returnValue = '';
    const revision = alert.auditLog.length;
    dialog.addEventListener('close', async () => {
      if (dialog.returnValue !== 'apply') return;
      const latest = appState.allAlerts.find(a => a.id === alert.id);
      if (appState.selectedAlertId !== alert.id || latest?.auditLog.length !== revision) {
        showToast('记录已更新，请重新核对', true);
        return;
      }
      const text = input.value.trim();
      const draft = document.getElementById('noteInput');
      if (draft) draft.value = text;
      const controls = el.detailBody.querySelectorAll('[data-review-action],#btnDispatchOrder');
      controls.forEach(b => { b.disabled = true; });
      try {
        if (dispatch) await handleDispatchOrder(alert.id, { patrolUnit, priority, operator, note: text, expectedRevision: revision });
        else await handleReviewAction(alert.id, action, operator, text, revision);
      } finally {
        controls.forEach(b => { b.disabled = false; });
      }
    }, { once: true });
    dialog.showModal();
  }

  function bindDetail(alert, shotUrl, usePlate) {
    const layerToggle = document.getElementById('shotLayerToggle');
    if (layerToggle) layerToggle.addEventListener('click', () => {
      appState.algoLayer = !appState.algoLayer;
      appState.detailSig = '';
      renderDetail();
    });
    const trigger = document.getElementById('shotPreviewTrigger');
    if (trigger) {
      const picture = trigger.querySelector('img');
      const controls = el.detailBody.querySelectorAll('[data-review-action],#btnDispatchOrder');
      const caption = trigger.querySelector('.shot-caption span');
      const title = caption.textContent;
      const stage = state => {
        const failed = state === 'failed';
        trigger.classList.toggle('load-error',failed);
        controls.forEach(b => { b.disabled = state !== 'ready'; });
        caption.textContent = failed ? '材料载入失败，点此重试' : state === 'ready' ? title : '正在读取核查材料…';
        trigger.setAttribute('aria-label',failed ? '重试载入' : '放大查看核查材料');
      };
      picture.addEventListener('error', () => stage('failed'));
      picture.addEventListener('load', () => stage('ready'));
      stage(picture.complete ? (picture.naturalWidth ? 'ready' : 'failed') : 'loading');
      trigger.addEventListener('click',e => {
        if (picture.naturalWidth) return;
        e.stopImmediatePropagation();
        stage('loading');
        picture.src = usePlate ? shotUrl : shotUrl + '&retry=' + Date.now();
      });
      trigger.addEventListener('click', () => {
        el.lightboxTitle.textContent = `${eventNo(alert.id)} · ${alert.categoryCode} ${alert.categoryName} · ${alert.pointName}`;
        el.lightboxImg.src = picture.src;
        el.shotLightbox.classList.remove('hidden');
        el.btnCloseLightbox.focus();
      });
    }

    const opInput = document.getElementById('operatorInput');
    const noteInput = document.getElementById('noteInput');

    if (opInput) {
      opInput.addEventListener('input', () => {
        appState.operatorCode = opInput.value.trim() || '值班员A';
      });
    }

    el.detailBody.querySelectorAll('[data-fill-operator]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-fill-operator');
        appState.operatorCode = val;
        if (opInput) opInput.value = val;
      });
    });

    el.detailBody.querySelectorAll('[data-fill-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (noteInput) noteInput.value = btn.getAttribute('data-fill-note');
      });
    });

    el.detailBody.querySelectorAll('[data-review-action]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.getAttribute('data-review-action');
        const operator = opInput ? opInput.value.trim() : appState.operatorCode;
        const note = noteInput ? noteInput.value.trim() : '';
        checkAction(alert,{action,operator,note});
      });
    });

    const patrolUnitInput = document.getElementById('patrolUnitInput');
    const dispatchPriorityInput = document.getElementById('dispatchPriorityInput');
    if (patrolUnitInput) {
      patrolUnitInput.addEventListener('change', () => {
        appState.patrolUnit = patrolUnitInput.value;
      });
    }
    if (dispatchPriorityInput) {
      dispatchPriorityInput.addEventListener('change', () => {
        appState.dispatchPriority = dispatchPriorityInput.value;
      });
    }

    const dispatchBtn = document.getElementById('btnDispatchOrder');
    if (dispatchBtn) {
      dispatchBtn.addEventListener('click', async () => {
        const operator = opInput ? opInput.value.trim() : appState.operatorCode;
        const note = noteInput ? noteInput.value.trim() : '';
        const patrolUnit = patrolUnitInput ? patrolUnitInput.value : appState.patrolUnit;
        const priority = dispatchPriorityInput ? dispatchPriorityInput.value : appState.dispatchPriority;
        checkAction(alert,{action:'dispatch',operator,note,patrolUnit,priority});
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Render & data
  // ---------------------------------------------------------------------------

  function renderAll() {
    renderKpis();
    renderCategoryOptions();
    renderPointChip();
    renderSortSeg();
    const visible = sortVisible(getFilteredAlerts({ includePoint: true }));
    syncSelection(visible);
    renderMap();
    renderAlertList(visible);
    renderDetail();
  }

  function replaceAlert(next) {
    const idx = appState.allAlerts.findIndex((a) => a.id === next.id);
    if (idx >= 0 && appState.allAlerts[idx].auditLog.length <= next.auditLog.length) {
      appState.allAlerts[idx] = next;
      appState.aiCache.clear();
    }
  }

  let loading = 0;
  async function loadAlerts() {
    const request = ++loading;
    const data = await apiFetch(`${API}/alerts`);
    if (request !== loading) return;
    document.getElementById('queueRetry')?.remove();
    const oldSig = computeAlertsSig();
    appState.meta = data.meta;
    appState.categories = data.categories;
    appState.points = data.points;
    appState.allAlerts = data.alerts;
    if (oldSig !== computeAlertsSig()) appState.aiCache.clear();
    renderAll();
    scheduleTriage();
  }

  async function handleReviewAction(alertId, action, operator, note, expectedRevision) {
    try {
      const data = await apiFetch(`${API}/alerts/${encodeURIComponent(alertId)}/action`, {
        method: 'POST',
        body: JSON.stringify({ action, operator, note, expectedRevision }),
      });
      replaceAlert(data.alert);
      appState.operatorCode = data.logEntry.operator;
      appState.flashLogId = data.logEntry.logId || null;
      renderAll();
      scheduleTriage();
      showToast(`已记录：${data.logEntry.actionLabel}（${data.logEntry.operator}）`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleDispatchOrder(alertId, { patrolUnit, priority, operator, note, expectedRevision }) {
    try {
      const data = await apiFetch(`${API}/alerts/${encodeURIComponent(alertId)}/dispatch`, {
        method: 'POST',
        body: JSON.stringify({ patrolUnit, priority, operator, note, expectedRevision }),
      });
      replaceAlert(data.alert);
      appState.operatorCode = data.logEntry.operator;
      appState.patrolUnit = patrolUnit;
      appState.dispatchPriority = priority;
      appState.flashLogId = data.logEntry.logId || null;
      renderAll();
      scheduleTriage();
      showToast(`已派发至 ${patrolUnit}，等待巡逻端接单回传`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function openQrModal() {
    if (!el.qrModal) return;
    let base = new URL('./', window.location.href).href;
    try {
      const h = await apiFetch(`${API}/health`);
      if (h && h.lanUrl && location.pathname === '/') base = h.lanUrl;
    } catch {
      // Keep local origin fallback
    }
    const target = new URL('patrol.html', base).href;
    if (el.qrModalUrl) el.qrModalUrl.textContent = location.pathname === '/' ? '请在同一局域网内扫码' : '手机端与当前访问权限一致';
    if (el.qrModalCanvas && typeof window.SAIG_QR_SVG === 'function') {
      el.qrModalCanvas.innerHTML = window.SAIG_QR_SVG(target, { border: 2, label: '街面巡逻手机端' });
    }
    el.qrModal.classList.remove('hidden');
  }

  function closeQrModal() {
    if (el.qrModal) el.qrModal.classList.add('hidden');
  }

  function connectEvents() {
    if (typeof EventSource !== 'function') return;
    try {
      const es = new EventSource(`${API}/events`);
      let wasOffline = false;
      es.addEventListener('error', () => { wasOffline = true; });
      es.addEventListener('open', () => {
        if (wasOffline) loadAlerts().catch(queueError);
        wasOffline = false;
      });
      es.addEventListener('alert_updated', () => {
        loadAlerts().catch(queueError);
      });
    } catch {
      // Ignore SSE errors
    }
  }

  function revealNewAlert(alert) {
    appState.newlyAddedId = alert.id;
    appState.filterSearch = '';
    el.filterSearch.value = '';
    appState.selectedAlertId = alert.id;
    if (appState.filterStatus !== 'all' && appState.filterStatus !== 'pending') {
      appState.filterStatus = 'all';
      el.filterStatus.value = 'all';
    }
    if (appState.filterCategory !== 'all' && appState.filterCategory !== alert.categoryCode) {
      appState.filterCategory = 'all';
    }
    if (appState.selectedPointId && appState.selectedPointId !== alert.pointId) {
      appState.selectedPointId = '';
    }
  }

  async function handleSimulate() {
    el.btnSimulate.disabled = true;
    try {
      const payload = {};
      if (appState.filterCategory !== 'all') payload.categoryCode = appState.filterCategory;
      if (appState.selectedPointId) payload.pointId = appState.selectedPointId;

      const data = await apiFetch(`${API}/alerts/simulate`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!appState.allAlerts.some(a => a.id === data.alert.id)) appState.allAlerts.unshift(data.alert);
      revealNewAlert(data.alert);
      renderAll();
      scheduleTriage();
      playLocalAlertTone();
      showToast(`新提示入队：${data.alert.categoryCode} ${data.alert.categoryName} @ ${data.alert.pointName}`);
      if (isMobile()) setMobileTab('detail');
    } catch (err) {
      showToast(err.message, true);
    } finally {
      el.btnSimulate.disabled = false;
    }
  }

  async function handleReset() {
    if (!window.confirm('确认重置为初始 18 条示例提示？当前复核记录将恢复为示例状态。')) {
      return;
    }
    try {
      await apiFetch(`${API}/reset`, { method: 'POST', body: '{}' });
      detailDrafts.clear();
      el.detailBody.removeAttribute('data-alert-id');
      appState.detailSig='';
      appState.selectedPointId = '';
      appState.filterCategory = 'all';
      appState.filterStatus = 'all';
      appState.filterSearch = '';
      appState.newlyAddedId = null;
      appState.aiCache.clear();
      el.filterStatus.value = 'all';
      el.filterSearch.value = '';
      await loadAlerts();
      scheduleTriage(true);
      showToast(`已重置为 ${appState.allAlerts.length} 条示例提示`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  // ---------------------------------------------------------------------------
  // Duty report
  // ---------------------------------------------------------------------------

  function renderReportHtml(report) {
    const t = report.totals;
    const catRows = report.byCategory
      .map(
        (c) => `
          <tr>
            <td class="mono"><strong>${escapeHtml(c.code)}</strong></td>
            <td>${escapeHtml(c.name)}</td>
            <td class="num">${c.total}</td>
            <td class="num">${c.pending}</td>
            <td class="num">${c.confirmed}</td>
            <td class="num">${c.falsePositive}</td>
            <td class="num">${c.resolved}</td>
          </tr>
        `
      )
      .join('');

    const topCards = report.topPoints
      .map(
        (p, i) => `
          <div class="top-point-card">
            <span class="top-rank">第 ${i + 1} 位</span>
            <strong>${escapeHtml(p.pointName)}</strong>
            <span class="top-zone">${escapeHtml(p.zone)}</span>
            <span class="top-stat">总计 <b>${p.total}</b> · 待复核 ${p.pending} · 已处置 ${p.resolved}</span>
          </div>
        `
      )
      .join('');

    const auditCards = report.auditDetails
      .map((item) => {
        const logList = item.auditLog
          .map(
            (l) => `
              <li>
                <code>${escapeHtml(formatTime(l.timestamp))}</code>
                <strong>${shown(l.actionLabel)}</strong>（${escapeHtml(l.fromStatus ? STATUS_LABELS[l.fromStatus] : '入队')} → ${escapeHtml(STATUS_LABELS[l.toStatus])}）｜${shown(l.operator)}｜${shown(l.note)}
              </li>
            `
          )
          .join('');
        return `
          <div class="audit-record-card">
            <div class="audit-record-head">
              <span>${escapeHtml(eventNo(item.id))} · ${escapeHtml(item.categoryCode)} ${escapeHtml(item.categoryName)} · ${escapeHtml(item.pointName)}</span>
              <span class="status-pill status-${escapeHtml(item.status)}">${escapeHtml(item.statusLabel)}</span>
            </div>
            <ul class="audit-record-logs">${logList}</ul>
          </div>
        `;
      })
      .join('');

    return `
      <h2 class="report-print-title">江岸老街区 · 值班日报　${report.day || '全部记录'}</h2>
      <p class="report-scope">${escapeHtml(report.scope)}</p>
      <div class="report-banner">${escapeHtml(report.complianceNotice)}</div>

      <div class="report-window">
        <span>值班时段 <b class="mono">${escapeHtml(report.shiftWindow.start)} — ${escapeHtml(report.shiftWindow.end)}</b></span>
        <span>生成 <b class="mono">${escapeHtml(formatTime(report.generatedAt))}</b></span>
      </div>

      <div class="report-kpi-grid">
        <div class="report-kpi"><span>总提示数</span><strong>${t.total}</strong></div>
        <div class="report-kpi"><span>已复核 / 复核率</span><strong>${t.reviewedCount}<small> · ${t.reviewRate}%</small></strong></div>
        <div class="report-kpi"><span>复核闭环率</span><strong>${t.closureRate}%</strong></div>
        <div class="report-kpi"><span>待复核 / 确认 / 误报 / 处置</span><strong>${t.pending} / ${t.confirmed} / ${t.falsePositive} / ${t.resolved}</strong></div>
      </div>

      <div>
        <h3 class="report-section-title">一、#01–#09 分类统计</h3>
        <div class="table-wrap">
          <table class="report-table">
            <thead>
              <tr>
                <th>编号</th>
                <th>提示分类</th>
                <th class="num">总数</th>
                <th class="num">待复核</th>
                <th class="num">已确认</th>
                <th class="num">误报</th>
                <th class="num">已处置</th>
              </tr>
            </thead>
            <tbody>${catRows}</tbody>
          </table>
        </div>
      </div>

      <div>
        <h3 class="report-section-title">二、高频点位 前三位</h3>
        <div class="top-points-grid">${topCards}</div>
        ${report.unmapped ? `<p class="report-scope">另有 ${report.unmapped} 条无地图坐标，已计入总体。</p>` : ''}
      </div>

      <div>
        <h3 class="report-section-title">三、人工复核与处置明细（${report.auditDetails.length} 条）</h3>
        ${auditCards}
      </div>
    `;
  }

  let reportRequest = 0;
  async function openReportModal(day = 'latest') {
    if (typeof day !== 'string') day = 'latest';
    const ticket = ++reportRequest;
    appState.latestReport = null;
    el.btnExportMd.disabled = el.btnPrintReport.disabled = true;
    el.reportModal.classList.remove('hidden');
    el.btnCloseReport.focus();
    el.reportContent.innerHTML = '<div class="empty-state">正在汇总值班日报…</div>';
    try {
      const data = await apiFetch(`${API}/report?day=${encodeURIComponent(day)}`);
      if (ticket !== reportRequest) return;
      const selector = document.getElementById('reportDay');
      selector.replaceChildren(...data.report.days.map(d => new Option(d, d)), new Option('全部记录', ''));
      selector.value = data.report.day;
      selector.onchange = () => openReportModal(selector.value);
      appState.latestReport = data.report;
      el.btnExportMd.disabled = el.btnPrintReport.disabled = false;
      el.reportContent.innerHTML = renderReportHtml(data.report);
    } catch (err) {
      el.reportContent.innerHTML = '<div class="empty-state">日报暂时无法读取<button class="btn btn-primary" id="retryReport">重试</button></div>';
      document.getElementById('retryReport').onclick = () => openReportModal(day);
    }
  }

  function closeReportModal() {
    el.reportModal.classList.add('hidden');
    if (isMobile() && appState.activeMobileTab === 'report') {
      setMobileTab('map');
    }
  }

  function exportReportMarkdown() {
    if (!appState.latestReport?.markdown) {
      showToast('请先等待日报加载完成', true);
      return;
    }
    const blob = new Blob([appState.latestReport.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `江岸老街区值班日报_${appState.latestReport.day || '全部记录'}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('已生成值班日报文件');
  }

  function setMobileTab(tab) {
    appState.activeMobileTab = tab;
    el.mobileTabs.querySelectorAll('.mobile-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });

    if (tab === 'report') {
      openReportModal();
      return;
    }

    el.reportModal.classList.add('hidden');
    el.panelMap.classList.toggle('active-mobile', tab === 'map');
    el.panelList.classList.toggle('active-mobile', tab === 'list');
    el.panelDetail.classList.toggle('active-mobile', tab === 'detail');
    if (tab === 'map') renderMap();
    if (isMobile()) window.scrollTo(0,0);
  }

  function setSound(on) {
    appState.soundEnabled = on;
    el.btnSound.setAttribute('aria-pressed', String(on));
    el.btnSound.classList.toggle('is-muted', !on);
    if (el.btnSoundLabel) el.btnSoundLabel.textContent = on ? '提示音' : '已静音';
    el.btnSound.title = on ? '提示音：开' : '提示音：关';
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  function bindGlobalEvents() {
    const selectPoint = (pointId) => {
      appState.selectedPointId = appState.selectedPointId === pointId ? '' : pointId;
      renderAll();
    };

    el.mapPointsLayer.addEventListener('click', (e) => {
      const group = e.target.closest('.map-point-group');
      if (!group) return;
      selectPoint(group.getAttribute('data-point-id'));
      if (isMobile() && appState.selectedPointId) setMobileTab('list');
    });

    el.mapPointsLayer.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const group = e.target.closest('.map-point-group');
      if (!group) return;
      e.preventDefault();
      selectPoint(group.getAttribute('data-point-id'));
    });

    el.alertList.addEventListener('click', (e) => {
      const card = e.target.closest('.alert-card');
      if (!card) return;
      appState.selectedAlertId = card.getAttribute('data-alert-id');
      renderMap();
      renderAlertList(sortVisible(getFilteredAlerts({ includePoint: true })));
      renderDetail();
      if (isMobile()) setMobileTab('detail');
      else if (matchMedia('(max-width:1140px)').matches) el.panelDetail.scrollIntoView({ block:'start' });
    });

    el.kpiStrip.addEventListener('click', (e) => {
      const card = e.target.closest('.kpi-card');
      if (!card) return;
      const status = card.getAttribute('data-status-filter') || 'all';
      appState.filterStatus = status;
      el.filterStatus.value = status;
      renderAll();
    });

    el.filterCategory.addEventListener('change', () => {
      appState.filterCategory = el.filterCategory.value;
      renderAll();
    });

    el.filterStatus.addEventListener('change', () => {
      appState.filterStatus = el.filterStatus.value;
      renderAll();
    });

    // 通话只读当前范围，避免改写已输入的检索词或切走正在复核的记录。
    el.filterSearch.saigAnswer = text => boardResults(text).summary;
    document.getElementById('queryClear').onclick = () => {
      appState.filterSearch = el.filterSearch.value = '';
      renderAll();
      el.filterSearch.focus();
    };
    el.filterSearch.addEventListener('input', () => {
      appState.filterSearch = el.filterSearch.value;
      renderAll();
    });

    el.btnClearPoint.addEventListener('click', () => {
      appState.selectedPointId = '';
      renderAll();
    });

    el.btnShowAllPoints.addEventListener('click', () => {
      appState.selectedPointId = '';
      renderAll();
    });

    if (el.listSortSeg) {
      el.listSortSeg.addEventListener('click', (e) => {
        const b = e.target.closest('.seg-btn');
        if (!b) return;
        appState.listSort = b.getAttribute('data-sort') || 'time';
        renderAll();
      });
    }

    el.aiTriageBar.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-ai-jump]');
      if (jump) {
        appState.listSort = 'ai';
        jumpToAlert(jump.getAttribute('data-ai-jump'));
        return;
      }
      if (e.target.closest('[data-ai-refresh]')) {
        loadTriage(true);
      }
    });

    el.btnSimulate.addEventListener('click', handleSimulate);
    el.btnReport.addEventListener('click', openReportModal);
    el.btnReset.addEventListener('click', handleReset);
    if (el.qrBtn) el.qrBtn.addEventListener('click', openQrModal);
    if (el.btnCloseQrModal) el.btnCloseQrModal.addEventListener('click', closeQrModal);
    if (el.qrModal) {
      el.qrModal.addEventListener('click', (e) => {
        if (e.target === el.qrModal) closeQrModal();
      });
    }

    el.btnSound.addEventListener('click', () => setSound(!appState.soundEnabled));

    el.btnCloseReport.addEventListener('click', closeReportModal);
    el.btnExportMd.addEventListener('click', exportReportMarkdown);
    el.btnPrintReport.addEventListener('click', () => window.print());

    el.reportModal.addEventListener('click', (e) => {
      if (e.target === el.reportModal) closeReportModal();
    });

    el.btnCloseLightbox.addEventListener('click', () => {
      el.shotLightbox.classList.add('hidden');
    });

    el.shotLightbox.addEventListener('click', (e) => {
      if (e.target === el.shotLightbox) el.shotLightbox.classList.add('hidden');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        el.shotLightbox.classList.add('hidden');
        closeQrModal();
        if (!el.reportModal.classList.contains('hidden')) closeReportModal();
      }
    });

    el.mobileTabs.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('.mobile-tab');
      if (!tabBtn) return;
      const tabName = tabBtn.getAttribute('data-tab');
      if (!tabName) return;
      setMobileTab(tabName);
    });

    // Programmatic drill stream (live-synth.js) injected a new alert.
    window.addEventListener('saig:live-synth', (e) => {
      const alert = e.detail?.alert;
      if (!alert) return;
      revealNewAlert(alert);
      playLocalAlertTone();
      loadAlerts()
        .then(() => scheduleTriage(true))
        .catch(() => {});
    });
  }

  // Boot
  bindGlobalEvents();
  setSound(true);
  tickClock();
  setInterval(tickClock, 1000);
  connectEvents();
  function queueError() {
    if (document.getElementById('queueRetry')) return;
    const again = document.createElement('button');
    again.id = 'queueRetry';
    again.className = 'btn btn-ghost';
    again.textContent = '队列更新失败，点此重试';
    again.onclick = () => { again.remove(); loadAlerts().catch(queueError); };
    el.aiTriageBar.replaceChildren(again);
    appState.triageSig = '';
  }
  loadAlerts().catch(queueError);
})();

// 仅在展厅未注入对话时加载同站作品导览，分屏里的子页面共用外层入口。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
