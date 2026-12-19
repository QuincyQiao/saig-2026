window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
// 平安街区 · 大客流风险提示看板（原生 JS + Canvas，零外部依赖）
import {
  analyzeFrame, densityGrid, heatColor, levelMeta, footPoint, pointInPolygon, validateThresholds,
  REVIEW_LABEL, DEFAULT_THRESHOLDS, roiAreaM2, levelFor,
} from './js/core.mjs';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LEVEL_COLOR = { blue: '#2563EB', yellow: '#EAB308', orange: '#EA580C', red: '#DC2626' };

const SHORT_POINT_NAME = {
  bagong: '巴公房子广场',
  lihuangpi: '黎黄陂路街口',
  gate: '黎黄陂路出入口',
  upload: '现场上传',
};

const DEFAULT_POST_BY_POINT = {
  bagong: '巴公房子广场执勤岗',
  lihuangpi: '黎黄陂路步行街执勤岗',
  gate: '黎黄陂路出入口卡口岗',
  upload: '街面机动疏导岗',
};

const S = {
  points: {}, pointId: 'bagong', thresholds: structuredClone(DEFAULT_THRESHOLDS), samples: [],
  img: null, imgIsSynthetic: false, currentSample: null, boxes: [], det: null, flow: null, trend: null,
  mode: 'select', draft: [], drag: null, heatOn: true, heatAlpha: 0.55, boxOn: true, heatCanvas: null, busy: false,
  lanUrl: '', dispatchTargetAlert: null, alertsCache: [],
};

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

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600);
}

const point = () => S.points[S.pointId];

// ---------------- AI 摄影演练画面（仅品牌站注入 window.StreetPlate 时启用） ----------------
// 只替换内置合成样例的「展示层」：计数、热力、区域统计仍取自原合成样例的检测结果，
// 上传/相机画面不替换，原始像素与检测接口不受影响。可随时切回「算法图层」核对人体框与热力。
S.algoLayer = false;
const plate = () => (typeof window !== 'undefined' && window.StreetPlate) || null;
function plateKeyFor(file) {
  const it = S.samples.find((x) => x.file === file);
  if (!it) return null;
  const n = +it.gtCount || 0;
  if (it.scene === 'gate') return n >= 21 ? 'river' : 'busy';
  if (n <= 8) return 'quiet';
  if (n <= 24) return 'busy';
  return it.scene === 'lihuangpi' ? 'river' : 'crowd';
}
function photoMode() {
  return !!(plate() && S.img && S.imgIsSynthetic && S.currentSample && !S.algoLayer && S.mode !== 'edit' && plateKeyFor(S.currentSample));
}
function syncPlateUi() {
  const sp = plate();
  const wrap = document.getElementById('canvasWrap');
  if (!sp || !wrap) return;
  let btn = document.getElementById('plateLayerBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button'; btn.id = 'plateLayerBtn';
    btn.style.cssText = 'position:absolute;right:10px;top:10px;z-index:3;font:600 12px/1 -apple-system,"PingFang SC",sans-serif;padding:7px 10px;border-radius:8px;border:1px solid rgba(15,23,42,.18);background:rgba(255,255,255,.94);color:#0F172A;cursor:pointer';
    btn.addEventListener('click', () => { S.algoLayer = !S.algoLayer; syncPlateUi(); draw(); });
    const note = document.createElement('div');
    note.id = 'plateNote';
    note.style.cssText = 'position:absolute;left:10px;bottom:10px;z-index:3;max-width:70%;font:12px/1.45 -apple-system,"PingFang SC",sans-serif;padding:5px 9px;border-radius:7px;background:rgba(15,23,42,.72);color:#fff;pointer-events:none';
    note.textContent = 'AI 摄影示意画面 · 人数/密度/热力指标来自合成样例参数，非真实监控';
    wrap.append(btn, note);
  }
  const usable = !!(S.img && S.imgIsSynthetic && S.currentSample && plateKeyFor(S.currentSample));
  btn.hidden = !usable;
  btn.textContent = photoMode() ? '切到算法图层核对' : (S.mode === 'edit' ? '人工修正中 · 算法图层' : '切回 AI 摄影画面');
  btn.disabled = usable && S.mode === 'edit';
  document.getElementById('plateNote').hidden = !photoMode();
}

// ---------------- 初始化 ----------------
async function init() {
  const [health, pts, th, samples] = await Promise.all([api('/api/health'), api('/api/points'), api('/api/thresholds'), api('/api/samples')]);
  S.lanUrl = new URL('./', location.href).href;
  const eb = $('#engineBadge');
  eb.textContent = health.vision?.available ? '本地计数就绪' : '样例计数就绪';
  eb.classList.add('ok');
  delete pts.points.upload; S.points = pts.points; S.thresholds = th.thresholds; S.samples = samples.items;
  const sel = $('#pointSel');
  sel.innerHTML = Object.values(S.points).map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  sel.value = S.pointId;
  renderPointTabs();
  renderSamples();
  renderThresholds();
  renderPointCfg();
  await Promise.all([refreshAlerts(), refreshTrend()]);
  bind();
  if (health.stillCamera) import('/camera/station.mjs').then(({mount}) => mount({
    task:1, anchor:$('#drop'), analyze:async (shot, first, step) =>
      analyzeUpload(shot.file, {resetFlow:first, captureStepSec:step})
  })).catch(() => toast('相机入口未就绪，仍可选择本机照片。'));
  resize();

  const q = new URLSearchParams(location.search);
  if (q.get('seq')) await playSequence();
  else if (q.get('acc')) { openDrawer(); await runAccuracy(); }
  else {
    const requested = S.samples.find(x=>x.file === q.get('sample'));
    const start = requested || defaultSample(S.pointId);
    if (start) await analyzeSample(start.file, {resume:true});
    else $('#statusLine').textContent = '当前点位没有可供分析的画面。';
  }

  // 定期同步街面执勤回传状态（与 patrol.html 保持闭环同步）
  setInterval(() => {
    if (!document.hidden) refreshAlerts().catch(() => { $('#patrolSyncTag').textContent='更新中断，正在重连'; });
  }, 3000);
}

function renderPointTabs() {
  $('#pointTabs').innerHTML = Object.values(S.points).map((p) => `
    <button type="button" class="point-tab${p.id === S.pointId ? ' on' : ''}" data-point-tab="${esc(p.id)}">${esc(SHORT_POINT_NAME[p.id] || p.name)}</button>
  `).join('');
}

function cleanSceneLabel(it) {
  return String(it.densityLabel || it.file).replace(/（.*?）/g, '').trim();
}

function renderSamples() {
  const groups = {};
  for (const it of S.samples) (groups[it.sceneName] ||= []).push(it);

  // 首屏：去评测感，不展示 GT 真值人数
  $('#sampleList').innerHTML = Object.entries(groups).map(([g, items]) => `<div class="sample-group">${esc(g)}</div>` + items.map((it) => {
    const lv = levelFor({ count: it.gtCount, density: null }, S.thresholds);
    return `
      <div class="sample${S.currentSample === it.file ? ' on' : ''}" data-file="${esc(it.file)}">
        <span>${esc(cleanSceneLabel(it))}</span>
        <span class="lv-dot lv-${esc(lv)}" title="对应态势等级"></span>
      </div>`;
  }).join('')).join('');

  // 右上角「验收与自测」抽屉内保留完整 GT 样本列表
  $('#gtSampleList').innerHTML = Object.entries(groups).map(([g, items]) => `<div class="sample-group">${esc(g)}</div>` + items.map((it) => `
    <div class="sample${S.currentSample === it.file ? ' on' : ''}" data-file="${esc(it.file)}">
      <span>${esc(it.densityLabel)}</span><span class="gt">标注 ${it.gtCount} 人</span>
    </div>`).join('')).join('');
}

function renderPointCfg() {
  const p = point();
  $('#pointHint').textContent = `${p.rois.length} 个重点区域 · ${p.lines.length} 条出入口计数线 · 覆盖约 ${p.frameAreaM2} ㎡`;
  $('#frameArea').value = p.frameAreaM2;
}

function renderThresholds() {
  for (const k of ['yellow', 'orange', 'red']) {
    $(`#th-${k}-count`).value = S.thresholds[k].count;
    $(`#th-${k}-density`).value = S.thresholds[k].density;
  }
}

// ---------------- 分析与本地重算 ----------------
function localAnalysis() { return analyzeFrame(S.boxes, point(), S.thresholds); }

function renderStats() {
  const a = localAnalysis();
  const meta = levelMeta(a.level);
  const card = $('#levelCard');
  card.className = `level-card lv-${a.level}`;
  $('#lvName').textContent = meta.text;
  $('#kTotal').textContent = S.boxes.length;
  $('#kRoi').textContent = a.primary.count;
  $('#kDensity').textContent = a.primary.density.toFixed(2);
  const c = S.flow?.cumulative || { in: 0, out: 0 };
  $('#kFlow').textContent = `${c.in} / ${c.out}`;
  const p = point();
  $('#roiList').innerHTML = p.rois.length ? a.rois.map((r, i) => `
    <div class="roi">
      <div><b>${esc(r.name)}</b> <span class="tag ${r.level}">${levelMeta(r.level).name}</span></div>
      <div class="meta">${r.count} 人 · ${r.density.toFixed(2)} 人/㎡</div>
      <div class="inputs">
        <input data-roi-name="${i}" value="${esc(p.rois[i].name)}" maxlength="24" title="区域名称">
        <input data-roi-area="${i}" type="number" min="0" step="1" value="${p.rois[i].areaM2 || ''}" placeholder="${roiAreaM2(p.rois[i], p.frameAreaM2)}" title="实地面积 ㎡（留空按画面比例推算）">
        <button class="del" data-roi-del="${i}" title="删除区域">✕</button>
      </div>
    </div>`).join('') : '<div class="muted">未设置区域：按整帧统计。用「绘制区域」在画面上圈定。</div>';
  const focus=a.rois.find(r=>r.level===a.level)||a.primary;
  reviewMetrics(!S.preview && S.imgIsSynthetic && S.currentSample && S.det ? {count:focus.count,density:focus.density} : null);
  return a;
}

function setResult(r) {
  S.trendTicket++; S.det = r.detection; S.boxes = r.detection.boxes; S.flow = r.flow; S.trend = r.trend;
  const a = renderStats();
  const d = r.detection;
  const parts = [
    `点位：${SHORT_POINT_NAME[r.pointId] || r.pointName}`,
    `识别 ${d.count} 人`,
    `主区域密度 ${a.primary.density.toFixed(2)} 人/㎡`,
    r.events?.length ? `本帧穿越：进 ${r.flow.frame.in} / 出 ${r.flow.frame.out}` : '',
    `提示级别：${levelMeta(a.level).text}（${REVIEW_LABEL}）`,
  ].filter(Boolean);
  if (d.warning) parts.push('请核对画面清晰度，必要时人工修正');
  $('#statusLine').textContent = parts.join(' ｜ ');
  buildHeat(); draw(); drawTrend();
  refreshAlerts().catch(()=>{ $('#patrolSyncTag').textContent='更新中断，正在重连'; });
}

let frameTicket = 0, sequenceTicket = 0;
S.trendTicket = 0;
function defaultSample(pointId) {
  const list = S.samples.filter(x=>x.pointId===pointId);
  return list.find(x=>x.frameIndex===0) || list.find(x=>x.densityLabel==='拥挤') || list[0];
}
function clearFrame(message) {
  S.boxes=[]; S.det=null; S.img=null; S.imgIsSynthetic=false; S.flow=null; S.heatCanvas=null;
  reviewMetrics(null);
  $('#aigcTag').classList.remove('show');
  $('#emptyTip').classList.remove('hide');
  $('#emptyTip').textContent=message;
  $('#statusLine').textContent=message;
  for (const id of ['kRoi','kDensity','kFlow','kTotal','lvName']) {
    const el = document.getElementById(id);
    if(el) el.textContent='—';
  }
  $('#retryFrame').hidden=true;
  draw();
}
async function analyzeSample(file, extra = {}, inSequence = false) {
  const it = S.samples.find(s=>s.file===file);
  if (!it) return;
  if (!inSequence) sequenceTicket++;
  if (S.pointId !== it.pointId) switchPoint(it.pointId, {skipDefaultLoad:true});
  const ticket = ++frameTicket;
  S.currentSample = file;
  clearFrame('正在核对当前画面…');
  renderSamples();
  try {
    const img = await loadImage(`/samples/${file}`);
    if(ticket!==frameTicket)return;
    const r = await api('/api/analyze', {body:{pointId:it.pointId, sample:file, ...extra}});
    if(ticket!==frameTicket)return;
    showFrame(img,true);
    setResult(r);
    return true;
  } catch {
    if(ticket!==frameTicket)return;
    clearFrame('当前画面或计数暂不可用，请重试。');
    $('#retryFrame').hidden=false;
    $('#retryFrame').onclick=()=>analyzeSample(file,{...extra,resume:true});
    return false;
  }
}

function analyzeUpload(){toast('公开版仅支持合成样例')}

function showFrame(im,synthetic) {
  S.img = im; S.imgIsSynthetic = synthetic;
  $('#emptyTip').classList.add('hide');
  $('#aigcTag').classList.toggle('show', synthetic);
}
function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('图片加载失败'));
    im.src = src;
  });
}

function switchPoint(id, { skipDefaultLoad = false } = {}) {
  if (!skipDefaultLoad) sequenceTicket++;
  frameTicket++; S.currentSample=null;
  S.pointId = id; $('#pointSel').value = id;
  S.boxes = []; S.det = null; S.flow = null; S.img = null; S.draft = [];
  $('#emptyTip').classList.remove('hide'); $('#aigcTag').classList.remove('show');
  renderPointTabs(); renderPointCfg(); renderStats(); draw(); refreshTrend();
  if (!skipDefaultLoad) {
    const current=defaultSample(id);
    if (current) analyzeSample(current.file,{resume:true});
    else clearFrame('请先选择要分析的画面');
  }
}

// ---------------- 画布 ----------------
const cv = $('#cv');
const ctx = cv.getContext('2d');

function resize() {
  const r = cv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  const t = $('#trend'); const tr = t.getBoundingClientRect();
  t.width = Math.round(tr.width * dpr); t.height = Math.round(tr.height * dpr);
  draw(); drawTrend();
}

function viewRect() {
  const W = cv.width, H = cv.height;
  const iw = S.img ? S.img.naturalWidth : 16, ih = S.img ? S.img.naturalHeight : 9;
  const k = Math.min(W / iw, H / ih);
  const w = iw * k, h = ih * k;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}
const toPx = (p, v = viewRect()) => [v.x + p[0] * v.w, v.y + p[1] * v.h];
function toNorm(ev) {
  const r = cv.getBoundingClientRect(); const dpr = cv.width / r.width; const v = viewRect();
  const x = ((ev.clientX - r.left) * dpr - v.x) / v.w, y = ((ev.clientY - r.top) * dpr - v.y) / v.h;
  return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
}

function buildHeat() {
  const iw = S.img?.naturalWidth || 1280, ih = S.img?.naturalHeight || 720;
  const gw = 128, gh = Math.max(8, Math.round(128 * ih / iw));
  const g = densityGrid(S.boxes, { gw, gh });
  const off = document.createElement('canvas'); off.width = gw; off.height = gh;
  const oc = off.getContext('2d'); const id = oc.createImageData(gw, gh);
  for (let i = 0; i < g.grid.length; i++) { const c = heatColor(g.grid[i]); id.data.set(c, i * 4); }
  oc.putImageData(id, 0, 0);
  S.heatCanvas = off;
}

function draw() {
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#F6F8FA'; ctx.fillRect(0, 0, cv.width, cv.height);
  syncPlateUi();
  if (!S.img) return;
  const v = viewRect(); const dpr = window.devicePixelRatio || 1;
  const photo = photoMode();
  if (photo) plate().draw(ctx, plateKeyFor(S.currentSample), v.x, v.y, v.w, v.h, () => draw());
  else ctx.drawImage(S.img, v.x, v.y, v.w, v.h);
  if (!photo && S.heatOn && S.heatCanvas && S.boxes.length) {
    ctx.save(); ctx.globalAlpha = S.heatAlpha; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(S.heatCanvas, v.x, v.y, v.w, v.h); ctx.restore();
  }
  const p = point(); const a = localAnalysis();
  p.rois.forEach((roi, i) => {
    const lv = a.rois[i]?.level || 'blue'; const col = LEVEL_COLOR[lv];
    ctx.beginPath(); roi.polygon.forEach((q, j) => { const [x, y] = toPx(q, v); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath();
    ctx.fillStyle = col + '1A'; ctx.fill(); ctx.lineWidth = 2 * dpr; ctx.strokeStyle = col; ctx.setLineDash([8 * dpr, 5 * dpr]); ctx.stroke(); ctx.setLineDash([]);
    roi.polygon.forEach((q) => { const [x, y] = toPx(q, v); ctx.fillStyle = '#fff'; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, y, 4.5 * dpr, 0, 7); ctx.fill(); ctx.stroke(); });
    const [lx, ly] = toPx(roi.polygon[0], v);
    label(`${roi.name} · ${a.rois[i]?.count ?? 0} 人 · ${(a.rois[i]?.density ?? 0).toFixed(2)} 人/㎡`, lx + 6 * dpr, ly + 18 * dpr, col);
  });
  if (S.boxOn && !photo) {
    ctx.lineWidth = 1.5 * dpr;
    for (const b of S.boxes) {
      const [x, y] = toPx([b.x, b.y], v); const w = b.w * v.w, h = b.h * v.h;
      const inside = !p.rois.length || p.rois.some((r) => pointInPolygon(footPoint(b), r.polygon));
      ctx.strokeStyle = b.manual ? '#7C3AED' : inside ? '#0F766E' : '#94A3B8';
      ctx.strokeRect(x, y, w, h);
      if (w > 18 * dpr) { ctx.font = `${9 * dpr}px -apple-system, sans-serif`; ctx.fillStyle = ctx.strokeStyle; ctx.fillText(String(b.id).replace(/^P0*/,''), x + 1, y - 2 * dpr); }
    }
  }
  const fl = S.flow?.byLine || [];
  p.lines.forEach((ln) => {
    const [ax, ay] = toPx(ln.a, v), [bx, by] = toPx(ln.b, v);
    ctx.lineWidth = 3 * dpr; ctx.strokeStyle = '#7C3AED'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    [[ax, ay], [bx, by]].forEach(([x, y]) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 5 * dpr, 0, 7); ctx.fill(); ctx.stroke(); });
    const mx = (ax + bx) / 2, my = (ay + by) / 2; const len = Math.hypot(bx - ax, by - ay) || 1;
    let nx = -(by - ay) / len, ny = (bx - ax) / len; if (ln.invert) { nx = -nx; ny = -ny; }
    const L = 28 * dpr;
    ctx.beginPath(); ctx.moveTo(mx - nx * L, my - ny * L); ctx.lineTo(mx + nx * L, my + ny * L); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(mx + nx * L, my + ny * L);
    ctx.lineTo(mx + nx * (L - 9 * dpr) - ny * 6 * dpr, my + ny * (L - 9 * dpr) + nx * 6 * dpr);
    ctx.lineTo(mx + nx * (L - 9 * dpr) + ny * 6 * dpr, my + ny * (L - 9 * dpr) - nx * 6 * dpr); ctx.closePath(); ctx.fillStyle = '#7C3AED'; ctx.fill();
    const c = fl.find((f) => f.lineId === ln.id) || { in: 0, out: 0 };
    label(`${ln.name}  进 ${c.in} ↓ / 出 ${c.out} ↑`, Math.min(ax, bx) + 4 * dpr, Math.min(ay, by) - 8 * dpr, '#7C3AED');
  });
  if (S.draft.length) {
    ctx.strokeStyle = '#0F172A'; ctx.lineWidth = 2 * dpr; ctx.beginPath();
    S.draft.forEach((q, j) => { const [x, y] = toPx(q, v); j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
    S.draft.forEach((q) => { const [x, y] = toPx(q, v); ctx.fillStyle = '#0F172A'; ctx.beginPath(); ctx.arc(x, y, 4 * dpr, 0, 7); ctx.fill(); });
  }
}

function label(text, x, y, color) {
  const dpr = window.devicePixelRatio || 1;
  ctx.font = `600 ${11 * dpr}px -apple-system, "PingFang SC", sans-serif`;
  const w = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(x - 3 * dpr, y - 12 * dpr, w + 6 * dpr, 16 * dpr);
  ctx.fillStyle = color; ctx.fillText(text, x, y);
}

function hitHandle(n) {
  const p = point(); const v = viewRect(); const [px, py] = toPx(n, v); const R = 10 * (window.devicePixelRatio || 1);
  for (let i = 0; i < p.rois.length; i++) for (let j = 0; j < p.rois[i].polygon.length; j++) {
    const [x, y] = toPx(p.rois[i].polygon[j], v); if (Math.hypot(x - px, y - py) < R) return { kind: 'roi', i, j };
  }
  for (let i = 0; i < p.lines.length; i++) for (const e of ['a', 'b']) {
    const [x, y] = toPx(p.lines[i][e], v); if (Math.hypot(x - px, y - py) < R) return { kind: 'line', i, e };
  }
  return null;
}

function onDown(ev) {
  if (!S.img) return;
  const n = toNorm(ev);
  if (S.mode === 'select') { S.drag = hitHandle(n); return; }
  if (S.mode === 'roi') {
    if (S.draft.length >= 3) {
      const v = viewRect(); const [x0, y0] = toPx(S.draft[0], v); const [x1, y1] = toPx(n, v);
      if (Math.hypot(x1 - x0, y1 - y0) < 12 * (window.devicePixelRatio || 1)) return finishRoi();
    }
    S.draft.push(n); draw(); return;
  }
  if (S.mode === 'line') {
    S.draft.push(n);
    if (S.draft.length === 2) {
      const p = point();
      p.lines.push({ id: `line-${Date.now() % 100000}`, name: `计数线${p.lines.length + 1}`, a: S.draft[0], b: S.draft[1], invert: false });
      S.draft = []; toast('计数线已添加：箭头指向为「进」方向，记得保存区域配置'); renderPointCfg();
    }
    draw(); return;
  }
  if (S.mode === 'edit') manualEdit(n);
}

function finishRoi() {
  if (S.draft.length < 3) return;
  const p = point();
  p.rois.push({ id: `roi-${Date.now() % 100000}`, name: `区域${p.rois.length + 1}`, polygon: S.draft, areaM2: 0 });
  S.draft = []; renderPointCfg(); renderStats(); draw(); toast('区域已闭合：可在右侧填写实地面积，记得保存');
}

function onMove(ev) {
  if (!S.drag) return;
  const n = toNorm(ev); const p = point();
  if (S.drag.kind === 'roi') p.rois[S.drag.i].polygon[S.drag.j] = n; else p.lines[S.drag.i][S.drag.e] = n;
  renderStats(); draw();
}
function onUp() { if (S.drag) { S.drag = null; toast('已调整（本地即时重算），点击「保存区域配置」持久化'); } }

function manualEdit(n) {
  const hit = S.boxes.findIndex((b) => n[0] >= b.x && n[0] <= b.x + b.w && n[1] >= b.y && n[1] <= b.y + b.h);
  if (hit >= 0) S.boxes.splice(hit, 1);
  else {
    const hs = S.boxes.map((b) => b.h).sort((a, b) => a - b); const ws = S.boxes.map((b) => b.w).sort((a, b) => a - b);
    const h = hs.length ? hs[hs.length >> 1] : 0.12, w = ws.length ? ws[ws.length >> 1] : 0.04;
    S.boxes.push({ id: 'M', x: n[0] - w / 2, y: n[1] - h * 0.15, w, h, confidence: 1, manual: true });
  }
  scheduleManualSubmit(); buildHeat(); renderStats(); draw();
}
function scheduleManualSubmit() {
  clearTimeout(scheduleManualSubmit.h);
  scheduleManualSubmit.h = setTimeout(async () => {
    try {
      const r = await api('/api/analyze', { body: { pointId: S.pointId, boxes: S.boxes } });
      setResult(r); toast('人工修正已提交并重新统计');
    } catch (e) { toast(e.message); }
  }, 900);
}

// ---------------- 趋势图 ----------------
async function refreshTrend() {
  const ticket = ++S.trendTicket;
  const next = await api(`/api/trend/${S.pointId}`).catch(()=>null);
  if(ticket!==S.trendTicket)return;
  S.trend = next;
  drawTrend();
}

function drawTrend() {
  const c = $('#trend'); const g = c.getContext('2d'); const W = c.width, H = c.height; const dpr = window.devicePixelRatio || 1;
  g.clearRect(0, 0, W, H);
  const t = S.trend;
  $('#trendMethod').textContent = t?.ok ? `每分钟变化 ${t.slopePerMin > 0 ? '+' : ''}${t.slopePerMin} 人/分钟` : '';
  const msg = $('#trendMsg');
  if (!t?.ok) { msg.textContent = t?.reason || '暂无数据'; return; }
  msg.textContent = `${t.message}（${REVIEW_LABEL}）`;
  msg.classList.toggle('is-red', t.eta?.red != null);
  msg.classList.toggle('is-orange', t.eta?.red == null && t.eta?.orange != null);
  const hist = t.history.slice(-15); const t0 = hist[hist.length - 1].t;
  const xs = (tt) => (tt - t0) / 60000;
  const minX = Math.min(-5, xs(hist[0].t)), maxX = 10;
  const vals = [...hist.map((h) => h.value), ...t.points.map((p) => p.hi), t.thresholdCounts.red * 1.08];
  const maxY = Math.max(10, ...vals) * 1.05;
  const L = 36 * dpr, R = 12 * dpr, T = 10 * dpr, B = 22 * dpr;
  const X = (x) => L + ((x - minX) / (maxX - minX)) * (W - L - R);
  const Y = (y) => H - B - (y / maxY) * (H - T - B);
  g.font = `${10 * dpr}px -apple-system, sans-serif`; g.fillStyle = '#64748B'; g.strokeStyle = '#E2E8F0'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = (maxY / 4) * i; g.beginPath(); g.moveTo(L, Y(y)); g.lineTo(W - R, Y(y)); g.stroke(); g.fillText(String(Math.round(y)), 4 * dpr, Y(y) + 3 * dpr); }
  for (let x = Math.ceil(minX / 5) * 5; x <= maxX; x += 5) {
    const txt = x === 0 ? '现在' : `${x > 0 ? '+' : ''}${x}分`;
    const tw = g.measureText(txt).width;
    g.fillText(txt, Math.min(W - R - tw, X(x) - tw / 2), H - 6 * dpr);
  }
  for (const [k, col] of [['orange', '#EA580C'], ['red', '#DC2626']]) {
    const v = t.thresholdCounts[k]; g.strokeStyle = col; g.setLineDash([5 * dpr, 4 * dpr]); g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke(); g.setLineDash([]);
    g.fillStyle = col; g.fillText(`${k === 'red' ? '红' : '橙'} ${v}`, W - R - 34 * dpr, Y(v) - 3 * dpr);
  }
  g.strokeStyle = '#CBD5E1'; g.beginPath(); g.moveTo(X(0), T); g.lineTo(X(0), H - B); g.stroke();
  g.fillStyle = 'rgba(15,118,110,.12)'; g.beginPath(); g.moveTo(X(0), Y(hist[hist.length - 1].value));
  t.points.forEach((p) => g.lineTo(X(p.minute), Y(p.hi))); [...t.points].reverse().forEach((p) => g.lineTo(X(p.minute), Y(p.lo))); g.closePath(); g.fill();
  g.strokeStyle = '#0F172A'; g.lineWidth = 2 * dpr; g.beginPath(); hist.forEach((h, i) => (i ? g.lineTo(X(xs(h.t)), Y(h.value)) : g.moveTo(X(xs(h.t)), Y(h.value)))); g.stroke();
  hist.forEach((h) => { g.fillStyle = '#0F172A'; g.beginPath(); g.arc(X(xs(h.t)), Y(h.value), 2.2 * dpr, 0, 7); g.fill(); });
  g.strokeStyle = '#0F766E'; g.setLineDash([6 * dpr, 4 * dpr]); g.beginPath(); g.moveTo(X(0), Y(hist[hist.length - 1].value));
  t.points.forEach((p) => g.lineTo(X(p.minute), Y(p.value))); g.stroke(); g.setLineDash([]);
  for (const [k, col] of [['orange', '#EA580C'], ['red', '#DC2626']]) {
    const e = t.eta?.[k]; if (e == null || e === 0) continue;
    g.fillStyle = col; g.beginPath(); g.arc(X(e), Y(t.thresholdCounts[k]), 4 * dpr, 0, 7); g.fill();
  }
}

// ---------------- 风险提示、人工复核与派岗疏导 ----------------
async function refreshAlerts() {
  const [a, l] = await Promise.all([api('/api/alerts'), api('/api/ledger')]);
  $('#patrolSyncTag').textContent = '街面回传已更新';
  S.alertsCache = a.alerts;
  const fmt = (s) => new Date(s).toLocaleTimeString('zh-CN', { hour12: false });
  $('#alertList').innerHTML = a.alerts.slice(0, 12).map((x) => {
    const pending = x.status === 'pending_review';
    const canDispatch = x.status === 'pending_review' || x.status === 'confirmed_by_human';
    const ops = pending
      ? `<button class="btn btn-sm btn-primary" data-review="confirm" data-id="${esc(x.id)}">人工复核确认</button>
         <button class="btn btn-sm btn-teal" data-dispatch-open="${esc(x.id)}">派岗限流疏导</button>
         <button class="btn btn-sm" data-review="false_positive" data-id="${esc(x.id)}">标注误报</button>
         <button class="btn btn-sm" data-review="dismiss" data-id="${esc(x.id)}">解除提示</button>`
      : x.status === 'confirmed_by_human'
        ? `${canDispatch ? `<button class="btn btn-sm btn-teal" data-dispatch-open="${esc(x.id)}">${x.dispatch ? '追加派岗指令' : '派岗限流疏导'}</button>` : ''}
           <button class="btn btn-sm" data-review="dismiss" data-id="${esc(x.id)}">解除提示</button>`
        : '';
    const patrolHtml = x.dispatch || x.fieldStatusText
      ? `<div class="patrol-pill${x.fieldStatus === 'eased' ? ' eased' : ''}">街面联动：${esc(x.dispatch?.patrolPost || '街面执勤岗')} · ${esc(x.fieldStatusText || x.dispatch?.statusText || '已派岗')}</div>`
      : '';
    return `<div class="alert ${esc(x.level)}">
      <div class="hd"><span>${esc(x.levelText)}</span><span class="muted">第 ${esc(x.id.replace(/^A0*/,''))} 件</span></div>
      <div class="bd">${esc(x.pointName)} · ${esc(x.latest.roiName)} ${x.latest.count} 人 · ${x.latest.density} 人/㎡<br>持续 ${x.frames} 帧 · 更新 ${fmt(x.updatedAt)}</div>
      <div class="st ${pending ? '' : 'done'}">${esc(x.statusText)}${x.reviewedBy ? ` · ${esc(x.reviewedBy)}` : ''}</div>
      ${patrolHtml}
      <div class="ops">${ops}</div></div>`;
  }).join('') || '<div class="muted">暂无风险提示</div>';
  $('#ledgerList').innerHTML = l.ledger.slice(0, 20).map((e) => `<div>${fmt(e.at)} · ${esc(e.operator)} · <b>${esc(e.actionText)}</b> · ${esc(e.alertId)}（${esc(e.levelText)}）</div>`).join('') || '<div class="muted">暂无人工处置记录</div>';
}

async function review(id, action) {
  const operator = $('#operator').value.trim();
  if (!operator) return toast('请先填写值班席位');
  localStorage.setItem('operator', operator);
  try {
    await api(`/api/alerts/${id}/review`, { body: { action, operator, humanConfirmed: true } });
    toast('已写入处置台账（人工操作）'); refreshAlerts();
  } catch (e) { toast(e.message); }
}

function openDispatchModal(alertId) {
  const a = S.alertsCache.find((x) => x.id === alertId);
  if (!a) return;
  S.dispatchTargetAlert = a;
  const post = DEFAULT_POST_BY_POINT[a.pointId] || '街面机动疏导岗';
  $('#dispatchMeta').textContent = `${a.pointName} · ${a.levelText} · 当前 ${a.latest.count} 人（${a.latest.density} 人/㎡）`;
  $('#dispatchPost').value = post;
  $('#dispatchInst').value = a.level === 'red'
    ? `立即在${SHORT_POINT_NAME[a.pointId] || a.pointName}设卡实施只出不进、单向通行限流，引导客流向外围分流`
    : `启动外围分段控流与单向通行引导，现场劝导打卡滞留人群快速通行`;
  $('#dispatchNote').value = '';
  $('#dispatchModal').showModal();
}

async function submitDispatch() {
  const a = S.dispatchTargetAlert;
  if (!a) return;
  const operator = $('#operator').value.trim();
  if (!operator) return toast('请先填写值班席位');
  localStorage.setItem('operator', operator);
  try {
    const r = await api(`/api/alerts/${a.id}/dispatch`, {
      body: {
        operator,
        patrolPost: $('#dispatchPost').value,
        instruction: $('#dispatchInst').value.trim(),
        note: $('#dispatchNote').value.trim(),
        humanConfirmed: true,
      },
    });
    $('#dispatchModal').close();
    const b10 = r.board10?.ok ? '（统一看板已收摘要）' : '（本单已记录，统一看板未回执）';
    toast(`限流指令已下发至 ${r.dispatch.patrolPost}${b10}`);
    refreshAlerts();
  } catch (e) { toast(e.message); }
}

// ---------------- 抽屉与双端二维码 ----------------
function openDrawer() {
  $('#evalDrawer').classList.add('open');
  $('#evalDrawer').setAttribute('aria-hidden', 'false');
  $('#drawerBackdrop').classList.add('open');
}
function closeDrawer() {
  $('#evalDrawer').classList.remove('open');
  $('#evalDrawer').setAttribute('aria-hidden', 'true');
  $('#drawerBackdrop').classList.remove('open');
}

async function openQrModal() {
  let base = S.lanUrl || new URL('./', location.href).href;
  try {
    const h = await api('/api/health');
    if (new URL('./',location.href).pathname === '/' && ['127.0.0.1','localhost'].includes(location.hostname) && h?.lanUrl) base = h.lanUrl;
  } catch {}
  const target = new URL('patrol.html', base).href;
  const mobilePage = document.createElement('a');
    mobilePage.href = target;
    mobilePage.textContent='在本机打开街面端';
    mobilePage.target='_blank'; mobilePage.rel='noopener';
    $('#qrUrl').replaceChildren(mobilePage);
  if (window.SAIG_QR_SVG) {
    $('#qrCanvas').innerHTML = window.SAIG_QR_SVG(target, { border: 2, label: '街面执勤限流端二维码' });
  }
  $('#qrModal').showModal();
}

// ---------------- 事件绑定 ----------------
function bind() {
  window.addEventListener('resize', resize);
  window.addEventListener('beforeprint', resize);
  window.addEventListener('afterprint', () => requestAnimationFrame(resize));
  $('#operator').value = localStorage.getItem('operator') || '值班席-01';
  $('#pointSel').addEventListener('change', (e) => switchPoint(e.target.value));
  $('#pointTabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-point-tab]');
    if (b) switchPoint(b.dataset.pointTab);
  });
  for (const listEl of [$('#sampleList'), $('#gtSampleList')]) {
    listEl.addEventListener('click', (e) => {
      const el = e.target.closest('.sample');
      if (el) analyzeSample(el.dataset.file).catch((x) => toast(x.message));
    });
  }
  $('#fileInput').addEventListener('change', (e) => { if (e.target.files[0]) analyzeUpload(e.target.files[0]); e.target.value = ''; });
  const drop = $('#drop');
  for (const t of [drop, $('#canvasWrap')]) {
    t.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    t.addEventListener('dragleave', () => drop.classList.remove('over'));
    t.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) analyzeUpload(f); });
  }
  $('#modeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    S.mode = b.dataset.mode; S.draft = [];
    document.querySelectorAll('#modeSeg button').forEach((x) => x.classList.toggle('on', x === b));
    cv.classList.toggle('cursor-crosshair', S.mode !== 'select'); draw();
  });
  cv.addEventListener('mousedown', onDown);
  cv.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  cv.addEventListener('dblclick', () => { if (S.mode === 'roi') finishRoi(); });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { S.draft = []; closeDrawer(); draw(); }
    if (e.key === 'Enter' && S.mode === 'roi') finishRoi();
  });
  $('#invertLine').addEventListener('click', () => { point().lines.forEach((l) => (l.invert = !l.invert)); draw(); toast('已反转进/出方向，记得保存'); });
  $('#clearShapes').addEventListener('click', () => { point().rois = []; point().lines = []; renderPointCfg(); renderStats(); draw(); });
  $('#saveShapes').addEventListener('click', savePoint);
  $('#frameArea').addEventListener('change', (e) => { point().frameAreaM2 = Math.max(1, +e.target.value || 1); renderStats(); draw(); });
  $('#roiList').addEventListener('change', (e) => {
    const p = point();
    if (e.target.dataset.roiName != null) p.rois[+e.target.dataset.roiName].name = e.target.value;
    if (e.target.dataset.roiArea != null) p.rois[+e.target.dataset.roiArea].areaM2 = Math.max(0, +e.target.value || 0);
    renderStats(); draw();
  });
  $('#roiList').addEventListener('click', (e) => { const i = e.target.dataset.roiDel; if (i != null) { point().rois.splice(+i, 1); renderPointCfg(); renderStats(); draw(); } });
  $('#heatOn').addEventListener('change', (e) => { S.heatOn = e.target.checked; draw(); });
  $('#heatAlpha').addEventListener('input', (e) => { S.heatAlpha = e.target.value / 100; draw(); });
  $('#boxOn').addEventListener('change', (e) => { S.boxOn = e.target.checked; draw(); });
  document.querySelectorAll('.th-table input').forEach((inp) => inp.addEventListener('input', () => {
    const th = readThresholds(); const errs = validateThresholds(th);
    $('#thMsg').textContent = errs.length ? errs[0] : '预览中（未保存）';
    if (!errs.length) { S.preview=true; S.thresholds = th; renderStats(); draw(); }
  }));
  $('#saveTh').addEventListener('click', async () => {
    try {
      const r = await api('/api/thresholds', { method: 'PUT', body: { thresholds: readThresholds() } });
      S.preview=false; S.thresholds = r.thresholds; $('#thMsg').textContent = '已保存，已即时重算'; renderStats(); draw(); refreshTrend();
    } catch (e) { $('#thMsg').textContent = e.message; }
  });
  $('#resetTh').addEventListener('click', () => { S.preview=true; S.thresholds = structuredClone(DEFAULT_THRESHOLDS); renderThresholds(); renderStats(); draw(); $('#thMsg').textContent = '已恢复默认（未保存）'; });
  $('#alertList').addEventListener('click', (e) => {
    const rev = e.target.closest('[data-review]');
    if (rev) return review(rev.dataset.id, rev.dataset.review);
    const disp = e.target.closest('[data-dispatch-open]');
    if (disp) return openDispatchModal(disp.dataset.dispatchOpen);
  });
  $('#playSeq').addEventListener('click', playSequence);
  $('#rerun').addEventListener('click', async () => {
    if (!S.lastUpload || S.pointId !== 'upload') return toast('请先拖入一张现场图片');
    try {
      const r = await api('/api/analyze', { body: { pointId: 'upload', image: S.lastUpload, tiles: +$('#tilesSel').value, mode: $('#modeSel').value } });
      setResult(r);
    } catch (e) { toast(e.message); }
  });
  $('#runAcc').addEventListener('click', runAccuracy);
  $('#resetDemo').addEventListener('click', async () => {
    if (!confirm('确认重置演示数据？将恢复默认区域/阈值并清空风险提示与台账。')) return;
    await api('/api/demo/reset', { body: {} }); location.reload();
  });

  $('#drawerBtn').addEventListener('click', openDrawer);
  $('#drawerClose').addEventListener('click', closeDrawer);
  $('#drawerBackdrop').addEventListener('click', closeDrawer);
  $('#qrBtn').addEventListener('click', openQrModal);
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(resize).observe($('#canvasWrap'));
  $('#qrClose').addEventListener('click', () => $('#qrModal').close());
  $('#dispatchClose').addEventListener('click', () => $('#dispatchModal').close());
  $('#dispatchConfirm').addEventListener('click', submitDispatch);
}

function readThresholds() {
  const o = {};
  for (const k of ['yellow', 'orange', 'red']) o[k] = { count: +$(`#th-${k}-count`).value, density: +$(`#th-${k}-density`).value };
  return o;
}

async function savePoint() {
  const p = point();
  try {
    const r = await api(`/api/points/${p.id}`, { method: 'PUT', body: { rois: p.rois, lines: p.lines, frameAreaM2: p.frameAreaM2 } });
    S.points[p.id] = r.point; renderPointCfg(); renderStats(); draw(); refreshTrend(); toast('区域配置已保存');
  } catch (e) { toast(e.message); }
}

async function playSequence() {
  if (S.busy) return; S.busy = true;
  const run = ++sequenceTicket;
  const frames = S.samples.filter((s) => s.scene === 'gate').sort((a, b) => a.frameIndex - b.frameIndex);
  try {
    for (const f of frames) {
      if(run!==sequenceTicket || !await analyzeSample(f.file,f.frameIndex===0?{resetFlow:true}:{},true)) return;
      await new Promise(r=>setTimeout(r,matchMedia('(prefers-reduced-motion: reduce)').matches ? 180 : 1100));
    }
    if(run!==sequenceTicket||!S.flow)return;
    toast(`序列播放完毕：累计 进 ${S.flow.cumulative.in} / 出 ${S.flow.cumulative.out}`);
  } catch { toast('序列未完成，请重试'); } finally {S.busy = false;}
}

async function runAccuracy() {
  $('#accResult').textContent = '正在核对样例…';
  const r = await api('/api/accuracy').catch(()=>null);
  if(!r){$('#accResult').textContent='暂未取得结果，请重新核对。';return;}
  $('#accResult').innerHTML = `<div class="${r.passed ? 'pass' : 'warn'}">${r.samples} 张 · 平均相对误差 ${(r.mape * 100).toFixed(1)}% · 最大 ${(r.maxError * 100).toFixed(1)}% · ${r.passed ? '✓ 全部 ≤10%' : ''}</div>
  <table><tr><th>样本</th><th>标注</th><th>检测</th><th>误差</th></tr>${r.rows.map((x) => `<tr><td>${esc(S.samples.find(a=>a.file===x.file)?.densityLabel || '样例')}</td><td>${x.gt}</td><td>${x.pred}</td><td>${(x.error * 100).toFixed(0)}%</td></tr>`).join('')}</table>`;
}

init().catch(() => {
  $('#statusLine').textContent = '点位信息加载失败，请重试。';
  $('#retryFrame').hidden=false;
  $('#retryFrame').onclick=()=>location.reload();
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
  const sample=`关注区域 ${input.count} 人，密度 ${+input.density.toFixed(2)} 人/㎡。`;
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

function frameAnswer(text) {
  if(!S.imgIsSynthetic || !S.currentSample || !S.det || S.preview) return '请先选一张已检测的合成样例。现场图片仅在本机处理。';
  const a=localAnalysis();
  const region=a.rois.find(r=>r.level===a.level)||a.primary;
  const rule=S.thresholds[a.level],count=region.count,density=region.density;
  const why=!rule?'人数和密度都未到黄色门槛。':[
    count>=rule.count?'人数达到 '+rule.count+' 人':'',
    density>=rule.density?'密度达到 '+rule.density+' 人/平方米':''
  ].filter(Boolean).join('，')+'。';
  const intro=`全画面 ${a.total} 人。${a.rois.length>1?'等级最高区域':'统计区域'} ${count} 人，密度 ${density.toFixed(2)} 人/平方米，${levelMeta(a.level).text}。`;
  if(/进出|进了|出去了|入口|出口|累计/.test(text)){
    const c=S.flow?.cumulative;
    return c?`当前累计进 ${c.in} 人、出 ${c.out} 人。跨线计数与单帧区域人数分别统计。`:'还没有连续的进出记录，请先运行合成序列。';
  }
  if(/多少人|人数|为什么|分级|等级|密度|区域|阈值|门槛|最挤/.test(text)){
    const next=['yellow','orange','red'].find(k=>S.thresholds[k].count>count && S.thresholds[k].density>density);
    return intro+why+(next?`${levelMeta(next).name}色门槛为 ${S.thresholds[next].count} 人或 ${S.thresholds[next].density} 人/平方米。`:'请结合通行宽度人工复核。');
  }
  return intro+'请先核对拥挤区域与出入口是否重合，再看连续帧中的通行方向。';
}

// 共享通话控件按需挂载。只读当前合成样例，换图后重新取值。
{
  const panel=document.querySelector('.right .grow');
  function linkQuestion() {
    const field=panel?.querySelector('.saig-alert-question :is(textarea,input)');
    if(field)field.saigAnswer=frameAnswer;
  }
  if(panel){
    new MutationObserver(linkQuestion).observe(panel,{childList:true});
    linkQuestion();
  }
}
