'use strict';
const B='/saig26/', $=s=>document.querySelector(s), main=$('#main');
const BASE_TITLE='江城作品展 · SAIG 2026 武汉';
const desks={
 T01:['平安街区','M12 3 4 6v6c0 4 4 8 8 10 4-2 8-6 8-10V6ZM8 12l3 3 5-6'],
 T02:['校园互助','M7 18H5a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-6l-6 4ZM8 10v2m8-2v2'],
 T03:['小店生活','M3 10 5 4h14l2 6q-2 5-6 1-3 4-6 0-4 4-6-1Zm2 3v7h14v-7M10 20v-5h4v5'],
 T04:['文化创意','M12 2Q14 10 22 12 14 14 12 22 10 14 2 12 10 10 12 2ZM19 2v5m-2.5-2.5h5'],
 T05:['活动空间','M12 2 2 7l10 5 10-5ZM2 12l10 5 10-5M2 17l10 5 10-5'],
 T06:['社区服务','M3 21V10l6-5 6 5v11M9 21v-6m6-8 3-2 3 2v14M2 21h20']};
// 展签短标题与场景索引。开放状态、流程和题号随展览目录更新。
const SUITES={
 T01:{name:'江岸平安街区',type:'智巡',line:'用合成样例复核预警',title:'江岸平安街区 · 智巡指挥平台',workflow:['感知演练','告警复核','巡逻联动','值班日报']},
 T02:{name:'豚豚校园',type:'校园',line:'发起互助，用积分结算',title:'豚豚校园 · 校园互助',workflow:['需求匹配','隐私授权','协商积分','担保结算','双盲互评','互助日记']},
 T03:{name:'陶仙居',type:'餐饮',line:'扫码点单，按销量备料',title:'陶仙居 · 餐饮门店经营',workflow:['扫码点单','记账备料','评价回复','海报图文','老客复购']},
 T04:{name:'墨以文化',type:'老街',line:'听老街故事，设计文创',title:'墨以文化 · 汉口老街策展',workflow:['史料导览','文创设计','版权自查','活动核销']},
 T05:{name:'蜂鸟活动',type:'布场',line:'布场核价，印前仅限本机',title:'蜂鸟活动 · 活动工程',workflow:['活动布场','报价核对','施工打卡','本机印前']},
};
const T06=[
 {id:'30',title:'巷口市集',line:'把手艺和价格写成开店菜单'},
 {id:'31',title:'知序 · 企业诊断',line:'找出业务瓶颈，选择试点'},
 {id:'32',title:'巴公房子',line:'中英双语问答与前台服务'},
 {id:'33',title:'Mark印时间胶囊',line:'封存一封写给未来的信'},
 {id:'34',title:'暖屿咖啡',line:'按伙伴意愿和工时无障碍排班'}
];
const iconFor=id=>`<span class="product-icon logo-${id}" aria-hidden="true"></span>`;
const ICON={
 arrow:'M5 12h14m-6-6 6 6-6 6',
 launch:'M6 18 18 6M6 6h12v12',
 shield:'M12 3 4 6v6c0 4 4 8 8 10 4-2 8-6 8-10V6Zm-3 9 2 2 4-4',
 close:'M6 6l12 12M18 6 6 18',
 prev:'M15 5l-7 7 7 7',
 next:'M9 5l7 7-7 7',
 search:'M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M16 15l5 6'};
const svg=(path,size=24)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${path}"/></svg>`;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const isMod=e=>e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0;
const motion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
const parseRoute=()=>location.pathname.slice(B.length).replace(/\/+$/,'').split('/')[0]||'';
const ext=' target="_blank" rel="noopener" title="在新窗口打开"';
let route=parseRoute();
let scope=Object.hasOwn(desks,route)?route:'', list=[], seats=[], suites=[], onlyLive=false, query='';
let shotList=[], shotIdx=0;
let ticket=new URLSearchParams(location.hash.slice(1)).get('k');
if(ticket)history.replaceState(null,'',location.pathname+location.search);
const item=id=>list.find(o=>o.id===id);
async function api(key,body){
 const res=await fetch(B+key,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
 if(!res.ok)throw Error(res.status===429?'尝试次数过多，请两分钟后再试。':res.status===401?'评审链接已失效，仍可在线体验。':'暂时无法访问，请刷新重试。');
 return res.json();
}
/* ── 数据 ── */
const arr=(v,f)=>Array.isArray(v)&&v.length?v.map(String):f;
// 仅主站的公开体验按钮采用品牌地址。核对表见 品牌域名/products.mjs。
const productSites={
 pingan:{'T01':'','01':'/crowd','02':'/traffic','03':'/falls','04':'/conflict','05':'/gathering','06':'/objects','07':'/trace','08':'/parcels','09':'/search','10':'/alerts'},
 tuntun:{'T02':'','11':'/meals','12':'/privacy','13':'/escrow','14':'/credit','15':'/match','16':'/diary'},
 taoxianju:{'T03':'','17':'/order','18':'/finance','19':'/reviews','20':'/studio','21':'/crm'},
 moyi:{'T04':'','22':'/design','23':'/guide','24':'/events','25':'/copyright'},
 fengniao:{'T05':'','26':'/plan','27':'/quote','28':'/checkin'},
 xiangkou:{'30':''},
 zhixu:{'31':''},
 bagong:{'32':''},
 markin:{'33':''},
 nuanyu:{'34':''}
};
function productUrl(id){
 if(id==='29')return B+'29/';
 const origin=location.hostname;
 // 已授权的评审沿用原来的同站权限，备用站可独立运行。
 const authorized=list.some(o=>o.open&&(o.id===id||o.seat===id));
 if(!authorized&&(origin==='example.invalid'||origin==='www.example.invalid')){
  for(const [host,pages] of Object.entries(productSites)){
   if(Object.hasOwn(pages,id))return 'https://'+host+'.example.invalid'+pages[id]+'/';
  }
 }
 return B+(id.startsWith('T')?'suite/':'run/')+id+'/';
}
function mergeSuites(remote){
 const got=new Map((Array.isArray(remote)?remote:[]).filter(s=>s&&Object.hasOwn(SUITES,s.id)).map(s=>[s.id,s]));
 return Object.entries(SUITES).map(([id,f])=>{
  const r=got.get(id)||{};
  return {...f,id,
   workflow:arr(r.workflow,f.workflow).slice(0,8),syntheticOnly:id==='T01',
   live:r.live===true&&(id!=='T01'||r.syntheticOnly===true),url:productUrl(id)};
 });
}
const suiteOf=seat=>suites.find(s=>s.id===seat);
function suiteAction(s){
 if(s.live)return {href:s.url,label:'进入',ext:true};
 return {href:B+s.id+'/',label:'看单项',ext:false};
}
const flow=steps=>`<ol class="flow" aria-label="业务流程">${steps.map(t=>`<li>${esc(t)}</li>`).join('')}</ol>`;
function primary(s,cls='solid'){
 const a=suiteAction(s);
 return `<a class="${cls}" href="${a.href}" aria-label="${a.label}${s.name}${a.ext?'（新窗口）':''}"${a.ext?ext:` data-seat="${s.id}"`}>${a.label}${svg(a.ext?ICON.launch:ICON.arrow,18)}</a>`;
}
function syncChrome(detailTitle=''){
 document.title=detailTitle?`${detailTitle} · 江城作品展`:scope?`${desks[scope][0]} · 江城作品展`:BASE_TITLE;
}
async function load(){
 if(!document.querySelector('script[src*="/saig26/ai-chat.js"]') && window.self===window.top){
  import('/saig26/ai-chat-profiles.js?v=20261219i').then(()=>window.SAIG_CHAT_PROFILES.installGuide()).catch(()=>{});
 }
 const c=await api('catalog');
 if(!Array.isArray(c.items)||!c.items.length)throw new Error('暂时无法读取目录。');
 list=c.items.filter(x=>x&&/^(?:0[1-9]|[12]\d|3[0-4])$/.test(x.id)&&Object.hasOwn(desks,x.seat))
   .map(o=>({...o,live:o.live===true&&o.id!=='29'}));
 seats=Array.isArray(c.seats)?c.seats:[];
 suites=mergeSuites(c.suites);
 $('#exit').hidden=!list.some(x=>x.open);
 syncChrome();
}
function setScopeUrl(next){
 const target=next?B+next+'/':B;
 if(location.pathname+location.hash!==target)history.pushState(null,'',target);
 route=next;
 scope=next;
}
function resetFilters(){
 onlyLive=false;query='';
 const q=$('#q');if(q){q.value='';q.dispatchEvent(new Event('input'))}
}
function goScope(next,land){
 if(next!==scope)resetFilters();
 setScopeUrl(next);
 draw();
 if(land==='top')window.scrollTo(0,0);
 else if(land)document.getElementById(land)?.scrollIntoView({block:'start'});
}
function jump(id,search=false){
 if(!$('#cards')){location.href=B+'#'+(search?'search':id);return}
 if(scope){resetFilters();scope=route='';draw()}
 if(search)id='guide-slot';
 const target=B+'#'+(search?'search':id);
 if(location.pathname+location.hash!==target)history.pushState(null,'',target);
 document.getElementById(id)?.scrollIntoView({behavior:motion(),block:'start'});
 if(search){$('#q')?.focus({preventScroll:true});$('#q')?.select()}
}
function menu(open){
 $('#sections').classList.toggle('shown',open);
 $('#entry').setAttribute('aria-expanded',String(open));
}
$('#entry').addEventListener('click',()=>menu(!$('#sections').classList.contains('shown')));
document.addEventListener('click',e=>{if(!e.target.closest('#entry'))menu(false)});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&$('#sections').classList.contains('shown')){menu(false);$('#entry').focus()}
});
$('#exit').addEventListener('click',async()=>{
 try{await api('exit',{});location.replace(B)}
 catch{$('#exit').textContent='重试退出'}
});
/* ── 大图灯箱 ── */
const zoom=$('#zoom');
function showShot(idx){
 if(!shotList.length)return;
 shotIdx=(idx+shotList.length)%shotList.length;
 const cur=shotList[shotIdx];
 const img=zoom.querySelector('img');
 img.src=cur.src;
 img.alt=cur.alt;
 $('#zoom-cap').textContent=`画面 ${shotIdx+1} / ${shotList.length}`;
 $('#zoom-raw').setAttribute('href',cur.src);
 const multi=shotList.length>1;
 zoom.querySelector('.prev').hidden=!multi;
 zoom.querySelector('.next').hidden=!multi;
}
function openZoom(idx){
 showShot(idx);
 if(!zoom.open)zoom.showModal();
}
zoom.querySelector('.close').innerHTML=svg(ICON.close,20);
zoom.querySelector('.prev').innerHTML=svg(ICON.prev,22);
zoom.querySelector('.next').innerHTML=svg(ICON.next,22);
zoom.querySelector('.close').addEventListener('click',()=>zoom.close());
zoom.querySelector('.prev').addEventListener('click',()=>showShot(shotIdx-1));
zoom.querySelector('.next').addEventListener('click',()=>showShot(shotIdx+1));
zoom.addEventListener('click',e=>{if(e.target===zoom||e.target.classList.contains('zoom-stage'))zoom.close()});
document.addEventListener('keydown',e=>{
 if(zoom.open){
  if(e.key==='ArrowLeft'){e.preventDefault();showShot(shotIdx-1)}
  else if(e.key==='ArrowRight'){e.preventDefault();showShot(shotIdx+1)}
  return;
 }
 if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||'')){
  if(!e.target?.isContentEditable){e.preventDefault();jump('overview',true)}
 }
});
/* ── 全局点击委托 ── */
document.addEventListener('click',e=>{
 const t=e.target;
 if(!(t instanceof Element))return;
 const j=t.closest('a[data-jump]');
 if(j){if(isMod(e))return;e.preventDefault();jump(j.dataset.jump);return}
 const shot=t.closest('.shots a.shot');
 if(shot){if(isMod(e))return;e.preventDefault();openZoom(Number(shot.dataset.index));return}
 if(!$('#cards'))return;
 const st=t.closest('a[data-seat]');
 if(st){
  if(isMod(e))return;
  e.preventDefault();
  const s=st.dataset.seat;
  if(st.classList.contains('seat')&&scope===s)goScope('','overview');
  else goScope(s,'top');
  return;
 }
 if(t.closest('a[data-unscope]')){if(isMod(e))return;e.preventDefault();goScope('','top');return}
 if(t.closest('#all')){const was=scope;resetFilters();setScopeUrl('');draw();if(was)$('#overview').scrollIntoView({block:'start'});return}
 if(t.closest('#live')){onlyLive=!onlyLive;draw();return}
 if(t.closest('#clear')){setScopeUrl('');draw();$('#overview').scrollIntoView({block:'start'});return}
 if(t.closest('#clear-q')){query='';const q=$('#q');if(q){q.value='';q.dispatchEvent(new Event('input'));q.focus()}}
});
/* 展览首页和分区目录 */
const secHead=(no,title,meta)=>`<header class="sec-head"><span class="sec-no">${no}</span><h2>${title}</h2>${meta?`<span class="sec-meta">${meta}</span>`:''}</header>`;
function suiteCard(s){
 const count=list.filter(x=>x.seat===s.id).length;
 return `<article class="suite-card ${s.id}" data-suite="${s.id}" data-topic="${s.type}">
 <div class="sc-head">${iconFor(s.id)}</div>
 <div class="sc-title"><h3>${s.name}</h3><p>${s.line}</p></div>
 <div class="sc-act">${primary(s,'launch')}<span class="count">${count} 件作品</span></div>
 </article>`;
}
function flagCard(t){
 const o=item(t.id), live=!!o?.live;
 return `<article class="flagship-card f${t.id}">${iconFor(t.id)}
 <div class="fc-main"><span class="fc-idx">#${t.id}</span><h3>${t.title}</h3><p>${t.line}</p></div>
 <div class="fc-act"><a class="launch" href="${live?productUrl(t.id):B+t.id+'/'}"${live?ext:''} aria-label="${live?'进入':'查看'}${t.title}">${live?'进入':'详情'}${svg(live?ICON.launch:ICON.arrow,18)}</a>
 ${live?`<a class="link" href="${B}${t.id}/" aria-label="查看${t.title}详情">详情${svg(ICON.next,14)}</a>`:''}</div></article>`;
}
function landAtHash(){
 if(scope||!$('#cards'))return;
 const h=location.hash.slice(1),id=h==='search'?'guide-slot':h==='grids'?'overview':h;
 if(['suites','t06-flagships','overview','guide-slot'].includes(id))document.getElementById(id)?.scrollIntoView({block:'start'});
 if(h==='search')$('#q')?.focus({preventScroll:true});
}
function finder(detail=false){
 const placeholder=detail?'想了解这件作品的哪一步？':'找作品，或问我怎么逛';
 return `<div id="guide-slot" role="search" aria-label="作品导览">
 <input id="q" type="search" enterkeyhint="send" maxlength="240" placeholder="${placeholder}" aria-label="${placeholder}" autocomplete="off" value="${esc(query)}">
 <div id="matches" aria-live="polite" hidden></div></div>`;
}
function hints(items){
 const box=$('#matches');
 if(!box)return;
 const key=query.trim().toLowerCase().replace(/^#/,'');
 if(!key){box.hidden=true;box.replaceChildren();return}
 const groups=suites.filter(s=>s.live&&(!scope||scope===s.id)&&[s.name,s.type,s.title,s.id,...s.workflow].some(v=>v.toLowerCase().includes(key)));
 const options=[
  ...groups.slice(0,2).map(s=>`<a href="${s.url}"${ext}>${s.name}${svg(ICON.launch,16)}</a>`),
  ...items.slice(0,groups.length?2:4).map(o=>`<a href="${B}${o.id}/">#${o.id} ${esc(o.name)}${svg(ICON.next,15)}</a>`)
 ];
 if(items.length>4)options.push(`<a href="${B}#overview" data-jump="overview">全部 ${items.length} 件 ${svg(ICON.arrow,16)}</a>`);
 box.innerHTML=options.join('');
 box.hidden=!options.length;
}
function home(){
 shotList=[];
 main.innerHTML=`<section class="hero" aria-labelledby="exhibit">
 <div class="art" aria-hidden="true"></div><div class="intro">
 <div class="kicker"><i></i>数命 SPU 国际 AI 大赛</div>
 <h1 id="exhibit">江城作品展</h1>
 <p class="venue">武汉 · 平和打包厂　12 月 18 — 19 日</p>
 <a class="hero-link" href="${B}#overview" data-jump="overview">浏览全部 ${list.length} 件作品${svg(ICON.arrow,18)}</a>
 </div><span class="aigc">AI 辅助生成</span></section>
 ${finder()}
 <section id="suites" class="sec">${secHead('01','五大主题',`<a href="${B}#overview" data-jump="overview">按题查找${svg(ICON.arrow,17)}</a>`)}
 <div class="suites-grid">${suites.map(suiteCard).join('')}</div></section>
 <section id="t06-flagships" class="sec">${secHead('02','社区作品',`<a href="${B}T06/" data-seat="T06">${list.filter(x=>x.seat==='T06').length} 件作品${svg(ICON.arrow,17)}</a>`)}
 <div class="t06-grid">${T06.filter(t=>item(t.id)?.seat==='T06').map(flagCard).join('')}</div></section>
 <section id="overview" class="sec overview"><div id="overview-head"></div>
 <section id="grids" class="grids" aria-label="六大展区">${Object.entries(desks).map(([k,[t,path]])=>{
  return `<a class="seat ${k}" data-seat="${k}" href="${B}${k}/">${svg(path,19)}<strong>${t}</strong></a>`;
 }).join('')}</section>
 <div id="banner"></div>
 <section class="toolbar" aria-label="筛选作品"><div><button id="all" type="button">全部作品</button><button id="live" type="button">可在线体验</button></div>
 </section>
 <div id="selection" role="status"></div><section id="cards" aria-label="作品目录"></section></section>`;
 const q=$('#q');
 q.addEventListener('input',e=>{query=e.target.value;draw()});
 q.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&query){e.preventDefault();e.target.value='';q.dispatchEvent(new Event('input'))}
  if(e.key==='Enter'&&!e.isComposing&&!q.closest('.saig-field')){e.preventDefault();$('#cards').scrollIntoView({block:'start'})}
 });
 q.addEventListener('saig:find',e=>{
  const term=query.trim().normalize('NFKC').replace(/^#/,'');
  const matches=$('#cards').querySelectorAll('a');
  if(matches.length===1&&(/^\d{1,2}$/.test(term)||term===item(matches[0].dataset.id)?.name)){
   e.preventDefault();matches[0].click();return;
  }
  $('#matches').hidden=true;
 });
 draw();
 landAtHash();
}
function overviewHead(){
 if(!scope)return secHead('03','作品索引',`${list.length} 件作品`);
 const n=list.filter(x=>x.seat===scope).length;
 return `<header class="sec-head hall"><span class="sec-no">${scope}</span><h1>${desks[scope][0]}</h1><span class="sec-meta">${n} 件作品</span><a class="link" href="${B}" data-unscope>← 全部展区</a></header>`;
}
function banner(){
 if(!scope)return '';
 if(scope==='T06')return '';
 const s=suiteOf(scope);
 if(!s)return '';
 const comp=s.id==='T01'?'仅使用合成样例，不接收图片。预警由值班人员复核。':s.id==='T05'?'印前文件仅在现场电脑上处理，设计稿留在本机。':'';
 return `<section class="suite-banner ${s.id}">${iconFor(s.id)}<div class="sb-main">
 <h2>${s.title}</h2>${flow(s.workflow)}${comp?`<p class="comp">${svg(ICON.shield,16)}${comp}</p>`:''}</div>
 <div class="sb-side">${s.live?primary(s):'暂未开放'}</div></section>`;
}
function draw(){
 main.classList.toggle('scoped',!!scope);
 const slot=$('#guide-slot');
 if(slot&&scope&&!$('#overview').contains(slot))$('#overview .toolbar').before(slot);
 else if(slot&&!scope&&$('#overview').contains(slot))$('#suites').before(slot);
 const q=query.trim().normalize('NFKC').toLowerCase().replace(/^#/,'');
 const match=o=>{
  if(!q)return true;
  if(/^\d{1,2}$/.test(q))return o.id===q.padStart(2,'0');
  const s=suiteOf(o.seat), f=T06.find(t=>t.id===o.id);
  const aliases=[o.id,o.name,o.seat,desks[o.seat][0],s?.name,s?.type,s?.line,s?.title,f?.title,f?.line,o.ai].join(' ').toLowerCase();
  return q.split(/\s+/).every(term=>aliases.includes(term));
 };
 const items=list.filter(x=>(!scope||x.seat===scope)&&(!onlyLive||x.live)&&match(x));
 hints(items);
 for(const b of document.querySelectorAll('.seat')){
  if(scope===b.dataset.seat)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 for(const [id,on] of [['all',!onlyLive&&!scope],['live',onlyLive]]){
  const button=$('#'+id);
  button.classList.toggle('on',on);
  button.setAttribute('aria-pressed',String(on));
 }
 syncChrome();
 const bn=$('#banner');
 if(bn.dataset.scope!==scope){
  $('#overview-head').innerHTML=overviewHead();
  bn.innerHTML=banner();bn.dataset.scope=scope;
 }
 const chips=[];
 if(scope)chips.push(`<button id="clear" type="button" aria-label="取消展区筛选">${desks[scope][0]}${svg(ICON.close,14)}</button>`);
 if(q)chips.push(`<button id="clear-q" type="button" aria-label="清空搜索"><span>“${esc(query.trim())}”</span>${svg(ICON.close,14)}</button>`);
 const info=(scope||q||onlyLive)?`${items.length} 件作品${seats.includes(scope)?' · 评审已启用':''}`:'';
 $('#selection').innerHTML=chips.join('')+(info?`<span>${info}</span>`:'');
 $('#cards').innerHTML=items.map(o=>`<a class="item ${o.seat}" data-id="${o.id}" href="${B}${o.id}/">
 <span class="idx">#${o.id}</span><h3>${esc(o.name)}</h3><span class="state">${o.id==='29'?'仅本机':!o.live?'暂未开放':o.seat==='T01'?'合成样例':desks[o.seat][0]}</span>${svg(ICON.next,16)}</a>`).join('')||'<p class="notice">没有匹配的作品。可更换关键词或清除筛选。</p>';
}
/* ── 详情页 ── */
function suiteCallout(s){
 const a=suiteAction(s);
 return `<a class="suite-callout ${s.id}" href="${a.href}"${a.ext?ext:''}>${iconFor(s.id)}<span class="txt"><small>${s.live?'主题应用':'所属展区'}</small><strong>${s.title}</strong></span>${svg(a.ext?ICON.launch:ICON.arrow,19)}</a>`;
}
async function detail(o){
 scope=o.seat;
 main.classList.remove('scoped');
 shotList=[];
 const idx=list.findIndex(x=>x.id===o.id);
 const prev=idx>0?list[idx-1]:null;
 const next=idx>=0&&idx<list.length-1?list[idx+1]:null;
 const pager=(prev||next)?`<nav class="pager" aria-label="相邻作品">${prev?`<a class="pager-link prev" href="${B}${prev.id}/"><small>← 上一题</small><strong>#${prev.id} ${esc(prev.name)}</strong></a>`:'<span></span>'}${next?`<a class="pager-link next" href="${B}${next.id}/"><small>下一题 →</small><strong>#${next.id} ${esc(next.name)}</strong></a>`:'<span></span>'}</nav>`:'';
 const back=`<a class="back" href="${B}${scope+'/'}">← 返回作品展</a>`;
 const head=`<div class="kicker">${iconFor(scope==='T06'?o.id:scope)}<a class="crumb" href="${B}${scope+'/'}">${scope}　/　${desks[scope][0]}</a>　 ·　 #${o.id}</div>`;
 const s=suiteOf(o.seat), callout=s?suiteCallout(s):'';
 if(o.id==='29'){
  syncChrome('印刷文件');
  main.innerHTML=back+`<section class="info T05">${head}<h1>印刷文件</h1><p class="local-only">${svg(ICON.shield,20)}仅限本机使用</p><p class="muted">在现场电脑上检查尺寸、出血和裁切线，导出印刷文件。设计稿只留在本机。</p></section>`+pager;
  return;
 }
 if(!o.live){
  syncChrome(`#${o.id} ${o.name}`);
  main.innerHTML=back+`<section class="empty ${o.seat}">${head}<h1>${esc(o.name)}</h1><p>${scope==='T01'?'模拟体验正在准备中。':'此题尚无可运行的线上版本。'}</p>${callout}</section>`+pager;
  return;
 }
 const x=await api('project/'+o.id), f=B+'file/'+o.id+'/', r=productUrl(o.id);
 if(scope==='T01'&&x.syntheticOnly!==true)throw Error('仅开放合成演练。');
 syncChrome(`#${o.id} ${x.title}`);
 const link=(href,t,cls='')=>`<a class="cta ${cls}" href="${href}"${ext}>${t}</a>`;
 shotList=Array.from({length:x.syntheticOnly?0:x.shots||0},(_,i)=>({src:f+i,alt:`${o.name} · 画面 ${i+1}`}));
 const needs=Array.isArray(x.needs)?x.needs:[], rubric=Array.isArray(x.rubric)?x.rubric:[];
 main.innerHTML=back+`<section class="info ${o.seat}">${head}<h1>${esc(x.title)}</h1><div class="actions">
 ${link(r,o.seat==='T01'?'体验合成演练 ↗':'立即体验 ↗','solid')}${x.auto?link(r+'?autodemo=1&speed=1','自动演示 ▷'):''}${x.syntheticOnly||x.pdf===false?'':link(f+'pdf','一页说明 ↗')}</div>
 ${callout}
 <p class="muted">${x.syntheticOnly?'仅使用合成样例，不接收图片。所有提示都由人复核。':'请使用示例数据，勿填写个人资料。'}</p></section>
 ${finder(true)}
 <section class="details"><article><h2>体验要点</h2>${needs.map((t,i)=>`<p><b>${String(i+1).padStart(2,'0')}</b>${esc(t)}</p>`).join('')}</article>
 <article><h2>验收清单</h2>${rubric.map(([t,n])=>`<p>${esc(t)}<strong>${esc(n)} 分</strong></p>`).join('')}</article></section>
 ${shotList.length?`<h2 class="shots-head">关键画面</h2><section class="shots">${shotList.map((sh,i)=>`<a class="shot" href="${sh.src}"${ext} data-index="${i}"><img loading="lazy" src="${sh.src}" alt="${esc(sh.alt)}"></a>`).join('')}</section>`:''}`+pager;
}
async function renderRoute(){
 route=parseRoute();
 const it=item(route);
 if(it){query='';await detail(it);return}
 scope=Object.hasOwn(desks,route)?route:'';
 if($('#cards'))draw();else home();
}
window.addEventListener('popstate',()=>{
 const before=scope;
 renderRoute().then(()=>{if(scope!==before){resetFilters();if($('#cards'))draw()}landAtHash()}).catch(showError);
});
function showError(){
 main.innerHTML='<p class="notice" role="alert">暂时无法打开。<a href="/saig26/">返回作品展 →</a></p>';
}

(async()=>{
 let error='';
 if(ticket){try{await api('auth',{scope:route,value:ticket})}catch(e){error=e.message}ticket=null}
 await load();
 await renderRoute();
 if(error){let msg=document.createElement('p');msg.className='muted';msg.textContent=error;main.prepend(msg)}
})().catch(showError);
