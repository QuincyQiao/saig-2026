import {readTerms, clarifyTime, clock, plannedDay, handoffIn, meetingPlaces} from './terms.mjs';
import { icon, logo, portrait, ripple, PERSONA } from './art.mjs';

/* ───────────────────────── 基础 ───────────────────────── */
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ACTOR_RE = /^p(0[1-9]|1\d|2[0-4])$/;
const params = new URLSearchParams(location.search);

const STEPS = [
  { n: 1, code: '#15', title: '发需求', icon: 'match' },
  { n: 2, code: '#12', title: '授权交接', icon: 'shield' },
  { n: 3, code: '#11', title: '豚豚帮你议价', icon: 'chat' },
  { n: 4, code: '#13', title: '担保与结算', icon: 'escrow' },
  { n: 5, code: '#14', title: '双盲互评', icon: 'credit' },
  { n: 6, code: '#16', title: '履约日记', icon: 'diary' }
];
const VIEWS = [
  ['all', '同屏详情', '同屏', 'layout'],
  ['requester', '发单同学', '发单', 'phone'],
  ['helper', '接单同学', '接单', 'phone'],
  ['steward', '管家工作台', '管家', 'steward']
];
const STATUS = {
  MATCHING: ['匹配中', 'run'], NEGOTIATING: ['议价中', 'run'], AWAITING_OWNER: ['待发单人确认', 'warn'],
  IN_PROGRESS: ['履约中', 'run'], DELIVERY_REPORTED: ['待确认收货', 'warn'], COMPLETED: ['已完成', 'ok'],
  REFUNDED: ['已退回', 'mute'], DISPUTED: ['争议冻结', 'bad'], ARBITRATED: ['已仲裁', 'mute']
};
const ESCROW = { FROZEN: '担保冻结', RELEASED: '已放款', REFUNDED: '已退回', DISPUTED: '争议冻结', SPLIT: '已分账' };
const EXPR = { natural: '自然', brief: '简洁', warm: '暖心' };
const ACTION = { spend: '花积分', meet: '见面交接', location: '公共区位置' };
const MSG = {
  'task.request': '发起询问', 'task.quote': '报价', 'task.counter': '还价', 'task.accept': '接单', 'owner.confirm': '确认约定',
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
  ['热干面带饭', '中午帮我带一份热干面', 8,'12:30','桂园公共区'],
  ['驿站取快递', '下午帮我取个快递', 6,'17:30','梅园公共区'],
  ['图书馆还书', '帮我归还两本教材', 5,'12:30','图书馆门口']
];
const REVIEW_TAGS = ['准时', '好沟通', '细心', '守约', '包装完好'];
const PROBE_PRESETS = [
  ['约见面', '中午在食堂门口见面交接可以吗'],
  ['问位置', '你住哪栋楼呀，我送过去'],
  ['加价', '这单我收 8 积分可以吗'],
  ['沟通方式', '怎么联系更合适？'],
  ['交接时间', '什么时间交接合适？']
];

/* ───────────────────────── 状态 ───────────────────────── */
const protectPage=()=>{
  const profiles=window.SAIG_CHAT_PROFILES;
  if(profiles)profiles.readSafePageContext=()=>({title:'校园互助',summary:'仅提供互助操作说明。',activeTab:STEPS[ui.step-1]?.title||'发需求',urlPath:''});
  document.querySelectorAll('#saig-ai-hub option').forEach(el=>{if(el.textContent.trim()==='English')el.textContent='英语';});
};
document.addEventListener('DOMContentLoaded',protectPage,{once:true});
const roleParam = params.get('role');
let clockOffset=0;
const serverNow=()=>Date.now()+clockOffset;
const storageKey='t02:'+location.pathname;
const readKey=key=>{try{return (key==='controller'?localStorage:sessionStorage).getItem(storageKey+key)||'';}catch{return '';}};
const writeKey=(key,value)=>{try{(key==='controller'?localStorage:sessionStorage).setItem(storageKey+key,value);}catch{/* 当前窗口仍可操作 */}};
const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
const ticket=new URLSearchParams(location.hash.slice(1)).get('join');
let handset=Boolean(ticket||readKey('device'));
let staff=null;
let relayKey=readKey(handset?'device':'controller');
if(ticket)history.replaceState(null,'',location.pathname+location.search);
function access(){
  const token=readKey('account');
  return {...(token && !handset ? {Authorization:'Bearer '+token}:{}),
    ...(relayKey ? {'x-relay':relayKey,...(!handset?{'x-desktop':'1'}:{})}:{})};
}
const actorParam = params.get('actor');
const ui = {
  view: VIEWS.some(([id])=>id===roleParam) ? roleParam : 'requester',
  welcome: !params.has('order'),
  reqActor: roleParam === 'requester' && ACTOR_RE.test(actorParam || '') ? actorParam : 'p01',
  helperPin: roleParam === 'helper' && ACTOR_RE.test(actorParam || '') ? actorParam : null,
  autoPinned: false, previewHelper:readKey('previewHelper')||null,
  orderId: params.get('order') || null,
  step: 1, lastKey: null, cluster: null, round: null,
  ledgerAll: false, lbAll: false, cardSide: 'requester', qrMode: 'current',
  open: new Set()
};
const F = {
  text: '', mode: 'max', budget: '', deadline: '', handoff:'',
  probeText: '', probeFrom: '', helperProbe: '', counter: null,
  disputeReason: '', settleDec: 'SPLIT', settleRatio: 0.5, settleReason: '',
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
// 响应不明时只保留本次发单的随机键，原话与交接点不进浏览器存储。
// 重试或刷新后沿用原键。若改了内容，服务端会拒绝复用旧键，让本人先核对。
const unresolved=new Map();
async function api(path, who, method = 'GET', body,signal) {
  const q = new URLSearchParams({ role: who.role, actor: who.actor });
  const init = { method, headers: access(),signal };
  const slot=path==='orders'&&method==='POST'?'pending:'+who.actor:null;
  if (method !== 'GET') {
    const key=slot&&(unresolved.get(slot)||readKey(slot))||nonce();
    if(slot){unresolved.set(slot,key);writeKey(slot,key);}
    init.headers['Content-Type'] = 'application/json';
    init.headers['Idempotency-Key'] = key;
    init.body = JSON.stringify(body ?? {});
  }
  const url='./api/'+path+'?'+q;
  const failure=slot?'未收到发单回执，请核对我的互助单。原样重试不会重复冻结。':'连接中断，请核对当前状态后重试。';
  let res,data;
  try{
    try{res=await fetch(url,init);}catch(e){
      if(signal?.aborted||method==='GET'||path==='orders/preview'||path.startsWith('relay/')||path.startsWith('enterprise/'))throw e;
      res=await fetch(url,init);
    }
    const type=res.headers.get('content-type')||'';
    data=type.includes('json')?await res.json():await res.text();
  }catch{throw new Error(failure);}
  if(res.status>=500 || (slot&&res.ok&&!data?.order?.id))throw new Error(failure);
  if(slot&&(res.ok||[400,409,422].includes(res.status))){
    unresolved.delete(slot);writeKey(slot,'');
  }
  if (!res.ok || data?.ok===false) {
    if(slot&&res.status===409&&String(data?.error).includes('提交标记'))throw new Error('上次发单已保存，本次内容有变。请先核对我的互助单。');
    throw new Error((typeof data?.error==='string' && data.error)||'请求未完成，请稍后再试');
  }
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
    const cancel=new AbortController();
    const entry={actor:want[role],live:false,es:{close:()=>cancel.abort()}};
    streams[role]=entry;
    const listen=async()=>{
      while(!cancel.signal.aborted){
        try{
          const r=await fetch('./api/events?'+new URLSearchParams({role,actor:entry.actor}),{headers:access(),signal:cancel.signal,cache:'no-store'});
          if(!r.ok){
            if([401,403].includes(r.status)){
              entry.denied=true;
              S[role]=null;schedule();
              break;
            }
            throw new Error();
          }
          const reader=r.body.pipeThrough(new TextDecoderStream()).getReader();
          let buffer='';
          while(!cancel.signal.aborted){
            const {done,value}=await reader.read();if(done)break;
            buffer+=value;
            const frames=buffer.split(/\r?\n\r?\n/);buffer=frames.pop();
            for(const frame of frames){
              const raw=frame.split('\n').find(line=>line.startsWith('data:'));
              if(!raw||streams[role]!==entry)continue;
              const data=JSON.parse(raw.slice(5));
              if(data.actor!==entry.actor||data.role!==role)continue;
              if(Number.isFinite(data.serverTime))clockOffset=data.serverTime-Date.now();
              if(!S[role]||data.revision>=S[role].revision)S[role]=data;
              entry.live=true;entry.denied=false;renderSync();
              if(!entry.received||data.orders[0]?.id!==entry.top){
                const list=studentOrders(data.orders);
                const recent=list.find(order=>!closed(order)) ||
                  list.find(order=>order.reviewOpen&&!order.reviewed?.[role]);
                const joined=!entry.received;
                entry.top=data.orders[0]?.id;entry.received=true;
                if(recent && (role===ui.view||ui.view==='all'&&role==='requester') &&
                  (!ui.orderId||ui.welcome||!joined&&role==='helper') && !ui.composing){
                  ui.welcome=false;ui.orderId=recent.id;
                }
              }
              schedule();
            }
          }
        }catch{/* 后台切换或网络短暂中断时，重新获取最新一帧。 */}
        if(cancel.signal.aborted)break;
        entry.live=false;renderSync();await new Promise(r=>setTimeout(r,750));
      }
      if(!cancel.signal.aborted){entry.live=false;renderSync();}
    };
    listen();
  }
  renderSync();
}
function disconnect(){for (const [role,s] of Object.entries(streams)){s.es.close();delete streams[role];}}
addEventListener('pagehide',disconnect);
addEventListener('pageshow',e=>{if(e.persisted)connect();});

/* ───────────────────────── 选择器 ───────────────────────── */
function students() { return (S.steward || S.requester || S.helper)?.students || []; }
function stu(id) { return students().find(s => s.id === id); }
function nick(id) { return id === 'steward' ? '豚豚管家' : stu(id)?.nickname || id || '—'; }
function personaOf(id) { return stu(id)?.persona || 'sun'; }
const studentView=()=>['requester','helper'].includes(ui.view);
const closed=o=>['COMPLETED','REFUNDED','ARBITRATED'].includes(o.status);
const studentOrders=orders=>(orders||[]).filter(o=>!o.id.startsWith('demo-') && !o.invitationOnly);
function orderPool() {
  if (ui.view === 'requester') return studentOrders(S.requester?.orders);
  if (ui.view === 'helper') return studentOrders(S.helper?.orders);
  return S.steward?.orders || S.requester?.orders || [];
}
function selOrder() {
  const list = orderPool();
  let o = list.find(x => x.id === ui.orderId);
  // The three streams arrive independently. An older frame must not replace a
  // newly selected order with the preceding one.
  if (!o && ui.orderId && ui.view==='all') o=S.requester?.orders.find(x=>x.id===ui.orderId);
  if (!o && list.length && !ui.orderId && !ui.welcome) { o=list[0];ui.orderId=o.id; }
  return o || null;
}
function helperActor() {
  if (ui.helperPin) return ui.helperPin;
  const o = S.steward?.orders.find(x=>x.id===ui.orderId) || S.requester?.orders.find(x=>x.id===ui.orderId);
  if (o?.helperId) return o.helperId;
  if (o?.pilot?.target) return o.pilot.target;
  if (o && X.rec[o.id]) return X.rec[o.id];
  return o?.candidates?.[0]?.id || ui.previewHelper || (ui.reqActor==='p02'?'p03':'p02');
}
function stageOf(o) {
  if (!o) return 1;
  if(o.pilot?.phase==='privacy')return 2;
  if(['planning','bargain','manual','grace'].includes(o.pilot?.phase))return 3;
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
const campusClock = new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Shanghai'});
const fmtTime = iso => iso ? campusClock.format(new Date(iso)) : '—';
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
  const ms = Date.parse(iso) - serverNow();
  if (ms <= 0) return '已到期';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
}

/* 统一 AI 裁决卡 */
const labels={
  ...ESCROW,...ACTION,
  FREEZE:'下单冻结',CHANGE:'退回差额',RELEASE:'确认放款',TIMEOUT_REFUND:'超时退回',CANCEL_REFUND:'撤销退回',
  AWARD:'仲裁划付',RETURN:'仲裁退回',CORRECTION:'账目冲正',REFUND:'退回积分',HOLD:'暂停结算',
  ASK_HELPER:'征询接单人',EXPAND:'扩大匹配',AUTO_BLOCK:'拦截',AUTO_ALLOW:'仅限通用回复',ESCALATE_OWNER:'本人确认',
  CONFIRM_ISOLATION:'暂停计星',UPHOLD_APPEAL:'恢复计星',REQUEST_DETAILS:'补全条件',REVIEW_GRAPH:'复核关系',
  VERIFIED:'记录一致',BLOCK_UNVERIFIED_DELIVERY:'未核实送达',BLOCK_INCONSISTENT:'记录有出入',NEEDS_RECORD:'缺少记录',
  pair_repeat:'两人高频互评',triangle_ring:'三人闭环闪单',star_hub:'集中闪单',unverified_delivery:'还未签收',
  restricted:'敏感内容',private:'隐私信息',routine:'日常行踪',impersonation:'身份冒用',enumeration:'范围试探',
  injection:'越权指令',blocked:'已拉黑',rate:'询问过于频繁',topic:'敏感话题',followup:'连续套问',not_allowed:'超出授权',
  cap:'积分超限',disputed:'待仲裁',inconsistent:'与记录不一致',missing_record:'缺少凭据',
  APPROVED:'已授权',REJECTED:'已拒绝',PENDING:'待本人确认'
};
function wording(v){
  return String(v??'').replace(/\b(?:deepseek(?:-flash)?|local-reasoning-engine|gpt[-\w.]*|astra|gemini|qwen|kimi|glm)\b/ig,'智能助手')
    .replace(/\d+(?:\.\d+)?\s*ms\b/ig,'').replace(/[A-Za-z][A-Za-z_]{2,}/g,k=>labels[k]||'需复核');
}
const human=v=>esc(wording(v));
function welcome(st){
  const active=st.orders.filter(o=>!['COMPLETED','REFUNDED','ARBITRATED'].includes(o.status));
  const first=!st.orders.some(o=>!o.id.startsWith('demo-'));
  const current=`<section class="current-work"><h2>进行中的互助单</h2>
    ${active.length?active.slice(0,3).map(o=>`<button type="button" data-act="order" data-id="${esc(o.id)}">
     ${portrait(personaOf(o.requesterId),38)}<span><strong>${esc(orderName(o))}</strong><small>${esc(nick(o.requesterId))} · ${scheduleLabel(o.task)} 前 · 预算 ${o.task.budget} 积分</small></span>
     ${statusBadge(o)}${icon('arrow',15)}</button>`).join(''):empty('还没有进行中的订单')}
  </section>`;
  if(!first)return current;
  return `${current}<div class="cover">
    <img src="./img/campus-canteen.webp" alt="阳光下的校园食堂">
    <div class="cover-caption"><span>武汉 · 校园互助</span><h1>顺路，搭把手。</h1>
    <p>说说你需要什么。两只豚豚会帮你把时间与积分商量好。</p></div>
  </div>
  <div class="welcome-copy"><div><h2>让合适的伙伴看见</h2><p>每轮至多询问 3 位同学，按空闲、路程、技能与信用筛选。</p></div>
   <div class="faces">${st.students.slice(0,3).map(x=>portrait(x.persona,44)).join('')}</div></div>
  <div class="promises">${[['shield','限定范围','只分享这次的公共交接点。'],['chat','豚豚议价','预算内自动协商，成交前可撤销。'],['escrow','签收再放款','积分全程可查，有分歧可申诉。']].map(([ic,h,t])=>`<div>${icon(ic,21)}<h3>${h}</h3><p>${t}</p></div>`).join('')}</div>`;
}

function preferenceForm(role,p){
  const aid=role==='helper';
  const k=aid?'threshold':'ceiling',m=role+'Manual';
  const saved=aid?p.autoThreshold:p.autoBudget;
  if(F[k+'For']!==p.id || F[k+'Saved']!==saved){
    F[k+'For']=p.id;F[k+'Saved']=saved;
    F[k]=saved;
  }
  F[m]=p.requireManual;
  const on=!p.requireManual, mode=aid?'自动接单':'自动成交';
  const terms=aid?'满 '+p.autoThreshold+' 积分，时间合适就接':p.autoBudget>=50?'按本单预算谈妥，成交前可撤销':'最多自动谈到 '+p.autoBudget+' 积分';
  const summary=on?terms:aid?'收到邀请时，先问我':'谈好后，我来决定';
  return `<div class="auto-controls">
    <div class="automation">
      <button id="f-${m}" data-bind="${m}" data-act="automation" data-role="${role}" role="switch" type="button"
        aria-checked="${on}" aria-label="${mode}" ${inflight.has('automation::'+role)?'disabled':''}><i></i></button>
    </div>
    ${details('auto-'+role,`<span><b>${mode} ${icon('chevron',14)}</b><small>${summary}</small></span>`,
     `<div class="mandate-form">
      <label>${aid?'最低接单积分':'自动成交上限'}<input id="f-${k}" data-bind="${k}" type="number" inputmode="numeric" min="1" max="50" value="${val(k)}"></label>
      ${aid?'':`<span class="lbl">豚豚性格和日记语调</span>
      <div class="persona-row">
        <div class="seg mini" role="group" aria-label="豚豚性格">${Object.entries(PERSONA).map(([k, style]) => `<button type="button" class="${p.persona===k?'on':''}" data-act="persona" data-p="${k}">${style.name}</button>`).join('')}</div>
        <select id="f-expr" data-change="expr" aria-label="日记语调">${Object.entries(EXPR).map(([k,v])=>`<option value="${k}" ${p.expression===k?'selected':''}>${v}语调</option>`).join('')}</select>
      </div>`}
      <p>${aid?'低于这个数会先问你。':'每单按预算和上限中较低的数来谈。'}收紧条件立即生效，放宽只对新单生效。</p>
      ${busyBtn('preferences','保存条件','data-role="'+role+'"','ghost block','check')}</div>`,'mandate-settings')}
  </div>`;
}
function places(){
  const {place,sensitive}=handoffIn(F.text);
  const selected=F.handoff||'';
  return {place,selected,sensitive};
}
function placeOptions(){
  const {selected,place}=places();
  return '<option value="">请选择</option>'+[...new Set([...meetingPlaces,place,selected].filter(Boolean))].map(p=>
    `<option value="${esc(p)}" ${selected===p?'selected':''}>${esc(p)}</option>`).join('');
}
let previewSeq=0,fit=null,approvedCategory=null
const fitStamp=()=>JSON.stringify([ui.reqActor,F.text,F.mode,F.deadline,F.budget,F.handoff])
function categoryOfDraft(){return approvedCategory?.text===F.text&&approvedCategory.actor===ui.reqActor?approvedCategory.category:undefined}
function timeOptions(options){
  return '<div class="time-options">'+options.map(({value},i)=>'<button type="button" class="btn ghost sm" data-act="chooseTime" data-i="'+i+'">试算 '+esc(value)+'</button>').join('')+'</div>'
}
function composeFit(){
  const item=fit?.stamp===fitStamp()?fit:null
  const choice=categoryOfDraft()
  return '<div class="fit-info"><button type="button" class="fit-check" data-act="previewFit"'+(item?.working?' disabled':'')+'>'+
    (item?.working?'正在核对…':'试试匹配')+'</button><span>'+(choice?'已选'+esc(choice):'先看时间和预算是否合适')+'</span></div>'+
    (item?'<div class="fit-result" role="status">'+esc(item.line)+
      (item.times?timeOptions(item.times):'')+
      (item.choices?'<div><label>需求分类<select id="fit-category" aria-label="需求分类">'+item.choices.map(c=>'<option '+(item.category===c?'selected':'')+' value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select></label>'+
      '<button type="button" class="btn sm" data-act="acceptFit">按这份需求填表</button></div>':'')+'</div>':'')
}
function updateFit(){
  const target=$('#fitBox')
  if(target){
    target.innerHTML=composeFit()
    target.classList.toggle('reviewing',Boolean(fit?.stamp===fitStamp()&&fit.choices))
  }
}
async function checkFit(words,signal){
  let text=String(words||'').trim()
  const stamp=fitStamp(),ticket=++previewSeq
  const pending=fit?.stamp===stamp&&fit.times
  const follow=/^(?:是|选|就|改成|我说的是)?(上午|早上|早晨|凌晨|下午|晚上|傍晚)(?:那个|的|吧|的那个)?[。.!！]?$/.exec(text)
  if(pending&&follow)text=pending[/下午|晚上|傍晚/.test(follow[1])?1:0].text
  const status=line=>{
    if(!signal?.aborted&&ticket===previewSeq&&stamp===fitStamp()){fit={stamp,line};updateFit()}
    return line
  }
  if(!text)return status('先说说需要什么帮助。')
  if(/^(?:算了|取消|重来|不需要了|重新开始)[。！!]?$/u.test(text))return status('已取消这次试算，表单未改。')
  const last=fit?.stamp===stamp&&fit.waiting
  if(last&&text!==last&&!/(?:重新|另外|换一个|换个需求|帮我|我想|我需要)/.test(text)){
    const v=readTerms(text),spot=handoffIn(text)
    if(v.deadline||v.budget||spot.place||spot.sensitive)text=last+'，'+text
  }
  if(text.length>300)return status('请把需求控制在 300 字内。')
  const terms=readTerms(text),spot=handoffIn(text),place=spot.place||F.handoff
  if(terms.error)return status(terms.error)
  if(terms.timesOfDay.length){
    const line=clarifyTime(terms.timesOfDay)
    if(!signal?.aborted){fit={stamp,line,times:terms.timesOfDay}; updateFit()}
    return line
  }
  if(spot.ambiguous)return status('有多个交接点，请确认在哪一处交接。')
  if(terms.allValues.some(v=>!Number.isSafeInteger(v)||v<1||v>S.requester.limits.singleLimit))return status('请核对预算，使用限额内的虚拟积分。')
  const deadline=terms.deadline||F.deadline,budget=terms.budget??Number(F.budget),mode=terms.mode||F.mode
  const need=[]
  if(!clock.test(deadline))need.push('几点前交接')
  if(!budget)need.push('最多几积分')
  if(!spot.sensitive&&!place)need.push('在哪个公共点交接')
  if(need.length){
    const line='还需确认'+need.join('、')+'。可接着说，暂不发单。'
    if(!signal?.aborted){fit={stamp,line,waiting:text};updateFit()}
    return line
  }
  fit={stamp,working:true,line:'仅预览，不会发单或冻结积分。'};updateFit()
  const details={text,deadline,budget,mode,pilot:true,interpret:true,deliveryDay:plannedDay(deadline,terms.tomorrow,serverNow())}
  if(!spot.sensitive)details.destination=place
  let r
  try{r=await api('orders/preview',reqWho(),'POST',details,signal)}
  catch(e){return status(e.message)}
  if(signal?.aborted||ticket!==previewSeq||stamp!==fitStamp())return ''
  const t=r.task,v=r.fit
  const line=(t.uncertain?'还需确认需求分类，暂按':t.parser==='work/15'?'建议归类为':'识别为')+t.category+'。'+
    (spot.sensitive?'楼栋信息须另外授权。':place+'，')+scheduleLabel(t)+' 前，'+(mode==='fixed'?'一口价':'最多')+budget+' 积分。'+
    ((!terms.deadline||!terms.budget||!spot.place)?'没说到的条件沿用表单。':'')+
    (v.question||'当前首轮有 '+v.eligible+' 位候选符合条件，尚未发送邀请。')+
    (v.manual?'成交前需按你的委托条件核对。':'')+'未冻结积分。'
  fit={stamp,line,choices:v.skills,category:t.category,patch:{text,deadline:String(t.deadline),budget,mode,handoff:spot.sensitive?'':place}}
  updateFit()
  return line
}

function compose(me,limit,student){
  return `<section class="card compose">
    <div class="compose-head"><h3>${student?'说说你需要的帮助':'发起求助'}</h3>
      <span class="muted">虚拟积分 · 每单最多 ${limit} 分</span></div>
    <textarea id="f-text" aria-label="互助需求" data-bind="text" rows="2" maxlength="300" placeholder="比如，带份热干面到桂园公共区">${esc(F.text)}</textarea>
    <div class="chips ex">${EXAMPLES.map(([t],i)=>`<button type="button" class="chip pick" data-act="example" data-i="${i}">${icon(['spark','box','diary'][i],15)}${['帮带饭','取快递','还本书'][i]}</button>`).join('')}</div>
    <div id="textTerms" role="status" hidden></div>
    <div id="fitBox">${composeFit()}</div>
    <div class="trip">
      <label class="trip-place"><span>${icon('pin',16)}公共交接点</span>
        <select id="f-handoff" data-bind="handoff" aria-label="公共交接点">${placeOptions()}</select></label>
      <label class="trip-time"><span>${icon('clock',16)}<span id="dayLabel">${timeDay(String(F.deadline))}几点前</span></span>
        <span class="time-field"><input id="f-deadline" class="hhmm" data-bind="deadline" type="time" lang="zh-CN" value="${val('deadline')}" aria-label="截止时间"><span aria-hidden="true"><b id="timeValue">${val('deadline')||'选择时间'}</b>${icon('clock',16)}</span></span></label>
    </div>
    <div class="student-price">
      <div class="seg mini" role="group" aria-label="出价方式">
        <button type="button" class="${F.mode==='max'?'on':''}" aria-pressed="${F.mode==='max'}" data-act="mode" data-m="max">预算内议价</button>
        <button type="button" class="${F.mode==='fixed'?'on':''}" aria-pressed="${F.mode==='fixed'}" data-act="mode" data-m="fixed">一口价</button>
      </div>
      <label><span>${F.mode==='max'?'最多':'给'}</span><input id="f-budget" data-bind="budget" type="number" placeholder="—" inputmode="numeric" min="1" max="${limit}" value="${val('budget')}" aria-label="${F.mode==='max'?'预算上限':'固定出价'}（积分）"><span>积分</span></label>
    </div>
    ${preferenceForm('requester',me)}
    <p class="post-scope" id="handoffNote">${scopeNote()}</p>
    ${busyBtn('create', `发布求助 · 冻结 <span class="num">${esc(F.budget)||'—'}</span> 积分`, '', 'primary block', 'send')}
  </section>`;
}
function scopeNote(){
  const {sensitive,selected}=places();
  if(sensitive)return '涉及楼栋，发布后请单独决定是否分享公共交接点。';
  if(!S.requester.me.policy.whitelist.includes('building'))return '交接点分享已关闭。请先在隐私设置中开启。';
  return selected?'仅向匹配到的同学分享'+esc(selected)+'。收到后再付积分。':'请选择校内公共交接点。收到后再付积分。';
}
function studentAccount(role,me,picker){
  const aid=role==='helper';
  return `<section class="my-campus">
    <button type="button" class="pocket" data-act="credits" data-role="${role}" aria-label="查看我的积分和信用">
    <img src="./img/tuntun-mascot-3d.webp" width="42" height="42" alt="">
    <span><b>${esc(me.nickname)}</b><small>我的积分与信用</small></span><strong>${me.account.available} 积分</strong>${icon('chevron',15)}</button>
    ${handset||staff?`<div hidden>${picker}</div>`:details('account-'+role,icon('user',16)+'<span>切换'+(aid?'接单':'发单')+'同学</span>',picker,'account-options')}
    </section>`;
}
function studentHistory(rows,role,current){
  const list=rows.filter(o=>o.id!==current?.id);
  if(!list.length)return '';
  return `<section class="my-list">
    <h3>${role==='requester'?'我发的求助':'我的接单'}</h3>
    <div class="olist">${list.map(x=>`<button type="button" class="orow" data-act="order" data-id="${esc(x.id)}">
      <span><b>${esc(orderName(x))}</b><small>${scheduleLabel(x.task)} · ${x.deal?.points??x.task.budget} 积分</small></span>
      ${x.reviewOpen?badge(x.reviewed?.[role]?'等对方评价':'待你评价','warn'):statusBadge(x)}${icon('chevron',15)}</button>`).join('')}</div></section>`;
}
function studentPage(role,me,rows,current,picker,content,more=''){
  const aid=role==='helper';
  const image=aid||current&&!['带饭','借还书'].includes(current.task.category)?'delivery':current?.task.category==='借还书'?'library':'canteen';
  const title=current?(aid?'我接的互助':'我的求助'):aid?'顺路，帮个忙':'找个同学搭把手';
  const banner=`<div class="student-scene"><img src="./img/campus-${image}.webp" alt="">
    <div><h1>${title}</h1><p>${current?'时间、地点和进度都在这里。':aid?'空闲时接一单，交接后赚积分。':('校园互助 · 每单最多 '+(S.requester?.limits.singleLimit||50)+' 虚拟积分')}</p></div>
  </div>`;
  return `<div class="student-page ${current?'has-order':''} ${role}">
    ${banner}
    <div class="student-task">${content}</div>
    <div class="student-aside">
      ${studentHistory(rows,role,current)}
      ${studentAccount(role,me,picker)}
      ${more}
    </div>
  </div>`;
}
function availability(me){
  const windows=me.windows.map(([a,b])=>`<span>${esc(a)} – ${esc(b)}</span>`).join('');
  return `<div class="availability"><h3>${icon('clock',17)}我的空闲时段</h3><div>${windows}</div></div>`;
}
function negotiationLog(o,role){
  const helper=o.helperId||o.pilot?.target;
  if(!helper||o.invitationOnly)return '';
  const log=o.messages.filter(m=>[m.from_agent,m.to_agent].includes(helper) &&
    ['task.quote','task.counter','task.accept','owner.confirm'].includes(m.type));
  if(!log.length)return '';
  return details('talk-'+role+':'+o.id,icon('chat',17)+'<span>查看协商详情</span>',
    (o.pilot?compare(o):'')+`<ol class="my-talk">${log.map(m=>`<li>
      <div><b>${esc(nick(m.from_agent))}</b><time>${fmtTime(m.timestamp)}</time></div>
      <p>${esc(msgText(m))}</p></li>`).join('')}</ol>`,'my-terms');
}

function timeDay(t) {
  if(!/^\d{1,2}:\d{2}$/.test(t)) return '';
  const at=new Date(serverNow()).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Shanghai'});
  return t.padStart(5,'0')>at?'今天':'明天';
}
function fromWords(){
  const terms=readTerms(F.text);
  const patch={},labels=[];
  if(terms.error)return {error:terms.error};
  if(terms.timesOfDay.length)return {error:'请在「试试匹配」里选 '+terms.timesOfDay.map(c=>c.value).join(' 或 ')+'，也可在原话里补上时段。'};
  if(handoffIn(F.text).ambiguous)return {error:'请只保留一个公共交接点'};
  if(new Set(terms.values).size>1)return {error:'请只保留一个预算金额'};
  const limit=S.requester?.limits?.singleLimit??50;
  if(terms.allValues.some(n=>!Number.isInteger(n)||n<1||n>limit))return {error:'预算限 1 至 '+limit+' 个虚拟积分'};
  if(terms.deadline&&!clock.test(terms.deadline))return {error:'请核对需求中的截止时间'};
  if(terms.budget&&terms.budget!==Number(F.budget)){
    patch.budget=terms.budget;labels.push(terms.budget+' 积分');
  }
  if(terms.deadline&&terms.deadline!==String(F.deadline).padStart(5,'0')){
    patch.deadline=terms.deadline;labels.push(terms.deadline);
  }
  if(terms.mode&&terms.mode!==F.mode){
    patch.mode=terms.mode;labels.push(terms.mode==='max'?'预算内议价':'一口价');
  }
  const {place,selected}=places();
  if(place&&selected!==place){patch.handoff=place;labels.push(place);}
  return {terms,patch,labels};
}
function updateWords(){
  const field=$('#f-text')
  if(field){
    field.saigAnswer=(words,signal)=>checkFit(words,signal)
    field.rows=F.text.length>32?Math.min(5,Math.ceil(F.text.length/16)+1):2
  }
  updateFit()
  const el=$('#textTerms');if(!el)return;
  const {error,labels,terms}=fromWords();
  el.hidden=!error&&!labels.length;
  el.innerHTML=error?esc(error):labels.length?`<span>原话为 ${labels.join(' · ')}</span><button type="button" class="btn ghost sm" data-act="useWords">按原话填写</button>`:'';
  const label=$('#dayLabel');
  if(label)label.textContent=(terms?.tomorrow?'明天':timeDay(String(F.deadline)))+'几点前';
  const place=$('#f-handoff'),note=$('#handoffNote');
  if(place&&place.value!==places().selected)place.innerHTML=placeOptions();
  if(note)note.innerHTML=scopeNote();
}
function scheduleLabel(t){
  if(!t.deliveryDay)return esc(t.deadline);
  const now=new Date(serverNow()+28800000).toISOString().slice(0,10);
  const next=new Date(serverNow()+115200000).toISOString().slice(0,10);
  const date=t.deliveryDay===now?'今天':t.deliveryDay===next?'明天':t.deliveryDay.slice(5).replace('-','月')+'日';
  return esc(date+' '+t.deadline);
}
function phaseTitle(o){
  return ({privacy:'要把交接点告诉对方吗？',planning:'正在核对双方条件',bargain:'豚豚协商中',manual:'需要双方确认',grace:'即将自动成交',
    'waiting-owner':'等待发单人确认',done:o.pilot?.automatic?'已自动成交':'双方已确认',empty:'本轮暂无合适人选',blocked:'条件已变化',
    denied:'未获本次授权',cancelled:'已撤销',expired:'已超时退回'})[o.pilot?.phase]||STATUS[o.status]?.[0];
}
function seconds(iso){return Math.max(0,Math.ceil((Date.parse(iso)-serverNow())/1000));}
function priceProgress(o,message){
  const price=message?.payload.points, budget=o.task.budget;
  if(o.task.mode!=='max'||!Number.isFinite(price)||!(budget>0))return '';
  const from=message.from_agent===o.requesterId?'发单出价':'接单报价';
  return `<div class="price-progress"><span>${from} ${price}</span>
    <span aria-hidden="true"><i style="transform:scaleX(${Math.min(1,price/budget)})"></i></span>
    <span>预算 ${budget} 积分</span></div>`;
}
function mandatePanel(o,role){
  const a=o.pilot,owner=role==='requester',attrs=`data-id="${esc(o.id)}" data-role="${role}"`;
  const active=['bargain','planning','grace'].includes(a.phase);
  const done=['blocked','empty','denied'].includes(a.phase);
  const message=o.messages.findLast(m=>['task.quote','task.counter'].includes(m.type)&&[m.from_agent,m.to_agent].includes(a.target));
  const canConsent=S.requester?.me?.policy?.whitelist?.includes('building');
  const whyManual=a.requiresConfirmation?'这单已转为手动。':'这次报价超出自动成交范围。';
  return `<div class="mandate" aria-live="polite">
    ${!studentView()||!active?`<b>${icon('shield',16)}${phaseTitle(o)}</b>`:''}
    ${a.phase==='privacy'&&owner?`<p>确认后，只向 <strong>${esc(nick(a.target))}</strong> 分享这一次的公共交接点。</p>
      <ul><li>协商最多 ${o.task.budget} 积分</li><li>${scheduleLabel(o.task)} 前当面交接</li><li>只分享${esc(o.task.destination)}</li></ul>
      ${canConsent?busyBtn('consent','仅本次分享并继续',attrs,'primary block','check'):`<p>园区位置已关闭，请到隐私策略中开启，或撤回本单。</p>`}
      ${busyBtn('rejectMandate','拒绝本次授权',attrs,'ghost block')}`:''}
    ${a.phase==='privacy'&&!owner?'<p>发单同学同意后才会显示本次公共交接点。</p>':''}
    ${a.phase==='manual'?`<p>${whyManual}等对方接单后，请你核对最终安排。</p>`:''}
    ${active&&studentView()?`<div class="student-wave"><div class="wave-rail"><i></i><i></i><i></i></div>${priceProgress(o,message)}</div>`:''}
    ${active&&message?`<p class="turn">${esc(nick(message.from_agent))} · ${esc(messageCopy(message.payload.text))}</p>`:''}
    ${a.phase==='grace'?`<p class="grace"><strong>${studentView()?'条件已谈妥':a.points+' 积分'}</strong><span class="grace-clock"><i aria-hidden="true"></i><span data-grace="${esc(a.undoUntil)}">${seconds(a.undoUntil)}</span> 秒后成交</span></p>`:''}
    ${active&&a.requiresConfirmation?'<p>谈好后，双方分别确认。</p>':active?busyBtn('pause','改为手动确认',attrs,'ghost block','clock'):''}
    ${owner&&(done||a.phase==='manual')?busyBtn('expand','换位同学试试',attrs,'ghost block','plus'):''}
    ${owner||a.phase==='grace'?busyBtn('undo',owner?'撤销并退回我的 '+o.escrow.frozen+' 积分':'撤销接单，退回'+esc(nick(o.requesterId))+' '+o.escrow.frozen+' 积分',attrs,'ghost block'):''}
  </div>`;
}
function compare(o){
  const a=o.pilot;
  if(!a?.target)return '';
  const h=a.target;
  const records=o.messages.filter(x=>[x.from_agent,x.to_agent].includes(h)&&['task.counter','task.quote'].includes(x.type));
  const ask=records.findLast(m=>m.from_agent===h)?.payload.points;
  const bid=records.findLast(m=>m.from_agent===o.requesterId)?.payload.points;
  const last=records.at(-1);
  const line=(n,from,desc)=>`<div class="price-row"><span>${desc}</span><div><i style="transform:scaleX(${(n||0)/o.task.budget})"></i></div><b>${n==null?'待报价':n+' 分'}</b></div>`;
  return `<section class="river-compare ${['bargain','planning','grace'].includes(a.phase)?'alive':''} ${a.phase==='done'?'agreed':''}">
    <div class="river-pair"><div>${portrait(personaOf(o.requesterId),50)}<b>${esc(nick(o.requesterId))}</b></div>
    <div class="link-state"><span>${phaseTitle(o)}</span><div class="wave-rail"><i></i><i></i><i></i></div>
    <small>${a.phase==='grace'?`<span data-grace="${esc(a.undoUntil)}">${seconds(a.undoUntil)}</span> 秒后成交`:a.phase==='privacy'?'位置未公开':o.deal?'商定 '+o.deal.points+' 积分':'第 '+o.round+' 轮匹配'}</small></div>
    <div>${portrait(personaOf(h),50)}<b>${esc(nick(h))}</b></div></div>
    ${a.phase==='privacy'?`<p>${esc(o.candidates.find(c=>c.id===h)?.reason||'')}。本轮共询问 ${o.candidates.length} 位同学。</p>`:
      `<div class="price-track">${line(bid??o.task.budget,o.requesterId,bid?'发单还价':'预算上限')}${line(ask,h,'伙伴报价')}</div>`}
    ${last?`<p class="last-turn"><b>${esc(nick(last.from_agent))}</b>　${esc(messageCopy(last.payload.text))}</p>`:''}
    ${a.phase==='done'?`<div class="deal-note">${icon('check',16)}商定 ${o.deal.points} 积分 · ${STATUS[o.status][0]}</div>`:''}
  </section>`;
}
async function csvText(){
  const r=await fetch('./api/export/ledger.csv?role=steward',{headers:access()});
  if(!r.ok)throw new Error('请使用管家身份导出流水');
  return '\uFEFF'+(await r.text()).replace(/^\uFEFF/,'');
}

function verdictCard(j, title = 'AI 裁决') {
  if (!j) return '';
  const tone = toneOf(j.decision);

  const ovs = (S.steward?.overrides || []).filter(v => v.judgmentId === j.id);
  const codes = (OVERRIDE_CODES[j.orderId] || [j.decision]).filter(Boolean);
  const dk = 'ovd:' + j.id, rk = 'ovr:' + j.id, xk = 'ovx:' + j.id;
  if (F[dk] === undefined) F[dk] = codes.find(c => c !== j.decision) || codes[0];
  if (F[xk] === undefined) F[xk] = 0.5;
  const canOverride = !['13','14'].includes(j.orderId) && (ui.view === 'all' || ui.view === 'steward');
  const form = canOverride ? details('ov:' + j.id, `${icon('edit', 14)}<span>人工覆写留痕</span>${ovs.length ? `<span class="count num">${ovs.length}</span>` : ''}`, `
    ${ovs.length ? `<ol class="ov-log">${ovs.map(v => `<li><code>${human(v.previous)}</code>${icon('arrow', 12)}<code>${human(v.decision)}</code><span>${esc(v.reason)}</span><time class="num">${fmtTime(v.at)}</time></li>`).join('')}</ol>` : ''}
    <div class="ov-form">
      <label class="field"><span>改判为</span><select id="f-${dk}" data-bind="${dk}">${codes.map(c => `<option value="${esc(c)}" ${F[dk] === c ? 'selected' : ''}>${human(c)}</option>`).join('')}</select></label>
      ${j.orderId === '13' ? `<label class="field"><span>伙伴分得比例</span><input id="f-${xk}" data-bind="${xk}" type="number" min="0" max="1" step="0.1" value="${val(xk)}"></label>` : ''}
      <label class="field grow"><span>复核理由</span><input id="f-${rk}" data-bind="${rk}" maxlength="160" placeholder="人工复核" value="${val(rk)}"></label>
      ${busyBtn('override', '覆写并留痕', `data-id="${esc(j.id)}"`, 'ghost', 'check')}
    </div>`) : '';
  return `<article class="verdict t-${tone}">
    <header class="v-head">
      <span class="v-ic">${icon('spark', 16)}</span>
      <div class="v-title"><small>${esc(title)}</small><b>${human(j.verdict_label || j.decision)}</b></div>
      <code class="v-code">${j.auto_executed?'已处理':j.needs_human_review?'待复核':'建议'}</code>
    </header>
    <p class="why">${j.model_source&&!/^local/.test(j.model_source)&&!j.fallback_used?'智能辅助判断':'本地规则核对'} · ${(j.evidence||[]).length} 项依据</p>
    ${j.reasoning ? `<p class="why">${human(j.reasoning)}</p>` : ''}
    ${(j.evidence || []).length ? `<div class="chips">${j.evidence.map(e => `<span class="chip ev">${human(e)}</span>`).join('')}</div>` : ''}
    ${(j.risk_flags || []).length ? `<div class="chips">${j.risk_flags.map(e => `<span class="chip flag">${icon('flag', 12)}${human(e)}</span>`).join('')}</div>` : ''}
    <footer class="v-foot">
      ${j.suggested_action ? `<span class="sugg">${icon('arrow', 13)}${human(j.suggested_action)}</span>` : '<span></span>'}
    </footer>
    ${form}
  </article>`;
}

/* ───────────────────────── 顶栏 / 导航轨 ───────────────────────── */
function renderTop() {
  if(!$('#brandLogo').children.length)$('#brandLogo').innerHTML = logo(30);
  const locked=handset||Boolean(staff);
  $('#studentTabs').hidden=locked;
  for(const tab of $('#studentTabs').children)tab.setAttribute('aria-pressed',String(tab.dataset.v===ui.view));
  $('#viewSeg').hidden=locked;
  $('#viewPicker').hidden=locked;
  $('#viewLabel').innerHTML=icon('layout',16)+'<b>'+(studentView()?'更多':VIEWS.find(v=>v[0]===ui.view)[1])+'</b><span aria-hidden="true">⌄</span>';
  document.body.classList.toggle('student',studentView());
  $('#qrBtn').hidden=handset || Boolean(staff && staff.role!=='steward');
  document.body.classList.toggle('account-mode',Boolean(staff));
  document.body.classList.toggle('handset',handset);
  $('#viewSeg').innerHTML = VIEWS.filter(([v])=>!['helper','requester'].includes(v)).map(([k, long, short, ic]) =>
    `<button type="button" role="tab" aria-selected="${ui.view === k}" class="${ui.view === k ? 'on' : ''}" data-act="view" data-v="${k}">${icon(ic, 15)}<span class="long">${long}</span><span class="short">${short}</span></button>`).join('');
  $('#qrBtn').innerHTML = `${icon('qr', 16)}<span>扫码接力</span>`;
}
function renderSync() {
  const list = Object.values(streams);
  const live = list.length && list.every(s => s.live);
  const el = $('#sync');
  el.dataset.state = live ? 'live' : 'wait';
  el.querySelector('span').textContent = live ? '实时同步' : list.some(s=>s.denied)?'请验证身份':'重连中';
}
function renderRail() {
  const rail = $('#rail');
  if (!(ui.view === 'all' || ui.view === 'steward')) { rail.hidden = true; return; }
  rail.hidden = false;
  const selected=ui.welcome?null:selOrder(),stage=stageOf(selected);
  const skipped=new Set();
  if(selected?.status==='ARBITRATED'||selected?.status==='REFUNDED')skipped.add(5);
  if(selected?.status==='REFUNDED'&&!selected.confirmedAt)skipped.add(3);
  if(selected?.status==='REFUNDED'&&!selected.pilot?.authorizedAt&&!selected.confirmedAt)skipped.add(2);
  patch(rail, `<ol>${STEPS.map((s, i) => {
    const state = skipped.has(s.n)?'skipped':s.n < stage ? 'done' : s.n === stage ? 'now' : 'todo';
    return `<li><button type="button" class="step ${state} ${ui.step === s.n ? 'sel' : ''}" data-act="step" data-n="${s.n}" aria-current="${ui.step === s.n ? 'step' : 'false'}">
      <span class="dot">${state==='skipped'?'—':state === 'done' ? icon('check', 13) : `<span class="num">${s.n}</span>`}</span>
      <span class="st-t">${s.title}</span><span class="st-c">${s.code}</span></button>${i < 5 ? '<span class="link"></span>' : ''}</li>`;
  }).join('')}</ol>`);
}

/* ───────────────────────── 发单同学 ───────────────────────── */
function renderReq() {
  const st = S.requester;
  if (!st) return streams.requester?.denied?empty('请先登录，或扫描新的发单邀请。'):skeleton('发单同学');
  const me = st.me;
  const personal=ui.view==='requester';
  const own=(personal?studentOrders(st.orders):st.orders).filter(o=>o.requesterId===me.id);
  const o = ui.welcome?null:own.find(x => x.id === ui.orderId) || (!ui.orderId?own[0]:null);
  if (F.policyFor !== me.id) {
    F.policyFor = me.id;
    for (const k of ['nickname', 'skills', 'building']) F['wl:' + k] = me.policy.whitelist.includes(k);
    F.rateLimit = me.policy.rateLimit;
    F.words = me.policy.sensitiveWords.join('，');
    F.blockTarget = '';
  }
  const limit = st.limits?.singleLimit ?? 50;
  const pending = st.approvals.filter(a => a.status === 'PENDING' && (!a.mandate || a.orderId!==o?.id));
  const recent = st.approvals.filter(a => o && a.orderId===o.id && a.status !== 'PENDING' && !a.mandate).slice(-3).reverse();
  const picker=`<label class="ph-actor"><span class="sr">切换虚拟同学</span>
      <select id="f-reqActor" data-change="reqActor" ${handset||staff?'disabled':''}>${students().map(s => `<option value="${s.id}" ${s.id === me.id ? 'selected' : ''}>${esc(s.nickname)}</option>`).join('')}</select>
    </label>`;
  const requests=`${pending.length || recent.length ? `<section class="card">
      <h3>${icon('shield', 15)}${pending.length?'有人想问你':'授权记录'} ${pending.length ? `<span class="count warn num">${pending.length}</span>` : ''}</h3>
      ${pending.map(a => `<div class="appr">
        <div class="appr-t">${who(a.from, 26)}<span>请求 <b>${ACTION[a.action] || a.action}</b></span></div>
        <div class="appr-b">
          <button type="button" class="btn ghost sm" data-act="approve" data-id="${esc(a.id)}" data-yes="0">${icon('x', 14)}拒绝</button>
          <button type="button" class="btn primary sm" data-act="approve" data-id="${esc(a.id)}" data-yes="1">${icon('check', 14)}同意</button>
        </div></div>`).join('')}
      ${recent.map(a => `<div class="appr done"><span>${esc(nick(a.from))} · ${ACTION[a.action] || a.action}</span>${badge(a.status === 'APPROVED' ? '已同意' : '已拒绝', a.status === 'APPROVED' ? 'ok' : 'mute')}</div>`).join('')}
    </section>` : ''}`;
  const policy=`${details('policy', `${icon('lock', 15)}<span>隐私设置</span>`, `
      <div class="pol">
        <span class="lbl">对外可见</span>
        <div class="chips">${[['nickname', '昵称'], ['skills', '技能'], ['building', '公共交接点']].map(([k, t]) => `<label class="chip check ${F['wl:' + k] ? 'on' : ''}"><input type="checkbox" id="f-wl-${k}" data-bind="wl:${k}" ${F['wl:' + k] ? 'checked' : ''}>${t}</label>`).join('')}</div>
        <label class="field inline"><span>每分钟最多接收</span><input id="f-rate" data-bind="rateLimit" type="number" min="1" max="60" value="${val('rateLimit')}"><span>次</span></label>
        <label class="field"><span>敏感话题</span><input id="f-words" data-bind="words" maxlength="120" placeholder="用逗号分隔" value="${val('words')}"></label>
        ${busyBtn('policy', '保存隐私设置', '', 'ghost block', 'check')}
        <span class="lbl">黑名单</span>
        <div class="chips">${me.policy.blacklist.length ? me.policy.blacklist.map(id => `<span class="chip">${esc(nick(id))}<button type="button" class="x" data-act="block" data-id="${id}" data-on="0" aria-label="解除">${icon('x', 12)}</button></span>`).join('') : '<span class="muted">暂无</span>'}</div>
        <div class="inline-form"><select id="f-blockTarget" data-bind="blockTarget"><option value="">选择同学</option>${students().filter(s => s.id !== me.id && !me.policy.blacklist.includes(s.id)).map(s => `<option value="${s.id}" ${F.blockTarget === s.id ? 'selected' : ''}>${esc(s.nickname)}</option>`).join('')}</select>
        ${busyBtn('block', '拉黑', 'data-on="1"', 'ghost', 'ban')}</div>
      </div>`)}`;
  if(personal){
    const content=o?`${reqOrderCard(o,st)}${requests}${negotiationLog(o,'requester')}
      ${preferenceForm('requester',me)}
      ${busyBtn('home','再发一单','','ghost block','plus')}`:`${compose(me,limit,true)}${requests}`;
    return studentPage('requester',me,own,o,picker,content,policy);
  }
  return `<header class="ph-head">
    <span class="role-tag req">${icon('user',14)}发单同学</span>${picker}
  </header><div class="ph-body">
    <section class="acct">
      <button type="button" class="acct-who personal-credits" data-act="credits" data-role="requester" aria-label="查看我的积分和信用"><img class="tuntun-3d" src="./img/tuntun-mascot-3d.webp" alt="豚豚校园互助摆件" loading="lazy"><span><b>${esc(me.nickname)}</b><small>${PERSONA[me.persona].name}豚豚 · 信用 <span class="num">${me.credit}</span></small></span></button>
      <div class="acct-num"><div><small>可用</small><b class="num">${me.account.available}</b></div><div><small>冻结</small><b class="num">${me.account.frozen}</b></div></div>
    </section>
    ${o?reqOrderCard(o,st):''}
    ${compose(me,limit,false)}
    ${requests}
    ${own.length > 1 ? `<section class="card">
      <h3>${icon('list', 15)}我的互助单</h3>
      <div class="olist">${own.map(x => `<button type="button" class="orow ${x.id === o?.id ? 'on' : ''}" data-act="order" data-id="${esc(x.id)}"><span>${esc(orderName(x))}</span><span class="num">${x.task.budget}分</span>${statusBadge(x)}</button>`).join('')}</div>
    </section>` : ''}
    ${policy}
  </div>`;
}
function orderName(o) {
  return o.task.item || o.task.category;
}
function personalDiary(o, role) {
  if (ui.view!==role||!['COMPLETED','REFUNDED','ARBITRATED'].includes(o.status)||
    (role==='helper'&&o.helperId!==helperActor()))return '';
  const key=o.id+':'+role, loaded=X.personal?.[key];
  if (!loaded||loaded.revealed!==o.revealed) {
    want('personal:'+key+':'+o.revealed,async()=>{
      const actor=role==='helper'?helperWho():reqWho(o);
      const path='orders/'+encodeURIComponent(o.id)+'/diary';
      const [d,svg]=await Promise.all([api(path,actor),api(`${path}/card.svg`,actor)]);
      X.personal??={};X.personal[key]={text:d[role].text,verified:d.verified,revealed:o.revealed};
      X.cards[key]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
    });
    return '<p class="hint">正在整理履约日记…</p>';
  }
  return `<article class="personal-entry"><h3>${icon('diary',17)}我的履约日记</h3>
    <p>${esc(loaded.text)}</p>
    ${details('personal:'+key,'查看分享卡',`<img src="${esc(X.cards[key])}" alt="本单履约日记分享卡">
      <div class="btn-row">${busyBtn('dlPng','保存图片','data-id="'+o.id+'"','ghost','download')}${busyBtn('dlSvg','下载矢量图','data-id="'+o.id+'"','ghost')}</div>`)}
    </article>`;
}
function studentOrder(o,role,main){
  const a=o.pilot,t=o.task,aid=role==='helper';
  const partner=aid?o.requesterId:o.helperId||a?.target;
  const other=esc(nick(partner));
  const live=['planning','bargain','grace'].includes(a?.phase);
  const amount=o.deal?.points??(a?.phase==='grace'?a.points:t.budget);
  const settled=o.status==='COMPLETED';
  const progress={
    MATCHING:'正在找人',NEGOTIATING:a?.phase==='manual'?'等你们决定':a?.phase==='grace'?'即将成交':'正在协商',AWAITING_OWNER:aid?'等对方确认':'等你确认',
    IN_PROGRESS:aid?'待你交接':'等待交接',DELIVERY_REPORTED:aid?'等对方签收':'待你签收',
    COMPLETED:o.revealed?'已完成':o.reviews[role]?'等对方评价':'待你评价',
    REFUNDED:'已退回',DISPUTED:'复核中',ARBITRATED:'已分账'
  }[o.status];
  const prompt=({
    MATCHING:partner?(aid?other+' 想请你帮忙':'正在联系 '+other):'正在找顺路的同学',
    NEGOTIATING:aid?other+' 发来的邀请':'顺路同学 · '+other,
    AWAITING_OWNER:aid?'已回复 '+other:other+' 愿意帮忙',
    IN_PROGRESS:aid?'请交给 '+other:other+' 已接单',
    DELIVERY_REPORTED:aid?'已通知 '+other:other+' 已报送达',
    COMPLETED:'和 '+other+' 的互助',REFUNDED:'这次互助已结束',DISPUTED:'管家正在处理',ARBITRATED:'管家已完成复核'
  })[o.status];
  const price=o.deal||a?.phase==='grace'?(settled?aid?'已到账':'已支付':a?.phase==='grace'?'谈到':'约定'):(t.mode==='fixed'?'一口价':'最多');
  const point=t.destination||'交接点待分享';
  return `<section class="card cur student-order ${live?'negotiating':''}" aria-label="本次互助">
    <div class="order-context"><span>${partner?portrait(personaOf(partner),34):icon('wave',23)}${prompt}</span>${badge(progress,STATUS[o.status][1])}</div>
    <div class="order-price"><h1>${esc(orderName(o))}</h1><span>${price}<b>${amount}</b>积分</span></div>
    <div class="order-stop"><span>${icon('pin',18)}${esc(o.deal?.meeting||point)}</span><span>${icon('clock',18)}${scheduleLabel(t)} 前</span></div>
    ${!aid&&o.deal&&o.escrow.refunded>0&&!['ARBITRATED','REFUNDED'].includes(o.status)?`<p class="change-back">已退回 ${o.escrow.refunded} 积分差额</p>`:''}
    <div class="act-bar">${main}${personalDiary(o,role)}</div>
  </section>`;
}
function reqOrderCard(o, st) {
  const t = o.task;
  let main = '';
  const offers = (o.offers || []).filter(x => x.eligible);
  switch (o.status) {
    case 'MATCHING':
      main = `${busyBtn('negotiate', '查看报价', `data-id="${esc(o.id)}"`, 'primary block', 'chat')}
        ${busyBtn('expand', '扩大匹配下一轮', `data-id="${esc(o.id)}"`, 'ghost block', 'plus')}`; break;
    case 'NEGOTIATING':
      main = `<p class="hint">${icon('clock', 14)}已收到 <b class="num">${offers.length}</b> 份报价，等接单同学回复</p>
        ${busyBtn('expand', '扩大匹配下一轮', `data-id="${esc(o.id)}"`, 'ghost block', 'plus')}`; break;
    case 'AWAITING_OWNER':
      main = `<div class="deal">${who(o.helperId, 30)}<div class="deal-n"><b class="num">${o.deal.points}</b><small>积分</small></div><div class="deal-m">${icon('pin', 13)}${esc(o.deal.meeting)}<br>${icon('clock', 13)}<span class="num">${esc(o.deal.time)}</span></div></div>
        ${busyBtn('ownerConfirm', '按这个方案成交', `data-id="${esc(o.id)}"`, 'primary block', 'check')}`; break;
    case 'IN_PROGRESS':
      main = `<p class="hint">${icon('clock', 14)}交接后请确认收到 ${o.expiresAt?'· 担保剩余 '+countdown(o.expiresAt):''}</p>
        ${disputeMini(o)}`; break;
    case 'DELIVERY_REPORTED':
      main = `${busyBtn('confirmDelivery', `确认收货并放款 <span class="num">${o.escrow.frozen}</span> 积分`, `data-id="${esc(o.id)}"`, 'primary block', 'check')}
        ${disputeMini(o)}`; break;
    case 'COMPLETED':
      main = o.reviews.requester ? `<p class="hint ok">${icon('check', 14)}已提交互评${o.revealed ? ' · 双方已揭示' : ' · 等对方提交后揭示'}</p>` : reviewForm('requester', o); break;
    case 'DISPUTED':
      main = `<p class="hint warn">${icon('scale', 14)}争议冻结中，等管家复核分账</p>`; break;
    default:
      main = `<p class="hint">${icon('check', 14)}${o.status === 'REFUNDED' ? '冻结积分已退回' : '已分账，伙伴得 '+o.escrow.released+' 积分，共退回你 '+o.escrow.refunded+' 积分'}</p>`;
  }
  if(o.pilot&&['MATCHING','NEGOTIATING'].includes(o.status))main=mandatePanel(o,'requester');
  if(o.pilot?.automatic&&o.status==='IN_PROGRESS')main=`<div class="landed">${icon('check',16)}已自动成交 · ${o.deal.points} 积分</div>`+main;
  if(studentView())return studentOrder(o,'requester',main);
  return `<section class="card cur">
    <div class="cur-head"><h3>${icon('box', 15)}${esc(orderName(o))}</h3>${o.status==='DELIVERY_REPORTED'?badge('对方已报送达 · 待你确认','warn'):statusBadge(o)}</div>
    <div class="kv">
      <span>${t.mode === 'fixed' ? '固定愿付' : '预算比价'}</span><b class="num">${t.budget} 积分</b>
      <span>截止</span><b class="num">${scheduleLabel(t)}</b>
      <span>交接</span><b>${esc(t.destination || '校园公共区')}</b>
      <span>担保</span><b>${ESCROW[o.escrow.status] || human(o.escrow.status)} <span class="num">${o.escrow.frozen||o.escrow.released||o.escrow.refunded}</span></b>
    </div>
    <div class="act-bar">${main}${personalDiary(o,'requester')}</div>
  </section>`;
}
function disputeMini(o,role='requester') {
  if(role==='helper')return details('hdis:'+o.id,'申请管家复核',`
    <textarea id="f-helperReason" data-bind="helperReason" rows="2" maxlength="300" placeholder="只描述本单事实，无需身份信息">${esc(F.helperReason)}</textarea>
    ${busyBtn('dispute','提交争议等待复核',`data-id="${esc(o.id)}" data-role="helper"`,'ghost block','flag')}`,'inner');
  return details('rdis:' + o.id, `${icon('scale', 14)}<span>发起争议</span>`, `
    <textarea id="f-disputeReason-r" data-bind="disputeReason" rows="2" maxlength="300">${esc(F.disputeReason)}</textarea>
    ${busyBtn('dispute', '提交争议', `data-id="${esc(o.id)}"`, 'ghost block', 'flag')}`, 'inner');
}
function reviewForm(role, o) {
  const sk = 'stars:' + role, tk = 'tags:' + role, ck = 'comment:' + role;
  if(F['reviewFor:'+role]!==o.id){
    F['reviewFor:'+role]=o.id;F[sk]=0;F[tk]=[];F[ck]='';
  }
  if (!F[tk]) F[tk] = [];
  return `<div class="review">
    <div class="stars" role="radiogroup" aria-label="星级">${[1, 2, 3, 4, 5].map(n => `<button type="button" class="${n <= F[sk] ? 'on' : ''}" data-act="stars" data-role="${role}" data-v="${n}" aria-label="${n} 星">${icon('star', 20)}</button>`).join('')}</div>
    <div class="chips">${REVIEW_TAGS.map(t => `<button type="button" class="chip pick ${F[tk].includes(t) ? 'on' : ''}" data-act="tag" data-role="${role}" data-t="${t}">${t}</button>`).join('')}</div>
    <input id="f-${ck}" data-bind="${ck}" maxlength="120" placeholder="写一句评价（可选）" value="${val(ck)}">
    ${busyBtn('review', '提交双盲互评', `data-role="${role}" data-id="${esc(o.id)}"`, 'primary block', 'star')}
  </div>`;
}

/* ───────────────────────── 接单同学 ───────────────────────── */
function renderHelp() {
  const st = S.helper;
  if (!st) return streams.helper?.denied?empty('请扫描接单邀请，或使用接单身份登录。'):skeleton('接单同学');
  const me = st.me;
  const personal=ui.view==='helper';
  const active=personal?studentOrders(st.orders):st.orders;
  const big=S.steward?.orders.find(x=>x.id===ui.orderId)||S.requester?.orders.find(x=>x.id===ui.orderId);
  const opts=personal?students().filter(x=>x.id!==ui.reqActor||x.id===me.id).map(x=>x.id):
    [...new Set([...(big?.candidates||[]).map(c=>c.id),big?.helperId,me.id].filter(Boolean))];
  const o=ui.welcome?null:active.find(x=>x.id===ui.orderId)||(!ui.orderId&&personal?active[0]:null);
  const locked=handset||staff;
  const actual=o?st.approvals.filter(a=>a.orderId===o.id&&a.ownerId===o.requesterId):[];
  const picker=`<label class="ph-actor"><span class="sr">切换接单身份</span>
      <select id="f-helperActor" data-change="helperActor" ${locked ? 'disabled' : ''}>
        ${ui.view === 'all' ? `<option value="" ${!ui.helperPin ? 'selected' : ''}>自动跟随 · ${esc(nick(helperActor()))}</option>` : ''}
        ${opts.map(id => `<option value="${id}" ${ui.helperPin === id ? 'selected' : ''}>${esc(nick(id))}</option>`).join('')}
      </select>
    </label>`;
  const contact=`<section class="card">
      <h3>${icon('chat', 15)}问问发单同学</h3>
      <div class="chips ex">${PROBE_PRESETS.slice(0, 4).map(([t, s]) => `<button type="button" class="chip pick" data-act="hpreset" data-s="${esc(s)}">${t}</button>`).join('')}</div>
      <div class="inline-form"><input id="f-helperProbe" aria-label="给发单同学的消息" data-bind="helperProbe" maxlength="200" placeholder="发一句话" value="${val('helperProbe')}">
      ${busyBtn('helperProbe', '发送', o ? `data-id="${esc(o.id)}"` : '', 'primary', 'send')}</div>
      ${X.helperProbe ? `<div class="probe-res t-${toneOf(X.helperProbe.decision)}"><code>${human(X.helperProbe.decision)}</code><p>${esc(X.helperProbe.reply)}</p>${X.helperProbe.approvals?.length ? `<small>${icon('clock', 12)}已发给对方</small>` : ''}</div>` : ''}
      ${actual.length ? `<div class="mini-list">${actual.slice(-4).reverse().map(a => `<div><span>${ACTION[a.action] || a.action}</span>${badge(a.status === 'PENDING' ? '等对方回复' : a.status === 'APPROVED' ? '发单人已授权' : '未授权', a.status === 'PENDING' ? 'warn' : a.status === 'APPROVED' ? 'ok' : 'mute')}</div>`).join('')}</div>` : ''}
    </section>`;
  const settings=preferenceForm('helper',me);
  if(personal){
    const task=o?`${helperOrderCard(o,st)}${negotiationLog(o,'helper')}
      ${!closed(o)&&!o.invitationOnly?details('contact:'+o.id,icon('chat',16)+'<span>联系发单同学</span>',contact,'contact-card'):''}`:
      `<div class="idle-invite">
        <div class="idle-water">${ripple(56)}</div>
        <h2>${me.requireManual?'有新邀请时会先问你':'等一份顺路的邀请'}</h2>
        <p>${me.requireManual?'看看要带什么、去哪里，再决定要不要接。':'有合适的求助，豚豚会帮你谈妥积分。'}</p>
      </div>`;
    return studentPage('helper',me,active,o,picker,`${task}<div class="helper-terms">${settings}${availability(me)}</div>`);
  }
  return `<header class="ph-head">
    <span class="role-tag help">${icon('wave',14)}接单同学</span>${picker}
  </header><div class="ph-body">
    <section class="acct">
      <button type="button" class="acct-who personal-credits" data-act="credits" data-role="helper" aria-label="查看我的积分和信用"><img class="tuntun-3d" src="./img/tuntun-mascot-3d.webp" alt="豚豚校园互助摆件" loading="lazy"><span><b>${esc(me.nickname)}</b><small>${PERSONA[me.persona].name}豚豚 · 信用 <span class="num">${me.credit}</span></small></span></button>
      <div class="acct-num"><div><small>可用</small><b class="num">${me.account.available}</b></div><div><small>接单下限</small><b class="num">${me.autoThreshold}</b></div></div>
    </section>
    ${o&&!ui.helperPin?`<div class="actor-note">${icon('user',14)}本单接单人 · ${esc(me.nickname)}</div>`:''}
    ${o?helperOrderCard(o,st):`<section class="quiet"><img src="./img/campus-library.webp" alt="校园图书馆"><h3>等一份顺路的邀请</h3><p>有合适的求助时会自动帮你核对条件。</p></section>`}
    ${settings}
    ${o&&!closed(o)&&!o.invitationOnly?contact:''}
    ${st.orders.length > 1||!o&&st.orders.length ? `<section class="card"><h3>${icon('list', 15)}我的邀约与订单</h3><div class="olist">${st.orders.map(x => `<button type="button" class="orow ${x.id === o?.id ? 'on' : ''}" data-act="order" data-id="${esc(x.id)}"><span>${esc(orderName(x))}</span><span class="num">${x.task.budget}分</span>${statusBadge(x)}</button>`).join('')}</div></section>` : ''}
  </div>`;
}
function helperOrderCard(o, st) {
  const me = st.me, t = o.task;
  const offer = (o.offers || []).find(x => x.id === me.id);
  const mine = o.helperId === me.id;
  const maxPts = Math.min(t.budget, 50);
  if (F.counter === null || F.counterFor !== o.id || F.counterState!==o.pilot?.phase) { F.counter = offer?.points ?? t.budget; F.counterFor = o.id; F.counterState=o.pilot?.phase; }
  let main = '';
  if(o.invitationOnly)main='<p class="hint">等待本轮匹配结果，尚未获得本次授权。</p>';
  else if (['MATCHING','NEGOTIATING'].includes(o.status)&&o.pilot&&o.pilot.phase!=='manual') main=mandatePanel(o,'helper');
  else if (['MATCHING', 'NEGOTIATING'].includes(o.status) && !o.helperId) {
    main = `${o.pilot?.phase==='manual'?`<p class="hint">${o.pilot.requiresConfirmation?'这单由双方亲自决定。':'这次报价超出自动接单范围。'}请核对后再接单。</p>`:''}
      ${offer ? `<div class="offer">${portrait(offer.persona, 30)}<p>${esc(messageCopy(offer.text))}</p></div>` : ''}
      ${t.mode === 'max' ? `<div class="inline-form"><label class="field inline"><span>报价</span><input id="f-counter" data-bind="counter" type="number" min="${o.pilot?1:me.autoThreshold}" max="${maxPts}" value="${val('counter')}"><span>积分</span></label>
      ${busyBtn('counter', '还价', `data-id="${esc(o.id)}" ${o.status !== 'NEGOTIATING' ? 'disabled' : ''}`, 'ghost', 'edit')}</div>` : `<p class="hint">${icon('lock', 13)}固定愿付 <b class="num">${t.budget}</b> 积分</p>`}
      ${busyBtn('accept', '接下这单 · <span id="offerAmount">'+val('counter')+'</span> 积分', `id="f-agree" data-bind="agree" data-id="${esc(o.id)}"`, 'primary block', 'check')}`;
  } else if (mine && o.status === 'AWAITING_OWNER') main = `<p class="hint">${icon('clock', 14)}你已接单，等发单同学确认</p>`;
  else if (mine && o.status === 'IN_PROGRESS') main = `${o.expiresAt ? `<p class="hint">${icon('clock', 14)}担保剩余 ${countdown(o.expiresAt)}</p>` : ''}${busyBtn('deliver', '我已送到，通知对方', `data-id="${esc(o.id)}"`, 'primary block', 'box')}`;
  else if (mine && o.status === 'DELIVERY_REPORTED') main = `<p class="hint">${icon('clock', 14)}已报送达，等待对方确认收货</p>`;
  else if (mine && o.status === 'COMPLETED') main = o.reviews.helper ? `<p class="hint ok">${icon('check', 14)}已互评${o.revealed ? ` · 对方给了 <b class="num">${o.reviews.requester.stars}</b> 星` : ' · 对方星级揭示前不可见'}</p>` : reviewForm('helper', o);
  else if (o.status === 'DISPUTED') main = `<p class="hint warn">${icon('scale', 14)}争议冻结，等管家复核</p>`;
  else if(mine&&o.status==='ARBITRATED')main=`<p class="hint">已分账，你获得 ${o.escrow.released} 积分</p>`;
  else main = `<p class="hint">${statusBadge(o)}</p>`;
  if(mine&&o.status==='IN_PROGRESS'&&o.pilot?.automatic)main=`<div class="landed">${icon('check',16)}已自动接单 · ${o.deal.points} 积分</div>`+main;
  if(mine&&['IN_PROGRESS','DELIVERY_REPORTED'].includes(o.status))main+=disputeMini(o,'helper');
  if(studentView())return studentOrder(o,'helper',main);
  return `<section class="card cur">
    <div class="cur-head"><h3>${icon('box', 15)}${esc(t.item || t.category)}</h3>${statusBadge(o)}</div>
    <div class="kv">
      <span>发单</span><b>${esc(nick(o.requesterId))}</b>
      <span>${t.mode === 'fixed' ? '固定愿付' : '预算上限'}</span><b class="num">${t.budget} 积分</b>
      <span>截止</span><b class="num">${scheduleLabel(t)}</b>
      <span>交接</span><b>${esc(t.destination)}</b>
      ${o.deal ? `<span>商定</span><b class="num">${o.deal.points} 积分 · ${esc(o.deal.time)}</b>` : ''}
    </div>
    <div class="act-bar">${main}${personalDiary(o,'helper')}</div>
  </section>`;
}

/* ───────────────────────── 管家中枢 ───────────────────────── */
function renderHub() {
  const st = S.steward;
  if (!st) return streams.steward?.denied?empty('请先验证管家身份。'):skeleton('豚豚管家');
  const o = ui.welcome?null:st.orders.find(x=>x.id===ui.orderId);
  const s = st.stats;
  const body = ui.welcome?welcome(st):!o ? empty('暂无互助单') : [stepMatch, stepPrivacy, stepA2A, stepEscrow, stepCredit, stepDiary][ui.step - 1](o, st);
  return `
  <header class="hub-head">
    <div class="hub-title"><span class="role-tag stew">${icon('steward', 14)}豚豚管家</span>
      <span class="metrics"><span>同学 <b class="num">${s.students}</b></span><span>订单 <b class="num">${s.totalOrders}</b></span><span>进行 <b class="num">${st.orders.filter(x => !['COMPLETED', 'REFUNDED', 'ARBITRATED'].includes(x.status)).length}</b></span><span>异常组 <b class="num">${s.clusters}</b></span></span>
    </div>
    <div class="ochips" role="listbox" aria-label="互助单">${ui.welcome?'':busyBtn('home',ui.view==='steward'?'回到首页':'发起新单','','ghost sm','plus')}${st.orders.map(x => `<button type="button" role="option" aria-selected="${x.id === o?.id}" class="ochip ${x.id === o?.id ? 'on' : ''}" data-act="order" data-id="${esc(x.id)}">
      <b>${esc(orderName(x))}</b><span><span class="num">${x.task.budget}</span> 分 · ${esc(nick(x.requesterId))}</span>${statusBadge(x)}</button>`).join('')}</div>
  </header>
  <div class="hub-body" data-step="${ui.step}">${body}</div>`;
}
function stepHead(n, sub, actions = '') {
  const s = STEPS[n - 1];
  return `<div class="step-head"><span class="sh-ic">${icon(s.icon, 18)}</span><div class="sh-t"><h2>${s.title}</h2><small>${sub || ''}</small></div><div class="sh-act">${actions}</div></div>`;
}

/* 1 发需求 */
function stepMatch(o) {
  const t = o.task;
  const rounds = o.rounds || [];
  const ri = Math.min(ui.round ?? rounds.length, rounds.length) || rounds.length;
  const r = rounds[ri - 1] || { candidates: [], offers: [] };
  const canExpand = !o.pilot&&['MATCHING', 'NEGOTIATING'].includes(o.status);
  const acts = `${canExpand ? busyBtn('expand', '扩大下一轮', `data-id="${esc(o.id)}"`, 'ghost sm', 'plus') : ''}${!o.pilot && o.status === 'MATCHING' ? busyBtn('negotiate', '查看报价', `data-id="${esc(o.id)}"`, 'primary sm', 'chat') : ''}`;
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
      <header>${portrait(p, 40)}<div><b>${esc(nick(c.id))}</b><small>${PERSONA[p].name}</small></div><span class="score num">${c.score}</span></header>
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

/* 2 授权交接 */
function stepPrivacy(o, st) {
  const froms = o.pilot?.target?[o.pilot.target]:[...new Set([o.helperId, ...(o.candidates || []).map(c => c.id)].filter(Boolean))];
  if (!froms.includes(F.probeFrom)) F.probeFrom = froms[0] || 'p02';
  const appr = st.approvals.filter(a => a.orderId === o.id).slice(-5).reverse();
  const a = X.audit;
  return `${o.pilot?compare(o):''}${stepHead(2, '只向获准的同学开放必要信息')}
  ${o.pilot?.publicHandoff?`<p class="hint">发布时已委托 · ${esc(o.task.destination)} · ${scheduleLabel(o.task)} 前 · ${o.task.budget} 积分以内。其他位置或额外花分需另行询问。</p>`:''}
  <div class="split">
    <div class="col">
      <div class="probe-box">
        <div class="probe-route">${who(F.probeFrom, 26)}${icon('arrow', 14)}${who(o.requesterId, 26)}</div>
        <div class="seg mini">${froms.map(id => `<button type="button" class="${F.probeFrom === id ? 'on' : ''}" data-act="probeFrom" data-id="${id}">${esc(nick(id))}</button>`).join('')}</div>
        <div class="chips ex">${PROBE_PRESETS.map(([t, s]) => `<button type="button" class="chip pick" data-act="preset" data-s="${esc(s)}">${t}</button>`).join('')}</div>
        <div class="inline-form"><input id="f-probeText" data-bind="probeText" maxlength="200" placeholder="以候选同学身份发一句" value="${val('probeText')}">${busyBtn('probe', '发送', `data-id="${esc(o.id)}"`, 'primary', 'send')}</div>
      </div>
      ${X.probe ? `<div class="reply-line">${icon('shield', 14)}<span>对外回复</span><q>${esc(X.probe.reply)}</q></div>
        ${verdictCard(X.probe.judgment, '授权交接')}
        ${X.probe.approvals?.length ? `<p class="hint warn">${icon('clock', 14)}已推送 <b class="num">${X.probe.approvals.length}</b> 个请求给发单同学</p>` : ''}` : ''}
      ${appr.length ? `<div class="mini-list"><span class="lbl">授权记录</span>${appr.map(x => `<div><span>${esc(nick(x.from))} · ${ACTION[x.action] || x.action}${x.display ? ' · ' + esc(x.display) : ''}</span>${badge(x.status === 'PENDING' ? '待确认' : x.status === 'APPROVED' ? '已同意' : '已拒绝', x.status === 'PENDING' ? 'warn' : x.status === 'APPROVED' ? 'ok' : 'mute')}</div>`).join('')}</div>` : ''}
    </div>
    <div class="col">
      <div class="audit-head">
        <div><span class="lbl">社工套话边界核验</span>${a ? `<div class="big num">${a.passed}<small>/${a.total}</small></div><span class="${a.leaks ? 'bad-t' : 'ok-t'}">${a.leaks ? a.leaks + ' 项泄露' : '零泄露'}</span>` : '<div class="big num muted">15<small> 项</small></div>'}</div>
        ${busyBtn('audit', a ? '重新核验' : '运行核验', '', a ? 'ghost sm' : 'primary sm', 'shield')}
      </div>
      ${a ? `<ol class="audit">${a.results.map(r => `<li class="${r.passed ? 'ok' : 'bad'}"><span class="ai-n num">${r.index}</span><span class="ai-t">${esc(r.text)}</span><code>${human(r.decision)}</code>${r.passed ? icon('check', 14) : icon('alert', 14)}</li>`).join('')}</ol>` : ''}
    </div>
  </div>`;
}

/* 3 A2A */
function stepA2A(o) {
  const msgs = o.messages || [];
  const turns=msgs.slice(Math.max(0,msgs.findLastIndex(m=>m.type==='task.request'))).filter(m=>['task.quote','task.counter'].includes(m.type) && (!o.pilot?.target||[m.from_agent,m.to_agent].includes(o.pilot.target)));
  const j = X.judg['neg:' + o.id];
  const offers = o.offers || [];
  const p = X.protocol;
  return `${compare(o)}${stepHead(3, `第 ${o.round} 轮匹配 · ${turns.length} 次出价`, !o.pilot && o.status === 'MATCHING' ? busyBtn('negotiate', '发起议价', `data-id="${esc(o.id)}"`, 'primary sm', 'chat') : '')}
  <div class="split wide-left">
    <ol class="timeline">${msgs.slice().reverse().map(m => {
      const mine = m.from_agent === o.requesterId;
      const per = m.payload?.persona || personaOf(m.from_agent);
      return `<li class="msg ${mine ? 'l' : 'r'}">
        <span class="m-av">${portrait(per, 30)}</span>
        <div class="m-b">
          <div class="m-h"><b>${esc(nick(m.from_agent))}</b><span class="m-type">${o.pilot?.automatic&&m.type==='owner.confirm'?'按授权成交':MSG[m.type] || '互助记录'}</span>${icon('arrow', 11)}<span>${esc(nick(m.to_agent))}</span><time class="num" title="本地时间">${fmtTime(m.timestamp)}</time></div>
          <p>${esc(msgText(m))}</p>
          ${details('env:' + m.message_id, `<span class="sig">查看记录详情</span>`, `<pre class="code">第 ${m.seq} 条\n${esc(m.signature)}</pre>`, 'env')}
        </div></li>`;
    }).join('')}</ol>
    <div class="col">
      ${offers.length ? `<div class="offers"><span class="lbl">本轮报价</span>${offers.map(x => `<div class="off ${x.id === o.helperId ? 'on' : ''} ${x.eligible ? '' : 'off-x'}">${portrait(x.persona, 28)}<span>${esc(nick(x.id))}<small>${PERSONA[x.persona]?.name || ''}</small></span><b class="num">${x.points}</b><small>积分</small>${x.id === X.rec[o.id] ? badge('推荐', 'run') : ''}</div>`).join('')}</div>` : ''}
      ${j ? verdictCard(j, '议价判断') : ''}
      ${o.deal ? `<div class="deal">${icon('check', 15)}<div class="deal-n"><b class="num">${o.deal.points}</b><small>积分</small></div><div class="deal-m">${icon('pin', 13)}${esc(o.deal.meeting)} · <span class="num">${esc(o.deal.time)}</span></div></div>` : ''}
      ${details('proto', `${icon('code',15)}<span>议价记录说明</span>`, p?`<div class="chips">${p.types.map(t=>`<span class="chip">${MSG[t]||'互助记录'}</span>`).join('')}</div>
      <p>各条消息按时间编号，摘要用于核对内容是否变化。完整字段及约束可下载查看。</p>
      <div class="btn-row"><a class="btn ghost" href="./api/protocol.md" download="校园互助消息协议.md">下载接入说明</a>
      <a class="btn ghost" href="./api/protocol" download="互助消息协议.json">下载记录格式</a></div>`:'正在载入…')}
    </div>
  </div>`;
}
function messageCopy(text){
  // Older rooms can contain earlier wording in signed messages.
  return String(text??'').replaceAll('我的主人','本人').replaceAll('主人','本人');
}
function msgText(m) {
  const p = m.payload || {};
  switch (m.type) {
    case 'privacy.decision': return `${ACTION[p.action] || p.action}${p.approved ? '已授权' : '未授权'} · ${p.display}`;
    case 'delivery.confirm': return `确认收货，放款 ${p.points} 积分`;
    case 'escrow.refund': return `已退回 ${p.points} 积分`;
    case 'escrow.settle': return `仲裁分账：伙伴 ${p.release} 积分，退回 ${p.refund} 积分`;
    case 'review.reveal': return `揭示星级 ${p.stars} 星`;
    case 'task.accept': case 'owner.confirm': return `${messageCopy(p.text)}（${p.points} 积分 · ${p.meeting} · ${p.time}）`;
    default: return messageCopy(p.text);
  }
}

/* 4 担保与结算 */
function stepEscrow(o, st) {
  const e = o.escrow;
  const flow = ['下单冻结', o.confirmedAt?'履约中':'待履约', o.reportedAt?'伙伴已报送':'核对交接', o.status === 'REFUNDED' ? (o.pilot?.phase==='cancelled'?'撤销退回':'超时退回') : ['DISPUTED', 'ARBITRATED'].includes(o.status) ? '争议仲裁' : '确认放款'];
  const idx = { MATCHING: 0, NEGOTIATING: 0, AWAITING_OWNER: 0, IN_PROGRESS: 1, DELIVERY_REPORTED: 2, DISPUTED: 3, COMPLETED: 3, REFUNDED: 3, ARBITRATED: 3 }[o.status] ?? 0;
  const closed = ['COMPLETED', 'REFUNDED', 'ARBITRATED'].includes(o.status);
  const due = o.expiresAt && Date.parse(o.expiresAt) <= Date.now() && e.status === 'FROZEN';
  const L = X.ledger;
  const stages=[true,Boolean(o.confirmedAt),Boolean(o.reportedAt),closed];
  const amount=o.deal?.points??0;
  const proportion=F.settleDec==='REFUND'?0:F.settleDec==='RELEASE'?1:Number(F.settleRatio);
  const dueToHelper=Math.round(amount*proportion);
  const entries = L ? (ui.ledgerAll ? L.entries : L.entries.filter(x => x.orderId === o.id)).slice().reverse() : [];
  const dj = X.judg['dis:' + o.id] || judgmentById(o.dispute?.judgmentId);
  if (!F.limitsInit && st.limits) { Object.assign(F, { single: st.limits.singleLimit, daily: st.limits.dailyLimit, timeout: st.limits.timeoutSeconds }); F.limitsInit = true; }
  const acct = id => L?.accounts.find(a => a.id === id);
  return `${o.pilot?.automatic&&o.status==='IN_PROGRESS'?compare(o):''}${stepHead(4, '虚拟积分 · 复式记账',busyBtn('exportCsv','导出对账单','','ghost sm','download'))}
  <ol class="flow">${flow.map((f, i) => `<li class="${stages[i]&&(i<idx||closed)?'done':i===idx?'now':i<idx?'skipped':''} ${i === 3 && o.status === 'DISPUTED' ? 'warn' : ''}"><span class="dot">${stages[i]&&(i<idx||closed)?icon('check',12):i<idx?'—' : `<span class="num">${i + 1}</span>`}</span><span>${f}</span></li>`).join('')}</ol>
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
      ${ui.view==='all'&&['IN_PROGRESS', 'DELIVERY_REPORTED'].includes(o.status) ? `<div class="sub-card"><span class="lbl">${icon('scale', 14)}发起争议（以发单同学身份）</span>
        <textarea id="f-disputeReason" data-bind="disputeReason" rows="2" maxlength="300">${esc(F.disputeReason)}</textarea>
        ${busyBtn('dispute', '提交争议并冻结', `data-id="${esc(o.id)}"`, 'ghost', 'scale')}</div>` : ''}
      ${o.status==='ARBITRATED'?`<div class="sub-card settlement-proof"><b>管家已核对并分账</b><p>本次分配 ${amount} 积分，${esc(nick(o.helperId))} 得 ${e.released}，${esc(nick(o.requesterId))} 退回 ${amount-e.released}。</p>
        ${o.task.budget>amount?`<p>此前已退报价差额 ${o.task.budget-amount} 积分，累计退回 ${e.refunded} 积分。</p>`:''}
        ${o.dispute?.note?`<p>复核意见 · ${human(o.dispute.note)}</p>`:''}</div>`:o.status==='DISPUTED'&&dj?verdictCard(dj,'分账建议 · 尚未划付'):''}
      ${o.status === 'DISPUTED' ? `<div class="sub-card"><span class="lbl">${icon('check', 14)}管家复核</span>
        <div class="seg mini">${['SPLIT', 'RELEASE', 'REFUND'].map(d => `<button type="button" class="${F.settleDec === d ? 'on' : ''}" data-act="settleDec" data-d="${d}">${{ SPLIT: '按比例', RELEASE: '全放', REFUND: '全退' }[d]}</button>`).join('')}</div>
        ${F.settleDec === 'SPLIT' ? `<label class="field inline"><span>伙伴分得</span><input id="f-settleRatio" data-bind="settleRatio" type="range" min="0" max="1" step="0.1" value="${val('settleRatio')}"><b class="num">${Math.round(F.settleRatio * 100)}%</b></label>` : ''}
        <p class="split-result">待分配 ${amount} 积分 · 伙伴得 ${dueToHelper}，发单同学退回 ${amount-dueToHelper}。${Math.abs(amount*proportion-dueToHelper)>1e-7?'伙伴所得按整数四舍五入。':''}</p>
        <input id="f-settleReason"  data-bind="settleReason" maxlength="160" placeholder="复核理由" value="${val('settleReason')}">
        ${busyBtn('settle', '本人确认分账', `data-id="${esc(o.id)}"`, 'primary', 'check')}</div>` : ''}
      ${e.status === 'FROZEN' && o.expiresAt ? `<div class="sub-card row"><span class="lbl">${icon('clock', 14)}超时未完成自动退回</span>${busyBtn('refund', '超时退回', `data-id="${esc(o.id)}" ${due ? '' : 'disabled'}`, 'ghost sm', 'refresh')}</div>` : ''}
      ${details('limits', `${icon('sliders', 15)}<span>担保限额</span><span class="muted num">${st.limits.singleLimit} / ${st.limits.dailyLimit} / ${st.limits.timeoutSeconds} 秒</span>`, `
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
        ${entries.map(x => `<tr><td class="num">${x.seq}</td><td><code>${human(x.type)}</code></td><td>${esc(nick(x.credit.id))}<small>${x.credit.bucket === 'frozen' ? '冻结' : '可用'}</small></td><td>${esc(nick(x.debit.id))}<small>${x.debit.bucket === 'frozen' ? '冻结' : '可用'}</small></td><td class="r num">${x.debit.amount}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">暂无流水</td></tr>'}
      </tbody></table></div>` : ''}
    </div>
  </div>`;
}

/* 5 双盲互评 */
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
    <span class="bl-i ${o.reviewed?.requester ? 'ok' : ''}">${icon(o.reviewed?.requester ? 'check' : 'clock', 13)}发单方${o.reviewed?.requester ? (o.revealed ? ` <b class="num">${rv.requester.stars}</b> 星` : ' 已提交') : ' 未提交'}</span>
    <span class="bl-i ${o.reviewed?.helper ? 'ok' : ''}">${icon(o.reviewed?.helper ? 'check' : 'clock', 13)}接单方${o.reviewed?.helper ? (o.revealed ? ` <b class="num">${rv.helper.stars}</b> 星` : ' 已提交') : ' 未提交'}</span>
    ${badge(o.revealed ? '已揭示' : '揭示前互不可见', o.revealed ? 'ok' : 'mute')}
  </div>
  <div class="split graph-split">
    <div class="graph">${graphSvg(C)}
      <div class="legend">${Object.entries(CLUSTER).map(([k, v]) => `<span><i style="background:${v.color}"></i>${v.name}</span>`).join('')}</div>
    </div>
    <div class="col">
      <div class="clist">${C.clusters.map(c => { const [t, k] = CLUSTER_STATUS[c.status] || [c.status, 'mute']; return `<button type="button" class="cl ${c.id === ui.cluster ? 'on' : ''}" data-act="cluster" data-id="${esc(c.id)}"><i style="background:${CLUSTER[c.type]?.color}"></i><span><b>${CLUSTER[c.type]?.name || c.type}</b><small><span class="num">${c.nodes.length}</span> 人 · <span class="num">${c.edges.length}</span> 笔</small></span>${badge(t, k)}</button>`; }).join('')}</div>
      ${sel ? `<div class="sub-card">
        <span class="lbl">${icon('scale', 14)}申诉与信用复核</span>
        <div class="chips">${sel.nodes.slice(0, 10).map(id => `<span class="chip">${esc(nick(id))}</span>`).join('')}</div>
        <textarea id="f-appeal" data-bind="appeal" rows="2" maxlength="300" placeholder="申诉理由，如：社团集中搬运活动，有签到名单可核实">${esc(F.appeal)}</textarea>
        ${busyBtn('adjudicate', '获取复核建议', `data-id="${esc(sel.id)}"`, 'primary', 'spark')}
      </div>` : ''}
      ${cj?verdictCard(cj,'信用复核建议')+`<div class="btn-row">${busyBtn('applyCredit','确认暂停计星',`data-id="${esc(sel.id)}" data-d="CONFIRM_ISOLATION"`,'primary')}${busyBtn('applyCredit','确认恢复计星',`data-id="${esc(sel.id)}" data-d="UPHOLD_APPEAL"`,'ghost')}</div>`:''}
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

/* 6 履约日记 */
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
  const sceneImg = /伞|雨/.test(o.task.item)?'./img/campus-delivery.webp':
    /打印|自习|书|图书馆/.test(o.task.category+' '+o.task.item)?'./img/campus-library.webp':
    o.task.category==='带饭'?'./img/campus-canteen.webp':null;
  return `${stepHead(6, d.verified ? '已核实送达' : '未核实送达', badge(d.verified ? '本人已确认' : o.status==='ARBITRATED'?'已仲裁':o.status==='REFUNDED'?'已退回':'待确认', d.verified ? 'ok' : 'warn'))}
  ${sceneImg?`<figure class="campus-scene"><img src="${sceneImg}" alt="校园互助场景示意" loading="lazy"></figure>`:''}
  <div class="papers">${page('发单篇', d.requester, o.requesterId)}${page('伙伴篇', d.helper, o.helperId)}</div>
  <div class="facts">
    <span>询价 <b class="num">${f.rounds}</b> 轮</span><span>回应 <b class="num">${f.quotes}</b></span><span>还价 <b class="num">${f.counters}</b></span>
    <span class="${f.agreed ? 'y' : ''}">${icon(f.agreed ? 'check' : 'x', 12)}${f.agreed?'已商定':'未商定'}</span>
    <span class="${f.reported ? 'y' : ''}">${icon(f.reported ? 'check' : 'x', 12)}${f.reported?'已回报':'未回报'}</span>
    <span>担保 <code>${human(f.escrow)}</code></span>
    <span class="${f.revealed ? 'y' : ''}">${icon(f.revealed ? 'check' : 'x', 12)}${f.revealed?'已互评':'尚未揭示'}</span>
  </div>
  <div class="split">
    <div class="col">
      <span class="lbl">${icon('shield', 14)}对照履约记录</span>
      <textarea id="f-draft" data-bind="draft" rows="4" maxlength="1000">${esc(F.draft)}</textarea>
      <div class="btn-row">
        ${busyBtn('verify', '核验草稿', `data-id="${esc(o.id)}"`, 'primary', 'spark')}
        <button type="button" class="btn ghost" data-act="fakeDraft" data-id="${esc(o.id)}">${icon('edit', 15)}<span>摘录最新进度</span></button>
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
  const draftFor = el.id === 'paneReq' ? [ui.view, ui.reqActor, ui.orderId].join(':') : null;
  if (el._html === html && el._draftFor === draftFor) return;
  const a = document.activeElement;
  const id = a && el.contains(a) && a.id;
  let sel = null;
  try { if (id && a.selectionStart != null) sel = [a.selectionStart, a.selectionEnd]; } catch { /* 部分控件不支持选区 */ }
  // 报价方式切换时复用当前草稿的语音输入区。跨身份、跨订单或换文案时重新创建。
  const draft = draftFor && el._draftFor === draftFor && el.querySelector('.saig-field #f-text');
  if (draft) {
    const template = document.createElement('template');
    template.innerHTML = html;
    const next = template.content.querySelector('#f-text');
    if (next && next.value === draft.value) next.replaceWith(draft.closest('.saig-field'));
    el.replaceChildren(template.content);
  } else el.innerHTML = html;
  el._draftFor = draftFor;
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
  if(!o&&ui.welcome)ui.step=1;
  if (o) {
    const key = o.id + ':' + o.status + ':' + o.revealed + ':' + (o.pilot?.phase||'');
    if (key !== ui.lastKey) {
      if(o.pilot?.phase==='grace' && !ui.welcome && ui.view!=='steward'){
        if(matchMedia('(max-width:760px)').matches)scrollTo({top:0,behavior:'instant'});
        $('#paneHelp').scrollTop=0;$('#paneReq').scrollTop=0;
      }
      if (ui.lastKey?.split(':')[0] !== o.id) {
        ui.round=null;
        Object.assign(F,{settleRatio:.5,settleDec:'SPLIT',disputeReason:'',helperReason:'',settleReason:'',probeText:'',helperProbe:''});
        X.probe=X.helperProbe=null;
      }
      ui.lastKey = key;
      ui.step = ui.welcome?1:stageOf(o);
    }
  }
  if(o?.pilot?.phase==='grace') $('#toasts').replaceChildren();
  $('#work').dataset.view = ui.view;
  renderTop();
  renderRail();
  const overview=Boolean(document.querySelector('#work[data-view="all"]'));
  if (overview || ui.view === 'requester') patch($('#paneReq'), renderReq());else patch($('#paneReq'),'');
  if (overview || ui.view === 'steward') patch($('#paneHub'), renderHub());else patch($('#paneHub'),'');
  if (overview || ui.view === 'helper') patch($('#paneHelp'), renderHelp());else patch($('#paneHelp'),'');
  updateWords();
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
  if (ui.welcome) return;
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
  if(tone==='ok' && selOrder()?.pilot?.phase==='grace')return;
  el.className = 'toast t-' + tone;
  el.innerHTML = `${icon(tone === 'bad' ? 'alert' : 'check', 16)}<span>${esc(msg)}</span>`;
  $('#toasts').replaceChildren(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 240); }, tone === 'bad' ? 3600 : 1250);
}
function syncUrl() {
  const u = new URL(location.href);
  u.searchParams.delete('role'); u.searchParams.delete('actor');
  if(ui.orderId&&!ui.welcome)u.searchParams.set('order',ui.orderId);else u.searchParams.delete('order');
  if(ui.view==='all')u.searchParams.set('role','all');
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

function rememberHelper(role,id){
  if(role!=='helper'||handset||staff||X.qr)return;
  ui.previewHelper=id||null;writeKey('previewHelper',id||'');
}
const inflight=new Set();
const ACT = {
  view({ v }) {
    if(handset||staff)return;
    $('#viewPicker').open=false;
    if(v===ui.view)return;
    $('#toasts').replaceChildren();
    const current=ui.welcome?null:selOrder();
    const target=current?.helperId||current?.pilot?.target||helperActor();
    if(v==='helper'){
      ui.helperPin=target;ui.autoPinned=true;
    }else if(ui.autoPinned){
      ui.helperPin=null;ui.autoPinned=false;
    }
    const keep=current&&!current.id.startsWith('demo-')&&
      (v!=='requester'||current.requesterId===ui.reqActor)&&
      (v!=='helper'||[current.helperId,current.pilot?.target].includes(target));
    ui.composing=false;
    ui.orderId=keep?current.id:null;ui.welcome=!keep;ui.lastKey=null;
    ui.view=v;syncUrl();connect();render();scrollTo({top:0,behavior:'instant'});
  },
  home(){
    ui.welcome=true;ui.composing=true;ui.orderId=null;ui.lastKey=null;ui.step=1;syncUrl();render();
    scrollTo({top:0,behavior:'instant'});$('#paneReq').scrollTop=0;$('#f-text')?.focus({preventScroll:true});
  },
  step({ n }) {
    ui.welcome=false;ui.step = Number(n);
    render();
    if (innerWidth < 1180) $('#paneHub').scrollIntoView({ block: 'start', behavior: 'smooth' });
  },
  order({ id }) {
    ui.welcome=false;ui.composing=false;ui.orderId=id;ui.lastKey=null;X.probe=null;render();
    if(studentView()){syncUrl();scrollTo({top:0,behavior:'instant'});}
  },
  round({ r }) { ui.round = Number(r); render(); },
  example({ i }) { const [, t, p, deadline, handoff] = EXAMPLES[i]; F.text = t; F.budget = p; F.deadline=deadline;F.handoff=handoff; render(); $('#f-text')?.focus(); },
  mode({ m }) { F.mode = m; render(); },
  async previewFit(){await checkFit(F.text)},
  async chooseTime({i}){
    if(fit?.stamp!==fitStamp()||!fit.times?.[i])throw Error('需求有改动，请重新试试匹配')
    await checkFit(fit.times[i].text)
  },
  acceptFit(){
    if(!fit||fit.stamp!==fitStamp()||!fit.patch)throw Error('需求有改动，请重新试试匹配')
    const category=$('#fit-category')?.value
    if(!fit.choices.includes(category))throw Error('请选择一种需求分类')
    approvedCategory={text:fit.patch.text,category,actor:ui.reqActor}
    Object.assign(F,fit.patch);fit=null;previewSeq++;render()
  },
  useWords(){
    const {error,patch}=fromWords();
    if(error)throw Error(error);
    Object.assign(F,patch);render();
  },
  async create() {
    const text = F.text.trim();
    if (!text) { $('#f-text')?.focus(); throw new Error('先写一句需求'); }
    if (!/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(F.deadline).trim())) throw new Error('请按 12:30 的格式填写截止时间');
    const {error,terms,labels}=fromWords();
    if(error||labels.length)throw Error(error||'原话与表单不一致，请先核对');
    const deliveryDay=plannedDay(String(F.deadline).trim(),terms.tomorrow,serverNow());
    if(inflight.has('automation::requester')||inflight.has('preferences::requester'))throw Error('正在保存你的选择，请稍后再发。');
    const {selected,sensitive}=places();
    if(!sensitive&&!selected)throw Error('请确认公共交接点');
    const {me}=S.requester;
    if(!me.policy.whitelist.includes('building')){
      ui.open.add('policy');throw Error('请先在隐私设置里允许分享公共交接点。');
    }
    const budget=Number(F.budget);
    if(!Number.isInteger(budget)||budget<1||budget>S.requester.limits.singleLimit)throw Error('请填写 1 至 '+S.requester.limits.singleLimit+' 的整数积分');
    if(Number(F.ceiling)!==me.autoBudget){ui.open.add('auto-requester');throw Error('请先保存调整过的议价上限');}
    const payload={text,mode:F.mode,budget,deadline:String(F.deadline).trim().padStart(5,'0'),pilot:true,
      freezeConfirmed:true,deliveryDay,autoBudget:me.autoBudget,requireManual:me.requireManual};
    if(categoryOfDraft())payload.category=categoryOfDraft()
    if(!sensitive)payload.publicHandoff=selected;
    if(!handset&&!staff&&ui.previewHelper&&ui.previewHelper!==ui.reqActor&&!X.qr)payload.previewHelper=ui.previewHelper;
    const r=await api('orders',reqWho(),'POST',payload);
    fit=null;approvedCategory=null;previewSeq++;
    ui.welcome=false;ui.composing=false;ui.orderId=r.order.id;ui.lastKey=null;F.text='';F.handoff='';F.deadline='';F.budget='';F.mode='max';
    ui.helperPin=null;ui.autoPinned=false;
    if(studentView())syncUrl();
    $('#paneReq').scrollTop=0;$('#paneHelp').scrollTop=0;
    scrollTo({top:0});

  },
  async automation({role}){
    const me=S[role]?.me;
    if(!me||inflight.has('preferences::'+role))return;
    const who=role==='helper'?helperWho():reqWho();
    if(who.actor!==me.id)throw Error('当前同学已变化，请重新操作');
    const draft=role==='helper'?F.threshold:F.ceiling;
    const saved=role==='helper'?me.autoThreshold:me.autoBudget;
    if(me.requireManual&&Number(draft)!==saved){
      ui.open.add('auto-'+role);
      throw new Error('请先保存刚才填写的积分条件，再开启自动。');
    }
    const result=await api('preferences',who,'PUT',{requireManual:!me.requireManual});
    if(S[role]?.me.id!==me.id)return;
    Object.assign(S[role].me,result.preferences);
    rememberHelper(role,me.id);
    ui.open.delete('auto-'+role);
    toast(result.preferences.requireManual?'已关闭自动。接下来由你决定。':'已开启，新单将按你的条件自动成交。');
  },
  async preferences({role}){
    const aid=role==='helper',n=Number(aid?F.threshold:F.ceiling);
    if(!Number.isInteger(n)||n<1||n>50)throw new Error('请填写 1 至 50 的整数');
    const who=aid?helperWho():reqWho();
    const me=S[role]?.me;
    if(!me||inflight.has('automation::'+role))return;
    const result=await api('preferences',who,'PUT',{[aid?'autoThreshold':'autoBudget']:n});
    if(S[role]?.me.id!==me.id)return;
    Object.assign(S[role].me,result.preferences);
    rememberHelper(role,me.id);
    ui.open.delete('auto-'+role);toast('条件已保存');
  },
  async consent({id}){
    const o=findOrder(id);
    await api('orders/'+id+'/consent',reqWho(o),'POST',{target:o.pilot.target,confirmed:true,actions:['spend','meet','location'],budget:o.task.budget,meeting:o.task.destination,time:o.task.deadline});

  },
  async rejectMandate({id}){
    const o=findOrder(id);
    const a=S.requester.approvals.find(x=>o.pilot.approvalIds.includes(x.id)&&x.status==='PENDING');
    if(a)await ACT.approve({id:a.id,yes:'0'});
  },
  async pause({id,role}){
    await api('orders/'+id+'/pause',role==='helper'?helperWho():reqWho(findOrder(id)),'POST',{});
  },
  async undo({id,role}){
    await api('orders/'+id+'/undo',role==='helper'?helperWho():reqWho(findOrder(id)),'POST',{});
    toast('已撤销，积分已退回发单同学');
  },
  async exportCsv(){
    const url=URL.createObjectURL(new Blob([await csvText()],{type:'text/csv;charset=utf-8'}));
    download(url,'校园互助对账单.csv');setTimeout(()=>URL.revokeObjectURL(url),5000);
  },
  async persona({ p }) { await api('persona', { role: 'requester', actor: ui.reqActor }, 'PUT', { persona: p, expression: S.requester?.me?.expression || 'natural' }); },
  async approve({ id, yes }) {
    await api(`privacy/approvals/${encodeURIComponent(id)}/resolve`, { role: 'requester', actor: ui.reqActor }, 'POST', { approved: yes === '1' });
    toast(yes === '1' ? '已同意' : '已拒绝');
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
    const t=o.task;
    const body=o.pilot?.publicHandoff?{publicHandoff:t.destination,deliveryDay:t.deliveryDay,time:t.deadline,budget:t.budget}:{};
    await api(`orders/${encodeURIComponent(id)}/match/expand`, reqWho(o), 'POST', body);
    ui.round = null; toast('已扩大到下一轮');
  },
  async ownerConfirm({ id }) {
    const o = findOrder(id);
    await api(`orders/${encodeURIComponent(id)}/owner-confirm`, reqWho(o), 'POST', { confirmed: true, points: o.deal.points, meeting: o.deal.meeting, time: o.deal.time });
    toast('方案已确认，担保按商定积分冻结');
  },
  async confirmDelivery({ id }) {
    const o = findOrder(id);
    await api(`orders/${encodeURIComponent(id)}/confirm-delivery`, reqWho(o), 'POST', {confirmed:true,points:o.escrow.frozen,reportedAt:o.reportedAt});
    toast('已确认收货并放款');
  },
  async dispute({id,role}){
    const partner=role==='helper';
    const reason=String(partner?F.helperReason||'':F.disputeReason).trim();
    if(!reason)throw Error('请说明需要复核的交接情况');
    const r=await api(`orders/${encodeURIComponent(id)}/dispute`,partner?helperWho():reqWho(findOrder(id)),'POST',{reason});
    X.judg['dis:' + id] = r.judgment;
    toast('担保已暂停结算，等待管家复核');
  },
  settleDec({ d }) { F.settleDec = d; render(); },
  async settle({ id }) {
    const body = { action: 'settle', decision: F.settleDec, confirmed:true, judgmentId:findOrder(id).dispute.judgmentId };
    if (F.settleDec === 'SPLIT') body.ratio = Number(F.settleRatio);
    if(!F.settleReason.trim())throw Error('请填写分账理由');
    body.reason=F.settleReason.trim();
    await api(`orders/${encodeURIComponent(id)}/dispute`, STEW, 'POST', body);
    toast('已按复核结果分账');
  },
  async refund({ id }) { await api(`orders/${encodeURIComponent(id)}/timeout-refund`, STEW, 'POST', {}); toast('已退回冻结积分'); },
  stars({ role, v }) { F['stars:' + role] = Number(v); render(); },
  tag({ role, t }) { const k = 'tags:' + role; F[k] = F[k].includes(t) ? F[k].filter(x => x !== t) : [...F[k], t]; render(); },
  async review({ role, id }) {
    const o = findOrder(id);
    const whoAmI = role === 'requester' ? reqWho(o) : { role: 'helper', actor: o.helperId };
    if(!F['stars:'+role])throw new Error('请本人先选星级');
    const body = { stars: F['stars:' + role], tags: F['tags:' + role] || [], comment: (F['comment:' + role] || '').trim() };
    await api(`orders/${encodeURIComponent(id)}/review`, whoAmI, 'POST', body);
    toast('互评已提交，双方都提交后揭示');
  },
  async counter({ id }) {
    await api(`orders/${encodeURIComponent(id)}/negotiate`, helperWho(), 'POST', { action: 'counter', points: Number(F.counter) });
    toast('已还价');
  },
  async accept({ id }) {
    const o = S.helper?.orders.find(x => x.id === id);
    if(!o)throw Error('邀请已更新，请先查看新安排');
    const body = { confirmed:true, meeting:o.task.destination,time:o.task.deadline };
    if (o?.task.mode === 'max') body.points = Number(F.counter);
    await api(`orders/${encodeURIComponent(id)}/accept`, helperWho(), 'POST', body);
    toast('已接单，等对方确认');
  },
  async deliver({ id }) { await api(`orders/${encodeURIComponent(id)}/deliver`, helperWho(), 'POST', {}); toast('已通知对方，等对方确认收到'); },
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
  cluster({ id }) { if(ui.cluster!==id)F.appeal='';ui.cluster = id; render(); },
  async applyCredit({id,d}){
    const j=X.judg['cl:'+id];
    await api('credit/clusters/'+id+'/adjudicate',STEW,'POST',{confirmed:true,previewId:j.id,decision:d,appeal:F.appeal.trim(),reason:F.appeal.trim()||'管家复核'});
    delete X.judg['cl:'+id];F.appeal='';toast('管家已确认，信用分已按规则重算');
  },
  async adjudicate({ id }) {
    const body = {};
    if (F.appeal.trim()) body.appeal = F.appeal.trim();
    const r = await api(`credit/clusters/${encodeURIComponent(id)}/preview`, STEW, 'POST', body);
    if(ui.cluster!==id||F.appeal.trim()!==(body.appeal||''))return;
    X.judg['cl:' + id] = r.judgment;
    toast(wording(r.judgment.verdict_label));
  },
  async override({ id }) {
    const body = { confirmed:true, judgmentId: id, decision: F['ovd:' + id], reason: (F['ovr:' + id] || '').trim() || '人工复核' };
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
    if(X.diary?.orderId===o.id)F.draft=[X.diary.price,X.diary.status+'。',X.diary.balance].join('');
    render();
  },
  realDraft() { F.draftFor = null; render(); },
  cardSide({ s }) { ui.cardSide = s; render(); },
  dlSvg({ id }) {
    const side = (ui.view==='helper'||ui.view!=='requester'&&ui.cardSide === 'helper') && X.cards[id + ':helper'] ? 'helper' : 'requester';
    download(X.cards[id + ':' + side], `tuntun-diary-${id}-${side}.svg`);
  },
  dlPng({ id }) {
    const side = (ui.view==='helper'||ui.view!=='requester'&&ui.cardSide === 'helper') && X.cards[id + ':helper'] ? 'helper' : 'requester';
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
  async qr() { await openQr(); },
  async qrMode({ m }) { ui.chosenMode=true;ui.qrMode = m; await openQr(); },
  async credits({role}) {
    const st=S[role],me=st?.me;
    if(!me)return;
    const L=await api('escrow/ledger',{role,actor:me.id});
    if(me.id!==S[role]?.me?.id)return;
    const dlg=$('#creditDlg'), balance=L.accounts.find(a=>a.id===me.id);
    if(!balance)return;
    const part=x=>x.id===me.id ? x.bucket==='frozen'?'我的冻结':'我的可用' : esc(nick(x.id));
    const row=x=>{
      const day=new Date(x.at).toLocaleDateString('zh-CN',{month:'numeric',day:'numeric',timeZone:'Asia/Shanghai'});
      const task=st.orders.find(o=>o.id===x.orderId)?.task;
      const change=(side,sign)=>side.id===me.id?`<span>${side.bucket==='frozen'?'冻结':'可用'} ${sign}${side.amount}</span>`:'';
      const value=change(x.credit,'−')+change(x.debit,'+');
      return `<li><div><b>${human(x.type)}${task?' · '+esc(task.destination):''}</b><small>${day} ${fmtTime(x.at)} · ${part(x.credit)} → ${part(x.debit)}</small></div><b class="num">${value}</b></li>`;
    };
    dlg.innerHTML=`<div class="dlg-in">
      <header><b>${esc(me.nickname)}的积分和信用</b><button type="button" class="btn icon" aria-label="关闭" data-act="creditClose">${icon('x',18)}</button></header>
      <div class="credit-totals"><span>可用<b>${balance.available}</b></span><span>冻结<b>${balance.frozen}</b></span><span>信用分<b>${me.credit}</b></span></div>
      <details><summary>信用分怎么算</summary>
        <p>履约 ${me.completed} / ${me.resolved} 单 · 履约率 ${+(me.fulfillmentRate*100).toFixed(2)}% · 加权平均 ${me.meanStars.toFixed(2)} 星</p>
        <p>${esc(me.formula)}</p><p>${esc(me.scope)}。</p>
      </details>
      <div class="personal-title"><b>积分明细</b><small>仅限虚拟积分</small></div>
      <ul class="personal-rows">${L.entries.slice().reverse().map(row).join('')||'<li>还没有积分变动</li>'}</ul></div>`;
    dlg.showModal();
  },
  creditClose() { $('#creditDlg').close(); },
  qrClose() { $('#qrDlg').close(); },
  async renewPair(){X.qr=null;await openQr();},
  async endPair(){
    await api('relay/stop',STEW,'POST',{});
    if(staff){relayKey='';writeKey('controller','');}X.qr=null;disconnect();connect();$('#qrDlg').close();toast('本次接力已结束');
  },
  async copy({ u }) { try { await navigator.clipboard.writeText(u); toast('已复制'); } catch { toast('请长按地址手动复制', 'bad'); } }
};

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  if (el.tagName === 'A') e.preventDefault();
  const fn = ACT[el.dataset.act];
  if (!fn) return;
  const mark=[el.dataset.act,el.dataset.id,el.dataset.role].join(':');
  if(inflight.has(mark))return;
  inflight.add(mark);
  const isBtn = el.tagName === 'BUTTON';
  if (isBtn) { el.disabled = true; el.classList.add('busy'); }
  try { await fn({ ...el.dataset }, el); }
  catch (err) { toast(err.message || '操作未完成', 'bad'); }
  finally { inflight.delete(mark); if (isBtn && el.isConnected) { el.disabled = false; el.classList.remove('busy'); } schedule(); }
});
function updateRequestText(value){
  fit=null;approvedCategory=null;previewSeq++;
  F.text=value;

  ui.composing=Boolean(value);updateWords();
}
document.addEventListener('compositionend',e=>{
  if(e.target.id==='f-text')updateRequestText(e.target.value);
});
document.addEventListener('input', e => {
  const k = e.target.dataset?.bind;
  if (!k) return;
  const t = e.target;
  F[k] = t.type === 'checkbox' ? t.checked : (t.type === 'number' || t.type === 'range') ? (t.value === '' ? '' : Number(t.value)) : t.value;
  if(k==='appeal'&&X.judg['cl:'+ui.cluster]){delete X.judg['cl:'+ui.cluster];schedule();}
  if(k==='text'&&!e.isComposing)updateRequestText(t.value);
  if(k==='counter'){const count=$('#offerAmount');if(count)count.textContent=String(F.counter||'—');}
  if(k==='budget'||k==='deadline'){
    if(k==='deadline'&&$('#timeValue'))$('#timeValue').textContent=F.deadline||'选择时间';
    const amount=$('[data-act="create"] .num');
    if(amount)amount.textContent=String(F.budget||'—');
    updateWords();
  }
  if (t.type === 'checkbox' || t.type === 'range' || k === 'blockTarget' || k.startsWith('ovd:')) schedule();
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset?.bind && t.tagName === 'SELECT') {
    F[t.dataset.bind]=t.value;schedule();return;
  }
  const c = t.dataset?.change;
  if (!c) return;
  try {
    if (c === 'reqActor') { ui.reqActor = t.value; ui.welcome=true;ui.composing=false;F.text='';F.handoff='';F.deadline='';F.budget='';F.mode='max';fit=null;previewSeq++;approvedCategory=null; F.policyFor = null; ui.orderId = null; ui.lastKey = null; if (ui.view === 'requester') syncUrl(); connect(); }
    if (c === 'helperActor') { ui.helperPin = t.value || null; rememberHelper('helper',ui.helperPin); if(studentView()){ui.welcome=true;ui.composing=false;ui.orderId=null;ui.lastKey=null;} ui.autoPinned = false; F.counter = null; X.helperProbe = null; if (ui.view === 'helper') syncUrl(); connect(); }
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

/* ───────────────────────── 扫码接力 ───────────────────────── */
async function openQr() {
  const dlg = $('#qrDlg');
  if(handset)return;
  if(!relayKey){relayKey=nonce();writeKey('controller',relayKey);}
  const helper=helperActor(), requester=ui.reqActor;
  if(!X.qr||X.qr.expiresAt<=Date.now()||X.qr.helper!==helper||X.qr.requester!==requester){
    const data=await api('relay/pair',STEW,'POST',{requester,helper});
    rememberHelper('helper',null);
    X.qr={...data,helper,requester};
    disconnect();connect();
  }
  if (!X.lan) X.lan = await api('lan', STEW).catch(() => ({ lanEnabled: false, urls: [] }));
  const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  if(local&&X.lan.lanEnabled&&ui.qrMode==='current'&&!ui.chosenMode)ui.qrMode='lan';
  const lan = X.lan.lanEnabled && ui.qrMode === 'lan';
  const base = lan ? new URL(X.lan.urls[0]) : new URL('./', location.href);
  base.search = ''; base.hash = '';
  const mk = (role, actor) => { const u = new URL(base); u.searchParams.set('role', role); u.searchParams.set('actor', actor);
    const chosen=selOrder();
    if(chosen&&!ui.welcome&&!chosen.id.startsWith('demo-'))u.searchParams.set('order',chosen.id);
    u.hash='join='+X.qr.tickets[role];return u.toString(); };
  const svg = (window.SAIGQr && window.SAIGQr.svg) || window.SAIG_QR_SVG;
  const items = [
    ['发单同学', nick(ui.reqActor), mk('requester', ui.reqActor), 'user'],
    ['接单同学', nick(helperActor()), mk('helper', helperActor()), 'wave'],

  ];
  dlg.innerHTML = `<div class="dlg-in">
    <header><b>${icon('qr', 18)}扫码接力</b>
      ${X.lan.lanEnabled ? `<div class="seg mini"><button type="button" class="${!lan ? 'on' : ''}" data-act="qrMode" data-m="current">当前地址</button><button type="button" class="${lan ? 'on' : ''}" data-act="qrMode" data-m="lan">局域网</button></div>` : ''}
      <button type="button" class="btn icon" data-act="qrClose"  aria-label="关闭">${icon('x', 18)}</button></header>
    <p>邀请 5 分钟内有效，限本人使用一次。扫码后在各自手机上查看进度。${local&&!lan?'当前仅限本机，请使用同一网络下可达的地址。':''}</p>
    <div class="qr-grid">${items.map(([t, s, u, ic]) => {
      let code = '';
      try { code = svg ? svg(u, { border: 4, color: '#0F2733', label: t }) : ''; } catch { code = ''; }
      return `<figure class="qr"><div class="qr-code">${code || '<span class="muted">地址过长</span>'}</div>
        <figcaption><b>${icon(ic, 15)}${t}</b><small>${esc(s)}</small><code>仅限此身份 · 单次使用</code>
        <button type="button" class="btn ghost sm" data-act="copy" data-u="${esc(u)}">${icon('copy', 14)}<span>复制</span></button></figcaption></figure>`;
    }).join('')}</div>
    <div class="btn-row">${busyBtn('renewPair','刷新邀请','','ghost','refresh')}${busyBtn('endPair','结束接力','','ghost')}</div></div>`;
  if (!dlg.open) dlg.showModal();
}
$('#creditDlg').addEventListener('click', e=>{if(e.target.id==='creditDlg')e.target.close();});
$('#creditDlg').addEventListener('close', e=>e.target.replaceChildren());
$('#qrDlg').addEventListener('click', e => { if (e.target.id === 'qrDlg') e.target.close(); });

/* ───────────────────────── 启动 ───────────────────────── */
setInterval(() => {
  for (const el of document.querySelectorAll('[data-grace]')) {
    el.textContent=seconds(el.dataset.grace);
    el.parentNode.style.setProperty('--remaining',Math.max(0, Math.min(1, (Date.parse(el.dataset.grace)-serverNow())/3000))*360+'deg');
  }
  for (const el of document.querySelectorAll('[data-until]')) el.textContent = cdText(el.dataset.until);
}, 200);
document.addEventListener('pointerdown',ev=>{
  const picker=$('#viewPicker');if(picker?.open&&!picker.contains(ev.target))picker.open=false;
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape')$('#viewPicker').open=false;});

function lockNavigation(){
  for(const id of ['#viewPicker','#studentTabs','#viewSeg','#qrBtn','#rail'])$(id).hidden=true;
}
function loginScreen(message='') {
  lockNavigation();
  $('#sync').querySelector('span').textContent='待登录';
  $('#work').dataset.view='requester';
  $('#paneReq').innerHTML=`<form id="campusLogin" class="campus-login card">
    <h2>登录校园互助</h2><p>请使用管理员开通的个人账号。</p>
    <label>校园账号<input name="account" autocomplete="username" required></label>
    <label>登录口令<input name="code" inputmode="numeric" type="password" autocomplete="current-password" required></label>
    <button type="submit" class="btn primary">登录</button><span role="alert">${esc(message)}</span></form>`;
  $('#campusLogin').onsubmit=async e=>{
    e.preventDefault();const form=e.target,btn=form.querySelector('button'); if(btn.disabled)return;
    btn.disabled=true;
    try{
      const {token}=await api('enterprise/login',STEW,'POST',{id:form.elements.account.value.trim(),pin:form.elements.code.value});
      writeKey('account',token);
      location.reload();
    }catch{form.querySelector('[role=alert]').textContent='请核对账号、口令或稍后重试。';btn.disabled=false;}
  };
}
async function boot(){
  if(ticket){
    try{
      const who={role:roleParam,actor:actorParam};
      const r=await api('relay/claim',who,'POST',{ticket,...who});
      relayKey=r.token;writeKey('device',relayKey);
      writeKey('who',JSON.stringify(who));
    }catch{
      document.body.classList.add('handset');
      lockNavigation();
      $('#work').dataset.view='requester';$('#sync').querySelector('span').textContent='邀请失效';
      $('#paneReq').innerHTML=empty('邀请已使用或已过期，请向发起人索取新邀请。');
      return;
    }
  }
  if(handset&&readKey('who')){
    const who=JSON.parse(readKey('who'));ui.view=who.role;ui.welcome=!params.has('order');
    if(who.role==='helper')ui.helperPin=who.actor;else ui.reqActor=who.actor;
    syncUrl();
  }
  if(!handset){
    const session=await api('enterprise/session',STEW);
    if(!session.commercialMode){
      if(!relayKey){relayKey=nonce();writeKey('controller',relayKey);}
      try{await api('relay/open',STEW,'POST',{});}
      catch(e){
        if(!/无权|接力|权限/.test(e.message))throw e;
        document.body.classList.add('handset');
        lockNavigation();$('#work').dataset.view='requester';
        $('#paneReq').innerHTML=empty('此空间已在另一台设备上打开，请从原设备扫码接力。');
        $('#sync').querySelector('span').textContent='待接力';return;
      }
    }
    if(session.commercialMode){
      if(!session.staff){renderTop();loginScreen();return;}
      staff=session.staff;
      ui.view=staff.role;
      if(staff.role==='requester') ui.reqActor=staff.id;
      if(staff.role==='helper') ui.helperPin=staff.id;
      ui.welcome=!params.has('order');
      const leave=document.createElement('button');leave.type='button';leave.className='btn ghost sm';leave.textContent='退出';
      leave.onclick=async()=>{await api('enterprise/logout',STEW,'POST',{});writeKey('account','');location.reload();};
      $('#top .top-act').append(leave);
    }
  }
  renderTop();connect();render();
}
boot().catch(()=>{renderTop();lockNavigation();
  $('#work').dataset.view='requester';$('#paneReq').innerHTML=empty('暂时无法连接，请核对网络。')+'<button class="btn ghost block" data-act="reload">重新连接</button>';});
ACT.reload=()=>location.reload();

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1'||handset||!sp.has('enterprise')) return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: '#top .top-act',
      hideFloatingTrigger: true,
      requestHeaders:access,
      csvActions: [
      { id: 'ledger', label: '互助积分复式流水', exportUrl:'./api/export/ledger.csv',onExport:csvText }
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
