window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const verbs={check:'已确认提示核查',false:'已标注常见长条物误报',clear:'已解除提示'}
const results=new Map(), pending=new Map()
let current,group='all',threshold=75,history=[],samples=[],notice='',defaultLevel=75,saving=false
let dispatches=[],currentUploadDataUrl=null

async function call(path,options){
  const res=await fetch(path,options)
  const value=await res.json()
  if(!res.ok)throw Error(value.error||'本机服务异常')
  return value
}
function element(tag,text,cls){
  const el=document.createElement(tag)
  if(cls)el.className=cls
  if(text!==undefined)el.textContent=text
  return el
}
let timer
function message(text){
  $('#message').textContent=text;$('#message').hidden=false
  clearTimeout(timer);timer=setTimeout(()=>$('#message').hidden=true,2800)
}
function sampleName(s){return '抓拍 '+s.id.slice(1)+' · '+s.label}
function rowName(ref){
  const s=samples.find(item=>item.id===ref)
  return s?sampleName(s):'现场换图'
}
function pointOf(ref){
  const s=samples.find(item=>item.id===ref)
  return s?.point||'现场指定核查点位 · 机动岗'
}
function dispatchFor(ref){
  return dispatches.find(d=>d.ref===ref)||null
}
function statusBadgeFor(ref,active){
  const d=dispatchFor(ref)
  if(d){
    if(d.status==='stabilized')return {cls:'stabilized',text:'已核查稳控'}
    if(d.status==='false_alarm')return {cls:'false_alarm',text:'街面确认误报'}
    return {cls:'dispatched',text:'已派核查'}
  }
  const last=history.findLast(row=>row.ref===ref)
  if(last){
    if(last.decision==='false')return {cls:'false_alarm',text:'已标误报'}
    if(last.decision==='clear')return {cls:'false_alarm',text:'已解除'}
    return {cls:'dispatched',text:'已确认核查'}
  }
  if(active)return {cls:'pending',text:'待复核'}
  return {cls:'',text:'未达阈值'}
}

function buildQueueRow(s){
  const r=results.get(s.id)
  const score=r?r.confidence:-1
  const active=r&&score>=threshold
  const btn=element('button',undefined,'sample'+(active?' flagged':'')+(s.id===current?' selected':''))
  btn.dataset.id=s.id
  const thumb=element('img')
  thumb.src='/samples/'+s.id+'.png';thumb.alt=''
  btn.append(thumb)
  if(active&&r?.detail?.png){
    const crop=element('img',undefined,'mini')
    crop.alt=r.detail.zoom+' 倍局部'
    crop.src=r.detail.png
    btn.append(crop)
  }
  const body=element('span',undefined,'q-body')
  const title=element('span',sampleName(s),'q-title')
  const sub=element('small',s.point||'街区点位')
  body.append(title,sub)
  const right=element('span',undefined,'q-right')
  const scoreEl=element('b',r?score+'%':'…',active?'alert':'')
  const badge=statusBadgeFor(s.id,active)
  const tag=element('span',badge.text,'q-tag '+badge.cls)
  right.append(scoreEl,tag)
  btn.append(body,right)
  if(active){
    btn.append(element('small',notice,'advisory'))
  }
  btn.onclick=()=>select(s.id)
  return btn
}

function renderQueue(){
  if(!samples.length)return
  const list=$('#list')
  const prevScroll=list.scrollTop
  list.replaceChildren()
  const sorted=[...samples].sort((a,b)=>{
    const sa=results.get(a.id)?.confidence??-1
    const sb=results.get(b.id)?.confidence??-1
    if(sb!==sa)return sb-sa
    return a.id.localeCompare(b.id)
  })
  const flagged=sorted.filter(s=>(results.get(s.id)?.confidence??-1)>=threshold)
  const below=sorted.filter(s=>(results.get(s.id)?.confidence??-1)<threshold)
  let pendingCount=0
  for(const s of flagged){
    const d=dispatchFor(s.id)
    const last=history.findLast(row=>row.ref===s.id)
    if(!d&&!last)pendingCount++
    list.append(buildQueueRow(s))
  }
  if(below.length){
    list.append(element('div','以下未达阈值（长条物 / 日常参考）','queue-divider'))
    for(const s of below)list.append(buildQueueRow(s))
  }
  $('#queueCount').textContent=(flagged.length?pendingCount+' 待核查 / '+flagged.length+' 疑似':'暂无疑似')
  $('#sidebarThresh').textContent=threshold+'%'
  list.scrollTop=prevScroll
}

function renderTuningModal(){
  if(!samples.length)return
  $('#level').value=threshold+'%'
  const done=samples.filter(s=>results.has(s.id))
  const complete=done.length===samples.length
  $('#progress').textContent=complete?'合成自测 · 日常图不计入误报分母':'计算合成图 '+done.length+' / '+samples.length
  for(const [key,sel,sub] of [['prop','#recall','#rc'],['long','#falseRate','#fc']]){
    const rows=samples.filter(s=>s.group===key)
    const hits=rows.filter(s=>results.get(s.id)?.confidence>=threshold).length
    const ready=rows.every(s=>results.has(s.id))
    const rate=hits/rows.length*100
    $(sel).textContent=ready?Number(rate.toFixed(1))+'%':'—'
    $(sel).classList.toggle('bad',ready&&(key==='prop'?rate<80:rate>5))
    $(sub).textContent=ready?hits+' / '+rows.length+' 张':'计算中'
  }
  const box=$('#tuningList')
  box.replaceChildren()
  const chosen=samples.filter(s=>group==='all'||s.group===group)
  $('#total').textContent=chosen.length+' 张'
  for(const s of chosen){
    const r=results.get(s.id)
    const active=r&&r.confidence>=threshold
    const btn=element('button',undefined,'tuning-item')
    btn.type='button'
    const img=element('img')
    img.src='/samples/'+s.id+'.png';img.alt=''
    const score=element('b',r?r.confidence+'%':'…',active?'alert':'')
    btn.append(img,element('span',sampleName(s)),score)
    btn.onclick=()=>{
      $('#tuningDialog').close()
      select(s.id)
    }
    box.append(btn)
  }
}

function stats(){
  renderQueue()
  renderTuningModal()
}

function load(ref){
  if(results.has(ref))return Promise.resolve(results.get(ref))
  if(!pending.has(ref))pending.set(ref,call('/api/sample/'+ref).then(r=>{
    results.set(ref,r)
    stats()
    return r
  }).finally(()=>pending.delete(ref)))
  return pending.get(ref)
}

async function select(ref,source){
  current=ref
  currentUploadDataUrl=source||null
  $('.frames').removeAttribute('data-loaded')
  $('#headline').textContent='正在读取图片…'
  $('#headline').classList.remove('alert')
  $('#scene').removeAttribute('src')
  $('#crop').removeAttribute('src')
  $('#overlay').width=1
  $('#score').textContent='—'
  $('#features').replaceChildren()
  for(const sel of ['#context','#engine','#latency','#resolution','#reason','#geometry','#state'])$(sel).textContent=''
  $('#patrolStatus').hidden=true
  for(const b of all('[data-action]'))b.disabled=true
  stats()
  try{
    const img=new Image()
    img.src=source||'/samples/'+ref+'.png'
    const [r]=await Promise.all([load(ref),img.decode()])
    if(current!==ref)return
    $('#scene').src=img.src
    $('#crop').src=r.detail.png
    $('#source').textContent=(source?'导师现场换图 · 仅在本机处理':rowName(ref))+'　/　管制刀具类物品识别'
    $('#pointTag').textContent='点位：'+pointOf(ref)
    $('#zoom').textContent='局部放大　'+r.detail.zoom+'×'
    $('#engine').textContent=r.engine==='Node'?'本机视觉引擎 · 轮廓研判':'本机视觉引擎 · 姿态联合'
    $('#latency').textContent='用时 '+r.ms+' ms'
    $('#resolution').textContent='画面 '+r.width+' × '+r.height
    $('#context').textContent=[r.wrist?'靠近人员手部位置':'',r.salient?'画面重点显著目标':''].filter(Boolean).join(' · ')||'街区画面轮廓检出'
    $('.frames').dataset.loaded=ref
    render()
  }catch(e){message(e.message);$('#headline').textContent='图片读取失败'}
}

function draw(r,alert){
  const el=$('#overlay')
  el.width=r.width;el.height=r.height
  const g=el.getContext('2d')
  if(!r.features)return
  const {x,y,w,h}=r.box,d=Math.max(3,r.width*.009)
  g.strokeStyle='#ffffffdd';g.lineWidth=Math.max(2,r.width*.006)
  g.strokeRect(x-d,y-d,w+2*d,h+2*d)
  g.strokeStyle=alert?'#ef3923':'#117463';g.lineWidth=Math.max(1,r.width*.0036)
  g.strokeRect(x-d,y-d,w+2*d,h+2*d)
}

function evidence(r){
  $('#features').replaceChildren()
  const f=r.features
  if(!f){
    $('#geometry').textContent='未发现明显连续疑似物件'
    $('#reason').textContent='局部放大图展示画面中心区域，请值班人员结合街面环境查看原图。'
    return
  }
  let summaryTag=''
  if(f.ratio>=13)summaryTag='细长杆状物 · 需排查长柄雨伞/自拍杆/拐杖'
  else if(f.wide>f.tip&&f.wide>=55)summaryTag='宽平高亮面 · 需核对是否厨具或卷筒'
  else if(f.widthRatio>0&&f.widthRatio<=1.5)summaryTag='可见疑似握持柄部与高亮主体'
  else summaryTag='单一轮廓目标 · 未见明显分段握柄'
  $('#geometry').textContent=summaryTag

  const items=[
    ['金属冷光感','metal'],
    ['表面高反光','shine'],
    ['轮廓清晰度','edge'],
    ['边缘平直度','straight'],
    f.wide>f.tip?['宽面刃形特征','wide']:['前端尖锐度','tip'],
    ['握持柄部特征','grip']
  ]
  for(const [label,key] of items){
    const el=element('div',undefined,'metric'),bar=element('meter')
    bar.min=0;bar.max=100;bar.value=f[key]
    el.append(element('span',label),bar,element('b',f[key]))
    $('#features').append(el)
  }

  const clues=[]
  if(f.metal>=52)clues.push('表面呈现较明显金属冷光，需重点人工复核')
  else clues.push('金属冷光感偏弱，留意木质、纸卷或织物等日常物品')
  if(f.ratio>=13)clues.push('整体偏细长均匀，常见于自拍杆、长柄雨伞或拐杖')
  else if(f.wide>70)clues.push('主体宽平且边缘平直，注意区分菜刀类道具与海报纸筒')
  else if(f.tip>=70)clues.push('前端明显收窄变尖，需核对伞尖或刃尖')
  if(f.grip>=45)clues.push('尾端可见暗色疑似握把衔接')
  else clues.push('未发现独立暗色握柄分段')
  if(r.wrist)clues.push('目标位于人员手部近邻位置')
  $('#reason').textContent=clues.slice(0,3).join('；')+'。'
}

function render(){
  const r=results.get(current)
  if(!r||$('.frames').dataset.loaded!==current)return
  const alert=r.confidence>=threshold
  $('#headline').textContent=alert?notice:'未达提示阈值 · 可人工查看'
  $('#score').textContent=r.confidence+'%'
  $('#scoreblock').classList.toggle('alert',alert)
  $('#headline').classList.toggle('alert',alert)
  $('#frameLabel').textContent=alert?'原图 · 提示定位框':r.features?'原图 · 最高分候选':'原图'
  draw(r,alert)
  evidence(r)
  const last=history.findLast(row=>row.ref===current)
  $('#state').textContent=last?'最近人工操作 · '+verbs[last.decision]:alert?'等待值班人员复核':'当前无提示'
  $('#notice').textContent=alert?notice:'仅供人工查看，低分不代表排除风险'
  const d=dispatchFor(current)
  const ps=$('#patrolStatus')
  if(d){
    const latestReport=d.reports?.at(-1)
    ps.hidden=false
    ps.classList.toggle('warn',d.status==='dispatched')
    ps.textContent=latestReport
      ? d.statusText+(latestReport.note?'（'+latestReport.note+' · '+latestReport.unit+'）':'（'+latestReport.unit+'）')
      : '已下发街面安全核查手机端（'+d.point+'）· 等待一线回传'
  }else{
    ps.hidden=true
    ps.textContent=''
  }
  for(const b of all('[data-action]'))b.disabled=!alert||saving
}

function update(){
  threshold=Number($('#threshold').value)
  stats();render()
}
$('#threshold').oninput=update
$('#reset').onclick=()=>{$('#threshold').value=defaultLevel;update()}
$('#openTuning').onclick=()=>{renderTuningModal();$('#tuningDialog').showModal()}
$('#openTuningInline').onclick=()=>{renderTuningModal();$('#tuningDialog').showModal()}

for(const tab of all('[data-group]'))tab.onclick=()=>{
  group=tab.dataset.group
  for(const b of all('[data-group]'))b.classList.toggle('active',b===tab)
  renderTuningModal()
}

for(const b of all('[data-action]'))b.onclick=async()=>{
  saving=true;render()
  const action=b.dataset.action
  try{
    const entry=await call('/api/review',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({ref:current,decision:action,threshold})})
    history.push(entry);$('#count').textContent=history.length
    if(action==='check'){
      const dp=await call('/api/dispatch',{
        method:'POST',
        headers:{'content-type':'application/json'},
        body:JSON.stringify({
          ref:current,
          threshold,
          point:pointOf(current),
          sceneDataUrl:currentUploadDataUrl
        })
      })
      if(dp?.dispatch)dispatches=[dp.dispatch,...dispatches.filter(x=>x.id!==dp.dispatch.id)]
      message('已确认提示核查，并下发手机核查端与上报 #10')
    }else{
      message('已保存 · '+verbs[entry.decision])
    }
    stats()
  }catch(e){message(e.message)}finally{saving=false;render()}
}

for(const b of all('[data-close]'))b.onclick=()=>b.closest('dialog').close()

$('#qrBtn').onclick=async()=>{
  let base=new URL('./',location.href).href
  try{
    const h=await call('/api/health')
    if(h?.lanUrl)base=h.lanUrl
  }catch{}
  const target=new URL('patrol.html',base).href
  $('#qrUrl').textContent=target
  if(window.SAIG_QR_SVG){
    $('#qrCanvas').innerHTML=window.SAIG_QR_SVG(target,{border:2,label:'街面核查手机端'})
  }
  $('#qrDialog').showModal()
}

$('#log').onclick=()=>{
  const rows=$('#rows');rows.replaceChildren()
  const combined=[
    ...history.map(e=>({type:'review',time:e.time,title:rowName(e.ref),badge:verbs[e.decision],detail:'置信度 '+e.confidence+'% · 阈值 '+e.threshold+'%'})),
    ...dispatches.flatMap(d=>(d.reports||[]).map(rp=>({type:'patrol',time:rp.time,title:d.point+' · '+d.label,badge:rp.outcomeText,detail:rp.unit+(rp.note?' · '+rp.note:'')})))
  ].sort((a,b)=>b.time-a.time)
  if(!combined.length)rows.textContent='暂无人工复核或街面回传记录'
  for(const item of combined){
    const box=element('div',undefined,'entry'),row=element('div',undefined,'row')
    row.append(element('b',item.title),element('strong',item.badge))
    box.append(row,element('div',new Date(item.time).toLocaleString('zh-CN')+'　'+item.detail,'small'))
    rows.append(box)
  }
  $('#records').showModal()
}

const picker=$('#file'),dialog=$('#upload'),consent=$('#consent')
let queuedFile=null
dialog.onclose=()=>{queuedFile=null;picker.value=''}
$('#open').onclick=()=>{
  consent.checked=false;$('#drop').disabled=true;$('#error').textContent=''
  dialog.showModal()
}
consent.onchange=()=>{
  $('#drop').disabled=!consent.checked
  if(consent.checked&&queuedFile){
    const image=queuedFile
    queuedFile=null
    ingest(image)
  }
}
$('#drop').onclick=()=>picker.click()
picker.onchange=()=>ingest(picker.files[0])
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{
  e.preventDefault()
  if($('#records').open||$('#tuningDialog').open||$('#qrDialog').open)return
  if(!dialog.open)$('#open').click()
  if(!consent.checked){
    queuedFile=e.dataTransfer.files[0]
    if(queuedFile)$('#error').textContent='已选一张图片，确认来源后将在本机分析。'
    return
  }
  if(!$('#drop').disabled)ingest(e.dataTransfer.files[0])
}
async function ingest(file){
  if(!consent.checked||!dialog.open||!file)return
  $('#error').textContent='正在分析样例…'
  $('#drop').disabled=true
  try{
    if(file.size>32*1024*1024||file.type==='image/svg+xml'||!file.type.startsWith('image/'))throw Error('请选择 32 MB 以内的静态图片')
    const bitmap=await createImageBitmap(file)
    const factor=Math.min(1,1100/Math.max(bitmap.width,bitmap.height))
    const canvas=element('canvas')
    canvas.width=Math.round(bitmap.width*factor);canvas.height=Math.round(bitmap.height*factor)
    const g=canvas.getContext('2d',{alpha:false})
    g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height)
    g.drawImage(bitmap,0,0,canvas.width,canvas.height)
    bitmap.close()
    const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    if(!dialog.open||!consent.checked)return
    const r=await call('/api/analyze',{method:'POST',headers:{'content-type':'image/png','x-local-consent':'authorized-still'},body:png})
    if(!dialog.open)return
    for(const key of results.keys())if(key.startsWith('upload-'))results.delete(key)
    results.set(r.ref,r)
    dialog.close()
    await select(r.ref,canvas.toDataURL())
  }catch(e){$('#error').textContent=e.name==='InvalidStateError'?'当前浏览器无法解码该图片':e.message}
  finally{picker.value='';$('#drop').disabled=!consent.checked}
}

async function syncDispatches(){
  try{
    const d=await call('/api/dispatches')
    if(Array.isArray(d.dispatches)){
      dispatches=d.dispatches
      stats()
      render()
    }
  }catch{}
}

async function start(){
  const [set,dp]=await Promise.all([call('/api/set'),call('/api/dispatches').catch(()=>({dispatches:[]}))])
  ;({samples,history,threshold,notice}=set)
  dispatches=dp.dispatches||[]
  defaultLevel=threshold
  $('#threshold').value=threshold;$('#count').textContent=history.length
  stats()
  await select(samples[0].id)
  for(const s of samples)await load(s.id)
  setInterval(()=>{if(!document.hidden)void syncDispatches()},1800)
}
start().catch(e=>message('本机加载失败 · '+e.message))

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
