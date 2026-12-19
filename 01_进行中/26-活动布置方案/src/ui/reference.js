// 以用户选择的用途为准。被同时选作底图、或文件名已标明是图纸时，保留在本地分析。
export function drawingReference(photo,plan) {
  if (!photo) return false
  const name=String(photo.name||'').normalize('NFKC')
  return /图纸|工程图|设计图|施工图|平面图|布局图|布置图|结构图|点位图|底图|蓝图|blueprint|floor[ _-]*plan|site[ _-]*plan|(?:^|[^a-z])(?:cad|dwg|dxf)(?:[^a-z]|$)/i.test(name) ||
    Boolean(plan && (photo===plan || name && photo.name===plan.name && photo.size===plan.size && photo.lastModified===plan.lastModified))
}

// 原图本地抽样，像素只能反映构图和清晰度，不能换算现场米数。
export function observe(img,plan=false) {
  const c=document.createElement('canvas')
  c.width=192;c.height=128
  const g=c.getContext('2d',{willReadFrequently:true})
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height)
  const data=g.getImageData(0,0,c.width,c.height).data
  const values=[],edges=[0,0,0]
  let mean=0,variance=0
  for(let i=0;i<data.length;i+=4){
    const l=(data[i]*.2126+data[i+1]*.7152+data[i+2]*.0722)
    mean+=l;variance+=l*l;values.push(l)
    const x=i/4%c.width,y=Math.floor(i/(4*c.width))
    if(x>0&&y>0&&Math.max(Math.abs(l-values[i/4-1]),Math.abs(l-values[i/4-c.width]))>34)edges[Math.floor(x/64)]++
  }
  mean/=values.length;variance=variance/values.length-mean*mean
  const zone=['左侧','中部','右侧'][edges.indexOf(Math.max(...edges))]
  if(variance<100||Math.max(...edges)<12)return '细节不足，请换一张轮廓清晰的参考图。'
  if(plan)return `${zone}图线较密，布点前请对照原图复核边界与出入口。`
  return `画面${mean<80?'偏暗':mean>205?'偏亮':'明暗适中'}，${zone}轮廓较密。合成前请校准透视。`
}

export function localPlan(brief,w,d,people) {
  const notes=[]
  if(![w,d].every(n=>n>=4&&n<=80))notes.push('参考图没有可靠标尺，请补录场地实测宽度与进深。')
  else{
    const area=Math.round(w*d*100)/100
    if(people>0)notes.push(`场地 ${area} ㎡，按 ${people} 人计算，未扣除物料的毛面积约为每人 ${(area/people).toFixed(2)} ㎡。`)
    notes.push(w>d*1.35?'横向空间较宽，建议分开入口与合影区，现场检查侧面视线。':d>w*1.35?'进深较长，建议将导视沿动线分段布置，核对远端可视性。':'可先比较沿边布置与中心岛台的动线，标注出口和固定障碍。')
  }
  if(/灯|音响|显示屏|大屏/.test(brief))notes.push('涉及用电，请标注配电位置及走线路径。')
  if(/茶歇|餐饮|市集/.test(brief))notes.push('把等候队列和补货路径分开，避免遮挡入口。')
  return [...new Set(notes)]
}

// 对应整块实测场地的图纸范围。仅保存相对坐标，不修改原图与场地尺寸。
export function planWindow(bounds,s,img){
  if(!img||bounds?.w!==s.w||bounds?.d!==s.d)return null
  const {left,top,right,bottom}=bounds
  if(![left,top,right,bottom].every(x=>Number.isFinite(x)&&x>=0&&x<=1)||right<=left||bottom<=top)return null
  return [left*img.width,top*img.height,(right-left)*img.width,(bottom-top)*img.height]
}

export function alignPlan(img,s,prior,onApply){
  const $=id=>document.getElementById(id)
  const dlg=$('alignDlg'), c=$('alignImage'), g=c.getContext('2d')
  const fields=['alignLeft','alignTop','alignRight','alignBottom'].map($)
  const W=img.width,H=img.height
  c.width=W;c.height=H
  const dims=[W,H,W,H]
  fields.forEach((f,i)=>{f.max=dims[i];f.min=0;f.value='';f.oninput=draw})
  const set=values=>fields.forEach((f,i)=>f.value=values[i]??'')
  let anchor,selection
  function draw(){
    const a=fields.map(f=>f.value===''?NaN:f.valueAsNumber)
    const [x,y,X,Y]=a
    const ready=a.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=dims[i])&&X-x>1&&Y-y>1
    $('alignApply').disabled=!ready
    $('alignNote').classList.remove('warnline')
    selection=null
    g.drawImage(img,0,0,W,H)
    const scale=Math.max(1,W/760,H/400)
    if(ready){
      selection={w:s.w,d:s.d,left:x/W,top:y/H,right:X/W,bottom:Y/H}
      const disparity=Math.abs((X-x)/(Y-y)*s.d/s.w-1)*100
      g.fillStyle='rgba(12,31,51,.42)'
      g.beginPath();g.rect(0,0,W,H);g.rect(x,y,X-x,Y-y);g.fill('evenodd')
      g.lineWidth=2*scale;g.strokeStyle='#087967';g.strokeRect(x,y,X-x,Y-y)
      $('alignNote').textContent=`已选 ${X-x} × ${Y-y} 像素，对应 ${s.w} × ${s.d} 米。`+
        (disparity>1?`宽深比相差 ${disparity.toFixed(1)}%，请排除图框、留白和方向错误，再确认按实测值对齐。`:'范围将用于画布对照，原图仅留在项目内。')
      $('alignNote').classList.toggle('warnline',disparity>1)
    }else $('alignNote').textContent=anchor?'再点对角，框出完整场地。':'请选择左上和右下两个角，也可在下方输入图上像素坐标。'
    for(const [u,v] of (ready?[[x,y],[X,Y]]:anchor?[anchor]:[])){
      g.fillStyle='#087967';g.strokeStyle='white';g.lineWidth=2*scale
      g.beginPath();g.arc(u,v,5*scale,0,Math.PI*2);g.fill();g.stroke()
    }
  }
  c.onclick=e=>{
    const rect=c.getBoundingClientRect()
    const x=Math.round((e.clientX-rect.left)*W/rect.width),y=Math.round((e.clientY-rect.top)*H/rect.height)
    if(!anchor){anchor=[x,y];set([x,y])}
    else{set([Math.min(x,anchor[0]),Math.min(y,anchor[1]),Math.max(x,anchor[0]),Math.max(y,anchor[1])]);anchor=null}
    draw()
  }
  $('alignAll').onclick=()=>{anchor=null;set([0,0,W,H]);draw()}
  $('alignReplace').onclick=()=>{dlg.close();$('planFile').click()}
  $('alignApply').onclick=()=>{if(selection){dlg.close();onApply(selection)}}
  $('alignSize').textContent=`实测范围 ${s.w} × ${s.d} 米 · 宽向右，进深向下。请使用正射平面图。`
  if(planWindow(prior,s,img))set([prior.left,prior.top,prior.right,prior.bottom].map((v,i)=>Math.round(v*dims[i])))
  draw()
  dlg.showModal()
}
