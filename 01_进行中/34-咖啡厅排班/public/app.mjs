import './dialogue.js';
import {commands,largeMode,speak,stopSpeak,listen} from './access.mjs'
import {parseCommand,targetDay,clean,explicitWindow} from './commands.mjs'
import {centsFor,money,hourlyCents,clockText} from './billing.mjs'
const $=s=>document.querySelector(s)
const main=$('#main'),panel=$('#panel')
const hasLocation=typeof window!=='undefined'&&Boolean(window.location)
const urlParams=new URLSearchParams(hasLocation?window.location.search:'')
const rawRole=urlParams.get('role')
const rawView=urlParams.get('view')
const isEmbed=urlParams.has('embed') && (rawRole==='manager'||rawRole==='partner')
const viewMode=!hasLocation?'manager':rawRole==='partner'?'partner':rawRole==='manager'?'manager':rawView==='split'||!rawRole?'split':'manager'
const partnerTabs=[['我的班表','calendar'],['培训与打卡','book'],['工时明细','clock']]
const partnerCmds=['播报我的今日班次','查看今日排班','我的下一班请假','开始培训','上岗打卡','暂停休息','继续上岗','下岗结算','朗读计时','查看工时']
if(typeof document!=='undefined'&&document.body?.classList){
  document.body.classList.add('mode-'+viewMode)
  if(isEmbed)document.body.classList.add('is-embed')
}
const paths={
  store:'M3 10l2-7h14l2 7M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M5 13v8h14v-8M10 21v-5h4v5',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0',
  split:'M3 4h18v16H3zM14 4v16',
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4v4m-7-1v1m7-7v.1',
  keys:'M2 5h20v14H2zM6 9h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M6 12h.2m3.8 0h.2m3.8 0h.2m3.8 0h.2M8 15h8',
  expand:'M14 3h7v7m0-7-9 9M10 5H3v16h16v-7',
  calendar:'M4 5h16v16H4z M4 10h16M8 3v4m8-4v4M8 14h1m4 0h2m-7 3h1',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v6l4 2',
  people:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21a7 7 0 0 1 14 0M17 5q6 3 0 7m1 3q4 1 4 6',
  mic:'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0m-7 7v4m-3 0h6',
  plus:'M12 5v14M5 12h14',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',close:'M5 5l14 14M19 5 5 19',
  spark:'M10 4Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 4ZM19 2v6m-3-3h6',
  check:'M3 5l9-3 9 3v6q0 7-9 11-9-4-9-11zM8 12l3 3 5-6',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4zM10 20q2 2 4 0',
  sound:'M3 9v6h5l5 5V4L8 9ZM16 8q4 4 0 8m3-11q7 7 0 14',
  robot:'M3 8h18v12H3zM12 4v4M10 4h4M1 12v4m22-4v4M8 12v2m8-2v2m-6 3h4',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  noon:'M2 17h20M5 20h14M6 14a6 6 0 0 1 12 0M12 3v2M3 7l2 2m16-2-2 2',
  moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z'
}
const icon=n=>n?'<svg class="icon" stroke-width="1.65" aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[n]+'"/></svg>':''
const btn=(cmd,label,cls='',ic='',attrs='')=>`<button class="${cls}" data-do="${cmd}" ${attrs}>${icon(ic)}${label}</button>`
const pad=n=>String(n).padStart(2,'0')
const time=m=>pad(Math.floor(m/60))+':'+pad(m%60)
const stamp=(ms,detail=false)=>new Date(ms+28800000).toISOString().slice(detail?0:11,detail?23:19).replace('T',' ')
const duration=clockText
const billedTime=ms=>duration(ms)+(ms%1000?'.'+String(ms%1000).padStart(3,'0'):'')
const exactDuration=ms=>`<data value="${ms} 毫秒">${billedTime(ms)}</data>`
const period=s=>s.start<780?0:s.start<1020?1:2
const range=s=>time(s.start)+'–'+time(s.end)
const tabs=[['排班工作台','calendar'],['培训与上岗','book'],['工时台账','clock'],['员工档案','people']]
const dayNames=[...'一二三四五六日']
const month=d=>Number(d.slice(5,7))+'月'+Number(d.slice(-2))+'日'
const dateName=d=>month(d)+' 周'+dayNames[(new Date(d).getUTCDay()+6)%7]
const at=(s,m)=>Date.parse(s.day+'T00:00:00+08:00')+60000*m
const empParam=Number(urlParams.get('emp'))
const demoId=Number.isInteger(empParam)&&empParam>=1&&empParam<=20?empParam:1
let state,date,page=0,scope='week',who=viewMode==='manager'?19:demoId,ref=0,rec,toast,busy=false,polling=false
let automatic=false,feedback='',pendingCommand,showResult=false
const partnerId=()=>viewMode==='manager'?demoId:who
const keyHint='Tab 切换，Enter 操作，Escape 止读'
const now=()=>state.now+Math.floor(performance.now()-ref)
const employee=id=>state.employees.find(e=>e.id===id)
const person=()=>employee(who)||state.employees[0]
const shift=id=>state.slots.find(s=>s.id===id)
const active=()=>state.sessions.find(t=>t.employeeId===who&&!t.endedAt)
const linked=s=>state.sessions.find(t=>t.shiftId===s.id)
const current=()=>state.slots.find(s=>s.employeeId===who && at(s,s.start)<=now() && now()<at(s,s.end) && !linked(s))
const visible=()=>state.slots.filter(s=>scope==='week'||s.day===date).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start||a.robot-b.robot)
const ready=e=>e.training.every(Boolean)
const running=t=>t.segments.at(-1)[1]===null
const elapsed=t=>t.segments.reduce((sum,[a,b])=>sum+Math.max(0,(b??Math.min(t.limit,now()))-a),0)
const mode=t=>t.shiftId?state.robots[t.robot]:'模拟上岗'
const displayName=name=>String(name??'').replace(/同胞\d{2}-/g,'')
const esc=v=>displayName(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const latestReplace=s=>(state.events??[]).find(ev=>ev.type==='leave_filled'&&ev.shiftId===s.id&&ev.toEmployeeId===s.employeeId)
const timerText=()=>{
  const p=person(),t=active()
  return (p?.name??'')+'，'+(t?mode(t)+(running(t)?'计时中':'已暂停')+'，有效时长 '+duration(elapsed(t))+'，'+(t.shiftId?'预计':'试算')+money(centsFor(elapsed(t)))+'元':'当前未上岗')
}
function say(text) {
  try{
    speak(window,text).onerror=e=>{
      if(!['canceled','interrupted'].includes(e.error))announce('朗读不可用，请检查中文语音包',false)
    }
  }catch(error){announce(error.message,false)}
}
function announce(text,read=true) {
  clearTimeout(toast)
  text=displayName(text)
  const el=panel.open?$('#message'):$('#status')
  if(!el)return
  el.textContent=text
  toast=setTimeout(()=>el.textContent='',8000)
  if(read&&automatic){
    try{speak(window,text).onerror=e=>{
      if(!['canceled','interrupted'].includes(e.error))el.textContent=text+'（朗读不可用）'
    }}catch(error){el.textContent=text+'。'+error.message}
  }
}
function apiPath(path){
  if(viewMode!=='partner')return './api/'+path
  const sep=path.includes('?')?'&':'?'
  return './api/'+path+sep+'role=partner&emp='+who
}
async function api(path,method='GET',body,signal) {
  const send=globalThis.SaigEnterprise?.authorizedFetch||fetch
  const r=await send(path.startsWith('qrcode?')?'./api/'+path:apiPath(path),{signal,method,headers:{'Content-Type':'application/json',...(method==='GET'?{}:{'Idempotency-Key':globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random()})},body:JSON.stringify(body)})
  const data=await r.json()
  if(!r.ok) throw Error(data.error||'操作未完成，请重试')
  return data
}
async function load(day=date) {
  state=await api('state'+(day?'?date='+day:''))
  if(state.signedRole&&hasLocation){
    if(state.signedRole!==viewMode){
      const role=state.signedRole
      location.replace('./?role='+role+(role==='partner'?'&emp='+state.employees[0].id:''))
      return
    }
    const roles=$('#roles')
    if(viewMode==='partner')roles.textContent='个人工作台'
    else if(!roles.querySelector(':scope > #qrBtn'))roles.innerHTML=btn('qr','手机扫码','qr-trigger plain','qr','id="qrBtn" aria-haspopup="dialog"')
  }
  ref=performance.now()
  date=day||state.today
  if(viewMode==='partner'&&state.employees.length){
    who=state.employees[0].id
  }
}
function stopListening(){window.ShopTalk.close('shift');if(rec){rec.onend=rec.onresult=rec.onerror=null;rec.abort();rec=null}}
function close(){stopListening();panel.close()}
function dialog(title,html) {
  stopListening()
  clearTimeout(toast)
  if($('#status'))$('#status').textContent=''
  panel.innerHTML=`<div class="spread"><h2 id="dialogTitle">${title}</h2>${btn('close','','plain','close','aria-label="关闭"')}</div>
  <div class="stack">${html}</div><div id="message" role="status" aria-live="polite" aria-atomic="true"></div>`
  if(!panel.open) panel.showModal()
  panel.scrollTop=0
  panel.querySelector('button').focus()
  keyboardHints(panel)
  if(automatic && !['我的班次','排班助手','排班建议'].includes(title))say(title+'。'+(panel.querySelector('.stack')?.innerText??''))
}
if(panel)panel.oncancel=stopListening
function eventsStrip(){
  const list=(state.events??[]).slice(0,4)
  return `<section class="card pad stack events-strip" aria-label="出勤与补位动态">
    <h2>${icon('bell')}出勤与补位动态</h2>
    ${list.length?`<ul class="events-list">${list.map(ev=>`<li class="ev-${esc(ev.type)}"><strong>${stamp(ev.at)}</strong><span>${esc(ev.summary)}</span></li>`).join('')}</ul>`:'<p class="muted">确认出勤或请假补位后，最新安排会显示在这里。</p>'}
  </section>`
}
function printedWeek(list,days){
  const byDay=days.map(day=>`<tr><th scope="row">${dateName(day)}</th>${state.robots.map((name,robot)=>{
    const slots=list.filter(s=>s.day===day&&s.robot===robot)
    return '<td>'+slots.map(s=>`<div><span>${range(s)}</span><b>${esc(employee(s.employeeId)?.name||'待补岗')}${s.confirmed?' ✓':''}</b></div>`).join('')+'</td>'
  }).join('')}</tr>`).join('')
  return `<section class="print-agenda"><h1>暖屿咖啡 · 远程上岗班表</h1><p>${days[0]} 至 ${days.at(-1)}　北京时间　·　虚拟演示员工</p>
    <table><thead><tr><th scope="col">日期</th>${state.robots.map(r=>'<th scope="col">'+esc(r)+'</th>').join('')}</tr></thead><tbody>${byDay}</tbody></table>
    <p>共 ${list.length} 班　·　待补岗 ${list.filter(s=>!s.employeeId).length} 班　·　✓ 表示已确认出勤</p><p>${esc(state.announcement)}</p></section>`
}
function schedule(){
  const list=visible(),vacant=list.filter(s=>!s.employeeId).length
  const days=scope==='week'?state.days:[date]
  const stats=[['已排班次',(list.length-vacant)+' / '+list.length],['排班人数',new Set(list.map(s=>s.employeeId).filter(Boolean)).size],['本周冲突',state.stats.conflicts]]
  if(vacant)stats.push(['待补岗',vacant])
  const year=days[0].slice(0,4),lastYear=days.at(-1).slice(0,4)
  const title=scope==='week'?month(days[0])+' – '+(year===lastYear?'':lastYear+'年')+month(days[6]):dateName(date)
  const hero=`<section class="hero" aria-label="排班概览">
    <div class="hero-title"><p>${icon('calendar')}${state.today.slice(0,4)} 年 ${dateName(state.today)}</p>
    <h1>远程上岗排班</h1></div>
    <dl class="stats">${stats.map(([t,n])=>`<div><dt>${t}</dt><dd>${n}</dd></div>`).join('')}</dl></section>`
  const tools=`<div class="spread actions"><div class="row dater">${btn('prev','','plain','left','aria-label="上一'+(scope==='week'?'周':'天')+'"')}<h2><span class="${year===lastYear&&year===state.today.slice(0,4)?'current-year':''}">${year}年</span>${title}</h2>${btn('next','','plain','right','aria-label="下一'+(scope==='week'?'周':'天')+'"')}${btn('todayDate','今天','small')}</div>
    <div class="switch" role="group" aria-label="日期范围">${['week','day'].map((v,i)=>btn(v,i?'日视图':'周视图','','','aria-pressed="'+(scope===v)+'"')).join('')}</div>
    <div class="row operations">${btn('add','添加班次','','plus')}${btn('generate','智能排班','primary','spark')}</div></div>`
  const legend=`<div class="spread legend"><div class="row">${state.periods.map((p,i)=>`<span class="legendItem t${i}">${icon(['sun','noon','moon'][i])}${p} <span>${['09:00–12:00','13:00–16:00','17:00–20:00'][i]}</span></span>`).join('')}</div>${btn('read','朗读排班','plain','sound')}</div>`
  const table=`<a class="skip" href="#afterBoard">跳过班表</a><div class="scroll" role="region" aria-label="班表，选择班次可请假或调整"><table class="${scope}"><caption class="sr">${title}，北京时间，均为虚拟演示员工</caption>
  <thead><tr><th scope="col">机器人岗位</th>${days.map(d=>`<th scope="col" class="${d===state.today?'today':''} ${d===date?'selected':''}">${btn('date:'+d,'周'+dayNames[state.days.indexOf(d)]+' <b>'+Number(d.slice(-2))+'</b>','plain','','aria-label="'+dateName(d)+'，查看当日班表" '+(d===state.today?'aria-current="date"':''))}</th>`).join('')}</tr></thead><tbody>
  ${state.robots.map((r,i)=>`<tr><th scope="row"><span class="bot b${i}">${icon('robot')}</span>${r}</th>${days.map(d=>{
    const slots=list.filter(s=>s.day===d&&s.robot===i)
    return `<td class="${d===state.today?'today':''} ${d===date?'selected':''}"><div class="slots">${slots.map(s=>{
      const e=employee(s.employeeId),p=period(s),label=e?displayName(e.name):'待补岗'
      const custom=s.start!==540+240*p||s.end!==720+240*p
      const replaced=latestReplace(s)
      const statusLabel=(s.confirmed?' 已确认出勤':'')+(replaced?' 已由 AI 自动补位':'')
      const badges=(s.confirmed?'<span class="slot-badge">已确认</span>':'')+(replaced?'<span class="slot-badge">AI 补位</span>':'')
      const text=dateName(d)+' '+r+' '+range(s)+' '+(e?e.name+' 虚拟演示员工':label)+statusLabel
      const cls='slot t'+p+(!e?' empty':'')+(s.confirmed?' is-confirmed':'')+(replaced?' is-replaced':'')
      return btn('slot:'+s.id,`<span class="${scope==='day'||custom?'':'compact-time'}">${range(s)}</span><span>${esc(label)}</span>${badges}`,cls,['sun','noon','moon'][p],`aria-label="${esc(text)}" title="${esc(text)} · Enter 详情"`)
    }).join('')||'无班次'}</div></td>`
  }).join('')} </tr>`).join('')}</tbody></table></div>`
  return printedWeek(list,days)+hero+requestList(true)+aiCard()+(feedback?`<p class="feedback">${esc(feedback)}</p>`:'')+tools+
    '<section class="card board" aria-label="排班表">'+legend+table+'</section>'+
    `<div class="spread notice" tabindex="-1" id="afterBoard"><span>${icon('bell')} 排班公告　${esc(state.announcement)}</span>${btn('announce','编辑公告','plain')}</div>`+eventsStrip()+`<div class="row">${btn('calendar','当月日历','soft','calendar')}${btn('printCafe','打印班表')}</div>`
}
const tone={SCHEDULE_APPROVED:'ok',REBALANCE_REQUIRED:'warn',FATIGUE_GUARD_BLOCKED:'stop',REDLINE_BLOCKED:'stop'}
const percent=v=>Math.round(Number(v)*100)+'%'
const source=m=>m==='local-reasoning-engine'?'已按排班规则核对':'AI 排班建议'
const riskNames={
  TRAINING_INCOMPLETE:'培训未完成',SKILL_UNCERTIFIED:'岗位未认证',OUTSIDE_AVAILABILITY:'超出可工作时段',ON_LEAVE:'本班已请假',
  SHIFT_TOO_LONG:'单班超时',DOUBLE_BOOKED:'时段重叠',REST_GAP_SHORT:'休息不足',DAILY_HOURS_EXCEEDED:'单日超时',
  WEEKLY_HOURS_EXCEEDED:'单周超时',WEEKLY_NEAR_CAP:'接近周工时上限',NO_REST_DAY:'缺少休息日',CONSECUTIVE_DAYS:'连续上岗',
  ROBOT_DOUBLE_BOOKED:'岗位重叠',VACANT_SHIFT:'待补岗',ABSENCE_EVENT:'临时缺勤',RESIDUAL_CONFLICT:'仍有冲突',
  PERSONAL_FIELD:'涉及个人资料',ID_NUMBER:'疑似证件号',PHONE_NUMBER:'疑似手机号',PERSONAL_NUMBER:'疑似个人号码',
  PERSONAL_INFO_REQUEST:'涉及个人信息',DISRESPECTFUL_TERM:'用语需调整',NON_HONORIFIC_TERM:'称谓需调整'
}
const readable=text=>String(text).replace(/[A-Z]+(?:_[A-Z]+)+/g,key=>riskNames[key]??key)
const decisionName=key=>state.verdicts[key]?.replace('AI 裁决：','')??key
function coverageText(j){
  const c=j.coverage
  if(!c)return j.decision==='REDLINE_BLOCKED'?'已拦截，未调整班次':'请复核依据'
  return '核查 '+c.checked+' 班'+(c.targets?'，已找到接班人 '+(c.targets-c.unresolved)+' / '+c.targets+' 班':'')
}
const verdictText=j=>j?(j.overridden?j.final_label:j.verdict_label)+ '，'+coverageText(j)+'。'+readable(j.reasoning)+(j.auto_executed?'已执行重排。':j.recommended_swaps.filter(x=>x.to).map(x=>x.slot+' 建议改派 '+x.to.name).join('。')):'尚未进行 AI 裁决'
function verdict(j){
  if(!j)return ''
  const final=j.final_decision??j.decision,swaps=j.recommended_swaps??[]
  const adoptable=canAdopt(j),st=j.auto_executed?'已执行重排':j.needs_human_review?'需人工复核':j.overridden?'已人工复核':'已完成评估'
  return `<article class="verdict ${tone[final]}" aria-labelledby="verdictTitle">
  <div class="spread"><h3 id="verdictTitle" class="verdict-badge">${esc(j.overridden?j.final_label:j.verdict_label)}</h3>
    <div class="confidence">${esc(coverageText(j))}</div></div>
  <div class="row meta"><span class="tag">${source(j.model_source)}</span><strong>${st}</strong><span>${stamp(j.at,true).slice(0,16)}</span></div>
  ${j.overridden?`<p>原结论　${esc(j.verdict_label)}</p>`:''}
  <p>${esc(readable(j.reasoning))}</p>
  <h4>推理依据</h4><ul class="evidence">${j.evidence.map(v=>'<li>'+esc(readable(v))+'</li>').join('')}${(j.advisories??[]).map(v=>'<li>偏好提示　'+esc(v)+'</li>').join('')}</ul>
  ${j.risk_flags.length?'<p class="flags row" aria-label="风险标记">'+j.risk_flags.map(f=>'<span class="tag">'+esc(riskNames[f]??'请复核')+'</span>').join('')+'</p>':''}
  ${swaps.length?'<h4>'+(j.auto_executed?'重排明细':'推荐替换方案')+'</h4><ol class="swaps">'+swaps.map(x=>`<li><strong>${esc(x.slot)}</strong>　${esc(x.from?.name??'空位')} → ${x.to?esc(x.to.name)+'（匹配分 '+x.score+'）':'暂无合适人选'}<br><span class="muted">${x.reasons.map(esc).join('，')}${x.alternatives?.length?'。备选 '+x.alternatives.map(a=>esc(a.name)+' '+a.score).join('、'):''}</span></li>`).join('')+'</ol>':''}
  <p><strong>${j.auto_executed?'执行结果':'AI 建议'}</strong>　${esc(readable(j.suggested_action))}</p>
  ${j.overrides?.length?'<h4>人工覆写留痕</h4><ul>'+j.overrides.map(o=>`<li>${stamp(o.at,true).slice(0,16)} ${esc(o.operator)}<br>${esc(decisionName(o.from))} → ${esc(decisionName(o.to))}<br>理由　${esc(o.reason)}</li>`).join('')+'</ul>':''}
  <div class="row">${btn('aiAdopt:'+j.id,'一键智能重排','primary','spark',adoptable?'':'disabled')}${btn('aiOverride:'+j.id,'人工覆写并留痕','soft','check')}${btn('aiRead','朗读裁决','plain','sound')}</div>
  </article>`
}
function canAdopt(j){
  return j&&j.mode!=='swap'&&!j.auto_executed&&j.decision!=='REDLINE_BLOCKED'&&j.final_decision!=='REDLINE_BLOCKED'&&
    state.days.includes(j.input.day)&&(j.recommended_swaps.some(x=>x.to)||(j.mode==='swap'&&j.decision==='SCHEDULE_APPROVED'))
}
// 只统计当前班表。智能裁决及执行结果均由服务端返回。
function ruleBars(){
  const assigned=state.slots.filter(s=>s.employeeId),groups=new Map()
  for(const s of assigned){
    const key=s.employeeId+'-'+s.day
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(s)
  }
  const daily=[...groups.values()]
  const gaps=state.employees.flatMap(e=>{
    const times=assigned.filter(s=>s.employeeId===e.id).sort((a,b)=>at(a,a.start)-at(b,b.start))
    return times.slice(1).map((s,i)=>(at(s,s.start)-at(times[i],times[i].end))/60000)
  })
  const trained=state.employees.filter(ready).length
  const checks=[
    ['单班 ≤ 3 小时',state.slots.filter(s=>s.end-s.start<=180).length,state.slots.length],
    ['日工时 ≤ 6 小时',daily.filter(list=>list.reduce((n,s)=>n+s.end-s.start,0)<=360).length,daily.length],
    ['间隔 ≥ 1 小时',gaps.filter(m=>m>=60).length,gaps.length],
    ['培训准入 '+trained+'/'+state.employees.length,trained,state.employees.length],
    [state.stats.conflicts?state.stats.conflicts+' 班冲突':'零冲突',state.stats.total-state.stats.conflicts,state.stats.total]
  ]
  return `<div class="rules" id="aiIntro">${checks.map(([label,n,total])=>{
    const empty=total===0,ok=n===total
    const description=empty?'暂无可核对项':n+' / '+total+(label.startsWith('培训')?' 人已完成三门微课':' 项符合')
    return `<div class="rule ${!ok?'attention':''}" title="${description}"><span>${label}${!ok&&!label.startsWith('培训')&&!label.endsWith('冲突')?' · '+(total-n)+' 项异常':''}</span><progress aria-label="${label}" aria-valuetext="${description}" value="${n}" max="${total||1}"></progress></div>`
  }).join('')}</div>`
}
function aiCard(){
  const open=state.slots.filter(s=>!linked(s)&&at(s,s.end)>now()).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start||a.robot-b.robot)
  const pick=open.find(s=>s.day===date&&s.employeeId)??open.find(s=>s.employeeId)
  const j=state.judgement
  return `<section class="card aiCard" id="aiJudge" tabindex="-1" aria-labelledby="aiTitle">
  <div class="spread ai-head"><h2 id="aiTitle">${icon('check')}排班检查与休息安排</h2>
    <div class="row">${btn('assess','调班与缺勤','plain','','aria-expanded="false" aria-controls="aiForm"')}${btn('aiAudit','检查本周排班','soft','spark')}</div></div>
  ${ruleBars()}
  <form id="aiForm" class="aiForm" aria-label="调班或突发缺勤评估" hidden>
    <label>评估类型<select name="mode"><option value="swap">调班评估</option><option value="absence">临时缺勤（当天全部班次）</option></select></label>
    <label>班次<select name="shiftId" aria-describedby="chosenShift" required>${open.map(s=>`<option value="${s.id}" ${s===pick?'selected':''}>${dateName(s.day)} ${range(s)} ${state.robots[s.robot]} · ${esc(employee(s.employeeId)?.name??'待补岗')}</option>`).join('')||'<option value="">暂无可调班次</option>'}</select><span class="muted" id="chosenShift" aria-live="polite"></span></label>
    <label>接班同胞<select name="employeeId">${state.employees.map(e=>`<option value="${e.id}" ${e.id===pick?.employeeId?'disabled':''}>${esc(e.name)}${ready(e)?'':'（待完成培训）'}</option>`).join('')}</select></label>
    <label>备注（可选）<input name="note" maxlength="80" autocomplete="off" placeholder="请勿填写个人信息"></label>
    <label class="check" hidden><input type="checkbox" name="auto" disabled> 确认已核实临时缺勤，同意按评估结果补岗。</label>
    <p class="muted">换班评估只提供建议。实际换班需本人申请、接班人同意和店长审批。</p>
    <button class="primary">AI 评估</button>
  </form>
  <div id="aiVerdict" tabindex="-1" aria-live="polite" aria-atomic="true">${j?`<details ${showResult?'open':''}><summary>${state.days.includes(j.input.day)?'上次裁决':'其他周裁决'} · ${esc(j.final_label.replace('AI 裁决：',''))} · ${esc(coverageText(j))}</summary>${verdict(j)}</details>`:''}</div>
  </section>`
}
function focusResult(){
  const target=$('#aiVerdict')
  target?.focus()
  target?.scrollIntoView?.({block:'start'})
}
async function judge(body){
  announce('正在核对培训、可工作时段与休息安排…',false)
  const j=await api('ai/judge','POST',body)
  showResult=true
  close()
  await load(date)
  page=0
  feedback=''
  render()
  announce(verdictText(j))
  focusResult()
  return j
}
function showOverride(id){
  const j=state.judgement
  if(!j||j.id!==id)throw Error('裁决已更新，请刷新后再覆写')
  const reasons=['店长现场核实，同胞本人同意调整','同胞临时身体不适，需优先休息','岗位需求变化，按人工安排执行','AI 结论偏严，经复核可放行']
  dialog('人工覆写并留痕',`<form id="override" class="stack" data-id="${esc(id)}"><p>当前结论　${esc(j.final_label)}。覆写仅记录复核结论，班次安排保持不变。请勿填写个人信息。</p>
  <label>覆写结论<select name="decision">${Object.keys(state.verdicts).map(k=>`<option value="${k}" ${k===j.final_decision?'selected':''}>${esc(decisionName(k))}</option>`).join('')}</select></label>
  <div class="row" role="group" aria-label="常用覆写理由">${reasons.map(r=>btn('reason',r,'soft','','type="button"')).join('')}</div>
  <label>覆写理由<textarea name="reason" rows="3" maxlength="120" minlength="2" required placeholder="选择常用理由或填写核实情况"></textarea></label><button class="primary">确认覆写并留痕</button></form>`)
}
function selectEmployee(field='who') {
  return `<label>虚拟演示员工 <select id="${field}">${state.employees.map(e=>`<option value="${e.id}" ${e.id===who?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label>`
}
function avatar(e){return `<div class="row"><img src="./icon.svg" width="44" height="44" alt=""><div><strong>${esc(e.name)}</strong><div class="muted">${e.label}</div></div></div>`}
function estimate(t) {
  return (t?.shiftId?'预计金额':t?'模拟试算':'当前金额')+' '+money(centsFor(t?elapsed(t):0))+' · '+money(hourlyCents)+'/小时'
}
function training() {
  const e=person(),t=active(),s=current(),qualified=ready(e)
  const readOnly=state.signedRole==='manager'
  const lessonLabel=i=>readOnly?'查看课程':e.training[i]?'复习':'开始学习'
  const heading=viewMode==='partner'
    ?`<div class="partner-identity"><h1>培训与上岗打卡</h1><p class="muted">${esc(e.name)} · ${esc(e.label)} · ${qualified?'已完成培训':'请先完成三门微课'}</p></div>`
    :`<div class="spread heading"><h1>培训与上岗</h1>${selectEmployee()}</div>`
  return `${heading}
  <div class="columns"><section class="card pad stack" aria-label="岗前培训"><div class="spread"><h2>岗前微课</h2><b>${e.training.filter(Boolean).length} / 3 已完成</b></div>
  ${state.lessons.map(([name],i)=>`<div class="lesson"><span class="number">${pad(i+1)}</span><div><h3>${name}</h3><span class="muted">${e.training[i]?stamp(e.training[i],true).slice(0,16)+' 已打卡':'待学习'}</span></div>
  ${btn('lesson:'+i,lessonLabel(i),'soft','','aria-label="'+lessonLabel(i)+name+'"')}</div>`).join('')}
  <p class="muted">${readOnly?'培训进度由员工本人在个人班表完成微课后更新。':'阅读微课并答对问题即可打卡。三门全部完成后解锁上岗。'}</p></section>
  <section class="card pad stack work" aria-label="上岗计时与金额">${avatar(e)}<p>${t?mode(t)+' · '+(running(t)?'计时中':'休息中')+' · '+stamp(t.limit)+' 截止':s?state.robots[s.robot]+' · '+range(s):readOnly?'当前无正式班次':'当前无正式班次，可模拟上岗'}</p>
  <strong role="timer" aria-label="有效工时" id="timer">${duration(t?elapsed(t):0)}</strong>
  <b id="estimate">${estimate(t)}</b>
  <div class="row">${readOnly?'':t?btn(running(t)?'pause':'resume',running(t)?'暂停休息':'继续上岗')+btn('finish','下岗结算','primary'):btn('start',s?'上岗打卡':'模拟上岗打卡','primary','clock',(qualified?'':'disabled ')+'data-shift="'+(s?.id??'practice')+'"')}${btn('timer','朗读状态','plain','sound')}</div>
  <p>${readOnly?'确认出勤、上岗、暂停和签退由员工本人操作。':!qualified?'尚未解锁，请完成培训。':t?.shiftId||s?'按有效工时结算，班次结束时自动结算。':'模拟记录单列，不计入正式工时与金额。'}</p>
  </section></div>`
}

const requestLabel=r=>r.status==='approved'?'已通过':r.acceptance==='declined'?'接班人已婉拒':r.status==='rejected'?'店长已驳回':r.acceptance==='pending'?'待接班人确认':'待店长审批'
function requestList(manager=false){
  const pending=(state.requests||[]).filter(r=>r.status==='pending')
  const handled=(state.requests||[]).filter(r=>r.status!=='pending').slice(0,10)
  const row=r=>{
    const invited=!manager&&r.targetEmployeeId===who,waiting=r.status==='pending'
    const title=(invited?'换班邀请':r.type==='swap'?'换班':'请假')+' · '+dateName(r.shiftDate)
    const shifts=r.times.map(t=>range(t)+' '+state.robots[t.robot]).join('、')
    const approvals=manager&&waiting?`<div class="row">${r.acceptance==='pending'?'<span class="muted">接班人同意后可批准</span>':btn('approveRequest:'+r.id,'通过并更新班表','primary','check')}${btn('rejectRequest:'+r.id,'驳回')}</div>`:''
    const invite=invited&&waiting&&r.acceptance==='pending'?`<div class="row">${btn('acceptRequest:'+r.id,'同意接班','primary','check')}${btn('declineRequest:'+r.id,'婉拒')}</div>`:''
    return `<article class="request-item" data-request="${r.id}"><div class="spread"><strong>${esc(title)}</strong><span class="badge-pill ${waiting?'badge-pending':'badge-locked'}">${requestLabel(r)}</span></div>
      <p>${esc(shifts)}</p><p>${esc(r.applicant)}${r.target?' → '+esc(r.target):''}</p>${r.reason?'<p class="muted">'+esc(r.reason)+'</p>':''}
      ${approvals}${invite}</article>`
  }
  if(!pending.length&&!handled.length)return ''
  return `<section class="card requests" aria-label="请假与换班">${pending.length?'<h2>请假与换班 · '+pending.length+' 条待处理</h2>'+pending.map(row).join(''):''}
    ${handled.length?'<details><summary>近期申请记录 · '+handled.length+' 条</summary>'+handled.map(row).join('')+'</details>':''}</section>`
}
function applyFor(s,type){
  const swap=type==='swap', candidates=state.alternatives?.[s.id]||[]
  const title=swap?'申请换班':'申请本班请假'
  if(swap&&!candidates.length) return dialog(title,'<p>当前没有符合技能、培训与休息要求的接班人。如需休假，可以提交本班请假，由店长协调。</p>'+btn('partnerLeave:'+s.id,'申请请假','primary'))
  dialog(title,`<p>${dateName(s.day)}　${range(s)} · ${state.robots[s.robot]}</p>
    <form class="stack" id="requestForm" data-shift="${s.id}" data-kind="${type}" data-date="${s.day}">
    ${swap?'<label>符合排班要求的接班人<select required name="targetEmployeeId"><option value="">请选择</option>'+candidates.map(c=>'<option value="'+c.id+'">'+esc(c.name)+'</option>').join('')+'</select></label>':''}
    <label>申请原因<select required name="reason"><option value="">请选择原因</option><option>个人安排</option><option>临时有事</option><option>需要休息</option><option>工作时段调整</option></select></label>
    <p class="muted">${swap?'接班人同意后，提交店长审批。':'仅影响这一个班次，店长同意后自动匹配替补。'}审批通过前仍按原班表出勤。</p>
    <button type="submit" class="primary">${swap?'发送换班邀请':'确认提交请假'}</button></form>`)
}
async function fileExport(path,name){
  const res=await (globalThis.SaigEnterprise?.authorizedFetch||fetch)(apiPath(path))
  if(!res.ok)throw Error((await res.json()).error||'导出失败，请稍后重试')
  const url=URL.createObjectURL(await res.blob()),a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  announce('已生成'+name)
}

function ledger(){
  const rows=state.sessions.filter(t=>t.endedAt).reverse(),real=rows.filter(t=>t.shiftId)
  const total=real.reduce((sum,t)=>sum+t.effectiveMs,0)
  return `<div class="spread heading"><h1>工时台账</h1><div class="row"><a class="download soft" data-do="settlements" href="./api/settlement.csv" download="结算单.csv">导出结算单 CSV</a>${btn('payroll','月度薪资表','primary')}${btn('calendar','月度班表日历','soft','calendar')}${btn('printCafe','打印','plain')}</div></div>
  <div class="card pad stack"><h2>正式工时　${billedTime(total)}　·　正式金额 ${money(real.reduce((n,t)=>n+t.amountCents,0))}</h2>
  <div class="row month-exports"><label>导出月份<input type="month" id="payMonth" value="${date.slice(0,7)}"></label><p class="muted">月度薪资与日历按所选月份导出。结算单列出全部明细。</p></div>
  <p>演示时薪 ${money(hourlyCents)}，暂停时间不计，逐笔四舍五入到分。模拟上岗仅供试算，导出时单列。</p>
  <div class="ledger" role="region" aria-label="结算明细"><table><thead><tr>${['虚拟演示员工','岗位','签到日期','签到','签退','有效工时','金额（元）','复核'].map(v=>'<th scope="col">'+v+'</th>').join('')}</tr></thead>
  <tbody>${rows.map(t=>`<tr><th scope="row" data-label="虚拟演示员工">${esc(employee(t.employeeId).name)}</th><td data-label="岗位">${mode(t)}</td><td data-label="签到日期">${stamp(t.startedAt,true).slice(0,10)}</td><td data-label="签到">${stamp(t.startedAt)}</td><td data-label="签退">${stamp(t.endedAt)}</td><td data-label="有效工时">${billedTime(t.effectiveMs)}</td><td data-label="金额（元）">${t.shiftId?'':'试算 '}${(t.amountCents/100).toFixed(2)}</td><td data-label="复核">${btn('detail:'+t.id,'明细','soft','','aria-label="明细 '+employee(t.employeeId).name+' '+stamp(t.startedAt)+'"')}</td></tr>`).join('')||'<tr><td colspan="8">暂无结算记录，完成上岗并签退后可查看。</td></tr>'}</tbody></table></div></div>`
}
function partnerSchedule(){
  const e=person()
  const mySlots=state.slots.filter(s=>s.employeeId===who).sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start||a.robot-b.robot)
  const myEvents=(state.events??[]).slice(0,4)
  const group=s=>at(s,s.end)<=now()?2:s.confirmed||linked(s)?1:0
  mySlots.sort((a,b)=>group(a)-group(b))
  const cards=mySlots.map((s,index)=>{
    const t=linked(s),isToday=s.day===state.today,ended=at(s,s.end)<=now()
    const pending=state.requests?.find(r=>r.employeeId===who&&r.status==='pending'&&r.shiftIds.includes(s.id))
    const statusBadge=pending?'<span class="badge-pill badge-pending">'+requestLabel(pending)+'</span>':ended&&!t?'<span class="badge-pill badge-locked">已结束 · 未打卡</span>':t?'<span class="badge-pill badge-locked">已上岗打卡</span>':s.confirmed?'<span class="badge-pill badge-ok">已确认出勤</span>':'<span class="badge-pill badge-pending">待确认出勤</span>'
    const actions=pending?'<p>申请处理中，当前班次仍保留。</p>':ended&&!t?'<p class="muted">没有签到记录，不计入工时。</p>':t?`<div class="partner-actions">${btn('tab:1','前往上岗计时','soft btn-lg','clock')}</div>`:`<div class="partner-actions">
      ${s.confirmed?'':btn('confirmShift:'+s.id,'确认出勤','primary btn-lg','check',`aria-label="确认 ${dateName(s.day)} ${range(s)} ${state.robots[s.robot]} 出勤"`)}
      ${btn('partnerLeave:'+s.id,'本班请假','btn-lg btn-leave','bell',`aria-label="申请 ${dateName(s.day)} ${range(s)} 请假并提交店长审批"`)}
      ${btn('partnerSwap:'+s.id,'申请换班','soft btn-lg','people',`aria-label="申请 ${dateName(s.day)} ${range(s)} 换班"`)}
    </div>`
    const title=['待处理','已确认与进行中','已结束'][group(s)]
    const heading=!index||group(mySlots[index-1])!==group(s)?`<h3 class="shift-group">${title}</h3>`:''
    return heading+`<article class="partner-card${isToday?' current-day':''}${s.confirmed?' is-confirmed':''}" aria-label="${dateName(s.day)} ${range(s)} ${state.robots[s.robot]}">
      <div class="partner-card-top">
        <span class="partner-time">${isToday?'今天 · ':''}${dateName(s.day)}<strong>${range(s)}</strong></span>
        ${statusBadge}
      </div>
      <div class="partner-robot">${icon('robot')}${state.robots[s.robot]}（${state.periods[period(s)]}）</div>
      ${actions}
    </article>`
  }).join('')
  return `<section class="stack" aria-label="我的个人班表">
    <div class="partner-identity">
      <p class="identity-label">${icon('user')}${esc(e.name)} · ${esc(e.label)}</p>
      <h1>我的班表</h1>
      <p>${ready(e)?icon('check')+'三门微课已完成':btn('tab:1','继续岗前培训','soft','book')}</p>
    </div>
    <div class="partner-notice">${icon('bell')}${esc(state.announcement)}</div>
    ${requestList()}
    <div class="spread"><h2>本周 ${mySlots.length} 班</h2>${btn('mineRead','朗读今日班次','soft','sound')}</div>
    <div class="partner-cards">${cards||'<article class="partner-card"><p>本周暂无您的正式班次。您可以前往「培训与打卡」进行模拟练习，或等待店长安排。</p></article>'}</div>
    <div class="row export-row">${btn('calendar','我的当月日历','soft','calendar')}${btn('printCafe','打印班表')}</div>
    <section class="card pad stack" aria-label="我的出勤与替补动态">
      <h3>我的最新动态</h3>
      ${myEvents.length?`<ul class="events-list">${myEvents.map(ev=>`<li class="ev-${esc(ev.type)}"><strong>${stamp(ev.at)}</strong><span>${esc(ev.summary)}</span></li>`).join('')}</ul>`:'<p class="muted">确认出勤或请假后，店长端会同步更新。</p>'}
    </section>
  </section>`
}
function partnerLedger(){
  const e=person()
  const rows=state.sessions.filter(t=>t.endedAt&&t.employeeId===who).reverse()
  const real=rows.filter(t=>t.shiftId)
  const total=real.reduce((sum,t)=>sum+t.effectiveMs,0)
  return `<section class="stack" aria-label="我的工时明细">
    <div class="partner-identity">
      <h1>${esc(e.name)} · 我的工时明细</h1>
      <p>正式工时 <strong>${billedTime(total)}</strong> · 正式金额 <strong>${money(real.reduce((n,t)=>n+t.amountCents,0))}</strong></p>
      <p class="muted">仅展示本人有效工时与结算明细，单笔四舍五入到分。</p>
    </div>
    <div class="partner-cards">
      ${rows.map(t=>`<article class="session-card">
        <div class="spread"><strong>${mode(t)} · ${stamp(t.startedAt,true).slice(0,10)}</strong><span class="badge-pill ${t.shiftId?'badge-ok':'badge-pending'}">${t.shiftId?'正式结算':'模拟试算'}</span></div>
        <p class="muted">签到 ${stamp(t.startedAt)} → 签退 ${stamp(t.endedAt)}</p>
        <div class="spread"><strong>有效 ${billedTime(t.effectiveMs)} · ${(t.amountCents/100).toFixed(2)} 元</strong>${btn('detail:'+t.id,'查看明细','soft','','aria-label="查看 '+stamp(t.startedAt)+' 明细"')}</div>
      </article>`).join('')||'<article class="partner-card"><p>暂无本人结算记录，完成上岗并签退后可查看。</p></article>'}
    </div>
  </section>`
}
function profile(e) {
  return `<div class="stack">${avatar(e)}<p>${e.preference} · ${ready(e)?'培训已完成':'待完成培训'}</p>
    ${e.windows.map(w=>`<p>${state.periods[w.period]}　${range(w)}<br>每周${w.days.map(i=>dayNames[i]).join('、')}</p>`).join('')}
    <p>技能认证　${e.skills.map(i=>state.robots[i]).join('、')}</p>
    ${e.note?'<p>备注　'+esc(e.note)+'</p>':''}</div>`
}
function staff(){
  return `<div class="spread heading"><h1>员工档案</h1><strong>${state.employees.length} 位虚拟演示员工</strong></div>
  <div class="cards">${state.employees.map(e=>`<article class="card pad stack">${profile(e)}<div class="row">${btn('note:'+e.id,'编辑备注')}${btn('work:'+e.id,'培训与上岗','soft')}</div></article>`).join('')}</div>`
}
function roleLinks(){
  const modes=[['partner','个人班表','user','role=partner&amp;emp='+partnerId()],['manager','店长端','store','role=manager'],['split','并排查看','split','view=split&amp;emp='+partnerId()]]
  return `<details class="bar-menu role-options"><summary>切换视图</summary><div class="bar-menu-panel"><nav class="role-pills" aria-label="角色视图">${modes.map(([mode,label,ic,url])=>
    `<a class="role-link" href="./?${url}" ${viewMode===mode?'aria-current="page"':''}>${icon(ic)}${label}</a>`).join('')}</nav>
    ${btn('qr','手机扫码','qr-trigger plain','qr','id="qrBtn" aria-haspopup="dialog"')}</div></details>`
}
function splitShell(){
  const quickIds=[1,2,19,20].filter(id=>employee(id))
  return `<h1 class="sr">暖屿咖啡 · 并排查看</h1>
  <a class="skip" href="#partnerPane">跳到个人班表</a>
  <div class="split-grid">
    <section class="split-left" aria-label="店长端">
      <div class="split-pane-head">
        <h2>${icon('store')}店长端</h2>
        <span class="sync"></span>
        <a href="#partnerPane" class="role-link plain jump">跳到个人班表${icon('right')}</a>
        <a class="plain role-link" href="./?role=manager" aria-label="单独打开店长端">${icon('expand')}</a>
      </div>
      <iframe id="mgrFrame" class="dual-frame-mgr" title="店长排班工作台" src="./?role=manager&amp;embed=1"></iframe>
    </section>
    <aside id="partnerPane" class="saig-phone-shell" tabindex="-1" aria-label="残疾人同胞个人班表">
      <div class="split-pane-head saig-phone-notch">
        <h2>${icon('user')}个人班表</h2>
        <label class="sr" for="shellEmp">切换虚拟演示员工</label>
        <select id="shellEmp">${state.employees.map(e=>`<option value="${e.id}" ${e.id===who?'selected':''}>${esc(e.name)}${ready(e)?'':' · 待培训'}</option>`).join('')}</select>
        <span class="sr" id="shellEmpLabel">${esc(person().name)}</span>
        <a id="partnerLink" class="plain role-link" href="./?role=partner&amp;emp=${who}" aria-label="单独打开个人班表">${icon('expand')}</a>
      </div>
      <iframe id="partnerFrame" class="dual-frame-partner" title="残疾人同胞远程上岗" src="./?role=partner&amp;emp=${who}&amp;embed=1"></iframe>
    </aside>
  </div>
  <div class="row demo-quick" role="group" aria-label="演示员工快捷选择">${quickIds.map(id=>btn('shellEmp:'+id,employee(id).name,'small','','aria-pressed="'+(id===who)+'"')).join('')}</div>`
}
function keyboardHints(root){
  for(const node of root.querySelectorAll?.('button, a, input, select, textarea, summary')??[]){
    if(!node.title)node.title=node.matches('select')?'方向键选择 · Enter 确认':node.matches('textarea,input')?'Tab 切换 · Escape 止读':keyHint
  }
}
function render(focus=false){
  const previous=document.activeElement
  const op=previous?.dataset?.do
  if(viewMode==='split'){
    main.innerHTML=splitShell()
  }else{
    const activeTabs=viewMode==='partner'?partnerTabs:tabs
    if(page>=activeTabs.length)page=0
    const names=['排班<span class="long-name">工作台</span>','培训与上岗','工时<span class="long-name">台账</span>','员工<span class="long-name">档案</span>']
    $('#nav').innerHTML=activeTabs.map(([title,ic],i)=>btn('tab:'+i,viewMode==='manager'?'<span>'+names[i]+'</span>':title,'plain',ic,'aria-label="'+title+'" '+(page===i?'aria-current="page"':''))).join('')+
      (isEmbed?btn('frameVoice','排班助手','plain frame-voice','mic','aria-label="排班助手" aria-haspopup="dialog"'):'')
    const body=(viewMode==='partner'?[partnerSchedule,training,partnerLedger]:[schedule,training,ledger,staff])[page]()
    main.innerHTML=(page===0?'<figure class="cafe-hero"><img src="./cafe-bar.webp" alt="暖屿咖啡门店吧台实景"></figure>':'')+body
  }
  keyboardHints(document)
  if(focus){
    main.focus()
    window.scrollTo(0,0)
  }else if(previous?.isConnected===false){
    const target=op?document.querySelector(`[data-do="${CSS.escape(op)}"]`):previous.id?document.getElementById(previous.id):null
    ;(target??main).focus({preventScroll:true})
  }
}
function showSlot(s){
  const e=employee(s.employeeId),t=linked(s),replaced=latestReplace(s),ended=at(s,s.end)<=now()
  dialog(state.robots[s.robot],`<p>${dateName(s.day)}　${range(s)}</p>${e?profile(e):'<p>本班待补岗。可重新匹配符合条件的伙伴。</p>'}
    ${s.confirmed?'<p><strong>已确认出勤</strong></p>':''}
    ${replaced?`<p><strong>AI 自动补位　</strong>${esc(replaced.summary)}</p>`:''}
    ${ended?'<p>本班已结束，记录已锁定。</p>':t?'<p>已签到，班次已锁定。</p>':'<p>员工请假由本人发起。店长可登记已核实的缺勤，仅影响本班。补岗先核对时段、技能和休息，再匹配本周工时较少的伙伴。</p>'}
    <div class="row">${e?btn('work:'+e.id,'培训与上岗','soft'):''}${t||ended?'':(e?btn('leave:'+s.id,'登记缺勤并补岗','primary')+btn('vacate:'+s.id,'登记缺勤并留空'):btn('fillSlot:'+s.id,'AI 补齐本时段','primary'))+btn('remove:'+s.id,'删除班次')}</div>`)
}
function showLesson(i) {
  const [name,content,q,a,b]=state.lessons[i]
  dialog(name,`<p>${esc(person().name)} · 虚拟演示员工</p><p>${content}${state.tips[i]}</p><h3>${q}</h3>
  ${state.signedRole==='manager'?'<p class="muted">店长可查看和编辑培训提示，答题打卡由员工本人完成。</p>':(i===1?[b,a]:[a,b]).map(v=>btn('answer:'+i,v,'soft')).join('')}${viewMode==='partner'?'':btn('tip:'+i,'编辑培训提示','plain')}`)
}
function edit(kind,id){
  const url={note:'employees/'+id+'/note',lesson:'lessons/'+id,announcement:'announcement'}[kind]
  const title={note:'员工备注',lesson:'培训提示',announcement:'排班公告'}[kind]
  const original=kind==='note'?employee(id).note:kind==='lesson'?state.tips[id]:state.announcement
  const example={announcement:'可自填班次和时间，如“明天09:30吧台递送号设备维护”或“午班请提前10分钟检查网络”。',note:'可自填可用时段，如“周五14:00至16:00可替班”或“周一早班希望调班”。',lesson:'请选择培训提示。'}[kind]
  dialog(title,`<form id="copy" data-url="${url}" class="stack"><p>${example}最多三句，用句号分隔。请勿填写个人信息。</p>
  <div class="row">${state.approved[kind].map(p=>btn('phrase',p,'soft','', 'type="button"')).join('')}</div>
  <label>${title}<textarea rows="3" maxlength="120" required>${esc(original)}</textarea></label><button class="primary">保存</button></form>`)
}
function showAdd(){
  dialog('添加班次',`<form id="add" class="stack">
    <label>日期 <select name="day">${state.days.map(d=>`<option value="${d}" ${date===d?'selected':''}>${dateName(d)}</option>`).join('')}</select></label>
    <label>机器人岗位 <select name="robot">${state.robots.map((r,i)=>`<option value="${i}">${r}</option>`).join('')}</select></label>
    <div class="row"><label>开始 <input type="time" name="start" required value="08:00"></label><label>结束 <input type="time" name="end" required value="09:00"></label></div>
    <p>北京时间 08:00–21:00，每班最多 3 小时，班间休息至少 60 分钟。系统自动匹配可上岗员工。</p>
    <button class="primary">匹配并添加</button></form>`)
}
async function showQrDialog(){
  const id=partnerId()
  const baseHere=new URL('./',window.location.href).href
  const p=employee(id)
  async function qr(role){
    const query='role='+role+(role==='partner'?'&emp='+id:'')
    const url=baseHere+'?'+query
    // A room URL must retain its public origin and prefix even behind a loopback proxy.
    if(location.pathname==='/' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)){
      try{
        const r=await api('qrcode?'+query+'&format=json&base='+encodeURIComponent(baseHere))
        if(r.svg)return r
      }catch{}
    }
    return {url,svg:window.SAIG_QR_SVG?.(url,{label:'扫码打开'+(role==='partner'?'个人班表':'店长端')})??''}
  }
  const [partnerQr,mgrQr]=await Promise.all([qr('partner'),qr('manager')])
  dialog('手机扫码',`<p>使用手机相机扫描二维码。本地体验时，请让手机和电脑连接同一无线网络。</p>
    <div class="saig-qr-grid">${[partnerQr,mgrQr].map(({svg,url},i)=>`<div class="saig-qr-card">
      <strong>${i?'店长端':esc(p.name)+' · 个人班表'}</strong>
      <div class="qr-box" aria-hidden="true">${svg}</div>
      <a class="role-link soft" href="./?role=${i?'manager':'partner&amp;emp='+id}" target="_blank" rel="noopener">打开${i?'店长端':'个人班表'}${icon('expand')}</a>
      <span class="muted">${i?'查看全店班表与审批':'查看本人的排班与工时'}</span></div>`).join('')}</div>`)
}
function voice(){
  if(viewMode==='split') {
    dialog('排班助手',`<p>选择想要操作的一端。</p><div class="row">${btn('speakTo:partner','个人班表 · '+esc(person().name),'primary','user')}${btn('speakTo:mgr','店长端','soft','store')}</div>`)
    window.ShopTalk.addConversation?.(panel.querySelector('.row'))
    return
  }
  const list=viewMode==='partner'?partnerCmds:Object.keys(commands)
  dialog('排班助手',`${viewMode==='partner'?`<p>${timerText()}。无正式班次时，上岗打卡进入模拟练习。</p>`:`${selectEmployee('voiceWho')}<p>${timerText()}。无正式班次时，上岗打卡进入模拟练习。</p>`}
    <form id="command" class="stack" aria-label="口语排班指令"><label>说说你想怎么操作<input id="words" autocomplete="off" maxlength="160" placeholder="${viewMode==='partner'?'例如，播报我的今日班次':'例如，周三下午谁能替班'}" required aria-describedby="privacy"></label>
    <div class="row">${btn('listen','麦克风口令','primary','mic','type="button"')}<button>执行口令</button></div>
    <p id="privacy" class="muted">请勿输入个人信息。口令优先在本地解析，未识别的短句会交给 AI 结合虚拟班表处理。</p>
    <label class="muted"><input type="checkbox" id="browserMode"> 使用浏览器语音服务（可能联网，默认离线）</label></form>
    <h3>常用口令</h3><div class="row" role="group" aria-label="常用口令">${list.map(v=>btn('simulate',v,'soft')).join('')}</div>`)
  window.ShopTalk.mount('shift',{
    field:$('#words'),host:$('#command'),mic:$('#command [data-do=listen]'),send:()=>$('#command').requestSubmit(),
    busy:()=>busy,local:()=>!$('#browserMode').checked
  })
}
function shiftAnswer(title,report,extra='') {
  if(!window.ShopTalk.ready('shift')) {
    pendingCommand={report}
    dialog(title,'<p>'+esc(report)+'</p>'+extra+btn('repeat','再听一次','soft','sound'))
    return say(report)
  }
  report=displayName(report)
  pendingCommand={report}
  const markup='<p id="shiftReport"></p>'+extra+btn('repeat','再听一次','soft','sound')
  const form=$('#command')
  if(form&&window.ShopTalk.active('shift')){
    $('#words').value=''
    let answer=$('#shiftAnswer')
    if(!answer){answer=document.createElement('section');answer.id='shiftAnswer';form.after(answer)}
    answer.innerHTML=markup
  }else dialog(title,markup)
  window.ShopTalk.answer('shift',report,$('#shiftReport'))
}
// Calls only preview. The native submit path owns confirmation and execution.
async function previewShift(text,signal) {
  const personal=viewMode==='partner', actor=who
  const words=clean(text)
  if(!state||signal?.aborted)return '班表正在加载。'
  if(!words||words.length>160||/^(不要|别|取消|停止|算了|撤销|先不)/.test(words))
    return '没有更改班表或计时。'
  if(/(?:\d[ -]?){7}|身份证|电话|密码|住址|病历|联系方式|微信|邮箱/.test(words))
    return '只说班段和虚拟代称即可，请去掉个人资料。'
  const when=explicitWindow(words)
  if(!when)return '请一次说一个日期和一个班段。'
  if(personal&&/全店|别人的?|同事|谁能|替谁|谁的|大家|全员|其他人|重排|补齐/.test(words))
    return '在个人工作台只能查询自己的班次和工时。没有更改班表。'
  const cancel=()=>signal?.aborted||who!==actor
  try {
    let c=parseCommand(words)
    if(!c&&/班表|班次|有班|排班|缺人|空位|空缺|缺口/.test(words)&&!/替|补|换|调|请假|重排|取消|缺勤/.test(words))
      c={...when,op:personal||/我的|我[今明后]|本人/.test(words)?'mine':'today'}
    if(!c&&/工时|计时|工作了多久/.test(words)&&!/开始|继续|暂停|下岗|打卡|结算/.test(words))
      c={op:/计时|工作了多久/.test(words)?'timer':'ledger'}
    if(!c)c=personal
      ?await api('personal-command','POST',{text},signal)
      :await api('command','POST',{text,employeeId:actor,execute:false,day:date||state.today},signal)
    if(cancel())return ''
    if((c.op==='substitute'||c.op==='aiAudit')&&!personal&&c.reply&&!c.executed)
      return displayName(c.reply)
    if(c.op==='timer')return displayName(timerText())+'。'
    if(c.op==='ledger'){
      const rows=state.sessions.filter(t=>t.endedAt&&t.shiftId&&t.employeeId===actor)
      return displayName(person()?.name)+'，已结算的正式工时 '+billedTime(rows.reduce((sum,t)=>sum+t.effectiveMs,0))+'，不含模拟上岗。'
    }
    if(['start','finish','pause','resume','leave','train','aiAdopt'].includes(c.op)){
      const hint=({start:'上岗打卡',finish:'下岗结算',pause:'暂停',resume:'继续计时',leave:'请假',train:'培训',aiAdopt:'重排'})[c.op]
      return displayName(timerText())+'。通话不会替你'+hint+'。请先转成文字，核对后再操作。'
    }
    if(!['mine','today','read','fill'].includes(c.op))
      return personal?'可以问我今天有没有班，或查看自己的工时。':'请说具体日期和班段，例如明天下午谁能替班。'
    const day=targetDay(c,state.today)
    const week=c.op==='read'&&when.offset===undefined&&when.weekday===undefined
    const source=week||state.days.includes(day)?state:await api('state?date='+day,'GET',undefined,signal)
    if(cancel())return ''
    const items=source.slots.filter(s=>(week||s.day===day)&&(c.period===undefined||period(s)===c.period))
      .sort((a,b)=>a.day.localeCompare(b.day)||a.start-b.start||a.robot-b.robot)
    const label=(week?'班表所在周':dateName(day))+(state.periods[c.period]??'')
    const detail=s=>(week?dateName(s.day):'')+range(s).replace('–','至')+' '+source.robots[s.robot]
    if(personal||c.op==='mine'){
      const mine=items.filter(s=>s.employeeId===actor)
      return displayName(person()?.name)+'，'+label+'，'+(mine.length?mine.map(detail).join('。')+'。':'没有安排班次。')
    }
    const open=items.filter(s=>!s.employeeId)
    const first=open.slice(0,2).map(detail)
    return label+'共 '+items.length+' 个班次，空位 '+open.length+' 个。'+
      (first.length?first.join('。')+'。':'')+(c.op==='fill'?'仅预览，班表未改。':'')
  } catch {
    return cancel()?'':'暂时没能核对，请选一个日期和班段。没有改动班表和计时。'
  }
}
if(typeof window!=='undefined')window.saigPreviewShift=previewShift

async function command(text) {
  const cleaned=clean(text)
  if(!cleaned||cleaned.length>160||/^(?:不要|别|取消|无需|无须|停止|暂缓|禁止|勿|算了|免了|撤|拒)/.test(cleaned))throw Error('未执行。请一次说一句明确的口令。')
  const c=parseCommand(text)??await (viewMode==='partner'
    ? api('personal-command','POST',{text})
    : api('command','POST',{text,employeeId:who,execute:false,day:date||state.today}))
  if(viewMode==='partner'&&['fill','aiAudit','aiRead','aiAdopt','read'].includes(c.op)){
    throw Error('当前为残疾人同胞个人班表，全店排班补齐与 AI 裁决请前往店长端操作')
  }
  if(viewMode==='partner'&&c.op==='today')c.op='mine'
  if(c.op==='reply'||c.op==='substitute'||(c.op==='aiAudit'&&c.auditReport)){
    if(c.executed)await load(c.day||date)
    const plan=c.plans?.find(p=>p.shiftId===c.targetShiftId)
    const chosen=plan??c.plans?.find(p=>p.candidates.length)
    const list=(chosen?.candidates??[]).slice(0,4)
    const change=plan&&c.canConfirm&&viewMode==='manager'&&plan.currentEmployee
    const listHtml=list.length?'<fieldset class="replacement-list"><legend>'+(change?'选择接班人':'可接班人选')+'</legend>'+list.map((k,i)=>{
      const info='<span><strong>'+esc(k.name)+'</strong> · '+esc(k.preference)+'<br>接班后当天 '+k.afterDayHours+' 小时，本周 '+k.afterWeekHours+' 小时</span>'
      return change?'<label><input name="replacementPick" type="radio" value="'+k.id+'"'+(!i?' checked':'')+'>'+info+'</label>':'<div>'+info+'</div>'
    }).join('')+'</fieldset>':''
    const label=list.length?'确认缺勤并安排所选同胞接班':'确认缺勤，暂留空位'
    const detail=change?'<p>'+esc(plan.currentEmployee.name)+' · '+esc(plan.day)+' '+range(plan)+' · '+esc(plan.robotName)+'</p>'+btn('applySubstitute:'+plan.shiftId,label,'primary'):''
    shiftAnswer('排班建议',c.reply,listHtml+detail)
    if(change)pendingCommand.substitute=plan
    return
  }
  if(c.source==='model'&&['start','pause','resume','finish'].includes(c.op)){
    const session=active()
    if(c.op!=='start'&&!session)return shiftAnswer('本人计时','当前没有正在计时的班次。未执行操作。')
    if(c.op==='start'&&(session||!ready(person())))return shiftAnswer('本人计时',session?timerText():'请先完成岗前培训，上岗计时尚未开始。')
    if(c.op==='pause'&&!running(session)||c.op==='resume'&&running(session))return shiftAnswer('本人计时',timerText())
    const label=({start:current()?'上岗打卡':'开始模拟上岗，练习不计入正式工时',pause:'暂停计时',resume:'继续计时',finish:'下岗结算'})[c.op]
    pendingCommand={timerOp:c.op,employeeId:who,sessionId:active()?.id,shiftId:current()?.id}
    return dialog('核对计时操作','<p>'+esc(displayName(person().name))+' · '+label+'。确认前不会改变计时。</p>'+btn('confirmClock','确认'+label,'primary')+btn('close','取消','soft'))
  }
  if(window.ShopTalk.active('shift')&&['timer','read'].includes(c.op)){
    const report=c.op==='timer'?timerText():visible().map(s=>dateName(s.day)+state.robots[s.robot]+'，'+range(s).replace('–','至')+'，'+(employee(s.employeeId)?.name||'待补岗')).join('。')||'暂无班次'
    return shiftAnswer('排班建议',report)
  }
  if(!['mine','fill','leave'].includes(c.op)){window.ShopTalk.close('shift');return action(c.op)}
  const currentState=await api('state')
  const today=currentState.today
  const day=targetDay(c,today)
  const next=c.op==='leave'&&c.offset===undefined&&c.weekday===undefined&&c.period===undefined
  let snapshot=currentState.days.includes(day)?currentState:await api('state?date='+day)
  const mine=()=>snapshot.slots.filter(s=>s.employeeId===who && (next?at(s,s.start)>=snapshot.now:s.day===day)
    && (c.period===undefined||period(s)===c.period)).sort((a,b)=>at(a,a.start)-at(b,b.start))
  if(next&&!mine().length){
    const following=targetDay({offset:7},today)
    snapshot=await api('state?date='+following)
  }
  const slots=mine()
  const title=dateName(day)+(state.periods[c.period]??'')
  if(c.op==='mine'){
    const report=person().name+'，'+title+'，'+(slots.map(s=>range(s).replace('–','至')+' '+state.robots[s.robot]).join('。')||'没有安排班次。')
    return shiftAnswer('我的班次',report)
  }
  if(c.op==='leave'){
    if(!slots.length)throw Error(next?'本周和下周没有待上的班次。':'这个时段没有你的班次。')
    if(!next&&slots.length!==1)throw Error('有多个班次，请指定早班、午班或晚班。')
    const s=slots[0]
    if(snapshot.sessions.some(t=>t.shiftId===s.id))throw Error('班次已签到，无法请假。')
    if(viewMode==='partner')return applyFor(s,'leave')
    pendingCommand={slot:s}
    return dialog('确认登记缺勤并补岗',`<p>${esc(person().name)} · ${dateName(s.day)} ${range(s)} · ${state.robots[s.robot]}</p>${btn('confirm','确认本班缺勤并补岗','primary')}`)
  }
  const targets=snapshot.slots.filter(s=>s.day===day&&(c.period===undefined||period(s)===c.period))
  const count=targets.filter(s=>!s.employeeId).length
  if(!count)return announce(title+(targets.length?'已排满，无需补岗。':'没有设置班次。'))
  const preview=await api('fill/preview','POST',{day,period:c.period})
  if(!preview.changes.length)return shiftAnswer('补岗预览',title+' 暂无可调整的空位。')
  const proposed=preview.changes.map(s=>'<li>'+range(s)+' '+esc(state.robots[s.robot])+' · '+esc(s.name?displayName(s.name):'待协调')+'<br><span class="muted">'+esc(displayName(s.reason))+'</span></li>').join('')
  const html='<p>'+title+'，可补 '+preview.filled+' 班，仍缺 '+preview.remaining+' 班。当前班表未变。</p><ul class="stack">'+proposed+'</ul>'
  pendingCommand={day,period:c.period,expected:preview.changes.map(s=>[s.shiftId,s.employeeId])}
  return dialog('补岗预览',html+(preview.filled?btn('confirm','确认补齐空位','primary'):'')+btn('close','保留原班表','soft'))
}
async function fill(day,p,expected){
  return mutate('fill','POST',{day,period:p,expected},v=>dateName(day)+(state.periods[p]??'')+' 已补 '+v.filled+' 班，仍缺 '+v.remaining+' 班。'+v.reasons.join(' '),0,day)
}
function leave(s,autoFill=true,expectedReplacement){
  return mutate('shifts/'+s.id+'/leave','POST',{day:s.day,employeeId:s.employeeId,autoFill,expectedReplacement},
    v=>dateName(s.day)+' '+range(s)+' 已登记缺勤。'+(v.employeeId?'已更新班表并匹配替补。':'')+v.reason,0,s.day)
}
async function mutate(url,method,body,notice,after=page,day=date) {
  const result=await api(url,method,body)
  close()
  await load(day)
  page=after
  const message=typeof notice==='function'?notice(result):notice
  feedback=page===0?message:''
  showResult=url==='ai/judge/override'
  render(!showResult)
  if(showResult)focusResult()
  announce(message)
}
async function action(cmd,text=''){
  const [op,arg]=cmd.split(':'),id=Number(arg)
  switch(op) {
    case 'close':return close()
    case 'qr':return showQrDialog()
    case 'readAt':{
      const mine=arg==='mine'
      if(viewMode!=='split')return action(mine?'mineRead':'read')
      const frame=$(mine?'#partnerFrame':'#mgrFrame')
      frame.contentWindow.postMessage({type:'cafe-read',op:mine?'mineRead':'read'},location.origin)
      return
    }
    case 'frameVoice':return voice()
    case 'speakTo':{
      close()
      const frame=$('#'+arg+'Frame')
      frame.scrollIntoView({block:'nearest'})
      frame.contentDocument?.querySelector('#voice')?.click()
      return
    }
    case 'shellEmp':{
      if(!employee(id)||id===who)return
      who=id
      $('#partnerFrame').src='./?role=partner&emp='+who+'&embed=1'
      $('#partnerLink').href='./?role=partner&emp='+who
      $('#shellEmpLabel').textContent=displayName(person().name)
      $('#shellEmp').value=String(who)
      $('#roles').innerHTML=roleLinks()
      for(const b of document.querySelectorAll('[data-do^="shellEmp:"]'))b.setAttribute('aria-pressed',String(b.dataset.do===cmd))
      keyboardHints($('#roles'))
      return announce('个人班表已切换至'+person().name)
    }
    case 'assess':{
      const form=$('#aiForm')
      form.hidden=!form.hidden
      $('[data-do="assess"]').setAttribute('aria-expanded',String(!form.hidden))
      if(!form.hidden){
        $('#chosenShift').textContent=form.elements.shiftId.selectedOptions[0]?.textContent
        form.elements.mode.focus()
      }
      return announce(form.hidden?'已收起评估表单':'请选择要评估的班次和接班同胞')
    }
    case 'mineRead':{
      const mySlots=state.slots.filter(s=>s.employeeId===who&&s.day===state.today)
      const words=person().name+'，今日 '+dateName(state.today)+'，'+(mySlots.map(s=>range(s).replace('–','至')+' '+state.robots[s.robot]+(at(s,s.end)<=now()?'，已结束':s.confirmed?'，已确认出勤':'，待确认出勤')).join('。')||'今日没有安排班次。')
      announce('正在播报我的今日班次',false)
      return say(words)
    }
    case 'confirmShift':{
      const s=shift(id)
      if(!s||at(s,s.end)<=now())throw Error('班次已结束或发生变化，请刷新后再确认')
      return mutate('shifts/'+s.id+'/confirm','POST',{day:s.day,employeeId:s.employeeId},'已确认 '+dateName(s.day)+' '+range(s)+' 出勤，店长端同步已更新',0,s.day)
    }
    case 'calendar':case 'payroll':{
      const month=$('#payMonth')?.value||date.slice(0,7)
      return op==='payroll'?fileExport('export/payroll.csv?month='+month,month+'-月度薪资.csv'):fileExport('export/schedule.ics?month='+month,month+'-暖屿班表.ics')
    }
    case 'printCafe':return window.print()
    case 'settlements':return fileExport('settlement.csv','暖屿-结算单.csv')
    case 'acceptRequest':case 'declineRequest':
      return mutate('leave-requests/'+id+'/respond','POST',{accept:op==='acceptRequest'},op==='acceptRequest'?'已同意接班，等待店长审批':'已婉拒，原班表不变',0)
    case 'approveRequest':case 'rejectRequest':
      return mutate('leave-requests/'+id+'/decide','POST',{decision:op==='approveRequest'?'approved':'rejected'},r=>r.status==='rejected'?'已驳回，原班表不变':r.assignments.some(a=>!a.employeeId)?'已批准，暂时没有合适人选，请安排补岗':'已批准，班表与通知已同步更新',0)
    case 'partnerSwap':case 'partnerLeave':{
      const s=shift(id)
      if(!s)throw Error('班次已变化，请刷新后再操作')
      return applyFor(s,op==='partnerSwap'?'swap':'leave')
    }
    case 'tab':case 'work':case 'ledger':{
      close()
      if(op==='work'&&id&&viewMode!=='partner')who=id
      page=op==='tab'?id:op==='work'?1:2
      await load(page===1?null:date)
      render(true)
      return announce((viewMode==='partner'?partnerTabs:tabs)[page][0])
    }
    case 'prev':case 'next':case 'week':case 'day':case 'date':case 'todayDate':case 'today':{
      close()
      feedback=''
      let d=date
      if(op==='today'||op==='todayDate')d=null
      if(op==='date')d=arg
      if(op==='prev'||op==='next')d=new Date(Date.parse(date)+(op==='prev'?-1:1)*(scope==='week'?7:1)*86400000).toISOString().slice(0,10)
      await load(d)
      if(op==='week'||op==='day')scope=op
      const narrowWeek=scope==='week'&&op==='date'&&$('.board tbody td:not(.selected)')?.getClientRects?.().length===0
      if(op==='today'||(op==='date'&&!narrowWeek))scope='day'
      page=0
      showResult=false
      render(op==='today')
      const daily=scope==='day'||narrowWeek
      return announce((daily?dateName(date):month(state.days[0])+'起一周')+'，'+(daily?visible().filter(s=>s.day===date):visible()).length+' 个班次')
    }
    case 'generate':return mutate('schedule','POST',{day:date,scope},v=>'已完成'+(scope==='week'?'全周':'当日')+'排班，本周时段冲突 '+v.conflicts+'，待补岗 '+v.vacant+'。已核对培训、时段、技能和休息间隔，优先安排周工时较少的伙伴。')
    case 'slot':return showSlot(shift(id))
    case 'add':return showAdd()
    case 'remove':return dialog('确认删除班次？','<p>'+dateName(shift(id).day)+' '+range(shift(id))+' '+state.robots[shift(id).robot]+'</p>'+btn('delete:'+id,'确认删除','primary'))
    case 'leave':case 'vacate':{
      const s=shift(id)
      if(state.signedRole!=='manager')return leave(s,op==='leave')
      pendingCommand={slot:s,autoFill:op==='leave'}
      return dialog('确认已核实缺勤',`<p>${esc(displayName(employee(s.employeeId).name))} · ${dateName(s.day)} ${range(s)}。本班将${op==='leave'?'自动匹配替补':'保留空位'}，不影响其他班次。</p>${btn('confirm','确认登记','primary')}`)
    }
    case 'fillSlot':return fill(shift(id).day,period(shift(id)))
    case 'confirmClock':{
      const cmd=pendingCommand
      if(!cmd?.timerOp||cmd.employeeId!==who)throw Error('请重新核对本人班次。')
      await load(null)
      if(cmd.sessionId!==active()?.id||cmd.shiftId!==current()?.id||cmd.employeeId!==who)
        throw Error('当前班次或计时已变化，请核对后重试。')
      return action(cmd.timerOp)
    }
    case 'applySubstitute':{
      const s=pendingCommand?.substitute
      if(!s||s.shiftId!==id||viewMode!=='manager')throw Error('建议已更新，请重新查询。')
      const choice=$('input[name=replacementPick]:checked')
      const next=s.candidates.length?Number(choice?.value):null
      if(s.candidates.length&&!s.candidates.some(c=>c.id===next))throw Error('请选择接班人。')
      return leave({id:s.shiftId,day:s.day,employeeId:s.currentEmployee.id},true,next)
    }
    case 'confirm':return pendingCommand.slot?leave(pendingCommand.slot,pendingCommand.autoFill??true):fill(pendingCommand.day,pendingCommand.period,pendingCommand.expected)
    case 'repeat':return say(pendingCommand.report)
    case 'delete':return mutate('shifts/'+id,'DELETE',{day:shift(id).day},'班次已删除')
    case 'announce':return edit('announcement')
    case 'note':return edit('note',id)
    case 'tip':return viewMode==='partner'?null:edit('lesson',id)
    case 'phrase':$('textarea').value=text+'。';return announce('已选用短句')
    case 'train':
      await action('work')
      return showLesson(Math.max(0,person().training.indexOf(null)))
    case 'lesson':return showLesson(id)
    case 'answer':return mutate('training','POST',{employeeId:who,courseId:id,answer:text},e=>ready(e)?'培训全部完成，已解锁上岗':'已完成'+state.lessons[id][0]+'打卡',1)
    case 'start':{
      const displayed=$('#main [data-do="start"]')?.dataset?.shift
      await load(null)
      const s=current()
      if(!panel.open && displayed && String(s?.id??'practice')!==displayed){
        render(true)
        return announce('当前班次已变化，请核对岗位后再打卡。')
      }
      return mutate('sessions','POST',s?{employeeId:who,shiftId:s.id}:{employeeId:who,practice:true},s?'已上岗，开始计时':'模拟上岗已开始，练习不计入正式工时',1)
    }
    case 'pause':case 'resume':case 'finish':{
      const t=active()
      if(!t)throw Error('没有正在进行的班次')
      return mutate('sessions/'+t.id+'/'+op,'POST',{},v=>op==='finish'?mode(v)+'结算完成，有效时长 '+billedTime(v.effectiveMs)+'，'+money(v.amountCents)+' 元':op==='pause'?'已暂停计时':'已继续计时',op==='finish'?2:1)
    }
    case 'detail':{
      const t=state.sessions.find(v=>v.id===id)
      return dialog('结算明细 #'+id,`<p>${esc(employee(t.employeeId).name)} · ${mode(t)} · ${t.automatic?'到时自动结算':'主动签退'}</p>
      <p>签到　${stamp(t.startedAt,true)}<br>签退　${stamp(t.endedAt,true)}</p>
      <h3>有效计时分段</h3>${t.segments.map(([a,b])=>'<p>'+stamp(a,true)+' 至 '+stamp(b,true)+'<br>'+exactDuration(b-a)+'</p>').join('')}
      <strong>有效工时 ${exactDuration(t.effectiveMs)} · 每小时 ${money(t.hourlyCents)}<br>本次金额 ${money(t.amountCents)}${t.shiftId?'':'（模拟试算）'}</strong>`)
    }
    case 'aiAudit':return judge({mode:'audit',day:date??state.today})
    case 'aiAdopt':{
      const j=state.judgement
      if(!j||(arg&&j.id!==arg))throw Error('裁决已更新，请刷新后再采纳')
      if(!canAdopt(j))throw Error('当前裁决没有可采纳的重排方案')
      return judge({...j.input,auto_execute:true})
    }
    case 'aiOverride':{
      if(page!==0){page=0;render()}
      return showOverride(arg??state.judgement?.id)
    }
    case 'aiRead':{
      const words=verdictText(state.judgement)
      announce('正在朗读裁决，按 Escape 停止',false)
      return say(words)
    }
    case 'reason':$('#override textarea').value=text;return announce('已填入覆写理由')
    case 'simulate':return command(text)
    case 'listen':
      stopListening()
      stopSpeak(window)
      rec=listen(window,v=>{ $('#words').value=v;run(()=>command(v)) },announce,$('#browserMode').checked)
      rec.onend=()=>{rec=null}
      return announce('正在聆听，请说一句口令',false)
    case 'timer':case 'read':{
      const words=op==='timer'?timerText():visible().map(s=>dateName(s.day)+state.robots[s.robot]+'，'+range(s).replace('–','至')+'，'+(employee(s.employeeId)?.name||'待补岗')).join('。')||'暂无班次'
      announce('正在朗读，按 Escape 停止',false)
      say(words)
    }
  }
}
async function run(fn){
  if(busy)return
  busy=true
  try{await fn()}catch(error){window.ShopTalk.close('shift');announce(error.message)}finally{busy=false}
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do],a[data-do]')
  if(b?.tagName==='A')e.preventDefault()
  if(b)run(()=>action(b.dataset.do,b.textContent))
})
function stopReading(){
  stopSpeak(window)
  stopListening()
}
// 同源双端共用一套偏好，焦点在任一端时都能停止朗读。
function stopAll(){
  const host=isEmbed?window.parent:window
  if(!host.document?.querySelectorAll){stopReading();return}
  for(const doc of [host.document,...[...host.document.querySelectorAll('.split-grid iframe')].map(f=>f.contentDocument)])
    doc?.dispatchEvent(new Event('cafe-stop'))
}
document.addEventListener('cafe-stop',stopReading)
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    stopAll()
    if(!panel.open)announce('已停止朗读',false)
    return
  }
  if(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.repeat){
    const id={KeyL:'large',KeyA:'auto',KeyV:'voice',KeyK:'keys'}[e.code]
    if(!id)return
    e.preventDefault()
    if(panel.open&&['voice','keys'].includes(id))return
    const root=isEmbed&&['large','auto'].includes(id)?window.parent.document:document
    root.getElementById(id)?.click()
    return
  }
  if(e.target.matches?.('.slot')&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    const slot=e.target,cell=slot.closest('td'),row=cell.parentElement
    const siblings=[...row.querySelectorAll('td')].filter(td=>td.getClientRects().length)
    const col=siblings.indexOf(cell)
    const slots=td=>[...td.querySelectorAll('.slot')]
    const horizontal=e.key==='ArrowLeft'||e.key==='ArrowRight'
    const delta=e.key==='ArrowLeft'||e.key==='ArrowUp'?-1:1
    const list=horizontal?siblings: [...document.querySelectorAll('.board tbody .slot')].filter(b=>b.getClientRects().length&&b.closest('td').cellIndex===cell.cellIndex)
    const next=list[(horizontal?col:list.indexOf(slot))+delta]
    if(next){
      e.preventDefault()
      const choices=horizontal?slots(next):[next]
      choices[Math.min(slots(cell).indexOf(slot),choices.length-1)]?.focus()
    }
  }
})
document.addEventListener('submit',e=>{
  e.preventDefault()
  const f=e.target
  run(()=>{
    if(f.id==='requestForm'){
      const fields=new FormData(f)
      const body={employeeId:who,shiftDate:f.dataset.date,shiftId:Number(f.dataset.shift),type:f.dataset.kind,reason:fields.get('reason')}
      if(body.type==='swap')body.targetEmployeeId=Number(fields.get('targetEmployeeId'))
      return mutate('leave-requests','POST',body,body.type==='swap'?'邀请已提交，请等待对方确认':'请假已提交，请等待店长审批',0,body.shiftDate)
    }
    if(f.id==='copy')return mutate(f.dataset.url,'PUT',{text:$('textarea').value},'已保存')
    if(f.id==='command')return command($('#words').value)
    if(f.id==='override'){
      const v=Object.fromEntries(new FormData(f))
      return mutate('ai/judge/override','POST',{judgementId:f.dataset.id,decision:v.decision,reason:v.reason},
        j=>'已人工覆写为「'+j.final_label+'」，已保存复核记录',0)
    }
    if(f.id==='aiForm'){
      const v=Object.fromEntries(new FormData(f)),s=shift(Number(v.shiftId))
      if(!s)throw Error('请选择班次')
      const body={mode:v.mode,day:s.day,auto_execute:v.auto==='on'}
      if(v.note?.trim())body.note=v.note.trim()
      if(v.mode==='swap')Object.assign(body,{shiftId:s.id,employeeId:Number(v.employeeId)})
      else{
        if(!s.employeeId)throw Error('该班次待补岗，无需缺勤处理，可一键体检后补齐')
        body.employeeId=s.employeeId
      }
      return judge(body)
    }
    const v=Object.fromEntries(new FormData(f))
    const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(-2))
    return mutate('shifts','POST',{day:v.day,robot:+v.robot,start:minutes(v.start),end:minutes(v.end)},s=>dateName(s.day)+'已安排'+employee(s.employeeId).name)
  })
})
document.addEventListener('change',e=>{
  if(e.target.form?.id==='aiForm'){
    const fields=e.target.form.elements
    const replacement=fields.employeeId
    if(e.target.name==='shiftId')$('#chosenShift').textContent=fields.shiftId.selectedOptions[0]?.textContent
    replacement.disabled=fields.mode.value==='absence'
    fields.auto.disabled=!replacement.disabled
    fields.auto.closest('label').hidden=fields.auto.disabled
    if(fields.auto.disabled)fields.auto.checked=false
    const currentId=shift(Number(fields.shiftId.value))?.employeeId
    for(const option of replacement.options)option.disabled=currentId===Number(option.value)
    if(replacement.selectedOptions[0]?.disabled)replacement.value=[...replacement.options].find(o=>!o.disabled)?.value??''
    if(e.target.name==='mode')announce(replacement.disabled?'将评估这位同胞当天的全部班次':'将评估所选班次的接班人选')
    return
  }
  if(e.target.id==='shellEmp'){
    return action('shellEmp:'+e.target.value)
  }
  if(!['who','voiceWho'].includes(e.target.id))return
  who=Number(e.target.value)
  if(page===1)render()
  if(panel.open)voice()
  $(panel.open?'#voiceWho':'#who').focus()
  announce(timerText())
})
function setAuto(on){
  automatic=on
  $('#auto').setAttribute('aria-pressed',String(on))
  try{localStorage.setItem('autoRead',String(on))}catch{}
}
try{setAuto(localStorage.getItem('autoRead')==='true')}catch{}
$('#auto').onclick=()=>{
  setAuto(!automatic)
  if(!automatic)stopAll()
  announce(automatic?'已开启自动朗读，按 Escape 停止本次朗读':'自动朗读已关闭')
}
$('#auto').innerHTML=icon('sound')+'自动朗读'
$('#keys').innerHTML=icon('keys')+'键盘快捷键'
$('#keys').onclick=()=>dialog('键盘快捷键',`<dl class="shortcuts">
  ${[['Tab / Shift + Tab','前进或返回上一个控件'],['Enter / 空格','操作当前按钮'],['方向键','在班表内移动'],['Escape','停止朗读并关闭对话框'],['Alt + Shift + L','大字高对比模式'],['Alt + Shift + A','自动朗读'],['Alt + Shift + V','排班助手'],['Alt + Shift + K','键盘快捷键']].map(([k,v])=>`<div><dt><kbd>${k}</kbd></dt><dd>${v}</dd></div>`).join('')}</dl>`)
$('#voice').innerHTML=icon('mic')+'排班助手'
$('#voice').onclick=()=>{if(state)voice()}
function contrast(on){
  largeMode(document.documentElement,$('#large'),on)
  try{localStorage.setItem('contrast',String(on))}catch{}
}
try{contrast(localStorage.getItem('contrast')==='true')}catch{}
$('#large').onclick=()=>{
  const on=$('#large').getAttribute('aria-pressed')!=='true'
  contrast(on)
  announce(on?'已开启大字与高对比度':'已恢复标准显示')
}
if(hasLocation){
  if(!isEmbed){
    $('#roles').innerHTML=roleLinks()
    const readControls=viewMode==='split'?[['board','店长班表'],['mine','我的今日班次']]:viewMode==='partner'?[['mine','我的今日班次']]:[['board','当前排班']]
    $('#readActions').innerHTML=readControls.map(([key,label])=>btn('readAt:'+key,label,'soft','sound')).join('')
    document.addEventListener('click',e=>{
      const active=e.target.closest('.bar-menu summary')?.parentElement
      for(const d of document.querySelectorAll('.bar-menu[open]'))if(d!==active&&!e.target.closest('#auto'))d.open=false
    })
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape')for(const d of document.querySelectorAll('.bar-menu[open]')){d.open=false;d.querySelector('summary')?.focus()}
    })
  }
  if(isEmbed)window.addEventListener('message',e=>{
    if(e.origin===location.origin&&e.source===parent&&e.data?.type==='cafe-read'&&state){
      if(viewMode==='partner'&&e.data.op==='mineRead')run(()=>action('mineRead'))
      if(viewMode==='manager'&&e.data.op==='read')run(()=>action('read'))
    }
  })
  window.addEventListener('storage',e=>{
    if(e.key==='contrast')largeMode(document.documentElement,$('#large'),e.newValue==='true')
    if(e.key==='autoRead'){
      automatic=e.newValue==='true'
      $('#auto').setAttribute('aria-pressed',String(automatic))
      if(!automatic)stopReading()
    }
  })
}
if(hasLocation)window.addEventListener('enterprise-session',async()=>{
  stopAll()
  if(panel.open)close()
  state=null
  main.textContent='正在核对当前身份…'
  $('#nav').replaceChildren()
  try{
    const r=await (globalThis.SaigEnterprise?.authorizedFetch||fetch)('./api/state')
    if(!r.ok){main.textContent='当前门店已启用登录。请在企业控制台使用本人的账号登录。';return}
    const data=await r.json()
    if(data.signedRole)location.replace('./?role='+data.signedRole+(data.signedRole==='partner'?'&emp='+data.employees[0].id:''))
    else location.reload()
  }catch{main.textContent='连接中断，请刷新后重新登录。'}
})
await run(async()=>{await load(null);render()})
if(!state)main.innerHTML='<p>未能读取班表，请在企业控制台登录本人账号，或检查连接后重试。</p><a class="role-link soft" href="">重新加载</a>'
setInterval(()=>{
  if(!state||busy||viewMode==='split')return
  const t=active()
  if($('#timer')&&t){
    $('#timer').textContent=duration(elapsed(t))
    $('#estimate').textContent=estimate(t)
    const minutes=Math.floor(elapsed(t)/60000)
    const timer=$('#timer')
    if(!panel.open && running(t) && minutes>0 && timer.dataset.minute!==String(minutes)){
      if(timer.dataset.minute!==undefined)announce(timerText())
      timer.dataset.minute=String(minutes)
    } else if(timer.dataset.minute===undefined)timer.dataset.minute=String(minutes)
  }
  if(!panel.open && page===1 && !t && $('#timer') && (
    state.today!==stamp(now(),true).slice(0,10) ||
    (!!current())!==($('#main [data-do="start"]')?.textContent==='上岗打卡'))){
    return run(async()=>{await load(null);render();announce('已更新当前班次，请核对后打卡。')})
  }
  if(!panel.open && state.sessions.some(v=>!v.endedAt&&v.limit<=now()))
    run(async()=>{await load();render();announce('已到班次上限，自动结算完成')})
},1000)
if(hasLocation && viewMode!=='split'){
  setInterval(async()=>{
    if(!state||busy||polling||panel.open||document.activeElement?.id==='payMonth')return
    polling=true
    try{
      const r=await fetch('./api/health')
      if(!r.ok)return
      const h=await r.json()
      if(h.revision&&h.revision!==state.revision){
        const previous=state
        const snapshot=await api('state?date='+date)
        if(busy||panel.open||previous!==state||$('#aiForm')?.hidden===false)return
        state=snapshot
        ref=performance.now()
        showResult=$('#aiVerdict details')?.open??false
        render()
        const ev=state.events?.[0]
        if(ev?.summary)announce('已同步最新动态：'+ev.summary,false)
      }
    }catch{}finally{polling=false}
  },1500)
}

/* ---------- SaigEnterprise Console ---------- */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: 'header .bar .tools',
      hideFloatingTrigger: true,
      csvActions: [
      { id: 'payroll', label: '月度工时与应发薪酬表', exportUrl: './api/export/payroll.csv' },
      { id: 'settlement', label: '排班工时明细表', exportUrl: './api/settlement.csv' }
      ],
    printActions: [{ label: '导出手机日历 (.ics)', href: './api/export/schedule.ics' }]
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
