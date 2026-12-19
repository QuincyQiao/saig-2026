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

// 共享向导只接收固定主题，日记、账目和本人确认留在业务页面。
function protectGuide() {
  const guide=window.SAIG_CHAT_PROFILES;
  if(guide){
    guide.readSafePageContext=()=>({title:'校园互助',activeTab:'使用帮助',summary:'仅介绍订单填写和匹配规则。',urlPath:''});
    guide.executeSafeAction=async()=>({ok:false,message:'请回到校园互助页面，由本人操作。'});
  }
  document.querySelectorAll('#saig-ai-hub option').forEach(el=>{if(el.textContent.trim()==='English')el.textContent='英语';});
}
if(typeof document!=='undefined'&&typeof window!=='undefined'&&document.addEventListener){
  if(window.SAIG_CHAT_PROFILES)protectGuide();
  document.addEventListener('DOMContentLoaded',protectGuide,{once:true});
  window.addEventListener('load',protectGuide,{once:true});
}

const relay=window.SAIGRelay;
let seat,linked=[],qrEntries=[],refreshSeq=0;
const sanitize=v=>String(v||'').replace(/\b(open|matched|exhausted|cancelled|released|timeout|pending|accepted|declined)\b/g,k=>STATUS[k]?.[0]||CSTATUS[k]||'').replace(/\b(?:deepseek|qwen|gpt|gemini|astra|local-fallback|local-reasoning-engine)[\w.-]*\b|\b\d+(\.\d+)?\s*ms\b/ig,'').replace(/\b[A-Z_]{4,}\b/g,'匹配条件').trim();
const QS = new URLSearchParams(location.search);
const ROLE_PARAM = (QS.get('role') || '').toLowerCase();
let MODE = ['requester', 'dispatcher', 'candidate'].includes(ROLE_PARAM) ? ROLE_PARAM : QS.get('view')==='dual'||ROLE_PARAM==='dual'||location.hash==='#stress'?'dual':'requester';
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
  const res = await relay.request(url(path), init);
  const data = await res.json().catch(() => ({}));
  if(res.status===403&&body===undefined&&seat.role!=='desk'){S.es?.close();relay.locked('接力已结束，请重新扫码。');throw Error('接力已结束')}
  if (!res.ok) throw Object.assign(new Error(sanitize(data.error) || '请求失败，请检查输入。'), { data, status: res.status });
  return data;
}

const bName = (id) => S.meta?.buildings.find((b) => b.id === id)?.name || id;
const nick = (name) => String(name).replace(/^虚拟同学·/, '');
const shortId = (id) => String(id || '').replace(/^VS/, 'S');
const pct = (v) => `${Math.round(v * 1000) / 10}%`;
const STATUS = { open: ['派单中', ''], matched: ['已成交', 'ok'], exhausted: ['无人可派', 'bad'], cancelled: ['已撤回', 'gray'] };
const CSTATUS = {
  pending: '待本人回复',
  accepted: '已接单',
  declined: '婉拒',
  timeout: '超时未回',
  released: '已有同学接单，无需回复'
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
    btn.setAttribute('aria-pressed',String(btn.dataset.roleMode===MODE));
  });
}

// ---------------- 初始化 ----------------
async function init() {
  seat=await relay.enter();
  if(seat.role!=='desk'){
    MODE=seat.role==='requester'?'requester':'candidate';
    if(MODE==='candidate')S.candId=seat.target.studentId;
    $('#rolePills').hidden=$('#qrBtn').hidden=true;
    document.body.classList.add('paired');
  }
  updateRoleBar();
  bindRoleAndQr();
  S.meta = await api('api/meta');
  linked=S.meta.linked||[];
  $('#endLink').hidden=!linked.length;
  if(seat.role==='requester'){
    $('#reqFrom').innerHTML=`<option value="${esc(seat.target)}">${esc(S.meta.identity)}</option>`;
    $('#reqFrom').disabled=true;
  }
  if (MODE === 'candidate') {
    $('#qrBtn').hidden=true;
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
  if(seat.role==='desk')loadReports();
  connectSSE();
  if(location.hash==='#stress'&&seat.role==='desk')$('#stressBtn').closest('details')?.setAttribute('open','');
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
      showCandToast('已有同学接单，你无需再回复');
    } else if (evType === 'request_cancelled' && payload?.released) {
      showCandToast('求助已撤回 · 本单已释放免打扰');
    }
    clearTimeout(S.refreshTimer);
    S.refreshTimer = setTimeout(() => refreshCandidateInbox().catch(()=>{}), 50);
    return;
  }
  clearTimeout(S.refreshTimer);
  S.refreshTimer = setTimeout(async () => {
    const prevId = S.cur?.id;
    await refresh();
    if (!prevId && S.requests[0]) select(S.requests[0].id);
    else if(seat.role==='desk')runLab();
  }, 80);
}

function connectSSE() {
  if (S.es) {
    try { S.es.close(); } catch {}
  }
  const sp = new URLSearchParams({ role: MODE });
  if (MODE === 'candidate' && S.candId) sp.set('student', S.candId);
  const es = relay.events(url(`api/events?${sp.toString()}`));
  S.es = es;
  es.addEventListener('hello', () => setSseStatus(true));
  es.addEventListener('ping', () => setSseStatus(true));
  es.onerror = () => {
    setSseStatus(false);
    if(seat.role!=='desk')relay.request(url('api/meta')).then(r=>{if(r.status===403){es.close();relay.locked('接力已结束，请重新扫码。')}}).catch(()=>{});
  };
  const events = [
    'request_created', 'round_dispatched', 'candidate_responded', 'round_simulated',
    'auto_matched', 'request_cancelled', 'dnd_changed', 'weights_changed',
    'ai_judged', 'ai_overridden', 'stress_tested', 'system_reset', 'student_added','link_updated','receiving_changed'
  ];
  for (const ev of events) {
    es.addEventListener(ev, (e) => {
      let data = {};
      try { data = JSON.parse(e.data || '{}'); } catch {}
      if (ev === 'request_created' && data.requestId) {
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
  const alias = nick(st.name);
  $('#candSoloBadge').textContent = `${alias} · ${st.dnd ? '免打扰中' : data.pendingCount ? `${data.pendingCount} 条待回复` : '待单中'}`;

  const dots = Array.from({ length: st.quota }, (_, i) => `<i class="${i < st.quotaLeft ? '' : 'u'}"></i>`).join('');
  const slotsText = (st.slots || []).map((x) => x.join('-')).join(' / ');
  $('#candProfile').innerHTML = `
    <div class="personal-prefs" ${seat.role==='desk'?'':'hidden'}><div><b>自动接单</b><p>${st.requireManual?'每一单都先问我':'按空闲时段、路程和意愿接单'}</p></div>
      <button type="button" id="candAuto" class="receive" role="switch" aria-label="自动接单" aria-checked="${!st.requireManual}"><i></i></button></div>
    <div class="cand-profile-top">
      <div class="cand-avatar-lg">${esc(nick(st.name).slice(0, 1))}</div>
      <div class="cand-profile-info">
        <h2>${esc(nick(st.name))}</h2>
        <div class="cand-profile-meta">${esc(bName(st.building))} · 信用 ${st.credit}</div>
        <div class="cand-profile-meta">空闲 ${esc(slotsText)} · 今日剩余邀请 <span class="dots">${dots}</span> ${st.quotaLeft}/${st.quota}${st.cooling ? ' <span class="tag warn">冷却中</span>' : ''}</div>
      </div>
    </div>
    <div class="cand-dnd-row">
      <div><b>${st.dnd?'已暂停接收新邀请':'正在接收顺路邀请'}</b></div>
      <button type="button" id="candDndBtn" class="cand-dnd-btn ${st.dnd ? 'is-on' : ''}">${st.dnd ? '关闭免打扰' : '开启免打扰'}</button>
    </div>`;

  $('#candAuto').onclick=async e=>{
    e.currentTarget.disabled=true;
    try{
      await api('api/receiving',{studentId:st.id,automatic:!!st.requireManual});
      await refreshCandidateInbox();
    }catch(err){showCandToast(err.message);$('#candAuto').disabled=false}
  };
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
      ? (item.releasedNotice || '已有同学接单，无需回复')
      : (CSTATUS[item.myStatus] || item.myStatus);
    const dims = S.meta?.weightLabels ? Object.keys(S.meta.weightLabels).map((k) => {
      const val = item.myBreakdown?.[k] ?? 0;
      return `<span class="tag gray">${esc(S.meta.weightLabels[k])} ${val}</span>`;
    }).join('') : '';
    const acts = item.canRespond&&item.automatic
      ? `<div class="stamp">${item.proposedUntil?'条件合适，即将自动接单':'正在匹配，暂时不用回复'}</div>`
      :item.canRespond
      ? `<div class="acts">
          <button type="button" class="acc" ${st.dnd?"disabled":""} data-cand-act="accept" data-rid="${esc(item.requestId)}">立即接单</button>
          <button type="button" class="dec" data-cand-act="decline" data-rid="${esc(item.requestId)}">婉拒</button>
          <button type="button" hidden disabled data-cand-act="timeout" data-rid="${esc(item.requestId)}">暂不方便</button>
        </div>`
      : `<div class="stamp ${esc(item.myStatus)}">${esc(stampText)}</div>`;
    return `<article class="cand-task ${cls}">
      <div class="row between">
        <span class="tag">${item.matchedByMe?(item.automatic?"已自动接单":"已接单"):item.canRespond?(item.automatic?"收到邀请":"这单请你亲自回复"):"过往邀请"}</span>
        <span class="tag ok">约定 ${item.points} 虚拟积分</span>
      </div>
      <h3>${esc(item.text)}</h3>
      <div class="chips">
        <span class="tag gray">${esc(item.categoryName)}</span>
        <span class="tag gray">${esc(item.buildingName)}</span>
        <span class="tag gray">${esc(item.window.start)}-${esc(item.window.end)}</span>
      </div>
      <details class="match-why"><summary>为什么适合我</summary><span class="tag">匹配分 ${item.myScore}</span>
      <div class="why"  style="margin-top:8px">${esc(sanitize(item.myReason))}</div>
      <div class="chips" style="margin-top:6px">${dims}</div></details>
      ${acts}
    </article>`;
  };

  const active=inbox.filter(x=>x.matchedByMe);
  let html=pending.map(renderCard).join('')+active.map(renderCard).join('');
  if(!html)html=`<div class="card empty">${st.dnd?'已开启免打扰':'还没有合适的邀请'}<br><span class="small muted">${st.dnd?'关闭后继续接收新邀请':'有顺路的求助时，会出现在这里。'}</span></div>`;
  const past=history.filter(x=>!x.matchedByMe);
  if(past.length)html+=`<details class="card"><summary>过往邀请（${past.length}）</summary>${past.map(renderCard).join('')}</details>`;
  const prefs = Object.entries(st.prefs || {}).sort((a, b) => b[1] - a[1]);
  const prefHtml = prefs.map(([k, v]) => {
    const cname = S.meta?.categories?.find((c) => c.id === k)?.name || k;
    return `<div class="dim"><span>${esc(cname)}</span><div class="tr"><i style="width:${Math.round(v * 100)}%"></i></div><b>${Math.round(v * 100)}%</b></div>`;
  }).join('');
  html += `<details class="card"><summary>我的互助偏好与邀请次数</summary>
    <div class="dims" style="margin-bottom:10px">${prefHtml || '<span class="muted small">常规互助意愿</span>'}</div>
    <div class="kv">
      <span>单轮最大问询人数</span><b>≤ 3 位（硬上限）</b>
      <span>他人接单后</span><b>无需再答复</b>
      <span>今日剩余被问配额</span><b>${st.quotaLeft} / ${st.quota} 次</b>
      <span>连续冷却机制</span><b>近 3 单问 2 次自动冷却</b>
      <span>个人信息保护</span><b>只看本人任务 · 屏蔽全校池</b>
    </div>
  </details>`;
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
  const seq=++refreshSeq;
  const qs = new URLSearchParams({ status: $('#histStatus').value, q: $('#histQ').value.trim() });
  if(seat.role==='requester'){
    const result=await api(`api/requests?${qs}`);
    if(seq!==refreshSeq)return;
    S.requests=result.requests;S.cur=S.requests.find(r=>r.id===S.cur?.id)||S.requests[0]||null;
    renderAll();return;
  }
  const [st, rq, stats, audit] = await Promise.all([api('api/students'), api(`api/requests?${qs}`), api('api/stats'), api('api/privacy-audit')]);
  if(seq!==refreshSeq)return;
  linked=rq.linked||[];
  $('#endLink').hidden=!linked.length;
  const delegated=linked.includes('requester');
  $('#linkedHint').hidden=!delegated;
  $('#createBtn').closest('section').inert=delegated;
  $('#createBtn').hidden=delegated;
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
  showMandate();
  if(seat.role==='requester')return;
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
    else if (r.status === 'matched') rp.textContent = `已匹配 · ${nick(r.matched.name)}`;
    else if (r.status === 'cancelled') rp.textContent = '已撤回';
    else if (r.rounds.length) rp.textContent = `第${r.rounds.length}轮问询中`;
    else rp.textContent = '待平台派单';
  }
  const cp = $('#candPhoneStatus');
  const rd = curRound();
  if (cp) {
    if (!rd) cp.textContent = '等待派单';
    else if (S.cur?.status === 'matched') cp.textContent = `第${rd.no}轮已有回复`;
    else cp.textContent = `第${rd.no}轮 · 已询问 ${rd.candidates.length} 人`;
  }
}

function select(id) {
  S.cur = S.requests.find((r) => r.id === id) || null;
  S.viewRound = null;
  $('#clampNote').textContent = '';
  renderAll();
  if(seat.role==='desk')runLab();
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
  $('#liveSummary').textContent = MODE==='requester'?('共 '+S.requests.length+' 条'):live ? `共 ${live.requests} · 成交 ${live.matched}${live.matched ? ` · 平均 ${live.avgMatchedRound} 轮` : ''}` : '';
  $('#reqList').innerHTML = S.requests.length
    ? S.requests.map((r) => {
        const [t, c] = STATUS[r.status] || ['', ''];
        const lab = r.status === 'matched' ? `第${r.matched.round}轮成交` : r.rounds.length ? `第${r.rounds.length}轮 · ${t}` : r.status === 'open' ? '待派单' : t;
        const when = r.createdAt ? new Date(r.createdAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '';
        return `<div class="reqitem ${S.cur?.id === r.id ? 'on' : ''}" data-id="${r.id}">${MODE==='requester'?'':'<span class="tag gray">'+esc(r.id)+'</span>'}<span class="t" title="${esc(r.text)}">${esc(r.text)}</span><span class="muted">${when}</span><span class="tag ${c}">${lab}</span></div>`;
      }).join('')
    : '<div class="empty">还没有发过求助</div>';
}

let guardTimer;
function guardLive() {
  clearTimeout(guardTimer);
  guardTimer = setTimeout(async () => {
    const text = $('#reqText').value.trim();
    const el = $('#guardHint');
    if (!text) return (el.textContent = ''), (el.className = 'guard');
    const g = await api('api/guard-check', { text }).catch(() => null);
    if (!g||$('#reqText').value.trim()!==text) return;
    el.className = `guard ${g.ok ? 'ok' : 'bad'}`;
    el.textContent = g.ok ? '' : `✕ ${g.violations.map((v) => v.label).join('；')}`;
  }, 200);
}

function previewBinding(){
  const ask=$('#reqText'), go=$('#previewTerms'), info=$('#suggestTerms'), use=$('#fillTerms')
  const names=['reqCat','reqBld','reqStart','reqEnd','reqPts']
  const snapshot=()=>JSON.stringify([ask.value,...names.map(id=>$('#'+id).value)])
  let pending=null,seq=0
  const clear=()=>{pending=null;seq++;go.disabled=false;info.hidden=true;use.hidden=true}
  async function check(words,signal){
    clear()
    const text=String(words||'').trim(),initial=snapshot(),id=seq
    if(!text){ask.focus();return '请先说说要做什么。'}
    go.disabled=true;info.hidden=false;info.textContent='正在识别，未发出邀请。'
    try{
      const r=await api('api/terms',{text})
      if(id!==seq)return ''
      if(signal?.aborted){clear();return ''}
      if(snapshot()!==initial)throw Error('表单已修改，请重新核对。')
      const v=r.parsed,w=v.window
      const fields=[v.category,v.building,w.start,w.end,v.points]
      const parts=[v.categoryName||'请选类别',v.buildingName||'请确认交接地点',w.start+' 至 '+w.end,
        w.source.includes('截止')?'按截止时间向前匹配':w.source.startsWith('默认')?'沿用当前时段建议':'',
        v.points==null?'请确认积分':v.points+' 积分']
      const differ=names.some((key,i)=>fields[i]!=null&&$('#'+key).value&&$('#'+key).value!==String(fields[i]))
      const msg=parts.filter(Boolean).join(' · ')+'。'+(differ?'采用会替换有差异的字段。':'')+'未发送邀请。'
      info.textContent=msg
      pending={initial,text,fields};use.hidden=false
      return msg
    }catch(e){if(id===seq)info.textContent=e.message;return e.message}
    finally{if(id===seq)go.disabled=false}
  }
  ask.saigAnswer=check
  go.onclick=()=>check(ask.value)
  go.disabled=false
  use.onclick=()=>{
    if(!pending)return
    if(snapshot()!==pending.initial){clear();info.hidden=false;info.textContent='表单已修改，请重新识别。';return}
    const {fields,text}=pending
    names.forEach((key,i)=>{if(fields[i]!=null)$('#'+key).value=String(fields[i])})
    ask.value=text;clear();guardLive()
    $('.edit-fields').open=true
  }
  ask.addEventListener('input',clear)
  $('#fillDemoBtn').addEventListener('click',clear)
}

async function createReq() {
  const button=$('#createBtn');
  if(button.disabled)return;
  button.disabled=true;
  $('#createErr').textContent = '';
  try {
    const body = {
      text: $('#reqText').value,
      category: $('#reqCat').value || undefined,
      building: $('#reqBld').value || undefined,
      start: $('#reqStart').value || undefined,
      end: $('#reqEnd').value || undefined,
      points: $('#reqPts').value === '' ? undefined : Number($('#reqPts').value),
      requesterId: $('#reqFrom').value || undefined,
      requireManual: $('#manual').checked,
      minFit:Number($('#minFit').value),
      maxCandidates:Number($('#maxCand').value)
    };
    const slot='dispatch-call:'+BASE;
    const previous=JSON.parse(sessionStorage.getItem(slot)||'null');
    const stamp=JSON.stringify(body);
    const hash=Array.from(new TextEncoder().encode(stamp)).reduce((a,b)=>Math.imul(a^b,16777619)>>>0,2166136261);
    body.idempotencyKey=previous?.hash===hash?previous.key:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    sessionStorage.setItem(slot,JSON.stringify({hash,key:body.idempotencyKey}));
    const receipt = await api('api/requests', body);
    // 回执可能被慢网截断。保留草稿和原请求编号，直到拿到可回查的求助。
    const request=receipt?.request;
    if(!request?.id)throw Error('未收到完整回执，请先查看「我的求助」。按原内容重试不会重复派单。');
    sessionStorage.removeItem(slot);
    $('#reqText').value = '';
    $('#reqText').dispatchEvent(new Event('input'));
    $('#guardHint').textContent = '';
    $('#histStatus').value = 'all';
    $('#histQ').value = '';
    await refresh();
    if(!S.requests.some(r=>r.id===request.id))S.requests.unshift(request);
    select(request.id);
    if(MODE==='requester')window.scrollTo({top:0});
  } catch (e) {
    const v = e.data?.violations;
    $('#createErr').textContent = v?.length ? `${e.message}：${v.map((x) => x.label).join('；')}` : e.message;
    refresh().catch(()=>{});
  } finally {button.disabled=false}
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
    [r.valid ? r.avgRounds : '—', r.valid===r.matched ? '平均成交轮次' : '平均轮次（含未接）', r.checks.avgRoundsLe3],
    [`${r.hitRate}%`, '≤3轮命中率', r.hitRate >= 80],
    [r.maxPerRound, '单轮最多人数', r.checks.allRoundsLe3],
    [`${r.antiSpamPct}%`, '总防骚扰率', true]
  ].map(([v, l, ok]) => `<div class="metric ${ok ? 'pass' : 'fail'}"><b>${v}</b><span>${l}</span></div>`).join('');
  const ck = (ok, t) => `<span class="tag ${ok ? 'ok' : 'bad'}">${ok ? '✓' : '✕'} ${t}</span>`;
  $('#stressChecks').innerHTML = [
    ck(r.checks.allRoundsLe3, '每轮人数 ≤3'),
    ck(r.checks.avgRoundsLe3, r.valid ? `平均 ${r.avgRounds} 轮（目标 ≤3）` : '没有有效求助'),
    r.valid>r.matched ? `<span class="tag warn">${r.valid-r.matched} 条未接，按实际询问轮数加 1 计入平均</span>` : '',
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
  if(seat.role!=='desk'||!['dual','dispatcher'].includes(MODE))return;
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
  $('#dispatchBtn').hidden=!!r?.pilot;
  $('#dispatchBtn').disabled = !open||!!pending;
  $('#dispatchBtn').textContent = r?.rounds.length ? `下一轮（第 ${nextNo} 轮）` : '派出第 1 轮';
  $('#simBtn').disabled = !(open && pending);
  $('#autoBtn').hidden=!!r?.pilot||!open;
  $('#autoBtn').disabled = !open;
  $('#aiBtn').disabled = !r;
  $('#cancelBtn').hidden=!!r?.pilot;
  $('#cancelBtn').disabled = !open||linked.includes('requester');
  if (!r) return (head.innerHTML = '<div class="empty">填写求助内容，或选择历史记录。</div>');
  const [t, c] = STATUS[r.status] || ['', ''];
  const matched = r.matched ? `<span class="tag ok">${esc(nick(r.matched.name))} 第${r.matched.round}轮接单 · 约定 ${r.points} 积分</span>` : '';
  head.innerHTML = `<h3>${esc(r.text)}</h3><div class="chips">
    <span class="tag gray">${r.id}</span><span class="tag">${esc(r.categoryName)}</span><span class="tag">${esc(r.buildingName)}</span>
    <span class="tag">${r.window.start}-${r.window.end}</span><span class="tag">${r.points} 虚拟积分</span>
    ${r.requesterId ? `<span class="tag gray">发起：${esc(nick(S.students.find((s) => s.id === r.requesterId)?.name || r.requesterId))}</span>` : ''}
    ${(r.skills || []).map(skill => `<span class="tag">${esc(sanitize(skill))}</span>`).join('')}
    ${r.urgency ? `<span class="tag ${r.urgency === 'high' ? 'warn' : 'gray'}">${({ high: '紧急', normal: '常规', low: '不急' })[r.urgency] || '常规'}</span>` : ''}
    <span class="tag ${c}">${t}</span>${matched}</div>
    ${r.aiSummary&&r.aiModel?`<div class="small">${esc(sanitize(r.aiSummary))}</div>`:''}`;
}

function renderAi() {
  const j=S.cur?.aiJudge,el=$('#aiCard');
  el.hidden=!j;if(!j)return;
  const options={AUTO_BLOCK:'暂停询问',DISPATCH:'建议询问',AUTO_DISPATCH:'建议询问',EXPAND:'建议扩大范围',HOLD:'暂缓询问',ESCALATE_REVIEW:'请本人核查'};
  const outcome=options[j.decision]||'匹配建议';
  el.innerHTML=`<h2>${outcome}</h2><div class="why">${esc(sanitize(j.reasoning))}</div>
    <div class="chips">${(j.evidence||[]).map(e=>`<span class="tag gray">${esc(sanitize(e))}</span>`).join('')}</div>
    <div class="muted small">仅核查现有记录，不额外联系候选人。</div>
    <div hidden inert class="acts ovr"><input id="ovNote" maxlength="120"><button data-ov="ACCEPT">采纳</button><button data-ov="REJECT">驳回</button><button data-ov="MANUAL">人工复核</button></div>`;
}

function showMandate(){
  const r=S.cur,solo=seat.role==='requester'||MODE==='requester';
  const box=$('#mandate'),me=$('#ownRequest');
  box.hidden=solo||!r?.pilot||r.status!=='open';
  me.hidden=!solo||!r;
  if(!r)return;
  const rd=r.rounds.at(-1),p=r.pilot;
  const waiting=(rd?.candidates||[]).filter(c=>c.status==='pending').length;
  const name=nick(rd?.candidates.find(c=>c.studentId===p?.proposal)?.name||'虚拟同学');
  const grace=p?.phase==='grace'&&r.status==='open';
  const text=r.status==='matched'?`${nick(r.matched.name)}已接单，等待履约。${r.points} 积分尚未结算。`:
    r.status==='cancelled'?'求助已撤回。':r.status==='exhausted'?'本次没有匹配成功。可调整时间或地点后再试。':
    grace?(seat.role==='requester'?'找到顺路同学，即将接单':`${name}符合接单条件`):p?.manual?`第 ${rd?.no||1} 轮 · 等待 ${waiting} 位同学本人回复`:'正在核对空闲时间和接单条件…';
  const summary=`<strong>${esc(text)}</strong>${grace?`<span id="remaining" data-until="${Number(p.until)}">3 秒</span>`:''}`;
  const buttons=`<div class="controls">${r.status==='open'&&p&&!p.manual&&!linked.includes('requester')?'<button data-do="pause">改为手动</button>':''}${r.status==='open'&&!linked.includes('requester')?'<button data-do="cancel">撤回求助</button>':''}</div>`;
  const html=`<div class="mandateRow">${summary}</div>${buttons}`;
  if(solo)me.innerHTML=`<p class="task-title">${esc(r.text)}</p><p>${esc(r.buildingName)} · ${esc(r.window.start)} – ${esc(r.window.end)} · ${r.points} 积分</p>`+html;
  else {me.innerHTML='';box.innerHTML=html+(p?.manual?'<p>本轮全部婉拒或到期后，系统才会联系下一组。</p>':'<p>匹配成功后仍需双方履约，不会自动发放积分。</p>')}
  for(const el of [box,me])el.onclick=async e=>{
    const op=e.target.closest('button')?.dataset.do;if(!op)return;
    e.target.disabled=true;
    try{await api(op==='pause'?'api/pause':`api/requests/${r.id}/cancel`,op==='pause'?{requestId:r.id}:{});await refresh()}
    catch(ex){$('#createErr').textContent=ex.message;e.target.disabled=false}
  };
  if(seat.role==='requester')$('#reqPhoneStatus').textContent=STATUS[r.status][0];
}
setInterval(()=>{const el=$('#remaining');if(el){const n=Math.max(0,Math.ceil((Number(el.dataset.until)-Date.now())/1000));el.textContent=n?n+' 秒':'正在核对'}},100);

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
  if (!r || !r.rounds.length) return (el.innerHTML = `<div class="empty">${r ? '先问最合适的 1 至 3 位同学' : ''}</div>`);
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
    const alias = nick(c.name);
    const soloHref = roleUrl('candidate', alias);
    const stampLabel = c.status === 'released'
      ? (S.cur?.status === 'cancelled' ? '发单人已撤回' : '已有同学接单，无需回复')
      : `${CSTATUS[c.status]}${c.p !== undefined ? ` · 接单概率${Math.round(c.p * 100)}%` : ''}`;
    const remote=linked.includes('candidate-'+c.studentId);
    const acts = c.status === 'pending' && latest && S.cur.status === 'open'&&!remote&&S.cur.pilot?.manual!==false
      ? `<div class="acts"><button class="acc" data-act="accept" data-sid="${c.studentId}">接单</button><button class="dec" data-act="decline" data-sid="${c.studentId}">婉拒</button><button hidden disabled data-act="timeout" data-sid="${c.studentId}">超时</button></div>`
      : `<div class="stamp ${c.status}">${esc(remote&&c.status==="pending"?"请在本人手机回复":c.replyReason||(c.status==='pending'&&S.cur.pilot&&!S.cur.pilot.manual?(S.cur.pilot.proposal===c.studentId?'拟接单 · 可撤回':'核对接单条件中'):stampLabel))}</div>`;
    return `<div class="cand ${c.status}">
      <div class="cand-mini-bar">
        <span>候选 ${c.rank}</span>
        <span>${c.minPoints?`最低 ${c.minPoints} 积分`:esc(nick(c.name))}</span>
      </div>
      <div class="hd"><span class="rank">${c.rank}</span><div class="nm">${esc(nick(c.name))}<small>${esc(bName(c.building))}</small></div><div class="score">${c.score}<small>/100</small></div></div>
      <div class="dims">${dimBars(c.breakdown, W)}</div><div class="why">${esc(sanitize(c.reasonText))}</div>${acts}</div>`;
  }).join('') + (rd.candidates.length < 3 ? `<div class="card candEmpty empty">本轮仅 ${rd.candidates.length} 位合适人选，宁缺毋滥</div>` : '');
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
  if(seat.role!=='desk'||!['dual','dispatcher'].includes(MODE))return;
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
  $('#labOut').innerHTML = `<div class="labGrid">${col('默认权重 前三名', L.baselineTop, L.baseline, () => '')}${col(`当前滑块 前三名 ${L.changed ? '<span class="tag warn">名单变化</span>' : '<span class="tag gray">名单未变</span>'}`, L.top, L.weights, () => '')}</div>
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
    ['服务端钳制(>3人)', `${s.clampBlocks} 次`],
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
function renderQrCards(){
  const origin=$('#qrOriginSelect').value||location.origin;
  $('#qrGrid').innerHTML=qrEntries.map(c=>{
    const full=origin+roleUrl(c.role,c.id)+'#join='+c.ticket;
    return `<div class="saig-qr-card"><h4>${esc(c.title)}</h4><p>${esc(c.sub)}</p>${window.SAIG_QR_SVG(full,{border:4,label:c.title})}</div>`;
  }).join('');
}

async function openQrModal(){
  if(seat.role!=='desk')return;
  const r=S.cur;
  $('#qrNote').hidden=!(r?.status==='open'&&r.pilot&&!r.pilot.manual);
  const reqId=S.cur?.requesterId||$('#reqFrom').value||S.students[0].id;
  const parties=[];
  if(!linked.includes('requester'))parties.push({
    role:'requester',key:'requester',target:reqId,title:'发单人 · '+nick(S.students.find(s=>s.id===reqId)?.name),sub:'本人发单或撤回'
  });
  if(S.cur?.status==='open'&&S.cur?.pilot?.manual){
    for(const c of curRoundLatest()?.candidates||[]){
      if(c.status!=='pending'||linked.includes('candidate-'+c.studentId))continue;
      parties.push({role:'candidate',key:'candidate-'+c.studentId,id:c.studentId,target:{studentId:c.studentId,requestId:S.cur.id},
        title:'候选人 · '+nick(c.name),sub:'仅回复第 '+curRoundLatest().no+' 轮的这份邀请'});
    }
  }
  const sel=$('#qrOriginSelect');
  const origins=[location.origin,...(S.meta?.lanHosts||[]).map(h=>location.protocol+'//'+h+(location.port?':'+location.port:''))];
  sel.innerHTML=origins.map(o=>`<option value="${esc(o)}">${esc(o)}</option>`).join('');
  sel.parentElement.hidden=origins.length<2;
  if(parties.length){
    const tickets=await relay.invite(parties.map(p=>({role:p.key,target:p.target})));
    qrEntries=parties.map(c=>({...c,ticket:tickets[c.key]}));renderQrCards();
  }else $('#qrGrid').innerHTML='<p>没有尚未接力的候选人。发单后，可在此查看当轮邀请。</p>';
  $('#qrModal').hidden=false;
}

function bindRoleAndQr() {
  $('#endLink').onclick=()=>{if(confirm('结束所有手机接力并收回邀请？已发出的求助和回复会保留。'))relay.end()};
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#qrModal').hidden=true});
  document.addEventListener('click',async e=>{
    const link=e.target.closest('#stressExports a,#reportList a');
    if(!link)return;
    e.preventDefault();
    try{
      const r=await relay.request(link.href);if(!r.ok)throw Error();
      const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());
      a.download='批量匹配-'+new URL(link.href).pathname.split('/').pop();a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),10000);
    }catch{$('#stressChecks').textContent='导出失败，请重新核对权限。'}
  });
  $('#rolePills').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-role-mode]');
    if (!btn||seat.role!=='desk') return;
    const next = btn.dataset.roleMode;
    $('.role-more').open=false;
    if(next===MODE)return;
    if (next === 'candidate') {
      const firstCand=S.cur?.matched?.studentId||S.cur?.pilot?.proposal||curRound()?.candidates?.find(c=>c.status==='pending')?.studentId;
      if(firstCand&&linked.includes('candidate-'+firstCand)){
        $('#linkedHint').hidden=false;$('#linkedHint').textContent='请在已扫码的接单手机查看这份邀请。';return;
      }
      location.href=roleUrl('candidate',firstCand?shortId(firstCand):'');
      return;
    }
    if (MODE === 'candidate') {
      location.href = roleUrl(next);
      return;
    }
    MODE = next;
    history.replaceState(null, '', roleUrl(next));
    updateRoleBar();renderAll();runLab();loadReports();
  });
  $('#qrBtn').addEventListener('click',()=>openQrModal().catch(e=>$('#createErr').textContent=e.message));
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
  const slot='matching-manual:'+BASE+':'+(seat.target||seat.role);
  const manual=$('#manual');
  manual.checked=localStorage.getItem(slot)==='yes';
  function syncMode(){
    $('#minFit').disabled=manual.checked;
    $('#reqAuto').setAttribute('aria-checked',String(!manual.checked));
    $('#terms').textContent=manual.checked?'每一单都由接单同学亲自回复':'按空闲、路程和意愿匹配，3 秒内可撤回';
  }
  function changeMode(){
    localStorage.setItem(slot,manual.checked?'yes':'no');
    syncMode();
  }
  $('#reqAuto').onclick=()=>{manual.checked=!manual.checked;changeMode()};
  manual.addEventListener('change',changeMode);
  syncMode();
  previewBinding();
  $('#reqText').addEventListener('input', guardLive);
  $('#createBtn').addEventListener('click', createReq);
  $('#reqText').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) createReq(); });
  $('#fillDemoBtn').addEventListener('click', () => {
    $('#reqText').value = S.meta.demoRequests[0];
    guardLive();
  });
  $('#createBtn').disabled=$('#fillDemoBtn').disabled=false;
  if($('#reqText').value.trim())guardLive();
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
    $('#clampNote').textContent = '已核对匹配条件。';
  }));
  $('#aiCard').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-ov]');
    if (b) act(() => api('api/ai/judge/override', { requestId: S.cur.id, decision: b.dataset.ov, note: $('#ovNote')?.value || '' }));
  });
  $('#autoBtn').addEventListener('click',()=>act(()=>api('api/pause',{requestId:S.cur.id})));
  $('#cancelBtn').addEventListener('click',()=>act(()=>api(`api/requests/${S.cur.id}/cancel`,{})));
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

}

init().catch(e=>relay.locked(sanitize(e.message)));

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
