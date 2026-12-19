import { scanLocal } from './scan/local.mjs';
import './dialogue.js';
// 陶仙居 · AI 智慧餐饮门店经营系统 —— 顾客手机端 + 店长工作台，同一账本经 SSE 实时联动。
// 所有请求使用相对路径 ./api/...，兼容网关子路径；无内联脚本、无外链资源。
import {labelPNG} from './label.js';
import {installDesk} from './desk.js';
import { icon, logoSvg, sealSvg, dishArt } from './art.js';

/* ================= 基础工具 ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const yuan = c => (Math.round(c || 0) / 100).toFixed(2);
const money = c => '¥' + yuan(c);
const pct = n => Math.round((n || 0) * 1000) / 10 + '%';
const hm = iso => iso ? new Date(iso).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
const md = iso => iso ? new Date(iso).toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' }) : '';
const shortId = id => String(id || '').replace(/^O/, '').slice(-6).toUpperCase();
const scope='txj.'+new URL('./',location.href).pathname+'.';
const ls = {
  get(k, d) { try { const v = localStorage.getItem(scope + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { v === undefined || v === null ? localStorage.removeItem(scope + k) : localStorage.setItem(scope + k, JSON.stringify(v)); } catch { /* 隐私模式 */ } }
};

const uuid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(24)),x=>x.toString(16).padStart(2,'0')).join('');
const diner=ls.get('diner')||uuid();
ls.set('diner',diner);
const writes=new Map();
const params = new URLSearchParams(location.search);
const ROLE_LOCK = ['customer', 'owner'].includes(params.get('role')) ? params.get('role') : null;
const tableParam = (params.get('table') || '').toUpperCase();

const AVOID = {
  spicy: ['免辣', '辛辣'], scallion: ['免葱', '葱'], garlic: ['免蒜', '蒜'], cilantro: ['免香菜', '香菜'],
  egg: ['忌蛋', '蛋类'], peanut: ['忌花生', '花生/坚果'], seafood: ['忌海鲜', '海鲜/水产'], shrimp: ['忌虾', '虾类'],
  fish: ['忌鱼', '鱼/鱼籽'], pork: ['忌猪肉', '猪肉'], beef: ['忌牛肉', '牛肉'], soy: ['忌豆制品', '豆制品'],
  sesame: ['忌芝麻', '芝麻'], alcohol: ['忌酒', '酒精'], ginger: ['免姜', '姜'], dairy: ['忌乳制品', '乳制品']
};
const AVOID_CHIPS = ['spicy', 'scallion', 'garlic', 'cilantro', 'egg', 'peanut', 'fish', 'shrimp', 'seafood', 'pork', 'beef', 'soy', 'sesame', 'alcohol'];
const NOTE_AVOID = { '免辣': ['spicy'], '免葱蒜': ['scallion', 'garlic'] };
const tableLabel=no=>esc(no)+(no==='外带区'?'':' 桌');
const orderLabel=o=>o.voidedAt?'已整单退菜':o.rejectedAt?'未接单':o.awaitingApproval?'待接单':STATUS[o.status]||'待核对';
const operation=v=>({REJECT:'驳回',MANUAL:'转人工',ACCEPT:'采纳',AUTO_BOOK_KEEP:'记账',NEED_VERIFY:'核对流水',INCREASE_PREP:'增加备料',HOLD_PREP:'维持备量',AUTO_REPLY_PRAISE:'好评回复',AUTO_REPLY_IMPROVE:'建议回复',ESCALATE_SAFETY:'卫生核查',SEND_COUPON:'授权回访',SKIP_NO_CONSENT:'未授权',AUTO_APPROVE:'通过',AUTO_REWRITE:'调整文案',BLOCK_VIOLATION:'拦截',AUTO_RECOMMEND:'配餐'})[String(v).split(':')[0]]||'已记录';
const STATUS = { pending: '已派厨', preparing: '制作中', ready: '可取餐', completed: '已完成' };
const NEXT = { pending: ['preparing', '开始制作'], preparing: ['ready', '出餐完成'], ready: ['completed', '顾客已取餐'] };
const RISK = {
  unit_price: '单价异常', missing_data: '信息待补', no_feasible_set: '无可行组合', urgent: '紧急差评', consent_gate: '授权闸门',
  extreme: '极限词', efficacy: '功效宣传', fake_review: '虚假评价', refund: '赔付承诺', cashback: '返现诱导', pii: '个人信息', price: '标价不符'
};
const SEG = {
  vip: ['高频熟客', '#B84327'], regular: ['回头客', '#B88635'], birthday: ['生日月', '#D08A5A'],
  new: ['新客', '#7E9A6A'], sleeping: ['沉睡老客', '#A69B8B']
};
const WEATHER = [['sunny', '晴', 'sun'], ['cloudy', '多云', 'cloud'], ['rainy', '雨', 'rain'], ['cold', '降温', 'cold'], ['hot', '高温', 'hot']];
const THEMES = [['paper_vermilion', '宣纸朱砂'], ['ink_gold', '墨底金字'], ['warm_brass', '黄铜暖调']];
const TONES = [['sincere', '诚恳'], ['warm', '温和'], ['concise', '简洁']];
const VOICE_SAMPLES = [
  '堂食鱼子炸江面三十二碗，热甘面十五碗，鲁蛋二十个',
  '进了五花漏二十斤花了四百二，鲜面调三十斤一百三十五块',
  '美团外卖酸眉汤八杯，进牛南十斤每斤四十五块'
];
const MODULES = [['17', '点单后厨', 'pot'], ['18', '记账备料', 'receipt'], ['19', '评价回复', 'message'], ['20', '海报图文', 'image'], ['21', '老客复购', 'users']];

/* ================= 状态 ================= */
const S = {
  mode: ROLE_LOCK || ls.get('mode', 'dual'),
  table: /^(?:[A-Z]?\d{1,2}|外带区)$/.test(tableParam) ? tableParam : ls.get('table', 'A3'),
  memberId: ls.get('member', null),
  elder: ls.get('elder', false),
  cust: null, own: null, rev: 0, live: 'off', lastSummary: '',
  cart: new Map(), dining: tableParam==='外带区'?'takeout':'dine_in', notes: new Set(), avoid: new Set(), couponId: null,
  ctab: 'menu', cat: null, rec: null, recDismissed: false, sheet: null, ticket: null, reviewSent: null,
  otab: ls.get('otab', '17'), kfilter: 'active', editDish: null, menuErr: {},
  voice: null, voiceErr: null, report: 'daily', fc: null, ovr: {},
  rvFilter: 'urgent', rvSel: null, rvJudge: {}, rvErr: {},
  posterSel: 'poster-a2-1', pcLoaded: null, audit: null, auditErr: null,
  lpSeg: 'all', plan: null, sendRes: {}, memFilter: 'all', picked: new Set(),
  f: {}, busy: {}, vdOpen: null, overridden: {}, qrTable: null, seenOrders: null, orderStatus: {}
};
if (S.table) ls.set('table', S.table);

/* ================= 接口 ================= */
async function api(path, { method = 'GET', body, role = 'customer' } = {}) {
  const headers={'X-Role':role};
  const encoded=body?JSON.stringify(body):undefined;
  const op=role+method+path+encoded;
  if (body) {
    headers['Content-Type']='application/json';
    if(!writes.has(op))writes.set(op,uuid());
    headers['Idempotency-Key']=writes.get(op);
  }
  if(role==='customer')headers['X-Diner-Key']=diner;
  const send=role==='owner' && window.SaigEnterprise?window.SaigEnterprise.authorizedFetch:fetch;
  // 品牌站用本域 Cookie 定位演示门店，入口会剥离它。独立部署仍隔离顾客和店员会话。
  const credentials = role === 'customer' && document.documentElement.dataset.product !== 'T03' ? 'omit' : 'same-origin';
  const res = await send('./api/' + path, {method,cache:'no-store',headers,body:encoded,credentials});
  let data = {};
  try { data = await res.json(); } catch { /* 非 JSON */ }
  // 可能已出单但只收到半份回执。让顾客按原编号重试，收到匹配的小票再清空购物车。
  if (method === 'POST' && path === 'orders' && res.ok &&
      (!data?.order?.id || data.ticket?.orderId !== data.order.id)) {
    throw new Error('下单回执未收全，请保留原订单重试。');
  }
  if (res.status < 500) writes.delete(op);
  if (!res.ok || data.ok === false) {
    const err = new Error(data.error || '请求未完成，请重试');
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}
const owner = (path, body, method = 'POST') => api(path, { method, body, role: 'owner' });
const guest = (path, body, method = 'POST') => api(path, { method, body, role: 'customer' });

function effMode() {
  if (ROLE_LOCK) return ROLE_LOCK;
  if (S.mode === 'dual' && innerWidth <= 960) return 'customer';
  return S.mode;
}
const showsCustomer = () => effMode() !== 'owner';
const showsOwner = () => effMode() !== 'customer';

async function loadCustomer() {
  const q = new URLSearchParams({ role: 'customer', table: S.table });
  if (S.memberId) q.set('memberId', S.memberId);
  const d = await api('state?' + q, { role: 'customer' });
  if (S.cust && d.revision < S.cust.revision) return;
  if (S.memberId && !d.activeMember) { S.memberId = null; ls.set('member', null); }
  trackOrderStatus(d.myOrders || []);
  if (S.cust && S.cart.size && cartTotals(S.cust).pay !== cartTotals(d).pay) {
    S.amountChanged = true;
    toast('菜价或优惠已变，请核对新金额', 'err');
  }
  if (S.rec && !S.recDismissed) {
    const r = S.rec.recommendation, box = dishById(d, 'box');
    if (r.items.some(i => {
      const x = dishById(d, i.itemId);
      return !x || x.soldOut || x.name !== i.name || x.priceCents !== i.unitPriceCents || (x.stock != null && x.stock < i.qty);
    }) || (r.boxQty && (!box || box.soldOut || (box.stock!=null && box.stock < r.boxQty) || box.priceCents * r.boxQty !== r.boxTotalCents))) {
      S.recDismissed = true;
      spokenLines.delete('ask');
      toast('菜价或余量有变，请重新配餐', 'err');
    }
  }
  S.cust = d;
  S.rev = Math.max(S.rev, d.revision);
}
async function loadOwner() {
  if (ROLE_LOCK === 'customer') return;
  let d;
  try{d=await api('state?role=owner',{role:'owner'});}
  catch(e){
    if([401,403].includes(e.status)){S.own=null;S.locked=true;return;}
    throw e;
  }
  S.locked=false;
  if(d.role==='staff'||d.role==='kitchen')S.otab='17';
  if (S.own && d.revision < S.own.revision) return;
  S.own = d;
  if(d.members) {
    const allowed=new Set(d.members.filter(m=>m.consent&&m.status==='active').map(m=>m.id));
    for(const id of S.picked)if(!allowed.has(id))S.picked.delete(id);
    if(S.plan?.plan.memberIds.some(id=>!allowed.has(id)))S.plan=null;
  }
  S.rev = Math.max(S.rev, d.revision);
  if (S.otab === '20') ensurePosters();
  if (S.otab === '18') loadAdvice(d);
}
async function loadAdvice(d) {
  if (d?.role!=='owner') return;
  try {
    const r=await api('forecast/advice',{role:'owner'});
    if (S.own===d && d.revision===r.revision && r.date===d.forecast.date && d.prepAdvice!==r.text) {
      d.prepAdvice=r.text;
      const node=document.querySelector('.prep-note');
      if(node)node.textContent=r.text;
    }
  } catch { /* 账本已随页面返回，离线保留本地备料建议。 */ }
}
let refreshTimer = 0;
function refresh(now) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    try {
      await Promise.all([showsCustomer() ? loadCustomer() : null, showsOwner() ? loadOwner() : null]);
    } catch (e) { toast(e.message, 'err'); }
    render();
  }, now ? 0 : 90);
}

function trackOrderStatus(orders) {
  for (const o of orders) {
    const prev = S.orderStatus[o.id];
    if (prev && prev !== o.status && showsCustomer() && (o.status === 'ready' || o.status === 'preparing'))
      toast(tableLabel(o.tableNo) + ' · ' + (o.status === 'ready' ? '餐已做好，请取餐' : '后厨开始制作'), 'ok', 'bell');
    S.orderStatus[o.id] = o.status;
  }
}

/* ================= 实时同步：SSE + 轮询兜底 ================= */
let pollTimer = 0;
function startPoll() {
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    try {
      const h = await api('health', { role: ROLE_LOCK || 'customer' });
      if (h.revision > S.rev) { S.rev = h.revision; refresh(true); }
    } catch { /* 网络抖动，下一轮再试 */ }
  }, 1250);
}
function stopPoll() { clearInterval(pollTimer); pollTimer = 0; }
function connect() {
  if (!('EventSource' in window)) { S.live = 'poll'; startPoll(); renderLive(); return; }
  const es = new EventSource('./api/events?role=' + (ROLE_LOCK || (showsOwner() ? 'owner' : 'customer')));
  es.addEventListener('connected', e => {
    S.live = 'on'; stopPoll();
    try { const d = JSON.parse(e.data); if (d.revision > S.rev) refresh(true); } catch { /* 忽略 */ }
    renderLive();
  });
  es.addEventListener('update', e => {
    let ev = {};
    try { ev = JSON.parse(e.data); } catch { return; }
    S.lastSummary = ev.summary || '';
    if (!S.cust || ev.revision>S.cust.revision || !S.own || ev.revision>S.own.revision) refresh();
    renderLive();
  });
  es.onerror = () => { S.live = 'poll'; startPoll(); renderLive(); };
}

/* ================= 渲染核心：保留焦点与滚动 ================= */
function patch(el, html) {
  const scrolls = {};
  el.querySelectorAll('[data-scroll]').forEach(n => { scrolls[n.dataset.scroll] = n.scrollTop; });
  const a = document.activeElement;
  const key = a && el.contains(a) && a.dataset ? a.dataset.bind : null;
  const sel = key && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null;
  // 桌号和角色不变时，保留正在输入的语句及麦克风状态。
  const scope = el.id === 'cx' ? [S.mode,S.ctab,S.table,S.memberId].join('|') : [S.mode,S.own?.role,S.otab,S.rvSel,S.editDish,S.posterSel].join('|');
  const previous = el.dataset.formScope === scope
    ? [...el.querySelectorAll('.saig-field > [data-bind]')].filter(n => n.closest('.saig-field[data-mode]') || n === a)
    : [];
  el.innerHTML = html;
  el.dataset.formScope = scope;
  for (const input of previous) {
    const fresh = el.querySelector('[data-bind="' + CSS.escape(input.dataset.bind) + '"]');
    if (!fresh || fresh.disabled || fresh.readOnly || input.tagName !== fresh.tagName) continue;
    const oldField = input.closest('.saig-field');
    if (input.value !== fresh.value && !oldField.hasAttribute('data-mode')) continue;
    oldField.querySelector('[data-act="recommend"]')?.remove();
    fresh.replaceWith(oldField);
  }
  el.querySelectorAll('[data-scroll]').forEach(n => { if (scrolls[n.dataset.scroll]) n.scrollTop = scrolls[n.dataset.scroll]; });
  if (key) {
    const n = el.querySelector('[data-bind="' + CSS.escape(key) + '"]');
    if (n) { n.focus({ preventScroll: true }); if (sel && n.setSelectionRange) try { n.setSelectionRange(sel[0], sel[1]); } catch { /* 非文本 */ } }
  }
}
let raf = 0;
function render() {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; renderTop(); renderCx(); renderWs(); attachTalk(); });
}
const val = (k, d = '') => S.f[k] ?? d;
const pressed = b => ' aria-pressed="' + (b ? 'true' : 'false') + '"';
const busy = k => S.busy[k] ? ' disabled' : '';

function toast(msg, kind = 'ok', ic = kind === 'err' ? 'alert' : 'check') {
  const host = $('#toasts');
  const t = document.createElement('div');
  t.className = 'toast' + (kind === 'err' ? ' err' : '');
  t.innerHTML = icon(ic) + '<span>' + esc(msg) + '</span>';
  if(host.lastElementChild?.textContent===t.textContent)host.lastElementChild.remove();
  host.appendChild(t);
  while (host.children.length > 3) host.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 240); }, 2800);
}

async function run(key, fn) {
  if (S.busy[key]) return;
  S.busy[key] = true; render();
  try { await fn(); } catch (e) { if(key==='voice'||key==='rec')window.ShopTalk.end(); toast(e.message || '操作未完成', 'err'); console.warn(key, e); }
  finally { S.busy[key] = false; render(); }
}

/* ================= 顶栏 ================= */
function renderTop() {
  const eff = effMode();
  document.body.className = 'mode-' + eff + (ROLE_LOCK ? ' role-' + ROLE_LOCK : '');
  $('#brandMark').innerHTML || ($('#brandMark').innerHTML = logoSvg());
  const m = $('#modes');
  let h = '';
  if (!ROLE_LOCK) {
    h += `<button data-act="mode" data-mode="dual" class="lbl-dual" aria-label="点单与后厨"${pressed(eff === 'dual')}>${icon('split')}<span class="txt">点单与后厨</span></button>`;
    h += `<button data-act="mode" data-mode="customer" aria-label="顾客点单"${pressed(eff === 'customer')}>${icon('phone')}<span class="txt">顾客点单</span></button>`;
    h += `<button data-act="mode" data-mode="owner" aria-label="店长工作台"${pressed(eff === 'owner')}>${icon('monitor')}<span class="txt">店长工作台</span></button>`;
  }
  if (h) h=`<details class="view-picker"><summary>${icon('split')}切换视图</summary><div>${h}</div></details>`;
  h += `<button data-act="qr" aria-label="桌台二维码" aria-pressed="false">${icon('qr')}<span class="txt">桌台码</span></button>`;
  if (m.dataset.h !== h) { m.innerHTML = h; m.dataset.h = h; }
  renderLive();
  const cap = $('#cap');
  if (cap) cap.innerHTML = icon('phone') + '顾客手机 · ' + tableLabel(S.table);
}
function renderLive() {
  const el = $('#live');
  if (!el) return;
  el.className = 'live ' + S.live;
  el.hidden=S.live!=='poll';
  const txt=el.hidden?'':'连接中断，正在重试';
  el.innerHTML = `<i class="dot"></i><span>${txt}</span>`;
}

/* ================= AI 裁决卡 ================= */
function verdict(j, { key, targetType, targetId, role = 'owner', onDismiss } = {}) {
  if (!j) return '';
  const conf = Number.isFinite(j.confidence) ? Math.max(0, Math.min(1, j.confidence)) : null;
  const remote = j.model_source && j.model_source !== 'local-reasoning-engine';
  const ov = S.overridden[key];
  const flags = (j.risk_flags || []).map(f => `<span class="risk">${esc(RISK[f] || '需要关注')}</span>`).join('');
  const ev = (j.evidence || []).filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('');
  const state = ov ? `<span class="st ink">已人工${ov.accept ? '确认' : '改判'}</span>` :
    j.needs_human_review ? '<span class="st pending">待人工复核</span>' : j.auto_executed ? '<span class="st ready">已自动执行</span>' : '<span class="st muted">仅预览</span>';
  let foot = `${state}<span class="sp"></span>`;
  if (role === 'owner' && !ov) {
    foot += `<button class="btn sm ghost" data-act="vd-accept" data-k="${esc(key)}">${icon('check')}采纳</button>`;
    foot += `<button class="btn sm" data-act="vd-open" data-k="${esc(key)}">${icon('edit')}人工改判</button>`;
  } else if (role === 'customer' && onDismiss) {
    foot += `<button class="btn sm ghost" data-act="${onDismiss}">${icon('undo')}不采用，自己选</button>`;
  }
  if (ov) foot += `<span class="muted">${esc(ov.label)}${ov.reason ? ' · ' + esc(ov.reason) : ''}</span>`;
  VD[key] = { j, targetType, targetId };
  let form = '';
  if (S.vdOpen === key && !ov) {
    const d = val('ov.d.' + key, 'REJECT');
    form = `<div class="ovr"><div class="seg">${[['REJECT', '驳回 AI 结论'], ['MANUAL', '改为人工处理'], ['ACCEPT', '确认采纳']].map(([k, l]) =>
      `<button data-act="ov-pick" data-k="${esc(key)}" data-v="${k}"${pressed(d === k)}>${l}</button>`).join('')}</div>
      <input class="inp" data-bind="ov.r.${esc(key)}" maxlength="120" placeholder="改判原因（将写入审计留痕）" value="${esc(val('ov.r.' + key))}">
      <div class="row"><span class="sp"></span><button class="btn sm ghost" data-act="vd-close">取消</button><button class="btn sm ink" data-act="vd-submit" data-k="${esc(key)}"${busy('ov' + key)}>${icon('shield')}提交改判</button></div></div>`;
  }
  return `<div class="vd${ov && !ov.accept ? ' overridden' : ''}"><div class="vd-h">${icon('spark')}<b>${esc(j.verdict_label || 'AI 裁决')}</b>
    <span class="src${remote ? ' remote' : ''}">${remote?'在线建议':'店内分析'}</span></div>
    <div class="vd-b">${conf==null?"":`<div class="conf"><span>置信度</span><div class="bar"><i style="transform:scaleX(${conf.toFixed(3)})"></i></div><b class="num">${Math.round(conf * 100)}%</b></div>`}
    ${j.reasoning ? `<p>${esc(j.reasoning)}</p>` : ''}<div class="ev">${flags}${ev}</div>
    ${j.suggested_action ? `<p class="reason">建议：${esc(j.suggested_action)}</p>` : ''}</div>
    <div class="vd-f">${foot}</div>${form}</div>`;
}
const VD = {};

/* ================= 顾客端 ================= */
const menuOf = d => (d?.menu || []).filter(x => !x.system);
const dishById = (d, id) => (d?.menu || []).find(x => x.id === id);
const conflicts = d => (d.allergens || []).filter(k => S.avoid.has(k) || [...S.notes].some(n => (NOTE_AVOID[n] || []).includes(k)));
function cartTotals(d) {
  let sub = 0, box = 0, count = 0;
  const boxItem = dishById(d, 'box');
  for (const [id, q] of S.cart) {
    const it = dishById(d, id);
    if (!it) continue;
    sub += it.priceCents * q; count += q;
    if (S.dining === 'takeout' && it.box) box += q;
  }
  const boxCents = box * (boxItem?.priceCents || 0);
  const total = sub + boxCents;
  const c = (d?.couponsForMember || []).find(x => x.id === S.couponId);
  const disc = c && total >= c.minSpend * 100 ? Math.round(c.discountAmount * 100) : 0;
  return { sub, box, boxCents, total, disc, pay: total - disc, count, coupon: disc ? c : null };
}

function renderCx() {
  const el = $('#cx');
  if (!el || !showsCustomer()) return;
  const d = S.cust;
  if (!d) return;
  el.classList.toggle('elder', !!S.elder);
  const t = cartTotals(d);
  const myCount = (d.myOrders || []).filter(o => o.status !== 'completed').length;
  let body = '';
  if (S.ctab === 'menu') body = cxMenu(d);
  if (S.ctab === 'orders') body = cxOrders(d);
  if (S.ctab === 'review') body = cxReview(d);
  if (S.ctab === 'member') body = cxMember(d);
  const head = `<div class="cx-h">${logoSvg()}<div class="cx-t"><b>${esc(d.shop?.name || '陶仙居')}</b><span>${tableLabel(S.table)} · ${S.dining === 'takeout' ? '打包带走' : '堂食'}</span></div>
    <button class="pill" data-act="elder"${pressed(S.elder)} aria-label="长辈大字模式">${icon('text')}大字</button></div>`;
  const cart = S.ctab === 'menu' ? `<div class="cartbar${t.count ? '' : ' empty'}"><div class="sum">${icon('bag')} <b class="num">${money(t.total)}</b><span>已选 ${t.count} 份</span></div>
    <button class="btn pri" data-act="sheet" data-v="cart">去下单${icon('arrow')}</button></div>` : '';
  const tabs = [['menu', '点单', 'bowl', t.count], ['orders', '订单', 'ticket', myCount], ['review', '评价', 'message', 0], ['member', '会员', 'user', 0]]
    .map(([k, l, i, n]) => `<button data-act="ctab" data-v="${k}"${pressed(S.ctab === k)}>${icon(i)}${l}${n ? `<span class="badge num">${n}</span>` : ''}</button>`).join('');
  patch(el, head + `<div class="cx-main" data-scroll="cx-${S.ctab}"${t.count && S.ctab === 'menu' ? ' style="padding-bottom:84px"' : ''}>${body}</div>` + cart + `<nav class="tabbar">${tabs}</nav>` + cxSheet(d, t));
}

function cxMenu(d) {
  const cats = (d.categories || []).filter(c => menuOf(d).some(x => x.category === c.id));
  const cur = S.cat || cats[0]?.id;
  let h = `<div class="shop-hero"><img src="./img/taoxianju-morning.webp" alt="陶仙居晨光门店" decoding="async"></div><div class="ask" data-saig-native="T03"><div class="ask-row"><textarea rows="2" data-bind="ask" maxlength="200" placeholder="两人，免葱蒜，60 元内">${esc(val('ask'))}</textarea>
    <button class="btn pri" data-act="recommend"${busy('rec')}>${icon('spark')}AI 配餐</button></div></div>`;
  const avoidChip=k=>`<button class="chip" data-act="avoid" data-v="${k}"${pressed(S.avoid.has(k))}>${AVOID[k][0]}</button>`;
  const compact=AVOID_CHIPS.filter((k,i)=>i<4||S.avoid.has(k));
  const more=AVOID_CHIPS.filter(k=>!compact.includes(k));
  h+=`<div class="avoid"><div class="chips">${compact.map(avoidChip).join('')}${more.length?`<button class="chip more-avoid" data-act="avoid-more" aria-expanded="${!!S.moreAvoid}">${S.moreAvoid?'收起':'更多忌口'}</button>`:''}</div>
    ${S.moreAvoid?`<div class="chips">${more.map(avoidChip).join('')}</div>`:''}</div>`;
  if (S.rec && !S.recDismissed) h += cxRec(d);
  h += `<nav class="cats">${cats.map(c => `<button data-act="cat" data-v="${esc(c.id)}"${pressed(cur === c.id)}>${esc(c.name)}</button>`).join('')}</nav>`;
  for (const c of cats) {
    h += `<div class="cat-h" id="cat-${esc(c.id)}" style="scroll-margin-top:52px">${esc(c.name)}</div>`;
    for (const x of menuOf(d).filter(m => m.category === c.id)) h += dishRow(x);
  }
  h += `<p class="empty" style="padding:18px 16px 8px">${esc(d.shop?.notice || '')} · 菜品图为 AI 辅助生成写实参考图</p>`;
  return h;
}
function dishRow(x) {
  const q = S.cart.get(x.id) || 0;
  const bad = conflicts(x);
  const block = x.soldOut || bad.length || (x.stock!=null && q>=x.stock);
  const tags = (x.signature ? '<span class="tag sig">招牌</span>' : '') + (x.spice ? `<span class="tag">${x.spice > 1 ? '中辣' : '微辣'}</span>` : '') +
    (x.soft ? '<span class="tag ok">软烂好嚼</span>' : '') + bad.map(k => `<span class="tag warn">含${esc(AVOID[k]?.[1] || k)}</span>`).join('');
  const step = q ? `<div class="step"><button data-act="qty" data-id="${esc(x.id)}" data-d="-1" aria-label="减少">${icon('minus')}</button><b class="num">${q}</b>
    <button class="add" data-act="qty" data-id="${esc(x.id)}" data-d="1" aria-label="增加"${block ? ' disabled' : ''}>${icon('plus')}</button></div>` :
    `<div class="step"><button class="add" data-act="qty" data-id="${esc(x.id)}" data-d="1" aria-label="加入 ${esc(x.name)}"${block ? ' disabled' : ''}>${icon('plus')}</button></div>`;
  return `<div class="dish${x.soldOut ? ' out' : ''}" id="d-${esc(x.id)}"><div class="art">${dishArt(x.art, x.name)}</div><div>
    <h4>${esc(x.name)}${!x.soldOut && x.stock!=null?` <small class="muted">余 ${x.stock} 份</small>`:''}</h4><p>${esc(x.desc)}</p>${tags ? `<div class="tags">${tags}</div>` : ''}
    <div class="dish-f"><span class="price num"><small>¥</small>${yuan(x.priceCents)}</span>${step}</div></div></div>`;
}
function cxRec(d) {
  const { recommendation: r, parsed: p, aiJudge } = S.rec;
  const lines = r.items.map(i => {
    const x = dishById(d, i.itemId);
    return `<div class="rec-line">${dishArt(x?.art, i.name)}<div><b>${esc(i.name)} × ${i.qty}</b><p>${esc(i.reason || '')}</p></div><span class="num">${money(i.subtotalCents)}</span></div>`;
  }).join('');
  const meta = [p.diners + ' 人', ...(p.mainCount&&p.diners!==p.mainCount?[p.mainCount+' 份主食']:[]), p.groups?.length ? '需分单' : p.diningType === 'takeout' ? '打包' : '堂食', p.budgetYuan != null ? '预算 ¥' + p.budgetYuan : null, ...(p.avoidedLabels || []).map(l => '避开' + l)].filter(Boolean);
  return `<div class="rec"><div class="blk-h" style="padding-top:12px;flex-wrap:wrap;gap:4px 8px"><strong style="white-space:nowrap">AI 配餐方案</strong><span class="muted">${meta.map(esc).join(' · ')}</span></div>
    ${r.items.length ? lines : '<p class="empty">没有同时满足条件的组合</p>'}
    ${r.items.length?`<div class="lines">${r.boxQty ? `<div><span>打包盒 × ${r.boxQty}</span><span class="num">${money(r.boxTotalCents)}</span></div>` : ''}
    <div class="tot"><span>合计 ${p.budgetYuan==null?"":r.budgetFit ? '<span class="tag ok">在预算内</span>' : '<span class="tag warn">超出预算</span>'}</span><span class="num">${money(r.totalCents)}</span></div></div>`:''}
    ${r.notes?.map(n=>`<p class="reason">${esc(n)}</p>`).join('')||''}
    ${r.excludedItems?.length ? `<p class="reason">已避开 ${r.excludedItems.length} 道：${r.excludedItems.slice(0, 6).map(e => esc(e.name) + '（' + esc((e.reasons || []).join('、')) + '）').join('、')}${r.excludedItems.length > 6 ? ' 等' : ''}</p>` : ''}
    ${verdict(aiJudge, { key: 'rec', role: 'customer', onDismiss: 'rec-dismiss' })}
    ${r.items.length && !r.requiresConfirmation ? `<div class="row" style="margin-bottom:8px"><span class="sp"></span><button class="btn pri" data-act="rec-apply">${icon('bag')}${S.cart.size?"替换购物车":"整套加入"}</button></div>` : ''}</div>`;
}
function cxOrders(d) {
  const list = d.myOrders || [];
  if (!list.length) return `<div class="empty">${icon('ticket')}<p>${tableLabel(S.table)}还没有订单</p></div>`;
  return list.map(o => {
    const steps = ['pending', 'preparing', 'ready', 'completed'], at = steps.indexOf(o.status);
    const prog = steps.map((s, i) => (i ? `<i class="${i <= at ? 'on' : ''}"></i>` : '') + `<span class="${i <= at ? 'on' : ''}">${STATUS[s]}</span>`).join('');
    return `<div class="order"><div class="order-h"><b>${tableLabel(o.tableNo)} · ${hm(o.createdAt)}</b><span class="st ${o.status}">${orderLabel(o)}</span></div>
      ${o.voidedAt||o.rejectedAt||o.awaitingApproval?'':`<div class="prog">${prog}</div>`}<div class="lines">${o.items.map(i => `<div><span>${esc(i.name)} × ${i.qty}</span><span class="num">${money(i.subtotalCents)}</span></div>`).join('')}
      ${o.boxQty ? `<div><span>打包盒 × ${o.boxQty}</span><span class="num">${money(o.boxTotalCents)}</span></div>` : ''}
      ${o.discountCents ? `<div><span>会员券抵扣</span><span class="num">-${money(o.discountCents)}</span></div>` : ''}
      <div class="tot"><span>${o.paidAt?'实付':o.rejectedAt?'未收费':'应收'}</span><span class="num">${money(o.rejectedAt?0:o.dueCents)}</span></div></div>
      ${(o.notes || []).length ? `<div class="tags" style="margin-top:6px">${o.notes.map(n => `<span class="tag">${esc(n)}</span>`).join('')}</div>` : ''}
      <div class="row" style="margin-top:8px"><span class="muted" style="font-size:12px">单号 ${shortId(o.id)}</span><span class="sp"></span>
      <button class="btn sm" ${o.voidedAt||o.rejectedAt||o.awaitingApproval?'disabled':''} data-act="review-order"  data-id="${esc(o.id)}">${icon('message')}评价这一单</button></div>${desk.orderActions(o,true)}
      ${(d.replies||[]).filter(x=>x.orderId===o.id).map(x=>`<p class="quote">店长回复 · ${esc(x.replyText)}</p>`).join('')}</div>`;
  }).join('');
}
function cxReview(d) {
  if (S.reviewSent) return `<div class="blk"><div class="note-warn note-ok">${icon('check')}<span>评价已送达门店工作台。回复由店长确认后公开。</span></div>
    <div class="row" style="padding:8px 0"><span class="sp"></span><button class="btn" data-act="review-again">再写一条</button></div></div>`;
  const oid = val('rv.order');
  const o = (d.myOrders || []).find(x => x.id === oid);
  const dishes = o ? o.items.map(i => i.name) : [];
  const rating = Number(val('rv.rating', 0));
  const picks = new Set(val('rv.dishes', dishes));
  return `<div class="blk"><div class="blk-h">这一餐怎么样<span class="muted">${o ? '订单 ' + shortId(o.id) : '顾客提交 ' + (d.publicRecentReviewsCount || 0) + ' 条'}</span></div>
    <div class="stars" role="radiogroup" aria-label="评分">${[1, 2, 3, 4, 5].map(n => `<button data-act="rate" data-v="${n}" class="${n <= rating ? 'on' : ''}" aria-label="${n} 星">${icon('star')}</button>`).join('')}</div>
    ${o ? '' : `<div class="field" style="margin-top:12px"><span>吃了哪些</span><div class="chips">${menuOf(d).slice(0, 15).map(x => `<button class="chip" data-act="rv-dish" data-v="${esc(x.name)}"${pressed(picks.has(x.name))}>${esc(x.name)}</button>`).join('')}</div></div>`}
    <label class="field" style="margin-top:12px"><span>想对店长说</span><textarea class="inp" rows="4" data-bind="rv.content" maxlength="600" placeholder="口味、分量、出餐速度都可以说说">${esc(val('rv.content'))}</textarea></label>
    <label class="field"><span>称呼（选填）</span><input data-bind="rv.author" maxlength="20" value="${esc(val('rv.author'))}"></label>
    <div class="row"><span class="sp"></span><button class="btn pri" data-act="review-submit"${busy('rv')}${rating ? '' : ' disabled'}>${icon('send')}提交评价</button></div></div>`;
}
function cxMember(d) {
  const m = d.activeMember;
  if (!m) {
    const on = val('join.consent', false), ch = val('join.channel', 'wechat');
    return `<div class="blk"><div class="blk-h">加入陶仙居会员<span class="muted">入会即赠 20 积分</span></div>
      <label class="field"><span>怎么称呼您</span><input data-bind="join.nick" maxlength="20" value="${esc(val('join.nick'))}" placeholder="昵称即可，无需真实姓名"></label>
      <div class="form2"><label class="field"><span>常点的菜</span><select data-bind="join.dish"><option value="">暂不选择</option>${menuOf(d).map(x => `<option${val('join.dish') === x.name ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label class="field"><span>生日月份（生日月赠券）</span><select data-bind="join.month"><option value="">不填写</option>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}"${String(val('join.month')) === String(i + 1) ? ' selected' : ''}>${i + 1} 月</option>`).join('')}</select></label></div>
      <label class="field"><span>口味备注</span><input data-bind="join.taste" maxlength="40" value="${esc(val('join.taste'))}" placeholder="例如：少辣、面煮软一点"></label>
      <div class="row between" style="padding:6px 0"><div><b style="font-weight:600">接收门店消息</b><div class="reason">生日券、回访券；可随时一步退订</div></div>
      <button class="switch" role="switch" aria-checked="${on}" data-act="join-consent" aria-label="接收门店消息"></button></div>
      ${on ? `<div class="seg" style="margin:4px 0 10px">${[['wechat', '微信', 'chat'], ['sms', '短信', 'phone']].map(([k, l, i]) => `<button data-act="join-channel" data-v="${k}"${pressed(ch === k)}>${icon(i)}${l}</button>`).join('')}</div>` : ''}
      <div class="row"><span class="sp"></span><button class="btn pri" data-act="join"${busy('join')}>${icon('user')}加入会员</button></div></div>`;
  }
  const coupons = (m.coupons || []);
  const allowed = m.consent && m.status === 'active';
  return `<div class="mcard">${sealSvg()}<b>${esc(m.nickname)}</b><div class="pts num">${m.points}<small>积分</small></div>
    <div class="meta">到店 ${m.visitCount} 次 · 每满 100 分自动赠券</div></div>
    <div class="blk"><div class="blk-h">我的优惠券<span class="muted">${coupons.length} 张可用</span></div>
    ${coupons.length ? coupons.map(c => `<div class="coupon"><b class="num"><small>¥</small>${c.discountAmount}</b><div><strong>${esc(c.title)}</strong>满 ${c.minSpend} 元可用 · ${esc(c.expiresOn)} 前</div></div>`).join('') : '<p class="muted" style="font-size:13px">暂无可用券，下单积分满 100 自动发放</p>'}</div>
    <div class="blk"><div class="row between"><div><b style="font-weight:600">接收门店消息</b><div class="reason">${allowed ? '已授权 · ' + (m.consentChannel === 'sms' ? '短信' : '微信') : m.status === 'unsubscribed' ? '已退订，门店不会再发消息' : '尚未授权'}</div></div>
    <button class="switch" role="switch" aria-checked="${!!allowed}" data-act="consent" aria-label="接收门店消息"${busy('consent')}></button></div>
    ${(d.messages||[]).map(m=>`<div class="quote">${md(m.sentAt)} · ${esc(m.message)}</div>`).join('')}
    <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn sm ghost" data-act="member-leave" >在此设备退出会员</button></div></div>`;
}
function cxSheet(d, t) {
  if (!S.sheet) return '';
  if (S.sheet === 'ticket' && S.ticket) {
    const { order: o, memberUpdate: mu } = S.ticket;
    return `<div class="sheet-bg" data-act="sheet-close"></div><div class="sheet"><div class="sheet-h"><b>下单成功</b><button class="btn icon ghost" data-act="sheet-close" aria-label="关闭">${icon('x')}</button></div>
      <div class="sheet-b"><div class="ticket">${sealSvg()}<h3>${o.awaitingApproval?'等待店长接单':'后厨已收单'}</h3><div class="no">单号 ${shortId(o.id)} · ${tableLabel(o.tableNo)} · ${o.diningType === 'takeout' ? '打包带走' : '堂食'}</div>
      <div class="lines" style="margin-top:12px">${o.items.map(i => `<div><span>${esc(i.name)} × ${i.qty}</span><span class="num">${money(i.subtotalCents)}</span></div>`).join('')}
      ${o.boxQty ? `<div><span>打包盒 × ${o.boxQty}</span><span class="num">${money(o.boxTotalCents)}</span></div>` : ''}
      ${o.discountCents ? `<div><span>会员券抵扣</span><span class="num">-${money(o.discountCents)}</span></div>` : ''}
      <div class="tot"><span>${o.paidAt?'实付':'应收'}</span><span class="num">${money(o.dueCents)}</span></div></div>
      ${mu ? `<p class="reason" style="margin-top:8px">积分 +${mu.pointsEarned}，当前 ${mu.points} 分${mu.grantedCoupons?.length ? '，获赠「' + esc(mu.grantedCoupons[0].title) + '」' : ''}</p>` : ''}</div></div>
      <div class="sheet-f"><span class="sp"></span><button class="btn pri" data-act="ctab" data-v="orders">${icon('clock')}查看出餐进度</button></div></div>`;
  }
  const lines = [...S.cart].map(([id, q]) => {
    const x = dishById(d, id);
    if (!x) return '';
    const bad = conflicts(x);
    const full = x.soldOut || (x.stock!=null && q>=x.stock);
    return `<div class="rec-line" style="padding:8px 16px;margin:0">${dishArt(x.art, x.name)}<div><b>${esc(x.name)}</b><p class="num">${money(x.priceCents)}${bad.length ? ` · <span style="color:var(--red)">含${bad.map(k => esc(AVOID[k]?.[1])).join('、')}</span>` : ''}${x.soldOut ? ' · <span style="color:var(--red)">已售罄</span>' : ''}</p></div>
      <div class="step"><button data-act="qty" data-id="${esc(id)}" data-d="-1" aria-label="减少">${icon('minus')}</button><b class="num">${q}</b><button class="add" data-act="qty" data-id="${esc(id)}" data-d="1" aria-label="增加"${full||bad.length?' disabled':''}>${icon('plus')}</button></div></div>`;
  }).join('');
  const boxItem = dishById(d, 'box');
  const shortBox = t.box>0 && (!boxItem || boxItem.soldOut || (boxItem.stock!=null && boxItem.stock<t.box));
  const bad = shortBox || [...S.cart.keys()].some(id => { const x = dishById(d, id); return !x || x.soldOut || (x.stock!=null&&S.cart.get(id)>x.stock) || conflicts(x).length; });
  const coupons = d.couponsForMember || [];
  return `<div class="sheet-bg" data-act="sheet-close"></div><div class="sheet"><div class="sheet-h"><b>确认订单 · ${tableLabel(S.table)}</b><button class="btn icon ghost" data-act="sheet-close" aria-label="关闭">${icon('x')}</button></div>
    <div class="sheet-b">${lines || '<p class="empty">购物车是空的</p>'}
    <div class="blk"><div class="field"><span>用餐方式</span><div class="seg">${[['dine_in', '堂食'], ['takeout', '打包带走']].map(([k, l]) => `<button data-act="dining" data-v="${k}"${pressed(S.dining === k)}>${l}</button>`).join('')}</div></div>
    <div class="field"><span>口味备注</span><div class="chips">${(d.noteOptions || []).map(n => `<button class="chip" data-act="note" data-v="${esc(n)}"${pressed(S.notes.has(n))}>${esc(n)}</button>`).join('')}</div></div>
    ${S.avoid.size ? `<div class="field"><span>忌口</span><div class="tags">${[...S.avoid].map(k => `<span class="tag warn">${esc(AVOID[k]?.[0] || k)}</span>`).join('')}</div></div>` : ''}
    ${coupons.length ? `<div class="field"><span>会员券</span>${coupons.map(c => { const ok = t.total >= c.minSpend * 100; return `<button class="coupon${S.couponId === c.id ? ' sel' : ''}" style="width:100%;text-align:left" data-act="coupon" data-v="${esc(c.id)}"${ok ? '' : ' disabled'}><b class="num"><small>¥</small>${c.discountAmount}</b><div><strong>${esc(c.title)}</strong>满 ${c.minSpend} 元可用</div>${S.couponId === c.id ? icon('check') : ''}</button>`; }).join('')}</div>` : ''}
    <div class="lines"><div><span>菜品小计</span><span class="num">${money(t.sub)}</span></div>${t.box ? `<div><span>打包盒 × ${t.box}</span><span class="num">${money(t.boxCents)}</span></div>` : ''}
    ${t.disc ? `<div><span>${esc(t.coupon.title)}</span><span class="num">-${money(t.disc)}</span></div>` : ''}</div></div>
    ${bad ? `<div class="note-warn">${icon('alert')}<span>${shortBox?'打包盒余量不足，请调整份数或改为堂食':'有菜品余量不足或与忌口冲突，请先调整'}</span></div>` : S.amountChanged ? '<div class="note-warn" role="status">菜价或优惠已变，请核对新金额。</div>' : ''}</div>
    <div class="sheet-f"><div class="sp"><span class="muted" style="font-size:12px">应付</span> <b class="num" style="font-size:20px;color:var(--red)">${money(t.pay)}</b></div>
    <button class="btn pri" data-act="order"${busy('order')}${!t.count || bad ? ' disabled' : ''}>${icon('check')}${S.amountChanged?'按新金额提交':'提交订单'}</button></div></div>`;
}

/* ================= 店长工作台 ================= */
function renderWs() {
  const el = $('#ws');
  if (!el || !showsOwner()) return;
  const d = S.own;
  if (S.locked) { patch(el,`<div class="empty">${icon('lock')}<h2>店内工作台</h2><p>登录后可以查看接单与经营数据。</p><button class="btn pri" data-act="staff-login">员工登录</button></div>`);return; }
  if (!d) return;
  if (d.role==='staff'||d.role==='kitchen'){patch(el,`<div class="ws-b" data-scroll="staff">${ws17(d)}</div>`);return;}
  const k = d.kpis || {};
  const samples=d.reviews.some(r=>r.simulated),past=d.members.some(m=>m.simulated);
  const emptyDay=!k.todayOrders&&!k.todayRevenueCents&&!k.todayExpenseCents;
  const kpis = [['今日营业额', money(k.todayRevenueCents)], ['今日支出', money(k.todayExpenseCents)], ['今日订单', k.todayOrders + '<small>单</small>'],
    ['待出餐', k.pendingOrders + '<small>单</small>'], [samples?'待回差评 · 含样例':'待回差评 · 累计', k.urgentReviews + '<small>条</small>', k.urgentReviews > 0], [past?'复购率 · 含样例':'会员累计复购率', d.members.length?pct(k.repurchaseRate):'—']]
    .map(([l,v,a],i) => `<div class="kpi${a ? ' alert' : ''}"><span>${l}</span><b class="num">${emptyDay&&i<4&&!k.pendingOrders?'—':v}</b></div>`).join('');
  const counts = { '17': [k.pendingOrders, false], '19': [k.urgentReviews, false] };
  const tabs = MODULES.map(([id, l, i]) => `<button data-act="otab" data-v="${id}"${pressed(S.otab === id)}>${icon(i)}${l}${counts[id]?.[0] ? `<span class="cnt num">${counts[id][0]}</span>` : ''}</button>`).join('');
  const body = { '17': ws17, '18': ws18, '19': ws19, '20': ws20, '21': ws21 }[S.otab]?.(d) || '';
  patch(el, `<div class="kpis">${kpis}</div><nav class="tabs">${tabs}</nav><div class="ws-b" data-scroll="ws-${S.otab}">${body}</div>`);
  if (S.seenOrders) d.orders.forEach(o => S.seenOrders.add(o.id));
}

/* ----- #17 点单后厨 ----- */
function ws17(d) {
  if (!S.seenOrders) S.seenOrders = new Set(d.orders.map(o => o.id));
  const active = d.orders.filter(o => o.status !== 'completed' || o.refundRequests?.some(r=>r.status==='pending'));
  const list = S.kfilter === 'active' ? active : d.orders.filter(o => o.status === 'completed').slice(0, 20);
  const tickets = list.length ? list.map(o => {
    const nx = !o.awaitingApproval && NEXT[o.status];
    const avoid = (o.dietaryAvoid || []).map(a => `<span class="tag warn">${esc(AVOID[a]?.[0] || a)}</span>`).join('');
    return `<div class="tk${S.seenOrders.has(o.id) ? '' : ' new'}"><div class="tk-h"><b>${esc(o.tableNo)}</b><span class="tag">${o.diningType === 'takeout' ? '打包' : '堂食'}</span>
      <span class="muted num" style="font-size:12px">${hm(o.createdAt)} · ${shortId(o.id)}</span><span class="sp"></span><span class="st ${o.status}">${orderLabel(o)}</span></div>
      <div class="tk-b">${o.items.map(i => `<div><span>${esc(i.name)}</span><b class="num">× ${i.qty}</b></div>`).join('')}${o.boxQty ? `<div class="muted"><span>打包盒</span><span class="num">× ${o.boxQty}</span></div>` : ''}
      ${(o.notes || []).length || avoid ? `<div class="tags" style="margin-top:6px">${(o.notes || []).map(n => `<span class="tag">${esc(n)}</span>`).join('')}${avoid}</div>` : ''}</div>
      <div class="tk-f"><span class="num">${d.role==='kitchen'?'已派厨':o.rejectedAt?'未收款':(o.paidAt?'已收 ':'待收 ')+money(o.dueCents)}</span>${o.memberId ? '<span class="tag sig">会员</span>' : ''}${o.discountCents ? `<span class="tag">券 -${money(o.discountCents)}</span>` : ''}<span class="sp"></span>
      ${nx ? `<button class="btn sm${o.status === 'pending' ? ' pri' : ' ink'}" data-act="advance" data-id="${esc(o.id)}" data-v="${nx[0]}"${busy('adv' + o.id)}>${icon(o.status === 'ready' ? 'check' : 'arrow')}${nx[1]}</button>` : ''}</div>${desk.orderActions(o)}</div>`;
  }).join('') : `<div class="empty">${icon('pot')}<p>${S.kfilter === 'active' ? '后厨空闲，新单会自动送到这里' : '今天还没有完成的订单'}</p></div>`;
  const rows = d.menu.map(x => {
    const editing = S.editDish === x.id, err = S.menuErr[x.id];
    const empty = x.stock === 0, selling = !empty && !x.soldOut;
    let r = `<tr class="${selling ? '' : 'off'}"><td>${dishArt(x.art, x.name)}</td><td><b style="font-weight:600">${esc(x.name)}</b>${x.signature ? ' <span class="tag sig">招牌</span>' : ''}</td>
      <td class="r"><b class="num menu-price">${yuan(x.priceCents)}</b></td>
      <td class="r"><button class="stock-num${x.stock===0?' out':''}" data-act="desk-stock" data-id="${esc(x.id)}" aria-label="盘点${esc(x.name)}">${x.stock??'不限'}</button></td>
      <td class="r"><button class="switch mini-sw" role="switch" aria-checked="${selling}"${empty ? ' disabled title="已售罄，请先补充余量"' : ''} data-act="soldout"  data-id="${esc(x.id)}" aria-label="${esc(x.name)} ${empty ? '已售罄，请先补货' : '在售'}"></button></td>
      <td class="r"><button class="btn sm ghost icon" data-act="edit-dish" data-id="${esc(x.id)}" aria-label="编辑${esc(x.name)}的售价和描述" aria-expanded="${editing}">${icon(editing ? 'x' : 'edit')}</button></td></tr>`;
    if (editing) r += `<tr><td></td><td colspan="5"><label class="field"><span>售价（元）</span><input class="inp num" inputmode="decimal" data-change="price" data-id="${esc(x.id)}" data-bind="dish.price.${esc(x.id)}" value="${esc(val('dish.price.'+x.id,yuan(x.priceCents)))}" aria-label="${esc(x.name)} 价格"></label>
      <div class="field"><span>菜名</span><input data-bind="dish.name.${esc(x.id)}" maxlength="18" value="${esc(val('dish.name.' + x.id, x.name))}"></div>
      <div class="field"><span>描述</span><textarea rows="2" data-bind="dish.desc.${esc(x.id)}" maxlength="160">${esc(val('dish.desc.' + x.id, x.desc))}</textarea></div>
      ${err ? hitsHtml(err.hits) + (err.clean ? `<p class="reason">建议：${esc(err.clean)}</p>` : '') : ''}
      <div class="row"><span class="sp"></span><button class="btn sm" data-act="discard-dish">取消修改</button><button class="btn sm ink" data-act="save-dish" data-id="${esc(x.id)}"${busy('dish' + x.id)}>${icon('shield')}合规检查并保存</button></div></td></tr>`;
    return r;
  }).join('');
  const logs = (d.auditLogs || []).slice(0, 8).map(l => `<div class="log"><time class="num">${hm(l.ts)}</time><span>${esc(l.summary || '门店变动')}${l.overrideDecision ? ' · 改判 ' + esc(operation(l.originalDecision)) + ' → ' + esc(operation(l.overrideDecision)) : ''}${l.reason ? ' · ' + esc(l.reason) : ''}</span></div>`).join('');
  return `<div class="mod wide"><div class="col"><div class="sec kitchen"><div class="sec-h"><h3>${icon('pot')}后厨队列</h3><span class="meta">进行中 ${active.length} 单</span>
    <div class="acts"><div class="seg">${[['active', '进行中'], ['done', '已完成']].map(([k, l]) => `<button data-act="kfilter" data-v="${k}"${pressed(S.kfilter === k)}>${l}</button>`).join('')}</div></div></div>${tickets}</div>${d.role==='kitchen'?'':desk.tables(d)+desk.cash(d)}</div>
    <div class="col">${d.role==='kitchen'?'<section class="sec"><h3>后厨工作台</h3><p>查看已派单的菜品、打印小票和更新出餐进度。加退菜和收款由店主处理。</p></section>':`<div class="sec catalog"><div class="sec-h"><h3>${icon('bowl')}菜品与库存</h3><span class="meta">点余量盘点</span><div class="acts"><button class="btn sm" data-act="desk-create">${icon('plus')}新增菜品</button></div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th style="width:44px"></th><th>菜品</th><th class="r">价格 ¥</th><th class="r">余量</th><th class="r">在售</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div>
    <div class="sec"><div class="sec-h"><h3>${icon('shield')}操作留痕</h3><span class="meta">含 AI 人工改判</span></div>${logs || '<p class="muted" style="font-size:13px">暂无记录</p>'}</div>`}</div></div>`;
}
function hitsHtml(hits) {
  if (!hits?.length) return '';
  return `<div class="hits">${hits.map(h => `<div>${icon('alert')}<span>${esc(h.label || RISK[h.category] || h.category)}：${esc(h.word || '')}</span></div>`).join('')}</div>`;
}

/* ----- #18 记账备料 ----- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const spokenLines=new Map();
function attachTalk(){
  for(const name of ['ask','voice']){
    const field=document.querySelector(`[data-bind="${name}"]`);
    if(!field){window.ShopTalk.close(name);spokenLines.delete(name);continue;}
    const host=field.closest('.ask'),isOrder=name==='ask';
    window.ShopTalk.mount(name,{
      field,host,mic:host.querySelector('[data-act=mic]'),busy:()=>!!S.busy[isOrder?'rec':'voice'],
      send:()=>isOrder?ACT.recommend():ACT.voice({dataset:{v:'preview'}})
    });
    const line=spokenLines.get(name);
    if(line && !line.isConnected)host.append(line);
  }
}
function replyTalk(name,text) {
  // Attach to the post-submit render so an order refresh never starts speech twice.
  if(!text)return;
  requestAnimationFrame(()=>{
    const field=document.querySelector(`[data-bind="${name}"]`);
    if(!field)return;
    const host=field.closest('.ask');
    host.querySelector('.talk-answer')?.remove();
    const output=document.createElement('p');
    output.className='talk-answer';host.append(output);spokenLines.set(name,output);
    window.ShopTalk.answer(name,text,output);
  });
}
function verifiedReceipt() {
  const v=S.voice;
  return !!(v&&!v.committed&&!S.busy.voice&&v.input===val('voice').trim()&&v.entries?.length&&!v.unresolved?.length);
}
function ws18(d) {
  const v = S.voice;
  const rep = d.reports?.[S.report] || {};
  const entries = (d.ledger || []).filter(e => e.source !== 'history' && (rep.date?e.date===rep.date:e.date>=rep.start&&e.date<=rep.end)).slice(0, 12);
  let res = '';
  if (v) {
    res += v.corrections?.length ? `<div class="diff">${v.corrections.map(c => `<span><s>${esc(c.from)}</s> → <em>${esc(c.to)}</em></span>`).join('')}</div>` : '';
    res += v.entries?.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>类型</th><th>品名</th><th class="r">数量</th><th class="r">金额</th><th>渠道</th></tr></thead><tbody>${v.entries.map(e =>
      `<tr><td><span class="st ${e.type === 'revenue' ? 'ready' : 'pending'}">${e.type === 'revenue' ? '收入' : '支出'}</span></td><td>${esc(e.itemName)}</td><td class="r num">${e.qty} ${esc(e.unit)}</td><td class="r num">${money(e.amountCents)}${e.discountAmount>0?`<div class="muted">${e.grossAmount!=null?'原价 '+money(e.grossAmount*100)+' · ':''}折让 ${money(e.discountAmount*100)}${e.reportedPaidAmount==null?'':' · 合计实收 '+money(e.reportedPaidAmount*100)}</div>`:''}</td><td class="muted">${esc(e.channel || '')}</td></tr>`).join('')}</tbody></table></div>` : '';
    if(v.scan?.verified)res+=`<p class="muted">已核对扫码 ${v.scan.deductedQty} 份，扣除 ${money(v.scan.deductedCents)}。请核对本次差额。</p>`;
    if(v.correctedTranscript)res+=`<p class="muted">请核对修正后的品名和金额 · ${esc(v.correctedTranscript)}</p>`;
    res += (v.alerts || []).map(a => `<div class="note-warn" style="margin:8px 0">${icon('alert')}<span>${esc(a.message)}</span></div>`).join('');
    res += (v.unresolved || []).length ? `<div class="note-warn" style="margin:8px 0">${icon('alert')}<span>待补全：${v.unresolved.map(esc).join('、')}</span></div>` : '';
    res += verdict(v.aiJudge, { key: 'voice', targetType: 'ledger', targetId: v.committed ? 'committed' : 'preview' });
    if (v.committed) res += `<div class="note-warn note-ok" style="margin:0">${icon('check')}<span>已入账 ${v.entries.length} 笔，备料建议已按新流水重算</span></div>`;
  }
  if (S.voiceErr) res += `<div class="note-warn" style="margin:8px 0">${icon('alert')}<span>${esc(S.voiceErr)}</span></div>`;
  const fc = d.forecast || {};
  const items = (fc.items || []);
  const fcRows = items.map(i => `<tr><td><b style="font-weight:600">${esc(i.name)}</b><details><summary class="muted">${i.manual?'店主指定 · ':''}需求 ${i.requiredQty} ${esc(i.unit)} · 查看依据</summary><div class="reason">${esc(i.reason)}</div></details></td>
    <td class="r"><input class="inp num" inputmode="decimal" data-bind="stockq.${esc(i.id)}" value="${esc(val('stockq.' + i.id, i.availableQty??''))}" placeholder="未填" aria-label="${esc(i.name)} 可用库存（${esc(i.unit)}）"></td>
    <td class="r"><input class="inp num" inputmode="decimal" data-bind="ovq.${esc(i.id)}" value="${esc(val('ovq.' + i.id, i.qty))}" aria-label="${esc(i.name)} 备料量"></td><td class="muted">${esc(i.unit)}</td>
    <td class="r num">${i.todayQty || 0}</td><td class="r num">${money(i.estimatedCost * 100)}</td></tr>`).join('');
  const wx = d.weather || fc.weather;
  return `<div class="mod"><div class="col"><div class="sec"><div class="sec-h"><h3>${icon('mic')}语音记账</h3><span class="meta">口语、错字、多笔混说都能识别</span></div>
    <div class="ask" data-saig-native="T03" style="margin:0 0 10px"><div class="ask-row"><textarea rows="3" data-bind="voice" maxlength="600" placeholder="例如：进了五花肉二十斤花了四百二">${esc(val('voice'))}</textarea>
    ${SR ? `<button type="button" class="btn icon mic" data-act="mic" aria-label="语音输入">${icon('mic')}</button>` : ''}</div></div>
    <div class="chips" style="margin-bottom:10px">${VOICE_SAMPLES.map((t, i) => `<button class="chip" data-act="voice-sample" data-v="${i}">${esc(t.slice(0, 14))}…</button>`).join('')}</div>
    <div class="row" style="flex-wrap:wrap"><input hidden id="receiptPhoto" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/avif"><button type="button" id="readReceipt" class="btn">拍进货单</button><span class="sp"></span><button class="btn" data-act="voice" data-v="preview"${busy('voice')}>${icon('eye')}解析预览</button><button class="btn pri" data-act="voice" data-v="commit"${verifiedReceipt()?'':' disabled'}>${icon('check')}确认入账</button></div>${res}</div>
    <div class="sec"><div class="sec-h"><h3>${icon('receipt')}账目报表</h3><span class="meta num">${esc(rep.date || (rep.start ? rep.start + ' 至 ' + rep.end : ''))}</span>
    <div class="acts"><div class="seg">${[['daily', '日报'], ['weekly', '周报']].map(([k, l]) => `<button data-act="report" data-v="${k}"${pressed(S.report === k)}>${l}</button>`).join('')}</div></div></div>
    <p class="muted">仅计本店已入账收支，不含模拟底账。清台收款按实际收款日统计。</p>
    <div class="stat-line"><div><span>收入</span><b class="num pos">${money(rep.revenueCents)}</b></div><div><span>支出</span><b class="num neg">${money(rep.expenseCents)}</b></div><div><span>结余</span><b class="num">${money(rep.netCents)}</b></div><div><span>笔数</span><b class="num">${rep.itemCount || 0}</b></div></div>
    <table class="tbl" style="margin-top:10px"><tbody>${entries.map(e => `<tr><td><span class="st ${e.source === 'order' ? 'preparing' : 'muted'}">${e.source === 'order' ? '扫码' : '语音'}</span></td><td>${esc(e.itemName)}${e.qty ? ` <span class="muted num">${e.qty}${esc(e.unit || '')}</span>` : ''}</td><td class="r num" style="color:${e.type === 'revenue' ? 'var(--green)' : 'var(--red)'}">${e.type==='expense'||e.amountCents<0?'-':'+'}${yuan(Math.abs(e.amountCents))}</td></tr>`).join('') || '<tr><td class="muted">今日暂无扫码或语音流水</td></tr>'}</tbody></table></div></div>
    <div class="col"><div class="sec"><div class="sec-h"><h3>${icon('calendar')}明日备料</h3><span class="meta num">${esc(fc.date || '')} · ${fc.historyDays || 0} 天流水 · 今日扫码 ${fc.liveOrderQty || 0} 份 · 语音 ${fc.voiceQty || 0} 份</span></div>
    <p class="prep-note">${esc(d.prepAdvice)}${fc.unmapped?.length?' 未设配方，未计用料 · '+esc(fc.unmapped.join('、')):''}</p>
    <p class="muted">${fc.historySource==='actual'?'按已结销售日均值估算。今日净销量超过日均时，加入今日重新平均。':fc.historySource==='demo'?'模拟底账加上按销售日摊入的今日净销量。':'按今日已确认净销量估算。'}再按天气及周末情景调整。库存与补购同单位，未填库存请先盘点。估价按目录参考单价计算。</p>
    <div class="row" style="flex-wrap:wrap;margin-bottom:10px"><div class="seg">${WEATHER.map(([k, l, i]) => `<button data-act="weather" data-v="${k}"${pressed(wx === k)}${busy('fc')}>${icon(i)}${l}</button>`).join('')}</div>
    <span class="sp"></span><span class="muted" style="font-size:13px">周末客流</span><button class="switch mini-sw" role="switch" aria-checked="${!!fc.isWeekend}" data-act="weekend" aria-label="按周末计算"${busy('fc')}></button></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>原料</th><th class="r">可用库存</th><th class="r">补购量</th><th></th><th class="r">关联销量</th><th class="r">预估采购</th></tr></thead><tbody>${fcRows}</tbody></table></div>
    <div class="row" style="margin-top:10px"><span class="muted">预估采购合计 <b class="num" style="color:var(--ink)">${money((fc.estimatedCost || 0) * 100)}</b></span><span class="sp"></span>
    <button class="btn sm ghost" data-act="fc-reset">${icon('undo')}恢复 AI 建议</button><button class="btn sm ink" data-act="fc-apply"${busy('fc')}>${icon('refresh')}按调整重算</button></div>
    ${verdict(S.fc, { key: 'forecast', targetType: 'forecast', targetId: fc.date })}</div></div></div>`;
}

/* ----- #19 评价回复 ----- */
function ws19(d) {
  const st = d.reviewStats || {};
  const all = d.reviews || [];
  const filters = { urgent: r => r.urgentAlert && r.status !== 'published', pending: r => r.status !== 'published', published: r => r.status === 'published', all: () => true };
  const list = all.filter(filters[S.rvFilter] || filters.all);
  if (!S.rvSel || !all.some(r => r.id === S.rvSel)) S.rvSel = list[0]?.id || all[0]?.id;
  const r = all.find(x => x.id === S.rvSel);
  const items = list.map(x => `<button class="rv" data-act="rv-sel" data-v="${esc(x.id)}"${pressed(x.id === S.rvSel)}><div class="row">${x.urgentAlert ? '<i class="urg" aria-label="紧急"></i>' : ''}
    ${starsSvg(x.rating)}<span class="st ${x.sentiment === 'negative' ? 'red' : x.sentiment === 'positive' ? 'ready' : 'muted'}">${esc(x.sentimentLabel)}</span>
    ${x.sarcasm ? '<span class="st pending">反讽</span>' : ''}${x.status === 'published' ? '<span class="st ink">已回复</span>' : ''}<span class="sp"></span><span class="num">${md(x.createdAt)} ${hm(x.createdAt)}</span></div><p>${esc(x.content)}</p></button>`).join('');
  return `<div class="mod list"><div class="col"><div class="sec" style="padding-bottom:12px"><div class="sec-h" style="margin-bottom:8px"><h3>${icon('message')}评价</h3>
    <span class="meta num">好评 ${st.positive || 0} · 中评 ${st.neutral || 0} · 差评 ${st.negative || 0}</span></div>
    <div class="seg">${[['urgent', '紧急差评 ' + (st.urgent || 0)], ['pending', '待回复'], ['published', '已回复'], ['all', '全部']].map(([k, l]) => `<button data-act="rv-filter" data-v="${k}"${pressed(S.rvFilter === k)}>${l}</button>`).join('')}</div></div>
    ${items || `<div class="empty">${icon('check')}<p>这一栏已经处理完了</p></div>`}</div>
    <div class="col sticky">${r ? rvDetail(r) : '<div class="empty">选择一条评价</div>'}</div></div>`;
}
function starsSvg(n) {
  const on = '<svg class="ico" style="width:12px;height:12px;fill:var(--gold);stroke:var(--gold)" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2.8 15 9 21.5 9.8 16.7 14.3 18 20.8 12 17.6 6 20.8 7.3 14.3 2.5 9.8 9 9 12 2.8"/></svg>';
  const off = '<svg class="ico" style="width:12px;height:12px;fill:none;stroke:var(--line2)" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12 2.8 15 9 21.5 9.8 16.7 14.3 18 20.8 12 17.6 6 20.8 7.3 14.3 2.5 9.8 9 9 12 2.8"/></svg>';
  return `<span class="rate" aria-label="${n} 星" style="display:inline-flex;align-items:center;gap:1px">${on.repeat(n)}${off.repeat(Math.max(0, 5 - n))}</span>`;
}
function rvDetail(r) {
  const done = r.status === 'published';
  const reply = val('rv.reply.' + r.id, r.draftReply || '');
  const key='rv.version.'+r.id;
  if(S.f[key]!==r.draftRevision){
    S.f['rv.ok.'+r.id]=false;
    S.f[key]=r.draftRevision;
  }
  const ok = !!val('rv.ok.' + r.id, false);
  const tone = val('rv.tone.' + r.id, 'sincere');
  return `<div class="sec"><div class="sec-h"><h3>${r.urgentAlert ? '<i class="urg"></i>' : ''}${esc(r.author)} 的评价</h3>${starsSvg(r.rating)}
    <span class="st ${r.sentiment === 'negative' ? 'red' : r.sentiment === 'positive' ? 'ready' : 'muted'}">${esc(r.sentimentLabel)}</span>${r.sarcasm ? '<span class="st pending">识别到反讽</span>' : ''}
    <span class="acts muted num" style="font-size:12px">${md(r.createdAt)} ${hm(r.createdAt)}</span></div>
    <div class="quote">${esc(r.content)}</div>
    <dl class="kv"><dt>关联菜品</dt><dd><b style="color:var(--red)">${esc(r.attributedDish || '未识别')}</b></dd><dt>菜品来源</dt><dd>${esc(r.dishBasis||'请核实')}</dd><dt>点单</dt><dd>${(r.dishesOrdered || []).map(esc).join('、') || '—'}</dd>
    <dt>问题归因</dt><dd><div class="tags">${(r.painPoints || []).map(p => `<span class="tag warn">${esc(p)}</span>`).join('') || '<span class="muted">无</span>'}</div></dd>
    <dt>判定依据</dt><dd>${r.sarcasm?"反讽与具体反馈":"评分与评价内容"} ${(r.evidence||[]).map(e=>'「'+esc(e.quote)+'」').join(' ')}</dd></dl>
    ${done ? `<div class="field"><span>本店已回复 · ${md(r.publishedAt)} ${hm(r.publishedAt)} 店长确认</span><div class="quote" style="font-size:14px">${esc(r.replyText)}</div></div>` : `
    <div class="sec-h" style="margin:4px 0 8px"><h3 style="font-size:14.5px">${icon('edit')}回复草稿</h3><div class="acts"><div class="seg">${TONES.map(([k, l]) => `<button data-act="rv-tone" data-id="${esc(r.id)}" data-v="${k}"${pressed(tone === k)}>${l}</button>`).join('')}</div>
    <button class="btn sm" data-act="rv-draft" data-id="${esc(r.id)}"${busy('draft' + r.id)}>${icon('spark')}AI 重拟</button></div></div>
    <textarea class="inp" rows="4" data-bind="rv.reply.${esc(r.id)}" maxlength="600">${esc(reply)}</textarea>
    ${hitsHtml(S.rvErr[r.id])}
    ${verdict(S.rvJudge[r.id]||r.aiJudge, { key: 'rv:' + r.id, targetType: 'review', targetId: r.id })}
    <label class="check"><input type="checkbox" data-bind="rv.ok.${esc(r.id)}"${ok ? ' checked' : ''}><span>我已核对回复内容，仅在本店评价页回复，不外发</span></label>
    <div class="row"><span class="sp"></span><button class="btn pri" data-act="rv-publish" data-id="${esc(r.id)}"${busy('pub' + r.id)}${ok && reply.trim() ? '' : ' disabled'}>${icon('send')}确认店内回复</button></div>`}</div>`;
}

/* ----- #20 海报图文 ----- */
const PC = new Map();
const POSTER_ART = new Map();
let menuSig = '';
const POSTER_THEMES = {
  paper_vermilion: { bg: '#FBF0D9', ink: '#32221B', accent: '#A8321D', gold: '#C98A35', card: '#FFF9EC' },
  ink_gold: { bg: '#162C29', ink: '#FAF0DA', accent: '#E8B355', gold: '#D87A4A', card: '#1E3935' },
  warm_brass: { bg: '#F3DFB6', ink: '#361E18', accent: '#8F2D1D', gold: '#C4842E', card: '#FBF1DA' },
};
function loadImg(src) {
  return new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => no(new Error('load-failed'));
    im.src = src;
  });
}
async function renderPhotoPosterUrl(p, photoSrc, scale=1) {
  const W = 720, H = p.kind === 'xhs' ? 960 : 1018;
  const th = POSTER_THEMES[p.themeKey] || POSTER_THEMES.paper_vermilion;
  const cv = document.createElement('canvas');
  cv.width = W*scale; cv.height = H*scale;
  const ctx = cv.getContext('2d');
  ctx.scale(scale,scale);
  ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
  // 外框线
  ctx.strokeStyle = th.ink; ctx.globalAlpha = 0.25; ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.globalAlpha = 1;
  // 眉题
  ctx.fillStyle = th.accent;
  ctx.beginPath(); ctx.roundRect(44, 42, 40, 40, 6); ctx.fill();
  ctx.fillStyle = th.bg; ctx.font = '700 24px "Songti SC","Noto Serif SC",serif'; ctx.textAlign = 'center';
  ctx.fillText('陶', 64, 71);
  ctx.textAlign = 'left'; ctx.fillStyle = th.ink; ctx.font = '700 24px "Songti SC","Noto Serif SC",serif';
  ctx.fillText('陶仙居 · 鱼籽炸酱面', 98, 70);
  ctx.textAlign = 'right'; ctx.fillStyle = th.accent; ctx.font = '500 17px "PingFang SC",sans-serif';
  ctx.fillText(p.kind === 'xhs' ? '武汉过早 · 图文笔记' : '武汉江城 · 门店海报', W - 44, 69);
  // 主图（实景商业摄影，带柔和圆角与装裱框）
  const px = 44, py = 104, pw = W - 88, ph = p.kind === 'xhs' ? 500 : 546;
  try {
    const im = await loadImg(photoSrc);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 10); ctx.clip();
    const sRatio = im.naturalWidth / im.naturalHeight, dRatio = pw / ph;
    let sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight;
    if (sRatio > dRatio) { sw = im.naturalHeight * dRatio; sx = (im.naturalWidth - sw) / 2; }
    else { sh = im.naturalWidth / dRatio; sy = (im.naturalHeight - sh) / 2; }
    ctx.drawImage(im, sx, sy, sw, sh, px, py, pw, ph);
    // 底部柔和渐暗衬托实价签
    const grad = ctx.createLinearGradient(0, py + ph - 110, 0, py + ph);
    grad.addColorStop(0, 'rgba(18,14,12,0)'); grad.addColorStop(1, 'rgba(18,14,12,0.58)');
    ctx.fillStyle = grad; ctx.fillRect(px, py + ph - 110, pw, 110);
    ctx.fillStyle = '#FFF9EC'; ctx.textAlign = 'left'; ctx.font = '600 24px "Songti SC","Noto Serif SC",serif';
    ctx.fillText(p.dishName || '', px + 22, py + ph - 26,330);
    ctx.textAlign = 'right'; ctx.fillStyle = '#FFD37A'; ctx.font = '700 32px "PingFang SC",sans-serif';
    ctx.fillText(p.priceText || '', px + pw - 22, py + ph - 24,240);
    ctx.restore();
  } catch {
    throw Error('暂无这道菜的实景图，请先选择已有照片的主推菜');
  }
  ctx.strokeStyle = th.gold; ctx.globalAlpha = 0.55; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 10); ctx.stroke();
  ctx.globalAlpha = 1;
  // 标题与卖点区
  const ty = py + ph + 62;
  ctx.textAlign = 'center'; ctx.fillStyle = th.ink;
  const hSize = p.headline.length > 9 ? 44 : 54;
  ctx.font = `700 ${hSize}px "Songti SC","Noto Serif SC",serif`;
  ctx.fillText(p.headline, W / 2, ty,620);
  ctx.fillStyle = th.accent; ctx.font = '500 24px "PingFang SC",sans-serif';
  ctx.fillText(p.subline || '', W / 2, ty + 46,620);
  ctx.fillStyle = th.ink; ctx.globalAlpha = 0.78; ctx.font = '400 20px "PingFang SC",sans-serif';
  ctx.fillText(p.tagline || p.dishName || '', W / 2, ty + 88,620);
  ctx.globalAlpha = 1;
  // 底部栏与克制合规角标
  ctx.strokeStyle = th.ink; ctx.globalAlpha = 0.18; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(44, H - 84); ctx.lineTo(W - 44, H - 84); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left'; ctx.fillStyle = th.ink; ctx.font = '500 18px "PingFang SC",sans-serif';
  ctx.fillText('陶仙居 · 武汉市集老街风味', 44, H - 46);
  // 精致克制 AI 辅助生成角标
  const bw = 252, bh = 50, bx = W - 44 - bw, by = H - 78;
  ctx.fillStyle = th.ink; ctx.globalAlpha = 0.85;
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 6); ctx.fill();
  ctx.globalAlpha = 1; ctx.fillStyle = th.bg; ctx.textAlign = 'center'; ctx.font = '600 36px "PingFang SC",sans-serif';
  ctx.fillText(p.aiLabel || 'AI 辅助生成', bx + bw / 2, by + 37,234);
  if(scale>1)return new Promise(resolve=>cv.toBlob(resolve,'image/png'));
  return cv.toDataURL('image/png');
}
function posterKey(p) {
  const customArt = POSTER_ART.get(p.id)?.sig || '';
  return [p.headline, p.subline, p.tagline, p.themeKey, p.highlightDishId, p.priceText, p.dishName, p.compliant, customArt, p.kind === 'menu' ? menuSig : ''].join('|');
}
function photoFor(p) {
  if(!dishById(S.own,p.highlightDishId)?.art)throw Error('暂无这道菜的实景图，请先选择已有照片的主推菜');
  return './img/dishes/dish-'+p.highlightDishId+'.webp';
}
async function ensurePosters() {
  const d = S.own;
  if (S.locked || d?.role!=='owner') return;
  menuSig = (d.menu || []).map(x => x.id + x.name + x.priceCents + (x.soldOut||x.stock===0)).join(',');
  const jobs = (d.posters || []).filter(p => PC.get(p.id)?.key !== posterKey(p) && PC.get(p.id)?.pending !== posterKey(p)).map(async p => {
    const key = posterKey(p);
    PC.set(p.id, { ...(PC.get(p.id) || {}), pending: key });
    try {
      const res = await window.SaigEnterprise.authorizedFetch('./api/posters/' + encodeURIComponent(p.id) + '/svg', { headers: { 'X-Role': 'owner' }, cache: 'no-store' });
      if (!res.ok) throw new Error('物料文案需重新审核');
      const svg = await res.text();
      let url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      if (p.kind !== 'menu') {
        const photoSrc = photoFor(p);
        url = await renderPhotoPosterUrl(p, photoSrc);
      }
      if(PC.get(p.id)?.pending===key)PC.set(p.id, { key, svg, url });
    } catch (e) { if(PC.get(p.id)?.pending===key)PC.set(p.id, { key, err: e.message }); }
  });
  if (jobs.length) { await Promise.all(jobs); render(); }
}
function loadPosterForm(p) {
  if (S.pcLoaded === p.id + p.headline + p.subline + p.tagline + p.themeKey + p.highlightDishId) return;
  S.pcLoaded = p.id + p.headline + p.subline + p.tagline + p.themeKey + p.highlightDishId;
  if(S.pcDirty===p.id)return;
  Object.assign(S.f, { 'pc.h': p.headline, 'pc.s': p.subline || '', 'pc.t': p.tagline || '', 'pc.dish': p.highlightDishId, 'pc.theme': p.themeKey });
  S.audit = null; S.auditErr = null;
}
function ws20(d) {
  const ps = d.posters || [];
  const p = ps.find(x => x.id === S.posterSel) || ps[0];
  if (!p) return '<div class="empty">暂无物料</div>';
  loadPosterForm(p);
  const label = x => x.kind === 'poster' ? 'A2 海报' : x.kind === 'menu' ? 'A3 菜单' : '小红书 ' + x.id.slice(-1) + '/6';
  const thumbs = ps.map(x => { const c = PC.get(x.id); return `<button class="thumb" data-act="poster-sel" data-v="${esc(x.id)}"${pressed(x.id === p.id)}>${c?.url ? `<img src="${c.url}" alt="${esc(x.headline)}">` : `<img alt="">`}<span>${esc(x.headline)}</span><small>${label(x)}</small></button>`; }).join('');
  const c = PC.get(p.id);
  const scale = p.kind === 'xhs' ? 2 : 3, H = p.kind === 'xhs' ? 1440 : 1527;
  const a = S.audit;
  let audit = '';
  if (S.auditErr) audit += hitsHtml(S.auditErr.hits) + `<p class="reason">${esc(S.auditErr.error)}</p>`;
  if (a) {
    audit += a.passed ? `<div class="note-warn note-ok" style="margin:8px 0">${icon('shield')}<span>文案通过：无极限词、功效词、虚假评价，标价与菜单一致</span></div>` : hitsHtml(a.hits);
    if (a.rewritten) audit += `<div class="field" style="margin-top:8px"><span>AI 合规改写</span><div class="diff"><span><s>${esc(a.original.headline)}</s> → <em>${esc(a.rewritten.headline)}</em></span>
      ${a.original.subline !== a.rewritten.subline ? `<span><s>${esc(a.original.subline)}</s> → <em>${esc(a.rewritten.subline)}</em></span>` : ''}</div><div class="xhs" style="max-height:110px">${esc(a.rewritten.body)}</div>
      <div class="row" style="margin-top:8px"><span class="sp"></span><button class="btn sm" data-act="use-rewrite">${icon('check')}采用改写</button></div></div>`;
    audit += verdict(a.aiJudge, { key: 'audit:' + p.id, targetType: 'poster', targetId: p.id });
  }
  return `<div class="mod wide"><div class="col"><div class="sec"><div class="sec-h"><h3>${icon('image')}门店物料</h3><span class="meta">9 套 · 价格随菜单实时同步</span></div><div class="gallery">${thumbs}</div></div>
    <div class="sec"><div class="preview">${c?.url ? `<img src="${c.url}" alt="${esc(p.headline)} 预览">` : `<div class="empty" style="width:44%">${esc(c?.err || '正在渲染…')}</div>`}
    <div class="info"><div class="sec-h" style="margin-bottom:6px"><h3>${esc(p.headline)}</h3></div>
    <div class="tags" style="margin-bottom:10px"><span class="tag">${label(p)} · ${esc(String(p.width))} × ${esc(String(p.height))}</span><span class="tag ok">已同步实价 ${esc(p.priceText)}</span>
    <span class="tag sig">${esc(p.aiLabel || 'AI 辅助生成')}</span>${p.compliant ? '<span class="tag ok">合规</span>' : '<span class="tag warn">待复核</span>'}${p.soldOut ? '<span class="tag warn">主推菜已售罄</span>' : ''}</div>
    <dl class="kv"><dt>主推菜</dt><dd>${esc(p.dishName)}</dd><dt>正文</dt><dd>${esc(p.body)}</dd></dl>
    <div class="row" style="flex-wrap:wrap"><button class="btn pri" data-act="png" data-v="${esc(p.id)}"${c?.svg ? '' : ' disabled'}${busy('png')}>${icon('download')}PNG ${1080 * scale}×${H * scale}</button>
    <button class="btn" data-act="svg" data-v="${esc(p.id)}"${c?.svg ? '' : ' disabled'}>${icon('download')}矢量 SVG</button></div>
    ${p.kind === 'xhs' ? `<div class="field" style="margin-top:12px"><span class="row between">小红书配文<button class="btn sm ghost" data-act="copy-xhs" data-v="${esc(p.id)}">${icon('copy')}复制</button></span><div class="xhs">${esc(p.xhsCopy)}</div></div>` : ''}</div></div></div></div>
    <div class="col"><div class="sec"><div class="sec-h"><h3>${icon('edit')}文案与审核</h3><span class="meta">${label(p)}</span></div>
    <div class="row" style="align-items:flex-end;flex-wrap:wrap"><label class="field" style="flex:1;min-width:180px"><span>门店营业时间 · 未登记时不宣传</span><input data-bind="shop.hours" maxlength="11" placeholder="08:00-20:00" value="${esc(val('shop.hours',d.shop.hours||''))}"></label><button class="btn sm" data-act="hours-save"${busy('hours')}>保存营业时间</button></div>
    <label class="field"><span>主标题 <span class="num muted" data-count="pc.h">${[...val('pc.h')].length}/24</span></span><input data-bind="pc.h" maxlength="24" value="${esc(val('pc.h'))}"></label>
    <label class="field"><span>副标题</span><input data-bind="pc.s" maxlength="36" value="${esc(val('pc.s'))}"></label>
    <label class="field"><span>宣传语</span><input data-bind="pc.t" maxlength="42" value="${esc(val('pc.t'))}" placeholder="例如：鱼籽现炒，面条现煮"></label>
    <div class="form2"><label class="field"><span>主推菜</span><select data-bind="pc.dish">${menuOf(d).map(x => `<option value="${esc(x.id)}"${val('pc.dish') === x.id ? ' selected' : ''}>${esc(x.name)} ${money(x.priceCents)}</option>`).join('')}</select></label>
    <div class="field"><span>配色</span><div class="seg">${THEMES.map(([k, l]) => `<button data-act="pc-theme" data-v="${k}"${pressed(val('pc.theme') === k)}>${l}</button>`).join('')}</div></div></div>
    <div class="row" style="flex-wrap:wrap"><button class="btn" data-act="audit" data-v="0"${busy('audit')}>${icon('shield')}合规审核</button><button class="btn" data-act="audit" data-v="1"${busy('audit')}>${icon('spark')}AI 合规改写</button>
    ${p.kind !== 'menu' ? `<button class="btn" data-act="poster-gen-img" data-v="${esc(p.id)}"${busy('genimg')}>${icon('image')}使用菜品实景图</button>` : ''}
    <span class="sp"></span><button class="btn pri" data-act="poster-apply"${busy('apply')}>${icon('check')}应用到物料</button></div>${POSTER_ART.get(p.id)?.meta ? `<p class="meta" style="margin:6px 0 0">${esc(POSTER_ART.get(p.id).meta)}</p>` : ''}${audit}</div></div></div>`;
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function exportPng(id) {
  const p = S.own.posters.find(x => x.id === id), c = PC.get(id);
  if (p.kind !== 'menu' && c?.url?.startsWith('data:image/png')) {
    const scale=p.kind==='xhs'?3:4.5;
    const blob=await renderPhotoPosterUrl(p,photoFor(p),scale);
    download(await labelPNG(blob,c.svg), `陶仙居-${id}-高清实景海报.png`);
    toast('已导出带标识的实景海报', 'ok', 'download');
    return;
  }
  const vb = c.svg.match(/viewBox="0 0 (\d+) (\d+)"/);
  const scale = p.kind === 'xhs' ? 2 : 3, W = Number(vb?.[1] || 1080) * scale, H = Number(vb?.[2] || 1440) * scale;
  const sized = c.svg.replace(/width="[^"]*" height="[^"]*"/, `width="${W}" height="${H}"`);
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(sized);
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);
  const blob = await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('浏览器未能生成 PNG')), 'image/png'));
  download(await labelPNG(blob,c.svg), `陶仙居-${id}-${W}x${H}.png`);
  toast(`已导出 ${W}×${H} PNG`, 'ok', 'download');
}

/* ----- #21 老客复购 ----- */
function ws21(d) {
  const ls2 = d.loyaltyStats || {}, segs = ls2.segments || {};
  const total = Math.max(1, ls2.total || 0);
  const bar = Object.keys(SEG).map(k => `<i style="width:${(segs[k] || 0) / total * 100}%;background:${SEG[k][1]}" title="${SEG[k][0]} ${segs[k] || 0}"></i>`).join('');
  const legend = Object.keys(SEG).map(k => `<span><i style="background:${SEG[k][1]}"></i>${SEG[k][0]} <b class="num">${segs[k] || 0}</b></span>`).join('');
  const pl = S.plan;
  let plan = '';
  if (pl) {
    plan += pl.plan.groups.map(g => {
      const sent = S.sendRes[g.segment];
      return `<div class="grp"><div class="grp-h"><i class="dot" style="background:${SEG[g.segment]?.[1]}"></i><b>${esc(g.label)}</b><span class="tag num">${g.count} 人可触达</span><span class="tag">${icon('clock')} ${esc(g.timing)}</span>
        <span class="sp"></span><label class="tag sig"><input type="checkbox" data-bind="lp.grant.${esc(g.segment)}" ${val('lp.grant.'+g.segment,false)?'checked':''}> 同时发放 ${esc(g.grantCoupon.title)}（满${g.grantCoupon.minSpend}减${g.grantCoupon.discountAmount}）</label></div>
        <p class="reason">${esc(g.basis?.summary)}。时间为建议，确认后仅写入站内会员卡。</p>
        <textarea class="inp" rows="2" style="margin-top:8px" data-bind="lp.msg.${esc(g.segment)}" maxlength="200">${esc(val('lp.msg.' + g.segment, g.message))}</textarea>
        <div class="row" style="margin-top:8px">${sent ? `<span class="muted" style="font-size:12px">${esc(sent)}</span>` : ''}<span class="sp"></span>
        <button class="btn sm pri" data-act="send-group" data-v="${esc(g.segment)}"${g.count&&!sent ? '' : ' disabled'}${busy('send' + g.segment)}>${icon('send')}确认站内投递给 ${g.count} 人</button></div></div>`;
    }).join('');
    const bl = pl.plan.blockedMembers || [];
    if (bl.length) plan += `<div class="note-warn" style="margin:0 0 8px">${icon('lock')}<span>授权闸门已排除 ${bl.length} 人：${bl.slice(0, 8).map(b => esc(nick(d, b.memberId)) + '（' + esc(b.reason) + '）').join('、')}${bl.length > 8 ? ' 等' : ''}</span></div>`;
    plan += verdict(pl.aiJudge, { key: 'loyalty:' + pl.plan.segment, targetType: 'campaign', targetId: pl.plan.segment });
  }
  const camps = (d.campaigns || []).slice(0, 6).map(c => `<div class="log"><time class="num">${md(c.sentAt)} ${hm(c.sentAt)}</time><span>站内模拟送达 ${c.sentCount} 人${c.blockedMembers?.length ? ' · 拦截 ' + c.blockedMembers.length + ' 人' : ''} · ${esc(c.message.slice(0, 26))}${c.message.length > 26 ? '…' : ''}</span></div>`).join('');
  const mf = { all: () => true, ok: m => m.consent && m.status === 'active', no: m => !m.consent && m.status !== 'unsubscribed', off: m => m.status === 'unsubscribed' };
  const members = (d.members || []).filter(mf[S.memFilter] || mf.all);
  const rows = members.map(m => {
    const ok = m.consent && m.status === 'active';
    return `<tr><td><input type="checkbox" data-act="pick" data-v="${esc(m.id)}"${S.picked.has(m.id) ? ' checked' : ''}${ok?'':' disabled'} aria-label="选择 ${esc(m.nickname)}" style="width:18px;height:18px;accent-color:var(--red)"></td>
      <td><b style="font-weight:600">${esc(m.nickname)}</b><div class="muted num" style="font-size:11.5px">${esc(m.virtualPhone || '')}</div></td>
      <td><span class="st" style="background:${SEG[m.segment]?.[1]}22;color:${SEG[m.segment]?.[1]}">${esc(SEG[m.segment]?.[0] || m.segment)}</span></td>
      <td class="r num">${m.visitCount}</td><td class="r num">${m.points}</td><td class="num muted">${m.lastVisitAt ? md(m.lastVisitAt) : '—'}</td>
      <td>${ok ? `<span class="st ready">${m.consentChannel === 'sms' ? '短信' : '微信'}</span>` : m.status === 'unsubscribed' ? '<span class="st muted">已退订</span>' : '<span class="st pending">未授权</span>'}</td>
      <td class="r">${ok ? `<button class="btn sm ghost" data-act="unsub" data-v="${esc(m.id)}"${busy('unsub' + m.id)}>登记退订</button>` : ''}</td></tr>`;
  }).join('');
  return `<div class="mod"><div class="col"><div class="sec"><div class="sec-h"><h3>${icon('pulse')}复购概况</h3></div>
    <div class="stat-line"><div><span>会员</span><b class="num">${ls2.total || 0}</b></div><div><span>已授权可触达</span><b class="num">${ls2.consented || 0}</b></div><div><span>复购会员</span><b class="num">${ls2.repeatBuyers || 0}/${ls2.buyers || 0}</b></div><div title="${esc(ls2.formula || '')}"><span>会员复购率</span><b class="num pos">${(ls2.repurchaseRatePct ?? 0).toFixed(1)}%</b></div></div>
    <div class="segbar">${bar}</div><div class="legend">${legend}</div><p class="reason" style="margin-top:6px">复购率 = ${esc(ls2.formula || '')}</p></div>
    <div class="sec"><div class="sec-h"><h3>${icon('spark')}AI 分层触达</h3><span class="meta">仅向已授权会员发送</span></div>
    <div class="row" style="flex-wrap:wrap;margin-bottom:12px"><div class="seg">${[['all', '全部'], ...Object.entries(SEG).map(([k, v]) => [k, v[0]])].map(([k, l]) => `<button data-act="lp-seg" data-v="${k}"${pressed(S.lpSeg === k)}>${l}</button>`).join('')}</div>
    <span class="sp"></span><button class="btn ink" data-act="lp-plan"${busy('plan')}>${icon('spark')}生成触达方案</button></div>${plan}</div>
    <div class="sec"><div class="sec-h"><h3>${icon('send')}触达记录</h3><span class="meta">站内模拟投递，不调用真实短信或微信</span></div>${camps || '<p class="muted" style="font-size:13px">暂无触达记录</p>'}</div></div>
    <div class="col"><div class="sec"><div class="sec-h"><h3>${icon('users')}会员名册</h3><span class="meta">${members.length} 人</span>
    <div class="acts"><div class="seg">${[['all', '全部'], ['ok', '已授权'], ['no', '未授权'], ['off', '已退订']].map(([k, l]) => `<button data-act="mem-filter" data-v="${k}"${pressed(S.memFilter === k)}>${l}</button>`).join('')}</div></div></div>
    ${S.picked.size ? `<div class="grp"><div class="grp-h"><b>已选 ${S.picked.size} 人</b><span class="sp"></span><button class="btn sm ghost" data-act="pick-clear">清空</button></div>
      <textarea class="inp" rows="2" style="margin-top:8px" data-bind="pick.msg" maxlength="200">${esc(val('pick.msg', '陶仙居来问个好，欢迎进店坐坐。可在会员页随时退订。'))}</textarea>
      ${S.sendRes.picked ? `<p class="reason">${esc(S.sendRes.picked)}</p>` : ''}<div class="row" style="margin-top:8px"><span class="sp"></span><button class="btn sm pri" data-act="send-picked"${busy('sendpicked')}>${icon('send')}发送（逐人校验授权）</button></div></div>` : ''}
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th></th><th>会员</th><th>分层</th><th class="r">到店</th><th class="r">积分</th><th>最近</th><th>授权</th><th></th></tr></thead><tbody>${rows}</tbody></table></div></div></div></div>`;
}
const nick = (d, id) => d.members?.find(m => m.id === id)?.nickname || id;

/* ================= 桌台码浮层 ================= */
function openQr() {
  const n = (S.cust || S.own)?.shop?.tables || 8;
  S.qrTable = S.qrTable || S.table;
  const cu = new URL('./?role=customer&table=' + encodeURIComponent(S.qrTable), location.href).href;
  const ou = new URL('./?role=owner', location.href).href;
  const qr = (u, l) => (window.SAIG_QR_SVG ? window.SAIG_QR_SVG(u, { label: l, color: '#1E1B18', background: '#FFFFFF', border: 2 }) : '<p class="muted">二维码组件未加载</p>');
  const tables = S.own?.tables?.map(t=>t.tableNo)||Array.from({ length: n }, (_, i) => 'A' + (i + 1));
  const showOwner = ROLE_LOCK !== 'customer';
  $('#layer').innerHTML = `<div class="modal-bg" data-act="qr-close"><div class="modal" role="dialog" aria-modal="true" aria-label="桌台二维码"><div class="modal-h"><b>桌台二维码</b><button class="btn icon ghost" data-act="qr-close" aria-label="关闭">${icon('x')}</button></div>
    <div class="qrs"${showOwner ? '' : ' style="grid-template-columns:1fr"'}><div class="qr"><h4>${icon('phone')}顾客点单</h4><div class="seg" style="margin-top:10px">${tables.map(esc).map(t => `<button data-act="qr-table" data-v="${t}"${pressed(S.qrTable === t)}>${t}</button>`).join('')}</div>
    <div class="code">${qr(cu, '顾客扫码点单 ' + S.qrTable)}</div><div class="url">${tableLabel(S.qrTable)} · 扫码查看实时菜单</div><div class="row" style="justify-content:center"><button class="btn sm" data-act="copy" data-v="${esc(cu)}">${icon('copy')}复制链接</button><a class="btn sm" href="${esc(cu)}" target="_blank" rel="noopener">${icon('link')}新窗口打开</a></div></div>
    ${showOwner ? `<div class="qr"><h4>${icon('monitor')}店长工作台</h4><p class="reason" style="margin-top:10px">仅限店内设备</p><div class="code">${qr(ou, '店长工作台')}</div><div class="url">店内员工扫码登录</div>
    <div class="row" style="justify-content:center"><button class="btn sm" data-act="copy" data-v="${esc(ou)}">${icon('copy')}复制链接</button><a class="btn sm" href="${esc(ou)}" target="_blank" rel="noopener">${icon('link')}新窗口打开</a></div></div>` : ''}</div></div></div>`;
}

/* ================= 动作 ================= */
const desk=installDesk({S,owner,guest,esc,money,yuan,pct,shortId,toast,loadOwner,loadCustomer,refresh,download,AVOID,ls,openQr});
const ACT = {
  ...desk.actions,
  'staff-login':()=>window.SaigEnterprise?.open('auth'),
  'avoid-more':()=>{S.moreAvoid=!S.moreAvoid;render();},
  mode: t => { window.ShopTalk.end(); window.saigAiChat?.close?.(); document.querySelector('.view-picker')?.removeAttribute('open');S.mode = t.dataset.mode; ls.set('mode', S.mode); refresh(true); render(); },
  qr: () => openQr(),
  'qr-close': (t, e) => { if (e.target === t || t.tagName === 'BUTTON') $('#layer').innerHTML = ''; },
  'qr-table': t => { S.qrTable = t.dataset.v; openQr(); },
  copy: async t => { try { await navigator.clipboard.writeText(t.dataset.v); toast('链接已复制', 'ok', 'copy'); } catch { toast('请长按链接手动复制', 'err'); } },
  // 顾客端
  elder: () => { S.elder = !S.elder; ls.set('elder', S.elder); render(); },
  ctab: t => { S.ctab = t.dataset.v; S.sheet = null; render(); },
  cat: t => {
    S.cat = t.dataset.v; render();
    requestAnimationFrame(() => {
      const main = $('#cx .cx-main'), h = $('#cat-' + CSS.escape(S.cat)), bar = $('#cx .cats');
      if (main && h) main.scrollTo({ top: h.offsetTop - (bar ? bar.offsetHeight : 0), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  },
  avoid: t => { const k = t.dataset.v; S.avoid.has(k) ? S.avoid.delete(k) : S.avoid.add(k); render(); },
  qty: t => {
    const id = t.dataset.id, n = (S.cart.get(id) || 0) + Number(t.dataset.d);
    const dish=dishById(S.cust,id);
    if(Number(t.dataset.d)>0&&dish?.stock!=null&&n>dish.stock)return toast('只剩 '+dish.stock+' 份，请调整数量','err');
    n > 0 ? S.cart.set(id, Math.min(n, 99)) : S.cart.delete(id);
    if (!S.cart.size) S.amountChanged = false;
    if (!S.cart.size && S.sheet === 'cart') S.sheet = null;
    render();
  },
  sheet: t => { S.sheet = t.dataset.v; render(); },
  'sheet-close': () => { S.sheet = null; render(); },
  dining: t => {
    S.manualDining=true;
    S.dining=t.dataset.v;
    if(S.mealContext)S.mealContext={...S.mealContext,mode:S.dining==='takeout'?'takeaway':'dine',splitPack:null};
    S.recDismissed=true;
    render();
  },
  note: t => { const n = t.dataset.v; S.notes.has(n) ? S.notes.delete(n) : S.notes.add(n); render(); },
  coupon: t => { S.couponId = S.couponId === t.dataset.v ? null : t.dataset.v; render(); },
  recommend: () => run('rec', async () => {
    const query = val('ask').trim();
    if (!query && !S.avoid.size) { toast('先说说人数、预算或忌口', 'err'); return; }
    const diningType=S.dining;
    spokenLines.delete('ask');S.rec=null;
    const manual=JSON.stringify([S.dining,!!S.elder,[...S.avoid],[...S.notes]]);
    S.rec = await guest('recommend', { query, context:S.mealContext,avoid: [...S.avoid], notes:[...S.notes],diningType, elderlyMode: !!S.elder });
    if(manual!==JSON.stringify([S.dining,!!S.elder,[...S.avoid],[...S.notes]])){S.rec=null;return toast('口味或用餐方式已变，请重新配餐','err');}
    if(val('ask').trim()&&query!==val('ask').trim()){S.rec=null;return toast('点餐要求已修改，请重新配餐','err');}
    S.rec.manual=manual;
    S.rec.query=query;
    S.mealContext=S.rec.context;
    S.recDismissed = false;
    if(window.ShopTalk.active('ask'))S.f.ask='';
    const r=S.rec.recommendation;
    replyTalk('ask',r.clarification || (r.requiresConfirmation?'请先请店员核对过敏原和制作环境。':r.items.length?`这份配餐有${r.items.map(x=>x.name+' '+x.qty+'份').join('、')}。合计${yuan(r.totalCents)}元，${r.budgetFit?'在预算内':'已超过预算，请核对'}。${r.boxQty?'其中包含打包盒费用。':''}`:'暂时没有同时符合条件的搭配。可以调整预算，保留忌口要求。'));
  }),
  'rec-dismiss': () => { S.recDismissed = true; S.mealContext=null; render(); },
  'rec-apply': () => {
    if (!S.rec || S.recDismissed) return;
    const { recommendation: r, parsed: p } = S.rec;
    if(val('ask').trim()&&val('ask').trim()!==S.rec.query)return toast('点餐要求已修改，请重新配餐','err');
    if(r.requiresConfirmation||!r.items.length)return;
    if(S.rec.manual!==JSON.stringify([S.dining,!!S.elder,[...S.avoid],[...S.notes]]))return toast('手填条件已变，请重新配餐','err');
    if((S.cart.size||S.manualDining&&S.dining!==p.diningType)&&!window.confirm('将按方案的用餐方式和盒费替换已选菜品，保留手填忌口。确认采用吗？'))return;
    if(r.items.some(i=>{const d=dishById(S.cust,i.itemId);return !d||conflicts(d).length;}))return toast('菜单或忌口已变，请重新配餐','err');
    S.cart.clear(); S.amountChanged = false;
    r.items.forEach(i => S.cart.set(i.itemId, i.qty));
    (p.avoided || []).forEach(k => S.avoid.add(k));
    S.dining = p.diningType || S.dining;
    (r.notes || []).forEach(n => { if (S.cust.noteOptions?.includes(n)) S.notes.add(n); });
    S.recDismissed = true; S.sheet = 'cart';
    render();
  },
  order: () => run('order', async () => {
    const d = S.cust;
    const body = { tableNo: S.table, diningType: S.dining, expectedDueCents:cartTotals(d).pay, items: [...S.cart].map(([itemId, qty]) => ({ itemId, qty, unitPriceCents: dishById(d, itemId)?.priceCents })),
      notes: [...S.notes], dietaryAvoid: [...S.avoid] };
    if (d.activeMember) body.memberId = d.activeMember.id;
    if (S.couponId && cartTotals(d).disc) body.couponId = S.couponId;
    const r = await guest('orders', body);
    S.ticket = r; S.sheet = 'ticket'; S.cart.clear(); S.amountChanged = false; S.couponId = null; S.notes.clear(); S.mealContext=null; S.rec=null;
    S.orderStatus[r.order.id] = r.order.status;
    await loadCustomer();
  }),
  'review-order': t => { S.f['rv.order'] = t.dataset.id; delete S.f['rv.dishes']; S.reviewSent = null; S.ctab = 'review'; render(); },
  rate: t => { S.f['rv.rating'] = Number(t.dataset.v); render(); },
  'rv-dish': t => { const s = new Set(val('rv.dishes', [])); s.has(t.dataset.v) ? s.delete(t.dataset.v) : s.add(t.dataset.v); S.f['rv.dishes'] = [...s]; render(); },
  'review-again': () => { S.reviewSent = null; ['rv.content', 'rv.rating', 'rv.order', 'rv.dishes'].forEach(k => delete S.f[k]); render(); },
  'review-submit': () => run('rv', async () => {
    const content = val('rv.content').trim();
    if (!content) { toast('写一句感受再提交', 'err'); return; }
    const body = { rating: Number(val('rv.rating', 5)), content };
    const author = val('rv.author').trim();
    if (author) body.author = author;
    const o = (S.cust.myOrders || []).find(x => x.id === val('rv.order'));
    if (o) body.orderId = o.id; else body.dishesOrdered = val('rv.dishes', []);
    S.reviewSent = (await guest('reviews', body)).review;
  }),
  'join-consent': () => { S.f['join.consent'] = !val('join.consent', false); render(); },
  'join-channel': t => { S.f['join.channel'] = t.dataset.v; render(); },
  join: () => run('join', async () => {
    const nickname = val('join.nick').trim();
    if (!nickname) { toast('请填写称呼', 'err'); return; }
    const consent = !!val('join.consent', false);
    const body = { nickname, consent, consentChannel: consent ? val('join.channel', 'wechat') : 'none' };
    if (val('join.dish')) body.favoriteDish = val('join.dish');
    if (val('join.taste').trim()) body.tasteNote = val('join.taste').trim();
    if (val('join.month')) body.birthdayMonth = Number(val('join.month'));
    const r = await guest('members/join', body);
    S.memberId = r.member.id; ls.set('member', S.memberId);
    toast('已入会，赠送 20 积分' + (r.coupons?.length ? '和生日券' : ''), 'ok', 'gift');
    await loadCustomer();
  }),
  consent: () => run('consent', async () => {
    const m = S.cust.activeMember;
    const on = !(m.consent && m.status === 'active');
    await guest('members/' + encodeURIComponent(m.id) + '/consent', on ? { consent: true, consentChannel: m.consentChannel === 'sms' ? 'sms' : 'wechat' } : { consent: false, reason: '顾客在会员页一步退订' });
    toast(on ? '已开启门店消息' : '已退订，门店不会再发送消息');
    await loadCustomer();
  }),
  'member-leave': () => { S.memberId = null; ls.set('member', null); S.couponId = null; refresh(true); },
  // 店长：#17
  otab: t => { S.otab = t.dataset.v; ls.set('otab', S.otab); if (S.otab === '20') ensurePosters(); if(S.otab==='18')loadAdvice(S.own);render(); },
  kfilter: t => { S.kfilter = t.dataset.v; render(); },
  advance: t => run('adv' + t.dataset.id, async () => {
    await owner('orders/' + encodeURIComponent(t.dataset.id) + '/status', { status: t.dataset.v }, 'PATCH');
    await loadOwner();
  }),
  soldout: t => run('so' + t.dataset.id, async () => {
    const x = dishById(S.own, t.dataset.id);
    await owner('menu/' + encodeURIComponent(x.id), { soldOut: !x.soldOut }, 'PATCH');
    toast(x.name + (x.soldOut ? ' 恢复在售' : ' 已沽清'));
    await loadOwner();
  }),
  'discard-dish':()=>{S.editDish=null;render();},
  'edit-dish': t => {
    const id=t.dataset.id,x=dishById(S.own,id);
    S.editDish=S.editDish===id?null:id;
    S.editPrice=x.priceCents;
    for(const field of ['name','price','desc'])delete S.f['dish.'+field+'.'+id];
    delete S.menuErr[id];render();
    if(S.editDish)document.querySelector('[data-change=price]')?.focus();
  },
  'save-dish': t => run('dish' + t.dataset.id, async () => {
    const id = t.dataset.id, x = dishById(S.own, id);
    try {
      const input=String(val('dish.price.'+id,yuan(x.priceCents))).trim();
      if(!/^\d{1,4}(?:\.\d{1,2})?$/.test(input)||Number(input)<=0||Number(input)>1000)throw Error('售价为 0.01 至 1000 元，可保留两位小数');
      await owner('menu/' + encodeURIComponent(id), {priceCents:Math.round(Number(input)*100),expectedPriceCents:S.editPrice,name: val('dish.name.' + id, x.name).trim(), desc: val('dish.desc.' + id, x.desc).trim() }, 'PATCH');
      S.editDish = null; delete S.menuErr[id];
      toast('菜品已更新，顾客端与海报同步刷新');
      await loadOwner();
    } catch (e) {
      if (e.status === 422) S.menuErr[id] = { hits: e.data.hits || e.data.violations, clean: e.data.cleanSuggestion };
      throw e;
    }
  }),
  // 店长：#18
  'voice-sample': t => { S.f.voice = VOICE_SAMPLES[Number(t.dataset.v)]; render(); },
  mic: () => document.querySelector('[data-act=mic]')?.focus(),
  voice: t => run('voice', async () => {
    const transcript = val('voice').trim();
    if (!transcript) { toast('先说一句或输入一笔账', 'err'); return; }
    const prior=S.voice?.committed?null:S.voice;
    const same=prior?.input===transcript;
    const preview=t.dataset.v==='preview'||!same||prior?.unresolved?.length||!prior?.entries?.length;
    S.voiceErr = null;spokenLines.delete('voice');
    try {
      const payload=preview?
        {transcript,previewOnly:true,previousTranscript:same?prior?.previousTranscript:prior?.correctedTranscript||prior?.sourceTranscript}:
        {transcript:prior.correctedTranscript||prior.sourceTranscript||transcript,previewOnly:false,
          ownerConfirmed:true,expectedRevision:prior.revision};
      const r=await owner('ledger/voice',payload);
      if(preview && val('voice').trim()!==transcript)return;
      S.voice={...r,input:transcript,previousTranscript:payload.previousTranscript,committed:!preview};
      if (!preview) { toast('已入账 ' + r.entries.length + ' 笔'); S.f.voice = ''; await loadOwner(); }
      if(r.unresolved?.length){replyTalk('voice','暂未入账。'+r.unresolved.join('。'));return;}
      replyTalk('voice',`${preview?'已解析':'已记录'}${r.entries.length}笔。${preview?'请核对后确认入账。':'备料建议已根据流水更新。'}`);
    } catch (e) {
      if(e.status===409){S.voice=null;S.voiceErr='经营数据有变，请重新预览后确认。';return;}
      if (e.status === 422 && e.data.entries) { S.voice = { ...e.data, committed: false }; S.voiceErr = e.message; replyTalk('voice','这笔没有入账。请核对品名、数量和金额后再提交。'); return; }
      throw e;
    }
  }),
  report: t => { S.report = t.dataset.v; render(); },
  weather: t => recalc({ weather: t.dataset.v }),
  weekend: () => recalc({ isWeekend: !S.own.forecast?.isWeekend }),
  'fc-apply': () => recalc({}),
  'fc-reset': () => recalc({resetOverrides:true}),
  // 店长：#19
  'rv-filter': t => { S.rvFilter = t.dataset.v; S.rvSel = null; render(); },
  'rv-sel': t => { S.rvSel = t.dataset.v; render(); },
  'rv-tone': t => { S.f['rv.tone.' + t.dataset.id] = t.dataset.v; render(); },
  'rv-draft': t => run('draft' + t.dataset.id, async () => {
    const id = t.dataset.id;
    const field='rv.reply.'+id;
    const initial=S.f[field];
    if(initial!=null&&initial!==S.own.reviews.find(x=>x.id===id)?.draftReply&&
        !window.confirm('重新拟稿会替换手改内容，确定继续吗？'))return;
    const r = await owner('reviews/' + encodeURIComponent(id) + '/draft', { tone: val('rv.tone.' + id, 'sincere') });
    if(S.f[field]!==initial){toast('已保留刚才手改的回复');await loadOwner();return;}
    S.f['rv.reply.' + id] = r.review.draftReply; S.rvJudge[id] = r.aiJudge; delete S.rvErr[id]; S.f['rv.ok.' + id] = false;
    delete S.overridden['rv:' + id];
    await loadOwner();
  }),
  'rv-publish': t => run('pub' + t.dataset.id, async () => {
    const id = t.dataset.id, r = S.own.reviews.find(x => x.id === id);
    if (!val('rv.ok.' + id, false)) return;
    try {
      await owner('reviews/' + encodeURIComponent(id) + '/publish', { replyText: val('rv.reply.' + id, r.draftReply).trim(), ownerConfirmed: true,expectedDraftRevision:S.f['rv.version.'+id]??0 });
      delete S.rvErr[id];
      toast('已在本店评价页回复');
      await loadOwner();
    } catch (e) { if (e.status === 422) S.rvErr[id] = e.data.violations || e.data.hits; throw e; }
  }),
  // 店长：#20
  'hours-save':()=>run('hours',async()=>{
    const hours=val('shop.hours',S.own.shop.hours||'').trim();
    await owner('settings/hours',{hours});
    if(val('shop.hours','').trim()===hours)delete S.f['shop.hours'];
    S.audit=null;
    await loadOwner();
    toast(hours?'已更新营业时间':'已清除营业时间');
  }),
  'poster-sel': t => {
    if(S.pcDirty&&S.posterSel!==t.dataset.v&&!window.confirm('切换物料会放弃未应用的手改内容，确定继续吗？'))return;
    if(S.posterSel!==t.dataset.v)S.pcDirty=null;
    S.audit=null;S.auditErr=null;S.posterSel=t.dataset.v;S.pcLoaded=null;render();
  },
  'pc-theme': t => { S.pcDirty=S.posterSel;S.f['pc.theme'] = t.dataset.v; render(); },
  audit: t => run('audit', async () => {
    S.auditErr = null;
    const current=JSON.stringify([S.posterSel,val('pc.h'),val('pc.s'),val('pc.t'),val('pc.dish')]);
    const result = await owner('posters/audit-copy', { headline: val('pc.h'), subline: val('pc.s'), body: val('pc.t'), dishIds: [val('pc.dish')], autoRewrite: t.dataset.v === '1' })
      .catch(e => { S.auditErr = { error: e.message, hits: e.data?.hits }; return null; });
    if(current===JSON.stringify([S.posterSel,val('pc.h'),val('pc.s'),val('pc.t'),val('pc.dish')]))S.audit=result;
  }),
  'use-rewrite': () => {
    const w = S.audit?.rewritten;
    if (!w) return;
    S.pcDirty=S.posterSel;
    S.f['pc.h'] = [...w.headline].slice(0, 24).join('');
    S.f['pc.s'] = [...(w.subline || '')].slice(0, 36).join('');
    if(w.body!==S.audit.original.body)S.f['pc.t']=[...(w.body || '').split(/[\n。]/)[0]].slice(0,42).join('');
    render();
  },
  'poster-apply': () => run('apply', async () => {
    S.auditErr = null;
    if(S.posterSel!=='menu-a3')photoFor({highlightDishId:val('pc.dish')});
    try {
      await owner('posters/apply', { posterId: S.posterSel, headline: val('pc.h').trim(), subline: val('pc.s').trim(), tagline: val('pc.t').trim(), highlightDishId: val('pc.dish'), themeKey: val('pc.theme') });
      S.pcDirty=null;S.audit=null;toast('物料已更新');
      S.pcLoaded = null;
      await loadOwner();
    } catch (e) { if (e.status === 422) S.auditErr = { error: e.message, hits: e.data.hits || e.data.violations }; throw e; }
  }),
  'poster-gen-img': t => run('genimg', async () => {
    const pid = t.dataset.v || S.posterSel;
    const dishId = val('pc.dish');
    const current=S.own.posters.find(p=>p.id===pid);
    if (dishId!==current.highlightDishId) return toast('请先核对文案并应用新主推菜','err');
    photoFor(current);
    POSTER_ART.set(pid,{sig:String(Date.now()),meta:'已匹配 '+current.dishName+' 的实景参考图 · AI 辅助生成'});
    await ensurePosters();
    render();
  }),
  png: t => run('png', () => exportPng(t.dataset.v)),
  svg: t => { const c = PC.get(t.dataset.v); download(new Blob([c.svg], { type: 'image/svg+xml' }), `陶仙居-${t.dataset.v}.svg`); },
  'copy-xhs': async t => { try { await navigator.clipboard.writeText(S.own.posters.find(p => p.id === t.dataset.v).xhsCopy); toast('配文已复制', 'ok', 'copy'); } catch { toast('复制未成功，请手动选择文本', 'err'); } },
  // 店长：#21
  'lp-seg': t => { S.lpSeg = t.dataset.v; S.plan=null; S.sendRes={}; render(); },
  'lp-plan': () => run('plan', async () => {
    const segment=S.lpSeg, plan = await owner('loyalty/recommend', { segment });
    if (segment!==S.lpSeg || S.own?.role!=='owner')return;
    S.plan=plan;
    S.sendRes = {};
    for(const g of plan.plan.groups){
      delete S.f['lp.grant.'+g.segment];
      if(S.f['lp.msg.'+g.segment]!=null)toast('保留已修改的问候，发送前请核对新名单。');
    }
  }),
  'send-group': t => run('send' + t.dataset.v, async () => {
    const g = S.plan.plan.groups.find(x => x.segment === t.dataset.v);
    const r = await owner('loyalty/send', { memberIds: g.memberIds, templateId: g.segment, message: val('lp.msg.' + g.segment, g.message), grantCoupon:val('lp.grant.'+g.segment,false)?g.grantCoupon:null,planVersion:g.version });
    S.sendRes[g.segment] = '已站内投递 ' + r.sentCount + ' 人' + (r.blockedMembers?.length ? '，拦截 ' + r.blockedMembers.length + ' 人' : '');
    toast(S.sendRes[g.segment], 'ok', 'send');
    await loadOwner();
  }),
  'mem-filter': t => { S.memFilter = t.dataset.v; render(); },
  pick: t => { S.picked.has(t.dataset.v) ? S.picked.delete(t.dataset.v) : S.picked.add(t.dataset.v); render(); },
  'pick-clear': () => { S.picked.clear(); S.sendRes.picked = ''; render(); },
  'send-picked': () => run('sendpicked', async () => {
    try {
      const r = await owner('loyalty/send', { memberIds: [...S.picked], expectedRevision:S.own.revision,templateId: 'manual', message: val('pick.msg', '陶仙居来问个好，欢迎进店坐坐。可在会员页随时退订。') });
      S.sendRes.picked = '已站内投递 ' + r.sentCount + ' 人' + (r.blockedMembers?.length ? '；未授权 ' + r.blockedMembers.length + ' 人已被拦截，未发送' : '');
      toast(S.sendRes.picked, 'ok', 'send');
      await loadOwner();
    } catch (e) {
      if (e.status === 403 && e.data.blockedMembers) {
        S.sendRes.picked = '全部 ' + e.data.blockedMembers.length + ' 人均未授权，已拦截，未发送任何消息';
        toast('未经顾客同意，不能发送', 'err', 'lock');
        return;
      }
      throw e;
    }
  }),
  unsub: t => run('unsub' + t.dataset.v, async () => {
    await owner('members/' + encodeURIComponent(t.dataset.v) + '/consent', { consent: false, reason: '店长代顾客登记退订' });
    toast('已登记退订'); await loadOwner();
  }),
  // AI 裁决卡
  'vd-open': t => { S.vdOpen = t.dataset.k; render(); },
  'vd-close': () => { S.vdOpen = null; render(); },
  'ov-pick': t => { S.f['ov.d.' + t.dataset.k] = t.dataset.v; render(); },
  'vd-accept': t => submitOverride(t.dataset.k, 'ACCEPT', '店长确认采纳 AI 结论'),
  'vd-submit': t => {
    const k = t.dataset.k;
    const reason = val('ov.r.' + k).trim();
    const d = val('ov.d.' + k, 'REJECT');
    if (d !== 'ACCEPT' && !reason) { toast('请填写改判原因', 'err'); return; }
    submitOverride(k, d, reason || '店长确认采纳 AI 结论');
  }
};
function submitOverride(key, decision, reason) {
  const v = VD[key];
  if (!v) return;
  return run('ov' + key, async () => {
    const overrideDecision = decision === 'ACCEPT' ? v.j.decision : decision + ':' + v.j.decision;
    await owner('ai/override', { targetType: v.targetType || 'ai', targetId: String(v.targetId || key), originalDecision: v.j.decision, overrideDecision, reason });
    S.overridden[key] = { accept: decision === 'ACCEPT', label: decision === 'ACCEPT' ? '已采纳' : decision === 'REJECT' ? '已驳回' : '转人工处理', reason: decision === 'ACCEPT' ? '' : reason };
    S.vdOpen = null;
    toast('已记录人工' + (decision === 'ACCEPT' ? '确认' : '改判') + '，写入审计留痕', 'ok', 'shield');
    await loadOwner();
  });
}
function recalc(patchBody) {
  return run('fc', async () => {
    const fc = S.own.forecast || {};
    const body={weather:S.own.weather||fc.weather||'sunny',...patchBody,overrides:{},inventory:{}};
    for(const i of fc.items||[]){
      for(const [prefix,key] of [['ovq.','overrides'],['stockq.','inventory']]){
        const v=S.f[prefix+i.id];
        if(v===undefined || (key==='overrides' && patchBody.resetOverrides))continue;
        const n=v.trim()===''?null:Number(v);
        if(n!==null&&(!Number.isFinite(n)||n<0))return toast('请核对 '+i.name+' 的数量','err');
        body[key][i.id]=n;
      }
    }
    const r = await owner('forecast/recalc', body);
    S.fc = r.aiJudge;
    delete S.overridden.forecast;
    Object.keys(S.f).filter(k => k.startsWith('ovq.')||k.startsWith('stockq.')).forEach(k => delete S.f[k]);
    await loadOwner();
  });
}

/* ================= 事件委托 ================= */
document.addEventListener('click', e => {
  if(!e.target.closest('.view-picker'))document.querySelector('.view-picker')?.removeAttribute('open');
  if (e.target.closest('a')) return;
  const t = e.target.closest('[data-act]');
  if (!t || t.disabled) return;
  const fn = ACT[t.dataset.act];
  if (!fn) return;
  if (t.type !== 'checkbox') e.preventDefault();
  fn(t, e);
});
document.addEventListener('input', e => {
  const b = e.target.closest('[data-bind]');
  if (!b) return;
  if(b.dataset.bind.startsWith('pc.')){S.pcDirty=S.posterSel;S.audit=null;}
  S.f[b.dataset.bind] = b.type === 'checkbox' ? b.checked : b.value;
  if (b.dataset.bind==='voice') {
    const commit=document.querySelector('[data-act="voice"][data-v="commit"]');
    if(commit)commit.disabled=!verifiedReceipt();
  }
  if (b.matches('[data-change="price"]')) {
    const id = b.dataset.id, valid = /^\d{1,4}(?:\.\d{1,2})?$/.test(b.value.trim()) && +b.value>0 && +b.value<=1000;
    b.setAttribute('aria-invalid',String(!valid));
    const save=b.closest('tr').querySelector('[data-act="save-dish"]');
    if (save && save.dataset.id===id) save.disabled=!valid;
  }
  if (b.type === 'checkbox') render();
  const cnt = document.querySelector('[data-count="' + CSS.escape(b.dataset.bind) + '"]');
  if (cnt) cnt.textContent = [...b.value].length + '/' + b.maxLength;
  if (b.dataset.bind.startsWith('rv.reply.')) {
    const btn = b.closest('.sec')?.querySelector('[data-act="rv-publish"]');
    S.f['rv.ok.' + b.dataset.bind.slice(9)]=false;
    const check=b.closest('.sec')?.querySelector('input[type=checkbox]');
    if(check)check.checked=false;
    if (btn) btn.disabled=true;
  }
});
document.addEventListener('click',e=>{
  if(e.target.closest('#readReceipt'))document.getElementById('receiptPhoto')?.click();
});
document.addEventListener('change', e => {
  const b = e.target;
  if(b.id==='receiptPhoto'){
    const file=b.files?.[0];
    b.value='';
    if(!file)return;
    const before=val('voice'), mode=S.mode, session=S.own;
    try{
      scanLocal(file,{mode:'ledger',prior:before.trim(),limit:600,apply(text,append){
        if(session!==S.own||S.locked||S.mode!==mode||S.otab!=='18'||S.busy.voice||before!==val('voice'))
          return '工作台或原填写已变化，请关闭后重新核对。';
        const value=append&&before.trim()?before.trim()+'，'+text:text;
        if(value.length>600)return '内容太多，请分次填写。';
        window.ShopTalk.close('voice');
        S.f.voice=value;S.voice=null;S.voiceErr=null;spokenLines.delete('voice');
        render();
        toast('已填入草稿，请先解析预览并核对。');
      }});
    }catch(err){toast(err.message,'err');}
    return;
  }
  if (b.matches('select[data-bind]')) { if(b.dataset.bind.startsWith('pc.')){S.pcDirty=S.posterSel;S.audit=null;} S.f[b.dataset.bind] = b.value; render(); }

});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if(document.querySelector('.view-picker[open]'))document.querySelector('.view-picker').open=false;
    else if ($('#layer').innerHTML) $('#layer').innerHTML = '';
    else if (S.sheet) { S.sheet = null; render(); }
  }
  if (e.key === 'Enter' && e.target.matches('[data-change="price"]')) e.target.blur();
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && e.target.dataset.bind === 'ask') ACT.recommend();
});
let lastEff = effMode();
addEventListener('resize', () => { const m = effMode(); if (m !== lastEff) { lastEff = m; refresh(true); render(); } });

/* ================= 启动 ================= */
addEventListener('enterprise-session',()=>{window.ShopTalk.end();spokenLines.clear();window.SaigEnterprise?.close();PC.clear();POSTER_ART.clear();S.pcLoaded=null;S.own=null;S.locked=true;S.plan=null;S.f={};document.querySelector('.desk-dialog')?.close();render();refresh(true);});
(async function boot() {
  renderTop();
  try {
    await Promise.all([showsCustomer() ? loadCustomer() : null, showsOwner() ? loadOwner() : null]);
  } catch (e) {
    toast(e.message || '服务暂时不可用', 'err');
  }
  render();
  connect();
})();

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1' || ROLE_LOCK==='customer') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: '#topbar',
      businessHeaders:{'X-Role':'owner'},
      hideFloatingTrigger: true,
      csvActions: [
      { id: 'orders', label: '门店订单流水', exportUrl: './api/export/orders.csv' },
      { id: 'ledger', label: '收支账本', exportUrl: './api/export/ledger.csv' },
      { id: 'members', label: '会员台账', exportUrl: './api/export/members.csv' },
      { id: 'menu', label: '菜品价格表（支持导入）', headers: ['name','category','priceCents','costCents','soldOut'], exportUrl: './api/export/menu-template.csv', templateUrl: './api/export/menu-template.csv', onImport: function (_rows, meta) { return window.SaigEnterprise.authorizedFetch('./api/import/menu-csv', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json','X-Role':'owner','Idempotency-Key':uuid() }, body: JSON.stringify({ csv: meta.text }) }).then(function (r) { return r.json().then(function (d) { if (!r.ok || d.ok === false) throw new Error(d.error || '导入失败'); return d; }); }); } }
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
