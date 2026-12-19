window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
// ============================================================================
// SAIG 2026 #02 - Offline Traffic Flow, Zone Intrusion & Weaving Workbench UI
// Zero external dependencies / Zero CDN / Strict Human-Review Advisory Mode
// ============================================================================

const W = 960;
const H = 540;

const CLS_COLOR = {
  motor_vehicle: '#f59e0b',
  non_motor_vehicle: '#38bdf8',
  pedestrian: '#34d399'
};

const CLS_LABEL = {
  motor_vehicle: '机动车',
  non_motor_vehicle: '非机动车',
  pedestrian: '行人'
};

const state = {
  bootstrap: null,
  activeTab: 'monitor',
  monitorCamera: 'ALL',
  activeCaptureId: 'CAP-02',
  alertFilter: 'all',
  // Zone editor state
  zoneCameraId: 'CAM-01',
  zoneSampleId: 'CAP-02',
  draftZones: [],
  zoneMode: 'edit', // 'edit' | 'draw_pedestrian' | 'draw_no_entry'
  drawingPoints: [],
  draggingVertex: null,
  zonesDirty: false,
  // Sequence state
  activeSeqId: 'SEQ-01',
  activeFrameIdx: 2,
  seqTimer: null,
  // Upload state
  uploadCameraId: 'CAM-02',
  lastUploadResult: null,
  // Gallery filter
  galleryFilter: 'all'
};

// MARK: - AI 摄影演练画面（仅品牌站注入 window.StreetPlate 时启用）
// 只替换内置合成样例的展示层：检测/计数/轨迹仍来自原合成像素，接口与上传不受影响。
// 照片与原像素坐标不对应，照片模式下不叠检测框/区域/轨迹，可随时切回「算法图层」核对。
state.algoLayer = false;
const plate = () => (typeof window !== 'undefined' && window.StreetPlate) || null;
function capByImage(file) {
  return (state.bootstrap?.captures || []).find((c) => c.imageFile === file) || null;
}
function plateKeyForImage(file) {
  const cap = capByImage(file);
  if (!cap) return null;
  const t = String(cap.title || '');
  if (/电动车|配送/.test(t)) return 'scooter';
  if (/电摩|轻摩/.test(t)) return 'bike';
  if (/货车|三轮/.test(t)) return 'trike';
  if (/纯行人|客流/.test(t)) return 'busy';
  if (/无闯入|平峰|弱光/.test(t)) return 'quiet';
  return 'cars';
}
function thumbSrc(file) {
  const key = plate() && plateKeyForImage(file);
  return key ? plate().url(key) : `./${file}`;
}
function rerenderLayer() {
  renderAll();
  if ($('modalUpload')?.open) renderUploadTab();
}
// 统一处理一个画面舞台：照片模式返回 true（调用方无需再写 SVG）。
function applyStage(imgEl, svgEl, file, { editHint = false } = {}) {
  const wrap = imgEl?.parentElement;
  const key = file && plate() && plateKeyForImage(file);
  const photo = !!(key && !state.algoLayer);
  imgEl.src = photo ? plate().url(key) : (file ? `./${file}` : imgEl.src);
  if (svgEl) {
    svgEl.style.visibility = photo ? 'hidden' : '';
    if (photo) svgEl.innerHTML = '';
  }
  if (wrap && plate()) {
    let btn = wrap.querySelector(':scope > .plate-layer-btn');
    let note = wrap.querySelector(':scope > .plate-note');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'plate-layer-btn';
      btn.style.cssText = 'position:absolute;top:8px;right:8px;z-index:4;padding:5px 9px;border:0;border-radius:6px;background:rgba(255,255,255,.94);color:#0f172a;font-size:12px;font-weight:600;cursor:pointer';
      btn.addEventListener('click', (e) => { e.stopPropagation(); state.algoLayer = !state.algoLayer; rerenderLayer(); });
      note = document.createElement('div');
      note.className = 'plate-note';
      note.style.cssText = 'position:absolute;left:8px;bottom:8px;z-index:4;max-width:72%;padding:4px 8px;border-radius:6px;background:rgba(7,15,27,.74);color:#fff;font-size:11.5px;line-height:1.4;pointer-events:none';
      wrap.append(btn, note);
    }
    btn.hidden = !key;
    btn.textContent = photo ? (editHint ? '切到算法图层编辑区域' : '切到算法图层核对') : '切回 AI 摄影画面';
    note.hidden = !photo;
    note.textContent = editHint
      ? 'AI 摄影示意画面 · 区域编辑与判定请切到算法图层'
      : 'AI 摄影示意画面 · 计数/闯入/轨迹指标来自合成参数，非真实监控';
  }
  return photo;
}

// MARK: - Helpers

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('show'), 2600);
}

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pointInPolyLocal(px, py, pts) {
  if (!pts || pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const inter = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-12) + xi;
    if (inter) inside = !inside;
  }
  return inside;
}

function svgDefs() {
  return `
    <defs>
      <pattern id="hatchNoEntry" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(248,113,113,0.45)" stroke-width="2" />
      </pattern>
      <marker id="arrowRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#f87171" />
      </marker>
      <marker id="arrowCyan" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
      </marker>
    </defs>
  `;
}

function renderZonePolygonsSvg(zones, interactive = false) {
  let out = '';
  for (let zi = 0; zi < (zones || []).length; zi++) {
    const z = zones[zi];
    if (!z.points || z.points.length < 3) continue;
    const ptsStr = z.points.map((p) => `${(p.x * W).toFixed(1)},${(p.y * H).toFixed(1)}`).join(' ');
    const isNoEntry = z.type === 'no_entry';
    const fill = isNoEntry ? 'url(#hatchNoEntry)' : 'rgba(45, 212, 191, 0.13)';
    const fillBg = isNoEntry ? 'rgba(248, 113, 113, 0.13)' : 'none';
    const stroke = isNoEntry ? '#f87171' : '#2dd4bf';
    const dash = isNoEntry ? '' : '8 5';

    if (isNoEntry) {
      out += `<polygon points="${ptsStr}" fill="${fillBg}" stroke="none" />`;
    }
    out += `<polygon points="${ptsStr}" fill="${fill}" stroke="${stroke}" stroke-width="2.2" ${dash ? `stroke-dasharray="${dash}"` : ''} />`;

    // Zone label at top-left vertex
    const lx = Math.max(8, z.points[0].x * W + 6);
    const ly = Math.max(18, z.points[0].y * H + (isNoEntry ? 22 : 16));
    const tagText = `${isNoEntry ? '禁行区' : '步行区'} · ${z.name}`;
    const tagW = Math.min(260, tagText.length * 10.5 + 16);
    out += `
      <rect x="${lx - 4}" y="${ly - 13}" width="${tagW}" height="18" rx="4" fill="rgba(7,15,27,0.82)" stroke="${stroke}" stroke-width="1" />
      <text x="${lx + 2}" y="${ly}" fill="${isNoEntry ? '#fecaca' : '#99f6e4'}" font-size="11" font-weight="700">${esc(tagText)}</text>
    `;

    if (interactive) {
      for (let pi = 0; pi < z.points.length; pi++) {
        const vx = z.points[pi].x * W;
        const vy = z.points[pi].y * H;
        out += `
          <circle class="vertex-handle" data-zi="${zi}" data-pi="${pi}"
            cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="7.5"
            fill="#070f1b" stroke="${stroke}" stroke-width="2.5"
            style="cursor:grab;pointer-events:all;" />
          <circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="2.5" fill="#fff" style="pointer-events:none;" />
        `;
      }
    }
  }
  return out;
}

function observedConfidence(value) {
  return Number.isFinite(value) && value >= 0 && value <= 1 ? Math.round(value * 100) + '%' : '未提供';
}

function renderDetectionsSvg(detections) {
  let out = '';
  for (const d of detections || []) {
    const x = d.bbox.x * W;
    const y = d.bbox.y * H;
    const w = d.bbox.w * W;
    const h = d.bbox.h * H;
    const isAlert = d.intrusionType === 'motor_intrusion' || d.intrusionType === 'non_motor_intrusion';
    const color = isAlert ? '#ef4444' : (CLS_COLOR[d.cls] || '#38bdf8');
    const label = `${d.labelZh || CLS_LABEL[d.cls]} ${observedConfidence(d.confidence)}${isAlert ? ' · 禁行侵入' : ''}`;
    const pillW = Math.max(76, label.length * 9.5 + 14);
    const pillY = Math.max(4, y - 20);

    if (isAlert) {
      out += `<rect x="${(x - 3).toFixed(1)}" y="${(y - 3).toFixed(1)}" width="${(w + 6).toFixed(1)}" height="${(h + 6).toFixed(1)}" rx="5" fill="rgba(239,68,68,0.16)" stroke="#f87171" stroke-width="2.5" stroke-dasharray="6 3" />`;
    }
    out += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="none" stroke="${color}" stroke-width="${isAlert ? 2.8 : 2}" />`;
    out += `
      <rect x="${x.toFixed(1)}" y="${pillY.toFixed(1)}" width="${pillW}" height="18" rx="3" fill="${isAlert ? 'rgba(185,28,28,0.92)' : 'rgba(7,15,27,0.86)'}" stroke="${color}" stroke-width="1" />
      <text x="${(x + 5).toFixed(1)}" y="${(pillY + 13).toFixed(1)}" fill="#f8fafc" font-size="11" font-weight="700">${esc(label)}</text>
    `;
    // Foot point indicator
    const fx = (d.footPoint ? d.footPoint[0] : d.bbox.x + d.bbox.w * 0.5) * W;
    const fy = (d.footPoint ? d.footPoint[1] : d.bbox.y + d.bbox.h * 0.88) * H;
    out += `<circle cx="${fx.toFixed(1)}" cy="${fy.toFixed(1)}" r="3.5" fill="${color}" stroke="#070f1b" stroke-width="1.2" />`;
  }
  return out;
}

// MARK: - API Calls

async function loadBootstrap() {
  const res = await fetch('/api/bootstrap');
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Failed to load bootstrap');
  state.bootstrap = data;

  $('enginePill').textContent = '分区计数就绪';
  $('headerMeta').textContent = `${data.captures.length} 模拟样本 · ${data.cameras.length} 点位 · ${data.sequences.length} 连续帧序列 · 准确率 ${data.benchmark.overallAccuracy}%`;

  if (!state.draftZones.length || !state.zonesDirty) {
    syncDraftZonesFromServer();
  }
  renderAll();
}

async function submitReview(alertObj, decision) {
  const res = await fetch('/api/reviews', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      alertId: alertObj.id,
      decision,
      cameraId: alertObj.cameraId,
      captureId: alertObj.captureId || alertObj.sequenceId || '',
      title: alertObj.title
    })
  });
  const data = await res.json();
  if (!data.ok) {
    showToast(`复核保存失败：${data.error}`);
    return;
  }
  showToast(decision === 'confirmed' ? `✓ 已确认提示：${sceneLabel(alertObj.id)}` : `✕ 已排除误报：${sceneLabel(alertObj.id)}`);
  await loadBootstrap();
  if (state.lastUploadResult) {
    for (const a of state.lastUploadResult.alerts || []) {
      if (data.reviews[a.id]) a.review = data.reviews[a.id];
    }
    renderUploadTab();
  }
}

async function dispatchAlert(alertObj) {
  if (!confirm(`${alertObj.cameraName} · ${sceneLabel(alertObj.title)}\n已核对区域边界，确认派发给街口劝导员？`)) return;
  const res = await fetch(`/api/alerts/${encodeURIComponent(alertObj.id)}/dispatch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'dispatch', humanConfirmed:true,
      cameraId: alertObj.cameraId,
      cameraName: alertObj.cameraName,
      captureId: alertObj.captureId || '',
      sequenceId: alertObj.sequenceId || '',
      zoneName: alertObj.zoneName || '步行禁行区',
      targetClass: alertObj.targetClass || '',
      targetLabelZh: alertObj.targetLabelZh || '',
      title: alertObj.title,
      detail: alertObj.detail,
      imageUrl: alertObj.imageUrl || state.lastUploadResult?.upload?.imageUrl || '',
      bbox: alertObj.bbox || null,
      footPoint: alertObj.footPoint || null
    })
  });
  const data = await res.json();
  if (!data.ok) {
    showToast(`派发失败：${data.error}`);
    return;
  }
  const p10 = data.push10;
  const p10Msg = p10?.ok ? '，统一看板已收摘要' : '（本单已保存，统一看板未回执）';
  showToast(`📣 已派发街口劝导手机端 ${p10Msg}`);
  await loadBootstrap();
  if (state.lastUploadResult) {
    for (const a of state.lastUploadResult.alerts || []) {
      if (data.reviews?.[a.id]) a.review = data.reviews[a.id];
      if (data.dispatches?.[a.id]) a.dispatch = data.dispatches[a.id];
    }
    renderUploadTab();
  }
}

// MARK: - Alert Card Renderer (Mandatory Advisory Badge + Human Review + Patrol Dispatch)

function renderAlertCardHtml(a) {
  const rev = a.review || { decision: 'pending', labelZh: '待人工复核' };
  const disp = a.dispatch || state.bootstrap?.dispatches?.[a.id] || null;
  const pillCls = `review-pill review-pill-${rev.decision}`;
  const cardCls = `alert-card severity-${a.severity || 'high'} review-${rev.decision}`;

  let dispHtml = '';
  if (disp) {
    const dCls = disp.status === 'persuaded' ? 'dispatch-pill-persuaded' : 'dispatch-pill-dispatched';
    const p10 = disp.pushedTo10;
    const p10Text = p10?.ok ? '统一看板已收摘要' : '本单已记录，统一看板未回执';
    dispHtml = `
      <div class="dispatch-status-row">
        <span class="dispatch-pill ${dCls}">${esc(disp.statusLabelZh)}</span>
        <span class="push10-tag">${esc(p10Text)}</span>
      </div>
    `;
  }

  const dispatchBtnLabel = disp?.status === 'persuaded'
    ? '✓ 已劝离步行区'
    : disp?.status === 'dispatched'
      ? '已派发，待回传'
      : '复核并派发劝导';
  const dispatchBtnCls = disp?.status === 'persuaded' ? 'btn btn-xs btn-dispatch is-done' : 'btn btn-xs btn-dispatch';

  return `
    <div class="${cardCls}" data-alert-id="${esc(a.id)}">
      <div class="alert-card-head">
        <span class="badge-warn">${esc(a.statusBadge || '提示 · 待人工复核')}</span>
        <span class="${pillCls}">${esc(rev.labelZh)}</span>
      </div>
      <div class="alert-title" data-jump-cap="${esc(a.captureId || '')}" data-jump-seq="${esc(a.sequenceId || '')}">${esc(sceneLabel(a.title))}</div>
      <div class="alert-meta">${esc(sceneLabel(a.cameraId))} ${esc(a.cameraName || '')} · ${esc(a.timestamp)}</div>
      <div class="alert-detail">${esc(sceneLabel(a.detail))}</div>
      ${dispHtml}
      <div class="alert-actions">
        <button class="btn btn-xs btn-confirm" data-act="confirm" data-id="${esc(a.id)}" ${disp?.status === 'dispatched' ? 'disabled' : ''}>${disp?.status === 'persuaded'?'重新复核':'确认提示'}</button>
        <button class="btn btn-xs btn-dismiss" data-act="dismiss" data-id="${esc(a.id)}" ${disp ? 'disabled' : ''}>排除误报</button>
        <button class="${dispatchBtnCls}" data-act="dispatch" data-id="${esc(a.id)}" ${disp || rev.decision === 'dismissed' ? 'disabled' : ''}>${dispatchBtnLabel}</button>
      </div>
    </div>
  `;
}

function bindAlertListEvents(container, alertsSource) {
  container.querySelectorAll('button[data-act]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      const target = alertsSource.find((x) => x.id === id);
      if (!target) return;
      if (btn.dataset.act === 'dispatch') {
        dispatchAlert(target).catch(()=>showToast('网络中断，请刷新核对派发状态'));
        return;
      }
      const act = btn.dataset.act === 'confirm' ? 'confirmed' : 'dismissed';
      if (target.dispatch?.status==='persuaded' && !confirm('上一单已经完成。保留原记录，并对同一画面发起新一轮人工复核？')) return;
      submitReview(target, act).catch(()=>showToast('未能确认保存结果，请刷新核对'));
    });
  });

  container.querySelectorAll('.alert-title').forEach((el) => {
    el.addEventListener('click', () => {
      if (el.dataset.jumpSeq) {
        state.activeSeqId = el.dataset.jumpSeq;
        state.activeFrameIdx = 2;
        switchTab('sequence');
      } else if (el.dataset.jumpCap) {
        state.activeCaptureId = el.dataset.jumpCap;
        switchTab('monitor');
      }
    });
  });
}

function renderAuditHtml(auditLog) {
  if (!auditLog || !auditLog.length) {
    return '<div class="empty-box">暂无人工复核操作，点击上方预警卡片「✓ 确认提示 / ✕ 排除误报」留痕</div>';
  }
  return auditLog
    .slice(0, 15)
    .map((item) => `
      <div class="audit-item">
        <b>[${esc(item.labelZh)}]</b> ${esc(sceneLabel(item.title || item.alertId))}
        <div style="color:#526980;font-size:10.5px;">${esc(item.timestamp)} · ${esc(sceneLabel(item.cameraId))} ${esc(sceneLabel(item.captureId))}</div>
      </div>
    `)
    .join('');
}

// MARK: - TAB 1: Monitor & Traffic Flow

function renderMonitorTab() {
  const b = state.bootstrap;
  if (!b) return;

  // Camera switcher tabs
  const camTabsHtml = [
    `<button class="cam-tab ${state.monitorCamera === 'ALL' ? 'active' : ''}" data-cam="ALL"><div class="cam-id">全街区</div><div>全部 ${b.cameras.length} 个点位</div></button>`,
    ...b.cameras.map((c) => `
      <button class="cam-tab ${state.monitorCamera === c.id ? 'active' : ''}" data-cam="${esc(c.id)}">
        <div class="cam-id">${esc(sceneLabel(c.id))}</div>
        <div>${esc(c.name)}</div>
      </button>
    `)
  ].join('');
  $('monitorCameraTabs').innerHTML = camTabsHtml;
  $('monitorCameraTabs').querySelectorAll('.cam-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.monitorCamera = btn.dataset.cam;
      const filtered = getFilteredCaptures();
      if (filtered.length && !filtered.some((c) => c.id === state.activeCaptureId)) {
        state.activeCaptureId = filtered[0].id;
      }
      renderMonitorTab();
    });
  });

  // KPI cards (filtered by selected camera or ALL)
  const fs = b.flowStats;
  if (state.monitorCamera === 'ALL') {
    $('kpiMotor').textContent = fs.totals.motor_vehicle;
    $('kpiNonMotor').textContent = fs.totals.non_motor_vehicle;
    $('kpiPed').textContent = fs.totals.pedestrian;
    $('kpiAlerts').textContent = b.alerts.length;
  } else {
    const cs = fs.byCamera.find((x) => x.cameraId === state.monitorCamera);
    $('kpiMotor').textContent = cs?.motor_vehicle ?? 0;
    $('kpiNonMotor').textContent = cs?.non_motor_vehicle ?? 0;
    $('kpiPed').textContent = cs?.pedestrian ?? 0;
    $('kpiAlerts').textContent = b.alerts.filter((a) => a.cameraId === state.monitorCamera).length;
  }

  // Sample list
  const caps = getFilteredCaptures();
  $('monitorSampleList').innerHTML = caps
    .map((c) => {
      const hasAlert = (c.alerts && c.alerts.length > 0) || c.scenario === 'high_speed_weaving';
      const tag = c.scenario === 'high_speed_weaving'
        ? '<span class="tag-pill tag-danger">高速穿行</span>'
        : hasAlert
          ? `<span class="tag-pill tag-warn">闯入 ${c.alerts.length}</span>`
          : '<span class="tag-pill tag-ok">无提示</span>';
      return `
        <div class="sample-item ${c.id === state.activeCaptureId ? 'active' : ''}" data-cap="${esc(c.id)}">
          <div class="sample-item-top">
            <span>${esc(sceneLabel(c.id))} · ${esc(sceneLabel(c.cameraId))}</span>
            ${tag}
          </div>
          <div class="sample-item-sub">${esc(sceneLabel(c.title))}</div>
          <div class="sample-item-sub">机:${c.counts.motor_vehicle} · 非机:${c.counts.non_motor_vehicle} · 人:${c.counts.pedestrian}</div>
        </div>
      `;
    })
    .join('');

  $('monitorSampleList').querySelectorAll('.sample-item').forEach((el) => {
    el.addEventListener('click', () => {
      state.activeCaptureId = el.dataset.cap;
      renderMonitorStage();
      $('monitorSampleList').querySelectorAll('.sample-item').forEach((x) => x.classList.toggle('active', x.dataset.cap === state.activeCaptureId));
    });
  });

  renderMonitorStage();
  renderHourlyChart();
  renderMonitorAlerts();
}

function getFilteredCaptures() {
  const caps = state.bootstrap?.captures || [];
  if (state.monitorCamera === 'ALL') return caps;
  return caps.filter((c) => c.cameraId === state.monitorCamera);
}

function renderMonitorStage() {
  const b = state.bootstrap;
  const cap = b.captures.find((c) => c.id === state.activeCaptureId) || b.captures[0];
  if (!cap) return;

  $('stageTitle').textContent = `${sceneLabel(cap.id)} · ${cap.title}`;
  $('stageMeta').textContent = `${sceneLabel(cap.cameraId)} ${cap.cameraName} · ${sceneLabel(cap.timestamp)}`;
  $('monitorImg').parentElement.dataset.frameLabel = sceneLabel(cap.cameraId) + ' · ' + sceneLabel(cap.timestamp).slice(11);
  const monitorPhoto = applyStage($('monitorImg'), $('monitorSvg'), cap.imageFile);
  $('frameCountMotor').textContent = cap.counts.motor_vehicle;
  $('frameCountNonMotor').textContent = cap.counts.non_motor_vehicle;
  $('frameCountPed').textContent = cap.counts.pedestrian;
  $('frameLatencyBadge').textContent = `本帧 ${cap.detections.length} 个目标`;

  const showZones = $('toggleZones').checked;
  const showBoxes = $('toggleBoxes').checked;
  const zones = b.zonesByCamera[cap.cameraId] || [];

  let svg = svgDefs();
  if (showZones) svg += renderZonePolygonsSvg(zones, false);
  if (showBoxes) svg += renderDetectionsSvg(cap.detections);
  if (!monitorPhoto) $('monitorSvg').innerHTML = svg;
  reviewMetrics({vehicleCount:cap.counts.motor_vehicle + cap.counts.non_motor_vehicle,
    intrusions:cap.detections.filter(d=>d.intrusionType==='motor_intrusion'||d.intrusionType==='non_motor_intrusion').length});
}

function renderHourlyChart() {
  const fs = state.bootstrap.flowStats;
  const trend = fs.hourlyTrend || [];
  $('peakHourBadge').textContent = `穿行高发时段: ${fs.peakAlertHour}`;

  const cw = 640, ch = 165;
  const padL = 34, padR = 16, padT = 18, padB = 28;
  const plotW = cw - padL - padR;
  const plotH = ch - padT - padB;
  const maxVal = Math.max(10, ...trend.map((t) => t.motor_vehicle + t.non_motor_vehicle + t.pedestrian));
  const maxAlt = Math.max(4, ...trend.map((t) => t.alerts));

  let svg = '';
  for (let i = 0; i <= 3; i++) {
    const gy = padT + (plotH * i) / 3;
    const val = Math.round(maxVal * (1 - i / 3));
    svg += `<line x1="${padL}" y1="${gy}" x2="${cw - padR}" y2="${gy}" stroke="rgba(148,163,184,0.14)" />`;
    svg += `<text x="4" y="${gy + 4}" fill="#64748b" font-size="10">${val}</text>`;
  }

  const slotW = plotW / Math.max(1, trend.length);
  const barW = Math.min(24, slotW * 0.52);
  const alertPts = [];

  trend.forEach((t, i) => {
    const cx = padL + slotW * (i + 0.5);
    const bx = cx - barW / 2;
    const hPed = (t.pedestrian / maxVal) * plotH;
    const hNon = (t.non_motor_vehicle / maxVal) * plotH;
    const hMot = (t.motor_vehicle / maxVal) * plotH;

    let curY = padT + plotH;
    if (hPed > 0) {
      curY -= hPed;
      svg += `<rect x="${bx.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hPed.toFixed(1)}" fill="#34d399" opacity="0.82" rx="1" />`;
    }
    if (hNon > 0) {
      curY -= hNon;
      svg += `<rect x="${bx.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hNon.toFixed(1)}" fill="#38bdf8" opacity="0.88" rx="1" />`;
    }
    if (hMot > 0) {
      curY -= hMot;
      svg += `<rect x="${bx.toFixed(1)}" y="${curY.toFixed(1)}" width="${barW.toFixed(1)}" height="${hMot.toFixed(1)}" fill="#f59e0b" opacity="0.90" rx="1" />`;
    }

    const ay = padT + plotH - (t.alerts / maxAlt) * (plotH * 0.85);
    alertPts.push(`${cx.toFixed(1)},${ay.toFixed(1)}`);
    svg += `<text x="${cx.toFixed(1)}" y="${ch - 8}" text-anchor="middle" fill="#94a3b8" font-size="10">${t.hour.slice(0, 2)}h</text>`;
  });

  if (alertPts.length > 1) {
    svg += `<polyline points="${alertPts.join(' ')}" fill="none" stroke="#f87171" stroke-width="2.2" />`;
    alertPts.forEach((pt, i) => {
      const [x, y] = pt.split(',');
      svg += `<circle cx="${x}" cy="${y}" r="3.2" fill="#f87171" stroke="#070f1b" stroke-width="1" />`;
      if (trend[i].alerts > 0) {
        svg += `<text x="${x}" y="${Number(y) - 6}" text-anchor="middle" fill="#fca5a5" font-size="9.5" font-weight="700">${trend[i].alerts}</text>`;
      }
    });
  }

  // Inline legend
  svg += `
    <rect x="${cw - 245}" y="3" width="8" height="8" fill="#f59e0b" /><text x="${cw - 234}" y="11" fill="#cbd5e1" font-size="10">机动车</text>
    <rect x="${cw - 196}" y="3" width="8" height="8" fill="#38bdf8" /><text x="${cw - 185}" y="11" fill="#cbd5e1" font-size="10">非机动车</text>
    <rect x="${cw - 138}" y="3" width="8" height="8" fill="#34d399" /><text x="${cw - 127}" y="11" fill="#cbd5e1" font-size="10">行人</text>
    <line x1="${cw - 94}" y1="7" x2="${cw - 80}" y2="7" stroke="#f87171" stroke-width="2.2" /><text x="${cw - 76}" y="11" fill="#fca5a5" font-size="10">侵入预警线</text>
  `;
  $('hourlyChartSvg').innerHTML = svg;

  // Per-camera flow breakdown bars
  $('camFlowBars').innerHTML = fs.byCamera
    .map((c) => {
      const sum = Math.max(1, c.motor_vehicle + c.non_motor_vehicle + c.pedestrian);
      return `
        <div class="cam-bar-card">
          <div class="cam-bar-head">
            <span>${esc(sceneLabel(c.cameraId))} ${esc(c.cameraName)}</span>
            <span style="color:#fca5a5;">预警 ${c.intrusionAlerts + c.weavingAlerts}</span>
          </div>
          <div class="cam-bar-track">
            <div class="bar-seg-motor" style="width:${(c.motor_vehicle / sum) * 100}%"></div>
            <div class="bar-seg-nonmotor" style="width:${(c.non_motor_vehicle / sum) * 100}%"></div>
            <div class="bar-seg-ped" style="width:${(c.pedestrian / sum) * 100}%"></div>
          </div>
          <div class="cam-bar-sub">
            <span>机:${c.motor_vehicle}</span>
            <span>非机:${c.non_motor_vehicle}</span>
            <span>行人:${c.pedestrian}</span>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderMonitorAlerts() {
  const b = state.bootstrap;
  let list = b.alerts || [];
  if (state.monitorCamera !== 'ALL') {
    list = list.filter((a) => a.cameraId === state.monitorCamera);
  }
  if (state.alertFilter !== 'all') {
    list = list.filter((a) => (a.review?.decision || 'pending') === state.alertFilter);
  }
  const container = $('monitorAlertList');
  if (!list.length) {
    container.innerHTML = '<div class="empty-box">当前筛选条件下无预警提示</div>';
  } else {
    container.innerHTML = list.map(renderAlertCardHtml).join('');
    bindAlertListEvents(container, b.alerts);
  }
  $('monitorAuditList').innerHTML = renderAuditHtml(b.auditLog);
}

// MARK: - TAB 2: Interactive Polygon Zone Editor

function syncDraftZonesFromServer() {
  const b = state.bootstrap;
  if (!b) return;
  const saved = b.zonesByCamera[state.zoneCameraId] || [];
  state.draftZones = saved.map((z) => ({
    ...z,
    points: z.points.map((p) => ({ x: p.x, y: p.y }))
  }));
  state.drawingPoints = [];
  state.zonesDirty = false;
}

function renderZonesTab() {
  const b = state.bootstrap;
  if (!b) return;

  // Populate selects
  $('zoneCameraSelect').innerHTML = b.cameras
    .map((c) => `<option value="${esc(c.id)}" ${c.id === state.zoneCameraId ? 'selected' : ''}>${esc(sceneLabel(c.id))} ${esc(c.name)}</option>`)
    .join('');

  const camCaps = b.captures.filter((c) => c.cameraId === state.zoneCameraId);
  if (!camCaps.some((c) => c.id === state.zoneSampleId) && camCaps.length) {
    state.zoneSampleId = camCaps[0].id;
  }
  $('zoneSampleSelect').innerHTML = camCaps
    .map((c) => `<option value="${esc(c.id)}" ${c.id === state.zoneSampleId ? 'selected' : ''}>${esc(sceneLabel(c.id))} · ${esc(sceneLabel(c.title))}</option>`)
    .join('');

  const cap = camCaps.find((c) => c.id === state.zoneSampleId) || camCaps[0];
  if (!cap) return;

  $('zoneImg').parentElement.dataset.frameLabel = sceneLabel(cap.cameraId) + ' · ' + sceneLabel(cap.timestamp).slice(11);
  const zonePhoto = applyStage($('zoneImg'), $('zoneSvg'), cap.imageFile, { editHint: true });
  $('zoneSaveStatus').textContent = state.zonesDirty ? '● 有未保存修改' : '区域已保存';

  // Update toolbar buttons
  $('btnModeEdit').classList.toggle('active', state.zoneMode === 'edit');
  $('btnDrawPed').classList.toggle('active', state.zoneMode === 'draw_pedestrian');
  $('btnDrawNoEntry').classList.toggle('active', state.zoneMode === 'draw_no_entry');
  $('btnFinishPoly').disabled = state.drawingPoints.length < 3;
  $('btnUndoVertex').disabled = state.drawingPoints.length === 0;

  if (state.zoneMode === 'edit') {
    $('zoneHintBar').textContent = '当前模式：拖拽编辑顶点。直接拖动画面上的圆形顶点即可微调区域边界，点击「保存区域并立即重判」保存。';
  } else {
    const lbl = state.zoneMode === 'draw_no_entry' ? '禁行区' : '步行区';
    $('zoneHintBar').textContent = `当前模式：手绘「${lbl}」— 在画面上依次单击添加顶点（已选 ${state.drawingPoints.length} 个点），满 3 个点后点击「✓ 闭合多边形」或双击完成绘制。`;
  }

  // Live preview evaluation of current capture against draftZones
  const liveDetections = cap.detections.map((d) => {
    const fx = d.footPoint ? d.footPoint[0] : d.bbox.x + d.bbox.w * 0.5;
    const fy = d.footPoint ? d.footPoint[1] : d.bbox.y + d.bbox.h * 0.88;
    const inNo = state.draftZones.some((z) => z.type === 'no_entry' && pointInPolyLocal(fx, fy, z.points));
    const inPed = state.draftZones.some((z) => z.type === 'pedestrian' && pointInPolyLocal(fx, fy, z.points));
    let intrusionType = null;
    if (d.cls === 'motor_vehicle' && (inNo || inPed)) intrusionType = 'motor_intrusion';
    else if (d.cls === 'non_motor_vehicle' && inNo) intrusionType = 'non_motor_intrusion';
    return { ...d, inPedestrianZone: inPed, inNoEntryZone: inNo, intrusionType };
  });

  // Render SVG with interactive vertex handles + active drawing preview
  let svg = svgDefs();
  svg += renderZonePolygonsSvg(state.draftZones, state.zoneMode === 'edit');
  svg += renderDetectionsSvg(liveDetections);

  if (state.drawingPoints.length > 0) {
    const color = state.zoneMode === 'draw_no_entry' ? '#f87171' : '#2dd4bf';
    const pts = state.drawingPoints.map((p) => `${(p.x * W).toFixed(1)},${(p.y * H).toFixed(1)}`).join(' ');
    svg += `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 4" />`;
    if (state.drawingPoints.length >= 3) {
      svg += `<polygon points="${pts}" fill="${state.zoneMode === 'draw_no_entry' ? 'rgba(248,113,113,0.18)' : 'rgba(45,212,191,0.18)'}" stroke="none" />`;
    }
    for (const p of state.drawingPoints) {
      svg += `<circle cx="${(p.x * W).toFixed(1)}" cy="${(p.y * H).toFixed(1)}" r="5.5" fill="${color}" stroke="#070f1b" stroke-width="1.5" />`;
    }
  }
  if (!zonePhoto) $('zoneSvg').innerHTML = svg;

  // Bind vertex drag listeners
  if (state.zoneMode === 'edit') {
    $('zoneSvg').querySelectorAll('.vertex-handle').forEach((handle) => {
      handle.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        state.draggingVertex = {
          zi: Number(handle.dataset.zi),
          pi: Number(handle.dataset.pi)
        };
        $('zoneSvg').setPointerCapture(e.pointerId);
      });
    });
  }

  // Render zone list sidebar
  $('zoneList').innerHTML = state.draftZones.length
    ? state.draftZones
        .map((z, idx) => `
          <div class="zone-item type-${esc(z.type)}">
            <div class="zone-item-row">
              <input class="zone-name-input" data-zname="${idx}" value="${esc(z.name)}" />
              <select data-ztype="${idx}">
                <option value="pedestrian" ${z.type === 'pedestrian' ? 'selected' : ''}>步行区</option>
                <option value="no_entry" ${z.type === 'no_entry' ? 'selected' : ''}>禁行区</option>
              </select>
            </div>
            <div class="zone-item-row" style="font-size:11px;color:#526980;">
              <span>顶点数：${z.points.length}</span>
              <button class="btn btn-xs btn-dismiss" data-zdel="${idx}">删除区域</button>
            </div>
          </div>
        `)
        .join('')
    : '<div class="empty-box">暂无区域，点击上方「手绘步行区」或「手绘禁行区」绘制</div>';

  $('zoneList').querySelectorAll('[data-zname]').forEach((inp) => {
    inp.addEventListener('change', () => {
      state.draftZones[Number(inp.dataset.zname)].name = inp.value.trim() || '未命名区域';
      state.zonesDirty = true;
      renderZonesTab();
    });
  });
  $('zoneList').querySelectorAll('[data-ztype]').forEach((sel) => {
    sel.addEventListener('change', () => {
      state.draftZones[Number(sel.dataset.ztype)].type = sel.value;
      state.zonesDirty = true;
      renderZonesTab();
    });
  });
  $('zoneList').querySelectorAll('[data-zdel]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.draftZones.splice(Number(btn.dataset.zdel), 1);
      state.zonesDirty = true;
      renderZonesTab();
    });
  });

  // Live re-evaluation summary
  const intruding = liveDetections.filter((d) => d.intrusionType);
  $('zoneEvalSummary').innerHTML = `
    <div>当前预览帧 <b>${esc(sceneLabel(cap.id))}</b>：检出机动车 <b>${cap.counts.motor_vehicle}</b>、非机动车 <b>${cap.counts.non_motor_vehicle}</b>、行人 <b>${cap.counts.pedestrian}</b></div>
    <div style="margin-top:4px;color:${intruding.length ? '#fca5a5' : '#6ee7b7'};font-weight:700;">
      实时区域判定：${intruding.length ? `触发 ${intruding.length} 条车辆闯入提示（待人工复核）` : '区域内零车辆闯入（未发现提示）'}
    </div>
  `;

  $('zoneEvalAlerts').innerHTML = intruding.length
    ? intruding
        .map((d) => `
          <div class="alert-card severity-${d.intrusionType === 'motor_intrusion' ? 'high' : 'medium'}">
            <div class="alert-card-head">
              <span class="badge-warn">提示 · 待人工复核</span>
              <span class="tag-pill tag-danger">${d.intrusionType === 'motor_intrusion' ? '机动车闯入' : '非机动车闯入'}</span>
            </div>
            <div class="alert-title">${esc(d.labelZh)} 进入当前绘制区域</div>
            <div class="alert-meta">接地点 (${(d.footPoint[0] * 100).toFixed(1)}%, ${(d.footPoint[1] * 100).toFixed(1)}%) · 置信度 ${observedConfidence(d.confidence)}</div>
          </div>
        `)
        .join('')
    : '<div class="empty-box">当前预览画面无车辆进入已绘制禁行区；可拖动多边形覆盖上方车行道体验立即重判！</div>';
}

function getSvgNormPoint(svgEl, evt) {
  const rect = svgEl.getBoundingClientRect();
  const x = Math.min(0.99, Math.max(0.01, (evt.clientX - rect.left) / rect.width));
  const y = Math.min(0.94, Math.max(0.05, (evt.clientY - rect.top) / rect.height));
  return { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
}

function finishCurrentPolygon() {
  if (state.drawingPoints.length < 3) return;
  const type = state.zoneMode === 'draw_no_entry' ? 'no_entry' : 'pedestrian';
  const count = state.draftZones.filter((z) => z.type === type).length + 1;
  state.draftZones.push({
    id: `z-${state.zoneCameraId.toLowerCase()}-${type}-${Date.now().toString(36)}`,
    name: type === 'no_entry' ? `手绘禁行区-${count}` : `手绘步行区-${count}`,
    type,
    points: [...state.drawingPoints]
  });
  state.drawingPoints = [];
  state.zoneMode = 'edit';
  state.zonesDirty = true;
  renderZonesTab();
  showToast('已完成多边形绘制，请点击「保存区域并立即重判」持久化');
}

// MARK: - TAB 3: Continuous Frame Sequence High-Speed Weaving Analysis

function renderSequenceTab() {
  const b = state.bootstrap;
  if (!b) return;

  $('seqSelectorBar').innerHTML = b.sequences
    .map((sa) => {
      const ev = sa.detectedPrimaryEvent;
      const badge = ev === 'high_speed_weaving'
        ? '<span class="tag-pill tag-danger">高速穿行人群</span>'
        : ev === 'motor_intrusion'
          ? '<span class="tag-pill tag-warn">机动车误入</span>'
          : '<span class="tag-pill tag-ok">未触发</span>';
      return `
        <div class="seq-card ${sa.sequence.id === state.activeSeqId ? 'active' : ''}" data-seq="${esc(sa.sequence.id)}">
          <div class="seq-card-head">
            <span>${esc(sceneLabel(sa.sequence.id))} · ${esc(sceneLabel(sa.sequence.cameraId))}</span>
            ${badge}
          </div>
          <div class="seq-card-sub">${esc(sceneLabel(sa.sequence.title))}</div>
        </div>
      `;
    })
    .join('');

  $('seqSelectorBar').querySelectorAll('.seq-card').forEach((el) => {
    el.addEventListener('click', () => {
      stopSeqPlayback();
      state.activeSeqId = el.dataset.seq;
      state.activeFrameIdx = 2;
      renderSequenceTab();
    });
  });

  const sa = b.sequences.find((s) => s.sequence.id === state.activeSeqId) || b.sequences[0];
  if (!sa) return;
  if (state.activeFrameIdx >= sa.frames.length) state.activeFrameIdx = 0;

  const frame = sa.frames[state.activeFrameIdx];
  const zones = b.zonesByCamera[sa.sequence.cameraId] || [];

  $('seqTitle').textContent = `${sceneLabel(sa.sequence.id)} · ${sceneLabel(sa.sequence.title)}（帧 ${state.activeFrameIdx + 1}/${sa.frames.length}）`;
  $('seqDesc').textContent = sceneLabel(sa.sequence.description);
  $('seqImg').parentElement.dataset.frameLabel = sceneLabel(sa.sequence.cameraId) + ' · ' + sceneLabel(frame.timestamp).slice(11);
  const seqPhoto = applyStage($('seqImg'), $('seqSvg'), frame.imageFile);

  // Primary track to highlight (prioritize weaving / motor_intrusion track)
  const primaryTrack =
    sa.tracks.find((t) => t.eventType === 'high_speed_weaving') ||
    sa.tracks.find((t) => t.eventType === 'motor_intrusion') ||
    sa.tracks[0];

  // Build SVG overlay: zones + boxes + multi-frame trajectory polyline + direction arrow + speed badge + pedestrian clearance caliper
  let svg = svgDefs();
  svg += renderZonePolygonsSvg(zones, false);
  svg += renderDetectionsSvg(frame.detections);

  for (const tr of sa.tracks) {
    if (tr.points.length < 2) continue;
    const isDanger = tr.eventType === 'high_speed_weaving' || tr.eventType === 'motor_intrusion';
    const stroke = isDanger ? '#f87171' : '#38bdf8';
    const marker = isDanger ? 'url(#arrowRed)' : 'url(#arrowCyan)';

    // Draw full track path segments with arrow markers
    for (let i = 0; i < tr.points.length - 1; i++) {
      const p1 = tr.points[i];
      const p2 = tr.points[i + 1];
      const activeSeg = i < state.activeFrameIdx;
      svg += `
        <line x1="${(p1.cx * W).toFixed(1)}" y1="${(p1.cy * H).toFixed(1)}"
              x2="${(p2.cx * W).toFixed(1)}" y2="${(p2.cy * H).toFixed(1)}"
              stroke="${stroke}" stroke-width="${activeSeg ? 4 : 2.5}"
              stroke-dasharray="${activeSeg ? '' : '6 4'}"
              opacity="${activeSeg ? 0.95 : 0.65}"
              marker-end="${marker}" />
      `;
    }

    // Nodes along trajectory
    tr.points.forEach((pt, idx) => {
      const cx = pt.cx * W;
      const cy = pt.cy * H;
      const isCur = idx === state.activeFrameIdx;
      svg += `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${isCur ? 7 : 4.5}" fill="${isCur ? '#fef08a' : stroke}" stroke="#070f1b" stroke-width="2" />`;
      svg += `<text x="${(cx + 8).toFixed(1)}" y="${(cy - 8).toFixed(1)}" fill="#f8fafc" font-size="11" font-weight="800" stroke="#070f1b" stroke-width="2.5" paint-order="stroke">F${idx + 1}</text>`;
    });

    // Current frame speed callout + nearest pedestrian clearance caliper
    const curPt = tr.points.find((p) => p.frameIndex === state.activeFrameIdx);
    if (curPt && isDanger) {
      const vx = curPt.cx * W;
      const vy = curPt.cy * H;
      const badgeTxt = `${tr.eventType === 'high_speed_weaving' ? '高速穿行人群' : '禁行区行驶'} · ${curPt.instSpeedKmh || tr.avgSpeedKmh} 千米/时`;
      const bw = Math.max(175, badgeTxt.length * 10 + 18);
      const bx = Math.min(W - bw - 12, Math.max(12, vx - bw / 2));
      const by = Math.max(30, curPt.bbox.y * H - 46);
      svg += `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw}" height="22" rx="5" fill="rgba(185,28,28,0.94)" stroke="#fde047" stroke-width="1.5" />
        <text x="${(bx + 8).toFixed(1)}" y="${(by + 15).toFixed(1)}" fill="#fef9c3" font-size="11.5" font-weight="800">${esc(badgeTxt)}</text>
      `;

      if (curPt.nearestPed && curPt.minPedDistNorm <= 0.25) {
        const px = curPt.nearestPed.cx * W;
        const py = curPt.nearestPed.cy * H;
        const mx = (vx + px) / 2;
        const my = (vy + py) / 2;
        svg += `
          <line x1="${vx.toFixed(1)}" y1="${vy.toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}"
                stroke="#fde047" stroke-width="2.2" stroke-dasharray="5 3" />
          <rect x="${(mx - 48).toFixed(1)}" y="${(my - 11).toFixed(1)}" width="96" height="18" rx="4" fill="rgba(7,15,27,0.9)" stroke="#fde047" stroke-width="1" />
          <text x="${mx.toFixed(1)}" y="${(my + 2).toFixed(1)}" text-anchor="middle" fill="#fde047" font-size="10.5" font-weight="700">安全距 ${curPt.minClearanceMeters}m</text>
        `;
      }
    }
  }
  if (!seqPhoto) $('seqSvg').innerHTML = svg;

  // Filmstrip thumbnails
  $('seqFilmstrip').innerHTML = sa.frames
    .map((f, idx) => `
      <div data-frame-label="${esc(sceneLabel(sa.sequence.cameraId))}" class="film-thumb ${idx === state.activeFrameIdx ? 'active' : ''}" data-fidx="${idx}">
        <img src="${esc(thumbSrc(f.imageFile))}" alt="帧 ${idx + 1}" />
        <div class="film-thumb-cap">
          <b>帧 ${idx + 1} (${esc(sceneLabel(f.captureId))})</b>
          <span>${esc(f.timestamp.slice(11))}</span>
        </div>
      </div>
    `)
    .join('');

  $('seqFilmstrip').querySelectorAll('.film-thumb').forEach((el) => {
    el.addEventListener('click', () => {
      stopSeqPlayback();
      state.activeFrameIdx = Number(el.dataset.fidx);
      renderSequenceTab();
    });
  });

  // Verdict card & telemetry table
  const ev = sa.detectedPrimaryEvent;
  $('seqRiskBadge').textContent = ev === 'none' ? '未触发穿行提示' : '高风险提示 · 待人工复核';
  $('seqRiskBadge').className = ev === 'none' ? 'badge-safe' : 'badge-warn';

  $('seqVerdictCard').innerHTML = primaryTrack
    ? `
      <div style="font-weight:700;color:${ev === 'none' ? '#6ee7b7' : '#fca5a5'};font-size:13px;">
        ${ev === 'high_speed_weaving' ? '提示：检出非机动车高速穿行人群（待人工复核）' : ev === 'motor_intrusion' ? '提示：检出机动车持续驶入步行禁行区（待人工复核）' : '✓ 合规对照：车辆均在外侧车行道通行，未触发穿行预警'}
      </div>
      <div class="verdict-metrics">
        <div class="v-metric">
          <div class="v-metric-lbl">估算平均速度</div>
          <div class="v-metric-val" style="color:${primaryTrack.avgSpeedKmh >= 16 && ev !== 'none' ? '#fca5a5' : '#38bdf8'}">${primaryTrack.avgSpeedKmh} 千米/时</div>
        </div>
        <div class="v-metric">
          <div class="v-metric-lbl">最小行人安全距</div>
          <div class="v-metric-val" style="color:${primaryTrack.minClearanceMeters <= 2.5 && ev !== 'none' ? '#fcd34d' : '#6ee7b7'}">${primaryTrack.minClearanceMeters} m</div>
        </div>
        <div class="v-metric">
          <div class="v-metric-lbl">区域侵入帧数</div>
          <div class="v-metric-val">${primaryTrack.zoneFrames} / ${sa.frames.length}</div>
        </div>
      </div>
      <div style="font-size:11px;color:#526980;">
        像素最小间距 ${primaryTrack.minClearancePx} 像素 · 峰值速度 ${primaryTrack.peakSpeedKmh} 千米/时 · 所有研判仅作辅助提示，须值班人工复核。
      </div>
    `
    : '<div class="empty-box">未追踪到连续车辆目标</div>';

  // Telemetry rows
  const tbody = $('seqTelemetryTable').querySelector('tbody');
  tbody.innerHTML = primaryTrack
    ? primaryTrack.points
        .map((pt, idx) => `
          <tr style="${idx === state.activeFrameIdx ? 'background:rgba(56,189,248,0.12);' : ''}">
            <td><b>帧 ${idx + 1}</b></td>
            <td>${esc(pt.timestamp.slice(11))}</td>
            <td>${idx === 0 ? '基准帧' : `${pt.instSpeedKmh} 千米/时`}</td>
            <td>${pt.minClearanceMeters} 米（${pt.minClearancePx} 像素）</td>
            <td>${pt.inNoEntryZone ? '<span class="tag-pill tag-danger">禁行区内</span>' : pt.inPedestrianZone ? '<span class="tag-pill tag-warn">步行区内</span>' : '<span class="tag-pill tag-ok">外侧车道</span>'}</td>
          </tr>
        `)
        .join('')
    : '';

  // Sequence alerts (linked to global review status)
  const seqAlerts = b.alerts.filter((a) => a.sequenceId === sa.sequence.id);
  const seqAlertEl = $('seqAlertList');
  if (!seqAlerts.length) {
    seqAlertEl.innerHTML = '<div class="empty-box">该连续帧序列无闯入/穿行预警</div>';
  } else {
    seqAlertEl.innerHTML = seqAlerts.map(renderAlertCardHtml).join('');
    bindAlertListEvents(seqAlertEl, b.alerts);
  }
}

function stopSeqPlayback() {
  if (state.seqTimer) {
    clearInterval(state.seqTimer);
    state.seqTimer = null;
  }
  const btn = $('btnSeqPlay');
  if (btn) btn.textContent = '▶ 播放连续帧';
}

// MARK: - TAB 4: Live Local Upload & Human Review

function renderUploadTab() {
  const b = state.bootstrap;
  if (!b) return;

  $('uploadZoneCamSelect').innerHTML = b.cameras
    .map((c) => `<option value="${esc(c.id)}" ${c.id === state.uploadCameraId ? 'selected' : ''}>套用 ${esc(c.id)} ${esc(c.name)} 区域</option>`)
    .join('');

  const res = state.lastUploadResult;
  if (res) {
    $('uploadPlaceholder').style.display = 'none';
    $('uploadImg').style.display = 'block';
    const presetFile = state.uploadPresetFile && res === state.uploadPresetResult ? state.uploadPresetFile : null;
    const uploadPhoto = presetFile ? applyStage($('uploadImg'), $('uploadSvg'), presetFile) : false;
    if (!presetFile) {
      $('uploadImg').src = res.upload.imageUrl;
      $('uploadSvg').style.visibility = '';
      $('uploadImg').parentElement?.querySelectorAll(':scope > .plate-layer-btn, :scope > .plate-note').forEach((el) => { el.hidden = true; });
    }
    $('uplMotor').textContent = res.upload.counts.motor_vehicle;
    $('uplNonMotor').textContent = res.upload.counts.non_motor_vehicle;
    $('uplPed').textContent = res.upload.counts.pedestrian;
    $('uplLatencyBadge').textContent = `本帧 ${res.detections.length} 个目标`;

    let svg = svgDefs();
    svg += renderZonePolygonsSvg(res.zones, false);
    svg += renderDetectionsSvg(res.detections);
    if (!uploadPhoto) $('uploadSvg').innerHTML = svg;

    const alEl = $('uploadAlertList');
    if (!res.alerts.length) {
      alEl.innerHTML = '<div class="empty-box">本次测图未触发禁行区侵入提示（未发现提示）</div>';
    } else {
      alEl.innerHTML = res.alerts.map(renderAlertCardHtml).join('');
      bindAlertListEvents(alEl, res.alerts);
    }
  } else {
    $('uploadAlertList').innerHTML = '<div class="empty-box">请拖入本地图片或点击上方「快速现场模拟测图」按钮进行 &lt;1秒 实时检测</div>';
  }

  // Recent uploads list
  const hist = b.recentUploads || [];
  $('uploadHistoryList').innerHTML = hist.length
    ? hist
        .slice(0, 6)
        .map((u) => `
          <div class="upload-hist-item">
            <div><b>${esc(u.originalName)}</b> · ${esc(sceneLabel(u.cameraId))}</div>
            <div style="color:#07634a;">闯入 ${u.alertCount}</div>
          </div>
        `)
        .join('')
    : '<div class="empty-box">暂无现场上传记录</div>';

  $('uploadAuditList').innerHTML = renderAuditHtml(b.auditLog);
}

async function runUploadDetection(dataUrl, filename, customZones, singleShot) {
  const presetFile = state.nextPresetFile || null;
  state.nextPresetFile = null;
  state.uploadPresetFile = null;
  state.uploadPresetResult = null;
  $('uplLatencyBadge').textContent = '在线模拟推理中...';
  const res = await fetch('/api/detect-upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename,
      dataUrl,
      cameraId: state.uploadCameraId, customZones, singleShot
    })
  });
  const data = await res.json();
  if (!data.ok) {
    showToast(`检测失败：${data.error}`);
    return;
  }
  state.lastUploadResult = data;
  if (presetFile) { state.uploadPresetFile = presetFile; state.uploadPresetResult = data; }
  if (state.bootstrap) {
    state.bootstrap.recentUploads = data.recentUploads;
  }
  renderUploadTab();
  showToast(`本机检测完成，触发 ${data.alerts.length} 条提示`);
  return data;
}

async function runPresetUpload(captureId) {
  const cap = state.bootstrap?.captures.find((c) => c.id === captureId);
  if (!cap) return;
  state.uploadCameraId = cap.cameraId;
  const imgRes = await fetch(`./${cap.imageFile}`);
  const blob = await imgRes.blob();
  const dataUrl = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(blob);
  });
  state.nextPresetFile = cap.imageFile;
  await runUploadDetection(dataUrl, `导师现场测图_${cap.id}.png`);
}

// MARK: - TAB 5: Overview, Benchmark & 28-Sample Gallery

function renderOverviewTab() {
  const b = state.bootstrap;
  if (!b) return;
  const bm = b.benchmark;
  const tests = [bm.overallAccuracy>=85,bm.intrusion.recall>=80,bm.intrusion.falsePositivesPerHour<=3,bm.passesAcceptance?.latencyLe1000Ms];
  const status = i => tests[i] ? '达到' : '未达到';
  const passed = tests.filter(Boolean).length;
  $('bmStatusBadge').textContent = `本批达标 ${passed} / ${tests.length} 项`;
  $('bmStatusBadge').className = passed === tests.length ? 'badge-safe' : 'badge-warn';

  $('bmKpiGrid').innerHTML = `
    <div class="bm-card">
      <div class="bm-card-lbl">三类目标识别准确率</div>
      <div class="bm-card-val">${bm.overallAccuracy}%</div>
      <div class="bm-card-req">目标 ≥ 85% · ${status(0)}</div>
    </div>
    <div class="bm-card">
      <div class="bm-card-lbl">禁行区驶入召回率</div>
      <div class="bm-card-val">${bm.intrusion.recall}%</div>
      <div class="bm-card-req">要求 ≥ 80% (${bm.intrusion.tp}/${bm.intrusion.expected}) · ${status(1)}</div>
    </div>
    <div class="bm-card">
      <div class="bm-card-lbl">每小时误报次数</div>
      <div class="bm-card-val">${bm.intrusion.falsePositivesPerHour} 次/时</div>
      <div class="bm-card-req">要求 ≤ 3次/时 (合成时段 ${bm.intrusion.simulatedHours} 小时) · ${status(2)}</div>
    </div>
    <div class="bm-card">
      <div class="bm-card-lbl">单图响应目标</div>
      <div class="bm-card-val">${status(3)}</div>
      <div class="bm-card-req">以本批最慢一张核对，目标不超过 1 秒</div>
    </div>
  `;

  const rows = [
    ['motor_vehicle', '机动车'],
    ['non_motor_vehicle', '非机动车（电动车/自行车）'],
    ['pedestrian', '行人（纯轮廓 · 零人脸）']
  ];
  $('bmClassTable').querySelector('tbody').innerHTML = rows
    .map(([key, name]) => {
      const m = bm.classMetrics[key];
      return `
        <tr>
          <td><b>${name}</b></td>
          <td>${m.gtTotal}</td>
          <td>${m.tp}</td>
          <td>${m.fp}</td>
          <td>${m.fn}</td>
          <td>${m.precision}%</td>
          <td>${m.recall}%</td>
          <td style="color:#07634a;font-weight:700;">${m.accuracy}%</td>
        </tr>
      `;
    })
    .join('');

  // Gallery
  let caps = b.captures || [];
  if (state.galleryFilter === 'alert') {
    caps = caps.filter((c) => (c.alerts && c.alerts.length > 0) || c.scenario === 'high_speed_weaving');
  } else if (state.galleryFilter !== 'all') {
    caps = caps.filter((c) => c.cameraId === state.galleryFilter);
  }

  $('galleryGrid').innerHTML = caps
    .map((c) => `
      <div class="gal-card" data-frame-label="${esc(sceneLabel(c.cameraId))}" data-gcap="${esc(c.id)}" data-gseq="${esc(c.sequenceId || '')}">
        <img src="${esc(thumbSrc(c.imageFile))}" alt="${esc(sceneLabel(c.title))}" loading="lazy" />
        <div class="gal-body">
          <div class="gal-title">${esc(sceneLabel(c.id))} · ${esc(sceneLabel(c.title))}</div>
          <div class="gal-meta">
            <span>${esc(sceneLabel(c.cameraId))} · 机:${c.counts.motor_vehicle} 非:${c.counts.non_motor_vehicle} 人:${c.counts.pedestrian}</span>
            <span style="color:${c.alerts.length ? '#b13029' : '#05674f'}">${c.alerts.length ? `提示 ${c.alerts.length}` : '无提示'}</span>
          </div>
        </div>
      </div>
    `)
    .join('');

  $('galleryGrid').querySelectorAll('.gal-card').forEach((card) => {
    card.addEventListener('click', () => {
      const dlg = $('modalBenchmark');
      if (dlg?.open) dlg.close();
      if (card.dataset.gseq) {
        state.activeSeqId = card.dataset.gseq;
        state.activeFrameIdx = 2;
        switchTab('sequence');
      } else {
        state.activeCaptureId = card.dataset.gcap;
        switchTab('monitor');
      }
    });
  });
}

// MARK: - Modals & Navigation

function openUploadModal() {
  renderUploadTab();
  const dlg = $('modalUpload');
  if (dlg && !dlg.open) dlg.showModal();
}

function openBenchmarkModal() {
  renderOverviewTab();
  const dlg = $('modalBenchmark');
  if (dlg && !dlg.open) dlg.showModal();
}

async function openQrModal() {
  let target = new URL('patrol.html', window.location.href).href;
  try {
    const r = await fetch('/api/health');
    const h = await r.json();
    if (new URL('./',location.href).pathname === '/' && ['127.0.0.1','localhost'].includes(location.hostname) && h?.patrolUrl) target = h.patrolUrl;
  } catch {}
  const mobilePage = document.createElement('a');
    mobilePage.href = target;
    mobilePage.textContent='在本机打开街面端';
    mobilePage.target='_blank'; mobilePage.rel='noopener';
    $('qrTargetUrl').replaceChildren(mobilePage);
  if (window.SAIG_QR_SVG) {
    $('qrCanvasBox').innerHTML = window.SAIG_QR_SVG(target, { border: 2, label: '街口劝导手机端' });
  } else {
    $('qrCanvasBox').textContent = target;
  }
  const dlg = $('modalQr');
  if (dlg && !dlg.open) dlg.showModal();
}

function switchTab(tabName) {
  if (tabName === 'upload') {
    openUploadModal();
    return;
  }
  if (tabName === 'overview') {
    openBenchmarkModal();
    return;
  }
  if (tabName !== 'sequence') stopSeqPlayback();
  state.activeTab = tabName;
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${tabName}`));
  renderAll();
}

function renderAll() {
  if (!state.bootstrap) return;
  if (state.activeTab === 'monitor') renderMonitorTab();
  else if (state.activeTab === 'zones') renderZonesTab();
  else if (state.activeTab === 'sequence') renderSequenceTab();
  if ($('modalUpload')?.open) renderUploadTab();
  if ($('modalBenchmark')?.open) renderOverviewTab();
}

function bindEvents() {
  // Navigation tabs
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Monitor toggles & live single-image re-run
  $('toggleZones').addEventListener('change', renderMonitorStage);
  $('toggleBoxes').addEventListener('change', renderMonitorStage);
  $('btnReRunSingle').addEventListener('click', async () => {
    const capId = state.activeCaptureId;
    const btn=$('btnReRunSingle');
    if(!capId || btn.disabled)return;
    btn.disabled=true;
    try {
      const res=await fetch(`/api/samples/${encodeURIComponent(capId)}/analyze?fresh=1`);
      const data=await res.json();
      if(!res.ok || !data.ok)throw Error();
      await loadBootstrap();
      if(capId===state.activeCaptureId)showToast('已核对当前画面和分区提示');
    } catch {showToast('未能重新计数，请重试。');}
    finally { btn.disabled=false; }
  });

  // Alert filter pills
  $('alertFilterPills').querySelectorAll('.chip').forEach((ch) => {
    ch.addEventListener('click', () => {
      state.alertFilter = ch.dataset.filter;
      $('alertFilterPills').querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x.dataset.filter === state.alertFilter));
      renderMonitorAlerts();
    });
  });

  // Zone editor controls
  $('zoneCameraSelect').addEventListener('change', (e) => {
    state.zoneCameraId = e.target.value;
    syncDraftZonesFromServer();
    renderZonesTab();
  });
  $('zoneSampleSelect').addEventListener('change', (e) => {
    state.zoneSampleId = e.target.value;
    renderZonesTab();
  });
  $('btnModeEdit').addEventListener('click', () => {
    state.zoneMode = 'edit';
    state.drawingPoints = [];
    renderZonesTab();
  });
  $('btnDrawPed').addEventListener('click', () => {
    state.zoneMode = 'draw_pedestrian';
    state.drawingPoints = [];
    renderZonesTab();
  });
  $('btnDrawNoEntry').addEventListener('click', () => {
    state.zoneMode = 'draw_no_entry';
    state.drawingPoints = [];
    renderZonesTab();
  });
  $('btnFinishPoly').addEventListener('click', finishCurrentPolygon);
  $('btnUndoVertex').addEventListener('click', () => {
    state.drawingPoints.pop();
    renderZonesTab();
  });

  const zSvg = $('zoneSvg');
  zSvg.addEventListener('click', (e) => {
    if (state.zoneMode === 'edit') return;
    state.drawingPoints.push(getSvgNormPoint(zSvg, e));
    renderZonesTab();
  });
  zSvg.addEventListener('dblclick', (e) => {
    if (state.zoneMode === 'edit') return;
    e.preventDefault();
    finishCurrentPolygon();
  });
  zSvg.addEventListener('pointermove', (e) => {
    if (!state.draggingVertex) return;
    const pt = getSvgNormPoint(zSvg, e);
    const z = state.draftZones[state.draggingVertex.zi];
    if (z && z.points[state.draggingVertex.pi]) {
      z.points[state.draggingVertex.pi] = pt;
      state.zonesDirty = true;
      renderZonesTab();
    }
  });
  zSvg.addEventListener('pointerup', () => {
    state.draggingVertex = null;
  });

  $('btnSaveZones').addEventListener('click', async () => {
    const res = await fetch(`/api/zones/${encodeURIComponent(state.zoneCameraId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ zones: state.draftZones })
    });
    const data = await res.json();
    if (!data.ok) {
      showToast(`保存失败：${data.error}`);
      return;
    }
    state.zonesDirty = false;
    showToast(`✓ 已保存 ${sceneLabel(state.zoneCameraId)} 的区域，已重新核对全部样例`);
    await loadBootstrap();
  });

  $('btnResetZones').addEventListener('click', async () => {
    const res = await fetch(`/api/zones/${encodeURIComponent(state.zoneCameraId)}/reset`, { method: 'POST' });
    const data = await res.json();
    if (data.ok) {
      state.zonesDirty = false;
      showToast(`已恢复 ${sceneLabel(state.zoneCameraId)} 默认步行区与禁行区`);
      await loadBootstrap();
    }
  });

  // Sequence playback
  $('btnSeqPlay').addEventListener('click', () => {
    if (state.seqTimer) {
      stopSeqPlayback();
      return;
    }
    $('btnSeqPlay').textContent = '⏸ 暂停播放';
    state.seqTimer = setInterval(() => {
      const sa = state.bootstrap?.sequences.find((s) => s.sequence.id === state.activeSeqId);
      if (!sa) return;
      state.activeFrameIdx = (state.activeFrameIdx + 1) % sa.frames.length;
      renderSequenceTab();
    }, 900);
  });

  // Upload handlers
  $('uploadZoneCamSelect').addEventListener('change', (e) => {
    state.uploadCameraId = e.target.value;
  });
  $('btnPickFile').addEventListener('click', () => $('uploadFileInput').click());
  $('uploadFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => runUploadDetection(reader.result, file.name);
    reader.readAsDataURL(file);
  });

  const dz = $('uploadDropzone');
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('dragover');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => runUploadDetection(reader.result, file.name);
    reader.readAsDataURL(file);
  });

  document.querySelectorAll('[data-preset-cap]').forEach((btn) => {
    btn.addEventListener('click', () => runPresetUpload(btn.dataset.presetCap));
  });

  // Gallery filter pills
  $('galleryFilterPills').querySelectorAll('.chip').forEach((ch) => {
    ch.addEventListener('click', () => {
      state.galleryFilter = ch.dataset.gfilter;
      $('galleryFilterPills').querySelectorAll('.chip').forEach((x) => x.classList.toggle('active', x.dataset.gfilter === state.galleryFilter));
      renderOverviewTab();
    });
  });

  // Topbar Modals
  $('btnOpenUploadModal')?.addEventListener('click', openUploadModal);
  $('btnCloseUploadModal')?.addEventListener('click', () => $('modalUpload')?.close());
  $('btnOpenBenchmarkModal')?.addEventListener('click', openBenchmarkModal);
  $('btnCloseBenchmarkModal')?.addEventListener('click', () => $('modalBenchmark')?.close());
  $('qrBtn')?.addEventListener('click', openQrModal);
  $('btnCloseQrModal')?.addEventListener('click', () => $('modalQr')?.close());

  for (const dlgId of ['modalUpload', 'modalBenchmark', 'modalQr']) {
    const dlg = $(dlgId);
    dlg?.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }
}

// MARK: - Init with URL Query Params

async function init() {
  bindEvents();
  const params = new URLSearchParams(window.location.search);
  if (params.get('cap')) state.activeCaptureId = params.get('cap');
  if (params.get('cam')) {
    state.zoneCameraId = params.get('cam');
    state.uploadCameraId = params.get('cam');
  }
  if (params.get('zcap')) state.zoneSampleId = params.get('zcap');
  if (params.get('seq')) state.activeSeqId = params.get('seq');
  if (params.get('frame')) state.activeFrameIdx = Number(params.get('frame')) || 0;

  await loadBootstrap();
  if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)) {
    fetch('./api/health').then(r => r.json()).then(async health => {
      if (!health.stillCamera) return;
      const {mount} = await import('/camera/station.mjs');
      mount({task:2, anchor:$('uploadDropzone'),
        defaults:() => state.bootstrap.zonesByCamera[state.uploadCameraId] || [],
        keep:(shot,zones,singleShot) => runUploadDetection(shot.imageBase64,shot.filename,zones,singleShot)});
      $('btnOpenUploadModal').textContent = '现场测图 · 相机';
    }).catch(() => showToast('相机入口未就绪，仍可选择本机照片。'));
  }

  const tab = params.get('tab');
  if (tab && ['monitor', 'zones', 'sequence', 'overview'].includes(tab)) {
    switchTab(tab);
  }
  if (tab === 'upload' && params.get('preset')) {
    await runPresetUpload(params.get('preset'));
  }

  // Background poll to stay in sync with patrol phone closures
  setInterval(() => {
    if (state.draggingVertex || state.drawingPoints.length || state.seqTimer) return;
    if (document.hidden || state.zonesDirty || document.querySelector("dialog[open]")) return;
    loadBootstrap().catch(() => {});
  }, 4000);
}

init().catch((err) => {
  console.error(err);
  $('stageTitle').textContent='读取样例失败，请检查连接。';
  const retry=document.createElement('button');
  retry.className='btn btn-primary';
  retry.textContent='重试';
  retry.onclick=()=>location.reload();
  $('stageTitle').append(retry);
});

// 只将内置合成样例的统计量用于研判。状态、派遣和处置完全由原有人工操作写入。
async function reviewMetrics(input) {
  const box = document.getElementById('reviewGuide');
  if (!box) return;
  const payload = input && JSON.stringify({syntheticOnly:true,metrics:input});
  if (payload && box.requestBody === payload) return;
  box.requestBody = payload;
  box.hidden = !payload;
  box.replaceChildren();
  if (!payload) return;
  const marker = document.createElement('span');
  const sample=`本帧 ${input.vehicleCount} 辆车，其中 ${input.intrusions} 辆触及限制区域。请对照区域边界。`;
  marker.textContent = sample+' 正在补充复核建议…';
  box.append(marker);
  try {
    const res = await fetch('./api/ai/judge', {method:'POST', headers:{'Content-Type':'application/json'},
      body:payload, signal:AbortSignal.timeout(12000)});
    const advice = await res.json();
    if (!res.ok || !advice.needs_human_review || advice.auto_executed !== false || !advice.syntheticOnly) throw Error();
    if (!box.contains(marker)) return;
    const label = document.createElement('b');
    label.textContent = advice.model_source==='local-reasoning-engine'?'本机复核提示　':'观测与 AI 建议　';
    box.replaceChildren(label,document.createTextNode([advice.reasoning,advice.suggested_action].filter(Boolean).join(' ')));
  } catch {
    if (!box.contains(marker)) return;
    box.requestBody = null;
    marker.textContent = sample+' 暂未取得补充建议。';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = '重试';
    retry.onclick = () => reviewMetrics(input);
    box.append(retry);
  }
}

function sceneLabel(value) {
  return String(value??'')
    .replace(/(\d)\s*px\b/gi,'$1 像素')
    .replace(/CAM-?(\d+)/gi,'机位 $1')
    .replace(/CAP-?(\d+)/gi,'抓拍 $1')
    .replace(/SEQ-?(\d+)/gi,'序列 $1')
    .replace(/(?:TRK|TRACK)-?(\d+)/gi,'轨迹 $1')
    .replace(/(?:CLUE-07|AST|CARD|ASSIST|SES)-[0-9A-Za-z-]+/g,'本次记录')
    .replace(/(?:IMG|SHOT|FRAME)-?(\d+)/gi,'画面 $1')
    .replace(/no_entry/g,'禁行区').replace(/pedestrian/g,'行人')
    .replace(/non_motor_vehicle/g,'非机动车').replace(/motor_vehicle/g,'机动车')
    .replace(/high_speed_weaving/g,'高速穿行').replace(/(?:non_)?motor_intrusion/g,'进入禁行区')
    .replace(/(\d+)\s*km\/h/gi,'$1 千米/时')
    .replace(/(\d+)\s*m\b/g,'$1 米').replace(/(\d+)\s*s\b/g,'$1 秒')
    .replace(/(\d\d:\d\d:\d\d)\.\d{3}/g,'$1');
}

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

function frameAnswer(text){
  const frames=state.bootstrap?.captures||[];
  const cap=frames.find(f=>f.id===state.activeCaptureId)||frames[0];
  if(!cap)return '请先选一张合成抓拍。';
  const n=cap.counts;
  const crossing=cap.detections.filter(d=>['motor_intrusion','non_motor_intrusion'].includes(d.intrusionType));
  const motor=crossing.filter(d=>d.intrusionType==='motor_intrusion').length;
  if(/速度|时速|超速|多快|高速/.test(text))
    return '单帧不能核定速度。请在穿行序列中对照位移、时间间隔和周围行人。';
  if(/最多|最忙|最挤/.test(text)){
    const group=getFilteredCaptures();
    const count=f=>f.counts.motor_vehicle+f.counts.non_motor_vehicle;
    const peak=group.reduce((best,f)=>count(f)>count(best)?f:best,group[0]);
    if(peak)return `当前范围共 ${group.length} 帧，最高单帧 ${count(peak)} 辆，出现在 ${peak.cameraName}。同一辆车可能反复入镜，不能相加作为通过量。`;
  }
  return `当前帧有 ${n.motor_vehicle} 辆机动车、${n.non_motor_vehicle} 辆非机动车和 ${n.pedestrian} 名行人。`+
    (crossing.length?`触及限制区域的有 ${motor} 辆机动车和 ${crossing.length-motor} 辆非机动车。请逐一核对落点与边界。`:'当前没有目标触发区域提示。');
}

// 共享通话控件按需挂载。只读当前合成样例，换图后重新取值。
{
  const panel=document.querySelector('#view-monitor .alert-panel');
  function linkQuestion() {
    const field=panel?.querySelector('.saig-alert-question :is(textarea,input)');
    if(field)field.saigAnswer=frameAnswer;
  }
  if(panel){
    new MutationObserver(linkQuestion).observe(panel,{childList:true});
    linkQuestion();
  }
}
