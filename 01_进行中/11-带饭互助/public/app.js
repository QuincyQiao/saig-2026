'use strict'
const $=sel=>document.querySelector(sel)
const paths={
 reset:'M3 11a9 9 0 1 1 3 8M3 4v7h7',arrow:'M4 12h16m-7-7 7 7-7 7',
 card:'M3 5h18v15H3zM7 9h10M7 14h6',code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 3l-4 18',
 people:'M16 21v-2a7 6 0 0 0-14 0v2M9 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 4q7 4 0 7M18 14q5 2 4 7',
 shield:'M12 2l9 4v6q-1 6-9 10-8-4-9-10V6zM8 12l3 3 5-6',
 next:'M9 5l7 7-7 7',flow:'M8 6h8M6 8v8m12-8v8M8 18h8M3 3h5v5H3zM16 3h5v5h-5zM3 16h5v5H3zM16 16h5v5h-5z',
 coin:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 7l4 5-4 5-4-5z',
 edit:'M4 16L16 4l4 4L8 20H4zM13 7l4 4',
 check:'M5 12.5l4.5 4.5L19 7.5',close:'M6 6l12 12M18 6L6 18',
 star:'M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z',
 pin:'M12 21s-7-6.1-7-11.4a7 7 0 0 1 14 0C19 14.9 12 21 12 21zM12 12.2a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2',
 clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
 spark:'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9zM18.5 15.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z',
 lock:'M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
 tune:'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
 scale:'M12 4v16M7 20h10M5 8h14M5 8l-2.5 6a2.8 2.8 0 0 0 5 0zM19 8l-2.5 6a2.8 2.8 0 0 0 5 0z',
 route:'M6.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM9 17.5h7a3.3 3.3 0 0 0 0-6.6H8a3.3 3.3 0 0 1 0-6.6h7'
}
const icon=k=>`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`
const palette=[['#c9f2e5','#29ae9c'],['#d9f2ff','#65acd9'],['#ffedca','#edaa49'],['#ffe1db','#ec917c'],['#e6e1fa','#9e91dd'],['#e3f1cf','#8cbd72'],['#ffe0ea','#e68ca5']]
function dolphin(color,n){
 const hat=['<path fill="#126c5f" d="M22 18q12-20 28 0z"/><rect x="17" y="16" width="35" height="5" rx="2.5" fill="#228574"/>',
 '<path d="M31 17Q15 4 29 7L34 13Q42 1 47 7Q45 16 31 17" fill="#56af74"/>',
 '<path fill="#fff6dc" d="M16 21q-5-9 6-10 6-10 15-4 14-1 11 10z"/><path d="M19 21l29-4" stroke="#dd7d3c" stroke-width="4"/>',
 '<path d="M22 16L25 4 31 11 39 4 41 17" fill="#ffc449"/>',
 '<circle cx="44" cy="16" r="7" fill="#f18d85"/><circle cx="54" cy="15" r="6" fill="#f18d85"/><circle cx="49" cy="16" r="3" fill="#fff4b4"/>',''][n%6]
 return `<path fill="${color}" d="M48 48Q62 54 65 35Q60 35 59 28Q68 28 68 34L72 30Q75 42 69 41Q65 58 48 59Z"/>
 <path fill="${color}" d="M9 38C8 23 20 13 34 13S59 25 59 40Q60 59 37 61Q10 61 9 38"/>
 <path fill="#fffef7" d="M11 43Q12 32 23 36Q31 40 39 36Q51 32 54 45Q52 58 34 60Q14 59 11 43"/>
 <path fill="${color}" d="M46 49Q56 39 63 48Q59 55 46 49"/>
 <g fill="#153c40"><ellipse cx="21" cy="33" rx="2.7" ry="3.5"/><ellipse cx="41" cy="33" rx="2.7" ry="3.5"/></g>
 <path d="M27 40q4 5 9 0" fill="none" stroke="#153c40" stroke-width="1.9" stroke-linecap="round"/>
 <g fill="#ffb0a0"><ellipse cx="17" cy="40" rx="4" ry="2.5"/><ellipse cx="46" cy="40" rx="4" ry="2.5"/></g>${hat}`
}
function avatar(id='home',size=40,live=false){
 const n=id==='home'?0:Number(id.slice(1)), [bg,color]=palette[n%palette.length]
 return `<span class="avatar a${size} ${live?'live':''}"><svg aria-hidden="true" viewBox="0 0 76 76"><circle cx="38" cy="38" r="38" fill="${bg}"/><g transform="translate(0 4)">${dolphin(color,n)}</g></svg></span>`
}
let preview=null, tick
function requestKey(){
 const bytes=crypto.getRandomValues(new Uint8Array(16))
 return Array.from(bytes,(n,i)=>([4,6,8,10].includes(i)?'-':'')+n.toString(16).padStart(2,'0')).join('')
}
const prefsSlot='meal-options:11:'
const recall=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(prefsSlot+key))??fallback}catch{return fallback}}
const remember=(key,value)=>{try{localStorage.setItem(prefsSlot+key,JSON.stringify(value))}catch{}}
function helperTerms(){
 const p=recall('helper',{})
 return {min:Number.isInteger(p.min)&&p.min>0&&p.min<=50?p.min:1,manual:p.manual===true,consent:true}
}
let previewSeq=0,previewTimer
const buyer={manual:recall('manual',false)===true,cap:null,mode:'budget',style:'save'}
function autoLine(kind,manual,title,tip){
 return `<div class="meal-auto"><div><b>${title}</b><small>${tip}</small></div>
  ${kind==='buyer'?`<input type="checkbox" id="manualBuyer" ${manual?'checked':''} hidden>`:`<input type="checkbox" id="manualHelper" ${manual?'checked':''} hidden>`}
  <button data-do="${kind==='buyer'?'toggleBuyer':'toggleHelper'}" class="auto-knob" role="switch" aria-label="${title}" aria-checked="${!manual}"><i></i></button></div>`
}
function mealForm(t){
 const fixed=buyer.mode==='fixed',cap=buyer.cap??t.budget
 const valid=Number.isInteger(Number(cap))&&Number(cap)>=1&&Number(cap)<=t.budget
 const tip=!valid?'请先核对自动成交上限':buyer.manual?'成交前由双方确认':cap<t.budget?'超出 '+cap+' 分须双方确认':(fixed?'固定 '+t.budget+' 分':'最多 '+t.budget+' 分')+' · 成交前 3 秒可撤销'
 return `<div class="order-check"><b>${t.meal}</b><span>${t.deadline} 前</span><strong>${t.budget} 积分</strong></div>
 <div class="meal-line">${t.pickup} → ${t.destination} · ${campus.points[Number(t.destination.match(/\d+/)[0])%2]}${t.remarks.length?' · '+t.remarks.join('、'):''}</div>
 ${autoLine('buyer',buyer.manual,'自动议价成交',tip)}
 <details class="meal-options" ${valid?'':'open'}><summary>出价偏好与上限</summary><div class="terms-sheet">
 <label>怎么出价<select id="priceMode"><option value="budget">在预算内议价</option><option value="fixed" ${fixed?'selected':''}>固定 ${t.budget} 分</option></select></label>
 <label>自动成交上限<input id="autoBudget" type="number" min="1" max="${t.budget}" value="${cap}" inputmode="numeric"></label>
 <label>议价偏好<select id="buyerStyle">${Object.entries({save:'精打细算',care:'细心周到',sun:'热心爽快'}).map(([v,label])=>'<option value="'+v+'" '+(buyer.style===v?'selected':'')+'>'+label+'</option>').join('')}</select></label></div></details>
 <p class="meal-validation" role="alert">${valid?'':'请输入 1 到 '+t.budget+' 之间的整数。'}</p>
 ${btn('authorize','发布带饭求助 '+icon('arrow'))}
 <small>成交后只向接单人分享取餐点与楼外交接点，冻结约定积分。收到餐后由你确认放款。</small>`
}
let proposedMeal
const readyLine=t=>`${t.pickup}取${t.meal}，${t.deadline}前送到${t.destination}楼外，${t.budget}积分${t.remarks.length?'，'+t.remarks.join('、'):''}。核对后再发布。`
async function previewSpeech(message,signal){
 const raw=message.trim()
 if(!raw || raw.length>140)return '请用 140 字以内的虚拟带饭需求。'
 if(/[A-Za-z@<>]|[0-9零〇一二两三四五六七八九幺]{4}|学号|姓名|手机|电话|联系|宿舍号|寝室|房间|室|我叫|我是|身份证|邮箱|收件人|私信|微信|支付宝|现金|转账|扫码|支付|红包|人民币|[¥￥元块$]/.test(raw.normalize('NFKC').replace(/\s/g,'')))return '只用虚拟菜单、楼外交接点和积分，请去掉身份、支付与联系信息。'
 const input=$('#text'),box=$('#meal-offer'),original=draft.trim(),stamp=++previewSeq
 if(!box||!input||busy)return '请先回到发单页。'
 clearTimeout(previewTimer)
 const stale=()=>signal?.aborted||stamp!==previewSeq||!box.isConnected||original!==draft.trim()
 let line=raw,task
 // 追加纠正时仅沿用当前已确认草稿，不从示例或其他设备取值。
 if(/^(?:不对|时间|积分|预算|楼栋|改|换|还是要|再加|另外)/.test(raw)&&original&&!examples.includes(original)&&raw!==original)line=original+'，'+raw
 try{task=await api('preview',{text:line})}
 catch(local){
  if(stale())return ''
  if(!aiOnline())return local.message
  try{
   const out=await askMeal('带饭判断',line)
   if(stale())return ''
   if(out.cancelled)return '没有发送，原话已保留。'
   if(out.needs?.length)return '还需确认'+out.needs.join('、')+'，原话已保留。'
   if(!out.result)throw Error()
   line=out.result
   task=await api('preview',{text:line})
  }catch{return local.message}
 }
 if(stale())return ''
 const answer=readyLine(task)
 if(line===original){
  preview={task,text:original,revision:s.revision,id:requestKey()}
  box.innerHTML=mealForm(task)
 }else{
  proposedMeal={line,original,stamp}
  preview=null
  box.innerHTML='<p>'+esc(answer)+'</p>'+btn('useMeal','按这份整理结果填写')+btn('denyMeal','保留原话','link')
 }
 return answer
}
function checkDraft(delay=200){
 proposedMeal=null
 clearTimeout(previewTimer)
 const n=++previewSeq,box=$('#meal-offer'),text=draft.trim(),revision=s.revision
 preview=null
 if(!box||thinking||!globalThis.location)return
 const tip=$('#meal-hint'),pin=$('#handoff')?.closest('.terms')
 pin.hidden=false
 tip.hidden=true
 box.innerHTML='<small role="status">'+(text?'正在整理餐食和时间…':'写下餐食、取餐点、楼栋、时间和积分。')+'</small>'
 if(!text)return
 previewTimer=setTimeout(async()=>{
  try{
   const task=await api('preview',{text})
   if(n!==previewSeq||!box.isConnected||revision!==s.revision||text!==draft.trim())return
   preview={task,text,revision,id:requestKey()}
   pin.hidden=true
   box.innerHTML=mealForm(task)
  }catch(e){
   if(n!==previewSeq||!box.isConnected)return
   tip.textContent=e.message;tip.hidden=false
   box.innerHTML=aiOnline()?btn('assistMeal','用 AI 整理虚拟需求','outline')+ '<small>只解析虚拟菜单、园区、时间和积分，整理后由你核对。</small>':btn('parse','重新检查','outline','review')
  }
 },delay)
}
function mandate(){
 if(!preview||preview.revision!==s.revision||preview.text!==draft.trim())throw Error('需求有变化，请重新核对本次授权。')
 const {task:t,id}=preview
 const cap=Number($('#autoBudget').value)
 if(!Number.isInteger(cap)||cap<1||cap>t.budget)throw Error('请把自动上限设在 1 至 '+t.budget+' 积分之间。')
 return {id,cap,manual:$('#manualBuyer').checked,style:$('#buyerStyle').value,
  meal:t.meal,pickup:t.pickup,destination:t.destination,deadline:t.deadline,budget:t.budget,
  point:campus.points[Number(t.destination.match(/\d+/)[0])%2],consent:true}
}
function conditionsCard(){
 const p=s.conditions||{min:1,manual:false},profile=s.profile&&person(s.profile)
 const min=Math.max(p.min,profile?.rules.min||1)
 return `<div class="conditions">
 ${autoLine('helper',p.manual,'顺路自动接单',p.manual?'先看邀请，每单由你确认':(profile?'满 '+min+' 积分':'按顺路和积分条件')+' · 成交前 3 秒可撤销')}
 <details class="meal-options"><summary>接单条件与最低积分</summary>
 <div class="terms-sheet"><label>自动接单至少<input id="minPoints" type="number" min="1" max="50" value="${p.min}" inputmode="numeric"></label></div>
 ${profile?line('顺路距离',profile.rules.maxMeters+' 米内')+line('空闲时间',profile.free.join('–'))+line('个人底线',profile.rules.min+' 积分')+line('重物或多份',profile.rules.heavy?'可以带':'暂不接'):''}
 <p>仅限楼外公共区。最低积分按两项中较高的执行，不符合自动条件时由双方确认。</p>
 ${btn('conditions','保存接单条件','outline')}</details>
 </div>`
}
function talkCard(role){
 const t=s.talk
 if(!t)return waiting('正在核对交接条件')
 const current=t.turns.at(-1),grace=t.phase==='grace',review=t.phase==='approval'
 const title=grace?'即将自动成交':review?'待双方确认':'豚豚帮你议价'
 const names={requester:'发单方',helper:person(s.helper).name}
 const bars=['requester','helper'].map(r=>{
   const n=t.turns.filter(x=>x.role===r).at(-1)?.points
   return `<div class="quote-bar"><span>${names[r]}</span><i><b style="width:${n?100*n/s.task.budget:0}%"></b></i><strong>${n?n+' 分':'待报价'}</strong></div>`
 }).join('')
 let action=''
 if(grace){
  action=`<div class="grace-row"><strong>${s.offer.units} 积分</strong><span><b data-countdown>${Math.max(0,Math.ceil((t.until-Date.now())/1000))}</b> 秒后成交</span></div>`
  if(!isBoard())action+=btn('pause','改为手动确认','outline pause',role)+btn('undo',role==='requester'?'撤销发单，不冻结积分':'撤销接单，不冻结对方积分','outline',role)
 }else if(review){
  action=`<p>${s.offer.units} 积分 · 当日 ${s.offer.arrival} 前 · 楼外交接</p>`+
    (isBoard()?waiting('已确认 '+t.approvals.length+' / 2'):t.approvals.includes(role)?waiting('你已确认，等待对方'):btn('approve','本人确认 '+s.offer.units+' 分并同意交接','primary',role))
 }
 return `<div class="negotiation" data-phase="${t.phase}"><div class="row"><i class="pulse"></i><h3>${title}</h3></div>${bars}
 ${current?'<div class="quote-message"><b>'+names[current.role]+'</b>　'+esc(current.text)+'</div>':waiting('正在核对顺路距离、时间和预算')}
 ${action}</div>`
}
function refreshTimer(){
 if(tick)clearInterval(tick)
 if(s.talk?.phase!=='grace')return
 const paint=()=>{
  const n=Math.max(0,Math.ceil((s.talk.until-Date.now())/1000))
  for(const label of document.querySelectorAll('[data-countdown]'))label.textContent=n
  if(!n){clearInterval(tick);pollSoon(0)}
 }
 tick=setInterval(paint,100)
}
const labels={TaskProposal:'匿名需求',RuleFilterResult:'条件筛选',OwnerConsentRequest:'接单意愿',OfferNegotiate:'协商报价',MutualConfirm:'双方约定',RouteShare:'交接地点',StatusSync:'履约进度',MutualReview:'互助评价'}
const localTime=iso=>new Date(iso).toLocaleTimeString('zh-CN',{hour12:false,timeZone:'Asia/Shanghai'})
document.addEventListener('DOMContentLoaded',()=>{
 const p=globalThis.SAIG_CHAT_PROFILES
 document.querySelectorAll?.('#saig-ai-hub option').forEach(el=>{if(el.textContent.trim()==='English')el.textContent='英语'})
 if(p)p.readSafePageContext=()=>({title:'校园带饭',activeTab:stages[s?.stage]?.[1]||'发需求',summary:'仅提供带饭互助与交接说明。',urlPath:''})
})

const hero=`<div class="hero hero-photo"><img class="hero-bg" src="./img/campus-canteen.webp" alt="校园食堂顺路带饭实景"><div class="hero-scrim"><h2>今天想吃什么？</h2><p>豚豚帮你找顺路的同学</p></div></div>`
const bowl=`<img class="bowl-photo" src="./img/dish-hot-dry.webp" alt="校园餐食实景">`
const examples=[
 '北苑一食堂带份黑椒牛柳饭到桂园4栋，12:15 前到，愿付 8 积分。',
 '请从东苑二食堂带一份鸡腿饭到梅园2栋，中午十二点半前，10积分，少辣',
 '有没有同学从南苑食堂带一笼小笼包到竹园3栋楼下，一点一刻前，积分10个',
 '麻烦从一食堂带碗热干面到桃园5栋，12点15，6积分，不要葱花'
]
// 子路径反向代理（如 /saig26/run/11/~room/）下按页面所在目录拼接接口地址。
const root=(()=>{try{return new URL('./',document.baseURI).pathname}catch{return '/'}})()
let sample=0,draft=examples[0],s,campus,tab='all',busy=false,errTimer,selected,hint='',thinking=''
let single=!!globalThis.location&&!/autodemo|mode=desk/.test(globalThis.location?.search)
// 日常订单走同一虚拟校园的收件箱。演示继续使用网关分配的独立房间。
const runPath=['','saig26','run','11',''].join('/')
const liveRoot=root.startsWith(runPath)?runPath+'~Campus11Live2026/':root
const liveSlot='campus11:'+liveRoot
let channel,noticeText=''
const deviceSlot='meal-device:'+root,ownerSlot='meal-owner:'+root
const displayKey=()=>sessionStorage.getItem(deviceSlot)
const deskSlot='meal-desk:'+root
let deskKey=''
async function openDesk(){
 if(!globalThis.crypto?.getRandomValues)return
 try{deskKey=localStorage.getItem(deskSlot)||requestKey();localStorage.setItem(deskSlot,deskKey)}
 catch{deskKey ||= requestKey()}
 await api('open',{})
}
const stages={idle:[0,'待发单'],draft:[0,'待派发'],matching:[1,'等待接单'],negotiating:[1,'协商中'],share:[2,'位置授权'],freeze:[2,'待冻结'],pickup:[3,'待取餐'],delivery:[3,'送餐中'],settle:[3,'待收餐'],review:[4,'待互评'],done:[4,'已完成'],cancelled:[0,'已撤销']}
const assigned=['negotiating','share','freeze','pickup'], cancellable=['matching',...assigned]
const person=id=>campus.students.find(p=>p.id===id)
const name=id=>id==='home'?'我的豚豚':person(id).name+'的豚豚'
const match=id=>s.matches.find(m=>m.id===id)
const rules=id=>s.rules?.[id]??person(id).rules
const available=()=>s.matches.filter(m=>m.pass&&!m.declined)
const btn=(action,label,cls='primary',value='')=>`<button class="${cls}" data-do="${action}" data-value="${value}">${label}</button>`
const line=(key,val)=>`<div class="line"><span>${key}</span><b>${val}</b></div>`
const notice=t=>`<div class="notice">${icon('shield')}<span>${t}</span></div>`
const esc=t=>String(t).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const num=v=>`<span class="num">${v}</span>`
function error(msg){
 clearTimeout(errTimer)
 const el=$('#error')
 el.textContent=msg;el.hidden=false
 errTimer=setTimeout(()=>el.hidden=true,5000)
}
async function liveApi(path,body){
 const headers={'Content-Type':'application/json'}
 const key=localStorage.getItem(liveSlot)
 if(key)headers['X-Live-Key']=key
 const wait=path.includes('&wait=1')
 if(wait)channel=new AbortController()
 const res=await fetch(liveRoot+'api/live-'+path,{headers,signal:wait?channel.signal:AbortSignal.timeout(28000),...(body?{method:'POST',body:JSON.stringify(body)}:{})})
 const data=await res.json()
 if(!res.ok)throw new Error(data.error)
 if(data.liveKey){localStorage.setItem(liveSlot,data.liveKey);delete data.liveKey}
 return data
}
const canNotify=()=>globalThis.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in globalThis&&'Notification' in globalThis
function alertBox(){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
 if(ios&&!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches)
  return '<div class="pushbox"><b>iPhone 锁屏接单</b><p>在 Safari 点「分享」→「添加到主屏幕」。从主屏幕打开豚豚互助，选「顺路接单」，再开启通知。</p></div>'
 if(!canNotify())return notice('此浏览器暂不支持后台通知。请用支持通知的浏览器打开此页。')
 if(!s.notifications&&Notification.permission==='denied')return notice('通知权限已关闭，请在系统或浏览器设置中允许豚豚互助发送通知。')
 const status=({scheduled:'请现在锁屏或切到后台，15 秒后会发来一条试收提醒。',sending:'正在发送试收提醒…',accepted:'推送服务已受理，等待设备回执。',shown:'设备已请求显示通知。点开通知可验证跳转。',opened:'已从通知打开接单页。',failed:'推送服务暂未接通，请稍后重试。',expired:'订阅已失效，请重新开启通知。'})[s.testStatus]
 const message=!s.notifications&&s.pushStatus==='expired'?'订阅失效，请重新开启。':s.pushStatus==='failed'?'上次邀请推送失败，可以再试收一次提醒。':status
 return '<div class="pushbox">'+(message?'<p role="status">'+message+'</p>':'')+
  (s.notifications?'<div class="row">'+(['scheduled','sending'].includes(s.testStatus)?'':btn('testPush','15 秒后试收提醒','outline'))+btn('alerts','关闭通知','link')+'</div><small>切回发单端时停止接单通知。</small>':btn('alerts','开启后台接单通知')+'<small>仅提醒新邀请，锁屏不显示餐食和地点。</small>')+'</div>'
}
async function testAlerts(){
 busy=true;channel?.abort()
 try{s=await liveApi('test',{});render()}
 catch(e){error(e.message)}
 finally{busy=false;pollSoon(0)}
}
async function setAlerts(){
 busy=true
 const button=$('[data-do="alerts"]')
 if(button){button.disabled=true;button.textContent=s.notifications?'正在关闭…':'正在连接通知服务…'}
 try{
  if(s.notifications){
   s=await liveApi('notify',{subscription:null})
   try{
    const reg=await navigator.serviceWorker.getRegistration(liveRoot+'notify/')
    const sub=await reg?.pushManager.getSubscription()
    await sub?.unsubscribe()
   }catch{}
  }else{
   if(await Notification.requestPermission()!=='granted')throw Error('通知未开启，请在系统设置中允许通知。')
   const {publicKey}=await liveApi('key')
   const reg=await navigator.serviceWorker.register(liveRoot+'notify.js',{scope:liveRoot+'notify/'})
   if(!reg.active&&reg.installing?.state!=='activated'){
    const worker=reg.installing||reg.waiting||reg.active
    await new Promise((resolve,reject)=>{
     if(worker?.state==='activated')return resolve()
     const timer=setTimeout(()=>reject(Error('通知服务未启动')),8000)
     worker?.addEventListener('statechange',()=>{if(worker.state==='activated'){clearTimeout(timer);resolve()}})
    })
   }
   const raw=atob(publicKey.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(publicKey.length/4)*4,'='))
   const applicationServerKey=Uint8Array.from(raw,c=>c.charCodeAt(0))
   const pm=reg.pushManager,old=await pm.getSubscription()
   if(old&&Array.from(new Uint8Array(old.options.applicationServerKey)).join()!==applicationServerKey.join())await old.unsubscribe()
   let timer,sub
   try{
    sub=await Promise.race([pm.subscribe({userVisibleOnly:true,applicationServerKey}),new Promise((_,reject)=>{
     timer=setTimeout(()=>reject(Error('通知服务连接超时，仍可在页面内接单。')),15000)
    })])
   }finally{clearTimeout(timer)}
   const {auth,p256dh}=sub.toJSON().keys
   s=await liveApi('notify',{subscription:{endpoint:sub.endpoint,auth,p256dh}})
  }
  render()
 }catch(e){render();error(e.message.includes('通知')?e.message:'暂时无法订阅通知，请检查网络或系统权限。')}
 finally{busy=false;channel?.abort();pollSoon(0)}
}
async function enterCampus(role){
 busy=true;channel?.abort()
 try{
  s=await liveApi('session',{role,...(role==='requester'?{}:{conditions:helperTerms()})})
  if(s.notifications&&canNotify()&&Notification.permission!=='granted')s=await liveApi('notify',{subscription:null})
  single=true;noticeText='';hint=''
  $('#syncState').hidden=true
  render();pollSoon(0)
 }catch(e){
  if(!s){
   $('#syncState').hidden=false
   $('#syncState').innerHTML='暂时未连上校园互助。'+btn('retry','重新连接','outline')
  }
  error(e.message);pollSoon()
 }
 finally{busy=false}
}
async function api(path,body){
 if(s?.live&&/^(state|preview|validate|screen|send|practice|action|conditions|history|protocol-log[.]json|reset)(?:[?]|$)/.test(path))return liveApi(path,body)
 const headers={'Content-Type':'application/json'}
 const key=sessionStorage.getItem(ownerSlot)||(!displayKey()&&sessionStorage.getItem('requesterKey'))
 if(displayKey())headers['X-Device-Key']=displayKey()
 if(deskKey)headers['X-Room-Key']=deskKey
 if(key)headers['X-Requester-Key']=key
 const res=await fetch(root+'api/'+path,{headers,...(body?{method:'POST',body:JSON.stringify(body)}:{})})
 const data=await res.json()
 if(!res.ok)throw new Error(data.error)
 if(data.requesterKey)sessionStorage.setItem(ownerSlot,data.requesterKey)
 if(data.deviceKey){sessionStorage.setItem(deviceSlot,data.deviceKey);delete data.deviceKey}
 if(path==='reset'){sessionStorage.removeItem(ownerSlot);sessionStorage.removeItem(deviceSlot);sessionStorage.removeItem('requesterKey')}
 return data
}
// 只在发单人输入框旁显示公共交接约定。多次改口时不猜最终楼栋。
function handoffText(){
 const places=Array.from(draft.normalize('NFKC').matchAll(/([桂梅竹桃樱枫兰松]园)([零〇一二两三四五六七八九十0-9]+)[栋号幢]/g))
 const codes=['','一','二','三','四','五','六','七','八','九','十','十一','十二']
 const house=places.length===1?places[0]:null
 const n=house&&(Number(house[2])||codes.indexOf(house[2].replace('两','二')))
 const spot=n>=1&&n<=12?house[1]+n+'栋 · '+campus.points[n%2]:null
 return spot?'拟在「'+spot+'」交接':'楼外交接 · 单号楼在'+campus.points[1]+'，双号楼在'+campus.points[0]
}
const isBoard=()=>s.role==='board'
const mode=()=>s.role||(single&&s.stage==='idle'?'requester':'demo')
const finished=()=>['done','cancelled'].includes(s.stage)
const aiOnline=()=>globalThis.saigAI?.id==='11'
function invite(role){
 const url=new URL('./',document.baseURI)
 url.hash='join='+s.tickets[role]
 return url.href
}
function scan(role){
 const tag=role==='helper'?'接单':'发单'
 return `<div class="scan"><h3>用${tag}人的手机扫码</h3>
 <div class="qr" aria-label="${tag}端一次性二维码">${qrSvg(invite(role))}</div>
 ${btn('copy','复制'+tag+'链接','outline',role)}
 <small>十分钟内仅能使用一次，请只发给${tag}人。</small>
 ${btn('refreshInvites','刷新未使用的邀请','link')}</div>`
}
function renderTask(){
 const label=$('#handoff')
 if(label)label.textContent=handoffText()
 const stagesNow=['idle','draft','matching','pickup','delivery','settle','review','done']
 const i=stagesNow.indexOf(s.stage)
 const step=s.stage==='negotiating'?1:i<2?0:Math.min(i-1,5)
 const flow=[
  ['发单人说一句','豚豚整理餐食、地点、时间和积分。'],
  ['按顺路程度匹配与议价',s.matches.length?`已从 ${s.matches.length} 人中筛出 ${s.matches.filter(m=>m.pass).length} 位，按时间、距离和积分推荐。`:'按每个人的规则筛选，直接推送到接单端。'],
  ['接单人取餐','接单后显示路线，暂时冻结积分。'],
  ['接单人送达','餐送到约定地点后更新进度。'],
  ['发单人确认收餐','确认后自动结算，积分立即到账。'],
  ['双方互评',s.stage==='done'?'已完成，记录已归档。':'评价不影响结算。']
 ]
 $('#task').innerHTML=`<div class="row"><h2>${icon('route')}互助进度</h2><span class="spacer"></span><span class="badge">${stages[s.stage][1]}</span></div>
 ${s.stage==='cancelled'?'<p class="privacy">互助已取消，冻结积分已退回。</p>':`<ol class="flow">${flow.map(([h,d],idx)=>{
   const past=idx<step||s.stage==='done'
   return `<li class="${past?'past':idx===step?'now':''}"><span>${past?icon('check'):idx+1}</span><div><b>${h}</b><p>${d}</p></div></li>`
 }).join('')}</ol>`}`
}
function head(role,text){
 const send=role==='requester'
 const badge=s.live?(send?'我的求助':s.stage==='idle'?'接单中':'我接的单'):s.role?(s.joined[role]?'已加入':'待扫码'):send?'发单端':'接单端'
 return `<div class="phonehead">${avatar(send?'home':s.helper||s.suggestion?.id||s.profile||'p02',40,true)}
 <div><h2>${send?'发单人':'接单人'}${!send&&(s.helper||s.suggestion||s.profile)?' · '+person(s.helper||s.suggestion?.id||s.profile).name:''}</h2><span>${text}</span></div>
 <div class="spacer"></div><span class="side">${badge}</span></div>`
}
function orderCard(own){
 const t=s.task,p=s.offer||s.suggestion
 const loc=s.route?.destination||t.destination
 const place=s.route?.point||(loc&&campus.points[Number(loc.match(/\d+/)[0])%2])
 return `<div class="summary"><div class="row ticket">${t.meal.includes("热干面")?bowl:avatar("home",40)}<div><strong>${t.meal}</strong><p>${t.remarks.join(' · ')||'无特殊备注'}</p></div>
 <div class="spacer"></div><div class="amount">${p?.units??t.budget} <small>积分</small></div></div>
 ${line(s.offer?(s.stage==='negotiating'?'预计送达':'约定送达'):p?'建议送达':'最晚送达',p?.arrival||t.deadline)}
 ${s.handoff==='budget'&&!s.offer?line('预算上限',t.budget+' 积分'):''}
 ${s.route||(own&&loc)?line('取餐',t.pickup)+line('交接',loc+' · '+place):notice('楼外公共区交接。接单后才能看到取餐点和具体位置。')}</div>`
}
function waiting(text){return `<div class="wait">${icon('clock')}<span>${text}</span></div>`}
function reviewBox(role){
 const r=s.reviews[role]
 if(r?.pending)return '<div class="feedback">已提交，双方完成后公开</div>'
 if(r)return `<div class="feedback">${icon('star')}${r.stars} 星 · ${r.comment}<small>已评价</small></div>`
 if(isBoard())return waiting('等待'+(role==='helper'?'接单人':'发单人')+'评价')
 return `<div class="box"><b>给${role==='helper'?'发单人':'接单人'}的评价</b>
 <div class="row"><select aria-label="评分" id="stars-${role}">${[5,4,3,2,1].map(x=>`<option value="${x}">${x} 星</option>`).join('')}</select>
 <select aria-label="评语" id="comment-${role}">${campus.comments.map(x=>`<option>${x}</option>`).join('')}</select></div>${btn('review','提交评价','outline',role)}</div>`
}
function complete(role){
 const send=role==='requester'
 const status=s.stage==='cancelled'?'已取消':s.stage==='review'?'已结算':'已完成'
 return head(role,(s.simulation?'模拟演练 · ':'')+status)+`<div class="body">${s.stage==='cancelled'?
 '<h3>这笔互助单已取消</h3><p>积分已退回，双方无需继续操作。</p>':
 `<div class="paid">${icon('check')}<h3>${send?'确认收餐，已自动结算':'已收到 '+s.wallet.received+' 虚拟积分'}</h3></div>
 ${orderCard(send)}${reviewBox(role)}${s.stage==='done'?line('对方评价',s.reviews[send?'helper':'requester'].stars+' 星 · '+s.reviews[send?'helper':'requester'].comment):''}`}${s.mandate&&!finished()?notice('两边都提交后才公开评价。'):s.live&&!send?btn('reset','继续接单','outline'):send&&!isBoard()?(finished()?btn('reset','再来一单'):s.role?btn('reset','结束本单并归档','link'):''):''}</div>`
}
function sender(){
 const t=s.task,stage=s.stage
 if(isBoard()&&s.tickets?.requester)return head('requester','负责发单和收餐')+scan('requester')
 if(finished()||stage==='review')return complete('requester')
 if(stage==='idle'){
  if(isBoard())return head('requester','发单手机已加入')+hero+`<div class="body">${waiting('等待发单人在手机上输入需求')}<p>手机上的草稿只对发单人可见。</p></div>`
  return head('requester',s.live?'说一句需求，豚豚自动找人':'说出需求 · 收到餐后确认')+hero+`<div class="body">
   <div class="compose"><textarea placeholder="餐食、取餐点、送到哪、几点前、多少积分" aria-describedby="handoff" aria-label="带饭需求" maxlength="140" id="text" data-web-ai-button="private" ${thinking?'readonly':''}></textarea>
   <div class="row">${btn('sample',icon('reset')+'换个示例','link')}${btn('menu','虚拟菜单 '+icon('next'),'link')}</div></div>
   <div class="terms">${icon('pin')}<span id="handoff"></span></div>
   <div class="ai-action"><div id="meal-hint" role="status" ${hint?'':'hidden'}>${esc(hint)}</div>
   <div id="meal-offer">${thinking?waiting(thinking):btn('parse','检查带饭需求','outline','review')}</div></div></div>`
 }
 const m=s.suggestion
 const title=({matching:s.live&&!m?'正在匹配':'等待接单',pickup:'等待取餐',delivery:'正在送来',settle:'等待收餐'})[stage]||'我的互助单'
 let content=(s.simulation?notice('模拟演练 · 虚拟同学自动取送，本单不会发给其他手机。'):'')+orderCard(true)
 if(stage==='negotiating')content=talkCard('requester')+content
 if(stage==='matching'){
  const choice=m||s.preview
  if(choice)content+='<div class="recommend"><b>顺路推荐 · '+person(choice.id).name+'</b><p>顺路约 '+match(choice.id).meters+' 米 · 信用 '+person(choice.id).credit+' · 最早 '+match(choice.id).earliest+' 到</p></div>'
  else content+='<p>目前没人符合要求，请调整时间或积分。</p>'
  if(s.live&&!m&&s.preview)content+=waiting('已匹配 '+available().length+' 位虚拟同学，等待接单。')+
   '<small>有符合条件的手机即可自动派单。15 分钟无人接单则撤销，不扣积分。</small>'
  if(m)content+=waiting((s.live||!s.role?'已推送给':'等待')+person(m.id).name+(s.live||!s.role?'，等待对方接单':'答复'))
  if(m&&s.live)content+='<small>对方婉拒或 60 秒未答复，豚豚会自动找下一位。</small>'
 }else if(stage==='pickup'||stage==='delivery'){
  content+=waiting(person(s.helper).name+(stage==='pickup'?' 已接单，正在取餐。':' 已取餐，正在送来。'))
 }else if(stage==='settle'){
  content+=isBoard()?waiting('请在发单手机上确认收餐'):btn('confirm',s.simulation?'确认收餐（模拟）':'确认收餐','primary','requester')+notice('已送达。收餐后自动结算 '+s.offer.units+' 积分。')
 }
 if(!isBoard()&&cancellable.includes(stage)&&s.talk?.phase!=='grace')content+=`<div class="exits row">${stage==='pickup'&&!s.simulation?btn('ask','换人重派','link','rematch'):''}${stage==='matching'&&!s.role?btn('back','修改需求','link'):''}${btn('ask','撤销互助单','link danger','cancel')}</div>`
 return head('requester',(s.simulation?'模拟演练 · ':'')+title)+`<div class="body">${content}</div>`
}
function runner(){
 const stage=s.stage,p=s.suggestion
 if(finished()||stage==='review')return complete('helper')
 if(isBoard()&&s.tickets?.helper)return head('helper','负责接单和送达')+scan('helper')
 if(stage==='idle'&&s.live){
  return head('helper','顺路接单')+`<div class="hero hero-photo"><img class="hero-bg" src="./img/campus-delivery.webp" alt="校园路上的同学">
  <div class="hero-scrim"><h2>顺路带一份</h2><p>有新邀请时会在这里提醒你</p></div></div>
  <div class="body">${conditionsCard()}<div class="meal-status"><i></i><div><b>正在留意附近的带饭需求</b><p>${esc(noticeText||'仅匹配空闲时间内的顺路订单，接单后可查看具体路线。')}</p></div></div>
  <details class="meal-options"><summary>${s.notifications?'管理接单提醒':'离开页面也能收到提醒'}</summary>${alertBox()}</details></div>`
 }
 if(stage==='idle'&&s.role==='helper')return head('helper','正在接收邀请')+'<div class="body">'+conditionsCard()+waiting('发单同学发布后，会在这里显示顺路邀请。')+'</div>'
 if(stage==='idle'||stage==='draft')return head('helper','只接顺路的带饭单')+
  `<div class="incoming"><div class="orbit">${avatar('p02',64,true)}<span>${icon('card')}</span></div>
  <h3>等一份顺路的单</h3><p>先核对时间、距离、积分和负重。</p></div>
  <div class="body">${isBoard()?waiting('等待发单手机提交'):conditionsCard()}
  <div class="how">${icon('lock')}<div><b>接单后再看路线</b><p>直接取餐、送达，无需共享实时位置。</p></div></div></div>`
 let html='',title=''
 if(stage==='matching'){
  title=p?(s.live?'收到顺路带饭邀请':'收到一份邀请'):'暂无邀请'
  if(!p)html=waiting('暂时没有合适的候选人')
  else{
   html=`<div class="request"><b>方便顺路帮我带份${s.task.meal}吗？</b><p>大约 ${match(p.id).meters} 米，${s.task.deadline} 前送到就好。</p></div>`+orderCard(false)
   html+=isBoard()?waiting('等待接单人用手机答复'):s.mandate?conditionsCard()+btn('decline','这次不方便','link',p.id):btn('accept','我愿意接单','primary',p.id)+btn('decline','这次不方便','link',p.id)
  }
 }else if(stage==='negotiating'){
  title='正在协商'
  html=talkCard('helper')+orderCard(false)+(!isBoard()&&s.talk?.phase!=='grace'?btn('ask','退出本单','link','withdraw'):'')
 }else if(stage==='pickup'||stage==='delivery'){
  title=stage==='pickup'?'请去取餐':'正在送餐'
  html=orderCard(false)+(isBoard()?waiting('请在接单手机上更新进度'):stage==='pickup'?btn('picked','我已取餐')+btn('ask','放弃接单','link','withdraw'):btn('delivered','我已送达'))
 }else if(stage==='settle'){
  title='已送达'
  html=orderCard(false)+waiting('等发单人确认收餐后，积分自动到账。')
 }
 return head('helper',title)+`<div class="body">${html}</div>`
}

function summarize(m){
 const p=m.payload
 switch(m.msg_type){
  case 'TaskProposal':return '匿名寻求互助 · '+p.meal+' · 约 '+p.meters+' m · '+p.budget+' 积分'
  case 'RuleFilterResult':return p.pass?'距离和时间都合适，积分也符合预设。':'暂不合适 · '+p.reasons.join('、')
  case 'OwnerConsentRequest':return {ask:'方便顺路带一份吗？',accept:'已接下这份带饭单。',decline:'这次不方便。',closed:'已有同学接单或不再符合规则，结束询问。',
   withdraw:'临时有事，放弃本单，请重新找人。',release:'发单方改派其他同学，谢谢你的回复。'}[p.decision]
  case 'OfferNegotiate':return '提议 '+p.units+' 积分，'+p.arrival+' 前在'+p.zone+'见。'
  case 'MutualConfirm':
   if(p.step==='settle')return '发单人已确认收餐。'
   if(p.step==='start')return p.role==='requester'?'发单时约定楼外交接，方案符合时间和积分要求。':person(m.from_agent).name+' 已接单，按约定去取餐。'
   return (p.role==='requester'?'发单方 · 我':'带饭方 · '+person(m.from_agent).name)+' 已同意'+{share:'共享位置',freeze:'见面与冻结'}[p.step]
  case 'RouteShare':return '本单路线 · '+p.pickup+' → '+p.destination+' '+p.point
  case 'StatusSync':return {frozen:'已冻结 '+p.units+' 虚拟积分',picked:'餐取到了，马上出发！',delivered:'带饭方已送达，等待发单方收餐。',settled:'已自动结算 '+p.units+' 虚拟积分',
   unfrozen:'已解冻 '+p.units+' 虚拟积分，退回发单方',cancelled:'发单方已撤销本单，无需再带。'}[p.status]
  case 'MutualReview':return icon('star')+p.stars+' · '+p.comment
 }
}
function messageRow(m,i){
 return `<button class="event" data-do="message" data-value="${i}">${avatar(m.from_agent,32)}<div class="content">
 <div class="row"><b>${name(m.from_agent)}</b><small>→ ${name(m.to_agent)}</small><time>${localTime(m.timestamp)}</time></div>
 <p>${summarize(m)}</p><code class="type" data-record="${m.msg_type}">${labels[m.msg_type]}</code></div></button>`
}
function feed(){
 const count=s.messages.length
 // 匹配时显示筛选统计，履约时只列最近两条动态。完整信封保留在消息协议中。
 const seen=new Set(),items=[]
 for(let i=count-1;i>=0&&items.length<2&&s.stage!=='matching';i--){
  const m=s.messages[i],p=m.payload
  const group=m.msg_type==='TaskProposal'?'proposal':m.msg_type==='RuleFilterResult'?'rule-'+p.pass:
    m.msg_type==='StatusSync'&&p.status==='cancelled'?'cancelled':['ask','closed'].includes(p.decision)?p.decision:null
  if(group&&seen.has(group))continue
  seen.add(group)
  items.push(messageRow(m,i))
 }
 const passed=s.matches.filter(m=>m.pass).length
 const intro=s.stage==='matching'?`<div class="filter-summary">
  <div class="funnel"><span><b>${s.matches.length}</b> 名同学</span>${icon('arrow')}<span><b>${passed}</b> 人符合</span>${icon('arrow')}<span><b>${s.suggestion?1:0}</b> 人获推荐</span></div>
  <p>各自的豚豚先核对距离、空闲时间、积分和负重要求，只打扰符合条件的同学。</p>
  </div>`:''
 $('#feed').innerHTML=`<div class="row top"><h2>${icon('flow')}${count?'互助动态':'豚豚协作'}</h2>${btn('protocol','协商记录'+icon('next'),'link')}</div>`+
 (s.talk?.turns?.length?'<div class="chat-turns">'+s.talk.turns.map(turn=>'<p><b>'+(turn.role==='requester'?'发单方':person(s.helper).name)+'</b>　'+esc(turn.text)+'</p>').join('')+'</div>':'')+(count?`${intro}<div class="scroll">${intro?'':items.join('')}<div class="row allMessages">${btn('protocol','查看全部 '+count+' 条协作消息 '+icon('next'),'link')}</div></div>`:
 '<p class="privacy">接单前，其他同学看不到你的取餐点和楼栋。</p>')
}
function pool(){
 const shown=campus.students.filter(p=>tab==='all'||match(p.id)?.pass===(tab==='pass'))
 $('#peopleLabel').innerHTML=`<span class="friends">${campus.students.slice(0,4).map(p=>avatar(p.id,32)).join('')}</span><span>附近同学 · <b>${campus.students.length}</b> 人</span><span class="spacer"></span><span class="viewPeople">查看档案</span>${icon('next')}`
 $('#pool').innerHTML=`<div class="row top"><h2>${icon('people')}虚拟同学档案</h2><span class="badge">${campus.students.length} 人</span></div>
 <div class="tabs" ${!s.matches.length?'hidden':''}>${[['all','全部'],['pass','通过 '+s.matches.filter(m=>m.pass).length],['reject','未通过 '+s.matches.filter(m=>!m.pass).length]].map(([k,t])=>btn('tab',t,k===tab?'selected':'',k)).join('')}</div>
 <div class="scroll">${shown.map(p=>{
 const m=match(p.id)
 const status=!m?'信用 '+p.credit:m.withdrawn?'已退出':m.declined?'已婉拒':s.helper===p.id?(s.stage==='negotiating'?'商议中':'已接单'):m.pass?'通过':'未通过'
 return `<button class="person" data-do="person" data-value="${p.id}">${avatar(p.id,40,true)}
 <div><b>${p.name}</b><span class="tag">${p.trait}</span><small>${p.area} · ${p.free.join('–')}</small></div>
 <span class="spacer"></span><span class="state ${m&&(!m.pass||m.declined)?'tag':'score'} ${!m?'':m.withdrawn||m.declined||!m.pass?'off':s.helper===p.id?'on':'ok'}">${!m?'信用 '+num(p.credit):status}</span>${icon('next')}</button>`
 }).join('')||'<div class="body">暂无筛选结果</div>'}</div>`
}
function render(){
 const current=mode(),dual=current==='demo'||current==='board'
 const locked=s.stage==='locked',idle=s.stage==='idle'
 const incoming=s.live&&current==='helper'&&s.stage==='matching'
 document.title=incoming?'有一份顺路邀请 · 豚豚互助':'豚豚互助 · 校园带饭'
 $('#alertOrder').textContent=incoming?'收到一份顺路带饭邀请，'+s.task.meal+'，'+s.suggestion.units+' 积分。':''
 $('#liveTabs').hidden=!s.live||!idle
 if(s.live&&idle)for(const b of $('#liveTabs').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.value===current))
 document.body.dataset.mode=current
 document.body.dataset.stage=s.stage
 document.body.dataset.revision=s.revision||''
 $('#sender').hidden=current==='helper'
 $('#runner').hidden=current==='requester'||locked
 $('#insights').hidden=!dual
 $('#walkthrough').hidden=true
 refreshTimer()
 $('#past').hidden=current==='helper'||locked
 $('#reset').hidden=current!=='demo'||idle||!!s.mandate
 $('#switch').hidden=s.live?!idle:locked||current==='helper'||(!idle&&!finished())||current==='requester'&&!!s.role
 $('#switch').textContent=isBoard()?'退出接力':s.live||single?'校园总览':'扫码接力'
 $('#mine').hidden=!(locked||(!s.live&&!isBoard()&&finished())||(!s.role&&!single&&idle))
 $('#acting').textContent=({demo:'双端总览',board:'扫码接力 · 只读',helper:'我接的单',requester:'我的求助',guest:'邀请已结束'})[current]
 $('#modeHint').textContent=current==='demo'?(idle||finished()?'可在此体验两端，也可扫码用两部手机接力。':'左边是发单人的手机，右边是接单人的手机。'):isBoard()?'两位同学各扫一次，分别在自己的手机上操作。':''
 if(locked){
  $('#sender').innerHTML=s.exit?'<div class="body"><h2>'+s.exit+'</h2><p>已通知发单人，后续无需操作。</p></div>':'<div class="body"><h2>当前设备没有有效邀请</h2><p>已加入的手机请使用原页面。换人或结束联动后，旧链接自动失效。</p></div>'
  for(const id of ['#balance','#runner','#feed','#task','#pool'])$(id).innerHTML=''
  if($('#drawer').open)$('#drawer').close()
  return
 }
 $('#balance').innerHTML=icon('coin')+(current==='helper'?'到账 <b>'+s.wallet.received+'</b>':'可用 <b>'+s.wallet.available+'</b> 冻结 <b>'+s.wallet.frozen+'</b>')+' <small>虚拟积分</small>'
 const text=$('#text'),stars=$('#stars-'+current)?.value,comment=$('#comment-'+current)?.value
 const focused=text&&document.activeElement===text,caret=text?.selectionStart
 $('#sender').innerHTML=current==='helper'?'':sender()
 $('#runner').innerHTML=current==='requester'?'':runner()
 if($('#text')){
  $('#text').value=draft
  $('#text').saigAnswer=previewSpeech
  checkDraft(0)
  if(focused){$('#text').focus();$('#text').setSelectionRange(caret,caret)}
 }
 if(stars&&$('#stars-'+current)){$('#stars-'+current).value=stars;$('#comment-'+current).value=comment}
 renderTask()
 if(dual){feed();pool()}
 $('#sender').setAttribute?.('aria-busy',String(!!thinking))
}
let pollTimer,polling=false
function pollSoon(delay=1000){
 clearTimeout(pollTimer)
 if((!s?.role&&s?.stage!=='negotiating')||s.stage==='locked'||(s.live&&s.role==='requester'&&s.stage==='idle'))return
 pollTimer=setTimeout(sync,delay)
}
async function sync(){
 if(polling||(!s.role&&s.stage!=='negotiating')||s.stage==='locked')return
 if(busy||document.hidden)return pollSoon(1700)
 polling=true
 const before=s
 try{
  const data=await api('state?since='+encodeURIComponent(s.revision+':'+(s.epoch??0))+(s.live?'&wait=1&visible=1':''))
  $('#syncState').hidden=true
  if(s===before&&!busy&&!data.unchanged){
   if(data.live&&data.role==='helper'&&data.stage==='idle'&&s.stage!=='idle')noticeText='上一份邀请已结束，正在等待新单。'
   s=data.role||!before.role?data:{role:'guest',stage:'locked'}
   render()
  }
 }catch(e){
  if(e.name==='AbortError')return
  $('#syncState').hidden=false
  $('#syncState').textContent='正在重新连接，恢复后会自动更新。'
 }finally{polling=false;pollSoon(s.stage==='negotiating'?130:s.live?($('#syncState').hidden?150:2200):finished()?4000:1300)}
}
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden){channel?.abort();pollSoon(0);return}
 if(s?.live&&s.role==='helper'){
  channel?.abort()
  fetch(liveRoot+'api/live-away',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json','X-Live-Key':localStorage.getItem(liveSlot)},body:'{}'}).catch(()=>{})
 }
})

function drawer(title,html){
 $('#drawerTitle').textContent=title
 $('#details').innerHTML=html
 if(!$('#drawer').open)$('#drawer').showModal()
 $('#drawer').scrollTop=0
}
function profile(id){
 const p=person(id),m=match(id),r=rules(id),{maxMeters:[dLo,dHi],min:[mLo,mHi]}=campus.ruleLimits
 const option=(v,label)=>`<option value="${v}" ${String(r.heavy?1:0)===v?'selected':''}>${label}</option>`
 drawer('虚拟同学档案',`<div class="row">${avatar(id,64,true)}<h2>${p.name}</h2><span class="badge">${p.trait}</span></div>
 <div class="box">${line('所在园区',p.area+' · 楼栋保密')}${line('空闲',p.free.join('–'))}${line('互助意愿',p.willingness)}${line('历史履约信用',p.credit+' / 100')}</div>
 <div class="row"><h3>接单规则</h3><span class="spacer"></span><small>${s.role?'本单规则':'可调整'}</small></div>
 <fieldset class="box rule" ${s.role?'disabled':''}>
 <label class="row">顺路距离上限<span><input id="rule-maxMeters" type="number" min="${dLo}" max="${dHi}" step="50" value="${r.maxMeters}"> m</span></label>
 <label class="row">最低积分门槛<input id="rule-min" type="number" min="${mLo}" max="${mHi}" value="${r.min}"></label>
 <label class="row">接重物 / 多份<select id="rule-heavy">${option('1','可以携带')}${option('0','不接')}</select></label>
 ${s.role?'':btn('saveRule','保存并重新初筛','outline',id)}
 <small>只有符合规则的需求才会发给同学。</small></fieldset>
 ${m?`<div class="box">${line('本次估算',m.meters+' m · 最早 '+m.earliest)}${line('初筛',m.pass?'通过':m.reasons.join('、'))}${m.withdrawn?line('状态','已退出本单'):m.declined?line('状态','已婉拒'):''}</div>`:'<small>暂无互助请求</small>'}`)
}
function protocol(){
 drawer('协商与履约记录',`<div class="row"><b>互助消息 · ${s.messages.length} 条</b>
 <span class="spacer"></span>${btn('download','导出本单','link')}</div>
 <div class="row file-links"><a class="link" href="${root}api/protocol.md" download="带饭互助消息协议.md">下载接入说明</a>
 <a class="link" href="${root}api/schema" download="A2A.schema.json">下载消息格式</a></div>
 <p>匿名提案 → 按个人条件初筛 → 核对接单条件 → 商议积分 → 成交后获取路线 → 取餐送达 → 确认收餐并自动结算 → 互评；放弃、换人、撤单同样以标准消息记录。</p>
 <small>按北京时间显示。点开任一条记录即可验真，导出文件保留原始内容。</small>
 <div>${s.messages.map(messageRow).reverse().join('')||'本单尚未发出消息'}</div>`)
}
async function showHistory(){
 const {stats:st,records}=await api('history')
 drawer('历史互助单',`<div class="stats">${[['归档',st.total+' 单'],['履约率',st.fulfillmentRate+'%'],['累计互助',st.totalUnits+' 积分'],['平均评分',st.averageStars??'—']].map(([k,v])=>`<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
 <div class="row"><small>完成 ${st.completed} · 撤销 ${st.cancelled} · 仅记录餐食、时间与积分，不含位置</small><span class="spacer"></span>${btn('download','导出当前单日志','link')}</div>
 ${records.some(r=>r.simulation)?'<small>模拟演练不计入统计。</small>':''}<div class="records">${records.map(r=>`<div class="box"><div class="row"><b>${r.simulation?'模拟 · ':''}${esc(r.meal)}</b><span class="badge ${r.status==='completed'?'':'muted'}">${r.status==='completed'?'已完成':'已撤销'}</span><span class="spacer"></span><small>${new Date(r.closed).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}</small></div>
 ${line(r.status==='completed'?'带饭同学':'撤销原因',r.status==='completed'?(r.helper?person(r.helper).name:'—')+' · '+r.units+' 积分 · '+(Object.values(r.stars).map(x=>icon('star')+x).join(' ')||'未互评'):esc(r.reason||'—'))}
 ${line('互助记录',r.messageCount+' 条')}
 ${btn('download','下载该单完整记录','link',r.trace)}</div>`).join('')||'<small>还没有归档的互助单。完成或撤销后会自动出现在这里。</small>'}</div>`)
}
async function resetAsk(){
 const {stats:st}=await api('history')
 const live=cancellable.includes(s.stage)||['delivery','settle','review'].includes(s.stage)
 drawer('重新开始',`${notice('重置不会静默丢数据：进行中的单先按规则收尾并写入历史，再开始新单。')}
 <div class="box">${line('当前阶段',stages[s.stage][1])}${line('处理方式',s.stage==='review'?'已结算，按完成归档':live?'撤单归档，冻结积分退回':'无进行中的单')}${line('历史归档',st.total+' 单')}</div>
 <label class="row check"><input type="checkbox" id="clearHistory"> 同时清空历史（服务端自动保留一份备份）</label>
 ${btn('resetConfirm','确认重置')}`)
}
function askExit(kind){
 const [title,text,label]={
  withdraw:['带饭方放弃接单','你的豚豚会通知发单方并退出本单；已冻结的积分全部退回，已共享的位置失效，其余通过初筛的同学会被重新询问。','确认放弃'],
  rematch:['发单方换人重派','当前带饭同学会收到改派通知；冻结积分退回，位置授权作废，按最新规则重新询问其他同学。','确认换人'],
  cancel:['撤销互助单','所有候选与带饭同学都会收到撤单通知，冻结积分全部退回，本单作为“已撤销”写入历史。','确认撤单']
 }[kind]
 drawer(title,notice(text)+btn('exec',label,'primary',kind)+btn('close','再想想','link'))
}
document.addEventListener('input',e=>{
 if(e.target.id!=='text')return
 draft=e.target.value;hint=''
 if($('#meal-hint'))$('#meal-hint').hidden=true
 const t=$('#handoff')
 if(t)t.textContent=handoffText()
 checkDraft()
})
document.addEventListener('change',e=>{
 if(!preview||!['priceMode','autoBudget','buyerStyle'].includes(e.target.id))return
 if(e.target.id==='autoBudget'){
  buyer.cap=e.target.value
 }else if(e.target.id==='priceMode')buyer.mode=e.target.value
 else buyer.style=e.target.value
 const tip=$('#meal-offer .meal-auto small')
 const cap=Number(buyer.cap??preview.task.budget)
 if(!Number.isInteger(cap)||cap<1||cap>preview.task.budget){
  tip.textContent='请先核对自动成交上限'
  $('.meal-validation').textContent='请输入 1 到 '+preview.task.budget+' 之间的整数。'
  return
 }
 tip.textContent=buyer.manual?'成交前由双方确认':'上限 '+(buyer.cap??preview.task.budget)+' 分 · 成交前 3 秒可撤销'
 $('.meal-validation').textContent=''
})
async function askMeal(mode,input){
 const res=await fetch('/saig26/ai/11',{method:'POST',headers:{'Content-Type':'application/json'},
   body:JSON.stringify({text:mode+'\n'+input,consent:true}),signal:AbortSignal.timeout(12000)})
 if(res.status===422)throw Object.assign(new Error('请只用虚拟菜单、园区和积分，去掉私人信息或菜单外的内容。'),{invalid:true})
 if(!res.ok)throw Error('助手暂时未连接')
 const data=await res.json()
 if(!data.model)throw Error('未收到 AI 助手结果')
 return data
}
async function arrange(){
 busy=true
 try{
 const raw=draft.trim(),text=raw.normalize('NFKC').replace(/[\s\u200b-\u200f\ufeff]/g,'')
 hint=''
 if(!text)return hint='先告诉我想带什么饭吧。'
 if(/微信|支付宝|现金|转账|扫码|银行卡|付款码|支付|红包|人民币|[¥￥元块$]/.test(text))return hint='只支持 1–50 虚拟积分，请移除真实支付信息。'
 if(/[A-Za-z@<>]|[0-9零〇一二两三四五六七八九幺]{4}|学生|学号|姓名|手机|电话|联系|宿舍号|寝室|房间|室|我叫|我是|身份证|邮箱|收件人|私信/.test(text))return hint='请移除身份、联系方式或房间号，只用虚拟资料。'

 if(aiOnline())thinking='AI 正在理解餐食、时间、地点和预算…'
 render()
 let data
 try{
  if(!aiOnline())throw Error()
  data=await askMeal('带饭判断',raw)
  if(data.cancelled)return hint='已取消，没有发送互助需求。'
  if(data.needs?.length){
   const examples={'取餐点':'如北苑一食堂','餐食':'如鸡腿饭','楼栋':'如桂园4栋','送达时间':'如12:15前','虚拟积分':'1–50 积分','备注':'保留不冲突的 1–3 项'}
   const [key]=data.needs
   return hint='请补充或明确'+data.needs.join('、')+(data.needs.length===1?'（'+examples[key]+'）':'')+'。其余内容已保留。'
  }
  if(!data.result||!['综合','顺路','尽快','信用','省积分'].includes(data.priority))throw Error()
 }catch(err){
  if(err.invalid)return hint=err.message
  // Only a full, independently valid local sentence can continue when the cloud is unavailable.
  try{await api('preview',{text:raw})}catch(ex){
   if(!aiOnline())return hint=ex.message

   return hint='AI 暂不可用，原话已保留。请稍后重试，或用虚拟菜单中的标准说法。'
  }
  data={result:raw,priority:'综合',ceiling:false}
 }
 const issue={revision:s.revision,text:data.result,handoff:data.ceiling?'budget':'fixed'}
 let plans=[]
 if(data.model){
  const {task,matches}=await api('screen',issue)
  if(matches.length){
   // 模型接口每批最多 24 个匿名编号。优先比较更顺路的可用候选，映射回真实档案编号。
   const shortlist=matches.slice().sort((a,b)=>a.meters-b.meters||person(b.id).credit-person(a.id).credit||a.earliest.localeCompare(b.earliest)).slice(0,24)
   thinking='AI 正在比较 '+shortlist.length+' 位同学的路程、信用和时间…'
   render()
   const rows=shortlist.map((m,i)=>{
    const p=person(m.id)
    return [i+1,m.meters,m.earliest,p.credit,rules(m.id).min,['顺路就好','看行程','很乐意'].indexOf(p.willingness)]
   })
   try{
    const decision=await askMeal('顺路推荐',JSON.stringify([data.priority,data.ceiling,task.budget,task.deadline,rows]))
    if(Array.isArray(decision.plans))plans=decision.plans.flatMap(p=>{
     const candidate=shortlist[Number(p.id?.slice(1))-1]
     return candidate?[{...p,id:candidate.id}]:[]
    })
   }catch{ /* 服务端会按距离、信用和时间重新排序。 */ }
  }
 }
 s=await api('send',{...issue,mode:mode()==='requester'?'self':'demo',cloud:!!data.model,plans})
 pollSoon()
 }catch(ex){hint=ex.message}
 finally{busy=false;thinking='';render()}
}

document.addEventListener('click',async e=>{
 const button=e.target.closest('button[data-do]')
 if(!button||busy)return
 const {do:action,value}=button.dataset
 let endpoint='action',body={action}
 switch(action){
  case 'close':return $('#drawer').close()
  case 'tab':tab=value;return pool()
  case 'person':return profile(value)
  case 'menu':return drawer('虚拟菜单',`<h3>餐食</h3><p>${campus.meals.join('、')}</p><h3>取餐点</h3><p>${campus.halls.join('、')}</p><h3>送达园区 · 1 至 12 栋</h3><p>${campus.gardens.join('、')}</p><h3>可选备注</h3><p>${campus.notes.join('、')}</p><h3>时间写法</h3><p>12:15、12点15、十二点半、一点一刻（未写时段的 1–6 点按下午）</p>`)
  case 'private':{
   const t=s.task
   if(!t)return drawer('发单方私有任务卡','<small>还没有生成互助单。</small>')
   return drawer('发单方私有任务卡',`<div class="box">${line('餐食',t.meal)}${line('取餐点',t.pickup||'保密')}${line('送达',t.destination||'保密')}${line('截止',t.deadline)}${line('预算',t.budget+' 积分')}${line('备注',t.remarks.join('、')||'无')}</div>`)}
  case 'sample':draft=examples[++sample%examples.length];hint='';return render()
  case 'copy':{
   const link=invite(value)
   try{await navigator.clipboard.writeText(link);button.textContent='链接已复制'}catch{
    drawer('复制邀请链接','<p>仅供对应手机加入一次，请勿公开转发。</p><textarea readonly id="joinLink"></textarea>')
    $('#joinLink').value=link;$('#joinLink').select()
   }
   return
  }
  case 'refreshInvites':endpoint='refresh-invites';body={};break
  case 'retry':return enterCampus('resume')
  case 'alerts':return setAlerts()
  case 'testPush':return testAlerts()
  case 'practice':endpoint='practice';body={};break
  case 'side':if(s.role!==value)return enterCampus(value);return
  case 'switch':
   if(s.live){
    busy=true
    try{
     if(s.role==='helper')await liveApi('session',{role:'requester'})
     channel?.abort();single=false
     s=await apiDemoState()
     render()
    }catch(e){error(e.message)}finally{busy=false}
    return
   }
   if(s.role){endpoint='reset';body={};break}
   if(single){single=false;return render()}
   endpoint='pair';body={};break
  case 'mine':
   if(s.role==='guest'||finished())sessionStorage.removeItem(deviceSlot)
   return enterCampus('resume')
  case 'download':{
   const data=await api('protocol-log.json'+(value?'?trace='+encodeURIComponent(value):''))
   const link=document.createElement('a')
   link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
   link.download='互助协议记录.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000)
   return
  }
  case 'protocol':return protocol()
  case 'history':return showHistory().catch(ex=>error(ex.message))
  case 'resetAsk':return resetAsk().catch(ex=>error(ex.message))
  case 'ask':return askExit(value)
  case 'message':
   selected=s.messages[Number(value)]
   drawer('消息验真',btn('protocol','全部消息','link')+line('事项',labels[selected.msg_type])+'<p>'+summarize(selected)+'</p><details><summary>查看完整校验值</summary><code class="proof">'+selected.signature+'</code></details><pre hidden></pre>'+btn('validate','核对本条记录'))
   $('#details pre').textContent=JSON.stringify(selected,null,2)
   return
  case 'validate':
   try{await api('validate',selected);button.innerHTML=icon('check')+'结构与摘要校验通过'}catch{button.textContent='校验未通过'}
   return
  case 'reset':
  case 'resetConfirm':
  case 'back':
   if(action!=='back'){sample=0;draft=examples[0]}
   else if(s.task?.pickup){
    const t=s.task
    draft=`从${t.pickup}带份${t.meal}到${t.destination}，${t.deadline}前，${t.budget}积分 ${t.remarks.join('、')}`
   }
   hint='';$('#people').open=false
   endpoint='reset';body=action==='resetConfirm'&&$('#clearHistory')?.checked?{clearHistory:true}:{};tab='all';break
  case 'assistMeal':{
   button.disabled=true
   button.textContent='正在整理…'
   const text=draft,answer=await previewSpeech(draft)
   if(text===draft&&button.isConnected){
    button.disabled=false;button.textContent='用 AI 整理虚拟需求'
    $('#meal-hint').hidden=false;$('#meal-hint').textContent=answer
   }else if(proposedMeal&&$('#meal-hint'))$('#meal-hint').hidden=true
   return
  }
  case 'denyMeal':return checkDraft(0)
  case 'useMeal':{
   if(!proposedMeal||proposedMeal.stamp!==previewSeq||proposedMeal.original!==draft.trim())return checkDraft(0)
   const field=$('#text');field.value=proposedMeal.line
   field.dispatchEvent(new Event('input',{bubbles:true}));return
  }
  case 'parse':return value==='review'||s.live||s.role?checkDraft(0):arrange()
  case 'toggleBuyer':{
   buyer.manual=!buyer.manual
   remember('manual',buyer.manual)
   const open=$('#meal-offer details').open
   $('#meal-offer').innerHTML=mealForm(preview.task)
   $('#meal-offer details').open||=open
   $('#meal-offer .auto-knob').focus({preventScroll:true})
   return
  }
  case 'toggleHelper':{
   const cur=s.conditions?.min??1, manual=!s.conditions?.manual
   const minimum=Number($('#minPoints')?.value??cur)
   if(!manual && (!Number.isInteger(minimum)||minimum<1||minimum>50)){
    error('启用自动接单前，请先把起点设为 1 到 50 的整数。')
    return
   }
   endpoint='conditions'
   body={conditions:{min:manual?cur:minimum,manual,consent:true}}
   break
  }
  case 'authorize':{
   let auth
   try{auth=mandate()}catch(e){$('.meal-validation').textContent=e.message;return}
   endpoint='send';body={text:preview.text,handoff:$('#priceMode').value,mode:s.role?'self':'demo',cloud:false,plans:[],mandate:auth}
   break
  }
  case 'conditions':endpoint='conditions';body={conditions:{min:Number($('#minPoints').value),manual:$('#manualHelper').checked,consent:true}};break
  case 'approve':case 'pause':case 'undo':body.role=value;break
  case 'accept':case 'decline':
   body.id=value
   if(action==='accept')Object.assign(body,{units:s.suggestion.units,arrival:s.suggestion.arrival})
   break
  case 'confirm':body.role=value;body.step=s.stage;break
  case 'picked':case 'delivered':body.role='helper';break
  case 'exec':body={action:value,role:value==='withdraw'?'helper':'requester'};break
  case 'saveRule':endpoint='student-rule';body={id:value,maxMeters:Number($('#rule-maxMeters').value),min:Number($('#rule-min').value),heavy:$('#rule-heavy').value==='1'};break
  case 'review':body.role=value;body.comment=$('#comment-'+value).value;body.stars=Number($('#stars-'+value).value);break
 }
 busy=true
 try{
  s=await api(endpoint,{revision:s.revision,...body})
  if(endpoint==='reset'&&single&&!s.role)return enterCampus('resume')
  if(s.live){
   noticeText=body.action==='decline'?'已婉拒，豚豚会继续帮你留意下一单。':body.action==='withdraw'?'已退出本单，正在等待新单。':''
   channel?.abort();pollSoon(0)
  }
  if(s.stage==='locked'&&['decline','withdraw'].includes(body.action)){
   s.exit=body.action==='decline'?'已婉拒这单':'已退出本单，冻结积分已退回'
  }
  $('#error').hidden=true
  render()
  if(action==='saveRule')profile(value)
  else if(['exec','resetConfirm'].includes(action)&&$('#drawer').open)$('#drawer').close()
  if(action==='authorize'){preview=null;buyer.cap=null}
  if(endpoint==='conditions'&&s.conditions){
   if(s.role==='helper')remember('helper',s.conditions)
   if(action==='conditions')$('#alertOrder').textContent='接单条件已保存'
   else $('#runner .auto-knob')?.focus({preventScroll:true})
  }
  if(endpoint==='pair'||s.stage==='negotiating')pollSoon(0)
 }catch(ex){if(action==='authorize')$('.meal-validation').textContent=ex.message;else error(ex.message);pollSoon()}finally{busy=false}
})

async function apiDemoState(){
 await openDesk()
 const r=await fetch(root+'api/state',{headers:deskKey?{'X-Room-Key':deskKey}:{}})
 if(!r.ok)throw Error('演示暂不可用')
 return r.json()
}
async function init(){
 $('#brand').innerHTML='<img class="codex-brand-icon" src="./tuntun-192.png" width="36" height="36" alt="">豚豚互助'
 const ticket=globalThis.location?.hash.slice(1).match(/^join=([a-f0-9-]{36})$/)?.[1]
 campus=await api('campus')
 if(ticket){
  try{s=await api('join',{ticket,conditions:helperTerms()})}catch(ex){s=await api('state');if(!s.role||s.role==='guest')s={stage:'locked',role:'guest'};error(ex.message)}
  window.history.replaceState(null,'',location.pathname)
 }else if(globalThis.location?.search.includes('mode=campus')||(!displayKey()&&single)){
  return enterCampus('resume')
 }else{
  if(!displayKey()||globalThis.localStorage?.getItem(deskSlot))await openDesk()
  s=await api('state')
  if(single&&!s.role){
   sessionStorage.removeItem(deviceSlot)
   return enterCampus('resume')
  }
 }
 render()
 pollSoon()
}
init().catch(e=>error(e.message))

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
