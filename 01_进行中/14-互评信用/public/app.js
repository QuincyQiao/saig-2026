(async () => {
  'use strict';
// 共享向导只接收固定主题，日记、账目和本人确认留在业务页面。
function protectGuide() {
  const guide=window.SAIG_CHAT_PROFILES;
  if(guide){
    guide.readSafePageContext=()=>({title:'互助信用',activeTab:'使用帮助',summary:'仅介绍互评、计分与申诉流程。',urlPath:''});
    guide.executeSafeAction=async()=>({ok:false,message:'请回到互助信用页面，由本人操作。'});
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
  try{seat=await relay.enter()}catch(e){return relay.locked(e.message)}
  let versions={},linked=seat.linked||[],ownScore='',boundCase=null;
  const adviceText=s=>String(s||'').replace(/\b(?:local-reasoning-engine|qwen|deepseek|gpt|gemini|astra)[\w.-]*\b|\b\d+(?:\.\d+)?\s*ms\b/ig,'').replace(/\b[A-Z][A-Z_]+_[A-Z_]+\b/g,'核查意见').replace(/自动执行|自动裁决/g,'转人工核对');
  function sign(title,copy,cta){
    const dialog=document.querySelector('#decisionSign');
    if(dialog.open)return Promise.resolve(false);
    document.querySelector('#signTitle').textContent=title;
    document.querySelector('#signBody').textContent=copy;
    document.querySelector('#signYes').textContent=cta;
    dialog.returnValue='';dialog.showModal();
    return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='yes'),{once:true}));
  }
  const Q = window.Qingdu;
  const {people, policy, pair, peer, submitted, revealed, code, time} = Q;
  const paths = {
    play:'<path d="M6 4a1 1 0 0 1 1.5-.87l13 8a1 1 0 0 1 0 1.74l-13 8A1 1 0 0 1 6 20Z" fill="currentColor" stroke="none"/>',
    pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
    orders:'<rect x="4" y="4" width="16" height="18" rx="3"/><rect x="9" y="2" width="6" height="4" rx="1" fill="white"/><path d="M8 11h8m-8 5h5"/>',
    credit:'<path d="M3 19V5m0 14h18M7 15l4-5 3 2 6-7m-5 0h5v5"/>',
    audit:'<path d="M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5zM12 7v5m0 4h.01"/>',
    rules:'<path d="M12 6c-2-2-7-2-10-1v14c3-1 8-1 10 1 2-2 7-2 10-1V5c-3-1-8-1-10 1v14"/>',
    reset:'<path d="M3 11a9 9 0 1 1 2.5 7M3 4v7h7"/>',
    search:'<circle cx="10.5" cy="10.5" r="7"/><path d="M16 16l5 5"/>',
    sandbox:'<path d="M9 3h6m-5 0v6L4.3 19a2 2 0 0 0 1.7 3h12a2 2 0 0 0 1.7-3L14 9V3M7 15h10"/>',
    data:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    download:'<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 20h16"/>',
    star4:'<circle cx="12" cy="12" r="3"/><circle cx="4" cy="4" r="2"/><circle cx="20" cy="4" r="2"/><circle cx="4" cy="20" r="2"/><circle cx="20" cy="20" r="2"/><path d="M6 6l4 4m4 0 4-4M6 18l4-4m4 0 4 4"/>',
    formula:'<path d="M4 6h16M4 12h7m-7 6h16M15 10l4 4m0-4-4 4"/>',
    right:'<path d="M9 5l7 7-7 7"/>',left:'<path d="M15 5l-7 7 7 7"/>',down:'<path d="M5 9l7 7 7-7"/>',
    arrow:'<path d="M3 12h18m-6-6 6 6-6 6"/>',plus:'<path d="M12 4v16M4 12h16"/>',
    lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
    shield:'<path d="M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5zM8.5 11.5l2.5 2.5 4.8-5"/>',
    pin:'<path d="M20 10c0 5-8 12-8 12s-8-7-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.6"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    coin:'<circle cx="12" cy="12" r="9"/><path d="M12 7l4 5-4 5-4-5Z"/>',
    check:'<path d="M4 12l5 5L20 6"/>',close:'<path d="M6 6l12 12M6 18 18 6"/>',
    repeat:'<path d="M3 11V9a3 3 0 0 1 3-3h14l-3-3m3 3-3 3M21 13v2a3 3 0 0 1-3 3H4l3 3m-3-3 3-3"/>',
    flash:'<path d="M13 2L4 14h7l-1 8 10-13h-8z"/>',
    spark:'<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z"/><path d="M19 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z"/>',
    scale:'<path d="M12 4v16M7 20h10M5 8h14M12 4l-2 1.5M12 4l2 1.5"/><path d="M5 8l-2.5 6a3 3 0 0 0 5 0Zm14 0-2.5 6a3 3 0 0 0 5 0Z"/>',
    person:'<circle cx="10" cy="8" r="4"/><path d="M3 20c.8-3.6 3.6-6 7-6 1.6 0 3 .5 4.2 1.4M15.5 18.5l2 2 4-4.5"/>',
    timeline:'<path d="M3 12h18"/><circle cx="6" cy="12" r="2"/><circle cx="13" cy="12" r="2"/><circle cx="18" cy="12" r="2"/>',
    gauge:'<path d="M4 17a8 8 0 1 1 16 0"/><path d="M12 17l4-5"/>',
    cycle:'<circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M7 8l-3 5M17 8l3 5m-10 5h4"/>',
    qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h2"/>',
    star:'<path fill="currentColor" stroke="none" d="M10.42 3.21Q12-.1 13.58 3.21L16 8.03l5.35.8q3.4.5.9 3l-3.87 3.77.9 5.24q.55 3.42-2.5 1.81L12 20.14l-4.78 2.51q-3.05 1.61-2.5-1.81l.9-5.24-3.87-3.77q-2.5-2.5.9-3L8 8.03z"/>'
  };
  function icon(name,n=18) {
    return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  }
  function avatar(p,size=58) {
    const bg=['#a1ebd8','#ffdfac','#c7dbff','#fbd2d8'][p%4];
    const shirt=['#00a893','#42678a','#497dbc','#da7653'][p%4];
    const bob=[0,3,5,7,9,11,13,15,17,19,21,23,25].includes(p);
    const hair=p%3===2?'#633f39':'#193942';
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" class="avatar" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="${bg}"/>
      <path fill="${hair}" d="${bob?'M12 31Q10 9 31 8Q52 7 52 31L55 45Q50 52 32 50Q15 52 9 45Z':'M13 29Q8 16 17 12L14 10L24 9Q33 3 44 11L47 9L46 14Q56 18 50 34L14 34Z'}"/>
      <path fill="${shirt}" d="M8 66Q11 49 32 49Q53 49 56 66"/>
      <path fill="white" d="M22 50Q32 46 42 50L32 61Z"/>
      <path d="M27 42h10v10q-5 6-10 0Z" fill="#ffb68b"/>
      <path fill="#ffcca4" d="M17 28Q10 26 13 34L17 36Q20 47 32 47Q44 47 47 36Q53 33 51 29Q50 27 47 28V24Q47 14 32 14Q17 14 17 24Z"/>
      <path fill="${hair}" d="${bob?'M15 28Q20 30 27 19L27 25Q35 25 41 18L49 30Q52 11 33 11Q15 10 15 28Z':'M15 29L20 23Q27 24 33 19L32 23L42 19Q45 26 49 28Q49 10 31 10Q12 14 15 29Z'}"/>
      <g fill="#173737"><ellipse cx="25" cy="31" rx="1.5" ry="2.1"/><ellipse cx="39" cy="31" rx="1.5" ry="2.1"/></g>
      <path d="M29 38q3 3 6 0" stroke="#984f3b" stroke-width="1.6" fill="none" stroke-linecap="round"/>
      <path d="M20 35h3m18 0h3" stroke="#ff9876" stroke-width="3" stroke-linecap="round"/>
      ${bob?'<path d="M16 21l5-6" stroke="#fff09a" stroke-width="3" stroke-linecap="round"/>':''}
    </svg>`;
  }
  const $ = s => document.querySelector(s);
  const escapeText = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const elapsed = minutes => minutes ? minutes+' 分钟' : '不足 1 分钟';
  const view = $('#view'), popup=$('#popup');

  // 角色与协同视图模式解析：支持 ?view=dual、?role=a&order=260、?role=b&order=260、?role=gov
  const sp = new URLSearchParams(location.search);
  const urlRole = seat.role==='desk' ? (sp.get('role')==='gov'?'gov':'dual') : seat.role;
  const isPhoneRole = urlRole === 'a' || urlRole === 'b';
  const isGovRole = urlRole === 'gov';
  // This choice controls the view on the shared device only. Bound phones keep their actual role.
  let studentSide=sp.get('view')==='dual'?'dual':'a';
  const studentView=()=>seat.role==='desk'&&!isGovRole&&page==='orders'&&studentSide!=='dual';
  const isDualMode = !isPhoneRole && !isGovRole;
  const urlOrder = seat.target?.orderId || Number(sp.get('order'));
  document.body.dataset.role = isPhoneRole ? urlRole : (isGovRole ? 'gov' : 'dual');

  // 统一以服务端状态 + SSE 为准，不使用 localStorage 缓存业务数据避免冲突
  let {orders,history}=Q.restore([]);
  const initialCount=orders.length;
  let {decisions,log}=Q.restoreReview(null);
  let flags=Q.assess(orders,decisions);
  let appeals=[], sealedPeers=new Set();
  let aiVerdicts={}, aiStats={totalJudged:0}, aiSocketConfigured=false, aiBusy=false, sseConnected=false;
  let eventSource=null, activeStreamKey='';

  const isSubmitted=(o,p)=>submitted(o,p)||sealedPeers.has(o.id+':'+p);
  const isRevealed=o=>revealed(o);
  const actorIdForOrder=o=>seat.target?.actorId??null;

  const pages={orders:'订单互评',credit:'信用档案',audit:'异常复核',sandbox:'规则沙盒',data:'数据审计',rules:'公开规则'};
  const filters=['全部','待评价','已互评','未完成'];
  const size=6;
  const initChosen = Number.isInteger(urlOrder) && orders[urlOrder-1] ? urlOrder : orders.length;
  const defaults=()=>({chosen:initChosen,q:'',filter:0,page:Math.floor((orders.length-initChosen)/size),drawer:false,draft:null,person:0,kind:'all',rule:0,group:0,
    scenario:'star',actor:3,importText:'',importFormat:'auto',checked:null,reviewError:'',appealError:''});
  let state=defaults(), page=(!location.hash && isGovRole)?'audit':'orders', timer;
  const selected=()=>orders[state.chosen-1];

  function updateLocalBadge() {
    $('#local').textContent = sseConnected?'已同步':'正在连接';
    $('#qrBtn').hidden=seat.role!=='desk'||!!linked.length;
    $('#unlink').hidden=seat.role!=='desk'||!linked.length;
  }

  function actorHeaders(actorOverride=null) {
    if (isPhoneRole) {
      const aid = actorOverride !== null ? actorOverride : actorIdForOrder(selected());
      return {
        'X-Actor-Role': urlRole,
        ...(Number.isInteger(aid) ? {'X-Actor-Id': String(aid)} : {})
      };
    }
    if (isGovRole) return {'X-Actor-Role': 'gov'};
    if (Number.isInteger(actorOverride)) return {'X-Actor-Role': 'dual', 'X-Actor-Id': String(actorOverride)};
    return {'X-Actor-Role': 'dual'};
  }

  async function api(url, opts={}) {
    const res = await relay.request(url, {
      ...opts,
      headers:{'Content-Type':'application/json',...(opts.headers||{})}
    });
    const data = await res.json().catch(()=>({}));
    if(res.status===403 && !opts.method)return relay.locked('本次接力已结束，请重新扫码。');
    if (!res.ok) throw new Error(adviceText(data.error) || '请核对输入后重试。');
    return data;
  }

  function applyServerState(s) {
    if (!s || !Array.isArray(s.history)) return;
    versions=s.caseVersions||{};linked=s.linked||[];
    if(isPhoneRole){
      if(!s.order||s.order.id!==seat.target.orderId||s.maskedForActor!==seat.target.actorId)throw Error('当前设备没有访问权限。');
      orders[s.order.id-1]=s.order;state.chosen=s.order.id;
      ownScore=s.ownScore;boundCase=s.caseKey;
      appeals=s.appeals||[];
      sealedPeers=new Set((s.sealedStatus||[]).flatMap(item=>item.submittedBy.map(p=>item.orderId+':'+p)));
      flags={byId:new Map(),released:new Set(),cases:[],groups:Q.checks.map(()=>[])};
      if(s.heldRules?.length)flags.byId.set(s.order.id,new Set(s.heldRules));
      if(s.released)flags.released.add(s.order.id);
      if(boundCase)flags.cases.push({key:boundCase,items:[s.order]});
      updateLocalBadge();return;
    }
    ({orders,history}=Q.restore(s.history));
    sealedPeers = new Set();
    for (const entry of s.history) {
      if (Array.isArray(entry) && Number.isInteger(entry[0]) && entry[2]===null && entry[3]?.sealed) {
        sealedPeers.add(entry[0]+':'+entry[1]);
      }
    }
    for (const item of s.sealedStatus || []) {
      for (const p of item.submittedBy || []) {
        sealedPeers.add(item.orderId+':'+p);
        const order=orders[item.orderId-1];
        if(order&&!revealed(order))order.ratings[p]=null;
      }
    }
    // 手机单角色视口下，即使基线预置单（如 QD-0257）也剥离对方未公开星级
    ({decisions,log}=Q.restoreReview({decisions:s.decisions||[], log:s.log||[]}));
    flags=Q.assess(orders,decisions);
    appeals=Array.isArray(s.appeals)?s.appeals:[];
    aiVerdicts=s.aiVerdicts||{};
    aiStats=s.aiStats||{totalJudged:0};
    aiSocketConfigured=Boolean(s.aiSocketConfigured);
    if (!orders[state.chosen-1]) state.chosen = orders.length;
    updateLocalBadge();
  }

  function stateUrl() {
    if (isPhoneRole) {
      const aid = actorIdForOrder(selected());
      if (Number.isInteger(aid)) return `./api/state?role=actor&actorId=${aid}`;
    }
    return './api/state';
  }

  function connectSSE() {
    const aid = isPhoneRole ? actorIdForOrder(selected()) : null;
    const key = isPhoneRole && Number.isInteger(aid) ? `actor:${aid}` : 'dual';
    if (eventSource && activeStreamKey === key) return;
    if (eventSource) {
      eventSource.close();
      eventSource = null;
    }
    activeStreamKey = key;
    if (typeof EventSource === 'undefined') return;
    const url = isPhoneRole && Number.isInteger(aid)
      ? `./api/events?role=actor&actorId=${aid}`
      : './api/events';
    const es = relay.events(url);
    eventSource = es;
    es.onopen = () => { sseConnected = true; updateLocalBadge(); };
    es.addEventListener('state', ev => {
      sseConnected = true;
      try {
        const data = JSON.parse(ev.data);
        applyServerState(data);
        render();
      } catch {}
    });
    es.onerror = () => {
      sseConnected = false; updateLocalBadge();
      if(seat.role!=='desk')relay.request(stateUrl()).then(r=>{if(r.status===403){es.close();relay.locked('本次接力已结束，请重新扫码。')}}).catch(()=>{});
    };
  }

  async function syncFromServer() {
    try {
      const s = await api(stateUrl());
      applyServerState(s);
      render();
      connectSSE();
    } catch { toast('暂时无法同步，连接恢复后请重试。'); }
  }

  async function record(entry, actorOverride=null) {
    const res = await api('./api/entries', {
      method:'POST',
      headers:actorHeaders(actorOverride),
      body:JSON.stringify({entry})
    });
    if(!Array.isArray(res?.state?.history)){
      await syncFromServer();
      throw Error('回执不完整，请核对订单的最新状态。');
    }
    applyServerState(res.state);
    return res.state;
  }

  function toast(msg) {
    clearTimeout(timer);
    if(isPhoneRole)$('#view').before($('#toast'));
    $('#toast').textContent=msg;
    $('#toast').classList.add('on');
    timer=setTimeout(()=>$('#toast').classList.remove('on'),2800);
  }
  function changePage(next) {
    if (location.hash==='#'+next) route();
    else location.hash=next;
  }
  function route() {
    if ($('#demo').open) $('#demo').close();
    if ($('#drawer').open) $('#drawer').close();
    const [dest,value,group]=location.hash.slice(1).split('/');
    page=Object.hasOwn(pages,dest)?dest:(!dest && isGovRole ? 'audit' : 'orders');
    if(isPhoneRole)page='orders';
    if(seat.role==='gov'&&!['audit','rules','credit'].includes(page))page='audit';
    const n=isPhoneRole?seat.target.orderId:Number(value);
    state.draft=null;
    state.drawer=false;
    if (page==='orders' && orders[n-1]) showInList(n);
    if (page==='credit' && people[n]) { state.person=n; state.kind='all'; }
    if (page==='audit' && flags.groups[n]) {
      state.reviewError='';
      state.rule=n;
      state.group=flags.groups[n][Number(group)] ? Number(group):0;
    }
    if (popup.open) popup.close();
    render();

    window.scrollTo(0,0);
  }

  function captureFocusState() {
    const active = document.activeElement;
    if (!active || !view.contains(active)) return null;
    if (!['INPUT','TEXTAREA','SELECT'].includes(active.tagName)) return null;
    let selector = '';
    if (active.id) selector = '#' + active.id;
    else if (active.name) selector = `${active.tagName.toLowerCase()}[name="${active.name}"]`;
    if (!selector) return null;
    return {
      selector,
      value: active.value,
      start: active.selectionStart,
      end: active.selectionEnd
    };
  }

  function restoreFocusState(snap) {
    if (!snap) return;
    const el = view.querySelector(snap.selector);
    if (!el) return;
    if (snap.selector !== '#search') el.value = snap.value;
    try {
      el.focus({preventScroll:true});
      if (typeof snap.start === 'number' && el.setSelectionRange) {
        el.setSelectionRange(snap.start, snap.end);
      }
    } catch {}
  }

  function render() {
    const focusSnap = captureFocusState();
    document.body.classList.toggle('student-view',studentView());
    document.title=pages[page]+' · 青渡同学互助';
    const roleQuery = isPhoneRole ? `?role=${urlRole}&order=${state.chosen}` : isGovRole ? '?role=gov' : '';
    $('#nav').innerHTML=Object.entries(pages).filter(([k])=>!isPhoneRole&&(seat.role!=='gov'||['audit','rules'].includes(k))).map(([k,v])=>`<a href="${roleQuery}#${k}" ${k===page?'aria-current="page"':''}>${icon(k,19)}${v}</a>`).join('');
    view.innerHTML=({orders:orderView,credit:creditView,audit:auditView,sandbox:sandboxView,data:dataView,rules:rulesView})[page]();
    if(seat.role==='gov')view.querySelectorAll('a[href^="#orders"],a[href="#sandbox"],a[href="#data"]').forEach(a=>{a.removeAttribute('href');a.removeAttribute('target')});
    if(seat.role==='desk'&&linked.includes('gov'))view.querySelectorAll('.ai-judge-box,.review-box').forEach(node=>node.inert=true);
    if(seat.role==='desk')for(const r of ['a','b']){
      const delegated=linked.includes(r);
      const node=view.querySelector('.dual-phone-'+r);
      if(node&&delegated&&node.querySelector('.review')){
        node.querySelector('.review').inert=true;
        node.classList.add('delegated');
        node.querySelector('.saig-phone-notch span').textContent='已交给'+(r==='a'?'发单人':'接单人')+'手机';
      }
    }
    if (page==='orders' && $('#search')) $('#search').value=state.q;
    restoreFocusState(focusSnap);
  }
  function showInList(id) {
    state.filter=0;state.q='';state.chosen=id;state.page=Math.floor((orders.length-id)/size);
  }

  function roleBarHtml() {
    const title=isPhoneRole?(urlRole==='a'?'发单人':'接单人')+' · '+people[seat.target.actorId]:linked.length?'正在接力 · '+linked.map(x=>({a:'发单人',b:'接单人',gov:'复核人'})[x]).join('、'):'互助订单 · 仅双方可评价';
    return `<div class="saig-role-bar" role="region" aria-label="双端协同角色栏">
      <div class="role-meta"><strong>${title}</strong><span class="saig-sse-pill ${sseConnected?'':'off'}"><i></i>${sseConnected?'实时同步':'正在连接'}</span></div>
      ${isPhoneRole?'':`<div class="role-pills"><a class="role-link" href="#rules">公开规则</a><button type="button" class="saig-qr-btn" data-action="qr" hidden>扫码接力</button></div>`}
    </div>`;
  }

  // 订单与双盲互评
  const finished=o=>o.status==='done';
  const voteCount=o=>pair(o).filter(p=>isSubmitted(o,p)).length;
  function status(o) {
    return ({done:'已完成',active:'进行中',breach:'已违约',cancel:'已取消'})[o.status];
  }
  function badge(o) {
    let [label,tone]=flags.byId.has(o.id)?['已隔离','warn']:flags.released.has(o.id)?['已释放','blue']:
      !finished(o)?[status(o),o.status==='active'?'blue':'gray']:
      isRevealed(o)?['已互评','gray']:voteCount(o)?['待单方','orange']:['待互评','green'];
    return `<span class="badge ${tone}">${label}</span>`;
  }
  function results() {
    const q=state.q.trim().toLowerCase();
    return orders.filter(o=>{
      if (![true,finished(o)&&!isRevealed(o),isRevealed(o),!finished(o)][state.filter]) return false;
      return [code(o.id),o.title,o.place,people[o.from],people[o.to]].some(s=>s.toLowerCase().includes(q));
    }).reverse();
  }
  function linkPair(o) {
    return `${people[o.from]} ${icon('arrow',14)} ${people[o.to]}`;
  }
  function listContent() {
    const all=results(), start=state.page*size;
    const rows=all.slice(start,start+size);
    const totalPages=Math.ceil(all.length/size);
    return `<div class="filter">${filters.map((name,i)=>`<button data-action="filter" data-n="${i}" aria-pressed="${state.filter===i}">${name}</button>`).join('')}</div>
      <div class="rows">${rows.map(o=>`<button class="order-row" data-action="pick" data-n="${o.id}" aria-pressed="${state.chosen===o.id}">
        <span><strong>${escapeText(o.title)}</strong>${badge(o)}</span>
        <span><span class="people">${linkPair(o)}</span><small>${code(o.id)}</small></span>
      </button>`).join('')||`<div class="empty">${icon('search',35)}没有匹配的订单<button class="text-btn" data-action="clear">清除筛选</button></div>`}</div>
      <div class="pager"><span>共 ${all.length} 笔</span><div>
        <button data-action="step" data-n="-1" aria-label="上一页" ${start?'':'disabled'}>${icon('left',16)}</button>
        <b>${totalPages?state.page+1:0} <i>/</i> ${totalPages}</b>
        <button data-action="step" data-n="1" aria-label="下一页" ${state.page+1<totalPages?'':'disabled'}>${icon('right',16)}</button>
      </div></div>`;
  }
  function myReview() {
    const o=selected();
    if(!o)return '<div class="panel empty">暂无互助记录</div>';
    const me=studentSide==='a'?o.from:o.to, other=peer(o,me);
    const sent=isSubmitted(o,me), revealed=isRevealed(o), delegated=linked.includes(studentSide);
    const description=!finished(o)?'互助完成后，双方才能评价。':revealed
      ?people[other]+'给了你 '+o.ratings[other]+' 星。'
      :sent?'你已提交。对方独立打分后，一起揭晓。':isSubmitted(o,other)
        ?'对方已封存评价，提交后一起揭晓。':'独立打分，双方提交后才会看到彼此的评价。';
    return `${orderHeroHtml(o)}
      <section class="panel my-review" aria-label="我的评价">
        <div class="my-sides" role="group" aria-label="选择评价身份">
          <button type="button" data-action="student-a" aria-pressed="${studentSide==='a'}">我是发单人</button>
          <button type="button" data-action="student-b" aria-pressed="${studentSide==='b'}">我是接单人</button>
        </div>
        ${delegated?`<div class="sent-away">${icon('lock',21)}请在${people[me]}的手机上完成评价</div>`:review(o,me)}
        <p class="my-review-status" aria-live="polite">${icon(revealed?'check':'lock',17)}${description}</p>
      </section>
      ${flags.byId.has(o.id)?`<button class="panel inspect alert" data-action="inspect">本单暂不计分，查看复核原因 ${icon('right',17)}</button>`:''}
      <div class="personal-links"><a href="#credit/${me}">我的信用</a><a href="#rules">互评规则</a><button type="button" data-action="student-dual">双端详情与复核 ${icon('right',15)}</button></div>`;
  }

  function orderView() {
    const add=`<button class="btn solid new-task" data-action="new" aria-haspopup="dialog">${icon('plus',17)}新增任务</button>`;
    if (isPhoneRole) {
      return `${roleBarHtml()}
        <div class="phone-immersive-wrap">
          <div id="detail">${phoneOrderContent()}</div>
        </div>`;
    }
    if(studentView())return `<div class="personal-review">
      <div class="personal-heading"><h2>我的互评</h2><button class="btn outline" data-action="student-dual">切换订单 ${icon('down',16)}</button></div>
      <div id="detail">${myReview()}</div></div>`;
    return `${roleBarHtml()}
      ${seat.role==='desk'?'<button type="button" class="back-student" data-action="student-a">回到我的互评</button>':''}
      <div class="workspace dual-workspace">
        <div class="mobile-tools"><button class="switcher btn" data-action="drawer" aria-expanded="${state.drawer}">${icon('orders')} 切换订单<span>${orders.length} 笔 ${icon('down',16)}</span></button>${add}</div>
        <aside class="panel picker ${state.drawer?'open':''}">
          <div class="picker-head"><h2>互助订单 <span>${orders.length}</span></h2>${add}</div>
          <label class="search">${icon('search')}<input type="search" aria-label="搜索订单" id="search" placeholder="搜索订单号、同学或互助内容" autocomplete="off"></label>
          <div id="list">${listContent()}</div>
        </aside>
        <div id="detail">${orderContent()}</div>
      </div>`;
  }

  const feedback=['点击星星打分','1 星 · 很不满意','2 星 · 不太满意','3 星 · 一般','4 星 · 满意','5 星 · 非常满意'];
  function review(o,p,auto=false) {
    const name=people[p], other=people[peer(o,p)];
    const done=isRevealed(o), sealed=isSubmitted(o,p)&&!done, enabled=finished(o)&&!isSubmitted(o,p);
    const draftMatch = state.draft && state.draft.id===o.id && state.draft.p===p ? state.draft.n : 0;
    const given=done ? o.ratings[p] : draftMatch;
    const actorRole=p===o.from?'发起人':'接单人';
    const stars=[1,2,3,4,5].map(n=>enabled?
      `<button class="star ${n<=draftMatch?'lit':''}" data-action="rate" data-p="${p}" data-n="${n}" aria-label="${name}给${other}打${n}星" aria-pressed="${n===draftMatch}">${icon('star',40)}</button>`:
      `<span class="star ${n<=given?'lit':''}">${icon('star',40)}</span>`).join('');
    return `<section class="review" data-review="${p}" aria-label="${name}的评价">
      <div class="identity">${avatar(p,50)}<div><h3>${name}<small class="${p===o.to?'helper':''}">${actorRole}</small></h3><span>评价${p===o.from?'接单人':'发起人'} · ${other}</span></div></div>
      ${sealed?`<div class="sealed">${icon('lock',27)}<b>评价已封存</b><span>等待${other}独立打分</span></div>`:
        `<div class="stars" ${enabled?'role="group" aria-label="选择星级"':''}>${stars}</div>
         <div class="hint ${done||draftMatch?'scored':''}" aria-live="polite">${auto&&enabled?'等待提交':finished(o)?feedback[given]:'完成后才可评价'}</div>`}
      ${done&&isPhoneRole?`<span class="btn result">已共同揭晓</span>`:done?`<a class="btn result" href="#credit/${peer(o,p)}">查看${other}的信用 ${icon('right',15)}</a>`:
       `<button class="btn submit" data-action="submit" data-n="${p}" aria-label="${name}提交评价" ${enabled&&draftMatch?'':'disabled'}>${sealed?icon('check')+' 已提交':enabled?'提交评价':'暂不可评'}</button>`}
    </section>`;
  }

  function orderHeroHtml(o) {
    return `<section class="hero">
      <div class="hero-content"><div class="eyeline"><span>${icon(finished(o)?'check':'clock',15)}${status(o)}</span>${code(o.id)}</div>
      <h1>${escapeText(o.title)}</h1>
      <div class="meta"><span>${icon('pin',16)}${escapeText(o.place)}</span><span>${icon('clock',16)}${time(o.at)} ${({done:'完成',active:'接单',breach:'违约',cancel:'取消'})[o.status]}</span><span>${icon('coin',17)}${o.points} 互助分</span></div>
      ${!isPhoneRole && o.status==='active'?`<div class="task-actions">
        <button class="btn solid" data-action="finish">${icon('check',17)}确认完成</button>
        <button class="text-btn" data-action="cancel-task">取消任务</button></div>`:''}
      </div><img src="river.svg" alt=""></section>`;
  }

  function centerProbeHtml(o) {
    const held = flags.byId.get(o.id);
    const rev = isRevealed(o);
    const aSub = isSubmitted(o, o.from);
    const bSub = isSubmitted(o, o.to);
    const lockBadge = !finished(o) ? ['未到互评', 'gray'] : rev ? ['双盲已揭晓', 'green'] : voteCount(o) ? ['单方封存中', 'orange'] : ['待双方盲评', 'blue'];
    const vaultLabel = p => {
      if (!finished(o)) return '未完成';
      if (rev) return `${o.ratings[p]} 星（已揭晓）`;
      return isSubmitted(o, p) ? '已封存（保密）' : '待提交';
    };
    const matchingCase = flags.cases.find(c => c.items.some(x => x.id === o.id));
    const caseAppeals = matchingCase ? appeals.filter(a => a.key === matchingCase.key) : [];
    const probeBadge = held ? ['已隔离', 'warn'] : flags.released.has(o.id) ? ['申诉释放', 'blue'] : ['暂未发现异常', 'green'];
    return `<section class="panel dual-center-probe" aria-label="双盲互评与 异常互评核查">
      <div class="probe-block">
        <div class="probe-head"><span>${icon(rev?'check':'lock',16)}双盲互评</span><span class="badge ${lockBadge[1]}">${lockBadge[0]}</span></div>
        <div class="vault-rows">
          <div class="vault-row"><span>${people[o.from]}</span><b>${vaultLabel(o.from)}</b></div>
          <div class="vault-row"><span>${people[o.to]}</span><b>${vaultLabel(o.to)}</b></div>
        </div>
        <p class="probe-note">${rev ? '双方已齐评，两份评价同时揭晓。' : (aSub||bSub) ? '一方已经提交。双方都完成后，星级才会同时揭晓。' : '双方在各自手机独立打分，只有双方提交后才显示星级。'}</p>
      </div>
      <div class="probe-block">
        <div class="probe-head"><span>${icon(held?'audit':'spark',16)}异常互评核查</span><span class="badge ${probeBadge[1]}">${probeBadge[0]}</span></div>
        <p class="probe-note">${held
          ? `命中规则「${Array.from(held,i=>Q.checks[i][0]).join('、')}」，整组已隔离不计入信用分。`
          : flags.released.has(o.id)
            ? '申诉复核已通过，该单恢复计入履约与收星。'
            : finished(o) && !rev
              ? '双方提交后，系统会核查高频互评、跨点闪单、三人闭环和星型集中。'
              : '未命中四条异常规则，履约与互评正常计分。'}</p>
        ${caseAppeals.length ? `<div class="saig-appeals-list">${caseAppeals.slice(-2).map(a=>`<div class="saig-appeal-item"><div class="saig-appeal-item-head"><b>${escapeText(a.actorName)} 申诉</b><span>${time(a.at)}</span></div><span>${escapeText(a.appealText)}</span></div>`).join('')}</div>` : ''}
        <div class="probe-actions">
          ${matchingCase ? `<a class="btn solid" href="#audit/${matchingCase.rule}/${matchingCase.index}">${icon('spark',14)}核对异常订单</a>` : `<a class="btn outline" href="#audit">${icon('audit',14)}异常复核台</a>`}
          <button type="button" class="btn outline" data-action="inspect">本单核查</button>
        </div>
      </div>
    </section>`;
  }

  function orderContent() {
    const o=selected();
    if (!o) return '<div class="panel empty">请在订单列表中选择一笔互助订单</div>';
    const held=flags.byId.get(o.id);
    const note=held?'已隔离，履约与星级均不计入信用，可在异常复核中处理申诉':flags.released.has(o.id)?'申诉复核通过，已释放并恢复计分':!finished(o)?'仅核查已完成订单':
      isRevealed(o)?'未命中异常规则，双方评价已计分':'当前未命中异常规则，双方提交后将复核';
    const base = location.pathname;
    return `${orderHeroHtml(o)}
      <section class="dual-stage" aria-label="双端协同互评工作区">
        <div class="saig-phone-shell dual-phone-a">
          <div class="saig-phone-notch">
            <span>发单人</span>
            
          </div>
          ${review(o, o.from)}
        </div>
        ${centerProbeHtml(o)}
        <div class="saig-phone-shell dual-phone-b">
          <div class="saig-phone-notch">
            <span>接单人</span>
            
          </div>
          ${review(o, o.to)}
        </div>
      </section>
      <button class="panel inspect ${held?'alert':''}" data-action="inspect">
        <span class="tile">${icon(held?'audit':'shield',25)}</span>
        <span class="inspect-text"><strong>${held?Array.from(held,i=>Q.checks[i][0]).join('、'):'本单核查'}</strong><span>${note}</span></span>
        <span class="go">查看依据 ${icon('right',17)}</span>
      </button>`;
  }

  function phoneOrderContent() {
    const o = selected();
    if (!o) return '<div class="panel empty">未找到对应订单</div>';
    const myId = actorIdForOrder(o);
    const otherId = peer(o, myId);
    const rev = isRevealed(o);
    const peerSub = isSubmitted(o, otherId);
    const held = flags.byId.get(o.id);
    const matchingCase = flags.cases.find(c => c.items.some(x => x.id === o.id));
    const caseAppeals = matchingCase ? appeals.filter(a => a.key === matchingCase.key) : [];
    const myCredit = {score:ownScore};
    const note = held ? '本单已被反刷分规则隔离，可在下方提交申诉' : flags.released.has(o.id) ? '申诉已通过，本单恢复计分' : !finished(o) ? '仅已完成订单可互评' : rev ? '双方齐评已揭晓' : '星级只在双方提交后揭晓';
    return `${orderHeroHtml(o)}
      <section class="saig-phone-shell phone-immersive" aria-label="我的双盲互评">
        <div class="saig-phone-notch">
          <span>${urlRole==='a'?'发单人':'接单人'}</span>
          <span>${people[myId]} · 信用 ${myCredit.score}</span>
        </div>
        ${review(o, myId)}
        <div class="phone-peer-card" aria-live="polite">
          <strong>${icon(rev?'check':'lock',15)}对方状态 · ${people[otherId]}</strong>
          <span>${!finished(o)
            ? '订单尚未完成，双方均无法提前评分。'
            : rev
              ? `双方已提交。${people[otherId]} 给你打了 ${o.ratings[otherId]} 星，你当前信用分为 ${myCredit.score}。`
              : peerSub
                ? `对方的评价已封存，等你提交后一起揭晓。`
                : `对方尚未提交评价，请各自独立打分。`}</span>
        </div>
      </section>
      ${(held || flags.released.has(o.id)) ? `<section class="panel phone-appeal-card">
        <h3>${icon(held?'audit':'shield',18)}${held ? `异常隔离提示：${Array.from(held,i=>Q.checks[i][0]).join('、')}` : '申诉复核已释放'}</h3>
        <p class="probe-note">${held ? '本单命中反刷分核查规则，暂不计入履约与平均星级。如有异议，可填写说明并提交人工复核。' : '本组订单经复核已释放并恢复计分。'}</p>
        ${held && matchingCase ? `<form class="appeal-form" data-web-ai-button="private" data-key="${matchingCase.key}" data-order="${o.id}">
          <textarea name="appealText" rows="2" maxlength="120" placeholder="填写申诉说明（4–120 字，如：已核实为社团集中搬运物资，有现场老师证明）" required></textarea>
          <p class="task-error" role="alert">${escapeText(state.appealError)}</p>
          <button type="submit" class="btn solid">${icon('shield',15)}提交申诉</button>
        </form>` : ''}
        ${caseAppeals.length ? `<div class="saig-appeals-list">${caseAppeals.slice().reverse().map(a=>`<div class="saig-appeal-item"><div class="saig-appeal-item-head"><b>${escapeText(a.actorName)} · 已提交申诉</b><span>${time(a.at)}</span></div><span>${escapeText(a.appealText)}</span></div>`).join('')}</div>` : ''}
      </section>` : ''}
      <button class="panel inspect ${held?'alert':''}" data-action="inspect">
        <span class="tile">${icon(held?'audit':'shield',25)}</span>
        <span class="inspect-text"><strong>${held?Array.from(held,i=>Q.checks[i][0]).join('、'):'本单核查'}</strong><span>${note}</span></span>
        <span class="go">查看依据 ${icon('right',17)}</span>
      </button>`;
  }

  function chooseRating(p,n) {
    const o=selected();
    if (!finished(o)||isSubmitted(o,p)) return;
    state.draft={id:o.id,p,n};
    const targets = isPhoneRole ? [p] : pair(o);
    for (const actor of targets) {
      if (isSubmitted(o,actor)) continue;
      const el=$(`[data-review="${actor}"]`);
      if (!el) continue;
      const value=actor===p?n:0;
      el.querySelectorAll('.star').forEach((star,i)=>{
        star.classList.toggle('lit',i<value);
        star.setAttribute('aria-pressed',String(i+1===value));
      });
      el.querySelector('.hint').textContent=feedback[value];
      el.querySelector('.hint').classList.toggle('scored',!!value);
      el.querySelector('.submit').disabled=!value;
    }
  }
  async function submit(p) {
    const o=selected(), d=state.draft;
    if (!d || d.id!==o.id || d.p!==p||isSubmitted(o,p)||state.ratingBusy) return;
    if(isPhoneRole&&p!==seat.target.actorId)return;
    state.ratingBusy=true;
    try {
      await record([o.id,p,d.n], p);
    } catch(e) {
      toast(e.message);
      return;
    }finally{state.ratingBusy=false}
    // 慢网期间可能已经切到别的订单，保留新草稿，不能用新订单推断原单是否齐评。
    if(state.draft===d)state.draft=null;
    const latest = orders.find(x=>x.id===o.id);
    if (state.filter===1 && selected()?.id===o.id && latest && isRevealed(latest)) showInList(o.id);
    render();
    toast(!(latest && isRevealed(latest))?'已封存，等待'+people[peer(o,p)]+'独立评价':flags.byId.has(o.id)?'命中异常规则，相关订单已隔离':'双方互评完成，信用分已更新');
  }

  // 信用分权重占比：两项贡献在 100 分满额中的位置，仅展示，不参与计算。
  function weightBar(s) {
    if (!s.count || !s.total) return '';
    const a=60*s.done/s.total, b=8*s.sum/s.count, rest=Math.max(0,100-a-b);
    const pct=v=>(Math.round(v*10)/10).toFixed(1);
    return `<div class="weight" aria-label="信用分构成">
      <div class="weight-bar" role="img" aria-label="履约贡献 ${pct(a)}，星级贡献 ${pct(b)}，距满分 ${pct(rest)}">
        <span class="w-rate" style="width:${a}%"></span><span class="w-star" style="width:${b}%"></span></div>
      <div class="weight-legend">
        <span><i class="w-rate"></i>履约 60% 权重<b>${pct(a)}</b></span>
        <span><i class="w-star"></i>星级 40% 权重<b>${pct(b)}</b></span>
        <span><i></i>距满分<b>${pct(rest)}</b></span></div></div>`;
  }
  // 信用分及逐单账目
  function creditView() {
    const p=state.person, s=Q.compute(orders,flags,p);
    const kinds={all:'全部',ok:'有效完成',fail:'本人违约',skip:'不计入'};
    const rows=s.rows.filter(r=>state.kind==='all'||r.kind===state.kind);
    const progress=s.count?Number(s.score):0;
    return `<div class="titlebar">
      <div><h1>信用档案</h1></div>
      <div class="select-tools">
        ${Q.compute(orders,flags,25).total?'':'<button class="text-btn" data-action="zero">看零样本</button>'}
        <label class="select-box">${avatar(p,30)}<select aria-label="选择虚拟同学" id="person">${people.map((name,i)=>`<option value="${i}" ${i===p?'selected':''}>${name}</option>`).join('')}</select>${icon('down',16)}</label>
      </div></div>
      <section class="panel summary">
        <div class="score">
          <div class="dial">
            <svg viewBox="0 0 118 118" aria-hidden="true"><circle cx="59" cy="59" r="51" fill="none" stroke="#347271" stroke-width="8"/>
            <circle cx="59" cy="59" r="51" fill="none" stroke="#65f2cb" stroke-width="8" pathLength="100" stroke-dasharray="${progress} 100" transform="rotate(-90 59 59)" stroke-linecap="round"/></svg>
            <div><strong class="${s.count?'':'no-score'}">${s.score}</strong><small>信用分</small></div>
          </div>
          <div><b>${people[p]}</b><span>共参与 ${s.rows.length} 笔</span><span>已隔离 ${s.held} 笔</span></div>
        </div>
        <div class="stat"><span>${icon('shield',20)}履约率</span><b>${s.rate}</b><div>有效完成 ${s.done} 笔　本人违约 ${s.failed} 笔</div>
          <small>${s.total?`${s.done} ÷ (${s.done} + ${s.failed})`:'暂无履约样本'}</small></div>
        <div class="stat"><span>${icon('star',19)}收到的平均星级</span><b>${s.avg}</b><div>有效收星 ${s.sum} 星　共 ${s.count} 次</div>
          <small>${s.count?`${s.sum} ÷ ${s.count}`:'暂无有效评价'}</small></div>
        <div class="formula"><span>信用分 = 60 × 履约率 + 8 × 收到的平均星级</span>
          <strong>${s.count?`60 × ${s.done}/${s.total} + 8 × ${s.sum}/${s.count} ≈ ${s.score}`:'样本不足，信用分待形成'}</strong>
          <button class="btn solid explain-btn" data-action="explain" aria-haspopup="dialog">${icon('formula',17)}逐公式拆解</button></div>
        ${weightBar(s)}
      </section>
      <section class="panel ledger">
        <div class="panel-h"><h2>逐单明细 <span>${rows.length}</span></h2>
          <div class="tabs">${Object.entries(kinds).map(([k,v])=>`<button data-action="kind" data-kind="${k}" aria-pressed="${k===state.kind}">${v}</button>`).join('')}</div></div>
        <div class="ledger-line heading"><span>订单 / 时间</span><span>互助内容</span><span>对方同学</span><span>履约记录</span><span>收到星级</span><span>计分依据</span></div>
        ${rows.map(({o,vote,kind,reason})=>`<a href="#orders/${o.id}" class="ledger-line">
          <span class="ledger-id">${code(o.id)}<small>${time(o.at)}</small></span>
          <span class="ledger-title">${escapeText(o.title)}</span>
          <span class="ledger-peer">${people[peer(o,p)]}<small>${o.from===p?'接单人':'发起人'}</small></span>
          <span class="record ${kind}">${kind==='ok'?'完成 +1':kind==='fail'?'违约 +1':'不计入'}</span>
          <span class="received">${vote?vote+' '+icon('star',16):'—'}</span>
          <span class="reason ${reason==='异常隔离'?'held':reason==='申诉释放'?'freed':''}">${reason}</span>${icon('right',16)}</a>`).join('')||'<div class="empty">该同学暂无此类订单</div>'}
      </section>`;
  }

  // 异常核查及逐组证据
  const checkIcons=['repeat','flash','cycle','star4'];
  function finding(i,items) {
    const head=items[0], span=items.at(-1).at-head.at;
    if (i===0) {
      const window=span>=60?`${Math.floor(span/60)} 小时 ${span%60} 分钟`:elapsed(span);
      return `${people[head.from]}与${people[head.to]}在 ${window} 内完成 ${items.length} 笔互助，均互给五星。`;
    }
    if (i===1) return `${people[head.to]}在${elapsed(span)}内，为 ${Q.distinct(items,'from')} 人完成 ${Q.distinct(items,'place')} 处互助，单笔最长${elapsed(Math.max(...items.map(o=>o.duration)))}。`;
    const third=items.find(o=>o.from===head.to).to;
    return `${people[head.from]} → ${people[head.to]} → ${people[third]} → ${people[head.from]}，${elapsed(span)}内三笔首尾相连，全部互给五星。`;
  }
  function auditView() {
    const i=state.rule, groups=flags.groups[i];
    const hints=Q.frequentPairs(orders);
    const pending=flags.cases.filter(c=>c.status==='pending').length;
    const head=`${isGovRole?roleBarHtml():''}<div class="titlebar">
      <div><h1>异常复核 ${isGovRole?'<span class="h1-tag">人工复核台</span>':''}</h1></div>
      <span class="audit-total">已核查 <b>${orders.filter(finished).length}</b> 笔 <i></i> 已隔离 <b>${flags.byId.size}</b> 笔 <i></i> 待复核 <b>${pending}</b> 组</span>
      </div>
      ${hints.length?`<details class="panel evidence"><summary>高频往来提醒 · ${hints.length} 组</summary>
        <p>同一对同学在 24 小时内完成至少 4 单，含非双五星或待评订单。请核对交接记录。此提醒不改变信用分。</p>
        ${hints.map(list=>`<p>${linkPair(list[0])} · ${list.length} 单 · 已互评 ${list.filter(isRevealed).length} 单<br>${list.map(o=>code(o.id)).join('、')}</p>`).join('')}</details>`:''}
      <div class="check-cards">${Q.checks.map(([label],idx)=>{
        const g=flags.groups[idx];
        return `<button data-action="rule" class="panel check-card" data-n="${idx}" aria-pressed="${i===idx}">
          <span class="tile">${icon(checkIcons[idx],25)}</span>
          <span><strong>${label}</strong><small>${g.length} 组 · ${new Set(g.flat()).size} 笔</small></span>
          ${icon('right',18)}</button>`;
      }).join('')}</div>`;
    if (!groups.length) {
      return head+`<section class="panel evidence"><div class="panel-h"><h2>${Q.checks[i][0]}</h2><a class="go" href="#rules">公开规则 ${icon('right',16)}</a></div>
        <div class="empty audit-empty">${icon('shield',35)}<b>当前没有命中「${Q.checks[i][0]}」的订单</b>
        <p>${Q.checks[i][1]}</p>
        <div class="dialog-actions"><a class="btn outline" href="#sandbox">${icon('sandbox',16)}去沙盒试算</a>
        <a class="btn outline" href="#data">${icon('upload',16)}导入示例批次</a></div></div></section>`;
    }
    const c=flags.cases.find(c=>c.rule===i&&c.index===state.group)||flags.cases.find(c=>c.rule===i);
    const ev=Q.evidence(c), p=ev.focus, s=Q.compute(orders,flags,p);
    const own=c.items.filter(o=>pair(o).includes(p));
    const stars=own.reduce((sum,o)=>sum+(isRevealed(o)?o.ratings[peer(o,p)]:0),0);
    const effect=c.status==='released'?
      `申诉通过后本组 ${c.items.length} 笔恢复计分。${people[p]}当前有效完成 ${s.done} 次，信用分 ${s.score}。`:
      `本组 ${c.items.length} 笔全部隔离。以${people[p]}为例，剔除 ${own.length} 次完成和 ${stars} 颗收星，剩余 ${s.done} 次有效完成，信用分 ${s.score}。`;
    const trail=log.filter(e=>e.type==='review'&&e.key===c.key).reverse();
    return head+`<section class="panel evidence">
        <div class="panel-h"><h2>${ev.name} <span class="badge ${tone(c.status)}">${ev.statusText}</span></h2>
        ${groups.length>1?`<div class="tabs">${flags.cases.filter(x=>x.rule===i).map(x=>`<button data-action="group" data-n="${x.index}" aria-pressed="${x===c}"><i class="dot ${x.status}"></i>第 ${x.index+1} 组</button>`).join('')}</div>`:'<a class="go" href="#rules">公开规则 '+icon('right',16)+'</a>'}</div>
        <div class="evidence-grid">
          <div class="facts">
            <h3>匹配规则</h3><p>${ev.text}</p>
            <h3>命中事实</h3><p>${ev.fact}</p>
            <h3>阈值比对</h3>
            <table class="tests"><thead><tr><th>检查项</th><th>实际</th><th>阈值</th><th></th></tr></thead>
            <tbody>${ev.tests.map(t=>`<tr><td>${t.label}</td><td>${t.actual}</td><td>${t.limit}</td><td>${t.pass?icon('check',15):'—'}</td></tr>`).join('')}</tbody></table>
            <h3>时间窗</h3><p>${ev.window.label}，以完成时间计</p>
            <h3>涉及同学</h3><p class="chips">${ev.people.map(q=>`<a href="#credit/${q}">${people[q]}</a>`).join('')}</p>
            <h3>为什么被隔离</h3><p>${ev.why}</p>
            <h3>处置效果</h3><p>${effect}</p>
          </div>
          <div class="proof"><h3>订单证据 <small>${c.items.length} 笔 · 发起人 → 接单人</small></h3>
          ${caseTimeline(c)}
          ${c.items.map(o=>`<a class="evidence-order" href="#orders/${o.id}">
            <span><b>${code(o.id)}</b><small>${time(o.at)} 完成</small></span>
            <span><b>${linkPair(o)}</b><small>${escapeText(o.place)} · ${elapsed(o.duration)}</small></span>
            <span class="evidence-stars">${isRevealed(o)?`${o.ratings[o.from]} / ${o.ratings[o.to]} ${icon('star',16)}`:'未公开'}</span>
            ${icon('right',16)}</a>`).join('')}
          ${aiCard(c)}
          <form data-web-ai-button="private" class="review-box" id="human-review" data-key="${c.key}">
            <h3>${icon('person',18)}人工复核与申诉</h3>
            <p>确认隔离：维持剔除。申诉通过：释放本组，恢复计分，并立即复算 ${ev.people.length} 位同学。理由和前后分数写入服务端审计日志。</p>
            <div class="form-row"><label>复核角色<select name="reviewer">${Q.reviewers.map(r=>`<option>${r}</option>`).join('')}</select></label></div>
            <label>复核理由 <small>4–120 字，勿填真实身份信息</small><textarea name="reason" maxlength="120" rows="3" placeholder="例如，已核实为社团集中搬运物资，申诉成立"></textarea></label>
            <p class="task-error" role="alert">${escapeText(state.reviewError)}</p>
            <div class="dialog-actions">
              <button type="button" class="btn outline" data-action="verdict" data-verdict="confirm" ${c.status==='confirmed'?'disabled':''}>${icon('lock',16)}确认隔离</button>
              <button type="button" class="btn solid" data-action="verdict" data-verdict="release" ${c.status==='released'?'disabled':''}>${icon('shield',16)}申诉通过，释放计分</button>
            </div>
            ${trail.length?`<ol class="trail">${trail.map(e=>`<li><b>${time(e.at)} · ${e.reviewer} · ${Q.verdicts[e.decision]}</b><span>${escapeText(e.reason)}</span></li>`).join('')}</ol>`:''}
          </form>
          </div>
        </div>
      </section>`;
  }
  const tone=st=>({pending:'warn',confirmed:'gray',released:'blue'})[st];
  // 异常检测图：本组订单在时间窗内的分布，点越密越可疑。
  function caseTimeline(c) {
    const items=[...c.items].sort((a,b)=>a.at-b.at);
    const t0=items[0].at, span=Math.max(1,items.at(-1).at-t0);
    const pos=o=>items.length===1?50:4+92*(o.at-t0)/span;
    const label=span>=60?`${Math.floor(span/60)} 小时 ${span%60} 分钟`:elapsed(span);
    return `<figure class="case-line" aria-label="时间分布">
      <figcaption>${icon('timeline',15)}时间分布<b>${items.length} 笔 · ${label}</b></figcaption>
      <div class="case-track">${items.map((o,i)=>`<span class="case-dot" style="left:${pos(o)}%" title="${code(o.id)} · ${time(o.at)}"><i>${i+1}</i></span>`).join('')}</div>
      <div class="case-axis"><span>${time(t0)}</span><span>${time(items.at(-1).at)}</span></div>
    </figure>`;
  }
  // AI 仲裁裁决卡：结论徽章 + 置信度 + 依据 + 证据芯片 + 同学申诉通道 + 人工复核通道。
  const aiTones={UPHOLD_APPEAL:['采信申诉','release'],CONFIRM_ISOLATION:['维持隔离','hold'],DOWNWEIGHT_SPAM:['降权隔离','hold'],
    REJECT_MALICIOUS:['屏蔽恶评','hold'],ESCALATE_REVIEW:['建议人工复核','escalate'],ACCEPT_NORMAL:['正常计分','release']};
  function aiCard(c) {
    const v=aiVerdicts[c.key];
    const [label,kind]=v?(aiTones[v.decision]||['待核查','hold']):['待核查','idle'];
    const checks=Object.entries(v?.checks||{});
    const ok=checks.filter(([,pass])=>pass).length;
    const conf=checks.length?ok/checks.length:0;
    const applied=v?.appliedDecision?Q.verdicts[v.appliedDecision]||v.appliedDecision:'';
    const ms=Date.parse(v?.adjudicatedAt||''), stamp=Number.isFinite(ms)?time(Math.floor(ms/60000)+480):'';
    const caseAppeals = appeals.filter(a=>a.key===c.key).slice().reverse();
    return `<div class="ai-judge-box ${kind}" data-key="${c.key}">
      <div class="ai-judge-head">
        <h3><span class="ai-mark">${icon('spark',16)}</span>核查建议</h3>
        <span class="ai-chip verdict ${kind==='hold'?'warn':kind==='idle'?'muted':''}" title="${escapeText(label)}">${icon(kind==='release'?'shield':kind==='escalate'?'person':kind==='idle'?'scale':'lock',14)}${escapeText(label)}</span>
      </div>
      ${v?`
        <p class="ai-judge-reason"><b>${escapeText(label)}</b>${escapeText(adviceText(v.reasoning))}</p>
        ${checks.length?`<div class="ai-conf" aria-label="核对条件 ${ok} 项，共 ${checks.length} 项">
          <span>核对条件</span>
          <div class="ai-conf-bar"><span style="transform:scaleX(${conf})"></span></div>
          <b>${ok}/${checks.length}</b>
        </div>`:''}
        ${(v.evidence||[]).length?`<ul class="ai-judge-ev">${v.evidence.map(item=>`<li>${escapeText(adviceText(item))}</li>`).join('')}</ul>`:''}
        <div class="ai-judge-meta">
          <span class="ai-chip muted">${icon('spark',12)}仅供人工复核</span>
          ${stamp?`<span class="ai-chip muted">${icon('clock',12)}${stamp}</span>`:''}
          ${applied?`<span class="ai-chip">${icon('check',12)}历史决定 · ${escapeText(applied)}</span>`:`<span class="ai-chip muted">未改变案件状态</span>`}
        </div>
      `:`<p class="ai-judge-reason idle">系统根据时间、订单关系和申诉材料提供建议。是否恢复计分，由复核人决定。</p>`}
      ${caseAppeals.length ? `<div class="saig-appeals-list">${caseAppeals.slice(0,3).map(a=>`<div class="saig-appeal-item">
        <div class="saig-appeal-item-head"><b>手机端申诉 · ${escapeText(a.actorName)}</b><button type="button" class="text-btn" data-action="use-appeal" data-text="${escapeText(a.appealText)}">引用这份说明</button></div>
        <span>${escapeText(a.appealText)}</span>
      </div>`).join('')}</div>` : ''}
      <label class="ai-appeal"><span>申诉说明<small>可选</small></span>
        <textarea name="aiAppealText" rows="2" maxlength="120" placeholder="例如，已核实为社团集中搬运志愿活动"></textarea></label>
      <div class="dialog-actions">
        <button type="button" class="text-btn" data-action="ai-override">${icon('person',16)}填写复核意见</button>
        <button type="button" class="btn solid" data-action="ai-adjudicate" data-web-ai-button="private" data-key="${c.key}" ${aiBusy?'disabled aria-busy="true"':''}>${aiBusy?'<i class="spin" aria-hidden="true"></i>核对材料中…':icon('spark',16)+(v?'更新核查建议':'生成核查建议')}</button>
      </div>
    </div>`;
  }
  function toHuman() {
    const form=$('#human-review');
    if (!form) return;
    const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
    form.scrollIntoView({behavior:still?'auto':'smooth',block:'center'});
    form.classList.remove('flash');
    void form.offsetWidth;
    form.classList.add('flash');
    form.elements.reason.focus({preventScroll:true});
  }
  async function verdict(decision) {
    const form=$('.review-box');
    const key=form.dataset.key;
    try {
      const payload={key,decision,reason:form.elements.reason.value,reviewer:form.elements.reviewer.value};
      if(payload.reason.trim().length<4||!payload.reviewer)throw Error('请选择复核身份，填写至少四个字的理由。');
      const version=versions[key];
      const group=flags.cases.find(c=>c.key===key);
      if(!group||!version)throw Error('复核材料已变化，请重新核对。');
      const details=group.items.map(o=>code(o.id)).join('、')+'。'+payload.reviewer+' · '+payload.reason+'。'+(decision==='release'?'符合条件的记录恢复计分。':'相关记录继续隔离，不纳入信用分。');
      if(!await sign('确认'+Q.verdicts[decision]+'？',details,'确认决定'))return;
      const res=await api('./api/cases/decision',{method:'POST',headers:{...actorHeaders(),'X-Confirm-Case':version},body:JSON.stringify(payload)});
      applyServerState(res.state);
      state.reviewError='';
      render();
      const moved=(res.entry?.impact||[]).filter(x=>x.before.score!==x.after.score);
      toast(Q.verdicts[decision]+'已记录'+(moved.length?'，'+moved.map(x=>`${people[x.p]} ${x.before.score}→${x.after.score}`).join('，'):'，分数无变化'));
    } catch (err) {
      state.reviewError=err.message;
      const errEl = form.querySelector('.task-error');
      if (errEl) errEl.textContent=err.message;
      toast(err.message);
    }
  }
  async function runAiAdjudicate(key) {
    if (aiBusy) return;
    aiBusy=true;
    const box=document.querySelector('.ai-judge-box');
    const appealText=box?.querySelector('textarea[name="aiAppealText"]')?.value||'';
    render();
    try {
      const res=await api('./api/cases/ai-adjudicate',{method:'POST',headers:actorHeaders(),body:JSON.stringify({key,appealText,autoApply:false})});
      applyServerState(res.state);
      toast('建议已生成，等待复核人确认。');
    } catch (err) {
      toast(err.message);
    } finally {
      aiBusy=false;
      render();
    }
  }

  // 规则沙盒：只在副本上试算，不写入服务端记录。
  function sandboxView() {
    const r=Q.simulate(orders,decisions,{type:state.scenario,person:state.actor});
    const diff=(a,b)=>{
      if (a==='待形成'||b==='待形成') return a===b?'0':'—';
      const d=Math.round((b-a)*10)/10;
      return (d>0?'+':'')+d.toFixed(1);
    };
    return `<div class="titlebar"><div><h1>规则沙盒试算 <span class="h1-tag">${icon('lock',13)}副本试算 · 不写入记录</span></h1></div>
      <label class="select-box">${avatar(state.actor,30)}<select aria-label="主角同学" id="actor">${people.map((name,i)=>`<option value="${i}" ${i===state.actor?'selected':''}>${name}</option>`).join('')}</select>${icon('down',16)}</label></div>
      <div class="scenario-cards">${Object.entries(Q.scenarios).map(([k,v])=>`<button class="panel check-card" data-action="scenario" data-kind="${k}" aria-pressed="${k===state.scenario}">
        <span class="tile">${icon(k==='normal'?'shield':checkIcons[['peer','flash','ring','star'].indexOf(k)],23)}</span>
        <span><strong>${v.label}</strong><small>${v.note}</small></span></button>`).join('')}</div>
      <section class="panel sandbox">
        <div class="panel-h"><h2>注入 ${r.ids.length} 笔 <span>${r.label}</span></h2>
          <small>${r.held.length?icon('audit',15)+'触发隔离 '+r.held.length+' 笔':icon('check',15)+'未触发任何规则，正常计分'}</small></div>
        <div class="sandbox-grid">
          <div class="proof"><h3>注入订单 <small>发起人 → 接单人</small></h3>
          ${r.orders.map(o=>`<div class="evidence-order">
            <span><b>${code(o.id)}</b><small>${time(o.at)} 完成</small></span>
            <span><b>${linkPair(o)}</b><small>${escapeText(o.place)} · ${elapsed(o.duration)}</small></span>
            <span class="evidence-stars">${o.ratings[o.from]} / ${o.ratings[o.to]} ${icon('star',16)}</span>
            <span class="badge ${r.held.includes(o.id)?'warn':'green'}">${r.held.includes(o.id)?'已隔离':'计分'}</span></div>`).join('')}
          ${r.hits.map(ev=>`<div class="hit-note"><b>${icon('audit',16)}命中「${ev.name}」</b><span>${ev.fact}</span>
            <span>${ev.tests.map(t=>`${t.label} ${t.actual}（${t.limit}）`).join('；')}</span></div>`).join('')}
          </div>
          <div><h3>隔离前后分数对比</h3>
          <table class="compare"><thead><tr><th>同学</th><th>注入前</th><th>若不隔离</th><th>隔离生效后</th><th>净变化</th></tr></thead>
          <tbody>${r.rows.map(x=>`<tr><td>${people[x.p]}</td><td>${x.before.score}</td><td class="${x.naive.score!==x.after.score?'inflated':''}">${x.naive.score}</td><td><b>${x.after.score}</b></td><td>${diff(x.before.score,x.after.score)}</td></tr>`).join('')}</tbody></table>
          <p class="note">「若不隔离」列展示刷分得逞时的分数；「隔离生效后」为规则实际执行结果。刷分组被整组剔除，分数回到注入前水平。</p></div>
        </div>
      </section>`;
  }

  // 数据导入、脱敏报告导出与服务端审计日志。
  function dataView() {
    const rep=Q.report(orders,flags,log);
    const r=state.checked;
    const result=!r?'':r.ok?`<div class="import-result ok">${icon('check',18)}<b>${r.done?'已导入':'校验通过'} ${r.count} 行</b><span>${r.done?`生成 ${code(r.ids[0])} 至 ${code(r.ids.at(-1))}，已参与四条规则核查并复算信用。`:'点「确认导入」写入服务端账本。'}</span></div>`:
      `<div class="import-result ${r.blocked?'blocked':'bad'}">${icon(r.blocked?'lock':'close',18)}<b>${r.blocked?'触及红线，整批拒收':'校验未通过，整批未导入'}</b>
        <ul>${r.errors.slice(0,12).map(e=>`<li><i>${escapeText(e.line)}</i>${escapeText(e.message)}</li>`).join('')}${r.errors.length>12?`<li>另有 ${r.errors.length-12} 条</li>`:''}</ul></div>`;
    const labels={review:'人工复核',import:'批量导入',reset:'复原演示'};
    return `<div class="titlebar"><div><h1>数据与审计</h1></div>
      <span class="audit-total">服务端审计 <b>${log.length}</b> 条</span></div>
      <div class="data-grid">
      <section class="panel data-card">
        <div class="panel-h"><h2>${icon('upload',20)}导入模拟订单批次</h2><small>JSON / CSV · 整批校验</small></div>
        <div class="dialog-body">
          <div class="sample-row"><button class="text-btn" data-action="sample" data-kind="csv">载入示例 CSV</button>
            <button class="text-btn" data-action="sample" data-kind="json">载入示例 JSON</button>
            <button class="text-btn warn-text" data-action="sample" data-kind="redline" hidden disabled>载入红线违规样例</button>
            <label class="text-btn file-btn">选择本地文件<input type="file" id="batch-file" accept=".csv,.json,text/csv,application/json"></label></div>
          <textarea id="batch" rows="9" spellcheck="false" aria-label="批次内容" placeholder="请粘贴虚拟订单，或先下载表格模板">${escapeText(state.importText)}</textarea>
          <div class="dialog-actions"><select id="batch-format" aria-label="格式">${[['auto','自动识别'],['csv','CSV'],['json','JSON']].map(([k,v])=>`<option value="${k}" ${state.importFormat===k?'selected':''}>${v}</option>`).join('')}</select>
            <button class="btn outline" data-action="validate">校验</button>
            <button class="btn solid" data-action="import" ${r?.ok&&!r.done?'':'disabled'}>确认导入</button></div>
          ${result}
          <details class="spec"><summary>字段规范与红线</summary>
            <p><b>允许字段</b>　任务号、发单人、接单人、内容、地点、互助分、开始与结束时间、状态、违约方和双方评分。请保留模板的原始列名。</p>
            <p><b>同学</b>　只能是虚拟名册姓名或 V01–V26。<b>时间</b>　如 2026-12-18 11:30（北京时间）。<b>互助分</b>　1–50 整数虚拟分。<b>星级</b>　仅已完成订单，1–5 整星，可只填一方（封存）。</p>
            <p><b>红线</b>　${Q.policy.import}</p></details>
        </div>
      </section>
      <section class="panel data-card">
        <div class="panel-h"><h2>${icon('download',20)}脱敏聚合报告</h2><small>不含姓名与个人分数</small></div>
        <div class="dialog-body">
          <div class="report-stats">
            <div><strong>${rep.orders.total}</strong><span>订单</span></div>
            <div><strong>${rep.participants}</strong><span>参与人数</span></div>
            <div><strong>${rep.isolatedOrders}</strong><span>隔离订单</span></div>
            <div><strong>${rep.selfCheck.passed}/${rep.selfCheck.checked}</strong><span>公式自检</span></div>
          </div>
          <table class="tests"><thead><tr><th>规则</th><th>命中组</th><th>涉及订单</th></tr></thead>
            <tbody>${rep.rules.map(x=>`<tr><td>${x.rule}</td><td>${x.groups}</td><td>${x.orders}</td></tr>`).join('')}
            <tr><td>人工复核</td><td colspan="2">待复核 ${rep.review.pending} · 确认 ${rep.review.confirmed} · 释放 ${rep.review.released}</td></tr></tbody></table>
          <p class="note">分数段：${Object.entries(rep.scoreBands).map(([k,v])=>`${k} ${v} 人`).join('，')}。少于 3 人的分数段只显示「&lt;3」。</p>
          <p class="note warn-text">${icon('lock',14)}${Q.policy.export}</p>
          <div class="dialog-actions"><button class="btn outline" data-action="template">${icon('download',16)}CSV 模板</button>
            <button class="btn solid" data-action="report">${icon('download',16)}导出脱敏报告</button></div>
        </div>
      </section>
      </div>
      <section class="panel ledger audit-log">
        <div class="panel-h"><h2>服务端审计日志 <span>${log.length}</span></h2><small>${icon('lock',15)}仅存于服务端内部账本，不导出个人隐私</small></div>
        ${log.slice().reverse().map(e=>`<div class="log-line"><span class="badge ${e.type==='review'?(e.decision==='release'?'blue':'gray'):e.type==='import'?'green':'orange'}">${labels[e.type]}</span>
          <span class="log-time">${time(e.at)}</span>
          <span class="log-body">${e.type==='review'?`<b>${Q.checks[e.rule][0]} · ${Q.statusText[e.from]} → ${Q.verdicts[e.decision]}</b>
            <small>${e.reviewer}：${escapeText(e.reason)}</small>
            <small>${e.impact.map(x=>`${people[x.p]} 履约 ${x.before.rate}→${x.after.rate}，信用 ${x.before.score}→${x.after.score}`).join('；')}</small>`:
            e.type==='import'?`<b>导入 ${e.kind.toUpperCase()} 批次 ${e.rows} 行</b><small>${code(e.ids[0])} 至 ${code(e.ids[1])}</small>`:
            `<b>复原为默认 260 笔模拟订单</b><small>新增任务、导入与复核决定已清除</small>`}</span></div>`).join('')||'<div class="empty">暂无审计记录。复核和导入操作会记在这里。</div>'}
      </section>`;
  }
  function download(name,text,type) {
    const url=URL.createObjectURL(new Blob([text],{type}));
    const a=document.createElement('a');
    a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function exportReport() {
    let rep;
    try{rep=await api('./api/report')}catch{return toast('核查服务暂不可用，请稍后再试。')}
    if (!Q.personalFree(rep)) { toast('报告中检测到个人信息，已阻止导出');return; }
    download('青渡-规则自检聚合报告.json',JSON.stringify(rep,null,2),'application/json');
    toast('已导出脱敏聚合报告，不含任何个人信用分');
  }
  function checkBatch() {
    state.importText=$('#batch').value;
    state.importFormat=$('#batch-format').value;
    state.checked=Q.importBatch(orders,state.importText,{format:state.importFormat});
    render();
  }
  async function importBatch() {
    const text=$('#batch').value, format=$('#batch-format').value;
    const r=Q.importBatch(orders,text,{format});
    if (!r.ok) { state.checked=r;render();return; }
    try {
      const res=await api('./api/import',{method:'POST',headers:actorHeaders(),body:JSON.stringify({text,format})});
      if (res.state) applyServerState(res.state);
      state.checked={...r,done:true};
      state.importText='';
      render();
      const hit=r.ids.filter(id=>flags.byId.has(id)).length;
      toast(`已导入 ${r.count} 行`+(hit?`，其中 ${hit} 笔命中规则已隔离待复核`:''));
    } catch (err) {
      toast(err.message);
    }
  }

  // 信用档案抽屉：逐公式拆解每一步。
  function explainDrawer() {
    const p=state.person, x=Q.explain(orders,flags,p), d=$('#drawer');
    const step=(n,title,f,lines,result)=>`<section class="step"><h3><i>${n}</i>${title}</h3><p class="f">${f}</p>
      ${lines.map(l=>`<p>${l}</p>`).join('')}<p class="r">${result}</p></section>`;
    const list=(items,empty)=>items.length?items.map(o=>`<a class="evidence-order" href="#orders/${o.id}">
      <span><b>${o.code}</b><small>${time(o.at)}</small></span>
      <span><b>与${people[o.peer]}</b><small>${o.rules?o.rules.join('、'):'申诉释放'}</small></span>
      <span class="effect">${o.effect}</span>${icon('right',16)}</a>`).join(''):`<p class="note">${empty}</p>`;
    d.innerHTML=`<div class="panel-h"><h2 id="drawerTitle">${avatar(p,34)}${people[p]} · 逐公式拆解</h2><button aria-label="关闭" data-action="close-drawer">${icon('close',23)}</button></div>
      <div class="drawer-body">
        <div class="redline-note">${icon('lock',15)}${Q.redline}</div>
        ${step(1,'履约率',x.rate.formula,[x.rate.expr,`= ${x.rate.exact}（小数）`],`履约率 ${x.rate.shown}`)}
        ${step(2,'收到的平均星级',x.avg.formula,[x.avg.parts.length?'有效收星：'+x.avg.parts.join(' + '):'暂无有效收星',x.avg.expr,`= ${x.avg.exact}`],`平均星级 ${x.avg.shown}`)}
        ${step(3,'信用分',x.score.formula,[...x.score.terms,x.score.terms.length?`合计 = ${x.score.exact}`:'',x.score.note].filter(Boolean),`信用分 ${x.score.shown}`)}
        <section class="step"><h3><i>4</i>被隔离剔除的订单 <span class="badge warn">${x.excluded.length}</span></h3>${list(x.excluded,'没有被隔离的订单。')}</section>
        ${x.restored.length?`<section class="step"><h3><i>5</i>申诉释放、已恢复计分 <span class="badge blue">${x.restored.length}</span></h3>${list(x.restored,'')}</section>`:''}
        <p class="note">虚拟互助分不参与计分。进行中、取消、对方违约的订单不计入分子或分母。</p>
      </div>`;
    d.showModal();
  }
  function rulesView() {
    const sections=[
      ['orders','独立互评',[['评价资格',policy.vote],['统计范围',policy.period]]],
      ['credit','履约与信用',Q.rules],
      ['audit','异常与隔离',[...Q.checks,['处置方式',policy.hold]]],
      ['shield','复核与申诉',[['人工复核',policy.review]]],
      ['data','数据与红线',[['批量导入',policy.import],['对外导出',policy.export],['使用红线',policy.redline+policy.scope]]]
    ];
    return `<div class="titlebar"><div><h1>公开规则</h1></div><a class="btn outline" href="#credit">${icon('credit')}打开信用档案</a></div>
      <div class="rule-sheet panel">${sections.map(([id,name,rows])=>`<section>
      <h2>${icon(id,22)}${name}</h2>
      <dl>${rows.map(([title,txt])=>`<div><dt>${title}</dt><dd>${txt}</dd></div>`).join('')}</dl>
      </section>`).join('')}</div>`;
  }
  function openDialog(title,html) {
    popup.innerHTML=`<div class="panel-h"><h2 id="dialogTitle">${title}</h2><button aria-label="关闭" data-action="close">${icon('close',23)}</button></div>${html}`;
    popup.showModal();
  }
  async function showQrModal() {
    if(seat.role!=='desk'||linked.length)return;
    const oid=selected()?.id;
    if(!oid)return;
    try{
      const tickets=await relay.invite([{role:'a',target:oid},{role:'b',target:oid},{role:'gov'}]);
      const order=orders[oid-1];
      const roles=[['a','发单人 · '+people[order.from],'仅评价本单接单人'],['b','接单人 · '+people[order.to],'仅评价本单发单人'],['gov','复核人','仅交给值班复核人员']];
      const cards=roles.map(([key,title,desc])=>{
        const url=location.origin+location.pathname+'?role='+key+'&order='+oid+'#join='+tickets[key];
        return `<div class="saig-qr-card"><strong>${title}</strong><p class="probe-note">${desc}</p>${window.SAIG_QR_SVG(url,{border:4,label:title})}</div>`;
      }).join('');
      openDialog('扫码接力 · '+code(oid),
        `<p class="saig-qr-tip">每个码 10 分钟内限用一次。请分别扫码，双方提交后同时揭晓星级。</p>
         <div id="qrGrid" class="saig-qr-grid">${cards}</div>`);
    }catch(e){toast(e.message)}
  }
  function newTask() {
    const personField=(key,label,current)=>`<label>${label}
      <span class="select-box">${avatar(current,28)}
        <select name="${key}">${people.map((name,i)=>`<option value="${i}" ${i===current?'selected':''}>${name}</option>`).join('')}</select>${icon('down',16)}
      </span></label>`;
    openDialog('新增任务',`<form class="dialog-body task-form">
      <div class="task-intro"><span>创建后视为接单，完成后可互评。</span>
        <button type="button" class="text-btn" data-action="example">填入示例</button></div>
      <label>任务内容<input name="title" placeholder="例如，帮忙搬运社团展板" maxlength="40" required autofocus></label>
      <div class="form-row location">
        <label>互助地点<input name="place" placeholder="例如，艺术楼" maxlength="24" required></label>
        <label>互助分 <small>1–50</small><input name="points" type="number" min="1" max="50" step="1" inputmode="numeric" value="10" required></label>
      </div>
      <div class="form-row">${personField('from','发起人',0)}${personField('to','接单人',1)}</div>
      <p class="task-error" role="alert"></p>
      <div class="dialog-actions"><button type="button" class="btn outline" data-action="close">取消</button>
        <button type="submit" class="btn solid">创建任务</button></div>
    </form>`);
  }
  popup.addEventListener('submit',async e=>{
    e.preventDefault();
    const {title,place,points,from,to}=Object.fromEntries(new FormData(e.target));
    const id=orders.length+1;
    try {
      await record(['create',id,{title,place,points:+points,from:+from,to:+to,at:Q.now()}], isPhoneRole ? +from : null);
    } catch (err) {
      const errEl = $('.task-error');
      if (errEl) errEl.textContent=err.message;
      return;
    }
    popup.close();
    changePage('orders/'+id);
    toast(code(id)+' 已创建，完成后即可互评');
  });
  async function endTask(action) {
    const o=selected();
    try {
      await record([action,o.id,Q.now()]);
    } catch (err) {
      toast(err.message);
      return;
    }
    popup.close();
    changePage('orders/'+o.id);
    toast(action==='cancel'?'任务已取消，不计入信用':
      flags.byId.has(o.id)?'任务已完成，命中异常规则，已隔离':'任务已完成，双方可以互评了');
  }
  function inspect() {
    const o=selected(), hits=flags.byId.get(o.id);
    openDialog('本单核查 · '+code(o.id),
      `<div class="dialog-body"><p>${finished(o)?time(o.at)+' 完成 · '+escapeText(o.place)+' · 耗时 '+elapsed(o.duration):status(o)+' · 仅已完成订单参与核查'}</p>
      ${Q.checks.map(([title,txt],i)=>{
        const hit=hits?.has(i),g=flags.groups[i].findIndex(items=>items.includes(o));
        const freed=!hit&&g>=0;
        const result= !finished(o)?'未核查':hit?'命中，已隔离':freed?'命中，申诉释放':i!==1&&!isRevealed(o)?'待双方提交':'未命中';
        return `<div class="check-line"><h3>${title}<span class="badge ${hit?'warn':'gray'}">${result}</span></h3>
          <p>${txt}</p>${!isPhoneRole&&g>=0?`<a class="go" href="#audit/${i}/${g}">查看本组证据与复核 ${icon('arrow')}</a>`:''}</div>`;
      }).join('')}
      ${isPhoneRole?'':`<a class="btn outline" href="#audit">查看全部异常复核 ${icon('right',16)}</a>`}</div>`);
  }
  async function reset(clearLog) {
    try {
      const res=await api('./api/reset',{method:'POST',headers:actorHeaders(),body:JSON.stringify({clearLog:Boolean(clearLog)})});
      applyServerState(res.state);
      state=defaults();
      popup.close();
      changePage(isGovRole?'audit':'orders');
      toast('已复原全部 '+orders.length+' 笔模拟订单');
    } catch (err) {
      toast(err.message);
    }
  }
  function refreshList() {
    state.draft=null;
    state.chosen=results()[state.page*size]?.id||0;
    $('#list').innerHTML=listContent();
    $('#detail').innerHTML=isPhoneRole?phoneOrderContent():orderContent();
  }
  document.addEventListener('submit', async e => {
    const appealForm = e.target.closest('.appeal-form');
    if (!appealForm) return;
    e.preventDefault();
    const key = appealForm.dataset.key;
    const orderId = Number(appealForm.dataset.order);
    const appealText = appealForm.elements.appealText.value;
    try {
      const res = await api('./api/cases/appeal', {
        method:'POST',
        headers:actorHeaders(),
        body:JSON.stringify({key, orderId, appealText})
      });
      state.appealError='';
      applyServerState(res.state);
      render();
      toast('申诉已提交，请等待人工复核。');
    } catch (err) {
      state.appealError=err.message;
      const errEl = appealForm.querySelector('.task-error');
      if (errEl) errEl.textContent=err.message;
      toast(err.message);
    }
  });
  document.addEventListener('input',e=>{
    if (e.target.closest('.task-form')) $('.task-error').textContent='';
    if (e.target.closest('.appeal-form')) {
      state.appealError='';
      const errEl = e.target.closest('.appeal-form').querySelector('.task-error');
      if (errEl) errEl.textContent='';
    }
    if (e.target.id==='batch') { state.importText=e.target.value;state.checked=null; const b=$('[data-action="import"]'); if (b) b.disabled=true; }
    if (e.target.id==='search') {
      state.q=e.target.value;state.page=0;
      refreshList();
    }
  });
  document.addEventListener('change',e=>{
    if (e.target.id==='person') changePage('credit/'+e.target.value);
    if (e.target.id==='actor') { state.actor=Number(e.target.value);render(); }
    if (e.target.id==='batch-file' && e.target.files[0]) {
      const file=e.target.files[0];
      if (file.size>200000) { toast('文件超过 200 KB，请拆分后导入');return; }
      const reader=new FileReader();
      reader.onload=()=>{ state.importText=String(reader.result);state.importFormat=file.name.toLowerCase().endsWith('.json')?'json':'csv';state.checked=null;render(); };
      reader.readAsText(file,'utf-8');
    }
    if (e.target.matches('.task-form select')) {
      e.target.previousElementSibling.outerHTML=avatar(Number(e.target.value),28);
    }
  });
  document.addEventListener('click',e=>{
    const a=e.target.closest('a');
    if (a && popup.open) popup.close();
    if (a && $('#drawer').open) $('#drawer').close();
    if (a && a.hash && a.hash===location.hash && a.pathname===location.pathname && a.search===location.search) {e.preventDefault();route();return;}
    const btn=e.target.closest('button[data-action]');
    if (!btn||btn.disabled) return;
    const n=Number(btn.dataset.n);
    switch (btn.dataset.action) {
      case 'student-a':
      case 'student-b':
      case 'student-dual':
        if(seat.role!=='desk'||isGovRole||state.ratingBusy||page!=='orders')break;
        studentSide=btn.dataset.action.slice('student-'.length);
        state.draft=null;
        state.drawer=studentSide==='dual'&&matchMedia('(max-width: 960px)').matches;
        render();
        if(state.drawer)window.scrollTo(0,0);
        break;
      case 'qr': showQrModal();break;
      case 'new': newTask();break;
      case 'example': {
        const fields=$('.task-form').elements;
        fields.title.value='帮忙搬运社团展板';
        fields.place.value='艺术楼';
        fields.points.value=10;
        $('.task-error').textContent='';
        fields.title.focus();
        break;
      }
      case 'finish': endTask('done');break;
      case 'cancel-task':
        openDialog('取消任务 · '+code(selected().id),`<div class="dialog-body"><p>确定取消「${escapeText(selected().title)}」吗？取消后不能互评，也不计入双方信用。</p>
          <div class="dialog-actions"><button class="btn outline" data-action="close">继续任务</button>
          <button class="btn solid" data-action="confirm-cancel">确认取消</button></div></div>`);break;
      case 'confirm-cancel': endTask('cancel');break;
      case 'drawer':
        state.drawer=!state.drawer;
        $('.picker').classList.toggle('open',state.drawer);
        btn.setAttribute('aria-expanded',String(state.drawer));
        if (state.drawer) $('#search').focus();
        break;
      case 'filter': state.filter=n;state.page=0;refreshList();break;
      case 'clear': state.filter=0;state.page=0;state.q='';$('#search').value='';refreshList();break;
      case 'step': state.page+=n;refreshList();break;
      case 'pick':
        state.chosen=n;state.draft=null;state.drawer=false;state.appealError='';
        render();
        if (isPhoneRole) { connectSSE(); syncFromServer(); }
        window.scrollTo(0,0);break;
      case 'rate': chooseRating(Number(btn.dataset.p),n);break;
      case 'submit': submit(n);break;
      case 'zero': changePage('credit/25');break;
      case 'kind': state.kind=btn.dataset.kind;render();break;
      case 'rule': changePage('audit/'+n);break;
      case 'group': changePage('audit/'+state.rule+'/'+n);break;
      case 'inspect': inspect();break;
      case 'reset':
        openDialog('复原演示数据',`<div class="dialog-body"><p>清除新增或导入的 ${orders.length-initialCount} 笔订单、服务端提交的 ${history.filter(e=>Number.isInteger(e[0])).length} 条评价和 ${decisions.length} 条复核决定，恢复初始的 ${initialCount} 笔模拟订单、信用分和异常记录。</p>
          <label class="check-opt"><input type="checkbox" id="clear-log"> 同时清空服务端审计日志（默认保留并追加一条复原记录）</label>
          <div class="dialog-actions"><button class="btn outline" data-action="close">取消</button>
          <button class="btn solid" data-action="confirm">确认复原</button></div></div>`);break;
      case 'confirm': reset($('#clear-log')?.checked);break;
      case 'explain': explainDrawer();break;
      case 'close-drawer': $('#drawer').close();break;
      case 'verdict': verdict(btn.dataset.verdict);break;
      case 'ai-adjudicate': runAiAdjudicate(btn.dataset.key);break;
      case 'use-appeal': {
        const box = btn.closest('.ai-judge-box')?.querySelector('textarea[name="aiAppealText"]');
        if (box) { box.value = btn.dataset.text || ''; box.focus(); }
        break;
      }
      case 'ai-override': toHuman();break;
      case 'scenario': state.scenario=btn.dataset.kind;render();break;
      case 'sample':
        state.importText=Q.sampleBatch(btn.dataset.kind);
        state.importFormat='auto';state.checked=null;render();break;
      case 'validate': checkBatch();break;
      case 'import': importBatch();break;
      case 'report': exportReport();break;
      case 'template': download('青渡-模拟订单导入模板.csv',Q.fields.join(',')+'\n','text/csv');break;
      case 'close': popup.close();break;
    }
  });

  // 在单独的订单数组上执行真实操作，每一步只留展示内容，回看时不重复提交。
  function demoScenes() {
    const sample=Q.createOrders(), id=sample.length+1, at=sample.at(-1).at+10;
    const steps=[];
    const add=(seconds,label,title,caption,html)=>steps.push({seconds,label,title,caption,html});
    const score=()=>Q.compute(sample,Q.assess(sample),0);
    const before=score();
    Q.apply(sample,['create',id,{from:0,to:1,title:'帮忙搬运社团展板',place:'艺术楼',points:10,at}]);
    const task=sample.at(-1);
    function taskView() {
      return `<div class="demo-order"><div>
        <span>${code(id)} · ${task.place} · ${task.points} 互助分</span>
        <strong>${task.title}</strong></div>
        <b>${icon(finished(task)?'check':'clock',16)}${status(task)}</b></div>
        <div class="demo-pair" inert>${pair(task).map(p=>review(task,p,true)).join('')}</div>`;
    }
    add(4,'新增任务','林小满发起互助，周予安接单','任务还在进行，两人都不能提前打分。',taskView());
    Q.apply(sample,['done',id,at+18]);
    const complete=score();
    add(4,'确认完成','展板送到了，双方可以互评了',
      `双方各记一次履约。林小满的有效完成从 ${before.done} 笔增加到 ${complete.done} 笔。`,taskView());
    Q.apply(sample,[id,0,5]);
    add(4,'首评封存','林小满先提交，星级暂时保密','周予安看不到林小满给了几星。此时双方的平均星级都不变。',taskView());
    Q.apply(sample,[id,1,3]);
    const after=score();
    add(5,'互评公开','两人都提交了，评分同时公开',
      `林小满给出 ${task.ratings[0]} 星，收到 ${task.ratings[1]} 星。只有收到的星级计入林小满的信用分。`,taskView());
    add(7,'信用复算','林小满的信用分怎样变化？',
      '任务完成时更新履约率，互评公开后再更新平均星级。互助分不参与计分。',
      `<div class="demo-metrics">${[before,complete,after].map((s,i)=>`<div>
        <b>${['接单时','完成后','互评后'][i]}</b><strong>${s.score}</strong>
        <span>履约率 ${s.rate}</span><span>均星 ${s.avg}</span></div>`).join('')}</div>
        <div class="demo-formula"><b>60 × 履约率 + 8 × 平均星级</b>
        <span>60 × ${after.done}/${after.total} + 8 × ${after.sum}/${after.count} ≈ ${after.score}</span></div>`);

    function evidence(items,rule,number,detail,held=true) {
      return `<div class="demo-evidence">
        <div class="demo-total ${held?'isolated':''}">${icon(checkIcons[rule],32)}
          <b>${Q.checks[rule][0]}</b><strong>${number}</strong><span>${detail}</span></div>
        <div class="demo-items">${items.map(o=>`<div>
          <span><b>${code(o.id)}</b><small>${time(o.at,true)} 完成</small></span>
          <span><b>${linkPair(o)}</b><small>${o.place} · ${elapsed(o.duration)}</small></span>
          <span class="badge ${held?'warn':revealed(o)?'green':'gray'}">${rule===1?'已隔离':revealed(o)?'双五星':'待互评'}</span>
        </div>`).join('')}</div></div>`;
    }
    const previous=Q.assess(sample).byId.size;
    const series=sample.slice(250,254), last=series.at(-1);
    add(5,'异常核查','梁佑和乔雨已三次互给五星',
      '两人交换过发起人和接单人。第 4 笔还没评价，前三笔仍然计分。',
      evidence(series,0,series.filter(revealed).length+' / 4','互给五星的订单',false));
    for (const person of pair(last)) Q.apply(sample,[last.id,person,5]);
    const checked=Q.assess(sample), total=checked.byId.size;
    const hit=checked.groups[0].find(items=>items.includes(last));
    add(6,'整组隔离','第四次互给五星，四笔一起隔离',
      '同两人 24 小时内互给五星达到 4 笔。系统从双方的履约和收星记录中剔除整组订单。',
      evidence(hit,0,previous+' → '+total,'全部隔离订单数'));
    const flash=checked.groups[1][0], ring=checked.groups[2][0];
    const span=items=>items.at(-1).at-items[0].at;
    add(5,'异常核查',`${people[flash[0].to]}在 ${span(flash)} 分钟内跑了三处`,
      '三位发起人，三个地点，每笔用时不超过 2 分钟。跨点闪单与星级无关。',
      evidence(flash,1,span(flash)+' 分钟',Q.distinct(flash,'place')+' 处不同地点'));
    add(5,'异常核查','三人轮流派单，正好回到起点',
      finding(2,ring),evidence(ring,2,span(ring)+' 分钟','三笔均已隔离'));
    add(5,'演示结果',`本轮核查共隔离 ${total} 笔订单`,
      '异常进入人工复核，可确认隔离或申诉释放，不认定个人违约。退出演示后，你的任务和评价保持原样。',
      `<div class="demo-metrics recap">
        <div>${icon('orders',27)}<strong>${sample.length}</strong><b>模拟订单</b><span>含 1 笔新任务</span></div>
        <div>${icon('credit',27)}<strong>${after.score}</strong><b>林小满信用分</b><span>收到 ${after.count} 次评价</span></div>
        <div>${icon('audit',27)}<strong>${total}</strong><b>隔离订单</b><span>${checked.groups.filter(g=>g.length).length} 类异常 · 待复核</span></div>
      </div>`);
    return steps;
  }

  function setupDemo() {
    const dialog=$('#demo'), scene=$('#scene'), meter=$('#playhead');
    const play=$('#play'), prev=$('#prev-step'), next=$('#next-step'), loop=$('#repeat-demo');
    let steps,index,elapsedMs,tick,playing,ended;
    $('#start-demo').innerHTML=icon('play',16)+'自动演示';
    $('#leave-demo').innerHTML='退出演示'+icon('close',18);
    prev.innerHTML=icon('left');
    next.innerHTML=icon('right');
    loop.innerHTML=icon('repeat',16)+'循环';
    function setPlaying(on) {
      playing=on;
      play.innerHTML=on?icon('pause',16)+'暂停':ended?icon('reset',16)+'重播':icon('play',16)+'继续';
    }
    function show(i) {
      index=i;
      elapsedMs=0;
      ended=false;
      const s=steps[i];
      scene.innerHTML=`<div class="demo-copy"><span>${s.label}</span>
        <h2>${s.title}</h2><p>${s.caption}</p></div>
        <div class="demo-visual">${s.html}</div>`;
      scene.scrollTop=0;
      $('#scene-count').textContent=`${String(i+1).padStart(2,'0')} / ${steps.length}`;
      prev.disabled=i===0;
      next.disabled=i===steps.length-1;
      meter.value=i;
      setPlaying(playing);
    }
    function advance() {
      if (!playing||document.hidden||!dialog.open) return;
      elapsedMs+=100;
      const part=elapsedMs/(steps[index].seconds*1000);
      meter.value=index+part;
      if (part<1) return;
      if (!next.disabled) show(index+1);
      else if (loop.getAttribute('aria-pressed')==='true') show(0);
      else { ended=true;setPlaying(false); }
    }
    $('#start-demo').onclick=()=>{
      steps=demoScenes();
      meter.max=steps.length;
      playing=true;
      show(0);
      dialog.showModal();
      tick=setInterval(advance,100);
    };
    prev.onclick=()=>show(index-1);
    next.onclick=()=>show(index+1);
    play.onclick=()=>{
      if (ended) show(0);
      setPlaying(!playing);
    };
    loop.onclick=()=>loop.setAttribute('aria-pressed',String(loop.getAttribute('aria-pressed')!=='true'));
    $('#leave-demo').onclick=()=>dialog.close();
    dialog.onclose=()=>{
      clearInterval(tick);
      scene.replaceChildren();
      steps=null;
    };
    dialog.onkeydown=e=>{
      if (e.key==='ArrowLeft'||e.key==='ArrowRight') {
        e.preventDefault();
        (e.key==='ArrowLeft'?prev:next).click();
      }
    };
  }
  $('#unlink').onclick=async()=>{
    if(await sign('结束接力？','已保存的评价和复核记录将保留，所有手机权限和邀请将失效。','结束接力'))await relay.end();
  };
  window.addEventListener('hashchange',route);
  $('#reset').innerHTML=icon('reset',16)+'一键复原';
  $('#footer').innerHTML=icon('lock',15)+'<span>'+policy.redline+policy.scope+'</span><small>插画由 AI 辅助绘制</small>';
  updateLocalBadge();
  await syncFromServer();
  if(!isPhoneRole||ownScore!=='')route();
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
