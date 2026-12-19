import { cameraLabel, eventNo, evidenceLabel, sceneLabel } from './labels.mjs';

// 同屏联动时由外层值班页提供语音，保留独立扫码入口和原有路由。
if (window.frameElement?.ownerDocument.location.pathname.endsWith('/split.html')) {
  const embedded = new URL(location.href);
  embedded.searchParams.set('embed', '1');
  history.replaceState(history.state, '', embedded);
}
(() => {
  'use strict';

  // 品牌站展示层：window.StreetPlate 存在时按告警类别/摘要匹配 AI 摄影示意，替换卡通示意抓拍（仅展示）。
  // 原 /api/shot 示意图保留为「算法图层」可切回核对；本地无 StreetPlate 时保持原样。
  const PLATE_NOTE = 'AI合成演练示意 · 按告警类别匹配场景，指标来自合成参数';
  function plateUrlForAlert(alert) {
    return window.StreetPlate?.alertUrl(alert) || '';
  }

  const CATEGORY_COLORS = {
    '#01': '#dc2626',
    '#02': '#ea580c',
    '#03': '#e11d48',
    '#04': '#be123c',
    '#05': '#d97706',
    '#06': '#7c3aed',
    '#07': '#2563eb',
    '#08': '#0891b2',
    '#09': '#059669',
  };

  const PRESET_SCENES = [
    { id: 'cleared', label: '人群已疏导畅通', color: '#059669', tag: '现场疏导完成' },
    { id: 'normal', label: '现场巡查无异常', color: '#2563eb', tag: '巡查秩序正常' },
    { id: 'vehicle', label: '已劝离穿行车辆', color: '#d97706', tag: '慢行通道恢复' },
    { id: 'cordon', label: '已设安全警示标志', color: '#0891b2', tag: '已布设警示桩' },
  ];

  const state = {
    alerts: [],
    activeTab: 'active',
    selectedId: null,
    operator: '巡逻员01',
    patrolUnit: '巡逻组-01',
    pendingPhotoUrl: null,
    pendingPhotoLabel: '',
    pendingPresetId: '',
    draftNote: '',
  };

  const el = {
    patrolUnitSelect: document.getElementById('patrolUnitSelect'),
    patrolOperatorInput: document.getElementById('patrolOperatorInput'),
    countWaiting: document.getElementById('countWaiting'),
    countAccepted: document.getElementById('countAccepted'),
    countDone: document.getElementById('countDone'),
    badgeActive: document.getElementById('badgeActive'),
    badgeResolved: document.getElementById('badgeResolved'),
    patrolOrderList: document.getElementById('patrolOrderList'),
    patrolDetailBody: document.getElementById('patrolDetailBody'),
    patrolToastContainer: document.getElementById('patrolToastContainer'),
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

  function showToast(msg, isError = false) {
    const div = document.createElement('div');
    div.className = `toast${isError ? ' toast-error' : ''}`;
    div.textContent = /failed to fetch|network|timeout|unexpected/i.test(msg) ? '连接中断，请更新工单后重试' : sceneLabel(msg);
    el.patrolToastContainer.appendChild(div);
    setTimeout(() => div.remove(), 3400);
  }

  async function apiFetch(url, options = {}) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || `请求失败 (${res.status})`);
    }
    return data;
  }

  function generateLocalFieldPhoto(preset, alert) {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Background street scene gradient
    const grad = ctx.createLinearGradient(0, 0, 0, 360);
    grad.addColorStop(0, '#e9f3ff');
    grad.addColorStop(0.55, '#deebf6');
    grad.addColorStop(1, '#f5f7fa');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 360);

    // Street perspective lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(160, 120);
    ctx.lineTo(30, 340);
    ctx.moveTo(480, 120);
    ctx.lineTo(610, 340);
    ctx.moveTo(0, 120);
    ctx.lineTo(640, 120);
    ctx.stroke();

    // Accent status card in center
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = preset.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(120, 96, 400, 160, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = preset.color;
    ctx.beginPath();
    ctx.roundRect(142, 114, 150, 28, 6);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(preset.tag, 156, 133);

    ctx.fillStyle = '#1c3656';
    ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(preset.label, 142, 178);

    ctx.fillStyle = '#435f81';
    ctx.font = '13px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText(`核查点位：${alert.pointName}（${cameraLabel(alert)}）`, 142, 210, 360);
    ctx.fillText(`巡逻单元：${state.patrolUnit} · ${state.operator}`, 142, 234);

    // Top HUD & Bottom watermark
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillRect(0, 0, 640, 38);
    ctx.fillRect(0, 318, 640, 42);

    ctx.fillStyle = '#1f3659';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`合成核查回执 · ${eventNo(alert.id)} · ${new Date().toLocaleTimeString('zh-CN', { hour12: false })}`, 16, 24);

    ctx.fillStyle = '#8a4c15';
    ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillText('模拟现场核查回传图 · 非真实监控 · 公开模拟版 · 仅使用合成样例', 16, 344);

    return canvas.toDataURL('image/jpeg', 0.85);
  }

  function resizeUploadedFileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取本地图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('无法解析所选图片文件'));
        img.onload = () => {
          const maxW = 640;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const w = Math.max(32, Math.round(img.width * scale));
          const h = Math.max(32, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function getActiveOrders() {
    return state.alerts.filter(a => a.status === 'confirmed' && a.dispatch?.patrolUnit === state.patrolUnit);
  }

  function getResolvedOrders() {
    return state.alerts.filter(a => a.status === 'resolved' && a.dispatch?.patrolUnit === state.patrolUnit);
  }

  function getVisibleOrders() {
    return state.activeTab === 'resolved' ? getResolvedOrders() : getActiveOrders();
  }

  function renderSummary() {
    const active = getActiveOrders();
    const resolved = getResolvedOrders();
    const accepted = active.filter((a) => a.dispatch?.patrolStatus === 'accepted').length;
    const waiting = active.length - accepted;

    el.countWaiting.textContent = String(waiting);
    el.countAccepted.textContent = String(accepted);
    el.countDone.textContent = String(resolved.length);
    el.badgeActive.textContent = String(active.length);
    el.badgeResolved.textContent = String(resolved.length);

    document.querySelectorAll('[data-patrol-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-patrol-tab') === state.activeTab);
    });
  }

  function renderList() {
    const list = getVisibleOrders();
    if (!list.some((a) => a.id === state.selectedId)) {
      state.selectedId = list.length > 0 ? list[0].id : null;
      state.pendingPhotoUrl = null;
      state.pendingPhotoLabel = '';
      state.pendingPresetId = '';
      state.draftNote = '';
    }

    if (list.length === 0) {
      el.patrolOrderList.innerHTML =
        state.activeTab === 'active'
          ? '<div class="empty-box">当前暂无指挥中心派发的待处置工单。<br>请等待指挥席确认并派警后自动推送。</div>'
          : '<div class="empty-box">暂无巡逻已处置闭环记录。</div>';
      return;
    }

    el.patrolOrderList.innerHTML = list
      .map((item) => {
        const isSel = item.id === state.selectedId;
        const catColor = CATEGORY_COLORS[item.categoryCode] || '#2563eb';
        const pStatus = item.dispatch?.patrolStatus || 'dispatched';
        let stageClass = 'stage-dispatched';
        let stageText = '待接单';
        if (item.status === 'resolved') {
          stageClass = 'stage-resolved';
          stageText = item.dispatch?.patrolOutcome === 'no_anomaly' ? '无异常闭环' : '已处置闭环';
        } else if (pStatus === 'accepted') {
          stageClass = 'stage-accepted';
          stageText = '已接单赶赴中';
        }


        return `
          <button type="button" class="order-card${isSel ? ' selected' : ''}" data-order-id="${escapeHtml(item.id)}">
            <div class="order-top">
              <span class="cat-pill"><i class="sev-dot sev-${escapeHtml(item.severity || 'medium')}"></i><b>${escapeHtml(item.categoryCode)}</b>${escapeHtml(item.categoryName)}</span>
              <span class="stage-pill ${stageClass}">${escapeHtml(stageText)}</span>
            </div>
            <div class="order-point">
              <span>${escapeHtml(item.pointName)} · ${escapeHtml(eventNo(item.id))}</span>
              <span class="order-time">${escapeHtml(formatShortTime(item.dispatch?.dispatchedAt || item.updatedAt))}</span>
            </div>
            <p class="order-summary">${escapeHtml(item.dispatch?.dispatchNote || item.summary)}</p>
          </button>
        `;
      })
      .join('');
  }

  function renderDetail() {
    const alert = state.alerts.find((a) => a.id === state.selectedId);
    if (!alert) {
      el.patrolDetailBody.innerHTML = '<div class="empty-box">请选择上方工单开始现场核查处置</div>';
      return;
    }

    const algoShotUrl = `./api/shot/${encodeURIComponent(alert.id)}.svg?v=${encodeURIComponent(alert.updatedAt)}`;
    const plateShot = plateUrlForAlert(alert);
    const usePlate = Boolean(plateShot) && !state.algoLayer;
    const shotUrl = usePlate ? plateShot : algoShotUrl;
    const d = alert.dispatch || {};
    const isAccepted = d.patrolStatus === 'accepted';
    const isResolved = alert.status === 'resolved';

    const timelineMarkup = [...alert.auditLog]
      .reverse()
      .map(
        (l) => `
        <li class="timeline-item">
          <div><strong>${escapeHtml(l.actionLabel)}</strong> · ${escapeHtml(sceneLabel(l.operator))}（${escapeHtml(formatShortTime(l.timestamp))}）</div>
          <div>${escapeHtml(sceneLabel(l.note))}</div>
        </li>
      `
      )
      .join('');

    const photoPreviewMarkup = state.pendingPhotoUrl
      ? `
        <div class="photo-preview-wrap">
          <img src="${state.pendingPhotoUrl}" alt="待回传核查凭据">
          <div class="photo-preview-cap">
            <span>已就绪：${escapeHtml(state.pendingPhotoLabel || '现场回传图')}</span>
            <button type="button" id="btnClearPhoto" class="mini-clear">清除</button>
          </div>
        </div>
      `
      : '';

    const resolvedPhotoMarkup =
      isResolved && d.patrolPhotoDataUrl
        ? `
        <div class="photo-preview-wrap">
          <img src="${d.patrolPhotoDataUrl}" alt="巡逻已回传现场图">
          <div class="photo-preview-cap">
            <span>现场已回传：${escapeHtml(d.patrolPhotoLabel || '巡逻现场核查图')}</span>
            <span>${escapeHtml(d.reportedBy || '巡逻员')}</span>
          </div>
        </div>
      `
        : '';

    el.patrolDetailBody.innerHTML = `
      <div class="shot-box">
        <img src="${shotUrl}" alt="${escapeHtml(eventNo(alert.id))} ${usePlate ? 'AI合成演练示意' : '核查材料'}"${usePlate ? ` title="${PLATE_NOTE}"` : ''}>
        <div class="shot-bar">${escapeHtml(eventNo(alert.id))} · ${escapeHtml(alert.pointName)} · ${evidenceLabel(alert)}</div>
      </div>
      ${plateShot ? `<div class="shot-layer" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:12px;opacity:.85"><button type="button" class="mini-clear" id="shotLayerToggle">${state.algoLayer ? '切回 AI 摄影示意' : '切到算法图层'}</button><span>${state.algoLayer ? '算法图层：服务端程序化示意抓拍' : PLATE_NOTE}</span></div>` : ''}

      <div class="dispatch-banner">
        <div><strong>指挥席派警指令：</strong>${escapeHtml(d.dispatchNote || alert.summary)}</div>
        <div class="dispatch-meta">
          指派单元：${escapeHtml(d.patrolUnit || '辖区巡逻组')} ｜ 派警人：${escapeHtml(d.dispatchedBy || '指挥席')} ｜ 时间：${escapeHtml(formatTime(d.dispatchedAt || alert.updatedAt))}
        </div>
      </div>

      ${
        isResolved
          ? `
            <div class="step-card">
              <h3 class="step-title">工单已完成处置闭环</h3>
              <div class="done-line">
                处置结论：<strong>${d.patrolOutcome === 'no_anomaly' ? '现场无异常' : '现场已处置'}</strong> ｜
                回传人：${escapeHtml(d.reportedBy || '巡逻员')} ｜
                时间：${escapeHtml(formatTime(d.reportedAt || alert.updatedAt))}
              </div>
              <div class="done-note">现场说明：${escapeHtml(d.patrolNote || '已完成闭环')}</div>
              ${resolvedPhotoMarkup}
            </div>
          `
          : `
            <div class="step-card">
              <h3 class="step-title">第一步　接单并赶赴现场</h3>
              <button type="button" id="btnPatrolAccept" class="btn btn-accept" ${isAccepted ? 'disabled' : ''}>
                ${isAccepted ? `已接单赶赴中（${escapeHtml(d.acceptedBy || state.operator)}）` : '接单并赶赴现场'}
              </button>
            </div>

            <div class="step-card">
              <h3 class="step-title">第二步　选择合成核查回执（选填）</h3>
              <label class="file-upload-label" hidden inert>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.5"/></svg><span>手机现场拍照 / 选择本地照片</span>
                <input type="file" disabled id="patrolPhotoFile" accept="image/*" capture="environment">
              </label>
              <div class="photo-preset-grid">
                ${PRESET_SCENES.map(
                  (p) =>
                    `<button type="button" class="preset-btn${state.pendingPresetId === p.id ? ' active' : ''}" data-preset-id="${escapeHtml(p.id)}">模拟图：${escapeHtml(p.label)}</button>`
                ).join('')}
              </div>
              ${photoPreviewMarkup}
            </div>

            <div class="step-card">
              <h3 class="step-title">第三步　确认核查结论</h3>
              <div class="chip-row">
                <button type="button" class="chip-btn" data-patrol-note="已到达点位并完成人流疏导，通道恢复畅通">已疏导畅通</button>
                <button type="button" class="chip-btn" data-patrol-note="已劝离违停/穿行车辆，慢行道恢复秩序">已劝离车辆</button>
                <button type="button" class="chip-btn" data-patrol-note="巡查现场周边无异常情况，人员已自行离开">现场无异常</button>
              </div>
              <textarea id="patrolNoteInput" class="patrol-textarea" maxlength="300" placeholder="输入现场核查处置情况（将写入指挥席审计时间线）...">${escapeHtml(state.draftNote)}</textarea>
              <div class="btn-row-2">
                <button type="button" id="btnSubmitHandled" class="btn btn-resolve">已处置</button>
                <button type="button" id="btnSubmitNoIssue" class="btn btn-normal">现场无异常</button>
              </div>
            </div>
          `
      }

      <div class="step-card">
        <h3 class="step-title">工单审计时间线（${alert.auditLog.length} 条）</h3>
        <ol class="timeline-list">${timelineMarkup}</ol>
      </div>
    `;

    if (!isAccepted && !isResolved) {
      el.patrolDetailBody.querySelectorAll('.step-card').forEach(card => {
        if (card.querySelector('#patrolPhotoFile,#patrolNoteInput')) card.hidden = true;
      });
    }
    // Bind detail events
    const acceptBtn = document.getElementById('btnPatrolAccept');
    if (acceptBtn && !isAccepted) {
      acceptBtn.addEventListener('click', async () => {
        acceptBtn.disabled = true;
        await handleAccept(alert.id, alert.auditLog.length);
        if (acceptBtn.isConnected) acceptBtn.disabled = false;
      });
    }

    const fileInput = document.getElementById('patrolPhotoFile');
    if (fileInput) {
      fileInput.addEventListener('change', async () => {
        const file = fileInput.files?.[0];
        if (!file) return;
        try {
          const dataUrl = await resizeUploadedFileToDataUrl(file);
          state.pendingPhotoUrl = dataUrl;
          state.pendingPhotoLabel = file.name.slice(0, 40) || '现场实拍图';
          state.pendingPresetId = '';
          renderDetail();
          showToast('已加载现场照片，可点击提交闭环回传');
        } catch (err) {
          showToast(err.message, true);
        }
      });
    }

    el.patrolDetailBody.querySelectorAll('[data-preset-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-preset-id');
        const preset = PRESET_SCENES.find((p) => p.id === pid);
        if (!preset) return;
        const dataUrl = generateLocalFieldPhoto(preset, alert);
        state.pendingPhotoUrl = dataUrl;
        state.pendingPhotoLabel = `合成回执 · ${preset.label}`;
        state.pendingPresetId = pid;
        renderDetail();
      });
    });

    const layerToggle = document.getElementById('shotLayerToggle');
    if (layerToggle) {
      layerToggle.addEventListener('click', () => {
        state.algoLayer = !state.algoLayer;
        renderDetail();
      });
    }

    const clearPhotoBtn = document.getElementById('btnClearPhoto');
    if (clearPhotoBtn) {
      clearPhotoBtn.addEventListener('click', () => {
        state.pendingPhotoUrl = null;
        state.pendingPhotoLabel = '';
        state.pendingPresetId = '';
        renderDetail();
      });
    }

    const noteInput = document.getElementById('patrolNoteInput');
    if (noteInput) {
      noteInput.addEventListener('input', () => {
        state.draftNote = noteInput.value;
      });
    }

    el.patrolDetailBody.querySelectorAll('[data-patrol-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.draftNote = btn.getAttribute('data-patrol-note') || '';
        if (noteInput) noteInput.value = state.draftNote;
      });
    });

    const btnHandled = document.getElementById('btnSubmitHandled');
    const btnNoIssue = document.getElementById('btnSubmitNoIssue');
    if (btnHandled) {
      btnHandled.addEventListener('click', () => checkOutcome(alert, 'handled'));
    }
    if (btnNoIssue) {
      btnNoIssue.addEventListener('click', () => checkOutcome(alert, 'no_anomaly'));
    }
  }

  function renderAll() {
    renderSummary();
    renderList();
    renderDetail();
  }

  let listVersion = 0;
  async function loadAlerts() {
    const ticket = ++listVersion;
    const data = await apiFetch('./api/alerts');
    if (ticket !== listVersion) return;
    state.alerts = data.alerts || [];
    renderAll();
  }

  function checkOutcome(alert, outcome) {
    const dlg = document.getElementById('patrolConfirm');
    if (dlg.open) return;
    if (state.operator !== alert.dispatch.acceptedBy) return showToast('请由接单人员回传核查结果',true);
    if (state.pendingPresetId && (outcome === 'no_anomaly') !== (state.pendingPresetId === 'normal')) {
      showToast('所选回执与处置结论不符，请更换或清除回执',true);
      return;
    }
    const revision = alert.auditLog.length;
    document.getElementById('outcomeTitle').textContent = outcome === 'no_anomaly' ? '确认现场无异常' : '确认已处置';
    document.getElementById('outcomeBrief').textContent = `${eventNo(alert.id)} · ${alert.pointName} · ${state.patrolUnit} · ${state.operator}`;
    document.getElementById('outcomeNote').textContent = `${state.draftNote.trim() || '未添加补充说明'}。${state.pendingPhotoLabel || '未附回执图'}。回传后此单将归档。`;
    dlg.returnValue = '';
    dlg.addEventListener('close', async () => {
      if (dlg.returnValue !== 'apply') return;
      const latest = state.alerts.find(x => x.id === alert.id);
      if (latest?.auditLog.length !== revision || state.selectedId !== alert.id) return showToast('该工单已更新，请重查记录',true);
      const buttons = el.patrolDetailBody.querySelectorAll('#btnSubmitHandled,#btnSubmitNoIssue');
      buttons.forEach(b => {b.disabled = true;});
      await handleComplete(alert.id,outcome,revision);
      buttons.forEach(b => {b.disabled = false;});
    }, { once:true });
    dlg.showModal();
  }

  async function handleAccept(alertId, expectedRevision) {
    if (!state.operator) return showToast('请填写匿名代号', true);
    try {
      const res = await apiFetch(`./api/alerts/${encodeURIComponent(alertId)}/patrol-report`, {
        method: 'POST',
        body: JSON.stringify({
          stage: 'accept', expectedRevision,
          operator: state.operator,
          patrolUnit: state.patrolUnit,
        }),
      });
      const idx = state.alerts.findIndex((a) => a.id === alertId);
      if (idx >= 0) state.alerts[idx] = res.alert;
      renderAll();
      showToast(`已接单赶赴：${res.alert.pointName}`);
    } catch (err) {
      showToast(err.message, true);
    }
  }

  async function handleComplete(alertId, outcome, expectedRevision) {
    try {
      const res = await apiFetch(`./api/alerts/${encodeURIComponent(alertId)}/patrol-report`, {
        method: 'POST',
        body: JSON.stringify({
          stage: 'complete', expectedRevision,
          outcome,
          operator: state.operator,
          patrolUnit: state.patrolUnit,
          note: state.draftNote.trim(),
          photoDataUrl: state.pendingPhotoUrl || '',
          photoLabel: state.pendingPhotoLabel || '',
        }),
      });
      state.pendingPhotoUrl = null;
      state.pendingPhotoLabel = '';
      state.pendingPresetId = '';
      state.draftNote = '';
      const idx = state.alerts.findIndex((a) => a.id === alertId);
      if (idx >= 0) state.alerts[idx] = res.alert;
      state.activeTab = 'resolved';
      state.selectedId = alertId;
      renderAll();
      showToast(outcome === 'no_anomaly' ? '已提交「现场无异常」并同步指挥席' : '已提交「现场已处置」并同步指挥席');
    } catch (err) {
      showToast(err.message, true);
    }
  }

  function connectEvents() {
    if (typeof EventSource !== 'function') return;
    try {
      const es = new EventSource('./api/events');
      let stale = false;
      es.addEventListener('error', () => { stale = true; });
      es.addEventListener('open', () => {
        if (stale) loadAlerts().catch(showRetry);
        stale = false;
      });
      es.addEventListener('alert_updated', () => {
        loadAlerts().catch(showRetry);
      });
    } catch {
      // Ignore SSE errors in restricted contexts
    }
  }

  el.patrolUnitSelect.addEventListener('change', () => {
    state.patrolUnit = el.patrolUnitSelect.value;
    renderAll();
  });

  el.patrolOperatorInput.addEventListener('input', () => {
    state.operator = el.patrolOperatorInput.value.trim();
  });

  document.querySelectorAll('[data-patrol-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.getAttribute('data-patrol-tab') || 'active';
      renderAll();
    });
  });

  el.patrolOrderList.addEventListener('click', (e) => {
    const card = e.target.closest('.order-card');
    if (!card) return;
    if (state.selectedId === card.getAttribute('data-order-id')) return;
    state.selectedId = card.getAttribute('data-order-id');
    state.pendingPhotoUrl = null;
    state.pendingPhotoLabel = '';
    state.pendingPresetId = '';
    state.draftNote = '';
    renderAll();
  });

  function showRetry() {
    el.patrolOrderList.innerHTML = '<button type="button" class="btn btn-accept" id="patrolRetry">读取工单失败，点此重试</button>';
    document.getElementById('patrolRetry').onclick = () => loadAlerts().catch(showRetry);
  }
  loadAlerts().catch(showRetry);
  connectEvents();
})();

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
