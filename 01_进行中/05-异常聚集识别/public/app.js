window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
const $=id=>document.getElementById(id)
const names={surge:'沿江通道',corner:'街角广场',queue:'陶仙居门前',show:'街头演出区',upload:'现场图片 · 匿名示意'}
const sceneKinds={surge:'异常触发对照',corner:'异常触发对照',queue:'白名单静默对照',show:'白名单静默对照',upload:'现场导入序列'}
const pending='聚集提示 · 待人工复核'
const confirmedStatus='人工复核确认'
const engineLabel=e=>e==='合成色块'?'在线模拟视觉引擎（合成样例）':e
let rules,scene,index,current,timer,toastTimer,activeReport,version=0
const images=new Map(),previews=new Map()
const sourceName=key=>key==='upload'?'本机匿名处理':'合成样例'
let judgedKey='',judgeTimer,loading=false,saving=false,failedScene
function slipState(report){
  if(!report?.boardAlertId)return '本机已归档，看板尚未确认接收'
  return '看板已接收摘要 · 事件 '+report.boardAlertId.replace(/^ALT-\d{2}/,'')
}
const safeError=e=>e?.message&&/[\u4e00-\u9fa5]/.test(e.message)&&!/[a-z]{3,}/i.test(e.message)?e.message:'连接中断，请重试'
async function api(url,method='GET',value){
  const r=await fetch('/api/'+url,{method,...(value?{headers:{'Content-Type':'application/json'},body:JSON.stringify(value)}:{})})
  const result=await r.json()
  if(!r.ok)throw Error(result.error)
  return result
}
function notice(message){
  const toast=$('toast')
  ;(document.querySelector('dialog[open]')||document.body).append(toast)
  toast.textContent=message;toast.hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,4500)
}
window.addEventListener('unhandledrejection',e=>notice(safeError(e.reason)))
const toneOf=type=>type==='短时突增'?'#EF4444':type==='滞留围聚'?'#F59E0B':'#38BDF8'
// 品牌站 AI 摄影示意：合成序列只换展示层，上传序列、白名单编辑与检测数据保持原样。
const plate={algo:false}
function plateKey(frame){
  const d=Number(frame.density)||0
  if(scene?.key==='queue')return 'queue'
  if(d<35)return 'quiet'
  if(d<65&&scene?.key!=='show')return 'busy'
  return {surge:'river',corner:'circle',show:'gather'}[scene?.key]||'crowd'
}
function plateSwitch(){
  const stage=$('main')?.parentElement
  if(!stage)return
  let btn=stage.querySelector('.plate-switch')
  if(!window.StreetPlate||!scene||scene.key==='upload'){if(btn)btn.hidden=true;return}
  if(!btn){
    btn=document.createElement('button');btn.type='button';btn.className='plate-switch'
    btn.style.cssText='position:absolute;left:12px;bottom:12px;z-index:2;padding:5px 11px;border-radius:7px;border:1px solid #ffffff55;background:#0B1220d0;color:#F1F5F9;font:600 12px -apple-system,"PingFang SC",sans-serif;cursor:pointer'
    btn.onclick=()=>{plate.algo=!plate.algo;render(index,current?.id)}
    stage.append(btn)
  }
  btn.hidden=false
  btn.textContent=plate.algo?'切回 AI 示意画面':'切到算法图层核对'
  btn.setAttribute('aria-pressed',String(plate.algo))
}
function paintPlate(canvas,frame,accent){
  const c=canvas.getContext('2d'),tok=canvas.plateTok=Symbol()
  const again=()=>{
    if(canvas.plateTok!==tok)return
    c.save()
    c.fillStyle='#0F1A2C';c.fillRect(0,0,960,540)
    window.StreetPlate.draw(c,plateKey(frame),0,0,960,540,again)
    c.fillStyle='#0B1220c8';c.fillRect(14,14,132,36)
    c.fillStyle=accent||'#38BDF8';c.fillRect(14,14,3,36)
    c.fillStyle='#F1F5F9';c.font='600 19px ui-monospace,Menlo,monospace';c.fillText(frame.time,28,39)
    const note='AI 示意场景 · 白名单外 '+frame.count+' 人 · 聚拢度 '+frame.density+'%（合成参数）· 人体框见算法图层'
    c.font='500 16px -apple-system,"PingFang SC",sans-serif'
    const w=c.measureText(note).width
    c.fillStyle='#0B1220c8';c.fillRect(14,540-46,w+24,32)
    c.fillStyle='#F1F5F9';c.fillText(note,26,540-24)
    c.restore()
  }
  again()
}
function paint(canvas,frame,points,accent){
  canvas.plateTok=null
  if(canvas.id==='main')plateSwitch()
  if(window.StreetPlate&&!plate.algo&&!points&&scene&&scene.key!=='upload'&&frame.image)return paintPlate(canvas,frame,accent)
  const c=canvas.getContext('2d')
  c.fillStyle='#0F1A2C';c.fillRect(0,0,960,540)
  if(frame.image){
    const im=images.get(frame.image)
    if(im?.naturalWidth)c.drawImage(im,0,0)
    c.fillStyle='#0B122024';c.fillRect(0,0,960,540)
  }else{
    const preview=previews.get(frame.time)
    if(preview){
      c.imageSmoothingEnabled=false
      c.drawImage(preview,0,0,960,540)
      c.fillStyle='#0B1220a0';c.fillRect(0,0,960,540)
    }
    c.strokeStyle='#94a3b81f';c.lineWidth=1
    for(let x=0;x<960;x+=48)for(let y=0;y<540;y+=48)c.strokeRect(x,y,48,48)
    c.fillStyle='#cbd5e1';c.font='500 18px -apple-system,"PingFang SC",sans-serif';c.fillText(preview?'全图像素化 · 匿名人体框':'匿名人体框示意 · 原图未保存',20,516)
  }
  function polygon(p,edit=false){
    if(!p.length)return
    c.beginPath()
    for(const [x,y] of p)c.lineTo(x*960,y*540)
    if(p.length>=3)c.closePath()
    c.fillStyle='#10b98124';c.fill()
    c.lineWidth=2.5;c.strokeStyle='#10B981';c.setLineDash(edit?[]:[10,6]);c.stroke();c.setLineDash([])
    if(edit)for(const [x,y] of p){
      c.beginPath();c.arc(x*960,y*540,6,0,Math.PI*2);c.fillStyle='#F1F5F9';c.fill();c.stroke()
    }
  }
  if(points)polygon(points,true)
  else for(const zone of rules.zones)if(frame.zones.includes(zone.name))polygon(zone.points)
  for(const {cx,cy,w,h,muted} of frame.boxes){
    const x=(cx-w/2)*960,y=(cy-h/2)*540
    c.strokeStyle='#0B1220d0';c.lineWidth=4.5;c.strokeRect(x,y,w*960,h*540)
    c.strokeStyle=muted?'#10B981':(accent||'#38BDF8');c.lineWidth=2.4;c.strokeRect(x,y,w*960,h*540)
  }
  if(!points){
    c.fillStyle='#0B1220c8';c.fillRect(14,14,132,36)
    c.fillStyle=accent||'#38BDF8';c.fillRect(14,14,3,36)
    c.fillStyle='#F1F5F9';c.font='600 19px ui-monospace,Menlo,monospace';c.fillText(frame.time,28,39)
  }
}
function graph(frames){
  const max=Math.max(20,Math.ceil(Math.max(...frames.map(f=>f.count))/4)*4)
  const first=frames[0],last=frames.at(-1)
  const x=f=>26+346*(f.sec-first.sec)/Math.max(1,last.sec-first.sec)
  const y=(n,m)=>122-108*n/m
  let svg=''
  const label=(x,y,text,align='start',fill='#526379')=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'" text-anchor="'+align+'">'+text+'</text>'
  for(let i=0;i<=4;i++){
    const h=y(i,4)
    svg+='<path d="M26 '+h+'h346" stroke="#94a3b8" stroke-opacity="'+(i?0.12:0.3)+'"/>'+label(20,h+4,max*i/4,'end','#1D4ED8')+label(398,h+4,i*25,'end','#445875')
  }
  if(current){
    const ex=x(scene.frames[current.index]),tone=toneOf(current.type)
    svg+='<path d="M'+ex+' 12v110" stroke="'+tone+'" stroke-width="1.4" stroke-dasharray="4 3"/>'
    svg+='<rect x="'+(ex-3.5)+'" y="8" width="7" height="7" rx="1.5" fill="'+tone+'"/>'
  }
  if(frames.length>1){
    const area=frames.map(f=>x(f)+','+y(f.count,max)).join(' ')
    svg+='<polygon fill="#38BDF8" fill-opacity="0.1" points="'+x(first)+',122 '+area+' '+x(last)+',122"/>'
  }
  for(const [key,m,color,dash] of [['count',max,'#1D4ED8',''],['density',100,'#425875','5 3']]){
    const coords=frames.map(f=>x(f)+','+y(f[key],m)).join(' ')
    svg+='<polyline stroke="'+color+'" stroke-width="2.2" fill="none" stroke-linejoin="round" stroke-linecap="round"'+(dash?' stroke-dasharray="'+dash+'"':'')+' points="'+coords+'"/>'
    for(const f of frames)svg+='<circle cx="'+x(f)+'" cy="'+y(f[key],m)+'" r="'+(frames.length>30?1.3:2.6)+'" fill="#fff" stroke="'+color+'" stroke-width="1.5"><title>'+f.time+' · '+f[key]+(key==='density'?'%':' 人')+'</title></circle>'
  }
  svg+=label(24,146,first.time)
  if(frames.length>1)svg+=label(374,146,last.time,'end')
  if(frames.length>4)svg+=label(199,146,frames[Math.floor(frames.length/2)].time,'middle')
  $('chart').innerHTML=svg
  $('period').textContent=(last.sec-first.sec)+' 秒'
  $('chartFocus').textContent=current?'提示 '+scene.frames[current.index].time:''
  $('chart').setAttribute?.('aria-label',frames.map(f=>f.time+'，'+f.count+' 人，聚拢度 '+f.density+'%').join('。'))
}
function ticks(){
  const n=scene.frames.length,span=Math.max(1,n-1)
  let s=''
  if(n<=60)for(let i=0;i<n;i++)s+='<rect x="'+(i/span*100-0.15)+'" y="5" width="0.3" height="3" fill="#475569"/>'
  for(const e of scene.events)s+='<rect x="'+(e.index/span*100-0.7)+'" y="0" width="1.4" height="8" rx="0.4" fill="'+toneOf(e.type)+'"/>'
  $('ticks').innerHTML=s
}
function render(i,selected){
  index=Number(i)
  const f=scene.frames[index],frames=scene.frames.slice(0,index+1)
  const events=scene.events.filter(e=>e.index<=index)
  current=events.find(e=>e.id===selected)||events.at(-1)
  $('event').hidden=events.length<2
  $('event').replaceChildren(...events.map(e=>new Option(scene.frames[e.index].time,e.id,false,e===current)))
  $('time').textContent=f.time;$('engine').textContent=engineLabel(f.engine)
  $('sourceLabel').textContent=sourceName(scene.key)
  $('sceneKind').textContent=sceneKinds[scene.key]||''
  $('sceneKind').classList.toggle('alert',scene.key==='surge'||scene.key==='corner')
  $('sceneKind').classList.toggle('calm',scene.key==='queue'||scene.key==='show')
  $('range').value=index;$('step').textContent=(index+1)+' / '+scene.frames.length
  $('total').textContent=f.boxes.length;$('count').textContent=f.count
  $('silent').textContent=f.boxes.length-f.count;$('density').textContent=f.density+'%'
  $('density').classList.toggle('hot',f.density>=65)
  $('duration').textContent=f.zones.length?f.zones.join(' · '):'连续围聚 '+f.duration+' 秒'
  paint($('main'),f)
  const shot=current?scene.frames[current.index]:f
  const type=current?.type||(f.boxes.length>f.count?'白名单静默':'观察中')
  paint($('shot'),shot,null,current?toneOf(current.type):null)
  $('shotState').textContent=current?'提示时刻':'当前画面'
  $('status').textContent=current?.status||'暂无提示'
  $('status').classList.toggle('pending',current?.status===pending)
  $('status').classList.toggle('done',!!current&&current.status!==pending)
  $('type').textContent=type
  for(const [cls,hit] of [['danger',type==='短时突增'],['warn',type==='滞留围聚'],['ok',type==='白名单静默']]){
    $('type').classList.toggle(cls,hit);$('evidence').classList.toggle(cls,hit)
  }
  $('reason').textContent=current?current.reason:((f.boxes.length-f.count)?'区域及时段命中，静默 '+(f.boxes.length-f.count)+' 人':'当前序列未触发聚集提示')
  $('locate').textContent=shot.time+' · '+(current?'定位抓拍':'当前画面')
  $('locate').disabled=!current
  $('choices').hidden=current?.status!==pending
  const isConfirmed=current?.status===confirmedStatus
  $('postConfirm').hidden=!isConfirmed
  if(isConfirmed){
    const rep=current.report
    $('reportBtn').textContent=rep?'查看已归档核实单':scene.canSync?'生成核实单并移交摘要':'生成巡查核实单'
    $('reportStatus').hidden=!rep
    if(rep)$('reportStatus').textContent='核实单号 '+rep.reportId+' · '+slipState(rep)
  }else{
    $('reportStatus').hidden=true
  }
  $('note').textContent=current?(current.status===pending?'请核对提示时刻的抓拍和人数变化。':(isConfirmed?(current.report?slipState(current.report):scene.canSync?'仅移交合成统计，不含图片。看板仍须人工复核。':'复核已确认，可生成本机核实单。'):'已记录人工选择。')):'仅统计白名单外人数。短时突增或连续围聚满 180 秒时提示。'
  graph(frames)
  const nextKey=scene.key+':'+(current?.id??index)
  if(nextKey!==judgedKey){
    judgedKey=nextKey
    invalidateJudge()
    if(scene.key==='upload')return
    judgeTimer=setTimeout(judge,150)
  }
}
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>'&#'+ch.charCodeAt(0)+';')
const verdictTone=d=>/SURGE/.test(d)?'danger':/LOITER/.test(d)?'warn':/WHITELIST/.test(d)?'ok':'info'
let verdict=null,judgeToken=0
function showOverride(o){
  $('aiOvLog').hidden=!o
  if(o)$('aiOvLog').textContent='已记录人工意见 · '+o.decision+' · '+o.reason+(o.at?' · '+new Date(o.at).toLocaleTimeString('zh-CN',{hour12:false}):'')
}
function showVerdict(v){
  const tone=verdictTone(v.decision||'')
  for(const k of ['danger','warn','ok','info'])$('aiCard').classList.toggle(k,k===tone)
  const pct=Math.round(Math.max(0,Math.min(1,Number(v.confidence)||0))*100)
  $('aiCard').classList.toggle('waiting',false)
  $('aiVerdict').textContent=String(v.verdict_label||'—').replace(/^AI\s*研判建议[:：]\s*/,'')
  $('aiSource').textContent=(current?'提示帧 ':'观察帧 ')+v.reference.at
  $('aiConf').value=pct;$('aiConfText').textContent=v.coverage.intervals?pct+'%':'待连续采样'
  $('aiConf').title='间隔不超过 '+v.coverage.maxGapSeconds+' 秒 · '+v.coverage.covered+'/'+v.coverage.intervals+' 段'
  $('aiRisk').textContent=v.coverage.intervals?v.coverage.covered+'/'+v.coverage.intervals+' 段':''
  $('aiReason').textContent=v.reasoning||''
  $('aiEvidence').innerHTML=(Array.isArray(v.evidence)?v.evidence:[]).map(x=>'<li>'+esc(x)+'</li>').join('')
  $('aiAction').textContent=v.suggested_action?(v.model_source==='local-reasoning-engine'?'本地核对 · ':'AI 建议 · ')+v.suggested_action:''
  const preview=document.createElement('button')
  preview.type='button';preview.className='ghost';preview.id='compareRules'
  preview.textContent='试算'+(v.counterfactual.enabled?'开启':'关闭')+'白名单'
  const comparison=document.createElement('span');comparison.hidden=true;comparison.className='ai-reason';comparison.id='comparisonText'
  preview.onclick=()=>{comparison.hidden=!comparison.hidden;preview.setAttribute('aria-expanded',String(!comparison.hidden))}
  preview.setAttribute('aria-expanded','false')
  comparison.textContent=explainChange(v)
  $('aiAction').append(document.createElement('br'),preview,comparison)
  showOverride(v.override)
}
function explainChange(v) {
  const c=v.counterfactual
  const list=c.events.map(e=>e.time+' '+e.type).join('、')
  return `仅试算，白名单未改。${c.enabled?'开启':'关闭'}后，${v.reference.at} 纳入分析的人数从 ${v.metrics.count} 变为 ${c.count}。截至该帧，提示从 ${c.actualEvents} 条变为 ${c.events.length} 条。`+(list?list+'。':'')
}
function explainCrowd(text) {
  if(!verdict||loading||scene.key==='upload')return '请先选择合成场景并等待当前画面核对完成。'
  if(/身份|姓名|人脸|个人信息/.test(text))return '这里只核对匿名人数、时间和区域，无法识别个人。'
  const {metrics:m,reference:r}=verdict
  if(/白名单|静默|关闭|开启|开关|取消过滤|排队|排除/.test(text)){
    const zone=verdict.evidence.find(x=>x.startsWith('生效区域'))
    return (zone?zone+'。':'')+explainChange(verdict)
  }
  if(/还差|多久|几秒|多长|阈值|门槛|多少人|何时/.test(text)){
    const rise=r.missingPeople==null?'需要连续对照帧。':`当前 ${m.count} 人，按本帧基线，突增门槛 ${r.minCount} 人，${r.missingPeople?'还差 '+r.missingPeople+' 人':'已达到'}。`
    const dwell=r.missingSeconds==null?`围聚需连续 ${r.dwellSeconds} 秒。`:`已围聚 ${m.duration} 秒，${r.missingSeconds?'若持续还差 '+r.missingSeconds+' 秒':'已达到持续条件'}。`
    return r.at+'。'+(/多久|几秒|多长|滞留/.test(text)?dwell+rise:rise+dwell)
  }
  if(/上一帧|对比|前一帧|刚才/.test(text)){
    const before=scene.frames[verdict.frameIndex-1]
    if(!before)return '当前是首帧，还没有上一帧。'
    return `${before.time} 至 ${r.at}，参与分析的人数从 ${before.count} 变为 ${m.count}。`+verdict.suggested_action
  }
  return verdict.reasoning+verdict.suggested_action+'仅供核对，未修改记录。'
}
// 语音与文字都只读取当前页快照。问题与手写备注均不离开页面。
function connectQuestion(){
  const input=document.querySelector('#aiCard .saig-alert-question input,#aiCard .saig-alert-question textarea')
  if(input)input.saigAnswer=explainCrowd
}
if(typeof MutationObserver==='function')new MutationObserver(connectQuestion).observe($('aiCard'),{childList:true,subtree:true})
connectQuestion()
function invalidateJudge(){
  clearTimeout(judgeTimer)
  judgeToken++;verdict=null
  $('aiCard').hidden=scene?.key==='upload'
  $('aiCard').classList.toggle('waiting',true)
  $('aiCard').classList.toggle('loading',false)
  $('aiVerdict').textContent='正在核对画面变化…'
  $('aiSource').textContent=''
  $('aiReason').textContent='';$('aiRisk').textContent=''
  $('aiEvidence').replaceChildren();$('aiAction').textContent=''
  $('aiConf').value=0;$('aiConfText').textContent='—'
  $('aiOverride').open=false;$('aiOvReason').value='';showOverride(null)
}
async function runJudge(){
  if(!scene || scene.key==='upload' || loading)return
  clearTimeout(judgeTimer)
  const token=++judgeToken
  $('aiCard').classList.toggle('loading',true)
  try{
    const v=await api('ai/judge','POST',{key:scene.key,eventId:current?.id,frameIndex:current?.index??index})
    if(token===judgeToken){verdict=v;showVerdict(v)}
  }catch{
    if(token!==judgeToken)return
    verdict=null
    for(const k of ['danger','warn','ok','info'])$('aiCard').classList.toggle(k,k==='info')
    $('aiVerdict').textContent='研判暂不可用';$('aiReason').textContent='不影响人工复核流程，可点右上角重试。'
    $('aiConf').value=0;$('aiConfText').textContent='—';$('aiRisk').textContent=''
    $('aiEvidence').innerHTML='';$('aiAction').textContent=''
  }finally{
    if(token===judgeToken)$('aiCard').classList.toggle('loading',false)
  }
}
function judge(){try{runJudge().catch(()=>{})}catch{}}
function stop(){clearInterval(timer);timer=null;$('play').classList.toggle('playing',false);$('play').ariaLabel='播放序列'}
async function load(key,at,selectedId){
  stop()
  const token=++version
  loading=true;judgedKey='';invalidateJudge()
  $('workspace').inert=true
  $('workspace').setAttribute?.('aria-busy','true')
  $('sceneIssue').hidden=true
  $('settings').disabled=$('enable').disabled=true
  try{
    const [cfg,next]=await Promise.all([api('rules'),api('scenes/'+key)])
    if(!next.frames?.length)throw Error('当前没有可用画面，请选择其他序列')
    await Promise.all(next.frames.map(async f=>{
      if(!f.image)return
      if(!images.has(f.image)){const img=new Image();img.src=f.image;images.set(f.image,img)}
      try{await images.get(f.image).decode()}catch{images.delete(f.image);throw Error('抓拍加载失败，请重新获取')}
    }))
    if(token!==version)return
    scene=next;rules=cfg;$('enable').checked=rules.enabled
    $('workspace').hidden=false
    $('location').textContent=names[key]
    for(const b of document.querySelectorAll('[data-key]')){
      b.classList.toggle('on',b.dataset.key===key)
      b.setAttribute?.('aria-pressed',String(b.dataset.key===key))
    }
    $('range').max=scene.frames.length-1
    render(Math.min(at??scene.events[0]?.index??scene.frames.length-1,scene.frames.length-1),selectedId)
    ticks()
  }catch(e){
    if(token!==version)return
    $('workspace').hidden=true
    $('sceneIssue').hidden=false
    $('sceneMessage').textContent=(names[key]||'抓拍')+' · '+safeError(e)
    failedScene={key,at,selectedId}
    for(const b of document.querySelectorAll('[data-key]'))b.classList.toggle('on',false)
  }finally{
    if(token===version){
      loading=false
      $('workspace').inert=false
      $('workspace').setAttribute?.('aria-busy','false')
      $('settings').disabled=$('enable').disabled=$('workspace').hidden
    }
  }
}
$('retryScene').onclick=()=>load(failedScene.key,failedScene.at,failedScene.selectedId)
for(const b of document.querySelectorAll('[data-key]'))b.onclick=()=>load(b.dataset.key)
$('event').onchange=()=>{stop();render(index,$('event').value)}
$('range').oninput=()=>{stop();render($('range').value)}
$('locate').onclick=()=>{stop();render(current.index,current.id)}
$('play').onclick=()=>{
  if(timer)return stop()
  if(index===scene.frames.length-1)render(0)
  $('play').classList.toggle('playing',true);$('play').ariaLabel='暂停'
  timer=setInterval(()=>index<scene.frames.length-1?render(index+1):stop(),750)
}
$('restart').onclick=()=>{stop();render(0);$('play').click()}
$('enable').onchange=async()=>{
  stop()
  $('enable').disabled=true
  try{await api('rules','PUT',{...rules,enabled:$('enable').checked});await load(scene.key,index)}
  catch(e){notice(safeError(e))}
  finally{$('enable').checked=rules.enabled;$('enable').disabled=$('workspace').hidden}
}
function confirmReview(dismiss){
  stop()
  if(!current||current.status!==pending||saving)return
  const f=scene.frames[current.index]
  $('reviewTitle').textContent=dismiss?'解除提示':'人工复核'
  $('reviewSummary').textContent=names[scene.key]+' · '+f.time+' · '+current.reason
  $('reviewEffect').textContent=dismiss?'将本次提示记录为人工解除，不生成核实单。':'确认后可另行生成核实单，不会自动派巡。'
  $('confirm').hidden=dismiss
  $('dismiss').hidden=!dismiss
  paint($('reviewShot'),f,null,toneOf(current.type))
  $('reviewDialog').showModal()
}
$('openReview').onclick=()=>confirmReview(false)
$('openDismiss').onclick=()=>confirmReview(true)
async function decide(action,zone){
  if(saving||!current||current.status!==pending)return
  stop()
  const {key}=scene,{id}=current,at=index
  saving=true
  try{
    const record=await api('reviews','POST',{key,id,action,zone})
    $('editor').close();$('reviewDialog').close()
    await load(key,at,id)
    notice('已记录 · '+record.action)
  }catch(e){notice(safeError(e))}
  finally{saving=false}
}
function openSlip(report){
  $('retrySlip').hidden=!scene.canSync||!!report.boardAlertId
  activeReport=report
  $('slipTitle').textContent=report.boardAlertId?'巡查核实单 · 已收回执':'巡查核实单 · 本机归档'
  $('slipStatus').classList.toggle('received',Boolean(report.boardAlertId))
  $('slipId').textContent=report.reportId
  $('slipTarget').textContent=report.targetBoard
  $('slipLocation').textContent=report.location
  $('slipType').textContent=report.type
  $('slipTime').textContent=report.frameTime
  $('slipCounts').textContent='画面 '+report.totalBoxes+' 人 · 静默 '+report.mutedCount+' 人 · 分析 '+report.count+' 人'
  $('slipDensity').textContent=report.density+'% / '+report.duration+' 秒'
  $('slipEngine').textContent=sourceName(report.key)
  paint($('slipShot'),scene.frames[current.index],null,toneOf(current.type))
  $('slipReason').textContent=report.reason
  $('slipStatus').textContent=report.reviewStatus+' · '+slipState(report)
  $('slipDialog').scrollTop=0
  if(!$('slipDialog').open)$('slipDialog').showModal()
}
$('confirm').onclick=()=>decide('人工复核确认')
$('dismiss').onclick=()=>decide('解除提示')
$('reportBtn').onclick=()=>createReport(false)
$('retrySlip').onclick=()=>createReport(true)
async function createReport(retry){
  stop()
  if(saving||!current||current.status!==confirmedStatus)return
  if(current.report&&!retry)return openSlip(current.report)
  const {key}=scene,{id}=current,at=index
  saving=true;$('reportBtn').disabled=$('retrySlip').disabled=true
  try{
    const report=await api('reports','POST',{key,id})
    if(current?.id!==id)return
    await load(key,at,id)
    if(current?.id===id&&!$('workspace').hidden&&(!retry||$('slipDialog').open))openSlip(report)
    notice(slipState(report))
  }catch(e){notice(safeError(e))}
  finally{saving=false;$('reportBtn').disabled=$('retrySlip').disabled=false}
}
$('printSlip').onclick=()=>window.print()
$('copySlip').onclick=async()=>{
  if(!activeReport)return
  const summary=[
    '【巡查核实单】'+activeReport.reportId,
    '接收看板 '+activeReport.targetBoard+'（'+activeReport.categoryCode+' '+activeReport.categoryName+'）',
    '点位场景：'+activeReport.location+' | '+activeReport.type,
    '抓拍时刻：'+activeReport.frameTime+' | 参与分析 '+activeReport.count+' 人（静默 '+activeReport.mutedCount+' 人）| 聚拢度 '+activeReport.density+'%',
    '触发依据：'+activeReport.reason,
    '复核结论：'+activeReport.reviewStatus+' | '+slipState(activeReport),
    '合规说明：'+activeReport.compliance
  ].join('\n')
  try{await navigator.clipboard.writeText(summary);notice('已复制核实单摘要')}
  catch{notice('请手动复制或导出 JSON 核实单')}
}
$('downloadSlip').onclick=()=>{
  if(!activeReport)return
  const blob=new Blob([JSON.stringify({...activeReport,status:slipState(activeReport)},null,2)],{type:'application/json;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=activeReport.reportId+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('aiRefresh').onclick=()=>judge()
$('aiOvSubmit').onclick=async()=>{
  if(!verdict)return notice('请在研判完成后补充人工意见')
  const anchor=judgedKey
  const decision=$('aiOvDecision').value,reason=$('aiOvReason').value.trim()
  if(reason.length<2)return notice('请填写覆写依据（至少 2 字）')
  $('aiOvSubmit').disabled=true
  try{
    const r=await api('ai/override','POST',{key:scene.key,eventId:verdict.eventId,frameIndex:verdict.frameIndex,stamp:verdict.stamp,decision,reason})
    if(anchor!==judgedKey)return
    $('aiOvReason').value='';$('aiOverride').open=false
    showOverride(r.override);notice('人工意见已记录')
  }catch(e){notice(e.message)}
  finally{$('aiOvSubmit').disabled=false}
}
$('whitelist').onclick=()=>edit(true)
$('settings').onclick=()=>edit(false)
for(const b of document.querySelectorAll('[data-close]'))b.onclick=()=>b.closest('dialog').close()
let zones,selected,reviewing,down
function makeZone(){
  if(zones.length>=10)throw Error('最多 10 个区域')
  let n=1
  while(zones.some(z=>z.name==='自定义区域 '+n))n++
  const f=scene.frames[reviewing?current.index:index]
  const fmt=m=>new Date((m+1440)%1440*60000).toISOString().slice(11,16)
  const t=Math.floor(f.sec/60)
  zones.push({name:'自定义区域 '+n,start:fmt(t-10),end:fmt(t+30),points:[]})
  selectZone(zones.length-1)
}
function draw(){paint($('map'),scene.frames[reviewing?current.index:index],selected?.points||[])}
function selectZone(i){
  selected=zones[i]
  $('zone').replaceChildren(...zones.map((z,j)=>new Option(z.name,j,false,i===j)))
  for(const id of ['start','end']){
    $(id).disabled=!selected;$(id).value=selected?.[id]||''
    $(id).onchange=()=>selected[id]=$(id).value
  }
  for(const id of ['clear','undo','remove'])$(id).disabled=!selected
  draw()
}
function edit(white){
  if(white&&rules.zones.length>=10)return notice('最多 10 个区域，请先在设置中移除不用的区域')
  stop();reviewing=white;zones=structuredClone(rules.zones)
  $('editorTitle').textContent=white?'设为白名单常态 · 请圈选提示人群':'白名单设置'
  $('save').textContent=white?'确认并启用白名单':'保存配置'
  for(const id of ['zone','add','remove'])$(id).hidden=white
  if(white)makeZone()
  else selectZone(Math.max(0,zones.findIndex(z=>scene.frames[index].zones.includes(z.name))))
  $('editor').showModal()
}
$('add').onclick=()=>{try{makeZone()}catch(e){notice(e.message)}}
$('remove').onclick=()=>{zones.splice(zones.indexOf(selected),1);selectZone(0)}
$('zone').onchange=()=>selectZone(Number($('zone').value))
$('clear').onclick=()=>{selected.points=[];draw()}
$('undo').onclick=()=>{selected.points.pop();draw()}
const map=$('map')
function coords(e){
  const b=map.getBoundingClientRect()
  return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(x=>Math.max(0,Math.min(1,x)))
}
const rectangle=([a,b],[c,d])=>[[a,b],[c,b],[c,d],[a,d]]
map.onpointerdown=e=>{if(selected){map.setPointerCapture(e.pointerId);down=coords(e)}}
map.onpointermove=e=>{if(down)paint(map,scene.frames[reviewing?current.index:index],rectangle(down,coords(e)))}
map.onpointercancel=()=>{down=null;draw()}
map.onpointerup=e=>{
  if(!down)return
  const p=coords(e)
  if(Math.abs(p[0]-down[0])>.01&&Math.abs(p[1]-down[1])>.01)selected.points=rectangle(down,p)
  else selected.points.push(p)
  down=null;draw()
}
$('save').onclick=async()=>{
  if(reviewing)return decide('设为白名单常态',selected)
  $('save').disabled=true
  try{
    await api('rules','PUT',{...rules,zones})
    $('editor').close();await load(scene.key,index);notice('配置已保存')
  }catch(e){notice(safeError(e))}
  finally{$('save').disabled=false}
}
$('import').onclick=()=>{stop();$('progress').textContent='';$('uploader').showModal()}
async function pixels(file){
  if(!['image/png','image/jpeg'].includes(file.type)||file.size>16*1024*1024)throw Error('仅支持 16 MB 内 PNG 或 JPEG')
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  canvas.width=960;canvas.height=540
  const ctx=canvas.getContext('2d')
  ctx.drawImage(bitmap,0,0,960,540);bitmap.close()
  const data=ctx.getImageData(0,0,960,540).data, out=new Uint8Array(960*540*3)
  for(let i=0,j=0;i<data.length;i+=4){out[j++]=data[i];out[j++]=data[i+1];out[j++]=data[i+2]}
  // Only a coarse colour grid remains in this tab. No original image is retained.
  const preview=document.createElement('canvas')
  preview.width=16;preview.height=9
  const tiny=preview.getContext('2d')
  tiny.imageSmoothingQuality='high'
  tiny.drawImage(canvas,0,0,16,9)
  canvas.width=0
  return {out,preview}
}
$('run').onclick=async()=>{
  const list=[...$('files').files].sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true})),dt=Number($('interval').value),t=$('first').valueAsNumber/1000
  if(!list.length||list.length>240||!Number.isInteger(dt)||dt<1||dt>3600||!Number.isInteger(t)||t+dt*(list.length-1)>=86400)
    return notice('请检查文件数量、时间与间隔，不可跨日')
  const append=$('append').checked
  if(append&&!previews.size)return notice('本页尚无现场序列，请先导入首批图片')
  $('run').disabled=true
  let done=0
  try{
    for(const file of list){
      $('progress').textContent='本机分析中 '+(done+1)+' / '+list.length
      const time=new Date((t+done*dt)*1000).toISOString().slice(11,19)
      const {out,preview}=await pixels(file)
      const r=await fetch('/api/frames',{method:'POST',headers:{'Content-Type':'application/octet-stream','X-Frame-Time':time,'X-New-Series':(!done&&!append)?'1':'0'},body:out})
      if(!r.ok)throw Error((await r.json()).error)
      if(!done&&!append)previews.clear()
      previews.set(time,preview)
      done++
    }
    $('uploader').close()
  }catch(e){$('progress').textContent='已完成 '+done+' 帧。'+e.message}
  finally{
    $('run').disabled=false;$('files').value=''
    if(done){document.querySelector('[data-key=upload]').hidden=false;await load('upload')}
  }
}
window.addEventListener('beforeprint',stop)
window.addEventListener('pagehide',stop)
await load('surge')

// 仅在展厅未注入对话时加载同站作品导览，分屏里的子页面共用外层入口。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    import('/saig26/ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
