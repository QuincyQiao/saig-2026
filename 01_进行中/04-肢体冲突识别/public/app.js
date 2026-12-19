window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
// 100% Local Offline 11-Frame Conflict Review & Street Patrol Dispatch Workbench (Zero external CDNs)

const SKELETON_EDGES = [
  ['neck', 'left_shoulder'], ['neck', 'right_shoulder'],
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'],
  ['left_shoulder', 'left_hip'], ['right_shoulder', 'right_hip'],
  ['left_hip', 'root'], ['right_hip', 'root'],
  ['left_hip', 'left_knee'], ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'], ['right_knee', 'right_ankle']
];

const PERSON_COLORS = ['#38bdf8', '#fb7185', '#4ade80', '#fbbf24', '#c084fc', '#2dd4bf'];

const state = {
  health: null,
  revision: 0,
  manifest: null,
  alerts: [],
  alertSelectedSlot: {}, // alertId -> 0..10
  alertPlayTimers: {},   // alertId -> intervalId
  sequences: [],
  seqCache: {},          // seqId -> evalRes
  activeSeqId: null,
  activeSeqSlot: 0,
  seqPlayTimer: null,
  activeVectorTarget: null, // { label, frameData }
  livePayload: null,
  liveLastResult: null,
  benchmark: null,
  benchmarkFilter: 'all',
  toastTimer: null
};

const imageCache = new Map();

// 品牌站 AI 摄影示意层：仅替换合成样例的展示画面；上传、摄像头与检测输入保持原样。
const plateState = { algo: false };
function plateReady() { return Boolean(window.StreetPlate); }
function plateOn() { return plateReady() && !plateState.algo; }
function isSampleUrl(url) { return /(^|\/)samples\//.test(String(url || '')); }
function plateKey(url, frame = {}) {
  const u = String(url || '').toLowerCase();
  const label = `${frame.category || ''} ${frame.sceneLabel || ''}`;
  const score = Number(frame.conflictScore ?? 0);
  const hot = Boolean(frame.isFrameConflict ?? frame.isConflictSuspected);
  if (/hug|embrace|reunion/.test(u) || /hug|拥抱/.test(label)) return 'hug';
  if (/dance|square|sync/.test(u) || /dance|舞/.test(label)) return 'dance';
  if (/playful|highfive|high_five|chase|tickle/.test(u) || /playful|嬉|打闹|击掌/.test(label)) return 'playful';
  if (/perf|guitar|busk|spectator|audience/.test(u) || /performance|表演|围观/.test(label)) return 'gather';
  if (/conflict|punch|brawl|kick|strike|push|shove|fight|slap|grab/.test(u) || /conflict/.test(label)) {
    if (hot || score >= 52) return score >= 70 ? 'conflict' : 'argue';
    return score >= 30 ? 'argue' : 'walk';
  }
  if (hot) return 'conflict';
  if (/crowd|busy|pass|walk/.test(u)) return 'busy';
  return 'walk';
}
function plateSrc(url, frame) {
  return plateOn() && isSampleUrl(url) ? window.StreetPlate.url(plateKey(url, frame)) : assetUrl(url);
}
function plateSwitch(canvas, show) {
  const stage = canvas?.parentElement;
  if (!stage) return;
  let btn = stage.querySelector(':scope > .plate-switch');
  if (!show) { if (btn) btn.hidden = true; return; }
  if (getComputedStyle(stage).position === 'static') stage.style.position = 'relative';
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn sm plate-switch';
    btn.style.cssText = 'position:absolute;right:8px;bottom:28px;z-index:2;opacity:.92';
    btn.addEventListener('click', () => { plateState.algo = !plateState.algo; refreshPlateViews(); });
    stage.append(btn);
  }
  btn.hidden = false;
  btn.textContent = plateState.algo ? '切回 AI 示意画面' : '切到算法图层核对';
  btn.setAttribute('aria-pressed', String(plateState.algo));
}
function refreshPlateViews() {
  renderAlertCards();
  const evalRes = state.seqCache[state.activeSeqId];
  if (evalRes) renderActiveSequenceView(evalRes);
  if (state.benchmark) renderBenchmarkGrid();
  document.getElementById('live-canvas')?.plateRedraw?.();
}
function drawPlateFrame(canvas, drawing, key, frameData, headerTag) {
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  const paint = () => {
    if (canvas.drawing !== drawing) return;
    ctx.save();
    ctx.fillStyle = '#0f1826';
    ctx.fillRect(0, 0, cw, ch);
    const h = Math.min(ch, cw * 9 / 16);
    const w = h * 16 / 9;
    window.StreetPlate.draw(ctx, key, (cw - w) / 2, (ch - h) / 2, w, h, paint);
    if (headerTag) {
      ctx.font = 'bold 12px -apple-system, PingFang SC, sans-serif';
      const tw = ctx.measureText(headerTag).width;
      const isHigh = Boolean(frameData?.isConflictSuspected || frameData?.isFrameConflict);
      ctx.fillStyle = isHigh ? 'rgba(199, 50, 43, 0.92)' : 'rgba(21, 122, 76, 0.90)';
      ctx.fillRect(cw - tw - 22, 32, tw + 14, 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(headerTag, cw - tw - 15, 47);
    }
    ctx.fillStyle = 'rgba(12, 25, 45, 0.84)';
    ctx.fillRect(0, ch - 22, cw, 22);
    ctx.fillStyle = '#e7eff9';
    ctx.font = '12px -apple-system, PingFang SC, sans-serif';
    ctx.fillText('AI 示意场景 · 分数与人数来自合成样例骨架参数，骨架/矢量请切到算法图层', 10, ch - 7);
    ctx.restore();
  };
  paint();
}

function assetUrl(url) {
  const s = String(url || '');
  if (!s) return '';
  if (s.startsWith('/saig26/')) return s;
  if (s.startsWith('/')) return `.${s}`;
  return s;
}

function loadImage(url) {
  const resolved = assetUrl(url);
  if (imageCache.has(resolved)) return imageCache.get(resolved);
  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = resolved;
  });
  p.catch(()=>imageCache.delete(resolved));
  imageCache.set(resolved, p);
  return p;
}

async function api(url, opts = {}) {
  const target = assetUrl(url);
  const res = await fetch(target, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function drawArrow(ctx, x1, y1, x2, y2, color, width = 3) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = 11;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draw image + anonymous 14-joint multi-person skeletons + pairwise interaction vector lines.
 * Zero facial landmarks are ever drawn.
 */
async function drawConflictOverlay(canvas, imageUrl, frameData, headerTag = '') {
  const drawing = canvas.drawing = Symbol();
  const ctx = canvas.getContext('2d');
  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#0f1826';
  ctx.fillRect(0, 0, cw, ch);

  if (!imageUrl) { plateSwitch(canvas, false); return; }
  canvas.plateRedraw = () => drawConflictOverlay(canvas, imageUrl, frameData, headerTag);
  const sample = plateReady() && isSampleUrl(imageUrl);
  plateSwitch(canvas, sample);
  if (sample && !plateState.algo) {
    drawPlateFrame(canvas, drawing, plateKey(imageUrl, frameData), frameData, headerTag);
    return;
  }
  try {
    const img = await loadImage(imageUrl);
    if (canvas.drawing !== drawing) return;
    const scale = Math.min(cw / img.width, ch / img.height);
    const drawW = img.width * scale;
    const drawH = img.height * scale;
    const offX = (cw - drawW) * 0.5;
    const offY = (ch - drawH) * 0.5;

    ctx.drawImage(img, offX, offY, drawW, drawH);
    // 样例自带的机位代码带使用中文展示，文件、坐标和现场输入均不改动。
    if (img.naturalWidth === 640 && img.naturalHeight === 420 && /\/samples\//.test(img.src)) {
      ctx.save();
      ctx.translate(offX, offY);
      ctx.scale(drawW / 640, drawH / 420);
      ctx.fillStyle = '#e7eff9';
      ctx.fillRect(0, 0, 640, 26);
      ctx.fillStyle = '#254c75';
      ctx.font = '600 13px -apple-system, PingFang SC, sans-serif';
      ctx.fillText('合成样例 · 人与人之间的动作核对', 12, 18);
      ctx.restore();
    }


    const persons = frameData?.persons || [];
    const pairs = frameData?.pairInteractions || [];

    for (const pair of pairs) {
      for (const vec of pair.vectors || []) {
        const x1 = offX + vec.fromX * drawW;
        const y1 = offY + vec.fromY * drawH;
        const x2 = offX + vec.toX * drawW;
        const y2 = offY + vec.toY * drawH;

        ctx.save();
        if (vec.vectorType === 'strike_intrusion') {
          drawArrow(ctx, x1, y1, x2, y2, '#ff3b30', 3.5);
        } else if (vec.vectorType === 'torso_clash') {
          ctx.strokeStyle = '#ff9500';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (vec.vectorType === 'hug_embrace') {
          ctx.strokeStyle = '#22c55e';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else if (vec.vectorType === 'dance_sync') {
          ctx.strokeStyle = '#14b8a6';
          ctx.lineWidth = 2.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.85)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }

        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5 - 9;
        ctx.setLineDash([]);
        ctx.font = 'bold 11px -apple-system, PingFang SC, sans-serif';
        const tw = ctx.measureText(vec.label).width;
        ctx.fillStyle = vec.vectorType === 'strike_intrusion' || vec.vectorType === 'torso_clash'
          ? 'rgba(185, 28, 28, 0.88)'
          : 'rgba(15, 23, 42, 0.80)';
        ctx.fillRect(mx - tw / 2 - 5, my - 10, tw + 10, 15);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(vec.label, mx - tw / 2, my + 1);
        ctx.restore();
      }
    }

    persons.forEach((p, idx) => {
      const color = PERSON_COLORS[idx % PERSON_COLORS.length];
      const map = {};
      for (const kp of p.keypoints || []) {
        map[kp.name] = { x: offX + kp.x * drawW, y: offY + kp.y * drawH };
      }

      if (p.bbox) {
        ctx.save();
        ctx.strokeStyle = frameData.isConflictSuspected || frameData.isFrameConflict ? '#ef4444' : color;
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(
          offX + p.bbox.x * drawW,
          offY + p.bbox.y * drawH,
          p.bbox.width * drawW,
          p.bbox.height * drawH
        );
        ctx.restore();

        const bx = offX + p.bbox.x * drawW;
        const by = Math.max(28, offY + p.bbox.y * drawH - 18);
        ctx.save();
        ctx.font = 'bold 11px -apple-system, sans-serif';
        const tag = `${workLabel(p.personId)}`;
        const tw = ctx.measureText(tag).width;
        ctx.fillStyle = 'rgba(12, 25, 45, 0.84)';
        ctx.fillRect(bx, by, tw + 10, 17);
        ctx.fillStyle = color;
        ctx.fillText(tag, bx + 5, by + 12);
        ctx.restore();
      }

      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.6;
      for (const [a, b] of SKELETON_EDGES) {
        if (map[a] && map[b]) {
          ctx.beginPath();
          ctx.moveTo(map[a].x, map[a].y);
          ctx.lineTo(map[b].x, map[b].y);
          ctx.stroke();
        }
      }
      for (const kp of p.keypoints || []) {
        const pt = map[kp.name];
        ctx.fillStyle = (kp.name === 'left_wrist' || kp.name === 'right_wrist') ? '#facc15' : '#ffffff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      ctx.restore();
    });

    if (headerTag) {
      ctx.save();
      ctx.font = 'bold 12px -apple-system, PingFang SC, sans-serif';
      const tw = ctx.measureText(headerTag).width;
      const isHigh = Boolean(frameData?.isConflictSuspected || frameData?.isFrameConflict);
      ctx.fillStyle = isHigh ? 'rgba(199, 50, 43, 0.92)' : 'rgba(21, 122, 76, 0.90)';
      ctx.fillRect(cw - tw - 22, 32, tw + 14, 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(headerTag, cw - tw - 15, 47);
      ctx.restore();
    }
  } catch {
    if (canvas.drawing !== drawing) return;
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('无法加载图像', 20, 40);
  }
}

// ============================================================================
// DRAWER: 右上角「样例核对」(姿态依据 / 现场换图 / 28场景核对)
// ============================================================================
function openToolsDrawer(dtab = 'vectors') {
  document.getElementById('drawer-backdrop').classList.add('open');
  const drawer = document.getElementById('tools-drawer');
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  switchDrawerTab(dtab);
}

function closeToolsDrawer() {
  document.getElementById('drawer-backdrop').classList.remove('open');
  const drawer = document.getElementById('tools-drawer');
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
}

function switchDrawerTab(dtab) {
  document.querySelectorAll('.drawer-tab').forEach(b => b.classList.toggle('active', b.dataset.dtab === dtab));
  document.querySelectorAll('.drawer-panel').forEach(p => p.classList.toggle('active', p.id === `dpanel-${dtab}`));
  if (dtab === 'live' && !state.liveLastResult && state.manifest?.samples?.length) {
    runLiveAnalyze({ samplePath: state.manifest.samples[0].relativePath });
  }
  if (dtab === 'benchmark' && !state.benchmark) {
    runBenchmark(false);
  }
}

function syncVectorInspector(label, frameData) {
  state.activeVectorTarget = { label, frameData };
  const badge = document.getElementById('vec-frame-badge');
  const grid = document.getElementById('vec-metrics-grid');
  const reasonBox = document.getElementById('vec-reason-box');
  if (!badge || !grid || !reasonBox || !frameData) return;

  const isHigh = Boolean(frameData.isFrameConflict ?? frameData.isConflictSuspected);
  badge.className = `status-chip ${isHigh ? 'conflict' : 'ok'}`;
  badge.textContent = `${workLabel(label)} · ${frameData.conflictScore ?? 0} 分`;

  const sum = frameData.summaryMetrics || {};
  grid.innerHTML = `
    <div class="meta-item"><span>帧冲突风险分</span><strong>${frameData.conflictScore ?? 0} 分</strong></div>
    <div class="meta-item"><span>双人中心间距</span><strong>${sum.minTorsoDistNorm ?? '-'} 躯干长</strong></div>
    <div class="meta-item"><span>手腕突刺侵占</span><strong>${sum.maxWristIntrusion ?? 0}</strong></div>
    <div class="meta-item"><span>挥臂不对称对抗</span><strong>${sum.maxArmAggression ?? 0}</strong></div>
    <div class="meta-item"><span>帧间位移突变</span><strong>${frameData.motion?.suddenDisplacementScore ?? 0}</strong></div>
    <div class="meta-item"><span>拥抱对称排除分</span><strong>${sum.maxHugSymmetry ?? 0}</strong></div>
    <div class="meta-item"><span>舞蹈同步排除分</span><strong>${sum.maxPoseSync ?? 0}%</strong></div>
    <div class="meta-item"><span>街头表演秩序分</span><strong>${sum.maxSpectatorOrder ?? 0}</strong></div>
  `;
  reasonBox.innerHTML = `<strong>检视帧：${escapeHtml(workLabel(label))}</strong> · 人数：${frameData.personCount ?? '-'} 人<br/>${escapeHtml(frameData.note || frameData.reason || '已过滤全部面部点，仅保留 14 躯干四肢关节点计算交互矢量。')}`;
}

// ============================================================================
// VIEW 1: 事件复核
// ============================================================================
function buildDistractorSummary(curFrame, alert) {
  const sum = curFrame?.summaryMetrics || alert?.summaryMetrics || {};
  const list = [['拥抱对称',sum.maxHugSymmetry],['姿态同步',sum.maxPoseSync],['围观秩序',sum.maxSpectatorOrder]]
    .filter(([,value]) => Number.isFinite(value)).sort((a,b) => b[1]-a[1]);
  return list.length ? `先核对${list[0][0]}特征（${list[0][1]} 分）` : '缺少动作指标，请对照前后帧';
}

const actualSlots = frames => frames.flatMap((f,i) => f.imageUrl && !f.placeholder ? [i] : []);
function explainAlert(alert, message) {
  if (/身份|姓名|人脸|住址|车牌/.test(message)) return '不核验身份，只对照匿名动作和时间。';
  if (/派遣|派单|处理掉|确认|结案|出警|删除|撤销/.test(message)) return '复核状态未改。请先核对抓拍，再由值班员在本条记录上操作。';
  const frames = alert.contextFrames || [];
  const indices=actualSlots(frames);
  const chosen=frames[state.alertSelectedSlot[alert.id] ?? 5];
  const summary=alert.reviewEvidence;
  if (/误报|干扰|拥抱|表演|打闹|舞/.test(message)) return buildDistractorSummary(chosen,alert)+'。对照前后姿态、间距和同步节奏，单帧不能判定冲突。';
  if (indices.length<2) return '只有单张抓拍，缺少前后动作，无法核实是否持续。请人工复核。';
  const peak=indices.reduce((a,i)=>frames[i].conflictScore>frames[a].conflictScore?i:a);
  const values=summary ? `全段 ${summary.totalFrames} 帧，最长连续 ${summary.longestRun} 帧达到当时的 ${alert.observedThreshold} 分门槛。` : '';
  return `可核对 ${indices.length} 张抓拍。${values}回放中${frames[peak].roleLabel}分值最高，${frames[peak].conflictScore} 分。请与相邻动作对照。`;
}

function stopAlertPlay(alertId) {
  if (state.alertPlayTimers[alertId]) {
    clearInterval(state.alertPlayTimers[alertId]);
    delete state.alertPlayTimers[alertId];
  }
}

function stopAllAlertPlays() {
  for (const id of Object.keys(state.alertPlayTimers)) {
    stopAlertPlay(id);
  }
}

async function loadAlerts() {
  const data = await api('./api/alerts');
  state.alerts = data.alerts || [];
  if (data.revision) state.revision = data.revision;
  updateAlertKpis(data.stats);
  renderAlertCards();
}

function updateAlertKpis(stats) {
  document.getElementById('kpi-pending').textContent = stats.pending ?? 0;
  document.getElementById('kpi-mediate').textContent = stats.confirmedMediate ?? 0;
  document.getElementById('kpi-fp').textContent = stats.markedFalsePositive ?? 0;
  document.getElementById('pending-badge').textContent = stats.pending ?? 0;
  const sub = document.getElementById('kpi-patrol-sub');
  if (sub) {
    sub.textContent = `在途 ${stats.dispatchedActive ?? 0} 单 · 已稳控 ${stats.patrolControlled ?? 0} 单`;
  }
}

function renderAlertCards() {
  const listEl = document.getElementById('alert-list');
  if (!state.alerts.length) {
    listEl.innerHTML = `<div class="card muted-text">当前暂无待快核冲突提示。可切换至「6组点位防误报对比」或打开右上角「样例核对」写入一条提示。</div>`;
    return;
  }

  const activeAlert = state.alerts[0];
  if (activeAlert) {
    const s0 = state.alertSelectedSlot[activeAlert.id] ?? 5;
    const f0 = activeAlert.contextFrames?.[s0] || activeAlert.contextFrames?.[5];
    if (f0) syncVectorInspector(`${activeAlert.cameraLocation} · ${f0.roleLabel}`, f0);
  }

  listEl.innerHTML = state.alerts.map((a) => {
    const slot = state.alertSelectedSlot[a.id] ?? 5;
    const frames = a.contextFrames || [];
    const curFrame = frames[slot] || frames[5] || frames[0] || {};
    const slots = actualSlots(frames);
    const single = slots.length <= 1;
    const available = `前 ${slots.filter(i=>i<5).length} 张 + 触发帧 + 后 ${slots.filter(i=>i>5).length} 张`;
    const closed = ['dismissed','marked_false_positive'].includes(a.reviewState)
      || ['arrived_controlled','false_alarm_performance'].includes(a.dispatchState);
    const reviewedCls = a.reviewState !== 'pending_review' ? 'reviewed' : '';
    const isPlaying = Boolean(state.alertPlayTimers[a.id]);
    const dispatchState = a.dispatchState || 'none';
    const dispatchLabel = a.dispatchLabel || '未派单';

    const thumbsHtml = frames.map((f, idx) => !slots.includes(idx) ? '<div class="muted-text">缺帧</div>' : `
      <div class="film-thumb ${f.role === 'trigger' ? 'role-trigger' : ''} ${idx === slot ? 'active' : ''}"
           data-alert-id="${escapeHtml(a.id)}" data-slot="${idx}">
        <img src="${escapeHtml(plateSrc(f.imageUrl, f))}" alt="${escapeHtml(workLabel(f.offsetLabel))}" loading="lazy" />
        <div class="ft-tag">${f.role === 'trigger' ? '触发帧' : escapeHtml(workLabel(f.offsetLabel))}</div>
        <div class="ft-score ${f.isFrameConflict ? 'high' : ''}">${f.conflictScore}分</div>
      </div>
    `).join('');

    const patrolBoxCls = dispatchState === 'reinforcement_requested'
      ? 'is-urgent'
      : (a.patrolReport ? 'has-report' : '');

    const patrolText = a.patrolReport
      ? `<strong>街面一线最新回传（${escapeHtml(a.patrolReport.reportedAtDisplay)} · ${escapeHtml(a.patrolReport.unit)}）：</strong><span class="status-chip ${escapeHtml(dispatchState)}">${escapeHtml(a.patrolReport.label)}</span> ${escapeHtml(a.patrolReport.note || '')}`
      : (dispatchState === 'dispatched'
          ? `<strong>街面快反派单中（${escapeHtml(a.dispatchedAtDisplay)} → ${escapeHtml(a.dispatchedUnit || '街面快反组-01')}）：</strong>可在巡逻端查看派单画面端，等待一线现场回传。`
          : `<strong>街面快反状态：</strong>${closed?'已复核，无待派任务。':'待指挥席核对画面与点位后决定是否派发。'}`);

    const board10Html = a.board10Push
      ? `<span class="muted-text" style="margin-left:6px;">[#10看板：${a.board10Push.pushed ? '已收摘要' : '本单已留存，看板未回执'}]</span>`
      : '';

    const historyHtml = (a.reviewHistory || []).length
      ? `<div class="review-log">核查留痕：${a.reviewHistory.map(h => `[${h.reviewedAtDisplay}] ${h.label}${h.operatorNote ? `（${escapeHtml(h.operatorNote)}）` : ''}`).join(' → ')}</div>`
      : '';

    return `
      <article class="alert-card ${reviewedCls}" data-card-id="${escapeHtml(a.id)}">
        <div class="alert-card-head">
          <div>
            <div class="alert-title-line">
              <span class="status-chip ${escapeHtml(a.reviewState)}">${escapeHtml(a.reviewState==='pending_review'?a.advisoryStatus:a.reviewLabel)}</span>
              <span class="status-chip ${escapeHtml(dispatchState)}">${escapeHtml(dispatchLabel)}</span>
              <h3>${escapeHtml(workLabel(a.cameraLocation))}</h3>
              <span class="muted-text">${escapeHtml(workLabel(a.id))}</span>
            </div>
            <div class="muted-text" style="margin-top:4px;">
              触发时间：<strong>${escapeHtml(workLabel(a.timestampDisplay))}</strong> ·
              涉及匿名人数：<strong>${a.personCount || (a.participantIds || []).length} 人</strong>（不识别身份） ·
              抓拍：<strong>${single?'仅 1 张，缺少前后帧':available}</strong>
            </div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:19px;font-weight:700;color:var(--danger);">风险分 ${a.conflictScore}</div>
          </div>
        </div>

        <div class="alert-body-grid">
          <div>
            <div class="canvas-stage">
              <canvas id="alert-canvas-${escapeHtml(a.id)}" width="640" height="420"></canvas>
            </div>
            <div class="stage-toolbar">
              <button ${single?'hidden disabled':''} class="btn primary sm" data-play-alert="${escapeHtml(a.id)}" type="button">
                ${matchMedia('(prefers-reduced-motion: reduce)').matches?'查看下一帧':isPlaying?'暂停回放':'连续回放 '+slots.length+' 帧'}
              </button>
              <button class="btn sm" data-inspect-vec="${escapeHtml(a.id)}" type="button">查看姿态依据</button>
            </div>
          </div>

          <div>
            <div class="meta-grid">
              <div class="meta-item"><span>当前检视帧</span><strong>${escapeHtml(workLabel(curFrame.roleLabel || '触发关键帧'))}</strong></div>
              <div class="meta-item"><span>当前帧风险分</span><strong style="color:${curFrame.isFrameConflict ? 'var(--danger)' : 'var(--ok)'};">${curFrame.conflictScore ?? a.conflictScore} 分</strong></div>
              <div class="meta-item"><span>涉及匿名人数</span><strong>${curFrame.personCount ?? a.personCount ?? 2} 人</strong></div>
              <div class="meta-item"><span>防误报排除核验</span><strong style="color:var(--ok);">${escapeHtml(buildDistractorSummary(curFrame, a))}</strong></div>
            </div>

            <div class="reason-box">
              <strong>${single?'单张画面':'画面依据'}</strong>　${single?'没有连续抓拍，无法核实动作的前因后果。':escapeHtml(workLabel(curFrame.note || a.reason))}<br/>
              <span class="muted-text">${escapeHtml(workLabel(a.reason))}</span>
            </div>

            <div class="patrol-status-box ${patrolBoxCls}">
              ${patrolText} ${board10Html}
            </div>

            <div class="review-box">
              <div style="font-size:12px;font-weight:700;color:var(--navy);">指挥席快核派单与 #10 看板联动：</div>
              <div class="review-controls">
                <select class="unit-select" id="unit-${escapeHtml(a.id)}">
                  <option value="街面快反组-01">街面快反组-01</option>
                  <option value="江汉路巡逻队-02">江汉路巡逻队-02</option>
                  <option value="黎黄陂路岗亭-03">黎黄陂路岗亭-03</option>
                </select>
                <input class="review-note-input" id="note-${escapeHtml(a.id)}" placeholder="派单/核查备注（如：请到场核查互动情况，速到场劝开）" />
              </div>
              <div class="review-controls" style="margin-top:8px;">
                <button class="btn danger sm" ${a.reviewState!=='pending_review'?'disabled':''} data-dispatch-id="${escapeHtml(a.id)}"  type="button">✓ 确认冲突 · 派发街面快反</button>
                <button class="btn ok sm" ${closed?'disabled':''} data-review-id="${escapeHtml(a.id)}"  data-action="marked_false_positive" type="button">✕ 排除打闹/表演误报</button>
                <button class="btn sm" ${closed?'disabled':''} data-review-id="${escapeHtml(a.id)}"  data-action="dismissed" type="button">解除提示</button>
                <button class="btn sm" data-push10-id="${escapeHtml(a.id)}" type="button">送统一看板</button>
              </div>
              ${historyHtml}
            </div>
          </div>
        </div>

        <div class="filmstrip-section" ${single?'hidden':''}>
          <div class="filmstrip-header">
            <strong>${available}（共 ${slots.length} 帧）</strong>
            <span class="muted-text">点击任意缩略帧对比前后动作</span>
          </div>
          <div class="filmstrip-grid">${thumbsHtml}</div>
        </div>
      </article>
    `;
  }).join('');

  for (const a of state.alerts) {
    const slot = state.alertSelectedSlot[a.id] ?? 5;
    const frames = a.contextFrames || [];
    const curFrame = frames[slot] || frames[5] || frames[0];
    const note = document.getElementById(`note-${a.id}`);
    if (note) note.saigAnswer = message => explainAlert(a,message);
    const canvas = document.getElementById(`alert-canvas-${a.id}`);
    if (canvas && curFrame) {
      drawConflictOverlay(
        canvas,
        curFrame.imageUrl,
        curFrame,
        `${workLabel(curFrame.roleLabel)} · ${curFrame.conflictScore}分`
      );
    }
  }

  listEl.querySelectorAll('.film-thumb').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.alertId;
      stopAlertPlay(id);
      const slot = Number(el.dataset.slot);
      state.alertSelectedSlot[id] = slot;
      const alertObj = state.alerts.find(x => x.id === id);
      const frame = alertObj?.contextFrames?.[slot];
      if (alertObj && frame) {
        syncVectorInspector(`${alertObj.cameraLocation} · ${frame.roleLabel}`, frame);
      }
      renderAlertCards();
    });
  });

  listEl.querySelectorAll('[data-play-alert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.playAlert;
      if (state.alertPlayTimers[id]) {
        stopAlertPlay(id);
        renderAlertCards();
        return;
      }
      stopAllAlertPlays();
      const slots=actualSlots(state.alerts.find(x=>x.id===id)?.contextFrames||[]);
      if (slots.length < 2) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        state.alertSelectedSlot[id] = slots[(slots.indexOf(state.alertSelectedSlot[id] ?? 5)+1)%slots.length];
        renderAlertCards();
        return;
      }
      state.alertSelectedSlot[id] = slots[0];
      renderAlertCards();
      state.alertPlayTimers[id] = setInterval(() => {
        const alertObj = state.alerts.find(x => x.id === id);
        if (!alertObj || !alertObj.contextFrames?.length) {
          stopAlertPlay(id);
          return;
        }
        const cur = state.alertSelectedSlot[id] ?? 0;
        if (cur >= slots.at(-1)) {
          state.alertSelectedSlot[id] = 5;
          stopAlertPlay(id);
        } else {
          state.alertSelectedSlot[id] = slots[slots.indexOf(cur)+1];
        }
        renderAlertCards();
      }, 550);
    });
  });

  listEl.querySelectorAll('[data-inspect-vec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.inspectVec;
      const alertObj = state.alerts.find(x => x.id === id);
      const slot = state.alertSelectedSlot[id] ?? 5;
      const frame = alertObj?.contextFrames?.[slot] || alertObj?.contextFrames?.[5];
      if (alertObj && frame) {
        syncVectorInspector(`${alertObj.cameraLocation} · ${frame.roleLabel}`, frame);
      }
      openToolsDrawer('vectors');
    });
  });

  listEl.querySelectorAll('[data-dispatch-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.dispatchId;
      if(!confirm('已核对画面与接单班组，确认派发现场核查？'))return;
      const note = document.getElementById(`note-${id}`)?.value.trim() || '';
      const unit = document.getElementById(`unit-${id}`)?.value || '街面快反组-01';
      btn.disabled=true;
      try {
      await api(`./api/alerts/${id}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit, note, pushToBoard10: true })
      });
      await loadAlerts();
      } catch {window.alert('未能确认操作结果，请刷新核对进度。');}
      finally {btn.disabled=false;}
    });
  });

  listEl.querySelectorAll('[data-review-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.reviewId;
      const action = btn.dataset.action;
      const note = document.getElementById(`note-${id}`)?.value.trim() || '';
      btn.disabled=true;
      try {
      await api(`./api/alerts/${id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, note })
      });
      await loadAlerts();
      } catch {window.alert('未能确认操作结果，请刷新核对进度。');}
      finally {btn.disabled=false;}
    });
  });

  listEl.querySelectorAll('[data-push10-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.push10Id;
      btn.disabled=true;
      try {
      await api(`./api/alerts/${id}/push-board10`, { method: 'POST' });
      await loadAlerts();
      } catch {window.alert('未能确认操作结果，请刷新核对进度。');}
      finally {btn.disabled=false;}
    });
  });
}

// ============================================================================
// VIEW 2: 6组点位 11帧时序防误报对比
// ============================================================================
function renderSequenceSidebar() {
  const conflictBox = document.getElementById('sequence-list-conflict');
  const distBox = document.getElementById('sequence-list-distractor');

  const renderItem = (seq) => `
    <div class="seq-item ${state.activeSeqId === seq.id ? 'active' : ''}" data-seq-id="${escapeHtml(seq.id)}">
      <div class="seq-item-title">${escapeHtml(seq.name)}</div>
      <div class="seq-item-meta">
        <span>${escapeHtml(workLabel(seq.cameraLocation))}</span>
        <span>${seq.frameCount} 帧 · ${seq.expectedConflict ? '冲突升级' : '防误报对照'}</span>
      </div>
    </div>
  `;

  conflictBox.innerHTML = state.sequences.filter(s => s.expectedConflict).map(renderItem).join('');
  distBox.innerHTML = state.sequences.filter(s => !s.expectedConflict).map(renderItem).join('');

  document.querySelectorAll('.seq-item').forEach((el) => {
    el.addEventListener('click', () => selectSequence(el.dataset.seqId));
  });
}

async function selectSequence(seqId) {
  const seqMeta = state.sequences.find(s => s.id === seqId);
  if (!seqMeta) return;
  stopSeqPlay();
  const request = state.selection = Symbol();
  state.activeSeqId = seqId;
  renderSequenceSidebar();

  document.getElementById('seq-active-title').textContent = seqMeta?.name || seqId;
  document.getElementById('seq-active-desc').textContent = seqMeta?.description || '';

  let evalRes = state.seqCache[seqId];
  if (!evalRes) {
    // 切换点位时立即撤下上一段的画面和判断，不能把旧结论推送到新点位。
    for (const id of ['btn-seq-play','btn-seq-emit']) document.getElementById(id).disabled = true;
    for (const id of ['seq-motion-badge','seq-filmstrip','seq-summary-box']) document.getElementById(id).replaceChildren();
    drawConflictOverlay(document.getElementById('seq-canvas'), null);
    reviewMetrics(null);
    const badge = document.getElementById('seq-frame-badge');
    badge.className = 'status-chip pending_review';
    badge.textContent = '正在读取动作序列…';
    try {
      evalRes = await api(`./api/sequences/${seqId}/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emitAlert: false })
      });
      if (state.selection !== request) return;
      state.seqCache[seqId] = evalRes;
    } catch {
      if (state.selection !== request) return;
      badge.textContent = '暂未取得本段画面。';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn sm';
      retry.textContent = '重试';
      retry.onclick = () => selectSequence(seqId);
      document.getElementById('seq-motion-badge').append(retry);
      return;
    }
  }
  state.activeSeqSlot = evalRes.contextFrames.findIndex(f => f.role === 'trigger' && !f.placeholder);
  if (state.activeSeqSlot < 0) state.activeSeqSlot = evalRes.focus[0]?.slot ?? 0;
  renderActiveSequenceView(evalRes);
}

function renderActiveSequenceView(evalRes) {
  const frames = evalRes.contextFrames || [];
  const slots = actualSlots(frames);
  if (!slots.includes(state.activeSeqSlot)) state.activeSeqSlot = slots[0];
  const cur = frames[state.activeSeqSlot];
  const canvas = document.getElementById('seq-canvas');

  if (cur) {
    drawConflictOverlay(
      canvas,
      cur.imageUrl,
      cur,
      `${cur.roleLabel} · ${cur.sceneLabel} (${cur.conflictScore}分)`
    );
    syncVectorInspector(`${evalRes.sequenceName} · ${cur.roleLabel}`, cur);
  }

  const badge = document.getElementById('seq-frame-badge');
  badge.className = `status-chip ${evalRes.conflictTriggered ? 'conflict' : 'ok'}`;
  badge.textContent = evalRes.conflictTriggered
    ? `待人工复核 · 前 ${evalRes.preFrameCount} 张 / 后 ${evalRes.postFrameCount} 张`
    : `未触发 · ${evalRes.sequenceLabel}`;
  document.getElementById('btn-seq-play').disabled = !slots.length;
  if (!state.seqPlayTimer) document.getElementById('btn-seq-play').textContent=`回放 ${slots.length} 帧`;

  document.getElementById('seq-motion-badge').textContent =
    `当前帧：${cur?.roleLabel || '-'} | 人数：${cur?.personCount ?? 0} 人`;

  const emitBtn = document.getElementById('btn-seq-emit');
  emitBtn.disabled = !evalRes.conflictTriggered;

  const strip = document.getElementById('seq-filmstrip');
  strip.innerHTML = frames.map((f, idx) => f.placeholder ? '<div class="muted-text">缺帧</div>' : `
    <div class="film-thumb ${f.role === 'trigger' ? 'role-trigger' : ''} ${idx === state.activeSeqSlot ? 'active' : ''}" data-slot="${idx}">
      <img src="${escapeHtml(plateSrc(f.imageUrl, f))}" alt="${escapeHtml(workLabel(f.offsetLabel))}" />
      <div class="ft-tag">${f.role === 'trigger' ? (evalRes.conflictTriggered?'触发帧':'对照帧') : escapeHtml(workLabel(f.roleLabel.split('（')[0]))}</div>
      <div class="ft-score ${f.isFrameConflict ? 'high' : ''}">${f.conflictScore}分</div>
    </div>
  `).join('');

  strip.querySelectorAll('.film-thumb').forEach((el) => {
    el.addEventListener('click', () => {
      stopSeqPlay();
      state.activeSeqSlot = Number(el.dataset.slot);
      renderActiveSequenceView(evalRes);
    });
  });

  reviewMetrics(evalRes.review);
  const summary = document.getElementById('seq-summary-box');
  const g = evalRes.review;
  summary.innerHTML = `<strong>${escapeHtml(workLabel(cur?.roleLabel||''))} · ${cur?.conflictScore ?? '—'} 分</strong>
    <br>本段 ${g.totalFrames} 帧，门槛 ${g.threshold} 分。实际可回放 ${slots.length} 张，下面可直接对照。<br>
    ${evalRes.focus.map(f=>`<button class="btn sm" style="margin:6px 6px 0 0" type="button" data-focus-slot="${f.slot}" aria-pressed="${f.slot===state.activeSeqSlot}">${escapeHtml(f.label)} · ${f.score} 分</button>`).join('')}`;
  summary.onclick = e => {
    const btn=e.target.closest('[data-focus-slot]');
    if(!btn)return;
    stopSeqPlay();
    state.activeSeqSlot=Number(btn.dataset.focusSlot);
    renderActiveSequenceView(evalRes);
    summary.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  };
}

function stopSeqPlay() {
  if (state.seqPlayTimer) {
    clearInterval(state.seqPlayTimer);
    state.seqPlayTimer = null;
    document.getElementById('btn-seq-play').textContent = '回放序列';
  }
}

function toggleSeqPlay() {
  if (state.seqPlayTimer) {
    stopSeqPlay();
    return;
  }
  const evalRes = state.seqCache[state.activeSeqId];
  if (!evalRes) return;
  const slots=actualSlots(evalRes.contextFrames);
  if (!slots.length) return;
  state.activeSeqSlot = slots[0];
  renderActiveSequenceView(evalRes);
  document.getElementById('btn-seq-play').textContent = '暂停回放';
  state.seqPlayTimer = setInterval(() => {
    state.activeSeqSlot = slots[(slots.indexOf(state.activeSeqSlot)+1)%slots.length];
    renderActiveSequenceView(evalRes);
  }, 650);
}

// ============================================================================
// DRAWER SUB-PANEL: 样例测试
// ============================================================================
function renderQuickSamples() {
  const box = document.getElementById('quick-sample-buttons');
  const picks = [
    'conflict_01_punch_sidewalk',
    'conflict_03_brawl_three',
    'conflict_04_high_kick_strike',
    'normal_01_hug_reunion',
    'normal_05_playful_highfive',
    'normal_09_dance_square_three',
    'normal_13_perf_guitar_crowd'
  ];
  const samples = (state.manifest?.samples || []).filter(s => picks.includes(s.id));
  box.innerHTML = samples.map(s => `
    <button class="btn sm" data-quick-path="${escapeHtml(s.relativePath)}" type="button">
      ${s.expectedConflict ? '【冲突】' : '【防误报】'}${escapeHtml(s.title)}
    </button>
  `).join('');

  box.querySelectorAll('[data-quick-path]').forEach((btn) => {
    btn.addEventListener('click', () => {
      runLiveAnalyze({ samplePath: btn.dataset.quickPath });
    });
  });
}

async function runLiveAnalyze(payload, emitAlert = false) {
  state.livePayload = payload;
  document.getElementById('btn-live-analyze').disabled = false;
  const cameraLocation = document.getElementById('live-camera-select').value;

  const res = await api('./api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      cameraLocation,
      emitAlert
    })
  });
  state.liveLastResult = res;

  if (res.frames) {
    document.getElementById('btn-live-emit-alert').disabled = true;
    const chip = document.getElementById('live-result-chip');
    chip.className = 'status-chip ' + (res.conflictTriggered ? 'conflict' : 'ok');
    chip.textContent = res.advisoryStatus + ' · 共 ' + res.frameCount + ' 张';
    const strip = document.getElementById('live-score-bars');
    const metrics = document.getElementById('live-metrics');
    strip.replaceChildren();
    const focus = res.frames.reduce((best, frame) => frame.temporalConflictScore > best.temporalConflictScore ? frame : best);
    function select(frame) {
      const data = {...frame, conflictScore:frame.temporalConflictScore, isConflictSuspected:frame.isFrameConflict, threshold:res.conflictThreshold};
      for (const button of strip.children) {
        const current = button.dataset.t === String(frame.tSec);
        button.classList.toggle('primary', current);
        button.setAttribute('aria-pressed', String(current));
      }
      drawConflictOverlay(document.getElementById('live-canvas'), frame.imageUrl, data, '第 ' + (res.frames.indexOf(frame)+1) + ' 张 · ' + data.conflictScore + ' 分');
      syncVectorInspector('连续抓拍 · ' + frame.tSec + ' 秒', data);
      metrics.innerHTML = [['时序最高分', res.maxConflictScore], ['连续越线', res.review.longestRun + ' 张'],
        ['当前画面人数', frame.personCount], ['当前时序分', data.conflictScore]]
        .map(([name, value])=>'<div class="meta-item"><span>'+name+'</span><strong>'+escapeHtml(value)+'</strong></div>').join('');
      document.getElementById('live-reason-box').textContent = frame.reason + ' ' + res.advisoryDisclaimer;
    }
    for (const frame of res.frames) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn sm';
      button.style.margin = '2px';
      button.dataset.t = frame.tSec;
      button.textContent = frame.tSec + ' 秒 · ' + frame.temporalConflictScore + ' 分';
      button.addEventListener('click', () => select(frame));
      strip.append(button);
    }
    select(focus);
    return;
  }
  const a = res.analysis;
  const chip = document.getElementById('live-result-chip');
  chip.className = `status-chip ${a.isConflictSuspected ? 'conflict' : 'ok'}`;
  chip.textContent = a.isConflictSuspected
    ? `冲突提示 · 待人工复核（${a.conflictScore} 分）`
    : `${a.sceneLabel}（${a.conflictScore} 分）`;

  document.getElementById('btn-live-emit-alert').disabled = !a.isConflictSuspected;

  await drawConflictOverlay(
    document.getElementById('live-canvas'),
    res.snapshotUrl,
    a,
    `${a.sceneLabel} · ${a.conflictScore}分`
  );

  syncVectorInspector(`现场测试 · ${res.cameraLocation}`, a);

  const sum = a.summaryMetrics || {};
  const bars = [
    { label: `互动风险分（门槛 ${a.threshold} 分）`, val: a.conflictScore, cls: a.isConflictSuspected ? 'danger' : 'ok' },
    { label: '手腕突刺侵占度', val: sum.maxWristIntrusion ?? 0, cls: (sum.maxWristIntrusion ?? 0) >= 50 ? 'danger' : '' },
    { label: '双臂挥舞不对称对抗', val: sum.maxArmAggression ?? 0, cls: (sum.maxArmAggression ?? 0) >= 60 ? 'danger' : '' },
    { label: '拥抱对称合围排除分', val: sum.maxHugSymmetry ?? 0, cls: 'ok' },
    { label: '街舞/广场舞同步排除分', val: sum.maxPoseSync ?? 0, cls: 'ok' },
    { label: '街头表演/围观秩序分', val: sum.maxSpectatorOrder ?? 0, cls: 'ok' }
  ];

  document.getElementById('live-score-bars').innerHTML = bars.map(b => `
    <div class="score-bar-item">
      <div class="score-bar-head"><span>${b.label}</span><span>${b.val}</span></div>
      <div class="score-track"><div class="score-fill ${b.cls}" style="width:${Math.min(100, Math.max(0, b.val))}%"></div></div>
    </div>
  `).join('');

  document.getElementById('live-metrics').innerHTML = `
    <div class="meta-item"><span>检测匿名人数</span><strong>${a.personCount} 人（仅14躯干四肢点）</strong></div>
    <div class="meta-item"><span>最小双人中心距</span><strong>${sum.minTorsoDistNorm ?? '-'} 躯干长</strong></div>
    <div class="meta-item"><span>碰撞接触重叠度</span><strong>${sum.maxCollisionOverlap ?? 0}</strong></div>
    <div class="meta-item"><span>人脸识别接口</span><strong style="color:var(--ok);">禁用（0 命中）</strong></div>
  `;

  document.getElementById('live-reason-box').innerHTML = `
    <strong>研判结论（${escapeHtml(a.advisoryStatus)}）：</strong>${escapeHtml(workLabel(a.reason))}
    ${res.emittedAlert ? `<br/><strong style="color:var(--danger);">✓ 已写入「事件复核」（事件号 ${escapeHtml(workLabel(res.emittedAlert.id))}）</strong>` : ''}
  `;

  if (res.emittedAlert) {
    await loadAlerts();
  }
}

async function handleFileUpload(selection) {
  const files = Array.from(selection || []).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}));
  const box = document.getElementById('dropzone');
  if (!files.length || box.hidden || box.inert || box.dataset.busy) return;
  const chip = document.getElementById('live-result-chip');
  const input = document.getElementById('capture-step');
  const interval = input.valueAsNumber;
  if (files.length > 60 || (files.length > 1 && (!interval || !input.validity.valid))) {
    chip.textContent = '至多 60 张，连拍间隔限 0.01 至 3 秒';
    return;
  }
  box.dataset.busy = '1';
  const analyze = document.getElementById('btn-live-analyze');
  const emit = document.getElementById('btn-live-emit-alert');
  analyze.disabled = emit.disabled = true;
  state.livePayload = null;
  chip.className = 'status-chip';
  const previousFrames = [];
  try {
    for (const [i,file] of files.entries()) {
      chip.textContent = '本机核对 ' + (i+1) + ' / ' + files.length;
      const imageBase64 = await new Promise((resolve,reject)=>{
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(Error('图片读取失败'));
        reader.readAsDataURL(file);
      });
      const payload = {imageBase64, filename:file.name};
      const tSec = Number((i * interval).toFixed(2));
      if (i < files.length - 1) {
        const res = await api('./api/analyze', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
        previousFrames.push({snapshotUrl:res.snapshotUrl, tSec});
      } else {
        await runLiveAnalyze(previousFrames.length ? {...payload, previousFrames, tSec} : payload);
      }
    }
  } catch (error) {
    state.livePayload = null;
    analyze.disabled = emit.disabled = true;
    chip.textContent = error.message || '本机核对失败，请检查图片与间隔';
  } finally {
    delete box.dataset.busy;
    document.getElementById('file-input').value = '';
  }
}

// ============================================================================
// DRAWER SUB-PANEL: 28 场景样例核对
// ============================================================================
const CAT_LABELS = {
  conflict: '激烈肢体冲突',
  hug: '朋友拥抱',
  playful: '嬉戏打闹',
  dance: '街舞/广场舞',
  performance: '街头表演',
  normal: '正常通行'
};

async function runBenchmark(force = false) {
  const data = await api('./api/benchmark', { method: force ? 'POST' : 'GET' });
  state.benchmark = data;
  const s = data.summary;

  document.getElementById('bm-recall').textContent = `${s.recallPct}%`;
  document.getElementById('bm-recall-sub').textContent = `召回 ${s.tp} / ${s.conflictSamples} 场（目标 ≥80%）`;
  document.getElementById('bm-fpr').textContent = `${s.falsePositiveRatePct}%`;
  document.getElementById('bm-fpr-sub').textContent = `误报 ${s.fp} / ${s.nonConflictSamples} 场（目标 ≤10%）`;
  document.getElementById('bm-latency').textContent = String(s.tp+s.fp+s.fn+s.tn)+' 例';
  document.getElementById('bm-engine').textContent = '仅统计本批合成画面';
  document.getElementById('bm-cm').textContent = `${s.tp}/${s.fn}/${s.fp}/${s.tn}`;
  document.getElementById('bm-acc').textContent = `${s.accuracyPct}%`;

  const pillsEl = document.getElementById('bm-category-pills');
  pillsEl.innerHTML = Object.entries(s.categoryBreakdown || {}).map(([cat, info]) => {
    const label = CAT_LABELS[cat] || cat;
    const text = cat === 'conflict'
      ? `${label}：召回 ${info.correct}/${info.total}`
      : `${label}：误报 ${info.falseAlarms}/${info.total}`;
    const ok = info.correct === info.total;
    return `<span class="cat-pill ${ok ? 'ok' : ''}">${text}</span>`;
  }).join('');

  renderBenchmarkGrid();
}

function renderBenchmarkGrid() {
  const grid = document.getElementById('sample-grid');
  const items = (state.benchmark?.items || []).filter(item => {
    if (state.benchmarkFilter === 'all') return true;
    if (state.benchmarkFilter === 'performance') {
      return item.category === 'performance' || item.category === 'normal';
    }
    return item.category === state.benchmarkFilter;
  });

  grid.innerHTML = items.map(item => `
    <div class="sample-card" data-sample-url="${escapeHtml(item.imageUrl)}">
      <img src="${escapeHtml(plateSrc(item.imageUrl, item))}" alt="${escapeHtml(item.title)}" loading="lazy" />
      <div class="sample-card-body">
        <div class="sample-card-title">${escapeHtml(item.title)}</div>
        <div class="sample-card-meta">
          <span class="status-chip ${item.predictedConflict ? 'conflict' : 'ok'}" style="font-size:10.5px;padding:1px 7px;">
            ${escapeHtml(item.sceneLabel)}
          </span>
          <span>${item.conflictScore}分</span>
        </div>
        <div class="sample-card-meta" style="margin-top:4px;">
          <span>${CAT_LABELS[item.category] || item.category} · ${item.personCount}人</span>
          <strong style="color:${item.correct ? 'var(--ok)' : 'var(--danger)'};">${item.correct ? '✓ 命中' : '✕ 偏差'}</strong>
        </div>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('.sample-card').forEach((card) => {
    card.addEventListener('click', () => {
      const rel = card.dataset.sampleUrl.replace(/^\/+/, '');
      switchDrawerTab('live');
      runLiveAnalyze({ samplePath: rel });
    });
  });
}

// ============================================================================
// NAVIGATION, QR MODAL, POLLING & INIT
// ============================================================================
function switchMainView(viewName, opts = {}) {
  document.querySelectorAll('.view-pill').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
  document.querySelectorAll('.view-panel').forEach(p => p.classList.toggle('active', p.id === `view-${viewName}`));
  if (viewName === 'sequences' && !opts.skipDefaultLoad && !state.activeSeqId && state.sequences.length) {
    selectSequence(state.sequences[0].id);
  }
}

async function openQrModal() {
  const dlg = document.getElementById('qrDlg');
  let base = new URL('./', location.href).href;
  try {
    const h = await api('./api/health');
    if (new URL('./',location.href).pathname === '/' && ['127.0.0.1','localhost'].includes(location.hostname) && h && h.lanUrl) base = h.lanUrl;
  } catch {}
  const target = new URL('patrol.html', base).href;
  const mobilePage = document.createElement('a');
    mobilePage.href = target;
    mobilePage.textContent='在本机打开街面端';
    mobilePage.target='_blank'; mobilePage.rel='noopener';
    document.getElementById('qrUrl').replaceChildren(mobilePage);
  if (window.SAIG_QR_SVG) {
    document.getElementById('qrCanvas').innerHTML = window.SAIG_QR_SVG(target, { border: 2, label: '街面快反手机端' });
  }
  dlg.showModal();
}

function startRevisionPolling() {
  setInterval(async () => {
    try {
      const h = await api('./api/health');
      if (h.revision && h.revision !== state.revision) {
        state.revision = h.revision;
        await loadAlerts();
      }
    } catch {
      // Offline resilient
    }
  }, 2000);
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('embed') === '1') {
    document.body.classList.add('is-embed');
  }

  document.querySelectorAll('.view-pill').forEach(btn => {
    btn.addEventListener('click', () => switchMainView(btn.dataset.view));
  });

  document.getElementById('btn-tools-drawer').addEventListener('click', () => openToolsDrawer('vectors'));
  document.getElementById('btn-close-drawer').addEventListener('click', closeToolsDrawer);
  document.getElementById('drawer-backdrop').addEventListener('click', closeToolsDrawer);
  document.querySelectorAll('.drawer-tab').forEach(btn => {
    btn.addEventListener('click', () => switchDrawerTab(btn.dataset.dtab));
  });

  document.getElementById('qrBtn').addEventListener('click', openQrModal);
  document.getElementById('qrClose').addEventListener('click', () => document.getElementById('qrDlg').close());

  document.getElementById('btn-save-threshold').addEventListener('click', async () => {
    const val = Number(document.getElementById('threshold-input').value);
    const input = document.getElementById('threshold-input');
    if (!input.reportValidity() || !Number.isFinite(val)) return;
    const result = await api('./api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conflictThreshold: val })
    });
    state.health.config=result.config;
    input.value=result.config.conflictThreshold;
    state.seqCache = {};
    if (state.activeSeqId) await selectSequence(state.activeSeqId);
  });

  document.getElementById('btn-refresh-alerts').addEventListener('click', loadAlerts);
  document.getElementById('btn-seq-play').addEventListener('click', toggleSeqPlay);
  document.getElementById('btn-seq-emit').addEventListener('click', async () => {
    if (!state.seqCache[state.activeSeqId]?.conflictTriggered) return;
    await api(`./api/sequences/${state.activeSeqId}/evaluate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emitAlert: true })
    });
    await loadAlerts();
    switchMainView('alerts');
  });

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('file-input');
  dropzone.addEventListener('click', (e) => { if (!e.target.closest('#capture-settings, input')) fileInput.click(); });
  fileInput.addEventListener('change', (e) => handleFileUpload(e.target.files));
  dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFileUpload(e.dataTransfer?.files);
  });

  document.getElementById('btn-live-analyze').addEventListener('click', () => {
    if (state.livePayload) runLiveAnalyze(state.livePayload, false);
  });
  document.getElementById('btn-live-emit-alert').addEventListener('click', () => {
    if (state.livePayload) runLiveAnalyze(state.livePayload, true);
  });

  document.getElementById('btn-run-benchmark').addEventListener('click', () => runBenchmark(true));
  document.querySelectorAll('#bm-filter-buttons button').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.benchmarkFilter = btn.dataset.filter;
      document.querySelectorAll('#bm-filter-buttons button').forEach(b => b.classList.toggle('primary', b === btn));
      renderBenchmarkGrid();
    });
  });

  const [health, manifest] = await Promise.all([api('./api/health'), api('./api/samples')]);
  state.health = health;
  state.revision = health.revision || 1;
  state.manifest = manifest;
  state.sequences = manifest.sequences || [];

  document.getElementById('threshold-input').value = health.config.conflictThreshold;
  document.getElementById('engine-status-text').textContent =
    '仅核对人与人之间的互动';

  renderSequenceSidebar();
  // 弱网下用户可能在清单到达前已打开动作对照，清单就绪后补上首段。
  if (document.getElementById('view-sequences').classList.contains('active') &&
      !state.activeSeqId && state.sequences.length && params.get('tab') !== 'sequences') {
    selectSequence(state.sequences[0].id);
  }
  renderQuickSamples();
  await loadAlerts();
  startRevisionPolling();

  const tab = params.get('tab');
  const seq = params.get('seq');
  const sample = params.get('sample');
  if (tab === 'sequences') {
    const valid = state.sequences.some(s => s.id === seq);
    switchMainView('sequences', { skipDefaultLoad: valid });
    if (valid) {
      await selectSequence(seq);
      const slotParam = params.get('slot');
      if (slotParam !== null && state.seqCache[seq]) {
        const sIdx = Number(slotParam);
        if (Number.isInteger(sIdx) && sIdx >= 0 && sIdx < state.seqCache[seq].contextFrames.length) {
          state.activeSeqSlot = sIdx;
          renderActiveSequenceView(state.seqCache[seq]);
        }
      }
    }
  } else if (tab === 'live') {
    openToolsDrawer('live');
    if (sample) await runLiveAnalyze({ samplePath: sample });
  } else if (tab === 'benchmark') {
    openToolsDrawer('benchmark');
    await runBenchmark(true);
  }
}

init().catch((err) => {
  document.getElementById('engine-status-text').textContent = '加载中断';
  retryLoad(document.getElementById('alert-list'));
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
  const sample=`本段 ${input.totalFrames} 帧，${input.highFrames} 帧达到 ${input.threshold} 分，最长连续 ${input.longestRun} 帧。`+
    (input.gapCount ? `有 ${input.gapCount} 处时间间断，分段核对。` : '请对照峰值及相邻帧。');
  marker.textContent = sample+' 正在补充复核建议…';
  box.append(marker);
  try {
    const res = await fetch('./api/ai/judge', {method:'POST', headers:{'Content-Type':'application/json'},
      body:payload, signal:AbortSignal.timeout(12000)});
    const advice = await res.json();
    if (!res.ok || !advice.needs_human_review || advice.auto_executed !== false || !advice.syntheticOnly) throw Error();
    if (!box.contains(marker)) return;
    const label = document.createElement('b');
    label.textContent = advice.model_source==='local-reasoning-engine'?'按本段观测核对　':'观测与 AI 建议　';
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

// 只有展示文字做本地化。原始编号、按钮数据与证据定位信息原样保留。
function workLabel(value) {
  return String(value ?? '')
    .replace(/(?:EVT|CFT)-(\d{8})-([A-Fa-f0-9]{4,})\b/g,(_,date,num)=>date.slice(2)+'·'+parseInt(num,16))
    .replace(/-?CAM(?:-[A-Z]+)?-?(\d+)/g,' · $1 号机位')
    .replace(/PERSON-(\d+)/g,'目标 $1')
    .replace(/SEQ-(?:[A-Za-z]+-)?(\d+)(?:-[A-Za-z_]+)?/g,'序列 $1')
    .replace(/T\s*=\s*0s/g,'触发时刻').replace(/T([+-])(\d+)s/g,(_,d,n)=>(d==='+'?'后':'前')+n+' 秒')
    .replace(/(\d+)\s*s\b/g,'$1 秒')
    .replace(/(\d\d:\d\d:\d\d)\.\d{3}/g,'$1');
}

function retryLoad(box) {
  const button=document.createElement('button');
  button.className='btn primary';
  button.textContent='重新加载';
  button.onclick=()=>location.reload();
  box?.replaceChildren('暂未取得复核记录，请检查连接。',button);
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
