import { writeTogether } from '../../sqlite-store.mjs';
// 每次业务变更保存一份可复算快照。历史和回执都只追加，不把展示状态写回原始数据。
import { createHash } from 'node:crypto'
import { bill, errors, printItems, quoteDraft, auditBase } from '../../src/design.js'
import { checkRow } from '../prepress/index.mjs'
import { auditQuote } from './quote.mjs'
import { requireField } from './workspaces.mjs'
import { crewTasks } from './checkin.mjs'

const now = () => new Date().toISOString()
const omit = new Set(['savedAt','revisionKey','workflow'])
export function digest(data) {
  const ordered = (_, value) => value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.keys(value).sort().map(k => [k,value[k]])) : value
  return createHash('sha256').update(JSON.stringify(data,ordered)).digest('hex')
}
const detail = value => String(value || '').trim().slice(0,200)
export function sceneOf(p) { return p?.variants?.[p.active ?? 0] }
export function entries(space) { return space.ledger.read() || [] }
const latest = log => log.findLast(r => r.type === 'revision')
const event = (space,rec) => {
  const log = entries(space)
  log.push({ ...rec, at:now() })
  space.ledger.write(log)
}
export function currentSign(space,log=entries(space)) {
  const revision = latest(log)
  const receipt = space.signoffs.read().at(-1)
  if (!receipt) return null
  const proposal = space.store.getRaw(receipt.proposalId)
  if (!proposal || proposal.version !== receipt.proposalVersion) return null
  const stamped = proposal.internal?.revisionKey
  if (stamped && (revision?.key !== stamped || receipt.variantId && !revision.project.variants.some(v=>v.id===receipt.variantId))) return null
  if (!stamped && revision) return null
  const {order,...summary} = receipt
  return summary
}
export function selectedProject(space,p=space.project.read(),receipt=currentSign(space)) {
  if(!p||!receipt?.variantId)return p
  const index=p.variants.findIndex(v=>v.id===receipt.variantId)
  return index<0?p:{...p,active:index}
}
export function progressKey(space,revision,sign) {
  const scene = sceneOf(selectedProject(space,revision?.project,sign))
  const records = space.checkins.read().filter(r => (!revision ? !r.revisionKey : r.revisionKey===revision.key) && (space.id==='default'||r.realPhoto&&r.assetId))
  const {summary,points} = crewTasks({id:space.id},scene,records)
  const key = digest([revision?.key||'', sign?.id||'', scene?.id, points.map(p=>[p.id,p.latestCheckin?.id,p.latestCheckin?.status,p.latestCheckin?.remark])])
  return { key, summary }
}
export function workflow(space,log=entries(space)) {
  const rev=latest(log), strict=log.some(r=>r.type==='strict')
  const signed=currentSign(space,log)
  const scene=sceneOf(selectedProject(space,rev?.project,signed))
  const progress=progressKey(space,rev,signed)
  const approved=rev && log.findLast(r=>r.type==='approval'&&r.key===rev.key)
  const safety=rev && log.findLast(r=>r.type==='safety'&&r.progressKey===progress.key)
  return {revision:rev?.revision||0,key:rev?.key||'',totalCents:signed?.totalCents??rev?.totalCents??null,strict,activeId:scene?.id,auditOk:rev?.auditOk,
    approved:approved||null, safety:safety||null, signed, progress,
    points:scene?.pt.length??0, materials:scene?bill(scene).rows.length:0, warnings:rev?.warnings||[],catalogSource:rev?.catalogSource||'',
    preflight:rev?.preflight || [], updatedAt:rev?.at||null}
}
export function versionList(space) {
  const history=entries(space)
  const receipts=space.signoffs.read().map(({order,...r})=>({...r,at:r.signedAt,type:'receipt',
    key:order.proposal.internal?.revisionKey,verified:createHash('sha256').update(JSON.stringify(order)).digest('hex')===r.sha256}))
  return [...history,...receipts].sort((a,b)=>b.at.localeCompare(a.at)).map(({project,...row}) => {
    if(!project)return row
    const s=sceneOf(project)
    return {...row, title:s.title, name:s.name,w:s.w,d:s.d,people:s.people,preflight:undefined}
  })
}
export function versionAt(space,revision) {
  const row=entries(space).find(r=>r.type==='revision'&&r.revision===Number(revision))
  requireField(row,'该版本不存在',404)
  const s=sceneOf(row.project)
  return {...row, quote:bill(s), printItems:printItems(s)}
}
export function reprice(project,catalog) {
  if (!project||!catalog) return project
  for(const s of project.variants){
    const prices=new Map((s.prices||[]).map(p=>[p.code,p]))
    for(const p of catalog.prices)prices.set(p.code,{...prices.get(p.code),...p})
    s.prices=[...prices.values()];s.taxRate=catalog.taxRate
  }
  return project
}
// 工程台与实际出片共用尺寸、分辨率和文件解析规则。印前素材只允许本机读取。
function revisionProofs(space,scene) {
  const state=space.prepress.read(), rows=new Map(printItems(scene).map(r=>[r.id,r]))
  for(const r of state.customRows||[])rows.set(r.id,{...rows.get(r.id),...r})
  const ctx={theme:scene.theme,title:scene.title,kind:scene.kind}
  return Array.from(rows.values(),r=>{
    const asset=state.designAssets?.[r.id]
    const item={id:r.id,name:r.name,w:r.w,h:r.h,qty:r.qty,point:r.linked||null}
    try{
      const checked=checkRow(r,ctx,asset?space.assets.read(asset).bytes:null)
      return {...item,ok:checked.ok&&!checked.fallbackChars?.length,dpi:checked.dpi,min:checked.min}
    }catch{return {...item,ok:false}}
  })
}
export function storeRevision(space,project,{catalog,source='方案编辑',baseKey,requestKey,device=true}={}) {
  requireField(Array.isArray(project?.variants)&&project.variants.length>0&&project.variants.length<=5,'请先创建 1 至 5 个方案')
  requireField(project.active==null||Number.isInteger(project.active)&&sceneOf(project),'请选择有效方案')
  const clean = Object.fromEntries(Object.entries(project).filter(([k])=>!omit.has(k)))
  const names=new Set()
  for(const variant of clean.variants){
    requireField(variant && [variant.w,variant.d].every(n=>Number.isFinite(n)&&n>=4&&n<=80),'请提供复尺后的场地宽和进深（4 至 80 米）')
    requireField(Number.isSafeInteger(variant.people)&&variant.people>0&&variant.people<=3000,'请提供预计人数')
    requireField(!names.has(variant.id),'方案编号重复')
    names.add(variant.id)
    requireField(Array.isArray(variant.pt)&&variant.pt.length<=300&&new Set(variant.pt.map(p=>p?.id)).size===variant.pt.length,'点位过多或重复')
    requireField(variant.pt.every(p=>p&&String(p.id).match(/^[\w-]{1,32}$/)&&Number.isSafeInteger(p.qty)&&p.qty>0&&[p.length,p.depth,p.x,p.y].every(Number.isFinite)&&p.length>0&&p.depth>0),'请核对点位编号、数量与尺寸')
    requireField(!variant.photo||/^\.\/assets\/venue\/(?:gallery|hall|conf)\.jpg$/.test(variant.photo),'场地图片应来自项目内')
    try { bill(variant) } catch {requireField(false,'无法核价，请核对物料、数量、单价与税率')}
  }
  for(const name of ['customPhoto','customPhotoUrl','planRefUrl']){
    const field=clean[name]
    requireField(!field||typeof field==='string'&&(field.startsWith('./api/t05/projects/'+space.id+'/assets/')&&/^[a-zA-Z0-9_.-]+$/.test(field.split('/assets/')[1])||/^data:image\/(?:png|jpeg|webp);base64,/.test(field)),'请使用本项目上传的照片')
  }
  const s=sceneOf(clean), log=entries(space), prev=latest(log)
  const input=digest([clean,catalog||null])
  // 签收后只查看备选方案，不使施工进度、签收和审批失效。实际编辑仍须生成新版本。
  if(prev && currentSign(space,log) && digest([{...clean,active:prev.project.active},catalog||null])===prev.input)
    return {savedAt:prev.at,workflow:workflow(space,log),duplicate:true}
  if(requestKey){
    const retry=log.findLast(r=>r.type==='revision'&&r.requestKey===requestKey)
    requireField(!retry||retry.input===input,'重复请求的项目内容不一致',409)
    if(retry&&retry!==prev)return {savedAt:retry.at,workflow:workflow(space,log),duplicate:true}
  }
  if(prev?.input===input) return {savedAt:prev.at, workflow:workflow(space,log),duplicate:true}
  if(baseKey!=null)requireField(baseKey===(prev?.key||''),'已有新版本，请刷新后再修改',409)
  const quote=bill(s), computed=quoteDraft(s), warnings=errors(s)
  const reference=catalog?reprice({variants:[structuredClone(s)]},catalog).variants[0]:s
  const audit=auditQuote(auditBase(reference),computed)
  for(const other of clean.variants.filter(v=>v!==s)){
    const origin=catalog?reprice({variants:[structuredClone(other)]},catalog).variants[0]:other
    const checks=auditQuote(auditBase(origin),quoteDraft(other))
    if(!checks.ok){audit.ok=false;audit.issues.push(...checks.issues)}
  }
  if(!audit.ok)warnings.push(...audit.issues.map(i=>i.where+' '+i.message))
  const preflight=device ? revisionProofs(space,s) : []
  const revision=(prev?.revision||0)+1, key=digest([space.id,revision,input])
  const row={type:'revision',revision,input,key,at:now(),source,requestKey,
    totalCents:quote.totalCents,points:s.pt.length,materials:quote.rows.length,warnings:[...new Set(warnings)],
    catalogSource:catalog?'公司基准价表':'示例基准价表',catalogHash:digest(catalog||s.prices),
    auditOk:audit.ok,preflight,project:clean}
  log.push(row)
  for(const item of preflight)if(!item.ok)log.push({type:'block',key:digest([key,item.id]),item:item.id,at:now()})
  if(!space.project.revision) space.project.read()
  writeTogether([[space.ledger,log],[space.project,{...clean,savedAt:row.at}]])
  return {savedAt:row.at,workflow:workflow(space,log),duplicate:false}
}
export function confirmAction(space,body,staff) {
  const state=workflow(space)
  requireField(['strict','approval','safety'].includes(body.action),'未识别的审批操作',400)
  requireField(body.action!=='strict'||body.required===true,'审批规则只能加严',409)
  if(body.action==='strict'){
    if(!state.strict)event(space,{type:'strict',operator:staff?.name||'项目负责人'})
    return workflow(space)
  }
  requireField(state.key&&body.key===state.key,'版本已变更，请重新核对',409)
  const operator=detail(staff?.name||body.operator)
  requireField(operator&&detail(body.note)&&body.confirmed===true,'请由负责人填写姓名和复核依据后确认')
  if(body.action==='safety'){
    requireField(state.signed,'本版尚未获得甲方签收',409)
    requireField(!state.strict||state.approved,'本版须先通过审批',409)
    requireField(body.progressKey===state.progress.key,'施工记录已变更，请重新核验',409)
    const {done,total}=state.progress.summary
    requireField(total&&total===done,'仍有未安装、缺项或待整改点位',409)
    if(!state.safety)event(space,{type:'safety',operator,key:state.key,progressKey:state.progress.key,note:detail(body.note)})
  }else{
    requireField(latest(entries(space)).auditOk,'报价与基准价不一致，请先修正',409)
    if(!state.approved)event(space,{type:'approval',operator,key:state.key,note:detail(body.note)})
  }
  return workflow(space)
}
export function bindPublication(space,body) {
  const log=entries(space), rev=latest(log)
  const state=workflow(space,log)
  if(state.strict)requireField(state.approved,'本版需负责人审批后才能发送',409)
  if(!rev)return
  requireField(!state.signed||!body.live,'签收后不再自动覆盖客户版本',409)
  const s=sceneOf(rev.project)
  if(body.revisionKey!=null)requireField(rev.key===body.revisionKey,'方案已经更新，请重新核对',409)
  requireField(rev.auditOk,'报价与基准价不符，请先复核',409)
  requireField(body.totalCents===rev.totalCents,'金额与当前版本不符，请重新核价',409)
  if(body.w!=null||body.d!=null)requireField(body.w===s.w&&body.d===s.d,'尺寸与当前版本不符',409)
  for (const v of body.variants||[]) {
    const found=rev.project.variants.find(item=>item.id===v.id)
    requireField(found&&bill(found).totalCents===v.totalCents,'备选方案金额与当前版本不符',409)
  }
  Object.assign(body,{w:s.w,d:s.d,people:s.people,taxRate:s.taxRate})
  body.internal={...body.internal,revisionKey:rev.key,revision:rev.revision,quote:quoteDraft(s),
    variantQuotes:Object.fromEntries(rev.project.variants.map(v=>[v.id,quoteDraft(v)]))}
}
export function bindRecord(space,record) {
  const rev=latest(entries(space))
  if(rev)record.revisionKey=rev.key
  return record
}
export function logPublication(space,record) {
  event(space,{type:'publish',key:record.internal?.revisionKey,proposalId:record.id,version:record.version,totalCents:record.totalCents})
}
export function printReview(space,row,ctx,design,result,action,body,staff){
  const log=entries(space), rev=latest(log)
  const key=digest([rev?.key||space.id, currentSign(space,log)?.variantId||'', [row.id,row.name,row.w,row.h,row.bleed,row.safe,row.material,row.process,row.min,row.qty??1],
    ctx,design?createHash('sha256').update(design).digest('hex'):'generated'])
  const last=log.findLast(r=>r.item===row.id&&['block','release'].includes(r.type))
  const strict=log.some(r=>r.type==='strict')
  if(result.fallbackChars?.length&&space.id!=='default'){
    result={...result,ok:false,error:'本机字体缺少「'+result.fallbackChars.slice(0,8).join('')+'」，请转曲或换稿后复检'}
  }
  if(!result.ok) {
    if(last?.key!==key||last.type!=='block')event(space,{type:'block',key,item:row.id})
    if(action!=='check')requireField(false,'印前预检未通过，请先更换图稿或修正规格',422)
    return {...result,proofKey:key,needsReview:true}
  }
  const needsReview=Boolean((strict||last)&&(last?.type!=='release'||last.key!==key))
  if(action==='release'){
    requireField(body.proofKey===key&&body.confirmed===true,'稿件已变更，请重新预检',409)
    const operator=detail(staff?.name||body.operator)
    requireField(operator&&detail(body.note),'请填写印前负责人及复核意见')
    if(needsReview)event(space,{type:'release',key,item:row.id,operator,note:detail(body.note)})
    return {...result,proofKey:key,needsReview:false}
  }
  if(action==='export'){
    requireField(!needsReview,'本件需由印前负责人复核放行',409)
    if(space.id!=='default' && space.project.read()) requireField(rev,'请先保存项目方案',409)
    if(rev){
      const state=workflow(space,log)
      requireField(!strict||state.approved,'需先审批本版报价',409)
      if(space.id!=='default'){
        requireField(state.signed,'请先由甲方签收当前版本',409)
        requireField(state.safety,'请先完成施工整改和现场负责人安全验收',409)
      }
    }
  }
  return {...result,proofKey:key,needsReview}
}
