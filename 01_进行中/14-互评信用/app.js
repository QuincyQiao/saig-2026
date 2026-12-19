(() => {
  'use strict';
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
    cycle:'<circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="M7 8l-3 5M17 8l3 5m-10 5h4"/>',
    star:'<path fill="currentColor" stroke="none" d="M10.42 3.21Q12-.1 13.58 3.21L16 8.03l5.35.8q3.4.5.9 3l-3.87 3.77.9 5.24q.55 3.42-2.5 1.81L12 20.14l-4.78 2.51q-3.05 1.61-2.5-1.81l.9-5.24-3.87-3.77q-2.5-2.5.9-3L8 8.03z"/>'
  };
  function icon(name,n=18) {
    return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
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
  const key='qingdu.offline.14.v1';
  let saved;
  try { saved=JSON.parse(localStorage.getItem(key)); } catch { $('#local').textContent='仅本次有效'; }
  let {orders,history}=Q.restore(saved);
  const initialCount=orders.length-history.filter(e=>e[0]==='create').length;
  // 人工复核决定与审计日志单独保存，只留在本机，不随报告导出。
  const reviewKey='qingdu.offline.14.review.v1';
  let savedReview=null;
  try { savedReview=JSON.parse(localStorage.getItem(reviewKey)); } catch { /* 本地存储不可用时仅本次有效 */ }
  let {decisions,log}=Q.restoreReview(savedReview);
  let flags=Q.assess(orders,decisions);
  const pages={orders:'订单互评',credit:'信用档案',audit:'异常复核',sandbox:'规则沙盒',data:'数据审计',rules:'公开规则'};
  const filters=['全部','待评价','已互评','未完成'];
  const size=6;
  const defaults=()=>({chosen:orders.length,q:'',filter:0,page:0,drawer:false,draft:null,person:0,kind:'all',rule:0,group:0,
    scenario:'star',actor:3,importText:'',importFormat:'auto',checked:null,reviewError:''});
  let state=defaults(), page='orders', timer;
  const selected=()=>orders[state.chosen-1];
  function save() {
    try {
      if (history.length) localStorage.setItem(key,JSON.stringify(history));
      else localStorage.removeItem(key);
      $('#local').textContent='离线演示';
    } catch { $('#local').textContent='仅本次有效'; }
  }
  function saveReview() {
    try {
      if (decisions.length||log.length) localStorage.setItem(reviewKey,JSON.stringify({decisions,log}));
      else localStorage.removeItem(reviewKey);
    } catch { $('#local').textContent='仅本次有效'; }
  }
  function record(entry) {
    Q.apply(orders,entry);
    history.push(entry);
    flags=Q.assess(orders,decisions);
    save();
  }
  function toast(msg) {
    clearTimeout(timer);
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
    page=Object.hasOwn(pages,dest)?dest:'orders';
    const n=Number(value);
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
  function render() {
    document.title=pages[page]+' · 青渡同学互助';
    $('#nav').innerHTML=Object.entries(pages).map(([k,v])=>`<a href="#${k}" ${k===page?'aria-current="page"':''}>${icon(k,19)}${v}</a>`).join('');
    view.innerHTML=({orders:orderView,credit:creditView,audit:auditView,sandbox:sandboxView,data:dataView,rules:rulesView})[page]();
    if (page==='orders') $('#search').value=state.q;
  }
  function showInList(id) {
    state.filter=0;state.q='';state.chosen=id;state.page=Math.floor((orders.length-id)/size);
  }

  // 订单与双盲互评
  const finished=o=>o.status==='done';
  const voteCount=o=>pair(o).filter(p=>submitted(o,p)).length;
  function status(o) {
    return ({done:'已完成',active:'进行中',breach:'已违约',cancel:'已取消'})[o.status];
  }
  function badge(o) {
    let [label,tone]=flags.byId.has(o.id)?['已隔离','warn']:flags.released.has(o.id)?['已释放','blue']:
      !finished(o)?[status(o),o.status==='active'?'blue':'gray']:
      revealed(o)?['已互评','gray']:voteCount(o)?['待单方','orange']:['待互评','green'];
    return `<span class="badge ${tone}">${label}</span>`;
  }
  function results() {
    const q=state.q.trim().toLowerCase();
    return orders.filter(o=>{
      if (![true,finished(o)&&!revealed(o),revealed(o),!finished(o)][state.filter]) return false;
      return [code(o.id),o.title,o.place,people[o.from],people[o.to]].some(s=>s.toLowerCase().includes(q));
    }).reverse();
  }
  function linkPair(o) {
    return `${people[o.from]} ${icon('arrow',14)} ${people[o.to]}`;
  }
  function listContent() {
    const all=results(), start=state.page*size;
    const rows=all.slice(start,start+size);
    const pages=Math.ceil(all.length/size);
    return `<div class="filter">${filters.map((name,i)=>`<button data-action="filter" data-n="${i}" aria-pressed="${state.filter===i}">${name}</button>`).join('')}</div>
      <div class="rows">${rows.map(o=>`<button class="order-row" data-action="pick" data-n="${o.id}" aria-pressed="${state.chosen===o.id}">
        <span><strong>${escapeText(o.title)}</strong>${badge(o)}</span>
        <span><span class="people">${linkPair(o)}</span><small>${code(o.id)}</small></span>
      </button>`).join('')||`<div class="empty">${icon('search',35)}没有匹配的订单<button class="text-btn" data-action="clear">清除筛选</button></div>`}</div>
      <div class="pager"><span>共 ${all.length} 笔</span><div>
        <button data-action="step" data-n="-1" aria-label="上一页" ${start?'':'disabled'}>${icon('left',16)}</button>
        <b>${pages?state.page+1:0} <i>/</i> ${pages}</b>
        <button data-action="step" data-n="1" aria-label="下一页" ${state.page+1<pages?'':'disabled'}>${icon('right',16)}</button>
      </div></div>`;
  }
  function orderView() {
    const add=`<button class="btn solid new-task" data-action="new" aria-haspopup="dialog">${icon('plus',17)}新增任务</button>`;
    return `<div class="workspace">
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
    const done=revealed(o), sealed=submitted(o,p)&&!done, enabled=finished(o)&&!submitted(o,p);
    const given=done ? o.ratings[p] : 0;
    const actorRole=p===o.from?'发起人':'接单人';
    const stars=[1,2,3,4,5].map(n=>enabled?
      `<button class="star" data-action="rate" data-p="${p}" data-n="${n}" aria-label="${name}给${other}打${n}星" aria-pressed="false">${icon('star',42)}</button>`:
      `<span class="star ${n<=given?'lit':''}">${icon('star',42)}</span>`).join('');
    return `<section class="review" data-review="${p}" aria-label="${name}的评价">
      <div class="identity">${avatar(p)}<div><h3>${name}<small class="${p===o.to?'helper':''}">${actorRole}</small></h3><span>评价${p===o.from?'接单人':'发起人'} · ${other}</span></div></div>
      ${sealed?`<div class="sealed">${icon('lock',27)}<b>评价已封存</b><span>等待${other}独立打分</span></div>`:
        `<div class="stars" ${enabled?'role="group" aria-label="选择星级"':''}>${stars}</div>
         <div class="hint ${done?'scored':''}" aria-live="polite">${auto&&enabled?'等待提交':finished(o)?feedback[given]:'完成后才可评价'}</div>`}
      ${done?`<a class="btn result" href="#credit/${peer(o,p)}">查看${other}的信用 ${icon('right',15)}</a>`:
       `<button class="btn submit" data-action="submit" data-n="${p}" aria-label="${name}提交评价" disabled>${sealed?icon('check')+' 已提交':enabled?'提交评价':'暂不可评'}</button>`}
    </section>`;
  }
  function orderContent() {
    const o=selected();
    if (!o) return '<div class="panel empty">请在订单列表中选择一笔互助订单</div>';
    const held=flags.byId.get(o.id);
    const note=held?'已隔离，履约与星级均不计入信用，可在异常复核中处理申诉':flags.released.has(o.id)?'申诉复核通过，已释放并恢复计分':!finished(o)?'仅核查已完成订单':
      revealed(o)?'未命中异常规则，双方评价已计分':'当前未命中异常规则，双方提交后将复核';
    const lockText=!finished(o)?(o.status==='breach'?people[o.fault]+'违约，仅记本人违约':'订单未完成，无法互评'):
      revealed(o)?'双方评价已公开，不可改评':'双方独立打分，评齐后公开';
    return `<section class="hero">
      <div class="hero-content"><div class="eyeline"><span>${icon(finished(o)?'check':'clock',15)}${status(o)}</span>${code(o.id)}</div>
      <h1>${escapeText(o.title)}</h1>
      <div class="meta"><span>${icon('pin',16)}${escapeText(o.place)}</span><span>${icon('clock',16)}${time(o.at)} ${({done:'完成',active:'接单',breach:'违约',cancel:'取消'})[o.status]}</span><span>${icon('coin',17)}${o.points} 互助分</span></div>
      ${o.status==='active'?`<div class="task-actions">
        <button class="btn solid" data-action="finish">${icon('check',17)}确认完成</button>
        <button class="text-btn" data-action="cancel-task">取消任务</button></div>`:''}
      </div><img src="river.svg" alt=""></section>
      <section class="panel reviews">
        <div class="panel-h"><h2>双向互评 ${finished(o)?`<span>${voteCount(o)} / 2</span>`:''}</h2>
          <small>${icon(revealed(o)?'check':'lock',15)}${lockText}</small></div>
        <div class="review-grid">${pair(o).map(p=>review(o,p)).join('')}</div>
      </section>
      <button class="panel inspect ${held?'alert':''}" data-action="inspect">
        <span class="tile">${icon(held?'audit':'shield',25)}</span>
        <span class="inspect-text"><strong>${held?Array.from(held,i=>Q.checks[i][0]).join('、'):'本单核查'}</strong><span>${note}</span></span>
        <span class="go">查看依据 ${icon('right',17)}</span>
      </button>`;
  }
  function chooseRating(p,n) {
    const o=selected();
    if (!finished(o)||submitted(o,p)) return;
    state.draft={id:o.id,p,n};
    for (const actor of pair(o)) {
      if (submitted(o,actor)) continue;
      const el=$(`[data-review="${actor}"]`), value=actor===p?n:0;
      el.querySelectorAll('.star').forEach((star,i)=>{
        star.classList.toggle('lit',i<value);
        star.setAttribute('aria-pressed',String(i+1===value));
      });
      el.querySelector('.hint').textContent=feedback[value];
      el.querySelector('.hint').classList.toggle('scored',!!value);
      el.querySelector('.submit').disabled=!value;
    }
  }
  function submit(p) {
    const o=selected(), d=state.draft;
    if (!d || d.id!==o.id || d.p!==p) return;
    try { record([o.id,p,d.n]); } catch(e) { toast(e.message); return; }
    state.draft=null;
    if (state.filter===1 && revealed(o)) showInList(o.id);
    render();
    toast(!revealed(o)?'已封存，请交给'+people[peer(o,p)]+'独立评价':flags.byId.has(o.id)?'命中异常规则，相关订单已隔离':'双方互评完成，信用分已更新');
  }

  // 信用分及逐单账目
  function creditView() {
    const p=state.person, s=Q.compute(orders,flags,p);
    const kinds={all:'全部',ok:'有效完成',fail:'本人违约',skip:'不计入'};
    const rows=s.rows.filter(r=>state.kind==='all'||r.kind===state.kind);
    const progress=s.count?Number(s.score):0;
    return `<div class="titlebar">
      <div><h1>信用档案</h1><p>选择虚拟同学，逐单核对履约和收星记录。信用分仅在本互助平台内展示。</p></div>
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
    const pending=flags.cases.filter(c=>c.status==='pending').length;
    const head=`<div class="titlebar">
      <div><h1>异常复核</h1><p>四条反刷分规则自动隔离，人工复核确认或申诉释放。异常仅作复核线索，不认定个人违约。</p></div>
      <span class="audit-total">已核查 <b>${orders.filter(finished).length}</b> 笔 <i></i> 已隔离 <b>${flags.byId.size}</b> 笔 <i></i> 待复核 <b>${pending}</b> 组</span>
      </div>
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
    const stars=own.reduce((sum,o)=>sum+(revealed(o)?o.ratings[peer(o,p)]:0),0);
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
          <div class="proof"><h3>订单证据 <small>${c.key} · 发起人 → 接单人</small></h3>
          ${c.items.map(o=>`<a class="evidence-order" href="#orders/${o.id}">
            <span><b>${code(o.id)}</b><small>${time(o.at)} 完成</small></span>
            <span><b>${linkPair(o)}</b><small>${escapeText(o.place)} · ${elapsed(o.duration)}</small></span>
            <span class="evidence-stars">${revealed(o)?`${o.ratings[o.from]} / ${o.ratings[o.to]} ${icon('star',16)}`:'未公开'}</span>
            ${icon('right',16)}</a>`).join('')}
          <form class="review-box" data-key="${c.key}">
            <h3>人工复核与申诉</h3>
            <p>确认隔离：维持剔除。申诉通过：释放本组，恢复计分，并立即复算 ${ev.people.length} 位同学。理由和前后分数写入本机审计日志。</p>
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
  function verdict(decision) {
    const form=$('.review-box');
    const key=form.dataset.key;
    try {
      const res=Q.review(orders,decisions,{key,decision,reason:form.elements.reason.value,reviewer:form.elements.reviewer.value,at:Q.now()});
      decisions=res.decisions;
      flags=res.flags;
      log.push(res.entry);
      saveReview();
      state.reviewError='';
      render();
      const moved=res.entry.impact.filter(x=>x.before.score!==x.after.score);
      toast(Q.verdicts[decision]+'已记录'+(moved.length?'，'+moved.map(x=>`${people[x.p]} ${x.before.score}→${x.after.score}`).join('，'):'，分数无变化'));
    } catch (err) {
      state.reviewError=err.message;
      form.querySelector('.task-error').textContent=err.message;
    }
  }

  // 规则沙盒：只在副本上试算，不写入本地记录。
  function sandboxView() {
    const r=Q.simulate(orders,decisions,{type:state.scenario,person:state.actor});
    const diff=(a,b)=>{
      if (a==='待形成'||b==='待形成') return a===b?'0':'—';
      const d=Math.round((b-a)*10)/10;
      return (d>0?'+':'')+d.toFixed(1);
    };
    return `<div class="titlebar"><div><h1>规则沙盒试算</h1><p>现场注入一组模拟订单，对比隔离触发前后的分数。只在副本上计算，不写入本地记录。</p></div>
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

  // 数据导入、脱敏报告导出与本机审计日志。
  function dataView() {
    const rep=Q.report(orders,flags,log);
    const r=state.checked;
    const result=!r?'':r.ok?`<div class="import-result ok">${icon('check',18)}<b>${r.done?'已导入':'校验通过'} ${r.count} 行</b><span>${r.done?`生成 ${code(r.ids[0])} 至 ${code(r.ids.at(-1))}，已参与四条规则核查并复算信用。`:'点「确认导入」写入本地记录。'}</span></div>`:
      `<div class="import-result ${r.blocked?'blocked':'bad'}">${icon(r.blocked?'lock':'close',18)}<b>${r.blocked?'触及红线，整批拒收':'校验未通过，整批未导入'}</b>
        <ul>${r.errors.slice(0,12).map(e=>`<li><i>${escapeText(e.line)}</i>${escapeText(e.message)}</li>`).join('')}${r.errors.length>12?`<li>另有 ${r.errors.length-12} 条</li>`:''}</ul></div>`;
    const labels={review:'人工复核',import:'批量导入',reset:'复原演示'};
    return `<div class="titlebar"><div><h1>数据与审计</h1><p>导入模拟订单批次，导出脱敏聚合报告，查看本机复核审计日志。</p></div>
      <span class="audit-total">本机审计 <b>${log.length}</b> 条</span></div>
      <div class="data-grid">
      <section class="panel data-card">
        <div class="panel-h"><h2>${icon('upload',20)}导入模拟订单批次</h2><small>JSON / CSV · 整批校验</small></div>
        <div class="dialog-body">
          <div class="sample-row"><button class="text-btn" data-action="sample" data-kind="csv">载入示例 CSV</button>
            <button class="text-btn" data-action="sample" data-kind="json">载入示例 JSON</button>
            <button class="text-btn warn-text" data-action="sample" data-kind="redline">载入红线违规样例</button>
            <label class="text-btn file-btn">选择本地文件<input type="file" id="batch-file" accept=".csv,.json,text/csv,application/json"></label></div>
          <textarea id="batch" rows="9" spellcheck="false" aria-label="批次内容" placeholder="${escapeText(Q.fields.join(','))}">${escapeText(state.importText)}</textarea>
          <div class="dialog-actions"><select id="batch-format" aria-label="格式">${[['auto','自动识别'],['csv','CSV'],['json','JSON']].map(([k,v])=>`<option value="${k}" ${state.importFormat===k?'selected':''}>${v}</option>`).join('')}</select>
            <button class="btn outline" data-action="validate">校验</button>
            <button class="btn solid" data-action="import" ${r?.ok&&!r.done?'':'disabled'}>确认导入</button></div>
          ${result}
          <details class="spec"><summary>字段规范与红线</summary>
            <p><b>允许字段</b>　${Q.fields.join('、')}。必填 from、to、title、place、points、start、status；非进行中须填 end。</p>
            <p><b>同学</b>　只能是虚拟名册姓名或 V01–V26。<b>时间</b>　YYYY-MM-DD HH:mm（北京时间）。<b>互助分</b>　1–50 整数虚拟分。<b>星级</b>　仅已完成订单，1–5 整星，可只填一方（封存）。</p>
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
        <div class="panel-h"><h2>本机审计日志 <span>${log.length}</span></h2><small>${icon('lock',15)}仅存于本机浏览器，不导出、不上传</small></div>
        ${log.slice().reverse().map(e=>`<div class="log-line"><span class="badge ${e.type==='review'?(e.decision==='release'?'blue':'gray'):e.type==='import'?'green':'orange'}">${labels[e.type]}</span>
          <span class="log-time">${time(e.at)}</span>
          <span class="log-body">${e.type==='review'?`<b>${e.key} · ${Q.checks[e.rule][0]} · ${Q.statusText[e.from]} → ${Q.verdicts[e.decision]}</b>
            <small>${e.reviewer}：${escapeText(e.reason)}</small>
            <small>${e.impact.map(x=>`${people[x.p]} 履约 ${x.before.rate}→${x.after.rate}，信用 ${x.before.score}→${x.after.score}`).join('；')}</small>`:
            e.type==='import'?`<b>导入 ${e.kind.toUpperCase()} 批次 ${e.rows} 行</b><small>${code(e.ids[0])} 至 ${code(e.ids[1])}</small>`:
            `<b>复原为默认 260 笔模拟订单</b><small>新增任务、导入与复核决定已清除</small>`}</span></div>`).join('')||'<div class="empty">暂无审计记录。复核、导入与复原操作都会记在这里。</div>'}
      </section>`;
  }
  function download(name,text,type) {
    const url=URL.createObjectURL(new Blob([text],{type}));
    const a=document.createElement('a');
    a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function exportReport() {
    const rep=Q.report(orders,flags,log);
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
  function importBatch() {
    const r=Q.importBatch(orders,$('#batch').value,{format:$('#batch-format').value});
    if (!r.ok) { state.checked=r;render();return; }
    for (const entry of r.entries) { Q.apply(orders,entry);history.push(entry); }
    flags=Q.assess(orders,decisions);
    save();
    log.push({type:'import',at:Q.now(),kind:r.kind,rows:r.count,ids:[r.ids[0],r.ids.at(-1)]});
    saveReview();
    state.checked={...r,done:true};
    state.importText='';
    render();
    const hit=r.ids.filter(id=>flags.byId.has(id)).length;
    toast(`已导入 ${r.count} 行`+(hit?`，其中 ${hit} 笔命中规则已隔离待复核`:''));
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
    return `<div class="titlebar"><div><h1>公开规则</h1><p>青渡 · 同学互助信用规则</p></div><a class="btn outline" href="#credit">${icon('credit')}打开信用档案</a></div>
      <div class="rule-sheet panel">${sections.map(([id,name,rows])=>`<section>
      <h2>${icon(id,22)}${name}</h2>
      <dl>${rows.map(([title,txt])=>`<div><dt>${title}</dt><dd>${txt}</dd></div>`).join('')}</dl>
      </section>`).join('')}</div>`;
  }
  function openDialog(title,html) {
    popup.innerHTML=`<div class="panel-h"><h2 id="dialogTitle">${title}</h2><button aria-label="关闭" data-action="close">${icon('close',23)}</button></div>${html}`;
    popup.showModal();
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
  popup.addEventListener('submit',e=>{
    e.preventDefault();
    const {title,place,points,from,to}=Object.fromEntries(new FormData(e.target));
    const id=orders.length+1;
    try {
      record(['create',id,{title,place,points:+points,from:+from,to:+to,at:Q.now()}]);
    } catch (err) { $('.task-error').textContent=err.message; return; }
    popup.close();
    changePage('orders/'+id);
    toast(code(id)+' 已创建，完成后即可互评');
  });
  function endTask(action) {
    const o=selected();
    try { record([action,o.id,Q.now()]); }
    catch (err) { toast(err.message); return; }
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
        const result= !finished(o)?'未核查':hit?'命中，已隔离':freed?'命中，申诉释放':i!==1&&!revealed(o)?'待双方提交':'未命中';
        return `<div class="check-line"><h3>${title}<span class="badge ${hit?'warn':'gray'}">${result}</span></h3>
          <p>${txt}</p>${g>=0?`<a class="go" href="#audit/${i}/${g}">查看本组证据与复核 ${icon('arrow')}</a>`:''}</div>`;
      }).join('')}
      <a class="btn outline" href="#audit">查看全部异常复核 ${icon('right',16)}</a></div>`);
  }
  function reset(clearLog) {
    ({orders,history}=Q.restore([]));
    decisions=[];
    log=clearLog?[]:[...log,{type:'reset',at:Q.now()}];
    flags=Q.assess(orders,decisions);
    state=defaults();
    save();
    saveReview();
    popup.close();
    changePage('orders');
    toast('已复原全部 '+orders.length+' 笔模拟订单');
  }
  function refreshList() {
    state.draft=null;
    state.chosen=results()[state.page*size]?.id||0;
    $('#list').innerHTML=listContent();
    $('#detail').innerHTML=orderContent();
  }
  document.addEventListener('input',e=>{
    if (e.target.closest('.task-form')) $('.task-error').textContent='';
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
    if (a && a.hash===location.hash) {e.preventDefault();route();return;}
    const btn=e.target.closest('button[data-action]');
    if (!btn||btn.disabled) return;
    const n=Number(btn.dataset.n);
    switch (btn.dataset.action) {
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
        state.chosen=n;state.draft=null;state.drawer=false;
        render();window.scrollTo(0,0);break;
      case 'rate': chooseRating(Number(btn.dataset.p),n);break;
      case 'submit': submit(n);break;
      case 'zero': changePage('credit/25');break;
      case 'kind': state.kind=btn.dataset.kind;render();break;
      case 'rule': changePage('audit/'+n);break;
      case 'group': changePage('audit/'+state.rule+'/'+n);break;
      case 'inspect': inspect();break;
      case 'reset':
        openDialog('复原演示数据',`<div class="dialog-body"><p>清除新增或导入的 ${orders.length-initialCount} 笔订单、本地提交的 ${history.filter(e=>Number.isInteger(e[0])).length} 条评价和 ${decisions.length} 条复核决定，恢复初始的 ${initialCount} 笔模拟订单、信用分和异常记录。</p>
          <label class="check-opt"><input type="checkbox" id="clear-log"> 同时清空本机审计日志（默认保留并追加一条复原记录）</label>
          <div class="dialog-actions"><button class="btn outline" data-action="close">取消</button>
          <button class="btn solid" data-action="confirm">确认复原</button></div></div>`);break;
      case 'confirm': reset($('#clear-log')?.checked);break;
      case 'explain': explainDrawer();break;
      case 'close-drawer': $('#drawer').close();break;
      case 'verdict': verdict(btn.dataset.verdict);break;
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
  setupDemo();
  window.addEventListener('hashchange',route);
  $('#reset').innerHTML=icon('reset',16)+'一键复原';
  $('#footer').innerHTML=icon('lock',15)+'<span>'+policy.redline+policy.scope+'</span><small>插画由 AI 辅助绘制</small>';
  route();
})();
