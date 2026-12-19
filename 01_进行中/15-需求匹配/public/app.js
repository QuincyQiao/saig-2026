const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 反代子路径兼容（如 /saig26/run/15/~room/）：所有请求都相对当前页面目录发出
const BASE = (() => {
  const p = location.pathname;
  if (p.endsWith('/')) return p;
  const last = p.slice(p.lastIndexOf('/') + 1);
  return last.includes('.') ? p.slice(0, p.lastIndexOf('/') + 1) : `${p}/`;
})();
const url = (p) => BASE + String(p).replace(/^\/+/, '');

const QS = new URLSearchParams(location.search);
const ROLE_PARAM = (QS.get('role') || '').toLowerCase();
let MODE = ['requester', 'dispatcher', 'candidate'].includes(ROLE_PARAM) ? ROLE_PARAM : 'dual';
const STUDENT_PARAM = QS.get('student') || '';

const S = {
  meta: null,
  students: [],
  requests: [],
  stats: null,
  cur: null,
  viewRound: null,
  weights: null,
  lab: null,
  report: null,
  candId: STUDENT_PARAM,
  candInbox: null,
  es: null,
  refreshTimer: null
};

async function api(path, body, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (MODE === 'candidate' && S.candId) {
    headers['X-Actor-Role'] = 'candidate';
    headers['X-Actor-Id'] = S.candId;
  }
  const init = body === undefined
    ? { headers }
    : { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) };
  const res = await fetch(url(path), init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { data, status: res.status });
  return data;
}

const bName = (id) => S.meta?.buildings.find((b) => b.id === id)?.name || id;
const nick = (name) => String(name).replace(/^虚拟同学·/, '');
const shortId = (id) => String(id || '').replace(/^VS/, 'S');
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const STATUS = { open: ['派单中', ''], matched: ['已成交', 'ok'], exhausted: ['无人可派', 'bad'], cancelled: ['已撤回', 'gray'] };
const CSTATUS = {
  pending: '等待主人回复',
  accepted: '主人同意 · 已接单',
  declined: '主人婉拒',
  timeout: '超时未回',
  released: '已被接单 · 已释放免打扰'
};
const EXCODE = {
  rank: ['延后', 'warn'], asked: ['已问过', 'gray'], declined: ['已婉拒', 'gray'], dnd: ['免打扰', 'bad'],
  busy: ['忙另一单', 'warn'], quota: ['配额满', 'bad'], cooldown: ['冷却中', 'bad'], radius: ['超半径', ''],
  time: ['没空', ''], willing: ['意愿低', ''], self: ['发起人', 'gray']
};
const PROTECT = ['asked', 'declined', 'dnd', 'busy', 'cooldown', 'quota'];

function roleUrl(role, student) {
  const sp = new URLSearchParams();
  if (role === 'dual') sp.set('view', 'dual');
  else sp.set('role', role);
  if (role === 'candidate' && student) sp.set('student', student);
  return `${BASE}?${sp.toString()}`;
}

function updateRoleBar() {
  document.body.dataset.mode = MODE;
  const candApp = $('#candidateApp');
  if (candApp) candApp.hidden = MODE !== 'candidate';
  document.querySelectorAll('#rolePills button[data-role-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.roleMode === MODE);
  });
}

// ---------------- 初始化 ----------------
async function init() {
  updateRoleBar();
  bindRoleAndQr();
  S.meta = await api('api/meta');
  if (MODE === 'candidate') {
    await refreshCandidateInbox();
    connectSSE();
    return;
  }
  for (const c of S.meta.categories) $('#reqCat').insertAdjacentHTML('beforeend', `<option value="${c.id}">${esc(c.name)}</option>`);
  for (const b of S.meta.buildings) $('#reqBld').insertAdjacentHTML('beforeend', `<option value="${b.id}">${esc(b.name)}</option>`);
  setLines(S.meta.demoRequests);
  S.weights = { ...S.meta.currentWeights };
  renderSliders();
  bind();
  await refresh();
  if (S.requests[0]) select(S.requests[0].id);
  else runLab();
  loadReports();
  connectSSE();
  if (location.hash === '#stress') runStress();
}

// ---------------- SSE 实时同步 ----------------
function setSseStatus(ok) {
  const badge = $('#sseBadge');
  if (!badge) return;
  badge.classList.toggle('reconnecting', !ok);
  badge.innerHTML = ok ? '<i class="dot"></i>实时同步中' : '<i class="dot"></i>重连中…';
}

function scheduleRefresh(evType, payload) {
  if (MODE === 'candidate') {
    if (evType === 'candidate_responded' && payload?.released) {
      showCandToast('已有同学抢下此单 · 你的手机已释放免打扰');
    } else if (evType === 'request_cancelled' && payload?.released) {
      showCandToast('求助已撤回 · 本单已释放免打扰');
    }
    clearTimeout(S.refreshTimer);
    S.refreshTimer = setTimeout(() => refreshCandidateInbox(), 50);
    return;
  }
  clearTimeout(S.refreshTimer);
  S.refreshTimer = setTimeout(async () => {
    const prevId = S.cur?.id;
    await refresh();
    if (!prevId && S.requests[0]) select(S.requests[0].id);
    else runLab();
  }, 80);
}

function connectSSE() {
  if (S.es) {
    try { S.es.close(); } catch {}
  }
  const sp = new URLSearchParams({ role: MODE });
  if (MODE === 'candidate' && S.candId) sp.set('student', S.candId);
  const es = new EventSource(url(`api/events?${sp.toString()}`));
  S.es = es;
  es.addEventListener('hello', () => setSseStatus(true));
  es.addEventListener('ping', () => setSseStatus(true));
  es.onerror = () => setSseStatus(false);
  const events = [
    'request_created', 'round_dispatched', 'candidate_responded', 'round_simulated',
    'auto_matched', 'request_cancelled', 'dnd_changed', 'weights_changed',
    'ai_judged', 'ai_overridden', 'stress_tested', 'system_reset', 'student_added'
  ];
  for (const ev of events) {
    es.addEventListener(ev, (e) => {
      let data = {};
      try { data = JSON.parse(e.data || '{}'); } catch {}
      if (ev === 'request_created' && data.requestId && !S.cur) {
        S.cur = { id: data.requestId };
      }
      scheduleRefresh(ev, data);
    });
  }
}

// ---------------- 候选人独立手机端 (?role=candidate) ----------------
let toastTimer;
function showCandToast(msg) {
  const el = $('#candToast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 5000);
}

async function refreshCandidateInbox() {
  const q = S.candId ? `?studentId=${encodeURIComponent(S.candId)}` : '';
  const data = await api(`api/candidate-inbox${q}`);
  S.candInbox = data;
  if (!S.candId && data.student?.id) S.candId = data.student.id;
  renderCandidateApp();
}

function renderCandidateApp() {
  const data = S.candInbox;
  if (!data) return;
  const st = data.student;
  const alias = data.aliasId || shortId(st.id);
  $('#candSoloBadge').textContent = `${alias} · ${st.dnd ? '免打扰中' : data.pendingCount ? `${data.pendingCount} 条待回复` : '待单中'}`;

  const dots = Array.from({ length: st.quota }, (_, i) => `<i class="${i < st.quotaLeft ? '' : 'u'}"></i>`).join('');
  const slotsText = (st.slots || []).map((x) => x.join('-')).join(' / ');
  $('#candProfile').innerHTML = `
    <div class="cand-profile-top">
      <div class="cand-avatar-lg">${esc(nick(st.name).slice(0, 1))}</div>
      <div class="cand-profile-info">
        <h2>${esc(nick(st.name))} <span class="tag">${esc(alias)}</span></h2>
        <div class="cand-profile-meta">${esc(bName(st.building))} · 信用 ${st.credit} · 响应率 ${pct(st.rr)}</div>
        <div class="cand-profile-meta">空闲 ${esc(slotsText)} · 今日余额 <span class="dots">${dots}</span> ${st.quotaLeft}/${st.quota}${st.cooling ? ' <span class="tag warn">冷却中</span>' : ''}</div>
      </div>
    </div>
    <div class="cand-dnd-row">
      <div><b>个人免打扰开关</b><div class="muted small">${st.dnd ? '已开启：系统不会向你推送新求助' : '已关闭：仅在高度匹配时轻声询问'}</div></div>
      <button type="button" id="candDndBtn" class="cand-dnd-btn ${st.dnd ? 'is-on' : ''}">${st.dnd ? '关闭免打扰' : '开启免打扰'}</button>
    </div>`;

  $('#candDndBtn').addEventListener('click', async () => {
    try {
      await api(`api/students/${encodeURIComponent(st.id)}/dnd`, { on: !st.dnd });
      await refreshCandidateInbox();
    } catch (e) {
      showCandToast(e.message);
    }
  });

  const inbox = data.inbox || [];
  const pending = inbox.filter((x) => x.canRespond);
  const history = inbox.filter((x) => !x.canRespond);
  const renderCard = (item) => {
    const cls = item.canRespond ? '' : item.myStatus === 'released' ? 'is-released' : 'is-done';
    const stampText = item.myStatus === 'released'
      ? (item.releasedNotice || '已被接单 · 已释放免打扰')
      : (CSTATUS[item.myStatus] || item.myStatus);
    const dims = S.meta?.weightLabels ? Object.keys(S.meta.weightLabels).map((k) => {
      const val = item.myBreakdown?.[k] ?? 0;
      return `<span class="tag gray">${esc(S.meta.weightLabels[k])} ${val}</span>`;
    }).join('') : '';
    const acts = item.canRespond
      ? `<div class="acts">
          <button type="button" class="acc" data-cand-act="accept" data-rid="${esc(item.requestId)}">立即接单</button>
          <button type="button" class="dec" data-cand-act="decline" data-rid="${esc(item.requestId)}">婉拒</button>
          <button type="button" data-cand-act="timeout" data-rid="${esc(item.requestId)}">暂不方便</button>
        </div>`
      : `<div class="stamp ${esc(item.myStatus)}">${esc(stampText)}</div>`;
    return `<article class="cand-task ${cls}">
      <div class="row between">
        <span class="tag">${esc(item.requestId)} · 第${item.roundNo}轮</span>
        <span class="tag ok">+${item.points} 虚拟积分</span>
      </div>
      <h3>${esc(item.text)}</h3>
      <div class="chips">
        <span class="tag gray">${esc(item.categoryName)}</span>
        <span class="tag gray">${esc(item.buildingName)}</span>
        <span class="tag gray">${esc(item.window.start)}-${esc(item.window.end)}</span>
        <span class="tag">匹配分 ${item.myScore}</span>
      </div>
      <div class="why" style="margin-top:8px">${esc(item.myReason)}</div>
      <div class="chips" style="margin-top:6px">${dims}</div>
      ${acts}
    </article>`;
  };

  let html = '';
  if (pending.length) {
    html += pending.map(renderCard).join('');
  } else {
    html += `<div class="card empty">当前暂无发给你的待回复求助<br><span class="small muted">全校派单每轮最多只问 3 位最合适的豚豚，不群发打扰</span></div>`;
  }
  if (history.length) {
    html += `<div class="muted small" style="margin-top:4px">历史收到的任务（${history.length}）</div>` + history.map(renderCard).join('');
  }
  const prefs = Object.entries(st.prefs || {}).sort((a, b) => b[1] - a[1]);
  const prefHtml = prefs.map(([k, v]) => {
    const cname = S.meta?.categories?.find((c) => c.id === k)?.name || k;
    return `<div class="dim"><span>${esc(cname)}</span><div class="tr"><i style="width:${Math.round(v * 100)}%"></i></div><b>${Math.round(v * 100)}%</b></div>`;
  }).join('');
  html += `<section class="card" style="margin-top:4px">
    <h2>我的互助意愿与防骚扰守护</h2>
    <div class="dims" style="margin-bottom:10px">${prefHtml || '<span class="muted small">常规互助意愿</span>'}</div>
    <div class="kv">
      <span>单轮最大问询人数</span><b>≤ 3 位（硬上限）</b>
      <span>他人抢单后处理</span><b>毫秒级自动释放</b>
      <span>今日剩余被问配额</span><b>${st.quotaLeft} / ${st.quota} 次</b>
      <span>连续冷却机制</span><b>近 3 单问 2 次自动冷却</b>
      <span>个人数据隔离</span><b>只看本人任务 · 屏蔽全校池</b>
    </div>
  </section>
  <section class="card" style="margin-top:4px">
    <h2>双端实时协同流程</h2>
    <div class="why">1. <b>精准触达</b>：发单手机提交后，AI 雷达只选 ≤3 位最合适同学推单。<br>2. <b>抢单秒释</b>：任一候选人点击接单，另两台手机立即恢复接单提醒。<br>3. <b>角色隔离</b>：本端仅可响应本人任务与开关本人免打扰，红线全拦截。</div>
  </section>`;
  const el = $('#candInbox');
  el.innerHTML = html;
  el.onclick = async (e) => {
    const btn = e.target.closest('button[data-cand-act]');
    if (!btn) return;
    btn.disabled = true;
    try {
      await api('api/respond', { requestId: btn.dataset.rid, studentId: st.id, action: btn.dataset.candAct });
      await refreshCandidateInbox();
    } catch (err) {
      showCandToast(err.message);
      await refreshCandidateInbox();
    }
  };
}

// ---------------- 桌面总台 / 发单端 / 调度端 ----------------
async function refresh() {
  const qs = new URLSearchParams({ status: $('#histStatus').value, q: $('#histQ').value.trim() });
  const [st, rq, stats, audit] = await Promise.all([api('api/students'), api(`api/requests?${qs}`), api('api/stats'), api('api/privacy-audit')]);
  S.students = st.students;
  S.requests = rq.requests;
  S.stats = stats.stats;
  if (S.cur) S.cur = S.requests.find((r) => r.id === S.cur.id) || (await api(`api/requests/${S.cur.id}`).then((x) => x.request).catch(() => null));
  const pill = $('#auditPill');
  pill.textContent = audit.ok ? `合规核验 ✓ ${audit.checkedStudents}名虚拟同学` : `边界告警 ${audit.issues.length}`;
  pill.className = `pill ${audit.ok ? 'ok' : 'bad'}`;
  const wp = $('#weightPill');
  wp.textContent = S.stats.weightsDefault ? '权重：默认' : `权重：自定义 ${['distance', 'time', 'willing', 'credit'].map((k) => Math.round(S.stats.weights[k] * 100)).join('/')}`;
  wp.className = `pill ${S.stats.weightsDefault ? '' : 'warn'}`;
  const from = $('#reqFrom');
  const keep = from.value;
  from.innerHTML = '<option value="">校园访客</option>' + S.students.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  from.value = keep;
  renderAll();
}

function renderAll() {
  renderReqList();
  renderHead();
  renderAi();
  renderRadar();
  renderTimeline();
  renderCands();
  renderExcl();
  renderSpam();
  renderPool();
  updatePhoneStatusBadges();
}

function updatePhoneStatusBadges() {
  const r = S.cur;
  const rp = $('#reqPhoneStatus');
  if (rp) {
    if (!r) rp.textContent = '待发单';
    else if (r.status === 'matched') rp.textContent = `已成交 · ${nick(r.matched.name)}`;
    else if (r.status === 'cancelled') rp.textContent = '已撤回';
    else if (r.rounds.length) rp.textContent = `第${r.rounds.length}轮问询中`;
    else rp.textContent = '待平台派单';
  }
  const cp = $('#candPhoneStatus');
  const rd = curRound();
  if (cp) {
    if (!rd) cp.textContent = '等待派单';
    else if (S.cur?.status === 'matched') cp.textContent = `第${rd.no}轮已抢单释放`;
    else cp.textContent = `第${rd.no}轮 · ${rd.candidates.length}台在线`;
  }
}

function select(id) {
  S.cur = S.requests.find((r) => r.id === id) || null;
  S.viewRound = null;
  $('#clampNote').textContent = '';
  renderAll();
  runLab();
}

const curRoundLatest = () => (S.cur?.rounds.length ? S.cur.rounds[S.cur.rounds.length - 1] : null);
const curRound = () => {
  if (!S.cur?.rounds.length) return null;
  const n = S.viewRound ?? S.cur.rounds.length;
  return S.cur.rounds[n - 1];
};

// ---------------- 左手机壳：发求助 / 历史 ----------------
function renderReqList() {
  const live = S.stats;
  $('#liveSummary').textContent = live ? `共 ${live.requests} · 成交 ${live.matched}${live.matched ? ` · 平均 ${live.avgMatchedRound} 轮` : ''}` : '';
  $('#reqList').innerHTML = S.requests.length
    ? S.requests.map((r) => {
        const [t, c] = STATUS[r.status] || ['', ''];
        const lab = r.status === 'matched' ? `第${r.matched.round}轮成交` : r.rounds.length ? `第${r.rounds.length}轮 · ${t}` : r.status === 'open' ? '待派单' : t;
        const when = r.createdAt ? new Date(r.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
        return `<div class="reqitem ${S.cur?.id === r.id ? 'on' : ''}" data-id="${r.id}"><span class="tag gray">${r.id}</span><span class="t" title="${esc(r.text)}">${esc(r.text)}</span><span class="muted">${when}</span><span class="tag ${c}">${lab}</span></div>`;
      }).join('')
    : '<div class="empty">暂无工单</div>';
}

let guardTimer;
function guardLive() {
  clearTimeout(guardTimer);
  guardTimer = setTimeout(async () => {
    const text = $('#reqText').value.trim();
    const el = $('#guardHint');
    if (!text) return (el.textContent = ''), (el.className = 'guard');
    const g = await api('api/guard-check', { text }).catch(() => null);
    if (!g) return;
    el.className = `guard ${g.ok ? 'ok' : 'bad'}`;
    el.textContent = g.ok ? '✓ 未含真实个人信息 / 真实支付' : `✕ ${g.violations.map((v) => `${v.label}「${v.match}」`).join('；')}`;
  }, 200);
}

async function createReq() {
  $('#createErr').textContent = '';
  try {
    const body = {
      text: $('#reqText').value,
      category: $('#reqCat').value || undefined,
      building: $('#reqBld').value || undefined,
      start: $('#reqStart').value || undefined,
      end: $('#reqEnd').value || undefined,
      points: $('#reqPts').value === '' ? undefined : Number($('#reqPts').value),
      requesterId: $('#reqFrom').value || undefined
    };
    const { request } = await api('api/requests', body);
    $('#reqText').value = '';
    $('#guardHint').textContent = '';
    $('#histStatus').value = 'all';
    $('#histQ').value = '';
    await refresh();
    select(request.id);
  } catch (e) {
    const v = e.data?.violations;
    $('#createErr').textContent = v?.length ? `${e.message}：${v.map((x) => `${x.label}「${x.match ?? ''}」`).join('；')}` : e.message;
    refresh();
  }
}

// ---------------- 压测台 ----------------
const MAXL = () => S.meta?.maxStressLines || 20;
function setLines(lines) {
  $('#stressText').value = lines.join('\n');
  countLines();
}
function getLines() {
  return $('#stressText').value.split('\n').map((s) => s.trim()).filter(Boolean);
}
function countLines() {
  const n = getLines().length;
  const el = $('#lineCount');
  el.textContent = `${n} 条${n > MAXL() ? `（超出 ${MAXL()} 条的部分不压测）` : ''}`;
  el.className = n > MAXL() ? 'muted bad' : 'muted';
}

function randomLines(n = 10) {
  const acts = ['帮我带份热干面', '帮忙去驿站取个快递', '帮我打印两份实验报告', '求讲一道线代作业题', '电脑连不上WiFi求看看', '帮我搬两个箱子', '找个夜跑搭子', '借个充电宝', '帮我带杯奶茶', '借把雨伞'];
  const places = S.meta.buildings.map((b) => b.name);
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  return Array.from({ length: n }, () => {
    const h = 7 + Math.floor(Math.random() * 15);
    const m = Math.random() < 0.5 ? '00' : '30';
    return `${h}:${m}-${h + 1}:${m} ${pick(acts)}，在${pick(places)}，${1 + Math.floor(Math.random() * 30)}积分`;
  });
}

function parseImport(name, text) {
  const t = text.replace(/^﻿/, '');
  if (/\.json$/i.test(name) || /^\s*[[{]/.test(t)) {
    const d = JSON.parse(t);
    const arr = Array.isArray(d) ? d : Array.isArray(d.lines) ? d.lines : Array.isArray(d.requests) ? d.requests : [];
    return arr.map((x) => (typeof x === 'string' ? x : x?.text || '')).map((s) => String(s).trim()).filter(Boolean);
  }
  const rows = t.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (/\.csv$/i.test(name)) {
    return rows
      .map((r) => {
        const m = /^"((?:[^"]|"")*)"/.exec(r);
        return (m ? m[1].replace(/""/g, '"') : r.split(',')[0]).trim();
      })
      .filter((s, i) => s && !(i === 0 && /^(求助|text|内容|序号)/i.test(s)));
  }
  return rows;
}

async function runStress() {
  const btn = $('#stressBtn');
  btn.disabled = true;
  try {
    const lines = getLines();
    const r = await api('api/stress-test', { lines, busy: $('#busyMode').checked });
    S.report = r;
    renderReport(r);
    loadReports();
  } catch (e) {
    $('#stressMetrics').innerHTML = `<div class="err">${esc(e.message)}</div>`;
  } finally {
    btn.disabled = false;
  }
}

function renderReport(r) {
  $('#stressMetrics').innerHTML = [
    [r.avgRounds, '平均成交轮次', r.checks.avgRoundsLe3],
    [`${r.hitRate}%`, '≤3轮命中率', r.hitRate >= 80],
    [r.maxPerRound, '单轮最多人数', r.checks.allRoundsLe3],
    [`${r.antiSpamPct}%`, '总防骚扰率', true]
  ].map(([v, l, ok]) => `<div class="metric ${ok ? 'pass' : 'fail'}"><b>${v}</b><span>${l}</span></div>`).join('');
  const ck = (ok, t) => `<span class="tag ${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✕'} ${t}</span>`;
  $('#stressChecks').innerHTML = [
    ck(r.checks.allRoundsLe3, '每轮人数 ≤3'),
    ck(r.checks.avgRoundsLe3, `平均 ${r.avgRounds} 轮 ≤3`),
    ck(r.checks.noRepeatAsk, '零重复询问'),
    `<span class="tag ${r.blocked ? 'warn' : 'gray'}">红线拦截 ${r.blocked} 条</span>`,
    `<span class="tag gray">有效 ${r.valid} · 成交 ${r.matched} · 防骚扰跳过 ${r.protected} 人次</span>`,
    r.truncated ? `<span class="tag warn">超出 ${r.truncated} 条未压测</span>` : ''
  ].join('');
  $('#stressExports').innerHTML = `<span class="muted">报告 ${r.id}</span><a class="btn" href="${url(`api/stress-reports/${r.id}.json`)}" download>导出 JSON</a><a class="btn" href="${url(`api/stress-reports/${r.id}.csv`)}" download>导出 CSV</a>`;
  $('#stressList').innerHTML = r.results.map((x) => {
    if (x.blocked) return `<div class="srow"><span class="n">${x.index}</span><span class="t">${esc(x.text)}</span><span class="tag bad">红线拦截</span><span class="s">${esc(x.violations.map((v) => `${v.label}${v.match ? `「${v.match}」` : ''}`).join('、') || x.error)}</span></div>`;
    const dots = x.trace.map((t) => `<i class="${t.picks.some((p) => p.status === 'accepted') ? 'hit' : 'miss'}" title="第${t.no}轮 ${t.picks.length} 人">${t.picks.length}</i>`).join('');
    return `<div class="srow"><span class="n">${x.index}</span><span class="t" title="${esc(x.text)}">${esc(x.text)}</span><span class="tag ${x.matched ? (x.round <= 3 ? 'ok' : 'warn') : 'bad'}">${x.matched ? `第${x.round}轮成交` : '未成交'}</span>
      <span class="s"><span class="rd">${dots}</span> 每轮 ${x.roundSizes.join('/')} 人 ${x.roundSizes.every((n) => n <= 3) ? '✓' : '✕'} · ${esc(x.category)} · ${esc(x.building)} · ${x.window} · 问${x.asked}只/省${x.saved}次${x.helper ? ` · ${esc(nick(x.helper))}接单` : ''}</span></div>`;
  }).join('');
}

async function loadReports() {
  const { reports } = await api('api/stress-reports').catch(() => ({ reports: [] }));
  $('#reportList').innerHTML = reports.length
    ? reports.map((r) => `<div class="rep"><b>${r.id}</b><span>${esc(r.label)} · ${r.valid}条 · 均${r.avgRounds}轮 · 防骚扰${r.antiSpamPct}% ${r.pass ? '✓' : '✕'}</span><a href="${url(`api/stress-reports/${r.id}.json`)}" download>JSON</a><a href="${url(`api/stress-reports/${r.id}.csv`)}" download>CSV</a></div>`).join('')
    : '<div class="empty">暂无</div>';
}

// ---------------- 中栏：工单头 / AI 裁决 / 雷达 / 统计 ----------------
function renderHead() {
  const r = S.cur;
  const head = $('#reqHead');
  const nextNo = (r?.rounds.length || 0) + 1;
  const open = r && r.status === 'open';
  const pending = r && curRoundLatest()?.candidates.some((c) => c.status === 'pending');
  $('#dispatchBtn').disabled = !open;
  $('#dispatchBtn').textContent = r?.rounds.length ? `下一轮（第 ${nextNo} 轮）` : '派出第 1 轮';
  $('#simBtn').disabled = !(open && pending);
  $('#autoBtn').disabled = !open;
  $('#aiBtn').disabled = !r;
  $('#cancelBtn').disabled = !open;
  if (!r) return (head.innerHTML = '<div class="empty">在左侧发单手机发出一条求助，或选择历史工单</div>');
  const [t, c] = STATUS[r.status] || ['', ''];
  const matched = r.matched ? `<span class="tag ok">${esc(nick(r.matched.name))} 第${r.matched.round}轮接单 · +${r.points}积分</span>` : '';
  head.innerHTML = `<h3>${esc(r.text)}</h3><div class="chips">
    <span class="tag gray">${r.id}</span><span class="tag">${esc(r.categoryName)}</span><span class="tag">${esc(r.buildingName)}</span>
    <span class="tag">${r.window.start}-${r.window.end}</span><span class="tag">${r.points} 虚拟积分</span>
    ${r.requesterId ? `<span class="tag gray">发起：${esc(nick(S.students.find((s) => s.id === r.requesterId)?.name || r.requesterId))}</span>` : ''}
    ${(r.skills || []).map(skill => `<span class="tag">${esc(skill)}</span>`).join('')}
    ${r.urgency ? `<span class="tag ${r.urgency === 'high' ? 'warn' : 'gray'}">${({ high: '紧急', normal: '常规', low: '不急' })[r.urgency] || '常规'}</span>` : ''}
    <span class="tag ${c}">${t}</span>${matched}</div>
    ${r.aiSummary ? `<div class="small">${esc(r.aiSummary)}</div>` : ''}
    ${r.aiModel ? `<div class="muted small">解析来源 · ${esc(r.aiModel === 'local-fallback' ? '本地规则' : r.aiModel)}</div>` : ''}`;
}

function renderAi() {
  const el = $('#aiCard');
  const j = S.cur?.aiJudge;
  if (!j) return (el.hidden = true);
  el.hidden = false;
  const cls = j.decision === 'AUTO_BLOCK' ? 'bad' : j.needs_human_review ? 'warn' : 'ok';
  const ov = j.override ? `<div class="ov">人工覆写：<b>${esc(j.override.decision)}</b> ${esc(j.override.note)} · ${esc(j.override.by)} · ${new Date(j.override.at).toLocaleTimeString('zh-CN')}</div>` : '';
  el.innerHTML = `<div class="row between"><h2>AI 自动裁决 <small>${j.fallback_used?'规则核对':'请核对'}</small></h2><span class="tag ${cls}">${j.decision==='AUTO_BLOCK'?'已拦截':j.needs_human_review?'待复核':'已核对'}</span></div>
    <div class="verdict">${esc(j.verdict_label)}<span class="conf"><i style="width:${Math.round(j.confidence * 100)}%"></i></span><b>${Math.round(j.confidence * 100)}%</b></div>
    <div class="why">${esc(j.reasoning)}</div>
    <div class="chips">${(j.evidence || []).map((e) => `<span class="tag gray">${esc(e)}</span>`).join('')}${(j.risk_flags || []).map((f) => `<span class="tag warn">${esc(f)}</span>`).join('')}</div>
    <div class="muted small">${j.auto_executed ? `✓ 已自动执行：派出第 ${j.executedRound} 轮（服务端硬上限 ≤3）` : j.waiting_replies ? '当前轮仍有人待回复，未抢跑下一轮' : j.execute_error ? `未执行：${esc(j.execute_error)}` : '未自动执行'}${j.needs_human_review ? ' · 需人工复核' : ''} · ${esc(j.suggested_action || '')}</div>
    ${ov}<div class="acts ovr"><input id="ovNote" maxlength="120" placeholder="覆写备注（可选，禁真实信息）"><button data-ov="ACCEPT">采纳</button><button data-ov="REJECT">驳回</button><button data-ov="HOLD_REVIEW">转人工</button></div>`;
}

function renderRadar() {
  const svg = $('#radar');
  const rad2px = (m) => 148 * Math.sqrt(Math.min(m, 2200) / 2200);
  const r = S.cur;
  const round = curRound();
  const center = r ? S.meta.buildings.find((b) => b.id === r.building) : { x: 300, y: 400 };
  let html = '';
  for (const lv of [600, 1200, 2000]) {
    const on = round && (round.radius === lv || (round.radius === null && lv === 2000));
    html += `<circle r="${rad2px(lv)}" fill="${on ? 'rgba(63,208,179,.07)' : 'none'}" stroke="${on ? '#0f9f8f' : '#bfe5da'}" stroke-width="${on ? 1.6 : 1}" stroke-dasharray="${on ? '' : '3 4'}"/>`;
    html += `<text x="${rad2px(lv) * 0.71 + 2}" y="${-rad2px(lv) * 0.71}" font-size="8" fill="#7fa79d">${lv}m</text>`;
  }
  html += '<line x1="-150" y1="0" x2="150" y2="0" stroke="#e1f1ec"/><line x1="0" y1="-150" x2="0" y2="150" stroke="#e1f1ec"/>';
  const status = new Map();
  if (r) for (const rd of r.rounds) for (const c of rd.candidates) status.set(c.studentId, { st: c.status, no: rd.no, rank: c.rank, cur: rd === round });
  const perB = {};
  S.students.forEach((s) => {
    const b = S.meta.buildings.find((x) => x.id === s.building);
    const k = (perB[s.building] = (perB[s.building] || 0) + 1);
    const vx = b.x - center.x;
    const vy = b.y - center.y;
    const dm = Math.hypot(vx, vy);
    const pr = rad2px(dm);
    let dx = dm ? (vx / dm) * pr : 0;
    let dy = dm ? (vy / dm) * pr : 0;
    const ang = k * 2.1;
    dx += Math.cos(ang) * (5 + k * 3);
    dy += Math.sin(ang) * (5 + k * 3);
    const d = Math.hypot(dx, dy);
    if (d > 152) (dx *= 152 / d), (dy *= 152 / d);
    const info = status.get(s.id);
    let fill = '#cfe3de', rad = 3.4, stroke = 'none', label = '';
    if (r?.requesterId === s.id) fill = '#f0b35b';
    if (info) {
      if (info.st === 'accepted') (fill = '#1aa36a'), (rad = 7);
      else if (info.cur) (fill = '#0f9f8f'), (rad = 7), (label = info.rank);
      else (fill = '#9bb3ad'), (rad = 4.5);
    }
    if (s.dnd) (fill = info ? fill : '#f6d2cf'), (stroke = '#d9534f');
    else if (s.cooling || s.quotaLeft === 0) stroke = '#e19a2b';
    html += `<g><title>${esc(s.name)} · ${esc(bName(s.building))}${s.dnd ? ' · 免打扰' : ''}</title><circle cx="${dx.toFixed(1)}" cy="${dy.toFixed(1)}" r="${rad}" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>${label ? `<text x="${dx.toFixed(1)}" y="${(dy + 3).toFixed(1)}" font-size="8" fill="#fff" text-anchor="middle" font-weight="700">${label}</text>` : ''}</g>`;
  });
  html += `<circle r="5" fill="#fff" stroke="#2aa9c4" stroke-width="2"/><text y="-9" font-size="9" text-anchor="middle" fill="#0b7d71" font-weight="600">${esc(r ? r.buildingName : '豚豚大学')}</text>`;
  svg.innerHTML = html;
}

function skipText(rd) {
  const s = rd.skipStats || {};
  const parts = PROTECT.filter((k) => s[k]).map((k) => `${EXCODE[k][0]}${s[k]}`);
  return parts.length ? `防骚扰跳过 ${rd.protectedCount ?? parts.length} 人（${parts.join('/')}）` : '';
}

function renderTimeline() {
  const r = S.cur;
  const el = $('#timeline');
  if (!r || !r.rounds.length) return (el.innerHTML = `<div class="empty">${r ? '点「派出第 1 轮」或「AI 裁决派单」：先问最合适的 ≤3 只' : ''}</div>`);
  const view = curRound();
  el.innerHTML = r.rounds.map((rd) => {
    const hit = rd.candidates.some((c) => c.status === 'accepted');
    const pend = rd.candidates.some((c) => c.status === 'pending');
    const rad = rd.radius ? `半径${rd.radius}m` : '不限距离';
    const gap = rd.timeGap === null || rd.timeGap === undefined ? '时段不限' : rd.timeGap === 0 ? '时段须重叠' : `时段±${rd.timeGap}分`;
    const sk = skipText(rd);
    return `<div class="tl ${rd === view ? 'cur' : ''}" data-no="${rd.no}">
      <div class="h"><span>第 ${rd.no} 轮 · ${rd.levelName}</span><span class="tag ${hit ? 'ok' : pend ? '' : 'gray'}">${hit ? '成交' : pend ? '等待中' : '无人接'}</span></div>
      <div class="p">${rad} · ${gap} · 意愿≥${rd.minWilling}${rd.autoEscalated ? ' · 本圈不足3人自动扩圈' : ''} · 问 ${rd.candidates.length}/${rd.broadcastWould} 人${rd.clamped ? ` · 请求${rd.requestedMax}人已钳制为${rd.cap}` : ''}</div>
      ${sk ? `<div class="p skip">${sk}</div>` : ''}
      <div class="who">${rd.candidates.map((c) => `<span class="tag ${c.status === 'accepted' ? 'ok' : c.status === 'declined' ? 'bad' : c.status === 'pending' ? '' : 'gray'}">${c.rank}. ${esc(nick(c.name))}</span>`).join('')}</div></div>`;
  }).join('');
}

const LBL = () => S.meta.weightLabels;
function dimBars(breakdown, W) {
  return Object.keys(LBL()).map((k) => {
    const max = W[k] * 100;
    const w = max > 0 ? (breakdown[k] / max) * 100 : 0;
    return `<div class="dim"><span>${LBL()[k]} ${pct(W[k])}</span><div class="tr"><i style="width:${w}%"></i></div><b>${breakdown[k]}/${Math.round(max * 10) / 10}</b></div>`;
  }).join('');
}

// ---------------- 右手机壳：本轮 ≤3 位候选接单人联排手机卡 ----------------
function renderCands() {
  const el = $('#cands');
  const rd = curRound();
  if (!rd) {
    el.innerHTML = `<div class="card candEmpty empty">派出第 1 轮后，此处同步展示 ≤3 位候选接单人的实时手机任务卡</div>`;
    return;
  }
  const latest = rd === curRoundLatest();
  const W = rd.weights || S.meta.weights;
  el.innerHTML = rd.candidates.map((c) => {
    const alias = shortId(c.studentId);
    const soloHref = roleUrl('candidate', alias);
    const stampLabel = c.status === 'released'
      ? (S.cur?.status === 'cancelled' ? '求助已撤回 · 已释放免打扰' : '已被接单 · 已释放免打扰')
      : `${CSTATUS[c.status]}${c.p !== undefined ? ` · 接单概率${Math.round(c.p * 100)}%` : ''}`;
    const acts = c.status === 'pending' && latest && S.cur.status === 'open'
      ? `<div class="acts"><button class="acc" data-act="accept" data-sid="${c.studentId}">接单</button><button class="dec" data-act="decline" data-sid="${c.studentId}">主人婉拒</button><button data-act="timeout" data-sid="${c.studentId}">超时</button></div>`
      : `<div class="stamp ${c.status}">${esc(stampLabel)}</div>`;
    return `<div class="cand ${c.status}">
      <div class="cand-mini-bar">
        <span>手机 #${c.rank} · ${esc(alias)}</span>
        <a class="cand-solo-link" href="${esc(soloHref)}" target="_blank" rel="noopener">独立手机端 ↗</a>
      </div>
      <div class="hd"><span class="rank">${c.rank}</span><div class="nm">${esc(nick(c.name))}<small>${esc(c.name)} · ${esc(bName(c.building))}</small></div><div class="score">${c.score}<small>/100</small></div></div>
      <div class="dims">${dimBars(c.breakdown, W)}</div><div class="why">${esc(c.reasonText)}</div>${acts}</div>`;
  }).join('') + (rd.candidates.length < 3 ? `<div class="card candEmpty empty">本轮仅 ${rd.candidates.length} 只合格豚豚，宁缺毋滥</div>` : '');
}

function renderExcl() {
  const rd = curRound();
  const el = $('#excl');
  $('#whyNext').textContent = rd?.whyNotNext || '';
  if (!rd) return (el.innerHTML = '<div class="empty" style="grid-column:1/-1">派单后展示每位未入选同学的原因</div>'), ($('#exclCount').textContent = '');
  $('#exclCount').textContent = `第 ${rd.no} 轮 · ${rd.excluded.length} 人 · 防骚扰跳过 ${rd.protectedCount ?? '-'} 人`;
  const order = (x) => (x.code === 'rank' ? 0 : PROTECT.includes(x.code) ? 2 : 1);
  el.innerHTML = [...rd.excluded].sort((a, b) => order(a) - order(b) || b.score - a.score).map((x) => {
    const [t, c] = EXCODE[x.code] || [x.code, ''];
    return `<div class="ex"><span class="tag ${c}">${t}</span><div><b>${esc(nick(x.name))}</b> <span>${esc(x.reason)}${x.gapText ? `；${esc(x.gapText)}` : ''}</span></div></div>`;
  }).join('');
}

// ---------------- 权重实验台 ----------------
function sliderVals() {
  const o = {};
  for (const k of S.meta.weightKeys) o[k] = Number($(`#w_${k}`).value);
  return o;
}
function renderSliders() {
  $('#sliders').innerHTML = S.meta.weightKeys.map((k) => `<label class="sl"><span>${LBL()[k]}</span><input type="range" min="0" max="100" step="1" id="w_${k}" value="${Math.round(S.weights[k] * 100)}"><b id="wv_${k}"></b></label>`).join('') + '<div class="muted small" id="wsum"></div>';
  showNorm();
}
function showNorm() {
  const v = sliderVals();
  const sum = Object.values(v).reduce((a, b) => a + b, 0);
  for (const k of S.meta.weightKeys) $(`#wv_${k}`).textContent = sum ? `${Math.round((v[k] / sum) * 1000) / 10}%` : '默认';
  $('#wsum').textContent = sum ? `原始合计 ${sum} → 自动归一化为 100%` : '全为 0 时回退默认权重';
}

let labTimer;
function runLab() {
  clearTimeout(labTimer);
  labTimer = setTimeout(async () => {
    try {
      const body = { weights: sliderVals() };
      if (S.cur) body.requestId = S.cur.id;
      else body.text = getLines()[0] || S.meta.demoRequests[0];
      S.lab = await api('api/weights/preview', body);
      renderLab();
    } catch (e) {
      $('#labOut').innerHTML = `<div class="err">${esc(e.message)}</div>`;
    }
  }, 120);
}

function renderLab() {
  const L = S.lab;
  if (!L) return;
  const askedN = (L.skippedByCode.asked || 0) + (L.skippedByCode.declined || 0);
  $('#labTarget').textContent = `${L.request.id === 'LAB' ? '示例' : L.request.id} · ${L.request.categoryName} · ${L.request.buildingName} ${L.request.window.start}-${L.request.window.end}${askedN ? ` · 下一批候选（已排除本单问过的 ${askedN} 人）` : ''}`;
  const entered = new Set(L.entered);
  const left = new Set(L.left);
  const col = (title, list, W, mark) => `<div class="labCol"><h4>${title}</h4>${list.map((x) => `
    <div class="labRow ${mark(x)}"><div class="hd"><span class="rank">${x.rank}</span><b>${esc(nick(x.name))}</b>${x.baselineRank && x.baselineRank !== x.rank && W === L.weights ? `<span class="tag ${x.baselineRank > x.rank ? 'ok' : 'warn'}">${x.baselineRank > x.rank ? '↑' : '↓'}原第${x.baselineRank}</span>` : ''}${entered.has(x.studentId) && W === L.weights ? '<span class="tag ok">新进</span>' : ''}${left.has(x.studentId) && W !== L.weights ? '<span class="tag bad">掉出</span>' : ''}<span class="score">${x.score}</span></div>
    <div class="dims">${dimBars(x.breakdown, W)}</div></div>`).join('') || '<div class="empty">无合格候选</div>'}</div>`;
  $('#labOut').innerHTML = `<div class="labGrid">${col('默认权重 Top-3', L.baselineTop, L.baseline, () => '')}${col(`当前滑块 Top-3 ${L.changed ? '<span class="tag warn">名单变化</span>' : '<span class="tag gray">名单未变</span>'}`, L.top, L.weights, () => '')}</div>
    <div class="why"><b>为什么选这 3 位：</b>${L.whyThese.map(esc).join('；')}</div>
    <div class="why miss"><b>为什么没选第 4 位：</b>${esc(L.whyNotFourth)}</div>
    <div class="muted small">合格 ${L.eligible} 人 · 防骚扰/资格过滤 ${L.skipped} 人（${Object.entries(L.skippedByCode).map(([k, v]) => `${(EXCODE[k] || [k])[0]}${v}`).join('/') || '无'}）· 实验台按全校排序（不受本轮扩圈半径限制），只重排、不派单、不打扰任何人</div>`;
}

// ---------------- 防骚扰统计 & 同学池 ----------------
function renderSpam() {
  const s = S.stats;
  if (!s) return;
  $('#savedNum').textContent = s.saved;
  $('#savedPct').textContent = s.broadcastWould ? `节省 ${s.savedPct}%` : '';
  $('#savedBar').style.width = `${s.savedPct}%`;
  const kv = [
    ['全员群发需打扰', `${s.broadcastWould} 次`],
    ['实际询问', `${s.asked} 次`],
    ['防骚扰节省比例', `${s.savedPct}%`],
    ['单轮最多询问', `${s.maxPerRound} 只`],
    ['派单时已跳过', `${s.protectedSkips} 人次`],
    ['重复询问拦截', `${s.repeatBlocks} 人次`],
    ['免打扰跳过', `${s.dndBlocks} 人次（${s.dndStudents}人开启）`],
    ['冷却期跳过', `${s.cooldownBlocks} 人次（${s.coolingStudents}人冷却）`],
    ['配额满跳过', `${s.quotaBlocks} 人次`],
    ['忙另一单跳过', `${s.busyBlocks} 人次`],
    ['超出三人上限已拦截', `${s.clampBlocks} 次`],
    ['并发重派拦截', `${s.concurrencyBlocks} 次`],
    ['红线拦截', `${s.guardBlocks} 次`],
    ['现场成交', `${s.matched}/${s.requests} 条 · 均${s.avgMatchedRound}轮`]
  ];
  $('#spamKv').innerHTML = kv.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('');
}

function renderPool() {
  $('#poolCount').textContent = `${S.students.length} 名 · 免打扰 ${S.students.filter((s) => s.dnd).length}`;
  const st = new Map();
  if (S.cur) for (const rd of S.cur.rounds) for (const c of rd.candidates) st.set(c.studentId, { s: c.status, no: rd.no });
  $('#pool').innerHTML = S.students.map((s) => {
    const info = st.get(s.id);
    let tag = '';
    if (info?.s === 'accepted') tag = '<span class="tag ok">已接单</span>';
    else if (info?.s === 'pending') tag = `<span class="tag">第${info.no}轮候选</span>`;
    else if (info?.s === 'released') tag = `<span class="tag gray">已释放</span>`;
    else if (info) tag = `<span class="tag gray">第${info.no}轮已问</span>`;
    else if (s.dnd) tag = '<span class="tag bad">免打扰</span>';
    else if (s.quotaLeft === 0) tag = '<span class="tag bad">配额满</span>';
    else if (s.cooling) tag = '<span class="tag warn">冷却中</span>';
    const dots = Array.from({ length: s.quota }, (_, i) => `<i class="${i < s.quota - s.used ? '' : 'u'}"></i>`).join('');
    const prefs = Object.entries(s.prefs).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => S.meta.categories.find((c) => c.id === k)?.name).join('/');
    return `<div class="st ${info?.s === 'pending' ? 'cand-on' : ''} ${info?.s === 'accepted' ? 'got' : ''} ${s.dnd ? 'dnd' : ''}" title="空闲 ${s.slots.map((x) => x.join('-')).join('，')}">
      <div class="av">${esc(nick(s.name).slice(0, 1))}</div>
      <div class="i"><b>${esc(nick(s.name))} <span class="muted small">${esc(shortId(s.id))}</span></b><div>${esc(bName(s.building))} · 常接${esc(prefs)} · 信用${s.credit}</div></div>
      <div class="r">${tag || `<span class="dots" title="今日剩余配额 ${s.quotaLeft}/${s.quota}">${dots}</span>`}<button class="dndBtn" data-dnd="${s.id}" data-on="${s.dnd ? 0 : 1}" title="切换免打扰">${s.dnd ? '解除免打扰' : '免打扰'}</button></div></div>`;
  }).join('');
}

// ---------------- 二维码真机联调弹窗 ----------------
function renderQrCards() {
  const sel = $('#qrOriginSelect');
  const origin = sel.value || location.origin;
  const cands = curRound()?.candidates || [];
  const sids = [0, 1, 2].map((i) => shortId(cands[i]?.studentId || `VS0${i + 1}`));
  const cards = [
    { title: '发单人手机端', sub: '自然语言求助 + 合规校验', path: roleUrl('requester') },
    { title: `候选人手机 #1 (${sids[0]})`, sub: cands[0] ? nick(cands[0].name) : '个人任务卡与免打扰', path: roleUrl('candidate', sids[0]) },
    { title: `候选人手机 #2 (${sids[1]})`, sub: cands[1] ? nick(cands[1].name) : '同轮抢单释放演示', path: roleUrl('candidate', sids[1]) },
    { title: `候选人手机 #3 (${sids[2]})`, sub: cands[2] ? nick(cands[2].name) : '同轮抢单释放演示', path: roleUrl('candidate', sids[2]) },
    { title: 'AI 调度雷达台', sub: '分轮派单与压测实验台', path: roleUrl('dispatcher') }
  ];
  const makeSvg = typeof window.SAIG_QR_SVG === 'function' ? window.SAIG_QR_SVG : () => '';
  $('#qrGrid').innerHTML = cards.map((c) => {
    const full = origin + c.path;
    return `<div class="saig-qr-card">
      <h4>${esc(c.title)}</h4>
      <p>${esc(c.sub)}</p>
      ${makeSvg(full, { label: c.title })}
      <a href="${esc(c.path)}" target="_blank" rel="noopener">新窗口打开 ↗</a>
      <code>${esc(full)}</code>
    </div>`;
  }).join('');
}

function openQrModal() {
  const sel = $('#qrOriginSelect');
  const hosts = S.meta?.lanHosts || [];
  const port = location.port ? `:${location.port}` : '';
  const proto = location.protocol || 'http:';
  const origins = [];
  for (const h of hosts) {
    const o = `${proto}//${h}${port}`;
    if (!origins.includes(o)) origins.push(o);
  }
  if (!origins.includes(location.origin)) origins.push(location.origin);
  sel.innerHTML = origins.map((o) => `<option value="${esc(o)}">${esc(o === location.origin ? `${o}（当前访问地址）` : `${o}（局域网真机推荐）`)}</option>`).join('');
  renderQrCards();
  $('#qrModal').hidden = false;
}

function bindRoleAndQr() {
  $('#rolePills').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-role-mode]');
    if (!btn) return;
    const next = btn.dataset.roleMode;
    if (next === 'candidate') {
      const firstCand = curRound()?.candidates?.[0]?.studentId;
      location.href = roleUrl('candidate', firstCand ? shortId(firstCand) : (S.candId ? shortId(S.candId) : 'S01'));
      return;
    }
    if (MODE === 'candidate') {
      location.href = roleUrl(next);
      return;
    }
    MODE = next;
    history.replaceState(null, '', roleUrl(next));
    updateRoleBar();
  });
  $('#qrBtn').addEventListener('click', openQrModal);
  $('#closeQrBtn').addEventListener('click', () => { $('#qrModal').hidden = true; });
  $('#qrModal').addEventListener('click', (e) => { if (e.target === $('#qrModal')) $('#qrModal').hidden = true; });
  $('#qrOriginSelect').addEventListener('change', renderQrCards);
}

// ---------------- 交互事件 ----------------
async function act(fn) {
  try {
    await fn();
  } catch (e) {
    $('#clampNote').textContent = e.message;
  }
  await refresh();
  runLab();
}

function bind() {
  $('#reqText').addEventListener('input', guardLive);
  $('#createBtn').addEventListener('click', createReq);
  $('#reqText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) createReq(); });
  $('#fillDemoBtn').addEventListener('click', () => {
    $('#reqText').value = S.meta.demoRequests[0];
    guardLive();
  });
  $('#fillRedlineBtn').addEventListener('click', () => {
    $('#reqText').value = '我叫李明，电话13800001111，薄荷苑4栋512室带饭给你10元';
    guardLive();
  });
  $('#stressBtn').addEventListener('click', runStress);
  $('#stressText').addEventListener('input', countLines);
  $('#demoLinesBtn').addEventListener('click', () => setLines(S.meta.demoRequests));
  $('#randLinesBtn').addEventListener('click', () => setLines(randomLines(10)));
  $('#stressFile').addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      if (f.size > 256 * 1024) throw new Error('文件过大（>256KB）');
      const lines = parseImport(f.name, await f.text());
      if (!lines.length) throw new Error('文件中没有可识别的求助');
      setLines(lines);
    } catch (err) {
      $('#stressMetrics').innerHTML = `<div class="err">导入失败：${esc(err.message)}</div>`;
    }
    e.target.value = '';
  });
  let hT;
  $('#histStatus').addEventListener('change', refresh);
  $('#histQ').addEventListener('input', () => { clearTimeout(hT); hT = setTimeout(refresh, 250); });
  $('#reqList').addEventListener('click', (e) => { const it = e.target.closest('.reqitem'); if (it) select(it.dataset.id); });
  $('#timeline').addEventListener('click', (e) => { const it = e.target.closest('.tl'); if (it) { S.viewRound = Number(it.dataset.no); renderAll(); } });
  $('#dispatchBtn').addEventListener('click', () => act(async () => {
    S.viewRound = null;
    const want = Number($('#maxCand').value) || 3;
    const r = await api('api/dispatch-round', { requestId: S.cur.id, max_candidates: want, expectRound: S.cur.rounds.length + 1 });
    $('#clampNote').textContent = r.round.clamped ? `服务端硬上限：请求 ${r.round.requestedMax} 人 → 已钳制为 ${r.round.cap} 人（计入拦截）` : '';
  }));
  $('#aiBtn').addEventListener('click', () => act(async () => {
    S.viewRound = null;
    const j = await api('api/ai/judge', { requestId: S.cur.id, max_candidates: Number($('#maxCand').value) || 3 });
    $('#clampNote').textContent = `${j.verdict_label}（置信度 ${Math.round(j.confidence * 100)}%）`;
  }));
  $('#aiCard').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ov]');
    if (b) act(() => api('api/ai/judge/override', { requestId: S.cur.id, decision: b.dataset.ov, note: $('#ovNote')?.value || '' }));
  });
  $('#simBtn').addEventListener('click', () => act(() => api('api/simulate-round', { requestId: S.cur.id })));
  $('#autoBtn').addEventListener('click', () => act(async () => { S.viewRound = null; await api('api/auto-match', { requestId: S.cur.id, max_candidates: Number($('#maxCand').value) || 3 }); }));
  $('#cancelBtn').addEventListener('click', () => { if (confirm('撤回这条求助？待回复的豚豚会被立即释放。')) act(() => api(`api/requests/${S.cur.id}/cancel`, {})); });
  $('#cands').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (b) act(() => api('api/respond', { requestId: S.cur.id, studentId: b.dataset.sid, action: b.dataset.act }));
  });
  $('#pool').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-dnd]');
    if (b) act(() => api(`api/students/${b.dataset.dnd}/dnd`, { on: b.dataset.on === '1' }));
  });
  $('#sliders').addEventListener('input', () => { showNorm(); runLab(); });
  $('#applyW').addEventListener('click', () => act(async () => {
    const r = await api('api/weights', { weights: sliderVals() });
    S.weights = r.weights;
    $('#clampNote').textContent = `已应用新权重（距离/空闲/意愿/信用 = ${['distance', 'time', 'willing', 'credit'].map((k) => pct(r.weights[k])).join(' / ')}），之后的派单与压测按此排序`;
  }));
  $('#resetW').addEventListener('click', () => act(async () => {
    const r = await api('api/weights', { reset: true });
    S.weights = r.weights;
    renderSliders();
    $('#clampNote').textContent = '已恢复默认权重 30/25/25/20';
  }));
  $('#resetBtn').addEventListener('click', async () => {
    if (!confirm('一键重置演示：恢复 24 名虚拟同学、默认权重，清空现场工单与压测报告？')) return;
    await api('api/reset', {});
    S.cur = null;
    S.report = null;
    S.weights = { ...S.meta.weights };
    renderSliders();
    for (const id of ['#stressMetrics', '#stressChecks', '#stressExports', '#stressList']) $(id).innerHTML = '';
    $('#clampNote').textContent = '';
    await refresh();
    loadReports();
    runLab();
  });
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
