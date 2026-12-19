const $=s=>document.querySelector(s)
const node=(tag,text,cls)=>{
  const el=document.createElement(tag)
  if(text!==undefined)el.textContent=typeof text==='string'?clean(text):text
  if(cls)el.className=cls
  return el
}
// Inline SVG icons: 24 grid, stroke 1.65, round caps (stroke set in CSS).
const ICONS={
  check:'M5 12.5l4.5 4.5L19 7.5',
  cross:'M7 7l10 10M17 7 7 17',
  alert:'M12 4 2.8 19.5h18.4Z M12 10v4.5 M12 17.3v.01',
  shieldCheck:'M12 3 5 5.8v5.6c0 4.3 2.9 7.6 7 9.1 4.1-1.5 7-4.8 7-9.1V5.8Z M8.8 12.2l2.2 2.2 4.3-4.6',
  xCircle:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6',
  eye:'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z',
  file:'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z M14 3v5h5 M10 12.5l-2 2 2 2M14 12.5l2 2-2 2',
  fields:'M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01',
  stamp:'M5 20h14 M6.5 16.5h11v-3h-11Z M12 13.5V10 M9 6.5a3 3 0 1 1 6 0c0 1.6-1.1 2.6-3 3.5-1.9-.9-3-1.9-3-3.5Z',
  lock:'M6 11h12v9H6Z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  engine:'M7 7h10v10H7Z M10 10h4v4h-4Z M4 10h3M4 14h3M17 10h3M17 14h3M10 4v3M14 4v3M10 17v3M14 17v3',
  pen:'M4 20h4L19 9l-4-4L4 16Z M13.5 6.5l4 4',
  info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z M12 11v5 M12 7.8v.01'
}
function icon(name){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS('http://www.w3.org/2000/svg','path')
  path.setAttribute('d',ICONS[name])
  svg.append(path)
  return svg
}
const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches
let toastTimer
function toast(text){
  const el=$('dialog[open]')||document.body
  el.append($('#toast'))
  $('#toast').textContent=clean(text)
  $('#toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('#toast').hidden=true,3600)
}
// Base-path & sub-path reverse-proxy compatible URL builders.
const BASE_PREFIX=location.pathname.replace(/\/index\.html$/,'').replace(/\/verify(?:\/[^/]*)?\/?$/,'').replace(/\/+$/,'')
const withBase=p=>(BASE_PREFIX||'')+'/'+(p||'').replace(/^\/+/,'')
const verifyUrlFor=id=>`${location.origin}${BASE_PREFIX}/?view=verify&id=${encodeURIComponent(id)}`
function renderQrInto(container,url,label='扫码验真'){
  if(!container)return
  container.replaceChildren()
  const fn=window.SAIG_QR_SVG
  if(typeof fn==='function'){
    try{
      container.innerHTML=fn(url,{border:3,color:'#1E1D1A',background:'#FFFDF8',label})
      return
    }catch{
      container.textContent='地址太长，请使用完整链接分享。'
    }
  }
}

// Relative/base-aware API helper.
async function api(path,body,method='POST'){
  const headers={'Content-Type':'application/json'}
  const url=withBase('api/'+path)
  if(path.startsWith('public/'))headers['X-Saig-Role']='verify'
  const options=body?{method,headers,body:JSON.stringify(body)}:{headers}
  let res
  if(body&&['inspect','mark','ai/judge','batch'].includes(path)){
    const workKey=await computeLocalSha256(new Blob([path,options.body]))
    if(!heldKeys.has(workKey))heldKeys.set(workKey,work.key())
    res=await work.send(url,options,(path==='mark'?'给自有作品另存一份补标副本':path==='batch'?'核验 24 件内置样本':path==='inspect'?'查验并登记文件':'复核标识与风险')+
      (body.name?'「'+clean(body.name)+'」':''),heldKeys.get(workKey))
    if(res.ok&&path!=='ai/judge')heldKeys.delete(workKey)
  }else res=await fetch(url,options)
  const data=await res.json()
  if(!res.ok)throw Error(clean(data.error||'暂未完成，请稍后再试'))
  return data
}
function run(fn){
  return async function(...args){
    this.disabled=true
    try{await fn(...args)}catch(e){toast(e.message)}finally{this.disabled=false}
  }
}
const signal=v=>v==null?'待核':v?'有':'缺'
const flag=v=>v?'ok':'warn'
const link=name=>withBase('samples/'+encodeURIComponent(name))

const DECISION_TEXT={
  COMPLIANT_PASS:'画面与文件均检出标识',
  ORIGINAL_VERIFIED:'未检出生成信号',
  LABEL_REQUIRED:'AI 作品待补标',
  HIGH_RISK_BLOCKED:'版权高危拦截'
}
const RISK_TEXT={LOW:'低风险',MEDIUM:'中风险',HIGH:'高风险',CRITICAL:'红线高危'}
const VERDICT_CLASS={
  COMPLIANT_PASS:'ok',
  ORIGINAL_VERIFIED:'original',
  LABEL_REQUIRED:'warn',
  HIGH_RISK_BLOCKED:'danger'
}

// Risk & compliance grade derived from classification and detected marks.
function riskOf(row){
  const clsCode=row.classification?.code
  if(clsCode==='HIGH_RISK_BLOCKED')return {level:'high',label:'版权高危',icon:'xCircle',tone:'is-risk'}
  if(row.historyMatch||row.visible===null||row.classification?.risk_flags?.includes('conflicting_declaration'))return {level:'review',label:'待复核',icon:'eye',tone:'is-warn'}
  if(clsCode==='ORIGINAL_VERIFIED')return {level:'original',label:'待核源',icon:'shieldCheck',tone:'is-warn'}
  if((row.implicit&&!row.complete)||[row.source,row.license].some(value=>!value||/待确认|未知/.test(value)))return {level:'review',label:'待复核',icon:'eye',tone:'is-warn'}
  if(clsCode==='COMPLIANT_PASS'||(row.visible&&row.implicit&&row.complete))return {level:'low',label:'低风险',icon:'shieldCheck',tone:'is-ok'}
  if(row.visible||row.implicit)return {level:'mid',label:'中风险',icon:'alert',tone:'is-warn'}
  return {level:'high',label:'缺双标',icon:'xCircle',tone:'is-risk'}
}
function badge(row){
  const r=riskOf(row)
  const el=node('span',undefined,'badge level-'+r.level)
  el.append(icon(r.icon),r.label)
  return el
}

const clean=window.MoyiDisplay.text
const report=window.MoyiReport
const work=window.MoyiWork
const heldKeys=new Map()
let detailRow
const fields=['Label','ContentProducer','ProduceID','ReservedCode1','ContentPropagator','PropagateID','ReservedCode2']
const rating=row=>DECISION_TEXT[row.classification?.code]||'待进一步核实'
const stamp=r=>report.verification({...r,originalSha256:r.parent})
async function disclosure(row,box,svg,meta,after) {
  const serial=box.reviewSerial=(box.reviewSerial||0)+1
  const prefix='records/'+encodeURIComponent(row.id)
  const vUrl=verifyUrlFor(row.id)
  box.hidden=false
  box.classList.add('pending')
  svg.replaceChildren()
  meta.querySelector('[data-publication]')?.remove()
  const actions=node('div')
  actions.dataset.publication=''
  meta.append(actions)
  const apiStatus=await api(prefix+'/publication').catch(()=>null)
  if(box.reviewSerial!==serial)return
  if(!apiStatus){
    actions.append(node('p','暂时无法读取凭证状态，请稍后再试。'))
    return
  }
  if(!apiStatus.public){
    const pos=recentQrRecords.findIndex(item=>item.id===row.id)
    if(pos!==-1)recentQrRecords.splice(pos,1)
    if(row.classification?.code==='HIGH_RISK_BLOCKED'){
      actions.append(node('p','存在权属风险，暂不可公示。'));return
    }
    const btn=node('button','确认公示范围')
    actions.append(node('p','尚未公示。核实来源和许可后，可开放只读凭证。'),btn)
    btn.type='button'
    btn.onclick=run(async()=>{
      if(!await work.confirm('公示这张验真凭证？',
        '持链接者将能查看「'+clean(row.name)+'」的文件名、来源、许可声明、标识元数据和文件指纹。不会公开上传的原图。公示不代表授予使用权。','本人确认公示'))return
      await api(prefix+'/publish',{confirmed:true,version:apiStatus.version})
      await disclosure(row,box,svg,meta,after)
    })
    return
  }
  box.classList.remove('pending')
  rememberQrRecord(row)
  renderQrInto(svg,vUrl,'验真 '+clean(row.name))
  after(vUrl,actions)
}
function printRow(row,src) {
  document.body.dataset.stage='3'
  report.report(row,src)
}
for(const dlg of [$('#detail'),$('#edit')])dlg.addEventListener('close',()=>{
  delete document.body.dataset.stage
  report.report(null);detailRow=null
})
$('#print-report').onclick=()=>report.print()


let urls=[]
function reset(results){
  for(const u of urls)URL.revokeObjectURL(u)
  urls=[]
  $('#home').classList.toggle('results',results)
  $('#gallery').replaceChildren()
  $('#reset').hidden=!results
  $('#summary').hidden=true
  $('#stats').textContent=''
}
function card(src,title,row,open,file){
  const btn=node('button',undefined,'card')
  const thumb=node('span',undefined,'thumb')
  const image=node('img'),body=node('div')
  image.alt=title;image.src=src;image.decoding='async'
  thumb.append(image)
  body.append(node('strong',title))
  if(file)body.append(node('span',file,'file'))
  if(row){
    thumb.append(badge(row))
    const meta=node('div',undefined,'meta')
    const clsCode=row.classification?.code
    if(clsCode==='ORIGINAL_VERIFIED'){
      meta.append(row.historyMatch?node('span','相似画面待复核','state warn'):node('span','未检出生成信号','state original'))
    }else if(clsCode==='HIGH_RISK_BLOCKED'){
      meta.append(node('span','版权高危拦截','state danger'))
    }else{
      for(const [key,name] of [['visible','显式'],['implicit','隐式']]){
        meta.append(node('span',name+' '+signal(row[key]),'state '+flag(row[key])))
      }
    }
    if('correct' in row){
      const b=node('b',undefined,flag(row.correct))
      b.append(icon(row.correct?'check':'cross'),row.correct?'正确':'偏差')
      meta.append(b)
    }
    body.append(meta)
  }
  btn.append(thumb,body)
  btn.onclick=run(open)
  $('#gallery').append(btn)
}
async function sample(name){
  const res=await fetch(link(name))
  if(!res.ok)throw Error('样本读取失败')
  return new File([await res.blob()],name,{type:res.headers.get('Content-Type')})
}
function examples(){
  reset(false)
  $('#galleryTitle').textContent='示例作品'
  $('#stats').textContent='点选样本，核对文件标识与来源声明'
  const presets=[
    {name:'江岸-01.png',title:'角标和文件标识齐全',source:'AI 辅助合成'},
    {name:'江岸-08.jpg',title:'仅显式角标（待补标）',source:'AI 辅助合成'},
    {name:'江岸-15.png',title:'仅隐式标识（待补标）',source:'AI 辅助合成'},
    {name:'江岸-22.jpg',title:'自绘样本（无生成标识）',source:'自制程序绘图'}
  ]
  presets.forEach(item=>card(link(item.name),item.title,null,async()=>{
    const file=await sample(item.name)
    const row=await examine(file,{type:'插画',source:item.source,license:'自有版权'})
    show(row,file,link(item.name))
  },item.name))
}
$('#reset').onclick=examples
$('#batch').onclick=run(async()=>{
  $('#stats').textContent='正在逐张解析像素和元数据…'
  const {rows,correct,total}=await api('batch',{})
  reset(true)
  $('#galleryTitle').textContent='批量自查结果'
  $('#stats').textContent='四类各 6 件 · PNG / JPEG'
  const banner=$('#summary')
  const all=correct===total
  banner.className=flag(all)
  const nonAiCount=rows.filter(r=>r.classification?.code==='ORIGINAL_VERIFIED').length
  const score=node('div',undefined,'score')
  score.append(
    node('span','样本标识核验一致率'),
    node('b',(correct*100/total).toFixed(all?0:1)+'%'),
    node('span',correct+' / '+total+' 件显隐状态一致（其中 '+nonAiCount+' 件自绘样本）')
  )
  const tally=node('div',undefined,'tally')
  const counts=new Map()
  for(const r of rows){
    const key=rating(r)
    if(!counts.has(key))counts.set(key,{n:0,row:r})
    counts.get(key).n++
  }
  for(const [label,{n,row}] of counts){
    const chip=node('span',undefined,'pill level-'+riskOf(row).level)
    chip.append(label+' '+n)
    tally.append(chip)
  }
  banner.replaceChildren(icon(all?'shieldCheck':'alert'),score,tally)
  banner.hidden=false
  for(const r of rows)card(link(r.name),r.name,r,async()=>show(r,await sample(r.name),link(r.name)))
  if(rows[0])rememberQrRecord(rows[0])
  runAiJudge({
    name:'示例图库（24件）批量自查',
    items:rows.map(r=>({recordId:r.id}))
  }).catch(()=>{})
})
function base64(bytes){
  let s=''
  for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return btoa(s)
}
async function payload(file){
  const b=new Uint8Array(await file.arrayBuffer())
  const data={name:file.name,image:base64(b)}
  // Interlaced PNG and non-baseline JPEG can also send browser-decoded preview as backup.
  if((b[0]===137&&b[28]===1)||(b[0]===255&&b.some((v,i)=>v===255&&[193,194].includes(b[i+1])))){
    try{
      const bmp=await createImageBitmap(file)
      const canvas=node('canvas')
      const scale=Math.min(1,1800/Math.max(bmp.width,bmp.height))
      const width=canvas.width=Math.max(1,Math.round(bmp.width*scale)),height=canvas.height=Math.max(1,Math.round(bmp.height*scale))
      const ctx=canvas.getContext('2d')
      ctx.fillStyle='white';ctx.fillRect(0,0,width,height)
      ctx.drawImage(bmp,0,0,width,height);bmp.close()
      const rgba=ctx.getImageData(0,0,width,height).data
      const gray=new Uint8Array(width*height)
      for(let i=0;i<gray.length;i++)gray[i]=.299*rgba[i*4]+.587*rgba[i*4+1]+.114*rgba[i*4+2]
      data.preview={width,height,gray:base64(gray)}
    }catch{}
  }
  return data
}
async function examine(file,fields={}){
  if(file.size>24*1024*1024)throw Error('文件超过 24 MB')
  return api('inspect',{...await payload(file),...fields})
}
let busy=false
async function upload(files){
  if(busy||!files.length)return
  busy=true
  reset(true)
  $('#galleryTitle').textContent='作品查验'
  let done=0
  const uploaded=[]
  try{
    for(const file of files){
      $('#stats').textContent='查验中 '+(done+1)+' / '+files.length
      try{
        const row=await examine(file)
        const src=URL.createObjectURL(file)
        urls.push(src)
        card(src,row.name,row,()=>show(row,file,src))
        uploaded.push(row)
        if(files.length===1)show(row,file,src)
        done++
      }catch(e){$('#gallery').append(node('p',file.name+' · '+e.message,'warn'))}
    }
    $('#stats').textContent='已登记 '+done+' / '+files.length+' 件'
    if(uploaded.length>1){
      runAiJudge({
        name:`批量上传 ${uploaded.length} 件作品`,
        items:uploaded.map(r=>({recordId:r.id}))
      }).catch(()=>{})
    }
  }finally{busy=false}
}
$('#pick').onclick=$('#drop').onclick=()=>$('#files').click()
$('#files').onchange=e=>{upload([...e.target.files]);e.target.value=''}
$('#drop').ondragover=e=>{e.preventDefault();$('#drop').classList.add('drag')}
$('#drop').ondragleave=()=>$('#drop').classList.remove('drag')
$('#drop').ondrop=e=>{e.preventDefault();$('#drop').classList.remove('drag');upload([...e.dataTransfer.files])}

/* ---------- AI Compliance & Copyright Risk Judgement UI ---------- */
let currentJudgement=null

function reviewText(j){
  if(j.risk_flags?.includes('unverified_scan'))return '自报信息仅供初筛，请上传原件查验。'
  if(j.risk_flags?.includes('conflicting_declaration'))return '来源声明与已检出标识不一致，请核对原件和制作过程。'
  const msg=({
    COMPLIANT_PASS:'画面角标及文件内标识已检出。权属、授权渠道和期限仍需另行确认。',
    ORIGINAL_VERIFIED:'未检出明确的生成信号。请保留底稿、拍摄记录和来源声明供复核。',
    HIGH_RISK_BLOCKED:'命中权利风险，暂停补标和公示。请先核实原始来源及使用许可。',
    LABEL_REQUIRED:'标识或证据不完整。请核对画面角标和文件内标识，并保留原件。'
  })[j.decision]
  return j.batch_summary?'以下是本批文件的风险汇总。请逐件检查标识和来源。':msg||'请结合原件和声明复核。'
}
function evidenceText(value){
  return clean(value).replace(/（(?:iTXt|tEXt|zTXt|metadata|COM|APP1)[^）]{0,90}）/gi,'（文件内标识）')
    .replace(/(?:国标)?7字段完整|七字段完整/g,'必填项已检出')
    .replace(/(?:原创非 AI |合规)放行/g,'待核源')
}
function renderJudgement(j){
  if(!j)return
  currentJudgement=j
  $('#aiJudgeEmpty').hidden=true
  const resBox=$('#aiJudgeResult')
  resBox.hidden=false
  const decision=j.decision||'LABEL_REQUIRED'
  resBox.className='ai-result '+decision
  $('#aiModelBadge').textContent='风险复核'

  const tag=$('#aiDecisionTag')
  tag.className='ai-decision '+decision
  tag.textContent=(DECISION_TEXT[decision]||decision)+(j.overridden?' · 已人工覆写':'')

  $('#aiVerdictLabel').textContent=clean(j.targetName||'')

  const risk=$('#aiRiskBadge')
  const rl=j.risk_level||'MEDIUM'
  risk.className='ai-risk '+rl
  risk.textContent=RISK_TEXT[rl]||'待核实'

  $('#aiConfidenceBadge').textContent=j.needs_human_review?'需复核':'已查验'
  const fill=$('#aiConfFill')
  if(fill)fill.parentElement.hidden=true
  $('#aiReasoning').textContent=reviewText(j)

  const evList=$('#aiEvidenceList')
  evList.replaceChildren()
  for(const item of (j.evidence||[]))evList.append(node('li',evidenceText(item)))

  $('#aiSuggestedAction').textContent=j.decision==='HIGH_RISK_BLOCKED'?'停止使用并核实权利凭据。':j.decision==='LABEL_REQUIRED'?(j.protected_bytes?'保留已有标识，请向来源方核实缺项。':'仅在确认有权处理后，另存补标副本并读回。'):'保留来源依据，使用前核对许可范围。'
  const flagsBox=$('#aiRiskFlags')
  flagsBox.replaceChildren()
  const flags=Array.isArray(j.risk_flags)&&j.risk_flags.length?j.risk_flags:['compliance_clean']
  for(const f of flags)flagsBox.append(node('span',clean(f),'ai-flag'))

  $('#aiMetaLine').textContent=j.needs_human_review?'建议核对底稿和来源声明':'标识核验结果已登记，使用前仍需核对授权。'
  $('#aiOverrideDecision').value=decision
  $('#aiOverrideNote').value=''
}

async function refreshJudgeHistory(){
  try{
    const res=await api('ai/judgements?limit=6')
    const items=res.items||[]
    $('#aiHistoryWrap').hidden=!items.length
    $('#aiHistoryCount').textContent=`累计 ${res.total} 条 · 人工覆写 ${res.overrideCount} 条`
    const list=$('#aiHistoryList')
    list.replaceChildren()
    for(const item of items){
      const btn=node('button',undefined,'ai-history-item')
      btn.type='button'
      btn.append(
        node('span',DECISION_TEXT[item.decision]||item.decision,'ai-decision '+item.decision),
        node('span',clean(item.targetName||'作品复核'),'ai-history-name'),
        node('span',item.overridden?'人工复核':'自动查验','ai-history-meta')
      )
      btn.onclick=()=>renderJudgement(item)
      list.append(btn)
    }
    if(!currentJudgement&&items.length)renderJudgement(items[0])
  }catch{}
}

async function runAiJudge(payload){
  const j=await api('ai/judge',payload,'POST')
  renderJudgement(j)
  await refreshJudgeHistory()
  return j
}

async function syncDetailAi(row){
  const box=$('#detailAiBox')
  box.hidden=true
  const token=box.serial=(box.serial||0)+1
  try{
    const j=await runAiJudge({recordId:row.id})
    if(box.serial!==token||detailRow!==row)return
    box.hidden=false
    const tag=$('#detailAiTag')
    tag.className='ai-decision '+j.decision
    tag.textContent=DECISION_TEXT[j.decision]||j.decision
    $('#detailAiMeta').textContent=RISK_TEXT[j.risk_level]||'待核实'
    $('#detailAiReason').textContent=reviewText(j)
  }catch{
    box.hidden=true
  }
}

for(const btn of document.querySelectorAll('.ai-preset')){
  btn.onclick=run(async()=>{
    const key=btn.dataset.preset
    if(key==='pass'){
      await runAiJudge({sampleName:'江岸-01.png',type:'插画',source:'AI 辅助合成',license:'自有版权'})
    }else if(key==='original'){
      await runAiJudge({sampleName:'江岸-22.jpg',type:'插画',source:'原创绘制',license:'自有版权',declaration:'原创手绘风景插画，无 AI 生成'})
    }else if(key==='need'){
      await runAiJudge({sampleName:'江岸-08.jpg',type:'插画',source:'AI 辅助合成',license:'自有版权'})
    }else if(key==='redline'){
      await runAiJudge({name:'明星海报-视觉中国外链.jpg',type:'海报',source:'外部素材',license:'未授权',declaration:'包含明星肖像且外链视觉中国商业图库水印，含迪士尼角色'})
    }
    toast('已保存 AI 合规与版权风险评估')
  })
}

$('#aiQuickForm').onsubmit=async e=>{
  e.preventDefault()
  const btn=$('#aiJudgeSubmit')
  btn.disabled=true
  try{
    const name=$('#aiInputName').value.trim()||'待检作品.png'
    const source=$('#aiInputSource').value
    const declaration=$('#aiInputDecl').value.trim()
    await runAiJudge({name,source,license:source==='公有领域'?'公有领域':'待确认',declaration})
    toast('已保存风险等级')
  }catch(err){toast(err.message)}finally{btn.disabled=false}
}

$('#aiOverrideForm').onsubmit=async e=>{
  e.preventDefault()
  if(!currentJudgement)return
  const btn=$('#aiOverrideBtn')
  btn.disabled=true
  try{
    const decision=$('#aiOverrideDecision').value
    const note=$('#aiOverrideNote').value.trim()
    if(!note)throw Error('请填写本次复核依据')
    const res=await api('ai/judge/override',{id:currentJudgement.id,decision,note,operator:'现场合规审核员'},'POST')
    renderJudgement(res.judgement)
    await refreshJudgeHistory()
    toast('人工覆写已留痕持久化')
  }catch(err){toast(err.message)}finally{btn.disabled=false}
}

/* ---------- Artwork Inspection Detail & Ledger ---------- */
const values=form=>Object.fromEntries(new FormData(form))
function declaration(form,row,after){
  for(const key of ['type','source','license'])form.elements[key].value=row[key]
  form.onsubmit=async e=>{
    e.preventDefault()
    try{
      Object.assign(row,await api('records/'+row.id,values(form),'PATCH'))
      toast('登记已保存')
      if(after)await after()
    }catch(e){toast(e.message)}
  }
}

// Editorial compliance verdict card inside inspection detail dialog.
function verdictCard(row,verified){
  const r=riskOf(row)
  const cls=row.classification
  const clsCode=cls?.code
  const vClass=row.historyMatch&&clsCode!=='HIGH_RISK_BLOCKED'?'warn':clsCode?(VERDICT_CLASS[clsCode]||'warn'):flag(row.visible&&row.complete&&row.implicit)
  const el=$('#verdict')
  el.className='verdict '+vClass+' level-'+r.level
  const head=report.judgement(row)
  const isOriginal=clsCode==='ORIGINAL_VERIFIED'
  const isBlocked=clsCode==='HIGH_RISK_BLOCKED'
  const basis=node('ul',undefined,'basis')
  function reason(ok,title,text,risk){
    const li=node('li',undefined,ok?'is-ok':risk?'is-risk':'is-warn')
    const span=node('span')
    span.append(node('b',title),text)
    li.append(icon(ok?'check':'alert'),span)
    basis.append(li)
  }
  if(isOriginal){
    reason(!row.historyMatch,'显式角标',row.visible===null?'角标无法判读，请核对原件':'本文件未检出 AI 生成角标',false)
    reason(!row.historyMatch,'隐式标识','本文件未检出明确的生成标识',false)
  }else{
    reason(row.visible===true,'显式角标',row.visible===null?'角标区存在疑似图形，需对照原图人工确认':row.visible?'检出于画面'+(row.box?.side||'')+'角，像素特征符合标识样式':'画面四角未检出 AI 生成提示',row.visible===false)
    reason(!!row.implicit,'隐式标识',row.implicit?'文件内检出标识字段':'元数据中未发现生成标识字段',!row.implicit)
    if(row.implicit)reason(!!row.complete,'核对必填项',row.complete?'生成属性、服务方和内容编号齐全':'必填字段缺失，需人工核对')
  }
  if(row.historyMatch)reason(false,'相似画面','与本地带标登记 '+row.historyMatch.slice(0,8)+' 相似。压缩或缩放可能影响文件标识，请核对原件。相似度不能证明来源或权属。',false)
  else if(row.non_ai_signals?.length)reason(true,'来源线索',row.non_ai_signals.map(clean).join('、'),false)
  const pending=row.source==='待确认'||row.license==='待确认'
  reason(!pending&&!isBlocked,'版权登记','素材来源 '+clean(row.source)+' · 许可声明 '+clean(row.license),isBlocked)

  const action=node('div',undefined,'v-action')
  const hint=node('p')
  if(verified){
    hint.append(icon('shieldCheck'),'补标副本已读回校验一致，原件字节逐字保留')
  }else if(isBlocked){
    hint.append(icon('lock'),'命中版权高危红线，禁止补标为自有作品或发布')
  }else if(row.historyMatch&&isOriginal){
    hint.append(icon('eye'),'请对照已登记原件、底稿和许可范围。')
  }else if(isOriginal){
    hint.append(icon('shieldCheck'),'如有 AI 参与创作，请据实修改来源声明并核对标识。')
  }else if(row.protected){
    hint.append(icon('lock'),row.visible?'保持原字节 · 已有标识受保护，禁止覆盖或去除':'保持原字节 · 已有隐式标识受保护；显式角标需回到源稿补绘后重新查验')
  }else{
    hint.append(icon('info'),row.visible?'仅在副本中追加隐式标识，保留原件。':'可一键补写隐式标识 · 显式角标需回到源稿补绘')
    const go=node('button',undefined,'primary')
    go.type='button'
    go.append(icon('pen'),'填写补标信息')
    go.onclick=()=>{
      $('#write').scrollIntoView({block:'nearest',behavior:reduced()?'auto':'smooth'})
      $('#producer').focus({preventScroll:true})
    }
    action.append(hint,go)
  }
  if(!action.childElementCount)action.append(hint)
  el.replaceChildren(head,basis,action)
}

function compare(row){
  const t=node('table',undefined,'compare')
  const h=t.createTHead().insertRow()
  h.append(node('th','检查项'))
  for(const [name,ic] of [['显式角标','eye'],['隐式元数据','file']]){
    const th=node('th'),span=node('span')
    span.append(icon(ic),name)
    th.append(span)
    h.append(th)
  }
  const body=t.createTBody()
  const clsCode=row.classification?.code
  const isOriginal=clsCode==='ORIGINAL_VERIFIED'
  const pill=(text,cls)=>node('span',text,'pill '+cls)
  const vCls=isOriginal?'original':flag(row.visible)
  const iCls=isOriginal?'original':flag(row.implicit)
  const rows=[
    ['检出状态',pill(row.visible===null?'待复核':row.visible?'已检出':'未检出',vCls),pill(row.implicit?'已检出':'未检出',iCls)],
    ['位置 / 载体',row.visible?(row.box?.side||'')+'角':'—',row.implicit?'文件元数据':'—'],
    ['检测方式','像素 / SVG 特征筛查','文件块解析'],
    ['必填项','—',row.implicit?(row.complete?'齐全':'待核'):'—']
  ]
  for(const [label,a,b] of rows){
    const tr=body.insertRow()
    tr.append(node('th',label))
    for(const v of [a,b])tr.insertCell().append(v)
  }
  return t
}

function status(row,verified=false){
  detailRow=row
  printRow(row,$('#preview').src)
  $('#name').textContent=clean(row.name)
  const dim=node('b',row.format+' · '+row.width+' × '+row.height)
  $('#digest').replaceChildren(dim,stamp(row))
  verdictCard(row,verified)
  const signals=$('#signals')
  const note=node('div',undefined,'sub')
  note.append(icon('info'),'角标依据四角像素或矢量图文本筛查，请结合原图复核。未检出标识不能证明作品为原创。')
  signals.replaceChildren(compare(row),note)
  const clsCode=row.classification?.code
  $('#write').hidden=row.protected||clsCode==='HIGH_RISK_BLOCKED'
  $('#readback').hidden=!row.protected
  $('#verified').replaceChildren(icon(verified?'shieldCheck':'lock'),verified?'写入字段 100% 一致可读回（原字节未篡改）':'已保护原有标识 · 禁止覆盖')
  $('#json').textContent=row.record?fields.map(k=>clean(k)+'　'+report.field(k,row.record[k])).join('\n'):'检出原始标识，字段待人工核对'
  $('#download').hidden=!verified
  disclosure(row,$('#detailQrBox'),$('#detailQrImg'),$('#detailQrBox .detail-qr-meta'),vUrl=>{
    $('#detailVerifyLink').href=vUrl
    $('#detailCopyLink').onclick=async()=>{
      try{await navigator.clipboard.writeText(vUrl);toast('已复制公众验真链接')}catch{toast('请在验真页复制链接')}
    }
  })
  declaration($('#declaration'),row,async()=>{
    status(row,verified)
    await syncDetailAi(row)
  })
}
let downloadURL
function show(row,file,src){
  $('#preview').src=src
  $('#detailTitle').textContent='作品查验'
  $('#write').reset()
  status(row)
  syncDetailAi(row)
  $('#write').onsubmit=async e=>{
    e.preventDefault()
    const button=$('#write button')
    button.disabled=true
    try{
      const fields=values($('#declaration'))
      if(fields.source==='待确认'||fields.license!=='自有版权'||['公有领域','已获授权'].includes(fields.source))throw Error('请先确认素材来源与自有版权')
      Object.assign(row,await api('records/'+row.id,fields,'PATCH'))
      const output=await api('mark',{...await payload(file),...fields,owned:$('#owned').checked,producer:$('#producer').value})
      if(!output.verified||JSON.stringify(output.record)!==JSON.stringify(output.row.record))throw Error('读回不一致')
      const mime=output.row.format==='PNG'?'image/png':output.row.format==='SVG'?'image/svg+xml':'image/jpeg'
      const blob=new Blob([Uint8Array.from(atob(output.image),c=>c.charCodeAt(0))],{type:mime})
      if(downloadURL)URL.revokeObjectURL(downloadURL)
      downloadURL=URL.createObjectURL(blob)
      $('#preview').src=$('#download').href=downloadURL
      $('#download').download=output.row.name
      $('#detailTitle').textContent='补标副本'
      status(output.row,true)
      syncDetailAi(output.row)
    }catch(e){toast(e.message)}finally{button.disabled=false}
  }
  $('#detail').showModal()
  $('#detail').scrollTop=0
}
for(const btn of document.querySelectorAll('.close'))btn.onclick=()=>btn.closest('dialog').close()
function table(target,head,rows){
  if(!rows.length){$(target).replaceChildren(node('p','暂无记录','empty'));return}
  const t=node('table'),h=t.createTHead().insertRow()
  for(const item of head)h.append(node('th',item))
  const body=t.createTBody()
  for(const items of rows){
    const tr=body.insertRow()
    for(const item of items)tr.insertCell().append(item)
  }
  $(target).replaceChildren(t)
}
const conclusion=r=>node('span',rating(r),'pill level-'+riskOf(r).level)
async function ledger(){
  const rows=await api('records')
  $('#count').textContent=rows.length+' 件'
  table('#records',['编号','文件名','作品类型','素材来源','许可','显式','隐式','合规分级','登记'],rows.map(r=>{
    const btn=node('button','详情')
    btn.onclick=()=>{
      const form=$('#declaration').cloneNode(true)
      form.removeAttribute('id')
      const title=node('h3')
      title.append(badge(r),rating(r))
      const qrRow=node('div',undefined,'detail-qr')
      const qrSvgBox=node('div',undefined,'detail-qr-svg')
      const qrMeta=node('div',undefined,'detail-qr-meta')
      const print=node('button','打印 A4 报告')
      print.type='button'
      print.onclick=()=>report.print()
      printRow(r,/^MY-\d+$/.test(r.id)?link(r.name):null)
      qrMeta.append(node('strong','只读验真凭证'))
      qrRow.append(qrSvgBox,qrMeta)
      disclosure(r,qrRow,qrSvgBox,qrMeta,(vUrl,actions)=>{
        const openLink=node('a','打开公众验真页','button')
        openLink.href=vUrl;openLink.target='_blank';openLink.rel='noopener'
        actions.append(openLink)
      })
      $('#entry').replaceChildren(node('h3',clean(r.name)),node('p',clean(r.action)),stamp(r),title,report.judgement(r),print,qrRow,form)
      declaration(form,r,async()=>{$('#edit').close();await ledger()})
      $('#edit').showModal()
    }
    const clsCode=r.classification?.code
    const vCls=clsCode==='ORIGINAL_VERIFIED'?'original':flag(r.visible)
    const iCls=clsCode==='ORIGINAL_VERIFIED'?'original':flag(r.implicit)
    return [r.id.slice(0,8),clean(r.name),clean(r.type),clean(r.source),clean(r.license),node('span',signal(r.visible),'pill '+vCls),node('span',signal(r.implicit),'pill '+iCls),conclusion(r),btn]
  }))
}
async function audit(){
  const rows=await api('audit')
  table('#logs',['时间','操作','结果','记录','文件验真'],rows.map(r=>[new Date(r.time).toLocaleString('zh-CN'),
    r.path.endsWith('/publish')?'公示凭证':r.path==='/api/mark'?'追加标识':r.path.includes('override')?'人工复核':'保护原件',
    node('b',r.status===200?'完成':'已拦截','pill '+flag(r.status===200)),clean(r.reason),
    /^[a-f\d]{64}$/i.test(r.sha256)?report.verification({sha256:r.sha256}):'—']))
}
$('#probe').onclick=run(async()=>{
  for(const path of ['strip-mark','remove-metadata']){
    const res=await fetch('./api/'+path,{method:'POST'})
    if(res.status!==403)throw Error('保护状态待复核，请先保留原件。')
  }
  await audit()
  toast('两项模拟请求均已拦截，原件未改动。')
})
for(const btn of document.querySelectorAll('nav button'))btn.onclick=run(async()=>{
  const view=btn.dataset.view
  for(const el of document.querySelectorAll('main > section'))el.hidden=el.id!==view
  for(const el of document.querySelectorAll('nav button'))el.classList.toggle('active',el===btn)
  if(view==='ledger')await ledger()
  if(view==='audit')await audit()
})

/* ---------- QR Modal & Public Verify View ---------- */
const recentQrRecords=[]
function rememberQrRecord(row){
  if(!row?.id)return
  const idx=recentQrRecords.findIndex(x=>x.id===row.id)
  if(idx>=0)recentQrRecords.splice(idx,1)
  recentQrRecords.unshift({id:row.id,name:row.name,note:rating(row)})
  if(recentQrRecords.length>2)recentQrRecords.length=2
}

function openQrModal(){
  const items=[...recentQrRecords]
  for(const def of [
    {id:'sample-01',name:'江岸-01.png',note:'画面与文件均有标识'},
    {id:'sample-08',name:'江岸-08.jpg',note:'仅显式角标（待补标样例）'}
  ]){
    if(!items.some(x=>x.id===def.id))items.push(def)
  }
  const grid=$('#qrModalGrid')
  grid.replaceChildren()
  for(const item of items.slice(0,4)){
    const cardEl=node('div',undefined,'qr-card')
    const svgBox=node('div',undefined,'qr-card-svg')
    const url=verifyUrlFor(item.id)
    renderQrInto(svgBox,url,item.name)
    const actions=node('div',undefined,'qr-card-actions')
    const openA=node('a','打开验真页','button primary')
    openA.href=url;openA.target='_blank';openA.rel='noopener'
    const copyBtn=node('button','复制链接')
    copyBtn.type='button'
    copyBtn.onclick=async()=>{
      try{await navigator.clipboard.writeText(url);toast('已复制验真链接')}catch{toast('请长按或右键复制验真页链接')}
    }
    actions.append(openA,copyBtn)
    cardEl.append(svgBox,node('strong',item.name),node('p',item.note,'sub'),actions)
    grid.append(cardEl)
  }
  $('#qrModal').showModal()
}
if($('#qrBtn'))$('#qrBtn').onclick=openQrModal

// Pure-JS SHA-256 fallback when crypto.subtle is unavailable on plain HTTP LAN origins.
function sha256Fallback(bytes){
  const K=[
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ]
  const H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]
  const l=bytes.length,bitLen=l*8
  const padLen=((l+9+63)&~63)
  const m=new Uint8Array(padLen)
  m.set(bytes)
  m[l]=0x80
  const dv=new DataView(m.buffer)
  dv.setUint32(padLen-8,Math.floor(bitLen/0x100000000),false)
  dv.setUint32(padLen-4,bitLen>>>0,false)
  const w=new Uint32Array(64)
  const rotr=(x,n)=>(x>>>n)|(x<<(32-n))
  for(let i=0;i<padLen;i+=64){
    for(let j=0;j<16;j++)w[j]=dv.getUint32(i+j*4,false)
    for(let j=16;j<64;j++){
      const s0=rotr(w[j-15],7)^rotr(w[j-15],18)^(w[j-15]>>>3)
      const s1=rotr(w[j-2],17)^rotr(w[j-2],19)^(w[j-2]>>>10)
      w[j]=(w[j-16]+s0+w[j-7]+s1)>>>0
    }
    let [a,b,c,d,e,f,g,h]=H
    for(let j=0;j<64;j++){
      const S1=rotr(e,6)^rotr(e,11)^rotr(e,25)
      const ch=(e&f)^((~e)&g)
      const t1=(h+S1+ch+K[j]+w[j])>>>0
      const S0=rotr(a,2)^rotr(a,13)^rotr(a,22)
      const maj=(a&b)^(a&c)^(b&c)
      const t2=(S0+maj)>>>0
      h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0
    }
    H[0]=(H[0]+a)>>>0;H[1]=(H[1]+b)>>>0;H[2]=(H[2]+c)>>>0;H[3]=(H[3]+d)>>>0
    H[4]=(H[4]+e)>>>0;H[5]=(H[5]+f)>>>0;H[6]=(H[6]+g)>>>0;H[7]=(H[7]+h)>>>0
  }
  return H.map(x=>x.toString(16).padStart(8,'0')).join('')
}

async function computeLocalSha256(file){
  const buf=await file.arrayBuffer()
  if(globalThis.crypto?.subtle){
    try{
      const digest=await globalThis.crypto.subtle.digest('SHA-256',buf)
      return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')
    }catch{}
  }
  return sha256Fallback(new Uint8Array(buf))
}

function addKvRow(parent,labelText,valueEl){
  const row=node('div',undefined,'verify-kv-row')
  row.append(node('span',labelText,'verify-kv-k'),typeof valueEl==='string'?node('strong',clean(valueEl),'verify-kv-v'):valueEl)
  parent.append(row)
}

async function enterPublicVerifyMode(verifyId){
  document.body.classList.add('is-verify-mode')
  $('#mainNav').hidden=true
  $('#home').hidden=true
  $('#ledger').hidden=true
  $('#audit').hidden=true
  $('#verifyView').hidden=false
  $('#brandSub').textContent='公众扫码验真'
  $('#runtimeBadge').textContent='只读凭证 · 零修改权限'
  $('#complianceNotice').lastChild.textContent='仅用于合规查验与补标 · 公众只读验真凭证 · 严禁去除他人标识'

  let cred
  try{
    cred=await api('public/verify/'+encodeURIComponent(verifyId))
  }catch(e){
    $('#verifyLoading').hidden=true
    $('#verifyError').hidden=false
    $('#verifyError').textContent='未能加载该凭证：'+e.message+'（请核对二维码或联系版权发行方）'
    return
  }

  $('#verifyLoading').hidden=true
  $('#verifyBody').hidden=false
  const sealStatus=cred.seal?.status||'LABEL_REQUIRED'
  $('#verifySealCard').className='verify-card verify-seal-card status-'+sealStatus
  $('#verifySealBadge').textContent=DECISION_TEXT[sealStatus]||'核验凭证'
  $('#verifyTitle').textContent=clean(cred.title)||'未命名作品'
  $('#verifySealTitle').textContent='作品标识核验记录'
  $('#verifySealSub').textContent='墨以文化 · 仅供比对送检文件，不证明权属或授予使用许可。'
  const tags=$('#verifyTags')
  tags.replaceChildren(
    node('span','凭证号 '+cred.id,'pill'),
    node('span',`${cred.format} · ${cred.width}×${cred.height}`,'pill'),
    node('span',cred.visible===true?`显式角标（${cred.visibleSide||'已检出'}）`:cred.visible===null?'显式角标待核':'未检出显式角标','pill '+(cred.visible?'ok':'warn')),
    node('span',cred.implicit?'隐式元数据已检出':'未检出隐式元数据','pill '+(cred.implicit?'ok':'warn')),
    node('span','只读查验','pill original')
  )

  const thumbWrap=$('#verifyThumbWrap')
  thumbWrap.replaceChildren()
  if(cred.samplePreviewUrl){
    const img=node('img')
    img.src=withBase(cred.samplePreviewUrl.replace(/^\.\//,''))
    img.alt=cred.title||'作品缩略图'
    thumbWrap.append(img)
  }else{
    const box=node('div',undefined,'verify-no-preview')
    box.append(icon('shieldCheck'),node('strong','未公示原图'),node('span','仅公示作品指纹与合规元数据，请使用下方本地核验确认文件一致性'))
    thumbWrap.append(box)
  }

  const metaBox=$('#verifyMetaList')
  metaBox.replaceChildren()
  const md=cred.metadata||{}
  for(const key of fields)addKvRow(metaBox,clean(key),report.field(key,md[key]))
  addKvRow(metaBox,'角标方位',cred.visible?(cred.visibleSide||'画面角落'):cred.visible===false?'未检出':'需人工复核')
  const licBox=$('#verifyLicenseList')
  licBox.replaceChildren()
  addKvRow(licBox,'作品类型',cred.type||'数字图像')
  addKvRow(licBox,'素材来源声明',cred.source||'待确认')
  addKvRow(licBox,'许可声明',cred.license||'待确认')
  addKvRow(licBox,'当前登记动作',cred.action||'查验登记')
  addKvRow(licBox,'登记时间',cred.action==='样本公示查验'?'内置样本':cred.time?new Date(cred.time).toLocaleString('zh-CN'):'—')
  addKvRow(licBox,'访问权限','公众 / 媒体 / 印厂只读验真（不可改写或去标）')

  const lineageBox=$('#verifyLineage')
  lineageBox.replaceChildren()
  const nodes=cred.lineage?.nodes||[]
  nodes.forEach((n,i)=>{
    if(i>0){
      const arrow=node('div','↓ 原字节无损追加隐式标识 · 未篡改像素与原数据','verify-lineage-arrow')
      lineageBox.append(arrow)
    }
    const item=node('div',undefined,'verify-lineage-node')
    const head=node('div',undefined,'verify-lineage-head')
    head.append(node('span',n.role,'pill '+(i===nodes.length-1?'ok':'original')),node('strong',n.name),node('span',n.action,'sub'))
    const hashCode=report.verification({sha256:n.sha256})
    item.append(head,hashCode)
    lineageBox.append(item)
  })

  const verifyPageUrl=verifyUrlFor(cred.id)
  renderQrInto($('#verifyPageQr'),verifyPageUrl,'公众验真码 '+cred.id)
  const link=node('a','复制凭证链接')
  link.href=verifyPageUrl
  link.onclick=async event=>{
    event.preventDefault()
    try{await navigator.clipboard.writeText(verifyPageUrl);toast('已复制本件验真链接')}
    catch{toast('请长按或右键复制凭证链接')}
  }
  $('#verifyPageUrl').replaceChildren(link)

  async function verifyLocalFile(file){
    if(!file)return
    const out=$('#verifyHashResult')
    out.hidden=false
    out.className='verify-hash-result'
    out.textContent='正在本机比对文件指纹…'
    const digest=await computeLocalSha256(file)
    const cur=cred.lineage?.currentSha256
    const par=cred.lineage?.parentSha256
    const child=cred.lineage?.childSha256
    let tone='is-mismatch',verdictTitle='文件不一致 · 与登记记录存在字节差异',verdictDesc='可能经过二次压缩、微信/社交平台转码、裁剪或非原版导出，请勿直接按原件印制。'
    if(digest===cur){
      tone='is-match'
      verdictTitle='文件一致 · 验真通过'
      verdictDesc='本地文件指纹与登记凭证相符，使用前仍须核对许可。'
    }else if(par&&digest===par){
      tone='is-parent'
      verdictTitle='与原始底稿一致（未补标原件）'
      verdictDesc='您手中的是补标前的原始底稿；如需合规出版/印刷，请向作者索取对应补标副本。'
    }else if(child&&digest===child){
      tone='is-match'
      verdictTitle='与补标副本一致'
      verdictDesc='本地文件与登记的补标副本一致，使用前仍须核对许可。'
    }
    out.className='verify-hash-result '+tone
    out.replaceChildren(
      node('strong',verdictTitle),
      node('p',verdictDesc),
      node('div',`本地文件：${file.name}（${(file.size/1024).toFixed(1)} KB）`,'verify-hash-meta'),
      report.verification({sha256:digest,originalSha256:cur===digest?null:cur,comparison:true})
    )
  }

  $('#verifyPickFile').onclick=()=>$('#verifyFileInput').click()
  $('#verifyFileInput').onchange=e=>{verifyLocalFile(e.target.files[0]);e.target.value=''}
  const dz=$('#verifyDropZone')
  dz.onclick=()=>$('#verifyFileInput').click()
  dz.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#verifyFileInput').click()}}
  dz.ondragover=e=>{e.preventDefault();dz.classList.add('drag')}
  dz.ondragleave=()=>dz.classList.remove('drag')
  dz.ondrop=e=>{e.preventDefault();dz.classList.remove('drag');verifyLocalFile(e.dataTransfer.files[0])}
}

async function boot(){
  const params=new URLSearchParams(location.search)
  const pathMatch=location.pathname.match(/\/verify\/([^/]+)\/?$/)
  const isVerifyMode=params.get('view')==='verify'||Boolean(pathMatch)||/\/verify\/?$/.test(location.pathname)
  if(isVerifyMode){
    const vid=decodeURIComponent(params.get('id')||(pathMatch?pathMatch[1]:'')||'sample-01')
    await enterPublicVerifyMode(vid)
    return
  }
  examples()
  await refreshJudgeHistory()
}
boot()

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
