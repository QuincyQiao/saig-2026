// 豚豚互助 · 互助单担保结算（沙盒）双机协同前端 —— 纯本地，无任何外部依赖与外部请求
// 仅虚拟校园互助积分沙盒 · 不接真实支付

const $ = (sel) => document.querySelector(sel);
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
let activeRole = ['requester', 'runner', 'arb'].includes(initRole) ? initRole : 'dual';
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
function ledgerName(value) {return String(value ?? '').replace('蒋豆包(S20)', '蒋同学(S20)').replace('MINT_ISSUER','发行账户').replace('ESCROW_POOL','托管账户');}
function displayName(a) { return a?.id==='S20' && a?.name==='蒋豆包' ? '蒋同学' : a?.name; }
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
async function api(method, path, body, roleHeader) {
  const token = $('#token')?.value.trim() || '';
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['X-Demo-Role'] = roleHeader || defaultRoleHeader();
  const res = await fetch(path, {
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
  return r.data?.error?.message || `请求失败（HTTP ${r.status}）`;
}
function student(id) {
  return S?.accounts.find((a) => a.id === id);
}
function sName(id) {
  const a = student(id);
  return a ? `${displayName(a)}(${a.id})` : id || '—';
}

// ───────── 角色切换与身份同步 ─────────
function applyRoleMode(pushUrl = false) {
  document.body.dataset.role = activeRole;
  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.roleSwitch === activeRole);
  });
  const chip = $('#roleIdentityChip');
  if (chip) {
    chip.textContent = activeRole === 'dual'
      ? `双机协同 · 左发单 ${reqStudentId} / 右跑腿 ${runnerStudentId}`
      : activeRole === 'requester'
        ? `真机发单端 · 当前身份 ${reqStudentId}（隔离）`
        : activeRole === 'runner'
          ? `真机跑腿端 · 当前身份 ${runnerStudentId}（绝不可放款）`
          : '平台仲裁与风控台 · X-Demo-Role: arb';
  }
  const reqBadge = $('#reqHeaderBadge');
  if (reqBadge) reqBadge.textContent = reqStudentId;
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
  renderRecon();
  renderConfig();
  renderRequesters();
  renderRunners();
  renderQuota();
  renderRequesterPhone();
  renderRunnerPhone();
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
    metric('发行总积分', t.totalIssued), metric('∑可用', t.sumAvailable), metric('∑冻结', t.sumFrozen, 'm-amber'),
    metric('托管余额', t.escrowBalance, 'm-amber'), metric('未终局单', `${t.openOrders} 笔`), metric('流水', `${t.ledgerRows} 行`),
    metric('校验于', time(rec.checkedAt), 'm-time'),
  ].join('');
  $('#reconChecks').innerHTML = rec.checks.map((c) => `
    <div class="check ${c.ok ? 'ok' : 'bad'}" title="${esc(c.formula)}">
      <div class="cid">${icon(c.ok ? 'check' : 'x')}${esc(c.id)} · ${c.ok ? '通过' : '不平'}</div>
      <div class="cname">${esc(c.name)}</div>
      <div class="formula">${esc(c.formula)}</div>
      <div class="vals">${esc(c.leftText)} vs ${esc(c.rightText)}</div>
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
  $('#reportBody').innerHTML = `<p class="report-line ${r.ok ? '' : 'bad'}">
    <strong>${r.ok ? '核验通过' : '核验异常'} · 差额 ${fmt(t.difference)} · 异常订单 ${r.mismatches} 笔</strong>　截至 ${time(r.asOf)}（北京）<br>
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
    sel.innerHTML = list.map((a) => `<option value="${a.id}">${esc(displayName(a))}(${a.id}) · 可用 ${fmt(a.available)}</option>`).join('');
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
    sel.innerHTML = list.map((a) => `<option value="${a.id}">${esc(displayName(a))}(${a.id})</option>`).join('');
    sel.dataset.sig = sig;
  }
  sel.value = runnerStudentId;
  sel.disabled = activeRole === 'runner';
}

function renderQuota() {
  const a = student($('#crRequester').value || reqStudentId);
  if (!a) return;
  reqStudentId = a.id;
  const reqBadge = $('#reqHeaderBadge');
  if (reqBadge) reqBadge.textContent = a.id;
  const used = Math.min(100, Math.max(0, (a.dailyUsedToday / (S.config.dailyLimitCents || 1)) * 100));
  $('#crQuota').innerHTML = `
    <div class="q-grid">
      <span><i>单笔上限</i><b>${esc(S.config.singleLimit)}</b></span>
      <span><i>今日已用</i><b>${fmt(a.dailyUsedToday)}<em> / ${esc(S.config.dailyLimit)}</em></b></span>
      <span><i>今日剩余</i><b>${fmt(a.dailyRemaining)}</b></span>
      <span class="q-max"><i>本次最多可下</i><b>${fmt(a.maxAllowedNow)}</b></span>
    </div>
    <div class="q-bar" aria-hidden="true"><span style="transform:scaleX(${(used / 100).toFixed(4)})"></span></div>`;
  $('#reqWalletSummary').innerHTML = `
    <div class="ws-cell"><span class="ws-k">当前身份</span><span class="ws-v">${esc(displayName(a))} ${esc(a.id)}</span></div>
    <div class="ws-cell"><span class="ws-k">可用积分</span><span class="ws-v green">${fmt(a.available)}</span></div>
    <div class="ws-cell"><span class="ws-k">托管冻结</span><span class="ws-v amber">${fmt(a.frozen)}</span></div>`;
}

// ───────── 左手机：发单人订单与放款（只看本人订单，无接单/仲裁） ─────────
function renderRequesterPhone() {
  const mine = S.orders.filter((o) => o.requesterId === reqStudentId);
  $('#reqOrderCount').textContent = `${mine.length} 笔`;
  const sig = JSON.stringify([activeRole, reqStudentId, selectedId, mine]);
  if (sig === reqSig) return;
  reqSig = sig;
  const box = $('#reqOrdersPanel');
  if (!mine.length) {
    box.innerHTML = `<div class="empty-state"><p class="muted">${esc(sName(reqStudentId))} 暂无发出的互助单。可在上方填写跑腿费下单冻结。</p></div>`;
    return;
  }
  box.innerHTML = mine.slice(0, 10).map((o) => {
    const proof = o.deliveryProof
      ? `<div class="po-proof"><b>${icon('check')} 跑腿已提交送达凭证</b><br>${esc(o.deliveryProof.note)}<br><small>${esc(time(o.deliveryProof.at))}</small></div>`
      : o.status === 'IN_PROGRESS'
        ? '<div class="po-proof wait">跑腿人履约中 · 尚未上传送达凭证</div>'
        : '';
    let actions = '';
    if (o.status === 'IN_PROGRESS') {
      actions = `
        <div class="po-actions">
          <button type="button" class="btn ok" data-req-release="${esc(o.id)}">${icon('check')}确认收到并放款</button>
          <button type="button" class="btn warn" data-req-replay="${esc(o.id)}">${icon('bolt')}连点防重放</button>
        </div>
        <details class="po-dispute-box"><summary>遇到问题？发起争议（资金锁定）</summary>
          <div class="po-subform">
            <input type="text" data-req-dreason="${esc(o.id)}" maxlength="200" value="未按约定送达（发单端示例）" placeholder="填写争议理由">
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
          <span>跑腿人：${esc(o.runnerId ? sName(o.runnerId) : '待抢单')}</span>
          ${o.status === 'FROZEN_WAITING' ? `<span>剩余 <b class="countdown" data-cd="${esc(o.id)}">${remainingText(o)}</b></span>` : ''}
          ${o.final ? `<span>放款 ${fmt(o.settlement.releasedCents)} / 退回 ${fmt(o.settlement.refundedCents)}</span>` : ''}
        </div>
        ${proof}
        ${actions}
      </article>`;
  }).join('');
}

// ───────── 右手机：跑腿人端（抢单、送达凭证、争议、越权 403 测试） ─────────
function renderRunnerPhone() {
  const me = student(runnerStudentId);
  const hall = S.orders.filter((o) => o.status === 'FROZEN_WAITING' && o.requesterId !== runnerStudentId);
  const tasks = S.orders.filter((o) => o.runnerId === runnerStudentId);
  const inProgCount = tasks.filter((o) => o.status === 'IN_PROGRESS').length;
  const earnedCents = tasks.reduce((sum, o) => sum + (o.settlement?.releasedCents || 0), 0);
  if (me) {
    $('#runnerWalletSummary').innerHTML = `
      <div class="ws-cell"><span class="ws-k">当前跑腿人</span><span class="ws-v">${esc(displayName(me))} ${esc(me.id)}</span></div>
      <div class="ws-cell"><span class="ws-k">可用积分</span><span class="ws-v green">${fmt(me.available)}</span></div>
      <div class="ws-cell"><span class="ws-k">履约中 / 已赚</span><span class="ws-v amber">${inProgCount} 单 / ${fmt(earnedCents)}</span></div>`;
  }
  $('#hallCount').textContent = `${hall.length} 待接`;
  $('#runnerTaskCount').textContent = `${tasks.length} 笔`;
  const roleGuards = S.guardLog.filter((g) => g.type === 'ROLE_GUARD').slice(0, 4);
  $('#runnerGuardFeed').innerHTML = roleGuards.map((g) => `
    <div class="mini-guard-item"><b>[${esc(g.code)}]</b> ${esc(g.message)}</div>`).join('');

  const sig = JSON.stringify([activeRole, runnerStudentId, selectedId, hall, tasks]);
  if (sig === runnerSig) return;
  runnerSig = sig;

  if (!hall.length) {
    $('#runnerHall').innerHTML = '<div class="empty-state"><p class="muted">抢单大厅暂无待接互助单。发单人下单冻结后，此处会实时出现可抢订单。</p></div>';
  } else {
    $('#runnerHall').innerHTML = hall.slice(0, 8).map((o) => `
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
          <button type="button" class="btn primary" data-run-accept="${esc(o.id)}">立即抢单接单</button>
        </div>
      </article>`).join('');
  }

  if (!tasks.length) {
    $('#runnerTasks').innerHTML = '<div class="empty-state"><p class="muted">当前暂无我接下的跑腿单。抢单后可在此提交送达凭证或发起争议。</p></div>';
  } else {
    $('#runnerTasks').innerHTML = tasks.slice(0, 8).map((o) => {
      const proof = o.deliveryProof
        ? `<div class="po-proof"><b>${icon('check')} 已提交送达凭证</b><br>${esc(o.deliveryProof.note)}<br><small>${esc(time(o.deliveryProof.at))}</small></div>`
        : '';
      let actions = '';
      if (o.status === 'IN_PROGRESS') {
        actions = `
          <div class="po-subform">
            <input type="text" data-run-pnote="${esc(o.id)}" maxlength="200" value="${esc(o.deliveryProof?.note || '已送达宿舍楼下外卖柜，请发起人核验确认')}" placeholder="输入送达位置或交接备注">
            <div class="po-actions">
              <button type="button" class="btn ok" data-run-deliver="${esc(o.id)}">${o.deliveryProof ? '更新送达凭证' : '提交送达凭证'}</button>
              <button type="button" class="btn danger" data-run-forbid="${esc(o.id)}">越权放款测试(403)</button>
            </div>
          </div>
          <details class="po-dispute-box"><summary>遇到争议？发起争议</summary>
            <div class="po-subform">
              <input type="text" data-run-dreason="${esc(o.id)}" maxlength="200" value="对方要求加带额外物品（跑腿端示例）" placeholder="填写争议理由">
              <input type="text" data-run-dtags="${esc(o.id)}" placeholder="证据标签，如：送达凭证，现场沟通">
              <button type="button" class="btn danger" data-run-dispute="${esc(o.id)}">提交争议并锁定</button>
            </div>
          </details>`;
      } else if (o.status === 'DISPUTED') {
        actions = `
          <div class="po-subform">
            <input type="text" data-run-ereason="${esc(o.id)}" maxlength="500" placeholder="跑腿人补充证据说明">
            <input type="text" data-run-etags="${esc(o.id)}" placeholder="证据标签，逗号分隔">
            <button type="button" class="btn" data-run-evidence="${esc(o.id)}">作为跑腿人追加证据</button>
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
    $('#orderRows').innerHTML = '<tr><td colspan="7" class="empty">暂无担保单，可在左侧发单人手机下单或点「一键剧本演示」</td></tr>';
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
  // 原始流程图与状态字段保留给导出，页面用业务说明。
  const notes = {CREATED:'核对订单',FROZEN_WAITING:'积分已冻结',IN_PROGRESS:'等待交付',TIMEOUT_REFUNDED:'积分原路退回',RELEASED:'已结算',DISPUTED:'暂停结算',ARBITRATED_REFUND:'退回发单人',ARBITRATED_RELEASE:'付给接单人',ARBITRATED_SPLIT:'按比例结算'};
  $('#diagram').querySelectorAll('text').forEach(n=>{if(n.textContent.includes('ESCROW_POOL'))n.textContent=n.textContent.replaceAll('ESCROW_POOL','托管池')});
  $('#diagram').querySelectorAll('.sd-code').forEach(n=>{ if(notes[n.textContent])n.textContent=notes[n.textContent] });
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
    $('#actionPanel').innerHTML = `<div class="empty-state">${icon('scale')}<p class="muted">平台风控 · 快进超时 · AI 仲裁 · 人工终局</p></div>`;
    return;
  }
  const st = o.settlement;
  const rows = S.ledger.filter(r => r.orderId === o.id);
  const eventLabel = (h) => {
    if (h.event === 'DELIVERED_PROOF') return '跑腿人送达凭证';
    if (h.event) return '补充证据';
    return S.statusLabels[h.status];
  };
  const eventHtml = h => {
    const entries = !h.event && h.status === 'FROZEN_WAITING' ? rows.slice(0, 1)
      : (!h.event && S.finalStatuses.includes(h.status)) ? rows.slice(1) : [];
    const tags = h.evidenceTags || (!h.event && h.status === 'DISPUTED' ? o.dispute?.evidenceTags : []);
    return `<li class="tl-${h.event ? 'EVENT' : esc(h.status)}"><div class="tl-head"><b>${esc(eventLabel(h))}</b><span class="tl-by">${esc(sName(h.by))}</span></div>
      <span class="tl-time">${time(h.at)}</span>${h.note ? `<div class="tl-note">${esc(h.note)}</div>` : ''}
      ${(tags || []).length ? `<div class="chips">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
      ${entries.map(r => `<div class="posting"><b>${esc(r.txId)} · ${esc(r.actionLabel)} <span class="amt">${fmt(r.amountCents)}</span></b>
        <span class="pl"><i>贷方（转出）</i>${esc(ledgerName(r.creditName))}<em>${fmt(r.creditBefore)} → ${fmt(r.creditAfter)}</em></span>
        <span class="pl"><i>借方（转入）</i>${esc(ledgerName(r.debitName))}<em>${fmt(r.debitBefore)} → ${fmt(r.debitAfter)}</em></span>
        <span class="pl"><i>冻结</i>${esc(r.frozenAccount)}<em>${fmt(r.frozenBefore)} → ${fmt(r.frozenAfter)}</em></span></div>`).join('')}</li>`;
  };
  $('#orderDetail').innerHTML = `
    <div class="od-hero">
      <div><span class="od-id mono">${esc(o.id)}</span><span class="od-title">${esc(o.title)}</span></div>
      <div class="od-amt"><b>${fmt(o.amountCents)}</b><span>积分</span></div>
    </div>
    <dl>
      <dt>发起人</dt><dd>${esc(sName(o.requesterId))}</dd>
      <dt>跑腿人</dt><dd>${esc(o.runnerId ? sName(o.runnerId) : '—')}</dd>
      <dt>状态</dt><dd><span class="chip st-${o.status}">${esc(o.statusLabel)}</span> </dd>
      <dt>送达凭证</dt><dd>${o.deliveryProof ? `${esc(o.deliveryProof.note)}（${esc(time(o.deliveryProof.at))}）` : '尚未提交'}</dd>
      <dt>结算</dt><dd class="num-l">放款 ${fmt(st.releasedCents)} ｜ 退回 ${fmt(st.refundedCents)}</dd>
      ${o.dispute ? `<dt>争议</dt><dd>${esc(o.dispute.role)} ${esc(o.dispute.byName)}：${esc(o.dispute.reason)}</dd>` : ''}
      ${o.arbitration ? `<dt>仲裁</dt><dd>${esc(o.arbitration.arbitrator)} · ${esc(o.arbitration.basis)}<br>${esc(o.arbitration.opinion)}</dd>` : ''}
      <dt>交易号</dt><dd class="mono">${esc(o.txIds.join(', ') || '—')}</dd>
    </dl>
    <ul class="timeline">${o.history.map(eventHtml).join('')}</ul>`;
  if ($('#actionPanel').dataset.panelKey === o.id + o.status && o.status === 'DISPUTED') {
    $('#arbSubmit').textContent = o.aiJudgment ? '人工一键覆写并留痕' : '提交仲裁 · 终局结算';
    return;
  }
  $('#actionPanel').dataset.panelKey = o.id + o.status;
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
  return `<div class="split-bar" role="img" aria-label="跑腿人 ${pct(r)}，退回发起人 ${pct(100 - r)}">
      <span class="sb-run" style="flex-grow:${r.toFixed(2)}"></span><span class="sb-ref" style="flex-grow:${(100 - r).toFixed(2)}"></span></div>
    <div class="split-legend"><span><i class="lg-run"></i>跑腿人 <b>${fmt(runnerCents)}</b> · ${pct(r)}</span><span><i class="lg-ref"></i>退回发起人 <b>${fmt(total - runnerCents)}</b> · ${pct(100 - r)}</span></div>`;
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
        <div class="v-title"><span class="v-kicker">仲裁终局</span><strong class="v-label">${esc(o.statusLabel)} · ${esc(a.basis)}</strong></div>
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
          <p class="hint">跑腿人请在右侧「跑腿人手机」抢单大厅接单。如无人接单，平台可快进至超时。</p></div>
        <div class="block"><h3>超时退回（平台风控）</h3>
          <p class="hint">到期由服务器自动退回，演示可快进</p>
          <button class="btn warn" id="acTimeout">${icon('forward')}快进至超时（全额退回发起人）</button></div>`;
    case 'IN_PROGRESS':
      return `
        <div class="block"><h3>托管履约中（已冻结 ${fmt(o.amountCents)}）</h3>
          <p class="hint">· 跑腿人请在右侧手机提交「送达凭证」；<br>· 发单人核验后请在左侧手机「确认收到并放款」；<br>· 如发生纠纷，任一方可在各自手机端发起争议并锁定资金。</p>
          ${o.deliveryProof ? `<div class="po-proof"><b>${icon('check')} 已收跑腿送达凭证</b><br>${esc(o.deliveryProof.note)}</div>` : ''}
        </div>`;
    case 'DISPUTED':
      return `
        <div class="lock">${icon('lock')}<span>争议中 · 托管资金已锁定，自动放款被禁止<br><small>争议方：${esc(o.dispute?.role)} ${esc(o.dispute?.byName)}</small></span></div>
        <div class="block"><button class="btn" id="acTryRelease">尝试自动放款（演示：将被拦截）</button></div>
        <div class="block arb-panel" id="arbPanel"><h3>人工仲裁面板</h3>
          <label>仲裁员<input id="arbName" maxlength="40" value="值班仲裁员·演示"></label>
          <div class="radio-row">
            <label><input type="radio" name="arbDecision" value="REFUND" checked>全额退回发起人</label>
            <label><input type="radio" name="arbDecision" value="RELEASE">全额放款跑腿人</label>
            <label><input type="radio" name="arbDecision" value="SPLIT">按比例分账</label><label><input type="radio" name="arbDecision" value="AMOUNT">精确分账</label>
          </div>
          <label>跑腿人分得比例（%）<input id="arbPct" type="number" min="0.01" max="99.99" step="0.01" value="60"></label>
          <label>跑腿人分得积分<input id="arbAmount" inputmode="decimal" placeholder="精确到 0.01"></label>
          <div class="split-preview" id="arbPreview"></div>
          <label>裁决依据<textarea id="arbOpinion" rows="2" maxlength="500" placeholder="必填，请注明采信材料及分配理由"></textarea></label>
          <button class="btn primary" id="arbSubmit">${o.aiJudgment ? '人工一键覆写并留痕' : '提交仲裁 · 终局结算'}</button></div>`;
    default:
      return `
        ${o.arbitration ? `<div id="aiVerdict" class="verdict-slot">${verdictHtml(o)}</div>` : ''}
        <div class="block"><h3>已终局：${esc(o.statusLabel)}</h3>
          ${o.arbitration ? '' : splitBar(o.settlement.releasedCents, o.amountCents)}
          <p class="hint">终局单不可再迁移，可再次放款验证状态闸门</p>
          <button class="btn" id="acTryRelease">再次放款（演示：将被拦截）</button></div>`;
  }
}

function bindActions(o) {
  const on = (id, fn) => $(id)?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try { await fn(); } finally { btn.disabled = false; await refresh(); }
  });
  on('#acTimeout', async () => {
    const r = await api('POST', `./api/orders/${o.id}/timeout`, { idempotencyKey: key('to') }, 'arb');
    r.data.ok ? toast(`已快进超时：${fmt(o.amountCents)} 积分全额退回 ${o.requesterName}`) : toast(errText(r), true);
  });
  on('#acTryRelease', async () => {
    const r = await api('POST', `./api/orders/${o.id}/release`, { actorId: o.requesterId, idempotencyKey: key('rel-try') }, 'dual');
    r.data.ok ? toast('（异常）放款竟然成功了', true) : toast(`已拦截：${errText(r)}`);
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
    el.textContent = !valid ? '分账双方至少各得 0.01 积分' : `预览：跑腿人 ${fmt(runner)} ｜ 退回发起人 ${fmt(o.amountCents - runner)} ｜ 合计 ${fmt(o.amountCents)}`;
    $('#arbPct').disabled = d !== 'SPLIT';
  };
  document.querySelectorAll('input[name="arbDecision"]').forEach((x) => x.addEventListener('change', preview));
  $('#arbPct')?.addEventListener('input', preview);
  $('#arbAmount')?.addEventListener('input', preview);
  preview();
  on('#arbSubmit', async () => {
    const decision = document.querySelector('input[name="arbDecision"]:checked').value;
    const saved = S.orders.find(x => x.id === o.id)?.aiJudgment;
    const endpoint = saved ? './api/ai/judge/override' : `./api/orders/${o.id}/resolve`;
    const r = await api('POST', endpoint, {
      ...(saved && { orderId: o.id, judgment_id: saved.judgment_id }),
      decision: decision === 'AMOUNT' ? 'SPLIT' : decision,
      runnerAmount: decision === 'AMOUNT' ? $('#arbAmount').value.trim() : undefined,
      arbitrator: $('#arbName').value, opinion: $('#arbOpinion').value,
      runnerPercent: decision === 'SPLIT' ? Number($('#arbPct').value) : undefined, idempotencyKey: key('arb'),
    }, 'arb');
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
      <td class="mono" title="${esc(r.idempotencyKey)}">${r.idempotencyKey==='GENESIS'?'初始发行':esc((r.idempotencyKey || '—').slice(0, 22))}</td>
      <td>${esc(ledgerName(r.debitName))}</td><td class="num">${fmt(r.debitBefore)}→${fmt(r.debitAfter)}</td>
      <td>${esc(ledgerName(r.creditName))}</td><td class="num">${fmt(r.creditBefore)}→${fmt(r.creditAfter)}</td>
      <td class="num"><b>${fmt(r.amountCents)}</b></td>
      <td class="frz">${r.frozenAccount ? `<span class="mono">${esc(r.frozenAccount)}</span> <span class="tn">${fmt(r.frozenBefore)}→${fmt(r.frozenAfter)}</span>` : '—'}</td>
    </tr>`).join('');
}

function renderGuard() {
  const list = S.guardLog;
  $('#guardLog').innerHTML = list.length ? list.slice(0, 80).map((g) => `
    <li><span class="gtime">${time(g.time)}</span> <span class="gtype g-${g.type}">${esc(g.type)}</span>
      ${g.orderId ? `${orderLink(g.orderId)} ` : ''}${esc(g.message)}
      ${g.idempotencyKey ? `<div class="muted mono">key=${esc(g.idempotencyKey)}</div>` : ''}</li>`).join('')
    : '<li class="muted">暂无拦截。试试「一键模拟重复点击防重放」、下单 50.01 或跑腿人越权放款测试。</li>';
}

function renderAccounts() {
  const rows = S.accounts.map((a) => `
    <tr><td>${esc(displayName(a))} <span class="muted mono">${a.id}</span><br><span class="muted">${esc(a.dorm)}</span></td>
      <td class="num">${fmt(a.available)}</td><td class="num">${fmt(a.frozen)}</td>
      <td class="num">${fmt(a.dailyUsedToday)}</td><td class="num">${fmt(a.dailyRemaining)}</td>
      <td>${a.frozenOrders.map(x => orderLink(x.id, ' · ' + fmt(x.amountCents) + ' · ' + S.statusLabels[x.status])).join('') || '—'}</td></tr>`).join('');
  $('#accountRows').innerHTML = `
    <tr class="escrow"><td>${esc(S.escrow.name)}<br><span class="mono">托管账户</span></td><td class="num">${fmt(S.escrow.balance)}</td><td class="num">—</td><td colspan="3"></td></tr>
    ${rows}
    <tr class="mint"><td>${esc(S.mint.name)}<br><span class="mono">发行账户</span></td><td class="num">${fmt(S.mint.balance)}</td><td class="num">—</td><td colspan="3"></td></tr>`;
}

// ───────── 演示：重复点击防重放 ─────────
async function replayBurst(orderId, log, roleHeader = 'dual') {
  const o = S.orders.find((x) => x.id === orderId);
  const relKey = releaseKeys.get(orderId) || `rel-${orderId}-${NONCE}`;
  releaseKeys.set(orderId, relKey);
  if (!o?.runnerId) return log('请先核查接单状态', 'err');
  const runnerBefore = student(o.runnerId).available;
  log(`同一幂等键 ${relKey} 并发连点 5 次「确认放款」…`);
  const results = await Promise.all(Array.from({ length: 5 }, () => api('POST', `./api/orders/${orderId}/release`, { actorId: o.requesterId, idempotencyKey: relKey }, roleHeader)));
  const first = results.filter((r) => r.data.ok && !r.data.replayed).length;
  const replays = results.filter((r) => r.data.ok && r.data.replayed).length;
  log(`结果：真正放款 ${first} 次，幂等重放拦截 ${replays} 次`, first === 1 ? 'ok' : 'err');
  log('再换一个新幂等键重复放款（模拟绕过前端的恶意重放）…');
  const again = await api('POST', `./api/orders/${orderId}/release`, { actorId: o.requesterId, idempotencyKey: key('rel-new') }, roleHeader);
  log(again.data.ok ? '（异常）新键竟然放款成功' : `状态闸门拦截：${errText(again)}`, again.data.ok ? 'err' : 'ok');
  await refresh();
  const rows = S.ledger.filter((r) => r.orderId === orderId && r.action === 'RELEASE');
  const runnerAfter = student(o.runnerId).available;
  log(`核对：该单 RELEASE 流水 ${rows.length} 行；跑腿人余额 ${fmt(runnerBefore)} → ${fmt(runnerAfter)}（+${fmt(runnerAfter - runnerBefore)}，应为 +${fmt(o.amountCents)}）`, rows.length === 1 && runnerAfter - runnerBefore === o.amountCents ? 'ok' : 'err');
}

async function replayDemo() {
  clearLog();
  scriptLog('一键模拟重复点击防重放', 'head');
  await refresh();
  const req = pickStudent(600);
  const runner = pickStudent(0, [req.id]);
  const c = await api('POST', './api/orders', { requesterId: req.id, amount: '6.00', title: '帮取快递（防重放演示）', idempotencyKey: key('cr') }, 'dual');
  if (!c.data.ok) return scriptLog(errText(c), 'err');
  const accepted = await api('POST', `./api/orders/${c.data.order.id}/accept`, { runnerId: runner.id, idempotencyKey: key('acc') }, 'dual');
  if (!accepted.data.ok) return scriptLog(errText(accepted), 'err');
  await refresh();
  const o = S.orders.find((x) => x.id === c.data.order.id);
  scriptLog(`已准备演示单 ${o.id}：${o.requesterName} → ${o.runnerName}，${fmt(o.amountCents)} 积分`);
  select(o.id);
  await replayBurst(o.id, scriptLog, 'dual');
  scriptLog(`对账：${S.reconciliation.ok ? '全部守恒，差额 0.00' : '异常！'}`, S.reconciliation.ok ? 'ok' : 'err');
}

// ───────── 演示：一键剧本 ─────────
function clearLog() { $('#scriptLog').innerHTML = ''; }
function scriptLog(text, cls = '') {
  const li = document.createElement('li');
  li.textContent = text;
  if (cls) li.className = cls;
  $('#scriptLog').appendChild(li);
  li.scrollIntoView({ block: 'nearest' });
}
function pickStudent(minAvailable, exclude = []) {
  const list = S.accounts.filter((a) => !exclude.includes(a.id) && a.available >= minAvailable && a.dailyRemaining >= 2000);
  return list.sort((a, b) => b.dailyRemaining - a.dailyRemaining || b.available - a.available)[0] || S.accounts.find((a) => !exclude.includes(a.id));
}
async function must(r, label) {
  if (!r.data.ok) throw new Error(`${label}失败：${errText(r)}`);
  await refresh();
  return r.data;
}

async function runScript() {
  clearLog();
  const pause = () => sleep(600);
  try {
    await refresh();
    scriptLog('A. 正常流：冻结 → 接单 → 送达凭证 → 确认放款', 'head');
    let req = pickStudent(2000);
    let run = pickStudent(0, [req.id]);
    let d = await must(await api('POST', './api/orders', { requesterId: req.id, amount: '12.50', title: '帮带二食堂热干面', idempotencyKey: key('cr') }, 'dual'), '下单');
    let id = d.order.id; select(id);
    scriptLog(`${req.name} 下单 ${id}，冻结 12.50 → 托管账户，等待接单`, 'ok'); await pause();
    await must(await api('POST', `./api/orders/${id}/accept`, { runnerId: run.id, idempotencyKey: key('acc') }, 'dual'), '接单');
    scriptLog(`${run.name} 接单（IN_PROGRESS）`, 'ok'); await pause();
    await must(await api('POST', `./api/orders/${id}/deliver`, { actorId: run.id, note: '已送达南二舍楼下外卖架', idempotencyKey: key('dlv') }, 'dual'), '提交送达凭证');
    scriptLog(`${run.name} 提交送达凭证（DELIVERED_PROOF）`, 'ok'); await pause();
    await must(await api('POST', `./api/orders/${id}/release`, { actorId: req.id, idempotencyKey: `rel-${id}-${NONCE}` }, 'dual'), '放款');
    releaseKeys.set(id, `rel-${id}-${NONCE}`);
    scriptLog(`${req.name} 确认收到 → 12.50 放款给 ${run.name}（RELEASED）`, 'ok'); await pause();

    scriptLog('B. 幂等防重放 + 越权放款拦截', 'head');
    req = pickStudent(2000, [req.id, run.id]);
    run = pickStudent(0, [req.id]);
    d = await must(await api('POST', './api/orders', { requesterId: req.id, amount: '6.00', title: '帮取快递', idempotencyKey: key('cr') }, 'dual'), '下单');
    id = d.order.id; select(id);
    await must(await api('POST', `./api/orders/${id}/accept`, { runnerId: run.id, idempotencyKey: key('acc') }, 'dual'), '接单');
    const forbid = await api('POST', `./api/orders/${id}/release`, { actorId: req.id, idempotencyKey: key('forbid') }, `runner:${run.id}`);
    scriptLog(forbid.status === 403 ? `越权放款拦截（403）：${errText(forbid)}` : '（异常）越权未拦截', forbid.status === 403 ? 'ok' : 'err');
    await replayBurst(id, scriptLog, 'dual'); await pause();

    scriptLog('C. 超时退回：无人接单 → 快进至超时', 'head');
    req = pickStudent(2000, [req.id, run.id]);
    const before = student(req.id).available;
    d = await must(await api('POST', './api/orders', { requesterId: req.id, amount: '9.90', title: '帮占图书馆座位', idempotencyKey: key('cr') }, 'dual'), '下单');
    id = d.order.id; select(id);
    scriptLog(`${req.name} 下单 ${id} 冻结 9.90，可用 ${fmt(before)} → ${fmt(student(req.id).available)}；倒计时 ${S.config.timeoutSeconds} 秒`); await pause();
    await must(await api('POST', `./api/orders/${id}/timeout`, { idempotencyKey: key('to') }, 'dual'), '快进超时');
    scriptLog(`快进至超时 → TIMEOUT_REFUNDED，可用余额恢复为 ${fmt(student(req.id).available)}`, student(req.id).available === before ? 'ok' : 'err'); await pause();

    scriptLog('D. 争议锁定 → AI 分账与人工复核', 'head');
    req = pickStudent(3000, [req.id]);
    run = pickStudent(0, [req.id]);
    d = await must(await api('POST', './api/orders', { requesterId: req.id, amount: '20.00', title: '帮买奶茶两杯', idempotencyKey: key('cr') }, 'dual'), '下单');
    id = d.order.id; select(id);
    await must(await api('POST', `./api/orders/${id}/accept`, { runnerId: run.id, idempotencyKey: key('acc') }, 'dual'), '接单');
    await must(await api('POST', `./api/orders/${id}/dispute`, { actorId: run.id, reason: '部分完成，履约60%（虚拟示例）', evidenceTags: ['交接记录'], idempotencyKey: key('dsp') }, 'dual'), '发起争议');
    scriptLog(`${run.name}（跑腿人）发起争议 → DISPUTED，资金锁定`, 'ok'); await pause();
    const locked = await api('POST', `./api/orders/${id}/release`, { actorId: req.id, idempotencyKey: key('rel') }, 'dual');
    scriptLog(locked.data.ok ? '（异常）争议中竟可放款' : `尝试自动放款被拦截：${errText(locked)}`, locked.data.ok ? 'err' : 'ok'); await refresh(); await pause();
    const advice = await must(await api('POST', './api/ai/judge', { orderId: id }, 'dual'), 'AI 仲裁');
    scriptLog(`${advice.verdict_label} · 置信度 ${Math.round(advice.confidence * 100)}%`); await pause();
    d = await must(await api('POST', './api/ai/judge/override', { orderId: id, judgment_id: advice.judgment_id,
      decision: 'SPLIT', runnerPercent: 60, arbitrator: '值班仲裁员·演示', reason: '复核交接记录，按实际履约比例 60% 分账', idempotencyKey: key('arb') }, 'dual'), '人工复核');
    scriptLog(`仲裁终局 ARBITRATED_SPLIT：跑腿人 ${fmt(d.order.settlement.releasedCents)} / 退回 ${fmt(d.order.settlement.refundedCents)}`, 'ok'); await pause();

    scriptLog('E. 单笔上限与每日累计上限', 'head');
    const over = (S.config.singleLimitCents + 1);
    const r1 = await api('POST', './api/orders', { requesterId: req.id, amount: fmt(over), title: '超单笔上限测试', idempotencyKey: key('cr') }, 'dual');
    scriptLog(r1.data.ok ? '（异常）超单笔上限竟下单成功' : `下单 ${fmt(over)} → ${r1.data.error.code}：${errText(r1)}`, r1.data.ok ? 'err' : 'ok'); await refresh(); await pause();
    const heavy = pickStudent(S.config.dailyLimitCents, [req.id, run.id]);
    const made = [];
    let rem = student(heavy.id).dailyRemaining;
    if (Math.ceil(rem / S.config.singleLimitCents) > 20 || rem > heavy.available) {
      scriptLog('当前配置下演示需大量下单或余额不足，已跳过累计限额演示。');
      return;
    }
    while (rem > 0) {
      const amt = Math.min(S.config.singleLimitCents, rem);
      const r = await api('POST', './api/orders', { requesterId: heavy.id, amount: fmt(amt), title: '日限额测试', idempotencyKey: key('cr') }, 'dual');
      if (!r.data.ok) { scriptLog(errText(r), 'err'); break; }
      made.push(r.data.order.id); rem -= amt;
    }
    await refresh();
    scriptLog(`${heavy.name} 今日连下 ${made.length} 笔，累计已用 ${fmt(student(heavy.id).dailyUsedToday)} / ${S.config.dailyLimit}`);
    const r2 = await api('POST', './api/orders', { requesterId: heavy.id, amount: '1.00', title: '超日限额测试', idempotencyKey: key('cr') }, 'dual');
    scriptLog(r2.data.ok ? '（异常）超日限额竟下单成功' : `再下 1.00 → ${r2.data.error.code}：今日剩余 ${r2.data.error.details?.dailyRemaining}`, r2.data.ok ? 'err' : 'ok');
    for (const oid of made) await api('POST', `./api/orders/${oid}/timeout`, { idempotencyKey: key('to') }, 'dual');
    scriptLog(`清理：${made.length} 笔测试单快进超时全额退回（已用额度保留，防止刷单绕限）`);
    await refresh();
    scriptLog(`全局对账：${S.reconciliation.ok ? '五项校验全部通过，差额恒为 0.00' : '异常！'}`, S.reconciliation.ok ? 'ok' : 'err');
  } catch (err) {
    scriptLog(String(err.message || err), 'err');
    await refresh();
  }
}

function select(id) {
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
let lanOrigins = [];
async function openQrDialog() {
  const dlg = $('#qrDialog');
  if (!lanOrigins.length) {
    const r = await api('GET', './api/lan');
    lanOrigins = r.data?.urls || [];
  }
  const sel = $('#qrOriginSelect');
  const opts = [...new Set([location.origin, ...lanOrigins])];
  sel.innerHTML = opts.map((o) => `<option value="${esc(o)}">${esc(o)}</option>`).join('');
  renderQrCards(sel.value);
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
}
function renderQrCards(originBase) {
  const basePath = location.pathname.endsWith('/') ? location.pathname : location.pathname.replace(/[^/]*$/, '');
  const roles = [
    { title: '发单人手机（S01）', desc: '仅看自己订单 · 下单冻结 · 确认放款', query: '?role=requester&student=S01' },
    { title: '跑腿人手机（S02）', desc: '抢单大厅 · 送达凭证 · 越权403演练', query: '?role=runner&student=S02' },
    { title: '仲裁 / 风控台', desc: '限额风控 · AI 仲裁 · 终局覆写', query: '?role=arb' },
  ];
  const mkQr = typeof window.SAIG_QR_SVG === 'function' ? window.SAIG_QR_SVG : () => '';
  $('#qrGrid').innerHTML = roles.map((item) => {
    const fullUrl = `${originBase}${basePath}${item.query}`;
    return `
      <div class="saig-qr-card">
        <strong>${esc(item.title)}</strong>
        <span>${esc(item.desc)}</span>
        ${mkQr(fullUrl, { label: item.title })}
        <code>${esc(fullUrl)}</code>
      </div>`;
  }).join('');
}

// ───────── 越权放款测试（触发 403 写入风控日志） ─────────
async function triggerForbiddenRelease(orderId) {
  const targetOrder = S?.orders.find((x) => x.id === orderId)
    || S?.orders.find((x) => x.runnerId === runnerStudentId && !x.final)
    || S?.orders[0];
  const id = targetOrder?.id || 'M13-0001';
  const r = await api('POST', `./api/orders/${id}/release`, {
    actorId: targetOrder?.requesterId || 'S01',
    idempotencyKey: key('forbid-rel'),
  }, `runner:${runnerStudentId}`);
  const msgEl = $('#runnerDrillMsg');
  if (r.status === 403) {
    msgEl.className = 'msg err';
    msgEl.textContent = `已拦截（HTTP 403 · ${r.data?.error?.code || 'FORBIDDEN_ROLE'}）：${errText(r)}`;
    toast('已拦截跑腿人越权放款（403），并写入风控日志');
  } else {
    msgEl.className = 'msg ok';
    msgEl.textContent = errText(r);
  }
  await refresh();
}

// ───────── SSE 实时事件流 ─────────
let lastSyncAt = Date.now();
function connectSse() {
  const pill = $('#sseStatus');
  let es;
  const open = () => {
    es?.close();
    es = new EventSource('./api/events');
    es.addEventListener('hello', () => {
      lastSyncAt = Date.now();
      pill.className = 'sse-pill is-live';
      pill.textContent = '实时同步';
    });
    es.addEventListener('state', () => {
      lastSyncAt = Date.now();
      pill.className = 'sse-pill is-live';
      pill.textContent = '实时同步';
      refresh();
    });
    es.addEventListener('ping', () => {
      lastSyncAt = Date.now();
    });
    es.onerror = () => {
      pill.className = 'sse-pill is-err';
      pill.textContent = '正在重新连接…';
      if (es.readyState === EventSource.CLOSED) setTimeout(open, 2000);
    };
  };
  open();
}

// ───────── 事件绑定 ─────────
function bind() {
  document.querySelectorAll('[data-role-switch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeRole = btn.dataset.roleSwitch;
      applyRoleMode(true);
      reqSig = '';
      runnerSig = '';
      if (S) renderAll();
    });
  });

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

  $('#runnerForbiddenBtn')?.addEventListener('click', () => triggerForbiddenRelease());

  // 委托发单人手机操作
  $('#reqOrdersPanel').addEventListener('click', async (e) => {
    const tagsOf = (str) => String(str || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean);
    const relBtn = e.target.closest('[data-req-release]');
    if (relBtn) {
      const id = relBtn.dataset.reqRelease;
      const k = releaseKeys.get(id) || `rel-${id}-${NONCE}`;
      releaseKeys.set(id, k);
      relBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/release`, { actorId: reqStudentId, idempotencyKey: k }, `requester:${reqStudentId}`);
      relBtn.disabled = false;
      r.data.ok ? toast(r.data.replayed ? '幂等拦截：未重复放款' : `放款成功：已向跑腿人放款 ${r.data.order.amount} 积分`) : toast(errText(r), true);
      await refresh();
      return;
    }
    const repBtn = e.target.closest('[data-req-replay]');
    if (repBtn) {
      const id = repBtn.dataset.reqReplay;
      repBtn.disabled = true;
      await replayBurst(id, (t, cls) => scriptLog(t, cls), `requester:${reqStudentId}`);
      repBtn.disabled = false;
      toast('防重放连点测试完成，详见风控日志');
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
      r.data.ok ? toast('已发起争议，托管资金已锁定') : toast(errText(r), true);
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

  // 委托跑腿人手机操作
  const handleRunnerClick = async (e) => {
    const tagsOf = (str) => String(str || '').split(/[,，]/).map((t) => t.trim()).filter(Boolean);
    const accBtn = e.target.closest('[data-run-accept]');
    if (accBtn) {
      const id = accBtn.dataset.runAccept;
      accBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/accept`, { runnerId: runnerStudentId, idempotencyKey: key('acc') }, `runner:${runnerStudentId}`);
      accBtn.disabled = false;
      r.data.ok ? toast(`抢单成功：${sName(runnerStudentId)} 接下 ${id}`) : toast(errText(r), true);
      if (r.data.ok) selectedId = id;
      await refresh();
      return;
    }
    const dlvBtn = e.target.closest('[data-run-deliver]');
    if (dlvBtn) {
      const id = dlvBtn.dataset.runDeliver;
      const note = $(`[data-run-pnote="${id}"]`)?.value || '';
      dlvBtn.disabled = true;
      const r = await api('POST', `./api/orders/${id}/deliver`, { actorId: runnerStudentId, note, idempotencyKey: key('dlv') }, `runner:${runnerStudentId}`);
      dlvBtn.disabled = false;
      r.data.ok ? toast(`送达凭证已提交并同步至发单人`) : toast(errText(r), true);
      await refresh();
      return;
    }
    const fbdBtn = e.target.closest('[data-run-forbid]');
    if (fbdBtn) {
      const id = fbdBtn.dataset.runForbid;
      fbdBtn.disabled = true;
      await triggerForbiddenRelease(id);
      fbdBtn.disabled = false;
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
      r.data.ok ? toast('已发起争议，托管资金已锁定') : toast(errText(r), true);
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
      r.data.ok ? toast('跑腿人补充材料已写入时间轴') : toast(errText(r), true);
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
  $('#createForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const msg = $('#crMsg');
    if (e.currentTarget.dataset.pending) return;
    e.currentTarget.dataset.pending = '1';
    const r = await api('POST', './api/orders', { requesterId: $('#crRequester').value, amount: $('#crAmount').value.trim(), title: $('#crTitle').value, idempotencyKey: key('cr') }, `requester:${$('#crRequester').value}`);
    delete $('#createForm').dataset.pending;
    if (r.data.ok) {
      $('#clearFilters').click();
      msg.className = 'msg ok';
      msg.textContent = `下单成功 ${r.data.order.id}：已冻结 ${r.data.order.amount} 积分至托管账户，等待接单。`;
      select(r.data.order.id);
    } else {
      const d = r.data.error?.details;
      msg.className = 'msg err';
      msg.textContent = `${errText(r)}${d?.dailyRemaining ? `\n当前单笔上限 ${d.singleLimit} ｜ 今日已用 ${d.dailyUsed} ｜ 今日剩余额度 ${d.dailyRemaining} ｜ 本次最多可下 ${d.maxAllowedNow}` : ''}`;
    }
    await refresh();
  });
  document.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => {
    $('#crAmount').value = b.dataset.quick;
    $('#createForm').requestSubmit();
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
  $('#btnScript').addEventListener('click', () => guarded(runScript));
  $('#btnReplay').addEventListener('click', () => guarded(replayDemo));
  $('#btnReset').addEventListener('click', () => guarded(async () => {
    if (!window.confirm('确认重置沙盒？将清空当前账期的担保单与流水，保留审计链，恢复 20 名虚拟同学初始余额与默认风控（50 / 200）。')) return;
    const r = await api('POST', './api/reset', {}, 'dual');
    toast(r.data.ok ? r.data.message : errText(r), !r.data.ok);
    if (!r.data.ok) return;
    historical = null;
    $('#clearFilters').click();
    selectedId = ''; detailSig = ''; reqSig = ''; runnerSig = ''; cfgFilled = false; clearLog();
    releaseKeys.clear();
    await refresh();
  }));
}

async function guarded(fn) {
  if (busy) return toast('演示进行中，请稍候…');
  busy = true;
  document.querySelectorAll('.demo-buttons .btn').forEach((b) => { b.disabled = true; });
  try { await fn(); } finally {
    busy = false;
    document.querySelectorAll('.demo-buttons .btn').forEach((b) => { b.disabled = false; });
  }
}

applyRoleMode(false);
bind();
await loadDiagram();
const hashSel = location.hash.match(/^#order=([A-Za-z0-9-]+)$/);
if (hashSel) selectedId = hashSel[1];
await refresh();
connectSse();
setInterval(tickCountdowns, 1000);
setInterval(() => {
  if (!document.hidden && Date.now() - lastSyncAt > 4000) refresh();
}, 3000);

function renderJudgment(o, result = o?.aiJudgment) {
  const canSettle = o?.status === 'DISPUTED' && !!result;
  $('#aiJudge').disabled = !o || o.final;
  $('#aiJudge').hidden = !!o?.final;
  $('#aiActions').hidden = !canSettle;
  $('#aiAdopt').disabled = !canSettle || result.needs_human_review;
  const box = $('#aiResult');
  if (!result) {
    box.textContent = !o ? '选中担保单，核对履约材料与冻结积分。' : o.final ? '本单已终局，结算明细见下方。' :
      o.status === 'DISPUTED' ? '核对双方陈述、证据标签和争议历史。先生成建议，采纳后才结算。' :
      '可检查订单状态。履约发生争议时，请在各自手机端发起争议并提交材料。';
    return;
  }
  const s = result.recommended_split;
  const state = o.arbitration?.overrides ? '人工已覆写 · 原建议' : result.auto_executed ? '已落盘结算' :
    result.needs_human_review ? '需人工复核' : '待采纳';
  box.innerHTML = `
    <div class="row ai-verdict"><strong>${esc(result.verdict_label)}</strong>
      <span class="tag${result.needs_human_review ? ' tag-amber' : ''}">${state}</span>
      <span class="ai-conf-tag">置信度 ${Math.round(result.confidence * 100)}%</span></div>
    <div class="ai-split">${[['跑腿人', s.helper_cents], ['退回发起人', s.requester_cents], ['继续冻结', s.held_cents]]
      .map(([label, cents]) => `<div>${label}<b>${fmt(cents)}</b>积分</div>`).join('')}</div>
    <p>${esc(result.reasoning)}</p>
    <ul>${result.evidence.map(e => `<li>${esc(e)}</li>`).join('')}</ul>
    <p class="ai-risk${result.risk_flags.length ? '' : ' ok'}">风险标记 · ${esc(result.risk_flags.join('、') || '无')}</p>
    <p>${o.arbitration?.overrides ? '覆写依据 · ' + esc(o.arbitration.opinion) : esc(result.suggested_action)}</p>
    <small class="mono">${result.overridden?"已人工复核":"AI 建议 · 请核对"}</small>`;
}

async function requestJudgment(adopt) {
  const order = S?.orders.find(x => x.id === selectedId);
  if (!order || order.final || (adopt && !order.aiJudgment)) return;
  $('#aiJudge').disabled = $('#aiAdopt').disabled = true;
  $('#aiResult').textContent = adopt ? '正在核对证据版本并记账…' : '正在核对履约材料、争议历史与风控规则…';
  const r = await api('POST', './api/ai/judge', {
    orderId: order.id, auto_execute: adopt,
    ...(adopt && { judgment_id: order.aiJudgment.judgment_id, idempotencyKey: key('ai') }),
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
    if (r.data.auto_executed) toast('AI 裁决已结算，交易号 ' + r.data.txId);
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
