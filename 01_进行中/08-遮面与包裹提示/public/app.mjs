window.addEventListener('drop',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
import {aiKey,clock,explainObservation,initial,render,scenarios,source,comparisons} from './view.mjs'

// opts.ai enables the optional POST /api/ai/judge review card (browser only; unit tests stay deterministic).
export function workbench(request,draw,opts={}){
  const s=initial()
  s.sampleOnly=!!opts.sampleOnly
  let generation=0,judgeTimer
  const paint=()=>{draw(render(s),s);queueJudge()}
  function queueJudge(){
    if(!opts.ai||s.busy)return
    const key=aiKey(s)
    if(!key||s.ai?.key===key)return
    clearTimeout(judgeTimer)
    judgeTimer=setTimeout(()=>judge(key),120)
  }
  async function judge(key){
    if(s.busy||key!==aiKey(s)||s.ai?.key===key)return
    const f=s.frames[s.pos]
    s.ai={key,loading:true}
    draw(render(s),s)
    try{
      const verdict=await request('/api/ai/judge',{token:f.token,version:s.state.version,event:f.event.event})
      if(aiKey(s)===key&&s.ai?.key===key)s.ai={key,...verdict}
    }catch{if(aiKey(s)===key&&s.ai?.key===key)s.ai={key,error:true}}
    paint()
  }
  async function run(){
    const current=++generation
    clearTimeout(judgeTimer)
    s.ai=null;s.aiOpen=false;s.error='' 
    s.busy=true
    s.frames=[]
    const compare=s.page==='compare',local=s.scene===4&&!compare
    const group=compare?comparisons:local?s.uploads:scenarios[s.scene].sets[s.set]
    s.pos=0
    paint()
    let token=''
    try{
      for(const [i,item] of group.entries()){
        const time=clock(local?s.time:'21:36:00',i,local?s.step:10)
        if(!s.state.enabled){
          s.frames.push({time,gate:'off',findings:[],marks:[],ms:0})
          if(!compare)s.pos=i
          continue
        }
        const data=String(item).padStart(2,'0')
        if(current!==generation)return
        const response=await request('/api/frame',data,{'content-type':'text/plain','x-time':time,...(local?{}:{'x-sample':String(item).padStart(2,'0')}),'x-prev':compare?'':token,'x-version':s.state.version})
        if(current!==generation)return
        token=response.token||''
        s.frames.push(response)
        if(!compare)s.pos=i
        paint()
      }
      if(s.frames.some(f=>f.event)){
        const fresh=await request('/api/state')
        if(current!==generation)return
        if(fresh.version!==s.state.version){s.state=fresh;return run()}
        s.state=fresh
        for(const f of s.frames)if(f.event)f.event=fresh.events.find(e=>e.event===f.event.event)
      }
    }catch(error){
      if(current!==generation)return
      s.frames=[];s.pos=0
      s.error=/[\u4e00-\u9fff]/.test(error.message)&&!/[a-z]{3,}/i.test(error.message)?error.message:'请检查本机服务后重新读取。'
    }finally{
      if(current===generation){s.busy=false;paint()}
    }
  }
  async function sync(){
    const epoch=generation
    const fresh=await request('/api/state')
    if(epoch!==generation)return
    const changed=s.state?.version!==fresh.version
    s.state=fresh
    if(changed){
      generation++
      s.busy=false
      s.frames=[]
      s.settings=false
      if(s.page!=='history')return run()
    }
    for(const f of s.frames)if(f.event)f.event=s.state.events.find(e=>e.event===f.event.event)
    paint()
  }
  async function action(key,payload){
    const [op,arg]=key.split('-'),i=Number(arg)
    if(s.busy&&op!=='switch')return
    if(op==='retry'){
      s.state=await request('/api/state')
      return run()
    }
    s.error=''
    if(op==='switch'||op==='apply'){
      generation++
      const data=op==='switch'?{enabled:!s.state.enabled}:{windows:s.draft}
      try{s.state=await request(op==='switch'?'/api/switch':'/api/windows',{...data,version:s.state.version})}
      finally{s.busy=false}
      s.settings=false
      if(s.page!=='history')return run()
    }else if(op==='settings'){
      if(s.page!=='desk'){s.page='desk';await run()}
      s.settings=!s.settings
      s.draft=structuredClone(s.state.windows)
    }else if(op==='close')s.settings=false
    else if(op==='add'){
      const start=['12:00','08:00','15:00','17:00'].find(t=>!s.draft.some(w=>w.start===t))
      if(start&&s.draft.length<4)s.draft.push({start,end:String(Number(start.slice(0,2))+1).padStart(2,'0')+':00'})
    }else if(op==='remove')s.draft.splice(i,1)
    else if(op==='start'||op==='end')s.draft[i][op]=payload
    else if(op==='history'){
      s.offset=0;s.page=op;s.settings=false;s.state=await request('/api/state')
    }else if(op==='prevLog')s.offset-=5
    else if(op==='nextLog')s.offset+=5
    else if(op==='desk'||op==='compare'){s.page=op;s.settings=false;return run()}
    else if(op==='scene'||op==='next'){
      s.set=op==='next'?(s.set+1)%scenarios[s.scene].sets.length:0
      if(op==='scene')s.scene=i
      s.settings=false
      return run()
    }else if(op==='local'){
      if(s.sampleOnly)throw Error('当前仅开放合成样例')
      Object.assign(s,{page:'desk',scene:4,set:0,settings:false,...payload})
      return run()
    }else if(op==='pos'){if(!s.frames[i])return;s.pos=i;s.aiOpen=false}
    else if(['confirm','exclude','release'].includes(op)){
      const event=(s.page==='history'?s.state.events[s.offset+i]:s.frames[s.pos].event).event
      s.state=await request('/api/review',{event,action:op,version:s.state.version})
      for(const f of s.frames)if(f.event?.event===event)f.event=s.state.events.find(e=>e.event===event)
    }else if(op==='aiform')s.aiOpen=!s.aiOpen
    else if(op==='override'){
      const decision=String(payload?.decision||'').trim(),why=String(payload?.reason||'').trim()
      if(decision.length<2||why.length<2)throw Error('请选择覆写结论，并填写至少 2 个字的覆写依据')
      const ev=s.frames[s.pos]?.event
      const key=aiKey(s)
      if(!key||!ev||s.ai?.key!==key)throw Error('请重新核对当前帧')
      const res=await request('/api/ai/override',{decision,reason:why,event:ev.event,token:s.frames[s.pos].token,version:s.state.version,status:ev.status})
      if(key!==aiKey(s))return
      if(s.ai)s.ai={...s.ai,override:res.override}
      s.aiOpen=false
      s.lastOverride=res.override
    }else if(op==='sync10'){
      const ev=s.page==='history'?s.state.events[s.offset+i]:s.frames[s.pos].event
      if(ev&&ev.status==='confirm'){
        const res=await request('/api/sync-board',{event:ev.event,version:s.state.version})
        s.synced={...s.synced,[ev.event]:res}
        s.lastSync=res
      }
    }
    paint()
  }
  return {s,sync,action}
}

async function http(path,value,headers){
  const opts=value===undefined?{}:{method:'POST',headers:headers||{'content-type':'application/json'},body:headers?value:JSON.stringify(value)}
  // Relative URLs keep the workbench usable behind a sub-path reverse proxy.
  const res=await fetch(path.startsWith('/')&&!path.startsWith('/saig26/')?'.'+path:path,opts)
  if(!res.ok)throw Error((await res.json().catch(()=>({}))).error||'请求失败，请稍后重试')
  return path.endsWith('.png')?res.blob():res.json()
}

async function convert(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>16*1024*1024)throw Error('仅接受 16 MB 以内的 PNG、JPEG 或 WebP 图片')
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false})
  const scale=Math.min(1,1000/Math.max(bitmap.width,bitmap.height))
  canvas.width=Math.max(1,Math.round(bitmap.width*scale))
  canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  const bytes=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  const aspect=canvas.width/canvas.height
  canvas.width=Math.round(72*Math.min(1,aspect))
  canvas.height=Math.round(72*Math.min(1,1/aspect))
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  return {bytes,url:canvas.toDataURL()}
}

if(typeof document!=='undefined'){
  const el=id=>document.getElementById(id)
  const screen=el('screen'),dialog=el('editor')
  // Re-rendering replaces the screen; keep typed override text, focus and filmstrip scroll stable.
  let last=''
  function draw(html,s){
    screen.dataset.ready=s.busy?'no':'yes'
    screen.dataset.gate=s.state?.enabled&&!s.busy&&s.page==='desk'&&s.scene!==4&&s.frames[s.pos]?.gate==='inside'?'on':'off'
    screen.dataset.page=s.page
    screen.setAttribute('aria-busy',s.busy?'true':'false')
    if(html===last)return
    last=html
    const kept={}
    for(const n of screen.querySelectorAll('[data-keep]'))kept[n.id]=n.value
    const a=document.activeElement,inside=a&&a!==screen&&screen.contains(a)
    const focusId=inside&&a.id,focusAct=inside&&a.dataset?.act
    let range=null
    try{if(inside&&typeof a.selectionStart==='number')range=[a.selectionStart,a.selectionEnd]}catch{}
    const strip=screen.querySelector('.film')?.scrollLeft||0
    screen.innerHTML=html
    for(const [id,v] of Object.entries(kept)){const n=el(id);if(n)n.value=v}
    const film=screen.querySelector('.film')
    if(film){
      film.scrollLeft=strip
      const cur=film.querySelector('.frame.active')
      if(cur&&(cur.offsetLeft<film.scrollLeft||cur.offsetLeft+cur.offsetWidth>film.scrollLeft+film.clientWidth))film.scrollLeft=Math.max(0,cur.offsetLeft-12)
    }
    if(inside){
      const n=focusId?el(focusId):focusAct?screen.querySelector('[data-act="'+CSS.escape(focusAct)+'"]'):null
      if(n){n.focus({preventScroll:true});if(range&&n.setSelectionRange)try{n.setSelectionRange(...range)}catch{}}
    }
  }
  const sampleOnly=el('pictures').disabled
  const {s,sync,action}=workbench(http,draw,{ai:true,sampleOnly})
  function connectQuestion(){
    const input=screen.querySelector('.saig-alert-question :is(input,textarea)')
    if(input)input.saigAnswer=text=>explainObservation(s,text)
  }
  new MutationObserver(connectQuestion).observe(screen,{childList:true,subtree:true})
  connectQuestion()
  let files=[],editing,timer
  function toast(msg){
    el('toast').textContent=msg;el('toast').hidden=false
    clearTimeout(timer);timer=setTimeout(()=>el('toast').hidden=true,3700)
  }
  function selected(items){
    files=[...items].sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}))
    el('selected').textContent=files.length?'已选 '+files.length+' 张，按文件名自然排序。':'最多 12 张，按文件名自然排序。同一机位按时间顺序命名。'
  }
  function edit(key){
    editing=key
    const local=key==='import',[field,n]=key.split('-')
    el('message').textContent=''
    el('caption').textContent=local?'本机图片验证':'编辑生效时段'
    el('drop').hidden=!local
    el('field').textContent=local?'首帧抓拍时间':field==='start'?'开始时间':'结束时间'
    el('instant').step=local?1:60
    el('instant').value=local?new Date().toTimeString().slice(0,8):s.draft[n][field]
    el('interval').disabled=!local
    el('pictures').value=''
    selected([])
    dialog.showModal()
  }
  let writing=false
  async function dispatch(key,value){
    if(writing)return
    const write=/^(apply|switch|confirm|exclude|release|override|sync10)(-|$)/.test(key)
    if(write)writing=true
    try{
      await action(key,value)
      if(/^sync10(?:-|$)/.test(key)&&s.lastSync?.message)toast(s.lastSync.message)
      if(key==='override'&&s.lastOverride)toast('人工复核意见已记录')
      // On narrow screens the side panel sits below the stage; bring the opened settings into view.
      const panel=key==='settings'&&s.settings&&screen.querySelector('.settings')
      if(panel){const r=panel.getBoundingClientRect();if(r.top>innerHeight-80||r.bottom<0)panel.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
    }catch(error){
      toast(key==='apply'?'请检查时段，不能相同、重叠或覆盖全天。':error.message)
      if(key!=='override')await sync().catch(()=>{})
    }finally{if(write)writing=false}
  }
  const decision=el('decision')
  function ask(key){
    if(writing||decision.open)return
    const [kind,n]=key.split('-')
    const row=()=>s.page==='history'?s.state.events[s.offset+Number(n)]:s.frames[s.pos]?.event
    const event=row()
    if(!event)return
    const title={confirm:'确认人工核查',release:'解除提示',exclude:'记录人工排除',sync10:'同步关注记录'}[kind]
    el('decisionTitle').textContent=title
    el('decisionCue').textContent=event.time+' · '+event.findings.map(f=>f==='load'?'携带超大件包裹':'全脸遮挡持续停留').join('、')
    el('decisionEffect').textContent=kind==='sync10'?'仅传递这条已复核合成记录的时刻与提示摘要，不转发图片，不自动派巡。':kind==='confirm'?'确认需要进一步人工核实。此操作不会移交看板或自动派巡。':'记录本次人工操作，保留已有复核记录。'
    const img=screen.querySelector('.viewport img.shot')
    const prev=el('decisionPreview')
    prev.hidden=!img
    if(img)prev.src=img.src
    else prev.removeAttribute('src')
    const yes=el('decisionYes')
    yes.textContent=title
    yes.onclick=()=>{
      decision.close()
      if(row()?.event!==event.event||row()?.status!==event.status)return toast('记录已变化，请重新核对')
      dispatch(key)
    }
    decision.showModal()
  }
  el('decisionNo').onclick=()=>decision.close()
  // A repaint between press and release swaps the button, so the browser retargets the click to #screen.
  // Recover the pressed control when the pointer is released over an equivalent one.
  let pressed=null
  screen.addEventListener('pointerdown',e=>{pressed=e.target.closest('[data-act]')?.dataset.act||null})
  function activate(e){
    let key=e.target.closest('[data-act]')?.dataset.act
    if(!key&&pressed&&e.detail>0){
      const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-act]')?.dataset.act
      if(over===pressed)key=pressed
    }
    pressed=null
    if(!key||s.busy&&key!=='switch')return
    if(key==='import'&&sampleOnly)return
    if(key==='algo'){s.algo=!s.algo;draw(render(s),s);return}
    if(/^(confirm|release|exclude|sync10)(-|$)/.test(key))return ask(key)
    if(key==='import'||/^(start|end)-/.test(key))edit(key)
    else if(key==='override')dispatch(key,{decision:el('ovDecision')?.value,reason:el('ovReason')?.value})
    else dispatch(key)
  }
  screen.addEventListener('click',activate)
  // Arrow keys step through the frame sequence when no field or dialog has focus.
  document.addEventListener('keydown',e=>{
    if(dialog.open||decision.open||s.busy||s.page!=='desk'||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.target.closest?.('input,textarea,select,[contenteditable]'))return
    const n=s.scene===4?s.uploads.length:scenarios[s.scene].sets[s.set].length
    const step=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0
    if(!step||n<2)return
    const next=s.pos+step
    if(next<0||next>=n||!s.frames[next])return
    e.preventDefault()
    dispatch('pos-'+next)
  })
  el('cancel').onclick=()=>dialog.close()
  el('pictures').onchange=e=>selected(e.target.files)
  document.addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('dragging')})
  document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dragging')})
  document.addEventListener('drop',e=>{
    e.preventDefault();document.body.classList.remove('dragging')
    if(sampleOnly||decision.open||s.busy||dialog.open&&editing!=='import')return
    if(!dialog.open)edit('import')
    selected(e.dataTransfer.files)
  })
  el('editForm').onsubmit=async e=>{
    e.preventDefault()
    const t=el('instant').value
    if(editing!=='import'){dialog.close();return dispatch(editing,t.slice(0,5))}
    if(!files.length||files.length>12){el('message').textContent='请选 1 至 12 张图片。';return}
    el('submit').disabled=true
    try{
      const uploads=[]
      for(const file of files)uploads.push(await convert(file))
      if(!dialog.open)return
      dialog.close()
      await dispatch('local',{uploads,time:t.length===5?t+':00':t,step:Number(el('interval').value)})
      files=[];el('pictures').value=''
    }catch{el('message').textContent='无法读取图片，请使用有效的 PNG、JPEG 或 WebP（每张 ≤16 MB）。'}
    finally{el('submit').disabled=false}
  }
  function load(){
    sync().catch(()=>{
      last=''
      screen.innerHTML='<section class="panel load-error" role="alert"><h2>暂时无法读取值班记录</h2><p>请检查本机连接，重试后将重新核对提示开关。</p><button type="button" class="btn">重新连接</button></section>'
      screen.querySelector('button').onclick=load
      screen.setAttribute('aria-busy','false')
    })
  }
  window.addEventListener('focus',()=>{if(!dialog.open&&!decision.open&&!s.busy&&!writing&&s.state&&!s.settings)load()})
  load()
}

// 仅在展厅未注入对话时加载同站作品导览，分屏里的子页面共用外层入口。
if (typeof window !== 'undefined' && window.self === window.top &&
    window.location?.pathname?.startsWith('/saig26/') &&
    new URLSearchParams(window.location.search).get('embed') !== '1') {
  const mountExhibitGuide = () => {
    if (document.querySelector('script[src*="/saig26/ai-chat.js"]')) return;
    import('../../../ai-chat-profiles.js?v=20261219i').then(() => window.SAIG_CHAT_PROFILES.installGuide()).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountExhibitGuide, { once: true });
  else mountExhibitGuide();
}
