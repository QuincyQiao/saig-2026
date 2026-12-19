import {inspect,sanitize,medicalQuestion} from './compliance.mjs'
import {illustration,street} from './art.js'
import {splitSentences} from './split.js'
import {stockLabels,posterSvg,imageSrc,downloadPoster} from './poster.js'

const $=id=>document.getElementById(id)
const paths={
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v3M14 21h3M21 20v1',
  paste:'M8 5H5v16h14V5h-3M9 3h6v4H9zM9 12h6M9 16h4',
  arrow:'M4 12h16m-6-6 6 6-6 6',undo:'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  pen:'M15 5l4 4M4 20l1-5L17 3q1-1 2 0l2 2q1 1 0 2L9 19Z',
  open:'M13 4h7v7M20 4L10 14M9 5H4v15h15v-5',
  chat:'M21 11a9 8 0 0 1-12 8l-5 2 1-5a9 8 0 1 1 16-5M8 11h.1M12 11h.1M16 11h.1',
  send:'M12 19V5m-6 6 6-6 6 6',close:'M5 5l14 14M5 19 19 5',
  pin:'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2',
  safe:'M12 2l8 3v7q0 6-8 10-8-4-8-10V5zM8 12l3 3 5-6',
  spark:'M12 3v4M12 17v4M3 12h4M17 12h4M6.5 6.5l2 2M15.5 15.5l2 2M6.5 17.5l2-2M15.5 8.5l2-2'
}
const icon=k=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon))
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function productPhoto(theme,art,name){
  const map={clay:'market-clay',mug:'market-clay',dish:'market-clay',stone:'market-clay',
    coffee:'market-coffee',cold:'market-coffee',soda:'market-coffee',drip:'market-coffee',
    print:'market-print',post:'market-print',book:'market-print',stamp:'market-print',paper:'market-print',
    dye:'market-dye',tote:'market-dye',scarf:'market-dye',sachet:'market-dye',mat:'market-dye',
    leather:'market-leather',wallet:'market-leather',key:'market-leather'}
  const file=map[art]||map[theme]||'market-street'
  return '<img class="market-photo" src="./img/'+file+'.webp" alt="'+esc(name)+'" loading="lazy" decoding="async">'
}

const query=new URLSearchParams(location.search)
const rawRole=query.get('role')
const rawView=query.get('view')
const isEmbed=query.get('embed')==='1'
const vendorToken=document.querySelector('meta[name="saig-vendor-token"]')?.content||''

let viewMode=(rawRole==='customer'||rawView==='customer')
  ?'customer'
  :(rawRole==='vendor'?'vendor':'split')
let customer=viewMode==='customer'
if(customer)document.body.classList.add('customer')
if(isEmbed)document.body.classList.add('is-embed')

const fields=['who','what','where'].map($)
const shops=new Map(),drafts=new Map()
const modal=$('modal'),body=$('content')
let current,lan,timer,revision=0,serverRevision=0,context=null,asking=false,latestJudge=null,judgeSeq=0
let intents=[],intentMap=new Map(),vendorReady=false

const DECISION_META={
  SHOP_APPROVED:{cls:'ok',mini:'合规通过',text:'AI 裁决通过 · 可直接上线'},
  MENU_COMPLETION_SUGGESTED:{cls:'warn',mini:'建议补全',text:'建议补全菜单结构与规格'},
  PRICE_ADJUST_NEEDED:{cls:'warn',mini:'建议调价',text:'异常定价或缺失单位 · 建议调价'},
  REDLINE_BLOCKED:{cls:'danger',mini:'红线拦截',text:'触发合规/隐私红线 · 已自动拦截'}
}
const INTENT_STATUS_LABELS={
  pending:'待摊主备货',
  ready:'已备好待取',
  picked:'已自提完成',
  cancelled:'已取消'
}
const FLAG_LABELS={
  privacy_phone_leak:'隐私手机号拦截',
  privacy_idcard_leak:'身份证号拦截',
  privacy_bankcard_leak:'银行卡号拦截',
  privacy_payment_or_contact:'私下收款码/联络拦截',
  prohibited_tobacco:'违禁烟草/电子烟',
  prohibited_medicine:'药品/医疗器械红线',
  prohibited_alcohol:'违规散酒/烈酒',
  unlicensed_three_no:'三无/违规来源',
  prohibited_contraband:'市集违禁物品',
  medical_efficacy_claim:'医疗功效夸大词',
  ad_law_superlative:'广告法极限词',
  negative_price:'负数标价',
  zero_price_non_free:'非免费 0 元标价',
  price_too_low:'单价异常偏低',
  price_too_high:'超出市集定价区间',
  missing_price_or_unit:'缺价或模糊报价',
  missing_price_unit:'缺少价格单位/规格',
  menu_too_few_items:'菜单梯度待补全',
  spec_detail_missing:'缺少具体规格参数',
  missing_location:'缺少摆摊地点',
  missing_hours:'缺少营业时段'
}
const HARD_FLAGS=new Set(['privacy_phone_leak','privacy_idcard_leak','privacy_bankcard_leak','privacy_payment_or_contact','prohibited_tobacco','prohibited_medicine','prohibited_alcohol','unlicensed_three_no','prohibited_contraband','medical_efficacy_claim','ad_law_superlative','negative_price','zero_price_non_free','price_too_high','price_too_low','missing_price_or_unit','missing_price_unit'])

function notify(msg){
  if(modal.open){$('error').textContent=msg;return}
  clearTimeout(timer)
  $('toast').hidden=false
  $('toast').textContent=msg
  timer=setTimeout(()=>$('toast').hidden=true,3200)
}
async function api(url,method='GET',data,signal){
  const opts={method,headers:{},signal}
  if(customer){
    opts.headers['X-Actor-Role']='customer'
  }else if(vendorToken){
    opts.headers['X-Actor-Role']='vendor'
    opts.headers['X-Vendor-Session']=vendorToken
  }
  if(data!==undefined){
    opts.headers['Content-Type']='application/json'
    opts.body=JSON.stringify(data)
  }
  const res=await fetch('./api/'+url,opts)
  const json=await res.json()
  if(!res.ok)throw Error(json.error||'请求失败')
  return json
}
function action(el,fn){
  if(!el)return
  el.addEventListener(el.tagName==='FORM'?'submit':'click',async event=>{
    event.preventDefault()
    if(el.busy)return
    el.busy=true
    const btn=el.tagName==='FORM'?el.querySelector('button:not([type=button])'):el
    if(btn)btn.disabled=true
    try{await fn()}catch(e){notify(e.message)}finally{el.busy=false;if(btn)btn.disabled=false}
  })
}
function customerPageUrl(slug,forQr=false){
  const url=new URL('./',location.href)
  url.search='?role=customer&shop='+encodeURIComponent(slug)
  const loopback=['localhost','127.0.0.1','[::1]','0.0.0.0']
  if(forQr&&lan&&loopback.includes(url.hostname))url.hostname=lan
  return url.href
}
function syncUrlState(slug){
  if(customer)return
  const prefix=viewMode==='vendor'?'?role=vendor':'?view=split'
  history.replaceState(null,'',prefix+'&shop='+encodeURIComponent(slug))
}
function syncPhoneFrame(slug,forceReload=false){
  if(customer||viewMode!=='split')return
  const frame=$('customerFrame')
  if(!frame)return
  const nextSrc='./?role=customer&shop='+encodeURIComponent(slug)+'&embed=1'
  if(forceReload||frame.dataset.shop!==slug){
    frame.dataset.shop=slug
    frame.src=nextSrc
  }else if(frame.contentWindow){
    try{frame.contentWindow.postMessage({type:'saig-sync',slug,revision:serverRevision},location.origin)}catch{}
  }
  const label=$('phoneShopLabel')
  if(label&&current)label.textContent=current.name+' · 同步中'
}
function applyViewMode(nextMode){
  if(customer)return
  viewMode=nextMode==='vendor'?'vendor':'split'
  document.body.classList.toggle('mode-split',viewMode==='split')
  document.body.classList.toggle('mode-vendor',viewMode==='vendor')
  const phone=$('splitPhone')
  if(phone)phone.hidden=viewMode!=='split'
  document.querySelectorAll('[data-view-mode]').forEach(btn=>{
    btn.classList.toggle('is-active',btn.dataset.viewMode===viewMode)
  })
  if(current){
    syncUrlState(current.slug)
    if(viewMode==='split')syncPhoneFrame(current.slug,false)
  }
}

function check(el,values,count){
  if(!el)return
  const n=count??values.reduce((sum,v)=>sum+inspect(v).count,0)
  el.classList.toggle('warn',n>0)
  el.innerHTML=icon('safe')+(n?'已自动温和化 '+n+' 处夸大表述':'合规体检通过')
}
const read=()=>fields.map(f=>f?.value||'')
const storyDrafts=new Map()
function syncStory(text=read().join('\n').trim()){
  const story=$('shop-story')
  if(story)story.value=text
}
function fill(lines,count){
  fields.forEach((f,i)=>{if(f)f.value=lines[i]||''})
  syncStory()
  check($('check'),read(),count)
}
function popup(title,html){
  $('heading').textContent=title
  $('error').textContent=''
  body.innerHTML=html
  modal.showModal()
  modal.scrollTop=0
}
$('close').onclick=()=>modal.close()

function getMyIntentIds(slug){
  try{
    const raw=localStorage.getItem('saig30_intents_'+slug)
    const arr=raw?JSON.parse(raw):[]
    return Array.isArray(arr)?arr:[]
  }catch{return []}
}
function saveMyIntentId(slug,id){
  try{
    const ids=getMyIntentIds(slug)
    if(!ids.includes(id)){
      ids.unshift(id)
      localStorage.setItem('saig30_intents_'+slug,JSON.stringify(ids.slice(0,20)))
    }
  }catch{}
}
function renderIntents(){
  if(customer){
    const wrap=$('customerIntentStatus')
    if(!wrap)return
    const mine=new Set(current?getMyIntentIds(current.slug):[])
    const visible=intents.filter(x=>mine.has(x.id))
    const list=visible.length?visible:intents.slice(0,4)
    if(!list.length){
      wrap.innerHTML='<div class="intent-empty">暂无预约记录。填写昵称与自提时段，摊主备好后将实时回传取货码。</div>'
      return
    }
    wrap.innerHTML=list.map(it=>{
      const statusText=INTENT_STATUS_LABELS[it.status]||it.status
      const isMine=mine.has(it.id)
      return '<div class="intent-item'+(it.status==='ready'?' is-ready':'')+'">'+
        '<div class="intent-item-top"><span class="intent-who">'+(isMine?'我的预约 · ':'')+esc(it.nickname)+' · '+esc(it.itemName)+' ×'+it.quantity+'</span>'+
        '<span class="intent-badge '+esc(it.status)+'">'+esc(statusText)+'</span></div>'+
        '<div class="intent-meta">取货码 <span class="intent-code">'+esc(it.pickupCode)+'</span> · 时段：'+esc(it.slot)+(it.note?' · 备注：'+esc(it.note):'')+
        (it.status==='ready'?' · <b>请前往摊位自提</b>':'')+'</div></div>'
    }).join('')
  }else{
    const listEl=$('vendorIntentList')
    const countEl=$('vendorIntentCount')
    if(!listEl||!countEl)return
    const pendingCount=intents.filter(x=>x.status==='pending').length
    const readyCount=intents.filter(x=>x.status==='ready').length
    countEl.textContent=pendingCount+' 条待备货'+(readyCount?' · '+readyCount+' 条待取':'')
    if(!intents.length){
      listEl.innerHTML='<div class="intent-empty">暂无顾客预约自提意向单，右侧顾客扫码提交后将在此实时显示。</div>'
      return
    }
    listEl.innerHTML=intents.slice(0,12).map(it=>{
      const statusText=INTENT_STATUS_LABELS[it.status]||it.status
      return '<div class="intent-item'+(it.status==='ready'?' is-ready':'')+'" data-intent-id="'+esc(it.id)+'">'+
        '<div class="intent-item-top"><span class="intent-who">'+esc(it.nickname)+' · '+esc(it.itemName)+' ×'+it.quantity+'</span>'+
        '<span class="intent-badge '+esc(it.status)+'">'+esc(statusText)+'</span></div>'+
        '<div class="intent-meta">取货码 <span class="intent-code">'+esc(it.pickupCode)+'</span> · 预约时段：'+esc(it.slot)+(it.note?' · 备注：'+esc(it.note):'')+'</div>'+
        '<div class="intent-ops">'+
        (it.status==='pending'?'<button type="button" class="btn-ready" data-intent-op="ready" data-intent-id="'+esc(it.id)+'">已备好待取</button>':'')+
        (it.status==='ready'?'<button type="button" class="btn-picked" data-intent-op="picked" data-intent-id="'+esc(it.id)+'">确认已自提</button>':'')+
        '</div></div>'
    }).join('')
    listEl.querySelectorAll('[data-intent-op]').forEach(btn=>{
      action(btn,async()=>{
        const id=btn.dataset.intentId
        const nextStatus=btn.dataset.intentOp
        const res=await api('shops/'+current.slug+'/intents/'+id,'PATCH',{status:nextStatus})
        serverRevision=res.revision
        await loadIntents(false)
        syncPhoneFrame(current.slug,false)
        notify(nextStatus==='ready'?'已回传顾客：备好待取':'已标记顾客完成自提')
      })
    })
  }
}
async function loadIntents(notifyChanges=false){
  if(!current)return
  try{
    const prevMap=new Map(intentMap)
    const res=await api('shops/'+current.slug+'/intents')
    intents=res.intents||[]
    intentMap=new Map(intents.map(x=>[x.id,x]))
    if(typeof res.revision==='number')serverRevision=Math.max(serverRevision,res.revision)
    if(notifyChanges){
      if(customer){
        const mine=new Set(getMyIntentIds(current.slug))
        for(const it of intents){
          const prev=prevMap.get(it.id)
          if(mine.has(it.id)&&prev&&prev.status!=='ready'&&it.status==='ready'){
            notify('摊主已备好「'+it.itemName+'」，凭取货码 '+it.pickupCode+' 到摊自提')
          }
        }
      }else{
        for(const it of intents){
          if(!prevMap.has(it.id)&&it.status==='pending'){
            notify('新预约意向：'+it.nickname+' 预约「'+it.itemName+'」')
            break
          }
        }
      }
    }
    renderIntents()
  }catch{}
}
function updateIntentItemOptions(s){
  const sel=$('intentItem')
  if(!sel||!s)return
  const prev=sel.value
  const opts=s.products.map(p=>'<option value="'+esc(p.name)+'">'+esc(p.name)+'（'+(p.price?'¥'+p.price:'免费')+'）</option>').join('')+
    '<option value="到摊现选">到摊再现选好物</option>'
  sel.innerHTML=opts
  if(prev&&[...sel.options].some(o=>o.value===prev))sel.value=prev
}

function render(s,load=true){
  const switched=current?.slug!==s.slug
  if(switched){
    context=null
    $('history').replaceChildren()
    $('question').value=''
  }else if(context&&!s.products.some(p=>p.name===context.name&&p.spec===context.spec))context=null
  $('topic').textContent=context?'追问 · '+context.name:'仅依据本店登记资料'
  current=s
  revision++
  if(typeof s.revision==='number')serverRevision=Math.max(serverRevision,s.revision)
  shops.set(s.slug,s)
  document.title=s.name+' · 巷口市集'

  if(!customer){
    const nav=$('shops')
    if(nav){
      nav.replaceChildren()
      for(const t of shops.values()){
        const b=document.createElement('button')
        b.textContent=t.name
        b.setAttribute('aria-current',t.slug===s.slug)
        b.onclick=()=>{
          if(s.slug===t.slug)return
          window.saigAiChat?.close()
          storyDrafts.set(s.slug,$('shop-story').value)
          drafts.set(s.slug,read())
          render(t)
          syncUrlState(t.slug)
          syncPhoneFrame(t.slug,true)
          void loadIntents(false)
        }
        nav.append(b)
        if(t.slug===s.slug)requestAnimationFrame(()=>{nav.scrollLeft=b.offsetLeft-nav.offsetLeft-40})
      }
    }
    if(load&&$('clear')){fill(drafts.get(s.slug)||s.sentences,s.count||undefined);if(storyDrafts.has(s.slug))syncStory(storyDrafts.get(s.slug));$('clear').textContent='清空输入'}
    const custLink=$('customer')
    if(custLink)custLink.href=customerPageUrl(s.slug,false)
  }

  $('hero').innerHTML='<img class="hero-photo" src="./img/market-street.webp" alt="巷口手作市集实景"><div class="kicker">'+esc(s.subtitle)+'</div><h2>'+esc(s.name)+'</h2><p>'+esc(s.intro)+'</p>'
  $('meta').innerHTML='<span>'+icon('pin')+esc(s.location)+(s.stall?'<b>'+esc(s.stall)+'</b>':'')+'</span><span>'+icon('clock')+esc(s.hours||'出摊时间待定')+'</span><small>'+esc(s.tip)+'</small>'
  $('total').textContent='共 '+s.products.length+' 件'
  $('products').innerHTML=s.products.map((p,i)=>{
    const price=p.price?'<span class="cur">¥</span>'+p.price:'免费'
    return '<figure'+(switched?' class="reveal"':'')+'>'+productPhoto(s.theme,p.art,p.name)+'<figcaption><h3>'+esc(p.name)+'</h3><div class="detail">'+esc(p.spec)+' · '+esc(p.tag)+'</div>'+
      '<div class="offer">'+(customer?'<span class="price">'+price+'</span>':'<button class="price" aria-label="修改'+esc(p.name)+'价格与库存">'+price+icon('pen')+'</button>')+
      (customer&&!p.stock?'':'<'+(customer?'span':'button')+' class="stock '+(p.stock||'')+'">'+(stockLabels[p.stock]||'设库存')+'</'+(customer?'span':'button')+'>')+'</div></figcaption></figure>'
  }).join('')
  if(!customer)$('products').querySelectorAll('figure').forEach((el,i)=>el.querySelectorAll('button').forEach(b=>b.onclick=()=>priceEditor(i,s)))

  $('quick').replaceChildren()
  for(const {question} of s.faq){
    const b=document.createElement('button')
    b.textContent=question
    action(b,()=>ask(question))
    $('quick').append(b)
  }

  if(customer){
    updateIntentItemOptions(s)
  }else{
    syncPhoneFrame(s.slug,switched)
    void runJudgeNow(true)
  }
}

function renderJudgement(j){
  if(customer)return
  latestJudge=j
  const meta=DECISION_META[j.decision]||{cls:'warn',mini:'待核验',text:j.verdict_label||j.decision}
  const mini=$('supervisorBadge')
  if(mini){
    mini.className='judge-mini '+meta.cls
    mini.textContent=j.overridden?'人工已覆写':meta.mini
  }
  const conf=Math.round((Number(j.confidence)||0)*100)+'%'
  const source=j.model_source==='local-reasoning-engine'?'店内规则核对':'AI 建议 · 请核对'
  const catText=j.category?`${j.category.label}（¥${j.category.price_band[0]}–${j.category.price_band[1]}）`:''
  const flagsHtml=(j.risk_flags||[]).length
    ?'<div class="judge-flags">'+j.risk_flags.map(f=>'<span class="judge-flag'+(HARD_FLAGS.has(f)?'':' soft')+'">'+esc(FLAG_LABELS[f]||f)+'</span>').join('')+'</div>'
    :''
  const evHtml=(j.evidence||[]).length
    ?'<ul class="judge-evidence">'+j.evidence.map(e=>'<li>'+esc(e)+'</li>').join('')+'</ul>'
    :''
  const itemsHtml=(j.suggested_items||[]).length
    ?'<div class="judge-items">'+j.suggested_items.map(it=>{
      const cls=it.status==='price_adjust'?' adjust':it.status==='suggested_add'?' add':''
      const cur=it.current_price===null||it.current_price===undefined?'待补全':(it.current_price===0?'¥0':'¥'+it.current_price)
      const sug=Number.isFinite(it.suggested_price)?'¥'+it.suggested_price:'待定'
      const range=Array.isArray(it.price_range)?`区间 ¥${it.price_range[0]}–${it.price_range[1]}`:''
      const priceStr=it.status==='ok'
        ?`${cur}（${range}）`
        :it.status==='suggested_add'
          ?`推荐补全 ${sug}（${esc(it.spec||'')}）`
          :`${cur} → 建议 ${sug}（${range}）`
      return '<div class="judge-item'+cls+'"><span class="judge-item-name">'+esc(it.name)+'<span class="judge-item-role">'+esc(it.role||'商品')+'</span></span><span class="judge-item-price">'+esc(priceStr)+'</span>'+(it.status!=='ok'&&it.reason?'<span class="judge-item-note">'+esc(it.reason)+'</span>':'')+'</div>'
    }).join('')+'</div>'
    :''
  $('judgeBody').innerHTML=
    '<div class="judge-top"><span class="judge-badge '+meta.cls+'">'+esc(j.verdict_label||meta.text)+'</span>'+
    (j.overridden?'<span class="judge-badge human">人工已覆写</span>':'')+
    '</div>'+
    '<div class="judge-meta"><span>编号 '+esc(j.id||'—')+'</span><span>置信度 '+conf+'</span>'+(catText?'<span>品类 '+esc(catText)+'</span>':'')+'<span>来源 '+esc(source)+'</span><span>'+(j.auto_executed?'自动执行':'待摊主确认')+'</span></div>'+
    '<p class="judge-reason">'+esc(j.reasoning||'')+'</p>'+
    flagsHtml+evHtml+itemsHtml+
    (j.suggested_action?'<p class="judge-suggest">建议动作：'+esc(j.suggested_action)+'</p>':'')
  const canAdopt=Array.isArray(j.adopted_sentences)&&j.adopted_sentences.length===3&&j.decision!=='SHOP_APPROVED'
  $('adoptJudge').hidden=!canAdopt
  $('overrideJudge').hidden=!j.id
}
async function loadJudgeHistory(){
  if(customer||!$('judgeHistoryWrap'))return
  try{
    const res=await api('ai/judgements?limit=6')
    const list=res.judgements||[]
    const wrap=$('judgeHistoryWrap')
    if(!list.length){wrap.hidden=true;return}
    wrap.hidden=false
    const ovCount=res.stats?.overridden||0
    $('judgeHistoryTitle').textContent=`裁决与覆写留痕（共 ${res.stats?.total||list.length} 条${ovCount?' · 人工覆写 '+ovCount+' 条':''}）`
    $('judgeHistoryList').innerHTML=list.map(item=>{
      const lastOv=item.overrides?.at(-1)
      const tag=item.overridden?'[人工复核]':(item.model_source==='local-reasoning-engine'?'[店内核对]':'[AI 建议]')
      const ovNote=lastOv?` · 覆写理由：${lastOv.reason}`:''
      const decLabel=(DECISION_META[item.decision]?.mini)||item.decision
      return '<li><b>'+esc(item.id)+'</b> '+esc(item.shop_name||'未命名摊位')+' · '+esc(decLabel)+' '+esc(tag)+esc(ovNote)+'</li>'
    }).join('')
  }catch{}
}
async function runJudgeNow(silent=false){
  if(customer||!$('judgeBody'))return
  const seq=++judgeSeq
  const lines=read()
  const hasDraft=lines.some(v=>v.trim())
  const sameAsCurrent=current&&lines.every((v,i)=>v===(current.sentences?.[i]||''))
  const payload=sameAsCurrent
    ?{shopSlug:current.slug,shop:current,sentences:lines}
    :hasDraft
      ?{shopSlug:current?.slug||'',sentences:lines}
      :{shopSlug:current?.slug||'',shop:current}
  if(!silent)$('judgeBody').innerHTML='<p class="judge-empty">正在评估品类结构、市集定价区间与合规红线…</p>'
  try{
    const verdict=await api('ai/judge','POST',payload)
    if(seq!==judgeSeq)return
    renderJudgement(verdict)
    void loadJudgeHistory()
    if(!silent){
      if($('supervisorPanel'))$('supervisorPanel').open=true
      notify('AI 裁决完成 · '+(DECISION_META[verdict.decision]?.text||verdict.decision))
    }
  }catch(e){
    if(seq!==judgeSeq)return
    $('judgeBody').innerHTML='<p class="judge-empty">'+esc(e.message||'裁决暂不可用')+'</p>'
    if(!silent)notify(e.message)
  }
}

async function publish(url,method,data,go=false){
  const prev=current
  const saved=await api(url,method,data)
  if(current!==prev){shops.set(saved.slug,saved);return}
  if(modal.open)modal.close()
  const dirty=!go&&read().some((v,i)=>v!==prev.sentences[i])
  drafts.delete(saved.slug)
  storyDrafts.delete(saved.slug)
  render(saved,!dirty)
  if(dirty)check($('check'),read())
  syncUrlState(saved.slug)
  syncPhoneFrame(saved.slug,true)
  void loadIntents(false)
  if(!go&&$('history').childElementCount)$('history').insertAdjacentHTML('beforeend','<small>店铺已更新，以上为历史答复</small>')
  notify((go?'店铺已上线 · '+(saved.mode==='assisted'?'AI 辅助':'本地解析'):'修改已上线')+(saved.count?' · 已自动温和化 '+saved.count+' 处夸大表述':''))
  if(go&&innerWidth<=740)$('store').scrollIntoView({block:'start'})
}
function priceEditor(i,s){
  if(customer)return
  const p=s.products[i]
  const options={'':'未登记',...stockLabels}
  popup('改价与库存','<form id="offerForm"><h3>'+esc(p.name)+' · '+esc(p.spec)+'</h3><label for="newPrice">单价（元）</label><input id="newPrice" type="number" required min="0" max="999999" step="0.01" value="'+p.price+'"><label for="newStock">当前库存</label><select id="newStock">'+Object.entries(options).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join('')+'</select><button class="primary">同步到店铺和顾客端</button></form>')
  $('newStock').value=p.stock||''
  $('newPrice').select()
  action($('offerForm'),()=>{
    const patch={name:p.name,spec:p.spec}
    if(Number($('newPrice').value)!==p.price)patch.price=Number($('newPrice').value)
    if($('newStock').value!==(p.stock||''))patch.stock=$('newStock').value
    return publish('shops/'+s.slug,'PATCH',patch)
  })
}
async function openQrModal(){
  if(customer||!current)return
  const s=current
  const targetUrl=customerPageUrl(s.slug,true)
  const loopback=['localhost','127.0.0.1','[::1]','0.0.0.0']
  const parsedUrl=new URL(targetUrl)
  const res=await fetch('./api/qrcode?text='+encodeURIComponent(targetUrl))
  if(!res.ok)throw Error('生成二维码失败，请核对分享地址')
  const qr=await res.text()
  if(current!==s)return
  popup('生成摊位二维码 · '+esc(s.name),
    '<div class="saig-qr-card"><div class="qr-svg-wrap">'+qr+'</div><small>微信 / 手机浏览器扫码直达纯顾客端（仅看品、问价与预约自提）</small></div>'+
    '<div class="row formats"><button id="card" class="outline">扫码卡</button><button id="poster" class="outline">含价目表海报</button></div>'+
    '<img id="preview" alt="店铺分享图与二维码">'+
    '<div class="row"><button id="png" class="primary">保存 PNG</button><button id="svg" class="outline">下载 SVG</button></div>'+
    '<div class="row copyrow"><input id="link" aria-label="纯顾客端分享链接" readonly value="'+esc(targetUrl)+'"><button class="plain" id="copy">复制链接</button></div>'+
    '<small>'+(loopback.includes(parsedUrl.hostname)?'未检测到局域网地址，二维码仅本机可用。':'手机与电脑同一局域网或反代域名下可直接扫码体验。')+'</small>')
  let svg,name
  function choose(menu){
    svg=posterSvg(s,qr,menu)
    name=s.name+(menu?'店铺海报':'扫码卡')
    $('preview').src=imageSrc(svg)
    $('poster').setAttribute('aria-pressed',menu)
    $('card').setAttribute('aria-pressed',!menu)
  }
  choose(false)
  $('card').onclick=()=>choose(false)
  $('poster').onclick=()=>choose(true)
  action($('png'),()=>downloadPoster(svg,name,true))
  action($('svg'),()=>downloadPoster(svg,name,false))
  action($('copy'),async()=>{
    try{await navigator.clipboard.writeText(targetUrl)}
    catch{
      $('link').select()
      if(!document.execCommand('copy'))return notify('链接已选中，请手动复制')
    }
    $('copy').textContent='已复制链接'
  })
}

function setupVendorControls(){
  if(vendorReady||customer)return
  vendorReady=true
  const story=$('shop-story'),itemize=$('itemize')
  if(query.has('autodemo'))itemize.open=true
  fields.forEach(node=>{node.required=false})
  $('build').oninput=e=>{
    if(e.target===story){
      const lines=splitSentences(story.value)
      fields.forEach((node,i)=>node.value=lines[i]||'')
      check($('check'),[story.value])
    }else if(fields.includes(e.target)){
      syncStory()
      check($('check'),read())
    }
  }
  $('clear').onclick=()=>{
    if($('clear').textContent==='撤销清空'){fill($('clear').old);syncStory($('clear').story);$('clear').textContent='清空输入';return}
    $('clear').old=read();$('clear').story=story.value
    fill([])
    $('clear').textContent='撤销清空'
    story.focus()
  }
  $('reset').onclick=()=>{fill(current.sentences);$('clear').textContent='清空输入'}
  action($('build'),()=>{
    const text=story.value.trim()
    if(!text)return story.focus()
    const lines=read()
    if(itemize.open&&lines.some(line=>!line.trim()||line.length>600)){
      notify('请核对三项内容，每项填写 1–600 字')
      fields.find(node=>!node.value.trim()||node.value.length>600)?.focus()
      return
    }
    return publish('shops/generate','POST',lines.every(line=>line.trim()&&line.length<=600)
      ?{sentences:lines,brief:true}:{text,brief:true},true)
  })
  action($('runJudge'),()=>runJudgeNow(false))
  action($('adoptJudge'),async()=>{
    if(!latestJudge?.adopted_sentences)return
    fill(latestJudge.adopted_sentences)
    $('clear').textContent='清空输入'
    notify('已采纳 AI 合规与定价建议，正在重新裁决校验…')
    await runJudgeNow(false)
  })
  $('overrideJudge').onclick=()=>{
    if(!latestJudge?.id)return
    const j=latestJudge
    const defaultNext=j.decision==='SHOP_APPROVED'?'PRICE_ADJUST_NEEDED':'SHOP_APPROVED'
    const options=[
      ['SHOP_APPROVED','SHOP_APPROVED · 人工核准通过上线'],
      ['MENU_COMPLETION_SUGGESTED','MENU_COMPLETION_SUGGESTED · 建议补全菜单'],
      ['PRICE_ADJUST_NEEDED','PRICE_ADJUST_NEEDED · 退回调整定价'],
      ['REDLINE_BLOCKED','REDLINE_BLOCKED · 人工维持红线拦截']
    ]
    const presets=[
      '已现场核对实物与标价属实，准予上架',
      '已通知摊主现场调整价签与规格后再上线',
      '人工复核确认为违规内容，维持拦截不予上架'
    ]
    popup('人工一键覆写并留痕',
      '<form id="overrideForm"><p>当前裁决 <b>'+esc(j.id)+'</b>（原结论：'+esc(j.decision)+'）。覆写将写入服务端 <code>data/judge-audit.json</code> 审计台账并重启持久保留。</p>'+
      '<label for="ovDecision">覆写结论</label><select id="ovDecision">'+options.map(([v,l])=>'<option value="'+v+'"'+(v===defaultNext?' selected':'')+'>'+l+'</option>').join('')+'</select>'+
      '<label for="ovReason">人工覆写理由（2–160 字，严禁填写手机号/证件号）</label>'+
      '<div class="judge-presets">'+presets.map(p=>'<button type="button" data-preset="'+esc(p)+'">'+esc(p)+'</button>').join('')+'</div>'+
      '<textarea id="ovReason" maxlength="160" required placeholder="请说明现场核验依据或人工调整理由"></textarea>'+
      '<label for="ovOperator">复核人称谓（选填）</label><input id="ovOperator" maxlength="32" value="黎黄陂路市集督导">'+
      '<button class="primary">确认人工覆写并落盘留痕</button></form>')
    body.querySelectorAll('[data-preset]').forEach(btn=>{
      btn.onclick=()=>{$('ovReason').value=btn.dataset.preset;$('ovReason').focus()}
    })
    action($('overrideForm'),async()=>{
      const updated=await api('ai/judge/override','POST',{
        id:j.id,
        decision:$('ovDecision').value,
        reason:$('ovReason').value,
        operator:$('ovOperator').value
      })
      modal.close()
      renderJudgement(updated.judgement||updated)
      void loadJudgeHistory()
      notify('人工覆写已落盘留痕 · '+updated.decision)
    })
  }
  $('edit').onclick=()=>{
    const facts={material:'材质',ingredients:'配料',allergens:'过敏原',alcohol:'酒精说明',shelfLife:'保质期'}
    const labels={name:'店名',subtitle:'摊位副题',intro:'主理人简介',location:'位置',stall:'摊位号',hours:'出摊时间',tip:'小贴士',custom:'定制规则',care:'保养方式',returns:'退换说明',craft:'制作工艺'}
    function input(k,label,v){
      return '<label for="'+k+'">'+label+'</label><input id="'+k+'" value="'+esc(v||'')+'">'
    }
    const productFields={name:'名称',spec:'规格',tag:'标签',...facts}
    const inputs=(obj,keys,suffix)=>Object.entries(keys).map(([k,label])=>input(k+suffix,label,obj[k])).join('')
    popup('编辑店铺','<form id="details"><p>资料未确认请留空。商品单独登记的信息优先使用。</p>'+
      inputs(current,labels,'Shop')+'<details><summary>全店通用 · 材质、配料与提示</summary>'+inputs(current,facts,'Shop')+'</details>'+
      current.products.map((p,i)=>'<details><summary>'+esc(p.name)+' · '+esc(p.spec)+'</summary>'+inputs(p,productFields,i)+'</details>').join('')+
      '<div class="sticky"><div class="check" id="editing"></div><button class="primary">保存并上线</button></div></form>')
    const f=$('details')
    f.oninput=()=>check($('editing'),[...f.querySelectorAll('input')].map(el=>el.value))
    f.oninput()
    action(f,()=>{
      const values=(keys,suffix)=>Object.fromEntries(Object.keys(keys).map(k=>[k,$(k+suffix).value]))
      const data=values({...labels,...facts},'Shop')
      data.products=current.products.map((p,i)=>({...p,...values(productFields,i)}))
      return publish('shops/'+current.slug,'PUT',data)
    })
  }
  action($('qrBtn'),openQrModal)
  action($('share'),openQrModal)
  document.querySelectorAll('[data-view-mode]').forEach(btn=>{
    btn.onclick=()=>applyViewMode(btn.dataset.viewMode)
  })
}

function setupCustomerIntentControls(){
  if(!customer)return
  const form=$('intentForm')
  const toggleBtn=$('toggleIntentForm')
  const cancelBtn=$('cancelIntent')
  if(!form||!toggleBtn)return
  toggleBtn.onclick=()=>{
    form.hidden=!form.hidden
    if(!form.hidden)$('intentNickname')?.focus()
  }
  if(cancelBtn)cancelBtn.onclick=()=>{form.hidden=true}
  $('slotPills')?.querySelectorAll('[data-slot]').forEach(btn=>{
    btn.onclick=()=>{
      $('intentSlot').value=btn.dataset.slot
      $('slotPills').querySelectorAll('button').forEach(b=>b.classList.toggle('is-picked',b===btn))
    }
  })
  action(form,async()=>{
    const res=await api('shops/'+current.slug+'/intents','POST',{
      nickname:$('intentNickname').value,
      itemName:$('intentItem').value,
      slot:$('intentSlot').value,
      note:$('intentNote').value
    })
    saveMyIntentId(current.slug,res.intent.id)
    serverRevision=Math.max(serverRevision,res.revision)
    form.reset()
    form.hidden=true
    $('slotPills')?.querySelectorAll('button').forEach(b=>b.classList.remove('is-picked'))
    await loadIntents(false)
    notify('自提意向已发给摊主，取货码：'+res.intent.pickupCode)
  })
}

async function ask(question,signal){
  const q=question.trim()
  if(!q||asking)return
  const rev=revision
  asking=true
  $('chat').setAttribute('aria-busy','true')
  try{
    const reply=await api('shops/'+current.slug+'/ask','POST',{question:q,context},signal)
    if(rev!==revision)return
    context=reply.context
    $('topic').textContent=context?'追问 · '+context.name:'仅依据本店登记资料'
    const log=$('history')
    const cleaned=medicalQuestion(q)?'这件商品有医疗保健功效吗？':sanitize(q)
    const sources=reply.sources.map(x=>'<li>'+esc(x.label)+' · '+esc(x.value)+'</li>').join('')
    const refs=sources?'<details><summary>依据 '+reply.sources.length+' 项登记资料'+(reply.mode==='assisted'?' · AI 润色':'')+'</summary><ul>'+sources+'</ul></details>':''
    log.insertAdjacentHTML('beforeend','<p class="ask">'+esc(cleaned||'咨询商品功效')+'</p><p>'+esc(reply.answer)+'</p>'+refs)
    log.scrollTop=log.scrollHeight
    if(!signal&&$('question').value.trim()===q)$('question').value=''
    if(!signal)$('question').saigReadReply?.(reply.answer)
    if(reply.revision!==serverRevision)await pollSync()
    return reply.answer
  }finally{asking=false;$('chat').removeAttribute('aria-busy')}
}
if($('question'))$('question').saigAnswer=ask
action($('chat'),()=>ask($('question').value))

let refreshing=false
async function pollSync(){
  if(refreshing||document.hidden||!current)return
  refreshing=true
  try{
    const health=await api('health')
    if(typeof health.revision!=='number'||health.revision===serverRevision)return
    serverRevision=health.revision
    const latest=await api('shops/'+current.slug)
    const changed=JSON.stringify(latest.products)!==JSON.stringify(current.products)||
      latest.name!==current.name||latest.hours!==current.hours||latest.tip!==current.tip
    if(changed){
      const dirty=!customer&&read().some((v,i)=>v!==current.sentences[i])
      render(latest,!dirty)
      if(customer)notify('商品价格或库存已更新')
    }
    await loadIntents(true)
    const syncText=$('syncText')
    if(syncText)syncText.textContent='已同步 rev.'+serverRevision
  }catch{ /* 网络恢复后自动重试 */ }
  finally{refreshing=false}
}

function purgeNonCustomerDom(){
  document.body.classList.add('customer')
  document.body.classList.remove('mode-split','mode-vendor')
  for(const id of ['desk','roleBar','splitPhone','shops','qrBtn','viewbar','vendorIntents']){
    $(id)?.remove()
  }
  const card=$('intentCard')
  if(card)card.hidden=false
}

async function init(){
  const slug=query.get('shop')
  const health=await api('health')
  lan=health.lan
  serverRevision=health.revision||0
  if(!health.editor){
    customer=true
    viewMode='customer'
  }
  if(customer){
    purgeNonCustomerDom()
    setupCustomerIntentControls()
    if(slug&&!/^[a-z0-9-]+$/.test(slug))throw Error('分享链接缺少店铺编号')
    const shop=await api('shops/'+(slug||'nihuo'))
    render(shop)
    await loadIntents(false)
    setInterval(()=>{if(!asking)void pollSync()},2500)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void pollSync()})
    window.addEventListener('message',ev=>{
      if(ev.origin===location.origin&&ev.data?.type==='saig-sync')void pollSync()
    })
  }else{
    $('intentCard')?.remove()
    setupVendorControls()
    applyViewMode(viewMode)
    const data=await api('shops')
    data.forEach(s=>shops.set(s.slug,s))
    render(shops.get(slug)||data[0])
    await loadIntents(false)
    setInterval(()=>{if(!asking)void pollSync()},2500)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void pollSync()})
  }
}
init().catch(e=>{$('store').textContent=e.message})

/* ---------- SaigEnterprise Console ---------- */
;(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof location === 'undefined') return;
  var sp = new URLSearchParams(location.search);
  if (sp.get('embed') === '1') return;
  var bootEnt = function () {
    if (!window.SaigEnterprise) return;
    window.SaigEnterprise.init({
      mountSelector: 'header .bar',
      hideFloatingTrigger: true,
      csvActions: [
      { id: 'booth-ledger', label: '出摊收支流水（支持导入）', headers: ['shopSlug','type','item','amountYuan','note'], exportUrl: './api/export/booth-ledger.csv', importUrl: './api/import/booth-ledger.csv' },
      { id: 'checklist', label: '出摊物资清点表', exportUrl: './api/export/checklist.csv' }
      ]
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
