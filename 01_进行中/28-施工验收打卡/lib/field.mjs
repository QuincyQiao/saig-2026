import {createHash} from 'node:crypto'
import {compareAreas} from './regions.mjs'
import {resample,W,H} from './raster.mjs'
import {CREWS} from './points.mjs'
import {sanitizeInternalText} from './ai-judge.mjs'

export function refuse(status,msg){throw Object.assign(new Error(msg),{status})}
export const digest=value=>createHash('sha256').update(value).digest('hex')
export const clean=(s,limit=80)=>sanitizeInternalText(String(s??'')).replace(/[\u0000-\u001f<>]/g,' ').trim().slice(0,limit)

export function prepareRoster(records){
  if(!Array.isArray(records)||records.length<1||records.length>60)refuse(400,'请提供 1 至 60 个施工点位。')
  const seen=new Set()
  return records.map((r,i)=>{
    const name=clean(r?.name,60)
    if(!name)refuse(400,`请填写第 ${i+1} 项的名称。`)
    const sourceId=clean(r.id,24)
    const id=/^[A-Z]\d{2}$/.test(sourceId)?sourceId:'A'+String(i+1).padStart(2,'0')
    if(seen.has(id))refuse(400,'点位编号重复，请核对 '+id)
    seen.add(id)
    const size=clean(r.size,52)||'待现场实测'
    const crew=CREWS.find(c=>c.code===r.crew||c.name===r.crew)?.code||'待现场分派'
    const zone=clean(r.zone,24)||'待现场分区'
    const materials=Array.isArray(r.materials)?r.materials.slice(0,16).map(m=>clean(m,40)).filter(Boolean):[]
    const items=Array.isArray(r.checklist)?r.checklist.slice(0,10).map(v=>clean(v?.label||v,80)).filter(Boolean):[]
    const checklist=[...new Set(items.length?items:['物料与数量已按清单逐项核对','安装位置、朝向与现场要求一致'])].map((label,n)=>({id:'item'+n,label}))
    return {id,sourceId,name,zone,size,crew,materials,checklist,reference:null}
  })
}

// 实拍只对比负责人上传的本点位参照图。未提供参照图、缺项、过暗及重复图均留给负责人复核。
export function inspectField(point,image,ref,selfCheck){
  const checks=point.checklist.map(c=>({key:c.id,label:c.label,result:selfCheck[c.id]===true?'ok':'missing'}))
  const issues=checks.filter(c=>c.result!=='ok').map(c=>({type:'checklist',label:'清单待核',detail:c.label+' · 未确认'}))
  let similarity=null,hueOverlap=null
  const explain=[`清单已核对 ${checks.length-issues.length} / ${checks.length} 项`]
  if(!ref)issues.push({type:'missing',label:'缺少参照',detail:'本点位尚无参照图，请负责人核对现场后记录复核意见。'})
  else{
    const a=resample(image).data,b=resample(ref).data
    const bins=16*12,area=W*H/bins,delta=new Float64Array(bins*3)
    let darkness=0,glare=0,weight=0,n=0,total=0
    for(let i=0;i<W*H;i++){
      const cell=Math.floor(i%W*16/W)+16*Math.floor(Math.floor(i/W)*12/H)
      const brightness=a[i*3]+a[i*3+1]+a[i*3+2]
      if(brightness<55)darkness++
      if(brightness>747)glare++
      for(let k=0;k<3;k++){
        const d=a[i*3+k]-b[i*3+k]
        n+=Math.abs(d)
        delta[cell*3+k]+=d/area
      }
    }
    for(let i=0;i<bins;i++){
      const d=Math.hypot(delta[i*3],delta[i*3+1],delta[i*3+2])
      if(d>120)weight++
      total+=d
    }
    similarity=Math.round(100*Math.exp(-total/(bins*75)))
    explain.push(`将两图划分为 192 个区域，比较区域平均颜色，明显不同的有 ${weight} 处。整体相似度低于 48% 或至少 42 处明显不同时提示复查。`)
    if(n===0)issues.push({type:'global',label:'重复图片',detail:'现场图和参照图像素完全一样，请换用本次实拍。'})
    else if(darkness>W*H*.86)issues.push({type:'global',label:'光线不足',detail:'画面过暗，请补光重拍。'})
    else if(glare>W*H*.9)issues.push({type:'global',label:'曝光过度',detail:'高光覆盖了大部分画面，请调整曝光后重拍。'})
    else if(image.width<160||image.height<120)issues.push({type:'global',label:'分辨率不足',detail:'画面尺寸太小，无法可靠比对，请重新拍摄。'})
    else if(Math.abs(Math.log((image.width*ref.height)/(image.height*ref.width)))>.25)
      issues.push({type:'global',label:'构图比例不同',detail:'现场图与参照图的长宽比相差较大，请保持相同画幅与方向重拍。'})
    else if(similarity<48||weight>=42)issues.push({type:'global',label:'整体差异',detail:`有 ${weight} 处明显色差，整体相似度 ${similarity}%。请核对布置、拍摄方向和现场光线。`})
    else {
      const local=compareAreas(a,b)
      issues.push(...local)
      explain.push(`校正轻微光色变化后检查连续差异区域，${local.length?'标出最明显的 '+local.length+' 处':'未检出明显的集中变化'}。局部需单独核对，整体相似度不能代替验收。`)
    }
  }
  explain.push('仅比较画面色彩与布局，不能推断实测尺寸、结构牢固度或电气安全。')
  const verdict=issues.some(i=>['missing','checklist'].includes(i.type))?'missing':issues.length?'mismatch':'pass'
  return {verdict,verdictLabel:{missing:'清单待核',pass:'外观初审通过',mismatch:'画面需复核'}[verdict],needsReview:!!issues.length,similarity,hueOverlap,issues,explain,checks,engine:'site-local'}
}
