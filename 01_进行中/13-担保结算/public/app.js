import {offerFromTitle,validateOffer} from './offer.mjs';
// 豚豚互助 · 互助单担保结算（沙盒）双机协同前端 —— 纯本地，无任何外部依赖与外部请求
// 仅虚拟校园互助积分沙盒 · 不接真实支付

const $ = (sel) => document.querySelector(sel);
// 共享向导只接收固定主题，日记、账目和本人确认留在业务页面。
function protectGuide() {
  const guide=window.SAIG_CHAT_PROFILES;
  if(guide){
    guide.readSafePageContext=()=>({title:'互助担保',activeTab:'使用帮助',summary:'仅介绍冻结、放款与争议处理。',urlPath:''});
    guide.executeSafeAction=async()=>({ok:false,message:'请回到互助担保页面，由本人操作。'});
  }
  document.querySelectorAll('#saig-ai-hub option').forEach(el=>{if(el.textContent.trim()==='English')el.textContent='英语';});
}
if(typeof document!=='undefined'&&typeof window!=='undefined'&&document.addEventListener){
  if(window.SAIG_CHAT_PROFILES)protectGuide();
  document.addEventListener('DOMContentLoaded',protectGuide,{once:true});
  window.addEventListener('load',protectGuide,{once:true});
}

const relay=window.SAIGRelay;
let seat;
const handheld=()=>['requester','runner'].includes(seat?.role);
const roleText=v=>({requester:'发单人',runner:'接单人',arb:'仲裁员',system:'平台',SYSTEM:'平台',ROLE_GUARD:'角色核验',IDEMPOTENT_REPLAY:'重复提交',GUARD:'操作拦截',REPLAY:'重复提交',BLOCKED:'操作拦截',REJECTED:'未受理',STATE_GUARD:'状态核验',LIMIT_GUARD:'限额核验',IDEMPOTENCY_CONFLICT:'重复提交',ESCROW_POOL:'托管账户',MINT:'积分发行方'}[v]||(/^[A-Z_]+$/.test(v)?'操作核验':v));
const readable=v=>String(v||'').replace(/跑腿费/g,'感谢积分').replace(/跑腿人/g,'接单人').replace(/ESCROW_POOL/g,'平台').replace(/X-Demo-Role/g,'角色').replace(/\b(?:[A-Z]{2,}_)+[A-Z_]+\b/g,x=>STEP_NAMES[x]||roleText(x)).replace(/\b(?:sha-?256|deepseek|gemini|qwen|gpt|astra)(?:[\w.-]*)\b|\b\d+(?:\.\d+)?\s*ms\b/gi,'').trim();
function confirmAction(title,copy,cta){
 const d=$('#reviewAction');
 if(d.open)return Promise.resolve(false);
 $('#reviewTitle').textContent=title;$('#reviewCopy').textContent=copy;$('#reviewConfirm').textContent=cta;
 d.returnValue='';d.showModal();
 return new Promise(resolve=>d.addEventListener('close',()=>resolve(d.returnValue==='yes'),{once:true}));
}
const NONCE = Math.random().toString(36).slice(2, 8);
let S = null; // 最近一次 /api/state 快照
let clockOffset = 0; // 服务器时间 - 本地时间
let selectedId = '';
let detailSig = '';
let reqSig = '';
let runnerSig = '';
let cfgFilled = false;
let busy = false;
const releaseKeys = new Map(); // 每个订单一个稳定的放款幂等键：重复点击 = 同键重放

// 角色模式与默认虚拟同学
const initParams = new URLSearchParams(location.search);
const initRole = initParams.get('role');
let activeRole = ['requester', 'runner', 'arb'].includes(initRole) ? initRole : initParams.get('view')==='dual'||location.hash.startsWith('#order=') ? 'dual' : 'requester';
let reqStudentId = /^S\d{2,}$/.test(initParams.get('student') || '') && activeRole === 'requester'
  ? initParams.get('student')
  : 'S01';
let runnerStudentId = /^S\d{2,}$/.test(initParams.get('student') || '') && activeRole === 'runner'
  ? initParams.get('student')
  : 'S02';

// ───────── 工具 ─────────
function fmt(c) {
  const n = Number(c) || 0;
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(Math.trunc(n));
  return `${sign}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
}
function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
function key(prefix) {
  return `${prefix}-${NONCE}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 内联线性图标（stroke 1.65 · round），替代 emoji
const ICON_PATHS = {
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  forward: '<path d="M4.5 6.5l7 5.5-7 5.5z"/><path d="M12.5 6.5l7 5.5-7 5.5z"/>',
  bolt: '<path d="M13 3L5 13.5h6L10 21l8-10.5h-6L13 3z"/>',
  scale: '<path d="M12 4v16"/><path d="M5 8h14"/><path d="M5 8l-2.5 6a3 3 0 0 0 5 0L5 8z"/><path d="M19 8l-2.5 6a3 3 0 0 0 5 0L19 8z"/><path d="M8 20h8"/>',
  spark: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16v4M16.5 18h4"/>',
  pen: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  inbox: '<path d="M4 13.5l2.2-7A2 2 0 0 1 8.1 5h7.8a2 2 0 0 1 1.9 1.5l2.2 7"/><path d="M4 13.5V18a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18v-4.5h-4.5l-1 2h-5l-1-2z"/>',
  flag: '<path d="M5.5 21V4.5"/><path d="M5.5 4.5h11l-2 4 2 4h-11"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
  user: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
};
const icon = (name, cls = '') => `<svg class="ico${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
function time(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  return d.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
}
function toast(text, isErr = false) {
  const t = $('#toast');
  if(handheld()){
    const spot=$(seat.role==='requester'?'#reqMyOrdersCard':'#runnerTasksCard');
    spot.querySelector('h2').after(t);
  }
  t.textContent = text;
  t.className = `toast show${isErr ? ' err' : ''}`;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.className = 'toast'; }, 3400);
}
function defaultRoleHeader() {
  if (activeRole === 'requester') return `requester:${reqStudentId}`;
  if (activeRole === 'runner') return `runner:${runnerStudentId}`;
  if (activeRole === 'arb') return 'arb';
  return 'dual';
}
async function api(method, path, body, roleHeader,version) {
  const token = $('#token')?.value.trim() || '';
  const headers = {};
  if(version)headers['X-Confirm-Case']=version;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['X-Demo-Role'] = roleHeader || defaultRoleHeader();
  const res = await relay.request(path, {
    redirect: 'error',
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (!res) return { status: 0, data: { error: { message: '连接中断，请先核对订单状态' } } };
  let data = {};
  try { data = await res.json(); } catch { /* ignore */ }
  return { status: res.status, data };
}
function errText(r) {
  return readable(r.data?.error?.message || (typeof r.data?.error==='string' ? r.data.error : '请求未完成，请重新核对。'));
}
function student(id) {
  return S?.accounts.find((a) => a.id === id);
}
function sName(id) {
  if (typeof id === 'string' && id.startsWith('ARBITRATOR:')) return '仲裁员 · ' + id.slice('ARBITRATOR:'.length);
  const a = student(id);
  return a?.name || roleText(id||'—');
}

// ───────── 角色切换与身份同步 ─────────
function applyRoleMode(pushUrl = false) {
  document.body.dataset.role = activeRole;
  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.roleSwitch === activeRole);
    btn.setAttribute('aria-pressed',String(btn.dataset.roleSwitch === activeRole));
  });
  const chip = $('#roleIdentityChip');
  if (chip) {
    chip.textContent = activeRole==='dual' ? '发单与履约' : activeRole==='arb' ? '仲裁与对账' : (activeRole==='runner'?'接单人 · '+sName(runnerStudentId):'发单人 · '+sName(reqStudentId));
  }
  const reqBadge = $('#reqHeaderBadge');
  if (reqBadge) reqBadge.textContent = sName(reqStudentId);
  if (pushUrl) {
    const u = new URL(location.href);
    u.search = '';
    if (activeRole === 'dual') u.searchParams.set('view', 'dual');
    else if (activeRole === 'requester') {
      u.searchParams.set('role', 'requester');
      u.searchParams.set('student', reqStudentId);
    } else if (activeRole === 'runner') {
      u.searchParams.set('role', 'runner');
      u.searchParams.set('student', runnerStudentId);
    } else {
      u.searchParams.set('role', 'arb');
    }
    history.replaceState(null, '', u.pathname + u.search);
  }
}

// ───────── 拉取 & 渲染 ─────────
let refreshSeq = 0;
let historical = null;
async function refresh() {
  const seq = ++refreshSeq;
  const r = await api('GET', './api/state');
  if (seq !== refreshSeq) return;
  if (!r.data?.ok) {
    if(r.status===403){relay.locked('接力已结束，请重新扫码。');return}
    $('#reconBadge').className = 'badge bad';
    $('#reconBadge').textContent = '连接异常 · 数据可能过期';
    return;
  }
  S = r.data;
  $('#authBox').hidden = !S.authRequired;
  if (!$('#statusFilter').options[1]) {
    for (const [id, label] of Object.entries(S.statusLabels)) if (id !== 'CREATED') $('#statusFilter').add(new Option(label, id));
    for (const a of S.accounts) $('#studentFilter').add(new Option(sName(a.id), a.id));
  }
  clockOffset = S.serverTime - Date.now();
  renderAll();
}

function renderAll() {
  applyRoleMode(false);
  renderConfig();
  if (!handheld()) {
    renderRecon();
    const linked=S.linked||[];
    $('#qrBtn').disabled=linked.length===3;
    $('#endLink').hidden=!linked.length;
    for(const [role,selector] of [['requester','#requesterPhone'],['runner','#runnerPhone'],['arb','#actionPanel'],['arb','#riskCard'],['arb','#aiJudge'],['arb','#aiActions']]){
      const el=$(selector);el.inert=linked.includes(role);el.classList.toggle('delegated',el.inert);
    }
    if(linked.length)$('#roleIdentityChip').textContent=linked.map(roleText).join('、')+' · 请在手机操作';
  }
  if(seat.role!=='runner'){renderRequesters();renderQuota();renderRequesterPhone()}
  if(seat.role!=='requester'){renderRunners();renderRunnerPhone()}
  if(handheld())return;
  renderOrders();
  renderDiagram();
  renderDetail();
  renderLedgerFilter();
  renderLedger();
  renderGuard();
  renderAccounts();
}

function renderRecon() {
  const rec = S.reconciliation;
  const date = $('#reportDate');
  date.min = S.report.firstDay;
  date.max = S.today;
  if (historical?.date < date.min) historical = null;
  if (!historical && document.activeElement !== date) date.value = S.today;
  if ($('#reportBox').open) renderReport();
  $('#auditHead').textContent = `审计链 ${rec.audit.ok ? '通过' : '异常'} · ${rec.audit.count} 条 · ${rec.audit.algorithm} · ${rec.audit.head}`;
  const badge = $('#reconBadge');
  badge.className = `badge ${S.report.ok ? 'ok' : 'bad'}`;
  badge.innerHTML = S.report.ok ? `${icon('check')}守恒 · 差额 0.00` : `${icon('x')}对账异常`;
  const t = rec.totals;
  const metric = (k, v, cls = '') => `<span class="metric${cls ? ' ' + cls : ''}"><span class="mk">${k}</span><span class="mv">${esc(v)}</span></span>`;
  $('#reconMeta').innerHTML = [
    metric('发行总积分', t.totalIssued), metric('可用', t.sumAvailable), metric('冻结', t.sumFrozen, 'm-amber'),
    metric('托管余额', t.escrowBalance, 'm-amber'), metric('待结算', `${t.openOrders} 笔`), metric('流水', `${t.ledgerRows} 行`),
    metric('校验于', time(rec.checkedAt), 'm-time'),
  ].join('');
  $('#reconChecks').innerHTML = rec.checks.map((c) => `
    <div class="check ${c.ok ? 'ok' : 'bad'}" title="${esc(readable(c.formula))}">
      <div class="cid">${icon(c.ok ? 'check' : 'x')}${c.ok ? '通过' : '不平'}</div>
      <div class="cname">${esc(readable(c.name))}</div>
      <div class="formula">${esc(readable(c.formula))}</div>
      <div class="vals">${esc(c.leftText)} 对比 ${esc(c.rightText)}</div>
      <div class="diff">差额 ${esc(c.diffText)}</div>
    </div>`).join('');
}

function renderReport() {
  const r = historical || S.report;
  const t = r.totals;
  const d = r.daily;
  for (const type of ['json', 'csv']) $('#' + type + 'Report').href = `./api/report.${type}?date=${r.date}`;
  const table = (labels, rows) => `<div class="table-wrap"><table><thead><tr>${labels.map(l => `<th>${l}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map((v, i) => `<td class="${i ? 'num' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  $('#reportBox').classList.toggle('history',r.date!==S.report.date);
  $('#reportBox>summary').textContent=`${r.date} · 日终对账核验报告`;
  $('#reportBody').innerHTML = `<p class="report-line ${r.ok ? '' : 'bad'}">
    <strong>${esc(r.date)} · ${r.ok ? '核验通过' : '核验异常'} · 差额 ${fmt(t.difference)} · 异常订单 ${r.mismatches} 笔</strong>　截至 ${time(r.asOf)}（北京）<br>
    发行 ${fmt(t.issued)} = 其他可用 ${fmt(t.otherAvailable)} + 冻结 ${fmt(t.frozen)} + 已结算留存 ${fmt(t.settled)}<br>
    可用合计 ${fmt(t.available)} 已含放款和退回的留存，重新冻结时优先扣留存。<br>
    当日冻结 ${fmt(d.frozen)}　放款 ${fmt(d.released)}　退回 ${fmt(d.refunded)}　｜　累计下单 ${fmt(t.opened)}　放款 ${fmt(t.released)}　退回 ${fmt(t.refunded)}</p>
    <div class="report-grid">
      ${table(['截至当日状态', '单数', '积分'], r.statuses.map(b => [b.label, b.count, fmt(b.amountCents)]))}
      ${table(['核验项', '左值', '右值', '差额'], r.checks.map(c => [c.label, fmt(c.left), fmt(c.right), fmt(c.diff)]))}
    </div>`;
}

async function pickReport() {
  const date = $('#reportDate').value;
  if (!date || date === S.today) historical = null;
  else {
    const r = await api('GET', './api/report?date=' + encodeURIComponent(date));
    if (date !== $('#reportDate').value) return;
    if (!r.data.ok) toast(errText(r), true);
    historical = r.data.report || null;
  }
  $('#reportDate').value = historical?.date || S.today;
  renderReport();
}

function renderConfig() {
  const describe = v => `单笔 ${v.singleLimit} · 每日 ${v.dailyLimit} · ${v.timeoutSeconds} 秒`;
  $('#cfgCount').textContent = S.configLog.length + ' 条';
  $('#cfgLog').innerHTML = S.configLog.slice().reverse().map(e => `<li><b>${esc(e.operator)}</b>　${time(e.at)}<br>
    ${esc(describe(e.before))}<br>→ ${esc(describe(e.after))}</li>`).join('') || '<li>尚无变更</li>';
  const c = S.config;
  $('#bannerSingle').textContent = c.singleLimit;
  $('#bannerDaily').textContent = c.dailyLimit;
  const current = JSON.stringify([c.singleLimit, c.dailyLimit, c.timeoutSeconds]);
  const form = $('#configForm');
  if (cfgFilled && form.dataset.current !== current && form.dataset.edited) {
    $('#cfgMsg').textContent = '配置已由其他操作人更新，请核对最新变更后再保存。';
    $('#cfgMsg').className = 'msg err';
  } else if (!cfgFilled || form.dataset.current !== current) {
    form.dataset.current = current;
    delete form.dataset.edited;
    $('#cfgSingle').value = c.singleLimit;
    $('#cfgDaily').value = c.dailyLimit;
    $('#cfgTimeout').value = c.timeoutSeconds;
    cfgFilled = true;
  }
}

function renderRequesters() {
  const sel = $('#crRequester');
  if (document.activeElement === sel && sel.options.length) return;
  const list = activeRole === 'requester' ? S.accounts.filter((a) => a.id === reqStudentId) : S.accounts;
  const sig = list.map((a) => `${a.id}:${a.available}`).join(',');
  if (sel.dataset.sig !== sig) {
    sel.innerHTML = list.map((a) => `<option value="${a.id}">${esc(a.name)} · 可用 ${fmt(a.available)}</option>`).join('');
    sel.dataset.sig = sig;
  }
  sel.value = reqStudentId;
  sel.disabled = activeRole === 'requester';
}

function renderRunners() {
  const sel = $('#runnerSelect');
  if (!sel || (document.activeElement === sel && sel.options.length)) return;
  const list = activeRole === 'runner' ? S.accounts.filter((a) => a.id === runnerStudentId) : S.accounts;
  const sig = list.map((a) => `${a.id}:${a.available}`).join(',');
  if (sel.dataset.sig !== sig) {
    sel.innerHTML = list.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
    sel.dataset.sig = sig;
  }
  sel.value = runnerStudentId;
  sel.disabled = activeRole === 'runner';
}

function draftOffer(message=$('#crTitle').value){
  const qty=$('#crAmount'), raw=qty.value.trim();
  const offer=offerFromTitle(message);
  const budget=Number(raw)*100;
  const conflict=raw?validateOffer(offer,Math.round(budget)):offer.error;
  const quota=S&&student($('#crRequester').value || reqStudentId)?.maxAllowedNow;
  const cap=Number.isInteger(quota)?quota:S?.config?.singleLimitCents;
  const note=offer.cents?'原话'+(offer.ceiling?'最多':'为')+fmt(offer.cents)+' 积分。':'';
  const limit=Number.isInteger(cap)?'本次最多可用 '+fmt(cap)+' 积分。':'';
  const box=$('#crOffer');
  box.hidden=!message.trim()&&!raw;
  const over=Number.isInteger(cap)&&raw&&budget>cap+0.001;
  box.textContent=note+(conflict||'')+(over?'请减少本次积分。':'')+limit;
  if(offer.cents&&(!raw||Math.abs(budget-offer.cents)>.001)&&(!Number.isInteger(cap)||cap>=offer.cents)){
    const button=document.createElement('button');button.type='button';button.className='btn ghost';
    button.textContent=(raw?'改为 ':'填入 ')+fmt(offer.cents)+' 积分';
    button.onclick=()=>{qty.value=(offer.cents/100).toFixed(2);qty.dispatchEvent(new Event('input',{bubbles:true}));};
    box.append(button);
  }
  return note+(conflict||'')+limit+'核对后再发布，尚未冻结积分。';
}
function renderQuota() {
  const a = student($('#crRequester').value || reqStudentId);
  if (!a) return;
  reqStudentId = a.id;
  draftOffer();
  const reqBadge = $('#reqHeaderBadge');
  if (reqBadge) reqBadge.textContent = a.name;
  const used = Math.min(100, Math.max(0, (a.dailyUsedToday / (S.config.dailyLimitCents || 1)) * 100));
  $('[data-quick="50.00"]').textContent='填入上限 '+fmt(a.maxAllowedNow);
  $('#crQuota').innerHTML = `
    <div class="q-grid">
      <span><i>单笔上限</i><b>${esc(S.config.singleLimit)}</b></span>
      <span><i>今日累计下单</i><b>${fmt(a.dailyUsedToday)}<em> / ${esc(S.config.dailyLimit)}</em></b></span>
      <span><i>今日剩余</i><b>${fmt(a.dailyRemaining)}</b></span>
      <span class="q-max"><i>本次最多可下</i><b>${fmt(a.maxAllowedNow)}</b></span>
    </div>
    <p class="hint">超时退回会恢复可用积分，已用的当日下单额度不返还。</p>
    <div class="q-bar" aria-hidden="true"><span style="transform:scaleX(${(used / 100).toFixed(4)})"></span></div>`;
  $('#reqWalletSummary').innerHTML = `
    <div class="ws-cell"><span class="ws-k">当前身份</span><span class="ws-v">${esc(a.name)}</span></div>
    <div class="ws-cell"><span class="ws-k">可用积分</span><span class="ws-v green">${fmt(a.available)}</span></div>
    <div class="ws-cell"><span class="ws-k">托管冻结</span><span class="ws-v amber">${fmt(a.frozen)}</span></div>`;
}

// ───────── 左手机：发单人订单与放款（只看本人订单，无接单/仲裁） ─────────
function renderRequesterPhone() {
  const mine = S.orders.filter((o) => o.requesterId === reqStudentId).sort((a,b)=>Number(a.final)-Number(b.final));
  const msg=$('#crMsg');
  if (msg.dataset.order) {
    const recent=mine.find(o=>o.id===msg.dataset.order);
    const state=recent?.final
      ? `${recent.statusLabel} · 放款 ${fmt(recent.settlement.releasedCents)}，退回 ${fmt(recent.settlement.refundedCents)} 积分`
      : recent?.deliveryProof && recent.status==='IN_PROGRESS' ? '已提交送达凭证，请核对后确认收货'
      : recent ? `${recent.statusLabel} · 冻结 ${fmt(recent.amountCents)} 积分` : '';
    msg.textContent=recent ? `${recent.id} · ${state}` : '';
  }
  $('#reqMyOrdersCard').classList.toggle('attention',mine.some(o=>!o.final));
  $('#reqOrderCount').textContent = `${mine.length} 笔`;
  const sig = JSON.stringify([activeRole, reqStudentId, selectedId, mine]);
  if (sig === reqSig) return;
  reqSig = sig;
  const box = $('#reqOrdersPanel');
  queueMicrotask(updateHoldTime);
  if (!mine.length) {
    box.innerHTML = `<div class="empty-state"><p class="muted">${esc(sName(reqStudentId))} 还没有发出求助。</p></div>`;
    return;
  }
  box.innerHTML = mine.map((o) => {
    const proof = o.deliveryProof
      ? `<div class="po-proof"><b>${icon('check')} 对方已提交送达凭证</b><br>${esc(o.deliveryProof.note)}<br><small>${esc(time(o.deliveryProof.at))}</small></div>`
      : o.status === 'IN_PROGRESS'
        ? '<div class="po-proof wait">同学正在帮忙，请等待交接</div>'
        : '';
    let actions = o.pendingTake ? holdNotice(o,'requester') : '';
    if (o.status === 'IN_PROGRESS') {
      actions = `
        <div class="po-actions">
          <button type="button" class="btn ok" data-req-release="${esc(o.id)}" ${o.deliveryProof?"":"disabled"}>${icon('check')}确认收到并放款</button>
          <button type="button" class="btn warn" disabled hidden data-req-replay="${esc(o.id)}">${icon('bolt')}连点防重放</button>
        </div>
        <details class="po-dispute-box"><summary>遇到问题？发起争议（积分锁定）</summary>
          <div class="po-subform">
            <input type="text" data-req-dreason="${esc(o.id)}" maxlength="200"  placeholder="填写争议理由">
            <input type="text" data-req-dtags="${esc(o.id)}" placeholder="证据标签，如：超时未到，联系记录">
            <button type="button" class="btn danger" data-req-dispute="${esc(o.id)}">提交争议并锁定托管积分</button>
          </div>
        </details>`;
    } else if (o.status === 'DISPUTED') {
      actions = `
        <div class="po-subform">
          <input type="text" data-req-ereason="${esc(o.id)}" maxlength="500" placeholder="发单人补充说明（如：实际只收到一半）">
          <input type="text" data-req-etags="${esc(o.id)}" placeholder="证据标签，逗号分隔">
          <button type="button" class="btn" data-req-evidence="${esc(o.id)}">作为发起人追加证据</button>
        </div>`;
    }
    return `
      <article class="phone-order ${o.id === selectedId ? 'is-sel' : ''}" data-order-card="${esc(o.id)}">
        <div class="po-head">
          <div>
            <div>${orderLink(o.id)} <span class="chip st-${o.status}">${esc(o.statusLabel)}</span></div>
            <div class="po-title">${esc(o.title)}</div>
          </div>
          <div class="po-amt">${fmt(o.amountCents)}</div>
        </div>
        <div class="po-meta">
          <span>接单人：${esc(o.runnerId ? sName(o.runnerId) : o.final?'无人接单':'待接单')}</span>
          ${o.status === 'FROZEN_WAITING' ? `<span>剩余 <b class="countdown" data-cd="${esc(o.id)}">${remainingText(o)}</b></span>` : ''}
          ${o.final ? `<span>放款 ${fmt(o.settlement.releasedCents)} / 退回 ${fmt(o.settlement.refundedCents)}</span>` : ''}
        </div>
        ${proof}
        ${actions}
      </article>`;
  }).join('');
}

// ───────── 右手机：接单人端（接单、送达凭证、争议、越权 403 测试） ─────────
function holdNotice(o,role){
  return `<div class="hold-notice"><strong data-take-until="${o.pendingTake.until}">即将自动接单</strong>
    <button type="button" class="btn" data-undo-take="${esc(o.id)}" data-side="${role}">撤销自动接单</button></div>`;
}
let pendingReserve=false, savingPrefs=false;
const currentPrefs=me=>me?.receiving||{automatic:true,minimumCents:400,revision:0,since:0};
function showReceiving(me,hall,tasks){
  const pref=currentPrefs(me);
  const floor=$('#takeFloor'), stamp=me.id+'-'+pref.revision;
  if(floor.dataset.stamp!==stamp){
    floor.value=fmt(pref.minimumCents);
    floor.dataset.stamp=stamp;
  }
  if(!savingPrefs)$('#autoTake').checked=pref.automatic;
  const busy=tasks.some(o=>!o.final);
  $('#takeHint').textContent=!pref.automatic?'每单都由你亲自决定。':busy?'先完成手上的互助，空闲后继续自动接单。':
    `停留在接单页，满 ${fmt(pref.minimumCents)} 积分就接。3 秒内可撤销。`;
  queueMicrotask(updateHoldTime);
  if(!['runner','dual'].includes(activeRole) || !['desk','runner'].includes(seat.role) || (S.linked||[]).includes('runner')
      || !pref.automatic || busy || pendingReserve || savingPrefs || document.hidden || hall.some(o=>o.pendingTake) || S.authRequired&&!$('#token').value.trim())return;
  const o=hall.find(o=>o.automatic===true && o.offerSeq>=pref.since && o.amountCents>=pref.minimumCents && o.expiresAtMs>S.serverTime+3000);
  if(o) reserveTake(o,me.id);
}
async function reserveTake(o,id){
  pendingReserve=true;
  try{
    const r=await api('POST','./api/orders/'+o.id+'/reserve',{runnerId:id,idempotencyKey:'reserve-'+o.id+'-'+id},'runner:'+id);
    if(!r.data.ok){
      if(r.status!==409)$('#takeResult').textContent=errText(r);
      return;
    }
    selectedId=o.id;
    await refresh();
  }finally{pendingReserve=false}
}
async function saveReceiving(changeSwitch){
  if(savingPrefs || !S)return;
  const me=student(runnerStudentId);
  if(!me)return;
  const pref=currentPrefs(me);
  const minimum=changeSwitch?fmt(pref.minimumCents):$('#takeFloor').value.trim();
  savingPrefs=true;
  const toggle=$('#autoTake'),msg=$('#takeResult');
  toggle.disabled=true;
  const r=await api('POST','./api/receiving',{runnerId:me.id,minimum,automatic:toggle.checked,revision:pref.revision},'runner:'+me.id);
  savingPrefs=false;
  toggle.disabled=false;
  msg.textContent=r.data.ok?(r.data.receiving.automatic?'已保存，放宽条件只适用于新单。':'已关闭，接下来由你选择。'):errText(r);
  msg.className=r.data.ok?'msg ok':'msg err';
  if(r.data.ok&&!changeSwitch)$('.floor-fold').open=false;
  await refresh();
}
function renderRunnerPhone() {
  const me = student(runnerStudentId);
  const hall = S.orders.filter((o) => o.status === 'FROZEN_WAITING' && o.requesterId !== runnerStudentId && (!o.pendingTake || o.pendingTake.runnerId===runnerStudentId));
  const tasks = S.orders.filter((o) => o.runnerId === runnerStudentId).sort((a,b)=>Number(a.final)-Number(b.final));
  $('#runnerTasksCard').classList.toggle('attention',tasks.some(o=>!o.final));
  const inProgCount = tasks.filter((o) => o.status === 'IN_PROGRESS').length;
  const earnedCents = tasks.reduce((sum, o) => sum + (o.settlement?.releasedCents || 0), 0);
  if (me) {
    $('#runnerWalletSummary').innerHTML = `
      <div class="ws-cell"><span class="ws-k">当前接单人</span><span class="ws-v">${esc(me.name)}</span></div>
      <div class="ws-cell"><span class="ws-k">可用积分</span><span class="ws-v green">${fmt(me.available)}</span></div>
      <div class="ws-cell"><span class="ws-k">履约中 / 已赚</span><span class="ws-v amber">${inProgCount} 单 / ${fmt(earnedCents)}</span></div>`;
  }
  $('#runnerHallCard').classList.toggle('attention',hall.some(o=>o.pendingTake));
  if(me)showReceiving(me,hall,tasks);
  $('#hallCount').textContent = `${hall.length} 待接`;
  $('#runnerTaskCount').textContent = `${tasks.length} 笔`;
  const roleGuards = S.guardLog.filter((g) => g.type === 'ROLE_GUARD').slice(0, 4);
  $('#runnerGuardFeed').innerHTML = roleGuards.map((g) => `
    <div class="mini-guard-item"><b>[操作已拦截]</b> ${esc(g.type==='IDEMPOTENT_REPLAY'?'同一笔操作已经处理，未重复记账。':readable(g.message))}</div>`).join('');

  const sig = JSON.stringify([activeRole, runnerStudentId, selectedId, hall, tasks]);
  if (sig === runnerSig) return;
  runnerSig = sig;

  if (!hall.length) {
    $('#runnerHall').innerHTML = '<div class="empty-state"><p class="muted">还没有新的求助。有同学发单时，会出现在这里。</p></div>';
  } else {
    $('#runnerHall').innerHTML = hall.map((o) => `
      <article class="phone-order ${o.id === selectedId ? 'is-sel' : ''}">
        <div class="po-head">
          <div>
            <div>${orderLink(o.id)} <span class="chip st-FROZEN_WAITING">待接单</span></div>
            <div class="po-title">${esc(o.title)}</div>
          </div>
          <div class="po-amt">${fmt(o.amountCents)}</div>
        </div>
        <div class="po-meta">
          <span>发起人：${esc(sName(o.requesterId))}</span>
          <span>倒计时：<b class="countdown" data-cd="${esc(o.id)}">${remainingText(o)}</b></span>
        </div>
        <div class="po-actions">
          ${o.pendingTake?holdNotice(o,'runner'):`<button type="button" class="btn primary" data-run-accept="${esc(o.id)}">我来帮忙</button>`}
        </div>
      </article>`).join('');
  }

  if (!tasks.length) {
    $('#runnerTasks').innerHTML = '<div class="empty-state"><p class="muted">接单后，在这里记录交接情况。</p></div>';
  } else {
    $('#runnerTasks').innerHTML = tasks.map((o) => {
      const proof = o.deliveryProof
        ? `<div class="po-proof"><b>${icon('check')} 已提交送达凭证</b><br>${esc(o.deliveryProof.note)}<br><small>${esc(time(o.deliveryProof.at))}</small></div>`
        : '';
      let actions = '';
      if (o.status === 'IN_PROGRESS') {
        actions = `
          <div class="po-subform">
            <input type="text" data-run-pnote="${esc(o.id)}" maxlength="200" value="${esc(o.deliveryProof?.note || '')}" placeholder="输入送达位置或交接备注">
            <div class="po-actions">
              <button type="button" class="btn ok" data-run-deliver="${esc(o.id)}">${o.deliveryProof ? '更新送达凭证' : '提交送达凭证'}</button>
              <button type="button" class="btn danger" disabled hidden data-run-forbid="${esc(o.id)}">越权放款测试(403)</button>
            </div>
          </div>
          <details class="po-dispute-box"><summary>遇到争议？发起争议</summary>
            <div class="po-subform">
              <input type="text" data-run-dreason="${esc(o.id)}" maxlength="200"  placeholder="填写争议理由">
              <input type="text" data-run-dtags="${esc(o.id)}" placeholder="证据标签，如：送达凭证，现场沟通">
              <button type="button" class="btn danger" data-run-dispute="${esc(o.id)}">提交争议并锁定</button>
            </div>
          </details>`;
      } else if (o.status === 'DISPUTED') {
        actions = `
          <div class="po-subform">
            <input type="text" data-run-ereason="${esc(o.id)}" maxlength="500" placeholder="接单人补充证据说明">
            <input type="text" data-run-etags="${esc(o.id)}" placeholder="证据标签，逗号分隔">
            <button type="button" class="btn" data-run-evidence="${esc(o.id)}">作为接单人追加证据</button>
          </div>`;
      }
      return `
        <article class="phone-order ${o.id === selectedId ? 'is-sel' : ''}">
          <div class="po-head">
            <div>
              <div>${orderLink(o.id)} <span class="chip st-${o.status}">${esc(o.statusLabel)}</span></div>
              <div class="po-title">${esc(o.title)}</div>
            </div>
            <div class="po-amt">${fmt(o.amountCents)}</div>
          </div>
          <div class="po-meta">
            <span>发起人：${esc(sName(o.requesterId))}</span>
            ${o.final ? `<span>实得 ${fmt(o.settlement.releasedCents)}</span>` : ''}
          </div>
          ${proof}
          ${actions}
        </article>`;
    }).join('');
  }
}

function remainingText(o) {
  if (o.status !== 'FROZEN_WAITING') return '—';
  const ms = o.expiresAtMs - (Date.now() + clockOffset);
  if (ms <= 0) return '到期退回中…';
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function orderLink(id, suffix = '') {
  return `<button type="button" class="order-link mono" data-order="${esc(id)}">${esc(id + suffix)}</button>`;
}

function renderOrders() {
  const term = $('#search').value.trim().toLowerCase();
  const status = $('#statusFilter').value;
  const studentId = $('#studentFilter').value;
  const orders = S.orders.filter(o => (!status || o.status === status) &&
    (!studentId || [o.requesterId, o.runnerId].includes(studentId)) &&
    [o.id, o.title, o.requesterId, o.requesterName, o.runnerId, o.runnerName].some(v => v?.toLowerCase().includes(term)));
  $('#orderCount').textContent = `${orders.length} / ${S.orders.length} 笔`;
  if (!S.orders.length) {
    $('#orderRows').innerHTML = '<tr><td colspan="7" class="empty">暂无担保单，可在左侧发单人手机下单</td></tr>';
    return;
  }
  if (!orders.length) {
    $('#orderRows').innerHTML = '<tr><td colspan="7" class="empty">没有符合条件的担保单，请调整筛选条件。</td></tr>';
    return;
  }
  $('#orderRows').innerHTML = orders.map((o) => `
    <tr data-id="${esc(o.id)}" class="${o.id === selectedId ? 'sel' : ''}">
      <td>${orderLink(o.id)}</td>
      <td>${esc(o.title)}</td>
      <td>${esc(o.requesterName)}</td>
      <td>${esc(o.runnerName || '—')}</td>
      <td class="num">${fmt(o.amountCents)}</td>
      <td><span class="chip st-${o.status}">${esc(o.statusLabel)}</span></td>
      <td class="countdown num" data-cd="${esc(o.id)}">${remainingText(o)}</td>
    </tr>`).join('');
}

function updateHoldTime(){
  for(const el of document.querySelectorAll('[data-take-until]')){
    const seconds=Math.max(0,Math.ceil((Number(el.dataset.takeUntil)-Date.now()-clockOffset)/1000));
    el.textContent=seconds ? seconds+' 秒后自动接单' : '正在接单…';
  }
}
function tickCountdowns() {
  if (!S) return;
  for (const td of document.querySelectorAll('[data-cd]')) {
    const o = S.orders.find((x) => x.id === td.dataset.cd);
    if (!o) continue;
    td.textContent = remainingText(o);
    const ms = o.expiresAtMs - (Date.now() + clockOffset);
    td.classList.toggle('soon', o.status === 'FROZEN_WAITING' && ms < 30000);
  }
}

// ───────── 状态图高亮 ─────────
async function loadDiagram() {
  const res = await fetch('./state-diagram.svg');
  $('#diagram').innerHTML = await res.text();
}

const STEP_NAMES = {
  FROZEN_WAITING: '冻结托管', IN_PROGRESS: '接单履约', RELEASED: '确认放款', TIMEOUT_REFUNDED: '超时退回',
  DISPUTED: '争议锁定', ARBITRATED_REFUND: '仲裁退回', ARBITRATED_RELEASE: '仲裁放款', ARBITRATED_SPLIT: '仲裁分账',
};
const STEP_TONE = {
  FROZEN_WAITING: 'amber', IN_PROGRESS: 'brand', RELEASED: 'green', ARBITRATED_RELEASE: 'green',
  TIMEOUT_REFUNDED: 'slate', ARBITRATED_REFUND: 'slate', DISPUTED: 'red', ARBITRATED_SPLIT: 'brand',
};
function renderStepper(o) {
  const el = $('#stepper');
  if (!el) return;
  const path = o ? o.history.filter((h) => !h.event) : [];
  const done = path.map((h) => h.status).filter((s) => STEP_NAMES[s]);
  const at = Object.fromEntries(path.map((h) => [h.status, h.at]));
  const cur = o?.status;
  const next = !o ? ['FROZEN_WAITING', 'IN_PROGRESS', 'RELEASED']
    : cur === 'FROZEN_WAITING' ? ['IN_PROGRESS', 'RELEASED']
    : cur === 'IN_PROGRESS' ? ['RELEASED']
    : cur === 'DISPUTED' ? ['ARBITRATED_SPLIT'] : [];
  const steps = [...done.map((s) => ({ s, state: s === cur ? 'current' : 'done' })), ...next.map((s) => ({ s, state: 'todo' }))];
  const final = o && S.finalStatuses.includes(cur);
  const sig = JSON.stringify([o?.id, steps, at]);
  if (renderStepper.sig === sig) return;
  renderStepper.sig = sig;
  el.innerHTML = steps.map(({ s, state }, i) => `
    <li class="step ${state} tone-${STEP_TONE[s] || 'brand'}${final && state === 'current' ? ' final' : ''}">
      <span class="dot">${state === 'done' || (final && state === 'current') ? icon('check') : state === 'current' && s === 'DISPUTED' ? icon('lock') : `<b>${i + 1}</b>`}</span>
      <span class="st-text"><span class="st-name">${esc(state === 'todo' && cur === 'DISPUTED' ? '仲裁终局' : STEP_NAMES[s])}</span>
      <span class="st-time">${at[s] && state !== 'todo' ? esc(time(at[s]).replace(/^\d{4}\//, '')) : state === 'todo' ? '待发生' : ''}</span></span>
    </li>`).join('');
}

function renderDiagram() {
  const box = $('#diagram');
  renderStepper(S.orders.find((x) => x.id === selectedId));
  if (!box.querySelector('svg')) return;
  box.querySelectorAll('.visited, .current').forEach((el) => el.classList.remove('visited', 'current'));
  const o = S.orders.find((x) => x.id === selectedId);
  box.classList.toggle('has-sel', !!o);
  $('#selTag').textContent = o ? `${o.id} · ${o.statusLabel}` : '未选中订单';
  if (!o) return;
  const path = o.history.filter(h => !h.event).map((h) => h.status);
  path.forEach((st, i) => {
    box.querySelector(`#node-${st}`)?.classList.add('visited');
    if (i > 0) box.querySelector(`#edge-${path[i - 1]}--${st}`)?.classList.add('visited');
  });
  box.querySelector(`#node-${o.status}`)?.classList.add('current');
}

// ───────── 中栏：订单详情 & 平台仲裁操作面板 ─────────
function renderDetail() {
  const o = S.orders.find((x) => x.id === selectedId);
  const sig = o ? JSON.stringify(o) : 'none';
  if (sig === detailSig) return;
  detailSig = sig;
  renderJudgment(o);
  if (!o) {
    $('#actionPanel').dataset.panelKey = '';
    $('#orderDetail').innerHTML = `<div class="empty-state">${icon('inbox')}<p class="muted">选择一笔担保单，查看流转与复式记账</p></div>`;
    $('#actionPanel').innerHTML = `<div class="empty-state">${icon('scale')}<p class="muted">有争议的订单在这里核对证据、作出裁决</p></div>`;
    return;
  }
  const st = o.settlement;
  const rows = S.ledger.filter(r => r.orderId === o.id);
  const eventLabel = (h) => {
    if (h.event === 'DELIVERED_PROOF') return '接单人送达凭证';
    if (h.event) return '补充证据';
    return S.statusLabels[h.status];
  };
  const eventHtml = h => {
    const entries = !h.event && h.status === 'FROZEN_WAITING' ? rows.slice(0, 1)
      : (!h.event && S.finalStatuses.includes(h.status)) ? rows.slice(1) : [];
    const tags = h.evidenceTags || (!h.event && h.status === 'DISPUTED' ? o.dispute?.evidenceTags : []);
    return `<li class="tl-${h.event ? 'EVENT' : esc(h.status)}"><div class="tl-head"><b>${esc(eventLabel(h))}</b><span class="tl-by">${esc(sName(h.by))}</span></div>
      <span class="tl-time">${time(h.at)}</span>${h.note ? `<div class="tl-note">${esc(readable(h.note))}</div>` : ''}
      ${(tags || []).length ? `<div class="chips">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
      ${entries.map(r => `<div class="posting"><b>${esc(r.txId)} · ${esc(r.actionLabel)} <span class="amt">${fmt(r.amountCents)}</span></b>
        <span class="pl"><i>贷方（转出）</i>${esc(r.creditName)}<em>${fmt(r.creditBefore)} → ${fmt(r.creditAfter)}</em></span>
        <span class="pl"><i>借方（转入）</i>${esc(r.debitName)}<em>${fmt(r.debitBefore)} → ${fmt(r.debitAfter)}</em></span>
        <span class="pl"><i>冻结</i>${esc(sName(r.frozenAccount))}<em>${fmt(r.frozenBefore)} → ${fmt(r.frozenAfter)}</em></span></div>`).join('')}</li>`;
  };
  $('#orderDetail').innerHTML = `
    <div class="od-hero">
      <div><span class="od-id mono">${esc(o.id)}</span><span class="od-title">${esc(o.title)}</span></div>
      <div class="od-amt"><b>${fmt(o.amountCents)}</b><span>积分</span></div>
    </div>
    <dl>
      <dt>发起人</dt><dd>${esc(sName(o.requesterId))}</dd>
      <dt>接单人</dt><dd>${esc(o.runnerId ? sName(o.runnerId) : '—')}</dd>
      <dt>状态</dt><dd><span class="chip st-${o.status}">${esc(o.statusLabel)}</span></dd>
      <dt>送达凭证</dt><dd>${o.deliveryProof ? `${esc(o.deliveryProof.note)}（${esc(time(o.deliveryProof.at))}）` : '尚未提交'}</dd>
      <dt>结算</dt><dd class="num-l">放款 ${fmt(st.releasedCents)} ｜ 退回 ${fmt(st.refundedCents)}</dd>
      ${o.dispute ? `<dt>争议</dt><dd>${esc(roleText(o.dispute.role))} ${esc(o.dispute.byName)}：${esc(o.dispute.reason)}</dd>` : ''}
      ${o.arbitration ? `<dt>仲裁</dt><dd>${esc(o.arbitration.arbitrator)} · ${esc(readable(o.arbitration.basis))}<br>${esc(o.arbitration.opinion)}</dd>` : ''}
      <dt>交易号</dt><dd class="mono">${esc(o.txIds.join(', ') || '—')}</dd>
    </dl>
    <ul class="timeline">${o.history.map(eventHtml).join('')}</ul>`;
  if ($('#actionPanel').dataset.panelKey === o.id + o.status + (o.caseVersion||'') && o.status === 'DISPUTED') {
    $('#arbSubmit').textContent = o.aiJudgment ? '核对并提交人工裁决' : '提交仲裁 · 终局结算';
    return;
  }
  $('#actionPanel').dataset.panelKey = o.id + o.status + (o.caseVersion||'');
  $('#actionPanel').innerHTML = actionHtml(o);
  bindActions(o);
}

// ───────── 仲裁终局卡片辅助 ─────────
const pct = (n) => `${Math.round(n)}%`;
function evidenceOf(o) {
  const d = o.dispute;
  if (!d) return [];
  return [{ by: d.by, tags: d.evidenceTags || [] }, ...(d.supplements || []).map((s) => ({ by: s.by, tags: s.evidenceTags || [] }))]
    .flatMap((it) => it.tags.map((t) => ({ t, side: it.by === o.runnerId ? 'runner' : 'req' })));
}
function splitBar(runnerCents, total) {
  const r = total ? (runnerCents / total) * 100 : 0;
  return `<div class="split-bar" role="img" aria-label="接单人 ${pct(r)}，退回发起人 ${pct(100 - r)}">
      <span class="sb-run" style="flex-grow:${r.toFixed(2)}"></span><span class="sb-ref" style="flex-grow:${(100 - r).toFixed(2)}"></span></div>
    <div class="split-legend"><span><i class="lg-run"></i>接单人 <b>${fmt(runnerCents)}</b> · ${pct(r)}</span><span><i class="lg-ref"></i>退回发起人 <b>${fmt(total - runnerCents)}</b> · ${pct(100 - r)}</span></div>`;
}
function chipsHtml(ev) {
  return ev.length ? `<div class="chips">${ev.map((e) => `<span class="ev-chip ev-${e.side}"><i>${e.side === 'runner' ? '跑' : '发'}</i>${esc(e.t)}</span>`).join('')}</div>`
    : '<p class="v-none">暂无证据标签</p>';
}
function verdictHtml(o) {
  const a = o.arbitration;
  if (!a) return '';
  return `<article class="verdict final tone-${STEP_TONE[o.status] || 'brand'}">
      <header class="v-head">
        <span class="v-icon">${icon('scale')}</span>
        <div class="v-title"><span class="v-kicker">仲裁终局</span><strong class="v-label">${esc(o.statusLabel)} · ${esc(readable(a.basis))}</strong></div>
        <span class="v-source">人工仲裁 · ${esc(a.arbitrator)}</span>
      </header>
      ${splitBar(a.runnerCents, o.amountCents)}
      <div class="v-sec"><h4>裁决依据</h4><p class="v-opinion">${esc(a.opinion)}</p></div>
      <div class="v-sec"><h4>证据</h4>${chipsHtml(evidenceOf(o))}</div>
      <p class="v-foot">${icon('clock')}<span>${esc(time(a.at))}</span></p>
    </article>`;
}

function actionHtml(o) {
  switch (o.status) {
    case 'FROZEN_WAITING':
      return `
        <div class="block"><h3>托管等待接单</h3>
          <p class="hint">接单人可在待接列表中接单。到期无人接单，冻结的积分将自动全额退回发单人。</p></div>
        <div class="block" hidden inert><h3>超时退回（平台风控）</h3>
          <p class="hint">到期由服务器自动退回，演示可快进</p>
          <button class="btn warn" hidden disabled id="acTimeout">${icon('forward')}快进至超时（全额退回发起人）</button></div>`;
    case 'IN_PROGRESS':
      return `
        <div class="block"><h3>履约中（已冻结 ${fmt(o.amountCents)}）</h3>
          <p class="hint">· 接单人请在右侧手机提交「送达凭证」；<br>· 发单人核验后请在左侧手机「确认收到并放款」；<br>· 如发生纠纷，任一方可在各自手机端发起争议并锁定资金。</p>
          ${o.deliveryProof ? `<div class="po-proof"><b>${icon('check')} 已收跑腿送达凭证</b><br>${esc(o.deliveryProof.note)}</div>` : ''}
        </div>`;
    case 'DISPUTED':
      return `
        <div class="lock">${icon('lock')}<span>争议中 · 托管积分已锁定，自动放款被禁止<br><small>争议方：${esc(roleText(o.dispute?.role))} ${esc(o.dispute?.byName)}</small></span></div>
        <div hidden inert class="block"><button class="btn" hidden disabled id="acTryRelease">尝试自动放款（演示：将被拦截）</button></div>
        <div class="block arb-panel" id="arbPanel"><h3>人工仲裁面板</h3>
          <label>仲裁员<input id="arbName" maxlength="40" required placeholder="填写本人值班代号"></label>
          <div class="radio-row">
            <label><input type="radio" name="arbDecision" value="REFUND" checked>全额退回发起人</label>
            <label><input type="radio" name="arbDecision" value="RELEASE">全额放款接单人</label>
            <label><input type="radio" name="arbDecision" value="SPLIT">按比例分账</label><label><input type="radio" name="arbDecision" value="AMOUNT">精确分账</label>
          </div>
          <label>接单人分得比例（%）<input id="arbPct" type="number" min="0.01" max="99.99" step="0.01" value="60"></label>
          <label>接单人分得积分<input id="arbAmount" inputmode="decimal" placeholder="精确到 0.01"></label>
          <div class="split-preview" id="arbPreview"></div>
          <label>裁决依据<textarea id="arbOpinion" rows="2" maxlength="500" placeholder="必填，请注明采信材料及分配理由"></textarea></label>
          <button class="btn primary" id="arbSubmit">${o.aiJudgment ? '核对并提交人工裁决' : '提交仲裁 · 终局结算'}</button></div>`;
    default:
      return `
        ${o.arbitration ? `<div id="aiVerdict" class="verdict-slot">${verdictHtml(o)}</div>` : ''}
        <div class="block"><h3>已终局：${esc(o.statusLabel)}</h3>
          ${o.arbitration ? '' : splitBar(o.settlement.releasedCents, o.amountCents)}
          <p class="hint">积分已结清，本单不能再次放款。</p>
          <button class="btn" hidden disabled id="acTryRelease">再次放款（演示：将被拦截）</button></div>`;
  }
}

function bindActions(o) {
  const on = (id, fn) => $(id)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try { await fn(); } finally { btn.disabled = false; await refresh(); }
  });
  const preview = () => {
    const el = $('#arbPreview');
    if (!el) return;
    const d = document.querySelector('input[name="arbDecision"]:checked')?.value;
    const amt = $('#arbAmount').value.trim();
    const p = $('#arbPct').value;
    $('#arbAmount').disabled = d !== 'AMOUNT';
    const runner = d === 'REFUND' ? 0 : d === 'RELEASE' ? o.amountCents : d === 'AMOUNT'
      ? (/^\d+(\.\d{1,2})?$/.test(amt) ? Math.round(Number(amt) * 100) : NaN)
      : ($('#arbPct').checkValidity() ? Math.floor((o.amountCents * Math.round(Number(p) * 100) + 5000) / 10000) : NaN);
    const valid = ['REFUND', 'RELEASE'].includes(d) || (runner > 0 && runner < o.amountCents);
    $('#arbSubmit').disabled = !valid;
    el.textContent = !valid ? '分账双方至少各得 0.01 积分' : `预览：接单人 ${fmt(runner)} ｜ 退回发起人 ${fmt(o.amountCents - runner)} ｜ 合计 ${fmt(o.amountCents)}`;
    $('#arbPct').disabled = d !== 'SPLIT';
  };
  document.querySelectorAll('input[name="arbDecision"]').forEach((x) => x.addEventListener('change', preview));
  $('#arbPct')?.addEventListener('input', preview);
  $('#arbAmount')?.addEventListener('input', preview);
  preview();
  on('#arbSubmit', async () => {
    const decision = document.querySelector('input[name="arbDecision"]:checked').value;
    const saved = o.aiJudgment;
    if(!$('#arbName').value.trim()||!$('#arbOpinion').value.trim())return toast('请填写值班代号和裁决依据。',true);
    const endpoint = saved ? './api/ai/judge/override' : `./api/orders/${o.id}/resolve`;
    const data = {
      ...(saved && { orderId: o.id, judgment_id: saved.judgment_id }),
      decision: decision === 'AMOUNT' ? 'SPLIT' : decision,
      runnerAmount: decision === 'AMOUNT' ? $('#arbAmount').value.trim() : undefined,
      arbitrator: $('#arbName').value, opinion: $('#arbOpinion').value,
      runnerPercent: decision === 'SPLIT' ? Number($('#arbPct').value) : undefined, idempotencyKey: key('arb'),
    };
    const summary=$('#arbPreview').textContent+'。'+data.arbitrator+' · '+data.opinion;
    if(!await confirmAction('确认裁决并结算这笔担保单？',summary,'确认裁决'))return;
    const r=await api('POST',endpoint,data,'arb',o.caseVersion);
    r.data.ok ? toast(`仲裁终局：${r.data.order.statusLabel}`) : toast(errText(r), true);
  });
}

// ───────── 流水 / 日志 / 账户 ─────────
function renderLedgerFilter() {
  const sel = $('#ledgerFilter');
  if (document.activeElement === sel) return;
  const cur = sel.value;
  const ids = S.orders.map((o) => o.id);
  const sig = ids.join(',');
  if (sel.dataset.sig !== sig) {
    sel.innerHTML = '<option value="">全部流水</option><option value="__GENESIS__" disabled>— 按单号 —</option>' + ids.map((id) => `<option value="${esc(id)}">${esc(id)}</option>`).join('');
    sel.dataset.sig = sig;
    sel.value = ids.includes(cur) ? cur : '';
  }
}

function renderLedger() {
  const f = $('#ledgerFilter').value;
  $('#csvLink').href = `./api/ledger.csv${f ? `?orderId=${encodeURIComponent(f)}` : ''}`;
  let rows = f ? S.ledger.filter((r) => r.orderId === f) : S.ledger;
  const total = rows.length;
  rows = rows.slice(-300).reverse();
  const nonIssue = (f ? S.ledger.filter((r) => r.orderId === f) : S.ledger).filter((r) => r.action !== 'ISSUE');
  $('#ledgerSum').textContent = `共 ${total} 行（借贷逐行相等）${f ? '' : '，含 20 行初始发行'}｜业务发生额 ${fmt(nonIssue.reduce((s, r) => s + r.amountCents, 0))}`;
  $('#ledgerRows').innerHTML = rows.map((r) => `
    <tr>
      <td class="num">${r.seq}</td>
      <td class="num t-time">${time(r.time)}</td>
      <td class="act-${r.action}" title="${esc(r.memo)}"><span class="act-dot"></span>${esc(r.actionLabel)}</td>
      <td>${r.orderId ? orderLink(r.orderId) : '—'}</td>
      <td class="mono" >${esc(r.txId||"—")}</td>
      <td>${esc(r.debitName)}</td><td class="num">${fmt(r.debitBefore)}→${fmt(r.debitAfter)}</td>
      <td>${esc(r.creditName)}</td><td class="num">${fmt(r.creditBefore)}→${fmt(r.creditAfter)}</td>
      <td class="num"><b>${fmt(r.amountCents)}</b></td>
      <td class="frz">${r.frozenAccount ? `<span class="mono">${esc(sName(r.frozenAccount))}</span> <span class="tn">${fmt(r.frozenBefore)}→${fmt(r.frozenAfter)}</span>` : '—'}</td>
    </tr>`).join('');
}

function renderGuard() {
  const list = S.guardLog;
  $('#guardLog').innerHTML = list.length ? list.slice(0, 80).map((g) => `
    <li><span class="gtime">${time(g.time)}</span> <span class="gtype g-${g.type}">${esc(roleText(g.type))}</span>
      ${g.orderId ? `${orderLink(g.orderId)} ` : ''}${esc(g.type==='IDEMPOTENT_REPLAY'?'同一笔操作已经处理，未重复记账。':readable(g.message))}
      </li>`).join('')
    : '<li class="muted">暂无拦截记录。重复提交、超出限额或权限不足的操作会在这里列出。</li>';
}

function renderAccounts() {
  const rows = S.accounts.map((a) => `
    <tr><td>${esc(a.name)}<br><span class="muted">${esc(a.dorm)}</span></td>
      <td class="num">${fmt(a.available)}</td><td class="num">${fmt(a.frozen)}</td>
      <td class="num">${fmt(a.dailyUsedToday)}</td><td class="num">${fmt(a.dailyRemaining)}</td>
      <td>${a.frozenOrders.map(x => orderLink(x.id, ' · ' + fmt(x.amountCents) + ' · ' + S.statusLabels[x.status])).join('') || '—'}</td></tr>`).join('');
  $('#accountRows').innerHTML = `
    <tr class="escrow"><td>${esc(S.escrow.name)}</td><td class="num">${fmt(S.escrow.balance)}</td><td class="num">—</td><td colspan="3"></td></tr>
    ${rows}
    <tr class="mint"><td>${esc(S.mint.name)}</td><td class="num">${fmt(S.mint.balance)}</td><td class="num">—</td><td colspan="3"></td></tr>`;
}

// ───────── 演示：重复点击防重放 ─────────
function select(id) {
  if(handheld())return;
  selectedId = id;
  detailSig = '';
  reqSig = '';
  runnerSig = '';
  if (S) {
    renderOrders();
    renderRequesterPhone();
    renderRunnerPhone();
    renderDiagram();
    renderDetail();
  }
}

// ───────── 二维码真机联调弹窗 ─────────
let tickets;
async function openQrDialog(){
  if(reqStudentId===runnerStudentId)return toast('请选择不同的发单人与接单人。',true);
  const opts=[location.origin];
  if(['127.0.0.1','localhost','[::1]'].includes(location.hostname)){
    const res=await api('GET','./api/lan');
    opts.push(...(res.data?.urls||[]).filter(s=>/^https?:\/\/[\w.:-]+$/.test(s)&&!opts.includes(s)));
  }
  try{
    const seats=[{role:'requester',target:reqStudentId},{role:'runner',target:runnerStudentId},{role:'arb'}];
    tickets=await relay.invite(seats.filter(s=>!S.linked?.includes(s.role)));
    const sel=$('#qrOriginSelect');
    sel.innerHTML=opts.map(o=>`<option value="${esc(o)}">${esc(o)}</option>`).join('');
    sel.closest('.qr-origin-bar').hidden=opts.length<2;
    renderQrCards(sel.value);
    $('#qrDialog').showModal();
  }catch(e){toast(e.message,true)}
}
function renderQrCards(originBase){
  const path=new URL('./',location.href).pathname;
  const roles=[['requester',sName(reqStudentId),'发单、核验送达、确认放款'],['runner',sName(runnerStudentId),'接单、提交送达凭证'],['arb','值班员','仅授权给仲裁员本人']];
  $('#qrGrid').innerHTML=roles.filter(([role])=>tickets[role]).map(([role,name,desc])=>{
    const title=roleText(role)+' · '+name;
    const query='?role='+role+(role==='arb'?'':'&student='+(role==='requester'?reqStudentId:runnerStudentId));
    const url=originBase+path+query+'#join='+tickets[role];
    return `<div class="saig-qr-card"><strong>${esc(title)}</strong><span>${desc}</span>${window.SAIG_QR_SVG(url,{border:4,label:title})}</div>`;
  }).join('');
}

let lastSyncAt = Date.now();
function connectSse() {
  const pill = $('#sseStatus');
  let es;
  const open = () => {
    es?.close();
    es = relay.events('./api/events');
    es.addEventListener('hello', () => {
      lastSyncAt = Date.now();
      pill.className = 'sse-pill is-live';
      pill.textContent = '已同步';
    });
    es.addEventListener('state', () => {
      lastSyncAt = Date.now();
      pill.className = 'sse-pill is-live';
      pill.textContent = '已同步';
      refresh();
    });
    es.addEventListener('ping', () => {
      lastSyncAt = Date.now();
    });
    es.onerror = () => {
      pill.className = 'sse-pill is-err';
      pill.textContent = '正在重连…';
      if (es.readyState === EventSource.CLOSED) setTimeout(open, 2000);
    };
  };
  open();
}

// ───────── 事件绑定 ─────────
function bind() {
  $('#autoTake').onchange=()=>saveReceiving(true);
  $('#floorForm').onsubmit=e=>{e.preventDefault();saveReceiving(false)};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&S)refresh()});
  document.addEventListener('click',async e=>{
    if(!e.target.closest('.more-roles'))$('.more-roles').open=false;
    const btn=e.target.closest('[data-undo-take]');
    if(!btn || btn.disabled)return;
    const {side,undoTake}=btn.dataset;
    const actorId=side==='runner'?runnerStudentId:reqStudentId;
    btn.disabled=true;
    const r=await api('POST','./api/orders/'+undoTake+'/withdraw',{actorId,idempotencyKey:'withdraw-'+undoTake+'-'+actorId},side+':'+actorId);
    btn.disabled=false;
    toast(r.data.ok?'已撤销自动接单。仍可手动接单，超时会退回积分。':errText(r),!r.data.ok);
    await refresh();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('.more-roles').open=false});
  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if(seat.role!=='desk')return;
      activeRole = btn.dataset.roleSwitch;
      $('.more-roles').open=false;
      applyRoleMode(true);
      reqSig = '';
      runnerSig = '';
      if (S) renderAll();
    });
  });

  $('#endLink').onclick=async()=>{
    if(await confirmAction('结束所有手机接力？','保留担保单与账本，收回手机操作权限，已发出的二维码随即失效。','结束接力'))await relay.end();
  };
  for(const id of ['csvLink','csvReport','jsonReport']){
    const el=$('#'+id);
    el.addEventListener('click',async e=>{
      e.preventDefault();
      try {
        const response=await relay.request(el.href);
        if(!response.ok)throw Error('请在有对账权限的设备上重试。');
        const a=document.createElement('a');
        a.href=URL.createObjectURL(await response.blob());
        a.download=id==='csvLink'?'担保流水.csv':('日终对账-'+(historical||S.report).date+(id==='csvReport'?'.csv':'.json'));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      }catch(e){toast('导出失败，请稍后再试。',true)}
    });
  }
  $('#qrBtn').addEventListener('click', openQrDialog);
  $('#qrClose').addEventListener('click', () => {
    const dlg = $('#qrDialog');
    if (typeof dlg.close === 'function' && dlg.open) dlg.close();
    else dlg.removeAttribute('open');
  });
  $('#qrOriginSelect').addEventListener('change', (e) => renderQrCards(e.target.value));

  $('#runnerSelect')?.addEventListener('change', (e) => {
    runnerStudentId = e.target.value;
    runnerSig = '';
    applyRoleMode(activeRole === 'runner');
    if (S) { renderRunnerPhone(); renderRunners(); }
  });



  // 委托发单人手机操作
  $('#reqOrdersPanel').addEventListener('click', async (e) => {
    const tagsOf = (str) => String(str || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean);
    const relBtn = e.target.closest('[data-req-release]');
    if (relBtn) {
      const id = relBtn.dataset.reqRelease;
      const o=S.orders.find(x=>x.id===id);
      if(!o?.deliveryProof)return toast('请先等待送达凭证。',true);
      if(!await confirmAction('我已收到，确认放款？',o.title+' · '+o.deliveryProof.note+'。确认后，'+fmt(o.amountCents)+' 虚拟积分将转给'+sName(o.runnerId)+'，本单结清。','确认放款'))return;
      const k = releaseKeys.get(id) || `rel-${id}-${NONCE}`;
      releaseKeys.set(id, k);
      relBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/release`, { actorId: reqStudentId, idempotencyKey: k }, `requester:${reqStudentId}`,o.caseVersion);
      relBtn.disabled = false;
      r.data.ok ? toast(r.data.replayed ? '已记账，未重复放款' : `放款成功：已向接单人放款 ${r.data.order.amount} 积分`) : toast(errText(r), true);
      await refresh();
      return;
    }
    const dspBtn = e.target.closest('[data-req-dispute]');
    if (dspBtn) {
      const id = dspBtn.dataset.reqDispute;
      const reason = $(`[data-req-dreason="${id}"]`)?.value || '';
      const evTags = tagsOf($(`[data-req-dtags="${id}"]`)?.value);
      dspBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/dispute`, { actorId: reqStudentId, reason, evidenceTags: evTags, idempotencyKey: key('dsp') }, `requester:${reqStudentId}`);
      dspBtn.disabled = false;
      r.data.ok ? toast('已发起争议，托管积分已锁定') : toast(errText(r), true);
      await refresh();
      return;
    }
    const evBtn = e.target.closest('[data-req-evidence]');
    if (evBtn) {
      const id = evBtn.dataset.reqEvidence;
      const reason = $(`[data-req-ereason="${id}"]`)?.value || '';
      const evTags = tagsOf($(`[data-req-etags="${id}"]`)?.value);
      evBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/evidence`, { actorId: reqStudentId, reason, evidenceTags: evTags, idempotencyKey: key('ev') }, `requester:${reqStudentId}`);
      evBtn.disabled = false;
      r.data.ok ? toast('补充材料已写入时间轴') : toast(errText(r), true);
      await refresh();
    }
  });

  // 委托接单人手机操作
  const handleRunnerClick = async (e) => {
    const tagsOf = (str) => String(str || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean);
    const accBtn = e.target.closest('[data-run-accept]');
    if (accBtn) {
      const id = accBtn.dataset.runAccept;
      accBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/accept`, { runnerId: runnerStudentId, idempotencyKey: key('acc') }, `runner:${runnerStudentId}`);
      accBtn.disabled = false;
      r.data.ok ? toast(`接单成功：${sName(runnerStudentId)} 接下 ${id}`) : toast(errText(r), true);
      if (r.data.ok) selectedId = id;
      await refresh();
      return;
    }
    const dlvBtn = e.target.closest('[data-run-deliver]');
    if (dlvBtn) {
      const id = dlvBtn.dataset.runDeliver;
      const note = $(`[data-run-pnote="${id}"]`)?.value || '';
      if(!note.trim())return toast('请填写实际交接情况。',true);
      dlvBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/deliver`, { actorId: runnerStudentId, note, idempotencyKey: key('dlv') }, `runner:${runnerStudentId}`);
      dlvBtn.disabled = false;
      r.data.ok ? toast(`送达凭证已提交并同步至发单人`) : toast(errText(r), true);
      await refresh();
      return;
    }
    const dspBtn = e.target.closest('[data-run-dispute]');
    if (dspBtn) {
      const id = dspBtn.dataset.runDispute;
      const reason = $(`[data-run-dreason="${id}"]`)?.value || '';
      const evTags = tagsOf($(`[data-run-dtags="${id}"]`)?.value);
      dspBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/dispute`, { actorId: runnerStudentId, reason, evidenceTags: evTags, idempotencyKey: key('dsp') }, `runner:${runnerStudentId}`);
      dspBtn.disabled = false;
      r.data.ok ? toast('已发起争议，托管积分已锁定') : toast(errText(r), true);
      await refresh();
      return;
    }
    const evBtn = e.target.closest('[data-run-evidence]');
    if (evBtn) {
      const id = evBtn.dataset.runEvidence;
      const reason = $(`[data-run-ereason="${id}"]`)?.value || '';
      const evTags = tagsOf($(`[data-run-etags="${id}"]`)?.value);
      evBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/evidence`, { actorId: runnerStudentId, reason, evidenceTags: evTags, idempotencyKey: key('ev') }, `runner:${runnerStudentId}`);
      evBtn.disabled = false;
      r.data.ok ? toast('接单人补充材料已写入时间轴') : toast(errText(r), true);
      await refresh();
    }
  };
  $('#runnerHall').addEventListener('click', handleRunnerClick);
  $('#runnerTasks').addEventListener('click', handleRunnerClick);

  $('#aiJudge').onclick = () => requestJudgment(false);
  $('#aiAdopt').onclick = () => requestJudgment(true);
  $('#reportBox').addEventListener('toggle', () => { if (S) renderReport(); });
  $('#reportDate').addEventListener('change', pickReport);
  $('#today').addEventListener('click', () => { $('#reportDate').value = S.today; pickReport(); });
  for (const id of ['#statusFilter', '#studentFilter', '#search']) $(id).addEventListener('input', () => { if (S) renderOrders(); });
  $('#clearFilters').addEventListener('click', () => {
    $('#search').value = $('#studentFilter').value = $('#statusFilter').value = '';
    if (S) renderOrders();
  });
  document.addEventListener('click', e => {
    const id = e.target.closest('[data-order]')?.dataset.order || e.target.closest('tr[data-id]')?.dataset.id;
    if (!id) return;
    select(id);
    if (activeRole === 'dual' || activeRole === 'arb') $('#detailCard').scrollIntoView({ block: 'nearest' });
  });
  $('#crRequester').addEventListener('change', () => {
    reqStudentId = $('#crRequester').value || 'S01';
    reqSig = '';
    applyRoleMode(activeRole === 'requester');
    renderQuota();
    renderRequesterPhone();
  });
  $('#crTitle').saigAnswer=text=>draftOffer(text);
  $('#createForm').addEventListener('input', () => {
    draftOffer();
    const msg=$('#crMsg');
    delete msg.dataset.order;
    msg.textContent='';
  });
  $('#createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#crMsg');
    if (e.currentTarget.dataset.pending) return;
    const conflict=validateOffer(offerFromTitle($('#crTitle').value),Math.round(Number($('#crAmount').value)*100));
    if(conflict){draftOffer();$('#crAmount').focus();return;}
    e.currentTarget.dataset.pending = '1';
    const draft={automatic:$('#autoOffer').checked,requesterId:$('#crRequester').value,amount:$('#crAmount').value.trim(),title:$('#crTitle').value.trim()};
    const storage='escrow-post:'+location.pathname+draft.requesterId;
    const previous=JSON.parse(sessionStorage.getItem(storage)||'null');
    const stamp=JSON.stringify(draft);
    const idempotencyKey=previous?.stamp===stamp?previous.id:key('cr');
    sessionStorage.setItem(storage,JSON.stringify({stamp,id:idempotencyKey}));
    const r = await api('POST','./api/orders',{...draft,idempotencyKey},'requester:'+draft.requesterId);
    // HTTP 成功也可能只收到半截回执。没有订单号时保留原键和表单，重试仍指向同一笔冻结。
    const confirmed=r.status>=200 && r.status<300 && r.data?.ok===true && r.data.order?.id;
    if(confirmed || (r.status>=400 && r.status<500 && r.data?.error))sessionStorage.removeItem(storage);
    delete $('#createForm').dataset.pending;
    if (confirmed) {
      if(!handheld())$('#clearFilters').click();
      $('#crTitle').value='';$('#crAmount').value='';draftOffer();
      msg.className = 'msg ok';
      msg.dataset.order=r.data.order.id;
      msg.textContent = `下单成功 ${r.data.order.id}：已冻结 ${r.data.order.amount} 积分至托管账户，等待接单。`;
      select(r.data.order.id);
    } else {
      delete msg.dataset.order;
      if(!r.data?.error || !r.status || r.status>=500){
        msg.className = 'msg err';
        msg.textContent = '未收到完整回执，请先查看「我的求助」。按原内容重试不会重复冻结积分。';
        await refresh();
        return;
      }
      const d = r.data.error?.details;
      msg.className = 'msg err';
      msg.textContent = `${errText(r)}${d?.dailyRemaining ? `\n当前单笔上限 ${d.singleLimit} ｜ 今日已用 ${d.dailyUsed} ｜ 今日剩余额度 ${d.dailyRemaining} ｜ 本次最多可下 ${d.maxAllowedNow}` : ''}`;
    }
    await refresh();
  });
  document.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
    
    const quota=student($('#crRequester').value || reqStudentId)?.maxAllowedNow;
    $('#crAmount').value=Number.isInteger(quota)?(quota/100).toFixed(2):S.config.singleLimit;
    $('#crAmount').dispatchEvent(new Event('input',{bubbles:true}));$('#crAmount').focus();
  }));
  $('#configForm').addEventListener('input', e => { e.currentTarget.dataset.edited = '1'; });
  $('#configForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = await api('POST', './api/config', { operator: $('#cfgOperator').value, singleLimit: $('#cfgSingle').value.trim(), dailyLimit: $('#cfgDaily').value.trim(), timeoutSeconds: Number($('#cfgTimeout').value) }, 'arb');
    const msg = $('#cfgMsg');
    msg.className = `msg ${r.data.ok ? 'ok' : 'err'}`;
    msg.textContent = r.data.ok ? `已生效：单笔 ${r.data.config.singleLimit} ｜ 每日 ${r.data.config.dailyLimit} ｜ 超时 ${r.data.config.timeoutSeconds} 秒` : errText(r);
    cfgFilled = false;
    await refresh();
  });
  $('#cfgReset').addEventListener('click', async () => {
    const r = await api('POST', './api/config/reset', { operator: $('#cfgOperator').value }, 'arb');
    const msg = $('#cfgMsg');
    msg.className = `msg ${r.data.ok ? 'ok' : 'err'}`;
    msg.textContent = r.data.ok ? `已恢复默认：单笔 ${r.data.config.singleLimit} ｜ 每日 ${r.data.config.dailyLimit} ｜ 超时 ${r.data.config.timeoutSeconds} 秒` : errText(r);
    cfgFilled = false;
    await refresh();
  });
  $('#ledgerFilter').addEventListener('change', renderLedger);
}

async function start(){
  try{seat=await relay.enter()}catch(e){return relay.locked(e.message)}
  if(seat.role!=='desk'){
    activeRole=seat.role;
    if(activeRole==='requester')reqStudentId=seat.target;
    if(activeRole==='runner')runnerStudentId=seat.target;
    $('#qrBtn').hidden=$('#rolePills').hidden=true;
    document.body.classList.add('paired');
  }
  applyRoleMode(false);bind();
  if(!handheld())await loadDiagram();
  const hashSel=location.hash.match(/^#order=([A-Za-z0-9-]+)$/);
  if(hashSel)selectedId=hashSel[1];
  await refresh();
  if(!S)return;
  connectSse();
  setInterval(tickCountdowns,1000);
  setInterval(updateHoldTime,250);
  setInterval(()=>{if(!document.hidden && Date.now()-lastSyncAt>4000)refresh()},3000);
}
await start();

function renderJudgment(o, result = o?.aiJudgment) {
  const canSettle = o?.status === 'DISPUTED' && !!result;
  $('#aiJudge').disabled = !o || o.final;
  $('#aiJudge').hidden = !!o?.final;
  $('#aiActions').hidden = !canSettle;
  $('#aiAdopt').disabled = !canSettle || result.needs_human_review;
  const box = $('#aiResult');
  if (!result) {
    box.textContent = !o ? '选中担保单，核对履约材料与冻结积分。' : o.final ? '本单已终局，结算明细见下方。' :
      o.status === 'DISPUTED' ? '核对双方陈述、证据标签和争议历史。可先生成建议，最终分配由仲裁员签署。' :
      '可检查订单状态。履约发生争议时，请在各自手机端发起争议并提交材料。';
    return;
  }
  const s = result.recommended_split;
  const rules = Object.entries(result.checks||{});
  const found = rules.filter(([,ok])=>ok).length;
  const pending = rules.filter(([,ok])=>!ok).map(([label])=>label);
  const source = result.model_source === 'local-reasoning-engine'?'按材料核验':'AI 建议 · 已核对结算条件';
  const state = o.arbitration?.overrides ? '人工已覆写 · 原建议' : result.auto_executed ? '已记账结算' :
    result.needs_human_review ? '需人工复核' : '待采纳';
  box.innerHTML = `
    <div class="row ai-verdict"><strong>${esc(result.verdict_label)}</strong>
      <span class="tag${result.needs_human_review ? ' tag-amber' : ''}">${state}</span>
      <span class="ai-conf-tag">${source}</span></div>
    ${rules.length?`<p><meter min="0" max="${rules.length}" value="${found}" aria-label="结算条件已满足"></meter> 结算条件 ${found}/${rules.length}${pending.length?' · 需核对 '+esc(pending.join('、')):''}</p>`:''}
    <div class="ai-split">${[['接单人', s.helper_cents], ['退回发起人', s.requester_cents], ['继续冻结', s.held_cents]]
      .map(([label, cents]) => `<div>${label}<b>${fmt(cents)}</b>积分</div>`).join('')}</div>
    <p>${esc(readable(result.reasoning))}</p>
    <ul>${result.evidence.map(e => `<li>${esc(readable(e))}</li>`).join('')}</ul>
    <p class="ai-risk${result.risk_flags.length ? '' : ' ok'}">风险标记 · ${esc(readable(result.risk_flags.join('、') || '无'))}</p>
    <p>${o.arbitration?.overrides ? '覆写依据 · ' + esc(o.arbitration.opinion) : esc(readable(result.suggested_action))}</p>
    `;
}

async function requestJudgment(adopt) {
  const order = S?.orders.find(x => x.id === selectedId);
  if (!order || order.final || (adopt && !order.aiJudgment)) return;
  if(adopt){
    const j=order.aiJudgment;
    const d=({REFUND_REQUESTER:'REFUND',RELEASE_TO_HELPER:'RELEASE',PARTIAL_SPLIT:'AMOUNT'})[j.decision];
    if(!d||j.needs_human_review||!$('#arbPanel'))return;
    const input=document.querySelector(`input[name="arbDecision"][value="${d}"]`);
    if(d==='AMOUNT')$('#arbAmount').value=fmt(j.recommended_split.helper_cents);
    input.checked=true;input.dispatchEvent(new Event('change'));$('#arbOpinion').focus();
    return;
  }
  $('#aiJudge').disabled = $('#aiAdopt').disabled = true;
  $('#aiResult').textContent = '正在核对履约材料、争议历史与风控规则…';
  const r = await api('POST', './api/ai/judge', {
    orderId: order.id, auto_execute: false,
  }, 'arb');
  await refresh();
  if (selectedId !== order.id) return;
  const current = S.orders.find(x => x.id === selectedId);
  if (!r.data.ok) {
    renderJudgment(current);
    $('#aiResult').prepend(Object.assign(document.createElement('p'), { className: 'msg err', textContent: errText(r) }));
  } else if (current && !current.final && !current.dispute) {
    renderJudgment(current, r.data);
  } else {
    renderJudgment(current);

  }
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
