/* 知序 · 顾问复核台
   档案队列 · 5 维 AI 就绪度雷达与评分矩阵 · 「到底该不该上 AI」裁决卡（预算敏感度重判 / 顾问调整留痕 / 签发）
   · 三项可落地智能体路线与价格依据 · 一键导出
   服务端接口：GET ./api/diagnoses · GET ./api/diagnoses/:id · POST ./api/diagnoses/:id/rejudge
              POST ./api/diagnoses/:id/override · POST ./api/diagnose · POST ./api/ai/judge */
(function () {
'use strict';
const D = window.DiagData, E = window.DiagEngine, R = window.DiagReport;
if (!D || !E || !R) return;
const measure=window.ZxMeasurement, paper=window.ZxPaper;
const esc = paper.esc, by = id => document.getElementById(id);
const app = by('app'), queue = by('aiConsultBar');
if (!app) return;

const CLIENT_ONLY = new URLSearchParams(location.search).get('role') === 'client';
const TOPICS = ['企业与行业', '团队规模', '业务痛点', '现有工具', '数据基础', '运维人员', 'AI 经验', '年度预算', '上线预期', '数据合规'];
const st = {
  records: [], active: null, activeId: null, tab: 'overview',
  draftDecision: null, draftReason: '', draftOperator: '',strict:false,
  budgetWan: null, aiSocket: false, offline: false, loaded: false,
  intake: {}, intakeStarted: Date.now(), oral: null, seen: new Set(), busy: false
};
const clone = o => JSON.parse(JSON.stringify(o || {}));
const pad2 = n => String(n).padStart(2, '0');

async function api(url, opts = {}) {
  const res = await fetch(url, { cache: 'no-store', ...opts, headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw Object.assign(new Error(data.error || '请求失败'),{status:res.status});
  return data;
}

/* ---------- 内联线性图标（stroke 1.65 · round） ---------- */
const ICON_PATHS = {
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  download: '<path d="M12 4v11"/><path d="M7 10.5l5 5 5-5"/><path d="M5 19.5h14"/>',
  doc: '<path d="M7 3.5h7l4 4V20a.5.5 0 01-.5.5h-10.5A.5.5 0 016.5 20V4a.5.5 0 01.5-.5z"/><path d="M13.5 3.5V8h4.5"/><path d="M9.5 12.5h5M9.5 16h5"/>',
  braces: '<path d="M8.5 4.5c-2 0-2.5 1-2.5 2.5v2.5c0 1.2-.8 2.5-2 2.5 1.2 0 2 1.3 2 2.5V17c0 1.5.5 2.5 2.5 2.5"/><path d="M15.5 4.5c2 0 2.5 1 2.5 2.5v2.5c0 1.2.8 2.5 2 2.5-1.2 0-2 1.3-2 2.5V17c0 1.5-.5 2.5-2.5 2.5"/>',
  print: '<path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="7" rx="1.5"/><path d="M7 14h10v6H7z"/>',
  pilot: '<path d="M5 19c3-1 5-3 6.5-6.5L17 7"/><path d="M13 7h4v4"/><circle cx="6.5" cy="17.5" r="1.6"/><path d="M4 21h16"/>',
  sop: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1"/><path d="M8.5 10.5l1.5 1.5 3-3"/><path d="M8.5 16h7"/>',
  blocks: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13.5v6M13.5 16.5h6"/>',
  alert: '<path d="M12 4l8.5 15h-17z"/><path d="M12 10v4"/><path d="M12 16.9v.1"/>',
  shield: '<path d="M12 3l7 3v5.5c0 4.3-3 7.7-7 9.5-4-1.8-7-5.2-7-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".9"/>',
  hand: '<path d="M8 13V6.5a1.5 1.5 0 013 0V12"/><path d="M11 11V5a1.5 1.5 0 013 0v6"/><path d="M14 11V6.5a1.5 1.5 0 013 0V14c0 3.6-2.4 6.5-6 6.5-2.6 0-4-1.2-5.3-3.3L4 14.4a1.4 1.4 0 012.3-1.6L8 15"/>',
  undo: '<path d="M9 14L4.5 9.5 9 5"/><path d="M4.5 9.5H14a5.5 5.5 0 010 11h-3"/>',
  spark: '<path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 16v4M16.5 18h4"/>',
  send: '<path d="M20 4L11 13"/><path d="M20 4l-6 16-3-7-7-3z"/>',
  radar: '<path d="M12 3.5l8 5.8-3 9.2H7l-3-9.2z"/><path d="M12 8.5l3.6 2.6-1.4 4.2H9.8l-1.4-4.2z"/>',
  route: '<circle cx="6" cy="6" r="2"/><circle cx="18" cy="18" r="2"/><path d="M8 6h7.5a3.5 3.5 0 010 7h-7a3.5 3.5 0 000 7H16"/>',
  scale: '<path d="M12 4v16M7 20h10"/><path d="M5 8h14"/><path d="M5 8l-2.5 6a2.5 2.5 0 005 0zM19 8l-2.5 6a2.5 2.5 0 005 0z"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M9 8.5l3 3.5 3-3.5M12 12v5M9.5 13.5h5"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 11-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  list: '<path d="M9 6.5h10.5M9 12h10.5M9 17.5h10.5"/><circle cx="5" cy="6.5" r=".9"/><circle cx="5" cy="12" r=".9"/><circle cx="5" cy="17.5" r=".9"/>',
  layers: '<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5"/><path d="M3.5 16.5L12 21l8.5-4.5"/>',
  chat: '<path d="M4.5 6.5A2 2 0 016.5 4.5h11a2 2 0 012 2v7a2 2 0 01-2 2H11l-4.5 4v-4a2 2 0 01-2-2z"/><path d="M8.5 10h7M8.5 12.8h4.5"/>'
};
function icon(name, cls) { return `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`; }

/* ---------- 中文业务标签（不在界面裸露任何技术枚举） ---------- */
const DECISIONS = {
  RECOMMEND_AI_PILOT: { short: '推荐试点', tone: 'pilot', icon: 'pilot', desc: '条件具备，按三项智能体分期试点' },
  FIX_SOP_FIRST: { short: '先理顺流程', tone: 'sop', icon: 'sop', desc: '先理顺流程与台账，再引入 AI' },
  HYBRID_LOW_CODE: { short: '分步试点', tone: 'hybrid', icon: 'blocks', desc: '先上一个高频低代码入口，分期扩展' }
};
const DECISION_KEYS = Object.keys(DECISIONS);
function decisionMeta(k) {
  return DECISIONS[k] || (k === 'NEED_ENTERPRISE_INFO'
    ? { short: '待补企业信息', tone: 'info', icon: 'alert', desc: '企业现状信息不足，需补充后研判' }
    : { short: '待研判', tone: 'info', icon: 'target', desc: '' });
}
const RISK_LABELS = {
  data_not_digitized: '关键数据未电子化',
  no_dedicated_it: '无专职 IT 运维',
  over_investment_risk: '投入与规模不匹配',
  budget_exceeded: '估算上限超出预算',
  insufficient_enterprise_context: '企业现状信息不足',
  patient_privacy_mask_required: '须先做隐私脱敏'
};
function riskLabel(f) {
  const s = String(f || '').trim();
  if (RISK_LABELS[s]) return RISK_LABELS[s];
  if (/^[a-z0-9_\-]+$/i.test(s)) return '实施风险（待人工确认）';
  return s;
}
function modelLabel(v) { return '访谈与成本测算' }
function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return `${d.getMonth() + 1}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
const clamp01 = v => Math.max(0, Math.min(1, Number(v) || 0));
const wanNum = v => Math.round(Number(v) * 10) / 10;

/* ---------- 5 维 AI 就绪度（基于引擎评分与问卷答案的透明换算） ---------- */
function clampScore(v) { return Math.max(10, Math.min(96, Math.round(v))); }
function levelOf(s) { return s >= 75 ? { t: '就绪', c: 'ok' } : s >= 58 ? { t: '可推进', c: 'mid' } : s >= 42 ? { t: '需补强', c: 'warn' } : { t: '短板', c: 'risk' }; }
function readiness5(res) {
  const dims=res.readiness.dims.map(d=>({...d,level:levelOf(d.score),lines:d.label.length>5?[d.label.slice(0,3),d.label.slice(3)]:[d.label]}))
  const overall=res.readiness.overall
  const sorted=dims.slice().sort((a,b)=>a.score-b.score)
  return {dims,overall,level:levelOf(overall),weakest:sorted[0],strongest:sorted.at(-1)}
}

function radarSvg(dims) {
  const W = 320, H = 240, cx = 160, cy = 126, r = 80, n = dims.length;
  const pt = (i, v) => { const ang = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + Math.cos(ang) * r * v, cy + Math.sin(ang) * r * v]; };
  const poly = vals => vals.map((v, i) => pt(i, v).map(x => x.toFixed(1)).join(',')).join(' ');
  const rings = [0.25, 0.5, 0.75, 1].map(v => `<polygon class="zx-radar-grid" points="${poly(dims.map(() => v))}"/>`).join('');
  const gate = `<polygon class="zx-radar-gate" points="${poly(dims.map(() => 0.6))}"/>`;
  const axes = dims.map((_, i) => { const [x, y] = pt(i, 1); return `<line class="zx-radar-axis" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join('');
  const shape = `<polygon class="zx-radar-shape" points="${poly(dims.map(d => d.score / 100))}"/>`;
  const dots = dims.map((d, i) => { const [x, y] = pt(i, d.score / 100); return `<circle class="zx-radar-dot is-${d.level.c}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2"/>`; }).join('');
  const labels = dims.map((d, i) => {
    const [x, y] = pt(i, 1.17);
    const anchor = Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end';
    const baseY = i === 0 ? y - 4 : (y > cy ? y + 6 : y + 2);
    const lines = d.lines.map((ln, k) => {
      const last = k === d.lines.length - 1;
      return `<tspan x="${x.toFixed(1)}" dy="${k ? 14 : 0}">${esc(ln)}${last ? `</tspan><tspan class="zx-radar-num" dx="5">${d.score}` : ''}</tspan>`;
    }).join('');
    return `<text class="zx-radar-lbl" x="${x.toFixed(1)}" y="${(baseY - (d.lines.length - 1) * 7).toFixed(1)}" text-anchor="${anchor}">${lines}</text>`;
  }).join('');
  return `<svg class="zx-radar" viewBox="0 0 ${W} ${H}" role="img" aria-label="5 维 AI 就绪度雷达图：${dims.map(d => d.label + ' ' + d.score + ' 分').join('，')}">${rings}${axes}${gate}${shape}${dots}${labels}</svg>`;
}

/* ---------- 本地预判（与服务端多因子推理同口径，用于预算敏感度即时反馈） ---------- */
function predictDecision(ans, r) {
  const paper = ans.data === 'paper', noIt = ans.team === 'none';
  const smallBig = ans.size === 'xs' && r.budget.max >= 150000;
  if ((paper && noIt) || smallBig) return 'FIX_SOP_FIRST';
  if (!r.budget.fits || noIt || ans.timeline === 't1') return 'HYBRID_LOW_CODE';
  return 'RECOMMEND_AI_PILOT';
}
function budgetWanOf(rec) {
  const c = Number(rec && rec.answers && rec.answers.budget && rec.answers.budget.custom);
  return c > 0 ? c : E.wan(rec.result.budget.max);
}

/* ---------- 离线兜底：服务端不可用时以本地引擎生成档案 ---------- */
function localRecord(ans, sample, idx) {
  const res = E.diagnose(ans, { sample });
  const dec = predictDecision(ans, res);
  res.metrics = window.ZxMetrics.calculate(sample?window.ZxMetrics.example(idx):{},!!sample);
  res.review = {strict:true,status:'pending',decision:dec,version:1};
  const now = new Date().toISOString();
  return {
    id: (sample ? 'sample-' + (idx + 1) : 'local-' + res.meta.id), strict:true,sample: Boolean(sample),
    companyName: res.company.name, industry: res.company.industry, createdAt: now, updatedAt: now,
    answers: clone(ans), result: res,
    aiVerdict: {
      decision: dec, verdict_label: DECISIONS[dec].desc, confidence: E.answeredCount(ans)/E.data.QUESTIONS.length,
      reasoning: '服务端暂不可用，由访谈信息按数据基础、运维人力、预算与上线周期给出初判；恢复连接后可重新研判。',
      evidence: [res.readiness.weakest.label + '为当前短板（' + res.readiness.weakest.score + ' 分）', '首年估算 ' + E.wanRange(res.totals.totalLo, res.totals.totalHi) + '，预算上限 ' + E.wan(res.budget.max) + ' 万元'],
      risk_flags: res.budget.fits ? [] : ['budget_exceeded'],
      suggested_action: '首期聚焦「' + res.agents[0].name + '」，按阶段验收后再扩展',
      model_source: 'local-reasoning-engine'
    },
    signOff: { status: 'pending' }
  };
}
function summaryOf(rec) {
  const v = rec.aiVerdict || {}, ov = v.human_override;
  return {
    id: rec.id, sample: rec.sample, companyName: rec.companyName, createdAt: rec.createdAt, updatedAt: rec.updatedAt || rec.createdAt,
    decision: (ov && ov.decision) || v.decision, signedOff: Boolean(rec.signOff && rec.signOff.status === 'signed'),
    hasOverride: Boolean(ov && ov.decision && ov.decision !== v.decision)
  };
}

/* ---------- 顶部连接状态 ---------- */
function setConn(text, tone) {
  const elx = by('backendStatus');
  if (!elx) return;
  elx.className = 'zx-conn is-' + (tone || 'ok');
  elx.innerHTML = `<i aria-hidden="true"></i><span>${esc(text)}</span>`;
}

/* ---------- 轻提示（不抢焦点、不阻断） ---------- */
let toastTimer = 0;
function toast(msg, tone) {
  let t = by('zxToast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'zxToast';
    t.className = 'zx-toast';
    t.setAttribute('role', 'status');
    t.setAttribute('aria-live', 'polite');
    document.body.appendChild(t);
  }
  t.className = 'zx-toast is-' + (tone || 'ok');
  t.innerHTML = icon(tone === 'warn' ? 'alert' : 'check') + `<span>${esc(msg)}</span>`;
  requestAnimationFrame(() => t.classList.add('is-on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 3200);
}

function hydrate(root) {
  requestAnimationFrame(() => {
    root.querySelectorAll('[data-scale]').forEach(n => { n.style.transform = `scaleX(${n.dataset.scale})`; });
    root.querySelectorAll('[data-left]').forEach(n => { n.style.left = (Number(n.dataset.left) * 100).toFixed(2) + '%'; });
    root.querySelectorAll('[data-width]').forEach(n => { n.style.width = (Number(n.dataset.width) * 100).toFixed(2) + '%'; });
  });
}
function isTyping() {
  const a = document.activeElement;
  return Boolean(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') && app.contains(a));
}

/* ---------- 档案队列 ---------- */
function renderQueue() {
  if (!queue) return;
  const chips = st.records.map(r => {
    const m = decisionMeta(r.decision), on = r.id === st.activeId;
    return `<button type="button" class="zx-qchip${on ? ' is-active' : ''}" data-load-rec="${esc(r.id)}" aria-pressed="${on}">
      <i class="zx-dot is-${m.tone}" aria-hidden="true"></i>
      <span class="zx-qchip-name">${esc(r.companyName || '未命名企业')}</span>
      <small>第 ${r.version||1} 版 · ${r.signedOff ? '已签发' : '待复核'}${r.sample ? ' · 样例' : ''}</small>
    </button>`;
  }).join('');
  queue.innerHTML = `<div class="zx-queue-in">
    <div class="zx-queue-label">${icon('list')}<b>档案队列</b><span class="zx-num">${st.records.length}</span></div>
    <label class="zx-index"><span>切换档案</span><select id="archiveSelect" aria-label="切换诊断档案">${st.records.map(r=>`<option value="${esc(r.id)}" ${r.id===st.activeId?'selected':''}>${esc(r.companyName)} · 第 ${r.version||1} 版 · ${r.signedOff?'已签发':'待复核'}${r.sample?' · 样例':''}</option>`).join('')}</select></label>
    <div class="zx-queue-list">${chips || '<span class="zx-queue-empty">暂无档案</span>'}</div>
    <button type="button" class="zx-icon-btn" id="refreshQueueBtn" aria-label="刷新档案队列" title="刷新">${icon('refresh')}</button>
  </div>`;
  by('archiveSelect').onchange=e=>selectRecord(e.target.value)
  const act = queue.querySelector('.zx-qchip.is-active');
  if (act && act.scrollIntoView) {
    const list = queue.querySelector('.zx-queue-list');
    if (list) list.scrollLeft = Math.max(0, act.offsetLeft - list.offsetLeft - 12);
  }
}

/* ---------- 工作台：抬头 + 标签页 ---------- */
function benchHead(rec) {
  const res = rec.result, r5 = readiness5(res);
  const signed = rec.signOff && rec.signOff.status === 'signed';
  const v = rec.aiVerdict || {}, ov = v.human_override && DECISIONS[v.human_override.decision] ? v.human_override : null;
  const fin = decisionMeta(ov ? ov.decision : v.decision);
  const phases = res.plan.phases.length;
  return `<div class="zx-head">
    <div class="zx-head-main">
      <div class="zx-kicker">
        <span class="zx-badge is-${fin.tone}">${icon(fin.icon)}${esc(fin.short)}</span>
        <span class="zx-badge ${signed ? 'is-ok' : 'is-wait'}">${signed ? icon('check') + '已签发' : '待复核签发'}</span>
        <span class="zx-badge is-line">${rec.sample ? '虚构样例' : '企业提交'}</span>
        <span class="zx-meta-id">第 ${rec.version||1} 版</span>
      </div>
      <h2>${esc(res.company.name)}</h2>
      <p class="zx-head-meta">${esc(res.company.industryLabel)} · ${esc(res.company.sizeLabel)} · 预算 ${esc(res.budget.label)} · 上线期望 ${esc(res.timeline.label)}${rec.createdAt ? ' · ' + esc(fmtTime(rec.createdAt)) : ''}</p>
    </div>
    <dl class="zx-kpis">
      <div><dt>AI 就绪指数</dt><dd><b>${r5.overall}</b><small>/100</small><span class="zx-lv is-${r5.level.c}">${r5.level.t}</span></dd></div>
      <div><dt>首年投入区间</dt><dd><b>${esc(E.wanRange(res.totals.totalLo, res.totals.totalHi))}</b></dd></div>
      <div><dt>首个上线</dt><dd><b>${res.timeline.firstLaunchLo}–${res.timeline.firstLaunchHi}</b><small>周</small></dd></div>
      <div><dt>总排期</dt><dd><b>${res.plan.totalWeeks}</b><small>周 · ${phases} 期</small></dd></div>
    </dl>
  </div>
  <div class="zx-tabbar">
    <div class="zx-tabs" role="tablist" aria-label="复核台视图">
      ${[['overview', '诊断总览', 'radar'], ['metrics','经营测算','scale'], ['report', '完整报告', 'doc'], ['intake', '10 问档案', 'list']].map(([k, t, ic]) =>
        `<button type="button" role="tab" class="zx-tab${st.tab === k ? ' is-on' : ''}" data-tab="${k}" aria-selected="${st.tab === k}">${icon(ic)}${t}</button>`).join('')}
    </div>
    <div class="zx-export" role="group" aria-label="导出诊断报告">
      <button type="button" class="zx-btn is-primary" id="download">${icon('download')}下载报告</button>
      <button type="button" class="zx-btn" id="exportMd">${icon('doc')}文本</button>
      <button type="button" class="zx-btn" id="exportJson">${icon('braces')}数据</button>
      <button type="button" class="zx-btn" id="print">${icon('print')}打印 A4</button>
    </div>
  </div>`;
}

/* ---------- 雷达 + 评分矩阵 ---------- */
function readinessCard(rec) {
  const r5 = readiness5(rec.result);
  const rows = r5.dims.map(d => `<tr title="${esc(d.finding)}">
      <th scope="row">${esc(d.label)}</th>
      <td class="zx-mcell"><span class="zx-mbar"><i class="is-${d.level.c}" data-scale="${(d.score / 100).toFixed(3)}"></i><em class="zx-mgate" aria-hidden="true"></em></span></td>
      <td class="zx-mnum">${d.score}</td>
      <td><span class="zx-lv is-${d.level.c}">${d.level.t}</span></td>
    </tr>`).join('');
  return `<section class="zx-card zx-ready" id="zxRadar" aria-labelledby="zxRadarTitle">
    <header class="zx-card-head"><h3 id="zxRadarTitle">${icon('radar')}AI 就绪度 · 5 维</h3><span class="zx-legend"><i class="zx-legend-gate"></i>参考线 60 分</span></header>
    <div class="zx-ready-body">
      <div class="zx-radar-wrap">${radarSvg(r5.dims)}</div>
      <table class="zx-matrix">
        <thead><tr><th scope="col">维度</th><th scope="col">评分</th><th scope="col" class="zx-mnum">分</th><th scope="col">判断</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="zx-ready-note"><b>短板</b>${esc(r5.weakest.label)}：${esc(r5.weakest.finding)}</p>
  </section>`;
}

/* ---------- 「到底该不该上 AI」裁决卡 ---------- */
function verdictCard(rec) {
  const v = rec.aiVerdict || {};
  const ov = v.human_override && DECISIONS[v.human_override.decision] ? v.human_override : null;
  const sign = rec.signOff || {}, signed = sign.status === 'signed';
  const serverDec = ov ? ov.decision : v.decision;
  const sel = st.draftDecision && DECISIONS[st.draftDecision] ? st.draftDecision : serverDec;
  const selMeta = decisionMeta(sel), aiMeta = decisionMeta(v.decision);
  const dirty = sel !== serverDec, overridden = sel !== v.decision;
  const conf = clamp01(v.confidence), pct = Math.round(conf * 100);
  const tiles = DECISION_KEYS.map(k => {
    const m = DECISIONS[k], on = k === sel;
    return `<button type="button" class="zx-dtile is-${m.tone}${on ? ' is-on' : ''}" data-override="${k}" aria-pressed="${on}">
      <span class="zx-dtile-ic">${icon(m.icon)}</span>
      <span class="zx-dtile-txt"><b>${m.short}</b><small>${m.desc}</small></span>
      ${k === v.decision ? '<em class="zx-dtile-ai">AI 研判</em>' : ''}
    </button>`;
  }).join('');
  const checkText = [v.verdict_label, v.reasoning, v.suggested_action, (v.evidence || []).join(' '), rec.result.summary, rec.result.agents.map(a => a.oneLine).join(' ')].join(' ');
  const hit = E.findPromise(checkText);
  const risks = (v.risk_flags || []).map(riskLabel);
  const evidence = (v.evidence || []).slice(0, 4);
  const label = overridden ? '顾问复核：' + selMeta.desc : (v.verdict_label || selMeta.desc);
  const ovWhen = ov ? fmtTime(ov.at || ov.signedOffAt) : '';
  const signState = dirty
    ? `${icon('hand')}调整草稿：AI 研判「${aiMeta.short}」→「${selMeta.short}」，签发后生效`
    : signed ? `${icon('check')}已签发「${esc(decisionMeta(sign.finalDecision || serverDec).short)}」并同步企业端` : `${icon('spark')}待顾问复核签发`;
  return `<section class="zx-card zx-verdict is-${selMeta.tone}" id="zxVerdict" aria-labelledby="zxVerdictTitle" data-record-id="${esc(rec.id)}" data-decision="${esc(sel)}">
    <header class="zx-card-head"><h3 id="zxVerdictTitle">${icon('target')}试点建议与签发</h3><span class="zx-badge is-line">${icon('chip')}${esc(modelLabel(v))}</span></header>
    <div class="zx-dtiles" role="group" aria-label="裁决结论（点选即人工调整草稿）">${tiles}</div>
    <div class="zx-vmain">
      <div class="zx-vlabel"><b>${esc(label)}</b>${overridden ? `<small>AI 原判：${esc(v.verdict_label || aiMeta.desc)}</small>` : ''}</div>
      <div class="zx-conf" hidden role="meter" aria-label="AI 置信度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
        <span>置信度</span><span class="zx-conf-track"><i data-scale="${conf.toFixed(3)}"></i></span><b>${pct}</b>
      </div>
    </div>
    ${v.reasoning ? `<p class="zx-reason">${esc(v.reasoning)}</p>` : ''}
    ${evidence.length ? `<ul class="zx-evidence" aria-label="研判依据">${evidence.map(e => `<li>${icon('check')}<span>${esc(e)}</span></li>`).join('')}</ul>` : ''}
    ${v.suggested_action ? `<p class="zx-next">${icon('arrow')}<span><b>下一步</b>${esc(v.suggested_action)}</span></p>` : ''}
    <div class="zx-checks">
      <span class="zx-check ${hit ? 'is-warn' : 'is-ok'}">${icon('shield')}${hit ? '检出疑似收益承诺，已拦截' : '不承诺收益'}</span>
      ${risks.length ? risks.map(t => `<span class="zx-chip is-warn">${icon('alert')}${esc(t)}</span>`).join('') : `<span class="zx-chip is-ok">${icon('check')}未发现高风险信号</span>`}
    </div>

    <div class="zx-sens" id="zxSens">
      <div class="zx-sens-head"><h4>${icon('scale')}预算敏感度</h4><span class="zx-sens-read" id="zxSensRead" aria-live="polite"></span></div>
      <div class="zx-sens-track" aria-hidden="true"><span class="zx-sens-band" id="zxSensBand"></span><span class="zx-sens-mark" id="zxSensMark"></span></div>
      <div class="zx-sens-axis" aria-hidden="true"><span>0</span><span id="zxSensBandTxt"></span><span id="zxSensMax"></span></div>
      <div class="zx-sens-ctrl">
        <input type="range" id="zxBudgetRange" min="1" step="0.5" aria-label="预算上限（万元）">
        <label class="zx-num"><input id="consultantBudgetInput" type="number" min="0.5" max="500" step="0.5" aria-label="预算上限（万元）"><span>万</span></label>
        <button type="button" class="zx-btn" id="rejudgeBudgetBtn">${icon('spark')}按此预算重判</button>
      </div>
    </div>

    <div class="zx-sign">
      <div class="zx-sign-state ${dirty ? 'is-draft' : signed ? 'is-ok' : 'is-wait'}">${signState}</div>
      <div class="zx-sign-row">
        <input id="overrideReasonInput" class="zx-input" maxlength="200" value="${esc(st.draftReason)}" placeholder="填写复核依据" aria-label="顾问复核说明">
        <input id="overrideOperatorInput" class="zx-input zx-op" maxlength="32" value="${esc(st.draftOperator)}" placeholder="复核顾问" aria-label="复核顾问署名">
      </div>
      <div class="zx-sign-actions">
        <label class="zx-confirm"><input type="checkbox" id="advisorCheck"> 本人已核对访谈和预算依据</label>
        <button type="button" class="zx-btn is-primary" id="signOffSyncBtn"  data-decision="${esc(sel)}">${icon('send')}签发并同步</button>
        ${(ov || dirty) ? `<button type="button" class="zx-btn is-quiet" id="overrideResetBtn" data-override="reset">${icon('undo')}恢复 AI 研判</button>` : ''}
      </div>
    </div>

    <ol class="zx-trail" aria-label="裁决留痕">
      <li class="is-ai"><i aria-hidden="true"></i><div><b>AI 研判 · ${esc(aiMeta.short)}</b><span>${esc(modelLabel(v))}${rec.createdAt ? ' · ' + esc(fmtTime(rec.createdAt)) : ''}</span></div></li>
      ${ov ? `<li class="is-human"><i aria-hidden="true"></i><div><b>顾问调整 · ${esc(decisionMeta(ov.decision).short)}</b><span>${esc(ov.operator || ov.by || '顾问')}${ovWhen ? ' · ' + esc(ovWhen) : ''} · 原判「${esc(decisionMeta(ov.original_decision || v.decision).short)}」${ov.reason ? ' · ' + esc(ov.reason) : ''}</span></div></li>` : ''}
      <li class="${signed ? 'is-ok' : 'is-wait'}"><i aria-hidden="true"></i><div><b>${signed ? '已签发并同步企业端' : '等待签发'}</b><span>${signed ? esc(sign.operator || '知序资深顾问') + ' · ' + esc(fmtTime(sign.signedOffAt)) + (sign.reason && !ov ? ' · ' + esc(sign.reason) : '') : '签发后企业端实时显示最终结论'}</span></div></li>
    </ol>
  </section>`;
}

/* ---------- 三项智能体路线 ---------- */
function agentsCard(rec) {
  const res = rec.result, total = Math.max(1, res.plan.totalWeeks);
  const phaseOf = idx => { const p = res.plan.phases.find(ph => ph.items.some(it => it.idx === idx)); return p ? p.no : 1; };
  const items = res.agents.map((ag, idx) => {
    const bar = (res.plan.bars || []).find(b => b.label === ag.name) || { start: 0, lo: ag.cost.weeks.lo, hi: ag.cost.weeks.hi };
    const yearTxt = ag.cost.yearHi > 0 ? E.wanRange(ag.cost.yearLo, ag.cost.yearHi) : '含于本地服务器';
    return `<li class="zx-agent">
      <span class="zx-agent-no">${pad2(idx + 1)}</span>
      <div class="zx-agent-body">
        <div class="zx-agent-top"><b class="zx-agent-name">${esc(ag.name)}</b><span class="zx-tag">${esc(ag.catLabel)}</span><span class="zx-tag is-phase">第 ${phaseOf(idx)} 期</span></div>
        <p class="zx-agent-line">${esc(ag.oneLine)}</p>
        <div class="zx-gantt" aria-label="排期：第 ${bar.start+1} 周起，${bar.lo}–${bar.hi} 周"><span class="zx-g-range" data-left="${(bar.start / total).toFixed(4)}" data-width="${(Math.min(bar.hi, total - bar.start) / total).toFixed(4)}"><span class="zx-g-solid" data-width="${(bar.lo / Math.max(1, bar.hi)).toFixed(4)}"></span></span></div>
        <dl class="zx-facts">
          <div><dt>工期</dt><dd>${ag.cost.weeks.lo}–${ag.cost.weeks.hi} 周</dd></div>
          <div><dt>建设</dt><dd>${esc(E.wanRange(ag.cost.buildLo, ag.cost.buildHi))}</dd></div>
          <div><dt>年运行</dt><dd>${esc(yearTxt)}</dd></div>
          <div><dt>人天</dt><dd>${E.dayStr ? esc(E.dayStr(ag.cost.daysLo)) : ag.cost.daysLo}–${E.dayStr ? esc(E.dayStr(ag.cost.daysHi)) : ag.cost.daysHi}</dd></div>
        </dl>
      </div>
    </li>`;
  }).join('');
  return `<section class="zx-card zx-agents" id="zxAgents" aria-labelledby="zxAgentsTitle">
    <header class="zx-card-head"><h3 id="zxAgentsTitle">${icon('route')}三项可落地智能体</h3><span class="zx-gantt-axis" aria-hidden="true"><span>第 1 周</span><span>第 ${total} 周</span></span></header>
    <ol class="zx-agent-list">${items}</ol>
  </section>`;
}

/* ---------- 价格依据与分期（区间有据可查） ---------- */
function pricingCard(rec) {
  const res = rec.result, rt = res.rates || D.DEFAULT_RATES;
  const roleAgg = ag => {
    const m = {};
    ag.cost.lines.forEach(l => { const k = l.roleLabel || (rt.roles[l.role] || {}).label || l.role; m[k] = m[k] || [0, 0]; m[k][0] += l.lo; m[k][1] += l.hi; });
    return Object.entries(m).map(([k, [lo, hi]]) => `${esc(k.replace(/工程师|顾问|实施/g, ''))} ${wanNum(lo)}–${wanNum(hi)}`).join(' · ');
  };
  const rows = res.agents.map((ag, i) => `<tr>
      <th scope="row"><span class="zx-agent-no is-sm">${pad2(i + 1)}</span>${esc(ag.name)}</th>
      <td>${roleAgg(ag)}</td>
      <td class="zx-mnum">${esc(E.wanRange(ag.cost.buildLo, ag.cost.buildHi))}</td>
      <td class="zx-mnum">${ag.cost.yearHi > 0 ? esc(E.wanRange(ag.cost.yearLo, ag.cost.yearHi)) : '—'}</td>
    </tr>`).join('');
  const roles = Object.values(rt.roles).map(r => `${esc(r.label)} ${esc(E.money(r.lo))}–${esc(E.money(r.hi))}`).join('　');
  const phases = res.plan.phases.map(p => `<li class="${p.hiOver ? 'is-over' : ''}"><b>第 ${p.no} 期</b><span>第 ${p.start+1}–${p.end} 周</span><span class="zx-mnum">${esc(E.wanRange(p.lo, p.hi))}</span><span>${p.items.map(it => esc(it.name) + (it.mode === 'mvp' ? '（最小可用版）' : '')).join('、')}</span>${p.hiOver ? '<em>上限超预算</em>' : ''}</li>`).join('');
  return `<section class="zx-card zx-pricing" aria-labelledby="zxPricingTitle">
    <header class="zx-card-head"><h3 id="zxPricingTitle">${icon('coin')}价格区间依据与分期</h3><span class="zx-sub">估算口径 · 供咨询立项参考</span></header>
    <div class="zx-table-wrap"><table class="zx-ptable">
      <thead><tr><th scope="col">智能体</th><th scope="col">人天构成（下限–上限）</th><th scope="col" class="zx-mnum">建设</th><th scope="col" class="zx-mnum">年运行</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><th scope="row">首年合计（含风险预留 ${rt.contingency.value}%）</th><td></td><td class="zx-mnum" colspan="2"><b>${esc(E.wanRange(res.totals.totalLo, res.totals.totalHi))}</b></td></tr></tfoot>
    </table></div>
    <p class="zx-basis"><b>单价表（元 / 人天）</b>${roles}　·　平台托管 ${esc(E.money(rt.platform.lo))}–${esc(E.money(rt.platform.hi))} / 个·月　·　云端服务 ${rt.tokenPrice.lo}–${rt.tokenPrice.hi} 元 / 百万计费单元　·　项目管理按建设人天 ${rt.pmRatio ? rt.pmRatio.value : 10}% 计</p>
    <ol class="zx-phases">${phases}</ol>
    <p class="zx-redline">${icon('shield')}本诊断不承诺任何收益、节省或增长数字；价格为假设单价表下的区间测算，对外承诺与资金动作均设人工复核节点。</p>
  </section>`;
}

/* ---------- 完整报告 ---------- */
function reportDoc(res) { return R.renderDocument(res).replace(' onclick="window.print()"','').replace('</head>',  '<style>.dl-bar{display:none!important}</style></head>'); }
function reportTab() {
  return `<div class="zx-report">
    <div class="zx-report-bar">
      <label class="zx-select">${icon('list')}<select id="jump" aria-label="跳至报告章节"><option>一页摘要</option><option>现状诊断</option><option>实施建议一</option><option>实施建议二</option><option>实施建议三</option><option>预算与排期</option><option>经营测算</option></select></label>
    </div>
    <iframe title="企业 AI 转型诊断报告" id="report" sandbox="allow-same-origin allow-modals"></iframe>
  </div>`;
}

/* ---------- 10 问档案（逐项调整后重新诊断） ---------- */
function intakeTab() {
  const a = st.intake || {};
  const done = E.answeredCount(a), ready = E.firstUnanswered(a) < 0;
  const items = D.QUESTIONS.map((q, n) => {
    const k = q.id, b = a[k];
    let options = D[q.options] || [], pre = '', extra = '';
    if (k === 'company') {
      options = D.INDUSTRIES;
      pre = `<input id="company" class="zx-input" maxlength="40" placeholder="企业名称或简称" value="${R.esc((b && b.name) || '')}" autocomplete="off" aria-label="企业名称">`;
    }
    if (k === 'pains') { const f = E.painOptions(a.company && a.company.industry); options = f.relevant.concat(f.others); extra = `<input id="painNote" class="zx-input" maxlength="200" value="${R.esc(a.painNote || '')}" placeholder="补充实际困难（选填）" aria-label="补充实际困难">`; }
    if (k === 'budget') extra = `<label class="zx-num is-wide"><span class="zx-num-pre">或填预算上限</span><input id="limit" type="number" min=".1" max="99999" step=".1" value="${R.esc((b && b.custom) || '')}" placeholder="例如 12.5" aria-label="预算上限（万元）"><span>万</span></label>`;
    const btns = options.map(o => {
      const on = k === 'company' ? (b && b.industry) === o.id : k === 'budget' ? (b && b.tier) === o.id : Array.isArray(b) ? b.includes(o.id) : o.id === b;
      return `<button type="button" class="zx-opt" data-q="${k}" data-opt="${o.id}" aria-pressed="${on}">${k === 'pains' && on ? `<em>${b.indexOf(o.id) + 1}</em>` : ''}${esc(o.label)}</button>`;
    }).join('');
    const answered = E.isAnswered(k, a);
    return `<li class="zx-q${answered ? ' is-done' : ''}">
      <div class="zx-q-head"><span class="zx-q-no">${answered ? icon('check') : pad2(n + 1)}</span><div><b>${esc(TOPICS[n])}</b><p>${esc(E.questionTitle(q, a))}</p></div></div>
      ${pre}<div class="zx-opts">${btns}</div>${extra}
    </li>`;
  }).join('');
  const oral = st.oral;
  const oralHtml = oral ? (() => {
    const m = decisionMeta(oral.decision), pct = Math.round(clamp01(oral.confidence) * 100);
    return `<div class="zx-oral-res is-${m.tone}">
      <div class="zx-oral-top"><span class="zx-badge is-${m.tone}">${icon(m.icon)}${esc(m.short)}</span><b>${esc(oral.verdict_label || '')}</b><span class="zx-oral-pct">待顾问核实</span></div>
      ${oral.reasoning ? `<p>${esc(oral.reasoning)}</p>` : ''}
      ${oral.inferredAnswers ? `<button type="button" class="zx-btn" id="applyInferred">${icon('arrow')}载入推断答案到 10 问</button>` : ''}
    </div>`;
  })() : '';
  return `<div class="zx-intake">
    <form id="oralJudgeForm" class="zx-oral" autocomplete="off">
      <label for="oralInput">${icon('chat')}口述快速初判</label>
      <div class="zx-oral-row">
        <input id="oralInput" class="zx-input" maxlength="400" placeholder="如：12 人手工小厂，纸质工单未电子化，想花 20 万上智能服务" aria-label="企业现状口述">
        <button type="submit" class="zx-btn" id="oralJudgeBtn">${icon('spark')}AI 初判</button>
      </div>
      <div id="oralVerdictMount">${oralHtml}</div>
    </form>
    <div class="zx-intake-head">
      <div><b>10 问档案</b><span class="zx-num">${done} / 10</span></div>
      <div class="zx-intake-actions">
        <button type="button" class="zx-btn is-quiet" id="intakeReset">${icon('undo')}还原当前档案</button>
        <button type="button" class="zx-btn is-primary" id="rebuild"${ready ? '' : ' disabled'}>${icon('spark')}按调整重新诊断</button>
      </div>
    </div>
    <ol class="zx-qs">${items}</ol>
  </div>`;
}

/* ---------- 渲染 ---------- */
function metricsTab(rec) {
  const m=rec.result.metrics
  return `<section class="zx-metric-page">
    <div class="zx-mheading"><div><h2>经营指标与试点测算</h2>
      <p>${rec.sample?'虚构样例，修改后仍标为样例。':'按同一业务环节、同一基准月填报。'} 缺少依据时不计算回报，保存后自动生成新版。</p></div>
      <button type="button" class="zx-btn" id="approvalRule" aria-pressed="${st.strict}" ${st.strict?'disabled':''}>${icon('shield')}${st.strict?'已开启人工审批':'需人工审批'}</button>
    </div>${measure.form(m)}${measure.verify(rec)}</section>`
}
async function reviseMetrics(metrics,key){
  const id=st.active.id
  const out=await api('./api/diagnoses/'+encodeURIComponent(id)+'/metrics',{method:'POST',body:JSON.stringify({metrics:metrics.values,idempotencyKey:key})})
  st.records=out.records
  setActive(out.record,{keepTab:true})
  window.dispatchEvent(new CustomEvent('saig:metrics-saved',{detail:out}))
  toast('指标已更新，第 '+out.record.version+' 版已归档','ok')
}
async function requireApproval(){
  if(st.strict||!confirm('开启后，所有未签发报告均需顾问本人核验后才能导出。此规则只能加严，确认开启？'))return
  try{
    await api('./api/approval',{method:'POST',body:JSON.stringify({required:true})})
    st.strict=true
    if(st.active){st.active.strict=true;st.active.result.review.strict=true}
    renderBench()
    window.dispatchEvent(new Event('saig:strict'))
  }catch(e){toast(e.message,'warn')}
}
function renderBench() {
  const rec = st.active;
  if (!rec || !rec.result) {
    app.innerHTML = `<div class="zx-empty">${st.loaded ? '暂无诊断档案，可在企业端发起一次诊断。' : '正在载入诊断档案…'}</div>`;
    return;
  }
  let body = '';
  if(st.tab==='metrics') body=metricsTab(rec);
  else if (st.tab === 'report') body = reportTab();
  else if (st.tab === 'intake') body = intakeTab();
  else body = `<div class="zx-insight"><div><span>行动建议</span><p>${esc(rec.result.pilotActions?.[0]||rec.result.readiness.weakest.finding)}</p></div><button class="zx-btn" type="button" data-tab="metrics">${rec.result.metrics?.complete?'查看测算依据':'录入经营指标'} ${icon('arrow')}</button></div><div class="zx-grid">
      <div class="zx-col">${readinessCard(rec)}${agentsCard(rec)}</div>
      <div class="zx-col">${verdictCard(rec)}</div>
    </div>${pricingCard(rec)}${measure.verify(rec)}`;
  app.innerHTML = benchHead(rec) + `<div class="zx-tabpanel" role="tabpanel">${body}</div>`;
  hydrate(app);
  if(st.tab==='metrics')measure.bind(app,rec.result.metrics,reviseMetrics)
  const held=(st.strict||rec.strict)&&rec.signOff?.status!=='signed'
  if(held){
    app.querySelectorAll('.zx-export button').forEach(b=>{b.disabled=true;b.title='须由顾问复核签发'})
    app.querySelector('.zx-export')?.insertAdjacentHTML('afterbegin','<small>签发后可导出</small>')
  }
  if (st.tab === 'overview') initSens();
  if (st.tab === 'report') {
    const f = by('report');
    if (f) f.srcdoc = reportDoc(rec.result);
  }
}

/* ---------- 预算敏感度（本地引擎即时重算，服务端 AI 落盘重判） ---------- */
function sensScaleMax() {
  const res = st.active.result;
  return Math.max(20, Math.ceil((res.totals.totalHi / 10000) * 1.5 / 5) * 5, Math.ceil((st.budgetWan || 0) / 5) * 5);
}
function initSens() {
  if (!st.active) return;
  const res = st.active.result;
  if (!(st.budgetWan > 0)) st.budgetWan = budgetWanOf(st.active);
  const max = sensScaleMax();
  const range = by('zxBudgetRange'), num = by('consultantBudgetInput');
  if (range) { range.max = String(max); range.value = String(st.budgetWan); }
  if (num) num.value = String(st.budgetWan);
  const band = by('zxSensBand');
  if (band) {
    band.style.left = (res.totals.totalLo / 10000 / max * 100).toFixed(2) + '%';
    band.style.width = (Math.max(0.6, (res.totals.totalHi - res.totals.totalLo) / 10000 / max * 100)).toFixed(2) + '%';
  }
  const bt = by('zxSensBandTxt'); if (bt) bt.textContent = '首年估算 ' + E.wanRange(res.totals.totalLo, res.totals.totalHi);
  const mx = by('zxSensMax'); if (mx) mx.textContent = max + ' 万';
  updateSens();
}
function updateSens() {
  if (!st.active) return;
  const val = Number(st.budgetWan);
  const read = by('zxSensRead'), mark = by('zxSensMark');
  if (!(val > 0)) { if (read) read.textContent = '请输入大于 0 的预算'; return; }
  const max = Number((by('zxBudgetRange') || {}).max) || sensScaleMax();
  if (mark) mark.style.left = Math.min(100, val / max * 100).toFixed(2) + '%';
  const ans = clone(st.active.answers);
  ans.budget = { tier: null, custom: val };
  let r;
  try { r = E.diagnose(ans); } catch (e) { return; }
  const dec = decisionMeta(predictDecision(ans, r));
  const p1 = r.plan.phases[0];
  const plan = r.budget.fits ? '三项可同批推进' : `需分 ${r.plan.phases.length} 期，首期 ${E.wanRange(p1.lo, p1.hi)}${p1.mvp ? '（最小可用版）' : ''}`;
  if (read) read.innerHTML = `<b>${wanNum(val)} 万</b>${esc(plan)}<span class="zx-badge is-${dec.tone}">本地预判 · ${esc(dec.short)}</span>`;
  const sens = by('zxSens');
  if (sens) sens.classList.toggle('is-over', !r.budget.fits);
}

/* ---------- 动作 ---------- */
function setActive(rec, opts = {}) {
  if (!rec) return;
  const changed = !st.active || st.active.id !== rec.id;
  st.active = rec;
  st.activeId = rec.id;
  st.seen.add(rec.id);
  if (changed) {
    st.draftDecision = null;
    st.draftReason = (rec.signOff && rec.signOff.reason) || (rec.aiVerdict && rec.aiVerdict.human_override && rec.aiVerdict.human_override.reason) || '';
    st.draftOperator=rec.signOff?.operator||'';
    st.budgetWan = budgetWanOf(rec);
    st.intake = clone(rec.answers);
    st.intakeStarted = Date.now();
    if (!opts.keepTab && st.tab === 'intake') st.tab = 'overview';
  }
  if (!st.records.some(r => r.id === rec.id)) st.records.unshift(summaryOf(rec));
  renderQueue();
  renderBench();
  window.dispatchEvent(new CustomEvent('saig:consultant-active', { detail: { id: rec.id, record: rec } }));
}

async function selectRecord(id) {
  if (!id) return;
  if (st.offline) { const rec = (st.localRecs || []).find(r => r.id === id); if (rec) setActive(rec); return; }
  try {
    const res = await api('./api/diagnoses/' + encodeURIComponent(id));
    setActive(res.record);
  } catch (err) { toast(err.message || '档案载入失败', 'warn'); }
}

function replaceSummary(rec) {
  const s = summaryOf(rec);
  const i = st.records.findIndex(r => r.id === rec.id);
  if (i >= 0) st.records[i] = { ...st.records[i], ...s }; else st.records.unshift(s);
}

async function signOff() {
  const rec = st.active;
  if (!rec || st.busy) return;
  const v = rec.aiVerdict || {};
  const dec = st.draftDecision || (v.human_override && v.human_override.decision) || v.decision;
  if(st.offline)return toast('未连接服务，不能签发','warn')
  if(!st.draftOperator.trim()||!st.draftReason.trim()||!by('advisorCheck')?.checked)return toast('请填写顾问姓名、复核依据并勾选确认','warn')
  const btn = by('signOffSyncBtn');
  st.busy = true;
  if (btn) { btn.disabled = true; btn.lastChild.textContent = '签发同步中…'; }
  try {
    let out;
    out = await api(`./api/diagnoses/${encodeURIComponent(rec.id)}/override`, {
      method:'POST',body:JSON.stringify({decision:dec,reason:st.draftReason.trim(),operator:st.draftOperator.trim(),confirmed:true,sha256:rec.sha256})
    })
    if (Array.isArray(out.records)) st.records = out.records; else replaceSummary(out.record);
    st.draftDecision = null;
    st.active = out.record;
    toast(`「${decisionMeta(dec).short}」已签发同步回企业端`, 'ok');
    renderQueue(); renderBench();
    window.dispatchEvent(new CustomEvent('saig:diagnosis-overridden', { detail: out }));
  } catch (err) {
    toast(err.message || '签发失败', 'warn');
    if (btn) { btn.disabled = false; btn.lastChild.textContent = '签发并同步'; }
  } finally { st.busy = false; }
}

async function resetOverride() {
  const rec = st.active;
  if (!rec) return;
  const v = rec.aiVerdict || {};
  if (!v.human_override) { st.draftDecision = null; renderBench(); return; }
  try {
    let out;
    if (st.offline) {
      delete v.human_override;
      rec.signOff = { status: 'pending' };
      out = { ok: true, record: rec };
    } else {
      out = await api(`./api/diagnoses/${encodeURIComponent(rec.id)}/override`, { method: 'POST', body: JSON.stringify({ action: 'reset' }) });
    }
    if (Array.isArray(out.records)) st.records = out.records; else replaceSummary(out.record);
    st.active = out.record;
    st.draftDecision = null;
    toast('已撤销顾问调整，恢复 AI 研判（待重新签发）', 'ok');
    renderQueue(); renderBench();
    window.dispatchEvent(new CustomEvent('saig:diagnosis-overridden', { detail: out }));
  } catch (err) { toast(err.message || '操作失败', 'warn'); }
}

async function rejudge() {
  const rec = st.active, val = Number(st.budgetWan);
  if (!rec || !(val > 0) || st.busy) return;
  const btn = by('rejudgeBudgetBtn');
  st.busy = true;
  if (btn) { btn.disabled = true; btn.lastChild.textContent = '重判中…'; }
  try {
    let next;
    if (st.offline) {
      const ans = clone(rec.answers); ans.budget = { tier: null, custom: val };
      next = localRecord(ans, false); st.localRecs.unshift(next); replaceSummary(next);
    } else {
      const out = await api(`./api/diagnoses/${encodeURIComponent(rec.id)}/rejudge`, { method: 'POST', body: JSON.stringify({ idempotencyKey:measure.key(),patch: { budget: { tier: null, custom: val } } }) });
      if (Array.isArray(out.records)) st.records = out.records;
      next = out.record;
    }
    st.active = null;
    setActive(next);
    toast(`已按 ${wanNum(val)} 万元预算重判，生成新档案`, 'ok');
  } catch (err) {
    toast(err.message || '重判失败', 'warn');
    if (btn) { btn.disabled = false; btn.lastChild.textContent = '按此预算重判'; }
  } finally { st.busy = false; }
}

async function submitIntake(isSample) {
  if (E.firstUnanswered(st.intake) >= 0 || st.busy) return;
  const elapsedSec = Math.round((Date.now() - st.intakeStarted) / 1000);
  const btn = by('rebuild');
  st.busy = true;
  if (btn) { btn.disabled = true; btn.lastChild.textContent = '诊断中…'; }
  try {
    let rec;
    if (st.offline) { rec = localRecord(st.intake, Boolean(isSample)); st.localRecs.unshift(rec); replaceSummary(rec); }
    else {
      const out = await api('./api/diagnose', { method: 'POST', body: JSON.stringify({ idempotencyKey:measure.key(),answers: st.intake, opts: { sample: Boolean(isSample), thorough: !isSample, elapsedSec } }) });
      if (Array.isArray(out.records)) st.records = out.records;
      rec = out.record;
    }
    st.tab = 'overview';
    st.active = null;
    setActive(rec);
    toast('已按调整生成新诊断档案', 'ok');
  } catch (err) {
    toast(err.message || '诊断失败', 'warn');
    if (btn) { btn.disabled = false; btn.lastChild.textContent = '按调整重新诊断'; }
  } finally { st.busy = false; }
}

/* ---------- 导出 ---------- */
function saveBlob(text, type, name) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url; link.download = name;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
function verdictMarkdown(rec) {
  const v = rec.aiVerdict || {};
  const ov = v.human_override && DECISIONS[v.human_override.decision] ? v.human_override : null;
  const sign = rec.signOff || {};
  const fin = decisionMeta(ov ? ov.decision : v.decision);
  const lines = [
    '', '', '## 八、AI 顾问综合裁决',
    `- **裁决结论**：${fin.short} · ${ov ? '顾问复核：' + fin.desc : (v.verdict_label || fin.desc)}`,
    v.reasoning ? `- **研判依据**：${v.reasoning}` : '',
    (v.evidence || []).length ? `- **依据要点**：${v.evidence.join('；')}` : '',
    (v.risk_flags || []).length ? `- **风险提示**：${v.risk_flags.map(riskLabel).join('、')}` : '',
    v.suggested_action ? `- **下一步**：${v.suggested_action}` : '',
    ov ? `- **顾问调整**：${ov.operator || '顾问'} 将「${decisionMeta(ov.original_decision || v.decision).short}」调整为「${fin.short}」${ov.reason ? '，说明：' + ov.reason : ''}` : '',
    `- **签发状态**：${sign.status === 'signed' ? '已签发（' + (sign.operator || '知序资深顾问') + ' · ' + fmtTime(sign.signedOffAt) + '）' : '待顾问复核签发'}`,
    '- **红线**：本报告不承诺任何收益、节省或增长数字。'
  ].filter(x => x !== '');
  const block = lines.join('\n') + '\n';
  return E.findPromise(block) ? '' : '\n' + block;
}
async function exportAction(kind) {
  const rec = st.active;
  if (!rec) return;
  if((rec.strict||st.strict)&&rec.signOff?.status!=='signed')return toast('请先由顾问复核签发','warn')
  const res = rec.result, name = R.fileName(res);
  let content,type
  try {
    const resp=await fetch('./api/diagnoses/'+encodeURIComponent(rec.id)+'/export?format='+(kind==='print'?'html':kind),{cache:'no-store'})
    if(!resp.ok)return toast((await resp.json()).error||'请重新核对签发状态','warn')
    content=await resp.text()
    type=resp.headers.get('content-type')
  }catch{return toast('未能核对报告状态，请恢复连接后重试','warn')}
  if(kind==='html'||kind==='md')saveBlob(content,type,name.replace(/\.html$/i,'.'+kind))
  if(kind==='json'){
    const {id,result,aiVerdict,signOff}=JSON.parse(content)
    saveBlob(JSON.stringify({recordId:id,result,aiVerdict,signOff},null,2),type,name.replace(/\.html$/i,'.json'))
  }
  if (kind === 'print') {
    let f = by('zxPrintFrame');
    if (!f) {
      f = document.createElement('iframe');
      f.id = 'zxPrintFrame'; f.className = 'zx-print-frame'; f.title = '打印预览';
      f.setAttribute('aria-hidden', 'true'); f.setAttribute('tabindex', '-1');
      document.body.appendChild(f);
    }
    f.onload = () => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { toast('浏览器拦截了打印，请改用下载报告后打印', 'warn'); } };
    f.srcdoc=content.replace(' onclick="window.print()"','');
    return;
  }
  toast('报告已导出', 'ok');
}

/* ---------- 事件 ---------- */
app.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.tab) { st.tab = b.dataset.tab; renderBench(); return; }
  if (b.dataset.override) {
    if (b.dataset.override === 'reset') { resetOverride(); return; }
    if (DECISIONS[b.dataset.override]) {
      const v = (st.active && st.active.aiVerdict) || {};
      const serverDec = (v.human_override && v.human_override.decision) || v.decision;
      st.draftDecision = b.dataset.override === serverDec ? null : b.dataset.override;
      renderBench();
      const sb = by('signOffSyncBtn');
      if (sb && st.draftDecision) sb.focus({ preventScroll: true });
    }
    return;
  }
  switch (b.id) {
    case 'approvalRule': requireApproval();return;
    case 'signOffSyncBtn': signOff(); return;
    case 'rejudgeBudgetBtn': rejudge(); return;
    case 'download': exportAction('html'); return;
    case 'exportMd': exportAction('md'); return;
    case 'exportJson': exportAction('json'); return;
    case 'print': exportAction('print'); return;
    case 'rebuild': submitIntake(false); return;
    case 'intakeReset': st.intake = clone(st.active.answers); renderBench(); return;
    case 'applyInferred':
      if (st.oral && st.oral.inferredAnswers) { st.intake = clone(st.oral.inferredAnswers); st.intakeStarted = Date.now(); renderBench(); toast('已载入推断答案，可逐项核对后重新诊断', 'ok'); }
      return;
    default: break;
  }
  const opt = b.dataset.opt, qid = b.dataset.q;
  if (opt && qid) {
    const q = D.QUESTIONS.find(x => x.id === qid), a = st.intake;
    if (qid === 'company') a.company = { ...(a.company || {}), industry: opt };
    else if (qid === 'budget') a.budget = { tier: opt, custom: null };
    else if (q.type === 'multi') {
      let l = Array.isArray(a[qid]) ? a[qid].slice() : [];
      if (l.includes(opt)) l = l.filter(x => x !== opt);
      else if (opt === 'none') l = ['none'];
      else if (l.length >= q.max) { toast(`最多选择 ${q.max} 项，请先取消一项`, 'warn'); return; }
      else l = l.filter(x => x !== 'none').concat(opt);
      a[qid] = l;
    } else a[qid] = opt;
    const y = app.closest('.saig-consultant-pane') ? app.closest('.saig-consultant-pane').scrollTop : 0;
    renderBench();
    const pane = app.closest('.saig-consultant-pane');
    if (pane) pane.scrollTop = y;
  }
});
app.addEventListener('input', e => {
  const t = e.target, v = t.value;
  if (t.id === 'overrideReasonInput') st.draftReason = v;
  else if (t.id === 'overrideOperatorInput') st.draftOperator = v;
  else if (t.id === 'zxBudgetRange') { st.budgetWan = Number(v); const n = by('consultantBudgetInput'); if (n) n.value = v; updateSens(); }
  else if (t.id === 'consultantBudgetInput') { st.budgetWan = Number(v); const r = by('zxBudgetRange'); if (r && Number(v) > 0) r.value = String(Math.min(Number(r.max), Number(v))); updateSens(); }
  else if (t.id === 'company') st.intake.company = { ...(st.intake.company || {}), name: v };
  else if (t.id === 'painNote') st.intake.painNote = v;
  else if (t.id === 'limit') {
    st.intake.budget = { tier: null, custom: v ? Number(v) : null };
    app.querySelectorAll('[data-q="budget"]').forEach(x => x.setAttribute('aria-pressed', 'false'));
  }
  if (['company', 'painNote', 'limit'].includes(t.id)) {
    const rb = by('rebuild');
    if (rb) rb.disabled = E.firstUnanswered(st.intake) >= 0 || (by('limit') && !by('limit').validity.valid);
  }
});
app.addEventListener('change', e => {
  if (e.target.id === 'jump') {
    const frame = by('report'), n = e.target.selectedIndex, doc = frame && frame.contentDocument;
    if (!doc) return;
    if (n === 0) frame.contentWindow.scrollTo(0, 0);
    else { const s = doc.querySelectorAll('section.sec')[n]; if (s) s.scrollIntoView({ block: 'start' }); }
  }
});
app.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'consultantBudgetInput') { e.preventDefault(); rejudge(); }
});
app.addEventListener('submit', async e => {
  if (e.target.id !== 'oralJudgeForm') return;
  e.preventDefault();
  const input = by('oralInput'), txt = input ? input.value.trim() : '';
  if (!txt) return;
  const btn = by('oralJudgeBtn');
  if (btn) { btn.disabled = true; btn.lastChild.textContent = '研判中…'; }
  try {
    st.oral = await api('./api/ai/judge', { method: 'POST', body: JSON.stringify({ text: txt }) });
  } catch (err) {
    toast(err.message || '初判失败', 'warn');
  }
  renderBench();
  const again = by('oralInput'); if (again) again.value = txt;
});
if (queue) queue.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('button');
  if (!b) return;
  if (b.id === 'refreshQueueBtn') { refreshList(); return; }
  if (b.dataset.loadRec) selectRecord(b.dataset.loadRec);
});

/* 新建诊断 */
const homeBtn = by('home'), resetDlg = by('reset');
if (homeBtn && resetDlg) {
  homeBtn.addEventListener('click', () => { if (typeof resetDlg.showModal === 'function') resetDlg.showModal(); else resetDlg.setAttribute('open', ''); });
  resetDlg.addEventListener('close', () => {
    if (resetDlg.returnValue === 'yes') {
      window.dispatchEvent(new CustomEvent('saig:new-diagnosis'));
      if (document.body.classList.contains('saig-view-consultant')) {
        st.intake = {}; st.intakeStarted = Date.now(); st.tab = 'intake'; renderBench();
      }
    }
    resetDlg.returnValue = '';
  });
}

/* ---------- 同步：服务端轮询 + 企业端事件 ---------- */
async function refreshList() {
  if (st.offline) return;
  try {
    const res = await api('./api/diagnoses');
    const list = res.records || [];
    if(res.strict&&!st.strict){
      st.strict=true
      if(st.active){st.active.strict=true;renderBench()}
    }
    st.aiSocket = Boolean(res.aiSocketConfigured);
    setConn('已同步 · ' + list.length + ' 份档案', 'ok');
    if (!st.loaded) {
      st.loaded = true;
      list.forEach(r => st.seen.add(r.id));
      st.records = list;
      const want = new URLSearchParams(location.search).get('recordId');
      const pick = (want && list.find(r => r.id === want)) || list[0];
      if (pick) await selectRecord(pick.id); else { renderQueue(); renderBench(); }
      return;
    }
    const fresh = list.find(r => !st.seen.has(r.id) && !r.sample);
    list.forEach(r => st.seen.add(r.id));
    st.records = list;
    if (fresh && fresh.id !== st.activeId && !isTyping() && !st.busy && !['metrics','intake'].includes(st.tab)) {
      await selectRecord(fresh.id);
      toast('收到企业端新提交：' + fresh.companyName, 'ok');
      return;
    }
    const cur = list.find(r => r.id === st.activeId);
    if (cur && st.active && cur.updatedAt !== (st.active.updatedAt || st.active.createdAt) && !isTyping() && !st.busy && !st.draftDecision) {
      const d = await api('./api/diagnoses/' + encodeURIComponent(cur.id)).catch(() => null);
      if (d && d.record) { st.active = d.record; renderBench(); }
    }
    if(document.activeElement!==by('archiveSelect'))renderQueue();
  } catch (err) {
    if([401,403].includes(err.status)){
      setConn('请先登录顾问账号','warn')
      st.active=null;st.records=[]
      app.innerHTML='<div class="zx-empty">请在企业控制台登录顾问账户，再查看企业档案。</div>'
      queue.innerHTML=''
      st.loaded=false;return
    }
    if (!st.loaded) {
      st.loaded = true;
      st.offline = true;
      st.localRecs = D.SAMPLES.map((s, i) => localRecord(s.answers, true, i));
      st.records = st.localRecs.map(summaryOf);
      setConn('未连接 · 仅在此设备预览', 'warn');
      setActive(st.localRecs[0]);
    } else {
      setConn('服务端连接中断', 'warn');
    }
  }
}

window.addEventListener('saig:diagnosis-created', e => {
  if (CLIENT_ONLY) return;
  const d = e.detail || {};
  if (Array.isArray(d.records)) st.records = d.records;
  if (d.record && d.record.result) {
    st.active = null;
    setActive(d.record);
    if (!d.record.sample) toast('企业端新提交已置顶，待复核签发', 'ok');
  } else refreshList();
});
window.addEventListener('saig:select-record', e => {
  if (CLIENT_ONLY) return;
  const id = e.detail && e.detail.id;
  if (id && id !== st.activeId) selectRecord(id);
});

if (CLIENT_ONLY) {
  /* 企业端独立访问：不加载、不渲染任何其他企业档案 */
  if (queue) queue.remove();
  app.innerHTML = '';
  setConn('企业端 · 已连接', 'ok');
} else {
  setInterval(() => { if (document.visibilityState === 'visible') refreshList(); }, 4500);
  renderBench();
  refreshList();
}

window.__DiagApp = {
  getAnswers: () => clone(st.active ? st.active.answers : {}),
  getResult: () => (st.active ? st.active.result : null),
  getActiveId: () => st.activeId,
  getRecords: () => st.records.slice(),
  isOffline: () => st.offline,
  selectRecord: id => selectRecord(id),
  syncAndFinish: (nextAnswers, isSample) => { st.intake = clone(nextAnswers); submitIntake(isSample); },
  syncWithServerResult: (nextAnswers, isSample, serverRes) => {
    if (serverRes && serverRes.record && serverRes.record.result) { st.active = null; setActive(serverRes.record); }
    else if (serverRes && serverRes.record && serverRes.record.id) selectRecord(serverRes.record.id);
  },
  syncAndAsk: nextAnswers => { st.intake = clone(nextAnswers); st.tab = 'intake'; renderBench(); }
};
})();

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1'||sp.get('role')==='client') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      appId:'31',mountSelector: '#zxTopbar .zx-top-tools',
      hideFloatingTrigger: true,
      csvActions: [
      { id: 'diagnosis', label: '企业诊断档案汇总', exportUrl: './api/export/diagnosis.csv' }
      ]
    });
  };
  if (window.SaigEnterprise) bootEnt();
  else window.addEventListener('DOMContentLoaded', bootEnt, { once: true });
})();
