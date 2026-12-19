import { api } from '../core.js'

const panel=document.querySelector('#view-street')
const $=id=>panel.querySelector('#st-'+id)
let stream, worker, timer, ready=false, busy=false, epoch=0, last=[], samples=0, source, chosen='bagong', latest
const frame=document.createElement('canvas')
frame.width=frame.height=300
const ctx=frame.getContext('2d',{willReadFrequently:true})
const status=text=>{$('status').textContent=text}
const options=entries=>Object.entries(entries).map(([value,name])=>`<option value="${value}">${name}</option>`).join('')
function mount(){
  panel.innerHTML=`<div class="st-grid">
    <div class="panel st-left">
      <div class="panel-head"><h2 id="st-title">巴公房子 · 晴日</h2><button class="btn" id="st-box" aria-pressed="true">隐藏标注</button></div>
      <div class="st-stage"><div class="st-media" id="st-media">
        <img id="st-image" alt="AI 合成的武汉街景演练图"><video id="st-video" playsinline muted autoplay hidden></video><canvas id="st-overlay"></canvas>
      </div><b id="st-label">AI 生成 · 合成演练</b></div>
      <div class="st-readings"><div>行人<strong id="st-person">—</strong></div><div>车辆<strong id="st-vehicle">—</strong></div><div>随身物品<strong id="st-item">—</strong></div><div>已分析帧数<strong id="st-samples">—</strong></div></div>
      <div class="st-line"><span id="st-status" role="status"></span><button class="btn" id="st-retry" hidden>重新加载</button></div>
    </div>
    <aside class="st-rail">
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
  $('start').onclick=()=>{if(source==='camera') show(chosen);else openCamera()}
  $('device').onchange=()=>{if(source==='camera') openCamera()}
  $('box').onclick=()=>{
    const hidden=$('overlay').hidden=!$('overlay').hidden
    $('box').textContent=hidden?'显示标注':'隐藏标注'
    $('box').setAttribute('aria-pressed',String(!hidden))
  }
  panel.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>show(b.dataset.pick))
  $('show').onclick=()=>show('generated')
  $('retry').onclick=()=>{bootDetector(); if(source!=='camera') show(chosen)}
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
  $('video').srcObject=null
  $('video').hidden=true
  $('image').hidden=true
  $('start').textContent='开启摄像头'
  $('err').textContent=''
  source=null
  ctx.clearRect(0,0,300,300)
  last=[];samples=0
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
      if(data.ready) { ready=true;analyze();return }
      if(data.id!==epoch) {analyze();return}
      last=data.boxes
      samples++
      render()
      const live=source==='camera'
      status(live?'连续分析中 · 当前画面，仅本机可见':'本机检测完成 · 仅供人工复核')
      if(live) timer=setTimeout(analyze,110)
    }
  } catch {failed()}
}
function analyze(){
  if(!ready||busy||!source) return
  const live=source==='camera', el=$(live?'video':'image')
  if(el.hidden) return
  if(live&&el.readyState<2){timer=setTimeout(analyze,150);return}
  const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight
  const tiles=[[0,0,1,1]]
  if(!live && w>1.25*h) {
    // Include the middle of the frame as well as both sides. Drop cropped fragments before merging.
    tiles.push([0,.08,.43,.84],[.285,.08,.43,.84],[.57,.08,.43,.84])
  }
  const inputs=tiles.map(([x,y,a,b])=>{
    ctx.drawImage(el,x*w,y*h,a*w,b*h,0,0,300,300)
    return ctx.getImageData(0,0,300,300).data
  })
  busy=true
  worker.postMessage({inputs,tiles,id:epoch},inputs.map(p=>p.buffer))
}
function render(){
  const canvas=$('overlay'),c=canvas.getContext('2d'),W=canvas.width,H=canvas.height
  c.clearRect(0,0,W,H)
  const placed=[]
  for (const b of last){
    const x=b.x*W,y=b.y*H,w=b.w*W,h=b.h*H
    c.fillStyle=c.strokeStyle={person:'#76f6dc',vehicle:'#ffd265',item:'#a9d8ff'}[b.kind]
    c.lineWidth=2.3;c.strokeRect(x,y,w,h)
    c.font='bold 16px sans-serif'
    const tw=c.measureText(b.label).width+14,tx=Math.min(x,W-tw)
    const ty=[y-24,y-50,y+h,y,y+h+26].find(top=>top>=0 && top+24<=H &&
      placed.every(r=>tx+tw<r.x || tx>r.end || Math.abs(top-r.y)>24))
    if(ty===undefined) continue
    placed.push({x:tx,end:tx+tw,y:ty})
    c.fillRect(tx,ty,tw,24)
    c.fillStyle='#102238';c.fillText(b.label,tx+7,ty+18)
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
    clearSource()
    worker?.terminate();worker=null
    ready=busy=false
  }
}
