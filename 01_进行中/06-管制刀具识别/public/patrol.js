const $=s=>document.querySelector(s)
let dispatches=[], selectedId=null, submitting=false

async function call(path,options){
  const res=await fetch(path,options)
  const data=await res.json()
  if(!res.ok)throw Error(data.error||'本机服务异常')
  return data
}

let toastTimer
function toast(msg){
  const el=$('#pToast')
  el.textContent=msg
  el.hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>{el.hidden=true},2800)
}

function pillClass(status){
  if(status==='stabilized')return 'pill ok'
  if(status==='false_alarm')return 'pill muted'
  return 'pill warn'
}

function drawBox(d){
  const canvas=$('#pOverlay')
  if(!d?.width||!d?.height){canvas.width=1;return}
  canvas.width=d.width
  canvas.height=d.height
  const g=canvas.getContext('2d')
  if(!d.box)return
  const {x,y,w,h}=d.box
  const pad=Math.max(3,d.width*0.009)
  g.strokeStyle='#ffffffdd'
  g.lineWidth=Math.max(2,d.width*0.006)
  g.strokeRect(x-pad,y-pad,w+pad*2,h+pad*2)
  g.strokeStyle='#ef3923'
  g.lineWidth=Math.max(1,d.width*0.0038)
  g.strokeRect(x-pad,y-pad,w+pad*2,h+pad*2)
}

// 品牌站 AI 摄影示意：合成样例派单只换展示层；现场换图与回传数据不变。
let plateAlgo=false
const plateLabels=[[/刀|刃|腰侧/,'prop'],[/伞/,'parasol'],[/自拍/,'selfie'],[/法棍|面包/,'bread'],[/团扇/,'hanfu'],[/折扇/,'fan'],[/拐杖|卷筒|海报/,'rod'],[/行人|日常/,'walk']]
function plateKey(d){
  for(const [re,key] of plateLabels)if(re.test(d?.label||''))return key
  return 'busy'
}
const plateSample=d=>!!window.StreetPlate&&!d?.sceneDataUrl&&String(d?.sceneUrl||'').startsWith('/'+'samples/')
const plateOn=d=>plateSample(d)&&!plateAlgo
function plateSwitch(d){
  const host=$('#pScene')?.parentElement
  if(!host)return
  let btn=host.querySelector('.plate-switch')
  if(!plateSample(d)){if(btn)btn.hidden=true;return}
  if(!btn){
    btn=document.createElement('button')
    btn.type='button';btn.className='plate-switch'
    btn.style.cssText='position:absolute;right:8px;bottom:8px;z-index:3;padding:4px 10px;border-radius:7px;border:1px solid #ffffff66;background:#0B1220d0;color:#F1F5F9;font:600 12px -apple-system,"PingFang SC",sans-serif;cursor:pointer'
    btn.onclick=()=>{plateAlgo=!plateAlgo;renderActive();renderList()}
    if(getComputedStyle(host).position==='static')host.style.position='relative'
    host.append(btn)
  }
  btn.hidden=false
  btn.textContent=plateAlgo?'切回 AI 示意画面':'切到算法图层核对'
  btn.setAttribute('aria-pressed',String(plateAlgo))
}
function sceneUrl(src){
  return String(src||'').startsWith('/'+'samples/')?'./'+src.slice(1):src
}
function renderActive(){
  if(!$('#readError').hidden)return
  const d=dispatches.find(x=>x.id===selectedId)||dispatches[0]||null
  if(!d){
    $('#emptyState').hidden=false
    $('#activeCard').hidden=true
    return
  }
  selectedId=d.id
  $('#emptyState').hidden=true
  $('#activeCard').hidden=false
  $('#pPoint').textContent=d.point||'平安街区执勤点位'
  $('#pTitle').textContent=d.label+' · '+d.notice
  $('#pScore').textContent=d.confidence+'%'
  const st=$('#pStatus')
  st.className=pillClass(d.status)
  st.textContent=d.statusText
  $('#pTime').textContent='下发：'+new Date(d.dispatchedAt).toLocaleTimeString('zh-CN')
  $('#pZoom').textContent='高清局部放大 '+(d.detail?.zoom||2.5)+'×'
  plateSwitch(d)
  if(plateOn(d)){
    const url=window.StreetPlate.url(plateKey(d))
    $('#pCrop').src=url;$('#pCrop').style.objectFit='cover'
    $('#pScene').onload=null;$('#pScene').src=url
    $('#pOverlay').width=1
    $('#pZoom').textContent='AI 示意画面 · 定位框与局部见算法图层'
  }else{
  $('#pCrop').style.objectFit=''
  if(d.detail?.png)$('#pCrop').src=d.detail.png
  const sceneSrc=d.sceneDataUrl||sceneUrl(d.sceneUrl)
  if(sceneSrc){
    $('#pScene').src=sceneSrc
    $('#pScene').onload=()=>drawBox(d)
    drawBox(d)
  }else{
    $('#pScene').removeAttribute('src')
    $('#pOverlay').width=1
  }
  }
  $('#pEvidence').textContent=d.evidenceText||'请结合局部放大图与现场实物核查。'

  const reps=$('#pReports')
  reps.replaceChildren()
  for(const rp of (d.reports||[]).slice().reverse()){
    const row=document.createElement('div')
    row.className='p-rep-item'
    const b=document.createElement('strong')
    b.textContent=rp.outcomeText
    row.append(b,' · '+rp.unit+' · '+new Date(rp.time).toLocaleTimeString('zh-CN')+(rp.note?' · '+rp.note:''))
    reps.append(row)
  }
  $('#btnStabilized').disabled=submitting||d.status!=='dispatched'
  $('#btnFalse').disabled=submitting||d.status!=='dispatched'
}

function renderList(){
  const pending=dispatches.filter(d=>d.status==='dispatched').length
  const done=dispatches.length-pending
  $('#pendingNum').textContent=String(pending)
  $('#doneNum').textContent=String(done)
  $('#listCount').textContent=dispatches.length+' 条'
  const box=$('#dispatchList')
  box.replaceChildren()
  if(!dispatches.length){
    const p=document.createElement('p')
    p.className='small'
    p.textContent='暂无已下发的街面安全核查任务。'
    box.append(p)
    return
  }
  for(const d of dispatches){
    const btn=document.createElement('button')
    btn.type='button'
    btn.className='p-item'+(d.id===selectedId?' active':'')
    const img=document.createElement('img')
    img.src=plateOn(d)?window.StreetPlate.url(plateKey(d)):d.detail?.png||sceneUrl(d.sceneUrl)||''
    img.alt=d.label
    const info=document.createElement('div')
    info.style.minWidth='0'
    const t=document.createElement('div')
    t.className='t'
    t.textContent=d.point+' · '+d.label
    const s=document.createElement('div')
    s.className='s'
    s.textContent=d.confidence+'% · '+d.statusText
    info.append(t,s)
    const tag=document.createElement('span')
    tag.className=pillClass(d.status)
    tag.textContent=d.status==='dispatched'?'待核查':d.status==='stabilized'?'已稳控':'误报'
    btn.append(img,info,tag)
    btn.onclick=()=>{selectedId=d.id;renderActive();renderList()}
    box.append(btn)
  }
}

let revision=0
async function refresh(){
  const current=++revision
  try{
    const res=await call('/api/dispatches')
    if(current!==revision)return
    if(!Array.isArray(res.dispatches))throw Error()
    $('#readError').hidden=true
    dispatches=res.dispatches
    if(!dispatches.some(d=>d.id===selectedId)){
      const firstPending=dispatches.find(d=>d.status==='dispatched')
      selectedId=(firstPending||dispatches[0])?.id||null
    }
    renderActive()
    renderList()
    $('#syncState').textContent='实时同步'
  }catch{
    if(current!==revision)return
    $('#syncState').textContent='重连中'
    $('#activeCard').hidden=$('#emptyState').hidden=true
    $('#readError').hidden=false
    $('#pendingNum').textContent=$('#doneNum').textContent=$('#listCount').textContent='—'
    $('#dispatchList').replaceChildren()
  }
}

async function submitOutcome(outcome){
  if(!selectedId||submitting)return
  submitting=true
  renderActive()
  try{
    const res=await call('/api/patrol-report',{
      method:'POST',
      headers:{'content-type':'application/json'},
      body:JSON.stringify({
        dispatchId:selectedId,
        outcome,
        note:$('#pNote').value.trim(),
        unit:$('#pUnit').value.trim()||'街面巡逻1组'
      })
    })
    $('#pNote').value=''
    toast('已回传至指挥席 · '+res.report.outcomeText)
    await refresh()
  }catch(e){
    toast('回传未确认，请先刷新队列核对。')
  }finally{
    submitting=false
    renderActive()
  }
}

for(const chip of document.querySelectorAll('#quickTags .chip')){
  chip.onclick=()=>{$('#pNote').value=chip.dataset.fill}
}
$('#btnStabilized').onclick=()=>submitOutcome('stabilized')
$('#btnFalse').onclick=()=>submitOutcome('false_alarm')
$('#reloadTasks').onclick=$('#refreshBtn').onclick=()=>refresh()

refresh()
setInterval(()=>{if(!document.hidden)void refresh()},1500)

// 在没有主站语音服务的独立视图，使用同站展览资料和设备语音。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (window.__SAIG_AI_CHAT_MOUNTED__ || window.SAIG_CHAT_PROFILES) return;
    import('../../../ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
