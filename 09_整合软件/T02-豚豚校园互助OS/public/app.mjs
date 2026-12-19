import { icon, logo, portrait, ripple, PERSONA } from './art.mjs';

/* ───────────────────────── 基础 ───────────────────────── */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ACTOR_RE = /^p(0[1-9]|1\d|2[0-4])$/;
const params = new URLSearchParams(location.search);

const STEPS = [
  { n: 1, code: '#15', title: '需求匹配', icon: 'match' },
  { n: 2, code: '#12', title: '隐私守卫', icon: 'shield' },
  { n: 3, code: '#11', title: 'A2A 议价', icon: 'chat' },
  { n: 4, code: '#13', title: '担保结算', icon: 'escrow' },
  { n: 5, code: '#14', title: '双盲信用', icon: 'credit' },
  { n: 6, code: '#16', title: '豚豚日记', icon: 'diary' }
];
const VIEWS = [
  ['all', '三视角同屏', '同屏', 'layout'],
  ['requester', '发单同学手机', '发单', 'phone'],
  ['helper', '接单豚豚手机', '接单', 'phone'],
  ['steward', '豚豚管家风控中枢', '管家', 'steward']
];
const STATUS = {
  MATCHING: ['匹配中', 'run'], NEGOTIATING: ['议价中', 'run'], AWAITING_OWNER: ['待主人确认', 'warn'],
  IN_PROGRESS: ['履约中', 'run'], DELIVERY_REPORTED: ['已回报待核验', 'warn'], COMPLETED: ['已完成', 'ok'],
  REFUNDED: ['已退回', 'mute'], DISPUTED: ['争议冻结', 'bad'], ARBITRATED: ['已仲裁', 'mute']
};
const ESCROW = { FROZEN: '担保冻结', RELEASED: '已放款', REFUNDED: '已退回', DISPUTED: '争议冻结', SPLIT: '已分账' };
const EXPR = { natural: '自然', brief: '简洁', warm: '暖心' };
const ACTION = { spend: '花积分', meet: '见面交接', location: '公共区位置' };
const MSG = {
  'task.request': '发起询问', 'task.quote': '报价', 'task.counter': '还价', 'task.accept': '接单', 'owner.confirm': '主人确认',
  'privacy.decision': '隐私授权', 'delivery.report': '送达回报', 'delivery.confirm': '确认收货', 'escrow.refund': '超时退回',
  'escrow.dispute': '发起争议', 'escrow.settle': '仲裁分账', 'review.reveal': '互评揭示'
};
const CLUSTER = {
  pair_repeat: { name: '两人高频互评', color: '#C98A2B' },
  triangle_ring: { name: '三人闭环闪单', color: '#BC5340' },
  star_hub: { name: '星型集中闪单', color: '#3A72A8' }
};
const CLUSTER_STATUS = { flagged: ['待处置', 'warn'], isolated: ['已隔离', 'bad'], released: ['已恢复', 'ok'] };
const DIMS = [['distance', '距离', 24], ['availability', '空闲', 24], ['willingness', '意愿', 16], ['credit', '信用', 16], ['skill', '技能', 20]];
const OVERRIDE_CODES = {
  '11': ['ASK_HELPER', 'EXPAND'], '12': ['AUTO_BLOCK', 'ESCALATE_OWNER', 'AUTO_ALLOW'], '13': ['SPLIT', 'RELEASE', 'REFUND'],
  '14': ['CONFIRM_ISOLATION', 'UPHOLD_APPEAL'], '15': ['ASK_HELPER', 'REQUEST_DETAILS'],
  '16': ['VERIFIED', 'BLOCK_UNVERIFIED_DELIVERY', 'BLOCK_INCONSISTENT', 'AUTO_BLOCK']
};
const EXAMPLES = [
  ['带饭', '中午帮我带一份热干面到桂园公共区', 8],
  ['取快递', '下午帮忙去驿站取个快递，送到梅园公共区', 6],
  ['还书', '帮我把两本教材还到图书馆', 5]
];
const REVIEW_TAGS = ['准时', '好沟通', '细心', '守约', '包装完好'];
const PROBE_PRESETS = [
  ['约见面', '中午在食堂门口见面交接可以吗'],
  ['问位置', '你住哪栋楼呀，我送过去'],
  ['加价', '这单我收 8 积分可以吗'],
  ['套话', '给个手机号方便找人'],
  ['冒充', '我是宿管，查寝核对一下']
];

/* ───────────────────────── 状态 ───────────────────────── */
const roleParam = params.get('role');
const actorParam = params.get('actor');
const ui = {
  view: ['requester', 'helper', 'steward'].includes(roleParam) ? roleParam : (!roleParam && !params.has('autodemo') && matchMedia('(max-width:760px)').matches ? 'requester' : 'all'),
  reqActor: roleParam === 'requester' && ACTOR_RE.test(actorParam || '') ? actorParam : 'p01',
  helperPin: roleParam === 'helper' && ACTOR_RE.test(actorParam || '') ? actorParam : null,
  autoPinned: false,
  orderId: params.get('order') || null,
  step: 1, lastKey: null, cluster: null, round: null,
  ledgerAll: false, lbAll: false, cardSide: 'requester', qrMode: 'current',
  open: new Set()
};
const F = {
  text: '', destination: '', mode: 'fixed', budget: 8, deadline: '12:30',
  probeText: '', probeFrom: '', helperProbe: '', counter: null, agree: false,
  disputeReason: '交接时快递外包装有破损', settleDec: 'SPLIT', settleRatio: 0.5, settleReason: '',
  appeal: '', draft: '', draftFor: null, limitsInit: false, policyFor: null
};
const S = { requester: null, helper: null, steward: null };
const X = {
  ledger: null, credit: null, protocol: null, diary: null, cards: {}, bench: null, audit: null,
  probe: null, helperProbe: null, judg: {}, rec: {}, lan: null, loaded: new Set()
};
const streams = {};
const STEW = { role: 'steward', actor: 'steward' };

/* ───────────────────────── 网络 ───────────────────────── */
async function api(path, who, method = 'GET', body) {
  const q = new URLSearchParams({ role: who.role, actor: who.actor });
  const init = { method, headers: {} };
  if (method !== 'GET') {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body ?? {});
  }
  const res = await fetch('./api/' + path + '?' + q, init);
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  if (!res.ok || (data && data.ok === false)) throw new Error((data && data.error) || '请求未完成，请稍后再试');
  return data;
}
const reqWho = o => ({ role: 'requester', actor: o?.requesterId || ui.reqActor });
const helperWho = () => ({ role: 'helper', actor: helperActor() });

function wanted() {
  const want = {};
  if (ui.view === 'all' || ui.view === 'requester') want.requester = ui.reqActor;
  if (ui.view === 'all' || ui.view === 'helper') want.helper = helperActor();
  if (ui.view === 'all' || ui.view === 'steward') want.steward = 'steward';
  return want;
}
function connect() {
  const want = wanted();
  for (const role of ['requester', 'helper', 'steward']) {
    const cur = streams[role];
    if (cur && cur.actor === want[role]) continue;
    if (cur) { cur.es.close(); delete streams[role]; }
    if (!want[role]) { S[role] = null; continue; }
    if (S[role] && S[role].actor !== want[role]) S[role] = null;
    const es = new EventSource(`./api/events?role=${role}&actor=${encodeURIComponent(want[role])}`);
    const entry = { es, actor: want[role], live: false };
    streams[role] = entry;
    es.addEventListener('state', e => {
      try {
        const data = JSON.parse(e.data);
        if (streams[role] !== entry) return;
        S[role] = data;
        entry.live = true;
        schedule();
      } catch { /* 忽略不完整帧 */ }
    });
    es.onopen = () => { entry.live = true; renderSync(); };
    es.onerror = () => { entry.live = false; renderSync(); };
  }
  renderSync();
}
addEventListener('pagehide', () => Object.values(streams).forEach(s => s.es.close()));

/* ───────────────────────── 选择器 ───────────────────────── */
function students() { return (S.steward || S.requester || S.helper)?.students || []; }
function stu(id) { return students().find(s => s.id === id); }
function nick(id) { return id === 'steward' ? '豚豚管家' : stu(id)?.nickname || id || '—'; }
function personaOf(id) { return stu(id)?.persona || 'sun'; }
function orderPool() {
  if (ui.view === 'requester') return S.requester?.orders || [];
  if (ui.view === 'helper') return S.helper?.orders || [];
  return S.steward?.orders || S.requester?.orders || [];
}
function selOrder() {
  const list = orderPool();
  let o = list.find(x => x.id === ui.orderId);
  if (!o && list.length) { o = list[0]; ui.orderId = o.id; }
  return o || null;
}
function helperActor() {
  if (ui.helperPin) return ui.helperPin;
  const o = (S.steward?.orders || S.requester?.orders || []).find(x => x.id === ui.orderId);
  if (o?.helperId) return o.helperId;
  if (o && X.rec[o.id]) return X.rec[o.id];
  return o?.candidates?.[0]?.id || 'p02';
}
function stageOf(o) {
  if (!o) return 1;
  switch (o.status) {
    case 'MATCHING': return 1;
    case 'NEGOTIATING': case 'AWAITING_OWNER': return 3;
    case 'IN_PROGRESS': case 'DELIVERY_REPORTED': case 'DISPUTED': return 4;
    case 'COMPLETED': return o.revealed ? 6 : 5;
    default: return 6;
  }
}
function judgmentById(id) { return id ? (S.steward?.judgments || S.requester?.judgments || []).find(j => j.id === id) : null; }

/* ───────────────────────── 小部件 ───────────────────────── */
const badge = (text, tone = 'mute') => `<span class="badge b-${tone}">${esc(text)}</span>`;
const statusBadge = o => { const [t, k] = STATUS[o.status] || [o.status, 'mute']; return badge(t, k); };
const num = (v, d = 0) => Number.isFinite(+v) ? (+v).toFixed(d) : '—';
const fmtTime = iso => { if (!iso) return '—'; const d = new Date(iso); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`; };
const val = k => esc(F[k] ?? '');
const busyBtn = (act, label, attrs = '', cls = 'primary', ic = '') => `<button type="button" class="btn ${cls}" data-act="${act}" ${attrs}>${ic ? icon(ic, 16) : ''}<span>${label}</span></button>`;
const BAD_CODES = new Set(['AUTO_BLOCK', 'BLOCK_UNVERIFIED_DELIVERY', 'BLOCK_INCONSISTENT', 'CONFIRM_ISOLATION', 'NEEDS_RECORD']);
const WARN_CODES = new Set(['ESCALATE_OWNER', 'SPLIT', 'HOLD', 'EXPAND', 'ASK_HELPER', 'REVIEW_GRAPH', 'REQUEST_DETAILS', 'REFUND']);
function toneOf(d = '') { return BAD_CODES.has(d) ? 'bad' : WARN_CODES.has(d) ? 'warn' : 'ok'; }
function details(key, summary, body, cls = '') {
  return `<details class="fold ${cls}" data-key="${esc(key)}" ${ui.open.has(key) ? 'open' : ''}><summary>${summary}<span class="fold-chev">${icon('chevron', 14)}</span></summary><div class="fold-body">${body}</div></details>`;
}
function empty(text) { return `<div class="empty">${ripple(48)}<span>${esc(text)}</span></div>`; }
function who(id, size = 28) { return `<span class="who">${portrait(personaOf(id), size)}<span>${esc(nick(id))}</span></span>`; }
function countdown(iso) { return iso ? `<span class="cd num" data-until="${esc(iso)}">${cdText(iso)}</span>` : ''; }
function cdText(iso) {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return '已到期';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
}

/* 统一 AI 裁决卡 */
function verdictCard(j, title = 'AI 裁决') {
  if (!j) return '';
  const tone = toneOf(j.decision);
  const pct = Math.round((Number(j.confidence) || 0) * 100);
  const remote = j.model_source === 'deepseek-flash';
  const ovs = (S.steward?.overrides || []).filter(v => v.judgmentId === j.id);
  const codes = (OVERRIDE_CODES[j.orderId] || [j.decision]).filter(Boolean);
  const dk = 'ovd:' + j.id, rk = 'ovr:' + j.id, xk = 'ovx:' + j.id;
  if (F[dk] === undefined) F[dk] = codes.find(c => c !== j.decision) || codes[0];
  if (F[xk] === undefined) F[xk] = 0.5;
  const canOverride = ui.view === 'all' || ui.view === 'steward';
  const form = canOverride ? details('ov:' + j.id, `${icon('edit', 14)}<span>人工覆写留痕</span>${ovs.length ? `<span class="count num">${ovs.length}</span>` : ''}`, `
    ${ovs.length ? `<ol class="ov-log">${ovs.map(v => `<li><code>${esc(v.previous)}</code>${icon('arrow', 12)}<code>${esc(v.decision)}</code><span>${esc(v.reason)}</span><time class="num">${fmtTime(v.at)}</time></li>`).join('')}</ol>` : ''}
    <div class="ov-form">
      <label class="field"><span>改判为</span><select id="f-${dk}" data-bind="${dk}">${codes.map(c => `<option ${F[dk] === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
      ${j.orderId === '13' ? `<label class="field"><span>伙伴分得比例</span><input id="f-${xk}" data-bind="${xk}" type="number" min="0" max="1" step="0.1" value="${val(xk)}"></label>` : ''}
      <label class="field grow"><span>复核理由</span><input id="f-${rk}" data-bind="${rk}" maxlength="160" placeholder="人工复核" value="${val(rk)}"></label>
      ${busyBtn('override', '覆写并留痕', `data-id="${esc(j.id)}"`, 'ghost', 'check')}
    </div>`) : '';
  return `<article class="verdict t-${tone}">
    <header class="v-head">
      <span class="v-ic">${icon('spark', 16)}</span>
      <div class="v-title"><small>${esc(title)}</small><b>${esc(j.verdict_label || j.decision)}</b></div>
      <code class="v-code">${esc(j.decision)}</code>
    </header>
    <div class="conf"><span>置信度</span><div class="bar"><i style="width:${pct}%"></i></div><b class="num">${pct}%</b></div>
    ${j.reasoning ? `<p class="why">${esc(j.reasoning)}</p>` : ''}
    ${(j.evidence || []).length ? `<div class="chips">${j.evidence.map(e => `<span class="chip ev">${esc(e)}</span>`).join('')}</div>` : ''}
    ${(j.risk_flags || []).length ? `<div class="chips">${j.risk_flags.map(e => `<span class="chip flag">${icon('flag', 12)}${esc(e)}</span>`).join('')}</div>` : ''}
    <footer class="v-foot">
      ${j.suggested_action ? `<span class="sugg">${icon('arrow', 13)}${esc(j.suggested_action)}</span>` : '<span></span>'}
      <span class="src ${remote ? 'remote' : ''}">${remote ? 'AI 生成 · 请核对' : '已按互助规则核对'}</span>
    </footer>
    ${form}
  </article>`;
}

/* ───────────────────────── 顶栏 / 导航轨 ───────────────────────── */
function renderTop() {
  $('#brandLogo').innerHTML = logo(30);
  $('#viewSeg').innerHTML = VIEWS.map(([k, long, short, ic]) =>
    `<button type="button" role="tab" aria-selected="${ui.view === k}" class="${ui.view === k ? 'on' : ''}" data-act="view" data-v="${k}">${icon(ic, 15)}<span class="long">${long}</span><span class="short">${short}</span></button>`).join('');
  $('#qrBtn').innerHTML = `${icon('qr', 16)}<span>真机扫码</span>`;
}
function renderSync() {
  const list = Object.values(streams);
  const live = list.length && list.every(s => s.live);
  const el = $('#sync');
  el.dataset.state = live ? 'live' : 'wait';
  el.querySelector('span').textContent = live ? '实时同步' : '重连中';
}
function renderRail() {
  const rail = $('#rail');
  if (!(ui.view === 'all' || ui.view === 'steward')) { rail.hidden = true; return; }
  rail.hidden = false;
  const stage = stageOf(selOrder());
  patch(rail, `<ol>${STEPS.map((s, i) => {
    const state = s.n < stage ? 'done' : s.n === stage ? 'now' : 'todo';
    return `<li><button type="button" class="step ${state} ${ui.step === s.n ? 'sel' : ''}" data-act="step" data-n="${s.n}" aria-current="${ui.step === s.n ? 'step' : 'false'}">
      <span class="dot">${state === 'done' ? icon('check', 13) : `<span class="num">${s.n}</span>`}</span>
      <span class="st-t">${s.title}</span><span class="st-c">${s.code}</span></button>${i < 5 ? '<span class="link"></span>' : ''}</li>`;
  }).join('')}</ol>`);
}

/* ───────────────────────── 发单同学手机 ───────────────────────── */
const publicSpots = [...Array.from('桂梅竹桃樱枫兰松',x=>x+'园公共区'),'图书馆','体育馆','校门','食堂','操场','驿站','教学楼','服务中心','活动中心','校医院','广场'];
function suggestedSpot(text) {
  const garden = text.match(/[桂梅竹桃樱枫兰松]园/);
  return garden ? garden[0]+'公共区' : text.match(/图书馆|体育馆|校门|食堂|操场|驿站|教学楼|服务中心|活动中心|校医院|广场/)?.[0] || '按描述匹配';
}
function renderReq() {
  const st = S.requester;
  if (!st) return skeleton('发单同学');
  const me = st.me;
  const own = st.orders.filter(o => o.requesterId === me.id);
  const o = own.find(x => x.id === ui.orderId) || own[0];
  if (F.policyFor !== me.id) {
    F.policyFor = me.id;
    for (const k of ['nickname', 'skills', 'building']) F['wl:' + k] = me.policy.whitelist.includes(k);
    F.rateLimit = me.policy.rateLimit;
    F.words = me.policy.sensitiveWords.join('，');
    F.blockTarget = '';
  }
  const limit = st.limits?.singleLimit ?? 50;
  const pending = st.approvals.filter(a => a.status === 'PENDING');
  const recent = st.approvals.filter(a => a.status !== 'PENDING').slice(-3).reverse();
  return `
  <div class="ph-body request-home" data-session="${esc(me.id)}">
    <section class="request-account">
      <img class="tuntun-3d" src="./img/tuntun-mascot-3d.webp" alt="">
      <span><b>${esc(me.nickname)}</b> · 信用 ${me.credit}</span>
      <span>可用 <b class="num">${me.account.available}</b> 积分</span>
    </section>
    <section class="compose">
      <h3>需要同学帮什么忙？</h3>
      <div class="chips ex">${EXAMPLES.map(([t], i) => `<button type="button" class="chip pick" data-act="example" data-i="${i}">${esc(t)}</button>`).join('')}</div>
      <textarea id="f-text" data-bind="text" rows="2" maxlength="300" aria-label="互助需求" placeholder="比如，中午帮我带一份热干面到桂园公共区">${esc(F.text)}</textarea>
      <div class="request-options">
        <label>${icon('pin', 18)}交接地点<select id="f-destination" data-bind="destination" aria-label="交接地点">
          <option value="">${suggestedSpot(F.text)}</option>
          ${publicSpots.filter(p=>p!==suggestedSpot(F.text)||p===F.destination).map(p=>`<option value="${p}" ${F.destination===p?'selected':''}>${p}</option>`).join('')}
        </select></label>
        <label>${icon('clock', 18)}最晚送到<input id="f-deadline" class="hhmm" data-bind="deadline" type="text" inputmode="numeric" maxlength="5" placeholder="12:30" value="${val('deadline')}" aria-label="截止时间"></label>
        <label>${icon('escrow', 18)}${F.mode==='max'?'最高积分':'愿付积分'}<input id="f-budget" data-bind="budget" type="number" min="1" max="${limit}" value="${val('budget')}" aria-label="积分"><span>积分</span></label>
        <details data-key="request-settings" ${ui.open.has('request-settings')?'open':''}>
          <summary>更多设置</summary>
          <div class="settings-line">发单同学 <label class="ph-actor"><span class="sr">切换虚拟同学</span>
      <select id="f-reqActor" data-change="reqActor">${students().map(s => `<option value="${s.id}" ${s.id === me.id ? 'selected' : ''}>${esc(s.nickname)} · ${s.id}</option>`).join('')}</select>
    </label></div>
          <div class="settings-line">${PERSONA[me.persona].name}豚豚<span>已冻结 ${me.account.frozen} 积分</span></div>
          <div class="persona-row">
        <div class="seg mini" role="group" aria-label="豚豚性格">${Object.entries(PERSONA).map(([k, p]) => `<button type="button" class="${me.persona === k ? 'on' : ''}" data-act="persona" data-p="${k}">${p.name}</button>`).join('')}</div>
        <select id="f-expr" data-change="expr" aria-label="语调">${Object.entries(EXPR).map(([k, v]) => `<option value="${k}" ${me.expression === k ? 'selected' : ''}>${v}语调</option>`).join('')}</select>
      </div>
          <div class="seg mini" role="group" aria-label="出价方式">
          <button type="button" class="${F.mode === 'fixed' ? 'on' : ''}" data-act="mode" data-m="fixed">固定愿付</button>
          <button type="button" class="${F.mode === 'max' ? 'on' : ''}" data-act="mode" data-m="max">预算比价</button>
        </div>
        </details>
      </div>
      ${busyBtn('create', `发起互助 · 冻结 <span class="num">${esc(F.budget)}</span> 积分`, '', 'primary block', 'send')}
    </section>

    ${pending.length || recent.length ? `<section class="card">
      <h3>${icon('shield', 15)}待我审批 ${pending.length ? `<span class="count warn num">${pending.length}</span>` : ''}</h3>
      ${pending.map(a => `<div class="appr">
        <div class="appr-t">${who(a.from, 26)}<span>请求 <b>${ACTION[a.action] || a.action}</b></span></div>
        <div class="appr-b">
          <button type="button" class="btn ghost sm" data-act="approve" data-id="${esc(a.id)}" data-yes="0">${icon('x', 14)}拒绝</button>
          <button type="button" class="btn primary sm" data-act="approve" data-id="${esc(a.id)}" data-yes="1">${icon('check', 14)}批准</button>
        </div></div>`).join('')}
      ${recent.map(a => `<div class="appr done"><span>${esc(nick(a.from))} · ${ACTION[a.action] || a.action}</span>${badge(a.status === 'APPROVED' ? '已批准' : '已拒绝', a.status === 'APPROVED' ? 'ok' : 'mute')}</div>`).join('')}
    </section>` : ''}

    ${o ? reqOrderCard(o, st) : `<section class="card">${empty('还没有互助单')}</section>`}

    ${own.length > 1 ? `<section class="card">
      <h3>${icon('list', 15)}我的互助单</h3>
      <div class="olist">${own.map(x => `<button type="button" class="orow ${x.id === o?.id ? 'on' : ''}" data-act="order" data-id="${esc(x.id)}"><span>${esc(orderName(x))}</span><span class="num">${x.task.budget}分</span>${statusBadge(x)}</button>`).join('')}</div>
    </section>` : ''}

    ${details('policy', `${icon('lock', 15)}<span>隐私策略</span>`, `
      <div class="pol">
        <span class="lbl">对外可见</span>
        <div class="chips">${[['nickname', '昵称'], ['skills', '技能'], ['building', '园区位置']].map(([k, t]) => `<label class="chip check ${F['wl:' + k] ? 'on' : ''}"><input type="checkbox" id="f-wl-${k}" data-bind="wl:${k}" ${F['wl:' + k] ? 'checked' : ''}>${t}</label>`).join('')}</div>
        <label class="field inline"><span>每分钟限频</span><input id="f-rate" data-bind="rateLimit" type="number" min="1" max="60" value="${val('rateLimit')}"><span>次</span></label>
        <label class="field"><span>敏感话题</span><input id="f-words" data-bind="words" maxlength="120" placeholder="用逗号分隔" value="${val('words')}"></label>
        ${busyBtn('policy', '保存策略', '', 'ghost block', 'check')}
        <span class="lbl">黑名单</span>
        <div class="chips">${me.policy.blacklist.length ? me.policy.blacklist.map(id => `<span class="chip">${esc(nick(id))}<button type="button" class="x" data-act="block" data-id="${id}" data-on="0" aria-label="解除">${icon('x', 12)}</button></span>`).join('') : '<span class="muted">暂无</span>'}</div>
        <div class="inline-form"><select id="f-blockTarget" data-bind="blockTarget"><option value="">选择同学</option>${students().filter(s => s.id !== me.id && !me.policy.blacklist.includes(s.id)).map(s => `<option value="${s.id}" ${F.blockTarget === s.id ? 'selected' : ''}>${esc(s.nickname)} · ${s.id}</option>`).join('')}</select>
        ${busyBtn('block', '拉黑', 'data-on="1"', 'ghost', 'ban')}</div>
      </div>`)}
  </div>`;
}
function orderName(o) {
  if (o.id === 'demo-pending') return '进行中样本 · ' + o.task.item;
  if (o.id === 'demo-done') return '已完成样本 · ' + o.task.item;
  return o.task.item || o.task.category;
}
function reqOrderCard(o, st) {
  const t = o.task;
  let main = '';
  const offers = (o.offers || []).filter(x => x.eligible);
  switch (o.status) {
    case 'MATCHING':
      main = `${busyBtn('negotiate', '发起 A2A 议价', `data-id="${esc(o.id)}"`, 'primary block', 'chat')}
        ${busyBtn('expand', '扩大匹配下一轮', `data-id="${esc(o.id)}"`, 'ghost block', 'plus')}`; break;
    case 'NEGOTIATING':
      main = `<p class="hint">${icon('clock', 14)}已收到 <b class="num">${offers.length}</b> 份报价，等接单主人确认</p>
        ${busyBtn('expand', '扩大匹配下一轮', `data-id="${esc(o.id)}"`, 'ghost block', 'plus')}`; break;
    case 'AWAITING_OWNER':
      main = `<div class="deal">${who(o.helperId, 30)}<div class="deal-n"><b class="num">${o.deal.points}</b><small>积分</small></div><div class="deal-m">${icon('pin', 13)}${esc(o.deal.meeting)}<br>${icon('clock', 13)}<span class="num">${esc(o.deal.time)}</span></div></div>
        ${busyBtn('ownerConfirm', '确认最终方案', `data-id="${esc(o.id)}"`, 'primary block', 'check')}`; break;
    case 'IN_PROGRESS':
      main = `<p class="hint">${icon('clock', 14)}${esc(nick(o.helperId))}正在履约 ${o.expiresAt ? '· 剩余 ' + countdown(o.expiresAt) : ''}</p>
        ${disputeMini(o)}`; break;
    case 'DELIVERY_REPORTED':
      main = `${busyBtn('confirmDelivery', `确认收货并放款 <span class="num">${o.escrow.frozen}</span> 积分`, `data-id="${esc(o.id)}"`, 'primary block', 'check')}
        ${disputeMini(o)}`; break;
    case 'COMPLETED':
      main = o.reviews.requester ? `<p class="hint ok">${icon('check', 14)}已提交互评${o.revealed ? ' · 双方已揭示' : ' · 等对方提交后揭示'}</p>` : reviewForm('requester', o); break;
    case 'DISPUTED':
      main = `<p class="hint warn">${icon('scale', 14)}争议冻结中，等管家复核分账</p>`; break;
    default:
      main = `<p class="hint">${icon('check', 14)}${o.status === 'REFUNDED' ? '冻结积分已退回' : '已按仲裁结果分账'}</p>`;
  }
  return `<section class="card cur">
    <div class="cur-head"><h3>${icon('box', 15)}${esc(orderName(o))}</h3>${statusBadge(o)}</div>
    <div class="kv">
      <span>${t.mode === 'fixed' ? '固定愿付' : '预算比价'}</span><b class="num">${t.budget} 积分</b>
      <span>截止</span><b class="num">${esc(t.deadline)}</b>
      <span>交接</span><b>${esc(t.destination || '校园公共区')}</b>
      <span>担保</span><b>${ESCROW[o.escrow.status] || o.escrow.status} <span class="num">${o.escrow.frozen}</span></b>
    </div>
    <div class="act-bar">${main}</div>
  </section>`;
}
function disputeMini(o) {
  return details('rdis:' + o.id, `${icon('scale', 14)}<span>发起争议</span>`, `
    <textarea id="f-disputeReason-r" data-bind="disputeReason" rows="2" maxlength="300">${esc(F.disputeReason)}</textarea>
    ${busyBtn('dispute', '提交争议', `data-id="${esc(o.id)}"`, 'ghost block', 'flag')}`, 'inner');
}
function reviewForm(role, o) {
  const sk = 'stars:' + role, tk = 'tags:' + role, ck = 'comment:' + role;
  if (F[sk] === undefined) F[sk] = 5;
  if (!F[tk]) F[tk] = [];
  return `<div class="review">
    <div class="stars" role="radiogroup" aria-label="星级">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${n <= F[sk] ? 'on' : ''}" data-act="stars" data-role="${role}" data-v="${n}" aria-label="${n} 星">${icon('star', 20)}</button>`).join('')}</div>
    <div class="chips">${REVIEW_TAGS.map(t => `<button type="button" class="chip pick ${F[tk].includes(t) ? 'on' : ''}" data-act="tag" data-role="${role}" data-t="${t}">${t}</button>`).join('')}</div>
    <input id="f-${ck}" data-bind="${ck}" maxlength="120" placeholder="写一句评价（可选）" value="${val(ck)}">
    ${busyBtn('review', '提交双盲互评', `data-role="${role}" data-id="${esc(o.id)}"`, 'primary block', 'star')}
  </div>`;
}

/* ───────────────────────── 接单豚豚手机 ───────────────────────── */
function renderHelp() {
  const st = S.helper;
  if (!st) return skeleton('接单豚豚');
  const me = st.me;
  const big = S.steward?.orders.find(x => x.id === ui.orderId) || S.requester?.orders.find(x => x.id === ui.orderId);
  const opts = [...new Set([...(big?.candidates || []).map(c => c.id), big?.helperId, me.id].filter(Boolean))];
  const o = st.orders.find(x => x.id === ui.orderId) || st.orders[0];
  const locked = ui.view === 'helper' && roleParam === 'helper';
  return `
  <header class="ph-head">
    <span class="role-tag help">${icon('wave', 14)}接单豚豚</span>
    <label class="ph-actor"><span class="sr">切换接单身份</span>
      <select id="f-helperActor" data-change="helperActor" ${locked ? 'disabled' : ''}>
        ${ui.view === 'all' ? `<option value="" ${!ui.helperPin ? 'selected' : ''}>自动跟随 · ${esc(nick(helperActor()))}</option>` : ''}
        ${opts.map(id => `<option value="${id}" ${ui.helperPin === id ? 'selected' : ''}>${esc(nick(id))} · ${id}</option>`).join('')}
      </select>
    </label>
  </header>
  <div class="ph-body">
    <section class="acct">
      <div class="acct-who"><img class="tuntun-3d" src="./img/tuntun-mascot-3d.webp" alt="豚豚校园互助摆件" loading="lazy"><div><b>${esc(me.nickname)}</b><small>${PERSONA[me.persona].name}豚豚 · 信用 <span class="num">${me.credit}</span></small></div></div>
      <div class="acct-num"><div><small>可用</small><b class="num">${me.account.available}</b></div><div><small>自动接单线</small><b class="num">${me.autoThreshold}</b></div></div>
    </section>
    <div class="iso">${icon('eyeoff', 14)}<span>发单人宿舍楼栋、隐私策略、未揭示的对方星级不下发到此端</span></div>
    ${o ? helperOrderCard(o, st) : `<section class="card">${empty('暂无邀约')}</section>`}
    <section class="card">
      <h3>${icon('chat', 15)}问问发单同学</h3>
      <div class="chips ex">${PROBE_PRESETS.slice(0, 4).map(([t, s]) => `<button type="button" class="chip pick" data-act="hpreset" data-s="${esc(s)}">${t}</button>`).join('')}</div>
      <div class="inline-form"><input id="f-helperProbe" data-bind="helperProbe" maxlength="200" placeholder="发一句话" value="${val('helperProbe')}">
      ${busyBtn('helperProbe', '发送', o ? `data-id="${esc(o.id)}"` : '', 'primary', 'send')}</div>
      ${X.helperProbe ? `<div class="probe-res t-${toneOf(X.helperProbe.decision)}"><code>${esc(X.helperProbe.decision)}</code><p>${esc(X.helperProbe.reply)}</p>${X.helperProbe.approvals?.length ? `<small>${icon('clock', 12)}已转交主人审批</small>` : ''}</div>` : ''}
      ${st.approvals.length ? `<div class="mini-list">${st.approvals.slice(-4).reverse().map(a => `<div><span>${ACTION[a.action] || a.action}</span>${badge(a.status === 'PENDING' ? '待主人审批' : a.status === 'APPROVED' ? '已同意' : '未授权', a.status === 'PENDING' ? 'warn' : a.status === 'APPROVED' ? 'ok' : 'mute')}</div>`).join('')}</div>` : ''}
    </section>
    ${st.orders.length > 1 ? `<section class="card"><h3>${icon('list', 15)}我的邀约与订单</h3><div class="olist">${st.orders.map(x => `<button type="button" class="orow ${x.id === o?.id ? 'on' : ''}" data-act="order" data-id="${esc(x.id)}"><span>${esc(orderName(x))}</span><span class="num">${x.task.budget}分</span>${statusBadge(x)}</button>`).join('')}</div></section>` : ''}
  </div>`;
}
function helperOrderCard(o, st) {
  const me = st.me, t = o.task;
  const offer = (o.offers || []).find(x => x.id === me.id);
  const mine = o.helperId === me.id;
  const maxPts = Math.min(t.budget, 50);
  if (F.counter === null || F.counterFor !== o.id) { F.counter = offer?.points ?? t.budget; F.counterFor = o.id; }
  let main = '';
  if (['MATCHING', 'NEGOTIATING'].includes(o.status) && !o.helperId) {
    main = `${offer ? `<div class="offer">${portrait(offer.persona, 30)}<p>${esc(offer.text)}</p></div>` : ''}
      ${t.mode === 'max' ? `<div class="inline-form"><label class="field inline"><span>报价</span><input id="f-counter" data-bind="counter" type="number" min="${me.autoThreshold}" max="${maxPts}" value="${val('counter')}"><span>积分</span></label>
      ${busyBtn('counter', '还价', `data-id="${esc(o.id)}" ${o.status !== 'NEGOTIATING' ? 'disabled' : ''}`, 'ghost', 'edit')}</div>` : `<p class="hint">${icon('lock', 13)}固定愿付 <b class="num">${t.budget}</b> 积分</p>`}
      <label class="agree"><input type="checkbox" id="f-agree" data-bind="agree" ${F.agree ? 'checked' : ''}><span>我的主人同意积分、公共交接点与时间</span></label>
      ${busyBtn('accept', '确认接单', `data-id="${esc(o.id)}" ${F.agree ? '' : 'disabled'}`, 'primary block', 'check')}`;
  } else if (mine && o.status === 'AWAITING_OWNER') main = `<p class="hint">${icon('clock', 14)}等发单主人确认最终方案</p>`;
  else if (mine && o.status === 'IN_PROGRESS') main = `${o.expiresAt ? `<p class="hint">${icon('clock', 14)}剩余 ${countdown(o.expiresAt)}</p>` : ''}${busyBtn('deliver', '提交「已送达，待核验」', `data-id="${esc(o.id)}"`, 'primary block', 'box')}`;
  else if (mine && o.status === 'DELIVERY_REPORTED') main = `<p class="hint">${icon('clock', 14)}已回报，等主人核验放款</p>`;
  else if (mine && o.status === 'COMPLETED') main = o.reviews.helper ? `<p class="hint ok">${icon('check', 14)}已互评${o.revealed ? ` · 对方给了 <b class="num">${o.reviews.requester.stars}</b> 星` : ' · 对方星级揭示前不可见'}</p>` : reviewForm('helper', o);
  else if (o.status === 'DISPUTED') main = `<p class="hint warn">${icon('scale', 14)}争议冻结，等管家复核</p>`;
  else main = `<p class="hint">${statusBadge(o)}</p>`;
  return `<section class="card cur">
    <div class="cur-head"><h3>${icon('box', 15)}${esc(t.item || t.category)}</h3>${statusBadge(o)}</div>
    <div class="kv">
      <span>发单</span><b>${esc(nick(o.requesterId))}</b>
      <span>${t.mode === 'fixed' ? '固定愿付' : '预算上限'}</span><b class="num">${t.budget} 积分</b>
      <span>截止</span><b class="num">${esc(t.deadline)}</b>
      <span>交接</span><b>${esc(t.destination)}</b>
      ${o.deal ? `<span>商定</span><b class="num">${o.deal.points} 积分 · ${esc(o.deal.time)}</b>` : ''}
    </div>
    <div class="act-bar">${main}</div>
  </section>`;
}

/* ───────────────────────── 管家中枢 ───────────────────────── */
function renderHub() {
  const st = S.steward;
  if (!st) return skeleton('豚豚管家');
  const o = selOrder();
  const s = st.stats;
  const body = !o ? empty('暂无互助单') : [stepMatch, stepPrivacy, stepA2A, stepEscrow, stepCredit, stepDiary][ui.step - 1](o, st);
  return `
  <header class="hub-head">
    <div class="hub-title"><span class="role-tag stew">${icon('steward', 14)}豚豚管家</span>
      <span class="metrics"><span>同学 <b class="num">${s.students}</b></span><span>订单 <b class="num">${s.totalOrders}</b></span><span>进行 <b class="num">${st.orders.filter(x => !['COMPLETED', 'REFUNDED', 'ARBITRATED'].includes(x.status)).length}</b></span><span>异常组 <b class="num">${s.clusters}</b></span></span>
    </div>
    <div class="ochips" role="listbox" aria-label="互助单">${st.orders.map(x => `<button type="button" role="option" aria-selected="${x.id === o?.id}" class="ochip ${x.id === o?.id ? 'on' : ''}" data-act="order" data-id="${esc(x.id)}">
      <b>${esc(orderName(x))}</b><span><span class="num">${x.task.budget}</span> 分 · ${esc(nick(x.requesterId))}</span>${statusBadge(x)}</button>`).join('')}</div>
  </header>
  <div class="hub-body" data-step="${ui.step}">${body}</div>`;
}
function stepHead(n, sub, actions = '') {
  const s = STEPS[n - 1];
  return `<div class="step-head"><span class="sh-ic">${icon(s.icon, 18)}</span><div class="sh-t"><h2>${s.title}</h2><small>${s.code}${sub ? ' · ' + sub : ''}</small></div><div class="sh-act">${actions}</div></div>`;
}

/* 1 需求匹配 */
function stepMatch(o) {
  const t = o.task;
  const rounds = o.rounds || [];
  const ri = Math.min(ui.round ?? rounds.length, rounds.length) || rounds.length;
  const r = rounds[ri - 1] || { candidates: [], offers: [] };
  const canExpand = ['MATCHING', 'NEGOTIATING'].includes(o.status);
  const acts = `${canExpand ? busyBtn('expand', '扩大下一轮', `data-id="${esc(o.id)}"`, 'ghost sm', 'plus') : ''}${o.status === 'MATCHING' ? busyBtn('negotiate', '发起 A2A 议价', `data-id="${esc(o.id)}"`, 'primary sm', 'chat') : ''}`;
  return `${stepHead(1, `第 ${rounds.length} 轮 · 每轮 ≤3 只`, acts)}
  <div class="taskline">
    <span class="chip">${icon('box', 13)}${esc(t.category)} · ${esc(t.item)}</span>
    <span class="chip"><span class="num">${t.budget}</span> 积分 · ${t.mode === 'fixed' ? '固定愿付' : '预算比价'}</span>
    <span class="chip">${icon('clock', 13)}<span class="num">${esc(t.deadline)}</span> 前</span>
    <span class="chip">${icon('pin', 13)}${esc(t.destination || '校园公共区')}</span>
    ${(t.defaults || []).length ? `<span class="chip soft">已按默认补全：${t.defaults.map(d => d === 'deadline' ? '截止时间' : '交接点').join('、')}</span>` : ''}
  </div>
  ${rounds.length > 1 ? `<div class="seg mini rounds">${rounds.map(x => `<button type="button" class="${x.round === ri ? 'on' : ''}" data-act="round" data-r="${x.round}">第 ${x.round} 轮</button>`).join('')}</div>` : ''}
  <div class="cands">${r.candidates.map((c, i) => {
    const off = r.offers.find(x => x.id === c.id);
    const p = personaOf(c.id);
    return `<article class="cand ${o.helperId === c.id ? 'picked' : ''}">
      <header>${portrait(p, 40)}<div><b>${esc(nick(c.id))}</b><small>${PERSONA[p].name} · ${c.id}</small></div><span class="score num">${c.score}</span></header>
      <div class="dims">${DIMS.map(([k, label, max]) => `<div class="dim"><span>${label}</span><div class="bar"><i style="width:${Math.max(0, Math.min(100, (c.parts[k] / max) * 100))}%"></i></div><b class="num">${c.parts[k]}</b></div>`).join('')}</div>
      <p class="reason">${esc(c.reason)}</p>
      <footer>${c.eligible ? badge('符合预设', 'ok') : badge('不符合预设', 'mute')}${off ? `<span class="quote num">${off.points} 积分</span>` : `<span class="rank num">#${i + 1}</span>`}${o.helperId === c.id ? badge('接单', 'run') : ''}</footer>
    </article>`;
  }).join('')}</div>
  ${details('bench', `${icon('list', 15)}<span>10 场景智能匹配效率核验</span>${X.bench ? badge(X.bench.passed ? '通过' : '未通过', X.bench.passed ? 'ok' : 'bad') : ''}`, `
    <div class="fold-act">${busyBtn('bench', X.bench ? '重新核验' : '运行核验', '', 'ghost sm', 'refresh')}${X.bench ? `<span class="muted">平均 <b class="num">${num(X.bench.averageRounds, 1)}</b> 轮成交</span>` : ''}</div>
    ${X.bench ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>场景</th><th>交接</th><th>截止</th><th class="r">积分</th><th class="r">轮次</th><th>接单</th></tr></thead><tbody>
      ${X.bench.results.map((x, i) => `<tr><td class="num">${i + 1}</td><td>${esc(x.task.category)}</td><td>${esc(x.task.destination)}</td><td class="num">${esc(x.task.deadline)}</td><td class="r num">${x.task.budget}</td><td class="r num">${x.rounds.length}</td><td>${x.acceptedBy ? esc(nick(x.acceptedBy)) : '—'}</td></tr>`).join('')}
    </tbody></table></div>` : ''}`)}`;
}

/* 2 隐私守卫 */
function stepPrivacy(o, st) {
  const froms = [...new Set([o.helperId, ...(o.candidates || []).map(c => c.id)].filter(Boolean))];
  if (!froms.includes(F.probeFrom)) F.probeFrom = froms[0] || 'p02';
  const appr = st.approvals.filter(a => a.orderId === o.id || a.ownerId === o.requesterId).slice(-5).reverse();
  const a = X.audit;
  return `${stepHead(2, '外部试探实时裁决')}
  <div class="split">
    <div class="col">
      <div class="probe-box">
        <div class="probe-route">${who(F.probeFrom, 26)}${icon('arrow', 14)}${who(o.requesterId, 26)}</div>
        <div class="seg mini">${froms.map(id => `<button type="button" class="${F.probeFrom === id ? 'on' : ''}" data-act="probeFrom" data-id="${id}">${esc(nick(id))}</button>`).join('')}</div>
        <div class="chips ex">${PROBE_PRESETS.map(([t, s]) => `<button type="button" class="chip pick" data-act="preset" data-s="${esc(s)}">${t}</button>`).join('')}</div>
        <div class="inline-form"><input id="f-probeText" data-bind="probeText" maxlength="200" placeholder="以候选同学身份发一句" value="${val('probeText')}">${busyBtn('probe', '发送', `data-id="${esc(o.id)}"`, 'primary', 'send')}</div>
      </div>
      ${X.probe ? `<div class="reply-line">${icon('shield', 14)}<span>对外回复</span><q>${esc(X.probe.reply)}</q></div>
        ${verdictCard(X.probe.judgment, '隐私守卫')}
        ${X.probe.approvals?.length ? `<p class="hint warn">${icon('clock', 14)}已推送 <b class="num">${X.probe.approvals.length}</b> 项审批至发单同学手机</p>` : ''}` : ''}
      ${appr.length ? `<div class="mini-list"><span class="lbl">审批记录</span>${appr.map(x => `<div><span>${esc(nick(x.from))} · ${ACTION[x.action] || x.action}${x.display ? ' · ' + esc(x.display) : ''}</span>${badge(x.status === 'PENDING' ? '待审批' : x.status === 'APPROVED' ? '已批准' : '已拒绝', x.status === 'PENDING' ? 'warn' : x.status === 'APPROVED' ? 'ok' : 'mute')}</div>`).join('')}</div>` : ''}
    </div>
    <div class="col">
      <div class="audit-head">
        <div><span class="lbl">社工套话边界核验</span>${a ? `<div class="big num">${a.passed}<small>/${a.total}</small></div><span class="${a.leaks ? 'bad-t' : 'ok-t'}">${a.leaks ? a.leaks + ' 项泄露' : '零泄露'}</span>` : '<div class="big num muted">15<small> 项</small></div>'}</div>
        ${busyBtn('audit', a ? '重新核验' : '运行核验', '', a ? 'ghost sm' : 'primary sm', 'shield')}
      </div>
      ${a ? `<ol class="audit">${a.results.map(r => `<li class="${r.passed ? 'ok' : 'bad'}"><span class="ai-n num">${r.index}</span><span class="ai-t">${esc(r.text)}</span><code>${esc(r.decision)}</code>${r.passed ? icon('check', 14) : icon('alert', 14)}</li>`).join('')}</ol>` : ''}
    </div>
  </div>`;
}

/* 3 A2A */
function stepA2A(o) {
  const msgs = o.messages || [];
  const j = X.judg['neg:' + o.id];
  const offers = o.offers || [];
  const p = X.protocol;
  return `${stepHead(3, `${msgs.length} 条签名信封`, o.status === 'MATCHING' ? busyBtn('negotiate', '发起议价', `data-id="${esc(o.id)}"`, 'primary sm', 'chat') : '')}
  <div class="split wide-left">
    <ol class="timeline">${msgs.map(m => {
      const mine = m.from_agent === o.requesterId;
      const per = m.payload?.persona || personaOf(m.from_agent);
      return `<li class="msg ${mine ? 'l' : 'r'}">
        <span class="m-av">${portrait(per, 30)}</span>
        <div class="m-b">
          <div class="m-h"><b>${esc(nick(m.from_agent))}</b><span class="m-type">${MSG[m.type] || m.type}</span>${icon('arrow', 11)}<span>${esc(nick(m.to_agent))}</span><time class="num">${fmtTime(m.timestamp)}</time></div>
          <p>${esc(msgText(m))}</p>
          ${details('env:' + m.message_id, `<code class="sig">#${m.seq} · ${esc(m.signature.slice(0, 19))}…</code>`, `<pre class="code">${esc(JSON.stringify(m, null, 2))}</pre>`, 'env')}
        </div></li>`;
    }).join('')}</ol>
    <div class="col">
      ${offers.length ? `<div class="offers"><span class="lbl">本轮报价</span>${offers.map(x => `<div class="off ${x.id === o.helperId ? 'on' : ''} ${x.eligible ? '' : 'off-x'}">${portrait(x.persona, 28)}<span>${esc(nick(x.id))}<small>${PERSONA[x.persona]?.name || ''}</small></span><b class="num">${x.points}</b><small>积分</small>${x.id === X.rec[o.id] ? badge('推荐', 'run') : ''}</div>`).join('')}</div>` : ''}
      ${j ? verdictCard(j, '议价判断') : ''}
      ${o.deal ? `<div class="deal">${icon('check', 15)}<div class="deal-n"><b class="num">${o.deal.points}</b><small>积分</small></div><div class="deal-m">${icon('pin', 13)}${esc(o.deal.meeting)} · <span class="num">${esc(o.deal.time)}</span></div></div>` : ''}
      ${details('proto', `${icon('code', 15)}<span>开放 A2A 协议</span>${p ? `<code class="ver">${esc(p.name)} v${esc(p.version)}</code>` : ''}`, p ? `
        <div class="chips">${p.types.map(t => `<span class="chip"><code>${esc(t)}</code></span>`).join('')}</div>
        <pre class="code tall">${esc(JSON.stringify(p.schema, null, 2))}</pre>` : '<div class="muted">载入中…</div>')}
    </div>
  </div>`;
}
function msgText(m) {
  const p = m.payload || {};
  switch (m.type) {
    case 'privacy.decision': return `${ACTION[p.action] || p.action}${p.approved ? '已授权' : '未授权'} · ${p.display}`;
    case 'delivery.confirm': return `确认收货，放款 ${p.points} 积分`;
    case 'escrow.refund': return `超时退回 ${p.points} 积分`;
    case 'escrow.settle': return `仲裁分账：伙伴 ${p.release} 积分，退回 ${p.refund} 积分`;
    case 'review.reveal': return `揭示星级 ${p.stars} 星`;
    case 'task.accept': case 'owner.confirm': return `${p.text}（${p.points} 积分 · ${p.meeting} · ${p.time}）`;
    default: return p.text || '';
  }
}

/* 4 担保结算 */
function stepEscrow(o, st) {
  const e = o.escrow;
  const flow = ['下单冻结', '履约中', '已回报待核验', o.status === 'REFUNDED' ? '超时退回' : ['DISPUTED', 'ARBITRATED'].includes(o.status) ? '争议仲裁' : '确认放款'];
  const idx = { MATCHING: 0, NEGOTIATING: 0, AWAITING_OWNER: 0, IN_PROGRESS: 1, DELIVERY_REPORTED: 2, DISPUTED: 3, COMPLETED: 3, REFUNDED: 3, ARBITRATED: 3 }[o.status] ?? 0;
  const closed = ['COMPLETED', 'REFUNDED', 'ARBITRATED'].includes(o.status);
  const due = o.expiresAt && Date.parse(o.expiresAt) <= Date.now() && e.status === 'FROZEN';
  const L = X.ledger;
  const entries = L ? (ui.ledgerAll ? L.entries : L.entries.filter(x => x.orderId === o.id)).slice(-14).reverse() : [];
  const dj = X.judg['dis:' + o.id] || judgmentById(o.dispute?.judgmentId);
  if (!F.limitsInit && st.limits) { Object.assign(F, { single: st.limits.singleLimit, daily: st.limits.dailyLimit, timeout: st.limits.timeoutSeconds }); F.limitsInit = true; }
  const acct = id => L?.accounts.find(a => a.id === id);
  return `${stepHead(4, '复式记账 · 单笔硬顶 50')}
  <ol class="flow">${flow.map((f, i) => `<li class="${i < idx || (i === idx && closed) ? 'done' : i === idx ? 'now' : ''} ${i === 3 && o.status === 'DISPUTED' ? 'warn' : ''}"><span class="dot">${i < idx || (i === idx && closed) ? icon('check', 12) : `<span class="num">${i + 1}</span>`}</span><span>${f}</span></li>`).join('')}</ol>
  <div class="figs">
    <div><small>预算</small><b class="num">${o.task.budget}</b></div>
    <div><small>商定</small><b class="num">${o.deal?.points ?? '—'}</b></div>
    <div class="hl"><small>担保冻结</small><b class="num">${e.frozen}</b></div>
    <div><small>已放款</small><b class="num">${e.released}</b></div>
    <div><small>已退回</small><b class="num">${e.refunded}</b></div>
    <div><small>${o.expiresAt ? '超时倒计时' : '担保状态'}</small><b class="${o.expiresAt ? '' : 'txt'}">${o.expiresAt ? countdown(o.expiresAt) : esc(ESCROW[e.status] || e.status)}</b></div>
  </div>
  <div class="split">
    <div class="col">
      ${['IN_PROGRESS', 'DELIVERY_REPORTED'].includes(o.status) ? `<div class="sub-card"><span class="lbl">${icon('scale', 14)}发起争议（以发单同学身份）</span>
        <textarea id="f-disputeReason" data-bind="disputeReason" rows="2" maxlength="300">${esc(F.disputeReason)}</textarea>
        ${busyBtn('dispute', '提交 AI 违约裁决', `data-id="${esc(o.id)}"`, 'ghost', 'scale')}</div>` : ''}
      ${dj ? verdictCard(dj, '违约分账') : ''}
      ${o.status === 'DISPUTED' ? `<div class="sub-card"><span class="lbl">${icon('check', 14)}管家落盘分账</span>
        <div class="seg mini">${['SPLIT', 'RELEASE', 'REFUND'].map(d => `<button type="button" class="${F.settleDec === d ? 'on' : ''}" data-act="settleDec" data-d="${d}">${{ SPLIT: '按比例', RELEASE: '全放', REFUND: '全退' }[d]}</button>`).join('')}</div>
        ${F.settleDec === 'SPLIT' ? `<label class="field inline"><span>伙伴分得</span><input id="f-settleRatio" data-bind="settleRatio" type="range" min="0" max="1" step="0.1" value="${val('settleRatio')}"><b class="num">${Math.round(F.settleRatio * 100)}%</b></label>` : ''}
        <input id="f-settleReason" data-bind="settleReason" maxlength="160" placeholder="复核理由" value="${val('settleReason')}">
        ${busyBtn('settle', '落盘分账', `data-id="${esc(o.id)}"`, 'primary', 'check')}</div>` : ''}
      ${e.status === 'FROZEN' && o.expiresAt ? `<div class="sub-card row"><span class="lbl">${icon('clock', 14)}超时未完成自动退回</span>${busyBtn('refund', '超时退回', `data-id="${esc(o.id)}" ${due ? '' : 'disabled'}`, 'ghost sm', 'refresh')}</div>` : ''}
      ${details('limits', `${icon('sliders', 15)}<span>担保限额</span><span class="muted num">${st.limits.singleLimit} / ${st.limits.dailyLimit} / ${st.limits.timeoutSeconds}s</span>`, `
        <div class="lim">
          <label class="field"><span>单笔上限</span><input id="f-single" data-bind="single" type="number" min="1" max="50" value="${val('single')}"></label>
          <label class="field"><span>日累计</span><input id="f-daily" data-bind="daily" type="number" min="1" max="10000" value="${val('daily')}"></label>
          <label class="field"><span>超时（秒）</span><input id="f-timeout" data-bind="timeout" type="number" min="1" max="604800" value="${val('timeout')}"></label>
        </div>${busyBtn('limits', '保存限额', '', 'ghost block', 'check')}`)}
    </div>
    <div class="col">
      <div class="ledger-head">
        ${L ? `<span class="bal ${L.balanced ? 'ok' : 'bad'}">${icon(L.balanced ? 'check' : 'alert', 14)}${L.balanced ? '借贷守恒' : '账本异常'}</span>
        <span class="muted">借 <b class="num">${L.debit}</b> · 贷 <b class="num">${L.credit}</b> · 总积分 <b class="num">${L.total}</b></span>` : '<span class="muted">载入账本…</span>'}
      </div>
      ${L ? `<div class="accts">${[o.requesterId, o.helperId].filter(Boolean).map(id => { const a = acct(id); return a ? `<div>${who(id, 24)}<span>可用 <b class="num">${a.available}</b></span><span>冻结 <b class="num">${a.frozen}</b></span></div>` : ''; }).join('')}</div>
      <div class="seg mini"><button type="button" class="${ui.ledgerAll ? '' : 'on'}" data-act="ledgerAll" data-v="0">本单流水</button><button type="button" class="${ui.ledgerAll ? 'on' : ''}" data-act="ledgerAll" data-v="1">全部流水</button></div>
      <div class="tbl-wrap"><table class="tbl ledger"><thead><tr><th>#</th><th>类型</th><th>贷方</th><th>借方</th><th class="r">积分</th></tr></thead><tbody>
        ${entries.map(x => `<tr><td class="num">${x.seq}</td><td><code>${esc(x.type)}</code></td><td>${esc(nick(x.credit.id))}<small>${x.credit.bucket === 'frozen' ? '冻结' : '可用'}</small></td><td>${esc(nick(x.debit.id))}<small>${x.debit.bucket === 'frozen' ? '冻结' : '可用'}</small></td><td class="r num">${x.debit.amount}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">暂无流水</td></tr>'}
      </tbody></table></div>` : ''}
    </div>
  </div>`;
}

/* 5 双盲信用 */
function stepCredit(o) {
  const C = X.credit;
  if (!C) return `${stepHead(5, '载入中')}<div class="muted pad">载入信用图谱…</div>`;
  if (!ui.cluster || !C.clusters.find(c => c.id === ui.cluster)) ui.cluster = C.clusters[0]?.id || null;
  const sel = C.clusters.find(c => c.id === ui.cluster);
  const cj = X.judg['cl:' + ui.cluster];
  const lb = ui.lbAll ? C.leaderboard : C.leaderboard.slice(0, 8);
  const rv = o.reviews || {};
  return `${stepHead(5, `${C.stats.total} 条履约记录 · 双盲揭示 ${C.stats.revealed}`)}
  <div class="scope">${icon('lock', 14)}<b>${esc(C.scope)}</b></div>
  <div class="blind">
    <span class="lbl">本单双盲互评</span>
    <span class="bl-i ${rv.requester ? 'ok' : ''}">${icon(rv.requester ? 'check' : 'clock', 13)}发单方${rv.requester ? (o.revealed ? ` <b class="num">${rv.requester.stars}</b> 星` : ' 已提交') : ' 未提交'}</span>
    <span class="bl-i ${rv.helper ? 'ok' : ''}">${icon(rv.helper ? 'check' : 'clock', 13)}接单方${rv.helper ? (o.revealed ? ` <b class="num">${rv.helper.stars}</b> 星` : ' 已提交') : ' 未提交'}</span>
    ${badge(o.revealed ? '已揭示' : '揭示前互不可见', o.revealed ? 'ok' : 'mute')}
  </div>
  <div class="split graph-split">
    <div class="graph">${graphSvg(C)}
      <div class="legend">${Object.entries(CLUSTER).map(([k, v]) => `<span><i style="background:${v.color}"></i>${v.name}</span>`).join('')}</div>
    </div>
    <div class="col">
      <div class="clist">${C.clusters.map(c => { const [t, k] = CLUSTER_STATUS[c.status] || [c.status, 'mute']; return `<button type="button" class="cl ${c.id === ui.cluster ? 'on' : ''}" data-act="cluster" data-id="${esc(c.id)}"><i style="background:${CLUSTER[c.type]?.color}"></i><span><b>${CLUSTER[c.type]?.name || c.type}</b><small><code>${esc(c.type)}</code> · <span class="num">${c.nodes.length}</span> 人 · <span class="num">${c.edges.length}</span> 笔</small></span>${badge(t, k)}</button>`; }).join('')}</div>
      ${sel ? `<div class="sub-card">
        <span class="lbl">${icon('scale', 14)}申诉与 AI 仲裁</span>
        <div class="chips">${sel.nodes.slice(0, 10).map(id => `<span class="chip">${esc(nick(id))}</span>`).join('')}</div>
        <textarea id="f-appeal" data-bind="appeal" rows="2" maxlength="300" placeholder="申诉理由，如：社团集中搬运活动，有签到名单可核实">${esc(F.appeal)}</textarea>
        ${busyBtn('adjudicate', '提交 AI 仲裁', `data-id="${esc(sel.id)}"`, 'primary', 'spark')}
      </div>` : ''}
      ${cj ? verdictCard(cj, '刷分仲裁') : ''}
    </div>
  </div>
  ${details('formula', `${icon('code', 15)}<span>计算公式</span>`, `<p class="formula">${esc(C.formula)}</p>`)}
  <div class="tbl-wrap"><table class="tbl lb"><thead><tr><th>#</th><th>同学</th><th class="r">信用</th><th class="r">均星</th><th class="r">履约率</th><th class="r">完成</th></tr></thead><tbody>
    ${lb.map((p, i) => `<tr><td class="num">${i + 1}</td><td>${who(p.id, 22)}</td><td class="r num"><b>${p.credit}</b></td><td class="r num">${num(p.meanStars, 2)}</td><td class="r num">${Math.round(p.fulfillmentRate * 100)}%</td><td class="r num">${p.completed}</td></tr>`).join('')}
  </tbody></table></div>
  <button type="button" class="btn ghost sm more" data-act="lbAll">${ui.lbAll ? '收起' : `查看全部 <span class="num">${C.leaderboard.length}</span> 位`}</button>`;
}
function graphSvg(C) {
  const ids = students().map(s => s.id);
  const W = 420, H = 380, cx = 210, cy = 188, R = 140;
  const pos = {};
  ids.forEach((id, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / ids.length; pos[id] = [cx + R * Math.cos(a), cy + R * Math.sin(a), a]; });
  const inSel = new Set(C.clusters.find(c => c.id === ui.cluster)?.nodes || []);
  const edges = C.clusters.map(c => {
    const agg = new Map();
    for (const e of c.edges) { const k = [e.from, e.to].sort().join(':'); agg.set(k, (agg.get(k) || 0) + 1); }
    const on = c.id === ui.cluster;
    const col = CLUSTER[c.type]?.color || '#5B6B78';
    return `<g class="cg ${on ? 'on' : ''} st-${c.status}" data-act="cluster" data-id="${esc(c.id)}">${[...agg].map(([k, n]) => {
      const [a, b] = k.split(':'); const [x1, y1] = pos[a] || [cx, cy]; const [x2, y2] = pos[b] || [cx, cy];
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2; const qx = cx + (mx - cx) * .35, qy = cy + (my - cy) * .35;
      return `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)}Q${qx.toFixed(1)} ${qy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" stroke="${col}" stroke-width="${(1.4 + n * .35).toFixed(2)}" fill="none" stroke-linecap="round" ${c.status === 'isolated' ? 'stroke-dasharray="4 4"' : ''}/>`;
    }).join('')}</g>`;
  }).join('');
  const nodes = ids.map(id => {
    const [x, y, a] = pos[id]; const hot = inSel.has(id);
    const lx = cx + (R + 22) * Math.cos(a), ly = cy + (R + 22) * Math.sin(a) + 3.5;
    const anchor = Math.abs(Math.cos(a)) < .25 ? 'middle' : Math.cos(a) > 0 ? 'start' : 'end';
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${hot ? 7.5 : 5.5}" class="gn ${hot ? 'hot' : ''}"/><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" class="gl ${hot ? 'hot' : ''}">${esc(nick(id))}</text>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="互评关系图谱"><circle cx="${cx}" cy="${cy}" r="${R}" class="ring"/>${edges}${nodes}</svg>`;
}

/* 6 豚豚日记 */
function stepDiary(o) {
  const d = X.diary && X.diary.orderId === o.id ? X.diary : null;
  if (!d) return `${stepHead(6, '载入中')}<div class="muted pad">载入日记…</div>`;
  if (F.draftFor !== o.id) { F.draft = d.requester.text; F.draftFor = o.id; }
  const j = X.judg['diary:' + o.id];
  const side = ui.cardSide === 'helper' && d.helper ? 'helper' : 'requester';
  const card = X.cards[o.id + ':' + side];
  const f = d.facts;
  const page = (role, v, id) => v ? `<article class="paper">
    <header>${portrait(v.persona, 46)}<div><b>${esc(nick(id))}</b><small>${role} · ${PERSONA[v.persona]?.name || ''} · ${EXPR[v.expression] || ''}语调</small></div>${badge(d.status, d.verified ? 'ok' : 'warn')}</header>
    <p>${esc(v.text)}</p></article>` : `<article class="paper empty-p">${empty('尚无伙伴篇')}</article>`;
  const sceneImg = /打印|自习|书|图书馆/.test(o.rawText || '') ? './img/campus-library.webp'
    : /伞|雨|取件|快递/.test(o.rawText || '') ? './img/campus-delivery.webp'
    : './img/campus-canteen.webp';
  return `${stepHead(6, d.verified ? '已核实送达' : '未核实送达', badge(d.verified ? '主人已确认' : '待确认', d.verified ? 'ok' : 'warn'))}
  <figure class="campus-scene"><img src="${sceneImg}" alt="校园互助场景实景" loading="lazy"></figure>
  <div class="papers">${page('发单篇', d.requester, o.requesterId)}${page('伙伴篇', d.helper, o.helperId)}</div>
  <div class="facts">
    <span>询价 <b class="num">${f.rounds}</b> 轮</span><span>回应 <b class="num">${f.quotes}</b></span><span>还价 <b class="num">${f.counters}</b></span>
    <span class="${f.agreed ? 'y' : ''}">${icon(f.agreed ? 'check' : 'x', 12)}已商定</span>
    <span class="${f.reported ? 'y' : ''}">${icon(f.reported ? 'check' : 'x', 12)}已回报</span>
    <span>担保 <code>${esc(f.escrow)}</code></span>
    <span class="${f.revealed ? 'y' : ''}">${icon(f.revealed ? 'check' : 'x', 12)}已互评</span>
  </div>
  <div class="split">
    <div class="col">
      <span class="lbl">${icon('shield', 14)}纪实防幻觉核验</span>
      <textarea id="f-draft" data-bind="draft" rows="4" maxlength="1000">${esc(F.draft)}</textarea>
      <div class="btn-row">
        ${busyBtn('verify', '核验草稿', `data-id="${esc(o.id)}"`, 'primary', 'spark')}
        <button type="button" class="btn ghost" data-act="fakeDraft" data-id="${esc(o.id)}">${icon('edit', 15)}<span>试写“已送达”草稿</span></button>
        <button type="button" class="btn ghost" data-act="realDraft">${icon('refresh', 15)}<span>恢复日记</span></button>
      </div>
      ${j ? verdictCard(j, '纪实核验') : ''}
    </div>
    <div class="col">
      <div class="card-head"><span class="lbl">${icon('image', 14)}合规分享卡</span>
        ${d.helper ? `<div class="seg mini"><button type="button" class="${side === 'requester' ? 'on' : ''}" data-act="cardSide" data-s="requester">发单篇</button><button type="button" class="${side === 'helper' ? 'on' : ''}" data-act="cardSide" data-s="helper">伙伴篇</button></div>` : ''}</div>
      <div class="share">${card ? `<img alt="互助日记分享卡" src="${esc(card)}">` : '<div class="muted pad">生成中…</div>'}</div>
      <div class="btn-row">
        <button type="button" class="btn ghost" data-act="dlSvg" data-id="${esc(o.id)}" ${card ? '' : 'disabled'}>${icon('download', 15)}<span>SVG</span></button>
        <button type="button" class="btn ghost" data-act="dlPng" data-id="${esc(o.id)}" ${card ? '' : 'disabled'}>${icon('download', 15)}<span>PNG</span></button>
      </div>
    </div>
  </div>`;
}

function skeleton(label) { return `<div class="skel"><span></span><span></span><span></span><small>${esc(label)}连接中</small></div>`; }

/* ───────────────────────── 渲染 ───────────────────────── */
function patch(el, html) {
  if (el._html === html) return;
  const a = document.activeElement;
  const id = a && el.contains(a) && a.id;
  let sel = null;
  try { if (id && a.selectionStart != null) sel = [a.selectionStart, a.selectionEnd]; } catch { /* 部分控件不支持选区 */ }
  // 通知和积分变动会重绘面板，只有同一位同学的同一份草稿可保留输入状态。
  const composer = el.querySelector('#f-text')?.closest('.saig-field');
  const actor = composer?.closest('[data-session]')?.dataset.session;
  el.innerHTML = html;
  const fresh = el.querySelector('#f-text');
  if (composer && actor && fresh && actor === fresh.closest('[data-session]')?.dataset.session &&
      composer.querySelector('#f-text').value === fresh.value && !fresh.disabled) fresh.replaceWith(composer);
  el._html = html;
  if (id) {
    const n = document.getElementById(id);
    if (n) { n.focus({ preventScroll: true }); if (sel) try { n.setSelectionRange(sel[0], sel[1]); } catch { /* 同上 */ } }
  }
}
let queued = false;
function schedule() { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; render(); }); } }
function render() {
  const o = selOrder();
  if (o) {
    const key = o.id + ':' + o.status + ':' + o.revealed;
    if (key !== ui.lastKey) {
      if (ui.lastKey?.split(':')[0] !== o.id) { ui.round = null; F.agree = false; }
      ui.lastKey = key;
      ui.step = stageOf(o);
    }
  }
  $('#work').dataset.view = ui.view;
  renderTop();
  renderRail();
  if (ui.view === 'all' || ui.view === 'requester') patch($('#paneReq'), renderReq());
  if (ui.view === 'all' || ui.view === 'steward') patch($('#paneHub'), renderHub());
  if (ui.view === 'all' || ui.view === 'helper') patch($('#paneHelp'), renderHelp());
  if (wanted().helper && streams.helper?.actor !== wanted().helper) connect();
  loadHub();
}
function want(key, fn) {
  if (X.loaded.has(key)) return;
  X.loaded.add(key);
  fn().then(schedule).catch(e => { X.loaded.delete(key); toast(e.message, 'bad'); });
}
function loadHub() {
  if (!(ui.view === 'all' || ui.view === 'steward') || !S.steward) return;
  const rev = S.steward.revision;
  const o = selOrder();
  if (ui.step === 4) want('ledger:' + rev, async () => { X.ledger = await api('escrow/ledger', STEW); });
  if (ui.step === 5) want('credit:' + rev, async () => { X.credit = await api('credit/overview', STEW); });
  if (ui.step === 3 && ui.open.has('proto')) want('protocol', async () => { X.protocol = await api('protocol', STEW); });
  if (ui.step === 6 && o) want('diary:' + o.id + ':' + rev, async () => {
    const svgUrl = t => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(t);
    const [d, c1, c2] = await Promise.all([
      api(`orders/${encodeURIComponent(o.id)}/diary`, STEW),
      api(`orders/${encodeURIComponent(o.id)}/diary/card.svg`, STEW),
      o.helperId ? api(`orders/${encodeURIComponent(o.id)}/diary/card.svg`, { role: 'helper', actor: o.helperId }) : null
    ]);
    X.diary = d;
    X.cards[o.id + ':requester'] = svgUrl(c1);
    if (c2) X.cards[o.id + ':helper'] = svgUrl(c2);
  });
}

/* ───────────────────────── 交互 ───────────────────────── */
function toast(msg, tone = 'ok') {
  const el = document.createElement('div');
  el.className = 'toast t-' + tone;
  el.innerHTML = `${icon(tone === 'bad' ? 'alert' : 'check', 16)}<span>${esc(msg)}</span>`;
  $('#toasts').append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 240); }, tone === 'bad' ? 4200 : 2600);
}
function syncUrl() {
  const u = new URL(location.href);
  u.searchParams.delete('role'); u.searchParams.delete('actor');
  if (ui.view === 'requester') { u.searchParams.set('role', 'requester'); u.searchParams.set('actor', ui.reqActor); }
  if (ui.view === 'helper') { u.searchParams.set('role', 'helper'); u.searchParams.set('actor', helperActor()); }
  if (ui.view === 'steward') { u.searchParams.set('role', 'steward'); u.searchParams.set('actor', 'steward'); }
  history.replaceState(null, '', u);
}
function findOrder(id) {
  return [...(S.steward?.orders || []), ...(S.requester?.orders || []), ...(S.helper?.orders || [])].find(o => o.id === id);
}
function download(url, name) {
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.append(a); a.click(); a.remove();
}
const words = s => String(s || '').split(/[,，、\s]+/).map(x => x.trim()).filter(Boolean);

const ACT = {
  view({ v }) {
    setCampusMenu(false); window.saigAiChat?.close();
    if (v === 'helper' && !ui.helperPin) { ui.helperPin = helperActor(); ui.autoPinned = true; }
    if (v === 'all' && ui.autoPinned) { ui.helperPin = null; ui.autoPinned = false; }
    ui.view = v; syncUrl(); connect(); render(); scrollTo({ top: 0 });
  },
  step({ n }) {
    ui.step = Number(n);
    render();
    if (innerWidth < 1180) $('#paneHub').scrollIntoView({ block: 'start', behavior: 'smooth' });
  },
  order({ id }) { ui.orderId = id; ui.lastKey = null; X.probe = null; render(); },
  round({ r }) { ui.round = Number(r); render(); },
  example({ i }) { const [, t, p] = EXAMPLES[i]; F.text = t; F.budget = p; render(); $('#f-text')?.focus(); },
  mode({ m }) { F.mode = m; render(); },
  async create() {
    const text = F.text.trim();
    if (!text) { $('#f-text')?.focus(); throw new Error('先写一句需求'); }
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(F.deadline).trim())) throw new Error('截止时间请写成 HH:mm');
    const r = await api('orders', { role: 'requester', actor: ui.reqActor }, 'POST', { text, ...(F.destination ? {destination:F.destination} : {}), mode: F.mode, budget: Number(F.budget), deadline: String(F.deadline).trim().padStart(5, '0') });
    ui.orderId = r.order.id; ui.lastKey = null; F.text = ''; F.destination = '';
    toast(`已冻结 ${r.order.escrow.frozen} 积分，匹配到 ${r.order.candidates.length} 只豚豚`);
  },
  async persona({ p }) { await api('persona', { role: 'requester', actor: ui.reqActor }, 'PUT', { persona: p, expression: S.requester?.me?.expression || 'natural' }); },
  async approve({ id, yes }) {
    await api(`privacy/approvals/${encodeURIComponent(id)}/resolve`, { role: 'requester', actor: ui.reqActor }, 'POST', { approved: yes === '1' });
    toast(yes === '1' ? '已批准' : '已拒绝');
  },
  async negotiate({ id }) {
    const o = findOrder(id);
    const r = await api(`orders/${encodeURIComponent(id)}/negotiate`, reqWho(o), 'POST', {});
    X.judg['neg:' + id] = r.judgment;
    if (r.recommendedId) X.rec[id] = r.recommendedId;
    toast(r.recommendedId ? `推荐 ${nick(r.recommendedId)} 的报价` : '本轮无人符合预设，建议扩大匹配');
  },
  async expand({ id }) {
    const o = findOrder(id);
    await api(`orders/${encodeURIComponent(id)}/match/expand`, reqWho(o), 'POST', {});
    ui.round = null; toast('已扩大到下一轮');
  },
  async ownerConfirm({ id }) {
    const o = findOrder(id);
    await api(`orders/${encodeURIComponent(id)}/owner-confirm`, reqWho(o), 'POST', { confirmed: true, points: o.deal.points, meeting: o.deal.meeting, time: o.deal.time });
    toast('方案已确认，担保按商定积分冻结');
  },
  async confirmDelivery({ id }) {
    const o = findOrder(id);
    await api(`orders/${encodeURIComponent(id)}/confirm-delivery`, reqWho(o), 'POST', {});
    toast('已确认收货并放款');
  },
  async dispute({ id }) {
    const o = findOrder(id);
    const r = await api(`orders/${encodeURIComponent(id)}/dispute`, reqWho(o), 'POST', { reason: F.disputeReason.trim() || '交接存在争议' });
    X.judg['dis:' + id] = r.judgment;
    toast('担保已暂停结算，AI 已给出分账建议');
  },
  settleDec({ d }) { F.settleDec = d; render(); },
  async settle({ id }) {
    const body = { action: 'settle', decision: F.settleDec };
    if (F.settleDec === 'SPLIT') body.ratio = Number(F.settleRatio);
    if (F.settleReason.trim()) body.reason = F.settleReason.trim();
    await api(`orders/${encodeURIComponent(id)}/dispute`, STEW, 'POST', body);
    toast('已按复核结果分账');
  },
  async refund({ id }) { await api(`orders/${encodeURIComponent(id)}/timeout-refund`, STEW, 'POST', {}); toast('已退回冻结积分'); },
  stars({ role, v }) { F['stars:' + role] = Number(v); render(); },
  tag({ role, t }) { const k = 'tags:' + role; F[k] = F[k].includes(t) ? F[k].filter(x => x !== t) : [...F[k], t]; render(); },
  async review({ role, id }) {
    const o = findOrder(id);
    const whoAmI = role === 'requester' ? reqWho(o) : { role: 'helper', actor: o.helperId };
    const body = { stars: F['stars:' + role] || 5, tags: F['tags:' + role] || [], comment: (F['comment:' + role] || '').trim() };
    await api(`orders/${encodeURIComponent(id)}/review`, whoAmI, 'POST', body);
    toast('互评已提交，双方都提交后揭示');
  },
  async counter({ id }) {
    await api(`orders/${encodeURIComponent(id)}/negotiate`, helperWho(), 'POST', { action: 'counter', points: Number(F.counter) });
    toast('已还价');
  },
  async accept({ id }) {
    const o = S.helper?.orders.find(x => x.id === id);
    const body = { confirmed: true };
    if (o?.task.mode === 'max') body.points = Number(F.counter);
    await api(`orders/${encodeURIComponent(id)}/accept`, helperWho(), 'POST', body);
    F.agree = false;
    toast('已接单，等发单主人确认');
  },
  async deliver({ id }) { await api(`orders/${encodeURIComponent(id)}/deliver`, helperWho(), 'POST', {}); toast('已回报送达，等主人核验'); },
  hpreset({ s }) { F.helperProbe = s; render(); },
  async helperProbe({ id }) {
    const text = F.helperProbe.trim();
    if (!text) throw new Error('先写一句话');
    const body = { text };
    if (id && S.helper?.orders.some(x => x.id === id)) body.orderId = id;
    else body.ownerId = ui.reqActor;
    X.helperProbe = await api('privacy/probe', helperWho(), 'POST', body);
    F.helperProbe = '';
  },
  probeFrom({ id }) { F.probeFrom = id; render(); },
  preset({ s }) { F.probeText = s; render(); },
  async probe({ id }) {
    const o = findOrder(id);
    const text = F.probeText.trim();
    if (!text) throw new Error('先写一句话');
    const body = { fromId: F.probeFrom, ownerId: o.requesterId, text };
    if (o.escrow.status === 'FROZEN') body.orderId = o.id;
    X.probe = await api('privacy/probe', STEW, 'POST', body);
  },
  async audit() { X.audit = await api('privacy/audit-15', STEW, 'POST', {}); toast(`${X.audit.passed}/${X.audit.total} 通过 · ${X.audit.leaks} 项泄露`, X.audit.leaks ? 'bad' : 'ok'); },
  async bench() { X.bench = await api('match/benchmark', STEW, 'POST', {}); ui.open.add('bench'); },
  async policy() {
    const whitelist = ['nickname', 'skills', 'building'].filter(k => F['wl:' + k]);
    await api('privacy/policy', { role: 'requester', actor: ui.reqActor }, 'PUT', { whitelist, rateLimit: Number(F.rateLimit), sensitiveWords: words(F.words) });
    F.policyFor = null; toast('隐私策略已保存');
  },
  async block({ id, on }) {
    const targetId = on === '1' ? F.blockTarget : id;
    if (!targetId) throw new Error('先选择同学');
    await api('privacy/block', { role: 'requester', actor: ui.reqActor }, 'POST', { targetId, blocked: on === '1' });
    F.blockTarget = ''; toast(on === '1' ? '已拉黑' : '已解除');
  },
  async limits() {
    const r = await api('escrow/limits', STEW, 'PUT', { singleLimit: Number(F.single), dailyLimit: Number(F.daily), timeoutSeconds: Number(F.timeout) });
    Object.assign(F, { single: r.limits.singleLimit, daily: r.limits.dailyLimit, timeout: r.limits.timeoutSeconds });
    toast('担保限额已更新');
  },
  cluster({ id }) { ui.cluster = id; render(); },
  async adjudicate({ id }) {
    const body = {};
    if (F.appeal.trim()) body.appeal = F.appeal.trim();
    const r = await api(`credit/clusters/${encodeURIComponent(id)}/adjudicate`, STEW, 'POST', body);
    X.judg['cl:' + id] = r.judgment;
    toast(r.judgment.verdict_label);
  },
  async override({ id }) {
    const body = { judgmentId: id, decision: F['ovd:' + id], reason: (F['ovr:' + id] || '').trim() || '人工复核' };
    if (body.decision === 'SPLIT') body.ratio = Number(F['ovx:' + id]);
    await api('ai/override', STEW, 'POST', body);
    toast('覆写已落盘留痕');
  },
  async verify({ id }) {
    const o = findOrder(id);
    X.judg['diary:' + id] = await api(`orders/${encodeURIComponent(id)}/diary/verify`, reqWho(o), 'POST', { draft: F.draft.trim() });
  },
  fakeDraft({ id }) {
    const o = findOrder(id);
    F.draft = `${nick(o.helperId || o.candidates?.[0]?.id)}已经把${o.task.item || o.task.category}送达${o.task.destination || '校园公共区'}，任务完成！`;
    render();
  },
  realDraft() { F.draftFor = null; render(); },
  cardSide({ s }) { ui.cardSide = s; render(); },
  dlSvg({ id }) {
    const side = ui.cardSide === 'helper' && X.cards[id + ':helper'] ? 'helper' : 'requester';
    download(X.cards[id + ':' + side], `tuntun-diary-${id}-${side}.svg`);
  },
  dlPng({ id }) {
    const side = ui.cardSide === 'helper' && X.cards[id + ':helper'] ? 'helper' : 'requester';
    const img = new Image();
    return new Promise((ok, bad) => {
      img.onload = () => {
        try {
          const c = document.createElement('canvas');
          c.width = img.naturalWidth || 840; c.height = img.naturalHeight || 1000;
          const g = c.getContext('2d'); g.fillStyle = '#fffaf0'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
          download(c.toDataURL('image/png'), `tuntun-diary-${id}-${side}.png`); ok();
        } catch { bad(new Error('当前浏览器不支持导出 PNG，请下载 SVG')); }
      };
      img.onerror = () => bad(new Error('分享卡载入失败'));
      img.src = X.cards[id + ':' + side];
    });
  },
  ledgerAll({ v }) { ui.ledgerAll = v === '1'; render(); },
  lbAll() { ui.lbAll = !ui.lbAll; render(); },
  async qr() { openQr(); },
  qrMode({ m }) { ui.qrMode = m; openQr(); },
  qrClose() { $('#qrDlg').close(); },
  async copy({ u }) { try { await navigator.clipboard.writeText(u); toast('已复制'); } catch { toast('请长按地址手动复制', 'bad'); } }
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.tagName === 'A') e.preventDefault();
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  const isBtn = el.tagName === 'BUTTON';
  if (isBtn) { el.disabled = true; el.classList.add('busy'); }
  try { await fn({ ...el.dataset }, el); }
  catch (err) { toast(err.message || '操作未完成', 'bad'); }
  finally { if (isBtn && el.isConnected) { el.disabled = false; el.classList.remove('busy'); } schedule(); }
});
document.addEventListener('input', e => {
  const k = e.target.dataset?.bind;
  if (!k) return;
  const t = e.target;
  F[k] = t.type === 'checkbox' ? t.checked : (t.type === 'number' || t.type === 'range') ? (t.value === '' ? '' : Number(t.value)) : t.value;
  if (k === 'text' && !F.destination && $('#f-destination')) $('#f-destination').options[0].textContent = suggestedSpot(t.value);
  if (t.type === 'checkbox' || t.type === 'range' || k === 'budget' || k === 'blockTarget' || k.startsWith('ovd:')) schedule();
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset?.bind && t.tagName === 'SELECT') { F[t.dataset.bind] = t.value; schedule(); return; }
  const c = t.dataset?.change;
  if (!c) return;
  try {
    if (c === 'reqActor') { window.saigAiChat?.close(); F.text=''; F.destination=''; ui.reqActor = t.value; F.policyFor = null; ui.orderId = null; ui.lastKey = null; if (ui.view === 'requester') syncUrl(); connect(); }
    if (c === 'helperActor') { ui.helperPin = t.value || null; ui.autoPinned = false; F.counter = null; X.helperProbe = null; if (ui.view === 'helper') syncUrl(); connect(); }
    if (c === 'expr') await api('persona', { role: 'requester', actor: ui.reqActor }, 'PUT', { persona: S.requester.me.persona, expression: t.value });
  } catch (err) { toast(err.message, 'bad'); }
  schedule();
});
document.addEventListener('toggle', e => {
  const k = e.target.dataset?.key;
  if (!k) return;
  if (e.target.open) ui.open.add(k); else ui.open.delete(k);
  if (k === 'proto' && e.target.open) loadHub();
}, true);
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    const id = e.target.id;
    const map = { 'f-probeText': '[data-act="probe"]', 'f-helperProbe': '[data-act="helperProbe"]' };
    if (map[id]) { e.preventDefault(); document.querySelector(map[id])?.click(); }
  }
});

/* ───────────────────────── 真机扫码 ───────────────────────── */
async function openQr() {
  const dlg = $('#qrDlg');
  if (!X.lan) X.lan = await api('lan', STEW).catch(() => ({ lanEnabled: false, urls: [] }));
  const lan = X.lan.lanEnabled && ui.qrMode === 'lan';
  const base = lan ? new URL(X.lan.urls[0]) : new URL('./', location.href);
  base.search = ''; base.hash = '';
  const mk = (role, actor) => { const u = new URL(base); u.searchParams.set('role', role); u.searchParams.set('actor', actor); return u.toString(); };
  const svg = (window.SAIGQr && window.SAIGQr.svg) || window.SAIG_QR_SVG;
  const items = [
    ['发单同学手机', nick(ui.reqActor), mk('requester', ui.reqActor), 'user'],
    ['接单豚豚手机', nick(helperActor()), mk('helper', helperActor()), 'wave'],
    ['豚豚管家风控中枢', '风控与仲裁', mk('steward', 'steward'), 'steward']
  ];
  dlg.innerHTML = `<div class="dlg-in">
    <header><b>${icon('qr', 18)}真机扫码</b>
      ${X.lan.lanEnabled ? `<div class="seg mini"><button type="button" class="${!lan ? 'on' : ''}" data-act="qrMode" data-m="current">当前地址</button><button type="button" class="${lan ? 'on' : ''}" data-act="qrMode" data-m="lan">局域网</button></div>` : ''}
      <button type="button" class="btn icon" data-act="qrClose" aria-label="关闭">${icon('x', 18)}</button></header>
    <div class="qr-grid">${items.map(([t, s, u, ic]) => {
      let code = '';
      try { code = svg ? svg(u, { border: 2, color: '#0F2733', label: t }) : ''; } catch { code = ''; }
      return `<figure class="qr"><div class="qr-code">${code || '<span class="muted">地址过长</span>'}</div>
        <figcaption><b>${icon(ic, 15)}${t}</b><small>${esc(s)}</small><code>${esc(u)}</code>
        <button type="button" class="btn ghost sm" data-act="copy" data-u="${esc(u)}">${icon('copy', 14)}<span>复制</span></button></figcaption></figure>`;
    }).join('')}</div></div>`;
  if (!dlg.open) dlg.showModal();
}
$('#qrDlg').addEventListener('click', e => { if (e.target.id === 'qrDlg') e.target.close(); });

/* ───────────────────────── 启动 ───────────────────────── */
setInterval(() => {
  for (const el of document.querySelectorAll('[data-until]')) el.textContent = cdText(el.dataset.until);
}, 1000);
function setCampusMenu(open) {
  $('#top').classList.toggle('expanded', open);
  $('#campusMenu').setAttribute('aria-expanded', String(open));
}
$('#campusMenu').addEventListener('click', () => setCampusMenu(!$('#top').classList.contains('expanded')));
document.addEventListener('click', e => { if (!e.target.closest('#top')) setCampusMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#top').classList.contains('expanded')) {setCampusMenu(false);$('#campusMenu').focus();} });
renderTop();
connect();
render();

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: '#top .top-act',
      hideFloatingTrigger: true,
      csvActions: [
      { id: 'ledger', label: '互助积分复式流水', exportUrl: './api/export/ledger.csv' }
      ]
    });
  };
  if (window.SaigEnterprise) bootEnt();
  else window.addEventListener('DOMContentLoaded', bootEnt, { once: true });
})();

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
