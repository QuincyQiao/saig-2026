import {operate,revision,advanceAutomatic,seed,verdicts,diaryStatus,diaryText,recordFromDiary,recordFromLog,judgeRecord,negotiate} from './engine.mjs'
import {markedPNG} from './png.mjs'
import {awaitingAuto,people,styles,tasks,notice,ai,stamp,limits,friends,owner,term,when,status,defaults,markdown,exportJSON,delivered,change,modes,peerDiaryView,entries,signature,voice,credit,declaration} from './model.mjs'
import {portrait,item,sticker,label,card} from './art.mjs'

const $=s=>document.querySelector(s)
// 共享向导只接收固定主题，日记、账目和本人确认留在业务页面。
function protectGuide() {
  const guide=window.SAIG_CHAT_PROFILES;
  if(guide){
    const greeting='我能帮你整理协商经过。自动约定和本人确认会分别记录，实际结果以双方核对为准。'
    if(guide.PROFILES?.['16'])guide.PROFILES['16'].greeting=greeting
    const prompt=document.querySelector('#saig-ai-hub .saig-ai-welcome-desc')
    if(prompt)prompt.textContent=greeting
    guide.readSafePageContext=()=>({title:'豚豚日记',activeTab:'使用帮助',summary:'仅介绍日记整理与事实核对。',urlPath:''});
    guide.executeSafeAction=async()=>({ok:false,message:'请回到豚豚日记页面，由本人操作。'});
  }
  document.querySelectorAll('#saig-ai-hub option').forEach(el=>{if(el.textContent.trim()==='English')el.textContent='英语';});
}
if(typeof document!=='undefined'&&typeof window!=='undefined'&&document.addEventListener){
  if(window.SAIG_CHAT_PROFILES)protectGuide();
  document.addEventListener('DOMContentLoaded',protectGuide,{once:true});
  window.addEventListener('load',protectGuide,{once:true});
}

const relay=window.SAIGRelay
let seat,linked=[],shareDiary
const joined=()=>!!seat?.target
const busy=role=>!offline&&linked.includes(role)
const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const modal=$('dialog'),alertBox=$('[role=alert]')
let diaries=[],profile,current,story=false,peerStory=false,alertTimer
let sse=null,sseLive=false,liveNoticeId=null

const params=new URLSearchParams(location.search)
function initialView(){
 const r=params.get('role'),v=params.get('view')
 if(r==='peer'||r==='owner')return r
 if(v==='dual'||v==='owner'||v==='peer')return v
 return 'owner'
}
let viewMode=initialView()
const actorRole=()=>viewMode==='peer'?'peer':'owner'

// 统一线性图标：stroke 1.65 · round 线帽，不用 emoji。
const paths={
 swap:'M3 8h17l-4 -4M21 16H4l4 4',
 plus:'M12 5v14M5 12h14',
 book:'M12 6Q7 3 2 5v14q5 -2 10 1 5 -3 10 -1V5Q17 3 12 6v14',
 arrow:'M9 6l6 6 -6 6',
 down:'M6 9l6 6 6 -6',
 share:'M12 15V3m-4 4 4 -4 4 4M5 11v8q0 2 2 2h10q2 0 2 -2v-8',
 calendar:'M4 5h16q1 0 1 1v14q0 1 -1 1H4q-1 0 -1 -1V6q0 -1 1 -1M3 10h18M8 3v4m8 -4v4',
 chat:'M21 12a8.5 7.5 0 0 1 -12.6 6.6L4 20l1.3 -3.8A8.5 7.5 0 1 1 21 12',
 clock:'M21 12a9 9 0 1 1 -18 0 9 9 0 1 1 18 0M12 7v5l3.5 2',
 check:'M5 12.5l4.5 4.5L19 7.5',
 plane:'M3 10L22 2l-7 20 -4 -8 -8 -4M11 14L22 2',
 list:'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
 pen:'M4 20l1 -4.5L16.5 4q2 -1.5 3.5 0t0 3.5L8.5 19ZM14.5 6l3.5 3.5',
 heart:'M12 20C7 16.5 3 13.5 3 9Q3.5 4 8 4.5Q10.5 5 12 7.5Q13.5 5 16 4.5Q20.5 4 21 9C21 13.5 17 16.5 12 20Z',
 close:'M6 6l12 12M18 6L6 18',
 download:'M12 4v11m-5 -5 5 5 5 -5M5 20h14',
 coin:'M21 12a9 9 0 1 1 -18 0 9 9 0 1 1 18 0M9.5 9.5h5m-5 5h5M12 7v10',
 spark:'M12 3.5q.9 7.6 8.5 8.5q-7.6 .9 -8.5 8.5q-.9 -7.6 -8.5 -8.5q7.6 -.9 8.5 -8.5Z',
 alert:'M12 4.5L2.8 19.5h18.4ZM12 10v4.2M12 17h.01',
 turn:'M3 17h6q3 0 3 -3v-4q0 -3 3 -3h6M18 4l3 3 -3 3',
 stop:'M7 7l10 10M17 7L7 17',
 dot:'M12 10a2 2 0 1 1 0 4 2 2 0 1 1 0 -4',
 qr:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM16 16h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z',
 filter:'M4 6h16M7 12h10M10 18h4',
 copy:'M9 9h10v11H9zM5 15V4h10',
 image:'M4 5h16v14H4zM4 16l5 -5 4 4 2 -2 5 5M15.5 9h.01',
 shield:'M12 3l7.5 3v5.5c0 4.6 -3.2 8 -7.5 9.5 -4.3 -1.5 -7.5 -4.9 -7.5 -9.5V6zM8.8 12l2.3 2.3 4.2 -4.4',
 user:'M12 12a4 4 0 1 0 0 -8 4 4 0 0 0 0 8M5 20q1 -5 7 -5t7 5',
 users:'M9 11a3.5 3.5 0 1 0 0 -7 3.5 3.5 0 0 0 0 7M3 20q.8 -5 6 -5t6 5M16 4.3a3.5 3.5 0 0 1 0 6.4M17.5 15q3 .8 3.5 5',
 split:'M4 5h16v14H4zM12 5v14',
 refresh:'M20 12a8 8 0 1 1 -2.4 -5.7M20 4.5v5h-5',
 bell:'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4',
 server:'M5 5h14v5H5zM5 14h14v5H5zM8.5 7.5h.01M8.5 16.5h.01',
 laptop:'M5 6h14v9H5zM3 18.5h18'
}
const icon=(id,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" fill="none"><path d="${paths[id]}"/></svg>`
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
function warn(msg){
 const el=alertBox
 if(modal.open)modal.append(el);else document.body.append(el)
 el.textContent=msg;el.hidden=false
 el.classList.remove('show');void el.offsetWidth;el.classList.add('show')
 clearTimeout(alertTimer);alertTimer=setTimeout(()=>el.hidden=true,4000)
}
const scope='tuntun16:'+new URL('.',location.href).pathname
let tune=defaults,offline=false,filter='',date='',stateFilter='all',previewURL,sharePerspective='owner'
let personaSwap=false
const composed={},composing={}
// Reapply validated events instead of trusting saved HTML or derived text.
function local(path,body,method,version,role='owner'){
 if(role==='peer'&&method!=='GET'){
  if(path==='profile'||path==='reset'||path==='diaries'||path.endsWith('/decision')||/^diaries\/[a-z0-9-]+$/.test(path)){
   throw Error('互助伙伴端不可代发单人操作')
  }
 }
 const log=JSON.parse(localStorage.getItem(scope)||'[]')
 const store={state:seed(),save(){}}
 function run({op,target,input,at,id}){
  if(!/^[a-z0-9-]{1,50}$/.test(id)||typeof id!=='string'||!Number.isSafeInteger(at))throw Error('离线记录损坏')
  if(op==='AUTO')return advanceAutomatic(store,at)
  return operate(store,op,target,input,at,()=>id)
 }
 for(const entry of log)run(entry)
 const deadline={op:'AUTO',at:Date.now(),id:'expiry'}
 if(run(deadline).length){
  log.push(deadline)
  localStorage.setItem(scope,JSON.stringify(log))
 }
 if(version&&store.state.diaries.find(d=>d.id===path.split('/')[1])?.start!==version)
  throw Error('方案已更新，请刷新后重新核对')
 if(method==='GET')return operate(store,method,path)
 const record={op:method,target:path,input:body,at:Date.now(),id:randomKey()}
 const result=run(record)
 localStorage.setItem(scope,JSON.stringify(path==='reset'?[]:[...log,record]))
 return result
}
async function api(path,body,method=body?'POST':'GET',roleOverride=null){
 const role=roleOverride||actorRole()
 const version=method!=='GET'&&path.startsWith('diaries/')&&path!=='diaries/compose'?current.start:null
 if(offline)return local(path.endsWith('/result')?path.slice(0,-6)+'submission':path,body,method,version,role)
 const fetch=relay.request
 const headers={'Content-Type':'application/json','X-Actor-Role':role}
 if(version)headers['X-Diary-Version']=revision(current)
 if(path==='diaries'&&method==='POST')headers['X-Idempotency-Key']=$('#customForm')?.dataset.sendKey||randomKey()
 if(version)headers['If-Match']='"'+version+'"'
 let res
 try{
  res=await fetch('./api/'+path,{method,headers,body:JSON.stringify(body),signal:AbortSignal.timeout(path==='diaries/compose'?20000:8000)})
 }catch{
  throw Error('连接中断，请刷新核对日记，避免重复提交。')
 }
 const data=await res.json()
 if(!res.ok)throw Error(data.error)
 return data
}

// ───── 通用片段 ─────
const options=(all,selected)=>Object.entries(all).map(([k,v])=>`<option value="${k}" ${k===selected?'selected':''}>${v}</option>`).join('')
const stateOf=d=>!d.decision?'pending':!d.decision.yes?'declined':!d.result?'agreed':d.result.ok?'delivered':'failed'
const shortStatus=d=>awaitingAuto(d)?'即将约好':d.delegation?.expired&&!d.decision?'已过期':d.result?.agreed===false?'有异议':d.submission&&!d.result?'待本人核对':({pending:'待确认',agreed:'待回报',declined:'暂不约',delivered:delivered(d.task),failed:'未完成'})[stateOf(d)]
const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'
const traits={sun:[3,1,'提前 10 分','按预算'],care:[2,2,'提前 5 分','预算 −2'],save:[1,3,'准点到','预算 −4']}
const meter=(n,text)=>`<dd><span class="dots" aria-label="${n}/3">${[1,2,3].map(i=>`<i${i<=n?' class="on"':''}></i>`).join('')}</span><span class="num">${text}</span></dd>`
const tile=id=>`<span class="task-tile" style="--tint:${tasks[id].color}">${item(id)}</span>`
const turnedAt=d=>d.rounds[0].offer.at!==d.chosen.at||d.rounds[0].offer.cost!==d.chosen.cost
const statusFilters=[['all','全部'],['pending','未约定'],['agreed','进行中'],['delivered','已完成']]
const tones={cool:'克制',neutral:'自然',warm:'暖心'},details={brief:'简洁',full:'详细'}

// ───── 顶栏：视图分段 + 连接胶囊 ─────
function renderRoleBar(){
 const peerName=current?friends[current.peer]:'伙伴'
 $('#actorBadge').textContent=viewMode==='peer'?peerName:viewMode==='dual'?owner+' × '+peerName:owner
 $('#actorSub').textContent=viewMode==='peer'?'互助伙伴 · 虚拟同学':viewMode==='dual'?'双端同屏 · 虚拟同学':'发单人 · 虚拟同学'
 const seg=(mode,role,name,ic,extra='')=>`<button type="button" class="${extra}" data-role-mode="${mode}" aria-pressed="${viewMode===mode}">${icon(ic,16)}<span><span class="seg-role">${role}</span>${name}</span></button>`
 $('#roleBar').innerHTML=`<div class="role-pills">
  ${seg('owner','','我的日记','user')}
  ${seg('peer','','伙伴日记','users')}
  ${seg('dual','','双端详情','split','saig-dual-only')}
  <button type="button" id="qrBtn" class="saig-qr-btn" data-do="qr">${icon('qr',16)}<span><span class="seg-role">真机</span>扫码</span></button>
 </div>`
 $('#roleBar').hidden=joined()
 $('#qrBtn').hidden=offline||joined()
 $('#storage').disabled=joined()||Boolean(linked.length)
 if(!joined()&&linked.length)$('#roleBar .role-pills').insertAdjacentHTML('beforeend','<button type="button" data-end-link="1">结束接力</button>')
 const live=offline?'local':String(sseLive)
 const storage=$('#storage')
 storage.innerHTML=`<i class="live-dot" data-live="${live}" aria-hidden="true"></i><span class="conn-main">${offline?'离线本':joined()?'已接力':'共用日记'}</span><small class="conn-sub">${offline?'仅本机':sseLive?'实时同步':'连接中'}</small>${joined()||linked.length?'':icon('swap',14)}`
 storage.setAttribute('aria-label',(offline?'本机离线本':'服务端空间 · '+(sseLive?'实时同步中':'正在连接'))+'，点击切换日记空间')
 const add=$('#new')
 add.setAttribute('aria-label','记新互助')
 add.innerHTML=`${icon('plus',16)}<span>记新互助</span>`
 add.hidden=viewMode==='peer'||joined()||Boolean(linked.length)
 document.body.dataset.paired=joined()?'phone':linked.length?'desktop':'none'
 document.body.dataset.view=viewMode
}

// ───── 日记目录：状态筛选 + 水平手账索引 ─────
function renderList(){
 const base=diaries.filter(d=>(!filter||d.persona===filter)&&(!date||stamp(d.start).date===date))
 const count=k=>k==='all'?base.length:base.filter(d=>stateOf(d)===k).length
 const shown=base.filter(d=>stateFilter==='all'||stateOf(d)===stateFilter)
 current=shown.find(d=>d.id===current?.id)||shown[0]
 const open=$('.more-filter')?.open
 $('#list').innerHTML=`<div class="strip-head">
  <h2>${icon('book',18)}日记目录<span class="count num">${shown.length}</span></h2>
  <div class="seg status-seg" role="group" aria-label="按状态筛选">${statusFilters.map(([k,l])=>`<button type="button" data-status="${k}" aria-pressed="${stateFilter===k}">${k==='all'?'':`<i class="sdot" data-state="${k}"></i>`}<span>${l}</span><span class="n num">${count(k)}</span></button>`).join('')}</div>
  <details class="more-filter${filter||date?' is-on':''}"${open?' open':''}><summary aria-label="按性格与日期筛选">${icon('filter',16)}<span>筛选</span></summary>
   <div class="pop"><label>豚豚性格<select aria-label="按性格筛选" id="person">${options({'':'全部性格',...people},filter)}</select></label>
   <label>发起日期<input id="date" type="date" aria-label="按发起日期筛选" value="${date}"></label></div></details>
 </div>
 <nav class="strip" aria-label="互助日记">${shown.map(d=>{const s=stateOf(d),t=stamp(d.start)
  return `<button type="button" class="chip" data-id="${d.id}" aria-current="${current?.id===d.id}">${tile(d.task)}
  <span class="chip-main"><b>${d.id.startsWith('sample-')?'示例 · ':''}${tasks[d.task].title}</b><small class="num">${t.day} ${t.hm} · ${owner}×${friends[d.peer]}</small></span>
  <span class="chip-meta"><span class="chip-state" data-state="${s}"><i class="sdot" data-state="${s}"></i>${shortStatus(d)}</span><span class="pts num">${d.chosen.cost}<small>积分</small></span></span></button>`}).join('')||'<p class="strip-empty">这个分类下还没有日记</p>'}</nav>`
}

// ───── 性格控制台：立绘分段 + 温度微调 + 口吻预览 ─────
function voicePreview(){
 try{
  const base=current??{task:'meal',peer:'care',minutes:30,budget:18,start:Date.now()}
  const peer=base.peer===profile?Object.keys(friends).find(k=>k!==profile):base.peer
  const d=negotiate('preview',profile,{task:base.task,peer,minutes:base.minutes,budget:base.budget},base.start,tune)
  return {chat:d.rounds[0].messages[0].text,open:entries(d)[0].story,sign:signature(d)}
 }catch{return null}
}
const tuneSeg=(key,all)=>Object.entries(all).map(([k,v])=>`<button type="button" data-tune="${key}" data-val="${k}" aria-pressed="${tune[key]===k}">${v}</button>`).join('')
let showPersona=false
function renderHero(){
 $('#hero').hidden=joined()||Boolean(linked.length)
 if($('#hero').hidden)return
 const expanded=Boolean($('.persona-detail')?.open)
 const [time,save,a,b]=traits[profile],v=voicePreview(),phrase=voice(profile,{...tune,catchphrase:true}).catch.replace(/[，,]$/,'')
 $('#hero').innerHTML=`<button type="button" class="my-voice" aria-controls="personaOptions" aria-expanded="${showPersona}">
 <img src="./img/tuntun-mascot-3d.webp" width="36" height="36" alt=""><b>${people[profile]}</b><span>性格与口吻 ${icon('down',14)}</span></button>
 <div id="personaOptions"><div class="pc-head"><h2>我的豚豚</h2><button type="button" id="switch" class="text-btn">${icon('book',15)}性格图鉴</button></div>
 <div class="persona-seg" role="radiogroup" aria-label="选择豚豚性格">${Object.keys(people).map(k=>`<button type="button" role="radio" data-pick="${k}" aria-checked="${k===profile}" style="--accent:${styles[k].color}">
  <span class="thumb">${portrait(k)}</span><span class="ps-text"><b>${people[k]}</b><small>${modes[k]}</small></span></button>`).join('')}</div>
 <details class="persona-detail" ${expanded?'open':''}>
 <summary><img src="./img/tuntun-mascot-3d.webp" alt=""><b>${styles[profile].tag}</b><span>调整口吻 ${icon('down',14)}</span></summary>
 <div class="pc-stage${personaSwap?' swap':''}" style="--accent:${styles[profile].color}">
  <figure class="pc-portrait"><img class="tuntun-real" src="./img/tuntun-mascot-3d.webp" alt="豚豚虚拟摆件"></figure>
  <div class="pc-info">
   <p class="pc-tag">${styles[profile].tag}</p>
   <dl class="traits"><div><dt>抢时间</dt>${meter(time,a)}</div><div><dt>省积分</dt>${meter(save,b)}</div></dl>
   <div class="tune">
    <div class="tune-row"><span class="tune-k">语气</span><div class="seg sm" role="group" aria-label="语气温度">${tuneSeg('warmth',tones)}</div></div>
    <div class="tune-row"><span class="tune-k">详略</span><div class="seg sm" role="group" aria-label="详略程度">${tuneSeg('detail',details)}</div></div>
    <div class="tune-row"><span class="tune-k">口头禅</span><button type="button" class="switch" role="switch" data-tune="catchphrase" aria-checked="${tune.catchphrase}" aria-label="口头禅"><i></i></button><em class="catch">「${phrase}」</em></div>
   </div>
  </div>
 </div>
 ${v?`<div class="voice${personaSwap?' swap':''}"><span class="voice-tag">${icon('chat',14)}口吻预览</span>
  <p class="voice-bubble">${v.chat}</p><p class="voice-open">${v.open}</p><p class="voice-sign">${v.sign}</p>
  <small>对新互助生效 · 历史日记保留当时口吻</small></div>`:''}</details></div>`
 personaSwap=false
}

// ───── 发单人日记纸页 ─────
function stepper(d){
 const s=stateOf(d)
 const steps=[
  ['发起','done',when(d,d.start)],
  ['豚豚商定','done',when(d,d.rounds[2].messages[1].at)],
  [s==='declined'?'暂不互助':awaitingAuto(d)||d.decision?.by==='mandate'?'自动约定':'本人确认',!d.decision?'now':d.decision.yes?'done':'stop',d.decision?when(d,d.decision.at):awaitingAuto(d)?'可撤销':'待确认'],
  [s==='failed'?status(d):s==='delivered'?delivered(d.task):'核对结果',s==='delivered'?'done':s==='failed'?'stop':s==='agreed'?'now':'off',d.result?when(d,d.result.at):s==='declined'?'—':d.submission?'待本人':'待回报']
 ]
 return `<ol class="stepper" aria-label="互助进度">${steps.map(([n,st,at])=>`<li data-step="${st}"><span class="step-dot">${icon(st==='done'?'check':st==='stop'?'stop':'dot',12)}</span><b>${n}</b><small class="num">${at}</small></li>`).join('')}</ol>`
}
const reasons={offline_mode:'离线模式',ai_unavailable:'AI 网关未连接',prefer_local:'本地优先',sensitive_input_local_only:'含敏感词，仅本地'}
function narrative(d){
 if(composing[d.id])return `<section class="ai-note is-loading" aria-busy="true"><header><span>${icon('spark',14)}豚豚手写版</span></header><div class="j-skeleton"><i></i><i></i><i></i></div></section>`
 const c=composed[d.id]?.key===revision(d)?composed[d.id]:d.aiDiary?.narrative?{...d.aiDiary,usedAi:true}:null
 if(!c)return ''
 if(d.submission&&!d.result)return ''
 const src=c.model_source||c.modelSource||'local-diary-engine'
 return `<section class="ai-note"><header><span>${icon('spark',14)}豚豚手写版</span><span class="model-badge" data-src="${/local/.test(src)?'local':'remote'}">${c.usedAi?'已校对':'据原文整理'}</span></header>
 <p>${reader(c.narrative)}</p><small>${c.usedAi?'已通过纪实校验 · 不把商定写成送达':'仅记录已发生的事，最终结果由本人核对'}</small></section>`
}
function gain(d,out,outcomeText){
 const s=stateOf(d)
 return `<div class="gain" data-web-ai-button="private" data-state="${s}"><span class="gain-icon">${icon(s==='delivered'?'heart':s==='failed'||s==='declined'?'stop':'clock',20)}</span>
 <div><b>${out}</b><p>${outcomeText}</p></div><span class="pts big num"><b>${d.chosen.cost}</b><small>/ ${d.budget} 积分</small></span></div>`
}
const composeAfter=new Set()
let autoTimer,countdown
function autoControls(d){
 return `<div class="automatic-terms"><div><b>${term(d,d.chosen)}</b><span data-remaining>3 秒后自动约定</span></div>
  ${busy('owner')||viewMode==='peer'?'':`<div class="decide"><button type="button" data-pause="1">改为手动</button><button type="button" data-answer="no">撤销这次约定</button></div>`}</div>`
}
function trackAgreement(d){
 clearTimeout(autoTimer);clearInterval(countdown)
 if(modal.open&&modal.classList.contains('agreeing')&&!awaitingAuto(d))modal.close()
 if(!awaitingAuto(d)){
  if(d.decision&&composeAfter.delete(d.id)&&d.decision.yes&&!joined()&&!linked.length)queueMicrotask(()=>composeAction(d.id))
  return
 }
 const paint=()=>{
  const n=Math.max(0,Math.ceil((d.delegation.until-Date.now())/1000))
  for(const el of document.querySelectorAll('[data-remaining]'))el.textContent=n?Math.min(3,n)+' 秒后自动约定':'正在核对约定'
 }
 paint();countdown=setInterval(paint,125)
 // Covers the local book and temporary loss of event delivery. A read can
 // reconcile the UI, but the browser never posts a positive decision.
 const refresh=async()=>{
  if(current?.id!==d.id||!awaitingAuto(current))return
  try{
   const updated=await api('diaries/'+d.id)
   if(current?.id!==d.id||!awaitingAuto(current)||current.start!==d.start)return
   if(!awaitingAuto(updated)){
    diaries=diaries.map(x=>x.id===updated.id?updated:x)
    current=updated;render();return
   }
  }catch{warn('暂时未同步，正在重试。')}
  autoTimer=setTimeout(refresh,1200)
 }
 autoTimer=setTimeout(refresh,Math.max(300,Math.min(3300,d.delegation.until-Date.now()+150)))
}
const decisions=()=>awaitingAuto(current)?autoControls(current):busy('owner')?'<p class="waiting">等小禾在手机上确认</p>':`<div class="decide"><button type="button" data-edit ${joined()||linked.length?'hidden':''}>${icon('pen',15)}修改过程</button><button type="button" data-answer="no">暂不约</button><button type="button" class="primary" data-answer="yes">${icon('check',16)}同意方案</button></div>`
function ownerActions(d){
 const s=stateOf(d)
 if(s==='pending')return decisions()
 if(d.submission&&!d.result){
  const claim=d.submission.ok?delivered(d.task):'未完成'
  return `<div class="receipt-box"><b>${friends[d.peer]}报送「${claim}」</b><small>${when(d,d.submission.at)} · 核对前不计完成</small>
  ${busy('owner')?'<p>等待小禾在手机上核对</p>':`<div class="decide"><button type="button" data-ack="no">结果有异议</button><button type="button" class="primary" data-ack="yes">本人确认${claim}</button></div>`}</div>`
 }
 if(s==='agreed')return `<div class="waiting">${icon('clock',18)}<div><b>等待${friends[d.peer]}回报</b><small>对方手机提交后，这里实时更新</small></div></div>`
 return ''
}
function renderPage(d){
 const t=stamp(d.start)
 const scenePhoto={meal:'./img/campus-canteen.webp',rain:'./img/campus-delivery.webp',print:'./img/campus-library.webp'}[d.task]
 $('#page').innerHTML=`<div class="paper-head"><span class="paper-date">${icon('calendar',16)}<span class="num">${t.date.replaceAll('-','.')}</span><span>${t.week}</span></span>
 <div class="paper-actions"><button type="button" class="soft-btn" data-web-ai-button="private" ${awaitingAuto(d)||joined()||linked.length||d.submission&&!d.result?'hidden':''} data-compose="${d.id}" ${composing[d.id]?'disabled':''}>${icon('spark',15)}<span>AI 撰写</span></button>
 ${d.decision?`<button type="button" id="share" class="soft-btn">${icon('share',15)}<span>分享手账</span></button>`:`<span class="await">${icon('clock',15)}${status(d)}</span>`}</div></div>
 ${scenePhoto?`<figure class="diary-scene"><img src="${scenePhoto}" alt="${tasks[d.task].title} · 校园示意"></figure>`:''}
 <div class="title"><div><h1>${d.id.startsWith('sample-')?'示例 · ':''}${tasks[d.task].title}</h1><div class="pair">${owner} × ${friends[d.peer]}<span class="persona-chip" style="--accent:${styles[d.persona].color}"><i></i>${people[d.persona]}</span></div></div><span class="sticker">${sticker(d.task)}</span></div>
 ${stepper(d)}
 <div class="tabs"><div class="seg" role="group" aria-label="日记呈现方式"><button type="button" data-mode="timeline" aria-pressed="${!story}">${icon('list',15)}时间线</button>
 <button type="button" data-mode="story" aria-pressed="${story}">${icon('pen',15)}日记体</button></div>
 <button type="button" id="log" class="text-btn">${icon('chat',15)}对话原文 · <span class="num">${d.rounds.length}</span> 轮</button></div>
 ${narrative(d)}
 <div class="events ${story?'stories':''}" id="diaryBody">${d.entries.map(row).join('')}${ghost(d)}</div>
 ${story?`<p class="signature">${d.signature}</p>`:''}
 ${gain(d,status(d),d.decision?d.outcome:term(d,d.chosen)+' · 尚未约定')}
 ${ownerActions(d)}`
}

// ───── 同源事实：协商拐点 + 原始对话 ─────
function renderFacts(d){
 const s=stateOf(d),first=d.rounds[0].offer,turned=turnedAt(d)
 const risk=d.result?.agreed===false?'双方有异议，本次未计完成':d.submission&&!d.result?'已收到伙伴回报，等小禾本人核实':{pending:awaitingAuto(d)?'撤销期内还没有约定，不记为完成':'等发单人确认后再约定',agreed:'已约定但尚未回报，不记为'+delivered(d.task),failed:'回报未完成，约定没有兑现'}[s]
 $('#factsBody').innerHTML=`<section class="fact-card turn-card">
  <header><h3>${icon('turn',16)}${turned?'协商拐点':'首报即定案'}</h3><small>${tasks[d.task].place} · 上限 <span class="num">${d.budget}</span> 积分</small></header>
  <div class="turn-flow">${turned?`<div class="offer"><small>首报</small><b class="num">${term(d,first)}</b></div><span class="turn-arrow">${icon('arrow',16)}</span>`:''}
  <div class="offer chosen"><small>定案</small><b class="num">${term(d,d.chosen)}</b></div></div>
  ${turned?`<p class="delta">${icon('turn',14)}${change(d)}</p>`:''}
  <div class="cite"><span>原文出处</span>${d.rounds.map((r,i)=>`<button type="button" data-round="${i+1}" aria-label="查看第 ${i+1} 轮原文">${i+1}</button>`).join('')}</div>
  ${risk?`<p class="risk">${icon('alert',15)}${risk}</p>`:''}
 </section>
 <section class="fact-card raw-a2a" aria-label="原始双豚豚协商对话">
  <header><h3>${icon('chat',16)}双豚豚原始对话</h3><small><span class="num">${d.rounds.length}</span> 轮 · 北京时间</small></header>
  ${d.rounds.map((r,i)=>`<details class="raw-round" ${i===1?'open':''}>
   <summary><span class="rn num">${i+1}</span><span class="rt">${d.entries[i+1]?.title.replace(/^第 \d 轮 · /,'')||''}</span><small class="num">${term(d,r.offer)}</small>${icon('down',15)}</summary>
   ${messages(r)}
  </details>`).join('')}
 </section>
 <section class="fact-card compare-strip">
  <div><small>${owner}的日记</small><b>${people[d.persona]}</b></div>
  <span class="vs-tag">${icon('swap',13)}同源事实</span>
  <div><small>${friends[d.peer]}的日记</small><b>${people[d.peer]}</b></div>
 </section>`
}

// ───── 伙伴端 ─────
function renderPeer(d){
 const pv=peerDiaryView(d),s=stateOf(d),peerName=friends[d.peer],t=stamp(d.start)
 $('#peerNotchTitle').textContent=peerName+' · 互助伙伴'
 $('#peerNotchSub').textContent='回报结果 · 伙伴视角'
 const note={
  pending:['clock',awaitingAuto(d)?'即将自动约定':'等'+owner+'确认','商定 '+term(d,d.chosen)+'，约好后这里会收到通知。'],
  agreed:d.submission?['clock','已回报 · 等小禾核对','你报送的是「'+(d.submission.ok?delivered(d.task):'未完成')+'」，双方尚未确认结果。']:['bell',d.decision?.by==='mandate'?'已自动约好':owner+'已同意','约定 '+term(d,d.chosen)+' · '+tasks[d.task].place+'，完成后在下方回报。'],
  declined:['stop',owner+'这次先不约','本次没有约定，未使用积分。'],
  delivered:['check','已回报 · '+status(d),'登记于 '+(d.result?when(d,d.result.at):'')+'，双方日记与核验已同步。'],
  failed:['alert','已核对 · '+status(d),'登记于 '+(d.result?when(d,d.result.at):'')+'，双方日记与核验已同步。']
 }[s]
 $('#peerBody').innerHTML=`<div class="peer-hero" style="--accent:${styles[d.peer].color}">
  <figure class="peer-portrait">${portrait(d.peer)}</figure>
  <div class="peer-meta"><h2>${peerName}的豚豚</h2><p><span class="persona-chip" style="--accent:${styles[d.peer].color}"><i></i>${people[d.peer]}</span></p><small>${styles[d.peer].tag}</small></div>
 </div>
 <div class="peer-notify${liveNoticeId===d.id?' pulse':''}" data-state="${s}">${icon(note[0],18)}<div><strong>${note[1]}</strong><span>${note[2]}</span></div></div>
 <article class="paper peer-article">
  <div class="paper-head"><span class="paper-date">${icon('calendar',16)}<span class="num">${t.date.replaceAll('-','.')}</span><span>${t.week}</span></span>
  ${d.decision?`<button type="button" id="sharePeer" class="soft-btn" data-share-perspective="peer">${icon('share',15)}<span>分享伙伴版</span></button>`:`<span class="await">${icon('clock',15)}${status(d)}</span>`}</div>
  <div class="title"><div><h1>${d.id.startsWith('sample-')?'示例 · ':''}${tasks[d.task].title}</h1><div class="pair">${peerName} × ${owner}<small>伙伴视角</small></div></div><span class="sticker">${sticker(d.task)}</span></div>
  <div class="tabs"><div class="seg" role="group" aria-label="伙伴日记呈现方式"><button type="button" data-peer-mode="timeline" aria-pressed="${!peerStory}">${icon('list',15)}时间线</button>
  <button type="button" data-peer-mode="story" aria-pressed="${peerStory}">${icon('pen',15)}日记体</button></div>
  <button type="button" class="text-btn" data-open-log="1">${icon('chat',15)}原文 · <span class="num">${d.rounds.length}</span> 轮</button></div>
  <div class="events ${peerStory?'stories':''}" id="peerDiaryBody">${pv.entries.map((r,i)=>rowFor(d,r,i,peerStory,'peer')).join('')}${ghost(d)}</div>
  ${peerStory?`<p class="signature">${pv.signature}</p>`:''}
  ${gain(d,status(d),pv.outcome)}
  ${!d.decision?`<p class="role-guard">${icon('shield',15)}约好后，请在这里回报实际结果</p>`:''}
  ${s==='agreed'&&!d.submission?busy('peer')?'<p class="waiting">等伙伴在手机上回报</p>':`<div class="decide peer-report"><button type="button" data-peer-result="no">未完成</button><button type="button" class="primary" data-peer-result="yes">${icon('check',16)}${delivered(d.task)}</button></div>`:''}
  ${viewMode==='peer'?`<div class="peer-judge-mini" id="peerJudgeMini">${peerJudgeSummary(fresh(d))}</div>`:''}
 </article>`
 if(liveNoticeId===d.id)setTimeout(()=>{if(liveNoticeId===d.id)liveNoticeId=null},1600)
}
function peerJudgeSummary(j){
 if(!j)return `<span class="verdict">${icon('shield',14)}核验中</span><small>正在对照原始事件…</small>`
 const final=j.final_decision??j.decision
 return `<span class="verdict v-${tone[final]}">${icon(tone[final]==='ok'?'check':'alert',14)}${esc(verdicts[final])}</span><small>${j.facts?.length?`已核对 ${j.facts.filter(f=>f.match).length}/${j.facts.length} 项 · `:''}${reader(j.reasoning)}</small>`
}

function render(){
 renderRoleBar()
 renderList()
 renderHero()
 if(!current){
  clearInterval(countdown);clearTimeout(autoTimer)
  $('#page').innerHTML='<div class="empty">没有符合条件的日记<button type="button" id="clear">清除筛选</button></div>'
  $('#factsBody').innerHTML=''
  $('#aiJudge').innerHTML=''
  $('#peerBody').innerHTML='<div class="empty">选择或新建一篇互助日记</div>'
  return
 }
 const d=current
 renderPage(d)
 renderFacts(d)
 $('#aiJudge').innerHTML=judgeInner(fresh(d))
 railTone(fresh(d))
 renderPeer(d)
 trackAgreement(d)
 if(!awaitingAuto(d))ensureJudge(d)
}

// ───── AI 纪实核验与协商拐点裁决 ─────
const tone={FAITHFUL_DELIVERED:'ok',UNFINISHED_RISK:'warn',FACT_DRIFT_BLOCKED:'block'}
const judged={},inflight={}
const judgeKey=d=>d.id+':'+revision(d)
function fresh(d){const j=judged[d.id];return j&&j.key===judgeKey(d)?j.data:null}
function railTone(j){
 const el=$('#railDot')
 if(el)el.dataset.tone=j?tone[j.final_decision??j.decision]:''
}
function localJudge(record,text){
 const t0=performance.now(),r=judgeRecord(record,text)
 return {...r,id:'local-'+Date.now(),ok:true,model_source:'local-reasoning-engine',latency_ms:Math.round(performance.now()-t0),
  final_decision:r.decision,final_label:r.verdict_label,overrides:[],offline:true,target:{diaryId:record.id}}
}
function paintJudge(d,j){
 if(current?.id!==d.id||judgeKey(current)!==judgeKey(d))return
 if($('#aiJudge'))$('#aiJudge').innerHTML=judgeInner(j)
 if($('#peerJudgeMini'))$('#peerJudgeMini').innerHTML=peerJudgeSummary(j)
 railTone(j)
}
async function ensureJudge(d,force=false){
 const key=judgeKey(d)
 if(!force&&(judged[d.id]?.key===key||inflight[key]))return
 inflight[key]=true
 try{
  let j
  if(offline)j=localJudge(recordFromDiary(d),diaryText(d))
  else{
   if(!force){
    const last=(await api('ai/judgements?diary='+encodeURIComponent(d.id))).judgement
    const since=d.result?.at??d.submission?.at??d.decision?.at??d.start
    if(last&&last.target.source==='generated'&&last.revision===revision(d)&&last.record_status===diaryStatus(d)&&last.at>=since)j=last
   }
   j??=await api('ai/judge',{diaryId:d.id})
  }
  if(!diaries.some(x=>judgeKey(x)===key))return
  judged[d.id]={key,data:j}
  paintJudge(d,j)
 }catch(err){
  if(current?.id===d.id&&$('#aiJudge'))$('#aiJudge').innerHTML=judgeInner(null,'核验暂不可用：'+err.message)
 }finally{delete inflight[key]}
}
function guard(j){
 const flags=j.risk_flags||[]
 if(flags.includes('premature_completion'))return ['block','约定 ≠ 送达','正文把尚未完成的互助写成了已送达，已拦截']
 if(flags.includes('status_contradiction'))return ['block','结论与事实相反','正文结论与原始状态不一致，已拦截']
 if(j.record_status==='delivered')return ['ok','送达有据','原始记录已登记送达，正文结论与事实一致']
 return ['ok','约定 ≠ 送达','原始状态「'+(j.record_status_label||'')+'」，正文没有把商定写成已送达']
}
// 原始字段不变，阅读、打印及辅助朗读共用只含用户文案的展示。
const reader=value=>esc(String(value||'').replace(/[\w.-]*(?:engine|deepseek|qwen|gemini|gpt|claude|doubao|astra)[\w.-]*/gi,'助手').replace(/\b\d+(?:\.\d+)?\s*ms\b/gi,'').replace(/\b[A-Za-z]+(?:_[A-Za-z]+)+\b/g,'核验项'))
function judgeInner(j,error,{tools:withTools=true}={}){
 const head=(sub,badge='')=>`<header class="jhead"><span class="jicon">${icon('shield',18)}</span><div class="jtitle"><h3>日记与原文核对</h3><small>${sub}</small></div>${badge}</header>`
 const tools=withTools&&!joined()&&!linked.length?`<div class="jbtns"><button type="button" data-judge="run">${icon('refresh',14)}重新核验</button><button type="button" data-judge="custom">${icon('pen',14)}试核一段草稿</button></div>`:''
 if(!j)return head(error?'暂未完成核验':'正在对照协商记录')+(error?`<p class="reason">${esc(error)}</p>`:'<div class="j-skeleton" aria-busy="true"><i></i><i></i><i></i></div>')+`<footer class="jfoot"><small></small>${tools}</footer>`
 const final=j.final_decision??j.decision
 const cov=typeof j.coverage==='number'?Math.round(j.coverage*100):null
 const overrides=j.overrides??[],[gTone,gTitle,gText]=guard(j)
 const src=String(j.model_source||'local-reasoning-engine')
 const badge=`<span class="model-badge" data-src="${/local/.test(src)?'local':'remote'}">据原文核验</span>`
 const canOverride=!j.offline&&!joined()&&!linked.length&&actorRole()!=='peer'
 return head(esc(j.record_status_label||'对照双方记录'),badge)+`
 <div class="verdict-row"><span class="verdict v-${tone[final]}">${icon(tone[final]==='ok'?'check':tone[final]==='warn'?'clock':'stop',15)}${esc(verdicts[final])}${j.overridden?' · 人工覆写':''}</span>
 <span class="review" data-review="${Boolean(j.needs_human_review)}">${j.needs_human_review?'建议人工复核':'核验完成'}</span></div>
 <div class="guard" data-tone="${gTone}">${icon(gTone==='ok'?'shield':'alert',16)}<div><b>${gTitle}</b><span>${esc(gText)}</span></div></div>
 ${cov===null?'':`<div class="meters"><div class="meter"><span>原文覆盖</span><b class="num">${j.facts?.length?j.facts.filter(f=>f.match).length+'/'+j.facts.length:cov+'%'}</b><i><i style="width:${cov}%"></i></i></div></div>`}
 ${j.facts?.length?`<ul class="chips">${j.facts.map(f=>`<li>${f.match?'已对应':'待核对'} · ${reader(f.label)}</li>`).join('')}</ul>`:''}
 ${j.overridden?`<p class="trail">原核验结果为${esc(verdicts[j.decision])}</p>`:''}
 <p class="reason">${esc(j.reasoning)}</p>
 ${(j.turning_points||[]).length?`<ol class="turns">${j.turning_points.map(t=>`<li><time class="num">${esc(t.time||'—')}</time><span class="tdot t-${esc(t.type)}" aria-hidden="true"></span><div><em class="t-${esc(t.type)}">${esc(t.type_label)}</em><b>${reader(t.label)}</b>${t.detail?`<small>${reader(t.detail)}</small>`:''}</div></li>`).join('')}</ol>`:''}
 <div class="jcols"><div><b class="jk">命中证据</b><ul class="chips">${(j.evidence||[]).map(e=>`<li>${reader(e)}</li>`).join('')||'<li>—</li>'}</ul></div>
 <div><b class="jk">风险标签</b><div class="flags">${(j.risk_details||[]).map(f=>`<span class="f-${esc(f.severity)}" title="${reader((f.hits||[]).join('、'))}">${esc(f.label)}</span>`).join('')||'<span class="f-none">未发现风险</span>'}</div></div></div>
 ${j.suggested_action?`<p class="action"><b>建议</b>${reader(j.suggested_action)}</p>`:''}
 ${overrides.length?`<ul class="trail">${overrides.map(o=>`<li><span class="num">${esc(stamp(o.at).date+' '+stamp(o.at).hms)}</span> · ${esc(o.operator)}：${esc(verdicts[o.from])} → ${esc(verdicts[o.to])} · ${reader(o.note)}</li>`).join('')}</ul>`:''}
 ${canOverride?`<details class="override"><summary>${icon('pen',14)}人工一键覆写并留痕${icon('down',14)}</summary>
 <div class="ovrow"><label>覆写结论<select class="ovsel" aria-label="覆写结论">${options(verdicts,final)}</select></label>
 <label>理由<input class="ovnote" maxlength="200" placeholder="2–200 字，写入审计台账" aria-label="覆写理由"></label>
 <button type="button" class="primary" data-override="${esc(j.id)}">确认覆写</button></div></details>`
 :`<p class="trail">${icon('shield',13)}${j.offline?'离线本只在浏览器内本地推理，切回服务端后可覆写留痕':'覆写权限归发单人'+owner}</p>`}
 <footer class="jfoot"><small class="num">${j.overridden?'已人工复核':'已对照原文'}</small>${tools}</footer>${j.sha256?`<details class="verify"><summary>核对正文指纹</summary><code>${esc(j.sha256)}</code></details>`:''}`
}
const sampleLog=['11:18 小禾的豚豚：能帮忙从一食堂门口带饭到南苑吗？最多 18 积分','11:19 小雨的豚豚：可以，11:58 送到，16 积分',
 '11:20 小禾的豚豚：能便宜一点吗？14 积分行吗','11:21 小雨的豚豚：行吧，让一步，15 积分，11:58 前送到南苑','11:22 小禾的豚豚：好的，就这么说定，等小禾确认'].join('\n')
function customJudge(){
 const d=current
 popup('judgeDlg','试核一段日记草稿',`<form id="judgeForm" class="judge-form">
 <label>A2A 互助日志 <small>每行「HH:MM 说话人：内容」</small><textarea id="logText" rows="6">${esc(sampleLog)}</textarea></label>
 <div class="fields three"><label>事项<input id="logTask" maxlength="20" value="带饭"></label><label>地点<input id="logPlace" maxlength="60" value="一食堂门口 → 南苑"></label>
 <label>积分上限<input id="logBudget" type="number" min="1" max="50" value="18"></label></div>
 <label>日记草稿<textarea id="diaryDraft" rows="4">小雨的豚豚答应帮我带饭，最后 15 积分说定，饭已经送到南苑啦！</textarea></label>
 <div class="decide">${d?`<button type="button" data-judge="fillPeer">填入伙伴视角正文</button><button type="button" data-judge="vsDiary">对照「${esc(tasks[d.task].title)}」事件</button>`:''}
 <button type="button" class="primary" data-judge="vsLog">${icon('shield',16)}对照上方日志核验</button></div></form>
 <div class="judge" id="judgeOut" aria-live="polite"><p class="reason">草稿里写了「已送到」，但日志只到「说定」——试试看核验会怎么判。</p></div>`)
}
function parseLog(){
 const events=$('#logText').value.split('\n').map(l=>l.trim()).filter(Boolean).map(line=>{
  const m=line.match(/^(\d{1,2}:\d{2})?\s*(?:([^：:]{1,20})[：:])?\s*(.+)$/)
  const e={text:m[3].slice(0,300)}
  if(m[1])e.time=m[1].padStart(5,'0')
  if(m[2])e.speaker=m[2].trim()
  return e
 })
 const log={events}
 if($('#logTask').value.trim())log.task=$('#logTask').value.trim()
 if($('#logPlace').value.trim())log.place=$('#logPlace').value.trim()
 if($('#logBudget').value)log.budget=+$('#logBudget').value
 return log
}
async function judgeAction(b){
 const kind=b.dataset.judge
 if(kind==='custom')return customJudge()
 if(kind==='fillPeer'){
  if(!current)return
  const pv=peerDiaryView(current)
  $('#diaryDraft').value=[...pv.entries.map(r=>r.story),pv.outcome,pv.signature].join('\n')
  return
 }
 if(kind==='run'){
  if(!current)return
  $('#aiJudge').innerHTML=judgeInner(null)
  return ensureJudge(current,true)
 }
 const text=$('#diaryDraft').value
 b.disabled=true
 $('#judgeOut').innerHTML=judgeInner(null,null,{tools:false})
 try{
  let j
  if(kind==='vsDiary')j=offline?localJudge(recordFromDiary(current),text):await api('ai/judge',{diaryId:current.id,diaryText:text})
  else{const log=parseLog();j=offline?localJudge(recordFromLog(log),text):await api('ai/judge',{log,diaryText:text})}
  $('#judgeOut').innerHTML=judgeInner(j,null,{tools:false})
 }catch(err){$('#judgeOut').innerHTML=judgeInner(null,err.message,{tools:false});throw err}
 finally{b.disabled=false}
}
async function overrideAction(b){
 const box=b.closest('.judge'),note=box.querySelector('.ovnote').value.trim()
 if(note.length<2){box.querySelector('.ovnote').focus();return warn('请填写 2–200 字覆写理由，便于留痕审计')}
 b.disabled=true
 try{
  const j=await api('ai/judge/override',{id:b.dataset.override,decision:box.querySelector('.ovsel').value,note})
  const id=j.target.diaryId
  if(id&&judged[id]?.data.id===j.id)judged[id].data=j
  box.innerHTML=judgeInner(j,null,{tools:box.id!=='judgeOut'})
  if(box.id==='aiJudge')railTone(j)
  warn('已覆写为「'+verdicts[j.final_decision]+'」，审计记录已写入服务端')
 }finally{b.disabled=false}
}

// ───── 时间轴行与对话气泡 ─────
function rowFor(d,r,i,isStory,side='owner'){
 const tag=r.round?'details':'div',heading=r.round?'summary':'div'
 const toneOf=i===4?(d.decision?.yes?'ok':'no'):i===5?(d.result?.ok?'ok':d.result?'no':''):''
 return `<${tag} class="event e${i}"><${heading} class="row"><time class="num">${when(d,r.at)}</time>
 <span class="node" data-tone="${toneOf}">${icon(['plane','chat','coin','check',d.decision?.yes?'check':'close',d.result?.ok?'heart':d.result?'close':'clock'][i],16)}</span>
 <div class="ev-body">${isStory?`<p class="ev-story">${r.story}</p>`:`<b>${r.title}</b>${i===2&&turnedAt(d)?'<em class="turn-mark">拐点</em>':''}<p>${r.line}</p>`}</div>${r.round?`<span class="chev">${icon('down',15)}</span>`:''}</${heading}>
 ${r.round?messages(r.round,side):''}</${tag}>`
}
function row(r,i){return rowFor(current,r,i,story)}
function ghost(d){
 const s=stateOf(d)
 if(d.submission||s!=='pending'&&s!=='agreed')return ''
 const [title,line]=s==='pending'?[awaitingAuto(d)?'即将自动约定':'本人选择','尚未约定']:['互助回报','尚未回报，不记为'+delivered(d.task)]
 return `<div class="event ghost" aria-hidden="true"><div class="row"><time>—</time><span class="node">${icon('dot',14)}</span><div class="ev-body"><b>${title}</b><p>${line}</p></div></div></div>`
}
function messages(r,side='owner'){
 return `<div class="messages">${r.messages.map(m=>`<div class="${m.role}${m.role===side?' mine':''}"><small>${m.from}的豚豚 · ${people[m.voice]} · <span class="num">${stamp(m.at).hms}</span></small><p>${m.text}</p></div>`).join('')}</div>`
}

// ───── 弹窗 ─────
function popup(id,title,body){
 alertBox.hidden=true
 document.body.append(alertBox)
 modal.className=id
 modal.innerHTML=`<header class="dlg-head"><h2 id="heading">${title}</h2><button type="button" id="close" class="icon-btn" aria-label="关闭">${icon('close',18)}</button></header>
 <div class="dlg-body">${body}</div><footer class="dlg-foot">${notice}<br>全员虚拟同学 · 仅虚拟积分 · ${ai}</footer>`
 if(!modal.open)modal.showModal()
 modal.querySelector('.dlg-body').scrollTop=0
}
function choose(){
 popup('choose','豚豚性格图鉴',`<div class="fields three">
 <label>语气温度<select id="warmth">${options(tones,tune.warmth)}</select></label>
 <label>详略程度<select id="detail">${options(details,tune.detail)}</select></label>
 <label class="check"><input type="checkbox" id="catch" ${tune.catchphrase?'checked':''}> 口头禅</label></div>
 <div class="choices">${Object.keys(people).map(k=>`<button type="button" data-persona="${k}" aria-pressed="${profile===k}" style="--accent:${styles[k].color}">
 ${portrait(k)}<strong>${people[k]}</strong><span>${styles[k].focus}</span><p>${styles[k].pitch}</p><b>${k===profile?'保存当前性格':'选择这个性格'}</b></button>`).join('')}</div>`)
}
function start(d){
 const key=d?.persona??profile,task=d?.task??'meal'
 const number=(name,value,max)=>`<input type="number" name="${name}" min="1" max="${max}" required value="${value}">`
 const offer=(i,title)=>{
  const o=d?.rounds[i].offer
  return `<div class="fields"><label>${title} · 分钟后${number('after'+i,o?(o.at-d.due)/60000+d.minutes:20+5*i,90)}</label>
  <label>虚拟积分${number('cost'+i,o?.cost??16-2*i,50)}</label></div>`
 }
 popup('start',d?'修改互助过程':'记新互助',`<div class="start-who" style="--accent:${styles[key].color}"><span class="mini-portrait">${portrait(key)}</span><div><b>${people[key]}</b><small>${d?'保存后以当前时间重新协商，替换待确认方案':styles[key].focus}</small></div></div>
 <form id="customForm" data-web-ai-button="private">
 <fieldset class="task-pick"><legend>想请同学帮什么忙</legend>
 ${Object.keys(tasks).map(k=>`<label><input type="radio" name="task" value="${k}" ${k===task?'checked':''}>${tile(k)}<span>${tasks[k].label}</span></label>`).join('')}</fieldset>
 <p id="place" class="place">${tasks[task].place}</p>
 <label>互助对象<select name="peer">${options(Object.fromEntries(Object.keys(friends).filter(k=>k!==key||k===d?.peer).map(k=>[k,friends[k]+'（虚拟同学） · '+people[k]])),d?.peer)}</select></label>
 <div class="fields"><label>最晚时间<select name="minutes">${limits.map(n=>`<option value="${n}" ${n===(d?.minutes??30)?'selected':''}>${n} 分钟内</option>`).join('')}</select></label>
 <label>虚拟积分预算（1–50）${number('budget',d?.budget??18,50)}</label></div>
 <div class="agree-line"><div><b>预算内自动约定</b><small id="agreeHelp">按选好的公共地点和时间协商，可在 3 秒内撤销。</small></div>
 <button type="button" class="switch" id="agreeAuto" role="switch" aria-label="预算内自动约定" aria-checked="${d?awaitingAuto(d):localStorage.getItem(scope+':manual')!=='yes'}"><i></i></button></div>
 <label class="check"><input type="checkbox" name="manual"  ${d?'checked':''}> 自定义报价与改约</label>
 <div id="offers" class="offers"><small>从发起所在分钟起算，不能超出时限或预算。</small>${offer(0,'对方首报')}${offer(1,'我的提议')}</div>
 <label class="check"><input type="checkbox" name="compose" checked> 商定后请 AI 撰写手写版日记</label>
 <button type="submit" class="primary wide" data-web-ai-button="private">${icon('chat',18)}让两只豚豚商量</button></form>`)
 const form=$('#customForm')
 form.dataset.sendKey=randomKey()
 const toggle=$('#agreeAuto')
 const showMode=()=>$('#agreeHelp').textContent=toggle.getAttribute('aria-checked')==='true'?'按选好的公共地点和时间协商，可在 3 秒内撤销。':'双方谈好后，等你亲自确认。'
 toggle.onclick=()=>{
  const manual=toggle.getAttribute('aria-checked')==='true'
  toggle.setAttribute('aria-checked',String(!manual))
  localStorage.setItem(scope+':manual',manual?'yes':'no')
  showMode()
 }
 showMode()
 function sync(){
  $('#place').textContent=tasks[form.elements.task.value].place
  const manual=form.elements.manual.checked
  $('#offers').hidden=!manual
  for(const input of form.querySelectorAll('#offers input')){
   input.disabled=!manual
   input.max=form.elements[input.name.startsWith('after')?'minutes':'budget'].value
  }
 }
 sync()
 form.oninput=sync
 form.onsubmit=async e=>{
  e.preventDefault()
  const f=Object.fromEntries(new FormData(form))
  const input={task:f.task,peer:f.peer,minutes:+f.minutes,budget:+f.budget,automatic:toggle.getAttribute('aria-checked')==='true'}
  if(f.manual)input.offers=[0,1].map(i=>({after:+f['after'+i],cost:+f['cost'+i]}))
  const submit=form.querySelector('[type=submit]')
  submit.disabled=true
  try{
   const updated=await api(d?'diaries/'+d.id:'diaries',input,d?'PUT':'POST','owner')
   filter=date='';stateFilter='all';story=false
   diaries=[updated,...diaries.filter(x=>x.id!==updated.id)]
   current=updated
   if(f.compose)composeAfter.add(updated.id)
   else composeAfter.delete(updated.id)
   if(awaitingAuto(updated)){
    popup('agreeing','条件谈妥了',`<p>${tasks[updated.task].label} · ${tasks[updated.task].place}</p>${autoControls(updated)}<small>约好后还要回报实际结果，不会自动记为完成。</small>`)
   }else log()
   render()
   window.scrollTo({top:0})
  }catch(err){warn(err.message)}finally{submit.disabled=false}
 }
}
function log(){
 const d=current
 popup('log','双豚豚对话原文',`<p class="dlg-sub">${tasks[d.task].title} · ${owner}和${friends[d.peer]}（虚拟同学） · <span class="num">${stamp(d.start).date}</span> · 北京时间</p>
 ${d.rounds.map((r,i)=>`<h3 class="log-h">${d.entries[i+1].title}</h3>${messages(r,actorRole())}`).join('')}
 <div class="result">${d.decision?d.entries.at(-1).line:`<b>协商方案 · <span class="num">${term(d,d.chosen)}</span></b>${viewMode==='peer'?'<p>'+status(d)+'</p>':decisions()}`}</div>`)
}
function share(perspective='owner'){
 shareDiary=current
 sharePerspective=perspective
 if(previewURL)URL.revokeObjectURL(previewURL)
 previewURL=URL.createObjectURL(new Blob([card(current,{perspective})],{type:'image/svg+xml'}))
 const p=perspective==='peer'
 popup('share','分享手账长图',`<div class="share-wrap">
 <div class="share-preview"><img id="preview" src="${previewURL}" width="800" height="1080" alt="${p?'伙伴':'我方'}视角豚豚日记分享图，带非商用与 AI 辅助生成标识"></div>
 <div class="share-side">
  <div class="seg wide-seg" role="group" aria-label="分享视角"><button type="button" data-share-perspective="owner" aria-pressed="${!p}">${owner}视角</button><button type="button" data-share-perspective="peer" aria-pressed="${p}">${friends[current.peer]}视角</button></div>
  <dl class="share-facts"><div><dt>事项</dt><dd>${tasks[current.task].title}</dd></div><div><dt>口吻</dt><dd>${people[p?current.peer:current.persona]}</dd></div><div><dt>状态</dt><dd>${status(current)}</dd></div><div><dt>尺寸</dt><dd class="num">1600 × 2160</dd></div></dl>
  <button type="button" class="primary wide" id="png">${icon('download',17)}保存 PNG 长图</button>
  <button type="button" class="wide" id="svg">${icon('image',16)}下载 SVG 矢量</button>
  <div class="copy-row"><button type="button" id="md">${icon('copy',15)}复制 Markdown</button><button type="button" id="json">${icon('copy',15)}复制 JSON</button></div>
  <div class="dl-row"><button type="button" class="text-btn" data-dl="md">下载 .md</button><button type="button" class="text-btn" data-dl="json">下载 .json</button></div>
  <p class="compliance">${icon('shield',14)}<span>${credit}<br>${declaration}<br>PNG 内嵌 AIGC 隐式标识</span></p>
 </div></div>`)
}
async function openQrModal(){
 if(joined()||offline||!current)return warn('请先在共用日记里选一篇日记。')
 const id=current.id
 const tickets=await relay.invite(['owner','peer'].map(role=>({role,target:id})))
 let lanUrl=''
 if(!offline){
  try{
   const info=await api('lan')
   if((location.hostname==='127.0.0.1'||location.hostname==='localhost')&&info.urls?.length){
    lanUrl=info.urls[0]
   }
  }catch{}
 }
 const base=new URL('.',location.href)
 const makeUrl=role=>{
  const u=new URL(base.href)
  if(lanUrl){
   const l=new URL(lanUrl)
   u.protocol=l.protocol;u.host=l.host
  }
  u.hash='join='+tickets[role]
  return u.href
 }
 if(id!==current?.id)return warn('当前日记已切换，请重新扫码。')
 const ownerUrl=makeUrl('owner'),peerUrl=makeUrl('peer'),peerName=current?friends[current.peer]:'伙伴'
 const qrImg=(url,title)=>{
  if(typeof window.SAIG_QR_SVG==='function'){
   try{return window.SAIG_QR_SVG(url,{border:4,label:title,color:'#0F2A36'})}catch{}
  }
  return '<p class="reason">二维码生成失败，请重试</p>'
 }
 popup('qrModal','扫码接续这篇日记',`<p class="dlg-sub">${icon('bell',14)} ${tasks[current.task].title} · 每个码 10 分钟内仅可用一次。扫码后，这台设备不能代签。</p>
 <div class="saig-qr-grid" id="qrGrid">
  <div class="saig-qr-card"><span class="qr-role">${icon('user',15)}发单人 · ${owner}</span>${qrImg(ownerUrl,'发单人小禾手机二维码')}<small>查看约定、核对结果</small><button type="button" data-role-mode="owner">本页切换为${owner}</button></div>
  <div class="saig-qr-card"><span class="qr-role">${icon('users',15)}互助伙伴 · ${peerName}</span>${qrImg(peerUrl,'互助伙伴手机二维码')}<small>报送互助结果</small><button type="button" class="primary" data-role-mode="peer">本页切换为${peerName}</button></div>
 </div>`)
}
modal.addEventListener('close',()=>{
 if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null}
})
async function download(format){
 const d=shareDiary,a=document.createElement('a'),opts={perspective:sharePerspective}
 a.download=(sharePerspective==='peer'?'豚豚日记-伙伴版-':'豚豚日记-')+d.id+'.'+format
 let blob
 if(format==='png'){
  const img=$('#preview')
  await img.decode()
  const canvas=document.createElement('canvas')
  canvas.width=1600;canvas.height=2160
  canvas.getContext('2d').drawImage(img,0,0,1600,2160)
  const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  blob=await markedPNG(png,label)
 }else{
  const [make,type]={svg:[card,'image/svg+xml'],md:[markdown,'text/markdown'],json:[exportJSON,'application/json']}[format]
  blob=new Blob([make(d,opts)],{type:type+';charset=utf-8'})
 }
 a.href=URL.createObjectURL(blob)
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 warn(format==='png'?'PNG 已保存 · 内含 AIGC 标识':'已下载 .'+format)
}
async function copyText(format){
 const text=(format==='md'?markdown:exportJSON)(shareDiary,{perspective:sharePerspective})
 try{
  await navigator.clipboard.writeText(text)
  warn('已复制'+(format==='md'?' Markdown':' JSON')+' · 含非商用落款')
 }catch{
  await download(format)
 }
}

// ───── 性格与 AI 撰写 ─────
async function saveProfile(next){
 if(viewMode==='peer')return warn('互助伙伴端不可修改'+owner+'的豚豚性格')
 const prev={profile,tune}
 personaSwap=next.persona!==profile
 profile=next.persona;tune=next.tune
 renderHero()
 try{
  const p=await api('profile',{persona:profile,tune},'PUT','owner')
  profile=p.persona;tune=p.tune??tune
 }catch(err){
  profile=prev.profile;tune=prev.tune;renderHero();warn(err.message)
 }
}
async function composeAction(id){
 const d=diaries.find(x=>x.id===id)
 if(!d||composing[id])return
 composing[id]=true
 if(current?.id===id)renderPage(current)
 try{
  const r=offline?{narrative:diaryText(d),model_source:'local-diary-engine',usedAi:false,fallbackReason:'offline_mode'}
   :await api('diaries/compose',{diaryId:id},'POST','owner')
  composed[id]={...r,key:revision(d)}
 }catch(err){warn(err.message)}
 finally{delete composing[id];if(current?.id===id)renderPage(current)}
}

// ───── 实时同步 ─────
function connectSSE(){
 if(sse){sse.close();sse=null}
 sseLive=false
 if(offline||typeof EventSource==='undefined')return
 const es=relay.events('./api/events?role='+encodeURIComponent(actorRole()))
 sse=es
 es.addEventListener('hello',e=>{
  const data=JSON.parse(e.data)
  sseLive=true
  linked=data.linked||[]
  diaries=data.diaries
  current=diaries.find(d=>d.id===current?.id)||diaries[0]
  profile=data.profile.persona;tune=data.profile.tune
  render()
 })
 es.addEventListener('link',e=>{
  const next=JSON.parse(e.data).linked||[]
  if(next.join()===linked.join())return
  linked=next
  if(modal.open&&!$('#qrGrid'))modal.close()
  render()
 })
 es.addEventListener('state',e=>{
  const data=JSON.parse(e.data)
  if(data.profile){
   if(data.profile.persona!==profile)personaSwap=true
   profile=data.profile.persona;tune=data.profile.tune??defaults
  }
  if(Array.isArray(data.diaries)){
   diaries=data.diaries
   current=diaries.find(x=>x.id===current?.id)||diaries[0]
  }
  render()
 })
 es.addEventListener('diary',e=>{
  const data=JSON.parse(e.data),updated=data.diary
  if(!updated)return
  const existed=diaries.some(x=>x.id===updated.id)
  if(existed)diaries=diaries.map(x=>x.id===updated.id?updated:x)
  else diaries=[updated,...diaries]
  if(current?.id===updated.id||data.kind==='created')current=updated
  if(modal.open&&$('#preview')&&shareDiary?.id===updated.id&&revision(shareDiary)!==revision(updated)){
   modal.close()
   warn('这篇日记刚有新进展，请重开分享页核对。')
  }
  if(data.kind==='decision'&&updated.decision?.yes){
   liveNoticeId=updated.id
   warn((updated.decision.by==='mandate'?'已按预设自动约好 ':owner+'已同意 ')+term(updated,updated.chosen))
  }else if(data.kind==='submission'){
   warn('伙伴已回报，请小禾核对结果。')
  }else if(data.kind==='result'){
   delete judged[updated.id]
   warn('收到互助回报：'+status(updated))
  }
  render()
 })
 es.addEventListener('judge',e=>{
  const data=JSON.parse(e.data)
  if(!data.diaryId||!data.judgement)return
  const d=diaries.find(x=>x.id===data.diaryId)
  if(d&&data.judgement.revision!==revision(d))return
  if(d)judged[d.id]={key:judgeKey(d),data:data.judgement}
  if(d)paintJudge(d,data.judgement)
 })
 es.onerror=()=>{sseLive=false;renderRoleBar()}
}
window.addEventListener('pagehide',()=>{if(sse){sse.close();sse=null}})
async function load(){
 const [p,list]=await Promise.all([api('profile'),api('diaries')])
 profile=p.persona;tune=p.tune??defaults
 diaries=list;current=list[0];filter=date='';stateFilter='all';story=false;peerStory=false
 render()
 connectSSE()
}
function storageDialog(){
 popup('storage','日记空间',`<div class="space-list">
  <div class="space" aria-current="${!offline}">${icon('server',20)}<div><b>服务端</b><small>双端实时同步 · AI 核验留痕</small></div>${!offline?'<span class="here">使用中</span>':''}</div>
  <div class="space" aria-current="${offline}">${icon('laptop',20)}<div><b>本机离线本</b><small>只存在这个浏览器 · 不与服务端同步</small></div>${offline?'<span class="here">使用中</span>':''}</div>
 </div>
 <button type="button" class="wide primary" id="toggle">${icon('swap',16)}切换到${offline?'服务端':'本机离线本'}</button>
 ${viewMode!=='peer'?`<div class="danger-zone"><div><b>恢复样例</b><small>清空${offline?'本机离线本':'服务端'}的日记与性格设置，恢复三篇样例日记</small></div><button type="button" id="reset" class="danger">恢复样例</button></div>`:''}`)
}
document.addEventListener('change',e=>{
 if(e.target.id!=='person'&&e.target.id!=='date')return
 filter=$('#person').value;date=$('#date').value
 render()
})
document.addEventListener('click',async e=>{
 const b=e.target.closest('button')
 if(!b)return
 const {persona,id,mode,peerMode,answer,result,peerResult,roleMode,sharePerspective:sp}=b.dataset
 try{
  if(b.dataset.round){
   const rIdx=Number(b.dataset.round)-1
   if(document.body.dataset.facts==='closed')toggleFacts(true)
   const rawRounds=document.querySelectorAll('#factsBody .raw-round')
   if(rawRounds[rIdx]){rawRounds[rIdx].open=true;rawRounds[rIdx].scrollIntoView({block:'nearest',behavior:calm()})}
   const el=document.querySelectorAll('#page .event')[+b.dataset.round]
   if(el){el.open=true}
   return
  }
  if(b.id==='close')return modal.close()
  if(b.dataset.factsToggle)return toggleFacts(!document.body.matches('[data-facts="open"]'))
  if(b.dataset.judge)return await judgeAction(b)
  if(b.dataset.override)return await overrideAction(b)
  if(b.classList.contains('my-voice')){
   showPersona=!showPersona
   b.setAttribute('aria-expanded', String(showPersona))
   return
  }
  if(b.dataset.pick)return await saveProfile({persona:b.dataset.pick,tune})
  if(b.dataset.tune){
   const k=b.dataset.tune
   return await saveProfile({persona:profile,tune:{...tune,[k]:k==='catchphrase'?!tune.catchphrase:b.dataset.val}})
  }
  if(b.dataset.pause){
   b.disabled=true
   const updated=await api('diaries/'+current.id+'/decision',{pause:true},'POST','owner')
   diaries=diaries.map(x=>x.id===updated.id?updated:x)
   current=updated;render();log()
   return
  }
  if(b.dataset.compose)return await composeAction(b.dataset.compose)
  if(b.dataset.dl)return await download(b.dataset.dl)
  if(b.dataset.status){stateFilter=b.dataset.status;render();return}
  if(b.dataset.endLink&&confirm('结束手机接力并撤销二维码？已保存的日记将保留。'))return await relay.end()
  if(roleMode){
   if(joined())return
   viewMode=roleMode
   if(!document.body.matches('[data-view="dual"]')&&viewMode==='dual')toggleFacts(true)
   if(viewMode!=='dual')toggleFacts(false)
   if(modal.open)modal.close()
   const nextUrl=new URL(location.href)
   nextUrl.search=roleMode==='dual'?'?view=dual':'?role='+roleMode
   try{history.replaceState(null,'',nextUrl.pathname+nextUrl.search)}catch{}
   render()
   connectSSE()
   return
  }
  if(b.id==='qrBtn'||b.dataset.do==='qr')return await openQrModal()
  if(b.id==='switch')return choose()
  if(b.id==='new'||b.dataset.openNew)return start()
  if(b.hasAttribute('data-edit'))return start(current)
  if(b.id==='log'||b.dataset.openLog)return log()
  if(b.id==='share')return share('owner')
  if(sp)return share(sp)
  if(b.id==='md'||b.id==='json')return await copyText(b.id)
  if(['svg','png'].includes(b.id))return await download(b.id)
  if(b.id==='storage'&&!joined()&&!linked.length)return storageDialog()
  if(b.id==='toggle'){
   offline=!offline
   try{await load()}catch(err){offline=!offline;throw err}
   modal.close()
   warn(offline?'已切换到本机离线本':'已切换到服务端 · 实时同步')
   return
  }
  if(b.id==='reset'){
   if(!confirm('清空'+(offline?'本机离线本':'当前服务端')+'的日记与性格设置，恢复三篇样例？此操作无法撤销。'))return
   await api('reset',{},'POST','owner')
   await load()
   modal.close()
   return
  }
  if(persona){
   const p=await api('profile',{persona,tune:{warmth:$('#warmth').value,detail:$('#detail').value,catchphrase:$('#catch').checked}},'PUT','owner')
   personaSwap=p.persona!==profile
   profile=p.persona;tune=p.tune;modal.close()
  }else if(id){
   current=diaries.find(d=>d.id===id);story=false;peerStory=false
  }else if(b.id==='clear'){filter=date='';stateFilter='all'}
  else if(mode)story=mode==='story'
  else if(peerMode)peerStory=peerMode==='story'
  else if(b.dataset.ack){
   b.disabled=true
   const updated=await api('diaries/'+current.id+'/ack',{agree:b.dataset.ack==='yes'},'POST','owner')
   diaries=diaries.map(d=>d.id===updated.id?updated:d)
   current=updated;warn(updated.result.agreed?'已核对，双方日记同步更新。':'已记录异议，本次不计完成。')
  }else if(answer||result||peerResult){
   b.disabled=true
   const isDecision=Boolean(answer)
   const reqRole=peerResult?'peer':'owner'
   const payload=isDecision?{yes:answer==='yes'}:{ok:(result||peerResult)==='yes'}
   const updated=await api('diaries/'+current.id+(isDecision?'/decision':'/result'),payload,'POST',reqRole)
   diaries=diaries.map(d=>d.id===updated.id?updated:d)
   current=updated;modal.close()
   if(isDecision&&updated.decision?.yes)liveNoticeId=updated.id
   warn(isDecision?(updated.decision.yes?'已同意方案 · 已通知'+friends[updated.peer]:'这次先不约 · 未使用积分'):'已回报：'+status(updated))
  }else return
  const nav=$('nav')
  const left=nav?.scrollLeft||0
  render()
  if($('nav'))$('nav').scrollLeft=left
  if(id&&innerWidth<820)$(viewMode==='peer'?'#peerBody':'#page')?.scrollIntoView({behavior:calm(),block:'start'})
 }catch(err){b.disabled=false;warn(err.message)}
})
function toggleFacts(open){
 document.body.dataset.facts=open?'open':'closed'
 for(const el of document.querySelectorAll('.brow-btn[data-facts-toggle]')){el.setAttribute('aria-expanded',String(open));el.textContent=open?'收起':'展开'}
}
if('serviceWorker' in navigator&&isSecureContext)navigator.serviceWorker.register('./sw.mjs').catch(()=>warn('离线缓存不可用，关闭页面前请导出所需日记。'))
try{
 seat=await relay.enter()
 linked=seat.linked||[]
 if(joined())viewMode=seat.role
 await load()
}catch(err){
 const message=/邀请|绑定|权限|接力/.test(err.message)?err.message:'日记暂时无法载入，请检查连接后刷新。'
 relay.locked(message)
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
