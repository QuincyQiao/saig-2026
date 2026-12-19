import {key as uniqueKey,cleanText,printable,dateLabel,priceImport,quotePaper,staffSession} from './workbench.mjs'
import {startAssistant} from "./agent-simple.js"
import {audit, repair, createReference, moneyFields, categories, detectedDemo, editable, immutable, modes, simulate, snapshot} from './lib/audit.mjs'
import {toCents,yuan} from './lib/calc.mjs'
import {toCSV,fromCSV} from './lib/csv.mjs'
import {mergeMaterials} from './lib/assistant.mjs'
const $=id=>document.getElementById(id)
const _params=new URLSearchParams(location.search)
const _quotePathMatch=/\/quote\/([A-Za-z0-9_-]{3,48})\/?$/.exec(location.pathname)
const _viewMode=_quotePathMatch||_params.get('view')==='quote'?'quote':(_params.get('view')==='split'?'split':'staff')
const _quoteIdParam=_quotePathMatch?.[1]||_params.get('id')||''
const _isEmbed=_params.has('embed')
document.documentElement.dataset.view=_viewMode
if(_isEmbed) document.documentElement.dataset.embed='1'

const paths={
 shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z M8 12l3 3 5-6',
 download:'M4 16v4h16v-4 M12 3v12m-5-5 5 5 5-5',
 upload:'M4 16v4h16v-4 M12 15V3m-5 5 5-5 5 5',
 down:'m6 9 6 6 6-6', print:'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6zM17 11h1',
 reset:'M3 4v6h6 M4 9a9 9 0 1 1 0 7', flask:'M9 3h6M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8',
 scan:'M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5m4-4 3 3 7-7',
 list:'M4 3h16v18H4zM8 8h8M8 12h8M8 16h5',
 book:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
 plus:'M12 4v16M4 12h16',close:'M5 5l14 14M5 19 19 5',
 wand:'m3 18 12-12 3 3L6 21zM11 10l3 3M6 2v6M3 5h6M19 14v6m-3-3h6M19 2v3m-1.5-1.5h3',
 copy:'M9 9h12v12H9zM15 6V3H3v12h3',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
 check:'M4 12l5 5L20 6',alert:'M12 5v9m0 4v1',
 missing:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 calculation:'M4 3h16v18H4zM8 7h8M8 12h1m3 0h1m3 0h.1M8 16h1m3 0h1m3 0h.1',
 price:'M3 3h10l9 9-10 10-9-9zM8 8h.5',settlement:'M4 4h16v16H4zM8 8l4 4 4-4m-8 5h8m-4-1v5',
 extra:'M3 3h18v18H3zM7 12h10M12 7v10',
 inbox:'M3 13h5l1.5 3h5L16 13h5M5 5h14l2 8v6H3v-6Z',
 undo:'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
 chevron:'m9 6 6 6-6 6',
 budget:'M3 17l6-6 4 4 8-8M15 7h6v6',
 source:'M12 3v3M12 18v3M3 12h3M18 12h3M7 7h10v10H7zM10 10h4v4h-4z'
}
const svg=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
const icon=k=>'<i>'+svg(k)+'</i>'
const gripSvg='<svg viewBox="0 0 12 18" fill="currentColor" aria-hidden="true">'+[3,9,15].map(y=>'<circle cx="3.5" cy="'+y+'" r="1.25"/><circle cx="8.5" cy="'+y+'" r="1.25"/>').join('')+'</svg>'
const groupDigits=text=>String(text).replace(/\B(?=(\d{3})+\.)/g,',')
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
let timer, _cachedMeta=null
function toast(message) {
  clearTimeout(timer)
  $('toast').textContent=cleanText(message)
  $('toast').hidden=false
  timer=setTimeout(()=>$('toast').hidden=true,2600)
}
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=svg(i.dataset.icon))

async function loadMetaInfo() {
  if(_cachedMeta) return _cachedMeta
  try {
    const prefix=_quotePathMatch?'../':''
    const r=await fetch(prefix+'api/meta')
    if(r.ok) _cachedMeta=await r.json()
  } catch {}
  return _cachedMeta
}

function buildLanShareUrl(pathAndQuery) {
  const basePath=location.pathname.replace(/\/(?:index\.html|split(?:\.html)?|quote\/[A-Za-z0-9_-]+)?\/?$/,'/')
  let origin=location.origin
  if(/^(localhost|127\.0\.0\.1)$/i.test(location.hostname)&&_cachedMeta?.lanIp) {
    const portPart=location.port||String(_cachedMeta.port||8827)
    origin=`${location.protocol}//${_cachedMeta.lanIp}:${portPart}`
  }
  return `${origin}${basePath}${pathAndQuery.replace(/^\/+/,'')}`
}

async function openQrDialog(preferredQuoteId='') {
  await loadMetaInfo()
  const qid=preferredQuoteId
  if(!qid)return toast('请先核对当前版本并生成客户报价单')
  const clientUrl=buildLanShareUrl(qid?`quote/${encodeURIComponent(qid)}`:'?view=quote')
  const renderCard=(title,url,hint)=>{
    const qr=typeof window.SAIG_QR_SVG==='function'
      ?window.SAIG_QR_SVG(url,{border:2,label:title})
      :'<p>请直接访问下方链接</p>'
    return `<div class="saig-qr-card"><strong>${esc(title)}</strong><div>${qr}</div><code>${esc(url)}</code><p class="qr-card-hint">${esc(hint)}</p></div>`
  }
  try{$('qrBody').innerHTML=renderCard('请甲方代表扫码',clientUrl,'核对本版规格、价税和大写后，由本人签认。')}
  catch{$('qrBody').innerHTML='<p>请复制以下客户专用链接</p><code>'+esc(clientUrl)+'</code>'}
  if(!$('qrDialog').open) $('qrDialog').showModal()
}

if($('qrClose')) $('qrClose').onclick=()=>$('qrDialog').close()
if($('qrDialog')) $('qrDialog').onclick=e=>{if(e.target.id==='qrDialog') $('qrDialog').close()}

if(_viewMode==='quote') {
  const {renderClientQuoteView}=await import('./client-quote.mjs')
  await renderClientQuoteView({quoteId:_quoteIdParam,container:$('clientQuoteView'),toast})
} else if(_viewMode==='split') {
  const {renderInlineSplitView}=await import('./client-quote.mjs')
  await renderInlineSplitView({container:$('splitView'),openQr:id=>openQrDialog(id)})
} else {
  if(await staffSession($)){
    // 先读入草稿和版本号，避免把加载期间的首次编辑当成初始值。
    const editors=document.querySelectorAll('body > header, body > main')
    for(const area of editors){area.inert=true;area.setAttribute('aria-busy','true')}
    try{await initStaffApp()}
    finally{for(const area of editors){area.inert=false;area.removeAttribute('aria-busy')}}
  }
}

async function initStaffApp() {
document.querySelector('.wave').innerHTML=Array.from({length:26},(_,i)=>'<path fill="none" stroke="#234B6E" d="M0 '+(160+i*3)+' Q120 '+(170-i*6)+' 240 '+(124+i*2)+' T480 '+(10+i*5)+'"/>').join('')
const original=immutable(await (await fetch('api/baseline')).json())
let base=original, q=editable(base), demo=false, last, revision=null
const history=[]
const catalog=original.prices
const opt=(v,name,current)=>'<option value="'+esc(v)+'" '+(v===current?'selected':'')+'>'+esc(name)+'</option>'
let priceList
let updatePublishControls=()=>{},onChanged=()=>{},privateOnly=false,strict=false
let jobKey=uniqueKey(),publishKey=uniqueKey(),publishedId='',signature='',renderId=0,saveTimer,reviewTimer
let enabled=false,dirty=false,conflict=false,saving=null,revisionCount=0
const view=()=>({base,q,last,privateOnly})
const label=()=>$('project').textContent.trim()
const reference=()=>base===original?null:{quote:base.quote,prices:base.prices}
const inputSnapshot=()=>({quote:structuredClone(q),reference:reference(),projectTitle:label(),budget:parseBudgetValue()})
function refreshLabel(){
  $('projectMark').textContent=privateOnly?'仅本机核对':base===original?'示例基准':'项目基准'
  $('noticeText').textContent=privateOnly?'文件留在此浏览器 · 禁止对外发送':base===original?'示例数据 · 历史报价仅本机核对':'自定价表 · 历史报价仅本机核对'
  $('noticeText').title=$('noticeText').textContent
  $('draft').hidden=privateOnly||!options.draft
  $('qReview').disabled=strict
  $('qReview').setAttribute('aria-pressed',String(strict))
  $('qReview').classList.toggle('is-strict',strict)
  $('qReview').lastChild.textContent=strict?'人工审批已开启':'需人工审批'
  $('judgeBudget').placeholder=base.quote?.totalCents?money(base.quote.totalCents):'选填'
}

function money(value) {
  return Number.isSafeInteger(value)&&value>=0?yuan(value):String(value??'')
}
function amount(text) {
  try {return toCents(text)} catch {return text}
}
async function api(path,data) {
  const res=await fetch('api/'+path,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
  const result=await res.json()
  if(!res.ok) throw Error(result.error)
  return result
}
function remember() {
  if(history.length>=20) history.shift()
  history.push({q:structuredClone(q),base,demo,projectTitle:label(),privateOnly})
  $('undo').disabled=false
}
function load(quote,message='',isDemo=false,reference=base,save=true,projectTitle='',local=privateOnly) {
  if(save) remember()
  const existing=label()
  $('project').textContent=projectTitle||(reference===base?existing:reference===original?original.event:'自定清单')
  const changed=privateOnly!==local
  privateOnly=local
  if(changed)window.dispatchEvent(new Event('quote:privacy'))
  base=reference
  q=quote
  demo=isDemo
  refreshLabel()
  $('rate').value=String(q.taxRate)
  if(!$('rate').value) $('rate').value='custom'
  $('custom').hidden=$('rate').value!=='custom'
  $('percent').value=q.taxRate??''
  table()
  if(message) toast(message)
}
$('undo').onclick=()=>{
  const old=history.pop()
  if(old) load(old.q,'已撤销',old.demo,old.base,false,old.projectTitle,old.privateOnly)
  $('undo').disabled=!history.length
}
function table() {
  priceList=Object.fromEntries([...catalog,...base.prices].map(p=>[p.code,p.name]))
  $('count').textContent=q.rows.length+' 项'
  $('rows').innerHTML=q.rows.map((r,i)=>{
    const attr=(key,label)=>'data-key="'+key+'" aria-label="第 '+(i+1)+' 行'+label+'"'
    const grip='<button class="grip" draggable="true" aria-label="移动第 '+(i+1)+' 行" title="拖动或使用上下方向键">'+gripSvg+'</button>'
    const input=(key,label,value=r[key],disabled=false)=>'<td>'+(key==='id'?grip:'')+'<input '+attr(key,label)+' value="'+esc(value)+'" '+(['id','name'].includes(key)?'':'inputmode="decimal" ')+(disabled?'disabled placeholder="—"':'')+'></td>'
    const dropdown=(key,label,items)=>'<td><select '+attr(key,label)+' class="'+(r.mode==='area'?'area':'')+'">'+
      (Object.hasOwn(items,r[key])?'':opt(r[key],r[key]||'未匹配',r[key]))+
      Object.entries(items).map(([k,v])=>opt(k,v,r[key])).join('')+
      (key==='material'?'<option value="">自定义材质…</option>':'')+'</select></td>'
    const count=r.mode==='count'
    return '<tr data-index="'+i+'">'+input('id','编号')+input('name','名称')+dropdown('material','材质',priceList)+dropdown('mode','计价',modes)+
      input('length','长',r.length,count&&r.length==null)+input('width','宽',r.width,count&&r.width==null)+input('qty','数量')+
      input('area','总面积',r.area,count)+input('unitCents','单价',money(r.unitCents))+input('subtotalCents','小计',money(r.subtotalCents))+
      '<td><div class="ops"><button data-act="copy" aria-label="复制第 '+(i+1)+' 行" title="复制行">'+icon('copy')+'</button><button data-act="delete" aria-label="删除第 '+(i+1)+' 行" title="删除行">'+icon('trash')+'</button></div></td></tr>'
  }).join('')
  refresh()
}
function refresh() {
  last=audit(base,q)
  onChanged()
  const {computed,issues,ok,lines,areas}=last
  const wrong=key=>issues.some(x=>x.index===null && x.field===key)
  for(const key of moneyFields) {
    $(key).textContent=computed?groupDigits(yuan(computed[key])):'—'
    $(key).classList.toggle('wrong',wrong(key))
    $(key).title=key in q?'手填金额 '+money(q[key]):'根据明细复算'
  }
  $('rate').classList.toggle('wrong',wrong('taxRate'))
  $('percent').classList.toggle('wrong',wrong('taxRate'))
  const catNames={M:'美陈与平面制作',F:'桌椅与家具租赁',L:'灯光音响与电控',S:'施工搭建与安全',D:'策划与设计服务'}
  const catSum={M:0,F:0,L:0,S:0,D:0}
  q.rows.forEach((r,i)=>{const c=String(r.material||'M')[0];const k=catNames[c]?c:'M';catSum[k]+=lines[i]||0})
  const hasMulti=Object.values(catSum).filter(v=>v>0).length>1
  $('catSummary').hidden=!hasMulti
  if(hasMulti) {
    const catTotal=Object.values(catSum).reduce((a,b)=>a+b,0)||1
    $('catSummary').innerHTML=Object.entries(catNames).map(([k,n])=>'<div class="'+(catSum[k]?'':'empty')+'"><small>'+n+'</small><b>¥'+groupDigits(yuan(catSum[k]))+'</b><span class="share"><span></span></span></div>').join('')
    Object.keys(catNames).forEach((k,i)=>$('catSummary').children[i].querySelector('.share span').style.transform='scaleX('+(catSum[k]/catTotal).toFixed(4)+')')
  }
  if(document.activeElement!==$('uppercase')) $('uppercase').value='uppercase' in q?q.uppercase??'':computed?.uppercase??''
  $('uppercase').classList.toggle('wrong',wrong('uppercase'))
  $('correct').textContent=wrong('uppercase')?(computed?'应为 '+computed.uppercase:'请先更正无效数字'):''
  $('repair').disabled=ok||!q.rows.length
  $('fixNote').textContent=issues.some(x=>['extra','duplicate'].includes(x.type))?'修复会移除清单外及重复行，可撤销。':''
  const byRow=new Map()
  for(const x of issues) if(x.index!=null) {
    if(!byRow.has(x.index)) byRow.set(x.index,[])
    byRow.get(x.index).push(x)
  }
  for(const [i,tr] of Array.from($('rows').rows).entries()) {
    const errors=byRow.get(i)??[],r=q.rows[i]
    tr.classList.toggle('bad',!!errors.length)
    tr.title=errors.map(x=>x.message).join(' · ')
    for(const el of tr.querySelectorAll('[data-key]')) {
      const k=el.dataset.key
      if(el!==document.activeElement) {
        if(k==='subtotalCents') el.value=money(k in r?r[k]:lines[i])
        if(k==='area') el.value=(k in r?r[k]:areas[i])??''
      }
      el.classList.toggle('wrong',errors.some(e=>e.key===k))
    }
  }
  const title=ok?'核对通过':'发现 '+issues.length+' 处差异'
  const detail=ok?base.points.length+' 个点位与基准一致':demo?'典型错漏样本 · 已检出 '+detectedDemo(issues)+' / 5 处':'点击差异定位 · 原值 → 应有值'
  const counts={}
  for(const x of issues) counts[x.type]=(counts[x.type]||0)+1
  const kinds=Object.keys(categories), passed=kinds.filter(k=>!counts[k]).length
  const budget=base.quote?.totalCents
  const over=computed&&Number.isSafeInteger(budget)&&computed.totalCents>budget?computed.totalCents-budget:0
  $('totalCents').parentElement.classList.toggle('over',!!over)
  const ratio=demo?detectedDemo(issues)/5:passed/kinds.length
  const meterText=demo?'检出 '+detectedDemo(issues)+' / 5':'通过 '+passed+' / '+kinds.length+' 类'
  const warnTypes=['missing','extra','duplicate']
  const chips=ok?'<span class="chip ok">'+icon('check')+'六类核对全部通过</span>':
    Object.entries(counts).map(([k,n])=>'<span class="chip '+(warnTypes.includes(k)?'warn':'bad')+'">'+categories[k]+' <b>'+n+'</b></span>').join('')+
    (over?'<span class="chip warn">'+icon('budget')+'超基准 <b>¥'+groupDigits(yuan(over))+'</b></span>':'')
  const basis=(base===original?'演示基准':'自定基准')+' · '+base.points.length+' 点位 · '+base.prices.length+' 种价目 · 税率 '+esc(base.quote.taxRate)+'%'
  $('result').innerHTML='<div class="verdict '+(ok?'':'bad')+'"><div class="v-head">'+icon(ok?'check':'alert')+'<div><b>'+title+'</b><small>'+detail+'</small></div><span class="src">'+icon('source')+'逐项核对</span></div>'+
    '<div class="meter"><span class="bar"><span class="fill"></span></span><span class="meter-label">'+meterText+'</span></div>'+
    '<div class="chips">'+chips+'</div><p class="basis"><em>依据</em>'+basis+'</p></div><div class="checklist">'+
    (ok?Object.entries(categories).map(([k,name])=>'<div class="item">'+icon(k==='duplicate'?'copy':k)+name+'<span>'+icon('check')+'通过</span></div>').join(''):
    issues.map((x,i)=>'<button class="issue '+(warnTypes.includes(x.type)?'warn':'')+'" data-issue="'+i+'"><b><code>'+esc(x.id||'空编号')+'</code><span class="tag">'+categories[x.type]+'</span>'+(x.index==null?'':'<span class="row">第 '+(x.index+1)+' 行</span>')+icon('chevron')+'</b><small>'+esc(x.message)+'</small></button>').join(''))+'</div>'
  $('result').querySelector('.fill').style.transform='scaleX('+ratio.toFixed(4)+')'
  updatePublishControls()
}
function focusRow(i,key='id') {
  const tr=$('rows').rows[i]
  const el=tr.querySelector('[data-key="'+key+'"]:enabled')??tr.querySelector('input')
  el.scrollIntoView({block:'center',inline:'nearest'})
  el.focus()
}
$('rows').oninput=({target:t})=>{
  const i=+t.closest('tr').dataset.index, r=q.rows[i], k=t.dataset.key
  if(!k) return
  if(!t.dataset.changed) {remember(); t.dataset.changed='1'}
  if(['subtotalCents','area'].includes(k)&&!t.value.trim()) delete r[k]
  else if(k==='unitCents'||k==='subtotalCents') r[k]=amount(t.value)
  else if(k==='material'&&!t.value) {
    r.material=window.prompt('自定义材质名称')?.trim()||r.material
    return table()
  } else r[k]=t.value
  if(k==='mode') {
    if(r.mode==='area') {r.length??=null;r.width??=null}
    else {delete r.area}
    table()
  } else refresh()
}
$('rows').onfocusout=({target:t})=>{
  delete t.dataset.changed
  const k=t.dataset.key
  if(!['unitCents','subtotalCents','area'].includes(k)) return
  const i=+t.closest('tr').dataset.index,r=q.rows[i]
  if(r) t.value=k==='area'?(k in r?r.area:last.areas[i])??'':money(k in r?r[k]:last.lines[i])
}
$('rows').onclick=e=>{
  const button=e.target.closest('[data-act]')
  if(!button) return
  const i=+button.closest('tr').dataset.index
  if(button.dataset.act==='copy'&&q.rows.length>=1000) return toast('最多 1000 行')
  remember()
  if(button.dataset.act==='copy') q.rows.splice(i+1,0,{...q.rows[i]})
  else q.rows.splice(i,1)
  table()
}
function move(from,to) {
  if(from===to||to<0||to>=q.rows.length) return
  remember()
  q.rows.splice(to,0,...q.rows.splice(from,1))
  table()
  $('rows').rows[to].querySelector('.grip').focus()
}
let drag=null
$('rows').ondragstart=e=>{
  if(!e.target.closest('.grip')) return
  drag=+e.target.closest('tr').dataset.index
  e.dataTransfer.effectAllowed='move'
  e.dataTransfer.setData('text/plain',String(drag))
}
$('rows').ondragover=e=>{
  if(drag==null) return
  e.preventDefault()
  const tr=e.target.closest('tr')
  $('rows').querySelector('.over')?.classList.remove('over')
  tr?.classList.add('over')
}
$('rows').ondragend=()=>{drag=null;$('rows').querySelector('.over')?.classList.remove('over')}
$('rows').ondrop=e=>{
  const tr=e.target.closest('tr')
  if(drag==null||!tr) return
  e.preventDefault()
  move(drag,+tr.dataset.index)
  drag=null
}
$('rows').onkeydown=e=>{
  if(!e.target.closest('.grip')||!['ArrowUp','ArrowDown'].includes(e.key)) return
  e.preventDefault()
  const i=+e.target.closest('tr').dataset.index
  move(i,i+(e.key==='ArrowUp'?-1:1))
}
$('add').onclick=()=>{
  if(q.rows.length>=1000) return toast('最多 1000 行')
  let num=1
  while(q.rows.some(r=>r.id==='X'+num)) num++
  remember()
  q.rows.push({id:'X'+num,name:'',mode:'count',material:'',qty:'',length:null,width:null,unitCents:''})
  table()
  focusRow(q.rows.length-1,'name')
}
$('rate').onchange=()=>{
  const custom=$('rate').value==='custom'
  $('custom').hidden=!custom
  if(custom) {
    $('percent').value=q.taxRate
    $('percent').focus()
    $('percent').select()
  } else {remember();q.taxRate=Number($('rate').value)}
  refresh()
}
for(const [id,k] of [['percent','taxRate'],['uppercase','uppercase']]) {
  $(id).oninput=()=>{
    if(!$(id).dataset.changed) {remember();$(id).dataset.changed='1'}
    q[k]=$(id).value
    refresh()
  }
  $(id).onblur=()=>delete $(id).dataset.changed
}
$('auto').onclick=()=>{remember();delete q.uppercase;refresh()}
$('reset').onclick=()=>load(editable(original),'已恢复示例，可撤销',false,original,true,original.event,false)
$('blank').onclick=()=>{load({rows:[],taxRate:q.taxRate},'请补充明细后建立项目基准，可撤销',false,original,true,'新建项目',false);$('editTitle').click()}
$('editTitle').onclick=()=>{
  const d=$('qTitle'),field=d.querySelector('input')
  field.value=label()==='新建项目'?'':label()
  d.showModal();field.focus();field.select()
}
$('cancelTitle').onclick=()=>$('qTitle').close()
$('qTitle').querySelector('form').onsubmit=e=>{
  e.preventDefault()
  const text=e.target.querySelector('input').value.trim()
  if(!text)return
  remember();$('project').textContent=text;$('qTitle').close();refresh()
}
priceImport({$,toast,state:view,apply:(next,ref)=>load(next,'基准价已更新，手填单价保持不变',false,ref,true,label())})
$('repair').onclick=()=>{
  const n=last.issues.length
  if(!q.rows.length)return
  if(last.issues.some(x=>['extra','duplicate'].includes(x.type))&&!demo&&!confirm('将按当前基准补齐缺项并移除多余行。已录入的表外物料会被移除，可撤销。继续修复？'))return
  load(repair(base,q))
  toast(last.ok?'已按基准修复 '+n+' 处差异，复核通过':'仍有差异，请复核')
}
$('demo').onclick=()=>load(simulate(original),'',true,original,true,original.event,false)
$('check').onclick=()=>{
  refresh()
  $('audit').scrollIntoView({block:'nearest'})
  toast(last.ok?'核对通过，未发现差异':'共发现 '+last.issues.length+' 处差异')
}
const fields=['dSubtotal','dTax','dTotal']
$('declare').onclick=()=>{
  moneyFields.forEach((k,i)=>{
    $(fields[i]).value=money(q[k])
    $(fields[i]).placeholder=money(last.computed?.[k])
  })
  $('declared').showModal()
}
$('closeDeclared').onclick=()=>$('declared').close()
$('declaredForm').onsubmit=e=>{
  e.preventDefault()
  remember()
  moneyFields.forEach((k,i)=>{
    const text=$(fields[i]).value.trim()
    if(text) q[k]=amount(text)
    else delete q[k]
  })
  $('declared').close()
  refresh()
}
$('result').onclick=e=>{
  const button=e.target.closest('[data-issue]')
  if(!button) return
  const issue=last.issues[button.dataset.issue]
  if(issue.index!=null) focusRow(issue.index,issue.key)
  else if(issue.type==='missing') showRef('points',issue.id)
  else if(issue.field==='uppercase') $('uppercase').focus()
  else if(issue.field==='taxRate') $('rate').focus()
  else {$('declare').click();$(fields[moneyFields.indexOf(issue.field)]).focus()}
}
function showRef(view,id) {
  const pts=view==='points'
  $('points').classList.toggle('secondary',pts)
  $('prices').classList.toggle('secondary',!pts)
  $('points').textContent='点位清单 · '+base.points.length
  $('prices').textContent='基准价格表 · '+base.prices.length
  $('refInfo').textContent=(base===original?'演示基准':'自定基准')+' · 税率 '+base.quote.taxRate+'%'
  const headers=pts?['编号','点位','材质','规格 / m','数量']:['编号','标准材质','计价方式','单价 / 元']
  const rows=pts?base.points.map(p=>[p.id,p.name,priceList[p.material],p.mode==='area'?p.length+' × '+p.width:'—',p.qty]):
    base.prices.map(p=>[p.code,p.name,modes[p.mode],yuan(p.unitCents)])
  $('refTable').innerHTML='<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map(r=>'<tr class="'+(r[0]===id?'bad':'')+'">'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
  if(!$('baseline').open) $('baseline').showModal()
  $('refTable').querySelector('.bad')?.scrollIntoView({block:'nearest'})
}
$('points').onclick=$('reference').onclick=()=>showRef('points')
$('prices').onclick=()=>showRef('prices')
$('close').onclick=()=>$('baseline').close()
$('adopt').onclick=()=>{
  try {
    const ref=createReference(q,[...base.prices,...catalog])
    if(!confirm('确认以当前 '+ref.points.length+' 个点位、单价和税率建立新基准？请先对照原始清单核实。手填金额仍将独立核对。')) return
    $('baseline').close()
    load(editable(ref,q),'已建立自定基准，原始记录未改动',false,ref,true,label())
  } catch(e) {$('refInfo').textContent=e.message}
}
$('import').onclick=()=>$('file').click()
$('file').onchange=async()=>{
  const file=$('file').files[0]
  if(!file) return
  try {
    if(file.size>2097152) throw Error('文件超过 2 MB')
    const text=(await file.text()).replace(/^\uFEFF/,'')
    const data=/\.csv$/i.test(file.name)?fromCSV(text):JSON.parse(text)
    if(data&&data.points&&data.quote){applyHandoff26(data,true)}
    else{load(editable(base,data),'已在本机核对 '+data.rows.length+' 项，文件不会上传',false,base,true,'本机文件核对',true)}
  } catch(e) {toast('导入失败 · '+(e instanceof SyntaxError?'JSON 格式错误':e.message))}
  finally {$('file').value=''}
}
for(const ext of ['csv','json']) $(ext).onclick=()=>{
  $('export').open=false
  try {
    const data=snapshot(base,q)
    const blob=new Blob([ext==='csv'?toCSV(data):JSON.stringify(data,null,2)],{type:ext==='csv'?'text/csv;charset=utf-8':'application/json'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=$('project').textContent+'-报价单.'+ext
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  } catch(e) {toast(e.message)}
}
document.addEventListener('click',e=>{
  for(const id of ['export','draft']) if(!$(id).contains(e.target)) $(id).open=false
})
const options=await api('options').catch(()=>({}))
strict=(await api('approval').catch(()=>({required:true}))).required===true
function scheduleSave(){
  clearTimeout(saveTimer)
  if(!enabled||!options.draft||privateOnly||conflict)return
  dirty=true;revisionCount++;$('draftStatus').textContent='修改待保存'
  saveTimer=setTimeout(()=>saveDraft(false),520)
}
async function saveDraft(explicit){
  if(privateOnly||!options.draft)return
  if(saving){await saving;if(!dirty)return}
  if(conflict)return toast('其他窗口已修改草稿，请先导出当前内容再读取。')
  const count=revisionCount
  saving=(async()=>{
    try{
      const result=await api('draft',{quote:q,reference:base===original?null:base.quote,prices:base.prices,
        revision,projectTitle:label(),budget:$('judgeBudget').value,jobKey,publishKey,publishedId})
      revision=result.revision
      if(revisionCount===count){dirty=false;if(!privateOnly)$('draftStatus').textContent='草稿已保存'}
      if(explicit)toast('已保存本机草稿')
    }catch(e){
      conflict=/草稿已更新/.test(e.message)
      $('draftStatus').textContent=conflict?'草稿有新版':'草稿未保存'
      if(explicit||conflict)toast(e.message)
    }
  })()
  try{await saving}finally{saving=null}
}
async function restoreDraft(auto=false){
  if(!options.draft)return
  clearTimeout(saveTimer);await saving
  const data=await api('draft')
  if(!data){if(!auto)toast('尚无草稿');return}
  const ref=data.reference?createReference(data.reference,[...(data.prices||[]),...catalog]):original
  enabled=false
  revision=data.revision;conflict=dirty=false
  jobKey=data.jobKey||uniqueKey();publishKey=data.publishKey||uniqueKey();publishedId=data.publishedId||''
  $('judgeBudget').value=data.budget||''
  load(data.quote,auto?'':'已读取本机草稿',false,ref,!auto,data.projectTitle,false)
  signature=stateSignature();enabled=true;$('draftStatus').textContent='草稿已保存'
  if(!auto){scheduleJudge();loadLatestPublishedQuote()}
}
$('save').onclick=()=>{$('draft').open=false;saveDraft(true)}
$('restore').onclick=()=>{$('draft').open=false;restoreDraft().catch(e=>toast(e.message))}
window.addEventListener('pagehide',()=>{if(dirty&&!conflict&&!privateOnly&&!saving)saveDraft(false)})
function buildReport(){
  const {issues,computed,areas,lines}=last
  const status=privateOnly?'仅本机核对':issues.length?'存在差异 · 内部复核':strict&&!currentVerdict?.overridden?'待人工审批':publishedClientQuote?.status==='confirmed'?'客户已签认':currentVerdict?.overridden?'已人工复核':'内部核对'
  $('report').innerHTML=quotePaper({title:label(),number:publishedClientQuote?.quoteNo||(base===original?'示例基准':'项目基准'),stamp:dateLabel(Date.now()),status,receipt:publishedClientQuote?.clientResponse,
    rows:q.rows.map((r,i)=>({...r,materialName:priceList[r.material]||r.material,areaText:areas[i],subtotalCents:lines[i]})),
    totals:{...computed,taxRate:q.taxRate},issues:issues.map(x=>(x.index==null?'':'第 '+(x.index+1)+' 行 · ')+categories[x.type]+'　'+x.message)})
}
window.addEventListener('beforeprint',buildReport)
$('print').onclick=()=>{if(!q.rows.length)return toast('请先填写报价明细');buildReport();window.print()}
startAssistant({$,api,esc,toast,options,load,state:view})

function pipelineUrl(targetId){
  if(targetId==='29')return location.hostname==='127.0.0.1'&&!location.pathname.startsWith('/saig26/')?'http://127.0.0.1:8829/':''
  if(/\/run\/27(?:\/|$)/.test(location.pathname))return location.pathname.replace(/\/run\/27(?:\/(~[\w-]+))?.*$/,(_,room)=>'/run/'+targetId+'/'+(room?room+'/':''))
  if(/^89\d\d$/.test(location.port)) return 'http://127.0.0.1:89'+targetId+'/'
  return 'http://127.0.0.1:88'+targetId+'/'
}
document.querySelectorAll('[data-pipe]').forEach(a=>{
  const href=pipelineUrl(a.dataset.pipe)
  if(!href){a.removeAttribute('href');a.title='印前文件只能在本机处理';a.setAttribute('aria-disabled','true');return}
  a.href=href
  a.target='_blank'; a.rel='noopener'
})
let pendingHandoff=null
function showHandoffBanner(data){
  if(!data?.quote?.rows?.length) return
  pendingHandoff=data
  $('hbTitle').textContent='已接收来自 #26 的生产报价清单：《'+(data.event||'活动方案')+'》'
  $('hbMeta').textContent=data.quote.rows.length+' 项明细 · 美陈 / 桌椅 / 灯光音响 / 施工 / 设计 · 含税 ¥'+groupDigits(yuan(data.quote.totalCents||0))
  $('handoff26').hidden=false
}
function applyHandoff26(data,local=false){
  const mergedCatalog=[...(data.prices||[]),...catalog]
  const ref=createReference(data.quote,mergedCatalog)
  load(editable(ref,data.quote),'已载入 #26 方案《'+(data.event||'')+'》并建立核价基准',false,ref,true,data.event||'自定清单',local)
  $('handoff26').hidden=true
}
$('hbLoad').onclick=()=>{if(pendingHandoff) try{applyHandoff26(pendingHandoff)}catch(e){toast(e.message)}}
$('hbDismiss').onclick=()=>{$('handoff26').hidden=true}
try{
  const raw=localStorage.getItem('saig26_fengniao_handoff_27')
  if(raw) showHandoffBanner(JSON.parse(raw))
}catch{}
window.addEventListener('message',e=>{
  if(e.origin!==location.origin&&!/^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(e.origin)) return
  if(e.data?.type==='saig26_fengniao_handoff'&&e.data?.target==='27'&&e.data?.payload){
    try{localStorage.setItem('saig26_fengniao_handoff_27',JSON.stringify(e.data.payload))}catch{}
    showHandoffBanner(e.data.payload)
    try{e.source?.postMessage({type:'saig26_handoff_ack',target:'27'},e.origin)}catch{}
  }
})

/* ── AI 审价与漏项自动裁决闭环 ─────────────── */
let currentVerdict=null, judging=false
const flagNames={
  missing_items:'漏报点位',
  duplicate_billing:'重复计费',
  calculation_error:'规格/小计错算',
  price_deviation:'单价/材质偏离基准',
  uppercase_mismatch:'人民币大写不一致',
  settlement_mismatch:'税额/整单结算异常',
  extra_items:'清单外异常项',
  over_budget:'超出预算',
  over_budget_severe:'严重超预算',
  non_standard_material:'非标材质需复核',
  unlisted_baseline_item:'基准表外待核价',
  missing_dimensions:'缺少长宽尺寸',
  missing_quantity:'数量待补',
  unit_price_deviation:'口述单价偏离基准',
  unrecognized_spoken_input:'口述未识别物料',
  redline_history_quote_export:'红线·历史报价外传',
  redline_pii_phone:'红线·疑似手机号',
  redline_pii_idcard:'红线·疑似身份证号'
}
const decisionHumanLabels={
  QUOTE_APPROVED:'核验通过 · 可发正式报价',
  HUMAN_APPROVED:'人工核准 · 可发正式报价',
  FIX_REQUIRED:'发现错漏 · 需核改',
  OVER_BUDGET_WARN:'超出预算 · 待审批',
  REDLINE_BLOCKED:'触发红线 · 已拦截',
  HUMAN_REJECTED:'人工退回 · 需修改'
}
function decisionLabel(decision) {
  if(decision==='QUOTE_APPROVED')return '核算通过'
  return decisionHumanLabels[decision]||'待复核'
}
function decisionClass(decision) {
  if(decision==='QUOTE_APPROVED'||decision==='HUMAN_APPROVED') return 'st-ok'
  if(decision==='OVER_BUDGET_WARN') return 'st-warn'
  if(decision==='REDLINE_BLOCKED') return 'st-redline'
  return 'st-bad'
}
function parseBudgetValue() {
  const raw=$('judgeBudget').value.trim()
  if(!raw) return undefined
  const num=Number(raw.replace(/[,，\s¥￥]/g,''))
  if(!Number.isFinite(num)||num<=0) throw Error('预算上限请输入大于 0 的数字（元）')
  return num
}
function renderVerdict(v) {
  currentVerdict=v
  $('qCheckTitle').textContent=(v.overridden?'已复核 · ':v.needs_human_review?'需复核 · ':'')+'查看依据与审批'
  if(strict&&!v.overridden||v.needs_human_review&&!v.overridden||v.mapped_items?.length)$('qDetails').open=true
  const effDecision=v.effective_decision||v.decision
  const cls=decisionClass(effDecision)
  const shown=printable
  const evidenceHtml=(v.evidence||[]).length
    ?'<ul class="judge-evidence">'+v.evidence.map(e=>'<li>'+shown(e)+'</li>').join('')+'</ul>':''
  const flagsHtml=(v.risk_flags||[]).length
    ?'<div class="judge-flags">'+v.risk_flags.map(f=>'<span class="judge-flag '+(/over_budget|non_standard|missing_dim/.test(f)?'warn':'')+'">'+shown(flagNames[f]||'需复核')+'</span>').join('')+'</div>':''
  const mapped=Array.isArray(v.mapped_items)?v.mapped_items:[]
  const mappedHtml=mapped.length
    ?'<div class="judge-mapped"><div class="judge-mapped-head"><span>基准物料表回溯映射 · '+mapped.length+' 项</span><span>单价严格回溯基准价格表，表外项目严禁虚报</span></div><div class="scroll"><table><thead><tr><th>口述/识别物料</th><th>基准映射</th><th>规格 / 数量</th><th>基准单价</th><th>估算小计</th><th>复核说明</th></tr></thead><tbody>'+
      mapped.map(m=>{
        const tag=m.non_standard?'<span class="judge-tag ns">非标材质</span>':m.baseline_matched?'<span class="judge-tag base">基准匹配</span>':'<span class="judge-tag unlisted">表外待核价</span>'
        const baseCell=m.baseline_code?('<code>'+esc(m.baseline_code)+'</code> '+esc(m.baseline_name||'')):'<span class="q-unpriced">无基准单价</span>'
        const count=m.qty?esc(m.qty)+(m.mode==='area'?' 项':' 件/套'):'数量待补'
        const specCell=m.mode==='area'
          ?(m.length!=null&&m.width!=null?esc(m.length+' × '+m.width+' 米'):'尺寸待补')+' · '+count
          :count
        const unitCell=Number.isSafeInteger(m.unitCents)?'¥'+yuan(m.unitCents):'待供应商核价'
        const subCell=Number.isSafeInteger(m.subtotalCents)?(m.defaulted_spec?'单件 ¥':'¥')+groupDigits(yuan(m.subtotalCents)):'—'
        return '<tr><td><strong>'+esc(m.spoken_name||m.name)+'</strong>'+tag+'</td><td>'+baseCell+'</td><td>'+specCell+'</td><td>'+esc(unitCell)+'</td><td><strong>'+esc(subCell)+'</strong></td><td class="note-cell">'+printable(m.review_note||'已按基准单价回溯')+'</td></tr>'
      }).join('')+'</tbody></table></div></div>':''

  const canRepair=Boolean(v.repaired_snapshot&&v.decision!=='REDLINE_BLOCKED')
  const importable=mapped.filter(m=>m.baseline_matched&&Number.isSafeInteger(m.unitCents)&&!m.spec_missing&&m.qty>0&&!m.defaulted_spec)
  const canImport=importable.length>0&&!canRepair&&v.decision!=='REDLINE_BLOCKED'
  const overrideBanner=v.overridden&&v.override
    ?'<p class="judge-reason"><strong>人工复核留痕：</strong>结论已复核为 <span class="judge-inline-badge" data-decision="'+esc(v.override.override_decision)+'">'+esc(decisionLabel(v.override.override_decision))+'</span> · 复核人 '+esc(v.override.operator)+' · 原因：'+printable(v.override.reason)+'</p>':''

  $('aiJudgeResult').innerHTML=
    '<div class="judge-card '+cls+'">'+
      '<div class="judge-top">'+
        '<div class="judge-verdict"><span class="judge-badge" data-decision="'+esc(effDecision)+'">'+esc(effDecision==='QUOTE_APPROVED'&&mapped.some(m=>!m.qty)?'数量待补':decisionLabel(effDecision))+'</span><strong>'+printable(v.verdict_label)+'</strong></div>'+
        '<div class="judge-meta">'+
          (v.auto_executed?'<span class="meta-auto">已完成核算</span>':'')+
          (v.needs_human_review&&!v.overridden?'<span class="meta-human">需人工复核</span>':'')+
          (v.overridden?'<span class="meta-overridden">已人工复核</span>':'')+
        '</div>'+
      '</div>'+
      '<p class="judge-reason">'+printable(v.reasoning)+'</p>'+
      overrideBanner+evidenceHtml+flagsHtml+mappedHtml+
      '<div class="judge-foot">'+
        '<span class="judge-action-hint">'+printable(v.suggested_action||'')+'</span>'+
        '<div class="actions">'+
          (canRepair?'<button type="button" id="aiApplyRepairBtn" class="primary">'+icon('wand')+'按基准修复</button>':'')+
          (canImport?'<button type="button" id="aiImportMappedBtn" class="secondary">'+icon('plus')+'导入映射物料 ('+importable.length+')</button>':'')+
          '<button type="button" id="aiOverrideToggleBtn" class="warm">'+icon('shield')+'人工复核</button>'+
        '</div>'+
      '</div>'+
    '</div>'

  const repairBtn=$('aiApplyRepairBtn')
  if(repairBtn) {
    repairBtn.onclick=()=>{
      if(v.id!==currentVerdict?.id||!issuedForQuote)return toast('报价已变化，请先重新核对')
      $('repair').click()
    }
  }
  const importBtn=$('aiImportMappedBtn')
  if(importBtn) {
    importBtn.onclick=()=>{
      try {
        const rows=importable.map(m=>({
          id:m.id||'',
          name:m.name||m.spoken_name,
          material:m.baseline_code,
          mode:m.mode,
          length:m.mode==='area'?m.length:null,
          width:m.mode==='area'?m.width:null,
          qty:m.qty,
          unitCents:m.unitCents
        }))
        const updated=mergeMaterials(q,{rows},'merge')
        load(updated,'已按基准表导入 '+rows.length+' 项映射物料（可撤销）')
      } catch(e) {toast(e.message)}
    }
  }
  const ovBtn=$('aiOverrideToggleBtn')
  if(ovBtn) {
    ovBtn.onclick=()=>{
      $('aiOverrideBox').hidden=false
      $('overrideDecision').value=last.ok?'QUOTE_APPROVED':'FIX_REQUIRED'
      $('overrideReason').focus()
    }
  }
}

async function loadJudgeHistory() {
  try {
    const data=await api('ai/judgements?limit=5')
    if(privateOnly)return
    const wrap=$('aiHistoryWrap')
    if(!data?.total) {wrap.hidden=true;return}
    wrap.hidden=false
    $('aiHistorySummary').textContent='最近审价 · 共 '+data.total+' 条'
    $('aiJudgeHistory').innerHTML=data.items.map(item=>{
      const t=dateLabel(item.created_at)
      const ov=item.overridden&&item.override
        ?'<span class="hist-ov">人工复核 → '+esc(decisionLabel(item.override.override_decision))+'（'+esc(item.override.operator)+'：'+printable(item.override.reason)+'）</span>'
        :'<span>'+printable(item.verdict_label)+'</span>'
      return '<div class="ai-history-item"><div><span class="judge-inline-badge" data-decision="'+esc(item.effective_decision)+'">'+esc(decisionLabel(item.effective_decision))+'</span> <span>'+esc(t)+'</span> · '+esc(item.overridden?'人工复核':'明细核对')+'</div>'+ov+'</div>'
    }).join('')
  } catch {}
}

let runningJob='',issuedForQuote=false
function stateSignature(){
  return JSON.stringify([q,base.quote,base.prices,label(),$('judgeBudget').value,privateOnly])
}
function scheduleJudge(){
  clearTimeout(reviewTimer)
  currentVerdict=null;issuedForQuote=false
  $('aiOverrideBox').hidden=true
  $('qCheckTitle').textContent='查看本次审价依据'
  $('aiJudgeResult').innerHTML='<p class="ai-judge-empty"></p>'
  const note=$('aiJudgeResult').firstElementChild
  note.textContent=privateOnly?'仅在浏览器核对，文件、明细和历史价格不会传到服务端。':!q.rows.length?'添加物料后自动检查计价、漏项和预算。':'正在核对本版明细…'
  $('aiJudgeQuoteBtn').disabled=privateOnly||!q.rows.length
  $('aiJudgeSpokenBtn').disabled=privateOnly
  $('print').disabled=!q.rows.length
  $('aiHistoryWrap').hidden=privateOnly
  if(!privateOnly&&q.rows.length)reviewTimer=setTimeout(()=>runAiJudge('quote',true),310)
  updatePublishControls()
}
async function runAiJudge(mode,auto=false){
  if(privateOnly)return
  clearTimeout(reviewTimer)
  const search=mode==='spoken'
  const job=search?uniqueKey():jobKey
  if(runningJob===job)return
  const generation=++renderId
  runningJob=job
  try{
    const payload=search?{text:$('prompt').value.trim(),budget:parseBudgetValue(),reference:reference()}:inputSnapshot()
    if(search&&!payload.text)return toast('请先填写新的物料需求')
    payload.idempotencyKey=job;payload.auto_execute=false
    const verdict=await api('ai/judge',payload)
    if(generation!==renderId||privateOnly)return
    issuedForQuote=!search
    renderVerdict(verdict)
    if(search)$('aiOverrideToggleBtn').hidden=true
    updatePublishControls()
    loadJudgeHistory()
    if(!auto)toast(verdict.verdict_label)
  }catch(e){
    if(generation!==renderId)return
    const msg='未能审价 · '+cleanText(e.message)
    $('aiJudgeResult').textContent=msg
    if(!auto)toast(msg)
  }finally{if(runningJob===job)runningJob=''}
}

$('aiJudgeQuoteBtn').onclick=()=>runAiJudge('quote')
$('aiJudgeSpokenBtn').onclick=()=>runAiJudge('spoken')
$('overrideCancel').onclick=()=>{$('aiOverrideBox').hidden=true}
$('aiOverrideForm').onsubmit=async e=>{
  e.preventDefault()
  if(!currentVerdict?.id) return toast('请先执行一次 AI 审价裁决')
  const reason=$('overrideReason').value.trim()
  if(!reason) return toast('请填写复核原因')
  try {
    const old=currentVerdict.id
    const res=await api('ai/judge/override',{
      id:currentVerdict.id,
      override_decision:$('overrideDecision').value,
      reason,
      operator:$('overrideOperator').value.trim()
    })
    $('aiOverrideBox').hidden=true
    if(currentVerdict?.id!==old)return
    $('overrideReason').value='';$('overrideOperator').value=''
    renderVerdict({...currentVerdict,overridden:true,effective_decision:res.effective_decision,override:res.override})
    updatePublishControls()
    loadJudgeHistory()
    toast('人工复核已留痕并归档存证')
  } catch(err) {
    toast('复核失败 · '+err.message)
  }
}

$('qReview').onclick=async()=>{
  if(strict||!confirm('开启后，每次对外出单都要由核价人员签名复核。此要求只能加严，确认开启？'))return
  try{
    await api('approval',{required:true});strict=true;refreshLabel();updatePublishControls();$('qDetails').open=true
    toast('已启用人工复核')
  }catch(e){toast(e.message)}
}

/* ── 对外正式报价单与下游 #28/#29 联动 ──────── */
let publishedClientQuote=null
const cqChannel=typeof BroadcastChannel!=='undefined'?new BroadcastChannel('saig27_client_quotes'):null
const ackSet=new Set()
window.addEventListener('message',e=>{
  if(e.data?.type==='saig26_handoff_ack'&&e.data?.target) ackSet.add(String(e.data.target))
})

function evaluatePublishEligibility() {
  const wait=reason=>({ok:false,reason})
  if(privateOnly)return wait('文件仅供本机核查，不能直接发给客户。')
  if(!last?.computed||!q.rows.length)return wait('请先填全明细和有效数字。')
  if(!last.ok)return wait('请先处理核对差异，重新核对税额和大写。')
  if(!issuedForQuote||!currentVerdict)return wait('核对本版报价后可出单。')
  const eff=currentVerdict.effective_decision||currentVerdict.decision
  if(eff==='REDLINE_BLOCKED')return wait('本单涉及敏感信息，已禁止出单。')
  if(strict&&!currentVerdict.overridden)return wait('本单需核价人员签名审批。')
  if(!['QUOTE_APPROVED','HUMAN_APPROVED'].includes(eff))return wait('待核价人员处理预算或审价意见。')
  return {ok:true,judgementId:currentVerdict.id}
}

function renderClientQuotePanel() {
  const pill=$('clientQuoteStatusPill')
  const metaEl=$('clientQuoteMeta')
  const handoffBox=$('downstreamHandoffBox')
  const qrShowBtn=$('showQuoteQrBtn')
  const openLink=$('openClientQuoteLink')

  $('qrBtn').disabled=!publishedClientQuote
  if(window.parent!==window)window.parent.postMessage({type:'saig27_client_quote_published',id:publishedClientQuote?.id||''},location.origin)
  if(!publishedClientQuote) {
    pill.textContent='未生成'
    pill.className='cq-pill'
    metaEl.hidden=true
    handoffBox.hidden=true
    qrShowBtn.disabled=true
    openLink.hidden=true
    return
  }

  const cq=publishedClientQuote
  const stMap={
    confirmed:{text:'客户已确认签认',cls:'cq-st-ok'},
    negotiating:{text:'客户议价沟通中',cls:'cq-st-warn'},
    pending:{text:'待客户确认签认',cls:'cq-st-pending'}
  }
  const st=stMap[cq.status]||stMap.pending
  pill.textContent=st.text
  pill.className='cq-pill '+st.cls
  qrShowBtn.disabled=false
  openLink.hidden=false
  openLink.href='quote/'+encodeURIComponent(cq.id)+'?preview=1'
  openLink.textContent='预览客户报价单'

  const resp=cq.clientResponse
  const respHtml=resp
    ?'<div class="cq-meta-resp"><strong>'+(resp.action==='confirm'?'客户签认：':'客户议价诉求：')+'</strong><span>'+esc(resp.clientName)+'（'+esc(dateLabel(resp.updatedAt))+'）</span>'+(resp.expectedTotalCents?'<div>期望含税总价：<b>¥'+groupDigits(yuan(resp.expectedTotalCents))+'</b></div>':'')+(resp.note?'<div>'+esc(resp.note)+'</div>':'')+'</div>'
    :'<div class="cq-meta-wait">已剔除基准底价与内部核错记录，等待客户扫码确认签认或反馈议价诉求。</div>'

  metaEl.hidden=false
  metaEl.innerHTML=
    '<div class="cq-meta-top"><code>'+esc(cq.quoteNo)+'</code><strong>¥'+groupDigits(yuan(cq.totalCents))+'</strong><span>'+cq.rows.length+' 项明细</span></div>'+
    respHtml

  handoffBox.hidden=cq.status!=='confirmed'
  $('dispatch29Btn').disabled=!pipelineUrl('29')
  $('dispatch29Btn').title=pipelineUrl('29')?'仅下发实测尺寸':'印前文件仅限本机处理'
}

updatePublishControls=()=>{
  const btn=$('publishQuoteBtn')
  const tip=$('clientQuoteTip')
  if(!btn||!tip) return
  const check=evaluatePublishEligibility()
  $('judgeChannel').textContent=privateOnly?'仅本机核查':!q.rows.length?'等待录入':!currentVerdict?'正在核对':strict&&!currentVerdict.overridden?'待人工审批':check.ok?'核算通过':'待复核'
  btn.disabled=!check.ok
  btn.title=check.ok?'生成脱敏对外正式报价单':check.reason
  if(!check.ok) tip.textContent=check.reason
  else tip.textContent='已核对。客户只会看到本版规格、对外单价和价税合计。'
}

function buildDownstreamHandoff(targetId) {
  const cq=publishedClientQuote
  const rows=cq?.rows?.length?cq.rows:q.rows.map((r,i)=>({
    id:r.id,name:r.name,materialName:priceList[r.material]||r.material,
    mode:r.mode,length:r.length,width:r.width,qty:r.qty,unitCents:r.unitCents,subtotalCents:last.lines?.[i]||0
  }))
  const title=cq?.projectTitle||label()
  if(targetId==='28') {
    return {
      source:'saig26-27',
      generatedAt:new Date().toISOString(),
      clientQuoteId:cq?.id||'',
      clientConfirmedAt:cq?.clientResponse?.updatedAt||cq?.updatedAt||'',
      projectName:title+'（客户已签认报价单）',
      site:'待现场确认',
      points:rows.map(r=>{
        const zone='待现场分区'
        return {
          id:r.id,
          zone,
          name:r.name,
          size:r.mode==='area'&&r.length!=null&&r.width!=null?`${r.length}m×${r.width}m×${r.qty}`:`×${r.qty}`,
          materials:[r.materialName],
          crew:'待现场分派',
          checklist:['客户已签认规格材质，现场核验尺寸与安装稳固','画面整洁无褶皱破损']
        }
      })
    }
  }

  const printable=rows.filter(r=>r.mode==='area'&&r.length>0&&r.width>0&&/背板|舞台背景|牌|展板|墙|贴|灯箱|展画|喷绘|写真|画面|海报|条幅/.test(r.name+' '+r.materialName))
  const items=printable.map((r,idx)=>{
    const wMm=Number(r.length)*1000,hMm=Number(r.width)*1000
    if(!Number.isInteger(wMm)||!Number.isInteger(hMm))throw Error('请在本机按实测尺寸核对毫米值')
    return {
      id:'HN-'+String(idx+1).padStart(2,'0'),
      sourceId:r.id,
      name:String(r.name||'').slice(0,16),
      w:wMm,
      h:hMm,
      bleed:null,
      safe:null,
      material:String(r.materialName||'').slice(0,18),
      process:'',
      min:null,
      needsPressReview:true,
      qty:r.qty,
      themeTitle:title
    }
  })
  const csvHeader='编号,物料,宽mm,高mm,出血mm,安全mm,材质,工艺,最低DPI'
  const field=v=>'"'+(/^[ \t]*[=+@-]/.test(v)?"'":'')+String(v??'').replaceAll('"','""')+'"'
  const csv=[csvHeader,...items.map(it=>[it.id,it.name,it.w,it.h,it.bleed,it.safe,it.material,it.process,it.min].map(field).join(','))].join('\n')+'\n'
  return {
    source:'saig26-27',
    generatedAt:new Date().toISOString(),
    clientQuoteId:cq?.id||'',
    clientConfirmedAt:cq?.clientResponse?.updatedAt||cq?.updatedAt||'',
    title,
    items,
    csv
  }
}

function dispatchToDownstream(targetId) {
  if(!publishedClientQuote||publishedClientQuote.status!=='confirmed') {
    return toast('请先等待客户确认签认正式报价单后再下发下游')
  }
  if(!pipelineUrl(targetId))return toast('请在本机印前工作台处理设计文件')
  let payload
  try{payload=buildDownstreamHandoff(targetId)}catch(e){return toast(e.message)}
  if(targetId==='29'){
    if(!payload.items.length)return toast('没有可用的实测印刷尺寸，请向现场确认。')
    // 印前工作台与报价台端口隔离，单向交接仅保留规格，不传价格、客户或设计文件。
    const transfer={source:payload.source,generatedAt:payload.generatedAt,items:payload.items.map(({name,w,h,material,qty})=>({name,w,h,material,qty}))}
    const file=new Blob([JSON.stringify(transfer,null,2)],{type:'application/json;charset=utf-8'})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(file)
    link.download='印前规格交接单.json'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),15000)
    return toast('已保存规格。请在本机印前工作台的「尺寸表」中读取交接单。')
  }
  try {
    localStorage.setItem('saig26_fengniao_handoff_'+targetId,JSON.stringify(payload))
  } catch {}
  const url=pipelineUrl(targetId)
  const win=window.open(url,'saig_t05_'+targetId)
  if(win) {
    ackSet.delete(targetId)
    let tries=0
    const push=()=>{
      if(ackSet.has(targetId)||tries++>=12||win.closed) return
      try{win.postMessage({type:'saig26_fengniao_handoff',target:targetId,payload},new URL(url,location.href).origin)}catch{}
      setTimeout(push,400)
    }
    setTimeout(push,250)
  }
  toast(win?'已打开下游工作台，等待对方接收。':'浏览器阻止了打开工作台，请允许本机弹窗。')
}

async function loadLatestPublishedQuote(){
  if(privateOnly||!publishedId)return
  const checkId=publishedId
  try{
    const result=await api('client-quotes/binding',{...inputSnapshot(),id:checkId})
    if(checkId!==publishedId)return
    publishedClientQuote=result.quote||null
    renderClientQuotePanel()
  }catch(e){toast(e.message)}
}

$('publishQuoteBtn').onclick=async()=>{
  const check=evaluatePublishEligibility()
  if(!check.ok) return toast(check.reason)
  try {
    const payload={
      quote:snapshot(base,q),projectTitle:label(),budget:parseBudgetValue(),idempotencyKey:publishKey,
      judgementId:check.judgementId||undefined,
      reference:reference()
    }
    const res=await api('client-quotes',payload)
    if(payload.idempotencyKey!==publishKey)return
    publishedId=res.quote.id;scheduleSave()
    publishedClientQuote=res.quote
    renderClientQuotePanel()
    cqChannel?.postMessage({type:'published',id:res.quote.id})
    toast('已生成脱敏对外正式报价单（'+res.quote.quoteNo+'）')
  } catch(e) {
    toast('生成失败 · '+e.message)
  }
}

$('showQuoteQrBtn').onclick=()=>openQrDialog(publishedClientQuote?.id||'')
if($('qrBtn')) $('qrBtn').onclick=()=>openQrDialog(publishedClientQuote?.id||'')
$('dispatch28Btn').onclick=()=>dispatchToDownstream('28')
$('dispatch29Btn').onclick=()=>dispatchToDownstream('29')

if(typeof EventSource!=='undefined') {
  try {
    const es=new EventSource('api/client-quotes/events')
    es.addEventListener('quote',ev=>{
      try {
        const info=JSON.parse(ev.data)
        if(!publishedClientQuote||info.id===publishedClientQuote.id) {
          loadLatestPublishedQuote().then(()=>{
            if(info.type==='responded'&&publishedClientQuote?.clientResponse) {
              toast(publishedClientQuote.status==='confirmed'
                ?'客户已在线确认签认正式报价单，现可下发 #28 / #29'
                :'收到客户议价诉求，请核对沟通')
            }
          })
        }
      } catch {}
    })
    window.addEventListener('pagehide',()=>{try{es.close()}catch{}})
  } catch {}
}
if(cqChannel) {
  cqChannel.onmessage=e=>{
    if(e.data?.type==='responded') loadLatestPublishedQuote()
  }
}

onChanged=()=>{
  if(!enabled)return
  const value=stateSignature()
  if(value===signature)return
  renderId++;signature=value;jobKey=uniqueKey();publishKey=uniqueKey()
  publishedClientQuote=null;publishedId='';renderClientQuotePanel()
  $('draftStatus').textContent=privateOnly?'浏览器核对':'已复算'
  scheduleJudge();scheduleSave()
}
$('judgeBudget').oninput=()=>{onChanged();updatePublishControls()}
refreshLabel()
$('draftStatus').textContent='正在读取草稿…'
table()
try{
  await restoreDraft(true)
  if(!enabled)$('draftStatus').textContent='已复算'
}catch(e){
  conflict=true
  $('draftStatus').textContent='未能读取草稿，请刷新'
  toast('未能读取草稿，刷新前修改无法保存')
}
enabled=true;signature=stateSignature()
scheduleJudge();renderClientQuotePanel();loadLatestPublishedQuote()
}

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
