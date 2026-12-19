window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
import {extraConditions} from './appearance.mjs'
import {cameras,cameraId,examples,parse,describe,refusal} from './query.mjs'
const $=id=>document.getElementById(id)
const api=path=>'./api/'+path
const src=r=>api('images/'+encodeURIComponent(r.id))
const title=r=>cameras[Number(r.camera.at(-1))-1]||r.camera
const selected=new Set()
const cards=new Map()
let current=[],lastQuery={},active,sequence=0,typing,ranks=new Map()
const READY='索引就绪'
const cameraName=code=>cameras[Number(code?.at(-1))-1]||'未标明点位'
const humanText=text=>String(text||'').replace(/CAM-0([1-4])/gi,(_,n)=>n+'号摄像头')
const clueLabel=id=>/^S\d+$/.test(id)?'抓拍 '+Number(id.slice(1)):'本机抓拍'
const isSample=row=>/^S\d{3}$/.test(row.id)
// 品牌站展示层：内置合成样例按穿着/随身物品匹配 AI 摄影示意（StreetPlate），仅替换画面展示；
// 检索、导出与下载仍使用原始合成图像；本机导入图片与本地无 StreetPlate 时保持原样。
const plateApi=()=>typeof window!=='undefined' ? window.StreetPlate : null
function plateKey(row){
  const index=Number(row?.id?.slice(1))
  return plateApi() && isSample(row) && index>=1 && index<=40 ? 'match'+index : ''
}
function shown(row){
  const key=plateKey(row)
  if(key)try{const u=plateApi().url(key);if(u)return u}catch{}
  return src(row)
}
const PLATE_NOTE='AI合成演练示意 · 按标注穿着匹配场景；检索条件与顺序来自合成样例参数'
let algoLayer=false
for(const id of ['to07','detailTo07']){$(id).textContent='转入轨迹核对';$(id).hidden=false}
for(const id of ['sync10','detailSync10'])$(id).textContent='同步至看板'
$('online').textContent='读取索引中'
$('online').className=''
$('online').hidden=false
let revision=false,linkBusy=false,exportBusy=false
const IDENTITY=/实名|名字|名叫|身份证|姓名|身份|人脸|识别|比对|查人|叫做|手机号|证件|住址|车牌|追踪|[0-9]{5,}/

/* ---------- 小工具 ---------- */
const holder=document.createElement('template')
function icon(id,cls='i'){
  holder.innerHTML='<svg class="'+cls+'" aria-hidden="true"><use href="#'+id+'"></use></svg>'
  return holder.content.firstElementChild
}
function el(tag,cls,text){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text!=null)node.textContent=text
  return node
}
const pct=n=>Math.round(Math.max(0,Math.min(1,n))*100)
const clock=iso=>{try{return new Date(iso).toLocaleString('zh-CN',{hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}catch{return ''}}
const isRedline=e=>e&&(e.status===422||e.message===refusal)
async function request(path,body,method='POST'){
  let r
  try{
    r=await fetch(api(path),{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  }catch{
    setOnline(false)
    throw Object.assign(Error('无法连接检索服务，请确认本机服务已启动。'),{status:0})
  }
  if(!r.ok){
    let msg
    try{msg=(await r.json()).error}catch{}
    const detail=typeof msg==='string'?msg.trim():''
    const readable=/[\u4e00-\u9fff]/.test(detail)&&detail.length<160&&!/[a-z_\\<>]|\d+\s*毫秒/i.test(detail.replace(/\b(?:AI|PNG|JPEG|JPG|ZIP|CSV)\b/gi,''))
    const reason=readable?detail:r.status===422?refusal:'检索服务暂不可用，请检查连接后重试。'
    throw Object.assign(Error(reason),{status:r.status})
  }
  if(path==='export')return r.blob()
  try{return await r.json()}catch{throw Error('读取结果不完整，请重新检索。')}
}
function setOnline(ok){
  $('online').textContent=ok?READY:'检索服务未连接'
  $('online').className=ok?'ready':'down'
}

/* ---------- 告警与红线拦截条 ---------- */
function report(message,kind){
  const box=$('error')
  box.replaceChildren()
  box.hidden=!message
  if(!message)return
  const red=kind==='redline'
  box.className='alert'+(red?' redline':'')
  const body=el('div')
  body.append(el('strong','',red?'红线拦截 · 已拒绝执行本次检索':'检索未完成'),el('span','',message))
  box.append(icon(red?'shield':'alert'),body)
  if(!red){
    const retry=el('button','btn','重新检索');retry.type='button'
    retry.onclick=()=>search();box.append(retry)
  }
}

/* ---------- 实时条件胶囊 ---------- */
function capsule(iconId,label,value,cls=''){
  const c=el('span','cap'+(cls?' '+cls:''))
  c.append(icon(iconId))
  if(label)c.append(el('i','',label))
  c.append(el('b','',value))
  return c
}
function conditions(f){
  const out=[]
  if(f.from||f.to){
    const v=f.from&&f.to?f.from+' – '+f.to+(f.from>f.to?'（跨夜）':''):f.from?f.from+' 之后':f.to+' 之前'
    out.push(['clock','时段',v])
  }
  if(f.camera)out.push(['sym-camera','点位',cameraName(f.camera)])
  if(f.upper||f.garment)out.push(['shirt','衣着','上装 '+(f.upper||'')+(f.garment||(f.upper?'上衣':''))])
  if(f.lower||f.bottom)out.push(['shirt','衣着','下装 '+(f.lower||'')+(f.bottom||(f.lower?'下装':''))])
  for(const it of f.items||[])out.push(['bag','随身物品',(it.color||'')+it.kind])
  for(const [label,value] of extraConditions(f))out.push(['shirt',label,value])
  if(f.count)out.push(['users','人数',f.count===1?'单人':f.count+' 人同行'])
  return out
}
function renderParsed(state){
  const box=$('parsed'),q=$('q').value.trim()
  const label=$('parseLabel')
  label.classList.toggle('ok',state==='ai')
  label.lastElementChild.textContent=state==='ai'?'已解析':q?'识别条件':'浏览'
  label.firstElementChild.replaceWith(icon(state==='ai'?'check':'cpu'))
  $('quick').hidden=!!q
  if(state==='blocked'){
    box.replaceChildren(capsule('shield','','含身份信息 · 红线拦截','block'))
    return
  }
  let f
  try{
    f=parse($('q').value)
    for(const id of ['from','to','camera'])if($(id).value)f[id]=$(id).value
  }catch(e){
    box.replaceChildren(IDENTITY.test(q.normalize('NFKC'))||e.message===refusal&&state==='final'
      ?capsule('shield','',IDENTITY.test(q.normalize('NFKC'))?'含身份信息 · 红线拦截':'超出外观条件范围 · 已拒绝','block')
      :capsule('pending','','识别中 · 请补全描述','pending'))
    return
  }
  const list=conditions(f)
  box.replaceChildren(...(list.length?list.map(([i,l,v])=>capsule(i,l,v)):[capsule('list','','全部抓拍','empty')]))
}

/* ---------- 选择与串联 ---------- */
for(const [i,name] of cameras.entries()){
  for(const id of ['camera','location'])$(id).add(new Option(name+' · '+(i+1)+' 号机位',cameraId(i)))
}
function selection(){
  const has=!!current.length
  const rows=pickedRows()
  const eligible=rows.length&&rows.every(r=>isSample(r)&&r.review!=='排除')&&(!!selected.size||rows.length===1)
  $('all').disabled=!has
  $('printResult').disabled=!has
  $('printScope').textContent=selected.size?'已选 '+selected.size+' 张，共命中 '+current.length+' 张':'全部 '+current.length+' 张'
  $('export').disabled=!has||exportBusy
  $('to07').disabled=!eligible
  $('sync10').disabled=!eligible||linkBusy
  for(const name of ['to07','sync10']){
    $(name).title=eligible?'':'请勾选未排除的合成抓拍'
    $(name).hidden=!eligible
  }
  $('export').lastElementChild.textContent=rows.length===1?'导出图片':selected.size?'导出已选（'+selected.size+'）':'导出全部命中'
  $('all').checked=has&&selected.size===current.length
  $('all').indeterminate=!!selected.size&&!$('all').checked
}
function showHandoff(box,text,linkText,href){
  box.replaceChildren(el('span','',text))
  if(href){
    const a=el('a','',linkText)
    a.href=href;a.target='_blank';a.rel='noopener'
    box.append(a)
  }
  box.hidden=false
}
function pickedRows(){
  return selected.size?current.filter(r=>selected.has(r.id)):current
}
function openTrace07(rows,box){
  if(!rows.length||rows.some(r=>!isSample(r)||r.review==='排除'))return
  const shared=/\/run\/09\//.test(location.pathname)
  const link=new URL(location.origin)
  if(shared)link.pathname=location.pathname.replace(/\/run\/09\/.*/, '/run/07/')
  else if(location.pathname==='/')link.port='8807'
  else return showHandoff(box,'未配置跨工作台入口，请在轨迹工作台核对选中画面。')
  const row=rows[0]
  link.hash=new URLSearchParams({from:'09',clues:rows.map(r=>r.id).join(','),
    point:row.camera.at(-1),time:row.time,features:row.people.map(describe).join(' ｜ ')}).toString()
  showHandoff(box,'已整理 '+rows.length+' 张合成抓拍的索引，需在独立样例库核对。','打开轨迹工作台',link.href)
  window.open(link.href,'_blank','noopener,noreferrer')
}
async function syncBoard10(rows,box,btn){
  if(!rows.length||linkBusy||rows.some(r=>!isSample(r)||r.review==='排除'))return
  const dialog=$('handoffConfirm'),ticket=sequence
  $('handoffText').textContent='移交 '+rows.length+' 张合成抓拍的时间、点位、外观摘要及复核状态。看板接收后仍须人工复核，不会派巡。'
  dialog.showModal()
  $('handoffYes').onclick=async()=>{
    dialog.close()
    if(ticket!==sequence||linkBusy)return
    btn.disabled=true;linkBusy=true
    try{
      const res=await request('sync-board',{query:lastQuery,ids:rows.map(r=>r.id)})
      if(ticket===sequence)showHandoff(box,res.message)
    }catch(e){
      if(ticket===sequence)showHandoff(box,e.message)
    }finally{btn.disabled=false;linkBusy=false;selection()}
  }
}
$('handoffNo').onclick=()=>$('handoffConfirm').close()

/* ---------- 结果卡片 ---------- */
function reviewBadge(badge,review){
  badge.textContent=review==='待人工复核'?'待复核':review
  badge.className=review==='确认线索'?'done':review==='排除'?'out':''
}
function scoreClass(score){return score>=85?'hi':score>=70?'mid':''}
function decorate(row){
  const node=cards.get(row.id)
  if(!node)return
  const rank=ranks.get(row.id)
  const score=node.querySelector('.ai-score'),tags=node.querySelector('.mtags')
  if(!rank){score.hidden=true;tags.replaceChildren();return}
  score.hidden=false
  score.className='ai-score '+scoreClass(rank.matchScore)+(rank.rank===1?' rk1':'')
  score.textContent='顺序 '+rank.rank
  score.title='复核顺序第 '+rank.rank+' 位'
  tags.replaceChildren(...(rank.matchedTags||[]).filter(t=>!/^时段:/.test(t)).slice(0,3).map(t=>el('span','tag',t.replace(':',' '))))
}
// 只覆盖内置合成图片的角标，导出继续使用原件。
function labelSample(container,row){
  if(isSample(row)){
    container.dataset.cameraLabel=humanText(row.camera)+' · '+row.time
    container.dataset.sampleLabel='AI 合成 · '+clueLabel(row.id)
  }else{
    delete container.dataset.cameraLabel
    delete container.dataset.sampleLabel
  }
}
function card(row){
  const node=$('card').content.firstElementChild.cloneNode(true)
  node.dataset.id=row.id
  labelSample(node.querySelector('.open'),row)
  node.querySelector('img').src=shown(row)
  node.querySelector('img').alt=row.time+' '+title(row)+(plateKey(row)?' AI合成演练示意，打开复核':' 抓拍，打开复核')
  if(plateKey(row))node.querySelector('img').title=PLATE_NOTE
  node.querySelector('strong').textContent=row.time
  node.querySelector('small').textContent=title(row)
  reviewBadge(node.querySelector('b'),row.review)
  node.querySelector('.features').textContent=(row.people.length>1?row.people.length+'人 / ':'')+row.people.map(describe).join(' ｜ ')
  for(const btn of node.querySelectorAll('button'))btn.onclick=()=>detail(row)
  const box=node.querySelector('input')
  box.checked=selected.has(row.id)
  box.onchange=e=>{
    if(e.target.checked)selected.add(row.id)
    else selected.delete(row.id)
    selection()
  }
  cards.set(row.id,node)
  decorate(row)
  return node
}

/* ---------- 人工复核弹窗 ---------- */
function markReview(review){
  for(const b of document.querySelectorAll('.actions [data-review]'))b.setAttribute('aria-pressed',String(b.dataset.review===review))
}
function detail(row){
  active=row
  $('detailMsg').hidden=true
  $('viewer').querySelector('figcaption').textContent=isSample(row)?'AI 合成样例 · 不识别身份':'框内顶部 20% 已遮蔽 · 脱敏预览'
  zoomPhoto(false)
  labelSample($('large').parentElement,row)
  const photo=Boolean(plateKey(row))&&!algoLayer
  $('large').src=photo?shown(row):src(row)
  $('large').title=photo?PLATE_NOTE:''
  syncLayer(row)
  $('large').onerror=()=>{showHandoff($('detailMsg'),'画面暂不可用，请重新加载后复核。');$('viewer').classList.add('unavailable')}
  $('large').onload=()=>$('viewer').classList.remove('unavailable')
  $('large').alt=title(row)+' '+row.time+' 抓拍画面'
  $('downloadOne').href=src(row)
  $('downloadOne').download='平安街区-'+clueLabel(row.id).replace(' ','')+'-'+row.time.replace(':','')+'.png'
  $('detailTo07').hidden=$('detailSync10').hidden=!isSample(row)||row.review==='排除'
  $('place').textContent=row.time+' · '+title(row)+' · '+clueLabel(row.id)+' · '+row.review
  const rank=ranks.get(row.id)
  $('detailScore').hidden=!rank
  if(rank)$('detailScore').textContent='复核顺序 '+rank.rank
  $('detailTags').replaceChildren(...(rank?.matchedTags||[]).map(t=>el('span','tag',t.replace(':',' '))))
  $('attrs').replaceChildren(...row.people.map((p,i)=>{
    const div=el('div','',describe(p));div.dataset.n='#'+(i+1);return div
  }))
  $('source').textContent=(isSample(row)?'合成样例':'授权导入 · 脱敏预览')+' · '+row.people.length+' 人 · 标注保存在本机'
  markReview(row.review)
  if(!$('detail').open)$('detail').showModal()
}
function syncLayer(row){
  let bar=$('plateLayer')
  if(!plateKey(row)){if(bar)bar.hidden=true;return}
  if(!bar){
    bar=document.createElement('p');bar.id='plateLayer'
    bar.style.cssText='display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:12px'
    const b=document.createElement('button');b.type='button';b.id='plateLayerBtn'
    b.onclick=()=>{algoLayer=!algoLayer;if(active)detail(active)}
    const t=document.createElement('span');t.id='plateLayerNote'
    bar.append(b,t);$('viewer').after(bar)
  }
  bar.hidden=false
  $('plateLayerBtn').textContent=algoLayer?'切回 AI 摄影示意':'切到算法图层（合成原帧）'
  $('plateLayerNote').textContent=algoLayer?'算法图层：建索引与导出使用的合成样例原帧':PLATE_NOTE
}
function zoomPhoto(expanded){
  const view=$('viewer')
  view.classList.toggle('zoomed',expanded)
  $('zoom').setAttribute('aria-label',expanded?'还原画面':'放大查看')
  if(expanded){
    view.scrollLeft=(view.scrollWidth-view.clientWidth)/2
    view.scrollTop=(view.scrollHeight-view.clientHeight)/2
  }else{
    view.scrollLeft=view.scrollTop=0
  }
}
$('zoom').onclick=$('large').onclick=()=>zoomPhoto(!$('viewer').classList.contains('zoomed'))
for(const btn of document.querySelectorAll('.actions [data-review]'))btn.onclick=async()=>{
  if(!active||active.review===btn.dataset.review)return
  if(!$('large').complete||!$('large').naturalWidth)return showHandoff($('detailMsg'),'请在图片加载完成后复核。')
  const review=btn.dataset.review,row=active
  for(const b of document.querySelectorAll('.actions [data-review]'))b.disabled=true
  try{
    const saved=await request('images/'+encodeURIComponent(row.id)+'/review',{review},'PATCH')
    row.review=saved.review;revision=true
    if(!isSample(row)||row.review==='排除')selected.delete(row.id)
    if(active!==row)return
    $('detailTo07').hidden=$('detailSync10').hidden=!isSample(row)||row.review==='排除'
    markReview(row.review)
    selection()
    $('place').textContent=row.time+' · '+title(row)+' · '+clueLabel(row.id)+' · '+row.review
    const node=cards.get(row.id)
    if(node)reviewBadge(node.querySelector('b'),row.review)
    showHandoff($('detailMsg'),'已标注为「'+row.review+'」并保存')
  }catch(e){
    showHandoff($('detailMsg'),e.message)
  }finally{
    for(const b of document.querySelectorAll('.actions [data-review]'))b.disabled=false
  }
}

$('detail').addEventListener('close',()=>{
  active=null
  if(revision){revision=false;search(true)}
})
$('filterToggle').onclick=()=>{
  const b=$('filterToggle')
  b.setAttribute('aria-expanded',String(b.getAttribute('aria-expanded')!=='true'))
}
$('printResult').onclick=async()=>{
  const cards=[...document.querySelectorAll('#grid article')]
  const chosen=cards.filter(c=>!selected.size||selected.has(c.dataset.id))
  const images=chosen.map(c=>c.querySelector('img'))
  for(const img of images)img.loading='eager'
  try{
    await Promise.all(images.map(img=>img.decode()))
    window.print()
  }catch{report('有抓拍未能载入，请重新检索后打印。')}
}
$('detailPrint').onclick=()=>window.print()
/* ---------- 检索依据 ---------- */
const FLAG={zero_hit_narrow_query:'条件过窄',broad_result_set:'命中范围宽'}
function aiState(d){
  if(/NO_MATCH|BROAD/.test(d.decision))return 'warn'
  if(/HIGH_PRECISION/.test(d.decision))return 'good'
  return 'ok'
}
function resetAI(text='正在拆解条件并重排线索…'){
  $('ai').dataset.state='idle'
  $('aiModel').textContent=''
  $('overview').replaceChildren()
  $('ovLast').textContent='';$('ovLast').title=''
  $('ovMsg').textContent=''
  $('aiDecision').textContent=''
  $('aiVerdict').textContent=text
  $('aiBar').style.transform='scaleX(0)'
  $('aiConf').textContent='—'
  for(const id of ['aiFlags','aiEvidence','aiRank'])$(id).replaceChildren()
  for(const id of ['aiReason','aiAction','aiLatency'])$(id).textContent=''
}
function overview(){
  resetAI()
  $('ai').dataset.state='browse'
  $('aiModel').textContent='本机图库'
  const review=current.filter(r=>r.review==='待人工复核').length
  const sample=current.filter(isSample).length
  $('aiDecision').textContent='图库概览'
  $('aiVerdict').textContent=current.length?current.length+' 张抓拍中有 '+review+' 张待复核':'该复核状态下没有抓拍'
  const box=$('overview')
  const max=Math.max(1,...cameras.map((_,i)=>current.filter(r=>r.camera===cameraId(i)).length))
  for(const [i,name] of cameras.entries()){
    const count=current.filter(r=>r.camera===cameraId(i)).length
    const b=el('button','station');b.type='button'
    const bar=document.createElement('meter');bar.max=max;bar.min=0;bar.value=count;bar.setAttribute('aria-label',name+' '+count+' 张')
    b.append(el('span','',name),bar,el('b','',count+' 张'))
    b.onclick=()=>{$('q').value=name;search()}
    box.append(b)
  }
  box.append(el('p','overview-note','合成样例 '+sample+' 张 · 本机导入 '+(current.length-sample)+' 张'))
  box.append(el('p','overview-note','选择点位或输入中文描述筛选。打开画面可逐张复核，勾选后可导出或移交。'))
}
function blockAI(message){
  resetAI()
  $('ai').dataset.state='block'
  $('aiDecision').textContent='无法检索'
  $('aiVerdict').textContent='仅支持时间、点位和外观条件，未执行检索'
  $('aiModel').className='model';$('aiModel').textContent='红线拦截'
  $('aiReason').textContent=message
  $('aiFlags').replaceChildren(flag('shield','拒绝身份查询','warn'),flag('ban','未写入检索记录',''))
}
function flag(iconId,text,cls){
  const f=el('span','flag'+(cls?' '+cls:''))
  f.append(icon(iconId),document.createTextNode(text))
  return f
}
function renderJudge(d){
  ranks=new Map((d.ranked_top||[]).map((r,i)=>[r.id,{...r,rank:i+1}]))
  $('ai').dataset.state=aiState(d)
  $('overview').replaceChildren()
  $('aiModel').className='model'
  $('aiModel').textContent=d.parsed_conditions?.length+' 项条件'
  $('aiDecision').textContent=({BROAD_MATCH_ADD_FILTER:'范围较宽',NO_MATCH_RELAX_FILTERS:'未命中',HIGH_PRECISION_CANDIDATES:'集中核对'})[d.decision]||'候选线索'
  $('aiVerdict').textContent=String(d.verdict_label||'').replace(/^AI 研判建议[：:]\s*/,'')
  const c=d.total?current.length/d.total:0
  $('aiBar').style.transform='scaleX('+Math.max(0,Math.min(1,c))+')'
  $('aiConf').textContent=pct(c)+'%'
  const flags=[]
  if(d.auto_executed===false)flags.push(flag('ban','未自动执行',''))
  if(d.needs_human_review)flags.push(flag('sym-review','需人工复核','human'))
  for(const r of d.risk_flags||[])flags.push(flag('alert',FLAG[r]||'需要核对','warn'))
  $('aiFlags').replaceChildren(...flags)
  $('aiReason').textContent=d.reasoning||''
  $('aiEvidence').replaceChildren(...(d.evidence||[]).map(t=>{
    const item=el('div','ev');item.append(icon('check'),el('span','',t));return item
  }))
  $('aiLatency').textContent='共 '+current.length+' 条'
  $('aiRank').replaceChildren(...[...ranks.values()].slice(0,5).map(r=>{
    const li=el('li'),btn=el('button')
    btn.type='button'
    const main=el('span','rk-main')
    main.append(el('b','',clueLabel(r.id)+' · '+r.time+' '+r.cameraName),el('small','',(r.matchedTags||[]).filter(t=>!t.startsWith('时段:')).map(t=>t.slice(t.indexOf(':')+1)).join(' / ')||r.summary))
    btn.append(el('span','rk',String(r.rank).padStart(2,'0')),main,el('span','review-hint',r.review==='待人工复核'?'待复核':r.review))
    btn.onclick=()=>{const row=current.find(x=>x.id===r.id);if(row)detail(row)}
    li.append(btn);return li
  }))
  $('aiAction').textContent=d.suggested_action||''
  const keep=$('ovClue').value
  $('ovClue').replaceChildren(new Option('整体研判',''),...[...ranks.values()].map(r=>new Option(clueLabel(r.id)+' · '+r.time+' '+r.cameraName,r.id)))
  if(ranks.has(keep))$('ovClue').value=keep
  showLastOverride(d.override)
  const positions=new Map(current.map((r,i)=>[r.id,i]))
  current.sort((a,b)=>(ranks.get(a.id)?.rank??positions.get(a.id)+100)-(ranks.get(b.id)?.rank??positions.get(b.id)+100))
  for(const row of current){decorate(row);$('grid').append(cards.get(row.id))}
  if(active&&$('detail').open)detail(active)
  renderParsed('ai')
}
function showLastOverride(ov){
  $('ovLast').textContent=ov?'已记录 · '+clock(ov.at):''
  $('ovLast').title=ov?(ov.clueId?clueLabel(ov.clueId)+' · ':'')+ov.decision+'：'+ov.reason:''
}
for(const b of document.querySelectorAll('#ovPresets [data-decision]'))b.onclick=()=>{
  $('ovDecision').value=b.dataset.decision
  for(const x of document.querySelectorAll('#ovPresets [data-decision]'))x.setAttribute('aria-pressed',String(x===b))
  $('ovReason').focus()
}
$('ovDecision').oninput=()=>{for(const x of document.querySelectorAll('#ovPresets [data-decision]'))x.setAttribute('aria-pressed',String(x.dataset.decision===$('ovDecision').value))}
$('ovForm').onsubmit=async e=>{
  e.preventDefault()
  const msg=$('ovMsg'),decision=$('ovDecision').value.trim(),reason=$('ovReason').value.trim()
  msg.className='ov-msg'
  if(decision.length<2||reason.length<2){msg.className='ov-msg err';msg.textContent='请填写覆写结论与依据（各至少 2 字）。';return}
  const ticket=sequence,body={decision,reason,review:lastQuery.review||''}
  if($('ovClue').value)body.clueId=$('ovClue').value
  if(lastQuery.q)body.query=lastQuery.q
  $('ovSubmit').disabled=true
  try{
    const {override}=await request('ai/override',body)
    if(ticket!==sequence)return
    msg.className='ov-msg ok'
    msg.textContent='已记录 · '+(override.clueId?clueLabel(override.clueId):'整体研判')+' · '+override.decision+' · '+clock(override.at)
    showLastOverride(override)
    $('ovReason').value=''
  }catch(e){
    msg.className='ov-msg err';msg.textContent=e.message
  }finally{$('ovSubmit').disabled=false}
}

/* ---------- 检索 ---------- */
function sync(){
  const f=parse($('q').value)
  for(const id of ['from','to','camera'])$(id).value=f[id]
}
function clearResults(){
  $('undoFilter')?.remove()
  selected.clear();current=[];cards.clear();ranks=new Map();selection()
  $('handoffMsg').hidden=true
  $('grid').replaceChildren();$('count').textContent=0;$('duration').textContent=''
}
function busy(on){
  if(on)$('results').dataset.busy=''
  else delete $('results').dataset.busy
}
let undoFilter=null
function offerSearch(offer,query){
  $('undoFilter')?.remove()
  if(undoFilter&&query.q===undoFilter.next&&query.review===undoFilter.review){
    const back=el('button','btn','恢复原条件')
    back.id='undoFilter';back.type='button'
    back.onclick=()=>{$('q').value=undoFilter.q;undoFilter=null;search()}
    $('parsed').after(back)
  }else undoFilter=null
  if(!offer?.query)return
  const pick=el('button','btn','放宽'+offer.label+'，查看 '+offer.hits+' 张')
  pick.type='button';pick.id='applyFilter'
  pick.onclick=()=>{
    undoFilter={...query,next:offer.query}
    $('q').value=offer.query;search()
  }
  const row=el('div')
  row.append(pick);$('grid').firstElementChild?.append(row)
}
async function search(retain=false){
  clearTimeout(typing)
  const ticket=++sequence
  const previous=retain===true?new Set(selected):new Set()
  report('');clearResults();resetAI();busy(true)
  if(!previous.size){
    $('ovDecision').value='';$('ovReason').value=''
    for(const b of document.querySelectorAll('[data-decision]'))b.setAttribute('aria-pressed','false')
  }
  try{sync()}catch{ /* 服务端裁定并给出拒答原因 */ }
  const query={q:$('q').value,review:$('review').value}
  const judge=!!query.q.trim()
  try{
    const data=await request('search',query)
    if(ticket!==sequence)return
    lastQuery=query;current=data.results
    for(const row of current)if(previous.has(row.id))selected.add(row.id)
    $('count').textContent=current.length
    $('duration').textContent='图库共 '+data.total+' 张'
    $('grid').replaceChildren(...current.map(card))
    if(!current.length)$('grid').append(el('div','grid-empty',data.suggestion?'没有同时符合全部条件的图片。'+data.suggestion:'没有同时符合全部条件的图片，可放宽时段或减少外观条件。'))
    selection()
    setOnline(true)
    renderParsed('final')
    offerSearch(data.offer,query)
  }catch(e){
    if(ticket!==sequence)return
    busy(false)
    if(isRedline(e)){
      report(e.message||refusal,'redline')
      for(const id of ['from','to','camera'])$(id).value=''
      renderParsed('blocked')
      blockAI(e.message||refusal)
    }else{
      report(e.message)
      renderParsed('final')
      resetAI('请在连接恢复后重新检索')
      if(!e.status||e.status>=500)setOnline(false)
    }
    return
  }
  if(!judge){busy(false);overview();return}
  const j=await request('ai/judge',query).then(d=>({d}),e=>({e}))
  if(ticket!==sequence)return
  busy(false)
  if(j.d&&j.d.hitCount===current.length&&j.d.ranked_top.every(r=>cards.has(r.id)))renderJudge(j.d)
  else if(j.d)resetAI('图库刚有更新，请重新检索。')
  else if(isRedline(j.e))blockAI(j.e.message)
  else{resetAI('检索分析暂不可用，结果仍可人工复核');$('aiReason').textContent=j.e.message}
}
function choose(q){
  $('q').value=humanText(q);$('review').value=''
  if($('examples').open)$('examples').close()
  return search()
}
$('form').onsubmit=e=>{e.preventDefault();search()}
$('q').oninput=()=>{
  sequence++;clearTimeout(typing);clearResults();resetAI('等待输入完成');busy(false)
  try{sync();report('')}catch{ /* 停止输入后由服务端裁定 */ }
  renderParsed('typing')
  typing=setTimeout(search,450)
}
for(const id of ['camera','from','to'])$(id).onchange=()=>{
  try{
    const desc=parse($('q').value).description
    const a=$('from').value,b=$('to').value
    const time=a&&b?a+'-'+b:a?a+'后':b?b+'前':''
    $('q').value=[time,$('camera').value?cameraName($('camera').value):'',desc].filter(Boolean).join(' ')
    renderParsed('typing')
    search()
  }catch(e){report(e.message,isRedline(e)?'redline':'')}
}
$('review').onchange=()=>search()
$('reset').onclick=$('clear').onclick=()=>{choose('');$('q').focus()}
$('showExamples').onclick=()=>$('examples').showModal()
for(const [i,item] of examples.entries()){
  const q=humanText(item)
  const btn=el('button')
  btn.type='button'
  btn.append(el('span','n',String(i+1).padStart(2,'0')),el('span','',q))
  btn.onclick=()=>choose(q)
  $('choices').append(btn)
  if(i<3){
    const quick=el('button','',q)
    quick.type='button';quick.title=q;quick.onclick=()=>choose(q);$('quick').append(quick)
  }
}
for(const btn of document.querySelectorAll('.close'))btn.onclick=()=>btn.closest('dialog').close()
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target===d)d.close()})
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)&&!document.querySelector('dialog[open]')){
    e.preventDefault();$('q').focus();$('q').select()
  }
  if(e.key==='Escape'&&$('viewer').classList.contains('zoomed')){e.preventDefault();zoomPhoto(false)}
})
$('all').onchange=()=>{
  selected.clear()
  if($('all').checked)for(const row of current)selected.add(row.id)
  for(const box of document.querySelectorAll('article input'))box.checked=$('all').checked
  selection()
}
$('export').onclick=async()=>{
  const items=pickedRows()
  if(exportBusy||!items.length)return
  if(items.length===1){
    const a=document.createElement('a')
    a.href=src(items[0]);a.download='平安街区-'+clueLabel(items[0].id).replace(' ','')+'-'+items[0].time.replace(':','')+'.png';a.click()
    return
  }
  exportBusy=true;selection()
  try{
    const blob=await request('export',{query:lastQuery,ids:selected.size?[...selected]:current.map(r=>r.id)})
    const a=document.createElement('a');a.download='平安街区-线索.zip';a.href=URL.createObjectURL(blob)
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }catch(e){report(e.message,isRedline(e)?'redline':'')}
  finally{exportBusy=false;selection()}
}
$('to07').onclick=()=>openTrace07(pickedRows(),$('handoffMsg'))
$('sync10').onclick=()=>syncBoard10(pickedRows(),$('handoffMsg'),$('sync10'))
$('detailTo07').onclick=()=>{if(active)openTrace07([active],$('detailMsg'))}
$('detailSync10').onclick=()=>{if(active)syncBoard10([active],$('detailMsg'),$('detailSync10'))}
if(matchMedia('(max-width:900px)').matches)for(const id of ['aiWhy','ovWrap'])$(id).open=false

/* ---------- 本机导入（马赛克预览） ---------- */
const canvas=$('preview'),ctx=canvas.getContext('2d'),base=document.createElement('canvas')
let crop,start,version=0
function draw(){
  ctx.drawImage(base,0,0)
  if(crop){
    const [x,y,w,h]=crop.map((n,i)=>n*(i%2?canvas.height:canvas.width))
    ctx.fillStyle='#0B1220';ctx.fillRect(x,y,w,Math.ceil(h/5))
    ctx.lineWidth=canvas.width/220;ctx.strokeStyle='#38BDF8';ctx.strokeRect(x,y,w,h)
  }
}
const point=e=>{
  const b=canvas.getBoundingClientRect()
  return [(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height].map(v=>Math.min(1,Math.max(0,v)))
}
canvas.onpointerdown=e=>{start=point(e);canvas.setPointerCapture(e.pointerId)}
canvas.onpointermove=e=>{
  if(!start)return
  const [x,y]=point(e),[a,b]=start
  crop=[Math.min(a,x),Math.min(b,y),Math.abs(a-x),Math.abs(b-y)]
  draw()
}
canvas.onpointerup=canvas.onpointercancel=()=>{start=null}
$('auto').onclick=()=>{crop=null;if(!canvas.hidden)draw()}
$('uploadBtn').onclick=()=>{
  const now=new Date()
  $('time').value=[now.getHours(),now.getMinutes()].map(i=>String(i).padStart(2,'0')).join(':')
  $('importMsg').textContent=''
  $('import').showModal()
}
$('import').onclose=()=>{
  version++;$('authorized').checked=false;$('file').value='';crop=start=null
  canvas.hidden=true;canvas.width=base.width=0
}
$('file').onchange=async()=>{
  const v=++version
  canvas.hidden=true;crop=null
  try{
    const file=$('file').files[0]
    if(!file||!['image/png','image/jpeg'].includes(file.type))throw Error('请选择 PNG / JPEG')
    const pic=await createImageBitmap(file)
    if(v!==version){pic.close();return}
    const ratio=Math.min(1,1600/Math.max(pic.width,pic.height))
    base.width=canvas.width=Math.round(pic.width*ratio)
    base.height=canvas.height=Math.round(pic.height*ratio)
    base.getContext('2d').drawImage(pic,0,0,base.width,base.height)
    pic.close();draw();canvas.hidden=false;$('importMsg').textContent=''
  }catch{$('importMsg').textContent='无法打开，请选择 PNG / JPEG 图片。'}
}
$('save').onclick=async()=>{
  try{
    if(canvas.hidden||!$('time').value||!$('authorized').checked)throw Error('请选择图片、时间并确认来源。')
    if(crop&&(crop[2]<.05||crop[3]<.1))throw Error('选框过小，请重新框选全身。')
    $('save').disabled=true;$('importMsg').textContent='正在本机提取外观…'
    const row=await request('images',{camera:$('location').value,time:$('time').value,authorized:true,crop,image:base.toDataURL()})
    $('import').close()
    await choose(title(row)+' '+row.time+'-'+row.time)
    detail(current.find(r=>r.id===row.id)||row)
  }catch(e){$('importMsg').textContent=e.message}
  finally{$('save').disabled=false}
}
renderParsed('typing')
search()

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
