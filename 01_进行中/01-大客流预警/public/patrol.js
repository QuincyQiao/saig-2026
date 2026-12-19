// 平安街区 · 街面执勤限流手机端（在线模拟，原生 JS + Canvas）
import { heatColor } from './js/core.mjs';

// 同屏联动时由外层值班页提供语音，保留独立扫码入口和原有路由。
if (window.frameElement?.ownerDocument.location.pathname.endsWith('/split.html')) {
  const embedded = new URL(location.href);
  embedded.searchParams.set('embed', '1');
  history.replaceState(history.state, '', embedded);
}

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const imgCache = new Map();
const S = { data: null, postFilter: 'all' };

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.h);
  toast.h = setTimeout(() => el.classList.remove('show'), 2500);
}

async function api(path, opt = {}) {
  const res = await fetch(path, {
    method: opt.method || (opt.body ? 'POST' : 'GET'),
    headers: opt.body ? { 'content-type': 'application/json' } : undefined,
    body: opt.body ? JSON.stringify(opt.body) : undefined,
  });
  const j = await res.json();
  if (!res.ok || j.ok === false) throw new Error(j.error || `请求失败 ${res.status}`);
  return j;
}

function loadSampleImg(file) {
  if (!file) return Promise.resolve(null);
  if (imgCache.has(file)) return imgCache.get(file);
  const p = new Promise((resolve) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = `/samples/${encodeURIComponent(file)}`;
  });
  imgCache.set(file, p);
  return p;
}

// 品牌站注入 window.StreetPlate 时，内置合成样例快照改用 AI 摄影示意画面；
// 热力改为角落独立小图（来自合成参数），不叠在照片人物上。本地无此对象保持原样。
const plate = () => (typeof window !== 'undefined' && window.StreetPlate) || null;
function plateKeyFor(file) {
  const m = /^(bagong|lihuangpi|gate)_(?:seq_(\d+)|\d+_[a-z]+_(\d+))\.png$/.exec(String(file || ''));
  if (!m) return null;
  if (m[1] === 'gate') return +m[2] >= 4 ? 'river' : 'busy';
  const n = +m[3];
  if (n <= 8) return 'quiet';
  if (n <= 24) return 'busy';
  return m[1] === 'lihuangpi' ? 'river' : 'crowd';
}

async function drawSnapshot(canvas, opts) {
  const { sampleFile, heatPreview } = opts;
  const key = plate() && plateKeyFor(sampleFile);
  if (key) return drawPlateSnapshot(canvas, key, heatPreview, () => drawSnapshot(canvas, opts));
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(300, Math.round((rect.width || 340) * dpr));
  const H = Math.max(140, Math.round((rect.height || 158) * dpr));
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, W, H);

  const im = await loadSampleImg(sampleFile);
  let area = [0, 0, W, H];
  if (im) {
    const k = Math.min(W / im.naturalWidth, H / im.naturalHeight);
    const dw = im.naturalWidth * k;
    const dh = im.naturalHeight * k;
    area = [(W - dw) / 2, (H - dh) / 2, dw, dh];
    ctx.drawImage(im, ...area);
  } else {
    // 无样本原图（如导师上传图仅内存推理）：绘制离线战术网格底图
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 1;
    for (let x = 24 * dpr; x < W; x += 24 * dpr) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 24 * dpr; y < H; y += 24 * dpr) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  }

  if (heatPreview && Array.isArray(heatPreview.values) && heatPreview.gw && heatPreview.gh) {
    const off = document.createElement('canvas');
    off.width = heatPreview.gw;
    off.height = heatPreview.gh;
    const octx = off.getContext('2d');
    const id = octx.createImageData(heatPreview.gw, heatPreview.gh);
    for (let i = 0; i < heatPreview.values.length; i++) {
      const c = heatColor((heatPreview.values[i] || 0) / 100);
      id.data.set(c, i * 4);
    }
    octx.putImageData(id, 0, 0);
    ctx.save();
    ctx.globalAlpha = im ? 0.62 : 0.85;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(off, ...area);
    ctx.restore();
  } else if (!im) {
    ctx.fillStyle = '#fff';
    ctx.font = `${13*dpr}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('暂无可用画面', W / 2, H / 2);
  }
}

function drawPlateSnapshot(canvas, key, heatPreview, redraw) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(300, Math.round((rect.width || 340) * dpr));
  const H = Math.max(140, Math.round((rect.height || 158) * dpr));
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, W, H);
  const k = Math.min(W / 16, H / 9);
  const dw = 16 * k, dh = 9 * k, dx = (W - dw) / 2, dy = (H - dh) / 2;
  plate().draw(ctx, key, dx, dy, dw, dh, redraw);
  if (heatPreview && Array.isArray(heatPreview.values) && heatPreview.gw && heatPreview.gh) {
    const off = document.createElement('canvas');
    off.width = heatPreview.gw; off.height = heatPreview.gh;
    const octx = off.getContext('2d');
    const id = octx.createImageData(heatPreview.gw, heatPreview.gh);
    for (let i = 0; i < heatPreview.values.length; i++) id.data.set(heatColor((heatPreview.values[i] || 0) / 100), i * 4);
    octx.putImageData(id, 0, 0);
    const iw = Math.round(dw * 0.3), ih = Math.round(iw * heatPreview.gh / heatPreview.gw);
    const ix = dx + dw - iw - 6 * dpr, iy = dy + 6 * dpr;
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,.82)';
    ctx.fillRect(ix - 3 * dpr, iy - 3 * dpr, iw + 6 * dpr, ih + 18 * dpr);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, ix, iy, iw, ih);
    ctx.fillStyle = '#fff';
    ctx.font = `${9 * dpr}px -apple-system, "PingFang SC", sans-serif`;
    ctx.fillText('热力 · 合成参数', ix, iy + ih + 11 * dpr);
    ctx.restore();
  }
  const tag = canvas.parentElement?.querySelector('.p-snap-aigc');
  if (tag) tag.textContent = 'AI 摄影示意 · 指标来自合成参数';
}

function fmtTime(iso) {
  try { return new Date(iso).toLocaleTimeString('zh-CN', { hour12: false }); } catch { return '—'; }
}

function render() {
  const d = S.data;
  if (!d) return;
  const activeAlerts = (d.alerts || []).filter((a) => a.dispatch && a.status === 'confirmed_by_human' && a.fieldStatus !== 'eased');
  const filteredAlerts = S.postFilter === 'all'
    ? activeAlerts
    : activeAlerts.filter((a) => a.dispatch.patrolPost === S.postFilter);

  const dispatchEl = $('#dispatchList');
  if (filteredAlerts.length) {
    dispatchEl.innerHTML = filteredAlerts.map((a) => {
      const disp = a.dispatch;
      const statusText = a.fieldStatusText || disp?.statusText || (disp ? '限流指令已下发 · 待现场处置' : '风险提示待响应（可直接回传现场核查）');
      const inst = disp?.instruction || '请核查点位实时聚集情况，视情引导外围分流、保持通道畅通';
      const postName = disp?.patrolPost || (a.pointId === 'bagong' ? '巴公房子广场执勤岗' : a.pointId === 'gate' ? '黎黄陂路出入口卡口岗' : '黎黄陂路步行街执勤岗');
      const eased = a.fieldStatus === 'eased';
      return `
        <article class="p-card ${esc(a.level)}" data-alert-card="${esc(a.id)}" data-dispatch="${esc(a.dispatch.id)}">
          <div class="p-card-top">
            <div>
              <div class="p-title">${esc(a.pointName)}</div>
              <div class="p-sub">${esc(postName)} · ${esc(a.id)} · 更新 ${fmtTime(a.updatedAt)}</div>
            </div>
            <span class="p-lv ${esc(a.level)}">${esc(a.levelText)}</span>
          </div>
          <div class="p-status-pill${eased ? ' eased' : ''}">${esc(statusText)}</div>
          <div class="p-inst${disp ? '' : ' standby'}">${disp ? '指挥席指令：' : '执勤关注：'}${esc(inst)}</div>
          <div class="p-snap-wrap">
            <canvas class="p-snap" data-snap-alert="${esc(a.id)}"></canvas>
            <div class="p-snap-tag">热力快照 · ${esc(a.latest?.roiName || '主区域')}</div>
            <div class="p-snap-aigc">${a.latest?.sampleFile ? 'AI生成 · 合成热力快照' : '内存推理热力快照'}</div>
          </div>
          <div class="p-metrics">
            <div class="p-metric"><b>${a.latest?.count ?? 0} 人</b><span>识别人数</span></div>
            <div class="p-metric"><b>${Number(a.latest?.density ?? 0).toFixed(2)}</b><span>密度 人/㎡</span></div>
            <div class="p-metric"><b>${a.frames ?? 1} 帧</b><span>持续观测</span></div>
          </div>
          <div class="p-actions">
            <button class="p-act p-act-control" type="button" data-fb="one_way_control" data-id="${esc(a.id)}">已设卡单向通行</button>
            <button class="p-act p-act-ease" type="button" data-fb="crowd_easing" data-id="${esc(a.id)}">客流平稳回落</button>
          </div>
          <div class="p-note-row">
            <input type="text" maxlength="80" placeholder="补充现场情况（如：已设锥桶分流）" data-note-for="${esc(a.id)}">
            <button type="button" data-fb="custom" data-id="${esc(a.id)}">回传</button>
          </div>
        </article>`;
    }).join('');
  } else {
    dispatchEl.innerHTML = `
      <div class="p-card">
        <div class="p-card-top">
          <div>
            <div class="p-title">当前暂无待处置限流指令</div>
            <div class="p-sub">街面执勤组保持常态巡查，指挥席派岗后将自动弹窗并推送热力快照</div>
          </div>
          <span class="p-lv blue">执勤待命</span>
        </div>
        <div class="p-inst standby">黎黄陂路步行街口 / 巴公房子广场双点位已连接，可随时接收指挥席限流疏导指令并回传现场情况。</div>
      </div>`;
  }

  const pts = (d.pointCards || []).filter((p) => S.postFilter === 'all' || p.patrolPost === S.postFilter);
  $('#pointList').innerHTML = pts.map((p) => `
    <article class="p-card ${esc(p.level)}">
      <div class="p-card-top">
        <div>
          <div class="p-title">${esc(p.pointName)}</div>
          <div class="p-sub">${esc(p.patrolPost)} · ${p.hasLiveFrame ? '最近一次分析' : '参考态势预览'}</div>
        </div>
        <span class="p-lv ${esc(p.level)}">${p.hasLiveFrame ? esc(p.levelText) : '待分析'}</span>
      </div>
      <div class="p-snap-wrap">
        <canvas class="p-snap" data-snap-point="${esc(p.pointId)}"></canvas>
        <div class="p-snap-tag">${p.hasLiveFrame ? `全图 ${p.count} 人 · 主区 ${Number(p.density).toFixed(2)} 人/㎡` : '点位示例 · 暂无观测'}</div>
        <div class="p-snap-aigc">${p.sampleFile ? (p.hasLiveFrame ? 'AI 生成 · 合成热力预览' : 'AI 生成 · 合成点位示例') : '匿名热力分布'}</div>
      </div>
      <div class="p-muted">${p.hasLiveFrame ? esc(p.trendMsg) : '尚未分析当前点位，示例不代表现场人数。'}</div>
    </article>`).join('');

  $('#logList').innerHTML = (d.ledger || []).slice(0, 12).map((e) => `
    <div class="p-log"><b>${esc(e.actionText)}</b> · ${esc(e.pointName)} · ${esc(e.operator)}（${fmtTime(e.at)}）${e.note ? `<br><span class="p-muted">${esc(e.note)}</span>` : ''}</div>
  `).join('') || '<div class="p-muted">暂无执勤回传记录</div>';

  // 绘制每张热力快照 Canvas
  for (const a of filteredAlerts) {
    const cv = document.querySelector(`[data-snap-alert="${a.id}"]`);
    if (cv) drawSnapshot(cv, { sampleFile: a.latest?.sampleFile, heatPreview: a.latest?.heatPreview });
  }
  for (const p of pts) {
    const cv = document.querySelector(`[data-snap-point="${p.pointId}"]`);
    if (cv) drawSnapshot(cv, { sampleFile: p.sampleFile, heatPreview: p.heatPreview });
  }
}

const sending = new Set();
async function sendFeedback(alertId, action) {
  if (sending.has(alertId)) return;
  const unit = $('#unitInput').value.trim() || '执勤组-A1';
  localStorage.setItem('patrol_unit', unit);
  const noteInput = document.querySelector(`[data-note-for="${alertId}"]`);
  const note = noteInput ? noteInput.value.trim() : '';
  if (action === 'custom' && !note) return toast('请先输入现场回传说明');
  sending.add(alertId);
  try {
    const r = await api(`/api/alerts/${alertId}/field-feedback`, {
      body: {
        action: action === 'custom' ? note : action,
        operator: unit,
        dispatchId: document.querySelector(`[data-alert-card="${alertId}"]`)?.dataset.dispatch,
        patrolPost: $('#postSel').value === 'all' ? undefined : $('#postSel').value,
        note,
      },
    });
    if (noteInput) noteInput.value = '';
    const b10 = r.board10?.ok ? '（统一看板已收原事件摘要）' : '（已留存在本单）';
    toast(`已回传「${r.feedback.text}」${b10}`);
    await refresh();
  } catch (e) {
    toast('回传结果未确认，请刷新核对台账。');
  } finally {
    sending.delete(alertId);
  }
}

async function refresh() {
  try {
    const d = await api('/api/patrol');
    if (!d || !Array.isArray(d.alerts)) throw Error();
    $('#dispatchList').inert = false;
    S.data = d;
    $('#connBadge').textContent = '本地同步在线';
    render();
  } catch (e) {
    $('#connBadge').textContent = '等待重连';
    $('#dispatchList').inert = true;
    if (!S.data) $('#dispatchList').textContent = '尚未取得限流指令，请检查连接后刷新。';
  }
}

function init() {
  $('#unitInput').value = localStorage.getItem('patrol_unit') || '执勤组-A1';
  $('#postSel').addEventListener('change', (e) => { S.postFilter = e.target.value; render(); });
  $('#refreshBtn').addEventListener('click', refresh);
  $('#dispatchList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fb]');
    if (btn) sendFeedback(btn.dataset.id, btn.dataset.fb);
  });
  refresh();
  setInterval(() => {
    if (!document.hidden) refresh();
  }, 2500);
}

init();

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
