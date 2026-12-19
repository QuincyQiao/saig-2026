// The model can order real work and suggest a next check. The current project
// remains authoritative for identity, assignment, gaps, priority and progress.
const actions={
  checklist:'请按清单核对未确认项，完成后复拍。',
  color:'请在接近参照图的光线下核对主色并复拍。',
  tilt:'请对照水平基准核对安装方向，调整后正面复拍。',
  region:'请对照框内区域核实物料和遮挡，再从同一角度复拍。',
  text:'请逐字核对文字和图案，重新拍摄清晰正面图。',
  shift:'请复核安装位置和朝向，再从同角度复拍。'
}
const unsafe=/https?:|www\.|(?:^|\W)\/api\/|data:|@|(?:\d[ -]?){7}|已[经为]?(?:代签|签认|验收|发出|签收|完成|确认|派发|通知)|无需.{0,8}(?:复核|签认|验收)|自动.{0,6}(?:验收|签认)|[<>]/i
const intervention=r=>r.openRework?.hazardLevel==='P0'||r.issues?.some(i=>i.type==='missing'&&/配重|桁架|立柱|消防|强电|线缆/.test(i.detail))
const priority=r=>intervention(r)?0:r.openRework?1:r.status==='missing'?2:3

function nextStep(r,issue){
  if(intervention(r))return '请立即交现场负责人核验，保留整改单与复拍记录。'
  if(issue?.type==='missing'){
    if(issue.label==='缺少参照')return '请负责人核对实物并补充参照。'
    const material=r.materials?.map(v=>v.split(/[×*]/)[0]).find(v=>v&&issue.label?.includes(v))
    return '请核实并补齐 '+r.id+' '+(material||issue.label||'清单缺项')+'，按原角度复拍。'
  }
  return actions[issue?.type]||'请对照该点位的清单与照片，核实后重新打卡。'
}

export function dispatchPlan(rows,data){
  const eligible=rows.filter(r=>r.status==='missing'||r.status==='mismatch')
  const order=new Map()
  if(Array.isArray(data?.priority_actions)&&!unsafe.test(JSON.stringify(data))){
    for(const value of data.priority_actions){
      const id=value?.pointId||value?.point_id
      if(!order.has(id)&&eligible.some(r=>r.id===id))order.set(id,order.size)
    }
  }
  const rank=r=>order.get(r.id)??Infinity
  eligible.sort((a,b)=>Number(!!intervention(b))-Number(!!intervention(a))||
    rank(a)-rank(b)||priority(a)-priority(b)||a.id.localeCompare(b.id))
  const work=eligible.map(r=>{
    const issues=r.issues||[]
    const issue=issues.find(i=>i.type==='missing')||issues.find(i=>i.type==='region')||issues[0]
    return {
      pointId:r.id,name:r.name,crew:r.crew,status:r.statusLabel,
      issue:issue?.detail||r.statusLabel,rectify_step:nextStep(r,issue),
      requiresOwner:!!intervention(r),open:!!r.openRework,
    }
  })
  return {work,ranked:order.size>0}
}

export function progressKey(rows){
  return JSON.stringify(rows.map(r=>[r.id,r.crew,r.status,r.lastId,r.signedOff,r.review?.at,r.openRework?.id]))
}
