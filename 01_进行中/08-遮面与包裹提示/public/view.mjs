// Screen and test rendering share this view: one semantic HTML command workbench.
function groups(first,n){
  const extra={22:53,23:56,29:59,35:62,38:65,44:68,51:71}
  return Array.from({length:n},(_,i)=>{
    const id=first+i,a=extra[id]
    return a?[id,a,a+1,a+2]:[id]
  })
}
export const scenarios=[
  {title:'连续停留',place:'东门廊下',sets:[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16]]},
  {title:'大件携带',place:'江畔巷口',sets:groups(17,6)},
  {title:'巡游对照',place:'步行街中段',sets:groups(23,15)},
  {title:'日常通行',place:'沿江路口',sets:groups(38,15)}
]
export const comparisons=[23,29,35,38,44,51]
export const source=id=>'/samples/'+String(id).padStart(2,'0')+'.png'
// 品牌站展示层：window.StreetPlate 存在时用同场景 AI 摄影示意替换卡通样例（仅展示；检测仍读取 source() 原始合成像素）。
const plateOf=id=>{
  const n=Number(id)
  if(n>=1&&n<=16)return 'helmet'
  if(n>=17&&n<=22)return n%2?'nightbox':'nightcargo'
  if(n>=53&&n<=55)return 'cargo'
  if(n>=23&&n<=27||n>=56&&n<=58)return 'hanfu'
  if(n>=28&&n<=32||n>=59&&n<=61)return 'cosplay'
  if(n>=33&&n<=37||n>=62&&n<=64)return 'fan'
  if(n>=38&&n<=42||n>=65&&n<=67)return 'snow'
  if(n>=43&&n<=47||n>=68&&n<=70)return 'walk'
  if(n>=48&&n<=52||n>=71&&n<=73)return 'busy'
  return ''
}
const plateApi=()=>typeof window!=='undefined'&&window.StreetPlate&&typeof window.StreetPlate.url==='function'?window.StreetPlate:null
export const plated=id=>Boolean(plateApi()&&plateOf(id))
export const shown=id=>{
  const sp=plateApi(),key=sp&&plateOf(id)
  if(key)try{const u=sp.url(key);if(u)return u}catch{}
  return source(id)
}
const PLATE_NOTE='AI合成演练示意 · 场景按样例匹配，提示与时长来自合成像素参数'
export const clock=(start,i,step)=>new Date((start.split(':').reduce((s,n)=>s*60+Number(n),0)+i*step)*1000).toISOString().slice(11,19)
export const initial=()=>({page:'desk',scene:0,set:0,frames:[],pos:0,settings:false,busy:false,uploads:[],draft:[],time:'21:36:00',step:10,synced:{},ai:null,aiOpen:false})
// Identity of the frame the AI review card refers to; changes whenever the verdict must be refreshed.
export const aiKey=s=>{
  const f=s.frames?.[s.pos]
  if(s.page!=='desk'||s.scene===4||!s.state?.enabled||!f?.event||f.gate!=='inside'||s.busy)return ''
  return [s.state.version,s.scene,s.set,s.pos,f.time,f.gate,(f.findings||[]).join('+'),f.event?.event||'',f.event?.status||'',s.state.enabled].join('|')
}

const labels={pending:'待人工复核',confirm:'已确认人工核查',exclude:'已按正常装束排除',release:'已解除提示'}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const img=url=>esc(url.startsWith('/')&&!url.startsWith('/saig26/')?'.'+url:url)
const pct=v=>Math.round(100*v)+'%'
const reason=e=>e?.findings?.map(v=>v==='stay'?'全脸遮挡持续停留':'携带超大件包裹').join('、')
const when=n=>new Date(n).toLocaleString('zh-CN',{hour12:false})
const minute=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5))+(t.length>5?Number(t.slice(6,8))/60:0)

const glyphs={
  logo:'M12 2.5 4 6v5.6c0 4.6 3.3 8.3 8 9.9 4.7-1.6 8-5.3 8-9.9V6Z M8.5 12.5l2.4 2.4 4.6-5',
  lock:'M6 10.5h12v9.5H6Z M8.8 10.5V7.8a3.2 3.2 0 0 1 6.4 0v2.7 M12 14v2.6',
  time:'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Z M12 7.5V12l3 2',
  tune:'M4 7h7m4 0h5M4 17h5m4 0h7 M11 4.5v5h4v-5Z M9 14.5v5h4v-5Z',
  upload:'M4.5 15v4.5h15V15 M12 15.5V4.5 M7.5 9 12 4.5 16.5 9',
  check:'M5 12.5 9.8 17 19 7.5',close:'M6.5 6.5l11 11 M17.5 6.5l-11 11',
  more:'M9.5 6l6 6-6 6',back:'M14.5 6l-6 6 6 6',plus:'M12 5v14 M5 12h14',down:'M6 9.5l6 6 6-6',
  bell:'M5.5 16.5h13l-1.6-2.6V10a4.9 4.9 0 0 0-9.8 0v3.9Z M10 19.5c.9 1 3.1 1 4 0',
  pause:'M9 6.5v11 M15 6.5v11',scan:'M4 8.5V4h4.5 M15.5 4H20v4.5 M4 15.5V20h4.5 M15.5 20H20v-4.5 M7 12h10',
  grid:'M4 4h6.5v6.5H4Z M13.5 4H20v6.5h-6.5Z M4 13.5h6.5V20H4Z M13.5 13.5H20V20h-6.5Z',
  log:'M6 3.5h12v17H6Z M9 8h6 M9 12h6 M9 16h3.5',
  image:'M4 5h16v14H4Z M4 15.5l4.5-4.5 4 4 2.5-2.5 5 5 M15 9h.01',
  reset:'M5 12a7 7 0 1 0 2.2-5.1 M5 5.5v4h4',
  spark:'M12 4.5l1.6 4.4 4.4 1.6-4.4 1.6L12 16.5l-1.6-4.4L6 10.5l4.4-1.6Z M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z',
  alert:'M12 4.5 3.8 19h16.4Z M12 10v4 M12 16.8v.01',
  edit:'M5 19h3.5L18.5 9 15 5.5 5 15.5Z M13 7.5 16.5 11',
  send:'M4.5 12h11 M11.5 7l5 5-5 5 M19.5 5v14',
  film:'M4 5h16v14H4Z M8 5v14 M16 5v14 M4 9.5h4 M4 14.5h4 M16 9.5h4 M16 14.5h4',
  cpu:'M7 7h10v10H7Z M10 10h4v4h-4Z M9.5 4v3 M14.5 4v3 M9.5 17v3 M14.5 17v3 M4 9.5h3 M4 14.5h3 M17 9.5h3 M17 14.5h3',
  eye:'M3.5 12s3.2-5.5 8.5-5.5 8.5 5.5 8.5 5.5-3.2 5.5-8.5 5.5S3.5 12 3.5 12Z M12 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Z'
}
const icon=(name,cls='')=>`<svg class="i${cls?' '+cls:''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${glyphs[name]}"/></svg>`
function btn(key,label,{glyph='',kind='',cls='',pressed,title}={}){
  const k=['btn',kind,cls].filter(Boolean).join(' ')
  const p=pressed===undefined?'':` aria-pressed="${pressed?'true':'false'}"`
  const t=title?` aria-label="${esc(title)}" title="${esc(title)}"`:''
  return `<button type="button" class="${k}" data-act="${esc(key)}"${p}${t}>${glyph?icon(glyph):''}<span>${esc(label)}</span></button>`
}
const pill=(label,tone)=>`<span class="pill t-${tone}">${esc(label)}</span>`
const fact=(k,v,cls='')=>`<div class="fact${cls?' '+cls:''}"><dt>${esc(k)}</dt><dd class="num">${esc(v)}</dd></div>`

function segments(windows){
  const out=[]
  for(const {start,end} of windows){
    const a=minute(start),b=minute(end)
    if(a<b)out.push([a,b])
    else{out.push([a,1440]);if(b>0)out.push([0,b])}
  }
  return out
}
function gatebar(s){
  const f=s.frames[s.pos],on=s.state.enabled
  const segs=segments(s.state.windows).map(([a,b])=>`<rect class="gb-seg${on?' on':''}" x="${a}" y="0" width="${b-a}" height="12"/>`).join('')
  const mark=f?.time?`<line class="gb-mark t-${f.gate==='inside'?'amber':'sky'}" x1="${minute(f.time).toFixed(1)}" x2="${minute(f.time).toFixed(1)}" y1="0" y2="12" vector-effect="non-scaling-stroke"/>`:''
  return `<div class="gatebar"><svg class="gb" viewBox="0 0 1440 12" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="gb-track" width="1440" height="12"/>${segs}${mark}</svg>
  <div class="gb-ticks num" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div></div>`
}

function header(s){
  const {enabled,windows}=s.state
  const f=s.page==='history'?null:s.frames[s.pos]
  const tabs=[['desk','抓拍复核','scan'],['compare','正常对照','grid'],['history','复核记录','log']]
  const span=windows[0].start+' – '+windows[0].end+(windows.length>1?'  等 '+windows.length+' 段':windows[0].end<windows[0].start?'  跨夜':'')
  const gate=!enabled?['静默关闭','mute']:f?.gate==='inside'?['本帧命中时段','amber']:f?.gate==='outside'?['本帧不在时段','sky']:['等待抓拍','mute']
  return `<header class="topbar">
  <div class="brand">${icon('logo','brand-mark')}<div class="brand-text"><strong>平安街区</strong><span>遮面与包裹提示</span></div></div>
  <nav class="tabs" aria-label="值班工作区">${tabs.map(([key,label,g])=>`<button type="button" class="tab" data-act="${key}"${s.page===key?' aria-current="page"':''}>${icon(g)}<span>${label}</span></button>`).join('')}</nav>
  <div class="seat"><span class="chip">${icon('lock')}<span>本机分析</span></span><span class="seat-name">平安街区 · 审慎关注值班席</span></div>
</header>
<p class="guide" aria-description="默认静默关闭 → 值班员按需开启重点时段 → 仅提示全脸遮挡久留/超大包裹，汉服与 cosplay 零打扰"><span class="guide-tag">提示范围</span><span class="guide-text">仅关注持续全脸遮挡停留或携带超大件包裹。正常穿戴不作为提示依据。</span></p>
<section class="control" aria-label="审慎开关与时段门控">
  <button type="button" class="switch${enabled?' on':''}" role="switch" aria-checked="${enabled}" data-act="switch"><span class="track" aria-hidden="true"><span class="knob"></span></span><span class="sw-text"><strong>${enabled?'提示已开启':'提示已关闭'}</strong><small>${enabled?'仅在抓拍时间命中时提示':'默认关闭，需值班人员手动开启'}</small></span></button>
  <div class="gate">
    <div class="gate-head">${icon('time')}<span class="gate-label">生效时段</span><strong class="num gate-span">${esc(span)}</strong>${pill(gate[0],gate[1])}</div>
    ${gatebar(s)}
  </div>
  <div class="control-actions">${btn('settings','时段设置',{glyph:'tune',pressed:!!s.settings})}${s.sampleOnly?'':btn('import','本机图片验证',{glyph:'upload',kind:'primary'})}</div>
</section>`
}

function frameTone(f){
  if(!f)return 'none'
  if(f.gate!=='inside')return 'mute'
  if(f.event)return f.event.status==='pending'?'amber':'sky'
  return 'green'
}
function stage(s){
  const local=s.scene===4
  const scene=scenarios[s.scene]
  const group=local?s.uploads:scene.sets[s.set]
  const f=s.frames[s.pos]
  const photo=!local&&group[s.pos]!==undefined&&plated(group[s.pos])&&!s.algo
  const url=local?group[s.pos]?.url:group[s.pos]!==undefined?(photo?shown(group[s.pos]):source(group[s.pos])):''
  const at=i=>s.frames[i]?.time||clock(local?s.time:'21:36:00',i,local?s.step:10)
  const time=at(s.pos)
  const place=local?'本机测图':scene.place
  const meta=local?group.length+' 张 · 间隔 '+s.step+' 秒':'第 '+(s.set+1)+' / '+scene.sets.length+' 组 · '+group.length+' 帧'
  let marks=''
  if(!local&&!photo&&f?.gate==='inside'&&f.event&&f.marks?.length){
    const tone=f.event.status==='pending'?'amber':'sky'
    marks=`<svg class="overlay" viewBox="0 0 1000 600" aria-hidden="true" focusable="false">${f.marks.map(([u,v,b,d])=>{
      const x=Math.round(1000*u)-6,y=Math.round(600*v)-6,w=Math.round(1000*b)+12,h=Math.round(600*d)+12,c=Math.min(22,w/3,h/3)
      return `<g class="mark t-${tone}"><rect class="mk-box" x="${x}" y="${y}" width="${w}" height="${h}" rx="4"/><path class="mk-corner" d="M${x} ${y+c}V${y}H${x+c}M${x+w-c} ${y}H${x+w}V${y+c}M${x+w} ${y+h-c}V${y+h}H${x+w-c}M${x+c} ${y+h}H${x}V${y+h-c}"/></g>`
    }).join('')}</svg>`
  }
  const layer=!local&&group[s.pos]!==undefined&&plated(group[s.pos])
    ?`<div class="vp-layer">${btn('algo',s.algo?'切回 AI 摄影示意':'切到算法图层核对框位',{glyph:'image'})}<small>${s.algo?'算法图层：合成像素原帧 + 检出框（检测实际输入）':PLATE_NOTE}</small></div>`:''
  const view=url?`<img class="shot" src="${img(url)}" alt="${esc(place+' '+time+(photo?' AI合成演练示意':' 抓拍帧'))}"${photo?` title="${PLATE_NOTE}"`:''}>${marks}${layer}`
    :`<button type="button" class="empty" data-act="import">${icon('upload')}<strong>点击选择或拖入本地图片</strong><small>仅限合成图或经同意的自摄图片</small></button>`
  const film=group.map((item,i)=>{
    const thumb=local?item.url:shown(item),active=i===s.pos
    return `<li><button type="button" class="frame${active?' active':''}" data-act="pos-${i}"${active?' aria-current="true"':''} aria-label="查看第 ${i+1} 帧 ${esc(at(i))}"><img src="${img(thumb)}" alt=""><span class="frame-meta"><i class="fdot t-${frameTone(s.frames[i])}"></i><span class="num">${esc(at(i))}</span></span></button></li>`
  }).join('')
  return `<section class="panel stage" aria-label="抓拍画幅">
  <header class="panel-head">
    <div class="where"><span class="live t-${frameTone(f)}" aria-hidden="true"></span><strong>${esc(place)}</strong><span class="num where-time">${esc(time)}</span></div>
    <span class="where-meta num">${esc(meta)}</span>
  </header>
  <div class="vp-wrap"><figure class="viewport${local?' pixel':''}">${view}
    ${local&&url?'<figcaption class="vp-note">仅限值班席 · 本机像素化预览 · 禁止真实监控画面</figcaption>':''}
    ${s.busy&&s.state.enabled?`<div class="vp-busy" role="status"><span class="spinner" aria-hidden="true"></span><span>正在分析样例</span></div>`:''}
  </figure></div>
  <div class="strip">
    <div class="strip-label">${icon('film')}<span>${group.length>1?'帧序列':'单张抓拍'}</span><span class="num">${group.length?(s.pos+1)+' / '+group.length:'0 / 0'}</span></div>
    <ol class="film">${film}</ol>
    ${btn(local?'import':'next',local?'重新选图':'下一组',{glyph:local?'image':'more',cls:'strip-next'})}
  </div>
</section>`
}

export function explainObservation(s,text='') {
  const f=s.frames[s.pos], rule=s.state?.limits
  if (!s.state?.enabled) return '提示默认关闭，未分析画面。仅值班员可在界面开启。'
  if (s.busy || !f || !rule) return '请等待这组观察完成。'
  if (f.gate!=='inside') return '该画面不在值守时段，未进行分析。'
  if (/谁|叫什么|个人信息|人脸|身份|衣着|装束|服装|民族|宗教|危险|可疑/.test(text)) return '无法据此识别个人或判断危险性。只核对停留过程与包裹尺寸。'
  if (/派单|出警|上报|撤销|关闭|解除|确认|排除|提交/.test(text) && !/如何|为什么|怎么|依据|还差/.test(text))return '未改动开关或复核记录。请值班员核实后在本条提示上操作。'
  if (f.observation) {
    const c=f.observation.candidate
    const detail=c ? (c.kind?'检出'+c.kind+'候选。':'')+c.reason : '未发现可核对的包裹候选。'
    return detail+' 单张照片无法判断持续遮挡，不累计停留时间。'
  }
  const prefix=f.restart ? f.restart+'。' : ''
  const hints=[]
  if (f.count) {
    const remain=[f.count<rule.frames?'至少 '+(rule.frames-f.count)+' 帧':'',
      f.duration<rule.seconds?(rule.seconds-f.duration)+' 秒':''].filter(Boolean)
    hints.push(`从 ${f.started} 至 ${f.time}，连续 ${f.count} 帧，已停留 ${f.duration} 秒。`+
      (remain.length?'若持续，还需'+remain.join('且')+'。相邻采样间隔不得超过 '+rule.gap+' 秒。':'达到停留复核条件。'))
  }
  if (f.findings?.includes('load')) hints.push(`本帧另需核对包裹轮廓，面积比约 ${pct(f.area)}，相对体积估算 ${f.volume.toFixed(2)}。请核对是否为正常搬运。`)
  if (!hints.length) hints.push('当前没有持续遮挡或超大包裹依据，未生成提示。')
  const advice=s.ai?.key===aiKey(s)&&s.ai.suggested_action
  return prefix+hints.join('')+(advice && text?advice:'')
}
function result(s){
  const f=s.frames[s.pos]||{},e=f.event,gate=f.gate
  const off=!s.state.enabled,out=gate==='outside',halt=off||out||!gate
  const active=!halt&&e,load=!!f.area
  const pending=active&&e.status==='pending',policy=s.state.limits
  const tone=halt?'mute':pending?'amber':active?'sky':'green'
  const title=s.busy&&s.state.enabled?'正在分析样例':off?'提示功能已关闭':out?'不在生效时段':!gate?'等待本地图片':active?'人工关注提示 · '+labels[e.status]:'未产生提示'
  const status=halt?'已暂停':pending?'需人工复核':active?'复核已记录':'无提示'
  const summary=off?'开关关闭期间不分析，不生成提示。':out?'此抓拍时间不在已保存的时段内。':!gate?'仅使用授权的非监控图片。':active?reason(e)+(f.observation?'。'+explainObservation(s):''):explainObservation(s)
  const facts=!halt&&f.observation&&!load?[['包裹候选',f.observation.candidate?.kind||'待核对'],['持续遮挡','无法判断']]:(load?[['包裹面积比',pct(f.area)],['相对体积估算',f.volume.toFixed(2)]]:[['连续停留',halt?'—':f.duration+' 秒'],['连续遮挡帧',halt?'—':f.count+' 帧']])
  const glyph=halt?'pause':active?(pending?'alert':'bell'):'check'
  let actions=''
  if(active){
    if(e.status==='pending'){
      actions=btn('confirm','确认人工核查',{glyph:'check',kind:'primary',cls:'wide'})+
        `<div class="pair">${btn('exclude','人工排除提示',{glyph:'close'})}${btn('release','解除提示',{glyph:'reset'})}</div>`
    }else if(e.status==='confirm'){
      const synced=(s.synced?.[e.event]||s.state.boardReceipts?.[e.event])?.pushedToBoard
      actions=`<p class="saved t-${synced?'green':'sky'}">${icon(synced?'check':'log')}<span>${synced?'已同步 #10 看板（仅供人工关注，不自动派警）':'人工记录已保存 · '+labels[e.status]}</span></p>`+
        (s.scene===4?'':synced?'':btn('sync10',s.synced?.[e.event]?'重试同步关注记录至 #10 看板':'同步关注记录至 #10 看板',{glyph:'send',kind:'primary',cls:'wide'}))+
        `<div class="pair">${btn('exclude','人工排除提示',{glyph:'close'})}${btn('release','解除提示',{glyph:'reset'})}</div>`
    }else{
      actions=`<p class="saved t-green">${icon('check')}<span>人工记录已保存 · ${labels[e.status]}</span></p>`+
        (e.status!=='release'?btn('release','解除提示',{glyph:'reset',cls:'wide'}):'')
    }
    actions+=btn('history','查看复核记录',{glyph:'log',kind:'ghost',cls:'wide'})
  }else{
    actions=`<div class="rules"><h3>提示规则</h3><ul><li>全脸遮挡，连续 ${policy.frames} 帧且停留满 ${policy.seconds} 秒</li><li>人体旁侧携带超大件包裹</li></ul><p>仅提示人工复核，系统不自动处置。</p></div>`
  }
  return `<section class="panel verdict t-${tone}" aria-label="本帧研判" aria-live="polite">
  <header class="panel-head"><h2>本帧研判</h2>${pill(status,tone)}</header>
  <div class="headline">${icon(glyph,'hl-icon')}<div><strong>${esc(title)}</strong><p>${esc(summary)}</p></div></div>
  <dl class="facts">${facts.map(([k,v])=>fact(k,v)).join('')}${fact('抓拍时刻',f.time||'—')}${fact('生效条件',off?'未开启':out?'时段外':gate?'时段内':'待核对')}</dl>
    <div class="actions">${actions}</div>
</section>`
}

const decisions=['确认常规搬运排除','确认正常装束排除','维持人工关注','建议解除提示','AI 建议有误，待复核']
function aiCard(s){
  const key=aiKey(s),ai=s.ai&&s.ai.key===key?s.ai:null
  if(!key)return ''
  const head=`<header class="panel-head"><h2>${icon('spark')}<span>复核建议</span></h2><span class="src">${esc(s.frames[s.pos].time)}</span></header>`
  if(!ai||ai.loading||ai.error){
    const text=s.busy?'等待帧序列分析完成':!key?'选择抓拍帧后生成复核建议':ai?.error?'AI 复核建议暂不可用，请以人工判断为准':'正在核对观测条件'
    return `<section class="panel ai${ai?.error?'':' pending'}" aria-label="复核建议" aria-live="polite">${head}<div class="ai-wait">${ai?.error?icon('alert'):'<span class="spinner" aria-hidden="true"></span>'}<span>${text}</span></div><div class="skeleton" aria-hidden="true"><i></i><i></i><i></i></div></section>`
  }
  const d=String(ai.decision||'')
  const tone=d==='REVIEW_DUAL_CUE_PRIORITY'?'red':d.startsWith('REVIEW_')?'amber':d==='NO_CUE_PASS'?'green':'sky'
  const start=s.frames.findIndex(frame=>frame.time===s.frames[s.pos]?.started)
  const label=String(ai.verdict_label||'').replace(/^AI 研判建议：/,'')
  const f=s.frames[s.pos]
  const ov=ai.override&&(ai.override.event||'')===(f?.event?.event||'')?ai.override:null
  const form=s.aiOpen?`<div class="ov-form">
    <label class="field"><span>覆写结论</span><select id="ovDecision" data-keep>${decisions.map(v=>`<option value="${esc(v)}">${esc(v==='确认正常装束排除'?'核对后排除停留提示':v)}</option>`).join('')}</select></label>
    <label class="field"><span>覆写依据</span><textarea id="ovReason" data-keep rows="3" maxlength="200" placeholder="例如：人工核查为商户正常物料搬运"></textarea></label>
    ${btn('override','提交覆写并留痕',{glyph:'check',kind:'primary',cls:'wide'})}
  </div>`:''
  return `<section class="panel ai t-${tone}" aria-label="复核建议" aria-live="polite">${head}
  <p class="ai-label">${pill(d.startsWith('REVIEW_')?'建议人工复核':d==='NO_CUE_PASS'?'暂无提示':'未触发提示',tone)}<span>${esc(label)}</span></p>
  ${start>=0&&start<s.pos?btn('pos-'+start,'对照起始帧 · '+f.started,{glyph:'time',kind:'ghost',cls:'wide'}):''}
  <p class="ai-reason">${esc(ai.reasoning||'')}</p>
  ${ai.evidence?.length?`<ul class="chips">${ai.evidence.map(v=>`<li>${esc(v)}</li>`).join('')}</ul>`:''}
  ${ai.suggested_action?`<p class="ai-next">${icon('more')}<span>${esc(ai.suggested_action)}</span></p>`:''}
  <p class="ai-foot"><span>${icon('eye')}${ai.model_source==='local-reasoning-engine'?'按本帧观测核对':'含 AI 建议'} · 须人工复核</span></p>
  ${ov?`<div class="ov-record">${icon('edit')}<div><strong>已记录 · ${esc(ov.decision==='确认正常装束排除'?'核对后排除停留提示':ov.decision)}</strong><small>${esc(ov.reason)} · <span class="num">${esc(when(ov.at))}</span></small></div></div>`:''}
  ${btn('aiform',s.aiOpen?'收起人工覆写':'人工覆写建议',{glyph:s.aiOpen?'down':'edit',kind:'ghost',cls:'wide',pressed:!!s.aiOpen})}
  ${form}
</section>`
}

function settings(s){
  const rows=s.draft.map(({start,end},i)=>`<li class="win-row">
    ${btn('start-'+i,start,{glyph:'time',cls:'time-btn num',title:'开始时间 '+start})}<span class="dash" aria-hidden="true">–</span>${btn('end-'+i,end,{glyph:'time',cls:'time-btn num',title:'结束时间 '+end})}
    ${s.draft.length>1?`<button type="button" class="icon-btn" data-act="remove-${i}" aria-label="移除时段" title="移除时段">${icon('close')}</button>`:''}
  </li>`).join('')
  return `<section class="panel settings" aria-label="特定时段设置">
  <header class="panel-head"><h2>${icon('tune')}<span>特定时段设置</span></h2><button type="button" class="icon-btn" data-act="close" aria-label="关闭面板" title="关闭面板">${icon('close')}</button></header>
  <div class="win-cols" aria-hidden="true"><span>开始时间</span><span>结束时间</span></div>
  <ol class="win-list">${rows}</ol>
  ${s.draft.length<4?btn('add','添加时段',{glyph:'plus',kind:'ghost',cls:'wide dashed'}):''}
  <ul class="notes"><li>按抓拍时间判断，含起点、不含终点。</li><li>支持跨夜，最多 4 段，不能重叠或覆盖全天。</li></ul>
  ${btn('apply','保存并生效',{glyph:'check',kind:'primary',cls:'wide'})}
  <p class="saved t-sky">${icon('lock')}<span>保存时段不会自动打开提示开关。服务重启后开关恢复关闭。</span></p>
</section>`
}

function scenes(s){
  return `<nav class="scenes" aria-label="场景切换">${scenarios.map(({title,sets,place},i)=>{
    const on=i===s.scene
    return `<button type="button" class="scene${on?' active':''}" data-act="scene-${i}" aria-pressed="${on}"><img src="${img(shown(sets[0][0]))}" alt=""><span class="scene-text"><strong>${title}</strong><small class="num">${place} · ${sets.length} 组</small></span>${icon('more','scene-go')}</button>`
  }).join('')}</nav>`
}

function compare(s){
  const active=s.frames.filter(f=>f.gate==='inside')
  const total=active.filter(f=>f.event).length
  const head=active.length===comparisons.length?comparisons.length+' 张对照   /   '+total+' 条提示':!s.state.enabled?'提示已关闭，尚未分析':'时段内已测 '+active.length+' / '+comparisons.length
  return `<section class="page compare" aria-label="正常穿戴对照">
  <header class="page-head"><div><h1>正常穿戴对照</h1><p>巡游和日常通行均为正常对照。仅检查遮挡停留和大件携带。</p></div><span class="pill keep t-${total?'amber':active.length===6?'green':'mute'} num">${head}</span></header>
  <ol class="cmp-grid">${comparisons.map((id,i)=>{
    const f=s.frames[i]
    const [label,tone]=f?.gate==='inside'?f.event?['待人工复核','amber']:['零提示','green']:s.busy?['分析中','sky']:['未生效','mute']
    return `<li class="cmp"><figure><img src="${img(shown(id))}" alt="对照 0${i+1} ${plated(id)?'AI合成演练示意':'合成样例'}"${plated(id)?` title="${PLATE_NOTE}"`:''}><figcaption><strong>对照 0${i+1}</strong><span class="num">${esc(f?.time||'—')}</span>${pill(label,tone)}</figcaption></figure></li>`
  }).join('')}</ol>
</section>`
}

function history(s){
  const rows=s.state.events,page=s.offset||0,pages=Math.max(1,Math.ceil(rows.length/5))
  const list=rows.slice(page,page+5).map((e,i)=>{
    const review=e.actions.map(r=>labels[r.action]+' '+when(r.at)).join('  →  ')
    const tone=e.status==='pending'?'amber':e.status==='confirm'?'sky':e.status==='release'?'mute':'green'
    const synced=(s.synced?.[e.event]||s.state.boardReceipts?.[e.event])?.pushedToBoard
    return `<li class="log-row">
    <div class="log-main"><span class="log-time num">抓拍 ${esc(e.time)}</span><strong>${esc(reason(e))}</strong>${pill(labels[e.status],tone)}</div>
    <p class="log-trail num">生成于 ${esc(when(e.created))}${review?'  ·  '+esc(review):''}</p>
    <div class="log-acts">${e.status==='pending'?btn('confirm-'+i,'确认人工核查',{glyph:'check',kind:'primary'}):''}${e.status==='confirm'&&s.state.sampleIds?.includes(e.event)?btn('sync10-'+i,synced?'已同步关注记录至 #10 看板':'同步关注记录至 #10 看板',{glyph:'send',kind:synced?'ghost':''}):''}${['pending','confirm'].includes(e.status)?btn('exclude-'+i,'人工排除提示',{glyph:'close'}):''}${e.status!=='release'?btn('release-'+i,'解除提示',{glyph:'reset'}):''}</div>
  </li>`
  }).join('')
  const ovs=(s.state.overrides||[]).slice(0,6)
  return `<section class="page history" aria-label="人工复核记录">
  <header class="page-head"><div><h1>人工复核记录</h1><p class="num">共 ${rows.length} 条 · 保留抓拍时间与人工操作，不存原图</p></div>
    <div class="pager">${page?btn('prevLog','上一页',{glyph:'back'}):''}<span class="num">${Math.floor(page/5)+1} / ${pages}</span>${page+5<rows.length?btn('nextLog','下一页',{glyph:'more'}):''}</div></header>
  ${rows.length?`<ol class="log">${list}</ol>`:`<div class="blank">${icon('log')}<span>暂无提示记录</span></div>`}
  ${ovs.length?`<section class="ov-log" aria-label="AI 建议人工覆写留痕"><h2>${icon('edit')}<span>AI 建议人工覆写留痕</span></h2><ol>${ovs.map(o=>`<li><span class="num ov-id">人工意见</span><strong>${esc(o.decision)}</strong><span class="ov-reason">${esc(o.reason)}</span><span class="num ov-at">${esc(when(o.at))}</span></li>`).join('')}</ol></section>`:''}
</section>`
}

export function render(s){
  const body=s.error?`<section class="panel load-error" role="alert"><h2>未能完成当前序列</h2><p>${esc(s.error)}</p>${btn('retry','重试',{glyph:'reset'})}</section>`:s.page==='compare'?compare(s):s.page==='history'?history(s):
    `<div class="desk"><div class="main-col">${scenes(s)}${stage(s)}</div><aside class="side" aria-label="研判与操作">${s.settings?settings(s):result(s)+aiCard(s)}</aside></div>`
  return `<div class="app${s.busy?' is-busy':''}" data-page="${s.page}">${header(s)}<div class="content">${body}</div></div>`
}
