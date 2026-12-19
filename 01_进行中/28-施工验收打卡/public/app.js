// 蜂鸟创意 · 施工验收打卡 —— 原生 JS，无任何外部依赖
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (iso) => { const d = new Date(iso); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ISSUE_TAG = { region: '局部', missing: '缺项', checklist: '清单', color: '色偏', tilt: '歪斜', shift: '偏移', text: '错字', global: '整体' };
const VERDICT = { pass: ['v-pass', '合格完成'], missing: ['v-missing', '缺项漏装'], mismatch: ['v-mismatch', '与效果图不符'] };
const unique=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
const plain=v=>String(v??'').replace(/\b(?:deepseek|gpt|astra|gemini|qwen|claude|fn-diff|local-rules|local-reasoning-engine)[\w.-]*/ig,'')
  .replace(/(?:\d+(?:\.\d+)?\s*(?:ms\b|毫秒)|\b(?:[A-Za-z]+_)+\w+\b|[a-f0-9]{48,})/gi,'')
  .replace(/P0\b/g,'紧急').replace(/P1\b/g,'限期').replace(/P2\b/g,'常规').replace(/PM-01/g,'负责人')
  .replace(/TB-0([1234])/g,(_,n)=>['','舞台班组','门头班组','市集班组','导视班组'][Number(n)])
  .replace(/模型|引擎/g,'智能服务').replace(/原子落盘|落盘/g,'保存').replace(/覆写/g,'复核').replace(/自检清单 0\/0 项全部勾选通过/g,'未提供自检凭据')
const human=v=>esc(plain(v))
const crewName=id=>S.meta?.crews.find(c=>c.code===id)?.name||plain(id)
// 隐患分级（前端展示口径）：高 = 缺失/歪斜/整体不符，需停手整改；中 = 偏移/错字/清单未完成；低 = 色偏
const GRADE = { region: 2, missing: 3, tilt: 3, global: 3, shift: 2, text: 2, checklist: 2, color: 1 };
const GRADE_TAG = { 3: ['g-h', '高'], 2: ['g-m', '中'], 1: ['g-l', '低'] };
const topGrade = (issues = []) => issues.reduce((m, i) => Math.max(m, GRADE[i.type] || 1), 0);
const gradeChip = (g) => (g ? `<span class="grade ${GRADE_TAG[g][0]}">隐患 ${GRADE_TAG[g][1]}</span>` : '');

// 线性图标（stroke 1.65，round），替代 emoji / 字符图标
const ICON = {
  pass: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  missing: '<path d="M12 4.5l8.5 15h-17z"/><path d="M12 10v4.2M12 17h.01"/>',
  mismatch: '<circle cx="12" cy="12" r="8.5"/><path d="M9 9l6 6M15 9l-6 6"/>',
  progress: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  ai: '<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2.5V5M15 2.5V5M9 19v2.5M15 19v2.5M2.5 9H5M2.5 15H5M19 9h2.5M19 15h2.5"/><path d="M9.5 14.5l1.6-5h1.8l1.6 5M10.1 12.8h3.8"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0112 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2.2 2.2 0 004 0"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 00-1.5-1.5H6A1.5 1.5 0 004.5 6v8A1.5 1.5 0 006 15.5h2.5"/>',
  user: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 19.5a6.5 6.5 0 0113 0M15.5 12.5l2 2 4-4"/>',
  shield: '<path d="M12 3l7 3v5.5c0 4.3-2.9 7.9-7 9.5-4.1-1.6-7-5.2-7-9.5V6z"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
  logout: '<path d="M14 4.5H6.5A1.5 1.5 0 005 6v12a1.5 1.5 0 001.5 1.5H14M10 12h10M16.5 8.5L20 12l-3.5 3.5"/>',
  arrow: '<path d="M5 12h14M13.5 6.5L19 12l-5.5 5.5"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 015.5 7h2.2l1.6-2.2h5.4L16.3 7h2.2A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5z"/><circle cx="12" cy="12.8" r="3.4"/>',
};
const ic = (k, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

const URL_PARAMS = new URLSearchParams(location.search);
const PORTAL = ['crew', 'manager'].includes(URL_PARAMS.get('portal')) ? URL_PARAMS.get('portal') : null;
const IS_EMBED = URL_PARAMS.get('embed') === '1';
const AUTH_KEY = PORTAL === 'crew' ? 'fn-auth-crew' : PORTAL === 'manager' ? 'fn-auth-manager' : 'fn-auth';
const SESSION=AUTH_KEY+'-'+location.pathname.replace(/index\.html$/,'')

if (IS_EMBED) document.body.classList.add('is-embed');
if (PORTAL) document.body.classList.add(`portal-${PORTAL}`);

const S = {
  auth: null, meta: null, points: [], reworks: [], view: 'crew', zone: null, sel: null, photo: null,
  stage: 'done', prog: null, filter: 'all', timer: null, role: PORTAL || 'crew', sseAbort: null,
  pendingHandoff: null,
};
const blobCache = new Map();

function toast(msg) { const t = $('#toast'); t.textContent = plain(msg); t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }

// 相对路径请求：兼容子路径反向代理（/saig26/run/28/~room/api/... 与根路径 ./api/... 均可）
const rel = (p) => './' + String(p || '').replace(/^(?:\.\/|\/)+/, '');

function portalEntryUrl(targetPortal) {
  const basePath = location.pathname.replace(/\/(?:index\.html|split\.html)?$/, '/');
  let origin = location.origin;
  if (/^(localhost|127\.0\.0\.1)$/i.test(location.hostname) && S.meta?.lanIp) {
    const portPart = location.port || String(S.meta.port || 8828);
    origin = `${location.protocol}//${S.meta.lanIp}:${portPart}`;
  }
  const suffix = targetPortal === 'split' ? 'split.html' : `?portal=${targetPortal}`;
  return `${origin}${basePath}${suffix}${S.auth?.field&&targetPortal!=='split'?'&project='+encodeURIComponent(S.auth.pid):''}`;
}

function renderQrMarkup(targetPortal, label) {
  const entryUrl = portalEntryUrl(targetPortal);
  if (typeof window.SAIG_QR_SVG === 'function') {
    return { url: entryUrl, svg: window.SAIG_QR_SVG(entryUrl, { border: 2, label }) };
  }
  return { url: entryUrl, svg: `<img alt="${esc(label)}" src="${rel(`/api/qr.svg?portal=${encodeURIComponent(targetPortal)}`)}">` };
}

function renderManagerQr() {
  const box = $('#mgrQrSvg');
  const urlEl = $('#mgrQrUrl');
  if (!box || !urlEl) return;
  const { url, svg } = renderQrMarkup('crew', '施工师傅手机端扫码入口');
  box.innerHTML = svg;
  urlEl.textContent = '复制施工端入口链接'
  urlEl.setAttribute('role','button');urlEl.tabIndex=0
  urlEl.onclick=async()=>toast(await copyText(url)?'施工入口已复制，仍需口令进入':'请打开扫码入场查看链接')
  urlEl.onkeydown=e=>{if(e.key==='Enter')urlEl.click()}
}

function openQrDialog() {
  const body = $('#qrModalBody');
  const dlg = $('#qrDialog');
  if (!body || !dlg) return;
  const crewQr = renderQrMarkup('crew', '施工师傅手机端');
  const mgrQr = renderQrMarkup('manager', '项目经理指挥台');
  body.innerHTML = `
    <div class="saig-qr-grid">
      <div class="saig-qr-card">
        <b>施工师傅手机端</b>
        <div>${crewQr.svg}</div>
        <code>${esc(crewQr.url)}</code>
        <p class="small mute">请使用班组口令进入内部项目。</p>
      </div>
      <div class="saig-qr-card">
        <b>项目经理指挥台</b>
        <div>${mgrQr.svg}</div>
        <code>${esc(mgrQr.url)}</code>
        <p class="small mute">请使用负责人口令进入内部项目。</p>
      </div>
    </div>`;
  if (!dlg.open) dlg.showModal();
}
if ($('#qrBtn')) $('#qrBtn').onclick = openQrDialog;
if ($('#qrClose')) $('#qrClose').onclick = () => $('#qrDialog')?.close();
if ($('#qrDialog')) $('#qrDialog').addEventListener('click', (e) => { if (e.target.id === 'qrDialog') e.target.close(); });
if (PORTAL === 'crew' || IS_EMBED) {
  if ($('#qrBtn')) $('#qrBtn').hidden = true;
  if ($('#splitLink')) $('#splitLink').hidden = true;
}

async function api(path, opts = {}) {
  const headers = { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(S.auth ? { Authorization: `Bearer ${S.auth.token}` } : {}) };
  const r = await fetch(rel(path), { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (opts.raw) return r;
  const data = await r.json().catch(() => ({}));
  if (r.status === 403 && /凭证/.test(data.reason || '')) logout();
  if (!r.ok) throw Object.assign(new Error(data.message || data.error || '当前操作未完成，请刷新后重试。'), { status: r.status, data });
  return data;
}

// 照片/效果图只通过带令牌的 fetch 拉取为本地 blob，不产生任何可转发 URL
async function blobUrl(path) {
  if (blobCache.has(path)) return blobCache.get(path);
  const r = await api(path, { raw: true });
  if (!r.ok) throw new Error('当前操作未完成，请刷新后重试。');
  const u = URL.createObjectURL(await r.blob());
  blobCache.set(path, u);
  return u;
}
const effectPath = (id) => `/api/projects/${S.auth.pid}/points/${id}/effect.svg`;

/* ---------- 登录 ---------- */
async function initLogin() {
  S.meta = await api('/api/meta');
  const projectId=URL_PARAMS.get('project')||sessionStorage.getItem(SESSION+'.project')||''
  $('#projSel').innerHTML='<option value="field">我的内部项目</option>'+S.meta.projects.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · 样例</option>`).join('')
  $('#projSel').value=projectId?'field':S.meta.projects[0].id
  $('#siteId').value=projectId
  $('#crewSel').innerHTML=S.meta.crews.map(c=>`<option value="${c.code}">${esc(c.name)}</option>`).join('')
  const hint=()=>{
    const field=$('#projSel').value==='field'
    $('#siteIdBox').hidden=!field
    $('#pinField').hidden=!field
    $('#codeInput').required=field
    $('#siteId').required=field
    $('#newSite').hidden=PORTAL==='crew'
    $('#projectHint').textContent=field?'现场照片仅在项目内查看。请使用当前角色的口令。':'样例仅使用合成照片。拍摄真实现场前，请先新建或选择内部项目。'
    $('#siteLogin').textContent=(field?'进入':'体验')+(S.role==='crew'?'施工打卡':'负责人看板')
    $('#loginErr').textContent=''
    $('#codeInput').value=''
  }
  $('#cCancel').onclick=()=>$('#newField').close()
  const form=$('#cProjectForm')
  $('#newSite').onclick=()=>{
    form.reset();form.querySelector('[role=alert]').textContent=''
    form.dataset.key=unique()
    $('#newField').showModal()
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    const data=Object.fromEntries(new FormData(form)),btn=form.querySelector('[type=submit]')
    const points=data.roster.split(/\r?\n/).filter(line=>line.trim()).map(line=>{
      const [name,zone,size,crew]=line.split(/[，,\t]/).map(x=>x.trim())
      return {name,zone,size,crew}
    })
    btn.disabled=true
    try{
      const r=await api('/api/projects',{method:'POST',body:{name:data.title,site:data.site,crewCode:data.crewCode,managerCode:data.managerCode,points,requestKey:form.dataset.key}})
      form.reset();$('#newField').close()
      $('#siteId').value=r.pid;$('#projSel').value='field'
      sessionStorage.setItem(SESSION,JSON.stringify(r))
      sessionStorage.setItem(SESSION+'.project',r.pid)
      await enter(r)
    }catch(err){form.querySelector('[role=alert]').textContent=plain(err.message)}
    finally{btn.disabled=false}
  }
  const applyPortalLoginUi = () => {
    const badge = $('#portalBadge');
    const hub = $('#portalHub');
    const guide = $('#crewLoginGuide');
    if (PORTAL === 'crew') {
      S.role = 'crew';
      $('#roleSeg').hidden = true;
      $('#crewField').hidden = false;
      if (badge) { badge.hidden = false; badge.textContent = '施工师傅手机端'; badge.className = 'portal-badge crew'; }
      if (hub) hub.hidden = true;
      if (guide) guide.hidden = false;
    } else if (PORTAL === 'manager') {
      S.role = 'manager';
      $('#roleSeg').hidden = true;
      $('#crewField').hidden = true;
      if (badge) { badge.hidden = false; badge.textContent = '项目经理指挥台'; badge.className = 'portal-badge mgr'; }
      if (hub) hub.hidden = true;
      if (guide) guide.hidden = true;
    } else {
      $('#roleSeg').hidden = false;
      $('#crewField').hidden = S.role !== 'crew';
      if (badge) badge.hidden = true;
      if (hub) hub.hidden = IS_EMBED;
      if (guide) guide.hidden = true;
    }
    hint();
  };
  $$('#roleSeg button').forEach((b) => b.onclick = () => {
    if (PORTAL) return;
    S.role = b.dataset.role;
    $$('#roleSeg button').forEach((x) => x.classList.toggle('on', x === b));
    $('#crewField').hidden = S.role !== 'crew';
    hint();
  });
  $('#projSel').onchange = hint;
  applyPortalLoginUi();
  $('#loginForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    try {
      const field=f.get('projectId')==='field'
      const projectId=field?$('#siteId').value.trim().toUpperCase():f.get('projectId')
      const r=await api('/api/login',{method:'POST',body:{projectId,role:S.role,crew:f.get('crew'),accessCode:field?f.get('accessCode'):'',sample:!field}})
      if(field)sessionStorage.setItem(SESSION+'.project',r.pid)
      sessionStorage.setItem(SESSION,JSON.stringify(r))
      $('#codeInput').value=''
      await enter(r)
    } catch (err) { $('#loginErr').textContent = err.message; }
  };
}

function stopSseStream() {
  if (S.sseAbort) { try { S.sseAbort.abort(); } catch {} S.sseAbort = null; }
}

function startSseStream() {
  stopSseStream();
  if (!S.auth) return;
  const ctrl = new AbortController();
  S.sseAbort = ctrl;
  let refreshTimer = null;
  const triggerRefresh = (evData) => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
      if (!S.auth || ctrl.signal.aborted) return;
      if (S.view === 'crew') {
        await Promise.all([loadReworks(), loadPoints()]);
        if (!$('.step[data-step="1"]').hidden) renderGrid();
        if (evData?.type === 'rework' && evData.pointId) toast(`收到经理整改工单：${evData.pointId}，请点击置顶红色任务重拍`);
      } else if (S.view === 'board') {
        loadBoard();
      }
    }, 120);
  };
  (async () => {
    try {
      const res = await fetch(rel(`/api/projects/${S.auth.pid}/events`), {
        headers: { Authorization: `Bearer ${S.auth.token}` },
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) return;
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n\n')) !== -1) {
          const chunk = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          let evType = 'message';
          let dataStr = '';
          for (const line of chunk.split('\n')) {
            if (line.startsWith('event:')) evType = line.slice(6).trim();
            else if (line.startsWith('data:')) dataStr += line.slice(5).trim();
          }
          if (evType === 'update' && dataStr) {
            try { triggerRefresh(JSON.parse(dataStr)); } catch {}
          }
        }
      }
    } catch { /* aborted or offline */ }
    if (!ctrl.signal.aborted && S.auth) {
      setTimeout(() => { if (!ctrl.signal.aborted && S.auth) startSseStream(); }, 3000);
    }
  })();
}

function logout() {
  sessionStorage.removeItem(SESSION);
  stopSseStream();
  if(S.auth)navigator.sendBeacon?.('./api/logout',new Blob([JSON.stringify({token:S.auth.token})],{type:'application/json'}))
  S.auth = null; S.reworks = []; lastAiVerdict = null; clearInterval(S.timer);
  blobCache.forEach((u) => URL.revokeObjectURL(u)); blobCache.clear();
  $('#dispatchBox').hidden = true; $('#dispatchOut').hidden = true; $('#dispatchOut').textContent = '';
  if ($('#reworkBanner')) $('#reworkBanner').hidden = true;
  if ($('#importedPlanCard')) $('#importedPlanCard').hidden = true;
  $('#detail').close();$('#qrDialog').close()
  S.points=[];S.sel=S.photo=S.prog=null;S.filter='all';lastAiHistory=[]
  for(const id of ['#progressPaper','#plist','#dEffect','#dPhoto','#dTimeline','#preview','#checks','#result','#ajHistList','#ajResult','#auditList','#pointGrid','#phead2','#phead3','#sims','#dReview'])$(id).replaceChildren()
  $('#ajDesc').value='';$('#remark').value='';$('#projSel').dispatchEvent(new Event('change'))
  $('#views').hidden = true; $('#crew').hidden = true; $('#board').hidden = true; $('#login').hidden = false; $('#who').innerHTML = '';
}

async function enter(auth) {
  if (PORTAL && auth.role !== PORTAL) {
    sessionStorage.removeItem(SESSION);
    toast(PORTAL === 'crew' ? '当前为施工师傅端，请使用师傅口令登录' : '当前为项目经理端，请使用负责人口令登录');
    return;
  }
  S.auth = auth;
  if (!S.meta) S.meta = await api('/api/meta');
  const proj=S.meta.projects.find(p=>p.id===auth.pid)||{name:auth.projectName}
  $('#fieldExit').onclick=logout
  $('#boardTitle').textContent=$('#crewTitle').textContent=proj.name
  $('#crewInfo').textContent=(auth.field?'内部项目':'样例')+'　/　'+crewName(auth.crew)
  $('#boardInfo').textContent=auth.field?auth.site+'　/　项目编号 '+auth.pid:'样例项目　/　合成照片，仅供演练'
  $('#aiJudgeCard').hidden=true
  $('.shoot').hidden=!auth.field
  $('.simhead').hidden=auth.field
  $('#sims').hidden=auth.field
  $('#codeJump').placeholder=auth.field?'点位编号，如 A01':'点位编号，如 S01'
  $('#login').hidden = true;
  const crewTab = $('#views button[data-view="crew"]');
  const boardTab = $('#views button[data-view="board"]');
  if (auth.role === 'crew') {
    if (crewTab) crewTab.hidden = false;
    if (boardTab) boardTab.hidden = true;
    $('#views').hidden = PORTAL === 'crew' || IS_EMBED;
  } else {
    if (crewTab) crewTab.hidden = true;
    if (boardTab) boardTab.hidden = false;
    $('#views').hidden = PORTAL === 'manager' || IS_EMBED;
  }
  $('#who').innerHTML = `<span class="pname">${esc(proj?.name || auth.pid)}</span><span class="tag">${esc(crewName(auth.crew))}</span><button class="link small" id="logout" aria-label="退出">${ic('logout')}<em>退出</em></button>`;
  $('#logout').onclick = logout;
  $('#resetBtn').hidden = auth.field||auth.role !== 'manager';
  $('.audit').hidden = auth.role !== 'manager';
  $('#csvBtn').hidden = auth.role !== 'manager';
  $('#dispatchBtn').hidden = auth.role !== 'manager';
  if ($('#mgrQrCard')) $('#mgrQrCard').hidden = auth.role !== 'manager';
  $('#dispatchBox').hidden = true; $('#dispatchOut').hidden = true; $('#dispatchOut').textContent = '';
  S.zone = auth.role === 'crew'&&!auth.field ? S.meta.crews.find((c) => c.code === auth.crew)?.zone : null;
  await loadPoints();
  if (auth.role === 'crew'){goStep(1);await loadReworks()}
  else {
    renderManagerQr();
    detectUpstreamHandoff();
  }
  switchView(auth.role === 'manager' ? 'board' : 'crew');
  startSseStream();
}

function switchView(v) {
  if (S.auth?.role === 'crew' && v !== 'crew') v = 'crew';
  if (S.auth?.role === 'manager' && v !== 'board') v = 'board';
  S.view = v;
  $$('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
  $('#crew').hidden = v !== 'crew'; $('#board').hidden = v !== 'board';
  clearInterval(S.timer);
  if (v === 'board') { loadBoard(); loadAiJudgements(); S.timer = setInterval(loadBoard, 6000); }
  else { loadReworks(); renderGrid(); }
}
$$('#views button').forEach((b) => b.onclick = () => switchView(b.dataset.view));

/* ---------- 师傅端：3 步打卡 + 待整改工单 ---------- */
async function loadPoints() {
  S.points = (await api(`/api/projects/${S.auth.pid}/points`)).points;
  syncAiJudgePoints();
}

async function loadReworks() {
  if (!S.auth) return;
  try {
    const data = await api(`/api/projects/${S.auth.pid}/reworks?status=open`);
    S.reworks = data.reworks || [];
  } catch {
    S.reworks = [];
  }
  renderReworkBanner();
}

function renderReworkBanner() {
  const banner = $('#reworkBanner');
  const listEl = $('#rwList');
  const cntEl = $('#rwCount');
  if (!banner || !listEl || !cntEl) return;
  const items = S.reworks || [];
  cntEl.textContent = String(items.length);
  banner.hidden = items.length === 0;
  if (!items.length) {
    listEl.innerHTML = '';
    return;
  }
  listEl.innerHTML = items.map((rw) => `
    <div class="rw-item ${rw.isMine ? 'mine' : ''}">
      <div class="rw-top">
        <span class="aj-haz h-${esc(rw.hazardLevel)}">${human(rw.hazardLevel)}</span>
        <b>${esc(rw.pointId)} · ${esc(rw.pointName)}</b>
        <span class="rw-crew">${human(rw.crew)}${rw.isMine ? ' · 本班组' : ''}</span>
      </div>
      <p class="rw-reason">${human(rw.reason)}</p>
      <div class="rw-foot">
        <span class="rw-dl">${human(rw.deadline)} · 下发人 ${human(rw.issuedBy)}</span>
        <button type="button" class="rw-go" data-rw-point="${esc(rw.pointId)}">立即重拍提交 →</button>
      </div>
    </div>`).join('');
  $$('[data-rw-point]', listEl).forEach((btn) => {
    btn.onclick = () => selectPoint(btn.dataset.rwPoint);
  });
}

function goStep(n) {
  $$('.step').forEach((s) => s.hidden = Number(s.dataset.step) !== n);
  $$('#stepper li').forEach((li) => { const k = Number(li.dataset.s); li.classList.toggle('on', k === n); li.classList.toggle('ok', k < n); });
  $('#result').hidden = true;
  window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
$$('[data-back]').forEach((b) => b.onclick = () => goStep(Number(b.dataset.back)));

function renderGrid() {
  const zones=[null,...new Set(S.points.map(p=>p.zone))]
  const cnt = (z) => S.points.filter((p) => !z || p.zone === z).length;
  $('#zoneTabs').innerHTML = zones.map((z) => `<button data-z="${esc(z||'')}" class="${(z || null) === S.zone ? 'on' : ''}">${esc(z || '全部')}<em>${cnt(z)}</em></button>`).join('');
  $$('#zoneTabs button').forEach((b) => b.onclick = () => { S.zone = b.dataset.z || null; renderGrid(); });
  const rwMap = new Map((S.reworks || []).map((r) => [r.pointId, r]));
  const list = S.points.filter((p) => !S.zone || p.zone === S.zone);
  $('#pointGrid').innerHTML = list.map((p) => {
    const rw = rwMap.get(p.id);
    return `<button class="pt s-${p.status} ${rw ? 'has-rw' : ''}" data-id="${p.id}"><b>${p.id}${rw ? ` <i class="pt-rw">待整改 ${human(rw.hazardLevel)}</i>` : ''}</b><span>${esc(p.name)}</span><small>${esc(p.size)} · ${human(p.crew)}</small><em class="pt-st">${esc(p.statusLabel || '')}</em><i class="dot"></i></button>`;
  }).join('');
  $$('#pointGrid .pt').forEach((b) => b.onclick = () => selectPoint(b.dataset.id));
}

function pointHead(p) {
  return `<div class="thumb" data-effect="${p.id}"></div><div class="pmeta"><b>${p.id} · ${esc(p.zone)}</b><h3>${esc(p.name)}</h3><p>${esc(p.size)} · ${esc(p.materials.join('、'))}</p><p>负责 ${human(p.crew)} · 当前 <span class="st s-${p.status}">${esc(p.statusLabel)}</span></p></div>`;
}
async function fillEffects(root) {
  for (const el of $$('[data-effect]', root)) {
    if(S.points.find(p=>p.id===el.dataset.effect)?.reference===false){el.textContent='待补参照';continue}
    try { el.innerHTML = `<img alt="效果图"  src="${await blobUrl(effectPath(el.dataset.effect))}">`; } catch { /* ignore */ }
  }
}

async function selectPoint(id) {
  const p = S.points.find((x) => x.id === id.toUpperCase());
  if (!p) return toast('未找到该点位码');
  S.sel = p; S.photo = null;
  $('#phead2').innerHTML = pointHead(p);
  fillEffects($('#phead2'));
  $('#sims').innerHTML = p.scenarios.map((s) => `<button class="sim e-${s.expect}" data-sc="${s.key}"><img alt=""><span>${esc(s.label)}</span></button>`).join('');
  goStep(2);
  for (const b of $$('#sims .sim')) {
    api(`/api/projects/${S.auth.pid}/points/${p.id}/sim/${b.dataset.sc}`).then((r) => {
      b.querySelector('img').src = r.dataUrl;
      b.classList.add('ready');
      b.onclick = () => usePhoto({ dataUrl: r.dataUrl, synthetic: true, label: r.label });
    }).catch(() => {});
  }
}
$('#codeJump').oninput = (e) => { const v = e.target.value.trim().toUpperCase(); if (/^[A-Z]\d{2}$/.test(v)) { e.target.value = ''; selectPoint(v); } };
if ('BarcodeDetector' in window) {
  $('#scanBtn').hidden = false;
  $('#scanBtn').onclick = () => $('#scanFile').click();
  $('#scanFile').onchange = async (e) => {
    try {
      const codes = await new window.BarcodeDetector().detect(await createImageBitmap(e.target.files[0]));
      const hit = codes.map((c) => /[A-Z]\d{2}/i.exec(c.rawValue)).find(Boolean);
      hit ? selectPoint(hit[0]) : toast('未识别到点位码');
    } catch { toast('扫码失败，请手动输入'); }
    e.target.value = '';
  };
}

// 真实照片：本地 canvas 缩放并转 PNG（≤640×480），原图不出设备
async function fileToPng(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 640 / img.naturalWidth, 480 / img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  } finally { URL.revokeObjectURL(url); }
}
$('#photoFile').onchange = async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  try { usePhoto({ dataUrl: await fileToPng(f), synthetic: false, label: '现场实拍' }); } catch { toast('图片读取失败'); }
  e.target.value = '';
};

function usePhoto(photo) {
  S.photo = photo;S.key=unique();S.stage='done';$('#stageSeg [data-stage=done]').click()
  const p = S.sel;
  $('#phead3').innerHTML = pointHead(p);
  fillEffects($('#phead3'));
  $('#preview').innerHTML = `<img alt="现场图" src="${photo.dataUrl}"><div class="wmk">${photo.synthetic ? '<span class="ai">AI合成模拟现场照片 · 演示</span>' : '<span></span>'}<span class="bar">${esc(S.meta.watermark)} · ${esc(S.auth.pid)}</span></div>`;
  $('#checks').innerHTML = p.checklist.map((c) => `<li><label><input type="checkbox" data-c="${c.id}" ${S.auth.field?'':'checked'}><span>${esc(c.label)}</span></label></li>`).join('');
  $('#remark').value = '';
  goStep(3);
}
$$('#stageSeg button').forEach((b) => b.onclick = () => { S.stage = b.dataset.stage; $$('#stageSeg button').forEach((x) => x.classList.toggle('on', x === b)); });

$('#submitBtn').onclick = async () => {
  if (!S.sel || !S.photo) return;
  const btn = $('#submitBtn'); btn.disabled = true; btn.textContent = '比对中…';
  const selfCheck = Object.fromEntries($$('#checks input').map((i) => [i.dataset.c, i.checked]));
  try {
    const r = await api(`/api/projects/${S.auth.pid}/checkins`, { method: 'POST', body: { pointId: S.sel.id, previousId:S.sel.lastId,idempotencyKey:S.key, image: S.photo.dataUrl, selfCheck, remark: $('#remark').value, stage: S.stage, crew: S.sel.crew } });
    showResult(r);
    await Promise.all([loadPoints(), loadReworks()]);
  } catch (err) { toast(err.message); }
  btn.disabled = false; btn.textContent = '提交打卡';
};

/* ---------- 外观初审卡片（师傅结果页与详情页共用同一形态） ---------- */
function verdictHtml(result, stage,reviewed=false) {
  if (stage === 'progress' || !result) {
    return `<div class="aihead"><span class="aitag">${ic('ai')}外观初审</span></div><div class="verdict v-progress">${ic('progress', 'vi')}已记录施工进度<span class="badge">施工中</span></div>`;
  }
  const [cls, defaultLabel] = VERDICT[result.verdict];const label=reviewed?'原始外观初审 · '+(result.verdictLabel||defaultLabel):result.verdictLabel||defaultLabel
  const sim = Math.max(0, Math.min(100, Number(result.similarity) || 0));
  const th = result.thresholds?.globalSim ?? S.points[0]?.thresholds?.globalSim;
  return `<div class="aihead"><span class="aitag">${ic('ai')}外观初审</span><span class="model">照片仅限项目内查看</span></div>
    <div class="verdict ${cls}">${ic(result.verdict, 'vi')}${label}${gradeChip(topGrade(result.issues))}${reviewed?'<span class="badge">负责人已复核</span>':result.needsReview?'<span class="badge">待负责人复核</span>':''}</div>
    <div ${result.similarity==null?'hidden':''} class="simbar ${cls}"><div class="row between"><span>效果图相似度</span><b>${sim}%</b></div><div class="sbtrack"><i style="transform:scaleX(${sim / 100})"></i>${th ? `<u style="left:${th}%" title="阈值 ${th}%"></u>` : ''}</div></div>`;
}
function issueLi(i) {
  const g = GRADE[i.type] || 1;
  return `<li class="t-${i.type} ${GRADE_TAG[g][0]}"><b>${ISSUE_TAG[i.type] || esc(i.type)}</b><span class="idet">${esc(i.detail)}</span><span class="grade ${GRADE_TAG[g][0]}">${GRADE_TAG[g][1]}</span></li>`;
}
function issuesHtml(result) {
  if (!result || !result.issues.length) return '';
  return `<ul class="issues">${[...result.issues].sort((a, b) => (GRADE[b.type] || 1) - (GRADE[a.type] || 1)).map(issueLi).join('')}</ul>`;
}
function explainHtml(result) {
  if (!result) return '';
  return `<details class="why-d"><summary>判定依据</summary><ul class="explain">${result.explain.map((x) => `<li>${human(x)}</li>`).join('')}</ul></details>`;
}
const signNote = '<p class="signoff">AI 初审仅供参考 · 安全验收须负责人现场签认</p>';

function showResult(r) {
  const c = r.checkin;
  $$('.step').forEach((s) => s.hidden = true);
  $$('#stepper li').forEach((li) => { li.classList.remove('on'); li.classList.add('ok'); });
  $('#result').hidden = false;
  $('#result').innerHTML = `${verdictHtml(c.result, c.stage)}
    <div class="mute small meta">${esc(c.pointId)} · ${esc(S.sel.name)} · 班组 ${human(c.crew)} · <time>${fmtTime(c.at)}</time></div>
    ${issuesHtml(c.result)}
    ${explainHtml(c.result)}
    <div class="sumline"><span>全场完成率 <b>${r.summary.completionRate}%</b></span><span>已完成 <b>${r.summary.done}/${r.summary.total}</b></span></div>
    ${signNote}
    <div class="row gap"><button class="primary grow" id="nextBtn">下一个点位</button><button class="ghost" id="againBtn">重拍本点</button></div>`;
  $('#nextBtn').onclick = () => { goStep(1); loadReworks(); renderGrid(); };
  $('#againBtn').onclick = () => goStep(2);
}

/* ---------- 上游 #26/#27 交接单监听与对照卡挂载 ---------- */
function readStoredHandoff() {
  for (const key of ['saig26_fengniao_handoff_28', 'saig26_fengniao_handoff', 'saig26_fengniao_handoff_27']) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && (Array.isArray(parsed.points) || Array.isArray(parsed.quote?.rows))) return parsed;
    } catch { /* ignore */ }
  }
  return null;
}

function detectUpstreamHandoff() {
  const found = S.pendingHandoff || readStoredHandoff();
  const statusEl = $('#handoffStatus');
  const importBtn = $('#importDetectedBtn');
  if (!statusEl || !importBtn) return;
  if (found) {
    S.pendingHandoff = found;
    const title = found.projectName || found.event || '上游布置方案';
    const cnt = (found.points || found.quote?.rows || []).length;
    statusEl.textContent = `已收到《${title}》，共 ${cnt} 项。`;
    importBtn.hidden = false;
  } else {
    importBtn.hidden = true;
  }
}

async function importUpstreamPlan(plan) {
  if (!S.auth || S.auth.role !== 'manager') return;
  try {
    if(S.auth.field&&!confirm('导入后，如本项目还未上传参照图或打卡，将以清单更新点位。如已有影像，只附加对照清单。继续导入？'))return
    const rows=plan.points||plan.quote?.rows||[]
    const points=rows.map(({id,zone,name,size,materials,material,crew,checklist,length,width,qty})=>({id,zone,name,size,materials,material,crew,checklist,length,width,qty}))
    const res=await api(`/api/projects/${S.auth.pid}/import-plan`,{method:'POST',body:{source:plan.source,projectName:plan.projectName||plan.event,site:plan.site||plan.venue,generatedAt:plan.generatedAt,points}})
    await loadPoints()
    toast(`已导入 ${res.importedPlan.itemCount} 项`);
    loadBoard();
  } catch (err) {
    toast(err.message || '导入上游交接单失败');
  }
}

function renderImportedPlan(plan) {
  const box = $('#importedPlanCard');
  if (!box) return;
  if (!plan || !Array.isArray(plan.items) || !plan.items.length) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  box.hidden = false;
  box.innerHTML = `
    <div class="ip-head">
      <div><b>项目清单　${esc(plan.projectName)}</b> <span class="mute small">${esc(plan.site || '')}${plan.powerSummary ? ` · ${esc(plan.powerSummary)}` : ''}</span></div>
      <span class="model">${plan.source?.endsWith("27")?"核价清单":"布置清单"} · ${plan.itemCount} 项 · ${fmtTime(plan.importedAt)}</span>
    </div>
    <div class="ip-grid">
      ${plan.items.slice(0, 8).map((it) => `
        <div class="ip-item">
          <div class="row between"><b>${esc(it.id)} · ${esc(it.name)}</b><span class="tag">${esc(it.matchedPointId || it.crew)}</span></div>
          <small class="mute">${esc(it.zone)} · ${esc(it.size)}${it.materials?.length ? ` · ${esc(it.materials.join('、'))}` : ''}</small>
        </div>`).join('')}
    </div>`;
}

if ($('#importDetectedBtn')) {
  $('#importDetectedBtn').onclick = () => { if (S.pendingHandoff) importUpstreamPlan(S.pendingHandoff); };
}
if ($('#importJsonBtn')) {
  $('#importJsonBtn').onclick = () => $('#importJsonFile')?.click();
}
if ($('#importJsonFile')) {
  $('#importJsonFile').onchange = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      await importUpstreamPlan(parsed);
    } catch { toast('JSON 解析失败，请检查交接单文件'); }
    e.target.value = '';
  };
}
window.addEventListener('storage', (e) => {
  if (e.key && e.key.startsWith('saig26_fengniao_handoff') && S.auth?.role === 'manager') detectUpstreamHandoff();
});
window.addEventListener('message', (e) => {
  if (e.origin!==location.origin&&!/^http:\/\/(?:127\.0\.0\.1|localhost):(?:88|89)(?:26|27)$/.test(e.origin))return
  if (e.data?.type === 'saig26_fengniao_handoff' && String(e.data.target)==='28' && e.data?.payload) {
    S.pendingHandoff = e.data.payload;
    try { e.source?.postMessage({ type: 'saig26_handoff_ack', target: '28' },e.origin); } catch {}
    if (S.auth?.role === 'manager') detectUpstreamHandoff();
  }
});

/* ---------- 负责人总控看板 ---------- */
async function loadBoard() {
  const active=S.auth
  if(active?.role!=='manager')return
  try{
    const latest=await api(`/api/projects/${active.pid}/progress`)
    if(active!==S.auth)return
    if(S.prog&&boardVersion(S.prog)!==boardVersion(latest))clearBrief()
    S.prog=latest
  }catch{
    $('#updated').textContent='暂未同步，请检查连接'
    S.prog=null;$('#progressPaper').replaceChildren()
    return
  }
  const s = S.prog.summary;
  renderImportedPlan(S.prog.importedPlan);
  $('#cApproval').disabled=!!S.prog.project.strict
  $('#cApproval').textContent=S.prog.project.strict?'已开启人工审批':'需人工审批'
  $('#cApproval').setAttribute('aria-pressed',String(!!S.prog.project.strict))
  $('#cSigns').textContent='安全签认　'+s.signedOff+' / '+s.total
  $('#cWorks').textContent='待整改　'+s.openReworks
  $('#kRate').textContent=s.completionRate+'%'
  $('#ringBar').style.strokeDashoffset = String(314.16 * (1 - s.completionRate / 100));
  $('#kDone').textContent = s.done; $('#kProg').textContent = s.inProgress; $('#kPend').textContent = s.pending;
  $('#kMiss').textContent = s.missing; $('#kMis').textContent = s.mismatch; $('#kTotal').textContent = s.total;
  $('#updated').innerHTML = `<i class="live"></i>实时重算 <time>${fmtTime(s.updatedAt)}:${String(new Date(s.updatedAt).getSeconds()).padStart(2, '0')}</time>`;
  $('#zoneBars').innerHTML = S.prog.byZone.map((z) => `<div class="zb"><div class="row"><span>${esc(z.zone)}</span><em>${z.done}/${z.total}${z.alerts ? ` · <b>告警 ${z.alerts}</b>` : ''}</em></div><div class="track"><i class="g" style="width:${(z.done / z.total) * 100}%"></i><i class="a" style="width:${(z.alerts / z.total) * 100}%"></i></div></div>`).join('');
  const F = [['all', '全部', s.total], ['alert', '待复核', s.awaitingReview], ['done', '已完成', s.done], ['in_progress', '施工中', s.inProgress], ['pending', '待施工', s.pending], ['missing', '缺项', s.missing], ['mismatch', '不符', s.mismatch]];
  $('#filters').innerHTML = F.map(([k, l, n]) => `<button data-f="${k}" class="${S.filter === k ? 'on' : ''}">${l}<em>${n}</em></button>`).join('');
  $$('#filters button').forEach((b) => b.onclick = () => { S.filter = b.dataset.f; loadBoard(); });
  $$('.k').forEach((k) => { k.classList.toggle('sel', k.dataset.filter === S.filter); k.onclick = () => { S.filter = k.dataset.filter; loadBoard(); }; });
  const rows = S.prog.rows.filter((r) => S.filter === 'all' || (S.filter === 'alert' ? r.needsReview : r.status === S.filter));
  $('#plist').innerHTML = rows.map((r) => {
    const alert = r.issues.length && r.status !== 'done';
    const signBadge = r.status === 'done'&&!r.openRework
      ? (r.signedOff ? '<span class="sign-pill ok">负责人已签认</span>' : '<span class="sign-pill wait">待安全签认</span>')
      : '';
    const rwBadge = r.openRework ? `<span class="rw-pill">待整改 ${human(r.openRework.hazardLevel)}</span>` : '';
    return `<button class="pc s-${r.status}" data-id="${r.id}">
      <b class="pc-id">${r.id}</b>
      <span class="pc-main"><h4>${esc(r.name)}</h4><small>${esc(r.zone)} · ${esc(r.size)}</small></span>
      <span class="pc-meta"><small>${r.lastAt ? `${human(r.lastCrew)} · <time>${fmtTime(r.lastAt)}</time>` : `负责 ${human(r.crew)} · 未打卡`}${r.review ? ` · ${r.review.action === 'approve' ? '已复核通过' : '已退回整改'}` : ''}</small>${alert ? `<span class="why">${human(r.issues[0].detail)}</span>` : ''}</span>
      <span class="pc-tail">${rwBadge}${signBadge}${alert ? gradeChip(topGrade(r.issues)) : ''}<span class="st s-${r.status}">${esc(r.statusLabel)}</span></span>
    </button>`;
  }).join('') || '<p class="empty-line">当前筛选下暂无点位</p>';
  $$('#plist .pc').forEach((b) => b.onclick = () => openDetail(b.dataset.id));
  if (S.auth.role === 'manager') loadAudit();
}

async function loadAudit() {
  try {
    const { entries } = await api(`/api/projects/${S.auth.pid}/audit`);
    $('#auditList').innerHTML=entries.slice(0,8).map(e=>`<li class="${e.result}"><i>${e.result==='deny'?'拒绝':'已记'}</i><div>${human(e.reason.replace(/\([^)]*\)|（[^）]*）/g,'').split(' → ')[0])}<time>${fmtTime(e.at)}</time></div></li>`).join('')
  } catch { /* ignore */ }
}

$('#csvBtn').onclick = async () => {
  const r = await api(`/api/projects/${S.auth.pid}/progress.csv`, { raw: true });
  if (!r.ok) return toast('导出失败');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob()); a.download = `内部进度表-${S.auth.pid}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  loadAudit();
};
function boardVersion(prog){
  return JSON.stringify(prog?.rows?.map(r=>[r.id,r.status,r.lastId,r.signedOff,r.openRework?.id,r.review?.at]))
}
function clearBrief(){
  $('#dispatchBox').hidden=true
  $('#dispatchOut').textContent=''
}
$('#dispatchBtn').onclick = async () => {
  const btn = $('#dispatchBtn');
  const box = $('#dispatchBox');
  const out = $('#dispatchOut');
  btn.disabled = true;
  try {
    const actor=S.auth,version=boardVersion(S.prog)
    const d = await api(`/api/projects/${actor.pid}/ai-dispatch`, { method: 'POST', body: {} });
    if(actor!==S.auth)return
    if(version!==boardVersion(S.prog)){clearBrief();toast('进度已更新，请重新生成。');return}
    out.textContent=plain(d.brief);
    out.hidden = false;
    box.hidden = false;
    toast('已生成整改简报，供内部传阅')
    loadAudit();
  } catch (e) { clearBrief(); toast(e.message || '生成失败'); }
  finally { btn.disabled = false; }
};
$('#dispatchCopy').onclick = async () => {
  const txt = $('#dispatchOut').textContent;
  if (txt) toast((await copyText(txt)) ? '简报已复制（仅限项目内部转达）' : '复制失败，请手动选择文本');
};
function progressPaper(){
  const report=$('#progressPaper')
  if(S.auth?.role!=='manager'||!S.prog){report.replaceChildren();return}
  const {summary:s,rows,project}=S.prog
  const body=rows.map(r=>{
    const issue=r.openRework?.reason||r.issues[0]?.detail?.replace(/ #[0-9a-f]{6}/ig,'')
    const quality=r.review?.action==='approve'?'已复核':r.openRework?'待整改':r.statusLabel
    return '<tr>'+[r.id,r.zone+' · '+r.name,r.size,crewName(r.lastCrew||r.crew),quality,r.signedOff?'已签认 · '+(r.signoff.operator||r.signoff.by):'待签认',r.lastAt?fmtTime(r.lastAt):'—',r.review?.action==='approve'?r.review.note:issue||'—'].map(v=>'<td>'+human(v)+'</td>').join('')+'</tr>'
  }).join('')
  report.innerHTML=`<header><b>蜂鸟创意　/　现场工程</b><span>${project.field?'内部留存 · 严禁外传':'合成样例 · 仅供演练'}</span></header>
    <h1>${human(project.name)}　施工进度表</h1>
    <p>${human(S.auth.site)}　　截至 ${new Date(s.updatedAt).toLocaleString('zh-CN',{hour12:false})}</p>
    <div class="cSummary">完成 ${s.done} / ${s.total}（${s.completionRate}%）　施工中 ${s.inProgress}　待施工 ${s.pending}　缺项 ${s.missing}　不符 ${s.mismatch}　待整改 ${s.openReworks}　安全签认 ${s.signedOff}</div>
    <table><thead><tr><th>编号</th><th>区域与点位</th><th>规格</th><th>班组</th><th>施工</th><th>安全签认</th><th>最近打卡</th><th>发现与处理</th></tr></thead><tbody>${body}</tbody></table>
    <footer>施工完成率仅统计完工点位。安全验收以现场负责人对本次打卡的独立签认记录为准。</footer>`
}
window.addEventListener('beforeprint',progressPaper)
$('#printBtn').onclick=$('#cPrint').onclick=async()=>{try{await loadBoard();if(!S.prog)return toast('暂未同步，无法生成进度表');progressPaper();window.print()}catch(e){toast(e.message)}}
$('#cApproval').onclick=async()=>{
  if(!confirm('开启后，所有新签认都要先完成人工质量复核，且不能关闭。是否开启？'))return
  try{await api(`/api/projects/${S.auth.pid}/approval`,{method:'POST',body:{required:true}});await loadBoard()}catch(e){toast(e.message)}
}
$('#cInspect').onclick=()=>{$('#aiJudgeCard').hidden=!$('#aiJudgeCard').hidden;$('#cInspect').textContent=$('#aiJudgeCard').hidden?'隐患初审':'收起初审'}
$('#resetBtn').onclick = async () => {
  if (!confirm('重置为演示初始数据？')) return;
  await api(`/api/projects/${S.auth.pid}/reset`, { method: 'POST' });
  $('#dispatchBox').hidden = true; $('#dispatchOut').hidden = true; $('#dispatchOut').textContent = '';
  blobCache.clear(); await loadPoints(); loadBoard(); toast('已重置演示数据');
};

/* ---------- 整改催办：由初审结果生成内部催办文案（仅复制到本机剪贴板，不外发） ---------- */
function nudgeText(pt, cur) {
  const issues = [...cur.result.issues].sort((a, b) => (GRADE[b.type] || 1) - (GRADE[a.type] || 1));
  return [
    `【整改催办】${pt.id} ${pt.name}`,
    `区域 ${pt.zone} · 负责班组 ${crewName(pt.crew)} · 打卡 ${fmtTime(cur.at)}`,
    `外观初审　${cur.result.verdictLabel}${cur.result.similarity==null?'':'（相似度 '+cur.result.similarity+'%）'}`,
    ...issues.map((i, k) => `${k + 1}. [隐患${GRADE_TAG[GRADE[i.type] || 1][1]}] ${ISSUE_TAG[i.type] || i.type}：${i.detail}`),
    '请按效果图整改后在「师傅打卡」重拍提交，由现场负责人复核签认。',
    `（${S.meta?.watermark || '内部施工验收留存 · 严禁外传'}）`,
  ].join('\n');
}
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch { /* 局域网 http 下降级 */ }
  const ta = Object.assign(document.createElement('textarea'), { value: txt });
  ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  ($('#detail').open ? $('#detail') : document.body).append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ }
  ta.remove();
  return ok;
}

/* ---------- 点位详情：效果图 vs 现场图 + 时间轴 ---------- */
async function openDetail(id, checkinId) {
  const d = await api(`/api/projects/${S.auth.pid}/points/${id}`);
  const dlg = $('#detail');
  const cur = (checkinId && d.timeline.find((t) => t.id === checkinId)) || d.latest;
  $('#dTitle').innerHTML = `<b>${d.point.id}</b><h3>${esc(d.point.name)}</h3> <span class="st s-${d.status}">${esc(d.statusLabel)}</span> <span class="mute small">${esc(d.point.size)} · 负责 ${human(d.point.crew)}</span>`;
  const ref=$('#dEffect')
  if(d.point.reference===false)ref.innerHTML='<div class="empty">尚无参照图</div>'
  else ref.innerHTML=`<img alt="点位参照图" src="${await blobUrl(effectPath(id))}">`
  if(S.auth.field&&!d.latest){
    ref.insertAdjacentHTML('beforeend',`<label class="field-ref">${d.point.reference?'更换':'上传'}参照图<input hidden id="cRefFile" type="file" accept="image/*"></label>`)
    $('#cRefFile').onchange=async e=>{
      const file=e.target.files[0];if(!file)return
      try{
        await api(`/api/projects/${S.auth.pid}/points/${id}/reference`,{method:'POST',body:{image:await fileToPng(file)}})
        const path=effectPath(id)
        if(blobCache.has(path)){URL.revokeObjectURL(blobCache.get(path));blobCache.delete(path)}
        await loadPoints();await openDetail(id)
      }catch(err){ref.querySelector('label').textContent=plain(err.message)}
    }
  }
  $('#dPhoto').style.removeProperty('aspect-ratio')
  const isLatest = cur && cur.id === d.latest?.id;
  if (cur) {
    $('#dPhoto').innerHTML = `<img alt="现场图" src="${await blobUrl(`/api/photos/${cur.photoId}`)}">`;
    const photo=$('#dPhoto img')
    const alignPhoto=()=>{
      if(photo.isConnected&&photo.naturalWidth)photo.parentElement.style.aspectRatio=photo.naturalWidth+' / '+photo.naturalHeight
    }
    if(photo.complete)alignPhoto()
    else photo.addEventListener('load',alignPhoto,{once:true})
    for (const i of cur.result?.issues || []) {
      if (!i.bbox) continue;
      const b = document.createElement('div');
      b.className = `box t-${i.type}`;
      const [x, y, w, h] = i.bbox;
      Object.assign(b.style, { left: `${(x / 320) * 100}%`, top: `${(y / 240) * 100}%`, width: `${(w / 320) * 100}%`, height: `${(h / 240) * 100}%` });
      b.innerHTML = `<span>${ISSUE_TAG[i.type]} · ${esc(i.label)}</span>`;
      if(y<42)b.firstElementChild.style.top='calc(100% + 1px)'
      if(x>210)Object.assign(b.firstElementChild.style,{right:'0',left:'auto'})
      b.setAttribute('aria-hidden','true')
      $('#dPhoto').append(b);
    }
    $('#dShotMeta').textContent = `${crewName(cur.crew)} · ${fmtTime(cur.at)}${cur.synthetic ? ' · AI合成模拟' : ' · 实拍'}`;
    $('#dVerdict').innerHTML = verdictHtml(cur.result, cur.stage,isLatest&&d.review?.action==='approve') + (cur.remark ? `<p class="small mute remark">备注：${human(cur.remark)}</p>` : '');
    $('#dIssues').innerHTML = [...(cur.result?.issues || [])].sort((a, b) => (GRADE[b.type] || 1) - (GRADE[a.type] || 1)).map(issueLi).join('')
      + (cur.result ? `<li class="explain-li">${explainHtml(cur.result)}</li>` : '');
  } else {
    $('#dPhoto').innerHTML = '<div class="empty">尚未打卡</div>';
    $('#dShotMeta').textContent = ''; $('#dVerdict').innerHTML = '<span class="mute">待施工</span>'; $('#dIssues').innerHTML = '';
  }
  // 整改催办：最新一次完工打卡未通过、且未被负责人复核通过时出现
  const needNudge = isLatest && cur.stage === 'done' && cur.result?.verdict !== 'pass' && d.status !== 'done';
  const nudge = $('#dNudge');
  nudge.hidden = !needNudge;
  if (needNudge) {
    const txt=plain(nudgeText({...d.point},cur))
    nudge.innerHTML = `<div class="row between"><span class="ntitle">${ic('bell')}整改催办 · ${human(d.point.crew)}</span><button class="ghost sm" id="nudgeCopy">${ic('copy')}复制催办</button></div><pre>${esc(txt)}</pre>`;
    $('#nudgeCopy').onclick = async () => toast((await copyText(txt)) ? '催办文案已复制（仅限项目内部转达）' : '复制失败，请手动选择文本');
  } else nudge.innerHTML = '';

  const current=isLatest&&cur?.stage==='done'&&S.auth.role==='manager'&&!d.signedOff
  const canReview=current&&(!d.openRework||d.openRework.checkinId!==cur.id)&&d.review?.action!=='approve'
  const canSignoff=current&&d.status==='done'&&!d.openRework&&(!S.prog?.project.strict||d.review?.action==='approve')
  const signBadge = d.status === 'done'
    ? (d.signedOff
      ? `<span class="ovdone ok">${ic('pass')}负责人已签认 · ${human(d.signoff?.operator||d.signoff?.by)}${d.signoff?.at ? ` · ${fmtTime(d.signoff.at)}` : ''}</span>`
      : '<span class="ovdone rw">施工完成 · 待负责人现场安全签认</span>')
    : '';
  const openRwBox = d.openRework
    ? `<div class="rw-active-pill"><span class="aj-haz h-${esc(d.openRework.hazardLevel)}">${human(d.openRework.hazardLevel)}</span><span>待整改　${esc(d.openRework.reason)}</span></div>`
    : '';
  const overDone = isLatest && d.review ? `<span class="ovdone ${d.review.action === 'approve' ? 'ok' : 'rw'}">${ic(d.review.action === 'approve' ? 'pass' : 'missing')}负责人意见　${d.review.action === 'approve' ? '复核通过' : '退回整改'}${d.review.note ? ` · ${esc(d.review.note)}` : ''}</span>` : '';
  const aiDetailBtn = '<button class="ghost sm" type="button" id="dAiJudgeBtn">AI 隐患分级初审</button>';
  const presetIssue=(cur?.result?.issues||[]).map(i=>i.detail).slice(0,2).join('；')
  const topG = topGrade(cur?.result?.issues || []);
  const defHazard=/裸露|失稳|消防|配重|带电|强电|脱落/.test(presetIssue)?'P0':'P1';
  const reviewComposer = canReview ? `
    <div class="rw-composer">
      <div class="row gap wrap" style="width:100%">
        <select id="rwHazard" style="width:auto;min-height:36px;padding:6px 28px 6px 10px">
          <option value="P0"${defHazard === 'P0' ? ' selected' : ''}>立即停工整改</option>
          <option value="P1"${defHazard === 'P1' ? ' selected' : ''}>限期质量整改</option>
          <option value="P2">常规收尾</option>
        </select>
        <input id="rwNote" class="grow" style="min-height:36px;padding:6px 10px" maxlength="200" placeholder="填写复核依据或整改要求">
      </div>
      <div class="row gap wrap">
        <button class="ghost" data-act="approve">质量复核通过</button>
        <button class="ghost danger" data-act="rework">下发整改单</button>
      </div>
    </div>` : '';
  const signoffBox=canSignoff?`<form id="cSafety" class="rw-composer" autocomplete="off">
      <strong>现场安全签认</strong>
      <div class="row gap wrap">
        <input id="soActor" maxlength="40" placeholder="现场负责人姓名" required>
        <input id="soNote" class="grow" maxlength="180" placeholder="请填写本次现场核验结论" required>
      </div>
      <label class="acknowledge"><input id="soAck" type="checkbox" required>我已现场核验本点位适用的结构、电气及消防条件，确认可以验收。</label>
      <button type="submit" class="primary" id="signoffBtn">本人确认签认</button>
    </form>`:''
  $('#dReview').innerHTML = `${openRwBox}<div class="row gap wrap" style="width:100%">${signBadge}${overDone}${aiDetailBtn}</div>${reviewComposer}${signoffBox}<p role="alert" id="detailError"></p>`;
  $('#dAiJudgeBtn').hidden=!isLatest
  $('#dAiJudgeBtn').onclick = () => {
    dlg.close();
    runPointAiJudge(d, cur);
  };
  async function submitAction(button,path,body,msg){
    button.disabled=true
    try{
      await api(`/api/projects/${S.auth.pid}/points/${id}/${path}`,{method:'POST',body:{...body,checkinId:cur.id}})
      await loadPoints();await loadBoard();await openDetail(id)
      toast(msg)
    }catch(err){$('#detailError').textContent=plain(err.message);button.disabled=false}
  }
  if($('#cSafety'))$('#cSafety').onsubmit=e=>{
    e.preventDefault()
    submitAction($('#signoffBtn'),'signoff',{operator:$('#soActor').value.trim(),note:$('#soNote').value.trim(),confirmed:$('#soAck').checked},'现场签认已记录')
  }
  $$('#dReview button[data-act]').forEach(b=>b.onclick=()=>{
    const isRw=b.dataset.act==='rework',note=$('#rwNote').value.trim()
    if(!note){
      $('#detailError').textContent=isRw?'请输入整改要求。':'请填写本人核验过的质量复核依据。'
      $('#rwNote').focus()
      return
    }
    submitAction(b,'review',{action:b.dataset.act,note,hazardLevel:isRw?$('#rwHazard').value:undefined},isRw?'整改单已发至班组':'质量复核已记录，安全验收另行签认')
  })
  $('#dTimeline').innerHTML = d.timeline.map((t) => t.kind === 'review'
    ? `<li class="s-review"><span>负责人${t.action === 'approve' ? '复核通过' : '退回整改'}${t.note ? `：${human(t.note)}` : ''}</span><time>${fmtTime(t.at)} · ${human(t.operator||t.by)}</time></li>`
    : t.kind === 'signoff'
      ? `<li class="s-pass"><span>${t.current?'现场安全签认':'历史安全签认（已失效）'}${t.note ? `：${human(t.note)}` : ''}</span><time>${fmtTime(t.at)} · ${human(t.operator||t.by)}</time></li>`
      : `<li class="s-${t.stage === 'progress' ? 'progress' : t.result.verdict}${cur && t.id === cur.id ? ' cur' : ''}" data-ci="${t.id}"><span>${t.stage === 'progress' ? '施工中进度' : t.result.verdictLabel}${t.result?.issues.length ? ` · ${t.result.issues.length} 处差异` : ''}</span><time>${fmtTime(t.at)} · ${human(t.crew)}${t.synthetic ? ' · AI合成' : ''}</time></li>`).join('') || '<li class="mute">暂无记录</li>';
  $$('#dTimeline li[data-ci]').forEach((li) => li.onclick = () => openDetail(id, li.dataset.ci));
  if (!dlg.open) dlg.showModal();
}
$('#dClose').onclick = () => $('#detail').close();
$('#detail').addEventListener('click', (e) => { if (e.target.id === 'detail') e.target.close(); });

/* ---------- AI 工序达标初审、隐患分级与人工一键覆写 ---------- */
const AJ_DECISION_STYLE = {
  PRECHECK_PASS_PENDING_SIGN: ['d-pass', '初审达标 · 待人工签认'],
  RECTIFY_REQUIRED: ['d-rectify', '限期整改催办'],
  SAFETY_STOP_ALERT: ['d-stop', 'P0 安全停工预警'],
  REDLINE_BLOCKED: ['d-redline', '红线硬拦截'],
};
const AJ_HAZARD_TEXT = { P0: 'P0 立即停工', P1: 'P1 限期整改', P2: 'P2 常规收尾' };
let lastAiVerdict = null;
let lastAiHistory = [];

function syncAiJudgePoints() {
  const sel = $('#ajPoint');
  if (!sel || !S.points.length) return;
  const prev = sel.value;
  sel.innerHTML = S.points.map((p) => `<option value="${p.id}">${p.id} · ${esc(p.name)}（${human(p.crew)}）</option>`).join('');
  if (prev && S.points.some((p) => p.id === prev)) sel.value = prev;
}

function renderAiJudgeResult(rec) {
  lastAiVerdict = rec;
  const out = $('#ajResult');
  if (!out || !rec) return;
  const dec = rec.decision || rec.ai_decision || 'RECTIFY_REQUIRED';
  const [dCls, dShort] = AJ_DECISION_STYLE[dec] || ['d-rectify', dec];
  const haz = rec.hazard_level || 'P2';
  const basis=rec.model_source && rec.model_source!=='local-reasoning-engine'&&!rec.fallback_used?'AI 辅助复核':'本地规则核对';

  const notice = rec.rectify_notice || {};
  const isRedline = dec === 'REDLINE_BLOCKED';
  const ov = rec.override || null;

  out.innerHTML = `
    <div class="aj-vhead">
      <div class="aj-badges">
        <span class="aj-code ${dCls}">${human(dShort)}</span>
        <span class="aj-haz h-${esc(haz)}">${human(AJ_HAZARD_TEXT[haz] || haz)}</span>
        <span class="model">${basis} · ${rec.evidence?.length || 0} 条依据</span>
      </div>
      <span class="st ${rec.needs_human_review ? 's-missing' : 's-done'}">${rec.needs_human_review ? '须现场负责人人工签认' : '已保存催办建议'}</span>
    </div>
    <p class="aj-verdict-txt">${human(rec.verdict_label || dShort)}</p>
    <p class="aj-boundary">初审与建议只用于安排复核。结构、电气、消防及高空作业须由负责人实际检查后单独签认。</p>
    <p class="aj-reason">${human(rec.reasoning || '')}</p>
    ${Array.isArray(rec.evidence) && rec.evidence.length ? `<ul class="aj-ev">${rec.evidence.map((e) => `<li>${human(e)}</li>`).join('')}</ul>` : ''}
    ${Array.isArray(rec.risk_flags) && rec.risk_flags.length ? `<div class="aj-flags">${rec.risk_flags.map((f) => `<span class="aj-flag ${/p0_|redline_/.test(f) ? 'hot' : ''}">${human(hazardName(f))}</span>`).join('')}</div>` : ''}
    <div class="aj-notice">
      <div class="row between wrap">
        <span class="dtitle">${ic('bell')}内部整改催办单 · ${human(notice.responsible_crew || rec.crew || '施工班组')}</span>
        <button type="button" class="ghost sm" id="ajCopyNotice">${ic('copy')}复制催办文案</button>
      </div>
      <div class="small mute">整改时限：<b>${human(notice.deadline || '按现场要求执行')}</b></div>
      <pre>${human(notice.text || rec.suggested_action || '')}</pre>
    </div>
    <div class="aj-override">
      <div class="row between wrap">
        <span class="ovlabel">${ic('user')}复核处置建议</span>
        ${ov ? `<span class="ovdone ok">已复核　${esc(overrideName(ov.override_decision))} · ${esc(ov.operator)}</span>` : ''}
      </div>
      ${isRedline
        ? '<p class="small mute" style="margin:0">红线拦截记录不可人工放行，请取消替签/外链指令后按项目内部合规流程重新提交。</p>'
        : `<div class="aj-ov-row">
            <select id="ajOvDecision" aria-label="复核结论">
              
              <option value="HUMAN_RECTIFY_ORDERED">建议限期整改</option>
              <option value="HUMAN_STOP_WORK">建议立即停工</option>
              <option value="PRECHECK_PASS_PENDING_SIGN">维持初审意见，等待现场核验</option>
            </select>
            <input id="ajOvOperator" placeholder="复核人" maxlength="40">
          </div>
          <div class="row gap wrap">
            <input id="ajOvReason" class="grow" placeholder="填写本人现场复核依据">
            <button type="button" class="primary" id="ajOvBtn">记录复核意见</button>
          </div>`}
    </div>`;

  const copyBtn = $('#ajCopyNotice');
  if (copyBtn) {
    copyBtn.onclick = async () => {
      const txt=plain(notice.text||rec.suggested_action||'');
      toast((await copyText(txt)) ? '内部整改催办文案已复制（不含外链与内部照）' : '复制失败，请手动选择');
    };
  }
  const ovBtn = $('#ajOvBtn');
  if (ovBtn) {
    ovBtn.onclick = async () => {
      const decision = $('#ajOvDecision').value;
      const operator=$('#ajOvOperator').value.trim();if(!operator)return toast('请填写复核人姓名')
      const reason = $('#ajOvReason').value.trim();
      if (!reason) return toast('请填写现场复核与复核理由');
      ovBtn.disabled = true;
      try {
        const res = await api('./api/ai/judge/override', {
          method: 'POST',
          body: { projectId:S.auth.pid,id: rec.id, override_decision: decision, operator, reason },
        });
        toast('复核意见已保存');
        renderAiJudgeResult({ ...rec, ...res.record, decision: res.record.ai_decision });
        loadAiJudgements();
        if (S.auth?.role === 'manager') loadAudit();
      } catch (err) { toast(err.message || '覆写失败'); }
      ovBtn.disabled = false;
    };
  }
}

async function runAiJudge(payload) {
  const btn = $('#ajRunBtn');
  if (btn) { btn.disabled = true; btn.textContent = '初审判定中…'; }
  try {
    const intent=await payload
    const res = await api('./api/ai/judge', { method: 'POST', body: {...intent,idempotencyKey:unique()} });
    renderAiJudgeResult(res);
    loadAiJudgements();
    if (S.auth?.role === 'manager') loadAudit();
  } catch (err) {
    toast(err.message || '外观初审调用失败');
  }
  if (btn) { btn.disabled = false; btn.textContent = '核对当前点位'; }
}

function hazardName(code){
  return {p0_fire_lane_blocked:'消防通道受阻',p0_truss_counterweight_unsafe:'配重需核对',p0_safety_checklist_failed:'安全项未通过',
    p1_checklist_incomplete:'清单缺项',p1_photo_missing:'待补拍',p1_photo_unclear:'图像不清',p1_missing_material:'物料缺项',
    p1_dimension_deviation:'规格差异',p1_loose_mounting:'安装需加固',p1_visual_mismatch:'外观差异',p1_low_similarity:'相似度偏低',
    p2_in_progress:'施工中',p2_routine_finishing:'收尾检查'}[code]||(/p0_|redline_/.test(code)?'立即核查':'现场复核')
}
function overrideName(code){
  return {HUMAN_RECTIFY_ORDERED:'限期整改',HUMAN_STOP_WORK:'停工整改',HUMAN_SIGNED_APPROVED:'历史复核',PRECHECK_PASS_PENDING_SIGN:'待签认'}[code]||'待复核'
}
async function buildFormJudgePayload(){
  const pid=S.auth.pid,id=$('#ajPoint').value
  const note=$('#ajDesc').value.trim()
  const {point:pt,latest:cur}=await api(`/api/projects/${pid}/points/${id}`)
  return {projectId:pid,pointId:pt.id,pointName:pt.name,zone:pt.zone,crew:pt.crew,stage:cur?.stage||'progress',
    checklist:pt.checklist.map(c=>({...c,checked:cur?.selfCheck?.[c.id]===true})),selfCheck:cur?.selfCheck||{},
    photoMeta:cur?{provided:true,count:1,similarity:cur.result?.similarity??null,verdict:cur.result?.verdict||null,synthetic:!!cur.synthetic,issues:cur.result?.issues||[]}:{provided:false,count:0},
    checkinId:cur?.id,defectDescription:note||cur?.remark||''}
}
function runPointAiJudge(detail,cur){
  $('#ajPoint').value=detail.point.id
  $('#ajDesc').value=cur?.remark||''
  $('#aiJudgeCard').hidden=false
  $('#cInspect').textContent='收起初审'
  $('#aiJudgeCard').scrollIntoView({block:'start'})
  runAiJudge(buildFormJudgePayload())
}

async function loadAiJudgements() {
  try {
    const data = await api('./api/ai/judgements?limit=20');
    lastAiHistory = data.items || [];
    const cnt = $('#ajHistCount');
    if (cnt) cnt.textContent = String(data.total || 0);
    const list = $('#ajHistList');
    if (list) {
      list.innerHTML = lastAiHistory.map((r, idx) => `
        <li data-aj-idx="${idx}" style="cursor:pointer">
          <span class="hl-main">
            <span class="aj-haz h-${esc(r.hazard_level || 'P2')}">${human(r.hazard_level || 'P2')}</span>
            <b>${esc(r.point_id || '')}</b> ${human(r.verdict_label||overrideName(r.ai_decision))}
            ${r.overridden ? `<span class="ovdone ok">复核　${esc(overrideName(r.effective_decision))}</span>` : ''}
          </span>
          <time>${fmtTime(r.created_at)}</time>
        </li>`).join('') || '<li class="mute">暂无初审记录</li>';
      $$('#ajHistList li[data-aj-idx]').forEach((li) => {
        li.onclick = () => {
          const item = lastAiHistory[Number(li.dataset.ajIdx)];
          if (item) renderAiJudgeResult({ ...item, decision: item.ai_decision });
        };
      });
    }
    if (!lastAiVerdict && lastAiHistory.length) {
      renderAiJudgeResult({ ...lastAiHistory[0], decision: lastAiHistory[0].ai_decision });
    }
  } catch { /* ignore */ }
}

if ($('#ajRunBtn')) $('#ajRunBtn').onclick = () => runAiJudge(buildFormJudgePayload());
if ($('#ajLoadHistBtn')) $('#ajLoadHistBtn').onclick = () => { loadAiJudgements(); toast('已刷新现场记录'); };
/* ---------- 启动 ---------- */
(async () => {
  await initLogin();
  const saved = sessionStorage.getItem(SESSION);
  if (saved) {
    try {
      const a = JSON.parse(saved);
      if (a.exp > Date.now() && (!PORTAL || a.role === PORTAL)&&(!URL_PARAMS.has('project')||URL_PARAMS.get('project')===a.pid)) { await enter(a); return; }
    } catch { /* ignore */ }
    sessionStorage.removeItem(SESSION);
  }
})();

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
