import { api } from '../core.js'
import { INPUT_SIZE, letterboxMeta, planTiles, smoothBoxes } from './measure.mjs'

const panel=document.querySelector('#view-street')
const $=id=>panel.querySelector('#st-'+id)
let stream, worker, timer, ready=false, busy=false, epoch=0, last=[], samples=0, source, chosen='bagong', latest, tileMs=0, lastTileCount=1, inputSize=INPUT_SIZE, showBoxes=true, showHeat=false, pendingReset=false
const frame=document.createElement('canvas')
frame.width=frame.height=INPUT_SIZE
const ctx=frame.getContext('2d',{willReadFrequently:true})
const heatCanvas=document.createElement('canvas')
const heatCtx=heatCanvas.getContext('2d',{willReadFrequently:true})
const status=text=>{$('status').textContent=text}
const options=entries=>Object.entries(entries).map(([value,name])=>`<option value="${value}">${name}</option>`).join('')
function mount(){
  panel.innerHTML=`<div class="st-grid">
    <div class="panel st-left">
      <div class="panel-head"><h2 id="st-title">巴公房子 · 晴日</h2><span id="st-controls" hidden><time id="st-clock"></time><button class="btn" id="st-toggle">暂停</button></span><span class="st-tools"><button class="btn" id="st-heat" aria-pressed="false">热力层</button><button class="btn" id="st-box" aria-pressed="true">隐藏标注</button></span></div>
      <div class="st-stage"><div class="st-media" id="st-media">
        <img id="st-image" alt="AI 合成的武汉街景演练图"><video id="st-video" loop playsinline muted autoplay hidden></video><canvas id="st-overlay"></canvas>
      </div><b id="st-label">AI 生成 · 合成演练</b></div>
      <div class="st-readings"><div>行人<strong id="st-person">—</strong></div><div>车辆<strong id="st-vehicle">—</strong></div><div>随身物品<strong id="st-item">—</strong></div><div>已分析帧数<strong id="st-samples">—</strong></div></div>
      <div class="st-line"><span id="st-status" role="status"></span><button class="btn" id="st-retry" hidden>重新加载</button></div>
    </div>
    <aside class="st-rail">
      <div class="panel" id="st-clips" hidden><h2>动态演练视频</h2></div>
      <div class="panel"><h2>摄像头连续分析</h2>
        <p>请先征得入镜者同意。画面仅在本机逐帧分析，不录音、不保存、不上传。</p>
        <select aria-label="选择摄像头" id="st-device"><option value="">默认摄像头</option></select>
        <button class="btn btn-primary" id="st-start">开启摄像头</button>
        <div id="st-err" role="alert"></div>
      </div>
      <div class="panel"><h2>写实街景演练</h2>
        <div class="st-picks">
          <button data-pick="bagong"><img src="./street/bagong.png" alt="">巴公房子</button>
          <button data-pick="rain"><img src="./street/rain.png" alt="">黎黄陂路</button>
        </div>
        <form id="st-form"><label>地点<select name="place">${options({bagong:'巴公房子',lihuang:'黎黄陂路',river:'汉口江滩'})}</select></label>
        <label>天气与光线<select name="light">${options({day:'晴天',rain:'小雨',dusk:'傍晚'})}</select></label>
        <label>场景<select name="scene">${options({crowd:'人群汇集',traffic:'人车交汇',fall:'行人跌坐',tie_shoe:'蹲下系鞋带',conflict:'街角争执',queue:'排队等候',umbrella:'撑伞步行',backpack:'遗留背包',parcel:'门前包裹',bicycle:'单车停放'})}</select></label>
        <label>客流<select name="density">${options({medium:'适中',low:'稀疏',high:'密集'})}</select></label>
        <button class="btn" id="st-make">生成 AI 街景并分析</button></form>
        <p id="st-gen" role="status">只发送上方四项选择。生成后独立检测图中目标。</p>
        <button class="btn" id="st-show" hidden>查看新生成的街景</button>
      </div>
      <details class="st-byok" id="st-byok"><summary>自带密钥生成视频（BYOK 实测）</summary>
        <div class="st-settings">
          <label>厂商<select id="st-byok-provider">${options({dashscope:'阿里云百炼 · 国内直连',ark:'火山方舟 · 国内直连',minimax:'MiniMax 海螺 · 国内直连',gemini:'Google AI Studio · 需海外/本机直连'})}</select></label>
          <label>API Key<input id="st-byok-key" type="password" autocomplete="off" spellcheck="false" placeholder="填入你自己的 API Key（仅存当前页面内存）"></label>
          <label>模型名（可选）<input id="st-byok-model" type="text" autocomplete="off" placeholder="留空使用该厂商默认视频模型"></label>
          <p>API Key 仅用于本次请求，不落盘、不写日志、不存本地存储；生成画面仅供合成演练复核。</p>
          <p>生成可能产生厂商费用，取消轮询不会撤销已提交的任务。</p>
          <button class="btn btn-primary" id="st-byok-start">按上方场景生成演练视频</button>
          <button class="btn" id="st-byok-cancel" hidden>取消轮询</button>
          <p id="st-byok-status" role="status"></p>
        </div>
      </details>
      <p>数字为当前画面估计值，遮挡和远景可能漏检。动作和风险需人工复核。切换视图即关闭摄像头。</p>
    </aside></div>`
  const preset = new URLSearchParams(location.search).get('scene')
  const fields = $('form').elements
  if (preset && Array.from(fields.scene.options).some(o=>o.value===preset)) {
    fields.scene.value=preset
    if (preset==='umbrella') {fields.light.value='rain';fields.place.value='lihuang';chosen='rain'}
    if (preset==='queue') fields.density.value='high'
    if (preset==='fall' || preset==='conflict') fields.density.value='low'
  }
  loadClips(preset)
  $('byok-start').onclick=generateVideo
  $('byok-cancel').onclick=cancelVideo
  $('start').onclick=()=>{if(source==='camera') show(chosen);else openCamera()}
  $('device').onchange=()=>{if(source==='camera') openCamera()}
  $('box').onclick=()=>{
    showBoxes=!showBoxes
    $('box').textContent=showBoxes?'隐藏标注':'显示标注'
    $('box').setAttribute('aria-pressed',String(showBoxes))
    render()
  }
  $('heat').onclick=()=>{
    showHeat=!showHeat
    $('heat').textContent=showHeat?'关闭热力':'热力层'
    $('heat').setAttribute('aria-pressed',String(showHeat))
    render()
  }
  panel.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>show(b.dataset.pick))
  $('show').onclick=()=>show('generated')
  $('retry').onclick=()=>{bootDetector(); if(source==='image') show(chosen)}
  $('form').onsubmit=async e=>{
    e.preventDefault()
    if($('make').disabled) return
    const body=Object.fromEntries(new FormData(e.currentTarget))
    const previous=epoch
    $('make').disabled=true
    $('make').textContent='正在生成街景…'
    $('gen').textContent='生成时可以继续查看样例或使用摄像头。'
    try {
      const r=await api('api/street/generate',{method:'POST',body:{...body,consent:true}})
      latest=r.image
      $('show').hidden=false
      $('gen').textContent=r.cached?'已载入同一组合生成的街景。':'街景已生成。'
      if(previous===epoch && source!=='camera' && !panel.hidden) show('generated')
    } catch(err){$('gen').textContent=err.message+'。仍可使用预置街景。'}
    finally{$('make').disabled=false;$('make').textContent='生成 AI 街景并分析'}
  }
  window.addEventListener('pagehide',()=>streetView(false))
  window.addEventListener('pageshow',e=>{if(e.persisted&&!panel.hidden) streetView(true)})
}
function clearSource(){
  epoch++
  clearTimeout(timer)
  stream?.getTracks().forEach(t=>t.stop())
  stream=null
  const video=$('video')
  stopFrames(video)
  video.onresize=video.onplaying=video.onpause=video.onerror=null
  video.pause()
  video.srcObject=null
  if(video.hasAttribute('src')){
    if(source==='byok') URL.revokeObjectURL(video.src)
    video.removeAttribute('src')
    video.load()
  }
  $('controls').hidden=true
  panel.querySelectorAll('[data-clip],[data-pick]').forEach(b=>b.setAttribute('aria-pressed','false'))
  $('video').hidden=true
  $('image').hidden=true
  $('start').textContent='开启摄像头'
  $('err').textContent=''
  source=null
  ctx.clearRect(0,0,inputSize,inputSize)
  last=[];samples=peak=0;pendingReset=false
  render()
}
function show(name){
  clearSource()
  const id=epoch
  chosen=name
  source='image'
  const im=$('image')
  $('title').textContent=({bagong:'巴公房子 · 晴日',rain:'黎黄陂路 · 雨天',generated:'自选街景 · 合成演练'})[name]
  $('label').textContent='AI 生成 · 合成演练'
  panel.querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pick===name)))
  im.src=name==='generated'?latest:'./street/'+name+'.png'
  status('正在载入街景…')
  im.decode().then(()=>{
    if(id!==epoch) return
    im.hidden=false
    fit(im.naturalWidth,im.naturalHeight)
    status(ready?'正在检测画面…':'正在加载本地检测器…')
    analyze()
  }).catch(()=>{if(id===epoch)status('图片加载失败，请重新选择街景')})
}
function fit(w,h){
  $('media').style.aspectRatio=w+'/'+h
  const canvas=$('overlay')
  canvas.width=1200;canvas.height=Math.round(1200*h/w)
}
async function openCamera(){
  clearSource()
  const id=epoch
  source='camera'
  $('start').textContent='停止摄像头'
  $('title').textContent='本机摄像头'
  $('label').textContent='本机取景 · 不保存'
  panel.querySelectorAll('[data-pick]').forEach(b=>b.setAttribute('aria-pressed','false'))
  status('请在浏览器中允许使用摄像头…')
  const device=$('device').value
  try {
    const next=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1280},height:{ideal:720},...(device?{deviceId:{exact:device}}:{facingMode:{ideal:'environment'}})},audio:false})
    if(id!==epoch){next.getTracks().forEach(t=>t.stop());return}
    stream=next
    const video=$('video'), track=next.getVideoTracks()[0]
    track.onended=()=>{if(id===epoch){show(chosen);$('err').textContent='摄像头已断开，请检查设备。'}}
    video.srcObject=next
    await video.play()
    if(id!==epoch) return
    video.hidden=false
    fit(video.videoWidth,video.videoHeight)
    video.onresize=()=>{if(id===epoch&&video.videoWidth)fit(video.videoWidth,video.videoHeight)}
    status(ready?'正在分析…':'正在加载本地检测器…')
    analyze()
    const devices=await navigator.mediaDevices.enumerateDevices().catch(()=>[])
    if(id===epoch && devices.length) {
      $('device').replaceChildren(...devices.filter(d=>d.kind==='videoinput').map((d,i)=>new Option(d.label||'摄像头 '+(i+1),d.deviceId)))
      $('device').value=track.getSettings().deviceId||''
    }
  } catch(err){
    if(id!==epoch)return
    show(chosen)
    $('err').textContent=err.name==='NotAllowedError'?'未获相机权限，请在网站设置中允许摄像头。':err.name==='NotReadableError'?'摄像头被占用，请关闭其他取景窗口再试。':'未找到可用摄像头，请检查设备和浏览器权限。'
  }
}
function failed(){
  ready=busy=false
  worker?.terminate();worker=null
  $('retry').hidden=false
  status('本地检测器暂不可用，请检查连接后重试')
}
function bootDetector(){
  $('retry').hidden=true
  try {
    worker=new Worker(new URL('./detect.mjs',import.meta.url),{type:'module'})
    worker.onerror=failed
    worker.onmessage=({data})=>{
      busy=false
      if(data.failed) return failed()
      if(data.ready) {
        if(typeof data.inputSize==='number'&&data.inputSize>0){
          inputSize=data.inputSize
          frame.width=frame.height=inputSize
        }
        ready=true;analyze();return
      }
      if(data.id!==epoch) {analyze();return}
      if(typeof data.elapsedMs==='number' && lastTileCount>0){
        const perTile=data.elapsedMs/lastTileCount
        tileMs=tileMs?tileMs*.65+perTile*.35:perTile
      }
      const streamMode=source!=='image' && !pendingReset
      last=streamMode?smoothBoxes(last,data.boxes):data.boxes.map(b=>({...b,hits:1,missed:0}))
      pendingReset=false
      samples++
      render()
      if(isVideo()){
        peak=Math.max(peak,last.filter(b=>b.kind==='person').length)
        videoStatus()
        return
      }
      const live=source==='camera'
      status(live?'连续分析中 · 当前画面，仅本机可见':'本机检测完成 · 仅供人工复核')
      if(live) timer=setTimeout(analyze,110)
    }
  } catch {failed()}
}
function pickTileMode(forceFine){
  if(source==='image'||forceFine) return 'fine'
  if(source==='camera') return tileMs>180?'fast':'balanced'
  if(!tileMs) return 'balanced'
  if(tileMs<=75) return 'fine'
  if(tileMs<=220) return 'balanced'
  return 'fast'
}
function analyze(forceFine=false){
  if(!ready||busy||!source) return
  const live=source!=='image', el=$(live?'video':'image')
  if(el.hidden || (isVideo() && el.paused && !forceFine)) return
  if(live&&el.readyState<2){timer=setTimeout(()=>analyze(forceFine),150);return}
  const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight
  const tiles=planTiles(w,h,pickTileMode(forceFine))
  lastTileCount=tiles.length
  pendingReset=Boolean(forceFine)
  const letterboxes=[]
  const inputs=tiles.map(([x,y,a,b])=>{
    const sx=x*w, sy=y*h, sw=a*w, sh=b*h
    const lb=letterboxMeta(sw,sh,inputSize)
    letterboxes.push(lb)
    ctx.fillStyle='#727272'
    ctx.fillRect(0,0,inputSize,inputSize)
    ctx.drawImage(el,sx,sy,sw,sh,lb.pw,lb.ph,lb.nw,lb.nh)
    return ctx.getImageData(0,0,inputSize,inputSize).data
  })
  busy=true
  worker.postMessage({inputs,tiles,letterboxes,id:epoch},inputs.map(p=>p.buffer))
}
function drawHeat(c,W,H,persons){
  if(!persons.length) return
  const hw=240, hh=Math.max(90,Math.round(240*H/W))
  if(heatCanvas.width!==hw||heatCanvas.height!==hh){heatCanvas.width=hw;heatCanvas.height=hh}
  heatCtx.clearRect(0,0,hw,hh)
  for(const b of persons){
    const cx=(b.x+b.w*.5)*hw, cy=(b.y+b.h*.92)*hh
    const r=Math.max(11,Math.min(30,b.h*hh*1.1+8))
    const grad=heatCtx.createRadialGradient(cx,cy,0,cx,cy,r)
    grad.addColorStop(0,'rgba(0,0,0,0.44)')
    grad.addColorStop(.55,'rgba(0,0,0,0.18)')
    grad.addColorStop(1,'rgba(0,0,0,0)')
    heatCtx.fillStyle=grad
    heatCtx.beginPath();heatCtx.arc(cx,cy,r,0,Math.PI*2);heatCtx.fill()
  }
  const img=heatCtx.getImageData(0,0,hw,hh), d=img.data
  for(let i=0;i<d.length;i+=4){
    const a=d[i+3]/255
    if(a<.06){d[i+3]=0;continue}
    const t=Math.min(1,(a-.06)/.74)
    let r,g,b
    if(t<.33){const k=t/.33; r=30; g=Math.round(180+65*k); b=Math.round(235-65*k)}
    else if(t<.66){const k=(t-.33)/.33; r=Math.round(30+225*k); g=Math.round(245-35*k); b=Math.round(170-150*k)}
    else{const k=(t-.66)/.34; r=255; g=Math.round(210-165*k); b=Math.round(20+25*k)}
    d[i]=r; d[i+1]=g; d[i+2]=b; d[i+3]=Math.round((.20+.48*t)*255)
  }
  heatCtx.putImageData(img,0,0)
  c.save()
  c.imageSmoothingEnabled=true
  c.drawImage(heatCanvas,0,0,W,H)
  c.restore()
}
function render(){
  const canvas=$('overlay'),c=canvas.getContext('2d'),W=canvas.width,H=canvas.height
  c.clearRect(0,0,W,H)
  canvas.hidden=!showBoxes&&!showHeat
  if(showHeat) drawHeat(c,W,H,last.filter(b=>b.kind==='person'))
  if(showBoxes){
    const dense=last.length>16
    const lh=dense?17:22, pad=dense?8:12, baseline=dense?12.5:16
    const colors={person:'#76f6dc',vehicle:'#ffd265',item:'#a9d8ff'}
    const fills=dense
      ?{person:'rgba(118,246,220,.88)',vehicle:'rgba(255,210,101,.9)',item:'rgba(169,216,255,.9)'}
      :colors
    const placed=[]
    for (const b of last){
      const x=b.x*W,y=b.y*H,w=b.w*W,h=b.h*H
      const color=colors[b.kind]
      c.save()
      if(b.missed) c.globalAlpha=.62
      c.strokeStyle=color
      c.lineWidth=dense?1.3:1.6
      c.globalAlpha*=.62
      c.strokeRect(x,y,w,h)
      c.globalAlpha=b.missed?.62:1
      c.lineWidth=dense?2.2:2.6
      const arm=Math.max(5,Math.min(14,w*.26,h*.22))
      c.beginPath()
      c.moveTo(x,y+arm);c.lineTo(x,y);c.lineTo(x+arm,y)
      c.moveTo(x+w-arm,y);c.lineTo(x+w,y);c.lineTo(x+w,y+arm)
      c.moveTo(x,y+h-arm);c.lineTo(x,y+h);c.lineTo(x+arm,y+h)
      c.moveTo(x+w-arm,y+h);c.lineTo(x+w,y+h);c.lineTo(x+w,y+h-arm)
      c.stroke()
      const text=dense?b.label:`${b.label} ${Math.round(b.score*100)}%`
      c.font=(dense?'600 11.5px':'bold 14px')+' sans-serif'
      const tw=c.measureText(text).width+pad,tx=Math.max(0,Math.min(x,W-tw))
      const ty=[y-lh,y-lh*2-2,y+h,y,y+h+lh+2].find(top=>top>=0 && top+lh<=H &&
        placed.every(r=>tx+tw<r.x || tx>r.end || Math.abs(top-r.y)>lh))
      if(ty!==undefined){
        placed.push({x:tx,end:tx+tw,y:ty})
        c.fillStyle=fills[b.kind]
        c.fillRect(tx,ty,tw,lh)
        c.fillStyle='#102238';c.fillText(text,tx+pad/2,ty+baseline)
      }
      c.restore()
    }
  }
  for(const kind of ['person','vehicle','item']) $(kind).textContent=samples?last.filter(b=>b.kind===kind).length:'—'
  $('samples').textContent=samples
}
export function streetView(active){
  if(active){
    if(!panel.childElementCount)mount()
    if(!worker)bootDetector()
    if(!source) show(chosen)
  }else if(panel.childElementCount){
    cancelVideo()
    $('byok-key').value=''
    clearSource()
    worker?.terminate();worker=null
    ready=busy=false
  }
}

let animation, peak=0, summary='', pending
const isVideo=()=>source==='clip'||source==='byok'
const clock=seconds=>[Math.floor(seconds/60),Math.floor(seconds%60)].map(v=>String(v).padStart(2,'0')).join(':')
async function loadClips(preset){
  try {
    const res=await fetch('./street/clips/manifest.json',{cache:'no-store'})
    if(!res.ok)return
    const manifest=await res.json()
    if(manifest.version!==1||manifest.syntheticOnly!==true||!Array.isArray(manifest.clips))return
    for(const clip of manifest.clips){
      if(!/^\.\/street\/clips\/[\w-]+\.mp4$/.test(clip?.file))continue
      const button=document.createElement('button'), note=document.createElement('small')
      button.dataset.clip=clip.id
      button.textContent=clip.title
      if(clip.scene===preset){
        button.className='st-match'
        button.append(' · 点击播放')
      }
      note.textContent=clip.summary
      button.append(note)
      button.onclick=()=>{
        $('form').elements.scene.value=clip.scene
        playVideo('clip',clip.file,clip.title,clip.summary)
        button.setAttribute('aria-pressed','true')
      }
      $('clips').append(button)
      $('clips').hidden=false
    }
  } catch { /* 离线未附短片时保留图片演练 */ }
}
function videoStatus(){
  if(!worker)return
  const v=$('video')
  const text=[(v.paused?'已暂停 ':'')+clock(v.currentTime),summary, samples?'本轮行人峰值 '+peak:'正在准备检测'].join(' · ')
  if($('status').textContent!==text)status(text)
}
function stopFrames(video){
  if(animation===undefined)return
  if(video.cancelVideoFrameCallback)video.cancelVideoFrameCallback(animation)
  else cancelAnimationFrame(animation)
  animation=undefined
}
function playVideo(kind,url,title,note){
  clearSource()
  source=kind
  summary=note
  const v=$('video')
  $('title').textContent=title
  $('label').textContent='AI 生成 · 合成演练'+(kind==='byok'?' · 自带密钥实测':'')
  $('controls').hidden=false
  $('clock').textContent='00:00 / --:--'
  $('toggle').textContent='暂停'
  status('正在载入演练视频…')
  let previous=-1
  function tick(){
    if(v.paused||!isVideo())return
    if(v.currentTime<previous){
      epoch++
      last=[];samples=peak=0
      render()
    }
    if(previous!==v.currentTime){
      previous=v.currentTime
      $('clock').textContent=clock(previous)+' / '+clock(v.duration||0)
      videoStatus()
      analyze()
    }
    animation=v.requestVideoFrameCallback?v.requestVideoFrameCallback(tick):requestAnimationFrame(tick)
  }
  v.onplaying=()=>{
    fit(v.videoWidth,v.videoHeight)
    $('toggle').textContent='暂停'
    stopFrames(v)
    tick()
  }
  v.onpause=()=>{stopFrames(v);$('toggle').textContent='继续';videoStatus();if(v.readyState>=2) analyze(true)}
  v.onerror=()=>status('视频载入失败，请重新选择演练。')
  const resume=()=>{
    const id=epoch
    v.play().catch(()=>{
      if(id!==epoch||!v.paused)return
      $('toggle').textContent='继续'
      status(v.error?'视频载入失败，请重新选择演练。':'点击继续播放演练视频')
    })
  }
  $('toggle').onclick=()=>v.paused?resume():v.pause()
  v.hidden=false
  v.muted=true
  v.src=url
  resume()
  if(matchMedia('(max-width:950px)').matches) $('title').scrollIntoView({block:'center'})
}
function cancelVideo(){
  if(!pending)return
  pending.abort()
  $('byok-status').textContent='已停止等待，厂商任务可能仍在运行。'
}
async function generateVideo(){
  const key=$('byok-key'), info=$('byok-status')
  if(pending)return
  const rawKey=key.value.trim()
  if(!/^[!-~]{8,256}$/.test(rawKey)){info.textContent='请填写有效的 API Key';key.focus();return}
  const fields=$('form').elements
  const title=fields.scene.selectedOptions[0].text
  const body={...Object.fromEntries(new FormData($('form'))),provider:$('byok-provider').value,model:$('byok-model').value.trim(),consent:true}
  pending=new AbortController()
  const {signal}=pending
  $('byok-start').disabled=true
  $('byok-cancel').hidden=false
  info.textContent='正在提交合成演练…'
  async function request(path,init={}){
    const res=await window.DutyNet.request(path,{...init,signal})
    if(!res.ok){
      const data=await res.json().catch(()=>null)
      info.textContent=res.status===401?'请检查登录状态和厂商密钥。':window.DutyNet.message(data?.error,res.status)
      return null
    }
    return res
  }
  try {
    const start=request('./api/street/video/generate',{method:'POST',headers:{'Content-Type':'application/json','X-Byok-Key':rawKey},body:JSON.stringify(body)})
    key.value=''
    const response=await start
    if(!response)return
    const {jobId,accessToken}=await response.json()
    const path='./api/street/video/jobs/'+jobId, query='?token='+encodeURIComponent(accessToken)
    info.textContent='正在生成视频，可继续查看预置演练。'
    while(!signal.aborted){
      await new Promise(resolve=>{
        const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve()}
        const timer=setTimeout(done,3000)
        signal.addEventListener('abort',done,{once:true})
      })
      if(signal.aborted)return
      const poll=await request(path+query)
      if(!poll)return
      const job=await poll.json()
      if(job.status==='failed'){info.textContent=job.error||'生成失败，请检查厂商配置后重试。';return}
      if(job.status!=='ready')continue
      // 代理登录依赖 Authorization，原生 video 无法附加该请求头。
      const media=await request(path+'/media'+query)
      if(!media)return
      const blob=await media.blob()
      if(signal.aborted)return
      playVideo('byok',URL.createObjectURL(blob),title,'自带密钥实测 · 仅供合成演练复核')
      info.textContent='已生成演练视频。'
      return
    }
  } catch {
    if(!signal.aborted)info.textContent='视频服务连接失败，请稍后重试。'
  } finally {
    pending=null
    $('byok-start').disabled=false
    $('byok-cancel').hidden=true
  }
}
