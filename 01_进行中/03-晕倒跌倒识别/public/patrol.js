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

const PATROL_UNIT = '街面救助小组-A1';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function apiJson(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts
  });
  if (!res.ok) throw Error('未能读取当前记录');
  return res.json();
}

// 品牌站注入 window.StreetPlate 时，内置合成样例/序列快照改用 AI 摄影示意画面；
// 判定信息放在画面下方信息条，不把原坐标骨架叠到照片上，可切回算法图层核对。本地无此对象保持原样。
let plateAlgoLayer = false;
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
function patrolPlateBar(canvas, key, photo) {
  let bar = canvas.plateBar;
  if (!bar) {
    bar = canvas.plateBar = document.createElement('div');
    bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin:4px 0;font-size:12px;line-height:1.4;color:#475569';
    const note = document.createElement('span');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = 'padding:4px 9px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;color:#0f172a;font-size:12px';
    btn.addEventListener('click', () => {
      plateAlgoLayer = !plateAlgoLayer;
      document.querySelectorAll('canvas').forEach((cv) => { if (cv.plateItem && cv.isConnected) drawPatrolCanvas(cv, cv.plateItem); });
    });
    bar.append(note, btn);
    canvas.insertAdjacentElement('afterend', bar);
  }
  bar.hidden = !key;
  bar.firstChild.textContent = photo ? 'AI 摄影示意画面 · 姿态/时长指标来自合成参数' : '算法图层 · 合成像素与检测骨架';
  bar.lastChild.textContent = photo ? '切到算法图层核对' : '切回 AI 摄影画面';
}
function drawPatrolPlate(canvas, key, alertItem, redraw) {
  const w = 520, ph = Math.round(w * 9 / 16), bar = 26;
  if (canvas.width !== w || canvas.height !== ph + bar) { canvas.width = w; canvas.height = ph + bar; }
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, ph + bar);
  plate().draw(ctx, key, 0, 0, w, ph, redraw);
  const isSafe = alertItem.dispatchState === 'verified_safe' || alertItem.reviewState === 'marked_normal';
  ctx.fillStyle = isSafe ? '#15803d' : '#b91c1c';
  ctx.fillRect(0, ph, w, bar);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 12.5px -apple-system, PingFang SC, sans-serif';
  ctx.fillText(`${workLabel(alertItem.personId || '目标')} · 倒地 ${alertItem.durationSec} 秒 · 指标来自合成参数`, 10, ph + 17);
}

function drawPatrolCanvas(canvas, alertItem) {
  if (!canvas || !alertItem?.snapshotUrl) return;
  const key = plate() && plateKeyForUrl(alertItem.snapshotUrl);
  canvas.plateItem = key ? alertItem : null;
  if (plate()) patrolPlateBar(canvas, key, !!(key && !plateAlgoLayer));
  if (key && !plateAlgoLayer) {
    const token = {};
    canvas.pendingImage = token;
    drawPatrolPlate(canvas, key, alertItem, () => {
      if (canvas.pendingImage === token) drawPatrolPlate(canvas, key, alertItem, () => {});
    });
    return;
  }
  const ctx = canvas.getContext('2d');
  const img = new Image();
  canvas.pendingImage = img;
  img.onload = () => {
    if (canvas.pendingImage !== img) return;
    const w = 520;
    const h = Math.round((img.naturalHeight || 420) * (w / (img.naturalWidth || 640)));
    canvas.width = w;
    canvas.height = h;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    // 样例自带的机位代码带使用中文展示，文件、坐标和现场输入均不改动。
    if (img.naturalWidth === 640 && img.naturalHeight === 420 && /\/samples\//.test(img.src)) {
      ctx.save();
      ctx.translate(0, 0);
      ctx.scale(w / 640, h / 420);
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


    const isSafe = alertItem.dispatchState === 'verified_safe' || alertItem.reviewState === 'marked_normal';
    const boxColor = isSafe ? '#22c55e' : '#ef4444';
    const boneColor = isSafe ? '#38bdf8' : '#fbbf24';

    if (alertItem.bbox) {
      const bx = alertItem.bbox.x * w;
      const by = alertItem.bbox.y * h;
      const bw = alertItem.bbox.width * w;
      const bh = alertItem.bbox.height * h;
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);

      const tag = `${workLabel(alertItem.personId || '目标')} · 倒地 ${alertItem.durationSec} 秒`;
      ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, sans-serif';
      const tw = ctx.measureText(tag).width + 14;
      const ty = Math.max(26, by - 4);
      ctx.fillStyle = isSafe ? 'rgba(21, 128, 61, 0.92)' : 'rgba(220, 38, 38, 0.92)';
      ctx.fillRect(Math.max(4, bx), ty - 20, tw, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(tag, Math.max(4, bx) + 7, ty - 5);
    }

    const kps = alertItem.keypoints || [];
    const byName = new Map(kps.map(k => [k.name, k]));
    ctx.strokeStyle = boneColor;
    ctx.lineWidth = 2.4;
    for (const [aName, bName] of SKELETON_EDGES) {
      const a = byName.get(aName);
      const b = byName.get(bName);
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x * w, a.y * h);
      ctx.lineTo(b.x * w, b.y * h);
      ctx.stroke();
    }
    for (const kp of kps) {
      ctx.beginPath();
      ctx.arc(kp.x * w, kp.y * h, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  };
  img.src = alertItem.snapshotUrl;
}

function renderTaskCard(al, mode) {
  const isArrived = al.dispatchState === 'arrived';
  const isClosed = al.dispatchState === 'rescued_120' || al.dispatchState === 'verified_safe';
  const pct = Math.min(100, Math.max(20, Math.round((Number(al.durationSec || 0) / Math.max(1, Number(al.thresholdSec || 10))) * 100)));
  const plain = al.plainSummary || `倒地持续 ${al.durationSec} 秒，请核对是否蹲坐或系鞋带`;

  const chipClass = mode === 'pending' ? 'pending' : escapeHtml(al.dispatchState || 'dispatched');
  const chipLabel = mode === 'pending' ? '待指挥席复核派员' : escapeHtml(al.dispatchLabel || '已派街面赶赴');
  const cardTone = mode === 'active' ? (isArrived ? 'is-arrived' : 'is-urgent') : (isClosed ? 'is-closed' : '');

  let actionsHtml = '';
  if (mode === 'active') {
    actionsHtml = `
      <div class="p-quick-notes">
        <button class="p-quick-btn" type="button" data-quick-note="${escapeHtml(al.id)}" data-text="已赶赴点位，正核实人员状态">已到点位核实中</button>
        <button class="p-quick-btn" type="button" data-quick-note="${escapeHtml(al.id)}" data-text="意识清醒但无法自行起身，已联系120急救">已联系120急救</button>
        <button class="p-quick-btn" type="button" data-quick-note="${escapeHtml(al.id)}" data-text="现场核实系居民蹲坐歇脚，已起身离开无碍">蹲坐歇脚无碍</button>
      </div>
      <input class="p-input" type="text" id="pnote-${escapeHtml(al.id)}" placeholder="填写现场核实情况备注（可选）" />
      <div class="p-btn-grid">
        <button class="p-btn step1 ${isArrived ? 'done' : ''}" type="button" data-stage="arrived" data-id="${escapeHtml(al.id)}">
          ${isArrived ? '✓ 已赶赴到场（点击可更新备注）' : '1. 已赶赴到场'}
        </button>
        <div class="p-btn-two">
          <button class="p-btn rescue" type="button" data-stage="rescued_120" data-id="${escapeHtml(al.id)}">
            2A. 已联系120救助
          </button>
          <button class="p-btn safe" type="button" data-stage="verified_safe" data-id="${escapeHtml(al.id)}">
            2B. 实为蹲坐歇脚无碍
          </button>
        </div>
      </div>
    `;
  } else if (mode === 'pending') {
    actionsHtml = `
      <div style="font-size:12px;color:var(--warn);font-weight:600;">
        指挥席值班员正在复核画面；一旦点击「确认派员赶赴」，本单将立即升至上方紧急接单区。
      </div>
    `;
  } else {
    actionsHtml = `
      <div style="font-size:12px;color:var(--muted);">
        闭环结果：<strong>${escapeHtml(al.dispatchLabel)}</strong>
        ${al.fieldFeedback?.note ? ` · ${escapeHtml(al.fieldFeedback.note)}` : ''}
        ${al.resolvedAtDisplay ? `（${escapeHtml(al.resolvedAtDisplay)}）` : ''}
      </div>
    `;
  }

  return `
    <article class="p-card ${cardTone}" style="margin-bottom:10px;">
      <div class="p-card-head">
        <div>
          <div class="p-loc">${escapeHtml(workLabel(al.cameraLocation))}</div>
          <div class="p-meta">${escapeHtml(workLabel(al.id))} · ${escapeHtml(workLabel(al.timestampDisplay))} · 匿名 ${escapeHtml(workLabel(al.personId))}</div>
        </div>
        <span class="p-chip ${chipClass}">${chipLabel}</span>
      </div>

      <div class="p-timer-red">
        <div class="p-timer-red-top">
          <span>倒地持续：${al.durationSec} 秒</span>
          <span>门槛 ${al.thresholdSec} 秒</span>
        </div>
        <div class="p-timer-track"><div class="p-timer-fill" style="width:${pct}%"></div></div>
      </div>

      <div class="p-snap">
        <canvas id="patrol-cv-${escapeHtml(mode)}-${escapeHtml(al.id)}" width="520" height="340"></canvas>
      </div>

      <div class="p-plain">
        <strong>研判提示：</strong>${escapeHtml(workLabel(plain))}
        ${al.dispatchNote ? `<div style="margin-top:4px;color:#991b1b;"><strong>指挥席指令：</strong>${escapeHtml(workLabel(al.dispatchNote))}</div>` : ''}
      </div>

      ${actionsHtml}
    </article>
  `;
}

let taskRevision = 0;
async function loadPatrolTasks() {
  const revision = ++taskRevision;
  let data;
  try {
    data = await apiJson('/api/patrol/tasks');
    if (!Array.isArray(data?.dispatchedTasks)) throw Error();
  } catch {
    if (revision !== taskRevision) return;
    document.getElementById('patrol-last-sync').textContent = '未能同步，请刷新重试';
    for (const id of ['pk-dispatched','pk-arrived','pk-closed']) document.getElementById(id).textContent = '—';
    for (const group of ['active','pending','closed']) document.getElementById('patrol-'+group+'-list').replaceChildren();
    const retry = document.createElement('button');
    retry.className = 'btn primary';
    retry.textContent = '重新加载';
    retry.onclick = loadPatrolTasks;
    document.getElementById('patrol-active-list').append('暂时无法读取救助任务。', retry);
    return;
  }
  if (revision !== taskRevision) return;
  const dispatched = data.dispatchedTasks || [];
  const pending = data.pendingTasks || [];
  const closed = data.completedTasks || [];

  const waitingArrive = dispatched.filter(a => a.dispatchState === 'dispatched').length;
  const arrived = dispatched.filter(a => a.dispatchState === 'arrived').length;
  document.getElementById('pk-dispatched').textContent = waitingArrive;
  document.getElementById('pk-arrived').textContent = arrived;
  document.getElementById('pk-closed').textContent = closed.length;

  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  document.getElementById('patrol-last-sync').textContent =
    `同步于 ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const activeBox = document.getElementById('patrol-active-list');
  if (dispatched.length) {
    activeBox.innerHTML = dispatched.map(a => renderTaskCard(a, 'active')).join('');
    dispatched.forEach(a => drawPatrolCanvas(document.getElementById(`patrol-cv-active-${a.id}`), a));
  } else {
    activeBox.innerHTML = `
      <div class="p-card" style="text-align:center;color:var(--muted);padding:18px 12px;">
        <strong>待命中 · 暂无指挥席已派发救助单</strong>
        <div style="font-size:12px;margin-top:4px;">指挥席点击「确认派员赶赴」后，截图、点位与倒地秒数将实时推送至此。</div>
      </div>
    `;
  }

  const pendingBox = document.getElementById('patrol-pending-list');
  if (pending.length) {
    pendingBox.innerHTML = pending.map(a => renderTaskCard(a, 'pending')).join('');
    pending.forEach(a => drawPatrolCanvas(document.getElementById(`patrol-cv-pending-${a.id}`), a));
  } else {
    pendingBox.innerHTML = `<div class="p-card" style="font-size:12px;color:var(--muted);text-align:center;">暂无待复核预备提醒</div>`;
  }

  const closedBox = document.getElementById('patrol-closed-list');
  if (closed.length) {
    closedBox.innerHTML = closed.map(a => renderTaskCard(a, 'closed')).join('');
    closed.forEach(a => drawPatrolCanvas(document.getElementById(`patrol-cv-closed-${a.id}`), a));
  } else {
    closedBox.innerHTML = `<div class="p-card" style="font-size:12px;color:var(--muted);text-align:center;">暂无街面闭环处置记录</div>`;
  }

  activeBox.querySelectorAll('button[data-quick-note]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.quickNote;
      const input = document.getElementById(`pnote-${id}`);
      if (input) input.value = btn.dataset.text || '';
    });
  });

  activeBox.querySelectorAll('button[data-stage]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const stage = btn.dataset.stage;
      const note = document.getElementById(`pnote-${id}`)?.value || '';
      btn.disabled = true;
      try {
        await apiJson(`/api/alerts/${encodeURIComponent(id)}/field-feedback`, {
          method: 'POST',
          body: JSON.stringify({ stage, note, patrolUnit: PATROL_UNIT })
        });
        await loadPatrolTasks();
      } catch {
        window.alert('回传结果未确认，请刷新核对进度。');
      } finally {
        btn.disabled = false;
      }
    });
  });
}

function connectPatrolSse() {
  const badge = document.getElementById('patrol-sse-badge');
  if (typeof EventSource !== 'function') {
    badge.textContent = '请手动刷新';
    return;
  }
  try {
    const es = new EventSource('/api/events');
    es.addEventListener('connected', () => {
      badge.textContent = '双端实时在线';
      badge.classList.remove('warn');
    });
    const refresh = () => { loadPatrolTasks(); };
    es.addEventListener('dispatch', refresh);
    es.addEventListener('alert_created', refresh);
    es.addEventListener('alert_updated', refresh);
    es.addEventListener('field_feedback', refresh);
    es.addEventListener('reset', refresh);
    es.onerror = () => {
      badge.textContent = '重连同步中';
      badge.classList.add('warn');
    };
  } catch {}
}

(function bootstrap() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('embed') === '1') {
    document.body.classList.add('is-embed');
  }
  document.getElementById('btn-patrol-refresh')?.addEventListener('click', loadPatrolTasks);
  loadPatrolTasks();
  connectPatrolSse();
})();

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
