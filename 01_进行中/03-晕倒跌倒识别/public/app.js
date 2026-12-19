window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
const SKELETON_EDGES = [
  ['neck', 'left_shoulder'], ['neck', 'right_shoulder'],
  ['left_shoulder', 'right_shoulder'],
  ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'],
  ['neck', 'root'], ['root', 'left_hip'], ['root', 'right_hip'],
  ['left_hip', 'right_hip'],
  ['left_hip', 'left_knee'], ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'], ['right_knee', 'right_ankle']
];

const state = {
  config: { durationThresholdSec: 10 },
  health: null,
  alerts: [],
  samples: [],
  sequences: [],
  benchmark: null,
  sampleFilter: 'all',
  activeSeqId: null,
  activeSeqEval: null,
  activeSeqFrameIdx: 0,
  seqPlayTimer: null,
  livePayload: null,
  liveResult: null,
  drawerOpen: false
};

async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  if (!res.ok) throw Error('未能读取当前记录');
  return res.json();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------- AI 摄影演练画面（仅品牌站注入 window.StreetPlate 时启用） ----------------
// 只替换内置合成样例/序列帧的展示层；姿态、时长与提醒仍来自原合成像素的检测结果。
// 上传、相机与 /uploads/ 快照不替换。照片与原坐标不对应，照片模式不叠骨架/框，可切回算法图层核对。
state.algoLayer = false;
const plate = () => (typeof window !== 'undefined' && window.StreetPlate) || null;
const SEQ_PLATE = {
  1: ['walk', 'down', 'near', 'fall', 'fall'],
  2: ['walk', 'down', 'crouch', 'walk'],
  3: ['walk', 'crouch', 'tie', 'crouch'],
  4: ['walk', 'down', 'sidefall', 'sidefall'],
  5: ['sit', 'sit', 'sit'],
};
function plateKeyForUrl(url) {
  const u = String(url || '');
  if (/^data:|\/uploads\//.test(u)) return null;
  let m = /samples\/sequences\/seq-(\d+)_f(\d+)_/.exec(u);
  if (m) { const row = SEQ_PLATE[+m[1]]; return row ? row[Math.min(row.length, +m[2]) - 1] : null; }
  m = /samples\/(fall|normal)_\d+_([a-z_]+)\.png/.exec(u);
  if (!m) return null;
  const n = m[2];
  if (m[1] === 'fall') return /side|curled|diagonal|bench|park/.test(n) ? 'sidefall' : 'fall';
  if (/sitting/.test(n)) return 'sit';
  if (/shoelace/.test(n)) return 'tie';
  if (/squat|crouch|bending/.test(n)) return 'crouch';
  return 'walk';
}
function plateSrc(url) {
  const key = plate() && plateKeyForUrl(url);
  return key ? plate().url(key) : url;
}
function plateBar(canvas, key, photo) {
  let bar = canvas.plateBar;
  if (!bar) {
    bar = canvas.plateBar = document.createElement('div');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin:4px 0 2px;font-size:12px;line-height:1.4;color:#475569';
    const note = document.createElement('span');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn sm';
    btn.addEventListener('click', () => {
      state.algoLayer = !state.algoLayer;
      document.querySelectorAll('canvas').forEach((cv) => { if (cv.plateArgs && cv.isConnected) drawAnnotatedCanvas(cv, ...cv.plateArgs); });
    });
    bar.append(note, btn);
    canvas.insertAdjacentElement('afterend', bar);
  }
  bar.hidden = !key;
  bar.firstChild.textContent = photo ? 'AI 摄影示意画面 · 姿态/时长指标来自合成参数，非真实监控' : '算法图层 · 合成像素与检测骨架';
  bar.lastChild.textContent = photo ? '切到算法图层核对' : '切回 AI 摄影画面';
}
function drawPlateCanvas(canvas, key, person, extraLabel, redraw) {
  const W = 640, PH = 360, BAR = 30;
  if (canvas.width !== W || canvas.height !== PH + BAR) { canvas.width = W; canvas.height = PH + BAR; }
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, PH + BAR);
  plate().draw(ctx, key, 0, 0, W, PH, redraw);
  // 判定信息放在画面下方独立信息条，不叠到照片人物上。
  const isFall = Boolean(person?.isFallSuspected);
  ctx.fillStyle = person ? (isFall ? '#b91c1c' : '#15803d') : '#334155';
  ctx.fillRect(0, PH, W, BAR);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 13px -apple-system, PingFang SC, sans-serif';
  const txt = person
    ? `${workLabel(person.personId || '目标')} · ${person.postureLabel || ''}${extraLabel ? ' · ' + extraLabel : ''} · 指标来自合成参数`
    : `画面待人工复核${extraLabel ? ' · ' + extraLabel : ''}`;
  ctx.fillText(txt, 12, PH + 20);
}

function drawAnnotatedCanvas(canvas, imageUrl, person, extraLabel = '') {
  const ctx = canvas.getContext('2d');
  const key = plate() && plateKeyForUrl(imageUrl);
  canvas.plateArgs = key ? [imageUrl, person, extraLabel] : null;
  if (plate()) plateBar(canvas, key, !!(key && !state.algoLayer));
  if (key && !state.algoLayer) {
    const token = {};
    canvas.pendingImage = token;
    drawPlateCanvas(canvas, key, person, extraLabel, () => {
      if (canvas.pendingImage === token) drawPlateCanvas(canvas, key, person, extraLabel, () => {});
    });
    return;
  }
  const img = new Image();
  canvas.pendingImage = img;
  img.onload = () => {
    if (canvas.pendingImage !== img) return;
    const targetW = 640;
    const scale = targetW / img.naturalWidth;
    const targetH = Math.round(img.naturalHeight * scale);
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    // 样例自带的机位代码带使用中文展示，文件、坐标和现场输入均不改动。
    if (img.naturalWidth === 640 && img.naturalHeight === 420 && /\/samples\//.test(img.src)) {
      ctx.save();
      ctx.translate(0, 0);
      ctx.scale(targetW / 640, targetH / 420);
      ctx.fillStyle = '#e7eff9';
      ctx.fillRect(0, 0, 640, 26);
      ctx.fillStyle = '#254c75';
      ctx.font = '600 13px -apple-system, PingFang SC, sans-serif';
      ctx.fillText('合成样例 · 姿态与持续时间核对', 12, 18);
      ctx.fillStyle = '#1d3148';
      ctx.fillRect(0, 392, 640, 28);
      ctx.fillStyle = '#ffde91';
      ctx.fillText('AI 合成模拟图 · 公开模拟版 · 仅使用合成样例 · 不识别身份', 12, 411);
      ctx.restore();
    }


    if (!person) return;

    const isFall = Boolean(person.isFallSuspected);
    const boxColor = isFall ? '#ef4444' : '#22c55e';
    const boneColor = isFall ? '#fbbf24' : '#38bdf8';

    if (person.bbox) {
      const bx = person.bbox.x * targetW;
      const by = person.bbox.y * targetH;
      const bw = person.bbox.width * targetW;
      const bh = person.bbox.height * targetH;

      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);

      const tagText = `${workLabel(person.personId || '目标')} · ${person.postureLabel || ''}${extraLabel ? ' · ' + extraLabel : ''}`;
      ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(tagText).width + 16;
      const ty = Math.max(28, by - 6);
      ctx.fillStyle = isFall ? 'rgba(198, 54, 47, 0.92)' : 'rgba(23, 120, 76, 0.92)';
      ctx.fillRect(Math.max(4, bx), ty - 22, tw, 22);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(tagText, Math.max(4, bx) + 8, ty - 6);
    }

    const kps = person.keypoints || [];
    const byName = new Map(kps.map(k => [k.name, k]));

    ctx.strokeStyle = boneColor;
    ctx.lineWidth = 2.6;
    for (const [aName, bName] of SKELETON_EDGES) {
      const a = byName.get(aName);
      const b = byName.get(bName);
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * targetW, a.y * targetH);
      ctx.lineTo(b.x * targetW, b.y * targetH);
      ctx.stroke();
    }

    for (const kp of kps) {
      ctx.beginPath();
      ctx.arc(kp.x * targetW, kp.y * targetH, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = boxColor;
      ctx.stroke();
    }

    const root = byName.get('root');
    const neck = byName.get('neck');
    if (root && neck) {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(root.x * targetW, root.y * targetH);
      ctx.lineTo(neck.x * targetW, neck.y * targetH);
      ctx.stroke();
      ctx.restore();
    }
  };
  img.src = imageUrl;
}

function switchTab(tabName) {
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });
  document.querySelectorAll('.view-panel').forEach(sec => {
    sec.classList.toggle('active', sec.id === `view-${tabName}`);
  });
}

function openTechDrawer() {
  state.drawerOpen = true;
  document.getElementById('tech-drawer').classList.add('open');
  document.getElementById('tech-drawer-backdrop').classList.add('open');
  if (!state.benchmark) {
    runBenchmark();
  }
}

function closeTechDrawer() {
  state.drawerOpen = false;
  document.getElementById('tech-drawer').classList.remove('open');
  document.getElementById('tech-drawer-backdrop').classList.remove('open');
}

async function openQrDialog() {
  const dlg = document.getElementById('qrDialog');
  const canvasBox = document.getElementById('qrCanvas');
  const urlBox = document.getElementById('qrUrl');
  let target = new URL('patrol.html', location.href).href;
  try {
    const h = await apiJson('/api/health');
    state.health = h;
    if (new URL('./',location.href).pathname === '/' && ['127.0.0.1','localhost'].includes(location.hostname) && h?.patrolLanUrl) target = h.patrolLanUrl;
  } catch {}
  const mobilePage = document.createElement('a');
    mobilePage.href = target;
    mobilePage.textContent='在本机打开街面端';
    mobilePage.target='_blank'; mobilePage.rel='noopener';
    urlBox.replaceChildren(mobilePage);
  if (typeof window.SAIG_QR_SVG === 'function') {
    canvasBox.innerHTML = window.SAIG_QR_SVG(target, { border: 2, label: '街面救助手机端' });
  } else {
    canvasBox.textContent = target;
  }
  if (typeof dlg.showModal === 'function') {
    dlg.showModal();
  }
}

async function loadHealth() {
  const data = await apiJson('/api/health');
  state.health = data;
  state.config = data.config || state.config;
  document.getElementById('threshold-input').value = state.config.durationThresholdSec;
  document.getElementById('kpi-threshold').textContent = `${state.config.durationThresholdSec} 秒`;
  document.getElementById('engine-status-text').textContent =
    `${data.dataset?.sampleCount || 0} 组样例 · 匿名姿态分析`;
}

let listRevision = 0;
async function loadAlerts() {
  const revision = ++listRevision;
  let data;
  try {
    data = await apiJson('/api/alerts');
    if (!Array.isArray(data?.alerts)) throw Error();
  } catch {
    if (revision === listRevision) retryLoad(document.getElementById('alert-list'));
    return;
  }
  if (revision !== listRevision) return;
  state.alerts = data.alerts || [];
  const st = data.stats || {};
  document.getElementById('pending-badge').textContent = st.pending ?? 0;
  document.getElementById('kpi-pending').textContent = st.pending ?? 0;
  document.getElementById('kpi-dispatch').textContent = st.dispatchedActive ?? 0;
  document.getElementById('kpi-normal').textContent = st.markedNormal ?? 0;
  renderAlerts();
}

function renderAlerts() {
  const container = document.getElementById('alert-list');
  if (!state.alerts.length) {
    container.innerHTML = `<div class="card" style="text-align:center;color:var(--text-muted);padding:32px;">当前暂无待复核救助提醒。您可在「连续倒地回放演练」或「现场图片即时复核」中触发演练。</div>`;
    return;
  }

  container.innerHTML = state.alerts.map((al) => {
    const m = al.metrics || {};
    const isSafe = al.reviewState === 'marked_normal' || al.reviewState === 'dismissed' || al.dispatchState === 'verified_safe';
    const pct = Math.min(100, Math.max(15, Math.round((Number(al.durationSec || 0) / Math.max(1, Number(al.thresholdSec || 10))) * 100)));
    const plainEvidence = al.plainSummary || `倒地持续 ${al.durationSec} 秒，请核对是否蹲坐或系鞋带`;

    const historyHtml = (al.reviewHistory || []).map(h =>
      `<div>• [${escapeHtml(h.reviewedAtDisplay || h.reviewedAt)}] <strong>${escapeHtml(h.label)}</strong>${h.operatorNote ? `（${escapeHtml(h.operatorNote)}）` : ''}</div>`
    ).join('');

    const dispatchPillHtml = al.dispatchState && al.dispatchState !== 'none'
      ? `<span class="status-chip dispatch-pill ${escapeHtml(al.dispatchState)}">${escapeHtml(al.dispatchLabel)}</span>`
      : '';

    const board10Status = al.board10Push?.status || 'not_pushed';
    const board10PillHtml = board10Status !== 'not_pushed'
      ? `<span class="status-chip board10-pill">${board10Status === 'pushed' ? '已推送 #10' : '已登记推送 #10'}</span>`
      : '';

    const patrolStripHtml = al.dispatchState && al.dispatchState !== 'none'
      ? `<div class="patrol-live-strip">
          <strong>街面救助联动：</strong>${escapeHtml(al.patrolUnit || '街面救助小组-A1')} ·
          当前状态 <strong>${escapeHtml(al.dispatchLabel)}</strong>
          ${al.fieldFeedback?.note ? ` · 现场反馈：「${escapeHtml(al.fieldFeedback.note)}」` : ''}
          ${al.fieldFeedback?.updatedAtDisplay ? ` <span style="opacity:0.75;">(${escapeHtml(al.fieldFeedback.updatedAtDisplay)})</span>` : ''}
        </div>`
      : '';

    return `
      <article class="alert-card state-${escapeHtml(al.reviewState)}" data-alert-id="${escapeHtml(al.id)}">
        <div class="snapshot-wrap">
          <canvas id="alert-cv-${escapeHtml(al.id)}" width="640" height="420"></canvas>
        </div>
        <div>
          <div class="alert-meta-top">
            <div>
              <strong style="font-size:16px;color:var(--navy);">${escapeHtml(workLabel(al.cameraLocation))}</strong>
              <span style="font-size:12px;color:var(--text-muted);margin-left:8px;">事件号 ${escapeHtml(workLabel(al.id))} · 匿名${escapeHtml(workLabel(al.personId))}</span>
            </div>
            <div class="status-pills-row">
              <span class="status-chip ${escapeHtml(al.reviewState)}">${escapeHtml(al.reviewState === 'pending_review' ? al.advisoryStatus : al.reviewLabel)}</span>
              ${dispatchPillHtml}
              ${board10PillHtml}
            </div>
          </div>

          <div class="fall-timer-bar ${isSafe ? 'is-safe' : ''}">
            <div class="fall-timer-head">
              <span>${isSafe ? '已人工核实无碍 / 解除' : `倒地持续计时：${al.durationSec} 秒`}</span>
              <span>触发门槛 ${al.thresholdSec} 秒</span>
            </div>
            <div class="fall-timer-track">
              <div class="fall-timer-fill" style="width:${pct}%"></div>
            </div>
          </div>

          <div class="plain-evidence-box">
            <strong>观测依据：</strong>${escapeHtml(workLabel(plainEvidence))}
            <div style="font-size:12px;color:#78350f;margin-top:3px;">
              ${escapeHtml(al.advisoryDisclaimer)}
            </div>
          </div>

          <div class="meta-grid">
            <div class="meta-item"><span>触发时间</span><strong>${escapeHtml(workLabel(al.timestampDisplay))}</strong></div>
            <div class="meta-item"><span>监控点位</span><strong>${escapeHtml(workLabel(al.cameraLocation))}</strong></div>
            <div class="meta-item"><span>街面处置进度</span><strong>${escapeHtml(al.dispatchLabel || '待指挥席派员')}</strong></div>
            <div class="meta-item"><span>送统一看板</span><strong>${board10Status === 'pushed' ? '已实时推送' : (board10Status === 'queued_offline' ? '已入离线队列' : '待推送')}</strong></div>
          </div>

          ${patrolStripHtml}

          <details class="tech-fold">
            <summary>查看姿态依据</summary>
            <div class="meta-grid" style="margin-bottom:6px;">
              <div class="meta-item"><span>躯干与地面夹角</span><strong>${m.torsoAngleDeg ?? '-'}°</strong></div>
              <div class="meta-item"><span>肩髋垂直高差比</span><strong>${m.shoulderHipHeightRatio ?? '-'}</strong></div>
              <div class="meta-item"><span>外接框宽高比</span><strong>${m.bboxAspectRatio ?? '-'}</strong></div>
              <div class="meta-item"><span>膝关节屈曲角</span><strong>${m.kneeFlexionDeg ?? '-'}°</strong></div>
            </div>
            <div style="font-size:12px;color:var(--text-muted);">姿态依据：${escapeHtml(workLabel(al.reason))}</div>
          </details>

          <div class="review-actions">
            <input type="text" placeholder="值班复核备注（可选，派员后同步推送街面手机端）" id="note-${escapeHtml(al.id)}" />
            <button class="btn danger sm" ${al.reviewState==='pending_review'?'':'disabled'} data-action="confirmed_dispatch"  data-id="${escapeHtml(al.id)}" type="button">确认派员赶赴</button>
            <button class="btn ok sm" ${isSafe||al.dispatchState==='rescued_120'?'disabled':''} data-action="marked_normal"  data-id="${escapeHtml(al.id)}" type="button">标为正常动作</button>
            <button class="btn sm" ${al.reviewState==='dismissed'?'disabled':''} data-action="dismissed"  data-id="${escapeHtml(al.id)}" type="button">解除提示</button>
            <button class="btn outline-accent sm" data-push-board10="${escapeHtml(al.id)}" type="button">送统一看板</button>
          </div>
          ${historyHtml ? `<div class="review-log">${historyHtml}</div>` : ''}
        </div>
      </article>
    `;
  }).join('');

  for (const al of state.alerts) {
    const field = document.getElementById(`note-${al.id}`);
    if(field)field.saigAnswer=text=>{
      if(!al.sequenceId?.startsWith('SEQ-') || al.sequenceId==='SEQ-CUSTOM')
        return '请选择合成序列中的提示。现场画面和备注仅在本机处理。';
      const duration=Number(al.durationSec), limit=Number(al.thresholdSec);
      if(!Number.isFinite(duration)||!Number.isFinite(limit)) return '当前提示缺少连续时长或触发门槛，请回看序列。';
      return `这条提示记录了 ${duration} 秒连续低姿，触发时门槛 ${limit} 秒。`+
        (duration>limit?'当时已超过门槛。':'未超过门槛，请核对触发时间。')+
        '请回看前后动作和是否自行起身，不能凭单帧或分数判断伤情。';
    };
    const cv = document.getElementById(`alert-cv-${al.id}`);
    if (cv) {
      drawAnnotatedCanvas(cv, al.snapshotUrl, {
        personId: al.personId,
        isFallSuspected: al.reviewState !== 'marked_normal' && al.dispatchState !== 'verified_safe',
        postureLabel: al.postureLabel,
        bbox: al.bbox,
        keypoints: al.keypoints,
        metrics: al.metrics
      }, `${al.durationSec} 秒`);
    }
  }

  container.querySelectorAll('button[data-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if(action==='confirmed_dispatch' && !confirm('已查看提醒画面并核实点位，确认派员赶赴？'))return;
      const note = document.getElementById(`note-${id}`)?.value || '';
      btn.disabled = true;
      try {
        await apiJson(`/api/alerts/${encodeURIComponent(id)}/review`, {
          method: 'POST',
          body: JSON.stringify({ action, note })
        });
        await loadAlerts();
      } catch { window.alert('未能确认操作结果，请刷新核对进度。');
      } finally {
        btn.disabled = false;
      }
    });
  });

  container.querySelectorAll('button[data-push-board10]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.pushBoard10;
      btn.disabled = true;
      const prevText = btn.textContent;
      btn.textContent = '推送中…';
      try {
        const res = await apiJson(`/api/alerts/${encodeURIComponent(id)}/push-board10`, {
          method: 'POST',
          body: JSON.stringify({})
        });
        if (res?.message) {
          document.getElementById('sse-status-label').textContent = res.message;
        }
        await loadAlerts();
      } catch {
        document.getElementById('sse-status-label').textContent = '未确认送达，请重试';
      } finally {
        btn.disabled = false;
        btn.textContent = prevText;
      }
    });
  });
}

// ============================================================================
// Sequences View
// ============================================================================
async function loadSamplesAndSequences() {
  const data = await apiJson('/api/samples');
  state.samples = data.samples || [];
  state.sequences = data.sequences || [];
  renderSequenceList();
  renderQuickSampleButtons();
  if (state.sequences.length && !state.activeSeqId) {
    await selectSequence(state.sequences[0].id);
  }
}

function renderSequenceList() {
  const el = document.getElementById('sequence-list');
  el.innerHTML = state.sequences.map(s => `
    <div class="seq-item ${s.id === state.activeSeqId ? 'active' : ''}" data-seq-id="${escapeHtml(s.id)}">
      <div class="seq-title">${escapeHtml(workLabel(s.id))} · ${escapeHtml(workLabel(s.cameraLocation))}</div>
      <div style="font-size:12px;font-weight:600;color:${s.expectedAlertAtDefault10s ? 'var(--danger)' : 'var(--ok)'};margin-bottom:3px;">
        ${s.expectedAlertAtDefault10s ? '预期：持续倒地触发紧急救助提醒' : '预期：不误报（正常蹲坐或短时自行起身）'}
      </div>
      <div class="seq-desc">${escapeHtml(s.description)}</div>
    </div>
  `).join('');

  el.querySelectorAll('.seq-item').forEach(node => {
    node.addEventListener('click', () => selectSequence(node.dataset.seqId).catch(() => {
      if (state.activeSeqId === node.dataset.seqId) document.getElementById('seq-active-title').textContent = '序列读取失败，请重新选择';
    }));
  });
}

let sequenceRevision = 0;
async function selectSequence(seqId) {
  const revision = ++sequenceRevision;
  const emit = document.getElementById('btn-seq-emit');
  emit.disabled = true;
  state.activeSeqEval = null;
  const img = document.getElementById('seq-canvas');
  img.pendingImage = null;
  img.width = img.width;
  for (const id of ['seq-timeline','seq-summary-box','seq-active-desc','seq-metrics']) document.getElementById(id).replaceChildren();
  document.getElementById('seq-active-title').textContent = '正在核对序列';
  stopSeqPlay();
  state.activeSeqId = seqId;
  renderSequenceList();
  const evalRes = await apiJson(`/api/sequences/${encodeURIComponent(seqId)}/evaluate`, {
    method: 'POST',
    body: JSON.stringify({
      durationThresholdSec: state.config.durationThresholdSec,
      emitAlert: false
    })
  });
  if (revision !== sequenceRevision) return;
  emit.disabled = false;
  state.activeSeqEval = evalRes;
  state.activeSeqFrameIdx = evalRes.triggerInfo ? evalRes.triggerInfo.triggerFrameIndex : 0;
  renderActiveSequence();
}

function renderActiveSequence() {
  const ev = state.activeSeqEval;
  if (!ev) return;
  const seqMeta = state.sequences.find(s => s.id === ev.sequenceId);
  document.getElementById('seq-active-title').textContent = workLabel(`${ev.sequenceId} · ${ev.sequenceName}`);
  document.getElementById('seq-active-desc').textContent = seqMeta?.description || '';

  const timeline = document.getElementById('seq-timeline');
  timeline.innerHTML = ev.frames.map((f, idx) => `
    <button class="frame-pill ${f.frameState} ${idx === state.activeSeqFrameIdx ? 'active' : ''}" data-fidx="${idx}" type="button">
      第 ${f.tSec} 秒 · ${f.isFallSuspected ? `倒地(${f.elapsedFallSec} 秒)` : f.postureLabel}
    </button>
  `).join('');

  timeline.querySelectorAll('.frame-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      stopSeqPlay();
      state.activeSeqFrameIdx = Number(btn.dataset.fidx);
      renderActiveSequence();
    });
  });

  const frame = ev.frames[state.activeSeqFrameIdx] || ev.frames[0];
  if (frame) {
    const cv = document.getElementById('seq-canvas');
    drawAnnotatedCanvas(cv, frame.imageUrl, frame.primaryPerson, `第 ${frame.tSec} 秒`);

    document.getElementById('seq-timer-label').textContent =
      `持续倒地计时：${frame.elapsedFallSec.toFixed(1)} s / 阈值 ${frame.thresholdSec} 秒（${frame.note}）`;

    const statusEl = document.getElementById('seq-status-label');
    if (frame.frameState === 'alert_triggered') {
      statusEl.textContent = '已达阈值 · 触发「救助提醒 · 待人工复核」';
      statusEl.style.color = 'var(--danger)';
    } else if (frame.frameState === 'fall_counting') {
      statusEl.textContent = '检测到疑似倒地 · 持续计时中（未达阈值不报警）';
      statusEl.style.color = 'var(--warn)';
    } else {
      statusEl.textContent = '正常动作 / 计时清零';
      statusEl.style.color = 'var(--ok)';
    }

    const fill = document.getElementById('seq-progress-fill');
    fill.style.width = `${frame.progressPct}%`;
    fill.className = `progress-fill ${frame.frameState === 'alert_triggered' ? 'triggered' : (frame.frameState === 'fall_counting' ? 'counting' : '')}`;

    const m = frame.primaryPerson?.metrics || {};
    document.getElementById('seq-metrics').innerHTML = `
      <div class="meta-item"><span>当前帧时间</span><strong>第 ${frame.tSec} 秒</strong></div>
      <div class="meta-item"><span>姿态判定</span><strong>${escapeHtml(frame.postureLabel)}</strong></div>
      <div class="meta-item"><span>躯干与地面夹角</span><strong>${m.torsoAngleDeg ?? '-'}°</strong></div>
      <div class="meta-item"><span>外接框宽高比</span><strong>${m.bboxAspectRatio ?? '-'}</strong></div>
      <div class="meta-item"><span>膝关节屈曲角</span><strong>${m.kneeFlexionDeg ?? '-'}°</strong></div>
    `;
  }

  let summary = `<strong>序列结果：</strong>${escapeHtml(ev.advisoryStatus)}（最长连续倒地 ${ev.maxContinuousFallSec} 秒，当前门槛 ${ev.durationThresholdSec} 秒）。`;
  if (ev.triggerInfo) {
    summary += `<br/>倒地持续 ${ev.triggerInfo.continuousFallSec} 秒，请核对是否蹲坐或系鞋带，从倒地至提醒共 <strong>${ev.triggerInfo.totalResponseSec} 秒</strong>。`;
  }
  if (ev.transientRecoveries?.length) {
    summary += `<br/><strong>防误报拦截：</strong>${ev.transientRecoveries.map(r => escapeHtml(r.note)).join('；')}`;
  }
  document.getElementById('seq-summary-box').innerHTML = summary;
  reviewMetrics(ev.sequenceId?.startsWith('SEQ-') && ev.sequenceId !== 'SEQ-CUSTOM'
    ? {duration:ev.maxContinuousFallSec} : null);
}

function stopSeqPlay() {
  if (state.seqPlayTimer) {
    clearInterval(state.seqPlayTimer);
    state.seqPlayTimer = null;
    document.getElementById('btn-seq-play').textContent = '自动回放画面';
  }
}

function toggleSeqPlay() {
  if (state.seqPlayTimer) {
    stopSeqPlay();
    return;
  }
  if (!state.activeSeqEval?.frames?.length) return;
  state.activeSeqFrameIdx = 0;
  renderActiveSequence();
  document.getElementById('btn-seq-play').textContent = '停止回放';
  state.seqPlayTimer = setInterval(() => {
    state.activeSeqFrameIdx++;
    if (state.activeSeqFrameIdx >= state.activeSeqEval.frames.length) {
      stopSeqPlay();
      state.activeSeqFrameIdx = state.activeSeqEval.frames.length - 1;
    }
    renderActiveSequence();
  }, 1100);
}

// ============================================================================
// Live Mentor Upload View
// ============================================================================
function renderQuickSampleButtons() {
  const picks = [
    'fall_01_supine_sidewalk',
    'fall_03_side_curled',
    'normal_04_sitting_bench',
    'normal_07_squatting_deep',
    'normal_10_tying_shoelaces_bend',
    'normal_11_photo_crouching_front'
  ];
  const wrap = document.getElementById('quick-sample-buttons');
  wrap.innerHTML = picks.map(id => {
    const item = state.samples.find(s => s.id === id);
    if (!item) return '';
    return `<button class="btn sm" data-quick-path="${escapeHtml(item.relativePath)}" data-quick-cam="${escapeHtml(item.cameraLocation)}" type="button">${escapeHtml(item.title)}</button>`;
  }).join('');

  wrap.querySelectorAll('button[data-quick-path]').forEach(btn => {
    btn.addEventListener('click', () => {
      runLiveAnalysis({
        samplePath: btn.dataset.quickPath,
        cameraLocation: btn.dataset.quickCam
      }, false);
    });
  });
}

let liveRevision = 0;
async function runLiveAnalysis(payload, emitAlert = false) {
  const revision = ++liveRevision;
  const timing = document.getElementById('photo-timing');
  if (timing) timing.hidden = !payload.frames || !!payload.measured;
  const emit = document.getElementById('btn-live-emit-alert');
  emit.disabled = true;
  const image = document.getElementById('live-canvas');
  image.pendingImage = null;
  image.width = image.width;
  document.getElementById('live-result-chip').textContent = '正在核对画面';
  document.getElementById('live-reason-box').replaceChildren();
  document.getElementById('live-metrics').replaceChildren();
  state.livePayload = payload;
  document.getElementById('btn-live-analyze').disabled = false;

  const simDuration = Number(document.getElementById('live-sim-duration').value || 0);
  const cameraLocation = payload.cameraLocation || document.getElementById('live-camera-select').value;

  if (payload.frames) {
    return evaluatePhotos(payload, cameraLocation, emitAlert, revision);
  }
  const resp = await apiJson('/api/analyze', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      cameraLocation,
      simulateDurationSec: simDuration,
      durationThresholdSec: state.config.durationThresholdSec,
      emitAlert
    })
  }).catch(() => null);
  if (revision !== liveRevision) return;
  if (!resp?.analysis) {
    state.liveResult = null;
    document.getElementById('live-result-chip').textContent = '画面核对未完成';
    document.getElementById('live-reason-box').textContent = emitAlert
      ? '写入结果未确认，请先刷新救助复核台核对。'
      : '连接中断，请重新分析当前画面。';
    return;
  }
  emit.disabled = Boolean(resp.emittedAlert || resp.analysis.photoInput);
  document.getElementById('live-sim-duration').disabled = Boolean(resp.analysis.photoInput);
  state.liveResult = resp;
  const an = resp.analysis || {};
  const primary = an.persons?.[0] || null;

  const cv = document.getElementById('live-canvas');
  drawAnnotatedCanvas(cv, resp.snapshotUrl, an.visibilityReview ? null : primary);

  const chip = document.getElementById('live-result-chip');
  if (an.isFallSuspected) {
    chip.className = 'status-chip pending_review';
    chip.textContent = an.photoInput ? '疑似倒地，需连续图片确认持续时间' : resp.wouldTriggerAlert
      ? `疑似倒地且持续 ${simDuration} 秒，超过 ${resp.durationThresholdSec} 秒 · 救助提醒待人工复核`
      : `疑似倒地（当前模拟 ${simDuration} 秒，未超过 ${resp.durationThresholdSec} 秒门槛，暂不报警）`;
  } else {
    chip.className = 'status-chip ' + (an.visibilityReview || (an.photoInput && !primary) ? 'pending_review' : 'marked_normal');
    chip.textContent = an.primaryPostureLabel || '暂未检出倒地姿态';
  }

  const m = an.visibilityReview ? {} : (primary?.metrics || {});
  document.getElementById('live-metrics').innerHTML = `
    <div class="meta-item"><span>躯干与地面夹角</span><strong>${m.torsoAngleDeg ?? '-'}°</strong></div>
    <div class="meta-item"><span>肩髋垂直高差比</span><strong>${m.shoulderHipHeightRatio ?? '-'}</strong></div>
    <div class="meta-item"><span>外接框宽高比</span><strong>${m.bboxAspectRatio ?? '-'}</strong></div>
    <div class="meta-item"><span>膝关节屈曲角 / 关节点</span><strong>${m.kneeFlexionDeg ?? '-'}° / ${primary?.validJointCount ?? 0}点</strong></div>
  `;

  const plainNote = an.visibilityReview ? '画面中有低位横向轮廓，可能是遮挡物。无法确认是否有人倒地，不计入持续时间。' : an.photoInput
    ? (primary?.reason || '未检出清晰人体，请核对遮挡或画面质量。') +
      (an.unreviewedCandidates ? ' 画面人数较多，仅复核了优先的五处。' : '') + ' 单张图片不会触发持续时间提醒。'
    : an.isFallSuspected
    ? `本次设定持续 ${simDuration} 秒，单张样例不能验证是否起身，请核对是否蹲坐或系鞋带。`
    : `识别为正常动作（${an.primaryPostureLabel || '无异常'}），已自动过滤防误报。`;

  document.getElementById('live-reason-box').innerHTML = `
    <strong>图片复核</strong> · ${escapeHtml(plainNote)}<br/>
    <span style="font-size:12px;color:#78350f;">只分析姿态，不识别身份 · ${escapeHtml(resp.advisoryDisclaimer)}</span>
    ${resp.emittedAlert ? `<br/><strong style="color:var(--danger);">已写入紧急救助复核台：${escapeHtml(workLabel(resp.emittedAlert.id))}（可前往复核并一键派员）</strong>` : ''}
  `;

  if (resp.emittedAlert) {
    await loadAlerts();
  }
}


async function evaluatePhotos(payload, cameraLocation, emitAlert, revision) {
  const interval = document.getElementById('photo-interval');
  const analyze = document.getElementById('btn-live-analyze');
  const chip = document.getElementById('live-result-chip');
  const reason = document.getElementById('live-reason-box');
  const seconds = interval.valueAsNumber;
  const limit = state.config.durationThresholdSec;
  const maxGap = Math.max(2, limit / 2);
  chip.className = 'status-chip pending_review';
  document.getElementById('live-sim-duration').disabled = true;
  state.liveResult = null;
  if (!payload.measured && (!Number.isFinite(seconds) || seconds < .001 || seconds > maxGap)) {
    chip.textContent = '已选择 ' + payload.frames.length + ' 张照片';
    reason.textContent = '请填写等间隔采集的真实秒数，再点「重新本地复核」。当前门槛下相邻照片须在 ' + maxGap + ' 秒内，间隔过大无法判断持续时间。';
    interval.focus();
    return;
  }
  const frames = payload.measured ? payload.frames : payload.frames.map((f,i)=>({...f,tSec:Number((i*seconds).toFixed(6))}));
  analyze.disabled = true;
  interval.disabled = true;
  try {
    const preview = !emitAlert && payload.measured ? await payload.preview(limit) : null;
    const res = preview || await fetch('/api/sequences/evaluate', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({frames,cameraLocation,durationThresholdSec:limit,emitAlert})
    });
    const data = preview || await res.json();
    if (payload.measured && data.ok) {
      for (const frame of data.frames) frame.imageUrl ||= frames[frame.index].imageBase64;
    }
    if (revision !== liveRevision) return;
    if (!res.ok || !data.ok) {
      chip.textContent = '连续图片核对未完成';
      reason.textContent = res.status === 400 ? data.error : '请核对文件格式、采集顺序和照片大小。';
      return;
    }
    state.liveResult = data;
    const frame = data.frames[data.triggerInfo?.triggerFrameIndex] ||
      data.frames.find(f=>f.visibilityReview) || data.frames.at(-1);
    drawAnnotatedCanvas(document.getElementById('live-canvas'),frame.imageUrl,frame.visibilityReview ? null : frame.primaryPerson);
    chip.textContent = data.alertTriggered ? '持续低姿超过 ' + limit + ' 秒 · 待人工复核' : '未达到持续提示条件';
    reason.textContent = (payload.measured
      ? cameraLocation+' · '+new Date(frames[frame.index].capturedAt).toLocaleString('zh-CN')+'，按实际拍照时间计算。'
      : '按填写的采集间隔计算。') + '画面为第 ' + (frame.index+1) + ' 张，' +
      (data.alertTriggered ? '请核对是否主动躺下或需要帮助。' : '请结合遮挡、动作和相邻画面复核。') +
      (data.visibilityReviewCount ? ' 有 ' + data.visibilityReviewCount + ' 张低位轮廓不清，需人工复核，未计入持续时间。' : '') +
      (data.continuityResets ? ' 低姿区域变化或采集间隔过长，已重新计时。' : '') +
      (data.createdAlert ? ' 已写入本机救助复核台。' : ' 未写入提醒。');
    const metrics = document.getElementById('live-metrics');
    for (const [label,value] of [['连续图片',data.frameCount+' 张'],payload.measured ? ['拍摄跨度',frames.at(-1).tSec.toFixed(2)+' 秒'] : ['实际间隔',seconds+' 秒'],
      ['最长连续低姿',data.maxContinuousFallSec+' 秒'],['首次超过门槛',data.triggerInfo ? data.triggerInfo.triggerTSec+' 秒' : '未触发']]) {
      const box=document.createElement('div');
      box.className='meta-item';
      const key=document.createElement('span'), val=document.createElement('strong');
      key.textContent=label;
      val.textContent=value;
      box.append(key,val);
      metrics.append(box);
    }
    document.getElementById('btn-live-emit-alert').disabled = !data.alertTriggered || Boolean(data.createdAlert);
    if (data.createdAlert) await loadAlerts();
  } catch {
    if (revision !== liveRevision) return;
    chip.textContent = '未能确认核对结果';
    reason.textContent = emitAlert ? '请先刷新复核台检查写入结果。' : '请核对连接并重试。';
  } finally {
    if (revision === liveRevision) analyze.disabled = interval.disabled = false;
  }
}

async function handleFileSelection(list) {
  const files = Array.from(list || []).sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}));
  if (!files.length) return;
  const revision = ++liveRevision;
  const interval = document.getElementById('photo-interval');
  const canvas = document.getElementById('live-canvas');
  canvas.pendingImage = null;
  canvas.width = canvas.width;
  document.getElementById('live-metrics').replaceChildren();
  document.getElementById('live-reason-box').replaceChildren();
  document.getElementById('photo-timing').hidden = files.length === 1;
  interval.value = '';
  interval.disabled = false;
  document.getElementById('btn-live-analyze').disabled = true;
  document.getElementById('btn-live-emit-alert').disabled = true;
  state.livePayload = state.liveResult = null;
  document.getElementById('live-sim-duration').disabled = true;
  const chip = document.getElementById('live-result-chip');
  chip.className = 'status-chip pending_review';
  chip.textContent = '正在读取照片';
  document.getElementById('photo-order').textContent = '按文件名顺序 · ' + files[0].name + ' 至 ' + files.at(-1).name;
  if (files.reduce((sum,f)=>sum+f.size,0) > (files.length === 1 ? 14 : 47)*1024*1024) {
    chip.textContent = '文件过大，请减少图片或降低分辨率';
    return;
  }
  try {
    const frames = await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
      const reader = new FileReader();
      reader.onload = ()=>resolve({imageBase64:reader.result,filename:file.name});
      reader.onerror = reject;
      reader.readAsDataURL(file);
    })));
    if (revision === liveRevision) await runLiveAnalysis(frames.length === 1 ? frames[0] : {frames});
  } catch {
    if (revision === liveRevision) chip.textContent = '文件读取失败，请重新选择照片';
  }
}

// ============================================================================
// Benchmark View (inside Technical Drawer)
// ============================================================================
async function runBenchmark() {
  const btn = document.getElementById('btn-run-benchmark');
  btn.disabled = true;
  btn.textContent = '正在本地全量推理 24 场景…';
  try {
    const data = await apiJson('/api/benchmark', { method: 'POST' });
    state.benchmark = data;
    const s = data.summary || {};
    document.getElementById('bm-recall').textContent = `${s.recallPct}%`;
    document.getElementById('bm-recall-sub').textContent = `命中 ${s.tp}/${s.fallSamples} 例倒地（目标 ≥85%）`;
    document.getElementById('bm-fpr').textContent = `${s.falsePositiveRatePct}%`;
    document.getElementById('bm-fpr-sub').textContent = `误报 ${s.fp}/${s.normalSamples} 例正常动作（目标 ≤10%）`;
    document.getElementById('bm-latency').textContent = String(s.tp+s.fp+s.fn+s.tn)+' 例';
    document.getElementById('bm-engine').textContent = '仅统计本批合成画面';
    document.getElementById('bm-cm').textContent = `${s.tp} / ${s.fn} / ${s.fp} / ${s.tn}`;
    document.getElementById('bm-acc').textContent = `${s.accuracyPct}%`;
    renderSampleGrid();
  } catch {
    document.getElementById('bm-engine').textContent = '本次核对未完成，请重试';
  } finally {
    btn.disabled = false;
    btn.textContent = '重新运行 24 场景样例核对';
  }
}

function renderSampleGrid() {
  const grid = document.getElementById('sample-grid');
  const items = state.benchmark?.items || state.samples.map(s => ({
    ...s,
    imageUrl: `./${s.relativePath}`,
    predictedFall: null,
    correct: null
  }));

  const filtered = items.filter(it => {
    if (state.sampleFilter === 'fall') return it.expectedFall;
    if (state.sampleFilter === 'normal') return !it.expectedFall;
    return true;
  });

  grid.innerHTML = filtered.map(it => {
    const tag = it.predictedFall === null
      ? `<span class="status-chip dismissed">待测试</span>`
      : (it.correct
          ? `<span class="status-chip marked_normal">${it.predictedFall ? '倒地命中' : '正常放行'}</span>`
          : `<span class="status-chip confirmed_dispatch">判定偏差</span>`);

    return `
      <div class="sample-card" data-sample-path="samples/${escapeHtml(it.id)}.png" data-sample-cam="${escapeHtml(it.cameraLocation)}">
        <img src="${escapeHtml(plateSrc(it.imageUrl))}" alt="${escapeHtml(it.title)}" loading="lazy" />
        <div class="sample-card-body">
          <div class="sample-card-title">${escapeHtml(it.title)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
            <span style="color:var(--text-muted);">${it.expectedFall ? '标签：倒地' : '标签：正常'}</span>
            ${tag}
          </div>
          ${it.metrics ? `<div style="color:var(--text-muted);font-size:11px;">倾角 ${it.metrics.torsoAngleDeg}° · 宽高比 ${it.metrics.bboxAspectRatio} · 膝角 ${it.metrics.kneeFlexionDeg}°</div>` : ''}
        </div>
      </div>
    `;
  }).join('');

  grid.querySelectorAll('.sample-card').forEach(card => {
    card.addEventListener('click', () => {
      closeTechDrawer();
      switchTab('live');
      runLiveAnalysis({
        samplePath: card.dataset.samplePath,
        cameraLocation: card.dataset.sampleCam
      }, false);
    });
  });
}

function connectSse() {
  if (typeof EventSource !== 'function') return;
  const label = document.getElementById('sse-status-label');
  try {
    const es = new EventSource('/api/events');
    es.addEventListener('connected', () => {
      label.textContent = '双端已连接';
    });
    const onChange = () => { loadAlerts(); };
    es.addEventListener('alert_created', onChange);
    es.addEventListener('alert_updated', onChange);
    es.addEventListener('dispatch', onChange);
    es.addEventListener('field_feedback', onChange);
    es.addEventListener('board10_pushed', onChange);
    es.addEventListener('reset', onChange);
    es.onerror = () => {
      label.textContent = '双端自动重连同步中';
    };
  } catch {}
}

function bindEvents() {
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  document.getElementById('btn-open-tech-drawer').addEventListener('click', openTechDrawer);
  document.getElementById('btn-close-tech-drawer').addEventListener('click', closeTechDrawer);
  document.getElementById('tech-drawer-backdrop').addEventListener('click', closeTechDrawer);

  document.getElementById('qrBtn').addEventListener('click', openQrDialog);
  document.getElementById('qrClose').addEventListener('click', () => document.getElementById('qrDialog').close());

  document.getElementById('btn-save-threshold').addEventListener('click', async () => {
    const val = Number(document.getElementById('threshold-input').value);
    const resp = await apiJson('/api/config', {
      method: 'PATCH',
      body: JSON.stringify({ durationThresholdSec: val })
    }).catch(() => null);
    if (!resp?.config) {
      document.getElementById('threshold-input').value = state.config.durationThresholdSec;
      window.alert('阈值未确认，请刷新核对设置。');
      return;
    }
    state.config = resp.config;
    document.getElementById('kpi-threshold').textContent = `${state.config.durationThresholdSec} 秒`;
    if (state.activeSeqId) {
      await selectSequence(state.activeSeqId).catch(() => window.alert('序列读取失败，请重新选择。'));
    }
  });

  document.getElementById('btn-refresh-alerts').addEventListener('click', loadAlerts);
  document.getElementById('btn-seq-play').addEventListener('click', toggleSeqPlay);
  document.getElementById('btn-seq-emit').addEventListener('click', async ({ currentTarget: button }) => {
    if (!state.activeSeqEval || button.disabled) return;
    button.disabled = true;
    const res = await apiJson(`/api/sequences/${encodeURIComponent(state.activeSeqId)}/evaluate`, {
      method: 'POST',
      body: JSON.stringify({
        durationThresholdSec: state.config.durationThresholdSec,
        emitAlert: true
      })
    }).catch(() => null);
    if (!res) {
      window.alert('写入结果未确认，请刷新核对复核台。');
      return;
    }
    if (res.createdAlert) {
      await loadAlerts();
      switchTab('alerts');
    } else {
      button.disabled = false;
      alert(`当前场景「${workLabel(res.sequenceId)}」在 ${res.durationThresholdSec} 秒 阈值下未触发倒地提醒（防误报正常生效）。`);
    }
  });

  const dropzone = document.getElementById('dropzone');
  const fileInput = document.getElementById('file-input');
  dropzone.addEventListener('click', e => {
    if (!e.target.closest('#photo-timing, #file-input')) fileInput.click();
  });
  document.getElementById('photo-interval')?.addEventListener('input', () => {
    document.getElementById('btn-live-emit-alert').disabled = true;
    if (state.liveResult && state.livePayload?.frames && !state.livePayload.measured) {
      document.getElementById('live-result-chip').textContent = '间隔已修改，请重新核对';
      document.getElementById('live-metrics').replaceChildren();
      document.getElementById('live-reason-box').replaceChildren();
      state.liveResult = null;
    }
  });
  fileInput.addEventListener('change', () => { handleFileSelection(fileInput.files); fileInput.value = ''; });
  dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    handleFileSelection(e.dataTransfer.files);
  });

  document.getElementById('btn-live-analyze').addEventListener('click', () => {
    if (state.livePayload) runLiveAnalysis(state.livePayload, false);
  });
  document.getElementById('btn-live-emit-alert').addEventListener('click', () => {
    if (state.livePayload) runLiveAnalysis(state.livePayload, true);
  });

  document.getElementById('btn-run-benchmark').addEventListener('click', runBenchmark);
  document.querySelectorAll('button[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.sampleFilter = btn.dataset.filter;
      document.querySelectorAll('button[data-filter]').forEach(b => b.classList.toggle('primary', b === btn));
      renderSampleGrid();
    });
  });
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('embed') === '1') {
    document.body.classList.add('is-embed');
  }

  bindEvents();
  const initTab = params.get('tab');
  const initSeq = params.get('seq');
  const initSample = params.get('sample');

  if (initTab && ['alerts', 'sequences', 'live'].includes(initTab)) {
    switchTab(initTab);
  } else if (initTab === 'benchmark') {
    openTechDrawer();
  }

  await loadHealth();
  if (state.health.stillCamera) import('/camera/station.mjs').then(({mount}) => mount({
    task:3, anchor:document.getElementById('dropzone'),
    threshold:() => state.config.durationThresholdSec,
    review:(frames,cameraLocation,preview) => runLiveAnalysis({frames,cameraLocation,measured:true,preview})
  })).catch(() => { document.getElementById('live-reason-box').textContent = '相机入口未就绪，仍可选择本机照片。'; });
  await loadAlerts();
  await loadSamplesAndSequences();
  if (initSeq && state.sequences.some(s => s.id === initSeq)) {
    await selectSequence(initSeq);
  }
  // Never let the initial example replace a photo the reviewer has already selected.
  if (state.samples.length && liveRevision === 0) {
    const picked = initSample
      ? (state.samples.find(s => s.id === initSample) || state.samples[0])
      : state.samples[0];
    await runLiveAnalysis({
      samplePath: picked.relativePath,
      cameraLocation: picked.cameraLocation
    }, false);
  }
  connectSse();
}

init().catch(() => {
  closeTechDrawer();
  switchTab('alerts');
  document.getElementById('sse-status-label').textContent = '加载中断';
  document.getElementById('engine-status-text').textContent = '样例未载入';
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
  const sample=`最长连续倒地 ${input.duration} 秒。请回看低姿之前和之后的动作。`;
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
  for (const id of ['pending-badge','kpi-pending','kpi-dispatch','kpi-normal']) document.getElementById(id).textContent = '—';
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
